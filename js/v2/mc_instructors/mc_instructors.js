/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Instructors (Ops) · package `instructors` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/instructors.html (approved 16 Nov 2026) — the Instructors tab of the Members hub.
   Contract: mockups/v2-build/manage-club/instructors-be.md (every read and write is a v2 route under
   /api/v1/manage_club/v2/instructors/{club}/…). Report: mockups/v2-build/manage-club/instructors-fe.md.

   Two pages (views/v2/mc_instructors/, styles css/v2/mc-instructors.css, prefix mci- — the mockup's ins- is the
   Instructor Dashboard v2's prefix):
     • the team    dashboard.v2.mc_instructors   /manage_club/instructors?view&from&reorder   (v1 dashboard.manage_instructor_bookings)
                   "Who teaches when" (a week per instructor + the team list, Reorder by drag or arrows) and
                   "Who teaches what" (a table on a computer, lines that open a sheet on a phone; a cell, a column, several at once)
     • one         dashboard.v2.mc_instructor    /manage_club/instructors/:user_id?tab         (v2 only; classic → the v1 page)
                   Overview · Availability · Time off · What they teach · Hours & charges, the time-off and extra-date dialogs
   Who: the API answers `can` = { diary, configure, notes, time_off } — the first three the admins' and super admins' (owner,
   21 Nov 2026, Q12 a: Ops staff read those and never see the office notes); time_off (add, change, remove, "Mark as away", the
   lessons in it) is the Ops area's since 10 Dec 2026 (vm.canOff); only what is true is drawn, a quiet
   .mc-rule line says who can. Every choice is <mc-pick> / <ta-date-picker>; no native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_instructors', {
            url: '/manage_club/instructors?view&from&reorder',
            templateUrl: 'views/v2/mc_instructors/team.html',
            controller: 'McInstructorsTeamController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            // 28 Nov 2026 build (CONTRACT §6, §7.3-12): Accounting staff and instructors open the team page too, for the Examiners
            // view (?view=exam, read only for instructors); a viewer without can.team is moved to it
            data: { mcArea: 'ops', mcOpen: ['accounting', 'instructor'] }
        })
        .state('dashboard.v2.mc_instructor', {
            url: '/manage_club/instructors/:user_id?tab&at',   // at=exam: opened from Examiners, scrolls to the Examining card (28 Nov)
            templateUrl: 'views/v2/mc_instructors/one.html',
            controller: 'McInstructorController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops' }
        });
    DesignRoutesProvider.map('dashboard.manage_instructor_bookings', 'dashboard.v2.mc_instructors');
    DesignRoutesProvider.classic('dashboard.v2.mc_instructor', 'dashboard.manage_instructor_bookings');
}]);

/* ═════════════ MciData — the package's API (instructors-be.md §1–10) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('MciData', MciData);
MciData.$inject = ['$http'];
function MciData($http) {
    function base(club) { return '/api/v1/manage_club/v2/instructors/' + (+club || 0); }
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
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function del(club, path) { return $http['delete'](base(club) + path).then(ok, bad); }
    return {
        week: function (club, from) { return get(club, '/week', { from: from }); },
        teach: function (club) { return get(club, '/teach'); },
        one: function (club, uid) { return get(club, '/instructor/' + (+uid || 0)); },
        clashes: function (club, p) { return get(club, '/clashes', p); },
        saveTeach: function (club, body) { return post(club, '/teach', body); },
        addExtra: function (club, body) { return post(club, '/extra_dates', body); },
        editExtra: function (club, id, body) { return put(club, '/extra_dates/' + (+id || 0), body); },
        delExtra: function (club, id) { return del(club, '/extra_dates/' + (+id || 0)); },
        addOff: function (club, body) { return post(club, '/time_off', body); },
        editOff: function (club, id, body) { return put(club, '/time_off/' + (+id || 0), body); },
        delOff: function (club, id) { return del(club, '/time_off/' + (+id || 0)); },
        /* the lessons in the way of a time off (owner, 10 Dec 2026: "instructors unavailable"): the plan (nothing written), and
           doing it for a time off that already exists. addOff / editOff take the same {affected, choices, notify, say_reason,
           message, understood} */
        coverPreview: function (club, body) { return post(club, '/cover_preview', body); },
        coverOff: function (club, id, body) { return post(club, '/time_off/' + (+id || 0) + '/cover', body); },
        hours: function (club, uid, body) { return put(club, '/hours/' + (+uid || 0), body); },
        configure: function (club, uid, body) { return put(club, '/instructor/' + (+uid || 0), body); },
        order: function (club, ids) { return put(club, '/order', { user_ids: ids }); }
    };
}

/* ═════════════ MciModel — the mockup's helpers, on the API's shapes (shared by both pages) ═════════════ */
app.factory('MciModel', MciModel);
MciModel.$inject = ['McFmt', 'McPickCore', 'McPickLists', '$state'];
function MciModel(McFmt, McPickCore, McPickLists, $state) {
    var DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var DOWL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    var KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    /* the eight swatches (one colour: the initials circle everywhere) */
    var COLOURS = ['#2563eb', '#db2777', '#059669', '#d97706', '#0891b2', '#7c3aed', '#dc2626', '#475569'];
    /* who can put a booking in an instructor's diary (instructor_booking_preferences) */
    var MODES = [['open', 'fa-door-open', 'Anyone', 'Members book straight into the diary'],
        ['admin_approval', 'fa-user-shield', 'An admin approves', 'Members ask; an admin says yes or no'],
        ['instructor_approval', 'fa-user-check', 'The instructor approves', 'Members ask; the instructor says yes or no'],
        ['admin_and_self', 'fa-user-lock', 'Admins and the instructor', 'Members can’t book; admins and the instructor can'],
        ['self_only', 'fa-lock', 'Only the instructor', 'Nobody else puts a booking in their diary']];
    // an instructor's 'solo' booking is a potential solo, flown dual first (owner, 29 Nov 2026): the dual icon, "potential solo" beside
    var KIND = { dual: { ic: 'fa-user-friends', k: 'dual', w: 'Dual lesson' }, solo: { ic: 'fa-user-friends', k: 'dual', w: 'Dual lesson · potential solo' },
        trial: { ic: 'fa-star', k: 'trial', w: 'Trial lesson' }, maint: { ic: 'fa-wrench', k: 'maint', w: 'Maintenance' },
        ground: { ic: 'fa-chalkboard', k: 'ground', w: 'Ground session' } };   // no aircraft (9 Dec 2026: its own kind, colour and icon)
    var TIMES = McPickLists.times('06:00', '22:00', 30);

    var m = {
        DOW: DOW, DOWL: DOWL, KEYS: KEYS, COLOURS: COLOURS, MODES: MODES,
        t2m: t2m, hm: hm, span: span, colourOf: colourOf, firstOf: firstOf, dowOf: dowOf, monthOf: monthOf,
        offRange: offRange, track: track, cell: cell, dayLine: dayLine, tags: tags, rolesLine: rolesLine, hotWord: hotWord,
        lesson: lesson, lessonsWords: lessonsWords, needItem: needItem, modeOf: modeOf, modeWords: modeWords, typeName: typeName, times: times,
        lineKey: lineKey, onMap: onMap, rowSub: rowSub, groupIcon: groupIcon, groupSub: groupSub, decorateTeach: decorateTeach,
        badge: badge, goState: goState
    };
    return m;

    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function t2m(t) { var p = String(t || '').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); }
    function hm(mins) { mins = Math.round(+mins || 0); return Math.floor(mins / 60) + ':' + p2(mins % 60); }
    /* a stretch of the day on the 06:00–22:00 track */
    function span(a, b) {
        var s = Math.max(360, t2m(a)), e = Math.min(1320, t2m(b));
        return '--a:' + ((s - 360) / 9.6).toFixed(2) + '%;--w:' + (Math.max(0, e - s) / 9.6).toFixed(2) + '%';
    }
    function colourOf(p) { var c = p && p.colour; return c ? String(c) : COLOURS[(+(p && p.user_id) || 0) % COLOURS.length]; }
    function firstOf(p) { return (p && (p.first_name || String(p.name || '').split(' ')[0])) || ''; }
    function dowOf(d) { var x = McFmt.pd(d); return x ? (x.getDay() + 6) % 7 : 0; }
    function monthOf(d) { var x = McFmt.pd(d); return x ? MONTHS[x.getMonth()] : ''; }
    /* "Mon 9 Nov" or "Mon 9 Nov to Fri 13 Nov" */
    function offRange(o) {
        if (!o) { return ''; }
        return o.first_day === o.last_day ? McFmt.day(o.first_day) : McFmt.day(o.first_day) + ' to ' + McFmt.day(o.last_day);
    }
    /* one day drawn on the track: hours offered (pale), lessons booked (the instructor's colour), time off (hatched) */
    function track(d) {
        var t = { av: [], bk: [], off: null };
        if (!d) { return t; }
        var whole = d.off && d.off.whole;
        if (d.hours) { ((d.hours.windows && d.hours.windows.length) ? d.hours.windows : [d.hours]).forEach(function (w) { t.av.push(span(w.from, w.to)); }); }
        (d.lessons || d.lesson_rows || []).forEach(function (l) { t.bk.push(span(l.from, l.to)); });
        if (d.off) { t.off = whole ? span('06:00', '22:00') : span(d.off.from, d.off.to); }
        return t;
    }
    /* a day of the week grid (the mockup's cellHtml) */
    function cell(i, d, today) {
        var whole = !!(d.off && d.off.whole), ls = d.lessons || [], h = d.hours, cl = d.clashes || [];
        var t = whole ? (d.off.title || 'Time off') : h ? h.from + '–' + h.to : ls.length ? 'Outside hours' : '—';
        var s = cl.length ? lessonsWords(cl) + ' to move' : ls.length ? lessonsWords(ls) + ' · ' + hm(d.booked_minutes)
            : whole ? 'Away' : h ? 'Free' : i.mode === 'none' ? 'No hours set' : 'Not in';
        var cls = (d.date === today ? 'mci-cell--today ' : '') + (whole ? 'mci-cell--off ' : (!h && !ls.length ? 'mci-cell--none ' : '')) + (cl.length ? 'mci-cell--clash' : '');
        return { date: d.date, day: McFmt.day(d.date), t: t, s: s, cls: cls, tr: track(d), off: !!d.off };
    }
    function dayLine(c) { return c ? (c.t === '—' ? c.s : c.t + ' · ' + c.s) : ''; }
    function hotWord(h, long) { return h === 'head' ? 'Head of Training' : h === 'deputy' ? (long ? 'Deputy Head of Training' : 'Deputy HoT') : ''; }
    /* the tags under a name: how they are booked, FI / CRI / IRI, Head of Training */
    function tags(i) {
        var out = [{ cls: 'ta-pill ta-pill--muted', ic: i.mode === 'weekly' ? 'fa-redo' : i.mode === 'dates' ? 'fa-calendar-day' : 'fa-clock',
            t: i.mode === 'weekly' ? 'Every week' : i.mode === 'dates' ? 'Dates only' : 'No hours' }];
        (i.roles || []).forEach(function (r) { out.push({ cls: 'mci-tag', t: r }); });
        if (i.hot) { out.push({ cls: 'mci-tag', ic: 'fa-award', t: hotWord(i.hot, true) }); }
        // 28 Nov 2026 (package examiners): an instructor who examines here
        if (i.examiner) { out.push({ cls: 'mci-tag', ic: 'fa-user-tie', t: 'Examiner' }); }
        return out;
    }
    function rolesLine(i) {
        var r = (i.roles || []).join(' · ');
        return r + (i.hot ? (r ? ' · ' : '') + (i.hot === 'head' ? 'HoT' : 'Deputy HoT') : '') || 'Instructor';
    }
    /* a lesson row: its kind, the words under the member's name */
    function lesson(l, now) {
        var k = KIND[l.kind] || KIND.dual;
        return { from: l.from, to: l.to, len: hm(l.minutes != null ? l.minutes : t2m(l.to) - t2m(l.from)), now: !!(now && l.from <= now && l.to > now),
            kind: k.k, ic: k.ic, who: l.who || (k.k === 'ground' ? (l.title || 'Nobody named') : 'Their own booking'), what: k.w + (l.lesson ? ' · ' + l.lesson : l.course ? ' · ' + l.course : ''),
            reg: l.reg || '', ground: !l.reg, date: l.date, day: McFmt.day(l.date), booking_id: l.booking_id, own: !!l.own };
    }
    /* "2 lessons", "1 lesson · 2 ground sessions": a ground session (9 Dec 2026, no aircraft) is never counted as a lesson */
    function lessonsWords(ls) {
        var g = (ls || []).filter(function (l) { return l && l.kind === 'ground'; }).length, n = (ls || []).length - g;
        return [n ? McFmt.plural(n, 'lesson') : '', g ? McFmt.plural(g, 'ground session') : ''].filter(Boolean).join(' · ');
    }
    /* a "Needs you" row of the API → an <mc-needs> item */
    function needItem(n) {
        return { tone: n.tone, icon: n.icon, t: n.text, s: n.sub, go: n.go || 'Open', state: n.page_state, params: n.params || {}, kind: n.kind, user_id: n.user_id, line: n.line };
    }
    function modeOf(k) { return MODES.filter(function (x) { return x[0] === k; })[0] || MODES[0]; }
    /* "Kate approves" / "Admins and Kate" */
    function modeWords(k, first) {
        var x = modeOf(k), f = first || 'the instructor';
        return { k: x[0], ic: x[1], t: x[2].replace('The instructor', f).replace('the instructor', f), s: x[3].replace('the instructor', f) };
    }
    function typeName(t) { return McPickCore.typeName(null, t); }
    /* the half-hours from 06:00 to 22:00, plus any time already saved that isn't on the half hour */
    function times(extra) {
        var list = TIMES.slice(), have = {};
        list.forEach(function (x) { have[x.v] = 1; });
        (extra || []).forEach(function (v) {
            v = String(v || '').slice(0, 5);
            if (/^\d\d:\d\d$/.test(v) && !have[v]) { have[v] = 1; list.push({ v: v, t: v, q: v.replace(':', '') }); }
        });
        return list.sort(function (a, b) { return a.v < b.v ? -1 : a.v > b.v ? 1 : 0; });
    }
    /* a date badge (the mockup's ins-date) */
    function badge(d) { var x = McFmt.pd(d); return x ? { dow: DOW[(x.getDay() + 6) % 7], n: x.getDate(), mon: McFmt.date(d).split(' ')[1] } : { dow: '', n: '', mon: '' }; }

    /* ── who teaches what ── */
    function lineKey(r) { return r.g + ':' + r.id; }
    function onMap(ticks) {
        var o = {};
        ((ticks && ticks.courses) || []).forEach(function (id) { o['course:' + id] = 1; });
        ((ticks && ticks.tuition) || []).forEach(function (id) { o['tuition:' + id] = 1; });
        ((ticks && ticks.experiences) || []).forEach(function (id) { o['experience:' + id] = 1; });
        return o;
    }
    function rowSub(r) {
        if (r.g === 'course') { return 'It has no instruction types of its own'; }
        var price = r.price != null && r.price !== '' && !isNaN(parseFloat(r.price)) ? McFmt.money(r.price) : '';
        if (r.g === 'experience') { return r.sub || (price ? price : 'Voucher or walk-in'); }
        var per = String(r.per || '');
        if (!price) { return per ? per.charAt(0).toUpperCase() + per.slice(1) : ''; }
        return price + (per ? (/^an? /.test(per) ? ' ' : ' · ') + per : '');
    }
    function groupIcon(g) { return g.kind === 'experiences' ? 'fa-star' : g.kind === 'any' ? 'fa-chalkboard-teacher' : 'fa-graduation-cap'; }
    function groupSub(g) {
        if (g.kind !== 'course') { return g.sub || ''; }
        return (g.sub ? g.sub + ' · ' : '') + McFmt.plural(+g.students || 0, 'student') + ' on it';
    }
    /* a /teach answer (or the one-instructor page's teach block) drawn: rows keyed, words ready */
    function decorateTeach(T) {
        (T.groups || []).forEach(function (g) {
            g._icon = groupIcon(g);
            g._sub = groupSub(g);
            (g.rows || []).forEach(function (r) {
                r._key = lineKey(r);
                r._sub = rowSub(r);
                r._label = r.g === 'course' ? 'Teaches it' : r.title;
            });
        });
        return T;
    }
    /* open a page by state, with the members v2 page when it exists */
    function goState(name, params) { if ($state.get(name)) { $state.go(name, params || {}); return true; } return false; }
}

