'use client';

import React from 'react';
import { generateOutput, parseCurl } from '../converter';
import { LANGUAGE_LABELS, OUTPUT_LANGUAGES, SAMPLE_PRESETS, type ToolState } from '../types';

interface CanvasProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onCopyCode: (code: string, label: string) => void;
  onInsertPreset: (index: number) => void;
}

const codePanelClass =
  'flex min-w-0 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900';

export const Canvas: React.FC<CanvasProps> = ({ state, onChange, onCopyCode, onInsertPreset }) => {
  const parsed = React.useMemo(() => parseCurl(state.curl), [state.curl]);
  const request = parsed.request;

  const outputs = React.useMemo(
    () =>
      OUTPUT_LANGUAGES.map((language) => ({
        language,
        label: LANGUAGE_LABELS[language],
        code: request ? generateOutput(request, language) : null,
      })),
    [request]
  );

  const activeIndex = OUTPUT_LANGUAGES.indexOf(state.language);
  const activeOutput = outputs[activeIndex];

  const summary = request
    ? `${request.method} ${request.url} · ${request.headers.length} header${
        request.headers.length === 1 ? '' : 's'
      }${request.body !== null ? ` · body: ${request.contentType ?? 'text'}` : ''}`
    : parsed.error
      ? 'Parse error — see message below the input'
      : 'Paste a cURL command to convert it';

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4" data-testid="curl-canvas">
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <label
            htmlFor="curl-input"
            className="text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300"
          >
            cURL command
          </label>
          <span className="ml-auto flex flex-wrap items-center gap-2" data-testid="preset-group">
            <span className="text-xs text-gray-600 dark:text-gray-400">Try a sample:</span>
            {SAMPLE_PRESETS.map((preset, index) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onInsertPreset(index)}
                data-testid={`preset-${index}`}
                className="min-h-11 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-gray-800 hover:bg-gray-100 active:bg-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                {preset.label}
              </button>
            ))}
          </span>
        </div>
        <textarea
          id="curl-input"
          value={state.curl}
          onChange={(event) => onChange({ ...state, curl: event.target.value })}
          rows={6}
          spellCheck={false}
          placeholder={`curl -X POST https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"Ada"}'`}
          aria-describedby="curl-input-help"
          data-testid="curl-input"
          className="w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100"
        />
        <p id="curl-input-help" className="mt-1 text-xs text-gray-600 dark:text-gray-400">
          Everything runs locally in your browser — nothing is uploaded.
        </p>
      </div>

      {parsed.error ? (
        <p
          role="alert"
          data-testid="parse-error"
          className="text-sm font-medium text-red-700 dark:text-red-400"
        >
          {parsed.error}
        </p>
      ) : null}

      {request ? (
        <p
          data-testid="request-summary"
          className="rounded-md bg-amber-50 px-3 py-2 font-mono text-xs text-gray-800 dark:bg-gray-800 dark:text-gray-200"
        >
          {summary}
          {request.methodInferred ? ' (method inferred from body)' : ''}
        </p>
      ) : null}

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2" data-testid="outputs">
        {outputs.map((output) => (
          <section
            key={output.language}
            aria-label={`${output.label} output`}
            className={codePanelClass}
            data-testid={`output-${output.language}`}
          >
            <header className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-950">
              <h3 className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                {output.label}
              </h3>
              {state.language === output.language ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  active
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => output.code && onCopyCode(output.code, output.label)}
                disabled={!output.code}
                data-testid={`copy-${output.language}`}
                aria-label={`Copy ${output.label} code`}
                className="ml-auto min-h-11 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-gray-800 hover:bg-gray-100 active:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                Copy
              </button>
            </header>
            <pre className="flex-1 overflow-x-auto p-3 text-xs leading-relaxed">
              <code className="font-mono text-gray-900 dark:text-gray-100">
                {output.code ?? '// Paste a cURL command above to generate this snippet.'}
              </code>
            </pre>
          </section>
        ))}
      </div>

      {activeOutput?.code ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-gray-600 dark:text-gray-400" data-testid="active-language">
            Active output: {activeOutput.label}
          </span>
          <button
            type="button"
            onClick={() => onCopyCode(activeOutput.code as string, activeOutput.label)}
            data-testid="copy-active"
            className="min-h-11 rounded-md bg-amber-500 px-4 text-sm font-medium text-gray-950 hover:bg-amber-600 active:bg-amber-700"
          >
            Copy active output
          </button>
        </div>
      ) : null}
    </div>
  );
};
