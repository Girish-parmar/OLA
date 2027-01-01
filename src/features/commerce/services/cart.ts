import { cartSchema, MAX_CART } from "../schemas/commerce";

// Kept in this browser only, so a visitor needs no account. It holds addresses of courses, never prices.
const KEY = "ola-cart";
const EMPTY: readonly string[] = [];
let text: string | null = null;
let cart = EMPTY;
const listeners = new Set<() => void>();

export function readCart(): readonly string[] {
  let now: string | null = null;
  try { now = localStorage.getItem(KEY); } catch { return cart; }
  if (now !== text) {
    text = now;
    try { cart = cartSchema.parse(JSON.parse(now ?? "[]")); } catch { cart = EMPTY; }
  }
  return cart;
}
export const noCart = () => EMPTY;

function write(next: readonly string[]) {
  cart = next;
  text = JSON.stringify(next);
  try { localStorage.setItem(KEY, text); } catch { /* Private windows may refuse. The cart then lasts until the page closes. */ }
  listeners.forEach((tell) => tell());
}
/** False when the cart is full. */
export function addToCart(slug: string): boolean {
  const now = readCart();
  if (now.includes(slug)) return true;
  if (now.length >= MAX_CART) return false;
  write([...now, slug]);
  return true;
}
export const removeFromCart = (slugs: readonly string[]) => write(readCart().filter((slug) => !slugs.includes(slug)));

export function watchCart(tell: () => void): () => void {
  listeners.add(tell);
  window.addEventListener("storage", tell);
  return () => { listeners.delete(tell); window.removeEventListener("storage", tell); };
}
