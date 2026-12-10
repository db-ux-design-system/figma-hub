# DB Logo Importer: Entwicklung und Veröffentlichung

Stand: 10.12.2026, Branch `fix(db-logo-importer)--remove-sizing-tokens` (PR #521, Draft).

- Plugin-ID: `1590462040996560100` (veröffentlicht, 15 Nutzer:innen)
- Funktionsumfang: siehe `README.md`

## Stand

- Dieser Branch: Frame statt Komponente, Platzierung im `📦 Logo`-Slot der CP Brand in Shell / Control Panel (auch mehrere Shells), robustere Fehlermeldungen, `Logo Addition` bindet `db-theme/logo-addition`.
- `main`: Komponente auf dem Canvas.
- CI ist grün. Keine automatisierten Tests.

## Offen

- [ ] Manueller Test in Figma: mehrere Shells gleichzeitig und die neuen Hinweistexte.
- [ ] Neue Version in Figma veröffentlichen. Offen ist, ob direkt von diesem Branch oder erst nach Merge.
- [ ] Review und Merge von PR #521 zu einem späteren Zeitpunkt.
- [ ] Follow-up nach Release der Shell-/CP-Komponenten: automatischer Wechsel `CP Brand → (Def) Custom` zu `Logozusatz` (Hinweise in PR #521).
- [ ] `README.md` verlinkt ins DB-Extranet und auf eine Figma-Branch-Datei. Das Repo ist öffentlich, die Links ersetzen.

## Entwickeln

```bash
nvm use                         # Node 22
npm install                     # im Repo-Root
npm run dev:db-logo-importer    # Watch-Build für Plugin-Code und UI
```

In der Figma-Desktop-App: Plugins → Development → Import plugin from manifest… → `packages/db-logo-importer/manifest.json`. Nach Änderungen das Plugin in Figma neu starten.

## Änderungen einbringen

1. Branch von `main`, Name ohne `/`, z. B. `fix(db-logo-importer)--<thema>`.
2. Änderung, README aktualisieren.
3. Bei neuen Abhängigkeiten `npm install` im Repo-Root ausführen und die Root-`package-lock.json` mitcommitten.
4. PR gegen `main`, CI (`Build`) muss grün sein, Review, Merge.

## In Figma veröffentlichen

1. Den Stand auschecken, der veröffentlicht werden soll (normalerweise `main`), dann `npm install` und `npm run build:db-logo-importer`.
2. Plugin per Manifest importieren (falls noch nicht geschehen). Es erscheint mit dem Label „Development".
3. Kurzer Test in einer Datei mit aktivierter Core Foundation Library: Logo auf dem Canvas und in einer Shell platzieren, Farb- und Höhen-Variablen müssen gebunden sein.
4. Beim Development-Plugin: ••• → Publish new version, Release Notes ergänzen. Es gibt keine `CHANGELOG.md`, die Release Notes kommen aus der PR-Beschreibung. Für diese Version erwähnen, dass das Plugin jetzt einen Frame statt einer Komponente erzeugt.

Die `id` im `manifest.json` verbindet den lokalen Build mit dem veröffentlichten Plugin und darf nicht geändert werden. Das Update gilt sofort für alle Nutzer:innen. Voraussetzung sind Publisher- bzw. Editor-Rechte am Plugin.

Quelle: [Manage plugins as a developer](https://help.figma.com/hc/en-us/articles/360042293714-Manage-plugins-as-a-developer)
