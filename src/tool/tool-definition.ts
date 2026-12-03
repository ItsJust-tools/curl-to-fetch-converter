import type { DeserializeResult, Tool } from '@itsjust/core';
import toolConfig from './tool.config';
import { DEFAULT_STATE, OUTPUT_LANGUAGES, type OutputLanguage, type ToolState } from './types';

/** Serialize tool state into a compact JSON string for share/import. */
export function serializeState(state: ToolState): string {
  return JSON.stringify({
    curl: state.curl,
    language: state.language,
  });
}

/** Validate and recover tool state from an arbitrary payload. */
export function deserializeState(data: unknown): DeserializeResult<ToolState> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      success: false,
      error: 'Invalid data format: expected cURL converter state object',
    };
  }
  const v = data as Record<string, unknown>;
  if (v.curl !== undefined && typeof v.curl !== 'string') {
    return { success: false, error: 'Invalid data format: "curl" must be a string' };
  }
  if (v.language !== undefined && typeof v.language !== 'string') {
    return { success: false, error: 'Invalid data format: "language" must be a string' };
  }
  const state: ToolState = {
    curl: typeof v.curl === 'string' ? v.curl : DEFAULT_STATE.curl,
    language:
      typeof v.language === 'string' && (OUTPUT_LANGUAGES as string[]).includes(v.language)
        ? (v.language as OutputLanguage)
        : DEFAULT_STATE.language,
  };
  return { success: true, data: state };
}

/** True when a serialized string round-trips back to the same state. */
export function roundTrips(state: ToolState): boolean {
  try {
    const restored = deserializeState(JSON.parse(serializeState(state)));
    return restored.success && JSON.stringify(restored.data) === JSON.stringify(state);
  } catch {
    return false;
  }
}

export const curlToFetchTool: Tool<ToolState> = {
  id: toolConfig.id,
  name: toolConfig.name,
  version: toolConfig.version,
  config: toolConfig,
  initialState: { ...DEFAULT_STATE },
  serialize: serializeState,
  deserialize: deserializeState,
  exporters: [
    { format: 'png', loader: () => import('./exporters/png') },
    { format: 'jpeg', loader: () => import('./exporters/jpeg') },
    { format: 'webp', loader: () => import('./exporters/webp') },
    { format: 'pdf', loader: () => import('./exporters/pdf') },
  ],
};
