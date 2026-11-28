/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members — JOINING, INVITE, IMPORT (members.html vJoining / vInvite / vImport, member-temp.js twin*).
     dashboard.v2.mc_joining   /manage_club/member_requests   McJoiningController   who is on their way in, grouped by whose move
     dashboard.v2.mc_invite    /manage_club/add_member        McInviteController    three cards + "What happens next"; stops once
                                                                                    when the person is already a temporary member
     dashboard.v2.mc_import    /manage_club/import_members    McImportController    the built import page (MemberImportController,
                                                                                    12 Nov) in the v2 frame, plus "same person twice"
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ JOINING ═════════════ */
app.controller('McJoiningController', McJoiningController);
McJoiningController.$inject = ['$scope', '$state', 'McMbrData', 'McMbrModel', 'McClub', 'McRoles', 'McFmt', 'BsSyncService', 'ToastService'];
function McJoiningController($scope, $state, McMbrData, McMbrModel, McClub, McRoles, McFmt, BsSyncService, ToastService) {
    var vm = this, M = McMbrModel;
    vm.M = M;
    vm.F = McFmt;
    vm.club = McClub.id('ops');
    vm.clubTitle = String(McClub.title(vm.club) || 'your club').trim();
    vm.loading = true;
    vm.err = null;
    vm.open = null;
    vm.edit = null;
    vm.confirm = null;
    vm.tiers = [];
    vm.canAct = McRoles.can('admin', vm.club);
    vm.canFix = McRoles.is('manager', vm.club) || McRoles.is('super_admin', vm.club) || McRoles.is('staff', vm.club);
    McRoles.load(vm.club).then(function () { vm.canAct = McRoles.can('admin', vm.club); vm.canFix = McRoles.is('manager', vm.club) || McRoles.is('super_admin', vm.club) || McRoles.is('staff', vm.club); });
    vm.who = [
        // one admin tier (owner, 21 Nov 2026): admins = the Administrator switch
        ['manager', '<b>Answer requests to join</b>, invite people, send an invitation again, change what is offered, cancel it.'],
        ['superadmin', 'Everything an admin can.'],
        ['ops', '<b>See who is joining</b> and where each person has got to. Answering and inviting is for admins and super admins.', 'part'],
        ['member', 'Ask to join from the club’s page, or accept an invitation in My Account.', 'no']
    ];
    vm.hubTabs = [{ k: 'members', ic: 'fa-users', t: 'Members', st: 'dashboard.manage_club.members' }, { k: 'joining', ic: 'fa-user-plus', t: 'Joining' },
        { k: 'instructors', ic: 'fa-chalkboard-teacher', t: 'Instructors', st: 'dashboard.manage_instructor_bookings' }];
    vm.hub = function (t) { if (t.st) { $state.go(t.st); } };

    function rState(r) {
        if (r.state === 'failed') { return { k: 'failed', tone: 'bad', label: 'First payment failed', ic: 'fa-times-circle' }; }
        if (r.state === 'ask') { return { k: 'ask', tone: 'warn', label: 'Waiting for you', ic: 'fa-hourglass-half' }; }
        if (r.state === 'invited') { return { k: 'invited', tone: 'pend', label: 'Invited · no reply yet', ic: 'fa-envelope' }; }
        return { k: 'setup', tone: 'pend', label: r.waived ? 'Invited · to accept' : 'Invited · payment to set up', ic: 'fa-envelope-open' };
    }
    /* the four steps: everything before `now` is done, `bad` is the step that failed */
    function steps(r) {
        /* a first payment that failed is the payment step's failure, as on an invitation (it was drawn done before "You accept") */
        var a = r.by === 'user' ? [['Asked to join', 1], ['Payment set up', r.state === 'failed' ? 3 : r.has_mandate ? 1 : 0], ['You accept', r.state === 'failed' ? 0 : 2], ['Member', 0]]
            : [['Invited', 1], ['Account', r.has_account ? 1 : 2], [r.waived ? 'Accepts' : 'Payment set up', r.state === 'failed' ? 3 : r.has_mandate ? 1 : r.has_account ? 2 : 0], ['Member', 0]];
        var st = a.map(function (x) { return x[1]; });
        var now = st.indexOf(2) > -1 ? st.indexOf(2) : st.indexOf(3) > -1 ? st.indexOf(3) : st.indexOf(0) > -1 ? st.indexOf(0) : a.length;
        return { names: a.map(function (x) { return x[0]; }), now: now, bad: st.indexOf(3) > -1 ? st.indexOf(3) : null };
    }
    function words(r) {
        r._st = rState(r);
        r._name = M.name(r);
        r._steps = steps(r);
        var t = M.tierOf(vm.tiers, (r.tier || {}).id) || r.tier || null;
        r._tier = t;
        r._price = M.tierPrice(t);
        r._why = String(r.first_payment_detail || '').replace(/^[A-Z_]+:\s*/, '');
        r._kv = [['Membership', t ? t.name : 'Not chosen', !t, r._price], ['Starts', r.term_start ? McFmt.date(r.term_start) : '—'], ['Ends', M.endTxt(r.ends), M.noEnd(r.ends)],
            ['First payment', r.waived ? 'Nothing to pay' : r.payment_now ? 'As soon as they join' : r.first_payment ? 'On ' + McFmt.date(r.first_payment) : '—', false,
                r.waived ? 'Already paid up, or a free membership' : r.has_mandate ? 'Direct debit is set up' : 'They choose direct debit or card'],
            [r.by === 'user' ? 'Asked on' : 'Invited on', r.at && !/^0000/.test(r.at) ? McFmt.date(r.at) : '—'], ['Mobile', r.phone || 'Not given', !r.phone]];
        return r;
    }
    function load() {
        return McMbrData.joining(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) {
                var e = (d && d.error) || '', lock = e === 'FORBIDDEN' || e === 'NOT_A_MEMBER';
                vm.err = { icon: lock ? 'fa-lock' : 'fa-exclamation-triangle', title: lock ? 'Not one of your pages' : 'Who is joining could not be loaded', text: (d && d.message) || 'Something went wrong on our side.', retry: !lock };
                return;
            }
            vm.err = null;
            vm.mine = (d.waiting_for_you || []).map(words);
            vm.theirs = (d.waiting_for_them || []).map(words);
            if (vm.open === null) { var f = vm.mine[0] || vm.theirs[0]; vm.open = f ? f.request_id : null; }
        });
    }
    vm.toggle = function (r) { vm.open = vm.open === r.request_id ? null : r.request_id; vm.edit = null; vm.confirm = null; };
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    function after(d, ok, sub) {
        if (d && d.success) { ToastService.success(ok, sub || ''); vm.confirm = null; vm.edit = null; load(); return true; }
        ToastService.handledInline();
        load();   // a refusal can still move the request on (an accept with no mandate leaves it "first payment failed")
        var e = d && d.error;
        ToastService.error(e === 'PAYMENT_IN_PROGRESS' || e === 'PAYMENT_UNCONFIRMED' ? 'A payment is being collected' : e === 'NO_MANDATE' ? 'Their payment isn’t set up yet' : 'Not done',
            (d && d.message) || (e === 'PAYMENT_IN_PROGRESS' ? 'Wait until the first payment has gone through, then try again.' : 'Try again.'));
        return false;
    }
    vm.accept = function (r, $event) {
        if ($event) { $event.stopPropagation(); }
        McMbrData.joinAccept(vm.club, r.request_id).then(function (d) {
            if (r._st.k === 'failed') { after(d, 'Asking ' + M.first(r) + '’s bank again', 'This updates when it answers.'); return; }
            if (after(d, r._name + ' is a member', 'Approve them to book when you have checked their documents.')) { vm.open = null; }
        });
    };
    vm.resend = function (r, $event) {
        if ($event) { $event.stopPropagation(); }
        McMbrData.joinResend(vm.club, r.request_id).then(function (d) { after(d, 'Invitation sent again to ' + r.email, d && d.mode === 'existing_account' ? 'They already have an account: they accept in My Account.' : ''); });
    };
    vm.del = function (r) {
        McMbrData.joinCancel(vm.club, r.request_id).then(function (d) {
            if (after(d, r.by === 'user' ? 'Request declined' : 'Invitation cancelled', r.by === 'user' ? '' : 'The link in their email no longer works.')) { vm.open = null; }
        });
    };
    vm.editOn = function (r) {
        vm.edit = { id: r.request_id, tier: (r.tier && r.tier.id) || 0, start: r.term_start || McFmt.today(), end: r.ends || null, own: false };
    };
    vm.editEnds = function () { var g = vm.edit; if (!g) { return null; } return g.own ? g.end : M.expiry(M.tierOf(vm.tiers, g.tier), g.start); };
    vm.editSave = function (r) {
        var g = vm.edit, body = { membership_id: g.tier, term_start: g.start }, end = vm.editEnds();
        if (end) { body.membership_ends = end; }
        McMbrData.joinUpdate(vm.club, r.request_id, body).then(function (d) {
            if (d && d.error === 'INVALID_MEMBERSHIP') { ToastService.handledInline(); ToastService.warning('Not one of your memberships', 'Choose another.'); return; }
            after(d, 'Saved', 'Their invitation shows the new membership.');
        });
    };
    vm.openTemp = function (r) { $state.go('dashboard.v2.mc_member', { member_id: r.temp_member_id }); };
    vm.go = function (st) { $state.go(st); };
    vm.scrimNone = angular.noop;

    /* "Check invitations": invitations that got stuck (v1's reconcile + repair, managers / super admins) */
    vm.check = function () {
        vm.checking = true;
        BsSyncService.ReconcileInvitations(vm.club).then(function (d) {
            vm.checking = false;
            if (!d || !d.success) { ToastService.handledInline(); ToastService.error('Not checked', (d && d.message) || 'Try again.'); return; }
            vm.stuck = (d.needs_membership || []).map(function (x) { return { inv: x.invitation_id, email: x.email || '', fix: { tier: 0, start: McFmt.today() } }; });
            vm.checked = { n: +d.repaired_count || (d.repaired || []).length || 0 };
            ToastService.success('Checked the invitations', vm.checked.n ? McFmt.plural(vm.checked.n, 'stuck invitation') + ' repaired.' : '');
            load();
        });
    };
    vm.stuckEnds = function (s) { return M.expiry(M.tierOf(vm.tiers, s.fix.tier), s.fix.start); };
    vm.fix = function (s) {
        if (!s.fix.tier) { s.err = true; return; }
        var body = { membership_id: s.fix.tier, term_start: s.fix.start }, end = vm.stuckEnds(s);
        if (end) { body.membership_ends = end; }
        BsSyncService.RepairInvitation(vm.club, s.inv, body).then(function (d) {
            if (d && d.success) { ToastService.success('Invitation fixed', s.email ? 'Sent again to ' + s.email + '.' : ''); vm.stuck = vm.stuck.filter(function (x) { return x !== s; }); load(); return; }
            ToastService.handledInline(); ToastService.error('Not fixed', (d && d.message) || 'Try again.');
        });
    };

    McMbrData.tiers(vm.club).then(function (t) { vm.tiers = t; vm.tierItems = M.tierItems(t); (vm.mine || []).concat(vm.theirs || []).forEach(words); });
    load();
}

