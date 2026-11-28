/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Invoices, Payments, Direct debit, Ops Take payment (Accounting) · package `money` (wave 1), 20 Nov 2026.
   Design: mockups/manage-club/invoices-payments.html (+ accounts-world.js, member-money.js). Contract:
   mockups/v2-build/manage-club/money-be.md (+ money-fix.md): every read and write is a v2 route under
   /api/v1/manage_club/v2/money/{club}/…; the server answers `can` on every read and re-checks every write.
   Report: mockups/v2-build/manage-club/money-fe.md.

   Four states (views/v2/mc_money/, styles css/v2/mc-money.css, prefix acc-):
     dashboard.v2.mc_invoices       /manage_club/invoices?filter&q&period&from&to&open        (v1 dashboard.manage_club.invoices)
     dashboard.v2.mc_take_payment   /manage_club/take_payment?filter&q&period&from&to&open    (v2 only; Ops → Take payment: the same
                                    page for the front desk — opens on To pay, no figures, no tabs)
     dashboard.v2.mc_payments       /manage_club/payments?filter&method&q&period&from&to&open (v1 dashboard.manage_club.payments)
     dashboard.v2.mc_direct_debit   /manage_club/direct_debit?open                            (v2 only, the third tab)
   (v1 `manage_club.edit_payments` is commented out in js/app.js: there is nothing to map.)
   Who (mockup "Who can do what here", money-be.md §0): super admins + Accounting staff everything; admins (the Administrator
   level, members.is_manager) too since the owner's Q2 answer (21 Nov 2026: void, fees, Collect now); ToAviate staff everything (Q24); Ops staff only
   Take payment; the page draws what `can` allows and says who can otherwise.
   Account credit (Q25 / Q26 / Q27, 21 Nov): the server says what credit pays (McPay, take/plan); a closed-month void pair
   (`credited` original + its `reversal` credit invoice) is out of the figures, listed apart under Voided / refunded.
   Take payment and the card machine are McPay (js/v2/mc_core/mc_pay.js), as on a member's Money tab.
   No native <select>, alert, confirm or prompt: the period is the shared picker menu, confirmations are in the page.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var LIST = '?filter&q&period&from&to&open';
    $stateProvider
        .state('dashboard.v2.mc_invoices', {
            url: '/manage_club/invoices' + LIST,
            templateUrl: 'views/v2/mc_money/invoices.html',
            controller: 'McMoneyInvoicesController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'accounting', mcOpen: ['ops'], mcMoney: 'invoices' }     // Ops staff land on Take payment (the controller moves them)
        })
        .state('dashboard.v2.mc_take_payment', {
            url: '/manage_club/take_payment' + LIST,
            templateUrl: 'views/v2/mc_money/invoices.html',
            controller: 'McMoneyInvoicesController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', mcOpen: ['accounting'], mcMoney: 'take' }
        })
        .state('dashboard.v2.mc_payments', {
            url: '/manage_club/payments?filter&method&q&period&from&to&open',
            templateUrl: 'views/v2/mc_money/payments.html',
            controller: 'McMoneyPaymentsController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'accounting', mcMoney: 'payments' }
        })
        .state('dashboard.v2.mc_direct_debit', {
            url: '/manage_club/direct_debit?open',
            templateUrl: 'views/v2/mc_money/direct_debit.html',
            controller: 'McMoneyDirectDebitController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'accounting', mcMoney: 'dd' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.invoices', 'dashboard.v2.mc_invoices');
    DesignRoutesProvider.map('dashboard.manage_club.payments', 'dashboard.v2.mc_payments');
    DesignRoutesProvider.classic('dashboard.v2.mc_take_payment', 'dashboard.manage_club.invoices');
    DesignRoutesProvider.classic('dashboard.v2.mc_direct_debit', 'dashboard.manage_club.invoices');
}]);

/* ═════════════ McMoneyData — the package's API (money-be.md §2–§3). Every call resolves (never rejects). ═════════════ */
app.factory('McMoneyData', McMoneyData);
McMoneyData.$inject = ['$http', '$q'];
function McMoneyData($http, $q) {
    function base(club) { return '/api/v1/manage_club/v2/money/' + (+club || 0); }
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
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    return {
        invoices: function (club, p) { return get(club, '/invoices', p); },
        invoice: function (club, id) { return get(club, '/invoices/' + (+id || 0)); },
        payments: function (club, p) { return get(club, '/payments', p); },
        payment: function (club, id) { return get(club, '/payments/' + (+id || 0)); },
        dd: function (club, p) { return get(club, '/direct_debit', p); },
        voidInvoice: function (club, id, reason) { return post(club, '/invoices/' + (+id || 0) + '/void', { reason: reason }); },
        hold: function (club, id, body) { return post(club, '/invoices/' + (+id || 0) + '/hold', body); },
        refund: function (club, id, body) { return post(club, '/payments/' + (+id || 0) + '/refund', body); },
        /* round 2 (21 Nov 2026): where a refund goes, in the server's words, before the office confirms it */
        refundPlan: function (club, id, p) { return get(club, '/payments/' + (+id || 0) + '/refund_plan', p); },
        collect: function (club) { return post(club, '/direct_debit/collect', { confirm: true }); },
        /* E1 (22 Nov 2026): "Take credit off" — the member's credit (balance, held, available) and taking some off by hand */
        creditRead: function (club, userId) { return get(club, '/credit/' + (+userId || 0)); },
        creditTakeOff: function (club, userId, body) { return post(club, '/credit/' + (+userId || 0) + '/take_off', body); },
        pdf: pdf,
        memberId: memberId
    };

    /* the invoice PDF (now gated: a refusal comes back as JSON — never save it as "<number>.pdf") */
    function pdf(id) {
        return $http.get('/api/v1/invoice_pdf/get_ad_hoc_invoice/' + (+id || 0), { responseType: 'arraybuffer' }).then(function (res) {
            var type = (res.headers && res.headers('Content-Type')) || '';
            if (!res.data || !res.data.byteLength || type.indexOf('application/json') > -1) { return { success: false }; }
            return { success: true, data: res.data, headers: res.headers };
        }, function () { return { success: false }; });
    }
    /* the member page needs members.id; the money reads carry the user id: ask the members list (its server search) for them */
    function memberId(club, m) {
        var q = (m && (m.email || m.name)) || '';
        if (!q || !(+m.user_id)) { return $q.when(0); }
        function find(filter) {
            return $http.get('/api/v1/manage_club/v2/members/' + (+club || 0) + '/list' + qs({ q: q, filter: filter, per_page: 25, hide_temp: 0 })).then(function (res) {
                var rows = (res && res.data && res.data.rows) || [];
                for (var i = 0; i < rows.length; i++) { if (+rows[i].user_id === +m.user_id) { return +rows[i].member_id || 0; } }
                return 0;
            }, function () { return 0; });
        }
        return find('all').then(function (id) { return id || find('ended'); });
    }
}

