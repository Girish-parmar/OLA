import type { TextKey } from "./i18n";

/** Switches a super admin can flip. Each is a row in `feature_flags`. */
export const FLAGS = ["maintenance", "payments", "sign_ups"] as const;
export type FlagKey = (typeof FLAGS)[number];

type Route = {
  title: TextKey;
  /** Search engines may list it. */
  indexable?: true;
  signedIn?: true;
  /** Staff page: any one of these rights opens it. */
  rights?: readonly string[];
  /** The page is closed while this switch is off. */
  flag?: FlagKey;
  /** Shown in the menu of its area, to people who may open it. */
  menu?: true;
  duringMaintenance?: true;
};

/** Every page of the site. Tests compare this list with the files in src/app. */
export const ROUTES = {
  "/": { title: "app.name", indexable: true },
  "/courses": { title: "catalogue.title", indexable: true },
  "/courses/[slug]": { title: "catalogue.title", indexable: true },
  "/creators/[slug]": { title: "catalogue.title", indexable: true },
  "/about": { title: "about.title", indexable: true },
  "/contact": { title: "contact.title", indexable: true },
  "/report": { title: "report.title", indexable: true },
  "/grievance": { title: "grievance.title", indexable: true },
  "/legal/[kind]": { title: "legal.terms", indexable: true },
  "/verify": { title: "certificate.check", indexable: true },
  "/verify/[publicId]": { title: "certificate.check" },
  "/maintenance": { title: "error.maintenance.title", duringMaintenance: true },
  "/unsubscribe": { title: "unsubscribe.title", duringMaintenance: true },
  "/design-system": { title: "design.title" },

  "/sign-in": { title: "identity.signIn.title", duringMaintenance: true },
  "/sign-up": { title: "identity.signUp.title", flag: "sign_ups" },
  "/reset": { title: "identity.reset.title", duringMaintenance: true },
  "/confirm": { title: "identity.confirm.title", duringMaintenance: true },
  "/two-step": { title: "identity.twoStep.title", signedIn: true, duringMaintenance: true },

  "/cart": { title: "cart.title" },
  "/checkout": { title: "checkout.title", signedIn: true },
  "/orders/[id]/result": { title: "result.title", signedIn: true },

  // Visitors may watch free previews.
  "/learn/[course]/[lesson]": { title: "player.title" },
  "/learn": { title: "learner.title", signedIn: true },
  "/learn/courses": { title: "learner.courses", signedIn: true },
  "/learn/wishlist": { title: "wishlist.title", signedIn: true },
  "/learn/certificates": { title: "certificate.mine", signedIn: true },
  "/learn/certificates/[publicId]": { title: "certificate.title", signedIn: true },
  "/learn/notifications": { title: "messages.title", signedIn: true },
  "/learn/orders": { title: "orders.title", signedIn: true },
  "/learn/orders/[id]": { title: "invoice.title", signedIn: true },
  "/learn/settings": { title: "identity.settings", signedIn: true },
  "/learn/support": { title: "support.title", signedIn: true },

  "/creator": { title: "creatorHome.title", rights: ["course.create"], menu: true },
  "/creator/courses": { title: "authoring.title", rights: ["course.create"], menu: true },
  "/creator/courses/[courseId]": { title: "authoring.title", rights: ["course.create"] },
  "/creator/students": { title: "students.title", rights: ["course.create"], menu: true },
  "/creator/profile": { title: "creatorProfile.title", rights: ["course.create"], menu: true },

  "/admin/courses": { title: "review.title", rights: ["course.approve"], menu: true },
  "/admin/courses/[versionId]": { title: "review.title", rights: ["course.approve"] },
  "/admin/refunds": { title: "refunds.title", rights: ["order.view"], menu: true },
  "/admin/tickets": { title: "desk.title", rights: ["ticket.view"], menu: true },
  // One right for each tab.
  "/admin/legal": { title: "staff.title", rights: ["moderation.view", "consent.view", "policy.view", "incident.view"], menu: true },
  "/admin/messages": { title: "outbox.title", rights: ["notification.view"], menu: true },
  "/admin/settings": { title: "settings.title", rights: ["traffic.view"], menu: true },

  "/super/roles": { title: "access.people", rights: ["admin.assign"], menu: true },
  "/super/roles/rights": { title: "access.rights", rights: ["admin.assign"], menu: true },
  "/super/video": { title: "usage.title", rights: ["admin.assign"], menu: true },
  "/super/switches": { title: "switches.title", rights: ["flag.edit"], menu: true },
} as const satisfies Record<string, Route>;

export type RoutePath = keyof typeof ROUTES;
const LIST = Object.entries(ROUTES) as [RoutePath, Route][];
// The one with the longest fixed beginning first, as Next.js does: an invoice is not a lesson of a course called "orders".
const PATTERNS = LIST.filter(([path]) => path.includes("[")).sort(([a], [b]) => b.indexOf("[") - a.indexOf("["))
  .map(([path, route]) => ({ path, route, test: new RegExp(`^${path.replace(/\[[^\]]+\]/g, "[^/]+")}$`) }));

/** `fixed` is false when part of the address names a course, a person or a record. */
export function findRoute(address: string): { path: RoutePath; route: Route; fixed: boolean } | null {
  if (Object.hasOwn(ROUTES, address) && !address.includes("[")) return { path: address as RoutePath, route: ROUTES[address as RoutePath], fixed: true };
  const found = PATTERNS.find(({ test }) => test.test(address));
  return found ? { path: found.path, route: found.route, fixed: false } : null;
}

/** The learner's menu, in its order. Everyone who is signed in may open all of it. */
export const LEARNER_MENU = ["/learn", "/learn/courses", "/learn/certificates", "/learn/orders", "/learn/wishlist", "/learn/support", "/learn/settings"] as const satisfies readonly RoutePath[];

export const menuFor = (area: "/admin" | "/creator" | "/super", rights: ReadonlySet<string> | undefined) =>
  LIST.filter(([path, route]) => route.menu && (path === area || path.startsWith(`${area}/`)) && route.rights?.some((right) => rights?.has(right)))
    .map(([href, { title }]) => ({ href, title }));

/** Fixed public pages, for the sitemap. */
export const INDEXED = LIST.filter(([path, route]) => route.indexable && !path.includes("[")).map(([path]) => path);

/** Where to go after signing in. Anything that is not one of our own pages becomes the home page. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 500) return "/";
  const base = "http://own.site";
  if (!URL.canParse(value, base)) return "/";
  const { origin, pathname, searchParams } = new URL(value, base);
  // Next.js adds this when a link is followed inside the site.
  searchParams.delete("_rsc");
  const open = origin === base && !["/sign-in", "/sign-up", "/two-step"].includes(pathname) && findRoute(pathname);
  return open ? pathname + (searchParams.size ? `?${searchParams.toString()}` : "") : "/";
}

export const withNext = (page: "/sign-in" | "/two-step", next: string) =>
  (next === "/" ? page : `${page}?${new URLSearchParams({ next }).toString()}`);
