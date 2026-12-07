/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   SecondFactorGate — "Confirm it's you" with the SECOND FACTOR of this session (7 Dec 2026).
   Backend: Models\SecondFactor, BACKEND_SECOND_FACTOR_POLICY_GUIDE.md / FRONTEND_SECOND_FACTOR_POLICY_GUIDE.md.

   Two answers of the API bring it up, on every page, classic and v2:

   1. A scan read (licences / medicals / poids ?sd=1) answered
        { success:false, fail:'second_factor', scope:'documents', minutes, password_allowed, club }
        { success:false, fail:'second_factor_setup', scope:'documents', club, message }
      → the screen that asked calls   if (SecondFactorGate.handle(data, retry)) { return; }
        right beside its own `templogin` check. The dialog asks for the authenticator code (or a recovery code, or the
        passkey), POST step_up/start + verify with purpose 'second_factor' (no password, no token: the session is
        stamped), then retry() runs. No second factor on the account = the dialog says so and points at Security.

   2. ANY request answered { success:false, scope:'sign_in', error:'SECOND_FACTOR_REQUIRED' | 'TWO_FACTOR_SETUP_REQUIRED' }
      — a club asks its admins for two-step sign-in and this session has not proved it. The interceptor below sees it:
        SECOND_FACTOR_REQUIRED     → the same dialog, with "Sign out" for a way back; proved = the page is loaded again;
        TWO_FACTOR_SETUP_REQUIRED  → the enrolment lock that login already uses (localStorage toaviate_2fa_setup_required
                                     + the Security page; app.js keeps /dashboard there until it is set up).

   One dialog at a time: several refused reads that land together share it and all retry when it is done.
   The dialog is drawn with ta-base's .ta-dlg (css/ta-base.css) on <body>, so it sits above a classic uib modal too.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

