/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Fuel and oil (office desk) + the pilot's side · package `fuel` (wave 1), 20 Nov 2026.
   Design: mockups/manage-club/lubricant-receipts.html (the office) + mockups/my-account/book-in-fuel-oil.html (the pilot).
   Contract: mockups/v2-build/manage-club/fuel-be.md (+ fuel-fix.md). Report: mockups/v2-build/manage-club/fuel-fe.md.
   Views views/v2/mc_fuel/ · styles css/v2/mc-fuel.css (prefixes lub- = the office, bkr- = the pilot's side).

   States
     dashboard.v2.mc_fuel_oil       /manage_club/fuel_oil?tab&receipt   Ops → Fuel and oil: To check (the desk) + All receipts
                                    (v1 dashboard.manage_club.receipt_approval)
     dashboard.v2.mc_fuel_oil_all   /manage_club/fuel_oil/all?receipt   the same page opened on All receipts (v1
                                    dashboard.manage_club.receipts, so today's "Lubricant receipts" link lands on the list)
     dashboard.v2.fuel_claims       /my_account/fuel_claims             My Account → Fuel and oil claims (v2 only; reached from
                                    Invoices; classic → dashboard.my_account.invoices)
   Directives (the pilot's side, mounted in OTHER packages' pages — the "hot files"):
     <bkr-fuel-card bk="vm">        the v2 book-in's Fuel & oil card body (views/v2/bookin/book_in.html): the uplifts on the
                                    flight with what comes back, and the form (<bkr-uplift>)
     <bkr-uplift …>                 the form itself: Fuel / Oil, quantity, price + currency, Bought on, Claim it back, Who paid
                                    for it?, the limit as you type (lubricant_receipts/v2/preview), the receipt photo; files with
                                    lubricant_receipts/v2/file. Also the v2 aircraft page's "Add fuel or oil" dialog (no flight).
     <bkr-filer-note bk="vm">       the Charges card's "£90.80 comes back to you, Alex, on your own account" (quote.claims_to_filer)
     <bkr-how>                      the book-in rail's "How a claim goes" (three moments)
   Every call resolves (never rejects); the page says each refusal itself. No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_fuel_oil', {
            url: '/manage_club/fuel_oil?tab&receipt',
            templateUrl: 'views/v2/mc_fuel/fuel_oil.html',
            controller: 'McFuelOilController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            // accounting staff check the receipts too (owner, 21 Nov 2026, QUESTIONS.md Q18 a; backend McFuel::CHECKERS)
            data: { mcArea: 'ops', mcOpen: ['accounting'] }
        })
        .state('dashboard.v2.mc_fuel_oil_all', {
            url: '/manage_club/fuel_oil/all?receipt',
            templateUrl: 'views/v2/mc_fuel/fuel_oil.html',
            controller: 'McFuelOilController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', mcOpen: ['accounting'], lubTab: 'all' }
        })
        .state('dashboard.v2.fuel_claims', {
            url: '/my_account/fuel_claims',
            templateUrl: 'views/v2/mc_fuel/claims.html',
            controller: 'McFuelClaimsController',
            controllerAs: 'vm'
        });
    DesignRoutesProvider.map('dashboard.manage_club.receipt_approval', 'dashboard.v2.mc_fuel_oil');
    DesignRoutesProvider.map('dashboard.manage_club.receipts', 'dashboard.v2.mc_fuel_oil_all');
    DesignRoutesProvider.classic('dashboard.v2.fuel_claims', 'dashboard.my_account.invoices');
}]);

/* ═════════════ McFuelData — the package's API (fuel-be.md §3, §4). Every call resolves. ═════════════ */
app.factory('McFuelData', McFuelData);
McFuelData.$inject = ['$http', '$q', '$rootScope'];
function McFuelData($http, $q, $rootScope) {
    var curCache = {};
    function office(club) { return '/api/v1/manage_club/v2/fuel/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', status: res && res.status,
            message: res && res.status === 0 ? 'ToAviate could not be reached. Check the connection and try again.' : 'Something went wrong. Try again in a moment.' };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(url) { return $http.get(url).then(ok, bad); }
    function post(url, body) { return $http.post(url, body || {}).then(ok, bad); }
    return {
        /* the office */
        desk: function (club) { return get(office(club) + '/desk'); },
        receipts: function (club, p) { return get(office(club) + '/receipts' + qs(p)); },
        one: function (club, id) { return get(office(club) + '/receipts/' + (+id || 0)); },
        photo: function (club, id, size) { return get(office(club) + '/receipts/' + (+id || 0) + '/photo' + qs({ size: size })); },
        preview: function (club, id, body) { return post(office(club) + '/receipts/' + (+id || 0) + '/preview', body); },
        approve: function (club, id, body) { return post(office(club) + '/receipts/' + (+id || 0) + '/approve', body); },
        decline: function (club, id, body) { return post(office(club) + '/receipts/' + (+id || 0) + '/decline', body); },
        ask: function (club, id, body) { return post(office(club) + '/receipts/' + (+id || 0) + '/ask', body); },
        approveUnclaimed: function (club, ids) { return post(office(club) + '/approve_unclaimed', { ids: ids }); },
        rules: function (club) { return get(office(club) + '/rules'); },
        saveRules: function (club, body) { return $http.put(office(club) + '/rules', body || {}).then(ok, bad); },
        /* the pilot */
        rulesFor: function (club) { return get('/api/v1/lubricant_receipts/v2/rules/' + (+club || 0)); },
        pilotPreview: function (body) { return post('/api/v1/lubricant_receipts/v2/preview', body); },
        file: function (body) { return post('/api/v1/lubricant_receipts/v2/file', body); },
        mine: function (p) { return get('/api/v1/lubricant_receipts/v2/mine' + qs(p)); },
        minePhoto: function (id, size) { return get('/api/v1/lubricant_receipts/v2/mine/' + (+id || 0) + '/photo' + qs({ size: size })); },
        mineNewPhoto: function (id, image) { return post('/api/v1/lubricant_receipts/v2/mine/' + (+id || 0) + '/photo', { image: image }); },
        sheetReceipts: function (pls) { return $http.get('/api/v1/lubricant_receipts/sheet/' + (+pls || 0)).then(function (res) { return angular.isArray(res.data) ? res.data : []; }, function () { return null; }); },
        currencies: currencies,
        upload: upload
    };
    /* GET lubricant_receipts/currencies/{club} (members of the club): [{v, t, s, q}] for the shared picker + the club's own */
    function currencies(club) {
        var k = String(+club || 0);
        if (curCache[k]) { return curCache[k]; }
        curCache[k] = $http.get('/api/v1/lubricant_receipts/currencies/' + k).then(function (res) {
            var d = res.data || {}, list = angular.isArray(d.currencies) ? d.currencies : [];
            return { club: d.club_currency || 'GBP', list: list.filter(function (c) { return c && c.iso_code; }).map(function (c) {
                var sign = String(c.sign || '').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); });
                return { v: String(c.iso_code).toUpperCase(), t: (sign ? sign + ' ' : '') + String(c.iso_code).toUpperCase(), s: c.currency_name || '', q: c.currency_name || '' };
            }) };
        }, function () {
            delete curCache[k];
            return { club: 'GBP', list: [{ v: 'GBP', t: '£ GBP', s: 'Pounds', q: 'sterling pound uk' }, { v: 'EUR', t: '€ EUR', s: 'Euros', q: 'euro' }, { v: 'USD', t: '$ USD', s: 'US dollars', q: 'dollar usa' }] };
        });
        return curCache[k];
    }
    /* the receipt photo goes up first, as today (upload.php → a temp path the file call names) */
    function upload(file) {
        if (!file) { return $q.when({ ok: true, path: '' }); }
        var fd = new FormData();
        fd.append('file', file);
        return $http.post($rootScope.uploadUrl, fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } }).then(function (res) {
            var d = res.data;
            if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
            var path = d && (d.saved_url || d.temp_path);
            return path ? { ok: true, path: path } : { ok: false };
        }, function () { return { ok: false }; });
    }
}

/* ═════════════ McFuelKit — one wording for both sides (the mockups' helpers) ═════════════ */
app.factory('McFuelKit', McFuelKit);
McFuelKit.$inject = ['McFmt'];
function McFuelKit(McFmt) {
    var fmt = {};
    var K = {
        r2: r2, num: num, money: money, unit: unit, per: per, qn: qn, many: many, esc: esc, ago: ago, dayOn: dayOn, priceOn: priceOn,
        first: first, item: item, rot: rot, ST_MINE: {
            wait: ['pend', 'With the club', 'fa-hourglass-half'], ask: ['warn', 'A clearer photo is needed', 'fa-camera'],
            ok: ['good', 'Approved', 'fa-check'], fixed: ['good', 'Approved, with a correction', 'fa-check'], no: ['bad', 'Declined', 'fa-times-circle']
        },
        ST_OFFICE: {
            check: ['warn', 'To check', 'fa-hourglass-half'], waiting: ['pend', 'Waiting for the pilot', 'fa-camera'],
            approved: ['good', 'Approved', 'fa-check'], corrected: ['good', 'Approved, corrected', 'fa-check'], declined: ['bad', 'Declined', 'fa-times-circle']
        }
    };
    return K;

    function r2(n) { return Math.round(((+n || 0) + 1e-9) * 100) / 100; }
    function num(n) { return String(r2(n)); }
    /* "£94.00" (any ISO currency; "−£3.20" for a credit) */
    function money(n, cur) {
        var x = parseFloat(n);
        if (isNaN(x)) { return '—'; }
        cur = String(cur || 'GBP').toUpperCase();
        if (cur === 'GBP' || cur === 'EUR' || cur === 'USD') { return McFmt.money(x, cur); }
        if (!fmt[cur]) { try { fmt[cur] = new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur }); } catch (e) { fmt[cur] = { format: function (v) { return cur + ' ' + v.toFixed(2); } }; } }
        return (x < 0 ? '−' : '') + fmt[cur].format(Math.abs(x));
    }
    function item(it) { return String(it || '').toLowerCase() === 'oil' ? 'Oil' : 'Fuel'; }
    function unit(it, long) { return item(it) === 'Oil' ? (long ? 'quarts' : 'qt') : (long ? 'litres' : 'L'); }
    function per(it, long) { return item(it) === 'Oil' ? (long ? 'a quart' : '/qt') : (long ? 'a litre' : '/L'); }
    function qn(n, it) { return num(n) + ' ' + unit(it); }
    function many(n, it) { var v = parseFloat(n); return num(v) + ' ' + (item(it) === 'Oil' ? (v === 1 ? 'quart' : 'quarts') : (v === 1 ? 'litre' : 'litres')); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function ago(dt, today) {
        var n = -McFmt.daysFrom(String(dt || '').slice(0, 10));
        if (today) { var a = McFmt.pd(today), b = McFmt.pd(String(dt || '').slice(0, 10)); n = a && b ? Math.round((a - b) / 86400000) : n; }
        return n === null || isNaN(n) ? '' : n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago';
    }
    function dayOn(s) { return McFmt.day(s); }
    /* the home price of a day from the dated list (rules.fuel.history: newest first, {price, from, to}); before the first = the earliest */
    function priceOn(block, day) {
        var h = (block && block.history) || [];
        if (!h.length) { return block && block.now ? block.now.price : null; }
        for (var i = 0; i < h.length; i++) { if (h[i].from <= day && (!h[i].to || h[i].to >= day)) { return +h[i].price; } }
        return +h[h.length - 1].price;
    }
    function first(p) { return (p && (p.first_name || String(p.name || '').split(' ')[0])) || 'The pilot'; }
    /* a receipt photographed a little askew, the same each time */
    function rot(id) { return (((+id || 0) % 5) - 2.2).toFixed(1) + 'deg'; }
}

