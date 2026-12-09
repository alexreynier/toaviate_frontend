/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members — ONE MEMBER (dashboard.v2.mc_member, /manage_club/edit_member/:member_id?tab&document_type).
   Design: mockups/manage-club/members.html vMember (Overview, the "before they can book" rail, the membership / dates /
   end dialogs, the e-mails card), member-aircraft.js (Aircraft), member-money.js (Money: the account, how they pay,
   invoices that open in place; Take payment / the card machine are the shared McPay), member-training.js (Flying &
   training), member-temp.js page() (a temporary member: who this is, what is on the record, where it came from, the
   invitation that gives them their own account). The Documents tab is McMemberDocsController (mc_member_docs.js), a
   child of this page. Views views/v2/mc_members/member.html + _overview / _temp / _aircraft / _money / _training /
   _docs / _dialogs. Who may do what: the read's `can` (members-be.md "Who may do what").
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.controller('McMemberController', McMemberController);
McMemberController.$inject = ['$scope', '$rootScope', '$http', '$state', '$stateParams', '$timeout', '$q', '$window', 'McMbrData', 'McMbrModel', 'McClub', 'McFmt', 'McFleet', 'McPay', 'McPayData', 'EmailLogService', 'ToastService', 'McCreditOff', 'McMoneyData', 'McMbrStatement', 'McMbrLogbook'];
function McMemberController($scope, $rootScope, $http, $state, $stateParams, $timeout, $q, $window, McMbrData, McMbrModel, McClub, McFmt, McFleet, McPay, McPayData, EmailLogService, ToastService, McCreditOff, McMoneyData, McMbrStatement, McMbrLogbook) {
    var vm = this, M = McMbrModel, TABS = ['overview', 'docs', 'access', 'money', 'activity', 'logbook'];
    var DOC_TYPES = { poids: 'poid', poid: 'poid', medicals: 'medical', medical: 'medical', licences: 'licence', licence: 'licence', differences: 'differences' };
    vm.M = M;
    vm.F = McFmt;
    vm.club = mbrClub(McClub);            // the Ops club, else the Accounting club (final fix 12; mc_members.js)
    vm.area = mbrArea(McClub, vm.club);   // the hero's zone tag: Accounting for someone who holds only that area
    vm.clubTitle = String(McClub.title(vm.club) || 'your club').trim();
    McClub.load().then(function () { var t = String(McClub.title(vm.club) || '').trim(); if (t) { vm.clubTitle = t; } });
    vm.mid = +$stateParams.member_id || 0;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : ($stateParams.document_type ? 'docs' : 'overview');
    vm.docFocus = DOC_TYPES[$stateParams.document_type] || null;
    vm.loading = true;
    vm.err = null;
    vm.d = null;
    vm.m = null;
    vm.tiers = [];
    vm.confirm = null;
    vm.dlg = null;
    vm.busy = {};
    vm.roleErr = false;
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    vm.phone = !!(mq && mq.matches);
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); }); }
    if (mq) { if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    function refusal(d) {
        var e = (d && d.error) || 'REQUEST_FAILED', lock = e === 'FORBIDDEN' || e === 'NOT_A_MEMBER';
        return { icon: lock ? 'fa-lock' : e === 'NOT_FOUND' ? 'fa-user-slash' : 'fa-exclamation-triangle',
            title: lock ? 'Not one of your pages' : e === 'NOT_FOUND' ? 'Not a member of ' + vm.clubTitle : 'This member could not be loaded',
            text: (d && typeof d.message === 'string' && d.message) || (e === 'NOT_FOUND' ? 'They may belong to another club, or the link is out of date.' : 'Something went wrong on our side.'), retry: !lock && e !== 'NOT_FOUND' };
    }
    function sync() { $state.go('.', { tab: vm.tab === 'overview' ? null : vm.tab, document_type: null }, { notify: false, location: 'replace' }); }

    /* ── the read ── */
    var seq = 0;
    function load(quiet) {
        var my = ++seq;
        if (!quiet) { vm.loading = !vm.d; }
        return McMbrData.member(vm.club, vm.mid).then(function (d) {
            if (my !== seq) { return; }
            vm.loading = false;
            if (!d || d.success === false) { if (!vm.d) { vm.err = refusal(d); } else { ToastService.handledInline(); ToastService.error('Not refreshed', (d && d.message) || 'Try again.'); } return; }
            vm.err = null;
            vm.d = d;
            vm.m = d.member || {};
            vm.m._st = M.statusOf(vm.m);
            vm.m._name = M.name(vm.m);
            vm.first = M.first(vm.m);
            vm.temp = !!vm.m.temporary;
            vm.can = d.can || {};
            /* final fix 12 (2 Dec 2026): Accounting staff with no Ops role read the head, Overview, Money and Logbook only
               (the server answers can.ops false; their Aircraft / Flying & training / Documents reads are FORBIDDEN) */
            vm.opsArea = vm.can.ops !== false;
            vm.ro = !vm.can.write || !vm.can.edit_row;
            vm.lock = vm.can.write && !vm.can.edit_row;     // a club super admin's row, seen by someone who is not one
            build();
            if (vm.can.documents && !vm.docsD) { vm.reloadDocs(); }
            if (!vm.moneyD && !quiet) { loadMoney(vm.invF); }
            ensureTab();
            return d;
        });
    }
    vm.reload = function () { return load(true); };

    /* everything the Overview draws, worked out once per read (never a new array per digest) */
    function build() {
        var d = vm.d, m = vm.m, money = d.money || {};
        vm.due = (+money.to_pay || 0) + (+money.failed || 0);
        vm.credit = Math.round(((+money.credit || 0) + (+d.balance || 0)) * 100) / 100;   // open credit notes + account credit (22 Nov 2026)
        vm.bal = vm.credit - vm.due;
        vm.ended = m._st.k === 'ended';
        vm.tier = M.tierOf(vm.tiers, (m.tier || {}).id) || (m.tier && m.tier.id ? { id: m.tier.id, name: m.tier.name, term: m.tier.term, price: m.tier.price, currency: m.tier.currency, passenger_only: m.tier.passenger_only } : null);
        vm.roles = m.roles || {};
        vm.grants = d.grants || [];
        vm.ready = readyItems();
        vm.left = vm.ready.filter(function (i) { return !i.done; });
        vm.mine = vm.left.filter(function (i) { return i.mine; });
        vm.theirs = vm.left.filter(function (i) { return !i.mine; });
        vm.leftWords = vm.left.map(function (i) { return M.lc(i.t); }).join(', ');
        vm.ok = !!d.can_book;
        vm.byFlight = vm.ok && d.approved_via === 'check_flight';
        var tot = vm.ready.length || 5, done = vm.ready.filter(function (i) { return i.done; }).length;
        vm.rd = { tot: tot, done: done, pct: vm.ok ? 1 : done / tot, C: 2 * Math.PI * 23 };
        vm.rd.off = vm.rd.C * (1 - vm.rd.pct);
        vm.rd.bar = '--v:' + Math.round(vm.rd.pct * 100) + '%';
        vm.why = whyOf();
        vm.noPay = noPay();
        vm.nok = (d.nok || []).map(function (k) { return { name: k.name, phone: k.phone, line: [k.relationship, k.phone, k.email].filter(Boolean).join(' · ') }; });
        // how to reach them, in the BODY of the page (owner, 9 Dec 2026: the address in the head is easily missed, and the
        // phone number was shown nowhere). The server's one rule (MemberContact); an older server: the two values it sent before
        vm.contact = d.contact || { phone: d.phone || null, email: (d.temp ? d.temp.real_email : vm.m.email) || null,
            email_from: null, phone_from: null, email_doubt: d.email_doubt || null, temporary: !!d.temp };
        vm.nokHeld = !vm.nok.length && +d.nok_on_file > 0;   // on file, kept from Accounting-only staff (the server sends no contact details)
        // mail3, 24 Nov 2026: the mail service could not deliver to the address in the head ("possibly incorrect"). Only the
        // member changes or confirms it (My Account); the club is told, quietly, so it can mention it
        vm.doubt = d.email_doubt && !vm.temp ? (d.email_doubt.kind === 'refused'
            ? 'Possibly incorrect: the mail service would not send to it on ' + McFmt.day(d.email_doubt.day) + ' (it bounced before)'
            : 'Possibly incorrect: an e-mail to it bounced on ' + McFmt.day(d.email_doubt.day)) : '';
        vm.memKv = memKv();
        vm.facts = factsOf();
        vm.switches = switches();
        if (vm.temp) { buildTemp(); }
    }
    function readyItems() {
        var f = vm.first;
        return ((vm.d.ready && vm.d.ready.items) || []).map(function (i) {
            var x = { k: i.k, t: M.docName(i.k), done: !!i.done, mine: !!i.mine, bad: !!i.bad };
            if (i.k === 'membership') {
                x.sub = i.state === 'ok' ? (vm.tier ? vm.tier.name : 'Membership') + (i.ends && !M.farEnd(i.ends) ? ' · to ' + McFmt.date(i.ends) : ' · no end date') : i.state === 'ended' ? 'Ended ' + McFmt.date(vm.m.membership_ends) : 'Needs an end date';
                x.act = 'membership';
            } else if (i.k === 'licence' || i.k === 'medical') {
                /* "yours to check" / "You asked" only to whoever checks documents (the Admin area); Ops and Accounting staff read it
                   about the club (final fix 12) */
                x.sub = i.state === 'verified' ? 'Checked by your club' + (i.checked_by && i.checked_by.name ? ' · ' + i.checked_by.name : '')
                    : i.state === 'check' ? 'Uploaded · ' + (vm.can.documents ? 'yours to check' : 'for an admin to check')
                    : i.state === 'asked' ? (vm.can.documents ? 'You asked ' : 'The club asked ') + f + ' to fix it · waiting for ' + f : 'Not uploaded yet · waiting for ' + f;
                x.act = 'docs';
                x.go = !!vm.can.documents;      // the Documents tab is the Admin area's: no way in, no chevron (final fix 12)
            } else if (i.k === 'nok') {
                x.sub = i.done ? 'On file' : 'Not given yet · waiting for ' + f; x.act = 'nok';
            } else if (i.k === 'pay') {
                x.sub = i.state === 'dd' ? 'Direct debit on file' : i.state === 'card' ? 'Card on file' : i.state === 'dd_failed' ? 'The last payment failed' : 'None on file · waiting for ' + f;
                x.act = 'money';
            }
            if (x.act === 'membership') { x.go = !vm.ro; }
            if (x.go === undefined) { x.go = true; }
            x.cls = x.done ? 'ta-ck--done' : x.bad ? 'ta-ck--bad' : x.mine ? 'ta-ck--part' : '';
            x.ic = x.done ? 'fa-check' : x.bad ? 'fa-exclamation' : x.mine ? 'fa-eye' : 'fa-check';
            return x;
        });
    }
    function whyOf() {
        var st = vm.m._st, f = vm.first;
        if (st.k === 'failed') { return { tone: 'bad', b: st.label, t: 'The last direct debit' + (vm.m.failed ? ' of ' + McFmt.money(vm.m.failed) : '') + ' was refused by the bank.', pay: vm.due > 0 }; }
        if (st.k === 'unapproved') {
            var mine = vm.mine, theirs = vm.theirs;
            var t = mine.length ? McFmt.plural(mine.length, 'thing') + ' for you to check' + (theirs.length ? ', ' + theirs.length + ' waiting for ' + f : '') + ', then approve.'
                : theirs.length ? 'Waiting for ' + f + ': ' + theirs.map(function (i) { return M.lc(i.t); }).join(', ') + '.' : 'Everything is in. Approve them, or the instructor who flies their check flight signs it off.';
            return { tone: 'warn', b: st.label, t: t, docs: mine.some(function (i) { return i.act === 'docs'; }) };
        }
        if (st.k === 'noend') { return { tone: 'warn', b: st.label, t: 'A paying member with no end date never renews and never ends.' }; }
        /* the end day is still a member's day (owner, 22 Nov 2026, E8): they can book and fly until it is over */
        if (st.k === 'ending' && (vm.m.status || {}).days === 0) { return { tone: 'warn', b: st.label, t: 'Today is the last day of ' + f + '’s membership: they can still book and fly today. It stops when the day is over' + (vm.m.auto_renew ? ', as it was not renewed in time.' : ', as automatic renewal is off.') }; }
        if (st.k === 'ending') { return { tone: 'warn', b: st.label, t: 'Automatic renewal is off, so the membership stops after ' + McFmt.date(vm.m.membership_ends) + '.' }; }
        return null;
    }
    /* pays_by 'none' = NO PAYMENT METHOD ON FILE (MembersV2::pays_by). "Nothing to pay" is said only of a free or passenger-only
       membership (the mockup has 'none' only on those); a paying member with no method yet reads the rail's words. */
    function noPay() { var t = vm.tier; return !!(vm.roles && vm.roles.pax) || !!(t && (t.passenger_only || t.term === 'free' || !+t.price)); }
    function paysWord() { var p = vm.m.pays_by || vm.d.pays_by; return p === 'dd' ? 'Direct debit' : p === 'dd_failed' ? 'Direct debit (last one refused)' : p === 'card' ? 'Card' : noPay() ? 'Nothing to pay' : 'No payment method yet'; }
    function renewWord() { var p = vm.m.pays_by || vm.d.pays_by; return p !== 'dd' && p !== 'dd_failed' && p !== 'card' && !noPay() ? 'Automatically, once a payment method is on file' : 'Automatically, by ' + paysWord().toLowerCase(); }
    function memKv() {
        var m = vm.m, ends = M.noEnd(m.membership_ends) ? '' : m.membership_ends, auto = !!m.auto_renew;   // a far-future end reads "No end date" (E7)
        var since = m.member_since || m.membership_start;
        // renewals N45 (24 Nov 2026): this period's renewal waits on an unpaid invoice; the club does not take it again by itself
        var held = !!(vm.d && vm.d.renewal_held);
        return [
            ['Started', McFmt.date(m.membership_start)],
            [vm.ended ? 'Ended' : auto && ends && !held ? 'Renews on' : 'Ends', ends ? McFmt.date(ends) : 'No end date', !ends, ends && !vm.ended ? (held ? 'Its renewal is not paid yet (Money tab)' : auto ? renewWord() : 'Automatic renewal is off') : ''],
            ['Pays by', paysWord()],
            ['Member since', McFmt.date(since), false, since && since !== m.membership_start ? 'From before this membership (an import, or an earlier one)' : ''],
            ['Membership number', m.membership_number || 'None', !m.membership_number]
        ];
    }
    function factsOf() {
        var m = vm.m, ends = M.noEnd(m.membership_ends) ? '' : m.membership_ends;   // a far-future end reads "No end date" (E7)
        return [
            { k: 'Membership', v: vm.tier ? vm.tier.name : (m.roles && m.roles.pax ? 'Passenger' : 'Membership') },
            { k: vm.ended ? 'Ended' : ends ? (m.auto_renew && !(vm.d && vm.d.renewal_held) ? 'Renews' : 'Ends') : 'Ends', v: ends ? McFmt.date(ends) : 'No end date' },
            { k: 'Member since', v: McFmt.date(m.member_since || m.membership_start) },
            { k: vm.bal < 0 ? 'Owes' : vm.bal > 0 ? 'In credit' : 'Balance', v: McFmt.money(Math.abs(vm.bal)) }
        ];
    }

    /* ── tabs ── */
    vm.tabs = [['overview', 'fa-th-large', 'Overview'], ['docs', 'fa-file-alt', 'Documents'], ['access', 'fa-plane', 'Aircraft'], ['money', 'fa-pound-sign', 'Money'], ['activity', 'fa-graduation-cap', 'Flying & training'], ['logbook', 'fa-book-open', 'Logbook']];
    vm.tabN = function (k) { return k === 'docs' ? (vm.docsD && vm.docsD.counts ? +vm.docsD.counts.to_check || 0 : 0) : k === 'money' ? (vm.dueN || 0) : 0; };
    /* Documents = the Admin area (can.documents); Aircraft and Flying & training = the Ops area (can.ops: false for Accounting
       staff with no Ops role, final fix 12). Overview, Money and Logbook are every reader's. */
    vm.tabShown = function (k) {
        if (k === 'docs') { return !!vm.can.documents; }
        if (k === 'access' || k === 'activity') { return vm.opsArea !== false; }
        return true;
    };
    vm.setTab = function (k, focus) {
        vm.tab = k; vm.confirm = null;
        if (focus) { vm.docFocus = focus; }
        sync(); ensureTab();
        $window.scrollTo(0, 0);
    };
    function ensureTab() {
        if (!vm.d) { return; }
        /* a tab this person does not have (a deep link, an old bookmark): Overview, quietly, and the address says so */
        if (!vm.tabShown(vm.tab)) { vm.tab = 'overview'; sync(); }
        if (vm.tab === 'access' && !vm.acD) { loadAircraft(); }
        if (vm.tab === 'money') { if (!vm.moneyD) { loadMoney(vm.invF); } loadMoneyExtras(); }
        if (vm.tab === 'activity' && !vm.trD) { loadTraining(); }
        if (vm.tab === 'logbook') { vm.lb.ensure(); }   // final fix 11: the member's logbook, read only (mc_member_logbook.js)
        if (vm.tab === 'overview' && !vm.temp && !vm.em) { loadEmails(); }
    }

    /* ── the "before they can book" rail ── */
    vm.ck = function (i) {
        if (i.act === 'docs') { if (vm.tabShown('docs')) { vm.setTab('docs', i.k); } return; }
        if (i.act === 'money') { vm.setTab('money'); return; }
        if (i.act === 'membership') { if (!vm.ro) { vm.openDlg(vm.m.membership_ends ? 'tier' : 'dates'); } return; }
        if (i.act === 'nok') { ToastService.warning('Only ' + vm.first + ' can add a next of kin', 'In My Account → Profile. Remind them with the button below.'); }
    };
    vm.nextAct = function () {
        var i = vm.mine[0];
        if (!i) { return; }
        if (i.act === 'membership') { vm.openDlg('dates'); return; }
        vm.ck(i);
    };
    vm.nextWord = function () { var i = vm.mine[0]; return !i ? '' : i.k === 'membership' ? 'Sort out the membership' : 'Check the ' + M.lc(i.t); };
    vm.setApproved = function (on) {
        vm.busy.approve = true;
        McMbrData.approve(vm.club, vm.mid, on).then(function (d) {
            vm.busy.approve = false; vm.confirm = null;
            if (!d || d.success === false) {
                ToastService.handledInline();
                if (d && d.error === 'TEMPORARY_MEMBER') { ToastService.warning('Invite them first', 'A temporary member is approved once they have their own account.'); return; }
                ToastService.error('Not saved', (d && d.message) || 'Try again.'); return;
            }
            ToastService.success(on ? vm.first + ' can book now' : vm.first + ' can’t book until you approve again', '');
            load(true);
        });
    };
    vm.remind = function () {
        vm.busy.remind = true;
        McMbrData.remind(vm.club, vm.mid).then(function (d) {
            vm.busy.remind = false;
            if (d && d.success) {
                /* the reply's `items` is a COUNT (members-be.md); what was asked for = the rail's items waiting for the member */
                var items = (vm.theirs || []).map(function (i) { return M.lc(i.t); });
                ToastService.success('Email sent to ' + vm.first, items.length ? 'Still needed before they can book: ' + items.join(', ') + '.' : '');
                load(true); return;
            }
            ToastService.handledInline();
            var e = d && d.error;
            ToastService.warning(e === 'NOTHING_MISSING' ? 'Nothing to remind them of' : e === 'NO_EMAIL' ? 'No email to write to' : 'Not sent',
                (d && d.message) || (e === 'NO_EMAIL' ? vm.first + ' has no email address we can write to.' : 'Try again.'));
        });
    };
    vm.goSettings = function () { $state.go('dashboard.manage_club.settings', { card: 'new-member-bookings' }); };

    /* ── what they can do: the switches (save as flipped; Administrator, Super admin and the staff roles ask once) ──
       ONE admin tier (owner, 21 Nov 2026): Administrator (is_manager) = the admin; the two roles a super admin gives are Ops
       staff and Accounting staff (Q9). Instructor, Free booking and Administrator: admins and super admins only (Q14:
       can.set_flags / can.set_manager). "Admin staff" is no longer given: a person who still holds it sees it with a way to take
       it back, never a way to give it. */
    var ROLE = {
        ins: { field: 'instructor', ic: 'fa-chalkboard-teacher', t: 'Instructor', s: 'Appears on the scheduler as an instructor and gets the Instructor Dashboard.' },
        mgr: { field: 'is_manager', ic: 'fa-user-shield', t: 'Administrator', s: 'An admin of the club: everything Ops staff and Accounting staff do, plus members, aircraft and settings.', ask: true },
        free: { field: 'free_booking', ic: 'fa-clock', t: 'Free booking rights', s: 'Can book any start time and length. Off: only the club’s booking slots.' },
        sup: { field: 'club_super_admin', ic: 'fa-crown', t: 'Club super admin', s: 'Skips every booking check, can change other admins and gives the staff roles.', ask: true },
        ops: { grant: 'ops', ic: 'fa-concierge-bell', t: 'Ops staff', s: 'Opens Manage Club → Ops: members and who is joining, the aircraft, today’s flying, taking payments.', ask: true },
        accounting: { grant: 'accounting', ic: 'fa-calculator', t: 'Accounting staff', s: 'Opens Manage Club → Accounting: invoices, payments, the books, fees, voiding an invoice.', ask: true },
        admin: { grant: 'admin', ic: 'fa-user-cog', t: 'Admin staff (no longer given)', s: 'An old role that opens Admin and Ops. Make them an Administrator instead, then take this one away.', old: true }
    };
    var ADMINS_ONLY = ' Only an admin or a club super admin can change this.';
    function switches() {
        var r = vm.roles, can = vm.can, out = [];
        var flags = can.set_flags != null ? !!can.set_flags : !!can.set_manager;
        ['ins', 'mgr', 'free', 'sup', 'ops', 'accounting', 'admin'].forEach(function (k) {
            var def = ROLE[k], on, lock = false, s = def.s;
            if (def.grant) {
                on = vm.grants.indexOf(def.grant) > -1;
                if (def.old && !on) { return; }      // never offered: shown only to take an old grant back
                if (!can.grant) { lock = true; s = def.s + ' Only a club super admin can change this.'; }
            } else {
                on = !!r[{ ins: 'instructor', mgr: 'manager', free: 'free_booking', sup: 'super_admin' }[k]];
                if (k === 'sup' && !can.super) { lock = true; s = 'Only a club super admin can change this.'; }
                if (k === 'mgr' && !can.set_manager) { lock = true; s = def.s + ADMINS_ONLY; }
                if ((k === 'ins' || k === 'free') && !flags) { lock = true; s = def.s + ADMINS_ONLY; }
            }
            out.push({ k: k, ic: def.ic, t: def.t, s: s, on: on, lock: lock || vm.ro, ask: !!def.ask, grant: def.grant || null, old: !!def.old });
        });
        return out;
    }
    vm.roleConfirm = null;
    vm.flip = function (sw) {
        if (sw.lock) { return; }
        var want = !sw.on;
        if (sw.old && want) { return; }      // the retired Admin-staff role is never given again
        vm.roleErr = false;
        if (want && sw.ask) { vm.roleConfirm = sw.k; return; }
        if (!want && sw.grant) { vm.roleConfirm = sw.k + ':off'; return; }
        saveRole(sw, want);
    };
    vm.roleWords = function (k) {
        var f = vm.first;
        if (k === 'mgr') { return ['Make ' + f + ' an admin of the club?', f + ' will see every member’s details, the club’s money and its settings, and can do everything Ops staff and Accounting staff do.', 'Make an admin']; }
        if (k === 'sup') { return ['Make ' + f + ' a club super admin?', 'Super admins skip every booking check, can change other admins and give the staff roles.', 'Make super admin']; }
        var off = k.indexOf(':off') > 0, g = ROLE[k.split(':')[0]];
        if (off) { return ['Take ' + f + '’s ' + (g.old ? 'old Admin staff' : g.t) + ' role away?', 'The pages it opened close for ' + f + ' at once. Recorded in the club’s settings history.', 'Take it away']; }
        return ['Make ' + f + ' ' + g.t + '?', g.s.replace(/^Opens/, f + ' gets') + ' Recorded in the club’s settings history.', 'Make ' + g.t];
    };
    vm.roleYes = function (k) {
        var sw = vm.switches.filter(function (x) { return x.k === k.split(':')[0]; })[0];
        vm.roleConfirm = null;
        if (sw) { saveRole(sw, k.indexOf(':off') < 0); }
    };
    function saveRole(sw, want) {
        var was = sw.on;
        sw.on = want; vm.busy['role_' + sw.k] = true;
        var p = sw.grant ? McMbrData[want ? 'grant' : 'revoke'](vm.club, { user_id: vm.m.user_id, area: sw.grant })
            : McMbrData.save(vm.club, vm.mid, (function () { var b = {}; b[ROLE[sw.k].field] = want ? 1 : 0; return b; })());
        p.then(function (d) {
            vm.busy['role_' + sw.k] = false;
            if (d && d.success) {
                ToastService.success(sw.ask && want ? vm.first + ' is now ' + (sw.k === 'sup' ? 'a club super admin' : sw.k === 'mgr' ? 'an admin of the club' : sw.t) : 'Saved', '');
                load(true); return;
            }
            sw.on = was;
            ToastService.handledInline();
            if (d && d.error === 'END_DATE_REQUIRED') { vm.roleErr = true; return; }
            ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    }

    /* ── the dialogs: membership, dates, ending ── */
    vm.openDlg = function (k) {
        vm.confirm = null;
        var m = vm.m;
        if (k === 'tier') { vm.dlg = { k: 'tier', tier: (m.tier && m.tier.id) || 0 }; tierDelta(); }
        /* a far-future end is "No end date" (E7): the picker starts empty and, left empty, the stored date is kept as it is */
        else if (k === 'dates') { vm.dlg = { k: 'dates', start: m.membership_start, end: M.farEnd(m.membership_ends) ? '' : (m.membership_ends || vm.d.suggested_end || ''), err: false }; datesDelta(); }
        else if (k === 'end') { vm.dlg = { k: 'end', when: vm.paidTo() ? 'period' : 'today', date: '', prev: null }; vm.endWhen(vm.dlg.when); }
        else if (k === 'rem' || k === 'sent' || k === 'changes') { vm.dlg = { k: k }; if (k === 'rem') { remDraft(); } }
    };
    vm.closeDlg = function () { if (vm.dlg && vm.dlg.busy) { return; } vm.dlg = null; };
    vm.scrim = function ($event) { if ($event.target === $event.currentTarget) { vm.closeDlg(); } };
    function key(e) { if ((e.key === 'Escape' || e.keyCode === 27) && vm.dlg) { $scope.$apply(vm.closeDlg); } }
    document.addEventListener('keydown', key);
    $scope.$on('$destroy', function () { document.removeEventListener('keydown', key); });

    vm.tierItemsAll = [];
    function tierDelta() {
        var g = vm.dlg, m = vm.m, t = vm.tier, nt = M.tierOf(vm.tiers, g.tier) || t;
        g.nt = nt;
        var dated = !M.noEnd(m.membership_ends);   // a far-future end reads "no end date" (E7)
        g.rows = [(nt && t && nt.id === t.id) || !nt ? ['Membership', '', 'Unchanged'] : ['Membership', t ? t.name : 'None', nt.name],
            ['Dates', '', 'Kept: ' + (dated ? 'to ' + McFmt.date(m.membership_ends) : 'no end date')], ['Charged today', '', 'Nothing'],
            ['From the next renewal' + (dated ? ' (' + McFmt.date(m.membership_ends) + ')' : ''), '', M.tierPrice(nt)]];
    }
    vm.tierPicked = function () { tierDelta(); };
    vm.tierSave = function () {
        var g = vm.dlg;
        if (!g.nt || (vm.tier && g.nt.id === vm.tier.id)) { vm.dlg = null; return; }
        g.busy = true;
        McMbrData.save(vm.club, vm.mid, { membership_id: g.nt.id }).then(function (d) {
            g.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success('Membership changed to ' + g.nt.name, 'Nothing was charged.'); load(true); return; }
            ToastService.handledInline(); g.why = (d && d.message) || 'Not saved. Try again.';
        });
    };
    function datesDelta() {
        var g = vm.dlg, m = vm.m, t = vm.tier, ns = g.start || m.membership_start, ne = g.end || '', changedS = ns !== m.membership_start;
        g.err = !!(ne && ns && ne < ns);
        g.rows = [['Period', '', McFmt.date(ns) + ' → ' + (ne ? McFmt.date(ne) : 'no end date')],
            [changedS ? 'A new period begins' : 'Renewal', '', changedS ? 'Ends one ' + (t && t.term === 'annually' ? 'year' : t && t.term === 'quarterly' ? 'quarter' : 'month') + ' later unless you set the end'
                : m.auto_renew && ne ? renewWhen(ne) : 'No automatic renewal'], ['Charged today', '', 'Nothing']];
    }
    /* when the club takes the automatic renewal of a period ending ne: the club's window for this membership's term (the read's
       renewal_take_days, 22 Nov 2026: clubs.renewal_take_days; 7 before the setting); the new period still starts on ne */
    function renewWhen(ne) {
        var n = +(vm.d && vm.d.renewal_take_days) || 7;
        return 'Charged from ' + McFmt.date(McFmt.addDays(ne, -n)) + ' (' + (n === 1 ? 'the day' : n + ' days') + ' before ' + McFmt.date(ne) + ')';
    }
    vm.datesChanged = function () { datesDelta(); };
    vm.datesSave = function () {
        var g = vm.dlg; datesDelta();
        if (g.err) { return; }
        var body = {};
        if (g.start && g.start !== vm.m.membership_start) { body.membership_start = g.start; }
        var was = M.farEnd(vm.m.membership_ends) ? '' : (vm.m.membership_ends || '');   // a far-future end left empty is kept (E7)
        if ((g.end || '') !== was) { body.membership_ends = g.end || null; }
        if (!Object.keys(body).length) { vm.dlg = null; return; }
        g.busy = true;
        McMbrData.save(vm.club, vm.mid, body).then(function (d) {
            g.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success('Dates saved', ''); load(true); return; }
            ToastService.handledInline();
            g.why = d && d.error === 'END_DATE_REQUIRED' ? 'Set an end date first: only staff memberships may stay open-ended.' : (d && d.message) || 'Not saved. Try again.';
        });
    };
    var pv = 0;
    /* the last day they have paid for, still to come ('' when none, or a far-future "no end date": E7) */
    vm.paidTo = function () { var e = vm.m && vm.m.membership_ends; return !vm.ended && !M.noEnd(e) && e >= McFmt.today() ? e : ''; };
    vm.endWhen = function (w) {
        var g = vm.dlg; if (!g) { return; }
        g.when = w;
        var today = McFmt.today();
        if (w === 'pick' && !g.date) { g.date = McFmt.addDays(today, 14); }
        g.end = w === 'today' ? today : w === 'period' ? (vm.paidTo() || today) : g.date;
        preview();
    };
    vm.endPicked = function () { if (vm.dlg) { vm.dlg.when = 'pick'; vm.dlg.end = vm.dlg.date; preview(); } };
    function preview() {
        var g = vm.dlg, my = ++pv;
        g.prev = null; g.eff = null;
        McMbrData.endPreview(vm.club, vm.mid, g.end).then(function (d) {
            if (my !== pv || vm.dlg !== g) { return; }
            if (!d || d.success === false) { ToastService.handledInline(); g.why = (d && d.message) || 'What ending it does could not be worked out.'; return; }
            g.why = null; g.prev = d; g.eff = endEffects(d);
        });
    }
    function endEffects(p) {
        var f = vm.first, n = +(p.bookings && p.bookings.count) || 0, out = [];
        /* the end day is still a member's day (owner, 22 Nov 2026, E8) */
        out.push(['fa-check', 'ok', '<b>' + esc(f) + ' is a member until the end of ' + McFmt.date(p.end) + '</b>, then can no longer sign in to the club or book. Their flights, invoices and records are kept.']);
        out.push(['fa-check', 'ok', 'The membership is not renewed and nothing more is charged for it.']);
        out.push(n ? ['fa-calendar-times', 'careful', '<b>' + esc(f) + '’s ' + McFmt.plural(n, 'booking') + ' after that day ' + (n === 1 ? 'is' : 'are') + ' cancelled.</b> ' + esc(f) + ' and any instructor booked with them get an email. Bookings up to that day stay.']
            : ['fa-calendar-check', 'ok', esc(f) + ' has no bookings after that day.']);
        var md = p.mandate;
        out.push(md === 'cancel_when_paid' ? ['fa-university', 'careful', '<b>The direct debit stays for now:</b> ' + esc(f) + ' still owes ' + McFmt.money(p.owed, p.currency) + '. It is cancelled by itself as soon as that is paid.']
            : md === 'cancel_now' ? ['fa-university', 'ok', '<b>The direct debit is cancelled</b> straight away. Nothing is outstanding.']
            : md === 'cancel_on_end_day' ? ['fa-university', 'ok', '<b>The direct debit is cancelled</b> once that day is over. Nothing is outstanding.']
            : ['fa-check', 'ok', 'There is no direct debit to cancel.']);
        // owner, 21 Nov 2026 (Q7): the staff roles go with the membership (the super admin flag is left alone)
        var held = (vm.grants || []).map(function (g) { return { ops: 'Ops staff', accounting: 'Accounting staff', admin: 'Admin staff' }[g] || g; });
        if (held.length) {
            out.push(['fa-user-tag', 'careful', '<b>' + esc(f) + '’s ' + held.join(' and ') + ' role' + (held.length > 1 ? 's go' : ' goes') + ' with the membership</b> '
                + ((p.ends_before_today !== undefined ? p.ends_before_today : p.ends_today_or_before) ? 'straight away.' : 'once that day is over.') + ' Rejoining does not bring ' + (held.length > 1 ? 'them' : 'it') + ' back.']);
        }
        return out;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    vm.endSave = function () {
        var g = vm.dlg;
        if (!g || !g.end || !g.prev) { return; }
        g.busy = true;
        McMbrData.end(vm.club, vm.mid, { end_date: g.end }).then(function (d) {
            g.busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); g.why = (d && d.message) || 'Not ended. Try again.'; return; }
            vm.dlg = null;
            var n = +d.bookings_cancelled || 0, nc = (d.not_cancelled || []).length, md = d.mandate, plan = d.mandate_plan;
            var sub = (n ? McFmt.plural(n, 'booking') + ' cancelled' + (+d.people_emailed ? ', ' + McFmt.plural(+d.people_emailed, 'person', 'people') + ' told by email' : '') + '. ' : '')
                + (nc ? McFmt.plural(nc, 'booking') + ' could not be cancelled: cancel ' + (nc === 1 ? 'it' : 'them') + ' on the scheduler. ' : '')
                + (md === 'cancelled' ? 'Direct debit cancelled.' : md === 'pending' ? (plan === 'cancel_when_paid' ? 'The direct debit is cancelled once ' + McFmt.money(d.owed) + ' is paid.' : 'The direct debit is cancelled after ' + McFmt.date(d.end) + '.')
                    : md === 'failed' ? 'GoCardless refused to cancel the direct debit: cancel it there.' : md === 'kept' ? 'The direct debit was kept: cancel it by hand once nothing is owed.' : '')
                + (d.roles_plan === 'revoked' ? ' Their staff roles were taken back.' : d.roles_plan === 'on_end_day' ? ' Their staff roles go after ' + McFmt.date(d.end) + '.' : '');
            (nc || md === 'failed' || md === 'kept' ? ToastService.warning : ToastService.success)(vm.first + '’s membership ends on ' + McFmt.date(d.end), sub);
            load(true);
        });
    };

    /* ── the e-mails card (the member's own preferences, as <member-email-prefs> reads them) ── */
    var EM = [
        { key: 'mute_booking_reminders', inv: true, t: 'Booking reminders', s: 'The day before a booking' },
        { key: 'mute_assignment_emails', inv: true, t: 'Course material', s: 'When an instructor sends reading or a questionnaire' },
        { key: 'instructor_daily_summary', inv: false, ins: true, t: 'Instructor daily summary', s: 'Tomorrow’s lessons, each evening' }
    ];
    vm.isStaff = !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff());
    function loadEmails() {
        vm.em = { loading: true };
        EmailLogService.GetMemberPreferences(vm.mid).then(applyEm);
    }
    function applyEm(b) {
        /* the route answers the club's Ops area (read) and Admin area (write) since 20 Nov; a caller it still refuses (code 403)
           gets the quiet who-can line, never a red box */
        if (b && !b.success && (+b.code === 403 || b.error === 'FORBIDDEN')) { vm.em = { denied: true }; return; }
        if (!b || !b.success) { vm.em = { failed: true, why: (b && b.message) || 'The email preferences could not be loaded.' }; return; }
        var mem = b.member || {};
        vm.em = { b: b, master: !!(b.master && +b.master.mute_all_notifications === 1),
            sw: EM.filter(function (x) { return !x.ins || +mem.instructor === 1; }).map(function (x) { var raw = +mem[x.key] === 1; return { key: x.key, inv: x.inv, t: x.t, s: x.s, on: x.inv ? !raw : raw }; }),
            rem: (b.reminder_preferences || []).map(function (p) { return [p.label || p.reminder_type, remWords(p)]; }),
            sent: b.recent_emails || [], changes: b.recent_changes || [] };
    }
    function remWords(p) {
        if (!+p.enabled) { return 'Off'; }
        var o = (p.offsets_days || []).map(Number).sort(function (a, b) { return b - a; });
        if (!o.length) { return 'Off'; }
        var w = o.map(function (n) { return n === 0 ? 'on the day' : String(n); });
        var nums = w.filter(function (x) { return x !== 'on the day'; }), day = w.length > nums.length;
        return (nums.length ? (nums.length > 1 ? nums.slice(0, -1).join(', ') + ' and ' + nums[nums.length - 1] : nums[0]) + ' day' + (nums.length === 1 && nums[0] === '1' ? '' : 's') + ' before' : '') + (day ? (nums.length ? ', and ' : '') + 'on the day' : '');
    }
    vm.emFlip = function (sw) {
        if (vm.ro) { return; }
        var want = !sw.on, body = {};
        body[sw.key] = sw.inv ? (want ? 0 : 1) : (want ? 1 : 0);
        sw.on = want;
        EmailLogService.SaveMemberPreferences(vm.mid, body).then(function (d) {
            if (d && d.success) { applyEm(d); ToastService.success('Saved', ''); return; }
            sw.on = !want; ToastService.handledInline(); ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    };
    vm.emMaster = function () {
        if (!vm.isStaff) { return; }
        var want = !vm.em.master;
        EmailLogService.SaveMemberPreferences(vm.mid, { mute_all_notifications: want ? 1 : 0 }).then(function (d) {
            if (d && d.success) { applyEm(d); ToastService.success(want ? 'Every email switched off' : 'Emails switched back on', ''); return; }
            ToastService.handledInline(); ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    };
    function remDraft() {
        var b = vm.em && vm.em.b;
        vm.dlg.list = ((b && b.reminder_preferences) || []).map(function (p) {
            return { type: p.reminder_type, label: p.label || p.reminder_type, s: p.description || '', on: !!+p.enabled, offs: (p.offsets_days || []).map(Number).sort(function (a, b2) { return b2 - a; }),
                defs: (p.default_offsets || []).map(Number), add: '', touched: false };
        });
    }
    vm.remOff = function (r, i) { if (r.offs.length <= 1) { ToastService.warning('At least one reminder', 'Keep one reminder time, or switch this reminder off.'); return; } r.offs.splice(i, 1); r.touched = true; };
    vm.remAdd = function (r) {
        var v = parseInt(r.add, 10);
        if (isNaN(v) || v < 0 || v > 365 || String(r.add).indexOf('.') > -1) { ToastService.warning('Whole days only', 'A reminder is 0 to 365 days before.'); return; }
        if (r.offs.indexOf(v) < 0) { if (r.offs.length >= 8) { ToastService.warning('Up to 8 reminder times', ''); return; } r.offs.push(v); r.offs.sort(function (a, b) { return b - a; }); r.touched = true; }
        r.add = '';
    };
    vm.remReset = function (r) { r.offs = r.defs.slice().sort(function (a, b) { return b - a; }); r.touched = true; };
    vm.remSave = function () {
        var g = vm.dlg, rp = g.list.filter(function (r) { return r.touched; }).map(function (r) { return { reminder_type: r.type, enabled: r.on ? 1 : 0, offsets_days: r.offs }; });
        if (!rp.length) { vm.dlg = null; return; }
        g.busy = true;
        EmailLogService.SaveMemberPreferences(vm.mid, { reminder_preferences: rp }).then(function (d) {
            g.busy = false;
            if (d && d.success) { applyEm(d); vm.dlg = null; ToastService.success('Reminders saved', ''); return; }
            ToastService.handledInline(); g.why = (d && d.message) || 'Not saved. Try again.';
        });
    };
    vm.when = function (s) { return s ? McFmt.date(s) + (String(s).length > 10 ? ' · ' + McFmt.time(s) : '') : ''; };

    /* ═════════ AIRCRAFT (member-aircraft.js) ═════════ */
    var RIGHTS = [{ i: 0, k: 'dual', f: 'book_dual', t: 'Dual', s: 'with an instructor', ic: 'fa-user-friends' },
        { i: 1, k: 'solo', f: 'book_solo', t: 'Solo', s: 'without an instructor', ic: 'fa-user' },
        { i: 2, k: 'ins', f: 'instruct', t: 'Instruct', s: 'teach in it', ic: 'fa-chalkboard-teacher' }];
    var WHY = { not_approved_or_no_solo: 'not approved to book solo yet', no_licence: 'no licence', licence_not_checked: 'the licence isn’t checked yet', no_rating: 'no rating for it',
        no_medical: 'no medical', medical_not_checked: 'the medical isn’t checked yet', medical_expired: 'the medical has expired', no_differences: 'no differences training for it',
        differences_not_checked: 'the differences training isn’t checked yet', membership_type: 'the membership type switches it off' };
    function loadAircraft() {
        vm.acLoading = true;
        $q.all([McMbrData.aircraft(vm.club, vm.mid), McFleet.list(vm.club).then(null, function () { return []; })]).then(function (r) {
            vm.acLoading = false;
            var d = r[0], fleet = r[1] || [], byId = {};
            fleet.forEach(function (p) { byId[String(p.id)] = p; });
            if (!d || d.success === false) { vm.acErr = (d && d.message) || 'The aircraft could not be loaded.'; return; }
            vm.acErr = null;
            vm.acD = d;
            vm.acRights = RIGHTS.filter(function (x) { return x.k !== 'ins' || vm.roles.instructor; });
            (d.types || []).forEach(function (t) {
                (t.planes || []).forEach(function (p) {
                    var f = byId[String(p.plane_id)];
                    p._c = (f && f.c) || '';
                    p._model = (f && f.model) || t.label || t.type;
                    planeWords(p);
                });
                typeWords(t);
            });
            sumWords();
        });
    }
    function planeWords(p) {
        var d = !!p.book_dual, s = !!p.book_solo, t = vm.roles.instructor && !!p.instruct, st = p.solo || {};
        p._lv = !d && !s && !t ? ['muted', 'No access'] : [s ? 'solo' : 'info', (d && s ? 'Dual + solo' : d ? 'Dual only' : s ? 'Solo only' : 'Instruct only') + (t && (d || s) ? ' + instruct' : '')];
        p._off = !p.locked && !d && !s && !t;
        p._foot = p.locked ? { cls: 'mbr-plane__foot--lock', ic: 'fa-lock', b: 'Off for ' + ((vm.tier && vm.tier.name) || 'this membership') + ' members.', t: 'The membership type decides this for everyone on it.', link: true }
            : st.state === 'ok' && (s || t) ? { cls: 'mbr-plane__foot--good', ic: 'fa-check-circle', t: vm.roles.manager || vm.roles.super_admin ? 'Administrators skip the licence and medical checks here.' : 'A booking without an instructor is accepted today.' }
            : st.state === 'refused' ? { cls: 'mbr-plane__foot--warn', ic: 'fa-exclamation-circle', b: 'Solo is refused for now:', t: (st.reasons || []).map(function (k) { return WHY[k] || k; }).join(', ') + '.' }
            : d ? { cls: '', ic: 'fa-info-circle', t: 'With an instructor only. Switch Solo on and the line here says how a solo booking would go today.' }
            : { cls: '', ic: 'fa-ban', t: vm.first + ' can’t book ' + p.registration + '.' };
    }
    function typeWords(t) {
        var free = (t.planes || []).filter(function (p) { return !p.locked; });
        t._free = free.length;
        t._lvl = function (d, s) { return free.length && free.every(function (p) { return !!p.book_dual === !!d && !!p.book_solo === !!s; }); };
        t._on = { none: t._lvl(0, 0), dual: t._lvl(1, 0), both: t._lvl(1, 1) };
        var f = vm.first;
        t._sub = McFmt.plural((t.planes || []).length, 'aircraft', 'aircraft') + ' · ' + (vm.roles.pax ? 'passengers don’t book aircraft'
            : +t.hours > 0 && t.last_flight ? f + ' has ' + McFmt.hm(+t.hours) + ' on type, last flew ' + McFmt.day(t.last_flight.date)
            : f + ' has never flown one here');
        t._name = t.manufacturer ? titleCase(t.manufacturer.split(' ')[0]) + ' ' + (t.label || t.type) : (t.label || t.type);
    }
    function titleCase(s) { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
    function sumWords() {
        var all = [];
        (vm.acD.types || []).forEach(function (t) { (t.planes || []).forEach(function (p) { if (!p.locked) { all.push(p); } }); });
        vm.acOpen = all;
        vm.acSum = vm.acRights.map(function (r) {
            var on = all.filter(function (p) { return !!p[r.f]; }).length;
            return { r: r, on: on, all: all.length && on === all.length, n: all.length };
        });
    }
    vm.acFlip = function (p, r) {
        if (!vm.acD.can_edit || p.locked) { return; }
        var was = !!p[r.f]; p[r.f] = !was;
        saveAc([p], function () { p[r.f] = was; }, r.t + ' in ' + p.registration + (was ? ' off' : ' on'));
    };
    vm.acType = function (t, d, s) {
        if (!vm.acD.can_edit) { return; }
        var list = (t.planes || []).filter(function (p) { return !p.locked; }), before = list.map(function (p) { return [p.book_dual, p.book_solo]; });
        list.forEach(function (p) { p.book_dual = !!d; p.book_solo = !!s; });
        saveAc(list, function () { list.forEach(function (p, i) { p.book_dual = before[i][0]; p.book_solo = before[i][1]; }); },
            'Every ' + t._name + ': ' + (d ? (s ? 'dual and solo' : 'dual only') : 'no access'));
    };
    vm.acAll = function (x) {
        if (!vm.acD.can_edit) { return; }
        var on = !x.all, list = vm.acOpen.slice(), before = list.map(function (p) { return p[x.r.f]; });
        list.forEach(function (p) { p[x.r.f] = on; });
        saveAc(list, function () { list.forEach(function (p, i) { p[x.r.f] = before[i]; }); }, x.r.t + (on ? ' switched on for every aircraft' : ' switched off for every aircraft'));
    };
    function saveAc(list, undo, words) {
        vm.acBusy = true;
        McMbrData.saveAircraft(vm.club, vm.mid, list.map(function (p) { return { plane_id: p.plane_id, book_dual: p.book_dual ? 1 : 0, book_solo: p.book_solo ? 1 : 0, instruct: p.instruct ? 1 : 0 }; })).then(function (d) {
            vm.acBusy = false;
            if (d && d.success) { ToastService.success(words, ''); loadAircraft(); return; }
            undo(); ToastService.handledInline();
            ToastService.error(d && d.error === 'PLANE_LOCKED' ? 'Off for this membership' : 'Not saved', d && d.error === 'PLANE_LOCKED' ? 'Change it on the membership type first.' : (d && d.message) || 'Try again.');
            vm.acD && vm.acD.types.forEach(function (t) { t.planes.forEach(planeWords); typeWords(t); }); sumWords();
        });
    }
    vm.goTiers = function () { $state.go('dashboard.manage_club.memberships'); };

    /* ═════════ MONEY (member-money.js; Take payment and the card machine are McPay) ═════════ */
    var ST = { issued: 'issued', created: 'issued', direct_debit: 'dd', pending_submission: 'requested', submitted: 'requested', pending_customer_approval: 'requesting',
        resubmission_requested: 'requested', failed: 'failed', customer_approval_denied: 'failed', late_failure_settled: 'failed', paid: 'paid', paid_out: 'paid', confirmed: 'paid', free: 'paid',
        cancelled: 'cancelled', charged_back: 'charged_back', voided: 'voided', void: 'voided', refunded: 'refunded' };
    vm.invF = 'latest';
    function loadMoney(filter) {
        vm.moneyLoading = true;
        McMbrData.money(vm.club, vm.mid, filter).then(function (d) {
            vm.moneyLoading = false;
            if (!d || d.success === false) { vm.moneyErr = (d && d.message) || 'The money could not be loaded.'; return; }
            vm.moneyErr = null;
            vm.moneyD = d;
            (d.invoices || []).forEach(function (i) {
                i.st = ST[i.status] || (i.with_bank ? 'requested' : 'issued');
                i._w = McPay.WORDS[i.st] || ['muted', i.status, 'fa-circle'];
                i._k = /member/i.test(i.title || '') ? 'membership' : i.plane_log_sheet_id ? 'hire' : 'fee';
                i._payable = i.st === 'issued' || i.st === 'failed' || i.st === 'dd' || i.st === 'cancelled' || i.st === 'charged_back';
            });
            var s = d.summary || {};
            vm.due = (+s.to_pay || 0) + (+s.failed || 0);
            if (filter === 'latest' || !vm.dueN) { vm.dueN = (d.invoices || []).filter(function (i) { return i.st === 'issued' || i.st === 'failed'; }).length || (vm.due > 0 ? 1 : 0); }
            moneyWords();
            creditOffCheck();
        });
    }
    /* "Take credit off" (owner, 22 Nov 2026, E1: the club paid the member back itself, outside ToAviate): shown only when the
       money package's credit read says this person may and there is usable credit (credit held for a card payment stays) */
    var coSeq = 0;
    function creditOffCheck() {
        var my = ++coSeq;
        if (!vm.m || !+vm.m.user_id) { vm.creditOff = null; return; }
        McMoneyData.creditRead(vm.club, vm.m.user_id).then(function (d) {
            if (my !== coSeq) { return; }
            vm.creditOff = d && d.success !== false && d.can && d.can.take_off && +d.available > 0.004 ? { available: +d.available, currency: d.currency } : null;
        });
    }
    vm.takeCreditOff = function () {
        McCreditOff.open({ club_id: vm.club, user_id: vm.m.user_id, name: vm.m._name, onDone: function () { loadMoney(vm.invF); load(true); } });
    };
    function moneyWords() {
        /* account credit = members.balance (the money package's AccountCredit: what Add credit / Take credit off change and what
           pays the next invoices first) + any open credit note; it read the credit notes only, so a change never showed (22 Nov 2026) */
        var d = vm.moneyD, s = d.summary || {}, f = vm.first, failed = +s.failed || 0, due = vm.due, mand = d.mandate || {};
        var credit = Math.round(((+d.balance || 0) + (+s.credit || 0)) * 100) / 100;
        var none = d.pays_by === 'none', free = noPay();   /* none = no method on file; free = a free / passenger membership */
        vm.acct = {
            tone: due ? (failed ? 'bad' : 'warn') : credit ? 'good' : 'ok',
            k: due ? (failed ? f + ' owes' : 'To pay now') : credit ? 'In credit' : 'Nothing to pay now',
            ic: due ? (failed ? 'fa-times-circle' : 'fa-exclamation-circle') : credit ? 'fa-wallet' : 'fa-check-circle',
            v: McFmt.money(due || credit || 0, d.currency),
            s: due ? (failed ? 'The bank refused a direct debit' : 'Not collected by itself') : credit ? 'Used on ' + f + '’s next invoices, oldest first'
                : none && free ? 'Staff and free memberships have nothing to collect' : +s.next_dd ? 'The direct debit takes care of the rest'
                : none ? 'Every invoice is paid. No payment method yet, so the next one isn’t collected by itself' : 'Every invoice is paid'
        };
        vm.acctTiles = [
            { k: 'Next direct debit', icon: 'fa-university', v: +s.next_dd ? McFmt.money(s.next_dd, d.currency) : mand.on_file ? 'Nothing queued' : 'No direct debit', words: !+s.next_dd, quiet: !+s.next_dd, tone: +s.next_dd ? 'progress' : '',
                s: +s.next_dd ? 'Goes out with the next collection' : mand.on_file ? 'Nothing waits for the next collection' : none && free ? 'Not needed' : none ? 'No payment method yet' : 'Pays by card' },
            { k: 'With the bank', icon: 'fa-exchange-alt', v: +s.with_bank ? McFmt.money(s.with_bank, d.currency) : 'Nothing', words: !+s.with_bank, quiet: !+s.with_bank, tone: +s.with_bank ? 'progress' : '',
                s: +s.with_bank ? 'Requested, not confirmed yet' : 'No payment is being processed' },
            { k: 'Account credit', icon: 'fa-wallet', v: McFmt.money(credit, d.currency), quiet: !credit, tone: credit ? 'good' : '', s: credit ? 'Pays the next invoices first' : 'Cash or a bank transfer goes in as credit' }
        ];
        vm.refs = { acc: d.accounting_ref || '', num: d.membership_number || '' };
        vm.refs0 = angular.copy(vm.refs);
    }
    function loadMoneyExtras() {
        if (!vm.mach) {
            vm.mach = { st: 'loading' };
            McPayData.machine(vm.club).then(function (d) { vm.mach = { st: !d || d.success === false || !d.has ? 'none' : d.online ? 'online' : 'offline' }; });
        }
        if (!vm.pkgs) {
            vm.pkgs = [];
            McMbrData.packages(vm.m.user_id, vm.club).then(function (d) {
                var items = (d && angular.isArray(d.items)) ? d.items : [];
                vm.pkgs = items.filter(function (p) { return !+p.closed; }).map(function (p) {
                    var hd = +p.hours_dual || 0, hs = +p.hours_solo || 0, rd = +p.remaining_hours_dual || 0, rs = +p.remaining_hours_solo || 0;
                    return { title: p.title || 'Flying package', sub: 'Bought ' + McFmt.date(p.created_at) + (p.use_by ? ' · use by ' + McFmt.date(p.use_by) : ''),
                        bars: [hd ? { k: 'instruction', v: rd, of: hd, bar: '--v:' + Math.round(rd / hd * 100) + '%' } : null, hs ? { k: 'self-fly hire', v: rs, of: hs, bar: '--v:' + Math.round(rs / hs * 100) + '%' } : null].filter(Boolean) };
                });
            });
        }
    }
    vm.invFilter = function (f) { vm.invF = f; vm.invOpen = null; loadMoney(f); };
    vm.invCount = function (k) { var c = (vm.moneyD && vm.moneyD.counts) || {}; return +c[k] || 0; };
    vm.invToggle = function (i) {
        if (vm.invOpen === i.id) { vm.invOpen = null; return; }
        vm.invOpen = i.id;
        if (i._det === undefined) {
            i._det = null;
            McMbrData.invoice(vm.club, i.id).then(function (d) { i._det = d && d.success !== false ? d : { failed: true }; });
        }
    };
    vm.invNote = function (i) {
        var f = vm.first, det = (i._det && i._det.detail) || {};
        if (i.st === 'failed' || i.st === 'cancelled' || i.st === 'charged_back') { return { tone: 'bad', ic: 'fa-times-circle', b: 'The bank refused this direct debit' + (det.failed && det.failed.on ? ' on ' + McFmt.date(det.failed.on) : ''), t: (det.failed && det.failed.why ? ': ' + det.failed.why : '') + '. Take the payment another way, or ask the bank again.' }; }
        if (i.st === 'dd') { return { tone: 'info', ic: 'fa-university', t: 'Goes out with the next direct debit. Nothing to do, unless ' + f + ' would rather pay it now.' }; }
        if (i.st === 'requested' || i.st === 'requesting') { return { tone: 'info', ic: 'fa-university', t: 'Requested from ' + f + '’s bank' + (det.requested_on ? ' on ' + McFmt.date(det.requested_on) : '') + '; not confirmed yet.' }; }
        /* an issued invoice is never in the direct debit run (only `direct_debit` ones are): a mandate on file does not collect it */
        if (i.st === 'issued') { return { tone: 'warn', ic: 'fa-exclamation-circle', b: 'To pay.', t: vm.moneyD && vm.moneyD.card_on_file ? ' The club collects it from ' + f + '’s saved card, usually that evening, unless you take it now.'
            : vm.moneyD && vm.moneyD.mandate && vm.moneyD.mandate.on_file ? ' It is not on ' + f + '’s direct debit, so nothing collects it by itself.' : ' ' + f + ' has no payment method that collects it by itself.' }; }
        if (i.st === 'paid') { return { tone: 'good', ic: 'fa-check-circle', b: 'Paid' + (det.paid && det.paid.on ? ' on ' + McFmt.date(det.paid.on) : ''), t: det.paid && det.paid.how ? ' · ' + det.paid.how + '.' : '.' }; }
        return { tone: '', ic: 'fa-info-circle', t: i._w[1] + '.' };
    };
    vm.pdf = function (i) {
        var route = (i._det && i._det.pdf) || ('invoice_pdf/get_ad_hoc_invoice/' + i.id);
        McPayPdf(route, (i.number || 'invoice') + '.pdf');
    };
    function McPayPdf(route, name) {
        $http.get('/api/v1/' + route, { responseType: 'arraybuffer' }).then(function (res) {
            var ct = (res.headers && res.headers('content-type')) || '';
            if (/json/.test(ct)) { ToastService.error('Not downloaded', 'This invoice could not be opened.'); return; }
            var url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' })), a = document.createElement('a');
            a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
            $timeout(function () { URL.revokeObjectURL(url); }, 4000);
        }, function () { ToastService.error('Not downloaded', 'This invoice could not be opened.'); });
    }
    vm.openInAccounting = function (i) { $state.go('dashboard.manage_club.invoices', { q: i.number }); };
    /* final fix 11 (1 Dec 2026): the Money tab's second view, "Invoices and payments" (vm.st; js/v2/mc_members/mc_member_statement.js) */
    McMbrStatement.mount(vm, $scope);
    vm.take = function (ids) {
        McPay.take({ club_id: vm.club, user_id: vm.m.user_id, invoices: ids || undefined, name: vm.m._name,
            onDone: function () { vm.moneyD = null; loadMoney(vm.invF); load(true); } });
    };
    vm.addCredit = function () {
        McPay.record({ club_id: vm.club, user_id: vm.m.user_id, name: vm.m._name, onDone: function () { loadMoney(vm.invF); load(true); } });
    };
    vm.refsChanged = function () { return vm.refs && vm.refs0 && (vm.refs.acc !== vm.refs0.acc || vm.refs.num !== vm.refs0.num); };
    vm.refsSave = function () {
        var body = {};
        if (vm.refs.acc !== vm.refs0.acc) { body.accounting_ref = vm.refs.acc; }
        if (vm.refs.num !== vm.refs0.num) { body.membership_number = vm.refs.num; }
        if (!Object.keys(body).length) { return; }
        McMbrData.save(vm.club, vm.mid, body).then(function (d) {
            if (d && d.success) { vm.refs0 = angular.copy(vm.refs); ToastService.success('Saved', ''); load(true); return; }
            ToastService.handledInline(); ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    };

    /* ═════════ FLYING & TRAINING (member-training.js) ═════════ */
    function loadTraining() {
        vm.trLoading = true;
        McMbrData.training(vm.club, vm.mid).then(function (d) {
            vm.trLoading = false;
            if (!d || d.success === false) { vm.trErr = (d && d.message) || 'The training could not be loaded.'; return; }
            vm.trErr = null; vm.trD = d;
            trainWords();
        });
    }
    function trainWords() {
        var d = vm.trD, s = d.snapshot || null, courses = (s && s.courses) || [], f = vm.first;
        var c = courses.filter(function (x) { return +x.id === +s.focus_course_id; })[0] || courses[0] || null;
        vm.course = c;
        if (c) {
            var total = +c.lessons_total || 0, signed = +c.lessons_signed_off || 0, segs = [];
            for (var i = 1; i <= total; i++) { segs.push(i <= signed ? 'done' : i === signed + 1 ? 'next' : ''); }
            var weeks = c.first_flight ? Math.max(1, Math.round(-McFmt.daysFrom(c.first_flight) / 7)) : 0;
            vm.crs = { title: c.title, sub: f + '’s course at ' + vm.clubTitle + (c.first_flight ? ' · started ' + McFmt.date(c.first_flight) + (weeks > 0 ? ' · ' + weeks + ' weeks in' : '') : ''),
                signed: signed, total: total, pct: total ? Math.round(signed / total * 100) : 0, segs: segs };
            var o = d.objectives || {}, ps = d.pre_solo, ex = d.exams || {};
            vm.trTiles = [
                { k: 'Course hours', icon: 'fa-clock', v: McFmt.hm(+c.hours || 0), s: +c.records ? McFmt.plural(+c.records, 'flight') + ' on the course' : 'Nothing flown on this course yet' },
                { k: 'Objectives competent', icon: 'fa-star', v: (+o.competent || 0) + ' <span class="mbr-of">of ' + (+c.items_total || +o.graded || 0) + '</span>', tone: +o.to_revise ? 'attn' : '',
                    s: +o.to_revise ? McFmt.plural(+o.to_revise, 'objective') + ' still to revise' : +o.competent ? 'None waiting to be revised' : 'The latest grade on each objective of the course' },
                ps ? { k: 'Pre-solo checks', icon: 'fa-user-check', v: (+ps.done || 0) + ' <span class="mbr-of">of ' + (+ps.total || 0) + '</span>', s: !+ps.total ? 'None set for this course' : ps.all ? 'All done before the first solo' : McFmt.plural((+ps.total || 0) - (+ps.done || 0), 'check') + ' open before the first solo' } : null,
                { k: 'Exams', icon: 'fa-graduation-cap', v: (+ex.passed || 0) + ' <span class="mbr-of">of ' + (+ex.total || 0) + '</span>', s: (+ex.passed || 0) < (+ex.total || 0) ? McFmt.plural((+ex.total || 0) - (+ex.passed || 0), 'exam') + ' still to pass' : +ex.total ? 'All passed' : 'None recorded' }
            ].filter(Boolean);
        } else { vm.crs = null; vm.trTiles = null; }
        vm.lessons = ((s && s.recent_records) || []).map(function (r) {
            var mins = brakesMins(r.brakes_off, r.brakes_on);
            return { id: r.id, code: r.lesson_number || '', t: r.lesson_title || 'Flight', rem: String(r.general_remarks || '').replace(/\s*\[TPC import[^\]]*\]\s*/g, ' ').trim() || 'No remarks yet.',
                reg: r.registration || '', date: r.flight_date, ins: r.instructor || '', st: +r.awaiting_instructor_confirmation ? ['pend', 'To confirm', 'fa-pen'] : ['good', 'Signed off', 'fa-check'],
                time: mins != null ? Math.floor(mins / 60) + ':' + ('0' + (mins % 60)).slice(-2) : '' };
        });
        var nl = s && s.next_lesson;
        var nlp = nl ? String(nl.title || '').split(' - ') : [];
        vm.upNext = nl ? (nlp.length > 1 && nlp[0].length <= 6 ? { code: nlp[0], t: nlp.slice(1).join(' - '), s: nl.description || nl.course_reference || '' } : { code: '', t: nl.title, s: nl.description || nl.course_reference || '' }) : null;
        var b = d.next_booking;
        vm.booked = b ? { day: McFmt.day(b.start), time: McFmt.time(b.start), reg: b.registration, ins: b.instructor, inDays: McFmt.inDays(McFmt.daysFrom(b.start)) } : null;
        var months = d.flights_by_month || [], max = Math.max.apply(null, months.map(function (x) { return +x.flights || 0; }).concat([1]));
        vm.rhythm = { months: months.map(function (x, i) { var mm = +String(x.month).slice(5, 7); return { m: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mm - 1] || x.month, n: +x.flights || 0, h: '--h:' + Math.round((+x.flights || 0) / max * 68), now: i === months.length - 1 }; }),
            ago: d.last_flown ? Math.max(0, +d.days_since_last_flight || 0) : null, last: d.last_flown, n30: +d.flights_last_30_days || 0, any: months.some(function (x) { return +x.flights; }) || !!d.last_flown };
        vm.rhythm.agoWord = vm.rhythm.ago == null ? 'Not yet' : vm.rhythm.ago === 0 ? 'Today' : McFmt.plural(vm.rhythm.ago, 'day') + ' ago';
    }
    function brakesMins(a, b) {
        if (!a || !b) { return null; }
        var p = function (t) { var x = String(t).split(':'); return (+x[0] || 0) * 60 + (+x[1] || 0); }, m = p(b) - p(a);
        return m > 0 ? m : null;
    }
    vm.records = function () {
        var p = { club_id: vm.club, student_id: vm.m.user_id };
        if (vm.course) { p.course_id = vm.course.id; }
        $state.go('dashboard.manage_user.student_records', p);
    };
    vm.toFile = function () { $state.go('dashboard.manage_club.records_to_file'); };
    /* final fix 11 (1 Dec 2026): the Logbook tab (vm.lb; js/v2/mc_members/mc_member_logbook.js), read only */
    McMbrLogbook.mount(vm, $scope);
    vm.book = function () { $state.go('dashboard.bookings'); };

    /* ═════════ the Documents tab's data (McMemberDocsController reads vm.docsD and calls vm.reloadDocs) ═════════ */
    vm.reloadDocs = function () {
        return McMbrData.docs(vm.club, vm.mid).then(function (d) {
            if (!d || d.success === false) { vm.docsErr = refusal(d); return d; }
            vm.docsErr = null; vm.docsD = d;
            $scope.$broadcast('mbr:docs', d);
            return d;
        });
    };
    vm.afterDocs = function () { load(true); };

    /* ═════════ A TEMPORARY MEMBER (member-temp.js page / account / mergeDlg) ═════════ */
    function buildTemp() {
        var t = vm.d.temp || vm.m.temp || {}, s = M.src(t), since = vm.m.member_since || t.member_since || vm.m.membership_start;
        vm.tp = t; vm.tsrc = s;
        vm.tFacts = [{ k: 'Came from', v: s.t }, { k: 'Member since', v: McFmt.date(since) },
            { k: 'Bookings to come', v: +t.bookings_ahead || 'None' }, { k: 'Own account', v: t.invitation ? 'Invited ' + McFmt.day(t.invitation.sent_at) : 'Not yet' }];
        vm.tTiles = [{ k: 'Bookings', icon: 'fa-calendar-check', v: +t.bookings || 0, s: +t.bookings_ahead ? t.bookings_ahead + ' still to come' : 'None to come' },
            { k: 'Flights', icon: 'fa-plane', v: +t.flights || 0, s: +t.flights ? 'In the club’s flight log' : 'None yet' },
            { k: 'Training records', icon: 'fa-graduation-cap', v: +t.records || 0, s: +t.records ? 'Open them in Student records' : 'None yet' }];
        vm.tMail = t.real_email || '';
        vm.tWhoKv = [['Name', vm.m._name], ['Real email', vm.tMail || 'Not known yet', !vm.tMail, vm.tMail ? '' : 'Needed before they can be invited'],
            ['Member since', McFmt.date(since), false, t.source === 'bookedscheduler' ? 'From BookedScheduler' : ''], ['Placeholder sign-in', t.placeholder || '—', true, 'Nobody can sign in with it']];
        vm.tFromKv = t.source === 'bookedscheduler' ? [['In BookedScheduler', 'User ' + (t.bs_user_id || '—'), false, vm.tMail], ['Kept in step', 'Each sync files their BookedScheduler bookings here', false, '']]
            : [['Made on', t.source === 'training_import' ? 'Training → Missing students' : 'BookedScheduler sync', false, ''], ['Member since', McFmt.date(since), false, '']];
        vm.tMoves = [+t.bookings ? McFmt.plural(+t.bookings, 'booking') : '', +t.flights ? McFmt.plural(+t.flights, 'flight') : '', +t.records ? McFmt.plural(+t.records, 'training record') : ''].filter(Boolean).join(', ') || 'nothing yet';
        var inv = t.invitation;
        if (inv) {
            var ms = inv.membership || {}, ti = M.tierOf(vm.tiers, ms.id);
            vm.tInv = { at: inv.sent_at, to: inv.email, join: inv.mode === 'merge', steps: inv.mode === 'merge' ? ['Invited', 'Signs in', 'Records move', 'Member'] : ['Invited', 'Chooses a password', ms.payment_required ? 'Payment set up' : 'Accepts', 'Member'],
                kv: [['Sent to', inv.email || vm.tMail], ['Membership', ti ? ti.name : (ms.id ? 'Membership' : 'Not chosen'), false, ti ? M.tierPrice(ti) : ''], ['Starts', ms.term_start ? McFmt.date(ms.term_start) : '—'],
                    ['Ends', M.endTxt(ms.end), M.noEnd(ms.end)], ['First payment', ms.payment_required ? 'When they join' : 'Nothing now', false, ms.payment_required ? '' : 'Already paid up']] };
        } else { vm.tInv = null; }
        if (!vm.cv || vm.cv.mid !== vm.mid || vm.cv.sent) { cvReset(); }
    }
    function cvReset() {
        var t = vm.tp || {}, inv = t.invitation, ms = (inv && inv.membership) || {};
        vm.cv = { mid: vm.mid, tier: +(ms.id || t.membership_id) || 0, start: ms.term_start || McFmt.today(), end: ms.end || null, endOwn: !!ms.end, pay: inv ? !!ms.payment_required : null,
            other: false, email: '', err: {}, edit: false, given: !inv && !!t.membership_id };
        /* arriving from Invite a member → "Invite them into that record": the membership and start chosen there */
        try {
            var pre = JSON.parse($window.sessionStorage.getItem('mbr_invite_prefill') || 'null');
            if (pre && +pre.member_id === vm.mid && !inv) {
                $window.sessionStorage.removeItem('mbr_invite_prefill');
                if (+pre.tier) { vm.cv.tier = +pre.tier; vm.cv.given = false; }
                if (pre.start) { vm.cv.start = pre.start; }
                if (pre.email && !vm.tMail) { vm.cv.email = pre.email; }
            }
        } catch (e) { /* only a convenience */ }
    }
    vm.cvTier = function () { return M.tierOf(vm.tiers, vm.cv && vm.cv.tier); };
    vm.cvEnds = function () { var c = vm.cv; return !c ? null : c.endOwn ? c.end : M.expiry(vm.cvTier(), c.start); };
    vm.cvPriced = function () { var t = vm.cvTier(); return !!(t && t.term !== 'free' && t.price); };
    vm.cvPays = function () { var c = vm.cv; if (!c) { return false; } var e = vm.cvEnds(); return c.pay === null ? !(e && e > McFmt.today()) : c.pay; };
    vm.cvTierChanged = function () { vm.cv.endOwn = false; vm.cv.end = null; vm.cv.given = false; delete vm.cv.err.tier; };
    vm.cvAsk = function () { return vm.cv.other || !vm.tMail; };
    vm.cvTarget = function () { return vm.cvAsk() ? String(vm.cv.email || '').trim() : vm.tMail; };
    vm.cvOther = function (on) { vm.cv.other = on; vm.cv.err = {}; vm.confirm = null; if (on) { $timeout(function () { var i = document.getElementById('tmp-mail'); if (i) { i.focus(); } }, 0); } };
    vm.payHint = function (pays, end) {
        var up = !!end && end > McFmt.today();
        return pays ? (up ? 'They are asked to pay when they join, although the membership runs to ' + McFmt.date(end) + '.' : 'The period has ended, so the new one is paid for when they join.')
            : (up ? 'Paid up to ' + McFmt.date(end) + ': nothing is asked for now. They can skip adding a payment method, and are reminded before it renews.' : 'The period has ended, but nothing is asked for when they join.');
    };
    function cvValid() {
        var c = vm.cv, err = {}, to = vm.cvTarget();
        if (!c.tier) { err.tier = 'Choose a membership'; }
        if (!to) { err.email = 'Add their email: the invitation goes there'; }
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { err.email = 'That doesn’t look like an email address'; }
        c.err = err;
        return !Object.keys(err).length;
    }
    vm.cvJoinAsk = function () { if (cvValid()) { vm.confirm = 'tjoin'; } else { ToastService.warning('A few things to fill in first', ''); } };
    vm.cvSend = function (confirmMerge) {
        var c = vm.cv;
        if (!cvValid()) { vm.confirm = null; ToastService.warning('A few things to fill in first', ''); return; }
        var body = { membership_id: c.tier, term_start: c.start, require_payment: vm.cvPriced() && vm.cvPays() ? 1 : 0 };
        var end = vm.cvEnds(); if (end) { body.membership_ends = end; }
        if (vm.cvAsk() || c.other) { body.email = vm.cvTarget(); }
        if (confirmMerge) { body.confirm_merge = 1; }
        vm.busy.cv = true;
        McMbrData.tempInvite(vm.club, vm.mid, body).then(function (d) {
            vm.busy.cv = false; vm.confirm = null;
            if (d && d.success) {
                c.sent = true;
                if (vm.dlg && vm.dlg.k === 'merge') { vm.dlg = null; }
                if (d.merged || d.mode === 'merged') { ToastService.success('Merged into ' + ((d.existing_user && d.existing_user.name) || 'their account'), vm.tMoves + ' moved across.'); $state.go('dashboard.v2.mc_members'); return; }
                ToastService.success(d.resent ? 'Invitation sent again to ' + vm.cvTarget() : (d.mode === 'invite_existing' ? 'They already have an account: invitation to join sent' : 'Invitation sent to ' + vm.cvTarget()),
                    d.mode === 'invite_existing' ? 'The records move when they accept.' : '');
                load(true); return;
            }
            ToastService.handledInline();
            var e = d && d.error;
            if (e === 'MERGE_CONFIRM_REQUIRED') {
                var who = d.existing_user || {}, nm = who.name || ((who.first_name || '') + ' ' + (who.last_name || '')).trim() || 'that person';
                if (d.mode_if_confirmed === 'merged') { vm.dlg = { k: 'merge', owner: nm, mail: vm.cvTarget() }; return; }
                vm.cv.owner = nm; vm.confirm = 'tjoin'; return;
            }
            if (e === 'MEMBERSHIP_REQUIRED') { c.err.tier = 'Choose a membership'; return; }
            if (e === 'EMAIL_REQUIRED' || e === 'INVALID_EMAIL' || e === 'EMAIL_IN_USE') { c.err.email = (d && d.message) || 'That email can’t be used'; return; }
            ToastService.error('Not sent', (d && d.message) || 'Try again.');
        });
    };
    /* the red "Merge into …" (a member's e-mail): merged at once. The API asks for a membership even here; the member keeps their own */
    vm.mergeGo = function () {
        var g = vm.dlg, c = vm.cv || {}, first = vm.tiers.filter(function (t) { return !t.passenger_only; })[0];
        var tier = +c.tier || +(vm.tp && vm.tp.membership_id) || (first ? first.id : 0);
        var body = { membership_id: tier, term_start: c.start || McFmt.today(), confirm_merge: 1 };
        if (g.mail && g.mail !== vm.tMail) { body.email = g.mail; }
        g.busy = true;
        McMbrData.tempInvite(vm.club, vm.mid, body).then(function (d) {
            g.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success('Merged into ' + g.owner, vm.tMoves + ' moved across.'); $state.go('dashboard.v2.mc_members'); return; }
            ToastService.handledInline();
            vm.dlg = null;
            ToastService.error('Not merged', (d && d.message) || 'Try again.');
        });
    };
    vm.tResend = function () {
        var inv = vm.tInv; if (!inv) { return; }
        var ms = (vm.tp.invitation && vm.tp.invitation.membership) || {};
        if (!ms.id) { vm.tChange(true); return; }
        vm.busy.resend = true;
        var body = { membership_id: ms.id, term_start: ms.term_start || McFmt.today(), require_payment: ms.payment_required ? 1 : 0 };
        if (ms.end) { body.membership_ends = ms.end; }
        if (inv.to && inv.to !== vm.tMail) { body.email = inv.to; }
        McMbrData.tempInvite(vm.club, vm.mid, body).then(function (d) {
            vm.busy.resend = false;
            if (d && d.success) { ToastService.success('Invitation sent again to ' + (inv.to || vm.tMail), ''); load(true); return; }
            ToastService.handledInline(); ToastService.error('Not sent', (d && d.message) || 'Try again.');
        });
    };
    vm.tChange = function (on) { cvReset(); vm.cv.edit = !!on; vm.confirm = null; };
    vm.tCancelInv = function () {
        McMbrData.tempCancel(vm.club, vm.mid).then(function (d) {
            vm.confirm = null;
            if (d && d.success) { ToastService.success('Invitation cancelled', vm.first + ' stays a temporary member.'); cvReset(); load(true); return; }
            ToastService.handledInline(); ToastService.error('Not cancelled', (d && d.message) || 'Try again.');
        });
    };
    /* Correct: who this is */
    vm.tEditOn = function () { vm.tEdit = { first: vm.m.first_name || '', last: vm.m.last_name || '', email: vm.tMail, err: {} }; };
    vm.tEditSave = function () {
        var e = vm.tEdit, err = {}, mail = String(e.email || '').trim().toLowerCase();
        if (!String(e.first || '').trim() || !String(e.last || '').trim()) { err.name = 'First and last name are both needed'; }
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err.email = 'That doesn’t look like an email address'; }
        e.err = err;
        if (Object.keys(err).length) { return; }
        var body = {};
        if (e.first.trim() !== (vm.m.first_name || '')) { body.first_name = e.first.trim(); }
        if (e.last.trim() !== (vm.m.last_name || '')) { body.last_name = e.last.trim(); }
        if (mail !== (vm.tMail || '').toLowerCase()) { body.email = mail; }
        if (!Object.keys(body).length) { vm.tEdit = null; return; }
        e.busy = true;
        McMbrData.tempSave(vm.club, vm.mid, body).then(function (d) {
            e.busy = false;
            if (d && d.success) {
                vm.tEdit = null;
                var t = d.temp || {}, own = t.email_owner;
                if (t.email_status === 'existing_member' && own) { ToastService.warning('Saved', 'That email belongs to ' + own.name + ', who is already a member.'); }
                else { ToastService.success('Saved', ''); }
                vm.cv = null; load(true); return;
            }
            ToastService.handledInline();
            var c = d && d.error;
            if (c === 'EMAIL_TAKEN') { e.err.email = 'That email is already the real email of another temporary member' + (d.holder && d.holder.name ? ': ' + d.holder.name : ''); return; }
            if (c === 'INVALID_EMAIL') { e.err.email = 'That doesn’t look like an email address'; return; }
            if (c === 'VALIDATION_ERROR' && d.field === 'email') { e.err.email = d.message; return; }
            if (c === 'VALIDATION_ERROR') { e.err.name = d.message; return; }
            ToastService.error('Not saved', (d && d.message) || 'Try again.');
        });
    };
    vm.goBs = function () { $state.go('dashboard.manage_club.bs_sync'); };
    vm.goMissing = function () { $state.go('dashboard.manage_club.missing_students'); };

    /* ── start ── */
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };
    McMbrData.tiers(vm.club).then(function (t) {
        vm.tiers = t; vm.tierItems = M.tierItems(t); vm.tierItemsAll = M.tierItems(t, true);
        if (vm.d) { build(); }
    });
    load();
}