/* ═════════════ McMoneyKit — one word per thing (the mockup's INV_ST, PAY_ST, METHOD, RUN_ST, SEG, PERIODS, WHO) ═════════════ */
app.factory('McMoneyKit', McMoneyKit);
McMoneyKit.$inject = ['McFmt', 'McPay'];
function McMoneyKit(McFmt, McPay) {
    /* an invoice's kind → the shared kind badge (ta-base has no package / shop badge: their colour is borrowed, the icon is theirs) */
    var KIND = {
        dual: ['dual', 'fa-user-friends', 'Dual lesson'], solo: ['solo', 'fa-user', 'Solo'], hire: ['hire', 'fa-key', 'Self-fly hire'],
        trial: ['trial', 'fa-star', 'Voucher flight'], membership: ['membership', 'fa-id-card', 'Membership'], exam: ['exam', 'fa-graduation-cap', 'Exam'],
        fee: ['fee', 'fa-receipt', 'Fee'], pkg: ['membership', 'fa-box', 'Package'], shop: ['fee', 'fa-shopping-bag', 'Shop sale'], credit: ['credit', 'fa-hand-holding-usd', 'Credit']
    };
    var PAY = {
        paid: ['good', 'Paid', 'fa-check'], confirmed: ['good', 'Paid', 'fa-check'], paid_out: ['good', 'Paid', 'fa-check'],
        part_refunded: ['info', 'Part refunded', 'fa-undo'], requesting: ['pend', 'Requesting', 'fa-university'], requested: ['info', 'Requested', 'fa-university'],
        failed: ['bad', 'Failed', 'fa-times-circle'], cancelled: ['bad', 'Cancelled at the bank', 'fa-times-circle'], charged_back: ['bad', 'Charged back', 'fa-undo'],
        refunded: ['muted', 'Refunded', 'fa-undo']
    };
    var METHOD = {
        dd: ['Direct debit', 'fas fa-university'], card: ['Card', 'fas fa-credit-card'], machine: ['Card machine', 'fas fa-cash-register'],
        credit: ['Account credit', 'fas fa-wallet'], transfer: ['Bank transfer', 'fas fa-exchange-alt'], cash: ['Cash', 'fas fa-coins'], other: ['Other', 'fas fa-receipt']
    };
    var RUN = {
        ready: ['good', 'Ready', 'fa-check'], credit: ['info', 'Covered by credit', 'fa-wallet'], nomandate: ['bad', 'Will be refused', 'fa-times-circle'],
        small: ['pend', 'Under £1.00, waits', 'fa-hourglass-half'], refused: ['bad', 'Will be refused', 'fa-times-circle'],
        waiting: ['pend', 'Waiting for the exchange rate', 'fa-hourglass-half'], done: ['good', 'Already collected', 'fa-check']
    };
    /* "where the money is": the bar's five parts, in the legend's order (the API's bucket → the mockup's colour key) */
    var SEG = [['paid', 'paid', 'Paid', 'The money has been taken'], ['bank', 'bank', 'With the bank', 'Direct debits requested, not confirmed yet'],
        ['dd', 'dd', 'Next direct debit', ''], ['due', 'due', 'To pay', 'Nobody is collecting these yet'], ['attn', 'failed', 'Failed or on hold', 'Waiting for you to decide']];
    var PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['week', 'This week'],
        ['month', 'This month'], ['last', 'Last month'], ['all', 'All time']];
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var WHO = [
        ['superadmin', '<b>Everything here:</b> see every invoice and payment, take a payment, record cash or a bank transfer, settle a direct debit that is on hold, refund a card payment, <b>void an invoice</b>, <b>collect the direct debit now</b>, and see <b>what each payment cost</b> (the Stripe, GoCardless and ToAviate fees) and what reaches the club’s bank.'],
        ['accounts', 'The same as club super admins on these three pages. This is the role for whoever keeps the club’s books.'],
        ['manager', 'The same as club super admins on these three pages, voiding, the fees and “Collect now” included.'],
        ['ops', 'Reach the invoices as <b>Ops → Take payment</b>: find an invoice, take the payment, record cash or a transfer, and tie or release a direct debit on hold. No figures, no Payments or Direct debit tab, no refund, no voiding, no fees.', 'part'],
        ['instructor', 'Can’t open these pages. At the desk they can still take a card-machine payment when they book a flight in.', 'no'],
        ['member', 'See and pay their own invoices in My Account → Invoices. They never see fees or other members.', 'part'],
        ['staff', 'ToAviate staff can do everything here, a member’s saved card included, and they alone switch a club between test and live.']
    ];
    var TABS = [{ k: 'invoices', ic: 'fa-file-invoice-dollar', t: 'Invoices', st: 'dashboard.v2.mc_invoices' },
        { k: 'payments', ic: 'fa-credit-card', t: 'Payments', st: 'dashboard.v2.mc_payments' },
        { k: 'dd', ic: 'fa-university', t: 'Direct debit', st: 'dashboard.v2.mc_direct_debit' }];

    var K = {
        KIND: KIND, PAY: PAY, METHOD: METHOD, RUN: RUN, SEG: SEG, PERIODS: PERIODS, WHO: WHO, TABS: TABS,
        r2: r2, sum: sum, esc: esc, first: first, inv: inv, pay: pay, method: method, run: run, kind: kind, cardWords: cardWords, cardHow: cardHow,
        range: range, periodWords: periodWords, quickRange: quickRange, cycleWords: cycleWords, lc: lc
    };
    return K;

    function r2(n) { return Math.round((+n || 0) * 100) / 100; }
    function sum(list, key) { return r2((list || []).reduce(function (n, x) { return n + (+x[key || 'amount'] || 0); }, 0)); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function first(m) { return (m && (m.first_name || String(m.name || '').split(' ')[0])) || 'the member'; }
    function lc(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    /* one invoice's word (McPay's, the same as Take payment and My Account) */
    function inv(st) { var w = McPay.WORDS[st] || ['muted', st ? String(st) : 'Unknown', 'fa-question-circle']; return { tone: w[0], t: w[1], ic: w[2] }; }
    function pay(p) { var w = PAY[p && p.st] || ['muted', (p && p.status) || 'Unknown', 'fa-question-circle']; return { tone: w[0], t: w[1], ic: w[2] }; }
    function method(m) { var w = METHOD[m] || METHOD.other; return { t: w[0], ic: w[1] }; }
    function run(st) { var w = RUN[st] || ['muted', st || 'Unknown', 'fa-question-circle']; return { tone: w[0], t: w[1], ic: w[2] }; }
    function kind(k) { var w = KIND[k] || ['fee', 'fa-receipt', k || 'Invoice']; return { cls: w[0], ic: w[1], t: w[2] }; }
    function cardWords(p) { return McFmt.card(p && p.card); }   // "Visa debit •••• 4242" (Q160: one wording, McFmt.card)
    /* Q160: how it was taken, from what the payment keeps (card.how: saved | typed | machine) — '' when it doesn't say */
    function cardHow(p) {
        var h = p && p.card && p.card.how;
        return h === 'machine' ? 'Card machine' : h === 'saved' ? first(p.member) + '’s saved card' : h === 'typed' ? 'Card typed in' : '';
    }

    /* "7 Oct to 6 Nov 2026" · "1 to 6 Nov 2026" · "Fri 6 Nov 2026" · "Mon 2 to Fri 6 Nov 2026" (the mockup's PERIODS sub-lines) */
    function range(from, to, withDays) {
        var a = McFmt.pd(from), b = McFmt.pd(to);
        if (!a || !b) { return ''; }
        if (from === to) { return McFmt.dayLong(from); }
        var bTxt = (withDays ? McFmt.day(to) : b.getDate() + ' ' + MON[b.getMonth()]) + ' ' + b.getFullYear();
        if (a.getFullYear() !== b.getFullYear()) { return McFmt.date(from) + ' to ' + bTxt; }
        if (a.getMonth() !== b.getMonth()) { return (withDays ? McFmt.day(from) : a.getDate() + ' ' + MON[a.getMonth()]) + ' to ' + bTxt; }
        return (withDays ? McFmt.day(from).replace(/ \w+$/, '') : a.getDate()) + ' to ' + bTxt;
    }
    /* the dates a quick choice covers today (the server counts the same: "7" = the last 7 days today included) */
    function quickRange(k) {
        var t = McFmt.today(), d = McFmt.pd(t), dow = (d.getDay() + 6) % 7;
        switch (k) {
            case 'today': return [t, t];
            case 'yesterday': var y = McFmt.addDays(t, -1); return [y, y];
            case '7': return [McFmt.addDays(t, -6), t];
            case '30': return [McFmt.addDays(t, -29), t];
            case 'week': return [McFmt.addDays(t, -dow), t];
            case 'month': return [t.slice(0, 8) + '01', t];
            case 'last': var f = McFmt.addMonths(t.slice(0, 8) + '01', -1); return [f, McFmt.addDays(t.slice(0, 8) + '01', -1)];
        }
        return [null, null];
    }
    /* what a period button says: [label, dates] */
    function periodWords(key, from, to, noun) {
        var p = PERIODS.filter(function (x) { return x[0] === key; })[0];
        if (key === 'all') { return ['All time', 'every ' + (noun || 'invoice')]; }
        if (!p || key === 'custom') { return ['Chosen dates', range(from, to)]; }
        var r = from && to ? [from, to] : quickRange(key);
        return [p[1], range(r[0], r[1], key === 'week')];
    }
    function cycleWords(cycle) { return cycle === 'daily' ? 'Every day.' : cycle === 'weekly' ? 'Every Monday.' : cycle === 'monthly' ? 'On the last day of each month.' : 'No collection day is set.'; }
}

/* ═════════════ McMoneyPage — what the three pages share: the page bar (tabs, Export, New sale, "Needs you"), the period
   button, going to a member's page, the PDF, and the URL kept in step (replace, never push) ═════════════ */
app.factory('McMoneyPage', McMoneyPage);
McMoneyPage.$inject = ['$state', '$stateParams', '$timeout', '$document', '$log', 'McFmt', 'McClub', 'McRoles', 'McMoneyKit', 'McMoneyData', 'ToastService'];
function McMoneyPage($state, $stateParams, $timeout, $document, $log, McFmt, McClub, McRoles, McMoneyKit, McMoneyData, ToastService) {
    var K = McMoneyKit;
    return { setup: setup };

    function setup(vm, $scope, page, onPeriod) {
        vm.page = page;                         // invoices | take | payments | dd
        vm.ops = page === 'take';
        vm.tabs = K.TABS;
        vm.who = K.WHO;
        vm.money = function (n) { return McFmt.money(n, vm.cur); };
        vm.plural = McFmt.plural;
        vm.day = McFmt.day; vm.date = McFmt.date; vm.dayLong = McFmt.dayLong; vm.time = McFmt.time;
        vm.lc = K.lc; vm.first = K.first;
        vm.cur = McClub.currency();

        vm.tab = function (t) {
            if (t.k === vm.page || (t.k === 'invoices' && vm.ops)) { return; }
            $state.go(t.st, {});
        };
        /* Export opens Accounting → Export (the accounting package's page when it is built; the classic one until then) */
        vm.exportGo = function () { $state.go('dashboard.manage_club.accounting_export'); };
        /* New sale opens Ops → Shop: a sale becomes an invoice, and the payment is taken straight away */
        vm.newSale = function () { $state.go($state.get('dashboard.v2.mc_shop') ? 'dashboard.v2.mc_shop' : 'dashboard.manage_club.the_shop'); };
        vm.settingsGo = function (card) { $state.go($state.get('dashboard.v2.mc_settings') ? 'dashboard.v2.mc_settings' : 'dashboard.manage_club.settings', card ? { card: card } : {}); };

        /* "Needs you": a row that points at this page is applied here; another page is opened; a page not built yet → its classic twin */
        vm.needGo = function (n) {
            if (!n) { return; }
            var st = n.state || n.page_state, p = angular.copy(n.params || {});
            if (st === 'dashboard.v2.mc_take_payment' && !vm.ops && page === 'invoices') { st = 'dashboard.v2.mc_invoices'; }
            if (st === 'dashboard.v2.mc_invoices' && vm.ops) { st = 'dashboard.v2.mc_take_payment'; }
            if (st === $state.current.name && vm.applyNeed) { vm.applyNeed(p); return; }
            if (st === 'dashboard.v2.mc_member' && !$state.get(st)) { $state.go('dashboard.manage_club.edit_member', { member_id: p.member_id }); return; }
            if (st && $state.get(st)) { $state.go(st, p); }
        };

        /* the member's own page (members.id from the members list: the money reads carry the user id) */
        vm.memberPage = function (m, ev) {
            if (ev) { ev.stopPropagation(); }
            if (!m || m.guest || vm.memberBusy) { return; }
            vm.memberBusy = true;
            McMoneyData.memberId(vm.club, m).then(function (id) {
                vm.memberBusy = false;
                if (!id) { ToastService.warning('The member’s page could not be opened', 'Find ' + (m.name || 'them') + ' in Ops → Members.'); return; }
                if ($state.get('dashboard.v2.mc_member')) { $state.go('dashboard.v2.mc_member', { member_id: id, tab: 'money' }); }
                else { $state.go('dashboard.manage_club.edit_member', { member_id: id }); }
            });
        };

        vm.pdf = function (i, ev) {
            if (ev) { ev.stopPropagation(); }
            if (!i || vm.pdfBusy) { return; }
            vm.pdfBusy = i.id;
            McMoneyData.pdf(i.id).then(function (res) {
                vm.pdfBusy = null;
                if (!res.success) { ToastService.error('Download failed', 'The PDF of ' + (i.number || 'this invoice') + ' could not be made just now. Try again in a moment.'); return; }
                try {
                    var h = res.headers ? res.headers() : {};
                    var blob = new Blob([res.data], { type: h['content-type'] || 'application/pdf' });
                    var url = window.URL.createObjectURL(blob), a = document.createElement('a');
                    a.href = url; a.download = h['x-filename'] || ((i.number || 'invoice') + '.pdf'); a.style.display = 'none';
                    document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    $timeout(function () { window.URL.revokeObjectURL(url); }, 1000);
                } catch (e) {
                    $log.info('Invoice download failed', e);
                    ToastService.error('Download failed', 'Your browser could not save the PDF.');
                }
            });
        };

        /* the URL follows the page (replace: the back button leaves the page, it does not step through filters).
           e2e 22 Nov 2026 (SHARED.md: books): the first sync ran inside the arrival transition, before the browser had the new URL,
           so its replace overwrote the history entry of the page the person came FROM and Back left the app. Until the arrival has
           finished (the next tick) the syncs wait, and only the latest is applied. */
        var urlArrived = false, urlPending = null, urlTimer = null, urlState = $state.current.name;
        function goUrl(params) { $state.go($state.current.name, params, { location: 'replace', notify: false, inherit: false }); }
        vm.syncUrl = function (params) {
            if (urlArrived) { goUrl(params); return; }
            urlPending = params;
            if (!urlTimer) { urlTimer = $timeout(function () { urlArrived = true; if ($state.current.name === urlState) { goUrl(urlPending); } }, 0); }
        };

        /* ── the period button: seven quick choices + All time, and two dates (By the date it was raised) ── */
        if (onPeriod) {
            var key = String($stateParams.period || '30');
            var valid = K.PERIODS.some(function (x) { return x[0] === key; }) || key === 'custom';
            vm.per = { key: valid ? key : '30', from: $stateParams.from || null, to: $stateParams.to || null, open: false };
            if (($stateParams.from || $stateParams.to) && !$stateParams.period) { vm.per.key = 'custom'; }
            if (vm.per.key === 'custom' && !(vm.per.from && vm.per.to)) { vm.per.key = '30'; }
            vm.perOpts = { allowPast: true, shortcuts: false };
            vm.perList = K.PERIODS.map(function (x) { var w = K.periodWords(x[0], null, null, page === 'payments' ? 'payment' : 'invoice'); return { k: x[0], t: x[1], s: w[1] }; });
            vm.perWords = function () {
                var p = vm.perSrv || {};
                return K.periodWords(vm.per.key, p.from || vm.per.from, p.to || vm.per.to, page === 'payments' ? 'payment' : 'invoice');
            };
            vm.perToggle = function () {
                vm.per.open = !vm.per.open;
                if (vm.per.open) {
                    var r = vm.per.key === 'custom' ? [vm.per.from, vm.per.to] : vm.per.key === 'all' ? [McFmt.addDays(McFmt.today(), -29), McFmt.today()] : K.quickRange(vm.per.key);
                    vm.per.dFrom = (vm.perSrv && vm.perSrv.from) || r[0]; vm.per.dTo = (vm.perSrv && vm.perSrv.to) || r[1]; vm.per.err = '';
                }
            };
            vm.perPick = function (k) {
                vm.per.open = false;
                if (k === vm.per.key && k !== 'custom') { return; }
                vm.per.key = k; vm.per.from = null; vm.per.to = null;
                onPeriod();
            };
            vm.perShow = function () {
                var a = vm.per.dFrom, b = vm.per.dTo;
                if (!a || !b) { vm.per.err = 'Choose both dates'; return; }
                if (a > b) { var t = a; a = b; b = t; }
                vm.per.open = false; vm.per.key = 'custom'; vm.per.from = a; vm.per.to = b;
                onPeriod();
            };
            vm.perParams = function () { return vm.per.key === 'custom' ? { period: 'custom', from: vm.per.from, to: vm.per.to } : { period: vm.per.key }; };
            vm.perUrl = function () { return vm.per.key === 'custom' ? { period: null, from: vm.per.from, to: vm.per.to } : { period: vm.per.key === '30' ? null : vm.per.key, from: null, to: null }; };
            var onKey = function (e) {
                if ((e.key === 'Escape' || e.keyCode === 27) && vm.per.open && !document.querySelector('.tadp-pop--open')) { $scope.$apply(function () { vm.per.open = false; }); }
            };
            $document.on('keydown', onKey);
            $scope.$on('$destroy', function () { $document.off('keydown', onKey); });
        }

        /* a row opened from another tab / a link: put it in the middle of the screen once it is drawn */
        vm.reveal = function (id) {
            $timeout(function () { var el = document.getElementById(id); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 120);
        };
        /* Enter / Space on a span that acts as a button (a row's "Take payment": a button can't sit inside the row's button) */
        vm.keyAct = function (ev, name, a, b) { var k = ev.which || ev.keyCode; if ((k === 13 || k === 32) && angular.isFunction(vm[name])) { ev.preventDefault(); ev.stopPropagation(); vm[name](a, b); } };
    }
}

/* ═════════════ Invoices (Accounting) and Take payment (Ops): one controller, two variants ═════════════ */
app.controller('McMoneyInvoicesController', McMoneyInvoicesController);
McMoneyInvoicesController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McMoneyData', 'McMoneyKit', 'McMoneyPage', 'McPay', 'McRoles', 'McClub', 'McFmt', 'McFleet', 'ToastService'];
function McMoneyInvoicesController($scope, $state, $stateParams, $timeout, McMoneyData, McMoneyKit, McMoneyPage, McPay, McRoles, McClub, McFmt, McFleet, ToastService) {
    var vm = this, K = McMoneyKit, seq = 0, pageNo = 1, PER = 50, searchTimer = null, ac = {};
    var ops = $state.current.name === 'dashboard.v2.mc_take_payment';
    McMoneyPage.setup(vm, $scope, ops ? 'take' : 'invoices', function () { load(); });
    vm.club = ops ? (McClub.id('ops') || McClub.id('accounting')) : McClub.id('accounting');

    /* someone without the Accounting area reaches the invoices as Ops → Take payment (mockup: "whatever 'Opened from' says") */
    if (!ops && !(vm.club && McRoles.can('accounting', vm.club))) { toTake(); return; }
    function toTake() { $state.go('dashboard.v2.mc_take_payment', angular.extend({}, $stateParams, { filter: $stateParams.filter || null }), { location: 'replace' }); }

    vm.filter = $stateParams.filter || (ops ? 'due' : 'all');
    vm.q = $stateParams.q || '';
    vm.openId = +$stateParams.open || 0;
    vm.det = {};                    // invoice id → the opened row's read
    vm.loading = true; vm.rows = null; vm.err = null; vm.can = {};
    vm.hold = {};                   // invoice id → the chosen answer
    vm.voiding = null;              // { id, why, err, busy }
    vm.bar = ops ? { icon: 'fa-cash-register', area: 'ops', title: 'Take payment', sub: 'Find the invoice, then take the money' }
        : { icon: 'fa-file-invoice-dollar', area: 'accounting', title: 'Invoices', sub: 'What ' + (McClub.title(vm.club) || 'the club') + ' has charged, and where each one stands' };
    vm.CHIPS = [['all', 'All'], ['attn', 'Needs you'], ['due', 'To pay'], ['dd', 'Next direct debit'], ['bank', 'With the bank'], ['paid', 'Paid'], ['out', 'Voided or refunded']];

    McRoles.load(vm.club);
    McClub.load().then(function () { if (!ops) { vm.bar.sub = 'What ' + (McClub.title(vm.club) || 'the club') + ' has charged, and where each one stands'; } });
    /* the aircraft chips' colours and types (the scheduler's), when the fleet can be read */
    McFleet.list(vm.club).then(function (rows) { (rows || []).forEach(function (a) { ac[a.id] = a; ac[a.reg] = a; }); decorate(vm.rows || []); }, angular.noop);

    /* ── the list ── */
    function params(extra) {
        return angular.extend({ filter: vm.filter, q: (vm.q || '').trim(), page: pageNo, per: PER }, vm.perParams(), extra || {});
    }
    function load(append) {
        var my = ++seq;
        if (append) { pageNo++; vm.moreBusy = true; } else { pageNo = 1; vm.busy = true; }
        sync();
        McMoneyData.invoices(vm.club, params()).then(function (d) {
            if (my !== seq) { return; }
            vm.busy = false; vm.moreBusy = false; vm.loading = false;
            if (!d || d.success === false) {
                if (append) { pageNo--; ToastService.handledInline(); ToastService.error('More invoices could not be read', 'Try again in a moment.'); return; }
                vm.err = errOf(d); ToastService.handledInline(); return;
            }
            vm.err = null;
            vm.d = d; vm.cur = d.currency || vm.cur; vm.can = d.can || {}; vm.mode = d.mode;
            vm.perSrv = d.period;
            if (!ops && d.figures === null) { toTake(); return; }        // the server says: no Accounting area here
            vm.fig = d.figures; vm.counts = d.counts || {}; vm.needs = d.needs || []; vm.next = d.next_collection || null;
            var rows = decorate(d.rows || []);
            vm.rows = append ? (vm.rows || []).concat(rows) : rows;
            vm.total = d.total || 0; vm.more = !!d.more;
            split();
            drawSummary();
            if (!append && !(vm.counts.all > 0)) { checkFresh(); } else { vm.fresh = false; }
            if (vm.openId && !append) { openAfterLoad(); }
        });
    }
    function errOf(d) {
        var e = d && d.error;
        if (e === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: (d.message && typeof d.message === 'string') ? d.message : 'Invoices are for Ops and Accounting staff, admins and super admins.' }; }
        if (e === 'NOT_A_MEMBER' || e === 'NOT_FOUND') { return { icon: 'fa-building', title: 'Not one of your clubs', text: 'Choose one of your clubs at the top of the page.' }; }
        return { icon: 'fa-wifi', title: 'The invoices could not be read', text: 'Check the connection, then try again.', retry: true };
    }
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    /* nothing in this period: has the club ever invoiced anything? (a new club gets its own empty page) */
    function checkFresh() {
        if (vm.per.key === 'all' && !vm.q && vm.filter === 'all') { vm.fresh = !(vm.total > 0); return; }
        McMoneyData.invoices(vm.club, { period: 'all', per: 1 }).then(function (d) { vm.fresh = !!(d && d.success !== false && !(d.total > 0)); });
    }
    function decorate(rows) {
        rows.forEach(function (i) {
            i._w = K.inv(i.st);
            i._k = K.kind(i.kind);
            i._out = i.bucket === 'out';
            i._take = !!i.can_take && i.st !== 'dd';   // a "Not a member" row too (Q45: McPay's guest mode)
            i._decide = i.st === 'held';
            var a = ac[+i.plane_id] || ac[i.reg] || null;
            i._ac = i.reg ? { reg: i.reg, c: a && a.c ? a.c : '', type: a ? a.type : '', model: a ? (a.model || a.type) : '' } : null;
        });
        return rows;
    }
    /* "Needs you" first (filter All, no search), then everything else, newest first */
    function split() {
        var first = vm.d && vm.d.needs_first;
        vm.attnRows = first ? vm.rows.filter(function (i) { return i.bucket === 'attn'; }) : [];
        vm.restRows = first ? vm.rows.filter(function (i) { return i.bucket !== 'attn'; }) : vm.rows;
        vm.attnN = first ? (vm.counts.attn || vm.attnRows.length) : 0;
        vm.restN = first ? Math.max(0, vm.total - vm.attnN) : vm.total;
        /* the group headers ride on the rows (one ng-repeat keeps the order the server chose) */
        (vm.rows || []).forEach(function (r) { r._head = null; });
        if (vm.attnRows.length) { vm.attnRows[0]._head = 'attn'; if (vm.restRows.length) { vm.restRows[0]._head = 'rest'; } }
    }
    vm.countLine = function () {
        if (!vm.d) { return ''; }
        var n = '<b>' + McFmt.plural(vm.total, 'invoice') + '</b>';
        if (!(vm.q || '').trim() && vm.filter === 'all') { return n + ', newest first'; }
        var amt = null;
        if (!vm.more) { amt = K.sum(vm.rows); }
        else if (!(vm.q || '').trim() && vm.fig) { amt = vm.filter === 'out' ? vm.fig.out.amount : (vm.fig.buckets[vm.filter] || {}).amount; }
        return n + (amt != null ? ' · ' + vm.money(amt) : '');
    };
    vm.chips = function () {
        var c = vm.counts || {};
        return vm.CHIPS.filter(function (x) { return x[0] === 'all' || c[x[0]] || vm.filter === x[0]; });
    };
    vm.setFilter = function (f) {
        if (vm.filter === f) { return; }
        vm.filter = f; vm.openId = 0; vm.voiding = null;
        load();
    };
    vm.search = function () {
        if (searchTimer) { $timeout.cancel(searchTimer); }
        searchTimer = $timeout(function () { vm.openId = 0; load(); }, 300);
    };
    vm.loadMore = function () { if (!vm.moreBusy) { load(true); } };
    vm.showAll = function () { vm.q = ''; vm.filter = 'all'; vm.openId = 0; load(); };
    /* a "Needs you" row that points at this page: its filter and period, here */
    vm.applyNeed = function (p) {
        if (p.period && p.period !== vm.per.key) { vm.per.key = p.period; vm.per.from = null; vm.per.to = null; }
        vm.filter = p.filter || 'all'; vm.q = ''; vm.openId = 0;
        load();
    };
    function sync() {
        vm.syncUrl(angular.extend({ filter: vm.filter === (ops ? 'due' : 'all') ? null : vm.filter, q: (vm.q || '').trim() || null, open: vm.openId || null }, vm.perUrl()));
    }

    /* ── the summary: one figure, one bar split five ways, the legend that filters ── */
    function drawSummary() {
        var f = vm.fig;
        if (!f) { vm.segs = []; vm.legend = []; return; }
        var next = vm.next && vm.next.date ? 'Goes out ' + McFmt.day(vm.next.date) : 'Goes out with the next collection';
        vm.legend = K.SEG.map(function (s) {
            var b = f.buckets[s[0]] || { amount: 0, count: 0 };
            return { f: s[0], k: s[1], t: s[2], v: b.amount, n: b.count, s: s[0] === 'dd' ? next : s[3] };
        });
        vm.segs = vm.legend.filter(function (s) { return s.v > 0; }).map(function (s) {
            return { f: s.f, k: s.k, w: '--w:' + Math.max(1, Math.round(s.v)), label: s.t + ', ' + vm.money(s.v) + ', ' + McFmt.plural(s.n, 'invoice') };
        });
    }

    /* ── a row opened in place ── */
    vm.toggle = function (i) {
        vm.voiding = null; vm.holdErr = '';
        if (vm.openId === i.id) { vm.openId = 0; sync(); return; }
        slot(i.id);
        vm.openId = i.id; sync();
        read(i.id);
    };
    /* one slot per invoice, never replaced (the opened row's template keeps an alias to it) */
    function slot(id) { return vm.det[id] || (vm.det[id] = { loading: false, err: '', d: null }); }
    function read(id, force) {
        var X = slot(id);
        if (X.d && !X.err && !force) { return; }
        X.loading = !X.d; X.err = '';
        McMoneyData.invoice(vm.club, id).then(function (d) {
            X.loading = false;
            if (!d || d.success === false) { X.err = McPayWhy(d, 'This invoice could not be read.'); ToastService.handledInline(); return; }
            X.d = shapeDetail(d);
            var row = (vm.rows || []).filter(function (r) { return r.id === id; })[0];
            if (row && d.invoice) { angular.extend(row, decorate([d.invoice])[0]); split(); }
        });
    }
    function McPayWhy(d, dflt) { var m = d && d.message; return (typeof m === 'string' && m && !/^\s*</.test(m)) ? m : dflt; }
    vm.retryDetail = function (id) { read(id, true); };
    function openAfterLoad() {
        var id = vm.openId, here = (vm.rows || []).some(function (r) { return r.id === id; });
        if (!here) { return; }
        slot(id); read(id);
        vm.reveal('acc-i-' + id);
    }
    /* the opened invoice, in the mockup's words */
    function shapeDetail(d) {
        var i = d.invoice || {}, m = d.member || i.member || {}, first = K.first(m), det = d.detail || {}, next = d.next_collection || vm.next || {};
        var day = next.date ? McFmt.day(next.date) : 'the next collection';
        d._w = K.inv(i.st); d._k = K.kind(i.kind);
        d._first = first;
        d._facts = [];
        (d.flights || []).forEach(function (f, n) {
            var place = function (x) { return x && (x.title || x.icao) ? String(x.title || x.icao).replace(/ (Aerodrome|Airport|Airfield)$/, '') : ''; };
            var from = place(f.from), to = place(f.to), route = from && to ? (from === to ? from + ' local' : from + ' to ' + to) : (from || to);
            var pre = (d.flights.length > 1 ? 'Leg ' + (n + 1) + ' · ' : '');
            d._facts.push([pre + 'Flown', McFmt.dayLong(f.date) + (route ? ' · ' + route : '')]);
            var off = String(f.brakes_off || '').slice(0, 5), on = String(f.brakes_on || '').slice(0, 5);
            if (off && on) { d._facts.push([pre + 'Brakes off to on', off + ' to ' + on + ' · ' + hmBetween(f.brakes_off, f.brakes_on)]); }
            var c = f.crew || {}, crew = [];
            if (c.instructor && c.put) { crew.push(c.put.name + ' with ' + c.instructor.name); }
            else if (c.pic) { crew.push(c.pic.name + (f.authorised_solo ? ' (supervised solo)' : '')); }
            else if (c.put) { crew.push(c.put.name); }
            if (crew.length) { d._facts.push([pre + (c.instructor ? 'Crew' : 'Pilot'), crew.join(', ')]); }
        });
        d._head = (d.flights && d.flights[0] && d.flights[0].reg) ? { reg: d.flights[0].reg, type: d.flights[0].plane_type || '' } : null;
        if (d._head) { var a = ac[d._head.reg]; d._head.c = a && a.c ? a.c : ''; d._head.model = a ? (a.model || a.type) : d._head.type; }
        d._pays = (d.payments || []).map(function (p) {
            var w = K.pay(p), mt = K.method(p.method), cw = K.cardWords(p);   // Q160: the card it was paid with, when kept
            return { p: p, w: w, ic: mt.ic, t: (cw ? (p.method === 'machine' ? 'Card machine · ' : '') + cw : mt.t) + ' · ' + McFmt.day(p.at), s: vm.money(p.amount) + ((p.invoices || []).length > 1 ? ', with ' + McFmt.plural(p.invoices.length - 1, 'other invoice') : '') };
        });
        d._noPay = i.st === 'dd' || i.st === 'held' || i.st === 'small' ? 'No payment yet: it has not gone to the bank.' : i.st === 'voided' ? 'None: it was voided before anything was collected.' : i.st === 'reversal' ? 'None: it is a credit that reverses a voided invoice.' : 'No payment yet.';
        /* the note at the top (invNote) */
        var n = null, f = K.esc(first);
        switch (i.st) {
            case 'issued':
                /* what is on file (the server's on_file; card null = not known, so nothing is claimed) */
                var of = d.on_file, on = !of ? '' : of.dd ? 'a direct debit' : of.card ? 'a saved card' : of.card === false ? 'no payment method' : '';
                n = ['warn', 'fa-exclamation-circle', '<b>To pay.</b> Nobody is collecting this yet. ' + (on && f ? f + ' has ' + on + ' on file. ' : '') + 'Take the payment now' + (d.can && d.can.add_to_dd ? ', or add it to the next direct debit.' : '.')];
                break;
            case 'dd': n = ['info', 'fa-university', 'Goes out with the direct debit on <b>' + day + '</b>, in one payment with ' + f + '’s other invoices. Nothing to do, unless ' + f + ' would rather pay it now.']; break;
            case 'requesting': n = ['info', 'fa-university', '<b>Asked for again.</b> It goes to ' + f + '’s bank with the direct debit on ' + day + '. If the bank refuses again, it comes back to “Needs you”.']; break;
            case 'requested': n = ['info', 'fa-university', '<b>With the bank.</b> ' + (det.requested_on ? 'Requested from ' + f + '’s bank on ' + McFmt.day(det.requested_on) + '. ' : '') + 'The answer usually comes within three working days; there is nothing to do until then.']; break;
            case 'confirming': n = ['info', 'fa-hourglass-half', '<b>Being confirmed.</b> A payment for it is on its way. There is nothing to do until it is confirmed.']; break;
            case 'paid': n = ['good', 'fa-check-circle', det.paid ? '<b>Paid on ' + McFmt.date(det.paid.on) + '</b>' + (det.paid.how ? ' · ' + K.esc(det.paid.how) : '') + '.' : '<b>Paid.</b>']; break;
            case 'failed': n = ['bad', 'fa-times-circle', '<b>The bank refused this direct debit' + (det.failed && det.failed.on ? ' on ' + McFmt.date(det.failed.on) : '') + '</b>' + (det.failed && det.failed.why ? ': ' + K.esc(det.failed.why) : '') + '. It is not tried again by itself. Take the payment another way' + (d.can && d.can.ask_again ? ', or ask the bank again.' : '.')]; break;
            case 'cancelled': n = ['bad', 'fa-times-circle', '<b>This could not be collected</b>' + (det.failed && det.failed.why ? ': ' + K.esc(det.failed.why) : '') + (det.failed && det.failed.on ? ' on ' + McFmt.date(det.failed.on) : '') + '. ' + f + ' has no direct debit now, so take the payment another way. A new direct debit is set up in My Account.']; break;
            case 'charged_back': n = ['bad', 'fa-undo', '<b>Charged back</b>' + (det.failed && det.failed.on ? ' on ' + McFmt.date(det.failed.on) : '') + (det.failed && det.failed.why ? ': ' + K.esc(det.failed.why) : '') + '. ' + f + '’s bank took the money back. Take the payment another way.']; break;
            case 'voided':
                var v = det.voided || {};
                n = ['', 'fa-ban', '<b>Voided' + (v.on ? ' on ' + McFmt.date(v.on) : '') + '</b>' + (v.by && v.by.name ? ' by ' + K.esc(v.by.name) : '') + (v.why ? ': “' + K.esc(v.why) + '”' : '') + '. Nothing is owed and nothing was collected.'
                    + (i.status === 'credited' ? ' Its month was closed, so ' + (v.credit && v.credit.number ? 'credit ' + K.esc(v.credit.number) + (v.credit.credit_note_number ? ' (' + K.esc(v.credit.credit_note_number) + ')' : '') : 'a credit') + ' dated on the day it was voided reverses it. Neither is counted here; the credit is in the books (Accounting).' : '')];
                break;
            /* Q27 (owner, 21 Nov 2026): the credit invoice of a void in a closed month — out of the figures, in the books */
            case 'reversal':
                var rv = det.reverses || {};
                n = ['', 'fa-undo', '<b>Credit for a void.</b> It reverses ' + (rv.number ? K.esc(rv.number) : 'an invoice') + (rv.month ? ', voided after ' + K.esc(rv.month) + ' was closed' : '') + (rv.why ? ': “' + K.esc(rv.why) + '”' : '') + '. Neither is counted in these figures; the credit is in the books (Accounting) in the month it was made.'];
                break;
            case 'refunded': n = ['', 'fa-undo', '<b>Refunded.</b> The payment went back to the card it came from: see the payment below.']; break;
            case 'small': n = ['warn', 'fa-hourglass-half', '<b>Under £1.00.</b> A direct debit can’t collect less than £1.00, so this has waited ' + (det.small ? McFmt.plural(det.small.waited_days, 'day') : 'a while') + ' for another of ' + f + '’s invoices to go out with. Leave it and it goes with the next one, ' + (vm.can.void ? 'or void it.' : 'or ask an admin, a super admin or accounting staff to void it.')]; break;
        }
        /* account credit beside a direct debit (21 Nov 2026): the server's words for the two parts, or that the credit went back */
        if (n && det.credit_dd && det.credit_dd.words) { n[2] += ' <span data-e2e="acc-credit-dd">' + K.esc(det.credit_dd.words) + '.</span>'; }
        d._note = n;
        /* the hold: "is this the same money?" */
        if (i.st === 'held' && det.hold) {
            var ps = det.hold.payments || [], hp = ps.filter(function (x) { return x.can_link; })[0] || ps[0] || null;
            d._hold = hp ? { p: hp, w: K.pay(hp), more: Math.max(0, ps.length - 1), can: !!det.hold.can_link && !!(hp && hp.can_link) } : null;
            d._holdWhy = hp ? hp.why : '';
        }
        return d;
    }
    function hmBetween(a, b) {
        var p = function (s) { var x = String(s || '').split(':').map(Number); return (x[0] || 0) * 60 + (x[1] || 0) + (x[2] || 0) / 60; };
        var m = Math.round(p(b) - p(a)); if (m < 0) { m += 1440; }
        return Math.floor(m / 60) + ':' + McFmt.p2(m % 60);
    }

    /* ── take a payment (McPay: Take payment + the card machine) ── */
    vm.take = function (i, ev) {
        if (ev) { ev.stopPropagation(); }
        if (!i || !i.can_take) { return; }
        // Q45 (owner, 21 Nov 2026): a buyer who is not a member ("Not a member") pays through McPay's guest mode — the card
        // machine, a card typed in, cash for exactly this sale; nothing a member has
        McPay.take({ club_id: vm.club, user_id: i.member.user_id, guest: !!i.member.guest, invoices: [i.id], name: i.member.name, onDone: function () { refreshAfter(i.id); } });
    };
    function refreshAfter(id) {
        load();
        if (id && vm.openId === id) { read(id, true); }
        else if (id && vm.det[id]) { vm.det[id].d = null; }
    }

    /* ── void, with a reason (accounting staff) ── */
    vm.voidAsk = function (i) { vm.voiding = { id: i.id, why: '', err: '', note: '', busy: false }; $timeout(function () { var el = document.getElementById('acc-void-why'); if (el) { el.focus(); } }, 60); };
    vm.voidKeep = function () { vm.voiding = null; };
    vm.voidGo = function (i) {
        var V = vm.voiding;
        if (!V || V.busy) { return; }
        V.err = ''; V.note = '';
        if (!(V.why || '').trim()) { V.err = 'Say why, so the next person understands'; return; }
        V.busy = true;
        McMoneyData.voidInvoice(vm.club, i.id, V.why.trim()).then(function (d) {
            V.busy = false;
            if (!d || d.success === false) {
                ToastService.handledInline();
                if (d && d.error === 'VALIDATION_ERROR' && d.field === 'reason') { V.err = McPayWhy(d, 'Say why, so the next person understands'); return; }
                V.note = d && d.error === 'NOT_VOIDABLE' ? McPayWhy(d, 'It can’t be voided now: it is paid or with the bank. Refund it instead.')
                    : d && d.error === 'PAYMENT_IN_PROGRESS' ? McPayWhy(d, 'A card machine payment for it was started a moment ago. Cancel that first.')
                    : d && d.error === 'CONFLICT' ? 'It changed while you were looking at it. The page has been read again.'
                    : McPayWhy(d, 'It was not voided. Try again.');
                if (d && (d.error === 'CONFLICT' || d.error === 'ALREADY_VOIDED')) { refreshAfter(i.id); }
                return;
            }
            vm.voiding = null;
            ToastService.success(i.number + ' is voided', d.credited ? (d.message || 'Its month is closed, so a credit dated today reverses it.') : K.first(i.member) + ' owes nothing for it.');
            refreshAfter(i.id);
        });
    };

    /* ── a direct debit on hold: is this the same money? ── */
    vm.holdPick = function (i, ch) { vm.hold[i.id] = ch; };
    vm.holdLabel = function (i) {
        var ch = vm.hold[i.id], day = vm.next && vm.next.date ? McFmt.day(vm.next.date) : 'the next collection';
        return ch === 'link' ? 'Tie it to that payment' : ch === 'release' ? 'Collect it on ' + day : ch === 'void' ? 'Void the invoice' : 'Choose one of the three';
    };
    vm.holdGo = function (i) {
        var ch = vm.hold[i.id], D = vm.det[i.id] && vm.det[i.id].d;
        if (!ch || vm.holdBusy) { return; }
        var body = { action: ch };
        if (ch === 'link') { body.payment_id = D && D._hold ? D._hold.p.payment_id : 0; }
        vm.holdBusy = true; vm.holdErr = '';
        McMoneyData.hold(vm.club, i.id, body).then(function (d) {
            vm.holdBusy = false;
            if (!d || d.success === false) { ToastService.handledInline(); vm.holdErr = McPayWhy(d, 'Nothing was changed. Try again.'); if (d && d.error === 'CONFLICT') { refreshAfter(i.id); } return; }
            var day = d.next_collection && d.next_collection.date ? McFmt.day(d.next_collection.date) : (vm.next && vm.next.date ? McFmt.day(vm.next.date) : 'the next collection');
            ToastService.success(ch === 'link' ? i.number + ' is tied to that payment' : ch === 'release' ? i.number + ' goes out with the direct debit on ' + day : i.number + ' is voided',
                ch === 'link' ? 'Nothing more is collected.' : ch === 'release' ? 'It is not held for that payment again.' : 'Nothing is collected.');
            delete vm.hold[i.id];
            refreshAfter(i.id);
        });
    };

    /* a payment that paid it: the Payments tab, that payment open */
    vm.openPay = function (x, i) {
        if (!vm.can.payments) { return; }
        $state.go('dashboard.v2.mc_payments', { open: x.p.id, q: i.number, period: 'all' });
    };

    $scope.$on('$destroy', function () { if (searchTimer) { $timeout.cancel(searchTimer); } seq++; });
    load();
}

/* ═════════════ Payments (Accounting) ═════════════ */
app.controller('McMoneyPaymentsController', McMoneyPaymentsController);
McMoneyPaymentsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McMoneyData', 'McMoneyKit', 'McMoneyPage', 'McPay', 'McRoles', 'McClub', 'McFmt', 'ToastService', 'McCreditOff'];
function McMoneyPaymentsController($scope, $state, $stateParams, $timeout, McMoneyData, McMoneyKit, McMoneyPage, McPay, McRoles, McClub, McFmt, ToastService, McCreditOff) {
    var vm = this, K = McMoneyKit, seq = 0, pageNo = 1, PER = 50, searchTimer = null;
    McMoneyPage.setup(vm, $scope, 'payments', function () { load(); });
    vm.club = McClub.id('accounting');
    if (!(vm.club && McRoles.can('accounting', vm.club))) { $state.go('dashboard.v2.mc_take_payment', {}, { location: 'replace' }); return; }
    McRoles.load(vm.club);

    vm.bar = { icon: 'fa-credit-card', area: 'accounting', title: 'Payments', sub: 'Money that came in, is on its way, or went back' };
    /* E1 (22 Nov 2026): money the club paid back itself, outside ToAviate, comes off a member's account credit here (the bar's
       "Take credit off": a member search first). It changes no payment on this page. */
    vm.creditOff = function () { McCreditOff.open({ club_id: vm.club }); };
    vm.filter = $stateParams.filter || 'all';
    vm.method = $stateParams.method || null;
    vm.q = $stateParams.q || '';
    vm.openId = +$stateParams.open || 0;
    vm.det = {}; vm.loading = true; vm.rows = null; vm.err = null; vm.rf = null; vm.can = {};
    vm.CHIPS = [['all', 'All'], ['in', 'Paid'], ['way', 'On its way'], ['failed', 'Not paid'], ['back', 'Refunded']];
    vm.METHODS = { dd: 'Direct debit', card: 'Card', machine: 'Card machine', other: 'Cash and transfers' };

    function load(append) {
        var my = ++seq;
        if (append) { pageNo++; vm.moreBusy = true; } else { pageNo = 1; vm.busy = true; }
        sync();
        McMoneyData.payments(vm.club, angular.extend({ filter: vm.filter, method: vm.method, q: (vm.q || '').trim(), page: pageNo, per: PER }, vm.perParams())).then(function (d) {
            if (my !== seq) { return; }
            vm.busy = false; vm.moreBusy = false; vm.loading = false;
            if (!d || d.success === false) {
                if (append) { pageNo--; ToastService.handledInline(); ToastService.error('More payments could not be read', 'Try again in a moment.'); return; }
                vm.err = errOf(d); ToastService.handledInline();
                if (d && d.error === 'FORBIDDEN' && !append) { $state.go('dashboard.v2.mc_take_payment', {}, { location: 'replace' }); }
                return;
            }
            vm.err = null; vm.d = d; vm.cur = d.currency || vm.cur; vm.can = d.can || {}; vm.mode = d.mode; vm.perSrv = d.period;
            vm.fig = d.figures; vm.counts = d.counts || {}; vm.needs = d.needs || []; vm.fees = !!d.fees_shown;
            var rows = decorate(d.rows || []);
            vm.rows = append ? (vm.rows || []).concat(rows) : rows;
            vm.total = d.total || 0; vm.more = !!d.more;
            drawSummary();
            if (!append && !(vm.counts.all > 0)) { checkFresh(); } else { vm.fresh = false; }
            if (vm.openId && !append && vm.rows.some(function (r) { return r.id === vm.openId; })) { slot(vm.openId); read(vm.openId); vm.reveal('acc-p-' + vm.openId); }
        });
    }
    function errOf(d) {
        var e = d && d.error;
        if (e === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: 'Payments are for Accounting staff, admins and super admins.' }; }
        if (e === 'NOT_A_MEMBER' || e === 'NOT_FOUND') { return { icon: 'fa-building', title: 'Not one of your clubs', text: 'Choose one of your clubs at the top of the page.' }; }
        return { icon: 'fa-wifi', title: 'The payments could not be read', text: 'Check the connection, then try again.', retry: true };
    }
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    function checkFresh() {
        if (vm.per.key === 'all' && !vm.q && vm.filter === 'all' && !vm.method) { vm.fresh = !(vm.total > 0); return; }
        McMoneyData.payments(vm.club, { period: 'all', per: 1 }).then(function (d) { vm.fresh = !!(d && d.success !== false && !(d.total > 0)); });
    }
    function decorate(rows) {
        rows.forEach(function (p) {
            p._w = K.pay(p); p._m = K.method(p.method);
            p._bad = p.group === 'failed';
            p._gone = p.st === 'refunded';
            /* what it paid: its invoice, "N invoices", or (cash / a transfer / credit with no invoice yet) the member's account credit */
            p._for = (p.invoices || []).length === 1 ? { ref: p.invoices[0].number } : (p.invoices || []).length ? { t: McFmt.plural(p.invoices.length, 'invoice') }
                : { t: ['cash', 'transfer', 'credit'].indexOf(p.method) > -1 ? 'Account credit' : 'No invoice' };
        });
        return rows;
    }
    function sync() {
        vm.syncUrl(angular.extend({ filter: vm.filter === 'all' ? null : vm.filter, method: vm.method || null, q: (vm.q || '').trim() || null, open: vm.openId || null }, vm.perUrl()));
    }
    vm.chips = function () { var c = vm.counts || {}; return vm.CHIPS.filter(function (x) { return x[0] === 'all' || c[x[0]] || vm.filter === x[0]; }); };
    vm.setFilter = function (f) { if (vm.filter === f) { return; } vm.filter = f; vm.openId = 0; load(); };
    vm.setMethod = function (m) { vm.method = vm.method === m ? null : m; vm.openId = 0; load(); };
    vm.search = function () { if (searchTimer) { $timeout.cancel(searchTimer); } searchTimer = $timeout(function () { vm.openId = 0; load(); }, 300); };
    vm.loadMore = function () { if (!vm.moreBusy) { load(true); } };
    vm.showAll = function () { vm.q = ''; vm.filter = 'all'; vm.method = null; vm.openId = 0; load(); };
    vm.applyNeed = function (p) { vm.filter = p.filter || 'all'; vm.method = null; vm.q = ''; vm.openId = +p.open || 0; load(); };
    vm.countLine = function () {
        if (!vm.d) { return ''; }
        var n = '<b>' + McFmt.plural(vm.total, 'payment') + '</b>';
        if (!(vm.q || '').trim() && vm.filter === 'all' && !vm.method) { return n + ', newest first'; }
        return n + (!vm.more ? ' · ' + vm.money(K.sum(vm.rows)) : '');
    };

    /* ── the summary: came in, by how, on its way / not paid / refunded, and (accounting staff) what reaches the club ── */
    function drawSummary() {
        var f = vm.fig;
        if (!f) { vm.methodTiles = []; vm.alsoTiles = []; return; }
        vm.methodTiles = [['dd', 'Direct debit', 'fa-university'], ['card', 'Card, online or saved', 'fa-credit-card'], ['machine', 'Card machine', 'fa-cash-register'], ['other', 'Cash and transfers', 'fa-exchange-alt']].map(function (x) {
            var v = f.by_method[x[0]] || { amount: 0, count: 0 };
            return { k: x[1], icon: x[2], v: vm.money(v.amount) + ' <small>· ' + v.count + '</small>', quiet: !v.count, act: true, f: x[0], on: vm.method === x[0], id: 'm-' + x[0] };
        });
        vm.alsoTiles = [['way', 'On its way', 'fa-university', f.on_its_way, 'With the bank'], ['failed', 'Not paid', 'fa-times-circle', f.not_paid, 'Refused or cancelled'], ['back', 'Refunded', 'fa-undo', f.refunded, 'Went back to a card']].map(function (a) {
            var v = a[3] || { amount: 0, count: 0 };
            return { k: a[1], icon: a[2], v: vm.money(v.amount), s: v.count ? McFmt.plural(v.count, 'payment') : a[4], tone: a[0] === 'failed' && v.count ? 'bad' : '', quiet: !v.count, act: true, f: a[0], on: vm.filter === a[0], id: 'f-' + a[0] };
        });
    }
    vm.tile = function (t) { if (t.id && t.id.indexOf('m-') === 0) { vm.setMethod(t.f); } else { vm.setFilter(vm.filter === t.f ? 'all' : t.f); } };
    vm.netHint = function () {
        var f = vm.fig || {}, fees = f.fees || {}, out = '';
        if (fees.provider_later) { out += 'GoCardless’s fee on ' + McFmt.plural(fees.provider_later, 'direct debit') + ' is added once it is paid out. '; }
        if (f.from_credit) { out += vm.money(f.from_credit) + ' of invoices were paid from account credit: that money was counted when it came in.'; }
        return out;
    };

    /* ── a payment opened in place ── */
    vm.toggle = function (p) {
        if (vm.openId === p.id) { vm.openId = 0; sync(); return; }
        slot(p.id); vm.openId = p.id; sync(); read(p.id);
    };
    function why(d, dflt) { var m = d && d.message; return (typeof m === 'string' && m && !/^\s*</.test(m)) ? m : dflt; }
    /* one slot per payment, never replaced (the opened row's template keeps an alias to it) */
    function slot(id) { return vm.det[id] || (vm.det[id] = { loading: false, err: '', d: null }); }
    function read(id, force) {
        var X = slot(id);
        if (X.d && !X.err && !force) { return; }
        X.loading = !X.d; X.err = '';
        McMoneyData.payment(vm.club, id).then(function (d) {
            X.loading = false;
            if (!d || d.success === false) { X.err = why(d, 'This payment could not be read.'); ToastService.handledInline(); return; }
            setDetail(id, d);
        });
    }
    function setDetail(id, d) {
        var X = slot(id);
        X.err = ''; X.loading = false; X.d = shapeDetail(d);
        var row = (vm.rows || []).filter(function (r) { return r.id === id; })[0];
        if (row && d.payment) { angular.extend(row, decorate([d.payment])[0]); }
    }
    vm.retryDetail = function (id) { read(id, true); };
    function shapeDetail(d) {
        var p = d.payment || {}, m = p.member || {}, f = K.esc(K.first(m)), card = p.method === 'card' || p.method === 'machine', rf = d.refunds || [], last = rf[rf.length - 1] || null;
        var st = p.st, steps = d.steps || {}, settled = !!p.settled;
        d._card = card; d._cw = K.cardWords(p); d._m = K.method(p.method); d._w = K.pay(p);
        var n;
        if (st === 'refunded') { n = ['', 'fa-undo', '<b>Refunded in full' + (last && last.on ? ' on ' + McFmt.date(last.on) : '') + '</b>' + (last && last.why ? ': “' + K.esc(last.why) + '”' : '') + '.' + (d._cw ? ' The money went back to ' + K.esc(d._cw) + '.' : '')]; }
        else if (p.refunded > 0) { n = ['info', 'fa-undo', '<b>' + vm.money(p.refunded) + ' of ' + vm.money(p.amount) + ' refunded' + (last && last.on ? ' on ' + McFmt.date(last.on) : '') + '</b>' + (last && last.why ? ': “' + K.esc(last.why) + '”' : '') + '. ' + vm.money(p.left) + ' can still be refunded.']; }
        else if (st === 'failed' || st === 'charged_back') { n = ['bad', 'fa-times-circle', '<b>The bank refused it' + (steps.failed_on ? ' on ' + McFmt.date(steps.failed_on) : '') + '</b>' + (steps.failed_why ? ': ' + K.esc(steps.failed_why) : '') + '. Nothing was collected, and it is not tried again by itself.' + (settled ? ' Its invoices have since been paid another way.' : '')]; }
        else if (st === 'cancelled') { n = ['bad', 'fa-times-circle', '<b>Not collected</b>' + (steps.failed_why ? ': ' + K.esc(steps.failed_why) : '') + (steps.failed_on ? ' on ' + McFmt.date(steps.failed_on) : '') + '.' + (settled ? ' Its invoices have since been paid another way.' : ' ' + f + ' needs a new direct debit, or pays another way.')]; }
        else if (st === 'requested' || st === 'requesting') { n = ['info', 'fa-university', '<b>With the bank.</b> Requested on ' + McFmt.day(p.at) + '. The answer usually comes within three working days.']; }
        else if (st === 'confirmed') { n = ['good', 'fa-check-circle', '<b>Paid.</b> ' + f + '’s bank confirmed it' + (steps.confirmed_on ? ' on ' + McFmt.date(steps.confirmed_on) : '') + '. It reaches the club’s bank account with the next payout.']; }
        else if (st === 'paid_out') { n = ['good', 'fa-check-circle', '<b>Paid, and in the club’s bank account</b>' + (steps.paid_out_on ? ' since ' + McFmt.date(steps.paid_out_on) : '') + '.']; }
        else if (p.note) { n = ['good', 'fa-check-circle', K.esc(p.note) + (d._cw ? ' · ' + K.esc(d._cw) : '')]; }   // a card renewal's note keeps its card (Q160)
        else if (p.manual) { n = ['good', 'fa-check-circle', '<b>' + (p.method === 'cash' ? 'Cash' : 'Bank transfer') + ' received on ' + McFmt.date(p.manual.received_on) + '</b>' + (p.manual.by && p.manual.by.name ? ', recorded by ' + K.esc(p.manual.by.name) : '') + '.']; }
        else {
            /* date + time · card words · how it was taken (the mockup). The server's `sub` for a card IS the card words
               ("Card machine · <card words>" for the reader), so it is never added after them. How it was taken = the card's
               `how` (Q160: card machine · <first>'s saved card · card typed in; the reader's words when the payment doesn't
               say); no card words → the sub as it is. */
            var how = d._cw ? (K.cardHow(p) || (p.method === 'machine' ? 'Card machine' : '')) : (p.sub || '');
            n = ['good', 'fa-check-circle', '<b>Paid on ' + McFmt.date(p.at) + ' at ' + McFmt.time(p.at) + '</b>' + (d._cw ? ' · ' + K.esc(d._cw) : '') + (how ? ' · ' + K.esc(how) : '') + '.'];
        }
        d._note = n;
        d._invs = (d.invoices || []).map(function (i) { return { i: i, w: K.inv(i.st), k: K.kind(i.kind) }; });
        /* a direct debit's three moments */
        if (p.method === 'dd') {
            var failed = st === 'failed' || st === 'cancelled' || st === 'charged_back', way = st === 'requested' || st === 'requesting';
            d._steps = [
                { cls: 'done', t: 'Requested', s: steps.requested_on ? McFmt.day(steps.requested_on) : McFmt.day(p.at) },
                failed ? { cls: 'bad', t: st === 'cancelled' ? 'Cancelled' : 'Refused', s: steps.failed_on ? McFmt.day(steps.failed_on) : 'Not paid' }
                    : { cls: way ? 'on' : 'done', t: 'Confirmed by the bank', s: steps.confirmed_on && !way ? McFmt.day(steps.confirmed_on) : 'Usually 3 working days' },
                { cls: st === 'paid_out' ? 'done' : st === 'confirmed' ? 'on' : '', t: 'In the club’s bank', s: failed ? 'Not paid' : steps.paid_out_on ? McFmt.day(steps.paid_out_on) : 'After it is confirmed' }
            ];
        } else { d._steps = null; }
        /* the money: amount, refunded, (accounting staff) the fees and what reaches the club */
        var took = p.group === 'in' || p.group === 'way' || p.refunded > 0, rows = [[p.group === 'failed' ? 'Asked for' : 'Amount', vm.money(p.amount), '']];
        if (p.refunded > 0) { rows.push(['Refunded', vm.money(-p.refunded), '']); }
        if (vm.fees) {
            if (took && (card || p.method === 'dd')) {
                if (card) { rows.push(['Stripe fee', p.fee == null ? 'Not known yet' : vm.money(-p.fee), p.fee == null ? 'quiet' : '']); }
                else { rows.push(['GoCardless fee', p.fee == null ? 'Known once it is paid out' : vm.money(-p.fee), p.fee == null ? 'quiet' : '']); }
                rows.push(['ToAviate fee', vm.money(-(+p.app_fee || 0)), '']);
                rows.push(['Reaches the club', (p.fee == null ? 'About ' : '') + vm.money(K.r2((+p.left || 0) - (+p.fee || 0) - (+p.app_fee || 0))), 'sum']);
            } else if (p.group === 'failed') { rows.push(['Reached the club', vm.money(0), 'sum']); }
            else { rows.push(['Fees', 'None', 'quiet']); }
        }
        d._money = rows;
        d._facts = [];
        if (p.ref) { d._facts.push([p.method === 'transfer' ? 'Reference on the statement' : 'Reference', null, p.ref]); }
        if (p.method === 'dd' && p.collection) { d._facts.push(['Collection', '#' + p.collection.n + ' · ' + McFmt.dayLong(p.collection.on)]); }
        else if (p.manual) { d._facts.push(['Received', McFmt.dayLong(p.manual.received_on) + (p.manual.by && p.manual.by.name ? ' · recorded by ' + p.manual.by.name : '')]); }
        else { d._facts.push(['Taken', McFmt.dayLong(p.at) + ', ' + McFmt.time(p.at)]); }
        if (card && d._cw) { d._facts.push(['Card', d._cw]); }
        d._refunds = rf;
        return d;
    }
    vm.openInv = function (x) { $state.go('dashboard.v2.mc_invoices', { open: x.i.id, q: x.i.number, period: 'all' }); };
    vm.copyRef = function (p) {
        var done = function () { ToastService.success('Reference copied', p.ref); };
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(p.ref).then(function () { $scope.$applyAsync(done); }, function () { $scope.$applyAsync(function () { ToastService.warning('Copy it from here', p.ref); }); }); return; }
        } catch (e) {}
        ToastService.warning('Copy it from here', p.ref);
    };
    /* a refused payment whose invoices are still unpaid: McPay for those invoices */
    vm.takeOther = function (D) {
        var p = D.payment;
        McPay.take({ club_id: vm.club, user_id: p.member.user_id, guest: !!p.member.guest, invoices: (D.invoices || p.invoices || []).map(function (i) { return +i.id; }), name: p.member.name,
            onDone: function () { load(); if (vm.openId === p.id) { read(p.id, true); } } });   // guest (Q45): McPay's mode for a buyer who is not a member
    };

    /* ── refund a payment: how much, why, what it changes, then "are you sure". Round 2 (owner, 21 Nov 2026: "return to
          source"): account credit that paid an invoice goes back to the account credit, never a card; a card the credit topped
          up goes back to both (a part of it in the proportion it was paid). The server says where, before the office confirms
          (GET …/refund_plan) — the dialog never works it out. ── */
    vm.refundOpen = function (D) {
        var p = D.payment, rf = D.refund || {}, f = K.first(p.member) || 'the member', kind = rf.to || 'card';
        var card = K.cardWords(p) || 'the card it came from';
        vm.rf = { D: D, p: p, mode: 'all', amount: '', why: '', stage: 'form', err: {}, note: '', kind: kind, rule: rf.rule || '',
            left: K.r2(rf.left != null ? rf.left : p.left),
            to: kind === 'credit' ? f + '’s account credit' : kind === 'both' ? 'the card and ' + f + '’s account credit' : card,
            eyebrow: kind === 'credit' ? 'Refund to account credit' : kind === 'both' ? 'Refund a payment' : 'Refund a card payment',
            refs: (p.invoices || []).map(function (i) { return i.number; }).join(', '), split: '' };
        $timeout(function () { var el = document.querySelector('.acc-rf .ta-opt--on'); if (el) { el.focus(); } }, 60);
    };
    vm.rfAmt = function () { var R = vm.rf; return R.mode === 'all' ? R.left : parseFloat(String(R.amount || '').replace(/[£,\s]/g, '')); };
    vm.rfOk = function () { var a = vm.rfAmt(); return a > 0 && a <= vm.rf.left + 0.001; };
    vm.rfAll = function () { return vm.rfOk() && vm.rfAmt() >= vm.rf.left - 0.001; };
    vm.rfMode = function (m) { vm.rf.mode = m; vm.rf.err = {}; if (m === 'part') { $timeout(function () { var el = document.getElementById('acc-rf-amt'); if (el) { el.focus(); } }, 40); } };
    vm.rfDelta = function () {
        var R = vm.rf, all = vm.rfAll(), rows = [['Goes back to', '', K.esc(R.to)], [K.esc(R.refs || 'The payment'), all ? 'Paid' : '', all ? 'Refunded' : 'Stays Paid']];
        if (vm.fees) { rows.push(['ToAviate’s fee on that part', '', 'Comes back to the club']); }
        return rows;
    };
    vm.rfNext = function () {
        var R = vm.rf; R.err = {}; R.note = '';
        if (!vm.rfOk()) { R.err.amount = 'Between ' + vm.money(0.01) + ' and ' + vm.money(R.left); }
        if (!(R.why || '').trim()) { R.err.why = 'Say why: it is kept with the payment'; }
        if (R.err.amount || R.err.why) { return; }
        if (R.kind === 'card') { R.stage = 'sure'; return; }
        // where it goes, in the server's words ("£30.00 to the card, £10.00 to Tom’s account credit"), before it is confirmed
        R.planning = true;
        McMoneyData.refundPlan(vm.club, R.p.id, vm.rfAll() ? { all: 1 } : { amount: K.r2(vm.rfAmt()) }).then(function (d) {
            if (vm.rf !== R) { return; }
            R.planning = false;
            if (!d || d.success === false) { R.note = why(d, 'Where it goes back could not be read. Try again.'); return; }
            R.split = d.words || '';
            R.stage = 'sure';
        });
    };
    vm.rfBack = function () { vm.rf.stage = 'form'; };
    vm.rfGo = function () {
        var R = vm.rf, amt = K.r2(vm.rfAmt()), body = { reason: R.why.trim(), amount_refunded: R.p.refunded };
        if (vm.rfAll()) { body.all = true; } else { body.amount = amt; }
        R.stage = 'busy'; R.note = '';
        McMoneyData.refund(vm.club, R.p.id, body).then(function (d) {
            if (vm.rf !== R) { return; }
            if (!d || d.success === false) {
                ToastService.handledInline();
                if (d && d.error === 'VALIDATION_ERROR' && (d.field === 'amount' || d.field === 'reason')) {
                    R.stage = 'form'; R.err = {}; R.err[d.field === 'reason' ? 'why' : 'amount'] = why(d, 'Check this'); return;
                }
                R.stage = 'sure';
                R.note = d && d.error === 'OUT_OF_SYNC' ? 'This payment changed since the page was read (another refund?). It has been read again: check the amount.'
                    : d && d.error === 'NOT_REFUNDABLE' ? why(d, 'Only a card payment or account credit is refunded from here. A direct debit is refunded from the club’s GoCardless account.')
                    : why(d, 'Nothing was refunded. Try again.');
                if (d && d.error === 'OUT_OF_SYNC') { read(R.p.id, true); R.stage = 'form'; }
                return;
            }
            R.did = amt; R.stage = 'done';
            // what went where (the server's figures): the card part takes 5 to 10 days to show, the credit part is there now
            var f = K.first(R.p.member) || 'the member', toCard = +d.to_card || 0, toCredit = +d.to_credit || 0;
            R.doneText = R.kind === 'credit' ? vm.money(toCredit || amt) + ' is back on ' + f + '’s account credit.'
                : R.kind === 'both' ? (toCard > 0 ? vm.money(toCard) + ' is on its way back to ' + (K.cardWords(R.p) || 'the card') + ' (it usually shows within 5 to 10 days)' : '')
                    + (toCard > 0 && toCredit > 0 ? ' and ' : '') + (toCredit > 0 ? vm.money(toCredit) + ' is back on ' + f + '’s account credit' : '') + '.'
                : vm.money(amt) + ' is on its way back to ' + R.to + '. It usually shows on the card within 5 to 10 days.';
            if (d.warning) { R.note = d.warning; }
            if (d.payment && d.payment.payment) { setDetail(R.p.id, d.payment); }
            load();
        });
    };
    vm.rfClose = function () { if (vm.rf && vm.rf.stage === 'busy') { return; } vm.rf = null; };
    /* what this changes: kept on the dialog (a function returning a new list to <mc-delta> would never settle) */
    $scope.$watch(function () { return vm.rf ? vm.rf.mode + '|' + vm.rf.amount + '|' + vm.rf.stage : ''; }, function () {
        if (vm.rf) { vm.rf.delta = vm.rfOk() ? vm.rfDelta() : null; }
    });
    var onKey = function (e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && vm.rf && vm.rf.stage !== 'busy') { $scope.$apply(function () { vm.rf = null; }); }
    };
    document.addEventListener('keydown', onKey);

    $scope.$on('$destroy', function () { if (searchTimer) { $timeout.cancel(searchTimer); } seq++; document.removeEventListener('keydown', onKey); });
    load();
}

