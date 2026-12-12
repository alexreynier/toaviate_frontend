/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Fleet: Aircraft + Maintenance (Ops)
   Package `fleet` (wave 1) · mockups: manage-club/aircraft.html, maintenance.html, fleet-core.js, doc-view.js
   Contract: mockups/v2-build/manage-club/fleet-be.md (manage_club/v2/fleet/{club}/…) + today's endpoints it lists.
   Rules: mockups/v2-build/manage-club/FACTS.md — states dashboard.v2.mc_* with data.mcArea (+ mcOpen), the v1 state each one
   replaces mapped with DesignRoutesProvider.map, named functions + $inject, no top-level name another v2 file uses.
   Views views/v2/mc_fleet/ · styles css/v2/mc-fleet.css (prefix flt-) · shared pieces js/v2/mc_core (FACTS.md (e)).

   This file: the states, McFleetV2Data (every call), FltCore (the fleet's words and the ONE status), the shared
   directives (the hero switcher, drag to reorder, a file chooser, the two overhaul limits), the organisation / invite /
   document dialogs, and the Aircraft pages (fleet, add, one aircraft). Maintenance: mc_fleet_mx.js · logbooks:
   mc_fleet_books.js (same folder, registered beside this file).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var V = 'views/v2/mc_fleet/';
    function st(name, url, tpl, ctrl, data) {
        $stateProvider.state(name, { url: url, templateUrl: V + tpl, controller: ctrl, controllerAs: 'vm', reloadOnSearch: false,
            data: angular.extend({ mcArea: 'ops' }, data || {}) });
    }
    /* ?needs=part_details (23 Nov 2026, N41): only the aircraft whose engine / propeller details are not recorded */
    st('dashboard.v2.mc_fleet', '/manage_club/planes?needs', 'fleet.html', 'McFleetListController');
    st('dashboard.v2.mc_aircraft_add', '/manage_club/add_plane?reg', 'add.html', 'McFleetAddController');
    st('dashboard.v2.mc_aircraft', '/manage_club/edit_plane/:plane_id?tab', 'aircraft.html', 'McFleetAircraftController');
    st('dashboard.v2.mc_maintenance', '/manage_club/maintenance', 'maintenance.html', 'McFleetMxController');
    st('dashboard.v2.mc_maintenance_aircraft', '/manage_club/maintenance/plane/:plane_id?tab', 'mx_aircraft.html', 'McFleetMxAircraftController');
    st('dashboard.v2.mc_record_check', '/manage_club/maintenance/plane/:plane_id/record_check?check_id', 'record.html', 'McFleetRecordController');
    st('dashboard.v2.mc_airframe_logbook', '/manage_club/maintenance/plane/:plane_id/airframe_logbook?view&q', 'logbook.html', 'McFleetLogbookController', { book: 'airframe' });
    st('dashboard.v2.mc_engine_logbook', '/manage_club/maintenance/plane/:plane_id/engine_logbook/:engine_id?view&q', 'logbook.html', 'McFleetLogbookController', { book: 'engine' });
    st('dashboard.v2.mc_propeller_logbook', '/manage_club/maintenance/plane/:plane_id/propeller_logbook/:prop_id?view&q', 'logbook.html', 'McFleetLogbookController', { book: 'propeller' });
    st('dashboard.v2.mc_journey_log', '/manage_club/maintenance/plane/:plane_id/journey_log?day&q', 'logbook.html', 'McFleetLogbookController', { book: 'journey' });

    DesignRoutesProvider.map('dashboard.manage_club.planes', 'dashboard.v2.mc_fleet');
    DesignRoutesProvider.map('dashboard.manage_club.add_plane', 'dashboard.v2.mc_aircraft_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_plane', 'dashboard.v2.mc_aircraft');
    DesignRoutesProvider.map('dashboard.manage_club.maintenance', 'dashboard.v2.mc_maintenance');
    DesignRoutesProvider.map('dashboard.manage_club.maintenance.detail', 'dashboard.v2.mc_maintenance_aircraft');
    DesignRoutesProvider.map('dashboard.manage_club.maintenance.detail.airframe_logbook', 'dashboard.v2.mc_airframe_logbook');
    DesignRoutesProvider.map('dashboard.manage_club.maintenance.detail.engine_logbook', 'dashboard.v2.mc_engine_logbook');
    DesignRoutesProvider.map('dashboard.manage_club.maintenance.detail.propeller_logbook', 'dashboard.v2.mc_propeller_logbook');
    DesignRoutesProvider.classic('dashboard.v2.mc_journey_log', 'dashboard.manage_club.maintenance.detail');
    DesignRoutesProvider.classic('dashboard.v2.mc_record_check', 'dashboard.manage_club.maintenance.detail');
}]);

/* ═════════════ McFleetV2Data — every call the fleet pages make ═════════════
   v2 reads / writes: manage_club/v2/fleet/{club}/… (fleet-be.md). Today's endpoints the v2 screens keep using are called
   here too, so the controllers never build a URL. Every call resolves (never rejects): the body, or {success:false, …}. */
app.factory('McFleetV2Data', McFleetV2Data);
McFleetV2Data.$inject = ['$http', '$q', '$rootScope'];
function McFleetV2Data($http, $q, $rootScope) {
    var A = '/api/v1/';
    function base(c) { return A + 'manage_club/v2/fleet/' + (+c || 0) + '/'; }
    function ok(res) { var d = res && res.data; return d === undefined || d === null || d === '' ? { success: true } : d; }
    function err(res) {
        var d = (res && res.data) || {};
        return { success: false, error: d.error || 'REQUEST_FAILED', message: d.message || 'The server could not be reached. Nothing was changed.', field: d.field, status: res && res.status };
    }
    function get(u) { return $http.get(u).then(ok, err); }
    function post(u, b) { return $http.post(u, b || {}).then(ok, err); }
    function utcBody(b) { return angular.extend({}, b || {}, { utc: true }); }
    function put(u, b) { return $http.put(u, b || {}).then(ok, err); }
    function del(u, b) { return $http({ method: 'DELETE', url: u, data: b, headers: { 'Content-Type': 'application/json' } }).then(ok, err); }
    function qs(o) {
        var out = [];
        angular.forEach(o || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    return {
        /* v2 (fleet-be.md) */
        fleet: function (c) { return get(base(c) + 'planes'); },
        aircraft: function (c, id) { return get(base(c) + 'planes/' + id); },
        saveCard: function (c, id, body) { return put(base(c) + 'planes/' + id, body); },
        saveFuel: function (c, id, body) { return put(base(c) + 'planes/' + id + '/fuel', body); },
        removal: function (c, id) { return get(base(c) + 'planes/' + id + '/removal'); },
        remove: function (c, id) { return post(base(c) + 'planes/' + id + '/remove', { confirm: true }); },
        registration: function (c, reg) { return get(base(c) + 'registration' + qs({ reg: reg })); },
        add: function (c, body) { return post(base(c) + 'planes', body); },
        parts: function (c, id) { return get(base(c) + 'planes/' + id + '/parts'); },
        replace: function (c, id, body) { return post(base(c) + 'planes/' + id + '/replace', body); },
        limits: function (c, kind, partId, body) { return put(base(c) + (kind === 'engine' ? 'engines/' : 'propellers/') + partId + '/limits', body); },
        details: function (c, kind, partId, body) { return put(base(c) + (kind === 'engine' ? 'engines/' : 'propellers/') + partId + '/details', body); },
        offlinePreview: function (c, id, until) { return get(base(c) + 'planes/' + id + '/offline_preview' + qs({ until: until })); },
        /* Take offline for the Ops area (owner, 21 Nov 2026, Q10 a): the v2 twin of today's offline block */
        takeOffline: function (c, id, body) { return post(base(c) + 'planes/' + id + '/offline', body); },
        backOnline: function (c, id) { return post(base(c) + 'planes/' + id + '/back_online', {}); },
        /* planned maintenance (owner, 9 Dec 2026; Models\PlannedMaintenance): the list, what a window would do (nothing written),
           book, change, cancel (one covering now = Back online). A booking's own routes sit beside planes/ (7 URL segments) */
        planList: function (c, id) { return get(base(c) + 'planes/' + id + '/maintenance_bookings'); },
        planPreview: function (c, id, body) { return post(base(c) + 'planes/' + id + '/maintenance_preview', body); },
        planBook: function (c, id, body) { return post(base(c) + 'planes/' + id + '/maintenance_bookings', body); },
        planChange: function (c, bookingId, body) { return put(base(c) + 'maintenance_bookings/' + bookingId, body); },
        planCancel: function (c, bookingId) { return post(base(c) + 'maintenance_bookings/' + bookingId + '/cancel', {}); },
        defects: function (c, id, all) { return get(base(c) + 'planes/' + id + '/defects' + (all ? '?all=1' : '')); },
        signOff: function (c, defectId, body) { return post(base(c) + 'defects/' + defectId + '/sign_off', body); },
        engineers: function (c, q) { return get(base(c) + 'engineers' + qs({ q: q })); },
        logbook: function (c, id, p) { return get(base(c) + 'planes/' + id + '/logbook' + qs(p)); },
        journey: function (c, id, p) { return get(base(c) + 'planes/' + id + '/journey' + qs(p)); },
        certificate: function (c, id, body) { return post(base(c) + 'planes/' + id + '/certificate', body); },
        organisations: function (c, q) { return get(base(c) + 'organisations' + qs({ q: q })); },
        rebuild: function (c, id) { return post(base(c) + 'planes/' + id + '/rebuild_logbooks', {}); },
        placeholders: function (c, id) { return post(base(c) + 'planes/' + id + '/rebuild_placeholders', {}); },
        fixUncombined: function (c) { return post(base(c) + 'fix_uncombined', {}); },
        /* today's endpoints (fleet-be.md "v1 endpoints the v2 screens keep using"). The moments these pages type are UTC and they
           say so with `utc: true` (12 Dec 2026, am revision 1): the server stores and stamps them as UTC. It is the ONLY signal on
           the hours corrections POST and the release certificate without a check (the classic pages send the same shape); it is
           harmless on the others, which the server also recognises by themselves */
        maintenance: function (id, body) { return post(A + 'planes/' + id + '/maintenance', utcBody(body)); },
        events: function (id) { return get(A + 'planes/' + id + '/maintenance_events'); },
        updateEvent: function (eventId, body) { return put(A + 'maintenance_events/' + eventId, utcBody(body)); },
        workpacks: function (planeId) { return get(A + 'maintenance_workpacks/plane/' + planeId); },
        workpack: function (id) { return get(A + 'maintenance_workpacks/' + id); },
        createWorkpack: function (body) { return post(A + 'maintenance_workpacks', body); },
        updateWorkpack: function (id, body) { return put(A + 'maintenance_workpacks/' + id, body); },
        archiveWorkpack: function (id) { return del(A + 'maintenance_workpacks/' + id); },
        linkMaintenance: function (wpId, checkId) { return put(A + 'maintenance_workpacks/link_maintenance/' + wpId, { maintenance_check_id: checkId }); },
        reportDefect: function (body) { return post(A + 'plane_tech_log_sheets', body); },
        setDefectStatus: function (id, status) { return put(A + 'plane_tech_log_sheets/' + id, { status: status }); },
        crs: function (body) { return post(A + 'plane_crs', utcBody(body)); },
        organise: function (order) { return post(A + 'planes/organise', { order: order }); },
        toggleHidden: function (planeId, clubId, hidden) { return post(A + 'planes/' + planeId + '/toggle_hidden_from_booking', { club_id: clubId, hidden_from_booking: hidden ? 1 : 0 }); },
        orgSave: function (planeId, clubId, orgId) { return post(A + 'plane_maintenance_org', { plane_id: planeId, club_id: clubId, maintenance_org_id: orgId }); },
        orgClear: function (planeId, clubId) { return del(A + 'plane_maintenance_org', { plane_id: planeId, club_id: clubId }); },
        invite: function (body) { return post(A + 'maintenance_organisations/invite', body); },
        docsAdd: function (planeId, files) { return post(A + 'plane_documents', { plane_id: planeId, files: files }); },
        docRename: function (id, title) { return put(A + 'plane_documents/' + id, { title: title }); },
        docDelete: function (id) { return del(A + 'plane_documents/' + id); },
        corrections: function (planeId) { return get(A + 'logbook_hours_corrections/' + planeId); },
        correct: function (kind, body) { return post(A + 'logbook_hours_corrections/' + kind, utcBody(body)); },
        /* move a correction to its real date and time (owner's answer to E12, 22 Nov 2026); the preview is a GET, nothing written */
        movePreview: function (id, to) { return get(A + 'logbook_hours_corrections/move_preview/' + id + qs({ to: to })); },
        moveCorrection: function (id, body) { return put(A + 'logbook_hours_corrections/' + id, utcBody(body)); },
        availableLogbooks: function (planeId) { return get(A + 'maintenance_check_logbook_links/available_logbooks/' + planeId); },
        bulkLink: function (checkId, logbooks) { return put(A + 'maintenance_check_logbook_links/bulk_link/' + checkId, { logbooks: logbooks }); },
        /* a file to the app's temp store (upload_documents.php, as the classic forms do) → {temp_path, extension, save_name, name} */
        upload: function (file) {
            if (!file) { return $q.when(null); }
            var fd = new FormData();
            fd.append('file', file);
            return $http.post($rootScope.uploadDocumentsUrl || '/upload_documents.php', fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } })
                .then(function (res) {
                    var d = res.data;
                    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
                    if (!d || d.success === false || !d.saved_url) { return { success: false, message: (d && d.message) || 'That file could not be uploaded. Try a PDF, JPG or PNG.' }; }
                    var name = file.name || 'document';
                    return { success: true, temp_path: d.saved_url, extension: d.extension || String(name).split('.').pop().toLowerCase(), save_name: name, name: name };
                }, function () { return { success: false, message: 'The upload did not reach the server. Try again.' }; });
        }
    };
}

