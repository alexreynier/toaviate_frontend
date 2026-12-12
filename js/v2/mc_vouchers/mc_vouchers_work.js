/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Vouchers, the working side (Ops) · package `vouchers_office`, 20 Nov 2026. Design: mockups/manage-club/
   vouchers.html. The shared pieces, states and data are js/v2/mc_vouchers/mc_vouchers.js; setup is mc_voucher_setup.js.
     McVouchersController       the list (Needs you first, chips, search, source) + the Sales tab (Accounting)
     McVoucherController        one voucher: the next step, five moments, who, money, the voucher, the certificate, More,
                                and every dialog (book / move, did it fly, resend, print, more time, who, refund, at the desk)
     McVoucherSellController    Sell a voucher at the desk (four steps; card payments through McPay)
     McVoucherOtherController   A voucher from another seller
     McVoucherKioskController   the handed-over screen (only the form; staff sign back in with the step-up)
   Who: the API's `can` {work, sales, refund, free, setup} draws every button; the server re-checks everything.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* the "Who can do what here" rows (mockup WHO; one admin tier since 21 Nov 2026: admins hold Ops and Accounting staff's powers) */
var VCH_WORK_WHO = [
    ['ops', '<b>Work the vouchers:</b> sell one at the desk or give one free (a prize, a thank-you), add one from another seller, book a date, confirm a date somebody asked for, ring someone back, mark a flight flown or rebook it, send or print a voucher again, give more time.'],
    ['accounts', 'See every voucher and the <b>Sales</b> tab, and <b>refund</b> one. They don’t book flights.', 'part'],
    ['manager', 'Everything Ops staff and Accounting staff do here: work the vouchers, see the Sales tab and refund one.'],
    ['superadmin', 'Everything, here and in setup.'],
    ['instructor', 'Confirm a date asked for with them, from their own dashboard. They can’t open this page.', 'no'],
    ['member', 'The holder books, moves and cancels their own flight in My Account → Vouchers.', 'part']
];

/* the club a voucher page works on: one where they work the vouchers, else one where they keep the books */
function vchClubOf(McClub) {
    var c = McClub.id('ops');
    if (!McClub.holds(c, 'ops')) { var a = McClub.id('accounting'); if (McClub.holds(a, 'accounting')) { c = a; } }
    return c;
}
/* an error card for a page that could not load */
function vchLoadErr(d) {
    if (d && d.error === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Vouchers are for Ops staff, Accounting staff, admins and super admins.', retry: false }; }
    if (d && d.error === 'NOT_A_MEMBER') { return { icon: 'fa-lock', title: 'Not your club', text: d.message || 'You are not a member of this club.', retry: false }; }
    if (d && d.error === 'NOT_FOUND') { return { icon: 'fa-search', title: 'Not found', text: d.message || 'This voucher is not at this club.', retry: false }; }
    return { icon: 'fa-wifi', title: 'Couldn’t load the vouchers', text: (d && d.message) || 'Check the connection and try again.', retry: true };
}

/* ═════════════════════════ THE LIST (+ Sales) ═════════════════════════ */
app.controller('McVouchersController', McVouchersController);
McVouchersController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', 'McClub', 'McFmt', 'VchData', 'VchModel', 'VchStatus', 'ToastService'];
function McVouchersController($scope, $state, $stateParams, $timeout, $window, McClub, McFmt, VchData, VchModel, VchStatus, ToastService) {
    var vm = this, FILTERS = ['all', 'needs', 'open', 'booked', 'done', 'over'], PER = 50, seq = 0, qTimer = null;
    vm.M = VchModel; vm.S = VchStatus; vm.F = McFmt;
    vm.who = VCH_WORK_WHO;
    vm.club = vchClubOf(McClub);
    vm.tab = $stateParams.tab === 'sales' ? 'sales' : 'list';
    vm.filter = FILTERS.indexOf($stateParams.filter) > -1 ? $stateParams.filter : 'all';
    vm.src = ['web', 'desk', 'other'].indexOf($stateParams.src) > -1 ? $stateParams.src : '';
    vm.q = $stateParams.q || '';
    vm.loading = true; vm.err = null; vm.d = null; vm.rows = []; vm.more = false; vm.paging = false;
    vm.sales = null; vm.salesLoading = false; vm.salesErr = null;

    function sync() {
        $state.go('.', { tab: vm.tab === 'sales' ? 'sales' : null, filter: vm.filter === 'all' ? null : vm.filter, src: vm.src || null, q: (vm.q || '').trim() || null }, { notify: false, location: 'replace' });
    }
    function load(append) {
        var my = ++seq, page = append ? (vm.d.page + 1) : 1;
        if (append) { vm.paging = true; } else if (!vm.d) { vm.loading = true; }
        vm.err = null;
        return VchData.list(vm.club, { filter: vm.filter, src: vm.src, q: (vm.q || '').trim(), page: page, per_page: PER }).then(function (d) {
            if (my !== seq) { return; }
            vm.loading = false; vm.paging = false;
            if (!d || d.success === false) { if (!append) { vm.err = vchLoadErr(d); vm.d = null; } else { ToastService.error('Couldn’t load more', (d && d.message) || 'Try again.'); } return; }
            vm.rows = append ? vm.rows.concat(d.vouchers || []) : (d.vouchers || []);
            vm.d = d;
            vm.more = d.page < d.pages;
            vm.can = d.can || {};
            vm.chipList = chips(d.counts || {});
            vm.needs = (d.counts && d.counts.all) ? (d.needs || []).map(function (n) { return { tone: n.tone, icon: n.icon, t: n.t, s: n.s, go: n.go, voucher_id: n.voucher_id, filter: n.filter }; }) : undefined;
            split();
            if (vm.tab === 'sales' && vm.can.sales && !vm.sales) { loadSales(); }
        });
    }
    function split() {
        var first = vm.d && vm.d.needs_first;
        vm.needRows = first ? vm.rows.filter(function (v) { return v.status && v.status.grp === 'needs'; }) : [];
        vm.restRows = first ? vm.rows.filter(function (v) { return !(v.status && v.status.grp === 'needs'); }) : vm.rows;
        vm.needN = first ? (vm.d.counts.needs || 0) : 0;
        vm.restN = first ? Math.max(0, vm.d.total - vm.needN) : vm.d.total;
    }
    function chips(c) {
        return VchStatus.CHIPS.filter(function (x) { return x[0] === 'all' || c[x[0]] || vm.filter === x[0]; }).map(function (x) { return { k: x[0], t: x[1], n: c[x[0]] || 0 }; });
    }
    vm.setFilter = function (f) { if (vm.tab !== 'list') { vm.tab = 'list'; } vm.filter = f; sync(); load(false); };
    vm.setSrc = function (s) { vm.src = s; sync(); load(false); };
    vm.search = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { sync(); load(false); }, 300); };
    vm.reset = function () { vm.filter = 'all'; vm.src = ''; vm.q = ''; sync(); load(false); };
    vm.loadMore = function () { if (vm.more && !vm.paging) { load(true); } };
    vm.open = function (v) { $state.go('dashboard.v2.mc_voucher', { id: v.id }); };
    vm.needGo = function (n) { if (n.voucher_id) { $state.go('dashboard.v2.mc_voucher', { id: n.voucher_id }); } else { vm.setFilter('needs'); } };
    vm.go = function (where) { $state.go(where === 'sell' ? 'dashboard.v2.mc_voucher_sell' : 'dashboard.v2.mc_voucher_other'); };
    vm.setTab = function (t) { vm.tab = t; sync(); if (t === 'sales' && vm.can && vm.can.sales && !vm.sales) { loadSales(); } };
    vm.rowAct = function (v) { return vm.can && vm.can.work ? VchStatus.act(v.status) : ''; };
    vm.retry = function () { load(false); };

    /* ── Sales (Accounting) ── */
    function loadSales() {
        vm.salesLoading = true; vm.salesErr = null;
        VchData.sales(vm.club, {}).then(function (d) {
            vm.salesLoading = false;
            if (!d || d.success === false) { vm.salesErr = vchLoadErr(d); return; }
            vm.sales = d;
            var t = d.tiles || {}, a = function (k) { return (t[k] && t[k].amount) || 0; }, n = function (k) { return (t[k] && t[k].count) || 0; };
            vm.salesTiles = [
                { icon: 'fa-ticket-alt', k: 'Sold', v: McFmt.money(a('sold')), s: McFmt.plural(n('sold'), 'voucher') + ' in the last 12 months' },
                { icon: 'fa-hourglass-half', k: 'Still to fly', v: McFmt.money(a('to_fly')), s: McFmt.plural(n('to_fly'), 'voucher') + ' paid for and not flown yet', tone: 'attn' },
                { icon: 'fa-check', k: 'Flown', v: McFmt.money(a('flown')), s: McFmt.plural(n('flown'), 'flight') + ' delivered', tone: 'good' },
                { icon: 'fa-hourglass-end', k: 'Expired unflown', v: McFmt.money(a('expired')), s: McFmt.plural(n('expired'), 'voucher') + ' ran out' },
                { icon: 'fa-undo', k: 'Refunded', v: McFmt.money(a('refunded')), s: McFmt.plural(n('refunded'), 'voucher') }
            ];
            var max = Math.max.apply(null, [1].concat((d.sources || []).map(function (s) { return +s.amount || 0; })));
            vm.srcRows = (d.sources || []).map(function (s) { return { label: s.label, n: s.count, amount: s.amount, pct: Math.round((+s.amount || 0) / max * 100) }; });
        });
    }
    vm.stands = function (s) {
        return s === 'flown' ? { c: 'ta-pill ta-pill--good', t: 'Flown' } : s === 'expired' ? { c: 'ta-pill ta-pill--muted', t: 'Expired' }
            : s === 'refunded' ? { c: 'ta-pill ta-pill--muted', t: 'Refunded' } : { c: 'ta-pill ta-pill--warn', t: 'Still to fly' };
    };
    vm.exporting = false;
    vm.exportSales = function () {
        if (vm.exporting) { return; }
        vm.exporting = true;
        VchData.salesExport(vm.club, { from: vm.sales && vm.sales.from, to: vm.sales && vm.sales.to }).then(function (d) {
            vm.exporting = false;
            if (!d || d.success === false || !d.csv) { ToastService.error('Not exported', (d && d.message) || 'The file could not be made. Try again.'); return; }
            try {
                var blob = new $window.Blob([d.csv], { type: d.mime || 'text/csv' }), url = $window.URL.createObjectURL(blob), a = document.createElement('a');
                a.href = url; a.download = d.filename || 'voucher-sales.csv'; document.body.appendChild(a); a.click();
                $timeout(function () { $window.URL.revokeObjectURL(url); a.remove(); }, 500);
                ToastService.success('Exported', McFmt.plural(+d.rows || 0, 'sale') + ', with invoice numbers and billing codes.');
            } catch (e) { ToastService.error('Not exported', 'This browser could not save the file.'); }
        });
    };
    vm.openSale = function (s) { if (s.id) { $state.go('dashboard.v2.mc_voucher', { id: s.id }); } };

    if (!vm.club) { vm.loading = false; vm.err = { icon: 'fa-lock', title: 'No club', text: 'Choose a club in the header first.', retry: false }; return; }
    McClub.load();
    load(false);
}