/* ═════════════ Direct debit (Accounting): the next collection before it goes, what is not going and why, the runs so far ═════════════ */
app.controller('McMoneyDirectDebitController', McMoneyDirectDebitController);
McMoneyDirectDebitController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McMoneyData', 'McMoneyKit', 'McMoneyPage', 'McPay', 'McRoles', 'McClub', 'McFmt', 'ToastService'];
function McMoneyDirectDebitController($scope, $state, $stateParams, $timeout, McMoneyData, McMoneyKit, McMoneyPage, McPay, McRoles, McClub, McFmt, ToastService) {
    var vm = this, K = McMoneyKit, seq = 0, runsPage = 1;
    McMoneyPage.setup(vm, $scope, 'dd', null);
    vm.club = McClub.id('accounting');
    if (!(vm.club && McRoles.can('accounting', vm.club))) { $state.go('dashboard.v2.mc_take_payment', {}, { location: 'replace' }); return; }
    McRoles.load(vm.club);
    vm.bar = { icon: 'fa-university', area: 'accounting', title: 'Direct debit', sub: 'What goes to the banks next, and how the last collections went' };
    vm.loading = true; vm.err = null; vm.openRun = +$stateParams.open || 0; vm.openGo = 0; vm.col = null; vm.can = {}; vm.today = McFmt.today();

    function load(moreRuns) {
        var my = ++seq;
        if (moreRuns) { runsPage++; vm.runsBusy = true; } else { runsPage = 1; }
        McMoneyData.dd(vm.club, { runs: 2, runs_page: runsPage }).then(function (d) {
            if (my !== seq) { return; }
            vm.loading = false; vm.runsBusy = false;
            if (!d || d.success === false) {
                if (moreRuns) { runsPage--; ToastService.handledInline(); ToastService.error('The earlier collections could not be read', 'Try again in a moment.'); return; }
                vm.err = d && d.error === 'FORBIDDEN' ? { icon: 'fa-lock', title: 'Not one of your pages', text: 'Direct debit is for Accounting staff, admins and super admins.' }
                    : d && (d.error === 'NOT_A_MEMBER' || d.error === 'NOT_FOUND') ? { icon: 'fa-building', title: 'Not one of your clubs', text: 'Choose one of your clubs at the top of the page.' }
                    : { icon: 'fa-wifi', title: 'Direct debit could not be read', text: 'Check the connection, then try again.', retry: true };
                ToastService.handledInline(); return;
            }
            vm.err = null; vm.cur = d.currency || vm.cur; vm.can = d.can || {}; vm.mode = d.mode; vm.needs = d.needs || [];
            if (moreRuns) { vm.runs = (vm.runs || []).concat(shapeRuns(d.runs || [])); }
            else {
                vm.d = d; vm.next = d.next || {};
                vm.going = (d.going || []).map(function (r, n) {
                    r._k = 'g' + (+r.user_id || n); r._w = K.run(r.st); r._first = K.first(r);
                    r._nums = (r.invoices || []).map(function (i) { return i.number; }).join(', ');
                    r._invs = (r.invoices || []).map(function (i) { return { i: i, k: K.kind(i.kind) }; });
                    return r;
                });
                vm.next = d.next || {};
                vm.going.forEach(function (r) { r._note = vm.goNote(r); r._why = vm.goWhy(r); });
                vm.notGoing = (d.not_going || []).map(shapeNot);
                vm.runs = shapeRuns(d.runs || []);
                drawHero();
            }
            vm.runsMore = !!d.runs_more; vm.runsTotal = d.runs_total || 0;
        });
    }
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    function day() { return vm.next && vm.next.date ? McFmt.day(vm.next.date) : 'the next collection'; }
    vm.nextDay = day;
    function drawHero() {
        var t = vm.d.totals || {}, n = vm.next || {};
        vm.days = n.date ? McFmt.daysFrom(n.date) : null;
        vm.tiles = [
            { k: 'Asked from the banks', v: vm.money(t.ask || 0), s: McFmt.plural(t.members_asked || 0, 'member') + ', one payment each', cls: 'acc-run__main' },
            { k: 'Covered by credit', v: vm.money(t.credit || 0), s: t.credit ? 'Used before the bank is asked' : 'Nobody in this run has credit' },
            { k: 'Invoices', v: String(t.invoices || 0), s: t.queued_since ? 'Queued since ' + McFmt.day(t.queued_since) : 'Nothing queued yet' }
        ];
        var when = n.cycle === 'daily' ? 'Each morning, ' : n.cycle === 'monthly' ? 'The last day, ' : 'Monday, ';
        vm.how = [['Through the ' + (n.cycle === 'daily' ? 'day' : n.cycle === 'monthly' ? 'month' : 'week'), 'Invoices queue', 'A flight, a fee or a renewal for a member who pays by direct debit waits here.'],
            [when + (n.time || '04:00'), 'One request per member', 'Their invoices are added up, account credit is used first, and the rest is asked from their bank. Under £1.00 waits for the next run.'],
            ['About 3 working days', 'The bank answers', 'Paid, or refused. A refused one comes to “Needs you”: it is not tried again by itself.'],
            ['A few days later', 'Paid out to the club', 'GoCardless sends the money to the club’s bank account.']];
        vm.goingTotal = K.sum(vm.going, 'total');
        vm.goable = vm.going.filter(function (r) { return r.st === 'ready' || r.st === 'credit'; });
        vm.notTotal = K.sum(vm.notGoing.map(function (x) { return x.i; }));
    }
    function shapeNot(i) {
        var ng = i.not_going || {}, st = ng.st || i.st, f = K.esc(K.first(i.member));
        var x = { i: i, st: st, ic: 'fa-times-circle', tone: 'bad', why: '', act: null };
        if (st === 'held') { x.ic = 'fa-pause-circle'; x.why = 'On hold: it may duplicate a payment GoCardless already has. It goes once you decide.'; x.act = 'decide'; }
        else if (st === 'small') { x.ic = 'fa-hourglass-half'; x.tone = 'warn'; x.why = 'Under £1.00: a direct debit can’t collect less. It has waited ' + McFmt.plural(+ng.waited_days || 0, 'day') + ' for another invoice to go with.'; }
        else if (st === 'failed') { x.why = 'The bank refused it' + (ng.failed_on ? ' on ' + McFmt.date(ng.failed_on) : '') + (ng.failed_why ? ' (' + K.esc(ng.failed_why) + ')' : '') + '. It is not tried again unless you ask.'; x.act = i.can_take ? 'take' : null; }
        else if (st === 'cancelled') { x.ic = 'fa-unlink'; x.why = f + '’s direct debit was cancelled at the bank. It can’t be collected this way.'; x.act = i.can_take ? 'take' : null; }
        else if (st === 'charged_back') { x.ic = 'fa-undo'; x.why = 'Charged back by ' + f + '’s bank. Take the payment another way.'; x.act = i.can_take ? 'take' : null; }
        else { x.why = K.inv(st).t; }
        return x;
    }
    function shapeRuns(runs) {
        return runs.map(function (r) {
            r._pays = (r.payments || []).map(function (p) { var m = K.method(p.method); return { p: p, w: K.pay(p), ic: m.ic, s: p.method === 'credit' ? 'From account credit' : McFmt.plural((p.invoices || []).length, 'invoice') }; });
            return r;
        });
    }
    vm.moreRuns = function () { if (!vm.runsBusy) { load(true); } };

    vm.toggleGo = function (r) { vm.openGo = vm.openGo === r._k ? 0 : r._k; };
    vm.toggleRun = function (r) { vm.openRun = vm.openRun === r.id ? 0 : r.id; vm.syncUrl({ open: vm.openRun || null }); };
    vm.goNote = function (r) {
        var f = K.esc(r._first);
        if (r.st === 'credit') { return ['info', 'fa-wallet', '<b>Nothing is asked from ' + f + '’s bank.</b> ' + vm.money(r.total) + ' comes off the account credit.']; }
        if (r.st === 'nomandate') { return ['bad', 'fa-times-circle', '<b>This will be refused:</b> ' + f + ' has no working direct debit. Take the payment another way, or ask ' + f + ' to set one up in My Account before ' + day() + '.']; }
        if (r.st === 'refused') { return ['bad', 'fa-times-circle', '<b>This will be refused:</b> ' + K.esc(r.message || 'the bank can’t be asked for it') + '.']; }
        if (r.st === 'small') { return ['warn', 'fa-hourglass-half', '<b>Under £1.00.</b> A direct debit can’t collect less, so it waits for the next run.']; }
        if (r.st === 'waiting') { return ['warn', 'fa-hourglass-half', '<b>Waiting for the exchange rate.</b> It is tried again within the hour.']; }
        if (r.st === 'done') { return ['good', 'fa-check-circle', '<b>Already collected</b> in this cycle.']; }
        if (r.credit) { return ['info', 'fa-wallet', vm.money(r.credit) + ' of account credit is used first; ' + vm.money(r.ask) + ' is asked from ' + f + '’s bank.']; }
        return null;
    };
    vm.goWhy = function (r) {
        if (r.credit) { return vm.money(r.credit) + ' of credit used first'; }
        if (r.st === 'nomandate') { return r._first + ' has no direct debit'; }
        if (r.st === 'refused') { return r.message || 'The bank can’t be asked'; }
        return '';
    };
    vm.takeRun = function (r) {
        McPay.take({ club_id: vm.club, user_id: r.user_id, invoices: (r.invoices || []).map(function (i) { return +i.id; }), name: r.name, onDone: function () { load(); } });
    };
    vm.take = function (x, ev) {
        if (ev) { ev.stopPropagation(); }
        McPay.take({ club_id: vm.club, user_id: x.i.member.user_id, invoices: [x.i.id], name: x.i.member.name, onDone: function () { load(); } });
    };
    vm.openInv = function (i) { $state.go('dashboard.v2.mc_invoices', { open: i.id, q: i.number, period: 'all' }); };
    vm.openPay = function (x) { $state.go('dashboard.v2.mc_payments', { open: x.p.id, q: x.p.ref || ((x.p.invoices || [])[0] || {}).number || null, period: 'all' }); };
    vm.goMember = function (r) { vm.memberPage({ user_id: r.user_id, name: r.name, first_name: r._first }); };

    /* ── Collect now: the same collection, today. It moves money, so it asks first and says exactly what goes ── */
    vm.collectOpen = function () {
        if (!vm.can.collect || !vm.goable.length) { return; }
        var t = vm.d.totals || {}, asked = vm.going.filter(function (r) { return (r.st === 'ready') && r.ask > 0; }), cred = vm.going.filter(function (r) { return r.credit > 0 && (r.st === 'ready' || r.st === 'credit'); });
        var skip = vm.going.length - vm.goable.length, names = function (l) { return l.map(function (r) { return K.esc(r._first); }).join(', '); };
        var fx = [['fa-university', 'ok', '<b>' + vm.money(t.ask || 0) + ' is asked from ' + McFmt.plural(asked.length, 'member') + '’ banks today</b>, one payment each' + (asked.length ? ': ' + names(asked) + '.' : '.')]];
        if (t.credit) { fx.push(['fa-wallet', 'ok', '<b>' + vm.money(t.credit) + ' comes off account credit</b> first' + (cred.length ? ': ' + names(cred) + '.' : '.')]); }
        if (skip) { fx.push(['fa-times-circle', 'no', '<b>' + McFmt.plural(skip, 'member') + ' left out:</b> no working direct debit, or under £1.00.']); }
        if (vm.notGoing.length) { fx.push(['fa-pause-circle', 'careful', '<b>' + McFmt.plural(vm.notGoing.length, 'invoice') + ' not going</b> (on hold, refused or under £1.00) stay as they are.']); }
        fx.push(['fa-calendar-check', 'quiet', day() + '’s collection still runs, and takes whatever is queued after this.']);
        fx.push(['fa-envelope', 'quiet', 'Each member is told by email, as for any collection.']);
        vm.col = { stage: 'ask', amount: t.ask || 0, fx: fx, note: '' };
    };
    vm.collectGo = function () {
        var C = vm.col;
        if (!C || C.stage === 'busy') { return; }
        C.stage = 'busy'; C.note = '';
        McMoneyData.collect(vm.club).then(function (d) {
            if (vm.col !== C) { return; }
            if (!d || d.success === false) {
                ToastService.handledInline();
                C.stage = 'ask';
                C.note = d && d.error === 'COLLECTION_OFF' ? (typeof d.message === 'string' ? d.message : 'The direct debit collection is switched off at the moment.') + ' Nothing was asked from the banks.'
                    : d && d.error === 'PAUSED' ? 'ToAviate has paused this club’s direct debit collection. Nothing was asked from the banks.'
                    : d && d.error === 'NO_GOCARDLESS' ? 'Direct debit is not connected for this club.'
                    : (typeof (d && d.message) === 'string' ? d.message : 'The collection could not be run. Nothing was asked from the banks. Try again later.');
                return;
            }
            C.stage = 'done';
            load();
        });
    };
    vm.collectClose = function () { if (vm.col && vm.col.stage === 'busy') { return; } vm.col = null; };
    var onKey = function (e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && vm.col && vm.col.stage !== 'busy' && !McPay.isOpen()) { $scope.$apply(function () { vm.col = null; }); }
    };
    document.addEventListener('keydown', onKey);

    $scope.$on('$destroy', function () { seq++; document.removeEventListener('keydown', onKey); });
    load();
}

