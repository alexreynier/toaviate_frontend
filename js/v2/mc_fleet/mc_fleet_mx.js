/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Fleet · MAINTENANCE (package `fleet`; states in mc_fleet.js). Mockup: manage-club/maintenance.html.
   FltMx (the dialogs shared by What's due and one aircraft's maintenance: take offline, back online, extension, report a
   defect, sign off a fix, a certificate, correct a check, a workpack, replace / change the limits) · the planner
   (McFleetMxController) · one aircraft's maintenance (McFleetMxAircraftController) · Record a check (McFleetRecordController).
   Contract: mockups/v2-build/manage-club/fleet-be.md. Writes are for club admins / super admins / ToAviate staff
   (`can.manage` in every read); Ops staff read, and take an aircraft offline / put it back online (`can.offline`, owner,
   21 Nov 2026, Q10 a); a quiet line says who can do the rest.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ FltMx — the maintenance dialogs (views/v2/mc_fleet/_mx_dialogs.html) ═════════════
   FltMx.install(vm, { clubId: fn, plane: fn → the view of the aircraft the dialog is about, reload: fn(kind) }) */
app.factory('FltMx', FltMx);
FltMx.$inject = ['$q', 'McFleetV2Data', 'FltCore', 'FltFiles', 'McFmt', 'ToastService', 'DefectMediaService', '$rootScope', 'TaUtc'];
function FltMx($q, McFleetV2Data, FltCore, FltFiles, McFmt, ToastService, DefectMediaService, $rootScope, TaUtc) {
    var D = McFleetV2Data;
    return { install: install, engineerList: engineerList, wpNext: wpNext, wpView: wpView };

    /* the aircraft's maintenance times are UTC (owner, 22 Nov 2026: "all times are UTC"): defaults are UTC now / today */
    function nowTime() { return TaUtc.now().time; }
    /* now, down to the 5 minutes before it (a 5-minute field's default, never later than now) */
    function nowTime5() { return TaUtc.now5(); }
    function utcToday() { return TaUtc.now().day; }
    /* the engineers this club has used (GET engineers) → <mc-pick> items */
    function engineerList(rows) {
        return (rows || []).map(function (e) { return { v: e.name, t: e.name, s: e.licence_no ? 'Licence or approval ' + e.licence_no : '', lic: e.licence_no || '', ic: 'fa-user' }; });
    }
    function wpView(w) {
        if (!w) { return null; }
        return { id: +w.id, number: w.workpack_number || w.number || '', description: w.description || '', signatory: w.authorised_signatory || w.signatory || '',
            status: w.status || 'open', created: String(w.created_at || w.created || '').slice(0, 10), document: w.document || null, document_name: w.document_original_name || w.document_name || '',
            completed: w.completed_at ? String(w.completed_at).slice(0, 10) : '', completed_by: w.completed_by_name || '',   // who / when (E13, 22 Nov 2026)
            raw: w };
    }
    function wpNext(list) {
        var n = 0, pre = 'WP-';
        (list || []).forEach(function (w) { var m = /^(.*?)(\d+)$/.exec(w.number || ''); if (m && +m[2] > n) { n = +m[2]; pre = m[1]; } });
        var s = String(n + 1); while (s.length < 4) { s = '0' + s; }
        return pre + s;
    }

    function install(vm, o) {
        var X = vm.mx = { dlg: null, x: {}, err: false, busy: false, engineers: [] };
        function club() { return o.clubId(); }
        function P() { return o.plane(); }
        function done(kind) { X.dlg = null; X.busy = false; if (o.reload) { o.reload(kind); } }
        function fail(d, title) {
            X.busy = false;
            if (d && d.field) { X.fieldErr = { field: d.field, message: d.message }; ToastService.handledInline(); }
            ToastService.error(title || 'Not saved', (d && d.message) || 'Try again.');
        }
        function loadEngineers() {
            D.engineers(club()).then(function (d) { X.engineers = engineerList((d && d.engineers) || []); });
        }
        vm.mxEngineerPicked = function (v, target) {
            var e = X.engineers.filter(function (z) { return z.v === v; })[0];
            if (e && e.lic && !(target.lic || '').trim()) { target.lic = e.lic; }
        };
        vm.mxOpen = function (kind, arg) {
            X.dlg = kind; X.arg = arg; X.x = {}; X.err = false; X.fieldErr = null; X.busy = false; X.preview = null;
            var p = P();
            if (kind === 'offline') { X.x.until = McFmt.addDays(McFmt.today(), 2); X.x.ack = false; vm.mxPreview(); }
            if (kind === 'ext') { X.x.until = ''; loadEngineers(); }
            if (kind === 'defect') { X.x.sev = 3; X.x.files = []; }
            if (kind === 'fix') {
                X.d = arg; X.x = { text: '', by: '', lic: '', date: utcToday(), time: nowTime(), wpNo: '', wpAbout: 'Defect: ' + arg.defect };
                var open = (vm.workpacks || []).filter(function (w) { return w.status === 'open'; });
                X.x.mode = open.length ? 'open:' + open[0].id : 'new';
                loadEngineers();
            }
            if (kind === 'doc') { X.doc = arg; X.x = { until: '', issued: '', noise: '', time: nowTime(), release: utcToday() }; }
            if (kind === 'ev') {
                // the check's moment in UTC (check_date_utc: read through its own clock, 12 Dec 2026; a classic check was typed in
                // club time), so the "Time UTC" field holds UTC; the save says utc: true (McFleetV2Data)
                var e = arg, cd = String(e.check_date_utc || e.check_date || ''); X.ev = e;
                X.x = { type: e.maintenance_type, date: cd.slice(0, 10), time: cd.slice(11, 16), hours: e.hours_remaining,
                    expiry: e.expiry_date ? String(e.expiry_date).slice(0, 10) : '', by: e.checked_by || '', lic: e.checked_by_licence || '', notes: e.description || '' };
                loadEngineers();
            }
            if (kind === 'wp') { X.w = arg || null; X.x = { no: wpNext(vm.workpacks), sig: '', about: '' }; if (!arg) { loadEngineers(); } }
            if (kind === 'replace') {
                X.part = arg.part || null; X.kind = arg.kind; X.pos = arg.position || 1;
                var real = arg.part && !arg.part.placeholder;   // a placeholder's "Not recorded" is not carried to the new one
                X.x = { make: real ? arg.part.make : '', model: real ? arg.part.model : '', serial: '', hours: '0', tso: '', cycles: '', removed: utcToday(), fitted: utcToday(),
                    removedT: nowTime5(), fittedT: nowTime5(),   // a swap has a time (owner, 22 Nov 2026): now, for today
                    tbo: arg.part && arg.part.tbo_hours ? String(arg.part.tbo_hours) : '', by: McFmt.addMonths(McFmt.today(), 144), oc: false };
            }
            if (kind === 'details') {
                X.part = arg; X.kind = arg.kind;
                var ph = !!arg.placeholder;
                X.x = { make: ph ? '' : arg.make, model: ph ? '' : arg.model, serial: ph ? '' : arg.serial_no, hours: arg.hours_since_new_known ? String(arg.hours_at_fitting) : '',
                    tso: '', fitted: arg.date_fitted || '' };
            }
            if (kind === 'limits') {
                X.part = arg; X.kind = arg.kind;
                X.x = { tbo: arg.tbo_hours === null || arg.tbo_hours === undefined ? '' : String(arg.tbo_hours), by: arg.tbo_date || '', oc: !!arg.on_condition };
            }
            return p;
        };
        /* the × , a click on the backdrop and Esc (the shared ta-esc, N21 22 Nov 2026): never while it is saving */
        vm.mxClose = function () { if (X.busy) { return; } X.dlg = null; };
        vm.mxWpNext = function () { return wpNext(vm.workpacks); };
        vm.checkListAll = vm.checkListAll || FltCore.checkList(null);
        vm.mxP = function () { return P() || {}; };
        vm.pastOpts = vm.pastOpts || { max: McFmt.today() };
        // a day that goes with a UTC time (a sign-off, a release, a check's date): no later than the UTC day (12 Dec 2026); a part's
        // fitting / removal day and a document's issue day stay the club's day (pastOpts: the server's rule for those)
        vm.pastUtcOpts = vm.pastUtcOpts || { max: TaUtc.now().day };
        vm.futureOpts = vm.futureOpts || { min: McFmt.today() };
        vm.mxChoose = function (id) { FltFiles.choose(id); };
        /* one file → the temp store at once */
        vm.mxFile = function (key, files) {
            var f = files && files[0]; if (!f) { return; }
            X.up = X.up || {}; X.up[key] = true;
            D.upload(f).then(function (u) {
                X.up[key] = false;
                if (!u || u.success === false) { ToastService.error('Upload failed', (u && u.message) || 'Try a PDF, JPG or PNG.'); return; }
                X.x[key] = u;
            });
        };
        function fileOf(u) { return u ? { temp_path: u.temp_path, extension: u.extension, save_name: u.save_name, name: u.name } : null; }

        /* ── take offline: who is affected, then the v2 route (the same work as today's offline block; the Ops area) ── */
        vm.mxPreview = function () {
            var p = P(); if (!p || !X.x.until) { return; }
            X.preview = { loading: true };
            D.offlinePreview(club(), p.id, X.x.until).then(function (d) { X.preview = d && d.success !== false ? d : { err: (d && d.message) || 'Could not work out who is affected.' }; });
        };
        vm.mxOffline = function () {
            var p = P(), x = X.x, n = X.preview && X.preview.count;
            if (!x.until) { X.err = true; return; }
            if (n > 0 && !x.ack) { X.err = true; return; }
            X.busy = true;
            D.takeOffline(club(), p.id, { until: x.until, notes: (x.notes || '').trim() }).then(function (d) {
                if (!d || d.success === false) { return fail(d, 'Not taken offline'); }
                ToastService.success(p.reg + ' is offline', 'Until the end of ' + McFmt.day(x.until) + '.' + (n ? ' ' + McFmt.plural(n, 'booking') + ' moved to the waiting list and those members emailed.' : ''));
                done('offline');
            });
        };
        vm.mxOnline = function () {
            var p = P(); X.busy = true;
            D.backOnline(club(), p.id).then(function (d) {
                if (!d || d.success === false) { return fail(d, d && d.error === 'NOT_OFFLINE' ? 'Already online' : 'Not brought back'); }
                ToastService.success(p.reg + ' is back online', d.still_offline ? 'Another maintenance booking still grounds it until ' + McFmt.day(d.still_offline.until) + '.' : (d.promoted && d.promoted.length ? McFmt.plural(d.promoted.length, 'waiting booking') + ' took the freed time.' : ''));
                done('online');
            });
        };
        vm.mxStillBad = function () {
            var p = P(); if (!p) { return null; }
            var s = FltCore.status({ raw: p.raw || {}, offline: null, defects: p.defects, m: p.m });
            // memoised: a fresh object on every digest under ng-if looped the digest (found 22 Nov 2026 by the Esc walk:
            // "Back online" on an aircraft whose check is overdue threw $rootScope:infdig)
            return FltCore.memo(X, 'mxStillBad', s.tone === 'bad' ? s : null);
        };
        /* ── extension: more time on top of the last check (never a check) ── */
        vm.mxExtDelta = function () {
            var p = P(), m = p.m || {}, x = X.x, h = parseFloat(x.hours), okH = h > 0 && h <= 100, rows = [];
            var hr = FltCore.num(m.hours_remaining) || 0;
            rows.push(okH ? ['Hours to the next check', McFmt.hm(Math.max(0, hr)), McFmt.hm(Math.max(0, hr) + h)] : ['Hours to the next check', '', 'Unchanged']);
            rows.push(x.until && x.until > (m.next_maintenance || '') ? ['Next check due by', McFmt.date(m.next_maintenance), McFmt.date(x.until)] : ['Next check due by', '', 'Unchanged']);
            var arc = (p.docs || []).filter(function (d) { return d.k === 'arc'; })[0];
            rows.push([p.airworthiness_type === 'ptf' ? 'Permit to fly' : 'ARC', '', p.airworthiness_type === 'ptf' ? 'Not extended: a permit can’t be' : x.until && arc && arc.expiry && x.until > arc.expiry ? 'Counted as valid to ' + McFmt.date(x.until) : 'Unchanged']);
            rows.push(['Insurance and radio licence', '', 'Never extended']);
            return FltCore.memo(X, 'mxExtDelta', rows);
        };
        vm.mxExt = function () {
            var p = P(), x = X.x, h = parseFloat(x.hours), okH = h > 0 && h <= 100;
            if (!(x.by || '').trim() || !(okH || x.until) || (x.hours && !okH)) { X.err = true; return; }
            X.busy = true;
            D.maintenance(p.id, { extension: { maintenance_type: 'extension', extension_hours: okH ? h : null, extension_days: x.until || null,
                extension_granted: utcToday() + ' ' + nowTime() + ':00', checked_by: x.by.trim(), checked_by_licence: (x.lic || '').trim() || null, description: (x.notes || '').trim() } }).then(function (d) {
                if (!d || d.success === false) { return fail(d); }
                ToastService.success('Extension granted', 'For ' + p.reg + '.');
                done('ext');
            });
        };
        /* ── report a defect (the four stored severities) ── */
        vm.mxSevs = FltCore.SEV_KEYS.map(function (k, i) { var s = FltCore.SEV[k]; return { i: i, k: k, t: s.t, s: s.s, ic: s.ic }; });
        vm.mxDefFiles = function (files) { X.x.files = (X.x.files || []).concat(files); };
        vm.mxDefect = function () {
            var p = P(), x = X.x;
            if (!(x.text || '').trim()) { X.err = true; return; }
            X.busy = true;
            var me = ($rootScope.globals && $rootScope.globals.currentUser) || {};
            D.reportDefect({ plane_id: p.id, club_id: club(), defect: x.text.trim(), severity: FltCore.SEV_KEYS[x.sev == null ? 3 : x.sev], user_id: me.id }).then(function (d) {
                if (!d || d.success === false) { return fail(d, 'Not reported'); }
                var id = d.id || d.defect_id || d.insert_id || (d.defect && d.defect.id);
                var ups = id ? (x.files || []).map(function (f, i) { return DefectMediaService.UploadAndAttach(f, id, club(), i, me.id); }) : [];
                return $q.all(ups).then(function () {
                    ToastService.success('Defect reported', x.sev === 0 ? 'The club’s admins and the maintenance organisation are emailed.' : '');
                    if (x.sev === 0 && x.alsoOff) { done('defect'); vm.mxOpen('offline'); return; }
                    done('defect');
                });
            });
        };
        /* ── sign off a fix (never a check): what was done, the workpack, who signed and when ── */
        vm.mxFixDelta = function () {
            var x = X.x, w = (vm.workpacks || []).filter(function (z) { return 'open:' + z.id === x.mode; })[0], p = P();
            var rows = [['The defect', '', 'Fixed: members stop seeing it'], ['Airframe logbook', '', 'A “Defect rectified” entry'],
                ['Workpack', '', w ? 'Added to ' + w.number + (x.wpDone ? ', then marked as completed' : ', which stays open') : x.mode === 'new' ? 'A new one, filed as completed' : 'None'], ['Hours and date of the next check', '', 'Unchanged']];
            if (p && p.offline) { rows.push(['Offline until ' + McFmt.day(p.offline.until), '', 'Stays offline until you bring it back']); }
            return FltCore.memo(X, 'mxFixDelta', rows);
        };
        vm.mxFix = function () {
            var x = X.x, d = X.d;
            if (!(x.text || '').trim() || !(x.by || '').trim() || !x.date || (x.mode === 'new' && !(x.wpNo || '').trim())) { X.err = true; return; }
            X.fieldErr = null;
            if (TaUtc.later(x.date, x.time || '00:00', 5)) { X.fieldErr = { field: 'signed_at', message: 'That is later than now (' + nowTime() + ' UTC).' }; return; }
            var wp = x.mode === 'none' ? { mode: 'none' } : x.mode === 'new'
                ? angular.extend({ mode: 'new', number: x.wpNo.trim(), description: (x.wpAbout || '').trim() }, x.wpDoc ? { document_temp_path: x.wpDoc.temp_path, document_extension: x.wpDoc.extension, document_original_name: x.wpDoc.name } : {})
                : { mode: 'existing', id: +String(x.mode).split(':')[1] };
            var body = { work_done: x.text.trim(), signed_at: x.date + ' ' + (x.time || '00:00'), signed_by: x.by.trim(), licence_no: (x.lic || '').trim(), workpack: wp };
            if (wp.mode === 'existing' && x.wpDone) { body.complete_workpack = true; }   // "This completes workpack …" (N13, 22 Nov 2026)
            X.busy = true;
            D.signOff(club(), d.id, body).then(function (r) {
                if (!r || r.success === false) {
                    if (r && r.error === 'ALREADY_RESOLVED') { ToastService.handledInline(); X.dlg = null; ToastService.warning('Already fixed', 'Someone signed it off already.'); if (o.reload) { o.reload('fix'); } return; }
                    return fail(r, 'Not signed off');
                }
                var wd = body.complete_workpack ? r.workpack_completed : null;
                ToastService.success('Fix signed off', (wp.mode === 'new' ? 'Under ' + wp.number + '. ' : '') + 'It is in the airframe logbook.' + (wd ? ' ' + wd.number + ' is marked as completed.' : ''));
                if (body.complete_workpack && !wd) { ToastService.warning('Workpack still open', 'The fix is signed off, but the workpack was no longer open, so it was not marked as completed.'); }
                done('fix');
            });
        };
        /* the workpack chosen for a sign-off: changing it takes the "completes it" tick off */
        vm.mxFixMode = function (mode) { if (X.x.mode !== mode) { X.x.wpDone = false; } X.x.mode = mode; };
        /* ── a certificate: add / renew / update (each kind on its own route) ── */
        vm.mxDocHasExp = function () { var k = X.doc && X.doc.k; return ['noise', 'crs', 'cofa', 'permit'].indexOf(k) < 0; };
        vm.mxDocNeedsExp = function () { var k = X.doc && X.doc.k; return k === 'arc' || k === 'insurance' || k === 'validity'; };
        vm.mxDoc = function () {
            var p = P(), x = X.x, k = X.doc.k, file = fileOf(x.file);
            if (!file || (vm.mxDocNeedsExp() && !x.until) || (k === 'crs' && !x.release)) { X.err = true; return; }
            var go;
            if (k === 'cofa' || k === 'permit') { go = D.certificate(club(), p.id, { file: file, date_issued: x.issued || null }); }
            else if (k === 'crs') { go = D.crs({ plane_id: p.id, release_date: x.release, release_time: (x.time || '00:00') + ':00', file: file }); }
            else {
                var body = {};
                if (k === 'arc' || k === 'validity') { body.cert = { file: file, expiry: x.until, date_issued: x.issued || null }; }
                /* a permit's certificate of validity keeps its own file and leaves the permit's alone (Q49 a, 21 Nov 2026) */
                if (k === 'validity') { body.cert.document = 'validity'; }
                if (k === 'insurance') { body.insurance = { file: file, expiry: x.until, date_issued: x.issued || null }; }
                if (k === 'radio') { body.radio = { file: file, expiry: x.until || '' }; }
                if (k === 'noise') { body.noise_cert = { file: file, noise_level: FltCore.num(x.noise), date_issued: x.issued || null }; }
                go = D.maintenance(p.id, body);
            }
            X.busy = true;
            go.then(function (d) {
                if (!d || d.success === false || (d.documents_refused && d.documents_refused.length)) {
                    if (d && d.error === 'NO_VALIDITY') { X.noValidity = true; ToastService.handledInline(); X.busy = false; return; }
                    return fail(d && d.success !== false ? { message: 'The certificate was refused: ' + (d.documents_refused || []).join(', ') } : d, 'Certificate not saved');
                }
                ToastService.success('Certificate saved', 'The earlier one is kept in the history.');
                done('doc');
            });
        };
        /* ── correct a check or an extension (never deleted) ── */
        vm.mxEvSave = function () {
            var x = X.x, e = X.ev, isExt = e.maintenance_type === 'extension';
            if (!x.date) { X.err = true; return; }
            var body = { hours_remaining: FltCore.num(x.hours), description: x.notes || '', checked_by: (x.by || '').trim() || null, checked_by_licence: (x.lic || '').trim() || null,
                check_date: x.date + (x.time ? ' ' + x.time + ':00' : ''), expiry_date: x.expiry || null };
            if (!isExt) { body.maintenance_type = x.type; }
            X.busy = true;
            D.updateEvent(e.id, body).then(function (d) {
                if (!d || d.success === false) { return fail(d); }
                ToastService.success('Correction saved', 'It is logged with your name. The logbooks are recalculated.');
                done('ev');
            });
        };
        /* ── workpacks: new, complete / reopen, archive ── */
        vm.mxWpNew = function () {
            var p = P(), x = X.x;
            if (!(x.no || '').trim()) { X.err = true; return; }
            var body = { club_id: club(), plane_id: p.id, workpack_number: x.no.trim(), authorised_signatory: (x.sig || '').trim(), description: (x.about || '').trim(), status: 'open' };
            if (x.doc) { body.document_temp_path = x.doc.temp_path; body.document_extension = x.doc.extension; body.document_original_name = x.doc.name; }
            X.busy = true;
            D.createWorkpack(body).then(function (d) {
                if (!d || d.success === false) { return fail(d, 'Workpack not created'); }
                ToastService.success('Workpack ' + body.workpack_number + ' created', '');
                done('wp');
            });
        };
        vm.mxWpAct = function (act) {
            var w = X.w; if (!w) { return; }
            X.busy = true;
            var go = act === 'archive' ? D.archiveWorkpack(w.id) : D.updateWorkpack(w.id, { status: act === 'complete' ? 'completed' : 'open' });
            go.then(function (d) {
                if (!d || d.success === false) { return fail(d); }
                ToastService.success(w.number + (act === 'archive' ? ' archived' : act === 'complete' ? ' completed' : ' reopened'), '');
                done('wp');
            });
        };
        /* ── engine & propeller: replace (or fit into an empty slot), change the limits ── */
        vm.mxReplaceDelta = function () {
            var x = X.x, nm = X.kind === 'engine' ? 'Engine' : 'Propeller', rows = [];
            rows.push([nm + ' logbook', '', 'A new one starts at ' + (String(x.hours || '').trim() || '0') + ' h' + (x.fitted && x.fittedT ? ' on ' + McFmt.date(x.fitted) + ' at ' + x.fittedT + ' UTC' : '')]);
            if (X.part) { rows.push(['The old logbook', '', 'Closed' + (x.removed && x.removedT ? ' on ' + McFmt.date(x.removed) + ' at ' + x.removedT + ' UTC' : '') + ' and kept']); }
            if (X.part && x.removed && x.removedT && x.fitted && x.fittedT) {
                rows.push(['Flights that day', '', x.removed === x.fitted
                    ? 'Taking off before ' + x.removedT + ' UTC: the old one. From ' + x.fittedT + ' UTC: the new one'
                    : 'The old one until ' + McFmt.date(x.removed) + ' at ' + x.removedT + ' UTC, the new one from ' + McFmt.date(x.fitted) + ' at ' + x.fittedT + ' UTC']);
            }
            rows.push(['Overhaul due', '', x.oc ? 'On condition' : !x.tbo && !x.by ? 'No limit set' : (x.tbo ? 'At ' + x.tbo + ' h' : 'No hours limit') + (x.by ? ' or by ' + McFmt.date(x.by) : '')]);
            rows.push(['Airframe hours and the next check', '', 'Unchanged']);
            return FltCore.memo(X, 'mxReplaceDelta', rows);
        };
        /* the swap's time, checked here as the server checks it: never later than now, the old one can't come off before it
           went on, the new one can't go on before the old one came off (a flight belongs to the one fitted at its take-off) */
        function swapTimeError(x) {
            var rem = X.part ? x.removed + ' ' + x.removedT : null, fit = x.fitted + ' ' + x.fittedT, late = 'That is later than now (' + nowTime() + ' UTC).';
            if (X.part && TaUtc.later(x.removed, x.removedT, 5)) { return { field: 'removed_time', message: late }; }
            if (TaUtc.later(x.fitted, x.fittedT, 5)) { return { field: 'part.fitted_time', message: late }; }
            if (X.part && X.part.date_fitted && X.part.fitted_time && rem < X.part.date_fitted + ' ' + X.part.fitted_time) {
                return { field: 'removed_time', message: 'The ' + X.kind + ' coming off was fitted on ' + McFmt.date(X.part.date_fitted) + ' at ' + X.part.fitted_time + ' UTC: it can’t have come off before that.' };
            }
            if (X.part && fit < rem) { return { field: 'part.fitted_time', message: 'The new ' + X.kind + ' can’t go on before the old one came off (' + McFmt.date(x.removed) + ' at ' + x.removedT + ' UTC).' }; }
            return null;
        }
        vm.mxReplace = function () {
            var p = P(), x = X.x;
            X.fieldErr = null;
            if (!(x.serial || '').trim() || !(x.make || '').trim() || !(x.model || '').trim() || !x.fitted || !x.fittedT || (X.part && (!x.removed || !x.removedT))) { X.err = true; return; }
            var te = swapTimeError(x);
            if (te) { X.fieldErr = te; return; }
            var body = { kind: X.kind, position: X.pos, part: { make: x.make.trim(), model: x.model.trim(), serial_no: x.serial.trim(), date_fitted: x.fitted, fitted_time: x.fittedT,
                total_hours_at_start: FltCore.num(x.hours) || 0, steo_hours_at_start: FltCore.num(x.tso), cycles_at_start: FltCore.num(x.cycles) || 0,
                tbo_hours: FltCore.num(x.tbo), tbo_date: x.by || null, on_condition: !!x.oc } };
            if (X.part) { body.date_removed = x.removed; body.removed_time = x.removedT; }
            X.busy = true;
            D.replace(club(), p.id, body).then(function (d) {
                if (!d || d.success === false) { return fail(d, 'Not fitted'); }
                ToastService.success('New ' + X.kind + ' fitted', 'Its logbook starts on ' + McFmt.date(x.fitted) + ' at ' + x.fittedT + ' UTC' + (X.part ? '; the old one is kept.' : '.'));
                done('replace');
            });
        };
        /* ── "details not recorded": the real make, model, serial (and, if known, its hours and fitting day) ── */
        vm.mxDetailsDelta = function () {
            var part = X.part, x = X.x, rows = [];
            rows.push(['Make and model', part.placeholder ? 'Not recorded' : ((part.make || '') + ' ' + (part.model || '')).trim() || 'Not recorded', ((x.make || '') + ' ' + (x.model || '')).trim() || '…']);
            rows.push(['Serial number', part.placeholder ? 'To check' : (part.serial_no || 'Not recorded'), (x.serial || '').trim() || '…']);
            if (String(x.hours || '').trim() !== '' && (!part.hours_since_new_known || FltCore.num(x.hours) !== part.hours_at_fitting)) {
                rows.push(['Hours since new when fitted', part.hours_since_new_known ? FltCore.h1(part.hours_at_fitting) + ' h' : 'Not recorded', FltCore.h1(FltCore.num(x.hours)) + ' h']);
            }
            if (x.fitted && x.fitted !== part.date_fitted) { rows.push(['Fitted', McFmt.date(part.date_fitted) || 'Not recorded', McFmt.date(x.fitted)]); }
            rows.push(['Airframe hours and the next check', '', 'Unchanged']);
            return FltCore.memo(X, 'mxDetailsDelta', rows);
        };
        vm.mxDetails = function () {
            var x = X.x, h = String(x.hours || '').trim();
            X.fieldErr = null;
            if (!(x.make || '').trim() || !(x.model || '').trim() || !(x.serial || '').trim()) { X.err = true; return; }
            if (h !== '' && (FltCore.num(h) === null || FltCore.num(h) < 0)) { X.fieldErr = { field: 'total_hours_at_start', message: 'Its total hours when fitted must be a number of hours.' }; return; }
            var body = { make: x.make.trim(), model: x.model.trim(), serial_no: x.serial.trim() };
            if (h !== '') { body.total_hours_at_start = FltCore.num(h); }
            if (X.kind === 'engine' && String(x.tso || '').trim() !== '') { body.steo_hours_at_start = FltCore.num(x.tso); }
            if (x.fitted && x.fitted !== X.part.date_fitted) { body.date_fitted = x.fitted; }
            X.busy = true;
            D.details(club(), X.kind, X.part.id, body).then(function (d) {
                if (!d || d.success === false) { return fail(d, 'Details not saved'); }
                ToastService.success((X.kind === 'engine' ? 'Engine' : 'Propeller') + ' details saved', '');
                done('details');
            });
        };
        vm.mxLimDelta = function () {
            var part = X.part, x = X.x, rows = [], t = FltCore.num(x.tbo);
            rows.push(t !== (part.tbo_hours === undefined ? null : part.tbo_hours) ? ['Overhaul by hours', part.tbo_hours ? part.tbo_hours.toLocaleString('en-GB') + ' h' : 'Not set', t ? t.toLocaleString('en-GB') + ' h' : 'Not set'] : ['Overhaul by hours', '', 'Unchanged']);
            rows.push((x.by || null) !== (part.tbo_date || null) ? ['Overhaul by date', part.tbo_date ? McFmt.date(part.tbo_date) : 'Not set', x.by ? McFmt.date(x.by) : 'Not set'] : ['Overhaul by date', '', 'Unchanged']);
            if (!!x.oc !== !!part.on_condition) { rows.push(['On condition', '', x.oc ? 'Yes: no warning when a limit passes' : 'No: warnings come back']); }
            rows.push(['Bookings', '', 'Never blocked by an overhaul limit']);
            return FltCore.memo(X, 'mxLimDelta', rows);
        };
        vm.mxSug12 = function () { return X.part && X.part.date_fitted ? McFmt.addMonths(X.part.date_fitted, 144) : ''; };
        vm.mxLimits = function () {
            var x = X.x, t = FltCore.num(x.tbo);
            if (x.tbo !== '' && x.tbo !== null && (t === null || t < 0)) { X.err = true; return; }
            X.busy = true;
            D.limits(club(), X.kind, X.part.id, { tbo_hours: t, tbo_date: x.by || null, on_condition: !!x.oc }).then(function (d) {
                if (!d || d.success === false) { return fail(d, d && d.error === 'NOT_FITTED' ? 'It has come off' : 'Limits not saved'); }
                ToastService.success('Overhaul limits saved', '');
                done('limits');
            });
        };
        return vm;
    }
}

