/* ═══════════════════════════════════════════════════════════════════════════
   TaClock: what time it is, on the SERVER's word (owner, 12 Dec 2026: two clocks, never mixed).

   THE DIARY is the club's local time (Europe/London): a booking's start / end, time off, slots, "today", "tomorrow",
   membership and document days. AIRCRAFT times (brakes, take-off, landing, tracker, logbooks, check times) are UTC.
   A page compares a diary time with TaClock.club(), never with moment() / new Date() / Date.now(): the device's own
   clock is another zone for anyone abroad, can simply be wrong, and a "now" read once at load stops moving.

   Every API answer carries X-Server-Time (the real moment, Unix seconds) and X-Club-Time (that moment on the club's
   clock, 'YYYY-MM-DD HH:MM:SS'; backend api.php). taClockInterceptor (below) keeps the latest reading and the device's
   time when it came; from then on the time is carried forward by the real time gone by. Before the first answer
   TaClock answers with the device's clock, so a page that has read nothing yet behaves exactly as it always did.

     TaClock.instant()          the real moment now, in ms
     TaClock.club()             a moment whose DIGITS are the club's time now (local mode): compare it with
                                moment(str, 'YYYY-MM-DD HH:mm:ss') of a booking's wall-clock time
     TaClock.clubDate()         the same as a Date (its local fields are the club's digits): for pages that compare
                                Dates built from wall-clock strings (McFmt.pd, InsCore.pd, BookingsV2Data.parse …)
     TaClock.clubToday()        'YYYY-MM-DD' on the club's clock; TaClock.clubNowString() 'YYYY-MM-DD HH:mm:ss'
     TaClock.utc()              moment.utc(instant()); TaClock.utcToday() 'YYYY-MM-DD' in UTC
     TaClock.clubOf(utc)        a UTC time or stamp ('YYYY-MM-DD HH:mm[:ss]', a Date, Unix seconds) as the club's
                                wall-clock 'YYYY-MM-DD HH:mm:ss' of the same moment ('' when it is not a time): how a
                                created_at / *_at stamp is shown to a person
     TaClock.utcOf(wall)        a club wall-clock time as the UTC 'YYYY-MM-DD HH:mm:ss' of the same moment ('' when it
                                is not a time); read as the server's ClubClock::to_utc reads it (on the October night
                                01:30 happens twice: the second one, GMT; the March gap 01:30 is read as 01:30 GMT)
     TaClock.utcMs(utc)         a UTC time or stamp as a real moment in ms (null when it is not a time): for ages
     TaClock.synced()           a server time has been seen
     TaClock.every(scope, fn, ms)   fn every ms (default 30 s), when the tab is shown again, and once when the server's
                                clock is first seen (a page built before the first answer drew the device's time), inside
                                a digest; stops with the scope (returns a stop function). For pages that draw "now".

   The club's digits come from the real moment through the browser's Europe/London rules (Intl), so they stay right
   across a clock change while a page is open, on a device in any zone; with no Intl zones, X-Club-Time + time gone by.
   Every club is in Great Britain (the server's ClubClock says the same): ZONE is the one place that knows.
   ═══════════════════════════════════════════════════════════════════════════ */
