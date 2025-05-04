Developer Guide
================

This document describes the internal structure of the AI Code Review extension and is intended for contributors who want to extend or modify the tool.


1. High‑level architecture
--------------------------

The project is split into two main parts:

- `extension/` – Chrome extension code written in TypeScript:
  - `background/` – event‑driven background service worker.
  - `content/` – content script injected into Git hosting pages.
  - `sidebar/` – iframe UI and logic for the right‑hand review panel.
  - `popup/` – minimal popup (currently not central to the workflow).
  - `manifest.json` – Chrome extension manifest (Manifest V3).
- `core/` – reusable, host‑agnostic review logic:
  - `ai/` – prompt builder and Gemini client.
  - `git/` – GitLab/GitHub DOM parsers.
  - `review/` – orchestration of review requests and parsing of Gemini responses.

Build output is emitted to:

- `dist/core/**` – compiled version of the `core` modules.
- `dist/extension/**` – compiled extension files; this is the directory that Chrome loads.

`copy-static.js` copies the manifest and HTML/CSS assets into the `dist/` tree and mirrors `dist/core/**` into `dist/extension/core/**` so that the sidebar (a module script) can import core logic using relative paths.


2. Runtime data flow
--------------------

On a supported Git hosting page (currently GitLab MR only), the flow is:

1. **User action**  
   - The user clicks the extension action icon.
   - `extension/background/index.ts` receives the `chrome.action.onClicked` event and sends `{ action: "TOGGLE_SIDEBAR" }` to the active tab.

2. **Sidebar bootstrap (content script)**  
   - `extension/content/index.ts` listens for messages:
     - On `"TOGGLE_SIDEBAR"`, it injects or removes an `<iframe>` pinned to the right edge of the page. The iframe source is `sidebar/sidebar.html` (exposed via `web_accessible_resources` in the manifest).
     - On `"GET_FILES"`, it inspects the current page DOM, calls `parseGitLab()` (or, in the future, `parseGitHub()`), and returns an array of `{ name, diff }`.

3. **User triggers review (inside sidebar iframe)**  
   - `extension/sidebar/sidebar.ts` runs as a module in the iframe:
     - Reads API key and preferred language (`reviewLang`) from `chrome.storage.sync`.
     - When the user clicks **Review**, it sends `"GET_FILES"` to the tab’s content script.
     - Receives the array of file diffs and calls `reviewFiles(files, apiKey, lang)`.

4. **Review engine and Gemini call**  
   - `core/review/reviewEngine.ts`:
     - Computes a lightweight “context” string via `loadContext` for the set of files.
     - For each file `{ name, diff }`, builds a prompt:
       - `buildPrompt(file.name, file.diff, context, lang)` from `core/ai/promptBuilder.ts`.
     - Calls `geminiReview(prompt, apiKey)` from `core/ai/geminiClient.ts`.
     - Attempts to parse the model output as JSON using `extractJsonObject`, producing:
       - `summary`, `verdict`, and an `issues[]` array (see below).
     - If parsing fails, records the raw text for fallback display.

5. **Rendering structured results**  
   - The sidebar receives an array of `FileReviewResult` objects and renders:
     - Overview counts.
     - Severity‑grouped accordions.
     - Per‑file issue lists with copyable PR comments.


3. Gemini prompt and response contract
--------------------------------------

`core/ai/promptBuilder.ts` defines:

```ts
export type ReviewLanguage = "en" | "vi";

export function buildPrompt(
  file: string,
  diff: string,
  context: string | undefined,
  lang: ReviewLanguage = "en"
): string;
```

The prompt:

- Describes the reviewer persona (senior engineer, focus on correctness, security, performance, maintainability).
- Includes optional repository context and the unified diff for a single file.
- Instructs Gemini to respond **only with JSON** following this schema:

```ts
interface ReviewIssue {
  severity: "critical" | "major" | "minor" | "nit";
  type: "bug" | "design" | "security" | "performance" | "style";
  location: string;
  message: string;
  suggestion: string;
  comment: string;
}

interface FileReviewResult {
  file: string;
  summary: string;
  verdict: "APPROVE" | "APPROVE_WITH_NITS" | "REQUEST_CHANGES";
  issues: ReviewIssue[];
  raw?: string; // original text, kept for fallback UI
}
```