/* ═════════════════════════════════════════ THE OFFICE ═════════════════════════════════════════ */
app.controller('McFuelOilController', McFuelOilController);
McFuelOilController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$document', '$window', '$sce', 'ToastService', 'McClub', 'McRoles', 'McFmt', 'McFleet', 'McFuelData', 'McFuelKit', 'TaDocFull'];
function McFuelOilController($scope, $state, $stateParams, $timeout, $document, $window, $sce, ToastService, McClub, McRoles, McFmt, McFleet, McFuelData, McFuelKit, TaDocFull) {
    // the club: where the person holds Ops, else (accounting staff check receipts too — 21 Nov 2026, Q18 a) where they hold Accounting
    var vm = this, K = McFuelKit, club = McClub.id('ops');
    if (!McClub.holds(club, 'ops') && McClub.holds(McClub.id('accounting'), 'accounting')) { club = McClub.id('accounting'); }
    // the page bar's tag says the area the person works it from: Ops, or Accounting for someone who holds only that (21 Nov 2026)
    vm.area = function () { return !McClub.holds(club, 'ops') && McClub.holds(club, 'accounting') ? 'accounting' : 'ops'; };
    var D_ASK = 'I can’t read the total or the receipt number. Please photograph the whole receipt, flat and in good light.';
    vm.K = K;
    vm.F = McFmt;
    vm.club = club;
    var allState = !!($state.current.data && $state.current.data.lubTab === 'all');     // /fuel_oil/all (today's "Lubricant receipts")
    vm.tab = allState || $stateParams.tab === 'all' ? 'all' : 'check';
    vm.who = [
        ['manager', '<b>Check every fuel and oil record</b>: correct the quantity, the price or the currency, add the seller’s receipt number, approve or decline, ask for a clearer photo. They also set the rules: whether the club pays back in full or only up to its home price, and the amount above which a claim is flagged.'],
        ['superadmin', 'The same as admins.', 'part'],
        ['ops', 'Check every record the same way. They can read the rules but not change them.', 'part'],
        ['accounts', 'Check every record the same way: they reconcile the money. They can read the rules but not change them.', 'part'],
        ['member', 'File fuel or oil when they book in, or from the aircraft’s page; claim it back with a photo; see their own and what was decided. They can delete one of theirs while it waits.', 'part'],
        ['instructor', 'File like any member. They can’t open this page.', 'no'],
        ['staff', 'ToAviate staff can do everything here.', 'part']
    ];
    vm.loading = true;
    vm.err = null;
    vm.ready = true;
    vm.rules = null;
    vm.counts = {};
    vm.Q = { flag: [], rest: [], wait: [], all: [], list: [] };
    vm.sel = null;          // the receipt on the desk
    vm.open = false;        // phone: the receipt is open over the list
    vm.n = { ok: 0, no: 0, ask: 0 };
    vm.ed = null;           // what the office has typed for the selected receipt
    vm.calc = null;         // "What approving does" for vm.ed (the server's preview)
    vm.does = [];
    vm.stamp = null;
    vm.anim = '';
    vm.sure = false;
    vm.fe = {};             // field errors on the desk
    vm.rvNote = null;
    vm.bulkAsk = false;
    vm.dlg = null;
    vm.photos = {};         // id → { state: 'loading' | 'ready' | 'none', url, full }
    vm.cur = { club: 'GBP', list: [] };
    vm.recentCur = ['GBP', 'EUR', 'USD'];
    vm.ac = {};

    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    vm.phone = !!(mq && mq.matches);
    function onMq() { $scope.$applyAsync(function () { vm.phone = !!(mq && mq.matches); if (!vm.phone) { vm.open = false; if (!vm.sel) { pickFirst(); } } }); }
    if (mq) { if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    McRoles.load(club);
    McClub.load();
    McFuelData.currencies(club).then(function (c) { vm.cur = c; });
    McFleet.list(club).then(function (rows) { (rows || []).forEach(function (a) { vm.ac[a.reg] = { c: a.c, type: a.type, model: a.model }; }); });
    vm.acOf = function (reg) { return vm.ac[reg] || {}; };

    function today() { return (vm.rules && vm.rules.today) || McFmt.today(); }
    function syncUrl() {
        var rec = vm.tab === 'check' && vm.sel && (vm.phone ? vm.open : true) ? vm.sel.id : (vm.tab === 'all' && vm.all.openId ? vm.all.openId : null);
        $state.go('.', allState ? { receipt: rec } : { tab: vm.tab === 'all' ? 'all' : null, receipt: rec }, { notify: false, location: 'replace' });
    }
    vm.goTab = function (t) {
        if (vm.stamp) { return; }
        if (allState && t === 'check') { $state.go('dashboard.v2.mc_fuel_oil', { tab: null, receipt: null }); return; }
        vm.tab = t; vm.open = false; vm.sure = false; vm.bulkAsk = false;
        if (t === 'all' && !vm.all.loaded) { loadAll(false); }
        if (t === 'check') { load(true); }
        syncUrl();
    };

    /* ── the desk read ── */
    function refused(d) {
        if (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Checking fuel and oil is for the club’s Ops staff, Accounting staff, admins and super admins.' }; }
        if (d.error === 'NOT_FOUND') { return { icon: 'fa-question-circle', title: 'Club not found', text: 'Choose a club in the header and try again.' }; }
        return { icon: 'fa-wifi', title: 'Couldn’t load fuel and oil', text: d.message || 'Try again in a moment.', retry: true };
    }
    function decorate(r) {
        r._first = K.first(r.member);
        r._name = (r.member && r.member.name) || 'Someone';
        // who paid at the pump: the filer, or the student when the instructor answered "Who paid for it? Sam did"
        var fp = r.flight && r.flight.payer;
        r._payer = r.credit_to === 'payer' && fp && fp.user_id && r.member && +fp.user_id !== +r.member.user_id ? K.first(fp) : r._first;
        r._st = K.ST_OFFICE[r.status] || K.ST_OFFICE.check;
        r._pending = r.status === 'check' || r.status === 'waiting';
        r._rot = K.rot(r.id);
        return r;
    }
    function load(quiet, then) {
        if (!quiet) { vm.loading = true; }
        return McFuelData.desk(club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = refused(d || {}); return; }
            vm.err = null;
            vm.ready = d.ready !== false;
            vm.rules = d.rules || null;
            vm.clubInfo = d.club || {};
            vm.counts = d.counts || {};
            vm.unclaimed = d.unclaimed_ids || [];
            var q = d.queue || {};
            vm.Q = { flag: (q.flag || []).map(decorate), rest: (q.rest || []).map(decorate), wait: (q.wait || []).map(decorate) };
            vm.Q.all = vm.Q.flag.concat(vm.Q.rest);
            vm.Q.list = vm.Q.all.concat(vm.Q.wait);
            if (vm.Q.flag[0]) { vm.Q.flag[0]._head = 'flag'; }
            if (vm.Q.rest[0]) { vm.Q.rest[0]._head = 'rest'; }
            if (vm.Q.wait[0]) { vm.Q.wait[0]._head = 'wait'; }
            ruleLines();
            if (then) { then(); return; }
            var want = vm.sel ? vm.sel.id : (+$stateParams.receipt || 0);
            var keep = want ? byId(want) : null;
            if (keep) { select(keep, true, !!(+$stateParams.receipt && !vm.sel)); } else { vm.sel = null; pickFirst(); }
            if (+$stateParams.receipt && !keep && !vm.sel_tried) { vm.sel_tried = true; deepOther(+$stateParams.receipt); }
        });
    }
    vm.retry = function () { vm.err = null; load(false); };
    function byId(id) { for (var i = 0; i < vm.Q.list.length; i++) { if (+vm.Q.list[i].id === +id) { return vm.Q.list[i]; } } return null; }
    function pickFirst() { if (!vm.phone && vm.Q.all.length) { select(vm.Q.all[0], true); } }
    /* a deep link to a receipt that is no longer waiting: the All receipts tab with it open */
    function deepOther(id) {
        vm.tab = 'all'; vm.all.openId = id;
        loadAll(false);
    }
    load(false);

    vm.queueSum = function () { var n = vm.Q.all.length; return n ? McFmt.plural(n, 'receipt') : 'None'; };
    vm.doneN = function () { return vm.n.ok + vm.n.no; };
    vm.progress = function () { var d = vm.doneN(), t = vm.Q.all.length; return d ? Math.round(d / (d + t) * 100) : 0; };
    vm.qWhen = function (r) { return r.asked ? 'Asked ' + K.ago(r.asked.at, today()).toLowerCase() : K.ago(r.filed_at, today()); };
    vm.homeWords = function () {
        var R = vm.rules;
        if (!R || !R.home_price_on || !R.fuel || !R.fuel.now) { return 'Pays back in full'; }
        return 'Pays back up to ' + K.money(R.fuel.now.price) + ' a litre, inc. VAT';
    };
    /* the two lines at the foot of the queue (built once per read: html) */
    function ruleLines() {
        var R = vm.rules || {}, f = R.fuel || {}, o = R.oil || {}, s;
        if (R.home_price_on && f.now) {
            s = '<b>Paid back up to your home price, inc. VAT:</b> ' + K.money(f.now.price) + ' a litre of fuel since ' + McFmt.date(f.now.from)
                + (o.now ? ', ' + K.money(o.now.price) + ' a quart of oil' : '') + '.'
                + (f.next ? ' <b>Fuel becomes ' + K.money(f.next.price) + ' from ' + McFmt.day(f.next.from) + '.</b>' : '')
                + (o.next ? ' <b>Oil becomes ' + K.money(o.next.price) + ' from ' + McFmt.day(o.next.from) + '.</b>' : '')
                + ' Each receipt is held to the price on the day it was bought.';
        } else { s = '<b>Paid back in full</b>, whatever the pilot paid.'; }
        vm.ruleHome = $sce.trustAsHtml(s);
        var fl = R.flag || {};
        vm.ruleFlag = fl.on && fl.above > 0 ? 'A claim above ' + K.money(fl.above) + ', or bigger than its flight’s charge, comes to the top and you are emailed straight away.'
            : 'A claim bigger than its flight’s charge comes to the top. The amount rule is off.';
    }

    /* ── one receipt on the desk ── */
    function select(r, quiet, openIt) {
        if (vm.stamp) { return; }
        vm.sel = r; vm.sure = false; vm.fe = {}; vm.rvNote = null; vm.bulkAsk = false;
        vm.ed = { qty: K.num(r.quantity), price: r.price > 0 || r.claim ? (r.price != null ? (+r.price).toFixed(2) : '') : '', cur: r.currency || vm.cur.club || 'GBP',
            on: r.bought_on || (r.flight && r.flight.date) || String(r.filed_at || '').slice(0, 10), no: r.seller_receipt_number || '' };
        vm.calc = r.calc || null;
        build();
        vm.anim = 'pick'; $timeout(function () { if (vm.anim === 'pick') { vm.anim = ''; } }, 480);
        if (openIt) { vm.open = true; }
        if (r.photo) { photo(r); }
        if (!quiet) { syncUrl(); }
    }
    /* back to the top of the page. On phones the v2 page scrolls <body> (overflow-y: auto), so window.scrollTo alone moves
       nothing: reset all three scrollers, now and again once the next receipt has rendered. */
    function toTop() {
        function go() {
            if ($window.scrollTo) { $window.scrollTo(0, 0); }
            if (document.documentElement) { document.documentElement.scrollTop = 0; }
            if (document.body) { document.body.scrollTop = 0; }
        }
        go(); $timeout(go, 0, false);
    }
    vm.pick = function (r) { if (vm.stamp) { return; } select(r, false, true); if (vm.phone) { toTop(); } };
    vm.closeRv = function () { vm.open = false; vm.sure = false; syncUrl(); };
    vm.at = function () { return vm.sel ? vm.Q.list.indexOf(vm.sel) : -1; };
    vm.step = function (n) {
        var i = vm.at() + n;
        if (vm.stamp || i < 0 || i >= vm.Q.list.length) { return; }
        select(vm.Q.list[i], false, vm.open);
    };
    function photo(r, then) {
        var p = vm.photos[r.id];
        if (p && p.state !== 'none') { if (then && p.state === 'ready') { then(p); } return; }
        p = vm.photos[r.id] = { state: 'loading' };
        McFuelData.photo(club, r.id, 'full').then(function (d) {
            if (d && d.success && d.photo && d.photo.data_uri) { p.state = 'ready'; p.url = d.photo.data_uri; p.full = !!d.photo.full; if (then) { then(p); } }
            else { p.state = 'none'; }
        });
    }
    vm.photoOf = function (r) { return (r && vm.photos[r.id]) || { state: r && r.photo ? 'loading' : 'none' }; };
    vm.full = function (r) {
        if (!r) { return; }
        photo(r, function (p) {
            TaDocFull.open({ count: 1, at: function () { return { url: p.url, kind: 'image', title: 'Receipt · ' + r._name + ' · ' + K.item(r.item) + ' for ' + r.registration, name: 'receipt-' + r.id, ext: 'jpg' }; } });
        });
    };

    /* the figures the office can correct */
    function edValid() {
        var q = parseFloat(vm.ed.qty), p = parseFloat(vm.ed.price);
        return { q: q, p: p, qOk: q > 0, pOk: vm.sel && vm.sel.claim ? p > 0 : (vm.ed.price === '' || p >= 0) };
    }
    vm.changed = function (k) {
        var r = vm.sel, e = vm.ed, x = r && r.entered;
        if (!r || !e || !x) { return false; }
        if (k === 'qty') { var q = parseFloat(e.qty); return q > 0 && Math.abs(q - (+x.quantity || 0)) > 0.0001; }
        if (k === 'price') { var p = parseFloat(e.price); return (r.claim || e.price !== '') && ((p >= 0 && Math.abs((p || 0) - (+x.price || 0)) > 0.0001) || (e.cur || 'GBP') !== (x.currency || 'GBP')); }
        if (k === 'on') { return !!x.bought_on && e.on !== x.bought_on; }
        return false;
    };
    vm.putBack = function (k) {
        var x = vm.sel.entered;
        if (k === 'qty') { vm.ed.qty = K.num(x.quantity); }
        else if (k === 'on') { vm.ed.on = x.bought_on; }
        else { vm.ed.price = x.price != null && (x.price > 0 || vm.sel.claim) ? (+x.price).toFixed(2) : ''; vm.ed.cur = x.currency || 'GBP'; }
        vm.edited(k);
    };
    var calcTimer = null, calcSeq = 0;
    vm.calcBusy = false;
    vm.edited = function (k) {
        vm.sure = false; vm.rvNote = null;
        if (k && vm.fe[k]) { delete vm.fe[k]; }
        if (k === 'cur' && vm.fe.price) { delete vm.fe.price; }
        var v = edValid();
        if (!v.qOk || (vm.sel.claim && !v.pOk)) { vm.calcBusy = false; build(); return; }
        if (calcTimer) { $timeout.cancel(calcTimer); }
        vm.calcBusy = true;
        var r = vm.sel, seq = ++calcSeq;
        calcTimer = $timeout(function () {
            calcTimer = null;
            McFuelData.preview(club, r.id, body(false)).then(function (d) {
                if (seq !== calcSeq || vm.sel !== r) { return; }
                vm.calcBusy = false;
                if (d && d.success !== false) { vm.calc = d; vm.anim = 'calc'; $timeout(function () { if (vm.anim === 'calc') { vm.anim = ''; } }, 450); }
                // a refused figure: the last answer no longer describes what is typed, so "What approving does" goes blank
                else if (d && d.error === 'VALIDATION_ERROR' && d.field) { vm.calc = null; vm.fe[d.field === 'currency' ? 'price' : d.field === 'bought_on' ? 'on' : d.field === 'quantity' ? 'qty' : d.field] = d.message || 'Check this figure'; }
                else if (d && d.error === 'RATE_UNAVAILABLE') { vm.calc = null; vm.fe.price = d.message || 'The exchange rate isn’t available just now: try again in a few minutes.'; }
                build();
            });
        }, 250);
    };
    function body(approve) {
        var e = vm.ed, b = { quantity: parseFloat(e.qty), price: e.price === '' ? 0 : parseFloat(e.price), currency: e.cur, bought_on: e.on };
        if (approve) { b.seller_receipt_number = (e.no || '').trim(); b.expect_diff = vm.calc && vm.calc.money ? vm.calc.money.diff : 0; }
        return b;
    }
    /* "What approving does": the server's Calc in the mockup's words */
    function s(x) { return '<s>' + x + '</s><i class="fas fa-arrow-right"></i>'; }
    function build() {
        var r = vm.sel, c = vm.calc, v = vm.ed ? edValid() : {}, f = r ? K.esc(r._first) : '', pf = r ? K.esc(r._payer || r._first) : '', rows = [];
        if (!r) { vm.does = []; return; }
        var inv = (r.credited && r.credited.invoice && r.credited.invoice.invoice_number) || (r.flight && r.flight.invoice_number) || '';
        var ok = !!c && v.qOk && (!r.claim || v.pOk);
        if (r.claim) {
            rows.push(['fa-receipt', pf + ' paid', !ok ? '—' : c.changed && c.changed.price && r.entered && r.entered.paid != null && Math.abs(+r.entered.paid - c.paid) > 0.004 ? s(K.money(r.entered.paid)) + K.money(c.paid) : K.money(c.paid)]);
            var hp = c && c.home_price;
            rows.push(['fa-hand-holding-usd', 'The club pays back', !ok ? '—' : (Math.abs((+c.filed || 0) - c.pays_back) > 0.004 ? s(K.money(c.filed)) : '') + K.money(c.pays_back)
                + (c.capped && hp ? ' · ' + K.qn(c.quantity, r.item) + ' at ' + K.money(hp.price) + ', the home price on ' + McFmt.date(hp.day) : hp && hp.price ? ' · all of it' : '')]);
            if (ok && c.capped) { rows.push(['fa-user', pf + '’s own share', K.money(c.own_share) + ', the part above your home price']); }
            var m = (ok && c.money) || {}, to = K.esc((m.to && m.to.first_name) || r._first);
            rows.push(['fa-coins', 'Money', !v.pOk ? 'Add the price first' : !ok ? '—'
                : m.kind === 'invoice' ? to + ' is invoiced ' + K.money(m.amount) + ', the difference'
                : m.kind === 'credit' ? to + ' is credited ' + K.money(m.amount) + ((+c.had || 0) > 0 ? ' more' : ' on their account')
                : m.kind === 'at_book_in' ? 'Nothing now: ' + K.money(c.pays_back) + ' comes off the flight’s invoice when it is booked in'
                : (+c.had || 0) > 0 ? 'Nothing more: the credit' + (inv ? ' on <span class="ta-ref">' + K.esc(inv) + '</span>' : '') + ' stands' : 'None']);
        } else { rows.push(['fa-coins', 'Money', 'None: nothing was claimed']); }
        var rec = (ok && c.record) || null, it = K.item(r.item).toLowerCase();
        rows.push(['fa-plane', K.esc(r.registration) + '’s record', !v.qOk ? 'Add the quantity first' : rec && rec.changes ? s(K.qn(rec.from, r.item)) + K.qn(rec.to, r.item) + (rec.on_journey_log ? ' on the flight’s journey log' : '')
            : K.qn(r.entered ? r.entered.quantity : r.quantity, r.item) + ' of ' + it + ', as entered']);
        rows.push(['fa-envelope', 'Email', ok && c.email ? f + ' is told what was decided' : 'None: nothing changes for ' + f]);
        vm.does = rows.map(function (x) { return { ic: x[0], k: $sce.trustAsHtml(x[1]), v: $sce.trustAsHtml(x[2]) }; });
        vm.money = ok && c.money && c.money.kind !== 'none' && c.money.kind !== 'at_book_in' && Math.abs(+c.money.diff || 0) > 0.004;
        vm.label = !ok ? 'Approve' : (c.label || 'Approve');
        // the "are you sure" strip
        var mm = (ok && c.money) || {}, sure = '<b>' + K.esc(vm.label) + '?</b> ';
        if (mm.kind === 'invoice') { sure += 'A new invoice for ' + K.money(mm.amount) + ' goes on ' + f + '’s account. '; }
        if (mm.kind === 'credit') { sure += K.money(mm.amount) + ' goes on ' + f + '’s account as a credit. '; }
        if (rec && rec.changes) { sure += K.esc(r.registration) + '’s record changes to ' + K.qn(rec.to, r.item) + '. '; }
        if (ok && c.changed && c.changed.bought_on) { sure += 'The receipt is dated ' + McFmt.day(vm.ed.on) + '. '; }
        if (ok && c.email) { sure += f + ' is emailed. '; }
        vm.sureHtml = $sce.trustAsHtml(sure + 'It can’t be undone from here.');
        vm.calcOk = ok;
    }
    /* the line under the price: the exchange, and the home price (worked out by the server) */
    vm.fxLine = function () {
        var c = vm.calc, r = vm.sel;
        if (!c || !c.fx || !r) { return ''; }
        return K.money(c.price, c.fx.currency) + ' = ' + K.money(c.paid);
    };
    vm.fxSub = function () { var c = vm.calc; return c && c.fx ? 'at the rate on ' + McFmt.date(c.fx.at || (vm.sel && vm.sel.filed_at)) + ' (1 ' + c.fx.currency + ' = ' + K.money(c.fx.rate) + '). The club pays back in pounds.' : ''; };
    vm.rateCls = function () { var c = vm.calc; return !c || !vm.calcOk ? '' : c.capped ? 'lub-rate--over' : c.home_price && c.home_price.price && vm.sel.claim ? 'lub-rate--ok' : ''; };
    vm.rateIcon = function () { var c = vm.calc; return c && vm.calcOk && c.capped ? 'fa-level-up-alt' : c && vm.calcOk && c.home_price && c.home_price.price && vm.sel.claim ? 'fa-check' : 'fa-tag'; };
    vm.rateHtml = null;
    $scope.$watch(function () { return [vm.calc, vm.calcOk, vm.sel && vm.sel.id]; }, function () {
        var c = vm.calc, r = vm.sel;
        if (!c || !r || !vm.calcOk || !(+c.each > 0)) { vm.rateHtml = null; return; }
        var hp = c.home_price || {}, f = K.esc(r._payer || r._first), when = McFmt.day(c.bought_on || vm.ed.on), home = hp.price ? K.money(hp.price) + ' ' + K.per(r.item, true) + ' inc. VAT' : '';
        var out = '<b>' + K.money(c.each) + ' ' + K.per(r.item, true) + '.</b> ';
        out += !r.claim ? 'Nothing was claimed.' : !hp.price ? 'Your club pays back in full.' : c.capped ? 'Your home price on ' + when + ' was <b>' + home + '</b>, so ' + f + ' is paid back up to that: <b>' + K.money(c.pays_back) + '</b> of the ' + K.money(c.paid) + ' paid.'
            : 'At or under your home price on ' + when + ' (' + home + '): paid back in full.';
        if (hp.changed_since && r.claim && vm.rules && vm.rules[K.item(r.item).toLowerCase()] && vm.rules[K.item(r.item).toLowerCase()].now) {
            out += ' <span class="lub-rate__old">It became ' + K.money(hp.today) + ' on ' + McFmt.date(vm.rules[K.item(r.item).toLowerCase()].now.from) + ', after this was bought.</span>';
        }
        vm.rateHtml = $sce.trustAsHtml(out);
    }, true);
    vm.dateOpts = function () { return vm._dOpts || (vm._dOpts = { allowPast: true, max: today() }); };
    vm.flagWords = function (r) {
        if (!r || !r.flag) { return ''; }
        if (r.flag.kind === 'amount' && vm.rules && vm.rules.flag && vm.rules.flag.above > 0) { return 'Above the ' + K.money(vm.rules.flag.above) + ' your club looks at straight away.'; }
        if (r.flag.kind === 'over_flight') { return 'The claim is more than the flight’s own charge' + (r.flight && r.flight.charge ? ' (' + K.money(r.flight.charge) + ')' : '') + '.'; }
        return r.flag.words ? r.flag.words + '.' : 'Look at it before the others.';
    };
    vm.flightWords = function (fl) { if (!fl) { return ''; } var a = (fl.from && fl.from.name) || '', b = (fl.to && fl.to.name) || ''; return fl.local || !b || a === b ? (a ? a + ' local' : 'Local') : (a ? a + ' to ' + b : 'To ' + b); };
    vm.paidPill = function (r) { return r && r.claim && r.entered && (+r.pays_back || 0) < (+r.entered.paid || 0) - 0.004; };

    /* ── decide ── */
    function after(r, k, done) {
        // the stamp lands, the card leaves, the next one slides in (the desk is read again meanwhile)
        var at = vm.Q.list.indexOf(r);
        vm.stamp = { id: r.id, k: k }; vm.sure = false; vm.dlg = null;
        var fresh = null, timeUp = false;
        function apply() {
            if (!fresh || !timeUp) { return; }
            vm.stamp = null; vm.sel = null;
            var nx = vm.Q.all[Math.min(Math.max(at, 0), vm.Q.all.length - 1)] || null;
            if (nx) { select(nx, false, vm.open); } else { vm.open = false; vm.ed = null; vm.calc = null; vm.does = []; syncUrl(); }
            if (done) { done(); }
            toTop();
        }
        load(true, function () { fresh = true; apply(); });
        $timeout(function () { timeUp = true; apply(); }, 900);
    }
    vm.approve = function () {
        var r = vm.sel, v = edValid();
        if (!r || vm.stamp || vm.busy) { return; }
        if (!v.qOk || !v.pOk) {
            vm.fe = {};
            if (!v.qOk) { vm.fe.qty = 'A quantity above 0'; }
            if (!v.pOk) { vm.fe.price = 'The price on the receipt, above 0'; }
            ToastService.warning('Check the figures first'); return;
        }
        // nothing worked out for these figures (the server refused them): keep its message on the field, decide nothing
        if (vm.calcBusy || !vm.calcOk) { return; }
        vm.fe = {};
        if (vm.calc.confirm && !vm.sure) { vm.sure = true; return; }
        vm.busy = true;
        McFuelData.approve(club, r.id, body(true)).then(function (d) {
            vm.busy = false;
            if (d && d.success) {
                var m = d.money || {}, to = (m.to && m.to.first_name) || r._first;
                vm.n.ok++;
                after(r, 'ok', function () {
                    ToastService.success(m.kind === 'invoice' ? 'Approved. ' + to + ' is invoiced ' + K.money(m.amount) + '.' : m.kind === 'credit' ? 'Approved. ' + to + ' is credited ' + K.money(m.amount) + '.'
                        : m.kind === 'at_book_in' ? 'Approved. The book-in credits ' + K.money(vm.calc ? vm.calc.pays_back : 0) + '.' : 'Approved');
                });
                return;
            }
            refusal(d || {}, r);
        });
    };
    function refusal(d, r) {
        ToastService.handledInline();
        vm.sure = false;
        if (d.error === 'AMOUNT_CHANGED' && d.preview) { vm.calc = d.preview; build(); vm.rvNote = { tone: 'warn', ic: 'fa-sync-alt', t: 'The amount changed while you were looking.', s: 'Check “What approving does”, then approve again.' }; return; }
        if (d.error === 'ALREADY_DECIDED') { ToastService.warning('Already decided', 'Someone else has just decided this receipt.'); load(true); return; }
        if (d.error === 'ALREADY_ASKED') { ToastService.warning('Already asked', 'The pilot has already been asked for a clearer photo.'); load(true); return; }
        if (d.error === 'VALIDATION_ERROR' && d.field) { var k = { quantity: 'qty', price: 'price', currency: 'price', bought_on: 'on', seller_receipt_number: 'no' }[d.field] || d.field; vm.fe[k] = d.message || 'Check this figure'; return; }
        if (d.error === 'RATE_UNAVAILABLE') { vm.fe.price = d.message || 'The exchange rate isn’t available just now: try again in a few minutes.'; return; }
        if (d.error === 'IN_PROGRESS') { vm.rvNote = { tone: 'info', ic: 'fa-user-clock', t: 'Someone else is deciding this one.', s: 'Wait a moment, then look again.' }; return; }
        if (d.error === 'NOT_AVAILABLE') { vm.rvNote = { tone: 'bad', ic: 'fa-times-circle', t: 'Not set up yet.', s: d.message || 'Checking fuel and oil can’t be saved on this server yet.' }; return; }
        vm.rvNote = { tone: 'bad', ic: 'fa-times-circle', t: 'Not saved.', s: d.message || 'Nothing was decided. Try again.' };
    }

    /* Decline: a reason the pilot reads, and two switches that say what each does */
    vm.openDecline = function () {
        var r = vm.sel;
        if (!r || vm.stamp) { return; }
        var had = r.credited && (+r.credited.amount || 0) > 0 ? +r.credited.amount : 0;
        vm.dc = { why: '', back: had > 0, off: false, err: false, had: had, onFlight: !!(r.flight && r.flight.booked_in) };
        vm.dlg = 'decline';
        dcFx();
        $timeout(function () { var el = document.getElementById('lub-why'); if (el) { el.focus(); } }, 60);
    };
    function dcFx() {
        var r = vm.sel, D = vm.dc, f = K.esc(r._first), inv = r.credited && r.credited.invoice ? r.credited.invoice.invoice_number : (r.flight && r.flight.invoice_number) || '';
        D.backSub = D.back ? f + ' is invoiced ' + K.money(D.had) + ': it was credited' + (inv ? ' on ' + inv : '') + (r.flight ? ' at book-in.' : '.') : f + ' keeps the ' + K.money(D.had) + ' that was credited' + (inv ? ' on ' + inv : '') + '.';
        D.offSub = D.off ? 'The flight’s journey log loses this ' + K.item(r.item).toLowerCase() + '. Only do this if it never went in.' : 'The ' + K.item(r.item).toLowerCase() + ' stays on the journey log: it went into the aircraft, whoever pays.';
        D.fx = [['fa-times-circle', 'no', 'The receipt is marked <b>Declined</b>, with your name and the reason.']]
            .concat(r.claim && !D.had ? [['fa-coins', 'quiet', 'Nothing was credited for it, so no money moves.']] : [])
            .concat([['fa-envelope', 'quiet', f + ' gets an email with the reason' + (D.had && D.back ? ' and the invoice' : '') + '.']]);
    }
    vm.dcChanged = function () { if (vm.dc.why && vm.dc.why.trim().length >= 3) { vm.dc.err = false; } dcFx(); };
    vm.declineGo = function () {
        var r = vm.sel, D = vm.dc;
        if (!D || D.busy) { return; }
        var why = (D.why || '').trim();
        if (why.length < 3) { D.err = 'Say why: ' + r._first + ' reads this in the email'; return; }
        D.busy = true;
        McFuelData.decline(club, r.id, { reason: why, take_back: D.had > 0 ? !!D.back : false, off_record: D.onFlight ? !!D.off : false }).then(function (d) {
            D.busy = false;
            if (d && d.success) {
                var m = d.money || {};
                vm.n.no++;
                after(r, 'no', function () { ToastService.success('Declined. ' + r._first + ' is told why' + (m.kind === 'invoice' ? ' and invoiced ' + K.money(m.amount) : '') + '.'); });
                return;
            }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR') { D.err = d.message || 'Say why the receipt is declined (3 to 400 characters).'; return; }
            vm.dlg = null;
            refusal(d || {}, r);
        });
    };
    /* Ask for a clearer photo */
    vm.openAsk = function () {
        if (!vm.sel || vm.stamp) { return; }
        var f = K.esc(vm.sel._first);
        vm.ak = { msg: D_ASK, err: false, fx: [['fa-envelope', 'ok', '<b>' + f + ' gets an email</b> with your words and a link to add a new photo.'], ['fa-hourglass-half', 'quiet', 'The receipt moves to <b>Waiting for the pilot</b>. Nothing is decided and no money changes.'], ['fa-arrow-up', 'quiet', 'A new photo brings it back to the top of your list.']] };
        vm.dlg = 'ask';
    };
    vm.askGo = function () {
        var r = vm.sel, A = vm.ak, msg = (A.msg || '').trim();
        if (A.busy) { return; }
        if (msg.length < 3) { A.err = true; return; }
        A.busy = true;
        McFuelData.ask(club, r.id, { message: msg }).then(function (d) {
            A.busy = false;
            if (d && d.success) {
                vm.n.ask++;
                after(r, 'ask', function () { ToastService.success('Sent. It waits for ' + r._first + '’s new photo.'); });
                return;
            }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR') { A.err = true; return; }
            vm.dlg = null;
            refusal(d || {}, r);
        });
    };
    vm.closeDlg = function () { if ((vm.dc && vm.dc.busy) || (vm.ak && vm.ak.busy) || (vm.rl && vm.rl.busy)) { return; } vm.dlg = null; };

    /* "Approve the N with nothing claimed" */
    vm.bulkGo = function () {
        if (vm.bulkBusy) { return; }
        var ids = (vm.unclaimed || []).slice();
        vm.bulkBusy = true;
        McFuelData.approveUnclaimed(club, ids).then(function (d) {
            vm.bulkBusy = false; vm.bulkAsk = false;
            if (d && d.success) {
                var n = (d.approved || []).length;
                vm.n.ok += n;
                ToastService.success(McFmt.plural(n, 'record') + ' approved as entered. No money moved.', (d.skipped || []).length ? McFmt.plural(d.skipped.length, 'record') + ' had changed and stayed on the list.' : '');
                vm.sel = vm.sel && ids.indexOf(vm.sel.id) > -1 ? null : vm.sel;
                load(true);
                return;
            }
            ToastService.handledInline();
            ToastService.error('Not approved', (d && d.message) || 'Nothing was approved. Try again.');
        });
    };

    /* ── the rules (a dialog; admins and super admins save) ── */
    vm.openRules = function () {
        var R = vm.rules || {}, f = R.fuel || {}, o = R.oil || {}, fl = R.flag || {};
        vm.rl = { capOn: !!R.home_price_on, fuel: f.now ? (+f.now.price).toFixed(2) : '', oil: o.now ? (+o.now.price).toFixed(2) : '', day: today(),
            on: !!fl.on, amount: fl.above ? (+fl.above).toFixed(2) : '500.00', err: {}, edit: !!R.can_edit };
        vm.rlChanged();
        vm.dlg = 'rule';
    };
    vm.rlOpts = function () { return vm._rlOpts || (vm._rlOpts = { allowPast: true, min: McFmt.addDays(today(), -400), max: McFmt.addDays(today(), 366) }); };
    vm.rlChanged = function (k) {
        var L = vm.rl, R = vm.rules || {}, PF = R.fuel && R.fuel.now, PO = R.oil && R.oil.now, fuel = parseFloat(L.fuel), oil = parseFloat(L.oil), amt = parseFloat(L.amount), ch = [];
        if (k && L.err[k]) { delete L.err[k]; }
        var fCh = L.capOn && fuel > 0 && (!PF || Math.abs(fuel - PF.price) > 0.0001), oCh = L.capOn && oil > 0 && (!PO || Math.abs(oil - PO.price) > 0.0001);
        L.dated = fCh || oCh;
        var last = McFmt.day(L.day), first = McFmt.day(McFmt.addDays(L.day, 1));
        L.firstDay = first;
        if (L.capOn !== !!R.home_price_on) { ch.push(['Fuel and oil are paid back', R.home_price_on ? 'Up to the home price' : 'In full', L.capOn ? 'Up to the home price' : 'In full']); }
        if (fCh) {
            if (PF) { ch.push(['Fuel bought up to and including ' + last, '', 'Still ' + K.money(PF.price) + ' a litre']); }
            ch.push(['Fuel bought from ' + first, PF ? K.money(PF.price) + ' a litre' : 'None', K.money(fuel) + ' a litre']);
        }
        if (oCh) {
            if (PO) { ch.push(['Oil bought up to and including ' + last, '', 'Still ' + K.money(PO.price) + ' a quart']); }
            ch.push(['Oil bought from ' + first, PO ? K.money(PO.price) + ' a quart' : 'None', K.money(oil) + ' a quart']);
        }
        var fl = R.flag || {}, was = fl.on ? +fl.above : 0, now = L.on ? amt : 0;
        if ((!L.on || amt > 0) && Math.abs(now - was) > 0.004) { ch.push(['Flagged above', was ? K.money(was) : 'Off', L.on ? K.money(amt) : 'Off']); }
        if (ch.length && L.dated && L.day < today()) { ch.push(['Receipts not approved yet', '', 'Held to the price of the day they were bought']); ch.push(['Receipts already approved', '', 'Never changed']); }
        L.rows = ch;
        L.eg = L.capOn && fuel > 0 ? $sce.trustAsHtml('40 litres bought away at £2.35 a litre: <b>' + K.money(Math.min(94, K.r2(40 * fuel))) + '</b> of the £94.00 is paid back' + (fuel < 2.35 ? ', and ' + K.money(K.r2(94 - 40 * fuel)) + ' stays with the pilot.' : '.')) : null;
        var h = ((R.fuel && R.fuel.history) || []).slice(1);
        L.past = h.map(function (x) { return K.money(x.price) + ' a litre from ' + McFmt.date(x.from) + (x.to ? ' to ' + McFmt.date(x.to) : ''); }).join(' · ');
    };
    vm.rlCap = function (on) { vm.rl.capOn = on; vm.rl.err = {}; vm.rlChanged(); };
    vm.rlGo = function () {
        var L = vm.rl, R = vm.rules || {}, fuel = parseFloat(L.fuel), oil = parseFloat(L.oil), amt = parseFloat(L.amount), err = {};
        if (!L.edit || L.busy) { return; }
        if (L.on && !(amt > 0)) { err.amount = 'An amount above £0.00'; }
        if (L.capOn && !(fuel > 0)) { err.fuel = 'A price above £0.00'; }
        if (L.capOn && !(oil > 0)) { err.oil = 'A price above £0.00'; }
        L.err = err;
        if (Object.keys(err).length) { return; }
        var b = { home_price_on: !!L.capOn, flag_on: !!L.on, changed_on: L.day };
        if (L.on) { b.flag_above = amt; }
        if (L.capOn) {
            if (!R.fuel || !R.fuel.now || Math.abs(fuel - R.fuel.now.price) > 0.0001) { b.fuel = fuel; }
            if (!R.oil || !R.oil.now || Math.abs(oil - R.oil.now.price) > 0.0001) { b.oil = oil; }
        }
        L.busy = true;
        McFuelData.saveRules(club, b).then(function (d) {
            L.busy = false;
            if (d && d.success) {
                vm.dlg = null;
                var said = [], first = McFmt.day(McFmt.addDays(L.day, 1));
                if (b.fuel !== undefined) { said.push('fuel up to ' + K.money(b.fuel) + ' a litre from ' + first); }
                if (b.oil !== undefined) { said.push('oil up to ' + K.money(b.oil) + ' a quart from ' + first); }
                ToastService.success('Saved', !L.capOn ? 'Fuel and oil are paid back in full.' : said.length ? 'The club pays back ' + said.join(', ') + ', inc. VAT.' : 'The home prices stay as they were.');
                if (d.rules) { vm.rules = d.rules; ruleLines(); }
                load(true);
                if (vm.all.loaded) { loadAll(false); }
                return;
            }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR' && d.field) { L.err[d.field === 'flag_above' ? 'amount' : d.field === 'changed_on' ? 'day' : d.field] = d.message || 'Check this'; return; }
            L.err.all = (d && d.message) || 'The rules were not saved. Try again.';
        });
    };

    /* ── keys: A approve, D decline, ↑ ↓ the one before / the next (never while typing or with a dialog open) ── */
    function onKey(ev) {
        // Esc closes the open dialog, else the "are you sure" strip (the mockup's escape); a picker / date / lightbox first
        if ((ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27) && (vm.dlg || vm.sure) && !document.querySelector('.ta-docfull, .tadp-pop--open, .ta-combo--open')) {
            $scope.$evalAsync(function () { if (vm.dlg) { vm.closeDlg(); } else if (!vm.busy) { vm.sure = false; } });
            return;
        }
        if (ev.metaKey || ev.ctrlKey || ev.altKey || vm.tab !== 'check' || vm.phone) { return; }
        var t = ev.target, tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable) || vm.dlg || document.querySelector('.ta-dlg-scrim, .ta-docfull, .tadp-pop--open, .ta-combo--open')) { return; }
        var k = ev.key, act = null;
        if (k === 'a' || k === 'A') { act = function () { vm.approve(); }; }
        else if (k === 'd' || k === 'D') { act = function () { vm.openDecline(); }; }
        else if (k === 'ArrowDown') { act = function () { vm.step(1); }; }
        else if (k === 'ArrowUp') { act = function () { vm.step(-1); }; }
        if (act && vm.sel) { ev.preventDefault(); $scope.$apply(act); }
    }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document.off('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
    });

    /* ═════ All receipts (paged on the server) ═════ */
    vm.periods = [{ v: 'today', t: 'Today' }, { v: '7', t: 'Last 7 days' }, { v: '30', t: 'Last 30 days' }, { v: 'month', t: 'This month' }, { v: 'last', t: 'Last month' }, { v: 'all', t: 'All time' }];
    vm.all = { status: 'all', item: '', q: '', period: '30', rows: [], total: 0, counts: {}, totals: null, by: [], offset: 0, loaded: false, loading: false, openId: 0, thumbs: {} };
    vm.chips = [['all', 'All'], ['check', 'To check'], ['waiting', 'Waiting for the pilot'], ['ok', 'Approved'], ['no', 'Declined'], ['claims', 'Claims']];
    function range(key) {
        var t = today(), d = McFmt.pd(t);
        if (key === 'today') { return { from: t, to: t }; }
        if (key === '7') { return { from: McFmt.addDays(t, -6), to: t }; }
        if (key === '30') { return { from: McFmt.addDays(t, -29), to: t }; }
        if (key === 'month') { return { from: McFmt.ymd(new Date(d.getFullYear(), d.getMonth(), 1)), to: t }; }
        if (key === 'last') { return { from: McFmt.ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: McFmt.ymd(new Date(d.getFullYear(), d.getMonth(), 0)) }; }
        return { from: null, to: null };
    }
    vm.periodWord = function () { var p = vm.periods.filter(function (x) { return x.v === vm.all.period; })[0]; return p ? p.t : 'All time'; };
    var allSeq = 0, qTimer = null;
    function loadAll(append) {
        var A = vm.all, seq = ++allSeq, r = range(A.period);
        if (!append) { A.loading = true; A.offset = 0; } else { A.more = true; }
        McFuelData.receipts(club, { status: A.status, item: A.item, q: (A.q || '').trim(), from: r.from, to: r.to, limit: 50, offset: append ? A.rows.length : 0 }).then(function (d) {
            if (seq !== allSeq) { return; }
            A.loading = false; A.more = false; A.loaded = true;
            if (!d || d.success === false) { if (!append) { A.err = refused(d || {}); } ToastService.handledInline(); return; }
            A.err = null;
            var rows = (d.receipts || []).map(decorate);
            A.rows = append ? A.rows.concat(rows) : rows;
            A.total = +d.total || 0; A.counts = d.counts || {}; A.totals = d.totals || null; A.by = d.by_aircraft || [];
            A.maxOil = Math.max.apply(null, A.by.map(function (x) { return +x.oil || 0; }).concat([1]));
            tiles();
            if (A.openId && !append) {
                var hit = A.rows.filter(function (x) { return +x.id === +A.openId; })[0];
                if (hit) { thumb(hit); } else {
                    McFuelData.one(club, A.openId).then(function (o) { if (o && o.success && o.receipt) { var x = decorate(o.receipt); x._deep = true; A.rows.unshift(x); thumb(x); } else { A.openId = 0; } });
                }
            }
        });
    }
    vm.loadMore = function () { loadAll(true); };
    vm.setChip = function (k) { var A = vm.all; A.status = A.status === k && k !== 'all' ? 'all' : k; A.openId = 0; loadAll(false); syncUrl(); };
    vm.setType = function (it) { var A = vm.all; A.item = A.item === it ? '' : it; A.openId = 0; loadAll(false); syncUrl(); };
    vm.setPeriod = function (v) { vm.all.period = v || '30'; vm.all.openId = 0; loadAll(false); };
    vm.search = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { vm.all.openId = 0; loadAll(false); }, 300); };
    vm.reset = function () { var A = vm.all; A.status = 'all'; A.item = ''; A.q = ''; A.openId = 0; loadAll(false); };
    vm.showAllTime = function () { vm.all.period = 'all'; loadAll(false); };
    vm.chipShown = function (c) { var A = vm.all; return c[0] === 'all' || (A.counts && +A.counts[c[0]] > 0) || A.status === c[0]; };
    function tiles() {
        var T = vm.all.totals || {}, f = T.fuel || {}, o = T.oil || {}, p = T.paid_back || {}, cnt = function (x) { return McFmt.plural(+x.records || 0, 'record') + ((+x.declined || 0) ? ', ' + x.declined + ' declined left out' : ''); };
        vm.all.tiles = [
            { k: 'Fuel put in', icon: 'fa-gas-pump', v: K.num(f.quantity) + ' <small>litres</small>', s: cnt(f), act: 'type', av: 'Fuel', on: vm.all.item === 'Fuel' },
            { k: 'Oil put in', icon: 'fa-oil-can', v: K.num(o.quantity) + ' <small>quarts</small>', s: cnt(o), act: 'type', av: 'Oil', on: vm.all.item === 'Oil' },
            { k: 'Paid back to pilots', icon: 'fa-hand-holding-usd', v: K.money(p.amount || 0), s: McFmt.plural(+p.claims || 0, 'approved claim') + ((+p.own_share || 0) > 0.004 ? ', ' + K.money(p.own_share) + ' above the home price stayed with them' : ''), act: 'f', av: 'claims', on: vm.all.status === 'claims' },
            { k: 'Still to check', icon: 'fa-clipboard-check', v: String(+T.to_check || vm.Q.all.length || 0), s: (+T.to_check || vm.Q.all.length) ? 'Open the queue' : 'Nothing waiting', act: 'go', av: 'check' }
        ];
    }
    vm.tile = function (t) { if (t.act === 'type') { vm.setType(t.av); } else if (t.act === 'f') { vm.setChip(t.av); } else if (t.act === 'go') { vm.goTab('check'); } };
    vm.toggleRow = function (r) { var A = vm.all; A.openId = A.openId === r.id ? 0 : r.id; if (A.openId) { thumb(r); } syncUrl(); };
    function thumb(r) {
        var A = vm.all;
        if (!r.photo || A.thumbs[r.id]) { return; }
        var t = A.thumbs[r.id] = { state: 'loading' };
        McFuelData.photo(club, r.id, 'thumb').then(function (d) { if (d && d.success && d.photo && d.photo.data_uri) { t.state = 'ready'; t.url = d.photo.data_uri; } else { t.state = 'none'; } });
    }
    vm.checkNow = function (r) {
        if (allState) { $state.go('dashboard.v2.mc_fuel_oil', { tab: null, receipt: r.id }); return; }
        vm.tab = 'check';
        load(true, function () {
            var hit = byId(r.id);
            if (hit) { select(hit, false, true); } else { vm.sel = null; pickFirst(); }
            syncUrl();
        });
    };
    /* deciding your own claim is allowed and noted (owner, 21 Nov 2026, QUESTIONS.md Q19 b): the server's checked.note
       ("approved their own claim") goes beside who decided; mine(r) = 'filer' | 'paid_to' | '' for the receipt on the desk */
    var myId = +((($scope.$root.globals || {}).currentUser || {}).id || 0);
    vm.mine = function (r) {
        if (!r || !myId) { return ''; }
        if (r.member && +r.member.user_id === myId) { return 'filer'; }
        return r.claim && r.credited && r.credited.to && +r.credited.to.user_id === myId ? 'paid_to' : '';
    };
    function ownNote(ch) { return ch && ch.note ? ' <span data-e2e="lub-own-note">(' + K.esc(ch.note) + ')</span>' : ''; }
    vm.rowNote = function (r) {
        var ch = r.checked || {}, f = K.esc(r._first), by = ch.by ? (ch.by.name || ((ch.by.first_name || '') + ' ' + (ch.by.last_name || ''))) : '';
        if (r.status === 'declined') { return { tone: 'bad', ic: 'fa-times-circle', h: $sce.trustAsHtml('<b>Declined on ' + McFmt.date(ch.at) + '</b>' + (by ? ' by ' + K.esc(by) : '') + ownNote(ch) + (ch.reason ? ': “' + K.esc(ch.reason) + '”' : '.') + (r.clawback && r.clawback.amount ? ' ' + f + ' was invoiced ' + K.money(r.clawback.amount) + ' to take the credit back.' : '')) }; }
        if (r.status === 'approved' || r.status === 'corrected') {
            var a = r.amend && (+r.amend.amount || 0);
            return { tone: 'good', ic: 'fa-check-circle', h: $sce.trustAsHtml('<b>Approved on ' + McFmt.date(ch.at) + '</b>' + (by ? ' by ' + K.esc(by) : '') + ownNote(ch) + '.' + (a ? ' ' + f + ' was ' + (a < 0 ? 'invoiced ' + K.money(-a) : 'credited ' + K.money(a)) + ' for the difference.' : r.status === 'corrected' ? ' The figures were corrected.' : '')) };
        }
        if (r.status === 'waiting') { return { tone: 'info', ic: 'fa-camera', h: $sce.trustAsHtml('<b>Waiting for ' + f + '</b> to send a clearer photo' + (r.asked ? ', asked ' + K.ago(r.asked.at, today()).toLowerCase() : '') + '.') }; }
        return { tone: 'warn', ic: 'fa-hourglass-half', h: $sce.trustAsHtml('<b>Not checked yet.</b>' + (r.claim && r.credited && (+r.credited.amount || 0) > 0 ? ' ' + K.money(r.credited.amount) + ' was already credited' + (r.credited.invoice ? ' on ' + K.esc(r.credited.invoice.invoice_number) : '') + ' at book-in.' : '')) };
    };
    vm.paidBackK = function (r) { return r.status === 'approved' || r.status === 'corrected' ? 'Paid back' : r.status === 'declined' ? 'Was claimed' : 'To pay back'; };
    vm.paidBackV = function (r) {
        if (!r.claim) { return 'Nothing'; }
        var out = K.money(r.pays_back), it = K.item(r.item);
        if ((+r.pays_back || 0) < (+r.paid || 0) - 0.004 && r.home_price) { out += ' <small>of ' + K.money(r.paid) + ' paid: up to ' + K.money(r.home_price) + ' ' + K.per(it, true) + ' inc. VAT, the home price that day</small>'; }
        else if (r.currency && r.currency !== (vm.cur.club || 'GBP')) { out += ' <small>from ' + K.money(r.price, r.currency) + '</small>'; }
        return out;
    };
    vm.html = function (h) { return $sce.trustAsHtml(h || ''); };

    /* the flight and its invoice: Ops → Flights (v2 when built), Accounting → Invoices (only for those who open it) */
    vm.canInvoices = function () { return McRoles.can('accounting', club); };
    vm.goFlight = function (r) {
        var fl = r && r.flight;
        if (!fl) { return; }
        if ($state.get('dashboard.v2.mc_flights')) { $state.go('dashboard.v2.mc_flights', { day: fl.date, q: r.registration }); }
        else { $state.go('dashboard.manage_club.flights'); }
    };
    // opened on All receipts (?tab=all, or today's "Lubricant receipts" link): read the list straight away
    if (vm.tab === 'all') { loadAll(false); }
    vm.goInvoice = function (r) {
        var inv = (r.credited && r.credited.invoice) || (r.flight && r.flight.invoice_id ? { invoice_id: r.flight.invoice_id, invoice_number: r.flight.invoice_number } : null);
        if (!inv) { return; }
        $state.go('dashboard.v2.mc_invoices', { q: inv.invoice_number, open: inv.invoice_id, period: 'all' });
    };
}

