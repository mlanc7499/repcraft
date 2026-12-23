/**
 * App updates. Each build publishes /version.json. The app compares it with its own build id,
 * so it knows an update exists as soon as it's on the server, even while the new version is
 * still downloading in the background (the service worker precaches ~5 MB).
 *
 * none → (server has a newer build) → downloading → (new worker took over) → ready → reload.
 */
import { create } from "zustand";
import { BASE_PATH } from "./utils";

export const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "dev";
export type UpdateState = "none" | "downloading" | "ready";

interface UpdateStore { state: UpdateState; latest: string | null; dismissed: boolean; checking: boolean }
export const useUpdate = create<UpdateStore>(() => ({ state: "none", latest: null, dismissed: false, checking: false }));

let reg: ServiceWorkerRegistration | null = null;
let hadController = false;

function setReady() { useUpdate.setState({ state: "ready", dismissed: false }); }

function watchWorker(w: ServiceWorker | null) {
  if (!w) return;
  w.addEventListener("statechange", () => { if (w.state === "activated" && hadController) setReady(); });
}

/** Asks the server for the latest build. Returns true if it's newer than this one. */
export async function checkForUpdate(): Promise<boolean> {
  if (BUILD_ID === "dev") return false;
  useUpdate.setState({ checking: true });
  try {
    const res = await fetch(`${BASE_PATH}/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return false;
    const { build } = (await res.json()) as { build?: string };
    if (!build || build === BUILD_ID) return false;
    useUpdate.setState({ latest: build });
    if (useUpdate.getState().state === "ready") return true;
    useUpdate.setState({ state: "downloading", dismissed: false });
    if (reg) {
      await reg.update().catch(() => {});
      watchWorker(reg.installing);
      watchWorker(reg.waiting);
      // Nothing left to install: the new version already took over, so a reload shows it.
      if (!reg.installing && !reg.waiting && hadController) setReady();
    } else {
      setReady();
    }
    return true;
  } catch {
    return false; // offline: try again later
  } finally {
    useUpdate.setState({ checking: false });
  }
}

export function applyUpdate() {
  location.reload();
}

export function startUpdateWatch() {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  hadController = !!sw.controller; // first visit: nothing to update from
  sw.addEventListener("controllerchange", () => { if (hadController) setReady(); });
  sw.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
    .then((r) => {
      reg = r;
      watchWorker(r.installing);
      checkForUpdate();
      // Phones keep the app open in the background for days, so check whenever it comes back too.
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
      setInterval(() => { if (document.visibilityState === "visible") checkForUpdate(); }, 15 * 60_000);
    })
    .catch((e) => console.warn("SW registration failed", e));
}
