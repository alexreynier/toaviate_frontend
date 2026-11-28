/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Instruction prices (Admin › Training › Courses › Prices) · package `prices`, built 23 Nov 2026.
   Design (the specification, approved by the owner on 23 Nov 2026 as drawn): mockups/manage-club/instruction-prices.html
   + prices-world.js (IPR: the words and the rules) + prices-notes.js + css/club-prices.css.
   Contract: mockups/v2-build/manage-club/prices23-be.md — every read and write is under
   /api/v1/manage_club/v2/prices/{club}/… ; report: mockups/v2-build/manage-club/prices23-fe.md.

   Every price a member pays for an instructor, and every course's own fees, on ONE page: first the club's own prices,
   offered on every course, then each course in the club's order with what it has of its own. A price is changed in place,
   one row at a time, with how far the change reaches written above the form; the question before it is saved carries the
   SERVER's counts (flights already booked in keep their price; bookings ahead and flights out now are charged the new one).

   One file (registered in index.html; the Gruntfile globs every js/v2 screen folder):
     states + maps    dashboard.v2.mc_prices      /manage_club/courses/prices?at&id   ← manage_club.instructor_charges and
                                                  .edit (:id = the instruction type whose form opens); ?at = a block to land on
                      dashboard.v2.mc_prices_add  /manage_club/courses/prices/add     ← manage_club.instructor_charges.add
                                                  (the page with "Add a price" open)
     McPrcData        the package's API
     McPrcKit         the mockup's words (IPR.BY, reach, slip, the VAT line) on the API's shapes
     McPrcBoard       THE behaviour, made once per place that draws price rows: the Prices page, and a course's own
                      "Teaching and prices" card (<ipr-course-prices>, used by views/v2/mc_courses/_c_prices.html) — so the
                      two draw the same rows, open the same form with the same sentence above it and ask the same question
     <ipr-row>        one row (an instruction type, a joining fee, a course's exam price), or its form in its place
     ipr-count        a figure that counts from its old value to its new one after a save
   Views views/v2/mc_prices/, styles css/v2/mc-prices.css (prefix ipr-), on the shared club pieces (js/v2/mc_core).

   Who (prices23-be.md "Who"): the read carries can = { edit, accounting, staff }. edit = the Admin area (admins, club super
   admins, ToAviate staff); Accounting staff, Ops staff and instructors read (the state: mcArea 'admin' + mcOpen); accounting
   codes are sent to the Admin and Accounting areas only, and are changed by Accounting staff in Accounting › Codes.
   No native <select>, alert, confirm or prompt: pickers are <mc-pick>, every question is a ta-dlg dialog.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_prices', {
            url: '/manage_club/courses/prices?at&id',
            templateUrl: 'views/v2/mc_prices/prices.html',
            controller: 'McPrcController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'admin', mcOpen: ['accounting', 'ops', 'instructor'] }
        })
        .state('dashboard.v2.mc_prices_add', {
            url: '/manage_club/courses/prices/add',
            templateUrl: 'views/v2/mc_prices/prices.html',
            controller: 'McPrcController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', mcOpen: ['accounting', 'ops', 'instructor'], prcAdd: true }
        });
    DesignRoutesProvider.map('dashboard.manage_club.instructor_charges', 'dashboard.v2.mc_prices');
    DesignRoutesProvider.map('dashboard.manage_club.instructor_charges.edit', 'dashboard.v2.mc_prices');
    DesignRoutesProvider.map('dashboard.manage_club.instructor_charges.add', 'dashboard.v2.mc_prices_add');
}]);