/* ═════════════════════════════════════════ MY ACCOUNT › Fuel and oil claims ═════════════════════════════════════════ */
app.controller('McFuelClaimsController', McFuelClaimsController);
McFuelClaimsController.$inject = ['$scope', '$sce', 'ToastService', 'McFmt', 'McFuelData', 'McFuelKit', 'TaDocFull'];
function McFuelClaimsController($scope, $sce, ToastService, McFmt, McFuelData, McFuelKit, TaDocFull) {
    var vm = this, K = McFuelKit;
    vm.K = K;
    vm.loading = true;
    vm.err = null;
    vm.claims = [];
    vm.total = 0;
    vm.homes = [];
    vm.thumbs = {};
    vm.photos = {};
    function load(append) {
        if (!append) { vm.loading = true; } else { vm.moreBusy = true; }
        McFuelData.mine({ limit: 30, offset: append ? vm.claims.length : 0 }).then(function (d) {
            vm.loading = false; vm.moreBusy = false;
            if (!d || d.success === false) { if (!append) { vm.err = { title: 'Couldn’t load your claims', text: (d && d.message) || 'Try again in a moment.' }; } return; }
            vm.err = null;
            var rows = (d.claims || []).map(decorate);
            vm.claims = append ? vm.claims.concat(rows) : rows;
            vm.total = +d.total || vm.claims.length;
            vm.homes = (d.home_prices || []).map(function (h) {
                return $sce.trustAsHtml('<b>' + K.esc(h.club) + ' pays fuel and oil back up to its own price, VAT included:</b> ' + (h.fuel ? K.money(h.fuel, h.currency) + ' a litre of fuel' : '')
                    + (h.fuel && h.oil ? ' and ' : '') + (h.oil ? K.money(h.oil, h.currency) + ' a quart of oil' : '') + ' today. Each claim is held to the price on the day it was bought.');
            });
            rows.forEach(function (c) { if (c.photo) { thumb(c); } });
        });
    }
    vm.retry = function () { vm.err = null; load(false); };
    vm.more = function () { load(true); };
    load(false);

    function decorate(c) {
        var cur = c.currency || 'GBP', it = K.item(c.item), fl = c.flight || {};
        c._st = K.ST_MINE[c.status] || K.ST_MINE.wait;
        c._title = it + ' · ' + K.many(c.quantity, it);
        var where = fl.to && fl.to.name && !fl.local ? (fl.from && fl.from.name ? fl.from.name + ' to ' + fl.to.name : fl.to.name) : fl.from && fl.from.name ? fl.from.name : '';
        c._sub = 'Bought ' + McFmt.day(c.bought_on) + (where ? ' · ' + where : '') + (fl.invoice_number ? ' · on ' + fl.invoice_number : c.flight ? '' : c.flight_deleted ? ' · its flight was deleted' : ' · not on a flight');
        c._fx = c.price_currency && c.price_currency !== cur;
        c._paid = K.money(c.price, c.price_currency || cur) + (c._fx ? ' (' + K.money(c.paid, cur) + ')' : '');
        c._backK = c.status === 'ok' || c.status === 'fixed' || c.status === 'no' ? 'Paid back' : 'Coming back';
        c._over = (+c.pays_back || 0) < (+c.paid || 0) - 0.004;
        var each = (+c.quantity || 0) > 0 ? (+c.paid || 0) / (+c.quantity) : 0, club = K.esc(c.club || 'The club');
        // "Who paid for it? Sam did" (an instructor's book-in): the money is Sam's, so the words name Sam, not "you"
        var pb = c.paid_by && c.paid_by.first_name ? K.esc(c.paid_by.first_name) : null;
        // E5 (owner, 22 Nov 2026): a claim your instructor filed for fuel YOU paid for is on your page too (yours_as 'payer'):
        // you paid, they filed it and send any new photo
        var by = c.yours_as === 'payer' ? K.esc((c.filed_by && c.filed_by.first_name) || 'Your instructor') : null;
        if (by) { c._sub += ' · filed by ' + ((c.filed_by && c.filed_by.first_name) || 'your instructor'); }
        c._paidK = pb ? c.paid_by.first_name + ' paid' : 'You paid';
        c._rule = c.status !== 'no' && c.home_price ? $sce.trustAsHtml(c._over ? (pb ? pb + ' paid ' : 'You paid ') + K.money(each, cur) + ' ' + K.per(it, true) + '. ' + club + ' pays back up to <b>' + K.money(c.home_price, cur) + ' ' + K.per(it, true) + ' inc. VAT</b>, its own price on ' + McFmt.day(c.bought_on) + ', so ' + K.money(c.own_share, cur) + ' stayed with ' + (pb || 'you') + '.'
            : K.money(each, cur) + ' ' + K.per(it, true) + ', at or under ' + club + '’s own ' + K.money(c.home_price, cur) + ' inc. VAT that day: all of it.') : null;
        var cr = c.credited || {}, inv = (cr.invoice && cr.invoice.invoice_number) || fl.invoice_number || '';
        var w;
        if (c.status === 'wait') {
            w = cr.amount > 0 ? '<b>' + K.money(cr.amount, cur) + (cr.own_account ? ' was credited to your own account' : ' came off ' + (pb ? pb + '’s invoice ' : by ? 'your invoice ' : '') + K.esc(inv)) + (by ? ' when ' + by + ' booked the flight in.' : ' when you booked in.') + '</b> The club is checking the receipt. If a figure turns out different, the difference is invoiced or credited and you are told.'
                : '<b>The club is checking the receipt.</b> ' + (c.flight ? 'If a figure turns out different, the difference is invoiced or credited and you are told.' : 'What it pays back is credited to your account once it is approved.');
            c._note = { tone: 'info', ic: 'fa-hourglass-half', h: $sce.trustAsHtml(w) };
        } else if (c.status === 'ask') {
            c._note = { tone: 'warn', ic: 'fa-camera', h: $sce.trustAsHtml('<b>The club needs a clearer photo:</b> “' + K.esc(c.asked && c.asked.message) + '” ' + (by ? by + ' filed it, so ' + by + ' sends the new one. Nothing changes until then.' : 'Nothing changes until you send one.')) };
        } else if (c.status === 'fixed') {
            var e = c.entered || {}, am = c.amend || {}, d = +am.amount || 0;
            w = '<b>The club corrected it from the receipt:</b> ' + K.qn(c.quantity, it) + ' and ' + K.money(c.price, c.price_currency || cur) + ', not ' + K.qn(e.quantity, it) + ' and ' + K.money(e.price, e.currency || c.price_currency || cur) + '.';
            if (d < 0) { w += ' ' + K.money(e.pays_back, cur) + ' had come off ' + (pb ? pb + '’s' : 'your') + ' invoice, so <b>' + K.money(-d, cur) + ' was invoiced' + (pb ? ' to ' + pb : '') + '</b>' + (am.invoice ? ': ' + K.esc(am.invoice.invoice_number) : '') + '.'; }
            else if (d > 0) { w += ' <b>' + K.money(d, cur) + ' more was credited' + (pb ? ' to ' + pb : '') + '</b>' + (am.invoice ? ': ' + K.esc(am.invoice.invoice_number) : '') + '.'; }
            c._note = { tone: 'info', ic: 'fa-pen', h: $sce.trustAsHtml(w) };
        } else if (c.status === 'no') {
            var cb = c.clawback || {};
            w = '<b>Declined on ' + McFmt.date(c.decided_at) + ':</b> “' + K.esc(c.decline_reason) + '”';
            if (cb.amount > 0) { w += ' The ' + K.money(cb.amount, cur) + ' that came off ' + (pb ? pb + '’s invoice ' : '') + K.esc(inv) + ' was invoiced back' + (pb ? ' to ' + pb : '') + (cb.invoice ? ': ' + K.esc(cb.invoice.invoice_number) : '') + '.'; }
            c._note = { tone: 'bad', ic: 'fa-times-circle', h: $sce.trustAsHtml(w) };
        } else {
            c._note = { tone: 'good', ic: 'fa-check-circle', h: $sce.trustAsHtml('<b>Approved on ' + McFmt.date(c.decided_at) + '.</b> Nothing more to do.') };
        }
        return c;
    }
    function thumb(c) {
        if (vm.thumbs[c.id]) { return; }
        var t = vm.thumbs[c.id] = { state: 'loading' };
        McFuelData.minePhoto(c.id, 'thumb').then(function (d) { if (d && d.success && d.photo && d.photo.data_uri) { t.state = 'ready'; t.url = d.photo.data_uri; } else { t.state = 'none'; } });
    }
    vm.full = function (c) {
        var show = function (url) { TaDocFull.open({ count: 1, at: function () { return { url: url, kind: 'image', title: 'Your receipt · ' + K.item(c.item) + ' for ' + c.registration, name: 'receipt-' + c.id, ext: 'jpg' }; } }); };
        if (vm.photos[c.id]) { show(vm.photos[c.id]); return; }
        McFuelData.minePhoto(c.id, 'full').then(function (d) { if (d && d.success && d.photo && d.photo.data_uri) { vm.photos[c.id] = d.photo.data_uri; show(d.photo.data_uri); } else { ToastService.warning('Couldn’t open the receipt', 'Try again in a moment.'); } });
    };
    /* "Add a new photo" (answers the club's request) */
    vm.newPhotoFile = function (c, file) {
        if (!file || c._busy) { return; }
        c._busy = true; c._err = null;
        McFuelData.upload(file).then(function (u) {
            if (!u.ok) { c._busy = false; c._err = 'The photo didn’t upload. Try again.'; return; }
            return McFuelData.mineNewPhoto(c.id, u.path).then(function (d) {
                c._busy = false;
                if (d && d.success && d.receipt) {
                    var x = decorate(d.receipt), i = vm.claims.indexOf(c);
                    if (i > -1) { vm.claims[i] = x; }
                    delete vm.thumbs[x.id]; delete vm.photos[x.id];
                    if (x.photo) { thumb(x); }
                    ToastService.success('Sent', 'The club will look at it again.');
                    return;
                }
                ToastService.handledInline();
                c._err = d && d.error === 'ALREADY_DECIDED' ? 'The club has already decided this claim.' : d && d.error === 'INVALID_UPLOAD' ? (d.message || 'That photo couldn’t be read. Try another.') : (d && d.message) || 'The photo wasn’t sent. Try again.';
            });
        });
    };
}