The `lang` parameter is used to request English or Vietnamese output for all natural‑language fields (`summary`, `message`, `suggestion`, `comment`).


4. Error handling and JSON fallback
-----------------------------------

`extractJsonObject` in `core/review/reviewEngine.ts` is deliberately defensive:

- It detects and strips surrounding ```json fences if present.
- It searches for the outermost `{ … }` region and attempts to parse only that substring.
- If parsing fails, the file is recorded with:
  - Empty `summary` and `issues`.
  - `raw` containing the original Gemini response.

On the UI side, if the total number of structured issues is zero, the sidebar:

- Shows a message that no structured issues were detected.
- Provides expandable “Raw response” sections per file, so developers can inspect the underlying text and debug prompt or parsing behaviour.


5. Sidebar rendering logic
--------------------------

Key ideas in `extension/sidebar/sidebar.ts`:

- Issues are grouped in a two‑level map:  
  `Map<Severity, Map<FileName, ReviewIssue[]>>`.
- Severity order is fixed: `critical → major → minor → nit`.
- Accordion layers:
  - Top‑level **severity groups** (`<details class="sev-group">`).
  - Nested **file groups** (`<details class="file-group">` inside each severity).
- Each issue element contains:
  - A title with type and optional location.
  - A short message.
  - A `<details>` element for the suggestion body.
  - A `Copy PR comment` button that writes `issue.comment` (or falls back to `issue.message`) to the clipboard.

Language integration:

- The file maintains:

  ```ts
  type Lang = "en" | "vi";
  let currentLang: Lang = "en";
  let lastReviews: FileReviewResult[] | null = null;
  ```

- The `I18N` table provides all user‑visible labels for both languages.
- On language change:
  - `currentLang` is updated and persisted in `chrome.storage.sync`.
  - If `lastReviews` is available, `renderAccordion(lastReviews)` is called again, so the same results are re‑rendered with the new labels, without re‑invoking Gemini.


6. Storage and permissions
--------------------------

Chrome storage usage:

- `chrome.storage.sync.geminiKey` – the user’s Gemini API key.
- `chrome.storage.sync.reviewLang` – preferred display and review language.

Manifest permissions:

- `"activeTab"` – to identify and message the current tab.
- `"storage"` – for sync storage.
- `"clipboardWrite"` – to copy suggested PR comments to the clipboard.

`web_accessible_resources` in the manifest expose the sidebar HTML/CSS/JS files so that the content script’s iframe can load them.


7. Extending the project
------------------------

7.1. Improving GitHub support

To make GitHub a first‑class target:

- Harden `core/git/githubParser.ts`:
  - Use up‑to‑date selectors for GitHub’s PR diff view.
  - Consider different diff modes (split vs unified).
  - Extract a more precise “location” string for each hunk.
- Update `extension/manifest.json` if necessary:
  - Ensure `matches` patterns for `content_scripts` correctly cover PR URLs (for example, `https://github.com/*/*/pull/*`).
- Test on real PRs and iterate on selectors and parsing logic.

7.2. Adding new languages

- Extend `ReviewLanguage` and `Lang` types with the new language code.
- Extend `I18N` in `sidebar.ts` with translated labels.
- Adjust `buildPrompt` to describe the new language requirement unambiguously.
- Optionally, add a configuration mechanism so that the same codebase can be built with different language sets.

7.3. Alternative models or endpoints

- `core/ai/geminiClient.ts` currently targets `gemini-2.5-flash`. To support other models:
  - Parameterise the model name in a configuration file or via environment variables.
  - Expose a setting in the sidebar if runtime model selection is desired.
  - Consider token limits and latency when designing prompts for larger models.


8. Development workflow
-----------------------

- TypeScript configuration is defined in `tsconfig.json` with ES2020 target and DOM libs.
- Build command:

  ```bash
  npm run build
  ```

  which currently runs `tsc` followed by `copy-static.js`.

- During development:
  - Load `dist/extension` into Chrome as an unpacked extension.
  - After changes, re‑run `npm run build` and press **Reload** on the extension in `chrome://extensions`.

Unit tests and automated checks are not yet defined in this repository; contributors are encouraged to introduce testing around the parsing logic and prompt/response handling as the project evolves.

