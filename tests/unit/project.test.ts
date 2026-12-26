import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";

describe("texts", () => {
  it("falls back to English", () => {
    expect(t("app.name", {}, "hi")).toBe("Online Learning Academy");
  });
});

describe("placeholders", () => {
  it("fills values and leaves unknown names visible", () => {
    expect(t("ui.pageOf", { page: 2 })).toBe("Page 2 of {pages}");
  });
});

describe("layer rules", () => {
  const eslint = new ESLint();
  async function blocked(filePath: string, from: string) {
    const [result] = await eslint.lintText(`import { x } from "${from}";\nexport const y = x;\n`, { filePath });
    return result!.messages.some((message) => message.ruleId === "no-restricted-imports");
  }

  it.each([
    ["src/features/commerce/components/a.tsx", "@supabase/supabase-js"],
    ["src/features/commerce/components/a.tsx", "../services/orders"],
    ["src/features/commerce/hooks/a.ts", "@supabase/supabase-js"],
    ["src/features/commerce/services/a.ts", "@/features/learning/components/player"],
    ["src/features/commerce/services/a.ts", "../../learning/services/progress"],
    ["src/app/learn/page.tsx", "@supabase/ssr"],
    ["src/app/learn/page.tsx", "@/features/learning/hooks/use-progress"],
  ])("%s cannot import %s", async (file, from) => {
    expect(await blocked(file, from)).toBe(true);
  });

  it.each([
    ["src/features/commerce/components/a.tsx", "../hooks/use-cart"],
    ["src/features/commerce/hooks/a.ts", "../services/orders"],
    ["src/features/commerce/services/a.ts", "@/features/learning/services/progress"],
    ["src/app/learn/page.tsx", "@/features/learning/components/player"],
  ])("%s can import %s", async (file, from) => {
    expect(await blocked(file, from)).toBe(false);
  });
});
