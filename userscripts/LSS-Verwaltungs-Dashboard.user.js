// ==UserScript==
// @name         LSS Verwaltungs-Dashboard
// @license      MIT
// @version      3.7.0
// @author       cpu99 x ChatGPT
// @icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png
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
  var STATUS_FILTER_LABEL = "Status";
  function centerFilterOptions(centers = []) {
    return [["all", "Alle Leitstellenbereiche"], ...centers.map((c) => [String(c.id), String(c.name)]).sort((a, b) => a[1].localeCompare(b[1], "de", { numeric: true }) || a[0].localeCompare(b[0], "de"))];
  }
  function filterSelect(id, label, value, options, disabled = false) {
    return '<label for="' + esc(id) + '">' + esc(label) + ': <select id="' + esc(id) + '" ' + (disabled ? "disabled" : "") + ">" + options.map(([key2, name2]) => '<option value="' + esc(key2) + '" ' + (String(key2) === String(value) ? "selected" : "") + ">" + esc(name2) + "</option>").join("") + "</select></label>";
  }
  function centerFilter(id, value, centers, disabled = false) {
    return filterSelect(id, CENTER_FILTER_LABEL, value, centerFilterOptions(centers), disabled);
  }
  function extensionKindFilter(id, value, options, categorySelected, disabled = false) {
    const label = categorySelected ? options.length ? "Alle" : "Keine Erweiterungen" : "Gebäudetyp wählen";
    return filterSelect(
      id,
      "Erweiterungstyp",
      value,
      [["all", label], ...categorySelected ? options : []],
      disabled || !categorySelected || !options.length
    );
  }
  function fitToolbarSelects(root) {
    const nativeSizing = globalThis.CSS?.supports?.("field-sizing", "content");
    for (const select of root.querySelectorAll(".toolbar select:not([multiple])")) {
      if (!select.options || select.size > 1) continue;
      const fit = () => {
        const option = select.options[select.selectedIndex];
        if (!option) return;
        const label = option.label;
        select.title = label;
        if (nativeSizing) return;
        const probe = select.cloneNode(false);
        probe.removeAttribute("id");
        probe.removeAttribute("name");
        probe.removeAttribute("style");
        const only = option.cloneNode(true);
        only.disabled = false;
        only.selected = true;
        probe.append(only);
        probe.style.setProperty("position", "absolute", "important");
        probe.style.setProperty("visibility", "hidden", "important");
        probe.style.setProperty("pointer-events", "none", "important");
        probe.style.setProperty("width", "auto", "important");
        probe.style.setProperty("max-width", "none", "important");
        probe.style.setProperty("min-width", "0", "important");
        select.parentElement.append(probe);
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        if (width > 0) select.style.setProperty("width", Math.ceil(width) + "px", "important");
      };
      fit();
      select.addEventListener("change", fit);
    }
  }
  function filterInteractionLocked(state, actionManager, localBusy = false) {
    return Boolean(localBusy || state.loading || state.writing || actionManager?.singleBusy || state.pending || state.buildingBulkPending || state.personnelPending);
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
      const key2 = ex.org + "::" + ex.familyKey;
      if (!map.has(key2)) {
        map.set(key2, {
          key: key2,
          org: ex.org,
          name: ex.familyName,
          items: []
        });
      }
      map.get(key2).items.push(ex);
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
    function get2(data, key2, compute) {
      if (data !== store.data || !Number.isSafeInteger(store.revision)) return compute();
      if (revision !== store.revision) {
        revision = store.revision;
        cache.clear();
      }
      if (!cache.has(key2)) cache.set(key2, compute());
      return cache.get(key2);
    }
    return {
      familyRows: (data) => get2(data, "families", () => familyRows(data)),
      vehicleRows: (data) => get2(data, "vehicles", () => vehicleRows(data)),
      chartData: (data, org, kind) => get2(data, JSON.stringify(["chart", org, kind]), () => chartData(data, org, kind))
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
  function nextSort(current, key2) {
    if (current?.key !== key2) return { key: key2, direction: "asc" };
    if (current.direction === "asc") return { key: key2, direction: "desc" };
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
  var named = (columns, key2, direction = "asc", tie = name) => ({ columns, standard: { key: key2, direction }, tie });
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
            unknown: "Daten unklar",
            qualification: "Ausbildung prüfen"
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
  function changeTableSort(state, id, key2) {
    const definition = sortingDefinition(id, id === "building-detail" ? state.data : void 0);
    if (!definition || !Object.hasOwn(definition.columns, key2)) return false;
    state.tableSort ??= /* @__PURE__ */ Object.create(null);
    state.tableSort[id] = nextSort(state.tableSort[id], key2);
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
  var ASSIGNMENT_SETTINGS_KEY = "personnel_assignment_v1";
  function loadAssignmentPreferences() {
    const saved = GM_getValue(ASSIGNMENT_SETTINGS_KEY, {}) || {};
    const types = /* @__PURE__ */ Object.create(null);
    for (const [id, pref] of Object.entries(saved.types || {})) {
      if (!/^\d+$/.test(id) || !pref || typeof pref !== "object") continue;
      types[id] = {
        ignored: pref.ignored === true,
        target: Number.isSafeInteger(pref.target) && pref.target >= 0 ? pref.target : null,
        ...Object.hasOwn(pref, "additionalTrainings") ? { additionalTrainings: pref.additionalTrainings } : {}
      };
    }
    const policy = ["strict", "prefer", "any"].includes(saved.policy) ? saved.policy : "strict";
    return {
      types,
      policy,
      skipUntrained: saved.skipUntrained === true,
      skipFull: saved.skipFull !== false,
      skipBlocked: saved.skipBlocked !== false,
      allowPartial: saved.allowPartial === true,
      removeExcess: saved.removeExcess === true,
      includeTraining: saved.includeTraining === true,
      includeDeployed: saved.includeDeployed === true
    };
  }
  function saveAssignmentPreferences(prefs) {
    GM_setValue(ASSIGNMENT_SETTINGS_KEY, prefs);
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
    let renderedMode = "3";
    const advertisingAction = () => renderedMode === "auto" ? "auto" : "phase";
    function prepareAdvertising(ids) {
      if (renderedMode !== "auto") state.personnelPhase = Number(renderedMode);
      personnelPrepare(advertisingAction(), ids);
    }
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
        const key2 = `${effectiveBuildingType(station)}:${target}`;
        if (!groups.has(key2)) {
          groups.set(key2, {
            name: effectiveBuildingName(station),
            target,
            count: 0
          });
        }
        groups.get(key2).count++;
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
      const options = [...premium === true ? [["auto", "Automatisch"]] : [], ["1", "1 Tag"], ["2", "2 Tage"], ["3", "3 Tage"]];
      renderedMode = options.some(([value]) => value === String(state.personnelPhase)) ? String(state.personnelPhase) : premium === true && state.personnelPhase == null ? "auto" : "3";
      const automatic = renderedMode === "auto";
      const canAdvertise = (s) => automatic ? premium === true && s.hiringAutomatic === false && Number(s.personalTarget) > 0 : s.hiringAutomatic === false && s.hiringPhase === 0;
      const needAdvertising = automatic ? needAuto.length : rows.filter(canAdvertise).length;
      const disabled = state.writing || state.loading || state.pending || state.personnelPending || state.writeNeedsRefresh || actionManager.singleBusy;
      const types = personnelAvailableTypes();
      const sorting = tableSorting(state, "personnel");
      const { items, pageCtl } = pageRows(sorting.rows(rows));
      const pending = state.personnelPending;
      return `
            <h3>Personalwerbung</h3>

            <div class="notice">
                Personalziel und automatische Werbung
                für einzelne oder mehrere Wachen verwalten.
                Die Änderungen werden nach jeder Aktion
                vom Server überprüft.
            </div>
            ${personnelDefaultsView()}

            <div class="toolbar" style="margin:12px 0">
                ${centerFilter("lssstat-personnel-center", state.personnelCenter, state.data.centers)}

                <label>
                    ${BUILDING_TYPE_FILTER_LABEL}:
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
                    class="lssstat-bulk-action"
                    ${disabled || !validTarget || !needTarget.length ? "disabled" : ""}
                >
                    ${fmt(needTarget.length)}
                    Personalziele anpassen
                </button>

                <label>
                    Werbedauer:
                    ${personnelSelect("lssstat-personnel-phase", renderedMode, options)}
                </label>

                <button
                    id="lssstat-personnel-bulk-phase"
                    class="lssstat-bulk-action"
                    ${disabled || !needAdvertising ? "disabled" : ""}
                >
                    Werbung bei ${fmt(needAdvertising)} Wachen starten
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
                            class="lssstat-bulk-action"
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
                                        data-person-phase="${esc(s.id)}"
                                        ${disabled || !canAdvertise(s) ? "disabled" : ""}
                                    >
                                        ${automatic ? "Automatik starten" : renderedMode === "1" ? "1 Tag werben" : renderedMode + " Tage werben"}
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
        if (state.writing || state.loading || state.personnelPending || actionManager.singleBusy) return;
        const value = event.target.value;
        if (value === "auto" && personnelPremium() === true) state.personnelPhase = "auto";
        else if (["1", "2", "3"].includes(value)) state.personnelPhase = Number(value);
        else return;
        state.personnelPending = null;
        render();
      });
      c.querySelector("#lssstat-personnel-bulk-phase")?.addEventListener("click", () => {
        prepareAdvertising(personnelRows().map((s) => s.id));
      });
      c.querySelectorAll("[data-person-phase]").forEach((button) => {
        button.onclick = () => {
          prepareAdvertising([button.dataset.personPhase]);
        };
      });
      c.querySelector("#lssstat-personnel-bulk-target")?.addEventListener("click", () => {
        personnelPrepare(
          "target",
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
      c.querySelector("#lssstat-personnel-confirm")?.addEventListener("click", personnelConfirm);
      c.querySelector("#lssstat-personnel-cancel")?.addEventListener("click", () => {
        state.personnelPending = null;
        render();
      });
    }
    return { personnelView, bindPersonnel };
  }

  // src/modules/personnel-custom.js
  var validKey = (key2) => typeof key2 === "string" && key2.length <= 160 && key2.trim() === key2 && key2.length > 0 && !/[\x00-\x1f\x7f]/.test(key2);
  function hasAdditionalTrainings(pref) {
    const value = pref?.additionalTrainings;
    return value !== void 0 && (!Array.isArray(value) || value.length > 0);
  }
  function additionalTrainings(value, target = Infinity) {
    if (value === void 0) return [];
    if (!Array.isArray(value)) throw Error("Eigene Ausbildungsquoten ungültig");
    const seen = /* @__PURE__ */ new Set();
    const result = value.map((rule) => {
      const min = typeof rule?.min === "string" && /^\d+$/.test(rule.min) ? Number(rule.min) : rule?.min;
      if (!validKey(rule?.key) || seen.has(rule.key) || !Number.isSafeInteger(min) || min < 1)
        throw Error("Eigene Ausbildungsquoten müssen eindeutige Ausbildungen und positive ganze Anzahlen enthalten");
      seen.add(rule.key);
      return { key: rule.key, min };
    });
    if (result.reduce((sum, r) => sum + r.min, 0) > target) throw Error("Eigene Ausbildungsquoten überschreiten die Soll-Besatzung");
    return result;
  }
  function trainingCatalog(schoolings) {
    if (!schoolings || typeof schoolings !== "object" || Array.isArray(schoolings)) throw Error("Lehrgangskatalog ungültig");
    const schools = /* @__PURE__ */ new Map();
    for (const [school, entries] of Object.entries(schoolings)) {
      if (!school.trim() || !Array.isArray(entries)) throw Error("Lehrgangskatalog ungültig");
      const lessons = /* @__PURE__ */ new Map();
      for (const entry of entries) {
        if (!validKey(entry?.key) || typeof entry.caption !== "string" || !entry.caption.trim() || lessons.has(entry.key))
          throw Error("Lehrgangskatalog enthält ungültige oder doppelte Einträge");
        lessons.set(entry.key, entry.caption.trim());
      }
      schools.set(school, lessons);
    }
    if (!schools.size) throw Error("Lehrgangskatalog leer");
    return schools;
  }
  var smallType = { "0": "18", "2": "20", "6": "19" };
  var normalType = { "18": "0", "20": "2", "19": "6" };
  function stationSchoolTypes(station, buildingMeta) {
    if (!station || station.typeId == null) return null;
    const type2 = String(station.typeId), effective = station.small ? smallType[type2] ?? type2 : type2;
    const groups = buildingMeta?.[effective]?.schoolingTypes ?? buildingMeta?.[normalType[effective] ?? smallType[effective]]?.schoolingTypes;
    return Array.isArray(groups) && groups.every((g) => typeof g === "string" && g.trim()) ? [...new Set(groups)] : null;
  }
  function stationTrainingOptions(station, buildingMeta, catalog) {
    const groups = stationSchoolTypes(station, buildingMeta);
    if (!catalog || !groups || groups.some((g) => !catalog.has(g))) return null;
    const labels2 = /* @__PURE__ */ new Map();
    for (const group of groups) for (const [key2, label] of catalog.get(group)) {
      if (!labels2.has(key2)) labels2.set(key2, /* @__PURE__ */ new Set());
      labels2.get(key2).add(label);
    }
    return labels2;
  }
  function trainingOptionsForType(data, typeId, catalog) {
    const vehicles = data.vehicleByType?.get(String(typeId)) ?? data.vehicleByType?.get(Number(typeId)) ?? [];
    const seen = /* @__PURE__ */ new Set();
    let common = null;
    for (const v of vehicles) {
      const station = data.byBuilding.get(v.buildingId);
      if (!station) return null;
      const category = String(station.typeId) + ":" + Boolean(station.small);
      if (seen.has(category)) continue;
      seen.add(category);
      const options = stationTrainingOptions(station, data.buildingMeta, catalog);
      if (!options) return null;
      if (common === null) common = options;
      else for (const [key2, labels2] of common) {
        if (!options.has(key2)) common.delete(key2);
        else for (const label of options.get(key2)) labels2.add(label);
      }
    }
    if (common === null) return null;
    const items = [...common].map(([key2, labels2]) => ({ key: key2, label: [...labels2].sort((a, b) => a.localeCompare(b, "de")).join(" / ") }));
    const duplicates = /* @__PURE__ */ new Map();
    for (const x of items) duplicates.set(x.label, (duplicates.get(x.label) ?? 0) + 1);
    return items.map((x) => ({ ...x, display: duplicates.get(x.label) > 1 ? `${x.label} (${x.key})` : x.label })).sort((a, b) => a.label.localeCompare(b.label, "de") || a.key.localeCompare(b.key, "de"));
  }
  function courseKeyForStation(station, buildingMeta, catalog, course) {
    const options = stationTrainingOptions(station, buildingMeta, catalog);
    if (!options || typeof course !== "string") return null;
    const normalize = (value) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("de");
    const name2 = normalize(course);
    if (!name2) return null;
    const matches = [...options].filter(([, labels2]) => [...labels2].some((label) => normalize(label) === name2));
    return matches.length === 1 ? matches[0][0] : null;
  }
  function trainingLabel(catalog, key2) {
    const labels2 = /* @__PURE__ */ new Set();
    for (const lessons of catalog?.values() ?? []) if (lessons.has(key2)) labels2.add(lessons.get(key2));
    return labels2.size ? [...labels2].sort((a, b) => a.localeCompare(b, "de")).join(" / ") : null;
  }
  function customTrainingError(station, buildingMeta, catalog, rules) {
    if (!rules.length) return "";
    if (!catalog) return "Lehrgangskatalog nicht geladen – eigene Ausbildungsquote nicht überprüfbar";
    const options = stationTrainingOptions(station, buildingMeta, catalog);
    if (!options) return "Schulzuordnung der Wache unklar – eigene Ausbildungsquote nicht überprüfbar";
    const invalid = rules.filter((r) => !options.has(r.key));
    return invalid.length ? "Eigene Ausbildung an dieser Wache nicht verfügbar: " + invalid.map((r) => trainingLabel(catalog, r.key) ?? r.key).join(", ") : "";
  }
  function mergeAdditionalTrainings(official, extra) {
    const merged = new Map(official.map((r) => [r.key, { ...r }]));
    for (const { key: key2, min } of extra) {
      const base = merged.get(key2) ?? { key: key2, all: false, min: 0 };
      merged.set(key2, { ...base, min: Math.max(base.min, min) });
    }
    return [...merged.values()];
  }

  // src/modules/personnel-verification.js
  var validCount = (n) => Number.isSafeInteger(n) && n >= 0;
  var normalized = (s) => String(s ?? "").trim();
  var idValid = (id) => /^\d+$/.test(String(id));
  var VERIFICATION_TTL = 24 * 60 * 60 * 1e3;
  var KEY = "personnel_assignment_verification_v2";
  function verificationSignature(v, station) {
    return JSON.stringify([
      v.buildingId,
      v.typeId,
      v.name,
      v.assignedPersonnel,
      v.maxPersonnelOverride,
      station?.personal,
      station?.vehicles
    ]);
  }
  function verificationEntry(v, station, cache, now = Date.now()) {
    const e = cache?.[v.id];
    if (!station || !e || !validCount(e.at) || e.at > now || now - e.at >= VERIFICATION_TTL || e.signature !== verificationSignature(v, station)) return null;
    return validCount(e.count) || e.count === null && e.ambiguous === true ? e : null;
  }
  function cacheBuildingBindings(cache, vehicles, station, bindings, selectedIds, now = Date.now()) {
    const selected = new Set(selectedIds.map(String));
    for (const v of vehicles) {
      const id = String(v.id), result = bindings.get(id);
      if (!result) continue;
      if (result.ambiguous && !selected.has(id)) continue;
      if (!validCount(result.count) && !(result.count === null && result.ambiguous === true)) continue;
      const { stopVerification, ...entry } = result;
      if (stopVerification) continue;
      cache[id] = { ...entry, at: now, signature: verificationSignature(v, station) };
    }
  }
  function loadVerificationCache() {
    const raw = GM_getValue(KEY, {}) || {};
    const cache = /* @__PURE__ */ Object.create(null);
    for (const [id, e] of Object.entries(raw)) {
      if (idValid(id) && e && validCount(e.at) && Date.now() - e.at < VERIFICATION_TTL && e.at <= Date.now()) cache[id] = e;
    }
    return cache;
  }
  function saveVerificationCache(cache) {
    GM_setValue(KEY, cache);
  }
  function resolveBuildingBindings(vehicles, persons) {
    const names = /* @__PURE__ */ new Map(), counts = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Set(), personIds = /* @__PURE__ */ new Set();
    for (const v of vehicles) {
      const name2 = normalized(v.caption);
      if (!idValid(v.id) || ids.has(String(v.id)) || !name2) throw Error("Fahrzeugliste unvollständig oder ungültig");
      ids.add(String(v.id));
      names.set(name2, (names.get(name2) ?? 0) + 1);
    }
    for (const p of persons) {
      if (!idValid(p.id) || personIds.has(String(p.id)) || typeof p.bound !== "string") throw Error("Personalliste unvollständig oder ungültig");
      personIds.add(String(p.id));
      const name2 = normalized(p.bound);
      if (!name2) continue;
      if (!names.has(name2)) throw Error("Personalbindung passt zu keinem Fahrzeugnamen");
      counts.set(name2, (counts.get(name2) ?? 0) + 1);
    }
    return new Map(vehicles.map((v) => {
      const name2 = normalized(v.caption), count = counts.get(name2) ?? 0;
      return [String(v.id), names.get(name2) === 1 || count === 0 ? { count } : { count: null, ambiguous: true }];
    }));
  }
  function parsePersonnelTable(doc, expectedCount, detailed = false) {
    const table2 = doc.querySelector("#personal_table");
    if (!table2 || !validCount(expectedCount)) throw Error("Personaltabelle oder Vergleichszahl fehlt");
    const headers = [...table2.querySelectorAll("thead th")].map((th) => normalized(th.textContent));
    if (headers[2] !== "Ausbildung" || headers[3] !== "Gebunden an" || headers[4] !== "Status") throw Error("Unbekannter Aufbau der Personaltabelle");
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error("Weitere Personalseiten vorhanden");
    const persons = [...table2.querySelectorAll("tbody tr")].map((row) => {
      const id = row.querySelector("input.personal-delete-checkbox")?.value;
      if (!idValid(id) || !row.cells[3]) throw Error("Personalzeile nicht eindeutig lesbar");
      const person = { id, bound: normalized(row.cells[3].textContent) };
      if (detailed) {
        let trainings;
        try {
          trainings = JSON.parse(row.getAttribute("data-filterable-by"));
        } catch {
        }
        if (!Array.isArray(trainings) || trainings.some((k) => typeof k !== "string" || !k.trim()) || !row.cells[4]) throw Error("Ausbildung oder Personalstatus nicht eindeutig lesbar");
        person.trainings = [...new Set(trainings)];
        const status = normalized(row.cells[4].textContent);
        person.available = status === "Verfügbar";
        person.course = status.match(/^Im Unterricht\s*:\s*(.+)$/i)?.[1]?.trim() || null;
        person.deployed = /^Im Fahrzeug\s*:\s*\S/i.test(status);
      }
      return person;
    });
    if (new Set(persons.map((p) => p.id)).size !== persons.length) throw Error("Personal-ID doppelt");
    if (persons.length !== expectedCount) throw Object.assign(Error(`Personaltabelle: ${persons.length} statt ${expectedCount} Personen (Daten neu laden)`), { personnelCountMismatch: true });
    return persons;
  }
  function parseVehicleAssignments(doc, persons, caption) {
    const table2 = doc.querySelector("#personal_table");
    if (!table2 || !Array.isArray(persons)) throw Error("Fahrzeug-Personaltabelle fehlt");
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error("Weitere Personalseiten vorhanden");
    const expected = new Map(persons.map((p) => [String(p.id), normalized(p.bound)]));
    const rows = [...table2.querySelectorAll("tbody tr")];
    if (expected.size !== persons.length) throw Error("Personal-ID doppelt");
    if (rows.length !== expected.size) throw Object.assign(Error(`Fahrzeug-Personaltabelle: ${rows.length} statt ${expected.size} Personen`), { personnelCountMismatch: true });
    const seen = /* @__PURE__ */ new Set(), assigned = /* @__PURE__ */ new Set();
    let markers = 0;
    for (const row of rows) {
      const attrs = [...row.querySelectorAll("[personal_id]")];
      if (row.hasAttribute("personal_id")) attrs.push(row);
      const ids = new Set(attrs.map((el) => el.getAttribute("personal_id")));
      const [id] = ids;
      if (ids.size !== 1 || !idValid(id) || !expected.has(id) || seen.has(id)) throw Error("Personal-ID auf Fahrzeugseite fehlt, ist doppelt oder unbekannt");
      seen.add(id);
      const buttons = row.querySelectorAll(".btn-assigned");
      if (buttons.length > 1) throw Error("Mehrere Zuweisungsmarkierungen in einer Personalzeile");
      if (!buttons.length) continue;
      markers++;
      if (expected.get(id) !== normalized(caption)) throw Error("Fahrzeugbindung widerspricht der Personalübersicht");
      assigned.add(id);
    }
    if (table2.querySelectorAll(".btn-assigned").length !== markers) throw Error("Zuweisungsmarkierungen nicht eindeutig Personalzeilen zugeordnet");
    return assigned;
  }
  async function resolveAmbiguousBindings(bindings, vehicles, persons, vehicleIds, readVehicle, shouldStop = () => false, forceIndividual = false) {
    const selected = new Set(vehicleIds.map(String));
    if (forceIndividual) {
      for (const id of selected) if (bindings.has(id)) bindings.set(id, { count: null, ambiguous: true, error: "Einzelprüfung noch nicht abgeschlossen" });
    }
    const groups = /* @__PURE__ */ new Map();
    for (const v of vehicles) {
      if (!forceIndividual && !bindings.get(String(v.id))?.ambiguous) continue;
      const name2 = normalized(v.caption);
      if (!groups.has(name2)) groups.set(name2, []);
      groups.get(name2).push(v);
    }
    for (const [name2, group] of groups) {
      if (shouldStop()) break;
      const targets = group.filter((v) => selected.has(String(v.id)));
      if (!targets.length) continue;
      const confirmed = /* @__PURE__ */ new Map();
      let stop = false;
      for (const v of targets) {
        if (shouldStop()) break;
        const id = String(v.id);
        try {
          confirmed.set(id, await readVehicle(v));
        } catch (e) {
          bindings.set(id, { count: null, ambiguous: true, error: e.message, stopVerification: !!e.stopVerification, ...e.personnelCountMismatch ? { personnelCountMismatch: true } : {} });
          if (e.stopVerification) {
            stop = true;
            break;
          }
        }
      }
      const expected = new Set(persons.filter((p) => normalized(p.bound) === name2).map((p) => String(p.id)));
      const used = /* @__PURE__ */ new Set();
      let conflict = false;
      for (const ids of confirmed.values()) for (const id of ids) {
        if (!expected.has(id) || used.has(id)) conflict = true;
        used.add(id);
      }
      const missing2 = confirmed.size === group.length && used.size !== expected.size;
      if (missing2 && !forceIndividual) conflict = true;
      for (const [id, ids] of confirmed) bindings.set(id, conflict ? { count: null, ambiguous: true, error: "Einzelprüfungen widersprechen den Personalbindungen der Wache" } : { count: ids.size, source: "vehicle", ...missing2 ? { warning: "Fahrzeugseite weicht von Wachen-Personalliste ab; nicht bestätigte Bindungen bleiben reserviert" } : {} });
      if (stop) break;
    }
    return bindings;
  }
  async function get(url, json = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25e3);
    try {
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin", signal: controller.signal });
      if (!response.ok || response.redirected) {
        const error = Error(`Abruf fehlgeschlagen (HTTP ${response.status}${response.redirected ? ", Weiterleitung" : ""})`);
        error.stopVerification = response.redirected || [401, 403, 429].includes(response.status) || response.status >= 500;
        throw error;
      }
      return await (json ? response.json() : response.text());
    } catch (error) {
      if (error.stopVerification === void 0) error.stopVerification = true;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  var verificationPause = () => new Promise((resolve) => setTimeout(resolve, 450));
  function assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta = {}) {
    const effectiveCapacity = (override, type2) => {
      const max = vehicleMeta[type2]?.staff?.max ?? vehicleMeta[type2]?.maxPersonnel;
      return override === null && validCount(max) && max > 0 ? max : override;
    };
    const old = new Map(loadedVehicles.map((v) => [String(v.id), v]));
    const freshIds = new Set(fresh.map((v) => String(v.id)));
    if (old.size !== loadedVehicles.length || freshIds.size !== fresh.length || fresh.length !== old.size || fresh.length !== station.vehicles || fresh.some((v) => {
      const previous = old.get(String(v.id));
      return !idValid(v.id) || !previous || String(v.building_id) !== String(station.id) || normalized(v.caption) !== normalized(previous.name) || String(v.vehicle_type) !== String(previous.typeId) || effectiveCapacity(v.max_personnel_override == null ? null : Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1, v.vehicle_type) !== effectiveCapacity(previous.maxPersonnelOverride, previous.typeId);
    })) throw Error("Fahrzeugbestand hat sich geändert (Daten neu laden)");
  }
  function createPersonnelCountRefresh(refresh, { now = () => Date.now(), cooldown = 5 * 60 * 1e3 } = {}) {
    let last = -Infinity;
    return async (shouldStop = () => false) => {
      if (!refresh || shouldStop() || now() - last < cooldown) return false;
      last = now();
      try {
        await refresh(shouldStop);
      } catch (e) {
        throw Object.assign(Error(`Personalbestand nicht aktualisierbar: ${e.message}`), { stopVerification: true });
      } finally {
        last = now();
      }
      return !shouldStop();
    };
  }
  async function parseWithPersonnelRefresh(doc, station, detailed, refresh, shouldStop = () => false, reread) {
    try {
      return parsePersonnelTable(doc, station.personal, detailed);
    } catch (e) {
      if (!e.personnelCountMismatch || !refresh || !await refresh(shouldStop)) throw e;
      try {
        return parsePersonnelTable(doc, station.personal, detailed);
      } catch (retry) {
        if (!retry.personnelCountMismatch || !reread || shouldStop()) throw retry;
        return parsePersonnelTable(await reread(), station.personal, detailed);
      }
    }
  }
  async function verifyBuilding(station, loadedVehicles, { vehicleIds = [], shouldStop = () => false, detailed = false, vehicleMeta = {}, forceIndividual = false, refreshPersonnelCounts, retryVehicleCount = true } = {}) {
    if (!idValid(station.id)) throw Error("Ungültige Wachen-ID");
    const id = station.id;
    const list = await get(`/api/v2/buildings/${id}/vehicles`, true);
    if (!Array.isArray(list.result) || list.paging?.next_page) throw Error("Fahrzeugliste nicht vollständig auf einer Seite");
    const fresh = list.result;
    assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta);
    await verificationPause();
    const html = await get(`/buildings/${id}/personals`);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const persons = await parseWithPersonnelRefresh(doc, station, detailed, refreshPersonnelCounts, shouldStop, async () => {
      await verificationPause();
      return new DOMParser().parseFromString(await get(`/buildings/${id}/personals`), "text/html");
    });
    const bindings = resolveBuildingBindings(fresh, persons);
    const individual = /* @__PURE__ */ new Map();
    await resolveAmbiguousBindings(bindings, fresh, persons, vehicleIds, async (v) => {
      await verificationPause();
      if (shouldStop()) throw Error("Prüfung abgebrochen");
      const html2 = await get(`/vehicles/${v.id}/zuweisung`);
      const doc2 = new DOMParser().parseFromString(html2, "text/html");
      const ids = parseVehicleAssignments(doc2, persons, v.caption);
      individual.set(String(v.id), ids);
      return ids;
    }, shouldStop, forceIndividual);
    if (retryVehicleCount && ![...bindings.values()].some((e) => e.stopVerification) && [...bindings.values()].some((e) => e.personnelCountMismatch) && refreshPersonnelCounts && await refreshPersonnelCounts(shouldStop)) {
      return verifyBuilding(station, loadedVehicles, { vehicleIds, shouldStop, detailed, vehicleMeta, forceIndividual, refreshPersonnelCounts, retryVehicleCount: false });
    }
    if (!detailed) return bindings;
    const byName = /* @__PURE__ */ new Map();
    for (const p of persons) {
      if (!p.bound) continue;
      if (!byName.has(p.bound)) byName.set(p.bound, []);
      byName.get(p.bound).push(p);
    }
    const byId2 = new Map(persons.map((p) => [String(p.id), p]));
    const crew = /* @__PURE__ */ new Map();
    for (const v of fresh) {
      const key2 = String(v.id), result = bindings.get(key2);
      if (!result || result.ambiguous) continue;
      const members = result.source === "vehicle" ? [...individual.get(key2)].map((pid) => byId2.get(pid)) : byName.get(normalized(v.caption)) ?? [];
      if (members.length === result.count && members.every(Boolean)) crew.set(key2, members);
    }
    return { bindings, crew, persons, vehicles: fresh };
  }
  function assertRecruitmentOnly(previous, fresh) {
    const byId2 = new Map(fresh.map((p) => [String(p.id), p]));
    const oldIds = new Set(previous.map((p) => String(p.id)));
    const sameTraining = (a, b) => JSON.stringify([...a.trainings].sort()) === JSON.stringify([...b.trainings].sort());
    if (fresh.length <= previous.length || byId2.size !== fresh.length || oldIds.size !== previous.length || previous.some((p) => {
      const n = byId2.get(String(p.id));
      return !n || !sameTraining(p, n) || p.available !== n.available || p.course !== n.course || p.deployed !== n.deployed;
    }) || fresh.some((p) => !oldIds.has(String(p.id)) && p.bound))
      throw Error("Personalbestand nicht ausschließlich durch Werbung gewachsen – Wache erneut prüfen");
    return fresh;
  }
  async function readRecruitmentSnapshot(station, previous) {
    await verificationPause();
    const html = await get(`/buildings/${station.id}/personals`);
    return assertRecruitmentOnly(previous, parsePersonnelTable(new DOMParser().parseFromString(html, "text/html"), station.personal, true));
  }

  // src/modules/personnel-assignment.js
  var integer = (value) => Number.isSafeInteger(value) && value >= 0;
  var tesiFullCrew = (typeId) => ["171", "172", "173"].includes(String(typeId));
  function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true || meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
  }
  function emptyTrainingTree(tree) {
    if (tree == null) return true;
    if (typeof tree !== "object" || Array.isArray(tree)) return false;
    return Object.values(tree).every((group) => group && typeof group === "object" && !Array.isArray(group) && Object.keys(group).length === 0);
  }
  function definitelyNoTraining(meta) {
    return !!meta && emptyTrainingTree(meta.staff?.training) && emptyTrainingTree(meta.schooling);
  }
  function localTrainingSkips(data) {
    const noTraining = new Set(Object.entries(data.vehicleMeta).filter(([id, m]) => !tesiFullCrew(id) && definitelyNoTraining(m)).map(([id]) => String(id)));
    const byStation = /* @__PURE__ */ new Map();
    const fleet = data.compactVehicles;
    if (!Array.isArray(fleet)) return () => false;
    const couldMatter = (type2) => {
      const m = data.vehicleMeta[type2];
      return !m || (m.isTrailer || m.isSwapBody || m.isRollOffContainer) && !noTraining.has(String(type2));
    };
    function inspect(v) {
      const m = data.vehicleMeta[v.typeId];
      if (!couldMatter(v.typeId)) return;
      let risk = byStation.get(String(v.buildingId));
      if (!risk) {
        risk = { unknown: false, types: /* @__PURE__ */ new Set() };
        byStation.set(String(v.buildingId), risk);
      }
      if (!m || !Array.isArray(m.tractiveVehicles) || !m.tractiveVehicles.length || m.tractiveVehicles.some((id) => !/^\d+$/.test(String(id)))) risk.unknown = true;
      else for (const id of m.tractiveVehicles) risk.types.add(String(id));
    }
    const groups = data.vehicleByType instanceof Map ? [...data.vehicleByType] : null;
    if (groups && groups.every(([, items]) => Array.isArray(items)) && groups.reduce((n, [, items]) => n + items.length, 0) === fleet.length) {
      for (const [type2, items] of groups) if (couldMatter(type2)) for (const v of items) inspect(v);
    } else for (const v of fleet) inspect(v);
    return (v) => {
      const risk = byStation.get(String(v.buildingId));
      return noTraining.has(String(v.typeId)) && !risk?.unknown && !risk?.types.has(String(v.typeId));
    };
  }
  function assignmentTypes(data, skippable = localTrainingSkips(data)) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
      const meta = data.vehicleMeta[id];
      const bounds = personnelBounds(meta);
      return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds, globalSkip: vehicles.length > 0 && vehicles.every(skippable) }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  }
  function assignmentTarget(value, bounds) {
    if (bounds.min === bounds.max || value === "" || value == null) return bounds.max;
    const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    return integer(n) && n >= bounds.min && n <= bounds.max ? n : null;
  }
  function assignmentRow(v, station, meta, pref = {}) {
    const min = meta?.staff?.min ?? meta?.minPersonnel;
    const max = meta?.staff?.max ?? meta?.maxPersonnel;
    if (meta?.isTrailer === true || meta?.isSwapBody === true || meta?.isRollOffContainer === true || min === 0 && max === 0) return null;
    const row = { v, station, target: null, status: "unknown" };
    const bounds = personnelBounds(meta);
    if (!bounds) return { ...row, reason: !meta ? "Fahrzeugtypdaten fehlen" : `Besatzungsgrenzen unklar (Min: ${min ?? "fehlt"}, Max: ${max ?? "fehlt"})` };
    if (pref.ignored === true) return { ...row, status: "ignored" };
    const desired = assignmentTarget(pref.target, bounds);
    const override = v.maxPersonnelOverride;
    const reasons = [];
    if (desired === null) reasons.push("Soll-Wert ungültig");
    if (!station) reasons.push("Wache fehlt");
    const missingCount = !integer(v.assignedPersonnel);
    if (missingCount) reasons.push("Personalzähler fehlt oder ungültig");
    if (override !== null && (!integer(override) || override < bounds.min || override === 0)) {
      reasons.push(`Fahrzeugmaximum ungültig (${override === -1 ? "API-Wert ungültig" : override ?? "fehlt"}; Min: ${bounds.min})`);
    }
    if (reasons.length) return { ...row, target: missingCount && reasons.length === 1 ? override === null ? desired : Math.min(desired, override) : null, reason: reasons.join(" · ") };
    const target = override === null ? desired : Math.min(desired, override);
    if (hasAdditionalTrainings(pref)) {
      try {
        additionalTrainings(pref.additionalTrainings, target);
      } catch (e) {
        return { ...row, target, reason: e.message };
      }
    }
    return { ...row, target, status: v.assignedPersonnel < target ? "under" : v.assignedPersonnel > target ? "over" : hasAdditionalTrainings(pref) ? "qualification" : "equal" };
  }
  function assignmentFilterTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
      const v = vehicles[0];
      const meta = data.vehicleMeta[id];
      if (!v || !assignmentRow(v, null, meta)) return [];
      return [{ id: String(id), name: meta?.caption ?? v.type ?? String(id) }];
    }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  }
  function assignmentRows(data, prefs, { center = "all", type: type2 = "all", search = "", verificationCache = null, skipUntrained = false, trainingSkips = null } = {}) {
    const q = search.trim().toLocaleLowerCase("de");
    const rows = [];
    const skippable = skipUntrained ? trainingSkips ?? localTrainingSkips(data) : () => false;
    const indexed = type2 === "all" ? null : data.vehicleByType?.get(String(type2)) ?? data.vehicleByType?.get(Number(type2));
    const now = Date.now();
    for (const v of indexed ?? data.compactVehicles) {
      if (type2 !== "all" && String(v.typeId) !== String(type2)) continue;
      const station = data.byBuilding.get(v.buildingId);
      if (center !== "all" && station?.center !== center) continue;
      if (q && ![v.name, v.type, v.id, station?.name, station?.id].some((x) => String(x ?? "").toLocaleLowerCase("de").includes(q))) continue;
      const verified = verificationEntry(v, station, verificationCache, now);
      const effective = verified ? { ...v, assignedPersonnel: verified.count } : v;
      const pref = prefs[v.typeId];
      const row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], skippable(v) && !hasAdditionalTrainings(pref) ? { ignored: true } : pref);
      if (row) {
        row.apiCount = v.assignedPersonnel;
        row.verified = verified;
        if (verified?.warning && row.status !== "ignored") row.reason = verified.warning;
        if (verified?.ambiguous && row.status !== "ignored") row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : "Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig";
        rows.push(row);
      }
    }
    return rows;
  }
  function verificationCandidate(row, { force = false, planning = false } = {}) {
    if (row.status === "ignored" || !row.station) return false;
    if (force) return true;
    if (!planning) return row.verified?.source !== "vehicle" || row.verified?.ambiguous === true;
    return ["under", "over", "unknown", "qualification"].includes(row.status);
  }

  // src/modules/personnel-schooling-api.js
  var KEY2 = "personnel_schooling_catalog_v1";
  var SCHOOLING_TTL = 24 * 60 * 60 * 1e3;
  function createSchoolingLoader({
    fetchSchoolings = () => external("https://api.lss-manager.de/de_DE/schoolings"),
    now = () => Date.now(),
    read = (key2, fallback) => GM_getValue(key2, fallback),
    write = (key2, value) => GM_setValue(key2, value)
  } = {}) {
    let catalog = null, pending = null, loadedAt = 0;
    const isCurrent = () => {
      const time = now();
      return !!catalog && time >= loadedAt && time - loadedAt < SCHOOLING_TTL;
    };
    return {
      isCurrent,
      load() {
        const time = now();
        if (isCurrent()) return Promise.resolve(catalog);
        if (pending) return pending;
        try {
          const saved = read(KEY2, null);
          if (saved && Number.isFinite(saved.at) && saved.at <= time && time - saved.at < SCHOOLING_TTL) {
            catalog = trainingCatalog(saved.raw);
            loadedAt = saved.at;
            return Promise.resolve(catalog);
          }
        } catch {
        }
        pending = Promise.resolve().then(fetchSchoolings).then((raw) => {
          catalog = trainingCatalog(raw);
          loadedAt = now();
          try {
            write(KEY2, { at: loadedAt, raw });
          } catch {
          }
          return catalog;
        }).finally(() => {
          pending = null;
        });
        return pending;
      }
    };
  }

  // src/modules/personnel-planning.js
  function trainingRules(metaList, fullCrewKey = null, labelTraining = (key2) => key2) {
    const rules = /* @__PURE__ */ new Map();
    if (fullCrewKey) rules.set(fullCrewKey, { key: fullCrewKey, all: true, min: 0 });
    for (const meta of metaList) {
      if (!meta) throw Error("Fahrzeug-/Anhängermetadaten fehlen");
      if (definitelyNoTraining(meta)) continue;
      const training = meta.staff?.training;
      if (training == null) {
        if (!emptyTrainingTree(meta.schooling)) throw Error("Technische Ausbildungsschlüssel fehlen");
        continue;
      }
      if (typeof training !== "object" || Array.isArray(training)) throw Error("Unbekannte Ausbildungsregeln");
      let group = null;
      for (const department of Object.values(training)) {
        if (!department || typeof department !== "object" || Array.isArray(department)) throw Error("Unbekannte Ausbildungsgruppe");
        const entries = [];
        for (const [key2, rule] of Object.entries(department)) {
          if (!key2 || !rule || typeof rule !== "object" || Object.keys(rule).some((k) => !["all", "min"].includes(k)) || "all" in rule && typeof rule.all !== "boolean" || "min" in rule && (!Number.isSafeInteger(rule.min) || rule.min < 0) || !("min" in rule) && typeof rule.all !== "boolean") throw Error(`Unbekannte Ausbildungsregel: ${labelTraining(key2)}`);
          entries.push({ key: key2, all: rule.all === true, min: rule.all === true ? rule.min ?? 0 : Math.max(1, rule.min ?? 0) });
        }
        entries.sort((a, b) => a.key.localeCompare(b.key));
        if (group && JSON.stringify(group) !== JSON.stringify(entries)) throw Error("Abteilungsspezifische Ausbildungsregeln unterscheiden sich – manuell prüfen");
        group = entries;
      }
      if (!(group ?? []).length && !emptyTrainingTree(meta.schooling)) throw Error("Technische Ausbildungsschlüssel fehlen");
      for (const rule of group ?? []) {
        const prior = rules.get(rule.key) ?? { key: rule.key, all: false, min: 0 };
        if (prior.min > 0 && rule.min > 0 && !prior.all && !rule.all) throw Error(`Überlappende Anhänger-Mindestquote: ${labelTraining(rule.key)} – manuell prüfen`);
        rules.set(rule.key, { key: rule.key, all: prior.all || rule.all, min: Math.max(prior.min, rule.min) });
      }
    }
    return [...rules.values()].filter((r) => r.all || r.min > 0);
  }
  var qualifies = (p, keys) => keys.every((k) => (p.planningTrainings ?? p.trainings).includes(k));
  var unique = (a) => [...new Set(a)];
  var byId = (a, b) => String(a.id).localeCompare(String(b.id), "de", { numeric: true });
  function matchSlots(slots, candidates, eligible) {
    const owners = /* @__PURE__ */ new Map(), assigned = /* @__PURE__ */ new Map();
    const pools = /* @__PURE__ */ new Map();
    const options = new Map(slots.map((s) => {
      const key2 = JSON.stringify([...s.keys].sort());
      if (!pools.has(key2)) pools.set(key2, candidates.filter((p) => eligible(p, s)));
      return [s, pools.get(key2)];
    }));
    function visit(slot, seen) {
      for (const person of options.get(slot)) {
        if (seen.has(person.id)) continue;
        seen.add(person.id);
        const old = owners.get(person.id);
        if (!old || visit(old, seen)) {
          owners.set(person.id, slot);
          assigned.set(slot, person);
          return true;
        }
      }
      return false;
    }
    for (const slot of slots) visit(slot, /* @__PURE__ */ new Set());
    return assigned;
  }
  function planBuilding(rows, snapshot, metaByType, prefs, { validateAdditionalTraining = () => "", labelTraining = (key2) => key2, resolveCourse = () => null } = {}) {
    const { persons, crew, vehicles, bindings } = snapshot;
    const people = persons.map((p) => ({ ...p, id: String(p.id) }));
    if (new Set(people.map((p) => p.id)).size !== people.length || people.some((p) => !Array.isArray(p.trainings) || typeof p.bound !== "string" || typeof p.available !== "boolean")) throw Error("Personaldaten unvollständig");
    const courseKeys = /* @__PURE__ */ new Map(), station = rows[0]?.station;
    const projected = new Map(people.map((p) => {
      let pendingTraining = null;
      if (prefs.includeTraining === true && p.course && !p.available) {
        if (!courseKeys.has(p.course)) courseKeys.set(p.course, resolveCourse(station, p.course));
        pendingTraining = courseKeys.get(p.course) ?? null;
      }
      const planningTrainings = unique([...p.trainings, ...pendingTraining ? [pendingTraining] : []]);
      return [p.id, { ...p, pendingTraining, planningTrainings }];
    }));
    const byAvailability = (a, b) => Number(!a.available) - Number(!b.available);
    const free = [...projected.values()].filter((p) => !p.bound && (p.available || prefs.includeTraining === true && p.course && p.pendingTraining || prefs.includeDeployed === true && p.deployed === true)).sort((a, b) => byAvailability(a, b) || a.planningTrainings.length - b.planningTrainings.length || byId(a, b));
    const available = new Map(free.map((p) => [p.id, p]));
    const scarcityByKeys = /* @__PURE__ */ new Map();
    const countQualified = (keys) => {
      const key2 = JSON.stringify([...keys].sort());
      if (!scarcityByKeys.has(key2)) scarcityByKeys.set(key2, free.filter((p) => qualifies(p, keys)).length);
      return scarcityByKeys.get(key2);
    };
    const anyOrder = prefs.policy === "any" ? [...free].sort((a, b) => byAvailability(a, b) || byId(a, b)) : free;
    const raw = new Map(vehicles.map((v) => [String(v.id), v]));
    const trailers = /* @__PURE__ */ new Map();
    for (const v of vehicles) if (v.tractive_vehicle_id != null && Number(v.tractive_vehicle_id) > 0) {
      const key2 = String(v.tractive_vehicle_id);
      if (!trailers.has(key2)) trailers.set(key2, []);
      trailers.get(key2).push(v);
    }
    const results = [], tasks = [];
    for (const r of rows) {
      const id = String(r.v.id);
      const current = crew.get(id)?.map((p) => projected.get(String(p.id)));
      const out = {
        id,
        name: r.v.name,
        type: r.v.type,
        station: r.station?.name,
        current: current?.length ?? null,
        target: r.target,
        assignments: [],
        status: "blocked",
        reason: ""
      };
      results.push(out);
      try {
        if (!raw.has(id)) throw Error("Fahrzeug fehlt im aktuellen Bestand");
        const meta = metaByType[r.v.typeId];
        const attached = trailers.get(id) ?? [];
        const typeId = String(r.v.typeId);
        const key2 = "disaster_response_technology";
        const expectedTrailer = { "171": "174", "172": "175" }[typeId];
        const knownPair = !!expectedTrailer && (attached.length === 0 || attached.length === 1 && String(attached[0].vehicle_type) === expectedTrailer);
        const official = trainingRules([meta, ...attached.map((v) => metaByType[v.vehicle_type])], knownPair ? key2 : null, labelTraining);
        if (tesiFullCrew(typeId)) {
          const known = official.find((rule) => rule.key === key2);
          if (known) known.all = true;
          else official.push({ key: key2, all: true, min: 0 });
        }
        const extra = additionalTrainings(prefs.types[r.v.typeId]?.additionalTrainings);
        if (extra.length) {
          const error = validateAdditionalTraining(r, extra);
          if (error) throw Error(error);
        }
        const rules = mergeAdditionalTrainings(official, extra);
        if (prefs.skipUntrained && rules.length === 0) {
          out.status = "ignored";
          out.reason = "Ohne Ausbildungsanforderungen – global übersprungen";
          continue;
        }
        if (!current || bindings.get(id)?.ambiguous) throw Error(bindings.get(id)?.error || "Personalbindung nicht eindeutig");
        const row = assignmentRow({ ...r.v, assignedPersonnel: current.length }, r.station, meta, prefs.types[r.v.typeId]);
        if (!row || row.status === "ignored" || row.status === "unknown") throw Error(row?.reason || "Fahrzeug nicht planbar");
        out.target = row.target;
        const all = rules.filter((x) => x.all).map((x) => x.key);
        const quotas = rules.filter((x) => !x.all && x.min > 0);
        if (rules.some((x) => x.min > row.target) || quotas.reduce((s, x) => s + x.min, 0) > row.target) throw Error("Soll zu niedrig für Ausbildungsanforderungen");
        if (current.length > row.target) {
          if (prefs.removeExcess !== true) throw Error("Überbesetzt – keine automatische Lösung von Bindungen");
          if (row.target < 1) throw Error("Vollständiges Lösen aller Bindungen nicht unterstützt – manuell prüfen");
          const ordered = current.map((p) => ({ ...p, id: String(p.id), planningTrainings: p.trainings })).sort((a, b) => Number(a.available) - Number(b.available) || b.trainings.length - a.trainings.length || byId(a, b));
          const keep = new Set(ordered.filter((p) => !p.available).map((p) => p.id));
          if (ordered.some((p) => keep.has(p.id) && !qualifies(p, all))) throw Error("Nicht verfügbares Personal ohne Pflichtausbildung – manuell prüfen");
          const eligible = ordered.filter((p) => qualifies(p, all));
          const slots2 = quotas.flatMap((x) => Array.from({ length: x.min }, () => ({ keys: unique([...all, x.key]) })));
          const matched = matchSlots(slots2, eligible, (p, s) => qualifies(p, s.keys));
          if (matched.size !== slots2.length) throw Error("Ausbildungsquoten bei Entfernung nicht erfüllbar");
          for (const p of matched.values()) keep.add(p.id);
          if (keep.size > row.target || eligible.length < row.target) throw Error("Sichere Soll-Besetzung nicht möglich");
          for (const p of eligible) if (keep.size < row.target) keep.add(p.id);
          out.removals = ordered.filter((p) => !keep.has(p.id)).map((p) => ({ id: p.id, trainings: [...p.trainings] }));
          out.status = "complete";
          out.reason = "Überschüssige Bindungen lösen; Soll und Ausbildungsregeln bleiben erfüllt";
          continue;
        }
        if (current.some((p) => !qualifies(p, all))) throw Error("Bestehendes Personal erfüllt nicht alle Pflichtausbildungen – manuell prüfen");
        const remaining = row.target - current.length;
        const roleSlots = quotas.flatMap((x) => Array.from({ length: x.min }, (_, i) => ({
          keys: unique([...all, x.key]),
          customOnly: i >= (official.find((r2) => r2.key === x.key)?.min ?? 0)
        })));
        roleSlots.sort((a, b) => Number(a.customOnly) - Number(b.customOnly) || countQualified(a.keys) - countQualified(b.keys));
        const existing = matchSlots(roleSlots, current.map((p) => ({ ...p, id: String(p.id) })), (p, s) => qualifies(p, s.keys));
        const required = roleSlots.filter((s) => !existing.has(s));
        if (required.length > remaining) throw Error("Bestehende Besatzung erfüllt Mindestquoten nicht – manuell prüfen (keine automatische Umbesetzung)");
        const task = { out, remaining, all, rules, required, missing: [], optional: remaining - required.length, future: current.filter((p) => p.pendingTraining && !p.trainings.includes(p.pendingTraining)).length };
        for (const s of required) s.task = task;
        if (all.length) {
          for (let i = 0; i < task.optional; i++) required.push({ keys: all, task });
          task.optional = 0;
        }
        tasks.push(task);
      } catch (e) {
        out.reason = e.message;
      }
    }
    const priority = (t) => t.rules.length > 1 ? 0 : t.rules.length ? 1 : 2;
    const slots = tasks.flatMap((t) => t.required);
    const scarcity = new Map(slots.map((s) => [s, countQualified(s.keys)]));
    slots.sort((a, b) => Number(!!a.customOnly) - Number(!!b.customOnly) || priority(a.task) - priority(b.task) || scarcity.get(a) - scarcity.get(b) || b.keys.length - a.keys.length);
    const selected = matchSlots(slots, free, (p, s) => qualifies(p, s.keys));
    const add = (t, p) => {
      t.out.assignments.push({ id: p.id, trainings: [...p.trainings], ...p.pendingTraining ? { pendingTraining: p.pendingTraining } : {} });
      if (p.pendingTraining && !p.trainings.includes(p.pendingTraining)) t.future++;
      available.delete(p.id);
    };
    for (const s of slots) {
      const p = selected.get(s);
      if (p) add(s.task, p);
      else s.task.missing.push(s.keys.map(labelTraining).join(" + "));
    }
    for (const t of tasks.sort((a, b) => priority(a) - priority(b))) {
      if (!t.missing.length) for (let i = 0; i < t.optional; i++) {
        const p = !t.rules.length && prefs.policy === "any" ? anyOrder.find((p2) => available.has(p2.id)) : !t.rules.length && prefs.policy === "strict" ? free.find((p2) => available.has(p2.id) && p2.planningTrainings.length === 0) : available.values().next().value;
        if (!p) break;
        add(t, p);
      }
      const missingSeats = t.remaining - t.out.assignments.length;
      t.out.status = missingSeats ? "shortage" : "complete";
      const missing2 = /* @__PURE__ */ new Map();
      for (const key2 of t.missing) missing2.set(key2, (missing2.get(key2) ?? 0) + 1);
      t.out.reason = missingSeats ? `${missingSeats} Platz/Plätze offen · ` + (missing2.size ? [...missing2].map(([key2, n]) => `${n}× ${key2} fehlt`).join(" · ") : !t.rules.length && prefs.policy === "strict" ? "Ungeschultes verfügbares Personal fehlt" : "Verfügbares Personal fehlt") : t.out.assignments.length ? "Soll und Ausbildungsregeln nach Plan erfüllt" : "Soll und Ausbildungsregeln erfüllt";
      if (t.future) t.out.reason += ` · ${t.future} im laufenden Lehrgang (zukünftige Qualifikation)`;
    }
    return results;
  }

  // src/modules/personnel-execution.js
  var validId = (id) => /^\d+$/.test(String(id));
  var sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  var key = (p) => JSON.stringify([String(p.id), [...p.trainings].sort(), p.pendingTraining ?? null]);
  var planActionCount = (r) => r.assignments.length + (r.removals?.length ?? 0);
  var executable = (r, allowPartial = false) => (r.status === "complete" || allowPartial === true && r.status === "shortage") && planActionCount(r) > 0;
  function sameApprovedPlan(approved, fresh, allowPartial = false) {
    return !!fresh && executable(approved, allowPartial) && executable(fresh, allowPartial) && approved.status === fresh.status && String(approved.id) === String(fresh.id) && approved.current === fresh.current && approved.target === fresh.target && sameSet(new Set(approved.assignments.map(key)), new Set(fresh.assignments.map(key))) && approved.assignments.length === fresh.assignments.length && sameSet(new Set((approved.removals ?? []).map(key)), new Set((fresh.removals ?? []).map(key))) && (approved.removals?.length ?? 0) === (fresh.removals?.length ?? 0);
  }
  function directBuildingTargets(plans, prefs, reservedPeople) {
    if (prefs.skipBlocked === false && plans.some((p) => p.status === "blocked")) throw Object.assign(Error("Blockiertes Fahrzeug – Aktion gestoppt"), { stopVerification: true });
    const targets = plans.filter((p) => executable(p, prefs.allowPartial));
    const ids = targets.flatMap((p) => [...p.assignments, ...p.removals ?? []].map((person) => String(person.id)));
    if (new Set(ids).size !== ids.length || ids.some((id) => !validId(id) || reservedPeople.has(id)))
      throw Object.assign(Error("Doppelte oder ungültige Personal-ID im wachenweisen Plan – Aktion gestoppt"), { stopVerification: true });
    for (const id of ids) reservedPeople.add(id);
    return new Set(targets.map((p) => String(p.id)));
  }
  function assignmentPath(href, origin, vehicleId, personId) {
    if (!href || !validId(vehicleId) || !validId(personId)) throw Error("Zuweisungslink fehlt oder ID ungültig");
    const u = new URL(href, origin);
    if (u.origin !== origin || u.username || u.password || u.search || u.hash || u.pathname !== `/vehicles/${vehicleId}/zuweisungDo/${personId}`) throw Error("Unerwarteter Zuweisungslink");
    return u.pathname;
  }
  function inspectAssignmentPage(doc, vehicleId, persons, caption, origin) {
    const assigned = parseVehicleAssignments(doc, persons.map((p) => ({ ...p, bound: caption })), caption);
    const table2 = doc.querySelector("#personal_table");
    const counter = doc.querySelector("#count_personal");
    const text = counter?.parentElement?.textContent ?? "";
    const caps = [...text.matchAll(/Max\.\s*Personenzahl\s*:\s*(\d+)/gi)];
    const capacity = caps.length === 1 ? Number(caps[0][1]) : null;
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw Error("Tatsächliche Fahrzeugkapazität nicht lesbar");
    const links = /* @__PURE__ */ new Map(), removalLinks = /* @__PURE__ */ new Map();
    for (const row of table2.querySelectorAll("tbody tr")) {
      const attrs = [...row.querySelectorAll("[personal_id]")];
      if (row.hasAttribute("personal_id")) attrs.push(row);
      const id = attrs[0]?.getAttribute("personal_id");
      const removing = assigned.has(id);
      const buttons = [...row.querySelectorAll(removing ? "a.btn-assigned" : "a.btn-success")];
      if (buttons.length !== 1) continue;
      const button = buttons[0];
      if (button.classList.contains("disabled") || button.getAttribute("aria-disabled") === "true") continue;
      const method = button.getAttribute("data-method");
      if (method && method.toLowerCase() !== "post") continue;
      try {
        (removing ? removalLinks : links).set(id, assignmentPath(button.getAttribute("href"), origin, vehicleId, id));
      } catch {
      }
    }
    return { assigned, capacity, links, removalLinks };
  }
  function executionFailureScope(error, skipBlocked = true) {
    if (!skipBlocked) return "all";
    return ["vehicle", "building"].includes(error?.executionScope) ? error.executionScope : "all";
  }
  var scopedError = (message, executionScope, extra = {}) => Object.assign(Error(message), { executionScope, ...extra });
  async function request(path, options = {}, before = () => {
  }) {
    await verificationPause();
    before();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25e3);
    try {
      const response = await fetch(path, { ...options, credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
      if (!response.ok || response.redirected) throw scopedError(
        `HTTP ${response.status}${response.redirected ? " (Weiterleitung)" : ""}`,
        response.redirected || [401, 403, 429].includes(response.status) || response.status >= 500 ? "all" : "vehicle"
      );
      return await response.text();
    } finally {
      clearTimeout(timer);
    }
  }
  function vehicleExecutionIO(vehicleId, persons, caption, csrf, shouldAbort = () => false, onPersonnelMismatch) {
    if (!validId(vehicleId) || !csrf) throw Error("Fahrzeug-ID oder CSRF-Token fehlt");
    return {
      read: async () => {
        const html = await request(`/vehicles/${vehicleId}/zuweisung`);
        const doc = new DOMParser().parseFromString(html, "text/html");
        if (!doc.querySelector("#personal_table")) throw scopedError("Fahrzeug-Personaltabelle fehlt – Seite/Anmeldung prüfen", "all");
        try {
          return inspectAssignmentPage(doc, vehicleId, persons, caption, location.origin);
        } catch (e) {
          if (e.personnelCountMismatch && onPersonnelMismatch) {
            try {
              const updated = await onPersonnelMismatch(persons);
              if (updated) {
                persons = updated;
                return inspectAssignmentPage(doc, vehicleId, persons, caption, location.origin);
              }
            } catch (retry) {
              throw scopedError(retry.message, retry.stopVerification ? "all" : "building");
            }
          }
          throw scopedError(e.message, "vehicle");
        }
      },
      post: async (path) => {
        if (shouldAbort()) throw Object.assign(Error("Abbruch vor Schreibzugriff"), { noWrite: true });
        await request(path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-CSRF-Token": csrf, "X-Requested-With": "XMLHttpRequest" } }, () => {
          if (shouldAbort()) throw Object.assign(Error("Abbruch vor Schreibzugriff"), { noWrite: true });
        });
      }
    };
  }
  async function executeVehiclePlan(plan, currentCrew, io, { shouldStop = () => false, shouldAbort = () => false, onConfirmed = () => {
  }, onUncertain = () => {
  }, allowPartial = false } = {}) {
    const expected = new Set(currentCrew.map((p) => String(p.id)));
    const additions = plan.assignments.map((p) => String(p.id));
    const removals = (plan.removals ?? []).map((p) => String(p.id));
    const removing = removals.length > 0;
    const changes = removing ? removals : additions;
    const label = removing ? "Entfernung" : "Zuweisung";
    const actionLinks = (live2) => removing ? live2.removalLinks : live2.links;
    if (!executable(plan, allowPartial) || expected.size !== currentCrew.length || expected.size !== plan.current || !Number.isSafeInteger(plan.target) || plan.target < 1 || removing && (additions.length || plan.status !== "complete" || expected.size - removals.length !== plan.target) || !removing && (plan.status === "complete" ? expected.size + additions.length !== plan.target : expected.size + additions.length >= plan.target) || new Set(changes).size !== changes.length || changes.some((id) => !validId(id) || (removing ? !expected.has(id) : expected.has(id)))) throw Error("Ungültiger Zuweisungsplan");
    if (shouldStop() || shouldAbort()) return { confirmed: 0, stopped: true };
    let live = await io.read(), confirmed = 0;
    if (!sameSet(live.assigned, expected) || live.capacity < plan.target) throw scopedError("Besatzung oder Kapazität seit der Planung geändert", "vehicle", { confirmedCount: live.assigned.size });
    const unavailable = changes.filter((id) => !actionLinks(live)?.has(id));
    if (unavailable.length) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing ? "nicht entfernbar" : "nicht zuweisbar"} (Personal-ID: ${unavailable.join(", ")})`, "vehicle", { confirmedCount: expected.size });
    for (const id of changes) {
      if (shouldAbort()) return { confirmed, stopped: true };
      if (!actionLinks(live)?.has(id)) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing ? "nicht mehr entfernbar" : "nicht mehr zuweisbar"} (Personal-ID: ${id})`, "vehicle", { confirmedCount: expected.size });
      if (live.capacity < plan.target || (removing ? expected.size <= plan.target : expected.size >= plan.target)) throw scopedError("Fahrzeugkapazität nicht mehr ausreichend", "vehicle", { confirmedCount: expected.size });
      const next = new Set(expected);
      if (removing) next.delete(id);
      else next.add(id);
      let postError = null;
      try {
        await io.post(actionLinks(live).get(id));
      } catch (e) {
        postError = e;
      }
      if (postError?.noWrite) return { confirmed, stopped: true };
      try {
        live = await io.read();
      } catch (e) {
        onUncertain();
        throw scopedError(`${label} ${id} nicht verifizierbar: ${e.message}${postError ? " · POST: " + postError.message : ""}`, executionFailureScope(e) === "all" || postError && executionFailureScope(postError) === "all" ? "all" : "building");
      }
      if (!sameSet(live.assigned, next)) {
        onUncertain();
        throw scopedError(`${label} ${id} nicht eindeutig bestätigt${postError ? " · POST: " + postError.message : ""}`, postError && executionFailureScope(postError) === "all" ? "all" : "building");
      }
      if (removing) expected.delete(id);
      else expected.add(id);
      confirmed++;
      onConfirmed({ id, count: expected.size, ...removing ? { removed: true } : {} });
      if (postError) throw Object.assign(Error(`Bindung bestätigt, aber POST meldete Fehler: ${postError.message}. Ausführung vorsorglich beendet.`), { confirmedCount: expected.size });
    }
    return { confirmed, stopped: false };
  }

  // src/ui/views/personnel-assignment.js
  var labels = {
    equal: "Soll-Anzahl erfüllt",
    under: "Unter Soll",
    over: "Über Soll",
    ignored: "Ignoriert",
    unknown: "Daten unklar",
    qualification: "Ausbildung prüfen"
  };
  var policies = [["strict", "Nur Personal ohne Ausbildung"], ["prefer", "Ohne Ausbildung bevorzugen"], ["any", "Beliebiges Personal"]];
  function createPersonnelAssignmentViews({ state, pageRows, render, dataRevision = () => 0, fetchSchoolings, refreshPersonnelCounts }) {
    let saved = loadAssignmentPreferences();
    let draft = structuredClone(saved);
    let cache = loadVerificationCache(), cacheVersion = 0, checking = false, cancelCheck = false;
    let checkMessage = "";
    let preview = null, previewPage = 0, advancedOpen = false;
    const canExecute = (r) => executable(r, saved.allowPartial);
    const skipBlocked = () => saved.skipBlocked !== false;
    let executing = false, activeVehicle = "", executionMessage = "", executionProgress = null;
    let settingsOpen = false, editingTraining = null, center = "all", type2 = "all", status = "needs", message = "";
    const busy = () => state.loading || state.writing;
    const readPref = (id) => draft.types[id] ?? {};
    const display = (n) => n == null ? "—" : fmt(n);
    const update = (id, patch) => {
      draft.types[id] = { ...readPref(id), ...patch };
    };
    const schoolingLoader = createSchoolingLoader({ fetchSchoolings });
    let catalog = null, catalogStatus = "idle", catalogPromise = null, catalogMessage = "", activeRoot = null;
    let inventory = null;
    function indexes() {
      const d = state.data, revision = dataRevision();
      if (!inventory || inventory.data !== d || inventory.revision !== revision || inventory.size !== d.compactVehicles.length)
        inventory = { data: d, revision, size: d.compactVehicles.length, options: /* @__PURE__ */ new Map(), catalog: null };
      return inventory;
    }
    function trainingSkips() {
      const index = indexes();
      return index.skippable ??= localTrainingSkips(index.data);
    }
    function settingTypes() {
      const index = indexes();
      if (!index.types) {
        index.types = assignmentTypes(index.data, trainingSkips());
        index.typeById = new Map(index.types.map((t) => [String(t.id), t]));
      }
      return index.types;
    }
    function filterTypesForInventory() {
      const index = indexes();
      return index.filters ??= assignmentFilterTypes(index.data);
    }
    function typeOptions(id) {
      if (!catalog) return null;
      const index = indexes();
      if (index.catalog !== catalog) {
        index.catalog = catalog;
        index.options.clear();
      }
      id = String(id);
      if (!index.options.has(id)) index.options.set(id, trainingOptionsForType(index.data, id, catalog));
      return index.options.get(id);
    }
    function scopedRows() {
      return assignmentRows(state.data, saved.types, {
        center,
        type: type2,
        search: state.search,
        verificationCache: cache,
        skipUntrained: saved.skipUntrained,
        trainingSkips: saved.skipUntrained ? trainingSkips() : null
      });
    }
    let displayed = null;
    function displaySnapshot() {
      const index = indexes(), now = Date.now();
      const scope = JSON.stringify([center, type2, state.search]);
      if (displayed && displayed.index === index && displayed.saved === saved && displayed.scope === scope && displayed.cacheVersion === cacheVersion && now >= displayed.at && now < displayed.expires) return displayed;
      const rows = scopedRows();
      const counts = Object.fromEntries(Object.keys(labels).map((k) => [k, 0]));
      const diagnostics = /* @__PURE__ */ new Map();
      let checked = 0, differences = 0, expires = Infinity;
      for (const r of rows) {
        counts[r.status]++;
        if (r.verified) {
          expires = Math.min(expires, r.verified.at + VERIFICATION_TTL);
          if (r.status !== "ignored" && !r.verified.ambiguous) {
            checked++;
            if (r.apiCount !== r.verified.count) differences++;
          }
        }
        if (r.status === "unknown") {
          const key2 = `${r.v.type} (Typ ${r.v.typeId}): ${r.reason}`;
          diagnostics.set(key2, (diagnostics.get(key2) ?? 0) + 1);
        }
      }
      displayed = {
        index,
        saved,
        scope,
        cacheVersion,
        at: now,
        expires,
        rows,
        counts,
        checked,
        differences,
        diagnosticRows: [...diagnostics].sort((a, b) => b[1] - a[1]),
        sortKey: null,
        sorted: null
      };
      return displayed;
    }
    function requiredCatalog() {
      return Object.values(saved.types).some((p) => !p.ignored && hasAdditionalTrainings(p));
    }
    function ensureCatalog(retry = false) {
      if (catalogPromise) return catalogPromise;
      if (catalogStatus === "ready" && schoolingLoader.isCurrent()) return Promise.resolve(catalog);
      if (catalogStatus === "error" && !retry) return Promise.resolve(null);
      catalogStatus = "loading";
      catalog = null;
      catalogPromise = schoolingLoader.load().then((value) => {
        catalog = value;
        catalogStatus = "ready";
        catalogMessage = "";
        return value;
      }).catch((e) => {
        catalog = null;
        catalogStatus = "error";
        catalogMessage = e.message;
        return null;
      }).finally(() => {
        catalogPromise = null;
        if (settingsOpen) refreshSettings();
      });
      return catalogPromise;
    }
    const planOptions = (d) => ({
      validateAdditionalTraining: (r, extra) => customTrainingError(r.station, d.buildingMeta, catalog, extra),
      labelTraining: (key2) => trainingLabel(catalog, key2) ?? key2,
      resolveCourse: (station, course) => courseKeyForStation(station, d.buildingMeta, catalog, course)
    });
    function personnelRefreshForRun() {
      return createPersonnelCountRefresh(refreshPersonnelCounts && (async (shouldStop) => {
        const changed = await refreshPersonnelCounts(shouldStop);
        cacheVersion++;
        state.writeLog.push(`Personalbestand automatisch aktualisiert: ${fmt(changed)} Wachen mit geändertem Personalbestand`);
      }));
    }
    function trainingEditor(t, p) {
      const open = editingTraining === String(t.id);
      const rules = Array.isArray(p.additionalTrainings) ? p.additionalTrainings : [];
      const malformed = hasAdditionalTrainings(p) && (!Array.isArray(p.additionalTrainings) || rules.some((r) => !r || typeof r.key !== "string"));
      const options = open || rules.length ? typeOptions(t.id) : null;
      const byKey = new Map((options ?? []).map((x) => [x.key, x]));
      const labelFor = (key2) => byKey.get(key2)?.label ?? trainingLabel(catalog, key2) ?? (catalog ? "Unbekannter Lehrgang (" + key2 + ")" : "Gespeicherte Ausbildung");
      const unavailable = (key2) => catalogStatus === "ready" && !byKey.has(key2);
      const disabled = busy() || p.ignored;
      const summary = malformed ? "Ungültige Vorgaben" : rules.length ? rules.map((r) => `${esc(r.min)}× ${esc(labelFor(r.key))}${unavailable(r.key) ? " (nicht verfügbar)" : ""}`).join(", ") : "Keine";
      if (!open) return `<div class="assignment-training-summary">${summary} <button type="button" data-assignment-training-edit="${esc(t.id)}" ${disabled ? "disabled" : ""}>${rules.length ? "Bearbeiten" : "+ Ausbildung"}</button></div>`;
      const chosen = new Set(rules.map((r) => r?.key));
      const available = (options ?? []).filter((x) => !chosen.has(x.key));
      const disabledAttr = disabled ? "disabled" : "";
      const placeholder = catalogStatus === "loading" ? "Lehrgänge werden geladen …" : catalogStatus !== "ready" ? "Lehrgangskatalog nicht verfügbar" : options === null ? "Schulzuordnung unklar" : !available.length ? "Keine weiteren passenden Lehrgänge" : "Ausbildung hinzufügen …";
      return `<div class="assignment-training-editor">
            ${malformed ? `<div class="muted">Ungültige Vorgaben. <button type="button" data-assignment-training-reset="${esc(t.id)}" ${disabledAttr}>Zurücksetzen</button></div>` : rules.map((r, i) => `<div class="assignment-training-line">
                <label title="${esc(r.key)}">${esc(labelFor(r.key))}${unavailable(r.key) ? " (nicht verfügbar)" : ""}</label>
                <input type="number" min="1" max="${t.max}" step="1" aria-label="Mindestanzahl ${esc(labelFor(r.key))}" value="${esc(r.min ?? "")}" data-assignment-training-count="${esc(t.id)}" data-index="${i}" ${disabledAttr}>
                <button type="button" data-assignment-training-remove="${esc(t.id)}" data-index="${i}" aria-label="${esc(labelFor(r.key))} entfernen" ${disabledAttr}>×</button></div>`).join("")}
            <div class="assignment-training-line"><select data-assignment-training-add="${esc(t.id)}" aria-label="Zusätzliche Ausbildung für ${esc(t.name)}" ${disabled || malformed || !available.length ? "disabled" : ""}><option value="">${esc(placeholder)}</option>
                ${available.map((x) => `<option value="${esc(x.key)}">${esc(x.display)}</option>`).join("")}</select>
                <button type="button" data-assignment-training-edit="${esc(t.id)}">Fertig</button></div>
        </div>`;
    }
    function settingsRow(t) {
      const p = readPref(t.id);
      const global = draft.skipUntrained && t.globalSkip && !hasAdditionalTrainings(p);
      return `<td>${esc(t.name)}${global ? '<div class="muted">Global ignoriert</div>' : ""}</td><td><input type="checkbox" role="switch" class="assignment-switch"
            aria-label="${esc(t.name)} ignorieren" data-assignment-ignore="${esc(t.id)}" ${p.ignored || global ? "checked" : ""} ${busy() || global ? "disabled" : ""}></td>
            <td class="num">${fmt(t.min)}</td><td class="num">${fmt(t.max)}</td>
            <td><input type="number" min="${t.min}" max="${t.max}" step="1" placeholder="${t.max}"
            aria-label="Soll für ${esc(t.name)}" data-assignment-target="${esc(t.id)}" value="${esc(t.min === t.max ? t.max : p.target ?? "")}"
            ${global || p.ignored || busy() || t.min === t.max ? "disabled" : ""}></td><td>${trainingEditor(t, p)}</td>`;
    }
    function settingsContent() {
      const options = [
        ["skipUntrained", "Fahrzeuge ohne Ausbildungsanforderungen überspringen", "Eigene Ausbildungsquoten sind ausgenommen. Eigene Sollwerte bleiben erhalten. Mögliche Ausbildungsanhänger derselben Wache werden berücksichtigt; die tatsächliche Kopplung wird bei der Planung geprüft."],
        ["skipFull", "Schnellmodus: laut API/Cache volle Fahrzeuge überspringen", "Fahrzeuge mit eigenen Ausbildungsquoten werden trotzdem geprüft. Kann sonst falsch als voll gemeldete Fahrzeuge übersehen. Deaktivieren für eine vollständige Einzelprüfung bei Planung und Zuweisung."],
        ["skipBlocked", "Bei blockierten Fahrzeugen fortfahren", "Lokale Probleme überspringen; bei Server-/Anmeldefehlern wird weiterhin gestoppt."],
        ["includeTraining", "Personal auf Lehrgängen berücksichtigen", "Auch ungebundene Personen in einem eindeutig erkannten Lehrgang einplanen; laufende Ausbildungen zählen nur als zukünftige Qualifikation."],
        ["includeDeployed", "Personal im Einsatz berücksichtigen", "Auch ungebundenes Personal im Fahrzeug berücksichtigen; verfügbare Personen werden bevorzugt."],
        ["allowPartial", "Teilbesetzungen zulassen", "Passendes Personal auch bei nicht vollständig erreichbarem Soll ergänzen."],
        ["removeExcess", "Überschüssiges Personal entfernen", "Bestehende Bindungen oberhalb des Solls lösen, sofern Ausbildungsquoten erhalten bleiben. Freie Personen beim nächsten Lauf neu einplanen."]
      ];
      return `<p class="muted">Leer = API-Maximum. Individuelle Fahrzeuggrenzen werden berücksichtigt. Einstellungen gelten leitstellenübergreifend und ändern keine Personalbindungen.</p>
            <p class="muted">Zusätzliche Ausbildungen sind Mindestquoten je Typ. Nur Lehrgänge, die an allen Wachen mit diesem Fahrzeugtyp verfügbar sind, werden angeboten. Offizielle Pflichtausbildungen gelten weiter; gleiche Ausbildung = höhere Quote, verschiedene Mindestquoten = getrennte Personen. Falsche bestehende Vollbesatzungen werden nicht automatisch umbesetzt.</p>
            ${catalogStatus === "loading" ? '<div class="muted">Lehrgangskatalog wird geladen …</div>' : catalogStatus === "error" ? `<div class="notice">Lehrgangskatalog nicht verfügbar: ${esc(catalogMessage)} <button type="button" id="lssstat-assignment-schoolings-retry" ${busy() ? "disabled" : ""}>Erneut laden</button></div>` : ""}
            <div style="margin:8px 0 16px">${options.map(([key2, label, description]) => `<div style="margin:8px 0"><label><input type="checkbox" role="switch" class="assignment-switch" data-assignment-option="${key2}" ${draft[key2] ? "checked" : ""} ${busy() ? "disabled" : ""}> ${esc(label)}</label><div class="muted">${esc(description)}</div></div>`).join("")}</div>
            <div class="personnel-defaults-table">${table([
        ["Fahrzeugtyp"],
        ["Ignorieren"],
        ["Mind. Besatzung", true],
        ["Max. Besatzung", true],
        ["Eigenes Soll"],
        ["Zusätzliche Ausbildung"]
      ], settingTypes().map((t) => `<tr data-assignment-setting-row="${esc(t.id)}">${settingsRow(t)}</tr>`).join(""), ["25%", "10%", "12%", "12%", "13%", "28%"])}</div>
            <div class="toolbar" style="margin:12px 0"><label>Personal für Fahrzeuge ohne Ausbildungsanforderungen:
                ${personnelSelect("lssstat-assignment-policy", draft.policy, policies)}</label></div>
            <div class="personnel-defaults-footer"><button class="primary" id="lssstat-assignment-save" ${busy() ? "disabled" : ""}>Einstellungen speichern</button>
            <span class="muted">Dauerhaft in Tampermonkey gespeichert</span></div>
            ${message ? `<div class="notice">${esc(message)}</div>` : ""}`;
    }
    function settings() {
      return `<details id="lssstat-assignment-settings" class="personnel-defaults" ${settingsOpen ? "open" : ""}>
            <summary>⚙ Einstellungen und Soll-Besatzungen</summary>
            <div id="lssstat-assignment-settings-body" class="personnel-defaults-content">${settingsOpen ? settingsContent() : ""}</div></details>`;
    }
    function refreshSettings() {
      const body = activeRoot?.querySelector("#lssstat-assignment-settings-body");
      if (!body || !settingsOpen) return;
      body.innerHTML = settingsContent();
      bindSettings(body);
    }
    function refreshSettingRow(id) {
      const t = indexes().typeById?.get(String(id));
      const row = activeRoot?.querySelector(`[data-assignment-setting-row="${id}"]`);
      if (!row || !t) return;
      row.innerHTML = settingsRow(t);
      bindSettingRows(row);
    }
    function previewView() {
      if (!preview) return "";
      if (preview.data !== state.data || preview.saved !== saved || preview.center !== center || preview.type !== type2 || preview.search !== state.search) {
        preview = null;
        return "";
      }
      if (preview.hidden) return "";
      const all = preview.rows;
      const actions = all.reduce((n, r) => n + planActionCount(r), 0);
      const executableRows = all.filter(canExecute);
      const executableCount = executableRows.reduce((n, r) => n + planActionCount(r), 0);
      const complete = all.filter((r) => r.status === "complete").length;
      const shortage = all.filter((r) => r.status === "shortage").length;
      const blocked = all.filter((r) => r.status === "blocked").length;
      const pages = Math.max(1, Math.ceil(all.length / 50));
      previewPage = Math.max(0, Math.min(previewPage, pages - 1));
      const items = all.slice(previewPage * 50, previewPage * 50 + 50);
      return `<div class="notice"><h4>Zuweisungsvorschau (nur lesend)</h4>
            <div>${fmt(all.length)} Fahrzeuge · ${fmt(actions)} mögliche Personaländerungen (${fmt(executableCount)} ausführbar) · ${fmt(complete)} vollständig · ${fmt(shortage)} Personalmangel · ${fmt(blocked)} blockiert</div>
            <div class="muted">${preview.running ? "Planung läuft …" : preview.partial ? "Teilplan – abgebrochen oder nicht alle Wachen geprüft." : "Stand: " + esc(new Date(preview.at).toLocaleString("de-DE"))}. ${executing ? "Ausführung läuft – die Vorschau zeigt den ursprünglichen Plan." : "Vorschau gilt nur für die gewählten Filter und gespeicherten Sollwerte."}</div>
            ${table([["Fahrzeug"], ["Wache"], ["Ist", true], ["Soll", true], ["Geplant", true], ["Ergebnis"]], items.map((r) => `<tr>
                <td><a href="/vehicles/${encodeURIComponent(r.id)}" target="_blank" rel="noopener">${esc(r.name)}</a></td><td>${esc(r.station ?? "Unbekannt")}</td>
                <td class="num">${display(r.current)}</td><td class="num">${display(r.target)}</td><td class="num">${r.removals?.length ? "-" + fmt(r.removals.length) : "+" + fmt(r.assignments.length)}</td>
                <td>${esc({ complete: "Vollständig", shortage: "Personalmangel", blocked: "Blockiert", ignored: "Ignoriert" }[r.status])}<div class="muted">${esc(r.reason)}</div>
                ${planActionCount(r) ? `<details><summary>${r.removals?.length ? "Zu lösende Bindungen" : "Geplantes Personal"} (${planActionCount(r)})</summary>${(r.removals?.length ? r.removals : r.assignments).map((p) => `<div>${esc(p.id)}: ${esc([...p.trainings.map((key2) => trainingLabel(catalog, key2) ?? key2), ...p.pendingTraining ? ["Im Unterricht: " + (trainingLabel(catalog, p.pendingTraining) ?? p.pendingTraining)] : []].join(", ") || "Ohne Ausbildung")}</div>`).join("")}</details>` : ""}</td></tr>`).join("") || '<tr><td colspan="6">Noch keine Ergebnisse.</td></tr>')}
            <div class="toolbar"><button class="lssstat-bulk-action" id="lssstat-assignment-execute-plan" ${busy() || preview.running || preview.partial || !executableCount || !skipBlocked() && blocked ? "disabled" : ""}>Plan ausführen (${fmt(executableCount)} Änderungen)</button><span class="muted">${saved.allowPartial ? "Teilbesetzungen sind zugelassen." : "Nur vollständig planbare Fahrzeuge."}</span></div>
            <div class="toolbar"><button id="lssstat-assignment-plan-prev" ${previewPage === 0 ? "disabled" : ""}>Zurück</button><span>Seite ${previewPage + 1} / ${pages}</span><button id="lssstat-assignment-plan-next" ${previewPage + 1 >= pages ? "disabled" : ""}>Weiter</button></div></div>`;
    }
    function personnelAssignmentView() {
      const d = state.data;
      if (center !== "all" && !d.centers.some((c) => c.id === center)) center = "all";
      const filterTypes = filterTypesForInventory();
      if (type2 !== "all" && !filterTypes.some((t) => t.id === type2)) type2 = "all";
      const snapshot = displaySnapshot();
      const { rows, counts, checked, differences, diagnosticRows } = snapshot;
      const sorting = tableSorting(state, "personnel-assignment");
      const sortKey = JSON.stringify([status, sorting.selected]);
      if (snapshot.sortKey !== sortKey) {
        const visible = (r) => status === "all" || (status === "needs" ? ["under", "over", "unknown", "qualification"].includes(r.status) : r.status === status);
        snapshot.sorted = sorting.rows(rows.filter(visible));
        snapshot.sortKey = sortKey;
      }
      const { items, pageCtl } = pageRows(snapshot.sorted);
      return `<h3>Personalzuweisung</h3><div class="notice">Leitstellenbereich und Fahrzeugtyp auswählen, dann „Personal zuweisen“. Nach Bestätigung prüft und bearbeitet das Dashboard jede Wache direkt. Für eine vollständige Vorschau „Zuweisungsplan erstellen“ wählen.</div>
            ${settings()}
            <div class="toolbar" style="margin:12px 0">${centerFilter("lssstat-assignment-center", center, d.centers)}
            <label>Fahrzeugtyp: ${personnelSelect("lssstat-assignment-type", type2, [["all", "Alle Fahrzeugtypen"], ...filterTypes.map((t) => [t.id, t.name])])}</label>
            <label>Anzeigen: ${personnelSelect("lssstat-assignment-status", status, [["needs", "Handlungsbedarf"], ["all", "Alle Fahrzeuge"], ...Object.entries(labels)])}</label></div>
            <div class="toolbar" style="margin:12px 0">
                <button class="lssstat-bulk-action" id="lssstat-assignment-direct" ${busy() ? "disabled" : ""}>Personal zuweisen</button>
                <button id="lssstat-assignment-plan" ${busy() ? "disabled" : ""}>Zuweisungsplan erstellen</button>
                ${checking ? `<button id="lssstat-assignment-verify-stop" ${cancelCheck || state.stopWrite ? "disabled" : ""}>${cancelCheck || state.stopWrite ? "Abbruch angefordert" : "Abbrechen"}</button>` : ""}
            </div>
            ${checking && (cancelCheck || state.stopWrite) ? `<div class="notice" role="status">${executing && activeVehicle ? `Abbruch angefordert – aktuelles Fahrzeug wird noch fertiggestellt: ${esc(activeVehicle)}` : "Abbruch angefordert – keine weiteren Fahrzeuge werden gestartet."}</div>` : ""}
            <div class="muted">Aktionen gelten für Leitstellenbereich, Fahrzeugtyp und Suche, unabhängig von Tabellenstatus und Seite. ${saved.skipFull !== false ? "Schnellmodus: laut API/Cache volle Fahrzeuge ohne eigene Ausbildungsquoten können übersprungen werden." : "Alle berücksichtigten Fahrzeuge werden einzeln geprüft."}</div>
            <details id="lssstat-assignment-advanced" ${advancedOpen ? "open" : ""}><summary>Erweiterte Funktionen <span style="font-size:.9em;font-weight:400;margin-left:10px"><span aria-hidden="true" style="color:#d97706">⚠</span> <strong>Hinweis:</strong> API-bedingt sind fehlerhafte Besetzungsanzeigen möglich. Vor jeder Personalzuweisung werden die Daten automatisch überprüft.</span></summary>
                <div class="toolbar"><button id="lssstat-assignment-verify" ${busy() ? "disabled" : ""}>Noch nicht einzeln geprüfte Fahrzeuge prüfen</button>
                <button id="lssstat-assignment-verify-all" ${busy() ? "disabled" : ""}>Alle im Filter einzeln prüfen</button>
                <button id="lssstat-assignment-clear-cache" ${busy() ? "disabled" : ""}>Verifikationscache zurücksetzen</button></div>
                <div class="muted">Verifiziert: ${fmt(checked)} · API-Abweichung/fehlender API-Wert: ${fmt(differences)}. Verifizierte Werte bleiben bis zu 24 Stunden gültig; die Zuweisungsplanung verwendet frische Daten.</div>
                ${diagnosticRows.length ? `<details><summary>API-Diagnose: ${fmt(counts.unknown)} Fahrzeuge mit unklaren Daten</summary>${table([["Fahrzeugtyp / Ursache"], ["Anzahl", true]], diagnosticRows.map(([reason, n]) => `<tr><td>${esc(reason)}</td><td class="num">${fmt(n)}</td></tr>`).join(""))}</details>` : ""}
            </details>
            ${checkMessage ? `<div class="notice">${esc(checkMessage)}</div>` : ""}
            ${executionMessage ? `<div class="notice" role="status">${esc(executionMessage)}${executionProgress ? `<div><progress aria-label="${executionProgress.unit === "buildings" ? "Bearbeitete Wachen" : "Bestätigte Personalzuweisungen"}" value="${executionProgress.done}" max="${executionProgress.total}" style="width:100%"></progress></div>` : ""}</div>` : ""}
            ${previewView()}
            <div class="notice">Fahrzeuge: <b>${fmt(rows.length)}</b> · ${Object.entries(labels).map(([k, label]) => `${label}: <b>${fmt(counts[k])}</b>`).join(" · ")}</div>
            ${table([["Fahrzeug"], ["Fahrzeugtyp"], ["Wache"], ["Ist", true], ["Soll", true], ["Status"]], items.map((r) => `<tr>
                <td><a href="/vehicles/${encodeURIComponent(r.v.id)}" target="_blank" rel="noopener">${esc(r.v.name)}</a></td>
                <td>${esc(r.v.type)}</td><td>${r.station ? hrefB(r.station) : "Unbekannt"}</td>
                <td class="num">${display(r.v.assignedPersonnel)}${r.verified && !r.verified.ambiguous ? `<div class="muted" title="${esc(new Date(r.verified.at).toLocaleString("de-DE"))}">Geprüft${r.verified.source === "vehicle" ? " (Fahrzeug)" : ""}${r.apiCount !== r.verified.count ? ` · API: ${display(r.apiCount)}` : ""}</div>` : r.verified?.ambiguous ? `<div class="muted">API: ${display(r.apiCount)}</div>` : '<div class="muted">API</div>'}</td><td class="num">${display(r.target)}</td>
                <td>${esc(labels[r.status])}${r.reason ? `<div class="muted">${esc(r.reason)}</div>` : ""}</td></tr>`).join("") || '<tr><td colspan="6">Keine passenden Fahrzeuge.</td></tr>', [], "lssstat-assignment-table", sorting)}
            ${pageCtl}`;
    }
    async function runVerification(force, planning = false) {
      if (busy() || checking) return;
      const d = state.data;
      if (planning && !schoolingLoader.isCurrent()) {
        const before = [saved, center, type2, state.search, state.tab];
        await ensureCatalog(true);
        if (busy() || checking || d !== state.data || before.some((v, i) => v !== [saved, center, type2, state.search, state.tab][i])) return;
      }
      const candidates = scopedRows().filter((r) => verificationCandidate(r, { force, planning }));
      const forceIndividual = !planning || force;
      const groups = /* @__PURE__ */ new Map();
      for (const r of candidates) {
        if (!groups.has(r.v.buildingId)) groups.set(r.v.buildingId, []);
        groups.get(r.v.buildingId).push(r);
      }
      if (!groups.size) {
        preview = null;
        previewPage = 0;
        if (planning) executionMessage = "";
        checkMessage = "Keine Fahrzeuge mit neuem Prüfbedarf im gewählten Filter.";
        render();
        return;
      }
      if (!window.confirm(`${fmt(candidates.length)} Fahrzeuge auf ${fmt(groups.size)} Wachen prüfen? Bis zu ${fmt(groups.size * 2 + candidates.length)} Leseanfragen ${forceIndividual ? "inkl. vollständiger Einzelprüfung" : "inkl. ggf. Einzelprüfungen"}. Keine Änderungen im Spiel.`)) return;
      preview = null;
      previewPage = 0;
      if (planning) executionMessage = "";
      if (planning) preview = { data: d, saved, center, type: type2, search: state.search, rows: [], running: true, partial: false, hidden: false, at: Date.now() };
      const selectedSearch = state.search;
      checking = true;
      cancelCheck = false;
      state.writeLog = [];
      state.writing = true;
      state.stopWrite = false;
      const batch = state.batchProgress = { label: planning ? "Personal – Zuweisungsplan" : "Personal – Prüfung", total: groups.size, changed: 0, skipped: 0, errors: 0, phase: "running", startedAt: Date.now(), unit: "Wachen" };
      const refresh = personnelRefreshForRun();
      let done = 0, resolved = 0, ambiguous = 0, failures = 0, lastError = "", lastRender = 0;
      const report = () => {
        batch.changed = done - failures;
        batch.errors = failures;
        batch.detail = fmt(resolved) + " Fahrzeuge verifiziert · " + fmt(ambiguous) + " nicht eindeutig";
        checkMessage = `${done}/${groups.size} Wachen · ${resolved} Fahrzeuge verifiziert · ${ambiguous} nicht eindeutig · ${failures} Wachen fehlgeschlagen${lastError ? " · Letzter Fehler: " + lastError : ""}`;
      };
      try {
        report();
        render();
        for (const [buildingId, rows] of groups) {
          if (cancelCheck || state.stopWrite || state.data !== d || planning && state.search !== selectedSearch) break;
          for (const r of rows) delete cache[r.v.id];
          cacheVersion++;
          try {
            const resultData = await verifyBuilding(rows[0].station, d.vehiclesByBuilding.get(buildingId) ?? [], {
              vehicleIds: rows.map((r) => r.v.id),
              detailed: planning,
              vehicleMeta: d.vehicleMeta,
              forceIndividual,
              refreshPersonnelCounts: refresh,
              shouldStop: () => cancelCheck || state.stopWrite || state.data !== d || planning && state.search !== selectedSearch
            });
            if (state.data !== d) break;
            const bindings = planning ? resultData.bindings : resultData;
            if (!forceIndividual && !cancelCheck && !state.stopWrite && ![...bindings.values()].some((e) => e.stopVerification)) {
              cacheBuildingBindings(cache, d.vehiclesByBuilding.get(buildingId) ?? [], rows[0].station, bindings, rows.map((r) => r.v.id));
            }
            if (planning && preview && !cancelCheck && !state.stopWrite && ![...bindings.values()].some((e) => e.stopVerification)) {
              preview.rows.push(...planBuilding(rows, resultData, d.vehicleMeta, saved, planOptions(d)));
            }
            cacheVersion++;
            for (const r of rows) {
              const original = d.vehicleById.get(r.v.id);
              const result = bindings.get(r.v.id);
              if (!original || !result) continue;
              const { stopVerification, ...entry } = result;
              cache[r.v.id] = { ...entry, at: Date.now(), signature: verificationSignature(original, r.station) };
              if (result.error || result.warning) {
                lastError = `Fahrzeug ${r.v.id}: ${result.error || result.warning}`;
                state.writeLog.push({ text: `Prüfung Fahrzeug #${r.v.id}: ${result.error || result.warning}`, vehicleId: String(r.v.id) });
              }
              if (stopVerification) cancelCheck = true;
              if (result.ambiguous) ambiguous++;
              else resolved++;
            }
          } catch (e) {
            if (planning && preview) for (const r of rows) preview.rows.push({ id: r.v.id, name: r.v.name, station: r.station?.name, current: null, target: r.target, assignments: [], status: "blocked", reason: e.message });
            failures++;
            lastError = `Wache ${buildingId}: ${e.message}`;
            state.writeLog.push("Prüfung: " + lastError);
            if (e.stopVerification) cancelCheck = true;
          }
          done++;
          report();
          if (Date.now() - lastRender > 1e3) {
            lastRender = Date.now();
            render();
          }
          if (cancelCheck || state.stopWrite) break;
          await verificationPause();
        }
      } finally {
        try {
          saveVerificationCache(cache);
        } catch (e) {
          lastError = `Cache nicht gespeichert: ${e.message}`;
        }
        report();
        checkMessage += done < groups.size || cancelCheck || state.stopWrite ? " · Abgebrochen" : " · Fertig";
        if (planning && preview) {
          preview.running = false;
          preview.partial = cancelCheck || state.stopWrite || done < groups.size || !skipBlocked() && failures > 0 || state.data !== d || state.search !== selectedSearch;
          preview.at = Date.now();
        }
        batch.phase = done < groups.size || cancelCheck || state.stopWrite ? "aborted" : failures ? "error" : "done";
        checking = false;
        cancelCheck = false;
        state.writing = false;
        state.stopWrite = false;
        render();
      }
    }
    async function executePreview(direct = false) {
      if (busy() || checking || !direct && (!preview || preview.running || preview.partial)) return;
      const d = state.data;
      if (!schoolingLoader.isCurrent()) {
        const before = [saved, center, type2, state.search, state.tab, preview];
        await ensureCatalog(true);
        if (busy() || checking || d !== state.data || before.some((v, i) => v !== [saved, center, type2, state.search, state.tab, preview][i])) return;
      }
      const approved = direct ? null : preview;
      const scope = direct ? { data: d, saved, center, type: type2, search: state.search } : approved;
      const sameScope = () => scope.data === state.data && scope.saved === saved && scope.center === center && scope.type === type2 && scope.search === state.search;
      if (!sameScope()) {
        preview = null;
        executionMessage = "Filter oder Daten geändert – neuen Plan erstellen.";
        render();
        return;
      }
      if (!direct && !skipBlocked() && approved.rows.some((r) => r.status === "blocked")) {
        executionMessage = "Blockierte Fahrzeuge im Plan – keine Zuweisung. In den Einstellungen kann das Überspringen aktiviert werden.";
        approved.hidden = false;
        render();
        return;
      }
      const targets = direct ? [] : approved.rows.filter(canExecute);
      const total = targets.reduce((n, r) => n + planActionCount(r), 0);
      if (!direct && !total) {
        executionMessage = "Keine ausführbaren Personaländerungen im gewählten Filter.";
        approved.hidden = false;
        render();
        return;
      }
      const people = targets.flatMap((r) => [...r.assignments, ...r.removals ?? []].map((p) => String(p.id)));
      if (new Set(people).size !== people.length) {
        executionMessage = "Doppelte Personal-ID im Plan – keine Ausführung.";
        render();
        return;
      }
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
      if (!csrf) {
        executionMessage = "CSRF-Token fehlt – keine Ausführung.";
        render();
        return;
      }
      const currentRows = new Map(scopedRows().map((r) => [String(r.v.id), r]));
      const groups = /* @__PURE__ */ new Map(), eligibleIds = new Set(targets.map((r) => String(r.id)));
      const candidates = direct ? [...currentRows.values()].filter((r) => r.status !== "ignored" && r.station && (saved.skipFull === false || ["under", "over", "unknown", "qualification"].includes(r.status))) : approved.rows.map((p) => currentRows.get(String(p.id)));
      for (const r of candidates) {
        if (!r?.station || r.status === "ignored") {
          executionMessage = "Plan nicht mehr im aktuellen Filter – neuen Plan erstellen.";
          render();
          return;
        }
        const id = r.v.buildingId;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(r);
      }
      const approvedById = new Map((approved?.rows ?? []).map((p) => [String(p.id), p]));
      const activeGroups = [...groups].filter(([, rows]) => direct || rows.some((r) => eligibleIds.has(String(r.v.id))));
      let shortageCount = direct ? 0 : approved.rows.filter((r) => r.status === "shortage").length;
      let blockedCount = direct ? 0 : approved.rows.filter((r) => r.status === "blocked").length;
      let notExecuted = direct ? 0 : approved.rows.filter((r) => !canExecute(r) && (r.status === "shortage" || r.status === "blocked")).length;
      const partialCount = targets.filter((r) => r.status === "shortage").length;
      if (direct && !activeGroups.length) {
        preview = null;
        checkMessage = "";
        executionProgress = null;
        executionMessage = "Keine Fahrzeuge mit Prüfbedarf im gewählten Filter.";
        render();
        return;
      }
      const confirmation = direct ? `${fmt(candidates.length)} Fahrzeuge in ${fmt(activeGroups.length)} Wachen prüfen und fehlendes Personal direkt zuweisen? Jede Wache wird einzeln geprüft, geplant und bearbeitet. Die Anzahl der tatsächlichen Änderungen steht erst während der Aktion fest. ${saved.allowPartial ? "Teilbesetzungen sind zugelassen." : "Nur vollständig planbare Fahrzeuge werden bearbeitet."} ${skipBlocked() ? "Blockierte Fahrzeuge werden, soweit sicher möglich, übersprungen." : "Bei einer Blockierung wird die Aktion gestoppt; vorherige Änderungen bleiben bestehen."} ${saved.removeExcess ? "Überschüssige Bindungen werden unter Beachtung der Ausbildungsregeln gelöst." : "Bestehende Bindungen werden nicht gelöst."} Änderungen werden sofort im Spiel gespeichert; bei manuellem Abbruch wird das laufende Fahrzeug soweit sicher möglich fertiggestellt.` : `${fmt(total)} Personaländerungen an ${fmt(targets.length)} Fahrzeugen in ${fmt(activeGroups.length)} Wachen ausführen? ${fmt(partialCount)} davon werden teilweise besetzt. ${fmt(notExecuted)} Fahrzeuge mit Mangel/Blockierung bleiben unverändert. Es werden ausschließlich die geplanten Änderungen ausgeführt. ${saved.removeExcess ? "Der Plan kann auch das Lösen überschüssiger Bindungen enthalten." : "Keine Bindungen werden gelöst."} Bei Änderungen oder Fehlern werden betroffene Fahrzeuge bzw. Wachen sicher übersprungen oder die Aktion gestoppt. Änderungen werden sofort im Spiel gespeichert; bei manuellem Abbruch wird das laufende Fahrzeug soweit sicher möglich fertiggestellt.`;
      if (!window.confirm(confirmation)) {
        if (approved) approved.hidden = false;
        render();
        return;
      }
      if (direct) {
        preview = null;
        previewPage = 0;
        checkMessage = "";
      }
      executing = true;
      checking = true;
      cancelCheck = false;
      state.writing = true;
      state.stopWrite = false;
      state.writeLog = [];
      const batch = state.batchProgress = { label: "Personalzuweisung", total: activeGroups.length, changed: 0, skipped: 0, errors: 0, phase: "running", startedAt: Date.now(), unit: "Wachen" };
      let confirmed = 0, removed = 0, finished = 0, partialFinished = 0, skipped = 0, fatal = "", lastRender = 0;
      let processedBuildings = 0, currentBuilding = "", stage = "", lastCacheSave = Date.now();
      const reservedPeople = /* @__PURE__ */ new Set();
      const refresh = personnelRefreshForRun();
      const hardStop = () => !sameScope();
      const stop = () => cancelCheck || state.stopWrite || hardStop();
      const renderProgress = () => {
        const now = Date.now();
        if (now - lastRender >= 750) {
          lastRender = now;
          render();
        }
      };
      const log = (text, vehicleId = null) => {
        state.writeLog.push(vehicleId === null ? text : { text, vehicleId: String(vehicleId) });
      };
      const progress = () => {
        batch.changed = processedBuildings;
        batch.detail = fmt(confirmed) + " Personaländerungen bestätigt · " + fmt(skipped) + " Fahrzeuge übersprungen";
        executionProgress = direct ? { done: processedBuildings, total: activeGroups.length, unit: "buildings" } : { done: confirmed, total };
        const prefix = direct ? `${processedBuildings}/${activeGroups.length} Wachen bearbeitet · ${confirmed} Änderungen bestätigt (${removed} Bindungen gelöst)` : `${confirmed}/${total} Änderungen bestätigt (${removed} Bindungen gelöst)`;
        executionMessage = `${prefix} · ${finished} Fahrzeuge vollständig · ${partialFinished} teilweise · ${skipped} Fahrzeuge bei Ausführung übersprungen · ${notExecuted} nicht ausführbar (${shortageCount} mit Personalmangel, ${blockedCount} blockiert)${direct && currentBuilding ? " · " + stage + ": " + currentBuilding : ""}${fatal ? " · " + fatal : ""}`;
      };
      const cacheCount = (r, count) => {
        const original = d.vehicleById.get(r.v.id);
        if (original) {
          cacheVersion++;
          cache[r.v.id] = { count, source: "vehicle", at: Date.now(), signature: verificationSignature(original, r.station) };
        }
      };
      try {
        progress();
        render();
        lastRender = Date.now();
        for (const [buildingId, rows] of activeGroups) {
          if (stop()) break;
          let targetRows = direct ? rows : rows.filter((r) => eligibleIds.has(String(r.v.id)));
          let snapshot, fresh;
          currentBuilding = rows[0].station?.name ?? String(buildingId);
          stage = "Prüfe Wache";
          if (direct) {
            progress();
            renderProgress();
          }
          try {
            snapshot = await verifyBuilding(rows[0].station, d.vehiclesByBuilding.get(buildingId) ?? [], { vehicleIds: rows.map((r) => r.v.id), detailed: true, vehicleMeta: d.vehicleMeta, forceIndividual: saved.skipFull === false, refreshPersonnelCounts: refresh, shouldStop: stop });
            if (stop()) break;
            if ([...snapshot.bindings.values()].some((e) => e.stopVerification)) throw Object.assign(Error("Server hat Prüfung abgebrochen"), { stopVerification: true });
            const plans = planBuilding(rows, snapshot, d.vehicleMeta, saved, planOptions(d));
            fresh = new Map(plans.map((p) => [String(p.id), p]));
            cacheVersion++;
            if (direct) cacheBuildingBindings(cache, saved.skipFull === false ? rows.map((r) => d.vehicleById.get(r.v.id)).filter(Boolean) : d.vehiclesByBuilding.get(buildingId) ?? [], rows[0].station, snapshot.bindings, rows.map((r) => r.v.id));
            for (const r of rows) {
              const b = snapshot.bindings.get(String(r.v.id));
              if (!direct) {
                const original = d.vehicleById.get(r.v.id);
                if (b && !b.ambiguous && original) cache[r.v.id] = { ...b, at: Date.now(), signature: verificationSignature(original, r.station) };
                else delete cache[r.v.id];
              }
            }
            if (direct) {
              shortageCount += plans.filter((p) => p.status === "shortage").length;
              blockedCount += plans.filter((p) => p.status === "blocked").length;
              const eligible = directBuildingTargets(plans, saved, reservedPeople);
              for (const p of plans.filter((p2) => !canExecute(p2) && ["shortage", "blocked"].includes(p2.status))) {
                notExecuted++;
                log(`${p.name} #${p.id}: ${p.reason} – übersprungen`, p.id);
              }
              targetRows = rows.filter((r) => eligible.has(String(r.v.id)));
            } else if (!skipBlocked() && targetRows.some((r) => !sameApprovedPlan(approvedById.get(String(r.v.id)), fresh.get(String(r.v.id)), saved.allowPartial))) throw Object.assign(Error("Zuweisungsplan seit Vorschau geändert – neuen Plan erstellen"), { stopVerification: true });
          } catch (e) {
            if (stop()) break;
            skipped += targetRows.length;
            log(`Wache ${buildingId}: ${e.message}`);
            if (e.stopVerification || !skipBlocked()) {
              fatal = e.message;
              break;
            }
            processedBuildings++;
            currentBuilding = "";
            progress();
            renderProgress();
            await verificationPause();
            continue;
          }
          stage = saved.removeExcess ? "Passe Personalbesetzung an" : "Weise Personal zu";
          if (direct) {
            progress();
            renderProgress();
          }
          for (const [index, r] of targetRows.entries()) {
            if (stop()) break;
            const id = String(r.v.id), p = direct ? fresh.get(id) : approvedById.get(id);
            if (!direct && !sameApprovedPlan(p, fresh.get(id), saved.allowPartial)) {
              skipped++;
              log(`${r.v.name} #${id}: Plan geändert – übersprungen`, id);
              progress();
              renderProgress();
              continue;
            }
            try {
              activeVehicle = r.v.name;
              const io = vehicleExecutionIO(id, snapshot.persons, r.v.name, csrf, hardStop, async (previous) => {
                if (r.station.personal === previous.length && !await refresh(hardStop)) return null;
                if (hardStop()) return null;
                const persons = await readRecruitmentSnapshot(r.station, previous);
                snapshot.persons = persons;
                return persons;
              });
              const result = await executeVehiclePlan(p, snapshot.crew.get(id), io, {
                shouldStop: stop,
                shouldAbort: hardStop,
                allowPartial: saved.allowPartial === true,
                onConfirmed: ({ id: personId, count, removed: wasRemoved }) => {
                  confirmed++;
                  if (wasRemoved) removed++;
                  cacheCount(r, count);
                  const pending = p.assignments.find((a) => String(a.id) === String(personId))?.pendingTraining;
                  log(`${r.v.name} #${id}: Personal ${personId} ${wasRemoved ? "gelöst" : "zugewiesen"} (${count}/${p.target})${pending ? " · Im Unterricht: " + (trainingLabel(catalog, pending) ?? pending) : ""}`, id);
                  progress();
                  renderProgress();
                },
                onUncertain: () => {
                  cacheVersion++;
                  for (const v of d.vehiclesByBuilding.get(buildingId) ?? []) delete cache[v.id];
                }
              });
              if (result.stopped) break;
              if (p.status === "complete") finished++;
              else partialFinished++;
              progress();
              renderProgress();
            } catch (e) {
              if (Number.isSafeInteger(e.confirmedCount)) cacheCount(r, e.confirmedCount);
              else {
                const original = d.vehicleById.get(r.v.id);
                if (original) {
                  cacheVersion++;
                  cache[id] = { count: null, ambiguous: true, error: e.message, at: Date.now(), signature: verificationSignature(original, r.station) };
                }
              }
              const scope2 = executionFailureScope(e, skipBlocked());
              const detail = `${r.v.name} #${id}: ${e.message}`;
              log(detail, id);
              skipped++;
              if (scope2 === "all") {
                fatal = detail;
                break;
              }
              if (scope2 === "building") {
                skipped += targetRows.length - index - 1;
                log(`Wache ${buildingId}: übrige Fahrzeuge aus Sicherheitsgründen übersprungen`);
                break;
              }
              progress();
              renderProgress();
            } finally {
              activeVehicle = "";
            }
          }
          if (Date.now() - lastCacheSave >= 5e3) {
            lastCacheSave = Date.now();
            try {
              saveVerificationCache(cache);
            } catch (e) {
              log(`Cache nicht gespeichert: ${e.message}`);
            }
          }
          if (fatal || stop()) break;
          processedBuildings++;
          currentBuilding = "";
          progress();
          renderProgress();
          await verificationPause();
        }
      } catch (e) {
        fatal = e.message;
        log(fatal);
      } finally {
        try {
          saveVerificationCache(cache);
        } catch (e) {
          log(`Cache nicht gespeichert: ${e.message}`);
        }
        const stopped = stop();
        activeVehicle = "";
        currentBuilding = "";
        progress();
        executionMessage += fatal ? " · Ausführung gestoppt" : stopped ? " · Abgebrochen" : " · Fertig";
        executionMessage += " · Weitere Aktionen sind direkt möglich. Nur bei geändertem Fahrzeugbestand Daten neu laden.";
        batch.phase = fatal ? "error" : stopped ? "aborted" : "done";
        preview = null;
        previewPage = 0;
        executing = false;
        checking = false;
        cancelCheck = false;
        state.writing = false;
        state.stopWrite = false;
        render();
      }
    }
    async function planAndExecute() {
      await executePreview(true);
    }
    function bindSettingRows(c) {
      c.querySelectorAll("[data-assignment-ignore]").forEach((el) => el.onchange = () => {
        if (busy()) return;
        const id = el.dataset.assignmentIgnore;
        update(id, { ignored: el.checked });
        refreshSettingRow(id);
      });
      c.querySelectorAll("[data-assignment-target]").forEach((el) => el.oninput = () => {
        if (busy()) return;
        update(el.dataset.assignmentTarget, { target: el.validity.badInput ? "invalid" : el.value });
      });
      c.querySelectorAll("[data-assignment-training-edit]").forEach((el) => el.onclick = () => {
        if (busy()) return;
        const id = el.dataset.assignmentTrainingEdit, previous = editingTraining;
        editingTraining = previous === id ? null : id;
        if (previous && previous !== id) refreshSettingRow(previous);
        refreshSettingRow(id);
      });
      c.querySelectorAll("[data-assignment-training-add]").forEach((el) => el.onchange = () => {
        const id = el.dataset.assignmentTrainingAdd, key2 = el.value;
        const rules = readPref(id).additionalTrainings ?? [];
        if (busy() || !key2 || readPref(id).ignored || !typeOptions(id)?.some((x) => x.key === key2) || !Array.isArray(rules) || rules.some((r) => r.key === key2)) return;
        update(id, { additionalTrainings: [...rules, { key: key2, min: 1 }] });
        refreshSettingRow(id);
      });
      c.querySelectorAll("[data-assignment-training-count]").forEach((el) => el.oninput = () => {
        const id = el.dataset.assignmentTrainingCount;
        if (busy() || readPref(id).ignored) return;
        const rules = readPref(id).additionalTrainings ?? [];
        update(id, { additionalTrainings: rules.map((r, i) => i === Number(el.dataset.index) ? { ...r, min: el.validity.badInput ? "invalid" : el.value } : r) });
      });
      c.querySelectorAll("[data-assignment-training-remove]").forEach((el) => el.onclick = () => {
        const id = el.dataset.assignmentTrainingRemove;
        if (busy() || readPref(id).ignored) return;
        update(id, { additionalTrainings: (readPref(id).additionalTrainings ?? []).filter((_, i) => i !== Number(el.dataset.index)) });
        refreshSettingRow(id);
      });
      c.querySelectorAll("[data-assignment-training-reset]").forEach((el) => el.onclick = () => {
        const id = el.dataset.assignmentTrainingReset;
        if (busy() || readPref(id).ignored) return;
        update(id, { additionalTrainings: [] });
        refreshSettingRow(id);
      });
    }
    function bindSettings(c) {
      const $ = (sel) => c.querySelector(sel);
      bindSettingRows(c);
      c.querySelectorAll("[data-assignment-option]").forEach((el) => el.onchange = () => {
        if (busy()) return;
        draft[el.dataset.assignmentOption] = el.checked;
        if (el.dataset.assignmentOption === "skipUntrained") refreshSettings();
      });
      $("#lssstat-assignment-schoolings-retry")?.addEventListener("click", () => {
        if (busy()) return;
        void ensureCatalog(true);
        refreshSettings();
      });
      const policy = $("#lssstat-assignment-policy");
      if (policy) {
        policy.disabled = busy() || draft.skipUntrained;
        policy.onchange = () => {
          if (!busy()) draft.policy = policy.value;
        };
      }
      $("#lssstat-assignment-save")?.addEventListener("click", () => {
        if (busy()) return;
        const next = structuredClone(draft);
        for (const t of settingTypes()) {
          const p = next.types[t.id];
          if (!p) continue;
          let target = assignmentTarget(p.target, t);
          if (target === null && (p.ignored || next.skipUntrained && t.globalSkip && !hasAdditionalTrainings(p))) {
            target = assignmentTarget(saved.types[t.id]?.target, t);
            p.target = target;
          }
          if (target === null) {
            message = `${t.name}: Soll muss zwischen ${t.min} und ${t.max} liegen.`;
            refreshSettings();
            return;
          }
          try {
            const rules = additionalTrainings(p.additionalTrainings, target);
            if (rules.length) {
              if (!p.ignored) {
                const options = typeOptions(t.id);
                const unchanged = JSON.stringify(rules) === JSON.stringify(saved.types[t.id]?.additionalTrainings ?? []);
                if (!options && !unchanged) throw Error("Schulzuordnung oder Lehrgangskatalog nicht verfügbar");
                if (options) {
                  const invalid = rules.filter((r) => !options.some((x) => x.key === r.key));
                  if (invalid.length) throw Error("Nicht verfügbare Ausbildung entfernen: " + invalid.map((r) => trainingLabel(catalog, r.key) ?? r.key).join(", "));
                }
              }
              p.additionalTrainings = rules;
            } else delete p.additionalTrainings;
          } catch (e) {
            message = `${t.name}: ${e.message}.`;
            refreshSettings();
            return;
          }
          p.target = t.min === t.max || p.target == null || p.target === "" ? null : target;
        }
        try {
          saveAssignmentPreferences(next);
          saved = next;
          draft = structuredClone(next);
          preview = null;
          message = "Einstellungen gespeichert.";
        } catch (e) {
          message = `Speichern fehlgeschlagen: ${e.message}`;
        }
        state.page = 0;
        render();
      });
    }
    function bindPersonnelAssignment(c) {
      activeRoot = c;
      const $ = (sel) => c.querySelector(sel);
      $("#lssstat-assignment-execute-plan")?.addEventListener("click", () => void executePreview());
      $("#lssstat-assignment-direct")?.addEventListener("click", () => void planAndExecute());
      $("#lssstat-assignment-plan")?.addEventListener("click", () => void runVerification(saved.skipFull === false, true));
      $("#lssstat-assignment-advanced")?.addEventListener("toggle", (e) => {
        if (e.currentTarget.isConnected) advancedOpen = e.currentTarget.open;
      });
      $("#lssstat-assignment-clear-cache")?.addEventListener("click", () => {
        if (busy() || !window.confirm("Alle gespeicherten Besatzungsprüfungen zurücksetzen? Keine Änderungen im Spiel.")) return;
        try {
          saveVerificationCache({});
          cache = /* @__PURE__ */ Object.create(null);
          cacheVersion++;
          preview = null;
          checkMessage = "Verifikationscache zurückgesetzt.";
        } catch (e) {
          checkMessage = `Cache nicht zurückgesetzt: ${e.message}`;
        }
        render();
      });
      $("#lssstat-assignment-plan-prev")?.addEventListener("click", () => {
        previewPage--;
        render();
      });
      $("#lssstat-assignment-plan-next")?.addEventListener("click", () => {
        previewPage++;
        render();
      });
      $("#lssstat-assignment-verify")?.addEventListener("click", () => void runVerification(false));
      $("#lssstat-assignment-verify-all")?.addEventListener("click", () => void runVerification(true));
      $("#lssstat-assignment-verify-stop")?.addEventListener("click", (e) => {
        cancelCheck = true;
        e.currentTarget.disabled = true;
        render();
      });
      if (checking) for (const id of ["center", "type", "status"]) {
        const el = $("#lssstat-assignment-" + id);
        if (el) el.disabled = true;
      }
      const details = $("#lssstat-assignment-settings");
      const body = $("#lssstat-assignment-settings-body");
      if (details && body) {
        details.addEventListener("toggle", () => {
          if (!details.isConnected || details.open === settingsOpen) return;
          settingsOpen = details.open;
          if (settingsOpen) {
            if (catalogStatus === "idle" || catalogStatus === "ready" && !schoolingLoader.isCurrent()) void ensureCatalog();
            refreshSettings();
          } else {
            editingTraining = null;
            body.innerHTML = "";
          }
        });
        if (settingsOpen) bindSettings(body);
      }
      if ((settingsOpen || requiredCatalog()) && (catalogStatus === "idle" || catalogStatus === "ready" && !schoolingLoader.isCurrent())) {
        void ensureCatalog();
        if (settingsOpen) refreshSettings();
      }
      $("#lssstat-assignment-center")?.addEventListener("change", (e) => {
        center = e.target.value;
        state.page = 0;
        render();
      });
      $("#lssstat-assignment-type")?.addEventListener("change", (e) => {
        type2 = e.target.value;
        state.page = 0;
        render();
      });
      $("#lssstat-assignment-status")?.addEventListener("change", (e) => {
        status = e.target.value;
        state.page = 0;
        render();
      });
    }
    return { personnelAssignmentView, bindPersonnelAssignment };
  }

  // src/modules/trailers.js
  function isManagedTrailer(meta) {
    return meta?.isTrailer === true && typeof meta.caption === "string" && !meta.isSwapBody && !meta.isRollOffContainer && !/^(?:AB(?:\b|[-_])|Abrollbehälter)/i.test(meta.caption.trim());
  }
  function trailerCatalog(d) {
    const groups = /* @__PURE__ */ new Map();
    const byId2 = d.vehicleById;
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
      const key2 = `${org}:${v.typeId}`;
      if (!groups.has(key2)) {
        const compatible = Array.isArray(meta.tractiveVehicles) ? [...new Set(meta.tractiveVehicles.map(String))] : [];
        groups.set(key2, {
          key: key2,
          org,
          type: v.type,
          typeId: v.typeId,
          count: 0,
          compatible,
          options: compatible.filter((id) => presentTypes.has(id) && d.vehicleMeta[id] && d.vehicleMeta[id].isTrailer !== true).map((id) => [id, presentTypes.get(id)]).sort((a, b) => a[1].localeCompare(b[1], "de")),
          vehicles: []
        });
      }
      const group = groups.get(key2);
      group.count++;
      group.vehicles.push(v);
    }
    const sortedGroups = [...groups.values()].sort((a, b) => ORGS.indexOf(a.org) - ORGS.indexOf(b.org) || a.type.localeCompare(b.type, "de"));
    return { groups: sortedGroups, byId: byId2, byStation, occupied, uncertain };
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
      const key2 = `${v.buildingId}:${v.typeId}`;
      if (!candidatePool.has(key2)) candidatePool.set(key2, []);
      candidatePool.get(key2).push(v.id);
    }
    const requests = waiting.filter((r) => !r.keep).map((row) => ({
      row,
      candidates: row.allowed.flatMap((type2) => candidatePool.get(`${row.v.buildingId}:${type2}`) || [])
    }));
    requests.sort((a, b) => a.candidates.length - b.candidates.length || a.row.v.id.localeCompare(b.row.v.id, "de", { numeric: true }));
    function match(request3, seen) {
      for (const id of request3.candidates) {
        if (seen.has(id)) continue;
        seen.add(id);
        const previous = assigned.get(id);
        if (!previous || match(previous, seen)) {
          assigned.set(id, request3);
          return true;
        }
      }
      return false;
    }
    for (const request3 of requests) match(request3, /* @__PURE__ */ new Set());
    for (const [tow, request3] of assigned) request3.row.proposal = { random: false, tow };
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
                ${centerFilter("lssstat-trailer-center", trailerUI.center, state.data.centers)}
                <label>Anhängertyp: ${personnelSelect("lssstat-trailer-type", trailerUI.type, [["all", "Alle Anhänger"], ...analysis.groups.map((g) => [g.key, `${g.org} – ${g.type}`])])}</label>
                <label>Status: ${personnelSelect("lssstat-trailer-status", trailerUI.status, [["all", "Alle"], ...Object.entries(trailerStatus)])}</label>
            </div>
            <div class="notice">${fmt(rows.length)} Treffer · ${fmt(actionable)} korrigierbar (alle gefilterten Seiten)
                <button id="lssstat-trailer-bulk" class="lssstat-bulk-action" ${disabled || !actionable ? "disabled" : ""}>Alle ${fmt(actionable)} korrigieren</button></div>
            ${pending ? `<div class="confirmbox"><h3>Zuweisungen bestätigen</h3><p>${fmt(pending.length)} Anhänger werden geändert. Bei Abweichungen vom geladenen Bestand wird die Aktion angehalten.</p>
                ${table([["Anhänger"], ["Wache"], ["Neues Zugfahrzeug"]], pending.slice(0, 20).map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.stationName)}</td><td>${esc(p.targetName)}</td></tr>`).join(""), ["33%", "34%", "33%"])}
                ${pending.length > 20 ? `<p>… und ${fmt(pending.length - 20)} weitere.</p>` : ""}
                <button id="lssstat-trailer-confirm" class="lssstat-bulk-action" ${trailerBlocked() ? "disabled" : ""}>${fmt(pending.length)} Änderungen bestätigen</button>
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
      for (const key2 of ["center", "type", "status"]) {
        c.querySelector(`#lssstat-trailer-${key2}`)?.addEventListener("change", (e) => {
          trailerUI[key2] = e.target.value;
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
        phase: "preparing",
        startedAt: Date.now(),
        unit: "Aktionen"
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

  // src/modules/expansion.js
  var validAmount = (n) => Number.isSafeInteger(n) && n >= 0;
  var validId2 = (id) => /^[1-9]\d*$/.test(String(id));
  function creditAmount(value) {
    if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
    if (!validAmount(value)) throw Error("Ungültiger Creditbetrag");
    return value;
  }
  function normalizeTarget(value, max) {
    return validAmount(value) && validAmount(max) && value <= max ? value : null;
  }
  function categoryOf(station, meta) {
    const id = effectiveBuildingType(station);
    const m = meta?.[id];
    const max = station.maxLevel;
    if (!validAmount(max) || max <= 0 || max > 100 || m?.maxLevel !== max) return null;
    if (station.small && !["18", "19", "20"].includes(id)) return null;
    const prices = m?.levelPrices?.credits;
    return {
      id,
      name: m.caption || effectiveBuildingName(station),
      max,
      prices: Array.isArray(prices) && prices.length >= max && Array.from({ length: max }, (_, i) => prices[i]).every((n) => validAmount(n) && n > 0) ? prices.slice(0, max) : null
    };
  }
  function expansionCost(category, from, to) {
    if (!category || normalizeTarget(from, category.max) === null || normalizeTarget(to, category.max) === null) return null;
    if (from >= to) return 0;
    if (!category.prices) return null;
    const sum = category.prices.slice(from, to).reduce((a, b) => a + b, 0);
    return validAmount(sum) ? sum : null;
  }
  function expansionRow(station, meta, target) {
    const category = categoryOf(station, meta);
    if (!category) return null;
    const normalized2 = normalizeTarget(target, category.max);
    const cost = expansionCost(category, station.level, normalized2);
    return {
      ...station,
      category,
      categoryName: category.name,
      target: normalized2,
      cost,
      missing: normalized2 === null || !validAmount(station.level) ? null : Math.max(0, normalized2 - station.level),
      status: normalized2 === null ? "Ignoriert" : cost === null ? "Daten unklar" : cost === 0 ? "Soll erfüllt" : "Ausbau möglich"
    };
  }
  function matchesExpansionStatus(row, status) {
    if (status === "all") return true;
    if (status === "ignored") return row.target === null;
    if (normalizeTarget(row.target, row.maxLevel) === null || normalizeTarget(row.level, row.maxLevel) === null) return false;
    return status === "fulfilled" ? row.level >= row.target : status === "abweichend" ? row.level < row.target : false;
  }
  function createExpansionPlan(rows) {
    const items = [], ids = /* @__PURE__ */ new Set();
    let total = 0;
    for (const row of rows) {
      if (!validId2(row.id) || ids.has(String(row.id))) throw Error("Ungültige oder doppelte Wache");
      ids.add(String(row.id));
      if (row.status !== "Ausbau möglich" || !row.category) continue;
      const cost = expansionCost(row.category, row.level, row.target);
      if (!validAmount(cost) || cost <= 0 || cost !== row.cost) throw Error("Ungültiger Ausbaupreis");
      total += cost;
      if (!validAmount(total)) throw Error("Kaufbudget zu groß");
      items.push(Object.freeze({
        id: String(row.id),
        name: row.name,
        center: String(row.center),
        categoryId: row.category.id,
        from: row.level,
        target: row.target,
        cost,
        category: Object.freeze({ ...row.category, prices: Object.freeze([...row.category.prices]) })
      }));
    }
    return Object.freeze({ items: Object.freeze(items), total });
  }
  function canAfford(balance, cost, reserve = 0) {
    return validAmount(balance) && validAmount(cost) && validAmount(reserve) && balance >= reserve && cost <= balance - reserve;
  }
  function liveLevel(raw, item) {
    if (String(raw?.id) !== item.id || raw?.building_type == null || String(raw.leitstelle_building_id ?? "ohne") !== item.center || !validAmount(raw.level)) throw Error("Wachendaten nicht eindeutig oder geändert");
    const typeId = String(raw.building_type);
    if (["0", "2", "6"].includes(typeId) && typeof raw.small_building !== "boolean") throw Error("Wachengröße unklar");
    const effective = effectiveBuildingType({ typeId, small: raw.small_building === true || ["18", "19", "20"].includes(typeId) });
    if (effective !== item.categoryId || raw.level > item.category.max) throw Error("Wachenkategorie geändert");
    return raw.level;
  }
  async function executeCreditPurchase({ cost, reserve, budget, readCredits, purchase, verify, stopped = () => false }) {
    if (!validAmount(cost) || cost <= 0 || !validAmount(reserve) || !validAmount(budget.remaining))
      throw Error("Ungültiger Kaufplan");
    const available = Math.min(creditAmount(await readCredits()), budget.remaining);
    if (stopped()) return { status: "aborted" };
    if (!canAfford(available, cost, reserve)) return { status: "insufficient", available };
    await purchase();
    if (await verify() !== true) throw Error("Kauf nicht eindeutig bestätigt; kein erneuter Kaufversuch");
    budget.remaining = available - cost;
    return { status: "confirmed", remaining: budget.remaining };
  }

  // src/modules/extension-build.js
  var isSmall = (id) => ["18", "19", "20"].includes(id);
  var isCell = (name2) => name2 === "Zelle";
  var keyFor = (id, name2) => JSON.stringify([String(id), name2]);
  var validId3 = (id) => /^[1-9]\d*$/.test(String(id));
  function extensionCatalog(meta, category) {
    const definitions = meta?.[category]?.extensions;
    if (!Array.isArray(definitions)) return [];
    const groups = /* @__PURE__ */ new Map();
    definitions.forEach((definition, index) => {
      if (!definition || typeof definition.caption !== "string" || !definition.caption.trim()) return;
      const name2 = definition.caption.trim();
      if (!groups.has(name2)) groups.set(name2, []);
      groups.get(name2).push({ index, definition });
    });
    return [...groups].map(([name2, slots]) => {
      const cells = String(category) === "19" && isCell(name2);
      const limit = isSmall(String(category)) ? Math.min(slots.length, cells ? 2 : 1) : slots.length;
      const prices = slots.map((s) => s.definition.credits);
      const priceKnown = prices.every((p) => validAmount(p) && p > 0);
      return {
        name: name2,
        category: String(category),
        limit,
        costMin: priceKnown ? Math.min(...prices) : null,
        costMax: priceKnown ? Math.max(...prices) : null,
        requiresLiveCheck: slots.some((s) => s.definition.requiredExtensions != null && (!Array.isArray(s.definition.requiredExtensions) || s.definition.requiredExtensions.length > 0)),
        catalogIndices: slots.map((s) => s.index)
      };
    }).sort((a, b) => a.name.localeCompare(b.name, "de"));
  }
  function extensionInventory(extensions) {
    if (!Array.isArray(extensions)) return null;
    const groups = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Set();
    for (const e of extensions) {
      const id = String(e?.type_id ?? e?.typeKey ?? "");
      const name2 = typeof e?.caption === "string" ? e.caption.trim() : "";
      if (!/^\d+$/.test(id) || ids.has(id) || !name2 || typeof e.available !== "boolean") return null;
      ids.add(id);
      const group = groups.get(name2) ?? { built: 0, pending: 0 };
      if (e.available) group.built++;
      else group.pending++;
      groups.set(name2, group);
    }
    return groups;
  }
  function extensionStatus(entry, inventory) {
    if (!inventory) return null;
    const { built, pending } = inventory.get(entry.name) ?? { built: 0, pending: 0 };
    return { built, pending, missing: Math.max(0, entry.limit - built - pending) };
  }
  function matchesExtensionStatus(entry, inventory, status) {
    if (status === "all") return true;
    const s = extensionStatus(entry, inventory);
    if (!s) return false;
    return status === "missing" ? s.missing > 0 : status === "pending" ? s.pending > 0 : status === "built" ? s.built > 0 : false;
  }
  function mergeExtensionCart(cart, stations, selections, meta, extensionsByBuilding) {
    const result = new Map(cart.map((x) => [keyFor(x.buildingId, x.name), x]));
    const rejected = [], cartByBuilding = /* @__PURE__ */ new Map(), catalogs = /* @__PURE__ */ new Map();
    for (const line of result.values()) {
      if (!cartByBuilding.has(line.buildingId)) cartByBuilding.set(line.buildingId, []);
      cartByBuilding.get(line.buildingId).push(line);
    }
    for (const station of stations) {
      const buildingId = String(station.id), category = effectiveBuildingType(station);
      const inventory = extensionInventory(extensionsByBuilding.get(buildingId));
      if (!catalogs.has(category)) catalogs.set(category, new Map(extensionCatalog(meta, category).map((e) => [e.name, e])));
      const catalog = catalogs.get(category);
      const current = cartByBuilding.get(buildingId) ?? [];
      const proposed = new Map(current.map((x) => [x.name, x]));
      const reject = (reason) => rejected.push({ buildingId, reason });
      if (!validId3(buildingId) || !inventory || station.small && !isSmall(category)) {
        reject("Wachenbestand nicht eindeutig");
        continue;
      }
      let invalid = false;
      for (const selection of selections) {
        const entry = catalog.get(selection.name);
        if (!entry || !validAmount(selection.target) || selection.target < 1 || selection.target > entry.limit || entry.costMax === null) {
          reject("Ungültiges Erweiterungsziel: " + selection.name);
          invalid = true;
          break;
        }
        const target = Math.max(proposed.get(entry.name)?.target ?? 0, selection.target);
        const { built, pending } = extensionStatus(entry, inventory);
        const missing2 = Math.max(0, target - built - pending);
        if (missing2 === 0) continue;
        const cost = missing2 * entry.costMax;
        if (!validAmount(cost)) {
          reject("Kosten unklar");
          invalid = true;
          break;
        }
        proposed.set(entry.name, {
          buildingId,
          category,
          center: String(station.center),
          buildingName: station.name,
          name: entry.name,
          target,
          missing: missing2,
          cost,
          requiresLiveCheck: entry.requiresLiveCheck || entry.costMin !== entry.costMax
        });
      }
      if (invalid) continue;
      if (isSmall(category)) {
        let normal = 0, cells = 0;
        const add = (name2, n) => {
          if (category === "19" && isCell(name2)) cells += n;
          else normal += n;
        };
        for (const [name2, n] of inventory) add(name2, n.built + n.pending);
        for (const line of proposed.values()) {
          const n = inventory.get(line.name) ?? { built: 0, pending: 0 };
          add(line.name, Math.max(0, line.target - n.built - n.pending));
        }
        if (normal > 1 || cells > (category === "19" ? 2 : 0)) {
          reject("Kleinwachenlimit erreicht oder widersprüchliche Auswahl");
          continue;
        }
      }
      for (const line of proposed.values()) result.set(keyFor(line.buildingId, line.name), line);
      cartByBuilding.set(buildingId, [...proposed.values()]);
    }
    const items = [...result.values()];
    const total = items.reduce((sum, line) => sum + line.cost, 0);
    if (!validAmount(total)) throw Error("Ungültiges Gesamtbudget");
    return { items, rejected, total, count: items.reduce((sum, line) => sum + line.missing, 0) };
  }

  // src/modules/purchase.js
  var vehicleAllowed = (meta, type2, category) => Array.isArray(meta?.[type2]?.possibleBuildings) && meta[type2].possibleBuildings.some((id) => String(id) === String(category)) && validAmount(meta[type2].credits) && meta[type2].credits > 0;
  function vehicleCatalog(meta, category) {
    return Object.entries(meta ?? {}).filter(([id]) => /^\d+$/.test(id) && vehicleAllowed(meta, id, category)).map(([id, v]) => ({ id, name: v.caption, cost: v.credits })).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  }
  function validateCart(cart, meta) {
    if (!cart || typeof cart.id !== "string" || !cart.name?.trim() || !/^\d+$/.test(cart.category) || !cart.items || typeof cart.items !== "object") return false;
    const items = Object.entries(cart.items);
    return items.length > 0 && items.every(([id, n]) => /^\d+$/.test(id) && Number.isSafeInteger(n) && n > 0 && n <= 100 && vehicleAllowed(meta, id, cart.category));
  }
  function missingVehicles(cart, vehicles, meta) {
    if (!validateCart(cart, meta)) throw Error("Warenkorb ungültig oder inkompatibel");
    const counts = /* @__PURE__ */ new Map();
    for (const v of vehicles) {
      const id = String(v.typeId ?? v.vehicle_type);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    return Object.entries(cart.items).map(([id, target]) => ({ id, target, have: counts.get(id) || 0, missing: Math.max(0, target - (counts.get(id) || 0)), cost: meta[id].credits, name: meta[id].caption }));
  }
  function regularCapacity(station, buildingMeta, vehicles) {
    const type2 = effectiveBuildingType(station), m = buildingMeta?.[type2];
    if (!["0", "2", "6", "18", "19", "20"].includes(type2) || station.extBought !== 0 || !validAmount(m?.startParkingLots) || !validAmount(station.level) || (m.startParkingLotReservations?.length ?? 0) > 0 || !Array.isArray(vehicles)) return null;
    const total = m.startParkingLots + station.level;
    return validAmount(total) && vehicles.length <= total ? total - vehicles.length : null;
  }
  function purchaseRow(station, cart, data, allowExpand) {
    const category = effectiveBuildingType(station), vehicles = data.vehiclesByBuilding.get(station.id) || [];
    const empty = { ...station, categoryName: data.buildingMeta?.[category]?.caption ?? station.type, centerName: data.centerById.get(station.center)?.name ?? station.center, cart, missingCount: 0, free: null, total: null, items: [], status: "Ignoriert" };
    if (!cart) return empty;
    if (cart.category !== category || !validateCart(cart, data.vehicleMeta)) return { ...empty, status: "Warenkorb ungültig" };
    const items = missingVehicles(cart, vehicles, data.vehicleMeta).filter((x) => x.missing > 0);
    const missingCount = items.reduce((n, x) => n + x.missing, 0), free = regularCapacity(station, data.buildingMeta, vehicles);
    const vehicleCost = items.reduce((n, x) => n + x.missing * x.cost, 0);
    let status = missingCount ? "Live-Prüfung nötig" : "Soll erfüllt", target = null, extra = 0;
    if (missingCount && free !== null) {
      status = free >= missingCount ? "Kauf möglich" : "Ausbau nötig";
      if (free < missingCount && allowExpand) {
        const cat = categoryOf(station, data.buildingMeta), level = station.level + missingCount - free;
        const special = items.some((x) => data.vehicleMeta[x.id].isTrailer === true || (data.buildingMeta?.[category]?.extensions ?? []).some((e) => e?.unlocksVehicleTypes?.some((t) => String(t) === x.id)));
        const price = expansionCost(cat, station.level, level);
        if (!special && price !== null && price > 0) {
          target = level;
          extra = price;
          status = "Ausbau + Kauf";
        }
      }
      if (free < missingCount && target === null) status = "Platzmangel – übersprungen";
    }
    const total = vehicleCost + extra;
    if (!validAmount(total)) return { ...empty, status: "Kosten unklar" };
    return { ...empty, items, missingCount, free, total, status, target, extra, vehicleCost, categoryId: category };
  }
  function purchaseReady(row) {
    return ["Kauf möglich", "Live-Prüfung nötig", "Ausbau + Kauf"].includes(row.status);
  }
  function assertPurchaseStation(raw, station) {
    if (String(raw?.id) !== station.id || String(raw.leitstelle_building_id ?? "ohne") !== String(station.center) || raw.building_type == null) throw Error("Wache oder Leitstellenbereich geändert");
    const typeId = String(raw.building_type);
    if (["0", "2", "6"].includes(typeId) && typeof raw.small_building !== "boolean") throw Error("Wachengröße unklar");
    if (effectiveBuildingType({ typeId, small: raw.small_building === true || ["18", "19", "20"].includes(typeId) }) !== station.categoryId) throw Error("Wachenkategorie geändert");
  }
  function confirmedVehicle(before, after, stationId, type2) {
    const old = new Map(before.map((v) => [String(v.id), String(v.vehicle_type)]));
    if (before.length !== old.size || after.length !== before.length + 1 || new Set(after.map((v) => String(v.id))).size !== after.length) return null;
    if (after.some((v) => String(v.building_id) !== stationId || old.has(String(v.id)) && old.get(String(v.id)) !== String(v.vehicle_type))) return null;
    const afterIds = new Set(after.map((v) => String(v.id)));
    if ([...old.keys()].some((id) => !afterIds.has(id))) return null;
    const fresh = after.filter((v) => !old.has(String(v.id)));
    return fresh.length === 1 && String(fresh[0].vehicle_type) === type2 ? fresh[0] : null;
  }

  // src/core/purchase-api.js
  async function request2(path, accept, method = "GET") {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(3e4),
      headers: { Accept: accept }
    });
    if (!response.ok || new URL(response.url, location.origin).origin !== location.origin || /\/(?:users\/)?sign_in(?:\/|$)/.test(new URL(response.url, location.origin).pathname))
      throw Error("Kaufanfrage fehlgeschlagen: HTTP " + response.status);
    return response;
  }
  function parsePurchaseCredits(data) {
    if (!data || !Object.hasOwn(data, "credits_user_current"))
      throw Error("Creditbestand fehlt in /api/userinfo (credits_user_current)");
    return creditAmount(data.credits_user_current);
  }
  async function readPurchaseCredits() {
    const data = await (await request2("/api/userinfo", "application/json")).json();
    return parsePurchaseCredits(data);
  }
  var readPurchaseBuilding = personnelServerBuilding;
  function levelPurchasePath(id, target) {
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(target) || target < 1 || target > 100)
      throw Error("Ungültige Ausbaustufe");
    return "/buildings/" + id + "/expand_do/credits?level=" + (target - 1);
  }
  function parseLevelQuote(doc, id, target, origin) {
    const path = levelPurchasePath(id, target);
    const links = [...doc.querySelectorAll("a[href]")].filter((a) => {
      try {
        const u = new URL(a.getAttribute("href"), origin);
        return u.origin === origin && u.pathname + u.search === path && !u.hash && !a.matches('.disabled,[disabled],[aria-disabled="true"]') && (!a.getAttribute("data-method") || a.getAttribute("data-method").toLowerCase() === "get");
      } catch {
        return false;
      }
    });
    if (links.length !== 1) throw Error("Credit-Ausbauangebot nicht eindeutig gefunden");
    return { path, cost: parseCreditLinkText(links[0].textContent) };
  }
  function parseCreditLinkText(text) {
    const label = text.trim().replace(/\s+/g, " ");
    const amount = "(\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?: \\d{3})+|\\d+)";
    const match = label.match(new RegExp("^(?:Credits?\\s*:?\\s*)?" + amount + "(?:\\s+Credits?)?$", "i")) || label.match(new RegExp("^(?:Ausbauen|Ausbau|Kaufen|Erweitern)(?:\\s+für)?\\s*[:–-]?\\s*(?:\\(\\s*" + amount + "\\s+Credits?\\s*\\)|" + amount + "\\s+Credits?)$", "i"));
    if (!match) throw Error("Creditpreis im Ausbauangebot nicht eindeutig. Linktext: " + JSON.stringify(label.slice(0, 200)));
    return creditAmount((match[1] ?? match[2]).replace(/[. ]/g, ""));
  }
  async function readLevelQuote(id, target) {
    levelPurchasePath(id, target);
    const response = await request2("/buildings/" + id + "/expand", "text/html");
    if (new URL(response.url, location.origin).pathname !== "/buildings/" + id + "/expand")
      throw Error("Ausbauseite nicht eindeutig");
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    return parseLevelQuote(doc, id, target, location.origin);
  }
  async function requestLevelPurchase(quote, id, target) {
    if (quote?.path !== levelPurchasePath(id, target) || !Number.isSafeInteger(quote.cost) || quote.cost <= 0)
      throw Error("Nicht zugelassenes Credit-Kaufangebot");
    await request2(quote.path, "text/html");
  }
  function vehiclePurchasePath(id, type2) {
    if (!/^[1-9]\d*$/.test(String(id)) || !/^\d+$/.test(String(type2))) throw Error("Ungültige Fahrzeug- oder Wachen-ID");
    return "/buildings/" + id + "/vehicle/" + id + "/" + type2 + "/credits?building=" + id;
  }
  function validVehiclePurchasePath(path, id, type2) {
    const expected = vehiclePurchasePath(id, type2);
    if (path === expected) return true;
    const prefix = expected + "&return_tab=";
    if (typeof path !== "string" || !path.startsWith(prefix)) return false;
    const tab = path.slice(prefix.length);
    return tab.length > 0 && !/[^A-Za-z0-9_-]/.test(tab);
  }
  function vehicleOfferDiagnostic(doc, id, type2, origin) {
    const expected = vehiclePurchasePath(id, type2);
    const candidates = [...doc.querySelectorAll("a[href]")].filter((a) => {
      try {
        const u = new URL(a.getAttribute("href"), origin);
        return u.origin === origin && u.pathname === expected.split("?")[0];
      } catch {
        return false;
      }
    });
    if (!candidates.length) return "Kein Credit-Link für Fahrzeugtyp " + type2 + " im Markt";
    return candidates.slice(0, 3).map((a) => {
      const u = new URL(a.getAttribute("href"), origin);
      const disabled = a.matches('.disabled,[disabled],[aria-disabled="true"]');
      const ancestor = Boolean(a.closest?.('.disabled,[aria-disabled="true"]'));
      const title = a.getAttribute("title") || a.getAttribute("data-original-title") || "";
      return "Link " + u.pathname + u.search + " · Button " + (disabled ? "gesperrt" : "aktiv") + (ancestor ? " · übergeordnetes Element gesperrt" : "") + " · " + (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120) + (title ? " · " + title.slice(0, 160) : "");
    }).join(" | ");
  }
  function parseVehicleQuote(doc, id, type2, origin) {
    vehiclePurchasePath(id, type2);
    const links = [...doc.querySelectorAll("a[href]")].filter((a) => {
      try {
        const u2 = new URL(a.getAttribute("href"), origin);
        return u2.origin === origin && !u2.username && !u2.password && validVehiclePurchasePath(u2.pathname + u2.search, id, type2) && !u2.hash && !a.matches('.disabled,[disabled],[aria-disabled="true"]') && !a.closest?.('.disabled,[aria-disabled="true"]') && (!a.getAttribute("data-method") || a.getAttribute("data-method").toLowerCase() === "get");
      } catch {
        return false;
      }
    });
    if (!links.length) return null;
    if (links.length !== 1) throw Error("Fahrzeugangebot nicht eindeutig");
    const u = new URL(links[0].getAttribute("href"), origin);
    return { path: u.pathname + u.search, cost: parseCreditLinkText(links[0].textContent) };
  }
  async function readVehicleMarket(id) {
    if (!/^[1-9]\d*$/.test(String(id))) throw Error("Ungültige Wache");
    const path = "/buildings/" + id + "/vehicles/new";
    const response = await request2(path, "text/html");
    if (new URL(response.url, location.origin).pathname !== path) throw Error("Fahrzeugmarkt nicht eindeutig erreichbar");
    return new DOMParser().parseFromString(await response.text(), "text/html");
  }
  async function requestVehiclePurchase(quote, id, type2) {
    if (!validVehiclePurchasePath(quote?.path, id, type2) || !Number.isSafeInteger(quote.cost) || quote.cost <= 0) throw Error("Nicht zugelassenes Fahrzeugangebot");
    await request2(quote.path, "text/html");
  }
  function smallUpgradePath(id) {
    if (!/^[1-9]\d*$/.test(String(id))) throw Error("Ungültige Wachen-ID");
    return "/buildings/" + id + "/small_expand";
  }
  function parseSmallUpgrade(doc, id, origin, now = Date.now()) {
    const path = smallUpgradePath(id);
    const alerts = [...doc.querySelectorAll(".alert")].filter((a) => {
      const text2 = (a.textContent ?? "").replace(/\s+/g, " ");
      return /Es handelt sich um eine kleine /i.test(text2) && /Umbau dauert 24 Stunden/i.test(text2);
    });
    if (alerts.length !== 1) return { status: "unknown", reason: "Kleinwachen-Umbauhinweis nicht eindeutig" };
    const alert2 = alerts[0], text = (alert2.textContent ?? "").replace(/\s+/g, " ");
    const remaining = text.match(/Restzeit:\s*(\d{1,3}:[0-5]\d:[0-5]\d)\b/i);
    const links = [...alert2.querySelectorAll("a[href]")].filter((a) => {
      try {
        const u = new URL(a.getAttribute("href"), origin);
        return u.origin === origin && !u.username && !u.password && u.pathname === path && !u.search && !u.hash && a.getAttribute("data-method")?.toLowerCase() === "post" && !a.matches('.disabled,[disabled],[aria-disabled="true"]') && !a.closest?.('.disabled,[aria-disabled="true"]') && /^Gebäude umbauen\s*\(\s*(?:\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+|\d+)\s+Credits\s*\)$/i.test(a.textContent.trim().replace(/\s+/g, " "));
      } catch {
        return false;
      }
    });
    const timers = [...text.matchAll(/registerExtensionTimer\s*\(\s*["']extension_countdown_-200["']\s*,\s*["']extension_countdown_-200["']\s*,\s*(\d{13})\s*\)/g)];
    const timer = timers.length === 1 ? Number(timers[0][1]) : null;
    const validTimer = Number.isSafeInteger(timer) && timer > 0 && Number.isFinite(now);
    const pendingHint = /Restzeit:/i.test(text) && /Jetzt fertigstellen/i.test(text) && /Abbrechen/i.test(text);
    if (pendingHint && !links.length && !/Gebäude umbauen\s*\(\s*[\d.\s]+\s+Credits\s*\)/i.test(text) && timers.length <= 1 && (remaining || validTimer)) {
      if (remaining) return { status: "pending", remaining: remaining[1] };
      const seconds = Math.max(0, Math.ceil((timer - now) / 1e3));
      const duration = [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
      return { status: "pending", remaining: duration };
    }
    if (/Restzeit:|Jetzt fertigstellen|extension_countdown_-200/i.test(text))
      return { status: "unknown", reason: "Umbauzustand widersprüchlich (Restzeit: " + (remaining ? "vorhanden" : "leer") + ", Umbau-Timer: " + (validTimer ? "eindeutig" : timers.length ? "mehrdeutig" : "fehlt") + ", Creditangebot: " + links.length + ")" };
    if (links.length !== 1) return { status: "unknown", reason: "Credit-Umbauangebot nicht eindeutig" };
    const cost = creditAmount(links[0].textContent.match(/\(\s*([\d. \u00a0\u202f]+)\s+Credits\s*\)/i)[1].replace(/[.\s]/g, ""));
    const csrf = doc.querySelector('meta[name="csrf-token"]')?.getAttribute("content");
    if (!cost || !csrf) return { status: "unknown", reason: "Creditpreis oder CSRF-Token fehlt" };
    return { status: "ready", path, cost, csrf };
  }
  async function readSmallUpgrade(id) {
    smallUpgradePath(id);
    const path = "/buildings/" + id;
    const response = await request2(path, "text/html");
    if (new URL(response.url, location.origin).pathname !== path) throw Error("Gebäudeseite nicht eindeutig erreichbar");
    return parseSmallUpgrade(new DOMParser().parseFromString(await response.text(), "text/html"), id, location.origin);
  }
  async function requestSmallUpgrade(quote, id) {
    if (quote?.status !== "ready" || quote.path !== smallUpgradePath(id) || !Number.isSafeInteger(quote.cost) || quote.cost <= 0 || typeof quote.csrf !== "string" || !quote.csrf) throw Error("Nicht zugelassenes Credit-Umbauangebot");
    const response = await fetch(quote.path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(3e4),
      headers: { Accept: "text/html", "Content-Type": "application/x-www-form-urlencoded", "X-CSRF-Token": quote.csrf },
      body: new URLSearchParams({ _method: "post", authenticity_token: quote.csrf }).toString()
    });
    const url = new URL(response.url, location.origin);
    if (!response.ok || url.origin !== location.origin || /\/(?:users\/)?sign_in(?:\/|$)/.test(url.pathname))
      throw Error("Umbau-Anfrage fehlgeschlagen: HTTP " + response.status);
  }

  // src/ui/views/purchase.js
  var KEY3 = "vehicle_carts_v1";
  function createPurchaseViews({ state, dataStore, actionManager, pageRows, render }) {
    const saved = GM_getValue(KEY3, {}) || {};
    let carts = Array.isArray(saved.carts) ? saved.carts.filter((c) => c && typeof c.id === "string" && typeof c.name === "string" && typeof c.category === "string" && c.items && typeof c.items === "object") : [];
    let active = Object.assign(/* @__PURE__ */ Object.create(null), saved.active || {});
    let mode = "buy", center = "all", type2 = "all", status = "all", editCategory = "", editId = "", draft = {}, name2 = "", reserve = 0, balance = null, expand = false, busy = false, message = "", snapshot = null;
    let purchaseSummary = "", categorySnapshot = null, categoryCache = [], extensionKind = "all";
    const extensionCatalogCache = /* @__PURE__ */ new Map();
    const selected = /* @__PURE__ */ new Set();
    const disabled = () => busy || actionManager.isBlocked();
    const filterLocked = () => filterInteractionLocked(state, actionManager, busy);
    const lock = () => disabled() ? "disabled" : "";
    const save = () => GM_setValue(KEY3, { carts, active: { ...active } });
    const clear = () => {
      selected.clear();
      state.page = 0;
      message = "";
    };
    function data() {
      if (snapshot !== state.data) {
        snapshot = state.data;
        clear();
        balance = null;
        center = "all";
        type2 = "all";
        extensionKind = "all";
      }
      return snapshot;
    }
    function categories(d) {
      if (categorySnapshot === d) return categoryCache;
      const ids = [...new Set(d.stations.map(effectiveBuildingType))];
      categoryCache = ids.filter((id) => vehicleCatalog(d.vehicleMeta, id).length).map((id) => [id, d.buildingMeta?.[id]?.caption ?? "Gebäudetyp " + id]).sort((a, b) => a[1].localeCompare(b[1], "de"));
      extensionCatalogCache.clear();
      for (const [id] of categoryCache) extensionCatalogCache.set(id, new Map(extensionCatalog(d.buildingMeta, id).map((e) => [e.name, e])));
      categorySnapshot = d;
      return categoryCache;
    }
    function extensionOptions(d) {
      if (type2 === "all") return [];
      categories(d);
      const catalog = extensionCatalogCache.get(type2);
      if (!catalog?.size) return [];
      const names = /* @__PURE__ */ new Set();
      for (const s of d.stations) {
        if (effectiveBuildingType(s) !== type2) continue;
        const inventory = extensionInventory(d.rawExtensionsByBuilding?.get(s.id));
        if (!inventory) continue;
        for (const [name3, stock] of inventory) if (stock.built > 0 && catalog.has(name3)) names.add(name3);
      }
      return [...names].sort((a, b) => a.localeCompare(b, "de")).map((name3) => [name3, name3]);
    }
    function matchesExtension(s, d) {
      if (type2 === "all" || extensionKind === "all") return true;
      const entry = extensionCatalogCache.get(effectiveBuildingType(s))?.get(extensionKind);
      if (!entry) return false;
      return matchesExtensionStatus(entry, extensionInventory(d.rawExtensionsByBuilding?.get(s.id)), "built");
    }
    function cartFor(id, d) {
      return carts.find((c) => c.id === active[id] && c.category === id && validateCart(c, d.vehicleMeta)) ?? null;
    }
    function rows(d) {
      const cat = new Set(categories(d).map((x) => x[0])), cartCache = /* @__PURE__ */ new Map();
      const lookup = (id) => {
        if (!cartCache.has(id)) cartCache.set(id, cartFor(id, d));
        return cartCache.get(id);
      };
      const query = low(state.search);
      return d.stations.filter((s) => cat.has(effectiveBuildingType(s)) && (center === "all" || s.center === center) && (type2 === "all" || effectiveBuildingType(s) === type2) && (!query || low(s.name).includes(query)) && matchesExtension(s, d)).map((s) => purchaseRow(s, lookup(effectiveBuildingType(s)), d, expand)).filter((r) => status === "all" || (status === "ignored" ? r.status === "Ignoriert" : status === "fulfilled" ? r.status === "Soll erfüllt" : status === "missing" ? r.missingCount > 0 : false));
    }
    function select(id, label, value, options) {
      return filterSelect(id, label, value, options, disabled());
    }
    function button(id, label, extra = false) {
      return '<button id="' + id + '" ' + (id === "cart-buy" ? 'class="lssstat-bulk-action" ' : "") + (disabled() || extra ? "disabled" : "") + ">" + label + "</button>";
    }
    function purchaseView() {
      const d = data(), cats = categories(d);
      const nav = '<div class="toolbar">' + [["edit", "Warenkorbverwaltung"], ["assign", "Warenkorbzuweisung"], ["buy", "Fahrzeugkauf"]].map(([key2, label]) => '<button data-cart-mode="' + key2 + '" class="' + (mode === key2 ? "primary" : "") + '" ' + lock() + ">" + label + "</button>").join("") + "</div>";
      const notice = message ? '<div class="notice">' + esc(message) + "</div>" : "";
      if (mode === "edit") {
        const catalog = vehicleCatalog(d.vehicleMeta, editCategory);
        return nav + notice + '<div class="toolbar">' + select("cart-edit", "Warenkorb", editId, [["", "Neuer Warenkorb"], ...carts.map((c) => [c.id, c.name + " · " + (d.buildingMeta[c.category]?.caption ?? c.category)])]) + select("cart-category", BUILDING_TYPE_FILTER_LABEL, editCategory, [["", "Bitte auswählen"], ...cats]) + '<label>Name: <input id="cart-name" value="' + esc(name2) + '" ' + lock() + "></label></div><p>Soll-Anzahl je Fahrzeugtyp (0 = nicht im Warenkorb). Nur zur Kategorie passende Credit-Fahrzeuge werden angezeigt.</p>" + table([["Fahrzeugtyp"], ["Credits", true], ["Soll", true]], catalog.map((v) => "<tr><td>" + esc(v.name) + '</td><td class="num">' + fmt(v.cost) + '</td><td><input data-cart-count="' + v.id + '" type="number" min="0" max="100" step="1" value="' + (draft[v.id] ?? 0) + '" ' + lock() + "></td></tr>").join("")) + '<div class="toolbar">' + button("cart-save", "Warenkorb speichern", !editCategory) + button("cart-delete", "Warenkorb löschen", !editId) + "</div>";
      }
      if (mode === "assign") return nav + notice + "<p>Maximal ein aktiver Warenkorb je Gebäudetyp. Ohne Zuordnung wird nichts gekauft.</p>" + table([["Gebäudetyp"], ["Warenkorb"]], cats.map(([id, label]) => "<tr><td>" + esc(label) + "</td><td>" + select("cart-assign-" + id, "Warenkorb", cartFor(id, d)?.id ?? "", [["", "Kein Warenkorb"], ...carts.filter((c) => c.category === id && validateCart(c, d.vehicleMeta)).map((c) => [c.id, c.name])]) + "</td></tr>").join(""));
      const sorting = tableSorting(state, "purchase"), all = sorting.rows(rows(d)), chosen2 = all.filter((r) => selected.has(r.id) && purchaseReady(r)), total = chosen2.reduce((n, r) => n + r.total, 0);
      const { items, pageCtl } = pageRows(all);
      return nav + notice + '<div class="toolbar">' + centerFilter("cart-center", center, d.centers, filterLocked()) + filterSelect("cart-type", BUILDING_TYPE_FILTER_LABEL, type2, [["all", "Alle Gebäudetypen"], ...cats], filterLocked()) + extensionKindFilter("cart-extension", extensionKind, extensionOptions(d), type2 !== "all", filterLocked()) + filterSelect("cart-status", STATUS_FILTER_LABEL, status, [["all", "Alle anzeigen"], ["fulfilled", "Soll erfüllt"], ["missing", "Soll abweichend"], ["ignored", "Ignorieren"]], filterLocked()) + '<label class="lssstat-inline-check" for="cart-expand"><input id="cart-expand" type="checkbox" ' + (expand ? "checked" : "") + " " + lock() + '> Fehlende reguläre Ausbaustufen nachkaufen</label></div><div class="toolbar">' + button("cart-balance", "Creditbestand abrufen") + " Credits: <b>" + esc(balance === null ? "Unbekannt" : fmt(balance)) + '</b> <label>Creditreserve: <input id="cart-reserve" type="number" min="0" step="1" value="' + reserve + '" ' + lock() + "></label>" + button("cart-buy", "Kaufplan bestätigen", !chosen2.length || !Number.isSafeInteger(total)) + (purchaseSummary ? '<span class="lssstat-purchase-summary" role="status">' + esc(purchaseSummary) + "</span>" : "") + '</div><div class="toolbar">' + button("cart-all", "Alle gefilterten bearbeitbaren Wachen auswählen") + button("cart-none", "Auswahl aufheben") + '<span class="lssstat-plan-summary">' + fmt(chosen2.length) + " Wachen · " + fmt(chosen2.reduce((n, r) => n + r.missingCount, 0)) + " fehlende Fahrzeuge · bis zu " + fmt(total) + " Credits (davon " + fmt(chosen2.reduce((n, r) => n + (r.extra || 0), 0)) + " Ausbau)</span></div>" + table([[""], ["Wache"], ["Leitstellenbereich"], ["Gebäudetyp"], ["Warenkorb"], ["Fehlend", true], ["Freie Plätze", true], ["Credits", true], ["Status"]], items.map((r) => '<tr><td><input data-cart-select="' + esc(r.id) + '" type="checkbox" ' + (selected.has(r.id) && purchaseReady(r) ? "checked" : "") + " " + (disabled() || !purchaseReady(r) ? "disabled" : "") + "></td><td>" + hrefB(r) + "</td><td>" + esc(r.centerName) + "</td><td>" + esc(r.categoryName) + "</td><td>" + esc(r.cart?.name ?? "—") + '</td><td class="num">' + r.missingCount + (r.items.length ? "<details><summary>Details</summary>" + r.items.map((x) => "<div>" + esc(x.name) + ": " + x.have + " / " + x.target + "</div>").join("") + "</details>" : "") + '</td><td class="num">' + esc(r.free ?? "Live-Prüfung") + '</td><td class="num">' + (r.total === null ? "—" : fmt(r.total)) + "</td><td>" + esc(r.status) + "</td></tr>").join(""), [], "", sorting) + pageCtl;
    }
    function chosen() {
      return tableSorting(state, "purchase").rows(rows(data())).filter((r) => selected.has(r.id) && purchaseReady(r));
    }
    async function readBalance() {
      if (disabled()) return;
      busy = true;
      render();
      try {
        balance = await readPurchaseCredits();
        message = "Creditbestand abgerufen.";
      } catch (e) {
        balance = null;
        message = e.message;
      } finally {
        busy = false;
        render();
      }
    }
    async function buy() {
      if (disabled()) return;
      const list = chosen().map((r) => ({ ...r, cart: { ...r.cart, items: { ...r.cart.items } }, items: r.items.map((x) => ({ ...x })) }));
      const total = list.reduce((n, r) => n + r.total, 0), fixedReserve = reserve;
      if (!list.length || !Number.isSafeInteger(total)) return;
      busy = true;
      render();
      try {
        balance = await readPurchaseCredits();
        if (!canAfford(balance, total, fixedReserve)) {
          message = "Nicht genügend Credits für den gesamten Kaufplan.";
          return;
        }
        if (!window.confirm(list.length + " Wachen, maximal " + fmt(total) + " Credits. Enthält ggf. " + fmt(list.reduce((n, r) => n + (r.extra || 0), 0)) + " Credits für reguläre Ausbauten. Ausbauten können auch dann bestehen bleiben, wenn ein Fahrzeug später nicht kaufbar ist. Fortfahren?")) return;
        const budget = { remaining: balance };
        let bought = 0, expanded = 0, spent = 0;
        message = "";
        const updateSummary = () => {
          purchaseSummary = fmt(bought) + " Fahrzeuge · " + fmt(expanded) + " Ausbauten · " + fmt(spent) + " Credits";
          if (state.batchProgress?.label === "Fahrzeugbeschaffung" && state.writing) {
            state.batchProgress.unit = "Wachen";
            state.batchProgress.detail = purchaseSummary;
          }
        };
        updateSummary();
        const result = await actionManager.runBatch({ items: list, label: "Fahrzeugbeschaffung", onStart: () => {
          state.batchProgress.unit = "Wachen";
          state.batchProgress.detail = purchaseSummary;
        }, execute: async (r, stopped) => {
          let changed = false;
          const d = data();
          const liveRaw = await readPurchaseBuilding(r.id);
          assertPurchaseStation(liveRaw, r);
          let live = await trailerLiveStation(r.id);
          const local = d.vehiclesByBuilding.get(r.id) || [];
          if (local.length !== live.length || local.some((v) => !live.some((x) => String(x.id) === v.id && String(x.vehicle_type) === v.typeId))) throw Error(r.name + ": Bestand geändert – bitte Daten neu laden.");
          if (stopped()) return null;
          if (r.target !== null) {
            const st = d.byBuilding.get(r.id), cat = categoryOf(st, d.buildingMeta);
            if (!Array.isArray(liveRaw.extensions) || liveRaw.extensions.length !== 0 || liveRaw.level !== st.level || regularCapacity(st, d.buildingMeta, live) !== r.free) throw Error("Stellplatzsituation geändert – Ausbau gesperrt");
            const cost = expansionCost(cat, liveRaw.level, r.target), quote = await readLevelQuote(r.id, r.target);
            if (cost !== r.extra || quote.cost !== cost) throw Error("Ausbaupreis geändert");
            const out = await executeCreditPurchase({ cost, reserve: fixedReserve, budget, readCredits: readPurchaseCredits, stopped, purchase: () => requestLevelPurchase(quote, r.id, r.target), verify: async () => {
              const raw = await readPurchaseBuilding(r.id);
              assertPurchaseStation(raw, r);
              if (raw.level !== r.target) return false;
              dataStore.updateBuildingLevel(r.id, raw.level);
              return true;
            } });
            if (out.status === "aborted") return null;
            if (out.status === "insufficient") {
              state.stopWrite = true;
              return { changed: false, message: "STOPP: Nicht genügend Credits" };
            }
            changed = true;
            expanded++;
            spent += cost;
            balance = out.remaining;
            state.writeLog.push(r.name + ": Ausbau bestätigt · " + fmt(cost) + " Credits");
            updateSummary();
            render();
            await sleep(ACTION_DELAY_MS);
          }
          for (const planned of r.items) {
            for (let n = 0; n < planned.missing; n++) {
              if (stopped()) break;
              const raw = await readPurchaseBuilding(r.id);
              assertPurchaseStation(raw, r);
              const current = await trailerLiveStation(r.id);
              const localNow = d.vehiclesByBuilding.get(r.id) || [];
              if (current.length !== localNow.length || localNow.some((v) => !current.some((x) => String(x.id) === v.id && String(x.vehicle_type) === v.typeId))) throw Error("Wachenbestand geändert – neu laden");
              const item = missingVehicles(r.cart, current, d.vehicleMeta).find((x) => x.id === planned.id);
              if (!item || item.missing === 0) break;
              const market = await readVehicleMarket(r.id), quote = parseVehicleQuote(market, r.id, item.id, location.origin);
              if (!quote) {
                state.writeLog.push(r.name + ": " + item.name + " nicht kaufbar – " + vehicleOfferDiagnostic(market, r.id, item.id, location.origin));
                break;
              }
              if (quote.cost !== planned.cost) throw Error("Fahrzeugpreis geändert: " + item.name);
              const out = await executeCreditPurchase({ cost: quote.cost, reserve: fixedReserve, budget, readCredits: readPurchaseCredits, stopped, purchase: () => requestVehiclePurchase(quote, r.id, item.id), verify: async () => {
                const after = await trailerLiveStation(r.id), fresh = confirmedVehicle(current, after, r.id, item.id);
                if (!fresh) return false;
                dataStore.addPurchasedVehicle(fresh);
                return true;
              } });
              if (out.status === "aborted") break;
              if (out.status === "insufficient") {
                state.stopWrite = true;
                state.writeLog.push("STOPP: Nicht genügend Credits");
                break;
              }
              changed = true;
              bought++;
              spent += quote.cost;
              balance = out.remaining;
              state.writeLog.push(r.name + ": " + item.name + " gekauft · " + fmt(quote.cost) + " Credits");
              updateSummary();
              render();
              await sleep(ACTION_DELAY_MS);
            }
            if (stopped()) break;
          }
          selected.delete(r.id);
          return { changed, message: r.name + ": Bearbeitung " + (stopped() ? "gestoppt" : "beendet") };
        } });
        updateSummary();
        purchaseSummary = (result?.failed ? "Fehler – " : result?.aborted ? "Gestoppt – " : "Beendet – ") + purchaseSummary;
        message = result?.failed ? "Kauf gestoppt. Zustand prüfen und Daten neu laden." : "";
        if (!result || result.failed) balance = null;
      } catch (e) {
        balance = null;
        message = "FEHLER: " + e.message;
      } finally {
        busy = false;
        render();
      }
    }
    function bindPurchase(root) {
      const on = (id, fn) => root.querySelector("#" + id)?.addEventListener("change", (e) => {
        if (!disabled()) fn(e.target);
      });
      const onFilter = (id, fn) => root.querySelector("#" + id)?.addEventListener("change", (e) => {
        if (!filterLocked()) fn(e.target);
      });
      const click = (id, fn) => root.querySelector("#" + id)?.addEventListener("click", () => {
        if (!disabled()) fn();
      });
      root.querySelectorAll("[data-cart-mode]").forEach((el) => el.onclick = () => {
        if (disabled()) return;
        mode = el.dataset.cartMode;
        clear();
        render();
      });
      on("cart-edit", (el) => {
        const c = carts.find((c2) => c2.id === el.value);
        editId = c?.id ?? "";
        editCategory = c?.category ?? "";
        name2 = c?.name ?? "";
        draft = { ...c?.items };
        render();
      });
      on("cart-category", (el) => {
        if (editCategory !== el.value) {
          editCategory = el.value;
          editId = "";
          draft = {};
        }
        render();
      });
      const input = root.querySelector("#cart-name");
      if (input) input.oninput = () => {
        name2 = input.value;
      };
      root.querySelectorAll("[data-cart-count]").forEach((el) => el.oninput = () => {
        if (disabled()) return;
        const value = Number(el.value);
        if (value === 0) delete draft[el.dataset.cartCount];
        else draft[el.dataset.cartCount] = value;
      });
      click("cart-save", () => {
        const c = { id: editId || crypto.randomUUID(), category: editCategory, name: name2.trim(), items: { ...draft } };
        if (!validateCart(c, data().vehicleMeta)) {
          message = "Ungültiger Warenkorb – Name und Soll-Anzahlen prüfen.";
          render();
          return;
        }
        carts = [...carts.filter((x) => x.id !== c.id), c];
        editId = c.id;
        save();
        message = "Warenkorb gespeichert.";
        render();
      });
      click("cart-delete", () => {
        if (!window.confirm("Warenkorb löschen?")) return;
        carts = carts.filter((c) => c.id !== editId);
        for (const id of Object.keys(active)) if (active[id] === editId) delete active[id];
        editId = "";
        draft = {};
        name2 = "";
        save();
        render();
      });
      for (const [id] of categories(data())) on("cart-assign-" + id, (el) => {
        if (el.value && carts.some((c) => c.id === el.value && c.category === id)) active[id] = el.value;
        else delete active[id];
        save();
        clear();
        render();
      });
      onFilter("cart-center", (el) => {
        center = el.value;
        clear();
        render();
      });
      onFilter("cart-type", (el) => {
        type2 = el.value;
        extensionKind = "all";
        clear();
        render();
      });
      onFilter("cart-extension", (el) => {
        if (type2 === "all" || el.value !== "all" && !extensionOptions(data()).some(([id]) => id === el.value)) return;
        extensionKind = el.value;
        clear();
        render();
      });
      onFilter("cart-status", (el) => {
        status = el.value;
        clear();
        render();
      });
      on("cart-expand", (el) => {
        expand = el.checked;
        clear();
        render();
      });
      on("cart-reserve", (el) => {
        try {
          reserve = creditAmount(el.value);
        } catch {
          message = "Ungültige Creditreserve.";
        }
        render();
      });
      root.querySelectorAll("[data-cart-select]").forEach((el) => el.onchange = () => {
        if (disabled()) return;
        if (el.checked) selected.add(el.dataset.cartSelect);
        else selected.delete(el.dataset.cartSelect);
        render();
      });
      click("cart-all", () => {
        for (const r of rows(data())) if (purchaseReady(r)) selected.add(r.id);
        render();
      });
      click("cart-none", () => {
        selected.clear();
        render();
      });
      click("cart-balance", readBalance);
      click("cart-buy", buy);
    }
    return { purchaseView, bindPurchase };
  }

  // src/ui/views/expansion.js
  var KEY4 = "expansion_defaults_v1";
  function createExpansionViews({ state, dataStore, actionManager, pageRows, render }) {
    let defaults = /* @__PURE__ */ Object.create(null);
    const saved = GM_getValue(KEY4, {});
    for (const [id, value] of Object.entries(saved || {}))
      if (/^\d+$/.test(id) && Number.isSafeInteger(value) && value >= 0) defaults[id] = value;
    let reserve = 0, balance = null, mode = "plan", center = "all", type2 = "all", status = "all", message = "", busy = false;
    const selected = /* @__PURE__ */ new Set(), manual = /* @__PURE__ */ new Map(), upgradeCache = /* @__PURE__ */ new Map();
    let upgradePage = [], purchaseSummary = "", categorySnapshot = null, categoryCache = [];
    let snapshot = null;
    const disabled = () => busy || state.loading || state.writing || actionManager.isBlocked();
    const filterLocked = () => filterInteractionLocked(state, actionManager, busy);
    const reset = () => {
      selected.clear();
      manual.clear();
      state.page = 0;
      message = "";
    };
    function data() {
      if (snapshot !== state.data) {
        snapshot = state.data;
        reset();
        balance = null;
        purchaseSummary = "";
        upgradeCache.clear();
        if (center !== "all" && !snapshot.centers.some((c) => c.id === center)) center = "all";
        type2 = "all";
      }
      return snapshot;
    }
    function categories(d) {
      if (categorySnapshot === d) return categoryCache;
      const map = /* @__PURE__ */ new Map();
      for (const s of d.stations) {
        const id = effectiveBuildingType(s);
        if (map.has(id)) continue;
        const cat = categoryOf(s, d.buildingMeta);
        if (cat) map.set(id, cat);
      }
      categoryCache = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
      categorySnapshot = d;
      return categoryCache;
    }
    function filtered(d) {
      const query = low(state.search);
      return d.stations.filter((s) => (center === "all" || s.center === center) && (type2 === "all" || effectiveBuildingType(s) === type2) && (!query || low(s.name).includes(query)));
    }
    function rows(d) {
      return filtered(d).map((s) => expansionRow(s, d.buildingMeta, manual.has(s.id) ? manual.get(s.id) : defaults[effectiveBuildingType(s)])).filter(Boolean).filter((r) => matchesExpansionStatus(r, status)).map((r) => ({ ...r, centerName: d.centerById.get(r.center)?.name ?? r.center }));
    }
    function options(max) {
      return [["", "Ignorieren"], ...Array.from({ length: max + 1 }, (_, i) => [String(i), "Stufe " + i])];
    }
    function levelSelect(attr, id, value, max) {
      return "<select " + attr + '="' + esc(id) + '" ' + (disabled() ? "disabled" : "") + ">" + options(max).map(([v, label]) => '<option value="' + esc(v) + '" ' + (String(value ?? "") === v ? "selected" : "") + ">" + esc(label) + "</option>").join("") + "</select>";
    }
    function filterView(d) {
      const cats = mode === "upgrade" ? [...new Map(d.stations.filter((s) => ["18", "19", "20"].includes(effectiveBuildingType(s))).map((s) => [effectiveBuildingType(s), { id: effectiveBuildingType(s), name: effectiveBuildingName(s) }])).values()] : categories(d);
      return '<div class="toolbar">' + centerFilter("exp-center", center, d.centers, filterLocked()) + filterSelect("exp-type", BUILDING_TYPE_FILTER_LABEL, type2, [["all", "Alle Gebäudetypen"], ...cats.slice().sort((a, b) => a.name.localeCompare(b.name, "de")).map((c) => [c.id, c.name])], filterLocked()) + (mode === "plan" ? filterSelect("exp-status", STATUS_FILTER_LABEL, status, [["all", "Alle anzeigen"], ["fulfilled", "Soll erfüllt"], ["abweichend", "Soll abweichend"], ["ignored", "Ignorieren"]], filterLocked()) : mode === "upgrade" ? filterSelect("exp-status", STATUS_FILTER_LABEL, status, [["all", "Alle anzeigen"], ["ready", "Kleinwache – Upgrade möglich"], ["pending", "Im Umbau"], ["unknown", "Nicht geprüft / unklar"], ["normal", "Normalwache – Daten veraltet"]], filterLocked()) : "") + "</div>";
    }
    function expansionView() {
      const d = data(), cats = categories(d);
      const toolbar = '<div class="toolbar">' + [["defaults", "Standardwerte"], ["plan", "Wachenausbau"], ["upgrade", "Kleinwachen-Upgrade"]].map(([key2, label]) => '<button data-exp-mode="' + key2 + '" class="' + (mode === key2 ? "primary" : "") + '" ' + (disabled() ? "disabled" : "") + ">" + label + "</button>").join("") + "</div>";
      const notice = message ? '<div class="notice">' + esc(message) + "</div>" : "";
      if (mode === "defaults") return toolbar + notice + "<p>Standardwerte gelten als Mindeststufe. Es erfolgt kein automatischer Kauf.</p>" + table([["Gebäudetyp"], ["Maximum", true], ["Soll-Stufe"]], cats.map((c) => "<tr><td>" + esc(c.name) + '</td><td class="num">' + c.max + "</td><td>" + levelSelect("data-exp-default", c.id, normalizeTarget(defaults[c.id], c.max), c.max) + "</td></tr>").join(""));
      if (mode === "upgrade") {
        const labels2 = { ready: "Kleinwache – Upgrade möglich", pending: "Im Umbau", unknown: "Nicht geprüft / unklar", normal: "Normalwache – Daten neu laden" };
        const list = filtered(d).filter((s) => ["18", "19", "20"].includes(effectiveBuildingType(s))).map((s) => {
          const check = upgradeCache.get(s.id) ?? { status: "unknown" };
          return { ...s, check, categoryName: effectiveBuildingName(s), centerName: d.centerById.get(s.center)?.name ?? s.center, status: labels2[check.status], cost: check.cost ?? null };
        }).filter((s) => status === "all" || s.check.status === status);
        const sort2 = tableSorting(state, "expansion");
        const { items: items2, pageCtl: pageCtl2 } = pageRows(sort2.rows(list));
        upgradePage = items2.map((s) => s.id);
        return toolbar + notice + filterView(d) + '<div class="toolbar"><button id="exp-balance" ' + (disabled() ? "disabled" : "") + ">Creditbestand abrufen</button> Credits: <b>" + esc(balance === null ? "Unbekannt" : fmt(balance)) + '</b> <label>Creditreserve: <input id="exp-reserve" type="number" min="0" step="1" value="' + reserve + '" ' + (disabled() ? "disabled" : "") + '></label> <button id="exp-upgrade-check-page" ' + (disabled() || !items2.length ? "disabled" : "") + ">Angezeigte Wachen prüfen</button></div><p>Nur Einzelupgrades. Preise und Umbauzustände werden beim Klick live geprüft; keine Coins. Angezeigte Restzeiten und Preise entsprechen dem letzten Prüfzeitpunkt. Nach Abschluss des Umbaus Daten neu laden.</p>" + table([["Wache"], ["Leitstellenbereich"], ["Gebäudetyp"], ["Ist", true], ["Status"], ["Credits", true], ["Aktion"]], items2.map((s) => "<tr><td>" + hrefB(s) + "</td><td>" + esc(s.centerName) + "</td><td>" + esc(s.categoryName) + '</td><td class="num">' + esc(s.level ?? "—") + "</td><td>" + esc(s.status) + (s.check.remaining ? " · " + esc(s.check.remaining) : "") + '</td><td class="num">' + (s.cost === null ? "—" : fmt(s.cost)) + '</td><td><button data-exp-upgrade-check="' + esc(s.id) + '" ' + (disabled() ? "disabled" : "") + '>Status prüfen</button> <button data-exp-upgrade="' + esc(s.id) + '" ' + (disabled() || ["pending", "normal"].includes(s.check.status) ? "disabled" : "") + ">Upgrade</button></td></tr>").join(""), [], "", sort2) + pageCtl2;
      }
      const sort = tableSorting(state, "expansion"), all = sort.rows(rows(d)), ready = all.filter((r) => r.status === "Ausbau möglich");
      const plan = createExpansionPlan(ready.filter((r) => selected.has(r.id)));
      const { items, pageCtl } = pageRows(all);
      return toolbar + notice + filterView(d) + '<div class="toolbar"><button id="exp-balance" ' + (disabled() ? "disabled" : "") + ">Creditbestand abrufen</button> Credits: <b>" + esc(balance === null ? "Unbekannt" : fmt(balance)) + '</b> Creditreserve: <input id="exp-reserve" type="number" min="0" step="1" value="' + reserve + '" ' + (disabled() ? "disabled" : "") + '><button id="exp-execute" class="lssstat-bulk-action" ' + (disabled() || !plan.items.length ? "disabled" : "") + ">Kaufplan prüfen und bestätigen</button>" + (purchaseSummary ? '<span class="lssstat-purchase-summary" role="status">' + esc(purchaseSummary) + "</span>" : "") + '</div><div class="toolbar"><button id="exp-all" ' + (disabled() ? "disabled" : "") + '>Alle gefilterten kaufbaren Wachen auswählen</button><button id="exp-none" ' + (disabled() ? "disabled" : "") + '>Auswahl aufheben</button><button id="exp-reset" ' + (disabled() ? "disabled" : "") + '>Standardwerte übernehmen</button><span class="lssstat-plan-summary">' + fmt(plan.items.length) + " Wachen ausgewählt · " + fmt(plan.items.reduce((n, r) => n + r.target - r.from, 0)) + " Ausbaustufen · bis zu " + fmt(plan.total) + " Credits</span></div>" + table([[""], ["Wache"], ["Leitstellenbereich"], ["Gebäudetyp"], ["Ist", true], ["Maximum", true], ["Soll", true], ["Fehlend", true], ["Credits", true], ["Status"]], items.map((r) => '<tr><td><input type="checkbox" data-exp-check="' + esc(r.id) + '" ' + (selected.has(r.id) && r.status === "Ausbau möglich" ? "checked" : "") + " " + (disabled() || r.status !== "Ausbau möglich" ? "disabled" : "") + "></td><td>" + hrefB(r) + "</td><td>" + esc(r.centerName) + "</td><td>" + esc(r.categoryName) + '</td><td class="num">' + esc(r.level ?? "—") + '</td><td class="num">' + r.maxLevel + "</td><td>" + levelSelect("data-exp-target", r.id, r.target, r.maxLevel) + '</td><td class="num">' + esc(r.missing ?? "—") + '</td><td class="num">' + (r.cost === null ? "—" : fmt(r.cost)) + "</td><td>" + esc(r.status) + "</td></tr>").join(""), [], "", sort) + pageCtl;
    }
    async function inspectUpgrade(station) {
      const raw = await readPurchaseBuilding(station.id);
      const original = effectiveBuildingType(station);
      if (String(raw.leitstelle_building_id ?? "ohne") !== String(station.center)) throw Error("Leitstellenbereich geändert");
      const typeId = String(raw.building_type);
      if (["0", "2", "6"].includes(typeId) && typeof raw.small_building !== "boolean") throw Error("Wachengröße unklar");
      const effective = effectiveBuildingType({ typeId, small: raw.small_building === true || ["18", "19", "20"].includes(typeId) });
      if (effective !== original) {
        if ({ 18: "0", 19: "6", 20: "2" }[original] === effective) return { status: "normal" };
        throw Error("Wachenkategorie geändert");
      }
      return readSmallUpgrade(station.id);
    }
    function rememberUpgrade(id, quote) {
      upgradeCache.set(id, { status: quote.status, cost: quote.cost, remaining: quote.remaining, reason: quote.reason });
    }
    async function checkUpgrades(ids) {
      if (disabled() || !ids.length) return;
      busy = true;
      render();
      try {
        await actionManager.runBatch({
          items: ids,
          label: "Kleinwachen – Statusprüfung",
          onStart: () => {
            state.batchProgress.unit = "Wachen";
          },
          execute: async (id) => {
            const s = data().byBuilding.get(id);
            if (!s) return { changed: false, message: "Wache nicht gefunden" };
            try {
              const quote = await inspectUpgrade(s);
              rememberUpgrade(id, quote);
              return { changed: quote.status !== "unknown", message: s.name + ": " + { ready: "Upgrade möglich", pending: "Im Umbau", normal: "Normalwache – neu laden", unknown: quote.reason ?? "Status unklar" }[quote.status] };
            } catch (e) {
              rememberUpgrade(id, { status: "unknown" });
              return { changed: false, message: s.name + ": " + e.message };
            }
          }
        });
        message = "Statusprüfung beendet. Preise sind Momentaufnahmen.";
      } finally {
        busy = false;
        render();
      }
    }
    async function upgrade(id) {
      if (disabled()) return;
      const s = data().byBuilding.get(id);
      if (!s || !["18", "19", "20"].includes(effectiveBuildingType(s))) return;
      const fixedReserve = reserve;
      busy = true;
      render();
      try {
        const result = await actionManager.runBatch({
          items: [id],
          label: "Kleinwachen-Upgrade",
          onStart: () => {
            state.batchProgress.unit = "Wachen";
          },
          execute: async (_, stopped) => {
            let quote;
            try {
              quote = await inspectUpgrade(s);
              rememberUpgrade(id, quote);
              if (quote.status !== "ready") return { changed: false, message: s.name + ": " + (quote.status === "pending" ? "Umbau läuft bereits" : quote.status === "normal" ? "Bereits Normalwache – Daten neu laden" : quote.reason ?? "Umbauzustand unklar") };
              balance = await readPurchaseCredits();
            } catch (e) {
              return { changed: false, message: s.name + ": " + e.message };
            }
            if (stopped()) return null;
            if (!canAfford(balance, quote.cost, fixedReserve)) return { changed: false, message: "Nicht genügend Credits oder Creditreserve unterschritten" };
            if (!window.confirm(s.name + " zur Normalwache umbauen?\n\nKosten: " + fmt(quote.cost) + " Credits\nCreditbestand danach: " + fmt(balance - quote.cost) + " Credits\nReserve: " + fmt(fixedReserve) + " Credits\nUmbau dauert 24 Stunden.")) return { changed: false, message: "Upgrade nicht bestätigt" };
            const approved = quote.cost, budget = { remaining: balance };
            try {
              quote = await inspectUpgrade(s);
              rememberUpgrade(id, quote);
            } catch (e) {
              return { changed: false, message: s.name + ": " + e.message };
            }
            if (quote.status !== "ready" || quote.cost !== approved) return { changed: false, message: "Upgrade-Angebot geändert – bitte erneut bestätigen" };
            const outcome = await executeCreditPurchase({
              cost: approved,
              reserve: fixedReserve,
              budget,
              readCredits: readPurchaseCredits,
              stopped,
              purchase: () => requestSmallUpgrade(quote, id),
              verify: async () => {
                const after = await inspectUpgrade(s);
                rememberUpgrade(id, after);
                return after.status === "pending";
              }
            });
            if (outcome.status === "aborted") return null;
            if (outcome.status === "insufficient") {
              balance = outcome.available;
              return { changed: false, message: "Nicht genügend Credits oder Creditreserve unterschritten" };
            }
            balance = outcome.remaining;
            return { changed: true, message: s.name + ": Umbau gestartet · " + fmt(approved) + " Credits" };
          }
        });
        message = result?.failed ? "Upgrade nicht eindeutig bestätigt. Zustand prüfen und Daten neu laden." : result?.changed ? "Umbau gestartet. Die Wache bleibt bis zum Abschluss eine Kleinwache." : "Kein Upgrade ausgeführt – siehe Kaufprotokoll.";
        if (!result || result.failed) balance = null;
      } catch (e) {
        balance = null;
        message = "FEHLER: " + e.message;
      } finally {
        busy = false;
        render();
      }
    }
    async function readBalance() {
      if (disabled()) return;
      busy = true;
      render();
      try {
        balance = await readPurchaseCredits();
        message = "Creditbestand abgerufen.";
      } catch (e) {
        balance = null;
        message = e.message;
      } finally {
        busy = false;
        render();
      }
    }
    async function execute() {
      if (disabled()) return;
      const plan = createExpansionPlan(tableSorting(state, "expansion").rows(rows(data())).filter((r) => selected.has(r.id)));
      if (!plan.items.length) return;
      const fixedReserve = reserve;
      busy = true;
      render();
      try {
        balance = await readPurchaseCredits();
        if (!canAfford(balance, plan.total, fixedReserve)) {
          message = "Nicht genügend Credits für den gesamten Kaufplan.";
          return;
        }
        if (!window.confirm(plan.items.length + " Wachen ausbauen? Maximal " + fmt(plan.total) + " Credits. Reserve: " + fmt(fixedReserve) + " Credits.")) return;
        const budget = { remaining: balance };
        let expanded = 0, spent = 0;
        const updateSummary = () => {
          purchaseSummary = fmt(expanded) + " Ausbauten · " + fmt(spent) + " Credits";
          if (state.batchProgress?.label === "Wachenausbau") state.batchProgress.detail = purchaseSummary;
        };
        updateSummary();
        const result = await actionManager.runBatch({
          items: plan.items,
          label: "Wachenausbau",
          onStart: () => {
            state.batchProgress.unit = "Wachen";
            updateSummary();
          },
          execute: async (item, stopped) => {
            const before = liveLevel(await readPurchaseBuilding(item.id), item);
            if (stopped()) return null;
            if (before >= item.target) {
              dataStore.updateBuildingLevel(item.id, before);
              return { changed: false, message: item.name + ": Soll bereits erfüllt" };
            }
            if (before < item.from) throw Error("Ausbaustufe seit Planung verändert");
            const cost = expansionCost(item.category, before, item.target);
            if (!Number.isSafeInteger(cost) || cost <= 0 || cost > item.cost) throw Error("Ausbaupreis nicht bestätigt");
            const quote = await readLevelQuote(item.id, item.target);
            if (quote.cost !== cost) throw Error("Live-Preis weicht vom bestätigten Plan ab: " + item.name);
            if (stopped()) return null;
            const outcome = await executeCreditPurchase({
              cost,
              reserve: fixedReserve,
              budget,
              readCredits: readPurchaseCredits,
              stopped,
              purchase: () => requestLevelPurchase(quote, item.id, item.target),
              verify: async () => {
                const after = liveLevel(await readPurchaseBuilding(item.id), item);
                if (after !== item.target) return false;
                dataStore.updateBuildingLevel(item.id, after);
                return true;
              }
            });
            if (outcome.status === "aborted") return null;
            if (outcome.status === "insufficient") {
              balance = outcome.available;
              state.stopWrite = true;
              return { changed: false, message: "STOPP: Nicht genügend Credits für " + item.name };
            }
            balance = outcome.remaining;
            selected.delete(item.id);
            expanded += item.target - before;
            spent += cost;
            updateSummary();
            return { changed: true, message: item.name + ": Stufe " + item.target + " bestätigt · " + fmt(cost) + " Credits" };
          }
        });
        updateSummary();
        purchaseSummary = (result?.failed ? "Fehler – " : result?.aborted ? "Gestoppt – " : "Fertig – ") + purchaseSummary;
        message = result?.failed ? "Kauf gestoppt. Zustand prüfen und Daten neu laden." : result?.aborted ? "Kauf gestoppt." : "";
        if (!result || result.failed) balance = null;
      } catch (e) {
        balance = null;
        message = e.message;
      } finally {
        busy = false;
        render();
      }
    }
    function bindExpansion(root) {
      const on = (id, fn) => root.querySelector("#" + id)?.addEventListener("change", fn);
      const click = (id, fn) => root.querySelector("#" + id)?.addEventListener("click", fn);
      root.querySelectorAll("[data-exp-mode]").forEach((el) => el.onclick = () => {
        if (disabled()) return;
        mode = el.dataset.expMode;
        type2 = "all";
        status = "all";
        reset();
        render();
      });
      on("exp-center", (e) => {
        if (filterLocked()) return;
        center = e.target.value;
        selected.clear();
        state.page = 0;
        message = "";
        render();
      });
      on("exp-type", (e) => {
        if (filterLocked()) return;
        type2 = e.target.value;
        selected.clear();
        state.page = 0;
        message = "";
        render();
      });
      on("exp-status", (e) => {
        if (filterLocked()) return;
        status = e.target.value;
        selected.clear();
        state.page = 0;
        message = "";
        render();
      });
      on("exp-reserve", (e) => {
        if (disabled()) return;
        try {
          reserve = creditAmount(e.target.value);
        } catch {
          message = "Ungültige Creditreserve.";
        }
        render();
      });
      root.querySelectorAll("[data-exp-default]").forEach((el) => el.onchange = () => {
        if (disabled()) return;
        const id = el.dataset.expDefault, cat = categories(data()).find((c) => c.id === id);
        if (!cat) return;
        const value = el.value === "" ? null : normalizeTarget(Number(el.value), cat.max);
        if (value === null) delete defaults[id];
        else defaults[id] = value;
        GM_setValue(KEY4, { ...defaults });
        render();
      });
      root.querySelectorAll("[data-exp-target]").forEach((el) => el.onchange = () => {
        if (disabled()) return;
        const id = el.dataset.expTarget, s = data().byBuilding.get(id);
        if (!s) return;
        const value = el.value === "" ? null : normalizeTarget(Number(el.value), s.maxLevel);
        manual.set(id, value);
        selected.delete(id);
        render();
      });
      root.querySelectorAll("[data-exp-check]").forEach((el) => el.onchange = () => {
        if (disabled()) return;
        if (el.checked) selected.add(el.dataset.expCheck);
        else selected.delete(el.dataset.expCheck);
        render();
      });
      click("exp-all", () => {
        if (disabled()) return;
        for (const r of rows(data())) if (r.status === "Ausbau möglich") selected.add(r.id);
        render();
      });
      click("exp-none", () => {
        if (disabled()) return;
        selected.clear();
        render();
      });
      click("exp-reset", () => {
        if (disabled()) return;
        reset();
        render();
      });
      root.querySelectorAll("[data-exp-upgrade]").forEach((el) => el.onclick = () => void upgrade(el.dataset.expUpgrade));
      root.querySelectorAll("[data-exp-upgrade-check]").forEach((el) => el.onclick = () => void checkUpgrades([el.dataset.expUpgradeCheck]));
      click("exp-upgrade-check-page", () => void checkUpgrades([...upgradePage]));
      click("exp-balance", readBalance);
      click("exp-execute", execute);
    }
    return { expansionView, bindExpansion };
  }

  // src/core/extension-build-api.js
  var norm = (text) => String(text ?? "").trim().replace(/\s+/g, " ");
  function extensionOfferId(path, buildingId) {
    const id = String(buildingId);
    if (!/^[1-9]\d*$/.test(id) || typeof path !== "string") return null;
    const prefix = "/buildings/" + id + "/extension/credits/", suffix = "?redirect_building_id=" + id;
    if (!path.startsWith(prefix) || !path.endsWith(suffix)) return null;
    const type2 = path.slice(prefix.length, -suffix.length);
    return /^\d+$/.test(type2) && !/[\r\n]/.test(type2) ? type2 : null;
  }
  var labelKey = (text) => norm(text).normalize("NFC").replace(/:\s*$/, "").toLocaleLowerCase("de");
  var LABELS = "td,th,h1,h2,h3,h4,h5,h6,strong,b,span,label,dt,legend,.panel-title,.card-title";
  function hasLabel(scope, name2) {
    if (!scope) return false;
    const target = labelKey(name2);
    const labels2 = [scope, ...scope.querySelectorAll?.(LABELS) ?? []];
    return labels2.some((el) => labelKey(el.textContent) === target || [...el.childNodes ?? []].some((node) => node.nodeType === 3 && labelKey(node.textContent) === target));
  }
  function creditIds(scope, buildingId, origin) {
    const ids = /* @__PURE__ */ new Set();
    for (const a of scope.querySelectorAll?.("a[href]") ?? []) {
      try {
        const u = new URL(a.getAttribute("href"), origin);
        const id = extensionOfferId(u.pathname + u.search, buildingId);
        if (u.origin === origin && !u.hash && !u.username && !u.password && id !== null) ids.add(id);
      } catch {
      }
    }
    return ids;
  }
  function offerContext(a, buildingId, name2, origin, typeId) {
    const row = a.closest?.("tr");
    if (row) {
      const ids = creditIds(row, buildingId, origin);
      return { match: hasLabel(row, name2) && (ids.size === 0 || ids.size === 1 && ids.has(typeId)), context: norm(row.textContent), source: "Tabellenzeile" };
    }
    let el = a.parentElement, context = "";
    for (let depth = 0; el && depth < 6; depth++, el = el.parentElement) {
      if (/^(BODY|HTML|MAIN|TABLE|TBODY|FORM)$/i.test(el.tagName ?? "")) break;
      const text = norm(el.textContent);
      if (text.length > 2e3) break;
      if (text.length > context.length) context = text;
      const ids = creditIds(el, buildingId, origin);
      if (ids.size > 1) break;
      if (ids.size === 1 && ids.has(typeId) && hasLabel(el, name2))
        return { match: true, context: text, source: "Lokaler Erweiterungsblock" };
    }
    return { match: false, context, source: "Kein eindeutiger Erweiterungsblock" };
  }
  function inspectExtensionOffers(doc, buildingId, name2, origin) {
    const offers = [], diagnostics = [];
    let candidateCount = 0, routeCount = 0;
    for (const a of doc.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href");
      if (!String(href ?? "").includes("/extension/")) continue;
      candidateCount++;
      let u;
      try {
        u = new URL(href, origin);
      } catch {
        continue;
      }
      const path = u.pathname + u.search, typeId = extensionOfferId(path, buildingId);
      if (u.origin !== origin || u.username || u.password || u.hash || typeId === null) {
        if (diagnostics.length < 40 && String(href).includes("/extension/credits/"))
          diagnostics.push({ typeId: "?", href: String(href).slice(0, 250), label: norm(a.textContent).slice(0, 100), row: "Kaufpfad abweichend", disabled: false, method: "?", captionMatch: false, source: "Pfadprüfung" });
        continue;
      }
      routeCount++;
      const context = offerContext(a, buildingId, name2, origin, typeId);
      const disabled = a.matches('.disabled,[disabled],[aria-disabled="true"]') || !!a.closest?.('.disabled,[disabled],[aria-disabled="true"]');
      const method = (a.getAttribute("data-method") || "get").toLowerCase();
      let cost = null, priceError = "";
      try {
        cost = parseCreditLinkText(a.textContent);
      } catch (e) {
        priceError = e.message;
      }
      const diagnostic = {
        typeId,
        href: path,
        label: norm(a.textContent).slice(0, 100),
        row: context.context.slice(0, 300),
        disabled,
        method,
        captionMatch: context.match,
        source: context.source,
        priceError
      };
      if (diagnostics.length < 40) diagnostics.push(diagnostic);
      if (!context.match || disabled || method !== "post" || !Number.isSafeInteger(cost) || cost <= 0) continue;
      const counters = [...context.context.matchAll(/\bGebaut\s+(\d+)\s*\/\s*(\d+)\b/gi)];
      const offer = { path, typeId, cost, method: "POST" };
      if (counters.length === 1) {
        const built = Number(counters[0][1]), limit = Number(counters[0][2]);
        if (Number.isSafeInteger(built) && Number.isSafeInteger(limit) && built >= 0 && limit > 0 && built <= limit)
          offer.counter = { built, limit };
      }
      offers.push(offer);
    }
    if (new Set(offers.map((x) => x.typeId)).size !== offers.length)
      return { offers: [], diagnostics, reason: "Mehrdeutige Kaufangebote" };
    const reason = offers.length ? "" : routeCount ? "Kein eindeutig zugeordnetes aktives Credit-Angebot (" + routeCount + " passende Credit-Links gefunden)" : "Keine passenden Credit-Links im HTML (" + candidateCount + " Erweiterungslinks gefunden)";
    return { offers, diagnostics, reason };
  }
  async function readExtensionPage(id) {
    if (!/^[1-9]\d*$/.test(String(id))) throw Error("Ungültige Wachen-ID");
    const path = "/buildings/" + id;
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(3e4), headers: { Accept: "text/html" } });
    const url = new URL(response.url, location.origin);
    if (!response.ok || url.origin !== location.origin || url.pathname !== path) throw Error("Gebäudeseite nicht eindeutig erreichbar");
    return new DOMParser().parseFromString(await response.text(), "text/html");
  }
  async function readExtensionStation(line, station, meta) {
    const raw = await readPurchaseBuilding(line.buildingId);
    assertPurchaseStation(raw, { id: line.buildingId, center: line.center, categoryId: line.category });
    const inventory = extensionInventory(raw.extensions);
    if (!inventory) throw Error("Live-Erweiterungsbestand nicht eindeutig");
    return { raw, inventory };
  }
  function checkExtensionLine(line, station, meta, raw, doc, origin) {
    const inventory = extensionInventory(raw.extensions);
    if (!inventory) return { status: "blocked", reason: "Live-Bestand unklar" };
    const n = inventory.get(line.name) ?? { built: 0, pending: 0 };
    const missing2 = Math.max(0, line.target - n.built - n.pending);
    if (!missing2) return { status: "fulfilled", reason: "Zielbestand bereits erreicht", offers: [] };
    if (missing2 > line.missing) return { status: "blocked", reason: "Bestand seit Planung gesunken – neu planen" };
    const plan = mergeExtensionCart([], [station], [{ name: line.name, target: line.target }], meta, /* @__PURE__ */ new Map([[line.buildingId, raw.extensions]]));
    if (plan.rejected.length || !plan.items.length) return { status: "blocked", reason: plan.rejected[0]?.reason ?? "Nicht planbar" };
    const found = inspectExtensionOffers(doc, line.buildingId, line.name, origin);
    const existing = new Map(raw.extensions.map((x) => [String(x.type_id ?? x.typeKey), x.caption.trim()]));
    const entry = extensionCatalog(meta, line.category).find((e) => e.name === line.name);
    const repeatable = entry?.limit > 1;
    const occupied = n.built + n.pending;
    const diagnostic = found.offers.map((o) => "ID " + o.typeId + (o.counter ? " (" + o.counter.built + "/" + o.counter.limit + ")" : "")).join(", ") || "keine";
    const blocked = (reason) => ({ status: "blocked", reason: reason + " · Bestand " + occupied + " (davon " + n.pending + " im Bau), Ziel " + line.target + ", Angebote: " + diagnostic, diagnostics: found.diagnostics });
    if (!found.offers.length) return blocked(found.reason || "Kein freier Erweiterungsplatz");
    for (const o of found.offers) {
      const c = o.counter;
      if (c && (c.built !== occupied && c.built !== n.built || c.limit < line.target || occupied >= c.limit))
        return blocked("Live-Bauzähler widerspricht API-Bestand oder Zielbestand");
    }
    let offers = found.offers.filter((o) => !existing.has(o.typeId));
    if (!offers.length && repeatable && found.offers.length === 1) {
      const o = found.offers[0], c = o.counter;
      if (existing.get(o.typeId) === line.name && c && c.built === occupied && occupied < c.limit && line.target <= c.limit)
        offers = [{ ...o, reusedGroupRoute: true }];
    }
    if (!offers.length) return blocked("Kein freier, eindeutig zugeordneter Erweiterungsplatz");
    if (!repeatable && offers.length !== missing2) return blocked("Anzahl der eindeutigen Kaufangebote passt nicht zum Zielbestand");
    const maxUnit = plan.items[0].cost / missing2;
    if (!Number.isSafeInteger(maxUnit) || maxUnit <= 0) return blocked("Katalogpreis nicht eindeutig");
    offers = offers.sort((a, b) => Number(a.typeId) - Number(b.typeId)).slice(0, missing2);
    if (offers.some((o) => o.cost > maxUnit)) return blocked("Live-Preis höher als geplant – neu prüfen");
    const deferred = missing2 - offers.length;
    const cost = offers.reduce((sum, o) => sum + o.cost, 0) + deferred * maxUnit;
    if (!Number.isSafeInteger(cost) || cost > line.cost) return blocked("Live-Preis höher als geplant – neu prüfen");
    if (deferred) return {
      status: "partial",
      offers,
      cost,
      deferred,
      reason: "Nächster Kauf möglich; weitere " + deferred + " Bauaufträge erst nach Bestandsprüfung",
      diagnostics: found.diagnostics
    };
    return { status: "ready", offers, cost, diagnostics: found.diagnostics };
  }
  async function requestExtensionPurchase(offer, buildingId, csrf, fetcher = fetch, origin = location.origin) {
    if (offer?.method !== "POST" || extensionOfferId(offer.path, buildingId) !== offer.typeId || typeof offer.typeId !== "string" || !Number.isSafeInteger(offer.cost) || offer.cost <= 0 || typeof csrf !== "string" || !csrf.trim()) throw Error("Nicht zugelassenes Erweiterungsangebot oder CSRF-Token fehlt");
    const response = await fetcher(offer.path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(3e4),
      headers: {
        Accept: "text/html",
        "Content-Type": "application/x-www-form-urlencoded",
        "X-CSRF-Token": csrf
      },
      body: new URLSearchParams({ _method: "post", authenticity_token: csrf }).toString()
    });
    const url = new URL(response.url, origin);
    if (!response.ok || url.origin !== origin || /\/(?:users\/)?sign_in(?:\/|$)/.test(url.pathname))
      throw Error("Erweiterungskauf: HTTP " + response.status + " – Zustand prüfen");
  }

  // src/modules/extension-purchase.js
  function identities(raw) {
    if (!extensionInventory(raw)) return null;
    return new Map(raw.map((e) => [String(e.type_id ?? e.typeKey), e.caption.trim()]));
  }
  function sameExtensionStock(a, b) {
    const x = identities(a), y = identities(b);
    return !!x && !!y && x.size === y.size && [...x].every(([id, name2]) => y.get(id) === name2);
  }
  function confirmedExtension(before, after, offer, name2) {
    const old = identities(before), next = identities(after);
    if (!old || !next || next.size !== old.size + 1 || [...old].some(([id, caption]) => next.get(id) !== caption)) return null;
    const added = [...next].filter(([id]) => !old.has(id));
    if (added.length !== 1 || added[0][1] !== name2) return null;
    if (offer.reusedGroupRoute === true) {
      const c = offer.counter;
      const occupied = [...old.values()].filter((caption) => caption === name2).length;
      if (!c || old.get(offer.typeId) !== name2 || c.built !== occupied || occupied >= c.limit) return null;
    } else if (old.has(offer.typeId) || added[0][0] !== offer.typeId) return null;
    return after.find((e) => String(e.type_id ?? e.typeKey) === added[0][0]) ?? null;
  }
  async function executeExtensionLine({
    line,
    station,
    meta,
    budget,
    reserve,
    stopped,
    readStation,
    readPage,
    checkLine,
    readCredits,
    purchase,
    localStock,
    onConfirmed,
    wait,
    origin
  }) {
    const unitCap = line.cost / line.missing;
    if (!validAmount(unitCap) || unitCap <= 0 || !validAmount(line.missing) || line.missing < 1)
      throw Error("Ungültiger Erweiterungskaufplan");
    let confirmed = 0, spent = 0;
    const finish = (reason, fulfilled = false) => ({ confirmed, spent, reason, fulfilled });
    for (let i = 0; i < line.missing; i++) {
      if (stopped()) return finish("Abgebrochen");
      const { raw } = await readStation(line, station, meta);
      const before = raw.extensions;
      if (!sameExtensionStock(localStock(), before)) throw Error("Erweiterungsbestand seit Datenladung geändert – neu laden");
      if (stopped()) return finish("Abgebrochen");
      const doc = await readPage(line.buildingId);
      if (stopped()) return finish("Abgebrochen");
      const result = checkLine({ ...line, missing: line.missing - confirmed, cost: unitCap * (line.missing - confirmed) }, station, meta, raw, doc, origin);
      if (result.status === "fulfilled") return finish("Zielbestand erreicht", true);
      if (!["ready", "partial"].includes(result.status)) return finish(result.reason || "Kein Kaufangebot");
      const offer = [...result.offers].sort((a, b) => Number(a.typeId) - Number(b.typeId))[0];
      if (!offer || offer.cost > unitCap || spent + offer.cost > line.cost) return finish("Live-Preis höher als freigegeben");
      const csrf = doc.querySelector?.('meta[name="csrf-token"]')?.getAttribute("content");
      if (!csrf) return finish("CSRF-Token fehlt – kein Kauf");
      let verified;
      const out = await executeCreditPurchase({
        cost: offer.cost,
        reserve,
        budget,
        readCredits,
        stopped,
        purchase: () => purchase(offer, line.buildingId, csrf),
        verify: async () => {
          for (let attempt = 0; attempt < 3; attempt++) {
            await wait(500);
            const { raw: after } = await readStation(line, station, meta);
            const fresh = confirmedExtension(before, after.extensions, offer, line.name);
            if (fresh) {
              verified = { fresh, after: after.extensions };
              return true;
            }
            if (!sameExtensionStock(before, after.extensions)) return false;
          }
          return false;
        }
      });
      if (out.status === "aborted") return finish("Abgebrochen");
      if (out.status === "insufficient") return { ...finish("Nicht genügend Credits"), insufficient: true, available: out.available };
      confirmed++;
      spent += offer.cost;
      await onConfirmed({ offer, after: verified.after, fresh: verified.fresh, remaining: out.remaining });
      const inv = extensionInventory(verified.after), n = inv.get(line.name) ?? { built: 0, pending: 0 };
      await wait(200);
      if (n.built + n.pending >= line.target) return finish("Zielbestand erreicht", true);
    }
    return finish("Freigegebene Anzahl bearbeitet");
  }

  // src/ui/views/extension-build.js
  function createExtensionBuildViews({ state, dataStore, actionManager, pageRows, render }) {
    let category = "", center = "all", kind = "all", status = "all", cart = [], cartPage = 0;
    let selected = /* @__PURE__ */ new Set(), targets = /* @__PURE__ */ new Map(), currentData = null, message = "", rejected = [];
    let balance = null, reserve = 0, reading = false, purchaseSummary = "";
    const sections = { cart: true, extensions: true };
    const section = (key2, title) => '<details class="extbuild-section" data-extbuild-section="' + key2 + '" ' + (sections[key2] ? "open" : "") + "><summary>" + esc(title) + "</summary>";
    const locked = () => state.loading || state.writing || state.writeNeedsRefresh || state.pending || actionManager.singleBusy || reading || actionManager.isBlocked?.();
    const search = createSearchFilter(state);
    const disabled = () => locked() ? " disabled" : "";
    const filterLocked = () => filterInteractionLocked(state, actionManager, reading);
    const button = (id, label, off = false) => '<button id="' + id + '" ' + (id === "extbuild-buy" ? 'class="lssstat-bulk-action" ' : "") + (locked() || off ? "disabled" : "") + ">" + esc(label) + "</button>";
    function sync() {
      if (currentData === state.data) return;
      if (currentData && cart.length) message = "Daten aktualisiert – der bisherige Warenkorb wurde aus Sicherheitsgründen geleert.";
      currentData = state.data;
      selected.clear();
      targets.clear();
      cart = [];
      cartPage = 0;
      rejected = [];
      balance = null;
      purchaseSummary = "";
    }
    let catalogSnapshot = null, categoryCache = [];
    const catalogCache = /* @__PURE__ */ new Map();
    function availableCategories(d) {
      if (catalogSnapshot === d) return categoryCache;
      catalogCache.clear();
      catalogSnapshot = d;
      for (const id of new Set(d.stations.map(effectiveBuildingType))) catalogCache.set(id, extensionCatalog(d.buildingMeta, id));
      categoryCache = [...catalogCache].filter(([, entries]) => entries.length).map(([id]) => [id, d.buildingMeta[id].caption ?? id]).sort((a, b) => a[1].localeCompare(b[1], "de"));
      return categoryCache;
    }
    const catalog = () => {
      availableCategories(state.data);
      return catalogCache.get(category) ?? [];
    };
    function filtered() {
      const d = state.data, c = catalog(), entries = kind === "all" ? c : c.filter((e) => e.name === kind);
      if (!category) return [];
      return search(d.stations.filter((s) => effectiveBuildingType(s) === category && (center === "all" || s.center === center))).map((s) => ({ s, inventory: extensionInventory(d.rawExtensionsByBuilding?.get(s.id)) })).filter((r) => status === "all" || entries.some((e) => matchesExtensionStatus(e, r.inventory, status))).sort((a, b) => a.s.name.localeCompare(b.s.name, "de", { numeric: true }));
    }
    function cleanSelection(rows) {
      const valid = new Set(rows.filter((r) => r.inventory !== null).map((r) => r.s.id));
      selected = new Set([...selected].filter((id) => valid.has(id)));
      return valid;
    }
    function extensionBuildView() {
      sync();
      const d = state.data, categories = availableCategories(d);
      if (category && !categories.some(([id]) => id === category)) {
        category = "";
        kind = "all";
        selected.clear();
        targets.clear();
      }
      const c = catalog(), rows = filtered(), valid = cleanSelection(rows), { items, pageCtl } = pageRows(rows);
      const focus = kind === "all" ? c : c.filter((e) => e.name === kind);
      const total = cart.reduce((n, x) => n + x.cost, 0), count = cart.reduce((n, x) => n + x.missing, 0);
      const groupMap = /* @__PURE__ */ new Map();
      for (const x of cart) {
        const key2 = JSON.stringify([x.category, x.name]), g = groupMap.get(key2) ?? { key: key2, name: x.name, category: x.category, count: 0, cost: 0, stations: 0 };
        g.count += x.missing;
        g.cost += x.cost;
        g.stations++;
        groupMap.set(key2, g);
      }
      const groups = [...groupMap.values()];
      const pages = Math.max(1, Math.ceil(cart.length / 100));
      cartPage = Math.max(0, Math.min(cartPage, pages - 1));
      const opts = category ? c.map((e) => [e.name, e.name]) : [];
      return '<div class="toolbar">' + centerFilter("extbuild-center", center, d.centers, filterLocked()) + filterSelect("extbuild-category", BUILDING_TYPE_FILTER_LABEL, category, [["", "Bitte auswählen"], ...categories], filterLocked()) + extensionKindFilter("extbuild-kind", kind, opts, Boolean(category), filterLocked()) + filterSelect("extbuild-status", "Erweiterungsstatus", status, [["all", "Alle"], ["missing", "Nicht gebaut"], ["pending", "Im Bau"], ["built", "Fertiggestellt"]], filterLocked()) + "</div>" + (message ? '<div class="notice">' + esc(message) + "</div>" : "") + '<div class="toolbar lssstat-extension-purchase-bar">' + button("extbuild-balance", "Creditbestand abrufen") + " Credits: <b>" + esc(balance === null ? "Unbekannt" : fmt(balance)) + '</b> <label>Creditreserve: <input id="extbuild-reserve" type="number" min="0" step="1" value="' + reserve + '" ' + disabled() + "></label>" + button("extbuild-buy", "Bauaufträge starten", !cart.length) + (purchaseSummary ? ' <span class="lssstat-purchase-summary" role="status">' + esc(purchaseSummary) + "</span>" : "") + "</div>" + (balance !== null ? '<div class="notice">' + (canAfford(balance, total, reserve) ? "Creditbestand reicht für den geschätzten Warenkorb." : "Nicht genügend Credits einschließlich Reserve.") + "</div>" : "") + section("cart", "Warenkorb (" + fmt(count) + " Bauaufträge)") + '<div class="toolbar">' + button("extbuild-clear", "Warenkorb leeren", !cart.length) + "</div>" + table([["Gebäudetyp"], ["Erweiterung"], ["Wachen", true], ["Aufträge", true], ["Bis zu Credits", true], ["Aktion"]], groups.map((g) => "<tr><td>" + esc(d.buildingMeta[g.category]?.caption ?? g.category) + "</td><td>" + esc(g.name) + '</td><td class="num">' + fmt(g.stations) + '</td><td class="num">' + fmt(g.count) + '</td><td class="num">' + fmt(g.cost) + '</td><td><button data-extbuild-remove-group="' + esc(g.key) + '" ' + disabled() + ">Entfernen</button></td></tr>").join("")) + (cart.length ? "<details><summary>Einzelaufträge (" + fmt(cart.length) + ")</summary>" + table([["Wache"], ["Erweiterung"], ["Soll", true], ["Fehlend", true], ["Aktion"]], cart.slice(cartPage * 100, (cartPage + 1) * 100).map((x, i) => "<tr><td>" + hrefB({ id: x.buildingId, name: x.buildingName }) + "</td><td>" + esc(x.name) + '</td><td class="num">' + fmt(x.target) + '</td><td class="num">' + fmt(x.missing) + '</td><td><button data-extbuild-remove="' + (cartPage * 100 + i) + '" ' + disabled() + ">Entfernen</button></td></tr>").join("")) + '<div class="toolbar">' + button("extbuild-prev", "Zurück", cartPage === 0) + " Seite " + (cartPage + 1) + " / " + pages + " " + button("extbuild-next", "Weiter", cartPage + 1 >= pages) + "</div></details>" : "") + '<div class="notice">Geschätzte Gesamtkosten: <b>bis zu ' + fmt(total) + " Credits</b></div></details>" + section("extensions", "Erweiterungen auswählen") + (!category ? "<p>Bitte zuerst einen Gebäudetyp auswählen.</p>" : table([["Erweiterung"], ["Credits je Auftrag", true], ["Zielbestand"]], c.map((e) => {
        const price = e.costMax === null ? "Unbekannt" : e.costMin === e.costMax ? fmt(e.costMax) : fmt(e.costMin) + " – " + fmt(e.costMax);
        const value = targets.get(e.name) ?? 0, off = locked() || e.costMax === null ? "disabled" : "";
        const control = e.limit === 1 ? '<input data-extbuild-target="' + esc(e.name) + '" type="checkbox" ' + (value ? "checked " : "") + off + ">" : '<select data-extbuild-target="' + esc(e.name) + '" ' + off + ">" + Array.from({ length: e.limit + 1 }, (_, i) => '<option value="' + i + '" ' + (i === value ? "selected" : "") + ">" + i + "</option>").join("") + "</select>";
        return "<tr><td>" + esc(e.name) + (e.requiresLiveCheck ? ' <span class="muted">(Voraussetzungen)</span>' : "") + '</td><td class="num">' + price + "</td><td>" + control + "</td></tr>";
      }).join(""))) + (rejected.length ? "<details><summary>" + fmt(rejected.length) + " Wachen nicht hinzugefügt</summary>" + rejected.slice(0, 100).map((x) => "<div>" + esc(d.byBuilding.get(x.buildingId)?.name ?? x.buildingId) + ": " + esc(x.reason) + "</div>").join("") + (rejected.length > 100 ? "<div>Weitere " + fmt(rejected.length - 100) + " Konflikte</div>" : "") + "</details>" : "") + '</details><h3>Wachen auswählen</h3><div class="toolbar">' + button("extbuild-all", "Alle gefilterten bearbeitbaren Wachen auswählen", !valid.size) + button("extbuild-none", "Auswahl aufheben", !selected.size) + button("extbuild-add", "Zum Warenkorb hinzufügen", !selected.size || ![...targets.values()].some((n) => n > 0)) + " <b>" + fmt(selected.size) + " / " + fmt(rows.length) + " Wachen ausgewählt</b></div>" + table([[""], ["Wache"], ["Leitstellenbereich"], ["Erweiterungsbestand"]], items.map(({ s, inventory }) => {
        const text = inventory === null ? "Daten unklar" : focus.map((e) => {
          const n = extensionStatus(e, inventory);
          return esc(e.name) + ": " + fmt(n.built) + " fertig / " + fmt(n.pending) + " im Bau / " + fmt(n.missing) + " fehlend";
        }).join("<br>");
        return '<tr><td><input data-extbuild-station="' + esc(s.id) + '" type="checkbox" ' + (selected.has(s.id) ? "checked " : "") + (locked() || inventory === null ? "disabled" : "") + "></td><td>" + hrefB(s) + "</td><td>" + esc(d.centerById.get(s.center)?.name ?? s.center) + "</td><td><details><summary>" + (inventory === null ? "Daten unklar" : fmt(s.extBought) + " vorhanden") + "</summary>" + text + "</details></td></tr>";
      }).join("")) + pageCtl;
    }
    async function buyCart() {
      if (locked() || !cart.length || !dataStore) return;
      const d = state.data, lines = cart.map((x) => ({ ...x })), fixedReserve = reserve;
      const total = lines.reduce((n, x) => n + x.cost, 0), count = lines.reduce((n, x) => n + x.missing, 0);
      if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(count) || count <= 0) return;
      const stationCount = new Set(lines.map((x) => x.buildingId)).size;
      if (!window.confirm(fmt(count) + " Bauaufträge an " + fmt(stationCount) + " Wachen starten? Maximal " + fmt(total) + " Credits, Reserve " + fmt(fixedReserve) + " Credits. Nur fehlende Erweiterungen werden mit Credits gekauft. Nicht verfügbare Angebote bleiben im Warenkorb. Folgeaufträge werden einzeln neu geprüft. Fortfahren?")) return;
      const budget = { remaining: 0 };
      let initialized = false, bought = 0, spent = 0;
      function summary() {
        purchaseSummary = fmt(bought) + " / " + fmt(count) + " Bauaufträge bestätigt · " + fmt(spent) + " Credits";
        if (state.batchProgress?.label === "Erweiterungen bauen") state.batchProgress.detail = purchaseSummary;
      }
      function removeConfirmed(line) {
        const unit = line.cost / line.missing;
        cart = cart.flatMap((x) => {
          if (x.buildingId !== line.buildingId || x.name !== line.name) return [x];
          return x.missing <= 1 ? [] : [{ ...x, missing: x.missing - 1, cost: (x.missing - 1) * unit }];
        });
      }
      const result = await actionManager.runBatch({
        items: lines,
        label: "Erweiterungen bauen",
        onStart: () => {
          message = "";
          state.batchProgress.unit = "Warenkorbpositionen";
          summary();
        },
        execute: async (line, stopped) => {
          if (!initialized) {
            balance = await readPurchaseCredits();
            budget.remaining = balance;
            initialized = true;
            if (stopped()) return null;
            if (!canAfford(balance, total, fixedReserve)) {
              state.stopWrite = true;
              return { changed: false, message: "STOPP: Nicht genügend Credits für den gesamten Warenkorb einschließlich Reserve" };
            }
          }
          if (stopped()) return null;
          if (state.data !== d) throw Error("Datenstand geändert – neu laden");
          const station = d.byBuilding.get(line.buildingId);
          if (!station) throw Error("Wache nicht mehr vorhanden");
          const out = await executeExtensionLine({
            line,
            station,
            meta: d.buildingMeta,
            budget,
            reserve: fixedReserve,
            stopped,
            readStation: readExtensionStation,
            readPage: readExtensionPage,
            checkLine: checkExtensionLine,
            readCredits: readPurchaseCredits,
            purchase: requestExtensionPurchase,
            localStock: () => d.rawExtensionsByBuilding.get(line.buildingId),
            onConfirmed: ({ offer, after, fresh, remaining }) => {
              dataStore.addPurchasedExtension(line.buildingId, fresh, after);
              bought++;
              spent += offer.cost;
              balance = remaining;
              removeConfirmed(line);
              summary();
              state.writeLog.push(line.buildingName + ": " + line.name + " – Bau gestartet und bestätigt · " + fmt(offer.cost) + " Credits");
              render();
            },
            wait: sleep,
            origin: location.origin
          });
          if (out.insufficient) {
            balance = out.available;
            state.stopWrite = true;
          }
          if (out.fulfilled) cart = cart.filter((x) => x.buildingId !== line.buildingId || x.name !== line.name);
          if (stopped() && !out.confirmed && !out.insufficient) return null;
          summary();
          return { changed: out.confirmed > 0, message: line.buildingName + ": " + line.name + " – " + out.reason };
        },
        onError: (e, line) => {
          balance = null;
          state.writeLog.push("FEHLER " + (line?.buildingName ?? "Ausführung") + ": " + e.message);
        },
        onFinish: ({ failed, aborted }) => {
          summary();
          purchaseSummary = (failed ? "Fehler – " : aborted ? "Abgebrochen – " : "Fertig – ") + purchaseSummary;
          message = failed ? "Kauf gestoppt. Zustand prüfen und Daten neu laden." : aborted ? "Kauf gestoppt. Nicht bestätigte Positionen bleiben im Warenkorb." : "Bearbeitung abgeschlossen. Nicht ausführbare Bauaufträge bleiben im Warenkorb.";
          state.writeLog.push(purchaseSummary);
        }
      });
      if (!result) {
        message = "Andere Aktion läuft oder Daten müssen aktualisiert werden.";
        render();
      }
    }
    function bindExtensionBuild(root) {
      root.querySelectorAll("[data-extbuild-section]").forEach((el) => {
        const summary = el.firstElementChild;
        summary.addEventListener("click", (event) => {
          event.preventDefault();
          sections[el.dataset.extbuildSection] = !el.open;
          el.open = sections[el.dataset.extbuildSection];
        });
      });
      const on = (id, fn, event = "click") => root.querySelector("#" + id)?.addEventListener(event, (e) => {
        if (!locked()) fn(e.target);
      });
      const onFilter = (id, fn) => root.querySelector("#" + id)?.addEventListener("change", (e) => {
        if (!filterLocked()) fn(e.target);
      });
      const reset = () => {
        selected.clear();
        state.page = 0;
        render();
      };
      onFilter("extbuild-center", (el) => {
        center = el.value;
        reset();
      });
      onFilter("extbuild-category", (el) => {
        category = el.value;
        kind = "all";
        targets.clear();
        reset();
      });
      onFilter("extbuild-kind", (el) => {
        if (!category || el.value !== "all" && !catalog().some((e) => e.name === el.value)) return;
        kind = el.value;
        reset();
      });
      onFilter("extbuild-status", (el) => {
        status = el.value;
        reset();
      });
      on("extbuild-all", () => {
        selected = new Set(filtered().filter((r) => r.inventory !== null).map((r) => r.s.id));
        render();
      });
      on("extbuild-none", () => {
        selected.clear();
        render();
      });
      root.querySelectorAll("[data-extbuild-station]").forEach((el) => el.onchange = () => {
        if (locked()) return;
        const id = el.dataset.extbuildStation;
        if (el.checked) selected.add(id);
        else selected.delete(id);
        render();
      });
      root.querySelectorAll("[data-extbuild-target]").forEach((el) => el.onchange = () => {
        if (locked()) return;
        targets.set(el.dataset.extbuildTarget, el.type === "checkbox" ? Number(el.checked) : Number(el.value));
        render();
      });
      on("extbuild-add", () => {
        const rows = filtered();
        cleanSelection(rows);
        const stations = rows.filter((r) => selected.has(r.s.id)).map((r) => r.s);
        const selections = [...targets].filter(([, n]) => n > 0).map(([name2, target]) => ({ name: name2, target }));
        try {
          const r = mergeExtensionCart(cart, stations, selections, state.data.buildingMeta, state.data.rawExtensionsByBuilding);
          cart = r.items;
          rejected = r.rejected;
          message = fmt(r.count) + " Bauaufträge im Warenkorb.";
          cartPage = 0;
        } catch (e) {
          message = e.message;
        }
        render();
      });
      on("extbuild-clear", () => {
        cart = [];
        rejected = [];
        cartPage = 0;
        message = "Warenkorb geleert.";
        render();
      });
      root.querySelectorAll("[data-extbuild-remove-group]").forEach((el) => el.onclick = () => {
        if (locked()) return;
        cart = cart.filter((x) => JSON.stringify([x.category, x.name]) !== el.dataset.extbuildRemoveGroup);
        render();
      });
      root.querySelectorAll("[data-extbuild-remove]").forEach((el) => el.onclick = () => {
        if (locked()) return;
        cart = cart.filter((_, i) => i !== Number(el.dataset.extbuildRemove));
        render();
      });
      on("extbuild-prev", () => {
        cartPage--;
        render();
      });
      on("extbuild-next", () => {
        cartPage++;
        render();
      });
      on("extbuild-reserve", (el) => {
        try {
          reserve = creditAmount(el.value);
        } catch {
          message = "Ungültige Creditreserve.";
        }
        render();
      }, "change");
      on("extbuild-buy", () => void buyCart());
      on("extbuild-balance", async () => {
        reading = true;
        render();
        try {
          balance = await readPurchaseCredits();
          message = "Creditbestand abgerufen.";
        } catch (e) {
          balance = null;
          message = e.message;
        } finally {
          reading = false;
          render();
        }
      });
    }
    return { extensionBuildView, bindExtensionBuild };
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
      for (const [key2, label, options] of entries) {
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
        select.value = stationFilters[key2];
        select.addEventListener("change", () => {
          stationFilters[key2] = select.value;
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
          const key2 = "family:" + g.key;
          const open = state.openE.has(key2);
          body += `
         <tr class="subrow">
             <td class="indent">
                 <button
class="linkbtn"
data-expand="${esc(key2)}"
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
          for (const [key2, label] of [
            ["normal", "normal"],
            ["small", "Kleinwache"]
          ]) {
            const part = stations.filter(
              (s) => s.small === (key2 === "small")
            );
            body += `
                                <tr class="subrow">
                                    <td class="indent">
                                        ↳ ${esc(label)}
                                    </td>

                                    ${cells(r[key2], part)}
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
      for (const key2 of ["title", "count", "changed", "skipped", "errors", "unit", "eta", "detail"]) {
        const el = $(`#lssstat-batch-${key2}`);
        if (el && el.textContent !== view[key2]) el.textContent = view[key2];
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

  // src/core/datastore.js
  function addToIndex(index, key2, value) {
    if (!index.has(key2)) index.set(key2, []);
    index.get(key2).push(value);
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
        const key2 = `${familyKey}::${typeId}::${typeKey}`;
        if (seen.has(key2)) continue;
        seen.add(key2);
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
        if (!extensions.has(key2)) {
          extensions.set(key2, {
            key: key2,
            caption,
            org,
            familyKey,
            familyName,
            typeId,
            typeKey,
            sites: []
          });
        }
        const ex = extensions.get(key2);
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
        const key2 = st.familyKey + "::" + st.typeId + "::" + typeKey;
        let ex = data.extensions.find((e) => e.key === key2);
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
            key: key2,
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
      // Aktualisiert den vollständigen Personalbestand atomar, ohne das
      // Datenobjekt (und damit einen laufenden Zuweisungsplan) auszutauschen.
      refreshPersonnelCounts(buildings) {
        if (!Array.isArray(buildings) || !data) throw Error("Gebäudeliste fehlt");
        const records = /* @__PURE__ */ new Map();
        for (const b of buildings) {
          const id = String(b?.id ?? "");
          if (!/^[1-9]\d*$/.test(id) || records.has(id)) throw Error("Gebäudeliste nicht eindeutig");
          records.set(id, b);
        }
        const updates = [];
        for (const st of data.stations) {
          const b = records.get(st.id);
          if (!b || String(b.building_type) !== st.typeId) throw Error("Gebäudebestand hat sich geändert (Daten neu laden)");
          if (b.personal_count == null && !st.personal) continue;
          const count = b.personal_count;
          if (!Number.isSafeInteger(count) || count < 0) throw Error("Personalbestand nicht eindeutig");
          const part = data.familyByKey.get(st.familyKey)?.[st.small ? "small" : "normal"];
          if (!part) throw Error("Gebäudeindex nicht eindeutig");
          if (count !== st.personal) updates.push({ st, part, count });
        }
        for (const { st, part, count } of updates) {
          part.personal += count - st.personal;
          st.personal = count;
        }
        if (updates.length) revision++;
        return updates.length;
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
    const { personnelAssignmentView, bindPersonnelAssignment } = management?.createPersonnelAssignmentViews({
      state,
      pageRows,
      render,
      dataRevision: () => dataStore.revision,
      refreshPersonnelCounts: async (shouldStop = () => false) => {
        const before = dataStore.data;
        const controller = new AbortController();
        const buildings = await allPages("buildings", controller.signal, () => {
          if (shouldStop()) controller.abort();
        });
        if (shouldStop()) throw Error("Abgebrochen");
        if (dataStore.data !== before) throw Error("Datenbestand geändert");
        return dataStore.refreshPersonnelCounts(buildings);
      }
    }) ?? {};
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
      fitToolbarSelects(content);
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
  var styles_default = `
 #lssstat-launcher {
   display:block!important;
   position:static!important;
   padding:15px!important;
   margin:0!important;
   background:transparent!important;
   color:white!important;
   border:0!important;
   box-shadow:none!important;
   font:14px system-ui!important;
   cursor:pointer!important;
 }

 #lssstat-launcher:hover {
   background:#0002!important;
 }

 #lssstat-nav-item.lssstat-fallback {
   position:fixed!important;
   left:18px!important;
   bottom:18px!important;
   z-index:2147483600!important;
   background:#b8242e!important;
   border-radius:9px!important;
   list-style:none!important;
 }

 #lssstat-root {
   --bg:#14181e;
   --panel:#202630;
   --alt:#252c36;
   --head:#363f4b;
   --text:#f0f3f6;
   --muted:#afbac7;
   --line:#414955;
   --input:#292f39;
   --link:#ffa0a5;
   --hover:#343d49;
   --notice:#262d37;
   --red:#b8242e;

   position:fixed!important;
   inset:3vh 3vw!important;
   z-index:2147483601!important;
   display:none;
   flex-direction:column!important;
   overflow:hidden!important;
   border-radius:14px!important;
   border:1px solid var(--line)!important;
   background:var(--bg)!important;
   color:var(--text)!important;
   font:16px/1.5 system-ui,sans-serif!important;
   box-shadow:0 20px 70px #000b!important;
   color-scheme:dark!important;
 }

 #lssstat-root[data-theme=light] {
   --bg:#f3f5f8;
   --panel:#fff;
   --alt:#f5f7fa;
   --head:#e5e9ee;
   --text:#202631;
   --muted:#64717e;
   --line:#d3dbe5;
   --input:#fff;
   --link:#a6212e;
   --hover:#e9edf2;
   --notice:#e8edf3;
   color-scheme:light!important;
 }

 #lssstat-root * {
   box-sizing:border-box!important;
 }

 #lssstat-root header {
   display:flex!important;
   align-items:center!important;
   justify-content:space-between!important;
   gap:10px!important;
   flex-wrap:wrap!important;
   padding:12px 18px!important;
   background:linear-gradient(
     100deg,#b8242e,#751722
   )!important;
   color:white!important;
 }

 #lssstat-root h2 {
   font:700 21px system-ui!important;
   color:white!important;
   margin:0!important;
 }

 #lssstat-root h3 {
   font-size:21px!important;
   color:var(--text)!important;
   margin:15px 0 10px!important;
 }

 #lssstat-root button,
 #lssstat-root input,
 #lssstat-root select {
   font:inherit!important;
   min-height:34px!important;
   border:1px solid var(--line)!important;
   border-radius:7px!important;
   padding:7px 10px!important;
   background:var(--input)!important;
   color:var(--text)!important;
 }

 #lssstat-root button {
   cursor:pointer!important;
   font-weight:600!important;
 }
 #lssstat-root button.lssstat-detail-btn {
    min-height: 26px !important;
    padding: 3px 9px !important;
    margin-left: 12px !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    color: var(--muted) !important;
    background: var(--panel) !important;
    border: 1px solid var(--line) !important;
}

#lssstat-root button.lssstat-detail-btn:hover {
    color: var(--text) !important;
    border-color: var(--link) !important;
}

  /* ==========================================
     STATUSBUTTONS – AKTIV / INAKTIV
     ========================================== */

  #lssstat-root button.lssstat-status-active {
    background: rgba(63, 142, 106, 0.18) !important;
    border: 1px solid rgba(95, 170, 130, 0.48) !important;
    color: #91d5aa !important;
    font-weight: 600 !important;
    min-width: 92px !important;
    transition: background .15s ease, border-color .15s ease !important;
  }

  #lssstat-root button.lssstat-status-inactive {
    background: rgba(184, 91, 94, 0.18) !important;
    border: 1px solid rgba(200, 110, 115, 0.48) !important;
    color: #eba0a4 !important;
    font-weight: 600 !important;
    min-width: 92px !important;
    transition: background .15s ease, border-color .15s ease !important;
  }

  #lssstat-root button.lssstat-status-active:hover:not(:disabled) {
    background: rgba(63, 142, 106, 0.30) !important;
    border-color: #73b791 !important;
  }

  #lssstat-root button.lssstat-status-inactive:hover:not(:disabled) {
    background: rgba(184, 91, 94, 0.30) !important;
    border-color: #d18b90 !important;
  }

  /* Angepasste Farben für den Light Mode */

  #lssstat-root[data-theme=light] button.lssstat-status-active {
    background: #e1f1e7 !important;
    border-color: #a5cbb3 !important;
    color: #276b46 !important;
  }

  #lssstat-root[data-theme=light] button.lssstat-status-inactive {
    background: #f8e6e7 !important;
    border-color: #dbafb2 !important;
    color: #97454c !important;
  }


 #lssstat-root button:disabled {
   opacity:.42!important;
   cursor:default!important;
 }

 #lssstat-root button:hover:not(:disabled) {
   border-color:#df6870!important;
   background:var(--hover)!important;
 }

 #lssstat-root button.primary,
 #lssstat-root .tabs button.active {
   background:var(--red)!important;
   border-color:#e45760!important;
   color:white!important;
 }

 #lssstat-root .toolbar,
 #lssstat-root .tabs {
   display:flex!important;
   gap:8px!important;
   flex-wrap:wrap!important;
   align-items:center!important;
   padding:10px 17px!important;
   background:var(--panel)!important;
   border-bottom:1px solid var(--line)!important;
 }

 /* Geschlossene Filterbreite folgt dem ausgewählten Eintrag, nicht dem längsten Menüpunkt. */
 #lssstat-root .toolbar label {
   min-width:0!important;
   max-width:100%!important;
 }
 #lssstat-root .toolbar select:not([multiple]) {
   field-sizing:content!important;
   width:auto!important;
   min-width:4.5rem!important;
   max-width:min(100%,30rem)!important;
   text-overflow:ellipsis!important;
 }
 #lssstat-root .toolbar select:disabled {
   opacity:.55!important;
   cursor:default!important;
 }

 /* Zentraler Fortschritt für bestätigte Massenaktionen */
 #lssstat-root #lssstat-batch-progress {
   flex:1 1 270px;
   max-width:540px;
   min-width:0;
   display:grid;
   gap:3px;
   font-size:12px;
   line-height:1.35;
   color:var(--text);
   --batch-color:#d5a848;
   --batch-ok:#91d5aa;
   --batch-error:#ee858b;
 }
 #lssstat-root #lssstat-batch-progress[hidden],
 #lssstat-root #lssstat-progress[hidden] {display:none!important;}
 #lssstat-root[data-theme=light] #lssstat-batch-progress {
   --batch-ok:#247344;
   --batch-error:#ad2632;
 }
 #lssstat-root #lssstat-batch-progress[data-phase="done"] {--batch-color:var(--batch-ok);}
 #lssstat-root #lssstat-batch-progress[data-phase="error"] {--batch-color:var(--batch-error);}
 #lssstat-root #lssstat-batch-progress[data-phase="preparing"],
 #lssstat-root #lssstat-batch-progress[data-phase="aborted"] {--batch-color:var(--muted);}
 #lssstat-root .batch-progress-head {
   display:flex;
   justify-content:space-between;
   align-items:baseline;
   flex-wrap:wrap;
   gap:2px 10px;
   font-weight:600;
 }
 #lssstat-root #lssstat-batch-count {white-space:nowrap;font-variant-numeric:tabular-nums;}
 #lssstat-root #lssstat-batch-bar {
   appearance:none;
   display:block;
   width:100%;
   height:7px;
   border:0;
   border-radius:999px;
   overflow:hidden;
   background:var(--line);
   color:var(--batch-color);
 }
 #lssstat-root #lssstat-batch-bar::-webkit-progress-bar {background:var(--line);}
 #lssstat-root #lssstat-batch-bar::-webkit-progress-value {background:var(--batch-color);border-radius:999px;}
 #lssstat-root #lssstat-batch-bar::-moz-progress-bar {background:var(--batch-color);border-radius:999px;}
 #lssstat-root .batch-progress-details {display:flex;flex-wrap:wrap;gap:2px 10px;color:var(--muted);}
 #lssstat-root #lssstat-batch-changed {color:var(--batch-ok);}
 #lssstat-root #lssstat-batch-progress[data-phase="error"] #lssstat-batch-errors {color:var(--batch-error);}

 #lssstat-root .body {
   flex:1!important;
   min-height:0!important;
   overflow:auto!important;
   padding:16px 18px!important;
   background:var(--bg)!important;
   color:var(--text)!important;
 }

 #lssstat-root .notice {
   padding:10px 13px!important;
   background:var(--notice)!important;
   color:var(--text)!important;
   border:1px solid var(--line)!important;
   border-radius:8px!important;
   margin:0 0 12px!important;
   font-size:16px!important;
 }

 #lssstat-root .error {
   border-color:#d24f5b!important;
 }

 #lssstat-root .muted {
   color:var(--muted)!important;
 }

 #lssstat-root .metrics {
   display:grid!important;
   grid-template-columns:
     repeat(auto-fit,minmax(175px,1fr))!important;
   gap:12px!important;
   margin:12px 0 20px!important;
 }

 #lssstat-root .metric,
 #lssstat-root .chart {
   background:var(--panel)!important;
   color:var(--text)!important;
   border:1px solid var(--line)!important;
   border-radius:11px!important;
   padding:15px!important;
 }

 #lssstat-root .metric strong {
   display:block!important;
   font-size:29px!important;
   color:var(--text)!important;
 }

 #lssstat-root .tablebox {
   width:100%!important;
   overflow-x:auto!important;
   border:1px solid var(--line)!important;
   border-radius:9px!important;
 }

 #lssstat-root table {
   width:100%!important;
   border-collapse:collapse!important;
   table-layout:fixed!important;
   color:var(--text)!important;
   background:var(--panel)!important;
 }

 #lssstat-root th,
 #lssstat-root td {
   padding:9px 12px!important;
   border-bottom:1px solid var(--line)!important;
   color:var(--text)!important;
   vertical-align:top!important;
   font-size:18px!important;
   overflow-wrap:anywhere!important;
 }

 #lssstat-root th {
   background:var(--head)!important;
   text-align:left!important;
 }

 #lssstat-root tr:nth-child(even) td {
   background:var(--alt)!important;
 }

 #lssstat-root tr:hover td {
   background:var(--hover)!important;
 }

 #lssstat-root .num {
   text-align:right!important;
   white-space:nowrap!important;
   font-variant-numeric:tabular-nums!important;
 }

 #lssstat-root .linkbtn {
   border:0!important;
   min-height:0!important;
   padding:0!important;
   background:transparent!important;
   color:var(--link)!important;
   font-size:18px!important;
   text-decoration:underline!important;
 }

 #lssstat-root a,
 #lssstat-root summary {
   color:var(--link)!important;
   cursor:pointer!important;
 }

 #lssstat-root .subrow td {
   font-size:18px!important;
   color:var(--muted)!important;
 }

 #lssstat-root .indent {
   padding-left:30px!important;
 }

 #lssstat-root .pager {
   display:flex!important;
   gap:12px!important;
   align-items:center!important;
   justify-content:center!important;
   margin:15px!important;
 }

 #lssstat-root .charts {
   display:grid!important;
   grid-template-columns:
     repeat(auto-fit,minmax(410px,1fr))!important;
   gap:14px!important;
   margin:15px 0!important;
 }

 #lssstat-root .chartrow {
   display:flex!important;
   gap:16px!important;
   align-items:center!important;
   flex-wrap:wrap!important;
 }

 #lssstat-root .legend {
   flex:1!important;
   min-width:170px!important;
   max-height:300px!important;
   overflow:auto!important;
 }

 #lssstat-root .legenditem {
   display:flex!important;
   gap:8px!important;
   align-items:flex-start!important;
   margin:5px 0!important;
   font-size:14px!important;
   cursor:pointer!important;
   padding:3px!important;
   border-radius:5px!important;
 }

 #lssstat-root .legenditem.active {
   background:var(--hover)!important;
   font-weight:700!important;
 }

 #lssstat-root .swatch {
   width:11px!important;
   height:11px!important;
   min-width:11px!important;
   margin-top:5px!important;
   border-radius:3px!important;
 }

 #lssstat-root .pie {
   width:220px!important;
   height:220px!important;
   flex:none!important;
   overflow:visible!important;
 }

 #lssstat-root .pie-segment {
   cursor:pointer!important;
   transition:transform .12s ease,
     opacity .12s ease!important;
   transform-box:fill-box!important;
   transform-origin:center!important;
 }

 #lssstat-root .pie-segment.active {
   transform:scale(1.035)!important;
   filter:brightness(1.16)!important;
   stroke:var(--panel)!important;
   stroke-width:2px!important;
 }

 /* ==========================================
   AUSBAUSTUFEN
   ========================================== */

#lssstat-root .level-info {
    min-width: 65px !important;
    max-width: 120px !important;
}

#lssstat-root .level-text {
    font-size: 15px !important;
    font-weight: 600 !important;
    white-space: nowrap !important;
}

#lssstat-root .level-track {
    width: 100% !important;
    height: 6px !important;
    margin-top: 5px !important;
    background: var(--line) !important;
    border-radius: 4px !important;
    overflow: hidden !important;
}

#lssstat-root .level-fill {
    height: 100% !important;
    background: var(--red) !important;
    border-radius: 4px !important;
}

#lssstat-root .level-fill.complete {
    background: #47986c !important;
}
 /* ==========================================
   PERSONALVERWALTUNG
   ========================================== */

#lssstat-root .personnel-defaults {
    border: 1px solid var(--line) !important;
    background: var(--panel) !important;
    border-radius: 9px !important;
    padding: 12px 15px !important;
    margin: 12px 0 !important;
}

#lssstat-root .personnel-defaults summary {
    font-size: 16px !important;
    font-weight: 600 !important;
    cursor: pointer !important;
    user-select: none !important;
}

#lssstat-root .personnel-defaults-content {
    margin-top: 15px !important;
}

#lssstat-root .personnel-defaults-table {
    max-width: 700px !important;
}

#lssstat-root .personnel-defaults-table td {
    vertical-align: middle !important;
    padding: 6px 12px !important;
    font-size: 16px !important;
}

#lssstat-root .personnel-defaults-table input {
    width: 110px !important;
}

#lssstat-root .personnel-defaults-footer {
    display: flex !important;
    align-items: center !important;
    flex-wrap: wrap !important;
    gap: 12px !important;
    margin-top: 12px !important;
}

#lssstat-root .lssstat-personnel-table {
    min-width: 1100px !important;
}

#lssstat-root .lssstat-personnel-table td {
    vertical-align: middle !important;
}

#lssstat-root .lssstat-personnel-table .actions {
    flex-wrap: wrap !important;
}

#lssstat-root .lssstat-personnel-table .actions button {
    font-size: 14px !important;
    padding: 5px 9px !important;
}

 #lssstat-root .chart-focus {
   margin-top:10px!important;
   min-height:25px!important;
   font-size:14px!important;
   color:var(--text)!important;
 }

 #lssstat-root .stat {
   display:inline-block!important;
   padding:3px 7px!important;
   background:var(--head)!important;
   color:var(--text)!important;
   border-radius:5px!important;
   font-size:18px!important;
 }

 #lssstat-root .actionline {
   display:flex!important;
   gap:8px!important;
   align-items:center!important;
   flex-wrap:wrap!important;
 }

 #lssstat-root .danger {
   border-color:#a82d39!important;
   color:#f08088!important;
 }

 #lssstat-root .actions {
    display: flex !important;
    gap: 8px !important;
    align-items: center !important;
    flex-wrap: nowrap !important;
}

 #lssstat-root .confirmbox {
   border:2px solid #b8242e!important;
   padding:14px!important;
   border-radius:10px!important;
   margin:12px 0!important;
   background:var(--panel)!important;
 }
 /* Breite Wachenliste mit horizontalem Scrollen */

#lssstat-root .tablebox:has(
    table.lssstat-stations-table
) table {
    min-width: 1250px !important;
}

 @media(max-width:700px) {
   #lssstat-root {
     inset:0!important;
     border-radius:0!important;
   }

   #lssstat-root .charts {
     grid-template-columns:1fr!important;
   }

   #lssstat-root .body {
     padding:10px!important;
   }

   #lssstat-root table {
     min-width:650px!important;
   }
 }

/* Shared sortable headers (both editions). */
#lssstat-root th button.lssstat-sort-header {
    display: inline-flex !important;
    min-height: 0 !important;
    align-items: center !important;
    gap: 5px !important;
    background: transparent !important;
    border: 0 !important;
    box-shadow: none !important;
    padding: 0 !important;
    margin: 0 !important;
    color: inherit !important;
    font: inherit !important;
    text-align: inherit !important;
    cursor: pointer !important;
    white-space: normal !important;
}
#lssstat-root .lssstat-sort-arrow { color: var(--muted); flex-shrink: 0; }
#lssstat-root th button.lssstat-sort-header.selected,
#lssstat-root th button.lssstat-sort-header:hover,
#lssstat-root th button.lssstat-sort-header.selected .lssstat-sort-arrow {
    color: var(--link) !important;
}
#lssstat-root th button.lssstat-sort-header:focus-visible { outline: 2px solid var(--link) !important; }

/* Personalzuweisung: nur im Verwaltungs-Tab sichtbar. */
#lssstat-root #lssstat-assignment-settings input.assignment-switch {
    appearance: none !important;
    -webkit-appearance: none !important;
    display: inline-block !important;
    position: relative !important;
    width: 42px !important;
    height: 24px !important;
    min-height: 24px !important;
    padding: 0 !important;
    border-radius: 20px !important;
    background: var(--head) !important;
    vertical-align: middle !important;
    cursor: pointer !important;
}
#lssstat-root #lssstat-assignment-settings input.assignment-switch::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform .15s ease;
}
#lssstat-root #lssstat-assignment-settings input.assignment-switch:checked {
    background: var(--red) !important;
}
#lssstat-root #lssstat-assignment-settings input.assignment-switch:checked::after {
    transform: translateX(18px);
}
#lssstat-root #lssstat-assignment-settings input:disabled {
    opacity: .45 !important;
    cursor: not-allowed !important;
}
#lssstat-root #lssstat-assignment-settings input[type=number] {
    width: 100% !important;
    max-width: 130px !important;
}

/* Gemeinsame Protokolle: zehn sichtbare Einträge, ältere per Scroll erreichbar. */
#lssstat-root .lssstat-action-log { margin: 6px 0; }
#lssstat-root .lssstat-action-log-scroll {
  box-sizing: content-box;
  line-height: 1.5;
  max-height: 15em;
  overflow: auto;
  white-space: pre;
  font-family: monospace;
  padding: 0 8px;
}
#lssstat-root .lssstat-action-log-entry {
  line-height: 1.5em;
  height: 1.5em;
  min-width: max-content;
}
#lssstat-root .lssstat-purchase-summary {
  margin-left: auto;
  font-weight: 600;
  color: var(--text, inherit);
}

#lssstat-root .lssstat-log-vehicle { color: var(--link) !important; text-decoration: underline !important; cursor: pointer; }

/* Einheitliche Auswahlkästchen in Erweiterungsbau, Fahrzeugkauf und Wachenausbau. */
#lssstat-root input[type="checkbox"][data-extbuild-station],
#lssstat-root input[type="checkbox"][data-extbuild-target],
#lssstat-root input[type="checkbox"][data-cart-select],
#lssstat-root input[type="checkbox"][data-exp-check],
#lssstat-root input[type="checkbox"]#cart-expand {
  box-sizing: border-box !important;
  width: 20px !important;
  height: 20px !important;
  min-width: 20px !important;
  min-height: 20px !important;
  margin: 3px 4px !important;
  vertical-align: middle !important;
  cursor: pointer;
}
#lssstat-root input[type="checkbox"]:disabled {
  cursor: not-allowed;
}

/* Collapsible extension cart and catalog: keep section headings visibly clickable. */
#lssstat-root .extbuild-section { margin: 8px 0; }
#lssstat-root .extbuild-section > summary {
    cursor: pointer;
    font-size: 15px;
    font-weight: 600;
    padding: 8px 10px;
    background: var(--surface, transparent);
}

/* Primary batch actions: independent of theme and the action's direction. */
#lssstat-root button.lssstat-bulk-action {
  background: var(--red) !important;
  color: #fff !important;
  border-color: #e45760 !important;
  min-height: 34px !important;
  font-weight: 600 !important;
}
#lssstat-root button.lssstat-bulk-action:hover:not(:disabled) {
  background: #991c25 !important;
  border-color: #e45760 !important;
  color: #fff !important;
}
#lssstat-root button.lssstat-bulk-action:disabled {
  opacity: .60 !important;
  cursor: default !important;
}
#lssstat-root button.lssstat-bulk-action:focus-visible {
  outline: 2px solid var(--link) !important;
  outline-offset: 2px !important;
}
#lssstat-root .lssstat-extension-purchase-bar .lssstat-purchase-summary {
  margin-left: auto;
  overflow-wrap: anywhere;
}

/* Activation and deactivation commands share geometry, but use semantic colors. */
#lssstat-root button.lssstat-bulk-action[data-building-bulk="on"],
#lssstat-root button.lssstat-bulk-action[data-row-bulk="activate"],
#lssstat-root button.lssstat-bulk-action[data-bulk="activate"],
#lssstat-root button.lssstat-bulk-action[data-single][data-target="on"],
#lssstat-root button.lssstat-bulk-action[data-action-direction="activate"] {
  background: #237b48 !important;
  color: #fff !important;
  border-color: #42a76b !important;
}
#lssstat-root button.lssstat-bulk-action[data-building-bulk="on"]:hover:not(:disabled),
#lssstat-root button.lssstat-bulk-action[data-row-bulk="activate"]:hover:not(:disabled),
#lssstat-root button.lssstat-bulk-action[data-bulk="activate"]:hover:not(:disabled),
#lssstat-root button.lssstat-bulk-action[data-single][data-target="on"]:hover:not(:disabled),
#lssstat-root button.lssstat-bulk-action[data-action-direction="activate"]:hover:not(:disabled) {
  background: #186038 !important;
  color: #fff !important;
  border-color: #42a76b !important;
}

/* Shared purchase toolbars: compact option, summary and consistent wrapping. */
#lssstat-root .lssstat-inline-check { display:inline-flex !important; align-items:center !important; gap:5px !important; cursor:pointer; }
#lssstat-root .lssstat-inline-check input[type="checkbox"] { padding:0 !important; flex:none; }
#lssstat-root .lssstat-plan-summary { margin-left:auto; font-weight:600; overflow-wrap:anywhere; min-width:0; }
#lssstat-root .lssstat-purchase-summary { min-width:0; overflow-wrap:anywhere; }

/* Eigene Ausbildungsquoten: kompakte Zusammenfassung, nur ein offener Editor. */
#lssstat-root #lssstat-assignment-settings .personnel-defaults-table { max-width: 1180px !important; }
#lssstat-root #lssstat-assignment-settings .assignment-training-summary,
#lssstat-root #lssstat-assignment-settings .assignment-training-editor { white-space: normal !important; }
#lssstat-root #lssstat-assignment-settings .assignment-training-line {
    display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 5px !important;
    margin: 4px 0 !important;
}
#lssstat-root #lssstat-assignment-settings .assignment-training-line input[type=number] {
    width: 68px !important;
}
#lssstat-root #lssstat-assignment-settings .assignment-training-line select {
    max-width: 100% !important;
    min-width: 0 !important;
    width: 100% !important;
}
`;

  // src/entries/management.js
  startApp({ css: styles_default, management: {
    createPersonnelManager,
    createPersonnelViews,
    createPersonnelAssignmentViews,
    createTrailerManager,
    trailerCatalog,
    createTrailerViews,
    createBuildingManager,
    createVehicleManager,
    createExtensionManager,
    createPurchaseViews,
    createExpansionViews,
    createExtensionBuildViews,
    createActionManager,
    loadPersonnelDefaults,
    loadTrailerPreferences
  } });
})();
