/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Ops → Flights → Change a flight: A WRONG RENTAL CHARGE PUT RIGHT (the owner, 23 Nov 2026, R2:
   "add it"; before, only Accounting could, by voiding or crediting the invoice).
   Report: mockups/v2-build/manage-club/day23b-rental2.md. Server: Models\RentalCorrection through Models\McFlights
   (GET …/flights/{pls} `rental`, POST …/rental_preview, POST …/rental_apply).

   <mc-flight-rental club="vm.club" pls="vm.id" block="vm.r.rental" who="'Luca'" on-done="vm.rentalDone()">
     block   the flight read's `rental`: what was charged for rental items on this flight (as charged), what its booking
             holds, and why nothing is charged on a free / voucher / maintenance / split flight
     who     the first name of the member it is billed to (for the money sentence)
     on-done after a correction: the page reads its money and history again (the form on the page is left as it is)

   A card of its own on the page, with its own Save, because it changes the rental lines only: the flight's times, crew
   and price are the form's. The person chooses HOW MANY of each thing to charge for (0 … what the booking holds); the
   server works out before and after from the price kept on the booking (POST …/rental_preview on every change, latest
   wins), says what happens to the money (the unpaid invoice is changed · a new invoice · a credit note and the money on
   their account) and asks for a reason. Nothing a page sends decides a price. Who: whoever may change the flight here
   (the Ops area); the server gates every call. Styles: css/v2/mc-flights.css (fl-rn…). No native select, alert,
   confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.directive('mcFlightRental', McFlightRentalDirective);
