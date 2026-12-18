import React, { useEffect, useState } from "react";
import {
  DBButton,
  DBCheckbox,
  DBInfotext,
  DBInput,
  DBLink,
  DBNotification,
  DBStack,
} from "@db-ux/react-core-components";
import { findThemeFile, isZip, readZip } from "./utils/zip";

interface FoundationInfo {
  themePrefix: string;
  collections: string[];
  families: string[];
}

interface FamilySummary {
  name: string;
  isCustom: boolean;
}

interface ImportResult {
  created: number;
  updated: number;
  migrated: number;
  remapped: string[];
  addedFamilies: string[];
  updatedFamilies: string[];
  collections: string[];
  warnings: string[];
}

interface PlanGroup {
  title: string;
  count: number;
  examples: string[];
}

interface ImportPlan {
  remapped: number;
  changes: PlanGroup[];
  baseColors: PlanGroup[];
}

type Feedback =
  | { kind: "success"; result: ImportResult }
  | { kind: "error"; message: string };

const THEME_BUILDER_URL =
  "https://design-system.deutschebahn.com/theme-builder/";

/** Release note that describes the color changes of the current Theme Builder. */
const RELEASE_NOTE_URL =
  "https://design-system.deutschebahn.com/documentation/releases/release-notes#core-v6-8-0";

type ExportFormat = "theme-tokens" | "legacy-custom-colors";

/** What the optimized Theme Builder changed, used in the warning and the result. */
const OPTIMIZED_THEME_BUILDER =
  "more harmonious palettes and optimized vibrant colors";

function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <DBLink
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      content="external"
    >
      {children}
    </DBLink>
  );
}

const themeBuilderLink = (
  <ExternalLink href={THEME_BUILDER_URL}>DB UX Theme Builder</ExternalLink>
);
const releaseNoteLink = (
  <ExternalLink href={RELEASE_NOTE_URL}>Release notes Core v6.8.0</ExternalLink>
);

function ReleaseNoteHint({ optimized = false }: { optimized?: boolean }) {
  return (
    <div style={{ inlineSize: "100%" }}>
      <DBNotification
        semantic="informational"
        variant="standalone"
        linkVariant="block"
        link={releaseNoteLink}
      >
        {optimized && "The colors now follow the optimized Theme Builder. "}
        All color changes are described in the release notes of Core v6.8.0.
      </DBNotification>
    </div>
  );
}

function LegacyExportHint() {
  return (
    <div style={{ inlineSize: "100%" }}>
      <DBNotification
        semantic="informational"
        variant="standalone"
        headline="Update recommended"
        linkVariant="block"
        link={themeBuilderLink}
      >
        This file comes from the previous Theme Builder. Update your theme in
        the current Theme Builder and import its new export:{" "}
        {OPTIMIZED_THEME_BUILDER}.
      </DBNotification>
    </div>
  );
}

const post = (pluginMessage: Record<string, unknown>) =>
  parent.postMessage({ pluginMessage }, "*");

const sanitizePrefix = (value: string) =>
  value.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase();

/**
 * Common prefix of the color family names, e.g. "dibe" for
 * "dibe-br-color-01" and "dibe-behandlung-bg". Null if they differ.
 */
function extractPrefixFromFamilies(names: string[]): string | null {
  const prefixes = names
    .map((name) => name.match(/^([a-zA-Z0-9]+)-/)?.[1]?.toLowerCase())
    .filter((p): p is string => !!p);
  if (prefixes.length === 0 || prefixes.length !== names.length) return null;
  return prefixes.every((p) => p === prefixes[0]) ? prefixes[0] : null;
}