/* ═════════════ INVITE ═════════════ */
app.controller('McInviteController', McInviteController);
McInviteController.$inject = ['$scope', '$state', '$window', '$timeout', 'McMbrData', 'McMbrModel', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McInviteController($scope, $state, $window, $timeout, McMbrData, McMbrModel, McClub, McRoles, McFmt, ToastService) {
    var vm = this, M = McMbrModel;
    vm.M = M;
    vm.F = McFmt;
    vm.club = McClub.id('admin');
    vm.f = { first: '', last: '', email: '', tier: 0, start: McFmt.today(), now: true, ins: false, mgr: false };
    vm.err = {};
    vm.twin = null;
    vm.twinOk = false;
    vm.note = null;
    function roles() { vm.canMgr = McRoles.is('manager', vm.club) || McRoles.is('super_admin', vm.club) || McRoles.is('staff', vm.club); }
    roles();
    McRoles.load(vm.club).then(roles);
    McMbrData.tiers(vm.club).then(function (t) { vm.tiers = t; vm.tierItems = M.tierItems(t); });
    vm.tier = function () { return M.tierOf(vm.tiers, vm.f.tier); };
    vm.free = function () { var t = vm.tier(); return !!t && (t.term === 'free' || !t.price); };
    vm.firstEnd = function () { var t = vm.tier(); return t && t.term !== 'free' && t.term !== 'once' ? M.expiry(t, vm.f.start) : null; };
    vm.name = function () { return String(vm.f.first || '').trim() || 'They'; };
    vm.clear = function (k) { delete vm.err[k]; if (k === 'email' || k === 'first' || k === 'last') { vm.twin = null; vm.twinOk = false; } vm.note = null; };
    vm.send = function () {
        var f = vm.f, err = {};
        if (!String(f.first || '').trim()) { err.first = 'Add their first name'; }
        if (!String(f.last || '').trim()) { err.last = 'Add their last name'; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email || '').trim())) { err.email = 'Add an email address, such as lucy.tran@example.com'; }
        if (!f.tier) { err.tier = 'Choose a membership'; }
        vm.err = err;
        if (Object.keys(err).length) { ToastService.warning('A few things to fill in first', ''); focus(Object.keys(err)[0]); return; }
        var body = { first_name: f.first.trim(), last_name: f.last.trim(), email: f.email.trim(), membership_id: f.tier, membership_start: f.start,
            payment_now: vm.free() || f.now ? 1 : 0, instructor: f.ins && vm.canMgr ? 1 : 0, is_manager: f.mgr && vm.canMgr ? 1 : 0 };
        if (!vm.free() && !f.now) { body.first_payment = f.start; }
        if (vm.twinOk) { body.different_person = 1; }
        vm.busy = true;
        McMbrData.invite(vm.club, body).then(function (d) {
            vm.busy = false;
            if (d && d.success) {
                ToastService.success(d.reoffered ? 'Invitation sent again to ' + body.email : 'Invitation sent to ' + body.email, 'They wait under Joining until they accept.');
                $state.go('dashboard.v2.mc_joining');
                return;
            }
            ToastService.handledInline();
            var e = d && d.error;
            if (e === 'TEMPORARY_MEMBER' && d.twin) { vm.twin = d.twin; vm.twin.byMail = d.twin.match === 'email'; ToastService.warning(d.twin.name + ' is already here as a temporary member', ''); $timeout(function () { var el = document.getElementById('tmp-twin'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } }); return; }
            if (e === 'VALIDATION_ERROR' && d.field) { var map = { first_name: 'first', last_name: 'last', email: 'email', membership_id: 'tier' }; vm.err[map[d.field] || d.field] = d.message; focus(map[d.field] || d.field); return; }
            if (e === 'FORBIDDEN' && (d.field === 'is_manager' || d.field === 'instructor')) { vm.f.mgr = false; vm.f.ins = false; vm.canMgr = false; vm.note = { tone: 'warn', t: 'Only an admin or a club super admin can invite someone as an instructor or an administrator. Invite them as a member; an admin can change that on their page later.' }; return; }
            if (e === 'ALREADY_MEMBER') { vm.err.email = (d.message || 'Already a member of the club') + '.'; focus('email'); return; }
            if (e === 'REQUEST_PENDING') { vm.note = { tone: 'info', t: (d.message || 'They have asked to join themselves.') + ' Accept them under Joining instead.', join: true }; return; }
            if (e === 'OFFER_ALREADY_ACCEPTED') { vm.note = { tone: 'info', t: (d.message || 'They accepted an earlier invitation.') + ' Finish it under Joining.', join: true }; return; }
            ToastService.error('Not sent', (d && d.message) || 'Try again.');
        });
    };
    function focus(k) { $timeout(function () { var el = document.getElementById('inv-' + k); if (el) { el.focus(); } }); }
    /* the same person twice (member-temp.js twinNote) */
    vm.twinUse = function () {
        var t = vm.twin;
        try { $window.sessionStorage.setItem('mbr_invite_prefill', JSON.stringify({ member_id: t.member_id, tier: vm.f.tier || 0, start: vm.f.start, email: t.real_email ? '' : String(vm.f.email || '').trim() })); } catch (e) { /* only a convenience */ }
        ToastService.success('Their record, with the membership you chose', 'Send the invitation from there.');
        $state.go('dashboard.v2.mc_member', { member_id: t.member_id, tab: null });
    };
    vm.twinNo = function () { vm.twin = null; vm.twinOk = true; ToastService.success('Kept as a new person', 'Press Send the invitation again.'); };
    vm.go = function (st) { $state.go(st); };
}