/* ═════════════════════════ ONE VOUCHER ═════════════════════════ */
app.controller('McVoucherController', McVoucherController);
McVoucherController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$interval', '$window', '$q', 'McClub', 'McFmt', 'McPay', 'McRoles',
    'VchData', 'VchModel', 'VchStatus', 'VchKiosk', 'VchPrint', 'ToastService', 'TaDocFull'];
function McVoucherController($scope, $rootScope, $state, $stateParams, $timeout, $interval, $window, $q, McClub, McFmt, McPay, McRoles,
    VchData, VchModel, VchStatus, VchKiosk, VchPrint, ToastService, TaDocFull) {
    var vm = this, E = VchModel.esc, poll = null, slotSeq = 0;
    vm.M = VchModel; vm.S = VchStatus; vm.F = McFmt;
    vm.club = vchClubOf(McClub);
    vm.id = +$stateParams.id || 0;
    vm.loading = true; vm.err = null; vm.v = null; vm.dlg = null; vm.x = {};
    vm.REASONS = ['Weather', 'The aircraft', 'The instructor', 'They could not come', 'They did not turn up'];
    vm.MORE = [[30, '1 month'], [90, '3 months'], [180, '6 months']];

    function load(first) {
        if (first) { vm.loading = true; }
        return VchData.one(vm.club, vm.id).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false || !d.voucher) { vm.err = vchLoadErr(d); vm.v = null; return; }
            vm.err = null;
            vm.v = d.voucher;
            vm.can = d.voucher.can || {};
            build();
            if (first && $stateParams.dlg) { var k = $stateParams.dlg; $state.go('.', { dlg: null }, { notify: false, location: 'replace' }); if (k === 'book' && vm.can.work) { vm.book(); } if (k === 'desk' && vm.can.work) { vm.desk(); } }
        });
    }
    function build() {
        var v = vm.v, st = v.status || {}, b = v.booking, w = E(VchModel.first(v.who.name)), work = !!vm.can.work, so = VchModel.src(v), f = v.flight || {};
        vm.st = st; vm.so = so; vm.w = VchModel.first(v.who.name);
        vm.heroTone = VchStatus.hero(st);
        vm.facts = [{ k: 'For', v: v.who.name || '—' }, { k: so.other ? 'Sold by' : 'Bought by', v: v.buyer.name || '—' }, { k: 'Use it by', v: McFmt.date(v.expiry) }, { k: 'Paid', v: McFmt.money(v.paid) }];
        vm.line = VchModel.line(v);
        vm.agr = VchModel.agreement(v);
        vm.left = v.days_left;
        vm.done = st.grp === 'done';
        vm.over = VchStatus.over(st);
        // the next step (the mockup's nextCard): a sentence and its buttons
        var btn = function (act, icon, t, primary) { return work ? { act: act, icon: icon, t: t, primary: !!primary } : null; };
        var inst = b ? (b.instructor || 'the instructor') : '', slot = b ? McFmt.dayLong(b.date) + ' at ' + b.time + ' · ' + E(b.reg) + (b.instructor ? ' with ' + E(b.instructor) : '') : '';
        var nx = null;
        switch (st.k) {
            case 'asked': nx = { tone: '', k: 'Next: your answer', t: w + ' asked for ' + McFmt.day(b.date) + ' at ' + b.time, s: E(b.reg) + (b.instructor ? ' with ' + E(b.instructor) : '') + ', asked ' + McFmt.inDays(McFmt.daysFrom(b.asked_at)) + '. Nothing is booked until someone confirms: ' + E(VchModel.first(inst)) + ' or the office, whoever is first.', btns: [btn('confirm', 'fa-check', 'Confirm it', 1), btn('book', 'fa-calendar-alt', 'Offer other times')] }; break;
            case 'didit': nx = { tone: '', k: 'Next: did it fly?', t: 'Booked for ' + McFmt.day(b.date) + ' at ' + b.time, s: slot + '. Booking the flight in marks the voucher flown by itself; this one was never booked in.', btns: [btn('flew', 'fa-check', 'Yes, it flew', 1), btn('notflown', 'fa-redo', 'No, rebook it')] }; break;
            case 'rebook': nx = { tone: '', k: 'Next: a new date', t: E(st.why || 'The flight did not go'), s: 'The voucher is ready to book again' + (v.who.email ? ', and ' + w + ' has a link to choose a new date' : '') + '. Nothing was used up.', btns: [btn('book', 'fa-calendar-alt', 'Book a new date', 1), v.who.email ? btn('resend', 'fa-paper-plane', 'Remind ' + vm.w) : null] }; break;
            case 'call': nx = { tone: '', k: 'Next: ring ' + w, t: w + ' asked you to call' + (v.call && v.call.phone ? ', on ' + E(v.call.phone) : ''), s: 'Asked ' + McFmt.inDays(McFmt.daysFrom(v.call && v.call.at)) + ': none of the dates online suited.' + (v.call && v.call.best ? ' Best time: ' + E(String(v.call.best).toLowerCase()) + '.' : '') + ' Book the date while you are on the phone.', btns: [btn('book', 'fa-calendar-alt', 'Book a date', 1), btn('called', 'fa-check', 'I have rung ' + vm.w)] }; break;
            case 'bounced': nx = { tone: '', k: 'Next: get it to ' + w, t: 'The email to ' + E(v.who.email) + ' did not arrive', s: 'It was sent on ' + McFmt.date(v.sent_at || v.sold_on) + ' and came back. Correct the address, or print the voucher for ' + E(VchModel.first(v.buyer.name)) + ' to hand over.', btns: [btn('resend', 'fa-at', 'Correct the address', 1), { act: 'print', icon: 'fa-print', t: 'Print it' }] }; break;
            case 'ending': nx = { tone: '', k: 'Runs out in ' + McFmt.plural(v.days_left, 'day'), t: 'Not booked, and it runs out on ' + McFmt.date(v.expiry), s: w + ' has not chosen a date. Book one together, or give the voucher more time.', btns: [btn('book', 'fa-calendar-alt', 'Book a date', 1), btn('extend', 'fa-hourglass-start', 'Give more time')] }; break;
            case 'booked': nx = { tone: 'info', k: 'Booked', t: McFmt.dayLong(b.date) + ' at ' + b.time, s: E(b.reg) + (b.instructor ? ' with ' + E(b.instructor) : '') + (f.slot_minutes ? ' · ' + VchModel.mins(f.slot_minutes) + ' at the airfield' : '') + '. It is on the scheduler as a trial lesson. ' + w + ' can move it online until 48 hours before.' + (v.agreement ? '' : ' <b>' + w + ' has not agreed to the terms and consent yet:</b> the link is in the email, or it is done at the desk before the flight.'), btns: [v.agreement ? null : btn('desk', 'fa-file-signature', 'Sign at the desk', 1), btn('book', 'fa-arrows-alt', 'Move it'), btn('notflown', 'fa-times', 'Cancel the flight')] }; break;
            case 'flown': nx = { tone: 'good', k: 'Flown', t: McFmt.dayLong(v.flown.date) + (v.flown.minutes ? ' · ' + VchModel.mins(v.flown.minutes) + ' in the aircraft' : ''), s: (v.flown.no_show ? 'Did not turn up: counted as used. ' : b ? E(b.reg) + (b.instructor ? ' with ' + E(b.instructor) : '') + '. ' : '') + 'The voucher is used.', btns: [v.cert ? { act: 'cert', icon: 'fa-award', t: 'The certificate' } : null] }; break;
            case 'expired': nx = { tone: 'quiet', k: 'Expired', t: 'Ran out on ' + McFmt.date(v.expiry) + ', never flown', s: 'The code no longer books a flight. Giving it more time brings it back.', btns: [btn('extend', 'fa-hourglass-start', 'Give more time')] }; break;
            case 'refunded': nx = { tone: 'quiet', k: 'Refunded', t: 'Refunded on ' + McFmt.date(v.refunded && v.refunded.at), s: (v.refunded && v.refunded.reason ? 'Reason: “' + E(v.refunded.reason) + '”. ' : '') + 'The code no longer works.', btns: [] }; break;
            case 'unpaid': nx = { tone: '', k: 'Next: the payment', t: McFmt.money(v.paid) + ' has not been paid yet', s: 'Sold at the desk on ' + McFmt.date(v.sold_on) + ': the card payment has not gone through. The code books nothing until it is paid. Take it now, or cancel the sale.', btns: [btn('takePay', 'fa-credit-card', 'Take the payment', 1), btn('cancelSale', 'fa-ban', 'Cancel the sale')] }; break;
            case 'cancelled': nx = { tone: 'quiet', k: 'Sale cancelled', t: 'The sale was cancelled before it was paid', s: 'The code never worked, and the invoice was voided.', btns: [] }; break;
        }
        if (!nx && v.parent_wait && v.parent_wait.by) {
            var pw = v.parent_wait;
            nx = { tone: 'info', k: 'Waiting for a parent', t: w + (pw.d ? ' chose ' + McFmt.day(pw.d) + (pw.t ? ' at ' + E(pw.t) : '') : ' is waiting for a parent'), s: (pw.age ? w + ' is ' + E(pw.age) + ', so ' : '') + E(pw.by) + (pw.rel ? ' (' + E(pw.rel) + ')' : '') + ' was emailed' + (pw.email ? ' at ' + E(pw.email) : '') + ' to read the terms and confirm. The time is held for 24 hours. Nothing is asked of you until ' + E(VchModel.first(pw.by)) + ' confirms.', btns: [btn('book', 'fa-calendar-alt', 'Book a date for ' + vm.w)] };
        }
        if (!nx) {
            var print = v.delivery === 'print' || (so.other && !v.who.email);
            nx = { tone: 'info', k: 'Next: a date', t: w + ' has not booked yet', s: (so.other ? 'Their ' + E(so.t) + ' voucher is on your list. ' : print ? 'Printed for ' + E(VchModel.first(v.buyer.name)) + ' to hand over on ' + McFmt.date(v.sold_on) + '. ' : v.delivery === 'later' && !v.sent_at ? 'It goes to ' + E(v.who.email) + ' by email on ' + McFmt.date(v.send_on) + '. ' : 'Emailed to ' + E(v.who.email) + ' on ' + McFmt.date(v.sent_at || v.sold_on) + '. ') + (v.claimed ? w + ' has claimed it and can book online.' : w + ' has not claimed it yet.') + ' You can book the date for them.', btns: [btn('book', 'fa-calendar-alt', 'Book a date for ' + vm.w, 1), v.who.email ? btn('resend', 'fa-paper-plane', 'Send it again') : null] };
        }
        nx.btns = (nx.btns || []).filter(Boolean);
        vm.next = nx;
        vm.tkFlight = { short: '' };
        vm.events = (v.events || []).slice(0, vm.allEvents ? 60 : 6);
        vm.peopleSub = v.gift ? 'A gift from ' + v.buyer.name : so.other ? 'Bought through ' + so.t : 'Bought for themselves';
        vm.mailSub = v.delivery === 'print' || (so.other && !v.who.email) ? (so.other ? 'Their own voucher, on our paper' : 'Printed on ' + McFmt.date(v.sold_on)) : v.delivery === 'later' && !v.sent_at ? 'Goes by email on ' + McFmt.date(v.send_on) : 'Emailed on ' + McFmt.date(v.sent_at || v.sold_on);
        vm.certCan = !!(v.cert && v.cert_look && v.cert_look.on !== false);
    }
    vm.reload = function () { return load(false); };
    vm.retry = function () { load(true); };
    vm.back = function () { $state.go('dashboard.v2.mc_vouchers'); };
    vm.showAllEvents = function () { vm.allEvents = true; build(); };
    vm.act = function (b) { if (vm[b.act]) { vm[b.act](); } };
    vm.canAccounting = function () { return McRoles.can('accounting', vm.club); };
    vm.invoice = function () { var i = vm.v && vm.v.invoice; if (i) { $state.go('dashboard.v2.mc_invoices', { open: i.id, q: i.number, period: 'all' }); } };
    function head() { return vm.v ? vm.v.who.name + ' · ' + VchModel.code(vm.v) : ''; }
    vm.head = head;
    function open(kind, x) { vm.dlg = kind; vm.x = x || {}; vm.busy = false; }
    vm.close = function () {
        if (vm.busy) { return; }
        stopPoll();
        vm.dlg = null; vm.x = {};
    };
    function done(msg, kind) { vm.busy = false; stopPoll(); vm.dlg = null; vm.x = {}; if (msg) { ToastService[kind || 'success'](msg); } return load(false); }
    function failInline(d, fallback) { vm.busy = false; ToastService.handledInline(); vm.x.err = (d && d.message) || fallback || 'That didn’t work. Try again.'; vm.x.errCode = d && d.error; }

    /* ── confirm a date asked for · I have rung them ── */
    vm.confirm = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.confirm(vm.club, vm.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { var b = vm.v.booking; ToastService.success('Confirmed', vm.w + (b && b.instructor ? ' and ' + VchModel.first(b.instructor) : '') + ' are told.'); load(false); return; }
            ToastService.error('Not confirmed', (d && d.message) || 'Try again.');
        });
    };
    vm.called = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.called(vm.club, vm.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { ToastService.success('Noted', vm.w + ' is back with the vouchers not booked yet.'); load(false); return; }
            ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    };

    /* ── Book a date / Move it: the free times (aircraft that can fly it × instructors who teach it) ── */
    vm.book = function () {
        var b = vm.v.booking, from = McFmt.today();
        open('book', { days: [], from: from, next: from, loading: true, sel: null, opt: null, optV: null, err: null, moving: !!(b && vm.st.k !== 'didit') });
        moreSlots();
    };
    function moreSlots() {
        var X = vm.x, my = ++slotSeq;
        X.loading = true;
        VchData.slots(vm.club, vm.id, { from: X.next, days: 7, per_page: 100 }).then(function (d) {
            if (my !== slotSeq || vm.dlg !== 'book') { return; }
            X.loading = false;
            if (!d || d.success === false) {
                if (d && d.error === 'NO_SLOTS') { X.none = d.message || 'No free times in these days.'; X.next = McFmt.addDays(X.next, 7); ToastService.handledInline(); return; }
                X.err = (d && d.message) || 'The free times could not be loaded.'; ToastService.handledInline(); return;
            }
            X.none = null;
            // none of the club's booking times is long enough: the server offers every hour instead (staff are not limited by the slots)
            X.short = d.fits === false ? (d.minutes || 0) : 0;
            (d.days || []).forEach(function (day) {
                day.label = McFmt.dayLong(day.date);
                (day.slots || []).forEach(function (s) { s.key = s.start; s.o = (s.options || [])[0] || null; s.n = (s.options || []).length; });
                if ((day.slots || []).length) { X.days.push(day); }
            });
            X.next = McFmt.addDays(d.from || X.next, d.num_days || 7);
            X.more = !!(d.pagination && d.pagination.has_more);
        });
    }
    vm.laterSlots = function () { if (!vm.x.loading) { moreSlots(); } };
    vm.pickSlot = function (s) {
        var X = vm.x; X.sel = s; X.err = null;
        X.opts = (s.options || []).map(function (o, i) { return { v: String(i), t: o.reg + ' · ' + o.instructor, s: o.type }; });
        X.optV = '0'; X.opt = s.options[0];
    };
    vm.pickOpt = function (v) { var X = vm.x; if (X.sel) { X.opt = X.sel.options[+v || 0]; } };
    vm.bookGo = function () {
        var X = vm.x; if (!X.sel || !X.opt || vm.busy) { return; }
        vm.busy = true; X.err = null;
        VchData.book(vm.club, vm.id, { plane_id: X.opt.plane_id, instructor_id: X.opt.instructor_id, start: X.sel.start, end: X.sel.end }).then(function (d) {
            if (d && d.success) {
                done((d.moved ? 'Moved to ' : 'Booked for ') + McFmt.day(X.sel.start) + ' at ' + X.sel.time + '. ' + vm.w + ' gets the date and a calendar file by email.');
                return;
            }
            failInline(d, 'It could not be booked.');
            if (d && (d.error === 'PLANE_TAKEN' || d.error === 'INSTRUCTOR_BUSY')) { X.days = []; X.next = X.from; X.sel = null; moreSlots(); }
        });
    };
    vm.sendLink = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.resend(vm.club, vm.id, { email: vm.v.who.email }).then(function (d) {
            if (d && d.success) { done(vm.w + ' is emailed a link to choose a date'); return; }
            failInline(d, 'It could not be sent.');
        });
    };

    /* ── Did it fly? ── */
    vm.flew = function () { open('flew'); };
    vm.flewGo = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.flown(vm.club, vm.id).then(function (d) { if (d && d.success) { done('Marked as flown'); return; } failInline(d, 'It could not be marked.'); });
    };
    vm.notflown = function () { var b = vm.v.booking; open('notflown', { why: null, used: false, gone: !!(b && b.end && McFmt.pd(b.end) < McFmt.nowDate()) });   /* the club's clock (TaClock) */ vm.notFx(); };
    vm.why = function (r) { vm.x.why = r; vm.x.errWhy = false; if (r !== 'They did not turn up') { vm.x.used = false; } vm.notFx(); };
    vm.notFx = function () { vm.x.fx = notEffects(); };
    function notEffects() {
        var X = vm.x, out = [['fa-calendar-times', 'careful', 'The booking comes off the scheduler.']];
        if (X.used) { return out.concat([['fa-ban', 'no', 'The voucher is <b>used</b>.']]); }
        return out.concat([['fa-redo', 'ok', 'The voucher is <b>ready to book again</b>: nothing is used up' + (vm.v.days_left < 30 ? ', and it gets 30 more days because it was close to running out' : '') + '.'],
            ['fa-envelope', 'quiet', E(vm.w) + ' gets an email with the reason and a link to choose a new date.']]);
    }
    vm.notGo = function () {
        var X = vm.x; if (!X.why) { X.errWhy = true; return; } if (vm.busy) { return; } vm.busy = true;
        VchData.notFlown(vm.club, vm.id, { reason: X.why, used: !!X.used }).then(function (d) {
            if (d && d.success) {
                done(d.used ? 'Marked as used: ' + vm.w + ' did not turn up' : 'Cancelled. ' + vm.w + ' can book again and has been told why.' + (d.extended_to ? ' It now runs until ' + McFmt.date(d.extended_to) + '.' : ''));
                return;
            }
            failInline(d, 'It could not be saved.');
        });
    };

    /* ── send it again · print ── */
    vm.resend = function () { open('resend', { email: vm.v.who.email || '', copy: false }); };
    vm.resendGo = function () {
        var X = vm.x; if (!VchModel.validEmail(X.email)) { X.errEmail = true; return; } if (vm.busy) { return; } vm.busy = true;
        VchData.resend(vm.club, vm.id, { email: String(X.email).trim(), copy_buyer: !!X.copy }).then(function (d) {
            if (d && d.success) { done('Sent to ' + d.sent_to + (d.copy_to ? ', with a copy to ' + d.copy_to : '')); return; }
            if (d && d.error === 'VALIDATION_ERROR') { vm.busy = false; ToastService.handledInline(); X.errEmail = true; return; }
            failInline(d, 'It could not be sent.');
        });
    };
    vm.print = function () { open('print'); };
    vm.printGo = function (sel) { $timeout(function () { VchPrint.print(document.querySelector(sel || '.vch-dlgprint .vtk'), 'ticket'); }); };

    /* ── Give more time · Change who it is for ── */
    vm.extend = function () { open('extend', { add: 90 }); vm.setAdd(90); };
    vm.setAdd = function (n) { vm.x.add = n; vm.x.delta = [['Use it by', McFmt.date(vm.v.expiry), McFmt.date(vm.extendTo())], [E(vm.w), '', 'Is emailed the new date']]; };
    vm.extendTo = function () { var v = vm.v, base = v.days_left < 0 ? McFmt.today() : v.expiry; return McFmt.addDays(base, vm.x.add || 90); };
    vm.extendGo = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.extend(vm.club, vm.id, vm.x.add || 90).then(function (d) { if (d && d.success) { done('It now runs until ' + McFmt.date(d.expiry)); return; } failInline(d, 'It could not be changed.'); });
    };
    vm.who2 = function () { open('who', { name: vm.v.who.name, email: vm.v.who.email || '' }); vm.x.fx = whoEffects(); };
    function whoEffects() {
        var v = vm.v, out = [['fa-ticket-alt', 'ok', 'The code stays <b>' + E(VchModel.code(v)) + '</b>, and so does the “use it by” date.']];
        if (v.claimed) { out.push(['fa-user-slash', 'careful', 'It comes off ' + E(vm.w) + '’s account.']); }
        if (v.booking && vm.st.k !== 'didit') { out.push(['fa-calendar-check', 'quiet', 'The booking on ' + McFmt.day(v.booking.date) + ' stays, in the new name.']); }
        return out;
    }
    vm.whoGo = function () {
        var X = vm.x, n = VchModel.splitName(X.name); X.err = {};
        if (!n.first_name) { X.err.name = true; } if (X.email && !VchModel.validEmail(X.email)) { X.err.email = true; }
        if (X.err.name || X.err.email || vm.busy) { return; } vm.busy = true;
        VchData.who(vm.club, vm.id, { first_name: n.first_name, last_name: n.last_name, email: String(X.email || '').trim() }).then(function (d) {
            if (d && d.success) { done('The voucher is now for ' + (n.first_name + ' ' + n.last_name).trim()); return; }
            if (d && d.error === 'VALIDATION_ERROR') { vm.busy = false; ToastService.handledInline(); X.err[d.field === 'email' ? 'email' : 'name'] = d.message || true; return; }
            failInline(d, 'It could not be changed.');
        });
    };

    /* ── Refund and cancel: the reason, what it does, then a second step (accounting staff + super admins) ── */
    vm.refund = function () {
        if (!vm.can.refund) { ToastService.warning('Accounting staff, admins and super admins refund vouchers'); return; }
        open('refund', { why: '', sure: null, way: wayOf(vm.v), effects: null });
        vm.x.fx = refundEffects();
    };
    function wayOf(v) { return v.source === 'other' ? 'seller' : v.source === 'web' ? 'card' : v.pay_method === 'cash' ? 'cash' : v.pay_method === 'none' ? 'free' : (v.pay_method === 'machine' || v.pay_method === 'card') ? 'card' : 'cash'; }
    function refundEffects() {
        var v = vm.v, X = vm.x, so = vm.so, way = (X.effects && X.effects.way) || X.way, amt = McFmt.money((X.effects && X.effects.amount != null) ? X.effects.amount : v.paid);
        var b = (X.effects && X.effects.booking) || (v.booking && vm.st.k !== 'didit' ? { start: v.booking.start } : null);
        var out = [['fa-ban', 'no', '<b>The code stops working</b> at once: it can’t be booked.']];
        if (b) { out.push(['fa-calendar-times', 'careful', 'The booking on ' + McFmt.day(b.start) + ' is cancelled and comes off the scheduler.']); }
        // return to source (owner, 21 Nov 2026): the server's split of what goes back where (effects.plan), never worked out here
        var pl = X.effects && X.effects.plan, who = E(VchModel.first(v.buyer.name) || 'the buyer');
        out.push(['fa-coins', way === 'card' || way === 'free' || way === 'credit' || way === 'both' ? 'ok' : 'careful', way === 'seller' ? E(so.t) + ' took the money: <b>the customer is refunded by them</b>, not by you.'
            : way === 'cash' ? '<b>Paid at the desk: give the ' + amt + ' back yourself.</b> This cancels the voucher and corrects the invoice.'
            : way === 'free' ? 'It was given free: no money moves.'
            : way === 'credit' ? '<b>' + McFmt.money(pl ? pl.credit : (X.effects && X.effects.amount)) + ' goes back to ' + who + '’s account credit</b> at the club, where it was paid from. Nothing goes to a card.'
            : way === 'both' && pl ? '<b>' + McFmt.money(pl.card) + ' goes back to the card</b> it was paid with (in 5 to 10 days) <b>and ' + McFmt.money(pl.credit) + ' to ' + who + '’s account credit</b>, each to where it came from.'
            : '<b>' + amt + ' goes back to the card</b> it was paid with, in 5 to 10 days.']);
        if (pl && +pl.by_hand >= 0.005) { out.push(['fa-hand-holding-usd', 'careful', '<b>' + McFmt.money(pl.by_hand) + ' was paid in cash or by transfer:</b> give that back yourself.']); }
        var mail = (X.effects && X.effects.buyer_email) || v.buyer.email;
        if (mail && way !== 'seller') { out.push(['fa-envelope', 'quiet', E(v.buyer.name || mail) + ' is emailed.']); }
        return out;
    }
    vm.refundAsk = function () {
        var X = vm.x; if (!String(X.why || '').trim()) { X.errWhy = true; return; } if (vm.busy) { return; } vm.busy = true; X.err = null;
        VchData.refund(vm.club, vm.id, { reason: String(X.why).trim() }).then(function (d) {
            vm.busy = false;
            // the page's own sentence (the server's message prints the amount without the £): the question in bold, then "It can’t be undone."
            if (d && d.error === 'CONFIRM_REQUIRED') { ToastService.handledInline(); X.effects = d.effects || null; X.sure = 'Refund ' + McFmt.money((X.effects && X.effects.amount != null) ? X.effects.amount : vm.v.paid) + ' and cancel voucher ' + VchModel.code(vm.v) + '?'; X.fx = refundEffects(); return; }
            if (d && d.success) { done('Refunded and cancelled. The code no longer works.'); return; }
            failInline(d, 'It could not be refunded.');
        });
    };
    vm.refundKeep = function () { vm.x.sure = null; };
    vm.refundGo = function () {
        var X = vm.x; if (vm.busy) { return; } vm.busy = true; X.err = null;
        VchData.refund(vm.club, vm.id, { reason: String(X.why).trim(), confirm: true }).then(function (d) {
            if (d && d.success) {
                var w = d.split && d.split.words ? d.split.words.charAt(0).toUpperCase() + d.split.words.slice(1) + '. ' : '';
                done('Refunded and cancelled. ' + w + 'The code no longer works.' + (d.credit_note ? ' A credit note was added: the month is closed in the books.' : '') + (d.warning ? ' ' + d.warning : ''));
                return;
            }
            X.sure = null; failInline(d, 'It could not be refunded. Nothing was changed.');
        });
    };

    /* ── a desk sale not paid yet: take it (McPay) or cancel the sale ── */
    vm.takePay = function () {
        var v = vm.v;
        if (!v.invoice) { ToastService.error('No invoice', 'This sale has no invoice to pay.'); return; }
        vm.busy = true;
        VchData.buyerMember(vm.club, v.buyer.email).then(function (uid) {
            vm.busy = false;
            // Q45 (owner, 21 Nov 2026): a buyer who is not a member pays the same way — McPay's guest mode on this sale's invoice
            // (the card machine, a card typed in, cash); nothing a member has. The voucher goes live on the server once paid.
            McPay.take(uid ? { club_id: vm.club, user_id: uid, invoices: [v.invoice.id], name: v.buyer.name, onDone: function () { afterPaid(); } }
                : { club_id: vm.club, guest: true, user_id: 0, invoices: [v.invoice.id], name: v.buyer.name, prefer: v.pay_method === 'card' ? 'new' : 'machine', onDone: function () { afterPaid(); } });
        });
    };
    function afterPaid() {
        VchData.paid(vm.club, vm.id).then(function (d) {
            if (d && d.success) { ToastService.success('Paid', 'Voucher ' + VchModel.code(vm.v) + ' is ready.'); }
            else if (d && d.error === 'NOT_PAID_YET') { ToastService.warning('Not paid yet', d.message); }
            load(false);
        });
    }
    vm.cancelSale = function () { open('cancelsale'); };
    vm.cancelSaleGo = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.cancelSale(vm.club, vm.id).then(function (d) { if (d && d.success) { done('The sale is cancelled. The code never worked.'); return; } failInline(d, 'It could not be cancelled.'); });
    };

    /* ── the certificate ── */
    vm.cert = function () { open('cert'); };
    vm.certPrint = function () { $timeout(function () { VchPrint.print(document.querySelector('.vch-dlgprint .vcf'), 'cert'); }); };

    /* ── At the desk: scan a code · hand over this screen · on paper ── */
    function wordings() {
        return VchData.setup(vm.club).then(function (d) {
            if (d && d.success !== false) { vm.words = d.wordings || null; vm.notice = (d.rules && d.rules.notice_hours) || 48; vm.clubFull = d.club || vm.v.club; }
            return d;
        });
    }
    vm.desk = function () {
        open('desk', { way: 'qr', qs: null, url: '', err: null, file: null });
        vm.x.kfx = kioskEffects();
        wordings();
        startQr(false);
    };
    function startQr(fresh) {
        var X = vm.x;
        X.qs = null; X.err = null;
        var go = function () {
            VchData.desk(vm.club, vm.id).then(function (d) {
                if (vm.dlg !== 'desk') { return; }
                if (!d || d.success === false || !d.token) { X.qs = 'none'; X.err = (d && d.message) || 'A desk code could not be made.'; ToastService.handledInline(); return; }
                X.qs = 'wait'; X.url = $window.location.origin + '/voucher_desk/' + d.token; X.expires = d.expires_at;
                if (fresh) { ToastService.success('A new code', 'The old one no longer works.'); }
                startPoll();
            });
        };
        if (fresh) { go(); return; }
        // someone may be filling it in right now: never revoke an opened code by just opening the dialog
        VchData.deskStatus(vm.club, vm.id).then(function (s) {
            if (vm.dlg !== 'desk') { return; }
            if (s && s.state === 'open') { X.qs = 'open'; X.openedAt = s.opened_at; X.openKind = s.kind; startPoll(); return; }
            go();
        });
    }
    // "Make a new code", and "Start again" on a code that was opened and never finished (a phone that walked off, a
    // hand-over screen that never came back): create() revokes it, so the three ways can be chosen again
    vm.deskNew = function () { stopPoll(); vm.x.openKind = null; startQr(true); };
    vm.deskOpenedWhen = function () {
        var at = vm.x.openedAt; if (!at) { return ''; }
        return (McFmt.daysFrom(at) === 0 ? 'at ' : 'on ' + McFmt.day(at) + ' at ') + McFmt.time(at);
    };
    vm.deskWay = function (w) { var X = vm.x; if (X.qs === 'open' || X.qs === 'done') { return; } X.way = w; if (w === 'qr' && !X.qs) { startQr(false); } };
    function startPoll() {
        stopPoll();
        poll = $interval(function () {
            if (vm.dlg !== 'desk') { stopPoll(); return; }
            var mine = poll; // an answer that lands after "Start again" / "Make a new code" is about the old code: ignored
            VchData.deskStatus(vm.club, vm.id).then(function (s) {
                var X = vm.x; if (poll !== mine || vm.dlg !== 'desk' || !s || s.success === false) { return; }
                if (s.state === 'open') { X.qs = 'open'; X.openedAt = s.opened_at; X.openKind = s.kind; }
                else if (s.state === 'done') { X.qs = 'done'; stopPoll(); load(false); }
                else if (s.state === 'old' || s.state === 'revoked') { if (X.qs === 'wait') { X.qs = 'old'; } stopPoll(); }
            });
        }, 3000);
    }
    function stopPoll() { if (poll) { $interval.cancel(poll); poll = null; } }
    vm.deskBusy = function () { return vm.x.qs === 'open' || vm.x.qs === 'done'; };
    function kioskEffects() {
        var w = E(vm.w);
        return [['fa-tablet-alt', 'quiet', 'The menu and everything else disappear: <b>only ' + w + '’s form</b> is on the screen.'],
            ['fa-lock', 'quiet', 'It is still your login underneath, so ' + w + ' <b>can’t get into ToAviate</b>: no members, no payments. When the screen comes back, <b>you sign back in</b> with your password and your second step.'],
            ['fa-signature', 'quiet', w + ' fills in their details, reads and agrees to the three things, and <b>signs</b>. Under 18: a parent or guardian who is here does it.']];
    }
    vm.kioskStart = function () {
        if (vm.busy) { return; } vm.busy = true; vm.x.err = null;
        wordings().then(function () {
            if (!vm.words) { failInline({ message: 'The wording people agree to could not be loaded. Try again.' }); return; }
            VchData.kiosk(vm.club, vm.id).then(function (d) {
                if (!d || d.success === false || !d.token || !d.device) { failInline(d, 'The screen could not be handed over.'); return; }
                var v = vm.v, me = ($rootScope.globals && $rootScope.globals.currentUser) || {}, c = vm.clubFull || v.club || {};
                VchKiosk.save({ club_id: vm.club, voucher_id: vm.id, token: d.token, device: d.device, at: Date.now(), staff: ((me.first_name || '') + ' ' + (me.last_name || '')).trim(),
                    voucher: { code: VchModel.code(v), name: v.who.name, email: v.who.email, expiry: v.expiry, booking: v.booking ? { start: v.booking.start, date: v.booking.date, time: v.booking.time } : null },
                    flight: { title: v.flight.title, min_age: v.flight.min_age, max_weight_kg: v.flight.max_weight_kg },
                    club: { title: c.title, logo: c.logo, mono: c.mono }, wordings: vm.words, notice: vm.notice || 48 });
                vm.busy = false; stopPoll(); vm.dlg = null;
                $state.go('mc_voucher_kiosk', { id: vm.id });
            });
        });
    };
    vm.pickFile = function (f) {
        if (!f) { return; }
        if (f.size > 20 * 1024 * 1024) { vm.x.fileErr = 'The file is over 20 MB.'; return; }
        if (!/^(image\/(png|jpe?g)|application\/pdf)$/.test(f.type)) { vm.x.fileErr = 'A photo or a scan: PDF, JPG or PNG.'; return; }
        vm.x.fileErr = null; vm.x.file = f; vm.x.fileSize = (f.size / 1048576).toFixed(1) + ' MB';
        if (vm.x.fileUrl) { $window.URL.revokeObjectURL(vm.x.fileUrl); }
        vm.x.fileUrl = /^image\//.test(f.type) ? $window.URL.createObjectURL(f) : null;
    };
    vm.clearFile = function () { if (vm.x.fileUrl) { $window.URL.revokeObjectURL(vm.x.fileUrl); } vm.x.file = null; vm.x.fileUrl = null; };
    vm.paperGo = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.paper(vm.club, vm.id, vm.x.file).then(function (d) {
            if (d && d.success) { done('Recorded: ' + vm.w + ' signed the paper form today' + (d.file_id ? ', with the scan' : '. Keep the form') + '.'); return; }
            failInline(d, 'It could not be recorded.');
        });
    };
    vm.printForm = function () { wordings().then(function () { $timeout(function () { VchPrint.print(document.querySelector('.vch-paperform'), 'form'); }, 60); }); };
    vm.scan = function () { open('scan', { file: null }); };
    vm.scanGo = function () {
        if (!vm.x.file || vm.busy) { return; } vm.busy = true;
        VchData.addForm(vm.club, vm.id, vm.x.file).then(function (d) {
            if (d && d.success) { done('The signed form is on the voucher'); return; }
            failInline(d, 'It could not be added.');
        });
    };
    vm.formView = function () {
        var a = vm.v.agreement; if (!a || !a.file_id || vm.formBusy) { return; }
        vm.formBusy = true;
        VchData.form(vm.club, vm.id, a.file_id).then(function (d) {
            vm.formBusy = false;
            if (!d || d.success === false || !d.data_uri) { ToastService.error('Couldn’t open the form', (d && d.message) || 'Try again.'); return; }
            var pdf = /pdf/.test(d.mime_type || ''), url = d.data_uri;
            try { var bin = atob(d.data_uri.split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) { arr[i] = bin.charCodeAt(i); } url = $window.URL.createObjectURL(new Blob([arr], { type: d.mime_type })); } catch (e) {}
            TaDocFull.open({ index: 0, count: 1, actions: false, at: function () { return { url: url, kind: pdf ? 'pdf' : 'image', title: 'The signed form', sub: vm.v.who.name, name: d.original_name }; } });
        });
    };

    function onKey(e) { if (e.key === 'Escape' && vm.dlg && !document.querySelector('.ta-docfull, .ta-combo--open, .tadp-pop--open')) { $scope.$apply(vm.close); } }
    document.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { document.removeEventListener('keydown', onKey); stopPoll(); if (vm.x && vm.x.fileUrl) { $window.URL.revokeObjectURL(vm.x.fileUrl); } });

    if (!vm.club || !vm.id) { vm.loading = false; vm.err = vchLoadErr({ error: 'NOT_FOUND' }); return; }
    McRoles.load(vm.club);
    load(true);
}

