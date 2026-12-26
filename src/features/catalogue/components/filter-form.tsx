import Form from "next/form";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { type Filters, filtersToHref, LANGUAGES, LEVELS, RATINGS, SORTS } from "../schemas/catalogue";
import { languageLabel, levelLabel } from "./labels";
import { SubmitButton } from "./submit-button";

type Option = { value: string | number; label: string };

function FilterSelect({ name, label, value, options, any = true }: { name: string; label: string; value?: string | number; options: Option[]; any?: boolean }) {
  return (
    <Select label={label} name={name} defaultValue={value ?? ""}>
      {any && <option value="">{t("catalogue.filter.any")}</option>}
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </Select>
  );
}

export function FilterForm({ filters, categories }: { filters: Filters; categories: { slug: string; name: string }[] }) {
  return (
    // The key resets the fields when the address changes, for example after "Clear filters".
    <Form key={filtersToHref(filters)} action="/courses" role="search" className="grid grid-cols-2 gap-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
      <div className="col-span-full"><Input label={t("catalogue.search.label")} type="search" name="q" maxLength={100} defaultValue={filters.q} /></div>
      <FilterSelect name="category" label={t("catalogue.filter.category")} value={filters.category} options={categories.map(({ slug, name }) => ({ value: slug, label: name }))} />
      <FilterSelect name="level" label={t("catalogue.filter.level")} value={filters.level} options={LEVELS.map((level) => ({ value: level, label: levelLabel(level) }))} />
      <FilterSelect name="language" label={t("catalogue.filter.language")} value={filters.language} options={LANGUAGES.map((language) => ({ value: language, label: languageLabel(language) }))} />
      <FilterSelect name="price" label={t("catalogue.filter.price")} value={filters.price} options={[{ value: "free", label: t("catalogue.price.free") }, { value: "paid", label: t("catalogue.price.paid") }]} />
      <FilterSelect name="rating" label={t("catalogue.filter.rating")} value={filters.rating} options={RATINGS.map((rating) => ({ value: rating, label: t("catalogue.rating.atLeast", { rating }) }))} />
      <FilterSelect name="sort" any={false} label={t("catalogue.filter.sort")} value={filters.sort} options={SORTS.map((sort) => ({ value: sort, label: t(`catalogue.sort.${sort}`) }))} />
      <div className="col-span-full flex flex-wrap gap-4">
        <SubmitButton>{t("catalogue.filter.apply")}</SubmitButton>
        <Button asChild variant="quiet"><Link href="/courses">{t("catalogue.filter.clear")}</Link></Button>
      </div>
    </Form>
  );
}