/* ═════════════ McPrcData — the package's API (prices23-be.md) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McPrcData', McPrcData);
McPrcData.$inject = ['$http'];
function McPrcData($http) {
    function base(club) { return '/api/v1/manage_club/v2/prices/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        if (angular.isObject(d) && (d.message || d.error)) { return { success: false, error: d.error || 'REQUEST_FAILED', message: d.message || String(d.error), status: res.status }; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function id(n) { return +n || 0; }
    function get(club, path) { return $http.get(base(club) + path).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    return {
        page: function (club, courseId) { return get(club, '/page' + (id(courseId) ? '?course_id=' + id(courseId) : '')); },
        impact: function (club, kind, n) { return get(club, '/' + (kind === 'fee' ? 'fees' : kind === 'exam' ? 'exams' : 'types') + '/' + id(n) + '/impact'); },
        typeAdd: function (club, body) { return post(club, '/types', body); },
        typePut: function (club, n, body) { return put(club, '/types/' + id(n), body); },
        typeStop: function (club, n) { return post(club, '/types/' + id(n) + '/stop'); },
        typeOffer: function (club, n) { return post(club, '/types/' + id(n) + '/offer'); },
        typeFree: function (club, n, on) { return post(club, '/types/' + id(n) + '/free', { on: on ? 1 : 0 }); },
        feeAdd: function (club, body) { return post(club, '/fees', body); },
        feePut: function (club, n, body) { return put(club, '/fees/' + id(n), body); },
        feeStop: function (club, n) { return post(club, '/fees/' + id(n) + '/stop'); },
        examPut: function (club, courseId, body) { return put(club, '/exams/' + id(courseId), body); },
        starter: function (club, rows) { return post(club, '/starter', { rows: rows }); },
        bulk: function (club, body) { return post(club, '/bulk', body); },
        changeBack: function (club, n) { return post(club, '/changes/' + id(n) + '/back'); },
        batch: function (club, batch) { return get(club, '/batches/' + encodeURIComponent(String(batch || ''))); },
        batchBack: function (club, batch) { return post(club, '/batches/' + encodeURIComponent(String(batch || '')) + '/back'); }
    };
}

/* ═════════════ McPrcKit — the mockup's words (prices-world.js IPR), on the API's shapes ═════════════ */
app.factory('McPrcKit', McPrcKit);
McPrcKit.$inject = ['McFmt', 'McPickCore', 'ToastService'];
function McPrcKit(McFmt, McPickCore, ToastService) {
    /* How an instruction price is charged (club_instructor_charges.charge_type, the four book-in knows). The example flight
       of the form: brakes off 10:02, brakes on 11:08 (1:06), in 5-minute steps 10:00 to 11:10 (1:10), 0.9 on a tacho. */
    var BY = {
        brakes: { how: 'Brakes off to brakes on, to the minute', t: 'An hour, brakes off to brakes on', s: 'Counted to the minute', unit: 'an hour', ex: 66 / 60, exw: '1:06' },
        brakes_rounded: { how: 'Brakes off to brakes on, in 5-minute steps', t: 'An hour, in 5-minute steps', s: 'Brakes off and on each go to the nearest 5 minutes', unit: 'an hour', ex: 70 / 60, exw: '1:10' },
        plane: { how: 'The same hours the aircraft is charged for', t: 'An hour of the aircraft’s time', s: 'Its tacho, Hobbs or brakes time, less any package hours', unit: 'an hour', ex: 0.9, exw: '0.9 on the tacho' },
        session: { how: 'One charge for the flight', t: 'A session', s: 'One charge, however long the flight is', unit: 'a session', ex: 1, exw: 'one session' }
    };
    var BY_ORDER = ['brakes', 'brakes_rounded', 'plane', 'session'];
    /* "Who can do what here" (instruction-prices.html WHO) */
    var WHO = [
        ['manager', '<b>Change every price on this page</b>: add one, change one, stop offering one, and put prices up together.'],
        ['superadmin', 'The same as admins.'],
        ['staff', 'The same, at any club, when helping.'],
        ['accounts', '<b>Read every price</b> with its accounting code. Codes are changed in Accounting › Codes.', 'part'],
        ['ops', '<b>Read the prices</b>, to answer a member who asks what a lesson costs.', 'part'],
        ['instructor', '<b>Read the prices.</b> At book-in they choose the instruction type for the flight.', 'part'],
        ['member', 'Nothing here. They see what they were charged on their invoice.', 'no']
    ];
    var k = { BY: BY, BY_ORDER: BY_ORDER, WHO: WHO, money: McFmt.money, plural: plural, num: num, esc: esc, allOf: allOf, cap1: cap1, lower1: lower1,
        unitOf: unitOf, sentence: sentence, vatOf: vatOf, slip: slip, parse: parse, typeName: typeName, err: err, failed: failed, phone: phone, reduced: reduced };
    return k;

    function plural(n, w, ws) { return num(n) + ' ' + (+n === 1 ? w : (ws || w + 's')); }
    function num(n) { return Number(n || 0).toLocaleString('en-GB'); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function allOf(n) { return n === 1 ? 'the club’s one course' : n === 2 ? 'both courses' : 'all ' + plural(n, 'course'); }
    function cap1(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
    /* "Flight instruction" → "flight instruction" inside a sentence; a name that starts with capitals ("PPL", "IR(R)") stays as it is (it read "pPL") */
    function lower1(s) { s = String(s || ''); return /^[A-Z][^A-Z]/.test(s) || s.length === 1 ? s.charAt(0).toLowerCase() + s.slice(1) : s; }
    function unitOf(kind, by) { return kind === 'fee' ? 'once' : kind === 'exam' ? 'each' : (BY[by] ? BY[by].unit : ''); }
    function sentence(p, by) {
        return McFmt.money(+p || 0) + ' ' + unitOf('type', by) + (by === 'session' ? ', one charge for the flight' : by === 'plane' ? ' of the aircraft’s time'
            : by === 'brakes_rounded' ? ', brakes off to brakes on in 5-minute steps' : ', brakes off to brakes on');
    }
    function vatOf(p, rate) { return Math.round((p - p / (1 + rate / 100)) * 100) / 100; }
    /* a price that looks like a slip of the decimal point: a tenth (or ten times) of the price it had */
    function slip(was, now) {
        if (!(was > 0) || !(now > 0)) { return null; }
        var r = now / was;
        if (r > 0.2 && r < 5) { return null; }
        var guess = [now * 10, now * 100, now / 10, now / 100].filter(function (g) { return g / was > 0.8 && g / was < 1.25; })[0];
        return { ratio: r, guess: guess ? Math.round(guess * 100) / 100 : null };
    }
    /* a typed price → { p } or { err }: digits with at most two decimals, up to 100,000 (zeroOk: 0.00 allowed) */
    function parse(v, kind) {
        var raw = String(v == null ? '' : v).trim().replace(/^£/, '').replace(/,/g, ''), p = parseFloat(raw);
        if (raw === '' || isNaN(p) || !/^\d+(\.\d+)?$/.test(raw)) { return { err: 'Enter the price, for example 42.50' }; }
        if (p > 100000) { return { err: 'Up to £100,000.00' }; }
        if (Math.round(p * 100) / 100 !== p) { return { err: 'Two decimal places at most, for example 42.50' }; }
        if (kind !== 'type' && p <= 0) { return { err: kind === 'fee' ? 'A fee is more than £0.00. To charge nothing, stop charging it.' : 'More than £0.00' }; }
        return { p: p };
    }
    /* the lesson strip names the aircraft type: a few type codes real fleets hold that the shared list does not know (it read "in a P28A") */
    function typeName(code) {
        var more = { P28A: 'Piper PA-28', P28B: 'Piper PA-28', 'PA-28': 'Piper PA-28', P28R: 'Piper PA-28R', C82R: 'Cessna 182RG' };   // inside: this sits after the factory's return
        var n = more[code] || (McPickCore.typeName ? McPickCore.typeName([], code) : '');
        return n || String(code || '');
    }
    function err(d, fallback) { return (d && (d.message || (typeof d.error === 'string' && d.error.length > 20 ? d.error : ''))) || fallback || 'That did not work. Try again.'; }
    /* a write that failed: say it in a toast and keep the write guard's generic one quiet */
    function failed(d, title) { ToastService.handledInline(); ToastService.error(title || 'Not saved', err(d)); }
    function phone() { return !!(window.matchMedia && window.matchMedia('(max-width: 768px)').matches); }
    function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
}

/* ═════════════ McPrcBoard — the rows, the form and the questions, shared by the page and a course's own card ═════════════
   var B = McPrcBoard.create($scope, { club: 3, courseId: 17 (the card of ONE course; none = the whole page), onChanged: fn });
   B.load() reads the page; the templates (views/v2/mc_prices/_*.html) read B. */
app.factory('McPrcBoard', McPrcBoard);
McPrcBoard.$inject = ['$timeout', '$q', '$state', '$document', 'McPrcData', 'McPrcKit', 'McFmt', 'ToastService'];
function McPrcBoard($timeout, $q, $state, $document, McPrcData, McPrcKit, McFmt, ToastService) {
    var K = McPrcKit, money = K.money, plural = K.plural, esc = K.esc, BY = K.BY;
    return { create: create };

    function create($scope, opts) {
        var B = { K: K, club: +opts.club || 0, card: +opts.courseId || 0, loading: true, err: null, d: null, can: {}, cl: {}, every: [], goneAll: [], courses: [], needs: undefined,
            ed: null, dlg: null, anim: {}, count: {}, gone: {}, bulkDone: null, also: 'line' };
        var doc = $document[0], alive = true, seq = 0, animT = null;
        $scope.$on('$destroy', function () { alive = false; });

        // ───────────────────────── reading ─────────────────────────
        B.load = function (quiet) {
            if (!quiet) { B.loading = true; }
            B.err = null;
            var mine = ++seq;
            return McPrcData.page(B.club, B.card).then(function (d) {
                if (!alive || mine !== seq) { return d; }
                B.loading = false;
                if (!d || d.success === false) { if (!quiet || !B.d) { B.err = d || {}; } return d; }
                B.d = d; B.can = d.can || {}; B.cl = d.club || {};
                decorate();
                return d;
            });
        };
        B.edit0 = function () { return !!B.can.edit; };
        B.codes = function () { return !!(B.cl.uses_codes && B.can.accounting); };
        B.vat = function () { return !!B.cl.vat_registered; };

        function typeRow(t) {
            var by = BY[t.charge_type] || null, live = !t.retired;
            var r = { key: 't:' + t.id, dom: 't-' + t.id, kind: 'type', id: +t.id, course: +t.course_id || 0, t: t.title, by: by ? t.charge_type : '', price: +t.price || 0,
                how: by ? by.how : 'No way of charging yet', unit: by ? by.unit : '', free: !!t.free_ok, gone: !!t.retired, goneOn: t.retired_on ? McFmt.date(t.retired_on) : '',
                code: t.accounting_code || '', used: +t.used || 0, ahead: +t.ahead || 0, out: +t.out || 0, changed: live ? t.changed : null, low: live ? t.low : null, dup: live ? t.dup : null };
            r.priceWords = money(r.price);
            r.zero = live && !!by && !(r.price > 0) && !r.free;
            r.noBy = live && !by;
            r.noCode = live && B.codes() && !r.code && !B.cl.default_code;
            var meta = [];
            if (B.codes()) { meta.push(r.code ? 'Code ' + r.code : B.cl.default_code ? 'Code ' + B.cl.default_code + ', the club’s' : 'No code'); }
            r.codeMeta = meta.length ? meta[0] : '';
            var m = [];
            if (r.gone) { m.push('Not offered since ' + r.goneOn); } else if (r.used) { m.push('Used on ' + plural(r.used, 'flight')); } else { m.push('Not used yet'); }
            if (r.ahead && !r.gone) { m.push(plural(r.ahead, 'booking') + ' ahead'); }
            r.meta = m.join(' · ');
            r.metaOwn = (r.codeMeta ? [r.codeMeta] : []).concat(m).join(' · ');
            r.warn = r.zero || r.noBy || !!r.low || !!r.dup || r.noCode;
            r.label = r.t + ', ' + r.priceWords + ' ' + r.unit;
            return changedWords(r);
        }
        function feeRow(f) {
            var r = { key: 'f:' + f.id, dom: 'f-' + f.id, kind: 'fee', id: +f.id, course: +f.course_id || 0, t: f.title, price: +f.amount || 0, how: 'Once, when a student joins the course', unit: 'once',
                code: f.accounting_code || '', charged: +f.charged || 0, pending: +f.pending || 0, changed: f.changed };
            r.priceWords = money(r.price);
            var m = [];
            if (B.codes()) { m.push(r.code ? 'Code ' + r.code : B.cl.fee_code ? 'Code ' + B.cl.fee_code + ', the club’s' : 'No code'); }
            m.push(r.charged ? plural(r.charged, 'student') + ' charged' : 'Nobody charged yet');
            if (r.pending) { m.push(K.num(r.pending) + ' to charge after a first flight'); }
            r.meta = r.metaOwn = m.join(' · ');
            r.label = r.t + ', ' + r.priceWords + ' once';
            return changedWords(r);
        }
        function examRow(c) {
            var ex = c.exams, has = ex.price != null;
            var r = { key: 'x:' + c.id, dom: 'x-' + c.id, kind: 'exam', id: +c.id, course: +c.id, t: 'Written exams', price: has ? +ex.price : null, unit: has ? 'each' : 'yet', n: +ex.n || 0, own: ex.own || [], sold: +ex.sold || 0,
                changed: ex.changed, noPrice: !has };
            r.how = plural(r.n, 'exam') + ', each sold at the desk' + (r.own.length ? ' · ' + r.own.map(function (z) { return z.title + ' ' + money(z.price); }).join(' · ') : '');
            r.priceWords = has ? money(r.price) : 'No price';
            r.meta = r.metaOwn = r.sold ? K.num(r.sold) + ' sold' : '';
            r.warn = r.noPrice;
            r.label = 'Written exams, ' + r.priceWords + ' ' + r.unit;
            return changedWords(r);
        }
        /* "Changed today at 09:12 by Ellie Novak, from £42.50 to £4.25 an hour. 1 flight booked in since keeps £4.25." */
        function changedWords(r) {
            var c = r.changed;
            if (!c) { r.chg = null; return r; }
            r.chg = { id: c.id, batch: c.batch, from: +c.from, to: +c.to, since: c.since,
                words: 'Changed ' + (c.at_words || '') + ' by ' + (c.by || 'someone') + ', from ' + money(c.from) + ' to ' + money(c.to) + (r.kind === 'type' && r.unit ? ' ' + r.unit : '') + '.'
                    + (c.since ? ' ' + plural(c.since, 'flight') + ' booked in since keep' + (+c.since === 1 ? 's' : '') + ' ' + money(c.to) + '.' : '') };
            return r;
        }
        function studentsWords(c) { return c.students == null ? '' : c.students ? plural(c.students, 'student') + ' on it' : 'Nobody on it now'; }
        function lessonOf(c) {
            var L = c.lesson || {}, name = K.typeName(L.type);
            if (!L.instruction) { return null; }
            if (!L.aircraft) { return { none: true, name: name }; }
            var ip = +L.instruction.price || 0, tot = +L.total || 0, w = tot > 0 ? Math.max(1, Math.round(ip / tot * 100)) : 0;
            return { name: name, ac: money(L.aircraft.fee), ins: ip, insKey: 't:' + L.instruction.id, insWords: K.lower1(L.instruction.title), total: money(tot), w: w, wAc: 100 - w,
                aria: 'Aircraft ' + money(L.aircraft.fee) + ', instruction ' + money(ip) };
        }
        function decorate() {
            var d = B.d, rows = (d.types || []).map(typeRow);
            B.rows = {};
            rows.forEach(function (r) { B.rows[r.key] = r; });
            B.every = rows.filter(function (r) { return !r.gone && !r.course; });
            B.goneAll = rows.filter(function (r) { return r.gone && !r.course; });
            B.courses = (d.courses || []).map(function (c) {
                var x = { id: +c.id, short: c.short, title: c.title, off: !c.offered, offSince: c.off_since ? McFmt.date(c.off_since) : '', students: studentsWords(c), n: +c.students || 0,
                    own: rows.filter(function (r) { return !r.gone && r.course === +c.id; }), gone: rows.filter(function (r) { return r.gone && r.course === +c.id; }),
                    fees: (c.fees || []).map(feeRow), exam: c.exams ? examRow(c) : null, lesson: lessonOf(c) };
                x.fees.forEach(function (r) { B.rows[r.key] = r; });
                if (x.exam) { B.rows[x.exam.key] = x.exam; }
                x.sub = [c.title !== c.short ? c.title : '', x.students].filter(Boolean).join(' · ');
                x.offered = x.own.length + B.every.length;
                x.alsoLead = x.own.length ? 'Also offered here, from Every course' : 'Uses the club’s prices above';
                var bad = x.own.some(function (r) { return r.warn; });
                x.flag = !x.offered ? 'bad' : bad ? 'warn' : '';
                x.idx = [x.own.length ? x.own.length + ' of its own' : x.offered ? 'The club’s prices' : 'Nothing to charge', x.fees.length ? plural(x.fees.length, 'fee') : '', x.exam ? 'exams' : ''].filter(Boolean).join(' · ');
                return x;
            });
            B.on = B.courses.filter(function (c) { return !c.off; });
            B.off = B.courses.filter(function (c) { return c.off; });
            B.byId = {};
            B.courses.forEach(function (c) { B.byId[c.id] = c; });
            B.nCourses = +B.cl.n_courses || B.courses.length;
            B.everySub = 'The club’s own prices, offered on ' + (B.nCourses ? K.allOf(B.nCourses) : 'every course') + ' and on lessons booked without a course';
            B.everyFlag = B.every.some(function (r) { return r.warn; }) ? 'warn' : '';
            B.anyPrice = rows.some(function (r) { return !r.gone; }) || B.courses.some(function (c) { return c.fees.length; });
            B.needs = (d.needs || []).map(function (n) { return { tone: n.tone, icon: n.icon, t: n.t, s: n.s, go: n.go, act: n.act, key: n.key, course_id: n.course_id }; });
            B.showNeeds = B.edit0() || B.needs.length > 0;
            B.jumpList = [{ v: 'all', t: 'Every course', s: 'The club’s own prices', ic: 'fa-layer-group' }].concat(B.courses.map(function (c) { return { v: String(c.id), t: c.short, s: c.title !== c.short ? c.title : c.students, ic: 'fa-graduation-cap' }; }));
            B.how5 = [['fa-hand-pointer', '<b>At book-in</b> the instructor chooses the instruction type for the flight. The price is read at that moment.'],
                ['fa-receipt', B.vat() ? '<b>Prices include VAT</b> at ' + (+B.cl.vat_rate) + '%, the club’s rate. Nothing is added on the invoice.' : '<b>No VAT</b> is added: the club is not VAT registered.'],
                ['fa-equals', '<b>The same price for everyone.</b> No membership, member or instructor has an instruction price of their own.'],
                ['fa-cube', '<b>A package</b> with instruction hours pays for the instructor on the hours it covers.'],
                ['fa-ticket-alt', '<b>A voucher flight</b> is paid by the voucher, instruction included. <b>A free flight</b> charges nothing.']];
            // a "Put prices up" that still stands (the server says it for seven days), with the way back
            if (d.last_bulk && (!B.bulkDone || B.bulkDone.batch !== d.last_bulk.batch)) { B.bulkDone = { batch: d.last_bulk.batch, n: d.last_bulk.n, words: K.lower1(d.last_bulk.at_words || '') + ' by ' + d.last_bulk.by, fresh: false }; }
            if (!d.last_bulk) { B.bulkDone = null; }
            else if (B.bulkDone) { B.bulkDone.n = d.last_bulk.n; }
            // the card of one course: its own rows first, then the club's
            if (B.card) { B.c = B.byId[B.card] || B.courses[0] || null; }
        }

        // ───────────────────────── a row ─────────────────────────
        B.canEdit = function (r) { return B.edit0() && !r.gone; };
        B.editing = function (r, blk) { return !!(B.ed && !B.ed.isNew && !B.ed.sheet && B.ed.key === r.key && B.ed.blk === blk); };
        B.adding = function (blk, kind) { return !!(B.ed && B.ed.isNew && !B.ed.sheet && B.ed.blk === blk && B.ed.kind === kind); };
        B.addingAny = function (blk, kind) { return !!(B.ed && B.ed.isNew && B.ed.blk === blk && B.ed.kind === kind); };
        B.rowCls = function (r, blk, also) {
            var A = B.anim;
            return { 'ipr-row--also': !!also, 'ipr-row--gone': r.gone, 'ipr-row--warn': !also && (r.warn && !r.gone), 'ipr-row--in': A.added === r.key && A.blk === blk,
                'ipr-row--saved': A.saved === r.key && A.blk === blk, 'ipr-row--editing': !!(B.ed && B.ed.key === r.key) };
        };
        B.saved = function (r, blk) { return B.anim.saved === r.key && B.anim.blk === blk; };
        B.lowWords = function (r) { return r.low ? 'Looks low: the club’s other hourly instruction is ' + money(r.low.lo) + ' to ' + money(r.low.hi) + '.' : ''; };
        function flash(a, ms) {
            B.anim = a;
            $timeout.cancel(animT);
            animT = $timeout(function () { if (B.anim === a) { B.anim = {}; } B.count = {}; }, ms || 1900);
        }
        function blkOf(r) { return B.card ? 'card' : (r.course ? String(r.course) : 'all'); }
        function focusId(idv, select) {
            $timeout(function () { var el = doc.getElementById(idv); if (el) { try { el.focus({ preventScroll: true }); if (select && el.select) { el.select(); } } catch (e) { /* not focusable */ } } }, 60);
        }
        function scrollTo(idv, block) {
            $timeout(function () { var el = doc.getElementById(idv); if (el && el.scrollIntoView) { el.scrollIntoView({ block: block || 'center', behavior: K.reduced() ? 'auto' : 'smooth' }); } }, 40);
        }
        function focusRow(key, blk) {
            $timeout(function () { var el = doc.getElementById('ipr-r-' + String(key).replace(':', '-') + '-' + blk), b = el && el.querySelector('.ipr-row__main'); if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) { /* a div */ } } }, 80);
        }
        B.jump = function (v) {
            if (v == null || v === '') { return; }
            $timeout(function () {
                var el = doc.getElementById('ipr-b-' + v);
                if (!el) { return; }
                el.scrollIntoView({ block: 'start', behavior: K.reduced() ? 'auto' : 'smooth' });
                el.classList.remove('ipr-blk--hi'); void el.offsetWidth; el.classList.add('ipr-blk--hi');
            }, 30);
        };
        B.jumpPick = function (v) { B.jumpV = ''; B.jump(v); };
        B.goneShow = function (blk) { B.gone[blk] = !B.gone[blk]; };
        B.chip = function (r) { if (B.edit0()) { B.edit(r, 'all'); scrollTo('ipr-b-all', 'start'); } else { B.jump('all'); } };

        // ───────────────────────── how far a change reaches ─────────────────────────
        function shortOf(cid) { var c = B.byId[+cid]; return c ? c.short : 'this course'; }
        function reach(kind, cid) {
            var c = B.byId[+cid];
            if (kind === 'fee') { return { all: false, ic: 'fa-graduation-cap', html: 'This fee is <b>only on ' + esc(shortOf(cid)) + '</b>. Each student pays it once, when they join the course.' }; }
            if (kind === 'exam') { var n = c && c.exam ? c.exam.n : 0; return { all: false, ic: 'fa-graduation-cap', html: 'This price is <b>only on ' + esc(shortOf(cid)) + '</b>: each of its ' + K.num(n) + ' written exam' + (n === 1 ? '' : 's') + ', sold at the desk.' }; }
            if (!+cid) { return { all: true, ic: 'fa-layer-group', html: 'This price is used on <b>EVERY course</b>' + (B.nCourses ? ' (' + plural(B.nCourses, 'course') + ')' : '') + ' and on lessons booked without a course.' }; }
            return { all: false, ic: 'fa-graduation-cap', html: 'This price is <b>only on ' + esc(shortOf(cid)) + '</b>' + (c && c.n ? ' (' + plural(c.n, 'student') + ')' : '') + '. No other course offers it.' };
        }
        function whereWords(cid) { return +cid ? 'Only on ' + shortOf(cid) : 'Every course'; }
        function reEd() {
            var ed = B.ed; if (!ed) { return; }
            var x = ed.d, r = reach(ed.kind, x.course);
            ed.moving = ed.kind === 'type' && !ed.isNew && +x.course !== +ed.orig.course;
            ed.reach = r;
            ed.was = ed.moving ? 'Moving it. Until now: ' + reach('type', ed.orig.course).html.replace(/<\/?b>/g, '') : ed.isNew ? 'A new ' + (ed.kind === 'fee' ? 'fee' : 'price') : '';
            ed.chg = ed.reachOpen ? 'Keep it as it is' : +x.course ? 'Offer it on every course' : 'Only on one course';
            ed.unit = K.unitOf(ed.kind, x.by);
            var p = parseFloat(String(x.p).replace(/^£/, ''));
            ed.vatHint = isNaN(p) || p <= 0 ? '' : B.vat() ? 'Includes ' + money(K.vatOf(p, +B.cl.vat_rate)) + ' VAT at ' + (+B.cl.vat_rate) + '%. The club keeps ' + money(p - K.vatOf(p, +B.cl.vat_rate)) + '.' : 'No VAT is added: the club is not VAT registered.';
            ed.ex = {};
            K.BY_ORDER.forEach(function (k2) { ed.ex[k2] = money(Math.round((isNaN(p) ? 0 : p) * BY[k2].ex * 100) / 100); });
        }
        B.reEd = reEd;
        B.reachList = function () {
            if (!B._reach) {
                B._reach = [{ v: '0', t: 'Every course', s: K.cap1(K.allOf(B.nCourses)) + ', and lessons booked without one', ic: 'fa-layer-group' }]
                    .concat(B.allCourses().map(function (c) { return { v: String(c.id), t: c.short, s: c.title !== c.short ? c.title : c.students, ic: 'fa-graduation-cap' }; }));
            }
            return B._reach;
        };
        /* every course of the club (the card of one course only read its own; the page read gives them all) */
        B.allCourses = function () { return B.picks || B.courses; };

        // ───────────────────────── the form ─────────────────────────
        function openEd(ed, focus) {
            ed.sheet = K.phone();
            ed.err = {};
            ed.reachV = String(+ed.d.course || 0);
            B.ed = ed; B.dlg = null; B._reach = null;
            reEd();
            if (!ed.sheet) { scrollTo('ipr-ed'); }
            focusId(focus, true);
        }
        B.edit = function (r, blk) {
            if (!B.canEdit(r)) { return; }
            if (B.ed && B.ed.key === r.key && B.ed.blk === blk) { return; }
            var d = r.kind === 'exam' ? { p: r.price == null ? '' : r.price.toFixed(2), course: r.course }
                : { t: r.t, p: r.price.toFixed(2), by: r.by || '', code: r.code || '', course: r.course };
            openEd({ key: r.key, blk: blk, kind: r.kind, isNew: false, orig: { id: r.id, t: r.t, p: r.price, by: r.by || '', code: r.code || '', course: r.course }, row: r, d: d }, K.phone() ? '' : 'ipr-ed-p');
        };
        B.addTo = function (blk, kind, course) {
            openEd({ key: 'new', blk: blk, kind: kind, isNew: true, orig: { course: +course || 0 }, d: { t: '', p: '', by: kind === 'type' ? 'brakes' : '', code: '', course: +course || 0 } }, K.phone() ? '' : 'ipr-ed-t');
        };
        B.edBy = function (k2) { B.ed.d.by = k2; delete B.ed.err.by; reEd(); };
        B.edTyped = function (f) { if (B.ed) { delete B.ed.err[f]; B.ed.note = ''; reEd(); } };
        B.edReachOpen = function () {
            var ed = B.ed;
            if (ed.reachOpen) { ed.d.course = +ed.orig.course || 0; ed.reachV = String(ed.d.course); }
            ed.reachOpen = !ed.reachOpen;
            reEd();
            if (ed.reachOpen) { B.needCourses(); }
        };
        B.edReach = function (v) { var ed = B.ed; if (v === '' || v == null) { return; } ed.d.course = +v; ed.reachOpen = false; reEd(); };
        B.edCancel = function () { var ed = B.ed; if (!ed || (B.dlg && B.dlg.run)) { return; } B.ed = null; if (!ed.isNew) { focusRow(ed.key, ed.blk); } };
        /* the card of one course knows only its own course: the pickers that offer every course read them once */
        B.needCourses = function () {
            if (!B.card || B.picks) { return $q.when(); }
            return McPrcData.page(B.club, 0).then(function (d) {
                if (d && d.success !== false) { B.picks = (d.courses || []).map(function (c) { var s = c.students == null ? '' : c.students ? plural(c.students, 'student') + ' on it' : 'Nobody on it now'; B.byId[+c.id] = B.byId[+c.id] || { id: +c.id, short: c.short, title: c.title, n: +c.students || 0 }; return { id: +c.id, short: c.short, title: c.title, students: s, off: !c.offered }; }); B._reach = null; }
            });
        };

        function validate() {
            var ed = B.ed, x = ed.d, e = {};
            if (ed.kind !== 'exam' && !String(x.t || '').trim()) { e.t = ed.kind === 'fee' ? 'Give the fee a name' : 'Give it a name: instructors choose it by its name'; }
            var pr = K.parse(x.p, ed.kind);
            if (pr.err) { e.p = pr.err; }
            if (ed.kind === 'type' && !BY[x.by]) { e.by = 'Choose how it is charged'; }
            ed.err = e;
            if (e.t || e.p) { focusId(e.t ? 'ipr-ed-t' : 'ipr-ed-p', false); }
            return (e.t || e.p || e.by) ? null : pr.p;
        }
        /* what the server found wrong with a save: shown on its field, the form stays open */
        function refusedInForm(d) {
            var ed = B.ed, map = { title: 't', price: 'p', amount: 'p', charge_type: 'by', accounting_code: 'code', course_id: 'course' };
            if (!ed) { K.failed(d); return; }
            ToastService.handledInline();
            B.dlg = null;
            if (d && d.error === 'PRICE_CHANGED') {
                ed.note = K.err(d);
                // the form now starts from the price it has become: the next Save compares with (and sends `was` =) that
                // one, and its question reads "13.00 → 14.00" (it kept the row it opened on, so "save again" was refused for ever)
                if (d.now != null) { ed.orig.p = +d.now; ed.row = angular.extend({}, ed.row, { price: +d.now }); }
                B.load(true).then(function () { if (B.ed === ed && B.rows && B.rows[ed.key]) { ed.row = B.rows[ed.key]; } });
                return;
            }
            var f = d && d.field ? map[d.field] : '';
            if (f && f !== 'course') { ed.err[f] = K.err(d); focusId(f === 't' ? 'ipr-ed-t' : f === 'p' ? 'ipr-ed-p' : f === 'code' ? 'ipr-ed-c' : '', false); }
            else { ed.note = K.err(d); }
        }

        // ───────────────────────── what a change does (the question's lines), from the server's counts ─────────────────────────
        function priceFx(kind, r, imp, from, to, every) {
            var fx = [], cs = shortOf(r.course);
            if (kind === 'fee') {
                fx.push(['fa-user-plus', 'ok', 'Students who join ' + esc(cs) + ' from now pay <b>' + money(to) + '</b>.']);
                fx.push(['fa-lock', 'quiet', imp.charged ? '<b>' + plural(imp.charged, 'student') + '</b> already charged keep' + (imp.charged === 1 ? 's their invoice' : ' their invoices') + '.' : 'Nobody has been charged it yet.']);
                if (imp.pending) { fx.push(['fa-hourglass-half', 'careful', '<b>' + plural(imp.pending, 'student') + '</b> enrolled by a booking and not charged yet pay' + (imp.pending === 1 ? 's' : '') + ' ' + money(from) + ', the amount when they joined.']); }
                return fx;
            }
            if (kind === 'exam') {
                var own = imp.own || [];
                fx.push(['fa-shopping-basket', 'ok', 'Exams sold from now cost <b>' + money(to) + '</b> each' + (own.length ? ' (' + own.map(function (z) { return esc(z.title) + ' keeps ' + money(z.price); }).join(', ') + ')' : '') + '.']);
                fx.push(['fa-lock', 'quiet', imp.sold ? 'The <b>' + K.num(imp.sold) + '</b> exam' + (imp.sold === 1 ? '' : 's') + ' already sold keep' + (imp.sold === 1 ? 's its price' : ' their prices') + '.' : 'None has been sold yet.']);
                return fx;
            }
            var ahead = +imp.ahead || 0, out = +imp.out || 0, used = +imp.used || 0;
            fx.push(['fa-calendar-check', 'ok', ahead || out ? [ahead ? '<b>' + plural(ahead, 'booking') + ' ahead</b>' : '', out ? '<b>' + plural(out, 'flight') + ' booked out now</b>' : ''].filter(Boolean).join(' and ')
                + ' that chose it ' + (ahead + out === 1 ? 'is' : 'are') + ' charged the new price when booked in.' : 'Lessons booked in from now are charged the new price.']);
            fx.push(['fa-lock', 'quiet', used ? '<b>' + plural(used, 'flight') + '</b> already booked in keep' + (used === 1 ? 's' : '') + ' the price ' + (used === 1 ? 'it was' : 'they were') + ' charged, paid or not. No invoice changes.' : 'No flight has been booked in with it yet.']);
            if (every) { fx.push(['fa-layer-group', 'careful', 'It changes the price on <b>every course</b>' + (B.nCourses ? ' (' + plural(B.nCourses, 'course') + ')' : '') + '.']); }
            fx.push(['fa-sync-alt', 'quiet', 'Anyone on the book-in page right now sees their total change before they pay.']);
            return fx;
        }
        function slipOf(from, to, unit) {
            var s = K.slip(from, to);
            if (!s) { return null; }
            var words = s.ratio < 1 ? (s.ratio <= 0.15 ? 'about a tenth of' : 'far below') : (s.ratio >= 8 ? 'about ten times' : 'far above');
            return { words: money(to) + ' is ' + words + ' the price before, ' + money(from) + '.', guess: s.guess, btn: s.guess ? 'Use ' + money(s.guess) + ' ' + unit + ' instead' : '' };
        }
        function ask(q) { q.k = 'confirm'; q.run = false; B.dlg = q; focusId('ipr-dlg-go', false); }

        /* the runway: the steps tick while the write is on its way; done() when both the write and a readable minimum are through */
        function fly(D, promise) {
            var steps = D.steps || ['Saving'], t0 = Date.now(), min = K.reduced() ? 0 : Math.min(1500, 380 * steps.length + 250);
            D.run = true; D.step = 0;
            (function tick() { $timeout(function () { if (B.dlg === D && D.run && D.step < steps.length - 1) { D.step++; tick(); } }, 380); })();
            return promise.then(function (res) {
                var wait = Math.max(0, min - (Date.now() - t0));
                return $timeout(function () { D.step = steps.length; return res; }, wait);
            });
        }
        B.confirm = function () {
            var D = B.dlg;
            if (!D || D.run || !D.go) { return; }
            fly(D, D.go()).then(function (res) {
                if (!alive) { return; }
                if (!res || res.success === false) { D.run = false; (D.refused || function (d) { B.dlg = null; K.failed(d); })(res); return; }
                D.done(res);
            });
        };
        B.close = function () { var D = B.dlg; if (D && D.run) { return; } B.dlg = null; if (D && D.back) { focusId(D.back, false); } };
        function changed(key, blk, from, to, msg, added) {
            var a = { saved: key, blk: blk };
            if (added) { a.added = key; }
            B.count = {};
            if (from != null && to != null && from !== to) { B.count[key] = from; }
            B.ed = null; B.dlg = null;
            return B.load(true).then(function () {
                flash(a);
                ToastService.success(msg, '');
                if (added) { scrollTo('ipr-r-' + key.replace(':', '-') + '-' + blk); }
                focusRow(key, blk);
                if (opts.onChanged) { opts.onChanged(); }
            });
        }

        B.edSave = function () {
            var ed = B.ed;
            if (!ed || (B.dlg && B.dlg.k === 'confirm') || ed.asking) { return; }
            var p = validate();
            if (p === null) { return; }
            var kind = ed.kind, x = ed.d, o = ed.orig, t = String(x.t || '').trim(), code = String(x.code || '').trim(), rows = [], fx, every = !+x.course, cs = shortOf(x.course);
            if (ed.isNew) {
                var cw = kind === 'fee' ? 'Once, when a student joins ' + cs : whereWords(x.course);
                rows = [['Name', '', esc(t)], ['Price', '', kind === 'fee' ? money(p) + ' once' : esc(K.sentence(p, x.by))], [kind === 'fee' ? 'Charged' : 'Offered on', '', esc(cw)]];
                if (code && B.codes()) { rows.push(['Accounting code', '', esc(code)]); }
                fx = kind === 'fee' ? [['fa-user-plus', 'ok', 'Students who join ' + esc(cs) + ' from now pay it.'], ['fa-users', 'quiet', 'Students already on the course are not charged it.']]
                    : [['fa-hand-pointer', 'ok', 'From now on instructors can choose it at book-out and book-in on ' + (every ? '<b>every course</b> and on lessons booked without one' : 'lessons of <b>' + esc(cs) + '</b>') + '.'], ['fa-lock', 'quiet', 'Nothing already booked in changes.']];
                if (kind === 'type' && p === 0) { fx.push(['fa-exclamation-triangle', 'careful', 'Nothing is charged for the instructor when it is chosen.']); }
                ask({ hdIcon: 'fa-pound-sign', eyebrow: kind === 'fee' ? 'A new fee' : 'A new price', title: 'Add “' + t + '”?', rows: rows, fx: fx, btn: 'Add it', icon: 'fa-check', back: 'ipr-ed-t',
                    steps: ['Saving it', kind === 'fee' ? 'Adding it to the course' : 'Adding it to book-out and book-in'],
                    go: function () {
                        return kind === 'fee' ? McPrcData.feeAdd(B.club, { course_id: +x.course, title: t, amount: p, accounting_code: code })
                            : McPrcData.typeAdd(B.club, { title: t, charge_type: x.by, price: p, course_id: +x.course || 0, accounting_code: code });
                    },
                    refused: refusedInForm,
                    done: function (res) {
                        var key = kind === 'fee' ? 'f:' + res.fee_id : 't:' + res.type_id, blk = B.card ? 'card' : (+x.course ? String(x.course) : 'all');
                        changed(key, blk, null, null, t + ' added', true);
                    } });
                return;
            }
            var unit = K.unitOf(kind, x.by), wasUnit = kind === 'type' ? K.unitOf('type', o.by) : unit, moving = !!ed.moving;
            var pWas = ed.row.price, priceMoves = pWas == null || p !== pWas, byMoves = kind === 'type' && x.by !== o.by, codeMoves = kind !== 'exam' && B.codes() && code !== (o.code || '');
            if (kind !== 'exam' && t !== o.t) { rows.push(['Name', esc(o.t), esc(t)]); }
            if (priceMoves) { rows.push([kind === 'exam' ? 'Each written exam' : 'Price', pWas == null ? '' : money(pWas) + (wasUnit ? ' ' + wasUnit : ''), money(p) + ' ' + unit]); }
            if (byMoves) { rows.push(['How it is charged', BY[o.by] ? BY[o.by].t : 'Not chosen', BY[x.by].t]); }
            if (codeMoves) { rows.push(['Accounting code', o.code ? esc(o.code) : 'None', code ? esc(code) : 'None']); }
            if (moving) { rows.push(['Offered on', esc(whereWords(o.course)), esc(whereWords(x.course))]); }
            if (!rows.length) { B.ed = null; ToastService.success('Nothing was changed', ''); focusRow(ed.key, ed.blk); return; }
            ed.asking = true;
            McPrcData.impact(B.club, kind, kind === 'exam' ? o.course : o.id).then(function (imp) {
                ed.asking = false;
                if (!alive || B.ed !== ed) { return; }
                if (!imp || imp.success === false) { K.failed(imp, 'The change could not be checked'); return; }
                fx = [];
                if (priceMoves || byMoves) { fx = priceFx(kind, ed.row, imp, pWas || 0, p, kind === 'type' && !+o.course && !moving); }
                if (kind === 'type' && p === 0) { fx.push(['fa-exclamation-triangle', 'careful', 'Nothing is charged for the instructor when it is chosen.']); }
                if (moving) {
                    fx.push(['fa-random', 'careful', +x.course ? 'From now on only lessons on <b>' + esc(cs) + '</b> offer it. The other courses, and lessons without one, no longer see it at book-out or book-in.' : 'From now on <b>every course</b> offers it, and lessons booked without one.']);
                    fx.push(['fa-lock', 'ok', 'Flights already booked in keep their invoice lines as they were: a line keeps its own name and price, not a link to this one.']);
                    fx.push(['fa-calendar-check', 'quiet', +x.course ? 'Bookings ahead on other courses that chose it keep it until they are booked in.' : 'Bookings ahead that chose it keep it until they are booked in.']);
                }
                if (kind !== 'exam' && t !== o.t) { fx.push(['fa-file-invoice', 'quiet', 'Invoices already raised keep the old name on their lines.']); }
                if (codeMoves) { fx.push(['fa-hashtag', 'quiet', 'Lines from now on carry the new code. Lines already exported keep theirs.']); }
                var body = kind === 'exam' ? { price: p } : kind === 'fee' ? { title: t, amount: p } : { title: t, price: p, charge_type: x.by, course_id: +x.course || 0 };
                if (kind !== 'exam' && B.codes()) { body.accounting_code = code; }
                if (pWas != null) { body.was = pWas; }
                var allReach = kind === 'type' && !+o.course && !moving;
                ask({ hdIcon: 'fa-pound-sign', eyebrow: 'Before it is saved', title: kind === 'exam' ? 'Change the exam price on ' + shortOf(o.course) + '?' : 'Change “' + o.t + '”?',
                    reach: allReach ? reach('type', 0).html : '', rows: rows, fx: fx, slip: priceMoves && pWas ? slipOf(pWas, p, unit) : null,
                    btn: priceMoves ? 'Save ' + money(p) + ' ' + unit : 'Save it', icon: 'fa-check', back: 'ipr-ed-p',
                    steps: ['Saving the price', kind === 'type' ? 'Updating book-out and book-in' : kind === 'fee' ? 'Updating the course' : 'Updating the shop'],
                    go: function () { return kind === 'exam' ? McPrcData.examPut(B.club, o.course, body) : kind === 'fee' ? McPrcData.feePut(B.club, o.id, body) : McPrcData.typePut(B.club, o.id, body); },
                    refused: refusedInForm,
                    done: function () {
                        var blk = moving ? (B.card ? 'card' : (+x.course ? String(x.course) : 'all')) : ed.blk;
                        changed(ed.key, blk, priceMoves ? (pWas || 0) : null, p, (kind === 'exam' ? 'Exam price' : t) + ' saved', moving);
                    } });
            });
        };
        B.slipFix = function () { var D = B.dlg; if (!D || !D.slip || !B.ed) { return; } B.ed.d.p = (+D.slip.guess).toFixed(2); B.dlg = null; reEd(); B.edSave(); };

        B.edRemove = function () {
            var ed = B.ed;
            if (!ed || ed.isNew || ed.asking) { return; }
            var r = ed.row, kind = ed.kind, cs = shortOf(r.course);
            ed.asking = true;
            McPrcData.impact(B.club, kind, r.id).then(function (imp) {
                ed.asking = false;
                if (!alive || B.ed !== ed) { return; }
                if (!imp || imp.success === false) { K.failed(imp, 'It could not be checked'); return; }
                if (kind === 'fee') {
                    ask({ tone: 'warn', hdIcon: 'fa-times', eyebrow: cs, title: 'Stop charging “' + r.t + '”?', rows: [], danger: true, icon: 'fa-times', btn: 'Stop charging it',
                        fx: [['fa-user-plus', 'ok', 'Students who join from now pay nothing to join.'], ['fa-lock', 'quiet', imp.charged ? '<b>' + plural(imp.charged, 'student') + '</b> already charged keep' + (imp.charged === 1 ? 's their invoice' : ' their invoices') + '. A refund is done from the student’s row.' : 'Nobody has been charged it.']]
                            .concat(imp.pending ? [['fa-hourglass-half', 'careful', '<b>' + plural(imp.pending, 'student') + '</b> enrolled by a booking ' + (imp.pending === 1 ? 'is' : 'are') + ' still charged ' + money(r.price) + ' after their first flight: they were told about it when they joined.']] : []),
                        steps: ['Taking the fee off the course'],
                        go: function () { return McPrcData.feeStop(B.club, r.id); },
                        done: function () { B.ed = null; B.dlg = null; B.load(true).then(function () { ToastService.success(r.t + ' is no longer charged', ''); if (opts.onChanged) { opts.onChanged(); } }); } });
                    return;
                }
                var del = !!imp.will_delete, every = !r.course, used = +imp.used || 0, waiting = (+imp.ahead || 0) + (+imp.out || 0);
                var fx = !del ? [['fa-pause-circle', 'careful', 'Instructors no longer see it at book-out or book-in' + (every ? ', on any course' : ' on ' + esc(cs)) + '.'],
                    ['fa-lock', 'ok', used ? '<b>' + plural(used, 'flight') + '</b> booked in with it keep' + (used === 1 ? 's' : '') + ' it. That is why it is not deleted: it is taken off the list, and can be offered again.' : 'It is kept, so it can be offered again.']]
                    : [['fa-trash', 'careful', 'Nobody has used it, so it is deleted.']];
                if (waiting) { fx.push(['fa-calendar-check', 'quiet', '<b>' + plural(waiting, 'booking') + '</b> that chose it keep' + (waiting === 1 ? 's' : '') + ' it until booked in.']); }
                if (every && B.nCourses) { fx.push(['fa-layer-group', 'careful', 'It goes from <b>every course</b> (' + plural(B.nCourses, 'course') + ').']); }
                ask({ tone: 'warn', hdIcon: del ? 'fa-trash' : 'fa-pause', eyebrow: every ? 'Every course' : cs, title: (del ? 'Delete “' : 'Stop offering “') + r.t + '”?', rows: [], fx: fx, danger: true, icon: del ? 'fa-trash' : 'fa-pause',
                    btn: del ? 'Delete it' : 'Stop offering it', steps: [del ? 'Deleting it' : 'Taking it off the list', 'Updating book-out and book-in'],
                    go: function () { return McPrcData.typeStop(B.club, r.id); },
                    done: function (res) {
                        B.ed = null; B.dlg = null;
                        if (res.retired) { B.gone[ed.blk === 'card' ? 'card' : (r.course ? String(r.course) : 'all')] = true; }
                        B.load(true).then(function () { ToastService.success(res.retired ? r.t + ' is no longer offered' : r.t + ' deleted', ''); if (opts.onChanged) { opts.onChanged(); } });
                    } });
            });
        };

        B.putBack = function (r) {
            if (!B.edit0() || !r.chg || r.asking) { return; }
            var c = r.chg, kind = r.kind, unit = r.unit;
            r.asking = true; B.ed = null;
            McPrcData.impact(B.club, kind, r.id).then(function (imp) {
                r.asking = false;
                if (!alive) { return; }
                if (!imp || imp.success === false) { K.failed(imp, 'It could not be checked'); return; }
                var fx = priceFx(kind, r, imp, c.to, c.from, kind === 'type' && !r.course);
                if (c.since) { fx.push(['fa-file-invoice', 'careful', '<b>' + plural(c.since, 'flight') + '</b> booked in since the change ' + (+c.since === 1 ? 'was' : 'were') + ' charged ' + money(c.to) + ' and keep' + (+c.since === 1 ? 's' : '') + ' it. To charge the difference, raise it from Invoices.']); }
                ask({ hdIcon: 'fa-undo', eyebrow: 'Putting it back', title: 'Put “' + r.t + '” back to ' + money(c.from) + '?', rows: [[kind === 'exam' ? 'Each written exam' : 'Price', money(c.to) + ' ' + unit, money(c.from) + ' ' + unit]], fx: fx,
                    btn: 'Put it back to ' + money(c.from), icon: 'fa-undo', steps: ['Putting the price back', kind === 'type' ? 'Updating book-out and book-in' : kind === 'fee' ? 'Updating the course' : 'Updating the shop'],
                    go: function () { return McPrcData.changeBack(B.club, c.id); },
                    refused: function (d) { B.dlg = null; K.failed(d, 'Not put back'); B.load(true); },
                    done: function () { changed(r.key, blkOf(r), c.to, c.from, (kind === 'exam' ? 'The exam price' : r.t) + ' is ' + money(c.from) + ' again'); } });
            });
        };
        B.free = function (r) {
            if (!B.edit0() || r.busy) { return; }
            r.busy = true;
            McPrcData.typeFree(B.club, r.id, true).then(function (d) {
                r.busy = false;
                if (!d || d.success === false) { K.failed(d); return; }
                B.load(true).then(function () { ToastService.success(r.t + ' is free on purpose', 'It is no longer flagged.'); if (opts.onChanged) { opts.onChanged(); } });
            });
        };
        B.reoffer = function (r) {
            if (!B.edit0() || r.busy) { return; }
            r.busy = true;
            McPrcData.typeOffer(B.club, r.id).then(function (d) {
                r.busy = false;
                if (!d || d.success === false) { K.failed(d, 'Not offered again'); return; }
                var blk = blkOf(r);
                B.load(true).then(function () { flash({ saved: r.key, added: r.key, blk: blk }); ToastService.success(r.t + ' is offered again', ''); if (opts.onChanged) { opts.onChanged(); } });
            });
        };

        // ───────────────────────── Add a price: the choice first ─────────────────────────
        B.add = function () { B.ed = null; B.dlg = { k: 'add', where: null, course: '', what: 'type', err: null }; B.addList = B.courses.map(function (c) { return { v: String(c.id), t: c.short, s: c.title !== c.short ? c.title : c.students, ic: 'fa-graduation-cap', off: c.off ? 'not offered since ' + c.offSince : '' }; }); };
        B.addWhere = function (v) { var D = B.dlg; if (v === 'one' && !B.courses.length) { return; } D.where = v; D.err = null; };
        B.addCourse = function () { if (B.dlg.err === 'course') { B.dlg.err = null; } };
        B.addGo = function () {
            var D = B.dlg;
            if (!D.where) { D.err = 'where'; return; }
            if (D.where === 'one' && !D.course) { D.err = 'course'; return; }
            if (D.where === 'all') { B.addTo('all', 'type', 0); } else { B.addTo(String(D.course), D.what || 'type', +D.course); }
        };

        // ───────────────────────── Start with the usual two ─────────────────────────
        B.starter = function () {
            B.ed = null;
            B.dlg = { k: 'starter', err: {}, n: 2, rows: [{ t: 'Flight instruction', by: 'brakes', p: '', on: true, ph: '42.50' }, { t: 'Ground instruction', by: 'session', p: '', on: true, ph: '25.00' }] };
            focusId('ipr-st-0', false);
        };
        B.stOn = function () { var D = B.dlg; D.n = D.rows.filter(function (r) { return r.on; }).length; };
        B.stGo = function () {
            var D = B.dlg, e = {}, on = D.rows.filter(function (r) { return r.on; });
            if (D.run) { return; }
            D.rows.forEach(function (r, i) { if (!r.on) { return; } var pr = K.parse(r.p, 'fee'); if (pr.err) { e[i] = 'Type the club’s price, for example ' + r.ph; } else { r.price = pr.p; } });
            if (!on.length) { D.note = 'Tick at least one.'; return; }
            D.err = e; D.note = '';
            if (Object.keys(e).length) { return; }
            D.steps = on.map(function (r) { return r.t + ': ' + money(r.price) + ' ' + BY[r.by].unit; });
            fly(D, McPrcData.starter(B.club, on.map(function (r) { return { title: r.t, charge_type: r.by, price: r.price }; }))).then(function (res) {
                if (!alive) { return; }
                if (!res || res.success === false) { D.run = false; ToastService.handledInline(); D.note = K.err(res); if (res && res.row != null && res.field === 'price') { D.err[res.row] = K.err(res); D.note = ''; } return; }
                var key = 't:' + (res.added || [])[0];
                B.dlg = null;
                B.load(true).then(function () { flash({ saved: key, added: key, blk: 'all' }); ToastService.success(plural(on.length, 'price') + ' added for every course', ''); scrollTo('ipr-b-all', 'start'); });
            });
        };

        // ───────────────────────── Put prices up ─────────────────────────
        var bulkT = null, bulkSeq = 0;
        B.bulk = function () { B.ed = null; B.dlg = { k: 'bulk', how: 'pct', v: '5', round: '50p', off: {}, offB: {}, rows: null, blocks: [], chosen: [], note: '' }; bulkAsk(0); focusId('ipr-bk-v', true); };
        function bulkBad(D) { var v = parseFloat(D.v); return isNaN(v) || !/^\d+(\.\d+)?$/.test(String(D.v).trim()) || v <= 0 || (D.how === 'pct' && (v > 50 || v < 0.1)) || (D.how === 'amt' && (v > 100 || Math.round(v * 100) / 100 !== v)); }
        function bulkBody(D) { return { how: D.how === 'pct' ? 'pct' : 'amount', value: parseFloat(D.v), round: D.round === 'p' ? 'penny' : D.round === '1' ? 'pound' : '50p' }; }
        function bulkShape(D) {
            var rows = D.rows || [], seen = {}, blocks = [];
            rows.forEach(function (r) { if (!seen[r.blk]) { seen[r.blk] = { blk: r.blk, t: r.blk_title, rows: [] }; blocks.push(seen[r.blk]); } seen[r.blk].rows.push(r); });
            D.blocks = blocks;
            D.chosen = rows.filter(function (r) { return !D.off[r.key] && !D.offB[r.blk] && r.changes; });
            D.btn = D.chosen.length ? 'Put ' + plural(D.chosen.length, 'price') + ' up' : 'Nothing to put up';
        }
        function bulkAsk(wait) {
            var D = B.dlg;
            if (!D || D.k !== 'bulk') { return; }
            D.bad = bulkBad(D);
            D.vErr = D.bad && String(D.v).trim() !== '' ? (D.how === 'pct' ? 'From 0.1% to 50%' : 'From £0.01 to £100.00') : '';
            $timeout.cancel(bulkT);
            if (D.bad) { return; }
            var mine = ++bulkSeq;
            D.asking = true;
            bulkT = $timeout(function () {
                McPrcData.bulk(B.club, angular.extend(bulkBody(D), { apply: 0 })).then(function (res) {
                    if (!alive || mine !== bulkSeq || B.dlg !== D) { return; }
                    D.asking = false;
                    if (!res || res.success === false) { D.note = K.err(res); ToastService.handledInline(); return; }
                    D.rows = res.rows || []; bulkShape(D);
                });
            }, wait == null ? 250 : wait);
        }
        B.bkHow = function (v) { var D = B.dlg; if (D.how === v) { return; } D.how = v; D.v = v === 'pct' ? '5' : '2.00'; D.note = ''; bulkAsk(0); };
        B.bkRound = function (v) { B.dlg.round = v; B.dlg.note = ''; bulkAsk(0); };
        B.bkV = function () { B.dlg.note = ''; bulkAsk(); };
        B.bkTick = function () { bulkShape(B.dlg); };
        B.bkBlockOn = function (b) { return !B.dlg.offB[b.blk]; };
        B.bkToggleBlock = function (b) { B.dlg.offB[b.blk] = !B.dlg.offB[b.blk]; bulkShape(B.dlg); };
        B.bkToggleRow = function (r) { B.dlg.off[r.key] = !B.dlg.off[r.key]; bulkShape(B.dlg); };
        B.bkGo = function () {
            var D = B.dlg;
            if (!D || D.run || D.bad || D.asking || !D.chosen.length) { return; }
            var chosen = D.chosen.slice(), body = angular.extend(bulkBody(D), { apply: 1, items: chosen.map(function (r) { return r.key; }), expect: chosen.map(function (r) { return { key: r.key, from: r.from, to: r.to }; }) });
            D.steps = chosen.map(function (r) { return r.title + (r.blk === 'all' ? '' : ' · ' + r.blk_title) + ': ' + money(r.to); });
            fly(D, McPrcData.bulk(B.club, body)).then(function (res) {
                if (!alive) { return; }
                if (!res || res.success === false) {
                    D.run = false; ToastService.handledInline();
                    if (res && res.error === 'PRICES_CHANGED' && res.rows) { D.rows = res.rows; bulkShape(D); D.note = 'A price changed while you were looking at the list. It shows what the prices are now: check it and press the button again.'; }
                    else { D.note = K.err(res); }
                    return;
                }
                B.count = {};
                chosen.forEach(function (r) { B.count[r.key] = r.from; });
                B.dlg = null;
                B.bulkDone = { batch: res.batch, n: chosen.length, words: res.by_words, fresh: true };
                B.load(true).then(function () { flash({ done: true }, 2200); ToastService.success(plural(chosen.length, 'price') + ' went up ' + res.by_words, ''); });
            });
        };
        B.bulkBack = function () {
            var Bd = B.bulkDone;
            if (!Bd || !Bd.batch || Bd.asking) { return; }
            Bd.asking = true;
            McPrcData.batch(B.club, Bd.batch).then(function (res) {
                Bd.asking = false;
                if (!alive) { return; }
                if (!res || res.success === false) { K.failed(res, 'They could not be checked'); return; }
                var rows = res.rows || [], skipped = res.skipped || [];
                if (!rows.length) { ToastService.warning('Nothing to put back', skipped.length ? 'Every one of them was changed again since.' : 'They were already put back.'); B.load(true); return; }
                var fx = [['fa-calendar-check', 'ok', 'Lessons booked in from now are charged the prices they had before.'], ['fa-lock', 'quiet', 'Anything booked in meanwhile keeps the price it was charged.']];
                if (skipped.length) { fx.push(['fa-exclamation-triangle', 'careful', esc(skipped.map(function (s) { return s.title; }).join(', ')) + (skipped.length === 1 ? ' was' : ' were') + ' changed again since, so ' + (skipped.length === 1 ? 'it stays as it is' : 'they stay as they are') + '.']); }
                ask({ hdIcon: 'fa-undo', eyebrow: 'Putting them back', title: 'Put ' + plural(rows.length, 'price') + ' back?', rows: rows.map(function (r) { return [esc(r.title), money(r.from), money(r.to)]; }), fx: fx,
                    btn: 'Put them back', icon: 'fa-undo', steps: rows.map(function (r) { return r.title + ': ' + money(r.to); }),
                    go: function () { return McPrcData.batchBack(B.club, Bd.batch); },
                    refused: function (d) { B.dlg = null; K.failed(d, 'Not put back'); B.load(true); },
                    done: function () {
                        B.count = {};
                        rows.forEach(function (r) { B.count[r.key] = r.from; });
                        B.dlg = null; B.bulkDone = null;
                        B.load(true).then(function () { flash({}, 2200); ToastService.success('The prices are back as they were', ''); });
                    } });
            });
        };

        // ───────────────────────── "Needs you" ─────────────────────────
        B.need = function (n) {
            if (n.act === 'starter') { B.starter(); return; }
            if (n.act === 'codes') { $state.go('dashboard.v2.mc_accounting', { tab: 'codes' }); return; }
            var r = B.rows[n.key];
            if (r) { B.edit(r, blkOf(r)); }
        };
        B.openCourse = function (c) { $state.go('dashboard.v2.mc_course', { course_id: c.id, tab: 'prices' }); };
        B.toCodes = function () { $state.go('dashboard.v2.mc_accounting', { tab: 'codes' }); };
        B.toPrices = function () { $state.go('dashboard.v2.mc_prices'); };
        return B;
    }
}

