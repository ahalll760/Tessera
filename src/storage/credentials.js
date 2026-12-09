const AsyncStorage = require('@react-native-async-storage/async-storage').default;
const SecureStore = require('expo-secure-store');
const { Platform } = require('react-native');

const KEY_SETTINGS = {
  apiKey: { legacyKey: '@council_api_key_v1', secureKey: 'tessarc_openrouter_key_v1' },
  geminiKey: { legacyKey: '@council_gemini_key_v1', secureKey: 'tessarc_gemini_key_v1' },
  anthropicKey: { legacyKey: '@council_anthropic_key_v1', secureKey: 'tessarc_anthropic_key_v1' },
  tavilyKey: { legacyKey: '@tessarc_tavily_key_v1', secureKey: 'tessarc_tavily_key_v1' }
};
const PLUGIN_IDS = ['github', 'vercel', 'supabase', 'figma'];
const PLUGIN_SETTINGS_KEY = '@tessarc_plugins_v1';
const pluginSecretKey = (id) => `tessarc_plugin_${id}_v1`;

const getLegacyPluginSettings = async () => {
  try { return JSON.parse(await AsyncStorage.getItem(PLUGIN_SETTINGS_KEY) || '{}') || {}; }
  catch { return {}; }
};

const readSecret = async (secureKey, legacyKey, legacyValue) => {
  if (Platform.OS === 'web') {
    if (legacyValue !== undefined) return legacyValue || '';
    return (await AsyncStorage.getItem(legacyKey)) || '';
  }

  const storedSecurely = await SecureStore.getItemAsync(secureKey);
  if (storedSecurely !== null) return storedSecurely;
  const legacy = legacyValue !== undefined ? legacyValue : await AsyncStorage.getItem(legacyKey);
  if (!legacy) return '';
  await SecureStore.setItemAsync(secureKey, legacy);
  if (legacyKey) await AsyncStorage.removeItem(legacyKey);
  return legacy;
};

const saveSecret = async (secureKey, legacyKey, value) => {
  const normalized = String(value || '').trim();
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(legacyKey, normalized);
    return;
  }
  if (normalized) await SecureStore.setItemAsync(secureKey, normalized);
  else await SecureStore.deleteItemAsync(secureKey);
  if (legacyKey) await AsyncStorage.removeItem(legacyKey);
};

const loadCredentials = async () => {
  const credentials = {};
  await Promise.all(Object.entries(KEY_SETTINGS).map(async ([name, spec]) => {
    credentials[name] = await readSecret(spec.secureKey, spec.legacyKey);
  }));

  const oldPlugins = await getLegacyPluginSettings();
  const plugins = {};
  await Promise.all(PLUGIN_IDS.map(async (id) => {
    const oldPlugin = oldPlugins[id] || {};
    const token = await readSecret(pluginSecretKey(id), null, oldPlugin.token || '');
    plugins[id] = { enabled: oldPlugin.enabled === true, token };
  }));

  // Keep non-secret plugin preferences in ordinary storage; never leave native tokens there.
  if (Platform.OS !== 'web' && Object.values(oldPlugins).some((plugin) => plugin?.token)) {
    await AsyncStorage.setItem(PLUGIN_SETTINGS_KEY, JSON.stringify(
      Object.fromEntries(PLUGIN_IDS.map((id) => [id, { enabled: plugins[id].enabled }]))
    ));
  }
  credentials.plugins = plugins;
  return credentials;
};

const saveCredential = async (name, value) => {
  const spec = KEY_SETTINGS[name];
  if (!spec) throw new Error(`Unknown credential: ${name}`);
  return saveSecret(spec.secureKey, spec.legacyKey, value);
};

const savePlugins = async (plugins) => {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(PLUGIN_SETTINGS_KEY, JSON.stringify(plugins));
    return;
  }

  await Promise.all(PLUGIN_IDS.map((id) => saveSecret(pluginSecretKey(id), null, plugins[id]?.token || '')));
  await AsyncStorage.setItem(PLUGIN_SETTINGS_KEY, JSON.stringify(
    Object.fromEntries(PLUGIN_IDS.map((id) => [id, { enabled: plugins[id]?.enabled === true }]))
  ));
};

const clearCredentials = async () => {
  const legacyKeys = [...Object.values(KEY_SETTINGS).map((spec) => spec.legacyKey), PLUGIN_SETTINGS_KEY];
  if (Platform.OS !== 'web') {
    await Promise.all([
      ...Object.values(KEY_SETTINGS).map((spec) => SecureStore.deleteItemAsync(spec.secureKey)),
      ...PLUGIN_IDS.map((id) => SecureStore.deleteItemAsync(pluginSecretKey(id)))
    ]);
  }
  await AsyncStorage.multiRemove(legacyKeys);
};

module.exports = { loadCredentials, saveCredential, savePlugins, clearCredentials };