/* ═════════════ FltCore — the fleet's words, its ONE status, overhaul limits (port of the mockup's fleet-core.js) ═════════════ */
app.factory('FltCore', FltCore);
FltCore.$inject = ['McFmt', 'McFleet'];
function FltCore(McFmt, McFleet) {
    var CHECK = {
        '50hours': { t: '50-hour check', short: '50-hour', ic: 'fa-wrench', hours: 50, months: 6 },
        '100hours': { t: '100-hour check', short: '100-hour', ic: 'fa-tools', hours: 100, months: 12 },
        annual: { t: 'Annual inspection', short: 'Annual', ic: 'fa-calendar-check', hours: 100, months: 12 },
        '6months': { t: '6-month check', short: '6-month', ic: 'fa-calendar-alt', hours: 50, months: 6 },
        '25hours': { t: '25-hour check', short: '25-hour', ic: 'fa-oil-can', hours: 25, months: 3 },
        interim: { t: 'Interim check', short: 'Interim', ic: 'fa-stethoscope', hours: null, months: null },
        extension: { t: 'Extension', short: 'Extension', ic: 'fa-hourglass-half' },
        created: { t: 'Added to ToAviate', short: 'Added', ic: 'fa-plus' },
        legacy: { t: 'Maintenance (type not recorded)', short: 'Maintenance', ic: 'fa-wrench' }
    };
    var CHECK_KEYS = ['50hours', '100hours', 'annual', '6months', '25hours', 'interim'];
    var SEV = {
        'No Fly Item - Ground the plane': { k: 'nofly', t: 'No fly', s: 'Must be fixed before the next flight', tone: 'bad', ic: 'fa-ban', c: 'var(--ta-bad)' },
        'Flyable - needs to be checked at next maintenance': { k: 'next', t: 'Check at next maintenance', s: 'Flyable for now', tone: 'warn', ic: 'fa-wrench', c: 'var(--ta-warn)' },
        'Not urgent - but needs noting': { k: 'note', t: 'Not urgent', s: 'Noted for the record', tone: 'muted', ic: 'fa-sticky-note', c: 'var(--ta-line-2)' },
        'Unsure of severity': { k: 'unsure', t: 'Unsure', s: 'Needs someone to look', tone: 'warn', ic: 'fa-question', c: 'var(--ta-warn)' }
    };
    var SEV_KEYS = Object.keys(SEV);
    var CHARGE = {
        tacho: ['Tacho', 'The tacho meter: reading at the end minus the reading at the start', 'tacho hour'],
        hobbs: ['Hobbs', 'The Hobbs meter: reading at the end minus the reading at the start', 'Hobbs hour'],
        brakes_exact: ['Brakes off to brakes on, to the minute', 'From the moment the aircraft moves to the moment it parks', 'hour'],
        brakes_rounded: ['Brakes off to brakes on, in 5-minute steps', 'Block time, rounded to the nearest 5 minutes (EASA flight time)', 'hour'],
        airborne_actual: ['Airborne time from the tracker', 'Wheels off to wheels on, as the tracker recorded it', 'airborne hour'],
        flight_exact: ['First take-off to last landing, to the minute', 'Includes time on the ground between circuits', 'hour'],
        flight_rounded: ['First take-off to last landing, in 5-minute steps', 'Rounded to the nearest 5 minutes', 'hour'],
        airborne_plus_allowance: ['Take-off to landing + 10 minutes of taxi', 'Rounded flight time plus a fixed 10-minute taxi allowance', 'hour']
    };
    var CHARGE_KEYS = Object.keys(CHARGE);
    /* today's legacy keys, shown as their modern word (BookInCalculator::charge_label) */
    var LEGACY = { flight: 'brakes_rounded', brakes: 'brakes_rounded', airborne: 'flight_rounded' };
    /* the same flight each time: brakes off 10:02, take-off 10:11, landing 11:06, brakes on 11:14 */
    var EX = { tacho: [1.1, '1.1 on the tacho'], hobbs: [1.2, '1.2 on the Hobbs'], brakes_exact: [1.2, 'brakes 10:02 to 11:14'], brakes_rounded: [70 / 60, '1:12 rounded to 1:10'],
        airborne_actual: [0.9, 'airborne 10:11 to 11:05'], flight_exact: [55 / 60, 'take-off 10:11, landing 11:06'], flight_rounded: [55 / 60, '0:55, already on a 5-minute step'],
        airborne_plus_allowance: [65 / 60, '0:55 + 0:10 taxi'] };
    var CLASSES = ['SEP (land)', 'SEP (sea)', 'SET (land)', 'SET (sea)', 'MEP (land)', 'MEP (sea)', 'ME'];
    var GEARS = ['tricycle', 'tailwheel', 'monowheel', 'floats', 'amphibian', 'skis'];
    var TD = [['', 'Club default'], ['block_rounded', 'Block time, 5-minute steps'], ['block_exact', 'Block time, to the minute'], ['airborne_rounded', 'Airborne time, 5-minute steps'], ['airborne_exact', 'Airborne time, to the minute']];
    var SUR = { none: 'None', flight: 'Per flight', hour: 'Per hour', taxi: 'Per taxi' };
    var TYPE_BURN = { C152: 6.0, C172: 8.5, PA28: 8.5 };
    var COLOURS = ['#2563eb', '#db2777', '#059669', '#ea580c', '#7c3aed', '#0891b2', '#b45309', '#475569'];
    /* who is allowed to do what on the fleet pages (FL.WHO + the roles: admins change, Ops staff read, take an aircraft
       offline / back online — owner, 21 Nov 2026, Q10 a — and correct a logbook's hours — Q47, same day) */
    var WHO = [
        ['manager', '<b>Everything on these pages</b> for their own club: add, edit and remove aircraft, charges, who can fly them, record checks and extensions, update certificates, correct logbook hours, take an aircraft offline. Club super admins too.'],
        ['ops', 'Ops staff <b>see</b> every aircraft, its maintenance and its logbooks, can <b>take an aircraft offline and put it back online</b>, and can <b>correct a logbook’s hours</b>. Recording checks, signing off defects and every other change is for the club’s admins and super admins.', 'part'],
        ['engineer', 'Senior engineers of the aircraft’s <b>nominated maintenance organisation</b> can record checks, update certificates and replace an engine or propeller. They do it from their own Maintenance workspace, not from Manage Club.', 'part'],
        ['instructor', 'Can’t open Manage Club, and can’t correct an aircraft’s logbook hours. They see the same status on <b>Aircraft status</b> and can report a defect there.', 'no'],
        ['member', 'See <b>Aircraft status</b> for the aircraft they can book, report defects and do the pre-flight check.', 'no'],
        ['staff', 'ToAviate staff can do everything here, and are the only ones who can switch an aircraft between <b>CofA and Permit to fly</b> or attach a tracker.', 'part']
    ];
    var core = {
        CHECK: CHECK, CHECK_KEYS: CHECK_KEYS, SEV: SEV, SEV_KEYS: SEV_KEYS, CHARGE: CHARGE, CHARGE_KEYS: CHARGE_KEYS, EX: EX, CLASSES: CLASSES, GEARS: GEARS,
        TD: TD, SUR: SUR, TYPE_BURN: TYPE_BURN, COLOURS: COLOURS, WHO: WHO,
        num: num, h1: h1, check: check, checkList: checkList, sev: sev, chargeKey: chargeKey, charge: charge, rateText: rateText, example: example,
        model: model, prettyMake: prettyMake, hexOf: hexOf, rgba: rgba, colourOf: colourOf, row: row, docs: docs, docPill: docPill,
        canOf: canOf,
        status: status, hoursTone: hoursTone, daysTone: daysTone, pct: pct, partDue: partDue, partPill: partPill, partLeftWords: partLeftWords, limits: limits, span: span, monthYear: monthYear,
        tagsOf: tagsOf, runsOut: runsOut, nextWords: nextWords, burnSugg: burnSugg, endurance: endurance, pickList: pickList, partView: partView, numbered: numbered, memo: memo
    };
    return core;

    /* the same array back while its content is the same: a function feeding a two-way (=) binding must not hand Angular a new
       array on every digest (10 $digest iterations) */
    function memo(holder, key, value) {
        var j = angular.toJson(value), c = holder.__memo || (holder.__memo = {});
        if (c[key] && c[key].j === j) { return c[key].v; }
        c[key] = { j: j, v: value };
        return value;
    }
    /* the read's `can`, with `offline` (Take offline / Back online: the Ops area, 21 Nov 2026, Q10 a) and `correct_hours`
       (Correct the hours: the Ops area, Q47) following `manage` when an older backend does not send them */
    function canOf(c) {
        c = angular.extend({}, c || {});
        if (c.offline === undefined) { c.offline = !!c.manage; }
        if (c.correct_hours === undefined) { c.correct_hours = !!c.manage; }
        return c;
    }
    function num(x) { if (x === null || x === undefined || x === '') { return null; } var n = parseFloat(x); return isNaN(n) ? null : n; }
    function h1(n) { n = num(n); return n === null ? '—' : n.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
    function check(k) { return CHECK[k] || { t: k ? 'Maintenance' : 'Next check', short: k ? 'Maintenance' : 'Next', ic: 'fa-wrench' }; }
    function checkList(next) {
        return CHECK_KEYS.map(function (k) { var c = CHECK[k]; return { v: k, t: c.t, s: k === next ? 'The one that is due' : c.hours ? 'Usually every ' + c.hours + ' h or ' + c.months + ' months' : 'Between the scheduled checks', ic: c.ic }; });
    }
    function sev(s) { return SEV[s] || SEV['Unsure of severity']; }
    function chargeKey(ct) { ct = ct || ''; return CHARGE[ct] ? ct : (LEGACY[ct] || 'tacho'); }
    function charge(ct) { return CHARGE[chargeKey(ct)]; }
    function rateText(rate, ct) { return McFmt.money(rate || 0) + ' per ' + charge(ct)[2]; }
    function example(ct, rate) { var e = EX[chargeKey(ct)], r = num(rate) || 0; return { hm: McFmt.hm(e[0]), how: e[1], money: McFmt.money(e[0] * r) }; }
    /* "CESSNA AIRCRAFT COMPANY" → "Cessna Aircraft Company" (the register writes capitals) */
    function prettyMake(s) {
        s = String(s || '').trim();
        if (s.length > 4 && s === s.toUpperCase()) { s = s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
        return s;
    }
    function model(p) {
        var make = prettyMake(p.manufacturer), t = String(p.type_name || '').trim();
        if (!t || t === '-') { t = p.plane_type || ''; }
        return (make + ' ' + t).trim() || p.plane_type || '';
    }
    /* colours: the scheduler stores rgba(r, g, b, 0.75) for the row and 0.25 for its wash */
    function rgbOf(s) {
        s = String(s || '').trim();
        var m = /^#?([0-9a-f]{6})$/i.exec(s);
        if (m) { return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]; }
        m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
        return m ? [+m[1], +m[2], +m[3]] : null;
    }
    function hexOf(s) { var c = rgbOf(s); return c ? '#' + c.map(function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('') : ''; }
    function rgba(hex, a) { var c = rgbOf(hex); return c ? 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + a + ')' : ''; }
    function colourOf(s) { var h = hexOf(s); return h || '#475569'; }

    /* ── a fleet row (GET planes) → what the pages read ── */
    function row(p) {
        var f = p.fleet || {}, m = p.maintenance || {};
        var r = {
            id: +(f.plane_id || p.plane_id), cp: +(f.club_plane_id || p.id), reg: f.registration || p.registration || '', type: f.plane_type || p.plane_type || '',
            model: model({ manufacturer: f.manufacturer, type_name: f.type_name, plane_type: f.plane_type || p.plane_type }), cls: f.plane_class || p.plane_class || '', seats: f.seats,
            c: colourOf(f.colour), colour: f.colour, hidden: !!f.hidden, nav_only: !!f.nav_only, dual_only: !!f.dual_only, order: f.order,
            charge: chargeKey(f.charge_type || p.charge_type), charge_raw: f.charge_type || p.charge_type, rate: num(f.rate != null ? f.rate : p.tacho_hour_fee) || 0,
            org: f.org || null, ahead: +f.bookings_ahead || 0, waiting: +f.waiting_ahead || 0, offline: f.offline || null,
            defects: f.defects || { open: 0, no_fly: 0, deferred: 0 }, fuel: f.fuel || {}, rate14: num(f.rate_14d) || 0, parts: (f.parts || []).map(partView),
            m: m, airworthiness_type: p.airworthiness_type, raw: p,
            planned: f.planned || []   /* planned maintenance, the next three (9 Dec 2026) */
        };
        r.docs = docs(p, null);
        r.st = status(r);
        r.partsMissing = partsMissing(r.parts);
        r.tags = tagsOf(r);
        return r;
    }
    /* the certificate rows (the member page's words): ARC + CofA, or permit + certificate of validity, insurance, radio, noise, CRS */
    function docs(src, noise) {
        var out = [], ptf = src.airworthiness_type === 'ptf', aw = src.airworthiness_document || src.arc || null, cert = src.certificate || null;
        function real(s) { var d = McFmt.pd(s); return !!(d && d.getFullYear() >= 1950); }
        function add(k, t, ic, doc, opts) {
            opts = opts || {};
            var x = { k: k, t: t, ic: ic, doc: doc, file: opts.file !== undefined ? opts.file : doc && doc.certificate ? doc.certificate : null, route: opts.route || (doc && doc.document_route) || null, noExpiry: false, expiry: null, days: null };
            var exp = doc && opts.expiry !== false ? (doc.effective_expiry || doc.date_expiry) : null;
            if (exp && real(exp)) {
                x.expiry = String(exp).slice(0, 10);
                x.base = doc.date_expiry ? String(doc.date_expiry).slice(0, 10) : x.expiry;
                x.extended = doc.extended_until && real(doc.extended_until) && String(doc.extended_until).slice(0, 10) > x.base ? String(doc.extended_until).slice(0, 10) : null;
                x.days = McFmt.daysFrom(x.expiry);
                x.tone = x.days < 0 ? 'bad' : x.days <= 30 ? 'warn' : 'good';
                x.s = (x.days < 0 ? 'Expired ' : 'Expires ') + McFmt.date(x.expiry);
            } else if (doc && (doc.certificate || opts.noExp)) {
                x.tone = 'good'; x.noExpiry = true; x.s = opts.noExp || 'On file · no expiry date';
            } else { x.tone = 'none'; x.s = 'Not on file'; }
            if (opts.file !== undefined && !x.file && x.expiry) { x.noFile = true; x.s += ' · no file yet'; }
            out.push(x);
            return x;
        }
        if (ptf) {
            /* Q49 a (21 Nov 2026): the permit and its certificate of validity each have their own file once the backend has
               validity_certificate on the row (certificate = the permit); an older backend keeps one file for both */
            var two = !!((cert && cert.hasOwnProperty('validity_certificate')) || (aw && aw.hasOwnProperty('validity_certificate')));
            add('permit', 'Permit to fly', 'fa-file-contract', cert && cert.certificate ? cert : null, { expiry: false, route: 'plane_certificate', noExp: 'On file · valid while its certificate of validity is current' });
            add('validity', 'Certificate of validity', 'fa-certificate', aw, { route: (aw && aw.document_route) || 'plane_certificate',
                file: two ? (aw && aw.validity_certificate) || (cert && cert.validity_certificate) || null : undefined });
        } else {
            add('arc', 'Airworthiness review certificate (ARC)', 'fa-certificate', aw, { route: (aw && aw.document_route) || 'plane_arc' });
            add('cofa', 'Certificate of airworthiness', 'fa-stamp', cert && cert.certificate ? cert : null, { expiry: false, route: 'plane_certificate', noExp: 'On file · doesn’t expire: the ARC keeps it valid' });
        }
        add('insurance', 'Insurance', 'fa-shield-alt', src.insurance || null, { route: 'plane_insurance' });
        /* none on file comes back as {status: 'missing', days_to_expiry: 0} (no id): that is "Not on file", never "On file" */
        add('radio', 'Radio licence', 'fa-broadcast-tower', src.radio_licence && (src.radio_licence.id || src.radio_licence.certificate) ? src.radio_licence : null, { route: 'plane_radio_licence', noExp: 'On file · no expiry date' });
        var nz = noise && noise.certificate ? noise : null;
        add('noise', 'Noise certificate', 'fa-volume-down', nz, { expiry: false, route: 'plane_noise_certificate',
            noExp: nz ? 'Doesn’t expire' + (nz.date_issued ? ' · issued ' + McFmt.date(nz.date_issued) : '') + (num(nz.noise_level) ? ' · ' + nz.noise_level + ' dB' : '') : null });
        var crs = src.crs && src.crs.certificate ? src.crs : null;
        function crsTime(c) { var t = String(c.release_time_utc || c.release_time || ''); return t && !/^00:00(:00)?$/.test(t) ? t.slice(0, 5) : ''; }
        add('crs', 'Certificate of release to service (CRS)', 'fa-file-signature', crs, { expiry: false, route: 'plane_crs',
            // the release in UTC (release_date_utc / release_time_utc: read through the certificate's own clock, 12 Dec 2026)
            noExp: crs ? 'Released ' + McFmt.date(crs.release_date_utc || crs.release_date) + (crsTime(crs) ? ' at ' + crsTime(crs) + ' UTC' : '') : null });
        return out;
    }
    function docPill(d) {
        if (d.tone === 'none') { return { tone: 'muted', label: 'Not on file', ic: 'fa-minus-circle' }; }
        if (d.noExpiry) { return { tone: 'muted', label: 'No expiry', ic: '' }; }
        if (d.days < 0) { return { tone: 'bad', label: 'Expired ' + McFmt.plural(-d.days, 'day') + ' ago', ic: 'fa-times-circle' }; }
        if (d.days === 0) { return { tone: 'bad', label: 'Expires today', ic: 'fa-exclamation-circle' }; }
        return { tone: d.tone === 'warn' ? 'warn' : 'good', label: McFmt.plural(d.days, 'day') + ' left', ic: d.tone === 'warn' ? 'fa-exclamation-circle' : 'fa-check' };
    }
    /* ONE status per aircraft: McFleet.statusOf (the member page's order) on the read, with the v2 read's offline + defect counts */
    function status(r) {
        var p = angular.extend({}, r.raw || {}), d = r.defects || {}, list = [];
        p.grounded = !!r.offline;
        p.in_maintenance = 0;
        if (r.offline) { p.grounded_until = r.offline.until; }
        for (var i = 0; i < (+d.no_fly || 0); i++) { list.push({ status: 'open', severity: SEV_KEYS[0], defect: 'A no-fly item' }); }
        for (var j = 0; j < Math.max(0, (+d.open || 0) - (+d.no_fly || 0)); j++) { list.push({ status: 'open', severity: SEV_KEYS[3], defect: '' }); }
        p.defects = list;
        var s = McFleet.statusOf(p);
        if (s.k === 'nofly') { s.why = (+d.no_fly === 1 ? 'A defect was' : d.no_fly + ' defects were') + ' reported as a no-fly item. It does not stop bookings by itself.'; s.k = 'defect'; s.nofly = true; }
        if (s.k === 'offline' && r.offline && r.offline.until) { s.why = 'Offline for maintenance until the end of ' + McFmt.day(r.offline.until) + '. Nobody can book it or book it out.'; }
        return s;
    }
    function hoursTone(h) { h = num(h); return h === null ? '' : h <= 0 ? 'bad' : h <= 5 ? 'warn' : ''; }
    function daysTone(d) { d = num(d); return d === null ? '' : d < 0 ? 'bad' : d <= 10 ? 'warn' : ''; }
    /* a meter that empties like a fuel gauge: what is left of the full interval, 0–100 */
    function pct(v, of) { v = num(v) || 0; return Math.max(0, Math.min(100, Math.round((v / (of || 1)) * 100))); }
    /* an engine / propeller row (fleet-be.md <part>) with the words the pages need */
    function partView(x) {
        if (!x) { return null; }
        var v = angular.extend({}, x);
        v.hours = num(x.hours) || 0; v.tso = num(x.tso); if (v.tso === null) { v.tso = v.hours; }
        v.tbo_hours = num(x.tbo_hours); v.on_condition = !!(+x.on_condition || x.on_condition === true);
        v.name = ((x.make || '') + ' ' + (x.model || '')).trim() || 'Not named';
        v.label = x.kind === 'engine' ? 'Engine' : 'Propeller';
        v.icon = x.kind === 'engine' ? 'fa-cog' : 'fa-fan';
        if (x.position && +x.position > 1) { v.label += ' ' + x.position; }
        // a swap's time (owner, 22 Nov 2026): "22 Nov 2026 at 13:00 UTC", the day alone when no time was recorded
        v.fittedWords = x.date_fitted ? McFmt.date(x.date_fitted) + (x.fitted_time ? ' at ' + x.fitted_time + ' UTC' : '') : '';
        v.removedWords = x.date_removed ? McFmt.date(x.date_removed) + (x.removed_time ? ' at ' + x.removed_time + ' UTC' : '') : '';
        v.details_missing = !!x.details_missing;
        return v;
    }
    /* a twin's cards say "Engine 1" beside "Engine 2" (24 Nov 2026; a single engine stays "Engine"): partView() rows of one
       aircraft, engines and propellers in one list or apart */
    function numbered(list) {
        var two = {};
        (list || []).forEach(function (x) { if (x && +x.position > 1) { two[x.kind] = true; } });
        (list || []).forEach(function (x) { if (x && two[x.kind] && +x.position === 1) { x.label += ' 1'; } });
        return list;
    }
    function span(d) { d = Math.abs(d); if (d < 60) { return McFmt.plural(d, 'day'); } if (d < 365) { return McFmt.plural(Math.round(d / 30.4), 'month'); } var y = Math.floor(d / 365.25), mo = Math.floor((d - y * 365.25) / 30.4); return McFmt.plural(y, 'year') + (mo ? ' ' + McFmt.plural(mo, 'month') : ''); }
    function monthYear(s) { var d = McFmt.pd(s); return d ? d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : ''; }
    function partDue(x, rate) {
        var hLeft = x.tbo_hours ? x.tbo_hours - x.tso : null, dLeft = x.tbo_date ? McFmt.daysFrom(x.tbo_date) : null;
        var hTone = hLeft === null ? '' : hLeft <= 0 ? 'bad' : hLeft <= 100 ? 'warn' : '', dTone = dLeft === null ? '' : dLeft < 0 ? 'bad' : dLeft <= 180 ? 'warn' : '';
        var hDays = rate && hLeft > 0 ? Math.ceil(hLeft / rate) : null;
        var first = hLeft !== null && hLeft <= 0 ? 'hours' : dLeft !== null && dLeft < 0 ? 'date' : hDays !== null && dLeft !== null ? (hDays <= dLeft ? 'hours' : 'date') : null;
        /* none (owner, 23 Nov 2026, N44): neither an hours limit nor a date is set, and it is not run on condition. Nothing is
           counted down, so the pages say "No limit set" and never "In limits" (a claim nobody can make). One limit of the
           two = it still reads by that limit. */
        return { hLeft: hLeft, dLeft: dLeft, hTone: hTone, dTone: dTone, hDays: hDays, first: first, rate: rate,
            none: !x.on_condition && hLeft === null && dLeft === null,
            tone: x.on_condition ? '' : hTone === 'bad' || dTone === 'bad' ? 'bad' : hTone || dTone ? 'warn' : '' };
    }
    /* THE status word of an engine / propeller's overhaul, one place for every page that draws it:
       {tone: info | muted | bad | warn | good, ic, label} */
    function partPill(x, rate) {
        if (!x) { return null; }
        if (x.on_condition) { return { tone: 'info', ic: 'fa-stethoscope', label: 'On condition' }; }
        var d = partDue(x, rate);
        if (d.none) { return { tone: 'muted', ic: 'fa-minus-circle', label: 'No limit set' }; }
        if (d.tone === 'bad') { return { tone: 'bad', ic: 'fa-hourglass-half', label: 'Overhaul due' }; }
        if (d.tone === 'warn') { return { tone: 'warn', ic: 'fa-hourglass-half', label: 'Overhaul coming up' }; }
        return { tone: 'good', ic: 'fa-check', label: 'In limits' };
    }
    /* the one line under a part's hours that says how far it is from overhaul (the logbook's "Since overhaul" tile; short =
       after the name on the maintenance page's Logbooks card): by hours when there is an hours limit, else by its date,
       else "No limit set" (it said "No hours limit set" for a part with no limit at all) */
    function partLeftWords(x, short) {
        if (!x) { return ''; }
        if (x.on_condition) { return short ? 'on condition' : 'Run on condition'; }
        if (x.tbo_hours) {
            return short ? Math.round(x.tbo_hours - x.tso).toLocaleString('en-GB') + ' h to overhaul'
                : h1(x.tbo_hours - x.tso > 0 ? x.tbo_hours - x.tso : 0) + ' h to the overhaul limit';
        }
        if (x.tbo_date) { return (short ? 'overhaul by ' : 'Overhaul by ') + McFmt.date(x.tbo_date); }
        return short ? 'no limit set' : 'No limit set';
    }
    /* the two limits, drawn the same on the aircraft page (read only) and in Maintenance (where they are changed) */
    function limits(x, rate) {
        var d = partDue(x, rate), oc = !!x.on_condition, L = { oc: oc, due: d };
        L.hours = d.hLeft === null ? { none: 'No hours limit set', s: h1(x.tso) + ' h since overhaul' }
            : { first: d.first === 'hours' && !oc, tone: oc ? '' : d.hTone, v: h1(Math.abs(d.hLeft)) + ' h', after: d.hLeft <= 0 ? 'over' : 'left',
                s: h1(x.tso) + ' of ' + (x.tbo_hours || 0).toLocaleString('en-GB') + ' h since overhaul', pct: pct(Math.max(0, d.hLeft), x.tbo_hours) };
        L.date = d.dLeft === null ? { none: 'No date set', s: x.date_fitted ? 'Fitted ' + McFmt.date(x.date_fitted) : 'Fitting day not recorded' }
            : { first: d.first === 'date' && !oc, tone: oc ? '' : d.dTone, v: McFmt.date(x.tbo_date), after: '', s: d.dLeft < 0 ? 'Passed ' + span(d.dLeft) + ' ago' : span(d.dLeft) + ' left', pct: pct(Math.max(0, d.dLeft), 4383) };
        if (oc) { L.say = 'oc'; }
        else if (d.none) { L.say = 'none'; L.kind = x.kind === 'propeller' ? 'propeller' : 'engine'; }   // it said "Only one limit is set" with none
        else if (d.hLeft === null || d.dLeft === null) { L.say = 'one'; }
        else {
            L.say = 'both';
            if (d.first && d.hDays !== null && d.hLeft > 0 && d.dLeft >= 0) {
                L.around = monthYear(McFmt.addDays(McFmt.today(), d.hDays));
                L.aroundWords = d.first === 'hours' ? 'before the date.' : 'after the date, so the date comes first.';
            }
        }
        return L;
    }
    function tagsOf(r) {
        var t = [];
        if (r.hidden) { t.push({ ic: 'fa-eye-slash', t: 'Hidden from the scheduler' }); }
        if (r.nav_only) { t.push({ ic: 'fa-compass', t: 'Nav only' }); }
        if (r.dual_only) { t.push({ ic: 'fa-user-friends', t: 'Dual only' }); }
        if (r.partsMissing) { t.push({ ic: 'fa-cog', t: r.partsMissing, warn: true }); }
        return t;
    }
    /* which fitted parts have no real details yet (a ToAviate placeholder, or a blank row): the words the aircraft's row,
       its What's due card and the fleet's "details not recorded" filter say (owner, 23 Nov 2026, N41) */
    function partsMissing(parts) {
        var e = false, p = false;
        (parts || []).forEach(function (x) { if (x && x.details_missing) { if (x.kind === 'engine') { e = true; } else { p = true; } } });
        return e && p ? 'Engine and propeller details not recorded' : e ? 'Engine details not recorded' : p ? 'Propeller details not recorded' : '';
    }
    /* at the aircraft's recent rate (hours a day over 14 days), when the hours run out */
    function runsOut(r) {
        var h = num(r.m && r.m.hours_remaining);
        if (!r.rate14 || h === null || h <= 0) { return null; }
        var n = Math.ceil(h / r.rate14);
        return { n: n, date: McFmt.addDays(McFmt.today(), n), rate: Math.round(r.rate14 * 10) / 10 };
    }
    function nextWords(m) { var c = CHECK[m && m.next_check_type]; return c ? c.t.toLowerCase() : 'next check'; }
    function burnSugg(type) { return TYPE_BURN[type] || null; }
    function endurance(burn, usable) { burn = num(burn); usable = num(usable); return burn > 0 && usable > 0 ? usable / burn : null; }
    /* a short list for <mc-pick> (no native select): [[v, t, s?]] */
    function pickList(arr) { return arr.map(function (o) { return angular.isArray(o) ? { v: o[0], t: o[1], s: o[2] || '' } : { v: o, t: o }; }); }
}

/* ═════════════ <flt-switch> — the hero's way to another aircraft (‹ picker ›) ═════════════
   <flt-switch planes="vm.planes" current="vm.p.id" mx="true" on-go="vm.hop(id)"> — planes = FltCore rows in the club's
   order; mx adds what is left to the next check to each aircraft's line. The page decides what "the same page" is. */
app.directive('fltSwitch', fltSwitchDirective);
fltSwitchDirective.$inject = ['McFmt'];
function fltSwitchDirective(McFmt) {
    return {
        restrict: 'E',
        scope: { planes: '=', current: '=', mx: '@', onGo: '&' },
        template:
            '<div class="flt-switch" role="group" aria-label="Move to another aircraft" ng-if="planes.length > 1">' +
              '<button type="button" class="flt-switch__step" ng-click="step(-1)" ng-disabled="!near(-1)" no-busy-guard ng-attr-title="{{ near(-1) ? \'Previous: \' + near(-1).reg : \'\' }}" aria-label="{{ near(-1) ? \'Previous aircraft: \' + near(-1).reg : \'This is the first aircraft\' }}"><i class="fas fa-chevron-left"></i></button>' +
              '<mc-ac-pick ng-model="s.id" key="id" list="list" bar label="Move to another aircraft" pick-id="flt-ac-switch" on-change="pick(value)"></mc-ac-pick>' +
              '<button type="button" class="flt-switch__step" ng-click="step(1)" ng-disabled="!near(1)" no-busy-guard ng-attr-title="{{ near(1) ? \'Next: \' + near(1).reg : \'\' }}" aria-label="{{ near(1) ? \'Next aircraft: \' + near(1).reg : \'This is the last aircraft\' }}"><i class="fas fa-chevron-right"></i></button>' +
            '</div>',
        link: function (scope) {
            scope.s = { id: '' };
            scope.list = [];
            function build() {
                var mx = scope.mx === 'true';
                scope.list = (scope.planes || []).map(function (x) {
                    var m = x.m || {}, h = parseFloat(m.hours_remaining);
                    return { id: String(x.id), reg: x.reg, type: x.type, model: x.model, c: x.c,
                        sub: x.st.label + (mx && m.next_maintenance && !isNaN(h) ? ' · ' + McFmt.hm(Math.max(0, h)) + ' h / ' + McFmt.plural(Math.max(0, +m.days_remaining || 0), 'day') + ' left' : '') };
                });
            }
            function idx() { var c = String(scope.current); for (var i = 0; i < (scope.planes || []).length; i++) { if (String(scope.planes[i].id) === c) { return i; } } return -1; }
            scope.near = function (dir) { var i = idx(); return i < 0 ? null : (scope.planes || [])[i + dir] || null; };
            scope.step = function (dir) { var x = scope.near(dir); if (x) { scope.onGo({ id: x.id }); } };
            scope.pick = function (v) { if (v && String(v) !== String(scope.current)) { scope.onGo({ id: +v }); } scope.s.id = String(scope.current); };
            scope.$watch('current', function (v) { scope.s.id = v ? String(v) : ''; });
            scope.$watchCollection('planes', build);
        }
    };
}

/* ═════════════ fltSortable — drag a row by its handle (mouse or finger), the rows in between slide; Esc puts it back ═════════════
   <div flt-sortable on-move="vm.moveTo(id, to)"> … <div class="flt-sortrow" data-id> <button class="flt-grip" data-id> … */
app.directive('fltSortable', fltSortableDirective);
fltSortableDirective.$inject = ['$document'];
function fltSortableDirective($document) {
    return {
        restrict: 'A',
        scope: { onMove: '&' },
        link: function (scope, element) {
            var drag = null, root = element[0], doc = $document[0];
            function rowsOf() { return Array.prototype.slice.call(root.querySelectorAll('.flt-sortrow')); }
            function down(ev) {
                var grip = ev.target.closest ? ev.target.closest('.flt-grip') : null;
                if (!grip || !root.contains(grip) || (ev.button != null && ev.button > 0)) { return; }
                var row = grip.closest('.flt-sortrow'), rows = rowsOf(), from = rows.indexOf(row);
                if (from < 0) { return; }
                ev.preventDefault();
                drag = { row: row, rows: rows, from: from, to: from, y0: ev.clientY, id: grip.getAttribute('data-id'), h: row.getBoundingClientRect().height,
                    mids: rows.map(function (r) { var b = r.getBoundingClientRect(); return b.top + b.height / 2; }) };
                row.classList.add('flt-drag'); doc.body.classList.add('flt-dragging');
                try { grip.setPointerCapture(ev.pointerId); } catch (e) { /* not every browser */ }
            }
            function move(ev) {
                if (!drag) { return; }
                var d = drag, dy = ev.clientY - d.y0, y = d.mids[d.from] + dy, to = d.from;
                d.rows.forEach(function (r, i) { if (i < d.from && y < d.mids[i]) { to = Math.min(to, i); } if (i > d.from && y > d.mids[i]) { to = Math.max(to, i); } });
                d.to = to; d.row.style.transform = 'translateY(' + dy + 'px)';
                d.rows.forEach(function (r, i) { if (r === d.row) { return; } var s = (to < d.from && i >= to && i < d.from) ? d.h : (to > d.from && i <= to && i > d.from) ? -d.h : 0; r.style.transform = s ? 'translateY(' + s + 'px)' : ''; });
            }
            function end(cancel) {
                if (!drag) { return; }
                var d = drag; drag = null; doc.body.classList.remove('flt-dragging');
                d.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('flt-drag'); });
                if (cancel || d.to === d.from) { return; }
                scope.$apply(function () { scope.onMove({ id: d.id, to: d.to }); });
            }
            function up() { end(false); }
            function cancel() { end(true); }
            function key(ev) { if (ev.key === 'Escape' && drag) { end(true); } }
            root.addEventListener('pointerdown', down);
            doc.addEventListener('pointermove', move);
            doc.addEventListener('pointerup', up);
            doc.addEventListener('pointercancel', cancel);
            doc.addEventListener('keydown', key, true);
            scope.$on('$destroy', function () {
                root.removeEventListener('pointerdown', down);
                doc.removeEventListener('pointermove', move);
                doc.removeEventListener('pointerup', up);
                doc.removeEventListener('pointercancel', cancel);
                doc.removeEventListener('keydown', key, true);
                doc.body.classList.remove('flt-dragging');
            });
        }
    };
}

