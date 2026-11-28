// Schreibende Serveraktionen. Keine automatischen Schreibwiederholungen.
import { sleep } from './utils.js';
import { trailerJSON } from './api.js';
import { trailerAssignment } from './vehicle-data.js';

export async function personnelWriteTarget(id, target) {
    const token = document.querySelector(
        'meta[name="csrf-token"]'
    )?.content;

    if (!token) throw Error('CSRF-Token fehlt');

    const body = new URLSearchParams({
        utf8: '✓',
        _method: 'put',
        authenticity_token: token,
        'building[personal_count_target]': String(target)
    });

    const response = await fetch(
        `/buildings/${encodeURIComponent(id)}` +
        '?personal_count_target_only=1',
        {
            method: 'POST',
            credentials: 'same-origin',
            redirect: 'follow',
            headers: {
                'Content-Type':
                'application/x-www-form-urlencoded; charset=UTF-8',
                'X-CSRF-Token': token,
                'X-Requested-With': 'XMLHttpRequest'
            },
            body
        }
    );

    if (
        !response.ok ||
        new URL(response.url).pathname.includes('sign_in')
    ) {
        throw Error(
            `Personalziel speichern: HTTP ${response.status}`
        );
    }
}

export async function personnelWritePhase(id, days) {
    const numericId = Number(id);

    if (
        !Number.isSafeInteger(numericId) ||
        numericId <= 0 ||
        ![1, 2, 3].includes(days)
    ) {
        throw new Error(
            'Ungültige Gebäude-ID oder Werbedauer'
        );
    }

    // Spielinterne Aktion zum Start einer
    // manuellen Personalwerbephase.
    const response = await fetch(
        `/buildings/${numericId}/hire_do/${days}`,
        {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'follow'
        }
    );

    if (
        !response.ok ||
        new URL(response.url)
        .pathname.includes('sign_in')
    ) {
        throw new Error(
            `Werbephase konnte nicht gestartet werden: ` +
            `HTTP ${response.status}`
    );
    }
}

export async function requestPersonnelAuto(id) {
    const response = await fetch(
        `/buildings/${encodeURIComponent(id)}/hire_do/automatic`,
        {
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'follow'
        }
    );

    if (
        !response.ok ||
        new URL(response.url).pathname.includes('sign_in')
    ) {
        throw Error(
            `Automatische Werbung: HTTP ${response.status}`
        );
    }
}

const formBoolean = value =>
value === true || value === 'true' ||
      value === '1' || value === 1;

// Normales Spielformular laden und nur die gewünschte
// Checkbox verändern. Alle anderen Felder bleiben erhalten.
export async function submitBuildingField(
id, field, target, before
) {
    const edit = await fetch(
        `/buildings/${encodeURIComponent(id)}/edit`,
        {
            credentials: 'same-origin',
            cache: 'no-store'
        }
    );

    if (!edit.ok) {
        throw Error(
            `Bearbeitungsseite: HTTP ${edit.status}`
        );
    }

    const html = await edit.text();
    const doc = new DOMParser().parseFromString(
        html, 'text/html'
    );

    const inputs = [...doc.querySelectorAll('input')]
    .filter(input => input.name === field);

    const checkbox = inputs.find(
        input => input.type === 'checkbox'
    );

    const hidden = inputs.find(
        input => input.type === 'hidden'
    );

    const form = checkbox?.form;

    if (!form || !hidden) {
        throw Error(
            'Erwartetes Bearbeitungsformular nicht gefunden'
        );
    }

    const enabledValue = formBoolean(checkbox.value);
    const hiddenValue = formBoolean(hidden.value);

    if (enabledValue === hiddenValue) {
        throw Error('Formularwerte sind nicht eindeutig');
    }

    const formCurrent = checkbox.checked
    ? enabledValue : hiddenValue;

    if (formCurrent !== before) {
        throw Error(
            'Formular und API widersprechen sich. ' +
            'Kein Schreibzugriff.'
        );
    }

    checkbox.checked = enabledValue === target;

    const action = new URL(
        form.getAttribute('action') ||
        `/buildings/${id}`,
        location.origin
    );

    const allowedPath = new RegExp(
        `^/buildings/${id}(?:/edit)?$`
    );

    if (
        action.origin !== location.origin ||
        !allowedPath.test(action.pathname)
    ) {
        throw Error(
            'Unerwartete Formularadresse: ' +
            'Schreibaktion abgebrochen'
        );
    }

    if (form.method.toUpperCase() !== 'POST') {
        throw Error('Unbekannte Formularmethode');
    }

    const token = document.querySelector(
        'meta[name="csrf-token"]'
    )?.content;

    if (!token) {
        throw Error('CSRF-Token fehlt');
    }

    const response = await fetch(
        action.pathname + action.search,
        {
            method: 'POST',
            credentials: 'same-origin',
            redirect: 'follow',
            headers: {
                'X-CSRF-Token': token
            },
            body: new FormData(form)
        }
    );

    if (
        !response.ok ||
        new URL(response.url)
        .pathname.includes('sign_in')
    ) {
        throw Error(
            `Speichern fehlgeschlagen: HTTP ${response.status}`
        );
    }
}

