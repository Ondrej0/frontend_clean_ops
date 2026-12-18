import { getShifts, londonDate, type Shift, type ShiftDateRange } from "./shifts.ts";
import { calendarWeek, moveCalendarWeek } from "./shiftCalendar.ts";
import { monthRange } from "./workSummary.ts";

export type Period = "day" | "week" | "month";

export function addDays(date: string, days: number) {
    return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

export function dashboardRange(today: string, period: Period, offset: number) {
    if (period === "week") return moveCalendarWeek(calendarWeek(Date.parse(today)), offset);
    if (period === "month") {
        const start = new Date(today);
        start.setUTCMonth(start.getUTCMonth() + offset, 1);
        return monthRange(start.toISOString().slice(0, 7));
    }
    const day = addDays(today, offset);
    return { fromDate: day, toDate: day };
}

export function issue(shift: Shift, now: number) {
    if (shift.requiresManagerCorrection) return "Correction required";
    if (shift.status === "NO_SHOW") return "No show";
    if (shift.attendanceException?.status === "OPEN") return shift.attendanceException.message || "Attendance exception";
    if (shift.status === "SCHEDULED" && !shift.actualStart && Date.parse(shift.scheduledStart) < now) return "Awaiting clock-in";
    if (shift.status === "IN_PROGRESS" && shift.clockOutDeadline && Date.parse(shift.clockOutDeadline) < now) return "Missing clock-out";
    return "";
}

export function dashboardRows(shifts: Shift[], from: string, to: string, now: number) {
    return shifts.filter(s => s.status !== "CANCELLED").map(s => ({
        shift: s, date: londonDate(s.scheduledStart), problem: issue(s, now),
    })).filter(row => row.date >= from && row.date <= to)
        .sort((a, b) => Date.parse(a.shift.scheduledStart) - Date.parse(b.shift.scheduledStart));
}

export type Rows = ReturnType<typeof dashboardRows>;

export function employeeGroups(rows: Rows) {
    const groups = new Map<string, Rows>();
    for (const row of rows) {
        const id = row.shift.employee.id;
        const group = groups.get(id);
        if (group) group.push(row);
        else groups.set(id, [row]);
    }
    return groups;
}

export function employeeAttendancePath(employeeId: string, siteId: string, period: "week" | "month", date: string) {
    const query = new URLSearchParams({ siteId, period, date });
    return `/manager/employees/${encodeURIComponent(employeeId)}/attendance?${query}`;
}

// The shifts API accepts one filter. Employee results cover all their sites.
export async function loadPeriod(sites: { id: string }[], range: ShiftDateRange, signal: AbortSignal, employeeId: string) {
    if (employeeId) return (await getShifts(signal, range, { userId: employeeId })).shifts;
    const shifts: Shift[] = [];
    const queue = sites.values();
    async function worker() {
        for (const site of queue) {
            signal.throwIfAborted();
            const data = await getShifts(signal, range, { siteId: site.id });
            shifts.push(...data.shifts);
        }
    }
    await Promise.all(Array.from({ length: Math.min(4, sites.length) }, worker));
    return shifts;
}

export function rowsForSite(rows: Rows, siteId: string) {
    return siteId ? rows.filter(row => row.shift.site.id === siteId) : rows;
}

export function totals(rows: Rows) {
    let planned = 0, worked = 0, completed = 0, active = 0, missed = 0, late = 0, problems = 0;
    let scheduledToDate = 0, earlyDepartures = 0, lateClockOuts = 0, missingClockOuts = 0, corrections = 0;
    let pennies = 0, missing = 0, pending = 0;
    for (const { shift: s, problem } of rows) {
        const duration = Math.max(0, Date.parse(s.scheduledEnd) - Date.parse(s.scheduledStart));
        planned += duration;
        if (problem) problems++;
        if (s.requiresManagerCorrection) corrections++;
        if (s.status === "IN_PROGRESS" && !s.actualEnd) missingClockOuts++;
        if (s.status === "IN_PROGRESS") active++;
        if (s.actualStart && Date.parse(s.actualStart) > Date.parse(s.scheduledStart)) late++;
        if (s.actualEnd && Date.parse(s.actualEnd) < Date.parse(s.scheduledEnd)) earlyDepartures++;
        if (s.actualEnd && Date.parse(s.actualEnd) > Date.parse(s.scheduledEnd)) lateClockOuts++;
        // Only settled outcomes contribute to variance. A no-show contributes zero worked time.
        const underReview = s.requiresManagerCorrection || s.attendanceException?.status === "OPEN";
        if (s.status === "NO_SHOW") {
            missed++;
            if (!underReview) scheduledToDate += duration;
        }
        if (s.status !== "COMPLETED") continue;
        completed++;
        if (!s.actualStart || !s.actualEnd || underReview) {
            pending++;
            continue;
        }
        scheduledToDate += duration;
        worked += Math.max(0, Date.parse(s.actualEnd) - Date.parse(s.actualStart));
        if (s.estimatedPay == null || s.hourlyRate == null) missing++;
        else pennies += Math.round(s.estimatedPay * 100);
    }
    const attended = active + completed;
    const attendance = attended + missed ? 100 * attended / (attended + missed) : null;
    return { planned: planned / 3600000, worked: worked / 3600000, scheduledToDate: scheduledToDate / 3600000,
        variance: scheduledToDate ? (worked - scheduledToDate) / 3600000 : null,
        completed, active, missed, late, earlyDepartures, lateClockOuts, missingClockOuts, corrections,
        problems, attendance, missing, pending, pay: pennies / 100 };
}
