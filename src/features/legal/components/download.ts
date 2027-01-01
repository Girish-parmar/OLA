/** Saves an answer from the server as a file on this device. */
export function download(content: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: "consent-history.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