McFlightRentalDirective.$inject = ['$timeout', 'McFlightsV2Data', 'McFmt', 'ToastService'];
function McFlightRentalDirective($timeout, McFlightsV2Data, McFmt, ToastService) {
    var WHY = {
        free_flight: ['Rental items are not charged on a free flight.', 'fa-hand-holding-heart'],
        voucher: ['Rental items are not charged on a voucher flight.', 'fa-gift'],
        maintenance: ['Rental items are not charged on a maintenance flight.', 'fa-wrench'],
        split: ['Rental items are not charged on a split flight: the club charges for them by hand.', 'fa-cut'],
        not_booked_in: ['The flight is not booked in yet. Its rental items are charged when it is.', 'fa-clock']
    };
    var INV = { issued: 'to pay', created: 'to pay', paid: 'paid', confirmed: 'paid', paid_out: 'paid', direct_debit: 'by direct debit', pending_submission: 'with the bank',
        submitted: 'with the bank', failed: 'payment failed', free: 'nothing to pay' };
    return {
        restrict: 'E',
        scope: { club: '=', pls: '=', block: '=', who: '=', onDone: '&' },
        templateUrl: 'views/v2/mc_flights/_rental.html',
        link: function (scope) {
            var rn = scope.rn = { n: {}, plan: null, opts: [], invoice: null, closed: false, busy: false, saving: false, err: null, e: {}, why: '', done: null };
            var alive = true, timer = null, seq = 0;
            scope.fmt = McFmt;
            scope.$on('$destroy', function () { alive = false; if (timer) { $timeout.cancel(timer); } });

            rn.whyNot = function () { var b = scope.block; return b && b.why_not ? WHY[b.why_not] || null : null; };
            rn.invWords = function (l) { return 'Invoice ' + l.invoice_number + (INV[l.invoice_status] ? ', ' + INV[l.invoice_status] : ''); };
            /* "2 hours booked" beside an hourly or daily price (the booking's hours and days, never the times flown) */
            rn.unitWords = function (i) {
                if (i.schedule === 'hour') { return i.units + (i.units === 1 ? ' hour booked' : ' hours booked'); }
                if (i.schedule === 'day') { return i.units + (i.units === 1 ? ' day' : ' days'); }
                return '';
            };
            rn.amount = function (i) { return Math.round((rn.n[i.key] || 0) * i.each * 100) / 100; };
            /* what was asked that differs from what is charged now: only those are sent */
            function want() {
                var b = scope.block, w = {}, any = false;
                if (!b || !b.chargeable) { return null; }
                (b.items || []).forEach(function (i) { if ((rn.n[i.key] | 0) !== (i.charged | 0)) { w[i.key] = rn.n[i.key] | 0; any = true; } });
                return any ? w : null;
            }
            rn.touched = function () { return !!want(); };

            function start() {
                var b = scope.block;
                rn.n = {}; rn.plan = null; rn.opts = []; rn.err = null; rn.e = {};
                if (!b) { return; }
                (b.items || []).forEach(function (i) { rn.n[i.key] = b.chargeable ? (i.charged | 0) : 0; });
                preview();
            }
            scope.$watch('block', start);

            function preview() {
                var mine = ++seq;
                if (!scope.block) { return; }
                rn.busy = true;
                McFlightsV2Data.rentalPreview(scope.club, scope.pls, want()).then(function (r) {
                    if (!alive || mine !== seq) { return; }
                    rn.busy = false;
                    if (!r || !r.success) {
                        rn.plan = null; rn.opts = [];
                        rn.err = (r && r.message) || 'The figures could not be worked out. Try again.';
                        return;
                    }
                    rn.err = null;
                    rn.plan = r.plan; rn.opts = r.money_options || []; rn.invoice = r.invoice || null; rn.closed = !!r.closed_month;
                });
            }
            function later() { if (timer) { $timeout.cancel(timer); } rn.busy = true; timer = $timeout(function () { timer = null; preview(); }, 250); }

            rn.step = function (i, by) {
                if (rn.saving || !scope.block || !scope.block.chargeable) { return; }
                var v = Math.max(0, Math.min(i.max, (rn.n[i.key] | 0) + by));
                if (v === (rn.n[i.key] | 0)) { return; }
                rn.n[i.key] = v; rn.done = null; rn.e = {};
                later();
            };
            rn.putBack = function () { rn.done = null; start(); };
            rn.changes = function () { return !!(rn.plan && rn.plan.has_changes); };

            /* what happens to the money, in a sentence (the server chose the way: there is one) */
            rn.money = function () {
                var p = rn.plan, o = rn.opts[0], who = scope.who || 'The member', inv = rn.invoice, d = p ? Math.abs(p.difference) : 0, amt = McFmt.money(d);
                if (!p || !p.has_changes || !o) { return ''; }
                var no = inv ? 'Invoice ' + inv.number : 'The invoice';
                if (o === 'amend') {
                    return p.difference < 0 ? no + ' is not paid yet, so it is changed: it comes to ' + amt + ' less.'
                        : p.difference > 0 ? no + ' is not paid yet, so it is changed: it comes to ' + amt + ' more.'
                        : no + ' is not paid yet, so it is changed. It comes to the same.';
                }
                var why = rn.closed ? 'Its month is closed, so ' + no.charAt(0).toLowerCase() + no.slice(1) + ' is not edited. '
                    : inv && inv.paid ? no + ' is paid, so it is not edited. ' : '';
                if (o === 'credit') { return why + who + ' is owed ' + amt + ': a credit note dated today, and the money goes on their account.'; }
                return why + (p.difference > 0 ? who + ' owes ' + amt + ' more: a new invoice is sent for it.' : 'A new invoice dated today carries the correction. Nothing more is owed.');
            };
            rn.saveLabel = function () {
                var p = rn.plan;
                if (rn.saving) { return 'Correcting…'; }
                if (!p || !p.has_changes) { return 'Correct the rental charge'; }
                return p.difference < 0 ? 'Take ' + McFmt.money(-p.difference) + ' off the rental charge' : p.difference > 0 ? 'Charge ' + McFmt.money(p.difference) + ' more for rental items' : 'Correct the rental charge';
            };

            rn.save = function () {
                if (rn.saving || rn.busy || !rn.changes() || !rn.opts.length) { return; }
                var why = String(rn.why || '').replace(/\s+/g, ' ').trim();
                rn.e = {}; rn.err = null;
                if (why.length < 3) {
                    rn.e.why = 'Say why the rental charge is being corrected';
                    $timeout(function () { var el = document.getElementById('fl-rn-why'); if (el) { el.focus(); } }, 0, false);
                    return;
                }
                var body = { why: why, settle: rn.opts[0] }, w = want();
                if (w) { body.want = w; }
                var before = rn.plan;
                rn.saving = true;
                return McFlightsV2Data.rentalApply(scope.club, scope.pls, body).then(function (r) {
                    if (!alive) { return; }
                    rn.saving = false;
                    if (!r || !r.success) {
                        if (r && r.error === 'VALIDATION_ERROR' && r.field === 'why') { ToastService.handledInline(); rn.e.why = r.message || 'Say why the rental charge is being corrected'; return; }
                        if (r && (r.error === 'VALIDATION_ERROR' || r.error === 'NO_CHANGES' || r.error === 'IN_PROGRESS' || r.error === 'SAVE_FAILED' || r.error === 'FORBIDDEN' || r.error === 'NOT_FOUND')) {
                            ToastService.handledInline();
                            rn.err = r.error === 'VALIDATION_ERROR' && r.field === 'settle' ? 'The invoice changed while you were looking. Check the figures and press again.' : (r.message || 'Nothing was changed. Try again.');
                            preview();
                            return;
                        }
                        // the server failed, or no connection: the write guard says it, once; nothing here has changed
                        rn.err = 'The correction was not saved. Nothing has changed.';
                        return;
                    }
                    var d = Math.abs(r.difference || 0);
                    rn.done = {
                        t: 'The rental charge is corrected',
                        s: r.settle === 'amend' ? 'Invoice ' + r.invoice_number + ' now comes to ' + McFmt.money(d) + (r.difference < 0 ? ' less.' : r.difference > 0 ? ' more.' : ' the same.')
                            : r.settle === 'credit' ? 'Credit note ' + (r.credit_note ? r.credit_note.number : '') + ' for ' + McFmt.money(d) + (r.credit_note && r.credit_note.credited ? ': the money is on ' + (scope.who || 'their') + '’s account.' : ': it is waiting to be put on their account.')
                            : 'Invoice ' + r.invoice_number + ' for ' + McFmt.money(d) + ' was sent.',
                        from: before ? before.charged_now : null, to: r.charged_now
                    };
                    rn.why = ''; rn.plan = null; rn.opts = [];   // the figures just saved are gone at once (the page reads the flight again)
                    ToastService.success(rn.done.t, rn.done.s);
                    scope.onDone({});
                });
            };
        }
    };
}
