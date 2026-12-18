import type { Column, Configuration, Grouping, Options, ReportRequest } from "./payroll.ts";

export const presets = ["Employee hours", "Weekly site breakdown", "Shift details"] as const;
export type Preset = typeof presets[number];

export function previousMonth(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric" })
        .formatToParts(now);
    const year = Number(parts.find(p => p.type === "year")?.value);
    const month = Number(parts.find(p => p.type === "month")?.value);
    const iso = (m: number, d: number) => new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10);
    return { fromDate: iso(month - 2, 1), toDate: iso(month - 1, 0) };
}

export function initialPayrollRequest(options: Options, params: URLSearchParams): ReportRequest {
    const configuration = preset(options, "Employee hours");
    const fromDate = params.get("fromDate"), toDate = params.get("toDate");
    if (!fromDate || !toDate) return { ...previousMonth(), configuration };
    const site = params.get("siteId"), employee = params.get("employeeId");
    if (site) configuration.siteIds = [site];
    if (employee) configuration.employeeIds = [employee];
    const pay = options.fields.find(field => field.field === "ESTIMATED_PAY");
    if (pay?.supportedGroupings.includes(configuration.grouping))
        configuration.columns.push({ field: pay.field, header: pay.defaultHeader });
    return { fromDate, toDate, configuration };
}

export function columnsFor(options: Options, ids: string[]): Column[] {
    return ids.map(field => ({ field, header: options.fields.find(f => f.field === field)!.defaultHeader }));
}

export function preset(options: Options, name: Preset): Configuration {
    const shift = name === "Shift details";
    const weekly = name === "Weekly site breakdown";
    const ids = shift
        ? ["EMPLOYEE_FULL_NAME", "SITE_NAME", "SHIFT_DATE", "SHIFT_TYPE", "ACTUAL_START", "ACTUAL_END", "TOTAL_WORKED_HOURS"]
        : weekly ? ["EMPLOYEE_FULL_NAME", "SITE_NAME", "PERIOD_START", "SCHEDULED_HOURS", "TOTAL_WORKED_HOURS"]
            : ["EMPLOYEE_FULL_NAME", "SCHEDULED_HOURS", "RECURRING_WORKED_HOURS", "ONE_OFF_WORKED_HOURS", "TOTAL_WORKED_HOURS"];
    return { employeeIds: [], siteIds: [], shiftType: "BOTH", grouping: shift ? "SHIFT" : weekly ? "EMPLOYEE_SITE" : "EMPLOYEE",
        period: weekly ? "WEEKLY" : "RANGE", format: "XLSX", columns: columnsFor(options, ids) };
}

export function incompatible(options: Options, columns: Column[], grouping: Grouping) {
    return columns.filter(c => !options.fields.find(f => f.field === c.field)?.supportedGroupings.includes(grouping));
}

export function reorder(columns: Column[], from: number, to: number) {
    if (from < 0 || to < 0 || from >= columns.length || to >= columns.length) return columns;
    const copy = [...columns];
    copy.splice(to, 0, ...copy.splice(from, 1));
    return copy;
}

export function columnError(columns: Column[]) {
    if (!columns.length) return "Select at least one column.";
    const headers = columns.map(c => c.header.trim().toLowerCase());
    if (headers.some(h => !h || h.length > 100 || /^[\s\p{C}]*[=+@-]|\p{Cc}/u.test(h.normalize("NFKC"))))
        return "Enter a header for each column. Avoid formula prefixes and control characters.";
    if (new Set(headers).size !== headers.length) return "Give each column a different header.";
    return "";
}

export function requestError({ fromDate, toDate, configuration: c }: ReportRequest, options: Options) {
    if (!fromDate || !toDate || fromDate > toDate || fromDate < "1900-01-01" || toDate > "9999-12-31" ||
        Date.parse(toDate) - Date.parse(fromDate) >= 366 * 86400000)
        return "Choose a date range of 1 to 366 days.";
    if (c.employeeIds.some(id => !options.employees.some(e => e.id === id)) ||
        c.siteIds.some(id => !options.sites.some(s => s.id === id)))
        return "This template includes unavailable filters. Review and remove them before continuing.";
    if (incompatible(options, c.columns, c.grouping).length) return "Review columns that are unavailable for this grouping.";
    return columnError(c.columns);
}
