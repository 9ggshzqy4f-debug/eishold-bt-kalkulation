import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";

const endpoint = "https://main.realtime.ably.net";
const tokenDetails = z.object({ token: z.string().min(1) });
const channel = (projectId: string) => `project-comments:${projectId}`;
const key = () => process.env.ABLY_API_KEY?.trim();

export const commentsRealtimeEnabled = () => Boolean(key());

export async function commentStream(projectId: string) {
  const credential = key();
  if (!credential) return null;
  const [keyName] = credential.split(":");
  const capability = JSON.stringify({ [channel(projectId)]: ["subscribe"] });
  const result = await fetch(`${endpoint}/keys/${encodeURIComponent(keyName)}/requestToken`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(credential).toString("base64")}`, "content-type": "application/json" },
    body: JSON.stringify({ keyName, ttl: 300_000, capability, timestamp: Date.now(), nonce: randomBytes(16).toString("hex") }),
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!result.ok) throw new Error("Ably konnte keinen Projekttoken ausstellen.");
  const { token } = tokenDetails.parse(await result.json());
  const query = new URLSearchParams({ channels: channel(projectId), v: "1.2", accessToken: token });
  return `${endpoint}/sse?${query}`;
}

export async function notifyFieldComment(projectId: string) {
  const credential = key();
  if (!credential) return;
  try {
    const result = await fetch(`${endpoint}/channels/${encodeURIComponent(channel(projectId))}/messages`, {
      method: "POST",
      headers: { authorization: `Basic ${Buffer.from(credential).toString("base64")}`, "content-type": "application/json" },
      body: JSON.stringify({ name: "field-comment" }),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!result.ok) console.warn("Ably hat die Kommentarbenachrichtigung abgelehnt.");
  } catch {
    console.warn("Ably war bei der Kommentarbenachrichtigung nicht erreichbar.");
  }
}
