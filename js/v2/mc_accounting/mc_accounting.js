/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Accounting: The books · Export · Codes · Xero / QuickBooks · package `accounting` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/accounting.html (+ accounting-world.js, accounting-notes.js). Contract (every read and write is a
   v2 route under /api/v1/manage_club/v2/accounting/{club}/…): mockups/v2-build/manage-club/accounting-be.md (+ accounting-fix.md).
   Report: mockups/v2-build/manage-club/accounting-fe.md.

   ONE page, four tabs (the mockup's four pages), state dashboard.v2.mc_accounting
     /manage_club/accounting?tab&month&key&from&to&sage&late&refs&code&state&realmId      (v1 dashboard.manage_club.accounting_export)
       tab    books (default) · export · codes · link             month  YYYY-MM (the books / export period)
       key    30 · q · y (Other dates)  ·  from + to (any two dates)                  sage  ask · fifty · online (the Sage pages)
       late   YYYY-MM (Export → the late entries of a closed month) · refs (Codes → scroll to Customer references)
       code / state / realmId   the way back from Xero / QuickBooks' sign-in (the redirect URI is this page: DEPLOY_MC_ACCOUNTING.md)
   Who: every read answers `can` = { read, fees, export, close, codes, run, connect, staff } (server-side, McAccess): accounting
   staff (super admins, admins, an `accounting` grant, ToAviate staff: owner 21 Nov 2026, Q2) run the books; connecting is the
   super_admin area (club super admins and ToAviate staff, Q24). Only what is true is drawn; a quiet .mc-rule line says who can.
   Views views/v2/mc_accounting/ (accounting.html + one partial per tab + _dialogs.html), styles css/v2/mc-accounting.css (acx-).
   No native <select>, alert, confirm or prompt: pickers are <mc-pick>, dates <ta-date-picker>, every confirmation is a dialog.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_accounting', {
        url: '/manage_club/accounting?tab&month&key&from&to&sage&late&refs&code&state&realmId',
        templateUrl: 'views/v2/mc_accounting/accounting.html',
        controller: 'McAccountingController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'accounting' }
    });
    DesignRoutesProvider.map('dashboard.manage_club.accounting_export', 'dashboard.v2.mc_accounting');
}]);

/* ═════════════ McAccountingV2Data — the package's API (accounting-be.md). Every call resolves: the body, or
   { success: false, error, message } when the request failed. ═════════════ */
app.factory('McAccountingV2Data', McAccountingV2Data);
McAccountingV2Data.$inject = ['$http'];
function McAccountingV2Data($http) {
    function base(club) { return '/api/v1/manage_club/v2/accounting/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    return {
        books: function (club, p) { return get(club, '/books', p); },
        needs: function (club) { return get(club, '/needs'); },
        codes: function (club) { return get(club, '/codes'); },
        refs: function (club, p) { return get(club, '/refs', p); },
        preview: function (club, p) { return get(club, '/export/preview', p); },
        exports: function (club, p) { return get(club, '/exports', p); },
        file: function (club, exportId, fileId) { return get(club, '/exports/' + (+exportId || 0) + '/' + (+fileId || 0)); },
        connection: function (club) { return get(club, '/connection'); },
        log: function (club, p) { return get(club, '/connection/log', p); },
        make: function (club, body) { return post(club, '/export', body); },
        close: function (club, month) { return post(club, '/months/' + month + '/close'); },
        reopen: function (club, month, reason) { return post(club, '/months/' + month + '/reopen', { reason: reason }); },
        saveCodes: function (club, changes, recode) { return post(club, '/codes', { changes: changes, recode: !!recode }); },
        standard: function (club) { return post(club, '/codes/standard'); },
        genRefs: function (club, body) { return post(club, '/refs/generate', body); },
        chart: function (club, body) { return post(club, '/chart', body); },
        start: function (club, provider) { return post(club, '/connection/start', { provider: provider }); },
        callback: function (club, body) { return post(club, '/connection/callback', body); },
        finish: function (club, body) { return post(club, '/connection/finish', body); },
        settings: function (club, body) { return put(club, '/connection/settings', body); },
        pause: function (club, on) { return post(club, '/connection/' + (on ? 'pause' : 'resume')); },
        send: function (club) { return post(club, '/connection/send'); },
        retry: function (club, type, id) { return post(club, '/connection/retry/' + type + '-' + (+id || 0)); },
        disconnect: function (club) { return post(club, '/connection/disconnect', { sure: true }); }
    };
}

/* ═════════════ McAccountingWords — the mockup's words (accounting-world.js ACX.*), one place ═════════════ */
app.factory('McAccountingWords', McAccountingWords);
McAccountingWords.$inject = [];
function McAccountingWords() {
    var KINDS = [
        { k: 'hire', t: 'Aircraft hire', s: 'The aircraft’s time on every flight, and the per-flight surcharge', ic: 'fa-plane', own: 'Each aircraft' },
        { k: 'tuition', t: 'Instruction', s: 'The instructor’s time on lessons and supervised solos', ic: 'fa-chalkboard-teacher', own: 'Each instruction price' },
        { k: 'landing', t: 'Landing fees', s: 'Home landings, and fees passed on from other airfields', ic: 'fa-plane-arrival' },
        { k: 'touch', t: 'Touch and goes', s: 'Where the club charges for each one', ic: 'fa-sync-alt' },
        { k: 'membership', t: 'Memberships', s: 'Joining and renewals, every membership type', ic: 'fa-id-card', own: 'Each membership type' },
        { k: 'voucher', t: 'Voucher flights', s: 'Sold on your website, at the desk or by other sellers', ic: 'fa-gift', own: 'Each voucher flight' },
        { k: 'shop', t: 'Shop sales', s: 'Books, charts and kit sold at the desk', ic: 'fa-shopping-bag', own: 'Each shop item' },
        { k: 'rental', t: 'Equipment hire', s: 'Headsets and life jackets lent with a booking', ic: 'fa-headset', own: 'Each item' },
        { k: 'exam', t: 'Exams', s: 'Ground exams', ic: 'fa-graduation-cap' },
        { k: 'fee', t: 'Cancellation fees', s: 'No-show and late-cancellation fees', ic: 'fa-receipt' },
        { k: 'pkg', t: 'Packages', s: 'Hours bought ahead', ic: 'fa-box' },
        { k: 'other', t: 'Other income', s: 'A line raised by hand with no kind chosen', ic: 'fa-ellipsis-h' }
    ];
    var MONEY = [
        { k: 'dd', t: 'Direct debit', s: 'Collected by GoCardless', ic: 'fa-university' },
        { k: 'card', t: 'Card, online or saved', s: 'Taken by Stripe', ic: 'fa-credit-card' },
        { k: 'machine', t: 'Card machine', s: 'Taken by Stripe at the desk', ic: 'fa-cash-register' },
        { k: 'transfer', t: 'Bank transfer', s: 'Recorded by the office', ic: 'fa-exchange-alt' },
        { k: 'cash', t: 'Cash', s: 'Recorded by the office', ic: 'fa-coins' },
        { k: 'credit', t: 'Member credit', s: 'Money members have paid in ahead, until it is used', ic: 'fa-wallet' }
    ];
    var COSTS = [
        { k: 'feeStripe', t: 'Stripe fees', s: 'What Stripe takes from each card payment', ic: 'fa-credit-card' },
        { k: 'feeGc', t: 'GoCardless fees', s: 'What direct debits cost', ic: 'fa-university' },
        { k: 'feeApp', t: 'ToAviate fees', s: 'ToAviate’s share of each payment', ic: 'fa-paper-plane' },
        { k: 'fx', t: 'Exchange differences', s: 'When a member pays a direct debit in another currency', ic: 'fa-globe-europe' }
    ];
    var VATS = [
        { k: 'std', t: 'Standard rate', s: 'Any line with VAT on it', ic: 'fa-percentage' },
        { k: 'exempt', t: 'No VAT · exempt', s: 'Lines with no VAT, unless the kind says otherwise', ic: 'fa-percentage' },
        { k: 'zero', t: 'No VAT · zero rated', s: 'For a kind you mark as zero rated', ic: 'fa-percentage' }
    ];
    var CHART_TYPE = { bank: 'Bank and cash', owed: 'Owed to others', sales: 'Sales', cost: 'Costs', other: 'Other accounts' };
    /* EVERY word here about what Xero / QuickBooks call things is an ASSUMPTION to check (the mockup's decision 12) */
    var SYS = {
        xero: { k: 'xero', n: 'Xero', full: 'Xero', mark: 'X', org: 'organisation', track: 'tracking category', tracks: 'Xero allows two tracking categories on a line',
            draft: 'Draft', approved: 'Awaiting payment', lock: 'lock date' },
        quickbooks: { k: 'quickbooks', n: 'QuickBooks', full: 'QuickBooks', mark: 'QB', org: 'company', track: 'class', tracks: 'QuickBooks has classes and locations, on some plans only',
            draft: 'Not sent', approved: 'Open', lock: 'closing date' },
        sage: { k: 'sage', n: 'Sage', full: 'Sage Accounting', mark: 'S', org: 'business' }
    };
    var FMT = {
        sage: ['Sage 50', 'fa-file-csv', 'One file in Sage 50’s own import layout, for the program on an office computer.'],
        xero: ['Xero', 'fa-file-csv', 'Two files in Xero’s import columns: invoices, and money in.'],
        qb: ['QuickBooks', 'fa-file-csv', 'Two files in QuickBooks’ import columns: invoices, and payments.'],
        csv: ['Plain spreadsheet', 'fa-table', 'Every column spelt out, for a spreadsheet or any other system.']
    };
    var WHAT = {
        all: ['Everything for the books', 'fa-book', 'Invoices line by line, credit notes, money in and fees'],
        invoices: ['Invoices and credit notes', 'fa-file-invoice-dollar', 'What was charged, with codes and VAT'],
        payments: ['Money in and out', 'fa-coins', 'Payments, refunds, and what each cost'],
        customers: ['Customers', 'fa-address-book', 'Everyone on the books, with their reference']
    };
    var TYPE = { inv: ['Invoice', 'fa-file-invoice-dollar', ''], cn: ['Credit note', 'fa-undo-alt', 'ta-ic--good'], pay: ['Money in', 'fa-arrow-down', 'acx-ic--pay'],
        refund: ['Refund', 'fa-arrow-up', 'acx-ic--pay'], used: ['Credit used', 'fa-wallet', 'acx-ic--pay'] };
    var STATE_IC = { nocode: 'fa-hashtag', exported: 'fa-check', late: 'fa-history', not: 'fa-file-export', before: 'fa-history', rejected: 'fa-times-circle',
        sent: 'fa-check', off: 'fa-minus-circle', queued: 'fa-clock' };
    var MONTH_IC = { open: 'fa-pen', ready: 'fa-hourglass-end', closed: 'fa-lock', late: 'fa-lock', empty: 'fa-circle', none: 'fa-circle', future: 'fa-circle', custom: 'fa-calendar-alt' };
    var NOVAT = { exempt: 'Exempt', zero: 'Zero rated', none: 'Outside VAT' };
    var WHO = [
        ['superadmin', '<b>Everything here:</b> read the books with the fees, export them, close or reopen a month, change any code, and <b>connect or disconnect Xero or QuickBooks</b>. Connecting is theirs: it gives ToAviate the right to write into the club’s accounts.'],
        ['manager', 'Run the books day to day, as Accounting staff do: the fees, exports, closing and reopening a month, the codes, and the sending. Connecting or disconnecting is for super admins.', 'part'],
        ['accounts', 'Run the books day to day: everything a super admin does <b>except connect or disconnect</b>. They can pause the sending, send now, try a rejected entry again and choose what is sent. This is the role for whoever keeps the club’s books.', 'part'],
        ['ops', 'Don’t open these pages. They take payments in Ops → Take payment.', 'no'],
        ['member', 'Never see any of this. Their invoices are in My Account → Invoices.', 'no'],
        ['staff', 'ToAviate staff can do everything here, connecting an accounting system included.']
    ];
    function by(list) { var o = {}; list.forEach(function (x) { o[x.k] = x; }); return o; }
    return { KINDS: KINDS, KIND: by(KINDS), MONEY: MONEY, COSTS: COSTS, VATS: VATS, MONEYK: by(MONEY.concat(COSTS)), VATK: by(VATS), CHART_TYPE: CHART_TYPE, SYS: SYS,
        FMT: FMT, WHAT: WHAT, TYPE: TYPE, STATE_IC: STATE_IC, MONTH_IC: MONTH_IC, NOVAT: NOVAT, WHO: WHO };
}

/* <acx-code-field vm="vm" k="k:hire" ph="Uses 4000"> — one code: the field (or, read only, the code), what the chart calls it, and
   "choose from the chart". The template's root replaces the element, so it is the row's grid cell (as the mockup's markup). */
app.directive('acxCodeField', McAccountingCodeField);
McAccountingCodeField.$inject = [];
function McAccountingCodeField() {
    return {
        restrict: 'E',
        replace: true,
        scope: { vm: '=', k: '@', ph: '@' },
        template:
            '<span ng-class="vm.full() && vm.saveable(k) ? (\'acx-codef\' + (vm.isChanged(k) ? \' acx-codef--changed\' : \'\')) : \'acx-ro\'">' +
              '<span class="acx-code" ng-if="!(vm.full() && vm.saveable(k)) && vm.f[k]">{{ vm.f[k] }}</span>' +
              '<span class="acx-code acx-code--quiet" ng-if="!(vm.full() && vm.saveable(k)) && !vm.f[k] && ph">—</span>' +
              '<span class="acx-code acx-code--none" ng-if="!(vm.full() && vm.saveable(k)) && !vm.f[k] && !ph">None</span>' +
              '<input class="ta-input" ng-if="vm.full() && vm.saveable(k)" id="{{ vm.fieldId(k) }}" ng-model="vm.f[k]" ng-change="vm.cdChanged(k)" placeholder="{{ ph ? vm.phCode(ph) : \'Code\' }}" maxlength="50" autocomplete="off" inputmode="{{ k.charAt(0) === \'v\' ? \'text\' : \'numeric\' }}" aria-label="Code for {{ vm.label(k) }}">' +
              '<span ng-class="vm.full() && vm.saveable(k) ? \'acx-codef__nm\' : \'acx-ro__nm\'" class="{{ vm.nameTone(k, ph) }}">{{ vm.nameOf(k, ph) }}</span>' +
              '<span ng-if="vm.full() && vm.saveable(k) && !vm.canPick(k)"></span>' +
              '<button type="button" class="ta-ib" ng-if="vm.full() && vm.saveable(k) && vm.canPick(k)" ng-click="vm.pick(k)" title="{{ vm.pickTitle() }}" aria-label="Choose an account for {{ vm.label(k) }}" no-busy-guard><i class="fas fa-list-ul"></i></button>' +
            '</span>'
    };
}

/* <button class="ta-drop" acx-file="vm.fileRead(file)"> — choose or drop ONE text file (a chart of accounts CSV): it is read in the
   browser and handed over as { name, text }; nothing is uploaded */
