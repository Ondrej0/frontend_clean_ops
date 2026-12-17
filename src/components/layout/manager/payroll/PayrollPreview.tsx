import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { downloadPayroll, type Preview, type ReportRequest } from "@/lib/payroll";

export function PayrollPreview({ report, request }: { report: Preview; request: ReportRequest }) {
    const [ack, setAck] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function download() {
        setBusy(true); setError("");
        try {
            const blob = await downloadPayroll(request, report.fingerprint, ack);
            const link = document.createElement("a");
            const url = URL.createObjectURL(blob);
            link.href = url;
            link.download = `cleanops-payroll-${request.fromDate}-${request.toDate}.${request.configuration.format.toLowerCase()}`;
            document.body.appendChild(link);
            link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to download report.");
        } finally { setBusy(false); }
    }
    if (!report.totalRows) return <p role="status" className="px-6 pb-7 text-sm text-slate-600">No shifts match these dates and filters.</p>;
    return <>
        <p className="px-6 pb-4 text-sm text-slate-600" role="status">
            {report.totalRows > report.rows.length ? `First ${report.rows.length} of ` : ""}
            {report.totalRows} {report.totalRows === 1 ? "row" : "rows"} · {report.summary.completedShifts} of {report.summary.matchedShifts} shifts confirmed
        </p>
        {!!report.warnings.length && <div className="mx-5 mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <h3 className="flex items-center gap-2 font-semibold"><TriangleAlert size={17} />Review before downloading</h3>
            {report.warnings.map(w => <p className="mt-1" key={w}>{w}</p>)}
            {report.issueCount > 0 && <details className="mt-3">
                <summary className="cursor-pointer font-medium">Affected shifts ({report.issueCount})</summary>
                <ul className="mt-2 max-h-48 divide-y divide-amber-200 overflow-y-auto">
                    {report.issues.map(i => <li key={i.shiftId} className="py-1.5">
                        <Link className="font-medium underline" to={`/manager/employees/${i.employeeId}`}>{i.employee}</Link>
                        {" · "}{i.date} · {i.site} — {i.reason}
                    </li>)}
                </ul>
                {report.issueCount > report.issues.length && <p>Showing the first {report.issues.length}. Narrow the filters to review more.</p>}
            </details>}
            <label className="mt-3 flex items-center gap-2 font-medium"><input type="checkbox" checked={ack} className="size-4 accent-blue-600"
                onChange={e => setAck(e.target.checked)} />I’ve reviewed the warnings and want to download this report.</label>
        </div>}
        <div className="border-y border-slate-200 [&>div]:max-h-[26rem]">
            <Table className="whitespace-nowrap">
                <caption className="sr-only">Payroll spreadsheet preview in export order</caption>
                <TableHeader className="sticky top-0 bg-slate-50">
                    <TableRow>{report.columns.map(c => <TableHead key={c.field} scope="col"
                        className={`px-5 font-semibold text-slate-700 ${["INTEGER", "DECIMAL"].includes(c.type) ? "text-right" : ""}`}>{c.header}</TableHead>)}</TableRow>
                </TableHeader>
                <TableBody>{report.rows.map((row, index) => <TableRow key={index}>
                    {row.map((value, i) => <TableCell key={report.columns[i].field}
                        className={`px-5 py-3 tabular-nums text-slate-800 ${typeof value === "number" ? "text-right" : ""}`}>
                        {value == null ? <span className="sr-only">Unavailable</span>
                            : typeof value === "number" && report.columns[i].type === "DECIMAL" ? value.toFixed(2)
                            : report.columns[i].type === "DATETIME" ? String(value).replace("T", " ") : value}
                    </TableCell>)}
                </TableRow>)}</TableBody>
            </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <p className="text-sm text-slate-600">{report.totalRows === 1 ? "1 row ready to export." : `Download includes all ${report.totalRows} rows.`}</p>
            <Button size="lg" className="h-10 bg-blue-600 px-4 text-white hover:bg-blue-700"
                disabled={busy || (!!report.warnings.length && !ack)} onClick={download}>
                <Download />{busy ? "Preparing file…" : request.configuration.format === "CSV" ? "Download CSV" : "Download Excel"}
            </Button>
        </div>
        {error && <p className="px-6 pb-4 text-sm text-red-700" role="alert">{error}</p>}
    </>;
}
