<p align="center">
  <img src="assets/icon.svg" alt="Unfold" width="96">
</p>

<h1 align="center">Unfold</h1>

<p align="center">
  Turn photos, scans and PDFs into structured text you can read, copy, search and hear.<br>
  Runs entirely in the browser. No upload, no server, no API key.
</p>

<p align="center">
  <a href="https://nexoratechsolutions.github.io/unfold/" target="_blank" rel="noopener">
    <img src="https://img.shields.io/badge/Open%20Unfold-0d7263?style=for-the-badge&labelColor=131110" alt="Open Unfold" height="64">
  </a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-0d7263?style=flat-square" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Runs%20in-Browser-0d7263?style=flat-square" alt="Runs in browser">
  <img src="https://img.shields.io/badge/Works-Offline-0d7263?style=flat-square" alt="Works offline">
  <img src="https://img.shields.io/badge/No%20Build%20Step-0d7263?style=flat-square" alt="No build step">
</p>

<p align="center">
  <img src="assets/screenshot-wide.png" alt="Unfold workspace with OCR output, layout overlay and speech controls" width="880">
</p>

## Features

- **OCR in the browser.** Drop in an image, scan or PDF and get structured blocks with layout and reading order.
- **Exports that fit your tool.** Save as DocLang, Markdown, HTML or JSON.
- **Read aloud.** English, Urdu and 15+ neural voices, plus system speech as a fallback.
- **Urdu and right-to-left text.** Handles Nastaliq and mixed English/Urdu pages.
- **Local library.** Search, bookmark, annotate and re-open past documents offline.
- **Extractive assistant.** Summaries, outlines, entities, definitions, notes and document classification with no cloud call.

## Try it