/* ═════════════ the page: Manage Club › Admin › Courses › Prices ═════════════ */
app.controller('McPrcController', McPrcController);
McPrcController.$inject = ['$scope', '$state', '$stateParams', '$rootScope', '$timeout', 'McPrcBoard', 'McPrcKit', 'McClub', 'McRoles'];
function McPrcController($scope, $state, $stateParams, $rootScope, $timeout, McPrcBoard, McPrcKit, McClub, McRoles) {
    var vm = this, K = McPrcKit;
    vm.K = K;
    vm.club = clubFor();
    vm.who = K.WHO;
    var B = McPrcBoard.create($scope, { club: vm.club });
    vm.B = $scope.B = B;
    McRoles.load(vm.club);
    McClub.load();
    B.load().then(first);
    vm.retry = function () { B.load().then(first); };

    /* the club whose prices this person reads: where they hold the Admin area, else Accounting, else Ops, else where they teach */
    function clubFor() {
        var areas = ['admin', 'accounting', 'ops'], i, c;
        for (i = 0; i < areas.length; i++) { c = McClub.id(areas[i]); if (c && (McClub.staff() || McClub.holds(c, areas[i]))) { return c; } }
        var me = ($rootScope.globals && $rootScope.globals.currentUser) || {}, ins = (me.access && me.access.instructor) || [];
        var cur = me.current_club_instructor && (me.current_club_instructor.id || me.current_club_instructor);
        if (cur && ins.map(String).indexOf(String(cur)) > -1) { return +cur; }
        return ins.length ? +ins[0] : (McClub.id() || 0);
    }
    /* the first arrival: ?at = a block to land on (a "Needs the club" line), ?id = the classic edit address (the type's form),
       the classic add address = "Add a price" open */
    function first(d) {
        if (!d || d.success === false) { return; }
        var at = $stateParams.at, id = +$stateParams.id || 0;
        if ($state.current.data && $state.current.data.prcAdd && B.edit0()) { B.add(); }
        else if (id && B.rows['t:' + id]) {
            var r = B.rows['t:' + id], blk = r.course ? String(r.course) : 'all';
            if (r.gone) { B.gone[blk] = true; }
            if (B.canEdit(r)) { B.edit(r, blk); } else { B.jump(blk); }
        } else if (at) { B.jump(String(at)); }
        if (at || id) { $timeout(function () { if ($state.current.name === 'dashboard.v2.mc_prices') { $state.go('.', { at: null, id: null }, { notify: false, location: 'replace' }); } }, 600); }
    }

    /* the hub's tabs (Courses · Prices · Pilot checks · Solo hirers · Grades): the others are the courses package's, for those
       who open it (the Admin area; Accounting staff the course list only) */
    var TABS = [['courses', 'fa-graduation-cap', 'Courses'], ['prices', 'fa-pound-sign', 'Prices'], ['pilot_checks', 'fa-user-shield', 'Pilot checks'], ['solo_hirers', 'fa-key', 'Solo hirers'], ['grades', 'fa-star-half-alt', 'Grades']];
    var shown = null, shownFor = '';
    vm.tabs = function () {
        var admin = McRoles.can('admin', vm.club), acc = admin || McRoles.can('accounting', vm.club), sig = (admin ? 'a' : '') + (acc ? 'c' : '');
        if (shownFor !== sig || !shown) { shownFor = sig; shown = TABS.filter(function (t) { return t[0] === 'prices' || admin || (acc && t[0] === 'courses'); }); }
        return shown;
    };
    vm.go = function (t) { if (t !== 'prices') { $state.go('dashboard.v2.mc_courses', { tab: t === 'courses' ? null : t }); } };
    vm.canCourse = function () { return McRoles.can('admin', vm.club) || McRoles.can('accounting', vm.club); };
    vm.addCourse = function () { $state.go('dashboard.v2.mc_course_add'); };
    vm.skel = [['Every course', 'fa-layer-group', 3, true], ['', 'fa-graduation-cap', 2, false], ['', 'fa-graduation-cap', 2, false]];
}