app.directive('acxFile', McAccountingFileDrop);
McAccountingFileDrop.$inject = [];
function McAccountingFileDrop() {
    return {
        restrict: 'A',
        scope: { acxFile: '&' },
        link: function (scope, element) {
            var el = element[0];
            var input = document.createElement('input');
            input.type = 'file';
            input.accept = '.csv,.txt,text/csv,text/plain';
            input.className = 'acx-file';
            input.setAttribute('tabindex', '-1');
            input.setAttribute('aria-hidden', 'true');
            el.parentNode.insertBefore(input, el.nextSibling);
            function read(file) {
                if (!file) { return; }
                var r = new FileReader();
                r.onload = function () { scope.$apply(function () { scope.acxFile({ file: { name: file.name, text: String(r.result || ''), size: file.size } }); }); };
                r.onerror = function () { scope.$apply(function () { scope.acxFile({ file: { name: file.name, text: null, error: true } }); }); };
                r.readAsText(file);
            }
            function click() { input.value = ''; input.click(); }
            function change() { read(input.files && input.files[0]); }
            function over(ev) { ev.preventDefault(); el.classList.add('ta-drop--over'); }
            function leave() { el.classList.remove('ta-drop--over'); }
            function drop(ev) { ev.preventDefault(); leave(); read(ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]); }
            el.addEventListener('click', click);
            input.addEventListener('change', change);
            el.addEventListener('dragover', over);
            el.addEventListener('dragleave', leave);
            el.addEventListener('drop', drop);
            scope.$on('$destroy', function () {
                el.removeEventListener('click', click); input.removeEventListener('change', change);
                el.removeEventListener('dragover', over); el.removeEventListener('dragleave', leave); el.removeEventListener('drop', drop);
                if (input.parentNode) { input.parentNode.removeChild(input); }
            });
        }
    };
}

/* ═════════════ the page ═════════════ */
app.controller('McAccountingController', McAccountingController);
McAccountingController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', '$window', '$document', '$location', '$q',
    'McAccountingV2Data', 'McAccountingWords', 'McClub', 'McRoles', 'McFmt', 'McPick', 'ToastService'];
