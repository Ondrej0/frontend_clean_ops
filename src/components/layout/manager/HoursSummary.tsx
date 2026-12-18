import type { totals } from "@/lib/dashboard";

type Hours = Pick<ReturnType<typeof totals>, "planned" | "scheduledToDate" | "worked" | "variance">;
const hours = (value: number) => Number(value.toFixed(1)) + "h";

export function HoursVariance({ value }: { value: number | null }) {
    if (value === null) return <span title="No completed shifts or confirmed no-shows yet">—</span>;
    const colour = value < 0 ? "text-red-700" : value > 0 ? "text-blue-700" : "text-emerald-700";
    const magnitude = Math.abs(value);
    const amount = magnitude > 0 && magnitude < 0.1
        ? (magnitude < 1 / 60 ? "<1m" : Math.round(magnitude * 60) + "m")
        : hours(magnitude);
    return <span className={colour + " font-semibold"}>{value < 0 ? "−" : value > 0 ? "+" : ""}{amount}</span>;
}

export function HoursSummary({ summary }: { summary: Hours }) {
    return <>
        <dl className="my-3 grid grid-cols-2 gap-3 text-sm text-slate-600 sm:grid-cols-4 [&_dd]:mt-1 [&_dd]:text-lg [&_dd]:font-semibold [&_dd]:text-slate-950">
            <div><dt><span aria-hidden="true" className="text-slate-400">● </span>Scheduled hours</dt><dd>{hours(summary.planned)}</dd></div>
            <div><dt>Scheduled to date</dt><dd>{hours(summary.scheduledToDate)}</dd></div>
            <div><dt><span aria-hidden="true" className="text-blue-600">● </span>Hours worked</dt><dd>{hours(summary.worked)}</dd></div>
            <div><dt>Hours variance</dt><dd><HoursVariance value={summary.variance}/></dd></div>
        </dl>
        <p className="text-xs leading-5 text-slate-600">Variance compares hours worked with scheduled hours for completed shifts and confirmed no-shows. Shifts awaiting review are excluded.</p>
    </>;
}
