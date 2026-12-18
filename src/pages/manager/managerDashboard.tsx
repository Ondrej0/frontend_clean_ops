import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, RefreshCw, TriangleAlert, ArrowUpRight } from "lucide-react";
import { EmployeeFlagsSection } from "@/components/layout/manager/EmployeeFlagsSection";
import { HoursSummary, HoursVariance } from "@/components/layout/manager/HoursSummary";
import { getSites, type Site } from "@/lib/sites";
import { getCleaners, type Employee } from "@/lib/employee";
import { formatShiftTime, londonDate, type ShiftDateRange } from "@/lib/shifts";
import { addDays, dashboardRange, dashboardRows, loadPeriod, rowsForSite, totals, type Period, type Rows } from "@/lib/dashboard";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const control = "rounded-lg border border-slate-200 bg-white p-2 text-sm font-medium hover:bg-slate-50";
const hours = (n: number) => Number(n.toFixed(1)) + "h";
const percent = (n: number | null) => n == null ? "—" : Number(n.toFixed(1)) + "%";
const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

export function ManagerDashboard() {
    const [period, setPeriod] = useState<Period>("day");
    const [offset, setOffset] = useState(0);
    const [siteId, setSiteId] = useState("");
    const [employeeId, setEmployeeId] = useState("");
    const [now, setNow] = useState(Date.now);
    const [attempt, setAttempt] = useState(0);
    const [sites, setSites] = useState<Site[]>();
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [siteError, setSiteError] = useState(false);
    const [result, setResult] = useState<{ key: string; rows: Rows; previous?: Rows; failed?: boolean }>();
    const today = londonDate(now);
    const range = dashboardRange(today, period, offset);
    const { fromDate, toDate } = range;
    const requestedSite = employeeId ? "" : siteId;
    const key = [period, offset, today, requestedSite, employeeId, attempt].join(":");
    const current = result?.key === key ? result : null;
    const rows = current && rowsForSite(current.rows, siteId);
    const previous = current?.previous && rowsForSite(current.previous, siteId);

    useEffect(() => {
        let active = true;
        Promise.all([getSites(), getCleaners()]).then(([siteList, employeeList]) => {
            if (active) { setSites(siteList); setEmployees(employeeList); }
        })
            .catch(() => { if (active) setSiteError(true); });
        return () => { active = false; };
    }, [attempt]);

    useEffect(() => {
        const timer = setInterval(() => {
            if (!document.hidden) setNow(Date.now());
        }, period === "day" && offset === 0 ? 60000 : 300000);
        return () => clearInterval(timer);
    }, [period, offset]);

    useEffect(() => {
        if (!sites) return;
        const controller = new AbortController();
        const { signal } = controller;
        const selected = sites.filter(site => !requestedSite || site.id === requestedSite);
        async function load() {
            const data = await loadPeriod(selected, { fromDate, toDate }, signal, employeeId);
            if (signal.aborted) return;
            const rows = dashboardRows(data, fromDate, toDate, now);
            setResult({ key, rows });
            if (period === "day" || offset > 0 || !rows.length) return;
            const prev = dashboardRange(today, period, offset - 1);
            if (!offset) {
                const end = addDays(prev.fromDate, (Date.parse(today) - Date.parse(fromDate)) / 86400000);
                if (end < prev.toDate) prev.toDate = end;
            }
            const earlier = await loadPeriod(selected, prev, signal, employeeId).catch(() => null);
            if (earlier && !signal.aborted) setResult({ key, rows, previous: dashboardRows(earlier, prev.fromDate, prev.toDate, now) });
        }
        load().catch(() => {
            if (!signal.aborted) setResult({ key, rows: [], failed: true });
            controller.abort();
        });
        return () => controller.abort();
    }, [sites, requestedSite, employeeId, key, period, offset, today, fromDate, toDate, now]);

    const title = period === "month" ? dateLabel(fromDate, { month: "long", year: "numeric" })
        : (period === "week" ? dateLabel(fromDate, { day: "numeric", month: "short" }) + " – " : "")
            + dateLabel(toDate, { day: "numeric", month: "short", year: "numeric" });
    function refresh() {
        setSites(undefined);
        setSiteError(false);
        setAttempt(a => a + 1);
        setNow(Date.now());
    }

    return <main className="min-h-full p-4 sm:p-10">
        <div className="mx-auto max-w-6xl space-y-5 text-slate-950">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div><p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">Operations</p>
                    <h1 className="text-3xl font-bold">Dashboard</h1></div>
                <div className="flex max-w-full gap-2">
                    <select aria-label="Filter by site" className={control + " min-w-0 max-w-64"} value={siteId} onChange={e => {
                        setSiteId(e.target.value);
                        if (current?.failed || siteError) refresh();
                    }}>
                        <option value="">All sites</option>
                        {sites?.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
                    </select>
                    <select aria-label="Filter by employee" className={control + " min-w-0 max-w-64"} value={employeeId} onChange={e => setEmployeeId(e.target.value)}>
                        <option value="">All employees</option>
                        {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.firstName} {employee.lastName}</option>)}
                    </select>
                    <button className={control} aria-label="Refresh dashboard" onClick={refresh}><RefreshCw size={18}/></button>
                </div>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
                    {(["day", "week", "month"] as const).map(p =>
                        <button key={p} aria-pressed={period === p && !offset} onClick={() => { setPeriod(p); setOffset(0); }}
                            className={"rounded-lg px-3 py-2 " + (period === p ? "bg-white text-blue-700 shadow-sm" : "text-slate-600")}>
                            {p === "day" ? "Today" : "This " + p}</button>)}
                </div>
                <div className="flex items-center gap-3 text-sm font-semibold">
                    <button className={control} aria-label={"Previous " + period} onClick={() => setOffset(n => n - 1)}><ChevronLeft size={16}/></button>
                    <span aria-live="polite">{title}</span>
                    <button className={control} aria-label={"Next " + period} onClick={() => setOffset(n => n + 1)}><ChevronRight size={16}/></button>
                </div>
            </div>
            {siteError || current?.failed ? <div role="alert" className={panel}>Couldn’t load the full overview. <button className="text-blue-700" onClick={refresh}>Try again</button></div>
                : !rows ? <p role="status" className={panel}>Loading shifts…</p>
                : !rows.length ? <p className={panel}>No shifts scheduled for this selection.</p>
                : <Overview period={period} range={range} rows={rows} previous={previous} partial={offset === 0}/>}
            <EmployeeFlagsSection key={attempt} range={range} siteId={siteId} employeeId={employeeId || undefined}/>
        </div>
    </main>;
}

