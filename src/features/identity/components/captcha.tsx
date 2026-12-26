"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { env } from "@/lib/env";

type Turnstile = { render(element: HTMLElement, options: Record<string, unknown>): string; remove(id: string): void };
declare global {
  interface Window { turnstile?: Turnstile }
}

/** Cloudflare Turnstile. Shows nothing until a site key is set. Change `round` to ask for a new token. */
export function Captcha({ round, onToken }: { round: number; onToken: (token: string | undefined) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const api = window.turnstile;
    if (!ready || !api || !box.current) return;
    const id = api.render(box.current, { sitekey: env.captchaSiteKey, callback: onToken, "expired-callback": () => onToken(undefined) });
    return () => { api.remove(id); onToken(undefined); };
  }, [ready, round, onToken]);
  if (!env.captchaSiteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setReady(true)} />
      <div ref={box} />
    </>
  );
}
