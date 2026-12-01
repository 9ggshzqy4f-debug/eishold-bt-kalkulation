import { Suspense } from "react";
import { inviteToken } from "@/lib/server/invite";
import { requireLicensedUser } from "@/lib/server/access";
import { acceptInvite } from "./actions";

export const metadata = { title: "Projekteinladung", robots: { index: false }, referrer: "no-referrer" as const };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ status?: string }> };

export default function InvitationPage(props: Props) {
  return <Suspense fallback={<main id="inhalt" className="p-8">Einladung wird geladen …</main>}><Invitation {...props} /></Suspense>;
}

async function Invitation({ params, searchParams }: Props) {
  const { token } = await params;
  if (!inviteToken.safeParse(token).success) {
    return <main id="inhalt" className="mx-auto max-w-xl p-8"><h1 className="text-2xl font-semibold">Ungültige Einladung</h1></main>;
  }
  await requireLicensedUser(`/einladung/${token}`);
  const { status } = await searchParams;
  return (
    <main id="inhalt" className="mx-auto max-w-xl space-y-5 px-5 py-16">
      <h1 className="text-3xl font-semibold">Projekteinladung</h1>
      <p>Mit der Einladung kannst du die Kalkulation ansehen und Kommentare schreiben.</p>
      {status === "adresse" && <p role="alert">Die eingeladene Adresse konnte für dein Konto nicht bestätigt werden. Melde dich mit dem passenden Konto an und öffne den Einladungslink erneut.</p>}
      {status === "ungueltig" ? <p role="alert">Diese Einladung ist abgelaufen, wurde bereits verwendet oder ist nicht verfügbar.</p> : (
        <form action={acceptInvite.bind(null, token)}>
          <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent">Einladung annehmen</button>
        </form>
      )}
    </main>
  );
}
