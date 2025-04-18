let sidebar: HTMLIFrameElement | null = null;

function parseGitHub() {
  const files = document.querySelectorAll("[data-path]");
  return Array.from(files).map((f) => {
    const name = f.getAttribute("data-path") || "";
    const diff = (f.closest(".file") as HTMLElement | null)?.textContent || "";
    return { name, diff };
  });
}

function parseGitLab() {
  const files = document.querySelectorAll(".file-title-name");

  return Array.from(files).map((file) => {
    const holder = file.closest(".file-holder");
    const diff =
      (holder?.querySelector(".diff-content") as HTMLElement | null)
        ?.textContent || "";
    return { name: file.textContent || "", diff };
  });
}

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
  if (req.action === "TOGGLE_SIDEBAR") {
    if (sidebar) {
      sidebar.remove();
      sidebar = null;
      return;
    }

    sidebar = document.createElement("iframe");
    sidebar.src = chrome.runtime.getURL("sidebar/sidebar.html");
    sidebar.style.cssText = `
      position:fixed;
      top:0;
      right:0;
      width:400px;
      height:100%;
      z-index:999999;
      border:none;
      box-shadow:-2px 0 5px rgba(0,0,0,0.2);
    `;
    document.body.appendChild(sidebar);
  }

  if (req.action === "GET_FILES") {
    const host = window.location.host;
    let files: { name: string; diff: string }[] = [];

    if (host.includes("github.com")) {
      files = parseGitHub();
    } else if (host.includes("gitlab.com")) {
      files = parseGitLab();
    }

    sendResponse({ files });
    return true; // keep message channel open
  }
});