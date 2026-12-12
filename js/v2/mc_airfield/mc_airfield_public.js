/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Airfield: the airfield's two PUBLIC pages (package `airfield`; mockup manage-club/airfield-public.html)
     airfield_bookout_form_v2     /v2/bookout/:icao           the pilot form: today's list → four questions → the code →
                                                              change or cancel with the code
     airfield_bookout_display_v2  /v2/bookout-display/:token  the tower board: every movement of the day, New → Copied → Confirmed
   No login (app.js publicStates / publicPages; /api/v1/pub/v2/ is in unauthEndpoints). Calls: McAirfieldV2Data (mc_airfield.js),
   contract airfield-be.md §2. States, words and the route / QR pieces: mc_airfield.js. Styles: css/v2/mc-airfield.css (apf-, atb-).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ the pilot form ═════════════ */
app.controller('AirfieldFormV2Controller', AirfieldFormV2Controller);
AirfieldFormV2Controller.$inject = ['$scope', '$stateParams', '$timeout', '$interval', '$window', '$document', '$q', 'McAirfieldV2Data', 'ArfWords', 'McFmt', 'ToastService'];
function AirfieldFormV2Controller($scope, $stateParams, $timeout, $interval, $window, $document, $q, McAirfieldV2Data, ArfWords, McFmt, ToastService) {
    var vm = this, D = McAirfieldV2Data, W = ArfWords;
    var KINDS = [['local', 'fa-undo-alt', 'A local flight', 'Away and back to '], ['ccts', 'fa-sync-alt', 'Circuits', 'Staying in the circuit'],
        ['to', 'fa-plane-departure', 'To another airfield', 'Leaving '], ['from', 'fa-plane-arrival', 'Arriving here', 'Flying in to ']];
    var POB_MAX = 20;   // the server's own limit (1–20)

    vm.W = W;
    vm.icao = String($stateParams.icao || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    vm.logo = 'images/main_logo.png';
    vm.loading = true;
    vm.fail = null;                 // a page that cannot show the form: { icon, t, s }
    vm.af = null;                   // + tel: the airfield's number when ToAviate staff have set one (21 Nov 2026, Q53)
    vm.telLink = function (n) { return 'tel:' + String(n || '').replace(/[^0-9+]/g, ''); };
    vm.rules = { first: 'list', any_edit: false };
    vm.based = [];
    vm.lines = [];
    vm.places = [];
    vm.step = 'list';               // list | form | done | code | mine | gone
    vm.enter = true;                // one render of a step's arrival (never replayed by typing)
    vm.fm = blank();
    vm.err = {};
    vm.note = '';                   // a refusal for the whole step (rate limit, cancelled, a past day)
    vm.edit = false;
    vm.mine = null;                 // the movement being looked at (after the code, or "Change or cancel" on a row)
    vm.mineForm = null;
    vm.mineId = null;               // the row the pilot made or changed, lit in today's list
    vm.code = '';                   // the code the pilot was given (shown once) or typed
    vm.codeIn = '';
    vm.codeErr = '';
    vm.cancelAsk = false;
    vm.why = '';
    vm.wasEdit = false;
    vm.busy = false;
    vm.anim = null;
    vm.clock = '';
    vm.kinds = [];

    vm.anyEdit = function () { return !!vm.rules.any_edit; };
    vm.known = known;
    vm.typed = function () { return String(vm.fm.reg || '').replace(/[^A-Z0-9]/gi, '').length; };
    vm.go = go;
    vm.start = function () { vm.fm = blank(); vm.err = {}; vm.note = ''; vm.edit = false; go('form'); };
    vm.toList = function () { vm.err = {}; vm.note = ''; vm.cancelAsk = false; go('list'); load(true); };
    vm.haveCode = function () { vm.codeIn = ''; vm.codeErr = ''; vm.note = ''; go('code'); $timeout(focus('apf-codein'), 80); };

    load();

    /* the airfield's local time in the band: the server's clock at the read, moved on by the client's */
    var clockAt = null, clockMins = null, clockDate = '';
    var clockTick = $interval(function () { tickClock(); }, 20000);
    $scope.$on('$destroy', function () { $interval.cancel(clockTick); });
    function tickClock() {
        if (clockMins === null) { vm.clock = ''; return; }
        var m = clockMins + Math.floor((Date.now() - clockAt) / 60000);
        vm.clock = McFmt.day(clockDate) + ' · ' + W.hm(m) + ' local';
    }

    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        return D.form(vm.icao).then(function (res) {
            vm.loading = false;
            if (!res.success) {
                if (quiet) { return; }
                if (res.error === 'NOT_SET_UP') { vm.fail = { icon: 'fa-broadcast-tower', t: (res.airfield && (res.airfield.full || res.airfield.name)) || vm.icao, s: res.message || 'This airfield does not take book-outs through ToAviate. Book out with the airfield the way you always do.' }; }
                else if (res.error === 'NOT_FOUND') { vm.fail = { icon: 'fa-map-marker-alt', t: 'No airfield ' + (vm.icao || 'here'), s: 'No airfield has the code ' + (vm.icao || 'in this link') + '. Check the link, or book out with the airfield the way you always do.' }; }
                else { vm.fail = { icon: 'fa-wifi', t: 'The form did not load', s: 'The server could not be reached just now. Try again in a minute.', retry: true }; }
                return;
            }
            vm.fail = null;
            vm.af = res.airfield || { code: vm.icao, name: vm.icao, full: vm.icao };
            vm.rules = res.rules || vm.rules;
            vm.based = (res.based || []).map(function (b) { return { reg: b.reg, type: b.type || '', model: b.model ? titleCase(b.model) + (b.type ? ' · ' + b.type : '') : (b.type || ''), c: '' }; });
            vm.lines = res.lines || [];
            vm.places = placesOf(vm.lines);
            vm.kinds = KINDS.map(function (k) { return { v: k[0], ic: k[1], t: k[2], s: k[0] === 'local' ? k[3] + vm.af.name : k[0] === 'ccts' ? k[3] : k[3] + vm.af.name }; });
            if (res.now) { clockAt = Date.now(); clockMins = W.mins(res.now.time); clockDate = res.now.date; tickClock(); }
            if (!quiet) { vm.step = vm.rules.first === 'form' ? 'form' : 'list'; vm.enter = true; settle(); }
        });
    }
    vm.retry = function () { vm.fail = null; load(); };

    function blank() { return { reg: '', type: '', pic: '', kind: '', place: '', back: true, pob: 1, pob_in: 1, notes: '' }; }
    function known(reg) { var r = String(reg === undefined ? vm.fm.reg : reg || '').toUpperCase(); for (var i = 0; i < vm.based.length; i++) { if (vm.based[i].reg === r) { return vm.based[i]; } } return null; }
    function titleCase(s) { return String(s || '').toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/\b(Inc|Ltd|Co|Company|Corporation|Corp|Aircraft|Aviation)\b\.?/g, '').replace(/\s+/g, ' ').trim(); }
    /* the airfields today's movements went to or came from: the picker's list (any other place can be typed and used) */
    function placesOf(lines) {
        var seen = {}, out = [];
        function add(code, name) {
            if (!code || code === 'LOCAL' || code === 'CCTS' || code === vm.icao || seen[code]) { return; }
            seen[code] = 1;
            out.push({ v: code, t: name || code, s: name ? code : 'A place typed by a pilot', q: code + ' ' + (name || ''), ic: 'fa-map-marker-alt', cs: code });
        }
        (lines || []).forEach(function (l) { add(l.out_to, l.out_name); add(l.in_from, l.in_name); });
        return out;
    }
    function go(step) {
        vm.step = step; vm.enter = true; settle();
        $window.scrollTo(0, 0);
    }
    /* a step's arrival plays once: cleared after this render, so typing never replays it */
    function settle() { $timeout(function () { vm.enter = false; vm.anim = null; }, 450); }
    function focus(id) { return function () { var el = $document[0].getElementById(id); if (el) { el.focus(); } }; }
    function scrollToError() {
        $timeout(function () { var el = $document[0].querySelector('.apf .ta-field--error, .apf .apf-sec--error'); if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 40);
    }

    /* ── the four questions ── */
    vm.regPicked = function (v) {
        var k = known(v);
        if (k) { vm.fm.type = k.type; vm.anim = 'known'; settle(); }
        else if (vm.fm._knownType && vm.fm.type === vm.fm._knownType) { vm.fm.type = ''; }
        vm.fm._knownType = k ? k.type : null;
        delete vm.err.reg;
    };
    vm.setKind = function (k) { vm.fm.kind = k; vm.fm.place = ''; delete vm.err.kind; delete vm.err.place; vm.anim = 'where'; settle(); };
    vm.placePicked = function (v) {
        var s = String(v || '').trim(), hit = vm.places.filter(function (p) { return p.v === s; })[0];
        vm.fm.place = hit ? hit.v : s.toUpperCase();
        delete vm.err.place;
    };
    vm.pob = function (k, d) {
        var fm = vm.fm, v = Math.min(POB_MAX, Math.max(1, (+fm[k] || 1) + d));
        if (k === 'pob' && d > 0 && fm.pob_in === fm.pob) { fm.pob_in = v; }   // the people coming back follow the people leaving
        fm[k] = v;
        delete vm.err[k];
    };
    vm.max = POB_MAX;
    vm.placeLabel = function () { return vm.fm.kind === 'to' ? 'Going to' : 'Coming from'; };
    vm.placeMsg = function () { return vm.err.place || (vm.fm.kind === 'to' ? 'Say where you are going.' : 'Say where you are coming from.'); };

    vm.send = function () {
        var fm = vm.fm, er = {};
        if (String(fm.reg || '').replace(/[^A-Z0-9]/gi, '').length < 2) { er.reg = 'Type the registration.'; }
        if (!String(fm.pic || '').trim()) { er.pic = 'Type the captain’s surname.'; }
        if (!fm.kind) { er.kind = 'Choose one.'; }
        if ((fm.kind === 'to' || fm.kind === 'from') && !fm.place) { er.place = fm.kind === 'to' ? 'Say where you are going.' : 'Say where you are coming from.'; }
        vm.err = er; vm.note = '';
        if (Object.keys(er).length) { scrollToError(); return; }
        var body = { reg: String(fm.reg).toUpperCase(), type: fm.type || '', pic: String(fm.pic).trim(), kind: fm.kind, place: (fm.kind === 'to' || fm.kind === 'from') ? fm.place : '',
            back: fm.kind === 'to' ? !!fm.back : true, pob: fm.pob, pob_in: fm.kind === 'to' ? (fm.back ? fm.pob_in : 0) : fm.pob, notes: fm.notes || '' };
        if (vm.edit && vm.code) { body.code = vm.code; }
        vm.busy = true;
        (vm.edit ? D.formChange(vm.icao, vm.mine.id, body) : D.formAdd(vm.icao, body)).then(function (res) {
            vm.busy = false;
            if (!res.success) { refused(res, 'form'); return; }
            var line = res.line || {};
            vm.mine = line; vm.mineForm = res.form || null; vm.mineId = line.id;
            if (!vm.edit && res.code) { vm.code = res.code; }
            vm.wasEdit = vm.edit;
            var i = indexOf(line.id);
            if (i > -1) { vm.lines[i] = line; } else { vm.lines.unshift(line); }
            vm.places = placesOf(vm.lines);
            vm.edit = false;
            go('done');
        });
    };
    /* a refusal said in the page: on the field it names, or once for the step */
    function refused(res, where) {
        ToastService.handledInline();
        if (res.error === 'VALIDATION_ERROR' && res.field) {
            if (res.field === 'code') { vm.codeErr = res.message || 'The code has eight letters and numbers.'; return; }
            vm.err = {}; vm.err[res.field === 'pob_in' ? 'pob_in' : res.field] = res.message || 'Check this.';
            if (where === 'form') { scrollToError(); }
            return;
        }
        if (res.error === 'CODE_REQUIRED') { vm.codeIn = ''; vm.codeErr = 'Type the code you were given when you booked out.'; go('code'); return; }
        if (res.error === 'NOT_SET_UP') { vm.fail = { icon: 'fa-broadcast-tower', t: vm.af ? vm.af.full : vm.icao, s: res.message }; return; }
        if (res.error === 'CANCELLED') { vm.note = 'This movement is cancelled already. Book out again if you are flying.'; return; }
        if (res.error === 'PAST_DAY') { vm.note = 'Only today’s movements can be changed here. Ask the tower.'; return; }
        if (res.error === 'NOT_FOUND') { vm.note = 'That movement is not on today’s list at ' + (vm.af ? vm.af.name : vm.icao) + ' any more.'; return; }
        if (res.error === 'RATE_LIMITED') { vm.note = res.message || 'Too many tries from this connection today. Ask the tower.'; return; }
        vm.note = res.message || 'That did not go through. Try again in a minute.';
    }
    function indexOf(id) { for (var i = 0; i < vm.lines.length; i++) { if (vm.lines[i].id === id) { return i; } } return -1; }

    /* ── done: what the pilot booked out, in words ── */
    vm.sum = function (l) {
        if (!l) { return []; }
        if (vm._sumOf === l && vm._sum) { return vm._sum; }   // one array per line (ng-repeat)
        var rows = [['Aircraft', l.reg + (l.type ? ' · ' + l.type : '')], ['Captain', l.pic], ['Flight', W.routeWords(l)],
            ['On board', (l.pob || 1) + (l.dir !== 'in' && l.pob_in !== null && l.pob_in !== undefined && +l.pob_in !== +l.pob && +l.pob_in > 0 ? ' out, ' + l.pob_in + ' back' : '')]];
        var notes = l.notes || (vm.mineForm && vm.mineForm.notes);
        if (notes) { rows.push(['For the tower', notes]); }
        vm._sumOf = l; vm._sum = rows;
        return rows;
    };
    vm.doneTitle = function () { return vm.wasEdit ? 'Changed' : vm.mine && vm.mine.dir === 'in' ? 'The tower knows you are coming' : 'You are booked out'; };
    vm.codeShown = function () { return W.fmtCode(vm.code); };
    vm.copyCode = function () { writeClipboard(W.fmtCode(vm.code)).then(function () { ToastService.success('Code copied', ''); }, function () { ToastService.warning('Copy did not work', 'Write the code down instead.'); }); };
    vm.again = function () { vm.mine = null; vm.code = ''; vm.start(); };

    /* ── change or cancel: the code (or, when the airfield lets anyone change, straight from a row) ── */
    vm.codeTyped = function () { vm.codeIn = W.fmtCode(vm.codeIn); vm.codeErr = ''; };
    vm.find = function () {
        var c = String(vm.codeIn || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        if (c.length !== 8) { vm.codeErr = 'The code has eight letters and numbers.'; return; }
        vm.busy = true;
        D.formFind(vm.icao, c).then(function (res) {
            vm.busy = false;
            if (!res.success) {
                ToastService.handledInline();
                vm.codeErr = res.error === 'NOT_FOUND' ? 'No movement today has that code. Check it, or ask the tower: they can change or cancel it for you.' : (res.message || 'That code could not be checked just now.');
                return;
            }
            vm.code = c; vm.mine = res.line; vm.mineForm = res.form || null; vm.cancelAsk = false; vm.note = '';
            go('mine');
        });
    };
    vm.rowEdit = function (l) { vm.code = ''; vm.mine = l; vm.mineForm = null; vm.cancelAsk = false; vm.note = ''; go('mine'); };
    vm.change = function () {
        var f = vm.mineForm, l = vm.mine;
        vm.fm = f ? { reg: f.reg, type: f.type || '', pic: f.pic, kind: f.kind, place: f.place || '', back: f.back !== false, pob: +f.pob || 1, pob_in: (f.pob_in === null || f.pob_in === undefined) ? (+f.pob || 1) : (+f.pob_in || +f.pob || 1), notes: f.notes || '' }
            : { reg: l.reg, type: l.type || '', pic: l.pic, kind: W.kindOf(l), place: l.dir === 'in' ? l.in_from : (W.local(l) ? '' : l.out_to), back: l.in_from !== '', pob: +l.pob || 1, pob_in: +l.pob_in || +l.pob || 1, notes: '' };
        vm.fm._knownType = known(vm.fm.reg) ? known(vm.fm.reg).type : null;
        vm.edit = true; vm.err = {}; vm.note = '';
        go('form');
    };
    vm.notesHint = function () { return vm.edit && !vm.mineForm ? 'What you write here replaces any note the tower already has.' : ''; };
    vm.cancelYes = function () {
        var body = { why: String(vm.why || '').trim() };
        if (vm.code) { body.code = vm.code; }
        vm.busy = true;
        D.formCancel(vm.icao, vm.mine.id, body).then(function (res) {
            vm.busy = false;
            if (!res.success) { refused(res, 'mine'); return; }
            var i = indexOf(vm.mine.id);
            if (i > -1) { vm.lines[i] = angular.extend({}, vm.lines[i], { st: 'cancelled' }); }
            vm.mineId = null; vm.cancelAsk = false;
            go('gone');
        });
    };

    function writeClipboard(text) {
        if ($window.navigator.clipboard && $window.navigator.clipboard.writeText) { return $q.when($window.navigator.clipboard.writeText(text)); }
        return $q.reject();
    }
}

/* ═════════════ AtbChime — the board's bell: a short two-note chime drawn with WebAudio (no sound file) ═════════════
   Browsers allow sound only after a tap on the page: unlock() is called from the first tap; until then blocked() says so
   and the bell asks for one. */
app.factory('AtbChime', AtbChime);
AtbChime.$inject = ['$window'];
function AtbChime($window) {
    var ctx = null;
    return { unlock: unlock, blocked: blocked, play: play };
    function unlock() {
        try {
            var C = $window.AudioContext || $window.webkitAudioContext;
            if (!C) { return; }
            if (!ctx) { ctx = new C(); }
            if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); }
        } catch (e) { ctx = null; }
    }
    function blocked() { return !ctx || ctx.state !== 'running'; }
    function play() {
        if (blocked()) { return false; }
        try {
            [[880, 0], [1318.5, 0.17]].forEach(function (n) {
                var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + n[1];
                o.type = 'sine'; o.frequency.value = n[0];
                g.gain.setValueAtTime(0.0001, t);
                g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
                o.connect(g); g.connect(ctx.destination);
                o.start(t); o.stop(t + 0.65);
            });
            return true;
        } catch (e) { return false; }
    }
}