/* ═════════════ flt-file — a hidden file input; the page's own button (a .ta-drop) opens it ═════════════
   <input type="file" class="flt-file" id="x" flt-file="vm.chosen(files)" accept="…" multiple>  ·  FltFiles.choose('x') */
app.directive('fltFile', fltFileDirective);
fltFileDirective.$inject = [];
function fltFileDirective() {
    return {
        restrict: 'A',
        scope: { fltFile: '&' },
        link: function (scope, element) {
            element.on('change', function () {
                var files = Array.prototype.slice.call(element[0].files || []);
                element[0].value = '';
                if (files.length) { scope.$apply(function () { scope.fltFile({ files: files }); }); }
            });
        }
    };
}
/* ═════════════ flt-colour-pick — the device's own colour picker (an <input type="color">), saved when it CLOSES ═════════════
   <input type="color" flt-colour-pick="vm.pickColour(value)" flt-colour-value="vm.colourHex()">. Final fix 10b (1 Dec 2026): only
   the `change` event (the picker closed on a colour) calls the page; `input` (fired at every step of a drag) is never listened to,
   which ng-change on a colour input would be. flt-colour-value keeps the input showing the aircraft's colour. */
app.directive('fltColourPick', fltColourPickDirective);
fltColourPickDirective.$inject = [];
function fltColourPickDirective() {
    return {
        restrict: 'A',
        scope: { fltColourPick: '&', fltColourValue: '&' },
        link: function (scope, element) {
            var el = element[0];
            scope.$watch(function () { return scope.fltColourValue(); }, function (v) {
                if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) && el.value.toLowerCase() !== v.toLowerCase()) { el.value = v.toLowerCase(); }
            });
            element.on('change', function () {
                var v = String(el.value || '').toLowerCase();
                if (/^#[0-9a-f]{6}$/.test(v)) { scope.$apply(function () { scope.fltColourPick({ value: v }); }); }
            });
        }
    };
}
app.factory('FltFiles', FltFiles);
FltFiles.$inject = ['$document'];
function FltFiles($document) {
    /* open the chooser from a press (synchronously, so the browser counts it as the user's) */
    return { choose: function (id) { var el = $document[0].getElementById(id); if (el) { el.click(); } } };
}

