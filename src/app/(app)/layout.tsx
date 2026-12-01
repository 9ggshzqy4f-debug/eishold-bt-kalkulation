import { Suspense, type ReactNode } from "react";
import { requirePaidUser } from "@/lib/server/access";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<main id="inhalt" className="mx-auto max-w-6xl px-5 py-12"><p role="status">Projekte werden geladen …</p></main>}>
      <ProtectedContent>{children}</ProtectedContent>
    </Suspense>
  );
}

async function ProtectedContent({ children }: { children: ReactNode }) {
  await requirePaidUser();

  return (
    <main id="inhalt" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      {children}
    </main>
  );
}
