import type { SiteEntryKind } from "@/lib/employeeFlags";
import { ArrowRight, Building2, Clock3, HandHeart, LogOut, NotebookPen, TriangleAlert, ScanLine, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { canRecordAttendance, type AttendanceAction } from "@/lib/attendance";
import { attendanceVariance, canOfferShift, clockingInformation, formatShiftDateTime, formatShiftTime, londonDate, type Shift, type ShiftStatus } from "@/lib/shifts";

const statuses: Record<ShiftStatus, { label: string; className: string }> = {
    COMPLETED: { label: "Completed", className: "bg-green-50 text-green-700" },
    CANCELLED: { label: "Cancelled", className: "bg-slate-100 text-slate-600" },
    NO_SHOW: { label: "No show", className: "bg-red-50 text-red-700" },
    IN_PROGRESS: { label: "In progress", className: "bg-blue-50 text-blue-700" },
    SCHEDULED: { label: "Scheduled", className: "bg-slate-50 text-slate-700" },
};

export function ShiftCard({ shift, now, onClock, onOffer, onAddEntry }: {
    shift: Shift;
    now: number;
    onClock: (action: AttendanceAction) => void;
    onOffer?: (shift: Shift, action: "offer" | "withdraw") => void;
    onAddEntry: (shift: Shift, kind: SiteEntryKind) => void;
}) {
    const status = statuses[shift.status];
    const overnight = londonDate(shift.scheduledStart) !== londonDate(shift.scheduledEnd);
    const information = clockingInformation(shift, now);
    const actions = (["clockIn", "clockOut"] as const).filter((action) => canRecordAttendance(shift, action));
    const variance = attendanceVariance(shift);
    return (
        <article className={`rounded-2xl border bg-white p-5 shadow-sm ${shift.offer ? "border-yellow-300 bg-yellow-50/60 ring-1 ring-yellow-200" : actions.length ? "border-emerald-200 ring-1 ring-emerald-100" : "border-slate-200"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="flex min-w-0 items-center gap-2 text-lg font-semibold text-slate-900">
                    <Building2 className="size-5 shrink-0 text-blue-600" aria-hidden="true" />
                    <span className="break-words">{shift.site.name}</span>
                </h3>
                <Badge className={status.className}>{status.label}</Badge>
            </div>
            <p className="mt-3 flex items-start gap-2 text-sm font-medium text-slate-700">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-blue-500" aria-hidden="true" />
                <span>Scheduled: {overnight
                    ? `${formatShiftDateTime(shift.scheduledStart)} – ${formatShiftDateTime(shift.scheduledEnd)} (overnight)`
                    : `${formatShiftTime(shift.scheduledStart)}–${formatShiftTime(shift.scheduledEnd)}`}</span>
            </p>
            {shift.offer && <div className="mt-3 rounded-xl border border-yellow-200 bg-yellow-100/70 p-3 text-sm text-yellow-900"><p className="font-semibold">Offered for cover</p><p className="mt-1">Other cleaners can take this shift until one hour before it starts.</p></div>}
            {(shift.actualStart || shift.actualEnd) && (
                <div className="mt-3 space-y-1 text-sm text-slate-500">
                    {shift.actualStart && <p>Actual start: {formatShiftDateTime(shift.actualStart)}</p>}
                    {shift.actualEnd && <p>Actual end: {formatShiftDateTime(shift.actualEnd)}</p>}
                </div>
            )}
            {variance.length > 0 && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    <p className="font-medium text-slate-700">Attendance record</p>
                    <p className="mt-1">{variance.join(" · ")}</p>
                </div>
            )}
            {information.length > 0 && (
                <div className={`mt-4 space-y-1 rounded-xl p-3 text-sm ${shift.requiresManagerCorrection ? "border border-red-200 bg-red-50 text-red-700" : "bg-blue-50 text-blue-700"}`}>
                    {information.map((text, index) => <p key={text} className={index === 0 ? "font-semibold" : ""}>{text}</p>)}
                </div>
            )}
            {shift.status === "COMPLETED" && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => onAddEntry(shift, "note")} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 px-4 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600">
                        <NotebookPen className="size-4" aria-hidden="true" />Add note
                    </button>
                    <button type="button" onClick={() => onAddEntry(shift, "issue")} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600">
                        <TriangleAlert className="size-4" aria-hidden="true" />Report issue
                    </button>
                </div>
            )}
            {actions.map((action) => (
                <button key={action} type="button" onClick={() => onClock(action)} className="group mt-4 flex min-h-14 w-full items-center gap-3 rounded-xl bg-emerald-600 px-4 py-3 text-left text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:bg-emerald-800">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">{action === "clockIn" ? <ScanLine className="size-5" aria-hidden="true" /> : <LogOut className="size-5" aria-hidden="true" />}</span>
                    <span className="flex-1"><span className="block font-semibold">{action === "clockIn" ? "Clock in" : "Clock out"}</span><span className="block text-xs text-emerald-50">Scan your site's QR code</span></span>
                    <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
            ))}
            {onOffer && (shift.offer || canOfferShift(shift, now)) && (
                <button type="button" onClick={() => onOffer(shift, shift.offer ? "withdraw" : "offer")} className={`mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${shift.offer ? "border-yellow-300 bg-white text-yellow-900 hover:bg-yellow-100 focus-visible:outline-yellow-600" : "border-blue-200 bg-white text-blue-700 hover:bg-blue-50 focus-visible:outline-blue-600"}`}>
                    {shift.offer ? <Undo2 className="size-4" aria-hidden="true" /> : <HandHeart className="size-4" aria-hidden="true" />}
                    {shift.offer ? "Withdraw offer" : "Offer this shift"}
                </button>
            )}
        </article>
    );
}
