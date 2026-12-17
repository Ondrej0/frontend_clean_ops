import { useState } from "react";
import { Copy, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { deleteTemplate, getTemplates, loadTemplate, saveTemplate, type Configuration, type Entry, type Template } from "@/lib/payroll";
import { presets, type Preset } from "@/lib/payrollConfiguration";

interface Props {
    configuration: Configuration;
    invalid: boolean;
    initialEntries: Entry[];
    onLoad: (template: Template | Preset) => void;
}

export function PayrollTemplateMenu({ configuration, invalid, initialEntries, onLoad }: Props) {
    const [entries, setEntries] = useState(initialEntries);
    const [current, setCurrent] = useState<Entry>();
    const [selected, setSelected] = useState<string>(presets[0]);
    const [mode, setMode] = useState<"copy" | "save" | "delete" | null>(null);
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    async function perform(task: () => Promise<void>) {
        setBusy(true); setError(""); setNotice("");
        try { await task(); }
        catch (e) { setError(e instanceof Error ? e.message : "Unable to manage templates."); }
        finally { setBusy(false); }
    }
    function choose(id: string) {
        void perform(async () => {
            const builtin = presets.find(p => p === id);
            if (builtin) { setCurrent(undefined); onLoad(builtin); }
            else {
                const t = await loadTemplate(id);
                setCurrent(t); onLoad(t);
            }
            setSelected(id);
        });
    }
    function open(action: typeof mode) {
        setError(""); setNotice(""); setName(action === "save" && current ? current.name : ""); setMode(action);
    }
    function commit() {
        void perform(async () => {
            if (mode === "delete" && current) {
                await deleteTemplate(current.id);
                setEntries(entries.filter(t => t.id !== current.id));
                setCurrent(undefined); setSelected("");
                setNotice("Template deleted. Your current settings are still available.");
            } else {
                const t = await saveTemplate(name.trim(), configuration, mode === "save" ? current : undefined);
                setCurrent(t); setSelected(t.id);
                setEntries([...entries.filter(e => e.id !== t.id), t].sort((a, b) => a.name.localeCompare(b.name)));
                setNotice("Template saved.");
            }
            setMode(null);
        });
    }
    return <div>
        <div className="flex flex-wrap items-center gap-2">
            <label className="min-w-0"><span className="sr-only">Report template</span>
                <select aria-label="Report template" className="h-9 max-w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-medium text-slate-800"
                    value={selected} disabled={busy} onChange={e => choose(e.target.value)}>
                    {!selected && <option value="" disabled>Current settings</option>}
                    <optgroup label="Built-in reports">{presets.map(p => <option key={p}>{p}</option>)}</optgroup>
                    {!!entries.length && <optgroup label="Shared templates">{entries.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
                </select>
            </label>
            <Button size="lg" variant="outline" disabled={busy || invalid} onClick={() => open(current ? "save" : "copy")}>
                <Save />{current ? "Update template" : "Save as template"}
            </Button>
            {current && <>
                <Button size="icon-lg" title="Save a copy" aria-label="Save a copy" variant="outline" disabled={busy || invalid} onClick={() => open("copy")}><Copy /></Button>
                <Button size="icon-lg" title="Delete template" aria-label="Delete template" variant="outline" disabled={busy} onClick={() => open("delete")}><Trash2 /></Button>
            </>}
            <Button variant="ghost" disabled={busy || !selected} onClick={() => choose(selected)}>Reset</Button>
        </div>
        {notice && <p className="mt-2 text-sm text-green-800" role="status">{notice}</p>}
        {error && !mode && <p className="text-sm text-red-700" role="alert">{error}
            <Button variant="link" onClick={() => perform(async () => setEntries(await getTemplates()))}>Refresh list</Button></p>}
        <Dialog open={!!mode} onOpenChange={next => { if (!next && !busy) open(null); }}>
            <DialogContent className="bg-white">
                <DialogTitle>{mode === "delete" ? "Delete template?" : mode === "save" ? "Update shared template" : "Save a new template"}</DialogTitle>
                <DialogDescription>{mode === "delete" ? `“${current?.name}” will be removed for all managers in your company.` :
                    "Managers in your company can use this template. Filters and columns are saved. The dates stay separate."}</DialogDescription>
                {mode !== "delete" && <label className="font-medium">Template name<Input className="mt-2" value={name}
                    maxLength={100} onChange={e => setName(e.target.value)} /></label>}
                {error && <p className="text-red-700" role="alert">{error}</p>}
                <DialogFooter>
                    <Button disabled={busy} variant="outline" onClick={() => open(null)}>Cancel</Button>
                    <Button disabled={busy || (mode !== "delete" && !name.trim())}
                        className={mode === "delete" ? "bg-red-600 text-white hover:bg-red-700" : "bg-blue-600 text-white hover:bg-blue-700"}
                        onClick={commit}>{mode === "delete" ? "Delete template" : "Save template"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>;
}
