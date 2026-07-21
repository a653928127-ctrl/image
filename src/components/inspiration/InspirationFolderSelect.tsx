import { ChevronDown } from "lucide-react";
import type {
  InspirationFolder,
  InspirationFolderId
} from "@/features/inspiration/types";

type InspirationFolderSelectProps = {
  folderId: InspirationFolderId;
  folders: InspirationFolder[];
  onFolderChange: (folderId: InspirationFolderId) => void;
};

export function InspirationFolderSelect({
  folderId,
  folders,
  onFolderChange
}: InspirationFolderSelectProps) {
  return (
    <section className="border-t border-zinc-100 pt-5">
      <h3 className="mb-3 text-sm font-medium text-zinc-500">文件夹</h3>
      <div className="relative">
        <select
          className="h-11 w-full appearance-none rounded-xl border-0 bg-zinc-100 px-4 text-sm text-zinc-800 outline-none focus:ring-2 focus:ring-zinc-950"
          value={folderId}
          onChange={(event) =>
            onFolderChange(event.target.value as InspirationFolderId)
          }
        >
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          aria-hidden="true"
        />
      </div>
    </section>
  );
}
