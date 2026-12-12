/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members › one member › DOCUMENTS (member-docs.js, rounds 2–3, owner 14 Nov 2026).
   The queue (yours to check · asked to fix it · checked · still owed) beside ONE document: its scans (one at a time with
   arrows and thumbnails, or side by side; a click opens the app's full-screen viewer, TaDocFull), what the member typed
   (with the club's corrections on the line), and one decision: "It matches: mark it checked" or "Something's different".
   The club may Correct the details, Add or replace the images, and Add a document the member never uploaded (members-be.md
   "Documents tab"). On a phone the queue is the page and a document opens as a sheet.
   A child of McMemberController (views/v2/mc_members/_docs.html: ng-controller="McMemberDocsController as dv"); the
   workspace read is the parent's vm.docsD (vm.reloadDocs). The scans are the members' ENCRYPTED copies: shown in the
   page, never downloaded; the API asks for the password again after a while (fail: 'templogin').
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.controller('McMemberDocsController', McMemberDocsController);
McMemberDocsController.$inject = ['$scope', '$q', '$timeout', 'McMbrData', 'McMbrModel', 'McFmt', 'TaDocFull', 'PoidService', 'LicenceService', 'MedicalService',
    'DifferencesService', 'AuthenticationService', 'ProfileV2Util', 'ToastService', 'SecondFactorGate'];
function McMemberDocsController($scope, $q, $timeout, McMbrData, McMbrModel, McFmt, TaDocFull, PoidService, LicenceService, MedicalService,
    DifferencesService, AuthenticationService, ProfileV2Util, ToastService, SecondFactorGate) {
    var dv = this, vm = $scope.vm, M = McMbrModel, U = ProfileV2Util;
    var ST = { check: ['warn', 'To check', 'fa-eye'], verified: ['good', 'Checked', 'fa-check'], asked: ['pend', 'Asked to fix it', 'fa-reply'], none: ['muted', 'Not uploaded', 'fa-hourglass-half'] };
    var KIND_WORDS = { poid: 'documents', medical: 'medical certificates', licence: 'licences', differences: 'sign-offs' };
    dv.U = U;
    dv.cur = vm.docFocus || null;
    dv.mode = null;           // 'edit' | 'ask' | 'up' | 'add'
    dv.page = 0;
    dv.all = false;
    dv.imgs = {};             // 'kind:id' → { st: 'loading' | 'ok' | 'pw' | 'fail', list: [data uri] }
    dv.sheet = false;
    dv.pw = { v: '', err: null, busy: false };
    dv.refs = null;
    dv.first = vm.first;
    /* The club's writes on a MEDICAL (Add it for …, Correct, Add or replace). Held back from 20 Nov 2026 (members-fe.md
       "Needs a backend fix": Medicals::save_images read the images as objects only, so a medical the club wrote saved with
       no scan). On since 11 Dec 2026 (owner: "admins can't add medicals for members? can we create this functionality"):
       the backend reads both shapes (api_tests/tests/McMemberDocsMedicalScansTest.php). Deploy the backend first. */
    var MEDICAL_WRITES = true;
    dv.writes = function (k) { return !!dv.can.write && (k !== 'medical' || MEDICAL_WRITES); };

    function nice(d) { return d && d !== '0000-00-00' && !/^0000/.test(d) ? McFmt.date(d) : ''; }
    function ymdOk(d) { return d && d !== '0000-00-00' && !/^0000/.test(d) ? String(d).slice(0, 10) : ''; }

    /* ── the read → the queue and the chosen document ── */
    function docOf(kind, id) {
        var list = (vm.docsD && vm.docsD.documents && vm.docsD.documents[kind]) || [];
        return list.filter(function (x) { return +x.id === +id; })[0] || list[0] || null;
    }
    function kindWord(kind, doc) {
        if (!doc) { return ''; }
        var f = doc.fields || {};
        return kind === 'poid' ? f.title : kind === 'licence' ? f.licence_type : kind === 'medical' ? ((doc.components || [])[0] || {}).title || 'Medical' : f.title;
    }
    function expOf(kind, doc) {
        if (!doc) { return ''; }
        var f = doc.fields || {};
        if (kind === 'poid') { return nice(f.expiry_date); }
        if (kind === 'licence') { var r = (doc.ratings || []).filter(function (x) { return ymdOk(x.expiry_date); })[0]; return r ? nice(r.expiry_date) : nice(f.licence_expiry_date); }
        if (kind === 'medical') { var c = (doc.components || []).filter(function (x) { return ymdOk(x.expiry_date); })[0]; return c ? nice(c.expiry_date) : ''; }
        return '';
    }
    function lineOf(q, doc) {
        if (!doc) { return ''; }
        var exp = expOf(q.kind, doc), changed = (doc.club_changes || []).length;
        var lead = exp ? (q.kind === 'licence' ? 'Rating expires ' : 'Expires ') + exp : '';
        if (changed && (doc.club_changes[0].action === 'club_added')) { return 'Added by the club · ' + nice(String(doc.club_changes[0].at).slice(0, 10)); }
        return lead + (changed ? (lead ? ' · ' : '') + 'corrected by the club' : (q.state === 'check' ? (lead ? ' · ' : '') + 'uploaded ' + McFmt.day(doc.updated_at) : ''));
    }
    function build() {
        var d = vm.docsD;
        if (!d) { dv.queue = []; return; }
        var f = vm.first;
        dv.can = d.can || {};
        dv.ro = !dv.can.check && !dv.can.write;
        dv.queue = (d.queue || []).map(function (q) {
            var doc = q.id ? docOf(q.kind, q.id) : null, st = ST[q.state] || ST.none, opt = q.kind === 'differences' && q.state === 'none';
            var sub = q.state === 'check' ? lineOf(q, doc) : q.state === 'verified' ? 'Checked' + (doc && doc.checked && doc.checked.by && doc.checked.by.name ? ' by ' + doc.checked.by.name : '') + (doc && doc.checked && doc.checked.at ? ' on ' + nice(String(doc.checked.at).slice(0, 10)) : '')
                : q.state === 'asked' ? 'You asked on ' + (doc && doc.asked ? McFmt.day(doc.asked.at) : '') + (doc && doc.asked ? ' · ' + M.lc(reasonWord(doc.asked.reason)) : '')
                : opt ? 'None recorded · not needed to book' : vm.temp ? 'Not added yet · yours to add' : 'Waiting for ' + f + ' to add it';
            return { k: q.kind, id: q.id, state: q.state, n: +q.images || 0, has: q.state !== 'none', name: M.docName(q.kind), ic: M.docIc(q.kind), st: st, opt: opt, sub: sub,
                em: q.state !== 'none' ? String(kindWord(q.kind, doc) || '').split(' · ')[0] : '' };
        });
        var c = d.counts || {}, up = dv.queue.filter(function (x) { return x.has; }).length, done = dv.queue.filter(function (x) { return x.state === 'verified'; }).length;
        dv.qh = { todo: +c.to_check || 0, up: up, done: done, bar: '--v:' + (up ? Math.round(done / up * 100) : 0) + '%', good: up && done === up };
        if (!dv.cur || !dv.queue.some(function (x) { return x.k === dv.cur; })) {
            var pick = dv.queue.filter(function (x) { return x.state === 'check'; })[0] || dv.queue.filter(function (x) { return x.has; })[0] || dv.queue[0];
            dv.cur = pick ? pick.k : null;
        }
        stage();
        then();
    }
    function reasonWord(k) { var r = ((vm.docsD && vm.docsD.reasons) || []).filter(function (x) { return x.k === k; })[0]; return r ? r.t : k || ''; }
    dv.reasonWord = reasonWord;

    /* the chosen document: its rows (what was typed, with the club's corrections) */
    function stage() {
        var q = dv.queue.filter(function (x) { return x.k === dv.cur; })[0] || null;
        dv.q = q;
        dv.doc = q && q.id ? docOf(q.k, q.id) : null;
        dv.rows = rowsOf(q, dv.doc);
        dv.exp = q ? expOf(q.k, dv.doc) : '';
        dv.line = q && dv.doc ? lineOf(q, dv.doc) : '';
        dv.clubN = dv.doc ? (dv.doc.club_changes || []).length : 0;
        var hasList = dv.queue.filter(function (x) { return x.has; }), at = q ? hasList.map(function (x) { return x.k; }).indexOf(q.k) : -1;
        dv.nav = hasList.length > 1 && at > -1 ? { at: at + 1, n: hasList.length, prev: hasList[(at + hasList.length - 1) % hasList.length].k, next: hasList[(at + 1) % hasList.length].k } : null;
        var nx = dv.queue.filter(function (x) { return x.state === 'check' && (!q || x.k !== q.k); })[0];
        dv.nextName = nx ? M.lc(nx.name) : null;
        dv.page = 0;
        if (q && dv.doc) { loadImgs(q.k, dv.doc); }
    }
    function rowsOf(q, doc) {
        if (!q || !doc) { return []; }
        var f = doc.fields || {}, rows = [], k = q.k;
        if (k === 'poid') { rows.push(['Document', f.title, 'title'], ['Expires', nice(f.expiry_date) || 'Does not say', 'expiry_date']); }
        if (k === 'licence') {
            rows.push(['Licence', [f.licence_type, f.authority].filter(Boolean).join(' · '), 'licence_id'], ['Number', f.licence_number || '—', 'licence_number'],
                ['Issued', nice(f.licence_issue_date) || '—', 'licence_issue_date'], ['Licence expires', nice(f.licence_expiry_date) || 'Does not expire', 'licence_expiry_date']);
            (doc.ratings || []).forEach(function (r) { rows.push([(r.abbreviation || r.title) + ' valid until', nice(r.expiry_date) || 'Does not expire', 'rating:' + r.rating_id]); });
        }
        if (k === 'medical') {
            rows.push(['Authority', f.authority || '—', 'authority_id']);
            (doc.components || []).forEach(function (c) { rows.push([(c.title || 'Medical') + ' valid until', nice(c.expiry_date) || '—', 'component:' + c.component_id]); });
            rows.push(['Certificate number', f.certificate_number || '—', 'certificate_number'], ['Date of the examination', nice(f.examination_date) || '—', 'examination_date'], ['Limitations', f.limitations || 'None', 'limitations']);
        }
        if (k === 'differences') {
            var cond = [+f.day ? 'Day' : '', +f.night ? 'Night' : '', +f.vfr ? 'VFR' : '', +f.ifr ? 'IFR' : ''].filter(Boolean).join(', ');
            rows.push(['Differences', f.title || '—', 'differences_id'], ['Signed off on', nice(f.sign_off_date) || '—', 'sign_off_date'], ['Conditions', cond || '—', 'conditions']);
        }
        /* the club's corrections of THIS version: "Corrected by Jo Marsh · Priya entered ~~9 Sep 2028~~" */
        var was = {};
        (doc.club_changes || []).forEach(function (ch) {
            (ch.fields || []).forEach(function (x) {
                var key = x.field === 'expiry_date' && k === 'licence' ? 'licence_expiry_date' : x.field;
                if (!was[key]) { was[key] = { v: /date/.test(key) ? (nice(x.before) || x.before) : x.before, by: ch.by && ch.by.name }; }
            });
        });
        return rows.map(function (r) { var w = was[r[2]]; return { t: r[0], v: r[1] || '—', key: r[2], was: w && w.v != null && w.v !== '' ? w.v : null, by: w ? w.by : null }; });
    }
    /* what comes after the checking (member-docs.js docThen) */
    function then() {
        var left = vm.left || [], theirs = left.filter(function (i) { return !i.mine; });
        if (vm.ro || vm.temp) { dv.then = null; return; }
        if (vm.ok) { dv.then = { k: 'done' }; return; }
        if (dv.qh.todo) { dv.then = { k: 'todo', n: dv.qh.todo }; return; }
        if (theirs.length) { dv.then = { k: 'wait', words: theirs.map(function (i) { return M.lc(i.t); }).join(', '), left: left.map(function (i) { return M.lc(i.t); }).join(', ') }; return; }
        dv.then = { k: 'go' };
    }
    $scope.$on('mbr:docs', function () { build(); });
    $scope.$watch(function () { return vm.ok + '|' + (vm.left || []).length; }, function () { if (dv.qh) { then(); } });

    dv.open = function (k) {
        if (dv.form()) { dv.cancel(); }           // a form left half-way: its staged files go with it
        dv.cur = k; dv.mode = null; dv.all = false; vm.confirm = null;
        stage();
        if (vm.phone) { dv.sheet = true; }
    };
    dv.closeSheet = function () { if (dv.busy) { return; } if (dv.form()) { dv.cancel(); } dv.sheet = false; dv.mode = null; };

    /* ── the scans (encrypted): fetched decrypted for this page, the password asked again when the API wants it ── */
    function key(k, doc) { return k + ':' + (doc && doc.id); }
    function fetchImgs(k, doc) {
        if (k === 'poid') { return PoidService.GetById(doc.id, 0, 1).then(function (d) { return d && d.success ? { list: (d.poid && d.poid.images) || [] } : d; }); }
        if (k === 'licence') { return LicenceService.GetById(doc.id, 0, 1).then(function (d) { return d && d.success ? { list: (d.licence && d.licence.images) || [] } : d; }); }
        if (k === 'medical') { return McMbrData.medicalScan(vm.club, doc.id).then(function (d) { return d && d.success ? { list: (d.medical && d.medical.images) || [] } : d; }); }
        return DifferencesService.GetByUserIdClub(vm.docsD.user_id, vm.club).then(function (d) { return d && d.success && d.differences ? { list: d.differences.images || [] } : d; });
    }
    function loadImgs(k, doc, force) {
        var kk = key(k, doc);
        if (dv.imgs[kk] && !force && dv.imgs[kk].st !== 'fail') { return; }
        if (!(doc.images || []).length && k !== 'differences') { dv.imgs[kk] = { st: 'ok', list: [], club: {} }; return; }
        dv.imgs[kk] = { st: 'loading', list: [] };
        fetchImgs(k, doc).then(function (d) {
            if (d && d.list) {
                var club = {};
                (doc.club_changes || []).forEach(function (ch) { if (angular.isArray(ch.images)) { ch.images.forEach(function (id) { club[id] = true; }); } });
                dv.imgs[kk] = { st: 'ok', list: d.list.filter(function (im) { return im && /^data:/.test(im.data_uri || ''); }).map(function (im) { return { id: im.id, url: im.data_uri, club: !!club[im.id] }; }), club: club };
                return;
            }
            if (d && d.fail === 'templogin') { dv.imgs[kk] = { st: 'pw' }; return; }
            // 7 Dec 2026: a second factor is asked for instead (the admin has two-step, or the club asks its staff for it):
            // SecondFactorGate's dialog, then the scans load; backing out leaves "Try again" with the reason
            if (SecondFactorGate.handle(d, function () { loadImgs(k, doc, true); }, function (res, why) {
                dv.imgs[kk] = { st: 'fail', why: res.setup || why.fail === 'second_factor_setup' ? (why.message || 'Set up two-step sign-in to open the scans.') : 'Confirm it’s you to open the scans.' };
            })) { ToastService.handledInline(); return; }
            ToastService.handledInline();
            var locked = d && d.error === 'FORBIDDEN';
            dv.imgs[kk] = { st: 'fail', locked: locked,
                why: locked ? 'You can’t open the scans of ' + vm.first + '’s ' + M.lc(M.docName(k)) + ', so it can’t be checked from here. Admins and super admins can.'
                    : (d && typeof d.message === 'string' && d.message) || 'The scans could not be opened just now.' };
        });
    }
    dv.im = function () {
        if (dv.mode === 'add') { return { st: 'ok', list: dv.addImgs || [] }; }      // a document being added: the scans just uploaded
        return dv.q && dv.doc ? dv.imgs[key(dv.q.k, dv.doc)] : null;
    };
    /* the decision (It matches · Something's different · Undo) is offered only once the scans are on the screen */
    dv.seen = function () { var im = dv.im(); return !!(im && im.st === 'ok'); };
    dv.retry = function () { if (dv.q && dv.doc) { loadImgs(dv.q.k, dv.doc, true); } };
    dv.unlock = function () {
        if (!dv.pw.v) { dv.pw.err = 'Enter your password'; return; }
        dv.pw.busy = true;
        AuthenticationService.Login3(dv.pw.v, U.sample(120), function (res) {
            $timeout(function () {
                dv.pw.busy = false;
                if (res && res.success) { dv.pw = { v: '', err: null, busy: false }; dv.imgs = {}; if (dv.q && dv.doc) { loadImgs(dv.q.k, dv.doc, true); } return; }
                dv.pw.err = 'That isn’t your password. Try again.'; dv.pw.v = '';
            });
        });
    };
    dv.step = function (n) { var im = dv.im(), max = im && im.list ? im.list.length - 1 : 0; dv.page = Math.max(0, Math.min(max, dv.page + n)); };
    var full = null;
    dv.full = function (i) {
        var im = dv.im();
        if (!im || !im.list || !im.list.length) { return; }
        if (i !== undefined) { dv.page = i; }
        var q = dv.q;
        full = TaDocFull.open({
            index: dv.page, actions: false,
            count: function () { var x = dv.im(); return x && x.list ? x.list.length : 0; },
            at: function (n) { var x = dv.im(), it = x && x.list ? x.list[n] : null; return { url: it ? it.url : null, kind: 'image', title: q.name + ' · ' + vm.m._name, sub: dv.mode === 'add' ? 'Not saved yet' : (dv.line || '') }; },
            onIndex: function (n) { dv.page = n; },
            onClose: function () { full = null; }
        });
    };
    $scope.$on('$destroy', function () { if (full) { full.close(); } });

    /* ── the decision: it matches / undo / something's different ── */
    dv.check = function (on) {
        var q = dv.q; if (!q || !dv.doc) { return; }
        dv.busy = true;
        McMbrData.docCheck(vm.club, vm.mid, { kind: q.k, doc_id: dv.doc.id, checked: on ? 1 : 0 }).then(function (d) {
            dv.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); ToastService.error('Not saved', (d && d.message) || 'Try again.'); return; }
            var next = on ? dv.queue.filter(function (x) { return x.state === 'check' && x.k !== q.k; })[0] : null;
            ToastService.success(on ? q.name + ' checked' : q.name + ' is back to “to check”', on ? (next ? 'Next: ' + M.lc(next.name) : 'Nothing left to check.') : '');
            if (d.approved_now) { ToastService.success(vm.first + ' can book now', 'The five are in place and the check flight was signed off.'); }
            dv.mode = null;
            if (next) { dv.cur = next.k; } else if (dv.sheet && on) { dv.sheet = false; }
            refresh();
        });
    };
    dv.askOn = function () { dv.mode = 'ask'; dv.reason = ((vm.docsD.reasons || [])[0] || {}).k || 'unreadable'; dv.note = ''; };
    dv.ask = function () {
        var q = dv.q; if (!q || !dv.doc) { return; }
        if ((dv.note || '').length > 1000) { ToastService.warning('Too long', '1,000 characters at most.'); return; }
        dv.busy = true;
        McMbrData.docQuery(vm.club, vm.mid, { kind: q.k, doc_id: dv.doc.id, reason: dv.reason, note: (dv.note || '').trim() || undefined }).then(function (d) {
            dv.busy = false;
            if (!d || d.success === false) {
                ToastService.handledInline();
                ToastService.error(d && d.error === 'NO_EMAIL' ? 'No email to write to' : 'Not sent', (d && d.message) || 'Try again.');
                return;
            }
            ToastService.success('Email to ' + vm.first, M.lc(q.name) + ': ' + M.lc(reasonWord(dv.reason)));
            dv.mode = null;
            var next = dv.queue.filter(function (x) { return x.state === 'check' && x.k !== q.k; })[0];
            if (next) { dv.cur = next.k; } else if (dv.sheet) { dv.sheet = false; }
            refresh();
        });
    };
    function refresh() { return vm.reloadDocs().then(function () { vm.afterDocs(); }); }

    /* ── Correct the details · Add a document: the draft, its fields and what they must say ──
       Redone on 12 Dec 2026 (owner: "It doesn't make it clear you need an expiry, not clear if you managed to select a class
       for the medical, and the examined on is again not clear. Also - it doesn't show you the image / pdf / file on the left
       hand side so that you are able to read these details … it would be nice if you could type the date"):
       every needed field says Required and Save marks what is missing on the field itself (dv.errs); a medical's classes are
       ticks with their date under them; the dates are typed (<ta-date-type>, its state in dv.st / row._st); and the scans the
       admin uploads are drawn beside the form (dv.addImgs, read back by documents/…/staged). */
    dv.today = (function () { var n = new Date(); function p(x) { return (x < 10 ? '0' : '') + x; } return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate()); })();
    dv.st = {}; dv.errs = {}; dv.tried = false;
    var refsP = null;
    function refs() {
        if (!refsP) {
            dv.refs = { loading: true };
            refsP = $q.all([LicenceService.GetLicenceTypes(), LicenceService.GetAuthority(), DifferencesService.GetDifferences(), LicenceService.GetRatings(), MedicalService.GetComponents()]).then(function (r) {
                function arr(x) { return angular.isArray(x) ? x : (x && angular.isArray(x.items) ? x.items : []); }
                dv.refs = {
                    types: arr(r[0]).map(function (t) { return { v: +t.id, t: t.abbreviation || t.title, s: t.abbreviation ? t.title : '' }; }),
                    auth: arr(r[1]).map(function (a) { return { v: +a.id, t: a.country || a.title || a.abbreviation, s: a.abbreviation || '' }; }),
                    diffs: arr(r[2]).map(function (x) { return { v: +x.id, t: x.title }; }),
                    ratings: arr(r[3]).map(function (x) { return { v: +x.id, t: x.abbreviation || x.title, s: x.abbreviation ? x.title : '' }; }),
                    /* cert: a class of medical (it runs out); the others are dates done (the last ECG, the last audiogram) */
                    comps: arr(r[4]).map(function (x) { return { v: +x.id, t: x.title, s: x.description || '', cert: x.is_certificate === undefined || +x.is_certificate === 1 }; })
                };
            });
        }
        return refsP.then(lists);
    }
    function compRef(id) { return ((dv.refs && dv.refs.comps) || []).filter(function (x) { return x.v === +id; })[0] || null; }
    dv.isCert = function (c) { var r = compRef(c.id); return !r || r.cert; };
    dv.notCert = function (c) { return !dv.isCert(c); };
    /* the rating picker's list: what is already on the licence is grey and says so */
    function lists() {
        if (!dv.refs || dv.refs.loading || !dv.f || !dv.f.ratings) { return; }
        var has = {};
        dv.f.ratings.forEach(function (r) { has[r.id] = true; });
        dv.ratingList = (dv.refs.ratings || []).map(function (r) { return has[r.v] ? { v: r.v, t: r.t, s: r.s, off: 'Already on the licence' } : r; });
    }
    function draftOf(k, doc) {
        var f = (doc && doc.fields) || {};
        if (k === 'poid') { return { title: f.title || 'Passport', expiry_date: ymdOk(f.expiry_date) }; }
        if (k === 'licence') {
            /* noExpiry (the licence) and noExp (each rating): "It doesn't expire", said on purpose with a tick (an empty date
               is never read as that in the form). On file, a licence or a rating with no date is one that does not expire
               (12 Dec 2026: the server sends no_expiry with each rating and takes it back). The test date of a rating is
               not asked for (nothing reads it); one on file rides along unseen, so a correction keeps it. */
            return { licence_id: +f.licence_id || 0, authority_id: +f.authority_id || 0, licence_number: f.licence_number || '', licence_issue_date: ymdOk(f.licence_issue_date), licence_expiry_date: ymdOk(f.licence_expiry_date),
                noExpiry: !!doc && !ymdOk(f.licence_expiry_date),
                ratings: ((doc && doc.ratings) || []).map(function (r) { return { id: +r.rating_id, title: r.abbreviation || r.title, test_date: ymdOk(r.test_date), expiry_date: ymdOk(r.expiry_date), noExp: !ymdOk(r.expiry_date) }; }) };
        }
        if (k === 'medical') {
            return { authority_id: +f.authority_id || 0, certificate_number: f.certificate_number || '', examination_date: ymdOk(f.examination_date), limitations: f.limitations || '',
                components: ((doc && doc.components) || []).map(function (c) { return { id: +c.component_id, title: c.title, expiry_date: ymdOk(c.expiry_date) }; }) };
        }
        return { differences_id: +f.differences_id || 0, title: f.title || '', sign_off_date: ymdOk(f.sign_off_date), day: !!+f.day, night: !!+f.night, vfr: !!+f.vfr, ifr: !!+f.ifr };
    }
    /* the draft as the server takes it (documents/write "fields"): nothing of the form's own (noExpiry, the states) */
    function bodyOf(k, f) {
        function t(x) { return String(x == null ? '' : x).trim(); }
        if (k === 'poid') { return { title: t(f.title), expiry_date: f.expiry_date || null }; }
        if (k === 'licence') {
            return { licence_id: +f.licence_id || null, authority_id: +f.authority_id || null, licence_number: t(f.licence_number), licence_issue_date: f.licence_issue_date || null,
                licence_expiry_date: f.noExpiry ? null : (f.licence_expiry_date || null),
                ratings: f.ratings.map(function (r) { return { id: r.id, test_date: r.test_date || null, expiry_date: r.noExp ? null : (r.expiry_date || null), no_expiry: !!r.noExp }; }) };
        }
        if (k === 'medical') {
            return { authority_id: +f.authority_id || null, certificate_number: t(f.certificate_number), examination_date: f.examination_date || null, limitations: t(f.limitations),
                components: f.components.map(function (c) { return { id: c.id, expiry_date: c.expiry_date || null }; }) };
        }
        return { differences_id: +f.differences_id || null, sign_off_date: f.sign_off_date || null, day: f.day ? 1 : 0, night: f.night ? 1 : 0, vfr: f.vfr ? 1 : 0, ifr: f.ifr ? 1 : 0 };
    }
    /* what to send: everything said (adding), or only what changed (correcting) */
    function diff(k, f, f0, all) {
        var a = bodyOf(k, f), b = bodyOf(k, f0), out = {};
        Object.keys(a).forEach(function (x) {
            var v = a[x];
            if (all) { if (angular.isArray(v) ? v.length : (v !== null && v !== '' && v !== 0)) { out[x] = v; } return; }
            if (JSON.stringify(v) !== JSON.stringify(b[x])) { out[x] = v === '' ? null : v; }
        });
        return out;
    }
    /* what the document must say before it is saved → { field: 'what to do' } ('' = the date field says it itself).
       Correcting: a detail that was already empty may stay empty (an old record), one that was filled may not be emptied. */
    function validate() {
        var q = dv.q, f = dv.f, f0 = dv.f0, add = dv.mode === 'add', e = {};
        if (!q || !f) { return e; }
        function none(v) { return v === null || v === undefined || v === '' || v === 0; }
        function off(st) { return st === 'part' || st === 'bad' || st === 'range'; }
        function need(key, v, v0, msg) { if (none(v) && (add || !none(v0))) { e[key] = msg; } }
        function date(key, st, v, v0, msg) { if (off(st)) { e[key] = ''; } else { need(key, v, v0, msg); } }
        /* a row's date as it was before (a rating, a class): a row that is new here has none, so its date is needed */
        function was(list, id, key) { var r = (list || []).filter(function (x) { return x.id === id; })[0]; return r ? r[key] : 'new'; }
        if (q.k === 'poid') {
            need('title', String(f.title || '').trim(), f0.title, 'Say what kind of document it is');
            date('expiry_date', dv.st.expiry_date, f.expiry_date, f0.expiry_date, 'Type the date it expires, as printed on it');
        }
        if (q.k === 'licence') {
            need('licence_id', f.licence_id, f0.licence_id, 'Choose the licence');
            need('authority_id', f.authority_id, f0.authority_id, 'Choose the country that issued it');
            need('licence_number', String(f.licence_number || '').trim(), f0.licence_number, 'Type the licence number');
            date('licence_issue_date', dv.st.licence_issue_date, f.licence_issue_date, f0.licence_issue_date, 'Type the date it was issued');
            if (!f.noExpiry) {
                if (off(dv.st.licence_expiry_date)) { e.licence_expiry_date = ''; }
                else if (!f.licence_expiry_date) { e.licence_expiry_date = 'Type the date, or tick “It doesn’t expire”'; }
                else if (f.licence_issue_date && f.licence_expiry_date <= f.licence_issue_date) { e.licence_expiry_date = 'It can’t expire before it was issued'; }
            }
            /* each rating: its date, or the tick (the server asks the same of every rating it is sent) */
            f.ratings.forEach(function (r) {
                if (r.noExp) { return; }
                if (off(r._st)) { e['r' + r.id] = ''; }
                else if (!r.expiry_date) { e['r' + r.id] = 'Type the date it is valid until, or tick “It doesn’t expire”'; }
            });
        }
        if (q.k === 'medical') {
            if (!f.components.filter(dv.isCert).length && (add || f0.components.filter(dv.isCert).length)) { e.components = 'Tick the class printed on the certificate'; }
            f.components.forEach(function (c) {
                date('c' + c.id, c._st, c.expiry_date, was(f0.components, c.id, 'expiry_date'), dv.isCert(c) ? 'Type the date this class runs out' : 'Type the date it was done');
            });
            need('authority_id', f.authority_id, f0.authority_id, 'Choose the country that issued it');
            need('certificate_number', String(f.certificate_number || '').trim(), f0.certificate_number, 'Type the number printed on the certificate');
            date('examination_date', dv.st.examination_date, f.examination_date, f0.examination_date, 'Type the date of the examination');
        }
        if (q.k === 'differences') {
            if (add && !f.differences_id) { e.differences_id = 'Choose which differences training'; }
            date('sign_off_date', dv.st.sign_off_date, f.sign_off_date, f0.sign_off_date, 'Type the date it was signed off');
        }
        if (add && q.k !== 'differences' && !(dv.addImgs || []).length) { e.images = 'Add a photo or a PDF of it first'; }
        return e;
    }
    dv.errN = function () { return Object.keys(dv.errs).length; };
    dv.bad = function (key) { return dv.errs[key] !== undefined; };
    /* Save was pressed with something missing: mark it, say how much, bring the first one into view */
    function refuse() {
        dv.tried = true;
        dv.errs = validate();
        var n = dv.errN();
        if (!n) { return false; }
        ToastService.warning(n === 1 ? 'One thing to fix' : n + ' things to fix', n === 1 ? 'It is marked in the form.' : 'They are marked in the form.');
        $timeout(function () {
            var el = document.querySelector('.mbr-doc2 .ta-field--error');
            if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        }, 60);
        return true;
    }
    /* once Save has been pressed, the marks follow the typing: a fixed field clears at once */
    $scope.$watch(function () { return dv.tried && dv.f ? angular.toJson(dv.f) + angular.toJson(dv.st) + (dv.addImgs || []).length : ''; }, function () { if (dv.tried && dv.f) { dv.errs = validate(); } });
    function start(mode, doc) {
        dv.mode = mode; dv.st = {}; dv.errs = {}; dv.tried = false; dv.err = null; dv.addImgs = null; dv.page = 0;
        dv.f = draftOf(dv.q.k, doc); dv.f0 = angular.copy(dv.f);
        return refs();
    }
    function reset() { dv.mode = null; dv.f = null; dv.err = null; dv.addImgs = null; dv.errs = {}; dv.tried = false; dv.page = 0; }
    dv.form = function () { return dv.mode === 'add' || dv.mode === 'edit'; };
    dv.editOn = function () { start('edit', dv.doc); };
    /* Cancel: the files staged for a document that is not being added after all are thrown away */
    dv.cancel = function () { (dv.addImgs || []).forEach(function (x) { LicenceService.DeleteTmp(x.temp_path); }); reset(); };
    dv.noExp = function () { if (dv.f.noExpiry) { dv.f.licence_expiry_date = ''; } };
    dv.save = function () {
        if (refuse()) { return; }
        var q = dv.q, fields = diff(q.k, dv.f, dv.f0, false);
        if (!Object.keys(fields).length) { reset(); ToastService.success('Nothing changed', ''); return; }
        dv.busy = true; dv.err = null;
        McMbrData.docWrite(vm.club, vm.mid, { kind: q.k, doc_id: dv.doc.id, mode: 'correct', fields: fields }).then(function (d) {
            dv.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); dv.err = (d && d.message) || 'Not saved. Try again.'; return; }
            var n = (d.changes || []).length || Object.keys(fields).length;
            ToastService.success(McFmt.plural(n, 'detail') + ' corrected', d.emailed ? vm.first + ' is told by email.' : '');
            reset(); refresh();
        });
    };
    /* ── add an image or replace them (the club's side) ── */
    dv.upOn = function () { dv.mode = dv.mode === 'up' ? null : 'up'; dv.upMode = 'add'; dv.err = null; };
    /* the scans just uploaded for a document being added, read back so they can be shown beside its form (a PDF's pages
       too: the browser can't draw the staged copy itself). st: 'loading' | 'ok' | 'fail'; a scan that can't be drawn is
       still uploaded and still saved. */
    function showStaged(imgs) {
        for (var i = 0; i < imgs.length; i += 4) { (function (part) {
            McMbrData.docStaged(vm.club, vm.mid, { images: part.map(function (x) { return { temp_path: x.temp_path }; }) }).then(function (d) {
                var by = {};
                ((d && d.images) || []).forEach(function (x) { by[x.temp_path] = x.data_uri; });
                if (!d || d.success === false) { ToastService.handledInline(); }
                part.forEach(function (x) { x.url = /^data:image\//.test(by[x.temp_path] || '') ? by[x.temp_path] : null; x.st = x.url ? 'ok' : 'fail'; });
            });
        })(imgs.slice(i, i + 4)); }
    }
    dv.dropImg = function (i) {
        var x = (dv.addImgs || [])[i];
        if (!x) { return; }
        dv.addImgs.splice(i, 1);
        LicenceService.DeleteTmp(x.temp_path);
        dv.page = Math.max(0, Math.min(dv.page, dv.addImgs.length - 1));
    };
    dv.upDone = function ($flow) {
        var bad = ($flow.files || []).filter(function (f) { return U.upState(f) === 'bad'; });
        if (bad.length) { dv.err = U.upWhy(bad[0]) || 'A file didn’t upload. Try it again.'; $flow.cancel(); return; }
        var imgs = U.stagedImages($flow.files);
        $flow.cancel();
        if (!imgs.length) { return; }
        if (dv.mode === 'add') {
            imgs.forEach(function (x) { x.st = 'loading'; x.url = null; });
            dv.addImgs = (dv.addImgs || []).concat(imgs);
            dv.page = dv.addImgs.length - imgs.length;          // the first of the new ones
            dv.err = null;
            showStaged(imgs);
            return;
        }
        var q = dv.q;
        dv.busy = true; dv.err = null;
        McMbrData.docWrite(vm.club, vm.mid, { kind: q.k, doc_id: dv.doc.id, mode: 'images', images: imgs.map(function (x) { return { temp_path: x.temp_path }; }), replace: dv.upMode === 'repl' }).then(function (d) {
            dv.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); dv.err = (d && d.message) || 'Not saved. Try again.'; return; }
            ToastService.success(dv.upMode === 'repl' ? 'Replaced with your image' + (imgs.length > 1 ? 's' : '') : McFmt.plural(imgs.length, 'image') + ' added', dv.upMode === 'repl' ? vm.first + '’s are kept in the history.' : vm.first + ' is told by email.');
            dv.mode = null; dv.imgs = {}; refresh();
        });
    };
    /* ── add a document the member never uploaded ── */
    dv.addOn = function () {
        var k = dv.q.k;
        start('add', null).then(function () {
            /* a licence starts with SEP (land), as the member's own form does: the class rating most members fly on */
            if (dv.mode !== 'add' || k !== 'licence' || !dv.q || dv.q.k !== 'licence' || !dv.f || !dv.f.ratings || dv.f.ratings.length) { return; }
            var sep = (dv.refs.ratings || []).filter(function (x) { return /^SEP \(land\)$/i.test(x.t); })[0];
            if (sep) { dv.addRating(sep.v); }
        });
    };
    /* ratings (a licence): added from the picker, removed with ×, each with the date it is valid until or "It doesn't expire" */
    dv.ratingNoExp = function (r) { if (r.noExp) { r.expiry_date = ''; r._st = ''; } };
    dv.addRating = function (id) {
        var r = ((dv.refs && dv.refs.ratings) || []).filter(function (x) { return x.v === +id; })[0];
        if (r && !dv.f.ratings.some(function (x) { return x.id === r.v; })) { dv.f.ratings.push({ id: r.v, title: r.t, test_date: '', expiry_date: '', noExp: false }); }
        dv.newRating = null;
        lists();
    };
    dv.dropRating = function (r) { dv.f.ratings = dv.f.ratings.filter(function (x) { return x !== r; }); lists(); };
    /* the classes of a medical (and the ECG / audiogram dates): ticks, each with its own date under it */
    dv.hasComp = function (id) { return !!(dv.f && dv.f.components.some(function (x) { return x.id === +id; })); };
    dv.toggleComp = function (id) {
        var c = compRef(id);
        if (!c) { return; }
        if (dv.hasComp(id)) { dv.f.components = dv.f.components.filter(function (x) { return x.id !== c.v; }); return; }
        dv.f.components.push({ id: c.v, title: c.t, expiry_date: '' });
        /* straight to its date: the next thing to type */
        $timeout(function () { var el = document.getElementById('rev-f-comp-' + c.v); if (el) { el.focus(); } }, 80);
    };
    dv.addSave = function (checked) {
        var q = dv.q;
        if (refuse()) { return; }
        var fields = diff(q.k, dv.f, dv.f0, true);
        dv.busy = true; dv.err = null;
        McMbrData.docWrite(vm.club, vm.mid, { kind: q.k, mode: 'add', fields: fields, images: (dv.addImgs || []).map(function (x) { return { temp_path: x.temp_path }; }), save_as_checked: checked ? 1 : 0 }).then(function (d) {
            dv.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); dv.err = (d && d.message) || 'Not saved. Try again.'; return; }
            ToastService.success(q.name + ' added for ' + vm.first + (checked ? ' and checked' : ''), checked ? '' : 'It is yours to check.');
            reset(); refresh();
        });
    };
    /* where the details are printed: "as printed on the certificate" */
    dv.paper = function (k) { return k === 'medical' ? 'the certificate' : k === 'licence' ? 'the licence' : k === 'poid' ? 'the document' : 'the logbook or certificate'; };
    dv.kindWord = function (k) { return KIND_WORDS[k] || 'documents'; };
    dv.what = function (k) { return k === 'poid' ? 'a proof of ID' : k === 'differences' ? 'differences training' : 'a ' + M.lc(M.docName(k)); };

    build();
}
