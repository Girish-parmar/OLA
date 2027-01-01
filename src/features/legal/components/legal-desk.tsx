"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import { t } from "@/lib/i18n";
import { useDecideReport, useDecideRequest, useExportFor, useReports, useRequests } from "../hooks/use-legal-staff";
import { REPORT_STEPS, type ReportStatus, REQUEST_STEPS, type StaffRequest } from "../schemas/staff";
import { download } from "./download";
import { Incidents } from "./incidents";
import { Policies } from "./policies";
import { Reviews } from "./reviews";
import { DecisionButton, Due, OpenOrClosed, StaffList, Steps } from "./staff-parts";

export function LegalDesk({ rights }: { rights: string[] }) {
  const can = (right: string) => rights.includes(right);
  const tabs = [
    { id: "reports", right: "moderation.view", content: <Reports canEdit={can("moderation.edit")} canOpen={can("course.approve")} /> },
    { id: "reviews", right: "moderation.view", content: <Reviews canEdit={can("moderation.edit")} /> },
    { id: "requests", right: "consent.view", content: <Requests canEdit={can("consent.edit")} canExport={can("consent.export")} /> },
    { id: "policies", right: "policy.view", content: <Policies canEdit={can("policy.edit")} canPublish={can("policy.publish")} /> },
    { id: "incidents", right: "incident.view", content: <Incidents canEdit={can("incident.edit")} /> },
  ] as const;
  return <Tabs label={t("staff.title")} items={tabs.filter(({ right }) => can(right)).map(({ id, content }) => ({ id, title: t(`staff.tab.${id}`), content }))} />;
}

function Reports({ canEdit, canOpen }: { canEdit: boolean; canOpen: boolean }) {
  const [open, setOpen] = useState(true);
  const reports = useReports(open);
  const decide = useDecideReport();
  return (
    <div className="grid grid-cols-1 gap-4">
      <OpenOrClosed open={open} onChange={setOpen} />
      <StaffList query={reports}>
        {(report) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{report.reference}</h2><Badge>{t(`staff.report.status.${report.status}`)}</Badge></div>
            <p className="font-semibold">{t(`report.category.${report.category}`)}</p>
            {open && <Due at={report.clock_due_at} late={report.late} />}
            {/* Shown as text: a stranger sent it. Only our own course page becomes a link. */}
            <p className="text-sm wrap-anywhere">{report.url}</p>
            {canOpen && report.courseVersion && <p><Link href={`/admin/courses/${report.courseVersion}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("staff.report.course")}</Link></p>}
            <p className="whitespace-pre-line wrap-anywhere">{report.details}</p>
            <p className="text-sm text-muted wrap-anywhere">{t("staff.report.from", { name: report.contact_name, email: report.contact_email })}</p>
            <Steps entity="takedown_reports" id={report.id} statusName={(status) => t(`staff.report.status.${status as ReportStatus}`)} />
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                {REPORT_STEPS[report.status].map((decision) => (
                  <DecisionButton key={decision} label={t(`staff.report.do.${decision as Exclude<ReportStatus, "received">}`)} name={report.reference}
                    body={t(decision === "removed" ? "staff.report.removed.body" : "staff.report.body")}
                    decide={(reason) => decide.mutateAsync({ reportId: report.id, decision, reason })} />
                ))}
              </div>
            )}
          </>
        )}
      </StaffList>
    </div>
  );
}

function Requests({ canEdit, canExport }: { canEdit: boolean; canExport: boolean }) {
  const [open, setOpen] = useState(true);
  const requests = useRequests(open);
  const decide = useDecideRequest();
  const history = useExportFor();
  return (
    <div className="grid grid-cols-1 gap-4">
      <OpenOrClosed open={open} onChange={setOpen} />
      <StaffList query={requests}>
        {(request) => {
          const name = request.name ?? t("staff.request.unknown");
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{t(`legal.request.${request.kind}`)}</h2><Badge>{t(`legal.request.status.${request.status}`)}</Badge></div>
              {open && <Due at={request.due_at} late={request.late} />}
              <p className="text-sm text-muted wrap-anywhere">{t("staff.request.from", { name })}</p>
              {request.details && <p className="whitespace-pre-line wrap-anywhere">{request.details}</p>}
              <Steps entity="data_requests" id={request.id} statusName={(status) => t(`legal.request.status.${status as StaffRequest["status"]}`)} />
              <div className="flex flex-wrap gap-2">
                {canExport && <Button variant="secondary" disabled={history.isPending} onClick={() => history.mutate(request.user_id, { onSuccess: download, onError: (error) => { toast.error(error.message); } })}>{t("staff.request.export")}</Button>}
                {canEdit && REQUEST_STEPS[request.status].map((decision) => (
                  <DecisionButton key={decision} label={t(`staff.request.do.${decision}`)} name={`${t(`legal.request.${request.kind}`)}, ${name}`} body={t("staff.report.body")}
                    decide={(reason) => decide.mutateAsync({ requestId: request.id, decision, reason })} />
                ))}
              </div>
            </>
          );
        }}
      </StaffList>
    </div>
  );
}
