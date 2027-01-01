"use client";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useOpenFile, useThumbnail } from "../hooks/use-courses";

export function Thumbnail({ versionId, title }: { versionId: string; title: string }) {
  const link = useThumbnail(versionId);
  if (link.isError) return <p>{t("thumbnail.failed")}</p>;
  if (!link.data) return <p role="status">{t("ui.loading")}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- a private link that expires must not go through the image cache
  return <img src={link.data} alt={t("thumbnail.alt", { name: title })} width={1280} height={720} className="h-auto w-full max-w-sm rounded-control border border-line" />;
}

export function OpenFile({ assetId, title }: { assetId: string; title: string }) {
  const open = useOpenFile();
  const show = (url: string) => Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener noreferrer" }).click();
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="secondary" disabled={open.isPending} onClick={() => open.mutate(assetId, { onSuccess: show })}>{t("review.file.open", { name: title })}</Button>
      <div role="alert" className="text-danger empty:hidden">{open.error?.message}</div>
    </div>
  );
}
