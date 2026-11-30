import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Lizenz und Abo" };

const reasons = {
  missing: "Für diese Installation fehlt der Lizenzschlüssel.",
  malformed: "Der Lizenzschlüssel hat ein ungültiges Format.",
  signature: "Die Signatur des Lizenzschlüssels ist ungültig.",
  expired: "Die Lizenz ist abgelaufen.",
  host: "Die Lizenz gilt für eine andere Domain.",
  "kein-abo": "Für dein Konto steht kein aktives Organisationsabo zur Verfügung.",
};

type LicensePageProps = { searchParams: Promise<{ grund?: string | string[] }> };

export default function LicensePage(props: LicensePageProps) {
  return (
    <Suspense>
      <LicenseMessage {...props} />
    </Suspense>
  );
}

async function LicenseMessage({ searchParams }: LicensePageProps) {
  const { grund } = await searchParams;
  const message = typeof grund === "string" && Object.hasOwn(reasons, grund)
    ? reasons[grund as keyof typeof reasons]
    : "Für den Zugriff brauchst du eine gültige Lizenz und eine berechtigte Organisation.";

  return (
    <main id="inhalt" className="mx-auto max-w-2xl px-5 py-16 sm:px-8 sm:py-24">
      <p className="text-sm font-semibold text-accent">Lizenz und Abo</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{message}</h1>
      <div className="mt-8 border-t border-line pt-6 text-base leading-7 text-muted">
        {grund === "kein-abo" ? (
          <p>Wende dich an die Verwaltung deiner Organisation. Für ein neues Abo oder Fragen zur Freischaltung ist die EIE Holding GmbH in Wien zuständig.</p>
        ) : (
          <p>Fordere bei der EIE Holding GmbH in Wien ein Lizenzangebot an. Gib den Firmennamen, die Domain der Installation und die Anzahl der benötigten Benutzerplätze an.</p>
        )}
      </div>
    </main>
  );
}
