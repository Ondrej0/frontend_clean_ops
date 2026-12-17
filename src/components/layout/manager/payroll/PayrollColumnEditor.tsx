import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Settings2, X } from "lucide-react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { columnError, incompatible, reorder } from "@/lib/payrollConfiguration";
import type { Column, Configuration, Options } from "@/lib/payroll";

interface RowProps {
    column: Column;
    label: string;
    index: number;
    length: number;
    move: (from: number, to: number) => void;
    rename: (header: string) => void;
    remove: () => void;
}

function ColumnRow({ column, label, index, length, move, rename, remove }: RowProps) {
    const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: column.field });
    return <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
        className={`flex items-center gap-0.5 rounded-xl border bg-white p-1.5 ${isDragging ? "relative z-10 shadow-lg" : "border-slate-200"}`}>
        <button type="button" {...attributes} {...listeners} aria-label={`Reorder ${label}`}
            className="cursor-grab touch-none rounded p-1 text-slate-500 focus-visible:ring-2"><GripVertical size={17} /></button>
        <label className="min-w-0 flex-1 text-xs text-slate-600">{label}
            <Input value={column.header} maxLength={100} onChange={e => rename(e.target.value)}
                className="mt-1 h-8 text-slate-950" aria-label={`Header for ${label}`} />
        </label>
        <Button size="icon" variant="ghost" disabled={!index} onClick={() => move(index, index - 1)}
            aria-label={`Move ${label} up`}><ArrowUp /></Button>
        <Button size="icon" variant="ghost" disabled={index === length - 1} onClick={() => move(index, index + 1)}
            aria-label={`Move ${label} down`}><ArrowDown /></Button>
        <Button size="icon" variant="ghost" aria-label={`Remove ${label}`} onClick={remove}><X /></Button>
    </li>;
}

export function PayrollColumnEditor({ options, config, apply }: {
    options: Options; config: Configuration; apply: (columns: Column[]) => void;
}) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(config.columns);
    const [search, setSearch] = useState("");
    const [announcement, setAnnouncement] = useState("");
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
    const fields = draft.map(c => c.field);
    const error = incompatible(options, draft, config.grouping).length
        ? "Remove unavailable columns to continue." : columnError(draft);
    function move(from: number, to: number) {
        setDraft(reorder(draft, from, to));
        setAnnouncement(`${draft[from].header} moved to position ${to + 1} of ${draft.length}`);
    }
    function remove(field: string) { setDraft(draft.filter(c => c.field !== field)); }
    return <Dialog open={open} onOpenChange={next => {
        if (next) { setDraft(config.columns); setSearch(""); setAnnouncement(""); }
        setOpen(next);
    }}>
        <DialogTrigger render={<Button variant="outline" size="lg" />}><Settings2 />Customise columns</DialogTrigger>
        <DialogContent className="max-h-[90dvh] w-[56rem] grid-cols-[minmax(0,1fr)] overflow-y-auto bg-white p-5 sm:max-w-[calc(100%-2rem)]">
            <DialogTitle>Customise columns</DialogTitle>
            <DialogDescription>Select fields, edit the headers and drag or use the arrows to change their order.</DialogDescription>
            <div className="grid min-h-0 gap-5 sm:grid-cols-[2fr_3fr]">
                <section className="min-w-0">
                    <h3 className="mb-2 font-semibold">Available fields</h3>
                    <Input type="search" placeholder="Search fields" aria-label="Search available fields"
                        value={search} onChange={e => setSearch(e.target.value)} />
                    <div className="mt-2 max-h-48 overflow-y-auto sm:max-h-[44dvh]">
                        {options.fields.filter(f => f.defaultHeader.toLowerCase().includes(search.toLowerCase())).map(f => {
                            const disabled = !f.supportedGroupings.includes(config.grouping);
                            return <label key={f.field} className="flex items-start gap-2 rounded-lg p-2 hover:bg-slate-50 has-disabled:text-slate-500">
                                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-blue-600" disabled={disabled}
                                    checked={fields.includes(f.field)} onChange={e => e.target.checked
                                        ? setDraft([...draft, { field: f.field, header: f.defaultHeader }]) : remove(f.field)} />
                                <span>{f.defaultHeader}{disabled && <small className="block">Unavailable for this grouping</small>}</span>
                            </label>;
                        })}
                    </div>
                </section>
                <section className="min-w-0">
                    <h3 className="mb-2 font-semibold">Selected columns ({draft.length})</h3>
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
                        if (over && over.id !== active.id) move(fields.indexOf(String(active.id)), fields.indexOf(String(over.id)));
                    }}>
                        <SortableContext items={fields} strategy={verticalListSortingStrategy}>
                            <ol className="space-y-2 overflow-y-auto p-1 sm:max-h-[51dvh]">
                                {draft.map((column, index) => <ColumnRow key={column.field} column={column}
                                    label={options.fields.find(f => f.field === column.field)?.defaultHeader ?? "Unavailable"}
                                    index={index} length={draft.length} move={move} remove={() => remove(column.field)}
                                    rename={header => setDraft(draft.map(c => c === column ? { ...c, header } : c))} />)}
                            </ol>
                        </SortableContext>
                    </DndContext>
                    <span className="sr-only" role="status">{announcement}</span>
                </section>
            </div>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <DialogFooter>
                <Button variant="ghost" onClick={() => setDraft(draft.map(c => ({
                    ...c, header: options.fields.find(f => f.field === c.field)?.defaultHeader ?? c.header,
                })))}>Reset headers</Button>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button className="bg-blue-600 text-white hover:bg-blue-700" disabled={!!error}
                    onClick={() => { apply(draft.map(c => ({ ...c, header: c.header.trim() }))); setOpen(false); }}>
                    Apply columns
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>;
}
