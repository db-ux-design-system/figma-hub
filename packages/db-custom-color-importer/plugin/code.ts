import { AnalyzeMessage, ImportMessage } from "./types";
import { MESSAGES } from "./config";
import { handleAnalyze, handleImport } from "./utils/variables";
import { findFoundation } from "./utils/collections";
import { log } from "./utils/logger";

figma.showUI(__html__, { width: 520, height: 640 });

const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : String(e);

figma.ui.onmessage = async (
  msg: { type: string } & Record<string, unknown>,
) => {
  if (msg.type === "close") {
    figma.closePlugin();
    return;
  }

  if (msg.type === "analyze") {
    try {
      const { data, fileName } = msg as unknown as AnalyzeMessage;
      const analysis = await handleAnalyze(data);
      figma.ui.postMessage({ type: "analysis", ...analysis, fileName });
    } catch (e) {
      log.error("Analyze failed", e, "onmessage");
      figma.ui.postMessage({ type: "error", message: errorMessage(e) });
    }
    return;
  }

  if (msg.type === "import") {
    try {
      const result = await handleImport(msg as unknown as ImportMessage);
      figma.notify(MESSAGES.SUCCESS_SYNCED);
      figma.ui.postMessage({
        type: "import-done",
        result,
        foundation: await findFoundation(),
      });
    } catch (e) {
      log.error("Import failed", e, "onmessage");
      figma.notify(MESSAGES.ERROR_PREFIX + errorMessage(e), { error: true });
      figma.ui.postMessage({ type: "error", message: errorMessage(e) });
    }
  }
};
