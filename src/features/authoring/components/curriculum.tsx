"use client";

import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { type DragEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { type Draft, type Lesson, LESSON_TYPES, type LessonType, moveLesson, moveSection, type Section } from "../schemas/builder";

type Change = (edit: (draft: Draft) => Draft) => void;
type Dragged = { section: number } | { lesson: string };

const newKey = () => crypto.randomUUID();
const newLesson = (number: number): Lesson => ({ key: newKey(), title: t("builder.newLesson", { number }), type: "video", isPreview: false, required: true, body: "" });

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-control border border-input disabled:opacity-40">{children}</button>;
}

/** Asks first: what was uploaded to it goes too. */
function Remove({ name, onRemove }: { name: string; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t("builder.remove.title", { name })} description={t("builder.remove.body")}
      trigger={<button type="button" aria-label={t("builder.remove", { name })} title={t("builder.remove", { name })} className="grid size-11 shrink-0 place-items-center rounded-control border border-input text-danger"><Trash2 aria-hidden className="size-5" /></button>}>
      <Button variant="danger" onClick={() => { setOpen(false); onRemove(); }}>{t("builder.remove.confirm")}</Button>
    </Dialog>
  );
}

/** Drag by the handle with a mouse; the arrow buttons do the same by keyboard or touch. */
export function Curriculum({ draft, change }: { draft: Draft; change: Change }) {
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const editSection = (key: string, edit: (section: Section) => Section) =>
    change((current) => ({ ...current, sections: current.sections.map((section) => (section.key === key ? edit(section) : section)) }));
  const editLesson = (section: string, key: string, patch: Partial<Lesson>) =>
    editSection(section, (item) => ({ ...item, lessons: item.lessons.map((lesson) => (lesson.key === key ? { ...lesson, ...patch } : lesson)) }));

  const drop = (section: number, lesson: number) => (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (dragged && "lesson" in dragged) change((current) => moveLesson(current, dragged.lesson, section, lesson));
    if (dragged && "section" in dragged) change((current) => moveSection(current, dragged.section, section));
    setDragged(null);
  };
  const handle = (item: Dragged) => (
    <span aria-hidden draggable data-testid="drag" className="hidden size-11 shrink-0 cursor-grab place-items-center pointer-fine:grid"
      onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", ""); setDragged(item); }} onDragEnd={() => setDragged(null)}>
      <GripVertical className="size-5" />
    </span>
  );
  const allow = (event: DragEvent) => { if (dragged) event.preventDefault(); };

  return (
    <div className="grid gap-4">
      {draft.sections.map((section, i) => (
        <fieldset key={section.key} className="grid min-w-0 gap-3 rounded-card border border-line bg-surface p-4" onDragOver={allow} onDrop={drop(i, section.lessons.length)}>
          <legend className="px-1 font-semibold">{t("builder.section", { number: i + 1 })}</legend>
          <div className="flex flex-wrap items-end gap-2">
            {handle({ section: i })}
            <div className="min-w-48 flex-1"><Input label={t("builder.sectionTitle", { number: i + 1 })} value={section.title} maxLength={120} onChange={(event) => editSection(section.key, (item) => ({ ...item, title: event.target.value }))} /></div>
            <IconButton label={t("builder.up", { name: section.title })} disabled={i === 0} onClick={() => change((current) => moveSection(current, i, i - 1))}><ArrowUp aria-hidden className="size-5" /></IconButton>
            <IconButton label={t("builder.down", { name: section.title })} disabled={i === draft.sections.length - 1} onClick={() => change((current) => moveSection(current, i, i + 1))}><ArrowDown aria-hidden className="size-5" /></IconButton>
            <Remove name={section.title} onRemove={() => change((current) => ({ ...current, sections: current.sections.filter((item) => item.key !== section.key) }))} />
          </div>
          <ol className="grid gap-3">
            {section.lessons.map((lesson, j) => (
              <li key={lesson.key} className="grid gap-2 rounded-card border border-line p-3" onDragOver={allow} onDrop={drop(i, j)}>
                <div className="flex flex-wrap items-end gap-2">
                  {handle({ lesson: lesson.key })}
                  <div className="min-w-48 flex-1"><Input label={t("builder.lessonTitle", { number: `${i + 1}.${j + 1}` })} value={lesson.title} maxLength={120} onChange={(event) => editLesson(section.key, lesson.key, { title: event.target.value })} /></div>
                  <Select label={t("builder.lessonType", { number: `${i + 1}.${j + 1}` })} value={lesson.type} onChange={(event) => editLesson(section.key, lesson.key, { type: event.target.value as LessonType })}>
                    {LESSON_TYPES.map((type) => <option key={type} value={type}>{t(`builder.type.${type}`)}</option>)}
                  </Select>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5" checked={lesson.isPreview} onChange={(event) => editLesson(section.key, lesson.key, { isPreview: event.target.checked })} />{t("builder.preview")}</label>
                  <label className="mr-auto inline-flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5" checked={lesson.required} onChange={(event) => editLesson(section.key, lesson.key, { required: event.target.checked })} />{t("builder.requiredLesson")}</label>
                  <IconButton label={t("builder.up", { name: lesson.title })} disabled={i === 0 && j === 0}
                    onClick={() => change((current) => (j > 0 ? moveLesson(current, lesson.key, i, j - 1) : moveLesson(current, lesson.key, i - 1, current.sections[i - 1]!.lessons.length)))}><ArrowUp aria-hidden className="size-5" /></IconButton>
                  <IconButton label={t("builder.down", { name: lesson.title })} disabled={i === draft.sections.length - 1 && j === section.lessons.length - 1}
                    onClick={() => change((current) => (j < section.lessons.length - 1 ? moveLesson(current, lesson.key, i, j + 1) : moveLesson(current, lesson.key, i + 1, 0)))}><ArrowDown aria-hidden className="size-5" /></IconButton>
                  <Remove name={lesson.title} onRemove={() => editSection(section.key, (item) => ({ ...item, lessons: item.lessons.filter((other) => other.key !== lesson.key) }))} />
                </div>
              </li>
            ))}
          </ol>
          <Button variant="secondary" className="justify-self-start" onClick={() => editSection(section.key, (item) => ({ ...item, lessons: [...item.lessons, newLesson(item.lessons.length + 1)] }))}>{t("builder.addLesson")}</Button>
        </fieldset>
      ))}
      <Button variant="secondary" className="justify-self-start" onClick={() => change((current) => ({ ...current, sections: [...current.sections, { key: newKey(), title: t("builder.newSection", { number: current.sections.length + 1 }), lessons: [] }] }))}>{t("builder.addSection")}</Button>
    </div>
  );
}
