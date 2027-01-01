# Contributing to Yörünge

Thank you for your interest in improving **Yörünge**!

## Core Principles

1. **Zero build, zero external runtime dependencies:** Keep the app runnable directly from static files (`index.html`, `styles.css`, `src/*.js`) both via `file://` and static hosting (GitHub Pages).
2. **Privacy & public safety first:** Never commit personal names, personal schedules, grades, API keys, secrets, or links to private accounts/chats.
3. **XSS safety:** Do not use `innerHTML` anywhere in `src/*.js`. Construct DOM elements with `document.createElement` and `textContent`.
4. **Bilingual parity (`TR` & `EN`):** Every new UI string must be added to both `tr` and `en` maps in `src/i18n.js` with matching `{param}` placeholders.
5. **Accessible themes & responsive layout:** Use CSS palette variables in `styles.css`, maintain WCAG AA contrast in both light and dark modes, and avoid horizontal overflow on mobile viewports.

## Local Verification

Before opening a pull request, run syntax checks and the full Node.js test suite (Node 20+):

```bash
node --check src/i18n.js
node --check src/model.js
node --check src/storage.js
node --check src/app.js
node --test tests/*.test.mjs
```

All tests must pass cleanly.
