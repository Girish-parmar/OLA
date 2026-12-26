import type { ReactNode } from "react";

/** The single column used by the sign-in screens. */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mx-auto grid w-full max-w-md gap-6"><h1 className="text-3xl font-extrabold">{title}</h1>{children}</div>;
}
