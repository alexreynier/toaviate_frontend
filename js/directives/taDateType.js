// ─────────────────────────────────────────────────────────────────────────
// taDateType — a date you can TYPE (owner, 12 Dec 2026: "it would be nice if you could type the date / change the
// numbers by hand ie: 12/02/2028 … or just change the individual item rather than the cumbersome UI").
// Day / month / year boxes in ONE field, the calendar (ToAviateDatePicker) one button away. CSS: .ta-dtype in ta-base.css.
//
//   <ta-date-type ng-model="vm.expiry"          'YYYY-MM-DD' once the boxes make a real date, '' until then
//                 state="vm.st.expiry"           optional, written back: '' nothing typed · 'ok' · 'part' not finished ·
//                                                'bad' no such date · 'range' outside min / max
//                 input-id="f-exp"               the day box's id (for a <label for>)
//                 sr-label="Expires"             the field's name for a screen reader ("Expires, day")
//                 min="2020-01-01" max="{{ vm.today }}"   inclusive; max = today reads "That date is in the future"
//                 echo="true"                    the date in words under the boxes: "Thu 1 Feb 2029 · in 2 years 1 month"
//                 past-note="it has run out"     with echo: a date before today is drawn as a warning with these words
//                 show-problem="vm.tried"        say what is wrong before the field is left (the form was sent)
//                 off="vm.ro"                    can't be changed
//                 on-change="vm.changed()">
//
// Typing: two digits move on by themselves (so do "4" for a day and "2" for a month); / . - or a space moves on;
// Backspace in an empty box goes back; ↑ ↓ change the box by one; ← → walk the boxes; a click selects the box, so the
// year alone is changed by clicking it and typing. A whole date typed or PASTED into any box is read:
// 12/02/2028 · 12.2.28 · 12-02-2028 · 12 Feb 2028 · 2028-02-12 · 12022028. Day first (UK order). A two-digit year is
// this century unless that lands beyond max (or 30 years ahead): then the last one.
// No ng-if on this element (Angular 1.4.7, see CLAUDE.md): wrap it, or use ng-show. Safe inside ng-repeat.
// ─────────────────────────────────────────────────────────────────────────
app.directive('taDateType', ['$timeout', 'TaClock', function ($timeout, TaClock) {
    var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var CAL = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13.5" rx="2.5"/><path d="M2.5 8.5h15M6.5 2v4M13.5 2v4"/></svg>';

    function pad(n, l) { n = String(n); while (n.length < l) { n = '0' + n; } return n; }
    function daysIn(y, m) { return new Date(y, m, 0).getDate(); }
    function ymd(y, m, d) { return pad(y, 4) + '-' + pad(m, 2) + '-' + pad(d, 2); }
    function todayStr() { return TaClock.clubToday(); }     /* the club's day (TaClock, 12 Dec 2026), never the device's */
    function parts(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m && +m[1] > 0 ? { y: +m[1], m: +m[2], d: +m[3] } : null; }
    function year4(yy, maxYear) {
        var now = new Date().getFullYear(), y = 2000 + yy;
        return (maxYear && y > maxYear) || y > now + 30 ? 1900 + yy : y;
    }
    /* any way a person writes a whole date → { d, m, y } or null */
    function read(text, maxYear) {
        var s = String(text || '').trim().toLowerCase(), m, i;
        function yr(t) { return t.length === 2 ? year4(+t, maxYear) : +t; }
        m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
        if (m) { return { y: +m[1], m: +m[2], d: +m[3] }; }
        m = /^(\d{1,2})\s*[\/.\-\s]\s*(\d{1,2})\s*[\/.\-\s]\s*(\d{2}|\d{4})$/.exec(s);
        if (m) { return { d: +m[1], m: +m[2], y: yr(m[3]) }; }
        m = /^(\d{1,2})(?:st|nd|rd|th)?[\s\/.\-]*([a-z]{3,9})[\s\/.\-,]*(\d{2}|\d{4})$/.exec(s);
        if (m) { i = MONTHS.indexOf(m[2].slice(0, 3)); if (i > -1) { return { d: +m[1], m: i + 1, y: yr(m[3]) }; } }
        m = /^(\d{2})(\d{2})(\d{4})$/.exec(s);
        if (m) { return { d: +m[1], m: +m[2], y: +m[3] }; }
        return null;
    }
    /* "in 2 years 1 month" · "3 weeks ago" · "today" */
    function away(v) {
        var a = parts(todayStr()), b = parts(v);
        if (!a || !b) { return ''; }
        var days = Math.round((new Date(b.y, b.m - 1, b.d) - new Date(a.y, a.m - 1, a.d)) / 864e5), n = Math.abs(days), txt;
        if (!days) { return 'today'; }
        if (n < 14) { txt = n + (n === 1 ? ' day' : ' days'); }
        else if (n < 60) { txt = Math.round(n / 7) + ' weeks'; }
        else {
            var lo = days > 0 ? a : b, hi = days > 0 ? b : a, mo = (hi.y - lo.y) * 12 + (hi.m - lo.m) - (hi.d < lo.d ? 1 : 0), y = Math.floor(mo / 12), r = mo % 12;
            txt = mo < 24 ? mo + ' months' : y + ' years' + (r ? ' ' + r + (r === 1 ? ' month' : ' months') : '');
        }
        return days > 0 ? 'in ' + txt : txt + ' ago';
    }

    return {
        restrict: 'E',
        require: 'ngModel',
        scope: { state: '=?', off: '=?', showProblem: '=?', onChange: '&', inputId: '@', srLabel: '@', min: '@', max: '@', echo: '@', pastNote: '@' },
        template:
            '<span class="ta-dtype" ng-class="{\'ta-dtype--bad\': problem(), \'ta-dtype--off\': off}">' +
                '<span class="ta-dtype__box">' +
                    '<input class="ta-dtype__seg ta-dtype__seg--d" type="text" inputmode="numeric" autocomplete="off" placeholder="DD" ng-attr-id="{{ inputId || undefined }}" ng-attr-aria-label="{{ (srLabel || \'Date\') + \', day\' }}" ng-disabled="off">' +
                    '<span class="ta-dtype__sep" aria-hidden="true">/</span>' +
                    '<input class="ta-dtype__seg ta-dtype__seg--m" type="text" inputmode="numeric" autocomplete="off" placeholder="MM" ng-attr-aria-label="{{ (srLabel || \'Date\') + \', month\' }}" ng-disabled="off">' +
                    '<span class="ta-dtype__sep" aria-hidden="true">/</span>' +
                    '<input class="ta-dtype__seg ta-dtype__seg--y" type="text" inputmode="numeric" autocomplete="off" placeholder="YYYY" ng-attr-aria-label="{{ (srLabel || \'Date\') + \', year\' }}" ng-disabled="off">' +
                    '<span class="ta-dtype__sp"></span>' +
                    /* tabindex -1: Tab goes from the year straight to the next field (the boxes are the keyboard's way in) */
                    '<button type="button" class="ta-dtype__cal" tabindex="-1" ng-disabled="off" ng-attr-aria-label="{{ \'Pick \' + (srLabel ? \'the date: \' + srLabel : \'the date\') + \' from a calendar\' }}" title="Pick from a calendar" no-busy-guard>' + CAL + '</button>' +
                '</span>' +
                '<span class="ta-dtype__echo ta-dtype__echo--bad" role="alert" ng-if="problem()">{{ why }}</span>' +
                '<span class="ta-dtype__echo" ng-class="{\'ta-dtype__echo--warn\': gone}" ng-if="!problem() && words">{{ words }}</span>' +
            '</span>',
        link: function (scope, element, attrs, ngModel) {
            var root = element[0], box = root.querySelector('.ta-dtype__box'), calBtn = root.querySelector('.ta-dtype__cal');
            var seg = { d: root.querySelector('.ta-dtype__seg--d'), m: root.querySelector('.ta-dtype__seg--m'), y: root.querySelector('.ta-dtype__seg--y') };
            var order = ['d', 'm', 'y'], LEN = { d: 2, m: 2, y: 4 };
            var attached = null, last = null, offs = [];
            /* the box the cursor was just MOVED to because the one before it filled up ("14" → the month). A separator
               typed straight after that belongs to what was just typed ("14." then "3"): it must not move on again.
               Without this, a date typed with its separators over a date already there skipped the month, and
               14.3.32 over 14/03/2020 became 14/03/332 (found by the members' forms walk, 12 Dec 2026). */
            var arrived = null;
            scope.st = ''; scope.why = ''; scope.words = ''; scope.gone = false; scope.left = false;
            scope.problem = function () { return (scope.st === 'part' || scope.st === 'bad' || scope.st === 'range') && (scope.left || !!scope.showProblem); };

            function on(el, ev, fn) { el.addEventListener(ev, fn); offs.push(function () { el.removeEventListener(ev, fn); }); }
            function maxYear() { var p = parts(scope.max); return p ? p.y : 0; }
            function nice(v) { return typeof ToAviateDatePicker !== 'undefined' && ToAviateDatePicker.shortDate ? ToAviateDatePicker.shortDate(v) : v; }

            /* the three boxes → { st, v, why } */
            function judge() {
                var d = seg.d.value, m = seg.m.value, y = seg.y.value;
                if (!d && !m && !y) { return { st: '', v: '', why: '' }; }
                if (!d || !m || y.length < 4) { return { st: 'part', v: '', why: 'Finish the date: ' + (!d ? 'the day' : !m ? 'the month' : 'the year, four digits') + ' is missing' }; }
                var D = +d, M = +m, Y = +y;
                if (M < 1 || M > 12) { return { st: 'bad', v: '', why: 'The month is a number from 1 to 12' }; }
                if (Y < 1900 || Y > 2100) { return { st: 'bad', v: '', why: 'Check the year' }; }
                if (D < 1 || D > daysIn(Y, M)) { return { st: 'bad', v: '', why: D < 1 ? 'The day starts at 1' : MONTH_NAMES[M - 1] + ' ' + Y + ' has ' + daysIn(Y, M) + ' days' }; }
                var v = ymd(Y, M, D), t = todayStr();
                if (scope.max && v > scope.max) { return { st: 'range', v: '', why: scope.max === t ? 'That date is in the future' : 'No later than ' + nice(scope.max) }; }
                if (scope.min && v < scope.min) { return { st: 'range', v: '', why: scope.min === t ? 'That date has passed' : 'No earlier than ' + nice(scope.min) }; }
                return { st: 'ok', v: v, why: '' };
            }
            /* the boxes were changed (by a person, an arrow, a paste or the calendar): write the model and the state */
            function take() {
                var j = judge(), key = j.st + '|' + j.v;
                scope.st = j.st; scope.why = j.why;
                scope.words = j.st === 'ok' && scope.echo === 'true' ? nice(j.v) + ' · ' + away(j.v) : '';
                scope.gone = j.st === 'ok' && !!scope.pastNote && j.v < todayStr();
                if (scope.gone && scope.words) { scope.words += ': ' + scope.pastNote; }
                if (attrs.state) { scope.state = j.st; }
                if (j.st === 'ok' && attached && attached.picker) { attached.picker.setValue(j.v); }
                if (key === last) { return; }
                last = key;
                if ((ngModel.$viewValue || '') !== j.v) { ngModel.$setViewValue(j.v); scope.onChange(); }
            }
            function fill(p) { seg.d.value = pad(p.d, 2); seg.m.value = pad(p.m, 2); seg.y.value = pad(p.y, 4); }
            function go(k, end) {
                var el = seg[k];
                if (!el) { return; }
                el.focus();
                try { if (end) { el.setSelectionRange(el.value.length, el.value.length); } else { el.select(); } } catch (e) {}
            }
            /* leaving the field: 1 → 01, 28 → 2028 */
            function tidy() {
                if (seg.d.value.length === 1 && +seg.d.value > 0) { seg.d.value = pad(seg.d.value, 2); }
                if (seg.m.value.length === 1 && +seg.m.value > 0) { seg.m.value = pad(seg.m.value, 2); }
                if (seg.y.value.length === 2) { seg.y.value = String(year4(+seg.y.value, maxYear())); }
            }
            function step(k, dir) {
                var now = parts(todayStr()), v = +seg[k].value, Y = +seg.y.value || now.y, M = +seg.m.value || now.m;
                if (k === 'd') { var n = M >= 1 && M <= 12 ? daysIn(Y, M) : 31; v = v ? v + dir : now.d; seg.d.value = pad(v < 1 ? n : v > n ? 1 : v, 2); }
                if (k === 'm') { v = v ? v + dir : now.m; seg.m.value = pad(v < 1 ? 12 : v > 12 ? 1 : v, 2); }
                if (k === 'y') { v = seg.y.value.length === 4 ? v + dir : now.y; seg.y.value = String(Math.max(1900, Math.min(2100, v))); }
                go(k);
            }

            order.forEach(function (k, i) {
                var el = seg[k], next = order[i + 1], prev = order[i - 1];
                /* arriving in a box selects it, so typing replaces what is there: with Tab at once; with a click when the
                   button comes up (the press itself puts the cursor where it landed, which would undo it). Never after a
                   wait: a selection that arrives late swallows the first digit typed. A second click places the cursor. */
                var fresh = false;
                on(el, 'mousedown', function () { fresh = document.activeElement !== el; });
                on(el, 'mouseup', function (e) { if (fresh) { fresh = false; e.preventDefault(); try { el.select(); } catch (x) {} } });
                on(el, 'focus', function () { if (!fresh) { try { el.select(); } catch (x) {} } });
                on(el, 'blur', function () { fresh = false; if (arrived === k) { arrived = null; } });
                on(el, 'input', function () {
                    var raw = el.value, whole = /\D/.test(raw.trim()) || raw.replace(/\D/g, '').length > LEN[k] ? read(raw, maxYear()) : null;
                    if (arrived === k) { arrived = null; }
                    if (whole) { fill(whole); go('y', true); scope.$evalAsync(take); return; }
                    var digits = raw.replace(/\D/g, ''), sepAfter = /\d[\/.\-\s]$/.test(raw), spill = digits.slice(LEN[k]);
                    el.value = digits.slice(0, LEN[k]);
                    if (spill && next && !seg[next].value) { seg[next].value = spill.slice(0, LEN[next]); }
                    var full = el.value.length >= LEN[k] || (k === 'd' && el.value.length === 1 && +el.value > 3) || (k === 'm' && el.value.length === 1 && +el.value > 1);
                    if (next && el.value && (full || sepAfter) && document.activeElement === el) { go(next, !!spill); arrived = sepAfter ? null : next; }
                    scope.$evalAsync(take);
                });
                on(el, 'keydown', function (e) {
                    var key = e.key, at = el.selectionStart, to = el.selectionEnd;
                    if (key === '/' || key === '.' || key === '-' || key === ' ') {
                        e.preventDefault();
                        if (arrived === k) { arrived = null; return; }   // the separator of what was just typed in the box before
                        if (el.value && next) { go(next); }
                        return;
                    }
                    arrived = null;
                    if (key === 'Backspace' && !el.value && prev) { e.preventDefault(); go(prev, true); return; }
                    if (key === 'ArrowUp' || key === 'ArrowDown') { e.preventDefault(); if (!scope.off) { step(k, key === 'ArrowUp' ? 1 : -1); scope.$evalAsync(take); } return; }
                    if (key === 'ArrowLeft' && prev && at === 0 && to === 0) { e.preventDefault(); go(prev, true); return; }
                    if (key === 'ArrowRight' && next && at === el.value.length && to === el.value.length) { e.preventDefault(); go(next); return; }
                });
            });
            /* the field is left when the focus lands outside it (not when it moves from one box to the next) */
            on(root, 'focusout', function () {
                $timeout(function () {
                    if (root.contains(document.activeElement)) { return; }
                    tidy();
                    scope.left = !!(seg.d.value || seg.m.value || seg.y.value);
                    take();
                }, 0);
            });
            on(box, 'mousedown', function (e) { if (e.target === box || /ta-dtype__(sep|sp)/.test(e.target.className || '')) { e.preventDefault(); go(seg.d.value && seg.m.value ? 'y' : seg.d.value ? 'm' : 'd'); } });

            /* the calendar: the same picker as everywhere, opened from the button */
            function pickerOptions() {
                var cur = judge();
                return { value: cur.st === 'ok' ? cur.v : null, shortcuts: false, dots: false, dimPast: false, min: scope.min || null, max: scope.max || null, today: todayStr,
                    onPick: function (v) { scope.$evalAsync(function () { var p = parts(v); if (p) { fill(p); scope.left = true; take(); } }); } };
            }
            if (typeof ToAviateDatePicker !== 'undefined') { attached = ToAviateDatePicker.attach(calBtn, pickerOptions()); }
            else { calBtn.style.display = 'none'; }
            scope.$watchGroup(['min', 'max'], function (n, old) {
                if (n === old) { return; }
                if (attached && attached.picker) { attached.picker.setOptions({ min: scope.min || null, max: scope.max || null }); }
                take();
            });

            ngModel.$render = function () {
                var p = parts(ngModel.$viewValue);
                if (p) { fill(p); }
                else if (!root.contains(document.activeElement)) { seg.d.value = ''; seg.m.value = ''; seg.y.value = ''; scope.left = false; }
                var j = judge();
                last = j.st + '|' + j.v;
                scope.st = j.st; scope.why = j.why;
                scope.words = j.st === 'ok' && scope.echo === 'true' ? nice(j.v) + ' · ' + away(j.v) : '';
                scope.gone = j.st === 'ok' && !!scope.pastNote && j.v < todayStr();
                if (scope.gone && scope.words) { scope.words += ': ' + scope.pastNote; }
                if (attrs.state) { scope.state = j.st; }
                if (j.st === 'ok' && attached && attached.picker) { attached.picker.setValue(j.v); }
            };

            scope.$on('$destroy', function () {
                offs.forEach(function (f) { f(); });
                if (attached) { attached.destroy(); attached = null; }
            });
        }
    };
}]);
