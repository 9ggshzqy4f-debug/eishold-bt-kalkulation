import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL fehlt (Neon über Vercel Marketplace verbinden, dann `vercel env pull`).");

export const db = drizzle(neon(url), { schema });
