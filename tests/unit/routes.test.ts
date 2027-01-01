import { globSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";
import { pageMetadata } from "@/lib/page-metadata";
import { findRoute, INDEXED, menuFor, ROUTES, type RoutePath, safeNext, withNext } from "@/lib/routes";

const files = globSync("src/app/**/page.tsx").map((file) => ({
  path: `/${dirname(file).split("/").slice(2).filter((part) => !part.startsWith("(")).join("/")}`, text: readFileSync(file, "utf8"),
}));

describe("the page list", () => {
  it("names every page, and no page that does not exist", () => {
    expect(files.map(({ path }) => path).sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it("is what every restricted page checks", () => {
    const restricted = files.filter(({ path }) => { const route = ROUTES[path as RoutePath]; return "rights" in route || "signedIn" in route; });
    expect(restricted.length).toBeGreaterThan(10);
    for (const { path, text } of restricted) expect(text, path).toContain(`<Guard path="${path}">`);
  });

  it("gives every staff page a right", () => {
    for (const [path, route] of Object.entries(ROUTES)) {
      if (/^\/(admin|super|creator)\//.test(path)) expect("rights" in route && route.rights.length, path).toBeGreaterThan(0);
    }
  });

  it("keeps private pages away from search engines", () => {
    for (const [path, route] of Object.entries(ROUTES) as [RoutePath, object][]) {
      const isPrivate = "rights" in route || "signedIn" in route;
      expect(isPrivate && "indexable" in route, path).toBe(false);
      expect("robots" in pageMetadata(path), path).toBe(!("indexable" in route));
    }
    expect(INDEXED).toEqual(["/", "/courses", "/about", "/contact", "/report", "/grievance", "/verify"]);
  });

  it("finds fixed pages before pages with a part that varies", () => {
    expect(findRoute("/learn/support")).toMatchObject({ path: "/learn/support", fixed: true });
    expect(findRoute("/courses/colour-basics")).toMatchObject({ path: "/courses/[slug]", fixed: false });
    expect(findRoute("/learn/orders/7f3c")).toMatchObject({ path: "/learn/orders/[id]", fixed: false });
    expect(findRoute("/learn/colour-basics/7f3c")).toMatchObject({ path: "/learn/[course]/[lesson]" });
    for (const address of ["/courses/[slug]", "/toString"]) expect(findRoute(address)?.fixed ?? false).toBe(false);
    for (const address of ["/courses/a/b", "/nowhere", "/courses/", ""]) expect(findRoute(address), address).toBeNull();
  });
});

describe("menus", () => {
  const links = (area: Parameters<typeof menuFor>[0], ...rights: string[]) => menuFor(area, new Set(rights)).map(({ href }) => href);
  it("hold only what this person may open", () => {
    expect(links("/admin", "ticket.view", "policy.view")).toEqual(["/admin/tickets", "/admin/legal"]);
    expect(links("/super", "admin.assign")).toEqual(["/super/roles", "/super/roles/rights", "/super/video"]);
    expect(links("/super", "flag.edit")).toEqual(["/super/switches"]);
    expect(links("/super", "ticket.view")).toEqual([]);
    expect(links("/creator", "course.create")).toEqual(["/creator", "/creator/courses", "/creator/students", "/creator/profile"]);
    expect(menuFor("/creator", undefined)).toEqual([]);
  });
});

describe("going back after sign-in", () => {
  it.each(["/learn/support", "/admin/courses/7f3c", "/courses?q=colour+basics&page=2"])("returns to %s", (page) => {
    expect(safeNext(page)).toBe(page);
    expect(safeNext(new URLSearchParams(withNext("/sign-in", page).split("?")[1]).get("next"))).toBe(page);
  });

  it.each([
    "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "courses", "", "/nowhere", "/sign-in?next=/sign-in", "/two-step",
    `/courses?q=${"a".repeat(600)}`, "//", "/courses/../../x/y/z", undefined, null, ["/courses"], 7,
  ])("sends %j to the home page", (value) => { expect(safeNext(value)).toBe("/"); });

  it("leaves out what the framework adds, and an empty wish", () => {
    expect(safeNext("/learn/support?_rsc=abc")).toBe("/learn/support");
    expect(withNext("/two-step", "/")).toBe("/two-step");
  });
});
