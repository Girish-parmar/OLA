"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { usePreferences, useSavePreference } from "../hooks/use-preferences";
import { CATEGORIES, CHANNELS, isOn } from "../schemas/preferences";

export function MessageSettings() {
  const saved = usePreferences();
  const save = useSavePreference();
  return (
    <section aria-labelledby="messages" className="grid gap-4">
      <h2 id="messages" className="text-xl font-bold">{t("messages.title")}</h2>
      <p className="text-muted">{t("messages.body")}</p>
      {saved.isError && <StateMessage title={t("messages.failed")} body={t("error.server.body")} action={<Button onClick={() => void saved.refetch()}>{t("error.server.action")}</Button>} />}
      {!saved.data && !saved.isError && <p role="status">{t("ui.loading")}</p>}
      {saved.data && CATEGORIES.map((category) => (
        <fieldset key={category} className="grid gap-2">
          <legend className="font-semibold">{t(`messages.category.${category}`)}</legend>
          {CHANNELS.map((channel) => {
            const saving = save.isPending && save.variables.category === category && save.variables.channel === channel;
            return (
              <label key={channel} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5 shrink-0" disabled={save.isPending} checked={saving ? save.variables.enabled : isOn(saved.data, category, channel)}
                  onChange={(event) => save.mutate({ category, channel, enabled: event.target.checked }, {
                    onSuccess: () => { toast.success(t("messages.saved")); }, onError: () => { toast.error(t("error.server.body")); },
                  })} />
                {t(`messages.channel.${channel}`)}
              </label>
            );
          })}
        </fieldset>
      ))}
      <p className="text-sm text-muted">{t("messages.security")} {t("messages.marketing")} {t("messages.quiet")}</p>
    </section>
  );
}
