<!-- BEGIN:nextjs-agent-rules -->
## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.
<!-- END:nextjs-agent-rules -->

# eishold BT-Kalkulation – Arbeitsanweisung für Codex / Agents

Web-App zur Kalkulation von Bauträger- und Immobilieninvestments. Ersetzt die Excel-Vorlagen „BT-Kalkulation“.
Sprache der UI und der Doku: **Deutsch** (i18n von Anfang an vorbereiten, EN folgt in Stufe 2, ES/PT in Stufe 3).

## Stack (fix, nicht austauschen ohne Rückfrage)
- Next.js 16 (App Router, `src/`), React 19, TypeScript strict, Tailwind 4
- **Proxy statt Middleware:** in Next 16 heißt `middleware.ts` jetzt `proxy.ts` (siehe `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`)
- `params`/`searchParams` in Pages sind Promises → `await`
- Postgres über **Neon** (Vercel Marketplace), ORM **Drizzle** (`src/db/schema.ts`, Migrationen in `drizzle/`)
- Auth: **Auth.js v5** (`next-auth@beta`) mit Drizzle-Adapter, Provider GitHub/Google, Datenbank-Sessions (`src/auth.ts`)
- Validierung: **zod v4**, Tests: **vitest**
- Deployment: Vercel

## Befehle
```
npm install
npm run test        # muss grün sein
npm run typecheck   # muss grün sein
npm run lint
npm run db:generate # nach Schemaänderung, Migration committen
npm run dev
```

## Unverrückbare Regeln
1. **Rechenkern ist die Wahrheit.** Jede Berechnung lebt in `src/lib/calc/` als reine Funktion, nie in Komponenten. Jede neue Rechenregel bekommt einen Test, der gegen einen Excel-Wert prüft (Zellbezug im Kommentar).
2. **Lizenz- und Bezahlsperre nie entfernen oder abschwächen.** `src/lib/license.ts` (signierter Installationsschlüssel, Ed25519) + `requirePaidUser()` in `src/lib/server/access.ts`. Jede Seite unter `src/app/(app)/` und jede Server Action ruft `requirePaidUser()` bzw. `requireProjectAccess()` auf. Siehe `LICENSE.md`.
3. **Keine Geheimnisse und keine echten Kundendaten committen.** Keine `.pem`, keine `.license`, keine `.env*` (außer `.env.example`), keine echten Lizenzschlüssel – auch nicht in Tests (Tests erzeugen Wegwerf-Schlüssel). Echte Projektadressen/Zahlen nur anonymisiert als Fixture. Das Repo ist **öffentlich**.
4. **Mandantenfähigkeit:** Jede fachliche Tabelle hängt an `organization_id`; jede Abfrage filtert danach. Kein Zugriff auf Projekte fremder Organisationen außer über `project_members`.
5. **Rollen:** `owner`/`editor` dürfen ändern, `commenter` darf nur lesen und kommentieren – serverseitig in jeder Action prüfen, nicht nur im UI.
6. Beträge intern als `number` in EUR, Rundung nur bei Anzeige/Export. USt-Sätze als Dezimal (0.2).
7. Kleine, fokussierte Commits; Commit-Messages auf Deutsch oder Englisch, im Imperativ.

## Fachliche Grundlagen (aus der Analyse von 14 Excel-Dateien)
Es gibt **zwei Excel-Logiken, beide bleiben als Modus erhalten**:

| | Vorlage A „Detailkalkulation“ | Vorlage B „Schnellcheck“ |
|---|---|---|
| Erfassung | jede Zeile netto + eigener USt-Satz | alles brutto, USt als eigener Block beim Bau |
| Zinsen | Ankauf: Darlehen × Satz × Projektmonate/12; Bau: (Bau+NK) × Satz × Bauzeit/12 × Ausnutzung | Pauschalfaktor × Darlehen (z. B. 0,1 = 5 % × 2 J) |
| Extras | Vermietung (Miete p.a., Rendite, Ertragswert mit Kap.-Zins) | Zeitplan-Meilensteine, Gewinn/Monat |
| Gewinn in Excel | Brutto-Erlös − Brutto-Kosten (**fehlerhaft**) | Brutto-Erlös − Brutto-Kosten (stimmig nur bei unecht befreitem Verkauf) |

**USt-Modus ist Pflichtfeld** (`vatMode` in `src/lib/calc/schema.ts`):
- `option` → Gewinn = Netto-Erlös − Netto-Kosten
- `exempt` → Gewinn = Erlös ohne USt − Brutto-Kosten
- `excel-legacy` → nur für Abgleich/Import
UI zeigt immer das Ergebnis des anderen Modus als Vergleich daneben.

Bekannte Excel-Fehler, die die App **nicht** übernimmt (Import muss sie korrigieren und im Import-Bericht ausweisen):
- Brutto-Teilsumme Bau ohne Bauzinsen; Netto-Teilsumme Verkauf ohne Bauträgeranteil (nur Zwischensummen)
- Miete: `=SUM(B43:C43)*12` addiert den m²-Preis zur Monatsmiete
- Makler Verkauf teils von Baukosten statt vom Erlös berechnet
- Gewinn/Monat immer /12 statt /Projektdauer
- Basis für Baunebenkosten/Bauträgeranteil wechselt zwischen Dateien → in der App einstellbar machen
- „Nutzfläche3“ wird für Pauschalen missbraucht (Lift 50.000 m² × 1 €) → Positionstyp `pauschal`

