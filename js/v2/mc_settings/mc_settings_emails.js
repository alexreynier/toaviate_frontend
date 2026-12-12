/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Settings › Emails sent (package `settings`, 23 Nov 2026).
   Design: mockups/manage-club/settings-emails.js (CSE) + section 11 of css/club-settings.css. ONE panel,
   <cst-emails where="row | page">, drawn in two places: the setting row "Every email the club has sent" opens it in place,
   and the tab Emails sent shows it full width:
     dashboard.v2.mc_settings_emails   /manage_club/settings/emails?q   (v1 dashboard.manage_club.email_log)
   It starts from the question people bring ("Sam says he never got it"): a search (a member, an address, a subject; the
   server searches), the period, four figures that add up and filter, the kinds as chips, then the e-mails by day with ONE
   plain status each. An e-mail opens in place to who · when · what · how it was sent · what happened and what to do next ·
   the text as sent. Beside the list: "Coming up" (who the next automatic e-mails go to: worked out by the server, nothing is
   sent) and "Why someone may not get one".
   Who sees what is the SERVER's (scope): admins and super admins everything with its text and Send it again; Ops staff the
   list without the text; Accounting staff the money e-mails. Sign-in and account e-mails are never here.
   Honest about delivery: until the mail service's delivery feed is on (the read's tracking.on) an e-mail is "Sent" (handed to
   the mail service), never "Delivered", and the figures say so. A test system shows "Logged only".
   Contract: mockups/v2-build/manage-club/settings23-be.md. Styles: css/v2/mc-settings.css section 12 (prefix cst-).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_settings_emails', { url: '/manage_club/settings/emails?q', templateUrl: 'views/v2/mc_settings/settings.html',
        controller: 'McSettingsController', controllerAs: 'vm', reloadOnSearch: false, data: { mcArea: 'admin', mcOpen: ['ops', 'accounting'], page: 'emails' } });
    DesignRoutesProvider.map('dashboard.manage_club.email_log', 'dashboard.v2.mc_settings_emails');
}]);

/* ═════════════ McSetMailData — the API ═════════════ every call resolves: the body, or { success: false, error, message } */
app.factory('McSetMailData', McSetMailData);
McSetMailData.$inject = ['$http'];
function McSetMailData($http) {
    function base(club) { return '/api/v1/manage_club/v2/settings/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.' };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    return {
        read: function (club, p) { return $http.get(base(club) + '/emails' + qs(p)).then(ok, bad); },
        one: function (club, id) { return $http.get(base(club) + '/emails/' + (+id || 0)).then(ok, bad); },
        again: function (club, id) { return $http.post(base(club) + '/emails/' + (+id || 0) + '/resend', {}).then(ok, bad); },
        coming: function (club) { return $http.get(base(club) + '/emails_coming').then(ok, bad); }
    };
}

/* ═════════════ <cst-emails where="row | page" q="…"> ═════════════ */
app.directive('cstEmails', cstEmailsDirective);
cstEmailsDirective.$inject = [];
function cstEmailsDirective() {
    return { restrict: 'E', scope: { where: '@', q: '=?' }, bindToController: true, controllerAs: 'ml',
        controller: 'CstEmailsController', templateUrl: 'views/v2/mc_settings/_emails.html' };
}

