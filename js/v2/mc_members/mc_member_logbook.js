/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members › one member › LOGBOOK (final fix 11, 1 Dec 2026). READ ONLY: staff never add, change or sign
   a line here. The owner: "To be able to view their total logbook / flights taken, again with headline figures as seen
   from within their account."
   Server: GET manage_club/v2/members/{club}/logbook/{member_id}?period&from&to&scope&q&page&per_page[&part=rows]
   (Models\MembersV2Logbook: every figure from PersonalLogbook::build, the member's own My Logbook read; the period is
   Models\MemberPeriod, shared with Money › Invoices and payments through McMbrPeriod.sel).
   The words follow My Logbook (js/v2/logbook/logbook.js: the tiles, "verified by a club" / "added by …", the roles, the
   currency band), said about the member to the staff member reading it. Hours are h:mm (LgbFmt.hm, the logbook's own).

   McMbrLogbook.mount(vm, $scope) puts everything on vm.lb (views/v2/mc_members/_logbook.html + _logbook_*.html, styles
   css/v2/mc-member-logbook.css, blocks .mbr-lb*). McMemberController calls vm.lb.ensure() when the tab is opened.
   Whose flights (final fix 12, 2 Dec 2026, the owner: "by default logbook for this club only, HOWEVER, also allow admins to
   "view whole logbook" as an option"): every visit starts on the member's flights AT THIS CLUB (vm.lb is made per page visit,
   so opening another member, or coming back later, starts there again, as the shared period does). The server decides who
   may choose more (d.can_whole: admins, super admins, ToAviate staff): for them the segment At {club} · Whole logbook ·
   Elsewhere; for anyone else no segment and a quiet "Admins can also see …" (d.whole_on). The currency card is everyone's,
   worked out from the whole logbook.
   Certified hours (final fix 17, 3 Dec 2026, the owner: "for super-admins … a stunning PDF export of hours flown … "Hours
   certified as of date + time --> verified true by XXXXXX" … only possible for the hours that were from THAT one club"): the
   Flights card's "Certified hours (PDF)" button, drawn only when the read says can_certify (a club super admin of this club as
   themselves: the server's rule) and the member has a flight here. Its dialog (views/v2/mc_members/_logbook_cert.html, vm.lb.cert):
   which flights (every flight at the club, or the dates the tab shows: the read's `certify` counts), who certifies (the read's
   certify.by), the signature on file (GET logbook_endorsements/my_signature) or <sig-pad> (+ "Keep this signature for next time"),
   the declaration (.ta-oath), then POST manage_club/v2/members/{club}/hours_certificate/{member_id} → the PDF (base64), saved as a
   Blob the way the Money tab saves its spreadsheet, and "See it" in TaDocFull. Final fix 17b: on one's own page the server says
   certify_own (a different super admin certifies them) and the page draws one quiet line instead of the button; the PDF's times
   are all UTC (the dialog's "As of" says so) and it comes locked against changes. Final fix 17c: the opened flight's brakes
   times are UTC too for a ToAviate club sheet ("Brakes off / on (UTC)"; a dash when its clock is not known), "as entered" for the
   member's own entries (brakesFact).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('McMbrLogbook', McMbrLogbook);
McMbrLogbook.$inject = ['$http', '$timeout', '$state', '$window', 'McFmt', 'LgbFmt', 'McMbrPeriod', 'ToastService', 'TaDocFull', 'LogbookEndorsementsService'];
function McMbrLogbook($http, $timeout, $state, $window, McFmt, LgbFmt, McMbrPeriod, ToastService, TaDocFull, LogbookEndorsementsService) {
    var F = LgbFmt;
    /* what the member was on a line (MembersV2Logbook::role_of), in My Logbook's words (CAP in logbook.js) */
    var ROLE = {
        pic: { t: 'Pilot in command', short: 'PIC', ic: 'fa-user' },
        instructing: { t: 'Instructing', short: 'Instructor', ic: 'fa-chalkboard-teacher' },
        dual: { t: 'Under instruction', short: 'Dual', ic: 'fa-user-friends' },
        picus: { t: 'PIC under supervision', short: 'PICUS', ic: 'fa-user-check' },
        copilot: { t: 'Co-pilot', short: 'Co-pilot', ic: 'fa-users' },
        other: { t: 'Role not recorded', short: 'Not set', ic: 'fa-question' }
    };
    var MON = F.MON, MONTH = F.MONTH;

    function base(club) { return '/api/v1/manage_club/v2/members/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function read(club, mid, p) { return $http.get(base(club) + '/logbook/' + (+mid || 0), { params: p }).then(ok, bad); }
    function certify(club, mid, body) { return $http.post(base(club) + '/hours_certificate/' + (+mid || 0), body).then(ok, bad); }

    function hm(h) { return F.hm(+h || 0); }
    function plural(n, w, ws) { return F.plural(+n || 0, w, ws); }
    function day(s) { return s ? McFmt.date(s) : ''; }
    function code(p) { return (p && (p.code || p.name)) || '?'; }
    function makeModel(make, model) {
        make = String(make || '').trim(); model = String(model || '').trim();
        if (model === '-') { model = ''; }
        if (make && (model.toLowerCase() + ' ').indexOf(make.toLowerCase() + ' ') === 0) { make = ''; }
        return [make, model].join(' ').trim();
    }
    function bar(v, max) { return '--v:' + (max > 0 ? Math.max(1.5, Math.round(v / max * 1000) / 10) : 0) + '%'; }

    function mount(vm, $scope) {
        var L = vm.lb = { d: null, loading: false, busy: false, err: null, rows: [], total: 0, page: 1, more: false, paging: false,
            q: '', scope: 'club', open: null, view: 'chart', sig: null, P: McMbrPeriod, ROLE: ROLE };
        var seq = 0, rseq = 0, qT = null;
        $scope.$on('$destroy', function () { if (qT) { $timeout.cancel(qT); } });

        function first() { return vm.first || 'They'; }
        function sig() { var s = McMbrPeriod.sel; return [s.key, s.from || '', s.to || '', L.scope].join('|'); }
        function params(extra) {
            var p = angular.extend({}, McMbrPeriod.params(), { scope: L.scope, per_page: 50 });
            if (L.q) { p.q = L.q; }
            return angular.extend(p, extra || {});
        }

        /* the whole read: figures, breakdowns and the first 50 lines. A changed period or scope keeps the old figures,
           dimmed, until the new ones arrive (L.busy). */
        function load() {
            var my = ++seq;
            L.err = null;
            if (L.d) { L.busy = true; } else { L.loading = true; }
            L.sig = sig();
            return read(vm.club, vm.mid, params()).then(function (d) {
                if (my !== seq) { return; }
                L.loading = false; L.busy = false;
                if (!d || d.success === false) {
                    ToastService.handledInline();
                    if (!L.d) { L.err = (d && d.message) || 'The logbook could not be loaded.'; return; }
                    L.sig = null;
                    ToastService.error('Not refreshed', (d && d.message) || 'Try again.');
                    return;
                }
                L.d = d;
                L.scope = d.scope || L.scope;
                L.open = null;
                build();
                setRows(d, false);
            });
        }
        /* the lines only (the search, Show more) */
        function loadRows(append) {
            var my = ++rseq, page = append ? L.page + 1 : 1;
            L.paging = true;
            return read(vm.club, vm.mid, params({ part: 'rows', page: page })).then(function (d) {
                if (my !== rseq) { return; }
                L.paging = false;
                if (!d || d.success === false) { ToastService.handledInline(); ToastService.error('Not loaded', (d && d.message) || 'Try again.'); return; }
                setRows(d, append);
            });
        }
        function setRows(d, append) {
            var rows = (d.rows || []).map(rowView);
            L.rows = append ? L.rows.concat(rows) : rows;
            L.page = +d.page || 1; L.total = +d.total || 0; L.more = !!d.more;
            L.shownQ = d.q || '';
        }

        L.ensure = function () { if (!L.loading && (!L.d || L.sig !== sig())) { load(); } };
        L.periodChanged = function () { load(); };
        L.setScope = function (s) { if (s === L.scope || L.busy) { return; } L.scope = s; load(); };
        L.reload = function () { L.err = null; load(); };
        L.seeAll = function () { McMbrPeriod.sel.key = 'all'; McMbrPeriod.sel.from = null; McMbrPeriod.sel.to = null; load(); };
        L.search = function () { if (qT) { $timeout.cancel(qT); } qT = $timeout(function () { qT = null; L.open = null; loadRows(false); }, 300); };
        L.clearQ = function () { L.q = ''; if (qT) { $timeout.cancel(qT); qT = null; } L.open = null; loadRows(false); };
        L.showMore = function () { if (!L.paging) { loadRows(true); } };
        L.toggle = function (r) { L.open = L.open === r.k ? null : r.k; };
        L.setView = function (v) { L.view = v; };
        /* a flight at THIS club: the v2 Flights page opened on that day with the row open */
        L.openFlight = function (r) { if (r.pls) { $state.go('dashboard.v2.mc_flights', { day: r.date, open: r.pls }); } };
        L.replay = function (r) { if (r.track && r.pls) { $state.go('dashboard.flight_replay', { flight_id: r.pls }); } };

        /* ── Certified hours (PDF): final fix 17. The server decides who (can_certify) and counts the flights (certify). ── */
        var CERT_STEPS = ['Reading the flights at the club', 'Drawing the pages', 'Signing and recording it'];
        var certUrl = null, certTimers = [];
        function certForget() { if (certUrl) { try { $window.URL.revokeObjectURL(certUrl); } catch (e) {} certUrl = null; } }
        function certStop() { certTimers.forEach(function (t) { $timeout.cancel(t); }); certTimers = []; }
        $scope.$on('$destroy', function () { certStop(); certForget(); TaDocFull.close(); });
        /* a refusal said below the fold of a phone's sheet is brought into view */
        function certShow(sel) { $timeout(function () { var el = $window.document.querySelector(sel); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'nearest' }); } }, 0); }
        function certFocus(sel) { $timeout(function () { var el = $window.document.querySelector(sel); if (el && el.focus) { try { el.focus({ preventScroll: false }); } catch (e) { el.focus(); } } }, 0); }
        L.openCert = function () {
            if (!L.canCert || (L.cert && L.cert.busy)) { return; }
            var s = L.d.certify, r = L.d.range || {}, f = first();
            var ev = s.every || {}, sh = s.shown || {};
            certForget();
            L.cert = {
                step: 'ask', f: f, name: (vm.m && vm.m._name) || f, club: s.club || L.clubTitle,
                by: (s.by && s.by.name) || '', post: (s.by && s.by.post) || '', period: 'every',
                every: { n: +ev.flights || 0, h: hm(ev.total_time), words: ev.first ? McFmt.date(ev.first) + ' to ' + McFmt.date(sh.today || s.today || McFmt.today()) : '' },
                /* "the dates shown" only when the tab shows less than every flight */
                shownOk: r.key !== 'all', shown: { n: +sh.flights || 0, h: hm(sh.total_time), words: McMbrPeriod.words(r), label: r.label || McMbrPeriod.label(r.key) },
                range: { key: r.key, from: r.from || null, to: r.to || null },
                ok: false, err: {}, why: '', sigLoad: true, stamp: null, pad: false, sig: '', keep: false, busy: false
            };
            L.cert.decl = 'I certify that these hours are a true record of ' + f + '’s flying at ' + L.cert.club + ', as held in the club’s records.';
            var c = L.cert;
            LogbookEndorsementsService.GetMySignature().then(function (d) {
                if (L.cert !== c) { return; }
                c.sigLoad = false;
                c.stamp = d && d.success !== false && d.exists && d.signature && /^data:image\/png;base64,/.test(d.signature.signature_image || '') ? d.signature.signature_image : null;
            });
        };
        L.closeCert = function () { if (!L.cert || L.cert.busy) { return; } certStop(); certForget(); TaDocFull.close(); L.cert = null; };
        L.certPeriod = function (k) { if (L.cert && !L.cert.busy && (k === 'every' || (L.cert.shownOk && L.cert.shown.n))) { L.cert.period = k; L.cert.why = ''; } };
        L.certPad = function (on) { var c = L.cert; if (!c) { return; } c.pad = !!on; c.err.sig = null; if (!on) { c.sig = ''; c.keep = false; } };
        L.certGo = function () {
            var c = L.cert;
            if (!c || c.busy) { return; }
            c.err = {}; c.why = '';
            if (!c.ok) { c.err.decl = 'Tick the declaration first: it is printed in your name on every page.'; certFocus('#mbr-lb-cert-decl input'); return; }
            var body = c.period === 'shown' ? { period: c.range.key, from: c.range.from, to: c.range.to } : { period: 'all' };
            body.declaration = true;
            if (!c.stamp && c.pad && c.sig) { body.signature_image = c.sig; body.keep_signature = !!c.keep; }
            c.busy = true; c.step = 'busy'; c.run = 0;
            var t0 = Date.now();
            certTimers.push($timeout(function () { c.run = 1; }, 700), $timeout(function () { c.run = 2; }, 1500));
            certify(vm.club, vm.mid, body).then(function (d) {
                /* the runway gets a moment even when the answer is quick (the sign-in page's hold) */
                return $timeout(function () { return d; }, Math.max(0, 1300 - (Date.now() - t0)));
            }).then(function (d) {
                certStop();
                c.busy = false;
                if (L.cert !== c) { return; }
                if (!d || d.success === false || typeof d.data !== 'string') {
                    ToastService.handledInline();
                    c.step = 'ask';
                    var msg = (d && typeof d.message === 'string' && d.message) || 'The certificate could not be made just now. Try again.';
                    if (d && d.error === 'VALIDATION_ERROR' && d.field === 'declaration') { c.ok = false; c.err.decl = msg; certFocus('#mbr-lb-cert-decl input'); }
                    else if (d && d.error === 'VALIDATION_ERROR' && d.field === 'signature_image') { c.err.sig = msg; certShow('.mbr-lb-cert__pad'); }
                    else { c.why = msg; certShow('[data-e2e="mbr-lb-cert-why"]'); }
                    return;
                }
                try {
                    var bin = $window.atob(d.data), n = bin.length, u = new $window.Uint8Array(n);
                    for (var i = 0; i < n; i++) { u[i] = bin.charCodeAt(i); }
                    certForget();
                    certUrl = $window.URL.createObjectURL(new $window.Blob([u], { type: d.mime || 'application/pdf' }));
                } catch (e) { certUrl = null; }
                c.step = 'done';
                c.done = { ref: d.reference, file: d.filename || 'Certified hours.pdf', pages: +d.pages || 1, n: +d.flights || 0, signed: !!d.signed,
                    kind: d.signature_kind, kept: !!d.signature_kept, h: c.period === 'shown' ? c.shown.h : c.every.h };
                c.saved = L.certSave();
            });
        };
        /* the same way the Money tab saves its spreadsheet: a Blob and a link with the file's name */
        L.certSave = function () {
            var c = L.cert;
            if (!c || !c.done || !certUrl) { if (c && c.done) { c.saveErr = 'This browser would not keep the file.'; } return false; }
            try {
                var a = $window.document.createElement('a');
                a.href = certUrl; a.download = c.done.file; $window.document.body.appendChild(a); a.click(); a.remove();
                c.saveErr = '';
                return true;
            } catch (e) { c.saveErr = 'This browser would not save the file.'; return false; }
        };
        L.certSee = function () {
            var c = L.cert;
            if (!c || !c.done || !certUrl) { return; }
            TaDocFull.open({ count: 1, at: function () {
                return { url: certUrl, kind: 'pdf', title: 'Certified hours · ' + c.name, sub: c.done.ref + ' · ' + (c.done.pages === 1 ? '1 page' : c.done.pages + ' pages'),
                    name: String(c.done.file).replace(/\.pdf$/i, ''), ext: 'pdf' };
            } });
        };
        L.CERT_STEPS = CERT_STEPS;

        /* ── everything the tab draws, worked out once per read ── */
        function build() {
            var d = L.d, f = first(), tot = d.totals || {}, t = tot.grand || {}, n = +tot.flights || 0, c = d.counts || { period: {}, ever: {} };
            var range = d.range || {}, key = range.key;
            L.clubTitle = (d.club && d.club.title) || vm.clubTitle || 'this club';
            L.words = McMbrPeriod.words(range);
            L.periodLabel = range.label || McMbrPeriod.label(key);
            /* an admin's choice (d.can_whole): this club first, then the whole logbook, then only what is elsewhere */
            L.scopes = d.can_whole ? [['club', 'At ' + L.clubTitle, +c.period.club || 0], ['all', 'Whole logbook', +c.period.all || 0], ['elsewhere', 'Elsewhere', +c.period.elsewhere || 0]] : null;
            L.lead = d.can_whole && d.scope === 'all' ? 'Everything ' + f + ' sees in My Logbook: flights at every ToAviate club and the ones ' + f + ' added. Read only.'
                : d.can_whole && d.scope === 'elsewhere' ? f + '’s flights away from ' + L.clubTitle + ': at other ToAviate clubs, and the ones ' + f + ' added in My Logbook. Read only.'
                : f + '’s flights at ' + L.clubTitle + '. Read only.';
            L.adminsMay = !d.can_whole && !!d.whole_on;   /* "Admins can also see …": only while the switch offers it to them */
            /* the empty states */
            var everScope = +(c.ever || {})[d.scope] || 0;
            L.none = !(+(c.ever || {}).all);
            /* nothing at all in this answer's world: the whole logbook (an admin), or this club's flights (anyone else, and
               everyone with the owner's switch off). For a non-admin the member may still have flights elsewhere: never said */
            L.noneCard = d.can_whole
                ? { ic: 'fa-book-open', t: 'Nothing in ' + f + '’s logbook yet', s: 'Flights flown here appear once they are booked in.' + (vm.temp ? '' : ' ' + f + ' can also add flights from elsewhere in My Logbook.') }
                : { ic: 'fa-plane-departure', t: 'No flights at ' + L.clubTitle + ' yet', s: 'Flights flown here appear once they are booked in.' };
            L.noneHere = !L.none && d.scope === 'club' && !everScope;
            L.noneElse = !L.none && d.scope === 'elsewhere' && !everScope;
            L.nonePeriod = !L.none && everScope > 0 && !n;
            L.noneText = key === 'custom' ? 'No flights between ' + L.words.replace(' to ', ' and ') : 'No flights in the ' + String(L.periodLabel).toLowerCase().replace(/^this year$/, 'year so far');
            if (key === 'ytd') { L.noneText = 'No flights this year'; }
            if (key === 'last_year') { L.noneText = 'No flights last year'; }
            L.elseN = +(c.ever || {}).elsewhere || 0; L.hereN = +(c.ever || {}).club || 0;
            L.elseWord = L.elseN === 1 ? '1 flight elsewhere' : L.elseN + ' flights elsewhere';

            /* the headline tiles: My Logbook's buildTiles, said about the member */
            var since = key === 'all' ? (range.first ? ' since ' + F.fDate(range.first) : '') : ', ' + String(L.periodLabel).toLowerCase();
            /* My Logbook: a student (no licence on file) logs PIC only on solo flights */
            var cur = d.currency, student = !!(cur && cur.profile && !cur.profile.licensed);
            L.tiles = [
                { ic: 'fa-clock', k: 'Total time', v: hm(t.total_time), s: !n ? 'No flights' + since : plural(n, 'flight') + since },
                { ic: 'fa-user', k: 'PIC', v: hm(t.pic_time), s: student && +t.pic_time > 0 ? 'Pilot in command: ' + f + '’s solo flights' : 'As pilot in command' },
                { ic: 'fa-user-friends', k: 'Dual', v: hm(t.dual_time), s: 'With an instructor' },
                { ic: 'fa-moon', k: 'Night', v: hm(t.night_time), s: 'Estimated from sunset on club flights' },
                { ic: 'fa-plane-arrival', k: 'Landings', v: String((+t.day_landings || 0) + (+t.night_landings || 0)), s: (+t.day_landings || 0) + ' by day · ' + (+t.night_landings || 0) + ' at night' }
            ];
            if (+t.instructor_time > 0) { L.tiles.splice(3, 0, { ic: 'fa-chalkboard-teacher', k: 'Instructor', v: hm(t.instructor_time), s: 'Teaching, as the instructor' }); }
            L.tilesCls = L.tiles.length === 6 ? 'mc-tiles--3' : 'mc-tiles--5';
            var ver = +((tot.verified || {}).total_time) || 0, added = Math.max(0, (+t.total_time || 0) - ver);
            L.split = !n ? null : added > 0.001
                ? { ver: hm(ver), added: hm(added), all: ver < 0.001 }
                : { ver: hm(ver), added: null };
            L.also = [['cross_country_time', 'cross-country', 'fa-route'], ['ifr_time', 'instrument (IFR / IMC)', 'fa-cloud'], ['picus_time', 'PIC under supervision', 'fa-user-check'],
                ['copilot_time', 'co-pilot', 'fa-users']].filter(function (m) { return +t[m[0]] > 0; }).map(function (m) { return { v: hm(t[m[0]]), k: m[1], ic: m[2] }; });

            /* recent flying, always from today */
            var r = d.recent || {};
            L.recent = { last: r.last, lastLong: r.last ? F.fDayLong(r.last) : '', ago: r.last == null ? null : +r.days_ago || 0,
                agoWord: r.last == null ? 'Not yet' : (+r.days_ago === 0 ? 'Today' : +r.days_ago === 1 ? 'Yesterday' : plural(+r.days_ago, 'day') + ' ago'),
                lastWord: r.last ? 'Last flown · ' + F.fDayLong(r.last) : (d.scope === 'club' ? 'Hasn’t flown at ' + L.clubTitle + ' yet' : 'No flights logged yet'),
                wins: [['d30', 'Last 30 days'], ['d90', 'Last 90 days'], ['m12', 'Last 12 months']].map(function (w) {
                    var x = r[w[0]] || {};
                    return { k: w[1], flights: plural(+x.flights || 0, 'flight'), hours: hm(x.hours), ldg: plural(+x.landings || 0, 'landing'), none: !+x.flights };
                }) };
            L.cur = curView(cur, f);

            /* the breakdowns */
            var tt = +t.total_time || 0;
            var tmax = Math.max.apply(null, (d.by_type || []).map(function (x) { return +x.hours || 0; }).concat([0]));
            L.types = (d.by_type || []).map(function (x) {
                return { k: x.type, name: x.name && x.name !== x.type ? x.name : '', flights: +x.flights || 0, hours: hm(x.hours), pic: hm(x.pic), last: x.last ? day(x.last) : '—',
                    bar: bar(+x.hours || 0, tmax), aria: x.type + ': ' + hm(x.hours) + ', ' + plural(x.flights, 'flight') + ', ' + hm(x.pic) + ' in command' };
            });
            var amax = Math.max.apply(null, (d.by_aircraft || []).map(function (x) { return +x.hours || 0; }).concat([0]));
            L.acs = (d.by_aircraft || []).map(function (x) {
                return { reg: x.reg, sub: [x.type, x.name && x.name !== x.type ? x.name : ''].filter(Boolean).join(' · '), c: x.colour || null, here: +x.here > 0, flights: +x.flights || 0,
                    hours: hm(x.hours), pic: hm(x.pic), last: x.last ? day(x.last) : '—', bar: bar(+x.hours || 0, amax), aria: x.reg + ': ' + hm(x.hours) + ', ' + plural(x.flights, 'flight') };
            });
            L.roles = (d.by_role || []).map(function (x) {
                var ri = ROLE[x.role] || ROLE.other;
                return { k: ri.t, ic: ri.ic, flights: +x.flights || 0, hours: hm(x.hours), pct: tt ? Math.round((+x.hours || 0) / tt * 100) + '%' : '', bar: bar(+x.hours || 0, tt) };
            });
            L.chart = chartView(d.over_time || {});
            /* final fix 17: the certificate's button, for a club super admin of this club (the server's can_certify) when the
               member has a flight here */
            L.canCert = !!d.can_certify && !!d.certify && +((d.certify.every || {}).flights) > 0;
            /* final fix 17b: one's own page (a different super admin certifies one's own hours): one quiet line in its place */
            L.certOwn = !!d.certify_own;
        }

        /* hours over time: one column per month (24 or fewer) or per year; the value over a column where it fits */
        function chartView(o) {
            var rows = o.rows || [], yearly = o.unit === 'year', max = Math.max.apply(null, rows.map(function (x) { return +x.hours || 0; }).concat([0]));
            var step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].filter(function (s) { return s * 4 >= max; })[0] || 1000, top = step * 4;
            var dense = rows.length > (vm.phone ? 7 : 14);
            var maxI = -1, lastI = -1;
            rows.forEach(function (x, i) { if (+x.hours && (maxI < 0 || +x.hours > +rows[maxI].hours)) { maxI = i; } if (+x.hours) { lastI = i; } });
            var cols = rows.map(function (x, i) {
                var h = +x.hours || 0, mo = yearly ? null : +String(x.key).slice(5, 7) - 1, yr = String(x.key).slice(0, 4);
                var long = yearly ? yr : MONTH[mo] + ' ' + yr;
                return { k: x.key, long: long, n: +x.flights || 0, h: '--v:' + (top ? Math.round(h / top * 1000) / 10 : 0) + '%', zero: !h,
                    lab: yearly ? yr : MON[mo], s: yearly ? '’' + yr.slice(2) : MON[mo].charAt(0), sub: !yearly && (mo === 0 || (i === 0 && !(dense && mo > 9))) ? yr : '',   // dense: no year under a first column right before January (they would collide)
                    val: h && (!dense || i === maxI || i === lastI) ? hm(h) : '', v: hm(h), flights: plural(+x.flights || 0, 'flight'),
                    tip: long + ' · ' + hm(h) + ' · ' + plural(+x.flights || 0, 'flight'), side: i >= rows.length / 2 ? 'mbr-lb-col__tip--r' : '' };
            });
            return { yearly: yearly, cols: cols, any: max > 0, dense: dense,
                ticks: [0, 1, 2, 3, 4].map(function (i) { return { y: '--y:' + i * 25 + '%', t: (step * i) + ' h' }; }),
                rows: cols.slice().reverse(), unitWord: yearly ? 'a year' : 'a month' };
        }

        /* the currency checks as the member sees them on My Logbook (buildCurrency), said about the member */
        function curView(cur, f) {
            if (!vm.lb.d.whole_on) { return null; }   // the owner's switch off: no currency checks (they need the whole logbook)
            if (!cur) { return { failed: true }; }
            var rules = cur.rules || {}, prof = cur.profile || {}, ir = prof.ir || { state: 'none' };
            function tol(r, n) { return n + (r.night ? ' night' : '') + (n === 1 ? ' take-off and landing' : ' take-offs and landings'); }
            function third(s) {
                return String(s || '').replace(/^Your IR expired on ([0-9-]+)/, function (m, dd) { return f + '’s IR expired on ' + F.fDate(dd); })
                    .replace('only night landings you added count here', 'only night landings ' + f + ' added count here');
            }
            var items = (cur.results || []).map(function (x) {
                var r = rules[x.rule_id] || { n: 0, days: 0, night: false }, sc = x.scopes || [], m = sc[0] || null, lead = m && m.key !== 'all' && m.label ? m.label + ': ' : '';
                var pill, line;
                if (x.waived) { pill = ['good', 'Not needed', 'fa-check']; line = f + ' holds a valid IR' + (ir.expiry ? ', until ' + F.fDate(ir.expiry) : '') + '.'; }
                else if (!m || m.state === 'none') { pill = ['muted', 'Not yet', '']; line = lead + 'needs ' + tol(r, +r.n) + ' in ' + r.days + ' days.'; }
                else if (m.state === 'lapsed') { pill = ['bad', 'Lapsed', 'fa-exclamation-circle']; line = lead + (m.have || 0) + ' of ' + (m.need || r.n) + ' in the last ' + r.days + ' days. Lapsed ' + F.fDay(m.until) + '.'; }
                else if (m.state === 'soon') { pill = ['warn', 'Ends in ' + plural(+m.left || 0, 'day'), 'fa-exclamation-circle']; line = lead + 'until ' + F.fDay(m.until) + '. ' + (m.more || 1) + ' more to stay current.'; }
                else { pill = ['good', 'Current', 'fa-check']; line = lead + 'until ' + F.fDay(m.until) + '.'; }
                var others = sc.slice(1).map(function (s) { return s.label + ': ' + (s.state === 'lapsed' ? 'lapsed ' + F.fDay(s.until) : s.state === 'none' ? 'not yet' : 'until ' + F.fDay(s.until)); });
                return { k: x.tile || x.name, ref: x.ref || '', rule: x.line || '', pill: pill, line: line, others: others.join(' · '), notes: (x.notes || []).map(third) };
            });
            return { items: items, licensed: !!prof.licensed, defaults: !!cur.defaults_used,
                whole: 'Worked out from ' + f + '’s whole logbook, flights elsewhere included.',
                empty: !items.length ? (prof.licensed ? f + ' has switched every currency check off in My Logbook.' : 'No licence on file yet, so no currency checks apply. ' + f + '’s own checks start with a licence.') : '' };
        }

        /* final fix 17c (the owner: "should always be UTC"): a ToAviate club sheet's brakes times come in UTC (r.utc: utc | club |
           kept, Models\SheetClock on the server) and say so; kept = the club's earlier records do not say which clock the flight was
           kept in (a TPC workbook row in UK summer time): the times as recorded, said so, never called UTC; the member's own entries (r.utc null) are as entered and never called UTC */
        function brakesFact(r) {
            var t = r.off && r.on ? r.off + ' → ' + r.on : (r.off || r.on || 'Not recorded');
            if (r.utc === 'kept') { return ['Brakes off / on (as recorded)', t + ' (the club’s earlier records do not say whether this is UTC or UK time)']; }
            if (r.utc) { return ['Brakes off / on (UTC)', t]; }
            return [r.kind === 'club' ? 'Brakes off / on' : 'Brakes off / on (as entered)', t];
        }

        /* one line of the logbook, as the list draws it */
        function rowView(r) {
            var with_ = r.with || '', solo = r.role === 'pic' && !!with_ && !+r.instructor;
            var role = r.role === 'dual' ? 'Dual' + (with_ ? ' with ' + with_ : '') : r.role === 'picus' ? 'PICUS' + (with_ ? ' with ' + with_ : '')
                : r.role === 'pic' ? (solo ? 'PIC · solo' : 'PIC') : (ROLE[r.role] || ROLE.other).short;
            if (r.role === 'instructing') { role = 'Instructing'; }
            var local = r.dep && r.arr && r.dep.code && r.dep.code === r.arr.code;
            var src = r.src === 'here' ? ['good', 'This club', 'fa-check-circle', (r.source || L.clubTitle) + ': a verified flight at this club']
                : r.src === 'club' ? ['info', r.source || 'Another club', 'fa-check-circle', (r.source || 'Another ToAviate club') + ': a verified club flight']
                : r.src === 'sd' ? ['muted', 'SkyDemon import', 'fa-location-arrow', 'A SkyDemon log ' + first() + ' added: not verified by a club']
                : ['muted', 'Own entry', 'fa-pen', (r.source && r.source !== 'Manual entry' ? 'Flown with ' + r.source + ', added by ' + first() : 'Added by ' + first()) + ': not verified by a club'];
            var ac = makeModel(r.make, r.model) || r.type || '';
            var split = [['pic', 'PIC'], ['dual', 'Dual'], ['picus', 'PICUS'], ['copilot', 'Co-pilot'], ['instructor', 'Instructor']]
                .filter(function (x) { return +r[x[0]] > 0; }).map(function (x) { return x[1] + ' ' + hm(r[x[0]]); }).join(' · ');
            return {
                k: r.k, raw: r, date: r.date, dd: F.pd(r.date).getDate(), my: MON[F.pd(r.date).getMonth()] + ' ' + String(r.date).slice(0, 4),
                reg: r.reg || '—', type: r.type || '', ac: ac, c: r.colour || null,
                route: local ? code(r.dep) + ' local' : code(r.dep) + ' → ' + code(r.arr),
                routeLong: local ? (r.dep.name || r.dep.code) + ', a local flight' : (r.dep && (r.dep.name || r.dep.code) || '?') + ' → ' + (r.arr && (r.arr.name || r.arr.code) || '?'),
                role: role, roleIc: (ROLE[r.role] || ROLE.other).ic, solo: solo ? 'Authorised by ' + with_ : '',
                ldg: (+r.ldg_day || 0) + (+r.ldg_night || 0), time: hm(r.total), src: src,
                pls: r.pls || null, track: !!r.track,
                det: [
                    brakesFact(r),
                    ['Flight time', hm(r.total) + (split ? ' · ' + split : '')],
                    ['Aircraft', [r.reg, ac, r.cls].filter(Boolean).join(', ') || '—'],
                    ['Route', local ? (r.dep.name || r.dep.code) + ' (' + r.dep.code + '), local' : [r.dep && r.dep.name ? r.dep.name + (r.dep.code && r.dep.code !== r.dep.name ? ' (' + r.dep.code + ')' : '') : code(r.dep), r.arr && r.arr.name ? r.arr.name + (r.arr.code && r.arr.code !== r.arr.name ? ' (' + r.arr.code + ')' : '') : code(r.arr)].join(' → ')],
                    ['Night', +r.night ? hm(r.night) + (r.night_est ? ' (estimated from sunset)' : '') : 'None'],
                    ['Landings', (+r.ldg_day || 0) + ' by day · ' + (+r.ldg_night || 0) + ' at night'],
                    +r.ifr ? ['Instrument (IFR / IMC)', hm(r.ifr)] : null,
                    +r.xc ? ['Cross-country', hm(r.xc)] : null,
                    r.sim ? ['Simulator', 'A simulator session, not a flight'] : null,
                    ['Source', src[3]]
                ].filter(Boolean),
                remarks: r.remarks || '',
                signed: (r.signed || []).map(function (s) { return 'Signed by ' + (s.by || 'an instructor') + (s.on ? ' on ' + day(s.on) : '') + (s.text ? ': “' + s.text + '”' : ''); }),
                aria: F.fDayLong(r.date) + ', ' + (r.reg || '') + ', ' + (local ? code(r.dep) + ' local' : code(r.dep) + ' to ' + code(r.arr)) + ', ' + F.hm(+r.total || 0)
            };
        }
    }

    return { read: read, mount: mount, ROLE: ROLE };
}
