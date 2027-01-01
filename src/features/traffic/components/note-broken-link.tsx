"use client";

import { useNoteBrokenLink } from "../hooks/use-redirects";

/** On the "page not found" screen. Runs in the browser, so most robots are not counted. */
export function NoteBrokenLink() {
  useNoteBrokenLink();
  return null;
}