app.controller('CstEmailsController', CstEmailsController);
CstEmailsController.$inject = ['$scope', '$state', '$timeout', '$q', '$window', '$element', 'ToastService', 'McClub', 'McFmt', 'McSetMailData', 'McSetPanels', 'TaClock'];
function CstEmailsController($scope, $state, $timeout, $q, $window, $element, ToastService, McClub, McFmt, McSetMailData, McSetPanels, TaClock) {
    var ml = this, D = McSetMailData, timers = [], seq = 0, PAGE = 20;
    var KIND_IC = { booking_reminder: 'fa-calendar-day', bookings: 'fa-calendar-check', money: 'fa-pound-sign', aircraft_reminder: 'fa-bell', instructor_summary: 'fa-chalkboard-teacher',
        nightly_report: 'fa-paper-plane', joining: 'fa-user-plus', vouchers: 'fa-ticket-alt', training: 'fa-graduation-cap', safety: 'fa-shield-alt', flying: 'fa-plane', other: 'fa-envelope' };
    var DEC = { send: ['good', 'Will get it'], muted: ['muted', 'Not sent: muted'], off: ['muted', 'Not sent: switched off'], noaddr: ['warn', 'Not sent: no address'],
        noreal: ['warn', 'Not sent: no real address yet'],
        inactive: ['bad', 'Not sent: bounced before'], left: ['bad', 'Not sent: left the club'] };
    var GROUP_WORDS = { ok: 'delivered', fail: 'that did not arrive', held: 'not sent', wait: 'sent', logged: 'logged only' };
    ml.club = McClub.id();
    ml.where = ml.where === 'row' ? 'row' : 'page';
    ml.loading = true; ml.err = null; ml.d = null;
    ml.f = { q: '', period: '7', kind: '', st: '' };
    ml.rows = []; ml.groups = []; ml.open = null; ml.det = {}; ml.entered = null; ml.dlg = null; ml.fresh = null;
    ml.PERIODS = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days']];
    ml.TRY = ['bounced', 'invoice', 'not sent', 'invitation'];
    ml.up = { open: null, list: null, err: false };
    ml.busy = false;

    function later(fn, ms) { var t = $timeout(fn, ms); timers.push(t); return t; }
    function fail(res) { return !res || res.success === false; }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function N(n) { return (+n || 0).toLocaleString('en-GB'); }
    function P(n, w, ws) { return N(n) + ' ' + (+n === 1 ? w : (ws || w + 's')); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    /* an email_log time is UTC ('Y-m-d H:i:s') → the CLUB's clock (TaClock.clubOf, 12 Dec 2026: it was the viewer's own zone, so
       abroad the time and the server's day heading, the UK day, disagreed); a Date whose local fields are the club's digits */
    function utc(s) {
        var c = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(String(s || '')) ? TaClock.clubOf(s) : '';
        return c ? McFmt.pd(c) : null;
    }
    function hm(s) { var d = utc(s); return d ? p2(d.getHours()) + ':' + p2(d.getMinutes()) : ''; }
    function dayHead(ymd) { var n = McFmt.daysFrom(ymd); return (n === 0 ? 'Today · ' : n === -1 ? 'Yesterday · ' : '') + McFmt.day(ymd); }

    /* ───── the lists the template draws ───── */
    function row(m) {
        return { id: m.id, at: hm(m.at), day: m.day, name: m.who.name, email: m.who.email || 'no address', ins: m.who.instructor, initials: m.who.initials, known: m.who.known,
            subject: m.subject, kind: m.kind, kindWords: m.kind_words, kindIc: KIND_IC[m.kind] || 'fa-envelope', st: m.st, tone: m.tone, status: m.status, again: m.again, fresh: ml.fresh === m.id,
            doubt: !!m.doubt };   // mail3: the address is still marked "possibly incorrect" on the person's account
    }
    function group() {
        var out = [], by = {}, days = (ml.d && ml.d.days) || {};
        ml.rows.forEach(function (r) {
            if (!by[r.day]) { by[r.day] = { day: r.day, head: dayHead(r.day), n: P(days[r.day] || 0, 'e-mail'), rows: [] }; out.push(by[r.day]); }
            by[r.day].rows.push(r);
        });
        ml.groups = out;
    }
    function tiles() {
        var d = ml.d, c = d.figures, st = ml.f.st, sent = c.ok + c.fail + c.wait;
        var num = function (v) { return '<span class="cst-num">' + N(v) + '</span>'; };
        var held = { k: 'Not sent', v: num(c.held), s: 'The member switched them off, or has no address', act: 'st', av: 'held', on: st === 'held', icon: 'fa-bell-slash', id: 'held' };
        // the first figure's line names EVERY part, so it adds up on screen whatever the mix (a test system that once really
        // sent, a live one holding a few logged rows): the parts no tile of that layout shows are added here
        var logged = c.logged ? ' · ' + N(c.logged) + ' logged only' : '';
        // a test system: every e-mail is "Logged only" (three figures). Rows the mail service did report on are still counted as they are
        if (d.test && c.logged >= c.ok + c.wait) {
            ml.tilesCls = 'mc-tiles--3 mc-tiles--lead';
            ml.tiles = [{ k: 'E-mails', v: num(c.all), s: N(c.logged) + ' logged only · ' + N(c.held) + ' not sent' + (c.fail ? ' · ' + N(c.fail) + ' did not arrive' : '') + (c.ok + c.wait ? ' · ' + N(c.ok + c.wait) + ' sent' : ''), act: 'st', av: '', on: !st, icon: 'fa-envelope', id: 'all' },
                { k: 'Logged only', v: num(c.logged), s: 'Kept here, never sent: this is the test system', act: 'st', av: 'logged', on: st === 'logged', icon: 'fa-flask', id: 'logged' }, held];
            return;
        }
        ml.tilesCls = 'mc-tiles--4 mc-tiles--lead';
        var fails = { k: 'Did not arrive', v: num(c.fail), s: 'Bounced, blocked as spam, or refused', act: 'st', av: 'fail', on: st === 'fail', icon: 'fa-exclamation-circle', tone: c.fail ? 'bad' : '', id: 'fail' };
        if ((!d.tracking || !d.tracking.on) && !c.ok) {
            // the delivery feed is not on: "Sent" is all that is known, and the page says so (never "Delivered")
            ml.tiles = [{ k: 'E-mails', v: num(c.all), s: N(c.wait + c.ok) + ' sent · ' + N(c.fail) + ' did not arrive · ' + N(c.held) + ' not sent' + logged, act: 'st', av: '', on: !st, icon: 'fa-envelope', id: 'all' },
                { k: 'Sent', v: num(c.wait + c.ok), s: 'Handed to the mail service. Whether they arrived is not tracked yet', act: 'st', av: 'wait', on: st === 'wait', icon: 'fa-paper-plane', id: 'wait' }, fails, held];
            return;
        }
        ml.tiles = [{ k: 'E-mails', v: num(c.all), s: N(c.ok) + ' delivered · ' + N(c.fail) + ' did not arrive · ' + N(c.held) + ' not sent' + (c.wait ? ' · ' + N(c.wait) + ' sent, no word back' : '') + logged, act: 'st', av: '', on: !st, icon: 'fa-envelope', id: 'all' },
            { k: 'Delivered', v: num(c.ok), s: (sent ? Math.round(c.ok / sent * 100) : 0) + '% of those sent' + (c.opened ? ' · ' + N(c.opened) + ' opened' : ''), act: 'st', av: 'ok', on: st === 'ok', icon: 'fa-check-circle', id: 'ok' }, fails, held];
    }
    function card() {
        var p = ml.d.person;
        if (!p) { ml.person = null; return; }
        var c = p.figures, parts = [c.ok ? c.ok + ' delivered' : '', c.fail ? c.fail + ' did not arrive' : '', c.held ? c.held + ' not sent' : '', c.logged ? c.logged + ' logged only' : '', c.wait ? c.wait + ' sent' : ''].filter(Boolean);
        ml.person = { name: p.name, first: p.first || p.name, email: p.email || 'No e-mail address', ins: p.instructor, initials: p.initials, bad: p.bad, memberId: p.member_id,
            pill: p.bad ? ['bad', 'E-mails not arriving'] : c.all ? ['good', ml.d.tracking && ml.d.tracking.on ? 'E-mails arriving' : 'E-mails sent'] : ['muted', 'Nothing sent'],
            sum: (c.all ? P(c.all, 'e-mail') + ' in this period: ' + parts.join(', ') + '.' : 'Nothing was sent to ' + (p.first || p.name) + ' in this period.')
                + (p.bad ? ' The address looks wrong: correct it on ' + (p.first || p.name) + '’s page.' : p.fixed ? ' The address has been corrected since.' : ''),
            prefs: (p.prefs || []).map(function (x) { return { tone: x.tone, words: x.words, since: x.since ? 'since ' + McFmt.day(x.since) : '' }; }),
            last: p.last ? p.last.status.charAt(0).toLowerCase() + p.last.status.slice(1) + ', ' + McFmt.day(McFmt.ymd(utc(p.last.at))) : '',
            lastNote: p.bad ? 'Not arriving: correct the address' : c.all ? 'See their page for their switches' : '' };
    }
    function why() {
        var w = ml.d.why, L = [];
        if (!w) { ml.why = null; return; }
        var names = function (x) { return '<b>' + esc(x.names.join(', ')) + (x.more ? ' and ' + x.more + ' more' : '') + '</b>'; };
        if (w.muted.n) { L.push(['fa-user-slash', names(w.muted) + ' switched off every reminder and notification e-mail. Only they, or ToAviate staff, switch them back on.']); }
        var off = [];
        if (w.reminders_off.n) { off.push(names(w.reminders_off) + ' switched off booking reminders'); }
        if (w.summary_off.n) { off.push(names(w.summary_off) + ' switched off the instructors’ summary'); }
        if (off.length) { L.push(['fa-bell-slash', off.join('; ') + '. An admin can switch them back on, on the member’s page.']); }
        if (w.no_address.n) { L.push(['fa-at', names(w.no_address) + ' ' + (w.no_address.n === 1 ? 'has' : 'have') + ' no e-mail address.']); }
        // imported (temporary) members: their account has a stand-in login, never sent to (owner, 23 Nov 2026)
        if (w.no_real_address && w.no_real_address.n) { L.push(['fa-user-clock', names(w.no_real_address) + ' ' + (w.no_real_address.n === 1 ? 'has' : 'have') + ' no real e-mail address yet: the account was imported and nobody has invited them. Invite them from Members, Temporary.']); }
        // the old member import's stand-ins, a0@toaviate.com … (mail3, 24 Nov 2026: owner "yes placeholders"): not temporary members
        if (w.stand_in && w.stand_in.n) { L.push(['fa-user-clock', names(w.stand_in) + ' ' + (w.stand_in.n === 1 ? 'has' : 'have') + ' only a stand-in address from an old import, so nothing is sent to ' + (w.stand_in.n === 1 ? 'it' : 'them') + '. Ask ToAviate to put the real address on the account.']); }
        if (w.bouncing.n) { L.push(['fa-exclamation-triangle', names(w.bouncing) + '’s address' + (w.bouncing.n === 1 ? ' bounces.' : 'es bounce.')]); }
        ml.why = L;
    }
    function refresh() {
        var d = ml.d; if (!d) { return; }
        ml.scope = d.scope;
        ml.side = d.scope !== 'money';
        tiles(); card(); why(); group();
        ml.kinds = [{ k: '', t: 'All kinds', n: d.kinds_all, ic: '' }].concat((d.kinds || []).map(function (k) { return { k: k.k, t: k.words, n: k.n, ic: KIND_IC[k.k] || 'fa-envelope' }; }));
        ml.filtered = !!(ml.f.q || ml.f.kind || ml.f.st);
        ml.showing = 'Showing ' + N(ml.rows.length) + ' of ' + N(d.shown);
        var label = ml.f.st ? GROUP_WORDS[ml.f.st] : '';
        ml.empty = { title: ml.f.q ? 'No e-mail matches “' + ml.f.q + '”' + (label ? ' ' + label : '') : 'No e-mail ' + (label || 'here'),
            text: (ml.f.period === '30' ? 'In the last 30 days.' : ml.f.period === 'today' ? 'Today.' : 'In the last 7 days.') + ' Sign-in codes and password e-mails are never listed here.' };
    }
    function countUp() {
        if ($window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
        later(function () {
            [].forEach.call($element[0].querySelectorAll('.cst-num'), function (el) {
                var to = +String(el.textContent).replace(/[^\d]/g, ''), t0 = null;
                if (!(to > 0)) { return; }
                var step = function (t) {
                    if (t0 === null) { t0 = t; }
                    var f = Math.min(1, (t - t0) / 520);
                    el.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString('en-GB');
                    if (f < 1) { $window.requestAnimationFrame(step); } else { el.textContent = to.toLocaleString('en-GB'); }
                };
                $window.requestAnimationFrame(step);
            });
        }, 30);
    }

    /* ───── loading ───── */
    function params(more) {
        var p = { q: ml.f.q, period: ml.f.period, kind: ml.f.kind, st: ml.f.st, limit: PAGE };
        if (more && ml.d && ml.d.next) { p.before = ml.d.next; }
        return p;
    }
    function load(opts) {
        opts = opts || {};
        var mine = ++seq;
        ml.busy = true; ml.err = null;
        if (!ml.d) { ml.loading = true; }
        return D.read(ml.club, params(false)).then(function (d) {
            if (mine !== seq) { return; }
            ml.busy = false; ml.loading = false;
            if (fail(d)) {
                var refused = d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER';
                ml.err = { text: refused ? (d.message || 'The club’s staff can see this.') : 'Nothing has changed. Check your connection, then try again.', retry: !refused };
                return;
            }
            ml.d = d; ml.open = null;
            ml.rows = (d.rows || []).map(row);
            refresh();
            if (opts.count) { countUp(); }
            if (ml.side && !ml.up.list && !ml.up.asked) { coming(); }
            if (opts.openFail) {
                var f = ml.rows.filter(function (r) { return r.tone === 'bad'; })[0];
                if (f) { ml.toggle(f); }
            }
        });
    }
    ml.retry = function () { ml.d = null; load({ count: true }); };
    ml.more = function () {
        var mine = seq;
        ml.moreBusy = true;
        return D.read(ml.club, params(true)).then(function (d) {
            ml.moreBusy = false;
            if (mine !== seq || fail(d)) { return; }
            ml.d.next = d.next; ml.d.more = d.more;
            ml.rows = ml.rows.concat((d.rows || []).map(row));
            refresh();
        });
    };
    function coming() {
        ml.up.asked = true;
        D.coming(ml.club).then(function (res) {
            if (fail(res)) { ml.up.err = true; return; }
            ml.up.list = (res.coming || []).map(function (x) {
                return { id: x.id, name: x.name, on: x.on, head: x.when + ' ' + x.time, n: x.on ? P(x.send, 'person', 'people') : 'Switched off', note: x.note,
                    people: (x.people || []).map(function (p) { var w = DEC[p.decision] || DEC.send; return { name: p.name, tone: w[0], words: w[1] }; }) };
            });
        });
    }

    /* ───── the search, the period, the figures, the kinds ───── */
    var qT = null;
    ml.typed = function () {
        if (qT) { $timeout.cancel(qT); }
        qT = later(function () { load({}); }, 280);
    };
    ml.find = function (w) {
        var f = ml.f;
        if (/^bounced$/i.test(w)) { f.q = ''; f.st = 'fail'; f.kind = ''; f.period = '30'; }
        else if (/^not sent$/i.test(w)) { f.q = ''; f.st = 'held'; f.kind = ''; }
        else { f.q = w; f.st = ''; f.kind = ''; if (f.period === 'today') { f.period = '7'; } }
        load({ count: true });
    };
    ml.tryOn = function (w) {
        var f = ml.f;
        return /^bounced$/i.test(w) ? (f.st === 'fail' && !f.q) : /^not sent$/i.test(w) ? (f.st === 'held' && !f.q) : String(f.q || '').toLowerCase() === w.toLowerCase();
    };
    ml.setPeriod = function (p) { if (ml.f.period === p) { return; } ml.f.period = p; load({ count: true }); };
    ml.setKind = function (k) { ml.f.kind = k; load({ count: true }); };
    ml.tileAct = function (t) { ml.f.st = ml.f.st === t.av ? '' : t.av; load({}); };
    ml.showHeld = function () { ml.f.st = 'held'; ml.f.q = ''; ml.f.kind = ''; load({}); scrollTop(); };
    ml.clear = function () { ml.f.q = ''; ml.f.st = ''; ml.f.kind = ''; load({ count: true }); };
    ml.everyTo = function (r) { ml.f.q = r.known ? r.name : r.email; ml.f.st = ''; ml.f.kind = ''; if (ml.f.period === 'today') { ml.f.period = '7'; } load({ count: true }); scrollTop(); };
    function scrollTop() { later(function () { var el = $element[0]; if (el && el.getBoundingClientRect().top < 0) { $window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + $window.pageYOffset - 110)); } }, 40); }
    ml.asPage = function () { $state.go('dashboard.v2.mc_settings_emails', { q: ml.f.q || null }); };
    ml.jobTimes = function () { $state.go('dashboard.v2.mc_settings', { '#': 'send-times' }); };
    ml.reminders = function () { $state.go('dashboard.v2.mc_settings_reminders', { kind: null }); };
    ml.upToggle = function (x) { ml.up.open = ml.up.open === x.id ? null : x.id; };

    /* ───── one e-mail, opened in place ───── */
    function story(e) {
        var s = e.story || {}, t = String(s.text || '');
        if (s.at && t.indexOf('{at}') > -1) {
            var d = utc(s.at), same = d && McFmt.ymd(d) === McFmt.ymd(utc(e.at));
            t = t.replace('{at}', d ? p2(d.getHours()) + ':' + p2(d.getMinutes()) + (same ? '' : ' on ' + McFmt.day(McFmt.ymd(d))) : 'that time');
        }
        return { tone: s.tone === 'muted' ? '' : s.tone, icon: s.icon || 'fa-info-circle', text: t, btns: s.btns || [] };
    }
    function detail(e) {
        var d = utc(e.at);
        return { id: e.id, to: e.to, when: d ? McFmt.dayLong(McFmt.ymd(d)) + ' at ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) : '', kindWords: e.kind_words, subject: e.subject, how: e.how,
            status: e.status, story: story(e), text: e.text, locked: e.text_locked, canAgain: e.can_again, hint: e.again_hint, first: (e.to && e.to.first) || e.who.name };
    }
    ml.toggle = function (r) {
        if (ml.open === r.id) { ml.open = null; return; }
        ml.open = r.id; ml.entered = r.id;
        later(function () { if (ml.entered === r.id) { ml.entered = null; } }, 600);
        if (!ml.det[r.id] || ml.det[r.id].err) {   // one that failed to open is asked for again the next time it is opened
            ml.det[r.id] = { loading: true };
            D.one(ml.club, r.id).then(function (res) {
                if (fail(res)) { ml.det[r.id] = { err: (res && res.message) || 'It could not be opened. Try again.' }; return; }
                ml.det[r.id] = detail(res.email);
            });
        }
        later(function () {
            var el = document.getElementById('mlr-' + ml.where + '-' + r.id); if (!el) { return; }
            var top = el.getBoundingClientRect().top;
            if (top < 80 || top > $window.innerHeight - 140) { $window.scrollTo(0, Math.max(0, top + $window.pageYOffset - 100)); }
        }, 60);
    };
    ml.memberPage = function (id) { if (+id) { $state.go('dashboard.v2.mc_member', { member_id: id, tab: null, document_type: null }); } else { ToastService.warning('They have no page at this club', 'They are not one of its members.'); } };

    /* ───── send it again ───── */
    ml.again = function (r) {
        var e = ml.det[r.id]; if (!e || !e.canAgain) { return; }
        var to = (e.to.current || e.to.email);
        ml.dlg = { eyebrow: 'Every email the club has sent', title: 'Send it again?', sub: 'The same e-mail, as it was, with today’s date.',
            rows: [['To', '', esc(e.to.name + ' · ' + to)], ['Subject', '', esc(e.subject)]],
            fx: [['fa-paper-plane', 'quiet', 'It goes now, and is listed here as sent again by you.'],
                r.kind === 'money' ? ['fa-pound-sign', 'ok', 'Nothing is charged again: it is the same e-mail.'] : r.kind === 'vouchers' ? ['fa-ticket-alt', 'ok', 'Nothing about the voucher changes.'] : ['fa-calendar-check', 'ok', 'Nothing about the booking changes.']],
            steps: ['Sending it to ' + to], step: 0, run: false, err: '', id: r.id };
        later(function () { var b = document.getElementById('cst-ml-dlg-go'); if (b) { b.focus(); } }, 80);
    };
    ml.confirm = function () {
        var d = ml.dlg; if (!d || d.run) { return; }
        d.run = true; d.err = '';
        var t0 = Date.now();
        D.again(ml.club, d.id).then(function (res) {
            if (ml.dlg !== d) { return; }
            if (fail(res)) { d.run = false; ToastService.handledInline(); d.err = (res && res.message) || 'It was not sent. Try again.'; return; }
            d.step = 1;
            later(function () {
                if (ml.dlg === d) { ml.dlg = null; }
                ToastService.success(res.logged_only ? 'Kept in Emails sent (test system)' : 'Sent again to ' + res.sent_to, '');
                ml.fresh = res.email.id; delete ml.det[d.id];
                ml.f.st = ''; ml.f.kind = ''; ml.f.q = res.email.who.known ? res.email.who.name : (res.email.who.email || ml.f.q);
                load({}).then(function () { ml.det[res.email.id] = detail(res.email); ml.open = res.email.id; later(function () { ml.fresh = null; }, 2400); });
            }, Math.max(250, 900 - (Date.now() - t0)));
        });
    };
    ml.closeDlg = function () { if (ml.dlg && ml.dlg.run) { return; } ml.dlg = null; };
    ml.scrim = function (e) { if (e && e.target === e.currentTarget) { ml.closeDlg(); } };

    var off = McSetPanels.add(function () {
        if (ml.dlg) { ml.closeDlg(); return true; }
        if (ml.open) { ml.open = null; return true; }
        return false;
    });
    $scope.$on('$destroy', function () { off(); timers.forEach(function (t) { $timeout.cancel(t); }); });

    /* arriving: a search in the address (?q=), or one another panel asked for ("See them in Emails sent") */
    var ask = McSetPanels.ask; McSetPanels.ask = null;
    if (ask) { ml.f.kind = ask.kind || ''; ml.f.period = ask.period || '7'; ml.f.q = ask.q || ''; }
    else if (ml.q) { ml.f.q = String(ml.q); ml.f.period = '30'; }
    if (!+ml.club) { ml.loading = false; ml.err = { text: 'Pick your club in the header, then open this again.', retry: false }; }
    else { load({ count: true, openFail: !!ml.q && !ask }); }
}
