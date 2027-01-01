"use client";

import { Button } from "@/components/ui/button";
import { FileUploader } from "@/components/ui/file-uploader";
import { t } from "@/lib/i18n";
import { useAddFile } from "../hooks/use-tickets";
import { type AddedFile, FILE_MB, FILE_TYPES, MAX_FILES } from "../schemas/ticket";

export function FilePicker({ files, onChange }: { files: AddedFile[]; onChange: (change: (files: AddedFile[]) => AddedFile[]) => void }) {
  const add = useAddFile();
  return (
    <div className="grid grid-cols-1 gap-2">
      {files.length < MAX_FILES
        ? <FileUploader label={t("ticket.files")} types={FILE_TYPES} maxMegabytes={FILE_MB} upload={async (file, progress) => {
          const added = await add(file, progress);
          onChange((before) => [...before, added]);
        }} />
        : <p>{t("ticket.files.limit")}</p>}
      <p className="text-sm text-muted">{t("ticket.files.hint")}</p>
      <ul className="grid grid-cols-1 empty:hidden">
        {files.map((file) => (
          <li key={file.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 wrap-anywhere">{file.name}</span>
            <Button type="button" variant="quiet" aria-label={`${t("ticket.files.remove")}: ${file.name}`} onClick={() => onChange((before) => before.filter(({ id }) => id !== file.id))}>{t("ticket.files.remove")}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
