import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { refresh } from "@/lib/refresh-queries";

/** A list that is still loading for the first time while a change is saved. The first answer is from before the change. */
async function shownAfter(work: (client: QueryClient) => Promise<unknown>) {
  const client = new QueryClient();
  const answers: ((value: string) => void)[] = [];
  const observer = new QueryObserver(client, { queryKey: ["list", 1], queryFn: () => new Promise<string>((resolve) => { answers.push(resolve); }) });
  const stop = observer.subscribe(() => undefined);
  const done = work(client);
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  answers[0]!("before the change");
  answers[1]?.("after the change");
  await done;
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  const { data, status } = observer.getCurrentResult();
  stop();
  return { data, status };
}

it("the library alone keeps the old answer, so this helper is needed", async () => {
  expect(await shownAfter((client) => client.invalidateQueries({ queryKey: ["list"] }))).toEqual({ data: "before the change", status: "success" });
});
it("refresh shows the list as it is after the change", async () => {
  expect(await shownAfter((client) => refresh(client, ["list"]))).toEqual({ data: "after the change", status: "success" });
});
