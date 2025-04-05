export async function loadContext(files: string[]) {
    return files
      .filter(f => f.includes("core") || f.includes("config"))
      .slice(0, 3)
      .join("\n");
  }