import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Choice, Configuration, Grouping, Options, ReportRequest } from "@/lib/payroll";
import { columnsFor, incompatible } from "@/lib/payrollConfiguration";
import { PayrollColumnEditor } from "./PayrollColumnEditor";

const control = "mt-1.5 h-10 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 focus-visible:outline-blue-600";
function Filter({ title, choices, selected, apply }: {
    title: string; choices: Choice[]; selected: string[]; apply: (ids: string[]) => void;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [draft, setDraft] = useState(selected);
    const missing = draft.filter(id => !choices.some(c => c.id === id));
    const visible = choices.filter(c => (c.name + " " + c.id).toLowerCase().includes(search.toLowerCase()));
    const summary = !selected.length ? "All " + title.toLowerCase() : selected.length === 1
        ? choices.find(c => c.id === selected[0])?.name ?? "Unavailable" : selected.length + " selected";
    return <div className="min-w-0">
        {title}
        <Dialog open={open} onOpenChange={next => { setOpen(next); setSearch(""); setDraft(selected); }}>
            <DialogTrigger className={control + " flex items-center justify-between gap-2"} aria-label={title + ", " + summary}>
                <span className="truncate">{summary}</span><ChevronDown size={16} />
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white sm:max-w-md">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>Leave all unchecked to include all {title.toLowerCase()}. Select up to 500 individually.</DialogDescription>
                <Input type="search" placeholder={"Search " + title.toLowerCase()} aria-label={"Search " + title}
                    value={search} onChange={e => setSearch(e.target.value)} />
                <div className="max-h-[42dvh] overflow-y-auto">
                    {[...missing.map(id => ({ id, name: "Unavailable" })), ...visible].map(c =>
                        <label key={c.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-slate-50">
                            <input type="checkbox" checked={draft.includes(c.id)} className="size-4 shrink-0 accent-blue-600"
                                onChange={e => setDraft(e.target.checked ? [...draft, c.id] : draft.filter(id => id !== c.id))} />
                            <span className="break-all">{c.name}<small className="block text-slate-500">ID {c.id.slice(0, 8)}</small></span>
                        </label>)}
                    {!visible.length && !missing.length && <p className="p-2 text-slate-600">No matches</p>}
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setDraft([])}>Clear selection</Button>
                    <Button disabled={!!missing.length || draft.length > 500} className="bg-blue-600 text-white hover:bg-blue-700"
                        onClick={() => { apply(draft); setOpen(false); }}>{draft.length ? "Apply (" + draft.length + ")" : "Include all"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>;
}

export function PayrollReportSettings({ request, options, change }: {
    request: ReportRequest; options: Options; change: (request: ReportRequest) => void;
}) {
    const c = request.configuration;
    const [nextGroup, setNextGroup] = useState<Grouping | null>(null);
    const removed = incompatible(options, c.columns, nextGroup ?? c.grouping);
    function patch(values: Partial<Configuration>) { change({ ...request, configuration: { ...c, ...values } }); }
    function group(grouping: Grouping) {
        const excluded = new Set(incompatible(options, c.columns, grouping));
        const retained = c.columns.filter(column => !excluded.has(column));
        const keys = grouping === "SITE" ? ["SITE_NAME"] : grouping === "EMPLOYEE_SITE" ? ["EMPLOYEE_FULL_NAME","SITE_NAME"]
            : grouping === "SHIFT" ? ["EMPLOYEE_FULL_NAME","SITE_NAME","SHIFT_DATE"] : ["EMPLOYEE_FULL_NAME"];
        const add = keys.filter(key => !retained.some(col => col.field === key));
        patch({ grouping, period: grouping === "SHIFT" ? "RANGE" : c.period, columns: [...columnsFor(options, add), ...retained] });
        setNextGroup(null);
    }
    function periodChanged(period: Configuration["period"]) {
        const add = period !== "RANGE" && !c.columns.some(col => col.field.startsWith("PERIOD_"));
        patch({ period, columns: add ? [...columnsFor(options, ["PERIOD_START"]), ...c.columns] : c.columns });
    }
    return <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 font-semibold text-slate-900"><SlidersHorizontal size={18} className="text-blue-600" />Report settings</h2>
            <div className="grid gap-4 text-sm font-medium text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                <label>From<input type="date" className={control} value={request.fromDate} min="1900-01-01" max={request.toDate}
                    onChange={e => change({ ...request, fromDate: e.target.value })} /></label>
                <label>To<input type="date" className={control} value={request.toDate} min={request.fromDate} max="9999-12-31"
                    onChange={e => change({ ...request, toDate: e.target.value })} /></label>
                <Filter title="Employees" choices={options.employees} selected={c.employeeIds} apply={employeeIds => patch({ employeeIds })} />
                <Filter title="Sites" choices={options.sites} selected={c.siteIds} apply={siteIds => patch({ siteIds })} />
                <label>Shift type<select className={control} value={c.shiftType} onChange={e => patch({ shiftType: e.target.value as Configuration["shiftType"] })}>
                    <option value="BOTH">All shifts</option><option value="RECURRING">Recurring</option><option value="ONE_OFF">One-off</option>
                </select></label>
                <label>One row per<select className={control} value={c.grouping} onChange={e => {
                    const grouping = e.target.value as Grouping;
                    if (incompatible(options, c.columns, grouping).length) setNextGroup(grouping);
                    else group(grouping);
                }}>
                    <option value="EMPLOYEE">Employee</option><option value="SITE">Site</option>
                    <option value="EMPLOYEE_SITE">Employee and site</option><option value="SHIFT">Shift</option>
                </select></label>
                <label>Breakdown<select className={control + " disabled:bg-slate-50 disabled:text-slate-500"} value={c.period}
                    disabled={c.grouping === "SHIFT"} onChange={e => periodChanged(e.target.value as Configuration["period"])}>
                    <option value="RANGE">Entire date range</option><option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly (Mon–Sun)</option><option value="MONTHLY">Monthly</option>
                </select></label>
                <label>File format<select className={control} value={c.format} onChange={e => patch({ format: e.target.value as Configuration["format"] })}>
                    <option value="XLSX">Excel (.xlsx)</option><option value="CSV">CSV (.csv)</option>
                </select></label>
            </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:px-6">
            <p className="max-w-full break-words text-sm text-slate-600"><strong className="text-slate-900">{c.columns.length} columns</strong>
                <span className="ml-3">{c.columns.slice(0, 3).map(col => col.header).join(" · ")}{c.columns.length > 3 && " …"}</span></p>
            <PayrollColumnEditor options={options} config={c} apply={columns => patch({ columns })} />
        </div>
        <Dialog open={!!nextGroup} onOpenChange={open => { if (!open) setNextGroup(null); }}>
            <DialogContent className="bg-white">
                <DialogTitle>Change row grouping?</DialogTitle>
                <DialogDescription>These columns cannot be used with the new grouping and will be removed.</DialogDescription>
                <ul className="list-inside list-disc">{removed.map(col => <li key={col.field}>{col.header}</li>)}</ul>
                <DialogFooter><Button variant="outline" onClick={() => setNextGroup(null)}>Cancel</Button>
                    <Button onClick={() => nextGroup && group(nextGroup)}>Change grouping</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    </section>;
}
