import { reviewFiles } from "../../core/review/reviewEngine.js";

type FileDiff = { name: string; diff: string };
type Severity = "critical" | "major" | "minor" | "nit";
type IssueType = "bug" | "design" | "security" | "performance" | "style";
type Lang = "en" | "vi";
type ReviewIssue = {
  severity: Severity;
  type: IssueType;
  location: string;
  message: string;
  suggestion: string;
  comment: string;
};
type FileReviewResult = {
  file: string;
  summary: string;
  verdict: "APPROVE" | "APPROVE_WITH_NITS" | "REQUEST_CHANGES";
  issues: ReviewIssue[];
  raw?: string;
};

const apiInput = document.getElementById("apiKey") as HTMLInputElement;
const langSelect = document.getElementById("langSelect") as HTMLSelectElement;
const reviewBtn = document.getElementById("reviewBtn") as HTMLButtonElement;
const closeBtn = document.getElementById("closeBtn") as HTMLButtonElement;
const resultsEl = document.getElementById("results") as HTMLDivElement;

const SEVERITY_ORDER: Severity[] = ["critical", "major", "minor", "nit"];
const SEVERITY_LABEL: Record<Severity, { en: string; vi: string }> = {
  critical: { en: "Critical", vi: "Nghiêm trọng" },
  major: { en: "Major", vi: "Lớn" },
  minor: { en: "Minor", vi: "Nhỏ" },
  nit: { en: "Nits", vi: "Lặt vặt" }
};

const I18N: Record<Lang, {
  overview: string;
  filesLabel: string;
  issuesLabel: string;
  onlyCM: string;
  hideNits: string;
  copyComment: string;
  copied: string;
  copyFailed: string;
  suggestion: string;
  noIssues: string;
  rawResponse: string;
}> = {
  en: {
    overview: "Overview",
    filesLabel: "Files",
    issuesLabel: "Issues",
    onlyCM: "Only Critical/Major",
    hideNits: "Hide Nits",
    copyComment: "Copy PR comment",
    copied: "Copied",
    copyFailed: "Copy failed",
    suggestion: "Suggestion",
    noIssues: "No structured issues detected.",
    rawResponse: "Raw response"
  },
  vi: {
    overview: "Tổng quan",
    filesLabel: "File",
    issuesLabel: "Vấn đề",
    onlyCM: "Chỉ hiện Critical/Major",
    hideNits: "Ẩn Nits",
    copyComment: "Copy bình luận PR",
    copied: "Đã copy",
    copyFailed: "Copy lỗi",
    suggestion: "Gợi ý",
    noIssues: "Không phát hiện vấn đề có cấu trúc.",
    rawResponse: "Phản hồi thô"
  }
};

let currentLang: Lang = "en";
let lastReviews: FileReviewResult[] | null = null;

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function countIssuesBySeverity(reviews: FileReviewResult[]) {
  const counts: Record<Severity, number> = {
    critical: 0,
    major: 0,
    minor: 0,
    nit: 0
  };
  for (const r of reviews) {
    for (const i of r.issues || []) counts[i.severity]++;
  }
  return counts;
}

function groupIssues(reviews: FileReviewResult[]) {
  // severity -> file -> issues
  const grouped = new Map<Severity, Map<string, ReviewIssue[]>>();
  for (const sev of SEVERITY_ORDER) grouped.set(sev, new Map());

  for (const r of reviews) {
    for (const issue of r.issues || []) {
      const byFile = grouped.get(issue.severity)!;
      const list = byFile.get(r.file) || [];
      list.push(issue);
      byFile.set(r.file, list);
    }
  }

  // sort issues inside each file (type then location)
  for (const [, byFile] of grouped) {
    for (const [file, list] of byFile) {
      list.sort((a, b) => {
        if (a.type !== b.type) return a.type.localeCompare(b.type);
        return (a.location || "").localeCompare(b.location || "");
      });
      byFile.set(file, list);
    }
  }

  return grouped;
}

function setAllDetailsOpen(open: boolean) {
  resultsEl.querySelectorAll("details").forEach((d) => {
    (d as HTMLDetailsElement).open = open;
  });
}

