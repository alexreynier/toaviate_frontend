/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   "Before this lesson" — the reading and questionnaires set before a booking (prefix qrv-) · 28 Nov 2026 build ·
   OWNER: package qreview. Contract: mockups/v2-build/b28/CONTRACT.md §5.2 ("Frontend it gives"), §10, §11.
   Design: mockups/manage-club/review-prep.js (RP: the brief's block in sentences, "Before their next lesson", Remind) and
   css/club-review.css sections 5 + 8. Data: GET questionnaires/v2/prep/{club}/{student} (Models\LessonPrep, E6) — the same
   items ride on the brief's read as `before`. Every word below is said ONCE, here (CONTRACT §11).

   QrvWords
     info(item)                 → { w: [tone, word, icon], done, review, unknown, todo } from the server's st / state
     line(item, since)          the short line ("35 minutes over 2 sittings · page 12 of 12")
     sentence(item, first, since)  the long one ("Spent 35 minutes with ‘Circuits’ (PDF, 12 pages) open on the website, …")
     ev(item, booking)          the small evidence line ("Set for this lesson by Kate Ellis on Mon 2 Nov: “Read it the night before.”")
     head(items, first, since)  → [tone, words]; headline(items, first, since) = the words only
     oneLine(summary)           → { tone, label, icon } | null (the booking card, the briefings list)
     honesty(first)             the honesty line (said once per brief)
     prefill(items, booking)    the Remind dialog's message
     reminded(item)             → { now, text, sub } | null ("Reminded today at 10:42" · "Reminded Wed 4 Nov · again from Wed 11 Nov")
     day(dt, at) · when(dt) · secs(n) · mins(n) · times(n) · plural(n, w)
   Directives (names, attributes and signatures fixed by the contract; the extra attributes are optional):
     <qrv-prep-line item first can on-review on-remind [since booking on-open]>   one sentence row (the brief)
     <qrv-prep-word summary>                                                    the one-line pill
     <qrv-prep-list items first can hide-ids on-review on-remind [since booking club student on-sent]>
                                         the whole "Before this lesson" block with no chrome: the headline, "Remind … about
                                         these", For this lesson, Still open from before (+ the fold), the honesty line. Without
                                         on-remind it opens its own <qrv-remind> (needs club + student).
     <qrv-remind club student items booking on-sent on-close>   the dialog (moved to <body>); on-sent({ results, sent, emailed })
   `can` = E6's { remind, review } (the club's instructors). Styles: css/v2/questionnaire-review.css (qrv-pp*, qrv-rd*).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('QrvWords', QrvWords);