/* ═════════════ the view of one aircraft for the maintenance pages (GET planes/{plane} + its fleet row) ═════════════ */
app.factory('FltMxView', FltMxView);
FltMxView.$inject = ['FltCore', 'McFmt'];
function FltMxView(FltCore, McFmt) {
    return { of: of, lastCheck: lastCheck, sumLines: sumLines, figs: figs };
    function of(a, row) {
        var pl = a.plane || {}, c = a.club || {}, parts = a.parts || {};
        var p = {
            id: +a.plane_id, reg: pl.registration, type: pl.plane_type, model: FltCore.model(pl), cls: pl.plane_class, plane: pl, club: c, raw: angular.extend({}, c, { airworthiness_type: pl.airworthiness_type }),
            c: FltCore.colourOf(pl.colour), m: c.maintenance || {}, org: a.org || null, ahead: +a.bookings_ahead || 0, offline: a.offline || null, defects: a.defects || {},
            rate14: FltCore.num(a.rate_14d) || 0, airworthiness_type: pl.airworthiness_type || c.airworthiness_type, requires_check_a: +pl.requires_check_a === 1,
            planned: a.planned || [],   /* planned maintenance, the next three (9 Dec 2026) */
            /* today's airframe total (the server's LogbookHours rule, 22 Nov 2026); pl.airframe_hours is only the starting figure */
            airframe_hours: FltCore.num(pl.airframe_total !== undefined ? pl.airframe_total : pl.airframe_hours), nav_only: +pl.nav_only === 1, dual_only: +pl.dual_only === 1, hidden: +c.hidden_from_booking === 1
        };
        p.engines = (parts.engine || []).map(FltCore.partView); p.props = (parts.propeller || []).map(FltCore.partView);
        p.docs = FltCore.docs(p.raw, a.noise); p.docs.forEach(function (d) { d.pill = FltCore.docPill(d); });
        p.withExp = p.docs.filter(function (d) { return d.expiry; });
        p.badDocs = p.withExp.filter(function (d) { return d.tone === 'bad'; });
        p.soonDocs = p.withExp.filter(function (d) { return d.tone === 'warn'; });
        p.st = row ? row.st : FltCore.status({ raw: p.raw, offline: p.offline, defects: p.defects, m: p.m });
        p.tags = FltCore.tagsOf(p);
        return p;
    }
    function lastCheck(events) { return (events || []).filter(function (e) { return e.maintenance_type !== 'extension' && e.maintenance_type !== 'created'; })[0] || null; }
    /* What's due: the hours and days figures of one aircraft */
    function figs(r) {
        var m = r.m || {}, h = FltCore.num(m.hours_remaining), dd = FltCore.num(m.days_remaining), c = FltCore.CHECK[m.next_check_type] || { hours: 50 }, ro = FltCore.runsOut(r);
        return {
            none: !m.next_maintenance,
            h: { tone: FltCore.hoursTone(h), v: McFmt.hm(Math.max(0, h || 0)), s: ro ? 'about ' + McFmt.day(ro.date) + ' at ' + ro.rate + ' h a day' : r.offline ? 'not flying' : 'flown ' + McFmt.hm(FltCore.num(m.hours_flown_since_check) || 0) + ' since the check', pct: FltCore.pct(Math.max(0, h || 0), c.hours || 50) },
            d: { tone: FltCore.daysTone(dd), v: Math.max(0, dd || 0), s: m.next_maintenance ? 'by ' + McFmt.date(m.next_maintenance) : 'no date set', pct: FltCore.pct(Math.max(0, dd || 0), 182) }
        };
    }
    /* What's due: the summary lines (Next · Certificates · Defects · Last check · Overhaul) */
    function sumLines(r) {
        var m = r.m || {}, out = [], ext = m.extension;
        var nx = FltCore.check(m.next_check_type).t;
        out.push({ k: 'Next', ic: 'fa-wrench', tone: ext ? 'warn' : '', html: '<b>' + (m.next_check_type ? nx : 'The next check') + '</b>' +
            (ext ? ' · extended' + (ext.until ? ' to ' + McFmt.date(ext.until) : '') + (ext.hours ? (ext.until ? ' and +' : ': +') + ext.hours + ' h' : '') + (ext.granted_by ? ' by ' + esc(ext.granted_by) : '') : m.next_check_reason === 'certificate' ? ' · the ' + (r.airworthiness_type === 'ptf' ? 'certificate of validity' : 'ARC') + ' runs out first, so that is the date' : '') });
        var dl = (r.docs || []).filter(function (d) { return d.expiry; });
        if (dl.length) {
            var worst = dl.slice().sort(function (a, b) { return a.days - b.days; })[0];
            out.push({ k: 'Certificates', ic: 'fa-file-alt', tone: worst.days < 0 ? 'bad' : worst.days <= 30 ? 'warn' : '', html: dl.map(function (d) {
                var n = d.k === 'arc' ? 'ARC' : d.k === 'validity' ? 'Permit' : d.k === 'insurance' ? 'Insurance' : 'Radio';
                return d.days < 0 ? '<b>' + n + ' expired ' + McFmt.date(d.expiry) + '</b>' : d.days <= 30 ? '<b>' + n + ' ' + McFmt.plural(d.days, 'day') + '</b>' : n + ' ' + McFmt.date(d.expiry);
            }).join(' · ') });
        }
        var df = r.defects || {}, open = +df.open || 0, nf = +df.no_fly || 0, dfr = +df.deferred || 0;
        out.push({ k: 'Defects', ic: 'fa-tools', tone: nf ? 'bad' : open ? 'warn' : '', html: open ? '<b>' + McFmt.plural(open, 'open defect') + '</b>' + (nf ? ' (' + nf + ' no fly)' : '') + (dfr ? ' · ' + dfr + ' deferred' : '') : dfr ? dfr + ' deferred' : 'None reported' });
        out.push({ k: 'Last check', ic: 'fa-history', tone: '', html: m.anchor_check_date ? McFmt.date(m.anchor_check_date) : 'Nothing on record' });
        var ov = (r.parts || []).filter(function (x) { return x && x.overhaul && x.overhaul.due_soon && !x.on_condition; });
        if (ov.length) {
            out.push({ k: 'Overhaul', ic: 'fa-cogs', tone: ov.some(function (x) { return (x.overhaul.hours_left !== null && x.overhaul.hours_left <= 0) || (x.overhaul.days_left !== null && x.overhaul.days_left < 0); }) ? 'bad' : 'warn',
                html: ov.map(function (x) { var o = x.overhaul; return '<b>' + x.label + '</b> ' + (o.hours_left === null || o.hours_left === undefined ? '' : o.hours_left <= 0 ? 'over its hours' : FltCore.h1(o.hours_left) + ' h left') + (x.tbo_date ? (o.hours_left === null ? 'by ' : ' or by ') + McFmt.date(x.tbo_date) : ''); }).join(' · ') });
        }
        return out;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
}

/* ═════════════════════════════════ WHAT'S DUE (the planner) ═════════════════════════════════ */
app.controller('McFleetMxController', McFleetMxController);
McFleetMxController.$inject = ['$scope', '$state', '$sce', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltMx', 'FltMxView', 'McFmt', 'FltPlan'];
function McFleetMxController($scope, $state, $sce, McFleetV2Data, FltCore, FltPage, FltMx, FltMxView, McFmt, FltPlan) {
    var vm = this;
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt; vm.who = FltCore.WHO; vm.P = FltPlan;
    /* Book maintenance (owner, 9 Dec 2026): the bar's (aircraft chosen in the dialog) or one row's (that aircraft) */
    vm.plan = null;
    vm.planOpen = function (r) { vm.plan = { club: vm.clubId, plane: r ? r.id : null, fixed: !!r }; };
    vm.planSaved = function () { vm.plan = null; load(true); };
    vm.loading = true; vm.rows = []; vm.filter = 'all'; vm.q = ''; vm.can = {};
    vm.cur = null;
    FltMx.install(vm, { clubId: function () { return vm.clubId; }, plane: function () { return vm.cur; }, reload: function () { load(true); } });
    vm.html = function (s) { return $sce.trustAsHtml(s); };
    function urg(r) { return r.st.tone === 'bad' ? 0 : r.st.tone === 'warn' ? 1 : 2; }
    function load(force) {
        if (force) { FltPage.drop(vm.clubId); }
        FltPage.fleet(vm.clubId, force).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = (d && d.message) || 'The fleet could not be loaded.'; return; }
            vm.err = null; vm.can = FltCore.canOf(d.can);
            vm.rows = d.rows.slice().sort(function (a, b) { return urg(a) - urg(b) || (FltCore.num(a.m.hours_remaining) || 0) - (FltCore.num(b.m.hours_remaining) || 0); });
            vm.rows.forEach(function (r) { r.u = urg(r); r.figs = FltMxView.figs(r); r.sum = FltMxView.sumLines(r); });
        });
    }
    load();
    vm.n = function (k) { return vm.rows.filter(function (r) { return k === 'bad' ? r.u === 0 : k === 'warn' ? r.u === 1 : k === 'defects' ? +(r.defects || {}).open > 0 : true; }).length; };
    vm.list = function (g) {
        var q = (vm.q || '').trim().toLowerCase();
        return vm.rows.filter(function (r) { return r.u === g; })
            .filter(function (r) { return vm.filter === 'bad' ? r.u === 0 : vm.filter === 'warn' ? r.u === 1 : vm.filter === 'defects' ? +(r.defects || {}).open > 0 : true; })
            .filter(function (r) { return !q || (r.reg + ' ' + r.reg.replace(/-/g, '') + ' ' + r.model + ' ' + r.type).toLowerCase().indexOf(q) > -1; });
    };
    vm.anyShown = function () { return vm.list(0).length + vm.list(1).length + vm.list(2).length > 0; };
    vm.groups = [[0, 'Can’t fly, or overdue', 'Sort these first'], [1, 'Coming up', 'Within 5 flying hours, 10 days, or a certificate inside 30 days'], [2, 'In hours', 'Nothing to do']];
    vm.open = function (r) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: r.id }); };
    vm.record = function (id) { vm.mx.dlg = null; $state.go('dashboard.v2.mc_record_check', { plane_id: id }); };
    vm.dlgFor = function (kind, r) { vm.cur = r; vm.mxOpen(kind); };
    vm.toFleet = function () { $state.go('dashboard.v2.mc_fleet'); };
    /* "Record a check" on the bar: which aircraft was checked? */
    vm.recFor = { id: '' };
    vm.recForOpen = function () { vm.recFor = { id: '' }; vm.mx.dlg = 'recfor'; };
    vm.recForRow = function () { var id = +vm.recFor.id; return vm.rows.filter(function (r) { return r.id === id; })[0] || null; };
    vm.recForList = function () {
        return vm.rows.map(function (r) {
            var m = r.m || {}, h = FltCore.num(m.hours_remaining);
            return { id: String(r.id), reg: r.reg, type: r.type, model: r.model, c: r.c, sub: r.st.label + (m.next_maintenance && h !== null ? ' · ' + McFmt.hm(Math.max(0, h)) + ' h / ' + McFmt.plural(Math.max(0, +m.days_remaining || 0), 'day') + ' left' : ''),
                r: FltCore.CHECK[m.next_check_type] ? FltCore.CHECK[m.next_check_type].short + ' next' : '' };
        });
    };
    $scope.$watchCollection(function () { return vm.rows; }, function () { vm.recList = vm.recForList(); });
}

