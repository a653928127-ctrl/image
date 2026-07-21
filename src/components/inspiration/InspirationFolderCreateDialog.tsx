import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type InspirationFolderCreateDialogProps = {
  open: boolean;
  errorMessage: string;
  onCreate: (name: string) => void;
  onClose: () => void;
};

export function InspirationFolderCreateDialog({
  open,
  errorMessage,
  onCreate,
  onClose
}: InspirationFolderCreateDialogProps) {
  const [name, setName] = useState("");

  if (!open) {
    return null;
  }

  function submit() {
    const nextName = name.trim();
    if (!nextName) {
      onCreate(nextName);
      return;
    }

    onCreate(nextName);
    setName("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10">
      <div className="w-[360px] rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_24px_80px_rgba(15,23,42,0.16)]">
        <h2 className="text-lg font-semibold text-zinc-950">新增文件夹</h2>
        <p className="mt-1 text-sm text-zinc-500">
          文件夹会出现在灵感采集分组下，初始数量为 0。
        </p>
        <Input
          className="mt-4 h-11 rounded-xl"
          placeholder="例如：包装参考"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              submit();
            }
          }}
        />
        {errorMessage ? (
          <div className="mt-2 text-sm text-red-500">{errorMessage}</div>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="button" onClick={submit}>
            创建
          </Button>
        </div>
      </div>
    </div>
  );
}
