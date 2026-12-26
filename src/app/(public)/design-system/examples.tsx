"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/components/ui/chart-card";
import { DataTable, type Sort } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { FileUploader } from "@/components/ui/file-uploader";
import { Stepper } from "@/components/ui/stepper";
import { Tabs } from "@/components/ui/tabs";
import { Toaster } from "@/components/ui/toaster";
import { CourseList } from "@/features/catalogue/components/course-list";

const SAMPLE_ROWS = [{ name: "Sample A", price: 300 }, { name: "Sample B", price: 100 }, { name: "Sample C", price: 200 }];
const SAMPLE = { subtitle: "Made-up course for this page", level: "beginner", language: "en", price_paise: 99900, validity_days: null, rating_avg: 4.5, category_name: "Design", category_slug: "design", creator_name: "Sample Creator" } as const;
const SAMPLE_COURSES = [
  { ...SAMPLE, slug: "sample-1", title: "Sample: Poster design" },
  { ...SAMPLE, slug: "sample-2", title: "Sample: A much longer course title that has to wrap over several lines", category_name: "Programming", category_slug: "programming", price_paise: 0 },
  { ...SAMPLE, slug: "sample-3", title: "नमूना: हिंदी शीर्षक", language: "hi", price_paise: 12345678, rating_avg: null },
];

let attempts = 0;
async function fakeUpload(_file: File, onProgress: (percent: number) => void) {
  onProgress(50);
  await new Promise((resolve) => setTimeout(resolve, 200));
  attempts += 1;
  if (attempts === 1) throw new Error("The first try fails on purpose");
}

export function Examples() {
  const [sort, setSort] = useState<Sort>({ column: "price", direction: "asc" });
  const rows = SAMPLE_ROWS.toSorted((a, b) => (sort.direction === "asc" ? 1 : -1) * (sort.column === "price" ? a.price - b.price : a.name.localeCompare(b.name)));
  return (
    <div className="grid min-w-0 gap-8">
      <h1 className="text-3xl font-extrabold">Design system</h1>
      <h2 className="text-2xl font-semibold">Course covers</h2>
      <CourseList courses={SAMPLE_COURSES} />
      <h2 className="text-2xl font-semibold">Controls</h2>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => toast("Saved")}>Show toast</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="quiet">Quiet</Button>
        <Button variant="danger">Danger</Button>
        <Button disabled>Disabled</Button>
        <Dialog trigger={<Button variant="secondary">Open dialog</Button>} title="Dialog title" description="What this dialog is for."><Input label="Dialog field" /></Dialog>
      </div>
      <div className="flex flex-wrap gap-3">
        <Badge>Neutral</Badge><Badge tone="primary">Primary</Badge><Badge tone="success">Success</Badge><Badge tone="warning">Warning</Badge><Badge tone="danger">Danger</Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="With hint" hint="A short hint" required />
        <Input label="With error" error="Enter at least 2 characters" defaultValue="A" />
        <Select label="Select"><option>One</option><option>Two</option></Select>
      </div>
      <Stepper steps={["Basics", "Curriculum", "Price", "Submit"]} current={1} />
      <Tabs label="Example tabs" items={[{ id: "a", title: "First", content: "First panel" }, { id: "b", title: "Second", content: "Second panel" }]} />
      <DataTable
        caption="Example table"
        columns={[
          { id: "name", title: "Name", sortable: true, cell: (row) => row.name },
          { id: "price", title: "Price", sortable: true, numeric: true, cell: (row) => row.price },
          { id: "note", title: "A wide column to test scrolling", cell: () => "Some text that needs a good amount of room" },
        ]}
        rows={rows}
        rowKey={(row) => row.name}
        sort={sort}
        onSort={setSort}
      />
      <ChartCard title="Chart card" summary="Says in words what the chart shows." />
      <FileUploader label="Lesson document" types={{ "application/pdf": "PDF" }} maxMegabytes={1} upload={fakeUpload} />
      <Toaster />
    </div>
  );
}