/* ═════════════ IMPORT — the built page (MemberImportController, js/controllers) on the v2 frame ═════════════
   The live controller runs on this page's scope (as the v2 sign-in runs LoginController); its three native <select>s are
   <mc-pick> here. Added: step 3 asks `POST …/twins` which rows are already temporary members of the club; those rows are
   invited INTO their record (`POST …/temp/{member_id}/invite`) instead of the import, so the bookings and flights on it
   stay theirs. */
app.controller('McImportController', McImportController);
McImportController.$inject = ['$scope', '$rootScope', '$controller', '$q', 'McMbrData', 'McMbrModel', 'McClub', 'McFmt', 'ToastService'];
function McImportController($scope, $rootScope, $controller, $q, McMbrData, McMbrModel, McClub, McFmt, ToastService) {
    var club = McClub.id('admin'), cu = ($rootScope.globals && $rootScope.globals.currentUser) || {};
    /* the import reads the club from current_club_admin: hand it the club this page works on (an Admin staff member has none) */
    var root = Object.create($rootScope);
    root.globals = { currentUser: angular.extend({}, cu, { current_club_admin: { id: club, title: McClub.title(club) || (cu.current_club_admin && cu.current_club_admin.title) || 'your club' } }) };
    var vm = $controller('MemberImportController', { $scope: $scope, $rootScope: root });
    vm.M = McMbrModel;
    vm.fieldItems = (vm.FIELDS || []).filter(function (f) { return f.k; }).map(function (f) { return { v: f.k, t: f.label }; });
    $scope.$watch(function () { return (vm.tiers || []).length; }, function () {
        vm.tierItems = (vm.tiers || []).map(function (t) { return { v: t.id, t: t.name, s: String(t.label || '').replace(t.name + ' · ', '') }; });
    });
    vm.stepNames = ['Choose the file', 'Match the columns', 'Check and send'];
    vm.twinTally = null;

    /* step 3: which rows are already temporary members */
    var toCheck = vm.toCheck;
    vm.toCheck = function () {
        toCheck();
        if (vm.step !== 3) { return; }
        var rows = vm.rows.filter(function (r) { return r.email || (r.first && r.last); });
        if (!rows.length) { return; }
        McMbrData.twins(club, rows.map(function (r) { return { email: r.email, first_name: r.first, last_name: r.last }; })).then(function (d) {
            if (!d || d.success === false || !angular.isArray(d.results)) { ToastService.handledInline(); return; }
            d.results.forEach(function (x, i) {
                var r = rows[typeof x.row === 'number' ? x.row : i];
                if (!r || !x.twin) { return; }
                r.twin = x.twin;
                if (!r.done && !(r.problems && r.problems.length)) {
                    r.done = { k: 'twin', tone: 'info', text: 'Temporary member', why: 'Already here as a temporary member: invited into that record, so their bookings and flights stay theirs.' };
                    r.st = r.done;
                }
            });
            vm.refresh();
        });
    };
    vm.can = function (r) { return r.st.k === 'ok'; };
    vm.isTwin = function (r) { return r.st && r.st.k === 'twin'; };
    /* sending: the temporary members first (into their record), then the import as built */
    var startImport = vm.startImport;
    vm.startImport = function () {
        var twins = vm.rows.filter(function (r) { return vm.isTwin(r) && r.on !== false; });
        if (!twins.length) { startImport(); return; }
        var t = { invited: 0, failed: 0 };
        vm.importing = { done: 0, total: twins.length };
        var chain = $q.when();
        twins.forEach(function (r) {
            chain = chain.then(function () {
                var body = { membership_id: r.tier, term_start: r.start };
                if (r.d && r.d.end) { body.membership_ends = r.d.end; }
                if (r.email && !r.twin.real_email) { body.email = r.email; }
                return McMbrData.tempInvite(club, r.twin.member_id, body).then(function (d) {
                    vm.importing.done++;
                    if (d && d.success) { t.invited++; r.done = { k: 'added', tone: 'good', text: 'Invited into their record' }; r.st = r.done; }
                    else { ToastService.handledInline(); t.failed++; r.done = { k: 'twin', tone: 'bad', text: 'Not sent', why: (d && d.message) || 'Not sent: try this person from their page.' }; r.st = r.done; }
                });
            });
        });
        chain.then(function () {
            vm.importing = null;
            vm.twinTally = t;
            vm.refresh();
            if (vm.rows.some(function (r) { return vm.can(r) && r.on; })) { startImport(); }
            else { vm.result = { invited: 0, again: 0, fresh: 0, existing: 0, failed: 0 }; vm.step = 4; }
        });
    };
    vm.sendCount = function () { return (vm.counts.send || 0); };
    return vm;
}
