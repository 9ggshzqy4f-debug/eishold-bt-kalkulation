import "server-only";
import { createPublicKey, verify } from "node:crypto";

/**
 * Lizenzprüfung für den Betrieb der Software (siehe LICENSE.md).
 *
 * Jede Installation braucht einen signierten Lizenzschlüssel in BT_LICENSE_KEY.
 * Ausgestellt wird er ausschließlich von EIE Holding GmbH gegen Bezahlung
 * (scripts/issue-license.mjs + privater Schlüssel, der NICHT im Repository liegt).
 *
 * Hinweis: Eine technische Sperre in offenem Quellcode lässt sich entfernen.
 * Rechtlich maßgeblich ist die Lizenz – das Entfernen dieser Prüfung ist ein Lizenzverstoß.
 */

const LICENSE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA2/QT3JLnclJfwfkbEtWRCezDUsd7QQRwK4KNpW347Pk=
-----END PUBLIC KEY-----`;

export type LicensePayload = {
  /** Lizenznehmer */
  licensee: string;
  /** erlaubte Hosts, z. B. ["bt.eishold.io"]; "*" = beliebig */
  hosts: string[];
  /** ISO-Datum, bis wann die Lizenz gilt */
  validUntil: string;
  /** max. aktive Benutzer */
  seats: number;
  plan: "internal" | "pro" | "enterprise";
};

export type LicenseState =
  | { ok: true; payload: LicensePayload }
  | { ok: false; reason: "missing" | "malformed" | "signature" | "expired" | "host" };

const b64url = (s: string) => Buffer.from(s, "base64url");

export const verifyLicenseKey = (
  key: string | undefined,
  host?: string,
  now = new Date(),
  publicKeyPem = LICENSE_PUBLIC_KEY,
): LicenseState => {
  if (!key) return { ok: false, reason: "missing" };
  const [body, sig] = key.trim().split(".");
  if (!body || !sig) return { ok: false, reason: "malformed" };

  let valid = false;
  try {
    valid = verify(null, b64url(body), createPublicKey(publicKeyPem), b64url(sig));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!valid) return { ok: false, reason: "signature" };

  let payload: LicensePayload;
  try {
    payload = JSON.parse(b64url(body).toString("utf8"));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (new Date(payload.validUntil) < now) return { ok: false, reason: "expired" };

  const hostname = host?.split(":")[0];
  const hostAllowed =
    !hostname ||
    hostname === "localhost" ||
    payload.hosts.includes("*") ||
    payload.hosts.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  if (!hostAllowed) return { ok: false, reason: "host" };

  return { ok: true, payload };
};

export const getInstallationLicense = (host?: string) => verifyLicenseKey(process.env.BT_LICENSE_KEY, host);
