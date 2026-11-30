import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyLicenseKey, type LicensePayload } from "./license";

// Wegwerf-Schlüsselpaar nur für Tests – echte Lizenzschlüssel gehören nie ins Repository.
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const PUB = publicKey.export({ type: "spki", format: "pem" }).toString();

const issue = (p: LicensePayload) => {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${sign(null, Buffer.from(body, "base64url"), privateKey).toString("base64url")}`;
};
const lic: LicensePayload = { licensee: "Test GmbH", hosts: ["bt.test.at"], validUntil: "2030-01-01", seats: 3, plan: "pro" };
const now = new Date("2027-01-01");

describe("Lizenzprüfung", () => {
  it("akzeptiert gültig signierten Schlüssel auf erlaubtem Host", () => {
    expect(verifyLicenseKey(issue(lic), "bt.test.at", now, PUB).ok).toBe(true);
  });
  it("lehnt fehlenden Schlüssel ab", () => {
    expect(verifyLicenseKey(undefined, undefined, now, PUB)).toEqual({ ok: false, reason: "missing" });
  });
  it("lehnt manipulierte Lizenzdaten ab", () => {
    const sig = issue(lic).split(".")[1];
    const forged = Buffer.from(JSON.stringify({ ...lic, hosts: ["*"] })).toString("base64url");
    expect(verifyLicenseKey(`${forged}.${sig}`, undefined, now, PUB)).toEqual({ ok: false, reason: "signature" });
  });
  it("lehnt abgelaufene Lizenz ab", () => {
    expect(verifyLicenseKey(issue(lic), undefined, new Date("2031-01-01"), PUB)).toEqual({ ok: false, reason: "expired" });
  });
  it("lehnt fremden Host ab", () => {
    expect(verifyLicenseKey(issue(lic), "andere-firma.com", now, PUB)).toEqual({ ok: false, reason: "host" });
  });
  it("lehnt Schlüssel ab, die nicht von EIE Holding signiert sind", () => {
    expect(verifyLicenseKey(issue(lic), "bt.test.at", now).ok).toBe(false);
  });
});
