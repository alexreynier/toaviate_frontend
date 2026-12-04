/* ═══════════════════════════════════════════════════════════════════════════
   LIGHT · NIGHT · MATCH MY DEVICE (owner, 3 Dec 2026: "yes build it"; final fix 13)
   NightModeService owns body.night-mode, the class css/ta-night.css swaps the --ta-* tokens under (every v2 page was
   drawn and walked with it). One choice per person, saved to the account the way "Your runway" is (TaRunwayPref in
   runway.js):

     users.theme  NULL = Light (the default, also before the migration) · 'night' · 'auto' (= Match my device)
     GET / PUT my_account/v2/preferences  {theme: 'light' | 'night' | 'auto'}; the answer carries theme + theme_available
     GET users/{id}/access  additive `theme` ('light' | 'night' | 'auto'; null = the server has no such setting yet)
     $rootScope.globals.currentUser.theme   the same word; undefined = not known yet (an older cookie, before Rehydrate)
     the slim `globals` cookie  `theme` (AuthenticationService.PersistGlobals; the boot splash in index.html reads it)
     localStorage toaviate_theme = 'night' | 'auto' (removed for Light): the LAST choice applied in this browser, kept
       after sign-out. Read ONLY by the boot splash (when there is no cookie) and by the v2 sign-in / reset pages.

   WHERE it applies: nightPage(state) below is the ONE rule — the v2 pages (what design.js gives body.ta-v2:
   dashboard.v2.* or data.v2Design), the v2 scheduler (dashboard.scheduler_v2 and its booking panel) and the v2 sign-in
   pages (data.v2Login: login_v2, password_reset_v2, password_reset2_v2, examiner_signin). Classic pages always stay
   light: they have almost no night styling. ONE opt-out: a state with data.alwaysLight is never a night page (and so has
   no sun / moon button) — the voucher desk's hand-over screen (mc_voucher_kiosk, final fix 16), where a customer fills in
   and signs on the staff member's iPad and must not get the staff member's Night. The boot splash in index.html follows
   the same rule as far as an address can tell (it knows the kiosk's address).
   The clubhouse TV pages (TV_STATES) set the class themselves from the TV's own settings and put back what they found
   when they are left: on those states the service leaves the class alone. When one is left, its controller's $destroy
   runs AFTER the service's $stateChangeSuccess listener (measured 3 Dec 2026: ui-view's own $stateChangeSuccess listener
   sits on $rootScope too, registered after the run blocks, and it is what destroys the old view), so the TV puts its
   old class back over the new page's. A MutationObserver on <body>'s class puts the right value back in a microtask of
   the same task: the order never matters and nothing is painted in between.

   API: pref() → 'light' | 'night' | 'auto' (the signed-in person's; 'light' when signed out or not known)
        available() → the server has the setting (currentUser.theme is a word)
        isNight() → night is showing on this page;  showsNight() → the choice resolves to night on this device
        set(pref) → promise: shown at once, PUT; the newest save wins; a failed save puts back the last value the server
                    confirmed and says so with a toast (the promise rejects with {error, message, stale})
        flip() → set the opposite of what is showing, explicitly ('light' or 'night'; from Match my device too)
        load() → GET my_account/v2/preferences (the Profile card), applies it unless a save is in flight
        apply() → work the class out again (called on every state change, sign-in / sign-out, a device change)
   ═══════════════════════════════════════════════════════════════════════════ */
