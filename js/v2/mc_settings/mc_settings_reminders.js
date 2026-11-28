/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Settings › Reminders (package `settings`, 23 Nov 2026).
   Design: mockups/manage-club/settings-reminders.js (CSR) + section 11 of css/club-settings.css. The owner: "aircraft
   reminders + email-log need to live inside the club-settings page". ONE panel, <cst-reminders where="row | page">, drawn in
   two places: the setting row "Aircraft and paperwork reminders" opens it in place (All settings › Emails and reports), and
   the tab Reminders shows it full width:
     dashboard.v2.mc_settings_reminders   /manage_club/settings/reminders?kind   (v1 dashboard.manage_club.reminders)
   "Who hears about what, and when": the six kinds the app has, ONE status each, the next run by name; a kind opens to who ·
   when (a line of dots: tap the times, type one, or drag) · the e-mail as it will read. Times are a draft until "Save the
   times" (before → after and what changes at the next run, from the server); adding someone, a person's own times and a
   kind switched back ON save at once; switching a kind off, and pausing or taking off the last person told, ask first.
   Who: the read's can_change (Ops staff, admins, super admins); anyone else who reads Settings reads this.
   Contract: mockups/v2-build/manage-club/settings23-be.md. Styles: css/v2/mc-settings.css section 12 (prefix cst-).
   This file: the state, McSetRemData (the API), McSetPanels (Esc between the page and its panels), <cst-reminders>,
   <cst-tl> (the line of dots) and <mc-reminders-told> (the aircraft page's "who is told" line).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_settings_reminders', { url: '/manage_club/settings/reminders?kind', templateUrl: 'views/v2/mc_settings/settings.html',
        controller: 'McSettingsController', controllerAs: 'vm', reloadOnSearch: false, data: { mcArea: 'admin', mcOpen: ['ops', 'accounting'], page: 'reminders' } });
    DesignRoutesProvider.map('dashboard.manage_club.reminders', 'dashboard.v2.mc_settings_reminders');
}]);

/* ═════════════ McSetPanels — Esc, between the Settings page and a panel inside it ═════════════
   The page's own Esc closes its dialog, then the open setting, then the search. A panel (Reminders, Emails sent) has things of
   its own to close first (a dialog, a person's own times, an opened kind or e-mail): it registers a function that closes ONE
   thing and answers true, and the page asks it before closing the setting. */
app.factory('McSetPanels', McSetPanels);
McSetPanels.$inject = [];
function McSetPanels() {
    var list = [];
    return {
        add: function (fn) { list.push(fn); return function () { var i = list.indexOf(fn); if (i > -1) { list.splice(i, 1); } }; },
        esc: function () { for (var i = list.length - 1; i >= 0; i--) { if (list[i]()) { return true; } } return false; },
        /* a search another panel asks Emails sent to make ("See them in Emails sent"): read once by <cst-emails> */
        ask: null
    };
}

/* ═════════════ McSetRemData — the API ═════════════ every call resolves: the body, or { success: false, error, message } */
app.factory('McSetRemData', McSetRemData);
McSetRemData.$inject = ['$http'];
function McSetRemData($http) {
    function base(club) { return '/api/v1/manage_club/v2/settings/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.' };
    }
    return {
        read: function (club) { return $http.get(base(club) + '/reminders').then(ok, bad); },
        setKind: function (club, k, body) { return $http.put(base(club) + '/reminders/' + encodeURIComponent(k), body).then(ok, bad); },
        impact: function (club, k, offs) { return $http.get(base(club) + '/reminders/' + encodeURIComponent(k) + '/impact?offs=' + encodeURIComponent(offs.join(','))).then(ok, bad); },
        test: function (club, k) { return $http.post(base(club) + '/reminders/' + encodeURIComponent(k) + '/test', {}).then(ok, bad); },
        usual: function (club, ids) { return $http.post(base(club) + '/reminders/usual', { user_ids: ids }).then(ok, bad); },
        people: function (club, q) { return $http.get(base(club) + '/reminder_people' + (q ? '?q=' + encodeURIComponent(q) : '')).then(ok, bad); },
        add: function (club, kind, userId) { return $http.post(base(club) + '/reminder_people', { kind: kind, user_id: userId }).then(ok, bad); },
        edit: function (club, row, body) { return $http.put(base(club) + '/reminder_people/' + (+row || 0), body).then(ok, bad); },
        remove: function (club, row, confirm) { return $http['delete'](base(club) + '/reminder_people/' + (+row || 0) + (confirm ? '?confirm=1' : '')).then(ok, bad); },
        told: function (club) { return $http.get(base(club) + '/reminders_told').then(ok, bad); }
    };
}

/* ═════════════ <cst-reminders where="row | page" open-kind="…" on-changed="…()"> ═════════════ */
app.directive('cstReminders', cstRemindersDirective);
cstRemindersDirective.$inject = [];
function cstRemindersDirective() {
    return { restrict: 'E', scope: { where: '@', openKind: '=?', onChanged: '&?' }, bindToController: true, controllerAs: 'rm',
        controller: 'CstRemindersController', templateUrl: 'views/v2/mc_settings/_reminders.html' };
}