/* ═════════════════════════════════════════ THE PILOT'S SIDE (hot-file directives) ═════════════════════════════════════════ */

/* <bkr-uplift club-id pls-id plane-id day payer-id payer-name me mode on-filed on-cancel form>
   One uplift: Fuel / Oil, quantity, price + currency (the shared picker), Bought on (the date on the receipt, starting as the
   flight's day), Claim it back (+ a photo), "Who paid for it?" when the person booking in is not the flight's payer, and the
   limit as you type (POST lubricant_receipts/v2/preview — the server's sum). Files with POST lubricant_receipts/v2/file.
   mode 'card' = the book-in's panel (Cancel / Add fuel), 'dialog' = the aircraft page's dialog body + foot (plane = the aircraft
   page's row: the new uplift is put on top of its list; closing = the host's "discard?" strip is showing, so the foot hides).
   `form` (optional) = an object the host's "discard what you've written?" reads (qty, price, reimb, file, item). */
app.directive('bkrUplift', bkrUpliftDirective);
bkrUpliftDirective.$inject = [];
function bkrUpliftDirective() {
    return {
        restrict: 'E',
        scope: { clubId: '=', plsId: '=?', planeId: '=?', day: '=?', payerId: '=?', payerName: '=?', me: '=?', mode: '@', form: '=?', closing: '=?', plane: '=?', onFiled: '&?', onCancel: '&?' },
        templateUrl: 'views/v2/mc_fuel/_uplift.html',
        controller: 'BkrUpliftController',
        controllerAs: 'up',
        bindToController: true
    };
}
app.controller('BkrUpliftController', BkrUpliftController);
BkrUpliftController.$inject = ['$scope', '$timeout', '$sce', '$window', 'ToastService', 'McFmt', 'McFuelData', 'McFuelKit', 'TaDocFull'];
function BkrUpliftController($scope, $timeout, $sce, $window, ToastService, McFmt, McFuelData, McFuelKit, TaDocFull) {
    var up = this, K = McFuelKit, objUrl = null;
    up.K = K;
    up.f = up.form || {};
    var f = up.f;
    f.item = f.item === 'Oil' ? 'Oil' : 'Fuel';
    f.qty = f.qty == null ? '' : f.qty;
    f.price = f.price == null ? '' : f.price;
    f.reimb = !!f.reimb;
    f.file = f.file || null;
    f.on = f.on || dayStr(up.day) || McFmt.today();
    f.by = f.by || 'me';
    up.err = {};
    up.cur = { club: 'GBP', list: [] };
    up.recentCur = ['GBP', 'EUR', 'USD'];
    up.rules = null;
    up.calc = null;
    up.busy = false;
    up.dOpts = { allowPast: true, min: McFmt.addDays(McFmt.today(), -365), max: McFmt.today() };
    function dayStr(d) { return d ? String(d).slice(0, 10) : ''; }
    McFuelData.currencies(up.clubId).then(function (c) { up.cur = c; if (!f.cur) { f.cur = c.club || 'GBP'; } });
    McFuelData.rulesFor(up.clubId).then(function (d) { if (d && d.success) { up.rules = d; } });
    /* "Who paid for it?": whenever the person booking in is not the one who pays for the flight (never on the aircraft page) */
    up.notMine = function () { return !!(+up.plsId > 0 && +up.payerId > 0 && +up.me > 0 && +up.payerId !== +up.me); };
    up.askWho = function () { return !!(f.reimb && up.notMine()); };
    up.payerFirst = function () { return String(up.payerName || 'the payer').split(' ')[0]; };
    up.club = function () { return (up.rules && up.rules.club) || 'The club'; };
    up.clubTitle = function () { var c = up.rules && up.rules.club; return angular.isObject(c) ? (c.title || 'The club') : (c || 'The club'); };
    up.homeOn = function (it) { var R = up.rules; if (!R || !R.home_price_on) { return null; } return K.priceOn(R[it === 'Oil' ? 'oil' : 'fuel'], f.on); };

    /* the limit as you type */
    var seq = 0, timer = null;
    up.changed = function (k) {
        if (k && up.err[k]) { delete up.err[k]; }
        if (k === 'cur' && up.err.price) { delete up.err.price; }
        var q = parseFloat(String(f.qty).replace(/,/g, '')), p = parseFloat(String(f.price).replace(/,/g, ''));
        if (!(q > 0 && p > 0)) { up.calc = null; seq++; return; }
        if (timer) { $timeout.cancel(timer); }
        var s = ++seq;
        timer = $timeout(function () {
            timer = null;
            McFuelData.pilotPreview({ club_id: up.clubId, item: f.item, quantity: q, price: p, currency: f.cur || up.cur.club, bought_on: f.on }).then(function (d) {
                if (s !== seq) { return; }
                if (d && d.success && d.ok) { up.calc = d; delete up.err.rate; }
                else if (d && d.error === 'RATE_UNAVAILABLE') { up.calc = null; up.err.price = d.message || 'The exchange rate isn’t available just now: try again in a few minutes.'; }
                else { up.calc = null; }
            });
        }, 250);
    };
    up.setItem = function (it) { f.item = it; up.changed('item'); };
    up.setBy = function (b) { f.by = b; };
    up.toggleClaim = function () { up.err = {}; up.changed(); };
    up.dayPicked = function () { up.changed('on'); };
    $scope.$watch(function () { return f.on; }, function (n, o) { if (n !== o) { up.changed('on'); } });
    $scope.$watch(function () { return f.cur; }, function (n, o) { if (n !== o && o) { up.changed('cur'); } });

    /* the words of the box: "You get back £90.80 of the £94.00 you paid" */
    up.limit = function () {
        var c = up.calc;
        if (!c || !f.reimb) { return null; }
        var it = f.item, per = K.per(it, true), cur = c.club_currency || up.cur.club || 'GBP', club = K.esc(up.clubTitle());
        var fx = c.fx ? K.money(parseFloat(f.price), f.cur) + ' is ' + K.money(c.paid, cur) + ' at today’s rate. ' : '';
        var hp = c.home_price, line;
        if (!c.home_price_on || !hp) { line = fx + 'Your club pays back what you paid.'; }
        else if (c.capped) { line = fx + 'You paid <b>' + K.money(c.each, cur) + ' ' + per + '</b>. ' + club + ' pays back up to <b>' + K.money(hp, cur) + ' ' + per + ' inc. VAT</b>, its own price on ' + McFmt.day(c.bought_on || f.on) + '. <b>' + K.money(c.own_share, cur) + ' stays with you.</b>'; }
        else { line = fx + 'You paid <b>' + K.money(c.each, cur) + ' ' + per + '</b>, at or under ' + club + '’s own ' + K.money(hp, cur) + ' inc. VAT on ' + McFmt.day(c.bought_on || f.on) + ': all of it comes back.'; }
        var hint;
        if (!(+up.plsId > 0)) { hint = 'Paid to your own account once the club approves the receipt.'; }
        else if (!up.askWho()) { hint = 'Taken off this flight’s invoice when you book in. The club then checks the receipt.'; }
        else if (f.by === 'payer') { hint = 'Taken off ' + K.esc(up.payerFirst()) + '’s invoice for this flight when you book in. The club then checks the receipt.'; }
        else { hint = 'Paid to your own account when you book in, not taken off ' + K.esc(up.payerFirst()) + '’s invoice. The club then checks the receipt.'; }
        return { over: !!c.capped, back: K.money(c.pays_back, cur), paid: K.money(c.paid, cur), line: $sce.trustAsHtml(line), hint: $sce.trustAsHtml(hint) };
    };
    /* before any figure: the club's rule in one line */
    up.ruleLine = function () {
        var R = up.rules, club = K.esc(up.clubTitle());
        if (!R) { return null; }
        if (!R.home_price_on) { return $sce.trustAsHtml('<b>' + club + ' pays back what you paid.</b> Add the quantity and the price.'); }
        var fu = K.priceOn(R.fuel, f.on), oi = K.priceOn(R.oil, f.on), cur = R.currency || 'GBP';
        return $sce.trustAsHtml('<b>' + club + ' pays back up to its own price, VAT included:</b> ' + (fu != null ? K.money(fu, cur) + ' a litre of fuel' : '') + (fu != null && oi != null ? ', ' : '') + (oi != null ? K.money(oi, cur) + ' a quart of oil' : '') + '. Add the quantity and the price and you’ll see what you get back.');
    };
    /* memoised so ng-bind-html sees the same object while the figures are the same */
    var lastKey = null, lastVal = null;
    up.box = function () {
        var k = JSON.stringify([up.calc, f.reimb, f.by, f.item, f.on, f.price, f.cur, up.rules && up.rules.home_price_on, up.payerId]);
        if (k !== lastKey) { lastKey = k; lastVal = up.limit(); }
        return lastVal;
    };
    var lastRuleKey = null, lastRule = null;
    up.rule = function () {
        var k = JSON.stringify([up.rules, f.on]);
        if (k !== lastRuleKey) { lastRuleKey = k; lastRule = up.ruleLine(); }
        return lastRule;
    };
    up.whoHint = function () { return f.by === 'payer' ? 'It comes off ' + up.payerFirst() + '’s invoice for this lesson.' : 'The money comes back to you, on your own account. ' + up.payerFirst() + '’s invoice for the lesson is not touched.'; };

    /* the receipt photo: shown once attached, full screen on a click */
    up.attach = attach;
    function attach(file) {
        if (!file) { return; }
        if (!/^image\//.test(file.type || '') && !/\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(file.name || '')) { up.err.photo = 'A photo of the receipt (a picture file)'; return; }
        if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) {} }
        f.file = file;
        objUrl = up.thumb = URL.createObjectURL(file);
        delete up.err.photo;
    }
    up.fullForm = function () { if (!up.thumb) { return; } var u = up.thumb; TaDocFull.open({ count: 1, actions: false, at: function () { return { url: u, kind: 'image', title: 'Your receipt' }; } }); };
    $scope.$on('$destroy', function () { if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) {} } if (timer) { $timeout.cancel(timer); } });

    /* Add fuel / Save */
    up.add = function () {
        if (up.busy) { return; }
        var q = parseFloat(String(f.qty).replace(/,/g, '')), p = parseFloat(String(f.price).replace(/,/g, '')), e = {};
        if (!(q > 0)) { e.qty = 'How much went in'; }
        if (f.reimb && !(p > 0)) { e.price = 'The total on the receipt, to claim it back'; }
        if (f.reimb && !f.file) { e.photo = 'Add a photo of the receipt to claim it back'; }
        if (!f.reimb && String(f.price).trim() !== '' && !(p >= 0)) { e.price = 'A price, or leave it empty'; }
        up.err = e;
        if (Object.keys(e).length) { ToastService.warning('A couple of things to fill in first'); return; }
        // fuel is kept to the pump's two decimal places (33.23 L); anything finer is rounded, never refused
        q = f.item === 'Oil' ? q : Math.round(q * 100) / 100;
        up.busy = true;     // the photo goes up first, so the write guard can't see this press: own flag
        McFuelData.upload(f.file).then(function (u) {
            if (!u.ok) { up.busy = false; up.err.photo = 'The photo didn’t upload. Try again.'; return; }
            var b = { club_id: up.clubId, item: f.item, quantity: q, price: p > 0 ? p : 0, currency: f.cur || up.cur.club || 'GBP', bought_on: f.on, reimbursement: f.reimb ? 1 : 0, image: u.path || '' };
            if (+up.plsId > 0) { b.plane_log_sheet_id = +up.plsId; } else { b.plane_id = +up.planeId; }
            if (f.reimb) { b.credit_to = up.askWho() ? (f.by === 'payer' ? 'payer' : 'filer') : (+up.plsId > 0 ? 'payer' : 'filer'); }
            return McFuelData.file(b).then(function (d) {
                up.busy = false;
                if (d && d.success && d.receipt) {
                    var back = f.reimb && up.calc ? up.calc.pays_back : (d.receipt.pays_back || 0);
                    ToastService.success(f.item + ' added' + (f.reimb && back ? ': ' + K.money(back, d.receipt.currency) + ' comes back' : ''), '', { confetti: false });
                    // the aircraft page's list (planes read rows): the new one on top, newest first
                    if (up.plane) {
                        var x = d.receipt, row = { id: x.id, item: K.item(x.item), quantity: x.quantity, created_at: x.filed_at, plane_log_sheet_id: null, image: '', invoice_number: null,
                            modified_quantity: null, approved: 0, reimbursement: f.reimb ? 1 : 0, user_id: up.me || null, bought_on: x.bought_on };
                        up.plane.receipts = [row].concat(up.plane.receipts || []);
                        up.plane._receipts = [row].concat(up.plane._receipts || []);
                    }
                    if (up.onFiled) { up.onFiled({ receipt: d.receipt }); }
                    return;
                }
                ToastService.handledInline();
                if (d && d.error === 'VALIDATION_ERROR' && d.field) { var k = { quantity: 'qty', image: 'photo', bought_on: 'on', currency: 'price' }[d.field] || d.field; up.err[k] = d.message || 'Check this'; return; }
                if (d && d.error === 'INVALID_UPLOAD') { up.err.photo = d.message || 'That photo couldn’t be read. Try another.'; return; }
                if (d && d.error === 'RATE_UNAVAILABLE') { up.err.price = d.message || 'The exchange rate isn’t available just now: try again in a few minutes.'; return; }
                up.err.all = (d && d.message) || 'The uplift was not saved. Try again.';
            });
        });
    };
    up.cancel = function () { if (up.onCancel) { up.onCancel(); } };
}

