export const MIN_CHART_COUNT = 10; // Unterhalb dieser Anzahl werden Typen als „Sonstige“ zusammengefasst.
export const PAGE_LIMIT = 4000; // Maximale Anzahl der Datensätze pro API-Abfrage. maximal 8.000 je kleiner die Zahl, desto geringer das Risiko eines Timeouts
export const PAGE_ROWS = 100; // Anzahl der sichtbaren Tabellenzeilen pro Seite.

export const PERSONNEL_FALLBACK = 80;

// Voreinstellungen bei erstmaliger Installation
export const INITIAL_PERSONNEL_DEFAULTS = {
    0: 200, //Feuerwache
    18: 120, //Feuerwache (Klein)
    2: 80, // Rettungswache
    5: 40, //Rettungshubschrauberstation
    12: 140, //Schnelleinsatzgruppe (SEG)
    15: 50, //Wasserrettung
    20: 80, //Rettungswache (Klein)
    21: 35, // Rettungshundestaffel
    25: 100, //Bergrettungswache
    26: 30, //Seenotrettungswache
    28: 30, //Hubschrauberstation (Seenotrettung)

    6: 400, //Polizeiwache
    11: 300, //Bereitschaftspolizei
    13: 30, //Polizeihubschrauberstation
    17: 300, //Polizeisondereinheiten
    19: 400, //Polizeiwache (Klein)
    24: 100, //Reitersteffel
    29: 300, //Autobahnpoliezei

    9: 200, //THW
};

// Pause nach jeder erfolgreichen Schreibaktion
export const ACTION_DELAY_MS = 200; // 200 ms müssen mind. vorhanden sein, siehe Forum

export const ORGS = [
    'Feuerwehr',
    'Rettungsdienst',
    'Polizei',
    'THW',
    'Leitstellen',
    'Weitere'
];

export const COLORS = [
    '#e85b59', '#ffb14e', '#5b9bff',
    '#53c3af', '#ae86e8', '#e87eb9',
    '#85b96f', '#f2d465', '#66c4dc',
    '#f28e60', '#bca2f0', '#86abca',
    '#dc9d77', '#62b5aa', '#c9cf74',
    '#d78ea9'
];

export const FAMILIES = {
    0: ['fire', 'Feuerwachen', 'Feuerwehr', 0],
    18: ['fire', 'Feuerwachen', 'Feuerwehr', 1],
    2: ['rescue', 'Rettungswachen', 'Rettungsdienst', 0],
    20: ['rescue', 'Rettungswachen', 'Rettungsdienst', 1],
    6: ['police', 'Polizeiwachen', 'Polizei', 0],
    19: ['police', 'Polizeiwachen', 'Polizei', 1]
};

// ==========================================
// ORGANISATIONSZUORDNUNG NACH GEBÄUDETYP-ID
// ==========================================

export const ORGANIZATION_TYPES = {
    // Feuerwehr
    0: 'Feuerwehr',          // Feuerwache
    1: 'Feuerwehr',          // Feuerwehrschule
    18: 'Feuerwehr',         // Feuerwache (Kleinwache)

    // Rettungsdienst und Rettungsorganisationen
    2: 'Rettungsdienst',     // Rettungswache
    3: 'Rettungsdienst',     // Rettungsschule
    4: 'Rettungsdienst',     // Krankenhaus
    5: 'Rettungsdienst',     // Rettungshubschrauber-Station
    12: 'Rettungsdienst',    // Schnelleinsatzgruppe (SEG)
    15: 'Rettungsdienst',    // Wasserrettung
    20: 'Rettungsdienst',    // Rettungswache (Kleinwache)
    21: 'Rettungsdienst',    // Rettungshundestaffel
    25: 'Rettungsdienst',    // Bergrettungswache
    26: 'Rettungsdienst',    // Seenotrettungswache
    27: 'Rettungsdienst',    // Schule für Seefahrt und Seenotrettung
    28: 'Rettungsdienst',    // Hubschrauberstation (Seenotrettung)

    // Polizei
    6: 'Polizei',           // Polizeiwache
    8: 'Polizei',           // Polizeischule
    11: 'Polizei',          // Bereitschaftspolizei
    13: 'Polizei',          // Polizeihubschrauberstation
    16: 'Polizei',          // Verbandszellen
    17: 'Polizei',          // Polizei-Sondereinheiten
    19: 'Polizei',          // Polizeiwache (Kleinwache)
    24: 'Polizei',          // Reiterstaffel
    29: 'Polizei',          // Autobahnpolizei

    // Technisches Hilfswerk
    9: 'THW',               // THW-Ortsverband
    10: 'THW',              // THW-Bundesschule

    // Leitstellen
    7: 'Leitstellen',       // Leitstelle

    // Sonstige Gebäude
    14: 'Weitere',          // Bereitstellungsraum
    22: 'Weitere',          // Großer Gebäudekomplex
    23: 'Weitere'           // Kleiner Gebäudekomplex
};

export const orgFor = id =>
ORGANIZATION_TYPES[Number(id)] ?? 'Weitere';