app.factory('TaClock', TaClock);
TaClock.$inject = ['$interval', '$rootScope'];
function TaClock($interval, $rootScope) {
    var ZONE = 'Europe/London';
    var FRESH_MS = 300000;      // a reading younger than this is not replaced by one that took much longer to come
    var base = null;            // the server's moment (ms) of the reading held
    var at = 0;                 // the device's Date.now() at that moment (the middle of the request)
    var spread = 0;             // half the request's round trip: how far the reading can be out
    var clubRaw = null;         // X-Club-Time of that reading (read only when the browser has no zone rules)
    var fmt;                    // the Europe/London formatter, made once (undefined = not tried yet, null = none)
    var offKey = null, offVal = 0;     // the club's offset from UTC, kept for the minute it was worked out in
    var onFirst = [];           // every() entries waiting for the first reading

    var service = {
        take: take,
        synced: synced,
        instant: instant,
        club: club,
        clubDate: clubDate,
        clubToday: clubToday,
        clubNowString: clubNowString,
        utc: utc,
        utcToday: utcToday,
        clubOf: clubOf,
        utcOf: utcOf,
        utcMs: msOf,
        every: every
    };
    return service;

    function p2(n) { return (n < 10 ? '0' : '') + n; }
    // a UTC-based ms count as 'YYYY-MM-DD HH:mm:ss' of its UTC fields
    function fmtUtc(t) {
        var d = new Date(t);
        return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' +
            p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds());
    }

    // ── the reading ──
    // serverSecs = X-Server-Time, clubStr = X-Club-Time, sentAt = Date.now() when the request left (optional)
    function take(serverSecs, clubStr, sentAt) {
        var s = parseInt(serverSecs, 10);
        if (!(s > 1000000000)) { return false; }
        var now = Date.now(), sent = (sentAt && sentAt <= now) ? sentAt : now, half = (now - sent) / 2;
        // a slow answer was stamped long before it arrived: it does not replace a quicker one that is still fresh
        if (base !== null && half > spread * 2 + 250 && now - at < FRESH_MS) { return false; }
        var first = base === null;
        base = s * 1000 + 500;      // the header is in whole seconds: the middle of that second
        at = sent + half;
        spread = half;
        clubRaw = clubStr ? String(clubStr) : null;
        offKey = null;
        if (first && onFirst.length) {
            var waiting = onFirst;
            onFirst = [];
            $rootScope.$applyAsync(function () { waiting.forEach(function (e) { if (!e.stopped) { e.fn(); } }); });
        }
        return true;
    }
    function synced() { return base !== null; }
    function instant() { return base === null ? Date.now() : base + (Date.now() - at); }

    // ── the zone rules ──
    function zoneFmt() {
        if (fmt !== undefined) { return fmt; }
        try {
            fmt = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
            if (!readZone(fmt, 0)) { fmt = null; }
        } catch (e) { fmt = null; }
        return fmt;
    }
    // [y, m, d, h, mi, s] of the moment t on the club's clock, or null
    function readZone(f, t) {
        var o = {}, i, parts, m;
        if (f.formatToParts) {
            parts = f.formatToParts(new Date(t));
            for (i = 0; i < parts.length; i++) { o[parts[i].type] = parts[i].value; }
            if (!o.year || !o.hour) { return null; }
            return [+o.year, +o.month, +o.day, (+o.hour) % 24, +o.minute, +o.second];
        }
        m = /(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})/.exec(f.format(new Date(t)));
        return m ? [+m[3], +m[2], +m[1], (+m[4]) % 24, +m[5], +m[6]] : null;
    }
    // ms the club's clock is ahead of UTC at the moment t (0 in winter, 3600000 in summer)
    function offsetAt(t) {
        var key = Math.floor(t / 60000), f, a, sec;
        if (key === offKey) { return offVal; }
        f = zoneFmt();
        if (f) {
            a = readZone(f, t);
            sec = Math.floor(t / 1000) * 1000;
            offVal = a ? Math.round((Date.UTC(a[0], a[1] - 1, a[2], a[3], a[4], a[5]) - sec) / 60000) * 60000 : 0;
        } else {
            offVal = rawOffset();
        }
        offKey = key;
        return offVal;
    }
    // no zone rules in this browser: the offset X-Club-Time had against X-Server-Time (0 before any reading)
    function rawOffset() {
        var m = clubRaw && /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(clubRaw);
        if (!m || base === null) { return 0; }
        return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (base - 500)) / 60000) * 60000;
    }

    // ── now ──
    // the club's digits now, as a UTC-based ms count (read with getUTC*); before any reading, the device's own digits
    function clubMs() {
        if (base === null) {
            var d = new Date();
            return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
        }
        var t = instant();
        return t + offsetAt(t);
    }
    function club() {
        if (base === null) { return moment(); }
        var d = new Date(clubMs());
        return moment([d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()]);
    }
    function clubDate() {
        if (base === null) { return new Date(); }
        var d = new Date(clubMs());
        return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
    }
    function clubNowString() { return fmtUtc(clubMs()); }
    function clubToday() { return fmtUtc(clubMs()).slice(0, 10); }
    function utc() { return moment.utc(instant()); }
    function utcToday() { return fmtUtc(instant()).slice(0, 10); }

    // ── carrying a value over ──
    // a UTC time or stamp → a real moment (ms): 'YYYY-MM-DD[ T]HH:mm[:ss[.fff]][Z|±hh:mm]', 'YYYY-MM-DD' (midnight),
    // a Date, a moment, Unix seconds (or ms); null when it is not a time
    function msOf(x) {
        if (x === null || x === undefined || x === '') { return null; }
        if (typeof x === 'number') { return isFinite(x) ? (Math.abs(x) > 100000000000 ? x : x * 1000) : null; }
        if (x instanceof Date) { return isNaN(x.getTime()) ? null : x.getTime(); }
        if (typeof moment !== 'undefined' && moment.isMoment(x)) { return x.isValid() ? x.valueOf() : null; }
        var s = String(x);
        if (/^\s*\d{9,13}\s*$/.test(s)) { return msOf(+s); }
        var m = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?/i.exec(s);
        if (!m) { return null; }
        var t = wallMs(m);
        if (t === null) { return null; }
        if (m[7] && m[7].toUpperCase() !== 'Z') {
            var z = m[7].replace(':', ''), sign = z.charAt(0) === '-' ? -1 : 1;
            t -= sign * ((+z.substr(1, 2)) * 60 + (+z.substr(3, 2))) * 60000;
        }
        return t;
    }
    // the digits of a regex match (year, month, day, hour, minute, second) as a UTC-based ms count; null when not a date
    // ("24:00" = the next midnight, as the server's ClubClock::clean reads it)
    function wallMs(m) {
        var y = +m[1], mo = +m[2], d = +m[3], h = m[4] ? +m[4] : 0, mi = m[5] ? +m[5] : 0, s = m[6] ? +m[6] : 0;
        if (mo < 1 || mo > 12 || d < 1 || h > 24 || mi > 59 || s > 59 || (h === 24 && (mi || s))) { return null; }
        var t = Date.UTC(y, mo - 1, d, 0, 0, 0), c = new Date(t);
        if (c.getUTCDate() !== d || c.getUTCMonth() !== mo - 1) { return null; }
        return t + ((h * 60 + mi) * 60 + s) * 1000;
    }
    // a UTC time or stamp → the club's wall-clock 'YYYY-MM-DD HH:mm:ss' of the same moment ('' when it is not a time)
    function clubOf(x) {
        var t = msOf(x);
        return t === null ? '' : fmtUtc(t + offsetAt(t));
    }
    // a club wall-clock time → the UTC 'YYYY-MM-DD HH:mm:ss' of the same moment ('' when it is not a time). The digits
    // ARE the club's time (a "T" or a zone after the seconds is ignored, as the server's ClubClock::instant ignores it).
    function utcOf(x) {
        var m = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(x === null || x === undefined ? '' : x));
        var w = m ? wallMs(m) : null;
        if (w === null) { return ''; }
        // the offsets either side; a moment is right when the club's clock shows these digits at it. Two right (the
        // October hour) or none (the March gap): the smaller offset, as PHP reads it on the server
        var a = offsetAt(w - 86400000), b = offsetAt(w + 86400000), lo = Math.min(a, b), hi = Math.max(a, b);
        if (offsetAt(w - lo) === lo) { return fmtUtc(w - lo); }
        if (offsetAt(w - hi) === hi) { return fmtUtc(w - hi); }
        return fmtUtc(w - lo);
    }

    // ── a page that draws "now" ──
    // fn every ms (default 30 s, skipped while the tab is hidden) and at once when the tab is shown again, in a digest;
    // stopped when the scope goes. Returns the stop function.
    function every(scope, fn, ms) {
        var stopped = false, entry = { fn: fn, stopped: false };
        var timer = $interval(function () { if (document.visibilityState !== 'hidden') { fn(); } }, ms || 30000);
        if (base === null) { onFirst.push(entry); }
        function onVis() {
            if (!stopped && document.visibilityState === 'visible') {
                if (scope && scope.$applyAsync) { scope.$applyAsync(function () { fn(); }); } else { fn(); }
            }
        }
        document.addEventListener('visibilitychange', onVis);
        function stop() {
            if (stopped) { return; }
            stopped = true;
            entry.stopped = true;
            $interval.cancel(timer);
            document.removeEventListener('visibilitychange', onVis);
        }
        if (scope && scope.$on) { scope.$on('$destroy', stop); }
        return stop;
    }
}

// reads the two clock headers from every API answer (errors too) into TaClock. Cheap: two header reads, no digest.
// The per-environment base is added by apiUrlInterceptor (registered earlier in js/app.js), so match the path.
app.factory('taClockInterceptor', taClockInterceptor);
taClockInterceptor.$inject = ['TaClock', '$q'];
function taClockInterceptor(TaClock, $q) {
    function isApi(config) { return !!(config && typeof config.url === 'string' && config.url.indexOf('/api/v1/') > -1); }
    function read(res) {
        var config = res && res.config;
        if (!isApi(config) || config.cache || typeof res.headers !== 'function') { return; }
        var s = res.headers('X-Server-Time');
        if (s) { TaClock.take(s, res.headers('X-Club-Time'), config._taClockSent); }
    }
    return {
        request: function (config) { if (isApi(config)) { config._taClockSent = Date.now(); } return config; },
        response: function (res) { read(res); return res; },
        responseError: function (rejection) { read(rejection); return $q.reject(rejection); }
    };
}
app.config(['$httpProvider', function ($httpProvider) { $httpProvider.interceptors.push('taClockInterceptor'); }]);
