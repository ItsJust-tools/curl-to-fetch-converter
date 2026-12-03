import type { ParsedHeader, ParsedRequest, ParseResult } from './types';

/**
 * Tokenize a shell-like command string, honoring single/double quotes and
 * backslash escapes (including `\` + newline line continuations).
 */
export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let hasToken = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i] as string;
    if (escaped) {
      current += char;
      escaped = false;
      hasToken = true;
      continue;
    }
    if (quote === '"') {
      if (char === '\\') {
        const next = input[i + 1];
        if (next !== undefined && next !== '\n') {
          // keep the unescape for the common \n \t \" \\ cases, otherwise raw
          const special: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\' };
          current += special[next] ?? next;
          i++;
        } else {
          current += '\\';
        }
        hasToken = true;
        continue;
      }
      if (char === '"') {
        quote = null;
      } else {
        current += char;
      }
      hasToken = true;
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        quote = null;
      } else {
        current += char;
      }
      hasToken = true;
      continue;
    }
    if (char === '\\' && (input[i + 1] === '\n' || input[i + 1] === '\r')) {
      // line continuation: drop the backslash, newline and following indentation
      i++;
      if (input[i + 1] === '\r') i++;
      while (i + 1 < input.length && (input[i + 1] === ' ' || input[i + 1] === '\t')) i++;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      hasToken = true;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      hasToken = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      continue;
    }
    current += char;
    hasToken = true;
  }
  if (hasToken || current.length > 0) tokens.push(current);
  return tokens;
}