app.factory('SecondFactorGate', SecondFactorGate);
SecondFactorGate.$inject = ['$rootScope', '$compile', '$q', '$timeout', '$window', '$injector', 'StepUpService'];
function SecondFactorGate($rootScope, $compile, $q, $timeout, $window, $injector, StepUpService) {
    var service = {};
    var open = null;          // { scope, el, deferred, door }
    var setupToldAt = 0;
    var FLAG = 'toaviate_2fa_setup_required';

    service.refusalOf = refusalOf;
    service.handle = handle;
    service.ask = ask;
    service.door = door;
    service.security = security;
    service.isOpen = function () { return !!open; };
    return service;

    /* The refusal inside an answer, wherever the caller's service put the body: the body itself, .message (classic
       handleError2) or .data (InsCore). null = not one of ours. */
    function refusalOf(data) {
        var c = [data, data && data.message, data && data.data];
        for (var i = 0; i < c.length; i++) {
            var d = c[i];
            if (d && typeof d === 'object' && (d.fail === 'second_factor' || d.fail === 'second_factor_setup')) { return d; }
        }
        return null;
    }

    /* true = it was a second-factor refusal and the dialog has it; retry() runs once the session has proved it.
       cancelled(result, refusal) (optional) runs when the person backs out, or is sent to set two-step up (result.setup). */
    function handle(data, retry, cancelled) {
        var r = refusalOf(data);
        if (!r) { return false; }
        ask(r).then(function (res) {
            if (res && res.ok) { if (retry) { retry(); } }
            else if (cancelled) { cancelled(res || {}, r); }
        });
        return true;
    }

    function supported() {
        return !!($window.PublicKeyCredential && $window.navigator && $window.navigator.credentials && $window.navigator.credentials.get);
    }
    function focus(id, wait) {
        $timeout(function () { var e = $window.document.getElementById(id); if (e) { try { e.focus(); } catch (x) {} } }, wait || 60);
    }
    function sample() {
        var s = '', a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        for (var i = 0; i < 120; i++) { s += a.charAt(Math.floor(Math.random() * a.length)); }
        return s;
    }

    /* → promise of { ok:true, via:'factor' | 'password' } or { ok:false, cancelled:true | setup:true } */
    function ask(refusal, opts) {
        if (open) { return open.deferred.promise; }
        opts = opts || {};
        var deferred = $q.defer();
        var scope = $rootScope.$new(true);
        var g = scope.g = {
            door: !!opts.door,
            setup: refusal.fail === 'second_factor_setup',
            club: refusal.club || null,
            why: refusal.why || '',          // sign_in: "<club> asks its members | its admins to use two-step sign-in."
            scope: refusal.scope || 'documents',
            minutes: refusal.minutes || 15,
            passwordAllowed: !!refusal.password_allowed,
            message: refusal.message || '',
            stage: 'loading',        // loading | totp | passkey | password | setup | lockout | failed
            useRecovery: false, pkAlt: false, canPk: false,
            code: '', rc: '', pw: '', err: '', busy: false,
            key: null, publicKey: null, challengeKey: null
        };
        var el = $compile(TA_SECOND_FACTOR_TEMPLATE)(scope);
        angular.element($window.document.body).append(el);
        open = { scope: scope, el: el, deferred: deferred, door: g.door };

        function finish(result) {
            if (!open) { return; }
            var d = open.deferred;
            $window.document.removeEventListener('keydown', onKey, true);
            open.el.remove(); open.scope.$destroy(); open = null;
            d.resolve(result);
        }
        function onKey(e) {
            if (e.keyCode !== 27 || !open) { return; }
            e.preventDefault(); e.stopPropagation();
            scope.$apply(function () { scope.cancel(); });
        }
        // Esc is this dialog's first (capture phase, as the full-screen document viewer does): the page's own dialog underneath stays
        $window.document.addEventListener('keydown', onKey, true);

        function lockout(msg) {
            g.stage = 'lockout'; g.busy = false;
            g.err = msg || 'Too many incorrect codes. Wait an hour, then try again.';
        }
        function start() {
            g.stage = 'loading'; g.err = ''; g.busy = true;
            StepUpService.Start('', 'second_factor').then(function (data) {
                g.busy = false;
                quiet();
                if (data && data.success && data.step_up_key) {
                    g.key = data.step_up_key;
                    g.publicKey = data.publicKey || null; g.challengeKey = data.challenge_key || null;
                    g.canPk = supported() && !!g.publicKey && !!g.challengeKey;
                    g.code = ''; g.rc = ''; g.useRecovery = false;
                    if (data.method === 'passkey') { g.stage = 'passkey'; g.pkAlt = false; }
                    else { g.stage = 'totp'; focus('ta-sf-code', 120); }
                    return;
                }
                if (data && data.error === 'TWO_FACTOR_SETUP_REQUIRED') { g.setup = true; g.stage = 'setup'; return; }
                if (data && data.error === 'TOO_MANY_ATTEMPTS') { lockout(data.message); return; }
                g.stage = 'failed';
                g.err = (data && typeof data.message === 'string' && data.message) || 'That could not be started. Try again.';
            });
        }
        function quiet() {
            try { var T = $injector.get('ToastService'); if (T && T.handledInline) { T.handledInline(); } } catch (x) {}
        }
        function verify(payload) {
            g.busy = true; g.err = '';
            StepUpService.Verify(g.key, payload).then(function (data) {
                g.busy = false;
                quiet();
                if (data && data.success) { finish({ ok: true, via: 'factor' }); return; }
                if (data && data.error === 'WRONG_CODE') {
                    var n = data.attempts_remaining;
                    g.err = (n !== undefined && n !== null) ? 'Wrong code. ' + n + ' attempt' + (+n === 1 ? '' : 's') + ' left.' : 'Wrong code. Try again.';
                    g.code = ''; g.rc = '';
                    focus(g.useRecovery ? 'ta-sf-recovery' : 'ta-sf-code');
                    return;
                }
                if (data && data.error === 'TOO_MANY_ATTEMPTS') { lockout(data.message); return; }
                if (data && data.error === 'EXPIRED') { start(); return; }
                g.err = g.stage === 'passkey' ? 'Your passkey didn\'t work. Try again.'
                    : ((data && typeof data.message === 'string' && data.message) || 'That didn\'t work. Try again.');
            });
        }

        scope.submitCode = function () {
            if (g.busy) { return; }
            var rec = g.useRecovery;
            var v = rec ? String(g.rc || '').trim() : String(g.code || '').replace(/\s+/g, '');
            if (rec ? !v : !/^\d{6}$/.test(v)) {
                g.err = rec ? 'Enter one of your recovery codes.' : 'Enter the 6-digit code.';
                focus(rec ? 'ta-sf-recovery' : 'ta-sf-code'); return;
            }
            verify(rec ? { type: 'recovery', code: v } : { code: v });
        };
        scope.toggleRecovery = function () {
            if (g.busy) { return; }
            g.useRecovery = !g.useRecovery; g.err = ''; g.code = ''; g.rc = '';
            focus(g.useRecovery ? 'ta-sf-recovery' : 'ta-sf-code', 80);
        };
        scope.usePasskey = function () { if (g.busy) { return; } g.stage = 'passkey'; g.pkAlt = true; g.err = ''; };
        scope.useApp = function () { if (g.busy) { return; } g.stage = 'totp'; g.pkAlt = false; g.err = ''; g.code = ''; focus('ta-sf-code', 80); };
        scope.passkey = function () {
            if (g.busy) { return; }
            if (!supported() || !g.publicKey) { g.err = 'This browser doesn\'t support passkeys. Try another device or browser.'; return; }
            var pk;
            try {
                pk = angular.copy(g.publicKey); pk.challenge = fromB64u(pk.challenge);
                (pk.allowCredentials || []).forEach(function (c) { c.id = fromB64u(c.id); });
            } catch (e) { g.err = 'Your passkey didn\'t work. Try again.'; return; }
            g.busy = true; g.err = '';
            $window.navigator.credentials.get({ publicKey: pk }).then(function (cred) {
                $timeout(function () {
                    verify({ type: 'passkey', challenge_key: g.challengeKey, credential: { id: cred.id, response: {
                        clientDataJSON: b64u(cred.response.clientDataJSON), authenticatorData: b64u(cred.response.authenticatorData),
                        signature: b64u(cred.response.signature), userHandle: cred.response.userHandle ? b64u(cred.response.userHandle) : null } } });
                });
            }, function () { $timeout(function () { g.busy = false; g.err = 'Your passkey didn\'t work. Try again.'; }); });
        };
        /* the password way round — only where the server said it is allowed (a passkey-only account, its own scans) */
        scope.usePassword = function () { if (g.busy || !g.passwordAllowed) { return; } g.back = g.stage; g.stage = 'password'; g.err = ''; g.pw = ''; focus('ta-sf-password', 80); };
        scope.backFromPassword = function () { if (g.busy) { return; } g.stage = g.back || 'passkey'; g.err = ''; g.pw = ''; };
        scope.submitPassword = function () {
            if (g.busy) { return; }
            if (!g.pw) { g.err = 'Enter your password.'; focus('ta-sf-password'); return; }
            g.busy = true; g.err = '';
            $injector.get('AuthenticationService').Login3(g.pw, sample(), function (response) {
                g.busy = false;
                if (response && response.success) { finish({ ok: true, via: 'password' }); return; }
                g.pw = '';
                g.err = (response && response.error === 'Authentication failed. Please try again.')
                    ? 'Your password could not be checked. Try again.' : 'That isn\'t your password.';
                focus('ta-sf-password');
            });
        };
        scope.retry = function () { start(); };
        scope.cancel = function () {
            if (g.busy || g.door) { return; }
            finish({ ok: false, cancelled: true });
        };
        scope.scrim = function ($event) { if ($event.target === $event.currentTarget) { scope.cancel(); } };
        scope.openSecurity = function () {
            finish({ ok: false, setup: true });
            try { $injector.get('$state').go('dashboard.my_account.security'); } catch (x) {}
        };
        scope.signOut = function () {
            finish({ ok: false, cancelled: true });
            // the header's own sign-out (DashboardController vm.logout): end the session, forget it, back to the sign-in page
            try {
                var Auth = $injector.get('AuthenticationService'), cookies = $injector.get('$cookieStore');
                Auth.Logout(function () {
                    Auth.ClearCredentials();
                    cookies.remove('globals'); cookies.remove('session');
                    try { $window.localStorage.removeItem('toaviate_return_url'); } catch (e) {}
                    $injector.get('$location').path('/login');
                });
            } catch (x) { try { $injector.get('$location').path('/login'); } catch (y) {} }
        };

        if (g.setup) { g.stage = 'setup'; } else { start(); }
        return deferred.promise;
    }

    /* A change to how you sign in was refused until the existing factor is proved (scope 'security'): the dialog, then a
       word to do it again (the page that asked has already shown its own refusal). */
    function security(refusal) {
        if (open) { return; }
        try { $injector.get('ToastService').handledInline(); } catch (x) {}
        ask(refusal).then(function (res) {
            if (res && res.ok) { try { $injector.get('ToastService').success('Confirmed', 'Now do that again.'); } catch (x) {} }
        });
    }

    /* Error and warning toasts stay quiet for ms (ToastService.quietUntil): the page behind a held session was refused everything. */
    function hush(ms) {
        try { var T = $injector.get('ToastService'); T.quietUntil = Math.max(T.quietUntil || 0, Date.now() + ms); } catch (x) {}
    }
    /* The sign-in rule's answer, seen by the interceptor on any request. */
    function door(refusal) {
        if (!refusal) { return; }
        hush(open && open.door ? 3600000 : 5000);   // the page behind was refused everything: its "could not load" toasts stay quiet
        if (refusal.error === 'TWO_FACTOR_SETUP_REQUIRED') {
            var user = $rootScope.globals && $rootScope.globals.currentUser;
            try { if (user && user.id) { $window.localStorage.setItem(FLAG, String(user.id)); } } catch (x) {}
            var path = '';
            try { path = $injector.get('$location').path() || ''; } catch (x) {}
            var onSecurity = path.indexOf('/my_account/security') > -1;
            if (!onSecurity) { try { $injector.get('$state').go('dashboard.my_account.security'); } catch (x) {} }
            if (Date.now() - setupToldAt > 8000) {
                setupToldAt = Date.now();
                try { $injector.get('ToastService').warning('Two-step sign-in needed', refusal.message || 'Set up two-step sign-in to carry on.', { always: true, duration: 7000 }); } catch (x) {}
            }
            return;
        }
        if (open) { return; }
        hush(3600000);   // as long as the dialog is up
        ask(refusal, { door: true }).then(function (res) {
            try { $injector.get('ToastService').quietUntil = Date.now() + 1500; } catch (x) {}
            if (res && res.ok) { $window.location.reload(); }
        });
    }

    function b64u(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) { s += String.fromCharCode(b[i]); } return $window.btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function fromB64u(s) { var bin = $window.atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) { b[i] = bin.charCodeAt(i); } return b.buffer; }
}

