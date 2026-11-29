import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  VERSION,
  EDITIONS,
  createHeader,
  assertStatisticsBundle,
} from "../scripts/edition-build.mjs";
import { compile } from "../src/core/datastore.js";
import { createPagination } from "../src/ui/tables.js";
import { createStatusViews } from "../src/ui/views/status.js";
import { createExtensionViews } from "../src/ui/views/extensions.js";
import { selectedExtensions } from "../src/modules/statistics.js";
import { startApp } from "../src/app.js";

const buildings = [
  {
    id: 1,
    caption: "Leitstelle",
    building_type: 7,
    enabled: true,
    generate_own_missions: false,
  },
  {
    id: 2,
    caption: "Wache A",
    building_type: 0,
    enabled: true,
    leitstelle_building_id: 1,
    extensions: [
      { type_id: 1, caption: "Ausbau", available: true, enabled: true },
    ],
  },
  {
    id: 3,
    caption: "Wache B",
    building_type: 0,
    enabled: false,
    small_building: true,
  },
];
const vehicles = [
  { id: 10, caption: "LF 10", building_id: 2, vehicle_type: 4, fms_real: 2 },
];
const bm = {
  0: { caption: "Feuerwache", extensions: [{ caption: "Ausbau" }] },
  7: { caption: "Leitstelle" },
};
const vm = { 4: { caption: "LF" } };
function fixture() {
  const state = {
    data: compile(buildings, vehicles, bm, vm),
    search: "",
    page: 0,
    center: "all",
    buildingCenter: "all",
    buildingStatus: "all",
    buildingSize: "all",
    detailStatus: "all",
    detailSort: "name",
    detail: { kind: "building", id: "fire", name: "Feuerwachen" },
    openE: new Set(["org:Feuerwehr", "family:Feuerwehr::fire"]),
    pending: null,
  };
  const common = {
    state,
    readOnly: true,
    pageRows: createPagination(state).pageRows,
    render: () => {},
    clearSearch: () => {},
    actionManager: { singleBusy: false },
    statusState: {},
    stationFilters: {},
    $: () => null,
  };
  const status = createStatusViews(common);
  const ext = createExtensionViews({
    ...common,
    detailFilters: status.detailFilters,
  });
  return { state, status, ext };
}
const root = fileURLToPath(new URL("../", import.meta.url));
async function graph(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  if (entry.endsWith(".css")) return seen;
  const source = await readFile(resolve(root, entry), "utf8");
  for (const match of source.matchAll(
    /(?:\bfrom\s+|\bimport\s+)["'](\.[^"']+)["']/g,
  )) {
    await graph(
      relative(root, resolve(root, dirname(entry), match[1])).replaceAll(
        "\\",
        "/",
      ),
      seen,
    );
  }
  return seen;
}

