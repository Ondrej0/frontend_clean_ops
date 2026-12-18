import { useEffect, useRef, useState } from "react";
import { Flag, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getEmployeeFlags, matchesFlagSite, resolveEmployeeFlag, type EmployeeFlag, type EmployeeFlagStatus } from "@/lib/employeeFlags";
import { FlagCard } from "@/components/layout/FlagCard";

import { londonDate, type ShiftDateRange } from "@/lib/shifts";

interface Props {
    employeeId?: string;
    siteId?: string;
    range?: ShiftDateRange;
    siteShiftIds?: Set<string>;
    refreshKey?: number;
    onAttendanceResolved?: () => void;
}

export function EmployeeFlagsSection({ employeeId, siteId, range, siteShiftIds, refreshKey, onAttendanceResolved }: Props) {
    const [allDates, setAllDates] = useState(false);
    const [status, setStatus] = useState<EmployeeFlagStatus | "">("OPEN");
    const [result, setResult] = useState<{ key: string; flags: EmployeeFlag[]; error: string } | null>(null);
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [resolving, setResolving] = useState<string | null>(null);
    const resolvingRef = useRef(false);
    const filter = range ? undefined : status || undefined;
    const requestKey = [employeeId, filter, attempt].join(":");
    const loading = result?.key !== requestKey;
    const dated = (loading ? [] : result.flags).filter(flag => {
        if (!range || allDates) return true;
        const day = londonDate(flag.createdAt);
        return day >= range.fromDate && day <= range.toDate;
    });
    const scoped = dated.filter(flag => matchesFlagSite(flag, siteId, siteShiftIds));
    const unlinked = siteId && dated.some(flag => !flag.siteId && !matchesFlagSite(flag, siteId, siteShiftIds));
    const flags = scoped.filter(flag => !status || flag.status === status);
    const error = actionError || (loading ? "" : result.error);

    useEffect(() => {
        const controller = new AbortController();
        getEmployeeFlags(filter, employeeId, controller.signal)
            .then((flags) => { if (!controller.signal.aborted) setResult({ key: requestKey, flags, error: "" }); })
            .catch((cause: unknown) => { if (!controller.signal.aborted) setResult({ key: requestKey, flags: [], error: cause instanceof Error ? cause.message : "Unable to load employee flags." }); });
        return () => controller.abort();
    }, [filter, employeeId, requestKey, refreshKey]);

    function refresh() {
        setActionError("");
        setAttempt((value) => value + 1);
    }

    async function resolve(id: string) {
        if (resolvingRef.current) return;
        resolvingRef.current = true;
        setResolving(id);
        setActionError("");
        setNotice("");
        try {
            const resolved = await resolveEmployeeFlag(id);
            if (resolved.type === "ATTENDANCE_EXCEPTION") onAttendanceResolved?.();
            setNotice("Flag resolved. The report is preserved in resolved flags.");
            setAttempt((value) => value + 1);
        } catch (cause) {
            setActionError(cause instanceof Error ? cause.message : "Unable to resolve this flag.");
        } finally {
            resolvingRef.current = false;
            setResolving(null);
        }
    }

    return <section id="flags" aria-labelledby="employee-flags-heading" className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
            <div><h2 id="employee-flags-heading" className="flex items-center gap-2 text-lg font-semibold text-slate-950"><Flag className="size-5 text-red-600" aria-hidden="true" />Employee Flags</h2><p className="mt-1 text-sm text-slate-500">Review site issues, notes, schedule overlaps and attendance exceptions.</p></div>
            <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">Status
                    <select className="rounded-lg border border-slate-200 bg-white px-3 py-2" value={status} disabled={!!resolving} onChange={(event) => { setStatus(event.target.value as EmployeeFlagStatus | ""); setNotice(""); setActionError(""); }}>
                        <option value="OPEN">Open</option><option value="RESOLVED">Resolved</option><option value="">All</option>
                    </select>
                </label>
                <Button variant="outline" aria-label="Refresh employee flags" disabled={loading || !!resolving} onClick={refresh}><RefreshCw aria-hidden="true" /></Button>
            </div>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
            {range && <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600">
                {!loading && !error && <span>{scoped.length} raised · {scoped.filter(f => f.status === "OPEN").length} open · {scoped.filter(f => f.status === "RESOLVED").length} resolved</span>}
                <label className="flex items-center gap-2"><input type="checkbox" checked={allDates} onChange={event => setAllDates(event.target.checked)} />Include all report dates</label>
            </div>}
            {unlinked && <p className="text-sm text-slate-600">Some reports have no site and couldn’t be matched to shifts in this period. Select All sites to see them.</p>}
            {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
            {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><p>{error}</p><Button variant="outline" className="mt-2" disabled={!!resolving} onClick={refresh}>Try again</Button></div>}
            {loading && <p role="status" className="text-sm text-slate-500">Loading employee flags…</p>}
            {!loading && !error && flags.length === 0 && <p className="py-8 text-center text-slate-500">No {status ? status.toLowerCase() + " " : ""}employee flags.</p>}
            {!loading && flags.map((flag) => (
                <FlagCard key={flag.id} flag={flag} resolving={resolving} onResolve={resolve} />
            ))}
        </div>
    </section>;
}
