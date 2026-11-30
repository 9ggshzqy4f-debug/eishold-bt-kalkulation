#!/usr/bin/env node
/**
 * Stellt einen Lizenzschlüssel aus. Nur für EIE Holding GmbH.
 * Der private Schlüssel liegt NIE im Repository.
 *
 *   node scripts/issue-license.mjs --key ~/secure/bt-license-private.pem \
 *     --licensee "Muster Bau GmbH" --hosts bt.muster.at --until 2027-12-31 --seats 5 --plan pro
 */
import { readFileSync } from "node:fs";
import { createPrivateKey, sign } from "node:crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    key: { type: "string" },
    licensee: { type: "string" },
    hosts: { type: "string", default: "*" },
    until: { type: "string" },
    seats: { type: "string", default: "1" },
    plan: { type: "string", default: "pro" },
  },
});

if (!values.key || !values.licensee || !values.until) {
  console.error("Pflicht: --key, --licensee, --until");
  process.exit(1);
}

const payload = {
  licensee: values.licensee,
  hosts: values.hosts.split(",").map((h) => h.trim()),
  validUntil: new Date(values.until).toISOString(),
  seats: Number(values.seats),
  plan: values.plan,
};

const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
const sig = sign(null, Buffer.from(body, "base64url"), createPrivateKey(readFileSync(values.key))).toString("base64url");
console.log(`${body}.${sig}`);