/* ═════════════ McCreditOff — "Take credit off" (owner, 22 Nov 2026, E1) ═════════════
   "If a club decides to refund them - this would be a manual process outside of ToAviate, and the club would need to apply a
   negative credit for this money to be refunded manually." The club paid a member back itself (a bank transfer, cash) and
   takes that much off their account credit here. No invoice, no payment, no money moves: one line on the credit's history
   ("Paid back by the club outside ToAviate: <reason>"), the member e-mailed. Never more than the usable credit (credit held
   for a card payment in progress stays). The people who may add credit (Ops / Accounting staff, admins, super admins,
   ToAviate staff); the server decides (manage_club/v2/money/{club}/credit/{user_id}[/take_off]).
     McCreditOff.open({ club_id, user_id?, name?, amount?, reason?, onDone(result) }) → a promise of { done, credit_after }
   No user_id = the dialog starts with a member search. Template views/v2/mc_money/credit_off.html: the ta-base dialog with
   McPay's header (mc-pay__hd) and the shared <mc-pick> / <mc-delta> / <mc-effects>; no styles of its own. */
app.factory('McCreditOff', McCreditOff);
McCreditOff.$inject = ['$rootScope', '$compile', '$q', '$timeout', 'McClub'];
function McCreditOff($rootScope, $compile, $q, $timeout, McClub) {
    var current = null;
    return { open: open, isOpen: function () { return !!current; } };
    function open(o) {
        o = angular.extend({}, o || {});
        if (current) { current.close(); }
        var d = $q.defer(), scope = $rootScope.$new(true), host, me = {};
        o.club_id = +o.club_id || McClub.id('ops');
        scope.o = o;
        scope.closed = function (r) {
            r = r || { done: false };
            if (current === me) { current = null; }
            $timeout(function () { scope.$destroy(); if (host) { host.remove(); } });
            if (r.done && angular.isFunction(o.onDone)) { o.onDone(r); }
            d.resolve(r);
        };
        me.close = function () { scope.$broadcast('mcCreditOff:close'); };
        current = me;
        host = $compile('<mc-credit-off opts="o" on-close="closed(result)"></mc-credit-off>')(scope);
        document.body.appendChild(host[0]);
        return d.promise;
    }
}

