import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { addToCart, noCart, readCart, removeFromCart, watchCart } from "../services/cart";
import { listCartCourses } from "../services/orders";

const never = () => () => {};
export function useCart() {
  const slugs = useSyncExternalStore(watchCart, readCart, noCart);
  // False on the server and for a moment after, so an unread cart is not shown as empty.
  const ready = useSyncExternalStore(never, () => true, () => false);
  return { slugs, ready, add: addToCart, remove: removeFromCart };
}
export function useCartCourses() {
  const { slugs, ready, remove } = useCart();
  // Prices are read again each time. The server checks them once more.
  const query = useQuery({ queryKey: ["commerce", "cart", slugs], queryFn: () => listCartCourses(slugs), enabled: ready, staleTime: 0 });
  const courses = query.data;
  return { query, courses, slugs, remove, totalPaise: courses?.reduce((sum, { pricePaise }) => sum + pricePaise, 0) ?? 0 };
}
