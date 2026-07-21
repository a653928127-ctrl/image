import { getChromeRuntime } from "../shared/chrome-types";

const extensionIdElement = document.getElementById("extension-id");
const repairCommandElement = document.getElementById("repair-command");
const doctorCommandElement = document.getElementById("doctor-command");
const copyExtensionIdButton = document.getElementById("copy-extension-id");
const copyRepairCommandButton = document.getElementById("copy-repair-command");
const copyDoctorCommandButton = document.getElementById("copy-doctor-command");
const copyStatusElement = document.getElementById("copy-status");
const runtime = getChromeRuntime();
const extensionId = runtime?.id;
const repairCommand = extensionId
  ? `npm run install:capture-host -- ${extensionId} --browser chrome`
  : "请在 chrome://extensions 中复制 Image2 Capture 的 ID 后执行安装命令";
const doctorCommand = extensionId
  ? `npm run doctor:capture-host -- ${extensionId} --browser chrome`
  : "请在 chrome://extensions 中复制 Image2 Capture 的 ID 后执行检查命令";

if (extensionIdElement) {
  extensionIdElement.textContent = extensionId || "无法读取扩展 ID";
}

if (repairCommandElement) {
  repairCommandElement.textContent = repairCommand;
}

if (doctorCommandElement) {
  doctorCommandElement.textContent = doctorCommand;
}

copyExtensionIdButton?.addEventListener("click", () => {
  void copyText(extensionId || "", "扩展 ID 已复制");
});

copyRepairCommandButton?.addEventListener("click", () => {
  void copyText(repairCommand, "修复命令已复制");
});

copyDoctorCommandButton?.addEventListener("click", () => {
  void copyText(doctorCommand, "检查命令已复制");
});

async function copyText(value: string, successMessage: string) {
  if (!value) {
    showCopyStatus("无法读取内容，请手动选择文本复制。");
    return;
  }

  try {
    if (!navigator.clipboard?.writeText) {
      showCopyStatus("当前浏览器不允许自动复制，请手动选择文本复制。");
      return;
    }

    await navigator.clipboard.writeText(value);
    showCopyStatus(successMessage);
  } catch {
    showCopyStatus("当前浏览器不允许自动复制，请手动选择文本复制。");
  }
}

function showCopyStatus(message: string) {
  if (!copyStatusElement) {
    return;
  }

  copyStatusElement.textContent = message;
  window.setTimeout(() => {
    if (copyStatusElement.textContent === message) {
      copyStatusElement.textContent = "";
    }
  }, 1800);
}