/* ═════════════ the tower board ═════════════ */
app.controller('AirfieldBoardV2Controller', AirfieldBoardV2Controller);
AirfieldBoardV2Controller.$inject = ['$scope', '$rootScope', '$stateParams', '$timeout', '$interval', '$window', '$document', '$q', 'McAirfieldV2Data', 'ArfWords', 'McFmt', 'ToastService', 'AtbChime'];
function AirfieldBoardV2Controller($scope, $rootScope, $stateParams, $timeout, $interval, $window, $document, $q, McAirfieldV2Data, ArfWords, McFmt, ToastService, AtbChime) {
    var vm = this, D = McAirfieldV2Data, W = ArfWords;
    var SOUND_KEY = 'toaviate_atb_sound';
    var KINDS = [['LOCAL', 'Local'], ['CCTS', 'Circuits'], ['OUT', 'Leaving'], ['IN', 'Arriving']];

    vm.W = W;
    vm.token = String($stateParams.token || '');
    vm.logo = 'images/main_logo.png';
    vm.loading = true;
    vm.fail = null;
    vm.d = null;                    // the last good read
    vm.day = null;                  // null = today (the board moves on at midnight by itself); else 'YYYY-MM-DD'
    vm.filter = 'all';
    vm.rows = [];                   // [{ l, kid: parent line | null }] in the board's order
    vm.ask = null;                  // the line whose cancel is being asked
    vm.add = null;                  // the add / change panel: { mode: 'add' | 'change', id, reg, pic, kind, err, busy }
    vm.lost = null;                 // 'HH:MM' the connection dropped
    vm.checked = '';
    vm.fresh = {};                  // ids that slide in (one render)
    vm.bump = null;
    vm.kinds = KINDS;
    vm.sound = readSound();
    vm.clock = '';
    vm.based = [];

    var timer = null, offset = 0, lastVersion = null, seen = null, alive = true;

    read();
    var clockTick = $interval(tickClock, 1000);
    $scope.$on('$destroy', function () { alive = false; $timeout.cancel(timer); $interval.cancel(clockTick); $document.off('keydown', onKey); $document.off('pointerdown', firstTap); });

    /* a kiosk screen: the app's idle privacy blur must never cover it (the classic board is exempt in app.js too) */
    var unblur = $rootScope.$watch('idleBlurred', function (v) { if (v && !$rootScope.sessionFrozen) { $rootScope.idleBlurred = false; } });
    $scope.$on('$destroy', unblur);

    /* sound: allowed after the first tap anywhere on the board */
    function firstTap() { AtbChime.unlock(); $document.off('pointerdown', firstTap); $timeout(angular.noop); }
    $document.on('pointerdown', firstTap);

    function schedule(ms) { $timeout.cancel(timer); if (alive) { timer = $timeout(read, ms || 10000); } }
    function read() {
        return D.board(vm.token, vm.day).then(function (res) {
            vm.loading = false;
            if (!res.success) {
                if (res.error === 'NOT_FOUND') { vm.fail = { icon: 'fa-unlink', t: 'This tower link is not on', s: res.message || 'This tower link is not on, or never was. Ask the club for a new one.' }; vm.d = null; return; }
                if (res.error === 'VALIDATION_ERROR' && res.field === 'date') { vm.day = null; read(); return; }
                if (!vm.d) { vm.fail = { icon: 'fa-wifi', t: 'The board did not load', s: 'The server could not be reached. It tries again by itself.' }; }
                if (!vm.lost) { vm.lost = nowHm(); }
                schedule(10000);
                return;
            }
            vm.fail = null; vm.lost = null;
            offset = Date.parse(res.server_time) - Date.now();
            if (isNaN(offset)) { offset = 0; }
            vm.checked = res.now || '';
            var changed = res.version !== lastVersion || !vm.d || !vm.d.is_past !== !res.is_past || (vm.d && vm.d.date !== res.date);
            if (changed) {
                var ids = {}, isNew = [];
                walk(res.lines, function (l) { ids[l.id] = 1; if (seen && !seen[l.id] && !res.is_past && vm.d && vm.d.date === res.date) { isNew.push(l.id); } });
                vm.d = res;
                seen = ids;
                lastVersion = res.version;
                if (isNew.length) {
                    isNew.forEach(function (id) { vm.fresh[id] = true; });
                    $timeout(function () { isNew.forEach(function (id) { delete vm.fresh[id]; }); }, 3200);
                    if (vm.sound) { AtbChime.play(); }
                }
                build();
            } else {
                vm.d.now = res.now; vm.d.server_time = res.server_time; vm.d.day_ends_at = res.day_ends_at;
            }
            tickClock();
            schedule(+res.poll_ms || 10000);
        });
    }
    function walk(lines, fn) { (lines || []).forEach(function (l) { fn(l); (l.kids || []).forEach(fn); }); }
    /* "lost since 14:05": the airfield's own time, as the clock beside it (12 Dec 2026: it was the device's zone) */
    function nowHm() {
        var d = new Date(Date.now() + offset);
        try { return new Intl.DateTimeFormat('en-GB', { timeZone: (vm.d && vm.d.airfield && vm.d.airfield.timezone) || 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).replace(/^24/, '00'); }
        catch (e) { return McFmt.p2(d.getHours()) + ':' + McFmt.p2(d.getMinutes()); }
    }
    /* the airfield's own time (its time zone), from the server's clock */
    function tickClock() {
        if (!vm.d) { return; }
        var at = new Date(Date.now() + offset);
        try { vm.clock = new Intl.DateTimeFormat('en-GB', { timeZone: vm.d.airfield.timezone || 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(at); }
        catch (e) { vm.clock = McFmt.p2(at.getHours()) + ':' + McFmt.p2(at.getMinutes()) + ':' + McFmt.p2(at.getSeconds()); }
        /* midnight: today's board starts the new day by itself */
        if (!vm.day && vm.d.day_ends_at && at.getTime() >= Date.parse(vm.d.day_ends_at) && !vm._rolling) {
            vm._rolling = true;
            read().then(function () { vm._rolling = false; });
        }
    }

    /* what a past day shows: nothing left to do, so New / Copied read as Confirmed */
    function eff(l) { return vm.d && vm.d.is_past && (l.st === 'new' || l.st === 'copied') ? 'confirmed' : l.st; }
    vm.eff = eff;
    function build() {
        var past = vm.d.is_past, list = (vm.d.lines || []).slice().sort(function (a, b) {
            return ((W.RANK[eff(a)] || 0) - (W.RANK[eff(b)] || 0)) || (a.t < b.t ? 1 : a.t > b.t ? -1 : b.id - a.id);
        });
        var out = [];
        list.forEach(function (l) {
            if (vm.filter !== 'all' && eff(l) !== vm.filter) { return; }
            out.push({ l: l, kid: null });
            if (!past) { (l.kids || []).forEach(function (k) { out.push({ l: k, kid: l }); }); }
        });
        vm.rows = out;
    }
    vm.setFilter = function (k) { vm.filter = k; vm.ask = null; build(); };
    vm.count = function (k) { var c = (vm.d && vm.d.counts) || {}; return k === 'all' ? (c.all || 0) : (c[k] || 0); };
    vm.total = function () { return (vm.d && vm.d.lines || []).length; };
    vm.routeOf = function (l) {
        if (l.dir === 'in') { return { ic: 'fa-plane-arrival', t: l.in_from ? 'from ' + l.in_from + (l.in_name ? ' ' + l.in_name : '') : 'Arriving', cls: 'atb-rt--in' }; }
        if (l.out_to === 'LOCAL') { return { ic: 'fa-undo-alt', t: 'Local' }; }
        if (l.out_to === 'CCTS') { return { ic: 'fa-sync-alt', t: 'Circuits' }; }
        if (!l.out_to) { return { ic: 'fa-plane-departure', t: 'Leaving' }; }
        return { ic: 'fa-plane-departure', t: 'to ' + l.out_to + (l.out_name ? ' ' + l.out_name : '') + (l.in_from ? '' : ', one way') };
    };
    vm.srcOf = function (l, kid) {
        if (kid) { return { ic: 'fa-hourglass-half', w: l.st === 'planned' ? 'Waits for the instructor to send them' : 'Sent by the instructor' }; }
        var s = W.SRC[l.src] || W.SRC.club;
        return { ic: s.ic, w: l.src === 'club' ? (l.club || s.w) : s.w };
    };
    vm.dayWords = function () { return !vm.d ? '' : vm.d.is_past ? McFmt.dayLong(vm.d.date) : 'Today'; };
    vm.todayLong = function () { return vm.d ? McFmt.dayLong(vm.d.today) : ''; };

    /* ── the day ── */
    vm.prevDay = function () { if (!vm.d) { return; } vm.day = McFmt.addDays(vm.d.date, -1); vm.ask = null; vm.add = null; read(); };
    vm.nextDay = function () {
        if (!vm.d || !vm.d.is_past) { return; }
        var n = McFmt.addDays(vm.d.date, 1);
        vm.day = n >= vm.d.today ? null : n; vm.ask = null; read();
    };
    vm.toToday = function () { vm.day = null; vm.ask = null; read(); };

    /* ── one step on a line ── */
    function act(l, action, body) {
        return D.boardAct(vm.token, action, l.id, body).then(function (res) {
            if (!res.success) {
                ToastService.handledInline();
                if (res.error === 'NOT_FOUND' && !res.field && /link/i.test(res.message || '')) { vm.fail = { icon: 'fa-unlink', t: 'This tower link is not on', s: res.message }; return res; }
                ToastService.error(l.reg + ': not changed', res.error === 'PAST_DAY' ? 'A past day: nothing can be changed.' : (res.message || 'That did not go through.'));
                read();
                return res;
            }
            if (res.line) { replace(res.line); }
            vm.bump = l.id;
            $timeout(function () { if (vm.bump === l.id) { vm.bump = null; } }, 500);
            lastVersion = null;   // the next read redraws the counts
            schedule(400);
            return res;
        });
    }
    function replace(line) {
        var done = false;
        (vm.d.lines || []).forEach(function (l, i) {
            if (l.id === line.id) { line.kids = line.kids || l.kids; vm.d.lines[i] = line; done = true; }
            (l.kids || []).forEach(function (k, j) { if (k.id === line.id) { l.kids[j] = line; done = true; } });
        });
        if (done) { build(); }
    }
    vm.copy = function (l) {
        var text = W.copyText(l);
        writeClipboard(text).then(function () { ToastService.success('Copied', text); }, function () { ToastService.warning('Copy did not work', text); });
        vm.ask = null;
        if (l.st === 'new') { act(l, 'copy'); }
        else { vm.bump = l.id; $timeout(function () { if (vm.bump === l.id) { vm.bump = null; } }, 500); }
    };
    vm.confirm = function (l) { vm.ask = null; act(l, 'confirm'); };
    vm.askCancel = function (l) { vm.ask = l.id; };
    vm.keep = function () { vm.ask = null; };
    vm.cancel = function (l) {
        vm.ask = null;
        act(l, 'cancel', { why: '' }).then(function (res) { if (res && res.success) { ToastService.success(l.reg + ' cancelled', ''); } });
    };
    vm.copyAll = function () {
        var text = [];
        walk(vm.d && vm.d.lines, function (l) { if (l.st !== 'cancelled' && l.st !== 'planned') { text.push(l.t + ' ' + W.copyText(l)); } });
        if (!text.length) { ToastService.warning('Nothing to copy', 'No movements yet.'); return; }
        writeClipboard(text.join('\n')).then(function () { ToastService.success('Every movement of the day copied', 'One per line.'); }, function () { ToastService.warning('Copy did not work', ''); });
    };

    /* ── the tower adds a movement (starts Copied), or changes one (the same short panel, filled in) ── */
    function boardKind(l) { return l.dir === 'in' ? 'IN' : l.out_to === 'CCTS' ? 'CCTS' : l.out_to === 'LOCAL' ? 'LOCAL' : 'OUT'; }
    vm.canAdd = function () { return !!(vm.d && vm.d.rules && vm.d.rules.tower_add && !vm.d.is_past); };
    vm.addToggle = function () {
        if (vm.add && vm.add.mode === 'add') { vm.add = null; return; }
        vm.add = { mode: 'add', reg: '', pic: '', kind: 'LOCAL', err: '', busy: false, inFx: true };
        loadBased();
        $timeout(function () { vm.add && (vm.add.inFx = false); var el = $document[0].getElementById('atb-reg'); if (el) { el.focus(); } }, 300);
    };
    vm.changeOpen = function (l) {
        vm.ask = null;
        vm.add = { mode: 'change', id: l.id, line: l, reg: l.reg, pic: l.pic, kind: boardKind(l), was: boardKind(l), err: '', busy: false, inFx: true };
        loadBased();
        $timeout(function () { vm.add && (vm.add.inFx = false); }, 300);
        $window.scrollTo(0, 0);
    };
    vm.addClose = function () { vm.add = null; };
    vm.addReg = function () { if (vm.add && vm.add.reg) { $timeout(function () { var el = $document[0].getElementById('atb-pic'); if (el && !el.value) { el.focus(); } }, 60); } };
    vm.addGo = function () {
        var a = vm.add;
        if (String(a.reg || '').replace(/[^A-Z0-9]/gi, '').length < 2 || !String(a.pic || '').trim()) { a.err = 'Type the registration and the captain’s surname.'; return; }
        a.busy = true; a.err = '';
        var p = a.mode === 'add' ? D.boardAdd(vm.token, { reg: String(a.reg).toUpperCase(), pic: String(a.pic).trim(), kind: a.kind })
            : D.boardAct(vm.token, 'change', a.id, angular.extend({ reg: String(a.reg).toUpperCase(), pic: String(a.pic).trim() }, a.kind !== a.was ? { kind: a.kind } : {}));
        p.then(function (res) {
            a.busy = false;
            if (!res.success) {
                ToastService.handledInline();
                a.err = res.error === 'NOT_ALLOWED' ? 'The airfield does not let the tower add movements. A club based here can switch it on.' : res.error === 'PAST_DAY' ? 'A past day: nothing can be changed.' : (res.message || 'That did not go through.');
                return;
            }
            vm.add = null;
            if (res.line) {
                if (a.mode === 'add') { vm.d.lines.unshift(angular.extend({ kids: [] }, res.line)); vm.fresh[res.line.id] = true; seen = seen || {}; seen[res.line.id] = 1; $timeout(function () { delete vm.fresh[res.line.id]; }, 3200); vm.filter = 'all'; build(); }
                else { replace(res.line); }
                ToastService.success(res.line.reg + (a.mode === 'add' ? ' added' : ' changed'), '');
            }
            lastVersion = null; schedule(400);
        });
    };
    var basedAsked = false;
    function loadBased() {
        if (basedAsked || !vm.d || !vm.d.airfield) { return; }
        basedAsked = true;
        D.form(vm.d.airfield.code).then(function (res) {
            vm.based = ((res.success && res.based) || []).map(function (b) { return { reg: b.reg, type: b.type || '', model: b.type || '', c: '' }; });
        });
    }

    /* ── the bell ── */
    vm.bellAsks = function () { return vm.sound && AtbChime.blocked(); };
    vm.toggleSound = function () {
        if (vm.sound && AtbChime.blocked()) { AtbChime.unlock(); $timeout(function () { AtbChime.play(); }, 60); return; }
        vm.sound = !vm.sound;
        try { $window.localStorage.setItem(SOUND_KEY, vm.sound ? '1' : '0'); } catch (e) {}
        if (vm.sound) { AtbChime.unlock(); $timeout(function () { AtbChime.play(); }, 60); }
    };
    function readSound() { try { return $window.localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { return true; } }

    function onKey(e) {
        if (e.keyCode !== 27) { return; }
        $scope.$apply(function () { if (vm.add) { vm.add = null; } else if (vm.ask) { vm.ask = null; } });
    }
    $document.on('keydown', onKey);

    function writeClipboard(text) {
        if ($window.navigator.clipboard && $window.navigator.clipboard.writeText) { return $q.when($window.navigator.clipboard.writeText(text)); }
        return $q(function (resolve, reject) {
            try {
                var ta = $document[0].createElement('textarea');
                ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
                $document[0].body.appendChild(ta); ta.select();
                var okCopy = $document[0].execCommand('copy');
                $document[0].body.removeChild(ta);
                if (okCopy) { resolve(); } else { reject(); }
            } catch (e) { reject(e); }
        });
    }
}
