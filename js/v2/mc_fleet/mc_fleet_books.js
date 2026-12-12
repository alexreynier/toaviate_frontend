/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Fleet · THE LOGBOOK PAGES (package `fleet`; states in mc_fleet.js). Mockup: maintenance.html "A logbook".
   One page, four tabs: Airframe · Engine · Propeller · Journey log (owner, 14 Nov 2026). A logbook is a maintenance record
   first (All · Maintenance · Flights, a search that works); a flying day opens its flights in the journey log (?day=).
   Reads: GET manage_club/v2/fleet/{club}/planes/{plane}/logbook and …/journey (fleet-be.md). Corrections and exports are
   today's endpoints (logbook_hours_corrections, the four …/export/{format} routes, the manual-flight dialog).
   Who corrects the hours: Ops staff, admins and super admins (`can.correct_hours`, owner's answer to Q47, 21 Nov 2026);
   adding a flight and rechecking a logbook stay the admins' (`can.manage`).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.controller('McFleetLogbookController', McFleetLogbookController);
McFleetLogbookController.$inject = ['$scope', '$state', '$stateParams', '$q', '$timeout', '$uibModal', 'McFleetV2Data', 'FltCore', 'FltPage', 'FltMxView', 'FltDoc', 'McFmt', 'ToastService', 'PlaneService', 'TaUtc'];
function McFleetLogbookController($scope, $state, $stateParams, $q, $timeout, $uibModal, McFleetV2Data, FltCore, FltPage, FltMxView, FltDoc, McFmt, ToastService, PlaneService, TaUtc) {
    var vm = this, D = McFleetV2Data, PAGE = 25;
    vm.clubId = FltPage.clubId(); vm.F = FltCore; vm.fmt = McFmt;
    vm.planeId = +$stateParams.plane_id;
    vm.book = ($state.current.data || {}).book || 'airframe';
    vm.partId = vm.book === 'engine' ? +$stateParams.engine_id : vm.book === 'propeller' ? +$stateParams.prop_id : null;
    vm.view = ['all', 'maintenance', 'flights'].indexOf($stateParams.view) > -1 ? $stateParams.view : 'all';
    vm.q = $stateParams.q || '';
    vm.day = $stateParams.day || null;
    vm.loading = true; vm.logs = []; vm.days = []; vm.can = {}; vm.pastOpts = { max: McFmt.today() };
    vm.pastUtcOpts = { max: TaUtc.now().day };   // a correction's date goes with its UTC time (12 Dec 2026)
    vm.tabs = [['airframe', 'fa-plane', 'Airframe'], ['engine', 'fa-cog', 'Engine'], ['propeller', 'fa-fan', 'Propeller'], ['journey', 'fa-route', 'Journey log']];

    function load() {
        $q.all([D.aircraft(vm.clubId, vm.planeId), FltPage.fleet(vm.clubId), D.parts(vm.clubId, vm.planeId)]).then(function (r) {
            var a = r[0], fl = r[1], pr = r[2] || {};
            if (fl && fl.success !== false) { vm.planes = fl.rows; }
            if (!a || a.success === false) { vm.loading = false; vm.err = (a && a.error === 'NOT_FOUND') ? 'notfound' : ((a && a.message) || 'This aircraft could not be loaded.'); return; }
            vm.can = FltCore.canOf(a.can);   // can.correct_hours = the Ops area (Q47, 21 Nov 2026); can.manage = admins
            var row = (vm.planes || []).filter(function (x) { return x.id === vm.planeId; })[0];
            vm.p = FltMxView.of(a, row);
            var all = ((pr.engines || {}).fitted || []).concat((pr.engines || {}).earlier || [], (pr.propellers || {}).fitted || [], (pr.propellers || {}).earlier || []).map(FltCore.partView);
            vm.allParts = all;
            vm.fittedEngine = ((pr.engines || {}).fitted || []).map(FltCore.partView)[0] || null;
            vm.fittedProp = ((pr.propellers || {}).fitted || []).map(FltCore.partView)[0] || null;
            vm.part = vm.partId ? all.filter(function (x) { return +x.id === vm.partId; })[0] || null : null;
            if (vm.book === 'journey') { loadJourney(true); } else { loadBook(true); loadCorrections(); }
        });
    }
    load();

    /* ── a logbook ── */
    function loadBook(fresh) {
        if (fresh) { vm.logs = []; vm.offset = 0; }
        vm.busy = true;
        D.logbook(vm.clubId, vm.planeId, { book: vm.book, part_id: vm.partId || null, view: vm.view, q: vm.q || null, offset: vm.offset, max: PAGE }).then(function (d) {
            vm.loading = false; vm.busy = false;
            if (!d || d.success === false) { vm.err = (d && d.message) || 'This logbook could not be loaded.'; return; }
            vm.err = null; vm.lb = d;
            vm.logs = vm.logs.concat((d.logs || []).map(entry));
            vm.offset = vm.logs.length;
            vm.more = vm.logs.length < (d.total || 0);
        });
    }
    function entry(l) {
        var e = { raw: l, day: l.entry_date || l.day, kind: l.kind || (l.entry_type === 'flights' ? 'flights' : 'maintenance'), type: l.entry_type, tt: FltCore.num(l.total_hours), nx: FltCore.num(l.hours_remaining_to_next_check) };
        if (e.kind === 'flights') { e.f = +l.flights || 0; e.l = +l.landings || 0; e.h = FltCore.num(l.hours_flown) || 0; return e; }
        if (l.entry_type === 'defect_rectified') {
            var df = l.defect || {}, fx = df.fix || {};
            e.k = 'defect'; e.t = 'Defect rectified'; e.ic = 'fa-tools'; e.tone = 'good'; e.who = 'Signed off by';
            e.text = fx.work_done || ''; e.by = fx.signed_by || ''; e.lic = fx.licence_no || ''; e.wp = df.workpack || null; e.defect = df.defect || ''; e.crs = null; e.needCrs = false;
            return e;
        }
        var c = l.check || {}, t = c.type || l.maintenance_type || (l.maintenance_check && l.maintenance_check.maintenance_type), isExt = t === 'extension';
        var ck = FltCore.check(t);
        e.k = t; e.t = ck.t; e.ic = isExt ? 'fa-hourglass-half' : 'fa-wrench'; e.tone = isExt ? 'warn' : 'info'; e.who = isExt ? 'Granted by' : 'Released by';
        e.text = c.work || ''; e.by = c.released_by || ''; e.lic = c.licence_no || ''; e.wp = c.workpack || null; e.crs = c.crs || null; e.needCrs = !isExt;
        e.recorded = c.recorded_by ? c.recorded_by.name : '';
        e.plus = isExt ? FltCore.num(c.hours_to_next) : null; e.until = isExt ? c.next_date : null;
        e.time = l.entry_time ? String(l.entry_time).slice(0, 5) : '';
        return e;
    }
    vm.more = false;
    vm.loadMore = function () { if (vm.book === 'journey') { loadJourney(false); } else { loadBook(false); } };
    vm.setView = function (v) { vm.view = v; sync(); loadBook(true); };
    var qT = null;
    vm.typed = function () {
        if (qT) { $timeout.cancel(qT); }
        qT = $timeout(function () { sync(); if (vm.book === 'journey') { vm.jFilter(); } else { loadBook(true); } }, 300);
    };
    function sync() { $state.go('.', { view: vm.book === 'journey' ? undefined : (vm.view === 'all' ? null : vm.view), q: vm.q || null, day: vm.book === 'journey' ? (vm.day || null) : undefined }, { notify: false, location: 'replace' }); }
    vm.nxTone = function (e) { return vm.part ? '' : e.nx === null ? '' : e.nx <= 5 ? 'flt-bad' : e.nx <= 10 ? 'flt-warn' : ''; };
    vm.nxText = function (e) { return e.nx === null ? '—' : vm.part ? FltCore.h1(e.nx) + ' h' : McFmt.hm(e.nx); };
    vm.name = function () { return vm.book === 'airframe' ? 'Airframe' : vm.book === 'engine' ? 'Engine' : vm.book === 'propeller' ? 'Propeller' : 'Journey'; };
    vm.wps = function () { var s = {}; vm.logs.forEach(function (e) { if (e.wp && e.wp.number) { s[e.wp.number] = 1; } }); return Object.keys(s).length; };
    vm.lastMx = function () { var s = vm.lb && vm.lb.summary && vm.lb.summary.last_maintenance; return s ? { t: FltCore.check(s.type).t, d: s.date } : null; };
    vm.facts = function () { return FltCore.memo(vm, 'facts', facts()); };
    function facts() {
        var p = vm.p, x = vm.part;
        if (vm.book === 'airframe') {
            return [['Model', p.model], ['Serial number', p.plane.serial_no || '—'], ['Built', p.plane.year_built || '—'], ['Maximum take-off weight', p.plane.mtow ? (+p.plane.mtow).toLocaleString('en-GB') + ' kg' : '—'], ['Class', p.cls || '—'], ['Airframe hours', FltCore.h1(p.airframe_hours) + ' h']];
        }
        if (!x) { return []; }
        var due = [x.tbo_hours ? 'at ' + x.tbo_hours.toLocaleString('en-GB') + ' h' : '', x.tbo_date ? 'by ' + McFmt.date(x.tbo_date) : ''].filter(Boolean).join(' or ');
        // the swap's time when it was recorded (owner, 22 Nov 2026): a flight belongs to the one fitted at its take-off
        return [[x.label, x.name], ['Serial number', x.serial_no || '—'], ['Fitted', x.fittedWords || '—', 0, x.fitted_time ? 'Flights from this moment are its' : ''], ['Overhaul due', x.on_condition ? 'Run on condition' : (due || 'No limit set'), !due && !x.on_condition, due && !x.on_condition ? 'Whichever comes first' : '']]
            .concat(x.date_removed ? [['Removed', x.removedWords, 0, x.removed_time ? 'Its logbook is closed: flights taking off from then are the next one’s' : 'Its logbook is closed']] : []);
    }
    /* the other tabs: an engine / propeller logbook needs the part */
    vm.tabOk = function (k) { return k === 'engine' ? !!vm.fittedEngine || (vm.book === 'engine') : k === 'propeller' ? !!vm.fittedProp || (vm.book === 'propeller') : true; };
    vm.goTab = function (k, day) {
        var P = { plane_id: vm.planeId };
        if (k === 'journey') { P.day = day || null; $state.go('dashboard.v2.mc_journey_log', P); return; }
        if (k === 'airframe') { $state.go('dashboard.v2.mc_airframe_logbook', P); return; }
        if (k === 'engine' && vm.fittedEngine) { P.engine_id = vm.fittedEngine.id; $state.go('dashboard.v2.mc_engine_logbook', P); return; }
        if (k === 'propeller' && vm.fittedProp) { P.prop_id = vm.fittedProp.id; $state.go('dashboard.v2.mc_propeller_logbook', P); }
    };
    /* the switcher: the same logbook for the other aircraft (its airframe when it has no engine / propeller entered) */
    vm.hopTo = function (id) {
        if (vm.book === 'journey') { $state.go('dashboard.v2.mc_journey_log', { plane_id: id }); return; }
        if (vm.book === 'airframe') { $state.go('dashboard.v2.mc_airframe_logbook', { plane_id: id }); return; }
        D.parts(vm.clubId, id).then(function (pr) {
            var f = vm.book === 'engine' ? (((pr || {}).engines || {}).fitted || [])[0] : (((pr || {}).propellers || {}).fitted || [])[0];
            if (!f) { $state.go('dashboard.v2.mc_airframe_logbook', { plane_id: id }); return; }
            $state.go(vm.book === 'engine' ? 'dashboard.v2.mc_engine_logbook' : 'dashboard.v2.mc_propeller_logbook', vm.book === 'engine' ? { plane_id: id, engine_id: f.id } : { plane_id: id, prop_id: f.id });
        });
    };
    vm.toMx = function (tab) { $state.go('dashboard.v2.mc_maintenance_aircraft', { plane_id: vm.planeId, tab: tab || null }); };
    vm.openDoc = function (d) { vm.doc = d; };
    vm.docClose = function () { vm.doc = null; };
    vm.wpDoc = function (w) { if (w && w.document) { vm.openDoc({ t: 'Workpack ' + w.number, sub: (w.signatory ? 'Signed by ' + w.signatory : ''), file: w.document, route: w.document_route || 'maintenance_workpacks' }); } };
    vm.crsDoc = function (e) { if (e.crs) { vm.openDoc({ t: 'Release certificate · ' + McFmt.date(e.crs.release_date || e.day), sub: e.t, file: e.crs.certificate, route: e.crs.document_route || 'plane_crs' }); } };
    vm.closeDlg = function () { if (vm.saving || (vm.mv && vm.mv.busy)) { return; } vm.dlg = null; };   // ×, backdrop, Esc: not while saving

    /* ── corrections made + correct the hours ── */
    function loadCorrections() {
        D.corrections(vm.planeId).then(function (d) {
            var rows = angular.isArray(d) ? d : (d && (d.corrections || d.history || d.data)) || [];
            vm.cxLatest = (d && d.latest_allowed) || null;   // the server's "now" (+5 min), club time
            vm.corrections = rows.filter(function (c) {
                var t = c.logbook_type || c.type || 'airframe';
                if (t !== vm.book) { return false; }
                if (vm.book === 'engine') { return !vm.partId || +c.engine_id === vm.partId || +c.entity_id === vm.partId; }
                if (vm.book === 'propeller') { return !vm.partId || +c.propeller_id === vm.partId || +c.entity_id === vm.partId; }
                return true;
            }).map(corrView);
            vm.corrFuture = vm.corrections.filter(function (c) { return c._future; }).length;
            if (vm.corrFuture) { vm.corrOpen = true; }
        });
    }
    /* one correction as the list draws it; a date later than now is flagged so it can be moved (owner's answer to E12, 22 Nov 2026) */
    function corrView(c) {
        // its moment in UTC (correction_datetime_utc: read through its own clock, 12 Dec 2026; a classic correction was typed in club
        // time) and the server's own "later than now" (it compared club digits with the UTC moment before); an older backend: as before
        c._at = c.correction_datetime_utc || c.correction_datetime;
        c._future = c.later_than_now !== undefined ? !!c.later_than_now : !!(vm.cxLatest && c.correction_datetime && String(c.correction_datetime) > vm.cxLatest);
        c._changes = (c.changes || []).map(function (x) {
            return { from: whenOf(x.from), to: whenOf(x.to), by: x.by || '', on: McFmt.date(x.at), reason: x.reason || '', only: x.mode === 'record_only' };
        });
        return c;
    }
    function whenOf(s) { return s ? McFmt.date(s) + ', ' + McFmt.time(s) + ' UTC' : ''; }
    vm.whenOf = whenOf;
    /* the times here are UTC (owner, 22 Nov 2026: "all times are UTC"): now, today and "later than now" are UTC (+ 5 minutes,
       as the server); <ta-time not-after-now> asks "Is this local time?" when a summer-time UK time was typed */
    function nowHM() { return TaUtc.now().time; }
    function utcToday() { return TaUtc.now().day; }
    function later(date, time) { return !!date && (date > utcToday() || (!!time && TaUtc.later(date, time, 5))); }
    function lateWords() { return 'That is later than now (' + nowHM() + ' UTC).'; }
    vm.corrOpen = false;
    vm.currentHours = function () { return vm.book === 'airframe' ? FltCore.num(vm.lb && vm.lb.summary ? vm.lb.summary.total_hours : vm.p.airframe_hours) : vm.part ? vm.part.hours : null; };
    vm.correctOpen = function () { vm.cx = { date: utcToday(), time: '', hours: '', why: '', err: false, whenErr: null }; vm.dlg = 'correct'; };
    vm.correctDelta = function () {
        var cur = vm.currentHours(), nv = FltCore.num(vm.cx.hours);
        if (!(nv > 0)) { return null; }
        /* a correction is a reset AT its date and time (owner, 22 Nov 2026): the flights after it are added on top */
        var today = vm.cx.date === utcToday() && !vm.cx.time;
        return FltCore.memo(vm, 'cxDelta', today
            ? [[vm.name() + ' total time', FltCore.h1(cur), FltCore.h1(nv) + ' h'], ['Difference', '', (nv - cur >= 0 ? '+' : '−') + Math.abs(nv - (cur || 0)).toFixed(1) + ' h'], ['Hours to the next check', '', 'Unchanged']]
            : [[vm.name() + ' total at that date and time', '', FltCore.h1(nv) + ' h'], ['Flights that took off after it', '', 'Added on top'], ['Hours to the next check', '', 'Unchanged']]);
    };
    $scope.$watchGroup(['vm.cx.date', 'vm.cx.time'], function () { if (vm.cx) { vm.cx.whenErr = null; } });
    vm.correctSave = function () {
        var c = vm.cx, nv = FltCore.num(c.hours);
        c.whenErr = later(c.date, c.time) ? lateWords() : null;
        if (!(nv >= 0) || c.hours === '' || !(c.why || '').trim() || c.whenErr) { c.err = true; return; }
        /* no time = the end of that day; for today that is NOW (23:59 today would swallow every flight booked in later today) */
        var at = c.time || (c.date === utcToday() ? nowHM() : '23:59');
        var body = { plane_id: vm.planeId, correction_datetime: c.date + ' ' + at + ':00', corrected_hours: nv, reason: c.why.trim() };
        if (vm.book === 'engine') { body.engine_id = vm.partId; }
        if (vm.book === 'propeller') { body.propeller_id = vm.partId; }
        vm.saving = true;
        D.correct(vm.book, body).then(function (d) {
            vm.saving = false;
            /* "later than now" is said in the dialog, on the time (E12) */
            if (d && d.success === false && d.field === 'correction_datetime') { c.err = true; c.whenErr = d.message; ToastService.handledInline(); return; }
            if (!d || d.success === false) { ToastService.error('Not corrected', (d && d.message) || 'Try again.'); return; }
            vm.dlg = null; ToastService.success('Hours corrected', 'It is listed under Corrections made.');
            loadBook(true); loadCorrections();
        });
    };

    /* ── change a correction's date and time (owner's answer to E12, 22 Nov 2026: "if the date was 11th December 2026 but
       whoever entered it meant 11th November 2026 - then a change of time and date should be allowed") ──
       GET …/move_preview/{id}?to= draws "what this changes" (nothing written); PUT …/{id} {correction_datetime, reason} moves it.
       The latest correction of a logbook is re-anchored (its hours hold at the new moment); an earlier one changes its record only. */
    vm.moveOpen = function (c) {
        var at = String(c._at || c.correction_datetime || ''), day = at.slice(0, 10);
        vm.mv = { c: c, date: day && day <= utcToday() ? day : '', time: at.slice(11, 16), why: '', err: false, whenErr: null, whyErr: null, prev: null, prevErr: null, rows: null, only: false, busy: false };
        vm.dlg = 'move';
    };
    var mvT = null;
    function sameAsNow(m) { return (m.date + ' ' + m.time) === String(m.c._at || m.c.correction_datetime || '').slice(0, 16); }
    $scope.$watchGroup(['vm.mv.date', 'vm.mv.time'], function () {
        var m = vm.mv; if (!m || vm.dlg !== 'move') { return; }
        m.whenErr = null; m.rows = null; m.prev = null;
        if (mvT) { $timeout.cancel(mvT); }
        if (!m.date || !m.time) { return; }
        if (later(m.date, m.time)) { m.whenErr = lateWords(); return; }
        if (sameAsNow(m)) { return; }   // what it has already: nothing to show until another moment is chosen
        mvT = $timeout(function () {
            var to = m.date + ' ' + m.time;
            D.movePreview(m.c.id, to).then(function (d) {
                if (vm.mv !== m || (m.date + ' ' + m.time) !== to) { return; }   // a later choice has been made since
                if (!d || d.success === false) { m.whenErr = (d && d.field === 'correction_datetime' && d.message) || null; if (!m.whenErr) { m.prevErr = (d && d.message) || 'What this changes could not be worked out.'; } return; }
                m.prevErr = null; m.prev = d.move; m.only = d.move.mode === 'record_only';
                var mv = d.move, rows = [['When', whenOf(mv.from), whenOf(mv.to)]];
                if (m.only) { rows.push(['The hours', '', 'Unchanged: a later correction set them']); }
                else {
                    rows.push(['Total time at that moment', '', FltCore.h1(mv.corrected_hours) + ' h']);
                    rows.push([vm.name() + ' total time today', Math.abs(mv.shift) > 0.00001 ? FltCore.h1(mv.total_now_before) + ' h' : '', FltCore.h1(mv.total_now_after) + ' h' + (Math.abs(mv.shift) > 0.00001 ? '' : ', unchanged')]);
                }
                m.rows = rows;
            });
        }, 250);
    });
    vm.moveSave = function () {
        var m = vm.mv;
        m.whyErr = (m.why || '').trim() ? null : 'Say why the date or time was wrong, for whoever reads the logbook later';
        if (!m.date || !m.time) { m.whenErr = 'Choose the date and the time the hours were right.'; }
        else if (later(m.date, m.time)) { m.whenErr = lateWords(); }
        else if (sameAsNow(m)) { m.whenErr = 'That is the date and time it has already. Choose the real ones.'; }
        if (m.whyErr || m.whenErr) { m.err = true; return; }
        m.busy = true;
        D.moveCorrection(m.c.id, { correction_datetime: m.date + ' ' + m.time + ':00', reason: m.why.trim() }).then(function (d) {
            m.busy = false;
            if (d && d.success === false && (d.field === 'correction_datetime' || d.field === 'reason')) {
                m.err = true; if (d.field === 'reason') { m.whyErr = d.message; } else { m.whenErr = d.message; }
                ToastService.handledInline(); return;
            }
            if (!d || d.success === false) { ToastService.error('Not changed', (d && d.message) || 'Nothing was changed. Try again.'); return; }
            vm.dlg = null;
            ToastService.success(d.move && d.move.mode === 'record_only' ? 'Date changed' : 'Correction moved',
                'Now ' + whenOf(d.move && d.move.to) + '. The change is kept under Corrections made.');
            loadBook(true); loadCorrections();
        });
    };
    vm.recheck = function () {
        vm.rechecking = true;
        D.rebuild(vm.clubId, vm.planeId).then(function (d) {
            vm.rechecking = false;
            if (!d || d.success === false) { ToastService.error('Not rechecked', (d && d.message) || 'Try again.'); return; }
            ToastService.success('Logbook rechecked', 'Recalculated from the flights and checks on record.');
            loadBook(true);
        });
    };
    /* ── export (today's …/export/{format}) ── */
    vm.exportOpen = function () { vm.ex = { range: 'all', fmt: 'pdf' }; vm.dlg = 'export'; };
    vm.exportGo = function () {
        var e = vm.ex, today = McFmt.today(), from = e.range === '30' ? McFmt.addDays(today, -30) : e.range === '90' ? McFmt.addDays(today, -90) : e.range === 'year' ? today.slice(0, 4) + '-01-01' : null;
        var f = from ? { from: from, to: today } : null, name = vm.p.reg + '_' + vm.name() + '_logbook', fmt = e.fmt === 'xlsx' ? 'excel' : e.fmt;
        var go = vm.book === 'airframe' ? PlaneService.DownloadAirframeLog(vm.planeId, fmt, name, f)
            : vm.book === 'engine' ? PlaneService.DownloadEngineLog(vm.planeId, vm.partId, fmt, name, f)
            : vm.book === 'propeller' ? PlaneService.DownloadPropLog(vm.planeId, vm.partId, fmt, name, f)
            : PlaneService.DownloadJourneyLog(vm.planeId, fmt, vm.p.reg + '_Journey_log', f);
        vm.exporting = true;
        $q.when(go).then(function (d) {
            vm.exporting = false;
            if (d && d.success === false) { ToastService.error('Not exported', d.message || 'Could not generate the export.'); return; }
            vm.dlg = null;
        });
    };

    /* ── the journey log: every flight, by day, newest first ── */
    function loadJourney(fresh) {
        if (fresh) { vm.days = []; vm.before = null; }
        vm.busy = true;
        var p = vm.day ? { day: vm.day } : { days: fresh ? 31 : 14, before: vm.before || null };
        D.journey(vm.clubId, vm.planeId, p).then(function (d) {
            vm.loading = false; vm.busy = false;
            if (!d || d.success === false) { vm.err = (d && d.message) || 'The journey log could not be loaded.'; return; }
            vm.err = null;
            vm.days = vm.days.concat((d.days || []).map(function (x) { x.flights = (x.flights || []).map(flight); return x; }));
            vm.before = d.next_before || null;
            vm.more = !vm.day && !!vm.before;
            if (fresh && !vm.day) { tiles(); }
            vm.jFilter();
        });
    }
    function clock(s) { return s ? String(s).slice(0, 5) : '—'; }
    function flight(f) {
        var mins = Math.round((FltCore.num(f.brakes_time) || FltCore.num(f.flight_hours) || 0) * 60);
        f._off = clock(f.brakes_off); f._on = clock(f.brakes_on); f._mins = mins; f._time = McFmt.hm((FltCore.num(f.flight_hours) || 0));
        f._pic = f.instructor || f.pic || f.pilot || null; f._put = f.instructor ? (f.student || f.pilot || null) : null;
        f._local = f.from && f.to && f.from.code && f.from.code === f.to.code;
        f._q = [McFmt.date(f.flight_date), McFmt.day(f.flight_date), f.pilot, f.pic, f.student, f.instructor, f.from && f.from.code, f.from && f.from.title, f.to && f.to.code, f.to && f.to.title].filter(Boolean).join(' ').toLowerCase();
        return f;
    }
    function tiles() {
        var since = McFmt.addDays(McFmt.today(), -30), recent = [], all = [];
        vm.days.forEach(function (d) { d.flights.forEach(function (f) { all.push(f); if (d.day >= since) { recent.push(f); } }); });
        vm.jt = { n: recent.length, ld: recent.reduce(function (a, f) { return a + (+f.landings || 0); }, 0), h: recent.reduce(function (a, f) { return a + (FltCore.num(f.brakes_time) || 0); }, 0), last: all[all.length ? 0 : 0] || null };
        var lastDay = vm.days[0], lastF = lastDay && lastDay.flights.length ? lastDay.flights[lastDay.flights.length - 1] : null;
        vm.jt.last = lastF; vm.jt.lastDay = lastDay ? lastDay.day : null;
        var withT = null; vm.days.some(function (d) { for (var i = d.flights.length - 1; i >= 0; i--) { if (d.flights[i].tacho_end !== null && d.flights[i].tacho_end !== undefined && d.flights[i].tacho_end !== '') { withT = d.flights[i]; return true; } } return false; });
        vm.jt.tacho = withT ? FltCore.num(withT.tacho_end) : null;
    }
    vm.jFilter = function () {
        var q = (vm.q || '').trim().toLowerCase();
        vm.shownDays = vm.days.map(function (d) { var fs = d.flights.filter(function (f) { return !q || f._q.indexOf(q) > -1; }); return { day: d.day, flights: fs, hours: fs.reduce(function (a, f) { return a + (FltCore.num(f.brakes_time) || 0); }, 0), landings: fs.reduce(function (a, f) { return a + (+f.landings || 0); }, 0) }; })
            .filter(function (d) { return d.flights.length; });
    };
    vm.daySum = function (d) { return McFmt.plural(d.flights.length, 'flight') + ' · ' + McFmt.plural(d.landings, 'landing') + ' · ' + McFmt.hm(d.hours); };
    vm.routeWord = function (f) { return f._local ? ((+f.landings || 0) > 2 ? 'Circuits' : 'Local') : (f.to && f.to.title ? f.to.title : ''); };
    vm.allDays = function () { vm.day = null; vm.q = ''; sync(); loadJourney(true); };
    vm.replay = function (f) { $state.go('dashboard.flight_replay', { flight_id: f.id }); };
    vm.addFlight = function () {
        $uibModal.open({ animation: true, templateUrl: 'views/modals/manual_flight_form.html', controller: 'ManualFlightModalController', size: 'lg', backdrop: 'static', keyboard: false,
            resolve: { clubId: function () { return vm.clubId; }, planeId: function () { return vm.planeId; } }
        }).result.then(function (r) { if (r && r.success) { ToastService.success('Flight added', 'It is in the journey log and the logbooks.'); loadJourney(true); } }, function () {});
    };
}