QrvWords.$inject = ['McFmt'];
function QrvWords(McFmt) {
    /* one status word per state: [tone, word, icon] (review-prep.js WORD) */
    var WORD = {
        q: { passed: ['good', 'Passed', 'fa-check-double'], scored: ['good', 'Done', 'fa-check'], notpassed: ['bad', 'Not passed', 'fa-times'],
            review: ['warn', 'To review', 'fa-inbox'], started: ['info', 'Started', 'fa-hourglass-half'], none: ['muted', 'Not started', ''] },
        pdf: { read: ['good', 'Read', 'fa-book-open'], part: ['info', 'Part read', 'fa-book-open'], dl: ['info', 'Downloaded', 'fa-download'],
            oldopen: ['muted', 'Opened', 'fa-eye'], none: ['muted', 'Not opened', ''] },
        video: { watched: ['good', 'Watched', 'fa-play'], part: ['info', 'Part watched', 'fa-play'], oldopen: ['muted', 'Opened', 'fa-eye'], none: ['muted', 'Not opened', ''] },
        link: { opened: ['good', 'Link opened', 'fa-external-link-alt'], none: ['muted', 'Not opened', ''] }
    };
    var KIND = { q: 'questionnaire', pdf: 'PDF', video: 'video', link: 'a link to another website' };
    var KIC = { q: 'fa-clipboard-list', pdf: 'fa-file-pdf', video: 'fa-film', link: 'fa-external-link-alt' };
    var DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var HONEST = 'Minutes count only while the page was in front of {first} and in use: not while the tab was hidden or nothing had been touched for 2 minutes. “In full” means played to the end at normal speed or faster, without skipping ahead. Neither proves it was understood: the questionnaire is the check.';

    var w = {
        WORD: WORD, KIND: KIND, KIC: KIC,
        info: info, line: line, sentence: sentence, ev: ev, head: head, headline: headline, oneLine: oneLine, honesty: honesty,
        prefill: prefill, reminded: reminded, day: day, when: when, secs: secs, mins: mins, times: times, plural: plural, q: qt, lessonName: lessonName
    };
    return w;

    function plural(n, one, many) { return McFmt.plural(n, one, many); }
    function qt(s) { return '‘' + String(s == null ? '' : s) + '’'; }
    function hm(dt) { var t = McFmt.time(dt); return t && t !== '00:00' ? t : ''; }
    /* a day in words (review-world.js day): today · yesterday · on Sunday (this week) · last Friday (the week before) · on Sun 25 Oct */
    function day(dt, at) {
        if (!dt) { return ''; }
        var n = -McFmt.daysFrom(dt), d = McFmt.pd(dt), t = at ? hm(dt) : '';
        var s = n === 0 ? 'today' : n === 1 ? 'yesterday' : n > 1 && n < 7 ? 'on ' + DOWL[d.getDay()] : n >= 7 && n < 14 ? 'last ' + DOWL[d.getDay()] : 'on ' + McFmt.day(dt);
        return s + (t ? ' at ' + t : '');
    }
    /* "yesterday at 19:42" · "today at 10:42" · "Tue 3 Nov at 12:10" (review-world.js when) */
    function when(dt) {
        if (!dt) { return ''; }
        var n = -McFmt.daysFrom(dt), t = hm(dt);
        return (n === 0 ? 'today' : n === 1 ? 'yesterday' : McFmt.day(dt)) + (t ? ' at ' + t : '');
    }
    function secs(s) { s = Math.max(0, Math.round(+s || 0)); var m = Math.floor(s / 60), r = s % 60; return m ? m + ' min' + (r ? ' ' + r + ' s' : '') : r + ' s'; }
    function mins(n) { n = Math.round(+n || 0); return n < 1 ? 'less than a minute' : n >= 60 ? Math.floor(n / 60) + ' h ' + McFmt.p2(n % 60) : plural(n, 'minute'); }
    function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }
    function lessonName(code, title) {
        title = String(title || '').trim(); code = String(code || '').trim();
        return code && title.indexOf(code) !== 0 ? code + ' ' + title : (title || code);
    }

    /* the item's state, from the server's fine word key (st) and its state */
    function info(it) {
        it = it || {};
        var k = it.kind === 'q' ? 'q' : (it.kind || 'pdf'), tbl = WORD[k] || WORD.pdf, st = it.st || 'none';
        var x = tbl[st] || tbl.none, s = it.state || 'not_started';
        return { w: x, st: st, done: s === 'done', review: s === 'to_review', unknown: s === 'unknown', notpassed: s === 'not_passed',
            todo: s === 'not_passed' || s === 'open' || s === 'not_started' };
    }
    function R(it) { return it.reading || {}; }
    function pdfPages(it) { return it.pages ? (+it.pages === 1 ? 'PDF, 1 page' : 'PDF, ' + it.pages + ' pages') : 'PDF'; }
    function reach(it) { var r = R(it), p = +r.max_page || 0; return +it.pages === 1 ? 'the end' : p ? 'page ' + p + (it.pages ? ' of ' + it.pages : '') : 'the first page'; }
    function vmin(it) { return Math.round((+it.duration_seconds || 0) / 60); }
    function nm(it) { return it.kind === 'q' && it.grp === 'lesson' ? 'the pre-lesson questionnaire ' + qt(it.title) : qt(it.title); }
    function sinceDay(since) { return since ? McFmt.day(since) : 'the app began recording them'; }
    function site(it) { return it.site_name ? 'the ' + it.site_name + ' website' : 'another website'; }

    /* the short line ("Before their next lesson", the record's summary) */
    function line(it, since) {
        it = it || {};
        var st = it.st || 'none', r = R(it), t = it.take || {}, sc = t.score || {};
        if (it.kind === 'q') {
            if (st === 'passed') { return 'Passed · ' + sc.got + ' of ' + sc.max + ' · ' + day(t.submitted_at); }
            if (st === 'notpassed') { return 'Not passed · ' + sc.got + ' of ' + sc.max + ' · asked again'; }
            if (st === 'review') { return t.to_mark ? 'Sent in · ' + plural(t.to_mark, 'answer') + ' to review' : 'Sent in · to decide'; }
            if (st === 'scored') { return sc.got + ' of ' + sc.max + ' · ' + day(t.submitted_at); }
            if (st === 'started') { return 'Started, not sent in yet'; }
            return 'Not started';
        }
        if (it.kind === 'link') { return st === 'opened' ? 'Link opened ' + day(r.link_opened_at || r.last_opened_at) : 'Link not opened'; }
        if (it.kind === 'video') {
            if (st === 'oldopen') { return 'Opened ' + day(r.last_opened_at) + ' · not recorded'; }
            if (st === 'watched') { return 'Played to the end ' + times(Math.max(1, +r.full_plays || 0)); }
            if (st === 'part') { return Math.round((+r.max_position || 0) / 60) + ' of ' + vmin(it) + ' min'; }
            return 'Not opened';
        }
        if (st === 'oldopen') { return (r.completed ? 'Marked as read ' : 'Opened ') + day(r.last_opened_at) + ' · time not recorded'; }
        if (st === 'dl') { return (+r.active_seconds >= 60) ? mins(r.active_seconds / 60) + ' on the website, then downloaded' : 'Downloaded ' + day(r.downloaded_at); }
        if (st === 'read') { return mins(r.active_seconds / 60) + ((+r.sittings || 0) > 1 ? ' over ' + r.sittings + ' sittings' : '') + ' · ' + (+it.pages === 1 ? 'to the end' : reach(it)); }
        if (st === 'part') { return mins(r.active_seconds / 60) + ' · ' + reach(it); }
        return 'Not opened';
    }

    /* the long sentence (the brief) */
    function sentence(it, first, since) {
        it = it || {};
        var st = it.st || 'none', r = R(it), t = it.take || {}, sc = t.score || {}, n = nm(it);
        if (it.kind === 'q') {
            if (st === 'passed') { return 'Sat ' + n + ' and passed: ' + sc.got + ' of ' + sc.max + ', ' + day(t.submitted_at, 1) + '.'; }
            if (st === 'notpassed') { return 'Sat ' + n + ' and did not pass: ' + sc.got + ' of ' + sc.max + ', ' + day(t.submitted_at) + '. Asked to take it again: ' + (t.retake_set ? 'not started yet.' : 'no new attempt is set.'); }
            if (st === 'review') {
                if (t.mc && t.mc.max != null) { return 'Sat ' + n + ' ' + day(t.submitted_at, 1) + ': ' + t.mc.got + ' of ' + t.mc.max + ' on the multiple choice; ' + plural(t.to_mark || 0, 'written answer') + ' ' + (t.to_mark === 1 ? 'waits' : 'wait') + ' for your review.'; }
                return 'Sat ' + n + ' ' + day(t.submitted_at, 1) + (t.to_mark ? ': ' + plural(t.to_mark, 'written answer') + ' ' + (t.to_mark === 1 ? 'waits' : 'wait') + ' for your review.' : ': it waits for your decision.');
            }
            if (st === 'scored') { return 'Sat ' + n + ': ' + sc.got + ' of ' + sc.max + ', ' + day(t.submitted_at) + '.' + (t.status === 'reviewed' ? ' Reviewed, with no pass or fail.' : ' It scores itself.'); }
            if (st === 'started') { return 'Has started ' + n + ' and not sent it in yet.'; }
            return 'Has not started ' + n + '.';
        }
        if (it.kind === 'link') {
            return st === 'opened' ? 'Opened the link to ' + qt(it.title) + ' on ' + site(it) + ' ' + day(r.link_opened_at || r.last_opened_at) + '. We can’t see what they did there.'
                : 'Has not opened the link to ' + qt(it.title) + ' on ' + site(it) + '.';
        }
        if (it.kind === 'video') {
            var d = vmin(it), O = Math.max(1, +r.video_opens || +r.opens || 1), F = +r.full_plays || 0, at = r.last_full_at || r.last_opened_at;
            if (st === 'oldopen') { return 'Opened ' + qt(it.title) + ' ' + day(r.last_opened_at) + '. How much was watched was not recorded before ' + sinceDay(since) + '.'; }
            if (st === 'watched') {
                return O === 1 && F <= 1 ? 'Opened ' + qt(it.title) + ' once and played it through to the end (' + d + ' min), ' + day(at) + '.'
                    : 'Opened ' + qt(it.title) + ' ' + times(O) + '; played it through to the end ' + times(Math.max(1, F)) + ' (' + d + ' min); the last time ' + day(at) + '.';
            }
            if (st === 'part') { return 'Opened ' + qt(it.title) + ' ' + times(O) + ' and watched ' + Math.round((+r.max_position || 0) / 60) + ' of ' + d + ' minutes' + (O > 1 ? '; the last time ' : ', ') + day(r.last_opened_at) + '.'; }
            return 'Has not opened ' + qt(it.title) + ' (video, ' + d + ' min).';
        }
        var pg = pdfPages(it), m = mins((+r.active_seconds || 0) / 60), sit = +r.sittings || 1;
        if (st === 'oldopen') { return (r.completed ? 'Marked ' + qt(it.title) + ' as read ' : 'Opened ' + qt(it.title) + ' ') + day(r.last_opened_at) + '. Time and pages were not recorded before ' + sinceDay(since) + '.'; }
        if (st === 'dl') {
            return (+r.active_seconds >= 60) ? 'Read ' + qt(it.title) + ' (' + pg + ') on the website for ' + m + ', to ' + reach(it) + ', then downloaded it ' + day(r.downloaded_at, 1) + '. After a download we can’t tell how long they read it.'
                : 'Downloaded ' + qt(it.title) + ' (' + pg + ') ' + day(r.downloaded_at, 1) + ' and did not read it on the website. After a download we can’t tell how long they read it.';
        }
        if (st === 'read') { return 'Spent ' + m + ' with ' + qt(it.title) + ' (' + pg + ') open on the website, ' + (sit === 1 ? 'in one sitting' : 'over ' + sit + ' sittings') + '; reached ' + reach(it) + '.'; }
        if (st === 'part') { return 'Opened ' + qt(it.title) + ' (' + pg + ') on the website for ' + m + ', ' + day(r.last_opened_at) + '; got to ' + reach(it) + '.'; }
        return 'Has not opened ' + qt(it.title) + ' (' + pg + ').';
    }

    /* where it was set (the small line under a sentence) */
    function howWords(h, it, booking) {
        h = h || {};
        var k = h.was || h.kind, L = booking && booking.lesson ? lessonName(booking.lesson.number, booking.lesson.title) : 'this lesson',
            C = booking && booking.course ? booking.course.short || booking.course.title : 'the course', s = '';
        if (k === 'lesson') { s = 'Set on ' + L; }
        else if (k === 'course') { s = 'Before the ' + C; }
        else if (k === 'after_lesson') { s = 'After ' + lessonName(h.lesson_code, h.lesson_title) + (h.flown_on ? ', flown ' + McFmt.day(h.flown_on) : ''); }
        else if (k === 'before_lesson') { s = 'Before ' + lessonName(h.lesson_code, h.lesson_title); }
        if (h.kind === 'set') {
            var by = (it.grp === 'lesson' ? 'Set for this lesson by ' : 'set by ') + (h.by || 'an instructor') + (h.on ? ' on ' + McFmt.day(h.on) : '') + (h.message ? ': “' + h.message + '”' : '');
            return s && it.grp !== 'lesson' ? s + ' · ' + by : by.charAt(0).toUpperCase() + by.slice(1);
        }
        return s;
    }
    function ev(it, booking) {
        it = it || {};
        var t = it.take || {}, h = howWords(it.how, it, booking);
        if (it.kind === 'q') {
            if (it.st === 'passed') { return 'Passed by ' + (t.by_name || 'an instructor') + ', ' + day(t.on, 1) + ' · took ' + secs(t.secs); }
            if (it.st === 'notpassed') { return 'Not passed by ' + (t.by_name || 'an instructor') + ', ' + day(t.on, 1); }
            if (it.st === 'review') { return 'Took ' + secs(t.secs) + (h ? ' · ' + h : ''); }
        }
        return h;
    }

    /* the headline: true and short (review-prep.js headline). `summary` (E6's, optional): the counts of EVERYTHING set, for a list
       that is only part of it (E6 short=1 keeps at most 3 things not done: the student's record); the names still come from items */
    function head(items, first, since, summary) {
        items = items || [];
        first = first || 'The student';
        var s = summary && summary.total != null ? summary : null;
        if (s ? !+s.total : !items.length) { return ['', 'Nothing is set before this lesson.']; }
        var I = items.map(function (x, i) { var f = info(x); f.x = x; f.i = i; return f; });
        var todo = I.filter(function (f) { return f.todo; }), rev = I.filter(function (f) { return f.review; }), unk = I.filter(function (f) { return f.unknown; });
        var nTodo = s ? (s.todo != null ? +s.todo : (+s.open || 0) + (+s.not_started || 0) + (+s.not_passed || 0)) : todo.length;
        var nRev = s ? (+s.to_review || 0) : rev.length, nUnk = s ? (+s.unknown || 0) : unk.length;
        var tail = nRev ? ' The questionnaire waits for your review.' : '';
        if (!nTodo && !nUnk) { return [nRev ? 'warn' : 'good', first + ' has done everything set before this lesson.' + tail]; }
        if (!nTodo) {
            var dl = unk.filter(function (f) { return f.st === 'dl'; })[0];
            return ['info', dl ? first + ' has done everything set before this lesson, as far as the app can tell: they downloaded ' + qt(dl.x.title) + ', so how long they read it is not known.' + tail
                : first + ' has opened everything set before this lesson; how long for was not recorded before ' + sinceDay(since) + '.' + tail];
        }
        var f = todo.slice().sort(function (a, b) { return (a.x.grp === 'lesson' ? 0 : 1) - (b.x.grp === 'lesson' ? 0 : 1) || (a.notpassed ? 0 : 1) - (b.notpassed ? 0 : 1) || a.i - b.i; })[0];
        if (!f) { return ['warn', first + ' has ' + plural(nTodo, 'thing') + ' still to do.' + tail]; }
        var name = (f.x.kind === 'q' && f.x.grp === 'lesson' ? 'the pre-lesson questionnaire' : qt(f.x.title) + ' (' + KIND[f.x.kind] + ')') + (f.notpassed ? ', to take again' : '');
        return ['warn', first + ' has ' + plural(nTodo, 'thing') + ' still to do' + (nTodo === 1 ? ': ' + name : ', starting with ' + name) + '.' + tail];
    }
    function headline(items, first, since, summary) { return head(items, first, since, summary)[1]; }

    /* one line for the booking card and the briefings list (the server's LessonPrep::one_line, from a summary) */
    function oneLine(s) {
        if (s && s.tone && s.label) { return s; }   // already a one-line answer (the server's before_line)
        if (!s || s.total == null) { return null; }
        var todo = s.todo != null ? +s.todo : (+s.open || 0) + (+s.not_started || 0) + (+s.not_passed || 0);
        if (!+s.total) { return { tone: 'muted', label: 'Nothing set', icon: 'fa-minus' }; }
        if (+s.to_review) { return { tone: 'warn', label: 'Questionnaire to review' + (todo ? ' · ' + plural(todo, 'thing') + ' to do' : ''), icon: 'fa-inbox' }; }
        if (+s.not_passed) { return { tone: 'bad', label: 'Questionnaire not passed', icon: 'fa-times' }; }
        if (todo) { return { tone: 'warn', label: plural(todo, 'thing') + ' to do', icon: 'fa-book-open' }; }
        if (+s.unknown) { return { tone: 'info', label: 'Done, as far as known', icon: 'fa-eye' }; }
        return { tone: 'good', label: 'Ready', icon: 'fa-check' };
    }
    function honesty(first) { return HONEST.replace('{first}', first || 'the student'); }

    /* the Remind dialog's message (review-prep.js remindPrefill) */
    function lessonAt(b) {
        if (!b || !b.start) { return 'your next lesson'; }
        var n = McFmt.daysFrom(b.start), t = McFmt.time(b.start), solo = b.lesson && b.lesson.solo;
        return (solo ? 'your first solo ' : 'your lesson ') + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'on ' + McFmt.day(b.start)) + (t ? ' at ' + t : '');
    }
    function prefill(items, booking) {
        items = items || [];
        if (items.length !== 1) { return 'Please finish these before ' + lessonAt(booking) + '.'; }
        var it = items[0], verb = it.kind === 'video' ? 'watch' : it.kind === 'q' ? 'do' : 'read';
        var at = lessonAt(booking).replace(/^your first solo /, 'your lesson ');
        return 'Please ' + verb + ' ' + qt(it.title) + ' before ' + at + '.';
    }
    /* what a reminded item's row says instead of its Remind button */
    function reminded(it) {
        var a = it && it.assignment;
        if (!a || !a.reminded_at) { return null; }
        if (it._remNow || McFmt.daysFrom(a.reminded_at) === 0) { return { now: true, text: 'Reminded ' + when(a.reminded_at), sub: '' }; }
        if (a.next_allowed_at && McFmt.daysFrom(a.next_allowed_at) > 0) { return { now: false, text: 'Reminded ' + McFmt.day(a.reminded_at), sub: 'again from ' + McFmt.day(a.next_allowed_at) }; }
        return null;
    }
}

