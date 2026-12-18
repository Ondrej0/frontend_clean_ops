import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, Clock3, RefreshCw, TriangleAlert, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getCleaner, type Cleaner } from "@/lib/employee";
import { getSites, type Site } from "@/lib/sites";
import { HoursSummary } from "@/components/layout/manager/HoursSummary";
import { dashboardRange, dashboardRows, rowsForSite, totals, type Period, type Rows } from "@/lib/dashboard";
import { formatShiftDate, formatShiftTime, getShifts, londonDate, type Shift } from "@/lib/shifts";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const control = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium";
const hours = (value: number) => `${Number(value.toFixed(1))}h`;
const percent = (value: number | null) => value == null ? "—" : `${Number(value.toFixed(1))}%`;

export function EmployeeAttendance() {
    const { cleanerId = "" } = useParams();
    const [profile, setProfile] = useState<{ key: string; cleaner?: Cleaner; sites: Site[]; error?: string }>();
    const [period, setPeriod] = useState<Period>("month");
    const [offset, setOffset] = useState(0);
    const [siteId, setSiteId] = useState("");
    const [result, setResult] = useState<{ key: string; rows: Rows; error?: string }>();
    const [attempt, setAttempt] = useState(0);
    const [now, setNow] = useState(Date.now);
    const today = londonDate(now);
    const range = dashboardRange(today, period, offset);
    const { fromDate, toDate } = range;
    const profileKey = [cleanerId, attempt].join(":");
    const shiftKey = [profileKey, fromDate, toDate].join(":");
    const employee = profile?.key === profileKey ? profile : undefined;
    const current = result?.key === shiftKey ? result : undefined;
    const cleaner = employee?.cleaner;
    const sites = employee?.sites ?? [];
    const loading = !employee || !current;
    const error = employee?.error || current?.error;

    useEffect(() => {
        let active = true;
        Promise.all([getCleaner(cleanerId), getSites()]).then(([employee, siteList]) => {
            if (active) setProfile({ key: profileKey, cleaner: employee, sites: siteList });
        }).catch((cause: unknown) => {
            if (active) setProfile({ key: profileKey, sites: [], error: cause instanceof Error ? cause.message : "Unable to load this employee." });
        });
        return () => { active = false; };
    }, [cleanerId, profileKey]);

    useEffect(() => {
        if (!cleanerId) return;
        const controller = new AbortController();
        getShifts(controller.signal, { fromDate, toDate }, { userId: cleanerId })
            .then(data => {
                if (!controller.signal.aborted) setResult({ key: shiftKey, rows: dashboardRows(data.shifts, fromDate, toDate, now) });
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) setResult({ key: shiftKey, rows: [], error: cause instanceof Error ? cause.message : "Unable to load attendance." });
            });
        return () => controller.abort();
    }, [cleanerId, fromDate, toDate, shiftKey, now]);

    const rows = useMemo(() => rowsForSite(current?.rows ?? [], siteId), [current, siteId]);
    const summary = totals(rows);
    const fullName = cleaner ? [cleaner.firstName, cleaner.lastName].filter(Boolean).join(" ") || "Unnamed employee" : "Employee attendance";
    const title = period === "month" ? new Date(`${fromDate}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : `${fromDate} – ${toDate}`;

    function retry() {
        setAttempt(value => value + 1);
        setNow(Date.now());
    }

    return <main className="min-h-full p-4 sm:p-10"><div className="mx-auto max-w-6xl space-y-5 text-slate-950">
        <Link to={`/manager/employees/${cleanerId}`} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"><ArrowLeft size={16}/>Back to employee</Link>
        <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">Attendance</p><h1 className="text-3xl font-bold">{fullName}</h1><p className="mt-2 text-slate-500">Review scheduled and worked shifts, attendance issues, and hours.</p></div><button className={control} aria-label="Refresh attendance" onClick={retry}><RefreshCw size={17}/></button></header>
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">{(["week", "month"] as const).map(value => <button key={value} aria-pressed={period === value} onClick={() => { setPeriod(value); setOffset(0); }} className={`rounded-lg px-3 py-2 ${period === value ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}>{value === "week" ? "Week" : "Month"}</button>)}</div><div className="flex items-center gap-2"><button className={control} aria-label="Previous period" onClick={() => setOffset(value => value - 1)}>Previous</button><span className="min-w-36 text-center text-sm font-semibold" aria-live="polite">{title}</span><button className={control} aria-label="Next period" onClick={() => setOffset(value => value + 1)}>Next</button></div></div>
        <label className="block max-w-xs text-sm font-semibold text-slate-700">Site
            <select aria-label="Filter attendance by site" className={`${control} mt-1 block w-full font-normal`} value={siteId}
                onChange={event => {
                    setSiteId(event.target.value);
                    if (error) retry();
                }}>
                <option value="">All sites</option>
                {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
        </label>
        {error && <div role="alert" className={`${panel} text-red-700`}>{error} <button className="ml-2 font-semibold underline" onClick={retry}>Try again</button></div>}
        {!error && loading && <p role="status" className={panel}>Loading attendance…</p>}
        {!error && !loading && <><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[
            ["Attendance", percent(summary.attendance), "blue"], ["All shifts", rows.length, "slate"], ["Completed", summary.completed, "green"], ["Missed", summary.missed, "amber"],
        ].map(([label, value, colour]) => <section key={label} className={panel}><p className="text-sm font-medium text-slate-600">{label}</p><p className={`mt-2 text-2xl font-bold ${colour === "amber" && Number(value) ? "text-amber-700" : ""}`}>{value}</p></section>)}</div>
            <section className={panel}>
                <h2 className="text-lg font-semibold">Attendance breakdown</h2>
                <HoursSummary summary={summary}/>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <Metric icon={<TriangleAlert/>} label="Late starts" value={summary.late}/>
                    <Metric icon={<XCircle/>} label="Early departures" value={summary.earlyDepartures}/>
                    <Metric icon={<Clock3/>} label="Late clock-outs" value={summary.lateClockOuts}/>
                    <Metric icon={<TriangleAlert/>} label="Missing clock-outs" value={summary.missingClockOuts}/>
                    <Metric icon={<TriangleAlert/>} label="Corrections required" value={summary.corrections}/>
                </div>
            </section>
            <section className={`${panel} overflow-x-auto`}><h2 className="text-lg font-semibold">Shift details</h2>{!rows.length ? <p className="mt-3 text-sm text-slate-500">No shifts in this period.</p> : <table className="mt-3 w-full min-w-[760px] text-left text-sm"><thead className="text-slate-500"><tr><th className="py-2 pr-4">Date</th><th className="py-2 pr-4">Site</th><th className="py-2 pr-4">Scheduled</th><th className="py-2 pr-4">Actual</th><th className="py-2 pr-4">Worked</th><th className="py-2">Status</th></tr></thead><tbody>{rows.map(({ shift }) => <ShiftRow key={shift.id} shift={shift}/>)}</tbody></table>}</section>
        </>}
    </div></main>;
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) { return <div className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm text-slate-500">{icon}<span>{label}</span></div><p className="mt-2 text-lg font-bold text-slate-900">{value}</p></div>; }
function ShiftRow({ shift }: { shift: Shift }) {
    const actual = shift.actualStart && shift.actualEnd ? `${formatShiftTime(shift.actualStart)}–${formatShiftTime(shift.actualEnd)}` : "—";
    const worked = shift.actualStart && shift.actualEnd ? hours(Math.max(0, Date.parse(shift.actualEnd) - Date.parse(shift.actualStart)) / 3600000) : "—";
    const status = shift.status === "NO_SHOW" ? "Missed" : shift.requiresManagerCorrection ? "Correction required" : shift.attendanceException?.status === "OPEN" ? "Needs review" : shift.status === "COMPLETED" ? "Completed" : shift.status === "IN_PROGRESS" ? "In progress" : "Scheduled";
    return <tr className="border-t border-slate-100 align-top"><td className="py-3 pr-4 whitespace-nowrap">{formatShiftDate(shift.scheduledStart)}</td><td className="py-3 pr-4">{shift.site.name}</td><td className="py-3 pr-4 whitespace-nowrap">{formatShiftTime(shift.scheduledStart)}–{formatShiftTime(shift.scheduledEnd)}</td><td className="py-3 pr-4 whitespace-nowrap">{actual}</td><td className="py-3 pr-4">{worked}</td><td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Completed" ? "bg-green-50 text-green-800" : status === "Missed" || status === "Correction required" || status === "Needs review" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-800"}`}>{status}</span></td></tr>;
}
