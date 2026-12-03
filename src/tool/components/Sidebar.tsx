'use client';

import React from 'react';
import { LANGUAGE_LABELS, OUTPUT_LANGUAGES, type ToolState } from '../types';

interface SidebarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ state, onChange }) => {
  return (
    <div className="h-full space-y-6 overflow-y-auto p-4 text-sm" data-testid="tool-sidebar">
      <div>
        <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">Output language</h3>
        <div className="space-y-2">
          {OUTPUT_LANGUAGES.map((language, index) => (
            <button
              key={language}
              type="button"
              onClick={() => onChange({ ...state, language })}
              aria-pressed={state.language === language}
              data-testid={`sidebar-lang-${language}`}
              className={`flex w-full min-h-11 items-center justify-between rounded-md border px-3 text-left text-xs font-medium ${
                state.language === language
                  ? 'border-amber-500 bg-amber-50 text-gray-900 dark:bg-amber-900/30 dark:text-gray-100'
                  : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800'
              }`}
            >
              <span>{LANGUAGE_LABELS[language]}</span>
              <kbd className="rounded border border-gray-300 px-1.5 text-[10px] text-gray-700 dark:border-gray-600 dark:text-gray-300">
                {index + 1}
              </kbd>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">What it handles</h3>
        <ul className="list-disc space-y-1 pl-4 text-xs text-gray-700 dark:text-gray-300">
          <li>Method flags (-X/--request), headers, -d/--data and --data-urlencode bodies</li>
          <li>Basic auth via -u/--user or credentials in the URL</li>
          <li>Content-Type inference for JSON, form-urlencoded, XML and plain text</li>
          <li>Query-string params, quoted strings and backslash line continuations</li>
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">Keyboard shortcuts</h3>
        <ul className="space-y-1 text-xs text-gray-700 dark:text-gray-300">
          <li>
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              1
            </kbd>
            –
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              4
            </kbd>{' '}
            — switch output language
          </li>
          <li>
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              Ctrl+I
            </kbd>{' '}
            — insert next sample
          </li>
          <li>
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              Ctrl+Shift+C
            </kbd>{' '}
            — copy active output
          </li>
          <li>
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              Ctrl+Z
            </kbd>{' '}
            /{' '}
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              Ctrl+Y
            </kbd>{' '}
            — undo / redo
          </li>
          <li>
            <kbd className="rounded border border-gray-300 px-1.5 text-[10px] dark:border-gray-600">
              Ctrl+?
            </kbd>{' '}
            — show all shortcuts
          </li>
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">Share</h3>
        <p className="text-xs text-gray-700 dark:text-gray-300">
          Use the Share button in the toolbar to create a URL with your cURL command embedded; open
          it later to restore this conversion. Export downloads the state as a{' '}
          <code>.itsjust.json</code> file.
        </p>
      </div>
    </div>
  );
};