## Stand (erledigt)
- [x] Next.js-Grundgerüst, Abhängigkeiten, Skripte
- [x] Rechenkern Vorlage A inkl. USt-Modi, Kapitalstruktur, EK-Stack (`src/lib/calc/calc.ts`), 7 Tests gegen Excel-Werte
- [x] EK-Stack mit 4 Stufen: hart / EK-ähnlich / Sicherheiten (Bürgschaft, Fremdsicherheit) / wirtschaftlich (Projektgewinn); `bankRecognized`-Override je Posten
- [x] Drizzle-Schema: Auth.js-Tabellen, organizations (+ Abo-Status), memberships, projects (input jsonb), project_versions, project_members (Einladung, Rolle), comments (Feld-Anker), audit_log
- [x] Lizenzprüfung (Ed25519) + Tests, `scripts/issue-license.mjs`, `LICENSE.md`
- [x] `requirePaidUser()` / `requireProjectAccess()`

## Nächste Aufgaben (in dieser Reihenfolge)
1. **Erste Migration**: `npm run db:generate`, Migration committen.
2. **App-Shell**: `src/app/layout.tsx` (eishold-Design: ruhig, viel Weißraum, eine Akzentfarbe; Dark/Light), Route-Group `src/app/(app)/layout.tsx` ruft `requirePaidUser()`. Seite `src/app/lizenz/page.tsx` erklärt je `?grund=` (missing, signature, expired, host, kein-abo), wie man eine Lizenz erwirbt (Kontakt EIE Holding).
3. **Projektliste** `src/app/(app)/projekte/page.tsx`: Projekte der Organisation, „Neues Projekt“ (Server Action, Default-Input aus Fixture-Struktur mit leeren Werten).
4. **Projekt-Editor** `src/app/(app)/projekte/[id]/page.tsx`: Formular über alle Felder von `ProjectInput` (Gruppen Ankauf, Finanzierung, Flächen/Einheiten als Tabelle, Bau, Verkauf, Bestand, EK-Quellen), Ergebnis live clientseitig mit `calculate()`, Speichern per Server Action mit zod-Validierung + audit_log-Eintrag je geändertem Pfad. Commenter sieht alles read-only.
5. **Schnellcheck-Modus (Vorlage B)**: `calculateQuick()` in `src/lib/calc/quick.ts` + Tests. Referenzwerte (anonymisiert): Kaufpreis 490.000, Darlehen 490.000, Makler 3,6 %, GB 1,1 %, GrESt 3,5 %, Notar 8.250, Pfand 1,2 % auf Darlehen×1,3, Zinsfaktor 0,04; Flächen 436/60/1 m², Baukosten 2.000/500/120.000 €/m², NK 12 % nur auf Pos. 1+2, USt 20 % auf Bau+NK, Vermarktung 10.000, Makler 1,8 % vom Brutto-Erlös, Erlös 4.800/2.400/0 €/m² → Projektkosten **1.972.224,40**, Gewinn **264.575,60**. Umwandlung Schnellcheck → Detailkalkulation (brutto → netto + USt).
6. **Varianten**: mehrere Varianten je Projekt (`project_versions` oder eigene Tabelle `variants`), Vergleichsansicht nebeneinander mit Differenzen.
7. **Zeitplan-Meilensteine**: Ankauf, Baubewilligung, Verkaufsstart, 75 % verkauft, Baubeginn, Fertigstellung, Übergabe.
8. **Offene Punkte/Notizen** je Projekt (heute Textzeilen in Excel) → `comments` ohne Anker bzw. eigene Checkliste.
9. **Einladen + Kommentare + Realtime**: Einladung per Link (`project_members.inviteToken`), Rolle commenter; Kommentare am Feld; Realtime über Liveblocks oder Ably (Vercel-Funktionen halten keine WebSockets).
10. **Exporte** (PDF, eishold-Design): Investoren-Exposé und Bankaufbereitung mit getrenntem EK-Stack (hart / EK-ähnlich / Sicherheiten / wirtschaftlich, klar beschriftet), LTC, Vorverwertungsquote, Stresstabelle.
11. **Excel-Import** für beide Vorlagen (`.xls`/`.xlsx`, Vorlage per Zellbeschriftung erkennen), Import-Bericht mit korrigierten Excel-Fehlern.

## Später (nicht jetzt bauen)
- Stufe 2: SaaS B2B/B2C, Stripe-Abo setzt `organizations.subscription_status` per Webhook, Benutzerverwaltung, Export im Company-Design (Logo, Deckblatt, Briefpapier aus `organizations.branding`), EN
- Stufe 3: Angebote/Gewerke nach ÖNORM B 1801-1 bzw. DIN 276, Ist-Kosten der ausführenden Betriebe gegenüberstellen, ES/PT
- Stufe 4: Pläne/Dokumente je Projekt, Vermarktungswebsite je Projekt mit eigener Domain (Vercel Domains API)

## Lizenzschlüssel ausstellen (nur EIE Holding)
```
node scripts/issue-license.mjs --key /sicherer/pfad/bt-license-private.pem \
  --licensee "Firma GmbH" --hosts bt.firma.at --until 2027-12-31 --seats 5 --plan pro
```
Ergebnis in Vercel als `BT_LICENSE_KEY` setzen. Plan `internal` = EIE Holding selbst (kein Abo nötig).
