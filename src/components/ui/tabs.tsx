"use client";

import { Tabs as Primitive } from "radix-ui";
import type { ReactNode } from "react";

export function Tabs({ label, items }: { label: string; items: { id: string; title: string; content: ReactNode }[] }) {
  return (
    <Primitive.Root defaultValue={items[0]?.id}>
      <Primitive.List aria-label={label} className="flex gap-4 overflow-x-auto border-b border-line">
        {items.map((item) => (
          <Primitive.Trigger
            key={item.id}
            value={item.id}
            className="min-h-11 shrink-0 border-b-2 border-transparent px-1 font-semibold text-muted -outline-offset-2 data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            {item.title}
          </Primitive.Trigger>
        ))}
      </Primitive.List>
      {items.map((item) => (
        <Primitive.Content key={item.id} value={item.id} className="py-4">{item.content}</Primitive.Content>
      ))}
    </Primitive.Root>
  );
}
