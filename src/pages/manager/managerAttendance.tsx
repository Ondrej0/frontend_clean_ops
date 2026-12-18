import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock3, RefreshCw, TriangleAlert, XCircle } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getCleaner } from "@/lib/employee";
import { getSite, getSites } from "@/lib/sites";
import { HoursSummary, HoursVariance } from "@/components/layout/manager/HoursSummary";
import { dashboardRange, dashboardRows, employeeAttendancePath, employeeGroups, rowsForSite, totals, type Rows } from "@/lib/dashboard";
import { formatShiftDate, formatShiftTime, getShifts, londonDate, type Shift } from "@/lib/shifts";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const control = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium";
const hours = (value: number) => `${Number(value.toFixed(1))}h`;
const percent = (value: number | null) => value == null ? "—" : `${Number(value.toFixed(1))}%`;


type Profile = { name: string; options: Map<string, string> };
const employeeName = (person: { firstName: string; lastName: string }) =>
    [person.firstName, person.lastName].filter(Boolean).join(" ") || "Unnamed employee";

async function loadProfile(siteId: string, cleanerId: string): Promise<Profile> {
    if (siteId) {
        const site = await getSite(siteId);
        return {
            name: site.name || "Unnamed site",
            options: new Map((site.assignedCleaners ?? []).map(person => [person.cleanerId, employeeName(person)])),
        };
    }
    const [employee, sites] = await Promise.all([getCleaner(cleanerId), getSites()]);
    return { name: employeeName(employee), options: new Map(sites.map(site => [site.id, site.name])) };
}