/* ═════════════ <qrv-prep-line> — one thing set, in a sentence (the brief's row, .qrv-pp__r) ═════════════ */
app.directive('qrvPrepLine', qrvPrepLineDirective);
qrvPrepLineDirective.$inject = ['$state', '$window', 'QrvWords'];
function qrvPrepLineDirective($state, $window, QrvWords) {
    return {
        restrict: 'E',
        scope: { item: '=', first: '=?', can: '=?', onReview: '&?', onRemind: '&?', since: '=?', booking: '=?', onOpen: '&?' },
        templateUrl: 'views/v2/qreview/_prep_line.html',
        link: function (scope) {
            var W = scope.W = QrvWords;
            scope.v = {};
            function build() {
                var it = scope.item || {}, f = W.info(it), r = it.reading || {};
                scope.v = { f: f, ic: W.KIC[it.kind] || 'fa-file', s: W.sentence(it, scope.first, scope.since), ev: W.ev(it, scope.booking), rem: W.reminded(it),
                    meter: f.st === 'part' ? (it.kind === 'video' ? Math.round(100 * (+r.max_position || 0) / Math.max(1, +it.duration_seconds || 1)) : it.pages ? Math.round(100 * (+r.max_page || 0) / it.pages) : null) : null };
            }
            scope.$watch('item', build, true);
            scope.$watchGroup(['first', 'since', 'booking'], build);
            scope.canRev = function () { return !!(scope.can && scope.can.review); };
            scope.canRem = function () { return !!(scope.can && scope.can.remind); };
            scope.review = function () {
                var t = scope.item && scope.item.take;
                if (!t || !t.attempt_id) { return; }
                if (scope.onReview) { scope.onReview({ item: scope.item }); return; }
                $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: t.attempt_id, from: 'brief', booking_id: scope.booking ? scope.booking.id : null });
            };
            scope.remind = function () { if (scope.onRemind) { scope.onRemind({ item: scope.item }); } };
            scope.canOpen = function () { var it = scope.item || {}; return it.kind !== 'q' && (it.kind !== 'link' || !!it.url); };
            scope.open = function () {
                var it = scope.item || {};
                if (scope.onOpen) { scope.onOpen({ item: it }); return; }
                if (it.kind === 'link') { if (it.url) { var w = $window.open(it.url, '_blank', 'noopener,noreferrer'); if (w) { w.opener = null; } } return; }
                $state.go('dashboard.v2.material_view', { material_id: it.id });
            };
        }
    };
}

