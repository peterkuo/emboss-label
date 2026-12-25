# Emboss Label

A classic Dymo-style rotary embossing vinyl label maker that runs completely offline in the browser.

- **Live site**: https://peterkuo.github.io/emboss-label/
- **More tools**: https://peterkuo.github.io/webApps/
- **Author**: I write under the pen name **TaiOne**, which sounds like Taiwan.
- **License**: [MIT License](./LICENSE)

## Features

- **4 matte vinyl tape colors**: Matte Black, Vintage Red, Army Green, and Navy Blue with realistic Canvas 2D extruded grain, bevel highlights, recessed shadows, and stress-whitened embossed white lettering.
- **Two ways to emboss**:
  - Spin the 42-slot rotary character wheel with one thumb (or scroll wheel / arrow keys) with crisp synthesized ratchet clicks, then press the center **STAMP** plunger.
  - Type directly in English, numbers, symbols, or CJK languages with full IME composition support.
- **Cut tray & tactile foley**: Cut finished strips with a sharp shear snap into your local tray (with Undo toast).
- **High-resolution offline exports**:
  - One-click **transparent PNG** download (preserve authentic vinyl drop-shadow alpha).
  - True-scale **A4 Label Sheet** print preview with crop marks, copies (`×1 / ×2 / ×4`), native `@media print`, and 300 DPI A4 PNG download.
- **18 languages**: English, 繁體中文, 简体中文, 日本語, 한국어, Español, Português, Français, Deutsch, Italiano, Русский, Türkçe, العربية (RTL), हिन्दी, বাংলা, Bahasa Indonesia, Tiếng Việt, ไทย.
- **Zero uploads & portable offline copy**: Press **Ctrl+S** / **⌘S** (or open `?` Help) to download a single standalone `offline.html` file.

## Platforms & Install

- Works on modern phones, tablets, and desktop browsers (iOS Safari, Android Chrome, Edge, Chrome, Firefox).
- **iPhone / iPad**: Safari → Share → **Add to Home Screen** → Add.
- **Android**: Chrome → `⋮` → **Install** or **Add to Home screen**.
- Note: On iPhone/iPad, turn off the hardware silent switch to hear mechanical Web Audio clicks.

## Updates & Offline Mode

- **Browser tab / public directory**: Checks for updates automatically when opened or reloaded online.
- **Installed home screen app**: Updates only when you tap **Check for updates and install** inside `?` Help, taking effect on next launch.
- **Downloaded `offline.html`**: Fixed snapshot that never auto-updates even online. Download a fresh copy after updating.

## Privacy & Analytics

- All labels, tray items, and preferences stay strictly in your browser's `localStorage` with zero server uploads.
- Share links encode label text, color, and tape width only in the URL hash fragment (`#`), which is never sent to any server.
- Online page views on `https://peterkuo.github.io/emboss-label/` are counted using [GoatCounter](https://www.goatcounter.com/help/privacy) with a fixed path (`/emboss-label/`) and title — excluding query parameters, hash fragments, label text, localhost, and offline files.

## Local Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Version history archives are stored in `history/` (`history/index.json` is `[]` for `v001`).
