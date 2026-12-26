/**
 * Client for the AI meal estimator (sync server, POST /v1/ai/meal). Optional and online-only;
 * no account needed. What's typed (and a photo, if added) is sent to the server, which passes it
 * to Cloudflare Workers AI (Meta Llama) and stores nothing but a daily request count.
 */
import { SYNC_URL } from "./sync";

export interface AiItem { name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number }
export interface AiMessage { role: "user" | "assistant"; content: string }
export interface AiReply { reply: string; items: AiItem[] }

export async function askMeal(messages: AiMessage[], image?: string | null, signal?: AbortSignal): Promise<AiReply> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("You're offline. You can still add food by hand.");
  let r: Response;
  try {
    r = await fetch(`${SYNC_URL}/v1/ai/meal`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages, image: image || undefined }), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Couldn't reach the estimator. Check your connection, or add it by hand.");
  }
  const j = (await r.json().catch(() => ({}))) as Partial<AiReply> & { error?: string };
  if (!r.ok) throw new Error(j.error || "The estimator didn't answer. Try again, or add it by hand.");
  return { reply: j.reply ?? "", items: Array.isArray(j.items) ? j.items : [] };
}
