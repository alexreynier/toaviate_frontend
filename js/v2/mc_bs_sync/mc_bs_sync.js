/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — BookedScheduler sync · package `training_bs`, built 20 Nov 2026.
   Design: mockups/manage-club/bs-sync.html (+ bs-sync.js, bs-sync-notes.js). Contract: mockups/v2-build/manage-club/
   training_bs-be.md "BookedScheduler" (+ training_bs-fix.md: a saved key only goes to the address it was saved with).
   Five tabs on one state (views/v2/mc_bs_sync/, styles css/v2/mc-bs.css, prefix bsy-):
     dashboard.v2.mc_bs_sync   /manage_club/bs_sync?tab   ← dashboard.manage_club.bs_sync
       tab = status (Overview) · match (Aircraft and instructors) · people · sync (Syncs) · setup (Set-up)
   A club that is not connected gets the set-up as the whole page. "Imported Users" is gone from here: Members → Temporary.
   Who: the server answers admins, super admins and ToAviate staff (McBsSync::gate 'manager'); someone else in the Admin area
   (an old Admin-staff grant: mcArea 'admin') gets the refusal line instead of the tabs. Creating ToAviate bookings in BookedScheduler stays off
   (owner, 18 Nov: back-burner) — nothing is drawn for it.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_bs_sync', {
        url: '/manage_club/bs_sync?tab',
        templateUrl: 'views/v2/mc_bs_sync/bs_sync.html',
        controller: 'McBsSyncController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'admin' }
    });
    DesignRoutesProvider.map('dashboard.manage_club.bs_sync', 'dashboard.v2.mc_bs_sync');
}]);

/* ═════════════ McBsData — the page's API (training_bs-be.md "BookedScheduler") ═════════════ */
app.factory('McBsData', McBsData);
McBsData.$inject = ['$http'];
function McBsData($http) {
    function base(club) { return '/api/v1/manage_club/v2/bs_sync/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body, cfg) { return $http.post(base(club) + path, body || {}, cfg).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    return {
        overview: function (club) { return get(club, '/overview'); },
        resources: function (club, p) { return get(club, '/resources', p); },
        people: function (club, p) { return get(club, '/people', p); },
        syncs: function (club, n) { return get(club, '/syncs', { limit: n || 20 }); },
        purgePreview: function (club) { return get(club, '/purge_preview'); },
        test: function (club, body) { return post(club, '/test', body); },
        discover: function (club, what) { return post(club, '/discover', { what: what }); },
        run: function (club, body) { return post(club, '/run', body); },
        purge: function (club) { return post(club, '/purge', { confirm: 'PURGE' }); },
        config: function (club, body) { return put(club, '/config', body); },
        setResource: function (club, id, body) { return put(club, '/resources/' + (+id || 0), body); },
        setPerson: function (club, id, body) { return put(club, '/people/' + (+id || 0), body); },
        setup: function (club, file, mode, tier, confirm) {
            var fd = new FormData();
            fd.append('file', file); fd.append('mode', mode);
            if (tier) { fd.append('membership_id', tier); }
            if (confirm) { fd.append('confirm', '1'); }
            return post(club, '/setup', fd, { headers: { 'Content-Type': undefined }, transformRequest: angular.identity, timeout: 600000 });
        }
    };
}

