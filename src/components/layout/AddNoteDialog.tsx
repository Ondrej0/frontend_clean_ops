import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addSiteEntry, type SiteEntryKind, type EmployeeFlag } from "@/lib/employeeFlags";
import { formatShiftDateTime, type Shift } from "@/lib/shifts";

type Props = {
    kind: SiteEntryKind;
    siteName: string;
    onSaved: (note: EmployeeFlag) => void;
    onClose: () => void;
} & ({ shift: Shift; siteId?: never } | { siteId: string; shift?: never });

export function AddNoteDialog({ kind, siteName, siteId, shift, onSaved, onClose }: Props) {
    const issue = kind === "issue";
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    async function save(event: FormEvent) {
        event.preventDefault();
        if (saving || !message.trim()) return;
        setSaving(true);
        setError("");
        try {
            const note = await addSiteEntry(shift ? { shiftId: shift.id } : { siteId }, message, kind);
            onSaved(note);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : `We couldn't save your ${kind}. Please try again.`);
            setSaving(false);
        }
    }

    return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
        <DialogContent showCloseButton={!saving} className="max-h-[90dvh] overflow-y-auto bg-white p-6 sm:max-w-lg">
            <DialogHeader>
                <DialogTitle className="pr-6 text-xl font-semibold text-slate-950">{issue ? "Report issue" : "Add note"}</DialogTitle>
                <p className={issue ? "break-words font-medium text-red-700" : "break-words font-medium text-blue-700"}>{siteName}
                    {shift && <> · {formatShiftDateTime(shift.scheduledStart)} (London)</>}
                </p>
                <DialogDescription>Cleaners assigned to this site can see your {kind}. It will also appear in managers’ flags.</DialogDescription>
            </DialogHeader>
            <form onSubmit={save} className="space-y-4">
                <div>
                    <label className="font-medium text-slate-800" htmlFor="site-note">{issue ? "Issue" : "Note"}</label>
                    <textarea id="site-note" required maxLength={2000} rows={5} value={message} disabled={saving}
                        onChange={(event) => setMessage(event.target.value)}
                        placeholder={issue ? "e.g. The kitchen sink is leaking onto the floor." : "e.g. We need more floor cleaner in the supply cupboard."}
                        className="mt-2 w-full resize-y rounded-xl border border-slate-300 p-3 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100" />
                    <p className="text-right text-xs text-slate-500">{message.length} / 2,000</p>
                </div>
                {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
                <DialogFooter className="-mx-6 -mb-6 px-6">
                    <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
                    <Button type="submit" className={issue ? "bg-red-600 text-white hover:bg-red-700" : "bg-blue-600 text-white hover:bg-blue-700"} disabled={saving || !message.trim()}>
                        {saving ? "Saving…" : issue ? "Report issue" : "Save note"}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    </Dialog>;
}
