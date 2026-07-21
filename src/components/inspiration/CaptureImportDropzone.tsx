import { Link, MousePointerClick, Upload } from "lucide-react";

const importActions = [
  {
    icon: Upload,
    title: "拖拽图片",
    description: "本地图片会先进入审核队列"
  },
  {
    icon: MousePointerClick,
    title: "粘贴图片",
    description: "保留来源和采集时间"
  },
  {
    icon: Link,
    title: "保存链接",
    description: "记录页面标题与原始 URL"
  }
];

export function CaptureImportDropzone() {
  return (
    <div className="grid grid-cols-3 gap-4">
      {importActions.map((action) => (
        <button
          key={action.title}
          type="button"
          className="min-w-0 rounded-lg border border-dashed border-zinc-300 bg-white px-5 py-5 text-left transition-colors hover:border-zinc-500 hover:bg-zinc-50"
        >
          <action.icon className="h-5 w-5 text-zinc-600" aria-hidden="true" />
          <div className="mt-4 truncate text-base font-semibold text-zinc-950">
            {action.title}
          </div>
          <div className="mt-1 line-clamp-2 text-sm leading-5 text-zinc-500">
            {action.description}
          </div>
        </button>
      ))}
    </div>
  );
}
