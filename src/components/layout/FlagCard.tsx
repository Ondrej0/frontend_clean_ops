import { Check, Clock3, NotebookText, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { EmployeeFlag } from "@/lib/employeeFlags";
import { formatShiftDateTime } from "@/lib/shifts";

const labels = {
    SITE_ISSUE: "Site issue",
    SITE_NOTE: "Site note",
    SCHEDULE_OVERLAP: "Schedule overlap",
    ATTENDANCE_EXCEPTION: "Attendance exception",
};

interface Props {
    flag: EmployeeFlag;
    inSite?: boolean;
    resolving: string | null;
    onResolve?: (id: string) => void;
}

export function FlagCard({ flag, inSite = false, resolving, onResolve }: Props) {
    const open = flag.status === "OPEN";
    const label = labels[flag.type];
    const status = open ? (inSite ? "Active" : "Open") : "Resolved";
    const issue = flag.type === "SITE_ISSUE";
    const note = flag.type === "SITE_NOTE";
    const action = issue ? "Resolve issue" : inSite ? "Resolve note" : "Resolve flag";
    const Icon = issue ? TriangleAlert : note ? NotebookText : Clock3;
    const tone = issue ? "border-red-200 bg-red-50 text-red-800"
        : note ? "border-blue-200 bg-blue-50 text-blue-800"
        : "border-amber-300 bg-amber-50 text-amber-900";

    return <article className={`min-w-0 rounded-xl border p-4 sm:p-5 ${tone}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <h3 className="break-words font-semibold text-slate-900">{flag.employeeName}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <Icon className="size-4" aria-hidden="true" />{label}
                    {!inSite && (issue || note) && flag.siteId &&
                        <Link className="break-words font-medium underline underline-offset-2"
                            to={`/manager/sites/${encodeURIComponent(flag.siteId)}/${issue ? "issues" : "notes"}`}>
                            {flag.siteName || label}
                        </Link>}
                </div>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${!open ? "bg-green-100 text-green-800" : "bg-white ring-1 ring-current/20"}`}>{status}</span>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{flag.message}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 break-words text-xs text-slate-500">
                <p>{flag.type === "SITE_NOTE" ? "Added" : "Reported"} <time dateTime={flag.createdAt}>{formatShiftDateTime(flag.createdAt)}</time> (London)</p>
                {flag.resolvedAt && <p className="mt-1">Resolved{flag.resolvedByName && ` by ${flag.resolvedByName}`} <time dateTime={flag.resolvedAt}>{formatShiftDateTime(flag.resolvedAt)}</time> (London)</p>}
            </div>
            {open && onResolve && <Button variant="outline" disabled={!!resolving} onClick={() => onResolve(flag.id)}
                aria-label={`${action} by ${flag.employeeName} · ${label}`}>
                <Check aria-hidden="true" />{resolving === flag.id ? "Resolving…" : action}
            </Button>}
        </div>
    </article>;
}
