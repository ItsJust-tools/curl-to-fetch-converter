export type OutputLanguage = 'js' | 'axios' | 'python' | 'go';

export const OUTPUT_LANGUAGES: OutputLanguage[] = ['js', 'axios', 'python', 'go'];

export const LANGUAGE_LABELS: Record<OutputLanguage, string> = {
  js: 'JavaScript fetch()',
  axios: 'Node.js axios',
  python: 'Python requests',
  go: 'Go net/http',
};

export interface ToolState {
  /** The raw cURL command typed or pasted by the user. */
  curl: string;
  /** Which output tab is active for the copy shortcut. */
  language: OutputLanguage;
}

export const DEFAULT_STATE: ToolState = {
  curl: '',
  language: 'js',
};

export interface ParsedHeader {
  name: string;
  value: string;
}

export interface ParsedRequest {
  method: string;
  url: string;
  headers: ParsedHeader[];
  body: string | null;
  /** Inferred or declared content type for the body, or null when there is no body. */
  contentType: string | null;
  /** True when the method was not given explicitly and was derived from the presence of a body. */
  methodInferred: boolean;
}

export interface ParseResult {
  /** Parsed request when curl input is usable; null when input is empty. */
  request: ParsedRequest | null;
  /** Human-readable parse error; null when input is empty or parsed fine. */
  error: string | null;
}

export interface SamplePreset {
  label: string;
  curl: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    label: 'GET with query',
    curl: `curl 'https://api.example.com/users?page=2&sort=name'`,
  },
  {
    label: 'JSON POST',
    curl: `curl -X POST https://api.example.com/users \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer abc123' \\
  -d '{"name":"Ada","role":"admin"}'`,
  },
  {
    label: 'Basic auth form',
    curl: `curl -u admin:secret https://api.example.com/login \\
  --data 'username=admin' \\
  --data 'password=secret'`,
  },
  {
    label: 'PUT multipart-ish',
    curl: `curl -X PUT "https://api.example.com/items/42" \\
  -H "Accept: application/json" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  --data-urlencode "note=hello world & more"`,
  },
];
