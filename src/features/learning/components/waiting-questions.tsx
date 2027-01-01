"use client";

import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { StaffList, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useAnswerWaiting, useWaitingQuestions } from "../hooks/use-learning";
import { answerForm } from "../schemas/learning";
import { TextForm } from "./text-form";

/** For the creator's home page: every question on their courses that waits for the course team. */
export function WaitingQuestions() {
  const answer = useAnswerWaiting();
  return (
    <section aria-labelledby="questions" className="grid grid-cols-1 gap-3">
      <h2 id="questions" className="text-xl font-bold">{t("creatorHome.questions")}</h2>
      <StaffList query={useWaitingQuestions()} empty={t("creatorHome.noQuestions")}>
        {({ id, lessonId, lesson, course, name, body, at, posts }) => (
          <>
            <h3 className="font-semibold wrap-anywhere">{course}: {lesson}</h3>
            <p className="text-sm text-muted">{name} · {when(at)}</p>
            <p className="whitespace-pre-line wrap-anywhere">{body}</p>
            {posts.length > 0 && (
              <ul className="grid grid-cols-1 gap-3 border-l-2 border-line pl-4">
                {posts.map((post) => (
                  <li key={post.id} className="grid grid-cols-1 gap-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">{post.name}{post.fromTeacher && <Badge tone="primary">{t("learn.questions.teacher")}</Badge>} {when(post.at)}</p>
                    <p className="whitespace-pre-line wrap-anywhere">{post.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <TextForm schema={answerForm} label={t("learn.questions.replyLabel")} button={t("learn.questions.replySend")} pending={answer.isPending && answer.variables.threadId === id} error={answer.variables?.threadId === id ? answer.error : null}
              onSend={(text, clear) => answer.mutate({ lessonId, threadId: id, body: text }, { onSuccess: () => { clear(); toast.success(t("creatorHome.answered")); } })} />
          </>
        )}
      </StaffList>
    </section>
  );
}