app.controller('CstRemindersController', CstRemindersController);
CstRemindersController.$inject = ['$scope', '$state', '$timeout', '$q', '$window', 'ToastService', 'McClub', 'McFmt', 'McPick', 'McPickLists', 'McSetRemData', 'McSetPanels'];
function CstRemindersController($scope, $state, $timeout, $q, $window, ToastService, McClub, McFmt, McPick, McPickLists, McSetRemData, McSetPanels) {
    var rm = this, D = McSetRemData, timers = [];
    /* what only the page knows about each kind (settings-reminders.js KINDS): its icon and the one line of what it is */
    var META = {
        aircraft_maintenance: { ic: 'fa-wrench', s: 'The date the next check is due. After it, the aircraft’s release to service no longer covers it.' },
        aircraft_hours: { ic: 'fa-tachometer-alt', s: 'Flying hours left before the next check.' },
        aircraft_arc: { ic: 'fa-clipboard-check', s: 'The airworthiness review certificate of an aircraft on a CofA.' },
        aircraft_certificate: { ic: 'fa-file-contract', s: 'Only a certificate with an end date, such as a permit to fly. A CofA itself does not run out.' },
        aircraft_insurance: { ic: 'fa-umbrella', s: 'The aircraft’s insurance certificate.' },
        aircraft_radio_licence: { ic: 'fa-broadcast-tower', s: 'The aircraft’s radio licence.' }
    };
    var SUGG = { days: [90, 60, 30, 14, 7, 3, 1, 0], hours: [20, 10, 5, 2, 1] };
    rm.club = McClub.id();
    rm.where = rm.where === 'row' ? 'row' : 'page';
    rm.loading = true; rm.err = null; rm.d = null;
    rm.view = 'kind'; rm.VIEWS = [['kind', 'By kind', 'fa-layer-group'], ['person', 'By person', 'fa-user']];
    rm.open = null; rm.own = null; rm.showRun = false; rm.dlg = null;
    rm.drafts = {}; rm.addIn = {}; rm.addErr = {}; rm.tests = {}; rm.pick = {}; rm.pickAll = { v: '' };
    rm.kinds = []; rm.people = []; rm.byPerson = []; rm.entered = null; rm.popped = null;

    function later(fn, ms) { var t = $timeout(fn, ms); timers.push(t); return t; }
    function fail(res) { return !res || res.success === false; }
    function inline(res) { ToastService.handledInline(); return (res && res.message) || 'Not saved. Please try again.'; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function desc(a, b) { return b - a; }
    function list(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function same(a, b) { return angular.toJson(a) === angular.toJson(b); }

    /* ───── words (the server's Models\McSettingsReminders::offs_words / offs_short, for a draft not saved yet) ───── */
    function offsWords(offs, unit) {
        var o = offs.slice().sort(desc);
        if (unit === 'hours') { return 'when ' + list(o.map(String)) + ' flying hour' + (o.length === 1 && o[0] === 1 ? ' is' : 's are') + ' left'; }
        var nums = o.filter(function (n) { return n > 0; }), day = o.indexOf(0) > -1;
        var s = nums.length ? list(nums.map(String)) + ' day' + (nums.length === 1 && nums[0] === 1 ? '' : 's') + ' before' : '';
        return s + (day ? (s ? ', and on the day' : 'on the day') : '');
    }
    function offsShort(offs, unit) {
        var o = offs.slice().sort(desc);
        if (unit === 'hours') { return o.map(function (n) { return n + ' h'; }).join(' · '); }
        var nums = o.filter(function (n) { return n > 0; });
        return (nums.length ? nums.join(' · ') + (nums.length === 1 && nums[0] === 1 ? ' day' : ' days') : '') + (o.indexOf(0) > -1 ? (nums.length ? ' · ' : '') + 'on the day' : '');
    }
    function chipLabel(v, unit) { return unit === 'hours' ? v + ' h' : v === 0 ? 'On the day' : v + (v === 1 ? ' day' : ' days'); }
    function whenRun(day, today) {
        var n = McFmt.daysFrom ? Math.round((McFmt.pd(day) - McFmt.pd(today)) / 86400000) : 1;
        return (n === 0 ? 'today' : n === 1 ? 'tomorrow, ' + McFmt.day(day) : McFmt.day(day));
    }
    rm.day = function (ymd) { return McFmt.day(ymd); };

    /* ───── the lists the template draws (built here, never in a binding) ───── */
    function whyWords(x) {
        if (x.why === 'left') { return 'Is no longer a member: not told.'; }
        if (x.why === 'muted') { return 'Has switched off reminder and notification e-mails, so gets none of these. Only ' + x.first + ', or ToAviate staff, can switch them back on.'; }
        // mail3, 24 Nov 2026: the old member import's stand-in (a0@toaviate.com …) is not a temporary member to invite
        if (x.why === 'no_address' && x.stand_in) { return 'Has only a stand-in address from an old import: ask ToAviate to put the real address on the account.'; }
        if (x.why === 'no_address') { return x.stub ? 'Has no real e-mail address yet (an imported account): invite them from their page, in Members, Temporary.' : 'Has no e-mail address: add one on their page.'; }
        return '';
    }
    function refresh() {
        var d = rm.d; if (!d) { return; }
        var ro = !d.can_change;
        rm.ro = ro;
        rm.kinds = (d.kinds || []).map(function (K) {
            var m = META[K.k] || { ic: 'fa-bell', s: '' }, dr = rm.drafts[K.k] || null, offs = dr || K.offs;
            var o = { k: K.k, name: K.name, short: K.short, words: K.words, unit: K.unit, on: K.on, ic: m.ic, s: m.s, tone: K.tone, status: K.status, sentence: K.sentence,
                saved: K.offs, offs: offs, changed: !!dr, def: K.def, defShort: K.def_short, isDef: same(offs, K.def), told: K.told, mail: K.mail, next: K.next, src: K };
            o.nextWords = K.next ? 'Next: ' + K.next.reg + ', ' + (K.unit === 'hours' ? K.next.hours + ' h left' : (K.next.remaining === 0 ? 'today' : K.next.remaining === 1 ? 'tomorrow' : 'in ' + K.next.remaining + ' days')) : 'Nothing coming due';
            o.nowWords = K.on ? 'Now: ' + offsWords(offs, K.unit) + '.' : 'Switched off.';
            o.chips = SUGG[K.unit].concat(offs.filter(function (v) { return SUGG[K.unit].indexOf(v) < 0; })).sort(desc).map(function (v) { return { v: v, on: offs.indexOf(v) > -1, t: chipLabel(v, K.unit) }; });
            o.who = (K.who || []).map(function (x) {
                var base = x.own || K.offs;
                return { row: x.row_id, uid: x.user_id, name: x.name, first: x.first, email: x.email, role: x.role, ins: x.instructor, initials: initials(x.name), on: x.on, own: x.own, ownShort: x.own_short,
                    warn: whyWords(x), you: x.you, off: !x.on || !!whyWords(x),
                    chips: SUGG[K.unit].concat(base.filter(function (v) { return SUGG[K.unit].indexOf(v) < 0; })).sort(desc).map(function (v) { return { v: v, on: base.indexOf(v) > -1, t: chipLabel(v, K.unit) }; }) };
            });
            o.fallbackNote = !K.who.length && d.fallback ? fallbackNote(d.fallback) : (!K.who.length ? { tone: 'bad', html: '<b>Nobody is chosen</b>, and nobody is on file as having set up the club. Add the people who should be told.' } : null);
            o.joinDue = K.next ? (K.unit === 'hours' ? K.next.hours + ' flying hours left' : 'due ' + McFmt.day(K.next.due)) : 'nothing coming due';
            o.joinWho = K.on && K.told.length ? list(K.told) : 'nobody';
            o.tl = { k: K.k, unit: K.unit, offs: offs, saved: K.offs, ro: ro || !K.on };
            o.mini = { k: K.k, unit: K.unit, offs: K.offs, saved: K.offs, mini: true };
            return o;
        });
        var bad = rm.kinds.filter(function (K) { return K.tone === 'bad'; }).length;
        rm.badWords = bad ? bad + (bad === 1 ? ' kind reaches' : ' kinds reach') + ' nobody' : 'Every kind that is on reaches someone';
        /* the next run */
        var j = d.job || {}, r = d.run;
        rm.nextK = j.on ? 'Next: ' + whenRun(j.day, j.today) + ' at ' + j.time : 'The reminders job is switched off';
        rm.run = r ? { emails: r.emails, words: r.emails ? r.emails + (r.emails === 1 ? ' e-mail' : ' e-mails') + ' about ' + r.aircraft + ' aircraft.' : '', people: r.people || [],
            after: r.after ? ' The next: ' + r.after.reg + ', ' + r.after.kind_words + ', on ' + McFmt.day(r.after.day) + '.' : '' } : null;
        /* by person */
        var ids = [], by = {};
        rm.kinds.forEach(function (K) { K.who.forEach(function (x) {
            if (!by[x.uid]) { by[x.uid] = { uid: x.uid, name: x.name, role: x.role, ins: x.ins, initials: x.initials, muted: /switched off/.test(x.warn), rows: [] }; ids.push(x.uid); }
            by[x.uid].rows.push({ k: K.k, ic: K.ic, short: K.short, t: !K.on ? 'Off for everyone' : !x.on ? 'Paused' : offsShort(x.own || K.saved, K.unit) + (x.own ? ' (own times)' : '') });
        }); });
        rm.byPerson = ids.map(function (id) { return by[id]; });
        rm.heading = rm.view === 'person' ? { t: 'Who is told about what', s: 'Each person, and the kinds they hear about.' } : { t: 'The six kinds', s: 'Open one to choose who is told, and when.' };
        rm.morg = (d.morg || []).map(function (m) { return { name: m.name, n: m.aircraft }; });
        rm.sentWords = d.sent_30 + (d.sent_30 === 1 ? ' aircraft reminder' : ' aircraft reminders') + ' sent in the last 30 days.';
        /* reminders the mail service did not take (owner, 23 Nov 2026): said here, the first five in words */
        var failed = d.failed || [];
        rm.failed = failed.slice(0, 5).map(function (f) {
            return { name: f.name, what: 'the ' + f.kind_words + ' reminder' + (f.reg ? ' about ' + f.reg : ''), when: McFmt.day(String(f.at || '').slice(0, 10)), why: f.why, next: f.next };
        });
        rm.failedMore = Math.max(0, failed.length - rm.failed.length);
        rm.failedWords = failed.length === 1 ? 'One reminder could not be sent.' : failed.length + ' reminders could not be sent.';
        rm.fresh = !d.set;
        rm.freshNote = d.fallback ? d.fallback.name : null;
    }
    function fallbackNote(f) {
        var gone = f.why === 'left', bad = !!f.why;
        var tail = gone ? (f.was_member ? ', and who left the club' + (f.left_on ? ' on ' + McFmt.date(f.left_on) : '') + '.' : ', and who is not a member of the club.')
            : f.why === 'muted' ? ', and who has switched reminder e-mails off.' : f.why === 'no_address' ? ', and who has no e-mail address.' : '.';
        return { tone: bad ? 'bad' : 'warn', html: '<b>Nobody is chosen.</b> Today the e-mail goes to ' + esc(f.name) + ', who set up the club' + tail + ' Add the people who should be told.' };
    }
    function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase(); }

    /* ───── loading ───── */
    function take(d, keepDrafts) {
        rm.d = d; rm.err = null;
        if (!keepDrafts) { rm.drafts = {}; }
        // a draft the saved times have caught up with is no draft
        angular.forEach(rm.drafts, function (v, k) { var K = (d.kinds || []).filter(function (x) { return x.k === k; })[0]; if (!v || !K || same(v, K.offs)) { delete rm.drafts[k]; } });
        refresh();
        if (rm.onChanged && rm.told) { rm.onChanged(); }
        rm.told = true;
    }
    function load() {
        rm.loading = !rm.d; rm.err = null;
        return D.read(rm.club).then(function (d) {
            rm.loading = false;
            if (fail(d)) { rm.err = { text: d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER' ? (d.message || 'The club’s staff can see this.') : 'Nothing has changed. Check your connection, then try again.', retry: !(d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') }; return; }
            rm.told = false;
            take(d);
            if (rm.openKind && rm.kinds.some(function (K) { return K.k === rm.openKind; })) { rm.goKind(rm.openKind); }
        });
    }
    rm.retry = function () { rm.d = null; load(); };
    function loadPeople() {
        if (rm.peopleAsked || rm.ro) { return; }
        rm.peopleAsked = true;
        D.people(rm.club).then(function (res) {
            if (fail(res)) { rm.peopleAsked = false; return; }
            rm.staff = toPick(res.people);
            rm.members = res.members || 0;
            rm.more = res.members > res.people.length ? 'Showing the club’s staff: keep typing to find any of the ' + res.members + ' members' : '';
            pickLists();
        });
    }
    function toPick(people) {
        return McPickLists.people((people || []).map(function (p) {
            return { v: String(p.user_id), name: p.name, sub: p.role + (p.muted ? ' · has switched off reminder e-mails' : p.stand_in ? ' · only a stand-in address' : p.stub ? ' · no real e-mail address yet' : p.no_address ? ' · no e-mail address' : ''), email: p.email, grp: p.group, instructor: !!p.instructor };
        }));
    }
    function pickLists() {
        rm.lists = {};
        rm.kinds.forEach(function (K) {
            var have = {}; K.who.forEach(function (x) { have[String(x.uid)] = 1; });
            rm.lists[K.k] = (rm.staff || []).filter(function (p) { return !have[p.v]; });
        });
    }
    rm.find = function (k) {
        return function (q) {
            return D.people(rm.club, q).then(function (res) {
                if (fail(res)) { return []; }
                var have = {}; if (k) { (rm.kinds.filter(function (K) { return K.k === k; })[0] || { who: [] }).who.forEach(function (x) { have[String(x.uid)] = 1; }); }
                return toPick(res.people).filter(function (p) { return !have[p.v]; });
            });
        };
    };
    rm.finders = {};
    ['aircraft_maintenance', 'aircraft_hours', 'aircraft_arc', 'aircraft_certificate', 'aircraft_insurance', 'aircraft_radio_licence', ''].forEach(function (k) { rm.finders[k || 'all'] = rm.find(k); });

    /* ───── opening things ───── */
    function scrollTo(id) {
        later(function () {
            var el = document.getElementById(id); if (!el) { return; }
            var top = el.getBoundingClientRect().top;
            if (top < 80 || top > $window.innerHeight - 160) { $window.scrollTo(0, Math.max(0, top + $window.pageYOffset - 100)); }
        }, 60);
    }
    rm.toggle = function (k) {
        if (rm.open === k) { rm.open = null; rm.own = null; return; }
        rm.goKind(k);
    };
    rm.goKind = function (k) {
        rm.view = 'kind'; rm.open = k; rm.own = null; rm.entered = k;
        refresh(); loadPeople(); pickLists();
        scrollTo('rmk-' + rm.where + '-' + k);
        later(function () { if (rm.entered === k) { rm.entered = null; } }, 900);
    };
    rm.setView = function (v) { rm.view = v; rm.open = null; rm.own = null; refresh(); if (v === 'person') { loadPeople(); } };
    rm.toggleRun = function () { rm.showRun = !rm.showRun; };
    rm.asPage = function () { $state.go('dashboard.v2.mc_settings_reminders'); };
    rm.jobTimes = function () { $state.go('dashboard.v2.mc_settings', { '#': 'send-times' }); };
    rm.seeSent = function () { McSetPanels.ask = { kind: 'aircraft_reminder', period: '30' }; $state.go('dashboard.v2.mc_settings_emails', { q: null }, { reload: 'dashboard.v2.mc_settings_emails' }); };
    rm.openPlane = function (id) { if (+id) { $state.go('dashboard.v2.mc_aircraft', { plane_id: id, tab: 'docs' }); } };
    function guard() { if (rm.ro) { ToastService.warning((rm.d.who_can || 'The club’s admins') + ' change this', ''); return true; } return false; }

    /* ───── when: the draft of times ───── */
    function draft(k) { var K = kind(k); return (rm.drafts[k] || K.saved).slice(); }
    function kind(k) { return rm.kinds.filter(function (x) { return x.k === k; })[0]; }
    function setDraft(k, cur, popped) {
        var K = kind(k); cur.sort(desc);
        if (same(cur, K.saved)) { delete rm.drafts[k]; } else { rm.drafts[k] = cur; }
        rm.popped = popped != null ? k + '|' + popped : null;
        refresh();
        if (rm.popped) { later(function () { rm.popped = null; }, 500); }
    }
    rm.chip = function (K, v) {
        if (guard()) { return; }
        var cur = draft(K.k), i = cur.indexOf(v);
        if (i > -1) { if (cur.length === 1) { ToastService.warning('Keep one time at least, or switch these reminders off', ''); return; } cur.splice(i, 1); setDraft(K.k, cur); return; }
        if (cur.length >= rm.d.max_times) { ToastService.warning('Up to ' + rm.d.max_times + ' times for one kind', ''); return; }
        cur.push(v); setDraft(K.k, cur, v);
    };
    rm.addOff = function (K) {
        var raw = String(rm.addIn[K.k] || '').trim(), n = +raw, max = K.unit === 'hours' ? rm.d.max_hours : rm.d.max_days, cur = draft(K.k);
        rm.addErr[K.k] = '';
        if (raw === '' || !/^\d+$/.test(raw) || n > max) { rm.addErr[K.k] = 'A whole number from 0 to ' + max; return; }
        if (cur.indexOf(n) > -1) { rm.addErr[K.k] = 'That time is already on the line'; return; }
        if (cur.length >= rm.d.max_times) { rm.addErr[K.k] = 'Up to ' + rm.d.max_times + ' times for one kind'; return; }
        cur.push(n); rm.addIn[K.k] = ''; setDraft(K.k, cur, n);
    };
    rm.addKey = function (e, K) { if (e.keyCode === 13) { e.preventDefault(); rm.addOff(K); } };
    rm.moved = function (k, from, to) {
        if (guard()) { return; }
        var cur = draft(k).filter(function (x) { return x !== from; });
        if (cur.indexOf(to) < 0) { cur.push(to); }
        setDraft(k, cur);
        later(function () { var el = document.getElementById('tl-' + rm.where + '-' + k + '-' + to); if (el) { el.focus(); } }, 30);
    };
    rm.useDef = function (K) { setDraft(K.k, K.def.slice()); };
    rm.discard = function (K) { delete rm.drafts[K.k]; refresh(); ToastService.success('Back to the saved times', ''); };
    rm.saveTimes = function (K) {
        var to = rm.drafts[K.k]; if (!to) { return; }
        var dlg = ask({ eyebrow: 'Aircraft and paperwork reminders', title: 'Change when ' + K.words + ' reminders go?', sub: 'For everyone on the club’s times. People with their own times keep them.',
            rows: [[esc(K.short), esc(offsShort(K.saved, K.unit)), esc(offsShort(to, K.unit))]], fx: [], counting: true, btn: 'Save the times', steps: ['Saving the times'],
            go: function () { return D.setKind(rm.club, K.k, { offs: to, expect: K.saved }); },
            after: function (res) { delete rm.drafts[K.k]; take(res, true); ToastService.success(K.short + ': the new times are saved', ''); } });
        D.impact(rm.club, K.k, to).then(function (res) {
            if (rm.dlg !== dlg) { return; }
            dlg.counting = false;
            var fx = [];
            if (!fail(res)) {
                var run = res.run || {}, when = run.on ? '<b>' + esc(whenRun(run.day, rm.d.job.today).replace(/^t/, 'T')) + ' at ' + esc(run.time) + '</b>' : '';
                if (!run.on) { fx.push(['fa-pause-circle', 'careful', 'The reminders job is switched off: nothing goes until it is on again.']); }
                else if (res.extra && res.extra.length) { fx.push(['fa-paper-plane', 'careful', when + ' the new times send: ' + res.extra.map(function (x) { return esc(String(x).replace(/\.\s*$/, '')); }).join('; ') + '.']); }
                else { fx.push(['fa-check', 'ok', 'Nothing extra goes at the next run.' + (res.next ? ' The next under these times: ' + esc(res.next.reg) + ' on ' + esc(McFmt.day(res.next.day)) + '.' : '')]); }
                if (res.lost && res.lost.length) { fx.push(['fa-minus-circle', 'careful', 'The next run’s reminder about ' + esc(list(res.lost)) + ' no longer goes.']); }
            }
            fx.push(['fa-redo', 'quiet', 'A reminder already sent is never sent again.']);
            dlg.fx = fx;
        });
    };

    /* ───── a kind on / off ───── */
    rm.kindOn = function (K) {
        if (guard()) { return; }
        if (!K.on) {
            return D.setKind(rm.club, K.k, { on: true }).then(function (res) {
                if (fail(res)) { ToastService.error('Not saved', (res && res.message) || ''); return; }
                take(res, true); ToastService.success(K.short + ' reminders are on again', '');
            });
        }
        ask({ tone: 'warn', eyebrow: 'Aircraft and paperwork reminders', title: 'Switch off ' + K.words + ' reminders?', sub: K.s, rows: [[esc(K.short), 'On', 'Off']],
            fx: [['fa-user-slash', 'no', '<b>Nobody is told</b> when ' + esc(K.words) + ' comes due' + (K.next ? ', ' + esc(K.next.reg) + '’s included (' + esc(K.joinDue) + ').' : '.')],
                ['fa-plane', 'quiet', 'Each aircraft’s page still shows the date. The people and times are kept for when it is on again.']],
            btn: 'Switch it off', danger: true, no: 'Keep it on', steps: ['Switching it off'],
            go: function () { return D.setKind(rm.club, K.k, { on: false }); },
            after: function (res) { take(res, true); ToastService.warning(K.short + ' reminders are off', ''); } });
    };

    /* ───── who: add, pause, take off, own times ───── */
    function addedToast(res, name, words) {
        var a = res.added || {};
        if (a.muted) { ToastService.warning(name + ' is added, but has switched off reminder e-mails', ''); }
        else if (a.no_address) { ToastService.warning(name + ' is added, but has no e-mail address', ''); }
        else { ToastService.success(words, ''); }
    }
    rm.addPerson = function (K, v) {
        if (!v || guard()) { return; }
        rm.pick[K.k] = '';
        return D.add(rm.club, K.k, +v).then(function (res) {
            if (fail(res)) { ToastService.error('Not added', (res && res.message) || ''); return; }
            take(res, true); pickLists();
            addedToast(res, res.added.name, res.added.name + ' is told about ' + K.words + ' from the next run');
        });
    };
    rm.addAll = function (v) {
        if (!v || guard()) { return; }
        rm.pickAll.v = '';
        return D.add(rm.club, 'all', +v).then(function (res) {
            if (fail(res)) { ToastService.error('Not added', (res && res.message) || ''); return; }
            take(res, true); pickLists();
            var n = res.added.kinds;
            if (!n) { ToastService.warning(res.added.name + ' already hears about every kind', ''); return; }
            addedToast(res, res.added.name, res.added.name + ' is told about ' + n + (n === 1 ? ' more kind' : ' more kinds'));
        });
    };
    function lastOne(K, x, last, pause, go) {
        var none = !!last.none, f = last.fallback;
        var line = !none ? '<b>Nobody is told</b> when ' + esc(K.words) + ' comes due.'
            : f ? 'With nobody chosen, it goes to <b>' + esc(f.name) + '</b>, who set up the club' + (f.why === 'left' ? ' and has left: in effect, nobody.' : f.why ? ', and who gets none: in effect, nobody.' : '.')
                : '<b>Nobody is told</b> when ' + esc(K.words) + ' comes due.';
        ask({ tone: 'warn', eyebrow: 'Aircraft and paperwork reminders', title: (pause ? 'Pause ' : 'Stop telling ') + x.first + '?', sub: x.name + ' is the only person told about ' + K.words + '.',
            rows: [['Who is told', esc(x.name), none ? 'Nobody chosen' : 'Nobody']],
            fx: [['fa-user-slash', (none && f && !f.why) ? 'careful' : 'no', line], ['fa-exclamation-circle', 'careful', (none && f && !f.why) ? 'Choose someone when you can: the kind shows as “Not chosen yet”.' : 'It is listed under “Needs you” until someone is told.']],
            btn: (pause ? 'Pause ' : 'Stop telling ') + x.first, no: 'Keep ' + x.first, steps: ['Saving'], go: go,
            after: function (res) { take(res, true); pickLists(); ToastService.success(pause ? x.name + ' is paused for ' + K.words : x.name + ' is no longer told about ' + K.words, ''); } });
    }
    rm.pause = function (K, x) {
        if (guard()) { return; }
        var to = !x.on;
        return D.edit(rm.club, x.row, { on: to }).then(function (res) {
            if (res && res.error === 'CONFIRM_REQUIRED' && res.last) { ToastService.handledInline(); lastOne(K, x, res.last, true, function () { return D.edit(rm.club, x.row, { on: false, confirm: true }); }); return; }
            if (fail(res)) { ToastService.error('Not saved', (res && res.message) || ''); return; }
            take(res, true);
            ToastService.success(to ? x.name + ' is told again' : x.name + ' is paused for ' + K.words, '');
        });
    };
    rm.drop = function (K, x) {
        if (guard()) { return; }
        return D.remove(rm.club, x.row, false).then(function (res) {
            if (res && res.error === 'CONFIRM_REQUIRED' && res.last) { ToastService.handledInline(); lastOne(K, x, res.last, false, function () { return D.remove(rm.club, x.row, true); }); return; }
            if (fail(res)) { ToastService.error('Not saved', (res && res.message) || ''); return; }
            take(res, true); pickLists();
            ToastService.success(x.name + ' is no longer told about ' + K.words, '');
        });
    };
    rm.ownToggle = function (K, x) { if (rm.ro) { return; } var id = K.k + '|' + x.row; rm.own = rm.own === id ? null : id; };
    rm.ownChip = function (K, x, v) {
        var cur = (x.own || K.saved).slice(), i = cur.indexOf(v);
        if (i > -1) { if (cur.length === 1) { ToastService.warning('Keep one time at least', ''); return; } cur.splice(i, 1); }
        else { if (cur.length >= rm.d.max_times) { ToastService.warning('Up to ' + rm.d.max_times + ' times', ''); return; } cur.push(v); }
        cur.sort(desc);
        return D.edit(rm.club, x.row, { own: same(cur, K.saved) ? null : cur }).then(function (res) {
            if (fail(res)) { ToastService.error('Not saved', (res && res.message) || ''); return; }
            take(res, true); ToastService.success('Saved: ' + x.first + '’s times', '');
        });
    };
    rm.ownClub = function (K, x) {
        return D.edit(rm.club, x.row, { own: null }).then(function (res) {
            if (fail(res)) { ToastService.error('Not saved', (res && res.message) || ''); return; }
            take(res, true); ToastService.success(x.name + ' is back on the club’s times', '');
        });
    };

    /* ───── send me a test ───── */
    rm.test = function (K) {
        if (guard()) { return; }
        var me = rm.d.me || {}, addr = me.email || 'your address';
        ask({ eyebrow: 'Aircraft and paperwork reminders', title: 'Send yourself a test?', sub: 'The ' + K.words + ' reminder, marked TEST, to ' + addr + ' only.', rows: [],
            fx: [['fa-paper-plane', 'quiet', 'It lists what is really coming due' + (K.mail && K.mail.sample ? ' (nothing yet, so a made-up line)' : '') + '. Nobody else gets anything, and nothing is marked as sent.'],
                ['fa-inbox', 'quiet', 'It is listed in Emails sent.']],
            btn: 'Send me the test', icon: 'fa-paper-plane', no: 'Not now', steps: ['Building the e-mail', 'Sending it to ' + addr],
            go: function () { return D.test(rm.club, K.k); },
            after: function (res) {
                rm.tests[K.k] = { logged: !!res.logged_only };
                ToastService.success(res.logged_only ? 'Kept in Emails sent (test system)' : 'Sent to ' + res.to, '');
                D.read(rm.club).then(function (d) { if (!fail(d)) { take(d, true); } });
            } });
    };
    rm.seeTest = function () { McSetPanels.ask = { kind: 'aircraft_reminder', period: 'today' }; $state.go('dashboard.v2.mc_settings_emails', { q: null }, { reload: 'dashboard.v2.mc_settings_emails' }); };

    /* ───── a brand-new club: ToAviate's usual reminders ───── */
    rm.usual = function () {
        if (guard()) { return; }
        var dlg = rm.dlg = { k: 'usual', who: [], list: rm.staff || [], run: false, step: 0, err: '', steps: ['Saving who is told', 'Saving the times'],
            rows: rm.kinds.map(function (K) { return [esc(K.short), '', esc(offsShort(K.def, K.unit))]; }), fx: [] };
        var fill = function () {
            dlg.list = rm.staff || [];
            if (!dlg.who.length) { dlg.who = dlg.list.filter(function (p) { return /super admin/i.test(p.s || ''); }).map(function (p) { return p.v; }); }
            usualFx();
        };
        if (rm.staff) { fill(); } else { D.people(rm.club).then(function (res) { if (!fail(res)) { rm.staff = toPick(res.people); } if (rm.dlg === dlg) { fill(); } }); }
        usualFx();
    };
    function usualFx() {
        var D2 = rm.dlg; if (!D2 || D2.k !== 'usual') { return; }
        var names = D2.who.map(function (v) { return McPickLists.label(D2.list, v); });
        D2.fx = [['fa-user-check', D2.who.length ? 'ok' : 'no', D2.who.length ? '<b>' + esc(list(names)) + '</b> ' + (names.length === 1 ? 'is' : 'are') + ' e-mailed about all six, from the next run.' : 'Nobody is chosen yet.'],
            ['fa-plane', 'quiet', rm.d.fleet ? 'Reminders start as each aircraft’s dates come within the times.' : 'Nothing is sent until an aircraft is added with its documents.']];
    }
    rm.usualWho = function () { usualFx(); };
    rm.usualGo = function () {
        var d = rm.dlg; if (!d || d.run || !d.who.length) { return; }
        runDlg(d, function () { return D.usual(rm.club, d.who.map(Number)); }, function (res) { take(res); pickLists(); ToastService.success('The reminders are set up', ''); });
    };

    /* ───── the dialog (before → after, what it does, the runway) ───── */
    function ask(o) {
        rm.dlg = { k: 'confirm', eyebrow: o.eyebrow, title: o.title, sub: o.sub || '', rows: o.rows || [], fx: o.fx || [], counting: !!o.counting, btn: o.btn, icon: o.icon || 'fa-check',
            danger: !!o.danger, tone: o.tone || '', no: o.no || 'Leave it as it is', steps: o.steps || ['Saving'], step: 0, run: false, err: '', go: o.go, after: o.after };
        later(function () { var b = document.getElementById('cst-rm-dlg-go'); if (b) { b.focus(); } }, 80);
        return rm.dlg;
    }
    function runDlg(d, go, after) {
        d.run = true; d.err = ''; d.step = 0;
        var t0 = Date.now();
        later(function () { if (rm.dlg === d && d.run && d.steps.length > 1 && d.step === 0) { d.step = 1; } }, 650);
        $q.when(go()).then(function (res) {
            if (rm.dlg !== d) { return; }
            if (fail(res)) {
                d.run = false; d.step = 0;
                if (res && res.error === 'CHANGED_ELSEWHERE') { d.err = 'Someone changed these times while you had them open. Close this and look again.'; ToastService.handledInline(); load(); }
                else { d.err = inline(res); }
                return;
            }
            d.step = d.steps.length;
            later(function () { if (rm.dlg === d) { rm.dlg = null; } after(res); }, Math.max(250, 900 - (Date.now() - t0)));
        });
    }
    rm.confirm = function () { var d = rm.dlg; if (!d || d.run || !d.go || d.counting) { return; } runDlg(d, d.go, d.after); };
    rm.closeDlg = function () { if (rm.dlg && rm.dlg.run) { return; } rm.dlg = null; };
    rm.scrim = function (e) { if (e && e.target === e.currentTarget) { rm.closeDlg(); } };

    /* Esc closes ONE thing of the panel's before the page closes the setting */
    var off = McSetPanels.add(function () {
        if (rm.dlg) { rm.closeDlg(); return true; }
        if (rm.own) { rm.own = null; return true; }
        if (rm.open) { rm.open = null; return true; }
        return false;
    });
    $scope.$on('$destroy', function () { off(); timers.forEach(function (t) { $timeout.cancel(t); }); });

    if (!+rm.club) { rm.loading = false; rm.err = { text: 'Pick your club in the header, then open this again.', retry: false }; } else { load(); }
}

