import type { GeneratedProjectImage } from "@/features/projects/types";

export function getProjectPreviewImages(images: GeneratedProjectImage[]) {
  return [...images]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 4);
}

export function formatProjectUpdatedAt(updatedAt: string) {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) {
    return "最近更新";
  }

  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  const sameDay =
    sameYear &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return `今天 ${date.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    })} 更新`;
  }

  return `${date.toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" })
  })}更新`;
}
