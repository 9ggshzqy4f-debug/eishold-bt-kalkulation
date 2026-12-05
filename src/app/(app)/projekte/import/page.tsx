import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePaidUser } from "@/lib/server/access";
import { ImportForm } from "./import-form";

export default async function ProjectImportPage() {
  const { guest } = await requirePaidUser();
  if (guest) redirect("/projekte");

  return (
    <>
      <Link href="/projekte" className="text-sm text-accent underline underline-offset-4">Alle Projekte</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Excel-Import</h1>
      <p className="mt-3 max-w-3xl text-sm text-muted">
        Lade die Detailkalkulation oder den Schnellcheck. Die Arbeitsmappe wird im Browser gelesen.
        Beim Speichern werden die geprüften Eingaben und erkannten Termine als neues Projekt angelegt.
      </p>
      <ImportForm />
    </>
  );
}
