import Form from "next/form";
import { Input } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { SubmitButton } from "./submit-button";

export function SearchForm() {
  return (
    <Form action="/courses" role="search" className="grid max-w-xl gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
      <Input label={t("catalogue.search.label")} type="search" name="q" maxLength={100} />
      <SubmitButton>{t("catalogue.search.action")}</SubmitButton>
    </Form>
  );
}