test("Editionen: Management-Identität bleibt erhalten; Statistik hat keine Speicher-Grants", async () => {
  const original = await readFile(
    new URL("../src/userscript-header.txt", import.meta.url),
    "utf8",
  );
  const m = createHeader(original, "management"),
    s = createHeader(original, "statistics");
  assert.match(m, /^\/\/ @name\s+LSS Verwaltungs-Dashboard \(Entwicklung\)$/m);
  assert.match(m, /^\/\/ @namespace\s+local\.lss\.dashboard\.dev$/m);
  assert.match(m, /GM_setValue/);
  assert.match(m, /GM_getValue/);
  assert.match(
    s,
    /^\/\/ @namespace\s+local\.lss\.dashboard\.statistics\.dev$/m,
  );
  assert.match(s, /GM_xmlhttpRequest/);
  assert.doesNotMatch(s, /GM_(?:getValue|setValue)/);
  for (const h of [m, s]) {
    assert.ok(h.includes(`@version      ${VERSION}`));
    assert.doesNotMatch(h, /@(?:updateURL|downloadURL)/);
    assert.match(h, /==UserScript==/);
  }
});
test("Editionen: tatsächlicher Quell-Abhängigkeitsbaum trennt Verwaltungs- und Lesemodule", async () => {
  const s = await graph("src/entries/statistics.js"),
    m = await graph("src/entries/management.js");
  assertStatisticsBundle(
    { inputs: Object.fromEntries([...s].map((x) => [x, {}])), outputs: {} },
    "",
  );
  for (const x of [
    "core/api-writes.js",
    "core/storage.js",
    "services/action-manager.js",
    "modules/personnel.js",
    "modules/trailers.js",
    "modules/extensions.js",
    "modules/building-manager.js",
    "modules/vehicle-manager.js",
  ]) {
    assert.ok(m.has("src/" + x), x);
    assert.ok(!s.has("src/" + x), x);
  }
  for (const x of [
    "app.js",
    "core/api.js",
    "core/datastore.js",
    "modules/statistics.js",
    "services/export.js",
    "ui/views/status.js",
    "ui/views/extensions.js",
  ]) {
    assert.ok(m.has("src/" + x) && s.has("src/" + x), x);
  }
});
test("Editionen: Build-Prüfung blockiert unerlaubte Eingänge, Symbole und externe Importe", () => {
  const inputs = { "src/entries/statistics.js": {}, "src/core/api.js": {} };
  assert.throws(
    () =>
      assertStatisticsBundle(
        { inputs: { ...inputs, "src/core/api-writes.js": {} }, outputs: {} },
        "",
      ),
    /unerlaubtes Modul/,
  );
  assert.throws(
    () =>
      assertStatisticsBundle({ inputs, outputs: {} }, 'GM_setValue("x", 1)'),
    /Schreibschnittstelle/,
  );
  assert.throws(
    () =>
      assertStatisticsBundle(
        { inputs, outputs: { bundle: { imports: [{ path: "external" }] } } },
        "",
      ),
    /Laufzeitimporte/,
  );
});
test("Statistik-UI: Gebäudedetails mit Filtern und Status, ohne Aktionen", () => {
  const { state, status } = fixture();
  let html = status.buildingTypeDetail();
  assert.match(html, /Wache A/);
  assert.match(html, /Wache B/);
  assert.match(html, /Inaktiv/);
  assert.doesNotMatch(
    html,
    /data-building-bulk|data-status-action|Änderungen bestätigen|<th[^>]*>\s*Aktion\s*</,
  );
  state.buildingSize = "small";
  html = status.buildingTypeDetail();
  assert.doesNotMatch(html, /Wache A/);
  assert.match(html, /Wache B/);
  assert.equal(status.statusButton("building", "2", "Wache", true), "Aktiv");
  assert.equal(status.statusButton("own", "1", "Leitstelle", false), "Inaktiv");
  assert.equal(
    status.statusButton("building", "2", "Wache", null),
    "Unbekannt",
  );
  // Keine Schreib-Ereignisse werden registriert, selbst wenn fremde Buttons existieren.
  status.bindBuildingActions({
    querySelector: () => null,
    querySelectorAll: () => {
      throw Error("Schreibbuttons gesucht");
    },
  });
});
test("Statistik-UI: Erweiterungsübersicht und Detailansicht ohne Umschaltmöglichkeiten", () => {
  const { state, ext } = fixture();
  const ex = selectedExtensions(state.data, "all")[0];
  let html = ext.extOverview();
  assert.match(html, /Ausbau/);
  assert.match(html, /1 \/ 1/);
  assert.doesNotMatch(html, /data-row-bulk|<th[^>]*>\s*Aktionen\s*</);
  state.detail = { kind: "extension", id: ex.key };
  html = ext.extDetail();
  assert.match(html, /Wache A/);
  assert.match(html, /Aktiv/);
  assert.match(html, /lssstat-detail-status/);
  assert.doesNotMatch(html, /data-bulk|data-single|<th[^>]*>\s*Aktion\s*</);
  assert.equal(ext.writeDialog(), "");
  const queried = [];
  ext.bindExtensions({
    querySelectorAll: (s) => {
      queried.push(s);
      return [];
    },
    querySelector: () => null,
  });
  assert.deepEqual(queried, ["[data-expand]", "[data-extension]"]);
});
test("Statistik-App: Start und Laden ohne Speicherrechte; sechs Tabs; ausschließlich Leseendpunkte", async (t) => {
  const selectors = new Map(),
    calls = [];
  function el() {
    return {
      style: {},
      dataset: {},
      children: [],
      innerHTML: "",
      classList: {
        add() {},
        contains() {
          return false;
        },
      },
      append(e) {
        this.children.push(e);
      },
      setAttribute() {},
      addEventListener() {},
      querySelectorAll() {
        return [];
      },
      querySelector() {
        return null;
      },
    };
  }
  const win = {};
  win.top = win;
  win.self = win;
  const nav = el();
  nav.querySelectorAll = () =>
    [...nav.innerHTML.matchAll(/data-tab="([^"]+)"/g)].map((m) => ({
      dataset: { tab: m[1] },
    }));
  selectors.set(".tabs", nav);
  selectors.set("#lssstat-content", el());
  const doc = {
    head: el(),
    body: el(),
    getElementById: () => null,
    querySelector: () => null,
    addEventListener() {},
    createElement(tag) {
      const e = el();
      if (tag === "section")
        e.querySelector = (s) => {
          if (!selectors.has(s)) selectors.set(s, el());
          return selectors.get(s);
        };
      return e;
    },
  };
  const globals = {
    window: win,
    document: doc,
    MutationObserver: class {
      observe() {}
    },
    location: { origin: "https://www.leitstellenspiel.de" },
    GM_getValue: () => {
      throw Error("Speicherzugriff");
    },
    GM_setValue: () => {
      throw Error("Speicherzugriff");
    },
    GM_xmlhttpRequest: (opts) => {
      calls.push([opts.method, opts.url]);
      opts.onload({
        status: 200,
        responseText: JSON.stringify(opts.url.endsWith("buildings") ? bm : vm),
      });
    },
    fetch: async (url, opts) => {
      calls.push([opts.method ?? "GET", url]);
      return {
        ok: true,
        json: async () => (url.includes("buildings") ? buildings : vehicles),
      };
    },
  };
  const old = new Map();
  for (const [k, v] of Object.entries(globals)) {
    old.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
    Object.defineProperty(globalThis, k, {
      configurable: true,
      writable: true,
      value: v,
    });
  }
  t.after(() => {
    for (const [k, v] of old)
      if (v) Object.defineProperty(globalThis, k, v);
      else delete globalThis[k];
  });
  startApp({ css: "" });
  assert.deepEqual(
    [...nav.innerHTML.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]),
    [
      "overview",
      "buildingtypes",
      "vehicletypes",
      "extensions",
      "stations",
      "centers",
    ],
  );
  assert.match(doc.body.children.at(-1).innerHTML, /nur lesend/);
  await selectors.get("#lssstat-load").onclick();
  assert.match(
    selectors.get("#lssstat-progress").textContent,
    /Fertig: 3 Gebäude, 1 Fahrzeuge/,
  );
  assert.match(
    selectors.get("#lssstat-content").innerHTML,
    /Gebäude nach Organisation/,
  );
  assert.deepEqual(calls, [
    ["GET", "https://api.lss-manager.de/de_DE/buildings"],
    ["GET", "https://api.lss-manager.de/de_DE/vehicles"],
    ["GET", "/api/v2/buildings?limit=4000"],
    ["GET", "/api/v2/vehicles?limit=4000&include_image_url=false"],
  ]);
});

