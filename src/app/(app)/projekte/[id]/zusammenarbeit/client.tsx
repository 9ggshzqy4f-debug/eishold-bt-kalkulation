"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { inviteCommenter, openCommentStream } from "./actions";

export function InviteForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(inviteCommenter.bind(null, id), {});
  const [message, setMessage] = useState("");
  const link = state.link && typeof window !== "undefined" ? new URL(state.link, window.location.origin).href : state.link;

  return (
    <form action={action} className="space-y-3 rounded-md border border-line p-4">
      <h2 className="text-xl font-semibold">Zum Kommentieren einladen</h2>
      <label className="block space-y-1 text-sm">
        <span>E-Mail-Adresse</span>
        <input type="email" name="email" required maxLength={254} className="w-full rounded-md border border-line bg-background px-3 py-2" />
      </label>
      <button disabled={pending} className="rounded-md border border-line px-3 py-2">Einladungslink erstellen</button>
      {state.error && <p role="alert">{state.error}</p>}
      {link && (
        <div className="space-y-2">
          <p className="text-sm text-muted">Der Link ist einmalig nutzbar und sieben Tage gültig.</p>
          <input aria-label="Einladungslink" readOnly value={link} className="w-full rounded-md border border-line px-3 py-2" />
          <button type="button" className="text-sm text-accent underline" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setMessage("Link kopiert."); }
            catch { setMessage("Markiere den Link und kopiere ihn manuell."); }
          }}>Link kopieren</button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </div>
      )}
    </form>
  );
}

export function LiveComments({ id }: { id: string }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout>;
    let active = true;
    async function connect() {
      let url: string | null = null;
      try { url = await openCommentStream(id); } catch { /* Zugriff kann ablaufen. */ }
      if (!active) return;
      if (!url) {
        retry = setTimeout(connect, 15000);
        return;
      }
      source = new EventSource(url);
      source.onopen = () => { setConnected(true); router.refresh(); };
      source.onmessage = () => router.refresh();
      source.onerror = () => {
        source?.close();
        setConnected(false);
        retry = setTimeout(connect, 5000);
      };
    }
    void connect();
    return () => { active = false; clearTimeout(retry); source?.close(); };
  }, [id, router]);

  return <p className="text-sm text-muted">{connected ? "Live-Aktualisierung aktiv" : "Live-Aktualisierung verbindet …"}</p>;
}
