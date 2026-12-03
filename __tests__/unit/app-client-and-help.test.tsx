import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import ToolClient from '@/app/tool-client';
import ToolClientWrapper from '@/app/tool-client-wrapper';
import type { ToolState } from '@/tool/types';
import { SAMPLE_PRESETS } from '@/tool/types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="dynamic-tool-client">dynamic-tool-client</div>,
}));

// Hoisted so the (hoisted) @itsjust/core mock factory can share live state.
const mocked = vi.hoisted(() => ({
  state: { current: { curl: '', language: 'js' } as ToolState },
  calls: [] as ToolState[],
  toast: [] as Array<[string, 'success' | 'error' | undefined]>,
}));

vi.mock('@itsjust/core', async () => {
  const React = await import('react');
  const useReducer = React.useReducer;
  return {
    ToolShell: ({ toolbar, sidebar, canvas, statusBar }: Record<string, unknown>) => (
      <div>
        <div>{toolbar as ReactNode}</div>
        <div>{sidebar as ReactNode}</div>
        <div>{canvas as ReactNode}</div>
        <div>{statusBar as ReactNode}</div>
      </div>
    ),
    ImportExport: ({ onShare }: { onShare?: () => void }) => (
      <button type="button" onClick={onShare}>
        trigger-share
      </button>
    ),
    useTool: () => {
      // Re-render on setData so the component sees updated state, like the real hook.
      const [, bump] = useReducer((count: number) => count + 1, 0);
      const setData = (updater: ((prev: ToolState) => ToolState) | ToolState) => {
        const next =
          typeof updater === 'function'
            ? (updater as (prev: ToolState) => ToolState)(mocked.state.current)
            : updater;
        mocked.state.current = next;
        mocked.calls.push(next);
        bump();
        return next;
      };
      return {
        state: {
          data: mocked.state.current,
          setData,
          isDirty: false,
          lastSaved: 'just now',
        },
        toast: (message: string, type?: 'success' | 'error') => {
          mocked.toast.push([message, type]);
        },
        supportedFormats: ['json'],
        handleExport: vi.fn(),
        importFromFile: vi.fn(),
        isImporting: false,
        toolbarActions: { canUndo: false, canRedo: false },
      };
    },
  };
});

vi.mock('@/tool', () => ({
  toolConfig: {
    id: 'curl-to-fetch-converter',
    name: 'Curl to Fetch Converter',
    version: '1.0.0',
    features: { sidebar: true },
    theme: { brand: 'Curl to Fetch Converter' },
  },
  templateBaseVersion: '1.4.0',
  Canvas: ({
    state,
    onChange,
    onCopyCode,
  }: {
    state: ToolState;
    onChange: (next: ToolState) => void;
    onCopyCode: (code: string, label: string) => void;
  }) => (
    <div>
      <textarea
        data-testid="mock-curl-input"
        value={state.curl}
        onChange={(e) => onChange({ ...state, curl: e.target.value })}
      />
      <button type="button" onClick={() => onCopyCode('code', state.language)}>
        mock-copy
      </button>
      <span data-testid="mock-canvas-language">{state.language}</span>
    </div>
  ),
  Toolbar: ({ onClear }: { onClear: () => void }) => (
    <div>
      toolbar
      <button type="button" data-testid="btn-clear" onClick={onClear}>
        clear
      </button>
    </div>
  ),
  Sidebar: () => <div>sidebar</div>,
}));

vi.mock('@/tool/tool-definition', () => ({
  curlToFetchTool: {
    serialize: (state: unknown) => JSON.stringify(state),
    deserialize: (parsed: unknown) => {
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return { success: false, error: 'Invalid state payload' };
      }
      const obj = parsed as Record<string, unknown>;
      return {
        success: true,
        data: {
          curl: typeof obj.curl === 'string' ? obj.curl : '',
          language: obj.language === 'go' ? 'go' : 'js',
        } as ToolState,
      };
    },
  },
}));

const initialState: ToolState = { curl: '', language: 'js' };

