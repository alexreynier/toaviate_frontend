/* ═══════════════════════════════════════════════════════════════════════════
   THE RUNWAY — v2's shared "we're working on it" piece (owner, 10 Nov 2026: "really nice to use elsewhere when the app
   might be slow"). Born on the sign-in page (mockups/login/login.html), promoted here with its styles in ta-base.css
   (.ta-runway*), so every v2 screen draws the same one.

   <ta-runway text="Opening your clubs…" steps="vm.steps" step="vm.step" flying="true"></ta-runway>
     text    one line under the strip (optional)
     steps   an array of step labels; `step` is the index of the one in progress (earlier ones tick, later ones wait);
             with steps the progress bar shows too
     flying  default true — the aircraft rolls and lifts off (one take-off; the strip stays); false = parked
     compact a shorter strip for small places (the booking sheet, a dialog)
     replay  a value; when it changes the aircraft takes off again (the Profile card's live runway)
     preview "true" = a picture of the runway, not a wait: it doesn't quieten the slow-wait float

   THE NUMBERS (owner, 23 Nov 2026: "a setting available to individual users to be able to change the runway numbers on
   the loading system … default to 03/21 (for all non logged in users)"): the left number is the runway the aircraft
   takes off from, the far end is its reciprocal. TaRunwayPref (below) is the ONE place that says which: the signed-in
   person's own choice (users.runway, 1-36, set on My Account v2 › Profile › "Your runway"), else 03 / 21. Every runway
   on screen follows it at once; when the choice is turned round (24 / 06 → 06 / 24) the two numbers turn.
   Skeletons stay the right thing for a LIST that is loading; the runway is for a wait where the app is DOING something
   for the person (signing in, saving, paying, searching) or when a call is slow.

   The default slow-wait indicator: RunwayWait counts the API calls in flight; when one has been pending for more than
   SLOW_MS on a v2 page, $rootScope.taSlow turns on and views/dashboard.html floats a small runway at the bottom of the
   screen ("Still working…") until every call has answered — no page has to do anything to get it. Since 11 Nov (owner) it
   covers EVERY page, classic ones too, and counts view template fetches as well as API calls. While a page shows a
   <ta-runway> of its own ($rootScope.taRunwayInline > 0) the float stays quiet.
   ═══════════════════════════════════════════════════════════════════════════ */
