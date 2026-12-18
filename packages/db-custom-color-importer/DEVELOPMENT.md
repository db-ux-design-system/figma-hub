# DB Custom Color Importer: Entwicklung und Veröffentlichung

Stand: 18.12.2026, Branch `fix(db-custom-color-importer)--optimizing-naming` (PR #498).

- Plugin-ID: `1597563288470640613` (veröffentlicht, 17 Nutzer:innen)
- Funktionsumfang: siehe `README.md`, Änderungen: siehe `CHANGELOG.md`

## Stand

- Dieser Branch: Import von ZIP / `theme.tokens.json`, Auswahl der Farbfamilien, Update bestehender Foundations ohne neue Variablen-IDs, gruppierte Benennung inkl. Auto-Migration, Ergebnisansicht, Alias-Fixes, Mapping für aktuelle Theme-Builder-Exporte (ohne Pressed-Zustand, `grey` als DB-Farbe).
- `main`: nur Import des älteren `*-figma-custom-colors.json`-Exports.
- `npm ci` (Node 22), Build aller Plugins und 58 Unit-Tests (vitest) laufen lokal grün. Import eines Theme-Builder-Downloads in Figma getestet.
- Root-`package-lock.json` ist aktualisiert, die separate `package-lock.json` im Plugin-Ordner ist entfernt. Das Repo nutzt npm-Workspaces mit einem Root-Lockfile.

## Offen

- [ ] Neue Version in Figma veröffentlichen, direkt von diesem Branch (PR #498 wird vorerst nicht gemergt). Die veröffentlichte Version weicht dann von `main` ab.
- [ ] Review und Merge von PR #498 zu einem späteren Zeitpunkt.
- [ ] `DB_DEFAULT_FAMILIES` mit neuen Farbfamilien von `@db-ux/db-theme` synchron halten.
- [ ] `TESTING.md` und `IMPROVEMENTS.md` sind teilweise veraltet (z. B. 53 statt 58 Tests, Rundung auf 2 Nachkommastellen).
- [ ] Vibrant-Entscheidung prüfen: Der Theme Builder exportiert zusätzlich `vibrant/*` und `on-vibrant/default` (berechnete Hex-Werte). Vorerst ignoriert, Figma bekommt die Stufenwerte aus `bg/vibrant/*`. Umstellen, sobald DB Theme und Foundation die neuen Tokens übernehmen (Kommentar in `plugin/utils/parse.ts`, `parseSemanticSpecs`).
- Bekannte Einschränkung: nur eine Custom Foundation pro Datei.
- Mapping für aktuelle Theme-Builder-Exporte: `pressed` = `hovered`, weil der Theme Builder keinen Pressed-Zustand mehr exportiert. Details im README.

## Entwickeln

```bash
nvm use                                  # Node 22
npm install                              # im Repo-Root
# Fonts und Icons entschlüsseln (wie in der CI, liest ASSET_* aus .env):
node node_modules/@db-ux/db-theme-fonts/build/scripts/index.js
node node_modules/@db-ux/db-theme-icons/build/scripts/index.js
npm run dev:db-custom-color-importer     # Watch-Build für Plugin-Code und UI
npm test -w=@db-ux/custom-color-importer # Unit-Tests
```

Die `.npmrc` setzt `ignore-scripts=true`, deshalb entschlüsselt `npm install` die Fonts nicht selbst. Ohne diesen Schritt bricht der UI-Build mit `ENOENT … dbneoscreensans-*.woff2` ab.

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
