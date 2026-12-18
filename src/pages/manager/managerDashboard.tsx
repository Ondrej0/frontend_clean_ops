import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, RefreshCw, TriangleAlert, ArrowUpRight, CalendarDays, Clock3, CircleCheck, Flag } from "lucide-react";
import { EmployeeFlagsSection } from "@/components/layout/manager/EmployeeFlagsSection";
import { HoursSummary, HoursVariance } from "@/components/layout/manager/HoursSummary";
import { getSites, type Site } from "@/lib/sites";
import { getCleaners, type Employee } from "@/lib/employee";
import { formatShiftTime, londonDate, type ShiftDateRange } from "@/lib/shifts";
import {
    addDays, comparisonRange, continuingShifts, dashboardRange, dashboardRows, dashboardSelection,
    employeeAttendancePath, formatHours as hours, loadPeriod, rowsForSite, siteAttendancePath, totals, type Period, type Rows,
} from "@/lib/dashboard";

const panel = "scroll-mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const control = "min-h-10 rounded-lg border border-slate-200 bg-white p-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-60";
const percent = (n: number | null) => n == null ? "—" : Number(n.toFixed(1)) + "%";
const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const shortDate = (date: string) => dateLabel(date, { day: "numeric", month: "short" });

type Result = {
    key: string;
    rows: Rows;
    continuing: Rows;
    previous?: Rows | null;
    updated: number;
    failed?: boolean;
};

