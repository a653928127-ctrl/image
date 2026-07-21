import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const packageJson = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8")
);
const tauriConfig = JSON.parse(
  readFileSync(resolve(root, "src-tauri", "tauri.conf.json"), "utf8")
);
const cargoToml = readFileSync(resolve(root, "src-tauri", "Cargo.toml"), "utf8");

function readCargoPackageVersion(source) {
  let inPackageSection = false;

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    if (line.startsWith("[") && line.endsWith("]")) {
      inPackageSection = line === "[package]";
      continue;
    }

    if (!inPackageSection) {
      continue;
    }

    const versionMatch = line.match(/^version\s*=\s*"([^"]+)"$/);
    if (versionMatch) {
      return versionMatch[1];
    }
  }

  return null;
}

const cargoVersion = readCargoPackageVersion(cargoToml);

if (!cargoVersion) {
  console.error("无法读取 src-tauri/Cargo.toml 的 [package] version。");
  process.exit(1);
}

if (
  packageJson.version !== tauriConfig.version ||
  packageJson.version !== cargoVersion
) {
  console.error(
    [
      "版本号不一致：",
      `package.json=${packageJson.version}`,
      `tauri.conf.json=${tauriConfig.version}`,
      `Cargo.toml=${cargoVersion}`
    ].join(" ")
  );
  process.exit(1);
}

console.log(`Image2 version ${packageJson.version}`);
