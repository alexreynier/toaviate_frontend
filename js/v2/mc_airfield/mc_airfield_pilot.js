/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Airfield: THE PILOT'S SIDE of the v2 book-out (package `airfield`; mockup my-account/book-out-airfields.html)
     <apr-know>        "When you book out": one line per airfield under the route of the v2 book-out's Flight & route card —
                       the home tower always; the destination when there is one (AirfieldHub: the arrival time worked out from the
                       distance, what it can arrange as ticks, its briefing to read and tick — REQUIRED before a PPR is sent).
     <apr-airfields>   "The airfields" on the v2 booked-out page: each end's state, live (polled while an answer is awaited), the
                       log, and what to do: Fly somewhere else · Not flying G-…? (a refusal) · Try again (a PPR that never got there).
   Mounted in the hot files views/v2/bookout/booking_out_form.html + booked_out.html; the book-out controller (js/v2/bookout)
   sends vm.bo_afh with the book-out ({arrival_time, briefing_accepted, requests}) and handles BRIEFING_REQUIRED.
   Calls: McAirfieldV2Data (mc_airfield.js) → plane_log_sheets/v2/airfields/… (airfield-be.md §3). Styles: css/v2/mc-airfield.css (apr-).
   An airfield's phone number (tel, set by ToAviate staff since 21 Nov 2026, Q53) is shown as text with a tel: link beside it
   wherever the pages say "ring them"; with none on file they say it without a number, as before.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ <apr-know booking-id from to needs-to off afh> ═════════════
   booking-id = the booking · from / to = the page's airfield objects ({id, code, title}) · needs-to = the flight goes somewhere
   (to another airfield / other) · off = the booking's start (a Date) · afh = the page's object this fills in:
   { arrival_time 'HH:MM' | '', briefing_accepted, requests: [keys], brief_needed (read by the page before booking out), err } */