function McAccountingController($scope, $state, $stateParams, $timeout, $interval, $window, $document, $location, $q,
    Data, W, McClub, McRoles, McFmt, McPick, ToastService) {
    var vm = this;
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var TABS = ['books', 'export', 'codes', 'link'];
    var P = $stateParams;

    vm.W = W;
    vm.club = McClub.id('accounting');
    vm.clubTitle = McClub.title(vm.club) || 'the club';
    vm.tab = TABS.indexOf(P.tab) > -1 ? P.tab : 'books';
    vm.key = keyOf(P);
    vm.sage = ['ask', 'fifty', 'online'].indexOf(P.sage) > -1 ? P.sage : null;
    vm.ready = false;          // the first answers are in
    vm.err = null;             // the page could not load { title, text }
    vm.can = null;             // the server's `can` (from any read)
    vm.b = null; vm.B = null;  // the books answer, and what the page draws from it
    vm.months = null;          // the ribbon (from the books)
    vm.cd = null;              // the codes answer
    vm.conn = null;            // the connection answer
    vm.needs = undefined;      // "Needs you" (undefined = nothing drawn yet)
    vm.f = {};                 // every code field's value, by key (k: o: m: v: n: r:)
    vm.saved = {};             // the stored values, by key
    vm.ch = [];                // the changes not saved
    vm.dlg = null;             // which dialog is open
    vm.who = W.WHO;
    vm.view = 'code'; vm.codeOpen = null; vm.docOpen = null; vm.ledF = 'all'; vm.ledSt = null; vm.ledAll = false; vm.flash = null;
    vm.otherOpen = false;
    vm.phone = false;
    vm.kopen = null;
    vm.chartOpen = false;
    vm.logF = 'all'; vm.logAll = false; vm.log = null;
    vm.hist = null; vm.histOpen = null;
    vm.refs = null; vm.rq = '';
    vm.savedAt = 0;
    var stale = { books: false, hist: false, preview: false, log: false, refs: false };

    /* ── phone or computer (a few things are drawn differently) ── */
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); buildRibbon(); }); }
    if (mq) { vm.phone = mq.matches; if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    /* ═════════════ small helpers ═════════════ */
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function M(n) { return McFmt.money(n); }
    var plural = McFmt.plural;
    vm.M = M;
    function today() { return McFmt.today(); }
    function thisMonth() { return today().slice(0, 7); }
    function monthName(mk) { var p = String(mk).split('-'); return MONTHS[(+p[1] || 1) - 1] + ' ' + p[0]; }
    function monthWord(mk) { var p = String(mk).split('-'); return MONTHS[(+p[1] || 1) - 1]; }
    function monthShort(mk) { var p = String(mk).split('-'); return MON[(+p[1] || 1) - 1]; }
    function lastDay(mk) { var p = String(mk).split('-'); return new Date(+p[0], +p[1], 0).getDate(); }
    function addMonth(mk, n) { var p = String(mk).split('-'), d = new Date(+p[0], +p[1] - 1 + n, 1); return d.getFullYear() + '-' + McFmt.p2(d.getMonth() + 1); }
    /* "21 Oct to 20 Nov 2026" (the first year left out when it is the same) */
    function rangeWords(from, to) {
        var a = McFmt.pd(from), b = McFmt.pd(to);
        if (!a || !b) { return ''; }
        return a.getDate() + ' ' + MON[a.getMonth()] + (a.getFullYear() !== b.getFullYear() ? ' ' + a.getFullYear() : '') + ' to ' + b.getDate() + ' ' + MON[b.getMonth()] + ' ' + b.getFullYear();
    }
    function keyOf(p) {
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month || '')) { return 'm:' + p.month; }
        if (['30', 'q', 'y'].indexOf(String(p.key || '')) > -1) { return String(p.key); }
        if (/^\d{4}-\d{2}-\d{2}$/.test(p.from || '') && /^\d{4}-\d{2}-\d{2}$/.test(p.to || '') && p.from <= p.to) { return 'r:' + p.from + ':' + p.to; }
        return 'm:' + thisMonth();
    }
    function paramsOf(key) {
        if (/^m:/.test(key)) { return { month: key.slice(2) }; }
        if (/^r:/.test(key)) { var x = key.split(':'); return { from: x[1], to: x[2] }; }
        return { key: key };
    }
    function keyWords(key) {
        if (/^m:/.test(key)) { var mk = key.slice(2), now = mk === thisMonth(); return { label: monthName(mk), short: monthShort(mk), word: monthWord(mk), mk: mk, now: now }; }
        if (key === '30') { return { label: 'Last 30 days', custom: true }; }
        if (key === 'q') { return { label: 'This VAT quarter so far', custom: true }; }
        if (key === 'y') { return { label: 'This year so far', custom: true }; }
        var x = key.split(':');
        return { label: rangeWords(x[1], x[2]), custom: true, range: true };
    }
    vm.keyWords = keyWords;
    vm.dShort = function (d) { var x = McFmt.pd(d); return x ? x.getDate() + ' ' + MON[x.getMonth()] : ''; };
    function syncUrl() {
        var p = { tab: vm.tab === 'books' ? null : vm.tab, month: null, key: null, from: null, to: null, sage: vm.tab === 'link' ? vm.sage : null,
            late: vm.tab === 'export' && vm.ex && vm.ex.late ? vm.ex.late : null, refs: null, code: null, state: null, realmId: null };
        if (vm.tab === 'books') { angular.extend(p, paramsOf(vm.key)); }
        if (vm.tab === 'export' && vm.ex && !vm.ex.late) { angular.extend(p, paramsOf(vm.ex.key)); }
        $state.go('.', p, { notify: false, location: 'replace' });
    }
    function scrollTo(id, focusId) {
        $timeout(function () {
            var el = document.getElementById(id);
            if (el) {
                var reduce = $window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
            }
            if (focusId) { var f = document.getElementById(focusId); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } } }
        }, 140);
    }
    function flashOnce(k) { vm.flash = k; $timeout(function () { if (vm.flash === k) { vm.flash = null; } }, 1500); }
    function takeCan(r) { if (r && r.can) { vm.can = r.can; } }

    /* ── who may do what (the server's `can`; before it answers: nothing that writes is drawn) ── */
    vm.full = function () { return !!(vm.can && vm.can.export); };
    vm.sup = function () { return !!(vm.can && vm.can.connect); };
    vm.fees = function () { return !!(vm.can && vm.can.fees); };
    vm.setUp = function () { return !!((vm.cd && vm.cd.set_up) || (vm.b && vm.b.set_up)); };
    vm.vatOn = function () { var c = vm.b && vm.b.club; return c ? !!c.vat_registered : !!(vm.cd && vm.cd.vat_registered); };
    vm.vatRate = function () { var c = vm.b && vm.b.club; return (c && c.vat_rate) || (vm.cd && vm.cd.vat_rate) || 20; };
    vm.testMode = function () { return !!(vm.b && vm.b.club && vm.b.club.payment_mode === 'sandbox'); };

    /* ═════════════ the connection (Xero / QuickBooks) ═════════════ */
    vm.sys = null; vm.expired = false; vm.L = null; vm.pending = null;
    function shapeConn(c) {
        if (!c || c.success === false) { return; }
        takeCan(c);
        vm.conn = c;
        var row = c.connection;
        vm.sys = row && (row.status === 'connected' || row.status === 'expired') ? (W.SYS[row.provider] || null) : null;
        vm.expired = !!(row && row.status === 'expired');
        vm.pending = row && row.status === 'pending' ? row : null;
        vm.L = vm.sys ? angular.copy(row.settings || {}) : null;
        if (vm.L) { vm.L.send = vm.L.send || {}; vm.L.track = vm.L.track || ['none', 'none']; }
        buildLink();
    }
    function buildLink() {
        var c = vm.conn, row = c && c.connection;
        vm.Lk = null;
        if (!vm.sys || !row) { return; }
        var sy = vm.sys, st = row.state || {}, n = c.counts || {};
        var wire = st.k === 'bad' ? 'bad' : st.k === 'paused' ? 'paused' : st.k === 'idle' ? 'idle' : 'on';
        var tone = st.k === 'bad' ? 'bad' : st.k === 'paused' ? 'warn' : 'good';
        var tile = function (tn, icon, k, v, s, act, go) { var t = { tone: tn, icon: icon, k: k, v: v, s: s }; if (act && v) { t.act = act; t.go = go; } return t; };
        vm.Lk = {
            wire: wire, pill: { tone: tone, words: st.short || st.words, icon: st.k === 'bad' ? 'fa-unlink' : st.k === 'paused' ? 'fa-pause' : 'fa-check' },
            tenant: (row.tenant && row.tenant.name) || sy.n,
            tiles: [
                tile('good', 'fa-check', 'In ' + sy.n, n.sent || 0, 'Invoices, credit notes and payments it has taken'),
                tile('', 'fa-clock', 'Waiting', n.queued || 0, vm.expired ? 'Until someone signs in again' : row.paused_at ? 'Until sending is resumed' : vm.L.when === 'manual' ? 'Until you press Send now' : 'Goes with tonight’s run', 'queued', 'See ' + ((n.queued || 0) === 1 ? 'it' : 'them')),
                tile(n.rejected ? 'bad' : '', 'fa-times-circle', 'Rejected', n.rejected || 0, n.rejected ? sy.n + ' would not take ' + (n.rejected === 1 ? 'it' : 'them') : sy.n + ' has refused nothing', 'rejected', 'See ' + (n.rejected === 1 ? 'it' : 'them')),
                tile(n.nocode ? 'attn' : '', 'fa-hashtag', 'Needs a code', n.nocode || 0, n.nocode ? 'Held back until coded' : 'Every line has a code', 'nocode', 'Give a code')
            ],
            missing: c.missing_codes || [],
            tax: W.VATS.map(function (v) { return { t: v.t, code: vm.saved['v:' + v.k] || '', sys: (c.tax_map && c.tax_map[v.k]) || '—' }; })
        };
    }
    vm.linkTile = function (t) { if (t.act === 'nocode') { vm.goCodes(); } else { vm.setLogF(t.act); scrollTo('acx-log'); } };
    vm.whenWords = { nightly: 'Every night', live: 'As it happens', manual: 'Only by hand' };
    vm.whenLine = function () {
        if (!vm.L || !vm.sys) { return ''; }
        return vm.L.when === 'nightly' ? 'Every night at 02:00, for the day before. A flight corrected the same day reaches ' + vm.sys.n + ' once, already right.'
            : vm.L.when === 'live' ? 'Within a minute or two of each invoice or payment. A flight corrected later the same day arrives as an invoice and then a credit note.'
            : 'Only when someone presses Send now. Nothing leaves by itself.';
    };
    vm.linkLine = function () {
        var row = vm.conn && vm.conn.connection;
        if (!row || !vm.sys) { return ''; }
        if (vm.expired) {
            return '<b>' + esc(vm.sys.n) + ' signed ToAviate out' + (row.expired_at ? ' on ' + esc(McFmt.day(row.expired_at)) : '') + '</b>, which happens when access is taken away in ' + esc(vm.sys.n) +
                ' or has not been used for a long time. Nothing is lost: entries wait here and go as soon as a club super admin signs in again.';
        }
        var s = 'Since ' + esc(McFmt.date(row.connected_at)) + (row.connected_by && row.connected_by.name ? ', by ' + esc(row.connected_by.name) : '') + '. Entries dated from <b>' + esc(McFmt.date(row.start_date)) + '</b> are sent; earlier ones were exported by hand. ';
        if (row.paused_at) { return s + '<b>Paused since ' + esc(McFmt.day(row.paused_at)) + (row.paused_by && row.paused_by.name ? ' by ' + esc(row.paused_by.name) : '') + ':</b> everything waits, in order.'; }
        return s + (row.last_sent_at ? 'Last sent <b>' + (row.last_sent_at.slice(0, 10) === today() ? 'today' : esc(McFmt.day(row.last_sent_at))) + ' at ' + esc(McFmt.time(row.last_sent_at)) + '</b>' + (vm.L.when === 'nightly' ? '; next tonight at 02:00.' : '.') : 'Nothing has been sent yet' + (vm.L.when === 'nightly' ? ': the first entries go tonight at 02:00.' : '.'));
    };
    vm.providerReady = function (k) { var p = vm.conn && vm.conn.providers && vm.conn.providers[k]; return !!(p && p.set_up); };
    vm.trackOpts = [['none', 'Nothing'], ['aircraft', 'Aircraft'], ['instructor', 'Instructor'], ['kind', 'Kind of flying']];

    /* ═════════════ Needs you ═════════════ */
    function shapeNeeds(rows) {
        if (!angular.isArray(rows)) { return; }
        vm.needs = rows.map(function (n) {
            var id = String(n.id || ''), s = n.sub || '', go = 'Open', full = vm.full();
            if (n.amount != null && n.amount !== '') { s = M(n.amount) + (s ? ' · ' + s : ''); }
            if (/:signed_out/.test(id)) { go = vm.sup() ? 'Sign in again' : 'See it'; }
            else if (/:no_code/.test(id)) { go = full ? 'Give a code' : 'See it'; }
            else if (/:rejected/.test(id)) { go = 'See why'; }
            else if (/:close:/.test(id)) { go = full && n.can !== false ? 'Close it' : 'See it'; }
            else if (/:late:/.test(id)) { go = full ? 'Export it' : 'See it'; }
            else if (/:no_ref/.test(id)) { go = full ? 'Give them one' : 'See them'; }
            return { tone: n.tone, icon: n.icon, t: n.text, s: s, go: go, row: n };
        });
    }
    vm.needsOk = function () { return vm.sys ? 'Nothing is waiting: everything is in ' + vm.sys.n : 'Nothing is waiting for you'; };
    vm.needGo = function (item) {
        var n = item.row || {}, id = String(n.id || ''), p = n.params || {}, full = vm.full();
        if (/:signed_out/.test(id)) { vm.go('link'); return; }
        if (/:no_code/.test(id)) { vm.goCodes(); return; }
        if (/:rejected/.test(id)) { vm.goLog('rejected'); return; }
        if (/:close:/.test(id)) { var m = id.split(':').pop(); if (full && n.can !== false) { vm.closeAsk(m); } else { vm.setKey('m:' + m); vm.go('books'); } return; }
        if (/:late:/.test(id)) { var lm = id.split(':').pop(); if (full) { vm.exLate(lm); } else { vm.setKey('m:' + lm); vm.go('books'); } return; }
        if (/:no_ref/.test(id)) { vm.goRefs(); return; }
        if (p.tab) { vm.go(p.tab); }
    };
    function loadNeeds() { return Data.needs(vm.club).then(function (r) { if (r.success !== false) { shapeNeeds(r.needs || []); } }); }

    /* ═════════════ the tabs ═════════════ */
    function buildTabs() {
        var unc = 0, rej = 0;
        if (vm.cd && vm.cd.set_up) { (vm.cd.kinds || []).forEach(function (k) { if (!k.code) { unc++; } }); }
        if (vm.conn && vm.conn.counts) { rej = vm.conn.counts.rejected || 0; }
        vm.tabList = [
            { k: 'books', ic: 'fa-book', t: 'The books', n: 0 },
            { k: 'export', ic: 'fa-file-export', t: 'Export', n: 0 },
            { k: 'codes', ic: 'fa-hashtag', t: 'Codes', n: unc },
            { k: 'link', ic: 'fa-plug', t: vm.sys ? vm.sys.n : 'Connect', n: rej + (vm.expired ? 1 : 0) }
        ];
    }
    buildTabs();
    var BAR = {
        books: ['fa-book', 'The books', 'What was sold, what came in, and how far it has got'],
        export: ['fa-file-export', 'Export', 'A file for your accountant or your accounts system, and every one made so far'],
        codes: ['fa-hashtag', 'Accounting codes', 'Which account every sale, payment and fee goes to']
    };
    vm.barIcon = function () { return vm.tab === 'link' ? 'fa-plug' : BAR[vm.tab][0]; };
    vm.barTitle = function () { return vm.tab === 'link' ? (vm.sys ? vm.sys.full : 'Connect your accounts') : BAR[vm.tab][1]; };
    vm.barSub = function () {
        if (vm.tab !== 'link') { return BAR[vm.tab][2]; }
        return vm.sys ? 'What is sent to ' + vm.sys.n + ', when, and what came back' : 'Xero or QuickBooks: send the books straight there. Sage gets a file';
    };
    vm.go = function (tab, keepScroll) {
        if (TABS.indexOf(tab) < 0) { return; }
        vm.otherOpen = false;
        if (vm.dlg !== 'flying') { vm.dlg = null; }
        vm.tab = tab;
        if (tab !== 'link') { vm.sage = null; }
        syncUrl();
        enterTab();
        if (!keepScroll) { $window.scrollTo(0, 0); }
    };
    function enterTab() {
        vm.enter = true; $timeout(function () { vm.enter = false; }, 400);
        if (vm.tab === 'books' && (!vm.b || stale.books || vm.b._key !== vm.key)) { loadBooks(); }
        if (vm.tab === 'export') {
            if (!vm.ex) { vm.ex = exDefault(); }
            if (!vm.hist || stale.hist) { loadHist(); }
            if (vm.full() || !vm.can) { loadPreview(); }
            if (!vm.months) { loadBooks(true); }
        }
        if (vm.tab === 'codes') { if (!vm.refs || stale.refs) { loadRefs(true); } }
        if (vm.tab === 'link' && vm.sys && (!vm.log || stale.log)) { loadLog(); }
    }

    /* ═════════════ THE BOOKS ═════════════ */
    var booksSeq = 0;
    function loadBooks(quiet) {
        var my = ++booksSeq, key = vm.key;
        if (!quiet) { vm.bBusy = true; }
        return Data.books(vm.club, paramsOf(key)).then(function (r) {
            if (my !== booksSeq) { return r; }
            vm.bBusy = false;
            if (r.success === false) {
                if (!vm.b) { vm.bErr = r; }
                else { ToastService.error('The books didn’t load', r.message || 'Try again in a moment.'); ToastService.handledInline && ToastService.handledInline(); }
                return r;
            }
            vm.bErr = null;
            stale.books = false;
            takeCan(r);
            r._key = key;
            vm.b = r;
            vm.months = r.months || [];
            if (r.connection !== undefined && vm.conn) { /* the books carry the connection summary: keep the full read */ }
            if (r.needs) { shapeNeeds(r.needs); }
            shapeBooks();
            buildRibbon();
            buildTabs();
            return r;
        });
    }
    vm.reloadBooks = function () { vm.bErr = null; loadBooks(); };
    vm.setKey = function (key) {
        vm.otherOpen = false;
        if (key === vm.key && vm.b && vm.b._key === key) { return; }
        vm.key = key; vm.codeOpen = null; vm.docOpen = null; vm.ledSt = null; vm.ledAll = false;
        if (vm.tab === 'books') { syncUrl(); loadBooks(); vm.enter = true; $timeout(function () { vm.enter = false; }, 400); }
    };
    vm.month = function (mk) { vm.setKey('m:' + mk); if (vm.tab !== 'books') { vm.go('books'); } };
    function buildRibbon() {
        var list = (vm.months || []).map(function (m) {
            var s = m.state || {}, k = s.k || 'none';
            return { mk: m.month, n: m.label || monthShort(m.month), name: m.name || monthName(m.month), k: k, words: k === 'late' ? String(s.words || '').replace(/^Closed, /, '') : s.words,
                full: s.words, ic: W.MONTH_IC[k] || 'fa-circle' };
        });
        vm.ribbon = vm.phone ? list.slice().reverse() : list;
    }
    function periodOf(b) {
        var P = b.period || {}, st = P.state || { k: P.custom ? 'custom' : 'none', words: P.custom ? 'A range of dates' : '', tone: 'muted' };
        var R = { key: P.key, from: P.from, to: P.to, custom: !!P.custom, mk: P.month || null, st: st, closed: P.closed, history: P.history || [] };
        if (R.mk) {
            R.label = monthName(R.mk); R.short = monthShort(R.mk); R.word = monthWord(R.mk); R.now = R.mk === thisMonth();
            R.sub = R.now ? '1 to ' + (McFmt.pd(P.to) || new Date()).getDate() + ' ' + MON[(+R.mk.slice(5)) - 1] + ' ' + R.mk.slice(0, 4) + ', so far' : '1 to ' + lastDay(R.mk) + ' ' + R.word + ' ' + R.mk.slice(0, 4);
            R.full = R.mk + '-' + McFmt.p2(lastDay(R.mk));
        } else {
            R.label = keyWords(vm.key).label; R.sub = rangeWords(P.from, P.to);
        }
        R.pill = { tone: st.tone || 'muted', words: st.k === 'custom' ? 'A range of dates' : st.words, ic: W.MONTH_IC[st.k] || 'fa-circle' };
        var mo = R.word || '';
        var k = st.k;
        R.line = k === 'open' ? '<b>Open.</b> A flight or invoice dated in ' + esc(mo) + ' can still be corrected or voided, and these figures move with it. It can be closed once the month has ended.'
            : k === 'ready' ? '<b>It ended ' + plural(Math.abs(McFmt.daysFrom(R.full) || 0), 'day') + ' ago and is still open</b>, so its figures can still move. Closing fixes them: anything corrected later becomes a credit note in the month it is made.'
            : (k === 'closed' || k === 'late') && R.closed ? '<b>Closed on ' + esc(McFmt.day(R.closed.at)) + (R.closed.by && R.closed.by.name ? ' by ' + esc(R.closed.by.name) : '') + '.</b> Nothing dated in ' + esc(mo) + ' can change. A correction made since is a new entry in the month it was made.'
            : R.custom ? '<b>A range you chose.</b> Months are what close; a range is for looking and for exporting.'
            : k === 'empty' ? 'Nothing was invoiced in ' + esc(mo) + '.'
            : 'Nothing has been invoiced yet.';
        R.canClose = k === 'ready';
        R.canReopen = (k === 'closed' || k === 'late') && !!R.closed;
        R.exportWord = R.mk ? R.short : R.label.toLowerCase();
        return R;
    }
    /* where an entry has got to, in one sentence, and what to do about it */
    function whereOf(x) {
        var sy = vm.sys, k = x.state, row = vm.conn && vm.conn.connection, s = '';
        if (k === 'nocode') { s = '<b>Held back until its line has a code.</b> It will not be in an export' + (sy ? ' or reach ' + esc(sy.n) : '') + ' before then.'; }
        else if (k === 'rejected' && sy) { s = '<b>' + esc(sy.n) + ' would not take it' + (x.sync && x.sync.message ? ':</b> ' + esc(x.sync.message) + '.' : '.</b>') + ' Pick an account ' + esc(sy.n) + ' has, or add this one in ' + esc(sy.n) + ' and try again.'; }
        else if (k === 'queued' && sy) { s = '<b>Waiting to be sent.</b> ' + (vm.expired ? esc(sy.n) + ' has signed ToAviate out: it goes as soon as someone signs in again.' : row && row.paused_at ? 'Sending is paused: it goes when you resume.' : vm.L && vm.L.when === 'manual' ? 'It goes when someone presses Send now.' : 'It goes with tonight’s run at 02:00, or now if you press Send now.'); }
        else if (k === 'sent' && sy) { s = '<b>In ' + esc(sy.n) + '</b>' + (x.sync && x.sync.sent_at ? ' since ' + esc(McFmt.day(x.sync.sent_at)) + ', ' + esc(McFmt.time(x.sync.sent_at)) : '') + (x.sync && x.sync.remote_id ? ', as ' + esc(x.sync.remote_id) : '') + '.'; }
        else if (k === 'off') { s = '<b>Not sent:</b> this kind of entry is switched off under “What is sent”.'; }
        else if (k === 'before') { s = '<b>Dated before the connection started</b>' + (row && row.start_date ? ' (' + esc(McFmt.date(row.start_date)) + ')' : '') + ': it was never sent' + (x.exported ? ', and was exported by hand in ' + esc(x.exported.file) : '') + '.'; }
        else if (k === 'exported') { s = x.exported ? '<b>In the export of ' + esc(McFmt.day(x.exported.at)) + '</b>' + (x.exported.file ? ' (' + esc(x.exported.file) + ')' : '') + '.' : '<b>Exported.</b>'; }
        else if (k === 'not') { s = '<b>Not exported yet.</b> It will be in the next export that covers ' + esc(McFmt.date(x.date)) + '.'; }
        else if (k === 'late') { s = '<b>A late entry.</b> It is about ' + (x.late ? esc(monthWord(x.late)) : 'a closed month') + ', which was already closed, so it sits in the month it was made. It has not been exported.'; }
        else { s = '<b>' + esc(x.state_words || '') + '</b>'; }
        return s;
    }
    function lineOf(l, e) {
        return angular.extend({}, l, { date: e.date, doc: e.number, who: (e.person && e.person.name) || '', ekey: e.key, codeOk: codeKnown(l.code) });
    }
    /* a code the chart (or the connected system) knows: true · false · null when there is no chart to ask */
    function codeKnown(c) {
        if (!c) { return null; }
        var ch = vm.cd && vm.cd.chart;
        if (!ch || !ch.count) { return null; }
        return !!vm.chartMap[c];
    }
    function shapeBooks() {
        var b = vm.b;
        if (!b) { vm.B = null; return; }
        var f = b.figures || {}, R = periodOf(b), lines = [], byCode = {}, sy = vm.sys, ents = b.entries || [];
        ents.forEach(function (e) {
            var ty = W.TYPE[e.type] || W.TYPE.inv;
            e._ty = ty;
            e._lines = (e.lines || []).map(function (l) { var x = lineOf(l, e); lines.push(x); (byCode[l.code || ''] = byCode[l.code || ''] || []).push(x); return x; });
            var codes = e.lines ? (e.codes || []) : [e.code || ''];
            e._codes = codes;
            e._code1 = codes.length === 1 ? codes[0] : null;
            e._codeBad = !!(sy && e._code1 && codeKnown(e._code1) === false);
            e._sub = e.lines ? (e.number + ' · ' + (e.title || '')) : (ty[0] + ' · ' + (e.title || ''));
            e._ic = W.STATE_IC[e.state] || 'fa-circle';
            e._where = whereOf(e);
            e._neg = (+e.amount || 0) < 0;
            var acct = e.code && vm.chartMap[e.code];
            e._lands = e.code ? e.code + (acct ? ' ' : '') : 'No code yet';
            e._landsName = acct ? acct.name : '';
            e._fee = e.type === 'pay' ? (!vm.fees() ? null : e.fee == null ? 'later' : (+e.fee || 0) + (+e.app_fee || 0)) : null;
        });
        var sales = (f.sales_by_code || []).map(function (g) {
            var known = codeKnown(g.code), regs = g.regs || [], kinds = (g.kinds || []).join(', ');
            var sub = known === false ? (sy ? sy.n + ' has no account ' + g.code : g.code + ' is not in your chart of accounts')
                : ((g.account && kinds && kinds !== g.account ? kinds + ' · ' : '') + (regs.length ? regs.join(', ') : 'on ' + plural(g.invoices || 0, 'invoice')));
            return { id: 'c:' + g.code, code: g.code, title: known && g.account ? g.account : (g.account || kinds || g.code), sub: sub, subBad: known === false && !!sy, codeBad: known === false && !!sy,
                n: g.lines, net: g.net, tax: g.tax, gross: g.gross, lines: byCode[g.code] || [], noAcct: known === false && !!sy };
        });
        var unc = f.uncoded && f.uncoded.lines ? { id: 'unc', n: f.uncoded.lines, net: f.uncoded.net, tax: f.uncoded.tax, gross: f.uncoded.gross, lines: byCode[''] || [],
            sub: (f.uncoded.kinds || []).join(', ') + ' · held back from every export until it has a code' } : null;
        var vatRows = [['std', vm.vatRate() + '%', 'Standard rate'], ['exempt', '0%', 'No VAT · exempt'], ['zero', '0%', 'No VAT · zero rated']].filter(function (r) { return f.by_vat && f.by_vat[r[0]] && f.by_vat[r[0]].lines; }).map(function (r) {
            var a = f.by_vat[r[0]];
            return { id: 'v:' + r[0], rate: r[1], title: r[2], sub: 'Tax code ' + (a.code || vm.saved['v:' + r[0]] || 'not set') + (sy && vm.conn && vm.conn.tax_map ? ' · in ' + sy.n + ': ' + (vm.conn.tax_map[r[0]] || '') : ''),
                n: a.lines, net: a.net, tax: a.tax, gross: a.gross, lines: lines.filter(function (l) { return l.vat === r[0]; }) };
        });
        var invs = ents.filter(function (e) { return e.type === 'inv'; }).length, cns = ents.filter(function (e) { return e.type === 'cn'; }).length;
        var money = W.MONEY.filter(function (m) { return m.k !== 'credit'; }).map(function (m) {
            var x = (f.by_method || {})[m.k] || { count: 0, amount: 0, code: '' };
            return { k: m.k, t: m.t, ic: m.ic, n: x.count || 0, a: x.amount || 0, code: x.code || '' };
        });
        vm.B = {
            R: R, f: f, sales: sales, unc: unc, vatRows: vatRows, lines: lines, invs: invs, cns: cns, money: money,
            fees: f.fees, voided: f.voided || { count: 0, amount: 0 }, way: f.on_its_way || { count: 0, amount: 0 },
            showWay: !!(f.on_its_way && f.on_its_way.count && b.period && b.period.to >= today()),
            late: (b.period && b.period.late) || [], lastExport: b.last_export, ents: ents,
            tiles: tilesOf(f, invs, cns)
        };
        (vm.B.late || []).forEach(function (x) { x._pill = { tone: x.state_tone, words: x.state_words, ic: W.STATE_IC[x.state] || 'fa-circle' }; });
        buildGot();
        buildLedger();
    }
    function tilesOf(f, invs, cns) {
        var v = vm.vatOn(), fees = vm.fees();
        var t = function (tone, icon, k, val, s, extra) { var words = !/^[£€$−-]/.test(val); return angular.extend({ tone: tone, icon: icon, k: k, v: val, s: s, words: words, quiet: words }, extra || {}); };
        var money = (f.payments || 0);
        return [
            t('', 'fa-receipt', v ? 'Sales before VAT' : 'Sales', M(v ? f.net : f.gross), plural(f.invoices || invs, 'invoice') + (f.credit_notes ? ', less ' + plural(f.credit_notes, 'credit note') : '') + ', by the day each was raised'),
            v ? t('', 'fa-percentage', 'VAT to declare', M(f.tax), 'The VAT on those sales. What you can claim back is in your accounts system')
              : t('', 'fa-percentage', 'VAT', 'Not registered', 'No VAT is added to anything. Set in Admin → Settings'),
            t('', 'fa-arrow-down', 'Money in', M(f.came_in), plural(money, 'payment') + (f.refunds ? ', after ' + M(f.refunds) + ' refunded' : '') + ', by the day it arrived'),
            fees ? t('', 'fa-coins', 'Fees', M(f.fees ? f.fees.all : 0), 'Stripe, GoCardless and ToAviate' + (f.fees && f.fees.later ? '. ' + plural(f.fees.later, 'direct debit') + ' not charged yet' : ''))
                 : t('', 'fa-coins', 'Fees', 'Left out', 'Shown to Accounting staff, admins and super admins'),
            t(f.unpaid_count ? 'attn' : '', 'fa-hourglass-half', 'Still unpaid', M(f.unpaid), f.unpaid_count ? plural(f.unpaid_count, 'invoice') + ' of this period, as they stand today' : 'Every invoice of this period is paid',
                f.unpaid_count ? { act: 'unpaid', go: 'See them on Invoices' } : null)
        ];
    }
    /* "Still unpaid → See them on Invoices": the Invoices page on these dates (two dates and no `period` = a range of its own)
       and, when every unpaid invoice here sits in ONE of its filters, that filter (To pay, With the bank, Needs you); mixed =
       no filter, and the page's bar shows the split. The Invoices page has no "unpaid" filter (money-fe.md "State"). */
    vm.tileAct = function (t) {
        if (t.act !== 'unpaid') { return; }
        var R = (vm.B && vm.B.R) || {}, p = R.from && R.to ? { from: R.from, to: R.to } : { period: 'all' }, f = unpaidFilter();
        if (f) { p.filter = f; }
        goOut('dashboard.v2.mc_invoices', 'dashboard.manage_club.invoices', p);
    };
    function unpaidFilter() {
        var B = vm.B || {}, want = (B.f && B.f.unpaid_count) || 0, got = 0, seen = {};
        // the Invoices page's word for a status (McMoney::word_sql); a direct debit can be any of three there, so no filter
        var BANK = ['pending_submission', 'submitted', 'pending_customer_approval', 'resubmission_requested', 'payment_pending'],
            ATTN = ['dd_held', 'failed', 'customer_approval_denied', 'late_failure_settled', 'cancelled', 'charged_back'];
        (B.ents || []).forEach(function (e) {
            if (!e.unpaid) { return; }
            var s = String(e.status || '').toLowerCase();
            got++;
            seen[s === 'direct_debit' ? '?' : BANK.indexOf(s) > -1 ? 'bank' : ATTN.indexOf(s) > -1 ? 'attn' : 'due'] = true;
        });
        var ks = Object.keys(seen);
        return got && got === want && ks.length === 1 && ks[0] !== '?' ? ks[0] : null;
    }
    function buildGot() {
        var B = vm.B; if (!B) { return; }
        var sy = vm.sys, cnt = {};
        B.ents.forEach(function (x) { cnt[x.state] = (cnt[x.state] || 0) + 1; });
        var KEYS = sy ? [['sent', 'In ' + sy.n, 'fa-check', 'good'], ['queued', 'Waiting to be sent', 'fa-clock', 'pend'], ['nocode', 'Needs a code', 'fa-hashtag', 'warn'], ['rejected', 'Rejected by ' + sy.n, 'fa-times-circle', 'bad'], ['off', 'Not sent: switched off', 'fa-minus-circle', 'muted'], ['before', 'From before the connection', 'fa-history', 'muted']]
            : [['exported', 'Exported', 'fa-check', 'good'], ['not', 'Not exported yet', 'fa-file-export', 'pend'], ['late', 'Late entries, not exported', 'fa-history', 'warn'], ['nocode', 'Needs a code', 'fa-hashtag', 'warn']];
        B.got = KEYS.filter(function (k, i) { return cnt[k[0]] || i < 2; }).map(function (k) { var n = cnt[k[0]] || 0; return { k: k[0], words: k[1], ic: k[2], tone: k[3], n: n }; });
    }
    function buildLedger() {
        var B = vm.B; if (!B) { return; }
        var is = { all: function () { return true; }, inv: function (x) { return x.type === 'inv'; }, cn: function (x) { return x.type === 'cn'; }, money: function (x) { return !x.lines; } };
        B.chips = [['all', 'All'], ['inv', 'Invoices'], ['cn', 'Credit notes'], ['money', 'Money in and out']].map(function (c) { return { k: c[0], t: c[1], n: B.ents.filter(is[c[0]]).length }; })
            .filter(function (c) { return c.n || c.k === 'all'; });
        var list = B.ents.filter(is[vm.ledF] || is.all).filter(function (x) { return !vm.ledSt || x.state === vm.ledSt; });
        B.ledList = list;
        B.ledShown = vm.ledAll || list.length <= 10 ? list : list.slice(0, 10);
        B.onlyWords = vm.ledSt ? ((B.got || []).filter(function (g) { return g.k === vm.ledSt; })[0] || {}).words || 'Filtered' : '';
    }
    vm.setView = function (v) { vm.view = v; vm.codeOpen = null; };
    vm.toggleCode = function (id) { vm.codeOpen = vm.codeOpen === id ? null : id; };
    vm.toggleDoc = function (k) { vm.docOpen = vm.docOpen === k ? null : k; };
    vm.setLedF = function (k) { vm.ledF = k; vm.docOpen = null; buildLedger(); };
    vm.setLedSt = function (k) { vm.ledSt = vm.ledSt === k ? null : k; vm.ledF = 'all'; vm.ledAll = true; vm.docOpen = null; buildLedger(); if (vm.ledSt) { scrollTo('acx-ledger'); } };
    vm.ledClear = function () { vm.ledF = 'all'; vm.ledSt = null; buildLedger(); };
    vm.showAll = function () { vm.ledAll = true; buildLedger(); };
    /* a late entry listed on the closed month: open it where it lives, in the month it was made */
    vm.showDoc = function (x) {
        var mk = String(x.date || '').slice(0, 7);
        vm.key = 'm:' + mk; vm.ledF = 'all'; vm.ledSt = null; vm.ledAll = true; vm.docOpen = x.key;
        syncUrl();
        loadBooks().then(function () { vm.docOpen = x.key; flashOnce(x.key); scrollTo('acx-d-' + x.key.replace(':', '-')); });
    };
    vm.docId = function (k) { return 'acx-d-' + String(k).replace(':', '-'); };
    /* money's cross-link contract (money-fe.md "State", mc_money.js openInv / openPay): open=<the row's id>, a search that lists
       it, over all time, so an entry of any date is on the first page and opened. A credit note searches the invoice it corrects
       (its own lines say "(Ref: …)", so both are listed, the credit note opened); a payment its transaction, an invoice it
       paid, else the person ("P123" / "R123" are this page's words, not the Payments page's). */
    vm.openOn = function (x) {
        if (x.type === 'inv' || x.type === 'cn') {
            goOut('dashboard.v2.mc_invoices', 'dashboard.manage_club.invoices', { open: x.id, q: x.type === 'cn' && x.against ? x.against : x.number, period: 'all' });
        } else {
            goOut('dashboard.v2.mc_payments', 'dashboard.manage_club.payments', { open: x.payment_id || x.id, q: x.ref || (x.invoices || [])[0] || (x.person && x.person.name) || null, period: 'all' });
        }
    };
    function goOut(v2, v1, params) { if ($state.get(v2)) { $state.go(v2, params || {}); } else { $state.go(v1); } }
    vm.goSettingsVat = function () {
        // the settings page opens the setting named by the '#' param (McSetLink + its arrive(), mc_settings.js)
        if ($state.get('dashboard.v2.mc_settings')) { $state.go('dashboard.v2.mc_settings', { '#': 'vat' }); }
        else { $state.go('dashboard.manage_club.settings'); }
    };
    /* the period's "Other dates" menu, and any two dates */
    vm.toggleOther = function () { vm.otherOpen = !vm.otherOpen; };
    vm.otherList = function () {
        var t = today();
        return [['30', 'Last 30 days', rangeWords(McFmt.addDays(t, -29), t) + ' · what the Invoices page opens on'],
            ['q', 'This VAT quarter so far', rangeWords(quarterStart(t), t)], ['y', 'This year so far', rangeWords(t.slice(0, 4) + '-01-01', t)]];
    };
    vm.otherRows = vm.otherList();
    function quarterStart(t) { var m = +t.slice(5, 7), q = Math.floor((m - 1) / 3) * 3 + 1; return t.slice(0, 4) + '-' + McFmt.p2(q) + '-01'; }
    vm.rangeAsk = function (forExport) {
        vm.otherOpen = false;
        var t = today(), cur = forExport ? vm.ex.key : vm.key, x = /^r:/.test(cur) ? cur.split(':') : null;
        vm.rg = { from: x ? x[1] : t.slice(0, 7) + '-01', to: x ? x[2] : t, err: '', forExport: !!forExport };
        vm.rgOpts = { allowPast: true, dimPast: false, max: t };   // E46 (22 Nov 2026): past days are what you pick, not faded
        vm.dlg = 'range';
    };
    vm.rangeDo = function () {
        var g = vm.rg;
        if (!g.from || !g.to) { g.err = 'Choose both dates.'; return; }
        if (g.from > g.to) { g.err = 'The first date is after the second.'; return; }
        if (McFmt.daysFrom(g.to) - McFmt.daysFrom(g.from) > 400) { g.err = 'A range can be a year at most. For more, export it in parts.'; return; }
        vm.dlg = null;
        var key = 'r:' + g.from + ':' + g.to;
        if (g.forExport) { vm.exKey(key); } else { vm.setKey(key); }
    };

    /* ── close a month, reopen it ── */
    vm.closeAsk = function (mk) {
        vm.otherOpen = false;
        vm.closeErr = null;
        var open = function () { vm.cl = { mk: mk }; vm.dlg = 'close'; buildClose(); };
        if (vm.tab !== 'books') { vm.tab = 'books'; vm.sage = null; }
        if (vm.key !== 'm:' + mk || !vm.b || vm.b._key !== 'm:' + mk || stale.books) {
            vm.key = 'm:' + mk; syncUrl();
            loadBooks().then(function (r) { if (r && r.success !== false) { open(); } });
        } else { syncUrl(); open(); }
    };
    function buildClose() {
        var B = vm.B, R = B.R, f = B.f, unc = (f.uncoded && f.uncoded.lines) || 0, mo = R.word, me = meName();
        var ended = R.st.k === 'ready' || (R.full && R.full < today());
        vm.cl.label = R.label; vm.cl.sub = R.sub + ' · ' + plural(B.ents.length, 'entry', 'entries'); vm.cl.unc = unc;
        vm.cl.checks = [
            [null, unc ? 'no' : 'ok', '<b>' + (unc ? plural(unc, 'line has', 'lines have') + ' no code.' : 'Every line has a code.') + '</b> ' + (unc ? 'A month can’t close with a line that has nowhere to go. Give ' + (unc === 1 ? 'it' : 'them') + ' a code first.' : plural(B.lines.length, 'line') + ', each under an account.')],
            [null, ended ? 'ok' : 'no', ended ? '<b>The month has ended.</b> ' + esc(mo) + ' ended ' + plural(Math.abs(McFmt.daysFrom(R.full) || 0), 'day') + ' ago.' : '<b>The month has not ended.</b> A month can be closed from the day after its last day.'],
            [null, 'ok', f.unpaid_count ? '<b>' + plural(f.unpaid_count, 'invoice') + ' still unpaid: that is fine.</b> ' + esc(M(f.unpaid)) + ' stays owed. The money goes into the month it arrives.' : '<b>Every invoice is paid.</b> Nothing is owed for ' + esc(mo) + '.']
        ];
        vm.cl.ok = !unc && ended;
        vm.cl.delta = [[vm.vatOn() ? 'Sales before VAT' : 'Sales', '', M(vm.vatOn() ? f.net : f.gross)]].concat(vm.vatOn() ? [['VAT to declare', '', M(f.tax)]] : [], [[esc(mo), 'Open', 'Closed by ' + esc(me) + ', today']]);
        vm.cl.effects = [[null, 'ok', '<b>' + esc(mo) + '’s figures stop moving.</b> What you export or declare from them stays true.'],
            [null, 'careful', '<b>A flight or invoice dated in ' + esc(mo) + ' can still be corrected</b>, but the correction is a credit note, or an extra invoice, dated the day it is made. Voiding one becomes a credit note for the whole amount.'],
            [null, 'ok', 'Payments for ' + esc(mo) + '’s invoices keep arriving, each in the month it arrives.'],
            [null, 'quiet', 'An admin, a super admin or Accounting staff can reopen it, with a reason that is kept.']].concat(vm.sys ? [[null, 'quiet', esc(vm.sys.n) + ' has a ' + esc(vm.sys.lock) + ' of its own. ToAviate does not set it: set it there to match.']] : []);
    }
    function meName() { var u = ($scope.$root.globals && $scope.$root.globals.currentUser) || {}; return ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || 'you'; }
    vm.closeDo = function () {
        if (!vm.cl || !vm.cl.ok) { return; }
        var mk = vm.cl.mk;
        vm.closeErr = null;
        return Data.close(vm.club, mk).then(function (r) {
            if (r.success === false) {
                vm.closeErr = r.error === 'LINES_WITHOUT_CODE' ? 'A month can’t close with a line that has nowhere to go: ' + plural(r.count || 0, 'line has', 'lines have') + ' no code' + (r.kinds && r.kinds.length ? ' (' + r.kinds.join(', ') + ')' : '') + '.'
                    : r.error === 'ALREADY_CLOSED' ? monthName(mk) + ' is already closed.' : r.error === 'MONTH_NOT_ENDED' ? monthName(mk) + ' has not ended yet.' : (r.message || 'It was not closed. Try again.');
                ToastService.handledInline && ToastService.handledInline();
                if (r.error === 'ALREADY_CLOSED') { loadBooks(); }
                return;
            }
            vm.dlg = null;
            ToastService.success(monthName(mk) + ' is closed', 'Its figures are fixed.');
            if (r.months) { vm.months = r.months; buildRibbon(); }
            stale.hist = true; stale.preview = true;
            loadBooks(); loadNeeds();
        });
    };
    vm.reopenAsk = function (mk) {
        var c = vm.B && vm.B.R && vm.B.R.closed;
        vm.ro = { mk: mk, label: monthName(mk), word: monthWord(mk), why: '', err: '', sub: c ? 'Closed on ' + McFmt.day(c.at) + (c.by && c.by.name ? ' by ' + c.by.name : '') : '' };
        vm.ro.effects = [[null, 'careful', '<b>' + esc(vm.ro.word) + '’s figures can move again.</b> A correction to a ' + esc(vm.ro.word) + ' flight changes ' + esc(vm.ro.word) + ', not the month it is made in.'],
            [null, 'careful', 'If ' + esc(vm.ro.word) + ' has been exported' + (vm.sys ? ' or sent to ' + esc(vm.sys.n) : '') + ', what your accounts hold may stop matching. Anything that changes is listed as changed since.'],
            [null, 'quiet', 'Who reopened it, when and why is kept, and shown on the month.']];
        vm.dlg = 'reopen';
    };
    vm.reopenDo = function () {
        var g = vm.ro;
        if (!(g.why || '').trim()) { g.err = 'Say why, so whoever reads the books next understands.'; focusSoon('acx-why'); return; }
        g.err = '';
        return Data.reopen(vm.club, g.mk, g.why.trim()).then(function (r) {
            if (r.success === false) {
                g.err = r.error === 'VALIDATION_ERROR' ? (r.message || 'Say why, in 500 characters at most.') : r.error === 'NOT_CLOSED' ? g.label + ' is not closed.' : (r.message || 'It was not reopened. Try again.');
                ToastService.handledInline && ToastService.handledInline();
                return;
            }
            vm.dlg = null;
            ToastService.warning(g.label + ' is open again', 'The reason is kept.');
            if (r.months) { vm.months = r.months; buildRibbon(); }
            stale.hist = true; stale.preview = true;
            loadBooks(); loadNeeds();
        });
    };
    function focusSoon(id) { $timeout(function () { var el = document.getElementById(id); if (el) { el.focus(); } }, 60); }

    /* ═════════════ EXPORT ═════════════ */
    function exDefault() {
        var k = vm.sys ? vm.sys.k : '';
        return { key: 'm:' + thisMonth(), what: 'all', fmt: k === 'xero' ? 'xero' : k === 'quickbooks' ? 'qb' : 'sage', onlyNew: true, unpaid: true, fees: true, asOther: false, catchUp: true, payouts: true, late: null };
    }
    vm.ex = null;
    vm.exFile = 0;
    function exParams(post) {
        var ex = vm.ex, p = ex.late ? { late: ex.late } : paramsOf(ex.key);
        var b = function (v) { return post ? !!v : (v ? 1 : 0); };
        p.what = ex.what; p.fmt = ex.fmt; p.only_new = b(ex.onlyNew); p.unpaid = b(ex.unpaid); p.fees = b(ex.fees && vm.fees()); p.as_other = b(ex.asOther); p.catch_up = b(ex.catchUp !== false);
        // 9 Dec 2026: each Stripe / GoCardless payout as a transfer to the bank account (Sage 50's file and the spreadsheet)
        p.payouts = b(ex.payouts !== false);
        return p;
    }
    var pvSeq = 0, pvTimer = null;
    function loadPreview() {
        if (!vm.ex) { return; }
        if (vm.can && !vm.full()) { vm.pv = null; return; }
        if (pvTimer) { $timeout.cancel(pvTimer); }
        vm.pvBusy = true;
        pvTimer = $timeout(function () {
            var my = ++pvSeq;
            Data.preview(vm.club, exParams(false)).then(function (r) {
                if (my !== pvSeq) { return; }
                vm.pvBusy = false;
                stale.preview = false;
                if (r.success === false) { vm.pvErr = r.message || 'The preview did not load.'; return; }
                vm.pvErr = null;
                vm.pv = r;
                if (vm.exFile >= (r.files || []).length) { vm.exFile = 0; }
                buildExport();
            });
        }, 180);
    }
    function buildExport() {
        var pv = vm.pv, ex = vm.ex;
        if (!pv || !ex) { vm.X = null; return; }
        var files = pv.files || [], cust = ex.what === 'customers', fi = Math.min(vm.exFile || 0, Math.max(0, files.length - 1)), F = files[fi] || null;
        var kw = keyWords(ex.key);
        var lines = (pv.sum && pv.sum.lines) || 0;
        vm.X = {
            files: files, fi: fi, F: F, rows: F ? (F.rows || []).slice(0, 8) : [], cust: cust,
            sum: pv.sum || {}, held: pv.held || [], already: pv.already || 0,
            tiles: cust ? null : [{ k: 'Invoices', v: String(pv.sum.inv || 0) }, { k: 'Credit notes', v: String(pv.sum.cn || 0) }, { k: 'Payments', v: String(pv.sum.pay || 0) }, { k: 'Total with VAT', v: M(pv.sum.gross || 0) }],
            label: 'Download ' + (ex.late ? 'the late entries' : cust ? 'the customers' : (kw.mk ? kw.word : kw.label.charAt(0).toLowerCase() + kw.label.slice(1))) + ' for ' + W.FMT[ex.fmt][0] + ' · ' + plural(lines, 'line'),
            lines: lines,
            heldNums: (pv.held || []).map(function (h) { return h.number; }).join(', '),
            /* 7 Dec 2026: what is held back says WHY (no code · a reference longer than Sage 50 takes · another currency), what the
               file brings along from before these dates (nothing is left behind between two exports), and anything else to know */
            heldWhy: heldGroups(pv.held || []),
            heldCode: (pv.held || []).some(function (h) { return !h.why || h.why === 'code'; }),
            earlier: pv.earlier && pv.earlier.count ? pv.earlier : null,
            notes: pv.notes || []
        };
        if (vm.X.earlier) { vm.X.earlier._since = McFmt.day(vm.X.earlier.since); }
    }
    /* held entries by their reason, in the server's words: [{ words, numbers, n }] */
    function heldGroups(held) {
        var by = {}, out = [];
        held.forEach(function (h) {
            var w = h.words || 'Needs a code';
            if (!by[w]) { by[w] = { words: w, list: [] }; out.push(by[w]); }
            by[w].list.push(h.number);
        });
        out.forEach(function (g) { g.n = g.list.length; g.numbers = g.list.slice(0, 12).join(', ') + (g.list.length > 12 ? ' and ' + (g.list.length - 12) + ' more' : ''); });
        return out;
    }
    vm.exChips = function () {
        var cur = thisMonth(), prev = addMonth(cur, -1);
        return [['m:' + cur, monthWord(cur) + ' so far'], ['m:' + prev, monthWord(prev)], ['30', 'Last 30 days'], ['q', 'VAT quarter so far']];
    };
    vm.exChipList = vm.exChips();
    vm.exLateChips = function () { return (vm.months || []).filter(function (m) { return m.state && m.state.k === 'late'; }); };
    vm.whatList = Object.keys(W.WHAT).map(function (k) { var w = W.WHAT[k]; return [k, w[0], w[1], w[2]]; });
    vm.fmtList = Object.keys(W.FMT).map(function (k) { var w = W.FMT[k]; return [k, w[0], w[1], w[2]]; });
    /* a period that none of the four chips is (this year so far, or any two dates): drawn as a chip of its own */
    vm.exIsOther = function () { var k = vm.ex && vm.ex.key; return !!k && !vm.exChipList.some(function (c) { return c[0] === k; }); };
    vm.exLateKey = function (mk) { vm.ex.late = vm.ex.late === mk ? null : mk; vm.exFile = 0; syncUrl(); loadPreview(); };
    vm.exKey = function (key) { vm.ex.key = key; vm.ex.late = null; vm.exFile = 0; syncUrl(); loadPreview(); };
    vm.exSet = function (k, v) { vm.ex[k] = v; vm.exFile = 0; if (k === 'what' || k === 'fmt') { syncUrl(); } loadPreview(); };
    vm.exToggle = function () { loadPreview(); };
    vm.exOther = function () { vm.ex.asOther = !vm.ex.asOther; loadPreview(); };
    vm.setExFile = function (i) { vm.exFile = i; buildExport(); };
    vm.exHint = function () {
        var ex = vm.ex; if (!ex) { return ''; }
        if (ex.late) { return 'Only what has happened since ' + monthWord(ex.late) + ' was closed.'; }
        if (ex.what === 'customers') { return 'Customers are a list of people, not of dates.'; }
        return (vm.pv && vm.pv.label ? vm.pv.label : keyWords(ex.key).label) + ', by the day each entry was made.';
    };
    vm.exFrom = function () {
        if (!vm.ex) { vm.ex = exDefault(); }
        vm.ex.key = vm.key; vm.ex.late = null; vm.exFile = 0;
        vm.go('export');
    };
    vm.exLate = function (mk) { vm.ex = exDefault(); vm.ex.late = mk; vm.exFile = 0; vm.go('export'); };
    vm.exFmt = function (fmt) { vm.ex = exDefault(); vm.ex.fmt = fmt; vm.exFile = 0; vm.go('export'); };
    function saveFile(name, content) {
        var blob = new Blob([content == null ? '' : content], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = name || 'export.csv';
        document.body.appendChild(a); a.click();
        $timeout(function () { URL.revokeObjectURL(url); if (a.parentNode) { a.parentNode.removeChild(a); } }, 1500);
    }
    vm.download = function () {
        if (!vm.X || !vm.X.lines || !vm.full()) { return; }
        var ex = vm.ex, cust = ex.what === 'customers', n = (vm.X.files || []).length;
        var o = { eyebrow: 'fa-file-export', eye: 'Export', title: 'Making the file', sub: (ex.late ? 'Late entries' : cust ? 'Customers' : keyWords(ex.key).label) + ' · ' + W.FMT[ex.fmt][0],
            steps: cust ? ['Gathering everyone on the books', 'Giving each a reference', 'Writing the file'] : ['Gathering invoices and payments', 'Giving every line its code', 'Writing ' + plural(n || 1, 'file')] };
        vm.exErr = null;
        return fly(o, Data.make(vm.club, exParams(true))).then(function (r) {
            if (r.success === false) {
                vm.exErr = r.error === 'NOTHING_TO_EXPORT' ? 'Nothing to export: ' + (r.already ? 'everything in these dates has already been in an export.' : r.held && r.held.length ? 'the only entries in these dates are held back (see why above).' : 'nothing was invoiced or paid in these dates.') : (r.message || 'The file was not made. Try again.');
                ToastService.handledInline && ToastService.handledInline();
                loadPreview();
                return;
            }
            (r.files || []).forEach(function (f, i) { $timeout(function () { saveFile(f.name, f.content); }, i * 450); });
            ToastService.success('Downloaded ' + (r.files || []).map(function (f) { return f.name; }).join(' and '), 'It is kept in the list below, and what it holds is marked as exported.');
            if (r.export) { vm.histOpen = null; vm.newHist = r.export.id; }
            stale.books = true; stale.log = true;
            loadHist().then(function () { if (r.export) { flashOnce('h:' + r.export.id); scrollTo('acx-h-' + r.export.id); } });
            loadPreview(); loadNeeds();
            if (vm.months) { loadBooks(true); }
        });
    };
    /* every export so far */
    var histPer = 20;
    function loadHist(more) {
        var page = more ? (vm.histPage || 1) + 1 : 1;
        return Data.exports(vm.club, { page: page, per_page: histPer }).then(function (r) {
            if (r.success === false) { if (!vm.hist) { vm.histErr = r.message || 'The list did not load.'; } return; }
            takeCan(r);
            stale.hist = false; vm.histErr = null;
            var rows = (r.exports || []).map(shapeHist);
            vm.hist = more ? (vm.hist || []).concat(rows) : rows;
            vm.histPage = page; vm.histTotal = r.total || vm.hist.length;
        });
    }
    vm.histMore = function () { return loadHist(true); };
    function shapeHist(h) {
        var late = h.since && h.since.late ? +h.since.late : 0;
        h._what = W.WHAT[h.what] || ['Export', 'fa-file-export'];
        h._fmt = (W.FMT[h.fmt] || [h.fmt_words || h.fmt])[0];
        h._pill = h.what === 'customers' ? { tone: 'muted', words: 'A list, not a period', ic: 'fa-address-book' }
            : late ? { tone: 'warn', words: plural(late, 'late entry', 'late entries') + ' since', ic: 'fa-history' } : { tone: 'good', words: 'Nothing has changed since', ic: 'fa-check' };
        h._late = late;
        h._lateMonth = h.month || (h.from ? String(h.from).slice(0, 7) : null);
        h._when = McFmt.day(h.at) + ', ' + McFmt.time(h.at);
        return h;
    }
    vm.toggleHist = function (h) { vm.histOpen = vm.histOpen === h.id ? null : h.id; };
    vm.again = function (h, f) {
        var file = f || (h.files && h.files[0]);
        if (!file) { return; }
        return Data.file(vm.club, h.id, file.id).then(function (r) {
            if (r.success === false || !r.file) { ToastService.error('That file can’t be downloaded again', r.message || 'It was not kept.'); ToastService.handledInline && ToastService.handledInline(); return; }
            saveFile(r.file.name, r.file.content);
            ToastService.success('Downloaded ' + r.file.name, 'Exactly as it was made.');
        });
    };
    /* 7 Dec 2026: the file is Sage 50's own import layout (its twelve columns, its row types). The words follow. */
    vm.sage50Rows = [['Take a backup in Sage 50 first', 'An import can’t be undone there: restoring the backup is the way back.'],
        ['Bring in new customers first', 'Sage 50 refuses a line for a customer it does not know. Export “Customers” here and import it as customer records whenever someone new has been invoiced.'],
        ['File &gt; Import, and choose this file', 'Say it is audit trail transactions, in a comma-separated (CSV) file whose first row is headings. The columns are Sage 50’s own, in its order.'],
        ['Match receipts to their invoices in Sage', 'Sage 50’s import can’t tie a receipt to an invoice, so money received arrives as a payment on account (SA) with its invoice numbers in Reference. Allocate it in Customers, Receipt.'],
        ['Tick off the bank statement by payout', 'Stripe and GoCardless pay you in lump sums. With “Include each payout to the bank” switched on, each payout is one transfer to your bank account for the amount on the statement, as a journal pair (JD and JC). Card payments and direct debits need an account of their own on the Codes tab first.'],
        ['Leave the file as it is', 'Opening it in a spreadsheet and saving it again can change the dates and break it. The accounts money lands in (Codes, “Where money lands”) must be bank accounts in Sage 50.']];

    /* ═════════════ CODES ═════════════ */
    vm.chartMap = {};
    function shapeCodes(c) {
        if (!c || c.success === false) { return; }
        takeCan(c);
        vm.cd = c;
        var saved = {};
        vm.chartMap = {};
        ((c.chart && c.chart.accounts) || []).forEach(function (a) { vm.chartMap[String(a.code)] = a; });
        vm.K = W.KINDS.map(function (w) {
            var k = (c.kinds || []).filter(function (x) { return x.k === w.k; })[0] || { k: w.k, code: '', saveable: false };
            saved['k:' + w.k] = k.code || '';
            saved['n:' + w.k] = k.no_vat || 'exempt';
            var own = k.own && k.own.items ? k.own.items.map(function (o) { var key = 'o:' + k.own.type + ':' + o.id; saved[key] = o.code || ''; return { key: key, name: o.name, sub: o.sub || '', id: o.id }; }) : null;
            return angular.extend({}, w, { code: k.code || '', saveable: k.saveable !== false, lines: k.lines_30d || 0, ownItems: own, ownType: k.own ? k.own.type : null, noVat: k.no_vat || 'exempt', standard: k.standard });
        });
        vm.moneyRows = W.MONEY.map(function (w) { var m = (c.money || []).filter(function (x) { return x.k === w.k; })[0] || {}; saved['m:' + w.k] = m.code || ''; return angular.extend({}, w, { key: 'm:' + w.k, ph: m.falls_back_to ? 'Uses ' + m.falls_back_to : '', saveable: m.saveable !== false }); });
        vm.costRows = W.COSTS.map(function (w) { var m = (c.costs || []).filter(function (x) { return x.k === w.k; })[0] || {}; saved['m:' + w.k] = m.code || ''; return angular.extend({}, w, { key: 'm:' + w.k, ph: '', saveable: m.saveable !== false }); });
        vm.vatRows = W.VATS.map(function (w) { var m = (c.vat || []).filter(function (x) { return x.k === w.k; })[0] || {}; saved['v:' + w.k] = m.code || ''; return angular.extend({}, w, { key: 'v:' + w.k, ph: '', saveable: m.saveable !== false }); });
        // keep the references already loaded
        Object.keys(vm.saved).forEach(function (k) { if (k.charAt(0) === 'r') { saved[k] = vm.saved[k]; } });
        vm.saved = saved;
        vm.f = angular.copy(saved);
        vm.noVatF = {};
        vm.K.forEach(function (k) { vm.noVatF[k.k] = saved['n:' + k.k]; });
        vm.refsSum = c.refs || null;
        buildChart();
        changes();
        buildTabs();
        buildLink();
        if (vm.b) { shapeBooks(); }
    }
    function loadCodes() { return Data.codes(vm.club).then(function (r) { if (r.success !== false) { shapeCodes(r); } else if (!vm.cd) { vm.cdErr = r; } return r; }); }
    vm.saveable = function (key) {
        var t = key.charAt(0);
        if (t === 'n') { return !!(vm.cd && vm.cd.no_vat_saveable); }
        if (t === 'k') { var k = vm.K && vm.K.filter(function (x) { return x.k === key.slice(2); })[0]; return k ? k.saveable : false; }
        if (t === 'o') { var kk = vm.K && vm.K.filter(function (x) { return x.ownItems && x.ownItems.some(function (o) { return o.key === key; }); })[0]; return kk ? kk.saveable : false; }
        if (t === 'm') { var m = (vm.moneyRows || []).concat(vm.costRows || []).filter(function (x) { return x.key === key; })[0]; return m ? m.saveable : false; }
        if (t === 'v') { var v = (vm.vatRows || []).filter(function (x) { return x.key === key; })[0]; return v ? v.saveable : false; }
        return t === 'r';
    };
    vm.fieldId = function (key) { return 'acx-c-' + String(key).replace(/[^a-zA-Z0-9]/g, '_'); };
    vm.phCode = function (ph) { return String(ph || '').replace(/^Uses /, ''); };
    vm.label = function (key) {
        var t = key.charAt(0), k = key.slice(2);
        if (t === 'k') { return (W.KIND[k] || {}).t || k; }
        if (t === 'n') { return ((W.KIND[k] || {}).t || k) + ' with no VAT'; }
        if (t === 'o') { var o = null; (vm.K || []).forEach(function (x) { (x.ownItems || []).forEach(function (y) { if (y.key === key) { o = y; } }); }); return o ? o.name : k; }
        if (t === 'm') { return (W.MONEYK[k] || {}).t || k; }
        if (t === 'v') { return 'VAT · ' + ((W.VATK[k] || {}).t || k); }
        if (t === 'r') { var p = (vm.refs || []).filter(function (x) { return 'r:' + x.user_id === key; })[0]; return 'Reference · ' + (p ? p.name : 'person ' + k); }
        return key;
    };
    /* what the chart calls the code in a field (or why it says nothing) */
    vm.nameOf = function (key, ph) {
        var v = vm.f[key], t = key.charAt(0), sy = vm.sys;
        if (t === 'v') { return sy && vm.conn && vm.conn.tax_map ? 'In ' + sy.n + ': ' + (vm.conn.tax_map[key.slice(2)] || '') : v ? 'Your tax code' : 'Not set'; }
        if (!v) { return ph || 'No code yet'; }
        var a = vm.chartMap[String(v).trim()];
        if (a) { return a.name; }
        if (!(vm.cd && vm.cd.chart && vm.cd.chart.count)) { return 'No chart of accounts yet'; }
        return sy ? sy.n + ' does not know it' : 'Not in your chart';
    };
    vm.nameTone = function (key, ph) {
        var v = vm.f[key], t = key.charAt(0), ro = !(vm.full() && vm.saveable(key)), base = ro ? 'acx-ro__nm' : 'acx-codef__nm';
        if (t === 'v') { return ''; }
        if (!v) { return ph ? '' : base + '--warn'; }
        if (vm.chartMap[String(v).trim()] || !(vm.cd && vm.cd.chart && vm.cd.chart.count)) { return ''; }
        return base + (vm.sys ? '--bad' : '--warn');
    };
    vm.canPick = function (key) { return key.charAt(0) !== 'v' && !!(vm.cd && vm.cd.chart && vm.cd.chart.count); };
    vm.pickTitle = function () { return 'Choose from ' + (vm.sys ? vm.sys.n + '’s accounts' : 'your chart of accounts'); };
    vm.isChanged = function (key) { return norm(key, vm.f[key]) !== (vm.saved[key] || ''); };
    function norm(key, v) { v = String(v == null ? '' : v).trim(); return key.charAt(0) === 'r' ? v.toUpperCase() : v; }
    function shown(key, v) { return key.charAt(0) === 'n' ? W.NOVAT[v] || v : v || 'none'; }
    function changes() {
        vm.ch = Object.keys(vm.f).filter(function (k) { return vm.saved[k] !== undefined && norm(k, vm.f[k]) !== (vm.saved[k] || ''); }).map(function (k) {
            return { key: k, label: vm.label(k), from: shown(k, vm.saved[k] || ''), to: shown(k, norm(k, vm.f[k])), value: norm(k, vm.f[k]) };
        });
        vm.chSum = vm.ch.slice(0, 2).map(function (c) { return c.label + ': ' + c.from + ' → ' + c.to; }).join(' · ') + (vm.ch.length > 2 ? ' and ' + (vm.ch.length - 2) + ' more' : '');
    }
    vm.cdChanged = function () { changes(); };
    vm.setNoVat = function (kind, v) { vm.noVatF[kind] = v; vm.f['n:' + kind] = v; changes(); };
    vm.cdReset = function () {
        vm.f = angular.copy(vm.saved);
        vm.K.forEach(function (k) { vm.noVatF[k.k] = vm.saved['n:' + k.k]; });
        changes();
        ToastService.success('Changes discarded', 'The codes are as they were.');
    };
    vm.toggleKind = function (k) { vm.kopen = vm.kopen === k ? null : k; };
    vm.ownCount = function (k) { return (k.ownItems || []).filter(function (o) { return vm.f[o.key]; }).length; };
    vm.noVatOpts = [['exempt', 'Exempt'], ['zero', 'Zero rated'], ['none', 'Outside VAT']];
    vm.kindUnc = function (k) { return vm.setUp() && !vm.f['k:' + k.k]; };
    vm.goCodes = function () {
        vm.go('codes', true);
        var k = (vm.K || []).filter(function (x) { return !vm.f['k:' + x.k]; })[0];
        if (k) { scrollTo('acx-k-' + k.k, vm.full() ? vm.fieldId('k:' + k.k) : null); } else { $window.scrollTo(0, 0); }
    };
    vm.goRefs = function () { vm.go('codes', true); scrollTo('acx-refs'); };
    /* choose an account from the chart (the usual kind of account first) */
    vm.pick = function (key) {
        var t = key.charAt(0), want = t === 'm' ? (/^m:(fee|fx)/.test(key) ? 'cost' : key === 'm:credit' ? 'owed' : 'bank') : 'sales';
        var types = [want].concat(Object.keys(W.CHART_TYPE).filter(function (k) { return k !== want; })), list = [];
        var accts = (vm.cd && vm.cd.chart && vm.cd.chart.accounts) || [];
        types.forEach(function (ty) { accts.forEach(function (a) { if ((a.type || 'other') === ty) { list.push({ v: String(a.code), t: a.name, s: String(a.code), q: String(a.code), grp: W.CHART_TYPE[ty], ic: 'fa-hashtag' }); } }); });
        vm.pk = { key: key, label: vm.label(key), want: W.CHART_TYPE[want], list: list, v: norm(key, vm.f[key]) };
        vm.dlg = 'pick';
        $timeout(function () { if (vm.dlg === 'pick') { McPick.open('acx-pq'); } }, 260);
    };
    vm.pickDo = function (v) {
        if (!vm.pk) { return; }
        vm.f[vm.pk.key] = v || '';
        changes();
        vm.dlg = null;
    };
    vm.codesAsk = function () { if (!vm.ch.length) { return; } vm.cdEffects = vm.codesEffects(); vm.recode = true; vm.cdErr2 = null; vm.cdCodeCh = vm.ch.some(function (c) { return /^[ko]:/.test(c.key); }); vm.cdDelta = vm.ch.map(function (c) { return [esc(c.label), esc(c.from), esc(c.to)]; }); vm.dlg = 'codes'; };
    vm.codesEffects = function () {
        return [[null, 'ok', 'Every line raised from now on takes the new code.'],
            [null, 'quiet', 'A line already ' + (vm.sys ? 'in ' + esc(vm.sys.n) : 'exported') + ' keeps the code it went out with: changing it here would make the two disagree.']];
    };
    vm.codesSave = function () {
        var list = vm.ch.map(function (c) { return { key: c.key, value: c.value }; });
        vm.cdErr2 = null;
        return Data.saveCodes(vm.club, list, vm.cdCodeCh ? vm.recode : false).then(function (r) {
            if (r.success === false) {
                var lab = r.key ? vm.label(r.key) + ': ' : '';
                vm.cdErr2 = r.error === 'REF_TAKEN' ? lab + 'that reference is someone else’s already. Choose another.'
                    : r.error === 'NOT_AVAILABLE' ? lab + 'this code can’t be saved yet: ToAviate is still being updated. Try again later.'
                    : r.error === 'NOT_FOUND' ? lab + 'that is no longer one of the club’s.' : lab + (r.message || 'It was not saved. Try again.');
                ToastService.handledInline && ToastService.handledInline();
                return;
            }
            var n = r.saved != null ? r.saved : list.length;
            vm.dlg = null;
            ToastService.success(plural(n, 'change') + ' saved', r.recoded ? plural(r.recoded, 'line') + ' not yet exported took the new code.' : 'Every line raised from now on takes the new code.');
            if (r.codes) { shapeCodes(r.codes); } else { loadCodes(); }
            refreshRefsSaved(list);
            stale.books = true; stale.preview = true; stale.log = true;
            loadNeeds();
        });
    };
    function refreshRefsSaved(list) {
        list.forEach(function (c) { if (c.key.charAt(0) === 'r') { vm.saved[c.key] = c.value; vm.f[c.key] = c.value; (vm.refs || []).forEach(function (p) { if ('r:' + p.user_id === c.key) { p.ref = c.value; } }); } });
        changes();
    }
    vm.standard = function () {
        return Data.standard(vm.club).then(function (r) {
            if (r.success === false) { ToastService.error('The standard codes are not in', r.message || 'Try again.'); ToastService.handledInline && ToastService.handledInline(); return; }
            ToastService.success('The standard codes are in', 'Change any of them on the Codes tab.');
            if (r.codes) { shapeCodes(r.codes); } else { loadCodes(); }
            stale.books = true; stale.preview = true;
            loadBooks(vm.tab !== 'books'); loadNeeds(); loadConn();
        });
    };
    /* customer references */
    var refsPer = 50;
    function loadRefs(first) {
        if (first) { vm.rq = ''; }
        var p = { limit: refsPer, offset: first ? 0 : (vm.refs || []).length };
        vm.refsBusy = true;
        return Data.refs(vm.club, p).then(function (r) {
            vm.refsBusy = false;
            if (r.success === false) { if (!vm.refs) { vm.refsErr = r.message || 'The people did not load.'; } return; }
            stale.refs = false; vm.refsErr = null;
            var rows = r.people || [];
            rows.forEach(function (p) { var k = 'r:' + p.user_id; if (vm.saved[k] === undefined || vm.f[k] === undefined || !vm.isChanged(k)) { vm.saved[k] = p.ref || ''; vm.f[k] = p.ref || ''; } else { vm.saved[k] = p.ref || ''; } });
            vm.refs = first ? rows : (vm.refs || []).concat(rows);
            vm.refsTotal = r.total || vm.refs.length;
            if (r.summary) { vm.refsSum = r.summary; }
            changes();
        });
    }
    vm.refsMore = function () { return loadRefs(false); };
    /* find one person (the shared picker, searched on the server): by name, e-mail or the reference they have now */
    var lastFound = {};
    vm.findPeople = function (q) {
        return Data.refs(vm.club, { q: q, limit: 25 }).then(function (r) {
            var rows = (r && r.people) || [];
            rows.forEach(function (p) { lastFound[String(p.user_id)] = p; });
            return { items: rows.map(function (p) { return { v: String(p.user_id), t: p.name, s: (p.ref || 'No reference') + (p.member === false ? ' · not a member' : ''), q: p.email || '', av: 'member' }; }),
                more: r && r.total > rows.length ? 'Showing ' + rows.length + ' of ' + r.total + ': type more to narrow it' : null };
        });
    };
    vm.rqChanged = function (v) {
        vm.rq = v || '';
        if (!vm.rq) { loadRefs(true); return; }
        var p = lastFound[String(vm.rq)];
        if (p) { applyOne(p); }
    };
    function applyOne(p) {
        var k = 'r:' + p.user_id;
        if (vm.f[k] === undefined || !vm.isChanged(k)) { vm.saved[k] = p.ref || ''; vm.f[k] = p.ref || ''; }
        vm.refs = [p]; vm.refsTotal = 1;
        changes();
    }
    vm.refsWithout = function () { return (vm.refsSum && vm.refsSum.without) || 0; };
    vm.refExample = function () { var s = vm.refsSum || {}, p = (vm.refs || []).filter(function (x) { return !x.ref; })[0]; return (s.prefix || '') + pad5(p ? p.user_id : 42); };
    vm.genAsk = function () {
        var s = vm.refsSum || {};
        vm.gen = { prefix: s.prefix || '', start: String(s.next_number || 1), over: false, err: '' };
        buildGen();
        vm.dlg = 'refs';
    };
    function pad5(n) { var s = String(n); while (s.length < 5) { s = '0' + s; } return s; }
    function buildGen() {
        var g = vm.gen, s = vm.refsSum || {}, st = Math.max(1, parseInt(g.start, 10) || 1), names = g.over ? (vm.refs || []).map(function (p) { return { n: p.name, r: p.ref }; }) : (s.without_names || []).map(function (n) { return { n: n, r: '' }; });
        var n = g.over ? (s.total || 0) : (s.without || 0);
        g.n = n;
        g.delta = names.slice(0, 5).map(function (p, i) { return [esc(p.n), esc(p.r || 'none'), esc(g.prefix + pad5(st + i))]; }).concat(n > 5 ? [['and ' + (n - 5) + ' more', '', '']] : []);
        g.changing = (s.total || 0) - (s.without || 0);
    }
    vm.genEdit = function () {
        var g = vm.gen;
        g.prefix = String(g.prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        g.start = String(g.start || '').replace(/\D/g, '').slice(0, 7);
        buildGen();
    };
    vm.genDo = function () {
        var g = vm.gen;
        if (!g.prefix) { g.err = 'A prefix of one to ten letters or numbers.'; return; }
        g.err = '';
        return Data.genRefs(vm.club, { prefix: g.prefix, start: Math.max(1, parseInt(g.start, 10) || 1), replace: !!g.over }).then(function (r) {
            if (r.success === false) { g.err = r.message || 'No reference was given. Try again.'; ToastService.handledInline && ToastService.handledInline(); return; }
            vm.dlg = null;
            ToastService.success(plural(r.given || 0, 'reference') + ' given', g.over ? 'Everyone has a new reference.' : 'Everyone on the books has one now.');
            if (r.summary) { vm.refsSum = r.summary; }
            (r.people || []).forEach(function (p) { var k = 'r:' + p.user_id; vm.saved[k] = p.after || ''; vm.f[k] = p.after || ''; });
            (vm.refs || []).forEach(function (p) { var k = 'r:' + p.user_id; if (vm.saved[k] !== undefined) { p.ref = vm.saved[k]; } });
            changes();
            stale.books = true; stale.preview = true;
            loadNeeds();
        });
    };
    /* the chart of accounts */
    function buildChart() {
        var accts = (vm.cd && vm.cd.chart && vm.cd.chart.accounts) || [];
        vm.chartGroups = Object.keys(W.CHART_TYPE).map(function (t) { return { t: W.CHART_TYPE[t], list: accts.filter(function (a) { return (a.type || 'other') === t; }) }; }).filter(function (g) { return g.list.length; });
    }
    vm.chartLine = function () {
        var ch = vm.cd && vm.cd.chart, n = ch ? (ch.count || 0) : 0, sy = vm.sys;
        if (!n) { return 'No chart of accounts yet. Without one, codes still work: they just have no names beside them.'; }
        if (sy) { return 'Read from ' + sy.n + ' when it was connected: ' + plural(n, 'account') + '. ToAviate never changes it.'; }
        return plural(n, 'account') + (ch.last_at ? ', last brought in on ' + McFmt.date(ch.last_at) : '') + '.';
    };
    vm.chartAsk = function () { vm.chart = { file: null, rows: null, fill: true, replace: false, err: '' }; vm.dlg = 'chart'; };
    vm.fileRead = function (file) {
        var c = vm.chart; c.err = '';
        if (!file || file.error || file.text == null) { c.err = 'The file could not be read. Save it as a CSV and try again.'; return; }
        if (/\.(xlsx?|ods|numbers)$/i.test(file.name || '')) { c.err = 'That is a spreadsheet file. Save it as a CSV (comma-separated) first, then choose it here.'; return; }
        var rows = parseCsv(file.text);
        if (!rows.length) { c.err = 'No codes were found in ' + file.name + '. The code goes in the first column and its name in the second.'; return; }
        if (rows.length > 3000) { c.err = 'That file has ' + rows.length + ' lines: a chart can have 3,000 at most.'; return; }
        c.file = file.name; c.rows = rows;
        var before = (vm.cd && vm.cd.chart && vm.cd.chart.count) || 0, regs = [];
        (vm.K || []).forEach(function (k) { if (k.k === 'hire') { (k.ownItems || []).forEach(function (o) { var reg = String(o.name || '').toUpperCase(); var hit = rows.filter(function (r) { return reg && String(r.name).toUpperCase().indexOf(reg) > -1; })[0]; if (hit) { regs.push(reg + ' → ' + hit.code); } }); } });
        var empty = (vm.K || []).filter(function (k) { return !k.code; }).length;
        c.delta = [['Accounts', String(before), String(c.replace ? rows.length : Math.max(before, rows.length))], ['Aircraft matched by registration in the name', '', regs.length ? regs.slice(0, 4).join(' · ') + (regs.length > 4 ? ' and ' + (regs.length - 4) + ' more' : '') : 'None']];
        c.empty = empty;
        vm.chartRows();
    };
    vm.chartRows = function () {
        var c = vm.chart; if (!c || !c.delta) { return; }
        c.deltaRows = c.delta.concat([['Kinds it can fill in', '', c.fill ? (c.empty ? 'The ' + c.empty + ' with no code, where a name makes it clear' : 'None: every kind has a code') : 'None: left as they are']]);
    };
    function parseCsv(text) {
        var out = [], lines = String(text).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
        lines.forEach(function (line, i) {
            if (!line.trim()) { return; }
            var cells = [], cur = '', q = false, sep = line.indexOf(';') > -1 && line.indexOf(',') < 0 ? ';' : line.indexOf('\t') > -1 && line.indexOf(',') < 0 ? '\t' : ',';
            for (var j = 0; j < line.length; j++) {
                var ch = line.charAt(j);
                if (q) { if (ch === '"' && line.charAt(j + 1) === '"') { cur += '"'; j++; } else if (ch === '"') { q = false; } else { cur += ch; } }
                else if (ch === '"') { q = true; } else if (ch === sep) { cells.push(cur); cur = ''; } else { cur += ch; }
            }
            cells.push(cur);
            var code = String(cells[0] || '').trim(), name = String(cells[1] || '').trim();
            if (!code) { return; }
            if (!out.length && !/^[A-Za-z0-9._\-\/]{1,50}$/.test(code)) { return; }       // a heading row ("Nominal Code")
            if (!out.length && /^(code|nominal|account|ref|n\/c)/i.test(code) && !/\d/.test(code)) { return; }
            out.push({ code: code, name: name || code, category: String(cells[2] || '').trim() || undefined });
        });
        return out;
    }
    vm.chartDo = function () {
        var c = vm.chart;
        if (!c || !c.rows) { return; }
        c.err = '';
        var body = { codes: c.rows.map(function (r) { var o = { code: r.code, name: r.name }; if (r.category) { o.category = r.category; } return o; }), fill: !!c.fill, replace: !!c.replace };
        return Data.chart(vm.club, body).then(function (r) {
            if (r.success === false) { c.err = r.message || 'The chart was not brought in. Try again.'; ToastService.handledInline && ToastService.handledInline(); return; }
            vm.dlg = null; vm.chartOpen = true;
            var filled = (r.filled || []).length;
            ToastService.success(plural(r.imported || c.rows.length, 'account') + ' brought in', filled ? plural(filled, 'code') + ' filled in where the names made it clear.' : (r.aircraft_matched || []).length ? plural(r.aircraft_matched.length, 'aircraft') + ' matched by registration.' : 'Codes now have their names beside them.');
            if (r.codes) { shapeCodes(r.codes); } else { loadCodes(); }
            stale.books = true; stale.preview = true;
            loadNeeds();
        });
    };

    /* ═════════════ XERO / QUICKBOOKS / SAGE ═════════════ */
    function loadConn() { return Data.connection(vm.club).then(function (r) { if (r.success !== false) { shapeConn(r); buildTabs(); if (vm.b) { shapeBooks(); } } return r; }); }
    vm.sageGo = function (v) { vm.sage = v || null; vm.enter = true; $timeout(function () { vm.enter = false; }, 400); if (vm.tab !== 'link') { vm.go('link'); } else { syncUrl(); $window.scrollTo(0, 0); } };
    vm.sysEffects = function (k) {
        var s = W.SYS[k];
        return ['Every invoice arrives line by line, with its code and VAT.', 'Credit notes, payments and refunds follow, against the right invoice.', 'A member becomes a contact the first time they are invoiced.',
            'Aircraft can be a ' + s.track + ', so ' + s.n + ' can report per aircraft.'].map(function (t) { return ['fa-check', 'ok', t]; });
    };
    vm.sysEff = { xero: vm.sysEffects('xero'), quickbooks: vm.sysEffects('quickbooks') };
    vm.sageEff = [['fa-desktop', 'quiet', '<b>Sage 50</b>, the program on an office computer, reads a file, and Export makes it.'], ['fa-globe', 'quiet', '<b>Sage Accounting</b>, the one you open in a web browser, is not connected yet: for now it gets a plain file.']];
    vm.sage50Know = [['Someone imports it each time', 'In Sage 50: File &gt; Import, then choose the file. A minute or two, as often as you like: every week, or once the month is closed.'],
        ['Import only what has not been exported before', 'That switch is on by default, so an invoice or a payment is never in two files, and never in Sage twice.'],
        ['Take a Sage backup first', 'An import can’t be undone inside Sage 50. If a file goes in wrong, the way back is to restore the backup.']];
    vm.sageOnKnow = [['The plain spreadsheet is available now', 'One row per invoice or payment with every column spelt out: who, what, the code, the VAT. Whoever keeps the books brings it into Sage Accounting, or works from it.'],
        ['Only what has not been exported before', 'That switch is on by default, so nothing is in two files, and nothing is entered twice.']];
    /* connect: what it asks for → their sign-in (a full page) → back here with ?code&state → which organisation + from when → on */
    vm.connect = function (k) {
        var s = W.SYS[k];
        vm.con = { sys: s, k: k, step: 'ask', err: '' };
        vm.con.asks = [['fa-eye', 'quiet', '<b>To read</b> the chart of accounts, the tax rates, the ' + s.track + ' list and your contacts, so codes can be matched and nobody is entered twice.'],
            ['fa-pen', 'quiet', '<b>To add</b> invoices, credit notes, payments and contacts.'], ['fa-ban', 'no', '<b>Never</b> to read your bank, your bills, your payroll or your reports, and never to delete anything.']];
        vm.dlg = 'connect';
    };
    vm.conGo = function () {
        var c = vm.con; c.err = '';
        return Data.start(vm.club, c.k).then(function (r) {
            if (r.success === false) {
                c.err = r.error === 'NOT_SET_UP' ? c.sys.n + ' can’t be connected yet: ToAviate has not finished setting it up. Until then, Export makes the same thing as a file.'
                    : r.error === 'CODES_FIRST' ? 'Give what you sell a code first, on the Codes tab or by using the standard set.'
                    : r.error === 'ALREADY_CONNECTED' ? (r.message || 'Disconnect the other system first: one at a time.') : (r.message || 'It could not start. Try again.');
                ToastService.handledInline && ToastService.handledInline();
                return;
            }
            if (r.authorize_url) { c.going = true; $window.location.href = r.authorize_url; }
        });
    };
    function firstOpenMonth() {
        var list = vm.months || [], last = null;
        list.forEach(function (m) { if (m.state && (m.state.k === 'closed' || m.state.k === 'late')) { if (!last || m.month > last) { last = m.month; } } });
        return last ? addMonth(last, 1) : thisMonth();
    }
    function backFromSignIn() {
        if (!P.code || !P.state) { return; }
        vm.tab = 'link';
        var body = { state: String(P.state), code: String(P.code) };
        if (P.realmId) { body.realm_id = String(P.realmId); }
        $state.go('.', { code: null, state: null, realmId: null, tab: 'link' }, { notify: false, location: 'replace' });
        vm.linkBusy = true;
        Data.callback(vm.club, body).then(function (r) {
            vm.linkBusy = false;
            if (r.success === false) {
                vm.linkErr = r.error === 'STATE_MISMATCH' ? 'That sign-in was not started here, or has already been used. Start again.'
                    : r.error === 'PROVIDER_REFUSED' ? (r.message || 'The system did not give ToAviate permission.') : (r.message || 'The sign-in did not finish. Start again.');
                ToastService.handledInline && ToastService.handledInline();
                loadConn();
                return;
            }
            shapeConn(angular.extend({}, vm.conn || {}, { connection: r.connection }));
            if (r.resumed) { ToastService.success('Signed in again', 'Everything that waited goes with the next run, or press Send now.'); loadConn(); return; }
            openOrg(r.connection, r.tenants || [], r.what_it_has);
        });
    }
    function openOrg(row, tenants, has) {
        var s = W.SYS[row.provider] || W.SYS.xero, first = firstOpenMonth(), prev = addMonth(first, -1);
        vm.con = { sys: s, k: row.provider, step: 'org', err: '', org: tenants.length === 1 ? String(tenants[0].id) : '', start: first + '-01',
            orgs: tenants.map(function (t, i) { return { v: String(t.id), t: t.name, s: i ? '' : 'The first one ' + s.n + ' offered', ic: 'fa-building' }; }),
            starts: [[first + '-01', '1 ' + monthShort(first) + ' ' + first.slice(0, 4)], [prev + '-01', '1 ' + monthShort(prev) + ' ' + prev.slice(0, 4)], ['2000-01-01', 'The very start']],
            firstWord: monthWord(first), prevWord: monthWord(prev) };
        var miss = has && has.missing ? has.missing : [];
        vm.con.delta = has ? [['Your codes that are accounts there', '', (has.codes_known || 0) + ' of ' + (has.codes_used || 0)], ['Accounts read', '', String(has.accounts || 0)]] : [];
        vm.con.effects = [[null, 'ok', 'Nothing is sent until tonight’s run, so you can look at the matching first.']].concat(miss.length
            ? [[null, 'careful', '<b>' + esc(miss.join(', ')) + '</b> ' + (miss.length === 1 ? 'is' : 'are') + ' not in ' + esc(s.n) + ' yet. Entries using ' + (miss.length === 1 ? 'it' : 'them') + ' are rejected until you pick an account ' + esc(s.n) + ' has.']]
            : has ? [[null, 'ok', 'Every code you use is an account in ' + esc(s.n) + '.']] : []);
        vm.dlg = 'connect';
    }
    vm.finishPending = function () { var row = vm.pending; if (row) { openOrg(row, row.tenants || [], null); } };
    vm.conStartHint = function () {
        var c = vm.con; if (!c || c.step !== 'org') { return ''; }
        var i = c.starts.map(function (x) { return x[0]; }).indexOf(c.start);
        return i === 0 ? 'The first month that is still open. Earlier months were exported by hand: sending them again would enter them twice.'
            : i === 1 ? c.prevWord + ' may have been exported by hand. Choose this only if that file was never imported.' : 'Everything ToAviate has ever invoiced. Only for a ' + c.sys.org + ' that is empty.';
    };
    vm.conDo = function () {
        var c = vm.con;
        if (!c.org) { c.err = 'Choose the ' + c.sys.org + '.'; return; }
        c.err = '';
        return Data.finish(vm.club, { tenant_id: c.org, start_date: c.start }).then(function (r) {
            if (r.success === false) { c.err = r.message || 'It was not switched on. Try again.'; ToastService.handledInline && ToastService.handledInline(); return; }
            vm.dlg = null;
            ToastService.success(c.sys.n + ' is connected', 'The first entries go tonight, or press Send now.');
            flashOnce('link');
            loadConn().then(function () { loadLog(); });
            loadNeeds(); stale.books = true;
        });
    };
    vm.resign = function () {
        if (!vm.sys) { return; }
        return Data.start(vm.club, vm.sys.k).then(function (r) {
            if (r.success === false) { ToastService.error('Can’t sign in again yet', r.error === 'NOT_SET_UP' ? vm.sys.n + ' is not set up on ToAviate’s side.' : (r.message || 'Try again.')); ToastService.handledInline && ToastService.handledInline(); return; }
            if (r.authorize_url) { $window.location.href = r.authorize_url; }
        });
    };
    /* what is sent, when, tracking: switches save at once; "when" asks first */
    function saveSettings(body, undo) {
        return Data.settings(vm.club, body).then(function (r) {
            if (r.success === false) { undo(); ToastService.error('Not saved', r.message || 'Try again.'); ToastService.handledInline && ToastService.handledInline(); return; }
            if (r.connection) { vm.conn.connection = r.connection; shapeConn(vm.conn); }
            vm.savedAt = Date.now();
            $timeout(function () { if (Date.now() - vm.savedAt >= 2400) { vm.savedAt = 0; } }, 2500);
        });
    }
    vm.sendFlip = function (k) {
        var on = !!vm.L.send[k], send = angular.copy(vm.L.send);
        return saveSettings({ send: send }, function () { vm.L.send[k] = !on; });
    };
    vm.invAs = function (v) { if (!vm.full() || vm.L.invoice_as === v) { return; } var was = vm.L.invoice_as; vm.L.invoice_as = v; return saveSettings({ invoice_as: v }, function () { vm.L.invoice_as = was; }); };
    vm.track = function (i, v) {
        if (!vm.full()) { return; }
        var t = (vm.L.track || ['none', 'none']).slice(), was = t.slice();
        if (v !== 'none' && t[1 - i] === v) { return; }
        t[i] = v; vm.L.track = t;
        return saveSettings({ track: t }, function () { vm.L.track = was; });
    };
    vm.trackOff = function (i, v) { return !vm.full() || (v !== 'none' && vm.L && vm.L.track && vm.L.track[1 - i] === v); };
    vm.whenAsk = function (v) {
        if (!vm.full() || !vm.L || vm.L.when === v) { return; }
        var W2 = vm.whenWords, sy = vm.sys;
        vm.wh = { to: v, title: W2[v], sub: 'Instead of ' + W2[vm.L.when].toLowerCase(), delta: [['Sent to ' + esc(sy.n), W2[vm.L.when], W2[v]]],
            effects: v === 'live' ? [[null, 'ok', 'An invoice is in ' + esc(sy.n) + ' within a minute or two of the flight being booked in.'], [null, 'careful', '<b>A flight corrected later the same day arrives twice:</b> the invoice, then a credit note or an extra invoice. With “Every night” it arrives once, already right.']]
                : v === 'manual' ? [[null, 'careful', '<b>Nothing leaves by itself.</b> Someone has to press Send now, or ' + esc(sy.n) + ' falls behind.'], [null, 'ok', 'Everything waits in order and goes together when you press it.']]
                : [[null, 'ok', 'Each night at 02:00, everything from the day before goes together.'], [null, 'ok', 'A flight corrected the same day reaches ' + esc(sy.n) + ' once, already right.']] };
        vm.dlg = 'when';
    };
    vm.whenDo = function () {
        var v = vm.wh.to, was = vm.L.when;
        vm.L.when = v;
        return saveSettings({ when: v }, function () { vm.L.when = was; }).then(function () { vm.dlg = null; ToastService.success('Saved', 'Entries are sent ' + vm.whenWords[v].toLowerCase() + '.'); });
    };
    vm.pauseAsk = function () { vm.pauseEff = vm.pauseEffects(); vm.dlg = 'pause'; };
    vm.pauseDo = function () {
        var row = vm.conn.connection, paused = !!row.paused_at;
        return Data.pause(vm.club, !paused).then(function (r) {
            if (r.success === false) { ToastService.error('Not changed', r.message || 'Try again.'); ToastService.handledInline && ToastService.handledInline(); return; }
            vm.dlg = null;
            if (paused) { ToastService.success('Sending to ' + vm.sys.n + ' has resumed', 'Everything that waited goes in order.'); } else { ToastService.warning('Paused', 'Nothing is sent to ' + vm.sys.n + ' until you resume.'); }
            flashOnce('link');
            loadConn().then(function () { loadLog(); });
        });
    };
    vm.pauseEffects = function () {
        var sy = vm.sys, row = vm.conn && vm.conn.connection;
        if (!sy || !row) { return []; }
        return row.paused_at ? [[null, 'ok', 'Everything that waited is sent in the order it happened, with the next run or now.'], [null, 'quiet', 'Nothing was lost while it was paused.']]
            : [[null, 'careful', '<b>Nothing is sent while it is paused.</b> Invoices, credit notes and payments wait here, in order.'], [null, 'ok', 'ToAviate itself carries on as normal: flights, invoices and payments are not affected.'],
                [null, 'ok', 'Exports still work, and nothing already in ' + esc(sy.n) + ' changes.'], [null, 'quiet', 'Useful while your accountant is closing a period in ' + esc(sy.n) + ', or while a code is being sorted out.']];
    };
    vm.discAsk = function () { vm.sure = false; vm.discErr = ''; vm.discEff = vm.discEffects(); vm.dlg = 'disconnect'; };
    vm.discEffects = function () {
        var sy = vm.sys; if (!sy) { return []; }
        return [[null, 'careful', '<b>Sending stops at once.</b> From now on the books leave by Export, or not at all.'], [null, 'careful', 'ToAviate forgets its permission. To connect again someone signs in at ' + esc(sy.n) + ' again.'],
            [null, 'ok', '<b>Nothing in ' + esc(sy.n) + ' is deleted or undone.</b> Every invoice, credit note, payment and contact that was sent stays exactly as it is.'],
            [null, 'ok', 'ToAviate keeps the log, and which entry became what in ' + esc(sy.n) + ', so connecting the same ' + esc(sy.org) + ' again carries on where it stopped and enters nothing twice.'],
            [null, 'ok', 'Your codes stay as they are.'], [null, 'quiet', 'To move to another system, disconnect first: one at a time.']];
    };
    vm.discDo = function () {
        if (!vm.sure) { vm.discErr = 'Tick the box to say you understand.'; return; }
        var n = vm.sys.n;
        return Data.disconnect(vm.club).then(function (r) {
            if (r.success === false) { vm.discErr = r.message || 'It was not disconnected. Try again.'; ToastService.handledInline && ToastService.handledInline(); return; }
            vm.dlg = null;
            ToastService.warning(n + ' is disconnected', 'Nothing there was changed.');
            vm.log = null; vm.ex = null;
            loadConn(); loadNeeds(); stale.books = true;
        });
    };
    vm.sendNow = function () {
        if (!vm.sys || vm.expired) { return; }
        var row = vm.conn.connection, sy = vm.sys;
        if (row.paused_at) { ToastService.warning('Sending is paused', 'Resume it first.'); return; }
        var n = (vm.conn.counts && vm.conn.counts.queued) || 0;
        if (!n) { ToastService.success('Nothing is waiting', sy.n + ' has everything it can take.'); return; }
        var o = { eyebrow: 'fa-paper-plane', eye: sy.n, title: 'Sending ' + plural(n, 'entry', 'entries'), sub: 'To ' + ((row.tenant && row.tenant.name) || sy.n), steps: ['Contacts first', 'Invoices and credit notes', 'Payments against them'] };
        return fly(o, Data.send(vm.club)).then(function (r) {
            if (r.success === false) {
                var t = r.error === 'PAUSED' ? 'Sending is paused. Resume it first.' : r.error === 'SIGNED_OUT' ? sy.n + ' signed ToAviate out' + (r.sent ? ' after ' + plural(r.sent, 'entry', 'entries') : '') + '. A club super admin signs in again.' : (r.message || 'Nothing was sent. Try again.');
                ToastService.warning('Not sent', t); ToastService.handledInline && ToastService.handledInline();
            } else {
                ToastService.success(plural(r.sent || 0, 'entry', 'entries') + ' sent to ' + sy.n, r.rejected ? plural(r.rejected, 'was', 'were') + ' rejected: see why in the log.' : 'Everything that waited is in ' + sy.n + '.');
            }
            flashOnce('link');
            loadConn().then(function () { loadLog(); }); loadNeeds(); stale.books = true;
        });
    };
    vm.retry = function (x) {
        if (!vm.sys) { return; }
        return Data.retry(vm.club, x.type, x.id).then(function (r) {
            if (r.success === false) { ToastService.warning(r.error === 'NOT_FOUND' ? 'Not waiting any more' : 'Not sent', r.message || ''); ToastService.handledInline && ToastService.handledInline(); }
            else if (r.rejected) { ToastService.warning(vm.sys.n + ' still would not take it', 'Pick another account, or add it in ' + vm.sys.n + ' first.'); }
            else { ToastService.success(x.number + ' was sent again'); }
            loadConn().then(function () { loadLog(); }); stale.books = true;
        });
    };
    /* the sync log */
    function loadLog() {
        if (!vm.sys) { vm.log = null; return $q.when(null); }
        return Data.log(vm.club, { state: 'all', limit: 200 }).then(function (r) {
            if (r.success === false) { return; }
            stale.log = false;
            var ents = r.entries || [];
            ents.forEach(function (e) {
                var ty = W.TYPE[e.type] || W.TYPE.inv;
                e._ty = ty; e._lines = (e.lines || []).map(function (l) { return lineOf(l, e); });
                e._codes = e.lines ? (e.codes || []) : [e.code || '']; e._code1 = e._codes.length === 1 ? e._codes[0] : null;
                e._codeBad = !!(e._code1 && codeKnown(e._code1) === false);
                e._sub = e.lines ? (e.number + ' · ' + (e.title || '')) : (ty[0] + ' · ' + (e.title || ''));
                e._ic = W.STATE_IC[e.state] || 'fa-circle'; e._where = whereOf(e); e._neg = (+e.amount || 0) < 0;
                var acct = e.code && vm.chartMap[e.code]; e._lands = e.code ? e.code + ' ' : 'No code yet'; e._landsName = acct ? acct.name : '';
                e._fee = e.type === 'pay' ? (!vm.fees() ? null : e.fee == null ? 'later' : (+e.fee || 0) + (+e.app_fee || 0)) : null;
                e._grp = e.state === 'off' ? 'queued' : e.state;
            });
            vm.log = { all: ents, counts: r.counts || {} };
            buildLog();
        });
    }
    function buildLog() {
        if (!vm.log) { return; }
        var all = vm.log.all.filter(function (x) { return x.state !== 'before'; }), F = vm.logF, cnt = { all: all.length, rejected: 0, nocode: 0, queued: 0, sent: 0 };
        all.forEach(function (x) { if (cnt[x._grp] !== undefined) { cnt[x._grp]++; } });
        var list = all.filter(function (x) { return F === 'all' || x._grp === F; });
        var first = F === 'all' ? list.filter(function (x) { return x._grp === 'rejected'; }) : [];
        var rest = list.filter(function (x) { return first.indexOf(x) < 0; });
        vm.log.chips = [['all', 'All'], ['rejected', 'Rejected'], ['nocode', 'Needs a code'], ['queued', 'Waiting'], ['sent', 'In ' + vm.sys.n]].filter(function (c) { return cnt[c[0]] || c[0] === 'all' || F === c[0]; }).map(function (c) { return { k: c[0], t: c[1], n: cnt[c[0]] }; });
        vm.log.first = first;
        vm.log.rest = vm.logAll ? rest : rest.slice(0, Math.max(0, 8 - first.length));
        vm.log.n = list.length;
        vm.log.more = list.length > first.length + vm.log.rest.length;
    }
    vm.setLogF = function (f) { vm.logF = f; vm.docOpen = null; buildLog(); };
    vm.goLog = function (f) { vm.logF = f || 'all'; vm.go('link', true); if (vm.log) { buildLog(); } scrollTo('acx-log'); };
    vm.logMore = function () { vm.logAll = true; buildLog(); };

    /* ═════════════ the runway dialog ("we're working on it") ═════════════ */
    function fly(o, promise) {
        var t0 = Date.now(), per = 650;
        o.step = 0; vm.fly = o; vm.dlg = 'flying';
        var tick = $interval(function () { if (o.step < o.steps.length - 1) { o.step++; } }, per);
        return promise.then(function (r) {
            var wait = Math.max(0, o.steps.length * per - (Date.now() - t0));
            return $timeout(function () {
                $interval.cancel(tick); o.step = o.steps.length;
                return $timeout(function () { if (vm.dlg === 'flying') { vm.dlg = null; } vm.fly = null; return r; }, 380);
            }, wait);
        });
    }
    vm.closeDlg = function () { if (vm.dlg === 'flying') { return; } vm.dlg = null; };
    function onKey(e) {
        // an OPEN date picker only: the library keeps its .tadp-pop in the page once attached, so "any .tadp-pop" meant Esc never
        // closed the "Any two dates" dialog (found by the E43 dialog walk, 22 Nov 2026)
        if ((e.key === 'Escape' || e.keyCode === 27) && (vm.dlg || vm.otherOpen) && vm.dlg !== 'flying' && !document.querySelector('.ta-combo--open') && !document.querySelector('.tadp-pop.tadp-pop--open, .tadp-popover:not([hidden])')) {
            $scope.$evalAsync(function () { vm.dlg = null; vm.otherOpen = false; });
        }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document[0].removeEventListener('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
        if (pvTimer) { $timeout.cancel(pvTimer); }
    });

    /* ═════════════ the first load ═════════════ */
    function start() {
        vm.err = null; vm.ready = false;
        if (!vm.club) { vm.err = { title: 'No club to show', text: 'Choose a club in the header first.' }; return; }
        McRoles.load(vm.club);
        McClub.load().then(function () { vm.clubTitle = McClub.title(vm.club) || vm.clubTitle; });
        var first = [loadConn(), loadCodes(), loadNeeds()];
        if (vm.tab === 'books') { first.push(loadBooks()); }
        $q.all(first).then(function (rs) {
            var conn = rs[0], codes = rs[1];
            var refusal = [conn, codes].filter(function (r) { return r && r.success === false && (r.error === 'FORBIDDEN' || r.error === 'NOT_A_MEMBER' || r.error === 'NOT_FOUND'); })[0];
            if (refusal) {
                vm.err = refusal.error === 'FORBIDDEN' ? { title: 'Not one of your pages', text: refusal.message || 'The books are for Accounting staff, admins and super admins.', icon: 'fa-user-lock' }
                    : refusal.error === 'NOT_A_MEMBER' ? { title: 'Not your club', text: 'You are not a member of this club, so its books are not shown.', icon: 'fa-user-lock' }
                    : { title: 'No such club', text: 'This club could not be found.', icon: 'fa-question-circle' };
                ToastService.handledInline && ToastService.handledInline();
                return;
            }
            if ((!conn || conn.success === false) && (!codes || codes.success === false)) { vm.err = { title: 'The books didn’t load', text: 'Nothing has changed, and nothing was sent or exported. Check your connection, then try again.', retry: true, icon: 'fa-exclamation-circle' }; return; }
            vm.ready = true;
            if (!vm.ex) { vm.ex = exDefault(); }
            if (P.late && /^\d{4}-\d{2}$/.test(P.late)) { vm.ex.late = P.late; }
            if (vm.tab === 'export' && !P.late) { vm.ex.key = vm.key; }
            buildTabs();
            enterTab();
            if (vm.tab === 'codes' && P.refs) { scrollTo('acx-refs'); }
            backFromSignIn();
        });
    }
    vm.retryLoad = function () { start(); };
    start();
}