/* ═════════════════════════ SELL ONE AT THE DESK ═════════════════════════ */
app.controller('McVoucherSellController', McVoucherSellController);
McVoucherSellController.$inject = ['$scope', '$state', '$timeout', 'McClub', 'McFmt', 'McPay', 'VchData', 'VchModel', 'VchPrint', 'ToastService', 'McPick'];
function McVoucherSellController($scope, $state, $timeout, McClub, McFmt, McPay, VchData, VchModel, VchPrint, ToastService, McPick) {
    var vm = this, ckSeq = 0, ckTimer = null, mbTimer = null, mbSeq = 0;
    vm.M = VchModel; vm.F = McFmt;
    vm.club = McClub.id('ops');
    vm.loading = true; vm.err = null; vm.done = null;
    vm.WAYS = [['print', 'fa-print', 'Print it now'], ['email', 'fa-envelope', 'Email it now'], ['later', 'fa-calendar-day', 'Email it on a day']];
    vm.PAYS = [['machine', 'fa-cash-register', 'Card machine'], ['card', 'fa-credit-card', 'Card, typed in'], ['cash', 'fa-coins', 'Cash or bank transfer'], ['none', 'fa-hand-holding-heart', 'Nothing to pay']];
    vm.sendOpts = { allowPast: false, min: McFmt.addDays(McFmt.today(), 1) };
    /* the payment starts on the card machine when the club has one set (as drawn; 21 Nov 2026), else on cash as before */
    vm.hasMachine = false;
    /* E36 (owner, 22 Nov 2026): "Card machine" only at a club that has one (clubs.card_machine, the fact McPay's
       machine.has reads); until the setup read says so it is left out */
    function payList() { vm.payList = vm.PAYS.filter(function (p) { return p[0] !== 'machine' || vm.hasMachine; }); }
    payList();
    function blank() { return { flight: '', buyer: '', bemail: '', gift: true, who: '', wemail: '', msg: '', send: 'print', sendOn: McFmt.addDays(McFmt.today(), 1), code: '', pay: vm.hasMachine ? 'machine' : 'cash', err: {} }; }
    vm.L = blank();
    vm.chk = null;          // the code check: null | { ok: true, worth, price, … } | { ok: false, message }
    vm.member = 0;          // the buyer is a club member (their user id): card payments go through Take payment

    VchData.setup(vm.club).then(function (d) {
        vm.loading = false;
        if (!d || d.success === false) { vm.err = vchLoadErr(d); return; }
        vm.d = d;
        vm.hasMachine = !!(d.club && d.club.has_machine);
        payList();
        if (vm.hasMachine && vm.L.pay === 'cash' && !vm.L._payPicked) { vm.L.pay = 'machine'; }
        if (!vm.hasMachine && vm.L.pay === 'machine') { vm.L.pay = 'cash'; }
        vm.flights = d.flights || [];
        vm.flightList = vm.flights.map(function (f) {
            return { v: String(f.id), t: f.title, lead: '<span class="vch-pic" style="' + VchModel.picStyle(VchModel.picKey(f.id)) + '"><i class="fas fa-plane"></i></span>',
                s: f.on.desk ? McFmt.money(f.price) + (f.air_minutes ? ' · ' + VchModel.mins(f.air_minutes) : '') : '',
                off: f.on.desk ? '' : 'Not on sale: ' + (f.off_note || 'switched off in setup') };
        });
    });
    vm.f = function () { var id = +vm.L.flight; return (vm.flights || []).filter(function (x) { return x.id === id; })[0] || null; };
    vm.price = function () { var f = vm.f(); if (!f) { return 0; } return vm.chk && vm.chk.ok ? +vm.chk.price : +f.price; };
    vm.total = function () { return vm.L.pay === 'none' ? 0 : vm.price(); };
    vm.expiry = function () { var f = vm.f(); return f ? McFmt.addMonths(McFmt.today(), f.valid_months || 12) : ''; };
    vm.billing = function () { var f = vm.f(); return f ? (f.accounting_ref || (vm.d.rules && vm.d.rules.acc_sale) || '') : ''; };
    vm.sample = function () {
        var f = vm.f(), L = vm.L; if (!f) { return null; }
        var key = [f.id, L.gift, L.who, L.buyer, L.msg].join('|');
        if (vm._sk !== key) {
            vm._sk = key;
            vm._sample = { code: '••••••••', who: { name: (L.gift ? L.who : L.buyer) || 'Their name' }, buyer: { name: L.buyer || 'The buyer' }, gift: L.gift, message: L.gift ? L.msg : '', expiry: vm.expiry(),
                flight: { title: f.title, air_minutes: f.air_minutes, slot_minutes: f.slot_minutes, min_age: f.min_age, max_weight_kg: f.max_weight_kg } };
            vm._sflight = { short: f.short };
        }
        vm._sample.expiry = vm.expiry();
        return vm._sample;
    };
    vm.payS = function (k) {
        var t = vm.total();
        if (k === 'machine') { return 'The reader at the desk shows ' + McFmt.money(t); }
        if (k === 'card') { return 'For a sale on the phone'; }
        if (k === 'cash') { return 'You have the money already'; }
        return 'A prize or a thank-you: the voucher is free';
    };
    /* Q45 (owner, 21 Nov 2026: "it should absolutely accept non-members to pay with a credit card with the credit card machine"):
       the card ways are for every buyer; a member pays through their own Take payment, anyone else through its guest mode */
    vm.payOff = function () { return false; };
    vm.setPay = function (k) { if (vm.payOff(k)) { return; } vm.L.pay = k; vm.L._payPicked = true; vm.L.err.pay = false; };
    vm.cta = function () {
        var f = vm.f(), t = vm.total(), p = vm.L.pay;
        return !f ? 'Choose a flight first' : p === 'none' || t <= 0 ? 'Make the voucher' : p === 'machine' ? 'Send ' + McFmt.money(t) + ' to the reader' : p === 'card' ? 'Take ' + McFmt.money(t) + ' by card' : 'Make the voucher · ' + McFmt.money(t) + ' received';
    };
    vm.flightPicked = function () { delete vm.L.err.flight; check(); };
    vm.changed = function (k) { delete vm.L.err[k]; if (k === 'code' || k === 'bemail') { check(); } if (k === 'bemail') { member(); } };
    function check() {
        if (ckTimer) { $timeout.cancel(ckTimer); }
        var L = vm.L, my = ++ckSeq;
        if (!String(L.code || '').trim() || !L.flight || L.pay === 'none') { vm.chk = null; return; }
        ckTimer = $timeout(function () {
            VchData.codeCheck(vm.club, { code: String(L.code).trim().toUpperCase(), experience_id: L.flight, email: String(L.bemail || '').trim() }).then(function (d) {
                if (my !== ckSeq) { return; }
                if (!d || d.success === false) { vm.chk = { ok: false, message: (d && d.message) || 'The code could not be checked.' }; return; }
                vm.chk = d.ok === null ? null : d;
            });
        }, 350);
    }
    function member() {
        if (mbTimer) { $timeout.cancel(mbTimer); }
        var em = String(vm.L.bemail || '').trim(), my = ++mbSeq;
        if (!VchModel.validEmail(em)) { vm.member = 0; if (vm.payOff(vm.L.pay)) { vm.L.pay = 'cash'; } return; }
        mbTimer = $timeout(function () {
            VchData.buyerMember(vm.club, em).then(function (uid) { if (my !== mbSeq) { return; } vm.member = uid || 0; if (vm.payOff(vm.L.pay)) { vm.L.pay = 'cash'; } });
        }, 400);
    }
    vm.go = function () {
        var L = vm.L, f = vm.f(), err = {};
        if (!f) { err.flight = true; }
        if (!String(L.buyer).trim()) { err.buyer = true; }
        if (!VchModel.validEmail(L.bemail)) { err.bemail = true; }
        if (L.gift && !String(L.who).trim()) { err.who = true; }
        if (L.gift && L.send !== 'print' && !VchModel.validEmail(L.wemail)) { err.wemail = true; }
        if (L.gift && L.wemail && !VchModel.validEmail(L.wemail)) { err.wemail = true; }
        if (L.send === 'later' && !L.sendOn) { err.sendOn = true; }
        L.err = err;
        if (Object.keys(err).length || (vm.chk && vm.chk.ok === false)) {
            ToastService.warning('A couple of things to fill in first');
            if (err.flight) { McPick.open('vch-sflight'); }
            return;
        }
        if (vm.busy) { return; } vm.busy = true;
        var b = VchModel.splitName(L.buyer), w = VchModel.splitName(L.who);
        var body = { experience_id: f.id, buyer_first_name: b.first_name, buyer_last_name: b.last_name, buyer_email: String(L.bemail).trim(), gift: !!L.gift,
            delivery: L.send, send_on: L.send === 'later' ? L.sendOn : null, code: L.pay === 'none' ? '' : String(L.code || '').trim().toUpperCase(), pay: L.pay };
        if (L.gift) { angular.extend(body, { who_first_name: w.first_name, who_last_name: w.last_name, who_email: String(L.wemail || '').trim(), message: L.msg || '' }); }
        VchData.sell(vm.club, body).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) {
                ToastService.handledInline();
                if (d && d.error === 'VALIDATION_ERROR' && d.field) { var map = { experience_id: 'flight', buyer: 'buyer', bemail: 'bemail', who: 'who', wemail: 'wemail', send_on: 'sendOn', pay: 'pay' }; L.err[map[d.field] || d.field] = d.message || true; }
                else if (d && d.error === 'CODE_REFUSED') { vm.chk = { ok: false, message: d.message }; }
                else if (d && d.error === 'NOT_ON_SALE') { L.err.flight = d.message; }
                vm.sellErr = (d && d.message) || 'The voucher could not be made. Nothing was charged.';
                return;
            }
            vm.sellErr = null;
            vm.done = { v: d.voucher, invoice: d.invoice, pay: d.pay, sent: L.send, sendOn: L.sendOn, gift: L.gift };
            $timeout(function () { window.scrollTo(0, 0); });
            if (d.pay && d.pay.awaiting) { vm.takePay(); }
            else { ToastService.success(d.pay && d.pay.amount ? McFmt.money(d.pay.amount) + ' taken.' : 'Done', 'Voucher ' + VchModel.code(d.voucher) + ' is ready.'); }
        });
    };
    vm.takePay = function () {
        var D = vm.done; if (!D || !D.invoice) { return; }
        // a member: their Take payment; anyone else (Q45): McPay's guest mode on the sale's invoice, the way chosen at step 4 first
        McPay.take(vm.member ? { club_id: vm.club, user_id: vm.member, invoices: [D.invoice.id], name: D.v.buyer.name, onDone: function () { paid(); } }
            : { club_id: vm.club, guest: true, user_id: 0, invoices: [D.invoice.id], name: D.v.buyer.name, prefer: D.pay && D.pay.method === 'card' ? 'new' : 'machine', onDone: function () { paid(); } });
    };
    function paid() {
        VchData.paid(vm.club, vm.done.v.id).then(function (d) {
            if (d && d.success && d.voucher) { vm.done.v = d.voucher; vm.done.pay.awaiting = false; ToastService.success('Paid', 'Voucher ' + VchModel.code(d.voucher) + ' is ready.'); return; }
            if (d && d.error === 'NOT_PAID_YET') { ToastService.warning('Not paid yet', d.message); }
        });
    }
    vm.cancelSale = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.cancelSale(vm.club, vm.done.v.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { ToastService.success('The sale is cancelled', 'The code never worked.'); vm.again(); return; }
            ToastService.error('Not cancelled', (d && d.message) || 'Try again.');
        });
    };
    vm.doneLine = function () {
        var D = vm.done; if (!D) { return ''; }
        var v = D.v;
        if (D.pay && D.pay.awaiting) { return 'It works once ' + McFmt.money(D.pay.amount) + ' is paid. Take the payment, or cancel the sale.'; }
        return D.sent === 'print' ? 'Print it and hand it to ' + VchModel.first(v.buyer.name) + '.'
            : D.sent === 'later' ? 'It will be emailed to ' + v.who.name + ' on ' + McFmt.day(D.sendOn) + '.'
            : 'Emailed to ' + v.who.name + ' just now' + (D.gift && v.buyer.email !== v.who.email ? ', with a copy to ' + VchModel.first(v.buyer.name) : '') + '.';
    };
    vm.print = function () { $timeout(function () { VchPrint.print(document.querySelector('.vch-donetk .vtk'), 'ticket'); }); };
    vm.bookNow = function () { $state.go('dashboard.v2.mc_voucher', { id: vm.done.v.id, dlg: 'book' }); };
    vm.openIt = function () { $state.go('dashboard.v2.mc_voucher', { id: vm.done.v.id }); };
    vm.again = function () { vm.L = blank(); vm.done = null; vm.chk = null; vm.member = 0; vm.sellErr = null; };
    vm.back = function () { $state.go('dashboard.v2.mc_vouchers'); };
}

