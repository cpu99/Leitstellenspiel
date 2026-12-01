import { readFileSync } from "node:fs";

// Build-Metadaten und überprüfbare Grenze zwischen den Editionen.
export const VERSION = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;
const BASE_URL =
  "https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/";
export const EDITIONS = {
  management: {
    name: "LSS Verwaltungs-Dashboard",
    namespace: "local.lss.statistics",
    devName: "LSS Verwaltungs-Dashboard (Entwicklung)",
    devNamespace: "local.lss.dashboard.dev",
    filename: "userscripts/LSS-Verwaltungs-Dashboard.user.js",
  },
  statistics: {
    name: "LSS Statistik-Dashboard",
    namespace: "local.lss.statistics.readonly",
    devName: "LSS Statistik-Dashboard (Entwicklung, nur lesend)",
    devNamespace: "local.lss.dashboard.statistics.dev",
    filename: "userscripts/LSS-Statistik-Dashboard.user.js",
  },
};

export function createHeader(
  original,
  edition,
  { release = false, version = VERSION } = {},
) {
  const info = EDITIONS[edition];
  if (!info) throw Error(`Unbekannte Edition: ${edition}`);
  if (release && !/^\d+\.\d+\.\d+$/.test(version)) {
    throw Error("Release-Build erfordert eine stabile Versionsnummer");
  }
  let header = original
    .replace(/\r\n?/g, "\n")
    .replace(
      /^\/\/\s+@name[ \t]+.*$/m,
      `// @name         ${release ? info.name : info.devName}`,
    )
    .replace(/^\/\/\s+@version[ \t]+.*$/m, `// @version      ${version}`)
    .replace(
      /^\/\/\s+@namespace[ \t]+.*$/m,
      `// @namespace    ${release ? info.namespace : info.devNamespace}`,
    )
    .replace(/^\/\/[ \t]+@(updateURL|downloadURL)[ \t]+.*(?:\r?\n|$)/gm, "");
  if (edition === "statistics") {
    header = header
      .replace(
        /^\/\/\s+@description[ \t]+.*$/m,
        "// @description  Nur lesende Gebäude- und Fahrzeugstatistiken, Erweiterungsübersicht, Filter, Diagramme und CSV-Export",
      )
      .replace(
        /^\/\/[ \t]+@grant[ \t]+GM_(getValue|setValue)[ \t]*(?:\r?\n|$)/gm,
        "",
      );
  }
  if (release) {
    const url = BASE_URL + info.filename;
    header = header.replace(
      /^\/\/ ==\/UserScript==[ \t]*$/m,
      `// @updateURL    ${url}\n// @downloadURL  ${url}\n// ==/UserScript==`,
    );
  }
  return header.trimEnd();
}

// Fail closed: neue Module müssen für den lesenden Build bewusst freigegeben werden.
const STATISTICS_INPUTS = new Set([
  "src/entries/statistics.js",
  "src/app.js",
  "src/core/api.js",
  "src/core/config.js",
  "src/core/datastore.js",
  "src/core/building-data.js",
  "src/core/vehicle-data.js",
  "src/core/utils.js",
  "src/modules/statistics.js",
  "src/services/export.js",
  "src/ui/styles.css",
  "src/ui/shell.js",
  "src/ui/tables.js",
  "src/ui/filters.js",
  "src/ui/action-log.js",
  "src/ui/charts.js",
  "src/ui/views/statistics.js",
  "src/ui/views/status.js",
  "src/ui/views/extensions.js",
  "src/core/sorting.js",
  "src/ui/sort-definitions.js",
]);

export function assertStatisticsBundle(metafile, code) {
  const inputs = Object.keys(metafile.inputs).map((path) =>
    path.replaceAll("\\", "/"),
  );
  if (
    !inputs.includes("src/entries/statistics.js") ||
    !inputs.includes("src/core/api.js")
  ) {
    throw Error("Statistik-Build: erwartete Eingänge fehlen");
  }
  for (const path of inputs) {
    if (!STATISTICS_INPUTS.has(path))
      throw Error(`Statistik-Build: unerlaubtes Modul ${path}`);
  }
  // Zusätzliche Kontrolle auf bekannte Schreibschnittstellen und Speicherberechtigungen.
  if (
    /\b(?:GM_setValue|GM_getValue|requestExtensionToggle|requestBuildingToggle|requestVehicleStatus|personnelWriteTarget|personnelWritePhase|requestPersonnelAuto|submitBuildingField|trailerWrite|requestSmallUpgrade|requestVehiclePurchase|requestExtensionPurchase|requestLevelPurchase|readPurchaseCredits|executeCreditPurchase)\b/.test(
      code,
    )
  ) {
    throw Error(
      "Statistik-Build: unerlaubte Schreibschnittstelle oder Speicherberechtigung",
    );
  }
  for (const output of Object.values(metafile.outputs)) {
    if (output.imports?.length)
      throw Error(
        "Statistik-Build: externe Laufzeitimporte sind nicht erlaubt",
      );
  }
}
