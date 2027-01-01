import { t } from "@/lib/i18n";
import { type Policy, textBlocks } from "../schemas/legal";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });

export function PolicyText({ policy }: { policy: Policy }) {
  return (
    <article className="grid max-w-prose gap-4">
      <h1 className="text-3xl font-extrabold">{t(`legal.${policy.kind}`)}</h1>
      <p className="text-sm text-muted">{t("legal.version", { version: policy.version, date: day.format(new Date(policy.effective_at)) })}</p>
      {textBlocks(policy.body).map(({ heading, text }, i) => (heading
        ? <h2 key={i} className="text-xl font-bold wrap-anywhere">{text}</h2>
        : <p key={i} className="whitespace-pre-line wrap-anywhere">{text}</p>))}
    </article>
  );
}