/** Theme prefix from legacy export file names, e.g. "DB-RITheme-figma.json" -> "ri". */
function extractPrefixFromFilename(filename: string): string {
  const nameWithoutExt = filename
    .split(/[/›]/)
    .pop()!
    .trim()
    .replace(/\.(json|zip)$/i, "");
  const knownPrefixes = ["DB", "Whitelabel", "S-Bahn", "sab"];
  const withKnownPrefix = nameWithoutExt.match(
    new RegExp(`^(${knownPrefixes.join("|")})[-\\s]+(.+?)Theme-figma`, "i"),
  );
  const direct = nameWithoutExt.match(/^(.+?)Theme-figma/i);
  const prefix = withKnownPrefix?.[2] ?? direct?.[1] ?? "";
  return prefix.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

/** Returns the JSON text and its file name, from a .json file or a Theme Builder .zip download. */
async function readThemeFile(file: File) {
  const buffer = await file.arrayBuffer();
  if (!isZip(buffer)) {
    return { text: new TextDecoder().decode(buffer), name: file.name };
  }
  const entry = findThemeFile(readZip(buffer));
  if (!entry) {
    throw new Error(
      "No theme.tokens.json found in the ZIP file. Please select the download from the Theme Builder.",
    );
  }
  return { text: await entry.read(), name: `${file.name} › ${entry.name}` };
}

function FamilyList({ title, names }: { title: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <section className="flex flex-col gap-fix-2xs">
      <h2 className="text-sm font-bold">
        {title} ({names.length})
      </h2>
      <ul className="list-disc ml-fix-md text-sm">
        {names.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </section>
  );
}

function ResultView({
  result,
  format,
  onImportAnother,
  onClose,
}: {
  result: ImportResult;
  format?: ExportFormat;
  onImportAnother: () => void;
  onClose: () => void;
}) {
  const unchanged =
    result.created === 0 && result.updated === 0 && result.migrated === 0;
  return (
    <DBStack gap="medium">
      <div style={{ inlineSize: "100%" }}>
        <DBNotification
          semantic="successful"
          variant="standalone"
          headline="Import complete"
          ariaLive="polite"
        >
          {unchanged
            ? "All variables are already up to date."
            : `${result.collections.join(", ")} have been updated.`}
        </DBNotification>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-fix-md gap-y-fix-2xs text-sm">
        <dt>Variables created</dt>
        <dd className="font-bold">{result.created}</dd>
        <dt>Variables updated</dt>
        <dd className="font-bold">{result.updated}</dd>
        {result.migrated > 0 && (
          <>
            <dt>Migrated to new naming</dt>
            <dd className="font-bold">{result.migrated}</dd>
          </>
        )}
        {result.remapped.length > 0 && (
          <>
            <dt>Re-pointed to the new mapping</dt>
            <dd className="font-bold">{result.remapped.length}</dd>
          </>
        )}
      </dl>

      <FamilyList title="Added" names={result.addedFamilies} />
      <FamilyList title="Updated" names={result.updatedFamilies} />
      {result.remapped.length > 0 && (
        <ReleaseNoteHint optimized={format === "theme-tokens"} />
      )}
      {format === "legacy-custom-colors" && <LegacyExportHint />}

      {result.warnings.length > 0 && (
        <section className="flex flex-col gap-fix-xs">
          <h2 className="text-sm font-bold">
            Warnings ({result.warnings.length})
          </h2>
          {result.warnings.map((w) => (
            <DBInfotext key={w} semantic="warning" size="small">
              {w}
            </DBInfotext>
          ))}
        </section>
      )}

      <div className="flex gap-fix-sm">
        <DBButton icon="upload" variant="brand" onClick={onImportAnother}>
          Import another file
        </DBButton>
        <DBButton variant="ghost" onClick={onClose}>
          Close
        </DBButton>
      </div>
    </DBStack>
  );
}

function PlanGroupList({ groups }: { groups: PlanGroup[] }) {
  return (
    <ul className="list-disc ml-fix-md text-sm flex flex-col gap-fix-2xs">
      {groups.map((g) => (
        <li key={g.title}>
          {g.title} ({g.count})
        </li>
      ))}
    </ul>
  );
}

function PlanWarning({
  plan,
  format,
  onConfirm,
  onCancel,
}: {
  plan: ImportPlan;
  format?: ExportFormat;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <DBStack gap="medium">
      <div style={{ inlineSize: "100%" }}>
        <DBNotification
          semantic="warning"
          variant="standalone"
          headline="The color structure of this file differs"
          ariaLive="polite"
        >
          The custom colors in this file come from an earlier import.{" "}
          {format === "theme-tokens"
            ? `The selected file was created with the optimized Theme Builder: ${OPTIMIZED_THEME_BUILDER}. The import adapts the existing colors to it.`
            : "The import adapts them to the selected file."}{" "}
          Nothing has been changed yet.
        </DBNotification>
      </div>

      <section className="flex flex-col gap-fix-xs">
        <h2 className="text-sm font-bold">What changes</h2>
        <PlanGroupList groups={[...plan.changes, ...plan.baseColors]} />
      </section>

      <ReleaseNoteHint />
      {format === "legacy-custom-colors" && <LegacyExportHint />}

      <DBInfotext semantic="warning" size="small">
        Variable IDs are kept and nothing is deleted. Elements bound to these
        variables visibly change their colors.
      </DBInfotext>

      <div className="flex gap-fix-sm">
        <DBButton icon="upload" variant="brand" onClick={onConfirm}>
          Import anyway
        </DBButton>
        <DBButton variant="ghost" onClick={onCancel}>
          Cancel
        </DBButton>
      </div>
    </DBStack>
  );
}

function App() {
  const [data, setData] = useState<unknown>(null);
  const [source, setSource] = useState("");
  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [foundation, setFoundation] = useState<FoundationInfo | undefined>();
  const [themePrefix, setThemePrefix] = useState("");
  const [deleteMissing, setDeleteMissing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [format, setFormat] = useState<ExportFormat | undefined>();

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data?.pluginMessage;
      if (!msg) return;
      switch (msg.type) {
        case "analysis": {
          const list: FamilySummary[] = msg.families;
          const custom = list.map((f) => f.name);
          setFamilies(list);
          setFormat(msg.format);
          setSelected(custom);
          setFoundation(msg.foundation);
          setThemePrefix(
            msg.foundation?.themePrefix ??
              (extractPrefixFromFilename(msg.fileName ?? "") ||
                extractPrefixFromFamilies(custom) ||
                ""),
          );
          setIsProcessing(false);
          break;
        }
        case "confirm-import":
          setPlan(msg.plan);
          setIsProcessing(false);
          window.scrollTo({ top: 0 });
          break;
        case "import-done":
          setFeedback({ kind: "success", result: msg.result });
          window.scrollTo({ top: 0 });
          setFoundation(msg.foundation);
          setIsProcessing(false);
          setDeleteMissing(false);
          break;
        case "error":
          setFeedback({ kind: "error", message: msg.message });
          setIsProcessing(false);
          window.scrollTo({ top: 0 });
          break;
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Existing collections are reused, so their prefix is fixed.
  const prefixLocked = !!foundation && !deleteMissing;
  const effectiveThemePrefix = prefixLocked
    ? foundation!.themePrefix
    : sanitizePrefix(themePrefix);
  const variablePrefix =
    extractPrefixFromFamilies(selected) ?? effectiveThemePrefix;
  const groupingExample = selected.find((name) =>
    name.toLowerCase().startsWith(`${variablePrefix}-`),
  );

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    setFeedback(null);
    setData(null);
    setSource("");
    setFamilies([]);
    setFormat(undefined);
    setSelected([]);
    if (!file) return;

    let theme: { text: string; name: string };
    try {
      theme = await readThemeFile(file);
    } catch (e) {
      setFeedback({
        kind: "error",
        message: e instanceof Error ? e.message : "Error reading file.",
      });
      return;
    }

    try {
      const parsed = JSON.parse(theme.text);
      setData(parsed);
      setSource(theme.name);
      setIsProcessing(true);
      post({ type: "analyze", data: parsed, fileName: theme.name });
    } catch {
      setFeedback({
        kind: "error",
        message: `"${theme.name}" does not appear to be a valid JSON.`,
      });
    }
  };

  const toggleFamily = (name: string, checked: boolean) =>
    setSelected((prev) =>
      checked ? [...prev, name] : prev.filter((n) => n !== name),
    );

  // Without confirmation the plugin first checks the structure of the file
  // and answers with "confirm-import" if it differs.
  const handleImport = (confirmed = false) => {
    setFeedback(null);
    setPlan(null);
    setIsProcessing(true);
    post({
      type: "import",
      data,
      families: selected,
      themePrefix: effectiveThemePrefix,
      variablePrefix,
      deleteMissing,
      confirmed,
    });
  };

  const resetFile = () => {
    setData(null);
    setSource("");
    setFamilies([]);
    setFormat(undefined);
    setSelected([]);
    setFeedback(null);
    setDeleteMissing(false);
    setPlan(null);
    setInputKey((k) => k + 1);
  };

  const result = feedback?.kind === "success" ? feedback.result : null;

  const canImport =
    !!data &&
    selected.length > 0 &&
    !isProcessing &&
    effectiveThemePrefix.length > 0;

  return (
    <div className="w-full p-fix-md flex flex-col gap-fix-md overflow-visible">
      {/*
        Warm-up: the DBNotification (a DB web component using `inline-size:
        inherit`) mislays out on its very first mount in this embedded plugin
        iframe — its content is pushed to the side until a later render.
        Mounting one hidden-but-laid-out instance on app start "warms up" the
        component so the real notification renders correctly on the first import.
      */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          insetInlineStart: 0,
          inlineSize: "100%",
          visibility: "hidden",
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <DBNotification semantic="informational" variant="standalone">
          warm-up
        </DBNotification>
      </div>

      <header>
        <h1 className="text-2xl">DB Custom Color Importer</h1>
        {!isProcessing && !result && !plan && (
          <p className="text-sm">
            Select the ZIP download of the{" "}
            <a
              href={THEME_BUILDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              DB UX Theme Builder
            </a>{" "}
            or the <code>theme.tokens.json</code> from it. Older exports (
            <code>*-figma-custom-colors.json</code>) are still supported.
          </p>
        )}
      </header>

      {isProcessing ? (
        <div style={{ inlineSize: "100%" }}>
          <DBNotification
            semantic="informational"
            variant="standalone"
            headline="Processing …"
            ariaLive="polite"
          >
            {data
              ? "Importing color variables. This may take a moment."
              : "Reading file …"}
          </DBNotification>
        </div>
      ) : plan ? (
        <PlanWarning
          plan={plan}
          format={format}
          onConfirm={() => handleImport(true)}
          onCancel={() => setPlan(null)}
        />
      ) : result ? (
        <ResultView
          result={result}
          format={format}
          onImportAnother={resetFile}
          onClose={() => post({ type: "close" })}
        />
      ) : (
        <DBStack gap="medium">
          {feedback?.kind === "error" && (
            <div aria-live="assertive">
              <DBInfotext semantic="critical">{feedback.message}</DBInfotext>
            </div>
          )}
          <DBInput
            key={inputKey}
            type="file"
            onChange={handleFileChange}
            label="Theme Builder file (.zip or .json)"
          />

          {families.length > 0 && (
            <>
              {source && <p className="text-sm">Imported from: {source}</p>}
              {format === "legacy-custom-colors" && <LegacyExportHint />}

              {prefixLocked ? (
                <DBInfotext semantic="informational">
                  Colors are added to the existing collections{" "}
                  {foundation!.collections.join(", ")} (prefix "
                  {foundation!.themePrefix}").
                </DBInfotext>
              ) : (
                <>
                  <DBInput
                    label="Prefix"
                    value={themePrefix}
                    placeholder="e.g. ri, dibe, db"
                    onInput={(e) =>
                      setThemePrefix((e.target as HTMLInputElement).value)
                    }
                    message={
                      effectiveThemePrefix
                        ? `Creates ${effectiveThemePrefix}-Theme, ${effectiveThemePrefix}-Mode and ${effectiveThemePrefix}-Colors.`
                        : "Used for the collections and the variable groups."
                    }
                    showMessage
                  />
                  {!effectiveThemePrefix && (
                    <DBInfotext semantic="warning" size="small">
                      No prefix found. Recommendation: give your theme a clear
                      name in the{" "}
                      <a
                        href={THEME_BUILDER_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline"
                      >
                        DB UX Theme Builder
                      </a>{" "}
                      (e.g. "RI", "MyProduct") or enter a prefix.
                    </DBInfotext>
                  )}
                </>
              )}

              <fieldset className="flex flex-col gap-fix-xs">
                <legend className="text-sm font-bold mb-fix-xs">
                  Custom colors
                </legend>
                {families.map((f) => {
                  // Family names may differ in case between the file and the library.
                  const exists = foundation?.families.some(
                    (name) => name.toLowerCase() === f.name.toLowerCase(),
                  );
                  return (
                    <DBCheckbox
                      key={f.name}
                      size="small"
                      checked={selected.includes(f.name)}
                      onChange={(e) => toggleFamily(f.name, e.target.checked)}
                    >
                      {f.name}
                      {prefixLocked && (exists ? " (update)" : " (new)")}
                    </DBCheckbox>
                  );
                })}
              </fieldset>

              {groupingExample && (
                <p className="text-sm">
                  Grouping: "{groupingExample}" is organized as "
                  {variablePrefix}/
                  {groupingExample.slice(variablePrefix.length + 1)}".
                </p>
              )}

              <DBCheckbox
                size="small"
                checked={deleteMissing}
                onChange={(e) => setDeleteMissing(e.target.checked)}
              >
                Delete existing color variables
              </DBCheckbox>
              {deleteMissing && foundation && (
                <DBInfotext semantic="warning" size="small">
                  {foundation.collections.join(", ")} are deleted and created
                  again. All variables get new IDs, files using this library
                  lose their color bindings.
                </DBInfotext>
              )}

              <div className="flex gap-fix-sm">
                <DBButton
                  icon="upload"
                  variant="brand"
                  onClick={() => handleImport()}
                  disabled={!canImport}
                >
                  Import variables
                </DBButton>
                <DBButton variant="ghost" onClick={resetFile}>
                  Reset
                </DBButton>
              </div>
            </>
          )}
        </DBStack>
      )}
    </div>
  );
}

export default App;
