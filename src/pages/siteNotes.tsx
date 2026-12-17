import { useEffect, useState } from "react";
import { CheckCircle2, NotebookText, TriangleAlert, Plus, RefreshCw } from "lucide-react";
import { useParams } from "react-router-dom";
import { AddNoteDialog } from "@/components/layout/AddNoteDialog";
import { FlagCard } from "@/components/layout/FlagCard";
import { PageBackLink } from "@/components/layout/PageBackLink";
import { Button } from "@/components/ui/button";
import { getSiteEntries, resolveEmployeeFlag, type SiteEntryKind, type EmployeeFlag } from "@/lib/employeeFlags";
import type { AppRole } from "@/lib/sessionRouting";
import { getSite } from "@/lib/sites";

export function SiteNotes({ role, kind }: { kind: SiteEntryKind; role: AppRole }) {
    const { siteId = "" } = useParams();
    return <NotesContent key={siteId + kind} kind={kind} siteId={siteId} manager={role === "MANAGER"} />;
}

function NotesContent({ siteId, manager, kind }: { kind: SiteEntryKind; siteId: string; manager: boolean }) {
    const issue = kind === "issue";
    const label = issue ? "Issue" : "Note";
    const [data, setData] = useState<{ name: string; notes: EmployeeFlag[] } | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [adding, setAdding] = useState(false);
    const [resolving, setResolving] = useState<string | null>(null);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const sitesPath = manager ? "/manager/sites" : "/cleaner/my-sites";

    useEffect(() => {
        const controller = new AbortController();
        Promise.all([getSite(siteId), getSiteEntries(siteId, kind, controller.signal)])
            .then(([site, notes]) => {
                if (!controller.signal.aborted) setData({ name: site.name || "Unnamed site", notes });
            })
            .catch(() => {
                if (!controller.signal.aborted) setError(`We couldn't load this site's ${kind}s. Please try again.`);
            });
        return () => controller.abort();
    }, [siteId, attempt, kind]);

    function refresh() {
        setNotice("");
        setError("");
        setData(null);
        setAttempt((n) => n + 1);
    }

    async function resolve(id: string) {
        if (!manager || resolving) return;
        setResolving(id);
        setNotice("");
        setError("");
        try {
            const updated = await resolveEmployeeFlag(id);
            setData((prev) => prev && { ...prev, notes: prev.notes.map((note) => note.id === id ? updated : note) });
            setNotice(`${label} resolved. The dashboard flag is resolved too.`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : `We couldn't resolve this ${kind}.`);
        } finally {
            setResolving(null);
        }
    }

    return <main className="min-h-full p-6 sm:p-10">
        <div className="mx-auto max-w-4xl">
            <PageBackLink to={sitesPath}>{manager ? "Back to sites" : "Back to my sites"}</PageBackLink>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                    <p className={`mb-2 text-sm font-semibold uppercase tracking-[0.18em] ${issue ? "text-red-700" : "text-blue-600"}`}>Site {kind}s</p>
                    <h1 className="break-words text-3xl font-bold tracking-tight text-slate-950">{data?.name || `${label}s`}</h1>
                </div>
                {data && <div className="flex gap-2">
                    <Button variant="outline" aria-label={`Refresh ${kind}s`} onClick={refresh} disabled={!!resolving}><RefreshCw /></Button>
                    <Button className={issue ? "bg-red-600 text-white hover:bg-red-700" : "bg-blue-600 text-white hover:bg-blue-700"} onClick={() => setAdding(true)} disabled={!!resolving}>
                        <Plus aria-hidden="true" />{issue ? "Report issue" : "Add note"}
                    </Button>
                </div>}
            </div>
            {notice && <p role="status" className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
            {error && <div role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">
                {error} {!data && <Button variant="outline" onClick={refresh}>Try again</Button>}
            </div>}
            {!data && !error && <p role="status" className="text-slate-500">Loading {kind}s…</p>}
            {data && (["OPEN", "RESOLVED"] as const).map((status) => {
                const active = status === "OPEN";
                const title = active ? "Active" : "Resolved";
                const Icon = active ? (issue ? TriangleAlert : NotebookText) : CheckCircle2;
                const notes = data.notes.filter((note) => note.status === status);
                return <section key={status} aria-label={title} className="mb-8 grid gap-3">
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                        <Icon className={active ? (issue ? "size-5 text-red-600" : "size-5 text-blue-600") : "size-5 text-emerald-600"} aria-hidden="true" />
                        {title} <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs text-slate-600">{notes.length}</span>
                    </h2>
                    {notes.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">No {title.toLowerCase()} {kind}s.</p>}
                    {notes.map((note) => <FlagCard key={note.id} flag={note} inSite resolving={resolving} onResolve={manager ? resolve : undefined} />)}
                </section>;
            })}
            {data && adding && <AddNoteDialog kind={kind} siteId={siteId} siteName={data.name} onClose={() => setAdding(false)}
                onSaved={(note) => {
                    setData({ ...data, notes: [note, ...data.notes] });
                    setError("");
                    setNotice(`${label} added and flagged for managers.`);
                    setAdding(false);
                }} />}
        </div>
    </main>;
}
