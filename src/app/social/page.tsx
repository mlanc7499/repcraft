"use client";
import * as React from "react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { Cloud, Heart, MessageCircle, RefreshCw, Share2, UserPlus, LogOut, Users } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, Empty, SectionTitle, Segmented } from "@/components/ui/misc";
import { Input, Label } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import * as cloud from "@/lib/cloud";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { getSettingsSnapshot, useSettings } from "@/store/settings";
import { prCountsByWorkout, workoutVolume } from "@/lib/analytics";
import { formatDuration, formatVolume } from "@/lib/units";
import { relativeDay } from "@/lib/utils";

function NotConfigured() {
  return (
    <Card className="p-5">
      <Cloud className="h-8 w-8 text-accent" />
      <h2 className="mt-2 text-[18px] font-bold">Cloud features are optional</h2>
      <p className="mt-2 text-[14px] text-muted">
        Repcraft works fully offline without an account. If you want multi-device sync, friends, a workout feed, likes, comments and shared routines,
        you can connect your own free Supabase project:
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px]">
        <li>Create a free project at supabase.com</li>
        <li>Run <code className="rounded bg-surface-2 px-1">supabase/schema.sql</code> in its SQL editor</li>
        <li>Set <code className="rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and rebuild</li>
      </ol>
      <p className="mt-3 text-[13px] text-muted">See docs/CLOUD.md in the source code for details.</p>
    </Card>
  );
}