/* ═════════════ <cst-tl model="{k, unit, offs, saved, ro, mini}" where enter pop on-move="…(from, to)"> ═════════════
   A line from "60 days before" to the day it is due, a dot per time (settings-reminders.js timeline). Dots are placed on a
   square-root scale so the last days have room. A dot is dragged along the line (a mouse or a finger) or moved a day at a
   time with the arrow keys when it has the focus; the times under the line are the way without dragging. Built by hand (not
   ng-repeat) so a drag never fights the digest and the entrance plays once, when the kind opens. */
app.directive('cstTl', cstTlDirective);
cstTlDirective.$inject = [];
function cstTlDirective() {
    function desc(a, b) { return b - a; }
    function scaleMax(offs, unit) { var m = Math.max.apply(null, offs.concat([0])); return unit === 'hours' ? Math.max(10, m) : Math.max(60, m); }
    function pos(v, max) { return ((1 - Math.sqrt(Math.min(v, max) / max)) * 100).toFixed(2); }
    function name(v, unit) { return unit === 'hours' ? v + ' flying hours left' : v === 0 ? 'on the day' : v + (v === 1 ? ' day' : ' days') + ' before'; }
    function el(tag, cls) { var e = document.createElement(tag); if (cls) { e.className = cls; } return e; }
    return {
        restrict: 'E',
        scope: { model: '=', where: '@', enter: '=?', pop: '=?', onMove: '&?' },
        link: function (scope, element) {
            var root = element[0], max = 60, unit = 'days', limit = 365;
            function build() {
                var m = scope.model || {}, offs = (m.offs || []).slice().sort(desc), saved = m.saved || offs, mini = !!m.mini, ro = !!m.ro || mini;
                unit = m.unit === 'hours' ? 'hours' : 'days'; limit = unit === 'hours' ? 500 : 365;
                max = scaleMax(offs.concat(saved), unit);
                while (root.firstChild) { root.removeChild(root.firstChild); }
                var wrap = el(mini ? 'span' : 'div', 'cst-tl' + (mini ? ' cst-tl--mini' : ''));
                if (mini) { wrap.setAttribute('aria-hidden', 'true'); }
                var track = el(mini ? 'span' : 'div', 'cst-tl__track');
                if (!mini) { var fill = el('span', 'cst-tl__fill'); fill.style.setProperty('--x', pos(Math.max.apply(null, offs.concat([0])), max) + '%'); track.appendChild(fill); }
                offs.forEach(function (v, i) {
                    var d = el(mini ? 'span' : 'button', 'cst-tl__dot' + (saved.indexOf(v) < 0 ? ' cst-tl__dot--new' : '') + (scope.enter && !mini ? ' cst-tl__dot--in' : '') + (scope.pop === m.k + '|' + v ? ' cst-tl__dot--pop' : ''));
                    d.style.setProperty('--x', pos(v, max) + '%'); d.style.setProperty('--i', i);
                    d.setAttribute('data-val', v);
                    if (!mini) {
                        d.type = 'button'; d.id = 'tl-' + (scope.where || 'page') + '-' + m.k + '-' + v;
                        d.setAttribute('aria-label', name(v, unit) + (ro ? '' : ': drag, or use the arrow keys, to move it'));
                        if (ro) { d.setAttribute('data-ro', ''); d.tabIndex = -1; }
                    }
                    var n = el('span', 'cst-tl__n');
                    if (unit === 'days' && v === 0) { var f = el('i', 'fas fa-flag'); f.setAttribute('aria-hidden', 'true'); n.appendChild(f); } else { n.appendChild(document.createTextNode(String(v))); }
                    d.appendChild(n); track.appendChild(d);
                });
                if (!mini) {
                    saved.filter(function (v) { return offs.indexOf(v) < 0; }).forEach(function (v) {
                        var g = el('span', 'cst-tl__ghost'); g.style.setProperty('--x', pos(v, max) + '%'); g.title = name(v, unit) + ': taken off, not saved yet'; track.appendChild(g);
                    });
                }
                var due = el('span', 'cst-tl__due');
                if (!mini) { due.title = unit === 'hours' ? 'The check' : 'The day it is due'; var di = el('i', 'fas ' + (unit === 'hours' ? 'fa-wrench' : 'fa-calendar-check')); di.setAttribute('aria-hidden', 'true'); due.appendChild(di); }
                track.appendChild(due);
                wrap.appendChild(track);
                if (!mini) {
                    var ticks = (unit === 'hours' ? [max, 5, 2, 1, 0] : [max, 30, 14, 7, 3, 1, 0]).filter(function (t, i) { return i === 0 || t < max; });
                    var tk = el('div', 'cst-tl__ticks');
                    ticks.forEach(function (t, i) {
                        var s = el('span'); s.style.setProperty('--x', pos(t, max) + '%');
                        s.appendChild(document.createTextNode(i === 0 ? (unit === 'hours' ? t + ' h left' : t + ' days before') : t === 0 ? (unit === 'hours' ? 'Check' : 'Due') : (unit === 'hours' ? t + ' h' : String(t))));
                        tk.appendChild(s);
                    });
                    wrap.appendChild(tk);
                }
                root.appendChild(wrap);
            }
            scope.$watch('model', build, true);
            scope.$watch('pop', function (n, o) { if (n !== o && n) { build(); } });

            function values(except) { return [].map.call(root.querySelectorAll('.cst-tl__dot'), function (x) { return +x.getAttribute('data-val'); }).filter(function (x) { return x !== except; }); }
            function commit(from, to) { if (from === to || !scope.onMove) { return; } scope.$apply(function () { scope.onMove({ from: from, to: to }); }); }
            root.addEventListener('pointerdown', function (ev) {
                var dot = ev.target.closest ? ev.target.closest('.cst-tl__dot') : null;
                if (!dot || dot.hasAttribute('data-ro') || dot.tagName !== 'BUTTON') { return; }
                var track = root.querySelector('.cst-tl__track'), from = +dot.getAttribute('data-val'), cur = from, taken = values(from), moved = false;
                try { dot.setPointerCapture(ev.pointerId); } catch (e) { }
                function at(x) { var r = track.getBoundingClientRect(), f = Math.max(0, Math.min(1, (x - r.left) / r.width)); return Math.max(0, Math.min(limit, Math.round(max * Math.pow(1 - f, 2)))); }
                function move(e) {
                    if (!moved && Math.abs(e.clientX - ev.clientX) < 4) { return; }
                    if (!moved) { moved = true; dot.classList.add('cst-tl__dot--drag'); }
                    e.preventDefault();
                    var v = at(e.clientX); if (v === cur || taken.indexOf(v) > -1) { return; }
                    cur = v; dot.style.setProperty('--x', pos(v, max) + '%');
                    var n = dot.querySelector('.cst-tl__n'); n.textContent = unit === 'days' && v === 0 ? '0' : String(v);
                }
                function up() {
                    dot.removeEventListener('pointermove', move); dot.removeEventListener('pointerup', up); dot.removeEventListener('pointercancel', up);
                    dot.classList.remove('cst-tl__dot--drag');
                    if (moved && cur !== from) { commit(from, cur); } else if (moved) { build(); }
                }
                dot.addEventListener('pointermove', move); dot.addEventListener('pointerup', up); dot.addEventListener('pointercancel', up);
            });
            root.addEventListener('keydown', function (ev) {
                var dot = ev.target.closest ? ev.target.closest('.cst-tl__dot') : null;
                if (!dot || dot.hasAttribute('data-ro') || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) { return; }
                var from = +dot.getAttribute('data-val'), step = ev.key === 'ArrowLeft' ? 1 : -1, to = Math.max(0, Math.min(limit, from + step)), taken = values(from);
                ev.preventDefault();
                while (taken.indexOf(to) > -1 && to > 0 && to < limit) { to += step; }
                if (taken.indexOf(to) < 0) { commit(from, to); }
            });
        }
    };
}