beforeEach(() => {
  mocked.state.current = initialState;
  mocked.calls.length = 0;
  mocked.toast.length = 0;
  Object.defineProperty(navigator, 'clipboard', {
    writable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
  Object.defineProperty(navigator, 'share', {
    writable: true,
    value: vi.fn().mockResolvedValue(undefined),
  });
  window.history.replaceState(null, '', 'http://localhost:3000/');
});

describe('app client and help page', () => {
  it('renders dynamic tool client wrapper', () => {
    render(<ToolClientWrapper />);
    expect(screen.getByTestId('dynamic-tool-client')).toBeInTheDocument();
  });

  it('loads state from a shared URL', async () => {
    const { compressToEncodedURIComponent } = await import('lz-string');
    const encoded = compressToEncodedURIComponent(
      JSON.stringify({ curl: 'curl -X POST https://shared.test', language: 'go' })
    );
    window.history.replaceState(
      null,
      '',
      `http://localhost:3000/?state=${encodeURIComponent(encoded)}`
    );
    render(<ToolClient />);
    await waitFor(() =>
      expect(mocked.toast).toContainEqual(['Loaded state from shared URL', 'success'])
    );
    expect(mocked.calls.at(-1)).toEqual({
      curl: 'curl -X POST https://shared.test',
      language: 'go',
    });
    expect(screen.getByTestId('mock-canvas-language')).toHaveTextContent('go');
  });

  it('surfaces a friendly error for a corrupt shared URL', async () => {
    window.history.replaceState(null, '', 'http://localhost:3000/?state=!!!not-valid!!!');
    render(<ToolClient />);
    await waitFor(() => expect(mocked.toast.some((entry) => entry[1] === 'error')).toBe(true));
  });

  it('handles the share flow in tool client', async () => {
    render(<ToolClient />);
    fireEvent.click(screen.getByText('trigger-share'));
    await waitFor(() => expect(mocked.toast).toContainEqual(['Shared URL ready', 'success']));
  });

  it('switches the active output with the 1-4 keyboard shortcuts', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: '2' });
    expect(mocked.calls.at(-1)?.language).toBe('axios');
    fireEvent.keyDown(window, { key: '4' });
    expect(mocked.calls.at(-1)?.language).toBe('go');
    fireEvent.keyDown(window, { key: '1' });
    expect(mocked.calls.at(-1)?.language).toBe('js');
    // '5' is not a language key
    const callsBefore = mocked.calls.length;
    fireEvent.keyDown(window, { key: '5' });
    expect(mocked.calls.length).toBe(callsBefore);
    expect(screen.getByTestId('mock-canvas-language')).toHaveTextContent('js');
  });

  it('ignores plain-language digits while typing in the input', () => {
    render(<ToolClient />);
    const input = screen.getByTestId('mock-curl-input');
    fireEvent.keyDown(input, { key: '3' });
    expect(mocked.calls.length).toBe(0);
  });

  it('ignores digit keys pressed with modifier keys', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: '1', ctrlKey: true });
    fireEvent.keyDown(window, { key: '2', metaKey: true });
    expect(mocked.calls.length).toBe(0);
  });

  it('inserts the next sample preset with Ctrl+I and wraps around', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'i', ctrlKey: true });
    const first = mocked.calls.at(-1);
    expect(first?.curl.startsWith('curl')).toBe(true);
    expect(SAMPLE_PRESETS.some((preset) => preset.curl === first?.curl)).toBe(true);
    fireEvent.keyDown(window, { key: 'I', ctrlKey: true });
    expect(mocked.calls.at(-1)?.curl).not.toBe(first?.curl);
  });

  it('copies the active output with Ctrl+Shift+C', async () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'i', ctrlKey: true });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true, shiftKey: true });
    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('import requests')
      )
    );
    expect(mocked.toast).toContainEqual(['Python requests code copied to clipboard', 'success']);
  });

  it('warns when Ctrl+Shift+C is pressed with nothing to copy', async () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true, shiftKey: true });
    await waitFor(() =>
      expect(mocked.toast).toContainEqual(['Nothing to copy — paste a cURL command first', 'error'])
    );
  });

  it('clears the input via the toolbar clear button', () => {
    render(<ToolClient />);
    fireEvent.keyDown(window, { key: 'i', ctrlKey: true });
    fireEvent.click(screen.getByTestId('btn-clear'));
    expect(mocked.calls.at(-1)).toEqual({ curl: '', language: 'js' });
  });
});
