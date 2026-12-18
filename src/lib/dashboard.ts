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

export function dashboardSelection(params: URLSearchParams, today: string) {
    const value = params.get("period");
    const period: Period = value === "week" || value === "month" ? value : "day";
    const date = params.get("date") ?? "";
    const valid = /^\d{4}-\d\d-\d\d$/.test(date) && date >= "1900-01-01" && date <= "9998-12-31"
        && Number.isFinite(Date.parse(date)) && addDays(date, 0) === date;
    const anchor = valid ? date : today;
    return { period, anchor, range: dashboardRange(anchor, period, 0) };
}

export function continuingShifts(shifts: Shift[], today: string, now: number) {
    return dashboardRows(shifts.filter(shift => shift.status === "IN_PROGRESS"), "", addDays(today, -1), now);
}

export function comparisonRange(range: ShiftDateRange, period: Period, today: string) {
    if (period === "day" || range.fromDate > today) return;
    const previous = dashboardRange(range.fromDate, period, -1);
    if (today <= range.toDate) {
        const end = addDays(previous.fromDate, (Date.parse(today) - Date.parse(range.fromDate)) / 86400000);
        if (end < previous.toDate) previous.toDate = end;
    }
    return previous;
}

function missingClockOut(shift: Shift, now: number) {
    return shift.status === "IN_PROGRESS" && !!shift.actualStart && !shift.actualEnd
        && (shift.requiresManagerCorrection || (!!shift.clockOutDeadline && Date.parse(shift.clockOutDeadline) < now));
}

const londonHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" });
function offsetAt(time: number) {
    return (Number(londonHour.format(time)) - new Date(time).getUTCHours() + 24) % 24;
}

// Payroll rejects ambiguous UK wall times during the repeated hour.
function ambiguousTime(time: number) {
    const date = new Date(time);
    if (date.getUTCHours() > 1) return false;
    return offsetAt(time - 3600000) > offsetAt(time + 3600000);
}

function recordedSeconds(shift: Shift) {
    if (!shift.actualStart || !shift.actualEnd) return 0;
    const start = Date.parse(shift.actualStart), end = Date.parse(shift.actualEnd);
    return end > start && !ambiguousTime(start) && !ambiguousTime(end) ? Math.floor((end - start) / 1000) : 0;
}

export function issue(shift: Shift, now: number, overdue = missingClockOut(shift, now), seconds = recordedSeconds(shift)) {
    if (overdue) return "Missing clock-out";
    if (shift.requiresManagerCorrection) return "Correction required";
    if (shift.status === "NO_SHOW") return "No show";
    if (shift.attendanceException?.status === "OPEN") return shift.attendanceException.message || "Attendance exception";
    if (shift.status === "COMPLETED" && !seconds) return "Check recorded times";
    if (shift.status === "SCHEDULED" && !shift.actualStart && Date.parse(shift.scheduledStart) < now)
        return Date.parse(shift.clockInDeadline) < now ? "Clock-in window closed" : "Awaiting clock-in";
    return "";
}

function payInPennies(shift: Shift, seconds: number) {
    // Exports require a saved rate. The shift API may substitute today's site
    // rate and estimates by wall time, which differs across a clock change.
    if (!seconds || shift.provisionalRate || shift.hourlyRate == null || !Number.isFinite(shift.hourlyRate)) return null;
    if (shift.actualStart && shift.actualEnd && offsetAt(Date.parse(shift.actualStart)) !== offsetAt(Date.parse(shift.actualEnd)))
        return Math.round(Math.round(shift.hourlyRate * 100) * seconds / 3600);
    return shift.estimatedPay != null && Number.isFinite(shift.estimatedPay) ? Math.round(shift.estimatedPay * 100) : null;
}

export function dashboardRows(shifts: Shift[], from: string, to: string, now: number) {
    return shifts.filter(s => s.status !== "CANCELLED").map(shift => {
        const overdue = missingClockOut(shift, now);
        const seconds = recordedSeconds(shift);
        return { shift, date: londonDate(shift.scheduledStart), overdue, seconds, pennies: payInPennies(shift, seconds),
            problem: issue(shift, now, overdue, seconds) };
    }).filter(row => row.date >= from && row.date <= to)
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

export function siteAttendancePath(siteId: string, employeeId: string, period: Period, date: string) {
    const query = new URLSearchParams({ period: period === "day" ? "week" : period, date });
    if (employeeId) query.set("employeeId", employeeId);
    return `/manager/sites/${encodeURIComponent(siteId)}/attendance?${query}`;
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

export const formatHours = (value: number) => Number(value.toFixed(2)) + "h";

export function totals(rows: Rows) {
    let planned = 0, worked = 0, completed = 0, active = 0, missed = 0, late = 0, problems = 0;
    let scheduledToDate = 0, earlyDepartures = 0, lateClockOuts = 0, missingClockOuts = 0, corrections = 0;
    let pennies = 0, missing = 0, pending = 0;
    for (const { shift: s, problem, overdue, seconds, pennies: estimate } of rows) {
        const duration = Math.max(0, Date.parse(s.scheduledEnd) - Date.parse(s.scheduledStart));
        planned += duration;
        if (problem) problems++;
        if (s.requiresManagerCorrection) corrections++;
        if (overdue) missingClockOuts++;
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
        if (!seconds || underReview) {
            pending++;
            continue;
        }
        scheduledToDate += duration;
        worked += seconds * 1000;
        if (estimate === null) missing++;
        else pennies += estimate;
    }
    const attended = active + completed;
    const attendance = attended + missed ? 100 * attended / (attended + missed) : null;
    return { planned: planned / 3600000, worked: worked / 3600000, scheduledToDate: scheduledToDate / 3600000,
        variance: scheduledToDate ? (worked - scheduledToDate) / 3600000 : null,
        completed, active, missed, late, earlyDepartures, lateClockOuts, missingClockOuts, corrections,
        problems, attendance, missing, pending, pay: pennies / 100 };
}