/* ═════════════ The page ═════════════ */
app.controller('McBsSyncController', McBsSyncController);
McBsSyncController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', '$q', 'McClub', 'McRoles', 'McFmt', 'McFleet', 'McPickLists', 'McBsData', 'BsSyncService', 'MembershipService', 'ToastService', 'TaClock'];
function McBsSyncController($scope, $state, $stateParams, $timeout, $interval, $q, McClub, McRoles, McFmt, McFleet, McPickLists, McBsData, BsSyncService, MembershipService, ToastService, TaClock) {
    var vm = this, poll = null, qTimer = null, TABS = ['status', 'match', 'people', 'sync', 'setup'];
    var LKIND = { incr: 'Changes only', full: 'Everything', manual: 'By hand' };
    var CH = { refused: ['bad', 'BookedScheduler refused it', 'fa-times-circle'], kept: ['muted', 'Kept here', 'fa-thumbtack'], queued: ['info', 'Goes at the next sync', 'fa-paper-plane'],
        local: ['muted', 'ToAviate only', 'fa-thumbtack'], noted: ['info', 'Noted in its description', 'fa-sticky-note'], cancelled: ['muted', 'Still in BookedScheduler', 'fa-calendar-times'],
        flagged: ['info', 'Flagged in its title', 'fa-flag'], sent: ['good', 'Sent to BookedScheduler', 'fa-check'] };
    var TONE = { good: 'good', warn: 'warn', bad: 'bad', muted: 'muted', info: 'info', '': 'muted' };
    var ST_IC = { ok: 'fa-check', none: 'fa-unlink', temp: 'fa-user-tag', notins: 'fa-user-times', gap: 'fa-exclamation-triangle', other: 'fa-minus-circle', shared: 'fa-user-friends' };
    vm.club = McClub.id('admin');
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'status';
    vm.nf = function (n) { return (+n || 0).toLocaleString('en-GB'); };
    vm.plural = McFmt.plural; vm.LKIND = LKIND; vm.CH = CH; vm.ST_IC = ST_IC;
    vm.tone = function (t) { return TONE[t] || t || 'muted'; };
    vm.when = function (at) { return at ? McFmt.date(at) + ', ' + McFmt.time(at) : ''; };
    vm.ago = ago;
    vm.everyList = [5, 10, 15, 30, 60, 120, 240, 1440].map(function (m) { return { v: String(m), t: m < 60 ? m + ' minutes' : m === 60 ? '1 hour' : m === 1440 ? 'Once a day' : (m / 60) + ' hours', q: String(m) }; });
    vm.who = [
        ['manager', '<b>Everything on this page</b> for their own club: the connection, the matches, running a sync, the first set-up.'],
        ['superadmin', 'The same as admins.'],
        ['staff', 'ToAviate staff set the integration up with a club, so they can do everything here for any club.'],
        // owner, 22 Nov 2026 (E22): "admins + super-admins only" — the page, its Admin tag, the home and the server agree
        ['ops', 'Can’t open this page.', 'no'],
        ['accounts', 'Can’t open this page.', 'no'],
        ['instructor', 'Can’t open this page. Since 17 Nov 2026 the server refuses them too (it did not before).', 'no'],
        ['member', 'Can’t open this page.', 'no']];
    vm.loading = true;
    vm.rf = 'all'; vm.rq = ''; vm.pf = 'all'; vm.pq = '';
    vm.sf = { kind: 'full', from: '', to: '' };
    vm.findPeople = McPickLists.memberSearch(vm.club);
    vm.findInstructors = McPickLists.memberSearch(vm.club, { instructors: true });

    McRoles.load(vm.club).then(function () {
        var r = McRoles.get(vm.club) || {};
        vm.allowed = !!(r.manager || r.super_admin || r.staff);
        if (!vm.allowed) { vm.loading = false; return; }
        /* a club that is not connected keeps the set-up as its whole page until "Go to the overview" (bs-sync.js S.first) */
        loadOverview().then(function () { vm.first = !vm.connected; openTab(vm.tab, true); });
    });

    /* ── the overview read (every tab: the bar's numbers, "Needs you", whether a sync is running) ── */
    vm.loadOverview = loadOverview;
    function loadOverview(quiet) {
        if (!quiet) { vm.loading = true; }
        return McBsData.overview(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || !d.success) { if (!quiet) { vm.err = failure(d); } return; }
            vm.err = null; vm.o = d; vm.conf = d.config;
            vm.connected = !!d.connected;
            vm.needs = (d.needs || []).map(function (n) { return { tone: n.tone === 'bad' ? 'bad' : n.tone === 'warn' ? 'warn' : '', icon: n.icon, t: n.text, s: n.sub, go: goWord(n.go), _go: n.go }; });
            var t = d.tiles || {}, rs = t.resources || {}, pp = t.people || {}, bk = t.bookings || {}, last = d.last;
            vm.tiles = vm.connected ? [
                { k: 'Aircraft and instructors', icon: 'fa-plane', v: vm.nf(rs.matched) + ' of ' + vm.nf(rs.total), s: +rs.matched === +rs.total ? 'All matched' : vm.nf(rs.total - rs.matched) + ' not matched', tone: +rs.matched === +rs.total ? 'good' : 'attn', act: 'match' },
                { k: 'People', icon: 'fa-users', v: vm.nf(pp.matched) + ' of ' + vm.nf(pp.total), s: +pp.matched === +pp.total ? 'Everyone has a record here' : vm.nf(pp.total - pp.matched) + ' with nobody here', tone: +pp.matched === +pp.total ? 'good' : 'attn', act: 'people' },
                { k: 'Bookings brought in', icon: 'fa-calendar-check', v: vm.nf(bk.brought_in), s: bk.from ? 'From ' + McFmt.date(bk.from) + (bk.to ? ' to ' + McFmt.date(bk.to) : '') : vm.nf(bk.ahead) + ' still to come', act: 'sync' },
                { k: 'Last sync', icon: 'fa-history', v: last ? ago(last.at) : 'None yet', s: last ? last.status.label + ' · ' + (LKIND[last.kind] || '').toLowerCase() : 'Run one from Syncs', tone: last && last.status.k === 'failed' ? 'bad' : last ? 'good' : '', act: 'sync' }] : [];
            vm.tempTiles = [{ k: 'Temporary members', v: vm.nf((d.temp || {}).total) }, { k: 'Invited to take theirs over', v: vm.nf((d.temp || {}).invited) }];
            vm.tabN = { match: 0, people: 0 };
            (d.needs || []).forEach(function (n) { if (n.go === 'match') { vm.tabN.match = +n.count || 0; } if (n.go === 'people:none' || n.go === 'people:shared') { vm.tabN.people += +n.count || 0; } });
            vm.changes = ((d.changes && d.changes.rows) || []).map(function (x) { x._st = CH[x.status && x.status.k] || CH.kept; x._k = x.status && x.status.k; return x; });
            vm.running = d.running || null;
            vm.runTiles = vm.running ? vm.counters(vm.running.counts) : null;
            if (vm.running && !poll) { poll = $interval(watch, 3000); }
            return d;
        });
    }
    function failure(d) {
        var e = d && d.error;
        if (e === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: 'BookedScheduler is looked after by the club’s admins and super admins.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'This could not be loaded', text: (d && d.message) || 'Something went wrong. Try again in a moment.', retry: true };
    }
    function goWord(g) { return g === 'syncs' || g === 'changes' ? 'See why' : g === 'match' || g === 'people:none' ? 'Match' : 'Look'; }
    // a sync's stamp is UTC: aged on the server's clock (TaClock, 12 Dec 2026; read as local time it was an hour old at once)
    function ago(at) {
        var t = TaClock.utcMs(at); if (t === null) { return ''; }
        var m = Math.max(1, Math.round((TaClock.instant() - t) / 60000));
        return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : McFmt.plural(Math.round(m / 1440), 'day') + ' ago';
    }
    function watch() {
        loadOverview(true).then(function (d) {
            if (!d || d.running) { return; }
            $interval.cancel(poll); poll = null;
            var l = d.last;
            if (vm.started && l) {
                vm.started = false;
                vm.result = l; vm.resTiles = vm.counters(l.counts);
                if (l.status.k === 'failed') { ToastService.error('The sync failed', l.why || ''); }
                else { ToastService.success('Sync finished', McFmt.plural(+l.counts.new || 0, 'new booking') + ', ' + (+l.counts.changed || 0) + ' changed'); }
            }
            if (vm.tab === 'sync') { loadSyncs(); }
        });
    }

    /* ── tabs ── */
    vm.go = function (t) { openTab(t); };
    function openTab(t, first) {
        vm.tab = t; vm.confirm = null; vm.ropen = null; vm.popen = null; vm.rpick = null; vm.ppick = null;
        if (!first) { $state.go('.', { tab: t === 'status' ? null : t }, { notify: false, location: 'replace' }); }
        if (!vm.connected || vm.first) { setupInit(); return; }
        if (t === 'match') { loadResources(); }
        if (t === 'people') { loadPeople(); }
        if (t === 'sync') { loadSyncs(); loadPurge(); }
        if (t === 'setup') { setupInit(); }
    }
    vm.needGo = function (n) {
        var g = n._go;
        if (g === 'syncs') { return openTab('sync'); }
        if (g === 'changes') { openTab('status'); $timeout(function () { var e = document.querySelector('[data-card="changes"]'); if (e) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 80); return; }
        if (g === 'match') { vm.rf = 'attn'; return openTab('match'); }
        if (g === 'people:none') { vm.pf = 'none'; return openTab('people'); }
        if (g === 'people:shared') { vm.pf = 'shared'; return openTab('people'); }
    };
    vm.tile = function (t) { openTab(t.act); };
    vm.toTemps = function () { $state.go('dashboard.v2.mc_members', { filter: 'temp' }); };
    vm.toMembers = function () { $state.go('dashboard.v2.mc_members'); };

    /* ── Sync now / Run the sync (POST run; detached — followed through overview.running) ── */
    vm.syncNow = function (body) {
        if (vm.running || vm.starting) { return; }
        vm.starting = true; vm.result = null;
        McBsData.run(vm.club, body || { kind: 'full' }).then(function (d) {
            vm.starting = false;
            if (!d || !d.success) {
                ToastService.handledInline();
                vm.runErr = d && d.error === 'ALREADY_RUNNING' ? 'A sync is already running: it is shown above.' : d && d.error === 'NOT_CONNECTED' ? 'BookedScheduler is not connected.' : (d && d.message) || 'The sync did not start.';
                if (d && d.error === 'ALREADY_RUNNING') { loadOverview(true); }
                return;
            }
            vm.runErr = ''; vm.started = true;
            vm.running = { kind: d.kind, step: 0, counts: {} }; vm.runTiles = vm.counters({});
            ToastService.success('Sync started', 'It carries on if you leave this page.');
            if (!poll) { poll = $interval(watch, 3000); }
        });
    };
    vm.runStep = function () { return vm.running ? (+vm.running.step || 0) : 0; };
    vm.runWords = function () { var s = vm.runStep(); return s < 1 ? 'Asking BookedScheduler for its reservations…' : 'Filing each one as a ToAviate booking…'; };
    vm.counters = function (c) {
        c = c || {};
        /* final fix 9: an instructor's own "not available" block comes in as their time off: said under the tiles it belongs to */
        var tNew = +c.time_off_new || 0, tCh = +c.time_off_changed || 0, tGone = +c.time_off_removed || 0;
        return [{ k: 'Read', v: vm.nf(c.read) }, { k: 'New bookings', v: vm.nf(c['new']), tone: 'good', s: tNew ? '+ ' + tNew + ' as time off' : '' },
            { k: 'Changed', v: vm.nf(c.changed), s: tCh || tGone ? [tCh ? '+ ' + tCh + ' time off' : '', tGone ? tGone + ' time off removed' : ''].filter(Boolean).join(' · ') : '' },
            { k: 'Already right', v: vm.nf(c.right) }, { k: 'Problems', v: vm.nf(c.problems), tone: +c.problems ? 'bad' : '' }];
    };

    /* ── the two switches (save at once) ── */
    vm.setAuto = function (on) { saveConfig({ sync_enabled: on ? 1 : 0 }, on ? 'ToAviate syncs by itself again' : 'Syncing by itself is off'); };
    vm.setPush = function (on) { saveConfig({ push_changes: on ? 1 : 0 }, on ? 'Changes made in ToAviate are sent to BookedScheduler at the next sync' : 'Changes made in ToAviate stay here; BookedScheduler is not told'); };
    function saveConfig(body, okMsg) {
        return McBsData.config(vm.club, body).then(function (d) {
            if (d && d.success) { if (okMsg) { ToastService.success(okMsg); } return loadOverview(true); }
            ToastService.handledInline(); ToastService.error('Not saved', (d && d.message) || '');
            loadOverview(true);
        });
    }

    /* ── the connection (Overview › Change, and Set-up › Connect): a saved key only goes to the address it was saved with ── */
    function host(u) { var m = /^(https?):\/\/([^\/?#:]+)(?::(\d+))?/i.exec(String(u || '').trim()); return m ? (m[1].toLowerCase() + '://' + m[2].toLowerCase() + ':' + (m[3] || (m[1].toLowerCase() === 'https' ? '443' : '80'))) : ''; }
    vm.newHost = function (url) { return !!(vm.conf && vm.conf.api_url && host(url) !== host(vm.conf.api_url)); };
    vm.cEdit = function () {
        var c = vm.conf || {};
        vm.ced = { url: c.api_url || '', auth: c.auth_method === 'session' ? 'session' : 'key', apiId: c.api_id || '', key: '', user: c.api_username || '', pw: '', every: String(c.sync_interval_minutes || 30), from: c.sync_start_date || '', to: c.sync_end_date || '', err: {} };
        if (vm.everyList.every(function (x) { return x.v !== vm.ced.every; })) { vm.everyList.push({ v: vm.ced.every, t: vm.ced.every + ' minutes' }); }
        vm.test = null;
        if (vm.tab !== 'status') { openTab('status'); }
    };
    vm.cCancel = function () { vm.ced = null; };
    function connBody(e) {
        var b = { api_url: e.url.trim(), auth_method: e.auth === 'session' ? 'session' : 'api_key', sync_interval_minutes: +e.every || 30, sync_start_date: e.from || '', sync_end_date: e.to || '' };
        if (e.auth === 'session') { b.api_username = e.user.trim(); if (e.pw) { b.api_password = e.pw; } }
        else { b.api_id = e.apiId.trim(); if (e.key) { b.api_key = e.key; } }
        return b;
    }
    function fieldOf(f) { return { api_url: 'url', api_id: 'apiId', api_key: 'key', api_username: 'user', api_password: 'pw', sync_interval_minutes: 'every', sync_start_date: 'from', sync_end_date: 'to' }[f] || 'all'; }
    vm.cSave = function () {
        var e = vm.ced; e.err = {};
        if (!/^https?:\/\//i.test(e.url.trim())) { e.err.url = 'The full address, starting with https://'; return; }
        if (vm.newHost(e.url) && e.auth === 'key' && !e.key) { e.err.key = 'Type the key again for the new address.'; return; }
        if (vm.newHost(e.url) && e.auth === 'session' && !e.pw) { e.err.pw = 'Type the password again for the new address.'; return; }
        var b = connBody(e); b.test = 1; e.busy = true;
        McBsData.config(vm.club, b).then(function (d) {
            e.busy = false;
            if (!d || !d.success) { ToastService.handledInline(); e.err[fieldOf(d && d.field)] = (d && d.message) || 'Not saved. Try again.'; return; }
            vm.ced = null; vm.test = d.test ? decorateTest(d.test) : null;
            ToastService.success('The connection is saved');
            loadOverview(true);
        });
    };
    vm.cTest = function () {
        vm.test = { busy: true, step: 0 };
        var t1 = $timeout(function () { if (vm.test && vm.test.busy) { vm.test.step = 1; } }, 900), t2 = $timeout(function () { if (vm.test && vm.test.busy) { vm.test.step = 2; } }, 1800);
        McBsData.test(vm.club, {}).then(function (d) {
            $timeout.cancel(t1); $timeout.cancel(t2);
            if (!d || !d.success) { ToastService.handledInline(); vm.test = { ok: false, message: (d && d.message) || 'The test could not run.', steps: [] }; return; }
            vm.test = decorateTest(d.test);
        });
    };
    function decorateTest(t) { t = t || {}; t.steps = t.steps || []; return t; }

    /* ── Aircraft and instructors ── */
    function loadResources() {
        vm.rBusy = true;
        var seq = (vm.rseq = (vm.rseq || 0) + 1);
        return McBsData.resources(vm.club, { filter: vm.rf, q: vm.rq.trim() }).then(function (d) {
            if (seq !== vm.rseq) { return; }
            vm.rBusy = false;
            if (!d || !d.success) { vm.rErr = failure(d); return; }
            vm.rErr = null; vm.res = d;
            vm.rChips = [['all', 'All'], ['attn', 'Needs you'], ['ac', 'Aircraft'], ['ins', 'Instructors'], ['other', 'Neither']].filter(function (c) { return c[0] === 'all' || +(d.counts || {})[c[0]]; });
            (d.rows || []).forEach(resDecorate);
        });
    }
    function resDecorate(r) {
        r._ic = r.kind === 'other' ? 'fa-minus' : r.kind === 'ac' ? 'fa-plane' : 'fa-chalkboard-teacher';
        r._kind = r.kind === 'other' ? 'Something else' : r.kind === 'ac' ? 'An aircraft' : 'An instructor';
        r._p = r.to && r.to.kind === 'person' ? r.to : null;
        r._a = r.to && r.to.kind === 'aircraft' ? r.to : null;
        r._gap = r.gap && (+r.gap.miss || +r.gap.without) ? r.gap : null;
        return r;
    }
    vm.rFilter = function (f) { vm.rf = f; vm.ropen = null; loadResources(); };
    vm.rTyped = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(loadResources, 300); };
    vm.rOpen = function (r) { vm.confirm = null; vm.rpick = null; vm.ropen = vm.ropen === r.bs_resource_id ? null : r.bs_resource_id; };
    vm.rOpenId = function (id) { vm.rf = 'all'; vm.rq = ''; loadResources().then(function () { vm.ropen = id; }); };
    vm.rPick = function (r) {
        vm.rpick = r ? { id: r.bs_resource_id, plane: r._a ? String(r._a.plane_id) : '', person: '' } : null;
        if (r && !vm.fleet) { McFleet.list(vm.club).then(function (rows) { vm.fleet = rows; }); }
    };
    vm.rSet = function (r, body) {
        r._busy = true;
        McBsData.setResource(vm.club, r.bs_resource_id, body).then(function (d) {
            r._busy = false;
            if (!d || !d.success) { ToastService.handledInline(); r._err = d && d.error === 'NOT_A_MEMBER' ? 'They are not a live member of this club.' : (d && d.message) || 'Not saved. Try again.'; return; }
            r._err = ''; vm.rpick = null; vm.confirm = null;
            angular.extend(r, resDecorate(d.row || r));
            ToastService.success(body.remove ? 'The match is removed' : body.neither ? '“' + r.name + '” is neither: its bookings are not brought in' : '“' + r.name + '” is matched');
            loadOverview(true);
        });
    };
    vm.rSetPlane = function (r, v) { if (v) { vm.rSet(r, { plane_id: +v }); } };
    vm.rSetPerson = function (r, v) { if (v) { vm.rSet(r, { user_id: +v }); } };
    vm.find = function (what) {
        vm.found = { what: what, busy: true, step: 0 };
        var t = $timeout(function () { if (vm.found && vm.found.busy) { vm.found.step = 1; } }, 1200);
        McBsData.discover(vm.club, what).then(function (d) {
            $timeout.cancel(t);
            if (!d || !d.success) { ToastService.handledInline(); vm.found = { what: what, err: d && d.error === 'BS_UNREACHABLE' ? 'BookedScheduler could not be reached: ' + (d.message || '') : (d && d.message) || 'Nothing was found.' }; return; }
            vm.found = { what: what, r: d.result || {} };
            if (vm.tab === 'match') { loadResources(); } else { loadPeople(); }
            loadOverview(true);
        });
    };
    vm.foundLine = function () {
        var f = vm.found, r = (f && f.r) || {};
        if (r.line) { return r.line; }
        if (f.what === 'aircraft') { return McFmt.plural(+r.found || 0, 'aircraft', 'aircraft') + ' found in BookedScheduler, ' + (+r.matched || 0) + ' matched.'; }
        if (f.what === 'instructors') { return McFmt.plural(+r.found || 0, 'instructor') + ' found, ' + (+r.matched || 0) + ' matched by name.'; }
        return McFmt.plural(+r.found || 0, 'person', 'people') + ' found, ' + (+r.matched || 0) + ' matched, ' + (+r.made_temp || 0) + ' made temporary members.';
    };

    /* ── People ── */
    function loadPeople(more) {
        vm.pBusy = true;
        var seq = (vm.pseq = (vm.pseq || 0) + 1), off = more ? (vm.ppl.rows || []).length : 0;
        return McBsData.people(vm.club, { filter: vm.pf, q: vm.pq.trim(), offset: off, limit: 50 }).then(function (d) {
            if (seq !== vm.pseq) { return; }
            vm.pBusy = false;
            if (!d || !d.success) { vm.pErr = failure(d); return; }
            vm.pErr = null;
            (d.rows || []).forEach(function (u) { u._to = u.to || null; });
            if (more && vm.ppl) { vm.ppl.rows = vm.ppl.rows.concat(d.rows || []); vm.ppl.total = d.total; vm.ppl.counts = d.counts; }
            else { vm.ppl = d; }
            var c = d.counts || {};
            vm.pChips = [['all', 'All', c.total], ['matched', 'Matched', c.matched], ['none', 'Not matched', c.none], ['shared', 'Sharing a record', c.shared]].filter(function (x) { return x[0] === 'all' || +x[2]; });
        });
    }
    vm.pFilter = function (f) { vm.pf = f; vm.popen = null; loadPeople(); };
    vm.pTyped = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { loadPeople(); }, 300); };
    vm.pMore = function () { loadPeople(true); };
    vm.pOpen = function (u) { vm.confirm = null; vm.ppick = null; vm.popen = vm.popen === u.bs_user_id ? null : u.bs_user_id; };
    vm.pPick = function (u) { vm.ppick = u ? { id: u.bs_user_id, v: '' } : null; };
    vm.pSet = function (u, body) {
        u._busy = true;
        McBsData.setPerson(vm.club, u.bs_user_id, body).then(function (d) {
            u._busy = false;
            if (!d || !d.success) { ToastService.handledInline(); u._err = d && d.error === 'NOT_A_MEMBER' ? 'They have to be a current member of this club first.' : (d && d.message) || 'Not saved. Try again.'; return; }
            u._err = ''; vm.ppick = null; vm.confirm = null;
            angular.extend(u, d.row || {}); u._to = u.to || null;
            if (d.counts && vm.ppl) { vm.ppl.counts = d.counts; }
            ToastService.success(body.remove ? 'The match is removed' : u.name + ' is matched');
            loadOverview(true);
        });
    };
    vm.pSetPerson = function (u, v) { if (v) { vm.pSet(u, { user_id: +v }); } };
    vm.pSep = function (u) {
        u._busy = true;
        BsSyncService.CreateTemporaryUser(vm.club, u.bs_user_id, {}).then(function (d) {
            u._busy = false; vm.confirm = null;
            if (!d || d.success === false) { ToastService.handledInline(); u._err = d && d.error === 'ALREADY_SEPARATE' ? 'They already have a record of their own.' : (d && d.message && angular.isString(d.message) ? d.message : 'Only the club’s admins and super admins can do this.'); return; }
            u._made = true; ToastService.success(u.name + ' has a record of their own');
            loadPeople(); loadOverview(true);
        });
    };

    /* ── Syncs ── */
    function loadSyncs() {
        return McBsData.syncs(vm.club, 20).then(function (d) {
            if (!d || !d.success) { vm.sErr = failure(d); return; }
            vm.sErr = null; vm.syncs = d;
        });
    }
    function loadPurge() { return McBsData.purgePreview(vm.club).then(function (d) { if (d && d.success) { vm.pp = d; } }); }
    vm.sRun = function () { var f = vm.sf; vm.syncNow({ kind: f.kind, from: f.from || '', to: f.to || '' }); };
    vm.sClear = function () { vm.sf.from = ''; vm.sf.to = ''; };
    vm.lOpen = function (l) { vm.lopen = vm.lopen === l.id ? null : l.id; if (!l._tiles) { l._tiles = vm.counters(l.counts); } };
    vm.ask = function (k) { vm.confirm = k || null; };
    vm.dzBook = function () {
        vm.dzBusy = true;
        BsSyncService.DeleteBookings(vm.club).then(function (d) {
            vm.dzBusy = false; vm.confirm = null;
            if (!d || d.success === false) { ToastService.handledInline(); ToastService.error('Nothing was removed', (d && d.message && angular.isString(d.message)) ? d.message : ''); return; }
            /* final fix 9b: the instructors' time off the sync brought in goes too (time_off_deleted) */
            ToastService.warning('Bookings removed', vm.nf(d.bookings_deleted) + ' removed' + (+d.bookings_kept ? ', ' + vm.nf(d.bookings_kept) + ' kept (flown or invoiced)' : '')
                + (+d.time_off_deleted > 0 ? ', ' + vm.nf(d.time_off_deleted) + ' time off removed' : ''));
            loadOverview(true); loadPurge();
        });
    };
    vm.purgeOpen = function () { vm.purge = { typed: '', busy: false, step: 0 }; loadPurge(); };
    vm.purgeClose = function () { if (vm.purge && vm.purge.busy) { return; } vm.purge = null; };
    vm.purgeGo = function () {
        var P = vm.purge; if (P.typed !== 'PURGE' || P.busy) { return; }
        P.busy = true; P.step = 0;
        var t1 = $timeout(function () { P.step = 1; }, 1200), t2 = $timeout(function () { P.step = 2; }, 2400);
        McBsData.purge(vm.club).then(function (d) {
            $timeout.cancel(t1); $timeout.cancel(t2);
            if (!d || !d.success) { P.busy = false; ToastService.handledInline(); P.err = d && d.error === 'ALREADY_RUNNING' ? 'A sync is running: wait until it has finished.' : (d && d.message) || 'Nothing was removed.'; return; }
            vm.purge = null;
            var r = d.removed || {};
            ToastService.warning('Everything brought in is removed', vm.nf(r.bookings_removed) + ' bookings, '
                + (+r.time_off_removed > 0 ? vm.nf(r.time_off_removed) + ' time off, ' : '') + vm.nf(r.temp_removed) + ' temporary members');
            loadOverview(true).then(function () { openTab(vm.tab); });
        });
    };

    /* ── Set-up (the whole page while not connected) ── */
    function setupInit() {
        if (vm.wz && (vm.wz.step === 3 || vm.wz.step === 4)) { return; }
        vm.wz = { step: vm.connected ? 2 : 1, first: !vm.connected || !!vm.first, url: '', auth: 'key', apiId: '', key: '', user: '', pw: '', every: '30', from: '', to: '', file: null, tier: '', mode: vm.connected ? 'people' : 'full', err: {} };
        if (!vm.tiers) {
            MembershipService.GetAllByClub(vm.club).then(function (data) {
                var list = angular.isArray(data) ? data : (data && data.memberships) || [], seen = {};
                vm.tiers = [];
                list.forEach(function (m) {
                    var id = m.membership_id != null ? m.membership_id : m.id;
                    if (id == null || seen[id] || +m.passenger_only) { return; }
                    seen[id] = 1; vm.tiers.push({ v: String(id), t: m.membership_name || m.name || ('Membership ' + id), s: m.payment_term || '' });
                });
            });
        }
    }
    vm.wConnect = function () {
        var W = vm.wz, e = {};
        if (!/^https?:\/\//i.test(W.url.trim())) { e.url = 'The full address, starting with https://'; }
        if (W.auth === 'key') { if (!W.apiId.trim()) { e.apiId = 'Required'; } if (!W.key) { e.key = 'Required'; } }
        else { if (!W.user.trim()) { e.user = 'Required'; } if (!W.pw) { e.pw = 'Required'; } }
        W.err = e;
        if (Object.keys(e).length) { return; }
        var b = connBody(W); b.test = 1;
        W.testing = true; W.tstep = 0;
        var t1 = $timeout(function () { W.tstep = 1; }, 900), t2 = $timeout(function () { W.tstep = 2; }, 1800);
        McBsData.config(vm.club, b).then(function (d) {
            $timeout.cancel(t1); $timeout.cancel(t2); W.testing = false;
            if (!d || !d.success) { ToastService.handledInline(); W.err[fieldOf(d && d.field)] = (d && d.message) || 'Not saved. Try again.'; return; }
            var t = d.test || {};
            if (t.ok === false) { W.test = decorateTest(t); loadOverview(true); return; }
            W.test = null; W.connected = true; W.step = 2;
            loadOverview(true).then(function () { vm.wz.step = 2; });
        });
    };
    vm.wFile = function (files) {
        var f = files && files[0]; vm.wz.err.file = '';
        if (!f) { return; }
        if (!/\.csv$/i.test(f.name)) { vm.wz.err.file = 'That is not a CSV file. In BookedScheduler: Application Management → Users → Export.'; return; }
        vm.wz.file = f;
    };
    vm.wChoose = function () { var el = document.getElementById('bsy-wfile'); if (el) { el.value = ''; el.click(); } };
    vm.wRun = function (confirm) {
        var W = vm.wz;
        if (!W.file) { W.err.file = 'Choose the people file first.'; return; }
        W.step = 3; W.rstep = 0; W.sure = false;
        W.steps = W.mode === 'full' ? ['Bringing in the people', 'Finding aircraft and instructors', 'Matching people to bookings', 'The first sync'] : ['Reading the file', 'Bringing in the people'];
        var steps = W.mode === 'full' ? 4 : 2, n = 0, tick = $interval(function () { if (W.rstep < steps - 1) { W.rstep++; } if (++n > 60) { $interval.cancel(tick); } }, 9000);
        McBsData.setup(vm.club, W.file, W.mode, W.tier, confirm).then(function (d) {
            $interval.cancel(tick);
            if (d && d.error === 'CONFIRM_REQUIRED') { W.step = 2; W.preview = d.preview || {}; W.sure = true; ToastService.handledInline(); return; }
            if (!d || !d.success) { W.step = 2; ToastService.handledInline(); W.err.file = d && d.field === 'file' ? (d.message || 'The file could not be read.') : (d && d.message) || 'The set-up stopped. Nothing more was done.'; return; }
            W.result = d; W.lines = vm.resultLines(); W.step = 4;
            loadOverview(true);
        });
    };
    vm.wSure = function (v) {
        var W = vm.wz;
        if (!v) { W.sure = false; return; }
        McBsData.purgePreview(vm.club).then(function (d) { W.preview = d || {}; W.sure = true; });
    };
    vm.wAgain = function () { vm.wz = null; setupInit(); vm.wz.step = 2; };
    vm.wDone = function () { vm.wz = null; vm.first = false; openTab('status'); };
    vm.resultLines = function () {
        var L = (vm.wz && vm.wz.result && vm.wz.result.lines) || {}, out = [];
        [['people', 'fa-users', 'People:'], ['aircraft', 'fa-plane', 'Aircraft:'], ['instructors', 'fa-chalkboard-teacher', 'Instructors:'], ['people_in_bookings', 'fa-link', 'People in bookings:'], ['first_sync', 'fa-sync-alt', 'First sync:']].forEach(function (x) {
            var l = L[x[0]]; if (!l) { return; }
            out.push({ ic: l.error ? 'fa-times-circle' : x[1], tone: l.error ? 'mc-no' : 'mc-ok', t: x[2], s: l.error || l.line || '' });
        });
        return out;
    };
    $scope.$on('$destroy', function () { if (poll) { $interval.cancel(poll); } if (qTimer) { $timeout.cancel(qTimer); } });
}