function renderAccordion(reviews: FileReviewResult[]) {
  lastReviews = reviews;
  const t = I18N[currentLang];
  const counts = countIssuesBySeverity(reviews);
  const totalIssues = Object.values(counts).reduce((a, b) => a + b, 0);
  const grouped = groupIssues(reviews);

  resultsEl.innerHTML = "";

  // Overview + controls
  const overview = document.createElement("div");
  overview.className = "overview";
  overview.innerHTML = `
    <div class="overview-row">
      <div class="overview-title">${t.overview}</div>
      <div class="overview-actions">
        <button class="btn-secondary" id="toggleAllBtn" type="button" title="Toggle expand/collapse for all groups">Expand all</button>
      </div>
    </div>
    <div class="overview-meta">
      <span class="pill">${t.filesLabel}: ${reviews.length}</span>
      <span class="pill">${t.issuesLabel}: ${totalIssues}</span>
      <span class="pill pill-critical">C: ${counts.critical}</span>
      <span class="pill pill-major">M: ${counts.major}</span>
      <span class="pill pill-minor">m: ${counts.minor}</span>
      <span class="pill pill-nit">n: ${counts.nit}</span>
    </div>
    <div class="filters">
      <label class="chk"><input type="checkbox" id="onlyCM" /> ${t.onlyCM}</label>
      <label class="chk"><input type="checkbox" id="hideNits" /> ${t.hideNits}</label>
    </div>
  `;
  resultsEl.appendChild(overview);

  const onlyCMEl = overview.querySelector("#onlyCM") as HTMLInputElement;
  const hideNitsEl = overview.querySelector("#hideNits") as HTMLInputElement;

  const renderGroups = () => {
    // Remove old groups
    resultsEl.querySelectorAll(".sev-group").forEach((n) => n.remove());

    const onlyCM = !!onlyCMEl?.checked;
    const hideNits = !!hideNitsEl?.checked;

    for (const sev of SEVERITY_ORDER) {
      if (onlyCM && (sev === "minor" || sev === "nit")) continue;
      if (hideNits && sev === "nit") continue;

      const byFile = grouped.get(sev)!;
      const issueCount = Array.from(byFile.values()).reduce((a, b) => a + b.length, 0);
      if (issueCount === 0) continue;

      const sevDetails = document.createElement("details");
      sevDetails.className = `sev-group sev-${sev}`;
      sevDetails.open = sev === "critical" || sev === "major";

      sevDetails.innerHTML = `
        <summary class="sev-summary">
          <span>${SEVERITY_LABEL[sev][currentLang]}</span>
          <span class="badge">${issueCount}</span>
        </summary>
        <div class="sev-body"></div>
      `;

      const sevBody = sevDetails.querySelector(".sev-body") as HTMLDivElement;

      const files = Array.from(byFile.keys()).sort((a, b) => a.localeCompare(b));
      for (const file of files) {
        const issues = byFile.get(file)!;
        const fileDetails = document.createElement("details");
        fileDetails.className = "file-group";
        fileDetails.open = false;
        fileDetails.innerHTML = `
          <summary class="file-summary">
            <span class="file-name">${escapeHtml(file)}</span>
            <span class="badge">${issues.length}</span>
          </summary>
          <div class="issues"></div>
        `;

        const issuesEl = fileDetails.querySelector(".issues") as HTMLDivElement;
        issues.forEach((issue, idx) => {
          const issueEl = document.createElement("div");
          issueEl.className = `issue issue-${issue.type}`;
          const loc = issue.location ? `<span class="loc">${escapeHtml(issue.location)}</span>` : "";
          issueEl.innerHTML = `
            <div class="issue-head">
              <span class="issue-title">#${idx + 1} <span class="type">${escapeHtml(issue.type)}</span> ${loc}</span>
              <button class="btn-secondary copy-btn" type="button">${t.copyComment}</button>
            </div>
            <div class="issue-msg">${escapeHtml(issue.message || "")}</div>
            <details class="suggestion">
              <summary>${t.suggestion}</summary>
              <pre>${escapeHtml(issue.suggestion || "")}</pre>
            </details>
          `;

          const btn = issueEl.querySelector(".copy-btn") as HTMLButtonElement;
          btn.addEventListener("click", async () => {
            const ok = await copyText(issue.comment || issue.message || "");
            btn.textContent = ok ? t.copied : t.copyFailed;
            setTimeout(() => (btn.textContent = t.copyComment), 900);
          });

          issuesEl.appendChild(issueEl);
        });

        sevBody.appendChild(fileDetails);
      }

      resultsEl.appendChild(sevDetails);
    }

    // Fallback view if no structured issues
    const hasAny = totalIssues > 0;
    if (!hasAny) {
      const fallback = document.createElement("div");
      fallback.className = "fallback";
      fallback.innerHTML = `<div class="fallback-title">${t.noIssues}</div>`;
      resultsEl.appendChild(fallback);

      // Show raw outputs per file (collapsed) for debugging
      reviews.forEach((r) => {
        if (!r.raw) return;
        const d = document.createElement("details");
        d.className = "raw";
        d.open = false;
        d.innerHTML = `
          <summary>${t.rawResponse}: ${escapeHtml(r.file)}</summary>
          <pre>${escapeHtml(r.raw)}</pre>
        `;
        resultsEl.appendChild(d);
      });
    }
  };

  const toggleAllBtn = overview.querySelector("#toggleAllBtn") as HTMLButtonElement;
  toggleAllBtn.onclick = () => {
    const allOpen = Array.from(resultsEl.querySelectorAll("details")).every(
      (d) => (d as HTMLDetailsElement).open
    );
    setAllDetailsOpen(!allOpen);
    toggleAllBtn.textContent = allOpen ? "Expand all" : "Collapse all";
  };

  onlyCMEl.addEventListener("change", renderGroups);
  hideNitsEl.addEventListener("change", renderGroups);

  renderGroups();
}

