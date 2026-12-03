import { describe, it, expect } from 'vitest';
import {
  serializeState,
  deserializeState,
  roundTrips,
  curlToFetchTool,
} from '../../src/tool/tool-definition';
import {
  DEFAULT_STATE,
  OUTPUT_LANGUAGES,
  SAMPLE_PRESETS,
  type ToolState,
} from '../../src/tool/types';

describe('serializeState / deserializeState', () => {
  it('round-trips a populated state', () => {
    const state: ToolState = {
      curl: `curl -X POST https://api.example.com/users -d '{"name":"Ada"}'`,
      language: 'python',
    };
    const serialized = serializeState(state);
    expect(JSON.parse(serialized)).toEqual({ curl: state.curl, language: 'python' });
    const restored = deserializeState(JSON.parse(serialized));
    expect(restored).toEqual({ success: true, data: state });
    expect(roundTrips(state)).toBe(true);
  });

  it('restores defaults for missing fields', () => {
    const restored = deserializeState({});
    expect(restored).toEqual({ success: true, data: DEFAULT_STATE });
  });

  it('coerces unknown language back to the default', () => {
    const restored = deserializeState({ curl: 'curl x', language: 'ruby' });
    expect(restored.success).toBe(true);
    if (restored.success) expect(restored.data.language).toBe(DEFAULT_STATE.language);
  });

  it('rejects non-object payloads', () => {
    expect(deserializeState('nope').success).toBe(false);
    expect(deserializeState(null).success).toBe(false);
    expect(deserializeState([1, 2]).success).toBe(false);
  });

  it('rejects wrong field types with a readable error', () => {
    const badCurl = deserializeState({ curl: 42 });
    expect(badCurl.success).toBe(false);
    if (!badCurl.success) expect(badCurl.error).toMatch(/curl/);
    const badLang = deserializeState({ language: 7 });
    expect(badLang.success).toBe(false);
  });

  it('keeps backslash continuations and quotes intact through serialization', () => {
    const state: ToolState = { curl: "curl \\\n  -H 'A: b' https://x.test", language: 'go' };
    const restored = deserializeState(JSON.parse(serializeState(state)));
    expect(restored).toEqual({ success: true, data: state });
  });
});

describe('curlToFetchTool', () => {
  it('matches the tool config identity', () => {
    expect(curlToFetchTool.id).toBe('curl-to-fetch-converter');
    expect(curlToFetchTool.name).toBe('Curl to Fetch Converter');
    expect(curlToFetchTool.initialState).toEqual(DEFAULT_STATE);
    expect(curlToFetchTool.serialize(DEFAULT_STATE)).toBe(JSON.stringify(DEFAULT_STATE));
  });

  it('registers the image exporters', () => {
    const exporters = curlToFetchTool.exporters ?? [];
    expect(exporters).toHaveLength(4);
    expect(exporters.map((e) => e.format)).toEqual(['png', 'jpeg', 'webp', 'pdf']);
  });

  it('exposes every language in the shared constants', () => {
    expect(OUTPUT_LANGUAGES).toEqual(['js', 'axios', 'python', 'go']);
    expect(SAMPLE_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of SAMPLE_PRESETS) {
      expect(preset.curl.startsWith('curl')).toBe(true);
    }
  });
});
