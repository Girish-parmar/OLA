import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StateMessage } from "@/components/ui/state-message";
import { PolicyText } from "@/features/legal/components/policy-text";
import { isPolicyKind, listPolicies } from "@/features/legal/services/policies";
import { t } from "@/lib/i18n";

async function read(params: PageProps<"/legal/[kind]">["params"]) {
  const { kind } = await params;
  if (!isPolicyKind(kind)) notFound();
  return { kind, policy: (await listPolicies()).find((item) => item.kind === kind) };
}

export async function generateMetadata({ params }: PageProps<"/legal/[kind]">): Promise<Metadata> {
  const { kind, policy } = await read(params);
  return { title: t(`legal.${kind}`), alternates: { canonical: `/legal/${kind}` }, ...(policy ? {} : { robots: { index: false } }) };
}

export default async function PolicyPage({ params }: PageProps<"/legal/[kind]">) {
  const { kind, policy } = await read(params);
  return policy ? <PolicyText policy={policy} /> : <StateMessage level="h1" title={t(`legal.${kind}`)} body={t("legal.none.body")} />;
}