/* <bkr-fuel-card bk="vm"> — the v2 book-in's Fuel & oil card (the uplifts on this flight + the form). bk = the book-in's vm:
   bk.lubricant_receipts (GET lubricant_receipts/sheet/{pls} rows), bk.bookout (id, club_id, plane_id, flight_date, payer_id),
   bk.user.id, bk.bk_name(id), bk.delete_receipt(id) and bk.calculate_invoice_for_flight() (the quote again). */
app.directive('bkrFuelCard', bkrFuelCardDirective);
bkrFuelCardDirective.$inject = [];
function bkrFuelCardDirective() {
    return {
        restrict: 'E',
        scope: { bk: '=' },
        templateUrl: 'views/v2/mc_fuel/_bookin_card.html',
        controller: 'BkrFuelCardController',
        controllerAs: 'fc',
        bindToController: true
    };
}
app.controller('BkrFuelCardController', BkrFuelCardController);
BkrFuelCardController.$inject = ['$scope', '$timeout', '$sce', 'ToastService', 'McFuelData', 'McFuelKit', 'TaDocFull'];
function BkrFuelCardController($scope, $timeout, $sce, ToastService, McFuelData, McFuelKit, TaDocFull) {
    var fc = this, K = McFuelKit;
    fc.K = K;
    fc.form = null;
    fc.del = null;
    fc.rules = null;
    function b() { return (fc.bk && fc.bk.bookout) || {}; }
    fc.me = function () { return +(fc.bk && fc.bk.user && fc.bk.user.id) || 0; };
    fc.payerName = function () { var id = b().payer_id; return id && fc.bk.bk_name ? fc.bk.bk_name(id) : ''; };
    fc.mine = function () { return !(+b().payer_id > 0) || +b().payer_id === fc.me(); };
    $scope.$watch(function () { return b().club_id; }, function (c) { if (+c > 0) { McFuelData.rulesFor(c).then(function (d) { if (d && d.success) { fc.rules = d; } }); } });
    /* Q78 (b), owner 21 Nov 2026: the rail's "How a claim goes" (<bkr-how bk="vm">) shows only with a claim on the flight —
       one filed (bk.lubricant_receipts) or the one being typed here with "Claim it back" on (this flag, on the book-in's vm,
       as this card already keeps the flight's receipts there) */
    $scope.$watch(function () { return !!(fc.form && fc.form.reimb); }, function (v) { if (fc.bk) { fc.bk.bkr_claim_open = v; } });
    $scope.$on('$destroy', function () { if (fc.bk) { fc.bk.bkr_claim_open = false; } });
    fc.open = function () { fc.form = { item: 'Fuel', on: String(b().flight_date || '').slice(0, 10) }; fc.del = null; };
    fc.cancel = function () { fc.form = null; };
    fc.filed = function () {
        fc.form = null;
        McFuelData.sheetReceipts(b().id).then(function (rows) {
            if (rows) { fc.bk.lubricant_receipts = rows; }
            if (fc.bk.calculate_invoice_for_flight) { fc.bk.calculate_invoice_for_flight(); }
        });
    };
    /* one item: "£90.80 back of £94.00: … £3.20 stays with you. Taken off this flight's invoice." (memoised per row) */
    var memo = {};
    fc.item = function (r) {
        var k = JSON.stringify([r.id, r.quantity, r.price, r.currency, r.reimbursement, r.reimbursed_amount, r.paid_amount, r.home_price, r.credit_to, r.bought_on, r.approved, r.declined_claim, b().payer_id, fc.rules && fc.rules.club]);
        if (memo[r.id] && memo[r.id].k === k) { return memo[r.id].v; }
        var it = K.item(r.item), cur = r.reimbursed_currency || (fc.rules && fc.rules.currency) || 'GBP', claim = +r.reimbursement === 1 && !+r.declined_claim;
        var paid = r.paid_amount != null && r.paid_amount !== '' ? +r.paid_amount : (String(r.currency || cur).toUpperCase() === cur ? +r.price || 0 : 0);
        var back = claim ? +r.reimbursed_amount || 0 : 0, q = +r.quantity || 0, own = K.r2(paid - back), over = claim && paid > 0 && back < paid - 0.004;
        var club = K.esc((fc.rules && (angular.isObject(fc.rules.club) ? fc.rules.club.title : fc.rules.club)) || 'The club'), toInv = String(r.credit_to || 'payer') !== 'filer';
        var who = !fc.mine() && !toInv ? 'you' : fc.mine() ? 'you' : K.esc(String(fc.payerName() || 'the payer').split(' ')[0]);
        var v = {
            t: it + ' · ' + K.many(q, it),
            s: ((+r.price || 0) > 0 ? 'Paid ' + K.money(r.price, r.currency || cur) + (String(r.currency || cur).toUpperCase() !== cur && paid ? ' (' + K.money(paid, cur) + ')' : '') + (q > 0 && paid > 0 ? ' · ' + K.money(paid / q, cur) + ' ' + K.per(it, true) : '') : 'No price given')
                + (r.bought_on ? ' · bought ' + K.dayOn(r.bought_on) : '') + (r.image ? ' · receipt attached' : ''),
            claim: claim, over: over,
            back: claim ? $sce.trustAsHtml('<b>' + K.money(back, cur) + ' back' + (over ? ' of ' + K.money(paid, cur) : '') + '</b>' + (over && r.home_price ? ': ' + club + ' pays back up to ' + K.money(r.home_price, cur) + ' ' + K.per(it, true) + ' inc. VAT. ' + K.money(own, cur) + ' stays with ' + who + '.' : r.home_price ? ', all of it.' : '.')
                + ' ' + (toInv ? 'Taken off ' + (fc.mine() ? 'this flight’s invoice.' : K.esc(String(fc.payerName() || 'the payer').split(' ')[0]) + '’s invoice.') : 'Paid to your own account, not ' + K.esc(String(fc.payerName() || 'the payer').split(' ')[0]) + '’s invoice.')) : null,
            pill: +r.declined_claim ? ['bad', 'Claim declined', 'fa-times-circle'] : +r.reimbursement !== 1 ? ['muted', 'Not claimed', ''] : +r.approved === 1 ? ['good', 'Claim approved', 'fa-check'] : +r.approved === 2 ? ['bad', 'Claim declined', 'fa-times-circle'] : ['pend', 'The club checks the receipt after you book in', 'fa-hourglass-half'],
            canDel: +r.approved === 0 || r.approved == null
        };
        memo[r.id] = { k: k, v: v };
        return v;
    };
    /* two-step delete: the second press within 0.4 s of arming is a double click, not a "yes" */
    var armedAt = 0;
    fc.remove = function (r) {
        var now = Date.now();
        if (fc.del === r.id) {
            if (now - armedAt < 400 || fc.delBusy) { return; }
            fc.del = null; fc.delBusy = r.id;
            var p = fc.bk.delete_receipt ? fc.bk.delete_receipt(r.id) : null;
            if (p && p.then) { p.then(function () { fc.delBusy = null; ToastService.success('Deleted'); }, function () { fc.delBusy = null; }); } else { fc.delBusy = null; }
            return;
        }
        fc.del = r.id; armedAt = now;
        $timeout(function () { if (fc.del === r.id) { fc.del = null; } }, 3500);
    };
    fc.see = function (r) {
        var show = function (url) { TaDocFull.open({ count: 1, at: function () { return { url: url, kind: 'image', title: 'Your receipt · ' + K.item(r.item), name: 'receipt-' + r.id, ext: 'jpg' }; } }); };
        McFuelData.minePhoto(r.id, 'full').then(function (d) {
            if (d && d.success && d.photo) { show(d.photo.data_uri); return; }
            // not the filer (an admin booking in): the office's read, when they open it
            McFuelData.photo(b().club_id, r.id, 'full').then(function (o) { if (o && o.success && o.photo) { show(o.photo.data_uri); } else { ToastService.handledInline(); ToastService.warning('Only the person who filed it can open this receipt.'); } });
        });
    };
}

