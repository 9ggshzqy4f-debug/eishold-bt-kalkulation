import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { accounts } from "@/db/schema";

export const inviteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const createInviteToken = () => randomBytes(32).toString("base64url");
export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

const githubAddresses = z.array(z.object({ email: z.email(), verified: z.boolean() }));
const googleIdentity = z.object({ email: z.email(), email_verified: z.literal(true) });

export async function verifiedEmail(userId: string, address: string) {
  const { db } = await import("@/db");
  const linked = await db.select({ provider: accounts.provider, token: accounts.access_token })
    .from(accounts).where(eq(accounts.userId, userId));

  for (const { provider, token } of linked) {
    if (!token || (provider !== "github" && provider !== "google")) continue;
    const url = provider === "github"
      ? "https://api.github.com/user/emails"
      : "https://openidconnect.googleapis.com/v1/userinfo";
    try {
      const response = await fetch(url, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) continue;
      const data: unknown = await response.json();
      if (provider === "github") {
        const parsed = githubAddresses.safeParse(data);
        if (parsed.data?.some((item) => item.verified && item.email.toLowerCase() === address)) return true;
      } else {
        const parsed = googleIdentity.safeParse(data);
        if (parsed.data?.email.toLowerCase() === address) return true;
      }
    } catch {
      // Bei einem nicht erreichbaren Provider bleibt die Einladung unbenutzt.
    }
  }
  return false;
}