export function ManagerAttendance() {
    const { cleanerId = "", siteId = "" } = useParams();
    const siteView = Boolean(siteId);
    const [params, setParams] = useSearchParams();
    const period = params.get("period") === "week" ? "week" : "month";
    const filterKey = siteView ? "employeeId" : "siteId";
    const filter = params.get(filterKey) || "";
    const [profile, setProfile] = useState<{ key: string; data?: Profile; error?: string }>();
    const [result, setResult] = useState<{ key: string; rows: Rows; error?: string }>();
    const [attempt, setAttempt] = useState(0);
    const [now, setNow] = useState(Date.now);
    const date = params.get("date") || "";
    const anchor = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? date : londonDate(now);
    const { fromDate, toDate } = dashboardRange(anchor, period, 0);
    const profileKey = [siteId, cleanerId, attempt].join(":");
    const shiftKey = [profileKey, fromDate, toDate].join(":");
    const subject = profile?.key === profileKey ? profile : undefined;
    const current = result?.key === shiftKey ? result : undefined;
    const loading = !subject || !current;
    const error = subject?.error || current?.error;

    useEffect(() => {
        let active = true;
        loadProfile(siteId, cleanerId).then(data => {
            if (active) setProfile({ key: profileKey, data });
        }).catch((cause: unknown) => {
            if (active) setProfile({ key: profileKey, error: cause instanceof Error ? cause.message : "Unable to load details." });
        });
        return () => { active = false; };
    }, [siteId, cleanerId, profileKey]);

    useEffect(() => {
        const controller = new AbortController();
        getShifts(controller.signal, { fromDate, toDate }, siteId ? { siteId } : { userId: cleanerId })
            .then(data => {
                if (!controller.signal.aborted) setResult({ key: shiftKey, rows: dashboardRows(data.shifts, fromDate, toDate, now) });
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) setResult({ key: shiftKey, rows: [], error: cause instanceof Error ? cause.message : "Unable to load attendance." });
            });
        return () => controller.abort();
    }, [siteId, cleanerId, fromDate, toDate, shiftKey, now]);

    const all = current?.rows ?? [];
    const options = new Map(subject?.data?.options);
    // Keep historical and one-off assignments selectable too.
    for (const { shift } of all) {
        if (siteView) options.set(shift.employee.id, employeeName(shift.employee));
        else options.set(shift.site.id, shift.site.name);
    }
    const rows = siteView ? (filter ? all.filter(row => row.shift.employee.id === filter) : all) : rowsForSite(all, filter);
    const summary = totals(rows);
    const title = period === "month"
        ? new Date(fromDate).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
        : [fromDate, toDate].map(day => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })).join(" – ");
    const back = siteView ? `/manager/sites/${encodeURIComponent(siteId)}` : `/manager/employees/${encodeURIComponent(cleanerId)}`;
    const employeeLink = (id: string) => employeeAttendancePath(id, siteId, period, fromDate);

    function retry() {
        setAttempt(value => value + 1);
        setNow(Date.now());
    }

    function update(changes: Record<string, string>) {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setParams(next, { replace: true });
    }

    return <main className="min-h-full p-4 sm:p-10"><div className="mx-auto max-w-6xl space-y-5 text-slate-950">
        <Link to={back} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
            <ArrowLeft size={16}/>Back to {siteView ? "site" : "employee"}
        </Link>
        <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">{siteView ? "Site" : "Employee"} attendance</p>
                <h1 className="text-3xl font-bold">{subject?.data?.name || "Attendance"}</h1>
            </div>
            <button className={control} aria-label="Refresh attendance" onClick={retry}><RefreshCw size={17}/></button>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
                {(["week", "month"] as const).map(value => <button key={value} aria-pressed={period === value}
                    onClick={() => update({ period: value, date: "" })}
                    className={`rounded-lg px-3 py-2 ${period === value ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}>
                    {value === "week" ? "Week" : "Month"}
                </button>)}
            </div>
            <div className="flex items-center gap-2">
                <button className={control} aria-label="Previous period" onClick={() => update({ date: dashboardRange(anchor, period, -1).fromDate })}><ChevronLeft size={16}/></button>
                <span className="text-center text-sm font-semibold" aria-live="polite">{title}</span>
                <button className={control} aria-label="Next period" onClick={() => update({ date: dashboardRange(anchor, period, 1).fromDate })}><ChevronRight size={16}/></button>
            </div>
            <select aria-label={siteView ? "Filter attendance by employee" : "Filter attendance by site"}
                className={control + " max-w-full sm:max-w-xs"} value={filter}
                onChange={event => {
                    update({ [filterKey]: event.target.value });
                    if (error) retry();
                }}>
                <option value="">{siteView ? "All employees" : "All sites"}</option>
                {filter && !options.has(filter) && <option value={filter}>{siteView ? "Selected employee" : "Selected site"}</option>}
                {Array.from(options).sort((a,b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
        </div>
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
            {siteView && rows.length > 0 && <section className={panel + " overflow-x-auto"}>
                <h2 className="text-lg font-semibold">Employee breakdown</h2>
                <table className="mt-3 w-full whitespace-nowrap text-right text-sm [&_td]:py-3 [&_th]:py-2 [&_th]:pl-4">
                    <thead className="text-slate-500"><tr>
                        <th className="!pl-0 text-left">Employee</th><th>Shifts</th><th>Late starts</th><th>Missed</th>
                        <th>Attendance</th><th>Scheduled to date</th><th>Worked</th><th>Variance</th>
                    </tr></thead>
                    <tbody>{Array.from(employeeGroups(rows), ([id, group]) => {
                        const stats = totals(group);
                        return <tr key={id} className="border-t border-slate-100">
                            <td className="text-left"><Link className="font-semibold text-blue-700 hover:underline" to={employeeLink(id)}>
                                {employeeName(group[0].shift.employee)}
                            </Link></td>
                            <td>{group.length}</td><td>{stats.late}</td><td>{stats.missed}</td>
                            <td>{percent(stats.attendance)}</td><td>{hours(stats.scheduledToDate)}</td>
                            <td>{hours(stats.worked)}</td><td><HoursVariance value={stats.variance}/></td>
                        </tr>;
                    })}</tbody>
                </table>
            </section>}
            <section className={panel + " overflow-x-auto"}>
                <h2 className="text-lg font-semibold">Shift details</h2>
                {!rows.length ? <p className="mt-3 text-sm text-slate-500">No shifts in this period for this selection.</p> :
                    <table className="mt-3 w-full min-w-[760px] text-left text-sm [&_th]:py-2 [&_th]:pr-4">
                        <thead className="text-slate-500"><tr>
                            <th>Date</th><th>{siteView ? "Employee" : "Site"}</th><th>Scheduled</th><th>Actual</th><th>Worked</th><th>Status</th>
                        </tr></thead>
                        <tbody>{rows.map(({ shift }) => <ShiftRow key={shift.id} shift={shift}
                            employeePath={siteView ? employeeLink(shift.employee.id) : undefined}/>)}</tbody>
                    </table>}
            </section>
        </>}
    </div></main>;
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) { return <div className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 text-sm text-slate-500">{icon}<span>{label}</span></div><p className="mt-2 text-lg font-bold text-slate-900">{value}</p></div>; }
function ShiftRow({ shift, employeePath }: { shift: Shift; employeePath?: string }) {
    const actual = shift.actualStart ? `${formatShiftTime(shift.actualStart)}–${shift.actualEnd ? formatShiftTime(shift.actualEnd) : "…"}` : "—";
    const worked = shift.actualStart && shift.actualEnd ? hours(Math.max(0, Date.parse(shift.actualEnd) - Date.parse(shift.actualStart)) / 3600000) : "—";
    const status = shift.status === "NO_SHOW" ? "Missed" : shift.requiresManagerCorrection ? "Correction required" : shift.attendanceException?.status === "OPEN" ? "Needs review" : shift.status === "COMPLETED" ? "Completed" : shift.status === "IN_PROGRESS" ? "In progress" : "Scheduled";
    return <tr className="border-t border-slate-100 align-top"><td className="py-3 pr-4 whitespace-nowrap">{formatShiftDate(shift.scheduledStart)}</td><td className="py-3 pr-4">{employeePath
        ? <Link className="text-blue-700 hover:underline" to={employeePath}>{employeeName(shift.employee)}</Link>
        : shift.site.name}</td><td className="py-3 pr-4 whitespace-nowrap">{formatShiftTime(shift.scheduledStart)}–{formatShiftTime(shift.scheduledEnd)}</td><td className="py-3 pr-4 whitespace-nowrap">{actual}</td><td className="py-3 pr-4">{worked}</td><td className="py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Completed" ? "bg-green-50 text-green-800" : status === "Missed" || status === "Correction required" || status === "Needs review" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-800"}`}>{status}</span></td></tr>;
}