function looksLikeJson(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function looksLikeFormUrlencoded(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^[^=&\s]+=[^&\s]*(&[^=&\s]+=[^&\s]*)*$/.test(trimmed) && trimmed.includes('=');
}

function looksLikeXml(value: string): boolean {
  return /^\s*<\?xml|^\s*<[a-zA-Z][\w.-]*(\s|>)/.test(value);
}

/** Infer a Content-Type from a raw request body. */
export function inferContentType(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return 'text/plain';
  if (looksLikeJson(trimmed)) return 'application/json';
  if (looksLikeXml(trimmed)) return 'application/xml';
  if (looksLikeFormUrlencoded(trimmed)) return 'application/x-www-form-urlencoded';
  return 'text/plain';
}

const METHOD_FLAGS = new Set(['-X', '-x', '--request']);
const HEADER_FLAGS = new Set(['-H', '-h', '--header']);
const DATA_FLAGS = new Set([
  '-d',
  '--data',
  '--data-raw',
  '--data-binary',
  '--data-ascii',
  '-F',
  '--form',
]);
const DATA_URL_FLAGS = new Set(['--data-urlencode']);
const AUTH_FLAGS = new Set(['-u', '-U', '--user']);
const BOOL_FLAGS = new Set([
  '-k',
  '--insecure',
  '-s',
  '--silent',
  '-v',
  '--verbose',
  '-l',
  '--location',
  '-L',
  '-i',
  '--include',
  '-f',
  '--fail',
  '-S',
  '--show-error',
  '--http1.0',
  '--http1.1',
  '--http2',
  '--compressed',
  '-q',
  '--disable-keepalive',
]);

function isFlag(token: string): boolean {
  return token.startsWith('-') && token !== '-' && token !== '--';
}

function bareName(token: string): string {
  const first = token.replace(/^-{1,2}/, '').split('=')[0];
  return first === undefined ? '' : first;
}

/** Parse a raw cURL command into a structured request. */
export function parseCurl(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) return { request: null, error: null };

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return { request: null, error: null };
  if (!/^(curl|\.\/curl)$/.test(tokens[0] as string)) {
    return {
      request: null,
      error: 'Command does not start with "curl" — paste a full cURL command, flags included.',
    };
  }
  const args = tokens.slice(1);

  let method: string | null = null;
  let url: string | null = null;
  const headers: ParsedHeader[] = [];
  let body: string | null = null;
  let urlEncodedBody: string | null = null;
  let auth: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const token = args[i] as string;

    if (token === '--') {
      if (i + 1 < args.length && url === null) url = args[i + 1] as string;
      break;
    }

    if (!isFlag(token)) {
      if (url === null) {
        url = token;
      }
      // positional args after the URL (e.g. -o targets) are ignored
      continue;
    }

    const attached = token.indexOf('=') > 2 ? token.slice(token.indexOf('=') + 1) : null;

    const valueOf = (): { value: string; next: number } | null => {
      if (attached !== null) return { value: attached, next: i + 1 };
      const next = args[i + 1];
      if (next === undefined) return null;
      return { value: next, next: i + 2 };
    };

    if (METHOD_FLAGS.has(token) || bareName(token) === 'request') {
      const value = valueOf();
      if (!value) return { request: null, error: 'Flag -X/--request requires a method value.' };
      const normalized = value.value.trim().toUpperCase();
      if (!/^[A-Z]+$/.test(normalized)) {
        return { request: null, error: `Unknown HTTP method "${value.value}".` };
      }
      method = normalized;
      i = value.next - 1;
      continue;
    }

    if (HEADER_FLAGS.has(token) || bareName(token) === 'header') {
      const value = valueOf();
      if (!value) return { request: null, error: 'Flag -H/--header requires a value.' };
      const idx = value.value.indexOf(':');
      if (idx === -1) {
        return { request: null, error: `Header "${value.value}" has no "Name: value" format.` };
      }
      const name = value.value.slice(0, idx).trim();
      const headerValue = value.value.slice(idx + 1).trim();
      if (!name) {
        return {
          request: null,
          error: `Header "${value.value}" needs a name before the colon (e.g. "Accept: */*").`,
        };
      }
      headers.push({ name, value: headerValue });
      i = value.next - 1;
      continue;
    }

    if (
      DATA_FLAGS.has(token) ||
      bareName(token) === 'data' ||
      (bareName(token) === 'form' && attached !== null)
    ) {
      const value = valueOf();
      if (!value) return { request: null, error: `Flag ${token} requires a data value.` };
      body = body === null ? value.value : `${body}&${value.value}`;
      i = value.next - 1;
      continue;
    }

    if (DATA_URL_FLAGS.has(token) || bareName(token) === 'data-urlencode') {
      const value = valueOf();
      if (!value) return { request: null, error: 'Flag --data-urlencode requires a value.' };
      let namePart = value.value;
      let valuePart: string | null = null;
      const eq = value.value.indexOf('=');
      if (eq >= 0) {
        namePart = value.value.slice(0, eq);
        valuePart = value.value.slice(eq + 1);
      }
      const pair = `${encodeURIComponent(namePart)}=${encodeURIComponent(valuePart ?? '')}`;
      urlEncodedBody = urlEncodedBody === null ? pair : `${urlEncodedBody}&${pair}`;
      i = value.next - 1;
      continue;
    }

    if (AUTH_FLAGS.has(token) || bareName(token) === 'user') {
      const value = valueOf();
      if (!value) return { request: null, error: 'Flag -u/--user requires "user:password".' };
      auth = value.value;
      i = value.next - 1;
      continue;
    }

    // Unknown flag: skip it and, when needed, its separate value.
    if (attached !== null) {
      // attached value (e.g. --data 'x' already handled; --max-time 5)
      continue;
    }
    if (BOOL_FLAGS.has(token)) {
      continue;
    }
    const next = args[i + 1];
    if (next !== undefined && !isFlag(next) && !(next.startsWith('--') && next === '--')) {
      i++; // consume the value of an unknown flag
    }
  }

  if (url === null) {
    return { request: null, error: 'No URL found in the cURL command.' };
  }

  let normalizedUrl = url;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    return { request: null, error: `Invalid URL: ${url}` };
  }

  // Credentials embedded in the URL (https://user:pass@host/) also become Basic auth
  if (!auth && parsedUrl.username) {
    auth = `${decodeURIComponent(parsedUrl.username)}:${decodeURIComponent(parsedUrl.password)}`;
    parsedUrl.username = '';
    parsedUrl.password = '';
    normalizedUrl = parsedUrl.toString();
  }

  // Apply URL-encoded body pieces (they override --data for correctness)
  if (urlEncodedBody !== null) {
    body = urlEncodedBody;
  }

  const finalHeaders = headers.filter((header) => header.name.toLowerCase() !== 'authorization');
  if (auth !== null) {
    const normalizedAuth = auth.includes(':') ? auth : `${auth}:`;
    const encoded = base64Encode(normalizedAuth);
    finalHeaders.push({ name: 'Authorization', value: `Basic ${encoded}` });
  }

  let contentType: string | null = null;
  if (body !== null) {
    const declared = finalHeaders.find((header) => header.name.toLowerCase() === 'content-type');
    if (declared) {
      contentType = declared.value;
    } else {
      contentType = inferContentType(body);
      finalHeaders.push({ name: 'Content-Type', value: contentType });
    }
  }

  const methodInferred = method === null;
  const resolvedMethod = method ?? (body !== null && body !== '' ? 'POST' : 'GET');

  return {
    request: {
      method: resolvedMethod,
      url: normalizedUrl,
      headers: finalHeaders,
      body: body !== null && body !== '' ? body : null,
      contentType,
      methodInferred,
    },
    error: null,
  };
}

