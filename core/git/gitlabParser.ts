export function parseGitLab() {
    const files = document.querySelectorAll(".file-title-name");
  
    return Array.from(files).map(file => {
      const holder = file.closest(".file-holder");
      const diff =
        holder?.querySelector(".diff-content")?.textContent || "";
      return { name: file.textContent || "", diff };
    });
  }