# Yörünge — Personal Study & Learning Workspace

> **Language:** **English** · [Türkçe](README.tr.md)

[![CI](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/ci.yml/badge.svg)](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/pages.yml/badge.svg)](https://github.com/MiraGunesOrhan/yorunge/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-17483f.svg)](LICENSE)
[![Languages](https://img.shields.io/badge/Lang-TR%20%7C%20EN-2e7d6b.svg)](#language-support-tr--en)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-4f7fa3.svg)](#project-architecture)

> **Live Demo:** https://miragunesorhan.github.io/yorunge/

**Yörünge** is a **free, open-source, no-account, local-first** study and learning workspace built for university courses, foreign languages, programming, exam prep, reading, and personal growth.

It sends no data to any server, requires no sign-up, and runs directly in the browser (or on GitHub Pages) with zero runtime dependencies.

---

## Key Features

| Area | Features |
| :--- | :--- |
| **Clean Start & Onboarding Guide** | Starts completely empty with zero personal data or dummy records. Includes a dismissible, reopenable step-by-step getting started guide. |
| **Dynamic Courses & Learning Areas** | Create as many courses or learning areas as you need (e.g., English, Software, Math, Reading); sort by priority or name, assign colors and weekly targets, **archive** (preserving historical reports), or delete. |
| **Topics & Subtopics** | Add topics per area with progress percentage (`0–100%`), target duration, target date, and notes; reorder with `↑`/`↓` buttons. |
| **Focus Timer** | Start a live focus session for a course/topic, take breaks, resume, finish & save, or cancel. Break time is automatically excluded from net study duration; active sessions survive page reloads and duplicate saves are prevented. |
| **Stopwatch** | High-precision `00:00:00.0` (100 ms) stopwatch with Start / Pause / Resume, split **Lap** table, reset, reload persistence, and one-click transfer into a study log entry. |
| **Weekly Study Planner** | Navigate any week or year, add overlap-checked study blocks, track status (`Planned` / `Completed` / `Not completed`) and planned vs. actual net duration separately, and add daily quick tasks. |
| **Progress & Reports** | Daily, weekly, monthly, and all-time net duration summaries; **last-4-weeks bar chart**, course time distribution preserving archived areas, and weekly goal completion rate. |
| **Reading & Habit Tracker** | Add books/readings and track progress bars via page and minute logs; track daily habit streaks with future dates locked. |
| **Goals, Exams & Grade Calculator** | Automatic countdown for dated goals and exams (past dates move automatically out of the "Upcoming" list). Define custom grading weights per course with an explicit warning before calculation if weights do not total `100%`. |
| **Language Support (`TR / EN`)** | Instant Turkish–English switching from the top bar (`🌐 EN` / `🌐 TR`) or Settings, including full localization of dates, durations, notifications, and validation messages. |
| **Optional On-Device AI** | Uses the browser's built-in `LanguageModel` API where supported, and clearly reports when unavailable. No external API keys or third-party chat links. |
| **Themes, PWA & Accessibility** | System-aware light/dark mode (WCAG AA contrast), keyboard and screen-reader accessible UI, responsive mobile layout, and installable PWA support. |

---

## Privacy & Data Management

- **100% local storage:** All data stays inside your browser's `localStorage` and is never sent to any server or third-party service.
- **Browser storage keys used:**
  - `yorunge-workspace-v2` — Workspace data (`schemaVersion: 2`)
  - `yorunge-theme` — Light/dark theme preference (`light` / `dark`)
  - `yorunge-lang` — Interface language preference (`tr` / `en`)
- **Sync boundary:** There is no automatic sync across devices or browsers. Clearing browser storage may remove local records.
- **JSON Backup & Import:** From *Settings & Data Management*, export all your data to JSON in one click, move it to another device with schema-validated (`validateState`) import, or wipe all local data with confirmation. Existing data stays intact if a corrupted or invalid file is uploaded.

---

## Project Architecture

Yörünge requires no build step and no external npm packages; it runs both by opening `index.html` directly (`file://`) and on any static host (GitHub Pages, Cloudflare Pages, Netlify).

```text
yorunge/
├── index.html                        # Main app shell, views, and accessible dialogs
├── styles.css                        # Light/dark theme variables and responsive layout
├── icon.svg                          # Application icon
├── manifest.webmanifest              # PWA manifest
├── .nojekyll                         # GitHub Pages static publishing marker
├── src/
│   ├── i18n.js                       # Turkish / English dictionary, interpolation, and duration formatting
│   ├── model.js                      # Pure business logic (timer, stopwatch, reports, grades, validators)
│   ├── storage.js                    # localStorage persistence, schema migration, and strict validation
│   └── app.js                        # XSS-safe (no innerHTML) DOM rendering and interaction layer
├── tests/
│   ├── model.test.mjs                # Unit tests for model, stopwatch, timer, reports, and grades
│   ├── i18n.test.mjs                 # TR/EN key parity and placeholder consistency tests
│   └── dom-ids.test.mjs              # DOM ID integrity, no-innerHTML guard, and privacy checks
└── .github/
    ├── workflows/
    │   ├── ci.yml                    # Automated syntax check and unit test CI workflow
    │   └── pages.yml                 # Automated GitHub Pages deployment workflow
    └── ISSUE_TEMPLATE/               # Bug report and feature request templates
```

---

## Running Locally & Testing

### 1. Open Directly in the Browser

Clone the repository and open `index.html` in any modern browser:

```bash
git clone https://github.com/MiraGunesOrhan/yorunge.git
cd yorunge
```

Or serve it with a simple local HTTP server:

```bash
npx serve .
# or with Python 3:
python -m http.server 8080
```

### 2. Run Automated Tests

Node.js 20+ is sufficient (no `npm install` required):

```bash
node --check src/i18n.js
node --check src/model.js
node --check src/storage.js
node --check src/app.js
node --test tests/*.test.mjs
```

---

## Deploy Your Own GitHub Pages Instance

1. **Fork** this repository to your GitHub account.
2. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` automatically publishes your app via `.github/workflows/pages.yml`.

---

## Language Support (TR / EN)

- The default UI language is **Turkish**, with full **English** support built in.
- Switch instantly between English and Turkish using the **`🌐 EN` / `🌐 TR`** button in the top bar or inside *Settings & Data Management*.
- Whenever new UI text is added, `tests/i18n.test.mjs` enforces that both `tr` and `en` keys (and placeholders) exist in `src/i18n.js`.

---

## Contributing & License

- See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.
- See [CHANGELOG.md](CHANGELOG.md) for release history.
- Released under the [MIT License](LICENSE).
