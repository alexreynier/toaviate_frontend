/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Members, joining, invite, import, temporary members (Ops) · package `members` (wave 1), 20 Nov 2026.
   Design: mockups/manage-club/members.html (approved 16 Nov 2026; temporary members added 17–18 Nov, built as drawn)
   + member-temp.js, member-docs.js, member-aircraft.js, member-money.js, member-training.js.
   Contract: mockups/v2-build/manage-club/members-be.md (+ members-fix.md) — every read and write is a v2 route under
   /api/v1/manage_club/v2/members/{club}/…. Report: mockups/v2-build/manage-club/members-fe.md.

   Files (all registered beside the package's line in index.html):
     mc_members.js       states + maps, McMbrData (the API), McMbrModel (the mockup's words on the API's shapes),
                         McMembersController (the list, "Select several", invite several temporary members)
     mc_member.js        McMemberController — one member: Overview · Aircraft · Money · Flying & training, the temporary
                         member's page, the membership / dates / end dialogs, the e-mails card
     mc_member_docs.js   McMemberDocsController — the Documents workspace (queue + the scan + the decision)
     mc_joining.js       McJoiningController · McInviteController · McImportController (the built import page, v2 frame)
   Views views/v2/mc_members/, styles css/v2/mc-members.css (prefix mbr-). Every choice is <mc-pick> / <ta-date-picker>:
   no native <select>, no alert / confirm / prompt. Who may do what comes from the server's `can` on every read.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        /* final fix 12 (2 Dec 2026, owner: "yes all staff"): Accounting staff open the list and one member too (the server's
           MembersV2::READ_AREAS); on one member they get Overview, Money and Logbook (can.ops false hides the rest) */
        .state('dashboard.v2.mc_members', {
            url: '/manage_club/members?filter&q&tf',
            templateUrl: 'views/v2/mc_members/list.html',
            controller: 'McMembersController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', mcOpen: ['accounting'] }
        })
        .state('dashboard.v2.mc_member', {
            url: '/manage_club/edit_member/:member_id?tab&document_type&money',   // money=all: the Money tab's "Invoices and payments" view (final fix 11)
            templateUrl: 'views/v2/mc_members/member.html',
            controller: 'McMemberController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', mcOpen: ['accounting'] }
        })
        .state('dashboard.v2.mc_joining', {
            url: '/manage_club/member_requests',
            templateUrl: 'views/v2/mc_members/joining.html',
            controller: 'McJoiningController',
            controllerAs: 'vm',
            data: { mcArea: 'ops' }
        })
        .state('dashboard.v2.mc_invite', {
            url: '/manage_club/add_member',
            templateUrl: 'views/v2/mc_members/invite.html',
            controller: 'McInviteController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_import', {
            url: '/manage_club/import_members',
            templateUrl: 'views/v2/mc_members/import.html',
            controller: 'McImportController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.members', 'dashboard.v2.mc_members');
    DesignRoutesProvider.map('dashboard.manage_club.edit_member', 'dashboard.v2.mc_member');
    DesignRoutesProvider.map('dashboard.manage_club.edit_member.check_documents', 'dashboard.v2.mc_member');
    DesignRoutesProvider.map('dashboard.manage_club.member_requests', 'dashboard.v2.mc_joining');
    DesignRoutesProvider.map('dashboard.manage_club.add_member', 'dashboard.v2.mc_invite');
    DesignRoutesProvider.map('dashboard.manage_club.import_members', 'dashboard.v2.mc_import');
}]);

/* ═════════════ the club these pages work on, and the area they are drawn under (final fix 12, 2 Dec 2026) ═════════════
   The Ops club when the person holds Ops somewhere (or is ToAviate staff), else the club where they are Accounting staff
   (an Accounting-only person has no Ops club: McClub.id('ops') fell back to 0). The area: 'ops', or 'accounting' for someone
   who reaches the members pages through Accounting only (the page's zone tag and the tag menu say so). */
function mbrClub(McClub) {
    var c = McClub.id('ops');
    if (!McClub.staff() && !McClub.holds(c, 'ops')) { var a = McClub.id('accounting'); if (McClub.holds(a, 'accounting')) { c = a; } }
    return c;
}
function mbrArea(McClub, club) { return McClub.staff() || McClub.holds(club, 'ops') || !McClub.holds(club, 'accounting') ? 'ops' : 'accounting'; }

/* ═════════════ McMbrData — the package's API (members-be.md). Every call resolves, never rejects: the body, or
   { success: false, error, message } when the request failed. ═════════════ */