/* ═════════════ <ipr-row r="row" blk="all" also="false" b="B"> — one row, or its form in its place ═════════════ */
app.directive('iprRow', iprRowDirective);
iprRowDirective.$inject = [];
function iprRowDirective() {
    return {
        restrict: 'E',
        scope: { r: '=', blk: '@', also: '=?', B: '=b' },
        templateUrl: 'views/v2/mc_prices/_row.html'
    };
}

/* ═════════════ ipr-count="value" ipr-count-key="t:12" ipr-count-b="B" — a figure that counts to its new value after a save ═════════════
   The board leaves the old figure in B.count[key] just before it reloads; when the value then changes the figure counts from
   it to the new one (650 ms, eased), once. Under reduced motion, and on every other change, it is simply written. */
app.directive('iprCount', iprCountDirective);
iprCountDirective.$inject = ['McPrcKit'];
function iprCountDirective(McPrcKit) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var el = element[0], raf = null;
            function write(v) { el.textContent = (v == null || v === '') ? (attrs.iprCountNone || '') : McPrcKit.money(v); }
            scope.$watch(attrs.iprCount, function (v, old) {
                if (raf) { window.cancelAnimationFrame(raf); raf = null; el.classList.remove('ipr-counting'); }
                var B = scope.$eval(attrs.iprCountB), key = scope.$eval(attrs.iprCountKey), from = B && B.count ? B.count[key] : null;
                if (v == null || v === '' || from == null || v === old || +from === +v || McPrcKit.reduced() || !window.requestAnimationFrame) { write(v); return; }
                var t0 = null, target = +v;
                el.classList.add('ipr-counting');
                (function step(now) {
                    if (t0 === null) { t0 = now; }
                    var k = Math.min(1, (now - t0) / 650), e = 1 - Math.pow(1 - k, 3);
                    el.textContent = McPrcKit.money(+from + (target - +from) * e);
                    if (k < 1 && el.isConnected !== false) { raf = window.requestAnimationFrame(step); } else { raf = null; write(target); el.classList.remove('ipr-counting'); }
                })(window.performance && window.performance.now ? window.performance.now() : 0);
            });
            scope.$on('$destroy', function () { if (raf) { window.cancelAnimationFrame(raf); } });
        }
    };
}

