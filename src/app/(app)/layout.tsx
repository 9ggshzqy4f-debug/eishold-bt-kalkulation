import type { ReactNode } from "react";
import { requirePaidUser } from "@/lib/server/access";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requirePaidUser();

  return (
    <main id="inhalt" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      {children}
    </main>
  );
}
