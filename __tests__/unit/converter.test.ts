import { describe, it, expect } from 'vitest';
import {
  tokenize,
  parseCurl,
  inferContentType,
  base64Encode,
  splitUrlQuery,
  generateFetch,
  generateAxios,
  generatePython,
  generateGo,
  generateOutput,
  convertCurl,
} from '../../src/tool/converter';
import type { ParsedRequest } from '../../src/tool/types';

const requestWith = (patch: Partial<ParsedRequest> = {}): ParsedRequest => ({
  method: 'GET',
  url: 'https://api.example.com/items',
  headers: [],
  body: null,
  contentType: null,
  methodInferred: false,
  ...patch,
});

describe('tokenize', () => {
  it('splits on whitespace', () => {
    expect(tokenize('curl -X POST http://x.test')).toEqual(['curl', '-X', 'POST', 'http://x.test']);
  });

  it('keeps double-quoted strings with spaces intact', () => {
    expect(tokenize('-H "X-Test: a b"')).toEqual(['-H', 'X-Test: a b']);
  });

  it('keeps single-quoted strings verbatim, including inner double quotes', () => {
    expect(tokenize(`-d '{"a": "b c"}'`)).toEqual(['-d', '{"a": "b c"}']);
  });

  it('handles backslash line continuations including indentation', () => {
    const cmd = 'curl \\\n  -X POST \\\n  http://x.test';
    expect(tokenize(cmd)).toEqual(['curl', '-X', 'POST', 'http://x.test']);
  });

  it('unescapes escaped characters inside double quotes', () => {
    expect(tokenize('"a\\ b"')).toEqual(['a b']);
    expect(tokenize('"a\\\\b"')).toEqual(['a\\b']);
  });

  it('unescapes characters outside quotes', () => {
    expect(tokenize('curl http://x.test/a\\ b')).toEqual(['curl', 'http://x.test/a b']);
  });

  it('returns an empty list for blank input', () => {
    expect(tokenize('   \n  ')).toEqual([]);
  });
});

describe('inferContentType', () => {
  it('detects JSON objects and arrays', () => {
    expect(inferContentType('{"name":"Ada"}')).toBe('application/json');
    expect(inferContentType('[1,2,3]')).toBe('application/json');
  });

  it('detects form-urlencoded bodies', () => {
    expect(inferContentType('name=Ada&job=dev')).toBe('application/x-www-form-urlencoded');
  });

  it('detects XML bodies', () => {
    expect(inferContentType('<item id="1"/>')).toBe('application/xml');
  });

  it('falls back to text/plain', () => {
    expect(inferContentType('just some text')).toBe('text/plain');
    expect(inferContentType('')).toBe('text/plain');
  });
});

describe('base64Encode', () => {
  it('encodes basic auth credentials', () => {
    expect(base64Encode('user:pass')).toBe('dXNlcjpwYXNz');
    expect(base64Encode('')).toBe('');
  });

  it('encodes UTF-8 input as byte-level base64', () => {
    expect(base64Encode('päss:ü')).toBe('cMOkc3M6w7w=');
  });
});

describe('splitUrlQuery', () => {
  it('splits base and query params', () => {
    expect(splitUrlQuery('https://x.test/a?b=1&c=2')).toEqual({
      base: 'https://x.test/a',
      query: [
        { name: 'b', value: '1' },
        { name: 'c', value: '2' },
      ],
    });
  });

  it('keeps duplicate query keys in order', () => {
    expect(splitUrlQuery('https://x.test/?t=a&t=b').query).toEqual([
      { name: 't', value: 'a' },
      { name: 't', value: 'b' },
    ]);
  });

  it('returns the raw string for invalid URLs', () => {
    expect(splitUrlQuery('not a url')).toEqual({ base: 'not a url', query: [] });
  });
});