/* <bkr-filer-note bk="vm"> — the Charges card: a claim the person booking in paid for themselves comes back on their own
   account, not on the payer's invoice (quote.claims_to_filer, fuel-be.md §5) */
app.directive('bkrFilerNote', bkrFilerNoteDirective);
bkrFilerNoteDirective.$inject = ['$sce', 'McFuelKit'];
function bkrFilerNoteDirective($sce, McFuelKit) {
    return {
        restrict: 'E',
        scope: { bk: '=' },
        template: '<div class="ta-note ta-note--good bkr-filer" ng-if="n" data-e2e="bkr-filer"><i class="fas fa-hand-holding-usd"></i><div ng-bind-html="n"></div></div>',
        link: function (scope) {
            var K = McFuelKit;
            scope.$watch(function () { var q = scope.bk && scope.bk.quote; return q && q.complete ? JSON.stringify(q.claims_to_filer || []) + '|' + (scope.bk.bookout && scope.bk.bookout.payer_id) : ''; }, function (k) {
                var q = scope.bk && scope.bk.quote, list = (q && q.complete && q.claims_to_filer) || [];
                if (!k || !list.length) { scope.n = null; return; }
                var me = +(scope.bk.user && scope.bk.user.id) || 0, cur = q.currency || 'GBP', payer = scope.bk.bk_name ? String(scope.bk.bk_name(scope.bk.bookout.payer_id) || '').split(' ')[0] : '';
                var mine = list.filter(function (x) { return +x.user_id === me; }), sum = mine.reduce(function (n, x) { return n + (+x.amount || 0); }, 0);
                var out = '';
                if (mine.length) { out = '<b>' + K.money(sum, cur) + ' comes back to you</b>, ' + K.esc(String(scope.bk.user.first_name || (mine[0].name || '').split(' ')[0] || '')) + ', on your own account, for the ' + (mine.every(function (x) { return K.item(x.item) === 'Oil'; }) ? 'oil' : 'fuel') + ' you paid for.' + (payer ? ' It is not on ' + K.esc(payer) + '’s invoice.' : ''); }
                list.filter(function (x) { return +x.user_id !== me; }).forEach(function (x) { out += (out ? ' ' : '') + '<b>' + K.money(x.amount, cur) + ' goes back to ' + K.esc(x.name || 'the person who paid') + '</b>, on their own account.' + (payer ? ' It is not on ' + K.esc(payer) + '’s invoice.' : ''); });
                scope.n = $sce.trustAsHtml(out);
            });
        }
    };
}

