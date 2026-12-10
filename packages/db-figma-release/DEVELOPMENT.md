# DB Figma Release: Entwicklung und Verteilung

Stand: 10.12.2026, Branch `feat--db-figma-migrate--db-figma-release` (PR #577, Draft, zusammen mit DB Figma Migrate).

- Internes Plugin, nicht in Figma veröffentlicht (Platzhalter-ID `0000000000000000000`).
- Funktionsumfang (Stamping, Changelog): siehe `README.md`

## Stand

- Der Quellcode existiert nur auf diesem Branch, nicht auf `main`.
- Verteilung im Team über einen geteilten, lokal synchronisierten Team-Ordner (siehe „Update verteilen").
- CI schlägt im Job `init` fehl (letzter Lauf 20.05.2026). Ursache: In der Root-`package-lock.json` fehlen die Workspaces `@db-ux/figma-release`, `db-figma-release-code` und `db-figma-release-ui`, deshalb bricht `npm ci` ab. Ein lokales `npm install` ergänzt sie und ändert dabei die Lockfile.
- Build läuft lokal durch.
- Keine automatisierten Tests.

## Offen

- [ ] Branch auf aktuellen `main` bringen, `npm install` im Repo-Root ausführen und die aktualisierte `package-lock.json` committen, damit CI läuft.
- [ ] Entscheiden, ob Release und Migrate gemeinsam oder getrennt in PRs landen.
- [ ] `scripts/README.md` beschreibt einen Zielordner als CLI-Argument. `scripts/export-plugins.mjs` wertet ihn nicht aus, ein Pfad würde als Plugin-Name interpretiert. README oder Skript angleichen.
- [ ] Optional: als privates Organisations-Plugin veröffentlichen statt über den Team-Ordner zu verteilen. Organisations-Plugins brauchen keinen Figma-Review.

## Entwickeln

```bash
nvm use                         # Node 22
npm install                     # im Repo-Root
npm run dev:db-figma-release    # Watch-Build für Plugin-Code und UI
```

In der Figma-Desktop-App: Plugins → Development → Import plugin from manifest… → `packages/db-figma-release/manifest.json`. Nach jeder Änderung baut der Watcher neu, das Plugin in Figma neu starten. Für das Changelog-Modul in den Plugin-Einstellungen einen Figma Personal Access Token hinterlegen. Token und per Share-Link ergänzte Libraries speichert das Plugin pro Person lokal in Figma (`figma.clientStorage`), nicht im Repo oder im Team-Ordner.

## Update verteilen

Figma lädt bei Development-Plugins `dist/index.js` und `dist/index.html` bei jedem Start neu von der Festplatte. Ein Update heißt also: Dateien im Team-Ordner ersetzen.

Team-Ordner: **Design-System SharePoint › Product › DB-Plugins › db-figma-release**

**Einmalig (Maintainer:in)**

- In `.env` den lokalen Pfad zum synchronisierten Team-Ordner als `PLUGIN_EXPORT_DIR` eintragen.

**Update ausrollen (Maintainer:in)**

```bash
git checkout feat--db-figma-migrate--db-figma-release   # bis zum Merge, danach main
git pull
npm install
npm run build:db-figma-release
npm run export-plugins -- db-figma-release
```

Solange die Lockfile nicht repariert ist, ändert `npm install` die `package-lock.json`. Die Änderung nicht versehentlich mit anderen Änderungen committen.

`export-plugins` baut nicht selbst, deshalb vorher bauen. Das Skript kopiert `manifest.json`, `dist/index.js` und `dist/index.html` nach `dist-plugins/db-figma-release/` und, falls `PLUGIN_EXPORT_DIR` existiert, zusätzlich in den Team-Ordner. Im kopierten Manifest wird das Emoji durch 📦 ersetzt, damit die verteilte Version in Figma von der lokalen Dev-Version unterscheidbar ist. Meldet das Skript `SharePoint folder not found`, ist der Ordner nicht synchronisiert und es wurde nur nach `dist-plugins/` exportiert.

Danach im Team kurz Bescheid geben, was sich geändert hat.

**Erstinstallation (Teammitglieder)**

1. Team-Ordner (Design-System SharePoint › Product › DB-Plugins) lokal synchronisieren.
2. Figma-Desktop-App: Plugins → Development → Import plugin from manifest… → `db-figma-release/manifest.json` im Team-Ordner.

**Update (Teammitglieder)**

- Nichts zu tun, sobald der Ordner synchronisiert ist. Plugin in Figma neu starten.
- Neu importieren nur, wenn sich der Pfad zum Team-Ordner geändert hat.