/* ═════════════════════════════════ ONE AIRCRAFT'S MAINTENANCE ═════════════════════════════════ */
app.controller('McFleetMxAircraftController', McFleetMxAircraftController);
McFleetMxAircraftController.$inject = ['$scope', '$state', '$stateParams', '$q', '$sce', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltMx', 'FltMxView', 'FltDoc', 'McFmt', 'ToastService', 'AircraftChecksService', 'FltPlan'];
function McFleetMxAircraftController($scope, $state, $stateParams, $q, $sce, McFleetV2Data, FltCore, FltPage, FltMx, FltMxView, FltDoc, McFmt, ToastService, AircraftChecksService, FltPlan) {
    var vm = this, D = McFleetV2Data;
    var TABS = ['overview', 'defects', 'certs', 'parts', 'history', 'books'];
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt;
    vm.planeId = +$stateParams.plane_id;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'overview';
    vm.loading = true; vm.can = {}; vm.defects = []; vm.events = []; vm.workpacks = []; vm.showOld = false; vm.evType = 'all'; vm.adv = false; vm.confirm = null;
    FltMx.install(vm, { clubId: function () { return vm.clubId; }, plane: function () { return vm.p; }, reload: function () { load(); } });
    vm.html = function (s) { return $sce.trustAsHtml(s); };

    function load() {
        $q.all([D.aircraft(vm.clubId, vm.planeId), FltPage.fleet(vm.clubId, true), D.defects(vm.clubId, vm.planeId, true), D.events(vm.planeId), D.workpacks(vm.planeId), D.parts(vm.clubId, vm.planeId)])
            .then(function (r) {
                var a = r[0], fl = r[1];
                vm.loading = false;
                if (fl && fl.success !== false) { vm.planes = fl.rows; }
                if (!a || a.success === false) { vm.err = (a && a.error === 'NOT_FOUND') ? 'notfound' : ((a && a.message) || 'This aircraft could not be loaded.'); return; }
                vm.err = null; vm.can = FltCore.canOf(a.can);
                var row = (vm.planes || []).filter(function (x) { return x.id === vm.planeId; })[0];
                vm.p = FltMxView.of(a, row);
                vm.defects = ((r[2] && r[2].defects) || []); vm.signoffReady = !!(r[2] && r[2].signoff_ready);
                vm.events = ((r[3] && r[3].maintenance_events) || []);
                vm.workpacks = ((r[4] && r[4].workpacks) || []).map(FltMx.wpView);
                var pr = r[5] || {};
                vm.parts = { engines: FltCore.numbered(((pr.engines || {}).fitted || []).map(FltCore.partView)), props: FltCore.numbered(((pr.propellers || {}).fitted || []).map(FltCore.partView)),
                    earlier: (((pr.engines || {}).earlier || []).concat((pr.propellers || {}).earlier || [])).map(FltCore.partView), slots: pr.slots || { engine: { 1: true }, propeller: { 1: true } } };
                vm.last = FltMxView.lastCheck(vm.events);
                var twin = /^ME/.test(vm.p.cls || '') || !!((vm.parts.slots.engine || {})['2']);
                vm.emptySlots = [];
                [['engine', vm.parts.engines], ['propeller', vm.parts.props]].forEach(function (k) {
                    [1, 2].forEach(function (pos) {
                        if (pos === 2 && !twin) { return; }
                        var has = k[1].some(function (x) { return (+x.position || 1) === pos; });
                        if (!has) { vm.emptySlots.push({ key: k[0] + pos, kind: k[0], pos: pos }); }
                    });
                });
                vm.evTypes = ['all'].concat(Object.keys(vm.events.reduce(function (o, e) { o[e.maintenance_type] = 1; return o; }, {})));
                vm.partsDue = vm.parts.engines.concat(vm.parts.props).filter(function (x) { return FltCore.partDue(x, vm.p.rate14).tone; }).length;
                vm.ro = FltCore.runsOut(vm.p);
                if (vm.tab === 'books') { loadBooks(); }
            });
        loadPlans();
        D.journey(vm.clubId, vm.planeId, { days: 1 }).then(function (j) {
            var f = j && j.days && j.days[0] && j.days[0].flights;
            var last = f && f.length ? f[f.length - 1] : null;
            vm.tacho = last && last.tacho_end !== null && last.tacho_end !== undefined && last.tacho_end !== '' ? FltCore.num(last.tacho_end) : null;
            vm.lastFlight = last;
        });
    }
    load();
    vm.setTab = function (t) { vm.tab = t; $state.go('.', { tab: t === 'overview' ? null : t }, { notify: false, location: 'replace' }); if (t === 'books') { loadBooks(); } };
    vm.hopTo = function (id) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: id, tab: vm.tab === 'overview' ? null : vm.tab }); };
    vm.toPlanner = function () { $state.go('dashboard.v2.mc_maintenance'); };
    vm.record = function () { $state.go('dashboard.v2.mc_record_check', { plane_id: vm.planeId }); };
    /* "Book maintenance" on the Planned maintenance card: the planned-maintenance dialog, the next check's words filled in.
       (Was vm.hangar behind "Book the hangar slot" on the next-check card; owner, 9 Dec 2026: one button, on the Planned maintenance card.) */
    vm.bookMx = function () { var k = vm.p && vm.p.m && vm.p.m.next_check_type; vm.planOpen(FltCore.CHECK[k] ? { what: FltCore.CHECK[k].t } : null); };

    /* ── Planned maintenance (owner, 9 Dec 2026): what is on now and ahead (GET maintenance_bookings), Book / Change / Cancel ── */
    vm.P = FltPlan; vm.plan = null; vm.plans = null; vm.plansEnded = []; vm.planAsk = null; vm.planBusy = null;
    function loadPlans() {
        D.planList(vm.clubId, vm.planeId).then(function (d) {
            if (!d || d.success === false) { vm.plans = []; vm.plansErr = (d && d.message) || 'The planned maintenance could not be loaded.'; return; }
            vm.plansErr = null; vm.plans = d.planned || []; vm.plansEnded = d.ended || [];
        });
    }
    vm.planOpen = function (extra) { vm.planAsk = null; vm.plan = angular.extend({ club: vm.clubId, plane: vm.planeId, fixed: true }, extra || {}); };
    vm.planChange = function (p) { vm.planOpen({ item: p }); };
    vm.planSaved = function () { vm.plan = null; load(); };
    vm.planLen = function (p) { return FltPlan.lenWords(p.minutes); };
    vm.planCancel = function (p) {
        vm.planBusy = p.booking_id;
        D.planCancel(vm.clubId, p.booking_id).then(function (d) {
            vm.planBusy = null; vm.planAsk = null;
            if (!d || d.success === false) { ToastService.handledInline(); ToastService.error('Not cancelled', (d && d.message) || 'Try again.'); loadPlans(); return; }
            var back = (d.promoted || []).length, away = +d.moved_away || 0;
            ToastService.success(d.back_online ? vm.p.reg + ' is back online' : 'Maintenance cancelled',
                (back ? McFmt.plural(back, 'waiting booking') + ' came back.' : 'No waiting booking came back.') + (away ? ' ' + (away === 1 ? 'The one' : 'The ' + away) + ' moved to ' + (away === 1 ? 'another aircraft stays' : 'other aircraft stay') + ' there.' : ''));
            load();
        });
    };
    vm.book = function (k, part) {
        if (k === 'journey') { $state.go('dashboard.v2.mc_journey_log', { plane_id: vm.planeId }); return; }
        if (k === 'airframe') { $state.go('dashboard.v2.mc_airframe_logbook', { plane_id: vm.planeId }); return; }
        if (!part) { return; }
        if (k === 'engine') { $state.go('dashboard.v2.mc_engine_logbook', { plane_id: vm.planeId, engine_id: part.id }); }
        else { $state.go('dashboard.v2.mc_propeller_logbook', { plane_id: vm.planeId, prop_id: part.id }); }
    };
    vm.chk = function (k) { return FltCore.check(k); };
    /* a check's time of release, '' when none was recorded (a date-only record, 00:00:00: the day alone is shown) */
    vm.timeOf = function (s) { var t = String(s || '').slice(11, 16); return t && t !== '00:00' ? McFmt.time(s) : ''; };
    vm.hoursLeft = function () { return FltCore.num((vm.p.m || {}).hours_remaining); };
    vm.daysLeft = function () { return FltCore.num((vm.p.m || {}).days_remaining); };
    vm.extDays = function (e) { return e && e.until ? McFmt.daysFrom(e.until) : null; };
    /* the document whose date can set the next check: the ARC, or a permit aircraft's certificate of validity */
    vm.arcWord = function () { return vm.p && vm.p.airworthiness_type === 'ptf' ? 'certificate of validity' : 'ARC'; };
    vm.allowed = function () { var l = vm.last; return l ? FltCore.num(l.hours_remaining) : null; };
    /* defects: live (open + deferred) first, the fixed ones behind a switch */
    vm.evById = function (id) { return vm.events.filter(function (e) { return +e.id === +id; })[0] || null; };
    vm.liveText = function () { return vm.live().map(function (d) { return d.defect; }).join(' · '); };
    vm.live = function () { return vm.defects.filter(function (d) { return d.status === 'open' || d.status === 'deferred'; }); };
    vm.fixed = function () { return vm.defects.filter(function (d) { return d.status === 'resolved' || d.status === 'closed'; }); };
    vm.openNoFly = function () { return vm.defects.filter(function (d) { return d.status === 'open' && d.no_fly; }); };
    vm.sev = function (d) { return FltCore.sev(d.severity); };
    vm.defer = function (d) {
        var to = d.status === 'deferred' ? 'open' : 'deferred';
        D.setDefectStatus(d.id, to).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not saved', (r && r.message) || 'Try again.'); return; }
            d.status = to; ToastService.success(to === 'deferred' ? 'Deferred to the next check' : 'Reopened', '');
        });
    };
    vm.wpOpen = function (id) { var w = vm.workpacks.filter(function (z) { return z.id === +id; })[0]; if (w) { vm.mxOpen('wp', w); } };
    vm.wpDoc = function (w) { vm.mx.dlg = null; vm.doc = { t: 'Workpack ' + (w.number || ''), sub: w.description || '', file: w.document, route: 'maintenance_workpacks' }; };
    vm.wpChecks = function (w) { return vm.events.filter(function (e) { return +e.workpack_id === w.id; }); };
    vm.wpDefects = function (w) { return vm.defects.filter(function (d) { return d.workpack && +d.workpack.id === w.id; }); };
    /* certificates in the viewer */
    vm.viewDoc = function (d) { vm.doc = angular.extend(FltDoc.of(d, vm.p.reg), vm.can.manage ? { goLabel: vm.docAction(d), src: d } : {}); };
    vm.docClose = function () { vm.doc = null; };
    vm.docGo = function (doc) { var d = doc.src; vm.doc = null; if (d) { vm.mxOpen('doc', d); } };
    vm.defDoc = function (d) { if (d.workpack && d.workpack.document) { vm.doc = { t: 'Workpack ' + (d.workpack.number || ''), sub: d.workpack.signatory ? 'Signed by ' + d.workpack.signatory : '', file: d.workpack.document, route: d.workpack.document_route || 'maintenance_workpacks' }; } };
    vm.docAction = function (d) { return d.tone === 'none' ? 'Add' : d.tone === 'bad' || d.tone === 'warn' ? 'Renew' : d.noFile ? 'Add the file' : 'Update'; };
    /* history */
    vm.evShown = function () { return vm.events.filter(function (e) { return vm.evType === 'all' || e.maintenance_type === vm.evType; }); };
    vm.evWho = function (e) { return e.checked_by || ((e.first_name || '') + ' ' + (e.last_name || '')).trim() || '—'; };
    /* logbooks & checks */
    function loadBooks() {
        if (vm.checks || !vm.p || !vm.p.requires_check_a) { return; }
        vm.checks = [];
        AircraftChecksService.GetChecksByPlane(vm.planeId).then(function (d) {
            var rows = angular.isArray(d) ? d : (d && (d.checks || d.data)) || [];
            vm.checks = rows.slice(0, 12);
        });
    }
    vm.engine = function () { return vm.parts && vm.parts.engines[0]; };
    vm.prop = function () { return vm.parts && vm.parts.props[0]; };
    vm.toggleAdv = function () { vm.adv = !vm.adv; vm.confirm = null; };
    vm.runTool = function (k) {
        vm.confirm = null; vm.toolBusy = k;
        (k === 'rebuild' ? D.rebuild(vm.clubId, vm.planeId) : D.placeholders(vm.clubId, vm.planeId)).then(function (d) {
            vm.toolBusy = null;
            if (!d || d.success === false) { ToastService.error('Not done', (d && d.message) || 'Try again.'); return; }
            ToastService.success(k === 'rebuild' ? 'Logbooks rebuilt' : 'Tracker placeholders rebuilt', 'For ' + vm.p.reg + '.');
            load();
        });
    };
}

