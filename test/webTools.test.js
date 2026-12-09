const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchLiveWeather, toAnthropicModelId } = require('../src/services/webTools');

test('weather helper formats provider data with a source', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => ({
    ok: true,
    json: async () => url.includes('geocoding-api')
      ? { results: [{ name: 'Paris', country: 'France', latitude: 48.85, longitude: 2.35 }] }
      : {
          current: { temperature_2m: 18, apparent_temperature: 17, relative_humidity_2m: 60, weather_code: 0, wind_speed_10m: 8 },
          daily: { temperature_2m_max: [20], temperature_2m_min: [12] }
        }
  });
  try {
    const result = await fetchLiveWeather('Paris');
    assert.match(result.text, /Paris, France: 18°C/);
    assert.match(result.text, /Clear sky/);
    assert.equal(result.sources[0].domain, 'open-meteo.com');
  } finally {
    global.fetch = originalFetch;
  }
});

test('converts Anthropic model IDs for the direct API', () => {
  assert.equal(toAnthropicModelId('anthropic/claude-sonnet-5.5:beta'), 'claude-sonnet-5-5');
});