/* ═════════════ <qrv-prep-word> — the one-line pill ═════════════ */
app.directive('qrvPrepWord', qrvPrepWordDirective);
qrvPrepWordDirective.$inject = ['QrvWords'];
function qrvPrepWordDirective(QrvWords) {
    return {
        restrict: 'E',
        scope: { summary: '=' },
        template: '<span class="ta-pill" ng-if="o" ng-class="\'ta-pill--\' + o.tone"><i class="fas {{ o.icon }}" aria-hidden="true" ng-if="o.icon"></i>{{ o.label }}</span>',
        link: function (scope) { scope.$watch('summary', function (s) { scope.o = QrvWords.oneLine(s); }, true); }
    };
}

/* ═════════════ <qrv-prep-list> — the whole "Before this lesson" block, no chrome ═════════════ */
app.directive('qrvPrepList', qrvPrepListDirective);
qrvPrepListDirective.$inject = ['$state', 'QrvWords'];
function qrvPrepListDirective($state, QrvWords) {
    return {
        restrict: 'E',
        scope: { items: '=', first: '=?', can: '=?', hideIds: '=?', onReview: '&?', onRemind: '&?', since: '=?', booking: '=?', club: '=?', student: '=?', onSent: '&?' },
        templateUrl: 'views/v2/qreview/_prep_list.html',
        link: function (scope) {
            var W = scope.W = QrvWords;
            scope.v = { all: [], lesson: [], open: [], done: [], hd: ['', ''], remindable: [], fold: false };
            scope.rem = null;
            function hidden(x) {
                var h = scope.hideIds || [];
                return h.some(function (k) { return String(k) === String(x.key) || String(k) === String(x.id) || (x.take && String(k) === String(x.take.attempt_id)); });
            }
            function build() {
                var all = (scope.items || []).filter(function (x) { return x && !hidden(x); }), v = scope.v;   // v.fold is kept
                v.all = all;
                v.lesson = all.filter(function (x) { return x.grp === 'lesson'; });
                var before = all.filter(function (x) { return x.grp !== 'lesson'; });
                v.open = before.filter(function (x) { return !W.info(x).done; });
                v.done = before.filter(function (x) { return W.info(x).done; });
                v.hd = W.head(all, scope.first, scope.since);
                v.remindable = all.filter(function (x) { return x.remindable; });
            }
            scope.$watch('items', build, true);
            scope.$watchGroup(['first', 'since', 'hideIds'], build);
            scope.canRem = function () { return !!(scope.can && scope.can.remind); };
            scope.hdIc = function () { var t = scope.v.hd[0]; return t === 'good' ? 'fa-check-circle' : t === 'info' ? 'fa-eye' : 'fa-exclamation-circle'; };
            scope.remind = function (list) {
                list = (list || []).filter(function (x) { return x && x.remindable; });
                if (!list.length) { return; }
                if (scope.onRemind) { scope.onRemind({ items: list, item: list[0] }); return; }
                scope.rem = list;
            };
            scope.remindOne = function (it) { scope.remind([it]); };
            scope.closeRem = function () { scope.rem = null; };
            scope.review = function (it) {
                var t = it && it.take;
                if (!t || !t.attempt_id) { return; }
                if (scope.onReview) { scope.onReview({ item: it }); return; }
                $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: t.attempt_id, from: 'brief', booking_id: scope.booking ? scope.booking.id : null });
            };
            scope.afterSent = function (res) {
                scope.rem = null;
                if (scope.onSent) { scope.onSent(res); }
            };
            scope.lessonWord = function () { var b = scope.booking; return b && b.lesson ? W.lessonName(b.lesson.number, b.lesson.title) : 'this lesson'; };
            scope.courseWord = function () { var b = scope.booking; return b && b.course ? b.course.short || b.course.title : 'course'; };   /* after "the" in the words (it read "the the course") */
        }
    };
}

