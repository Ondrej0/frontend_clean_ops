import { useEffect, useState, type SubmitEvent } from "react";
import { Building2, KeyRound, Pencil } from "lucide-react";
import { businessDetails, businessFields, changePassword, type Business } from "@/lib/profile";

export const inputClass = "mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:bg-slate-50 disabled:opacity-60";
export const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60";
const card = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";
const title = "flex items-center gap-3 text-lg font-semibold text-slate-900";
const grid = "mt-6 grid gap-5 border-t border-slate-100 pt-6 sm:grid-cols-2";

function Actions({ saving, cancel, label }: { saving: boolean; cancel: () => void; label: string }) {
    return <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className={buttonClass} disabled={saving} onClick={cancel}>Cancel</button>
        <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? "Saving…" : label}
        </button>
    </div>;
}

export function PasswordSection() {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;
        const data = new FormData(event.currentTarget);
        setSaving(true);
        setError("");
        try {
            await changePassword(String(data.get("current")), String(data.get("next")), String(data.get("confirm")));
            setEditing(false);
            setSaved(true);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Please try again.");
        } finally {
            setSaving(false);
        }
    }

    return <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className={title}><KeyRound className="size-5 text-blue-600" />Password</h2>
            {!editing && <button className={buttonClass} onClick={() => { setEditing(true); setSaved(false); setError(""); }}>Change password</button>}
        </div>
        {editing && <form onSubmit={submit}>
            <fieldset className={grid} disabled={saving}>
                <label className="text-sm font-medium sm:col-span-2">Current password
                    <input className={inputClass} required name="current" type="password" autoComplete="current-password" />
                </label>
                <label className="text-sm font-medium">New password
                    <input className={inputClass} required name="next" type="password" autoComplete="new-password" />
                    <span className="mt-2 block font-normal text-slate-500">Use at least 12 characters.</span>
                </label>
                <label className="text-sm font-medium">Confirm new password
                    <input className={inputClass} required name="confirm" type="password" autoComplete="new-password" />
                </label>
            </fieldset>
            {error && <p className="mt-4 text-red-700" role="alert">{error}</p>}
            <Actions saving={saving} cancel={() => setEditing(false)} label="Change password" />
        </form>}
        {saved && <p className="mt-4 text-emerald-700" role="status">Your password has been changed.</p>}
    </section>;
}

export function BusinessSection() {
    const [business, setBusiness] = useState<Business>();
    const [draft, setDraft] = useState<Business>();
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let active = true;
        businessDetails().then(result => {
            if (active) setBusiness(result);
        }).catch(() => {
            if (active) setError("We couldn't load your business details.");
        });
        return () => { active = false; };
    }, [attempt]);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!draft || saving) return;
        const missing = businessFields.find(field => !("optional" in field) && !draft[field.name].trim());
        if (missing) return setError(missing.label + " is required.");
        setSaving(true);
        setError("");
        try {
            setBusiness(await businessDetails(draft));
            setDraft(undefined);
            setSaved(true);
        } catch {
            setError("We couldn't save your business details. Check the fields and try again.");
        } finally {
            setSaving(false);
        }
    }

    return <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className={title}><Building2 className="size-5 text-blue-600" />Business details</h2>
            {business && !draft && <button className={buttonClass} onClick={() => { setDraft(business); setSaved(false); }}>
                <Pencil className="size-4" />Edit business details
            </button>}
        </div>
        {!business && !error && <p role="status" className="mt-4">Loading business details…</p>}
        {draft ? <form onSubmit={submit}>
            <p className="mt-3 text-sm text-slate-500">Changes apply to the whole business.</p>
            <fieldset className={grid} disabled={saving}>
                {businessFields.map(field => <label className="text-sm font-medium text-slate-700" key={field.name}>
                    {field.label}{"optional" in field && " (optional)"}
                    <input className={inputClass} name={field.name} required={!("optional" in field)}
                        type={"type" in field ? field.type : "text"} maxLength={field.maxLength}
                        value={draft[field.name]} onChange={event => setDraft({ ...draft, [field.name]: event.target.value })} />
                </label>)}
            </fieldset>
            <Actions saving={saving} cancel={() => { setDraft(undefined); setError(""); }} label="Save changes" />
        </form> : business && <dl className={grid}>
            {businessFields.map(field => <div key={field.name}>
                <dt className="text-sm text-slate-500">{field.label}</dt>
                <dd className="mt-1.5 break-words font-medium text-slate-800">{business[field.name] || "Not provided"}</dd>
            </div>)}
        </dl>}
        {error && <p className="mt-4 text-red-700" role="alert">{error} {!business &&
            <button className={buttonClass} onClick={() => { setError(""); setAttempt(attempt + 1); }}>Try again</button>}</p>}
        {saved && <p className="mt-4 text-emerald-700" role="status">Business details updated.</p>}
    </section>;
}