app.factory('McMbrData', McMbrData);
McMbrData.$inject = ['$http'];
function McMbrData($http) {
    function base(club) { return '/api/v1/manage_club/v2/members/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function id(x) { return +x || 0; }
    var tierCache = {};
    return {
        list: function (club, p) { return get(club, '/list', p); },
        needs: function (club) { return get(club, '/needs'); },
        prefs: function (club, hide) { return put(club, '/prefs', { hide_temp: hide ? 1 : 0 }); },
        bulk: function (club, ids, approved) { return post(club, '/bulk', { member_ids: ids, approved: approved ? 1 : 0 }); },
        member: function (club, m) { return get(club, '/member/' + id(m)); },
        save: function (club, m, body) { return put(club, '/member/' + id(m), body); },
        approve: function (club, m, on) { return post(club, '/member/' + id(m) + '/approve', { approved: on ? 1 : 0 }); },
        remind: function (club, m) { return post(club, '/member/' + id(m) + '/remind'); },
        endPreview: function (club, m, end) { return get(club, '/member/' + id(m) + '/end_preview', { end: end }); },
        end: function (club, m, body) { return post(club, '/member/' + id(m) + '/end', body); },
        checkFlight: function (club, m, body) { return post(club, '/member/' + id(m) + '/check_flight', body); },
        docs: function (club, m) { return get(club, '/documents/' + id(m)); },
        docCheck: function (club, m, body) { return post(club, '/documents/' + id(m) + '/check', body); },
        docQuery: function (club, m, body) { return post(club, '/documents/' + id(m) + '/query', body); },
        docWrite: function (club, m, body) { return post(club, '/documents/' + id(m) + '/write', body); },
        /* the scans just uploaded for a document being added ({images: [{temp_path}]}), to show beside its form */
        docStaged: function (club, m, body) { return post(club, '/documents/' + id(m) + '/staged', body); },
        aircraft: function (club, m) { return get(club, '/aircraft/' + id(m)); },
        saveAircraft: function (club, m, planes) { return put(club, '/aircraft/' + id(m), { planes: planes }); },
        money: function (club, m, filter) { return get(club, '/money/' + id(m), { filter: filter, limit: 20 }); },
        training: function (club, m) { return get(club, '/training/' + id(m)); },
        joining: function (club) { return get(club, '/joining'); },
        joinAccept: function (club, r) { return post(club, '/joining/' + id(r) + '/accept'); },
        joinCancel: function (club, r) { return post(club, '/joining/' + id(r) + '/cancel'); },
        joinResend: function (club, r) { return post(club, '/joining/' + id(r) + '/resend'); },
        joinUpdate: function (club, r, body) { return put(club, '/joining/' + id(r), body); },
        invite: function (club, body) { return post(club, '/invite', body); },
        twins: function (club, rows) { return post(club, '/twins', { rows: rows }); },
        tempSave: function (club, m, body) { return put(club, '/temp/' + id(m), body); },
        tempInvite: function (club, m, body) { return post(club, '/temp/' + id(m) + '/invite', body); },
        tempCancel: function (club, m) { return post(club, '/temp/' + id(m) + '/cancel'); },
        tempPreview: function (club, body) { return post(club, '/temp_preview', body); },
        tempInviteMany: function (club, body) { return post(club, '/temp_invite_many', body); },
        /* the money package's invoice read (a row opened in place), its PDF route, and the foundation's role grants */
        invoice: function (club, inv) { return $http.get('/api/v1/manage_club/v2/money/' + id(club) + '/invoices/' + id(inv)).then(ok, bad); },
        grant: function (club, body) { return $http.post('/api/v1/manage_club/v2/roles/' + id(club) + '/grant', body).then(ok, bad); },
        revoke: function (club, body) { return $http.post('/api/v1/manage_club/v2/roles/' + id(club) + '/revoke', body).then(ok, bad); },
        packages: function (user, club) { return $http.get('/api/v1/member_packages/member/' + id(user) + '/' + id(club)).then(ok, bad); },
        /* a medical's decrypted scans, opened FOR the club (?club_id=: the decrypt is logged in the club's medical access log) */
        medicalScan: function (club, doc) { return $http.get('/api/v1/medicals/' + id(doc) + '?sd=1&club_id=' + id(club)).then(ok, bad); },
        /* the club's membership types (the TIER id is memberships.id = membership_id; `id` is the version) */
        tiers: function (club) {
            if (!tierCache[club]) {
                tierCache[club] = $http.get('/api/v1/memberships/club/' + id(club)).then(function (res) {
                    var list = angular.isArray(res && res.data) ? res.data : [];
                    return list.map(function (t) {
                        return { id: +t.membership_id, name: t.membership_name || 'Membership', term: t.payment_term || 'free', price: parseFloat(t.price) || 0,
                            currency: t.currency || '', passenger_only: +t.passenger_only === 1, is_admin: +t.is_admin === 1 };
                    }).filter(function (t) { return t.id > 0; });
                }, function () { delete tierCache[club]; return []; });
            }
            return tierCache[club];
        }
    };
}

/* ═════════════ McMbrModel — the mockup's words (members.html mState / tierLine / roles, member-temp.js) on the API ═════════════ */
app.factory('McMbrModel', McMbrModel);
McMbrModel.$inject = ['McFmt', '$state'];
function McMbrModel(McFmt, $state) {
    var TERM = { free: ['Free', ''], daily: ['Daily', 'a day'], monthly: ['Monthly', 'a month'], quarterly: ['Quarterly', 'a quarter'], annually: ['Yearly', 'a year'], once: ['One-off', 'once, for life'] };
    var STATUS_IC = { temp: 'fa-user-tag', temp_invited: 'fa-envelope', ended: 'fa-flag-checkered', failed: 'fa-times-circle', unapproved: 'fa-user-clock',
        noend: 'fa-calendar-times', renews: 'fa-sync-alt', ending: 'fa-hourglass-half', ok: 'fa-check' };
    var SRC = {
        bookedscheduler: { t: 'BookedScheduler', ic: 'fa-calendar-alt', how: 'Made when the club’s BookedScheduler bookings were brought in, so each booking had someone to belong to.' },
        training_import: { t: 'Training records import', ic: 'fa-file-import', how: 'Made on Training → Missing students, so flights from the workbook had a student.' },
        manual: { t: 'Added by hand', ic: 'fa-user-plus', how: 'Made in BookedScheduler sync, to give one of two people who share a BookedScheduler sign-in a record of their own.' }
    };
    var DOCK = { poid: ['Proof of ID', 'fa-id-card'], medical: ['Medical', 'fa-heartbeat'], licence: ['Licence', 'fa-id-badge'], differences: ['Differences training', 'fa-exchange-alt'],
        membership: ['A valid membership', 'fa-id-card'], nok: ['Next of kin', 'fa-user-friends'], pay: ['A payment method', 'fa-credit-card'] };
    /* the needs strip: the API's rows carry the words; the second line and the button word are the mockup's */
    var NEED_WORDS = {
        'members:asked': ['They asked to join', 'Answer'], 'members:unapproved': ['New members wait for you to approve them', 'Review'],
        'members:failed': ['A bank refused a direct debit', 'See'], 'members:noend': ['They never renew and never end', 'Fix'],
        'members:temp_soon': ['They can’t see them until they have their own account', 'Invite']
    };
    var m = {
        TERM: TERM, SRC: SRC, DOCK: DOCK, tierPrice: tierPrice, tierItems: tierItems, tierOf: tierOf, expiry: expiry, statusOf: statusOf,
        tierLine: tierLine, roles: roles, hist: hist, src: src, needItem: needItem, first: first, name: name, lc: lc, isStaff: isStaff,
        docName: docName, docIc: docIc, go: go, farEnd: farEnd, noEnd: noEnd, endTxt: endTxt
    };
    return m;

    /* "No end date" (E7, owner 22 Nov 2026): a free, lifetime or staff membership is stored with an end about 100 years
       ahead (start + 100 years, 2120-01-01, 2099-12-31). An end FAR_YEARS or more after today is that stand-in, printed
       "No end date" everywhere in v2. The stored date is never rewritten. The server's twin: MembershipLive::far_future. */
    function farEnd(d) { var s = McFmt.ymd(d); return !!s && s >= McFmt.addMonths(McFmt.today(), 12 * 25); }
    function noEnd(d) { return !McFmt.ymd(d) || farEnd(d); }
    function endTxt(d) { return noEnd(d) ? 'No end date' : McFmt.date(d); }

    function tierPrice(t) { return !t ? '' : t.term === 'free' || !t.price ? 'Free' : McFmt.money(t.price, t.currency || undefined) + ' ' + (TERM[t.term] || ['', ''])[1]; }
    /* the membership types for <mc-pick>: name, price and term under it (all = with the passenger membership: only "Change membership") */
    function tierItems(tiers, all) {
        return (tiers || []).filter(function (t) { return all || !t.passenger_only; }).map(function (t) {
            return { v: t.id, t: t.name, s: tierPrice(t) + (t.passenger_only ? ' · can’t book aircraft' : ''),
                ic: t.passenger_only ? 'fa-user-friends' : t.is_admin ? 'fa-user-tie' : t.term === 'once' ? 'fa-infinity' : 'fa-id-card' };
        });
    }
    function tierOf(tiers, id) { id = +id || 0; return (tiers || []).filter(function (t) { return t.id === id; })[0] || null; }
    /* when one period of the type ends, from a start (member-temp.js expiry) */
    function expiry(t, start) {
        if (!t || !start) { return null; }
        return t.term === 'monthly' ? McFmt.addMonths(start, 1) : t.term === 'quarterly' ? McFmt.addMonths(start, 3)
            : t.term === 'annually' ? McFmt.addMonths(start, 12) : t.term === 'daily' ? McFmt.addDays(start, 1) : null;
    }
    /* ONE status per member, in the API's words, with the mockup's icon */
    function statusOf(row) {
        var s = (row && row.status) || { k: 'ok', tone: 'good', label: 'Can book' }, label = s.label;
        if (s.k === 'ended' && s.date && !/\d/.test(label || '')) { label = 'Ended ' + McFmt.date(s.date); }
        return { k: s.k, tone: s.tone === 'info' && s.k === 'temp_invited' ? 'pend' : (s.tone || 'muted'), label: label, ic: STATUS_IC[s.k] || 'fa-circle' };
    }
    function first(r) { return (r && (r.first_name || String(r.name || '').split(' ')[0])) || 'them'; }
    function name(r) { return r ? ((r.first_name || '') + ' ' + (r.last_name || '')).trim() || r.name || '' : ''; }
    function lc(t) { return t === 'Proof of ID' ? 'proof of ID' : String(t || '').toLowerCase(); }
    function isStaff(r) { var x = (r && r.roles) || {}; return !!(x.manager || x.instructor || x.super_admin); }
    function docName(k) { return (DOCK[k] || [k])[0]; }
    function docIc(k) { return (DOCK[k] || ['', 'fa-file-alt'])[1]; }
    function hist(t) {
        if (!t) { return ''; }
        var p = [];
        if (+t.bookings) { p.push(McFmt.plural(+t.bookings, 'booking')); }
        if (+t.flights) { p.push(McFmt.plural(+t.flights, 'flight')); }
        if (+t.records) { p.push(McFmt.plural(+t.records, 'training record')); }
        return p.length ? p.join(' · ') : 'Nothing on this record yet';
    }
    function src(t) { return SRC[(t && t.source) || ''] || SRC.manual; }
    /* the Membership column: the type and its dates, or (a temporary member) what they were offered / what is on the record */
    function tierLine(row, tiers) {
        if (row.temporary && row.temp) {
            var inv = row.temp.invitation, ti = inv && inv.membership ? tierOf(tiers, inv.membership.id) : null;
            if (inv) { return { name: ti ? ti.name : 'Invited', dates: 'Offered · invited ' + McFmt.date(inv.sent_at) }; }
            return { name: 'No membership yet', dates: hist(row.temp) };
        }
        var t = row.tier || {}, nm = t.name || (row.roles && row.roles.pax ? 'Passenger' : 'Membership');
        var st = McFmt.date(row.membership_start);
        return { name: nm, dates: noEnd(row.membership_ends) ? (st ? st + ' · no end date' : 'No end date') : (st ? st + ' to ' : 'To ') + McFmt.date(row.membership_ends) };
    }
    function roles(row) {
        var x = (row && row.roles) || {}, r = [];
        if (x.super_admin) { r.push({ ic: 'fa-crown', t: 'Super admin' }); }
        if (x.manager) { r.push({ ic: 'fa-user-shield', t: 'Admin' }); }
        if (x.instructor) { r.push({ ic: 'fa-chalkboard-teacher', t: 'Instructor' }); }
        /* the staff roles a super admin gives (the Staff chip counts them, owner 21 Nov 2026 Q6): said on the row too */
        var g = (row && row.grants) || [];
        if (!x.manager && !x.super_admin) {
            if (g.indexOf('ops') > -1) { r.push({ ic: 'fa-concierge-bell', t: 'Ops staff' }); }
            if (g.indexOf('accounting') > -1) { r.push({ ic: 'fa-calculator', t: 'Accounting staff' }); }
        }
        return r;
    }
    function needItem(n) {
        var w = NEED_WORDS[n.id] || ['', 'Open'];
        return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: n.text, s: n.sub || w[0], go: w[1], state: n.page_state, params: n.params || {}, id: n.id };
    }
    function go(name, params) { if ($state.get(name)) { $state.go(name, params || {}); return true; } return false; }
}

