import { t } from "@/lib/i18n";

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="grid gap-1">
      <p className="text-sm font-semibold">{t("learn.percent", { percent })}</p>
      <progress aria-label={label} value={percent} max={100} className="h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-line [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary" />
    </div>
  );
}