/* The dialog. ta-base's dialog parts; .ta-sf-* (css/v2/core.css) only for the code fields and the links row. */
var TA_SECOND_FACTOR_TEMPLATE = '' +
'<div class="ta-dlg-scrim ta-sf" ng-click="scrim($event)">' +
'  <div class="ta-dlg" role="dialog" aria-modal="true" aria-labelledby="ta-sf-t" ta-dlg-trap>' +
'    <div class="ta-dlg__hd ta-dlg__hd--alert">' +
'      <span class="ta-dlg__ic"><i class="fas fa-user-shield"></i></span>' +
'      <div><div class="ta-dlg__title" id="ta-sf-t">{{ g.setup ? \'Two-step sign-in needed\' : \'Confirm it\\\'s you\' }}</div>' +
'        <div class="ta-dlg__sub" ng-if="!g.setup">{{ g.scope === \'sign_in\' ? (g.why || (g.club || \'Your club\') + \' asks for two-step sign-in.\') : g.scope === \'security\' ? \'Before you change how you sign in.\' : (g.club ? g.club + \' asks for this before a member\\\'s documents are opened.\' : \'This opens your documents.\') }}</div></div>' +
'      <button type="button" class="ta-dlg__x" ng-if="!g.busy && !g.door" ng-click="cancel()" aria-label="Close" no-busy-guard>×</button>' +
'    </div>' +
'    <div class="ta-dlg__body">' +
'      <div class="ta-sf__wait" ng-if="g.stage === \'loading\'"><i class="fas fa-circle-notch fa-spin"></i>One moment…</div>' +
'      <div class="ta-note ta-note--bad" ng-if="g.stage === \'lockout\' || g.stage === \'failed\'"><i class="fas" ng-class="g.stage === \'lockout\' ? \'fa-hourglass-half\' : \'fa-exclamation-triangle\'"></i><div>{{ g.err }}</div></div>' +

