"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { Award, BookOpen, CalendarDays, Camera, ChevronRight, LayoutTemplate, Settings, Trophy, Users, Pencil } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, ListRow, SectionTitle } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { Input, Label, Textarea } from "@/components/ui/input";
import { WorkoutCard } from "@/components/workout/workout-card";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { exerciseBests, exerciseFrequency, milestones, summarize, weekStreak } from "@/lib/analytics";
import { formatDuration, formatVolume, formatWeight } from "@/lib/units";
import { getBodyDetails, getProfile, saveBodyDetails, setProfile, type Profile } from "@/lib/repo";
import { BodyDetailsForm } from "@/components/body-details-form";
import { ageFrom } from "@/lib/calories";
import { CM_PER_IN } from "@/lib/units";
import { blobToDataURL, cn, resizeImage } from "@/lib/utils";

export default function ProfilePage() {
  const workouts = useWorkouts() ?? [];
  const { map, lookup } = useExercises();
  const { weightUnit: wu, weekStartsOn } = useSettings();
  const profile = useLiveQuery(() => getProfile(), []);
  const body = useLiveQuery(() => getBodyDetails(), []);
  const { lengthUnit: lu } = useSettings();
  const [editingBody, setEditingBody] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [form, setForm] = React.useState<Profile>({ name: "" });
  const fileRef = React.useRef<HTMLInputElement>(null);
  const totals = summarize(workouts, lookup);
  const streak = weekStreak(workouts, Date.now(), weekStartsOn);
  const ms = milestones(totals.workouts);
  const topPRs = React.useMemo(() => exerciseFrequency(workouts).slice(0, 30).map((f) => {
    const ex = map.get(f.exerciseId);
    if (!ex || ex.type !== "weight_reps") return null;
    const b = exerciseBests(workouts, f.exerciseId, ex.type);
    return b.weight ? { ex, b } : null;
  }).filter(Boolean).slice(0, 8) as { ex: NonNullable<ReturnType<typeof map.get>>; b: ReturnType<typeof exerciseBests> }[], [workouts, map]);

  const onAvatar = async (f?: File) => {
    if (!f) return;
    const url = await blobToDataURL(await resizeImage(f, 320, 0.85));
    await setProfile({ ...(profile ?? { name: "Athlete" }), avatar: url });
    toast.success("Profile photo updated");
  };

  return (
    <>
      <PageHeader title="Profile" large right={<Link href="/settings" aria-label="Settings" className="grid h-10 w-10 place-items-center text-muted"><Settings className="h-5 w-5" /></Link>} />
      <PageBody>
        <Card className="flex items-center gap-4 p-4">
          <button onClick={() => fileRef.current?.click()} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-surface-2" aria-label="Change profile photo">
            {profile?.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full w-full place-items-center text-[28px] font-bold text-muted">{(profile?.name ?? "A")[0]?.toUpperCase()}</span>
            )}
            <span className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full bg-accent text-white"><Camera className="h-3.5 w-3.5" /></span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onAvatar(e.target.files?.[0])} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[22px] font-bold" data-testid="profile-name">{profile?.name}</div>
            {profile?.bio && <div className="line-clamp-2 text-[14px] text-muted">{profile.bio}</div>}
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => { setForm(profile ?? { name: "" }); setEditing(true); }}><Pencil className="h-3.5 w-3.5" /> Edit profile</Button>
          </div>
        </Card>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Card className="p-3"><div className="text-[20px] font-bold tabular">{totals.workouts}</div><div className="text-[11px] text-muted">Workouts</div></Card>
          <Card className="p-3"><div className="text-[20px] font-bold tabular">{Math.round(totals.durationSec / 3600)}h</div><div className="text-[11px] text-muted">Trained</div></Card>
          <Card className="p-3"><div className="text-[20px] font-bold tabular">{streak.current}</div><div className="text-[11px] text-muted">Week streak</div></Card>
          <Card className="col-span-2 p-3"><div className="text-[20px] font-bold tabular">{formatVolume(totals.volume, wu)}</div><div className="text-[11px] text-muted">Total volume lifted</div></Card>
          <Card className="p-3"><div className="text-[20px] font-bold tabular">{totals.sets}</div><div className="text-[11px] text-muted">Sets</div></Card>
        </div>

        <SectionTitle action={<button className="text-[13px] font-semibold text-accent" onClick={() => setEditingBody(true)} data-testid="edit-body">{body && (body.weightKg || body.heightCm || body.birthYear || body.sex) ? "Edit" : "Add"}</button>}>Body</SectionTitle>
        <Card className="grid grid-cols-4 gap-1 p-3 text-center" data-testid="body-card">
          {[
            ["Weight", body?.weightKg ? formatWeight(body.weightKg, wu) : "–"],
            ["Height", body?.heightCm ? (lu === "cm" ? `${Math.round(body.heightCm)} cm` : `${Math.floor(Math.round(body.heightCm / CM_PER_IN) / 12)}′${Math.round(body.heightCm / CM_PER_IN) % 12}″`) : "–"],
            ["Age", ageFrom(body?.birthYear) ?? "–"],
            ["Sex", body?.sex ? (body.sex === "male" ? "Male" : "Female") : "–"],
          ].map(([k, v]) => (
            <button key={k as string} onClick={() => setEditingBody(true)} className="rounded-xl py-1 active:bg-surface-2">
              <div className="text-[16px] font-bold tabular" data-testid={`body-${(k as string).toLowerCase()}`}>{v}</div>
              <div className="text-[11px] text-muted">{k}</div>
            </button>
          ))}
        </Card>

        <SectionTitle>Milestones</SectionTitle>
        <Card className="no-scrollbar flex gap-3 overflow-x-auto p-4">
          {ms.map((m) => (
            <div key={m.n} className={cn("flex w-16 shrink-0 flex-col items-center gap-1", !m.reached && "opacity-35")} title={`${m.n} workouts`}>
              <div className={cn("grid h-12 w-12 place-items-center rounded-full", m.reached ? "bg-warning/20 text-warning" : "bg-surface-2 text-muted")}><Award className="h-6 w-6" /></div>
              <div className="text-[12px] font-semibold tabular">{m.n}</div>
            </div>
          ))}
        </Card>

        <SectionTitle action={<Link href="/progress?tab=exercises" className="text-[13px] font-semibold text-accent">All</Link>}>Personal records</SectionTitle>
        <Card className="divide-y divide-border">
          {!topPRs.length && <p className="p-4 text-center text-sm text-muted">Records appear after you log weighted exercises.</p>}
          {topPRs.map(({ ex, b }) => (
            <Link key={ex.id} href={`/exercise?id=${encodeURIComponent(ex.id)}`} className="flex items-center gap-3 px-4 py-2.5">
              <Trophy className="h-4 w-4 shrink-0 text-warning" />
              <span className="min-w-0 flex-1 truncate text-[15px]">{ex.name}</span>
              <span className="text-right text-[13px] tabular"><span className="font-semibold">{formatWeight(b.weight!.value, wu)}</span>{b["1rm"] && <span className="block text-muted">1RM {formatWeight(b["1rm"].value, wu)}</span>}</span>
            </Link>
          ))}
        </Card>

        <SectionTitle>More</SectionTitle>
        <Card className="divide-y divide-border overflow-hidden">
          <ListRow href="/progress?tab=calendar" icon={<CalendarDays className="h-5 w-5" />} title="Workout calendar" right={<ChevronRight className="h-4 w-4 text-muted" />} />
          <ListRow href="/exercises" icon={<BookOpen className="h-5 w-5" />} title="Exercise library" right={<ChevronRight className="h-4 w-4 text-muted" />} />
          <ListRow href="/programs" icon={<LayoutTemplate className="h-5 w-5" />} title="Routine library & schedule" right={<ChevronRight className="h-4 w-4 text-muted" />} />
          <ListRow href="/social" icon={<Users className="h-5 w-5" />} title="Friends & feed" subtitle="Optional – requires your own free cloud setup" right={<ChevronRight className="h-4 w-4 text-muted" />} />
          <ListRow href="/settings" icon={<Settings className="h-5 w-5" />} title="Settings, backup & import" right={<ChevronRight className="h-4 w-4 text-muted" />} />
        </Card>

        <SectionTitle>Recent workouts</SectionTitle>
        <div className="space-y-3">
          {workouts.slice(0, 3).map((w) => <WorkoutCard key={w.id} w={w} map={map} lookup={lookup} unit={wu} compact />)}
          {totals.workouts > 0 && <p className="text-center text-[13px] text-muted">Average workout: {formatDuration(totals.durationSec / totals.workouts)}</p>}
        </div>
      </PageBody>

      <Sheet open={editingBody} onOpenChange={setEditingBody} title="Body details">
        <div className="px-4 pb-6">
          {editingBody && body && <BodyDetailsForm initial={body} onSave={async (b) => { await saveBodyDetails(b); setEditingBody(false); toast.success("Body details saved"); }} />}
          <p className="mt-3 text-[12px] text-muted">A new weight is added to your body weight history in Progress → Measurements.</p>
        </div>
      </Sheet>

      <Sheet open={editing} onOpenChange={setEditing} title="Edit Profile">
        <div className="space-y-3 px-4 pb-6">
          <div><Label htmlFor="p-name">Display name</Label><Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><Label htmlFor="p-bio">Bio</Label><Textarea id="p-bio" value={form.bio ?? ""} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
          {profile?.avatar && <Button variant="destructive" className="w-full" onClick={() => setForm({ ...form, avatar: null })}>Remove photo</Button>}
          <Button className="w-full" onClick={async () => { await setProfile({ ...form, name: form.name.trim() || "Athlete" }); setEditing(false); }}>Save</Button>
        </div>
      </Sheet>
    </>
  );
}