/* ═════════════ <flt-limits part rate> — the two overhaul limits, whichever comes first ═════════════ */
app.directive('fltLimits', fltLimitsDirective);
fltLimitsDirective.$inject = ['FltCore'];
function fltLimitsDirective(FltCore) {
    return {
        restrict: 'E',
        scope: { part: '=', rate: '=' },
        templateUrl: 'views/v2/mc_fleet/_limits.html',
        link: function (scope) {
            function build() { scope.L = scope.part ? FltCore.limits(scope.part, scope.rate) : null; }
            scope.$watch('part', build, true);
            scope.$watch('rate', build);
        }
    };
}

/* ═════════════ FltOrg — the "Maintained by" and "Invite an organisation" dialogs (fleet list + one aircraft) ═════════════
   FltOrg.install(vm, { clubId: fn, reload: fn }) adds vm.org = {…} and its handlers; views/v2/mc_fleet/_org_dialogs.html. */
app.factory('FltOrg', FltOrg);
FltOrg.$inject = ['$q', 'McFleetV2Data', 'ToastService', 'McFmt', 'FltCore'];
function FltOrg($q, McFleetV2Data, ToastService, McFmt, FltCore) {
    return { install: install };
    function install(vm, o) {
        var D = McFleetV2Data;
        vm.org = { dlg: null, p: null, pick: undefined, list: [], busy: false, iv: {}, ivErr: false, from: null };
        function shape(rows, ours) {
            return (rows || []).map(function (g) {
                var at = g.airfield ? g.airfield.title + (g.airfield.code ? ' (' + g.airfield.code + ')' : '') : '';
                var where = [at, g.town].filter(Boolean).join(' · ');
                var dist = g.distance_nm === null || g.distance_nm === undefined ? '' : +g.distance_nm < 1 ? ' · at your airfield' : ' · ' + Math.round(+g.distance_nm) + ' nm away';
                return { v: String(g.id), t: g.title, s: (where || g.post_code || 'Maintenance organisation') + dist, r: g.maintains_here ? g.maintains_here + ' of yours' : '',
                    q: [g.trading_as, g.approval_ref, g.town, g.post_code, g.airfield && g.airfield.code, g.airfield && g.airfield.title].filter(Boolean).join(' '),
                    grp: ours(g) ? 'Maintaining your aircraft now' : 'Nearest' + (vm.org.from ? ' to ' + vm.org.from : ''), ic: 'fa-tools' };
            });
        }
        function ours(g) { return +g.maintains_here > 0; }
        vm.orgOpen = function (p) {
            if (!p) { return; }
            vm.org.dlg = 'org'; vm.org.p = p; vm.org.pick = p.org ? String(p.org.id) : undefined; vm.org.none = false; vm.org.list = []; vm.org.loaded = false;
            D.organisations(o.clubId()).then(function (d) {
                if (d && d.nearest_from) { vm.org.from = d.nearest_from.title; }
                var rows = (d && d.organisations) || [];
                if (p.org && !rows.some(function (g) { return String(g.id) === String(p.org.id); })) { rows.unshift({ id: p.org.id, title: p.org.title, maintains_here: 1 }); }
                vm.org.list = shape(rows.sort(function (a, b) { return (ours(b) ? 1 : 0) - (ours(a) ? 1 : 0); }), ours);
                vm.org.loaded = true;
            });
        };
        vm.orgSearch = function (q) {
            return D.organisations(o.clubId(), q).then(function (d) { return { items: shape((d && d.organisations) || [], ours), more: '' }; });
        };
        vm.orgPicked = function (v) {
            vm.org.none = false;
            if (v && !vm.org.list.concat(vm.org.found || []).some(function (x) { return x.v === String(v); }) && !/^\d+$/.test(String(v))) {
                // a name that is not on ToAviate: the invitation, with the name filled in
                vm.inviteOpen(vm.org.p, String(v));
                return;
            }
        };
        vm.orgNobody = function () { vm.org.none = true; vm.org.pick = ''; };
        vm.orgChosenTitle = function () {
            if (vm.org.none) { return null; }
            var v = String(vm.org.pick || ''), it = vm.org.list.filter(function (x) { return x.v === v; })[0];
            return it ? it.t : (vm.org.p && vm.org.p.org && String(vm.org.p.org.id) === v ? vm.org.p.org.title : (v ? 'the organisation chosen' : null));
        };
        vm.orgDelta = function () {
            var p = vm.org.p || {}, t = vm.orgChosenTitle(), rows = [['Who can record checks for ' + p.reg, '', t ? 'Club admins + ' + t : 'Club admins only']];
            if (p.org && (vm.org.none || String(vm.org.pick || '') !== String(p.org.id))) { rows.push([p.org.title, '', 'Loses access today']); }
            return FltCore.memo(vm.org, 'delta', rows);
        };
        vm.orgSave = function () {
            var p = vm.org.p, v = vm.org.none ? '' : String(vm.org.pick || '');
            if (!p) { return; }
            if (!vm.org.none && (!v || (p.org && String(p.org.id) === v))) { vm.org.dlg = null; return; }
            var go = vm.org.none ? (p.org ? D.orgClear(p.id, o.clubId()) : $q.when({ success: true })) : D.orgSave(p.id, o.clubId(), +v);
            vm.org.busy = true;
            go.then(function (d) {
                vm.org.busy = false;
                if (!d || d.success === false) { ToastService.error('Not saved', (d && d.message) || 'The maintenance organisation could not be changed.'); return; }
                var t = vm.org.none ? null : vm.orgChosenTitle();
                ToastService.success('Saved', t ? t + ' now maintains ' + p.reg : p.reg + ' has no maintenance organisation');
                vm.org.dlg = null;
                if (o.reload) { o.reload(); }
            });
        };
        vm.inviteOpen = function (p, name) { vm.org.dlg = 'invite'; vm.org.p = p || null; vm.org.iv = { org: name || '', email: '', msg: '' }; vm.org.ivErr = false; };
        vm.inviteSend = function () {
            var iv = vm.org.iv || {};
            if (!/.+@.+\..+/.test(iv.email || '')) { vm.org.ivErr = true; return; }
            vm.org.busy = true;
            D.invite({ email: iv.email, organisation_name: iv.org || null, club_id: o.clubId(), plane_id: vm.org.p ? vm.org.p.id : null, message: iv.msg || null }).then(function (d) {
                vm.org.busy = false;
                if (!d || d.success === false) { ToastService.error('Invitation not sent', (d && d.message) || 'Please try again.'); return; }
                ToastService.success('Invitation sent', 'We emailed ' + iv.email + ' a link to set up their workspace.' + (vm.org.p ? ' They are linked to ' + vm.org.p.reg + ' once they join.' : ''));
                vm.org.dlg = null;
            });
        };
        vm.orgClose = function () { if (vm.org.busy) { return; } vm.org.dlg = null; };   // ×, backdrop, Esc: not while saving
        return vm;
    }
}

