// ==UserScript==
// @name         LSS Verwaltungs-Dashboard
// @license      MIT
// @version      3.1.0
// @author       cpu99 x ChatGPT
// @description  Statistik-Dashboard und Fahrzeug- & Gebäudemanager mit Statusverwaltung und Personalverwalter, Anhängerzuweisung, Filtern und Diagrammen
// @namespace    local.lss.statistics
// @match        https://www.leitstellenspiel.de/
// @match        https://leitstellenspiel.de/
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      api.lss-manager.de
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Verwaltungs-Dashboard.user.js
// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Verwaltungs-Dashboard.user.js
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

  // src/core/config.js
  var MIN_CHART_COUNT = 10;
  var PAGE_LIMIT = 4e3;
  var PAGE_ROWS = 100;
  var PERSONNEL_FALLBACK = 80;
  var INITIAL_PERSONNEL_DEFAULTS = {
    0: 200,
    //Feuerwache
    18: 120,
    //Feuerwache (Klein)
    2: 80,
    // Rettungswache
    5: 40,
    //Rettungshubschrauberstation
    12: 140,
    //Schnelleinsatzgruppe (SEG)
    15: 50,
    //Wasserrettung
    20: 80,
    //Rettungswache (Klein)
    21: 35,
    // Rettungshundestaffel
    25: 100,
    //Bergrettungswache
    26: 30,
    //Seenotrettungswache
    28: 30,
    //Hubschrauberstation (Seenotrettung)
    6: 400,
    //Polizeiwache
    11: 300,
    //Bereitschaftspolizei
    13: 30,
    //Polizeihubschrauberstation
    17: 300,
    //Polizeisondereinheiten
    19: 400,
    //Polizeiwache (Klein)
    24: 100,
    //Reitersteffel
    29: 300,
    //Autobahnpoliezei
    9: 200
    //THW
  };
  var ACTION_DELAY_MS = 200;
  var ORGS = [
    "Feuerwehr",
    "Rettungsdienst",
    "Polizei",
    "THW",
    "Leitstellen",
    "Weitere"
  ];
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
  async function readExtensionState(s) {
    const id = Number(s.buildingId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error("Ungültige Gebäude-ID");
    }
    const url = `/api/v2/buildings?after=${id - 1}&limit=1`;
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });
    if (!response.ok) {
      throw new Error(
        `Gebäudeprüfung: HTTP ${response.status}`
      );
    }
    const payload = await response.json();
    const buildings = Array.isArray(payload) ? payload : payload.result;
    if (!Array.isArray(buildings)) {
      throw new Error(
        "Unerwartetes Format der Gebäude-API"
      );
    }
    const building = buildings.find(
      (b) => String(b.id) === String(s.buildingId)
    );
    if (!building) {
      throw new Error(
        "Gebäude wurde in der V2-Antwort nicht gefunden. Aktion abgebrochen."
      );
    }
    if (!Array.isArray(building.extensions)) {
      throw new Error(
        "Erweiterungsdaten fehlen in der API"
      );
    }
    const matches = building.extensions.filter(
      (x) => String(x.type_id) === String(s.typeKey) && String(x.caption) === String(s.caption)
    );
    if (matches.length !== 1) {
      throw new Error(
        "Erweiterung nicht eindeutig zuordenbar"
      );
    }
    return matches[0];
  }
  async function personnelServerBuilding(id) {
    const response = await fetch(
      `/api/buildings/${encodeURIComponent(id)}`,
      {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      }
    );
    if (!response.ok) {
      throw Error(`Gebäude-API: HTTP ${response.status}`);
    }
    const data = await response.json();
    const building = data.result ?? data;
    if (String(building.id) !== String(id)) {
      throw Error("Falsche Gebäude-ID zurückgegeben");
    }
    return building;
  }
  async function readStatusJSON(url) {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw Error(`HTTP ${response.status}: ${url}`);
    }
    const data = await response.json();
    return data?.result ?? data;
  }
  async function readBuildingStatus(id) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      throw Error("Ungültige Gebäude-ID");
    }
    const result = await readStatusJSON(
      `/api/buildings/${numericId}`
    );
    if (String(result?.id) !== String(id)) {
      throw Error(
        "Gebäude-ID der API-Antwort stimmt nicht überein"
      );
    }
    return result;
  }
  async function readVehicleStatus(id) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      throw Error("Ungültige Fahrzeug-ID");
    }
    const result = await readStatusJSON(
      `/api/vehicles/${numericId}`
    );
    if (String(result?.id) !== String(id)) {
      throw Error(
        "Fahrzeug-ID der API-Antwort stimmt nicht überein"
      );
    }
    const status = result.fms_real ?? result.fms ?? result.state;
    if (status == null || !Number.isFinite(Number(status))) {
      throw Error("FMS-Status konnte nicht gelesen werden");
    }
    return Number(status);
  }
  async function trailerJSON(url) {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(3e4),
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    return response.json();
  }
  async function trailerLiveStation(id) {
    const result = await trailerJSON(`/api/v2/buildings/${encodeURIComponent(id)}/vehicles`);
    const list = Array.isArray(result) ? result : result.result;
    if (!Array.isArray(list) || result.paging?.next_page || result.pagination?.next_page || result.paging?.count_total != null && Number(result.paging.count_total) !== list.length || result.pagination?.count_total != null && Number(result.pagination.count_total) !== list.length) {
      throw Error("Wachenbestand nicht vollständig lesbar");
    }
    const seen = /* @__PURE__ */ new Set();
    for (const v of list) {
      const vid = towId(v.id);
      if (!vid || seen.has(vid) || String(v.building_id) !== id) throw Error("Ungültiger Wachenbestand");
      seen.add(vid);
    }
    return list;
  }

  // src/core/api-writes.js
  async function personnelWriteTarget(id, target) {
    const token = document.querySelector(
      'meta[name="csrf-token"]'
    )?.content;
    if (!token) throw Error("CSRF-Token fehlt");
    const body = new URLSearchParams({
      utf8: "✓",
      _method: "put",
      authenticity_token: token,
      "building[personal_count_target]": String(target)
    });
    const response = await fetch(
      `/buildings/${encodeURIComponent(id)}?personal_count_target_only=1`,
      {
        method: "POST",
        credentials: "same-origin",
        redirect: "follow",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-CSRF-Token": token,
          "X-Requested-With": "XMLHttpRequest"
        },
        body
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw Error(
        `Personalziel speichern: HTTP ${response.status}`
      );
    }
  }
  async function personnelWritePhase(id, days) {
    const numericId = Number(id);
    if (!Number.isSafeInteger(numericId) || numericId <= 0 || ![1, 2, 3].includes(days)) {
      throw new Error(
        "Ungültige Gebäude-ID oder Werbedauer"
      );
    }
    const response = await fetch(
      `/buildings/${numericId}/hire_do/${days}`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "follow"
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw new Error(
        `Werbephase konnte nicht gestartet werden: HTTP ${response.status}`
      );
    }
  }
  async function requestPersonnelAuto(id) {
    const response = await fetch(
      `/buildings/${encodeURIComponent(id)}/hire_do/automatic`,
      {
        credentials: "same-origin",
        cache: "no-store",
        redirect: "follow"
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw Error(
        `Automatische Werbung: HTTP ${response.status}`
      );
    }
  }
  var formBoolean = (value) => value === true || value === "true" || value === "1" || value === 1;
  async function submitBuildingField(id, field, target, before) {
    const edit = await fetch(
      `/buildings/${encodeURIComponent(id)}/edit`,
      {
        credentials: "same-origin",
        cache: "no-store"
      }
    );
    if (!edit.ok) {
      throw Error(
        `Bearbeitungsseite: HTTP ${edit.status}`
      );
    }
    const html = await edit.text();
    const doc = new DOMParser().parseFromString(
      html,
      "text/html"
    );
    const inputs = [...doc.querySelectorAll("input")].filter((input) => input.name === field);
    const checkbox = inputs.find(
      (input) => input.type === "checkbox"
    );
    const hidden = inputs.find(
      (input) => input.type === "hidden"
    );
    const form = checkbox?.form;
    if (!form || !hidden) {
      throw Error(
        "Erwartetes Bearbeitungsformular nicht gefunden"
      );
    }
    const enabledValue = formBoolean(checkbox.value);
    const hiddenValue = formBoolean(hidden.value);
    if (enabledValue === hiddenValue) {
      throw Error("Formularwerte sind nicht eindeutig");
    }
    const formCurrent = checkbox.checked ? enabledValue : hiddenValue;
    if (formCurrent !== before) {
      throw Error(
        "Formular und API widersprechen sich. Kein Schreibzugriff."
      );
    }
    checkbox.checked = enabledValue === target;
    const action = new URL(
      form.getAttribute("action") || `/buildings/${id}`,
      location.origin
    );
    const allowedPath = new RegExp(
      `^/buildings/${id}(?:/edit)?$`
    );
    if (action.origin !== location.origin || !allowedPath.test(action.pathname)) {
      throw Error(
        "Unerwartete Formularadresse: Schreibaktion abgebrochen"
      );
    }
    if (form.method.toUpperCase() !== "POST") {
      throw Error("Unbekannte Formularmethode");
    }
    const token = document.querySelector(
      'meta[name="csrf-token"]'
    )?.content;
    if (!token) {
      throw Error("CSRF-Token fehlt");
    }
    const response = await fetch(
      action.pathname + action.search,
      {
        method: "POST",
        credentials: "same-origin",
        redirect: "follow",
        headers: {
          "X-CSRF-Token": token
        },
        body: new FormData(form)
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw Error(
        `Speichern fehlgeschlagen: HTTP ${response.status}`
      );
    }
  }
  async function requestExtensionToggle(s, token) {
    const url = `/buildings/${encodeURIComponent(s.buildingId)}/extension_ready/${s.metaIndex}/` + encodeURIComponent(s.buildingId);
    const body = new URLSearchParams({
      authenticity_token: token,
      _method: "post"
    });
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      redirect: "follow",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-CSRF-Token": token,
        "X-Requested-With": "XMLHttpRequest"
      },
      body
    });
    if (!response.ok || new URL(
      response.url,
      location.origin
    ).pathname.includes("sign_in")) {
      throw Error(
        `Änderung fehlgeschlagen: HTTP ${response.status}`
      );
    }
  }
  async function requestBuildingToggle(id) {
    const response = await fetch(
      `/buildings/${encodeURIComponent(id)}/active`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "follow"
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw new Error(
        `Gebäude-Umschaltung fehlgeschlagen: HTTP ${response.status}`
      );
    }
  }
  async function requestVehicleStatus(id, target) {
    const response = await fetch(
      `/vehicles/${encodeURIComponent(id)}/set_fms/${target}`,
      {
        credentials: "same-origin",
        cache: "no-store"
      }
    );
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) {
      throw Error(
        `FMS-Umschaltung fehlgeschlagen: HTTP ${response.status}`
      );
    }
  }
  async function trailerWrite(plan) {
    const token = document.querySelector('meta[name="csrf-token"]')?.content;
    if (!token) throw Error("CSRF-Token fehlt");
    const body = new URLSearchParams();
    body.set("_method", "put");
    body.set("authenticity_token", token);
    body.set("vehicle[tractive_random]", plan.target.random ? "1" : "0");
    if (!plan.target.random) body.set("vehicle[tractive_vehicle_id]", plan.target.tow);
    const response = await fetch(`/vehicles/${encodeURIComponent(plan.id)}`, {
      method: "POST",
      credentials: "same-origin",
      redirect: "follow",
      signal: AbortSignal.timeout(3e4),
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-CSRF-Token": token, "X-Requested-With": "XMLHttpRequest" },
      body
    });
    if (!response.ok || new URL(response.url).pathname.includes("sign_in")) throw Error(`Speichern: HTTP ${response.status}`);
    for (let attempt = 0; attempt < 4; attempt++) {
      await sleep(450);
      const data = await trailerJSON(`/api/v2/vehicles/${encodeURIComponent(plan.id)}`);
      const v = data.result ?? data;
      if (String(v.id) !== plan.id || String(v.building_id) !== plan.buildingId || String(v.vehicle_type) !== plan.typeId)
        throw Error("Fahrzeugidentität nicht bestätigt");
      const assignment = trailerAssignment(v);
      if (assignment.random === plan.target.random && (plan.target.random || assignment.tow === plan.target.tow)) return assignment;
    }
    throw Error("Server hat den Zielzustand nicht bestätigt");
  }

  // src/modules/personnel.js
  var PERSONNEL_BUILDING_TYPES = /* @__PURE__ */ new Set([
    0,
    // Feuerwache
    2,
    // Rettungswache
    5,
    // Rettungshubschrauber-Station
    6,
    // Polizeiwache
    9,
    // THW-Ortsverband
    11,
    // Bereitschaftspolizei
    12,
    // Schnelleinsatzgruppe
    13,
    // Polizeihubschrauberstation
    15,
    // Wasserrettung
    17,
    // Polizei-Sondereinheiten
    18,
    // Feuerwache (Kleinwache)
    19,
    // Polizeiwache (Kleinwache)
    20,
    // Rettungswache (Kleinwache)
    21,
    // Rettungshundestaffel
    24,
    // Reiterstaffel
    25,
    // Bergrettungswache
    26,
    // Seenotrettungswache
    28,
    // Hubschrauberstation (Seenotrettung)
    29
    // Autobahnpolizei
  ]);
  function supportsPersonnel(building) {
    return PERSONNEL_BUILDING_TYPES.has(
      Number(building.typeId ?? building.building_type)
    );
  }
  function createPersonnelManager({
    state,
    dataStore,
    actionManager,
    render,
    progress,
    scrollToTop = () => {
    },
    readBuilding = personnelServerBuilding,
    writeTarget = personnelWriteTarget,
    writePhase = personnelWritePhase,
    writeAuto = requestPersonnelAuto,
    wait = sleep
  }) {
    function personnelDefault(typeId) {
      const value = Number(
        state.personnelDefaults[String(typeId)]
      );
      return Number.isSafeInteger(value) && value > 0 ? value : PERSONNEL_FALLBACK;
    }
    function personnelDesiredTarget(station) {
      return state.personnelTarget ?? personnelDefault(
        effectiveBuildingType(station)
      );
    }
    function personnelTargetInputValue() {
      if (state.personnelTarget !== null) {
        return state.personnelTarget;
      }
      if (state.personnelType !== "all") {
        return personnelDefault(state.personnelType);
      }
      return "";
    }
    function personnelAvailableTypes() {
      return [
        ...new Map(
          state.data.stations.filter((s) => supportsPersonnel(s)).map((s) => [
            effectiveBuildingType(s),
            effectiveBuildingName(s)
          ])
        ).entries()
      ].sort(
        (a, b) => a[1].localeCompare(b[1], "de")
      );
    }
    function personnelRows() {
      const q = low(state.search.trim());
      return state.data.stations.filter((s) => {
        if (!supportsPersonnel(s)) return false;
        if (state.personnelCenter !== "all" && s.center !== state.personnelCenter) return false;
        if (state.personnelType !== "all" && effectiveBuildingType(s) !== state.personnelType) return false;
        const target = personnelDesiredTarget(s);
        if (state.personnelFilter === "different" && s.personalTarget === target) return false;
        if (state.personnelFilter === "missing" && Number(s.personalTarget) > 0) return false;
        if (state.personnelFilter === "under" && !(Number.isFinite(s.personalTarget) && s.personalTarget > s.personal)) return false;
        if (state.personnelFilter === "noauto" && s.hiringAutomatic !== false) return false;
        return !q || [
          s.name,
          effectiveBuildingName(s),
          s.org,
          s.id
        ].some((x) => low(x).includes(q));
      }).sort(
        (a, b) => a.name.localeCompare(b.name, "de", {
          numeric: true
        })
      );
    }
    function personnelPremium() {
      if (typeof unsafeWindow !== "undefined" && typeof unsafeWindow.user_premium === "boolean") {
        return unsafeWindow.user_premium;
      }
      if (typeof window.user_premium === "boolean") {
        return window.user_premium;
      }
      return null;
    }
    function personnelPrepare(action, ids) {
      if (actionManager.isBlocked()) return;
      if (state.writing || state.loading || state.pending || state.personnelPending || state.writeNeedsRefresh) return;
      if (!["target", "auto", "phase"].includes(action)) {
        return;
      }
      if (action === "auto" && personnelPremium() !== true) {
        state.personnelMessage = "Premiumstatus nicht bestätigt.";
        render();
        return;
      }
      const target = state.personnelTarget;
      const phase = Number(state.personnelPhase);
      if (action === "target" && target !== null && (!Number.isSafeInteger(target) || target <= 0)) {
        state.personnelMessage = "Bitte ein gültiges Personalziel eingeben.";
        render();
        return;
      }
      if (action === "phase" && ![1, 2, 3].includes(phase)) {
        state.personnelMessage = "Bitte eine Werbedauer von 1 bis 3 Tagen wählen.";
        render();
        return;
      }
      const allowed = new Set(
        personnelRows().map((s) => s.id)
      );
      const selected = [...new Set(ids)].filter((id) => allowed.has(id)).filter((id) => {
        const s = state.data.byBuilding.get(id);
        if (!s || !supportsPersonnel(s)) {
          return false;
        }
        if (action === "target") {
          return s.personalTarget !== personnelDesiredTarget(s);
        }
        if (action === "auto") {
          return s.hiringAutomatic === false && Number(s.personalTarget) > 0;
        }
        return s.hiringAutomatic === false && s.hiringPhase === 0;
      });
      if (!selected.length) return;
      state.personnelPending = {
        action,
        ids: selected,
        value: action === "phase" ? phase : null,
        targets: action === "target" ? Object.fromEntries(
          selected.map((id) => [
            id,
            personnelDesiredTarget(
              state.data.byBuilding.get(id)
            )
          ])
        ) : null
      };
      render();
      scrollToTop();
    }
    async function personnelWriteAuto(id) {
      if (personnelPremium() !== true) {
        throw Error("Premiumstatus nicht bestätigt");
      }
      await writeAuto(id);
    }
    async function personnelConfirm() {
      if (actionManager.isBlocked()) return;
      const plan = state.personnelPending;
      if (!plan || state.writing || state.loading || !["target", "auto", "phase"].includes(plan.action)) return;
      if (plan.action === "auto" && personnelPremium() !== true) {
        state.personnelPending = null;
        state.personnelMessage = "Premiumstatus nicht bestätigt.";
        render();
        return;
      }
      if (plan.action === "phase" && ![1, 2, 3].includes(plan.value)) {
        state.personnelPending = null;
        state.personnelMessage = "Ungültige Werbedauer.";
        render();
        return;
      }
      await actionManager.runBatch({
        items: plan.ids,
        label: { target: "Personalziele anpassen", auto: "Personalwerbung starten", phase: "Werbephasen ändern" }[plan.action],
        onStart: () => {
          state.personnelPending = null;
          state.personnelMessage = "";
        },
        execute: async (id) => {
          const local = state.data.byBuilding.get(String(id));
          if (!local) {
            throw new Error("Wache nicht gefunden");
          }
          if (!supportsPersonnel(local)) {
            throw new Error(
              "Dieser Gebäudetyp unterstützt keine Personalverwaltung. Aktion abgebrochen."
            );
          }
          const server = await readBuilding(id);
          let skip = false;
          if (plan.action === "target") {
            const current = server.personal_count_target;
            const target = plan.targets?.[id];
            if (!Number.isSafeInteger(target) || target <= 0) {
              throw new Error(
                "Ungültiges Personalziel für diese Wache"
              );
            }
            if (current == null || !Number.isFinite(Number(current))) {
              throw new Error(
                "Personalziel nicht auslesbar"
              );
            }
            if (Number(current) === target) {
              skip = true;
            } else {
              await writeTarget(
                id,
                target
              );
            }
          } else if (plan.action === "auto") {
            if (typeof server.hiring_automatic !== "boolean") {
              throw new Error(
                "Werbeautomatik nicht auslesbar"
              );
            }
            if (server.hiring_automatic === true) {
              skip = true;
            } else {
              if (!(Number(server.personal_count_target) > 0)) {
                throw new Error(
                  "Kein Personalziel konfiguriert"
                );
              }
              await personnelWriteAuto(id);
            }
          } else if (plan.action === "phase") {
            const current = Number(server.hiring_phase);
            if (server.hiring_phase == null || !Number.isInteger(current) || ![0, 1, 2, 3].includes(current) || typeof server.hiring_automatic !== "boolean") {
              throw new Error(
                "Werbezustand nicht eindeutig auslesbar"
              );
            }
            if (server.hiring_automatic === true || current !== 0) {
              skip = true;
            } else {
              await writePhase(
                id,
                plan.value
              );
            }
          }
          let verified = false;
          let confirmed = null;
          for (let attempt = 0; attempt < 5; attempt++) {
            if (!skip) await wait(450);
            const check = await readBuilding(id);
            let matches = false;
            if (plan.action === "target") {
              matches = Number(check.personal_count_target) === plan.targets[id];
            } else if (plan.action === "auto") {
              matches = check.hiring_automatic === true;
            } else {
              matches = skip || check.hiring_automatic === false && Number(check.hiring_phase) === plan.value;
            }
            if (matches) {
              verified = true;
              confirmed = check;
              break;
            }
            if (skip) break;
          }
          if (!verified) {
            throw new Error(
              "Server hat den Zielzustand nicht bestätigt"
            );
          }
          dataStore.updatePersonnel(id, confirmed);
          return { changed: !skip, message: `${skip ? "ÜBERSPRUNGEN" : "OK"}: ${local.name} (${id})` };
        },
        onProgress: ({ changed, skipped }) => progress(
          `Personal: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
        ),
        onError: (error, id) => {
          state.writeLog.push(`FEHLER ${id ?? "Ausführung"}: ${error.message}`);
          console.error("[LSS Personalverwaltung]", error);
        },
        onFinish: ({ changed, skipped, failed, aborted }) => {
          state.personnelMessage = failed ? "Aktion bei einem Fehler angehalten. Bitte Daten vollständig neu laden." : aborted ? `${fmt(changed)} Änderungen durchgeführt; Aktion abgebrochen.` : `${fmt(changed)} erfolgreich geändert, ${fmt(skipped)} übersprungen.`;
        }
      });
    }
    return {
      supportsPersonnel,
      personnelDefault,
      personnelDesiredTarget,
      personnelTargetInputValue,
      personnelAvailableTypes,
      personnelRows,
      personnelPremium,
      personnelPrepare,
      personnelConfirm
    };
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
      case "personnel":
        return named({ "Wache": name, "Gebäudetyp": type, "Werbung": hiring }, "Wache");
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

  // src/core/storage.js
  var PERSONNEL_STORAGE_KEY = "personnel_defaults";
  var TRAILER_SETTINGS_KEY = "trailer_preferences_v1";
  function loadPersonnelDefaults() {
    const saved = GM_getValue(
      PERSONNEL_STORAGE_KEY,
      {}
    );
    const result = {
      ...INITIAL_PERSONNEL_DEFAULTS
    };
    for (const [id, value] of Object.entries(saved || {})) {
      const n = Number(value);
      if (Number.isSafeInteger(n) && n > 0) {
        result[id] = n;
      }
    }
    return result;
  }
  function savePersonnelDefaults(defaults) {
    GM_setValue(PERSONNEL_STORAGE_KEY, defaults);
  }
  function loadTrailerPreferences() {
    return GM_getValue(TRAILER_SETTINGS_KEY, {}) || {};
  }
  function saveTrailerPreferences(prefs) {
    GM_setValue(TRAILER_SETTINGS_KEY, prefs);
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
  function personnelSelect(id, value, options) {
    return `
            <select id="${id}">
                ${options.map(([v, label]) => `
                    <option value="${esc(v)}"
                        ${String(v) === String(value) ? "selected" : ""}>
                        ${esc(label)}
                    </option>
                `).join("")}
            </select>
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

  // src/ui/views/personnel.js
  function createPersonnelViews({ state, actionManager, personnelManager, pageRows, render }) {
    const {
      personnelDefault,
      personnelDesiredTarget,
      personnelTargetInputValue,
      personnelAvailableTypes,
      personnelRows,
      personnelPremium,
      personnelPrepare,
      personnelConfirm
    } = personnelManager;
    function personnelDefaultsView() {
      const types = personnelAvailableTypes();
      const disabled = state.writing || state.loading || Boolean(state.personnelPending);
      return `
        <details
            id="lssstat-personnel-defaults"
            class="personnel-defaults"
            ${state.personnelDefaultsOpen ? "open" : ""}
        >
            <summary>
                ⚙ Standard-Personalstärken
            </summary>

            <div class="personnel-defaults-content">

                <div class="muted"
                    style="margin-bottom:12px;font-size:14px">

                    Hinterlege für jeden Gebäudetyp
                    eine gewünschte Personalstärke.
                    Die Werte werden automatisch übernommen.

                    Das Speichern verändert keine Wachen
                    und startet keine Personalwerbung.

                </div>

                <div class="personnel-defaults-table">

                    ${table(
        [
          ["Gebäudetyp"],
          ["Personal-Soll"]
        ],
        types.map(([id, name2]) => `
                            <tr>
                                <td>${esc(name2)}</td>

                                <td>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        data-personnel-default="${esc(id)}"
                                        value="${personnelDefault(id)}"
                                        ${disabled ? "disabled" : ""}
                                    >
                                </td>
                            </tr>
                        `).join(""),
        ["70%", "30%"]
      )}

                </div>

                <div class="personnel-defaults-footer">

                    <button
                        id="lssstat-personnel-defaults-save"
                        class="primary"
                        ${disabled ? "disabled" : ""}
                    >
                        Standardwerte speichern
                    </button>

                    <span class="muted"
                        style="font-size:14px">

                        Dauerhaft in Tampermonkey gespeichert

                    </span>

                </div>

            </div>

        </details>
    `;
    }
    function personnelTargetSummary(plan) {
      const groups = /* @__PURE__ */ new Map();
      for (const id of plan.ids) {
        const station = state.data.byBuilding.get(id);
        if (!station) continue;
        const target = plan.targets[id];
        const key = `${effectiveBuildingType(station)}:${target}`;
        if (!groups.has(key)) {
          groups.set(key, {
            name: effectiveBuildingName(station),
            target,
            count: 0
          });
        }
        groups.get(key).count++;
      }
      return table(
        [
          ["Gebäudetyp"],
          ["Anzahl Wachen", true],
          ["Neues Soll", true]
        ],
        [...groups.values()].sort(
          (a, b) => a.name.localeCompare(b.name, "de") || a.target - b.target
        ).map((g) => `
                <tr>
                    <td>${esc(g.name)}</td>
                    <td class="num">${fmt(g.count)}</td>
                    <td class="num">${fmt(g.target)}</td>
                </tr>
            `).join(""),
        ["50%", "25%", "25%"]
      );
    }
    function personnelView() {
      const rows = personnelRows();
      const validTarget = state.personnelTarget === null || Number.isSafeInteger(state.personnelTarget) && state.personnelTarget > 0;
      const needTarget = rows.filter(
        (s) => validTarget && s.personalTarget !== personnelDesiredTarget(s)
      );
      const needAuto = rows.filter(
        (s) => s.hiringAutomatic === false && Number(s.personalTarget) > 0
      );
      const premium = personnelPremium();
      const disabled = state.writing || state.loading || state.pending || state.personnelPending || state.writeNeedsRefresh || actionManager.singleBusy;
      const types = personnelAvailableTypes();
      const centers = state.data.centers.slice().sort(
        (a, b) => a.name.localeCompare(b.name, "de")
      ).map((c) => [c.id, c.name]);
      const sorting = tableSorting(state, "personnel");
      const { items, pageCtl } = pageRows(sorting.rows(rows));
      const pending = state.personnelPending;
      return `
            <h3>Personalverwaltung</h3>

            <div class="notice">
                Personalziel und automatische Werbung
                für einzelne oder mehrere Wachen verwalten.
                Die Änderungen werden nach jeder Aktion
                vom Server überprüft.
            </div>
            ${personnelDefaultsView()}

            <div class="toolbar" style="margin:12px 0">
                <label>
                    Leitstellenbereich:
                    ${personnelSelect(
        "lssstat-personnel-center",
        state.personnelCenter,
        [["all", "Alle Leitstellen"], ...centers]
      )}
                </label>

                <label>
                    Gebäudetyp:
                    ${personnelSelect(
        "lssstat-personnel-type",
        state.personnelType,
        [["all", "Alle Gebäudetypen"], ...types]
      )}
                </label>

                <label>
                    Anzeigen:
                    ${personnelSelect(
        "lssstat-personnel-filter",
        state.personnelFilter,
        [
          ["all", "Alle Wachen"],
          ["different", "Soll weicht vom Zielwert ab"],
          ["missing", "Kein Personal-Soll"],
          ["under", "Personal unter aktuellem Soll"],
          ["noauto", "Automatische Werbung aus"]
        ]
      )}
                </label>
            </div>

            <div class="toolbar" style="margin:12px 0">
                <label>
    Gewünschtes Personal-Soll:

    <input
        id="lssstat-personnel-target"
        type="number"
        min="1"
        step="1"
        value="${esc(personnelTargetInputValue())}"
        placeholder="Je Typ"
        style="width:110px"
    >
</label>

<button
    id="lssstat-personnel-use-defaults"
    ${disabled || state.personnelTarget === null ? "disabled" : ""}
>
    Standardwerte
</button>

                <button
                    id="lssstat-personnel-bulk-target"
                    ${disabled || !validTarget || !needTarget.length ? "disabled" : ""}
                >
                    ${fmt(needTarget.length)}
                    Personalziele anpassen
                </button>

                <button
                    id="lssstat-personnel-bulk-auto"
                    ${disabled || premium !== true || !needAuto.length ? "disabled" : ""}
                >
                    ${fmt(needAuto.length)}
                    automatische Werbungen starten
                </button>

<label>
    Werbedauer:
    ${personnelSelect(
        "lssstat-personnel-phase",
        state.personnelPhase,
        [
          ["1", "1 Tag"],
          ["2", "2 Tage"],
          ["3", "3 Tage"]
        ]
      )}
</label>

<button
    id="lssstat-personnel-bulk-phase"
    ${disabled || !rows.some(
        (s) => s.hiringAutomatic === false && s.hiringPhase === 0
      ) ? "disabled" : ""}
>
    Werbephase bei ${fmt(rows.filter(
        (s) => s.hiringAutomatic === false && s.hiringPhase === 0
      ).length)} Wachen starten
</button>

            </div>

            <div class="notice">
                <b>${fmt(rows.length)}</b> Wachen gefunden ·
                <b>${fmt(needTarget.length)}</b>
                abweichende Personalziele ·
                <b>${fmt(needAuto.length)}</b>
                Wachen mit Soll, aber ohne Werbeautomatik.

                <div class="muted"
                    style="font-size:14px;margin-top:6px">
                    Premium:
                    ${premium === true ? "Aktiv" : premium === false ? "Nicht aktiv" : "Nicht ermittelbar"}
                    · Die Massenaktionen gelten für alle
                    gefilterten Wachen, nicht nur die aktuelle Seite.
                </div>
            </div>

            ${state.personnelMessage ? `
                <div class="notice">
                    ${esc(state.personnelMessage)}
                </div>
            ` : ""}

            ${pending ? `
                <div class="confirmbox">
                    <h3>Personaländerungen bestätigen</h3>

                    <p>
                        ${pending.action === "target" ? `Personal-Soll von
   <b>${fmt(pending.ids.length)}</b>
   Wachen entsprechend den ausgewählten
   Zielwerten anpassen.` : pending.action === "auto" ? `Automatische Werbung bei
           <b>${fmt(pending.ids.length)}</b>
           Wachen einschalten.` : `Manuelle Personalwerbung für
           <b>${fmt(pending.ids.length)}</b>
           Wachen für
           <b>${pending.value} Tage</b> starten.`}
                               </p>
                               ${pending.action === "target" ? personnelTargetSummary(pending) : ""}

                    <p class="muted">
                        Die Auswahl ist eingefroren.
                        Bereits passende Serverzustände
                        werden übersprungen.
                    </p>

                    <div class="actions">
                        <button id="lssstat-personnel-cancel">
                            Abbrechen
                        </button>

                        <button
                            class="primary"
                            id="lssstat-personnel-confirm"
                        >
                            Änderungen durchführen
                        </button>
                    </div>
                </div>
            ` : ""}

            ${table(
        [
          ["Wache"],
          ["Gebäudetyp"],
          ["Personal Ist / Soll", true],
          ["Werbung"],
          ["Aktionen"]
        ],
        items.map((s) => {
          const target = s.personalTarget;
          const phase = s.hiringPhase;
          return `
                        <tr>
                            <td>${hrefB(s)}</td>

                            <td>${esc(effectiveBuildingName(s))}</td>

                            <td class="num">
                                ${fmt(s.personal)} /
                                ${target == null ? "—" : fmt(target)}
                            </td>

                            <td>
                                ${s.hiringAutomatic === true ? "Automatisch" : s.hiringAutomatic === false ? "Nicht automatisch" : "Unbekannt"}

                                <div class="muted"
                                    style="font-size:14px">
                                    Phase:
                                    ${phase == null ? "—" : esc(phase)}
                                </div>
                            </td>

                            <td>
                                <div class="actions">
                                    <button
    data-person-target="${esc(s.id)}"

    ${disabled || !validTarget || s.personalTarget === personnelDesiredTarget(s) ? "disabled" : ""}

    title="Personal-Soll auf ${fmt(personnelDesiredTarget(s))} setzen"
>
    Soll auf ${fmt(personnelDesiredTarget(s))}
</button>

                                    <button
                                        data-person-auto="${esc(s.id)}"
                                        ${disabled || premium !== true || s.hiringAutomatic !== false || !(Number(s.personalTarget) > 0) ? "disabled" : ""}
                                    >
                                        Automatik starten
                                    </button>

<button
    data-person-phase="${esc(s.id)}"
    ${disabled || s.hiringAutomatic !== false || s.hiringPhase !== 0 ? "disabled" : ""}
>
    ${state.personnelPhase} Tage werben
</button>

                                </div>
                            </td>
                        </tr>
                    `;
        }).join(""),
        ["26%", "18%", "16%", "16%", "24%"],
        "lssstat-personnel-table",
        sorting
      )}

            ${pageCtl}
        `;
    }
    function bindPersonnel(c) {
      c.querySelector("#lssstat-personnel-defaults")?.addEventListener("toggle", (event) => {
        if (event.target.isConnected) state.personnelDefaultsOpen = event.target.open;
      });
      c.querySelector("#lssstat-personnel-defaults-save")?.addEventListener("click", () => {
        if (state.writing || state.loading || state.personnelPending) return;
        const defaults = {
          ...state.personnelDefaults
        };
        const inputs = [
          ...c.querySelectorAll(
            "[data-personnel-default]"
          )
        ];
        for (const input of inputs) {
          const id = input.dataset.personnelDefault;
          const value = Number(input.value);
          if (!Number.isSafeInteger(value) || value <= 0) {
            input.setCustomValidity(
              "Bitte eine positive ganze Zahl eingeben."
            );
            input.reportValidity();
            input.setCustomValidity("");
            return;
          }
          defaults[id] = value;
        }
        try {
          savePersonnelDefaults(defaults);
        } catch (error) {
          alert(
            "Standardwerte konnten nicht gespeichert werden: " + error.message
          );
          return;
        }
        state.personnelDefaults = defaults;
        state.personnelTarget = null;
        state.personnelPending = null;
        state.personnelDefaultsOpen = false;
        state.page = 0;
        state.personnelMessage = "Standard-Personalstärken wurden gespeichert.";
        render();
      });
      c.querySelector("#lssstat-personnel-use-defaults")?.addEventListener("click", () => {
        if (state.writing || state.loading || state.personnelPending) return;
        state.personnelTarget = null;
        state.personnelPending = null;
        state.personnelMessage = "";
        state.page = 0;
        render();
      });
      for (const [selector, property] of [
        ["#lssstat-personnel-center", "personnelCenter"],
        ["#lssstat-personnel-type", "personnelType"],
        ["#lssstat-personnel-filter", "personnelFilter"]
      ]) {
        c.querySelector(selector)?.addEventListener("change", (event) => {
          state[property] = event.target.value;
          if (property === "personnelType") {
            state.personnelTarget = null;
            state.personnelMessage = "";
          }
          state.page = 0;
          state.personnelPending = null;
          render();
        });
      }
      c.querySelector("#lssstat-personnel-target")?.addEventListener("change", (event) => {
        const raw = event.target.value.trim();
        const value = raw === "" ? null : Number(raw);
        if (value !== null && (!Number.isSafeInteger(value) || value <= 0)) {
          state.personnelMessage = "Personalziel muss eine positive ganze Zahl sein.";
          render();
          return;
        }
        state.personnelTarget = value;
        state.personnelMessage = "";
        state.personnelPending = null;
        state.page = 0;
        render();
      });
      c.querySelector("#lssstat-personnel-phase")?.addEventListener("change", (event) => {
        state.personnelPhase = Number(event.target.value);
        state.personnelPending = null;
        render();
      });
      c.querySelector("#lssstat-personnel-bulk-phase")?.addEventListener("click", () => {
        personnelPrepare(
          "phase",
          personnelRows().map((s) => s.id)
        );
      });
      c.querySelectorAll("[data-person-phase]").forEach((button) => {
        button.onclick = () => {
          personnelPrepare(
            "phase",
            [button.dataset.personPhase]
          );
        };
      });
      c.querySelector("#lssstat-personnel-bulk-target")?.addEventListener("click", () => {
        personnelPrepare(
          "target",
          personnelRows().map((s) => s.id)
        );
      });
      c.querySelector("#lssstat-personnel-bulk-auto")?.addEventListener("click", () => {
        personnelPrepare(
          "auto",
          personnelRows().map((s) => s.id)
        );
      });
      c.querySelectorAll("[data-person-target]").forEach((button) => {
        button.onclick = () => {
          personnelPrepare(
            "target",
            [button.dataset.personTarget]
          );
        };
      });
      c.querySelectorAll("[data-person-auto]").forEach((button) => {
        button.onclick = () => {
          personnelPrepare(
            "auto",
            [button.dataset.personAuto]
          );
        };
      });
      c.querySelector("#lssstat-personnel-confirm")?.addEventListener("click", personnelConfirm);
      c.querySelector("#lssstat-personnel-cancel")?.addEventListener("click", () => {
        state.personnelPending = null;
        render();
      });
    }
    return { personnelView, bindPersonnel };
  }

  // src/modules/trailers.js
  function isManagedTrailer(meta) {
    return meta?.isTrailer === true && typeof meta.caption === "string" && !meta.isSwapBody && !meta.isRollOffContainer && !/^(?:AB(?:\b|[-_])|Abrollbehälter)/i.test(meta.caption.trim());
  }
  function trailerCatalog(d) {
    const groups = /* @__PURE__ */ new Map();
    const byId = d.vehicleById;
    const byStation = d.vehiclesByBuilding;
    const occupied = /* @__PURE__ */ new Map();
    const uncertain = /* @__PURE__ */ new Set();
    const presentTypes = /* @__PURE__ */ new Map();
    for (const v of d.compactVehicles) {
      presentTypes.set(v.typeId, v.type);
      const meta = d.vehicleMeta[v.typeId];
      if (!meta || meta.isTrailer === true && v.assignment.random === null) {
        uncertain.add(v.buildingId);
      }
      if (v.assignment.tow && v.assignment.random !== true) {
        if (!occupied.has(v.assignment.tow)) occupied.set(v.assignment.tow, []);
        occupied.get(v.assignment.tow).push(v.id);
      }
    }
    for (const v of d.compactVehicles) {
      const meta = d.vehicleMeta[v.typeId];
      if (!isManagedTrailer(meta)) continue;
      const station = d.byBuilding.get(v.buildingId);
      const org = station?.org || "Weitere";
      const key = `${org}:${v.typeId}`;
      if (!groups.has(key)) {
        const compatible = Array.isArray(meta.tractiveVehicles) ? [...new Set(meta.tractiveVehicles.map(String))] : [];
        groups.set(key, {
          key,
          org,
          type: v.type,
          typeId: v.typeId,
          count: 0,
          compatible,
          options: compatible.filter((id) => presentTypes.has(id) && d.vehicleMeta[id] && d.vehicleMeta[id].isTrailer !== true).map((id) => [id, presentTypes.get(id)]).sort((a, b) => a[1].localeCompare(b[1], "de")),
          vehicles: []
        });
      }
      const group = groups.get(key);
      group.count++;
      group.vehicles.push(v);
    }
    const sortedGroups = [...groups.values()].sort((a, b) => ORGS.indexOf(a.org) - ORGS.indexOf(b.org) || a.type.localeCompare(b.type, "de"));
    return { groups: sortedGroups, byId, byStation, occupied, uncertain };
  }
  function trailerPreference(group, prefs) {
    const value = String(prefs[group.key] ?? "off");
    return ["off", "any", "random"].includes(value) || group.compatible.includes(value) ? value : "off";
  }
  function trailerAnalysis(d, prefs) {
    const catalog = trailerCatalog(d);
    const rows = [];
    const candidatePool = /* @__PURE__ */ new Map();
    const assigned = /* @__PURE__ */ new Map();
    const waiting = [];
    for (const group of catalog.groups) {
      const pref = trailerPreference(group, prefs);
      for (const v of group.vehicles) {
        const station = d.byBuilding.get(v.buildingId);
        const current = catalog.byId.get(v.assignment.tow);
        const row = { v, group, station, current, pref, status: "off", proposal: null };
        rows.push(row);
        if (pref === "off") continue;
        if (!station || !group.compatible.length || catalog.uncertain.has(v.buildingId) || v.assignment.random === null) {
          row.status = "unknown";
          continue;
        }
        if (pref === "random") {
          row.status = v.assignment.random ? "correct" : v.assignment.tow ? "wrong" : "missing";
          if (row.status !== "correct") row.proposal = { random: true, tow: null };
          continue;
        }
        const allowed = pref === "any" ? group.compatible : [pref];
        const validCurrent = !v.assignment.random && current && current.buildingId === v.buildingId && allowed.includes(current.typeId) && d.vehicleMeta[current.typeId]?.isTrailer !== true;
        const users = catalog.occupied.get(v.assignment.tow) || [];
        if (validCurrent && users.length === 1) {
          row.status = "correct";
          continue;
        }
        if (validCurrent && users.length > 1) row.status = "duplicate";
        else if (v.assignment.random) row.status = "random";
        else if (!v.assignment.tow) row.status = "missing";
        else row.status = "wrong";
        row.allowed = allowed;
        waiting.push(row);
      }
    }
    const rowById = new Map(rows.map((r) => [r.v.id, r]));
    const retained = /* @__PURE__ */ new Set();
    for (const row of waiting) {
      if (row.status !== "duplicate") continue;
      const users = catalog.occupied.get(row.current.id) || [];
      if (users.some((id) => !rowById.has(id) || rowById.get(id).pref === "off" || rowById.get(id).status === "unknown")) continue;
      if (!retained.has(row.current.id)) {
        retained.add(row.current.id);
        row.keep = true;
      }
    }
    for (const v of d.compactVehicles) {
      const meta = d.vehicleMeta[v.typeId];
      if (!meta || meta.isTrailer === true || catalog.occupied.has(v.id)) continue;
      const key = `${v.buildingId}:${v.typeId}`;
      if (!candidatePool.has(key)) candidatePool.set(key, []);
      candidatePool.get(key).push(v.id);
    }
    const requests = waiting.filter((r) => !r.keep).map((row) => ({
      row,
      candidates: row.allowed.flatMap((type2) => candidatePool.get(`${row.v.buildingId}:${type2}`) || [])
    }));
    requests.sort((a, b) => a.candidates.length - b.candidates.length || a.row.v.id.localeCompare(b.row.v.id, "de", { numeric: true }));
    function match(request, seen) {
      for (const id of request.candidates) {
        if (seen.has(id)) continue;
        seen.add(id);
        const previous = assigned.get(id);
        if (!previous || match(previous, seen)) {
          assigned.set(id, request);
          return true;
        }
      }
      return false;
    }
    for (const request of requests) match(request, /* @__PURE__ */ new Set());
    for (const [tow, request] of assigned) request.row.proposal = { random: false, tow };
    for (const { row } of requests) if (!row.proposal) row.noTow = true;
    return { ...catalog, rows };
  }
  function sameTrailerAssignment(a, b) {
    return a.random === b.random && a.tow === b.tow;
  }
  function trailerPreflight(plan, live, meta, expectedStation) {
    const map = new Map(live.map((v) => [String(v.id), v]));
    if (map.size !== expectedStation.length || expectedStation.some((v) => !map.has(v.id)))
      throw Error("Fahrzeugbestand der Wache hat sich geändert");
    for (const local of expectedStation) {
      const remote = map.get(local.id);
      if (String(remote.vehicle_type) !== local.typeId || !sameTrailerAssignment(trailerAssignment(remote), local.assignment))
        throw Error("Fahrzeugtyp oder Zuweisung wurde extern geändert");
      const m = meta[local.typeId];
      if (!m || m.isTrailer === true && local.assignment.random === null) throw Error("Unvollständige Anhängerdaten");
    }
    const current = map.get(plan.id);
    if (!current || String(current.vehicle_type) !== plan.typeId || !isManagedTrailer(meta[plan.typeId]) || !sameTrailerAssignment(trailerAssignment(current), plan.before)) throw Error("Anhängerzustand hat sich geändert");
    if (plan.target.random) return;
    const target = map.get(plan.target.tow);
    if (!target || !plan.allowed.includes(String(target.vehicle_type)) || !meta[String(target.vehicle_type)] || meta[String(target.vehicle_type)].isTrailer === true || !meta[plan.typeId].tractiveVehicles.map(String).includes(String(target.vehicle_type))) throw Error("Zugfahrzeug nicht mehr kompatibel");
    if (live.some((v) => String(v.id) !== plan.id && towId(v.tractive_vehicle_id) === plan.target.tow && v.tractive_random !== true))
      throw Error("Zugfahrzeug inzwischen belegt");
  }
  function createTrailerManager({
    state,
    trailerUI,
    statusState,
    actionManager,
    dataStore,
    render,
    progress,
    scrollToTop = () => {
    },
    readStation = trailerLiveStation,
    writeAssignment = trailerWrite
  }) {
    const cache = /* @__PURE__ */ new WeakMap();
    const analyze = (d) => {
      if (d !== dataStore.data || !Number.isSafeInteger(dataStore.revision)) {
        return trailerAnalysis(d, trailerUI.prefs);
      }
      const prefsKey = JSON.stringify(trailerUI.prefs);
      let cached = cache.get(d);
      if (!cached || cached.revision !== dataStore.revision || cached.prefsKey !== prefsKey) {
        cached = { revision: dataStore.revision, prefsKey, result: trailerAnalysis(d, trailerUI.prefs) };
        cache.set(d, cached);
      }
      return cached.result;
    };
    function trailerFiltered(analysis) {
      const q = low(state.search.trim());
      return analysis.rows.filter(
        (r) => (trailerUI.center === "all" || r.station?.center === trailerUI.center) && (trailerUI.type === "all" || r.group.key === trailerUI.type) && (trailerUI.status === "all" || (trailerUI.status === "noTow" ? r.noTow : r.status === trailerUI.status)) && (!q || [r.v.name, r.v.id, r.group.type, r.station?.name, r.current?.name, r.group.org].some((x) => low(x).includes(q)))
      ).sort((a, b) => (a.station?.name || "").localeCompare(b.station?.name || "", "de", { numeric: true }) || a.v.name.localeCompare(b.v.name, "de", { numeric: true }));
    }
    function trailerBlocked() {
      return state.loading || state.writing || state.writeNeedsRefresh || actionManager.singleBusy || statusState.needsReload || Boolean(state.pending || state.personnelPending || state.buildingBulkPending);
    }
    function trailerPrepare(id = null) {
      if (trailerBlocked() || trailerUI.pending) return;
      const analysis = analyze(state.data);
      const rows = trailerFiltered(analysis).filter((r) => r.proposal && (id === null || r.v.id === id));
      if (!rows.length) return;
      trailerUI.pending = rows.map((r) => ({
        id: r.v.id,
        name: r.v.name,
        typeId: r.v.typeId,
        buildingId: r.v.buildingId,
        stationName: r.station.name,
        before: { ...r.v.assignment },
        target: { ...r.proposal },
        targetName: r.proposal.random ? "Zufällig" : analysis.byId.get(r.proposal.tow)?.name || r.proposal.tow,
        allowed: r.allowed || r.group.compatible
      }));
      render();
      scrollToTop();
    }
    async function trailerConfirm() {
      const plan = trailerUI.pending;
      if (!plan?.length || trailerBlocked()) return;
      let catalog;
      await actionManager.runBatch({
        items: plan,
        label: "Anhängerzuweisungen ändern",
        onStart: () => {
          trailerUI.pending = null;
          trailerUI.message = "";
          catalog = trailerCatalog(state.data);
        },
        execute: async (p, isStopped) => {
          const live = await readStation(p.buildingId);
          trailerPreflight(p, live, state.data.vehicleMeta, catalog.byStation.get(p.buildingId) || []);
          if (isStopped()) return null;
          dataStore.updateTrailerAssignment(p.id, await writeAssignment(p));
          return { changed: true, message: `OK: ${p.name} (${p.id}) → ${p.targetName}` };
        },
        onProgress: ({ changed }) => progress(`Anhänger: ${fmt(changed)} / ${fmt(plan.length)} bestätigt`),
        onError: (error) => {
          state.writeLog.push(`FEHLER: ${error.message}`);
          console.error("[LSS Anhänger]", error);
        },
        onFinish: ({ changed, failed, aborted }) => {
          trailerUI.message = `${fmt(changed)} / ${fmt(plan.length)} bestätigt. ` + (failed ? "Fehler – bitte Daten vollständig neu laden." : aborted ? "Abgebrochen." : "Fertig.");
          progress(trailerUI.message);
        }
      });
    }
    return { trailerAnalysis: analyze, trailerFiltered, trailerBlocked, trailerPrepare, trailerConfirm };
  }

  // src/ui/views/trailers.js
  function createTrailerViews({ state, trailerUI, trailerManager, pageRows, render }) {
    const { trailerAnalysis: trailerAnalysis2, trailerFiltered, trailerBlocked, trailerPrepare, trailerConfirm } = trailerManager;
    function trailerLink(v) {
      return v ? `<a target="_blank" rel="noopener" href="/vehicles/${encodeURIComponent(v.id)}">${esc(v.name)}</a>` : "—";
    }
    function trailerCurrent(row) {
      if (row.v.assignment.random === true) return "Zufällig";
      if (row.v.assignment.random === null) return "Unbekannt";
      return row.current ? trailerLink(row.current) : row.v.assignment.tow ? `ID ${esc(row.v.assignment.tow)}` : "Nicht zugewiesen";
    }
    function trailerProposed(row, analysis) {
      if (row.proposal?.random) return "Zufällig";
      if (row.proposal) return trailerLink(analysis.byId.get(row.proposal.tow));
      if (row.noTow) return "Kein freies passendes Fahrzeug";
      return row.keep ? "Beibehalten; Konflikt bei anderem Anhänger" : "—";
    }
    function trailerView() {
      const analysis = trailerAnalysis2(state.data);
      const rows = trailerFiltered(analysis);
      const sorting = tableSorting(state, "trailers", analysis);
      const { items, pageCtl } = pageRows(sorting.rows(rows));
      const disabled = trailerBlocked() || Boolean(trailerUI.pending);
      const lock = disabled ? "disabled" : "";
      const actionable = rows.filter((r) => r.proposal).length;
      const opt = (value, label, selected) => `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`;
      const settings = analysis.groups.map((g) => {
        const pref = trailerPreference(g, trailerUI.prefs);
        const options = [["off", "Nicht prüfen"], ...g.options, ["any", "Beliebiges kompatibles Fahrzeug"], ["random", "Zufälliges Zugfahrzeug"]];
        const unavailable = !options.some(([id]) => id === pref);
        return `<tr><td>${esc(g.org)}</td><td>${esc(g.type)}</td><td class="num">${fmt(g.count)}</td><td>
                <select data-trailer-rule="${esc(g.key)}" ${lock} style="max-width:100%">
                ${unavailable ? opt(pref, "Gespeicherte Vorgabe derzeit nicht vorhanden", pref).replace("<option ", "<option disabled ") : ""}
                ${options.map(([id, label]) => opt(id, label, pref)).join("")}</select></td></tr>`;
      }).join("");
      const counts = [
        ["Anhänger gesamt", analysis.rows.length],
        ["Korrekt", analysis.rows.filter((r) => r.status === "correct").length],
        ["Korrigierbar", analysis.rows.filter((r) => r.proposal).length],
        ["Ohne freies Zugfahrzeug", analysis.rows.filter((r) => r.noTow).length],
        ["Nicht geprüft", analysis.rows.filter((r) => r.status === "off").length],
        ["Daten unvollständig", analysis.rows.filter((r) => r.status === "unknown").length]
      ];
      const pending = trailerUI.pending;
      return `<h3>Anhängerzuweisung</h3>
            <div class="notice">Prüfung anhand des geladenen Bestands. Abrollbehälter ausgeschlossen. Änderungen nur nach Bestätigung; belegte Zugfahrzeuge bleiben reserviert.</div>
            ${!Object.keys(state.data.vehicleMeta).length ? '<div class="notice error">Fahrzeugmetadaten fehlen. Bitte Daten erneut laden.</div>' : ""}
            ${trailerUI.message ? `<div class="notice">${esc(trailerUI.message)}</div>` : ""}
            <div class="metrics">${counts.map(([label, n]) => `<div class="metric">${esc(label)}<strong>${fmt(n)}</strong></div>`).join("")}</div>
            <details id="lssstat-trailer-settings" class="personnel-defaults" ${trailerUI.open ? "open" : ""}>
                <summary>⚙ Standard-Zugfahrzeuge</summary><div class="personnel-defaults-content">
                <div class="muted">Nur vorhandene Anhänger und kompatible, im Bestand vorhandene Fahrzeugtypen. Auswahl je Organisation und Anhängertyp.</div>
                ${table([["Organisation"], ["Anhängertyp"], ["Anzahl", true], ["Zugfahrzeug"]], settings, ["22%", "25%", "10%", "43%"])}
                <div class="personnel-defaults-footer"><button id="lssstat-trailer-save" class="primary" ${lock}>Standardwerte speichern</button></div></div>
            </details>
            <div class="toolbar" style="margin:12px 0">
                <label>Leitstelle: ${personnelSelect("lssstat-trailer-center", trailerUI.center, [["all", "Alle Leitstellen"], ...state.data.centers.map((c) => [c.id, c.name]).sort((a, b) => a[1].localeCompare(b[1], "de"))])}</label>
                <label>Anhängertyp: ${personnelSelect("lssstat-trailer-type", trailerUI.type, [["all", "Alle Anhänger"], ...analysis.groups.map((g) => [g.key, `${g.org} – ${g.type}`])])}</label>
                <label>Status: ${personnelSelect("lssstat-trailer-status", trailerUI.status, [["all", "Alle"], ...Object.entries(trailerStatus)])}</label>
            </div>
            <div class="notice">${fmt(rows.length)} Treffer · ${fmt(actionable)} korrigierbar (alle gefilterten Seiten)
                <button id="lssstat-trailer-bulk" ${disabled || !actionable ? "disabled" : ""}>Alle ${fmt(actionable)} korrigieren</button></div>
            ${pending ? `<div class="confirmbox"><h3>Zuweisungen bestätigen</h3><p>${fmt(pending.length)} Anhänger werden geändert. Bei Abweichungen vom geladenen Bestand wird die Aktion angehalten.</p>
                ${table([["Anhänger"], ["Wache"], ["Neues Zugfahrzeug"]], pending.slice(0, 20).map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.stationName)}</td><td>${esc(p.targetName)}</td></tr>`).join(""), ["33%", "34%", "33%"])}
                ${pending.length > 20 ? `<p>… und ${fmt(pending.length - 20)} weitere.</p>` : ""}
                <button id="lssstat-trailer-confirm" class="primary" ${trailerBlocked() ? "disabled" : ""}>${fmt(pending.length)} Änderungen bestätigen</button>
                <button id="lssstat-trailer-cancel">Abbrechen</button></div>` : ""}
            ${table([["Anhänger"], ["Wache"], ["Ist-Zuweisung"], ["Status"], ["Vorschlag"], ["Aktion"]], items.map((r) => `<tr>
                <td>${trailerLink(r.v)}<div class="muted">${esc(r.group.type)}</div></td><td>${r.station ? hrefB(r.station) : "Unbekannt"}</td>
                <td>${trailerCurrent(r)}</td><td>${esc(trailerStatus[r.status])}${r.noTow ? '<div class="muted">Kein freies Fahrzeug</div>' : ""}</td>
                <td>${trailerProposed(r, analysis)}</td><td><button data-trailer-fix="${esc(r.v.id)}" ${disabled || !r.proposal ? "disabled" : ""}>Korrigieren</button></td></tr>`).join(""), ["19%", "23%", "17%", "15%", "16%", "10%"], "", sorting)}
            ${pageCtl}`;
    }
    function bindTrailers(c) {
      const details = c.querySelector("#lssstat-trailer-settings");
      details?.addEventListener("toggle", () => {
        if (details.isConnected) trailerUI.open = details.open;
      });
      c.querySelector("#lssstat-trailer-save")?.addEventListener("click", () => {
        if (trailerBlocked() || trailerUI.pending) return;
        const prefs = { ...trailerUI.prefs };
        for (const select of c.querySelectorAll("[data-trailer-rule]")) prefs[select.dataset.trailerRule] = select.value;
        try {
          saveTrailerPreferences(prefs);
        } catch (error) {
          alert(`Speichern fehlgeschlagen: ${error.message}`);
          return;
        }
        trailerUI.prefs = prefs;
        trailerUI.open = false;
        trailerUI.message = "Standard-Zugfahrzeuge gespeichert.";
        state.page = 0;
        render();
      });
      for (const key of ["center", "type", "status"]) {
        c.querySelector(`#lssstat-trailer-${key}`)?.addEventListener("change", (e) => {
          trailerUI[key] = e.target.value;
          trailerUI.pending = null;
          state.page = 0;
          render();
        });
      }
      c.querySelector("#lssstat-trailer-bulk")?.addEventListener("click", () => trailerPrepare());
      c.querySelectorAll("[data-trailer-fix]").forEach((b) => b.onclick = () => trailerPrepare(b.dataset.trailerFix));
      c.querySelector("#lssstat-trailer-confirm")?.addEventListener("click", trailerConfirm);
      c.querySelector("#lssstat-trailer-cancel")?.addEventListener("click", () => {
        trailerUI.pending = null;
        render();
      });
    }
    return { trailerView, bindTrailers };
  }

  // src/modules/status-verification.js
  async function verifyStatus(check, expected, wait = sleep) {
    for (let i = 0; i < 4; i++) {
      await wait(450);
      if (await check() === expected) return true;
    }
    return false;
  }

  // src/modules/building-manager.js
  function createBuildingManager({
    state,
    dataStore,
    statusState,
    actionManager,
    render,
    progress,
    scrollToTop = () => {
    },
    readBuilding = readBuildingStatus,
    toggleBuilding = requestBuildingToggle,
    submitField = submitBuildingField,
    wait = sleep
  }) {
    const buildingTypeMatches2 = () => buildingTypeMatches(state);
    async function changeBuildingStatus(id, field, target) {
      const local = state.data.byBuilding.get(String(id));
      if (!local) {
        throw Error(
          "Wache/Leitstelle nicht im Statistikmodell"
        );
      }
      if (field === "generate_own_missions" && local.typeId !== "7") {
        throw Error(
          "Eigener Einsatzbereich ist nur für Leitstellen verfügbar"
        );
      }
      const prop = field === "enabled" ? "enabled" : "ownMissions";
      const before = await readBuilding(id);
      if (typeof before[field] !== "boolean") {
        throw Error(`API-Feld ${field} fehlt`);
      }
      if (before[field] !== local[prop]) {
        dataStore.updateBuildingStatus(id, prop, before[field]);
        throw Error(
          "Status wurde extern geändert. Anzeige korrigiert; erneut prüfen."
        );
      }
      if (before[field] === target) return;
      const name2 = field === "enabled" ? "building[active]" : "building[generate_own_missions]";
      if (field === "enabled") {
        await toggleBuilding(id);
      } else if (field === "generate_own_missions") {
        await submitField(
          id,
          name2,
          target,
          before[field]
        );
      } else {
        throw new Error(
          `Unbekannte Gebäudeeinstellung: ${field}`
        );
      }
      const confirmed = await verifyStatus(async () => {
        const current = await readBuilding(id);
        return current[field];
      }, target, wait);
      if (!confirmed) {
        statusState.needsReload = true;
        throw Error(
          "Schreibzugriff erfolgte, aber neuer Serverstatus nicht bestätigt. Bitte alle Daten neu laden."
        );
      }
      dataStore.updateBuildingStatus(id, prop, target);
    }
    function beginBuildingBulk(target) {
      if (actionManager.isBlocked()) return;
      if (state.writing || state.loading || state.pending || state.writeNeedsRefresh || state.buildingBulkPending || actionManager.singleBusy || statusState.needsReload) {
        return;
      }
      const ids = buildingTypeMatches2().filter(
        (s) => typeof s.enabled === "boolean" && s.enabled !== target
      ).map((s) => s.id);
      if (!ids.length) return;
      state.buildingBulkPending = {
        ids,
        target,
        description: state.detail.name
      };
      render();
      scrollToTop();
    }
    async function executeBuildingBulk() {
      const plan = state.buildingBulkPending;
      if (!plan) return;
      await actionManager.runBatch({
        items: plan.ids,
        label: plan.target ? "Wachen aktivieren" : "Wachen deaktivieren",
        onStart: () => {
          state.buildingBulkPending = null;
        },
        execute: async (id) => {
          const station = state.data.byBuilding.get(id);
          if (!station || station.enabled === plan.target) {
            return { changed: false };
          }
          await changeBuildingStatus(id, "enabled", plan.target);
          return { changed: true, message: `OK: ${station.name} (${id})` };
        },
        onProgress: ({ changed, skipped }) => progress(
          `Wachen: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
        ),
        onError: (error, id) => {
          state.writeLog.push(`FEHLER ${id ?? "Ausführung"}: ${error.message}`);
          console.error("[LSS Gebäude-Massenaktion]", error);
        },
        onFinish: ({ changed, skipped, failed, aborted }) => {
          state.writeLog.push(`${failed ? "Fehler" : aborted ? "Abgebrochen" : "Fertig"}: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen.`);
          progress(failed ? "Fehler: Bitte Statistik vollständig neu laden" : aborted ? `Abgebrochen: ${fmt(changed)} Wachen geändert` : `Fertig: ${fmt(changed)} Wachen geändert`);
        }
      });
    }
    return { buildingTypeMatches: buildingTypeMatches2, changeBuildingStatus, beginBuildingBulk, executeBuildingBulk };
  }

  // src/modules/vehicle-manager.js
  function createVehicleManager({
    state,
    dataStore,
    statusState,
    readVehicle = readVehicleStatus,
    writeVehicle = requestVehicleStatus,
    wait = sleep
  }) {
    async function changeVehicleStatus(id, target) {
      const vehicle = state.data.vehicleById.get(String(id));
      if (!vehicle) {
        throw Error(
          "Fahrzeug nicht im Statistikmodell"
        );
      }
      const before = await readVehicle(id);
      if (before !== Number(vehicle.status)) {
        dataStore.updateVehicleStatus(id, before);
        throw Error(
          "FMS wurde extern geändert. Anzeige korrigiert; erneut prüfen."
        );
      }
      if (![2, 6].includes(before)) {
        throw Error(
          `FMS ${before} darf nicht automatisch geändert werden`
        );
      }
      if ((before === 2 ? 6 : 2) !== target) {
        throw Error(
          "Zielstatus passt nicht zum Ausgangsstatus"
        );
      }
      await writeVehicle(id, target);
      const confirmed = await verifyStatus(
        () => readVehicle(id),
        target,
        wait
      );
      if (!confirmed) {
        statusState.needsReload = true;
        throw Error(
          "FMS-Änderung konnte nicht bestätigt werden. Bitte Daten neu laden."
        );
      }
      dataStore.updateVehicleStatus(id, target);
    }
    return { changeVehicleStatus };
  }

  // src/modules/extensions.js
  function createExtensionManager({
    state,
    dataStore,
    actionManager,
    render,
    progress,
    readState = readExtensionState,
    toggle = requestExtensionToggle,
    wait = sleep,
    getToken = () => document.querySelector('meta[name="csrf-token"]')?.content
  }) {
    function actionPlan(sites, target) {
      return sites.filter(
        (s) => s.available && s.enabled !== target
      ).map((s) => ({
        ...s,
        st: state.data.byBuilding.get(s.buildingId)
      }));
    }
    function beginWrite(sites, target, description) {
      if (actionManager.isBlocked()) return;
      if (state.loading || state.writing || state.writeNeedsRefresh || state.pending) {
        return;
      }
      const candidates = actionPlan(sites, target);
      const ready = candidates.filter(
        (s) => Number.isInteger(s.metaIndex)
      );
      const blocked = candidates.length - ready.length;
      state.pending = {
        ready,
        blocked,
        target,
        description
      };
      render();
    }
    async function postToggle(s, target) {
      const token = getToken();
      if (!token) {
        throw Error("CSRF-Token fehlt");
      }
      if (!Number.isInteger(s.metaIndex)) {
        throw Error("Erweiterungsindex nicht eindeutig");
      }
      const before = await readState(s);
      if (before.available !== true) {
        throw Error("Erweiterung ist noch im Bau");
      }
      if (before.enabled !== s.enabled) {
        throw Error(
          "Der gespeicherte Zustand ist veraltet. Bitte Daten aktualisieren."
        );
      }
      if (before.enabled === target) {
        dataStore.updateExtension(s, before);
        return false;
      }
      await toggle(s, token);
      let verified = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        await wait(500);
        const current = await readState(s);
        if (current.available === true && current.enabled === target) {
          dataStore.updateExtension(s, current);
          verified = true;
          break;
        }
      }
      if (!verified) {
        throw Error(
          "Serverzustand konnte nicht bestätigt werden. Keine weiteren Änderungen durchführen."
        );
      }
      return true;
    }
    async function executeWrites() {
      const p = state.pending;
      if (!p || !p.ready.length) return;
      await actionManager.runBatch({
        items: p.ready,
        label: p.target ? "Erweiterungen aktivieren" : "Erweiterungen deaktivieren",
        onStart: () => {
          state.pending = null;
        },
        execute: async (s) => {
          const changed = await postToggle(s, p.target);
          return { changed, message: `${changed ? "OK" : "ÜBERSPRUNGEN"}: ${s.st?.name || s.buildingId}` };
        },
        onProgress: ({ changed, skipped }) => progress(
          `Erweiterungen: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
        ),
        onError: (error, s) => {
          state.writeLog.push(`FEHLER ${s?.buildingId ?? "Ausführung"}: ${error.message}`);
        },
        onFinish: ({ changed, skipped, failed, aborted }) => {
          state.pending = null;
          state.writeLog.push(`Beendet: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen.`);
          progress(failed ? "Fehler: Daten bitte vollständig aktualisieren" : aborted ? `Abgebrochen: ${fmt(changed)} Erweiterungen geändert` : `Fertig: ${fmt(changed)} Erweiterungen geändert`);
        }
      });
    }
    return { actionPlan, beginWrite, postToggle, executeWrites };
  }

  // src/services/action-manager.js
  function createActionManager({ state, render, needsReload = () => false, wait = sleep }) {
    let singleBusy = false;
    const isBlocked = () => singleBusy || state.loading || state.writing || state.writeNeedsRefresh || needsReload();
    function stop() {
      if (!state.writing) return false;
      state.stopWrite = true;
      return true;
    }
    async function runBatch({ items, label = "Massenaktion", onStart, execute, onProgress, onError, onFinish }) {
      if (isBlocked() || !items?.length) return null;
      const result = { changed: 0, skipped: 0, failed: false, aborted: false };
      state.writing = true;
      state.stopWrite = false;
      state.writeLog = [];
      const batch = state.batchProgress = {
        label,
        total: items.length,
        changed: 0,
        skipped: 0,
        errors: 0,
        phase: "preparing"
      };
      let current;
      let executing = false;
      try {
        onStart?.();
        batch.phase = "running";
        render();
        for (const item of items) {
          if (state.stopWrite) break;
          current = item;
          executing = true;
          const outcome = await execute(item, () => state.stopWrite);
          if (outcome === null && state.stopWrite) {
            executing = false;
            break;
          }
          if (typeof outcome?.changed !== "boolean") {
            throw Error("Aktion lieferte keinen bestätigten Zustand");
          }
          executing = false;
          if (outcome.changed) result.changed++;
          else result.skipped++;
          batch.changed = result.changed;
          batch.skipped = result.skipped;
          if (outcome.message) state.writeLog.push(outcome.message);
          onProgress?.(result);
          render();
          await wait(ACTION_DELAY_MS);
        }
      } catch (error) {
        result.failed = true;
        if (executing) batch.errors++;
        state.stopWrite = true;
        state.writeNeedsRefresh = true;
        if (onError) onError(error, current);
        else state.writeLog.push(`FEHLER: ${error.message}`);
      } finally {
        result.aborted = state.stopWrite && !result.failed;
        state.writing = false;
        batch.phase = result.failed ? "error" : result.aborted ? "aborted" : "done";
        onFinish?.(result);
        render();
      }
      return result;
    }
    async function runSingle({ onStart, execute, onSuccess, onError }) {
      if (isBlocked()) return null;
      singleBusy = true;
      let attempted = false;
      try {
        onStart?.();
        render();
        attempted = true;
        await execute();
        onSuccess?.();
        return true;
      } catch (error) {
        state.writeNeedsRefresh = true;
        onError?.(error);
        return false;
      } finally {
        try {
          if (attempted) await wait(ACTION_DELAY_MS);
        } finally {
          singleBusy = false;
          render();
        }
      }
    }
    return { get singleBusy() {
      return singleBusy;
    }, isBlocked, stop, runBatch, runSingle };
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
      const centerOptions = state.data.centers.slice().sort((a, b) => a.name.localeCompare(b.name, "de")).map((c) => `
                <option value="${esc(c.id)}"
                    ${state.buildingCenter === c.id ? "selected" : ""}>
                    ${esc(c.name)}
                </option>
            `).join("");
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
                <label>
                    Leitstellenbereich:
                    <select id="lssstat-building-center">
                        ${option(
        "all",
        "Alle Leitstellenbereiche",
        state.buildingCenter
      )}
                        ${centerOptions}
                    </select>
                </label>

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
                    <button data-building-bulk="on"
                        ${blocked || inactive === 0 ? "disabled" : ""}>
                        Alle ${fmt(inactive)} aktivieren
                    </button>

                    <button data-building-bulk="off"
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

                        <button class="primary"
                            id="lssstat-building-confirm">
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
      const centerOptions = [
        ["all", "Alle Leitstellenbereiche"],
        ...state.data.centers.slice().sort(
          (a, b) => a.name.localeCompare(b.name, "de")
        ).map((c) => [c.id, c.name])
      ];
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
          "Leitstellenbereich",
          centerOptions
        ],
        [
          "station",
          "Aktivstatus",
          statusOptions
        ],
        [
          "stationType",
          "Gebäudetyp",
          buildingTypeOptions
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
    <label for="lssstat-center">
        Leitstellenbereich:
            </label>

<select id="lssstat-center">
    <option value="all">
        Alle Leitstellenbereiche
            </option>

${state.data.centers.slice().sort(
        (a, b) => a.name.localeCompare(b.name, "de")
      ).map((c) => `
             <option
               value="${esc(c.id)}"
               ${c.id === state.center ? "selected" : ""}
             >${esc(c.name)}</option>
           `).join("")}
</select>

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
data-row-extension="${esc(x.key)}"
${locked || !canActivate ? "disabled" : ""}
>
    Alle aktivieren
    (${fmt(canActivate)})
        </button>

<button
data-row-bulk="deactivate"
data-row-extension="${esc(x.key)}"
class="danger"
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
${inactive && !state.writing && !state.writeNeedsRefresh ? "" : "disabled"}
>
    Alle deaktivierten aktivieren
    (${fmt(inactive)})
        </button>

<button
data-bulk="deactivate"
class="danger"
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
class="primary"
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
  function batchProgressView(batch, stopping = false) {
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
      errors: `${fmt(batch.errors)} Fehler`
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
      for (const key of ["title", "count", "changed", "skipped", "errors"]) {
        const el = $(`#lssstat-batch-${key}`);
        if (el.textContent !== view[key]) el.textContent = view[key];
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
      extensions: [...extensions.values()],
      vehicleByType,
      vehicleById,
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
      personnelPhase: 3,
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
      ...management ? [["personnel", "Personalverwaltung"], ["trailers", "Anhängerzuweisung"]] : [],
      ["centers", "Leitstellenbereiche"]
    ];
    let lastNavigationHTML;
    function render() {
      renderBatchProgress();
      const content = $("#lssstat-content");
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
      $("#lssstat-export").disabled = !state.data || state.tab === "overview" || state.writing;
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
        html += `
       <details>
         <summary>
           Änderungsprotokoll
           (${state.writeLog.length})
         </summary>
         <pre>${esc(
          state.writeLog.slice(-100).join("\n")
        )}</pre>
       </details>
     `;
      }
      if (management && state.pending) {
        html += writeDialog();
      }
      if (management && state.tab === "trailers") {
        html += trailerView();
      } else if (management && state.tab === "personnel") {
        html += personnelView();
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
      bind();
      decorateStatusViews();
    }
    function bind() {
      const c = $("#lssstat-content");
      if (management && state.tab === "trailers") bindTrailers(c);
      if (management && state.tab === "personnel") bindPersonnel(c);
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
      const csv = buildCSV({ state, stationFilters, filter, personnelManager, trailerManager, statistics });
      downloadCSV(csv, state.tab);
    }
    render();
  }

  // src/ui/styles.css
  var styles_default = '\r\n #lssstat-launcher {\r\n   display:block!important;\r\n   position:static!important;\r\n   padding:15px!important;\r\n   margin:0!important;\r\n   background:transparent!important;\r\n   color:white!important;\r\n   border:0!important;\r\n   box-shadow:none!important;\r\n   font:14px system-ui!important;\r\n   cursor:pointer!important;\r\n }\r\n\r\n #lssstat-launcher:hover {\r\n   background:#0002!important;\r\n }\r\n\r\n #lssstat-nav-item.lssstat-fallback {\r\n   position:fixed!important;\r\n   left:18px!important;\r\n   bottom:18px!important;\r\n   z-index:2147483600!important;\r\n   background:#b8242e!important;\r\n   border-radius:9px!important;\r\n   list-style:none!important;\r\n }\r\n\r\n #lssstat-root {\r\n   --bg:#14181e;\r\n   --panel:#202630;\r\n   --alt:#252c36;\r\n   --head:#363f4b;\r\n   --text:#f0f3f6;\r\n   --muted:#afbac7;\r\n   --line:#414955;\r\n   --input:#292f39;\r\n   --link:#ffa0a5;\r\n   --hover:#343d49;\r\n   --notice:#262d37;\r\n   --red:#b8242e;\r\n\r\n   position:fixed!important;\r\n   inset:3vh 3vw!important;\r\n   z-index:2147483601!important;\r\n   display:none;\r\n   flex-direction:column!important;\r\n   overflow:hidden!important;\r\n   border-radius:14px!important;\r\n   border:1px solid var(--line)!important;\r\n   background:var(--bg)!important;\r\n   color:var(--text)!important;\r\n   font:16px/1.5 system-ui,sans-serif!important;\r\n   box-shadow:0 20px 70px #000b!important;\r\n   color-scheme:dark!important;\r\n }\r\n\r\n #lssstat-root[data-theme=light] {\r\n   --bg:#f3f5f8;\r\n   --panel:#fff;\r\n   --alt:#f5f7fa;\r\n   --head:#e5e9ee;\r\n   --text:#202631;\r\n   --muted:#64717e;\r\n   --line:#d3dbe5;\r\n   --input:#fff;\r\n   --link:#a6212e;\r\n   --hover:#e9edf2;\r\n   --notice:#e8edf3;\r\n   color-scheme:light!important;\r\n }\r\n\r\n #lssstat-root * {\r\n   box-sizing:border-box!important;\r\n }\r\n\r\n #lssstat-root header {\r\n   display:flex!important;\r\n   align-items:center!important;\r\n   justify-content:space-between!important;\r\n   gap:10px!important;\r\n   flex-wrap:wrap!important;\r\n   padding:12px 18px!important;\r\n   background:linear-gradient(\r\n     100deg,#b8242e,#751722\r\n   )!important;\r\n   color:white!important;\r\n }\r\n\r\n #lssstat-root h2 {\r\n   font:700 21px system-ui!important;\r\n   color:white!important;\r\n   margin:0!important;\r\n }\r\n\r\n #lssstat-root h3 {\r\n   font-size:21px!important;\r\n   color:var(--text)!important;\r\n   margin:15px 0 10px!important;\r\n }\r\n\r\n #lssstat-root button,\r\n #lssstat-root input,\r\n #lssstat-root select {\r\n   font:inherit!important;\r\n   min-height:34px!important;\r\n   border:1px solid var(--line)!important;\r\n   border-radius:7px!important;\r\n   padding:7px 10px!important;\r\n   background:var(--input)!important;\r\n   color:var(--text)!important;\r\n }\r\n\r\n #lssstat-root button {\r\n   cursor:pointer!important;\r\n   font-weight:600!important;\r\n }\r\n #lssstat-root button.lssstat-detail-btn {\r\n    min-height: 26px !important;\r\n    padding: 3px 9px !important;\r\n    margin-left: 12px !important;\r\n    font-size: 13px !important;\r\n    font-weight: 500 !important;\r\n    color: var(--muted) !important;\r\n    background: var(--panel) !important;\r\n    border: 1px solid var(--line) !important;\r\n}\r\n\r\n#lssstat-root button.lssstat-detail-btn:hover {\r\n    color: var(--text) !important;\r\n    border-color: var(--link) !important;\r\n}\r\n\r\n  /* ==========================================\r\n     STATUSBUTTONS – AKTIV / INAKTIV\r\n     ========================================== */\r\n\r\n  #lssstat-root button.lssstat-status-active {\r\n    background: rgba(63, 142, 106, 0.18) !important;\r\n    border: 1px solid rgba(95, 170, 130, 0.48) !important;\r\n    color: #91d5aa !important;\r\n    font-weight: 600 !important;\r\n    min-width: 92px !important;\r\n    transition: background .15s ease, border-color .15s ease !important;\r\n  }\r\n\r\n  #lssstat-root button.lssstat-status-inactive {\r\n    background: rgba(184, 91, 94, 0.18) !important;\r\n    border: 1px solid rgba(200, 110, 115, 0.48) !important;\r\n    color: #eba0a4 !important;\r\n    font-weight: 600 !important;\r\n    min-width: 92px !important;\r\n    transition: background .15s ease, border-color .15s ease !important;\r\n  }\r\n\r\n  #lssstat-root button.lssstat-status-active:hover:not(:disabled) {\r\n    background: rgba(63, 142, 106, 0.30) !important;\r\n    border-color: #73b791 !important;\r\n  }\r\n\r\n  #lssstat-root button.lssstat-status-inactive:hover:not(:disabled) {\r\n    background: rgba(184, 91, 94, 0.30) !important;\r\n    border-color: #d18b90 !important;\r\n  }\r\n\r\n  /* Angepasste Farben für den Light Mode */\r\n\r\n  #lssstat-root[data-theme=light] button.lssstat-status-active {\r\n    background: #e1f1e7 !important;\r\n    border-color: #a5cbb3 !important;\r\n    color: #276b46 !important;\r\n  }\r\n\r\n  #lssstat-root[data-theme=light] button.lssstat-status-inactive {\r\n    background: #f8e6e7 !important;\r\n    border-color: #dbafb2 !important;\r\n    color: #97454c !important;\r\n  }\r\n\r\n\r\n #lssstat-root button:disabled {\r\n   opacity:.42!important;\r\n   cursor:default!important;\r\n }\r\n\r\n #lssstat-root button:hover:not(:disabled) {\r\n   border-color:#df6870!important;\r\n   background:var(--hover)!important;\r\n }\r\n\r\n #lssstat-root button.primary,\r\n #lssstat-root .tabs button.active {\r\n   background:var(--red)!important;\r\n   border-color:#e45760!important;\r\n   color:white!important;\r\n }\r\n\r\n #lssstat-root .toolbar,\r\n #lssstat-root .tabs {\r\n   display:flex!important;\r\n   gap:8px!important;\r\n   flex-wrap:wrap!important;\r\n   align-items:center!important;\r\n   padding:10px 17px!important;\r\n   background:var(--panel)!important;\r\n   border-bottom:1px solid var(--line)!important;\r\n }\r\n\r\n /* Zentraler Fortschritt für bestätigte Massenaktionen */\r\n #lssstat-root #lssstat-batch-progress {\r\n   flex:1 1 270px;\r\n   max-width:540px;\r\n   min-width:0;\r\n   display:grid;\r\n   gap:3px;\r\n   font-size:12px;\r\n   line-height:1.35;\r\n   color:var(--text);\r\n   --batch-color:#d5a848;\r\n   --batch-ok:#91d5aa;\r\n   --batch-error:#ee858b;\r\n }\r\n #lssstat-root #lssstat-batch-progress[hidden],\r\n #lssstat-root #lssstat-progress[hidden] {display:none!important;}\r\n #lssstat-root[data-theme=light] #lssstat-batch-progress {\r\n   --batch-ok:#247344;\r\n   --batch-error:#ad2632;\r\n }\r\n #lssstat-root #lssstat-batch-progress[data-phase="done"] {--batch-color:var(--batch-ok);}\r\n #lssstat-root #lssstat-batch-progress[data-phase="error"] {--batch-color:var(--batch-error);}\r\n #lssstat-root #lssstat-batch-progress[data-phase="preparing"],\r\n #lssstat-root #lssstat-batch-progress[data-phase="aborted"] {--batch-color:var(--muted);}\r\n #lssstat-root .batch-progress-head {\r\n   display:flex;\r\n   justify-content:space-between;\r\n   align-items:baseline;\r\n   flex-wrap:wrap;\r\n   gap:2px 10px;\r\n   font-weight:600;\r\n }\r\n #lssstat-root #lssstat-batch-count {white-space:nowrap;font-variant-numeric:tabular-nums;}\r\n #lssstat-root #lssstat-batch-bar {\r\n   appearance:none;\r\n   display:block;\r\n   width:100%;\r\n   height:7px;\r\n   border:0;\r\n   border-radius:999px;\r\n   overflow:hidden;\r\n   background:var(--line);\r\n   color:var(--batch-color);\r\n }\r\n #lssstat-root #lssstat-batch-bar::-webkit-progress-bar {background:var(--line);}\r\n #lssstat-root #lssstat-batch-bar::-webkit-progress-value {background:var(--batch-color);border-radius:999px;}\r\n #lssstat-root #lssstat-batch-bar::-moz-progress-bar {background:var(--batch-color);border-radius:999px;}\r\n #lssstat-root .batch-progress-details {display:flex;flex-wrap:wrap;gap:2px 10px;color:var(--muted);}\r\n #lssstat-root #lssstat-batch-changed {color:var(--batch-ok);}\r\n #lssstat-root #lssstat-batch-progress[data-phase="error"] #lssstat-batch-errors {color:var(--batch-error);}\r\n\r\n #lssstat-root .body {\r\n   flex:1!important;\r\n   min-height:0!important;\r\n   overflow:auto!important;\r\n   padding:16px 18px!important;\r\n   background:var(--bg)!important;\r\n   color:var(--text)!important;\r\n }\r\n\r\n #lssstat-root .notice {\r\n   padding:10px 13px!important;\r\n   background:var(--notice)!important;\r\n   color:var(--text)!important;\r\n   border:1px solid var(--line)!important;\r\n   border-radius:8px!important;\r\n   margin:0 0 12px!important;\r\n   font-size:16px!important;\r\n }\r\n\r\n #lssstat-root .error {\r\n   border-color:#d24f5b!important;\r\n }\r\n\r\n #lssstat-root .muted {\r\n   color:var(--muted)!important;\r\n }\r\n\r\n #lssstat-root .metrics {\r\n   display:grid!important;\r\n   grid-template-columns:\r\n     repeat(auto-fit,minmax(175px,1fr))!important;\r\n   gap:12px!important;\r\n   margin:12px 0 20px!important;\r\n }\r\n\r\n #lssstat-root .metric,\r\n #lssstat-root .chart {\r\n   background:var(--panel)!important;\r\n   color:var(--text)!important;\r\n   border:1px solid var(--line)!important;\r\n   border-radius:11px!important;\r\n   padding:15px!important;\r\n }\r\n\r\n #lssstat-root .metric strong {\r\n   display:block!important;\r\n   font-size:29px!important;\r\n   color:var(--text)!important;\r\n }\r\n\r\n #lssstat-root .tablebox {\r\n   width:100%!important;\r\n   overflow-x:auto!important;\r\n   border:1px solid var(--line)!important;\r\n   border-radius:9px!important;\r\n }\r\n\r\n #lssstat-root table {\r\n   width:100%!important;\r\n   border-collapse:collapse!important;\r\n   table-layout:fixed!important;\r\n   color:var(--text)!important;\r\n   background:var(--panel)!important;\r\n }\r\n\r\n #lssstat-root th,\r\n #lssstat-root td {\r\n   padding:9px 12px!important;\r\n   border-bottom:1px solid var(--line)!important;\r\n   color:var(--text)!important;\r\n   vertical-align:top!important;\r\n   font-size:18px!important;\r\n   overflow-wrap:anywhere!important;\r\n }\r\n\r\n #lssstat-root th {\r\n   background:var(--head)!important;\r\n   text-align:left!important;\r\n }\r\n\r\n #lssstat-root tr:nth-child(even) td {\r\n   background:var(--alt)!important;\r\n }\r\n\r\n #lssstat-root tr:hover td {\r\n   background:var(--hover)!important;\r\n }\r\n\r\n #lssstat-root .num {\r\n   text-align:right!important;\r\n   white-space:nowrap!important;\r\n   font-variant-numeric:tabular-nums!important;\r\n }\r\n\r\n #lssstat-root .linkbtn {\r\n   border:0!important;\r\n   min-height:0!important;\r\n   padding:0!important;\r\n   background:transparent!important;\r\n   color:var(--link)!important;\r\n   font-size:18px!important;\r\n   text-decoration:underline!important;\r\n }\r\n\r\n #lssstat-root a,\r\n #lssstat-root summary {\r\n   color:var(--link)!important;\r\n   cursor:pointer!important;\r\n }\r\n\r\n #lssstat-root .subrow td {\r\n   font-size:18px!important;\r\n   color:var(--muted)!important;\r\n }\r\n\r\n #lssstat-root .indent {\r\n   padding-left:30px!important;\r\n }\r\n\r\n #lssstat-root .pager {\r\n   display:flex!important;\r\n   gap:12px!important;\r\n   align-items:center!important;\r\n   justify-content:center!important;\r\n   margin:15px!important;\r\n }\r\n\r\n #lssstat-root .charts {\r\n   display:grid!important;\r\n   grid-template-columns:\r\n     repeat(auto-fit,minmax(410px,1fr))!important;\r\n   gap:14px!important;\r\n   margin:15px 0!important;\r\n }\r\n\r\n #lssstat-root .chartrow {\r\n   display:flex!important;\r\n   gap:16px!important;\r\n   align-items:center!important;\r\n   flex-wrap:wrap!important;\r\n }\r\n\r\n #lssstat-root .legend {\r\n   flex:1!important;\r\n   min-width:170px!important;\r\n   max-height:300px!important;\r\n   overflow:auto!important;\r\n }\r\n\r\n #lssstat-root .legenditem {\r\n   display:flex!important;\r\n   gap:8px!important;\r\n   align-items:flex-start!important;\r\n   margin:5px 0!important;\r\n   font-size:14px!important;\r\n   cursor:pointer!important;\r\n   padding:3px!important;\r\n   border-radius:5px!important;\r\n }\r\n\r\n #lssstat-root .legenditem.active {\r\n   background:var(--hover)!important;\r\n   font-weight:700!important;\r\n }\r\n\r\n #lssstat-root .swatch {\r\n   width:11px!important;\r\n   height:11px!important;\r\n   min-width:11px!important;\r\n   margin-top:5px!important;\r\n   border-radius:3px!important;\r\n }\r\n\r\n #lssstat-root .pie {\r\n   width:220px!important;\r\n   height:220px!important;\r\n   flex:none!important;\r\n   overflow:visible!important;\r\n }\r\n\r\n #lssstat-root .pie-segment {\r\n   cursor:pointer!important;\r\n   transition:transform .12s ease,\r\n     opacity .12s ease!important;\r\n   transform-box:fill-box!important;\r\n   transform-origin:center!important;\r\n }\r\n\r\n #lssstat-root .pie-segment.active {\r\n   transform:scale(1.035)!important;\r\n   filter:brightness(1.16)!important;\r\n   stroke:var(--panel)!important;\r\n   stroke-width:2px!important;\r\n }\r\n\r\n /* ==========================================\r\n   AUSBAUSTUFEN\r\n   ========================================== */\r\n\r\n#lssstat-root .level-info {\r\n    min-width: 65px !important;\r\n    max-width: 120px !important;\r\n}\r\n\r\n#lssstat-root .level-text {\r\n    font-size: 15px !important;\r\n    font-weight: 600 !important;\r\n    white-space: nowrap !important;\r\n}\r\n\r\n#lssstat-root .level-track {\r\n    width: 100% !important;\r\n    height: 6px !important;\r\n    margin-top: 5px !important;\r\n    background: var(--line) !important;\r\n    border-radius: 4px !important;\r\n    overflow: hidden !important;\r\n}\r\n\r\n#lssstat-root .level-fill {\r\n    height: 100% !important;\r\n    background: var(--red) !important;\r\n    border-radius: 4px !important;\r\n}\r\n\r\n#lssstat-root .level-fill.complete {\r\n    background: #47986c !important;\r\n}\r\n /* ==========================================\r\n   PERSONALVERWALTUNG\r\n   ========================================== */\r\n\r\n#lssstat-root .personnel-defaults {\r\n    border: 1px solid var(--line) !important;\r\n    background: var(--panel) !important;\r\n    border-radius: 9px !important;\r\n    padding: 12px 15px !important;\r\n    margin: 12px 0 !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults summary {\r\n    font-size: 16px !important;\r\n    font-weight: 600 !important;\r\n    cursor: pointer !important;\r\n    user-select: none !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults-content {\r\n    margin-top: 15px !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults-table {\r\n    max-width: 700px !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults-table td {\r\n    vertical-align: middle !important;\r\n    padding: 6px 12px !important;\r\n    font-size: 16px !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults-table input {\r\n    width: 110px !important;\r\n}\r\n\r\n#lssstat-root .personnel-defaults-footer {\r\n    display: flex !important;\r\n    align-items: center !important;\r\n    flex-wrap: wrap !important;\r\n    gap: 12px !important;\r\n    margin-top: 12px !important;\r\n}\r\n\r\n#lssstat-root .lssstat-personnel-table {\r\n    min-width: 1100px !important;\r\n}\r\n\r\n#lssstat-root .lssstat-personnel-table td {\r\n    vertical-align: middle !important;\r\n}\r\n\r\n#lssstat-root .lssstat-personnel-table .actions {\r\n    flex-wrap: wrap !important;\r\n}\r\n\r\n#lssstat-root .lssstat-personnel-table .actions button {\r\n    font-size: 14px !important;\r\n    padding: 5px 9px !important;\r\n}\r\n\r\n #lssstat-root .chart-focus {\r\n   margin-top:10px!important;\r\n   min-height:25px!important;\r\n   font-size:14px!important;\r\n   color:var(--text)!important;\r\n }\r\n\r\n #lssstat-root .stat {\r\n   display:inline-block!important;\r\n   padding:3px 7px!important;\r\n   background:var(--head)!important;\r\n   color:var(--text)!important;\r\n   border-radius:5px!important;\r\n   font-size:18px!important;\r\n }\r\n\r\n #lssstat-root .actionline {\r\n   display:flex!important;\r\n   gap:8px!important;\r\n   align-items:center!important;\r\n   flex-wrap:wrap!important;\r\n }\r\n\r\n #lssstat-root .danger {\r\n   border-color:#a82d39!important;\r\n   color:#f08088!important;\r\n }\r\n\r\n #lssstat-root .actions {\r\n    display: flex !important;\r\n    gap: 8px !important;\r\n    align-items: center !important;\r\n    flex-wrap: nowrap !important;\r\n}\r\n\r\n #lssstat-root .confirmbox {\r\n   border:2px solid #b8242e!important;\r\n   padding:14px!important;\r\n   border-radius:10px!important;\r\n   margin:12px 0!important;\r\n   background:var(--panel)!important;\r\n }\r\n /* Breite Wachenliste mit horizontalem Scrollen */\r\n\r\n#lssstat-root .tablebox:has(\r\n    table.lssstat-stations-table\r\n) table {\r\n    min-width: 1250px !important;\r\n}\r\n\r\n @media(max-width:700px) {\r\n   #lssstat-root {\r\n     inset:0!important;\r\n     border-radius:0!important;\r\n   }\r\n\r\n   #lssstat-root .charts {\r\n     grid-template-columns:1fr!important;\r\n   }\r\n\r\n   #lssstat-root .body {\r\n     padding:10px!important;\r\n   }\r\n\r\n   #lssstat-root table {\r\n     min-width:650px!important;\r\n   }\r\n }\r\n\r\n/* Shared sortable headers (both editions). */\r\n#lssstat-root th button.lssstat-sort-header {\r\n    display: inline-flex !important;\r\n    min-height: 0 !important;\r\n    align-items: center !important;\r\n    gap: 5px !important;\r\n    background: transparent !important;\r\n    border: 0 !important;\r\n    box-shadow: none !important;\r\n    padding: 0 !important;\r\n    margin: 0 !important;\r\n    color: inherit !important;\r\n    font: inherit !important;\r\n    text-align: inherit !important;\r\n    cursor: pointer !important;\r\n    white-space: normal !important;\r\n}\r\n#lssstat-root .lssstat-sort-arrow { color: var(--muted); flex-shrink: 0; }\r\n#lssstat-root th button.lssstat-sort-header.selected,\r\n#lssstat-root th button.lssstat-sort-header:hover,\r\n#lssstat-root th button.lssstat-sort-header.selected .lssstat-sort-arrow {\r\n    color: var(--link) !important;\r\n}\r\n#lssstat-root th button.lssstat-sort-header:focus-visible { outline: 2px solid var(--link) !important; }\r\n';

  // src/entries/management.js
  startApp({ css: styles_default, management: {
    createPersonnelManager,
    createPersonnelViews,
    createTrailerManager,
    trailerCatalog,
    createTrailerViews,
    createBuildingManager,
    createVehicleManager,
    createExtensionManager,
    createActionManager,
    loadPersonnelDefaults,
    loadTrailerPreferences
  } });
})();
