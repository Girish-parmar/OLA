import { beforeEach, describe, expect, it, vi } from "vitest";

const answer = vi.fn();
vi.mock("@/lib/supabase-public", () => ({ publicDatabase: { rpc: () => ({ abortSignal: answer }) } }));
const open = { data: { flags: { maintenance: false, sign_ups: true }, redirects: {} }, error: null };
const closed = { data: { flags: { maintenance: true, sign_ups: false }, redirects: { "/a": { to: "/b", code: 301 } } }, error: null };

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); answer.mockReset(); });
const load = () => import("@/features/traffic/services/site-rules");

describe("switches kept by the web server", () => {
  it("are waited for by every visit at the start, and read once", async () => {
    const { siteRules } = await load();
    let finish = (_value: unknown) => {};
    answer.mockReturnValue(new Promise((done) => { finish = done; }));
    const visits = [siteRules(), siteRules(), siteRules()];
    finish(closed);
    expect((await Promise.all(visits)).every(({ flags }) => flags.maintenance)).toBe(true);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it("are read again after 10 seconds, not before", async () => {
    const { siteRules } = await load();
    answer.mockResolvedValue(open);
    await siteRules();
    answer.mockResolvedValue(closed);
    vi.advanceTimersByTime(9_000);
    expect((await siteRules()).flags.maintenance).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect((await siteRules()).flags.maintenance).toBe(true);
  });

  it("stay as last known when the database does not answer, and a closed site stays closed", async () => {
    const { siteRules, isOn } = await load();
    answer.mockResolvedValue(closed);
    await siteRules();
    for (const trouble of [() => Promise.reject(new Error("timeout")), () => Promise.resolve({ data: null, error: { code: "X" } }), () => Promise.resolve({ data: { flags: 1 }, error: null })]) {
      vi.advanceTimersByTime(11_000);
      answer.mockImplementation(trouble);
      expect((await siteRules()).flags.maintenance).toBe(true);
      expect(await isOn("sign_ups")).toBe(false);
    }
  });

  it("leave pages open when nothing was ever read", async () => {
    const { siteRules, isOn } = await load();
    answer.mockRejectedValue(new Error("timeout"));
    expect((await siteRules()).flags.maintenance).toBeUndefined();
    expect(await isOn("sign_ups")).toBe(true);
  });
});