/* <bkr-how bk="vm"> — the book-in rail's "How a claim goes": the three moments. Q78 (b), owner 21 Nov 2026: drawn ONLY when a
   fuel or oil claim is on the flight — a receipt filed with "Claim it back" (bk.lubricant_receipts, reimbursement = 1, whether
   entered on this book-in or attached before) or the form open with "Claim it back" on (bk.bkr_claim_open, set by
   <bkr-fuel-card>). Without `bk` it shows as before. */
app.directive('bkrHow', bkrHowDirective);
bkrHowDirective.$inject = [];
function bkrHowDirective() {
    return {
        restrict: 'E',
        scope: { bk: '=?' },
        link: function (scope, el, attrs) {
            scope.show = function () {
                if (!attrs.bk) { return true; }
                var bk = scope.bk;
                if (!bk) { return false; }
                if (bk.bkr_claim_open) { return true; }
                return (bk.lubricant_receipts || []).some(function (r) { return +r.reimbursement === 1; });
            };
        },
        template: '<div class="ta-card bkr-how ta-desk-only" aria-label="How a claim goes" ng-if="show()" data-e2e="bkr-how"><div class="ta-card__hd"><span class="ta-card__icon"><i class="fas fa-hand-holding-usd"></i></span><div class="ta-card__ttl"><h3>How a claim goes</h3><p>From the pump to your account</p></div></div>' +
            '<span class="bkr-rule"><i class="fas fa-camera"></i><span><b>Now:</b> add what went in, the price and a photo of the receipt.</span></span>' +
            '<span class="bkr-rule"><i class="fas fa-file-invoice-dollar"></i><span><b>When you book in:</b> what the club pays back comes off the invoice straight away.</span></span>' +
            '<span class="bkr-rule"><i class="fas fa-clipboard-check"></i><span><b>Afterwards:</b> the club checks the receipt. If a figure was wrong, the difference is invoiced or credited, and you are told.</span></span></div>'
    };
}

/* <input type="file" bkr-file="up.attach(file)"> — hands the chosen file to the page (and empties the input, so the same file
   can be chosen again); <label bkr-drop="up.attach(file)"> — a file dropped on it */
app.directive('bkrFile', bkrFileDirective);
bkrFileDirective.$inject = ['$parse'];
function bkrFileDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.bkrFile);
            element.on('change', function () {
                var file = element[0].files && element[0].files[0];
                if (file) { scope.$apply(function () { fn(scope, { file: file }); }); }
                element[0].value = '';
            });
        }
    };
}
app.directive('bkrDrop', bkrDropDirective);
bkrDropDirective.$inject = ['$parse'];
function bkrDropDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.bkrDrop);
            element.on('dragover', function (e) { e.preventDefault(); element.addClass('bkr-drop--over'); });
            element.on('dragleave', function () { element.removeClass('bkr-drop--over'); });
            element.on('drop', function (e) {
                e.preventDefault(); element.removeClass('bkr-drop--over');
                var dt = e.dataTransfer || (e.originalEvent && e.originalEvent.dataTransfer), file = dt && dt.files && dt.files[0];
                if (file) { scope.$apply(function () { fn(scope, { file: file }); }); }
            });
        }
    };
}