/* ═════════════ <ipr-course-prices club="3" course-id="17" short="Night rating"> — a course's own "Teaching and prices" cards ═════════════
   The two cards of the course page (instruction types and prices; one-off fees at enrolment), drawn with the Prices page's
   rows: the course's own first, then the club's, tagged "Every course" and changed with the EVERY reach sentence above the
   form. Used by views/v2/mc_courses/_c_prices.html. */
app.directive('iprCoursePrices', iprCoursePricesDirective);
iprCoursePricesDirective.$inject = ['McPrcBoard'];
function iprCoursePricesDirective(McPrcBoard) {
    return {
        restrict: 'E',
        scope: { club: '=', courseId: '=', short: '@', onChanged: '&?' },
        templateUrl: 'views/v2/mc_prices/_course_card.html',
        link: function (scope) {
            var B = McPrcBoard.create(scope, { club: scope.club, courseId: scope.courseId, onChanged: function () { if (scope.onChanged) { scope.onChanged(); } } });
            scope.B = B;
            scope.$watch('B.c', function (c) { scope.c = c; });   // the lesson strip reads c (as each block of the page does)
            B.load();
            /* "Add one for every course" from a course's card: the same form, with EVERY above it */
            scope.addEvery = function () { B.addTo('card', 'type', 0); };
            scope.addOwn = function () { B.addTo('card', 'type', scope.courseId); };
            scope.addFee = function () { B.addTo('card', 'fee', scope.courseId); };
        }
    };
}
