import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const hostManifestPath = join(
  repoRoot,
  "src-tauri",
  "native-host",
  "image2-capture-host",
  "Cargo.toml"
);
const hostBinaryPath = join(
  repoRoot,
  "src-tauri",
  "native-host",
  "image2-capture-host",
  "target",
  "release",
  "image2_capture_host"
);
const resourcePath = join(
  repoRoot,
  "src-tauri",
  "resources",
  "image2_capture_host"
);
const extensionZipPath = join(
  repoRoot,
  "release",
  "Image2-Chrome-Capture-Extension-v0.1.31-v1.4.5-lovart-pointer-fix.zip"
);
const extensionResourcePath = join(
  repoRoot,
  "src-tauri",
  "resources",
  "image2_chrome_capture_extension.zip"
);

execFileSync("cargo", ["build", "--release", "--manifest-path", hostManifestPath], {
  cwd: repoRoot,
  stdio: "inherit"
});

await mkdir(dirname(resourcePath), { recursive: true });
await copyFile(hostBinaryPath, resourcePath);
await copyFile(extensionZipPath, extensionResourcePath);

console.log(`Image2 capture host resource 已准备：${resourcePath}`);
console.log(`Image2 browser extension resource 已准备：${extensionResourcePath}`);