export async function requestExtensionToggle(s, token) {
    const url =
          `/buildings/${encodeURIComponent(s.buildingId)}` +
          `/extension_ready/${s.metaIndex}/` +
          encodeURIComponent(s.buildingId);

    const body = new URLSearchParams({
        authenticity_token: token,
        _method: 'post'
    });

    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'follow',
        headers: {
            'Content-Type':
            'application/x-www-form-urlencoded; charset=UTF-8',
            'X-CSRF-Token': token,
            'X-Requested-With': 'XMLHttpRequest'
        },
        body
    });

    if (
        !response.ok ||
        new URL(
            response.url,
            location.origin
        ).pathname.includes('sign_in')
    ) {
        throw Error(
            `Änderung fehlgeschlagen: HTTP ${response.status}`
    );
    }
}

export async function requestBuildingToggle(id) {
    // Einheitlicher Aktivierungsschalter für alle Gebäude,
    // einschließlich Leitstellen.
    const response = await fetch(
        `/buildings/${encodeURIComponent(id)}/active`,
        {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'follow'
        }
    );

    if (
        !response.ok ||
        new URL(response.url)
        .pathname.includes('sign_in')
    ) {
        throw new Error(
            `Gebäude-Umschaltung fehlgeschlagen: ` +
            `HTTP ${response.status}`
        );
    }
}

export async function requestVehicleStatus(id, target) {
    const response = await fetch(
        `/vehicles/${encodeURIComponent(id)}/set_fms/${target}`,
        {
            credentials: 'same-origin',
            cache: 'no-store'
        }
    );

    if (
        !response.ok ||
        new URL(response.url)
        .pathname.includes('sign_in')
    ) {
        throw Error(
            `FMS-Umschaltung fehlgeschlagen: ` +
            `HTTP ${response.status}`
        );
    }
}

export async function trailerWrite(plan) {
    const token = document.querySelector('meta[name="csrf-token"]')?.content;
    if (!token) throw Error('CSRF-Token fehlt');
    const body = new URLSearchParams();
    body.set('_method','put');
    body.set('authenticity_token',token);
    body.set('vehicle[tractive_random]',plan.target.random?'1':'0');
    // Feste Zuordnung ist durch die Referenz belegt; Zufallsmodus separat prüfen.
    if (!plan.target.random) body.set('vehicle[tractive_vehicle_id]',plan.target.tow);
    const response = await fetch(`/vehicles/${encodeURIComponent(plan.id)}`,{
        method:'POST',credentials:'same-origin',redirect:'follow',signal:AbortSignal.timeout(30000),
        headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},body
    });
    if (!response.ok || new URL(response.url).pathname.includes('sign_in')) throw Error(`Speichern: HTTP ${response.status}`);
    for (let attempt=0;attempt<4;attempt++) {
        await sleep(450);
        const data = await trailerJSON(`/api/v2/vehicles/${encodeURIComponent(plan.id)}`);
        const v = data.result ?? data;
        if (String(v.id)!==plan.id || String(v.building_id)!==plan.buildingId || String(v.vehicle_type)!==plan.typeId)
            throw Error('Fahrzeugidentität nicht bestätigt');
        const assignment = trailerAssignment(v);
        if (assignment.random===plan.target.random && (plan.target.random || assignment.tow===plan.target.tow)) return assignment;
    }
    throw Error('Server hat den Zielzustand nicht bestätigt');
}