app.directive('aprKnow', aprKnowDirective);
aprKnowDirective.$inject = [];
function aprKnowDirective() {
    return {
        restrict: 'E',
        scope: { bookingId: '=', from: '=', to: '=', needsTo: '=', off: '=', afh: '=' },
        templateUrl: 'views/v2/mc_airfield/_know.html',
        controllerAs: 'kn',
        bindToController: true,
        controller: AprKnowController
    };
}
AprKnowController.$inject = ['$scope', '$timeout', 'McAirfieldV2Data', 'ArfWords', 'TaClock'];
function AprKnowController($scope, $timeout, McAirfieldV2Data, ArfWords, TaClock) {
    var kn = this, D = McAirfieldV2Data, W = ArfWords, seq = 0, wait = null, lastKey = null;
    kn.plan = null;        // the server's plan for this booking and route
    kn.failed = false;
    kn.fresh = false;
    kn.home = null;
    kn.away = null;
    kn.eta = null;         // minutes after midnight, local at the destination
    kn.ticks = {};

    $scope.$watch(function () {
        var f = kn.from, t = kn.to;
        return [kn.bookingId || 0, (f && f.id) || 0, kn.needsTo ? 1 : 0, kn.needsTo && t ? (t.id || 0) : 0, kn.needsTo && t ? (t.title || t.code || '') : ''].join('|');
    }, function (key) {
        if (!kn.bookingId) { return; }
        $timeout.cancel(wait);
        wait = $timeout(function () { ask(key); }, 200);
    });
    $scope.$on('$destroy', function () { $timeout.cancel(wait); });

    function ask(key) {
        var my = ++seq, toId = kn.needsTo && kn.to && +kn.to.id > 0 ? +kn.to.id : 0;
        D.plan(kn.bookingId, kn.from && +kn.from.id > 0 ? +kn.from.id : 0, toId).then(function (res) {
            if (my !== seq) { return; }   // latest wins
            var changed = key !== lastKey;
            lastKey = key;
            kn.failed = !res.success;
            kn.plan = res.success ? res : null;
            words(changed);
            if (changed) { kn.fresh = true; $timeout(function () { kn.fresh = false; }, 400); }
        });
    }

    function hm(m) { return W.hm(m); }
    kn.telLink = function (n) { return 'tel:' + String(n || '').replace(/[^0-9+]/g, ''); };
    function offMins() {
        // now on the club's clock (TaClock, 12 Dec 2026), as the booking's start beside it; never the device's
        var d = kn.off instanceof Date && !isNaN(kn.off.getTime()) ? kn.off : null, now = TaClock.clubDate();
        var start = d ? d.getHours() * 60 + d.getMinutes() : 0, n = now.getHours() * 60 + now.getMinutes();
        /* a book-out made after the booking started leaves now; round up to the next 5 minutes */
        var sameDay = d && d.toDateString() === now.toDateString();
        var m = sameDay ? Math.max(start, n) : start;
        return Math.ceil(m / 5) * 5;
    }
    function words(reset) {
        var p = kn.plan, a = kn.afh || {}, h, t;
        a.brief_needed = false;
        if (!p) {
            kn.home = { cls: 'apr-line--warn', ic: 'fa-exclamation-triangle', t: 'We could not check the airfields just now', s: 'You can still book out. Book out with the tower and arrange PPR the way you always do.' };
            kn.away = null;
            sync();
            return;
        }
        h = p.home || {};
        var hn = h.name || 'your airfield';
        if (h.how === 'board') { kn.home = { cls: 'apr-line--good', ic: 'fa-broadcast-tower', t: hn + ' tower is told', s: 'Your flight goes on the tower’s board the moment you book out. Nothing to ring, nothing to sign.' }; }
        else if (h.how === 'hub') { kn.home = { cls: 'apr-line--good', ic: 'fa-broadcast-tower', t: hn + ' is told', s: 'Your flight goes to ' + hn + '’s AirfieldHub the moment you book out. Nothing to ring, nothing to sign.' }; }
        else { kn.home = { cls: 'apr-line--muted', ic: 'fa-broadcast-tower', t: 'Book out with ' + hn + ' tower the way you always do', s: hn + '’s tower has no ToAviate screen, so nobody is told for you.', name: hn + ' tower', tel: h.tel || null }; }

        kn.away = null;
        if (kn.needsTo && kn.to) {
            t = p.to;
            var dn = t ? t.name : String(kn.to.title || kn.to.code || 'the airfield').replace(/^NOT LISTED : /, '');
            if (!t) {
                kn.away = { cls: 'apr-line--muted', ic: 'fa-phone', t: 'Arrange PPR with ' + dn + ' yourself', s: dn + ' is not an airfield on ToAviate’s list, so nothing is sent for you. Ring them before you go.', name: dn };
            } else if (t.via === 'hub') {
                if (reset || kn.eta === null) { kn.eta = Math.min(23 * 60 + 55, offMins() + Math.max(5, Math.ceil((+t.minutes || 0) / 5) * 5)); kn.ticks = {}; a.briefing_accepted = false; a.err = false; }
                kn.away = { cls: '', ic: 'fa-route', t: dn + ' gets your PPR', s: dn + ' is on AirfieldHub, so booking out asks them for you. Their answer comes back to your book-out page and by e-mail.', hub: true,
                    nm: t.nm !== null && t.nm !== undefined ? Math.round(+t.nm) : null, kt: t.speed_kt || 90, brief: t.brief, asks: t.asks || [], name: dn };
                a.brief_needed = !!t.brief;
            } else if (t.via === 'unknown') {
                kn.away = { cls: 'apr-line--warn', ic: 'fa-exclamation-triangle', t: 'We could not check ' + dn + ' just now', s: 'Arrange PPR with them yourself to be sure. You can still book out.', name: dn, tel: t.tel || null };
            } else {
                kn.away = { cls: 'apr-line--muted', ic: 'fa-phone', t: 'Arrange PPR with ' + dn + ' yourself', s: (t.via === 'club_off' ? 'Your club has not switched AirfieldHub on, so nothing is sent for you. ' : dn + ' is not on AirfieldHub. ') + 'Ring them before you go.', name: dn, tel: t.tel || null };
            }
        }
        if (!kn.away || !kn.away.hub) { kn.eta = null; }
        sync();
    }
    /* what the book-out sends (only matters when the destination gets a PPR) */
    function sync() {
        var a = kn.afh;
        if (!a) { return; }
        var hub = !!(kn.away && kn.away.hub);
        a.arrival_time = hub && kn.eta !== null ? hm(kn.eta) : '';
        a.requests = hub ? Object.keys(kn.ticks).filter(function (k) { return kn.ticks[k]; }) : [];
        if (!hub) { a.briefing_accepted = false; a.err = false; }
    }
    kn.etaText = function () { return kn.eta === null ? '' : hm(kn.eta); };
    kn.minEta = function () { return offMins() + 5; };
    kn.step = function (d) { if (kn.eta === null) { return; } kn.eta = Math.max(kn.minEta(), Math.min(23 * 60 + 55, kn.eta + d)); sync(); };
    kn.tick = function () { sync(); };
    kn.briefTicked = function () { if (kn.afh) { kn.afh.err = false; } };
    kn.show = function () { return !!(kn.home); };
}