/* ═════════════════════════ FROM ANOTHER SELLER ═════════════════════════ */
app.controller('McVoucherOtherController', McVoucherOtherController);
McVoucherOtherController.$inject = ['$state', '$timeout', 'McClub', 'McFmt', 'VchData', 'VchModel', 'ToastService', 'McPick'];
function McVoucherOtherController($state, $timeout, McClub, McFmt, VchData, VchModel, ToastService, McPick) {
    var vm = this;
    vm.M = VchModel; vm.F = McFmt;
    vm.club = McClub.id('ops');
    vm.loading = true; vm.err = null; vm.done = null;
    vm.expOpts = { allowPast: false };
    function blank() { return { seller: '', ref: '', flight: '', who: '', email: '', expiry: '', err: {} }; }
    vm.O = blank();
    VchData.list(vm.club, { per_page: 1 }).then(function (d) {
        vm.loading = false;
        if (!d || d.success === false) { vm.err = vchLoadErr(d); return; }
        vm.can = d.can || {};
        vm.sellers = (d.sellers || []).filter(function (s) { return !s.removed; });
        vm.sellerList = vm.sellers.map(function (s) { return { v: String(s.id), t: s.name, s: 'Keeps ' + Math.round(100 - (+s.pays_pct || 0)) + '%', ic: 'fa-store' }; });
        vm.flights = d.flights || [];
        vm.flightList = vm.flights.map(function (f) { return { v: String(f.id), t: f.title, s: f.air_minutes ? VchModel.mins(f.air_minutes) : '', lead: '<span class="vch-pic" style="' + VchModel.picStyle(VchModel.picKey(f.id)) + '"><i class="fas fa-plane"></i></span>' }; });
        if (vm.sellers.length === 1) { vm.O.seller = String(vm.sellers[0].id); }
    });
    vm.s = function () { var id = +vm.O.seller; return (vm.sellers || []).filter(function (x) { return x.id === id; })[0] || null; };
    vm.f = function () { var id = +vm.O.flight; return (vm.flights || []).filter(function (x) { return x.id === id; })[0] || null; };
    vm.pays = function () { var s = vm.s(), f = vm.f(); return s && f ? Math.round(f.price * (+s.pays_pct || 0)) / 100 : 0; };
    vm.changed = function (k) { delete vm.O.err[k]; vm.dupId = null; };
    vm.go = function () {
        var O = vm.O, err = {};
        if (!vm.s()) { err.seller = true; } if (!String(O.ref).trim()) { err.ref = true; } if (!vm.f()) { err.flight = true; }
        if (!String(O.who).trim()) { err.who = true; } if (O.email && !VchModel.validEmail(O.email)) { err.email = true; } if (!O.expiry) { err.expiry = true; }
        O.err = err;
        if (Object.keys(err).length) { ToastService.warning('A couple of things to fill in first'); if (err.seller) { McPick.open('vch-osrc'); } else if (err.flight) { McPick.open('vch-oflight'); } return; }
        if (vm.busy) { return; } vm.busy = true;
        var n = VchModel.splitName(O.who);
        VchData.other(vm.club, { seller_id: +O.seller, ref: String(O.ref).trim(), experience_id: +O.flight, first_name: n.first_name, last_name: n.last_name, email: String(O.email || '').trim(), expiry: O.expiry }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) {
                ToastService.handledInline();
                if (d && d.error === 'DUPLICATE_REF') { O.err.ref = d.message || 'This voucher is already on your list'; vm.dupId = d.voucher_id || null; return; }
                if (d && d.error === 'VALIDATION_ERROR' && d.field) { var map = { seller_id: 'seller', experience_id: 'flight' }; O.err[map[d.field] || d.field] = d.message || true; return; }
                vm.saveErr = (d && d.message) || 'It could not be added.';
                return;
            }
            vm.saveErr = null;
            vm.done = { v: d.voucher, seller: vm.s() };
            ToastService.success('Added', 'Voucher ' + VchModel.code(d.voucher) + ' is on your list.');
            $timeout(function () { window.scrollTo(0, 0); });
        });
    };
    vm.openDup = function () { if (vm.dupId) { $state.go('dashboard.v2.mc_voucher', { id: vm.dupId }); } };
    vm.bookNow = function () { $state.go('dashboard.v2.mc_voucher', { id: vm.done.v.id, dlg: 'book' }); };
    vm.again = function () { vm.O = blank(); vm.done = null; vm.saveErr = null; };
    vm.back = function () { $state.go('dashboard.v2.mc_vouchers'); };
    vm.rules = function () { $state.go('dashboard.v2.mc_voucher_setup', { tab: 'rules' }); };
}

