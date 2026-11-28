/* ═══════════════════════════════════════════════════════════════════════════
   RENTAL ITEMS COUNTED BACK, from the places an instructor meets a booking (owner, 23 Nov 2026: "add it"): the v2
   scheduler's booking card and the v2 book-in. The rule and the words are Manage Club v2 › Rental items › Who has what
   (js/v2/mc_rental, views/v2/mc_rental/_count.html + _dialogs.html): optional, never blocks anything.

   <ta-rental-count club-id="vm.b.club_id" booking-id="vm.b.id" look="sbk" [long="1"] [on-changed="vm.fn(kind, booking)"]>
     club-id     the BOOKING's club (never "the club Manage Club is set to")
     booking-id  the booking that holds the items
     look        the class prefix: "sbk" → .sbk-rc* (css/scheduler-v2.css) · "bki" → .bki-rc* (css/v2/bookin.css)
     long        "1" = the button names the thing when it is one ("Laura has returned the headset")
     on-changed  called after a count: kind 'returned' | 'taken' | 'undo', booking = the server's block as it now stands

   The server decides (GET manage_club/v2/rental/{club}/bookings/{booking}: the club's staff or an instructor of that club):
   the block says what may be pressed (can_return, ask_first, can_fewer, can_undo), the button's words and the quiet
   `lines` about what was counted. Anything else (a member, another club, a booking with no items, unmigrated) draws
   NOTHING. One press when the flight is out or the booking has ended; a small choice first when it is not booked out
   (Returned · Did not take it after all); "Took fewer?" is a stepper per item; Undo puts the last count back.
   A refusal is said in place (the write guard stays quiet); a server that fails gets the guard's one toast.
   ═══════════════════════════════════════════════════════════════════════════ */
app.factory('TaRentalCount', TaRentalCount);
TaRentalCount.$inject = ['$http', '$rootScope', 'McClub'];
function TaRentalCount($http, $rootScope, McClub) {
    function url(club, booking, more) { return '/api/v1/manage_club/v2/rental/' + (parseInt(club, 10) || 0) + '/bookings/' + (parseInt(booking, 10) || 0) + (more ? '/' + more : ''); }
    function ok(res) { return res.data; }
    function fail(res) { var d = res && res.data; return { success: false, error: (d && d.error) || null, message: (d && typeof d.message === 'string' && d.message) || '', status: res && res.status }; }
    /* who is worth asking for: the people the server lets in (R1, owner 23 Nov 2026: every Manage Club staff role of that
       club, i.e. the Ops area or the Accounting area, or an instructor of that club). Everyone else is never asked, so a
       member's booking card and book-in make no call that would only be refused. */
    function may(club) {
        var c = String(parseInt(club, 10) || 0);
        if (c === '0') { return false; }
        var a = ($rootScope.globals && $rootScope.globals.currentUser && $rootScope.globals.currentUser.access) || {};
        return McClub.staff() || McClub.holds(c, 'ops') || McClub.holds(c, 'accounting') || (a.instructor || []).map(String).indexOf(c) > -1;
    }
    return {
        may: may,
        get: function (club, booking) { return $http.get(url(club, booking)).then(ok, fail); },
        returned: function (club, booking) { return $http.post(url(club, booking, 'returned'), {}).then(ok, fail); },
        taken: function (club, booking, taken) { return $http.post(url(club, booking, 'taken'), { taken: taken }).then(ok, fail); },
        undo: function (club, booking) { return $http.post(url(club, booking, 'undo'), {}).then(ok, fail); }
    };
}

