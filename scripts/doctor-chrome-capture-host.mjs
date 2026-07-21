import { access, readFile } from "node:fs/promises";
import { constants, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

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
const checks = [];

if (!BROWSER_SUPPORT[browserKey]) {
  fail(`不支持的浏览器：${browserKey}。可选：${Object.keys(BROWSER_SUPPORT).join(", ")}`);
}

if (!extensionId || !EXTENSION_ID_PATTERN.test(extensionId)) {
  fail(
    "扩展 ID 格式不正确，应为 32 位 a-p 字符。可传入 ID，或先用 install:capture-host 写入 dist/.image2-extension-id。"
  );
}

if (usedStoredExtensionId) {
  console.log(`当前使用 stored extension id: ${extensionId}`);
  console.log("如果 chrome://extensions 中显示的 ID 不同，请重新传入当前 ID。");
  console.log("");
}

const expectedOrigin = `chrome-extension://${extensionId}/`;
const hostManifestPath = getHostManifestPath(browserKey);
const distManifestPath = join(extensionDistDir, "manifest.json");
const storedExtensionIdPath = join(extensionDistDir, ".image2-extension-id");

await checkExtensionManifest(distManifestPath);
await checkStoredExtensionId(storedExtensionIdPath, extensionId);
await checkNativeHostManifest(hostManifestPath, expectedOrigin);

for (const check of checks) {
  console.log(`${check.ok ? "✅" : "❌"} ${check.message}`);
  if (check.details) {
    console.log(check.details);
  }
}

const failed = checks.filter((check) => !check.ok);
if (failed.length > 0) {
  console.log("");
  console.log("Fix:");
  console.log(
    `npm run install:capture-host -- ${extensionId} --browser ${browserKey}`
  );
  console.log("Then reload the extension in chrome://extensions.");
  process.exitCode = 1;
} else {
  console.log("Image2 Chrome Capture bridge looks ready.");
}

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

async function checkExtensionManifest(path) {
  if (!existsSync(path)) {
    checks.push({
      ok: false,
      message: "Chrome extension dist manifest is missing",
      details: `Expected: ${path}`
    });
    return;
  }

  const manifest = await readJson(path);
  const permissions = Array.isArray(manifest.permissions)
    ? manifest.permissions
    : [];
  checks.push({
    ok: permissions.includes("nativeMessaging"),
    message: "Chrome extension manifest includes nativeMessaging",
    details: permissions.includes("nativeMessaging")
      ? undefined
      : `Actual permissions: ${permissions.join(", ")}`
  });

  const serviceWorker = manifest.background?.service_worker;
  checks.push({
    ok:
      typeof serviceWorker === "string" &&
      existsSync(join(extensionDistDir, serviceWorker)),
    message: "Chrome extension service worker exists",
    details: serviceWorker
      ? `Expected: ${join(extensionDistDir, serviceWorker)}`
      : "background.service_worker is missing"
  });
}

async function checkStoredExtensionId(path, extensionId) {
  if (!existsSync(path)) {
    checks.push({
      ok: true,
      message: "dist .image2-extension-id is not set yet"
    });
    return;
  }

  const storedExtensionId = (await readFile(path, "utf8")).trim();
  checks.push({
    ok: storedExtensionId === extensionId,
    message: "dist .image2-extension-id matches current extension id",
    details:
      storedExtensionId === extensionId
        ? undefined
        : `Expected: ${extensionId}\nActual: ${storedExtensionId}`
  });
}

async function checkNativeHostManifest(path, expectedOrigin) {
  if (!existsSync(path)) {
    checks.push({
      ok: false,
      message: "Native host manifest exists",
      details: `Expected: ${path}`
    });
    return;
  }

  checks.push({ ok: true, message: "Native host manifest exists" });

  const manifest = await readJson(path);
  checks.push({
    ok: manifest.name === HOST_NAME,
    message: "Native host manifest name is com.image2.capture",
    details: manifest.name === HOST_NAME ? undefined : `Actual: ${manifest.name}`
  });
  checks.push({
    ok: manifest.type === "stdio",
    message: "Native host manifest type is stdio",
    details: manifest.type === "stdio" ? undefined : `Actual: ${manifest.type}`
  });

  const allowedOrigins = Array.isArray(manifest.allowed_origins)
    ? manifest.allowed_origins
    : [];
  checks.push({
    ok: true,
    message: "Native host allowed_origins",
    details: allowedOrigins.join(", ") || "(empty)"
  });
  checks.push({
    ok: allowedOrigins.includes(expectedOrigin),
    message: `allowed_origins includes ${expectedOrigin}`,
    details: allowedOrigins.includes(expectedOrigin)
      ? undefined
      : `Expected: ${expectedOrigin}\nActual: ${allowedOrigins.join(", ") || "(empty)"}`
  });

  const hostPath = manifest.path;
  const hostPathIsAbsolute =
    typeof hostPath === "string" && resolve(hostPath) === hostPath;
  checks.push({
    ok: hostPathIsAbsolute,
    message: "host binary path is absolute",
    details: hostPathIsAbsolute ? undefined : `Actual: ${hostPath ?? "(missing)"}`
  });

  if (typeof hostPath !== "string" || !hostPathIsAbsolute) {
    return;
  }

  checks.push({
    ok: existsSync(hostPath),
    message: "host binary exists",
    details: existsSync(hostPath) ? undefined : `Expected: ${hostPath}`
  });

  if (!existsSync(hostPath)) {
    return;
  }

  try {
    await access(hostPath, constants.X_OK);
    checks.push({ ok: true, message: "host binary is executable" });
  } catch {
    checks.push({
      ok: false,
      message: "host binary is executable",
      details: `Run: chmod 755 ${hostPath}`
    });
  }

  try {
    const output = execFileSync(hostPath, ["--health-check"], {
      encoding: "utf8"
    }).trim();
    const response = JSON.parse(output);
    checks.push({
      ok: response.ok === true && response.name === HOST_NAME,
      message: "host binary health-check passes",
      details:
        response.ok === true && response.name === HOST_NAME
          ? undefined
          : `Actual: ${output}`
    });
  } catch (error) {
    checks.push({
      ok: false,
      message: "host binary health-check passes",
      details:
        error instanceof Error
          ? error.message
          : "health-check command failed"
    });
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function readStoredExtensionId() {
  const idPath = join(extensionDistDir, ".image2-extension-id");
  if (!existsSync(idPath)) {
    return "";
  }

  return (await readFile(idPath, "utf8")).trim();
}

function fail(message) {
  console.error(`❌ ${message}`);
  process.exit(1);
}