app.factory('NightModeService', NightModeService);
NightModeService.$inject = ['$rootScope', '$http', '$q', '$injector', '$state', '$window'];
function NightModeService($rootScope, $http, $q, $injector, $state, $window) {
    var URL = '/api/v1/my_account/v2/preferences';
    var KEY = 'toaviate_theme';
    var PREFS = ['light', 'night', 'auto'];
    // the clubhouse TV (js/controllers/scheduleDisplayController.js, displayPairingController.js) and the TV preview inside
    // the v2 settings page (js/v2/mc_display/mc_display.js): their own theme, their own class handling
    var TV_STATES = ['schedule_display', 'display_pairing', 'mc_display_preview'];
    var seq = 0, inflight = 0;
    var saved = { uid: null, t: null };    // the last value the SERVER confirmed for this person (what a failed save goes back to)
    var mq = null, started = false;
    var service = { PREFS: PREFS, nightPage: nightPage, pref: pref, available: available, showsNight: showsNight, isNight: isNight,
        set: set, flip: flip, load: load, apply: apply, start: start };
    return service;

    function me() { var u = $rootScope.globals && $rootScope.globals.currentUser; return (u && u.id) ? u : null; }
    function word(x) { return PREFS.indexOf(x) > -1 ? x : null; }
    function body() { return document.body; }

    /* THE rule: does this state follow the choice? (TV states are answered apart, by isTv) */
    function nightPage(st) {
        var name = (st && st.name) || '', data = (st && st.data) || {};
        if (data.alwaysLight) { return false; }                                         // the voucher desk's hand-over screen
        if (name.indexOf('dashboard.v2') === 0 || data.v2Design) { return true; }     // design.js: body.ta-v2
        if (/^dashboard\.scheduler_v2(\.|$)/.test(name)) { return true; }              // the v2 scheduler + its booking panel
        if (data.v2Login) { return true; }                                              // v2 sign-in, reset, the examiner's sign-in
        return false;
    }
    function isTv(st) { return TV_STATES.indexOf((st && st.name) || '') > -1; }

    function pref() { var u = me(); return (u && word(u.theme)) || 'light'; }
    function available() { var u = me(); return !!(u && word(u.theme)); }
    function remembered() { var t = null; try { t = $window.localStorage.getItem(KEY); } catch (e) {} return (t === 'night' || t === 'auto') ? t : 'light'; }
    function deviceDark() { return !!(mq && mq.matches); }
    function resolve(p) { return p === 'night' || (p === 'auto' && deviceDark()); }
    function showsNight() { return resolve(pref()); }

    // the choice that counts on this page: the signed-in person's; signed out, the browser's last one on the v2 sign-in
    // pages only (every other signed-out page stays light, as it was before this existed)
    function effective(st) {
        if (me()) { return pref(); }
        return (st && st.data && st.data.v2Login) ? remembered() : 'light';
    }
    // what the class should be on this state: true / false, or null = leave it as it is
    function wanted(st) {
        if (isTv(st)) { return null; }
        // signed out on a signed-in page is only a passing moment (signing out, a lapsed session's overlay): keep the look
        // until the next page, so signing out of a night page doesn't flash light before the night sign-in page
        if (!me() && /^dashboard(\.|$)/.test((st && st.name) || '')) { return null; }
        return nightPage(st) && resolve(effective(st));
    }
    function isNight() { return !!(body() && body().classList.contains('night-mode')); }

    function apply() {
        var st = $state.current;
        var want = wanted(st);
        if (want !== null && body() && body().classList.contains('night-mode') !== want) { body().classList.toggle('night-mode', want); }
        remember();
        // the header's sun / moon button: signed in, the server has the setting, on a page the choice reaches
        $rootScope.taNightBar = !!(me() && available() && !isTv(st) && nightPage(st));
    }

    // the browser keeps the signed-in person's choice for after sign-out (the boot splash and the v2 sign-in pages);
    // another person signing in with Light clears it. Not known yet (an older cookie): left as it is.
    function remember() {
        var u = me();
        if (!u || u.theme === undefined) { return; }
        var t = word(u.theme);
        try {
            if (t === 'night' || t === 'auto') { $window.localStorage.setItem(KEY, t); } else { $window.localStorage.removeItem(KEY); }
        } catch (e) {}
    }

    // in memory + the slim cookie (never the cookie directly), then the page
    function write(u, t) {
        if (!u || me() !== u) { return; }
        u.theme = word(t);
        try { $injector.get('AuthenticationService').PersistGlobals(); } catch (e) {}
        apply();
    }
    function confirmed(u, t) { saved = { uid: String(u.id), t: word(t) }; }
    function lastSaved(u) { return saved.uid === String(u.id) ? saved.t : word(u.theme); }

    function load() {
        var u = me();
        if (!u) { return $q.when({ success: false }); }
        return $http.get(URL).then(function (res) {
            var d = res.data || {};
            if (d.success && me() === u && inflight === 0) {
                if (d.theme_available && word(d.theme)) { confirmed(u, d.theme); write(u, d.theme); }
                else if (d.theme_available === false) { write(u, null); }
            }
            return d;
        }, function (res) { return { success: false, status: res && res.status }; });
    }

    function set(p) {
        var u = me();
        if (!u) { return $q.reject({ error: 'NOT_SIGNED_IN', message: 'Sign in to choose how ToAviate looks.' }); }
        p = word(p);
        if (!p) { return $q.reject({ error: 'VALIDATION_ERROR', message: 'Choose Light, Night or Match my device.' }); }
        if (saved.uid !== String(u.id)) { confirmed(u, u.theme); }
        var mine = ++seq;
        inflight++;
        write(u, p);                                   // shown at once
        return $http.put(URL, { theme: p }).then(function (res) {
            inflight--;
            var d = res.data || {};
            if (!d.success) { return failed(d); }
            confirmed(u, d.theme);
            if (mine === seq) { write(u, d.theme); }
            return d;
        }, function (res) { inflight--; return failed((res && res.data) || {}); });

        function failed(d) {
            var stale = mine !== seq;
            if (!stale) {
                write(u, lastSaved(u));                // put back what the server last agreed to
                var back = { light: 'Light', night: 'Night', auto: 'Match my device' }[pref()];
                try {
                    var T = $injector.get('ToastService');
                    T.error('Not saved', d.error === 'NOT_AVAILABLE' ? 'This setting is not available yet, so ToAviate stays on ' + back + '.'
                        : 'ToAviate is back on ' + back + '. Check your connection and try again.');
                } catch (e) {}
            }
            return $q.reject({ error: d.error || 'NOT_SAVED', message: (typeof d.message === 'string' && d.message) ? d.message : null, stale: stale });
        }
    }

    // the header's quick flip: always an explicit Light or Night, the opposite of what is showing
    function flip() { return set(isNight() ? 'light' : 'night'); }

    function start() {
        if (started) { return; }
        started = true;
        try { mq = $window.matchMedia ? $window.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) { mq = null; }
        if (mq) {
            var onDevice = function () { if (pref() === 'auto' || !me()) { apply(); $rootScope.$applyAsync(); } };
            if (mq.addEventListener) { mq.addEventListener('change', onDevice); } else if (mq.addListener) { mq.addListener(onDevice); }
        }
        $rootScope.$on('$stateChangeSuccess', apply);
        // sign-in, sign-out, Rehydrate and a save all change currentUser (or replace globals): follow them
        $rootScope.$watch(function () { var u = me(); return u ? u.id + ':' + u.theme : ''; }, apply);
        // a TV controller's $destroy puts back the class it found when it started, AFTER $stateChangeSuccess has set the
        // next page's (ui-view destroys the old view from its own, later, $stateChangeSuccess listener): put the right one
        // back (a microtask, before the browser paints). Never on a TV state.
        if ($window.MutationObserver && body()) {
            new $window.MutationObserver(function () {
                var want = wanted($state.current);
                if (want !== null && body().classList.contains('night-mode') !== want) { body().classList.toggle('night-mode', want); $rootScope.$applyAsync(); }
            }).observe(body(), { attributes: true, attributeFilter: ['class'] });
        }
        apply();
    }
}
app.run(['NightModeService', function (NightModeService) { NightModeService.start(); }]);

/* The header's sun / moon (views/dashboard.html, the last item of #main_menu): <li class="v2-night" ng-if="$root.taNightBar" night-toggle>.
   A quiet icon button on a computer, a row of the slide-out menu on phones and tablets (css/v2/core.css .v2-night). Drawn only
   where the choice reaches (NightModeService sets $root.taNightBar): never on a classic page, never while the server has no
   such setting. Its name says what pressing it does ("Switch to night" / "Switch to light"), so it has no aria-pressed. */
app.directive('nightToggle', ['NightModeService', function (NightModeService) {
    return {
        restrict: 'A',
        scope: {},
        template: '<button type="button" class="v2-night__btn" ng-click="flip()" title="{{ night() ? \'Switch to light\' : \'Switch to night\' }}" data-e2e="v2-night" no-busy-guard>' +
            '<i class="fas" ng-class="night() ? \'fa-sun\' : \'fa-moon\'" aria-hidden="true"></i>' +
            '<span class="v2-night__t">{{ night() ? \'Switch to light\' : \'Switch to night\' }}</span></button>',
        link: function (scope) {
            scope.night = NightModeService.isNight;
            scope.flip = function () { NightModeService.flip().catch(function () {}); };   // a failure is toasted by the service
        }
    };
}]);