'      <div class="ta-stack" ng-if="g.stage === \'setup\'">' +
'        <p class="ta-sf__p">{{ g.message || \'Set up two-step sign-in to carry on.\' }}</p>' +
'        <div class="ta-note ta-note--info"><i class="fas fa-info-circle"></i><div>It takes about two minutes: an authenticator app on your phone, or a passkey (Face ID, Touch ID, Windows Hello).</div></div>' +
'      </div>' +

'      <form class="ta-stack" ng-if="g.stage === \'totp\'" ng-submit="submitCode()" novalidate id="ta-sf-codeform">' +
'        <p class="ta-sf__p">{{ g.useRecovery ? \'Enter one of the recovery codes you saved when you set up two-step. Each one works once.\' : \'Enter the 6-digit code from your authenticator app.\' }}</p>' +
'        <div class="ta-field" ng-if="!g.useRecovery" ng-class="{\'ta-field--error\': g.err}"><label class="ta-label" for="ta-sf-code">6-digit code</label>' +
'          <input class="ta-input ta-sf__code" id="ta-sf-code" ng-model="g.code" ng-change="g.err = \'\'" autocomplete="one-time-code" inputmode="numeric" maxlength="6" placeholder="123456" ng-disabled="g.busy"><span class="ta-field__msg" ng-if="g.err">{{ g.err }}</span></div>' +
'        <div class="ta-field" ng-if="g.useRecovery" ng-class="{\'ta-field--error\': g.err}"><label class="ta-label" for="ta-sf-recovery">Recovery code</label>' +
'          <input class="ta-input ta-sf__rcode" id="ta-sf-recovery" ng-model="g.rc" ng-change="g.err = \'\'" autocomplete="off" maxlength="40" placeholder="Your recovery code" spellcheck="false" autocapitalize="off" ng-disabled="g.busy"><span class="ta-field__msg" ng-if="g.err">{{ g.err }}</span></div>' +
'        <div class="ta-sf__links">' +
'          <button type="button" class="ta-link" ng-click="toggleRecovery()" ng-disabled="g.busy" no-busy-guard><i class="fas" ng-class="g.useRecovery ? \'fa-mobile-alt\' : \'fa-life-ring\'"></i>{{ g.useRecovery ? \'Use my authenticator app instead\' : \'Use a recovery code instead\' }}</button>' +
'          <button type="button" class="ta-link" ng-if="g.canPk" ng-click="usePasskey()" ng-disabled="g.busy" no-busy-guard><i class="fas fa-fingerprint"></i>Use a passkey instead</button>' +
'        </div>' +
'        <p class="ta-hint" ng-if="g.scope === \'documents\'">You won\'t be asked again for {{ g.minutes }} minutes.</p>' +
'      </form>' +

