"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DecisionButton } from "@/components/ui/decision-button";
import { card, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useModerateOn, usePostQuestion, useQuestions } from "../hooks/use-learning";
import { answerForm, type PostKind, questionForm } from "../schemas/learning";
import { TextForm } from "./text-form";

export function QuestionList({ lessonId, mayAsk }: { lessonId: string; mayAsk: boolean }) {
  const [limit, setLimit] = useState(20);
  const questions = useQuestions(lessonId, limit);
  const ask = usePostQuestion(lessonId);
  const moderate = useModerateOn(lessonId);
  const hide = (kind: PostKind, { id, body, hidden }: { id: string; body: string; hidden: boolean }) => questions.data?.mayHide && (
    <DecisionButton label={t(hidden ? "moderation.show" : "moderation.hide")} name={body.slice(0, 40)} body={t("moderation.body")} decide={(reason) => moderate.mutateAsync({ kind, id, hide: !hidden, reason })} />
  );
  const mark = (hidden: boolean) => hidden && <Badge tone="warning">{t("moderation.hidden")}</Badge>;
  return (
    <div className="grid grid-cols-1 gap-6">
      {mayAsk && (
        <div className="grid grid-cols-1 gap-2">
          <p className="text-sm text-muted">{t("learn.questions.public")}</p>
          <TextForm schema={questionForm} label={t("learn.questions.label")} button={t("learn.questions.send")} pending={ask.isPending} error={ask.error} onSend={(body, clear) => ask.mutate({ lessonId, threadId: null, body }, { onSuccess: clear })} />
        </div>
      )}
      {questions.isError && <p role="alert" className="text-danger">{t("staff.failed")}</p>}
      {questions.isPending && <p role="status">{t("ui.loading")}</p>}
      {questions.data?.total === 0 && <p>{t("learn.questions.empty")}</p>}
      <ul className="grid grid-cols-1 gap-3">
        {questions.data?.rows.map((question) => (
          <li key={question.id} className={card}>
            <p className="text-sm text-muted">{question.name} · {when(question.at)} {mark(question.hidden)}</p>
            <p className="whitespace-pre-line wrap-anywhere">{question.body}</p>
            {question.posts.length > 0 && (
              <ul className="grid grid-cols-1 gap-3 border-l-2 border-line pl-4">
                {question.posts.map((post) => (
                  <li key={post.id} className="grid grid-cols-1 gap-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">{post.name}{post.fromTeacher && <Badge tone="primary">{t("learn.questions.teacher")}</Badge>} {when(post.at)} {mark(post.hidden)}</p>
                    <p className="whitespace-pre-line wrap-anywhere">{post.body}</p>
                    {hide("answer", post) && <p>{hide("answer", post)}</p>}
                  </li>
                ))}
              </ul>
            )}
            {hide("question", question) && <p>{hide("question", question)}</p>}
            {question.mayReply && <Reply lessonId={lessonId} threadId={question.id} about={question.body} />}
          </li>
        ))}
      </ul>
      {questions.data && questions.data.total > questions.data.rows.length && limit < 200 && <Button variant="secondary" disabled={questions.isFetching} onClick={() => setLimit(limit + 20)}>{t("learn.questions.more")}</Button>}
    </div>
  );
}

function Reply({ lessonId, threadId, about }: { lessonId: string; threadId: string; about: string }) {
  const [open, setOpen] = useState(false);
  const reply = usePostQuestion(lessonId);
  if (!open) return <p><Button variant="quiet" className="px-0" aria-label={`${t("learn.questions.reply")}: ${about.slice(0, 40)}`} onClick={() => setOpen(true)}>{t("learn.questions.reply")}</Button></p>;
  return <TextForm schema={answerForm} label={t("learn.questions.replyLabel")} button={t("learn.questions.replySend")} pending={reply.isPending} error={reply.error} onSend={(body) => reply.mutate({ lessonId, threadId, body }, { onSuccess: () => setOpen(false) })} />;
}
