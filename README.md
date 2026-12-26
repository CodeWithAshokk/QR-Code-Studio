# QR Code Studio — Pro Generator & Customizer

A zero-dependency, 100% client-side **QR Code Studio** built with pure HTML5, CSS3 (Grid/Flexbox), and Vanilla JavaScript. Open `index.html` directly in any browser—no build step, server, or network requests required.

## Features

- **Pure-JS ISO/IEC 18004 QR Encoder (`qr-encoder.js`):** Versions 1–40, error correction `L / M / Q / H`, automatic Numeric / Alphanumeric / UTF-8 Byte mode selection, Reed-Solomon GF(256) parity & interleaving, BCH format/version encoding, and full 8-mask penalty evaluation.
- **Dual Canvas & SVG Renderer (`qr-renderer.js`):** Shared mathematical layout engine powering HiDPI `<canvas>` live previews, high-res PNG exports (`256px`–`2048px`), and lossless vector `<svg>` markup.
- **6 Encoding Modes:** URL (with auto-`https://` validation), Plain Text, Wi-Fi, vCard 3.0, Email (`mailto:`), and SMS / Phone (`SMSTO:` / `tel:`), plus an Encoded Payload Preview.
- **Luminous Atelier Studio UI (`index.html`, `styles.css`, `app.js`):**
  - Palette-synced ambient aurora stage & drafting grid
  - **Studio**, **Scanner** (live reticle + laser sweep), and **Poster** (editable mockup caption) preview modes
  - Subtle mouse-reactive 3D card tilt & specular glare
  - 6 curated one-click palettes with mini-QR contrast swatches
  - Solid, Linear (draggable compass angle dial + quick snaps), and Radial gradients
  - Square, Rounded, Dots, and Diamond modules; Square, Rounded, Leaf, and Circle finder eyes; independent eye colors
  - Local drag-and-drop brand logo embedding (PNG, JPG, SVG, WebP) with automatic module clearance and EC `H` upgrade
  - Real-time 4-segment scannability meter, WCAG `4.5:1` contrast warnings, Light/Dark themes, Shuffle (`Alt+S`), Theme toggle (`Alt+T`), and Reset

## Quick Start

- **Offline:** Double-click `index.html`.
- **With Clipboard Copy (`ClipboardItem`):** Serve locally over `http://localhost` or `http://127.0.0.1` (e.g., VS Code Live Server or any static file server).

## Files

| File | Description |
| :--- | :--- |
| `index.html` | Accessible studio markup and SVG icons |
| `styles.css` | Light/Dark theme tokens, CSS Grid layout, animations, and responsive rules |
| `qr-encoder.js` | Pure-JS ISO/IEC 18004 QR matrix encoder (Versions 1–40) |
| `qr-renderer.js` | Shared-layout Canvas/SVG renderer, scannability analyzer, and exporters |
| `app.js` | State controller, payload builders, presets, logo handler, and interactions |
