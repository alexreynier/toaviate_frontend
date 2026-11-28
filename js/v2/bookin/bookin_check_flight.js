/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   v2 book-in — "Sign off <name>'s check flight" (owner, 21 Nov 2026, Q17; Manage Club v2 › members package).
   A new member is approved to book by EITHER an admin OR a signed-off dual check flight, and the check flight is signed
   off ONLY by the instructor who flew it. So right after an instructor finishes a dual flight on the v2 book-in (any
   finish that leaves the page: pay, invoice, free, credit), BookinV2Controller's after_success_bookin asks
     BookinCheckFlight.intercept(vm, where_to, data, go)      → true = it holds the way out (then calls go() itself)
   which reads GET manage_club/v2/members/{club}/check_flight_offer/{pls} and, when the student is a live member of the
   club who is not approved yet (and has no sign-off), opens a small dialog on vm.cfo (views/v2/bookin/book_in.html):
     Sign off the check flight → POST manage_club/v2/members/{club}/member/{member_id}/check_flight
                                 {plane_log_sheet_id, flown_on (the flight's day), note?}
     Not now / × / Esc / click outside → carry on.
   The server refuses anyone but that flight's instructor. Asked once per flight per page; a split leg or "add another
   leg" never asks. Styles: css/v2/mc-members.css ("bookin check flight", .mbr-cfo*).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('BookinCheckFlight', BookinCheckFlight);
BookinCheckFlight.$inject = ['$http', '$rootScope', '$timeout', 'ToastService', 'McFmt'];
function BookinCheckFlight($http, $rootScope, $timeout, ToastService, McFmt) {
    var asked = {}, keyFn = null;
    return { intercept: intercept, sign: sign, skip: skip };

    function base(club) { return '/api/v1/manage_club/v2/members/' + (+club || 0) + '/'; }
    function clubOf(bo) { return (bo.booking && +bo.booking.club_id > 0) ? +bo.booking.club_id : +bo.club_id; }

    function intercept(vm, where_to, data, go) {
        var bo = vm.bookout || {}, me = vm.user ? +vm.user.id : 0, pls = +bo.id, club = clubOf(bo);
        if (!pls || !club || !me || asked[pls]) { return false; }
        if (where_to === 'split' || where_to === 'next') { return false; }
        if (data && data.split && +data.split.plane_log_sheet_id > 0) { return false; }   // part 1 of a split: part 2 is still to come
        if (+bo.instructor_id !== me) { return false; }                                       // only the instructor who flew it
        asked[pls] = true;
        if (vm.bk) { vm.bk.leaveOk = true; }   // booked in already: the way out must not ask "leave without saving?"
        vm.cfo = { stage: 'asking' };
        $http.get(base(club) + 'check_flight_offer/' + pls).then(function (res) {
            var d = res && res.data;
            if (!d || d.success === false || !d.offer) { vm.cfo = null; go(); return; }
            vm.cfo = { stage: 'open', d: d, club: club, note: '', err: '', go: go, day: McFmt.dayLong(d.flown_on),
                first: String(d.first_name || '').trim() || 'They', missing: (d.missing || []).map(function (m) { return m.words; }) };
            keys(vm);
            $timeout(function () { var el = document.getElementById('bki-cf-sign'); if (el && el.focus) { el.focus(); } }, 60);
        }, function () { vm.cfo = null; go(); });
        return true;
    }

    function keys(vm) {
        unkeys();
        keyFn = function (e) {
            if ((e.key === 'Escape' || e.keyCode === 27) && vm.cfo && vm.cfo.stage === 'open') { $rootScope.$applyAsync(function () { skip(vm); }); }
        };
        document.addEventListener('keydown', keyFn);
    }
    function unkeys() { if (keyFn) { document.removeEventListener('keydown', keyFn); keyFn = null; } }

    function sign(vm) {
        var c = vm.cfo;
        if (!c || c.stage !== 'open') { return; }
        var note = String(c.note || '').trim();
        if (note.length > 255) { c.err = 'Keep the note under 255 characters.'; return; }
        c.stage = 'busy'; c.err = '';
        $http.post(base(c.club) + 'member/' + (+c.d.member_id) + '/check_flight',
            { plane_log_sheet_id: +c.d.plane_log_sheet_id, flown_on: c.d.flown_on, note: note }).then(done, done);
        function done(res) {
            var d = res && res.data;
            if (d && d.success) {
                var left = (d.missing || []).map(function (m) { return m.words; });
                ToastService.success(c.first + '’s check flight is signed off',
                    d.approved ? c.first + ' can book now.' : 'Still needed before ' + c.first + ' can book: ' + left.join(', ') + '.');
                close(vm); c.go();
                return;
            }
            ToastService.handledInline();
            c.stage = 'open';
            c.err = (d && typeof d.message === 'string' && d.message) || 'It was not signed off. Try again, or leave it for now: an admin can approve ' + c.first + ' instead.';
        }
    }

    function skip(vm) {
        var c = vm.cfo;
        if (!c || c.stage === 'busy') { return; }
        close(vm);
        if (c.go) { c.go(); }
    }
    function close(vm) { unkeys(); vm.cfo = null; }
}
