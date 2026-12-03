'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { ToolShell, useTool, ImportExport } from '@itsjust/core';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { toolConfig, templateBaseVersion, Canvas, Toolbar, Sidebar } from '@/tool';
import { curlToFetchTool } from '@/tool/tool-definition';
import { OUTPUT_LANGUAGES, SAMPLE_PRESETS, type ToolState } from '@/tool/types';
import { parseCurl } from '@/tool/converter';

export default function ToolClient() {
  const ToolShellCompat = ToolShell as unknown as ComponentType<Record<string, unknown>> & {
    Toolbar?: ComponentType<{ children?: ReactNode }>;
    Body?: ComponentType<{ children?: ReactNode }>;
    Sidebar?: ComponentType<{ children?: ReactNode }>;
    Canvas?: ComponentType<{ children?: ReactNode }>;
    StatusBar?: ComponentType<{ children?: ReactNode }>;
  };
  const canvasRef = useRef<HTMLDivElement>(null);
  const tool = useTool<ToolState>(curlToFetchTool, canvasRef);
  const setToolData = tool.state.setData;
  const showToast = tool.toast;
  const [isSharing, setIsSharing] = useState(false);
  const hasLoadedSharedState = useRef(false);
  const presetCounter = useRef(0);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth > 768 && toolConfig.features.sidebar
  );

  const title = toolConfig.name;
  const state = tool.state.data;

  useEffect(() => {
    document.title = title;
  }, [title]);

  const request = useMemo(() => parseCurl(state.curl).request, [state.curl]);

  useEffect(() => {
    if (hasLoadedSharedState.current) return;
    hasLoadedSharedState.current = true;
    const params = new URLSearchParams(window.location.search);
    const encodedState = params.get('state');
    if (!encodedState) return;
    try {
      const serialized = decompressFromEncodedURIComponent(encodedState);
      if (!serialized) throw new Error('Invalid shared URL');
      const parsed: unknown = JSON.parse(serialized);
      const deserialized = curlToFetchTool.deserialize(parsed);
      if (!deserialized.success) throw new Error(deserialized.error);
      setToolData(deserialized.data);
      showToast('Loaded state from shared URL', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load shared URL';
      showToast(message, 'error');
    }
  }, [setToolData, showToast]);

  const handleCopyCode = useCallback(
    async (code: string, label: string) => {
      try {
        await navigator.clipboard.writeText(code);
        showToast(`${label} code copied to clipboard`, 'success');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to copy code';
        showToast(message, 'error');
      }
    },
    [showToast]
  );

  const handleInsertPreset = useCallback(
    (index: number) => {
      const preset = SAMPLE_PRESETS[index];
      if (!preset) return;
      setToolData((prev) => ({ ...prev, curl: preset.curl }));
      showToast(`Sample loaded: ${preset.label}`, 'success');
    },
    [setToolData, showToast]
  );

  const handleInsertNextPreset = useCallback(() => {
    const index = presetCounter.current % SAMPLE_PRESETS.length;
    presetCounter.current += 1;
    handleInsertPreset(index);
  }, [handleInsertPreset]);

  const handleCopyActive = useCallback(async () => {
    if (!request) {
      showToast('Nothing to copy — paste a cURL command first', 'error');
      return;
    }
    const { generateOutput } = await import('@/tool/converter');
    const code = generateOutput(request, state.language);
    const label =
      state.language === 'js'
        ? 'JavaScript fetch()'
        : state.language === 'axios'
          ? 'Node.js axios'
          : state.language === 'python'
            ? 'Python requests'
            : 'Go net/http';
    await handleCopyCode(code, label);
  }, [handleCopyCode, request, state.language, showToast]);

  const handleShare = useCallback(async () => {
    setIsSharing(true);
    try {
      const serialized = curlToFetchTool.serialize(state);
      const encodedState = compressToEncodedURIComponent(serialized);
      if (!encodedState) throw new Error('Failed to encode state for URL');
      const url = new URL(window.location.href);
      url.searchParams.set('state', encodedState);
      url.searchParams.set('tool', toolConfig.id);
      window.history.replaceState(null, '', url.toString());

      const shareUrl = url.toString();
      if (navigator.share) {
        try {
          await navigator.share({ title, url: shareUrl });
          showToast('Shared URL ready', 'success');
          return;
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return;
        }
      }
      await navigator.clipboard.writeText(shareUrl);
      showToast('Share URL copied to clipboard', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create share URL';
      showToast(message, 'error');
    } finally {
      setIsSharing(false);
    }
  }, [showToast, state, title]);

  // Real keyboard shortcuts: 1–4 switch the active output, Ctrl+I inserts the
  // next sample preset, Ctrl+Shift+C copies the active output. Plain-letter
  // shortcuts are suppressed while typing in an input field.
  useEffect(() => {
    function handler(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape') return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'i' && !event.shiftKey) {
        event.preventDefault();
        handleInsertNextPreset();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && event.shiftKey) {
        event.preventDefault();
        void handleCopyActive();
        return;
      }
      if (typing) return;
      const language = OUTPUT_LANGUAGES[Number(event.key) - 1];
      if (
        event.key >= '1' &&
        event.key <= '4' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        if (language) {
          setToolData((prev) => ({ ...prev, language }));
        }
      }
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleCopyActive, handleInsertNextPreset, setToolData]);

  const handleClear = useCallback(() => {
    setToolData(() => ({ curl: '', language: 'js' }));
  }, [setToolData]);

  const toolbarContent = (
    <>
      <Toolbar state={state} onChange={(next) => setToolData(() => next)} onClear={handleClear} />
      <ImportExport
        formats={tool.supportedFormats}
        onExport={tool.handleExport}
        onImport={tool.importFromFile}
        isImporting={tool.isImporting}
        onShare={handleShare}
        isSharing={isSharing}
      />
    </>
  );

  const sidebarContent = <Sidebar state={state} onChange={(next) => setToolData(() => next)} />;

  const canvasContent = (
    <div ref={canvasRef}>
      <Canvas
        state={state}
        onChange={(next) => setToolData(() => next)}
        onCopyCode={(code, label) => void handleCopyCode(code, label)}
        onInsertPreset={handleInsertPreset}
      />
    </div>
  );

  const statusBarContent = (
    <>
      <span
        className={`status-slot status-slot-state ${tool.state.isDirty ? 'status-unsaved' : 'status-saved'}`}
      >
        {tool.state.isDirty ? (
          <>
            <span className="status-saving-dot" />
            Unsaved
          </>
        ) : tool.state.lastSaved ? (
          <>Saved {tool.state.lastSaved}</>
        ) : (
          'Ready'
        )}
      </span>
      <span className="status-slot status-slot-mode">{state.language}</span>
      <span className="status-slot status-slot-summary">
        {request ? `${request.method} ${new URL(request.url).host}` : 'Waiting for cURL input'}
      </span>
      <span className="status-slot status-slot-tool-version">Tool v{toolConfig.version}</span>
      <span className="status-slot status-slot-template-version">
        Template v{templateBaseVersion}
      </span>
    </>
  );

  const hasLegacySections = Boolean(
    ToolShellCompat.Toolbar &&
    ToolShellCompat.Body &&
    ToolShellCompat.Sidebar &&
    ToolShellCompat.Canvas &&
    ToolShellCompat.StatusBar
  );

  return (
    <ToolShellCompat
      config={toolConfig}
      actions={tool.toolbarActions}
      sidebarOpen={sidebarOpen}
      onSidebarChange={setSidebarOpen}
      toolbar={toolbarContent}
      sidebar={sidebarContent}
      canvas={canvasContent}
      statusBar={statusBarContent}
    >
      {hasLegacySections
        ? (() => {
            const ToolbarSection = ToolShellCompat.Toolbar as ComponentType<{
              children?: ReactNode;
            }>;
            const BodySection = ToolShellCompat.Body as ComponentType<{ children?: ReactNode }>;
            const SidebarSection = ToolShellCompat.Sidebar as ComponentType<{
              children?: ReactNode;
            }>;
            const CanvasSection = ToolShellCompat.Canvas as ComponentType<{ children?: ReactNode }>;
            const StatusBarSection = ToolShellCompat.StatusBar as ComponentType<{
              children?: ReactNode;
            }>;
            return (
              <>
                <ToolbarSection>{toolbarContent}</ToolbarSection>
                <BodySection>
                  <SidebarSection>{sidebarContent}</SidebarSection>
                  <CanvasSection>{canvasContent}</CanvasSection>
                </BodySection>
                <StatusBarSection>{statusBarContent}</StatusBarSection>
              </>
            );
          })()
        : null}
    </ToolShellCompat>
  );
}
