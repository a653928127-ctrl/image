import { Loader2, X } from "lucide-react";
import step1Url from "@/assets/plugin-guide/step-1.svg";
import step2Url from "@/assets/plugin-guide/step-2.svg";
import step3Url from "@/assets/plugin-guide/step-3.svg";
import step4Url from "@/assets/plugin-guide/step-4.svg";
import step5Url from "@/assets/plugin-guide/step-5.svg";
import { Button } from "@/components/ui/button";

type BrowserPluginInstallGuideDialogProps = {
  open: boolean;
  savedPath?: string | null;
  exporting: boolean;
  errorMessage?: string;
  onClose: () => void;
  onOpenDownloadLocation: () => void;
  onRedownload: () => void;
};

const guideSteps = [
  {
    title: "解压插件包",
    description: "在下载目录找到 Image2-Chrome-Capture-Extension.zip，双击或右键解压。",
    imageUrl: step1Url
  },
  {
    title: "打开浏览器扩展页",
    description: "在 Chrome 或 Edge 地址栏输入 chrome://extensions 或 edge://extensions。",
    imageUrl: step2Url
  },
  {
    title: "开启开发者模式",
    description: "打开右上角开发者模式开关。",
    imageUrl: step3Url
  },
  {
    title: "加载已解压插件",
    description: "将解压后的插件文件夹拖入扩展页，或点击加载已解压的扩展程序。",
    imageUrl: step4Url
  },
  {
    title: "开始采集图片",
    description: "打开网页后使用 Image2 插件采集图片，素材会进入 Image2 灵感采集。",
    imageUrl: step5Url
  }
];

export function BrowserPluginInstallGuideDialog({
  open,
  savedPath,
  exporting,
  errorMessage,
  onClose,
  onOpenDownloadLocation,
  onRedownload
}: BrowserPluginInstallGuideDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/30 px-6 py-8 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="browser-plugin-guide-title"
    >
      <div className="flex max-h-full w-full max-w-[860px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
          <div className="min-w-0">
            <h2
              id="browser-plugin-guide-title"
              className="text-lg font-semibold text-zinc-950"
            >
              安装浏览器采集插件
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              插件已下载，请按步骤拖入浏览器扩展页使用。
            </p>
            {savedPath ? (
              <p className="font-latin mt-1 truncate text-xs text-zinc-400">
                {savedPath}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
            onClick={onClose}
            aria-label="关闭浏览器插件安装指引"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-6 py-5">
          {errorMessage ? (
            <div className="mb-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">
              {errorMessage}
            </div>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            {guideSteps.map((step, index) => (
              <article
                key={step.title}
                className="overflow-hidden rounded-xl border border-zinc-100 bg-white"
              >
                <img
                  src={step.imageUrl}
                  alt=""
                  className="aspect-[26/15] w-full bg-[#f7f7f7] object-cover"
                  draggable={false}
                />
                <div className="px-4 py-3">
                  <div className="text-sm font-semibold text-zinc-950">
                    {index + 1}. {step.title}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    {step.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-zinc-100 px-6 py-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onOpenDownloadLocation}
            disabled={!savedPath}
          >
            打开下载位置
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onRedownload}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            重新下载
          </Button>
          <Button type="button" onClick={onClose}>
            我知道了
          </Button>
        </div>
      </div>
    </div>
  );
}
