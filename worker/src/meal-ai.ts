/**
 * AI meal estimates. The app sends the conversation so far (what you ate, follow-ups like "it was
 * a big bowl") and optionally one photo; the model returns its best estimate per item. Nothing is
 * stored except a daily request count per hashed address, used to keep the free allowance fair.
 * Estimates are estimates: the app always shows them as editable before anything is logged.
 */
import type { Env } from "./index";

export interface MealItem { name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number }
export interface MealReply { reply: string; items: MealItem[] }
interface Msg { role: "user" | "assistant"; content: string }

const TEXT_MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct"] as const;
const PHOTO_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const PER_ADDRESS_PER_DAY = 40;
export const ALL_PER_DAY = 1500;

const SYSTEM = `You estimate the nutrition of food for a calorie-tracking app.
Read what the person ate (and the photo, if there is one) and estimate each item separately.
- Assume a typical portion when none is given, and say what you assumed in "portion" (e.g. "2 large eggs", "1 cup cooked, ~160 g").
- Use standard nutrition-database values (like USDA) for that food as eaten: cooked weights, normal restaurant sizes for restaurant food. Work out grams first, then the nutrition for those grams.
- Check each item: protein×4 + carbs×4 + fat×9 should be close to kcal. Plain rice, pasta and bread are mostly carbs; meat and eggs are protein and fat.
- ALWAYS return items with your best guess, even when the meal is vague (e.g. "pasta"). Then you may ask ONE short question in "reply" about what would change the estimate most. Never return an empty list for food.
- If the person corrects something, return the whole updated list.
- If the message isn't about food or drink, return no items and say briefly what you can help with.
- "reply" is one or two short, friendly sentences. Never lecture about diet.
Answer with JSON only, no other text, in exactly this shape:
{"reply": string, "items": [{"name": string, "portion": string, "kcal": number, "protein": number, "carbs": number, "fat": number}]}
kcal is kilocalories; protein, carbs and fat are grams. Round kcal to whole numbers and grams to one decimal.`;

const SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    items: { type: "array", items: { type: "object", properties: { name: { type: "string" }, portion: { type: "string" }, kcal: { type: "number" }, protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" } }, required: ["name", "portion", "kcal", "protein", "carbs", "fat"] } },
  },
  required: ["reply", "items"],
};

const num = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n * 10) / 10)) : 0; };
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Turns whatever the model said into a safe reply, or null if there's no usable JSON in it. */
export function parseMealReply(raw: unknown): MealReply | null {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try { obj = JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  }
  if (!obj || typeof obj !== "object") return null;
  const o = obj as { reply?: unknown; items?: unknown };
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 20).map((x) => {
    const i = (x ?? {}) as Record<string, unknown>;
    return { name: text(i.name, 80), portion: text(i.portion, 80), kcal: Math.round(num(i.kcal, 5000)), protein: num(i.protein, 500), carbs: num(i.carbs, 800), fat: num(i.fat, 500) };
  }).filter((i) => i.name);
  const reply = text(o.reply, 400) || (items.length ? "Here's my estimate." : "Tell me what you ate and I'll estimate it.");
  return { reply, items };
}

export function cleanMessages(v: unknown): Msg[] {
  if (!Array.isArray(v)) return [];
  return v.slice(-12).map((m) => {
    const x = (m ?? {}) as Record<string, unknown>;
    return { role: x.role === "assistant" ? "assistant" : "user", content: text(x.content, 1500) } as Msg;
  }).filter((m) => m.content);
}

async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Counts this request; false when the address or the whole service is over today's limit. */
export async function allowAiRequest(env: Env, ip: string): Promise<{ ok: boolean; reason?: string }> {
  const day = new Date().toISOString().slice(0, 10);
  const who = await sha256Hex(`${day}:${ip}`);
  const res = await env.DB.batch<{ n: number }>([
    env.DB.prepare("INSERT INTO ai_usage (key, day, n) VALUES (?1, ?2, 1) ON CONFLICT (key, day) DO UPDATE SET n = n + 1 RETURNING n").bind(who, day),
    env.DB.prepare("INSERT INTO ai_usage (key, day, n) VALUES ('*', ?1, 1) ON CONFLICT (key, day) DO UPDATE SET n = n + 1 RETURNING n").bind(day),
    env.DB.prepare("DELETE FROM ai_usage WHERE day < ?1").bind(day),
  ]);
  const mine = res[0].results[0]?.n ?? 0, all = res[1].results[0]?.n ?? 0;
  if (mine > PER_ADDRESS_PER_DAY) return { ok: false, reason: `You've used today's ${PER_ADDRESS_PER_DAY} AI estimates. You can still add food by hand, and it resets tomorrow.` };
  if (all > ALL_PER_DAY) return { ok: false, reason: "The AI estimator is busy today. You can still add food by hand." };
  return { ok: true };
}

export async function estimateMeal(env: Env, messages: Msg[], image: string | null): Promise<MealReply> {
  if (!messages.length || messages[messages.length - 1].role !== "user") throw new Error("Nothing to estimate.");
  const chat: { role: string; content: unknown }[] = [{ role: "system", content: SYSTEM }];
  messages.forEach((m, i) => {
    const last = i === messages.length - 1;
    chat.push(last && image ? { role: "user", content: [{ type: "text", text: m.content }, { type: "image_url", image_url: { url: image } }] } : m);
  });
  let lastErr: unknown = null;
  let questionOnly: MealReply | null = null;
  for (const model of image ? [PHOTO_MODEL] : TEXT_MODELS) {
    for (const structured of [true, false]) {
      for (const nudge of [false, true]) {
        if (nudge && !questionOnly) break;
        const run = nudge ? [...chat, { role: "assistant", content: JSON.stringify(questionOnly) }, { role: "user", content: "Give your best estimate with typical portions now. Keep your question in reply." }] : chat;
        try {
          const out = await env.AI.run(model as Parameters<Ai["run"]>[0], {
            messages: run, max_tokens: 900, temperature: 0.2,
            ...(structured ? { response_format: { type: "json_schema", json_schema: SCHEMA } } : {}),
          } as never) as { response?: unknown };
          const parsed = parseMealReply(out?.response);
          if (!parsed) { lastErr = new Error("unreadable answer"); break; }
          // A question with no estimate: ask once more for a best guess, keeping the question.
          if (!parsed.items.length && parsed.reply.trim().endsWith("?") && !nudge) { questionOnly = parsed; continue; }
          if (!parsed.items.length && nudge && questionOnly) return questionOnly;
          return nudge && questionOnly ? { ...parsed, reply: questionOnly.reply } : parsed;
        } catch (e) { lastErr = e; break; }
      }
      if (questionOnly) return questionOnly;
    }
  }
  console.error("meal estimate failed", lastErr);
  throw new Error("The estimator didn't answer. Try again, or add it by hand.");
}
