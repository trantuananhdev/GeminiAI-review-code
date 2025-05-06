AI Code Review Extension (GitLab‑first)
======================================

This project is a Chrome extension that uses Google Gemini (currently Gemini 2.5 Flash) to assist with code review directly on merge request pages.

It is designed as a **review assistant**, not a fully automated reviewer: it surfaces issues, ranks them by severity, and proposes comments, while leaving the final decision to the human reviewer.


1. Scope and current limitations
--------------------------------

At the time of writing, the extension is intentionally conservative in scope:

- Supported platform (stable): **GitLab merge requests** with URLs of the form  
  `https://gitlab.com/<group>/<project>/-/merge_requests/<id>`.
- GitHub pull requests: **not yet supported in a reliable way**. Parsers and URL patterns for GitHub are experimental and should not be relied on for regular work.
- The extension does **not** post comments automatically to GitLab or GitHub. Instead, it generates suggested comments that the reviewer can copy into the discussion.


2. Requirements
---------------

- Google Gemini API key for a project with access to **Gemini 2.5 Flash**.
- Recent Chrome (or Chromium‑based) browser with extension developer mode enabled.
- Node.js environment to build the project from source.


3. Building and loading the extension
-------------------------------------

From the repository root:

```bash
npm install
npm run build
```

This compiles the TypeScript sources and prepares the extension under:

- `dist/extension/` – packaged extension directory (manifest, background, content, sidebar).

To load it into Chrome:

1. Navigate to `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select the `dist/extension` directory.
4. Confirm that the extension appears and is enabled.


4. Initial configuration
------------------------

4.1. Obtaining a Gemini API key

To use this extension, you need a Google Gemini API key with access to Gemini 2.5 Flash. Follow these steps:

1. **Access Google AI Studio**
   - Navigate to [https://aistudio.google.com/](https://aistudio.google.com/)
   - Sign in with your Google account.

2. **Select or create a Gemini project**
   - If you already have a project, select it from the project dropdown (usually shown in the top-left area).
   - If you need to create a new project:
     - Click on the project selector or "Create new project".
     - Provide a project name (e.g., "Code Review Assistant").
     - Confirm project creation.

3. **Navigate to API keys**
   - In the left sidebar or main navigation, locate and click **"Get API key"** or **"API keys"**.
   - Alternatively, you may find this under project settings or configuration menus.

4. **Create an API key**
   - If you see an existing API key listed, you can reuse it (ensure it has not been restricted in ways that would block this extension).
   - To create a new key:
     - Click **"Create API key"** or **"Generate API key"**.
     - Choose the project you want to associate the key with.
     - The key will be generated and displayed as a string (typically starting with `AIza...`).

5. **Copy the API key**
   - Select and copy the entire API key string.
   - **Important**: The API key is different from:
     - Project ID (e.g., `projects/974584446351`)
     - Project number (e.g., `974584446351`)
     - Project name (e.g., "Default Gemini Project")
   - You need the actual API key string, which is a long alphanumeric token.

6. **Security notes**
   - Keep your API key private. Do not commit it to version control or share it publicly.
   - The extension stores the key in Chrome's sync storage, which is encrypted and tied to your browser profile.
   - If you suspect your key has been compromised, revoke it in Google AI Studio and generate a new one.

4.2. First use on a GitLab merge request

1. Open a GitLab MR, for example  
   `https://gitlab.com/<group>/<project>/-/merge_requests/<id>`.
2. Click the extension’s toolbar icon. A right‑hand sidebar titled **AI Code Review** should appear.
3. In the input field labelled `Gemini API Key`, paste your API key.
4. Select the desired language for reviews (English or Vietnamese).
5. Press the **Review** button.

The API key and language selection are stored in Chrome’s sync storage and will be reused across tabs and sessions for the same browser profile.


5. How the review output is organized
-------------------------------------

After the review completes, the sidebar shows three layers of information:

1. **Overview**
   - Total number of files and issues.
   - Counts of issues by severity: Critical, Major, Minor, Nits.
   - Controls:
     - Toggle all: expand or collapse all groups.
     - Filters:
       - Only Critical/Major.
       - Hide Nits.

2. **Severity groups**
   - Issues grouped by severity: Critical, Major, Minor, Nits.
   - Critical and Major groups are expanded by default; others are collapsed.

3. **File‑level detail**
   - Within each severity group, issues are grouped by file.
   - For each file:
     - A header with the file name and the number of issues in that file.
     - For each issue:
       - A short title with its type and approximate location.
       - A concise explanatory message.
       - A collapsible **Suggestion** section with additional explanation or example code.
       - A **Copy PR comment** button that places a suggested comment on the clipboard, ready to paste into the merge request discussion.

If Gemini returns an answer that cannot be parsed as the expected JSON structure, the extension falls back to a simpler view that shows the raw model responses per file.


6. Typical workflow for a reviewer
----------------------------------

On a GitLab merge request:

1. Open the sidebar and trigger a review.
2. In the **Overview**, look at the counts by severity to understand how “risky” the MR appears.
3. Expand the **Critical** and **Major** groups and inspect issues per file.
4. For issues that you agree with, press **Copy PR comment**, paste the comment into the appropriate thread in GitLab, and adjust the wording if necessary.
5. Optionally inspect Minor and Nits, focusing on style and small cleanups.

The tool is intentionally designed to be advisory: the human reviewer remains in control over which findings and suggestions are considered and which are turned into actual review comments.


7. Troubleshooting
------------------

- The sidebar does not appear:
  - Confirm that you are on a GitLab MR page with path `/-/merge_requests/…`.
  - Check `chrome://extensions` and ensure the extension is enabled and loaded from `dist/extension`.
- The tool reports “No diff files detected on this page”:
  - The DOM structure may have changed compared to what the parser expects. This is more likely on non‑standard themes or after GitLab UI updates.
- Gemini returns errors:
  - Ensure the API key is valid and has access to Gemini 2.5 Flash.
  - Network or quota issues will be reflected in the error message printed in the sidebar.


8. Support
----------

If you find this extension useful and would like to support its development and maintenance, you can contribute through:

Contributions are entirely optional. The project remains open source and available for use regardless of support.

For technical contributions (bug reports, feature requests, code improvements), please refer to the [Developer Guide](DEVELOPER_GUIDE.md) or open an issue in the repository.

