import { londonDate, type Shift } from "./shifts.ts";

export type ShiftGroup = "completed" | "missed" | "cancelled" | "inProgress" | "upcoming";

export function monthRange(month: string) {
    const [year, number] = month.split("-").map(Number);
    const end = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
    return { fromDate: `${month}-01`, toDate: end };
}

export function monthsSince(first: string | null | undefined, current: string): string[] {
    const [currentYear, currentMonth] = current.split("-").map(Number);
    const previous = `${currentMonth === 1 ? currentYear - 1 : currentYear}-${String(currentMonth === 1 ? 12 : currentMonth - 1).padStart(2, "0")}`;
    const start = first?.slice(0, 7) && first.slice(0, 7) < previous ? first.slice(0, 7) : previous;
    const months: string[] = [];
    for (let value = current; value >= start;) {
        months.push(value);
        const [year, month] = value.split("-").map(Number);
        value = `${month === 1 ? year - 1 : year}-${String(month === 1 ? 12 : month - 1).padStart(2, "0")}`;
    }
    return months;
}

export function summarizeShifts(shifts: Shift[], month: string) {
    const included = shifts.filter((shift) => londonDate(shift.scheduledStart).startsWith(month));
    const groups: Record<ShiftGroup, Shift[]> = { completed: [], missed: [], cancelled: [], inProgress: [], upcoming: [] };
    const late: Shift[] = [];
    const early: Shift[] = [];
    const pending: Shift[] = [];
    const missingRate: Shift[] = [];
    const provisional: Shift[] = [];
    let seconds = 0;
    let pennies = 0;
    for (const shift of included) {
        const group: ShiftGroup = shift.status === "COMPLETED" ? "completed"
            : shift.status === "NO_SHOW" ? "missed"
                : shift.status === "CANCELLED" ? "cancelled"
                    : shift.status === "IN_PROGRESS" ? "inProgress" : "upcoming";
        groups[group].push(shift);
        if (shift.status !== "COMPLETED" || !shift.actualStart || !shift.actualEnd) continue;
        if (Date.parse(shift.actualStart) > Date.parse(shift.scheduledStart)) late.push(shift);
        if (Date.parse(shift.actualEnd) < Date.parse(shift.scheduledEnd)) early.push(shift);
        if (shift.attendanceException?.status === "OPEN") { pending.push(shift); continue; }
        const worked = Math.max(0, (Date.parse(shift.actualEnd) - Date.parse(shift.actualStart)) / 1000);
        seconds += worked;
        if (shift.estimatedPay == null || shift.hourlyRate == null) { missingRate.push(shift); continue; }
        pennies += Math.round(shift.estimatedPay * 100);
        if (shift.provisionalRate) provisional.push(shift);
    }
    return { included, groups, late, early, pending, missingRate, provisional, seconds, pennies };
}
