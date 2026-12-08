# Chicken Machine — custom head upload

This package keeps the existing Chicken Machine website and adds a custom photo upload flow. Existing preset conversions are unchanged. For uploaded photos, the browser sends the uploaded image and the original Chicken Machine template to the server, and the server uses the OpenAI Images edit API to replace only the template's fish head. A transparent edit mask restricts the edit to the head area so the body and background are protected as much as possible.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Set your OpenAI API key as an environment variable named `OPENAI_API_KEY` (do not put the key in `index.html` or commit it to source control).
4. Run `npm start`.
5. Open `http://localhost:3000`.

The server exposes `POST /api/head-swap` and returns `{ "imageDataUrl": "data:image/png;base64,..." }` to the page. Uploaded photos are sent to the configured image service for editing. The server does not save uploaded files to disk.

## Deploy

Deploy this folder to a Node.js host that supports server-side environment variables. Set `OPENAI_API_KEY` in the host's secret/environment-variable settings and start with `npm start`. The static site and `/api/head-swap` endpoint must share the same origin.

The browser limits uploads to JPG, PNG or WEBP files up to 12 MB. The server applies the same size and file-type limits.