function Overview({ rows, previous, period, range, partial }: { rows: Rows; previous?: Rows; period: Period; range: ShiftDateRange; partial: boolean }) {
    const t = totals(rows);
    const prev = previous && totals(previous);
    const month = period === "month";
    const cards = period === "day" ? [
        ["Total shifts", rows.length, "activity"], ["In progress", t.active, "activity"],
        ["Completed", t.completed, "activity"], ["Needs attention", t.problems, "attention"],
    ] : [
        [month ? "Estimated payroll" : "Scheduled", month ? t.missing ? "Unavailable" : "£" + t.pay.toLocaleString("en-GB") : hours(t.planned), month ? "payroll" : "hours"],
        ["Worked", hours(t.worked), "hours", prev && hours(prev.worked)],
        ["Completed", t.completed + " / " + rows.length, "sites", prev?.completed],
        ["Attendance", percent(t.attendance), "attendance", prev && percent(prev.attendance)],
    ];
    const groups = new Map<string, Rows>();
    for (const row of rows) {
        const id = row.shift.site.id;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id)!.push(row);
    }
    return <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map(([label, value, target, comparison]) => <a key={label} href={target === "payroll" ? "/manager/payroll" : "#" + target}
                className={panel + " group min-w-0 !p-4 hover:border-blue-300"}>
                <div className="flex justify-between text-sm font-medium text-slate-600">{label}<ArrowUpRight className="shrink-0 text-slate-400 group-hover:text-blue-600" size={16}/></div>
                <p className={"mt-2 break-words text-xl font-bold sm:text-2xl " + (target === "attention" && t.problems ? "text-amber-700" : "")}>{value}</p>
                {comparison != null && <p className="mt-1 text-xs text-slate-500">Previous {period} · {comparison}</p>}
            </a>)}
        </div>
        {period !== "day" && <>
            <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                <HoursChart rows={rows} month={month} range={range} summary={t}/>
                <section id="attendance" className={panel}>
                    <h2 className="text-lg font-semibold">Attendance</h2>
                    <div className="my-4 flex items-center gap-5">
                        <div className="grid size-24 shrink-0 place-items-center rounded-full" style={{ background: t.attendance == null ? "#e2e8f0" : "conic-gradient(#2563eb " + t.attendance + "%, #fda4af 0)" }}>
                            <span className="grid size-19 place-items-center rounded-full bg-white font-bold">{percent(t.attendance)}</span>
                        </div>
                        <div className="space-y-1 text-sm"><p>{t.completed + t.active} attended</p><p>{t.missed} no-shows</p><p>{t.late} late starts</p></div>
                    </div>
                    <p className="text-sm text-slate-500">Attendance counts completed and active shifts against those shifts plus no-shows.</p>
                </section>
            </div>
            <p className="text-xs leading-5 text-slate-600">Worked hours and pay count completed shifts only. {t.pending} pending review excluded.
                {month && t.missing > 0 && " Pay data missing for " + t.missing + " shifts."}
                {prev && " Comparisons use the previous " + period + (partial ? " through the equivalent day, where available." : ".")}</p>
        </>}
        <section id="attention" className={panel}>
            <h2 className="flex items-center gap-2 font-semibold"><TriangleAlert size={18} className="text-amber-600"/>Needs attention · {t.problems}</h2>
            {t.problems ? <ShiftList rows={rows.filter(row => row.problem)} issues/> : <p className="mt-2 text-sm text-slate-500">No shift issues for this period.</p>}
        </section>
        {period === "day" ? <section id="activity" className={panel}>
            <h2 className="text-lg font-semibold">Shift activity</h2>
            <ShiftList rows={rows}/>
        </section> : <section id="sites" className={panel + " overflow-x-auto"}>
            <h2 className="text-lg font-semibold">Site breakdown</h2>
            <table className="mt-3 w-full whitespace-nowrap text-right text-sm [&_td]:py-3 [&_th]:py-2 [&_th]:pl-4">
                <thead className="text-slate-500"><tr><th className="!pl-0 text-left">Site</th><th>Scheduled</th><th>Scheduled to date</th><th>Worked</th><th>Variance</th><th>Attendance</th><th>Issues</th></tr></thead>
                <tbody>{Array.from(groups, ([id, group]) => {
                    const site = totals(group);
                    return <tr key={id} className="border-t border-slate-100">
                        <td className="text-left"><Link className="font-medium text-blue-700 hover:underline" to={"/manager/sites/" + id}>{group[0].shift.site.name}</Link></td>
                        <td>{hours(site.planned)}</td><td>{hours(site.scheduledToDate)}</td><td>{hours(site.worked)}</td><td><HoursVariance value={site.variance}/></td>
                        <td>{percent(site.attendance)}</td><td>{site.problems}</td>
                    </tr>;
                })}</tbody>
            </table>
        </section>}
    </>;
}

