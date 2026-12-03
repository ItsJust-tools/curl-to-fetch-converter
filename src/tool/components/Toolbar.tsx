'use client';

import React from 'react';
import { SAMPLE_PRESETS, type ToolState } from '../types';

interface ToolbarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onClear: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({ state, onChange, onClear }) => {
  return (
    <div
      className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-3 py-2 dark:border-gray-800"
      data-testid="tool-toolbar"
    >
      <label
        htmlFor="preset-select"
        className="text-xs font-medium text-gray-700 dark:text-gray-300"
      >
        Sample preset
      </label>
      <select
        id="preset-select"
        value=""
        onChange={(event) => {
          const index = Number(event.target.value);
          if (Number.isInteger(index) && SAMPLE_PRESETS[index]) {
            onChange({ ...state, curl: SAMPLE_PRESETS[index].curl });
          }
        }}
        data-testid="preset-select"
        className="min-h-11 rounded-md border border-gray-300 bg-white px-2 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
      >
        <option value="">Load a sample…</option>
        {SAMPLE_PRESETS.map((preset, index) => (
          <option key={preset.label} value={index}>
            {preset.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onClear}
        data-testid="btn-clear"
        className="min-h-11 rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800 hover:bg-gray-100 active:bg-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
      >
        Clear
      </button>
    </div>
  );
};
