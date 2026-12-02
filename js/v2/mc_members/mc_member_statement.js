/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members › one member › Money › "Invoices and payments" (final fix 11, 1 Dec 2026; owner: "view all
   invoices / payments for that one user from within the member's section, including headline figures, and various
   breakdowns (ie: all time, last 12 months, last 6 months...etc...)").

   McMbrStatement
     .get / .invoices / .payments / .exportCsv   the API (backend Models\MembersV2Statement, manage_club/v2/members/{club}/
                                                 statement/{member_id}[/invoices|/payments|/export]); resolve, never reject
     .mount(vm, $scope)                          puts vm.st on McMemberController's vm: the Money tab's two views ("The account
                                                 now" = the tab as it was; "Invoices and payments" = this), the period
                                                 (McMbrPeriod, shared with the Logbook tab), the figures, the breakdowns, the
                                                 two lists and the download. The invoice rows open in place with the
                                                 controller's own vm.invToggle / vm.invNote / vm.pdf / vm.take / vm.openInAccounting
                                                 (one row partial for both lists: views/v2/mc_members/_money_inv_row.html).
   The view is kept in the URL (?money=all, declared on dashboard.v2.mc_member). Figures are Accounting's (the server's
   header says how each is made); fees are never read. Views _money.html + _money_statement.html, styles .mbr-st* in
   css/v2/mc-members.css.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('McMbrStatement', McMbrStatement);
McMbrStatement.$inject = ['$http', '$state', '$stateParams', '$timeout', '$window', 'McMbrPeriod', 'McFmt', 'McPay', 'McMoneyKit', 'ToastService'];
function McMbrStatement($http, $state, $stateParams, $timeout, $window, McMbrPeriod, McFmt, McPay, McMoneyKit, ToastService) {
    var PER = 25;
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var KIND_IC = { hire: 'fa-plane', tuition: 'fa-chalkboard-teacher', landing: 'fa-plane-arrival', touch: 'fa-sync-alt', membership: 'fa-id-card',
        voucher: 'fa-gift', shop: 'fa-shopping-bag', rental: 'fa-headset', exam: 'fa-graduation-cap', fee: 'fa-receipt', pkg: 'fa-box',
        fuel: 'fa-gas-pump', other: 'fa-ellipsis-h' };
    var service = { get: get, invoices: invoices, payments: payments, exportCsv: exportCsv, mount: mount };
    return service;

    /* ── the API ── */
    function base(club, mid, part) { return '/api/v1/manage_club/v2/members/' + (+club || 0) + '/statement/' + (+mid || 0) + (part ? '/' + part : ''); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', message: 'ToAviate could not be reached. Check the connection and try again.' };
    }
    function call(club, mid, part, extra) {
        var p = angular.extend({}, McMbrPeriod.params(), extra || {});
        return $http.get(base(club, mid, part), { params: p }).then(ok, bad);
    }
    function get(club, mid) { return call(club, mid, ''); }
    function invoices(club, mid, q) { return call(club, mid, 'invoices', q); }
    function payments(club, mid, q) { return call(club, mid, 'payments', q); }
    function exportCsv(club, mid, what) { return call(club, mid, 'export', { what: what }); }

    /* ── words ── */
    function money(n, cur) { return McFmt.money(n, cur); }
    /* a column's label in the read's currency, the symbol as McFmt.money writes it: "£1,240" under 10,000, "£12.4k" above
       (the table has every penny) */
    function short(n, cur) {
        var x = +n || 0, a = Math.abs(x), s = (x < 0 ? '−' : '') + McFmt.sym(cur);
        if (a >= 10000) { return s + (Math.round(a / 100) / 10).toLocaleString('en-GB') + 'k'; }
        return s + Math.round(a).toLocaleString('en-GB');
    }
    function pct(x) { var p = Math.round(Math.abs(+x || 0) * 1000) / 10; return (p < 1 && p > 0 ? '<1' : String(Math.round(p))) + '%'; }
    function bucketLabel(key, unit, first) {
        if (unit === 'year') { return { a: key, b: '' }; }
        var y = key.slice(0, 4), m = +key.slice(5, 7);
        return { a: MON[m - 1], b: (first || m === 1) ? y : '' };
    }
    function bucketLong(key, unit) { return unit === 'year' ? key : MON[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4); }

    /* ═════════ mount: everything the view needs, on vm.st ═════════ */
    function mount(vm, $scope) {
        var st = vm.st = {
            view: $stateParams.money === 'all' ? 'all' : 'now',
            P: McMbrPeriod,
            d: null, loading: false, err: null, hold: false,
            list: 'inv',
            chart: 'chart',
            chartOpts: [['chart', 'Chart', 'fa-chart-bar'], ['table', 'Table', 'fa-table']],
            inv: { f: 'all', q: '', rows: [], total: 0, counts: {}, page: 1, loading: false, err: null, more: false },
            pay: { rows: [], total: 0, page: 1, loading: false, err: null, more: false, open: null },
            busy: {},
            W: McPay.WORDS
        };
        McMbrPeriod.visit(vm.mid);

        st.setView = function (v) {
            if (st.view === v) { return; }
            st.view = v;
            $state.go('.', { money: v === 'all' ? 'all' : null }, { notify: false, location: 'replace' });
            /* the watch below reads it when the view shows (and again if the period moved meanwhile) */
        };
        /* "All of …'s invoices" on The account now */
        st.seeAll = function () { st.list = 'inv'; st.setView('all'); };

        /* ── the reads ── */
        var seq = 0;
        function loadAll() {
            if (!vm.mid) { return; }
            var my = ++seq;
            st.sig = sig();
            st.loading = true; st.hold = !!st.d; st.err = null;
            st.inv.page = 1; st.pay.page = 1; st.pay.open = null;
            get(vm.club, vm.mid).then(function (d) {
                if (my !== seq) { return; }
                st.loading = false; st.hold = false;
                if (!d || d.success === false) { st.err = d && d.field ? { text: d.message, field: d.field } : { text: (d && d.message) || 'The invoices and payments could not be loaded.' }; return; }
                st.d = d;
                build(d);
            });
            loadInv(true); loadPay(true);
        }
        st.reload = loadAll;
        st.periodChanged = function () { loadAll(); };

        var iseq = 0;
        function loadInv(reset) {
            var my = ++iseq, I = st.inv;
            if (reset) { I.page = 1; }
            I.loading = true; I.err = null;
            invoices(vm.club, vm.mid, { filter: I.f, q: I.q || undefined, page: I.page, per: PER }).then(function (d) {
                if (my !== iseq) { return; }
                I.loading = false;
                if (!d || d.success === false) { I.err = (d && d.message) || 'The invoices could not be loaded.'; return; }
                var rows = (d.rows || []).map(rowOf);
                I.rows = I.page > 1 ? I.rows.concat(rows) : rows;
                I.total = +d.total || 0; I.counts = d.counts || {}; I.more = !!d.more;
            });
        }
        var pseq = 0;
        function loadPay(reset) {
            var my = ++pseq, Y = st.pay;
            if (reset) { Y.page = 1; }
            Y.loading = true; Y.err = null;
            payments(vm.club, vm.mid, { page: Y.page, per: PER }).then(function (d) {
                if (my !== pseq) { return; }
                Y.loading = false;
                if (!d || d.success === false) { Y.err = (d && d.message) || 'The payments could not be loaded.'; return; }
                var rows = (d.rows || []).map(payOf);
                Y.rows = Y.page > 1 ? Y.rows.concat(rows) : rows;
                Y.total = +d.total || 0; Y.more = !!d.more;
            });
        }

        /* an invoice row in the shape the account-now list draws (the same partial, the same controller functions) */
        function rowOf(i) {
            i.st = McPay.WORDS[i.word] ? i.word : 'issued';
            i._w = McPay.WORDS[i.st];
            i._k = /member/i.test(i.title || '') ? 'membership' : i.plane_log_sheet_id ? 'hire' : 'fee';
            i._payable = i.st === 'issued' || i.st === 'failed' || i.st === 'dd' || i.st === 'cancelled' || i.st === 'charged_back';
            return i;
        }
        function payOf(p) {
            var m = McMoneyKit.method(p.method), w = McMoneyKit.pay(p);
            p._m = m; p._w = w;
            p._card = McFmt.card(p.card);
            p._title = p.method === 'card' ? (p._card || 'Card') : p.method === 'machine' ? 'Card machine' : m.t;
            /* the second line says what the first does not: how a card was taken, which collection, where cash went */
            p._sub = p.method === 'card' ? (McMoneyKit.cardHow({ card: p.card, member: { first_name: vm.first } }) || 'Card')
                : p.method === 'machine' ? (p._card || 'At the desk')
                : p.method === 'dd' ? (p.collection && p.collection.on ? 'Collection of ' + McFmt.date(p.collection.on) : 'From ' + vm.first + '’s bank')
                : p.method === 'cash' || p.method === 'transfer' ? (p.invoices && p.invoices.length ? 'Paid at the desk' : 'Into account credit')
                : p.method === 'credit' ? 'Used on ' + (p.invoices && p.invoices.length === 1 ? 'an invoice' : 'invoices') : (p.sub || '');
            p._inv = (p.invoices || []).map(function (l) { return l.number; }).join(', ');
            return p;
        }

        /* ── the figures, the breakdowns, the chart ── */
        function build(d) {
            var f = d.figures || {}, cur = d.currency, first = vm.first;
            var inv = f.invoiced || {}, paid = f.paid || {}, due = f.still_to_pay || {}, back = f.refunded || {}, bank = f.with_bank || {};
            var dueBank = (due.with_bank || {}), dueFail = (due.failed || {});
            st.tiles = [
                { id: 'invoiced', k: 'Invoiced', icon: 'fa-file-invoice', v: money(inv.amount, cur),
                    s: McFmt.plural(+inv.count || 0, 'invoice') + (+inv.free ? ' · ' + (+inv.free === +inv.count ? (+inv.count === 1 ? 'free' : 'all free') : (+inv.free) + ' of them free') : '') },
                { id: 'paid', k: 'Paid', icon: 'fa-hand-holding-usd', v: money(paid.amount, cur), tone: '',
                    s: (+paid.count ? McFmt.plural(+paid.count, 'payment') : 'No payment yet') + (+bank.amount ? ' · ' + money(bank.amount, cur) + ' with the bank' : '') },
                { id: 'due', k: 'Still to pay', icon: 'fa-hourglass-half', v: money(due.amount, cur), tone: +dueFail.amount ? 'bad' : +due.amount ? 'attn' : '',
                    s: +due.count ? McFmt.plural(+due.count, 'invoice') + ' from this period' + (+dueFail.amount ? ' · ' + money(dueFail.amount, cur) + ' failed' : +dueBank.amount ? ' · ' + money(dueBank.amount, cur) + ' being collected' : '')
                        : 'Every invoice of this period is paid' },
                { id: 'back', k: 'Refunded or credited', icon: 'fa-undo', v: money(back.amount, cur),
                    s: (+(back.refunds || {}).count || +(back.credit_notes || {}).count)
                        ? [+(back.refunds || {}).count ? McFmt.plural(+back.refunds.count, 'refund') : '', +(back.credit_notes || {}).count ? McFmt.plural(+back.credit_notes.count, 'credit note') : ''].filter(Boolean).join(' · ')
                        : 'Nothing given back' }
            ];
            st.avg = f.per_month !== null && f.per_month !== undefined ? 'About ' + money(f.per_month, cur) + ' a month over this period' : '';
            var nc = f.not_counted || {}, parts = [];
            if (+(nc.voided || {}).count) { parts.push(McFmt.plural(+nc.voided.count, 'voided invoice') + ' (' + money(nc.voided.amount, cur) + ')'); }
            if (+(nc.refunded || {}).count) { parts.push(McFmt.plural(+nc.refunded.count, 'refunded invoice') + ' (' + money(nc.refunded.amount, cur) + ')'); }
            if (+(nc.reversal || {}).count) { parts.push(McFmt.plural(+nc.reversal.count, 'credit for a void', 'credits for voids')); }
            st.notCounted = parts.length ? 'Not counted in Invoiced: ' + parts.join(', ') + '.' : '';
            st.refused = +(f.refused || {}).count ? McFmt.plural(+f.refused.count, 'direct debit') + ' the bank did not pay (' + money(f.refused.amount, cur) + '): never counted as paid.' : '';
            st.words = McMbrPeriod.words(d.range);
            st.label = (d.range && d.range.label) || '';
            st.lcLabel = d.range && d.range.key === 'custom' ? 'between ' + st.words : st.label.charAt(0).toLowerCase() + st.label.slice(1);
            st.empty = !(+inv.count || +paid.count || +(f.refunded || {}).amount || +(d.payments_count) || +(d.counts || {}).all);

            var tot = +inv.amount || 0;
            st.kinds = (d.kinds || []).map(function (k) {
                return { k: k.k, t: k.t, ic: KIND_IC[k.k] || 'fa-receipt', amount: money(k.amount, cur), neg: +k.amount < 0, share: pct(k.share),
                    bar: '--v:' + Math.min(100, Math.round(Math.abs(+k.share || 0) * 1000) / 10) + '%', sub: McFmt.plural(+k.invoices || 0, 'invoice') };
            });
            st.kindsTotal = money(tot, cur);
            st.methods = (d.methods || []).map(function (m) {
                var mk = McMoneyKit.method(m.k);
                return { k: m.k, t: m.t, ic: mk.ic, amount: money(m.amount, cur), share: pct(m.share), bar: '--v:' + Math.min(100, Math.round((+m.share || 0) * 1000) / 10) + '%',
                    sub: McFmt.plural(+m.count || 0, 'payment'),
                    cards: (m.cards || []).map(function (c) { return { t: McFmt.card(c.card), amount: money(c.amount, cur), sub: McFmt.plural(+c.count || 0, 'payment') }; }) };
            });
            st.paidTotal = money(paid.amount, cur);
            var cu = f.credit_used || {};
            st.credit = +cu.count ? { amount: money(cu.amount, cur), sub: McFmt.plural(+cu.count, 'time') } : null;
            st.notes = (d.credit_notes || []).map(function (c) {
                return { t: 'Credit note' + (c.number ? ' ' + c.number : ''), sub: McFmt.date(c.on) + (c.invoice ? ' · on invoice ' + c.invoice : '') + (c.why ? ' · ' + c.why : ''), amount: money(c.amount, cur) };
            });

            /* over time: one series (Invoiced), the value over each column; the table adds Paid */
            var S = d.series || {}, rows = S.rows || [], max = 0;
            rows.forEach(function (r) { max = Math.max(max, +r.invoiced || 0); });
            st.unit = S.unit === 'year' ? 'year' : 'month';
            st.cols = rows.map(function (r, n) {
                var v = +r.invoiced || 0, lb = bucketLabel(r.key, st.unit, n === 0);
                return { key: r.key, a: lb.a, b: lb.b, v: v ? short(v, cur) : '', zero: v <= 0, h: '--h:' + (max > 0 && v > 0 ? Math.max(2, Math.round(v / max * 100)) : 0) + '%',
                    tip: bucketLong(r.key, st.unit) + ': ' + money(v, cur) + ' invoiced' };
            });
            st.table = rows.map(function (r) { return { t: bucketLong(r.key, st.unit), inv: money(r.invoiced, cur), n: +r.invoices || 0, paid: money(r.paid, cur) }; });
            var tp = 0; rows.forEach(function (r) { tp += +r.paid || 0; });
            st.tableTot = { inv: money(tot, cur), n: +inv.count || 0, paid: money(Math.round(tp * 100) / 100, cur) };
            st.hasChart = rows.some(function (r) { return +r.invoiced || +r.paid; });
            st.chartNote = rows.length > 1 ? (st.unit === 'year' ? 'By year: the period is longer than two years.' : '') : '';
        }

        /* ── the lists ── */
        st.setList = function (k) { st.list = k; };
        st.invFilter = function (f) { if (st.inv.f === f) { return; } st.inv.f = f; vm.invOpen = null; loadInv(true); };
        var qT = null;
        st.invSearch = function () { if (qT) { $timeout.cancel(qT); } qT = $timeout(function () { vm.invOpen = null; loadInv(true); }, 300); };
        st.invMore = function () { st.inv.page++; loadInv(false); };
        st.payMore = function () { st.pay.page++; loadPay(false); };
        st.payToggle = function (p) { st.pay.open = st.pay.open === p.id ? null : p.id; };
        st.invCount = function (k) { return +(st.inv.counts || {})[k] || 0; };
        /* an invoice a payment paid → the Invoices list, searched for it */
        st.findInv = function (num) { st.list = 'inv'; st.inv.f = 'all'; st.inv.q = num; vm.invOpen = null; loadInv(true); };
        st.allTime = function () { McMbrPeriod.sel.key = 'all'; McMbrPeriod.sel.from = null; McMbrPeriod.sel.to = null; loadAll(); };
        st.clearQ = function () { st.inv.q = ''; loadInv(true); };

        /* ── the download (the server builds the CSV; the page saves it, as Voucher sales does) ── */
        st.download = function (what) {
            if (st.busy[what]) { return; }
            st.busy[what] = true;
            exportCsv(vm.club, vm.mid, what).then(function (d) {
                st.busy[what] = false;
                if (!d || d.success === false || typeof d.csv !== 'string') { ToastService.error('Not downloaded', (d && d.message) || 'The spreadsheet could not be made.'); return; }
                try {
                    var blob = new $window.Blob(['\ufeff' + d.csv], { type: (d.mime || 'text/csv') + ';charset=utf-8' }), url = $window.URL.createObjectURL(blob), a = $window.document.createElement('a');
                    a.href = url; a.download = d.filename || (what + '.csv'); $window.document.body.appendChild(a); a.click(); a.remove();
                    $timeout(function () { $window.URL.revokeObjectURL(url); }, 4000);
                } catch (e) { ToastService.error('Not downloaded', 'This browser would not save the file.'); }
            });
        };

        /* a payment taken from a row (vm.take → the controller reloads vm.moneyD): the figures here follow */
        var lastMoney = null;
        $scope.$watch(function () { return vm.moneyD; }, function (now) {
            if (now && lastMoney && now !== lastMoney && st.d) { loadAll(); }
            if (now) { lastMoney = now; }
        });
        /* opened straight on this view (?money=all) once the member is known, or shown again after the Logbook tab changed the
           shared period: read again whenever what is on show was read for another period */
        function sig() { var s = McMbrPeriod.sel; return [s.key, s.from || '', s.to || ''].join('|'); }
        $scope.$watch(function () { return vm.tab === 'money' && st.view === 'all' && !!vm.m ? sig() : ''; }, function (now) {
            if (now && now !== st.sig && !st.loading) { loadAll(); }
        });
    }
}
