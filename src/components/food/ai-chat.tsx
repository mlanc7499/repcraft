"use client";
import * as React from "react";
import { Camera, Check, Loader2, Send, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askMeal, type AiItem, type AiMessage } from "@/lib/meal-ai";
import { MEALS, totals } from "@/lib/nutrition";
import type { MealSlot } from "@/lib/types";
import { blobToDataURL, cn, resizeImage } from "@/lib/utils";

interface Row extends AiItem { on: boolean }
interface Turn { role: "user" | "assistant"; content: string; photo?: string; items?: AiItem[] }

const num = (v: string) => { const x = Number(v.replace(",", ".")); return Number.isFinite(x) && x >= 0 ? x : 0; };

/**
 * "Describe what you ate" chat. The latest estimate becomes an editable list: untick what you
 * didn't eat, fix any number, then log it. Follow-ups ("it was a big bowl") refine the estimate.
 */
export function AiChat({ meal, onMeal, onLog }: { meal: MealSlot; onMeal: (m: MealSlot) => void; onLog: (items: AiItem[], meal: MealSlot) => Promise<void> }) {
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [text, setText] = React.useState("");
  const [photo, setPhoto] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [rows, setRows] = React.useState<Row[]>([]);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const abort = React.useRef<AbortController | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => () => abort.current?.abort(), []);
  React.useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [turns.length, busy]);

  const send = async () => {
    const content = text.trim() || (photo ? "Estimate what's in this photo." : "");
    if (!content || busy) return;
    const next: Turn[] = [...turns, { role: "user", content, photo: photo ?? undefined }];
    setTurns(next); setText(""); setBusy(true);
    const img = photo; setPhoto(null);
    abort.current = new AbortController();
    try {
      // The model sees the estimate it gave, so a follow-up can change it.
      const msgs: AiMessage[] = next.map((t) => ({ role: t.role, content: t.items?.length ? `${t.content}\nItems: ${JSON.stringify(t.items)}` : t.content }));
      const r = await askMeal(msgs, img, abort.current.signal);
      setTurns((cur) => [...cur, { role: "assistant", content: r.reply, items: r.items }]);
      if (r.items.length) setRows(r.items.map((i) => ({ ...i, on: true })));
    } catch (e) {
      if ((e as Error).name !== "AbortError") { toast.error((e as Error).message); setTurns(turns); setText(content); }
    } finally { setBusy(false); }
  };

  const chosen = rows.filter((r) => r.on);
  const t = totals(chosen);
  const reset = () => { setTurns([]); setRows([]); setText(""); setPhoto(null); };

  return (
    <div data-testid="ai-chat">
      {turns.length === 0 && (
        <p className="mb-3 text-[13px] text-muted">Tell me what you ate, the way you&apos;d say it: &quot;two eggs, toast with butter and a latte&quot;. You can add a photo. I&apos;ll estimate it, you fix anything that&apos;s off, then log it.</p>
      )}
      {turns.length > 0 && (
        <div className="mb-3 max-h-72 space-y-2 overflow-y-auto" aria-live="polite">
          {turns.map((m, i) => (
            <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-[14px]", m.role === "user" ? "bg-accent text-accent-foreground" : "bg-surface-2")} data-testid={m.role === "assistant" ? "ai-reply" : undefined}>
                {m.photo && <img src={m.photo} alt="" className="mb-1.5 max-h-32 rounded-lg" />}
                {m.content}
                {m.role === "assistant" && m.items && m.items.length > 0 && <div className="mt-1 text-[12px] text-muted">≈ {totals(m.items).kcal} kcal</div>}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Estimating…</div>}
          <div ref={endRef} />
        </div>
      )}

      {rows.length > 0 && (
        <div className="mb-3 rounded-xl border border-border" data-testid="ai-items">
          {rows.map((r, i) => (
            <div key={i} className={cn("border-b border-border px-3 py-2 last:border-b-0", !r.on && "opacity-50")} data-testid="ai-item">
              <div className="flex items-center gap-2">
                <button type="button" aria-label={r.on ? `Don't log ${r.name}` : `Log ${r.name}`} aria-pressed={r.on} onClick={() => setRows(rows.map((x, j) => j === i ? { ...x, on: !x.on } : x))}
                  className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md border", r.on ? "border-accent bg-accent text-accent-foreground" : "border-border")}>{r.on && <Check className="h-4 w-4" />}</button>
                <input aria-label="Food" className="min-w-0 flex-1 bg-transparent text-[14px] font-semibold outline-none" value={r.name} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              </div>
              <input aria-label={`Portion of ${r.name}`} className="mt-0.5 w-full bg-transparent pl-8 text-[12px] text-muted outline-none" value={r.portion} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, portion: e.target.value } : x))} />
              <div className="mt-1 grid grid-cols-4 gap-1.5 pl-8">
                {(["kcal", "protein", "carbs", "fat"] as const).map((k) => (
                  <label key={k} className="text-[11px] text-muted">
                    {k === "kcal" ? "kcal" : k[0].toUpperCase() + " g"}
                    <input aria-label={`${k} for ${r.name}`} data-testid={`ai-${k}`} inputMode="decimal" className="mt-0.5 h-8 w-full rounded-lg bg-surface-2 px-2 text-[14px] text-foreground tabular outline-none focus:ring-1 focus:ring-accent"
                      value={String(r[k])} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, [k]: k === "kcal" ? Math.round(num(e.target.value)) : num(e.target.value) } : x))} />
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 bg-surface-2/50 px-3 py-2.5">
            <select aria-label="Meal" className="h-9 rounded-lg border border-border bg-surface-2 px-2 text-[14px]" value={meal} onChange={(e) => onMeal(e.target.value as MealSlot)}>
              {MEALS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <div className="flex-1 text-[13px] text-muted tabular">{t.kcal} kcal · P {t.protein} · C {t.carbs} · F {t.fat}</div>
            <Button size="sm" disabled={!chosen.length} data-testid="ai-log" onClick={async () => { await onLog(chosen, meal); reset(); }}>Log {chosen.length === 1 ? "it" : chosen.length}</Button>
          </div>
        </div>
      )}

      {photo && (
        <div className="mb-2 flex items-center gap-2">
          <img src={photo} alt="Meal photo to send" className="h-14 w-14 rounded-lg object-cover" />
          <button type="button" className="text-[13px] text-muted" onClick={() => setPhoto(null)}><X className="inline h-4 w-4" /> Remove</button>
        </div>
      )}
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (f) setPhoto(await blobToDataURL(await resizeImage(f, 768, 0.8)));
        }} />
        <button type="button" aria-label="Add a photo" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted" onClick={() => fileRef.current?.click()}><Camera className="h-5 w-5" /></button>
        <textarea data-testid="ai-input" rows={1} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={turns.length ? "Add or correct…" : "What did you eat?"}
          className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-[16px] outline-none focus:border-accent" />
        <Button type="submit" size="icon" aria-label="Estimate" className="h-11 w-11 shrink-0" disabled={busy || (!text.trim() && !photo)} data-testid="ai-send">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}</Button>
      </form>
      <div className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-muted">
        <Sparkles className="mt-px h-3 w-3 shrink-0" />
        <span>AI estimates can be off, most of all for mixed dishes and restaurant food; check the numbers before logging. What you type (and any photo) is sent to the Repcraft server and Cloudflare&apos;s AI (Meta Llama) to make the estimate; neither is saved. {turns.length > 0 && <button type="button" className="font-semibold text-accent" onClick={reset}>Start over</button>}</span>
      </div>
    </div>
  );
}
