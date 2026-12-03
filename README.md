# Curl to Fetch Converter

Paste a `curl` command and instantly get the equivalent code in **JavaScript `fetch`**, **Axios**, **Python `requests`**, or **Go `net/http`**. A 100% client-side developer utility — no data ever leaves your browser.

**Live:** [curl-to-fetch-converter.itsjust.tools](https://curl-to-fetch-converter.itsjust.tools)

## Features

- Parses real-world cURL commands: flags, headers, JSON and form bodies, basic auth (`-u` and `user:pass@host`), query strings, multi-line continuations
- Four output languages rendered side by side, with the active language highlighted
- Auto-detects `Content-Type` from the body (JSON / form-encoded) when you don't declare one
- Sample presets to try instantly (`Ctrl+I` cycles through them)
- Copy the active output to the clipboard (`Ctrl+Shift+C`) with toast feedback
- Shareable state via URL, `.itsjust.json` import/export and image/PDF export
- 100% client-side — no data ever leaves your browser

## Keyboard shortcuts

| Key            | Action                    |
| -------------- | ------------------------- |
| `1` – `4`      | Switch output language    |
| `Ctrl+I`       | Insert next sample preset |
| `Ctrl+Shift+C` | Copy active output        |

## Development

```bash
npm ci
npm run build -w @itsjust/core   # build shared core first
npm run dev
npm test
```

## Deployment

```bash
docker build -t itsjust-curl-to-fetch-converter .
docker run -p 3000:3000 itsjust-curl-to-fetch-converter
```

## License

MIT
