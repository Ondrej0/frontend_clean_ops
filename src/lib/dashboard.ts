import { londonDate, type Shift } from "./shifts.ts";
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

export function totals(rows: Rows) {
    let planned = 0, worked = 0, completed = 0, active = 0, missed = 0, late = 0, problems = 0;
    let pennies = 0, missing = 0, pending = 0;
    for (const { shift: s, problem } of rows) {
        planned += Date.parse(s.scheduledEnd) - Date.parse(s.scheduledStart);
        if (problem) problems++;
        if (s.status === "NO_SHOW") missed++;
        if (s.status === "IN_PROGRESS") active++;
        if (s.actualStart && Date.parse(s.actualStart) > Date.parse(s.scheduledStart)) late++;
        if (s.status !== "COMPLETED") continue;
        completed++;
        if (!s.actualStart || !s.actualEnd || s.requiresManagerCorrection || s.attendanceException?.status === "OPEN") {
            pending++;
            continue;
        }
        worked += Math.max(0, Date.parse(s.actualEnd) - Date.parse(s.actualStart));
        if (s.estimatedPay == null || s.hourlyRate == null) missing++;
        else pennies += Math.round(s.estimatedPay * 100);
    }
    const attended = active + completed;
    const attendance = attended + missed ? 100 * attended / (attended + missed) : null;
    return { planned: planned / 3600000, worked: worked / 3600000, completed, active, missed, late,
        problems, attendance, missing, pending, pay: pennies / 100 };
}
