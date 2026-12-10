# DB Custom Color Importer: Entwicklung und Veröffentlichung

Stand: 10.12.2026, Branch `fix(db-custom-color-importer)--optimizing-naming` (PR #498).

- Plugin-ID: `1597563288470640613` (veröffentlicht, 17 Nutzer:innen)
- Funktionsumfang: siehe `README.md`, Änderungen: siehe `CHANGELOG.md`

## Stand

- Dieser Branch: Import von ZIP / `theme.tokens.json`, Auswahl der Farbfamilien, Update bestehender Foundations ohne neue Variablen-IDs, gruppierte Benennung inkl. Auto-Migration, Ergebnisansicht, Alias-Fixes.
- `main`: nur Import des älteren `*-figma-custom-colors.json`-Exports.
- Build und 58 Unit-Tests (vitest) laufen lokal grün.
- CI schlägt im Job `init` fehl: `npm ci` meldet, dass die Root-`package-lock.json` nicht zu den `package.json`-Dateien passt (fehlende Einträge für `vitest@2.1.9` und Abhängigkeiten).

## Offen

- [ ] Root-Lockfile aktualisieren (`npm install` im Repo-Root, `package-lock.json` committen), damit CI läuft.
- [ ] Separate `packages/db-custom-color-importer/package-lock.json` entfernen. Das Repo nutzt npm-Workspaces mit einem Root-Lockfile.
- [ ] Neue Version in Figma veröffentlichen, direkt von diesem Branch (PR #498 wird vorerst nicht gemergt). Die veröffentlichte Version weicht dann von `main` ab.
- [ ] Review und Merge von PR #498 zu einem späteren Zeitpunkt.
- [ ] `DB_DEFAULT_FAMILIES` mit neuen Farbfamilien von `@db-ux/db-theme` synchron halten.
- [ ] `TESTING.md` und `IMPROVEMENTS.md` sind teilweise veraltet (z. B. 53 statt 58 Tests, Rundung auf 2 Nachkommastellen).
- Bekannte Einschränkung: nur eine Custom Foundation pro Datei.

## Entwickeln

```bash
nvm use                                  # Node 22
npm install                              # im Repo-Root
npm run dev:db-custom-color-importer     # Watch-Build für Plugin-Code und UI
npm test -w=@db-ux/custom-color-importer # Unit-Tests
```

In der Figma-Desktop-App: Plugins → Development → Import plugin from manifest… → `packages/db-custom-color-importer/manifest.json`. Nach jeder Änderung baut der Watcher neu, das Plugin in Figma neu starten.

## Änderungen einbringen

1. Branch von `main`, Name ohne `/`, z. B. `fix(db-custom-color-importer)--<thema>`.
2. Änderung, Eintrag in `CHANGELOG.md`, README aktualisieren.
3. Bei neuen Abhängigkeiten `npm install` im Repo-Root ausführen und die Root-`package-lock.json` mitcommitten.
4. PR gegen `main`, CI (`Build`) muss grün sein, Review, Merge.

## In Figma veröffentlichen

Figma verbindet die lokale Version über die `id` im `manifest.json` mit dem veröffentlichten Plugin. Die ID darf nicht geändert werden.

1. Den Stand auschecken, der veröffentlicht werden soll (normalerweise `main`, aktuell dieser Branch), dann `npm install` und `npm run build:db-custom-color-importer`.
2. Plugin in der Desktop-App per Manifest importieren (falls noch nicht geschehen). Es erscheint mit dem Label „Development".
3. Kurzer Test im Development-Plugin: einen ZIP-Download und einen alten `*-figma-custom-colors.json`-Export importieren.
4. Beim Development-Plugin: ••• → Publish new version. Release Notes aus `CHANGELOG.md` übernehmen.
5. Das Update gilt sofort für alle Nutzer:innen. Ein Figma-Review gibt es nur bei der Erstveröffentlichung in der Community.

Die rote CI blockiert das Veröffentlichen nicht. Figma nimmt den lokalen Build.

Voraussetzung: Publisher- bzw. Editor-Rechte am Plugin (Community-Seite → „Edit this page" → Permissions).

Quellen: [Manage plugins as a developer](https://help.figma.com/hc/en-us/articles/360042293714-Manage-plugins-as-a-developer), [Publish plugins to the Community](https://help.figma.com/hc/en-us/articles/360042293394-Publish-classic-plugins-to-the-Figma-Community).