/* ═════════════ FltDoc — a certificate or a file, shown in the app's document viewer (<ta-doc-view> + TaDocFull) ═════════════ */
app.factory('FltDoc', FltDoc);
FltDoc.$inject = ['McFmt'];
function FltDoc(McFmt) {
    return {
        /* d = a FltCore.docs row, or {t, sub, file, route} */
        of: function (d, reg) {
            return { t: d.t, file: d.file, route: d.route, k: d.k, reg: reg,
                sub: d.sub || (d.expiry ? (d.days < 0 ? 'Expired ' : 'Expires ') + McFmt.date(d.expiry) : d.s || ''), pill: d.pill || null, crs: d.k === 'crs' };
        }
    };
}

/* ═════════════ the club and its fleet, for one page (every fleet page starts here) ═════════════ */
app.factory('FltPage', FltPage);
FltPage.$inject = ['$q', 'McClub', 'McRoles', 'McFleet', 'McFleetV2Data', 'FltCore'];
function FltPage($q, McClub, McRoles, McFleet, McFleetV2Data, FltCore) {
    var cache = {};
    return {
        clubId: function () { return McClub.id('ops'); },
        /* the fleet read (cached for the page's life + 30 s); seeds the shared aircraft pickers with this package's rows */
        fleet: function (clubId, force) {
            var c = String(+clubId || 0), e = cache[c];
            if (e && !force && (Date.now() - e.at) < 30000) { return e.promise; }
            e = cache[c] = { at: Date.now() };
            e.promise = McFleetV2Data.fleet(clubId).then(function (d) {
                if (!d || d.success === false) { delete cache[c]; return d || { success: false }; }
                var rows = (d.planes || []).map(FltCore.row);
                McFleet.seed(clubId, rows.map(function (r) { return { id: r.id, reg: r.reg, type: r.type, model: r.model, c: r.c, hidden: r.hidden, nav_only: r.nav_only, dual_only: r.dual_only, order: r.order, st: r.st, raw: r.raw }; }));
                return { success: true, rows: rows, can: d.can || {}, counts: d.counts || {}, partners: d.partners || [], unmaintained: d.unmaintained || [], needs: d.needs || [] };
            });
            return e.promise;
        },
        drop: function (clubId) { delete cache[String(+clubId || 0)]; McFleet.drop(clubId); },
        roles: function (clubId) { return McRoles.load(clubId); },
        title: function (clubId) { return McClub.title(clubId); }
    };
}

/* ═════════════════════════════════ FLEET (the list) ═════════════════════════════════ */
app.controller('McFleetListController', McFleetListController);
McFleetListController.$inject = ['$scope', '$state', '$stateParams', '$location', '$sce', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltOrg', 'McFmt', 'ToastService'];
function McFleetListController($scope, $state, $stateParams, $location, $sce, McFleetV2Data, FltCore, FltPage, FltOrg, McFmt, ToastService) {
    var vm = this, D = McFleetV2Data;
    /* ?needs=part_details (owner, 23 Nov 2026, N41): the list shows exactly the aircraft whose engine / propeller details
       are not recorded. It is the address of the home's "18 aircraft need their engine details" row, and the filter keeps
       the address in step (replace, never a new history entry), so a reload or a shared link shows the same list. */
    var NEEDS_PARTS = 'part_details';
    vm.clubId = FltPage.clubId();
    vm.F = FltCore; vm.fmt = McFmt;
    vm.who = FltCore.WHO;
    vm.loading = true; vm.err = null; vm.rows = []; vm.can = {}; vm.filter = $stateParams.needs === NEEDS_PARTS ? 'parts' : 'all'; vm.q = ''; vm.reorder = false; vm.adv = false; vm.confirm = null;
    vm.clubTitle = FltPage.title(vm.clubId) || 'the club';
    FltOrg.install(vm, { clubId: function () { return vm.clubId; }, reload: function () { load(true); } });

    function load(force) {
        if (!vm.clubId) { vm.loading = false; vm.err = 'No club is chosen. Pick your club in the header.'; return; }
        if (force) { FltPage.drop(vm.clubId); }
        FltPage.fleet(vm.clubId, force).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = (d && d.message) || 'The fleet could not be loaded.'; return; }
            vm.err = null; vm.rows = d.rows; vm.can = d.can; vm.counts = d.counts;
            vm.needs = needsOf(d);
            vm.partsLine = partsLineOf(d);
            vm.orgs = orgGroups();
        });
    }
    load();
    $scope.$on('mcClubChanged', function () { vm.clubId = FltPage.clubId(); load(true); });
    /* the address changed under the page (reloadOnSearch is off): follow ?needs, e.g. a link opened while the page shows */
    $scope.$on('$locationChangeSuccess', function () {
        if (!/\/manage_club\/planes$/.test($location.path())) { return; }
        var k = $location.search().needs === NEEDS_PARTS ? 'parts' : (vm.filter === 'parts' ? 'all' : vm.filter);
        if (k !== vm.filter && !vm.reorder) { vm.filter = k; }
    });

    function needsOf(d) {
        var byId = {}; vm.rows.forEach(function (r) { byId[r.id] = r; });
        return (d.needs || []).map(function (n) {
            /* two or more aircraft with no engine / propeller details are ONE row (owner, 23 Nov 2026, N41): it shows exactly
               those aircraft in the list below, where each says what it needs */
            if (n.status === 'part_details' && n.items) { return { tone: n.tone || '', icon: n.icon, t: n.text, s: n.sub || '', go: 'See them', group: true }; }
            var r = byId[(n.params || {}).plane_id], org = n.status === 'no_org', parts = n.status === 'part_details';
            /* part_details (22 Nov 2026, placeholder engines / propellers): its own line, and it opens Maintenance › Engine and
               propeller where "Enter the details" is (it showed the aircraft's status reason and opened its Overview) */
            return { tone: n.tone || '', icon: n.icon, t: n.text, s: org ? 'Nobody outside the club can record its checks' : parts ? 'Its make, model and serial number are placeholders' : (r ? r.st.why : ''), go: org ? 'Assign' : 'Open', plane: r, org: org, parts: parts };
        }).filter(function (n) { return n.plane || n.group; });
    }
    /* the words above the list while it shows only those aircraft: the server's own row ("18 aircraft need their engine and
       propeller details", or the one aircraft by name) */
    function partsLineOf(d) {
        var n = (d.needs || []).filter(function (x) { return x.status === 'part_details'; })[0];
        return n ? n.text : '';
    }
    vm.goNeed = function (item) {
        if (item && item.group) { vm.setFilter('parts'); return; }
        if (!item || !item.plane) { return; }
        if (item.org) { if (vm.can.manage) { vm.orgOpen(item.plane); } else { vm.open(item.plane); } return; }
        if (item.parts) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: item.plane.id, tab: 'parts' }); return; }
        vm.open(item.plane);
    };
    vm.count = function (k) {
        return k === 'attn' ? vm.rows.filter(function (r) { return r.st.tone !== 'good'; }).length : k === 'hidden' ? vm.rows.filter(function (r) { return r.hidden; }).length
            : k === 'parts' ? vm.rows.filter(function (r) { return !!r.partsMissing; }).length : vm.rows.length;
    };
    vm.shown = function () { return vm.rows.length - vm.count('hidden'); };
    vm.list = function () {
        var q = (vm.q || '').trim().toLowerCase();
        if (vm.reorder) { return vm.rows; }
        return vm.rows.filter(function (r) { return vm.filter === 'attn' ? r.st.tone !== 'good' : vm.filter === 'hidden' ? r.hidden : vm.filter === 'parts' ? !!r.partsMissing : true; })
            .filter(function (r) { return !q || (r.reg + ' ' + r.reg.replace(/-/g, '') + ' ' + r.model + ' ' + r.type).toLowerCase().indexOf(q) > -1; });
    };
    vm.setFilter = function (k) {
        vm.filter = k;
        $state.go('.', { needs: k === 'parts' ? NEEDS_PARTS : null }, { notify: false, location: 'replace' });
    };
    vm.open = function (r) {
        /* from the "details not recorded" list a row opens where the details are entered: Maintenance › Engine and propeller */
        if (vm.filter === 'parts' && r.partsMissing) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: r.id, tab: 'parts' }); return; }
        $state.go('dashboard.v2.mc_aircraft', { plane_id: r.id });
    };
    vm.add = function () { $state.go('dashboard.v2.mc_aircraft_add'); };
    vm.toMx = function () { $state.go('dashboard.v2.mc_maintenance'); };
    vm.sub = function (k) { if (k === 'mx') { vm.toMx(); } };

    /* reorder: drag (fltSortable) or the arrows, Done saves (planes/organise) */
    vm.toggleReorder = function () {
        if (!vm.reorder) { vm.reorder = true; vm.setFilter('all'); vm.q = ''; vm.order0 = vm.rows.map(function (r) { return r.id; }); return; }
        var changed = vm.rows.some(function (r, i) { return r.id !== vm.order0[i]; });
        if (!changed) { vm.reorder = false; return; }
        vm.saving = true;
        D.organise(vm.rows.map(function (r, i) { return { id: r.id, display_order: i }; })).then(function (d) {
            vm.saving = false;
            if (!d || d.success === false) { ToastService.error('Order not saved', (d && d.message) || 'Try again.'); return; }
            vm.reorder = false;
            ToastService.success('Order saved', 'The scheduler rows follow it.');
            FltPage.drop(vm.clubId);
        });
    };
    vm.moveTo = function (id, to) {
        var i = -1; vm.rows.forEach(function (r, k) { if (String(r.id) === String(id)) { i = k; } });
        if (i < 0 || to === i || to < 0 || to >= vm.rows.length) { return; }
        vm.rows.splice(to, 0, vm.rows.splice(i, 1)[0]);
    };
    vm.move = function (r, dir) { var i = vm.rows.indexOf(r); vm.moveTo(r.id, i + dir); };

    /* who maintains them: grouped by organisation, "Not assigned yet" first */
    function orgGroups() {
        var by = {}, keys = [];
        vm.rows.forEach(function (r) { var k = r.org ? String(r.org.id) : ''; if (!by[k]) { by[k] = { t: r.org ? r.org.title : '', planes: [] }; keys.push(k); } by[k].planes.push(r); });
        keys.sort(function (a, b) { return a === '' ? -1 : b === '' ? 1 : by[a].t < by[b].t ? -1 : 1; });
        return keys.map(function (k) { return by[k]; });
    }

    /* advanced logbook tools (POST v2 twins; the rebuild runs aircraft by aircraft) */
    vm.toggleAdv = function () { vm.adv = !vm.adv; vm.confirm = null; };
    vm.rebuildAll = function () {
        vm.confirm = null;
        var list = vm.rows.slice(), i = 0, failed = 0;
        vm.rb = { n: list.length, done: 0, steps: ['Rebuilding the logbooks', 'Checking every aircraft', 'Done'], step: 0 };
        function next() {
            if (i >= list.length) {
                vm.rb.step = 2;
                ToastService[failed ? 'warning' : 'success'](failed ? 'Logbooks rebuilt, with gaps' : 'Logbooks rebuilt', failed ? failed + ' aircraft could not be rebuilt. Try them again from their own page.' : 'Every airframe, engine and propeller logbook was recalculated.');
                vm.rb = null;
                return;
            }
            var r = list[i++];
            vm.rb.at = r.reg; vm.rb.step = i > 1 ? 1 : 0;
            D.rebuild(vm.clubId, r.id).then(function (d) { if (!d || d.success === false) { failed++; } vm.rb.done++; next(); });
        }
        next();
    };
    vm.fixUncombined = function () {
        vm.fixing = true;
        D.fixUncombined(vm.clubId).then(function (d) {
            vm.fixing = false;
            if (!d || d.success === false) { ToastService.error('Not done', (d && d.message) || 'Fix uncombined flights did not run.'); return; }
            ToastService.success('Done', 'Uncombined flights were checked on every tracker.');
        });
    };
    vm.html = function (s) { return $sce.trustAsHtml(s); };
}

/* ═════════════════════════════════ ADD AN AIRCRAFT ═════════════════════════════════
   Step 1: the registration (GET registration: in the fleet already? on the register?). Step 2: one page of cards with a
   checklist ("Before it can be added") → POST planes. */