app.directive('taRunway', taRunway);
taRunway.$inject = ['RunwayWait', 'TaRunwayPref', '$window'];
function taRunway(RunwayWait, TaRunwayPref, $window) {
    return {
        restrict: 'E',
        scope: { text: '@', steps: '=?', step: '=?', flying: '=?', compact: '=?', float: '@', replay: '=?', preview: '@' },
        template: '<div class="ta-runway" ng-class="{\'ta-runway--flying\': flying !== false, \'ta-runway--compact\': compact}" role="status" aria-live="polite">' +
            '<div class="ta-runway__strip-wrap" aria-hidden="true">' +
            '<div class="ta-runway__lights ta-runway__lights--top"></div>' +
            '<div class="ta-runway__strip"><span class="ta-runway__line"></span>' +
            '<span class="ta-runway__keys"></span><span class="ta-runway__num">03</span><span class="ta-runway__tdz"></span><span class="ta-runway__aim"></span>' +
            '<span class="ta-runway__keys ta-runway__keys--end"></span><span class="ta-runway__num ta-runway__num--end">21</span><span class="ta-runway__tdz ta-runway__tdz--end"></span><span class="ta-runway__aim ta-runway__aim--end"></span>' +
            '</div><div class="ta-runway__lights ta-runway__lights--bot"></div>' +
            '<span class="ta-runway__plane"><i class="fas fa-plane"></i></span></div>' +
            '<div class="ta-runway__bar" ng-if="steps && steps.length"><i ng-style="{width: pct() + \'%\'}"></i></div>' +
            '<div class="ta-runway__steps" ng-if="steps && steps.length">' +
            '<div class="ta-runway__step" ng-repeat="s in steps track by $index" ng-class="{\'ta-runway__step--done\': $index < (step || 0), \'ta-runway__step--on\': $index === (step || 0)}"><i class="fas fa-check"></i>{{ s }}</div></div>' +
            '<div class="ta-runway__text" ng-if="text">{{ text }}</div></div>',
        link: function (scope, element) {
            // a runway on the page is enough: the slow-wait float stays quiet while one is showing (the float's own doesn't count,
            // nor does a picture of the runway that is not a wait)
            if (scope.float !== 'true' && scope.preview !== 'true') { RunwayWait.mount(); scope.$on('$destroy', RunwayWait.unmount); }

            // the two numbers: the person's runway and its reciprocal (TaRunwayPref). Written straight into the two spans
            // (they are decoration inside an aria-hidden strip), so a change costs no digest of its own.
            var root = element[0].firstChild, nums = element[0].querySelectorAll('.ta-runway__num');
            var plane = element[0].querySelector('.ta-runway__plane');
            var shown = null, turnMid = null, turnEnd = null;
            function paint(n) {
                var p = TaRunwayPref.pair(n);
                if (nums[0]) { nums[0].textContent = p.near; }
                if (nums[1]) { nums[1].textContent = p.far; }
            }
            function still() {
                if (turnMid) { $window.clearTimeout(turnMid); turnMid = null; }
                if (turnEnd) { $window.clearTimeout(turnEnd); turnEnd = null; }
                if (root && root.classList) { root.classList.remove('ta-runway--turn'); }
            }
            function calm() { try { return !!($window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
            scope.$watch(TaRunwayPref.value, function (n) {
                var turned = shown !== null && shown !== n && TaRunwayPref.recip(shown) === n;
                shown = n;
                still();
                if (!turned || calm() || !root || !root.classList) { paint(n); return; }
                // turned round: the numbers spin (ta-runway-turn*, 0.5 s) and swap at the half-way point, where they are faint
                root.classList.add('ta-runway--turn');
                turnMid = $window.setTimeout(function () { turnMid = null; paint(n); }, 250);
                turnEnd = $window.setTimeout(function () { turnEnd = null; root.classList.remove('ta-runway--turn'); }, 520);
            });
            // replay: one more take-off (restart the aircraft's CSS animation; nothing happens when it is parked or motion is reduced)
            scope.$watch('replay', function (v, was) {
                if (v === was || !plane) { return; }
                plane.style.animation = 'none';
                void plane.offsetWidth;
                plane.style.animation = '';
            });
            scope.$on('$destroy', still);

            // the bar: a step in progress is part-way along its own share, the last one fills it
            scope.pct = function () {
                var n = scope.steps ? scope.steps.length : 0, i = scope.step || 0;
                if (!n) { return 0; }
                if (i >= n - 1) { return 100; }
                return Math.round(((i + 0.6) / n) * 100);
            };
        }
    };
}

/* ── whose runway: the numbers every <ta-runway> shows (owner, 23 Nov 2026) ──
   ONE value per person: the runway they take off from, a whole number 1 to 36 (two digits on screen: 03, 24, 36; never 00).
   The far end is always the reciprocal (n + 18, wrapped: 03 / 21, 24 / 06, 36 / 18), so "the other direction" is simply the
   other number. Nobody signed in, or no choice: 03 / 21.
     value()   the runway on show now, 1-36 (the person's, else DEFAULT) — what <ta-runway> watches
     chosen()  the person's own choice, or null
     get()     { n, near: '24', far: '06' } for value();  pair(n) the same for any n;  recip(n);  valid(x) → 1-36 | null
     load()    GET my_account/v2/preferences → { available, runway, … } (and applies it)
     preview(n) show n on every runway now, WITHOUT saving (the Profile card while its stepper is held; it saves with set())
     set(n)    choose n (null = back to the default): shown at once on every runway, saved with PUT my_account/v2/preferences;
               the promise rejects with { message, error } when the save fails — and the last SAVED value is put back
   Where it lives: users.runway on the server (it follows the person to every device); in memory on
   $rootScope.globals.currentUser.runway — set from GET users/{id}/access at sign-in and on every page load
   (AuthenticationService) and carried in the slim `globals` cookie, which is also where the boot splash in index.html
   reads it before the app exists. Signing out clears the cookie, so the next visitor sees 03 / 21. */
app.factory('TaRunwayPref', TaRunwayPref);
TaRunwayPref.$inject = ['$rootScope', '$http', '$q', '$injector'];
function TaRunwayPref($rootScope, $http, $q, $injector) {
    var DEFAULT = 3;
    var URL = '/api/v1/my_account/v2/preferences';
    var seq = 0, inflight = 0;         // the newest save wins: an older answer (or a read made meanwhile) never moves the runway
    var saved = { uid: null, n: null };   // the last value the SERVER confirmed for this person (what a failed save goes back to)
    var service = { DEFAULT: DEFAULT, valid: valid, recip: recip, two: two, pair: pair, chosen: chosen, value: value, get: get, load: load, preview: preview, set: set };
    return service;

    // a whole number 1-36 (a number, or a string of one or two digits), else null
    function valid(x) {
        if (typeof x === 'string' && /^[0-9]{1,2}$/.test(x)) { x = parseInt(x, 10); }
        return (typeof x === 'number' && isFinite(x) && Math.floor(x) === x && x >= 1 && x <= 36) ? x : null;
    }
    function recip(n) { return n > 18 ? n - 18 : n + 18; }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    function pair(n) { n = valid(n) || DEFAULT; return { n: n, near: two(n), far: two(recip(n)) }; }
    function me() { var u = $rootScope.globals && $rootScope.globals.currentUser; return (u && u.id) ? u : null; }
    function chosen() { var u = me(); return u ? valid(u.runway) : null; }
    function value() { return chosen() || DEFAULT; }
    function get() { return pair(value()); }

    // in memory + the slim cookie (never the cookie directly: AuthenticationService.PersistGlobals keeps it under its cap)
    function apply(u, n) {
        if (!u || me() !== u) { return; }
        u.runway = valid(n);
        try { $injector.get('AuthenticationService').PersistGlobals(); } catch (e) {}
    }
    function confirmed(u, n) { saved = { uid: String(u.id), n: valid(n) }; }
    function lastSaved(u) { return saved.uid === String(u.id) ? saved.n : valid(u.runway); }

    function load() {
        var u = me();
        if (!u) { return $q.when({ success: false }); }
        return $http.get(URL).then(function (res) {
            var d = res.data || {};
            if (d.success && d.available && me() === u && inflight === 0) { confirmed(u, d.runway); apply(u, d.runway); }
            return d;
        }, function (res) { return { success: false, status: res && res.status }; });
    }

    // in memory only: nothing is saved and the cookie is not touched, so a reload shows the last saved runway
    function preview(n) {
        var u = me();
        if (!u) { return; }
        if (saved.uid !== String(u.id)) { confirmed(u, u.runway); }
        u.runway = (n === null || n === undefined) ? null : valid(n);
    }

    function set(n) {
        var u = me();
        n = (n === null || n === undefined) ? null : valid(n);
        if (!u) { return $q.reject({ error: 'NOT_SIGNED_IN', message: 'Sign in to choose your runway.' }); }
        if (saved.uid !== String(u.id)) { confirmed(u, u.runway); }
        var mine = ++seq;
        inflight++;
        apply(u, n);                                   // every runway on screen shows it now
        return $http.put(URL, { runway: n }).then(function (res) {
            inflight--;
            var d = res.data || {};
            if (!d.success) { return failed(d); }
            confirmed(u, d.runway);
            if (mine === seq) { apply(u, d.runway); }
            return d;
        }, function (res) { inflight--; return failed((res && res.data) || {}); });

        function failed(d) {
            if (mine === seq) { apply(u, lastSaved(u)); }       // put back what the server last agreed to
            return $q.reject({ error: d.error || 'NOT_SAVED', message: (typeof d.message === 'string' && d.message) ? d.message : null, stale: mine !== seq });
        }
    }
}

/* ── the slow-wait indicator ── */
app.factory('RunwayWait', RunwayWait);
RunwayWait.$inject = ['$rootScope', '$timeout'];
function RunwayWait($rootScope, $timeout) {
    var SLOW_MS = 1200;          // a call older than this shows the runway
    var LINGER_MS = 400;         // keep it a moment after the last answer, so it doesn't flicker between chained calls
    var pending = 0, timer = null, offTimer = null;
    var service = { begin: begin, end: end, pending: function () { return pending; }, mount: mount, unmount: unmount };
    $rootScope.taSlow = false;
    $rootScope.taRunwayInline = 0;     // <ta-runway>s showing on the page (the float waits while one is)
    return service;

    function mount() { $rootScope.taRunwayInline++; }
    function unmount() { $rootScope.taRunwayInline = Math.max(0, $rootScope.taRunwayInline - 1); }

    function begin() {
        pending++;
        if (offTimer) { $timeout.cancel(offTimer); offTimer = null; }
        if (!timer && !$rootScope.taSlow) {
            timer = $timeout(function () { timer = null; if (pending > 0) { $rootScope.taSlow = true; } }, SLOW_MS);
        }
    }
    function end() {
        pending = Math.max(0, pending - 1);
        if (pending > 0) { return; }
        if (timer) { $timeout.cancel(timer); timer = null; }
        if ($rootScope.taSlow && !offTimer) { offTimer = $timeout(function () { offTimer = null; if (pending === 0) { $rootScope.taSlow = false; } }, LINGER_MS); }
    }
}

// counts every API call (the per-environment base is added later by apiUrlInterceptor, so match the relative path)
app.factory('runwayWaitInterceptor', runwayWaitInterceptor);
runwayWaitInterceptor.$inject = ['RunwayWait', '$q'];
function runwayWaitInterceptor(RunwayWait, $q) {
    // API calls and view templates (a slow network makes a route's .html fetch the long wait, owner 11 Nov); not a cached template
    function isApi(config) { return !!(config && typeof config.url === 'string' && (config.url.indexOf('/api/v1/') > -1 || /^views\/.*\.html(\?|$)/.test(config.url))); }
    return {
        request: function (config) { if (isApi(config)) { config._runway = true; RunwayWait.begin(); } return config; },
        requestError: function (rejection) { if (rejection && rejection.config && rejection.config._runway) { RunwayWait.end(); } return $q.reject(rejection); },
        response: function (response) { if (response && response.config && response.config._runway) { RunwayWait.end(); } return response; },
        responseError: function (rejection) { if (rejection && rejection.config && rejection.config._runway) { RunwayWait.end(); } return $q.reject(rejection); }
    };
}
app.config(['$httpProvider', function ($httpProvider) { $httpProvider.interceptors.push('runwayWaitInterceptor'); }]);