/* ═════════════ <apr-airfields booking-id reg can-switch> — "The airfields" on the v2 booked-out page ═════════════ */
app.directive('aprAirfields', aprAirfieldsDirective);
aprAirfieldsDirective.$inject = [];
function aprAirfieldsDirective() {
    return {
        restrict: 'E',
        scope: { bookingId: '=', reg: '@', canSwitch: '=?' },
        templateUrl: 'views/v2/mc_airfield/_ends.html',
        controllerAs: 'ae',
        bindToController: true,
        controller: AprAirfieldsController
    };
}
AprAirfieldsController.$inject = ['$scope', '$rootScope', '$state', '$timeout', '$window', '$document', 'McAirfieldV2Data', 'ArfWords', 'ToastService', 'SwitchV2Data'];
function AprAirfieldsController($scope, $rootScope, $state, $timeout, $window, $document, McAirfieldV2Data, ArfWords, ToastService, SwitchV2Data) {
    var ae = this, D = McAirfieldV2Data, W = ArfWords, timer = null, alive = true, lastPpr = null;
    ae.telLink = function (n) { return 'tel:' + String(n || '').replace(/[^0-9+]/g, ''); };
    ae.pls = 0;
    ae.d = null;               // the read
    ae.loading = true;
    ae.none = false;           // no open book-out found for this booking
    ae.pop = false;
    ae.dlg = null;             // 'else' (fly somewhere else) | 'nf' (not flying)
    ae.x = {};
    ae.home = null; ae.away = null; ae.log = [];

    $scope.$on('$destroy', function () { alive = false; $timeout.cancel(timer); $document.off('keydown', onKey); });
    $scope.$watch(function () { return ae.bookingId; }, function (b) { if (b && !ae.pls) { findSheet(b); } });

    /* the book-out's own sheet: the id the book-out answered with (kept for this page), else the pilot's open book-outs */
    function findSheet(b) {
        var kept = null;
        try { kept = +$window.sessionStorage.getItem('bo_pls_' + b) || null; } catch (e) { kept = null; }
        if (kept) { ae.pls = kept; read(); return; }
        var uid = $rootScope.globals && $rootScope.globals.currentUser && $rootScope.globals.currentUser.id;
        if (!uid) { ae.loading = false; ae.none = true; return; }
        D.openSheets(uid).then(function (res) {
            var hit = ((res && res.bookouts) || []).filter(function (s) { return +s.booking_id === +b; }).sort(function (x, y) { return +y.id - +x.id; })[0];
            if (!hit) { ae.loading = false; ae.none = true; return; }
            ae.pls = +hit.id;
            ae.lines = hit['switch'] && typeof hit['switch'].airfield_lines === 'number' ? hit['switch'].airfield_lines : undefined;   /* "Not flying" says whether the airfield is told (final fix, 29 Nov 2026) */
            read();
        });
    }
    function schedule(ms) { $timeout.cancel(timer); if (alive) { timer = $timeout(read, ms); } }
    function read() {
        return D.booked(ae.pls).then(function (res) {
            ae.loading = false;
            if (!res.success) {
                if (res.error === 'FORBIDDEN' || res.error === 'NOT_FOUND') { ae.none = true; ae.d = null; return; }
                if (ae.d) { schedule(30000); } else { ae.none = true; }
                return;
            }
            var was = lastPpr, now = res.away ? res.away.ppr : null;
            ae.d = res;
            if (was && now && was !== now && (now === 'approved' || now === 'refused' || now === 'failed')) {
                ae.pop = true; $timeout(function () { ae.pop = false; }, 700);
                var n = res.away.name;
                if (now === 'approved') { ToastService.success(n + ' approved your PPR', ''); }
                else if (now === 'refused') { ToastService.warning(n + ' refused your PPR', res.away.msg || ''); }
                else { ToastService.warning('Your PPR did not get to ' + n, 'Try again, or ring them.'); }
            }
            lastPpr = now;
            words();
            if (res.poll && $document[0].hidden !== true) { schedule(+res.poll_ms || 15000); }
            else if (res.poll) { schedule(60000); }
        });
    }
    function words() {
        var d = ae.d, h = d.home || {}, a = d.away || {}, reg = ae.reg || (d.sheet && d.sheet.reg) || 'the aircraft', hn = h.name || 'Your airfield';
        if (h.how === 'board') {
            var conf = h.line_st && h.line_st.w === 'Confirmed';
            ae.home = h.state === 'withdrawn' ? { cls: '', ic: 'fa-broadcast-tower', k: hn + ' · your tower', t: 'Taken off the tower’s board', s: 'The line on the board was withdrawn.' }
                : { cls: 'apr-end--good', ic: 'fa-broadcast-tower', k: hn + ' · your tower', t: conf ? 'Confirmed by the tower' : 'Sent to the tower', s: 'On the tower’s board since ' + (h.since || 'you booked out') + '.' };   // owner, 23 Nov 2026: "Sent to the tower", not "The tower has you"
        } else if (h.how === 'hub') {
            ae.home = { cls: 'apr-end--good', ic: 'fa-broadcast-tower', k: hn + ' · AirfieldHub', t: 'Sent to ' + hn, s: 'Sent through AirfieldHub at ' + (h.since || 'book-out') + '.' };
        } else {
            ae.home = { cls: '', ic: 'fa-broadcast-tower', k: hn, t: 'Nobody told for you', s: 'Book out with ' + hn + ' tower the way you always do: it has no ToAviate screen.' };
        }
        var n = a.name, acts = [];
        if (a.kind !== 'to') {
            ae.away = { cls: '', ic: a.kind === 'ccts' ? 'fa-sync-alt' : 'fa-undo-alt', k: 'Nowhere else', t: a.kind === 'ccts' ? 'Circuits' : 'A local flight', s: 'You come back to ' + (h.name || 'your airfield') + ', so there is nobody else to tell.' };
        } else if (a.ppr === 'phone' || !a.ppr) {
            ae.away = { cls: '', ic: 'fa-phone', k: n, t: 'PPR is yours to arrange',
                s: a.via === 'club_off' ? 'Your club has not switched AirfieldHub on, so nothing was sent to ' + n + '. Ring them before you go.'
                    : a.via === 'unknown' ? 'We could not check ' + n + ', so nothing was sent. Arrange PPR with them yourself to be sure.'
                    : 'Nothing was sent to ' + n + '. Ring them before you go.' };
        } else if (a.ppr === 'sending' || a.ppr === 'waiting') {
            ae.away = { cls: 'apr-end--warn apr-end--wait', ic: a.ppr === 'sending' ? 'fa-paper-plane' : 'fa-hourglass-half', k: n + ' · AirfieldHub', t: a.ppr === 'sending' ? 'Sending your PPR' : 'Waiting for ' + n,
                s: a.ppr === 'sending' ? 'On its way.' : 'They have your PPR' + (a.eta ? ', for arriving at about ' + a.eta : '') + '. The answer appears here and by e-mail: you do not need to stay on this page. In a hurry? Ring them.' };
        } else if (a.ppr === 'approved') {
            var asked = (a.asks || []).map(function (x) { return x.label; });
            ae.away = { cls: 'apr-end--good', ic: 'fa-check', k: n + ' · AirfieldHub', t: 'PPR approved',
                s: n + ' expects ' + reg + (a.eta ? ' at about ' + a.eta : '') + '.', b: asked.length ? asked.join(' and ') : '', bs: asked.length ? (a.requests_outcome ? ': ' + String(a.requests_outcome).toLowerCase() + '.' : ': asked for.') : '' };
        } else if (a.ppr === 'refused') {
            ae.away = { cls: 'apr-end--bad', ic: 'fa-times', k: n + ' · AirfieldHub', t: 'PPR refused', q: a.msg || '', s: d.sheet && d.sheet.open ? 'You are still booked out. Choose what to do:' : 'The flight is booked in.' };
            if (d.sheet && d.sheet.open) { acts = ['else', 'nf']; }
        } else if (a.ppr === 'failed') {
            ae.away = { cls: 'apr-end--bad', ic: 'fa-exclamation-triangle', k: n + ' · AirfieldHub', t: 'Your PPR did not get there', s: 'AirfieldHub did not answer, so ' + n + ' does not know you are coming. Try again, or ring them.' };
            if (a.can_retry) { acts = ['retry']; }
        } else if (a.ppr === 'cancelled') {
            ae.away = { cls: '', ic: 'fa-ban', k: n + ' · AirfieldHub', t: 'PPR withdrawn', s: 'The PPR to ' + n + ' was withdrawn.' };
        } else if (a.ppr === 'arrived') {
            ae.away = { cls: 'apr-end--good', ic: 'fa-plane-arrival', k: n + ' · AirfieldHub', t: 'Arrived', s: 'Logged in by ' + n + '’s tower.' };
        }
        // the numbers to ring, when ToAviate staff have set them (owner, 21 Nov 2026, Q53): wherever the words say "ring"
        if (ae.away && a.kind === 'to' && a.tel && ['approved', 'cancelled', 'arrived'].indexOf(a.ppr) < 0) { ae.away.tel = a.tel; ae.away.telName = n; }
        if (ae.home && h.how !== 'board' && h.how !== 'hub' && h.tel) { ae.home.tel = h.tel; ae.home.telName = hn + ' tower'; }
        ae.acts = acts;
        ae.log = (d.log || []).map(function (l) { return { t: l[0], w: l[1], d: l[2], cls: /refused|did not|withdrawn/i.test(l[1] || '') ? 'is-bad' : /approved|Arrived|Confirmed/i.test(l[1] || '') ? 'is-good' : '' }; });
        ae.sub = a.kind === 'to' ? 'What each end knows about this flight.' : 'Who knows about this flight.';
    }
    ae.has = function (k) { return (ae.acts || []).indexOf(k) > -1; };

    /* ── Try again ── */
    ae.retry = function () {
        ae.busy = true;
        D.retry(ae.pls).then(function (res) {
            ae.busy = false;
            if (!res.success) {
                ToastService.handledInline();
                ToastService.error('Not sent again', res.error === 'NOT_FAILED' ? 'The PPR is not one that failed: it is on its way already.' : res.error === 'NOT_OPEN' ? 'This flight is booked in.' : (res.message || 'Try again in a minute.'));
                read();
                return;
            }
            lastPpr = res.away ? res.away.ppr : lastPpr;
            ae.d = res; words();
            ToastService.success('Sent again', 'The answer appears here and by e-mail.');
            schedule(+res.poll_ms || 15000);
        });
    };

    /* ── Fly somewhere else: the same "When you book out" lines for the new airfield ── */
    ae.elseOpen = function () {
        ae.dlg = 'else';
        ae.x = { pick: '', list: [], af: {}, dest: null, err: '', busy: false, afh: { arrival_time: '', briefing_accepted: false, requests: [], brief_needed: false, err: false }, off: new Date() };
    };
    function afItem(a) {
        var id = String(a.id);
        ae.x.af[id] = { id: +a.id, code: a.code, title: a.title };
        return { v: id, t: a.title, s: a.code, q: a.code + ' ' + a.title, ic: 'fa-map-marker-alt', cs: a.code };
    }
    ae.search = function (q) {
        q = String(q || '').trim();
        var call = q.length <= 4 ? D.airfieldsByCode(q) : D.airfieldsByName(q);
        return call.then(function (res) {
            var home = ae.d && ae.d.home && ae.d.home.code;
            return ((res && res.success && res.airfields) || []).filter(function (a) { return +a.id > 0 && a.code !== home && a.code !== 'ZZZZ'; }).slice(0, 25).map(afItem);
        });
    };
    ae.picked = function (v) { ae.x.dest = v ? ae.x.af[String(v)] || null : null; ae.x.err = ''; };
    ae.elseSave = function () {
        var to = ae.x.dest, a = ae.x.afh;
        if (!to) { ae.x.err = 'Choose an airfield.'; return; }
        if (a.brief_needed && !a.briefing_accepted) { a.err = true; return; }
        ae.x.busy = true;
        D.destination(ae.pls, { to_airfield_id: to.id, arrival_time: a.arrival_time || '', briefing_accepted: !!a.briefing_accepted, requests: a.requests || [] }).then(function (res) {
            ae.x.busy = false;
            if (!res.success) {
                ToastService.handledInline();
                if (res.error === 'BRIEFING_REQUIRED') { a.err = true; return; }
                ae.x.err = res.message || (res.error === 'NOT_OPEN' ? 'This flight is not booked out any more.' : 'The destination could not be changed.');
                return;
            }
            ae.dlg = null;
            lastPpr = res.away ? res.away.ppr : null;
            ae.d = res; words();
            ToastService.success(res.already ? 'Nothing changed' : 'Now going to ' + ((res.away && res.away.name) || to.title), res.already ? 'That is where you are going already.' : ((ae.d.home && ae.d.home.name ? ae.d.home.name + ' tower is told of the change. ' : '') + (res.ppr_sent ? 'Your PPR is on its way.' : '')));
            if (res.poll) { schedule(+res.poll_ms || 15000); }
        });
    };

    /* ── Not flying G-…?: the same sheet My Account opens (js/v2/switch) ── */
    ae.nfOpen = function () { ae.dlg = 'nf'; ae.x = { busy: false }; };
    ae.nfSwitch = function () { ae.dlg = null; $state.go('dashboard.v2.switch_aircraft', { booking_id: ae.bookingId }); };
    ae.nfCancel = function (reason) {
        ae.x.busy = true;
        SwitchV2Data.CancelBookout(ae.pls, reason).then(function (data) {
            ae.x.busy = false;
            if (data && data.success) {
                ae.dlg = null;
                try { $window.sessionStorage.removeItem('bo_pls_' + ae.bookingId); } catch (e) {}
                ToastService.success('Book-out cancelled', (ae.reg || 'The aircraft') + ' is back to ready to book out.', { confetti: false });
                $state.go('dashboard.my_account');
            } else {
                ToastService.error('Not cancelled', (data && typeof data.message === 'string' && data.message) || 'The book-out could not be cancelled.');
            }
        });
    };
    ae.close = function () { if (!(ae.x && ae.x.busy)) { ae.dlg = null; } };
    ae.scrim = function (e) { if (e && e.target === e.currentTarget) { ae.close(); } };
    function onKey(e) { if (e.keyCode === 27 && ae.dlg === 'else') { $scope.$apply(ae.close); } }
    $document.on('keydown', onKey);
}