app.directive('taRentalCount', taRentalCountDirective);
taRentalCountDirective.$inject = ['TaRentalCount', 'ToastService'];
function taRentalCountDirective(TaRentalCount, ToastService) {
    /* the refusals the server words itself: said in place */
    var SAID = ['FORBIDDEN', 'NOT_A_MEMBER', 'NOT_FOUND', 'NOT_AVAILABLE', 'TOO_OLD', 'ALREADY_BOOKED_IN', 'NOT_STARTED', 'NOTHING_TAKEN', 'NOTHING_CHANGED', 'NOTHING_TO_UNDO', 'VALIDATION_ERROR'];
    return {
        restrict: 'E',
        scope: { clubId: '=', bookingId: '=', onChanged: '&' },
        template:
            '<div class="{{ p }}" ng-if="rc.b && rc.show()" data-e2e="rental-count" data-state="{{ rc.b.state }}">' +
                '<div class="{{ p }}__line" ng-repeat="l in rc.b.lines track by $index"><i class="fas fa-check-circle" aria-hidden="true"></i><span>{{ l }}</span></div>' +
                '<div class="{{ p }}__acts" ng-if="!rc.mode && (rc.b.can_return || rc.b.can_fewer || rc.b.can_undo)">' +
                    '<button type="button" class="{{ p }}__btn {{ p }}__btn--ret" ng-if="rc.b.can_return" ng-click="rc.ret()" ng-disabled="rc.busy" data-act="ret"><i class="fas fa-undo-alt" aria-hidden="true"></i>{{ rc.label() }}</button>' +
                    '<button type="button" class="{{ p }}__btn" ng-if="rc.b.can_fewer" ng-click="rc.fewer()" ng-disabled="rc.busy" data-act="fewer" no-busy-guard>{{ rc.b.fewer_label }}</button>' +
                    '<button type="button" class="{{ p }}__btn" ng-if="rc.b.can_undo" ng-click="rc.undo()" ng-disabled="rc.busy" data-act="undo"><i class="fas fa-undo" aria-hidden="true"></i>Undo</button>' +
                '</div>' +
                /* not booked out yet: which of the two */
                '<div class="{{ p }}__ask" ng-if="rc.mode === \'ask\'" role="group" aria-label="{{ rc.label() }}" data-mode="ask">' +
                    '<span class="{{ p }}__q">{{ rc.label() }}</span>' +
                    '<span class="{{ p }}__opts">' +
                        '<button type="button" class="{{ p }}__btn {{ p }}__btn--ret" ng-click="rc.doReturn()" ng-disabled="rc.busy" data-act="ask-ret"><i class="fas fa-undo-alt" aria-hidden="true"></i>Returned</button>' +
                        '<button type="button" class="{{ p }}__btn" ng-click="rc.none()" ng-disabled="rc.busy" data-act="ask-none">Did not take {{ rc.b.taken_all === 1 ? \'it\' : \'them\' }} after all</button>' +
                        '<button type="button" class="{{ p }}__btn {{ p }}__btn--quiet" ng-click="rc.cancel()" ng-disabled="rc.busy" data-act="cancel" no-busy-guard>Cancel</button>' +
                    '</span>' +
                '</div>' +
                /* took fewer: how many WERE taken, per item */
                '<div class="{{ p }}__few" ng-if="rc.mode === \'fewer\'" role="group" aria-label="{{ rc.b.fewer_label }}" data-mode="fewer">' +
                    '<div class="{{ p }}__row" ng-repeat="x in rc.things track by x.item_id">' +
                        '<span class="{{ p }}__t"><b>{{ x.title }}</b><small>Took {{ rc.took[x.item_id] }} of {{ x.booked }}</small></span>' +
                        '<span class="{{ p }}__step" role="group" aria-label="How many {{ x.title }} were taken">' +
                            '<button type="button" ng-click="rc.step(x, -1)" ng-disabled="rc.busy || rc.took[x.item_id] <= 0" aria-label="One fewer {{ x.title }}" no-busy-guard><i class="fas fa-minus" aria-hidden="true"></i></button>' +
                            '<span class="{{ p }}__n" aria-live="polite">{{ rc.took[x.item_id] }}</span>' +
                            '<button type="button" ng-click="rc.step(x, 1)" ng-disabled="rc.busy || rc.took[x.item_id] >= x.taken" aria-label="One more {{ x.title }}" no-busy-guard><i class="fas fa-plus" aria-hidden="true"></i></button>' +
                        '</span>' +
                    '</div>' +
                    '<span class="{{ p }}__hint">Say how many were taken. The rest are free for others at once and not charged.</span>' +
                    '<span class="{{ p }}__opts">' +
                        '<button type="button" class="{{ p }}__btn {{ p }}__btn--ret" ng-click="rc.saveFewer()" ng-disabled="rc.busy || !rc.freed()" data-act="fewer-save"><i class="fas fa-check" aria-hidden="true"></i>Save what was taken</button>' +
                        '<button type="button" class="{{ p }}__btn {{ p }}__btn--quiet" ng-click="rc.cancel()" ng-disabled="rc.busy" data-act="cancel" no-busy-guard>Cancel</button>' +
                    '</span>' +
                '</div>' +
                '<div class="{{ p }}__err" role="alert" ng-if="rc.err"><i class="fas fa-exclamation-circle" aria-hidden="true"></i><span><b>Not counted.</b> {{ rc.err }}</span></div>' +
            '</div>',
        link: function (scope, el, attrs) {
            var rc = scope.rc = { b: null, mode: null, busy: false, err: null, took: {}, things: [] };
            var alive = true, seq = 0, long = !!attrs.long && attrs.long !== '0' && attrs.long !== 'false';
            scope.p = (attrs.look === 'bki' ? 'bki' : 'sbk') + '-rc';
            scope.$on('$destroy', function () { alive = false; });

            /* something to draw: a line, a button, or a refusal just said */
            rc.show = function () { var b = rc.b; return !!(b && ((b.lines && b.lines.length) || b.can_return || b.can_fewer || b.can_undo || rc.err)); };
            rc.label = function () { var b = rc.b || {}; return (long && b.return_label_long) || b.return_label || ''; };

            function read() {
                var club = scope.clubId, booking = scope.bookingId, mine = ++seq;
                rc.b = null; rc.mode = null; rc.err = null;
                if (!(parseInt(booking, 10) > 0) || !TaRentalCount.may(club)) { return; }
                TaRentalCount.get(club, booking).then(function (r) {
                    if (!alive || mine !== seq) { return; }
                    rc.b = (r && r.success) ? r : null;                 // any refusal: nothing is drawn
                });
            }
            scope.$watch(function () { return (parseInt(scope.clubId, 10) || 0) + '|' + (parseInt(scope.bookingId, 10) || 0); }, read);

            function refused(r) {
                rc.busy = false;
                if (r && SAID.indexOf(r.error) > -1) {
                    ToastService.handledInline();
                    rc.err = r.message || 'Try again.';
                    rc.mode = null;
                    // what the server holds may no longer be what is drawn (booked in meanwhile, counted by someone else)
                    var mine = ++seq;
                    TaRentalCount.get(scope.clubId, scope.bookingId).then(function (g) { if (alive && mine === seq && g && g.success) { rc.b = g; } });
                }
                // anything else (the server failed, no connection): the write guard says it, once; nothing here has changed
            }
            function done(kind, r) {
                rc.busy = false; rc.mode = null; rc.err = null;
                if (r.booking && r.booking.success !== false) { rc.b = r.booking; }
                scope.onChanged({ kind: kind, booking: rc.b });
            }
            function first() { return (rc.b && rc.b.who && rc.b.who.first) || 'Their'; }

            rc.cancel = function () { rc.mode = null; };
            /* "Laura has returned it": one press when the flight is out or the booking has ended; a choice first when it is not booked out */
            rc.ret = function () {
                if (rc.busy || !rc.b || !rc.b.can_return) { return; }
                rc.err = null;
                if (rc.b.ask_first) { rc.mode = 'ask'; return; }
                return rc.doReturn();
            };
            rc.doReturn = function () {
                if (rc.busy || !rc.b) { return; }
                rc.busy = true; rc.err = null;
                var who = first();
                return TaRentalCount.returned(scope.clubId, scope.bookingId).then(function (r) {
                    if (!alive) { return; }
                    if (!r || !r.success) { refused(r); return; }
                    var n = parseInt(r.quantity, 10) || 1;
                    ToastService.success(who + '’s ' + (n === 1 ? 'item is' : n + ' items are') + ' back' + (r.early ? ', early' : ''), r.at ? 'Free for others from ' + String(r.at).slice(11, 16) + '.' : '');
                    done('returned', r);
                });
            };
            function send(taken) {
                rc.busy = true; rc.err = null;
                var who = first();
                return TaRentalCount.taken(scope.clubId, scope.bookingId, taken).then(function (r) {
                    if (!alive) { return; }
                    if (!r || !r.success) { refused(r); return; }
                    var freed = parseInt(r.freed, 10) || 0;
                    ToastService.success(freed + (freed === 1 ? ' is' : ' are') + ' free again and not charged', who + ' took ' + (parseInt(r.still, 10) || 0) + '.');
                    done('taken', r);
                });
            }
            /* "Did not take it after all": nothing was taken */
            rc.none = function () {
                if (rc.busy || !rc.b) { return; }
                var t = {};
                (rc.b.things || []).forEach(function (x) { t[x.item_id] = 0; });
                return send(t);
            };
            /* "Took fewer?": a stepper per item, from what is still counted as taken down to none */
            rc.fewer = function () {
                if (rc.busy || !rc.b || !rc.b.can_fewer) { return; }
                rc.err = null;
                rc.things = (rc.b.things || []).filter(function (x) { return x.booked > 0 && x.taken > 0; });
                rc.took = {};
                rc.things.forEach(function (x) { rc.took[x.item_id] = x.taken; });
                rc.mode = 'fewer';
            };
            rc.step = function (x, by) { rc.took[x.item_id] = Math.max(0, Math.min(x.taken, (rc.took[x.item_id] || 0) + by)); };
            rc.freed = function () { return rc.things.reduce(function (n, x) { return n + (x.taken - (rc.took[x.item_id] || 0)); }, 0); };
            rc.saveFewer = function () {
                if (rc.busy || !rc.b || !rc.freed()) { return; }
                return send(angular.copy(rc.took));
            };
            rc.undo = function () {
                if (rc.busy || !rc.b || !rc.b.can_undo) { return; }
                rc.busy = true; rc.err = null;
                var name = (rc.b.who && rc.b.who.name) || 'The';
                return TaRentalCount.undo(scope.clubId, scope.bookingId).then(function (r) {
                    if (!alive) { return; }
                    if (!r || !r.success) { refused(r); return; }
                    ToastService.success('Undone', name + '’s booking is as it was.');
                    done('undo', r);
                });
            };
        }
    };
}
