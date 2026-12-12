/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Schedule display (the club-house TV), re-framed · package `trackers_tv_docs` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/schedule-display.html (APPROVED 17 Nov 2026: one scrolling page; Ops staff + admins + super
   admins). Every option, value and default is the built page's (11 Nov, views/manageclub/schedule_display.html, which stays
   the classic page); the frame is Manage Club's: the page bar (zone tag, Back on the right, "On this page" + the two actions in
   row 2, "Needs you" in row 3), "Who can do what here", what is not saved as before → after, "On the TV now" as its own card,
   the scanned-square card, Return to default + Turn off the link as dialogs, the preview fixed on phones.
   Contract: mockups/v2-build/manage-club/trackers_tv_docs-be.md §2 — /api/v1/manage_club/v2/display/{club}/… (gate 'ops'; the
   classic schedule_display_tokens/* routes stay managers-only, so this page never calls them).

     • dashboard.v2.mc_schedule_display   /manage_club/schedule_display?pair_tv   (v1 dashboard.manage_club.schedule_display)
     • mc_display_preview                 /display_preview/:club?date&set          the preview inside the bezel (an iframe): the
         real TV renderer (libs/js/toaviate-display.js, ToAviateDisplay) drawn from GET …/preview?date&set — with or without a TV
         link — so a club that has not paired a TV yet sees its schedule too. The settings page posts
         { type: 'mc-display-preview', set, date } to it (same origin) to redraw without reloading.
   Reuses the classic page's small drawings (directives sdx-mini, sdx-sample, sdx-tv in js/controllers/
   dashboardClubScheduleDisplayController.js). Views views/v2/mc_display/ · styles css/v2/mc-display.css: every rule scoped under
   .sdx--v2 (the classic css/schedule-display-settings.css is global and stays as it is).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_schedule_display', {
            url: '/manage_club/schedule_display?pair_tv',
            templateUrl: 'views/v2/mc_display/schedule_display.html',
            controller: 'McDisplayController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops' }
        })
        .state('mc_display_preview', {
            url: '/display_preview/:club?date&set',
            templateUrl: 'views/v2/mc_display/preview.html',
            controller: 'McDisplayPreviewController',
            controllerAs: 'vm'
        });
    DesignRoutesProvider.map('dashboard.manage_club.schedule_display', 'dashboard.v2.mc_schedule_display');
}]);

/* ═════════════ McDspData — the calls (each resolves: the body, or { success: false, error, message }) ═════════════ */
app.factory('McDspData', McDspData);
McDspData.$inject = ['$http'];
function McDspData($http) {
    function base(club) { return '/api/v1/manage_club/v2/display/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    return {
        page: function (club) { return $http.get(base(club) + '/page').then(ok, bad); },
        preview: function (club, date, set) {
            var q = [];
            if (date) { q.push('date=' + encodeURIComponent(date)); }
            if (set) { q.push('set=' + encodeURIComponent(angular.isString(set) ? set : JSON.stringify(set))); }
            return $http.get(base(club) + '/preview' + (q.length ? '?' + q.join('&') : '')).then(ok, bad);
        },
        save: function (club, patch) { return $http.put(base(club) + '/settings', patch).then(ok, bad); },
        showDate: function (club, d) { return $http.put(base(club) + '/show_date', { show_date: d || '' }).then(ok, bad); },
        createLink: function (club) { return $http.post(base(club) + '/link', {}).then(ok, bad); },
        turnOff: function (club) { return $http['delete'](base(club) + '/link').then(ok, bad); },
        pair: function (club, code) { return $http.post(base(club) + '/pair', { code: code }).then(ok, bad); }
    };
}

/* ═════════════ the page ═════════════ */
app.controller('McDisplayController', McDisplayController);
McDisplayController.$inject = ['$scope', '$sce', '$window', '$timeout', '$location', '$stateParams', 'McDspData', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McDisplayController($scope, $sce, $window, $timeout, $location, $stateParams, McDspData, McClub, McRoles, McFmt, ToastService) {
    var vm = this;
    vm.clubId = McClub.id('ops');
    vm.load = 'loading';
    /* the options as built (11 Nov): the server's `defaults` replace this key list once loaded */
    vm.DEF = { layout: 'timeline', pageturn: '15', rows: 'packed', insrows: 'booked', idle: 'strip', names: 'initial', reg: 'circle', regpos: 'right', times: 'off', window: 'day', day_switch: 'close', notices: 'on', weather: 'off', badge: 'initials', theme: 'light' };
    vm.KEYS = Object.keys(vm.DEF);
    vm.LABEL = { layout: 'Layout', pageturn: 'Page turn', rows: 'Rows', insrows: 'Instructors without bookings', idle: 'Aircraft with nothing booked', names: 'Names', reg: 'Aircraft on bookings', regpos: 'Aircraft position', times: 'Times on bookings', window: 'Hours shown', day_switch: 'Moving on to tomorrow', notices: 'Safety notices', weather: 'Weather', badge: 'Club badge', theme: 'Colours' };
    vm.VAL = {
        layout: { timeline: 'Timeline, full width', split: 'Timeline + now & next', board: 'Departures board' },
        rows: { packed: 'Instructors, then shared hire lines', instructors: 'Instructors, then aircraft', aircraft: 'Aircraft only' },
        insrows: { booked: 'Hide', working: 'Show if working today' }, idle: { strip: 'One block', rows: 'Own rows' },
        names: { initial: 'S. Carter', 'short': 'Sam C.', full: 'Sam Carter', hidden: 'Booked' },
        reg: { circle: 'Colour circle', tile: 'Colour tile', auto: 'G-BMTJ, TJ when tight', 'short': 'Always TJ', full: 'Always G-BMTJ' },
        regpos: { right: 'Right-aligned', under: 'Under the name' }, times: { on: 'On', off: 'Off' },
        window: { day: 'Whole day', rest: 'Rest of the day' }, day_switch: { close: 'At closing time', last_booking: 'After the last booking', midnight: 'At midnight' },
        notices: { on: 'On', off: 'Off' }, weather: { on: 'On', off: 'Off' }, badge: { initials: 'Initials', logo: 'Club logo' }, theme: { light: 'Light', dark: 'Dark' }
    };
    /* option lists for the repeated choices (kept out of the template: an ngRepeat literal holding " as " is read as an alias) */
    vm.NAME_OPTS = ['initial', 'short', 'full', 'hidden'];
    vm.REG_OPTS = [['circle', 'Last letters on the aircraft’s colour.'], ['tile', 'The same, square: never mistaken for an instructor.'], ['auto', 'Full registration; the last letters on a short booking.'],
        ['short', 'The last letters, as said on the radio.'], ['full', 'The full registration; the name shrinks first.']];
    vm.SWITCH_OPTS = [['close', 'fa-door-closed', 'When the club closes for the day.'], ['last_booking', 'fa-flag-checkered', 'Once the last booking of the day has ended.'], ['midnight', 'fa-moon', 'The TV stays on today until midnight.']];
    vm.namesHint = { initial: 'First initial and surname: S. Carter.', 'short': 'First name and initial: Sam C.', full: 'Full names, on a screen anyone in the club house can read.', hidden: 'Bookings say "Booked"; the instructor and aircraft still show.' };
    vm.SECTIONS = [['sdx-layout', 'Layout'], ['sdx-rows', 'Rows'], ['sdx-bookings', 'Bookings'], ['sdx-day', 'The day'], ['sdx-extras', 'Extras'], ['sdx-pair', 'TVs']];
    vm.who = [
        ['ops', '<b>Everything on this page</b>: choose what the TV shows, pair a TV, choose the day it shows, turn the link off.'],
        ['manager', 'The same as Ops staff.'], ['superadmin', 'The same as Ops staff.'],
        ['member', 'Do not see this page. Anyone in the club house sees the TV itself: the schedule only, no login.', 'no']
    ];
    vm.turn = { min: 5, max: 60, step: 5 };
    vm.saved = copy(vm.DEF); vm.draft = copy(vm.DEF);
    vm.link = { on: false };
    vm.showDate = null; vm.today = McFmt.today(); vm.tomorrow = McFmt.addDays(McFmt.today(), 1);
    vm.code = ''; vm.codeErr = '';
    vm.arrive = String($stateParams.pair_tv || '').replace(/\D/g, '').slice(0, 6) || null;
    vm.paired = false;
    vm.dlg = null;
    vm.logo = null;
    vm.options = {};

    function copy(o) { return JSON.parse(JSON.stringify(o)); }
    function diff(a, b) { return vm.KEYS.filter(function (k) { return a[k] !== b[k]; }); }
    vm.say = function (k, v) { return k === 'pageturn' ? v + ' s' : ((vm.VAL[k] && vm.VAL[k][v]) || v); };
    vm.isDef = function (k, v) { return vm.DEF[k] === String(v); };
    vm.changed = function (k) { return vm.draft[k] !== vm.DEF[k]; };
    vm.board = function () { return vm.draft.layout === 'board'; };
    vm.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
    vm.fmtCode = function (v) { var d = String(v || '').replace(/\D/g, '').slice(0, 6); return d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d; };
    vm.day = function (d) { return McFmt.day(d); };

    /* ── load ── */
    vm.reload = function () {
        vm.load = 'loading';
        return McDspData.page(vm.clubId).then(function (d) {
            if (!d || d.success === false) {
                vm.load = 'failed';
                vm.failWhy = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') ? (d.message || 'This page is for Ops staff, admins and super admins.') : null;
                return;
            }
            take(d);
            vm.load = 'done';
            if (vm.arrive && !vm.paired) { $timeout(function () { scrollTo('sdx-arrive', 'start'); }, 200); }
        });
    };
    function take(d) {
        if (d.defaults) {
            var def = {};
            Object.keys(d.defaults).forEach(function (k) { if (k === 'show_date' || d.defaults[k] === null || d.defaults[k] === undefined) { return; } def[k] = String(d.defaults[k]); });
            vm.DEF = def; vm.KEYS = Object.keys(def);
            vm.KEYS.forEach(function (k) { if (!vm.LABEL[k]) { vm.LABEL[k] = k.charAt(0).toUpperCase() + k.slice(1); } });
        }
        if (d.page_turn) { vm.turn = { min: +d.page_turn.min || 5, max: +d.page_turn.max || 60, step: +d.page_turn.step || 5 }; }
        if (d.options) { vm.options = d.options; }
        if (Object.prototype.hasOwnProperty.call(d, 'logo')) { vm.logo = d.logo || null; }
        if (d.settings) {
            vm.saved = normalise(d.settings, vm.DEF);
            vm.draft = copy(vm.saved);
            if (Object.prototype.hasOwnProperty.call(d.settings, 'show_date')) { vm.showDate = d.settings.show_date || null; }
        }
        if (d.today) { vm.today = d.today; }
        if (d.tomorrow) { vm.tomorrow = d.tomorrow; }
        if (d.link) { vm.link = d.link; }
        if (d.club && d.club.title) { vm.clubTitle = String(d.club.title).trim(); }
        vm.ready = d.ready !== false;
        vm.serverNeeds = d.needs || [];
        refresh();
    }
    function normalise(src, def) {
        var out = {};
        Object.keys(def).forEach(function (k) { out[k] = (src[k] === undefined || src[k] === null) ? String(def[k]) : String(src[k]); });
        return out;
    }
    /* everything the template reads, worked out after each change (never a fresh array per digest) */
    function refresh() {
        vm.unsaved = diff(vm.draft, vm.saved);
        vm.fromDef = diff(vm.draft, vm.DEF);
        vm.unsavedRows = vm.unsaved.slice(0, 6).map(function (k) { return [vm.LABEL[k], vm.say(k, vm.saved[k]), vm.say(k, vm.draft[k])]; });
        vm.resetRows = vm.fromDef.map(function (k) { return [vm.LABEL[k], vm.say(k, vm.draft[k]), vm.say(k, vm.DEF[k])]; });
        vm.needs = needsOf();
        vm.okText = vm.link.on ? 'The TV link is on' + (vm.showDate ? ', pinned to ' + McFmt.day(vm.showDate) : ', showing today') : '';
        vm.nowWord = !vm.showDate || vm.showDate === vm.today ? 'Today' : vm.showDate === vm.tomorrow ? 'Tomorrow, ' + McFmt.day(vm.showDate) : McFmt.day(vm.showDate);
        var base = vm.showDate || vm.today;
        vm.stepWord = base === vm.today ? 'Today' : McFmt.day(base);
        vm.canPrev = !!vm.today && base > vm.today;
        vm.canNext = !!vm.today && base < McFmt.addDays(vm.today, 31);
        vm.ruleWord = String(vm.say('day_switch', vm.saved.day_switch || 'close')).toLowerCase();
        vm.previewDay = vm.showDate && vm.showDate !== vm.today ? McFmt.dayLong(vm.showDate) : 'Today';
        vm.shortUrl = vm.link.on && vm.link.token ? $window.location.host + '/display/' + (vm.link.token.length > 10 ? vm.link.token.substr(0, 4) + '…' + vm.link.token.substr(vm.link.token.length - 4) : vm.link.token) : '';
        vm.fullUrl = vm.link.on && vm.link.path ? $window.location.origin + vm.link.path : '';
        vm.pairHost = $window.location.host + '/display/tv';
        postPreview();
    }
    /* "Needs you": a TV waiting after its square was scanned · no TV paired · Club logo chosen with none uploaded */
    function needsOf() {
        var out = [], srv = {};
        (vm.serverNeeds || []).forEach(function (n) { srv[n.id] = n; });
        if (vm.arrive && !vm.paired) { out.push({ tone: 'warn', icon: 'fa-qrcode', t: 'Pair TV ' + vm.fmtCode(vm.arrive), s: 'You scanned its square', go: 'Pair it', sec: 'sdx-arrive' }); }
        else if (!vm.link.on) { var n = srv['sdx-nolink'] || {}; out.push({ tone: 'warn', icon: n.icon || 'fa-tv', t: n.text || 'No TV shows the schedule yet', s: n.sub || 'Pair one with the code on its screen', go: 'Pair a TV', sec: 'sdx-pair' }); }
        if (vm.draft.badge === 'logo' && !vm.logo) { var g = srv['sdx-nologo'] || {}; out.push({ tone: '', icon: g.icon || 'fa-image', t: g.text || 'No club logo uploaded', s: g.sub || 'The TV keeps the initials until there is one', go: 'Club badge', key: 'badge' }); }
        return out;
    }
    vm.needGo = function (x) { if (x.key) { vm.jump(x.key); } else { scrollTo(x.sec, 'start'); } };
    function scrollTo(id, block) { var el = $window.document.getElementById(id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: block || 'start' }); } }
    vm.sec = function (id) { scrollTo(id, 'start'); };
    vm.jump = function (k) { scrollTo('sdx-f-' + k, 'center'); };
    vm.seeIt = function () { scrollTo('sdx-preview', 'start'); };

    /* ── the draft ── */
    vm.set = function (k, v) { vm.draft[k] = String(v); refresh(); };
    vm.toggle = function (k) { vm.draft[k] = vm.draft[k] === 'on' ? 'off' : 'on'; refresh(); };
    vm.turnBy = function (dir) {
        var n = (parseInt(vm.draft.pageturn, 10) || 15) + dir * vm.turn.step;
        vm.draft.pageturn = String(Math.min(vm.turn.max, Math.max(vm.turn.min, n)));
        refresh();
    };
    vm.discard = function () { vm.draft = copy(vm.saved); refresh(); ToastService.success('Changes discarded', 'The options are back to what is saved.'); };
    vm.save = function () {
        if (!vm.unsaved.length || vm.saving) { return; }
        var patch = {};
        vm.unsaved.forEach(function (k) { patch[k] = k === 'pageturn' ? parseInt(vm.draft[k], 10) : vm.draft[k]; });
        vm.saving = true;
        return McDspData.save(vm.clubId, patch).then(function (r) {
            vm.saving = false;
            if (r && r.success) {
                if (r.settings) { vm.saved = normalise(r.settings, vm.DEF); vm.draft = copy(vm.saved); }
                refresh();
                ToastService.success('Saved', 'Your TVs show the new view within 30 seconds.');
                return;
            }
            if (r && r.error === 'VALIDATION_ERROR') { ToastService.error('Not saved', (r.field && vm.LABEL[r.field] ? vm.LABEL[r.field] + ': ' : '') + (r.message || 'One of the options is not allowed.')); return; }
            if (r && r.error === 'NOT_READY') { ToastService.error('Not saved', 'The TV options are not switched on for this club yet.'); return; }
            ToastService.error('Not saved', (r && r.message) || 'The options could not be saved.');
        });
    };
    vm.resetAsk = function () { if (vm.fromDef.length) { vm.dlg = 'reset'; } };
    vm.resetYes = function () { vm.draft = copy(vm.DEF); vm.dlg = null; refresh(); ToastService.success('Back to the default view.', 'Save to send it to your TVs.'); };

    /* ── the day on the TV now: acts at once, never part of what is saved ── */
    function pinTo(d) {
        if (vm.showBusy) { return; }
        vm.showBusy = true;
        McDspData.showDate(vm.clubId, d || '').then(function (r) {
            vm.showBusy = false;
            if (r && r.success) {
                vm.showDate = r.show_date || (r.settings && r.settings.show_date) || null;
                if (r.today) { vm.today = r.today; }
                if (r.tomorrow) { vm.tomorrow = r.tomorrow; }
                refresh();
                ToastService.success('TVs updated', vm.showDate ? 'Showing ' + (vm.showDate === vm.today ? 'today' : McFmt.day(vm.showDate)) + ' within 30 seconds.' : 'Back to the rule within 30 seconds.');
                return;
            }
            ToastService.error('Not changed', (r && r.message) || 'The day could not be changed.');
        });
    }
    vm.step = function (dir) { var d = McFmt.addDays(vm.showDate || vm.today, dir); if (d < vm.today || d > McFmt.addDays(vm.today, 31)) { return; } pinTo(d); };
    vm.showTomorrow = function () { pinTo(vm.tomorrow); };
    vm.showRule = function () { pinTo(''); };

    /* ── pairing and the link ── */
    vm.codeTyped = function () { vm.code = vm.fmtCode(vm.code); vm.codeErr = ''; };
    function pairWith(code, fromArrive) {
        var digits = String(code || '').replace(/\D/g, '');
        if (digits.length !== 6) { vm.codeErr = 'Type the 6-digit code shown on the TV'; return; }
        vm.pairing = true;
        McDspData.pair(vm.clubId, digits).then(function (r) {
            vm.pairing = false;
            if (!r || r.success === false) {
                var msg = r && r.error === 'CODE_NOT_FOUND' ? 'No TV shows that code now. Check the code on its screen: it changes after a while.' : (r && r.message) || 'The TV could not be paired.';
                if (fromArrive) { vm.arriveErr = msg; } else { vm.codeErr = msg; }
                ToastService.handledInline();
                return;
            }
            if (r.link) { vm.link = r.link; }
            vm.paired = true; vm.arrive = null; vm.code = ''; vm.codeErr = ''; vm.arriveErr = '';
            refresh();
            ToastService.success('TV paired.', 'It shows the schedule now.');
            $timeout(function () { scrollTo('sdx-paired', 'center'); }, 80);
        });
    }
    vm.pair = function () { pairWith(vm.code, false); };
    vm.pairArrive = function () { pairWith(vm.arrive, true); };
    vm.arriveNo = function () { vm.arrive = null; vm.arriveErr = ''; refresh(); $timeout(function () { var el = $window.document.getElementById('sdx-code'); if (el) { el.focus(); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 60); };
    vm.create = function () {
        McDspData.createLink(vm.clubId).then(function (r) {
            if (!r || r.success === false) { ToastService.error('No link created', (r && r.message) || 'The TV link could not be created.'); return; }
            if (r.link) { vm.link = r.link; }
            refresh();
            ToastService.success('TV link created.', 'Copy it or open it on any screen.');
        });
    };
    vm.offAsk = function () { vm.dlg = 'off'; };
    vm.offYes = function () {
        vm.offBusy = true;
        McDspData.turnOff(vm.clubId).then(function (r) {
            vm.offBusy = false;
            if (!r || r.success === false) { ToastService.error('Still on', (r && r.message) || 'The link could not be turned off.'); return; }
            vm.dlg = null;
            vm.link = r.link || { on: false };
            vm.showDate = null; vm.paired = false;
            refresh();
            ToastService.warning('TV link turned off.', 'Every TV using it stopped.');
        });
    };
    vm.copy = function () {
        if (!vm.fullUrl) { return; }
        var done = function () { ToastService.success('Link copied', 'Paste it into the TV’s browser.'); };
        if ($window.navigator.clipboard && $window.navigator.clipboard.writeText) {
            $window.navigator.clipboard.writeText(vm.fullUrl).then(function () { $scope.$applyAsync(done); }, function () { $scope.$applyAsync(function () { ToastService.warning('Not copied', vm.fullUrl); }); });
        } else { ToastService.warning('Copy it from here', vm.fullUrl); }
    };
    vm.openTv = function () { if (vm.fullUrl) { $window.open(vm.fullUrl, '_blank'); } };

    /* ── the preview: the real TV renderer in an iframe (mc_display_preview), with or without a TV link ── */
    var frameUrl = null;
    vm.frameSrc = function () { return frameUrl; };
    function draftForTv() { var s = {}; vm.KEYS.forEach(function (k) { s[k] = vm.draft[k]; }); return s; }
    function postPreview() {
        if (!frameUrl) { return; }
        var f = $window.document.querySelector('#sdx-tv iframe');
        if (f && f.contentWindow) {
            try { f.contentWindow.postMessage({ type: 'mc-display-preview', set: draftForTv(), date: vm.showDate || '' }, $window.location.origin); } catch (e) { /* not loaded yet: it reads the URL */ }
        }
    }
    function startFrame() {
        frameUrl = $sce.trustAsResourceUrl('/display_preview/' + vm.clubId + '?date=' + encodeURIComponent(vm.showDate || '') + '&set=' + encodeURIComponent(JSON.stringify(draftForTv())));
    }
    vm.frameLoaded = function () { postPreview(); };

    function onKey(ev) { if (ev.key === 'Escape' && vm.dlg) { $scope.$applyAsync(function () { if (!vm.offBusy) { vm.dlg = null; } }); } }
    $window.document.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $window.document.removeEventListener('keydown', onKey); });

    // the TV's pairing square: /dashboard/v2/manage_club/schedule_display?pair_tv=472913 — the code is kept on the page, not in the URL
    if ($stateParams.pair_tv) { $location.search('pair_tv', null).replace(); }
    McRoles.load(vm.clubId);
    vm.reload().then(function () { if (vm.load === 'done') { startFrame(); } });
}

