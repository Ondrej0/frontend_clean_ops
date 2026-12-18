import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileSpreadsheet, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PayrollReportSettings } from "@/components/layout/manager/payroll/PayrollReportSettings";
import { PayrollTemplateMenu } from "@/components/layout/manager/payroll/PayrollTemplateMenu";
import { PayrollPreview } from "@/components/layout/manager/payroll/PayrollPreview";
import { getPayrollOptions, getTemplates, previewPayroll, type Entry, type Options, type Preview, type ReportRequest } from "@/lib/payroll";
import { initialPayrollRequest, preset, requestError } from "@/lib/payrollConfiguration";

function ReportBuilder({ options, entries }: { options: Options; entries: Entry[] }) {
    const [params] = useSearchParams();
    const [request, setRequest] = useState<ReportRequest>(() => initialPayrollRequest(options, params));
    const [preview, setPreview] = useState<Preview>();
    const [error, setError] = useState("");
    const invalid = requestError(request, options);
    function change(next: ReportRequest) {
        setPreview(undefined);
        setError("");
        setRequest(next);
    }
    useEffect(() => {
        if (invalid) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            previewPayroll(request, controller.signal).then(data => {
                if (!controller.signal.aborted) setPreview(data);
            }).catch(e => {
                if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Unable to load preview.");
            });
        }, 350);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [request, invalid]);
    return <>
        <PayrollTemplateMenu initialEntries={entries} configuration={request.configuration} invalid={!!invalid}
            onLoad={template => change({ ...request, configuration: typeof template === "string" ? preset(options, template) : template.configuration })} />
        <PayrollReportSettings request={request} options={options} change={change} />
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-5 pb-3">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900"><FileSpreadsheet size={19} className="text-blue-600" />Preview</h2>
                <Button variant="ghost" disabled={!!invalid || (!preview && !error)} onClick={() => change({ ...request })}>
                    <RefreshCw size={15} />Refresh preview
                </Button>
            </div>
            {invalid || error ? <p className="px-6 pb-6 text-sm text-red-700" role="alert">{invalid || error}</p>
                : preview ? <PayrollPreview report={preview} request={request} />
                : <p role="status" className="animate-pulse px-6 pb-6 text-sm text-slate-600">Preparing preview…</p>}
        </section>
        <details className="text-sm leading-6 text-slate-600">
            <summary className="cursor-pointer font-medium text-slate-800">How are hours counted?</summary>
            <p className="mt-2">Each recorded shift belongs to its scheduled start date in London, including overnight work.
                Check that all expected shifts exist for this period. Only saved shifts contribute to scheduled hours.
                These include recurring and one-off shifts unless filtered. Cancelled and removed shifts are excluded.
                Changes to a recurring occurrence keep it in the recurring total.</p>
            <p className="mt-2">Worked hours include confirmed, completed attendance only. Differences subtract scheduled hours
                from worked hours. Unresolved shifts can leave totals partial. Estimates use the site rate recorded on each shift,
                rounded per shift. Missing rates stay blank. Employee IDs are CleanOps IDs.</p>
        </details>
    </>;
}

export function Payroll() {
    const [data, setData] = useState<{ options: Options; entries: Entry[] }>();
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        Promise.all([getPayrollOptions(controller.signal), getTemplates(controller.signal)])
            .then(([options, entries]) => { if (!controller.signal.aborted) setData({ options, entries }); })
            .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Unable to load payroll."); });
        return () => controller.abort();
    }, [attempt]);
    return <main className="min-h-full min-w-0 p-4 sm:p-8 lg:p-10">
        <div className="mx-auto max-w-6xl space-y-5">
            <header>
                <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">Operations</p>
                <h1 className="text-3xl font-bold tracking-tight text-slate-950">Payroll exports</h1>
                <p className="mt-2 text-slate-600">Review working hours and download a spreadsheet for your payroll system.</p>
            </header>
            {data ? <ReportBuilder {...data} /> : error ?
                <div role="alert" className="text-red-700">{error} <Button variant="outline"
                    onClick={() => { setError(""); setAttempt(a => a + 1); }}>Try again</Button></div>
                : <p role="status">Loading report settings…</p>}
        </div>
    </main>;
}