describe('parseCurl', () => {
  it('returns null request for empty input', () => {
    expect(parseCurl('   ')).toEqual({ request: null, error: null });
  });

  it('rejects commands that do not start with curl', () => {
    const result = parseCurl('wget https://x.test');
    expect(result.request).toBeNull();
    expect(result.error).toMatch(/does not start with "curl"/);
  });

  it('rejects when no URL is present', () => {
    expect(parseCurl('curl -X POST').error).toMatch(/No URL/);
  });

  it('parses a plain GET', () => {
    const result = parseCurl('curl https://api.example.com/items');
    expect(result.request).toMatchObject({
      method: 'GET',
      url: 'https://api.example.com/items',
      body: null,
      methodInferred: true,
    });
  });

  it('prefixes https:// for scheme-less URLs', () => {
    const result = parseCurl('curl example.com/api');
    expect(result.request?.url).toBe('https://example.com/api');
  });

  it('honors an explicit -X method, even with a body', () => {
    const result = parseCurl(`curl -X PUT https://x.test/1 -d '{"a":1}'`);
    expect(result.request).toMatchObject({ method: 'PUT', methodInferred: false });
  });

  it('infers POST from a data body and GET without one', () => {
    expect(parseCurl(`curl https://x.test -d '{"a":1}'`).request?.method).toBe('POST');
    expect(parseCurl(`curl https://x.test`).request?.method).toBe('GET');
  });

  it('supports --data with = syntax and multiple data flags', () => {
    const result = parseCurl('curl https://x.test -d a=1 -d b=2');
    expect(result.request?.body).toBe('a=1&b=2');
    expect(result.request?.contentType).toBe('application/x-www-form-urlencoded');
  });

  it('encodes --data-urlencode values', () => {
    const result = parseCurl(`curl https://x.test --data-urlencode "note=hello world & more"`);
    expect(result.request?.body).toBe('note=hello%20world%20%26%20more');
    expect(result.request?.contentType).toBe('application/x-www-form-urlencoded');
  });

  it('parses headers and keeps order', () => {
    const result = parseCurl(`curl https://x.test -H "Accept: application/json" -H 'X-Api: abc'`);
    expect(result.request?.headers).toEqual([
      { name: 'Accept', value: 'application/json' },
      { name: 'X-Api', value: 'abc' },
    ]);
  });

  it('rejects headers without a name', () => {
    expect(parseCurl(`curl https://x.test -H ": no name"`).error).toMatch(/needs a name/);
  });

  it('adds Basic auth from -u and drops conflicting Authorization headers', () => {
    const result = parseCurl(`curl -u admin:secret https://x.test -H "Authorization: Bearer old"`);
    const auth = result.request?.headers.find((h) => h.name === 'Authorization');
    expect(auth?.value).toBe(`Basic ${base64Encode('admin:secret')}`);
    expect(result.request?.headers.filter((h) => h.name === 'Authorization')).toHaveLength(1);
  });

  it('treats -u without a colon as user with empty password', () => {
    const result = parseCurl('curl -u admin https://x.test');
    expect(result.request?.headers[0]?.value).toBe(`Basic ${base64Encode('admin:')}`);
  });

  it('extracts credentials from the URL itself', () => {
    const result = parseCurl('curl https://user:pass@x.test/');
    expect(result.request?.url).toBe('https://x.test/');
    expect(result.request?.headers[0]?.value).toBe(`Basic ${base64Encode('user:pass')}`);
  });

  it('prefers declared Content-Type over inference', () => {
    const result = parseCurl(`curl https://x.test -H "Content-Type: text/csv" -d 'a,b'`);
    expect(result.request?.contentType).toBe('text/csv');
  });

  it('handles --request=METHOD and long flag forms', () => {
    const result = parseCurl('curl --request=DELETE --header "X-Y: 1" https://x.test/9');
    expect(result.request).toMatchObject({
      method: 'DELETE',
      headers: [{ name: 'X-Y', value: '1' }],
    });
  });

  it('skips boolean flags and unknown flags with values', () => {
    const result = parseCurl(
      'curl -s -k --max-time 30 -X POST https://x.test -H "A: 1" -d \'{"k":"v"}\''
    );
    expect(result.request).toMatchObject({
      method: 'POST',
      url: 'https://x.test',
      body: '{"k":"v"}',
      headers: [
        { name: 'A', value: '1' },
        { name: 'Content-Type', value: 'application/json' },
      ],
    });
  });

  it('supports the `--` end-of-flags marker', () => {
    const result = parseCurl('curl -X POST https://x.test -- -H "not a header"');
    expect(result.request?.method).toBe('POST');
  });

  it('reports flags missing required values', () => {
    expect(parseCurl('curl https://x.test -X').error).toMatch(/-X\/--request requires a method/);
    expect(parseCurl('curl https://x.test -H').error).toMatch(/requires a value/);
  });

  it('parses a multi-line real-world command', () => {
    const cmd = `curl -X POST 'https://api.example.com/users?page=2' \\
  -H 'Content-Type: application/json' \\
  -H 'X-Request-Id: 42' \\
  -d '{"name":"Ada","role":"admin"}'`;
    const result = parseCurl(cmd);
    expect(result.error).toBeNull();
    expect(result.request).toMatchObject({
      method: 'POST',
      url: 'https://api.example.com/users?page=2',
      body: '{"name":"Ada","role":"admin"}',
      contentType: 'application/json',
    });
    expect(result.request?.headers).toEqual([
      { name: 'Content-Type', value: 'application/json' },
      { name: 'X-Request-Id', value: '42' },
    ]);
  });
});

