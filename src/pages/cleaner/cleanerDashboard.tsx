import { useEffect, useState } from "react";
import { getShifts, londonDate, type ShiftsResponse, type Shift } from "@/lib/shifts";
import { monthRange, monthsSince, summarizeShifts, type ShiftGroup } from "@/lib/workSummary";

const labels: Record<ShiftGroup, string> = { completed: "Completed", missed: "Missed", cancelled: "Cancelled", inProgress: "In progress", upcoming: "Upcoming" };
const colors: Record<ShiftGroup, string> = { completed: "#059669", missed: "#e11d48", cancelled: "#94a3b8", inProgress: "#2563eb", upcoming: "#f59e0b" };
const money = (value: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(value);
const monthLabel = (month: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
const shiftDate = (value: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(value));

export function CleanerDashboard() {
    const [month, setMonth] = useState(() => londonDate(Date.now()).slice(0, 7));
    const [current] = useState(() => londonDate(Date.now()).slice(0, 7));
    const [data, setData] = useState<ShiftsResponse | null>(null);
    const [earliest, setEarliest] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reload, setReload] = useState(0);
    const [detail, setDetail] = useState<string | null>(null);
    const previous = new Date(`${current}-01T12:00:00Z`);
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    const previousMonth = previous.toISOString().slice(0, 7);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;
        getShifts(controller.signal, monthRange(month)).then((result) => {
            if (!active) return;
            setData(result);
            setEarliest(result.earliestShiftDate ?? null);
            setError("");
        }).catch((cause) => {
            if (active && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load your summary.");
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; controller.abort(); };
    }, [month, reload]);

    const summary = data ? summarizeShifts(data.shifts, month) : null;
    const counts = summary ? (Object.keys(labels) as ShiftGroup[]).map((key) => ({ key, count: summary.groups[key].length, color: colors[key] })) : [];
    let position = 0;
    const segments = counts.map(({ count, color }) => {
        const from = position;
        position += summary?.included.length ? count / summary.included.length * 100 : 0;
        return `${color} ${from}% ${position}%`;
    });
    const chartBackground = summary?.included.length ? `conic-gradient(${segments.join(", ")})` : "#e2e8f0";
    let visible: Shift[] = [];
    if (summary && detail) {
        visible = detail in summary.groups ? summary.groups[detail as ShiftGroup]
            : detail === "late" ? summary.late : detail === "early" ? summary.early
                : detail === "pending" ? summary.pending : detail === "missingRate" ? summary.missingRate
                    : summary.groups.completed.filter((shift) => !summary.pending.includes(shift));
    }

    return <main className="min-h-full p-6 sm:p-10"><div className="mx-auto max-w-6xl space-y-6">
        <header><p className="text-sm font-semibold uppercase tracking-widest text-blue-600">Cleaner</p><h1 className="mt-2 text-3xl font-bold text-slate-950">Dashboard</h1><p className="mt-2 text-slate-500">Your work and estimated gross pay. Times are in Europe/London.</p></header>
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><label htmlFor="summary-month" className="mr-3 font-semibold text-slate-700">Month</label><select id="summary-month" value={month} onChange={(event) => { setMonth(event.target.value); setDetail(null); setLoading(true); }} className="rounded-lg border border-slate-300 px-3 py-2 text-slate-900">{monthsSince(earliest, current).map((option) => <option key={option} value={option}>{option === current ? "This month" : option === previousMonth ? "Previous month" : monthLabel(option)}</option>)}</select><span className="ml-3 text-sm text-slate-500">{monthLabel(month)}</span></div>
        {loading && <p role="status" className="rounded-2xl bg-white p-6">Loading summary…</p>}
        {!loading && error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">{error}<button type="button" className="ml-3 underline" onClick={() => { setLoading(true); setReload((value) => value + 1); }}>Try again</button></div>}
        {!loading && !error && summary && <>
            <section aria-label="Monthly totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Total shifts" value={String(summary.included.length)} onClick={() => setDetail("all")} />
                <Stat label="Completed" value={String(summary.groups.completed.length)} onClick={() => setDetail("completed")} />
                <Stat label="Hours worked" value={`${Math.floor(summary.seconds / 3600)}h ${Math.floor(summary.seconds % 3600 / 60)}m`} onClick={() => setDetail("pay")} />
                <Stat label="Estimated gross pay" value={money(summary.pennies / 100)} onClick={() => setDetail("pay")} />
            </section>
            <section className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-semibold">Shift breakdown</h2><div className="mt-6 flex flex-wrap items-center gap-8"><div role="img" aria-label={`${summary.included.length} total shifts: ${counts.map(({ key, count }) => `${count} ${labels[key]}`).join(", ")}`} className="grid size-40 shrink-0 place-items-center rounded-full" style={{ background: chartBackground }}><div className="grid size-24 place-items-center rounded-full bg-white text-2xl font-bold">{summary.included.length}</div></div><ul className="space-y-2">{counts.map(({ key, count, color }) => <li key={key}><button type="button" onClick={() => setDetail(key)} className="flex items-center gap-2 text-left underline-offset-2 hover:underline"><span className="size-3 rounded-full" style={{ background: color }} />{labels[key]}: {count}</button></li>)}</ul></div></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-semibold">Attendance details</h2><div className="mt-5 grid gap-3 sm:grid-cols-2"><Stat label="Late arrivals" value={String(summary.late.length)} onClick={() => setDetail("late")} /><Stat label="Early departures" value={String(summary.early.length)} onClick={() => setDetail("early")} /></div>{summary.pending.length > 0 && <button type="button" className="mt-4 block text-sm font-medium text-amber-700 underline" onClick={() => setDetail("pending")}>{summary.pending.length} shift(s) pending attendance review, excluded from estimated pay</button>}{summary.missingRate.length > 0 && <button type="button" className="mt-3 block text-sm font-medium text-rose-700 underline" onClick={() => setDetail("missingRate")}>{summary.missingRate.length} shift(s) without a site rate, excluded from estimated pay</button>}{summary.provisional.length > 0 && <p className="mt-3 text-sm text-slate-500">{summary.provisional.length} older shift estimate(s) use the current site rate and may change.</p>}</div>
            </section>
            {detail && <section className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{detail === "all" ? "All shifts" : detail === "pay" ? "Worked shifts" : detail === "late" ? "Late arrivals" : detail === "early" ? "Early departures" : detail === "pending" ? "Pending review" : detail === "missingRate" ? "Missing site rate" : labels[detail as ShiftGroup]}</h2><button type="button" onClick={() => setDetail(null)} className="text-sm text-blue-700 underline">Close</button></div>{(detail === "all" ? summary.included : visible).length === 0 ? <p className="mt-4 text-slate-500">No shifts in this category.</p> : <ul className="mt-4 divide-y divide-slate-100">{(detail === "all" ? summary.included : visible).map((shift) => <li key={shift.id} className="py-3"><p className="font-medium">{shift.site.name} · {shiftDate(shift.scheduledStart)}</p><p className="mt-1 text-sm text-slate-600">{shift.status.replace("_", " ")} · {shift.actualStart && shift.actualEnd ? `${Math.round((Date.parse(shift.actualEnd) - Date.parse(shift.actualStart)) / 60000)} min worked` : "No completed time"} · {shift.hourlyRate == null ? "Rate unavailable" : `${money(shift.hourlyRate)}/hour`} · {shift.estimatedPay == null ? "Pay unavailable" : money(shift.estimatedPay)}{shift.provisionalRate ? " (provisional rate)" : ""}</p></li>)}</ul>}</section>}
        </>}
    </div></main>;
}

function Stat({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
    return <button type="button" onClick={onClick} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm hover:border-blue-300 focus-visible:outline-2 focus-visible:outline-blue-600"><span className="block text-sm text-slate-500">{label}</span><strong className="mt-2 block text-2xl text-slate-950">{value}</strong></button>;
}
