import { describe, expect, it } from "vitest";
import { filtersSchema, filtersToHref } from "@/features/catalogue/schemas/catalogue";
import { formatPaise } from "@/lib/money";

describe("catalogue filters", () => {
  it("keeps good values", () => {
    expect(filtersSchema.parse({ q: "  poster ", category: "design", level: "beginner", language: "hi", price: "free", rating: "4", sort: "price_low", page: "3" }))
      .toEqual({ q: "poster", category: "design", level: "beginner", language: "hi", price: "free", rating: 4, sort: "price_low", page: 3 });
  });
  it.each([
    { q: "x".repeat(101) }, { q: "   " }, { q: ["a", "b"] }, { category: "../admin" }, { level: "expert" }, { language: "xx" }, { price: "0" },
    { rating: "5" }, { rating: "" }, { sort: "id; drop table" }, { page: "0" }, { page: "1.5" }, { page: "9999" }, { page: "abc" }, { unknown: "1" },
  ])("ignores %o", (input) => {
    expect(filtersSchema.parse(input)).toEqual({ sort: "newest", page: 1 });
  });
  it("writes only what differs from the default, safely encoded", () => {
    expect(filtersToHref(filtersSchema.parse({}))).toBe("/courses");
    expect(filtersToHref(filtersSchema.parse({ q: "a&b=c", page: "2" }))).toBe("/courses?q=a%26b%3Dc&page=2");
  });
});

describe("money", () => {
  it.each([[99900, "₹999"], [99950, "₹999.50"], [12345678, "₹1,23,456.78"], [0, "₹0"]])("shows %i paise as %s", (paise, text) => {
    expect(formatPaise(paise)).toBe(text);
  });
});