/* ═════════════ <mc-reminders-told club="…"> — the aircraft page's "who is told" line ═════════════
   One quiet line under an aircraft's certificates (Ops › Aircraft › Documents): who the club tells when each date comes due,
   with "Change who" → Settings › Reminders. Read only; draws nothing when the read is refused or fails. */
app.directive('mcRemindersTold', mcRemindersToldDirective);
mcRemindersToldDirective.$inject = ['$state', 'McSetRemData'];
function mcRemindersToldDirective($state, McSetRemData) {
    var ORDER = [['aircraft_arc', 'ARC'], ['aircraft_certificate', 'CofA or permit'], ['aircraft_insurance', 'Insurance'], ['aircraft_radio_licence', 'Radio licence'], ['aircraft_maintenance', 'Check by date'], ['aircraft_hours', 'Check by hours']];
    return {
        restrict: 'E',
        scope: { club: '=' },
        template: '<div class="cst-join cst-join--told" ng-if="rows.length"><span class="cst-join__k"><i class="fas fa-bell" aria-hidden="true"></i>Who is told when these come due</span>' +
            '<span class="cst-told"><span class="cst-told__i" ng-repeat="r in rows" ng-class="{\'cst-told__i--bad\': r.bad}"><b>{{ r.t }}</b> {{ r.w }}</span></span>' +
            '<button type="button" class="ta-link cst-told__go" ng-click="go()" no-busy-guard>{{ can ? \'Change who\' : \'See the reminders\' }}<i class="fas fa-arrow-right" aria-hidden="true"></i></button></div>',
        link: function (scope) {
            scope.rows = [];
            scope.go = function () { $state.go('dashboard.v2.mc_settings_reminders', { kind: null }); };
            scope.$watch('club', function (c) {
                if (!+c) { scope.rows = []; return; }
                McSetRemData.told(c).then(function (res) {
                    if (!res || res.success === false || !res.kinds) { scope.rows = []; return; }
                    scope.can = !!res.can_change;
                    scope.rows = ORDER.map(function (o) { var k = res.kinds[o[0]]; return k ? { t: o[1] + ':', w: k.words, bad: k.tone === 'bad' } : null; }).filter(Boolean);
                });
            });
        }
    };
}
