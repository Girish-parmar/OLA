"use client";

import { Upload } from "lucide-react";
import { type DragEvent, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { Button } from "./button";

type FileUploaderProps = {
  label: string;
  /** MIME type to the name shown to people, for example { "application/pdf": "PDF" }. */
  types: Record<string, string>;
  maxMegabytes: number;
  /** Reports progress from 0 to 100. The server repeats every check on the real content. */
  upload: (file: File, onProgress: (percent: number) => void) => Promise<void>;
};

type State =
  | { step: "idle"; error?: string }
  | { step: "uploading"; file: File; percent: number }
  | { step: "done"; file: File }
  | { step: "failed"; file: File };

export function FileUploader({ label, types, maxMegabytes, upload }: FileUploaderProps) {
  const id = useId();
  const [state, setState] = useState<State>({ step: "idle" });
  const [dragging, setDragging] = useState(false);
  const busy = state.step === "uploading";

  async function start(file: File | undefined) {
    if (!file || busy) return;
    if (!(file.type in types)) return setState({ step: "idle", error: t("uploader.wrongType", { types: [...new Set(Object.values(types))].join(", ") }) });
    if (file.size > maxMegabytes * 1024 * 1024) return setState({ step: "idle", error: t("uploader.tooLarge", { limit: maxMegabytes }) });
    setState({ step: "uploading", file, percent: 0 });
    try {
      await upload(file, (percent) => setState({ step: "uploading", file, percent }));
      setState({ step: "done", file });
    } catch {
      setState({ step: "failed", file });
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void start(event.dataTransfer.files[0]);
  }

  return (
    <div className="grid gap-2">
      <label
        htmlFor={id}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn("grid cursor-pointer justify-items-center gap-1 rounded-card border border-dashed border-input bg-surface p-6 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary", dragging && "border-primary bg-primary/10")}
      >
        <Upload aria-hidden className="size-6 text-primary" />
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-muted">
          <span className="text-primary underline">{t("uploader.choose")}</span> {t("uploader.drop")}
        </span>
        <span className="text-sm text-muted">{[...new Set(Object.values(types))].join(", ")} · {maxMegabytes} MB</span>
        <input
          id={id}
          type="file"
          className="sr-only"
          accept={Object.keys(types).join(",")}
          disabled={busy}
          aria-describedby={`${id}-status`}
          onChange={(event) => { void start(event.target.files?.[0]); event.target.value = ""; }}
        />
      </label>
      <div id={`${id}-status`} role="status" className="text-sm">
        {state.step === "idle" && state.error && <p className="text-danger">{state.error}</p>}
        {state.step === "uploading" && <p>{t("uploader.uploading", { name: state.file.name })}</p>}
        {state.step === "done" && <p className="text-success">{t("uploader.done", { name: state.file.name })}</p>}
        {state.step === "failed" && <p className="text-danger">{t("uploader.failed", { name: state.file.name })}</p>}
      </div>
      {busy && <progress aria-label={t("uploader.uploading", { name: state.file.name })} max={100} value={state.percent} className="h-2 w-full accent-primary" />}
      {state.step === "failed" && <Button variant="secondary" className="justify-self-start" onClick={() => void start(state.file)}>{t("uploader.retry")}</Button>}
    </div>
  );
}