/* ═════════════ <qrv-remind> — Remind <first> (one thing, or all that can be) ═════════════
   E7 POST questionnaires/v2/prep/{club}/{student}/remind {items: [key], message, due: 'lesson'|'none', booking_id, send_email}.
   Each sent item gets its assignment back on the item in place (assignment {id, reminded_at, next_allowed_at}, remindable false,
   _remNow), so the row reads "Reminded today at 10:42" with one pop. */
app.directive('qrvRemind', qrvRemindDirective);
qrvRemindDirective.$inject = ['$document', 'QrvWords', 'QrvData', 'McFmt', 'ToastService'];
function qrvRemindDirective($document, QrvWords, QrvData, McFmt, ToastService) {
    return {
        restrict: 'E',
        scope: { club: '=', student: '=', items: '=', booking: '=?', onSent: '&?', onClose: '&?' },
        templateUrl: 'views/v2/qreview/_remind.html',
        link: function (scope, element) {
            var W = scope.W = QrvWords;
            // a fixed dialog never sits inside a transformed / clipped card: it lives under <body> while it is open
            $document[0].body.appendChild(element[0]);
            scope.$on('$destroy', function () { if (element[0].parentNode) { element[0].parentNode.removeChild(element[0]); } });
            scope.x = { msg: '', due: 'lesson', email: true };
            scope.busy = false; scope.err = null;
            scope.first = function () { var s = scope.student; return angular.isString(s) ? s : (s && (s.first || (s.name && String(s.name).split(' ')[0]))) || 'the student'; };
            scope.list = function () { return (scope.items || []).filter(function (x) { return x; }); };
            scope.title = function () { var l = scope.list(); return l.length === 1 ? l[0].title : W.plural(l.length, 'thing') + ' to do before their lesson'; };
            scope.dueWord = function () {
                var b = scope.booking;
                if (!b || !b.start) { return ''; }
                var n = McFmt.daysFrom(b.start), t = McFmt.time(b.start);
                return 'Before ' + (n === 0 ? 'today’s lesson' : n === 1 ? 'tomorrow’s lesson' : 'the lesson on ' + McFmt.day(b.start)) + (t ? ' at ' + t : '');
            };
            scope.$watch('items', function () { scope.x.msg = W.prefill(scope.list(), scope.booking); scope.x.due = scope.booking && scope.booking.start ? 'lesson' : 'none'; });
            scope.close = function () { if (scope.busy) { return; } if (scope.onClose) { scope.onClose(); } };
            scope.send = function () {
                var l = scope.list(), sid = angular.isObject(scope.student) ? scope.student.id : scope.student;
                if (!l.length || scope.busy) { return; }
                if (String(scope.x.msg || '').length > 1000) { scope.err = 'A message is at most 1,000 characters.'; return; }
                scope.busy = true; scope.err = null;
                QrvData.remind(scope.club, sid, { items: l.map(function (x) { return x.key; }), message: scope.x.msg, due: scope.x.due,
                    booking_id: scope.booking ? scope.booking.id : null, send_email: !!scope.x.email }).then(function (d) {
                    scope.busy = false;
                    if (!d || d.success === false) {
                        var r0 = d && d.results && d.results.filter(function (r) { return !r.ok; })[0];
                        scope.err = (r0 && r0.message) || (d && d.message) || 'The reminder was not sent. Try again.';
                        ToastService.handledInline();
                        return;
                    }
                    var byKey = {};
                    (d.results || []).forEach(function (r) { byKey[r.key] = r; });
                    l.forEach(function (it) {
                        var r = byKey[it.key];
                        if (r && r.ok) {
                            it.assignment = angular.extend({}, it.assignment || {}, { id: r.assignment_id, reminded_at: r.reminded_at, next_allowed_at: r.next_allowed_at });
                            it.remindable = false; it._remNow = true;
                        }
                    });
                    var sent = +d.sent || 0, bad = (d.results || []).filter(function (r) { return !r.ok; });
                    ToastService.success('Reminder sent', W.plural(sent, 'thing') + ' on ' + scope.first() + '’s Training › To do' + (d.emailed ? ', and by e-mail' : ''));
                    if (bad.length) { ToastService.warning('Not reminded', bad[0].message || 'Something could not be reminded.'); }
                    if (scope.onSent) { scope.onSent({ results: d.results || [], sent: sent, emailed: !!d.emailed }); }
                });
            };
        }
    };
}