/* ═════════════════════════ THE HANDED-OVER SCREEN (kiosk) ═════════════════════════
   Only the form: the person flying fills in their details, the three agreements and a signature (POST pub/v2/vouchers/desk/
   {token}/finish with the device key). "Staff" → back to the office: the staff member's password, then their second step
   (an authenticator code, a code by e-mail or a passkey: StepUpService.Start / Verify, purpose kiosk_unlock), then
   kiosk_unlock. Nothing authenticated is called before the unlock (the session answers KIOSK_LOCKED to everything else). */
app.controller('McVoucherKioskController', McVoucherKioskController);
McVoucherKioskController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', '$rootScope', 'VchKiosk', 'VchData', 'VchModel', 'McFmt', 'StepUpService', 'ToastService'];
function McVoucherKioskController($scope, $state, $stateParams, $timeout, $interval, $rootScope, VchKiosk, VchData, VchModel, McFmt, StepUpService, ToastService) {
    var vm = this, cool = null;
    vm.M = VchModel; vm.F = McFmt;
    vm.rec = VchKiosk.get();
    vm.id = +$stateParams.id || (vm.rec && vm.rec.voucher_id) || 0;
    vm.ready = !!(vm.rec && vm.rec.token && vm.rec.device && String(vm.rec.voucher_id) === String(vm.id));
    vm.step = vm.ready ? 'form' : 'lock';
    vm.Q = { name: vm.ready ? vm.rec.voucher.name : '', email: vm.ready ? (vm.rec.voucher.email || '') : '', phone: '', dob: '', kin: '', kinp: '', gname: '', grel: 'parent', gphone: '', ok: false, t1: false, t2: false, t3: false, sig: '', sigType: false, sigName: '' };
    vm.e = {};
    vm.su = { stage: 'password', pw: '', code: '', err: '', busy: false };
    vm.staff = (vm.rec && vm.rec.staff) || (($rootScope.globals && $rootScope.globals.currentUser) ? (($rootScope.globals.currentUser.first_name || '') + ' ' + ($rootScope.globals.currentUser.last_name || '')).trim() : 'Staff');
    document.body.classList.add('vch-kiosk-on');
    $scope.$on('$destroy', function () { document.body.classList.remove('vch-kiosk-on'); if (cool) { $interval.cancel(cool); } });

    vm.flight = function () { return (vm.rec && vm.rec.flight) || {}; };
    vm.age = function () { return VchModel.ageOf(vm.Q.dob); };
    vm.young = function () { var a = vm.age(), min = vm.flight().min_age; return a != null && min != null && a < min; };
    vm.u18 = function () { var a = vm.age(); return a != null && a < 18 && !vm.young(); };
    vm.first = function () { return VchModel.first(vm.Q.name || (vm.rec && vm.rec.voucher && vm.rec.voucher.name)) || 'there'; };
    vm.when = function () { var b = vm.rec && vm.rec.voucher && vm.rec.voucher.booking; return b ? ' · ' + McFmt.dayLong(b.date) + ' at ' + b.time : ''; };
    vm.signer = function () { return vm.u18() ? (VchModel.first(vm.Q.gname) || 'The parent or guardian') : vm.first(); };
    vm.typed = function (k) { delete vm.e[k]; };
    vm.rel = function (r) { vm.Q.grel = r; };
    vm.go = function () {
        var Q = vm.Q, e = {}, tel = function (x) { return String(x || '').replace(/\D/g, '').length >= 9; };
        if (!String(Q.name).trim()) { e.name = 'Your name'; }
        if (!VchModel.validEmail(Q.email)) { e.email = 'An email address'; }
        if (!tel(Q.phone)) { e.phone = 'A mobile number'; }
        if (vm.age() == null) { e.dob = 'A date of birth, as day, month, year'; }
        if (vm.young()) { return; }
        if (vm.u18()) { if (!String(Q.gname).trim()) { e.gname = 'Their name'; } if (!tel(Q.gphone)) { e.gphone = 'A mobile number'; } }
        else { if (!String(Q.kin).trim()) { e.kin = 'A name'; } if (!tel(Q.kinp)) { e.kinp = 'Their number'; } }
        if (!Q.ok) { e.ok = 1; } if (!(Q.t1 && Q.t2 && Q.t3)) { e.agree = 1; } if (!VchModel.signed(Q)) { e.sig = 1; }
        vm.e = e;
        if (Object.keys(e).length) { focusFirst(); return; }
        if (vm.busy) { return; } vm.busy = true; vm.sendErr = null;
        var body = { device: vm.rec.device, name: String(Q.name).trim(), email: String(Q.email).trim(), phone: Q.phone, dob: Q.dob, weight_ok: true, t1: true, t2: true, t3: true };
        if (vm.u18()) { angular.extend(body, { guardian_name: String(Q.gname).trim(), guardian_rel: Q.grel, guardian_phone: Q.gphone }); }
        else { angular.extend(body, { kin_name: String(Q.kin).trim(), kin_phone: Q.kinp }); }
        if (Q.sigType) { body.signature_typed = String(Q.sigName).trim(); } else { body.signature = Q.sig; }
        VchData.deskFinish(vm.rec.token, body).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.step = 'done'; vm.finished = true; $timeout(function () { window.scrollTo(0, 0); }); return; }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR' && d.fields) {
                var map = { kin_name: 'kin', kin_phone: 'kinp', guardian_name: 'gname', guardian_phone: 'gphone', weight_ok: 'ok', signature: 'sig' };
                var e2 = {}; angular.forEach(d.fields, function (msg, k) { e2[map[k] || k] = msg; }); vm.e = e2; focusFirst(); return;
            }
            if (d && d.error === 'TOO_YOUNG') { vm.e = { dob: d.message }; return; }
            if (d && d.error === 'DESK_DONE') { vm.step = 'done'; vm.finished = true; return; }
            vm.sendErr = (d && d.message) || 'It could not be sent. Please hand this back to the desk.';
        });
    };
    function focusFirst() {
        $timeout(function () { var el = document.querySelector('.vch-kiosk .ta-field--error input, .vch-kiosk .vch-check--bad, .vch-kiosk .vch-agrees--bad, .vch-kiosk .vch-sigbox--bad'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } if (el && el.focus) { el.focus(); } }, 30);
    }

    /* ── back to the office: password → the second step → unlock ── */
    vm.lock = function () { vm.step = 'lock'; vm.su = { stage: 'password', pw: '', code: '', err: '', busy: false }; $timeout(function () { window.scrollTo(0, 0); var p = document.getElementById('vch-k-pw'); if (p) { p.focus(); } }, 60); };
    vm.backToForm = function () { vm.step = vm.finished ? 'done' : 'form'; };
    vm.suPw = function () {
        var su = vm.su; if (su.busy) { return; }
        if (!su.pw) { su.err = 'Your password'; return; }
        su.busy = true; su.err = '';
        StepUpService.Start(su.pw, 'kiosk_unlock', null).then(function (d) {
            su.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); }
            if (d && d.success && d.step_up_key) {
                su.key = d.step_up_key; su.method = d.method; su.publicKey = d.publicKey || null; su.challengeKey = d.challenge_key || null; su.sentTo = d.sent_to_masked || ''; su.alts = d.alternatives || [];
                su.stage = 'factor'; su.code = ''; su.rec = false;
                if (su.method === 'email_code') { cooldown(); }
                $timeout(function () { var c = document.getElementById('vch-k-code'); if (c) { c.focus(); } }, 80);
                return;
            }
            su.pw = '';
            su.err = d && d.error === 'WRONG_PASSWORD' ? 'That password wasn’t recognised. Try again.' : d && d.error === 'TOO_MANY_ATTEMPTS' ? (d.message || 'Too many attempts. Wait a few minutes.') : (d && d.message) || 'Your password could not be checked. Try again.';
        });
    };
    function cooldown() { if (cool) { $interval.cancel(cool); } vm.su.wait = 45; cool = $interval(function () { if (!vm.su) { return; } vm.su.wait -= 1; if (vm.su.wait <= 0) { $interval.cancel(cool); cool = null; } }, 1000); }
    vm.suResend = function () { var su = vm.su; if (su.wait > 0 || su.busy) { return; } su.stage = 'password'; vm.suPw(); };
    vm.suCode = function () {
        var su = vm.su; if (su.busy) { return; }
        var v = su.rec ? String(su.code || '').trim() : String(su.code || '').replace(/\s+/g, '');
        if (su.rec ? !v : !/^\d{6}$/.test(v)) { su.err = su.rec ? 'One of your recovery codes' : 'The 6-digit code'; return; }
        verify(su.rec ? { type: 'recovery', code: v } : { code: v });
    };
    vm.canPasskey = function () { var su = vm.su; return !!(su && su.publicKey && window.PublicKeyCredential && (su.method === 'passkey' || (su.alts || []).indexOf('passkey') > -1)); };
    function b64u(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) { s += String.fromCharCode(b[i]); } return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function fromB64u(s) { var bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) { b[i] = bin.charCodeAt(i); } return b.buffer; }
    vm.suPasskey = function () {
        var su = vm.su; if (su.busy || !su.publicKey) { return; }
        var pk;
        try { pk = angular.copy(su.publicKey); pk.challenge = fromB64u(pk.challenge); (pk.allowCredentials || []).forEach(function (c) { c.id = fromB64u(c.id); }); }
        catch (e) { su.err = 'Your passkey didn’t work. Try again.'; return; }
        su.busy = true; su.err = '';
        navigator.credentials.get({ publicKey: pk }).then(function (cred) {
            $timeout(function () {
                su.busy = false;
                verify({ type: 'passkey', challenge_key: su.challengeKey, credential: { id: cred.id, response: { clientDataJSON: b64u(cred.response.clientDataJSON),
                    authenticatorData: b64u(cred.response.authenticatorData), signature: b64u(cred.response.signature), userHandle: cred.response.userHandle ? b64u(cred.response.userHandle) : null } } });
            });
        }, function () { $timeout(function () { su.busy = false; su.err = 'Your passkey didn’t work. Try again.'; }); });
    };
    function verify(payload) {
        var su = vm.su; su.busy = true; su.err = '';
        StepUpService.Verify(su.key, payload).then(function (d) {
            if (d && d.success && d.step_up_token) {
                var club = (vm.rec && vm.rec.club_id) || 0;
                VchData.kioskUnlock(club, d.step_up_token).then(function (r) {
                    su.busy = false;
                    if (r && r.success) {
                        var fin = !!r.finished || vm.finished, vid = r.voucher_id || vm.id, who = vm.first();
                        VchKiosk.clear();
                        document.body.classList.remove('vch-kiosk-on');
                        $state.go('dashboard.v2.mc_voucher', { id: vid }, { location: 'replace' }).then(function () {
                            if (fin) { ToastService.success('Back in the office', who + '’s details and signed agreement are on the voucher.'); } else { ToastService.warning('Unlocked', 'Nothing was saved: the form was not finished.'); }
                        });
                        return;
                    }
                    ToastService.handledInline();
                    if (r && r.error === 'STEP_UP_REQUIRED') { su.stage = 'password'; su.pw = ''; su.err = 'That took too long. Your password again, please.'; return; }
                    su.err = (r && r.message) || 'The screen could not be unlocked. Try again.';
                });
                return;
            }
            su.busy = false;
            ToastService.handledInline();
            if (d && d.error === 'WRONG_CODE') { su.code = ''; su.err = d.attempts_remaining != null ? 'Wrong code: ' + d.attempts_remaining + ' tries left.' : 'Wrong code. Try again.'; return; }
            if (d && d.error === 'EXPIRED') { su.stage = 'password'; su.pw = ''; su.err = 'That took too long. Your password again, please.'; return; }
            su.err = (d && d.message) || 'That didn’t work. Try again.';
        });
    }
}
