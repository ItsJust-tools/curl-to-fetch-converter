import type { ToolConfig } from '@itsjust/core';

const toolConfig = {
  id: 'curl-to-fetch-converter',
  name: 'Curl to Fetch Converter',
  description:
    'Convert cURL commands into equivalent code for JavaScript fetch, Node.js axios, Python requests and Go net/http with method, header and body parsing, Basic auth encoding, Content-Type inference, query-string params, quoted strings and backslash line continuations, and per-output copy.',
  version: '1.0.0',
  exportFormats: ['png', 'jpeg', 'webp', 'pdf'],
  features: {
    export: true,
    autoSave: true,
    undoRedo: true,
    sidebar: true,
    statusBar: true,
    darkMode: true,
  },
  theme: {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentSubtle: 'rgba(245, 158, 11, 0.12)',
    brand: 'Curl to Fetch Converter',
    icon: '⚡',
  },
  shortcuts: [
    {
      title: 'Curl to Fetch Converter',
      shortcuts: [
        { keys: '1', label: 'JavaScript fetch()', description: 'switch to the JavaScript output' },
        { keys: '2', label: 'Node.js axios', description: 'switch to the axios output' },
        { keys: '3', label: 'Python requests', description: 'switch to the Python output' },
        { keys: '4', label: 'Go net/http', description: 'switch to the Go output' },
        {
          keys: 'Ctrl+I',
          label: 'Insert sample',
          description: 'fill the input with the next sample preset',
        },
        {
          keys: 'Ctrl+Shift+C',
          label: 'Copy active output',
          description: 'copy the active language code to the clipboard',
        },
      ],
    },
  ],
} satisfies ToolConfig;

export default toolConfig;
