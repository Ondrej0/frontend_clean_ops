import { sessionRequest } from "./session.ts";
import type { ShiftDateRange } from "./shifts.ts";

export type EmployeeFlagStatus = "OPEN" | "RESOLVED";
export interface EmployeeFlag {
    id: string;
    employeeId: string;
    employeeName: string;
    type: "SCHEDULE_OVERLAP" | "ATTENDANCE_EXCEPTION" | "SITE_NOTE" | "SITE_ISSUE";
    siteId: string | null;
    siteName: string | null;
    resolvedByName: string | null;
    status: EmployeeFlagStatus;
    message: string;
    createdAt: string;
    resolvedAt: string | null;
    resolvedBy: string | null;
    firstShiftId: string | null;
    secondShiftId: string | null;
}
export interface OverlapReportResult { detected: number; created: number; alreadyReported: number }

// Attendance exceptions and overlaps can have shift references but no site ID.
export function matchesFlagSite(flag: EmployeeFlag, siteId?: string, siteShiftIds?: Set<string>) {
    if (!siteId) return true;
    if (flag.siteId) return flag.siteId === siteId;
    return [flag.firstShiftId, flag.secondShiftId].some(id => id && siteShiftIds?.has(id));
}

export type SiteEntryKind = "note" | "issue";
export type NoteTarget = { siteId: string } | { shiftId: string };

export async function addSiteEntry(target: NoteTarget, message: string, kind: SiteEntryKind): Promise<EmployeeFlag> {
    const resource = "shiftId" in target
        ? `shifts/${encodeURIComponent(target.shiftId)}`
        : `sites/${encodeURIComponent(target.siteId)}`;
    const response = await sessionRequest(`/api/${resource}/${kind}s`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.trim() }),
    }, `We couldn't save your ${kind}. Please try again.`);
    return response.json();
}

export async function getSiteEntries(siteId: string, kind: SiteEntryKind, signal?: AbortSignal): Promise<EmployeeFlag[]> {
    const response = await sessionRequest(`/api/sites/${encodeURIComponent(siteId)}/${kind}s`, { signal },
        `We couldn't load the ${kind}s for this site.`);
    return response.json();
}

export async function reportScheduleOverlaps(range: ShiftDateRange): Promise<OverlapReportResult> {
    const response = await sessionRequest("/api/employee-flags/schedule-overlaps", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDate: range.fromDate, toDate: range.toDate }),
    });
    return response.json() as Promise<OverlapReportResult>;
}

export function overlapReportMessage(result: OverlapReportResult): string {
    if (result.detected === 0) return "No overlaps were found. Your schedule may have changed since it was loaded.";
    if (result.created === 0) return "All detected overlaps have already been reported and are awaiting resolution.";
    return `${result.created} ${result.created === 1 ? "overlap has" : "overlaps have"} been reported to your manager.${result.alreadyReported > 0 ? ` ${result.alreadyReported} already reported.` : ""}`;
}

export async function getEmployeeFlags(status?: EmployeeFlagStatus, employeeId?: string, signal?: AbortSignal): Promise<EmployeeFlag[]> {
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    if (employeeId) query.set("employeeId", employeeId);
    const response = await sessionRequest(`/api/employee-flags?${query}`, { signal });
    return response.json() as Promise<EmployeeFlag[]>;
}

export async function resolveEmployeeFlag(id: string): Promise<EmployeeFlag> {
    const response = await sessionRequest(`/api/employee-flags/${encodeURIComponent(id)}/resolve`, { method: "POST" });
    return response.json() as Promise<EmployeeFlag>;
}
