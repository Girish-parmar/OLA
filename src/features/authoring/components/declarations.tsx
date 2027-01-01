import { Input, Select } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { type Answers, TOPICS } from "../schemas/content";

const tick = "flex min-h-11 items-start gap-3";

/** Nothing is chosen in advance: each answer must be the creator's own. */
export function DeclarationFields({ answers, onChange }: { answers: Answers; onChange: (patch: Partial<Answers>) => void }) {
  const yesNo = (name: "usesAi" | "prices") => (
    <Select required label={t(`declare.${name}`)} value={answers[name]} onChange={(event) => onChange({ [name]: event.target.value })}>
      <option value="">{t("builder.choose")}</option>
      <option value="no">{t("declare.no")}</option>
      <option value="yes">{t("declare.yes")}</option>
    </Select>
  );
  return (
    <>
      <Select required label={t("declare.topic")} hint={t("declare.topic.hint")} value={answers.topic} onChange={(event) => onChange({ topic: event.target.value as Answers["topic"] })}>
        <option value="">{t("builder.choose")}</option>
        {TOPICS.map((topic) => <option key={topic} value={topic}>{t(`declare.topic.${topic}`)}</option>)}
      </Select>
      {answers.topic === "finance" && yesNo("prices")}
      {answers.topic === "finance" && answers.prices === "yes" && (
        <Input required type="date" label={t("declare.priceDate")} hint={t("declare.priceDate.hint")} value={answers.priceDataUntil} onChange={(event) => onChange({ priceDataUntil: event.target.value })} />
      )}
      {yesNo("usesAi")}
      <label className={tick}><input type="checkbox" className="mt-1 size-5 shrink-0" checked={answers.rights} onChange={(event) => onChange({ rights: event.target.checked })} />{t("builder.declare")}</label>
      <label className={tick}><input type="checkbox" className="mt-1 size-5 shrink-0" checked={answers.claims} onChange={(event) => onChange({ claims: event.target.checked })} />{t("declare.claims")}</label>
    </>
  );
}