/* ═════════════ mci-sort — drag a row by its handle (Reorder), exactly as the Aircraft page does ═════════════
   <section mci-sort="vm.moveTo(id, to)"> … <div class="mci-sortrow"> … <button class="mci-grip" data-id="…"> …
   Pointer events: one code for a mouse and a finger; the rows in between slide to make room; Esc puts it back. */
app.directive('mciSort', mciSortDirective);
mciSortDirective.$inject = ['$document', '$parse'];
function mciSortDirective($document, $parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var doc = $document[0], drag = null, fn = $parse(attrs.mciSort);
            function rowsOf() { return Array.prototype.slice.call(element[0].querySelectorAll('.mci-sortrow')); }
            function down(ev) {
                var grip = ev.target && ev.target.closest ? ev.target.closest('.mci-grip') : null;
                if (!grip || !element[0].contains(grip) || (ev.button != null && ev.button > 0)) { return; }
                var row = grip.closest('.mci-sortrow'), rows = rowsOf(), from = rows.indexOf(row);
                if (from < 0) { return; }
                ev.preventDefault();
                drag = { row: row, rows: rows, from: from, to: from, y0: ev.clientY, id: grip.getAttribute('data-id'), h: row.getBoundingClientRect().height,
                    mids: rows.map(function (r) { var b = r.getBoundingClientRect(); return b.top + b.height / 2; }) };
                row.classList.add('mci-drag');
                doc.body.classList.add('mci-dragging');
                try { grip.setPointerCapture(ev.pointerId); } catch (e) { /* not every browser */ }
            }
            function move(ev) {
                if (!drag) { return; }
                var d = drag, dy = ev.clientY - d.y0, y = d.mids[d.from] + dy, to = d.from;
                d.rows.forEach(function (r, i) { if (i < d.from && y < d.mids[i]) { to = Math.min(to, i); } if (i > d.from && y > d.mids[i]) { to = Math.max(to, i); } });
                d.to = to;
                d.row.style.transform = 'translateY(' + dy + 'px)';
                d.rows.forEach(function (r, i) {
                    if (r === d.row) { return; }
                    var s = (to < d.from && i >= to && i < d.from) ? d.h : (to > d.from && i <= to && i > d.from) ? -d.h : 0;
                    r.style.transform = s ? 'translateY(' + s + 'px)' : '';
                });
            }
            function end(cancel) {
                if (!drag) { return; }
                var d = drag;
                drag = null;
                doc.body.classList.remove('mci-dragging');
                d.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('mci-drag'); });
                if (cancel || d.to === d.from) { return; }
                scope.$apply(function () { fn(scope, { id: d.id, to: d.to }); });
            }
            function up() { end(false); }
            function cancel() { end(true); }
            function key(ev) { if ((ev.key === 'Escape' || ev.keyCode === 27) && drag) { ev.stopPropagation(); end(true); } }
            element[0].addEventListener('pointerdown', down);
            doc.addEventListener('pointermove', move);
            doc.addEventListener('pointerup', up);
            doc.addEventListener('pointercancel', cancel);
            doc.addEventListener('keydown', key, true);
            scope.$on('$destroy', function () {
                element[0].removeEventListener('pointerdown', down);
                doc.removeEventListener('pointermove', move);
                doc.removeEventListener('pointerup', up);
                doc.removeEventListener('pointercancel', cancel);
                doc.removeEventListener('keydown', key, true);
                doc.body.classList.remove('mci-dragging');
            });
        }
    };
}

