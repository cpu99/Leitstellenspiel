// ==UserScript==
// @name         LSS Statistik-Dashboard
// @license      MIT
// @version      3.4.1
// @author       cpu99 x ChatGPT
// @icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png
// @description  Nur lesende Gebäude- und Fahrzeugstatistiken, Erweiterungsübersicht, Filter, Diagramme und CSV-Export
// @namespace    local.lss.statistics.readonly
// @match        https://www.leitstellenspiel.de/
// @match        https://leitstellenspiel.de/
// @grant        GM_xmlhttpRequest
// @connect      api.lss-manager.de
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Statistik-Dashboard.user.js
// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Statistik-Dashboard.user.js
// ==/UserScript==

/*
  * ==========================================
  * HINWEISE & HAFTUNGSAUSSCHLUSS
  * ==========================================
  *
  * Dieses Script wurde mithilfe künstlicher Intelligenz
  * (OpenAI ChatGPT) auf Grundlage meiner persönlichen
  * Anforderungen und Prompts erstellt.
  *
  * Es handelt sich um ein privates, inoffizielles
  * Fanprojekt ohne kommerzielle Absichten.
  *
  * Das Script wird ohne Gewähr für Richtigkeit,
  * Vollständigkeit, Aktualität, Zuverlässigkeit
  * oder Funktionsfähigkeit bereitgestellt.
  *
  * Insbesondere können fehlerhafte oder unvollständige
  * Statistiken, technische Probleme und Inkompatibilitäten
  * mit zukünftigen Spielversionen nicht ausgeschlossen werden.
  *
  * Die Nutzung erfolgt auf eigene Verantwortung.
  * Eine Haftung für Schäden oder Nachteile wird,
  * soweit gesetzlich zulässig, ausgeschlossen.
  * Gesetzlich zwingende Haftungsansprüche bleiben unberührt.
  *
  * Es besteht kein Anspruch auf Updates, Fehlerbehebung
  * oder technischen Support.
  *
  * Dieses Script steht in keiner offiziellen Verbindung
  * zu den Betreibern des Leitstellenspiels oder des
  * LSS-Managers und wird von diesen nicht unterstützt.
  *
  * ==========================================
  */
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name2 in all)
      __defProp(target, name2, { get: all[name2], enumerable: true });
  };

  // src/core/utils.js
  var fmt = (n) => Number(n || 0).toLocaleString("de-DE");
  var low = (s) => String(s ?? "").toLocaleLowerCase("de");
  var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
  var inc = (o, k, n = 1) => o[k] = (o[k] || 0) + n;
  var sorted = (o) => Object.entries(o).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de")
  );
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // src/core/building-data.js
  function effectiveBuildingType(station) {
    const typeId = String(station.typeId);
    if (station.small) {
      const smallTypes = {
        "0": "18",
        "2": "20",
        "6": "19"
      };
      return smallTypes[typeId] ?? typeId;
    }
    return typeId;
  }
  function effectiveBuildingName(station) {
    const name2 = station.type;
    if (station.small && !low(name2).includes("kleinwache")) {
      return `${name2} (Kleinwache)`;
    }
    return name2;
  }

  // src/modules/statistics.js
  var statistics_exports = {};
  __export(statistics_exports, {
    buildingTypeMatches: () => buildingTypeMatches,
    centerFilterMatches: () => centerFilterMatches,
    chartData: () => chartData,
    compareStations: () => compareStations,
    createStatisticsCache: () => createStatisticsCache,
    displayStatus: () => displayStatus,
    extGroups: () => extGroups,
    extStatus: () => extStatus,
    familyRows: () => familyRows,
    selectedExtensions: () => selectedExtensions,
    stationFilterMatches: () => stationFilterMatches,
    vehicleRows: () => vehicleRows
  });

  // src/core/config.js
  var MIN_CHART_COUNT = 10;
  var PAGE_LIMIT = 4e3;
  var PAGE_ROWS = 100;
  var COLORS = [
    "#e85b59",
    "#ffb14e",
    "#5b9bff",
    "#53c3af",
    "#ae86e8",
    "#e87eb9",
    "#85b96f",
    "#f2d465",
    "#66c4dc",
    "#f28e60",
    "#bca2f0",
    "#86abca",
    "#dc9d77",
    "#62b5aa",
    "#c9cf74",
    "#d78ea9"
  ];
  var FAMILIES = {
    0: ["fire", "Feuerwachen", "Feuerwehr", 0],
    18: ["fire", "Feuerwachen", "Feuerwehr", 1],
    2: ["rescue", "Rettungswachen", "Rettungsdienst", 0],
    20: ["rescue", "Rettungswachen", "Rettungsdienst", 1],
    6: ["police", "Polizeiwachen", "Polizei", 0],
    19: ["police", "Polizeiwachen", "Polizei", 1]
  };
  var ORGANIZATION_TYPES = {
    // Feuerwehr
    0: "Feuerwehr",
    // Feuerwache
    1: "Feuerwehr",
    // Feuerwehrschule
    18: "Feuerwehr",
    // Feuerwache (Kleinwache)
    // Rettungsdienst und Rettungsorganisationen
    2: "Rettungsdienst",
    // Rettungswache
    3: "Rettungsdienst",
    // Rettungsschule
    4: "Rettungsdienst",
    // Krankenhaus
    5: "Rettungsdienst",
    // Rettungshubschrauber-Station
    12: "Rettungsdienst",
    // Schnelleinsatzgruppe (SEG)
    15: "Rettungsdienst",
    // Wasserrettung
    20: "Rettungsdienst",
    // Rettungswache (Kleinwache)
    21: "Rettungsdienst",
    // Rettungshundestaffel
    25: "Rettungsdienst",
    // Bergrettungswache
    26: "Rettungsdienst",
    // Seenotrettungswache
    27: "Rettungsdienst",
    // Schule für Seefahrt und Seenotrettung
    28: "Rettungsdienst",
    // Hubschrauberstation (Seenotrettung)
    // Polizei
    6: "Polizei",
    // Polizeiwache
    8: "Polizei",
    // Polizeischule
    11: "Polizei",
    // Bereitschaftspolizei
    13: "Polizei",
    // Polizeihubschrauberstation
    16: "Polizei",
    // Verbandszellen
    17: "Polizei",
    // Polizei-Sondereinheiten
    19: "Polizei",
    // Polizeiwache (Kleinwache)
    24: "Polizei",
    // Reiterstaffel
    29: "Polizei",
    // Autobahnpolizei
    // Technisches Hilfswerk
    9: "THW",
    // THW-Ortsverband
    10: "THW",
    // THW-Bundesschule
    // Leitstellen
    7: "Leitstellen",
    // Leitstelle
    // Sonstige Gebäude
    14: "Weitere",
    // Bereitstellungsraum
    22: "Weitere",
    // Großer Gebäudekomplex
    23: "Weitere"
    // Kleiner Gebäudekomplex
  };
  var orgFor = (id) => ORGANIZATION_TYPES[Number(id)] ?? "Weitere";

  // src/modules/statistics.js
  function familyRows(data) {
    return data.families.map((f) => ({
      ...f,
      vehicles: f.normal.vehicles + f.small.vehicles,
      personal: f.normal.personal + f.small.personal,
      active: f.normal.active + f.small.active,
      bought: f.normal.bought + f.small.bought
    })).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, "de")
    );
  }
  function displayStatus(status) {
    const value = Number(status);
    if (value === 6) {
      return "6";
    }
    if ([1, 2, 3, 4, 5, 7, 8, 9].includes(value)) {
      return "2";
    }
    return "Unbekannt";
  }
  function vehicleRows(data) {
    return [...data.vehicleByType].map(([id, vs]) => {
      const buildings = /* @__PURE__ */ new Set();
      let status2 = 0, status6 = 0;
      for (const v of vs) {
        if (data.byBuilding.has(v.buildingId)) buildings.add(v.buildingId);
        const status = displayStatus(v.status);
        if (status === "2") status2++;
        if (status === "6") status6++;
      }
      return {
        id,
        name: vs[0].type,
        count: vs.length,
        status2,
        status6,
        avg: buildings.size ? vs.length / buildings.size : null
      };
    }).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, "de")
    );
  }
  function chartData(data, org, kind) {
    const counts = {};
    const small = {};
    if (kind === "buildingtypes") {
      for (const f of data.families) {
        if (f.org === org) {
          inc(counts, f.name, f.count);
          inc(small, f.name, f.small.count);
        }
      }
    } else {
      for (const v of data.compactVehicles) {
        const st = data.byBuilding.get(
          v.buildingId
        );
        if ((st?.org || "Weitere") === org) {
          inc(counts, v.type);
        }
      }
    }
    const rows = [];
    let other = 0;
    let otherSmall = 0;
    for (const [name2, n] of sorted(counts)) {
      if (n < MIN_CHART_COUNT) {
        other += n;
        otherSmall += small[name2] || 0;
      } else {
        rows.push({
          name: name2,
          n,
          small: small[name2] || 0
        });
      }
    }
    if (other) {
      rows.push({
        name: "Sonstige",
        n: other,
        small: otherSmall
      });
    }
    return rows;
  }
  function selectedExtensions(data, center) {
    return data.extensions.map((ex) => {
      const sites = center === "all" ? ex.sites : ex.sites.filter(
        (s) => s.center === center
      );
      return {
        ...ex,
        sites,
        bought: sites.length,
        active: sites.filter(
          (s) => s.available && s.enabled
        ).length
      };
    }).filter((x) => x.bought);
  }
  function extGroups(data, center) {
    const map = /* @__PURE__ */ new Map();
    for (const ex of selectedExtensions(data, center)) {
      const key = ex.org + "::" + ex.familyKey;
      if (!map.has(key)) {
        map.set(key, {
          key,
          org: ex.org,
          name: ex.familyName,
          items: []
        });
      }
      map.get(key).items.push(ex);
    }
    return [...map.values()].sort(
      (a, b) => a.org.localeCompare(b.org, "de") || a.name.localeCompare(b.name, "de")
    );
  }
  function compareStations(a, b, sort) {
    const byName = () => a.name.localeCompare(b.name, "de", {
      numeric: true
    });
    const byNumber = (x, y, descending = false) => {
      const validX = Number.isFinite(x);
      const validY = Number.isFinite(y);
      if (!validX && !validY) return 0;
      if (!validX) return 1;
      if (!validY) return -1;
      return descending ? y - x : x - y;
    };
    const usableLevel = (s) => s.maxLevel === 0 ? null : s.level;
    const missingLevels = (s) => Number.isFinite(s.level) && Number.isFinite(s.maxLevel) && s.maxLevel > 0 ? Math.max(0, s.maxLevel - s.level) : null;
    let result = 0;
    switch (sort) {
      case "nameAsc":
        return byName();
      case "nameDesc":
        return -byName();
      case "levelAsc":
        result = byNumber(
          usableLevel(a),
          usableLevel(b)
        );
        break;
      case "levelDesc":
        result = byNumber(
          usableLevel(a),
          usableLevel(b),
          true
        );
        break;
      case "missingDesc":
        result = byNumber(
          missingLevels(a),
          missingLevels(b),
          true
        );
        break;
      case "vehiclesAsc":
        result = a.vehicles - b.vehicles;
        break;
      case "personnelAsc":
        result = a.personal - b.personal;
        break;
      case "personnelDesc":
        result = b.personal - a.personal;
        break;
      case "vehiclesDesc":
      default:
        result = b.vehicles - a.vehicles;
        break;
    }
    return result || byName();
  }
  function stationFilterMatches(s, filters) {
    return s.typeId !== "7" && (filters.station === "all" || s.enabled === (filters.station === "active")) && (filters.stationCenter === "all" || s.center === filters.stationCenter) && (filters.stationType === "all" || effectiveBuildingType(s) === filters.stationType);
  }
  function centerFilterMatches(c, filters) {
    return (filters.center === "all" || c.enabled === (filters.center === "active")) && (filters.own === "all" || c.ownMissions === (filters.own === "yes"));
  }
  var extStatus = (s) => !s.available ? "Im Bau" : s.enabled ? "Aktiv" : "Deaktiviert";
  function createStatisticsCache(store) {
    let revision = -1;
    const cache = /* @__PURE__ */ new Map();
    function get(data, key, compute) {
      if (data !== store.data || !Number.isSafeInteger(store.revision)) return compute();
      if (revision !== store.revision) {
        revision = store.revision;
        cache.clear();
      }
      if (!cache.has(key)) cache.set(key, compute());
      return cache.get(key);
    }
    return {
      familyRows: (data) => get(data, "families", () => familyRows(data)),
      vehicleRows: (data) => get(data, "vehicles", () => vehicleRows(data)),
      chartData: (data, org, kind) => get(data, JSON.stringify(["chart", org, kind]), () => chartData(data, org, kind))
    };
  }
  function buildingTypeMatches(state) {
    const id = state.detail?.id;
    const q = low(state.search.trim());
    return state.data.stations.filter(
      (s) => s.familyKey === id && (state.buildingCenter === "all" || s.center === state.buildingCenter) && (state.buildingStatus === "all" || (state.buildingStatus === "active" ? s.enabled === true : s.enabled === false)) && (state.buildingSize === "all" || (state.buildingSize === "small" ? s.small : !s.small)) && (!q || [s.name, s.id, effectiveBuildingName(s), s.org].some((v) => low(v).includes(q)))
    ).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  }

  // src/core/sorting.js
  var collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  var missing = (value) => value == null || value === "" || typeof value === "number" && !Number.isFinite(value);
  function compareSortValues(a, b, direction = "asc") {
    if (missing(a) || missing(b)) return Number(missing(a)) - Number(missing(b));
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const result2 = compareSortValues(a[i], b[i], direction);
        if (result2) return result2;
      }
      return 0;
    }
    const result = typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
    return direction === "desc" ? -result : result;
  }
  function nextSort(current, key) {
    if (current?.key !== key) return { key, direction: "asc" };
    if (current.direction === "asc") return { key, direction: "desc" };
    return null;
  }
  function sortRows(rows, columns, selected, standard, tie) {
    const choice = selected && Object.hasOwn(columns, selected.key) ? selected : standard;
    const value = columns[choice.key];
    return rows.map((row, index) => ({ row, index, value: value(row), tie: tie?.(row) })).sort((a, b) => compareSortValues(a.value, b.value, choice.direction) || compareSortValues(a.tie, b.tie) || a.index - b.index).map((item) => item.row);
  }

  // src/core/vehicle-data.js
  function towId(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0 ? String(Number(value)) : null;
  }
  function trailerAssignment(v) {
    return {
      tow: towId(v.tractive_vehicle_id),
      random: typeof v.tractive_random === "boolean" ? v.tractive_random : null
    };
  }
  var trailerStatus = {
    off: "Nicht geprüft",
    correct: "Korrekt",
    random: "Zufälliges Zugfahrzeug",
    missing: "Nicht zugewiesen",
    wrong: "Falsche Zuweisung",
    duplicate: "Mehrfachzuweisung",
    noTow: "Kein freies passendes Zugfahrzeug",
    unknown: "Daten unvollständig"
  };

  // src/ui/sort-definitions.js
  var name = (r) => r.name;
  var type = (r) => effectiveBuildingName(r);
  var flag = (v) => typeof v === "boolean" ? v ? 0 : 1 : null;
  var hiring = (r) => typeof r.hiringAutomatic === "boolean" ? [flag(r.hiringAutomatic), r.hiringPhase] : null;
  var named = (columns, key, direction = "asc", tie = name) => ({ columns, standard: { key, direction }, tie });
  function sortingDefinition(id, data) {
    switch (id) {
      case "buildingtypes":
        return named({
          "Gebäudetyp": name,
          "Gebäude": (r) => r.count,
          "Fahrzeuge": (r) => r.vehicles,
          "Personal": (r) => r.personal,
          "Erweiterungen Aktiv / Gekauft": (r) => [r.bought, r.active]
        }, "Gebäude", "desc");
      case "vehicletypes":
        return named({
          "Fahrzeugtyp": name,
          "Gesamt": (r) => r.count,
          "Status 2": (r) => r.status2,
          "Status 6": (r) => r.status6,
          "Ø je Wache": (r) => r.avg
        }, "Gesamt", "desc");
      case "stations":
        return named({
          "Wache": name,
          "Gebäudetyp": type,
          "Ausbaustufe": (r) => r.maxLevel === 0 ? null : r.level,
          "Fahrzeuge": (r) => r.vehicles,
          "Personalwerbung": hiring,
          "Aktivstatus": (r) => flag(r.enabled)
        }, "Wache");
      case "centers":
        return named({
          "Leitstellenbereich": name,
          "Gebäude": (r) => r.buildings,
          "Fahrzeuge": (r) => r.vehicles,
          "Aktivstatus": (r) => r.id === "ohne" ? null : flag(r.enabled),
          "Eigener Bereich": (r) => r.id === "ohne" ? null : flag(r.ownMissions)
        }, "Leitstellenbereich");
      case "building-detail": {
        const centers = new Map(data.centers.map((c) => [c.id, c.name]));
        return named({
          "Wache": name,
          "Leitstellenbereich": (r) => centers.get(r.center) ?? null,
          "Gebäudetyp": type,
          "Status": (r) => flag(r.enabled)
        }, "Wache");
      }
      case "vehicle-detail":
        return named({
          "Fahrzeug": name,
          "Status": (r) => {
            const status = displayStatus(r.status);
            return status === "Unbekannt" ? null : Number(status);
          },
          "Wache": (r) => data.byBuilding.get(r.buildingId)?.name
        }, "Fahrzeug");
      case "extension-detail":
        return named({
          "Wache": (r) => r.st?.name,
          "Gebäudetyp": (r) => r.st ? type(r.st) : null,
          "Status": (r) => extStatus(r)
        }, "Wache", "asc", (r) => r.st?.name ?? r.buildingId);
      case "purchase":
        return named({ "Wache": name, "Gebäudetyp": (r) => r.categoryName, "Leitstellenbereich": (r) => r.centerName, "Warenkorb": (r) => r.cart?.name, "Fehlend": (r) => r.missingCount, "Freie Plätze": (r) => r.free, "Credits": (r) => r.total, "Status": (r) => r.status }, "Wache");
      case "expansion":
        return named({
          "Wache": name,
          "Gebäudetyp": (r) => r.categoryName,
          "Leitstellenbereich": (r) => r.centerName,
          "Ist": (r) => r.level,
          "Maximum": (r) => r.maxLevel,
          "Soll": (r) => r.target,
          "Fehlend": (r) => r.missing,
          "Credits": (r) => r.cost,
          "Status": (r) => r.status
        }, "Wache");
      case "personnel":
        return named({ "Wache": name, "Gebäudetyp": type, "Werbung": hiring }, "Wache");
      case "personnel-assignment":
        return named({
          "Fahrzeug": (r) => r.v.name,
          "Fahrzeugtyp": (r) => r.v.type,
          "Wache": (r) => r.station?.name,
          "Ist": (r) => r.v.assignedPersonnel,
          "Soll": (r) => r.target,
          "Status": (r) => ({
            equal: "Soll-Anzahl erfüllt",
            under: "Unter Soll",
            over: "Über Soll",
            ignored: "Ignoriert",
            unknown: "Daten unklar"
          })[r.status]
        }, "Wache", "asc", (r) => [r.v.name, r.v.id]);
      case "trailers":
        return named({
          "Anhänger": (r) => r.v.name,
          "Wache": (r) => r.station?.name,
          "Ist-Zuweisung": (r) => r.v.assignment.random === null ? null : r.v.assignment.random ? "Zufällig" : r.current?.name ?? (r.v.assignment.tow ? `ID ${r.v.assignment.tow}` : "Nicht zugewiesen"),
          "Status": (r) => r.status === "unknown" ? null : trailerStatus[r.status],
          "Vorschlag": (r) => r.proposal?.random ? "Zufällig" : r.proposal ? data.byId.get(r.proposal.tow)?.name : r.noTow ? "Kein freies passendes Fahrzeug" : r.keep ? "Beibehalten; Konflikt bei anderem Anhänger" : null,
          "Aktion": (r) => r.proposal ? 0 : 1
        }, "Wache", "asc", (r) => r.v.name);
      default:
        return null;
    }
  }
  function tableSorting(state, id, data = state.data) {
    const definition = sortingDefinition(id, data);
    if (!definition) throw Error(`Unbekannte Tabelle: ${id}`);
    const selected = state.tableSort?.[id] ?? null;
    return {
      id,
      ...definition,
      selected,
      rows: (rows) => sortRows(rows, definition.columns, selected, definition.standard, definition.tie)
    };
  }
  function changeTableSort(state, id, key) {
    const definition = sortingDefinition(id, id === "building-detail" ? state.data : void 0);
    if (!definition || !Object.hasOwn(definition.columns, key)) return false;
    state.tableSort ??= /* @__PURE__ */ Object.create(null);
    state.tableSort[id] = nextSort(state.tableSort[id], key);
    state.page = 0;
    return true;
  }

  // src/ui/filters.js
  function createSearchFilter(state) {
    function filter(rows) {
      const q = low(state.search.trim());
      if (!q) return rows;
      return rows.filter(
        (r) => [
          r.name,
          r.type,
          r.small ? effectiveBuildingName(r) : null,
          r.org,
          r.id,
          r.caption,
          r.familyName,
          r.center
        ].some((x) => low(x).includes(q))
      );
    }
    return filter;
  }
  var CENTER_FILTER_LABEL = "Leitstellenbereich";
  var BUILDING_TYPE_FILTER_LABEL = "Gebäudetyp";
  function centerFilterOptions(centers = []) {
    return [["all", "Alle Leitstellenbereiche"], ...centers.map((c) => [String(c.id), String(c.name)]).sort((a, b) => a[1].localeCompare(b[1], "de", { numeric: true }) || a[0].localeCompare(b[0], "de"))];
  }
  function filterSelect(id, label, value, options, disabled = false) {
    return '<label for="' + esc(id) + '">' + esc(label) + ': <select id="' + esc(id) + '" ' + (disabled ? "disabled" : "") + ">" + options.map(([key, name2]) => '<option value="' + esc(key) + '" ' + (String(key) === String(value) ? "selected" : "") + ">" + esc(name2) + "</option>").join("") + "</select></label>";
  }
  function centerFilter(id, value, centers, disabled = false) {
    return filterSelect(id, CENTER_FILTER_LABEL, value, centerFilterOptions(centers), disabled);
  }

  // src/ui/tables.js
  var hrefB = (s) => `
   <a
     target="_blank"
     rel="noopener"
     href="/buildings/${encodeURIComponent(s.id)}"
   >${esc(s.name)}</a>
 `;
  function table(headers, body, widths = [], tableClass = "", sorting = null) {
    return `
     <div class="tablebox">
        <table class="${esc(tableClass)}">
          <colgroup>
           ${headers.map((_, i) => `
             <col style="width:${widths[i] || 100 / headers.length + "%"}">
           `).join("")}
         </colgroup>

         <thead>
           <tr>
             ${headers.map(([t, n]) => {
      const sortable = sorting && Object.hasOwn(sorting.columns, t);
      const active = sorting?.selected ?? sorting?.standard;
      const direction = sortable && active?.key === t ? active.direction : null;
      const explicit = sorting?.selected?.key === t;
      return `<th class="${n ? "num" : ""}"${direction ? ` aria-sort="${direction === "asc" ? "ascending" : "descending"}"` : ""}>
                 ${sortable ? `<button type="button" class="lssstat-sort-header${explicit ? " selected" : ""}" data-sort-table="${esc(sorting.id)}" data-sort-key="${esc(t)}" title="${esc(t)} sortieren (aufsteigend / absteigend / Standard)">${esc(t)} <span class="lssstat-sort-arrow" aria-hidden="true">${direction === "asc" ? "▴" : direction === "desc" ? "▾" : "↕"}</span></button>` : esc(t)}
               </th>`;
    }).join("")}
           </tr>
         </thead>

         <tbody>${body}</tbody>
       </table>
     </div>
   `;
  }
  function detailEntries(o, label) {
    const e = sorted(o);
    if (!e.length) return "—";
    return `
     <details>
       <summary>
         ${esc(label)} (${e.length} Typen)
       </summary>

       ${e.map(([n, v]) => `
         <div>
           ${esc(n)}: <b>${fmt(v)}</b>
         </div>
       `).join("")}
     </details>
   `;
  }
  function buildingLevelView(station) {
    const { level, maxLevel } = station;
    if (maxLevel === 0) {
      return `
            <span class="muted"
                title="Keine regulären Ausbaustufen">
                —
            </span>
        `;
    }
    if (level === null) {
      return "—";
    }
    if (maxLevel === null) {
      return `
            <span title="Maximalstufe unbekannt">
                ${fmt(level)} / ?
            </span>
        `;
    }
    const complete = level >= maxLevel;
    const percent = Math.max(
      0,
      Math.min(100, level / maxLevel * 100)
    );
    return `
        <div class="level-info"
            title="${fmt(Math.max(0, maxLevel - level))}
                fehlende Ausbaustufen">

            <div class="level-text">
                ${fmt(level)} / ${fmt(maxLevel)}
            </div>

            <div class="level-track">
                <div
                    class="level-fill
                        ${complete ? "complete" : ""}"
                    style="width:${percent}%"
                ></div>
            </div>

        </div>
    `;
  }
  function createPagination(state) {
    function pager(n) {
      const total = Math.max(
        1,
        Math.ceil(n / PAGE_ROWS)
      );
      state.page = Math.max(
        0,
        Math.min(state.page, total - 1)
      );
      const current = state.page + 1;
      const start = Math.max(
        1,
        Math.min(current - 2, total - 4)
      );
      const end = Math.min(total, start + 4);
      const numberButton = (page) => `
        <button
            data-page="${page - 1}"
            class="${page === current ? "primary" : ""}"
            ${page === current ? "disabled" : ""}
        >${page}</button>
    `;
      let numbers = "";
      if (start > 1) {
        numbers += numberButton(1);
        if (start > 2) {
          numbers += '<span class="muted">…</span>';
        }
      }
      for (let page = start; page <= end; page++) {
        numbers += numberButton(page);
      }
      if (end < total) {
        if (end < total - 1) {
          numbers += '<span class="muted">…</span>';
        }
        numbers += numberButton(total);
      }
      return `
        <div class="pager">
            <button
                data-step="-1"
                ${current === 1 ? "disabled" : ""}
            >← Zurück</button>

            ${numbers}

            <button
                data-step="1"
                ${current === total ? "disabled" : ""}
            >Weiter →</button>
        </div>
    `;
    }
    function pageRows(rows) {
      const pageCtl = pager(rows.length);
      return {
        items: rows.slice(
          state.page * PAGE_ROWS,
          (state.page + 1) * PAGE_ROWS
        ),
        pageCtl
      };
    }
    return { pageRows };
  }

  // src/ui/views/status.js
  function createStatusViews({
    state,
    statusState,
    stationFilters,
    actionManager,
    buildingManager,
    vehicleManager,
    pageRows,
    $,
    render,
    readOnly = false
  }) {
    const { beginBuildingBulk, executeBuildingBulk, changeBuildingStatus } = buildingManager ?? {};
    const buildingTypeMatches2 = readOnly ? () => buildingTypeMatches(state) : buildingManager.buildingTypeMatches;
    const { changeVehicleStatus } = vehicleManager ?? {};
    function detailFilters(kind, statuses = []) {
      const options = kind === "vehicle" ? statuses.map((value) => `
            <option
value="${esc(value)}"
${state.detailStatus === value ? "selected" : ""}
>${value === "2" ? "S2 – Einsatzbereit" : "S6 – Nicht einsatzbereit"}</option>
`).join("") : [
        ["active", "Aktiv"],
        ["inactive", "Deaktiviert"],
        ["construction", "Im Bau"]
      ].map(([value, label]) => `
            <option
value="${value}"
${state.detailStatus === value ? "selected" : ""}
>${label}</option>
`).join("");
      return `
        <div class="toolbar" style="margin:12px 0">
            <label for="lssstat-detail-status">
                Status:
                    </label>

<select id="lssstat-detail-status">
    <option value="all">Alle Status</option>
${options}
</select>
</div>
`;
    }
    function buildingTypeDetail() {
      const sorting = tableSorting(state, "building-detail");
      const rows = sorting.rows(buildingTypeMatches2());
      const active = rows.filter((s) => s.enabled === true).length;
      const inactive = rows.filter((s) => s.enabled === false).length;
      const unknown = rows.length - active - inactive;
      const { items, pageCtl } = pageRows(rows);
      const blocked = state.writing || state.loading || state.pending || state.writeNeedsRefresh || actionManager.singleBusy || statusState.needsReload || state.buildingBulkPending;
      const option = (value, label, current) => `
            <option value="${value}"
                ${value === current ? "selected" : ""}>
                ${label}
            </option>
        `;
      const pending = state.buildingBulkPending;
      return `
            <button id="lssstat-back">
                ← Zurück zu Gebäudetypen
            </button>

            <h3>${esc(state.detail.name)} – Einzelne Wachen</h3>

            <div class="toolbar" style="margin:12px 0">
                ${centerFilter("lssstat-building-center", state.buildingCenter, state.data.centers)}

                <label>
                    Aktivstatus:
                    <select id="lssstat-building-status">
                        ${option("all", "Alle", state.buildingStatus)}
                        ${option("active", "Aktiv", state.buildingStatus)}
                        ${option("inactive", "Inaktiv", state.buildingStatus)}
                    </select>
                </label>

                <label>
                    Wachengröße:
                    <select id="lssstat-building-size">
                        ${option("all", "Alle", state.buildingSize)}
                        ${option("normal", "Normal", state.buildingSize)}
                        ${option("small", "Kleinwache", state.buildingSize)}
                    </select>
                </label>
            </div>

            <div class="notice">
                ${fmt(rows.length)} Treffer ·
                ${fmt(active)} aktiv ·
                ${fmt(inactive)} inaktiv

                ${unknown ? `
                    · ${fmt(unknown)} ohne bekannten Status
                ` : ""}

                ${readOnly ? "" : `
                <div class="actions" style="margin-top:10px">
                    <button class="lssstat-bulk-action" data-building-bulk="on"
                        ${blocked || inactive === 0 ? "disabled" : ""}>
                        Alle ${fmt(inactive)} aktivieren
                    </button>

                    <button class="lssstat-bulk-action" data-building-bulk="off"
                        ${blocked || active === 0 ? "disabled" : ""}>
                        Alle ${fmt(active)} deaktivieren
                    </button>
                </div>

                <div class="muted"
                    style="font-size:14px;margin-top:8px">
                    Aktionen betreffen alle gefilterten Treffer,
                    auch auf anderen Seiten.
                </div>
                `}
            </div>

            ${!readOnly && pending ? `
                <div class="confirmbox"
                    id="lssstat-building-confirmbox">

                    <h3>Massenaktion bestätigen</h3>

                    <p>
                        <b>${fmt(pending.ids.length)}</b>
                        Wachen aus „${esc(pending.description)}“
                        werden
                        <b>${pending.target ? "aktiviert" : "deaktiviert"}</b>.
                    </p>

                    <p>
                        Die Auswahl wurde beim Klick eingefroren.
                        Bereits passende Serverzustände werden
                        übersprungen.
                    </p>

                    <div class="actions">
                        <button id="lssstat-building-cancel">
                            Abbrechen
                        </button>

                        <button class="lssstat-bulk-action"
                            id="lssstat-building-confirm" data-action-direction="${pending.target ? "activate" : "deactivate"}">
                            ${fmt(pending.ids.length)}
                            Änderungen bestätigen
                        </button>
                    </div>
                </div>
            ` : ""}

            ${table(
        [
          ["Wache"],
          ["Leitstellenbereich"],
          ["Gebäudetyp"],
          ["Status"],
          ...!readOnly ? [["Aktion"]] : []
        ],
        items.map((s) => `
                    <tr>
                        <td>${hrefB(s)}</td>

                        <td>
                            ${esc(state.data.centers.find((c) => c.id === s.center)?.name || "Ohne Leitstelle")}
                        </td>

                        <td>
                            ${esc(effectiveBuildingName(s))}
                        </td>

                        <td>
                            ${s.enabled === true ? "Aktiv" : s.enabled === false ? "Inaktiv" : "Unbekannt"}
                        </td>

                        ${readOnly ? "" : `
                        <td>
                            ${statusButton(
          "building",
          s.id,
          s.name,
          s.enabled
        )}
                        </td>
                        `}
                    </tr>
                `).join(""),
        readOnly ? ["35%", "27%", "25%", "13%"] : ["27%", "23%", "22%", "10%", "18%"],
        "",
        sorting
      )}

            ${pageCtl}
        `;
    }
    function vehicleDetail() {
      const all = state.data.vehicleByType.get(
        state.detail.id
      ) || [];
      const q = low(state.search.trim());
      const statuses = ["2", "6"];
      const rows = all.filter((v) => {
        const station = state.data.byBuilding.get(
          v.buildingId
        );
        const matchesStatus = state.detailStatus === "all" || displayStatus(v.status) === state.detailStatus;
        const matchesSearch = !q || [
          v.name,
          v.id,
          v.status,
          station?.name
        ].some((x) => low(x).includes(q));
        return matchesStatus && matchesSearch;
      });
      const sorting = tableSorting(state, "vehicle-detail");
      const { items, pageCtl } = pageRows(sorting.rows(rows));
      const body = items.map((v) => `
     <tr>
    <td>
    <a
target="_blank"
rel="noopener"
href="/vehicles/${encodeURIComponent(v.id)}"
>${esc(v.name)}</a>
</td>

<td>
    ${displayStatus(v.status) === "2" ? "S2 – Einsatzbereit" : displayStatus(v.status) === "6" ? "S6 – Nicht einsatzbereit" : "Unbekannt"}
</td>

<td>
    ${state.data.byBuilding.has(v.buildingId) ? hrefB(
        state.data.byBuilding.get(v.buildingId)
      ) : "Nicht zugeordnet"}
</td>

<td class="num">
    ${esc(v.id)}
</td>
</tr>
`).join("");
      return `
     <button id="lssstat-back">
         ← Zurück zu Fahrzeugtypen
             </button>

<h3>
             ${esc(state.detail.name)} –
             ${fmt(rows.length)} Fahrzeuge
                 </h3>

<div class="notice">
    FMS-Status zum Zeitpunkt des letzten Ladens.
        </div>
${detailFilters("vehicle", statuses)}
${table(
        [
          ["Fahrzeug"],
          ["Status"],
          ["Wache"],
          ["ID", true]
        ],
        body,
        ["32%", "14%", "42%", "12%"],
        "",
        sorting
      )}

${pageCtl}
`;
    }
    async function runStatusAction(button) {
      if (readOnly) return;
      if (actionManager.isBlocked()) return;
      if (actionManager.singleBusy || statusState.needsReload || state.loading || state.writing || state.pending || state.buildingBulkPending || state.writeNeedsRefresh) return;
      const id = button.dataset.statusActionId;
      const kind = button.dataset.statusActionKind;
      const target = button.dataset.statusActionTarget === "true";
      const label = button.dataset.statusActionLabel;
      const decision = kind === "vehicle" ? `Fahrzeug ${label}: auf FMS ${target ? "2" : "6"} setzen?` : `${label}: ${kind === "own" ? "eigenen Einsatzbereich" : "Gebäude"} ${target ? "aktivieren" : "deaktivieren"}?`;
      if (!window.confirm(decision)) return;
      await actionManager.runSingle({
        onStart: () => {
          statusState.message = `Prüfe und ändere: ${label} …`;
        },
        execute: async () => {
          if (kind === "vehicle") {
            await changeVehicleStatus(id, target ? 2 : 6);
          } else {
            await changeBuildingStatus(
              id,
              kind === "own" ? "generate_own_missions" : "enabled",
              target
            );
          }
        },
        onSuccess: () => {
          statusState.message = `Erfolgreich bestätigt: ${label}`;
        },
        onError: (error) => {
          statusState.message = `FEHLER bei ${label}: ${error.message} – Bitte Daten vollständig neu laden.`;
          console.error("[LSS Statusverwaltung]", error);
        }
      });
    }
    function statusButton(kind, id, label, current) {
      if (typeof current !== "boolean") {
        return "Unbekannt";
      }
      if (readOnly) return current ? "Aktiv" : "Inaktiv";
      const target = !current;
      const statusClass = current ? "lssstat-status-active" : "lssstat-status-inactive";
      const actionName = kind === "own" ? "Eigenen Einsatzbereich" : kind === "vehicle" ? "Fahrzeug" : "Gebäude";
      const title = `${actionName} ${target ? "aktivieren" : "deaktivieren"}`;
      const disabled = actionManager.singleBusy || statusState.needsReload || state.loading || state.writing || state.pending || state.buildingBulkPending || state.writeNeedsRefresh;
      return `
        <button
            type="button"
            class="${statusClass}"
            data-status-action-kind="${kind}"
            data-status-action-id="${esc(id)}"
            data-status-action-label="${esc(label)}"
            data-status-action-target="${target}"
            title="${esc(title)}"
            ${disabled ? "disabled" : ""}
        >
            ${current ? "Aktiv" : "Inaktiv"}
        </button>
    `;
    }
    function statusFilterUI(kind) {
      const element = document.createElement("div");
      element.className = "toolbar";
      element.style.margin = "10px 0";
      const statusOptions = [
        ["all", "Alle"],
        ["active", "Aktiv"],
        ["inactive", "Inaktiv"]
      ];
      const centerOptions = centerFilterOptions(state.data.centers);
      const buildingTypeOptions = [
        ["all", "Alle Gebäudetypen"],
        ...new Map(
          state.data.stations.filter((s) => s.typeId !== "7").map((s) => [
            effectiveBuildingType(s),
            effectiveBuildingName(s)
          ])
        ).entries()
      ];
      buildingTypeOptions.splice(
        1,
        buildingTypeOptions.length - 1,
        ...buildingTypeOptions.slice(1).sort(
          (a, b) => a[1].localeCompare(b[1], "de")
        )
      );
      const entries = kind === "stations" ? [
        [
          "stationCenter",
          CENTER_FILTER_LABEL,
          centerOptions
        ],
        [
          "stationType",
          BUILDING_TYPE_FILTER_LABEL,
          buildingTypeOptions
        ],
        [
          "station",
          "Aktivstatus",
          statusOptions
        ]
      ] : [
        [
          "center",
          "Aktivstatus",
          statusOptions
        ],
        [
          "own",
          "Eigener Bereich",
          [
            ["all", "Alle"],
            ["yes", "Ja"],
            ["no", "Nein"]
          ]
        ]
      ];
      for (const [key, label, options] of entries) {
        const selectLabel = document.createElement("label");
        selectLabel.textContent = `${label}: `;
        const select = document.createElement("select");
        select.setAttribute("aria-label", label);
        for (const [value, text] of options) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = text;
          select.append(option);
        }
        select.value = stationFilters[key];
        select.addEventListener("change", () => {
          stationFilters[key] = select.value;
          state.page = 0;
          render();
        });
        selectLabel.append(select);
        element.append(selectLabel);
      }
      return element;
    }
    function decorateStatusViews() {
      const c = $("#lssstat-content");
      if (!state.data || !c) return;
      if (statusState.message) {
        const notice = document.createElement("div");
        notice.className = "notice" + (statusState.message.startsWith("FEHLER") ? " error" : "");
        notice.textContent = statusState.message;
        c.prepend(notice);
      }
      const disabled = actionManager.singleBusy || statusState.needsReload || state.writing || state.loading || Boolean(state.pending) || state.writeNeedsRefresh;
      if (state.tab === "vehicletypes" && state.detail?.kind === "vehicle") {
        const tableEl = c.querySelector(".tablebox table");
        if (!tableEl) return;
        if (!readOnly) {
          const colgroup = tableEl.querySelectorAll(
            "colgroup col"
          );
          [27, 25, 28, 9].forEach((w, i) => {
            if (colgroup[i]) {
              colgroup[i].style.width = `${w}%`;
            }
          });
          const col = document.createElement("col");
          col.style.width = "11%";
          tableEl.querySelector("colgroup")?.append(col);
          const th = document.createElement("th");
          th.textContent = "FMS-Aktion";
          tableEl.querySelector("thead tr")?.append(th);
        }
        for (const tr of tableEl.querySelectorAll(
          "tbody tr"
        )) {
          const link = tr.querySelector(
            'a[href^="/vehicles/"]'
          );
          const id = link?.getAttribute("href")?.match(/\/vehicles\/(\d+)/)?.[1];
          if (!id) continue;
          const vehicle = state.data.vehicleById.get(id);
          if (!vehicle) continue;
          const fms = Number(vehicle.status);
          const statusCell = tr.cells[1];
          if (statusCell && fms !== 2 && fms !== 6) {
            statusCell.insertAdjacentHTML(
              "beforeend",
              `<div
                            class="muted"
                            style="font-size:13px"
                        >
                            Tatsächlich S${esc(fms)}
                        </div>`
            );
          }
          if (readOnly) continue;
          const td = document.createElement("td");
          if ([2, 6].includes(fms)) {
            td.innerHTML = `
                        <button
                            type="button"
                            data-status-action-kind="vehicle"
                            data-status-action-id="${esc(id)}"
                            data-status-action-label="${esc(vehicle.name)}"
                            data-status-action-target="${fms === 6}"
                            ${disabled ? "disabled" : ""}
                        >
                            ${fms === 2 ? "Auf S6" : "Auf S2"}
                        </button>
                    `;
          } else {
            td.textContent = "Nicht schaltbar";
            td.className = "muted";
          }
          tr.append(td);
        }
      }
      if (state.tab === "stations" || state.tab === "centers") {
        const tableEl = c.querySelector(".tablebox table");
        if (!tableEl) return;
        if (state.tab === "stations") {
          tableEl.classList.add("lssstat-stations-table");
        }
        tableEl.parentElement.before(
          statusFilterUI(state.tab)
        );
      }
      if (readOnly) return;
      c.querySelectorAll("[data-status-action-kind]").forEach((b) => {
        b.addEventListener(
          "click",
          () => runStatusAction(b)
        );
      });
    }
    function bindBuildingActions(c) {
      for (const [selector, property] of [
        ["#lssstat-building-center", "buildingCenter"],
        ["#lssstat-building-status", "buildingStatus"],
        ["#lssstat-building-size", "buildingSize"]
      ]) {
        c.querySelector(selector)?.addEventListener("change", (e) => {
          state[property] = e.target.value;
          state.page = 0;
          state.buildingBulkPending = null;
          render();
        });
      }
      if (readOnly) return;
      c.querySelectorAll("[data-building-bulk]").forEach((button) => {
        button.onclick = () => {
          beginBuildingBulk(
            button.dataset.buildingBulk === "on"
          );
        };
      });
      c.querySelector("#lssstat-building-cancel")?.addEventListener("click", () => {
        state.buildingBulkPending = null;
        render();
      });
      c.querySelector("#lssstat-building-confirm")?.addEventListener(
        "click",
        executeBuildingBulk
      );
    }
    return { detailFilters, buildingTypeDetail, vehicleDetail, statusButton, decorateStatusViews, bindBuildingActions };
  }

  // src/ui/views/extensions.js
  function createExtensionViews({ state, pageRows, detailFilters, render, clearSearch, extensionManager, readOnly = false }) {
    const selectedExtensions2 = () => selectedExtensions(state.data, state.center);
    const extGroups2 = () => extGroups(state.data, state.center);
    const { beginWrite, executeWrites } = extensionManager ?? {};
    function centerSelect() {
      return `
     <div
class="toolbar"
style="margin:10px 0"
>
    ${centerFilter("lssstat-center", state.center, state.data.centers)}

<span class="muted">
    Aktiviert / Gekauft
(im Bau zählt als gekauft)
</span>
</div>
`;
    }
    function extOverview() {
      const groups = extGroups2();
      const q = low(state.search.trim());
      const orgs = /* @__PURE__ */ new Map();
      for (const g of groups) {
        const items = g.items.filter(
          (x) => !q || [
            x.caption,
            x.org,
            x.familyName
          ].some((t) => low(t).includes(q))
        );
        if (!items.length) continue;
        if (!orgs.has(g.org)) {
          orgs.set(g.org, []);
        }
        orgs.get(g.org).push({
          ...g,
          items
        });
      }
      let body = "";
      for (const [org, gs] of orgs) {
        const all = gs.flatMap((g) => g.items);
        const active = all.reduce(
          (s, x) => s + x.active,
          0
        );
        const bought = all.reduce(
          (s, x) => s + x.bought,
          0
        );
        const opened = state.openE.has("org:" + org);
        body += `
       <tr>
    <td>
    <button
class="linkbtn"
data-expand="org:${esc(org)}"
>
    ${opened ? "▾" : "▸"} ${esc(org)}
</button>
</td>

<td class="num">
    <b>${fmt(active)} / ${fmt(bought)}</b>
        </td>
${readOnly ? "" : "<td></td>"}
</tr>
`;
        if (!opened) continue;
        for (const g of gs) {
          const a = g.items.reduce(
            (s, x) => s + x.active,
            0
          );
          const b = g.items.reduce(
            (s, x) => s + x.bought,
            0
          );
          const key = "family:" + g.key;
          const open = state.openE.has(key);
          body += `
         <tr class="subrow">
             <td class="indent">
                 <button
class="linkbtn"
data-expand="${esc(key)}"
>
    ${open ? "▾" : "▸"}
${esc(g.name)}
</button>
</td>

<td class="num">
    ${fmt(a)} / ${fmt(b)}
</td>
${readOnly ? "" : "<td></td>"}
</tr>
`;
          if (open) {
            for (const x of g.items.sort(
              (a2, b2) => b2.bought - a2.bought
            )) {
              const canActivate = x.sites.filter(
                (s) => s.available && !s.enabled && Number.isInteger(s.metaIndex)
              ).length;
              const canDeactivate = x.sites.filter(
                (s) => s.available && s.enabled && Number.isInteger(s.metaIndex)
              ).length;
              const locked = state.writing || state.writeNeedsRefresh || state.pending !== null;
              body += `
            <tr>
        <td style="padding-left:45px!important">
            <button
class="linkbtn"
data-extension="${esc(x.key)}"
>
    ↳ ${esc(x.caption)}
</button>
</td>

<td class="num">
    ${fmt(x.active)} / ${fmt(x.bought)}
</td>

${readOnly ? "" : `
<td>
        <div class="actions">
            <button
data-row-bulk="activate"
class="lssstat-bulk-action"
data-row-extension="${esc(x.key)}"
${locked || !canActivate ? "disabled" : ""}
>
    Alle aktivieren
    (${fmt(canActivate)})
        </button>

<button
data-row-bulk="deactivate"
data-row-extension="${esc(x.key)}"
class="lssstat-bulk-action"
${locked || !canDeactivate ? "disabled" : ""}
>
    Alle deaktivieren
    (${fmt(canDeactivate)})
        </button>
</div>
</td>
`}
</tr>
`;
            }
          }
        }
      }
      return centerSelect() + `
    <div class="notice">
        Gezählt werden gekaufte Erweiterungen.
        Nur verfügbare und eingeschaltete Erweiterungen
        gelten als aktiviert.${readOnly ? "" : " Änderungen erfolgen ausschließlich nach Bestätigung."}
            </div>
` + table(
        [
          ["Organisation / Gebäudetyp / Erweiterung"],
          ["Aktiviert / Gekauft", true],
          ...!readOnly ? [["Aktionen"]] : []
        ],
        body,
        readOnly ? ["75%", "25%"] : ["42%", "17%", "41%"]
      );
    }
    function extDetail() {
      const ex = selectedExtensions2().find(
        (x) => x.key === state.detail.id
      );
      if (!ex) {
        return centerSelect() + `
       <button id="lssstat-back">
           ← Zurück
               </button>

<div class="notice">
    Keine Einträge im gewählten Leitstellenbereich.
        </div>
`;
      }
      const q = low(state.search.trim());
      const rows = ex.sites.map((s) => ({
        ...s,
        st: state.data.byBuilding.get(s.buildingId)
      })).filter((x) => {
        const status = extStatus(x);
        const matchesStatus = state.detailStatus === "all" || state.detailStatus === "active" && status === "Aktiv" || state.detailStatus === "inactive" && status === "Deaktiviert" || state.detailStatus === "construction" && status === "Im Bau";
        const matchesSearch = !q || [
          x.st?.name,
          x.st ? effectiveBuildingName(x.st) : null,
          status,
          x.buildingId
        ].some((v) => low(v).includes(q));
        return matchesStatus && matchesSearch;
      });
      const sorting = tableSorting(state, "extension-detail");
      const { items, pageCtl } = pageRows(sorting.rows(rows));
      const inactive = ex.sites.filter(
        (s) => s.available && !s.enabled
      ).length;
      const active = ex.sites.filter(
        (s) => s.available && s.enabled
      ).length;
      const buttons = `
     <div
class="toolbar"
style="margin:10px 0"
>
    ${state.writeNeedsRefresh ? `
           <span class="notice">
             Nach Änderungen zuerst Daten neu laden.
           </span>
         ` : ""}

<button
data-bulk="activate"
class="lssstat-bulk-action"
${inactive && !state.writing && !state.writeNeedsRefresh ? "" : "disabled"}
>
    Alle deaktivierten aktivieren
    (${fmt(inactive)})
        </button>

<button
data-bulk="deactivate"
class="lssstat-bulk-action"
${active && !state.writing && !state.writeNeedsRefresh ? "" : "disabled"}
>
    Alle aktiven deaktivieren
    (${fmt(active)})
        </button>
</div>
`;
      const body = items.map((x) => `
     <tr>
            <td>
            ${x.st ? hrefB(x.st) : esc(x.buildingId)}
</td>

<td>
    ${esc(x.st ? effectiveBuildingName(x.st) : "Unbekannt")}
</td>

<td>
    <span class="stat">
        ${extStatus(x)}
</span>
</td>

${readOnly ? "" : `
<td>
    <div class="actions">
        ${x.available ? `
             <button
               data-single="${esc(x.buildingId)}"
               data-target="${x.enabled ? "off" : "on"}"
               class="lssstat-bulk-action"
               ${x.metaIndex === null || state.writing || state.writeNeedsRefresh ? "disabled" : ""}
             >
               ${x.enabled ? "Deaktivieren" : "Aktivieren"}
             </button>
           ` : "Im Bau"}
</div>
</td>
`}
</tr>
`).join("");
      return centerSelect() + `
     <button id="lssstat-back">
         ← Zurück zu Erweiterungen
             </button>

<h3>
             ${esc(ex.caption)} –
             ${fmt(ex.active)} aktiviert /
                 ${fmt(ex.bought)} gekauft
                     </h3>

${readOnly ? "" : buttons}
${detailFilters("extension")}
${table(
        [
          ["Wache"],
          ["Gebäudetyp"],
          ["Status"],
          ...!readOnly ? [["Aktion"]] : []
        ],
        body,
        readOnly ? ["45%", "35%", "20%"] : ["35%", "25%", "18%", "22%"],
        "",
        sorting
      )}

${pageCtl}
`;
    }
    function writeDialog() {
      if (readOnly) return "";
      const p = state.pending;
      if (!p) return "";
      return `
     <div class="confirmbox">
         <h3>${esc(p.description)}</h3>

<p>
             ${fmt(p.ready.length)}
Erweiterungen werden
${p.target ? "aktiviert" : "deaktiviert"}.
    </p>

${p.blocked ? `
         <p class="notice">
           ${fmt(p.blocked)} Einträge können wegen
           fehlender eindeutiger Zuordnung nicht
           geändert werden.
         </p>
       ` : ""}

<p class="muted">
    Der Schreib-Endpunkt schaltet den Zustand um.
    Nur fertiggestellte Erweiterungen mit
    abweichendem Status werden ausgewählt.
    Nach der Änderung müssen die Daten
    aktualisiert und kontrolliert werden.
        </p>

<div class="actions">
    <button id="lssstat-write-cancel">
        Zurück
</button>

<button
id="lssstat-write-confirm"
class="lssstat-bulk-action"
data-action-direction="${p.target ? "activate" : "deactivate"}"
${p.ready.length ? "" : "disabled"}
>
    ${fmt(p.ready.length)}
Änderungen bestätigen
    </button>
</div>
</div>
`;
    }
    function bindExtensions(c) {
      c.querySelectorAll("[data-expand]").forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.expand;
          if (state.openE.has(k)) {
            state.openE.delete(k);
          } else {
            state.openE.add(k);
          }
          render();
        };
      });
      c.querySelectorAll("[data-extension]").forEach((b) => {
        b.onclick = () => {
          state.detail = {
            kind: "extension",
            id: b.dataset.extension
          };
          state.page = 0;
          clearSearch();
          state.detailStatus = "all";
          state.detailSort = "name";
          render();
        };
      });
      c.querySelector("#lssstat-center")?.addEventListener("change", (e) => {
        state.center = e.target.value;
        state.page = 0;
        state.pending = null;
        render();
      });
      if (readOnly) return;
      const ex = state.detail?.kind === "extension" ? selectedExtensions2().find(
        (x) => x.key === state.detail.id
      ) : null;
      c.querySelectorAll("[data-row-bulk]").forEach((button) => {
        button.onclick = () => {
          if (state.writing || state.writeNeedsRefresh || state.pending) {
            return;
          }
          const extension = selectedExtensions2().find(
            (x) => x.key === button.dataset.rowExtension
          );
          if (!extension) {
            console.warn(
              "[LSS Statistik] Erweiterung nicht gefunden"
            );
            return;
          }
          const activate = button.dataset.rowBulk === "activate";
          beginWrite(
            extension.sites,
            activate,
            `${extension.caption}: Alle ${activate ? "aktivieren" : "deaktivieren"}`
          );
        };
      });
      c.querySelectorAll("[data-bulk]").forEach((b) => {
        b.onclick = () => {
          if (!ex) return;
          const activate = b.dataset.bulk === "activate";
          beginWrite(
            ex.sites,
            activate,
            `${ex.caption}: Alle ${activate ? "aktivieren" : "deaktivieren"}`
          );
        };
      });
      c.querySelectorAll("[data-single]").forEach((b) => {
        b.onclick = () => {
          if (!ex) return;
          beginWrite(
            ex.sites.filter(
              (s) => s.buildingId === b.dataset.single
            ),
            b.dataset.target === "on",
            `Einzeländerung: ${ex.caption}`
          );
        };
      });
      c.querySelector("#lssstat-write-confirm")?.addEventListener(
        "click",
        executeWrites
      );
      c.querySelector("#lssstat-write-cancel")?.addEventListener("click", () => {
        state.pending = null;
        render();
      });
    }
    return { extOverview, extDetail, writeDialog, bindExtensions };
  }

  // src/services/export.js
  function buildCSV({ state, stationFilters, filter, personnelManager, trailerManager, statistics = statistics_exports }) {
    if (!state.data || state.tab === "overview") return;
    const d = state.data;
    let heads = [];
    let rows = [];
    if (state.tab === "buildingtypes") {
      heads = [
        "Gebäudetyp",
        "Gebäude",
        "Fahrzeuge",
        "Personal",
        "Aktiviert",
        "Gekauft",
        "Kleinwachen"
      ];
      rows = filter(statistics.familyRows(d)).map((r) => [
        r.name,
        r.count,
        r.vehicles,
        r.personal,
        r.active,
        r.bought,
        r.small.count
      ]);
    } else if (state.tab === "vehicletypes") {
      if (state.detail?.kind === "vehicle") {
        heads = [
          "ID",
          "Fahrzeug",
          "Typ",
          "Status",
          "Wache"
        ];
        rows = (d.vehicleByType.get(
          state.detail.id
        ) || []).map((v) => [
          v.id,
          v.name,
          v.type,
          v.status,
          d.byBuilding.get(
            v.buildingId
          )?.name
        ]);
      } else {
        heads = [
          "Fahrzeugtyp",
          "Gesamt",
          "Status 2",
          "Status 6",
          "Durchschnitt je Wache"
        ];
        rows = filter(statistics.vehicleRows(d)).map((r) => [
          r.name,
          r.count,
          r.status2,
          r.status6,
          r.avg
        ]);
      }
    } else if (state.tab === "extensions") {
      if (state.detail?.kind === "extension") {
        heads = [
          "Erweiterung",
          "Wache",
          "Gebäude-ID",
          "Leitstellen-ID",
          "Status"
        ];
        const ex = selectedExtensions(d, state.center).find(
          (x) => x.key === state.detail.id
        );
        rows = (ex?.sites || []).map((s) => [
          ex.caption,
          d.byBuilding.get(s.buildingId)?.name,
          s.buildingId,
          s.center,
          extStatus(s)
        ]);
      } else {
        heads = [
          "Organisation",
          "Gebäudetyp",
          "Erweiterung",
          "Aktiviert",
          "Gekauft"
        ];
        rows = extGroups(d, state.center).flatMap(
          (g) => g.items.map((x) => [
            g.org,
            g.name,
            x.caption,
            x.active,
            x.bought
          ])
        );
      }
    } else if (state.tab === "stations") {
      heads = [
        "ID",
        "Wache",
        "Gebäudetyp",
        "Kleinwache",
        "Ausbaustufe",
        "Maximale Ausbaustufe",
        "Fehlende Ausbaustufen",
        "Personal",
        "Fahrzeuge"
      ];
      rows = tableSorting(state, "stations").rows(filter(d.stations).filter((s) => stationFilterMatches(s, stationFilters))).map((s) => [
        s.id,
        s.name,
        effectiveBuildingName(s),
        s.small ? "ja" : "nein",
        s.maxLevel === 0 ? "" : s.level ?? "",
        s.maxLevel === 0 ? "" : s.maxLevel ?? "",
        s.maxLevel > 0 && Number.isFinite(s.level) ? Math.max(0, s.maxLevel - s.level) : "",
        s.personal,
        s.vehicles
      ]);
    } else if (state.tab === "trailers") {
      const analysis = trailerManager.trailerAnalysis(d);
      heads = ["ID", "Anhänger", "Typ", "Wache", "Ist-Zugfahrzeug-ID", "Zufällig", "Status", "Kein freies Zugfahrzeug", "Vorschlag"];
      rows = trailerManager.trailerFiltered(analysis).map((r) => [
        r.v.id,
        r.v.name,
        r.group.type,
        r.station?.name,
        r.v.assignment.tow,
        r.v.assignment.random === null ? "" : r.v.assignment.random ? "ja" : "nein",
        trailerStatus[r.status],
        r.noTow ? "ja" : "nein",
        r.proposal?.random ? "Zufällig" : r.proposal?.tow ?? ""
      ]);
    } else if (state.tab === "personnel") {
      heads = ["ID", "Wache", "Gebäudetyp", "Personal Ist", "Personal Soll", "Gewünschtes Soll", "Automatische Werbung", "Werbephase"];
      rows = personnelManager.personnelRows().map((r) => [
        r.id,
        r.name,
        effectiveBuildingName(r),
        r.personal,
        r.personalTarget,
        personnelManager.personnelDesiredTarget(r),
        r.hiringAutomatic === null ? "" : r.hiringAutomatic ? "ja" : "nein",
        r.hiringPhase
      ]);
    } else if (state.tab === "centers") {
      heads = [
        "ID",
        "Leitstelle",
        "Gebäude",
        "Fahrzeuge"
      ];
      rows = filter(d.centers).filter((c) => centerFilterMatches(c, stationFilters)).map((c) => [
        c.id,
        c.name,
        c.buildings,
        c.vehicles
      ]);
    }
    return "\uFEFF" + [heads, ...rows].map(
      (r) => r.map(
        (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"'
      ).join(";")
    ).join("\r\n");
  }
  function downloadCSV(csv, tab) {
    if (csv === void 0) return;
    const url = URL.createObjectURL(
      new Blob([csv], {
        type: "text/csv;charset=utf-8"
      })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `LSS_Statistik_${tab}_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(
      () => URL.revokeObjectURL(url),
      1e3
    );
  }

  // src/ui/views/statistics.js
  function renderOverview(d) {
    let html = "";
    html += `
       <div class="notice">
         Stand:
         ${esc(d.loadedAt.toLocaleString("de-DE"))}.
         Alle Werte sind eine Momentaufnahme.
       </div>

       <div class="metrics">
         ${[
      ["Gebäude", d.buildings],
      ["Fahrzeuge", d.vehicles],
      ["Fahrzeugtypen", d.vehicleByType.size],
      ["Leitstellenbereiche", d.centers.length]
    ].map(([name2, n]) => `
           <div class="metric">
             ${name2}
             <strong>${fmt(n)}</strong>
           </div>
         `).join("")}
       </div>
     `;
    for (const [title, group] of [
      [
        "Gebäude nach Organisation",
        d.groups.building
      ],
      [
        "Fahrzeuge nach Organisation ihrer Wache",
        d.groups.vehicle
      ]
    ]) {
      html += `
         <h3>${title}</h3>
       ` + table(
        [
          ["Organisation"],
          ["Anzahl", true]
        ],
        sorted(group).map(([name2, n]) => `
           <tr>
             <td>${esc(name2)}</td>
             <td class="num">${fmt(n)}</td>
           </tr>
         `).join(""),
        ["75%", "25%"]
      );
    }
    return html;
  }
  function renderStatisticsList({ state, stationFilters, charts, filter, pageRows, effectiveBuildingName: effectiveBuildingName2, statusButton, statistics = { familyRows, vehicleRows } }) {
    const d = state.data;
    let html = "";
    if (["buildingtypes", "vehicletypes"].includes(
      state.tab
    )) {
      html += charts();
    }
    let rows = [];
    if (state.tab === "buildingtypes") {
      rows = statistics.familyRows(d);
    }
    if (state.tab === "vehicletypes") {
      rows = statistics.vehicleRows(d);
    }
    if (state.tab === "stations") {
      rows = d.stations.filter((s) => stationFilterMatches(s, stationFilters)).map((s) => ({
        ...s,
        count: s.vehicles
      }));
    }
    if (state.tab === "centers") {
      rows = d.centers.filter((c) => centerFilterMatches(c, stationFilters)).map((c) => ({
        ...c,
        count: c.vehicles
      }));
    }
    const sorting = tableSorting(state, state.tab);
    rows = sorting.rows(filter(rows));
    const { items, pageCtl } = pageRows(rows);
    html += `
       <div class="notice">
         ${fmt(rows.length)} Einträge ·
         ${PAGE_ROWS} pro Seite ·
         Stand:
         ${esc(d.loadedAt.toLocaleString("de-DE"))}
       </div>
     `;
    if (state.tab === "buildingtypes") {
      let body = "";
      for (const r of items) {
        const can = [
          "fire",
          "rescue",
          "police"
        ].includes(r.key);
        const open = state.openB.has(r.key);
        const stations = d.stations.filter(
          (s) => s.familyKey === r.key
        );
        const active = (list) => list.filter((s) => s.enabled === true).length;
        const cells = (p, list) => `
                        <td class="num">
                            ${fmt(p.count)}
                        </td>

                        <td class="num">
                            ${fmt(active(list))} / ${fmt(p.count)}
                        </td>

                        <td class="num">
                            ${fmt(p.vehicles)}
                        </td>

                        <td class="num">
                            ${fmt(p.personal)}
                        </td>

                        <td class="num">
                            ${fmt(p.active)} / ${fmt(p.bought)}
                        </td>
                    `;
        body += `
    <tr>
        <td>
            ${can ? `
                <button
                   class="linkbtn"
                    data-building="${esc(r.key)}"
                    title="Normal- und Kleinwachen aufklappen"
                >
                    ${open ? "▾" : "▸"} ${esc(r.name)}
                </button>

                <button
                    class="lssstat-detail-btn"
                    data-building-detail="${esc(r.key)}"
                    title="Alle einzelnen Wachen anzeigen"
                >
                    Wachen anzeigen
                </button>
            ` : `
                <button
                    class="linkbtn"
                    data-building-detail="${esc(r.key)}"
                >
                    ${esc(r.name)}
                </button>
            `}
        </td>

        ${cells(r, stations)}
    </tr>
`;
        if (can && open) {
          for (const [key, label] of [
            ["normal", "normal"],
            ["small", "Kleinwache"]
          ]) {
            const part = stations.filter(
              (s) => s.small === (key === "small")
            );
            body += `
                                <tr class="subrow">
                                    <td class="indent">
                                        ↳ ${esc(label)}
                                    </td>

                                    ${cells(r[key], part)}
                                </tr>
                            `;
          }
        }
      }
      html += table(
        [
          ["Gebäudetyp"],
          ["Gebäude", true],
          ["Aktiv / Gesamt", true],
          ["Fahrzeuge", true],
          ["Personal", true],
          ["Erweiterungen Aktiv / Gekauft", true]
        ],
        body,
        ["29%", "10%", "15%", "11%", "12%", "23%"],
        "",
        sorting
      );
    }
    if (state.tab === "vehicletypes") {
      html += table(
        [
          ["Fahrzeugtyp"],
          ["Gesamt", true],
          ["Status 2", true],
          ["Status 6", true],
          ["Ø je Wache", true]
        ],
        items.map((r) => `
           <tr>
             <td>
               <button
                 class="linkbtn"
                 data-vehicle="${esc(r.id)}"
               >${esc(r.name)}</button>
             </td>

             <td class="num">
               ${fmt(r.count)}
             </td>

             <td class="num">
               ${fmt(r.status2)}
             </td>

             <td class="num">
               ${fmt(r.status6)}
             </td>

             <td class="num">
               ${r.avg === null ? "—" : r.avg.toLocaleString("de-DE", {
          maximumFractionDigits: 2
        })}
             </td>
           </tr>
         `).join(""),
        ["39%", "14%", "14%", "14%", "19%"],
        "",
        sorting
      );
    }
    if (state.tab === "stations") {
      html += table(
        [
          ["Wache"],
          ["Gebäudetyp"],
          ["Ausbaustufe"],
          ["Fahrzeuge", true],
          ["Personal Ist / Soll", true],
          ["Personalwerbung"],
          ["Zusammensetzung"],
          ["Aktivstatus"]
        ],
        items.map((r) => {
          const target = r.personalTarget === null || !Number.isFinite(r.personalTarget) ? "—" : fmt(r.personalTarget);
          const hiring2 = r.hiringAutomatic === true ? "Automatisch" : r.hiringAutomatic === false ? "Manuell" : "Unbekannt";
          const phase = r.hiringPhase !== null && Number.isInteger(r.hiringPhase) && r.hiringPhase >= 0 && r.hiringPhase <= 3 ? `Phase ${r.hiringPhase}` : "Phase unbekannt";
          return `
                <tr>
                    <td>${hrefB(r)}</td>

                    <td>${esc(effectiveBuildingName2(r))}</td>

                    <td>${buildingLevelView(r)}</td>

                    <td class="num">
                        ${fmt(r.count)}
                    </td>

                    <td class="num">
                        ${fmt(r.personal)} / ${target}
                    </td>

                    <td>
                        <div>${hiring2}</div>
                        <div class="muted"
                            style="font-size:14px">
                            ${phase}
                        </div>
                    </td>

                    <td>
                        ${detailEntries(
            r.byType,
            "Fahrzeuge"
          )}
                    </td>
                    <td>${statusButton("building", r.id, r.name, r.enabled)}</td>
                </tr>
            `;
        }).join(""),
        ["24%", "16%", "10%", "7%", "12%", "12%", "11%", "8%"],
        "",
        sorting
      );
    }
    if (state.tab === "centers") {
      html += table(
        [
          ["Leitstellenbereich"],
          ["Gebäude", true],
          ["Fahrzeuge", true],
          ["Zusammensetzung"],
          ["Aktivstatus"],
          ["Eigener Bereich"]
        ],
        items.map((r) => `
           <tr>
             <td>
               ${r.id === "ohne" ? esc(r.name) : `
                   <a
                     href="/buildings/${encodeURIComponent(r.id)}"
                     target="_blank"
                     rel="noopener"
                   >${esc(r.name)}</a>
                 `}
             </td>

             <td class="num">
               ${fmt(r.buildings)}
             </td>

             <td class="num">
               ${fmt(r.vehicles)}
             </td>

             <td>
               ${detailEntries(
          r.byBuilding,
          "Gebäude"
        )}

               ${detailEntries(
          r.byVehicle,
          "Fahrzeuge"
        )}
             </td>
             <td>${r.id === "ohne" ? "—" : statusButton("building", r.id, r.name, r.enabled)}</td>
             <td>${r.id === "ohne" ? "—" : statusButton("own", r.id, r.name, r.ownMissions)}</td>
           </tr>
         `).join(""),
        ["25%", "9%", "9%", "25%", "16%", "16%"],
        "",
        sorting
      );
    }
    html += pageCtl;
    return html;
  }

  // src/ui/shell.js
  function estimatedRemaining(batch, now = Date.now()) {
    if (!batch || batch.phase !== "running") return "";
    const done = batch.changed + batch.skipped + batch.errors;
    if (done >= batch.total) return "Restzeit: < 1 Sek.";
    if (!Number.isFinite(batch.startedAt) || done < 2 || now <= batch.startedAt) return "Restzeit: wird ermittelt …";
    const seconds = Math.max(1, Math.ceil((now - batch.startedAt) / 1e3 / done * (batch.total - done)));
    const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
    return "Restzeit: ca. " + (h ? h + " Std. " + m + " Min." : m ? m + " Min. " + s + " Sek." : s + " Sek.");
  }
  function batchProgressView(batch, stopping = false, now = Date.now()) {
    if (!batch) return null;
    const processed = batch.changed + batch.skipped + batch.errors;
    const percent = batch.total ? Math.min(100, Math.floor(processed / batch.total * 100)) : 0;
    const phase = stopping && batch.phase === "running" ? "stopping" : batch.phase;
    const status = {
      preparing: "Wird vorbereitet",
      running: "Läuft",
      stopping: "Stopp nach aktueller Anfrage",
      done: "Fertig",
      aborted: "Abgebrochen",
      error: "Fehler – Daten vollständig neu laden"
    }[phase];
    return {
      phase,
      processed,
      percent,
      title: `${batch.label} · ${status}`,
      count: `${fmt(processed)} / ${fmt(batch.total)} (${percent} %)`,
      changed: `${fmt(batch.changed)} geändert`,
      skipped: `${fmt(batch.skipped)} übersprungen`,
      errors: `${fmt(batch.errors)} Fehler`,
      eta: phase === "running" ? estimatedRemaining(batch, now) : "",
      unit: batch.unit ?? "",
      detail: batch.detail ?? ""
    };
  }
  function createShell({ css, state, render, load, exportCSV, onSearchChange, title = "LSS Statistik-Dashboard" }) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    const launcher = document.createElement("button");
    launcher.id = "lssstat-launcher";
    launcher.type = "button";
    launcher.textContent = "📊 Statistik";
    const navItem = document.createElement("li");
    navItem.id = "lssstat-nav-item";
    navItem.append(launcher);
    const navbar = document.querySelector(
      "#navbar-main-collapse > ul"
    );
    if (navbar) {
      navbar.append(navItem);
    } else {
      navItem.classList.add("lssstat-fallback");
      document.body.append(navItem);
    }
    const root = document.createElement("section");
    root.id = "lssstat-root";
    root.setAttribute("role", "dialog");
    root.setAttribute(
      "aria-label",
      title
    );
    root.innerHTML = `
   <header>
     <h2>📊 ${title}</h2>
     <button id="lssstat-close">✕ Schließen</button>
   </header>

   <div class="toolbar">
     <button class="primary" id="lssstat-load">
       Daten laden / aktualisieren
     </button>

     <button id="lssstat-cancel" disabled>
       Abbrechen
     </button>

     <button id="lssstat-export" disabled>
       CSV exportieren
     </button>

     <input
       id="lssstat-search"
       placeholder="Tabelle durchsuchen ..."
     >

     <span id="lssstat-progress" class="muted">
       Noch nicht geladen
     </span>
     <div id="lssstat-batch-progress" hidden>
       <div class="batch-progress-head">
         <span id="lssstat-batch-title" role="status"></span>
         <span id="lssstat-batch-count"></span>
       </div>
       <progress id="lssstat-batch-bar" max="100" value="0" aria-label="Fortschritt der Massenaktion"></progress>
       <div class="batch-progress-details">
         <span id="lssstat-batch-changed"></span>
         <span id="lssstat-batch-skipped"></span>
         <span id="lssstat-batch-errors"></span>
         <span id="lssstat-batch-unit"></span>
         <span id="lssstat-batch-eta"></span>
         <span id="lssstat-batch-detail"></span>
       </div>
     </div>
   </div>

   <nav class="tabs"></nav>
   <main class="body" id="lssstat-content"></main>
 `;
    document.body.append(root);
    const $ = (s) => root.querySelector(s);
    function renderBatchProgress() {
      const view = batchProgressView(state.batchProgress, state.writing && state.stopWrite);
      const panel = $("#lssstat-batch-progress");
      panel.hidden = !view;
      $("#lssstat-progress").hidden = Boolean(view);
      if (!view) return;
      panel.dataset.phase = view.phase;
      for (const key of ["title", "count", "changed", "skipped", "errors", "unit", "eta", "detail"]) {
        const el = $(`#lssstat-batch-${key}`);
        if (el && el.textContent !== view[key]) el.textContent = view[key];
      }
      $("#lssstat-batch-bar").value = view.percent;
    }
    const progress = (s) => {
      $("#lssstat-progress").textContent = s;
      renderBatchProgress();
    };
    const theme = () => {
      root.dataset.theme = document.body.classList.contains("dark") ? "dark" : "light";
    };
    const clearSearch = () => {
      state.search = "";
      $("#lssstat-search").value = "";
    };
    launcher.onclick = () => {
      theme();
      root.style.display = "flex";
      render();
    };
    $("#lssstat-close").onclick = () => {
      root.style.display = "none";
    };
    $("#lssstat-load").onclick = load;
    $("#lssstat-cancel").onclick = () => state.loadAbort?.abort();
    $("#lssstat-export").onclick = exportCSV;
    $("#lssstat-search").oninput = (e) => {
      state.search = e.target.value;
      onSearchChange();
      state.page = 0;
      render();
    };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && root.style.display === "flex" && !state.writing) {
        root.style.display = "none";
      }
    });
    new MutationObserver(theme).observe(
      document.body,
      {
        attributes: true,
        attributeFilter: ["class"]
      }
    );
    return { root, $, progress, clearSearch, renderBatchProgress };
  }

  // src/ui/action-log.js
  function renderLogEntry(entry) {
    const text = String(typeof entry === "object" && entry !== null ? entry.text ?? "" : entry).replace(/\r?\n/g, " ");
    const vehicleId = typeof entry === "object" && entry !== null ? String(entry.vehicleId ?? "") : "";
    if (!/^[1-9]\d*$/.test(vehicleId)) return esc(text);
    const token = "#" + vehicleId + ":", index = text.indexOf(token);
    if (index < 0) return esc(text);
    return esc(text.slice(0, index)) + '<a class="lssstat-log-vehicle" href="/vehicles/' + vehicleId + '/zuweisung" target="_blank" rel="noopener noreferrer" title="Personalzuweisung öffnen">#' + vehicleId + "</a>" + esc(text.slice(index + token.length - 1));
  }
  function renderActionLog({ id, generation = 0, entries, label = "Änderungsprotokoll", defaultOpen = false }) {
    if (!entries?.length) return "";
    return '<details id="' + esc(id) + '" class="lssstat-action-log" data-log-generation="' + esc(generation) + '" ' + (defaultOpen ? "open" : "") + "><summary>" + esc(label) + " (" + fmt(entries.length) + ')</summary><div id="' + esc(id) + '-scroll" class="lssstat-action-log-scroll" tabindex="0" aria-label="' + esc(label) + ' – scrollbare Einträge">' + entries.map((entry) => '<div class="lssstat-action-log-entry">' + renderLogEntry(entry) + "</div>").join("") + "</div></details>";
  }
  function createLogState() {
    const saved = /* @__PURE__ */ new Map();
    function capture(root) {
      for (const details of root.querySelectorAll(".lssstat-action-log")) {
        const scroll = details.querySelector(".lssstat-action-log-scroll");
        const generation = details.dataset.logGeneration;
        const prev = saved.get(details.id);
        const same = prev?.generation === generation;
        let top = same ? prev.top : null, left = same ? prev.left : 0;
        if (details.open && scroll?.clientHeight) {
          const atBottom = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 2;
          top = atBottom ? null : scroll.scrollTop;
          left = scroll.scrollLeft;
        }
        saved.set(details.id, { generation, open: details.open, top, left });
      }
    }
    function restore(root) {
      for (const details of root.querySelectorAll(".lssstat-action-log")) {
        const scroll = details.querySelector(".lssstat-action-log-scroll");
        const prev = saved.get(details.id);
        const same = prev?.generation === details.dataset.logGeneration;
        if (same) details.open = prev.open;
        let top = same ? prev.top : null, left = same ? prev.left : 0;
        const apply = () => {
          if (details.open && scroll?.clientHeight) {
            scroll.scrollTop = top ?? scroll.scrollHeight;
            scroll.scrollLeft = left;
          }
        };
        details.addEventListener("toggle", () => {
          if (details.isConnected && details.open) apply();
        });
        scroll?.addEventListener("scroll", () => {
          if (!details.open || !scroll.clientHeight) return;
          top = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 2 ? null : scroll.scrollTop;
          left = scroll.scrollLeft;
        });
        apply();
      }
    }
    return { capture, restore };
  }

  // src/ui/charts.js
  function arcPath(a, b) {
    const r = 88;
    const cx = 110;
    const cy = 110;
    const pos = (t) => [
      cx + r * Math.cos(t),
      cy + r * Math.sin(t)
    ];
    const start = a * 2 * Math.PI - Math.PI / 2;
    const end = b * 2 * Math.PI - Math.PI / 2;
    const p1 = pos(start);
    const p2 = pos(end);
    return `
     M ${cx} ${cy}
     L ${p1[0]} ${p1[1]}
     A ${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1
       ${p2[0]} ${p2[1]}
     Z
   `;
  }
  function createCharts({ state, root, chartData: chartData2 }) {
    function chart(org, kind) {
      const rows = chartData2(org, kind);
      const total = rows.reduce(
        (s, r) => s + r.n,
        0
      );
      if (!total) {
        return `
       <section class="chart">
         <h3>${esc(org)}</h3>
         Keine Einträge
       </section>
     `;
      }
      let start = 0;
      const paths = rows.map((r, i) => {
        const a = start;
        start += r.n / total;
        const b = start;
        if (rows.length === 1) {
          return `
         <circle
           class="pie-segment"
           data-slice="${i}"
           cx="110" cy="110" r="88"
           fill="${COLORS[i % COLORS.length]}"
         ></circle>
       `;
        }
        return `
       <path
         class="pie-segment"
         data-slice="${i}"
         d="${arcPath(a, b)}"
         fill="${COLORS[i % COLORS.length]}"
       ></path>
     `;
      }).join("");
      return `
     <section
       class="chart"
       data-chart="${esc(org)}"
     >
       <h3>
         ${esc(org)}
         <span class="muted">
           (${fmt(total)})
         </span>
       </h3>

       <div class="chartrow">
         <svg
           class="pie"
           viewBox="0 0 220 220"
           role="img"
           aria-label="Kreisdiagramm ${esc(org)}"
         >
           ${paths}

           <circle
             cx="110" cy="110" r="51"
             fill="var(--panel)"
             pointer-events="none"
           ></circle>

           <text
             class="pie-center"
             x="110" y="107"
             fill="var(--text)"
             font-size="13"
             text-anchor="middle"
             pointer-events="none"
           >${fmt(total)} gesamt</text>

           <text
             class="pie-value"
             x="110" y="130"
             fill="var(--text)"
             font-size="13"
             text-anchor="middle"
             pointer-events="none"
           ></text>
         </svg>

         <div class="legend">
           ${rows.map((r, i) => `
             <div
               class="legenditem"
               data-slice="${i}"
             >
               <span
                 class="swatch"
                 style="background:${COLORS[i % COLORS.length]}"
               ></span>

               <span>
                 ${esc(r.name)}:
                 <b>
                   ${state.mode === "relative" ? (100 * r.n / total).toLocaleString(
        "de-DE",
        { maximumFractionDigits: 2 }
      ) + " %" : fmt(r.n)}
                 </b>

                 ${kind === "buildingtypes" && r.small ? `
                     <div class="muted">
                       davon ${state.mode === "relative" ? (100 * r.small / r.n).toLocaleString("de-DE", {
        maximumFractionDigits: 2
      }) + " %" : fmt(r.small)} Kleinwachen
                     </div>
                   ` : ""}
               </span>
             </div>
           `).join("")}
         </div>
       </div>

       <div class="chart-focus muted">
         Über ein Segment oder die Legende fahren.
       </div>
     </section>
   `;
    }
    function charts() {
      const chartOrgs = [
        "Feuerwehr",
        "Rettungsdienst",
        "Polizei",
        "THW"
      ];
      return `
        <div class="toolbar" style="margin:10px 0">
            <button
                id="lssstat-charts"
                class="${state.charts ? "primary" : ""}"
            >
                ${state.charts ? "Diagramme ausblenden" : "Kuchendiagramme anzeigen"}
            </button>

            ${state.charts ? `
                <button
                    data-mode="absolute"
                    class="${state.mode === "absolute" ? "primary" : ""}"
                >
                    Absolut
                </button>

                <button
                    data-mode="relative"
                    class="${state.mode === "relative" ? "primary" : ""}"
                >
                    Relativ (100 %)
                </button>

                <span class="muted">
                    Unter ${MIN_CHART_COUNT} → Sonstige
                </span>
            ` : ""}
        </div>

        ${state.charts ? `
            <div class="charts">
                ${chartOrgs.map((org) => chart(org, state.tab)).join("")}
            </div>
        ` : ""}
    `;
    }
    function bindCharts() {
      for (const node of root.querySelectorAll(
        "[data-chart]"
      )) {
        const rows = chartData2(
          node.dataset.chart,
          state.tab
        );
        const total = rows.reduce(
          (s, r) => s + r.n,
          0
        );
        const focus = (i) => {
          node.querySelectorAll("[data-slice]").forEach((el) => {
            el.classList.toggle(
              "active",
              +el.dataset.slice === i
            );
          });
          const x = rows[i];
          node.querySelector(".pie-center").textContent = x ? x.name.slice(0, 18) : `${fmt(total)} gesamt`;
          node.querySelector(".pie-value").textContent = x ? `${fmt(x.n)} · ${(100 * x.n / total).toLocaleString(
            "de-DE",
            { maximumFractionDigits: 2 }
          )} %` : "";
          node.querySelector(".chart-focus").textContent = x ? `${x.name}: ${fmt(x.n)} (${(100 * x.n / total).toLocaleString(
            "de-DE",
            { maximumFractionDigits: 2 }
          )} %)${x.small ? ` · davon ${fmt(x.small)} Kleinwachen` : ""}` : "Über ein Segment oder die Legende fahren.";
        };
        node.querySelectorAll("[data-slice]").forEach((el) => {
          el.onmouseenter = () => focus(+el.dataset.slice);
          el.onmouseleave = () => focus(-1);
          el.onfocus = () => focus(+el.dataset.slice);
          el.onblur = () => focus(-1);
        });
      }
    }
    return { charts, bindCharts };
  }

  // src/core/api.js
  var external = (url) => new Promise(
    (ok, fail) => GM_xmlhttpRequest({
      method: "GET",
      url,
      timeout: 18e3,
      onload: (r) => {
        try {
          if (r.status !== 200) {
            throw Error(`HTTP ${r.status}`);
          }
          ok(JSON.parse(r.responseText));
        } catch (e) {
          fail(e);
        }
      },
      onerror: () => fail(Error("Metadaten-Netzwerkfehler")),
      ontimeout: () => fail(Error("Metadaten-Timeout"))
    })
  );
  async function fetchJSON(url, signal) {
    let last;
    for (let i = 0; i < 3; i++) {
      if (signal.aborted) {
        throw Error("Abgebrochen");
      }
      try {
        const r = await fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([
            signal,
            AbortSignal.timeout(3e4)
          ]),
          headers: {
            Accept: "application/json"
          }
        });
        if (!r.ok) {
          throw Error("HTTP " + r.status);
        }
        return await r.json();
      } catch (e) {
        if (signal.aborted) throw e;
        last = e;
        if (i < 2) {
          await sleep(700 * (i + 1));
        }
      }
    }
    throw last;
  }
  function safeNext(url) {
    if (!url) return null;
    const u = new URL(url, location.origin);
    if (u.origin !== location.origin || !/^\/api\/v2\/(buildings|vehicles)(?:\.json)?$/.test(
      u.pathname
    )) {
      throw Error("Ungültiger Seitenverweis");
    }
    return u.pathname + u.search;
  }
  async function allPages(kind, signal, onProgress = () => {
  }) {
    let url = `/api/v2/${kind}?limit=${PAGE_LIMIT}` + (kind === "vehicles" ? "&include_image_url=false" : "");
    const rows = [];
    const ids = /* @__PURE__ */ new Set();
    const pages = /* @__PURE__ */ new Set();
    let total = null;
    for (let page = 1; url && page <= 1e4; page++) {
      if (pages.has(url)) {
        throw Error("Wiederholte API-Seite");
      }
      pages.add(url);
      onProgress(
        `${kind === "vehicles" ? "Fahrzeuge" : "Gebäude"}: Seite ${page}, ${fmt(rows.length)} geladen`
      );
      const data = await fetchJSON(url, signal);
      const list = Array.isArray(data) ? data : data.result;
      if (!Array.isArray(list)) {
        throw Error("Unerwartetes API-Format");
      }
      const paging = data.paging || data.pagination || {};
      if (paging.count_total != null && Number.isFinite(+paging.count_total)) {
        total = +paging.count_total;
      }
      for (const row of list) {
        if (row?.id == null || ids.has(String(row.id))) {
          throw Error("Ungültige oder doppelte ID");
        }
        ids.add(String(row.id));
        rows.push(row);
      }
      url = safeNext(paging.next_page);
      if (!list.length && url) {
        throw Error("Leere Folgeseite");
      }
      if (!url && total !== null && rows.length !== total) {
        throw Error(
          `Unvollständige Antwort: ${rows.length}/${total}`
        );
      }
      if (!url && total === null && list.length === PAGE_LIMIT) {
        throw Error(
          "Vollständigkeit nicht prüfbar"
        );
      }
    }
    if (url) {
      throw Error("Zu viele Seiten");
    }
    return rows;
  }

  // src/core/datastore.js
  function addToIndex(index, key, value) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(value);
  }
  function compile(buildings, vehicles, bmeta, vmeta) {
    const stations = [];
    const byBuilding = /* @__PURE__ */ new Map();
    const families = /* @__PURE__ */ new Map();
    const centers = /* @__PURE__ */ new Map();
    const extensions = /* @__PURE__ */ new Map();
    const vehicleByType = /* @__PURE__ */ new Map();
    const vehicleById = /* @__PURE__ */ new Map();
    const vehiclesByBuilding = /* @__PURE__ */ new Map();
    const extensionsByBuilding = /* @__PURE__ */ new Map();
    const rawExtensionsByBuilding = /* @__PURE__ */ new Map();
    const groups = {
      building: {},
      vehicle: {}
    };
    let missing2 = 0;
    const metaExt = (type2) => bmeta[type2]?.extensions;
    for (const b of buildings) {
      const typeId = String(b.building_type);
      const type2 = bmeta[typeId]?.caption || `Gebäudetyp ${typeId}`;
      const f = FAMILIES[typeId];
      const org = orgFor(typeId);
      const familyKey = f?.[0] || `type:${typeId}`;
      const familyName = f?.[1] || type2;
      const small = Boolean(
        b.small_building === true || f?.[3]
      );
      const levelType = effectiveBuildingType({ typeId, small });
      const rawLevel = b.level;
      const rawMaxLevel = bmeta[levelType]?.maxLevel;
      const level = rawLevel != null && Number.isInteger(Number(rawLevel)) && Number(rawLevel) >= 0 ? Number(rawLevel) : null;
      const maxLevel = rawMaxLevel != null && Number.isInteger(Number(rawMaxLevel)) && Number(rawMaxLevel) >= 0 ? Number(rawMaxLevel) : null;
      const center = String(
        b.leitstelle_building_id ?? "ohne"
      );
      const st = {
        id: String(b.id),
        name: String(
          b.caption || `Gebäude ${b.id}`
        ),
        type: type2,
        typeId,
        org,
        familyKey,
        familyName,
        small,
        center,
        enabled: typeof b.enabled === "boolean" ? b.enabled : null,
        ownMissions: typeof b.generate_own_missions === "boolean" ? b.generate_own_missions : null,
        // Ausbaustufe
        level,
        maxLevel,
        vehicles: 0,
        // Personal und Personalwerbung
        personal: Number(b.personal_count) || 0,
        personalTarget: b.personal_count_target == null ? null : Number(b.personal_count_target),
        hiringAutomatic: typeof b.hiring_automatic === "boolean" ? b.hiring_automatic : null,
        hiringPhase: b.hiring_phase == null ? null : Number(b.hiring_phase),
        extBought: 0,
        extActive: 0,
        byType: {}
      };
      stations.push(st);
      byBuilding.set(st.id, st);
      if (Array.isArray(b.extensions)) rawExtensionsByBuilding.set(st.id, b.extensions.map((e) => e && typeof e === "object" ? { ...e } : e));
      inc(groups.building, org);
      if (!families.has(familyKey)) {
        families.set(familyKey, {
          key: familyKey,
          name: familyName,
          org,
          count: 0,
          normal: {
            count: 0,
            vehicles: 0,
            personal: 0,
            active: 0,
            bought: 0
          },
          small: {
            count: 0,
            vehicles: 0,
            personal: 0,
            active: 0,
            bought: 0
          }
        });
      }
      const fam = families.get(familyKey);
      fam.count++;
      const part = fam[small ? "small" : "normal"];
      part.count++;
      part.personal += st.personal;
      if (!centers.has(center)) {
        centers.set(center, {
          id: center,
          buildings: 0,
          vehicles: 0,
          byBuilding: {},
          byVehicle: {}
        });
      }
      const c = centers.get(center);
      c.buildings++;
      inc(c.byBuilding, type2);
      const seen = /* @__PURE__ */ new Set();
      for (const x of Array.isArray(b.extensions) ? b.extensions : []) {
        if (!x || typeof x !== "object") {
          continue;
        }
        const caption = String(
          x.caption || `Erweiterung ${x.type_id ?? "?"}`
        );
        const typeKey = String(x.type_id ?? "?");
        const key = `${familyKey}::${typeId}::${typeKey}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const definitions = metaExt(typeId);
        let index = null;
        if (Array.isArray(definitions)) {
          const matches = definitions.map((m, i) => ({ m, i })).filter(
            ({ m }) => m && String(m.caption) === caption
          );
          if (matches.length === 1) {
            index = matches[0].i;
          }
        }
        if (!extensions.has(key)) {
          extensions.set(key, {
            key,
            caption,
            org,
            familyKey,
            familyName,
            typeId,
            typeKey,
            sites: []
          });
        }
        const ex = extensions.get(key);
        const site = {
          buildingId: st.id,
          center,
          available: x.available === true,
          enabled: x.enabled === true,
          metaIndex: index,
          caption,
          typeKey
        };
        ex.sites.push(site);
        addToIndex(extensionsByBuilding, st.id, site);
        st.extBought++;
        part.bought++;
        if (site.available && site.enabled) {
          st.extActive++;
          part.active++;
        }
      }
    }
    const compactVehicles = [];
    for (const v of vehicles) {
      const typeId = String(v.vehicle_type);
      const type2 = vmeta[typeId]?.caption || `Fahrzeugtyp ${typeId}`;
      const buildingId = String(v.building_id ?? "");
      const st = byBuilding.get(buildingId);
      const cv = {
        id: String(v.id),
        name: String(
          v.caption || `${type2} #${v.id}`
        ),
        type: type2,
        typeId,
        buildingId,
        assignment: trailerAssignment(v),
        // Fehlende oder ungültige Zähler niemals als 0 interpretieren.
        assignedPersonnel: Number.isSafeInteger(v.assigned_personnel_count) && v.assigned_personnel_count >= 0 ? v.assigned_personnel_count : null,
        maxPersonnelOverride: v.max_personnel_override == null ? null : Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1,
        status: v.fms_real ?? v.fms ?? v.state ?? null
      };
      compactVehicles.push(cv);
      vehicleById.set(cv.id, cv);
      addToIndex(vehiclesByBuilding, buildingId, cv);
      if (!vehicleByType.has(typeId)) {
        vehicleByType.set(typeId, []);
      }
      vehicleByType.get(typeId).push(cv);
      inc(
        groups.vehicle,
        st?.org || "Weitere"
      );
      if (st) {
        st.vehicles++;
        inc(st.byType, type2);
        families.get(st.familyKey)[st.small ? "small" : "normal"].vehicles++;
        const c = centers.get(st.center);
        c.vehicles++;
        inc(c.byVehicle, type2);
      } else {
        missing2++;
      }
    }
    const centerRows = [...centers.values()].map((c) => ({
      ...c,
      enabled: byBuilding.get(c.id)?.enabled ?? null,
      ownMissions: byBuilding.get(c.id)?.ownMissions ?? null,
      name: c.id === "ohne" ? "Ohne Leitstellenzuordnung" : byBuilding.get(c.id)?.name || `Leitstelle ${c.id}`
    }));
    return {
      stations,
      byBuilding,
      families: [...families.values()],
      familyByKey: families,
      centers: centerRows,
      centerById: new Map(centerRows.map((c) => [c.id, c])),
      vehiclesByBuilding,
      extensionsByBuilding,
      rawExtensionsByBuilding,
      extensions: [...extensions.values()],
      vehicleByType,
      vehicleById,
      buildingMeta: bmeta,
      vehicleMeta: vmeta,
      compactVehicles,
      groups,
      buildings: buildings.length,
      vehicles: vehicles.length,
      missing: missing2,
      loadedAt: /* @__PURE__ */ new Date(),
      warnings: []
    };
  }
  function updateLocalExtension(data, s, current) {
    const newAvailable = current.available === true;
    const newEnabled = current.enabled === true;
    const matches = (data.extensionsByBuilding.get(String(s.buildingId)) || []).filter((site) => String(site.typeKey) === String(s.typeKey) && String(site.caption) === String(s.caption));
    if (matches.length !== 1) {
      throw new Error(
        "Lokale Erweiterung nicht eindeutig gefunden. Bitte Daten neu laden."
      );
    }
    const original = matches[0];
    const oldActive = original.available === true && original.enabled === true;
    const newActive = newAvailable && newEnabled;
    const difference = Number(newActive) - Number(oldActive);
    original.available = newAvailable;
    original.enabled = newEnabled;
    const station = data.byBuilding.get(
      String(s.buildingId)
    );
    if (station && difference !== 0) {
      station.extActive += difference;
      const family = data.familyByKey.get(station.familyKey);
      if (family) {
        const section = family[station.small ? "small" : "normal"];
        section.active += difference;
      }
    }
    console.log(
      "[LSS Statistik] Erweiterung aktualisiert:",
      s.caption,
      "Gebäude:",
      s.buildingId,
      "Aktiv:",
      newActive
    );
  }
  function createDataStore() {
    let data = null;
    let revision = 0;
    function building(id) {
      const result = data?.byBuilding.get(String(id));
      if (!result) throw Error("Wache nicht gefunden");
      return result;
    }
    function vehicle(id) {
      const result = data?.vehicleById.get(String(id));
      if (!result) throw Error("Fahrzeug nicht im Statistikmodell");
      return result;
    }
    return {
      get data() {
        return data;
      },
      get revision() {
        return revision;
      },
      replace(snapshot) {
        data = snapshot;
        revision++;
      },
      updateExtension(site, confirmed) {
        updateLocalExtension(data, site, confirmed);
        const raw = data.rawExtensionsByBuilding.get(String(site.buildingId))?.find((e) => String(e.type_id) === String(site.typeKey) && e.caption === site.caption);
        if (raw) {
          raw.available = confirmed.available === true;
          raw.enabled = confirmed.enabled === true;
        }
        revision++;
      },
      // Nur den serverseitig bestätigten neuen Erweiterungseintrag übernehmen.
      addPurchasedExtension(id, fresh, after) {
        const st = building(id), buildingId = st.id;
        const keyId = (e) => String(e?.type_id ?? "");
        const typeKey = keyId(fresh), caption = String(fresh?.caption ?? "");
        const rawBefore = data.rawExtensionsByBuilding.get(buildingId);
        const sites = data.extensionsByBuilding.get(buildingId) ?? [];
        const family = data.familyByKey.get(st.familyKey);
        const part = family?.[st.small ? "small" : "normal"];
        if (!Array.isArray(rawBefore) || !Array.isArray(after) || !part || !/^\d+$/.test(typeKey) || !caption || after.length !== rawBefore.length + 1 || sites.length !== rawBefore.length || new Set(after.map(keyId)).size !== after.length || rawBefore.some((e) => keyId(e) === typeKey) || !after.some((e) => keyId(e) === typeKey && e.caption === caption) || rawBefore.some((e) => !after.some((x) => keyId(x) === keyId(e) && x.caption === e.caption)) || sites.some((e) => !rawBefore.some((x) => keyId(x) === e.typeKey && x.caption === e.caption)))
          throw Error("Bestätigte Erweiterung nicht eindeutig in Statistik übernehmbar");
        const current = after.find((e) => keyId(e) === typeKey);
        const key = st.familyKey + "::" + st.typeId + "::" + typeKey;
        let ex = data.extensions.find((e) => e.key === key);
        if (ex && (ex.caption !== caption || ex.sites.some((e) => e.buildingId === buildingId)))
          throw Error("Erweiterungsindex widersprüchlich");
        const defs = data.buildingMeta[st.typeId]?.extensions;
        const matches = Array.isArray(defs) ? defs.map((m, i) => ({ m, i })).filter(({ m }) => m && String(m.caption) === caption) : [];
        const site = {
          buildingId,
          center: st.center,
          available: current.available === true,
          enabled: current.enabled === true,
          metaIndex: matches.length === 1 ? matches[0].i : null,
          caption,
          typeKey
        };
        for (const previous of sites) {
          const live = after.find((e) => keyId(e) === previous.typeKey);
          if (previous.available !== (live.available === true) || previous.enabled !== (live.enabled === true))
            updateLocalExtension(data, previous, live);
        }
        if (!ex) {
          ex = {
            key,
            caption,
            org: st.org,
            familyKey: st.familyKey,
            familyName: st.familyName,
            typeId: st.typeId,
            typeKey,
            sites: []
          };
          data.extensions.push(ex);
        }
        ex.sites.push(site);
        addToIndex(data.extensionsByBuilding, buildingId, site);
        st.extBought++;
        part.bought++;
        if (site.available && site.enabled) {
          st.extActive++;
          part.active++;
        }
        data.rawExtensionsByBuilding.set(buildingId, after.map((e) => ({ ...e })));
        revision++;
      },
      // Eine neue, eindeutig bestätigte Fahrzeug-ID in sämtliche Statistikindizes aufnehmen.
      addPurchasedVehicle(raw) {
        const id = String(raw?.id), typeId = String(raw?.vehicle_type), buildingId = String(raw?.building_id);
        if (!/^[1-9]\d*$/.test(id) || !/^\d+$/.test(typeId) || data.vehicleById.has(id)) throw Error("Neue Fahrzeug-ID nicht eindeutig");
        const st = building(buildingId), family = data.familyByKey.get(st.familyKey), center = data.centerById.get(st.center);
        if (!family || !center || !data.vehicleMeta[typeId]) throw Error("Statistikindizes nicht eindeutig");
        const type2 = data.vehicleMeta[typeId].caption;
        const cv = {
          id,
          typeId,
          type: type2,
          buildingId,
          name: String(raw.caption || type2 + " #" + id),
          assignment: trailerAssignment(raw),
          assignedPersonnel: Number.isSafeInteger(raw.assigned_personnel_count) && raw.assigned_personnel_count >= 0 ? raw.assigned_personnel_count : null,
          maxPersonnelOverride: raw.max_personnel_override == null ? null : Number.isSafeInteger(raw.max_personnel_override) ? raw.max_personnel_override : -1,
          status: raw.fms_real ?? raw.fms ?? raw.state ?? null
        };
        data.compactVehicles.push(cv);
        data.vehicleById.set(id, cv);
        addToIndex(data.vehiclesByBuilding, buildingId, cv);
        addToIndex(data.vehicleByType, typeId, cv);
        inc(data.groups.vehicle, st.org);
        st.vehicles++;
        inc(st.byType, type2);
        family[st.small ? "small" : "normal"].vehicles++;
        center.vehicles++;
        inc(center.byVehicle, type2);
        data.vehicles++;
        revision++;
      },
      updateBuildingLevel(id, level) {
        const st = building(id);
        if (!Number.isSafeInteger(level) || level < 0 || !Number.isSafeInteger(st.maxLevel) || level > st.maxLevel) throw Error("Ungültige bestätigte Ausbaustufe");
        st.level = level;
        revision++;
      },
      updateBuildingStatus(id, prop, value) {
        if (!["enabled", "ownMissions"].includes(prop)) throw Error("Unbekannter Gebäudestatus");
        building(id)[prop] = value;
        const center = data.centerById.get(String(id));
        if (center) center[prop] = value;
        revision++;
      },
      updateVehicleStatus(id, value) {
        vehicle(id).status = value;
        revision++;
      },
      updateTrailerAssignment(id, assignment) {
        vehicle(id).assignment = assignment;
        revision++;
      },
      updatePersonnel(id, confirmed) {
        const local = building(id);
        if (confirmed.personal_count_target != null && Number.isFinite(
          Number(confirmed.personal_count_target)
        )) {
          local.personalTarget = Number(confirmed.personal_count_target);
        }
        if (typeof confirmed.hiring_automatic === "boolean") {
          local.hiringAutomatic = confirmed.hiring_automatic;
        }
        if (confirmed.hiring_phase != null && Number.isInteger(
          Number(confirmed.hiring_phase)
        )) {
          local.hiringPhase = Number(confirmed.hiring_phase);
        }
        revision++;
      }
    };
  }

  // src/app.js
  function startApp(options) {
    "use strict";
    const { css, management = null } = options;
    if (window.top !== window.self || document.getElementById("lssstat-launcher")) return;
    const dataStore = createDataStore();
    const stationFilters = {
      station: "all",
      stationCenter: "all",
      stationType: "all",
      center: "all",
      own: "all"
    };
    const statusState = { needsReload: false, message: "" };
    const state = {
      get data() {
        return dataStore.data;
      },
      tab: "overview",
      detail: null,
      search: "",
      page: 0,
      charts: false,
      mode: "absolute",
      center: "all",
      openB: /* @__PURE__ */ new Set(),
      openE: /* @__PURE__ */ new Set(),
      loading: false,
      loadAbort: null,
      writing: false,
      stopWrite: false,
      writeNeedsRefresh: false,
      writeLog: [],
      batchProgress: null,
      pending: null,
      detailStatus: "all",
      tableSort: /* @__PURE__ */ Object.create(null),
      buildingCenter: "all",
      buildingStatus: "all",
      buildingSize: "all",
      personnelCenter: "all",
      personnelType: "all",
      personnelFilter: "all",
      personnelTarget: null,
      personnelDefaults: management?.loadPersonnelDefaults() ?? {},
      personnelDefaultsOpen: false,
      personnelPhase: null,
      // Default follows confirmed premium status until explicitly chosen.
      personnelPending: null,
      personnelMessage: "",
      buildingBulkPending: null
    };
    const statistics = createStatisticsCache(dataStore);
    const chartData2 = (org, kind) => statistics.chartData(state.data, org, kind);
    const { root, $, progress, clearSearch, renderBatchProgress } = createShell({
      css,
      state,
      render,
      load,
      exportCSV,
      title: management ? "LSS Verwaltungs-Dashboard" : "LSS Statistik-Dashboard (nur lesend)",
      onSearchChange: () => {
        trailerUI.pending = null;
      }
    });
    const { pageRows } = createPagination(state);
    const filter = createSearchFilter(state);
    const { charts, bindCharts } = createCharts({ state, root, chartData: chartData2 });
    const actionManager = management?.createActionManager({ state, render, needsReload: () => statusState.needsReload }) ?? { singleBusy: false };
    const buildingManager = management?.createBuildingManager({
      state,
      dataStore,
      statusState,
      actionManager,
      render,
      progress,
      scrollToTop: () => {
        $("#lssstat-content").scrollTop = 0;
      }
    });
    const vehicleManager = management?.createVehicleManager({ state, dataStore, statusState });
    const { detailFilters, buildingTypeDetail, vehicleDetail, statusButton, decorateStatusViews, bindBuildingActions } = createStatusViews({
      readOnly: !management,
      state,
      statusState,
      stationFilters,
      actionManager,
      buildingManager,
      vehicleManager,
      pageRows,
      $,
      render
    });
    const extensionManager = management?.createExtensionManager({ state, dataStore, actionManager, render, progress });
    const { extOverview, extDetail, writeDialog, bindExtensions } = createExtensionViews({
      readOnly: !management,
      state,
      pageRows,
      detailFilters,
      render,
      clearSearch,
      extensionManager
    });
    const trailerUI = {
      prefs: management?.loadTrailerPreferences() ?? {},
      open: false,
      center: "all",
      type: "all",
      status: "all",
      pending: null,
      message: ""
    };
    const scrollToTop = () => {
      $("#lssstat-content").scrollTop = 0;
    };
    const personnelManager = management?.createPersonnelManager({ state, dataStore, actionManager, render, progress, scrollToTop });
    const { personnelView, bindPersonnel } = management?.createPersonnelViews({ state, actionManager, personnelManager, pageRows, render }) ?? {};
    const { personnelAssignmentView, bindPersonnelAssignment } = management?.createPersonnelAssignmentViews({ state, pageRows, render }) ?? {};
    const { purchaseView, bindPurchase } = management?.createPurchaseViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    const { expansionView, bindExpansion } = management?.createExpansionViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    const { extensionBuildView, bindExtensionBuild } = management?.createExtensionBuildViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    let extensionBuildMode = false;
    const trailerManager = management?.createTrailerManager({ state, trailerUI, statusState, actionManager, dataStore, render, progress, scrollToTop });
    const { trailerView, bindTrailers } = management?.createTrailerViews({ state, trailerUI, trailerManager, pageRows, render }) ?? {};
    async function load() {
      if (state.loading || state.writing || actionManager.singleBusy) return;
      trailerUI.pending = null;
      state.batchProgress = null;
      state.loading = true;
      state.loadAbort = new AbortController();
      $("#lssstat-load").disabled = true;
      $("#lssstat-cancel").disabled = false;
      progress("Lade ...");
      try {
        const meta = await Promise.allSettled([
          external(
            "https://api.lss-manager.de/de_DE/buildings"
          ),
          external(
            "https://api.lss-manager.de/de_DE/vehicles"
          )
        ]);
        const bm = meta[0].status === "fulfilled" ? meta[0].value : {};
        const vm = meta[1].status === "fulfilled" ? meta[1].value : {};
        const b = await allPages(
          "buildings",
          state.loadAbort.signal,
          progress
        );
        const v = await allPages(
          "vehicles",
          state.loadAbort.signal,
          progress
        );
        if (state.loadAbort.signal.aborted) {
          throw Error("Abgebrochen");
        }
        const d = compile(b, v, bm, vm);
        if (meta.some((x) => x.status === "rejected")) {
          d.warnings.push(
            "Metadaten teilweise nicht geladen. " + (management ? "Erweiterungen ohne eindeutige Zuordnung sind nicht schaltbar." : "Typbezeichnungen können unvollständig sein.")
          );
        }
        if (d.missing) {
          d.warnings.push(
            `${fmt(d.missing)} Fahrzeuge ohne bekannte Wache.`
          );
        }
        dataStore.replace(d);
        state.writeNeedsRefresh = false;
        statusState.needsReload = false;
        statusState.message = "";
        trailerUI.message = "";
        state.pending = null;
        state.personnelPending = null;
        state.buildingBulkPending = null;
        if (management) {
          const groups = new Set(management.trailerCatalog(d).groups.map((g) => g.key));
          if (!groups.has(trailerUI.type)) trailerUI.type = "all";
          if (!d.centers.some((c) => c.id === trailerUI.center)) trailerUI.center = "all";
        }
        state.detail = null;
        state.page = 0;
        state.openB.clear();
        state.openE.clear();
        clearSearch();
        progress(
          `Fertig: ${fmt(d.buildings)} Gebäude, ${fmt(d.vehicles)} Fahrzeuge`
        );
        state.loading = false;
        render();
      } catch (e) {
        progress("Fehler: " + e.message);
        $("#lssstat-content").insertAdjacentHTML(
          "afterbegin",
          `<div class="notice error">
         ${esc(e.message)} –
         vorherige Statistik bleibt erhalten.
       </div>`
        );
      } finally {
        state.loading = false;
        state.loadAbort = null;
        $("#lssstat-load").disabled = false;
        $("#lssstat-cancel").disabled = true;
      }
    }
    const tabs = [
      ["overview", "Übersicht"],
      ["buildingtypes", "Gebäudetypen"],
      ["vehicletypes", "Fahrzeugtypen"],
      ["extensions", "Erweiterungen"],
      ["stations", "Einzelne Wachen"],
      ...management ? [["personnel", "Personalwerbung"], ["personnel-assignment", "Personalzuweisung"], ["trailers", "Anhängerzuweisung"], ["expansion", "Wachenausbau"], ["purchase", "Fahrzeugbeschaffung"]] : [],
      ["centers", "Leitstellenbereiche"]
    ];
    let lastNavigationHTML;
    const actionLogs = createLogState();
    let lastWriteLog = null, writeLogGeneration = 0;
    function render() {
      renderBatchProgress();
      const content = $("#lssstat-content");
      actionLogs.capture(content);
      if (lastWriteLog !== state.writeLog) {
        lastWriteLog = state.writeLog;
        writeLogGeneration++;
      }
      const navigation = $(".tabs");
      const navigationHTML = tabs.map(
        ([id, n]) => `
       <button
         data-tab="${id}"
         class="${state.tab === id ? "active" : ""}"
         ${state.writing || actionManager.singleBusy ? "disabled" : ""}
       >${n}</button>
     `
      ).join("");
      if (lastNavigationHTML !== navigationHTML) {
        navigation.innerHTML = navigationHTML;
        lastNavigationHTML = navigationHTML;
      }
      $("#lssstat-export").disabled = !state.data || state.tab === "overview" || state.tab === "personnel-assignment" || state.tab === "expansion" || state.tab === "purchase" || state.tab === "extensions" && extensionBuildMode || state.writing;
      $("#lssstat-load").disabled = state.loading || state.writing || actionManager.singleBusy;
      if (!state.data) {
        content.innerHTML = `
       <div class="notice">
         Klicke auf „Daten laden / aktualisieren“.
       </div>
     `;
        bind();
        return;
      }
      const d = state.data;
      let html = d.warnings.map((w) => `
     <div class="notice">
       ${esc(w)}
     </div>
   `).join("");
      if (management && state.writing) {
        html += `
       <div class="notice">
         Änderungen laufen …
         <button id="lssstat-stop">
           Nach aktueller Anfrage stoppen
         </button>
       </div>
     `;
      }
      if (management && state.writeLog.length) {
        html += renderActionLog({
          id: "lssstat-write-log",
          generation: writeLogGeneration,
          entries: state.writeLog,
          label: "Ereignisprotokoll",
          defaultOpen: state.batchProgress?.label?.startsWith("Personal") || state.batchProgress?.label === "Erweiterungen bauen"
        });
      }
      if (management && state.pending) {
        html += writeDialog();
      }
      if (extensionBuildView && state.tab === "extensions") {
        const lock = state.loading || state.writing || state.pending || actionManager.singleBusy ? "disabled" : "";
        html += '<div class="toolbar"><button data-ext-mode="manage" ' + lock + ' class="' + (!extensionBuildMode ? "primary" : "") + '">Aktivieren / Deaktivieren</button><button data-ext-mode="build" ' + lock + ' class="' + (extensionBuildMode ? "primary" : "") + '">Erweiterungen bauen</button></div>';
      }
      if (extensionBuildView && state.tab === "extensions" && extensionBuildMode) {
        html += extensionBuildView();
      } else if (management && state.tab === "trailers") {
        html += trailerView();
      } else if (management && state.tab === "personnel") {
        html += personnelView();
      } else if (management && state.tab === "purchase") {
        html += purchaseView?.() ?? "";
      } else if (management && state.tab === "expansion") {
        html += expansionView?.() ?? "";
      } else if (management && state.tab === "personnel-assignment") {
        html += personnelAssignmentView();
      } else if (state.tab === "buildingtypes" && state.detail?.kind === "building") {
        html += buildingTypeDetail();
      } else if (state.tab === "vehicletypes" && state.detail?.kind === "vehicle") {
        html += vehicleDetail();
      } else if (state.tab === "extensions" && state.detail?.kind === "extension") {
        html += extDetail();
      } else if (state.tab === "overview") {
        html += renderOverview(d);
      } else if (state.tab === "extensions") {
        html += extOverview();
      } else {
        html += renderStatisticsList({
          state,
          stationFilters,
          charts,
          filter,
          pageRows,
          effectiveBuildingName,
          statusButton,
          statistics
        });
      }
      content.innerHTML = html;
      actionLogs.restore(content);
      bind();
      decorateStatusViews();
    }
    function bind() {
      const c = $("#lssstat-content");
      if (management && state.tab === "trailers") bindTrailers(c);
      if (management && state.tab === "purchase" && state.data) bindPurchase?.(c);
      if (management && state.tab === "expansion" && state.data) bindExpansion?.(c);
      if (extensionBuildView && state.tab === "extensions" && state.data) {
        if (extensionBuildMode) bindExtensionBuild(c);
        c.querySelectorAll("[data-ext-mode]").forEach((b) => b.onclick = () => {
          if (state.loading || state.writing || state.pending || actionManager.singleBusy) return;
          extensionBuildMode = b.dataset.extMode === "build";
          state.detail = null;
          state.page = 0;
          render();
        });
      }
      if (management && state.tab === "personnel") bindPersonnel(c);
      if (management && state.tab === "personnel-assignment" && state.data) bindPersonnelAssignment(c);
      $(".tabs").querySelectorAll("[data-tab]").forEach((b) => {
        b.onclick = () => {
          state.tab = b.dataset.tab;
          state.detail = null;
          state.pending = null;
          state.buildingBulkPending = null;
          state.personnelPending = null;
          trailerUI.pending = null;
          state.page = 0;
          clearSearch();
          render();
        };
      });
      c.querySelector("#lssstat-detail-status")?.addEventListener("change", (e) => {
        state.detailStatus = e.target.value;
        state.page = 0;
        render();
      });
      c.querySelectorAll("[data-sort-table][data-sort-key]").forEach((button) => {
        button.onclick = () => {
          const { sortTable, sortKey } = button.dataset;
          if (changeTableSort(state, sortTable, sortKey)) {
            render();
            c.scrollTop = 0;
            [...c.querySelectorAll("[data-sort-table][data-sort-key]")].find((b) => b.dataset.sortTable === sortTable && b.dataset.sortKey === sortKey)?.focus();
          }
        };
      });
      c.querySelector("#lssstat-charts")?.addEventListener("click", () => {
        state.charts = !state.charts;
        render();
      });
      c.querySelectorAll("[data-mode]").forEach((b) => {
        b.onclick = () => {
          state.mode = b.dataset.mode;
          render();
        };
      });
      c.querySelectorAll("[data-step]").forEach((b) => {
        b.onclick = () => {
          state.page += Number(b.dataset.step);
          render();
          c.scrollTop = 0;
        };
      });
      c.querySelectorAll("[data-page]").forEach((button) => {
        button.onclick = () => {
          state.page = Number(button.dataset.page);
          render();
          c.scrollTop = 0;
        };
      });
      c.querySelectorAll("[data-building-detail]").forEach((b) => {
        b.onclick = () => {
          state.detail = {
            kind: "building",
            id: b.dataset.buildingDetail,
            name: b.textContent.trim()
          };
          state.page = 0;
          state.buildingCenter = "all";
          state.buildingStatus = "all";
          state.buildingSize = "all";
          state.buildingBulkPending = null;
          clearSearch();
          render();
        };
      });
      bindBuildingActions(c);
      c.querySelectorAll("[data-building]").forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.building;
          if (state.openB.has(k)) {
            state.openB.delete(k);
          } else {
            state.openB.add(k);
          }
          render();
        };
      });
      c.querySelectorAll("[data-vehicle]").forEach((b) => {
        b.onclick = () => {
          state.detail = {
            kind: "vehicle",
            id: b.dataset.vehicle,
            name: b.textContent.trim()
          };
          state.page = 0;
          clearSearch();
          state.detailStatus = "all";
          render();
        };
      });
      c.querySelector("#lssstat-back")?.addEventListener("click", () => {
        state.detail = null;
        state.pending = null;
        state.buildingBulkPending = null;
        state.page = 0;
        clearSearch();
        render();
      });
      bindExtensions(c);
      if (management) c.querySelector("#lssstat-stop")?.addEventListener("click", () => {
        if (!actionManager.stop()) return;
        progress(
          "Wird nach aktueller Anfrage angehalten …"
        );
      });
      bindCharts();
    }
    function exportCSV() {
      if (state.tab === "personnel-assignment" || state.tab === "expansion" || state.tab === "purchase" || state.tab === "extensions" && extensionBuildMode) return;
      const csv = buildCSV({ state, stationFilters, filter, personnelManager, trailerManager, statistics });
      downloadCSV(csv, state.tab);
    }
    render();
  }

  // src/ui/styles.css
  var styles_default = `\r
 #lssstat-launcher {\r
   display:block!important;\r
   position:static!important;\r
   padding:15px!important;\r
   margin:0!important;\r
   background:transparent!important;\r
   color:white!important;\r
   border:0!important;\r
   box-shadow:none!important;\r
   font:14px system-ui!important;\r
   cursor:pointer!important;\r
 }\r
\r
 #lssstat-launcher:hover {\r
   background:#0002!important;\r
 }\r
\r
 #lssstat-nav-item.lssstat-fallback {\r
   position:fixed!important;\r
   left:18px!important;\r
   bottom:18px!important;\r
   z-index:2147483600!important;\r
   background:#b8242e!important;\r
   border-radius:9px!important;\r
   list-style:none!important;\r
 }\r
\r
 #lssstat-root {\r
   --bg:#14181e;\r
   --panel:#202630;\r
   --alt:#252c36;\r
   --head:#363f4b;\r
   --text:#f0f3f6;\r
   --muted:#afbac7;\r
   --line:#414955;\r
   --input:#292f39;\r
   --link:#ffa0a5;\r
   --hover:#343d49;\r
   --notice:#262d37;\r
   --red:#b8242e;\r
\r
   position:fixed!important;\r
   inset:3vh 3vw!important;\r
   z-index:2147483601!important;\r
   display:none;\r
   flex-direction:column!important;\r
   overflow:hidden!important;\r
   border-radius:14px!important;\r
   border:1px solid var(--line)!important;\r
   background:var(--bg)!important;\r
   color:var(--text)!important;\r
   font:16px/1.5 system-ui,sans-serif!important;\r
   box-shadow:0 20px 70px #000b!important;\r
   color-scheme:dark!important;\r
 }\r
\r
 #lssstat-root[data-theme=light] {\r
   --bg:#f3f5f8;\r
   --panel:#fff;\r
   --alt:#f5f7fa;\r
   --head:#e5e9ee;\r
   --text:#202631;\r
   --muted:#64717e;\r
   --line:#d3dbe5;\r
   --input:#fff;\r
   --link:#a6212e;\r
   --hover:#e9edf2;\r
   --notice:#e8edf3;\r
   color-scheme:light!important;\r
 }\r
\r
 #lssstat-root * {\r
   box-sizing:border-box!important;\r
 }\r
\r
 #lssstat-root header {\r
   display:flex!important;\r
   align-items:center!important;\r
   justify-content:space-between!important;\r
   gap:10px!important;\r
   flex-wrap:wrap!important;\r
   padding:12px 18px!important;\r
   background:linear-gradient(\r
     100deg,#b8242e,#751722\r
   )!important;\r
   color:white!important;\r
 }\r
\r
 #lssstat-root h2 {\r
   font:700 21px system-ui!important;\r
   color:white!important;\r
   margin:0!important;\r
 }\r
\r
 #lssstat-root h3 {\r
   font-size:21px!important;\r
   color:var(--text)!important;\r
   margin:15px 0 10px!important;\r
 }\r
\r
 #lssstat-root button,\r
 #lssstat-root input,\r
 #lssstat-root select {\r
   font:inherit!important;\r
   min-height:34px!important;\r
   border:1px solid var(--line)!important;\r
   border-radius:7px!important;\r
   padding:7px 10px!important;\r
   background:var(--input)!important;\r
   color:var(--text)!important;\r
 }\r
\r
 #lssstat-root button {\r
   cursor:pointer!important;\r
   font-weight:600!important;\r
 }\r
 #lssstat-root button.lssstat-detail-btn {\r
    min-height: 26px !important;\r
    padding: 3px 9px !important;\r
    margin-left: 12px !important;\r
    font-size: 13px !important;\r
    font-weight: 500 !important;\r
    color: var(--muted) !important;\r
    background: var(--panel) !important;\r
    border: 1px solid var(--line) !important;\r
}\r
\r
#lssstat-root button.lssstat-detail-btn:hover {\r
    color: var(--text) !important;\r
    border-color: var(--link) !important;\r
}\r
\r
  /* ==========================================\r
     STATUSBUTTONS – AKTIV / INAKTIV\r
     ========================================== */\r
\r
  #lssstat-root button.lssstat-status-active {\r
    background: rgba(63, 142, 106, 0.18) !important;\r
    border: 1px solid rgba(95, 170, 130, 0.48) !important;\r
    color: #91d5aa !important;\r
    font-weight: 600 !important;\r
    min-width: 92px !important;\r
    transition: background .15s ease, border-color .15s ease !important;\r
  }\r
\r
  #lssstat-root button.lssstat-status-inactive {\r
    background: rgba(184, 91, 94, 0.18) !important;\r
    border: 1px solid rgba(200, 110, 115, 0.48) !important;\r
    color: #eba0a4 !important;\r
    font-weight: 600 !important;\r
    min-width: 92px !important;\r
    transition: background .15s ease, border-color .15s ease !important;\r
  }\r
\r
  #lssstat-root button.lssstat-status-active:hover:not(:disabled) {\r
    background: rgba(63, 142, 106, 0.30) !important;\r
    border-color: #73b791 !important;\r
  }\r
\r
  #lssstat-root button.lssstat-status-inactive:hover:not(:disabled) {\r
    background: rgba(184, 91, 94, 0.30) !important;\r
    border-color: #d18b90 !important;\r
  }\r
\r
  /* Angepasste Farben für den Light Mode */\r
\r
  #lssstat-root[data-theme=light] button.lssstat-status-active {\r
    background: #e1f1e7 !important;\r
    border-color: #a5cbb3 !important;\r
    color: #276b46 !important;\r
  }\r
\r
  #lssstat-root[data-theme=light] button.lssstat-status-inactive {\r
    background: #f8e6e7 !important;\r
    border-color: #dbafb2 !important;\r
    color: #97454c !important;\r
  }\r
\r
\r
 #lssstat-root button:disabled {\r
   opacity:.42!important;\r
   cursor:default!important;\r
 }\r
\r
 #lssstat-root button:hover:not(:disabled) {\r
   border-color:#df6870!important;\r
   background:var(--hover)!important;\r
 }\r
\r
 #lssstat-root button.primary,\r
 #lssstat-root .tabs button.active {\r
   background:var(--red)!important;\r
   border-color:#e45760!important;\r
   color:white!important;\r
 }\r
\r
 #lssstat-root .toolbar,\r
 #lssstat-root .tabs {\r
   display:flex!important;\r
   gap:8px!important;\r
   flex-wrap:wrap!important;\r
   align-items:center!important;\r
   padding:10px 17px!important;\r
   background:var(--panel)!important;\r
   border-bottom:1px solid var(--line)!important;\r
 }\r
\r
 /* Zentraler Fortschritt für bestätigte Massenaktionen */\r
 #lssstat-root #lssstat-batch-progress {\r
   flex:1 1 270px;\r
   max-width:540px;\r
   min-width:0;\r
   display:grid;\r
   gap:3px;\r
   font-size:12px;\r
   line-height:1.35;\r
   color:var(--text);\r
   --batch-color:#d5a848;\r
   --batch-ok:#91d5aa;\r
   --batch-error:#ee858b;\r
 }\r
 #lssstat-root #lssstat-batch-progress[hidden],\r
 #lssstat-root #lssstat-progress[hidden] {display:none!important;}\r
 #lssstat-root[data-theme=light] #lssstat-batch-progress {\r
   --batch-ok:#247344;\r
   --batch-error:#ad2632;\r
 }\r
 #lssstat-root #lssstat-batch-progress[data-phase="done"] {--batch-color:var(--batch-ok);}\r
 #lssstat-root #lssstat-batch-progress[data-phase="error"] {--batch-color:var(--batch-error);}\r
 #lssstat-root #lssstat-batch-progress[data-phase="preparing"],\r
 #lssstat-root #lssstat-batch-progress[data-phase="aborted"] {--batch-color:var(--muted);}\r
 #lssstat-root .batch-progress-head {\r
   display:flex;\r
   justify-content:space-between;\r
   align-items:baseline;\r
   flex-wrap:wrap;\r
   gap:2px 10px;\r
   font-weight:600;\r
 }\r
 #lssstat-root #lssstat-batch-count {white-space:nowrap;font-variant-numeric:tabular-nums;}\r
 #lssstat-root #lssstat-batch-bar {\r
   appearance:none;\r
   display:block;\r
   width:100%;\r
   height:7px;\r
   border:0;\r
   border-radius:999px;\r
   overflow:hidden;\r
   background:var(--line);\r
   color:var(--batch-color);\r
 }\r
 #lssstat-root #lssstat-batch-bar::-webkit-progress-bar {background:var(--line);}\r
 #lssstat-root #lssstat-batch-bar::-webkit-progress-value {background:var(--batch-color);border-radius:999px;}\r
 #lssstat-root #lssstat-batch-bar::-moz-progress-bar {background:var(--batch-color);border-radius:999px;}\r
 #lssstat-root .batch-progress-details {display:flex;flex-wrap:wrap;gap:2px 10px;color:var(--muted);}\r
 #lssstat-root #lssstat-batch-changed {color:var(--batch-ok);}\r
 #lssstat-root #lssstat-batch-progress[data-phase="error"] #lssstat-batch-errors {color:var(--batch-error);}\r
\r
 #lssstat-root .body {\r
   flex:1!important;\r
   min-height:0!important;\r
   overflow:auto!important;\r
   padding:16px 18px!important;\r
   background:var(--bg)!important;\r
   color:var(--text)!important;\r
 }\r
\r
 #lssstat-root .notice {\r
   padding:10px 13px!important;\r
   background:var(--notice)!important;\r
   color:var(--text)!important;\r
   border:1px solid var(--line)!important;\r
   border-radius:8px!important;\r
   margin:0 0 12px!important;\r
   font-size:16px!important;\r
 }\r
\r
 #lssstat-root .error {\r
   border-color:#d24f5b!important;\r
 }\r
\r
 #lssstat-root .muted {\r
   color:var(--muted)!important;\r
 }\r
\r
 #lssstat-root .metrics {\r
   display:grid!important;\r
   grid-template-columns:\r
     repeat(auto-fit,minmax(175px,1fr))!important;\r
   gap:12px!important;\r
   margin:12px 0 20px!important;\r
 }\r
\r
 #lssstat-root .metric,\r
 #lssstat-root .chart {\r
   background:var(--panel)!important;\r
   color:var(--text)!important;\r
   border:1px solid var(--line)!important;\r
   border-radius:11px!important;\r
   padding:15px!important;\r
 }\r
\r
 #lssstat-root .metric strong {\r
   display:block!important;\r
   font-size:29px!important;\r
   color:var(--text)!important;\r
 }\r
\r
 #lssstat-root .tablebox {\r
   width:100%!important;\r
   overflow-x:auto!important;\r
   border:1px solid var(--line)!important;\r
   border-radius:9px!important;\r
 }\r
\r
 #lssstat-root table {\r
   width:100%!important;\r
   border-collapse:collapse!important;\r
   table-layout:fixed!important;\r
   color:var(--text)!important;\r
   background:var(--panel)!important;\r
 }\r
\r
 #lssstat-root th,\r
 #lssstat-root td {\r
   padding:9px 12px!important;\r
   border-bottom:1px solid var(--line)!important;\r
   color:var(--text)!important;\r
   vertical-align:top!important;\r
   font-size:18px!important;\r
   overflow-wrap:anywhere!important;\r
 }\r
\r
 #lssstat-root th {\r
   background:var(--head)!important;\r
   text-align:left!important;\r
 }\r
\r
 #lssstat-root tr:nth-child(even) td {\r
   background:var(--alt)!important;\r
 }\r
\r
 #lssstat-root tr:hover td {\r
   background:var(--hover)!important;\r
 }\r
\r
 #lssstat-root .num {\r
   text-align:right!important;\r
   white-space:nowrap!important;\r
   font-variant-numeric:tabular-nums!important;\r
 }\r
\r
 #lssstat-root .linkbtn {\r
   border:0!important;\r
   min-height:0!important;\r
   padding:0!important;\r
   background:transparent!important;\r
   color:var(--link)!important;\r
   font-size:18px!important;\r
   text-decoration:underline!important;\r
 }\r
\r
 #lssstat-root a,\r
 #lssstat-root summary {\r
   color:var(--link)!important;\r
   cursor:pointer!important;\r
 }\r
\r
 #lssstat-root .subrow td {\r
   font-size:18px!important;\r
   color:var(--muted)!important;\r
 }\r
\r
 #lssstat-root .indent {\r
   padding-left:30px!important;\r
 }\r
\r
 #lssstat-root .pager {\r
   display:flex!important;\r
   gap:12px!important;\r
   align-items:center!important;\r
   justify-content:center!important;\r
   margin:15px!important;\r
 }\r
\r
 #lssstat-root .charts {\r
   display:grid!important;\r
   grid-template-columns:\r
     repeat(auto-fit,minmax(410px,1fr))!important;\r
   gap:14px!important;\r
   margin:15px 0!important;\r
 }\r
\r
 #lssstat-root .chartrow {\r
   display:flex!important;\r
   gap:16px!important;\r
   align-items:center!important;\r
   flex-wrap:wrap!important;\r
 }\r
\r
 #lssstat-root .legend {\r
   flex:1!important;\r
   min-width:170px!important;\r
   max-height:300px!important;\r
   overflow:auto!important;\r
 }\r
\r
 #lssstat-root .legenditem {\r
   display:flex!important;\r
   gap:8px!important;\r
   align-items:flex-start!important;\r
   margin:5px 0!important;\r
   font-size:14px!important;\r
   cursor:pointer!important;\r
   padding:3px!important;\r
   border-radius:5px!important;\r
 }\r
\r
 #lssstat-root .legenditem.active {\r
   background:var(--hover)!important;\r
   font-weight:700!important;\r
 }\r
\r
 #lssstat-root .swatch {\r
   width:11px!important;\r
   height:11px!important;\r
   min-width:11px!important;\r
   margin-top:5px!important;\r
   border-radius:3px!important;\r
 }\r
\r
 #lssstat-root .pie {\r
   width:220px!important;\r
   height:220px!important;\r
   flex:none!important;\r
   overflow:visible!important;\r
 }\r
\r
 #lssstat-root .pie-segment {\r
   cursor:pointer!important;\r
   transition:transform .12s ease,\r
     opacity .12s ease!important;\r
   transform-box:fill-box!important;\r
   transform-origin:center!important;\r
 }\r
\r
 #lssstat-root .pie-segment.active {\r
   transform:scale(1.035)!important;\r
   filter:brightness(1.16)!important;\r
   stroke:var(--panel)!important;\r
   stroke-width:2px!important;\r
 }\r
\r
 /* ==========================================\r
   AUSBAUSTUFEN\r
   ========================================== */\r
\r
#lssstat-root .level-info {\r
    min-width: 65px !important;\r
    max-width: 120px !important;\r
}\r
\r
#lssstat-root .level-text {\r
    font-size: 15px !important;\r
    font-weight: 600 !important;\r
    white-space: nowrap !important;\r
}\r
\r
#lssstat-root .level-track {\r
    width: 100% !important;\r
    height: 6px !important;\r
    margin-top: 5px !important;\r
    background: var(--line) !important;\r
    border-radius: 4px !important;\r
    overflow: hidden !important;\r
}\r
\r
#lssstat-root .level-fill {\r
    height: 100% !important;\r
    background: var(--red) !important;\r
    border-radius: 4px !important;\r
}\r
\r
#lssstat-root .level-fill.complete {\r
    background: #47986c !important;\r
}\r
 /* ==========================================\r
   PERSONALVERWALTUNG\r
   ========================================== */\r
\r
#lssstat-root .personnel-defaults {\r
    border: 1px solid var(--line) !important;\r
    background: var(--panel) !important;\r
    border-radius: 9px !important;\r
    padding: 12px 15px !important;\r
    margin: 12px 0 !important;\r
}\r
\r
#lssstat-root .personnel-defaults summary {\r
    font-size: 16px !important;\r
    font-weight: 600 !important;\r
    cursor: pointer !important;\r
    user-select: none !important;\r
}\r
\r
#lssstat-root .personnel-defaults-content {\r
    margin-top: 15px !important;\r
}\r
\r
#lssstat-root .personnel-defaults-table {\r
    max-width: 700px !important;\r
}\r
\r
#lssstat-root .personnel-defaults-table td {\r
    vertical-align: middle !important;\r
    padding: 6px 12px !important;\r
    font-size: 16px !important;\r
}\r
\r
#lssstat-root .personnel-defaults-table input {\r
    width: 110px !important;\r
}\r
\r
#lssstat-root .personnel-defaults-footer {\r
    display: flex !important;\r
    align-items: center !important;\r
    flex-wrap: wrap !important;\r
    gap: 12px !important;\r
    margin-top: 12px !important;\r
}\r
\r
#lssstat-root .lssstat-personnel-table {\r
    min-width: 1100px !important;\r
}\r
\r
#lssstat-root .lssstat-personnel-table td {\r
    vertical-align: middle !important;\r
}\r
\r
#lssstat-root .lssstat-personnel-table .actions {\r
    flex-wrap: wrap !important;\r
}\r
\r
#lssstat-root .lssstat-personnel-table .actions button {\r
    font-size: 14px !important;\r
    padding: 5px 9px !important;\r
}\r
\r
 #lssstat-root .chart-focus {\r
   margin-top:10px!important;\r
   min-height:25px!important;\r
   font-size:14px!important;\r
   color:var(--text)!important;\r
 }\r
\r
 #lssstat-root .stat {\r
   display:inline-block!important;\r
   padding:3px 7px!important;\r
   background:var(--head)!important;\r
   color:var(--text)!important;\r
   border-radius:5px!important;\r
   font-size:18px!important;\r
 }\r
\r
 #lssstat-root .actionline {\r
   display:flex!important;\r
   gap:8px!important;\r
   align-items:center!important;\r
   flex-wrap:wrap!important;\r
 }\r
\r
 #lssstat-root .danger {\r
   border-color:#a82d39!important;\r
   color:#f08088!important;\r
 }\r
\r
 #lssstat-root .actions {\r
    display: flex !important;\r
    gap: 8px !important;\r
    align-items: center !important;\r
    flex-wrap: nowrap !important;\r
}\r
\r
 #lssstat-root .confirmbox {\r
   border:2px solid #b8242e!important;\r
   padding:14px!important;\r
   border-radius:10px!important;\r
   margin:12px 0!important;\r
   background:var(--panel)!important;\r
 }\r
 /* Breite Wachenliste mit horizontalem Scrollen */\r
\r
#lssstat-root .tablebox:has(\r
    table.lssstat-stations-table\r
) table {\r
    min-width: 1250px !important;\r
}\r
\r
 @media(max-width:700px) {\r
   #lssstat-root {\r
     inset:0!important;\r
     border-radius:0!important;\r
   }\r
\r
   #lssstat-root .charts {\r
     grid-template-columns:1fr!important;\r
   }\r
\r
   #lssstat-root .body {\r
     padding:10px!important;\r
   }\r
\r
   #lssstat-root table {\r
     min-width:650px!important;\r
   }\r
 }\r
\r
/* Shared sortable headers (both editions). */\r
#lssstat-root th button.lssstat-sort-header {\r
    display: inline-flex !important;\r
    min-height: 0 !important;\r
    align-items: center !important;\r
    gap: 5px !important;\r
    background: transparent !important;\r
    border: 0 !important;\r
    box-shadow: none !important;\r
    padding: 0 !important;\r
    margin: 0 !important;\r
    color: inherit !important;\r
    font: inherit !important;\r
    text-align: inherit !important;\r
    cursor: pointer !important;\r
    white-space: normal !important;\r
}\r
#lssstat-root .lssstat-sort-arrow { color: var(--muted); flex-shrink: 0; }\r
#lssstat-root th button.lssstat-sort-header.selected,\r
#lssstat-root th button.lssstat-sort-header:hover,\r
#lssstat-root th button.lssstat-sort-header.selected .lssstat-sort-arrow {\r
    color: var(--link) !important;\r
}\r
#lssstat-root th button.lssstat-sort-header:focus-visible { outline: 2px solid var(--link) !important; }\r
\r
/* Personalzuweisung: nur im Verwaltungs-Tab sichtbar. */\r
#lssstat-root #lssstat-assignment-settings input.assignment-switch {\r
    appearance: none !important;\r
    -webkit-appearance: none !important;\r
    display: inline-block !important;\r
    position: relative !important;\r
    width: 42px !important;\r
    height: 24px !important;\r
    min-height: 24px !important;\r
    padding: 0 !important;\r
    border-radius: 20px !important;\r
    background: var(--head) !important;\r
    vertical-align: middle !important;\r
    cursor: pointer !important;\r
}\r
#lssstat-root #lssstat-assignment-settings input.assignment-switch::after {\r
    content: '';\r
    position: absolute;\r
    top: 3px;\r
    left: 3px;\r
    width: 16px;\r
    height: 16px;\r
    border-radius: 50%;\r
    background: #fff;\r
    transition: transform .15s ease;\r
}\r
#lssstat-root #lssstat-assignment-settings input.assignment-switch:checked {\r
    background: var(--red) !important;\r
}\r
#lssstat-root #lssstat-assignment-settings input.assignment-switch:checked::after {\r
    transform: translateX(18px);\r
}\r
#lssstat-root #lssstat-assignment-settings input:disabled {\r
    opacity: .45 !important;\r
    cursor: not-allowed !important;\r
}\r
#lssstat-root #lssstat-assignment-settings input[type=number] {\r
    width: 100% !important;\r
    max-width: 130px !important;\r
}\r
\r
/* Gemeinsame Protokolle: zehn sichtbare Einträge, ältere per Scroll erreichbar. */\r
#lssstat-root .lssstat-action-log { margin: 6px 0; }\r
#lssstat-root .lssstat-action-log-scroll {\r
  box-sizing: content-box;\r
  line-height: 1.5;\r
  max-height: 15em;\r
  overflow: auto;\r
  white-space: pre;\r
  font-family: monospace;\r
  padding: 0 8px;\r
}\r
#lssstat-root .lssstat-action-log-entry {\r
  line-height: 1.5em;\r
  height: 1.5em;\r
  min-width: max-content;\r
}\r
#lssstat-root .lssstat-purchase-summary {\r
  margin-left: auto;\r
  font-weight: 600;\r
  color: var(--text, inherit);\r
}\r
\r
#lssstat-root .lssstat-log-vehicle { color: var(--link) !important; text-decoration: underline !important; cursor: pointer; }\r
\r
/* Einheitliche Auswahlkästchen in Erweiterungsbau, Fahrzeugkauf und Wachenausbau. */\r
#lssstat-root input[type="checkbox"][data-extbuild-station],\r
#lssstat-root input[type="checkbox"][data-extbuild-target],\r
#lssstat-root input[type="checkbox"][data-cart-select],\r
#lssstat-root input[type="checkbox"][data-exp-check],\r
#lssstat-root input[type="checkbox"]#cart-expand {\r
  box-sizing: border-box !important;\r
  width: 20px !important;\r
  height: 20px !important;\r
  min-width: 20px !important;\r
  min-height: 20px !important;\r
  margin: 3px 4px !important;\r
  vertical-align: middle !important;\r
  cursor: pointer;\r
}\r
#lssstat-root input[type="checkbox"]:disabled {\r
  cursor: not-allowed;\r
}\r
\r
/* Collapsible extension cart and catalog: keep section headings visibly clickable. */\r
#lssstat-root .extbuild-section { margin: 8px 0; }\r
#lssstat-root .extbuild-section > summary {\r
    cursor: pointer;\r
    font-size: 15px;\r
    font-weight: 600;\r
    padding: 8px 10px;\r
    background: var(--surface, transparent);\r
}\r
\r
/* Primary batch actions: independent of theme and the action's direction. */\r
#lssstat-root button.lssstat-bulk-action {\r
  background: var(--red) !important;\r
  color: #fff !important;\r
  border-color: #e45760 !important;\r
  min-height: 34px !important;\r
  font-weight: 600 !important;\r
}\r
#lssstat-root button.lssstat-bulk-action:hover:not(:disabled) {\r
  background: #991c25 !important;\r
  border-color: #e45760 !important;\r
  color: #fff !important;\r
}\r
#lssstat-root button.lssstat-bulk-action:disabled {\r
  opacity: .60 !important;\r
  cursor: default !important;\r
}\r
#lssstat-root button.lssstat-bulk-action:focus-visible {\r
  outline: 2px solid var(--link) !important;\r
  outline-offset: 2px !important;\r
}\r
#lssstat-root .lssstat-extension-purchase-bar .lssstat-purchase-summary {\r
  margin-left: auto;\r
  overflow-wrap: anywhere;\r
}\r
\r
/* Activation and deactivation commands share geometry, but use semantic colors. */\r
#lssstat-root button.lssstat-bulk-action[data-building-bulk="on"],\r
#lssstat-root button.lssstat-bulk-action[data-row-bulk="activate"],\r
#lssstat-root button.lssstat-bulk-action[data-bulk="activate"],\r
#lssstat-root button.lssstat-bulk-action[data-single][data-target="on"],\r
#lssstat-root button.lssstat-bulk-action[data-action-direction="activate"] {\r
  background: #237b48 !important;\r
  color: #fff !important;\r
  border-color: #42a76b !important;\r
}\r
#lssstat-root button.lssstat-bulk-action[data-building-bulk="on"]:hover:not(:disabled),\r
#lssstat-root button.lssstat-bulk-action[data-row-bulk="activate"]:hover:not(:disabled),\r
#lssstat-root button.lssstat-bulk-action[data-bulk="activate"]:hover:not(:disabled),\r
#lssstat-root button.lssstat-bulk-action[data-single][data-target="on"]:hover:not(:disabled),\r
#lssstat-root button.lssstat-bulk-action[data-action-direction="activate"]:hover:not(:disabled) {\r
  background: #186038 !important;\r
  color: #fff !important;\r
  border-color: #42a76b !important;\r
}\r
\r
/* Shared purchase toolbars: compact option, summary and consistent wrapping. */\r
#lssstat-root .lssstat-inline-check { display:inline-flex !important; align-items:center !important; gap:5px !important; cursor:pointer; }\r
#lssstat-root .lssstat-inline-check input[type="checkbox"] { padding:0 !important; flex:none; }\r
#lssstat-root .lssstat-plan-summary { margin-left:auto; font-weight:600; overflow-wrap:anywhere; min-width:0; }\r
#lssstat-root .lssstat-purchase-summary { min-width:0; overflow-wrap:anywhere; }\r
`;

  // src/entries/statistics.js
  startApp({ css: styles_default });
})();