/* ═════════════════════════════════ RECORD A CHECK ═════════════════════════════════
   Six cards (which check · when and who · the next one · defects fixed · workpack and release · logbooks) and a checklist;
   nothing is saved until the last button: POST planes/{plane}/maintenance (check block, workpack_id, issues, cert), then
   the new workpack, the release certificate and the logbook links. */
app.controller('McFleetRecordController', McFleetRecordController);
McFleetRecordController.$inject = ['$scope', '$state', '$stateParams', '$q', '$document', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltMx', 'FltMxView', 'FltFiles', 'McFmt', 'ToastService', 'TaUtc'];
function McFleetRecordController($scope, $state, $stateParams, $q, $document, McFleetV2Data, FltCore, FltPage, FltMx, FltMxView, FltFiles, McFmt, ToastService, TaUtc) {
    var vm = this, D = McFleetV2Data;
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt;
    vm.planeId = +$stateParams.plane_id;
    vm.loading = true; vm.can = {}; vm.tried = false; vm.engineers = []; vm.hop = null;
    vm.typeKeys = FltCore.CHECK_KEYS;
    vm.ringC = 2 * Math.PI * 23;
    function fresh(p, wps) {
        var ow = (wps || []).filter(function (w) { return w.status === 'open'; })[0];
        // when it was released: UTC now (to the 5 minutes before), UTC today (owner, 22 Nov 2026: "all times are UTC")
        return { type: p && FltCore.CHECK[p.m.next_check_type] ? p.m.next_check_type : '', date: TaUtc.now().day, time: TaUtc.now5(), by: '', lic: '', hours: '', next_date: '', next_type: '', notes: '',
            crs: null, wpMode: ow ? 'open:' + ow.id : 'new', wpDone: false, wpNo: '', wpAbout: null, wpDoc: null, fix: {}, fixOk: false, logs: { airframe: true, engine: true, propeller: false }, arcNew: '', arcFile: null };
    }
    function load() {
        $q.all([D.aircraft(vm.clubId, vm.planeId), FltPage.fleet(vm.clubId), D.defects(vm.clubId, vm.planeId, false), D.workpacks(vm.planeId), D.parts(vm.clubId, vm.planeId), D.availableLogbooks(vm.planeId), D.engineers(vm.clubId)])
            .then(function (r) {
                var a = r[0], fl = r[1];
                vm.loading = false;
                if (fl && fl.success !== false) { vm.planes = fl.rows; }
                if (!a || a.success === false) { vm.err = (a && a.error === 'NOT_FOUND') ? 'notfound' : ((a && a.message) || 'This aircraft could not be loaded.'); return; }
                vm.can = a.can || {};
                var row = (vm.planes || []).filter(function (x) { return x.id === vm.planeId; })[0];
                vm.p = FltMxView.of(a, row);
                vm.open = ((r[2] && r[2].defects) || []).filter(function (d) { return d.status === 'open' || d.status === 'deferred'; });
                vm.workpacks = ((r[3] && r[3].workpacks) || []).map(FltMx.wpView);
                var pr = r[4] || {};
                vm.engine = ((pr.engines || {}).fitted || []).map(FltCore.partView)[0] || null;
                vm.prop = ((pr.propellers || {}).fitted || []).map(FltCore.partView)[0] || null;
                vm.books = ((r[5] && r[5].available_logbooks) || []);
                vm.engineers = FltMx.engineerList((r[6] && r[6].engineers) || []);
                vm.r = fresh(vm.p, vm.workpacks);
                vm.r0 = JSON.stringify(vm.r);
                if (!vm.engine) { vm.r.logs.engine = false; }
            });
    }
    load();
    vm.checkList = function () { return FltCore.memo(vm, 'checkList', FltCore.checkList(vm.p && vm.p.m.next_check_type)); };
    vm.pastOpts = { max: McFmt.today() };
    vm.pastUtcOpts = { max: TaUtc.now().day };   // the release's date goes with its UTC time (12 Dec 2026)
    vm.tc = function () { return FltCore.CHECK[vm.r && vm.r.type]; };
    vm.dirty = function () { return vm.r && JSON.stringify(vm.r) !== vm.r0; };
    vm.hopTo = function (id) {
        if (+id === vm.planeId) { return; }
        if (vm.dirty()) { vm.hop = (vm.planes || []).filter(function (x) { return x.id === +id; })[0] || null; return; }
        $state.go('dashboard.v2.mc_record_check', { plane_id: id });
    };
    vm.hopYes = function () { var h = vm.hop; vm.hop = null; if (h) { $state.go('dashboard.v2.mc_record_check', { plane_id: h.id }); } };
    vm.hopNo = function () { vm.hop = null; };
    vm.back = function () { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: vm.planeId }); };
    vm.byPicked = function (v) { var e = vm.engineers.filter(function (z) { return z.v === v; })[0]; if (e && e.lic && !(vm.r.lic || '').trim()) { vm.r.lic = e.lic; } };
    vm.nfix = function () { return Object.keys(vm.r.fix).filter(function (k) { return vm.r.fix[k]; }).length; };
    vm.wpNo = function () {
        var r = vm.r; if (r.wpMode === 'new') { return (r.wpNo || '').trim(); } if (r.wpMode === 'none') { return ''; }
        var w = vm.workpacks.filter(function (z) { return 'open:' + z.id === r.wpMode; })[0]; return w ? w.number : '';
    };
    vm.wpNext = function () { return FltMx.wpNext(vm.workpacks); };
    vm.about = function () { var c = vm.tc(); return (c ? c.t : 'Check') + ', ' + McFmt.date(vm.r.date || McFmt.today()).split(' ').slice(1).join(' '); };
    vm.openWps = function () { return vm.workpacks.filter(function (w) { return w.status === 'open'; }); };
    /* choosing another workpack (or none) clears "This completes workpack …": it is asked again for the one chosen (E13) */
    vm.wpPick = function (mode) { if (vm.r.wpMode !== mode) { vm.r.wpDone = false; } vm.r.wpMode = mode; };
    vm.arcExpiry = function () { var a = (vm.p.docs || []).filter(function (d) { return d.k === 'arc' || d.k === 'validity'; })[0]; return a && a.expiry ? a.expiry : null; };
    vm.capped = function () { var arc = vm.arcExpiry(); return !!(vm.r.next_date && arc && vm.r.next_date > arc && !vm.r.arcNew); };
    vm.dueBy = function () { return vm.capped() ? vm.arcExpiry() : vm.r.next_date; };
    vm.suggest = function () {
        var r = vm.r, c = vm.tc(); if (!c || !c.hours) { return; }
        r.hours = String(c.hours); r.next_date = McFmt.addMonths(r.date || McFmt.today(), c.months);
        r.next_type = r.type === '50hours' ? '100hours' : (r.type === '100hours' || r.type === 'annual') ? '50hours' : r.next_type;
    };
    vm.renewArc = function () { var arc = vm.arcExpiry(); vm.r.arcNew = arc ? McFmt.addMonths(arc, 12) : McFmt.addMonths(vm.r.date || McFmt.today(), 12); };
    /* what is renewed with the check: the ARC, or a permit aircraft's certificate of validity */
    vm.arcWord = function (cap) { var w = vm.p && vm.p.airworthiness_type === 'ptf' ? 'certificate of validity' : 'ARC'; return cap && w !== 'ARC' ? w.charAt(0).toUpperCase() + w.slice(1) : w; };
    vm.delta = function () {
        var r = vm.r, m = vm.p.m || {}, rows = [], h = FltCore.num(r.hours);
        if (h !== null && h > 0) { rows.push(['Hours to the next check', McFmt.hm(Math.max(0, FltCore.num(m.hours_remaining) || 0)), McFmt.hm(h)]); }
        if (r.next_date) { rows.push(['Next check due by', m.next_maintenance ? McFmt.date(m.next_maintenance) : 'Not set', McFmt.date(vm.dueBy())]); }
        if (m.extension) { rows.push(['The extension', '', 'Ends: a check replaces it']); }
        if (vm.p.offline) { rows.push(['Offline until ' + McFmt.day(vm.p.offline.until), '', 'Stays offline until you bring it back']); }
        return FltCore.memo(vm, 'delta', rows);
    };
    vm.choose = function (id) { FltFiles.choose(id); };
    vm.file = function (key, files) {
        var f = files && files[0]; if (!f) { return; }
        vm.up = vm.up || {}; vm.up[key] = true;
        D.upload(f).then(function (u) {
            vm.up[key] = false;
            if (!u || u.success === false) { ToastService.error('Upload failed', (u && u.message) || 'Try a PDF, JPG or PNG.'); return; }
            vm.r[key] = u;
        });
    };
    /* the checklist (the mockup's recChecks) */
    vm.checks = function () {
        var r = vm.r, n = vm.nfix();
        return FltCore.memo(vm, 'checks', [
            { k: 'type', t: 'Which check', done: !!r.type, sub: r.type ? FltCore.CHECK[r.type].t : 'Choose one' },
            { k: 'when', t: 'When and who', done: !!(r.date && (r.by || '').trim() && r.time), part: !!r.date, sub: 'Released, and by whom' },
            { k: 'next', t: 'The next check', done: !!(FltCore.num(r.hours) > 0 && r.next_date), part: !!r.hours, sub: 'Hours allowed and the due date' },
            { k: 'defects', t: 'Defects fixed', done: n ? r.fixOk : true, bad: !!(n && !r.fixOk && vm.tried), opt: !(vm.open || []).length, sub: n ? McFmt.plural(n, 'defect') + (r.fixOk ? ' confirmed' : ' to confirm') : 'None ticked' },
            { k: 'paper', t: 'Workpack and release', done: (r.wpMode !== 'new' || !!(r.wpNo || '').trim()) && (!r.arcNew || !!r.arcFile), bad: vm.tried && ((r.wpMode === 'new' && !(r.wpNo || '').trim()) || (r.arcNew && !r.arcFile)),
                sub: (r.wpMode === 'none' ? 'No workpack' : vm.wpNo() || 'The workpack number') + (r.crs ? ' · certificate attached' : '') },
            { k: 'books', t: 'Logbooks', done: r.logs.airframe || r.logs.engine || r.logs.propeller, bad: vm.tried && !(r.logs.airframe || r.logs.engine || r.logs.propeller),
                sub: ['airframe', 'engine', 'propeller'].filter(function (k) { return r.logs[k]; }).map(function (k) { return k.charAt(0).toUpperCase() + k.slice(1); }).join(' · ') || 'Choose at least one' }
        ]);
    };
    vm.ck = function (k) { return vm.checks().filter(function (c) { return c.k === k; })[0]; };
    vm.need = function () { return vm.checks().filter(function (c) { return !c.opt; }); };
    vm.left = function () { return vm.need().filter(function (c) { return !c.done; }); };
    vm.doneN = function () { return vm.need().filter(function (c) { return c.done; }).length; };
    vm.ringOffset = function () { return vm.ringC * (1 - vm.doneN() / vm.need().length); };
    vm.pctReady = function () { return Math.round(vm.doneN() / vm.need().length * 100); };
    vm.jump = function (k) { var el = $document[0].getElementById('rec-' + k); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
    vm.ready = function (k) { var c = vm.ck(k); return c.done && !c.opt; };
    $scope.$watchGroup(['vm.r.date', 'vm.r.time'], function () { vm.lateErr = null; });   // "later than now" goes once the moment is changed

    vm.save = function () {
        var left = vm.left();
        if (left.length) { vm.tried = true; ToastService.warning(McFmt.plural(left.length, 'thing') + ' left', left[0].t); vm.jump(left[0].k); return; }
        if (TaUtc.later(vm.r.date, vm.r.time || '00:00', 5)) { vm.tried = true; vm.lateErr = 'That is later than now (' + TaUtc.now().time + ' UTC).'; ToastService.warning('Not saved', vm.lateErr); vm.jump('when'); return; }
        vm.lateErr = null;
        var r = vm.r, p = vm.p, ticked = Object.keys(r.fix).filter(function (k) { return r.fix[k]; });
        var block = { maintenance_type: r.type, check_date: r.date + ' ' + (r.time || '00:00') + ':00', hours_remaining: FltCore.num(r.hours), expiry_date: r.next_date,
            next_check_type: r.next_type || null, checked_by: r.by.trim(), checked_by_licence: (r.lic || '').trim() || null, description: (r.notes || '').trim() };
        /* an open workpack: "This completes workpack …" ticked = completed with the check (E13, 22 Nov 2026); left off, it stays open */
        if (r.wpMode.indexOf('open:') === 0) { block.workpack_id = +r.wpMode.split(':')[1]; if (r.wpDone) { block.complete_workpack = true; } }
        var body = { maintenance: block };
        if (ticked.length) { body.issues = ticked.map(function (id) { return { id: +id, resolved: true }; }); }
        if (r.arcNew && r.arcFile) { body.cert = { file: fileOf(r.arcFile), expiry: r.arcNew, date_issued: r.date }; }
        /* a permit aircraft renews its certificate of validity here: its own file, the permit left alone (Q49 a) */
        if (body.cert && p.airworthiness_type === 'ptf') { body.cert.document = 'validity'; }
        vm.saving = true; vm.wait = 0;
        D.maintenance(p.id, body).then(function (d) {
            if (!d || d.success === false) { vm.saving = false; ToastService.error('Check not recorded', (d && d.message) || 'Nothing was changed. Check the form and try again.'); return; }
            vm.wait = 1;
            var checkId = d.maintenance_check_id, follow = [], problems = [];
            function note(label, pr) { follow.push($q.when(pr).then(function (x) { if (!x || x.success === false) { problems.push(label); } })); }
            var wpDone = block.complete_workpack ? d.workpack_completed : null;
            if (block.complete_workpack && !wpDone) { problems.push('completing workpack ' + vm.wpNo()); }
            if (r.wpMode === 'new' && (r.wpNo || '').trim()) {
                var wp = { club_id: vm.clubId, plane_id: p.id, workpack_number: r.wpNo.trim(), authorised_signatory: r.by.trim(), description: (r.wpAbout === null ? vm.about() : r.wpAbout || '').trim() || vm.about(), status: 'completed' };
                if (checkId) { wp.maintenance_check_id = checkId; }
                if (r.wpDoc) { wp.document_temp_path = r.wpDoc.temp_path; wp.document_extension = r.wpDoc.extension; wp.document_original_name = r.wpDoc.name; }
                note('the workpack', D.createWorkpack(wp));
            }
            if (r.crs) { note('the release certificate', D.crs({ plane_id: p.id, maintenance_check_id: checkId || null, release_date: r.date, release_time: (r.time || '00:00') + ':00', file: fileOf(r.crs) })); }
            var chosen = (vm.books || []).filter(function (b) { return r.logs[b.logbook_type]; }).map(function (b) { return { logbook_type: b.logbook_type, logbook_entity_id: b.logbook_entity_id }; });
            var onlyAirframe = chosen.length === 1 && chosen[0].logbook_type === 'airframe';
            if (checkId && chosen.length && !onlyAirframe) { note('the logbook choice', D.bulkLink(checkId, chosen)); }
            return $q.all(follow).then(function () {
                vm.saving = false;
                var c = FltCore.CHECK[r.type];
                if (problems.length) { ToastService.warning(c.t + ' recorded', 'Not saved: ' + problems.join(', ') + '. Add ' + (problems.length === 1 ? 'it' : 'them') + ' from the aircraft’s maintenance page.'); }
                else { ToastService.success(c.t + ' recorded', p.reg + ' has ' + McFmt.hm(FltCore.num(r.hours)) + ' hours to the next check.' + (wpDone ? ' ' + wpDone.number + ' is marked as completed.' : '')); }
                FltPage.drop(vm.clubId);
                vm.r0 = JSON.stringify(vm.r);
                $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: p.id });
            });
        });
    };
    function fileOf(u) { return u ? { temp_path: u.temp_path, extension: u.extension, save_name: u.save_name, name: u.name } : null; }
}
