import { mkdir, copyFile, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { Buffer } from "node:buffer";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const extensionRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const distDir = join(extensionRoot, "dist");
const emptyPublicDir = join(extensionRoot, ".empty-public");
const storedExtensionIdPath = join(distDir, ".image2-extension-id");
const storedExtensionId = existsSync(storedExtensionIdPath)
  ? (await readFile(storedExtensionIdPath, "utf8"))
  : "";

await rm(distDir, { force: true, recursive: true });
await mkdir(emptyPublicDir, { recursive: true });
await buildExtensionEntry({
  entry: join(extensionRoot, "src", "background", "service-worker.ts"),
  fileName: "background/service-worker.js",
  format: "iife"
});
await buildExtensionEntry({
  entry: join(extensionRoot, "src", "content", "capture-listener.ts"),
  fileName: "content/capture-listener.js",
  format: "iife"
});
await buildExtensionEntry({
  entry: join(extensionRoot, "src", "popup", "popup.ts"),
  fileName: "popup.js",
  format: "iife"
});

await mkdir(join(distDir, "assets"), { recursive: true });
await copyFile(join(extensionRoot, "manifest.json"), join(distDir, "manifest.json"));
await copyFile(
  join(extensionRoot, "src", "popup", "popup.html"),
  join(distDir, "popup.html")
);
if (storedExtensionId.trim()) {
  await writeFile(storedExtensionIdPath, storedExtensionId);
}

const iconBytes = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIklEQVR42mP8z8Dwn4ECwESJ5lEDRg0YNWDUgFEDBgYAcGgCHnKV0VMAAAAASUVORK5CYII=",
  "base64"
);
for (const size of [16, 48, 128]) {
  const iconPath = join(distDir, "assets", `icon-${size}.png`);
  if (!existsSync(iconPath)) {
    await writeFile(iconPath, iconBytes);
  }
}

async function buildExtensionEntry({ entry, fileName, format }) {
  await build({
    build: {
      emptyOutDir: false,
      lib: {
        entry,
        fileName: () => fileName,
        formats: [format],
        name: "Image2CaptureExtension"
      },
      outDir: distDir,
      rollupOptions: {
        output: {
          inlineDynamicImports: true
        }
      },
      sourcemap: false,
      target: "es2022"
    },
    configFile: false,
    logLevel: "warn",
    publicDir: emptyPublicDir
  });
}