**[nexoratechsolutions.github.io/unfold](https://nexoratechsolutions.github.io/unfold/)**

### Run locally

```bash
python3 tools/serve.py 8000
# open http://127.0.0.1:8000
```

The dev server sends `COOP` and `COEP` headers so ONNX Runtime can use multiple WASM threads. For static hosts, `_headers` has the same rules for Netlify and Cloudflare Pages.

## Engines

| Engine | Model | Runs on | Download |
| --- | --- | --- | --- |
| **LiteParse** (default) | OCRia Nano 8.1M + 17M layout net | CPU, Web Worker | ~54 MB once |
| **In this browser** | Granite Docling 258M | WebGPU, WASM fallback | ~385 MB once |
| **Docling V2 endpoint** | granite-docling-v2-500m / 2B | Your own OpenAI-compatible server | none |
| **Sample output** | Reference parse | Included in the page | none |

LiteParse is the default because it is small and works on any CPU. Granite Docling 258M needs WebGPU to be fast. Docling V2 500M has no browser runtime yet, so Unfold connects to a server you control instead.

## Voices

| Engine | Details |
| --- | --- |
| **sanoTTS** (WebAssembly) | 28 voices in 15 languages. 337 KB to 9.1 MB per voice, cached on first use. |
| **Urdu neural voice** | 443K parameters, about 1.6 MB, runs on CPU. |
| **Web Speech API** | Zero download, uses system voices. |

Playback streams sentence by sentence. Voices can be downloaded per language, previewed, unloaded and managed from the voice studio. Speed and voice character controls apply to playback and WAV export.

## Privacy

Everything runs in the tab: OCR, speech, language detection, the library and the assistant. Network access is only used to download model and voice weights on first use. If you choose the endpoint engine, the page is sent to the URL you configured.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| <kbd>Space</kbd> | Play or pause speech |
| <kbd>←</kbd> / <kbd>→</kbd> | Previous or next sentence |
| <kbd>Esc</kbd> | Stop speech |
| <kbd>?</kbd> | Show all shortcuts |
| <kbd>L</kbd> | Open library |
| <kbd>A</kbd> | Open assistant |
| <kbd>Cmd/Ctrl</kbd> + <kbd>Enter</kbd> | Run OCR |

## Deploy

Every push to `main` deploys to GitHub Pages through [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

GitHub Pages cannot set custom response headers, so `sw.js` adds `COOP`, `COEP` and `CORP` to same-origin responses to enable `SharedArrayBuffer`. Any static host also works. Use `_headers` on Netlify or Cloudflare Pages to set those headers at the edge.

## More details

<details>
<summary><strong>Project layout</strong></summary>

```text
index.html               App shell
css/app.css              Hand-written styles, no framework
js/app.js                State, uploads, PDF, rendering, exports
js/doclang.js            DocLang parser and MD/HTML/JSON export
js/engines.js            Device detection and engine selection
js/worker.js             Granite Docling 258M worker
js/liteparse-worker.js   LiteParse and OCRia Nano worker
js/ocr-urdu-worker.js    Tesseract.js Urdu fallback
js/speak.js              Streaming speech playback
js/studio.js             Voice studio
js/library.js            IndexedDB library, bookmarks and notes
js/assistant.js          Extractive summaries and retrieval
js/langid.js             Offline language detection
tts/                     eSpeak NG and Urdu voice WASM
tts/sanotts/             sanoTTS runtime WASM
samples/                 Demo pages and reference DocLang
models.html              Full model and voice specs
bench.html               OCR benchmark
bench-tts.html           Voice benchmark and stress tests
tools/serve.py           Local dev server
```

No build step and no bundler. `transformers.js` and `pdf.js` load only when needed. First paint is about 60 KB of HTML, CSS and JS.

</details>

<details>
<summary><strong>Model support and limits</strong></summary>

- **Nastaliq OCR is hard.** Tesseract reaches 57.8% character error rate on the sample and OCRia Nano reaches 74.7%. The UI warns before running Urdu.
- **No WebGPU means slow Docling.** CPU inference runs at roughly 0.4 to 1.5 tokens per second. Use LiteParse or a V2 endpoint instead.
- **PDFs are rasterised in the tab.** The first 12 pages are rendered at 1500 px and parsed page by page.
- **DocLang is not Docling JSON.** JSON export is a flat element list with bounding boxes.
- **The assistant is extractive.** It quotes and ranks the page's own sentences. It does not rewrite, abstract or translate.
- **The sample parse is hand-authored** for the demo and labelled that way in the UI.
- **Low-end devices are detected automatically.** The app picks a performance tier and caps queued audio and loaded voices. You can override it in the studio.

</details>

<details>
<summary><strong>Voice studio and custom packs</strong></summary>

- Import sanoTTS or piperlite voice packs from a file or URL. Every declared size and SHA-256 is verified before use.
- Browse installed and remote voices with measured sizes, parameter counts, licenses and sources.
- Run the built-in benchmark and stress tests on your own hardware.
- Download models in the background, resume interrupted downloads, and unload voices without deleting their files.

</details>

<details>
<summary><strong>Server setup for Docling V2</strong></summary>

```bash
vllm serve ibm-granite/granite-docling-v2-500m \
  --served-model-name granite-docling-v2-500m \
  --max-model-len 32768 \
  --allowed-origins '["https://your-site.example"]'
```

`--allowed-origins` is required because the browser calls the endpoint directly. The model only accepts `<doclang>` task prompts.

</details>

## Credits and license

Unfold is released under the [MIT License](LICENSE) by [Nexoratech Solutions](https://github.com/nexoratechsolutions).

Third-party components and models keep their own licenses. See [LICENSES.md](LICENSES.md) for details. Model references: [granite-docling-v2-500m](https://huggingface.co/ibm-granite/granite-docling-v2-500m), [granite-docling-258M](https://huggingface.co/ibm-granite/granite-docling-258M), [LiteParse / OCRia Nano](https://www.npmjs.com/package/@llamaindex/liteparse-wasm).