/* <iframe mc-dsp-frame="vm.frameLoaded()">: fades the preview in once it has loaded and tells the page (it then posts the draft) */
app.directive('mcDspFrame', mcDspFrameDirective);
mcDspFrameDirective.$inject = [];
function mcDspFrameDirective() {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            element.on('load', function () { element[0].classList.add('is-loaded'); scope.$applyAsync(attrs.mcDspFrame); });
            scope.$on('$destroy', function () { element.off('load'); });
        }
    };
}

/* ═════════════ the preview inside the bezel (mc_display_preview, an iframe of the settings page) ═════════════
   The TV page's own shell classes (sdv-html / sdv-body: 1rem = the screen's height / 54) and its renderer, fed by
   GET manage_club/v2/display/{club}/preview?date&set (signed in: the settings page's own session). Nothing is polled: the
   settings page posts { type: 'mc-display-preview', set, date } when its draft or the pinned day changes. */
app.controller('McDisplayPreviewController', McDisplayPreviewController);
McDisplayPreviewController.$inject = ['$scope', '$rootScope', '$stateParams', '$window', '$document', '$timeout', '$interval', 'McDspData', 'TaClock'];
function McDisplayPreviewController($scope, $rootScope, $stateParams, $window, $document, $timeout, $interval, McDspData, TaClock) {
    var vm = this, doc = $document[0], html = doc.documentElement, body = doc.body;
    var club = +$stateParams.club || 0, date = /^\d{4}-\d{2}-\d{2}$/.test($stateParams.date || '') ? $stateParams.date : '';
    var set = parse($stateParams.set), day = null, base = null, tv = null, seq = 0, refetch = null, hadNight = body.classList.contains('night-mode');
    vm.view = 'loading';
    html.classList.add('sdv-html');
    body.classList.add('sdv-body', 'sdx-previewbody');
    function parse(s) { try { var o = JSON.parse(s || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function hm(d) { return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
    function hms(d) { return hm(d) + ':' + p2(d.getSeconds()); }
    function settings() { return ToAviateDisplay.settings(set || {}, base || {}); }
    function draw() {
        if (!day) { return; }
        var st = settings();
        body.classList.toggle('night-mode', st.theme === 'dark');
        vm.dark = st.theme === 'dark';
        if (!tv) { var el = doc.getElementById('mdp-host'); if (!el) { return; } tv = ToAviateDisplay.create(el); }
        var n = TaClock.clubDate(), mode = !date || date === day.today ? 'today' : 'day';   // the club's clock (TaClock), as the real TV's
        tv.render(day, st, { mode: mode, now: mode === 'today' ? ToAviateDisplay.utils.minutesOn(day.date + ' ' + hm(n), day.date) : null, clock: hm(n), offline: null, updated: hms(n) });
    }
    function load() {
        var my = ++seq;
        return McDspData.preview(club, date, set).then(function (r) {
            if (my !== seq) { return; }
            if (!r || r.success === false || !r.day) { vm.view = 'error'; vm.why = (r && r.message) || 'The preview could not be loaded.'; return; }
            day = r.day; base = r.settings || r.day.settings || {};
            vm.view = 'schedule';
            $timeout(draw, 0);
        });
    }
    function onMessage(ev) {
        if (!ev || ev.origin !== $window.location.origin || !ev.data || ev.data.type !== 'mc-display-preview') { return; }
        var nd = /^\d{4}-\d{2}-\d{2}$/.test(ev.data.date || '') ? ev.data.date : '';
        set = ev.data.set && typeof ev.data.set === 'object' ? ev.data.set : set;
        draw();                                   // the layout changes at once …
        if (refetch) { $timeout.cancel(refetch); }
        refetch = $timeout(function () { date = nd; load(); }, nd !== date ? 0 : 400);   // … names, notices and weather come from the server
    }
    $window.addEventListener('message', onMessage);
    // the preview sits in a settings page someone is working on: the privacy blur belongs to that page, not to this frame
    var unwatch = $rootScope.$watch('idleBlurred', function (v) { if (v) { $rootScope.idleBlurred = false; } });
    var minute = $interval(draw, 60000, 0, false);
    $scope.$on('$destroy', function () {
        $window.removeEventListener('message', onMessage);
        unwatch(); $interval.cancel(minute);
        if (tv && tv.destroy) { tv.destroy(); }
        html.classList.remove('sdv-html');
        body.classList.remove('sdv-body', 'sdx-previewbody');
        body.classList.toggle('night-mode', hadNight);
    });
    load();
}
