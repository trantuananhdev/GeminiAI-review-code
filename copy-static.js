const fs = require("fs");
const path = require("path");

const staticFiles = [
  "extension/manifest.json",
  "extension/sidebar/sidebar.html",
  "extension/sidebar/sidebar.css",
  "extension/popup/popup.html"
];

function copyFile(filePath) {
  const destPath = path.join("dist", filePath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(filePath, destPath);
  console.log("Copied:", filePath);
}

function copyDir(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      console.log("Copied:", srcPath, "->", destPath);
    }
  }
}

staticFiles.forEach(copyFile);

// Also copy compiled core JS into extension folder so sidebar can import it.
copyDir(path.join("dist", "core"), path.join("dist", "extension", "core"));

console.log("✅ Static files and core JS copied to dist/");