// Load saved settings (API key + language) if available (sync across Chrome profile)
// This persists across browser restarts, different machines (if sync enabled), and tab closures
chrome.storage.sync.get(
  { geminiKey: "", reviewLang: "en" },
  (data: { geminiKey?: string; reviewLang?: string }) => {
    if (data && data.geminiKey && apiInput) {
      apiInput.value = data.geminiKey;
      // Visual indicator that key was loaded from storage
      apiInput.style.borderColor = "#10b981";
      setTimeout(() => {
        if (apiInput.style) apiInput.style.borderColor = "";
      }, 2000);
    }
    if (langSelect && data.reviewLang && (data.reviewLang === "en" || data.reviewLang === "vi")) {
      langSelect.value = data.reviewLang;
      currentLang = data.reviewLang;
    }
  }
);

// Auto-save API key when user types/pastes (debounced to avoid excessive writes)
let saveKeyTimeout: number | null = null;
apiInput?.addEventListener("input", () => {
  if (saveKeyTimeout) clearTimeout(saveKeyTimeout);
  saveKeyTimeout = window.setTimeout(() => {
    const key = apiInput.value.trim();
    if (key) {
      chrome.storage.sync.set({ geminiKey: key });
    }
  }, 1000); // Save 1 second after user stops typing
});

// Close button: send message to content script to remove sidebar iframe
closeBtn?.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab.id) {
    chrome.tabs.sendMessage(tab.id, { action: "TOGGLE_SIDEBAR" });
  }
});

langSelect?.addEventListener("change", () => {
  const value = langSelect.value === "vi" ? "vi" : "en";
  currentLang = value;
  chrome.storage.sync.set({ reviewLang: value });
  if (lastReviews) {
    renderAccordion(lastReviews);
  }
});

reviewBtn.onclick = async () => {
  const apiKey = apiInput.value.trim();
  if (!apiKey) {
    alert("Please enter your Gemini API key.");
    return;
  }

  // Persist key for future sessions (sync storage)
  chrome.storage.sync.set({ geminiKey: apiKey });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab.id) return;

  chrome.tabs.sendMessage(
    tab.id,
    { action: "GET_FILES" },
    async (res?: { files?: FileDiff[] }) => {
      if (!res || !res.files || res.files.length === 0) {
        resultsEl.textContent = "No diff files detected on this page.";
        return;
      }

      resultsEl.textContent = "Running Gemini review...";
      try {
        const lang: Lang = langSelect && langSelect.value === "vi" ? "vi" : "en";
        const reviews = (await reviewFiles(
          res.files,
          apiKey,
          lang
        )) as unknown as FileReviewResult[];
        renderAccordion(reviews);
      } catch (e: any) {
        resultsEl.textContent = "Error while calling Gemini API: " + e?.message;
      }
    }
  );
};