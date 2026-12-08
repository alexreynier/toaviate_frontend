/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — McPay: TAKE PAYMENT and THE CARD MACHINE (foundation, 20 Nov 2026).
   Design: mockups/manage-club/member-money.js (payDlg, machDlg, reader) + invoices-payments.html (recDlg: cash or a bank
   transfer). Styles: css/v2/mc-core.css section 8 (mc-pay*, mc-payfor*, mc-cardel*, mc-pos*). Views: views/v2/mc_core/.
   API: the money package's v2 endpoints (mockups/v2-build/manage-club/money-be.md §2.6 + §3), role-aware: Ops OR Accounting
   staff, managers, super admins, ToAviate staff (the server re-checks everything; McPay only draws what `can` allows):
     GET  manage_club/v2/money/{club}/member/{user}         the member's payable invoices, credit, mandate, saved cards, reader, can
     GET  manage_club/v2/money/{club}/machine               is the reader online?
     POST manage_club/v2/money/{club}/take/dd               "Add to direct debit" / "Ask the bank again"
     POST manage_club/v2/money/{club}/take/record           cash or a bank transfer (account credit, pays the oldest first)
     POST manage_club/v2/money/{club}/take/saved            a saved card (3-D Secure = the member must do it: said, nothing paid)
     POST manage_club/v2/money/{club}/take/new_card (+ _done)  another card: Stripe's Payment Element in the dialog
     POST manage_club/v2/money/{club}/take/check            right before that card is confirmed: the account credit it was made
                                                             smaller by still there? (CREDIT_CHANGED = new amount, Pay again)
     POST manage_club/v2/members/{club}/save_card            "Save this card" (before confirmPayment): everyone who takes payments
                                                             — Ops staff, Accounting staff, admins, super admins, ToAviate staff
                                                             (owner, 21 Nov 2026: Q29; the members package's endpoint)
     POST manage_club/v2/money/{club}/take/machine          one PaymentIntent for the list, sent to the club's reader, then
     POST …/machine/{pi}/check (GET …/machine/{pi} until the money package's review fix lands) · …/retry · …/cancel

   ── Use ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
     McPay.take({ club_id, user_id, invoices: [ids]?, name?, guest?, prefer?, onDone(result)?, onClose(result)? }) → promise of the result
         guest: true = a buyer who is NOT a member (owner, 21 Nov 2026: Q45 — a walk-in at the till, a voucher sold at the desk):
         read with GET …/buyer?invoice_ids (invoices required); the card machine, a card typed in and cash / a transfer for exactly
         that sale; nothing a member has (account credit, saved cards, "Save this card", direct debit). prefer: 'machine' | 'new'
         = the way chosen first (the page asked already).
         Opens "Take payment · <name>" over the page (on <body>). invoices = the ones ticked at the start (default: everything
         to pay now — To pay + Failed; a queued direct debit is ticked only when named: "Take £x now"). Only that member's
         payable invoices are listed. onDone fires ONCE, the moment money is taken / requested / recorded (reload your list
         behind the dialog); onClose / the promise get the result when the dialog closes:
         { done: true, how: 'machine' | 'saved' | 'new' | 'dd' | 'record', invoice_ids, amount, paid?: [{id, number, amount}],
           card?: {brand, last4, funding, how} | null (Q160: a card payment's card, as the payment kept it; McFmt.card words it) }
         or { done: false } (closed) / { done: false, cancelled: true } (cancelled at the reader).
     McPay.record({ club_id, user_id, amount?, … })  the same dialog, opened on "Record a payment" (cash or a bank transfer)
     McPay.isOpen() · McPay.close() · McPay.WORDS (one word per invoice `st`, the mockup's INV_ST)
     A page may also mount it itself: <mc-take-payment opts="vm.payOpts" on-close="vm.payOpts = null"></mc-take-payment>
     (it moves itself to <body>), and the reader alone: <mc-card-machine run="{ club_id, user_id, invoice_ids, amount, what,
     name, first }" on-paid="…(card)" on-close="…(how, err)"> (how = 'done' | 'other' | 'cancelled'; err = why it could not start;
     card = the card presented, {brand, last4, funding, how} or null — Q160).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ the calls (resolve, never reject: a failure is the server's refusal or { success: false, error }) ═════════════ */
app.factory('McPayData', McPayData);
McPayData.$inject = ['$http', '$q'];
function McPayData($http, $q) {
    var pollByGet = {};      // club → true once the server answered that POST …/check does not exist yet
    var service = {
        member: member, buyer: buyer, machine: machine, dd: dd, record: record, saved: saved, newCard: newCard, newCardDone: newCardDone,
        saveCard: saveCard, startMachine: startMachine, check: check, retry: retry, cancel: cancel, why: why, plan: plan, credit: credit,
        checkCard: checkCard, dropCard: dropCard
    };
    return service;

    function base(club) { return '/api/v1/manage_club/v2/money/' + (+club || 0) + '/'; }
    function ok(res) { return (res && res.data) || { success: false, error: 'REQUEST_FAILED' }; }
    function fail(res) {
        var d = res && res.data;
        if (d && typeof d === 'object') { return d; }
        return { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', status: res && res.status };
    }
    function get(url) { return $http.get(url).then(ok, fail); }
    function post(url, body) { return $http.post(url, body || {}).then(ok, fail); }

    function member(club, user) { return get(base(club) + 'member/' + (+user || 0)); }
    /* a buyer who is NOT a member (owner, 21 Nov 2026: Q45 — a walk-in at the till, a voucher sold at the desk): the same answer
       as member(), for exactly these invoices, with nothing a member has (no credit, mandate or saved cards). IS_MEMBER + user_id
       when they are a member after all: read them with member() instead */
    function buyer(club, ids) { return get(base(club) + 'buyer?invoice_ids=' + encodeURIComponent((ids || []).map(Number).filter(Boolean).join(','))); }
    function machine(club) { return get(base(club) + 'machine'); }
    function dd(club, body) { return post(base(club) + 'take/dd', body); }
    function record(club, body) { return post(base(club) + 'take/record', body); }
    function saved(club, body) { return post(base(club) + 'take/saved', body); }
    function newCard(club, body) { return post(base(club) + 'take/new_card', body); }
    function newCardDone(club, body) { return post(base(club) + 'take/new_card_done', body); }
    /* "Save this card": the members package's v2 endpoint (Q29, 21 Nov 2026), not v1 cards/save_card_on_intent (managers only) */
    function saveCard(club, body) { return $http.post('/api/v1/manage_club/v2/members/' + (+club || 0) + '/save_card', body || {}).then(ok, fail); }
    function startMachine(club, body) { return post(base(club) + 'take/machine', body); }
    /* account credit first (owner, 21 Nov 2026, Q25 / Q26): the SERVER says what credit pays and what cash would pay —
       GET take/plan?user_id&invoice_ids=1,2[&amount&for=invoices|account]; POST take/credit pays them from credit alone */
    function plan(club, p) {
        var q = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return get(base(club) + 'take/plan' + (q.length ? '?' + q.join('&') : ''));
    }
    function credit(club, body) { return post(base(club) + 'take/credit', body); }
    /* round 2 (owner, 21 Nov 2026: "dont we wait for confirmation from the backend?"): asked right before "Another card" is
       confirmed at Stripe — { go: true }, or CREDIT_CHANGED with the new plan (that card form is cancelled: press Pay again) */
    function checkCard(club, body) { return post(base(club) + 'take/check', body); }
    /* e2e 22 Nov 2026: a card form this dialog prepared and never confirmed is let go: the account credit held beside it is free
       again at once (the server cancels its PaymentIntent first), not an hour later */
    function dropCard(club, body) { return post(base(club) + 'take/drop', body); }
    function pi(p) { return encodeURIComponent(String(p || '')); }
    /* what the reader says now. POST …/check (money review, 20 Nov: a poll that may settle a payment must not be a GET); the
       router answers "Unknown money endpoint." until it exists, then this club is asked with the GET it has today */
    function check(club, p) {
        if (pollByGet[club]) { return get(base(club) + 'machine/' + pi(p)); }
        return post(base(club) + 'machine/' + pi(p) + '/check').then(function (d) {
            if (d && d.success === false && d.error === 'NOT_FOUND' && /unknown money endpoint/i.test(d.message || '')) {
                pollByGet[club] = true;
                return get(base(club) + 'machine/' + pi(p));
            }
            return d;
        });
    }
    function retry(club, p) { return post(base(club) + 'machine/' + pi(p) + '/retry'); }
    function cancel(club, p) { return post(base(club) + 'machine/' + pi(p) + '/cancel'); }
    /* the server's own sentence for a refusal (never raw HTML, never an object) */
    function why(d, dflt) {
        if (!d) { return dflt || ''; }
        var m = d.message;
        if (m && typeof m === 'object') { m = m.message || m.error || ''; }
        if (typeof m === 'string' && m && !/^\s*</.test(m)) { return m; }
        return dflt || '';
    }
}

/* ═════════════ McPay — opens the dialog over the page ═════════════ */
app.factory('McPay', McPay);
McPay.$inject = ['$rootScope', '$compile', '$q', '$timeout', 'McClub'];
function McPay($rootScope, $compile, $q, $timeout, McClub) {
    var current = null;
    /* one word per invoice state (the mockup's INV_ST + invoices-payments.html's additions; money-be.md §1) */
    var WORDS = {
        issued: ['warn', 'To pay', 'fa-exclamation-circle'], dd: ['info', 'In next direct debit', 'fa-university'],
        requesting: ['pend', 'Requesting', 'fa-university'], requested: ['info', 'Requested', 'fa-university'],
        confirming: ['info', 'Being confirmed', 'fa-hourglass-half'], paid: ['good', 'Paid', 'fa-check'],
        failed: ['bad', 'Failed', 'fa-times-circle'], held: ['warn', 'On hold', 'fa-pause-circle'],
        small: ['pend', 'Under £1.00, waiting', 'fa-hourglass-half'], cancelled: ['bad', 'Cancelled at the bank', 'fa-times-circle'],
        charged_back: ['bad', 'Charged back', 'fa-undo'], voided: ['muted', 'Voided', 'fa-ban'], refunded: ['muted', 'Refunded', 'fa-undo'],
        reversal: ['muted', 'Credit for a void', 'fa-undo']     // Q27: the credit invoice of a void in a closed month (not counted)
    };
    var service = { take: take, record: record, close: close, isOpen: function () { return !!current; }, WORDS: WORDS };
    return service;

    function take(opts) { return openWith(angular.extend({}, opts || {}, { start: 'choose' })); }
    function record(opts) { return openWith(angular.extend({}, opts || {}, { start: 'record' })); }
    function close() { if (current) { current.scope.$broadcast('mcPay:close'); } }
    function openWith(o) {
        if (current) { current.scope.$broadcast('mcPay:close', true); }
        var d = $q.defer(), scope = $rootScope.$new(true), me = { scope: scope }, host;
        o.club_id = +o.club_id || McClub.id('ops');
        scope.o = o;
        scope.closed = function (r) {
            r = r || { done: false };
            if (current === me) { current = null; }
            $timeout(function () { scope.$destroy(); if (host) { host.remove(); } });
            if (angular.isFunction(o.onClose)) { o.onClose(r); }
            d.resolve(r);
        };
        current = me;
        host = $compile('<mc-take-payment opts="o" on-close="closed(result)"></mc-take-payment>')(scope);
        document.body.appendChild(host[0]);
        return d.promise;
    }
}

/* ═════════════ <mc-take-payment opts on-close> — what for, then how ═════════════ */
app.directive('mcTakePayment', mcTakePaymentDirective);
mcTakePaymentDirective.$inject = ['$animate'];
function mcTakePaymentDirective($animate) {
    return {
        restrict: 'E',
        scope: { opts: '=', onClose: '&?' },
        templateUrl: 'views/v2/mc_core/take_payment.html',
        controller: 'McTakePaymentController',
        controllerAs: 'tp',
        bindToController: true,
        link: function (scope, el) {
            // mounted by a page: the dialog lives on <body> (the fixed header and the page's stacking can't trap it)
            if (el[0].parentNode !== document.body) { document.body.appendChild(el[0]); }
            // one dialog replaces the other at once (ngAnimate would keep the leaving one on screen through its CSS animation)
            $animate.enabled(el, false);
            scope.$on('$destroy', function () { el.remove(); });
        }
    };
}

app.controller('McTakePaymentController', McTakePaymentController);
McTakePaymentController.$inject = ['$scope', '$rootScope', '$timeout', '$q', 'McPayData', 'McPay', 'McFmt', 'McClub', 'McRoles', 'PaymentService', 'ToastService'];
function McTakePaymentController($scope, $rootScope, $timeout, $q, McPayData, McPay, McFmt, McClub, McRoles, PaymentService, ToastService) {
    var tp = this, o = tp.opts || {};
    var club = +o.club_id || McClub.id('ops'), user = +o.user_id || 0;
    /* Q45 (owner, 21 Nov 2026): a buyer who is not a member — read by the invoices (GET …/buyer), nothing a member has */
    var guest = !!o.guest;
    tp.guest = guest;
    var card = null;              // Stripe's Payment Element while "Another card" is chosen: { ids, ready, loading, dirty, … }
    var cardTimer = null, resultOut = null, doneFired = false, before = document.activeElement, finished = false;
    McTakePaymentController.seq = (McTakePaymentController.seq || 0) + 1;
    tp.uid = 'mcpay-' + McTakePaymentController.seq;
    tp.stage = 'loading';          // loading | error | choose | busy | machine | done | unrecorded | record | recBusy
    tp.cur = McClub.currency(club);
    tp.m = null; tp.all = []; tp.ids = {}; tp.methods = []; tp.method = null; tp.err = ''; tp.cardMsg = '';
    tp.mach = 'none';              // none | checking | online | offline
    tp.gone = 0;                   // invoices asked for that are no longer waiting for payment
    tp.saveCard = false;

    /* ── account credit first (owner, 21 Nov 2026: Q26): what the member's credit pays of the ticked invoices is the
          SERVER's answer (GET take/plan → Models\AccountCredit), asked again when the ticks change, never worked out here ── */
    tp.plan = null; tp.planBusy = false;
    var planTimer = null, planSeq = 0, planKey = '';
    function idsKey(list) { return idsOf(list).sort(function (a, b) { return a - b; }).join(','); }
    function askPlan(now) {
        if (planTimer) { $timeout.cancel(planTimer); planTimer = null; }
        var key = idsKey(picked());
        if (!key || !tp.m || tp.guest) { tp.plan = null; planKey = ''; tp.planBusy = false; return; }   // a guest has no account credit (Q45)
        var seq = ++planSeq;
        tp.planBusy = true;
        planTimer = $timeout(function () {
            planTimer = null;
            McPayData.plan(club, { user_id: user, invoice_ids: key }).then(function (d) {
                if (finished || seq !== planSeq) { return; }
                tp.planBusy = false;
                tp.plan = d && d.success !== false && d.card ? d : null;
                planKey = tp.plan ? key : '';
                refresh();
            });
        }, now ? 0 : 250);
    }
    function planFresh() { return !!(tp.plan && planKey && planKey === idsKey(picked())); }
    /* what a card / the reader is asked for: the invoices less the credit the server says pays first */
    tp.payAmt = function () { return planFresh() ? +tp.plan.card.to_pay : sum(picked()); };
    tp.creditLine = function () { return planFresh() ? (tp.plan.card.words || '') : ''; };
    tp.creditCovers = function () { return planFresh() && !!tp.plan.can_pay_from_credit; };
    function creditBit(d) { return d && d.credit_used && +d.credit_used.amount > 0 ? ' and ' + tp.money(d.credit_used.amount) + ' from ' + tp.first() + '’s credit' : ''; }

    /* ── words ── */
    tp.money = function (n) { return McFmt.money(n, tp.cur); };
    tp.sym = function () { return McFmt.money(0, tp.cur).replace(/[0-9.,\s−-]/g, '') || '£'; };
    tp.name = function () { return (tp.m && tp.m.member && tp.m.member.name) || o.name || (tp.guest ? 'Not a member' : 'the member'); };
    tp.first = function () {
        if (tp.m && tp.m.member && tp.m.member.walkin) { return 'the customer'; }
        return (tp.m && tp.m.member && (tp.m.member.first_name || tp.m.member.name)) || (o.name ? String(o.name).split(' ')[0] : (tp.guest ? 'the customer' : 'the member'));
    };
    /* who gets a receipt from Stripe: a member always (their e-mail); a buyer who is not a member only when they gave one */
    function receiptLine() {
        if (!tp.guest) { return ' ' + tp.first() + ' gets the receipt by email.'; }
        var em = tp.m && tp.m.member && tp.m.member.email;
        return em ? ' The card receipt goes to ' + em + '.' : '';
    }
    tp.word = function (i) { var w = McPay.WORDS[i && i.st] || McPay.WORDS.issued; return { tone: w[0], t: w[1], ic: w[2] }; };
    tp.collectDay = function () { var n = tp.m && tp.m.dd && tp.m.dd.next; return n && n.date ? McFmt.day(n.date) : 'the next collection'; };

    function picked() { return tp.all.filter(function (i) { return !!tp.ids[i.id]; }); }
    function sum(list) { return Math.round(list.reduce(function (n, i) { return n + (+i.amount || 0); }, 0) * 100) / 100; }
    function idsOf(list) { return list.map(function (i) { return +i.id; }); }
    function whatOf(list) { return list.length === 1 ? (list[0].what + ' · ' + list[0].number) : McFmt.plural(list.length, 'invoice'); }
    function failedSt(i) { return i.st === 'failed' || i.st === 'cancelled' || i.st === 'charged_back'; }
    tp.amount = function () { return sum(picked()); };
    tp.count = function () { return picked().length; };
    tp.anyFailed = function () { return picked().some(failedSt); };

    tp.headAmount = function () {
        if (tp.stage === 'done' || tp.stage === 'unrecorded') { return tp.money(tp.paidAmt); }
        if (tp.stage === 'record' || tp.stage === 'recBusy') { var a = parseFloat(tp.rec && tp.rec.amount); return a > 0 ? tp.money(a) : tp.money(0); }
        if (tp.stage === 'loading' || tp.stage === 'error') { return ''; }
        return tp.money(tp.amount());
    };
    tp.headSub = function () {
        if (tp.stage === 'done' || tp.stage === 'unrecorded') { return tp.paidWhat; }
        if (tp.stage === 'record' || tp.stage === 'recBusy') { return 'Cash or a bank transfer the club has already received'; }
        if (tp.stage === 'loading') { return 'Getting ' + (o.name ? o.name + '’s' : 'the member’s') + ' invoices…'; }
        if (tp.stage === 'error') { return ''; }
        var list = picked();
        return list.length === 1 ? whatOf(list) : list.length ? McFmt.plural(list.length, 'invoice') : 'Choose what to take';
    };
    /* the header's edge: green once done, red while a refused direct debit is in the list, amber otherwise */
    tp.edge = function () {
        if (tp.stage === 'done' || tp.stage === 'record' || tp.stage === 'recBusy') { return 'good'; }
        if (tp.stage === 'unrecorded' || tp.stage === 'error') { return 'bad'; }
        return tp.anyFailed() ? 'bad' : 'warn';
    };
    tp.busy = function () { return tp.stage === 'busy' || tp.stage === 'recBusy'; };

    /* ── load the member's money ── */
    function load() {
        tp.stage = 'loading'; tp.err = '';
        var asked = angular.isArray(o.invoices) ? o.invoices.map(Number).filter(Boolean) : [];
        if (!+club || (!guest && !user) || (guest && !asked.length)) { tp.stage = 'error'; tp.err = 'There is no member to take a payment from.'; return; }
        McRoles.load(club);
        if (!McClub.title(club)) { McClub.load(); }        // the card machine's eyebrow names the club
        (guest ? McPayData.buyer(club, asked) : McPayData.member(club, user)).then(function (d) {
            if (finished) { return; }
            // the buyer is one of the club's members after all: their own ways to pay (credit, saved cards, direct debit)
            if (guest && d && d.error === 'IS_MEMBER' && +d.user_id) { guest = false; tp.guest = false; user = +d.user_id; load(); return; }
            if (!d || d.success === false || !d.member) {
                tp.stage = 'error'; tp.errCode = d && d.error;
                tp.err = McPayData.why(d, d && d.error === 'FORBIDDEN' ? 'Taking a payment is for Ops staff, Accounting staff, admins and super admins.'
                    : d && d.error === 'NOT_FOUND' ? 'This person is not one of this club’s members.' : 'The member’s invoices could not be read. Close this and try again.');
                ToastService.handledInline();
                return;
            }
            tp.m = d;
            tp.cur = d.currency || tp.cur;
            // someone with an account but no membership here reads as a guest too (the server drew nothing a member has)
            if (d.guest || (d.member && d.member.guest)) { tp.guest = true; }
            if (!d.can || d.can.take === false) {
                tp.stage = 'error'; tp.err = 'Taking a payment is for Ops staff, Accounting staff, admins and super admins.'; return;
            }
            var pay = (d.invoices || []).filter(function (i) { return i.can_take; });
            tp.all = pay.slice().reverse();                 // newest first, as the member page lists them
            var want = angular.isArray(o.invoices) ? o.invoices.map(Number).filter(Boolean) : [];
            tp.ids = {};
            if (want.length) {
                want.forEach(function (id) { if (pay.some(function (i) { return +i.id === id; })) { tp.ids[id] = true; } else { tp.gone++; } });
            } else {
                pay.forEach(function (i) { if (i.st !== 'dd' && i.st !== 'requesting') { tp.ids[i.id] = true; } });
            }
            tp.mach = d.machine && d.machine.has ? 'checking' : 'none';
            if (tp.mach === 'checking') {
                McPayData.machine(club).then(function (r) {
                    if (finished) { return; }
                    tp.mach = r && r.success !== false && r.has !== false ? (r.online ? 'online' : 'offline') : 'none';
                    refresh();
                });
            }
            if (o.start === 'record' && d.can.record) { tp.openRecord(o.amount); }
            else {
                tp.stage = 'choose';
                if (o.start === 'record') { tp.err = 'Recording cash or a transfer is not set up yet.'; }
            }
            refresh();
            if (!tp.guest) { askPlan(true); }               // no account credit for a buyer who is not a member
            focusSoon(tp.stage === 'record' ? '#' + tp.uid + '-amt' : '.ta-dlg__x');
        });
    }

    /* ── how: rebuilt whenever the ticks or the reader change (never a function in an ng-repeat) ── */
    function brandIc(b) { b = String(b || '').toLowerCase(); return b === 'visa' ? 'fab fa-cc-visa' : b === 'mastercard' ? 'fab fa-cc-mastercard' : b === 'amex' || b === 'american express' ? 'fab fa-cc-amex' : 'fas fa-credit-card'; }
    function refresh() {
        var d = tp.m;
        if (!d) { return; }
        var list = picked(), amt = tp.payAmt(), first = tp.first(), out = [];
        var allDD = list.length && list.every(function (i) { return i.st === 'dd' || i.st === 'requesting'; });
        if (tp.mach === 'online') { out.push({ id: 'machine', ic: 'fas fa-cash-register', t: 'Card machine', s: 'In person: the reader at the desk shows ' + tp.money(amt) + ' and ' + first + ' taps, inserts or swipes', tag: { tone: 'good', t: 'Online', ic: 'fa-check' } }); }
        if (tp.mach === 'offline') { out.push({ id: 'machine', ic: 'fas fa-cash-register', t: 'Card machine', s: 'It isn’t answering. Wake it up, then open this again.', tag: { tone: 'warn', t: 'Offline', ic: 'fa-power-off' }, off: true }); }
        if (tp.mach === 'checking') { out.push({ id: 'machine', ic: 'fas fa-cash-register', t: 'Card machine', s: 'Asking the reader at the desk whether it is on…', tag: { tone: 'muted', t: 'Checking', ic: 'fa-circle-notch' }, off: true }); }
        if (d.can && d.can.saved_card && d.cards) {
            (d.cards.list || []).forEach(function (c) {
                out.push({ id: 'saved:' + c.id, card: c, ic: brandIc(c.brand), t: (c.brand || 'Card') + ' •••• ' + c.last4,
                    s: first + '’s saved card' + (c.exp ? ', expires ' + c.exp : '') + '. Charged now; ' + first + ' doesn’t need to be here.' });
            });
        }
        if (d.mandate && d.mandate.works && d.dd && d.dd.connected && !allDD) {
            out.push(tp.anyFailed() ? { id: 'dd', ic: 'fas fa-redo', t: 'Ask the bank again', s: 'The direct debit is requested again on ' + tp.collectDay() + '. Check with ' + first + ' that the money is there first.' }
                : { id: 'dd', ic: 'fas fa-university', t: 'Direct debit', s: 'Added to the collection on ' + tp.collectDay() + (planFresh() && tp.plan.dd && tp.plan.dd.words ? '. ' + tp.plan.dd.words : '') });
        }
        out.push({ id: 'new', ic: 'fas fa-plus', t: 'Another card', s: 'Type in a debit or credit card' });
        // Q26: the account credit covers it all → it is paid from credit; no card is asked (the card routes refuse CREDIT_COVERS)
        if (tp.creditCovers()) { out = [{ id: 'credit', ic: 'fas fa-wallet', t: 'Account credit', s: tp.plan.card.words + '. Nothing is charged to a card.', tag: { tone: 'good', t: 'Covers it', ic: 'fa-check' } }]; }
        if (!tp.all.length) { out = []; }              // nothing to pay: no "How"
        tp.methods = out;
        tp.cardsUnread = !!(d.can && d.can.saved_card && d.cards && d.cards.loaded === false);
        var usable = out.filter(function (x) { return !x.off; });
        // e2e 22 Nov 2026 (SHARED.md: members, flights): "Another card" is never chosen by itself. Choosing it makes a PaymentIntent
        // at Stripe at once (and holds the account credit beside it), so merely opening Take payment did that. The person picks it,
        // or the page asked for it (`prefer`: the voucher desk's / the till's "Card, typed in")
        var auto = usable.filter(function (x) { return x.id !== 'new'; });
        if (!tp.userPicked || !usable.some(function (x) { return x.id === tp.method; })) {
            var want = tp.avoid ? auto.filter(function (x) { return x.id !== tp.avoid; })[0] : null;
            // the way the page asked for first (Q45: the voucher desk's "Card machine" / "Card, typed in"); while the reader is still
            // being asked, nothing is chosen (no card form is made for a sale that is going to the reader)
            var pref = !tp.avoid && o.prefer ? usable.filter(function (x) { return x.id === o.prefer; })[0] : null;
            if (!want && !pref && o.prefer === 'machine' && tp.mach === 'checking') { setMethod(null); }
            else { setMethod((want || pref || (tp.avoid ? null : auto[0]) || {}).id || null); }
        }
        if (tp.method === 'new') { cardFor(list); }
    }
    function setMethod(id) {
        tp.method = id;
        if (id !== 'new') { teardownCard(); }
    }
    tp.pick = function (x) {
        if (x.off || tp.busy()) { return; }
        tp.userPicked = true; tp.err = '';
        setMethod(x.id);
        if (x.id === 'new') { cardFor(picked()); }
    };
    tp.ticked = function () { tp.err = ''; tp.avoid = null; refresh(); askPlan(); };

    /* ── "Another card": a PaymentIntent for the ticked invoices + Stripe's Payment Element (the club's publishable key) ── */
    function teardownCard() {
        if (cardTimer) { $timeout.cancel(cardTimer); cardTimer = null; }
        if (card && card.element) { try { card.element.destroy(); } catch (e) {} }
        if (card) { letGo(card, card.intentId, card.credit); }
        card = null; tp.cardMsg = '';
    }
    /* e2e 22 Nov 2026: a card form dropped without being confirmed (another way chosen, other invoices ticked, the dialog closed)
       hands back the account credit held beside it at once (POST take/drop; the server cancels its PaymentIntent first). Never for
       a form being confirmed or already paid (C.confirming), never when no credit was held. */
    function letGo(C, pid, cr) {
        if (!C || C.confirming || C.letGo || !pid || !(cr && +cr.from_credit > 0)) { return; }
        C.letGo = true;
        McPayData.dropCard(club, { payment_intent_id: pid });
    }
    function sameIds(a, b) { return a.length === b.length && a.every(function (x, k) { return x === b[k]; }); }
    function cardFor(list) {
        var ids = idsOf(list);
        if (card && sameIds(card.ids, ids)) { return; }
        teardownCard();
        if (!ids.length) { return; }
        var C = card = { ids: ids, loading: true, ready: false, dirty: false };
        cardTimer = $timeout(function () {       // ticking several boxes in a row makes ONE PaymentIntent
            cardTimer = null;
            McPayData.newCard(club, { user_id: user, invoice_ids: ids }).then(function (d) {
                if (card !== C) { if (d && d.success !== false) { letGo(C, d.payment_intent_id, d.credit); } return; }   // dropped while it was being made
                if (!d || d.success === false || !d.client_secret) {
                    C.loading = false;
                    tp.cardMsg = McPayData.why(d, 'The card payment could not be started. Try again, or choose another way.');
                    ToastService.handledInline();
                    return;
                }
                C.intentId = d.payment_intent_id;
                C.credit = d.credit || null;      // what account credit made it smaller by: checked again right before confirming
                PaymentService.GetClubStripeKey(club).then(function (key) {
                    if (card !== C) { return; }
                    C.stripe = PaymentService.StripeFor(club, key);
                    C.elements = C.stripe.elements({ clientSecret: d.client_secret, appearance: { theme: document.body.classList.contains('night-mode') ? 'night' : 'stripe', variables: { colorPrimary: '#2d5a8e', borderRadius: '8px' } } });
                    C.element = C.elements.create('payment', { layout: 'tabs', wallets: { link: 'never', applePay: 'never', googlePay: 'never' } });
                    C.element.on('ready', function () { $scope.$applyAsync(function () { C.ready = true; C.loading = false; }); });
                    C.element.on('change', function (e) { C.dirty = !e.empty; });
                    C.element.on('loaderror', function () { $scope.$applyAsync(function () { C.loading = false; tp.cardMsg = 'The card form couldn’t be loaded. Close this and try again.'; }); });
                    $timeout(function () { var el = document.getElementById(tp.uid + '-card'); if (el && card === C) { C.element.mount(el); } });
                }).catch(function (err) {
                    $scope.$applyAsync(function () {
                        if (card !== C) { return; }
                        C.loading = false;
                        tp.cardMsg = err && err.code === 'stripe_js_unavailable'
                            ? 'The secure card form could not be loaded: the network or a browser extension may be blocking js.stripe.com.'
                            : 'Card payments aren’t set up for this club yet. Choose another way.';
                    });
                });
            });
        }, 450);
    }
    tp.cardLoading = function () { return !!(card && card.loading); };
    /* "Save this card" (owner, 21 Nov 2026: Q29): everyone who takes payments — Ops staff, Accounting staff, admins, super admins,
       ToAviate staff (manage_club/v2/members/{club}/save_card, gate ops | accounting) */
    tp.canSave = function () { return !tp.guest && (McRoles.can('ops', club) || McRoles.can('accounting', club)); };   // never for a guest (Q45)

    /* ── the main button ── */
    tp.primary = function () {
        if (tp.stage === 'busy') { return 'Processing…'; }
        var list = picked(), amt = tp.money(tp.payAmt()), x = currentMethod();
        if (!list.length) { return 'Choose an invoice'; }
        if (!x) { return 'Choose how'; }
        if (x.id === 'credit') { return 'Pay ' + tp.money(sum(list)) + ' from credit'; }
        if (x.id === 'machine') { return 'Send ' + amt + ' to the reader'; }
        if (x.card) { return 'Charge ' + amt + ' to ' + x.t; }
        if (x.id === 'dd') { return tp.anyFailed() ? 'Ask the bank again' : 'Add to direct debit'; }
        return 'Pay ' + amt;
    };
    tp.primaryIc = function () { var x = currentMethod(); return !x ? 'fas fa-lock' : x.id === 'credit' ? 'fas fa-wallet' : x.id === 'machine' ? 'fas fa-cash-register' : x.id === 'dd' ? (tp.anyFailed() ? 'fas fa-redo' : 'fas fa-university') : 'fas fa-lock'; };
    function currentMethod() { for (var i = 0; i < tp.methods.length; i++) { if (tp.methods[i].id === tp.method) { return tp.methods[i]; } } return null; }
    tp.blocked = function () {
        var x = currentMethod();
        return tp.stage !== 'choose' || !picked().length || !x || x.off || tp.planBusy || (x.id === 'new' && !(card && card.ready));
    };

    tp.go = function () {
        if (tp.blocked()) { return; }
        var list = picked(), x = currentMethod();
        tp.err = '';
        if (x.id === 'machine') {
            // the reader shows what is left after the account credit (the server holds the credit until the card is paid)
            tp.machRun = { club_id: club, user_id: user, invoice_ids: idsOf(list), amount: tp.payAmt(), what: whatOf(list), name: tp.name(), first: tp.first(),
                receipt: !tp.guest || !!(tp.m && tp.m.member && tp.m.member.email), receipt_line: receiptLine(),
                club_title: McClub.title(club), settled: (list.length === 1 ? list[0].number + ' is paid.' : 'All ' + list.length + ' invoices are paid.')
                    + (tp.creditLine() ? ' ' + tp.money(sum(list) - tp.payAmt()) + ' came from ' + tp.first() + '’s credit.' : '') };
            tp.stage = 'machine';
            return;
        }
        if (x.id === 'credit') { payCredit(list); return; }
        if (x.card) { paySaved(list, x); return; }
        if (x.id === 'dd') { payDD(list); return; }
        if (x.id === 'new') { payNew(list); }
    };

    function done(how, list, line, extra) {
        tp.paidAmt = sum(list); tp.paidWhat = whatOf(list);
        tp.doneTitle = how === 'dd' ? 'Requested' : 'Paid';
        tp.doneLine = line;
        tp.stage = 'done';
        resultOut = angular.extend({ done: true, how: how, invoice_ids: idsOf(list), amount: tp.paidAmt }, extra || {});
        fireDone();
        focusSoon('.ta-dlg__ft .ta-btn--primary');
    }
    function fireDone() {
        if (doneFired || !resultOut) { return; }
        doneFired = true;
        if (angular.isFunction(o.onDone)) { try { o.onDone(resultOut); } catch (e) { console.log('McPay onDone', e); } }
    }
    function refused(d, dflt) {
        tp.stage = 'choose';
        tp.err = McPayData.why(d, dflt);
        ToastService.handledInline();
    }

    /* Q26: the account credit covers the ticked invoices: paid from credit alone (POST take/credit), no card */
    function payCredit(list) {
        tp.stage = 'busy';
        McPayData.credit(club, { user_id: user, invoice_ids: idsOf(list) }).then(function (d) {
            if (finished) { return; }
            if (!d || d.success === false) { refused(d, 'The account credit could not pay this. Nothing was taken.'); askPlan(true); return; }
            done('credit', list, tp.money(d.amount) + ' paid from ' + tp.first() + '’s account credit. ' + tp.money(Math.max(0, +d.credit_after || 0)) + ' of credit is left.');
        });
    }

    function payDD(list) {
        tp.stage = 'busy';
        McPayData.dd(club, { user_id: user, invoice_ids: idsOf(list) }).then(function (d) {
            if (finished) { return; }
            if (!d || d.success === false) { refused(d, 'The direct debit could not be set up for these invoices. Take the payment another way.'); return; }
            var day = d.next && d.next.date ? McFmt.day(d.next.date) : tp.collectDay();
            done('dd', list, tp.money(sum(list)) + ' will be requested from ' + tp.first() + '’s bank on ' + day + '. If the bank refuses again, it comes back here.', { requested: true });
        });
    }
    function paySaved(list, x) {
        tp.stage = 'busy';
        McPayData.saved(club, { user_id: user, invoice_ids: idsOf(list), card_id: x.card.id }).then(function (d) {
            if (finished) { return; }
            // Q160: the card the payment kept (the answer's `card`), else the saved card chosen
            if (d && d.success) { done('saved', list, 'Paid with ' + (McFmt.card(d.card, true) || x.t) + creditBit(d) + '. ' + tp.first() + ' gets the receipt by email.', { card: d.card || null }); return; }
            if (d && d.error === 'CREDIT_COVERS') { refused(d, ''); askPlan(true); return; }
            if (d && (d.requires_action || d.error === 'requires_action' || d.client_secret)) {
                refused(null, tp.first() + '’s bank wants ' + tp.first() + ' to confirm this payment (3-D Secure), and the office can’t do that for them. Nothing was taken: ask ' + tp.first() + ' to pay from My Account, or take it another way.');
                return;
            }
            refused(d, 'The card was not charged. Try again, or take it another way.');
        });
    }
    function payNew(list) {
        var C = card;
        tp.stage = 'busy';
        var go = function () {
            C.confirming = true;      // from here the form is never dropped as unpaid (letGo), unless Stripe says it was not charged
            $q.when(C.stripe.confirmPayment({ elements: C.elements, confirmParams: { return_url: window.location.href }, redirect: 'if_required' })).then(function (res) {
                if (finished || card !== C) { return; }
                if (res.error) {
                    C.confirming = false;
                    tp.stage = 'choose';
                    tp.err = res.error.code === 'payment_intent_authentication_failure' ? 'The card issuer’s check wasn’t passed. Try again, or take it another way.' : (res.error.message || 'The card was not charged. Try again.');
                    return;
                }
                var pi = res.paymentIntent;
                if (!pi || pi.status !== 'succeeded') { tp.stage = 'choose'; tp.err = 'The payment didn’t complete. Nothing was recorded: try again.'; return; }
                McPayData.newCardDone(club, { user_id: user, invoice_ids: C.ids, payment_intent_id: pi.id }).then(function (d) {
                    if (finished) { return; }
                    if (d && d.success) {
                        teardownCard();
                        // Q160: "Paid with Visa •••• 1881" — the card typed in, as the payment kept it (else the old words)
                        done('new', list, 'Paid with ' + (McFmt.card(d.card, true) || 'the card typed in') + creditBit(d) + (tp.saveCard && tp.canSave() ? ', now saved for next time' : '') + '.' + receiptLine(), { card: d.card || null });
                        return;
                    }
                    // the money is at Stripe but not on the invoices: never ask for it again
                    teardownCard();
                    tp.paidAmt = sum(list); tp.paidWhat = whatOf(list);
                    tp.ref = pi.id;
                    tp.err = McPayData.why(d, '');
                    tp.stage = 'unrecorded';
                    ToastService.handledInline();
                    resultOut = { done: true, how: 'new', invoice_ids: idsOf(list), amount: tp.paidAmt, unrecorded: true, payment_intent_id: pi.id };
                    fireDone();
                });
            });
        };
        var save = function () {
            if (tp.saveCard && tp.canSave() && C.intentId) {
                McPayData.saveCard(club, { payment_intent_id: C.intentId, user_id: user }).then(function (d) {
                    if (!d || d.success === false) { tp.saveCard = false; ToastService.handledInline(); }   // the card isn't kept; the payment still goes
                    go();
                });
            } else { go(); }
        };
        /* round 2: the account credit this card form was made smaller by must still be there — the server is asked first.
           Not there: that form is cancelled (it can never be charged now), the new amount is shown and the office presses
           Pay again, which makes a fresh card form for it (askPlan → refresh → cardFor) */
        if (!(C.credit && +C.credit.from_credit > 0) || !C.intentId) { save(); return; }
        McPayData.checkCard(club, { payment_intent_id: C.intentId }).then(function (d) {
            if (finished || card !== C) { return; }
            if (d && d.success !== false && d.go !== false) { save(); return; }
            if (d && d.error === 'CREDIT_CHANGED') { C.letGo = true; }   // the server has already cancelled it and let the credit go
            teardownCard();
            tp.stage = 'choose';
            tp.err = McPayData.why(d, 'The account credit changed. Nothing was charged: check the amount and press Pay again.');
            ToastService.handledInline();
            askPlan(true);
        });
    }

    /* ── the card machine (its own dialog, <mc-card-machine>) ── */
    tp.machPaid = function (paidCard) {
        var r = tp.machRun;
        resultOut = { done: true, how: 'machine', invoice_ids: r.invoice_ids, amount: r.amount, card: paidCard || null };   // card: Q160
        fireDone();
    };
    tp.machClosed = function (how, err) {
        if (how === 'done') {
            var cw = McFmt.card(resultOut && resultOut.card, true);   // Q160: "Visa •••• 4242" when the payment kept it
            if (cw) { ToastService.success('Paid at the card machine', cw); } else { ToastService.success('Paid at the card machine'); }
            finish(resultOut); return;
        }
        if (how === 'cancelled') { ToastService.warning('Card machine payment cancelled', 'Nothing was taken.'); finish({ done: false, cancelled: true }); return; }
        // "Pay another way" (or the reader could not be reached): back to the choice, the reader not chosen for them
        tp.machRun = null;
        tp.stage = 'choose';
        tp.avoid = 'machine'; tp.userPicked = false;
        refresh();
        if (err) { tp.err = err; ToastService.handledInline(); askPlan(true); }    // (the credit may have changed: the amounts read again)
        focusSoon('.ta-opt--on');
    };

    /* ── cash or a bank transfer (owner, 21 Nov 2026: Q25). Two flows, said in one plain line by the server:
          · for the invoice(s) ticked (opened on an invoice / a sale being rung up): the money pays EXACTLY those, the member's
            credit first; more than they cost → kept as credit; less → kept as credit and they stay to pay;
          · "Add credit to the account": account credit that pays the oldest unpaid invoices first (as built).
          What it does is the SERVER's answer (GET take/plan with amount + for), asked as the amount changes. ── */
    var recTimer = null, recSeq = 0;
    tp.recOpts = { allowPast: true, min: McFmt.addDays(McFmt.today(), -365), max: McFmt.today(), shortcuts: false };
    tp.openRecord = function (amount) {
        teardownCard();
        // McPay.record() with no invoice named = "Add credit to the account"; from Take payment (ticks) = for those invoices
        var forWhat = (o.start === 'record' && !(angular.isArray(o.invoices) && o.invoices.length)) || !picked().length ? 'account' : 'invoices';
        if (tp.guest) { forWhat = 'invoices'; }        // Q45: a buyer who is not a member pays exactly the sale (no credit to keep change in)
        var a = amount != null && +amount > 0 ? (+amount).toFixed(2) : (forWhat === 'invoices' && tp.payAmt() ? tp.payAmt().toFixed(2) : '');
        tp.rec = { how: 'transfer', amount: a, on: McFmt.today(), ref: '', err: {}, note: '', for: forWhat, words: '', line: '' };
        tp.stage = 'record';
        tp.recChanged();
        focusSoon('#' + tp.uid + '-amt');
    };
    tp.recHow = function (h) { tp.rec.how = h; };
    tp.recCanFor = function () { return !tp.guest && picked().length > 0; };
    // "Pays invoice 19" when the club's numbers have no prefix (e2e 22 Nov 2026: "Pays 19" read like a count)
    tp.recForWhat = function () { var l = picked(); return l.length === 1 ? 'Pays ' + (/[A-Za-z]/.test(String(l[0].number)) ? '' : 'invoice ') + l[0].number : 'Pays the ' + l.length + ' ticked invoices'; };
    tp.recFor = function (f) { if (tp.busy() || (f === 'invoices' && !tp.recCanFor())) { return; } tp.rec.for = f; tp.recChanged(); };
    tp.recChanged = function () {
        var R = tp.rec, amt = parseFloat(String(R.amount || '').replace(/[£,\s]/g, ''));
        R.err.amount = '';
        R.ok = amt > 0;
        if (recTimer) { $timeout.cancel(recTimer); recTimer = null; }
        if (tp.guest) {
            // Q45: exactly the sale — said here, the server refuses any other amount (VALIDATION_ERROR + its total)
            var due = sum(picked()), l = picked();
            tp.recRows = null; R.asking = false;
            R.words = R.ok && Math.abs(amt - due) >= 0.005 ? 'Type exactly ' + tp.money(due) + '.' : '';
            R.line = 'This pays ' + (l.length === 1 ? l[0].number : l.length + ' invoices') + ' exactly (' + tp.money(due) + '). ' + (tp.m.member.walkin ? 'A walk-in' : 'Someone who is not a member') + ' keeps no account credit, so give any change.';
            return;
        }
        if (!R.ok) { tp.recRows = null; R.words = ''; return; }
        var seq = ++recSeq, ids = R.for === 'invoices' ? idsKey(picked()) : '';
        R.asking = true;
        recTimer = $timeout(function () {
            recTimer = null;
            McPayData.plan(club, { user_id: user, invoice_ids: ids, amount: Math.round(amt * 100) / 100, for: R.for }).then(function (d) {
                if (finished || seq !== recSeq) { return; }
                R.asking = false;
                var c = d && d.success !== false ? d.cash : null;
                tp.recRows = c ? c.rows : null;
                R.words = c ? c.words : '';
                R.line = c ? c.line : '';
            });
        }, 300);
    };
    tp.recSave = function () {
        var R = tp.rec, amt = parseFloat(String(R.amount || '').replace(/[£,\s]/g, ''));
        R.err = {}; R.note = '';
        if (!(amt > 0)) { R.err.amount = 'Type the amount the club received'; focusSoon('#' + tp.uid + '-amt'); return; }
        tp.stage = 'recBusy';
        McPayData.record(club, { user_id: user, how: R.how, amount: Math.round(amt * 100) / 100, received_on: R.on || McFmt.today(), reference: (R.ref || '').trim(),
            invoice_ids: R.for === 'invoices' ? idsOf(picked()) : undefined }).then(function (d) {
            if (finished) { return; }
            if (!d || d.success === false) {
                tp.stage = 'record';
                var f = d && d.field;
                if (d && d.error === 'VALIDATION_ERROR' && f) { R.err[f === 'received_on' ? 'on' : f === 'reference' ? 'ref' : f] = McPayData.why(d, 'Check this'); }
                else { R.note = McPayData.why(d, d && d.error === 'NOT_AVAILABLE' ? 'Recording cash or a transfer is not set up yet.' : 'Nothing was recorded. Try again.'); }
                ToastService.handledInline();
                return;
            }
            resultOut = { done: true, how: 'record', record_how: R.how, guest: !!d.guest, amount: d.amount, payment_id: d.payment_id, paid: d.paid || [], invoice_ids: (d.paid || []).map(function (p) { return +p.id; }), credit_after: d.credit_after };
            fireDone();
            ToastService.success(d.message || (tp.money(d.amount) + ' recorded'));
            finish(resultOut);
        });
    };

    /* ── closing ── */
    tp.close = function (force) {
        if (tp.busy() || tp.stage === 'machine') { return; }
        if (!force && tp.stage === 'choose' && card && card.dirty) { tp.confirmClose = true; return; }
        finish(resultOut || { done: false });
    };
    tp.keepCard = function () { tp.confirmClose = false; };
    function finish(r) {
        if (finished) { return; }
        finished = true;
        teardownCard();
        document.removeEventListener('keydown', onKey, true);
        if (before && before.focus && document.body.contains(before)) { try { before.focus(); } catch (e) {} }
        if (tp.onClose) { tp.onClose({ result: r || { done: false } }); }
    }
    function onKey(e) {
        if (e.key !== 'Escape' && e.keyCode !== 27) { return; }
        if (document.querySelector('.tadp-pop--open')) { return; }    // the date picker's own Esc first (an open one: a closed picker leaves its .tadp-pop in the page)
        $scope.$apply(function () { tp.close(); });
    }
    document.addEventListener('keydown', onKey, true);
    function focusSoon(sel) {
        $timeout(function () { var root = document.querySelector('[data-mcpay="' + tp.uid + '"]'), el = root && root.querySelector(sel); if (el && el.focus) { el.focus(); } }, 60);
    }
    /* leaving the page: never while money is moving (a payment in flight, the reader waiting); otherwise the dialog closes */
    var offStart = $rootScope.$on('$stateChangeStart', function (ev) {
        if (finished || ev.defaultPrevented) { return; }      // another guard already refused the move
        if (tp.busy() || tp.stage === 'machine') {
            ev.preventDefault();
            ToastService.warning('Finish the payment first', tp.stage === 'machine' ? 'The card machine is waiting: cancel the payment, or wait for it.' : 'The payment is being taken. This takes a few seconds.');
            return;
        }
        finish(resultOut || { done: false });
    });
    $scope.$on('mcPay:close', function () { if (!tp.busy() && tp.stage !== 'machine') { finish(resultOut || { done: false }); } });
    $scope.$on('$destroy', function () { offStart(); if (!finished) { finished = true; teardownCard(); document.removeEventListener('keydown', onKey, true); } });

    load();
}

/* ═════════════ <mc-card-machine run on-paid on-close> — the reader, drawn, saying what its own screen says ═════════════
   step: 0 sent to the reader · 1 waiting for the card · 2 paid · −1 refused · −2 nobody presented a card (our 2-minute wait; the
   payment is cancelled so nothing can be taken afterwards). Cancel payment = cancel at the reader AND cancel the PaymentIntent. */
app.directive('mcCardMachine', mcCardMachineDirective);
mcCardMachineDirective.$inject = ['$animate'];
function mcCardMachineDirective($animate) {
    return {
        restrict: 'E',
        scope: { run: '=', onPaid: '&?', onClose: '&?' },
        templateUrl: 'views/v2/mc_core/card_machine.html',
        controller: 'McCardMachineController',
        controllerAs: 'cm',
        bindToController: true,
        link: function (scope, el) {
            if (el[0].parentNode !== document.body && !el[0].closest('mc-take-payment')) { document.body.appendChild(el[0]); }
            $animate.enabled(el, false);     // the steps and the reader's screen change at once, never two at a time
            scope.$on('$destroy', function () { el.remove(); });
        }
    };
}

app.controller('McCardMachineController', McCardMachineController);
McCardMachineController.$inject = ['$scope', '$timeout', 'McPayData', 'McFmt', 'McClub', 'ToastService'];
function McCardMachineController($scope, $timeout, McPayData, McFmt, McClub, ToastService) {
    var cm = this, R = cm.run || {}, club = +R.club_id || McClub.id('ops');
    // how long the reader may wait for a card (Stripe has no "nobody presented one"); McCardMachineController.NO_CARD_MS shortens it in a test
    var POLL_MS = 2000, NO_CARD_MS = +McCardMachineController.NO_CARD_MS || 120000;
    var pi = null, sentAt = 0, timer = null, alive = true, cancelAsked = false, misses = 0, paidSaid = false;
    McCardMachineController.seq = (McCardMachineController.seq || 0) + 1;
    cm.uid = 'mccm-' + McCardMachineController.seq;
    cm.step = 0; cm.note = ''; cm.why = ''; cm.acting = false; cm.lost = false; cm.settling = false;
    cm.card = '';   // Q160: "Visa •••• 4242" once paid, when the payment kept the card presented
    cm.money = function (n) { return McFmt.money(n, McClub.currency(club)); };
    cm.clubTitle = function () { return R.club_title || McClub.title(club) || 'the club'; };
    cm.first = R.first || 'the member';
    cm.edge = function () { return cm.step === 2 ? 'good' : cm.step < 0 ? 'bad' : 'brand'; };
    cm.pos = function () { return cm.step === 2 ? 'ok' : cm.step < 0 ? 'bad' : cm.step === 1 ? 'wait' : 'sent'; };
    cm.screenLabel = function () {
        return 'The card machine’s screen: ' + (cm.step === 0 ? 'connecting' : cm.step === 1 ? cm.money(R.amount) + ', tap, insert or swipe' : cm.step === 2 ? 'approved' : cm.step === -1 ? 'declined' : 'timed out');
    };
    /* the three moments (the loader's own step list, without its runway: the reader is the picture here) */
    cm.stepCls = function (i) { var st = cm.step; return st > i || st === 2 || (i === 0 && st < 0) ? 'ta-runway__step--done' : st === i ? 'ta-runway__step--on' : ''; };

    function stop() { if (timer) { $timeout.cancel(timer); timer = null; } }
    /* d = the answer that said paid (the poll, or a cancel that found it paid): its `card` is the card presented (Q160) */
    function paid(d) {
        /* e2e 22 Nov 2026: the card got through as the payment was being cancelled, but Stripe has not settled its fee yet, so
           nothing is recorded (`settling`): keep asking POST …/check, which records it (with its fee) and then answers paid */
        if (d && d.settling && pi) {
            stop(); cm.step = 1; cm.acting = cm.cancelling = false; cm.note = ''; cm.why = ''; cm.settling = true;
            sentAt = Date.now(); misses = 0; poll();
            return;
        }
        cm.settling = false;
        stop(); cm.step = 2; cm.acting = false; cm.note = '';
        var c = (d && d.card) || null;
        if (c && !cm.card) { cm.card = McFmt.card(c, true); }
        if (!paidSaid) { paidSaid = true; if (cm.onPaid) { cm.onPaid({ card: c }); } }
        focusSoon('.ta-dlg__ft .ta-btn--primary');
    }
    function start() {
        stop();
        pi = null; cm.step = 0; cm.note = ''; cm.why = ''; cm.lost = false; misses = 0;
        McPayData.startMachine(club, { user_id: R.user_id, invoice_ids: R.invoice_ids }).then(function (d) {
            if (!alive) { return; }
            if (!d || d.success === false || !d.paymentID) {
                ToastService.handledInline();
                if (cancelAsked) { leave('cancelled'); return; }     // nothing reached the reader
                alive = false;
                if (cm.onClose) { cm.onClose({ how: 'other', err: McPayData.why(d, 'The card machine could not be reached. Take the payment another way, or try again.') }); }
                return;
            }
            pi = d.paymentID;
            sentAt = Date.now();
            cm.step = 1;
            if (cancelAsked) { cm.cancelPay(); return; }
            poll();
        });
    }
    function poll() {
        stop();
        timer = $timeout(function () {
            timer = null;
            if (!alive || !pi || cm.step !== 1) { return; }
            McPayData.check(club, pi).then(function (d) {
                if (!alive || cm.step !== 1) { return; }
                var st = d && d.status;
                if (d && d.success !== false && st === 'paid') { paid(d); return; }
                if (d && d.success !== false && st === 'refused') {
                    stop(); cm.step = -1;
                    var m = d.message ? String(d.message).replace(/\.$/, '') : '';
                    cm.why = m ? m.charAt(0).toLowerCase() + m.slice(1) : 'the bank declined it';
                    return;
                }
                if (d && d.success !== false && st === 'cancelled') {
                    stop(); alive = false;
                    if (cm.onClose) { cm.onClose({ how: 'cancelled' }); }
                    return;
                }
                if (!d || d.success === false || !st) { misses++; cm.lost = misses >= 4; } else { misses = 0; cm.lost = false; }
                if (Date.now() - sentAt > NO_CARD_MS) { noCard(); return; }
                poll();
            });
        }, POLL_MS);
    }
    /* nobody presented a card within two minutes: clear the reader and cancel the payment, so a card tapped later is refused */
    function noCard() {
        stop();
        cm.acting = true;
        McPayData.cancel(club, pi).then(function (d) {
            if (!alive) { return; }
            cm.acting = false;
            if (d && d.error === 'ALREADY_PAID') { paid(d); return; }
            cm.step = -2; pi = d && d.success ? null : pi;
            if (!(d && d.success)) { cm.note = McPayData.why(d, 'The reader could not be cleared. Press the red key on the reader.'); ToastService.handledInline(); }
        });
    }

    /* "Send it again" (waiting) / "Send it to the reader again" (refused / no card) */
    cm.again = function () {
        if (cm.acting) { return; }
        cm.note = '';
        if (cm.step === -2 || !pi) { start(); return; }
        cm.acting = true;
        McPayData.retry(club, pi).then(function (d) {
            if (!alive) { return; }
            cm.acting = false;
            if (d && d.success !== false) { cm.step = 1; cm.why = ''; sentAt = Date.now(); misses = 0; poll(); return; }
            if (d && d.error === 'CANCELLED') { start(); return; }
            /* round 2: the account credit it was made smaller by is no longer there — the server cancelled it before the reader
               saw it again; back to the choice with the new amount, nothing charged */
            if (d && d.error === 'CREDIT_CHANGED') {
                ToastService.handledInline();
                stop(); alive = false;
                if (cm.onClose) { cm.onClose({ how: 'other', err: McPayData.why(d, 'The account credit changed. Nothing was charged: check the amount and send it again.') }); }
                return;
            }
            cm.note = McPayData.why(d, 'The reader did not answer. Wake it up (press a key on the reader), then try again.');
            ToastService.handledInline();
        });
    };
    /* "Pay another way": a refused card's payment is cancelled first, then back to the choice */
    cm.other = function () {
        if (cm.acting) { return; }
        if (cm.step === -1 && pi) {
            cm.acting = true;
            McPayData.cancel(club, pi).then(function (d) {
                if (!alive) { return; }
                cm.acting = false;
                if (d && d.error === 'ALREADY_PAID') { paid(d); return; }
                if (!(d && d.success)) { cm.note = McPayData.why(d, 'The payment could not be cancelled at the reader. Press the red key on the reader, then try again.'); ToastService.handledInline(); return; }
                leave('other');
            });
            return;
        }
        leave('other');
    };
    /* "Cancel payment": the reader cleared AND the PaymentIntent cancelled */
    cm.cancelPay = function () {
        if (cm.acting && !cancelAsked) { return; }
        if (!pi) { cancelAsked = true; cm.acting = cm.cancelling = true; cm.note = ''; return; }    // still being sent: cancelled the moment it is there
        stop();
        cm.acting = cm.cancelling = true;
        McPayData.cancel(club, pi).then(function (d) {
            if (!alive) { return; }
            cm.acting = cm.cancelling = false; cancelAsked = false;
            if (d && d.error === 'ALREADY_PAID') { paid(d); return; }
            if (!(d && d.success)) {
                cm.note = McPayData.why(d, 'The payment could not be cancelled at the reader. Press the red key on the reader, then try again.');
                ToastService.handledInline();
                if (cm.step === 1) { poll(); }
                return;
            }
            leave('cancelled');
        });
    };
    cm.done = function () { leave('done'); };
    function leave(how) { stop(); alive = false; if (cm.onClose) { cm.onClose({ how: how }); } }
    function focusSoon(sel) { $timeout(function () { var root = document.getElementById(cm.uid), el = root && root.querySelector(sel); if (el && el.focus) { el.focus(); } }, 60); }

    /* closed some other way while the reader waits (a forced page change): cancel it, so a card later is refused */
    $scope.$on('$destroy', function () {
        var wasAlive = alive;
        alive = false; stop();
        if (wasAlive && pi && (cm.step === 0 || cm.step === 1)) { McPayData.cancel(club, pi); }
    });
    start();
}