/** Base64-encode a string as UTF-8 bytes without relying on Node's Buffer. */
export function base64Encode(value: string): string {
  const bytes = Array.from(new TextEncoder().encode(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export interface UrlParts {
  /** URL without the query string (scheme, host, path, hash). */
  base: string;
  /** Parsed query-string parameters, in order (duplicates kept). */
  query: Array<{ name: string; value: string }>;
}

/** Split a URL into its base and query-string parameters. */
export function splitUrlQuery(url: string): UrlParts {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { base: url, query: [] };
  }
  const base = `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.hash}`;
  const query: Array<{ name: string; value: string }> = [];
  for (const [name, value] of parsed.searchParams.entries()) {
    query.push({ name, value });
  }
  return { base, query };
}

function jsSingle(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

function pyDouble(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function goDouble(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function jsonOrString(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body));
  } catch {
    return JSON.stringify(body);
  }
}

/** Format form-urlencoded body as a readable name/value object literal. */
function formPairs(body: string): Array<{ name: string; value: string }> {
  return body
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.indexOf('=');
      const name = idx === -1 ? pair : pair.slice(0, idx);
      const raw = idx === -1 ? '' : pair.slice(idx + 1);
      let value = raw;
      try {
        value = decodeURIComponent(raw.replace(/\+/g, ' '));
      } catch {
        value = raw;
      }
      let decodedName = name;
      try {
        decodedName = decodeURIComponent(name.replace(/\+/g, ' '));
      } catch {
        decodedName = name;
      }
      return { name: decodedName, value };
    });
}

function formBody(
  body: string,
  contentType: string | null
): { kind: 'plain' | 'form'; pairs: Array<{ name: string; value: string }> } {
  if (contentType === 'application/x-www-form-urlencoded' && body.includes('=')) {
    return { kind: 'form', pairs: formPairs(body) };
  }
  return { kind: 'plain', pairs: [] };
}

/** Generate a JavaScript fetch() snippet for the request. */
export function generateFetch(request: ParsedRequest): string {
  const { base, query } = splitUrlQuery(request.url);
  const lines: string[] = [];
  if (query.length > 0) {
    lines.push(`const url = new URL(${jsSingle(base)});`);
    for (const q of query) {
      lines.push(`url.searchParams.append(${jsSingle(q.name)}, ${jsSingle(q.value)});`);
    }
    lines.push('');
    lines.push('const response = await fetch(url, {');
  } else {
    lines.push(`const response = await fetch(${jsSingle(base)}, {`);
  }
  lines.push(`  method: ${jsSingle(request.method)},`);
  if (request.headers.length > 0) {
    lines.push('  headers: {');
    for (const h of request.headers) lines.push(`    ${jsSingle(h.name)}: ${jsSingle(h.value)},`);
    lines.push('  },');
  }
  if (request.body !== null) {
    if (request.contentType === 'application/json') {
      lines.push(`  body: JSON.stringify(${jsonOrString(request.body)}),`);
    } else {
      lines.push(`  body: ${jsSingle(request.body)},`);
    }
  }
  lines.push('});');
  return lines.join('\n');
}

/** Generate a Node.js axios snippet for the request. */
export function generateAxios(request: ParsedRequest): string {
  const { base, query } = splitUrlQuery(request.url);
  const lines: string[] = [];
  lines.push("import axios from 'axios';");
  lines.push('');
  lines.push('const response = await axios({');
  lines.push(`  method: ${jsSingle(request.method.toLowerCase())},`);
  lines.push(`  url: ${jsSingle(base)},`);
  if (query.length > 0) {
    lines.push('  params: {');
    for (const q of query) lines.push(`    ${jsSingle(q.name)}: ${jsSingle(q.value)},`);
    lines.push('  },');
  }
  if (request.headers.length > 0) {
    lines.push('  headers: {');
    for (const h of request.headers) lines.push(`    ${jsSingle(h.name)}: ${jsSingle(h.value)},`);
    lines.push('  },');
  }
  if (request.body !== null) {
    const bodyInfo = formBody(request.body, request.contentType);
    if (request.contentType === 'application/json') {
      lines.push(`  data: ${jsonOrString(request.body)},`);
    } else if (bodyInfo.kind === 'form') {
      lines.push('  data: {');
      for (const p of bodyInfo.pairs) lines.push(`    ${jsSingle(p.name)}: ${jsSingle(p.value)},`);
      lines.push('  },');
    } else {
      lines.push(`  data: ${jsSingle(request.body)},`);
    }
  }
  lines.push('});');
  return lines.join('\n');
}

