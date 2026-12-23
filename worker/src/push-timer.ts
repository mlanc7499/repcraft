/**
 * Rest-timer notifications. One Durable Object per push subscription holds at most one pending
 * notification and sends it with an alarm at the time the rest ends. Nothing about the person is
 * stored: only the browser's anonymous push address, the time, and the message, deleted once sent.
 */
import { DurableObject } from "cloudflare:workers";
import { sendPush, type PushSubscriptionJSON } from "./webpush";
import type { Env } from "./index";

interface Job { sub: PushSubscriptionJSON; at: number; title: string; body: string }

export class PushTimer extends DurableObject<Env> {
  async schedule(job: Job) {
    await this.ctx.storage.put("job", job);
    await this.ctx.storage.setAlarm(job.at);
  }
  async cancel() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
  async alarm() {
    const job = await this.ctx.storage.get<Job>("job");
    await this.ctx.storage.deleteAll();
    if (!job) return;
    const status = await sendPush(job.sub, { title: job.title, body: job.body, tag: "rest-timer" }, {
      privateJwk: JSON.parse(this.env.VAPID_PRIVATE_JWK),
      publicKey: this.env.VAPID_PUBLIC_KEY,
      subject: this.env.VAPID_SUBJECT,
    });
    if (status >= 400) console.warn("push failed", status);
  }
}