'      <div class="ta-stack" ng-if="g.stage === \'passkey\'">' +
'        <p class="ta-sf__p">Confirm with the passkey on this device: Face ID, Touch ID, Windows Hello or your device PIN.</p>' +
'        <button type="button" class="ta-btn ta-btn--primary ta-btn--block" ng-click="passkey()" ng-disabled="g.busy" no-busy-guard><i class="fas" ng-class="g.busy ? \'fa-circle-notch fa-spin\' : \'fa-fingerprint\'"></i>{{ g.busy ? \'Waiting for your device…\' : \'Use your passkey\' }}</button>' +
'        <span class="ta-field__msg" ng-if="g.err">{{ g.err }}</span>' +
'        <div class="ta-sf__links">' +
'          <button type="button" class="ta-link" ng-if="g.pkAlt" ng-click="useApp()" ng-disabled="g.busy" no-busy-guard><i class="fas fa-mobile-alt"></i>Use my authenticator app instead</button>' +
'          <button type="button" class="ta-link" ng-if="g.passwordAllowed" ng-click="usePassword()" ng-disabled="g.busy" no-busy-guard><i class="fas fa-key"></i>Use my password instead</button>' +
'        </div>' +
'        <p class="ta-hint" ng-if="!g.pkAlt && !g.passwordAllowed">No passkey on this device? Use a device that has one, or add an authenticator app in My account, Security.</p>' +
'        <p class="ta-hint" ng-if="g.scope === \'documents\'">You won\'t be asked again for {{ g.minutes }} minutes.</p>' +
'      </div>' +