/** Generate a Python requests snippet for the request. */
export function generatePython(request: ParsedRequest): string {
  const { base, query } = splitUrlQuery(request.url);
  const lines: string[] = [];
  lines.push('import requests');
  lines.push('');
  lines.push('response = requests.request(');
  lines.push(`    ${pyDouble(request.method)},`);
  lines.push(`    ${pyDouble(base)},`);
  if (query.length > 0) {
    lines.push('    params={');
    for (const q of query) lines.push(`        ${pyDouble(q.name)}: ${pyDouble(q.value)},`);
    lines.push('    },');
  }
  if (request.headers.length > 0) {
    lines.push('    headers={');
    for (const h of request.headers)
      lines.push(`        ${pyDouble(h.name)}: ${pyDouble(h.value)},`);
    lines.push('    },');
  }
  if (request.body !== null) {
    const bodyInfo = formBody(request.body, request.contentType);
    if (request.contentType === 'application/json') {
      let jsonLiteral: string | null = null;
      try {
        jsonLiteral = JSON.stringify(JSON.parse(request.body), null, 4);
      } catch {
        jsonLiteral = null;
      }
      if (jsonLiteral !== null) {
        lines.push(`    json=${jsonLiteral.replace(/\n/g, '\n    ')},`);
      } else {
        lines.push(`    data=${pyDouble(request.body)},`);
      }
    } else if (bodyInfo.kind === 'form') {
      lines.push('    data={');
      for (const p of bodyInfo.pairs)
        lines.push(`        ${pyDouble(p.name)}: ${pyDouble(p.value)},`);
      lines.push('    },');
    } else {
      lines.push(`    data=${pyDouble(request.body)},`);
    }
  }
  lines.push(')');
  return lines.join('\n');
}

/** Generate a Go net/http snippet for the request. */
export function generateGo(request: ParsedRequest): string {
  const { base, query } = splitUrlQuery(request.url);
  const needsStrings = request.body !== null;
  const lines: string[] = [];
  lines.push('package main');
  lines.push('');
  lines.push('import (');
  lines.push('\t"fmt"');
  if (needsStrings) lines.push('\t"io"');
  lines.push('\t"net/http"');
  if (query.length > 0) lines.push('\t"net/url"');
  if (needsStrings) lines.push('\t"strings"');
  lines.push(')');
  lines.push('');
  lines.push('func main() {');
  const target = goDouble(base);
  if (request.body !== null) {
    lines.push(`\tbody := strings.NewReader(${goDouble(request.body)})`);
    lines.push(`\treq, err := http.NewRequest(${goDouble(request.method)}, ${target}, body)`);
  } else {
    lines.push(`\treq, err := http.NewRequest(${goDouble(request.method)}, ${target}, nil)`);
  }
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  if (query.length > 0) {
    lines.push('\tq := req.URL.Query()');
    for (const q of query) lines.push(`\tq.Add(${goDouble(q.name)}, ${goDouble(q.value)})`);
    lines.push('\treq.URL.RawQuery = q.Encode()');
  }
  for (const h of request.headers) {
    lines.push(`\treq.Header.Set(${goDouble(h.name)}, ${goDouble(h.value)})`);
  }
  lines.push('');
  lines.push('\tresp, err := http.DefaultClient.Do(req)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tdefer resp.Body.Close()');
  lines.push('');
  if (needsStrings) {
    lines.push('\tout, err := io.ReadAll(resp.Body)');
    lines.push('\tif err != nil {');
    lines.push('\t\tpanic(err)');
    lines.push('\t}');
    lines.push('');
  }
  lines.push(`\tfmt.Println(${needsStrings ? 'string(out)' : 'resp.StatusCode'})`);
  lines.push('}');
  return lines.join('\n');
}

/** Generate the code snippet for one output language. */
export function generateOutput(
  request: ParsedRequest,
  language: 'js' | 'axios' | 'python' | 'go'
): string {
  switch (language) {
    case 'axios':
      return generateAxios(request);
    case 'python':
      return generatePython(request);
    case 'go':
      return generateGo(request);
    case 'js':
    default:
      return generateFetch(request);
  }
}

/** Convenience: convert a raw cURL command to code for one language. */
export function convertCurl(
  input: string,
  language: 'js' | 'axios' | 'python' | 'go'
): string | null {
  const { request } = parseCurl(input);
  if (!request) return null;
  return generateOutput(request, language);
}