export function ManagerDashboard() {
    const [params, setParams] = useSearchParams();
    const siteId = params.get("siteId") || "";
    const employeeId = params.get("employeeId") || "";
    const [now, setNow] = useState(Date.now);
    const [attempt, setAttempt] = useState(0);
    const [sites, setSites] = useState<Site[]>();
    const [employees, setEmployees] = useState<Employee[]>();
    const [siteError, setSiteError] = useState(false);
    const [employeeError, setEmployeeError] = useState(false);
    const [result, setResult] = useState<Result>();
    const today = londonDate(now);
    const { period, anchor, range } = dashboardSelection(params, today);
    const { fromDate, toDate } = range;
    const live = today >= fromDate && today <= toDate;
    const requestedSite = employeeId ? "" : siteId;
    const key = JSON.stringify([fromDate, toDate, today, requestedSite, employeeId, attempt]);
    const current = result?.key === key ? result : null;
    const rows = current && rowsForSite(current.rows, siteId);
    const continuing = current && rowsForSite(current.continuing, siteId);
    const previous = current?.previous && rowsForSite(current.previous, siteId);
    const comparison = comparisonRange(range, period, today);
    const unknownSite = siteId && sites && !sites.some(site => site.id === siteId);

    useEffect(() => {
        let active = true;
        getSites().then(list => { if (active) setSites(list.sort((a,b) => a.name.localeCompare(b.name))); })
            .catch(() => { if (active) setSiteError(true); });
        getCleaners().then(list => { if (active) setEmployees(list.sort((a,b) =>
            (a.firstName + " " + a.lastName).localeCompare(b.firstName + " " + b.lastName))); })
            .catch(() => { if (active) setEmployeeError(true); });
        return () => { active = false; };
    }, [attempt]);

    useEffect(() => {
        function sync() {
            if (!document.hidden) setNow(Date.now());
        }
        const timer = setInterval(sync, period === "day" && live ? 60000 : 300000);
        document.addEventListener("visibilitychange", sync);
        return () => { clearInterval(timer); document.removeEventListener("visibilitychange", sync); };
    }, [period, live]);

    useEffect(() => {
        if (!sites && !employeeId) return;
        const controller = new AbortController();
        const { signal } = controller;
        const selected = sites?.filter(site => !requestedSite || site.id === requestedSite) ?? [];
        async function load() {
            const range = { fromDate, toDate };
            const data = await loadPeriod(selected, range, signal, employeeId);
            if (signal.aborted) return;
            const updated = Date.now();
            const rows = dashboardRows(data, fromDate, toDate, updated);
            const continuing = period === "day" && fromDate === today ? continuingShifts(data, today, updated) : [];
            const next = { key, rows, continuing, updated };
            setResult(next);
            const prev = comparisonRange(range, period, today);
            if (!prev || !rows.length) return;
            const earlier = await loadPeriod(selected, prev, signal, employeeId).catch(() => null);
            if (!signal.aborted) setResult({ ...next, previous: earlier && dashboardRows(earlier, prev.fromDate, prev.toDate, updated) });
        }
        load().catch(() => {
            if (!signal.aborted) setResult({ key, rows: [], continuing: [], updated: 0, failed: true });
            controller.abort();
        });
        return () => controller.abort();
    }, [sites, requestedSite, employeeId, key, period, today, fromDate, toDate, now]);

    const title = period === "month" ? dateLabel(fromDate, { month: "long", year: "numeric" })
        : period === "week" ? shortDate(fromDate) + " – " + dateLabel(toDate, { day: "numeric", month: "short", year: "numeric" })
        : dateLabel(fromDate, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    function refresh() {
        setSites(undefined);
        setSiteError(false);
        setEmployeeError(false);
        setAttempt(a => a + 1);
        setNow(Date.now());
    }
    function update(changes: Record<string, string>) {
        const next = new URLSearchParams(params);
        for (const [name, value] of Object.entries(changes)) {
            if (value) next.set(name, value);
            else next.delete(name);
        }
        setParams(next, { replace: true });
    }
    function move(direction: number) {
        const target = dashboardRange(anchor, period, direction);
        update({ date: target.fromDate <= today && target.toDate >= today ? "" : target.fromDate });
    }

    return <main className="min-h-full p-4 sm:p-6 xl:p-10">
        <div className="mx-auto max-w-6xl space-y-5 text-slate-950">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
                    <p className="mt-1 text-xs text-slate-600">{current?.updated ? "Updated " + formatShiftTime(new Date(current.updated).toISOString()) + " · " : ""}London time</p>
                </div>
                <div className="flex items-center gap-2">
                    <a href="#flags" className="inline-flex items-center gap-2 p-2 text-sm font-semibold text-blue-700 hover:underline"><Flag size={16}/>Flags</a>
                    <button className={control + " grid w-10 place-items-center"} aria-label="Refresh dashboard" onClick={refresh}><RefreshCw size={18}/></button>
                </div>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <div className="flex rounded-xl bg-slate-200/70 p-1 text-sm font-semibold">
                        {(["day", "week", "month"] as const).map(p =>
                            <button key={p} aria-pressed={period === p} onClick={() => update({ period: p })}
                                className={"rounded-lg px-3 py-2 capitalize " + (period === p ? "bg-white text-blue-700 shadow-sm" : "text-slate-600")}>{p}</button>)}
                    </div>
                    {params.has("date") && <button className="p-1 text-sm font-semibold text-blue-700 hover:underline" onClick={() => update({ date: "" })}>{period === "day" ? "Today" : "This " + period}</button>}
                </div>
                <div className="flex w-full items-center justify-between gap-2 text-sm font-semibold sm:w-auto">
                    <button className={control} aria-label={"Previous " + period} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
                    <span className="min-w-40 text-center" aria-live="polite">{title}</span>
                    <button className={control} aria-label={"Next " + period} onClick={() => move(1)}><ChevronRight size={18}/></button>
                </div>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 xl:w-auto">
                    <select aria-label="Filter by site" className={control + " min-w-0 flex-1 xl:w-44 xl:flex-none"} value={siteId}
                        disabled={!sites && !siteId} onChange={e => update({ siteId: e.target.value })}>
                        <option value="">All sites</option>
                        {siteId && (!sites || unknownSite) && <option value={siteId}>Selected site</option>}
                        {sites?.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
                    </select>
                    <select aria-label="Filter by employee" className={control + " min-w-0 flex-1 xl:w-44 xl:flex-none"} value={employeeId}
                        disabled={!employees && !employeeId} onChange={e => update({ employeeId: e.target.value })}>
                        <option value="">All employees</option>
                        {employeeId && !employees?.some(e => e.id === employeeId) && <option value={employeeId}>Selected employee</option>}
                        {employees?.map(person => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}
                    </select>
                    {(siteId || employeeId) && <button className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => update({ siteId: "", employeeId: "" })}>Clear</button>}
                </div>
            </div>
            {(employeeError || siteError) && <div role="alert" className={panel}>
                Couldn’t load {siteError && employeeError ? "sites or employees" : siteError ? "sites" : "employees"}. <button className="font-semibold text-blue-700" onClick={refresh}>Try again</button>
            </div>}
            {unknownSite ? <p role="alert" className={panel}>This site is unavailable. Clear the filter to see all sites.</p>
                : current?.failed ? <div role="alert" className={panel}>Couldn’t load all shifts. <button className="font-semibold text-blue-700" onClick={refresh}>Try again</button></div>
                : !rows ? !siteError && <p role="status" className={panel}>Loading shifts…</p>
                : <>
                    {!!continuing?.length && <section className={panel}>
                        <h2 className="font-semibold">Still clocked in from an earlier day · {continuing.length}</h2>
                        <p className="text-sm text-slate-600">Counted on the day the shift started.</p>
                        <ShiftList rows={continuing} period="day" showDate/>
                    </section>}
                    {!rows.length ? <p role="status" className={panel}>No shifts start in this period for this selection.</p>
                        : period === "day" ? <DailyActivity key={[fromDate,siteId,employeeId].join(":")} rows={rows}/>
                        : <Overview period={period} range={range} rows={rows} previous={previous} comparison={comparison}
                            siteId={siteId} employeeId={employeeId} today={today}/>}
                </>}
            <EmployeeFlagsSection refreshKey={now} range={range} siteId={siteId} employeeId={employeeId || undefined}
                siteShiftIds={siteId ? new Set([...(rows ?? []), ...(continuing ?? [])].map(row => row.shift.id)) : undefined}
                onAttendanceResolved={() => setNow(Date.now())}/>
        </div>
    </main>;
}

const dayFilters = [
    { label: "Total shifts", icon: CalendarDays, matches: () => true },
    { label: "In progress", icon: Clock3, matches: (row: Rows[number]) => row.shift.status === "IN_PROGRESS" },
    { label: "Completed", icon: CircleCheck, matches: (row: Rows[number]) => row.shift.status === "COMPLETED" },
    { label: "Needs attention", icon: TriangleAlert, matches: (row: Rows[number]) => !!row.problem },
];

function DailyActivity({ rows }: { rows: Rows }) {
    const [selected, setSelected] = useState(0);
    const visible = rows.filter(dayFilters[selected].matches);
    return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Filter shift activity">
            {dayFilters.map(({ label, icon: Icon, matches }, index) => {
                const count = rows.filter(matches).length;
                const alert = index === 3 && count > 0;
                return <button key={label} aria-pressed={index === selected} aria-controls="activity"
                    onClick={() => setSelected(index)} className={panel + " flex flex-col justify-between gap-2 text-left hover:border-blue-400 " +
                    (index === selected ? "border-blue-500 ring-1 ring-blue-500" : alert ? "border-amber-200" : "")}>
                    <span className="flex w-full items-center justify-between gap-1 text-sm font-medium text-slate-600">
                        {label}<Icon size={18} className={"hidden shrink-0 min-[880px]:block " + (alert ? "text-amber-600" : index === 2 ? "text-emerald-600" : "text-blue-600")}/>
                    </span>
                    <span className={"text-2xl font-bold " + (alert ? "text-amber-700" : "")}>{count}</span>
                </button>;
            })}
        </div>
        <section id="activity" className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold" aria-live="polite">{selected ? dayFilters[selected].label : "Shift activity"} · {visible.length}</h2>
                {selected > 0 && <button onClick={() => setSelected(0)} className="text-sm font-semibold text-blue-700">Show all shifts</button>}
            </div>
            {visible.length ? <ShiftList key={selected} rows={visible} period="day"/> : <p className="mt-3 text-sm text-slate-600">No matching shifts.</p>}
        </section>
    </>;
}

interface OverviewProps {
    rows: Rows;
    previous?: Rows | null;
    comparison?: ShiftDateRange;
    period: "week" | "month";
    range: ShiftDateRange;
    siteId: string;
    employeeId: string;
    today: string;
}

function Overview({ rows, previous, comparison, period, range, siteId, employeeId, today }: OverviewProps) {
    const t = totals(rows);
    const prev = previous?.length ? totals(previous) : undefined;
    const month = period === "month";
    const pay = t.missing ? "Unavailable" : t.completed === t.pending ? "—"
        : t.pay.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
    const query = new URLSearchParams({ ...range });
    if (siteId) query.set("siteId", siteId);
    if (employeeId) query.set("employeeId", employeeId);
    const cards = [
        { label: month ? "Estimated payroll" : "Scheduled", value: month ? pay : hours(t.planned), target: month ? "/manager/payroll?" + query : "#hours",
            note: month ? t.missing ? "Missing recorded rates or pay" : t.completed === t.pending ? "No confirmed hours" : "View payroll" : rows.length + " shifts" },
        { label: "Worked", value: hours(t.worked), target: "#hours", prior: prev && hours(prev.worked) },
        { label: "Completed", value: t.completed + " / " + rows.length, target: "#sites", prior: prev && String(prev.completed) },
        { label: "Attendance", value: percent(t.attendance), target: "#attendance", prior: prev && percent(prev.attendance) },
    ];
    const groups = new Map<string, Rows>();
    for (const row of rows) {
        const id = row.shift.site.id;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id)!.push(row);
    }
    return <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {cards.map(({ label, value, target, prior, note }) => {
                const content = <>
                    <div className="flex justify-between gap-1 text-sm font-medium text-slate-600">{label}<ArrowUpRight className="hidden shrink-0 text-slate-400 group-hover:text-blue-600 sm:block" size={16}/></div>
                    <p className="mt-2 break-words text-lg font-bold sm:text-2xl">{value}</p>
                    {(note || prior) && <p className="mt-1 text-xs text-slate-600">{note || "Previous " + period + " · " + prior}</p>}
                </>;
                const style = panel + " group min-w-0 hover:border-blue-300";
                return target.startsWith("#") ? <a key={label} href={target} className={style}>{content}</a>
                    : <Link key={label} to={target} className={style}>{content}</Link>;
            })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <div>
                {comparison && previous !== undefined && <p>{previous === null ? "Previous period unavailable." :
                    (prev ? "Previous figures cover " : "No shifts for ") + shortDate(comparison.fromDate) + " – " + shortDate(comparison.toDate) + "."}</p>}
                <p>Worked hours{month && " and pay"} include confirmed completed shifts only.
                    {t.pending > 0 && " Awaiting review · " + t.pending}
                    {month && t.missing > 0 && " · Missing pay data for " + t.missing + (t.missing === 1 ? " shift" : " shifts")}</p>
            </div>
            <a href="#attention" className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 font-semibold " + (t.problems ? "bg-amber-100 text-amber-900" : "bg-slate-100")}>
                <TriangleAlert size={16}/>Needs attention · {t.problems}
            </a>
        </div>
        <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
            <HoursChart rows={rows} month={month} range={range} summary={t} today={today}/>
            <section id="attendance" className={panel}>
                <h2 className="text-lg font-semibold">Attendance</h2>
                <div className="my-5 flex flex-wrap items-center gap-5">
                    <div className="grid size-24 shrink-0 place-items-center rounded-full" style={{ background: t.attendance == null ? "#e2e8f0" : "conic-gradient(#2563eb " + t.attendance + "%, #fda4af 0)" }}>
                        <span className="grid size-19 place-items-center rounded-full bg-white font-bold">{percent(t.attendance)}</span>
                    </div>
                    <div className="space-y-1 text-sm"><p>{t.completed + t.active} attended</p><p>{t.missed} {t.missed === 1 ? "no-show" : "no-shows"}</p><p>{t.late} late {t.late === 1 ? "start" : "starts"}</p></div>
                </div>
                <p className="text-sm text-slate-600">Attendance counts completed and in-progress shifts out of all starts and confirmed no-shows. Unstarted scheduled shifts are excluded.</p>
            </section>
        </div>
        <section id="attention" className={panel}>
            <h2 className="flex items-center gap-2 font-semibold"><TriangleAlert size={18} className="text-amber-600"/>Needs attention · {t.problems}</h2>
            {t.problems ? <ShiftList rows={rows.filter(row => row.problem)} period={period} showDate/> : <p className="mt-2 text-sm text-slate-600">No shift issues for this period.</p>}
        </section>
        <section id="sites" className={panel}>
            <h2 className="text-lg font-semibold">Site breakdown</h2>
            <div className="mt-3 divide-y divide-slate-100">
                {Array.from(groups, ([id, group]) => {
                    const site = totals(group);
                    return <div key={id} className="grid items-center gap-3 py-3 text-sm xl:grid-cols-[1fr_4fr]">
                        <Link className="inline-flex items-center gap-1 break-words font-semibold text-blue-700 hover:underline"
                            to={siteAttendancePath(id, employeeId, period, range.fromDate)}>{group[0].shift.site.name}<ArrowUpRight size={16} className="shrink-0"/></Link>
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7 xl:text-right [&_dt]:text-xs [&_dt]:text-slate-600 [&_dd]:mt-1 [&_dd]:font-medium">
                            <div><dt>Completed</dt><dd>{site.completed} / {group.length}</dd></div>
                            <div><dt>Scheduled</dt><dd>{hours(site.planned)}</dd></div>
                            <div><dt>To date</dt><dd>{hours(site.scheduledToDate)}</dd></div>
                            <div><dt>Worked</dt><dd>{hours(site.worked)}</dd></div>
                            <div><dt>Variance</dt><dd><HoursVariance value={site.variance}/></dd></div>
                            <div><dt>Attendance</dt><dd>{percent(site.attendance)}</dd></div>
                            <div><dt>Issues</dt><dd>{site.problems}</dd></div>
                        </dl>
                    </div>;
                })}
            </div>
        </section>
    </>;
}

function ShiftList({ rows, period, showDate = false }: { rows: Rows; period: Period; showDate?: boolean }) {
    return <ul className="mt-2 max-h-[32rem] divide-y divide-slate-100 overflow-auto text-sm">
        {rows.map(({ shift: s, date, problem }) => {
            const status = { COMPLETED: "Completed", IN_PROGRESS: "In progress", SCHEDULED: "Scheduled", NO_SHOW: "No show", CANCELLED: "Cancelled" }[s.status];
            const exception = s.attendanceException?.status === "OPEN";
            return <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-3 md:grid-cols-[1fr_1fr_11rem_auto] md:gap-3">
                <div className="min-w-0 break-words">
                    <Link className="font-semibold hover:text-blue-700" to={"/manager/employees/" + encodeURIComponent(s.employee.id)}>{s.employee.firstName} {s.employee.lastName}</Link>
                    <p className="text-slate-600"><Link className="hover:underline" to={"/manager/sites/" + encodeURIComponent(s.site.id)}>{s.site.name}</Link></p>
                </div>
                <div className="col-start-1 row-start-2 text-slate-600 tabular-nums md:col-start-2 md:row-start-auto">
                    <p>{showDate && shortDate(date) + " · "}{formatShiftTime(s.scheduledStart)}–{formatShiftTime(s.scheduledEnd)}
                        {londonDate(s.scheduledEnd) !== date && " " + shortDate(londonDate(s.scheduledEnd))}</p>
                    {s.actualStart && <p className="text-xs">{s.actualEnd ? "Actual " : "Clocked in "}{formatShiftTime(s.actualStart)}{s.actualEnd && "–" + formatShiftTime(s.actualEnd)}</p>}
                </div>
                <span className={"max-w-32 justify-self-end rounded-lg px-2 py-1 text-right text-xs font-semibold sm:max-w-none " + (problem ? "bg-amber-50 text-amber-900"
                    : s.status === "COMPLETED" ? "bg-green-50 text-green-800" : "bg-blue-50 text-blue-800")}>
                    {exception ? "Attendance exception" : problem || status}</span>
                <Link className="inline-flex items-center justify-self-end gap-1 py-2 font-semibold text-blue-700 hover:underline"
                    to={employeeAttendancePath(s.employee.id, s.site.id, period === "month" ? "month" : "week", date)}>
                    Attendance<ArrowUpRight size={15}/>
                </Link>
                {exception && <p className="col-span-full break-words text-xs text-slate-600">{problem}</p>}
            </li>;
        })}
    </ul>;
}

function HoursChart({ rows, month, range, summary, today }: { today: string; rows: Rows; month: boolean; range: ShiftDateRange; summary: ReturnType<typeof totals> }) {
    const days: { date: string; planned: number; worked: number }[] = [];
    for (let date = range.fromDate; date <= range.toDate; date = addDays(date, 1)) {
        const { planned, worked } = totals(rows.filter(row => row.date === date));
        days.push({ date, planned, worked });
    }
    const measured = days.filter(day => day.date <= today);
    const max = Math.max(1, ...days.map(d => Math.max(d.planned, d.worked)));
    const x = (i: number) => (i + 0.5) * 700 / days.length;
    const y = (n: number) => 140 - n / max * 130;
    return <section id="hours" className={panel + " min-w-0"}>
        <h2 className="text-lg font-semibold">{month ? "Monthly" : "Weekly"} hours</h2>
        <HoursSummary summary={summary}/>
        <svg viewBox="-105 -5 825 190" className="mt-3 w-full max-sm:[&_text]:text-[30px]" aria-hidden="true">
            {[10, 75, 140].map(h => <g key={h}>
                <path d={"M0 " + h + "H700"} stroke="#e2e8f0"/>
                <text x="-10" y={h + 6} textAnchor="end" fill="#475569" fontSize="20">{hours(max * (140 - h) / 130)}</text>
            </g>)}
            {(["planned", "worked"] as const).map((field, index) => {
                const colour = index ? "#2563eb" : "#94a3b8";
                const values = index ? measured : days;
                if (month && values.length === 1) return <circle key={field} cx={x(0)} cy={y(values[0][field])} r="5" fill={colour}/>;
                return month ? <polyline key={field} points={values.map((d,i) => x(i) + "," + y(d[field])).join(" ")} fill="none" stroke={colour} strokeWidth="4" strokeLinejoin="round"/>
                    : values.map((d,i) => <rect key={field + i} x={x(i) + (index ? 2 : -24)} y={y(d[field])} width="22" height={140 - y(d[field])} fill={colour} rx="4"/>);
            })}
            {days.map((d,i) => <g key={d.date}>
                {(!month || i % 5 === 0) && <text x={x(i)} y="168" textAnchor="middle" fill="#475569" fontSize="21">{month ? i + 1 : dateLabel(d.date, { weekday: "short" })}</text>}
                <rect x={i * 700 / days.length} width={700 / days.length} height="145" fill="transparent"><title>{d.date} · {hours(d.planned)} scheduled · {d.date > today ? "Upcoming" : hours(d.worked) + " worked"}</title></rect>
            </g>)}
        </svg>
        <details className="mt-2 text-sm"><summary className="cursor-pointer text-blue-700">Daily figures</summary>
            {days.map(d => <p key={d.date} className="mt-2">{d.date} · {hours(d.planned)} scheduled · {d.date > today ? "Upcoming" : hours(d.worked) + " worked"}</p>)}
        </details>
    </section>;
}
