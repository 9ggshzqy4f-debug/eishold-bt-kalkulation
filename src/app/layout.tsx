import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "eishold BT-Kalkulation", template: "%s | eishold BT-Kalkulation" },
  description: "Kalkulation für Bauträger- und Immobilienprojekte.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen antialiased">
        <a className="sr-only focus:not-sr-only" href="#inhalt">Zum Inhalt</a>
        <header className="border-b border-line">
          <div className="mx-auto flex min-h-16 max-w-6xl items-center px-5 sm:px-8">
            <Link href="/" className="font-semibold tracking-tight">
              <span className="text-accent">eishold</span> BT-Kalkulation
            </Link>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