describe('generateFetch', () => {
  it('emits a minimal GET', () => {
    const code = generateFetch(requestWith());
    expect(code).toBe(
      "const response = await fetch('https://api.example.com/items', {\n" +
        "  method: 'GET',\n" +
        '});'
    );
  });

  it('builds the URL object for query params', () => {
    const code = generateFetch(requestWith({ url: 'https://x.test/a?b=1&c=two words' }));
    expect(code).toContain("const url = new URL('https://x.test/a');");
    expect(code).toContain("url.searchParams.append('b', '1');");
    expect(code).toContain("url.searchParams.append('c', 'two words');");
    expect(code).toContain('const response = await fetch(url, {');
  });

  it('renders headers and a JSON body via JSON.stringify', () => {
    const code = generateFetch(
      requestWith({
        method: 'POST',
        headers: [{ name: 'Content-Type', value: 'application/json' }],
        body: '{"name":"Ada"}',
        contentType: 'application/json',
      })
    );
    expect(code).toContain("method: 'POST',");
    expect(code).toContain('body: JSON.stringify({"name":"Ada"}),');
  });

  it('emits a plain string body for non-JSON content', () => {
    const code = generateFetch(
      requestWith({ body: 'name=Ada&job=dev', contentType: 'application/x-www-form-urlencoded' })
    );
    expect(code).toContain("body: 'name=Ada&job=dev',");
  });
});

describe('generateAxios', () => {
  it('emits method, url, params, headers and data', () => {
    const code = generateAxios(
      requestWith({
        method: 'POST',
        url: 'https://x.test/a?b=1',
        headers: [{ name: 'Accept', value: '*/*' }],
        body: '{"a":1}',
        contentType: 'application/json',
      })
    );
    expect(code).toContain("import axios from 'axios';");
    expect(code).toContain("method: 'post',");
    expect(code).toContain("url: 'https://x.test/a',");
    expect(code).toContain('params: {');
    expect(code).toContain('headers: {');
    expect(code).toContain('data: {"a":1},');
  });

  it('splits form bodies into an object', () => {
    const code = generateAxios(
      requestWith({ body: 'name=Ada&job=dev', contentType: 'application/x-www-form-urlencoded' })
    );
    expect(code).toContain('data: {');
    expect(code).toContain("'name': 'Ada',");
  });
});

describe('generatePython', () => {
  it('emits a requests.request call', () => {
    const code = generatePython(
      requestWith({
        method: 'POST',
        url: 'https://x.test/a?b=1',
        headers: [{ name: 'Accept', value: 'application/json' }],
        body: '{"a":1}',
        contentType: 'application/json',
      })
    );
    expect(code).toContain('import requests');
    expect(code).toContain('"POST"');
    expect(code).toContain('params={');
    expect(code).toContain('headers={');
    expect(code).toContain('json=');
  });

  it('falls back to data= for non-JSON bodies', () => {
    const code = generatePython(
      requestWith({ body: 'a=b', contentType: 'application/x-www-form-urlencoded' })
    );
    expect(code).toContain('data={');
    expect(code).toContain('"a": "b",');
  });
});

describe('generateGo', () => {
  it('emits a net/http program with headers and query params', () => {
    const code = generateGo(
      requestWith({
        method: 'PUT',
        url: 'https://x.test/a?b=1',
        headers: [{ name: 'X-Api', value: 'abc' }],
        body: '{"a":1}',
        contentType: 'application/json',
      })
    );
    expect(code).toContain('package main');
    expect(code).toContain('strings.NewReader');
    expect(code).toContain('http.NewRequest("PUT"');
    expect(code).toContain('q.Add("b", "1")');
    expect(code).toContain('req.Header.Set("X-Api", "abc")');
    expect(code).toContain('net/url');
  });

  it('emits a nil body for GET requests', () => {
    const code = generateGo(requestWith());
    expect(code).toContain('http.NewRequest("GET", "https://api.example.com/items", nil)');
    expect(code).not.toContain('strings.NewReader');
  });
});

describe('generateOutput / convertCurl', () => {
  it('dispatches to the requested language', () => {
    const request = requestWith();
    expect(generateOutput(request, 'python')).toContain('import requests');
    expect(generateOutput(request, 'go')).toContain('package main');
    expect(generateOutput(request, 'axios')).toContain('axios');
    expect(generateOutput(request, 'js')).toContain('fetch');
  });

  it('converts a full cURL command in one call', () => {
    const code = convertCurl(`curl -u a:b https://x.test/?q=1 -d '{"v":2}'`, 'python');
    expect(code).toContain('Basic ');
    expect(code).toContain('params={');
  });

  it('returns null for unparseable input', () => {
    expect(convertCurl('', 'js')).toBeNull();
    expect(convertCurl('wget x', 'js')).toBeNull();
  });
});
