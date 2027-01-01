"use client";

import { Button } from "@/components/ui/button";
import { card } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useMarks, useSaveNote, useSetBookmark } from "../hooks/use-learning";
import { clock, noteForm } from "../schemas/learning";
import { TextForm } from "./text-form";

/** `time` is null for a lesson without a video. */
export function Notes({ lessonId, origin, time, onSeek }: { lessonId: string; origin: string; time: (() => number) | null; onSeek: (seconds: number) => void }) {
  const marks = useMarks(origin);
  const add = useSaveNote(origin);
  const remove = useSaveNote(origin);
  const bookmark = useSetBookmark(origin);
  const jump = (at: number) => <Button variant="quiet" className="px-0" aria-label={t("learn.jump", { time: clock(at) })} onClick={() => onSeek(at)}>{clock(at)}</Button>;
  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="text-sm text-muted">{t("learn.notes.private")}</p>
      <TextForm schema={noteForm} label={t("learn.notes.label")} button={t("learn.notes.save")} pending={add.isPending} error={add.error} onSend={(body, clear) => add.mutate({ lessonId, id: null, at: time?.() ?? null, body }, { onSuccess: clear })} />
      {marks.isError && <p role="alert" className="text-danger">{t("staff.failed")}</p>}
      {(remove.error ?? bookmark.error) && <p role="alert" className="text-danger">{(remove.error ?? bookmark.error)?.message}</p>}
      {marks.data?.notes.length === 0 && <p>{t("learn.notes.empty")}</p>}
      <ul className="grid grid-cols-1 gap-3">
        {marks.data?.notes.map((note) => (
          <li key={note.id} className={card}>
            {note.at_s !== null && time && <p>{jump(note.at_s)}</p>}
            <p className="whitespace-pre-line wrap-anywhere">{note.body}</p>
            <p><Button variant="quiet" className="px-0" disabled={remove.isPending} aria-label={`${t("learn.notes.remove")}: ${note.body.slice(0, 40)}`} onClick={() => remove.mutate({ lessonId, id: note.id, at: null, body: null })}>{t("learn.notes.remove")}</Button></p>
          </li>
        ))}
      </ul>
      {time && marks.data && marks.data.bookmarks.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-semibold">{t("learn.bookmarks")}</h2>
          <ul className="grid grid-cols-1 gap-1">
            {marks.data.bookmarks.map(({ id, at_s }) => (
              <li key={id} className="flex items-center justify-between gap-4 border-b border-line">
                {jump(at_s)}
                <Button variant="quiet" disabled={bookmark.isPending} aria-label={t("learn.bookmarkRemove", { time: clock(at_s) })} onClick={() => bookmark.mutate({ lessonId, at: at_s, on: false })}>{t("cart.remove")}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