function ShiftList({ rows, issues = false }: { rows: Rows; issues?: boolean }) {
    return <ul className="mt-3 max-h-96 divide-y divide-slate-100 overflow-auto text-sm">
        {rows.map(({ shift: s, date, problem }) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div><Link className="font-semibold hover:text-blue-700" to={"/manager/employees/" + s.employee.id}>{s.employee.firstName} {s.employee.lastName}</Link>
                <Link className="ml-2 text-xs font-semibold text-blue-700 hover:underline" to={`/manager/employees/${s.employee.id}/attendance`}>Attendance</Link>
                <p className="text-slate-500"><Link className="hover:underline" to={"/manager/sites/" + s.site.id}>{s.site.name}</Link>
                    {" · "}{issues && dateLabel(date, { day: "numeric", month: "short" }) + " "}{formatShiftTime(s.scheduledStart)}–{formatShiftTime(s.scheduledEnd)}</p></div>
            <span className={"rounded-lg px-3 py-1 text-xs font-semibold " + (issues || s.status === "NO_SHOW" ? "bg-amber-50 text-amber-800"
                : s.status === "COMPLETED" ? "bg-green-50 text-green-800" : "bg-blue-50 text-blue-800")}>
                {issues ? problem : { COMPLETED: "Completed", IN_PROGRESS: "In progress", SCHEDULED: "Scheduled", NO_SHOW: "No show", CANCELLED: "Cancelled" }[s.status]}</span>
        </li>)}
    </ul>;
}