app.directive('mcCreditOff', mcCreditOffDirective);
mcCreditOffDirective.$inject = ['$animate'];
function mcCreditOffDirective($animate) {
    return {
        restrict: 'E',
        scope: { opts: '=', onClose: '&?' },
        templateUrl: 'views/v2/mc_money/credit_off.html',
        controller: 'McCreditOffController',
        controllerAs: 'co',
        bindToController: true,
        link: function (scope, el) {
            if (el[0].parentNode !== document.body) { document.body.appendChild(el[0]); }
            $animate.enabled(el, false);
            scope.$on('$destroy', function () { el.remove(); });
        }
    };
}

app.controller('McCreditOffController', McCreditOffController);
McCreditOffController.$inject = ['$scope', '$timeout', 'McMoneyData', 'McMoneyKit', 'McPickLists', 'McFmt', 'ToastService'];
function McCreditOffController($scope, $timeout, McMoneyData, McMoneyKit, McPickLists, McFmt, ToastService) {
    var co = this, K = McMoneyKit, o = co.opts || {}, club = +o.club_id || 0, before = document.activeElement, finished = false;
    co.uid = 'acc-co-' + Math.floor(Math.random() * 1e6);
    co.stage = +o.user_id ? 'loading' : 'pick';
    co.d = null;
    co.f = { amount: '', reason: o.reason || '', err: {}, note: '' };
    co.who = { v: '' };
    co.find = McPickLists.memberSearch(club);
    co.money = function (n) { return McFmt.money(n, (co.d && co.d.currency) || 'GBP'); };
    co.first = function () { return (co.d && co.d.member && co.d.member.first_name) || (o.name ? K.first({ name: o.name }) : 'the member'); };
    co.name = function () { return (co.d && co.d.member && co.d.member.name) || o.name || ''; };
    co.amt = function () { var a = parseFloat(String(co.f.amount || '').replace(/[£,\s]/g, '')); return isNaN(a) ? 0 : Math.round(a * 100) / 100; };
    co.left = function () { return co.d ? Math.round(((+co.d.balance || 0) - co.amt()) * 100) / 100 : 0; };
    co.busy = function () { return co.stage === 'busy'; };

    if (+o.user_id) { read(+o.user_id); } else { focusSoon('#' + co.uid + '-who'); }

    co.picked = function (value) { if (+value) { read(+value); } };
    function read(uid) {
        co.stage = 'loading'; co.note = '';
        McMoneyData.creditRead(club, uid).then(function (d) {
            if (finished) { return; }
            if (!d || d.success === false) {
                ToastService.handledInline();
                co.stage = +o.user_id ? 'error' : 'pick';
                co.note = d && d.error === 'NOT_FOUND' ? 'Account credit belongs to one of the club’s members.' : why(d, 'The account credit could not be read. Try again.');
                return;
            }
            co.d = d;
            var start = +o.amount > 0 ? Math.min(+o.amount, +d.available || 0) : (+d.available || 0);
            co.f.amount = start > 0 ? start.toFixed(2) : '';
            co.stage = 'form';
            changed();
            focusSoon('#' + co.uid + '-amt');
        });
    }
    co.again = function () { co.d = null; co.who.v = ''; co.f = { amount: '', reason: o.reason || '', err: {}, note: '' }; co.stage = 'pick'; co.note = ''; focusSoon('#' + co.uid + '-who'); };
    co.changed = changed;
    /* what it changes (before → after) and what happens, rebuilt as the amount changes */
    function changed() {
        var D = co.d, a = co.amt(), f = K.esc(co.first());
        co.f.err.amount = '';
        if (!D) { return; }
        co.rows = [['Account credit', co.money(D.balance), co.money(Math.max(0, co.left()))]];
        if (+D.held >= 0.005) { co.rows.push(['Held for a card payment in progress', '', co.money(D.held) + ', it stays']); }
        co.fx = [['fa-file-invoice', 'quiet', 'No invoice and no payment is made. ToAviate moves no money: the club has paid it back itself.'],
            ['fa-history', 'ok', 'It is kept on ' + f + '’s credit history as “' + K.esc(D.words || 'Paid back by the club outside ToAviate') + '”, with your reason and your name.'],
            ['fa-envelope', 'quiet', f + ' gets an email saying how much was taken off and why.']];
        if (a > (+D.available || 0) + 0.004) { co.f.err.amount = 'No more than ' + co.money(D.available) + (+D.held >= 0.005 ? ': ' + co.money(D.held) + ' is held for a card payment in progress' : '') + '.'; }
    }
    co.ok = function () { var a = co.amt(); return co.d && a >= 0.01 && a <= (+co.d.available || 0) + 0.004 && String(co.f.reason || '').trim().length >= 3; };
    co.go = function () {
        var F = co.f, a = co.amt();
        F.err = {}; F.note = '';
        if (!(a >= 0.01)) { F.err.amount = 'Type how much to take off.'; focusSoon('#' + co.uid + '-amt'); return; }
        if (a > (+co.d.available || 0) + 0.004) { changed(); focusSoon('#' + co.uid + '-amt'); return; }
        if (String(F.reason || '').trim().length < 3) { F.err.reason = 'Say why: it is kept on the credit history and ' + co.first() + ' reads it.'; focusSoon('#' + co.uid + '-why'); return; }
        co.stage = 'busy';
        McMoneyData.creditTakeOff(club, co.d.member.user_id, { amount: a, reason: String(F.reason).trim() }).then(function (d) {
            if (finished) { return; }
            if (!d || d.success === false) {
                ToastService.handledInline();
                co.stage = 'form';
                if (d && d.error === 'VALIDATION_ERROR' && d.field) { F.err[d.field === 'reason' ? 'reason' : 'amount'] = why(d, 'Check this'); return; }
                if (d && d.error === 'NOT_ENOUGH_CREDIT') {
                    co.d.balance = +d.balance || 0; co.d.held = +d.held || 0; co.d.available = +d.available || 0;
                    changed(); F.err.amount = why(d, 'There is not that much account credit to take off.');
                    return;
                }
                F.note = why(d, 'Nothing was changed. Try again.');
                return;
            }
            co.stage = 'done';
            co.res = d;
            co.doneText = co.money(d.amount) + ' is off ' + co.first() + '’s account credit. It is now ' + co.money(Math.max(0, +d.credit_after || 0)) + '.';
            ToastService.success('Credit taken off', co.doneText);
        });
    };
    co.close = function () {
        if (co.busy()) { return; }
        finish(co.stage === 'done' ? { done: true, amount: co.res && co.res.amount, credit_after: co.res && co.res.credit_after } : { done: false });
    };
    function finish(r) {
        if (finished) { return; }
        finished = true;
        document.removeEventListener('keydown', onKey, true);
        if (before && before.focus && document.body.contains(before)) { try { before.focus(); } catch (e) {} }
        if (co.onClose) { co.onClose({ result: r }); }
    }
    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && !co.busy()) {
            if (document.querySelector('.ta-combo--open')) { return; }   // Esc closes an open member list first
            e.stopPropagation(); $scope.$apply(co.close);
        }
    }
    document.addEventListener('keydown', onKey, true);
    $scope.$on('mcCreditOff:close', function () { finish({ done: false }); });
    $scope.$on('$destroy', function () { finished = true; document.removeEventListener('keydown', onKey, true); });
    function focusSoon(sel) { $timeout(function () { var el = document.querySelector(sel); if (el && el.focus && window.innerWidth > 768) { el.focus(); } }, 60); }
    function why(d, dflt) {
        if (!d) { return dflt; }
        var m = d.message; if (m && typeof m === 'object') { m = m.message; }
        return (typeof m === 'string' && m && !/^\s*</.test(m) && m.length < 300) ? m : dflt;
    }
}
