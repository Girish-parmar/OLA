"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useOpenFile } from "../hooks/use-learning";
import type { LearningState } from "../schemas/learning";

export function FileList({ files, empty }: { files: LearningState["files"]; empty: string }) {
  const open = useOpenFile();
  if (!files.length) return <p>{empty}</p>;
  // The link is asked for first, and it lasts only 5 minutes. Opening it here avoids blocked pop-up windows.
  return (
    <ul className="grid grid-cols-1 gap-2">
      {files.map((file) => (
        <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
          <span className="min-w-0 wrap-anywhere">{file.title} <span className="text-sm text-muted">{t(`learn.file.${file.kind}`)}</span></span>
          <Button variant="secondary" disabled={open.isPending} aria-label={`${t("learn.file.open")}: ${file.title}`} onClick={() => open.mutate(file.id, { onSuccess: (url) => window.location.assign(url), onError: (error) => toast.error(error.message) })}>{t("learn.file.open")}</Button>
        </li>
      ))}
    </ul>
  );
}