function SignedIn({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [tab, setTab] = React.useState<"feed" | "friends" | "routines">("feed");
  const [me, setMe] = React.useState<cloud.SocialProfile | null | undefined>(undefined);
  const [feed, setFeed] = React.useState<cloud.Post[]>([]);
  const [following, setFollowing] = React.useState<cloud.SocialProfile[]>([]);
  const [routines, setRoutines] = React.useState<Awaited<ReturnType<typeof cloud.listSharedRoutines>>>([]);
  const [username, setUsername] = React.useState("");
  const [display, setDisplay] = React.useState("");
  const [followName, setFollowName] = React.useState("");
  const [comments, setComments] = React.useState<{ post: cloud.Post; list: Awaited<ReturnType<typeof cloud.getComments>> } | null>(null);
  const [comment, setComment] = React.useState("");
  const [shareOpen, setShareOpen] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const workouts = useWorkouts() ?? [];
  const { lookup, map } = useExercises();
  const { weightUnit: wu } = useSettings();

  const load = React.useCallback(async () => {
    try {
      setMe(await cloud.getMyProfile());
      setFeed(await cloud.getFeed());
      setFollowing(await cloud.listFollowing());
      setRoutines(await cloud.listSharedRoutines());
    } catch (e) { toast.error((e as Error).message); }
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const sync = async () => {
    setSyncing(true);
    try { await cloud.syncNow(getSettingsSnapshot() as unknown as Record<string, unknown>); toast.success("Synced"); } catch (e) { toast.error(`Sync failed: ${(e as Error).message}`); } finally { setSyncing(false); }
  };

  if (me === undefined) return null;
  if (me === null)
    return (
      <Card className="space-y-3 p-4">
        <div className="font-semibold">Choose a username</div>
        <div><Label htmlFor="u">Username (a-z, 0-9, _)</Label><Input id="u" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} /></div>
        <div><Label htmlFor="d">Display name</Label><Input id="d" value={display} onChange={(e) => setDisplay(e.target.value)} /></div>
        <Button className="w-full" onClick={async () => { try { await cloud.saveMyProfile(username, display || username); load(); } catch (e) { toast.error((e as Error).message); } }}>Continue</Button>
      </Card>
    );

  const prs = prCountsByWorkout(workouts, lookup);
  return (
    <>
      <Card className="flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1"><div className="font-semibold">@{me.username}</div><div className="truncate text-[12px] text-muted">{user.email}</div></div>
        <Button size="sm" variant="secondary" onClick={sync} disabled={syncing}><RefreshCw className={syncing ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Sync</Button>
        <Button size="icon-sm" variant="ghost" aria-label="Sign out" onClick={onSignOut}><LogOut className="h-4 w-4" /></Button>
      </Card>
      <Segmented className="mt-3" value={tab} onChange={setTab} options={[{ value: "feed", label: "Feed" }, { value: "friends", label: "Following" }, { value: "routines", label: "Routines" }]} />

      {tab === "feed" && (
        <div className="mt-3 space-y-3">
          <Button variant="soft" className="w-full" onClick={() => setShareOpen(true)}><Share2 className="h-4 w-4" /> Share a workout</Button>
          {!feed.length && <Empty icon={<Users className="h-6 w-6" />} title="Your feed is empty">Follow friends or share a workout.</Empty>}
          {feed.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="text-[13px] text-muted">@{p.profiles?.username} · {relativeDay(new Date(p.created_at).getTime())}</div>
              <div className="text-[17px] font-semibold">{p.summary.name}</div>
              <div className="text-[13px] text-muted">{formatDuration(p.summary.durationSec)} · {formatVolume(p.summary.volumeKg, wu)} · {p.summary.sets} sets{p.summary.prs ? ` · 🏆 ${p.summary.prs}` : ""}</div>
              <ul className="mt-2 text-[14px]">{p.summary.exercises.slice(0, 5).map((e, i) => <li key={i}>{e.sets} × {e.name}</li>)}</ul>
              <div className="mt-3 flex gap-4 text-[14px]">
                <button className={p.liked_by_me ? "flex items-center gap-1 text-danger" : "flex items-center gap-1 text-muted"} onClick={async () => { await cloud.toggleLike(p.id, p.liked_by_me); load(); }}><Heart className="h-4 w-4" fill={p.liked_by_me ? "currentColor" : "none"} />{p.like_count}</button>
                <button className="flex items-center gap-1 text-muted" onClick={async () => setComments({ post: p, list: await cloud.getComments(p.id) })}><MessageCircle className="h-4 w-4" />{p.comment_count}</button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {tab === "friends" && (
        <div className="mt-3 space-y-3">
          <Card className="flex gap-2 p-3">
            <Input value={followName} onChange={(e) => setFollowName(e.target.value)} placeholder="username" />
            <Button onClick={async () => { try { await cloud.follow(followName.replace("@", "")); setFollowName(""); load(); toast.success("Following"); } catch (e) { toast.error((e as Error).message); } }}><UserPlus className="h-4 w-4" /></Button>
          </Card>
          <Card className="divide-y divide-border">
            {!following.length && <p className="p-4 text-center text-sm text-muted">Not following anyone yet.</p>}
            {following.map((f) => (
              <div key={f.id} className="flex items-center justify-between px-4 py-2.5"><span>@{f.username}</span><Button size="sm" variant="secondary" onClick={async () => { await cloud.unfollow(f.id); load(); }}>Unfollow</Button></div>
            ))}
          </Card>
        </div>
      )}
      {tab === "routines" && (
        <div className="mt-3 space-y-3">
          {!routines.length && <p className="pt-6 text-center text-sm text-muted">No shared routines yet. Open a routine and tap “Share with friends”.</p>}
          {routines.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="text-[13px] text-muted">@{r.profiles?.username}</div>
              <div className="font-semibold">{r.name}</div>
              <div className="text-[13px] text-muted">{r.routine.exercises.map((e) => r.exercise_names[e.exerciseId] ?? e.exerciseId).join(", ")}</div>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={shareOpen} onOpenChange={setShareOpen} title="Share a workout">
        <div className="space-y-2 px-4 pb-6">
          {workouts.slice(0, 15).map((w) => (
            <button key={w.id} className="flex w-full justify-between rounded-xl bg-surface-2 px-3 py-3 text-left" onClick={async () => {
              try {
                await cloud.shareWorkout(cloud.summarizeForShare(w, (id) => map.get(id)?.name ?? id, workoutVolume(w, lookup), prs.get(w.id) ?? 0));
                setShareOpen(false); load(); toast.success("Shared to your followers");
              } catch (e) { toast.error((e as Error).message); }
            }}>
              <span className="truncate">{w.name}</span><span className="text-[13px] text-muted">{relativeDay(w.startedAt)}</span>
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={!!comments} onOpenChange={(o) => !o && setComments(null)} title="Comments">
        <div className="space-y-2 px-4 pb-6">
          {comments?.list.map((c) => <div key={c.id} className="rounded-xl bg-surface-2 px-3 py-2 text-[14px]"><b>@{c.profiles?.username}</b> {c.body}</div>)}
          <div className="flex gap-2 pt-2">
            <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment" />
            <Button onClick={async () => { if (!comments || !comment.trim()) return; await cloud.addComment(comments.post.id, comment.trim()); setComment(""); setComments({ post: comments.post, list: await cloud.getComments(comments.post.id) }); load(); }}>Post</Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

export default function SocialPage() {
  const [user, setUser] = React.useState<User | null | undefined>(cloud.cloudEnabled ? undefined : null);
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);
  React.useEffect(() => {
    if (!cloud.cloudEnabled) return;
    cloud.getUser().then(setUser).catch(() => setUser(null));
  }, []);
  return (
    <>
      <PageHeader title="Friends" back />
      <PageBody>
        {!cloud.cloudEnabled && <NotConfigured />}
        {cloud.cloudEnabled && user === null && (
          <Card className="space-y-3 p-4">
            <SectionTitle className="mt-0">Sign in</SectionTitle>
            <p className="text-[14px] text-muted">We&apos;ll email you a magic link. No password needed.</p>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <Button className="w-full" onClick={async () => { try { await cloud.signInWithEmail(email); setSent(true); } catch (e) { toast.error((e as Error).message); } }}>{sent ? "Link sent – check your email" : "Send magic link"}</Button>
          </Card>
        )}
        {cloud.cloudEnabled && user && <SignedIn user={user} onSignOut={async () => { await cloud.signOut(); setUser(null); }} />}
      </PageBody>
    </>
  );
}