/* ═════════════ THE TEAM: who teaches when, the team list, who teaches what ═════════════ */
app.controller('McInstructorsTeamController', McInstructorsTeamController);
McInstructorsTeamController.$inject = ['$scope', '$state', '$stateParams', '$window', '$document', '$timeout', 'MciData', 'MciModel', 'McClub', 'McFmt', 'McPickLists', 'ToastService', 'McxModel'];
function McInstructorsTeamController($scope, $state, $stateParams, $window, $document, $timeout, MciData, MciModel, McClub, McFmt, McPickLists, ToastService, McxModel) {
    var vm = this, M = MciModel;
    // 28 Nov 2026 (package examiners): Accounting staff, the Head of Training and instructors open this page for the Examiners
    // view only (?view=exam; the week and who teaches what are Ops'): their club is not an Ops club
    vm.club = McxModel.club();
    vm.teamOk = McClub.staff() || McClub.holds(vm.club, 'ops');
    vm.view = ['what', 'exam'].indexOf($stateParams.view) > -1 ? $stateParams.view : 'when';
    if (!vm.teamOk) { vm.view = 'exam'; }
    vm.lf = 'all';          // the team list's filter: everyone | the instructors who examine
    vm.visiting = [];       // the club's visiting examiners with access (the filtered list's last line)
    vm.exMany = false;      // more than 8 examiners: the find box shows on the Examiners view
    // an instructor or the Head of Training with no Manage Club area of their own: Back goes to the Instructor Dashboard
    vm.backState = McClub.staff() || McClub.holds(vm.club) ? '' : 'dashboard.manage_user';
    vm.backLabel = vm.backState ? 'Instructor Dashboard' : '';
    vm.from = /^\d{4}-\d\d-\d\d$/.test($stateParams.from || '') ? $stateParams.from : '';
    var wantReorder = !!$stateParams.reorder;
    vm.loading = true;
    vm.err = null;
    vm.wk = null;
    vm.teach = null;
    vm.teachErr = null;
    vm.can = {};
    vm.q = '';
    vm.cov = 'all';
    vm.sel = {};
    vm.dlg = null;
    vm.reorder = false;
    vm.day = -1;
    vm.needs = undefined;
    vm.M = M;

    /* the phone layout (one day at a time; lines instead of the table) is a different drawing, as in the mockup */
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    vm.phone = !!(mq && mq.matches);
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); }); }
    if (mq) { if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    vm.who = [
        ['manager', '<b>See every instructor</b> of their own club; change their hours, extra dates and time off on their behalf; choose what each one teaches and who can book them; order them on the scheduler; keep office notes.'],
        ['superadmin', 'Everything an admin can.'],
        ['ops', '<b>See every instructor</b>, their week, hours, time off and what they teach, and move or cover a lesson on the scheduler. They change nothing here, and don’t see the office notes.', 'part'],
        ['instructor', 'Set <b>their own</b> hours and time off in the Instructor Dashboard. They see the team’s week on the scheduler, not this page.', 'part'],
        ['member', 'See who can be booked when they book a lesson; nothing here.', 'no']
    ];
    /* the Members hub's five tabs (v1 names: the design switch opens their v2 page where there is one) */
    vm.hubTabs = [{ k: 'members', ic: 'fa-users', t: 'Members', st: 'dashboard.manage_club.members' },
        { k: 'joining', ic: 'fa-user-plus', t: 'Joining', st: 'dashboard.manage_club.member_requests' },
        { k: 'instructors', ic: 'fa-chalkboard-teacher', t: 'Instructors' },
        { k: 'missing', ic: 'fa-user-slash', t: 'Missing students', st: 'dashboard.manage_club.missing_students' },
        { k: 'records', ic: 'fa-folder-open', t: 'Records to file', st: 'dashboard.manage_club.records_to_file' }];
    vm.hub = function (t) { if (t.st) { $state.go(t.st); } };
    vm.addInstructor = function () {
        ToastService.success('Add an instructor in Members', 'Turn on the Instructor switch on a member, or invite someone as an instructor.');
        $state.go('dashboard.manage_club.members');
    };
    vm.barSub = function () {
        // a viewer who opens only Examiners (Accounting staff, the Head of Training, an instructor) sees none of the week
        if (!vm.teamOk) { return 'Who examines which skill tests' + (vm.clubTitle ? ' at ' + vm.clubTitle : '') + ', and the tests arranged'; }
        if (!vm.wk) { return 'When they teach, when they are away, what they teach'; }
        return McFmt.plural(vm.n, 'instructor') + ' at ' + vm.clubTitle + ': when they teach, when they are away, what they teach';
    };

    /* ── the week ── */
    function sync() {
        $state.go('.', { view: vm.view === 'when' ? null : vm.view, from: vm.from && vm.from !== vm.thisWeek ? vm.from : null, reorder: null }, { notify: false, location: 'replace' });
    }
    function refusal(d) {
        d = d || {};
        var e = d.error || 'REQUEST_FAILED';
        return { code: e, icon: e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'fa-lock' : 'fa-exclamation-triangle',
            title: e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'Not one of your pages' : e === 'NOT_FOUND' ? 'Club not found' : 'The instructors could not be loaded',
            text: d.message || (e === 'NETWORK_ERROR' ? 'ToAviate could not be reached.' : 'Something went wrong on our side.'), retry: e !== 'FORBIDDEN' && e !== 'NOT_A_MEMBER' };
    }
    function loadWeek(from, quiet) {
        if (!quiet) { vm.wkBusy = true; }
        return MciData.week(vm.club, from).then(function (d) {
            vm.wkBusy = false;
            vm.loading = false;
            if (!d || d.success === false) {
                // not an Ops page for this person (Accounting staff, the Head of Training, an instructor): the Examiners view only
                if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') && !vm.wk) { vm.teamOk = false; vm.err = null; if (vm.view !== 'exam') { vm.setView('exam'); } return; }
                if (!quiet || !vm.wk) { vm.err = refusal(d); }
                return;
            }
            vm.err = null;
            buildWeek(d);
        });
    }
    function decorate(i) {
        i._c = M.colourOf(i);
        i._first = M.firstOf(i);
        i._tags = M.tags(i);
        i._roles = M.rolesLine(i);
        i._cells = (i.days || []).map(function (d) { return M.cell(i, d, vm.today); });
        var b = (i.week && i.week.booked_minutes) || 0, o = (i.week && i.week.offered_minutes) || 0;
        i._sum = { b: M.hm(b), o: o ? M.hm(o) : '', pct: o ? Math.round(b / o * 100) : 0, bar: o ? '--v:' + Math.min(100, Math.round(b / o * 100)) + '%' : '' };
        var crs = i.courses || [];
        i._crs = crs.slice(0, 3);
        i._crsMore = crs.length > 3 ? crs.length - 3 : 0;
        i._fig = M.hm(i.month_minutes || 0) + ' in ' + vm.monthShort;
        i._figSub = i.next_off ? 'Off ' + McFmt.day(i.next_off.first_day) + (i.next_off.first_day !== i.next_off.last_day ? ' +' : '') : McFmt.plural(+i.students || 0, 'student');
        return i;
    }
    function buildWeek(d) {
        var newWeek = !vm.wk || vm.wk.from !== d.from;
        vm.wk = d;
        vm.can = d.can || {};
        vm.today = d.today;
        vm.now = d.now;
        vm.from = d.from;
        vm.thisWeek = d.this_week;
        vm.clubTitle = String((d.club && d.club.title) || McClub.title(vm.club) || 'the club').trim();
        if (d.club && d.club.title) { McClub.setTitle(vm.club, vm.clubTitle); }
        vm.monthShort = (M.monthOf(d.today) || '').slice(0, 3);
        vm.days = (d.days || []).map(function (x, k) { return { ymd: x, k: k, dow: M.DOW[k], n: +String(x).slice(8, 10), today: x === d.today, cover: (d.cover || [])[k] || 0, label: McFmt.day(x) }; });
        vm.weekLabel = vm.days.length ? McFmt.day(vm.days[0].ymd) + ' – ' + McFmt.day(vm.days[vm.days.length - 1].ymd) : '';
        vm.team = (d.instructors || []).map(decorate);
        vm.n = vm.team.length;
        vm.needs = (d.needs || []).map(M.needItem);
        vm.visiting = d.visiting_examiners || [];
        vm.exN = vm.team.filter(function (i) { return i.examiner; }).length;
        if (newWeek || vm.day < 0) { var ti = d.days ? d.days.indexOf(d.today) : -1; vm.day = ti > -1 ? ti : 0; }
        if (!vm.reorder) { vm.order = vm.team.slice(); }
        if (wantReorder) { wantReorder = false; if (vm.can.configure && vm.n > 1 && vm.view !== 'what') { vm.reorder = true; vm.order = vm.team.slice(); vm.q = ''; } }
        vm.filter();
        sync();
    }
    function match(i) { var q = String(vm.q || '').trim().toLowerCase(); return !q || String(i.name || '').toLowerCase().indexOf(q) > -1; }
    vm.filter = function () {
        vm.shown = (vm.team || []).filter(match);
        // the team list (not the week): "Everyone" or only the instructors who examine (28 Nov)
        vm.listed = vm.lf === 'ex' ? vm.shown.filter(function (i) { return i.examiner; }) : vm.shown;
        if (vm.teach) { vm.tshown = (vm.teach.instructors || []).filter(match); }
    };
    vm.week = function (n) {
        if (!vm.wk) { return; }
        var to = n === 0 ? vm.thisWeek : McFmt.addDays(vm.from, n);
        vm.from = to;
        loadWeek(to);
    };
    vm.setDay = function (k) { vm.day = k; };
    vm.dayLine = M.dayLine;
    vm.open = function (i) { $state.go('dashboard.v2.mc_instructor', { user_id: i.user_id, tab: null }); };
    vm.openTab = function (i, tab) { $state.go('dashboard.v2.mc_instructor', { user_id: i.user_id, tab: tab }); };
    vm.openDay = function (i, c) { $state.go('dashboard.v2.mc_instructor', { user_id: i.user_id, tab: c.off ? 'off' : 'avail' }); };
    vm.needGo = function (x) {
        // 28 Nov: an examiner who gave more than 25 % of the student's instruction → the Examiners view
        if (x.kind === 'share' || (x.params && x.params.view === 'exam')) { vm.setView('exam'); return; }
        if (x.kind === 'gap' || x.state === 'dashboard.v2.mc_instructors') { vm.setView('what'); vm.cov = 'none'; vm.q = ''; vm.filter(); buildBoard(); return; }
        if (x.state) { $state.go(x.state, x.params || {}); }
    };

    /* ── the view switch ── */
    vm.setView = function (v) {
        vm.view = v === 'what' || v === 'exam' ? v : 'when';
        if (!vm.teamOk) { vm.view = 'exam'; }
        vm.reorder = false;
        if (vm.view === 'what' && !vm.teach) { loadTeach(); }
        sync();
    };

    /* ── Reorder (Admin area): drag by the handle or the arrows; Done saves ── */
    vm.toggleReorder = function () {
        if (!vm.reorder) { vm.reorder = true; vm.q = ''; vm.filter(); vm.order = vm.team.slice(); return; }
        var ids = vm.order.map(function (i) { return +i.user_id; }), was = vm.team.map(function (i) { return +i.user_id; });
        if (ids.join(',') === was.join(',')) { vm.reorder = false; return; }
        vm.ordering = true;
        MciData.order(vm.club, ids).then(function (d) {
            vm.ordering = false;
            if (!d || d.success === false) { ToastService.error('Order not saved', (d && d.message) || 'Try again.'); return; }
            vm.reorder = false;
            ToastService.success('Order saved', 'The scheduler rows follow it.');
            loadWeek(vm.from, true);
        });
    };
    vm.move = function (i, by) {
        var k = vm.order.indexOf(i), j = k + by;
        if (k < 0 || j < 0 || j >= vm.order.length) { return; }
        vm.order[k] = vm.order[j];
        vm.order[j] = i;
    };
    vm.moveTo = function (id, to) {
        var k = -1;
        vm.order.forEach(function (x, n) { if (String(x.user_id) === String(id)) { k = n; } });
        if (k < 0 || to === k || to < 0 || to >= vm.order.length) { return; }
        vm.order.splice(to, 0, vm.order.splice(k, 1)[0]);
    };

    /* ── who teaches what ── */
    function loadTeach() {
        vm.teachBusy = true;
        return MciData.teach(vm.club).then(function (d) {
            vm.teachBusy = false;
            if (!d || d.success === false) { vm.teachErr = refusal(d); return; }
            vm.teachErr = null;
            setTeach(d);
        });
    }
    function setTeach(d) {
        vm.teach = M.decorateTeach(d);
        if (d.can) { vm.can = angular.extend({}, vm.can, d.can); }
        buildBoard();
    }
    function buildBoard() {
        var T = vm.teach;
        if (!T) { return; }
        var byId = {};
        (T.instructors || []).forEach(function (i) {
            i._on = M.onMap(i.ticks);
            i._c = M.colourOf(i);
            i._first = M.firstOf(i);
            i._roles = (i.roles || []).join(' · ');
            byId[i.user_id] = i;
        });
        var N = vm.tn = (T.instructors || []).length, all = 0, one = 0, none = 0;
        vm.rowByKey = {};
        (T.groups || []).forEach(function (g) {
            g._by = (g.taught_by || []).length;
            (g.rows || []).forEach(function (r) {
                r._who = (r.who || []).map(function (id) { return byId[id]; }).filter(Boolean);
                r._whoShown = r._who.slice(0, 6);
                all++;
                if (r.st === 'one') { one++; }
                if (r.st === 'none') { none++; }
                var first = r._who[0] ? r._who[0]._first : '';
                r._nTxt = r.st === 'open' ? 'All' : r.st === 'one' ? 'Only ' + first : r.st === 'none' ? 'Nobody' : String(r._who.length);
                r._nCls = r.st === 'none' ? 'mci-tb__n--bad' : r.st === 'one' ? 'mci-tb__n--warn' : '';
                r._group = g;
                vm.rowByKey[r._key] = r;
            });
        });
        (T.instructors || []).forEach(function (i) {
            var k = 0;
            angular.forEach(vm.rowByKey, function (r) { if (i._on[r._key]) { k++; } });
            i._n = k;
        });
        vm.allN = all;
        vm.openL = !!(T.open && T.open.lessons);
        vm.openE = !!(T.open && T.open.experiences);
        var f = vm.cov;
        vm.covTiles = [{ act: true, av: 'all', on: f === 'all', k: 'On offer', v: String(all) }];
        if (N > 1) { vm.covTiles.push({ act: true, av: 'one', on: f === 'one', tone: one ? 'attn' : '', k: one === 1 ? 'Rests on one instructor' : 'Rest on one instructor', v: String(one) }); }
        vm.covTiles.push({ act: true, av: 'none', on: f === 'none', tone: none ? 'bad' : '', k: 'Nobody teaches', v: String(none) });
        vm.shownGroups = (T.groups || []).map(function (g) {
            return { g: g, rows: (g.rows || []).filter(function (r) { return f === 'all' || r.st === f; }) };
        }).filter(function (x) { return x.rows.length; });
        vm.cols = [];
        vm.shownGroups.forEach(function (x) { x.rows.forEach(function (r, k) { vm.cols.push({ r: r, key: r._key, first: k === 0 }); }); });
        vm.filter();
        restage();
    }
    vm.setCov = function (v) { vm.cov = v; buildBoard(); };
    vm.covAll = function () { vm.cov = 'all'; buildBoard(); };
    function saveTeach(body, done) {
        vm.teachSaving = true;
        return MciData.saveTeach(vm.club, body).then(function (d) {
            vm.teachSaving = false;
            if (!d || d.success === false) {
                ToastService.error('Not saved', (d && d.message) || 'Nothing was changed.');
                buildBoard();          // put the ticks back as the server has them
                return null;
            }
            setTeach(d);
            loadWeek(vm.from, true);   // the team list's courses and the "Needs you" strip follow
            if (done) { done(d); }
            return d;
        });
    }
    /* one cell */
    vm.face = function (i, c) {
        if (!vm.can.configure) { return; }
        var on = !i._on[c.key], r = c.r;
        i._on[c.key] = on ? 1 : 0;
        saveTeach({ user_ids: [+i.user_id], set: [{ g: r.g, id: +r.id, on: on }] }, function () {
            ToastService.success(r.full + ': ' + i._first + (on ? ' added' : ' removed'));
        });
    };

    /* ── the dialogs: one line (a column heading, a phone line) · pick several · set what they teach ── */
    vm.dq = '';
    function dmatch(i) { var q = String(vm.dq || '').trim().toLowerCase(); return !q || String(i.name || '').toLowerCase().indexOf(q) > -1; }
    vm.dvis = function () { return ((vm.teach && vm.teach.instructors) || []).filter(dmatch); };
    vm.openLine = function (r) { vm.dq = ''; vm.dlg = { kind: 'line', key: r._key }; };
    vm.line = function () { return vm.dlg && vm.rowByKey ? vm.rowByKey[vm.dlg.key] : null; };
    vm.lineAllOn = function () { var r = vm.line(), v = vm.dvis(); return !!r && v.length > 0 && v.every(function (i) { return i._on[r._key]; }); };
    vm.pkLine = function (i) {
        var r = vm.line();
        if (!r || !vm.can.configure) { return; }
        var on = !!i._on[r._key];
        saveTeach({ user_ids: [+i.user_id], set: [{ g: r.g, id: +r.id, on: on }] }, function () {
            ToastService.success(r.full + ': ' + i._first + (on ? ' added' : ' removed'));
        });
    };
    vm.lineEvery = function (on) {
        var r = vm.line(), vis = vm.dvis();
        if (!r || !vis.length || !vm.can.configure) { return; }
        var filtered = !!String(vm.dq || '').trim();
        saveTeach({ user_ids: vis.map(function (i) { return +i.user_id; }), set: [{ g: r.g, id: +r.id, on: !!on }] }, function () {
            ToastService.success(r.full + ': ' + (filtered ? McFmt.plural(vis.length, 'instructor') + (on ? ' added' : ' removed') : on ? 'everyone teaches it' : 'nobody teaches it'));
        });
    };
    /* several instructors: selected in the table, or in the phone's sheet */
    vm.selected = function () { return ((vm.teach && vm.teach.instructors) || []).filter(function (i) { return vm.sel[i.user_id]; }); };
    vm.selN = function () { return vm.selected().length; };
    vm.selWho = function () {
        var s = vm.selected();
        return s.slice(0, 4).map(function (i) { return i._first; }).join(', ') + (s.length > 4 ? ' +' + (s.length - 4) : '');
    };
    vm.allSel = function () { return (vm.tshown || []).length > 0 && vm.tshown.every(function (i) { return vm.sel[i.user_id]; }); };
    vm.pickAll = function () { var on = !vm.allSel(); (vm.tshown || []).forEach(function (i) { if (on) { vm.sel[i.user_id] = true; } else { delete vm.sel[i.user_id]; } }); };
    vm.pickEvery = function (on) { vm.dvis().forEach(function (i) { if (on) { vm.sel[i.user_id] = true; } else { delete vm.sel[i.user_id]; } }); };
    vm.pickNone = function () { vm.sel = {}; };
    vm.selChanged = function (i) { if (!vm.sel[i.user_id]) { delete vm.sel[i.user_id]; } };
    vm.openDlg = function (kind) {
        vm.dq = '';
        if (kind === 'set') { vm.bulk = {}; vm.copy = ''; restage(); }
        vm.dlg = { kind: kind };
    };
    vm.closeDlg = function () { vm.dlg = null; };
    /* staged changes for "Set what they teach": a tick you don't touch stays as it is for each instructor */
    vm.bulk = {};
    vm.copy = '';
    function stage(r, to) {
        var key = r._key, sel = vm.selected(), has = sel.filter(function (i) { return i._on[key]; }).length;
        if (to === null) { to = (key in vm.bulk ? vm.bulk[key] : has === sel.length ? 1 : 0) ? 0 : 1; }
        if ((to === 1 && has === sel.length) || (to === 0 && has === 0)) { delete vm.bulk[key]; } else { vm.bulk[key] = to; }
    }
    function restage() {
        if (!vm.teach) { return; }
        var sel = vm.selected(), n = sel.length, them = n === 1 ? sel[0]._first : 'all ' + n;
        vm.chips = {};
        angular.forEach(vm.rowByKey || {}, function (r, key) {
            var has = sel.filter(function (i) { return i._on[key]; }).length, staged = key in vm.bulk;
            var st = staged ? (vm.bulk[key] ? 'on' : 'off') : (n && has === n) ? 'on' : has ? 'some' : 'off';
            vm.chips[key] = { st: st, staged: staged,
                s: staged ? (vm.bulk[key] ? 'Changes: ' + them + ' will teach it' : 'Changes: ' + (n === 1 ? sel[0]._first + ' won’t teach it' : 'none of the ' + n + ' will teach it'))
                    : st === 'some' ? has + ' of ' + n + ' teach it now' : r._sub };
        });
        vm.nChg = Object.keys(vm.bulk).length;
        vm.copyList = McPickLists.people(((vm.teach && vm.teach.instructors) || []).map(function (i) {
            return { v: String(i.user_id), name: 'The same as ' + i.name, sub: i._roles || 'Instructor', instructor: { code: i.initials, colour: i._c } };
        }));
    }
    vm.setChip = function (r) { stage(r, null); restage(); };
    vm.setGroup = function (g, on) { (g.rows || []).forEach(function (r) { stage(r, on ? 1 : 0); }); restage(); };
    vm.setAll = function (on) { vm.copy = ''; angular.forEach(vm.rowByKey, function (r) { stage(r, on ? 1 : 0); }); restage(); };
    vm.setCopy = function (v) {
        vm.copy = v || '';
        vm.bulk = {};
        var src = ((vm.teach && vm.teach.instructors) || []).filter(function (i) { return String(i.user_id) === String(v); })[0];
        if (src) { angular.forEach(vm.rowByKey, function (r, key) { stage(r, src._on[key] ? 1 : 0); }); }
        restage();
    };
    vm.setApply = function () {
        var sel = vm.selected(), keys = Object.keys(vm.bulk);
        if (!sel.length || !keys.length) { return; }
        var set = keys.map(function (k) { var r = vm.rowByKey[k]; return { g: r.g, id: +r.id, on: !!vm.bulk[k] }; });
        saveTeach({ user_ids: sel.map(function (i) { return +i.user_id; }), set: set }, function () {
            ToastService.success('Saved: ' + McFmt.plural(keys.length, 'change') + ' for ' + McFmt.plural(sel.length, 'instructor'));
            vm.dlg = null;
            vm.bulk = {};
            vm.copy = '';
            vm.sel = {};
            restage();
        });
    };
    vm.setTitle = function () { var s = vm.selected(); return s.length === 1 ? 'What ' + s[0].name + ' teaches' : 'What ' + s.length + ' instructors teach'; };
    vm.setSub = function () { var s = vm.selected(); return s.slice(0, 6).map(function (i) { return i._first; }).join(', ') + (s.length > 6 ? ' and ' + (s.length - 6) + ' more' : ''); };
    $scope.$watch(function () { return Object.keys(vm.sel).join(','); }, function () { if (vm.dlg && vm.dlg.kind === 'set') { return; } restage(); });

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && vm.dlg && !document.querySelector('.ta-combo--open')) { $scope.$evalAsync(function () { vm.dlg = null; }); }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document[0].removeEventListener('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
    });

    /* ── 28 Nov 2026 (package examiners): the team list's filter, and what the Examiners view tells the page ── */
    vm.setLf = function (v) { vm.lf = v === 'ex' ? 'ex' : 'all'; vm.filter(); };
    vm.visitingLine = function () {
        var v = vm.visiting || [];
        return v.length ? 'Also ' + McFmt.plural(v.length, 'visiting examiner') + ', not instructors here: ' + McxModel.list2(v) + '.' : 'No visiting examiners.';
    };
    // the Examiners view's read: who may open the week (can.team), and whether the find box is worth showing
    vm.examinersRead = function (d, n) {
        vm.exMany = n > 8;
        var team = !!(d && d.can && d.can.team);
        if (team && !vm.teamOk) { vm.teamOk = true; if (!vm.wk) { loadWeek(vm.from); } }
        if (!team && vm.teamOk) { vm.teamOk = false; if (vm.view !== 'exam') { vm.setView('exam'); } }
        if (d && d.club && d.club.title && !vm.clubTitle) { vm.clubTitle = String(d.club.title).trim(); }
    };
    // a change on Examiners (a tick, a new examiner): the week's Examiner tags, its needs and the visiting line follow
    $scope.$on('mcx:changed', function () { if (vm.teamOk && vm.wk) { loadWeek(vm.from, true); } });

    vm.retry = function () { vm.loading = true; vm.err = null; if (vm.teamOk) { loadWeek(vm.from); } else { vm.loading = false; } if (vm.view === 'what') { loadTeach(); } };
    if (vm.teamOk) { loadWeek(vm.from); } else { vm.loading = false; sync(); }
    if (vm.view === 'what') { loadTeach(); }
}

