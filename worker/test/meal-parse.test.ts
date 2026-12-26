// npx tsx test/meal-parse.test.ts
import assert from "node:assert/strict";
import { cleanMessages, parseMealReply } from "../src/meal-ai";
const ok = (n: string) => console.log("  ✓", n);
assert.deepEqual(parseMealReply('Sure! {"reply":"Nice","items":[{"name":"Egg","portion":"2 large","kcal":143.4,"protein":12.56,"carbs":0.7,"fat":9.5}]} hope that helps'),
  { reply: "Nice", items: [{ name: "Egg", portion: "2 large", kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }] }); ok("pulls JSON out of chatter and rounds");
assert.equal(parseMealReply("no json here"), null); ok("no JSON → null (retry)");
const r = parseMealReply({ reply: "", items: [{ name: "Pizza", kcal: -5, protein: "abc", carbs: 1e9, fat: 10 }, { name: "" }] })!;
assert.deepEqual(r.items, [{ name: "Pizza", portion: "", kcal: 0, protein: 0, carbs: 800, fat: 10 }]); assert.equal(r.reply, "Here's my estimate."); ok("clamps bad numbers, drops nameless items");
assert.deepEqual(cleanMessages([{ role: "system", content: "x" }, { role: "assistant", content: " hi " }, { content: "" }]), [{ role: "user", content: "x" }, { role: "assistant", content: "hi" }]); ok("messages: no system role injection, empties dropped");
