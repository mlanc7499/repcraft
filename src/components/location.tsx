"use client";
import * as React from "react";
import { ExternalLink, LocateFixed, Loader2, MapPin, Search, X } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currentPosition, googleMapsUrl, hasCoords, mapEmbedUrl, placeAt, recentPlaces, searchPlaces } from "@/lib/places";
import type { WorkoutLocation } from "@/lib/types";

/** The row in the Save Workout sheet: shows the place, opens the picker. */
export function LocationField({ value, onChange }: { value: WorkoutLocation | null | undefined; onChange: (l: WorkoutLocation | null) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-2xl bg-surface-2 px-3 py-3 text-left" data-testid="location-field">
        <MapPin className={value ? "h-5 w-5 shrink-0 text-accent" : "h-5 w-5 shrink-0 text-muted"} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{value ? value.name : "Add location"}</span>
          {value?.address && <span className="block truncate text-[12px] text-muted">{value.address}</span>}
        </span>
        {value && <span role="button" aria-label="Remove location" onClick={(e) => { e.stopPropagation(); onChange(null); }} className="grid h-7 w-7 place-items-center rounded-full text-muted"><X className="h-4 w-4" /></span>}
      </button>
      <LocationPicker open={open} onOpenChange={setOpen} onPick={(l) => { onChange(l); setOpen(false); }} />
    </>
  );
}

export function LocationPicker({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (v: boolean) => void; onPick: (l: WorkoutLocation) => void }) {
  const [q, setQ] = React.useState("");
  const [results, setResults] = React.useState<WorkoutLocation[] | null>(null);
  const [recent, setRecent] = React.useState<WorkoutLocation[]>([]);
  const [busy, setBusy] = React.useState<"search" | "here" | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => { if (open) { recentPlaces().then(setRecent).catch(() => {}); setError(""); } }, [open]);

  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy("search"); setError("");
    try { const r = await searchPlaces(q); setResults(r); if (!r.length) setError("No places found. You can still use the name as typed."); }
    catch { setError("Couldn't search right now (are you offline?). You can still use the name as typed."); setResults([]); }
    finally { setBusy(null); }
  };
  const here = async () => {
    setBusy("here"); setError("");
    try { const p = await currentPosition(); onPick(await placeAt(p.lat, p.lng)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Workout location">
      <div className="space-y-3 px-4 pb-6">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <Input aria-label="Search for a place" placeholder="Gym name or address" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          <Button type="submit" disabled={busy !== null || q.trim().length < 2} aria-label="Search" data-testid="place-search">{busy === "search" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}</Button>
        </form>
        <Button variant="secondary" className="w-full" onClick={here} disabled={busy !== null} data-testid="place-here">
          {busy === "here" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />} Use my current location
        </Button>
        {error && <p className="text-[13px] text-muted" role="status">{error}</p>}
        {results && results.length > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface-2" data-testid="place-results">
            {results.map((r, i) => <PlaceRow key={i} l={r} onClick={() => onPick(r)} />)}
          </ul>
        )}
        {q.trim().length >= 2 && results !== null && (
          <button className="w-full rounded-2xl border border-dashed border-border px-3 py-3 text-left text-[14px]" onClick={() => onPick({ name: q.trim() })} data-testid="place-as-typed">
            Use “{q.trim()}” without a map
          </button>
        )}
        {recent.length > 0 && (
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-muted">Recent</div>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface-2" data-testid="place-recent">
              {recent.map((r, i) => <PlaceRow key={i} l={r} onClick={() => onPick(r)} />)}
            </ul>
          </div>
        )}
        <p className="text-[11px] text-muted">Place search by OpenStreetMap. Your location is only saved with your workouts and account, never shared.</p>
      </div>
    </Sheet>
  );
}

function PlaceRow({ l, onClick }: { l: WorkoutLocation; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-start gap-3 px-3 py-2.5 text-left active:bg-surface-3">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <span className="min-w-0"><span className="block truncate text-[15px]">{l.name}</span>{l.address && <span className="block truncate text-[12px] text-muted">{l.address}</span>}</span>
      </button>
    </li>
  );
}

/** On a saved workout: the place, a map when there are coordinates, and a Google Maps link. */
export function LocationCard({ location }: { location: WorkoutLocation }) {
  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-surface-2" data-testid="workout-location">
      {hasCoords(location) && (
        <iframe title={`Map of ${location.name}`} src={mapEmbedUrl(location)} loading="lazy" className="block h-44 w-full border-0" referrerPolicy="no-referrer-when-downgrade" data-testid="location-map" />
      )}
      <div className="flex items-center gap-3 px-3 py-2.5">
        <MapPin className="h-5 w-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold" data-testid="location-name">{location.name}</div>
          {location.address && <div className="truncate text-[12px] text-muted">{location.address}</div>}
        </div>
        <a href={googleMapsUrl(location)} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-[13px] font-semibold text-accent" data-testid="open-google-maps">
          Google Maps <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
