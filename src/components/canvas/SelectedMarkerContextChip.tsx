import { FigmaChevronDownIcon } from "@/components/icons/figma";

export type SelectedMarkerContextChipData = {
  id: string;
  label: string;
  markerIndex: number;
  imageUrl?: string;
  imageTitle?: string;
  targetSummary: string;
};

type SelectedMarkerContextChipProps = {
  markers: SelectedMarkerContextChipData[];
  onDismissMarkerContext: (markerId: string) => void;
};

export function SelectedMarkerContextChip({
  markers,
  onDismissMarkerContext
}: SelectedMarkerContextChipProps) {
  if (markers.length === 0) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {markers.map((marker) => (
        <div
          key={marker.id}
          className="inline-flex h-9 max-w-full items-center gap-2 rounded-[14px] border border-[#E4E4E4] bg-white px-1.5 pr-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <div className="relative h-7 w-9 shrink-0">
            {marker.imageUrl ? (
              <img
                src={marker.imageUrl}
                alt={
                  marker.imageTitle
                    ? `${marker.label} 绑定图片：${marker.imageTitle}`
                    : `${marker.label} 绑定图片`
                }
                className="absolute left-0 top-0 h-7 w-7 rounded-lg border border-zinc-200 object-cover"
                draggable={false}
              />
            ) : (
              <div
                className="absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500"
                aria-hidden="true"
              >
                {marker.markerIndex}
              </div>
            )}
            <span className="absolute -right-0.5 top-[-3px] flex h-[26px] min-w-[26px] items-center justify-center rounded-full bg-[#1F7BFF] px-1 text-sm font-semibold leading-none text-white shadow-[0_1px_2px_rgba(15,23,42,0.16)] ring-2 ring-white">
              {marker.markerIndex}
            </span>
          </div>
          <span className="max-w-[180px] truncate text-lg font-normal leading-none text-[#1E1E1E]">
            {getMarkerDisplayName(marker)}
          </span>
          <button
            type="button"
            aria-label={`移除${getMarkerDisplayName(marker)}对话上下文`}
            className="flex h-6 w-5 shrink-0 items-center justify-center rounded-full text-[#1E1E1E] hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20"
            onClick={() => onDismissMarkerContext(marker.id)}
          >
            <FigmaChevronDownIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function getMarkerDisplayName(marker: SelectedMarkerContextChipData) {
  const recognizedTarget = marker.targetSummary.startsWith("已标记：")
    ? marker.targetSummary.replace(/^已标记：/, "").trim()
    : "";
  if (recognizedTarget) {
    return recognizedTarget;
  }

  if (marker.targetSummary === "正在识别标记对象...") {
    return "识别中";
  }

  if (marker.targetSummary === "暂未识别到具体对象") {
    return "未识别";
  }

  if (marker.targetSummary === "请把记号放到要编辑的图片对象上") {
    return "未绑定图片";
  }

  return "标记对象";
}