function HoursChart({ rows, month, range, summary }: { rows: Rows; month: boolean; range: ShiftDateRange; summary: ReturnType<typeof totals> }) {
    const days: { date: string; planned: number; worked: number }[] = [];
    for (let date = range.fromDate; date <= range.toDate; date = addDays(date, 1)) {
        const { planned, worked } = totals(rows.filter(row => row.date === date));
        days.push({ date, planned, worked });
    }
    const max = Math.max(1, ...days.map(d => Math.max(d.planned, d.worked)));
    const x = (i: number) => (i + 0.5) * 700 / days.length;
    const y = (n: number) => 140 - n / max * 130;
    return <section id="hours" className={panel + " min-w-0"}>
        <h2 className="text-lg font-semibold">{month ? "Monthly" : "Weekly"} hours</h2>
        <HoursSummary summary={summary}/>
        <svg viewBox="-90 -5 805 185" className="w-full" aria-hidden="true">
            {[10, 75, 140].map(h => <g key={h}>
                <path d={"M0 " + h + "H700"} stroke="#e2e8f0"/>
                <text x="-10" y={h + 6} textAnchor="end" fill="#475569" fontSize="20">{hours(max * (140 - h) / 130)}</text>
            </g>)}
            {(["planned", "worked"] as const).map((field, index) => {
                const colour = index ? "#2563eb" : "#94a3b8";
                return month ? <polyline key={field} points={days.map((d,i) => x(i) + "," + y(d[field])).join(" ")} fill="none" stroke={colour} strokeWidth="4" strokeLinejoin="round"/>
                    : days.map((d,i) => <rect key={field + i} x={x(i) + (index ? 2 : -24)} y={y(d[field])} width="22" height={140 - y(d[field])} fill={colour} rx="4"/>);
            })}
            {days.map((d,i) => <g key={d.date}>
                {(!month || i % 5 === 0) && <text x={x(i)} y="168" textAnchor="middle" fill="#475569" fontSize="21">{month ? i + 1 : dateLabel(d.date, { weekday: "short" })}</text>}
                <rect x={i * 700 / days.length} width={700 / days.length} height="145" fill="transparent"><title>{d.date} · {hours(d.planned)} scheduled · {hours(d.worked)} worked</title></rect>
            </g>)}
        </svg>
        <details className="mt-2 text-sm"><summary className="cursor-pointer text-blue-700">Daily figures</summary>
            {days.map(d => <p key={d.date} className="mt-2">{d.date} · {hours(d.planned)} scheduled · {hours(d.worked)} worked</p>)}
        </details>
    </section>;
}