'      <form class="ta-stack" ng-if="g.stage === \'password\'" ng-submit="submitPassword()" novalidate id="ta-sf-pwform">' +
'        <p class="ta-sf__p">Enter your password to open this.</p>' +
'        <div class="ta-field" ng-class="{\'ta-field--error\': g.err}"><label class="ta-label" for="ta-sf-password">Your password</label>' +
'          <input class="ta-input" id="ta-sf-password" type="password" autocomplete="current-password" ng-model="g.pw" ng-change="g.err = \'\'" ng-disabled="g.busy"><span class="ta-field__msg" ng-if="g.err">{{ g.err }}</span></div>' +
'        <div class="ta-sf__links"><button type="button" class="ta-link" ng-click="backFromPassword()" ng-disabled="g.busy" no-busy-guard><i class="fas fa-fingerprint"></i>Use my passkey instead</button></div>' +
'      </form>' +
'    </div>' +
'    <div class="ta-dlg__ft">' +
'      <button type="button" class="ta-btn ta-btn--quiet" ng-if="!g.door" ng-click="cancel()" ng-disabled="g.busy" no-busy-guard>{{ g.stage === \'lockout\' ? \'Close\' : \'Cancel\' }}</button>' +
'      <button type="button" class="ta-btn ta-btn--quiet" ng-if="g.door" ng-click="signOut()" ng-disabled="g.busy" no-busy-guard><i class="fas fa-sign-out-alt"></i>Sign out</button>' +
'      <span class="ta-sp"></span>' +
'      <button type="button" class="ta-btn ta-btn--primary" ng-if="g.stage === \'setup\'" ng-click="openSecurity()" no-busy-guard><i class="fas fa-shield-alt"></i>Set it up</button>' +
'      <button type="button" class="ta-btn ta-btn--primary" ng-if="g.stage === \'failed\'" ng-click="retry()" no-busy-guard><i class="fas fa-redo"></i>Try again</button>' +
'      <button type="submit" form="ta-sf-codeform" class="ta-btn ta-btn--primary" ng-if="g.stage === \'totp\'" ng-disabled="g.busy"><i class="fas fa-circle-notch fa-spin" ng-if="g.busy"></i>{{ g.busy ? \'Checking…\' : \'Confirm\' }}</button>' +
'      <button type="submit" form="ta-sf-pwform" class="ta-btn ta-btn--primary" ng-if="g.stage === \'password\'" ng-disabled="g.busy"><i class="fas fa-circle-notch fa-spin" ng-if="g.busy"></i>{{ g.busy ? \'Checking…\' : \'Confirm\' }}</button>' +
'    </div>' +
'  </div>' +
'</div>';

/* The sign-in rule on ANY answer (a 200 with success:false; public and pre-login requests never carry it). */
app.factory('secondFactorDoorInterceptor', secondFactorDoorInterceptor);
secondFactorDoorInterceptor.$inject = ['$injector'];
function secondFactorDoorInterceptor($injector) {
    return {
        response: function (res) {
            var d = res && res.data;
            if (d && typeof d === 'object' && d.success === false && d.scope === 'sign_in'
                && (d.error === 'SECOND_FACTOR_REQUIRED' || d.error === 'TWO_FACTOR_SETUP_REQUIRED')) {
                try { $injector.get('SecondFactorGate').door(d); } catch (e) {}
            }
            // scope 'security': changing how you sign in (a new passkey or authenticator, removing a passkey, new recovery
            // codes) was refused until the factor the account already has is proved — ask for it, then say "do that again"
            if (d && typeof d === 'object' && d.success === false && d.scope === 'security' && d.error === 'SECOND_FACTOR_REQUIRED') {
                try { $injector.get('SecondFactorGate').security(d); } catch (e) {}
            }
            return res;
        }
    };
}
app.config(['$httpProvider', function ($httpProvider) { $httpProvider.interceptors.push('secondFactorDoorInterceptor'); }]);
