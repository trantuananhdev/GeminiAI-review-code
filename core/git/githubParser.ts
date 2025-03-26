export function parseGitHub() {
    const files = document.querySelectorAll("[data-path]");
    return Array.from(files).map(f => {
      const name = f.getAttribute("data-path") || "";
      const diff = f.closest(".file")?.textContent || "";
      return { name, diff };
    });
  }