/* ═════════════ ONE INSTRUCTOR: five tabs, the time-off and extra-date dialogs ═════════════ */
app.controller('McInstructorController', McInstructorController);
McInstructorController.$inject = ['$scope', '$state', '$stateParams', '$document', '$timeout', 'MciData', 'MciModel', 'McClub', 'McFmt', 'ToastService', 'TaClock'];
function McInstructorController($scope, $state, $stateParams, $document, $timeout, MciData, MciModel, McClub, McFmt, ToastService, TaClock) {
    var vm = this, M = MciModel;
    var TABS = ['overview', 'avail', 'off', 'teach', 'hours'];
    /* the write guard refuses emoji before sending and toasts it itself (writeGuardService.js); the page says it on the field */
    var EMOJI = 'UNSUPPORTED_CHARACTERS', EMOJI_MSG = 'Emoji can’t be saved. Take them out and try again.';
    vm.club = McClub.id('ops');
    vm.uid = +$stateParams.user_id || 0;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'overview';
    vm.loading = true;
    vm.err = null;
    vm.d = null;
    vm.can = {};
    vm.dlg = null;
    vm.confirm = null;
    vm.modeEdit = null;
    vm.M = M;
    vm.COLOURS = M.COLOURS;
    vm.tabs = [['overview', 'fa-th-large', 'Overview'], ['avail', 'fa-clock', 'Availability'], ['off', 'fa-umbrella-beach', 'Time off'],
        ['teach', 'fa-chalkboard-teacher', 'What they teach'], ['hours', 'fa-stopwatch', 'Hours & charges']];

    function sync() { $state.go('.', { tab: vm.tab === 'overview' ? null : vm.tab, at: null }, { notify: false, location: 'replace' }); }
    vm.setTab = function (t) {
        vm.tab = TABS.indexOf(t) > -1 ? t : 'overview';
        vm.confirm = null;
        vm.modeEdit = null;
        dropDraft();
        sync();
        try { window.scrollTo(0, 0); } catch (e) { /* jsdom */ }
    };
    vm.back = function () { $state.go('dashboard.v2.mc_instructors'); };

    /* ── the read ── */
    function load(quiet) {
        return MciData.one(vm.club, vm.uid).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) {
                if (!quiet || !vm.d) {
                    var e = (d && d.error) || 'REQUEST_FAILED';
                    vm.err = { code: e, icon: e === 'NOT_FOUND' ? 'fa-user-slash' : e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'fa-lock' : 'fa-exclamation-triangle',
                        title: e === 'NOT_FOUND' ? 'Not an instructor here' : e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'Not one of your pages' : 'This instructor could not be loaded',
                        text: (d && d.message) || (e === 'NOT_FOUND' ? 'They may have left the club, or their Instructor switch is off.' : 'Try again in a moment.'),
                        retry: ['NOT_FOUND', 'FORBIDDEN', 'NOT_A_MEMBER'].indexOf(e) < 0 };
                }
                return null;
            }
            vm.err = null;
            build(d);
            return d;
        });
    }
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };

    function build(d) {
        vm.d = d;
        vm.can = d.can || {};
        /* time off (add, change, remove, "Mark as away") is the Ops area's since 10 Dec 2026 (owner, on "instructors unavailable":
           "ops staff should be able to do so"): the server's can.time_off. An older server has no such key: can.diary, as before. */
        vm.canOff = vm.can.time_off !== undefined ? !!vm.can.time_off : !!vm.can.diary;
        vm.today = d.today;
        vm.now = clubHm();
        var i = vm.i = d.instructor || {};
        i._c = M.colourOf(i);
        vm.first = M.firstOf(i) || 'They';
        vm.clubTitle = String((d.club && d.club.title) || McClub.title(vm.club) || 'the club').trim();
        if (d.club && d.club.title) { McClub.setTitle(vm.club, vm.clubTitle); }
        vm.month = M.monthOf(d.today);
        vm.st = i.status || { tone: 'muted', label: '' };
        vm.heroSub = 'Instructor' + ((i.roles || []).length ? ' · ' + i.roles.join(' · ') : '') + (i.hot ? ' · ' + M.hotWord(i.hot, true) : '');
        var w = d.week || {};
        vm.facts = [
            { k: 'Booked this week', v: M.hm(w.booked_minutes || 0) + (w.offered_minutes ? ' of ' + M.hm(w.offered_minutes) : '') },
            { k: 'Next time off', v: i.next_off ? McFmt.day(i.next_off.first_day) : 'None planned' },
            { k: 'Students', v: String(+i.students || 0) },
            { k: 'Instructed in ' + vm.month, v: M.hm((d.hours && d.hours.this_month && d.hours.this_month.minutes) || 0) }
        ];
        vm.needs = (i.needs || []).map(M.needItem);
        buildToday();
        buildBooking();
        vm.emails = angular.copy(d.emails || {});
        vm.notesOn = d.hasOwnProperty('notes') && d.notes !== null && d.notes !== undefined;
        vm.notes = { text: vm.notesOn ? String(d.notes || '') : '', saved: vm.notesOn ? String(d.notes || '') : '' };
        buildAvail();
        buildOff();
        buildTeach(d.teach);
        buildRail();
        buildHours();
    }

    /* the club's time now, 'HH:mm' (TaClock, 12 Dec 2026): today's "Teaching now" and the time-off default follow it while
       the page is open (the tick below), never the device's clock or the read's frozen `now` */
    function clubHm() { return TaClock.club().format('HH:mm'); }
    TaClock.every($scope, function () {
        if (!vm.d || !vm.i) { return; }
        var hm = clubHm();
        if (hm === vm.now) { return; }
        vm.now = hm;
        if (vm.today === TaClock.clubToday()) { buildToday(); }
    });

    /* ── Overview ── */
    function buildToday() {
        var x = vm.i.today || {}, whole = !!(x.off && x.off.whole), ls = x.lessons || [];
        vm.tday = {
            label: 'Today, ' + McFmt.day(vm.today),
            // E45 (owner, 22 Nov 2026): lessons on a day with no hours read "Outside hours", as the week's cell says
            sub: whole ? 'Away: ' + (x.off.title || 'time off') : x.hours ? 'In ' + x.hours.from + ' to ' + x.hours.to + ' · ' + (ls.length ? M.lessonsWords(ls) + ', ' + M.hm(x.booked_minutes) + ' booked' : 'nothing booked')
                : ls.length ? 'Outside hours · ' + M.lessonsWords(ls) + ', ' + M.hm(x.booked_minutes) + ' booked' : 'Not in today',
            tr: M.track(x),
            lessons: ls.map(function (l) { return M.lesson(l, vm.now); }),
            none: vm.i.mode === 'none' ? vm.first + ' has no hours at ' + vm.clubTitle + ' yet, so members can’t book a lesson with them.' : 'No lessons booked with ' + vm.first + ' today.'
        };
    }
    function buildBooking() {
        var b = vm.d.booking || {};
        vm.bk = { lessons: b.lessons || 'open', experiences: b.experiences || 'open', limit: +b.limit || 0, ready: b.limit_ready !== false, club: +b.club_limit || 0 };
        vm.modeRows = [{ k: 'lessons', label: 'Lessons', field: 'booking_mode' }, { k: 'experiences', label: 'Trial lessons and voucher flights', field: 'experience_booking_mode' }];
        vm.modeOpts = M.MODES.map(function (x) { return M.modeWords(x[0], vm.first); });
    }
    vm.modeNow = function (k) { return M.modeWords(vm.bk[k], vm.first); };
    vm.setModeEdit = function (k) { vm.modeEdit = vm.modeEdit === k ? null : k; };
    function configure(body, done, fail) {
        return MciData.configure(vm.club, vm.uid, body).then(function (d) {
            if (!d || d.success === false) {
                // emoji: the write guard's interceptor has already said it (naming the field); never a second toast
                if (!(d && d.error === EMOJI)) { ToastService.error('Not saved', (d && d.message) || 'Nothing was changed.'); }
                if (fail) { fail(d); }
                return null;
            }
            if (d.instructor) { angular.extend(vm.i, d.instructor); vm.i._c = M.colourOf(vm.i); }
            if (d.emails) { vm.emails = angular.copy(d.emails); }
            if (d.booking) { vm.d.booking = d.booking; buildBooking(); }
            if (d.hasOwnProperty('notes') && d.notes !== null && d.notes !== undefined) { vm.notes.saved = vm.notes.text = String(d.notes || ''); }
            if (done) { done(d); }
            return d;
        });
    }
    vm.setMode = function (row, k) {
        if (!vm.can.configure) { return; }
        var body = {};
        body[row.field] = k;
        configure(body, function () {
            vm.modeEdit = null;
            var w = M.modeWords(k, vm.first);
            ToastService.success((row.k === 'lessons' ? 'Lessons' : 'Trial and voucher flights') + ' with ' + vm.first + ': ' + w.t.charAt(0).toLowerCase() + w.t.slice(1));
        });
    };
    var limitTimer = null;
    vm.limit = function (by) {
        if (!vm.can.configure || !vm.bk.ready) { return; }
        vm.bk.limit = Math.max(0, Math.min(50, vm.bk.limit + by));
        if (limitTimer) { $timeout.cancel(limitTimer); }
        var want = vm.bk.limit;
        limitTimer = $timeout(function () {
            limitTimer = null;
            configure({ limit: want }, function () { ToastService.success('Saved', want ? 'At most ' + McFmt.plural(want, 'trial or voucher flight') + ' a day with ' + vm.first + '.' : 'The club’s own limit applies.'); });
        }, 600);
    };
    vm.limitLine = function () {
        if (vm.bk.limit) { return 'After ' + McFmt.plural(vm.bk.limit, 'flight') + ' in a day, ' + vm.first + ' is no longer offered for another.'; }
        return vm.bk.club ? 'The club’s own limit applies: ' + vm.bk.club + ' a day.' : 'The club’s own limit applies: the club has none.';
    };
    function hexOf(c) {
        c = String(c || '').trim().toLowerCase();
        var m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
        if (m) { return '#' + [m[1], m[2], m[3]].map(function (x) { var h = (+x).toString(16); return h.length < 2 ? '0' + h : h; }).join(''); }
        return c;
    }
    vm.isColour = function (c) { return hexOf(vm.i.colour) === c; };
    vm.setColour = function (c) {
        if (!vm.can.configure || vm.isColour(c)) { return; }
        var was = vm.i.colour;
        vm.i.colour = c;
        vm.i._c = c;
        configure({ colour: c }, function () { ToastService.success('Colour saved'); }, function () { vm.i.colour = was; vm.i._c = M.colourOf(vm.i); });
    };
    vm.setEmail = function (k) {
        if (!vm.can.configure) { return; }
        var on = !!vm.emails[k], body = { emails: {} };
        body.emails[k] = on;
        configure(body, function () { ToastService.success('Saved'); }, function () { vm.emails[k] = !on; });
    };
    vm.saveNotes = function () {
        if (!vm.can.notes) { return; }
        var t = String(vm.notes.text || '');
        vm.notes.err = '';
        configure({ notes: t }, function () { ToastService.success('Notes saved'); }, function (d) {
            if (d && (d.error === EMOJI || (d.error === 'VALIDATION_ERROR' && d.field === 'notes'))) { vm.notes.err = d.error === EMOJI ? EMOJI_MSG : (d.message || 'Check the notes.'); }
        });
    };
    vm.notesDirty = function () { return vm.notes && vm.notes.text !== vm.notes.saved; };
    vm.needGo = function (x) {
        if (x.kind === 'share' || (x.params && x.params.view === 'exam')) { $state.go('dashboard.v2.mc_instructors', { view: 'exam' }); return; }   // 28 Nov: Examiners
        if (x.kind === 'gap' || x.state === 'dashboard.v2.mc_instructors') { $state.go('dashboard.v2.mc_instructors', { view: 'what' }); return; }
        if (x.state === 'dashboard.v2.mc_instructor' && +x.params.user_id === vm.uid) { vm.setTab(x.params.tab || 'overview'); return; }
        if (x.state) { $state.go(x.state, x.params || {}); }
    };
    vm.goReorder = function () { $state.go('dashboard.v2.mc_instructors', { reorder: 1 }); };
    vm.goMatrix = function () { $state.go('dashboard.v2.mc_instructors', { view: 'what' }); };
    vm.goScheduler = function () { $state.go('dashboard.scheduler_v2', { date: vm.today }); };
    vm.goBooking = function (l) { $state.go('dashboard.scheduler_v2.edit', { booking_id: l.booking_id, date: l.date }); };
    /* their member page (the members package's v2 page when it is there; else the classic one, which the switch may map) */
    vm.goMember = function (tab) {
        var mid = vm.i.member_id;
        if (!mid) { return; }
        if (!M.goState('dashboard.v2.mc_member', { member_id: mid, tab: tab || null })) { $state.go('dashboard.manage_club.edit_member', { member_id: mid }); }
    };
    vm.goState = function (name, params) { $state.go(name, params || {}); };

    /* ── Availability ── */
    function buildAvail() {
        var a = vm.d.availability || {};
        vm.av = a;
        vm.mode = a.mode || 'none';
        var extra = [];
        angular.forEach(a.days || {}, function (x) { extra.push(x.from, x.to); });
        (a.extra_dates || []).forEach(function (e) { extra.push(e.from, e.to); });
        vm.times = M.times(extra);
        dropDraft();
        vm.extras = (a.extra_dates || []).filter(function (e) { return e.date >= vm.today; }).sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.from < y.from ? -1 : 1); })
            .map(function (e) { var b = M.badge(e.date); return angular.extend({}, e, { _b: b, _len: M.hm(e.minutes != null ? e.minutes : M.t2m(e.to) - M.t2m(e.from)), _day: McFmt.day(e.date) }); });
        vm.preview = (a.preview || []).map(function (p, n) {
            var whole = !!(p.whole_off || (p.off && p.off.whole)), x = McFmt.pd(p.date);
            var lsN = +p.lessons || (p.lesson_rows || []).length;
            return { d: n === 0 ? 'Today' : M.DOW[M.dowOf(p.date)], n: x ? x.getDate() + ' ' + McFmt.date(p.date).split(' ')[1] : '', off: whole || !p.hours, whole: whole,
                offTitle: whole && p.off && p.off.title ? ' · ' + p.off.title : '',
                h: p.hours && !whole ? p.hours.from + '–' + p.hours.to : '', extra: !!(p.hours && p.hours.source === 'extra'), ls: lsN,
                tr: M.track({ hours: whole ? null : p.hours, lesson_rows: p.lesson_rows || [], off: whole ? { whole: true } : p.off }), drawn: whole || !!p.hours };
        });
    }
    function weekRows(days) {
        return M.KEYS.map(function (k, n) { var x = (days || {})[k] || {}; return { k: k, n: n, name: M.DOWL[n], on: !!x.on, from: String(x.from || '09:00').slice(0, 5), to: String(x.to || '17:00').slice(0, 5) }; });
    }
    function dropDraft() { vm.wk = weekRows(vm.av && vm.av.days); vm.wkDirty = false; vm.modeDraft = null; decorateWeek(); }
    function decorateWeek() {
        var total = 0;
        (vm.wk || []).forEach(function (r) {
            var len = M.t2m(r.to) - M.t2m(r.from);
            r._len = r.on ? M.hm(Math.max(0, len)) : '—';
            r._tr = r.on ? M.span(r.from, r.to) : '';
            if (r.on && len > 0) { total += len; }
        });
        vm.wkTotal = M.hm(total);
    }
    vm.shownMode = function () { return vm.modeDraft || vm.mode; };
    vm.wkOn = function () { vm.wkDirty = true; decorateWeek(); };
    vm.wkT = function (r, which) {
        vm.wkDirty = true;
        if (M.t2m(r.to) <= M.t2m(r.from)) {
            var list = vm.times, k = -1;
            list.forEach(function (x, n) { if (x.v === r.from) { k = n; } });
            r.to = list[Math.min(list.length - 1, k + 2)].v;
        }
        decorateWeek();
    };
    vm.wkCopy = function () {
        var mon = vm.wk[0];
        for (var k = 1; k < 5; k++) { vm.wk[k].on = mon.on; vm.wk[k].from = mon.from; vm.wk[k].to = mon.to; }
        vm.wkDirty = true;
        decorateWeek();
        ToastService.success('Monday copied to Tuesday to Friday');
    };
    vm.wkUndo = function () { dropDraft(); };
    function saveHours(body, msg) {
        vm.hoursSaving = true;
        return MciData.hours(vm.club, vm.uid, body).then(function (d) {
            vm.hoursSaving = false;
            if (!d || d.success === false) {
                ToastService.error('Not saved', (d && d.message) || 'Nothing was changed.');
                return null;
            }
            ToastService.success(msg, d.told ? vm.first + ' is told by email.' : '');
            return load(true);
        });
    }
    vm.chooseMode = function (v) {
        if (!vm.can.diary) { return; }
        if (vm.shownMode() === v) { return; }
        if (vm.mode === 'none' && v === 'weekly') {
            vm.wk = weekRows({ monday: { on: true, from: '09:00', to: '17:00' }, tuesday: { on: true, from: '09:00', to: '17:00' }, wednesday: { on: true, from: '09:00', to: '17:00' },
                thursday: { on: true, from: '09:00', to: '17:00' }, friday: { on: true, from: '09:00', to: '17:00' } });
            vm.modeDraft = 'weekly';
            vm.wkDirty = true;
            decorateWeek();
            ToastService.success('Weekdays 09:00 to 17:00 suggested', 'Check them and save.');
            return;
        }
        vm.modeDraft = null;
        saveHours({ mode: v }, v === 'weekly' ? vm.first + ' is booked in the weekly hours' : vm.first + ' is booked only on dates added');
    };
    vm.wkSave = function () {
        var days = {};
        vm.wk.forEach(function (r) { days[r.k] = r.on ? { on: true, from: r.from, to: r.to } : { on: false }; });
        saveHours({ mode: 'weekly', days: days }, vm.first + '’s hours saved');
    };
    vm.wkCanSave = function () { return vm.wkDirty || vm.mode === 'none'; };

    /* extra dates */
    vm.delExtra = function (e) {
        MciData.delExtra(vm.club, e.id).then(function (d) {
            vm.confirm = null;
            if (!d || d.success === false) { ToastService.error('Not removed', (d && d.message) || 'Try again.'); return; }
            ToastService.success(e._day + ' removed', d.told ? vm.first + ' is told by email.' : '');
            load(true);
        });
    };

    /* ── Time off ── */
    function buildOff() {
        var t = vm.d.time_off || {};
        vm.offs = (t.upcoming || []).map(function (o) {
            var b = M.badge(o.first_day), by = o.created_by, club = o.added_by_club;
            /* E27 (owner, 22 Nov 2026): time off another club's office added is that club's to change: read only here, and
               a quiet line says which club (the server refuses it too: OTHER_CLUB_TIME_OFF). can_change absent = old server */
            var other = !!(club && !club.here), mine = o.can_change !== false;
            /* final fix 9 (owner, 30 Nov 2026): an instructor's own "not available" block in BookedScheduler is their time off here,
               changed only over there (the server refuses: FROM_BOOKED_SCHEDULER) — read only, with a quiet line, for everyone */
            var bs = !!o.from_booked_scheduler;
            /* another club's time off comes with its dates only (owner, 22 Nov 2026 evening): "Not available", no reason */
            return angular.extend({}, o, { _b: b, _t: o.reason_hidden ? 'Not available' : (o.title || 'Time off'), _len: o.all_day ? McFmt.plural(+o.days || 1, 'day') : (o.from_time || '') + '–' + (o.to_time || ''),
                _range: M.offRange(o), _kind: o.all_day ? 'whole days' : 'part of the day',
                _by: bs && !other ? 'from BookedScheduler' : by ? (by.self ? 'added by ' + vm.first : 'added by ' + (by.name || 'someone')) + (other ? ' at ' + club.title : '') : (other ? 'added at ' + club.title : ''),
                _ro: !mine || bs, _bs: bs && !other,
                _roLine: bs && !other ? 'From BookedScheduler: change or remove it there.' : !mine ? 'Added by ' + (other ? club.title : 'another club') + ': only ' + (other ? club.title + '’s' : 'that club’s') + ' admins can change or remove it.' : '',
                _clashes: (o.clashes || []).map(function (l) { return M.lesson(l); }),
                /* 10 Dec 2026: "Sort out these lessons" only when one of them can go to someone (their own entries never do) */
                _sortable: (o.clashes || []).filter(function (l) { return !l.own; }).length });
        });
        /* final fix 9b: the tab's info line says the office changes time off here; a row from BookedScheduler is changed there */
        vm.offsBs = vm.offs.some(function (o) { return o._bs; });
        var y = t.year || {};
        vm.year = { y: y.year || String(vm.today).slice(0, 4), days: +y.days_off || 0, sick: +y.sick_days || 0, last: y.last ? M.offRange(y.last) : '' };
    }
    vm.delOff = function (o) {
        MciData.delOff(vm.club, o.id).then(function (d) {
            vm.confirm = null;
            if (d && d.error === 'OTHER_CLUB_TIME_OFF') { ToastService.handledInline(); ToastService.warning('Not removed', d.message); load(true); return; }
            if (!d || d.success === false) { ToastService.error('Not removed', (d && d.message) || 'Try again.'); return; }
            /* 10 Dec 2026: the lessons it had sent to the waiting list come back (d.back); the ones given to others stay (d.with_others) */
            var back = (d.back || []).length, others = +d.with_others || 0;
            ToastService.success('Time off removed', vm.first + ' can be booked again' + (d.told ? ', and is told by email.' : '.')
                + (back ? ' ' + McFmt.plural(back, 'lesson') + ' came back off the waiting list.' : '') + (others ? ' ' + McFmt.plural(others, 'lesson') + ' given to other instructors ' + (others === 1 ? 'stays' : 'stay') + ' with them.' : ''));
            load(true);
        });
    };
    vm.setConfirm = function (k) { vm.confirm = k || null; };

    /* ── What they teach ── */
    function buildTeach(T) {
        T = T || { ticks: {}, groups: [], open: {} };
        M.decorateTeach(T);
        vm.teach = T;
        vm.on = M.onMap(T.ticks);
        vm.teachCourses = [];
        vm.teachExp = null;
        var nC = 0, nCourses = 0;
        (T.groups || []).forEach(function (g) {
            if (g.kind === 'experiences') { vm.teachExp = g; return; }
            var own = g.kind === 'course' && g.own_types !== false && (g.rows || []).some(function (r) { return r.g === 'tuition'; });
            var n = (g.rows || []).filter(function (r) { return vm.on[r._key]; }).length;
            g._own = own;
            g._n = n;
            g._on = g.kind === 'course' ? (own ? n > 0 : !!vm.on['course:' + g.course_id]) : n > 0;
            g._sw = g._on;
            if (g.kind === 'course') { nCourses++; if (g._on) { nC++; } }
            vm.teachCourses.push(g);
        });
        vm.nCourses = nCourses;
        vm.nC = nC;
        vm.nE = vm.teachExp ? (vm.teachExp.rows || []).filter(function (r) { return vm.on[r._key]; }).length : 0;
        vm.openL = !!(T.open && T.open.lessons);
        vm.openE = !!(T.open && T.open.experiences);
    }
    function saveTeach(set, msg, fail) {
        return MciData.saveTeach(vm.club, { user_ids: [vm.uid], set: set }).then(function (d) {
            if (!d || d.success === false) {
                ToastService.error('Not saved', (d && d.message) || 'Nothing was changed.');
                if (fail) { fail(); }
                buildTeach(vm.teach);
                return null;
            }
            var me = (d.instructors || []).filter(function (x) { return +x.user_id === vm.uid; })[0];
            buildTeach({ ticks: me ? me.ticks : vm.teach.ticks, out_of_step: me ? me.out_of_step : [], open: d.open, groups: d.groups });
            ToastService.success(msg);
            return d;
        });
    }
    vm.course = function (g) {
        if (!vm.can.configure) { g._sw = g._on; return; }
        var on = !!g._sw, many = (g.rows || []).filter(function (r) { return r.g === 'tuition'; }).length;
        saveTeach([{ g: 'course', id: +g.course_id, on: on }], g.title + (on ? ': ' + vm.first + ' can be booked for ' + (many > 1 ? 'all of it' : 'it') : ': not with ' + vm.first),
            function () { g._sw = !on; });
    };
    vm.kind = function (r) {
        if (!vm.can.configure) { return; }
        var on = !vm.on[r._key];
        vm.on[r._key] = on ? 1 : 0;
        saveTeach([{ g: r.g, id: +r.id, on: on }], r.full + (on ? ': ' + vm.first + ' teaches it' : ': not with ' + vm.first));
    };
    /* the rail: aircraft types (the Instruct switch, set on the member page) and the certificates on record */
    function buildRail() {
        vm.types = ((vm.d && vm.d.aircraft && vm.d.aircraft.types) || []).map(function (t) {
            var n = +t.instruct || 0, tot = +t.total || 0;
            return { type: t.type, name: M.typeName(t.type), on: n > 0, words: n === 0 ? 'no' : n >= tot ? (tot > 1 ? 'all ' + tot : 'yes') : n + ' of ' + tot };
        });
        vm.certs = ((vm.d && vm.d.certificates) || []).map(function (c) {
            var left = c.days_left != null && c.days_left !== '' ? +c.days_left : (c.expiry_date ? McFmt.daysFrom(c.expiry_date) : null);
            return { label: c.label || c.type || 'Certificate', medical: /medical/i.test(c.label || c.type || ''), until: c.expiry_date ? McFmt.date(c.expiry_date) : '',
                soon: left !== null && left <= 30, gone: left !== null && left < 0, left: left };
        });
    }
    vm.goHot = function () {
        if (vm.i.hot === 'deputy') { $state.go('dashboard.manage_user.caa_forms'); } else { $state.go('dashboard.manage_club.sms_settings'); }
    };

    /* ── Hours & charges ── */
    function buildHours() {
        var h = vm.d.hours || {}, mo = h.months || [], max = 1, any = false;
        mo.forEach(function (x) { max = Math.max(max, +x.minutes || 0); if (+x.minutes) { any = true; } });
        var tm = h.this_month || mo[mo.length - 1] || {}, yr = h.year || {};
        vm.hrs = {
            any: any || +yr.minutes > 0,
            bars: mo.map(function (x, k) { return { label: x.label, v: M.hm(+x.minutes || 0), h: '--h:' + Math.round((+x.minutes || 0) / max * 96), now: k === mo.length - 1 }; }),
            aria: 'Hours instructed a month: ' + mo.map(function (x) { return x.label + ' ' + M.hm(+x.minutes || 0); }).join(', '),
            tiles: [{ tone: 'progress', icon: 'fa-stopwatch', k: vm.month + ' so far', v: M.hm(+tm.minutes || 0), s: McFmt.plural(+tm.flights || 0, 'flight') },
                { icon: 'fa-calendar', k: 'This year', v: M.hm(+yr.minutes || 0),
                    s: +yr.minutes ? 'Dual ' + M.hm(+yr.dual_minutes || 0) + ' · solos supervised ' + M.hm(+yr.solo_minutes || 0) : 'Nothing instructed here yet' }]
        };
        vm.charges = (vm.d.charges || []).map(function (c) {
            return { t: c.title, w: (c.courses && c.courses.length ? c.courses.join(', ') : 'any course') + (c.per ? ' · ' + c.per : ''), p: c.price != null && c.price !== '' ? McFmt.money(c.price) : '' };
        });
        var hourly = (vm.d.charges || []).filter(function (c) { return /^an hour/.test(c.per || '') && +c.price > 0; })[0];
        vm.chargeEg = hourly ? 'A 1:05 lesson of ' + String(hourly.title).toLowerCase() + ' adds ' + McFmt.money(+hourly.price * 65 / 60) + ' to the invoice, on top of the aircraft, whoever teaches it.' : '';
    }

    /* ═══ the dialogs ═══ */
    var clashTimer = null, clashSeq = 0;
    vm.closeDlg = function () { vm.dlg = null; vm.x = null; };
    function nowSlot() {
        var m = M.t2m(vm.now || '09:00');
        m = Math.max(360, Math.min(1260, Math.floor(m / 30) * 30));
        return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
    }
    function quickRanges() {
        var t = vm.today, d = McFmt.pd(t), dow = (d.getDay() + 6) % 7, mon = McFmt.addDays(t, 7 - dow), y = d.getFullYear();
        var xmas = t > y + '-12-21' ? (y + 1) : y;
        return [['Today', t, t], ['Tomorrow', McFmt.addDays(t, 1), McFmt.addDays(t, 1)], ['Next week', mon, McFmt.addDays(mon, 4)], ['Two weeks at Christmas', xmas + '-12-21', (xmas + 1) + '-01-01']];
    }
    vm.offOpts = { allowPast: true };
    /* E46 (owner, 22 Nov 2026): with weekly hours, a day the week already covers is greyed out in "Add a date": the booking
       check reads the weekly hours on a working day, so an extra date there adds nothing */
    function weeklyDay(ds) {
        if (vm.mode !== 'weekly' || !vm.av || !vm.av.days) { return false; }
        var x = vm.av.days[M.KEYS[M.dowOf(ds)]];
        return !!(x && x.on);
    }
    vm.exOpts = { allowPast: false, dayOff: function (ds) { return weeklyDay(ds) && !(vm.x && !vm.x.isNew && vm.x.dates[0] === ds); } };
    /* Time off: new, "Mark as away" (today), or a change */
    vm.openOff = function (o, today) {
        if (!vm.canOff) { return; }
        vm.confirm = null;
        vm.quick = quickRanges();
        if (o) {
            vm.x = { id: o.id, isNew: false, from: o.first_day, to: o.last_day, whole: !!o.all_day, a: o.from_time || '09:00', b: o.to_time || '13:00', title: o.title || '', err: {} };
        } else {
            var a = nowSlot() || '10:30';
            vm.x = { id: 0, isNew: true, from: vm.today, to: vm.today, whole: true, a: a, b: M.t2m(a) < M.t2m('17:30') ? '17:30' : '22:00', title: today ? 'Sick' : '', err: {} };
        }
        coverStart();
        vm.offTimes = M.times([vm.x.a, vm.x.b]);
        vm.xDeltaRows = vm.xDelta();
        vm.dlg = 'off';
        vm.xPlan = null;
        clashes();
    };

    /* ── The lessons in the way of a time off, and what happens to each (owner, 10 Dec 2026: "instructors unavailable").
          The server plans it (MciData.coverPreview, nothing written): each lesson goes to another instructor who is free and
          teaches it, to the waiting list, or stays. The office picks one way for all of them (vm.x.affected) and can change any
          line (vm.x.choices: booking id → 'auto' | an instructor's id | 'waiting_list' | 'leave'). ── */
    function coverStart() { angular.extend(vm.x, { affected: 'reassign', choices: {}, notify: true, sayReason: false, message: '', ack: false }); }
    function choicesOut() {
        var o = {};
        angular.forEach(vm.x.choices, function (v, k) { if (v && v !== 'auto') { o[k] = (v === 'waiting_list' || v === 'leave') ? v : +v; } });
        return o;
    }
    function coverOpts() {
        return { affected: vm.x.affected, choices: choicesOut(), notify: !!vm.x.notify, say_reason: !!(vm.x.notify && vm.x.sayReason && vm.x.title), message: vm.x.notify ? (vm.x.message || '') : '', understood: !!vm.x.ack };
    }
    function planLine(l) {
        var x = angular.extend(M.lesson(l), { outcome: l.outcome, fixed: !!l.fixed, can_wait: !!l.can_wait });
        x._ic = l.outcome === 'reassigned' ? 'fa-exchange-alt' : l.outcome === 'waiting_list' ? 'fa-hourglass-half' : 'fa-thumbtack';
        x._t = l.outcome === 'reassigned' ? 'Goes to ' + (l.give_to ? l.give_to.name : 'another instructor') : l.outcome === 'waiting_list' ? 'Goes on the waiting list' : 'Stays booked with ' + vm.first;
        x._why = l.choice_error || l.why || '';
        if (x._why) { x._why = x._why.charAt(0).toUpperCase() + x._why.slice(1); }
        /* the line's own choice (<mc-pick>): only the instructors the server offers for THIS lesson (free then, teach it) */
        x._opts = [{ v: 'auto', t: 'As above', s: 'The way chosen for all of them', ic: 'fa-magic' }].concat((l.candidates || []).map(function (c) { return { v: String(c.user_id), t: c.name, s: 'Free then and teaches it', av: 'member' }; }));
        if (l.can_wait) { x._opts.push({ v: 'waiting_list', t: 'Waiting list', ic: 'fa-hourglass-half' }); }
        x._opts.push({ v: 'leave', t: 'Leave it booked', ic: 'fa-thumbtack' });
        return x;
    }
    function buildPlan(d) {
        var lines = (d.lines || []).map(planLine), c = d.counts || {};
        lines.forEach(function (l) {
            var cur = vm.x.choices[l.booking_id];
            // a choice the server could not keep, or one no longer on offer, goes back to "As chosen above"
            if (cur === undefined || l.fixed || !l._opts.some(function (o) { return o.v === cur; })) { cur = 'auto'; }
            (d.choice_errors || []).forEach(function (e) { if (+e.booking_id === l.booking_id) { cur = 'auto'; } });
            vm.x.choices[l.booking_id] = cur;
        });
        return { lines: lines, counts: { reassigned: +c.reassigned || 0, waiting_list: +c.waiting_list || 0, stays: +c.stays || 0 }, options: d.options || {},
            moved: (+c.reassigned || 0) + (+c.waiting_list || 0), movable: lines.some(function (l) { return !l.fixed; }),
            people: +d.people || 0, notTold: d.not_told || [], elsewhere: +d.elsewhere || 0, contact: d.contact || { club: vm.clubTitle, phone: null } };
    }
    /* the instructors given lessons they are NOT e-mailed about: booking e-mails switched off and the lesson more than 48 hours
       away (owner, 10 Dec 2026: "adhere to their own email settings requested, UNLESS the booking is within 48 hours") */
    vm.xNotToldWords = function () {
        var q = (vm.xPlan && vm.xPlan.notTold) || [];
        if (!q.length) { return ''; }
        var names = q.map(function (x) { return x.name; }), last = names.pop();
        return (names.length ? names.join(', ') + ' and ' + last + ' have' : last + ' has') + ' booking e-mails switched off, so ' + (q.length === 1 ? 'is' : 'are')
            + ' e-mailed only about a lesson in the next 48 hours. Any later lesson shows on the schedule.';
    };
    vm.xWay = function (k) { vm.x.affected = k; vm.x.err.plan = null; clashes(); };
    vm.xChoice = function () { vm.x.err.plan = null; clashes(); };
    vm.xWayWords = function (k) {
        var o = vm.xPlan && vm.xPlan.options && vm.xPlan.options[k];
        if (!o) { return ''; }
        if (k === 'reassign') {
            return (o.reassigned ? McFmt.plural(o.reassigned, 'lesson') + (o.reassigned === 1 ? ' goes' : ' go') + ' to someone who is working then and teaches it' : 'Nobody else is free for any of them')
                + (o.waiting_list ? '; ' + o.waiting_list + (o.waiting_list === 1 ? ' goes' : ' go') + ' on the waiting list' : '') + (o.stays ? '; ' + o.stays + (o.stays === 1 ? ' stays' : ' stay') : '') + '.';
        }
        return (o.waiting_list ? McFmt.plural(o.waiting_list, 'lesson') + (o.waiting_list === 1 ? ' goes' : ' go') + ' on the waiting list' : 'None of them can wait') + (o.stays ? '; ' + o.stays + (o.stays === 1 ? ' stays' : ' stay') : '')
            + '. ' + (o.waiting_list === 1 ? 'It comes back by itself' : 'They come back by themselves') + ' when ' + vm.first + ' is available again and the aircraft is still free.';
    };
    vm.xAckWords = function () {
        var p = vm.xPlan, c = p ? p.counts : null;
        if (!p || !p.moved) { return ''; }
        var bits = [];
        if (c.reassigned) { bits.push(McFmt.plural(c.reassigned, 'lesson') + (c.reassigned === 1 ? ' goes' : ' go') + ' to another instructor'); }
        if (c.waiting_list) { bits.push(McFmt.plural(c.waiting_list, 'lesson') + (c.waiting_list === 1 ? ' goes' : ' go') + ' on the waiting list'); }
        return 'I understand: ' + bits.join(' and ') + (vm.x.notify && p.people ? ', and ' + McFmt.plural(p.people, 'person', 'people') + (p.people === 1 ? ' is' : ' are') + ' e-mailed.' : '.');
    };
    vm.xSaveWords = function () {
        var n = vm.xPlan ? vm.xPlan.moved : 0, move = n ? 'move ' + McFmt.plural(n, 'lesson') : '';
        if (vm.dlg === 'cover') { return 'Move ' + McFmt.plural(n, 'lesson'); }
        return (vm.x.isNew ? 'Add the time off' : 'Save') + (move ? ' and ' + move : '');
    };
    function coverToast(c) {
        if (!c) { return ''; }
        var r = (c.reassigned || []).length, w = (c.waiting || []).length, s = (c.skipped || []).length, bits = [];
        if (r) { bits.push(McFmt.plural(r, 'lesson') + ' given to ' + (r === 1 ? 'another instructor' : 'other instructors')); }
        if (w) { bits.push(w + ' on the waiting list'); }
        if (s) { bits.push(s + ' left as ' + (s === 1 ? 'it was (it' : 'they were (they') + ' changed while you were deciding)'); }
        return bits.length ? ' ' + bits.join(', ') + '.' + (c.emailed ? ' ' + McFmt.plural(c.emailed, 'person', 'people') + ' e-mailed.' : '') : '';
    }
    /* a save the server refused over the plan: the tick, or a line's choice that can no longer be kept → shown in the dialog */
    function coverRefused(d) {
        if (d && d.error === 'CONFIRM_REQUIRED') { vm.x.err = { ack: 'Tick the box to say you understand.' }; ToastService.handledInline(); return true; }
        if (d && d.error === 'CHOICE_NOT_POSSIBLE') { vm.x.err = { plan: d.message || 'One of the lessons can’t go where you chose. Choose again.' }; ToastService.handledInline(); clashes(); return true; }
        if (d && d.error === 'VALIDATION_ERROR' && d.field === 'message') { vm.x.err = { message: d.message || 'Check the message.' }; ToastService.handledInline(); return true; }
        if (d && ((d.error === 'VALIDATION_ERROR' && (d.field === 'affected' || d.field === 'choices')) || d.error === 'NOT_READY')) { vm.x.err = { plan: d.message || 'Choose what happens to the lessons.' }; ToastService.handledInline(); return true; }
        return false;
    }
    /* "Sort out these lessons": a time off that already exists (anyone who can open this page: moving a lesson is the Ops area's) */
    vm.openCover = function (o) {
        vm.confirm = null;
        vm.x = { id: o.id, cover: true, isNew: false, from: o.first_day, to: o.last_day, whole: !!o.all_day, a: o.from_time || '09:00', b: o.to_time || '13:00',
            title: o.reason_hidden ? '' : (o.title || ''), err: {} };
        coverStart();
        vm.dlg = 'cover';
        vm.xPlan = null;
        clashes();
    };
    vm.coverSave = function () {
        if (!vm.xPlan || !vm.xPlan.moved) { return; }
        if (!vm.x.ack) { vm.x.err = { ack: 'Tick the box to say you understand.' }; return; }
        vm.xSaving = true;
        MciData.coverOff(vm.club, vm.x.id, coverOpts()).then(function (d) {
            vm.xSaving = false;
            if (!d || d.success === false) {
                if (coverRefused(d)) { return; }
                ToastService.error('Lessons not moved', (d && d.message) || 'Nothing was changed.');
                return;
            }
            vm.closeDlg();
            ToastService.success('Lessons sorted out', coverToast(d.cover).trim() || 'Nothing needed moving.');
            load(true);
        });
    };
    vm.xRange = function (q) { vm.x.from = q[1]; vm.x.to = q[2]; vm.xChanged(); };
    vm.xIsRange = function (q) { return vm.x && vm.x.from === q[1] && vm.x.to === q[2]; };
    vm.xWhole = function (on) { vm.x.whole = !!on; vm.xChanged(); };
    vm.xTitleQ = function (t) { vm.x.title = vm.x.title === t ? '' : t; };
    vm.xDates = function (which) {
        if (!vm.x.from) { vm.x.from = vm.x.to || vm.today; }
        if (!vm.x.to) { vm.x.to = vm.x.from; }
        if (which === 'from' && vm.x.to < vm.x.from) { vm.x.to = vm.x.from; }
        vm.xChanged();
    };
    vm.xT = function () {
        if (vm.x.from === vm.x.to && M.t2m(vm.x.b) <= M.t2m(vm.x.a)) {
            var k = -1;
            vm.offTimes.forEach(function (x, n) { if (x.v === vm.x.a) { k = n; } });
            vm.x.b = vm.offTimes[Math.min(vm.offTimes.length - 1, k + 2)].v;
        }
        vm.xChanged();
    };
    function offBody() {
        var x = vm.x;
        if (x.whole) { return { from: x.from, to: x.to, all_day: true }; }
        return { from: x.from + ' ' + x.a, to: x.to + ' ' + x.b, all_day: false };
    }
    function offCheck() {
        var x = vm.x, e = {};
        if (!x.from) { e.from = 'Choose the first day.'; }
        if (x.to && x.from && x.to < x.from) { e.to = 'The last day can’t be before the first.'; }
        if (!x.whole && x.from === x.to && M.t2m(x.b) <= M.t2m(x.a)) { e.b = 'The end has to be after the start.'; }
        if (String(x.title || '').length > 255) { e.title = 'Keep it under 255 letters.'; }
        return e;
    }
    vm.xChanged = function () {
        vm.x.err = {};
        vm.xDeltaRows = vm.xDelta();
        if (clashTimer) { $timeout.cancel(clashTimer); }
        clashTimer = $timeout(clashes, 300);
    };
    /* the lessons in this time and what happens to each (10 Dec 2026: the plan, MciData.coverPreview; it was the bare list of
       clashes). Latest answer wins; the tick is asked again whenever what would be moved changes. */
    function clashes() {
        clashTimer = null;
        if (!vm.x || (vm.dlg !== 'off' && vm.dlg !== 'cover')) { return; }
        var e = offCheck();
        if (e.from || e.to || e.b) { vm.xPlan = null; return; }
        var seq = ++clashSeq, o = coverOpts();
        vm.xPlanBusy = true;
        MciData.coverPreview(vm.club, angular.extend({ user_id: vm.uid, affected: o.affected, choices: o.choices }, offBody())).then(function (d) {
            if (seq !== clashSeq || !vm.x) { return; }
            vm.xPlanBusy = false;
            if (!d || d.success === false) { vm.xPlan = null; if (vm.dlg === 'cover') { vm.xPlan = { lines: [], counts: {}, options: {}, moved: 0, movable: false, people: 0, elsewhere: 0, contact: {} }; vm.x.err.plan = (d && d.message) || 'The lessons could not be read. Try again.'; } return; }
            var was = vm.xPlan ? vm.xPlan.lines.map(function (l) { return l.booking_id + ':' + l._t; }).join('|') : null;
            vm.xPlan = buildPlan(d);
            if (was !== vm.xPlan.lines.map(function (l) { return l.booking_id + ':' + l._t; }).join('|')) { vm.x.ack = false; }
            if (d.choice_errors && d.choice_errors.length) { vm.x.err.plan = d.choice_errors[0].message + ' Choose again for that lesson.'; }
        });
    }
    vm.xDays = function () { var x = vm.x; if (!x || !x.from || !x.to) { return 1; } return Math.max(1, Math.round((McFmt.pd(x.to) - McFmt.pd(x.from)) / 86400000) + 1); };
    vm.xSub = function () { var x = vm.x; if (!x) { return ''; } return x.from === x.to ? McFmt.dayLong(x.from) : McFmt.day(x.from) + ' to ' + McFmt.day(x.to) + ' · ' + McFmt.plural(vm.xDays(), 'day'); };
    vm.xDelta = function () {
        var x = vm.x, n = vm.xDays();
        if (!x) { return []; }
        return [[vm.first + ' can be booked', '', 'Not ' + (x.whole ? 'on ' + (n === 1 ? 'that day' : 'those ' + n + ' days') : 'between ' + x.a + ' and ' + x.b) + ', at any club'],
            [vm.first + ' is told', '', 'By email, with your name']];
    };
    vm.offSave = function () {
        var e = offCheck();
        if (Object.keys(e).length) { vm.x.err = e; return; }
        var body = angular.extend({ user_id: vm.uid, title: vm.x.title || '' }, offBody()), isNew = vm.x.isNew;
        /* 10 Dec 2026: what happens to the lessons in it goes with the save (only when there are lessons that can be moved:
           without the keys the server leaves them booked, as before) */
        if (vm.xPlan && vm.xPlan.movable) {
            if (vm.xPlan.moved && !vm.x.ack) { vm.x.err = { ack: 'Tick the box to say you understand.' }; return; }
            angular.extend(body, coverOpts());
        }
        vm.xSaving = true;
        var p = isNew ? MciData.addOff(vm.club, body) : MciData.editOff(vm.club, vm.x.id, body);
        p.then(function (d) {
            vm.xSaving = false;
            if (!d || d.success === false) {
                if (coverRefused(d)) { return; }
                if (d && d.error === 'VALIDATION_ERROR' && d.field) {
                    vm.x.err = {};
                    vm.x.err[d.field === 'to' ? 'to' : d.field === 'title' ? 'title' : 'from'] = d.message || 'Check this.';
                    ToastService.handledInline();
                    return;
                }
                if (d && d.error === EMOJI) { vm.x.err = { title: EMOJI_MSG }; return; }   // the write guard has toasted it
                ToastService.error('Time off not saved', (d && d.message) || 'Nothing was changed.');
                return;
            }
            var n = d.time_off && d.time_off.clashes ? d.time_off.clashes.length : 0, back = (d.back || []).length;
            vm.closeDlg();
            vm.tab = 'off';
            sync();
            (n ? ToastService.warning : ToastService.success)('Time off saved', ((d.told ? vm.first + ' is told by email.' : '') + coverToast(d.cover)
                + (back ? ' ' + McFmt.plural(back, 'lesson') + ' came back off the waiting list.' : '') + (n ? ' ' + McFmt.plural(n, 'lesson') + ' still booked with ' + vm.first + ' then.' : '')).trim());
            load(true);
        });
    };

    /* An extra date (several at once when adding: each date picked joins the list) */
    function nextFree() {
        var t = vm.today;
        if (vm.mode === 'weekly') {
            // the first day from tomorrow that the weekly hours do not cover (E46: those are greyed out)
            for (var i = 1; i <= 14; i++) { var c = McFmt.addDays(t, i); if (!weeklyDay(c)) { return c; } }
        }
        return McFmt.addDays(t, 1);
    }
    vm.openExtra = function (e) {
        if (!vm.can.diary) { return; }
        vm.confirm = null;
        if (e) { vm.x = { id: e.id, isNew: false, dates: [e.date], pick: e.date, a: String(e.from).slice(0, 5), b: String(e.to).slice(0, 5), title: e.notes || '', err: {} }; }
        else { var d0 = nextFree(); vm.x = { id: 0, isNew: true, dates: [d0], pick: d0, a: '09:00', b: '17:00', title: '', err: {} }; }
        vm.exTimes = M.times([vm.x.a, vm.x.b]);
        vm.dlg = 'extra';
    };
    vm.xPick = function () {
        var p = vm.x.pick;
        if (!p) { return; }
        vm.x.err = {};
        if (!vm.x.isNew) { vm.x.dates = [p]; return; }
        if (vm.x.dates.indexOf(p) < 0) { vm.x.dates.push(p); vm.x.dates.sort(); }
    };
    vm.xDrop = function (d) {
        vm.x.dates = vm.x.dates.filter(function (z) { return z !== d; });
        // the picker still holds that day: clear it, or picking the same day again changes nothing and it can't come back
        if (vm.x.pick === d) { vm.x.pick = ''; }
    };
    vm.xET = function () {
        if (M.t2m(vm.x.b) <= M.t2m(vm.x.a)) {
            var k = -1;
            vm.exTimes.forEach(function (x, n) { if (x.v === vm.x.a) { k = n; } });
            vm.x.b = vm.exTimes[Math.min(vm.exTimes.length - 1, k + 2)].v;
        }
        vm.x.err = {};
    };
    vm.dayOf = function (d) { return McFmt.day(d); };
    vm.exSaveLabel = function () {
        var x = vm.x;
        if (!x) { return ''; }
        if (!x.isNew) { return 'Save ' + McFmt.day(x.dates[0]); }
        return x.dates.length === 1 ? 'Add ' + McFmt.day(x.dates[0]) : 'Add ' + x.dates.length + ' dates';
    };
    vm.exSave = function () {
        var x = vm.x;
        if (!x.dates.length) { x.err = { date: 'Choose a date.' }; return; }
        if (M.t2m(x.b) <= M.t2m(x.a)) { x.err = { b: 'The end has to be after the start.' }; return; }
        vm.xSaving = true;
        var p = x.isNew ? MciData.addExtra(vm.club, { user_id: vm.uid, dates: x.dates, from: x.a, to: x.b, notes: x.title || '' })
            : MciData.editExtra(vm.club, x.id, { date: x.dates[0], from: x.a, to: x.b, notes: x.title || '' });
        p.then(function (d) {
            vm.xSaving = false;
            if (!d || d.success === false) {
                if (d && (d.error === 'OVERLAP' || (d.error === 'VALIDATION_ERROR' && d.field))) {
                    x.err = {};
                    x.err[d.field === 'to' ? 'b' : d.field === 'date' || d.field === 'dates' ? 'date' : d.field === 'notes' ? 'title' : 'a'] = d.message || 'Check this.';
                    ToastService.handledInline();
                    return;
                }
                if (d && d.error === EMOJI) { x.err = { title: EMOJI_MSG }; return; }   // the write guard has toasted it
                ToastService.error('Not saved', (d && d.message) || 'Nothing was changed.');
                return;
            }
            var told = d.told ? vm.first + ' is told by email.' : '';
            if (x.isNew) {
                var added = d.added || [], skipped = d.skipped || [];
                if (added.length) { ToastService.success(added.length === 1 ? McFmt.day(added[0].date) + ' added' : McFmt.plural(added.length, 'date') + ' added', told); }
                if (skipped.length) {
                    ToastService.warning(McFmt.plural(skipped.length, 'date') + ' not added', skipped.map(function (s) { return McFmt.day(s.date) + (s.reason ? ': ' + s.reason : ''); }).join(' · '));
                }
            } else {
                ToastService.success(McFmt.day(x.dates[0]) + ' saved', told);
            }
            vm.closeDlg();
            load(true);
        });
    };

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && vm.dlg && !document.querySelector('.ta-combo--open') && !document.querySelector('.tadp-pop, .tadp-popover')) {
            $scope.$evalAsync(vm.closeDlg);
        }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); if (limitTimer) { $timeout.cancel(limitTimer); } if (clashTimer) { $timeout.cancel(clashTimer); } });

    if (!vm.uid) { vm.loading = false; vm.err = { icon: 'fa-user-slash', title: 'Not an instructor here', text: 'This address names no instructor.', retry: false }; }
    else { load(); }
}