/* ═════════════ the list (members.html vMembers) + invite several temporary members (member-temp.js manyDlg) ═════════════ */
app.controller('McMembersController', McMembersController);
McMembersController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', 'McMbrData', 'McMbrModel', 'McClub', 'McFmt', 'ToastService'];
function McMembersController($scope, $state, $stateParams, $timeout, $q, McMbrData, McMbrModel, McClub, McFmt, ToastService) {
    var vm = this, M = McMbrModel, PER = 50, FILTERS = ['all', 'attn', 'unapproved', 'ending', 'staff', 'pax', 'ended', 'temp'], TFS = ['all', 'soon', 'invited', 'noemail'];
    vm.M = M;
    vm.club = mbrClub(McClub);
    vm.area = mbrArea(McClub, vm.club);
    vm.clubTitle = String(McClub.title(vm.club) || 'your club').trim();
    /* role holders (Ops / Admin / Accounting staff) have no club row in memory: the title comes with McClub.load() */
    McClub.load().then(function () { var t = String(McClub.title(vm.club) || '').trim(); if (t) { vm.clubTitle = t; } });
    vm.filter = FILTERS.indexOf($stateParams.filter) > -1 ? $stateParams.filter : 'all';
    vm.tf = TFS.indexOf($stateParams.tf) > -1 ? $stateParams.tf : 'all';
    vm.q = $stateParams.q || '';
    vm.loading = true;
    vm.err = null;
    vm.d = null;
    vm.rows = [];
    vm.tiers = [];
    vm.sel = false;
    vm.pick = {};
    vm.confirm = null;
    vm.needs = undefined;
    vm.asked = 0;
    vm.hideTemp = null;       // null = the person's saved choice (the server's)
    vm.many = null;
    vm.busy = {};

    vm.who = [
        // one admin tier (owner, 21 Nov 2026): admins = the Administrator switch; the staff roles are Ops and Accounting staff
        ['manager', '<b>See every member</b> of their own club, invite and import people, answer requests, approve members to book, change a membership and its dates, permissions and aircraft access, add credit, make someone an admin or an instructor.'],
        ['superadmin', 'Everything an admin can, plus: <b>change another super admin</b> and make or remove a super admin, and give or take away the Ops staff and Accounting staff roles.', 'part'],
        ['ops', '<b>See every member</b> and who is joining, and take payments. Changing a member, checking their documents, approving them, inviting and importing is for admins and super admins.', 'part'],
        // final fix 12 (owner, 2 Dec 2026: "yes all staff")
        ['accounts', '<b>See every member</b>, their money and the flights they fly here, and take payments. Their documents, aircraft and training records, and changing a member, are for others.', 'part'],
        ['instructor', 'Can’t open this page. They find students in the Instructor Dashboard and get a name-and-email picker when booking.', 'no'],
        ['member', 'See only their own membership, in My Account.', 'no'],
        ['staff', 'ToAviate staff can do everything here, and are the only ones who can switch off all of a member’s emails at once.', 'part']
    ];
    vm.hubTabs = [{ k: 'members', ic: 'fa-users', t: 'Members' }, { k: 'joining', ic: 'fa-user-plus', t: 'Joining', st: 'dashboard.manage_club.member_requests' },
        { k: 'instructors', ic: 'fa-chalkboard-teacher', t: 'Instructors', st: 'dashboard.manage_instructor_bookings' }];
    vm.hub = function (t) { if (t.st) { $state.go(t.st); } };
    /* Joining and Instructors are the Ops area's pages: not drawn for Accounting staff (the list's can.ops, final fix 12) */
    vm.hubShown = function (t) { return t.k === 'members' || (vm.area === 'ops' && !(vm.d && vm.d.can && vm.d.can.ops === false)); };
    vm.chips = [['all', 'All'], ['attn', 'Needs you'], ['unapproved', 'Can’t book yet'], ['ending', 'Renewing or ending soon'], ['staff', 'Staff'], ['pax', 'Passengers'], ['ended', 'Ended'], ['temp', 'Temporary']];
    vm.tfChips = [['all', 'All temporary', 'total'], ['soon', 'Bookings coming up', 'soon'], ['invited', 'Invited', 'invited'], ['noemail', 'No email yet', 'noemail']];

    function sync() {
        $state.go('.', { filter: vm.filter === 'all' ? null : vm.filter, tf: vm.filter === 'temp' && vm.tf !== 'all' ? vm.tf : null, q: vm.q || null }, { notify: false, location: 'replace' });
    }
    function refusal(d) {
        var e = (d && d.error) || 'REQUEST_FAILED', lock = e === 'FORBIDDEN' || e === 'NOT_A_MEMBER';
        return { icon: lock ? 'fa-lock' : 'fa-exclamation-triangle', title: lock ? 'Not one of your pages' : e === 'NOT_FOUND' ? 'Club not found' : 'The members could not be loaded',
            text: (d && typeof d.message === 'string' && d.message) || 'Something went wrong on our side.', retry: !lock };
    }
    var seq = 0;
    function params(page) {
        var p = { filter: vm.filter, page: page || 1, per_page: PER };
        if (vm.filter === 'temp') { p.tf = vm.tf; }
        if (vm.q) { p.q = vm.q; }
        if (vm.hideTemp !== null) { p.hide_temp = vm.hideTemp ? 1 : 0; }
        return p;
    }
    /* load page 1 (again); `keep` = as many rows as are on screen now (after a change, the list stays as long) */
    function load(keep) {
        var my = ++seq, p = params(1);
        if (keep && vm.rows.length > PER) { p.per_page = Math.min(200, vm.rows.length); }
        vm.paging = true;
        return McMbrData.list(vm.club, p).then(function (d) {
            if (my !== seq) { return; }
            vm.loading = false; vm.paging = false;
            if (!d || d.success === false) { vm.err = refusal(d); return; }
            vm.err = null;
            vm.d = d;
            vm.page = 1;
            vm.perPage = p.per_page;
            if (vm.hideTemp === null) { vm.hideTemp = !!d.hide_temp; }
            vm.rows = (d.rows || []).map(decorate);
            prune();
        });
    }
    vm.more = function () {
        if (!vm.d || !vm.d.has_more || vm.paging) { return; }
        var my = seq, next = Math.floor(vm.rows.length / PER) + 1, p = params(next);
        if (vm.rows.length % PER) { p.per_page = PER; }
        vm.paging = true;
        McMbrData.list(vm.club, p).then(function (d) {
            vm.paging = false;
            if (my !== seq || !d || d.success === false) { if (d && d.success === false) { ToastService.error('Not loaded', d.message || 'The next members could not be loaded.'); } return; }
            var have = {};
            vm.rows.forEach(function (r) { have[r.member_id] = 1; });
            (d.rows || []).forEach(function (r) { if (!have[r.member_id]) { vm.rows.push(decorate(r)); } });
            vm.d.has_more = d.has_more;
        });
    };
    function decorate(r) {
        r._st = M.statusOf(r);
        r._name = M.name(r);
        r._roles = M.roles(r);
        r._mail = r.temporary ? (r.real_email || (r.temp && r.temp.real_email) || '') : (r.email || '');
        r._src = r.temporary ? M.src(r.temp) : null;
        r._ended = r._st.k === 'ended';
        r._lead = r.roles && r.roles.instructor ? { code: initials(r), c: '' } : null;
        relabel(r);
        return r;
    }
    function relabel(r) { r._line = M.tierLine(r, vm.tiers); }
    function initials(r) { return ((r.first_name || '').charAt(0) + (r.last_name || '').charAt(0)).toUpperCase(); }
    function prune() { var keep = {}; vm.rows.forEach(function (r) { if (vm.pick[r.member_id]) { keep[r.member_id] = true; } }); vm.pick = keep; }

    vm.count = function (k) { if (!vm.d) { return 0; } return k === 'all' ? vm.allCount() : (+((vm.d.counts || {})[k]) || 0); };
    /* "All" = the club's current members, less the temporary ones when they are hidden (the server's counts follow hide_temp) */
    vm.allCount = function () { return vm.d ? +((vm.d.counts || {}).all) || 0 : 0; };
    vm.chipShown = function (c) { return c[0] === 'all' || c[0] === vm.filter || vm.count(c[0]) > 0; };
    vm.tfCount = function (c) { return vm.d ? +((vm.d.temp_counts || {})[c[2]]) || 0 : 0; };
    vm.tempTotal = function () { return vm.d ? +((vm.d.temp_counts || {}).total) || 0 : 0; };
    vm.barSub = function () {
        if (!vm.d) { return 'Everyone who belongs to ' + vm.clubTitle; }
        var tot = vm.allCount(), tt = vm.tempTotal();
        if ((+vm.d.club_total || tot) <= 4) { return 'Everyone who belongs to ' + vm.clubTitle; }
        return nf(tot) + ' current members of ' + vm.clubTitle + (tt ? (vm.hideTemp ? ' · ' + nf(tt) + ' temporary hidden' : ', ' + nf(tt) + ' of them temporary') : '');
    };
    function nf(x) { return (+x || 0).toLocaleString('en-GB'); }
    vm.nf = nf;
    vm.countLine = function () {
        if (!vm.d) { return ''; }
        if (vm.q || vm.filter !== 'all') { return McFmt.plural(+vm.d.total || 0, 'match', 'matches') + (vm.d.has_more ? ' · ' + nf(vm.rows.length) + ' loaded' : ''); }
        return 'Showing ' + nf(vm.rows.length) + ' of ' + nf(vm.d.total);
    };
    vm.pinned = function () { return vm.filter === 'all' && !vm.q && vm.d ? Math.min(+vm.d.pinned || 0, vm.rows.length) : 0; };
    vm.canWrite = function () { return !!(vm.d && vm.d.can && vm.d.can.write); };
    vm.canEdit = function (r) { return vm.canWrite() && (!(r.roles && r.roles.super_admin) || !!(vm.d.can && vm.d.can.super)); };
    vm.approveReady = function (r) { return r._st.k === 'unapproved' && r.ready && r.ready.all_done && vm.canEdit(r) && !r.temporary; };

    /* ── filters, search ── */
    vm.setFilter = function (f) {
        if (vm.filter === f && f !== 'temp') { return; }
        vm.filter = f; vm.tf = 'all'; vm.confirm = null;
        sync(); vm.loading = !vm.rows.length; load();
    };
    vm.setTf = function (tf) { vm.tf = tf; sync(); load(); };
    var qTimer = null;
    vm.search = function () {
        if (qTimer) { $timeout.cancel(qTimer); }
        qTimer = $timeout(function () { sync(); load(); }, 300);
    };
    vm.toggleHide = function () {
        var on = !vm.hideTemp;
        vm.hideTemp = on;
        if (on && vm.filter === 'temp') { vm.filter = 'all'; sync(); }
        load();
        McMbrData.prefs(vm.club, on).then(function (d) {
            if (d && d.success) { ToastService.success(on ? 'Temporary members hidden' : 'Temporary members shown', on ? 'This is remembered for you.' : ''); }
            else { ToastService.handledInline(); ToastService.success(on ? 'Temporary members hidden' : 'Temporary members shown', 'For now: your choice could not be remembered.'); }
        });
    };

    /* ── Needs you ── */
    function loadNeeds() {
        McMbrData.needs(vm.club).then(function (d) {
            if (!d || d.success === false) { vm.needs = undefined; return; }
            vm.needs = (d.needs || []).map(M.needItem);
            var a = (d.needs || []).filter(function (n) { return n.id === 'members:asked'; })[0];
            vm.asked = a ? +a.count || 0 : 0;
        });
    }
    vm.needGo = function (item) {
        if (item.state === 'dashboard.v2.mc_members') {
            vm.filter = (item.params && item.params.filter) || 'all';
            vm.tf = (item.params && item.params.tf) || 'all';
            if (vm.filter === 'temp') { vm.hideTemp = false; }
            sync(); load();
            return;
        }
        if (item.state) { $state.go(item.state, item.params || {}); }
    };

    /* ── one member ── */
    vm.open = function (r) {
        if (vm.sel) { vm.toggle(r); return; }
        $state.go('dashboard.v2.mc_member', { member_id: r.member_id, tab: null, document_type: null });
    };
    vm.approve = function (r, $event) {
        if ($event) { $event.stopPropagation(); }
        vm.busy[r.member_id] = true;
        McMbrData.approve(vm.club, r.member_id, 1).then(function (d) {
            vm.busy[r.member_id] = false;
            if (d && d.success) { ToastService.success(r._name + ' can book now', ''); load(true); loadNeeds(); return; }
            ToastService.handledInline();
            ToastService.error('Not approved', (d && d.message) || 'Try again.');
        });
    };

    /* ── select several ── */
    vm.selMode = function () { vm.sel = !vm.sel; vm.pick = {}; vm.confirm = null; };
    vm.toggle = function (r) { if (r._ended) { return; } if (vm.pick[r.member_id]) { delete vm.pick[r.member_id]; } else { vm.pick[r.member_id] = true; } vm.confirm = null; };
    vm.pickAll = function () { vm.rows.forEach(function (r) { if (!r._ended) { vm.pick[r.member_id] = true; } }); };
    vm.picked = function () { return vm.rows.filter(function (r) { return vm.pick[r.member_id]; }); };
    vm.pickedTemp = function () { return vm.picked().filter(function (r) { return r.temporary; }); };
    vm.bulk = function (on) {
        var ids = vm.picked().filter(function (r) { return !r.temporary; }).map(function (r) { return r.member_id; });
        if (!ids.length) { return; }
        McMbrData.bulk(vm.club, ids, on).then(function (d) {
            vm.confirm = null;
            if (!d || d.success === false) { ToastService.handledInline(); ToastService.error('Nothing changed', (d && d.message) || 'Try again.'); return; }
            var n = +d.done || 0, no = +d.refused || 0;
            ToastService.success(on ? McFmt.plural(n, 'member') + ' approved to book' : 'Bookings stopped for ' + McFmt.plural(n, 'member'),
                no ? McFmt.plural(no, 'member') + ' could not be changed (a super admin, or no longer here).' : '');
            vm.pick = {}; vm.sel = false;
            load(true); loadNeeds();
        });
    };

    /* ═════════ invite several temporary members (member-temp.js manyDlg): who is reached, one membership, the runway, the result ═════════ */
    vm.manyOpen = function (all) {
        var ids = all ? [] : vm.pickedTemp().map(function (r) { return r.member_id; });
        if (!all && !ids.length) { return; }
        vm.many = { all: !!all, ids: ids, tier: 0, start: McFmt.today(), end: null, endOwn: false, pay: null, stage: 'loading', err: false, step: 0, prev: null, res: null };
        var body = all ? { all: 1 } : { member_ids: ids };
        McMbrData.tempPreview(vm.club, body).then(function (d) {
            if (!vm.many) { return; }
            if (!d || d.success === false) { ToastService.handledInline(); vm.many.stage = 'error'; vm.many.why = (d && d.message) || 'Who would be invited could not be worked out.'; return; }
            vm.many.prev = d;
            vm.many.eff = vm.manyEffects();
            vm.many.stage = 'form';
        });
    };
    vm.manyTier = function () { var mn = vm.many; return mn ? M.tierOf(vm.tiers, mn.tier) : null; };
    vm.manyEnds = function () { var mn = vm.many; if (!mn) { return null; } return mn.endOwn ? mn.end : M.expiry(vm.manyTier(), mn.start); };
    vm.manyPriced = function () { var t = vm.manyTier(); return !!(t && t.term !== 'free' && t.price); };
    function paidUp(end) { return !!end && end > McFmt.today(); }
    vm.manyPays = function () { var mn = vm.many; return !mn ? false : mn.pay === null ? !paidUp(vm.manyEnds()) : mn.pay; };
    vm.payHint = function (pays, end) {
        var up = paidUp(end);
        return pays ? (up ? 'They are asked to pay when they join, although the membership runs to ' + McFmt.date(end) + '.' : 'The period has ended, so the new one is paid for when they join.')
            : (up ? 'Paid up to ' + McFmt.date(end) + ': nothing is asked for now. They can skip adding a payment method, and are reminded before it renews.' : 'The period has ended, but nothing is asked for when they join.');
    };
    vm.manyTierChanged = function () { if (vm.many) { vm.many.err = false; vm.many.endOwn = false; } };
    vm.manyEndPicked = function () { if (vm.many) { vm.many.endOwn = true; } };
    vm.manyEndAuto = function () { if (vm.many) { vm.many.endOwn = false; vm.many.end = null; } };
    vm.manyEffects = function () {
        var p = vm.many && vm.many.prev, c = (p && p.counts) || {}, w = c.why || {}, out = [];
        out.push(['fa-paper-plane', 'ok', '<b>' + esc(peopleWord(+c.reach || 0)) + ' will be invited.</b> Each record becomes that person’s own account when they accept.']);
        if (+w.no_email) { out.push(['fa-at', 'careful', '<b>' + nf(w.no_email) + ' left out: no email.</b> Add it on their page, then invite them.']); }
        if (+w.has_account) { out.push(['fa-code-branch', 'careful', '<b>' + nf(w.has_account) + ' left out: the email already has a ToAviate account.</b> Invite those one at a time, because their records are merged.']); }
        if (+w.invited) { out.push(['fa-envelope', 'quiet', '<b>' + nf(w.invited) + ' left out: already invited.</b> Send theirs again from their page or from Joining.']); }
        return out;
    };
    function doneEffects(out) {
        var e = [['fa-check', 'ok', '<b>' + esc(peopleWord(out.invited)) + ' invited.</b> Each record becomes that person’s own account when they accept.']];
        if (out.left_out) { e.push(['fa-user-tag', 'careful', '<b>' + nf(out.left_out) + ' left out</b> (no email, an account of their own, or already invited). They stay under Temporary.']); }
        if (out.failed) { e.push(['fa-times-circle', 'no', '<b>' + nf(out.failed) + ' not sent.</b> Try them again from their page.']); }
        return e;
    }
    vm.manyTitle = function () {
        var mn = vm.many; if (!mn) { return ''; }
        if (mn.stage === 'send') { return 'Sending ' + vm.invWord(+((mn.prev && mn.prev.counts && mn.prev.counts.reach) || 0)); }
        if (mn.stage === 'done') { return vm.invWord(+mn.res.invited || 0) + ' sent'; }
        return mn.all ? 'Invite every temporary member' : 'Invite ' + McFmt.plural(mn.ids.length, 'temporary member');
    };
    function peopleWord(n) { return n === 1 ? '1 person' : nf(n) + ' people'; }
    vm.peopleWord = peopleWord;
    vm.invWord = function (n) { return n === 1 ? '1 invitation' : nf(n) + ' invitations'; };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    vm.manySteps = ['Checking each person', 'Sending the invitations', 'Listing them under Joining'];
    vm.manySend = function () {
        var mn = vm.many;
        if (!mn || mn.stage !== 'form') { return; }
        if (!mn.tier) { mn.err = true; return; }
        var reach = ((mn.prev && mn.prev.reach) || []).map(function (x) { return x.member_id; });
        if (!reach.length) { return; }
        mn.stage = 'send'; mn.step = 0;
        var size = (mn.prev && +mn.prev.batch_size) || 50, i = 0, out = { invited: 0, failed: 0, left_out: 0, results: [] };
        var body = { membership_id: mn.tier, term_start: mn.start, require_payment: vm.manyPriced() && vm.manyPays() ? 1 : 0 };
        var end = vm.manyEnds(); if (end) { body.membership_ends = end; }
        $timeout(function () { if (vm.many === mn) { mn.step = 1; } }, 500);
        function next() {
            if (vm.many !== mn) { return; }
            if (i >= reach.length) { mn.step = 2; $timeout(function () { if (vm.many === mn) { mn.step = 3; mn.res = out; mn.done = doneEffects(out); mn.stage = 'done'; load(true); loadNeeds(); } }, 600); return; }
            var ids = reach.slice(i, i + size); i += size;
            McMbrData.tempInviteMany(vm.club, angular.extend({ member_ids: ids }, body)).then(function (d) {
                if (!d || d.success === false) {
                    ToastService.handledInline();
                    ids.forEach(function (id) { out.failed++; out.results.push({ member_id: id, outcome: 'failed', message: (d && d.message) || 'Not sent.' }); });
                } else {
                    out.invited += +d.invited || 0; out.failed += +d.failed || 0; out.left_out += +d.left_out || 0;
                    out.results = out.results.concat(d.results || []);
                }
                next();
            });
        }
        next();
    };
    vm.manyRes = function (r) {
        if (r.outcome === 'invited') { return ['mc-ok', 'fa-check', 'Invited' + (r.email ? ' at ' + r.email : '')]; }
        if (r.outcome === 'left_out') { return r.why === 'no_email' ? ['mc-careful', 'fa-at', 'No email on the record'] : r.why === 'has_account' ? ['mc-careful', 'fa-code-branch', 'The email already has an account'] : ['mc-quiet', 'fa-envelope', 'Already invited']; }
        return ['mc-no', 'fa-times-circle', r.message || 'Not sent'];
    };
    vm.manyClose = function () { if (vm.many && vm.many.stage === 'send') { return; } if (vm.many && vm.many.stage === 'done') { vm.pick = {}; vm.sel = false; } vm.many = null; };
    vm.scrim = function ($event, fn) { if ($event.target === $event.currentTarget) { fn(); } };
    function key(e) { if ((e.key === 'Escape' || e.keyCode === 27) && vm.many) { $scope.$apply(vm.manyClose); } }
    document.addEventListener('keydown', key);
    $scope.$on('$destroy', function () { document.removeEventListener('keydown', key); });

    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    vm.go = function (st) { $state.go(st); };

    /* ── start ── */
    McMbrData.tiers(vm.club).then(function (t) { vm.tiers = t; vm.tierList = M.tierItems(t); vm.rows.forEach(relabel); });
    load();
    loadNeeds();
}
