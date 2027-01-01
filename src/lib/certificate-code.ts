/** A typed code in its one written form, or null. O, I and L are never used, so they can only be meant as 0 and 1. */
export function readCode(text: string): string | null {
  const plain = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(plain) ? plain.match(/.{5}/g)!.join("-") : null;
}