test("Release: endgültige Namen, getrennte Identitäten und eindeutige neue Update-Pfade", async () => {
  const original = await readFile(
    new URL("../src/userscript-header.txt", import.meta.url),
    "utf8",
  );
  for (const edition of ["management", "statistics"]) {
    const info = EDITIONS[edition];
    const header = createHeader(original, edition, {
      release: true,
      version: "3.0.0",
    });
    assert.ok(header.includes(`// @name         ${info.name}\n`));
    assert.ok(header.includes(`// @namespace    ${info.namespace}\n`));
    const url = `https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/${info.filename}`;
    assert.ok(header.includes(`// @updateURL    ${url}\n`));
    assert.ok(header.includes(`// @downloadURL  ${url}\n`));
    assert.equal((header.match(/@updateURL/g) || []).length, 1);
    assert.equal((header.match(/@downloadURL/g) || []).length, 1);
    if (edition === "statistics")
      assert.doesNotMatch(header, /GM_(?:getValue|setValue)/);
    else assert.match(header, /GM_setValue/);
  }
  const management = createHeader(original, "management", {
    release: true,
    version: "3.0.0",
  });
  assert.match(management, /^\/\/ @name\s+LSS Verwaltungs-Dashboard$/m);
  assert.match(management, /^\/\/ @namespace\s+local\.lss\.statistics$/m);
  assert.equal(
    EDITIONS.management.filename,
    "userscripts/LSS-Verwaltungs-Dashboard.user.js",
  );
  assert.equal(
    EDITIONS.statistics.filename,
    "userscripts/LSS-Statistik-Dashboard.user.js",
  );
  assert.notEqual(EDITIONS.management.filename, EDITIONS.statistics.filename);
  assert.notEqual(
    EDITIONS.statistics.filename,
    "LSS-Statistik-Dashboard.user.js",
  );
  assert.notEqual(EDITIONS.management.namespace, EDITIONS.statistics.namespace);
});
test("Release: Vorabversionen dürfen keine produktiven Update-URLs bekommen", async () => {
  const original = await readFile(
    new URL("../src/userscript-header.txt", import.meta.url),
    "utf8",
  );
  assert.throws(
    () =>
      createHeader(original, "management", {
        release: true,
        version: "3.0.0-rc.1",
      }),
    /stabile Versionsnummer/,
  );
  assert.throws(
    () =>
      createHeader(original, "statistics", {
        release: true,
        version: "3.0.0-dev.12",
      }),
    /stabile Versionsnummer/,
  );
});
test("Build: Versionsnummer entspricht package.json", async () => {
  const pkg = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.equal(VERSION, pkg.version);
});