app.controller('McFleetAddController', McFleetAddController);
McFleetAddController.$inject = ['$scope', '$state', '$stateParams', '$document', '$timeout', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltFiles', 'McFmt', 'ToastService'];
function McFleetAddController($scope, $state, $stateParams, $document, $timeout, McFleetV2Data, FltCore, FltPage, FltFiles, McFmt, ToastService) {
    var vm = this, D = McFleetV2Data;
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt;
    vm.clubTitle = FltPage.title(vm.clubId) || 'the club';
    vm.step = 'find'; vm.reg = ($stateParams.reg || '').toUpperCase(); vm.found = null; vm.finding = false; vm.can = {};
    vm.chargeList = FltCore.CHARGE_KEYS.map(function (k) { return { v: k, t: FltCore.CHARGE[k][0], s: FltCore.CHARGE[k][1] }; });
    vm.classList = FltCore.pickList(FltCore.CLASSES);
    vm.gearList = FltCore.pickList(FltCore.GEARS.map(function (g) { return [g, g.charAt(0).toUpperCase() + g.slice(1)]; }));
    vm.typeKeys = FltCore.CHECK_KEYS;
    vm.files = {};
    vm.pastOpts = { max: McFmt.today() };
    vm.f = fresh();
    vm.uploading = {};
    FltPage.fleet(vm.clubId).then(function (d) {
        if (d && d.success !== false) {
            vm.can = d.can; vm.rows = d.rows;
            var ct = {}; d.rows.forEach(function (r) { ct[r.charge] = (ct[r.charge] || 0) + 1; });
            vm.usualCharge = Object.keys(ct).sort(function (a, b) { return ct[b] - ct[a]; })[0] || null;
        }
    });
    if (vm.reg) { $timeout(function () { vm.find(); }); }

    function fresh() {
        return { manufacturer: '', type_name: '', plane_type: '', plane_class: 'SEP (land)', gear_type: 'tricycle', seats: '', year_built: '', serial_no: '', mtow: '', airframe_hours: '',
            eng_serial: '', eng_hours: '', eng_tso: '', eng_fitted: '', eng_tbo: '2000', eng_tbo_date: '', eng_oc: false, eng_make: '', eng_model: '', eng_cycles: '',
            prop_serial: '', prop_hours: '', prop_tso: '', prop_fitted: '', prop_tbo: '2000', prop_tbo_date: '', prop_oc: false, prop_make: '', prop_model: '',
            twin: false, parts_later: false, aw: 'cofa', arc_exp: '', last_type: '', last_date: '', hours_next: '', next_date: '', ins_exp: '', charge: '', rate: '',
            radio_exp: '', noise: '', show: false, engCycles: false };
    }
    vm.typed = function () { vm.reg = (vm.reg || '').toUpperCase(); vm.found = null; vm.recOnly = null; };
    vm.find = function () {
        var r = (vm.reg || '').toUpperCase().trim();
        if (r.replace(/[^A-Z0-9]/g, '').length < 3) { vm.found = { bad: true }; return; }
        vm.finding = true; vm.recOnly = null;
        D.registration(vm.clubId, r).then(function (d) {
            vm.finding = false;
            if (!d || d.success === false) { vm.found = { bad: true, message: d && d.message }; return; }
            vm.reg = d.registration || r;
            /* 4 Dec 2026 (owner "build 1+2"): the club has it for training records only (Training › Imports) — say what adding
               it to the fleet does; the server hands it over when it is added (TpcImport::hand_over_records_aircraft) */
            vm.recOnly = d.records_only || null;
            if (d.in_fleet) { vm.found = { dup: d.in_fleet }; return; }
            if (!d.register) { vm.found = { none: true }; return; }
            vm.found = { reg: d.register };
        });
    };
    vm.clearFound = function () { vm.reg = ''; vm.found = null; vm.recOnly = null; };
    vm.openDup = function () { $state.go('dashboard.v2.mc_aircraft', { plane_id: vm.found.dup.plane_id }); };
    /* the CAA register row (planes/aircraft) → what the pages read */
    function regView(R) {
        if (!R) { return null; }
        var eng = String(R.engine_name || '').split(' (')[0].trim(), ew = eng.split(' '), n = parseInt(R.number_of_engines, 10) || 1;
        var noise = /([\d.]+)\s*dB/i.exec(R.noise_level || '');
        return { manufacturer: FltCore.prettyMake(R.manufacturer), type_name: String(R.type_name || '').replace(/^-$/, ''), plane_type: R.icao_type || '', title: FltCore.prettyMake(R.aircraft_type || R.manufacturer || ''),
            year_built: R.year_built || '', serial_no: R.serial_number || '', mtow: parseFloat(R.mtow) || '', seats: parseInt(R.seats, 10) > 1 ? parseInt(R.seats, 10) : '',
            plane_class: (n > 1 ? 'MEP' : 'SEP') + ' (' + (/SEA|AMPHIB/i.test(R.aircraft_class || '') ? 'sea' : 'land') + ')', twin: n > 1,
            eng_make: FltCore.prettyMake(ew.shift() || ''), eng_model: ew.join(' '), prop_make: FltCore.prettyMake(R.propeller_manufacturer || ''), prop_model: R.propeller_name || '',
            noise: noise ? noise[1] : '', cofa: R.cofa_category || '', ptf: /permit/i.test(R.cofa_category || '') };
    }
    vm.rv = function () { return vm.found && vm.found.reg ? regView(vm.found.reg) : null; };
    /* the register row → the form (anything can still be changed) */
    vm.cont = function (manual) {
        var R = (!manual && vm.rv()) || {}, f = vm.f;
        ['manufacturer', 'type_name', 'plane_type', 'year_built', 'serial_no', 'mtow', 'seats', 'eng_make', 'eng_model', 'prop_make', 'prop_model', 'noise'].forEach(function (k) { f[k] = R[k] === undefined ? f[k] : R[k]; });
        f.plane_class = R.plane_class || f.plane_class; f.twin = !!R.twin; f.aw = R.ptf ? 'ptf' : 'cofa';
        vm.fromRegister = !manual && !!R.plane_type;
        vm.idEdit = !vm.fromRegister;
        vm.step = 'form';
        $document[0].documentElement.scrollTop = 0;
    };
    vm.backToFind = function () { vm.step = 'find'; };

    /* the checklist (the mockup's addChecks) */
    vm.checks = function () {
        var f = vm.f, ptf = f.aw === 'ptf';
        var partsDone = f.parts_later || !!(f.eng_serial && f.eng_make && f.eng_model && f.prop_serial && f.prop_make && f.prop_model && (!f.twin || (f.eng2_serial && f.prop2_serial)));
        return FltCore.memo(vm, 'checks', [
            { k: 'identity', t: 'What it is', done: !!(f.plane_type || '').trim(), sub: vm.fromRegister ? 'From the register' : 'The type at least' },
            { k: 'parts', t: 'Engine and propeller', done: partsDone, later: !!f.parts_later, part: !!(f.eng_serial || f.prop_serial), sub: f.parts_later ? 'Later, in Maintenance' : 'Serial numbers, hours and overhaul limits' },
            { k: 'cert', t: ptf ? 'Permit to fly' : 'CofA and ARC', done: !!f.arc_exp, sub: ptf ? 'When the certificate of validity expires' : 'When the ARC expires' },
            { k: 'maint', t: 'Last check and the next one', done: !!(f.last_type && f.last_date && FltCore.num(f.hours_next) !== null && f.next_date && !vm.datesBack()), part: !!f.last_type, sub: 'So the countdown starts right' },
            { k: 'ins', t: 'Insurance', done: !!f.ins_exp, sub: 'The expiry date' },
            { k: 'charge', t: 'What a flight costs', done: !!(f.charge && FltCore.num(f.rate) > 0), part: !!f.charge, sub: 'What is charged and the default price' },
            { k: 'extra', t: 'Radio licence and noise certificate', done: !!f.radio_exp, opt: true, sub: 'Optional' }
        ]);
    };
    vm.ck = function (k) { return vm.checks().filter(function (c) { return c.k === k; })[0]; };
    vm.need = function () { return vm.checks().filter(function (c) { return !c.opt; }); };
    vm.left = function () { return vm.need().filter(function (c) { return !c.done; }); };
    vm.doneN = function () { return vm.need().filter(function (c) { return c.done; }).length; };
    vm.ringOffset = function () { var C = 2 * Math.PI * 23; return C * (1 - vm.doneN() / vm.need().length); };
    vm.ringC = 2 * Math.PI * 23;
    vm.pctReady = function () { return Math.round(vm.doneN() / vm.need().length * 100); };
    vm.jump = function (k) { var el = $document[0].getElementById('add-' + k); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
    /* the 12-year overhaul date: filled in when the date fitted is chosen (form default only) */
    vm.fitted = function (k) { var f = vm.f; if (f[k + '_fitted'] && !f[k + '_tbo_date']) { f[k + '_tbo_date'] = McFmt.addMonths(f[k + '_fitted'], 144); } };
    vm.twelve = function (k) { var f = vm.f; return f[k + '_tbo_date'] && f[k + '_fitted'] && f[k + '_tbo_date'] === McFmt.addMonths(f[k + '_fitted'], 144); };
    vm.lastC = function () { return FltCore.CHECK[vm.f.last_type]; };
    /* the next check due before the last one was done (the server refuses it too) */
    vm.datesBack = function () { return !!(vm.f.last_date && vm.f.next_date && vm.f.next_date < vm.f.last_date); };
    vm.suggest = function () {
        var f = vm.f, c = vm.lastC(); if (!c || !c.hours) { return; }
        f.last_date = f.last_date || McFmt.today(); f.hours_next = String(c.hours); f.next_date = McFmt.addMonths(f.last_date, c.months);
        ToastService.success('Filled in', 'From the ' + c.t.toLowerCase() + '. Change them if your programme differs.');
    };
    vm.otherRate = function () {
        var k = vm.f.charge || vm.usualCharge, same = (vm.rows || []).filter(function (r) { return r.type === vm.f.plane_type && r.rate > 0; })[0];
        return same ? same.reg + ', your other ' + same.type + ', is ' + McFmt.money(same.rate) + '.' : '';
    };
    vm.chargeHint = function () { return vm.f.charge ? FltCore.CHARGE[vm.f.charge][1] + '.' : vm.usualCharge ? 'The other aircraft in your fleet are charged by ' + FltCore.CHARGE[vm.usualCharge][0].toLowerCase() + '.' : 'Choose how the time is counted.'; };
    vm.unitOf = function () { return vm.f.charge ? FltCore.CHARGE[vm.f.charge][2] : 'hour'; };

    /* files: chosen → uploaded to the temp store at once; sent with the add */
    vm.choose = function (id) { FltFiles.choose(id); };
    vm.chosen = function (key, files) {
        var file = files[0]; if (!file) { return; }
        vm.uploading[key] = true;
        D.upload(file).then(function (u) {
            vm.uploading[key] = false;
            if (!u || u.success === false) { ToastService.error('Upload failed', (u && u.message) || 'Try a PDF, JPG or PNG.'); return; }
            vm.files[key] = u;
        });
    };
    vm.unfile = function (key) { delete vm.files[key]; };
    function fileOf(key) { var u = vm.files[key]; return u ? { temp_path: u.temp_path, extension: u.extension, save_name: u.save_name, name: u.name } : null; }

    function part(k, kind) {
        var f = vm.f;
        return { make: f[k + '_make'], model: f[k + '_model'], serial_no: f[k + '_serial'], date_fitted: f[k + '_fitted'] || null, total_hours_at_start: FltCore.num(f[k + '_hours']) || 0,
            steo_hours_at_start: FltCore.num(f[k + '_tso']), cycles_at_start: kind === 'engine' ? (FltCore.num(f[k + '_cycles']) || 0) : undefined,
            tbo_hours: FltCore.num(f[k + '_tbo']), tbo_date: f[k + '_tbo_date'] || null, on_condition: !!f[k + '_oc'] };
    }
    vm.save = function () {
        var left = vm.left();
        if (left.length) {
            vm.tried = true;
            ToastService.warning(McFmt.plural(left.length, 'thing') + ' left', left[0].t);
            vm.jump(left[0].k);
            return;
        }
        var f = vm.f, ptf = f.aw === 'ptf';
        var body = {
            registration: vm.reg, manufacturer: f.manufacturer, type_name: f.type_name, plane_type: (f.plane_type || '').toUpperCase(), plane_class: f.plane_class, gear_type: f.gear_type,
            seats: FltCore.num(f.seats), year_built: f.year_built, serial_no: f.serial_no, mtow: FltCore.num(f.mtow), airframe_hours: FltCore.num(f.airframe_hours),
            airworthiness_type: f.aw, charge_type: f.charge, tacho_hour_fee: FltCore.num(f.rate), surcharge_type: 'none', surcharge_fee: 0, landing_fee: 0, touch_and_go_fee: 0,
            show: !!f.show, parts_later: !!f.parts_later,
            maintenance: { maintenance_type: f.last_type, check_date: f.last_date, hours_remaining: FltCore.num(f.hours_next), next_maintenance: f.next_date }
        };
        if (ptf) { body.maintenance.certificate_expiry = f.arc_exp; } else { body.maintenance.arc_expiry = f.arc_exp; }
        if (fileOf('cofa')) { body.maintenance.file = fileOf('cofa'); }
        /* the second upload: the ARC, or a permit aircraft's certificate of validity (its own file, Q49 a, 21 Nov 2026) */
        if (fileOf('arc')) { body.maintenance[ptf ? 'validity_file' : 'arc_file'] = [fileOf('arc')]; }
        if (f.ins_exp || fileOf('ins')) { body.insurance = { insurance_expiry: f.ins_exp, file: fileOf('ins') }; }
        if (f.radio_exp) { body.radio_licence = { radio_expiry: f.radio_exp, file: null }; }
        if (FltCore.num(f.noise) !== null) { body.noise_cert = { noise_level: FltCore.num(f.noise), file: null }; }
        if (!f.parts_later) {
            body.engine_1 = part('eng', 'engine'); body.propeller_1 = part('prop', 'propeller');
            if (f.twin) { body.engine_2 = part('eng2', 'engine'); body.propeller_2 = part('prop2', 'propeller'); }
        }
        vm.saving = true;
        D.add(vm.clubId, body).then(function (d) {
            vm.saving = false;
            if (!d || d.success === false) {
                ToastService.error(d && d.error === 'ALREADY_IN_FLEET' ? 'Already in your fleet' : 'Not added', (d && d.message) || 'The aircraft could not be added.');
                if (d && d.error === 'ALREADY_IN_FLEET') { vm.step = 'find'; vm.found = { dup: { plane_id: d.plane_id, registration: vm.reg } }; }
                else if (d && (d.field === 'check_date' || d.field === 'next_maintenance' || d.field === 'hours_remaining' || d.field === 'maintenance_type')) { vm.jump('maint'); }
                return;
            }
            FltPage.drop(vm.clubId);
            var ho = d.records_only_handed_over;   // 4 Dec 2026: it was here for training records only
            ToastService.success(vm.reg + ' added', (f.show ? 'It is on the scheduler.' : 'It is hidden until you show it.')
                + (ho ? ' Its ' + McFmt.plural(+ho.flights_kept || 0, 'earlier flight') + ' stay' + ((+ho.flights_kept === 1) ? 's' : '') + ' as training history.' : ''));
            $state.go('dashboard.v2.mc_aircraft', { plane_id: d.plane_id });
        });
    };
}

/* ═════════════════════════════════ ONE AIRCRAFT ═════════════════════════════════
   Five tabs (Overview · Details · Charges · Who can fly it · Documents), each card shows its values and edits in place;
   switches and colours save at once, anything with a price, a date or a file asks first. */
app.controller('McFleetAircraftController', McFleetAircraftController);
McFleetAircraftController.$inject = ['$scope', '$state', '$stateParams', '$q', '$sce', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltOrg', 'FltDoc', 'FltFiles', 'McFmt', 'ToastService', 'LicenceService', 'MedicalService', 'DifferencesService'];
function McFleetAircraftController($scope, $state, $stateParams, $q, $sce, McFleetV2Data, FltCore, FltPage, FltOrg, FltDoc, FltFiles, McFmt, ToastService, LicenceService, MedicalService, DifferencesService) {
    var vm = this, D = McFleetV2Data;
    var TABS = ['overview', 'details', 'charges', 'rules', 'docs'];
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt;
    vm.planeId = +$stateParams.plane_id;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'overview';
    vm.loading = true; vm.err = null; vm.edit = null; vm.f = {}; vm.hop = null; vm.can = {};
    vm.colours = FltCore.COLOURS;
    vm.tabs = [['overview', 'fa-th-large', 'Overview'], ['details', 'fa-id-card', 'Details'], ['charges', 'fa-pound-sign', 'Charges'], ['rules', 'fa-user-check', 'Who can fly it'], ['docs', 'fa-folder-open', 'Documents']];
    vm.classList = FltCore.pickList(FltCore.CLASSES);
    vm.gearList = FltCore.pickList(FltCore.GEARS.map(function (g) { return [g, g.charAt(0).toUpperCase() + g.slice(1)]; }));
    vm.tdList = FltCore.pickList(FltCore.TD.filter(function (t) { return t[0]; }));
    vm.surList = FltCore.pickList(Object.keys(FltCore.SUR).map(function (k) { return [k, FltCore.SUR[k]]; }));
    vm.curList = FltCore.pickList([['type', 'This type'], ['class', 'This class']]);
    FltOrg.install(vm, { clubId: function () { return vm.clubId; }, reload: function () { load(); } });

    function load() {
        vm.loading = !vm.a;
        D.journey(vm.clubId, vm.planeId, { days: 3 }).then(function (j) {
            var t = null;
            ((j && j.days) || []).some(function (d) { var fs = d.flights || []; for (var i = fs.length - 1; i >= 0; i--) { if (fs[i].tacho_end !== null && fs[i].tacho_end !== undefined && fs[i].tacho_end !== '') { t = FltCore.num(fs[i].tacho_end); return true; } } return false; });
            vm.tacho = t;
        });
        $q.all([D.aircraft(vm.clubId, vm.planeId), FltPage.fleet(vm.clubId)]).then(function (r) {
            var a = r[0], fl = r[1];
            vm.loading = false;
            if (fl && fl.success !== false) { vm.planes = fl.rows; }
            if (!a || a.success === false) { vm.err = (a && a.error === 'NOT_FOUND') ? 'notfound' : ((a && a.message) || 'This aircraft could not be loaded.'); return; }
            vm.err = null; vm.a = a; vm.can = a.can || {};
            vm.p = view(a);
            var hx = FltCore.hexOf(vm.p.colour);
            setColourList(hx);
            vm.hexIn = { v: hx, err: '' };
        });
    }
    load();
    $scope.$on('mcClubChanged', function () { $state.go('dashboard.v2.mc_fleet'); });

    function view(a) {
        var pl = a.plane || {}, c = a.club || {}, row = (vm.planes || []).filter(function (r) { return r.id === vm.planeId; })[0];
        var p = {
            id: vm.planeId, reg: pl.registration, type: pl.plane_type, model: FltCore.model(pl), cls: pl.plane_class || c.plane_class, seats: pl.seats,
            plane: pl, club: c, colour: FltCore.colourOf(pl.colour), hidden: +c.hidden_from_booking === 1,
            nav_only: +pl.nav_only === 1 || +c.nav_only === 1, dual_only: +pl.dual_only === 1 || +c.dual_only === 1, requires_check_a: +pl.requires_check_a === 1,
            charge: FltCore.chargeKey(c.charge_type), rate: FltCore.num(c.tacho_hour_fee) || 0, landing: FltCore.num(c.landing_fee) || 0, touch: FltCore.num(c.touch_and_go_fee) || 0,
            surcharge_type: c.surcharge_type && FltCore.SUR[c.surcharge_type] ? c.surcharge_type : 'none', surcharge_fee: FltCore.num(c.surcharge_fee) || 0,
            time_display: pl.time_display || '', accounting_ref: pl.accounting_ref || '', m: c.maintenance || {}, org: a.org || null, ahead: +a.bookings_ahead || 0,
            offline: a.offline || null, defects: a.defects || {}, fuel: a.fuel || {}, rate14: FltCore.num(a.rate_14d) || 0, prices: a.membership_prices || [],
            req: c.requirements || { licence: [], medical: [], differences: [] }, files: c.plane_documents || [], airworthiness_type: pl.airworthiness_type || c.airworthiness_type,
            shown: +c.hidden_from_booking !== 1,
            parts: FltCore.numbered([].concat(((a.parts || {}).engine || []), ((a.parts || {}).propeller || [])).map(FltCore.partView).filter(function (x) { return x && x.fitted !== false && !x.date_removed; }))
        };
        p.docs = FltCore.docs(angular.extend({ airworthiness_type: p.airworthiness_type }, c), a.noise);
        p.docs.forEach(function (d) { d.pill = FltCore.docPill(d); });
        var r = row || { raw: angular.extend({}, c, { airworthiness_type: p.airworthiness_type }), m: p.m, offline: p.offline, defects: p.defects };
        p.st = row ? row.st : FltCore.status({ raw: r.raw, offline: p.offline, defects: p.defects, m: p.m });
        p.withExp = p.docs.filter(function (d) { return d.expiry; });
        p.badDocs = p.withExp.filter(function (d) { return d.tone === 'bad'; });
        p.soonDocs = p.withExp.filter(function (d) { return d.tone === 'warn'; });
        p.tags = FltCore.tagsOf(p);
        return p;
    }
    vm.html = function (s) { return $sce.trustAsHtml(s); };
    vm.setTab = function (t) {
        if (vm.edit && dirty()) { vm.askTab = t; return; }
        vm.edit = null; vm.tab = t;
        $state.go('.', { tab: t === 'overview' ? null : t }, { notify: false, location: 'replace' });
    };
    vm.toMx = function () { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: vm.planeId }); };
    vm.toFleet = function () { $state.go('dashboard.v2.mc_fleet'); };

    /* the hero switcher: the same tab for the other aircraft; an edited card asks first */
    function dirty() { return vm.edit && JSON.stringify(vm.f) !== vm.f0; }
    vm.hopTo = function (id) {
        if (+id === vm.planeId) { return; }
        if (dirty()) { vm.hop = (vm.planes || []).filter(function (r) { return r.id === +id; })[0] || null; return; }
        go(id);
    };
    function go(id) { $state.go('dashboard.v2.mc_aircraft', { plane_id: id, tab: vm.tab === 'overview' ? null : vm.tab }); }
    vm.hopYes = function () { var h = vm.hop; vm.hop = null; vm.edit = null; if (h) { go(h.id); } };
    vm.hopNo = function () { vm.hop = null; };
    vm.editWhat = function () { return { identity: 'details', fuel: 'fuel figures', charges: 'charges', rules: 'requirements' }[vm.edit] || 'changes'; };

    vm.goMx = function (tab) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: vm.planeId, tab: tab || null }); };
    vm.orgP = function () { var p = vm.p; return { id: p.id, reg: p.reg, c: p.colour, org: p.org }; };
    vm.truthy = function (x) { return !!x; };
    vm.isImg = function (x) { return /\.(jpe?g|png|gif|webp|bmp)$/i.test((x && x.document) || ''); };
    vm.chargeTiles = function () {
        var p = vm.p; if (!p) { return []; }
        if (!p._tiles || p._tilesKey !== [p.charge, p.rate, p.landing, p.touch, p.surcharge_type, p.surcharge_fee].join('|')) {
            p._tilesKey = [p.charge, p.rate, p.landing, p.touch, p.surcharge_type, p.surcharge_fee].join('|');
            p._tiles = [{ icon: 'fa-pound-sign', k: 'Default per ' + FltCore.charge(p.charge)[2], v: McFmt.money(p.rate), s: FltCore.charge(p.charge)[0] },
                { icon: 'fa-plane-arrival', k: 'Landing', v: McFmt.money(p.landing), s: 'Each full-stop landing at home' },
                { icon: 'fa-sync-alt', k: 'Touch-and-go', v: McFmt.money(p.touch), s: 'Each one at home' },
                { icon: 'fa-gas-pump', k: 'Surcharge', v: p.surcharge_type === 'none' ? 'None' : McFmt.money(p.surcharge_fee), quiet: p.surcharge_type === 'none', s: p.surcharge_type === 'none' ? 'Nothing extra' : FltCore.SUR[p.surcharge_type] }];
        }
        return p._tiles;
    };

    /* ── switches and colours: save at once (the switch moves first, and goes back if the save is refused) ── */
    vm.toggleShow = function () {
        var p = vm.p, hide = !p.shown;
        D.toggleHidden(p.id, vm.clubId, hide).then(function (d) {
            if (!d || d.success === false) { p.shown = hide; ToastService.error('Not saved', (d && d.message) || 'Try again.'); return; }
            p.hidden = hide; p.club.hidden_from_booking = hide ? 1 : 0; FltPage.drop(vm.clubId);
            ToastService.success('Saved', hide ? p.reg + ' is hidden from the scheduler' : p.reg + ' is on the scheduler');
        });
    };
    vm.flag = function (k) {
        var p = vm.p, v = !!p[k], body = {}; body[k] = v ? 1 : 0;
        D.saveCard(vm.clubId, p.id, body).then(function (d) {
            if (!d || d.success === false) { p[k] = !v; ToastService.error('Not saved', (d && d.message) || 'Try again.'); return; }
            FltPage.drop(vm.clubId); ToastService.success('Saved', '');
        });
    };
    vm.isColour = function (hex) { return FltCore.hexOf(vm.p.colour) === hex; };
    vm.setColour = function (hex) {
        var p = vm.p;
        if (vm.colourSaving === hex) { return; }   // the same colour already on its way (Enter, then leaving the field)
        vm.colourSaving = hex;
        D.saveCard(vm.clubId, p.id, { colour: FltCore.rgba(hex, 0.75), bg_colour: FltCore.rgba(hex, 0.25) }).then(function (d) {
            vm.colourSaving = null;
            if (!d || d.success === false) { ToastService.error('Colour not saved', (d && d.message) || 'Try again.'); return; }
            p.colour = hex; setColourList(hex); vm.hexIn = { v: hex, err: '' }; FltPage.drop(vm.clubId); ToastService.success('Colour saved', '');
        });
    };
    /* final fix 10b (owner, 1 Dec 2026: "the aircraft colour on v2 should allow a custom selected colour"): the device's colour
       picker (saved when it closes: flt-colour-pick) or a typed hex (Enter / leaving the field). A colour that is not one of the
       eight is the first swatch, ticked; only one at a time. */
    vm.hexIn = { v: '', err: '' };
    vm.colourHex = function () { return vm.p ? FltCore.hexOf(vm.p.colour) : ''; };
    vm.pickColour = function (hex) { if (hex && hex !== vm.colourHex()) { vm.setColour(hex); } };
    vm.typedColour = function (leaving) {
        var s = String(vm.hexIn.v || '').trim(), m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
        if (!s && leaving) { vm.hexIn = { v: vm.colourHex(), err: '' }; return; }   // emptied and left: put the colour back
        if (!m) { vm.hexIn.err = 'Type a colour as #1e3a5f (3 or 6 digits, 0–9 and a–f).'; return; }
        var h = m[1].toLowerCase();
        if (h.length === 3) { h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); }
        vm.hexIn = { v: '#' + h, err: '' };
        if ('#' + h !== vm.colourHex()) { vm.setColour('#' + h); }
    };
    /* a row stripe of this colour is hard to see when its contrast with the card under it is below 1.5 : 1 — the light card
       (ta-base --ta-paper #ffffff) or the night card (ta-night.css --ta-paper #1e293b). Never blocks. */
    var NIGHT_PAPER = '#1e293b', LIGHT_PAPER = '#ffffff';
    function lum(hex) {
        var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    vm.colourHint = function () {
        var h = vm.colourHex();
        if (!/^#[0-9a-f]{6}$/.test(h)) { return ''; }
        if (contrast(h, LIGHT_PAPER) < 1.5) { return 'Very light: hard to see on a light screen.'; }
        if (contrast(h, NIGHT_PAPER) < 1.5) { return 'Very dark: hard to see at night.'; }
        return '';
    };
    function setColourList(hx) { vm.colours = hx && FltCore.COLOURS.indexOf(hx) < 0 ? [hx].concat(FltCore.COLOURS) : FltCore.COLOURS; }

    /* ── cards: view → Edit → Save (only that card's keys) ── */
    vm.startEdit = function (k) {
        var p = vm.p, pl = p.plane, f = {};
        if (k === 'identity') { f = { manufacturer: pl.manufacturer || '', type_name: pl.type_name === '-' ? '' : (pl.type_name || ''), plane_type: pl.plane_type || '', plane_class: pl.plane_class || '', gear_type: pl.gear_type || '', seats: pl.seats || '', year_built: pl.year_built || '', serial_no: pl.serial_no || '', mtow: pl.mtow || '', vp: +pl.vp === 1, rg: +pl.rg === 1, tb: +pl.tb === 1 }; }
        if (k === 'fuel') { vm.fuelErr = ''; f = { fuel_burn: p.fuel.burn > 0 ? (+p.fuel.burn).toFixed(1) : '', fuel_usable: p.fuel.usable > 0 ? (+p.fuel.usable).toFixed(1) : '' }; }
        if (k === 'charges') { f = { charge_type: p.charge, tacho_hour_fee: p.rate.toFixed(2), time_display: p.time_display || '', landing_fee: p.landing.toFixed(2), touch_and_go_fee: p.touch.toFixed(2), surcharge_type: p.surcharge_type, surcharge_fee: p.surcharge_fee.toFixed(2), accounting_ref: p.accounting_ref }; }
        if (k === 'rules') {
            var c = p.club;
            f = { req: angular.copy(p.req), min_total_hours: +c.min_total_hours || 0, min_hours_on_type: +c.min_hours_on_type || 0, min_hours_complex: +c.min_hours_complex || 0, currency_type: c.currency_type || 'type', currency_days: +c.currency_days || 0 };
            loadReqLists();
        }
        vm.f = f; vm.f0 = JSON.stringify(f); vm.edit = k; vm.hop = null; vm.reqAdd = null; vm.cardErr = null;
    };
    vm.cancelEdit = function () { vm.edit = null; vm.f = {}; vm.reqAdd = null; };
    vm.example = function (ct, rate) { return FltCore.example(ct, rate); };
    vm.burnSug = function () { return FltCore.burnSugg(vm.p && vm.p.type); };
    vm.useSug = function () { vm.f.fuel_burn = vm.burnSug().toFixed(1); vm.fuelErr = ''; };
    vm.endurance = function (burn, usable) { var e = FltCore.endurance(burn, usable); return e ? McFmt.hm(e) : null; };
    vm.g1 = function (n) { n = FltCore.num(n); return n === null ? '' : (Math.round(n * 10) / 10).toFixed(1); };
    vm.saveCard = function (k) {
        var f = vm.f, body = {};
        vm.cardErr = null;
        if (k === 'identity') {
            ['manufacturer', 'type_name', 'plane_type', 'plane_class', 'gear_type', 'year_built', 'serial_no'].forEach(function (x) { body[x] = f[x]; });
            body.seats = FltCore.num(f.seats); body.mtow = FltCore.num(f.mtow); body.vp = f.vp ? 1 : 0; body.rg = f.rg ? 1 : 0; body.tb = f.tb ? 1 : 0;
            if (!String(f.plane_type || '').trim()) { vm.cardErr = { field: 'plane_type', message: 'The ICAO type is required, such as C152.' }; return; }
        }
        if (k === 'charges') {
            body = { charge_type: f.charge_type, time_display: f.time_display || null, surcharge_type: f.surcharge_type, accounting_ref: f.accounting_ref || '' };
            var bad = null;
            ['tacho_hour_fee', 'landing_fee', 'touch_and_go_fee', 'surcharge_fee'].forEach(function (x) { var n = FltCore.num(f[x]); if (f[x] !== '' && (n === null || n < 0)) { bad = bad || x; } body[x] = n === null ? 0 : n; });
            if (bad) { vm.cardErr = { field: bad, message: 'Enter a price of £0.00 or more.' }; return; }
            // final check, 22 Nov 2026 night: a third decimal is refused here and by the server (it was rounded without a word)
            ['tacho_hour_fee', 'landing_fee', 'touch_and_go_fee', 'surcharge_fee'].forEach(function (x) { var n = FltCore.num(f[x]); if (n !== null && Math.abs(n * 100 - Math.round(n * 100)) > 0.000001) { bad = bad || x; } });
            if (bad) { vm.cardErr = { field: bad, message: 'Two decimal places at most, for example 189.50.' }; return; }
            if (!(FltCore.num(f.tacho_hour_fee) > 0)) { vm.cardErr = { field: 'tacho_hour_fee', message: 'Enter the default price.' }; return; }
        }
        if (k === 'rules') {
            body = { requirements: { licence: f.req.licence.map(function (x) { return { licence_id: x.licence_id, rating_id: x.rating_id }; }),
                medical: f.req.medical.map(function (x) { return { authority_id: x.authority_id, medical_component_id: x.medical_component_id }; }),
                differences: f.req.differences.map(function (x) { return { difference_id: x.difference_id }; }) },
                min_total_hours: FltCore.num(f.min_total_hours) || 0, min_hours_on_type: FltCore.num(f.min_hours_on_type) || 0, min_hours_complex: FltCore.num(f.min_hours_complex) || 0,
                currency_type: f.currency_type || 'type', currency_days: FltCore.num(f.currency_days) || 0 };
        }
        if (k === 'fuel') { return saveFuel(); }
        vm.saving = true;
        D.saveCard(vm.clubId, vm.planeId, body).then(function (d) {
            vm.saving = false;
            if (!d || d.success === false) {
                if (d && d.field) { vm.cardErr = { field: d.field, message: d.message }; ToastService.handledInline(); }
                ToastService.error('Not saved', (d && d.message) || 'Try again.');
                return;
            }
            if (d.aircraft) { vm.a = d.aircraft; vm.p = view(d.aircraft); }
            FltPage.drop(vm.clubId);
            vm.edit = null;
            ToastService.success({ identity: 'Details saved', charges: 'Charges saved', rules: 'Requirements saved' }[k], k === 'charges' ? 'They apply from the next book-in.' : '');
        });
    };
    function saveFuel() {
        var f = vm.f, fb = String(f.fuel_burn == null ? '' : f.fuel_burn).trim(), fu = String(f.fuel_usable == null ? '' : f.fuel_usable).trim(), nb = parseFloat(fb), nu = parseFloat(fu);
        if (fb !== '' && !(nb >= 1 && nb <= 60)) { vm.fuelErr = 'burn'; return; }
        if (fu !== '' && !(nu >= 1 && nu <= 60)) { vm.fuelErr = 'usable'; return; }
        vm.saving = true;
        D.saveFuel(vm.clubId, vm.planeId, { fuel_burn: fb === '' ? null : Math.round(nb * 10) / 10, fuel_usable: fu === '' ? null : Math.round(nu * 10) / 10 }).then(function (d) {
            vm.saving = false;
            if (!d || d.success === false) { vm.fuelErr = d && d.field === 'fuel_usable' ? 'usable' : 'burn'; ToastService.handledInline(); return; }
            vm.p.fuel = d.fuel || vm.p.fuel; vm.edit = null; FltPage.drop(vm.clubId);
            ToastService.success(vm.p.fuel.burn > 0 ? 'Fuel figures saved' : 'Fuel burn removed', vm.p.fuel.burn > 0 ? 'The Today page uses them from now on.' : '');
        });
    }

    /* requirements: the lists to add from (today's services), and the chips */
    var lists = null;
    function loadReqLists() {
        if (lists) { return; }
        lists = {};
        LicenceService.GetAll().then(function (d) { lists.licences = ((d && d.licences) || []).map(function (x) { return { v: String(x.id), t: x.abbreviation || x.title, s: x.title !== x.abbreviation ? x.title : '', raw: x }; }); });
        LicenceService.GetRatings().then(function (d) { lists.ratings = (angular.isArray(d) ? d : ((d && d.ratings) || [])).map(function (x) { return { v: String(x.id), t: x.abbreviation || x.title, s: x.title !== x.abbreviation ? x.title : '', raw: x }; }); });
        MedicalService.GetAuthority().then(function (d) { lists.authorities = (angular.isArray(d) ? d : ((d && d.authorities) || [])).map(function (x) { return { v: String(x.id), t: x.abbreviation || x.title, s: x.title || '', raw: x }; }); });
        MedicalService.GetComponents().then(function (d) { lists.components = (angular.isArray(d) ? d : ((d && d.components) || [])).map(function (x) { return { v: String(x.id), t: x.title, raw: x }; }); });
        DifferencesService.GetDifferences().then(function (d) { lists.differences = (angular.isArray(d) ? d : ((d && d.differences) || [])).map(function (x) { return { v: String(x.id), t: x.title, raw: x }; }); });
    }
    vm.lists = function () { return lists || {}; };
    vm.reqOpen = function (k) { vm.reqAdd = { k: k, a: '', b: '' }; };
    vm.reqDel = function (k, i) { vm.f.req[k].splice(i, 1); };
    vm.reqTake = function () {
        var r = vm.reqAdd, L = lists || {}, find = function (list, v) { return (list || []).filter(function (x) { return x.v === String(v); })[0]; };
        if (!r) { return; }
        if (r.k === 'licence') { var l = find(L.licences, r.a), g = find(L.ratings, r.b); if (!l || !g) { return; } vm.f.req.licence.push({ licence_id: +l.v, rating_id: +g.v, licence_title: l.t, rating_title: g.t }); }
        if (r.k === 'medical') { var au = find(L.authorities, r.a), co = find(L.components, r.b); if (!au || !co) { return; } vm.f.req.medical.push({ authority_id: +au.v, medical_component_id: +co.v, authority_title: au.t, medical_component_title: co.t }); }
        if (r.k === 'differences') { var df = find(L.differences, r.a); if (!df) { return; } vm.f.req.differences.push({ difference_id: +df.v, difference_title: df.t }); }
        vm.reqAdd = null;
    };
    vm.reqWords = {
        licence: function (x) { return (x.licence_title || 'Licence') + ' · ' + (x.rating_title || 'rating'); },
        medical: function (x) { return (x.authority_title || '') + ' ' + (x.medical_component_title || 'medical'); },
        differences: function (x) { return x.difference_title || 'Differences training'; }
    };
    vm.tdWord = function (k) { var t = FltCore.TD.filter(function (x) { return x[0] === (k || ''); })[0]; return (t || FltCore.TD[0])[1]; };

    /* ── documents: files for pilots (upload, rename, delete) and certificates (viewer) ── */
    vm.doc = null;
    vm.viewDoc = function (d) { vm.doc = angular.extend(FltDoc.of(d, vm.p.reg), { goLabel: 'Update in Maintenance', goArrow: true }); };
    vm.viewFile = function (x) { vm.doc = { t: x.title || x.document, sub: x.created_at ? 'Added ' + McFmt.date(x.created_at) : '', file: x.document, route: 'plane_documents' }; };
    vm.docClose = function () { vm.doc = null; };
    vm.docGo = function () { vm.doc = null; $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: vm.planeId, tab: 'certs' }); };
    vm.closeDlg = function () { if (vm.rm && vm.rm.busy) { return; } vm.dlg = null; vm.rm = null; };   // ×, backdrop, Esc: not while removing
    vm.choose = function (id) { FltFiles.choose(id); };
    vm.addFiles = function (files) {
        vm.filesBusy = true;
        $q.all(files.map(function (f) { return D.upload(f); })).then(function (ups) {
            var good = ups.filter(function (u) { return u && u.success !== false; });
            if (!good.length) { vm.filesBusy = false; ToastService.error('Upload failed', 'Try a PDF, JPG or PNG.'); return; }
            return D.docsAdd(vm.planeId, good.map(function (u) { return { temp_path: u.temp_path, extension: u.extension, save_name: u.save_name }; })).then(function (d) {
                vm.filesBusy = false;
                if (!d || d.success === false) { ToastService.error('Files not added', (d && d.message) || 'Try again.'); return; }
                ToastService.success(McFmt.plural(good.length, 'file') + ' added', 'Pilots can open ' + (good.length === 1 ? 'it' : 'them') + ' from Aircraft status.');
                load();
            });
        });
    };
    vm.renameStart = function (x) { vm.renaming = x.id; vm.renameTo = x.title || ''; };
    vm.renameSave = function (x) {
        var t = (vm.renameTo || '').trim(); if (!t) { return; }
        D.docRename(x.id, t).then(function (d) {
            if (!d || d.success === false) { ToastService.error('Not renamed', (d && d.message) || 'Try again.'); return; }
            x.title = t; vm.renaming = null; ToastService.success('Renamed', '');
        });
    };
    vm.fileDel = function (x) {
        D.docDelete(x.id).then(function (d) {
            if (!d || d.success === false) { ToastService.error('Not deleted', (d && d.message) || 'Try again.'); return; }
            vm.confirm = null; vm.p.files = vm.p.files.filter(function (z) { return z.id !== x.id; }); ToastService.success('File deleted', '');
        });
    };

    /* ── Remove from the club: the preview, one tick, the real cancellations ── */
    vm.rmOpen = function () {
        vm.dlg = 'remove'; vm.rm = { loading: true, ack: false };
        D.removal(vm.clubId, vm.planeId).then(function (d) {
            vm.rm.loading = false;
            if (!d || d.success === false) { vm.rm.err = (d && d.message) || 'What removing it would do could not be worked out.'; return; }
            vm.rm.d = d;
        });
    };
    vm.rmWhen = function (b) { return McFmt.day(b.start) + '|' + McFmt.time(b.start) + ' – ' + McFmt.time(b.end); };
    vm.rmYes = function () {
        var n = vm.rm.d ? vm.rm.d.bookings_ahead : 0;
        if (n > 0 && !vm.rm.ack) { return; }
        vm.rm.busy = true; vm.rm.step = 0;
        D.remove(vm.clubId, vm.planeId).then(function (d) {
            vm.rm.busy = false;
            if (!d || d.success === false) {
                if (d && d.error === 'BOOKINGS_NOT_CANCELLED') {
                    vm.rm.err = 'Some bookings could not be cancelled (' + McFmt.plural((d.not_cancelled || []).length, 'booking') + '), so ' + vm.p.reg + ' stays in the fleet. Try again: nobody is emailed twice.';
                    ToastService.handledInline();
                } else { ToastService.error('Not removed', (d && d.message) || 'Try again.'); }
                return;
            }
            FltPage.drop(vm.clubId);
            ToastService.success(vm.p.reg + ' removed from the club', d.cancelled ? McFmt.plural(d.cancelled + (d.cancelled_waiting || 0), 'booking') + ' cancelled and ' + McFmt.plural((d.emailed || {}).total || 0, 'member') + ' emailed.' : 'Its history is kept.');
            vm.dlg = null;
            $state.go('dashboard.v2.mc_fleet');
        });
    };
}
