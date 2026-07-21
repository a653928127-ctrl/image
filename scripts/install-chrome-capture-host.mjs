import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOST_NAME = "com.image2.capture";
const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;
const BROWSER_SUPPORT = {
  chrome: ["Google", "Chrome"],
  canary: ["Google", "Chrome Canary"],
  chromium: ["Chromium"],
  edge: ["Microsoft Edge"]
};

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const extensionDistDir = join(
  repoRoot,
  "browser-extension",
  "image2-capture",
  "dist"
);
const args = parseArgs(process.argv.slice(2));
const browserKey = args.browser;
const extensionId = args.extensionId || (await readStoredExtensionId());
const usedStoredExtensionId = !args.extensionId && Boolean(extensionId);

if (!BROWSER_SUPPORT[browserKey]) {
  throw new Error(
    `不支持的浏览器：${browserKey}。可选：${Object.keys(BROWSER_SUPPORT).join(", ")}`
  );
}

if (!extensionId || !EXTENSION_ID_PATTERN.test(extensionId)) {
  throw new Error(
    "请传入当前 Chrome 扩展 ID，例如：npm run install:capture-host -- abcdefghijklabcdefghijklmnopqrst"
  );
}

if (!existsSync(extensionDistDir)) {
  execFileSync("npm", ["run", "build:extension"], {
    cwd: repoRoot,
    stdio: "inherit"
  });
}

if (!existsSync(extensionDistDir)) {
  throw new Error("找不到 Chrome 插件 dist 目录，请先构建插件。");
}

const hostManifestPath = getHostManifestPath(browserKey);
const oldManifest = await readJsonIfExists(hostManifestPath);
const resolvedHostBinaryPath = await resolveHostBinaryPath();
const allowedOrigin = `chrome-extension://${extensionId}/`;

await chmod(resolvedHostBinaryPath, 0o755);
await mkdir(dirname(hostManifestPath), { recursive: true });
await writeFile(
  hostManifestPath,
  `${JSON.stringify(
    {
      name: HOST_NAME,
      description: "Image2 browser capture bridge",
      path: resolve(resolvedHostBinaryPath),
      type: "stdio",
      allowed_origins: [allowedOrigin]
    },
    null,
    2
  )}\n`
);
await writeFile(join(extensionDistDir, ".image2-extension-id"), `${extensionId}\n`);

console.log("Image2 Native Messaging host 已安装/重装完成。");
console.log(`browser: ${browserKey}`);
console.log(`extension id: ${extensionId}`);
if (usedStoredExtensionId) {
  console.log(`当前使用 stored extension id: ${extensionId}`);
  console.log("如果 chrome://extensions 中显示的 ID 不同，请重新传入当前 ID。");
}
console.log(`allowed origin: ${allowedOrigin}`);
console.log(`host manifest: ${hostManifestPath}`);
console.log(`host binary: ${resolve(resolvedHostBinaryPath)}`);
if (oldManifest?.allowed_origins?.length) {
  console.log(`old allowed origins: ${oldManifest.allowed_origins.join(", ")}`);
}
console.log("host binary exists: yes");
console.log("host binary executable: yes");
console.log(`host binary health-check: ${runHostHealthCheck(resolvedHostBinaryPath)}`);
console.log("下一步：在 chrome://extensions 里重载 Image2 Capture，必要时重启浏览器。");

function parseArgs(rawArgs) {
  let extensionIdArg = "";
  let browser = "chrome";

  for (let index = 0; index < rawArgs.length; index += 1) {
    const arg = rawArgs[index];
    if (arg === "--browser") {
      browser = rawArgs[index + 1] ?? browser;
      index += 1;
      continue;
    }

    if (arg.startsWith("--browser=")) {
      browser = arg.slice("--browser=".length);
      continue;
    }

    if (!arg.startsWith("-") && !extensionIdArg) {
      extensionIdArg = arg;
    }
  }

  return {
    browser,
    extensionId: extensionIdArg
  };
}

function getHostManifestPath(browser) {
  return join(
    homedir(),
    "Library",
    "Application Support",
    ...BROWSER_SUPPORT[browser],
    "NativeMessagingHosts",
    `${HOST_NAME}.json`
  );
}

async function readStoredExtensionId() {
  const idPath = join(extensionDistDir, ".image2-extension-id");
  if (!existsSync(idPath)) {
    return "";
  }

  return (await readFile(idPath, "utf8")).trim();
}

function runHostHealthCheck(hostPath) {
  try {
    const output = execFileSync(hostPath, ["--health-check"], {
      encoding: "utf8"
    }).trim();
    const response = JSON.parse(output);
    if (response.ok === true && response.name === HOST_NAME) {
      return "ok";
    }
    return `unexpected response: ${output}`;
  } catch (error) {
    return error instanceof Error ? `failed: ${error.message}` : "failed";
  }
}

async function readJsonIfExists(path) {
  if (!existsSync(path)) {
    return null;
  }

  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}

async function resolveHostBinaryPath() {
  const candidates = [
    join(
      repoRoot,
      "src-tauri",
      "native-host",
      "image2-capture-host",
      "target",
      "release",
      "image2_capture_host"
    ),
    join(repoRoot, "src-tauri", "resources", "image2_capture_host"),
    join(
      repoRoot,
      "src-tauri",
      "target",
      "release",
      "bundle",
      "macos",
      "Image2.app",
      "Contents",
      "Resources",
      "resources",
      "image2_capture_host"
    ),
    join(
      repoRoot,
      "src-tauri",
      "target",
      "release",
      "bundle",
      "macos",
      "Image2.app",
      "Contents",
      "Resources",
      "image2_capture_host"
    ),
    join(
      "/Applications",
      "Image2.app",
      "Contents",
      "Resources",
      "resources",
      "image2_capture_host"
    ),
    join(
      "/Applications",
      "Image2.app",
      "Contents",
      "Resources",
      "image2_capture_host"
    ),
    join(repoRoot, "bin", "image2_capture_host")
  ];
  const existingHostPath = candidates.find((candidate) => existsSync(candidate));
  if (existingHostPath) {
    return existingHostPath;
  }

  const cargoManifestPath = join(
    repoRoot,
    "src-tauri",
    "native-host",
    "image2-capture-host",
    "Cargo.toml"
  );
  execFileSync("cargo", ["build", "--release", "--manifest-path", cargoManifestPath], {
    cwd: repoRoot,
    stdio: "inherit"
  });

  const builtHostPath = candidates.find((candidate) => existsSync(candidate));
  if (!builtHostPath || !existsSync(builtHostPath)) {
    throw new Error("host binary 构建失败，找不到 image2_capture_host。");
  }

  return builtHostPath;
}
