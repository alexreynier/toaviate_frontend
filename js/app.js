var app = angular
	        .module('app', ['flow', 'ui.router', 'ngCookies', 'ngTouch', 'angularInlineEdit', 'ngTagsInput', 'iso.directives', 'dndLists', 'ngAnimate', 'ngSanitize', 'ui.select', 'ui.bootstrap', 'ui.calendar', 'rgkevin.datetimeRangePicker', 'betsol.intlTelInput', 'credit-cards', 'toggle-switch'])
	        .config(config)
	        .run(run);

    // =============================================
    // HTTP INTERCEPTOR: Prefixes API calls with the
    // correct base URL from EnvConfig, so every
    // $http call to /api/... or api/... automatically
    // hits the right server per environment.
    // =============================================
    app.factory('apiUrlInterceptor', ['EnvConfig', '$q', '$injector', function(EnvConfig, $q, $injector) {
        // ── Circuit breaker ──────────────────────────────────────────────
        // Safety net against request storms: if the SAME GET endpoint fails
        // repeatedly in a short window (e.g. backend unreachable / cert rejected,
        // or an external script replaying requests), stop issuing it. Prevents the
        // browser-crashing flood seen when local-api is down. A success or the
        // cooldown window resets the counter so normal use is unaffected.
        var FAIL_LIMIT = 6;          // identical failures before tripping
        var COOLDOWN_MS = 10000;     // window after which a tripped endpoint is retried
        var failures = {};           // key -> { count, trippedAt }

        // ── Session-expiry gate ──────────────────────────────────────────
        // The answer to "is this user still authenticated?" is the first
        // authenticated API call that comes back 401. When that happens we run
        // a ONE-SHOT logout: clear credentials and redirect to /login exactly
        // once. While the gate is "expired", every further authenticated /api/
        // request is short-circuited (rejected before it leaves the browser),
        // which stops the storm of parallel 401s seen on a stale dashboard.
        // The gate is reset by AuthenticationService on a successful login
        // (via the shared 'authGate' service below).
        var authGate = $injector.get('authGate');

        function keyFor(config) {
            return (config.method || 'GET').toUpperCase() + ' ' + (config.url || '');
        }

        // Is this a protected (authenticated) call to our API? Login/auth
        // bootstrap endpoints are NOT protected — they must always be allowed
        // through, and a 401 from them (e.g. wrong password) must NOT be treated
        // as a session expiry. Works for both the relative '/api/...' form (in
        // the request stage, before prefixing) and the absolute prefixed form
        // (in the responseError stage, after prefixing).
        function isProtectedApiUrl(url) {
            if (!url || url.indexOf('/api/') === -1) { return false; }
            var unauthEndpoints = [
                '/api/v1/users/login',   // covers login, login0..3 + login_2fa
                '/api/v1/users/two_factor_help', // "Lost your phone?" on the 2-step code screen (pre-auth, C28)
                '/api/v1/users/logout',
                '/api/v1/users/reset_password',
                '/api/v1/webauthn/login', // passkey login_options / login_verify (pre-auth)
                '/api/v1/logbook_endorsement_confirm', // public endorsement confirm page
                '/api/v1/logbook_signup', // public free-logbook signup + invite landing
                '/api/v1/caa_form_confirm', // public CAA-form external signing page (token)
                '/api/v1/account_email_confirm', // public email confirm / cancel pages (token)
                '/api/v1/passenger_decline',    // public passenger "can't make it" page (token)
                '/api/v1/two_factor_reset_cancel', // public "STOP THIS RESET" page (token, C22)
                '/api/v1/flight_share/',        // public shared flight /f/:token (C30) — read, photos, invite adds
                '/api/v1/pub/v2/'               // Manage Club v2 build: every public v2 endpoint (pub/v2/{pkg}/…, own token checks)
            ];
            for (var i = 0; i < unauthEndpoints.length; i++) {
                if (url.indexOf(unauthEndpoints[i]) > -1) { return false; }
            }
            return true;
        }

        // Is anyone actually logged in? A 401 only means "your session expired"
        // when there WAS a session. A logged-out visitor on a public page (an
        // invitation / signup wizard) can reach a login-only endpoint — the
        // next-of-kin address lookup did — and that must stay a plain failed
        // call, never the "You've been logged out" freeze over their half-filled form.
        function hasSession() {
            var g = $injector.get('$rootScope').globals;
            return !!(g && g.currentUser && g.currentUser.id);
        }
        // ...and on a public page (signup / invitation wizards, public boards) a
        // 401 isn't a session expiry even with a stale login in the browser: the
        // page needs no session. The next authed page's own 401 freezes as usual.
        function onPublicPage() {
            var rs = $injector.get('$rootScope');
            return !!(rs.isPublicPath && rs.isPublicPath($injector.get('$location').path()));
        }

        // Run the one-shot logout. Uses $injector to avoid a circular
        // dependency ($http -> interceptor -> services that use $http).
        // Instead of bouncing straight to /login, FREEZE the app: clear the
        // credentials, then blur the whole screen under the logged-out
        // overlay (privacy on shared club machines) and hold every
        // navigation until whoever comes back acknowledges it. The overlay
        // button ($rootScope.sessionUnfreeze, defined in the run block)
        // clears the flag and routes to /login — and THAT navigation stores
        // the return URL as usual, so login brings them straight back here.
        function handleSessionExpired() {
            if (authGate.isExpired()) { return; }   // already handled — swallow
            authGate.markExpired();

            try { $injector.get('AuthenticationService').ClearCredentials(); } catch (e) {}

            var $location = $injector.get('$location');

            // Already on the login screen (e.g. a stale in-flight call raced
            // a manual logout) — nothing to hide, no freeze needed.
            if ($location.path() === '/login' || $location.path() === '/v2/login') { return; }

            console.log('Session expired — freezing the app until the user returns.');
            $injector.get('$rootScope').sessionFrozen = true;
        }

        return {
            request: function(config) {
                var url = config.url;

                // Normalise: treat 'api/v1/...' the same as '/api/v1/...'
                if (url.indexOf('api/') === 0) {
                    url = '/' + url;
                    config.url = url;
                }

                // Once the session is known-expired, refuse to issue further
                // authenticated API calls until the user logs back in. This is
                // what actually stops the 401 storm at the source.
                if (authGate.isExpired() && isProtectedApiUrl(url)) {
                    return $q.reject({
                        // Same body shape as the server's real 401, so anything
                        // that surfaces `data.message` downstream is recognised
                        // (and suppressed) by ToastService like the real one.
                        data: { success: false, fail: 'AUTHENTICATION',
                                error: 'You have been logged out, please login' },
                        status: 401,
                        config: config,
                        _sessionExpired: true,
                        statusText: 'Request blocked — session expired, awaiting re-login.'
                    });
                }

                // Only prefix requests that start with /api/
                if (url.indexOf('/api/') === 0) {
                    config.url = EnvConfig.getApiBaseUrl() + url;
                }

                // Block requests to an endpoint that has tripped the breaker,
                // until its cooldown elapses.
                var rec = failures[keyFor(config)];
                if (rec && rec.count >= FAIL_LIMIT) {
                    var since = (rec.trippedAt ? (new Date().getTime() - rec.trippedAt) : COOLDOWN_MS + 1);
                    if (since < COOLDOWN_MS) {
                        return $q.reject({
                            data: null,
                            status: -1,
                            config: config,
                            _circuitOpen: true,
                            statusText: 'Request blocked by client circuit breaker (endpoint failing repeatedly).'
                        });
                    }
                    // Cooldown elapsed — allow one probe through and reset.
                    delete failures[keyFor(config)];
                }

                return config;
            },
            response: function(response) {
                // Any success clears that endpoint's failure record.
                delete failures[keyFor(response.config || {})];
                return response;
            },
            responseError: function(rejection) {
                var cfg = rejection && rejection.config;

                // ── 401 = session no longer valid ──
                // The first authenticated 401 triggers the one-shot logout; any
                // others (in-flight when the session died) are swallowed here so
                // they don't each redirect. Our own pre-blocked rejections carry
                // _sessionExpired and skip straight through.
                if (rejection && rejection.status === 401 && !rejection._sessionExpired) {
                    var url = cfg && cfg.url ? cfg.url : '';
                    if (isProtectedApiUrl(url) && hasSession() && !onPublicPage()) {
                        handleSessionExpired();
                    }
                }

                // Don't double-count our own breaker / session rejections.
                if (cfg && !rejection._circuitOpen && !rejection._sessionExpired) {
                    var k = keyFor(cfg);
                    var rec = failures[k] || { count: 0, trippedAt: null };
                    rec.count++;
                    if (rec.count >= FAIL_LIMIT && !rec.trippedAt) {
                        rec.trippedAt = new Date().getTime();
                        console.warn('Circuit breaker tripped for ' + k + ' after ' + rec.count + ' failures — pausing for ' + (COOLDOWN_MS / 1000) + 's.');
                    }
                    failures[k] = rec;
                }
                return $q.reject(rejection);
            }
        };
    }]);

    // ── Shared auth gate ─────────────────────────────────────────────────
    // A tiny, dependency-free flag shared between the HTTP interceptor and
    // AuthenticationService. It records whether the current session has been
    // detected as expired (so the interceptor only logs out / redirects once,
    // and blocks further authed calls until re-login resets it).
    app.factory('authGate', function() {
        var expired = false;
        return {
            isExpired: function() { return expired; },
            markExpired: function() { expired = true; },
            reset: function() { expired = false; }
        };
    });

    app.config(['$httpProvider', function($httpProvider) {
        // writeGuardInterceptor must come FIRST: its request hook tags every
        // write before apiUrlInterceptor can refuse it, and its responseError
        // hook then runs last so a refused write still releases the pressed
        // button (see js/services/writeGuardService.js).
        $httpProvider.interceptors.push('writeGuardInterceptor');
        $httpProvider.interceptors.push('apiUrlInterceptor');
        // LAST: refuses an API write carrying an emoji (any character outside
        // the BMP) before it is sent and toasts which field — the database
        // can't store them (js/services/writeGuardService.js). Being last, a
        // blocked request never reaches the network or the circuit breaker.
        $httpProvider.interceptors.push('unsupportedCharactersInterceptor');
        // pushed last = its responseError runs FIRST: an error with an HTML / empty body becomes
        // {success:false, error, message} before any service sees it (js/services/writeGuardService.js)
        $httpProvider.interceptors.push('errorBodyInterceptor');
    }]);

    // Start all datepickers on Monday
    app.config(['uibDatepickerConfig', function(uibDatepickerConfig) {
        uibDatepickerConfig.startingDay = 1;
    }]);
 
    app.filter('yesNo', function () {
        return function (boolean) {
            return boolean ? 'Yes' : 'No';
        }
    });


 	//ROUTES
    config.$inject = ['flowFactoryProvider', '$stateProvider', '$urlRouterProvider', '$locationProvider', 'intlTelInputOptions', '$windowProvider'];
    function config(flowFactoryProvider, $stateProvider, $urlRouterProvider, $locationProvider, intlTelInputOptions, $windowProvider) {

    	// console.log("CONFIG");

        var $window = $windowProvider.$get();
        //$window.Stripe.setPublishableKey('pk_test_Vlf9V6WIIyjrBiJKVEfETqW8');

        //StripeProvider.setPublishableKey('pk_test_Ers4ZfdIMZ59ac4wKy6FDAH2');

        //phone number
         angular.extend(intlTelInputOptions, {
              // nationalMode: false,
              utilsScript: '/libs/js/phone_utils.js',
              // defaultCountry: 'auto',
              preferredCountries: ['gb'],
              autoFormat: true,
              autoPlaceholder: "polite"
            });


        $locationProvider.html5Mode(true); 

    	flowFactoryProvider.defaults = {
		    target: 'upload.php', // overridden per-directive via $root.uploadUrl / $root.uploadDocumentsUrl
		    permanentErrors: [404, 500, 501],
		    maxChunkRetries: 1,
		    chunkRetryInterval: 5000,
		    simultaneousUploads: 4,
            chunkSize: 1024*1024*1024,
            progressCallbacksInterval: 500,
            simultaneousUploads: 1,
            testChunks: true,
            // every chunk carries the API's login header, so upload_documents.php / upload.php can
            // require a login (backend-companion §1 item 13, 8 Nov). Read per request: the login
            // can change after this config runs.
            headers: function () {
                var inj = angular.element(document.body).injector();
                var auth = inj ? inj.get('$http').defaults.headers.common.Authorization : null;
                return auth ? { Authorization: auth } : {};
            }
		  };

		  flowFactoryProvider.on('catchAll', function (event) {
		    console.log('catchAll', arguments);
		  });


        $stateProvider
            .state('login', {
                url: '/login',
                templateUrl: 'views/login.html',
                controller: 'LoginController',
                controllerAs: 'vm'
            })

            // ── Display Pairing (public, no auth — must be before schedule_display) ──
            .state('display_pairing', {
                url: '/display/tv',
                templateUrl: 'views/display_pairing.html',
                controller: 'DisplayPairingController',
                controllerAs: 'vm'
            })

            // ── Schedule Display (public, no auth) ──
            .state('schedule_display', {
                url: '/display/:token',
                templateUrl: 'views/schedule_display.html',
                controller: 'ScheduleDisplayController',
                controllerAs: 'vm'
            })

            // ── Airfield Bookout — Public Pilot Form (no auth) ──
            .state('airfield_bookout_form', {
                url: '/bookout/:icao',
                templateUrl: 'views/airfield_bookout_form.html',
                controller: 'AirfieldBookoutFormController',
                controllerAs: 'vm'
            })

            // ── Airfield Bookout — Controller Display (no auth, token-based) ──
            .state('airfield_bookout_display', {
                url: '/bookout-display/:token',
                templateUrl: 'views/airfield_bookout_display.html',
                controller: 'AirfieldBookoutDisplayController',
                controllerAs: 'vm'
            })


            .state('password_reset', {
                url: '/password_reset',
                templateUrl: 'views/password_reset.html',
                controller: 'PasswordResetController',
                controllerAs: 'vm'
            })

            .state('password_reset2', {
                url: '/password_reset/:token',
                templateUrl: 'views/password_reset2.html',
                controller: 'PasswordResetController',
                controllerAs: 'vm'
            })



            .state('users', {
                url: '/users',
                controller: 'HomeController',
                templateUrl: 'views/list_users.html',
                controllerAs: 'vm'
            })

            .state('users.details', {
                url: '/users/:userId',
                controller: 'UsersController',
                templateUrl: 'views/edit_user.html',
                controllerAs: 'vm'
            })
 
            // (/register and /registration_success — the old self-serve account form —
            // were unlinked 2026-11-02: POST users was never public and the form had no
            // confirm-password field. Members arrive via club invitations, pilots via /free_logbook.)

            // ── FREE DIGITAL LOGBOOK — public growth funnel ──
            // Contracts: FRONTEND_LOGBOOK_SIGNUP_GUIDE.md /
            //            FRONTEND_LOGBOOK_ENDORSEMENTS_GUIDE.md §6.
            // All three are PUBLIC (also in publicStates + publicPages);
            // /endorsement_confirm/{token} and /logbook_invite/{token} are
            // baked into outgoing emails — the paths cannot change.
            .state('free_logbook', {
                url: '/free_logbook',
                controller: 'LogbookSignupController',
                templateUrl: 'views/public/free_logbook.html',
                controllerAs: 'vm',
                data: { screen: 'register' }
            })

            .state('logbook_invite', {
                url: '/logbook_invite/:token',
                controller: 'LogbookSignupController',
                templateUrl: 'views/public/logbook_invite.html',
                controllerAs: 'vm',
                data: { screen: 'invite' }
            })

            .state('endorsement_confirm', {
                url: '/endorsement_confirm/:token',
                controller: 'EndorsementConfirmController',
                templateUrl: 'views/public/endorsement_confirm.html',
                controllerAs: 'vm'
            })

            // ── CAA FORMS — external signing page ──
            // (FRONTEND_CAA_FORMS_GUIDE.md §5.) PUBLIC — the single-use token
            // is baked into outgoing emails, so the path can never change.
            // Also in publicStates + publicPages + the interceptor's
            // unauthEndpoints ('/api/v1/caa_form_confirm').
            .state('caa_form_confirm', {
                url: '/caa_form_confirm/:token',
                controller: 'CaaFormConfirmController',
                templateUrl: 'views/public/caa_form_confirm.html',
                controllerAs: 'vm'
            })

            // ── ACCOUNT EMAIL ADDRESSES — public confirm / cancel pages ──
            // (FRONTEND_ACCOUNT_EMAILS_GUIDE.md §2.3.) PUBLIC — both tokens
            // are baked into outgoing emails, so the paths can never change.
            // GET only shows a summary; the action is an explicit POST from
            // the page (mail scanners prefetch links). Also in publicStates +
            // publicPages + the interceptor's unauthEndpoints
            // ('/api/v1/account_email_confirm').
            .state('email_confirm', {           // link in the verification email
                url: '/email_confirm/:token',
                controller: 'EmailConfirmController',
                templateUrl: 'views/public/email_confirm.html',
                controllerAs: 'vm'
            })

            .state('passenger_decline', {       // passenger "can't make it" link (token, in invitation emails)
                url: '/passenger_decline/:token',
                controller: 'PassengerDeclineController',
                templateUrl: 'views/public/passenger_decline.html',
                controllerAs: 'vm'
            })

            .state('email_cancel', {            // "this wasn't me" / recovery veto link
                url: '/email_cancel/:token',
                controller: 'EmailCancelController',
                templateUrl: 'views/public/email_cancel.html',
                controllerAs: 'vm'
            })

            // C22 (9 Nov 2026): "STOP THIS RESET" — the link in the e-mail a member gets when a ToAviate administrator
            // asks to reset their two-factor. PUBLIC (token = the credential; baked into e-mails, path can never change).
            // GET shows, POST stops. Also in publicStates + publicPages + the interceptor's unauthEndpoints.
            .state('two_factor_reset_cancel', {
                url: '/two_factor_reset_cancel/:token',
                controller: 'TwoFactorResetCancelController',
                templateUrl: 'views/public/two_factor_reset_cancel.html',
                controllerAs: 'vm'
            })


            .state('registration_verification', {
                url: '/registration_verification/:userId/:token',
                controller: 'RegisterController',
                templateUrl: 'views/registration_verification.html',
                controllerAs: 'vm'
            })

            .state('dashboard', {
                url: '/dashboard',
                controller: 'DashboardController',
                templateUrl: 'views/dashboard.html',
                controllerAs: 'vm'
            })


            // ── FLIGHT REPLAY / DEBRIEF ──
            // Shared detail page reachable from My Logbook, the aircraft journey
            // log and student records. :flight_id is a plane_log_sheets.id.
            .state('dashboard.flight_replay', {
                // ?src=sd → a SkyDemon track behind a personal-logbook manual
                // entry (flight_id = manual entry id, fed by the SD track endpoint)
                url: '/flight_replay/:flight_id?src',
                controller: 'FlightReplayController',
                templateUrl: 'views/flight_replay.html',
                controllerAs: 'vm'
            })


            // ── MAINTENANCE ORGANISATION WORKSPACE ──
            .state('dashboard.maintenance', {
                url: '/maintenance',
                controller: 'DashboardMaintenanceController',
                templateUrl: 'views/maintenance/home.html',
                controllerAs: 'vm'
            })

            .state('dashboard.maintenance.fleet', {
                url: '/fleet',
                controller: 'MaintenanceFleetController',
                templateUrl: 'views/maintenance/fleet.html',
                controllerAs: 'vm'
            })

            // fleet.html has no <ui-view>, so this child used to render nowhere
            // ("Open" left the fleet list on screen). It takes over the workspace's
            // own ui-view (views/maintenance/home.html) instead, replacing the list.
            .state('dashboard.maintenance.fleet.aircraft', {
                url: '/aircraft/:plane_id',
                views: {
                    '@dashboard.maintenance': {
                        controller: 'MaintenanceFleetController',
                        templateUrl: 'views/maintenance/fleet.html',
                        controllerAs: 'vm'
                    }
                }
            })

            .state('dashboard.maintenance.members', {
                url: '/members',
                controller: 'MaintenanceMembersController',
                templateUrl: 'views/maintenance/members.html',
                controllerAs: 'vm'
            })

            .state('dashboard.maintenance.licences', {
                url: '/licences',
                controller: 'MaintenanceLicencesController',
                templateUrl: 'views/maintenance/licences.html',
                controllerAs: 'vm'
            })

            .state('dashboard.maintenance.settings', {
                url: '/settings',
                controller: 'MaintenanceSettingsController',
                templateUrl: 'views/maintenance/settings.html',
                controllerAs: 'vm'
            })

            // Fox trackers assigned to the org for fitting (tracker commerce §C2)
            .state('dashboard.maintenance.trackers', {
                url: '/trackers',
                controller: 'TrackerMaintenanceController',
                templateUrl: 'views/maintenance/trackers.html',
                controllerAs: 'vm'
            })





        // THIS IS THE CLUB DASHBOARD BIT :)

            //dashboardClubInstructorBookings
            // (dashboard.manage_instructor_bookings now lives in the Members hub — see below dashboard.manage_club)


            // No controller of its own (2026-11-07): manage_club.html has no
            // bindings, and a second DashboardController here (the parent
            // `dashboard` state already runs one) repeated its calls —
            // clubs/get_all_admin_for_user, bookings/user_bookings_today,
            // plane_log_sheets/incomplete — on every Manage Club screen.
            .state('dashboard.manage_club', {
                url: '/manage_club',
                templateUrl: 'views/manage_club.html'
            })

            // ── AREA HUBS (2026-11-10, batch 19 — step 2 of ops/plans/PROPOSAL_MANAGE_CLUB_STRUCTURE.md §5) ──
            // Four abstract parents — Ops (the front desk), Accounting, Admin,
            // Super-admin — sharing views/manageclub/area_hub.html + AreaHubController
            // (area bar, the area's tabs, the active tab's page row, nested ui-view).
            // EVERY Manage Club page below is re-parented into one of them with
            // `parent:` (names, URLs, templates, controllers unchanged; `url: ''`
            // here keeps the children's URLs where they were) and tagged
            // `data.area` (children inherit it) so step 4 can gate by area without
            // touching the states again. A page two areas use (Vouchers, Trackers,
            // Invoices, the Settings cards) lives under ONE hub; the other hubs link
            // to it from their tab / page rows. Still ONE access rule today: the
            // Manage Club guard in the run block, which walks `parent:` chains.
            // ui-router gotcha (as for members_hub): a child naming its hub via
            // `parent:` must be registered AFTER the hub — keep these four here.
            .state('dashboard.manage_club.ops_hub', {
                abstract: true,
                url: '',
                controller: 'AreaHubController',
                templateUrl: 'views/manageclub/area_hub.html',
                controllerAs: 'hub',
                data: { area: 'ops' }
            })
            .state('dashboard.manage_club.accounting_hub', {
                abstract: true,
                url: '',
                controller: 'AreaHubController',
                templateUrl: 'views/manageclub/area_hub.html',
                controllerAs: 'hub',
                data: { area: 'accounting' }
            })
            .state('dashboard.manage_club.admin_hub', {
                abstract: true,
                url: '',
                controller: 'AreaHubController',
                templateUrl: 'views/manageclub/area_hub.html',
                controllerAs: 'hub',
                data: { area: 'admin' }
            })
            .state('dashboard.manage_club.super_admin_hub', {
                abstract: true,
                url: '',
                controller: 'AreaHubController',
                templateUrl: 'views/manageclub/area_hub.html',
                controllerAs: 'hub',
                data: { area: 'super_admin' }
            })

            // ── MEMBERS HUB — one header + tab bar, four child screens ──
            // ui-router only queues a state whose DOTTED-name parent is missing, so a
            // child that names this hub via `parent:` must be registered AFTER it —
            // keep this block directly under dashboard.manage_club. Children keep their names, URLs, controllers and data; they are
            // re-parented with `parent:` so only the nested ui-view swaps
            // (no header/tab flicker, one stable page width).
            .state('dashboard.manage_club.members_hub', {
                parent: 'dashboard.manage_club.ops_hub',
                abstract: true,
                url: '',
                controller: 'MembersHubController',
                templateUrl: 'views/manageclub/members_hub.html',
                controllerAs: 'hub',
                data: { area: 'ops' }
            })

            // Lives in the Members hub (parent above) but keeps its historic
            // top-level URL via the absolute '^' prefix.
            .state('dashboard.manage_instructor_bookings', {
                parent: 'dashboard.manage_club.members_hub',
                url: '^/dashboard/manage_instructor_bookings',
                controller: 'DashboardClubInstructorBookings',
                templateUrl: 'views/manageclub/instructor_bookings.html',
                controllerAs: 'vm',
                data: {
                    action: "list",
                    hub: { title: 'Instructors', subtitle: 'Your instructors, their booking pages and qualifications', icon: 'fa-user-tie' }
                }
            })


            // ── TOAVIATE SUPER-ADMIN HUB (platform staff only) ──
            // One place for platform-wide tools. ToAviate staff only
            // ($rootScope.isToAviateStaff — the guard at the end of this file
            // waits for the server's answer on a refresh / deep link; the hub
            // controller bounces non-staff to /dashboard). The child tools
            // reuse their existing controllers + views (moved here from
            // dashboard.manage_club.*).

            .state('dashboard.super_admin', {
                url: '/super_admin',
                controller: 'DashboardSuperAdminController',
                templateUrl: 'views/super_admin.html',
                controllerAs: 'vm'
            })

            // FOX / IOT TRACKER MANAGEMENT
            .state('dashboard.super_admin.fox_trackers', {
                url: '/fox_trackers',
                controller: 'DashboardFoxTrackersController',
                templateUrl: 'views/manageclub/fox_trackers.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })

            .state('dashboard.super_admin.fox_tracker_detail', {
                url: '/fox_trackers/:tracker_id',
                controller: 'DashboardFoxTrackersController',
                templateUrl: 'views/manageclub/fox_tracker_detail.html',
                controllerAs: 'vm',
                data: {
                    action: 'detail'
                }
            })

            .state('dashboard.super_admin.fox_tracker_add', {
                // ?imei&ccid — pre-filled by the health board's unknown-device
                // "Register tracker" button
                url: '/fox_trackers_add?imei&ccid',
                controller: 'DashboardFoxTrackersController',
                templateUrl: 'views/manageclub/fox_tracker_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'add'
                }
            })

            // Tracker health board — registry vs transmitted identity,
            // fix-identity with backfill, unknown devices. ?tracker= scrolls
            // to + highlights that row.
            .state('dashboard.super_admin.fox_tracker_health', {
                url: '/fox_trackers_health?tracker',
                controller: 'FoxTrackerHealthController',
                templateUrl: 'views/manageclub/fox_tracker_health.html',
                controllerAs: 'vm'
            })

            // Unmatched flights worklist (deep-linkable: ?imei= from the
            // health board's badges, ?entry= from the admin alert emails —
            // that entry is highlighted, or noted as already matched).
            .state('dashboard.super_admin.fox_unmatched', {
                url: '/fox_unmatched?imei&club_id&entry',
                controller: 'FoxUnmatchedController',
                templateUrl: 'views/manageclub/fox_unmatched.html',
                controllerAs: 'vm'
            })

            // Track-data tools (FRONTEND_TRACK_DATA_GUIDE.md §4 / §4.1):
            // analysis + segments backfill, file inspect, mis-linked recording
            // scan / repair / undo / resolve / report. ?imei= prefills the scan
            // filter (the health board's flight-counter-reset badge links here).
            .state('dashboard.super_admin.fox_track_tools', {
                url: '/fox_track_tools?imei&pls',
                controller: 'FoxTrackToolsController',
                templateUrl: 'views/manageclub/fox_track_tools.html',
                controllerAs: 'vm'
            })

            // ── Email button-link aliases ──
            // The backend's "FLIGHT NOT ASSOCIATED" / "CCID MISMATCH" alert
            // emails link to {host} + these EXACT paths — absolute URLs ('^')
            // so they resolve regardless of the dashboard state prefix.
            .state('dashboard.super_admin.fox_tracker_health_email', {
                url: '^/trackers/health?tracker',
                controller: 'FoxTrackerHealthController',
                templateUrl: 'views/manageclub/fox_tracker_health.html',
                controllerAs: 'vm'
            })
            .state('dashboard.super_admin.fox_unmatched_email', {
                url: '^/trackers/unmatched?entry',
                controller: 'FoxUnmatchedController',
                templateUrl: 'views/manageclub/fox_unmatched.html',
                controllerAs: 'vm'
            })

            // TRACKER ↔ PLANE ASSIGNMENT
            .state('dashboard.super_admin.tracker_planes', {
                url: '/tracker_planes',
                controller: 'DashboardTrackerPlaneController',
                templateUrl: 'views/manageclub/tracker_planes.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })

            // ?club_id lets the fleet list / device registry hand over which club
            // the plane belongs to (a ToAviate admin isn't tied to one club);
            // ?assign=1 auto-opens the assign dialog for untracked aircraft.
            .state('dashboard.super_admin.tracker_plane_detail', {
                url: '/tracker_planes/:plane_id?club_id&assign',
                controller: 'DashboardTrackerPlaneController',
                templateUrl: 'views/manageclub/tracker_plane_detail.html',
                controllerAs: 'vm',
                data: {
                    action: 'detail'
                }
            })

            // AIRFIELD DATABASE — coverage, OurAirports imports, review queue,
            // and manual CRUD. One controller, dispatched on data.screen.
            .state('dashboard.super_admin.airfields', {
                url: '/airfields',
                controller: 'AirfieldAdminController',
                templateUrl: 'views/manageclub/airfields_overview.html',
                controllerAs: 'vm',
                data: {
                    screen: 'overview'
                }
            })

            .state('dashboard.super_admin.airfields_review', {
                url: '/airfields/review',
                controller: 'AirfieldAdminController',
                templateUrl: 'views/manageclub/airfields_review.html',
                controllerAs: 'vm',
                data: {
                    screen: 'review'
                }
            })

            .state('dashboard.super_admin.airfields_manage', {
                url: '/airfields/manage',
                controller: 'AirfieldAdminController',
                templateUrl: 'views/manageclub/airfields_manage.html',
                controllerAs: 'vm',
                data: {
                    screen: 'manage'
                }
            })

            // AIRFIELDHUB — ToAviate-staff half of the partner integration:
            // environments (which hold a key on THIS server), the mirrored
            // airfield directory, and dispatch queue health. All three are
            // server-wide, so they are not a club manager's business — the
            // per-club settings live at dashboard.manage_club.airfield_hub.
            .state('dashboard.super_admin.airfield_hub', {
                url: '/airfield_hub',
                controller: 'AirfieldHubAdminController',
                templateUrl: 'views/manageclub/airfield_hub_admin.html',
                controllerAs: 'vm'
            })

            // PLATFORM API KEYS — server-to-server keys for external
            // platforms (airshows.toaviate, …). One controller, dispatched
            // on data.screen. Create/edit/rotate happen in $uibModal.
            .state('dashboard.super_admin.platform_keys', {
                url: '/platform_keys',
                controller: 'PlatformKeysController',
                templateUrl: 'views/manageclub/platform_keys.html',
                controllerAs: 'vm',
                data: {
                    screen: 'list'
                }
            })

            .state('dashboard.super_admin.platform_key_detail', {
                url: '/platform_keys/:id',
                controller: 'PlatformKeysController',
                templateUrl: 'views/manageclub/platform_key_detail.html',
                controllerAs: 'vm',
                data: {
                    screen: 'detail'
                }
            })

            // DEFAULT COURSES — the ToAviate base-syllabus library
            // (FRONTEND_DEFAULT_COURSES_GUIDE.md). A default course is a
            // normal course with club_id 0; the *_edit/_lesson/_content
            // states below are club-0 ALIASES of the manage_club course
            // screens: same controllers + templates, with data.club0 telling
            // them to resolve club_id as 0 and navigate within this family.
            .state('dashboard.super_admin.default_courses', {
                url: '/default_courses',
                controller: 'DefaultCoursesController',
                templateUrl: 'views/manageclub/default_courses.html',
                controllerAs: 'vm'
            })

            .state('dashboard.super_admin.default_course_edit', {
                url: '/default_courses/edit/:course_id',
                controller: 'DashboardClubCourseController',
                templateUrl: 'views/manageclub/course_form.html',
                controllerAs: 'vm',
                data: { action: 'edit', club0: true }
            })

            .state('dashboard.super_admin.default_course_add_lesson', {
                url: '/default_courses/edit/:course_id/add_lesson',
                controller: 'DashboardClubLessonController',
                templateUrl: 'views/manageclub/lesson_form.html',
                controllerAs: 'vm',
                data: { action: 'add', club0: true }
            })

            .state('dashboard.super_admin.default_course_edit_lesson', {
                url: '/default_courses/edit/:course_id/edit_lesson/:lesson_id',
                controller: 'DashboardClubLessonController',
                templateUrl: 'views/manageclub/lesson_form.html',
                controllerAs: 'vm',
                data: { action: 'edit', club0: true }
            })

            .state('dashboard.super_admin.default_course_content', {
                url: '/default_courses/course_content/:attach_type/:attach_id?title',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/manage.html',
                controllerAs: 'vm',
                data: { screen: 'manage', club0: true }
            })

            .state('dashboard.super_admin.default_course_questionnaire_builder', {
                url: '/default_courses/questionnaire/:questionnaire_id/build',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/builder.html',
                controllerAs: 'vm',
                data: { screen: 'builder', club0: true }
            })

            // ACCOUNT SECURITY — per-club 2FA requirement toggle + lockout
            // reset (lost phone + lost recovery codes). Contract:
            // FRONTEND_TWO_FACTOR_GUIDE.md §4.
            .state('dashboard.super_admin.security', {
                url: '/security',
                controller: 'SuperAdminSecurityController',
                templateUrl: 'views/manageclub/super_admin_security.html',
                controllerAs: 'vm'
            })

            // MEMBERSHIP RENEWALS — automatic renewals run for every club; per-club
            // pause (ToAviate staff). Contract: backend BACKEND_MEMBERSHIP_RENEWALS_GUIDE.md §7.
            .state('dashboard.super_admin.renewals', {
                url: '/renewals',
                controller: 'SuperAdminRenewalsController',
                templateUrl: 'views/manageclub/super_admin_renewals.html',
                controllerAs: 'vm'
            })

            // AIRCRAFT AIRWORTHINESS — an aircraft's type (CofA / Permit to Fly), ToAviate staff
            // only, logged. Contract: backend BACKEND_AIRCRAFT_DOCUMENTS_ACCESS_GUIDE.md §10.7.
            .state('dashboard.super_admin.airworthiness', {
                url: '/airworthiness',
                controller: 'SuperAdminAirworthinessController',
                templateUrl: 'views/manageclub/super_admin_airworthiness.html',
                controllerAs: 'vm'
            })

            // CRON STATUS
            .state('dashboard.super_admin.cron_status', {
                url: '/cron_status',
                controller: 'CronStatusController',
                templateUrl: 'views/manageclub/cron_status.html',
                controllerAs: 'vm'
            })

            // EMAIL LOG — platform-wide (ToAviate staff). The club-scoped
            // variant is dashboard.manage_club.email_log; same controller/view,
            // data.scope picks the API base. FRONTEND_EMAIL_LOG_AND_PREFERENCES_GUIDE.md §3
            .state('dashboard.super_admin.emails', {
                url: '/emails',
                controller: 'EmailLogController',
                templateUrl: 'views/manageclub/email_log.html',
                controllerAs: 'vm',
                data: { scope: 'platform' }
            })

            // ── TRACKER COMMERCE (ToAviate admin) ──
            // One controller (TrackerAdminController) serves every screen,
            // dispatched by data.screen — same pattern as SMS.
            .state('dashboard.super_admin.tracker_commerce', {
                url: '/tracker_commerce',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/dashboard.html',
                controllerAs: 'vm',
                data: { screen: 'dashboard' }
            })
            .state('dashboard.super_admin.tracker_versions', {
                url: '/tracker_versions',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/versions.html',
                controllerAs: 'vm',
                data: { screen: 'versions' }
            })
            .state('dashboard.super_admin.tracker_version_detail', {
                url: '/tracker_versions/:id',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/version_detail.html',
                controllerAs: 'vm',
                data: { screen: 'version_detail' }
            })
            .state('dashboard.super_admin.tracker_orders', {
                url: '/tracker_orders',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/orders.html',
                controllerAs: 'vm',
                data: { screen: 'orders' }
            })
            // Email alias — order emails deep-link to /dashboard/toaviate_admin/tracker_orders
            .state('dashboard.super_admin.tracker_orders_email', {
                url: '^/dashboard/toaviate_admin/tracker_orders',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/orders.html',
                controllerAs: 'vm',
                data: { screen: 'orders' }
            })
            // Place an order on behalf of a club (distinct URL so it can't be
            // swallowed by the /tracker_orders/:id pattern below)
            .state('dashboard.super_admin.tracker_order_place', {
                url: '/tracker_orders_place',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/order_place.html',
                controllerAs: 'vm',
                data: { screen: 'order_place' }
            })
            .state('dashboard.super_admin.tracker_order_detail', {
                url: '/tracker_orders/:id',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/order_detail.html',
                controllerAs: 'vm',
                data: { screen: 'order_detail' }
            })
            .state('dashboard.super_admin.tracker_units', {
                url: '/tracker_units',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/units.html',
                controllerAs: 'vm',
                data: { screen: 'units' }
            })
            .state('dashboard.super_admin.tracker_invoices', {
                url: '/tracker_invoices',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/invoices.html',
                controllerAs: 'vm',
                data: { screen: 'invoices' }
            })
            // Payment errors dashboard — failed / requires_action / collecting /
            // stuck collections + webhook event errors on both rails
            .state('dashboard.super_admin.tracker_payment_errors', {
                url: '/tracker_payment_errors',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/payment_errors.html',
                controllerAs: 'vm',
                data: { screen: 'payment_errors' }
            })
            .state('dashboard.super_admin.tracker_returns', {
                url: '/tracker_returns',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/returns.html',
                controllerAs: 'vm',
                data: { screen: 'returns' }
            })
            // Email alias — RMA emails deep-link to /dashboard/toaviate_admin/tracker_returns
            .state('dashboard.super_admin.tracker_returns_email', {
                url: '^/dashboard/toaviate_admin/tracker_returns',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/returns.html',
                controllerAs: 'vm',
                data: { screen: 'returns' }
            })
            .state('dashboard.super_admin.tracker_return_detail', {
                url: '/tracker_returns/:id',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/return_detail.html',
                controllerAs: 'vm',
                data: { screen: 'return_detail' }
            })
            .state('dashboard.super_admin.tracker_audit', {
                url: '/tracker_audit',
                controller: 'TrackerAdminController',
                templateUrl: 'views/manageclub/trackers/admin/audit.html',
                controllerAs: 'vm',
                data: { screen: 'audit' }
            })

            // ── GOCARDLESS MONITOR (ToAviate admin, read-only) ──
            // Webhook health, deliveries, event outcomes and platform revenue.
            // One controller (GclMonitorController) serves the four tabs,
            // dispatched by data.screen — same pattern as tracker commerce.
            // Backend contract: FRONTEND_GCL_MONITOR_GUIDE.md.
            .state('dashboard.super_admin.gcl_monitor', {
                url: '/gcl_monitor',
                controller: 'GclMonitorController',
                templateUrl: 'views/manageclub/gcl_monitor/overview.html',
                controllerAs: 'vm',
                data: { screen: 'overview' }
            })
            // ?open= pins one delivery's detail (deep-linked from Overview's
            // needs-attention panel); ?source/?status pre-filter the list.
            .state('dashboard.super_admin.gcl_monitor_deliveries', {
                url: '/gcl_monitor/deliveries?source&status&open',
                controller: 'GclMonitorController',
                templateUrl: 'views/manageclub/gcl_monitor/deliveries.html',
                controllerAs: 'vm',
                data: { screen: 'deliveries' }
            })
            .state('dashboard.super_admin.gcl_monitor_events', {
                url: '/gcl_monitor/events?source&outcome',
                controller: 'GclMonitorController',
                templateUrl: 'views/manageclub/gcl_monitor/events.html',
                controllerAs: 'vm',
                data: { screen: 'events' }
            })

            // ── AIRCRAFT REGISTRY SYNC (ToAviate admin) ──
            // Refreshes the UK aircraft REFERENCE/autocomplete table from the
            // CAA G-INFO register. Never touches club fleet rows (planes) and
            // never deletes. One controller, dispatched by data.screen — same
            // pattern as the GoCardless monitor.
            // Backend contract: FRONTEND_AIRCRAFT_REGISTRY_SYNC_GUIDE.md.
            .state('dashboard.super_admin.aircraft_registry', {
                url: '/aircraft_registry',
                controller: 'AircraftRegistryController',
                templateUrl: 'views/manageclub/aircraft_registry/sync.html',
                controllerAs: 'vm',
                data: { screen: 'sync' }
            })
            .state('dashboard.super_admin.aircraft_registry_advisories', {
                url: '/aircraft_registry/advisories',
                controller: 'AircraftRegistryController',
                templateUrl: 'views/manageclub/aircraft_registry/advisories.html',
                controllerAs: 'vm',
                data: { screen: 'advisories' }
            })
            .state('dashboard.super_admin.aircraft_registry_history', {
                url: '/aircraft_registry/history',
                controller: 'AircraftRegistryController',
                templateUrl: 'views/manageclub/aircraft_registry/history.html',
                controllerAs: 'vm',
                data: { screen: 'history' }
            })
            // ── PLATFORM EARNINGS (ToAviate admin, read-only) ──
            // The money side, kept separate from the webhook-health monitor:
            // Earnings = Stripe + GoCardless fee drill-down with live/test
            // split (FRONTEND_PLATFORM_FEES_GUIDE.md); Revenue = monthly
            // platform fees + tracker invoices (FRONTEND_GCL_MONITOR_GUIDE §4).
            .state('dashboard.super_admin.platform_earnings', {
                url: '/platform_earnings',
                controller: 'PlatformEarningsController',
                templateUrl: 'views/manageclub/platform_earnings/earnings.html',
                controllerAs: 'vm',
                data: { screen: 'earnings' }
            })
            .state('dashboard.super_admin.platform_earnings_revenue', {
                url: '/platform_earnings/revenue',
                controller: 'PlatformEarningsController',
                templateUrl: 'views/manageclub/platform_earnings/revenue.html',
                controllerAs: 'vm',
                data: { screen: 'revenue' }
            })


            // FLYING INCOMPLETE

            .state('dashboard.manage_club.flying', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/flying',
                controller: 'DashboardClubFlyingController',
                templateUrl: 'views/manageclub/flying.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            // ALL FLIGHTS
            
            .state('dashboard.manage_club.flights', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/flights',
                controller: 'DashboardClubFlightsController',
                templateUrl: 'views/manageclub/flights.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            // SPLIT FLIGHTS TO REVIEW — split pairs whose recorded track shows
            // no landing between the legs (FRONTEND_TRACK_DATA_GUIDE.md §4.2)

            .state('dashboard.manage_club.split_review', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/flights/split_review',
                controller: 'SplitReviewController',
                templateUrl: 'views/manageclub/split_review.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            // CLUB ITEMS

            .state('dashboard.manage_club.receipts', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/receipts',
                controller: 'DashboardClubReceiptsController',
                templateUrl: 'views/manageclub/receipts.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })


            .state('dashboard.manage_club.receipt_approval', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/receipt_approval',
                controller: 'DashboardClubReceiptsApprovalController',
                templateUrl: 'views/manageclub/receipt_approval.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })


            // CLUB ITEMS

            .state('dashboard.manage_club.items', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/items',
                controller: 'DashboardClubItemsController',
                templateUrl: 'views/manageclub/items.html',
                controllerAs: 'vm',
                data: {
                    area: 'accounting',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_item', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/add_items',
                controller: 'DashboardClubItemsController',
                templateUrl: 'views/manageclub/item_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'accounting',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_item', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/edit_items/:item_id',
                controller: 'DashboardClubItemsController',
                templateUrl: 'views/manageclub/item_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'accounting',
                    action: 'edit'
                }
            })


            // CLUB SHOP ITEMS

            .state('dashboard.manage_club.shop_items', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/shop',
                controller: 'DashboardClubShopItemsController',
                templateUrl: 'views/manageclub/shop_items.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_shop_item', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/add_shop_item',
                controller: 'DashboardClubShopItemsController',
                templateUrl: 'views/manageclub/shop_item_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_shop_item', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/edit_shop_items/:item_id',
                controller: 'DashboardClubShopItemsController',
                templateUrl: 'views/manageclub/shop_item_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'edit'
                }
            })

            .state('dashboard.manage_club.the_shop', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/the_shop',
                controller: 'DashboardClubShopSaleController',
                templateUrl: 'views/manageclub/the_shop.html',
                controllerAs: 'vm',
                data: { area: 'ops' }
            })

            // Exam results admin — outstanding results, purchase history,
            // audit activity + per-course pricing (BACKEND_EXAM_SALES_GUIDE.md)
            .state('dashboard.manage_club.exam_results', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/exam_results?tab',
                controller: 'ExamResultsController',
                templateUrl: 'views/manageclub/exam_results.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })


            


            // INSTRUCTOR CHARGES

            .state('dashboard.manage_club.instructor_charges', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/instructor_charges',
                controller: 'DashboardClubInstructorChargesController',
                templateUrl: 'views/manageclub/instructor_charges.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.instructor_charges.add', {
                url: '/add',
                controller: 'DashboardClubInstructorChargesController',
                templateUrl: 'views/manageclub/instructor_charges_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.instructor_charges.edit', {
                url: '/edit/:id',
                controller: 'DashboardClubInstructorChargesController',
                templateUrl: 'views/manageclub/instructor_charges_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
            })



            // EXPERIENCES AVAILABLE

            .state('dashboard.manage_club.experiences', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/experiences',
                controller: 'DashboardClubExperiencesController',
                templateUrl: 'views/manageclub/experiences.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.experiences.add', {
                url: '/add',
                controller: 'DashboardClubExperiencesController',
                templateUrl: 'views/manageclub/experiences_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.experiences.edit', {
                url: '/edit/:id',
                controller: 'DashboardClubExperiencesController',
                templateUrl: 'views/manageclub/experiences_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
            })

            // EXPERIENCES AVAILABLE

            .state('dashboard.manage_club.experience_discounts', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/experience_discounts',
                controller: 'DashboardClubExperienceDiscountsController',
                templateUrl: 'views/manageclub/experience_discounts.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.experience_discounts.add', {
                url: '/add',
                controller: 'DashboardClubExperienceDiscountsController',
                templateUrl: 'views/manageclub/experience_discounts_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.experience_discounts.edit', {
                url: '/edit/:id',
                controller: 'DashboardClubExperienceDiscountsController',
                templateUrl: 'views/manageclub/experience_discounts_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
            })


            // VOUCHERS

            .state('dashboard.manage_club.vouchers', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/vouchers',
                controller: 'DashboardClubVouchersController',
                templateUrl: 'views/manageclub/vouchers.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.vouchers.add', {
                url: '/add',
                controller: 'DashboardClubVouchersAddController',
                templateUrl: 'views/manageclub/voucher_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.vouchers.edit', {
                url: '/edit/:id',
                controller: 'DashboardClubVouchersEditController',
                templateUrl: 'views/manageclub/voucher_form.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
            })




            //CLUB DOCUMENTS

            .state('dashboard.manage_club.documents', {
                parent: 'dashboard.manage_club.ops_hub',
            url: '/documents',
            templateUrl: 'views/manageclub/documents.html',
            controller: 'ClubDocumentsController',
            controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.documents.edit', {
                url: '/documents/:document_id',
                templateUrl: 'views/manageclub/document_form.html',
                controller: 'ClubDocumentsController',
                controllerAs: 'vm',
                    data: {
                        action: 'edit'
                    }
            })

            .state('dashboard.manage_club.documents.add', {
                url: '/add',
                templateUrl: 'views/manageclub/document_form.html',
                controller: 'ClubDocumentsController',
                controllerAs: 'vm',
                    data: {
                        action: 'add'
                    }
            })





            // PLANES

            .state('dashboard.manage_club.planes', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/planes',
                controller: 'DashboardClubPlanesController',
                templateUrl: 'views/manageclub/planes.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_plane', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/add_plane',
                controller: 'DashboardClubPlanesController',
                templateUrl: 'views/manageclub/plane_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_plane', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/edit_plane/:plane_id',
                controller: 'DashboardClubPlanesController',
                templateUrl: 'views/manageclub/plane_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'edit'
                }
            })



            // COURSES

            .state('dashboard.manage_club.courses', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/courses',
                controller: 'DashboardClubCourseController',
                templateUrl: 'views/manageclub/courses.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_course', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/add_course',
                controller: 'DashboardClubCourseController',
                templateUrl: 'views/manageclub/course_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_course', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/edit_course/:course_id',
                controller: 'DashboardClubCourseController',
                templateUrl: 'views/manageclub/course_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'edit'
                }
            })

            .state('dashboard.manage_club.add_lesson', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/edit_course/:course_id/add_lesson',
                controller: 'DashboardClubLessonController',
                templateUrl: 'views/manageclub/lesson_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_lesson', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/edit_course/:course_id/edit_lesson/:lesson_id',
                controller: 'DashboardClubLessonController',
                templateUrl: 'views/manageclub/lesson_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'edit'
                }
            })


            // ════════════════════════════════════════════════════
            // QUESTIONNAIRES & POST-MATERIAL (authoring + review)
            // attach_type/attach_id identify the course/lesson context.
            // ════════════════════════════════════════════════════
            // Manage a course's/lesson's questionnaires + materials (instructor/admin)
            .state('dashboard.manage_club.course_content', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/course_content/:attach_type/:attach_id?title',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/manage.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'manage'  },
            })
            // Questionnaire builder (author questions/options/links)
            .state('dashboard.manage_club.questionnaire_builder', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/questionnaire/:questionnaire_id/build',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/builder.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'builder'  },
            })
            // Review queue for a questionnaire
            .state('dashboard.manage_club.questionnaire_attempts', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/questionnaire/:questionnaire_id/attempts',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/attempts.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'attempts'  },
            })
            // Instructor: search a student → all their questionnaire attempts
            .state('dashboard.manage_user.student_questionnaires', {
                url: '/student_questionnaires?student_id',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/student.html',
                controllerAs: 'vm',
                data: { screen: 'student' }
            })
            // Review a single attempt (mark + notes + release)
            .state('dashboard.manage_club.questionnaire_review', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/questionnaire/attempt/:attempt_id/review',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/review.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'review'  },
            })
            // Material engagement / access report
            .state('dashboard.manage_club.material_access', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/material/:material_id/access',
                controller: 'CourseContentController',
                templateUrl: 'views/manageclub/course_content/access.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'access'  },
            })


            // SYLLABUSES / SYLLABI ? no idea...

            .state('dashboard.my_account.syllabus', {
                url: '/syllabus',
                controller: 'DashboardCourseSyllabusController',
                templateUrl: 'views/my_account/courses.html',
                controllerAs: 'vm',
                data: {
                    action: 'list_member'
                }
            })

            .state('dashboard.my_account.syllabus_view_course', {
                url: '/syllabus/:course_id',
                controller: 'DashboardCourseSyllabusViewController',
                templateUrl: 'views/my_account/course.html',
                controllerAs: 'vm',
                data: {
                    action: 'view'
                }
            })

            .state('dashboard.my_account.syllabus_view_lesson', {
                url: '/syllabus/course/:course_id/lesson/:lesson_id',
                templateUrl: 'views/my_account/lesson.html',
                controller: 'DashboardCourseSyllabusViewController',
                controllerAs: 'vm',
                data: {
                    action: 'view_lesson'
                }
            })


            // ════════════════════════════════════════════════════
            // STUDENT — questionnaires & post-material
            // ════════════════════════════════════════════════════
            // "Assigned to me" merged into the questionnaires hub. The old
            // /assigned URL still works — it just renders the same merged hub
            // (deep links / emails may point here).
            .state('dashboard.my_account.assigned', {
                url: '/assigned',
                templateUrl: 'views/my_account/questionnaires/mine.html',
                controller: 'StudentQuestionnaireController',
                controllerAs: 'vm',
                data: { screen: 'mine' }
            })
            // The student's questionnaire hub: instructor-assigned tasks on top,
            // full attempt history below.
            .state('dashboard.my_account.questionnaires', {
                url: '/questionnaires',
                templateUrl: 'views/my_account/questionnaires/mine.html',
                controller: 'StudentQuestionnaireController',
                controllerAs: 'vm',
                data: { screen: 'mine' }
            })
            // Complete/continue a questionnaire (optionally in a course/lesson context).
            .state('dashboard.my_account.questionnaire_take', {
                url: '/questionnaire/:questionnaire_id/take?attach_type&attach_id&timing&sitting',
                templateUrl: 'views/my_account/questionnaires/take.html',
                controller: 'StudentQuestionnaireController',
                controllerAs: 'vm',
                data: { screen: 'take' }
            })
            // View a completed/reviewed attempt (released score + instructor notes).
            .state('dashboard.my_account.questionnaire_result', {
                url: '/questionnaire/attempt/:attempt_id',
                templateUrl: 'views/my_account/questionnaires/result.html',
                controller: 'StudentQuestionnaireController',
                controllerAs: 'vm',
                data: { screen: 'result' }
            })
            // Read a post-lesson/course material (encrypted PDF, engagement tracked).
            .state('dashboard.my_account.material_view', {
                url: '/material/:material_id',
                templateUrl: 'views/my_account/questionnaires/material.html',
                controller: 'StudentQuestionnaireController',
                controllerAs: 'vm',
                data: { screen: 'material' }
            })



            // BRIEFING & DEBRIEFINGS...

            .state('dashboard.manage_user.briefing', {
                url: '/briefing',
                controller: 'DashboardInstructorBriefController',
                templateUrl: 'views/manageuser/briefing.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })

            .state('dashboard.manage_user.briefing_lesson', {
                url: '/briefing/:booking_id/lesson/:lesson_id/:club_id',
                controller: 'DashboardInstructorBriefController',
                templateUrl: 'views/manageuser/briefing_lesson.html',
                controllerAs: 'vm',
                data: {
                    action: 'view_lesson'
                }
            })

            // ?from=records_to_file | student_records — where a club admin
            // filing on an instructor's behalf came from; the save (and BACK)
            // return there instead of the instructor dashboard.
            .state('dashboard.manage_user.debriefing', {
                url: '/debriefing/:booking_id/:plane_log_sheet_id/:split_next_id/:split_booking_id?from',
                controller: 'DashboardInstructorBriefController',
                templateUrl: 'views/manageuser/debriefing.html',
                controllerAs: 'vm',
                data: {
                    action: 'debrief'
                },
                params: {
                    booking_id: null,
                    split_next_id: null,
                    split_booking_id: null,
                    plane_log_sheet_id: null,
                    from: null
                }
            })

            .state('dashboard.manage_user.debriefing_list', {
                url: '/debriefing_list',
                controller: 'DashboardInstructorBriefController',
                templateUrl: 'views/manageuser/debriefing_list.html',
                controllerAs: 'vm',
                data: {
                    action: 'debrief_list'
                }
            })

            // Pending logbook signatures — endorsement requests from pilots
            // (FRONTEND_LOGBOOK_ENDORSEMENTS_GUIDE.md §5).
            .state('dashboard.manage_user.pending_signatures', {
                url: '/pending_signatures',
                controller: 'EndorsementQueueController',
                templateUrl: 'views/manageuser/pending_signatures.html',
                controllerAs: 'vm'
            })

            // ── HOURS INSTRUCTED — dual instruction + supervised solos, by range ──
            .state('dashboard.manage_user.instructed_hours', {
                url: '/instructed_hours',
                controller: 'InstructedHoursController',
                templateUrl: 'views/manageuser/instructed_hours.html',
                controllerAs: 'vm'
            })

            // ── CAA FORMS — digital CAA paperwork ──
            // (FRONTEND_CAA_FORMS_GUIDE.md.) One controller serves every
            // screen, dispatched by data.screen (same pattern as SMS).
            // The HoT tab on the hub is gated PER CLUB by the backend:
            // caa_forms/hot_queue returning FORBIDDEN hides it.
            .state('dashboard.manage_user.caa_forms', {
                // Deep-linkable: club + tab live in the URL.
                url: '/caa_forms?club_id&tab',
                controller: 'CaaFormsController',
                templateUrl: 'views/manageuser/caa_forms/list.html',
                controllerAs: 'vm',
                data: { screen: 'list' }
            })

            .state('dashboard.manage_user.caa_forms_new', {
                url: '/caa_forms/new?club_id',
                controller: 'CaaFormsController',
                templateUrl: 'views/manageuser/caa_forms/new.html',
                controllerAs: 'vm',
                data: { screen: 'new' }
            })

            // Shared form page (draft editor + signing view). A direct child
            // of dashboard — applicants (plain members) open it from their
            // My Account queue too, so it must not live under manage_user.
            .state('dashboard.caa_form', {
                url: '/caa_form/:id',
                controller: 'CaaFormsController',
                templateUrl: 'views/manageuser/caa_forms/form.html',
                controllerAs: 'vm',
                data: { screen: 'form' }
            })

            // Member side — "CAA forms waiting for your signature".
            .state('dashboard.my_account.caa_forms', {
                url: '/caa_forms',
                controller: 'CaaFormsController',
                templateUrl: 'views/my_account/caa_forms.html',
                controllerAs: 'vm',
                data: { screen: 'member' }
            })

            .state('dashboard.manage_user.student_records', {
                // Deep-linkable: club/student/course selection lives in the URL so
                // refresh, back button and shared links land on the same record.
                // &flight=<plane_log_sheet_id> also opens that flight's record popup
                // (Hours Instructed → open the training record); consumed once.
                url: '/student_records?club_id&student_id&course_id&flight',
                controller: 'DashboardStudentRecordsController',
                templateUrl: 'views/manageuser/student_records.html',
                controllerAs: 'vm',
                // The controller mirrors its selection into the query string with a
                // notify:false $state.go. Without this, that swaps the state's locals
                // under a ui-view that never re-rendered; this ui-router re-renders on
                // the NEXT $viewContentLoading (mid-way through leaving), spawning an
                // orphan copy of the page whose late fetch rewrote the URL back here —
                // BACK / links out "did nothing". Query-only changes now keep the page.
                reloadOnSearch: false,
                data: {
                    action: 'student_records'
                }
            })

            .state('dashboard.my_account.training_records', {
                url: '/training_records',
                controller: 'DashboardStudentRecordsController',
                templateUrl: 'views/my_account/student_record.html',
                controllerAs: 'vm',
                data: {
                    action: 'student_record'
                }
            })




            // PACKAGES
            .state('dashboard.manage_club.package', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/packages',
                controller: 'DashboardClubPackagesController',
                templateUrl: 'views/manageclub/packages.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_package', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/add_package',
                controller: 'DashboardClubPackagesController',
                templateUrl: 'views/manageclub/packages_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_package', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/edit_package/:package_id',
                controller: 'DashboardClubPackagesController',
                templateUrl: 'views/manageclub/packages_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'edit'
                }
            })

            

            // MAINTENANCE

            .state('dashboard.manage_club.maintenance', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/maintenance',
                controller: 'DashboardClubMaintenanceController',
                templateUrl: 'views/manageclub/maintenance.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.maintenance.detail', {
                url: '/plane/:plane_id',
                controller: 'DashboardClubMaintenanceController',
                templateUrl: 'views/manageclub/maintenance_detail.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
            })


            .state('dashboard.manage_club.maintenance.detail.engine_logbook', {
                url: '/engine_logbook/:engine_id',
                controller: 'DashboardClubEngineLogbookController',
                templateUrl: 'views/manageclub/engine_logbook.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })

            

            .state('dashboard.manage_club.maintenance.detail.airframe_logbook', {
                url: '/airframe_logbook',
                controller: 'DashboardClubAirframeLogbookController',
                templateUrl: 'views/manageclub/airframe_logbook.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })


            .state('dashboard.manage_club.maintenance.detail.propeller_logbook', {
                url: '/propeller_logbook/:prop_id',
                controller: 'DashboardClubPropellerLogbookController',
                templateUrl: 'views/manageclub/propeller_logbook.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })








            //PAYMENTS & REFUNDS


            .state('dashboard.manage_club.payments', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/payments',
                controller: 'DashboardClubPaymentsController',
                templateUrl: 'views/manageclub/payments.html',
                controllerAs: 'vm',
                data: {
                    area: 'accounting',
                    action: 'list'
                }
            })


            //ALL INVOICES
            .state('dashboard.manage_club.invoices', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/invoices',
                templateUrl: 'views/manageclub/all_invoices.html',
                controller: 'DashboardClubInvoicesController',
                controllerAs: 'vm',
                data: { area: 'accounting' }
            })

            // .state('dashboard.manage_club.edit_payments', {
            //     url: '/edit_payments/:payment_id',
            //     controller: 'DashboardClubPaymentsController',
            //     templateUrl: 'views/manageclub/payments.html',
            //     controllerAs: 'vm',
            //     data: {
            //         action: 'edit'
            //     }
            // })





            // ACCOUNTING EXPORT

            .state('dashboard.manage_club.accounting_export', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/accounting_export',
                controller: 'DashboardAccountingExportController',
                templateUrl: 'views/manageclub/accounting_export.html',
                controllerAs: 'vm',
                data: { area: 'accounting' }
            })

            // CLUB STATISTICS

            .state('dashboard.manage_club.club_stats', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/club_stats',
                controller: 'DashboardClubStatsController',
                templateUrl: 'views/manageclub/club_stats.html',
                controllerAs: 'vm',
                data: {
                    area: 'accounting',
                    action: 'list'
                }
            })

            // (Fox/IOT trackers + tracker↔plane assignment moved to the
            //  dashboard.super_admin hub — see the TOAVIATE SUPER-ADMIN block.)

            // CLUB SETTINGS

            // TPC training-records import — run review (filters live in the
            // URL so fix-it queues are shareable/bookmarkable)
            .state('dashboard.manage_club.tpc_import_run', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/data_import/run/:run_id?status&action&issue&q&edited&page',
                controller: 'TpcImportRunController',
                templateUrl: 'views/manageclub/tpc_import_run.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })

            // Missing students queue — imported flights whose student could not
            // be matched by name (instructors may deep-link here from the
            // debrief list; the backend allows instructor membership)
            .state('dashboard.manage_club.missing_students', {
                parent: 'dashboard.manage_club.members_hub',
                url: '/missing_students',
                controller: 'MissingStudentsController',
                templateUrl: 'views/manageclub/missing_students.html',
                controllerAs: 'vm',
                data: {
                    hub: { title: 'Missing Students', subtitle: 'Imported flights whose student could not be matched by name — assign a member, create a temporary member, or dismiss', icon: 'fa-user-times' }
                }
            })

            // Records to file — club admins file student training records for
            // their own club's flights on the instructor's behalf (they show as
            // awaiting that instructor's confirmation). "File record" opens the
            // debrief state with from=records_to_file so a save returns here.
            // ?tab=awaiting opens the awaiting-confirmation tab.
            // Backend: BACKEND_ADMIN_STUDENT_RECORDS_GUIDE.md.
            .state('dashboard.manage_club.records_to_file', {
                parent: 'dashboard.manage_club.members_hub',
                url: '/records_to_file?tab',
                controller: 'RecordsToFileController',
                templateUrl: 'views/manageclub/records_to_file.html',
                controllerAs: 'vm',
                data: {
                    hub: { title: 'Records to File', subtitle: 'Flights that still need a student training record — file them on the instructor\'s behalf', icon: 'fa-file-signature' }
                }
            })

            // ?card=<id> (batch 19): the area hubs open a Settings card by its id
            // (scrolled to by AreaHubController); reloadOnSearch:false so hopping
            // between cards does not reload the page.
            .state('dashboard.manage_club.settings', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/settings?card',
                reloadOnSearch: false,
                controller: 'DashboardClubSettingsController',
                templateUrl: 'views/manageclub/settings.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: "list"
                }
            })

            .state('dashboard.manage_club.automations', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/settings/automations',
                controller: 'DashboardClubAutomationsController',
                templateUrl: 'views/manageclub/automations.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })

            // ── Out of Settings (2026-11-10, batch 18) ──
            // Schedule Display, Data Import, BookedScheduler Sync, the Voucher
            // Widget and the two Airfield pages were sections / cards of the
            // Settings page; each is a Manage Club section of its own now
            // (tiles in views/manage_club.html). Behaviour inside is unchanged.

            // SCHEDULE DISPLAY (clubhouse TV) — was an inline Settings section
            .state('dashboard.manage_club.schedule_display', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/schedule_display?pair_tv',     // ?pair_tv=472913 — the TV's pairing QR pre-fills the code (2026-11-11)
                reloadOnSearch: false,                // the page drops the param itself without re-entering the state
                controller: 'DashboardClubScheduleDisplayController',
                templateUrl: 'views/manageclub/schedule_display.html',
                controllerAs: 'vm',
                data: { area: 'ops' }
            })

            // DATA IMPORT — training-records workbook import + course reassign
            // (was an inline Settings section; run review below keeps its URL)
            .state('dashboard.manage_club.data_import', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/data_import',
                controller: 'DashboardClubDataImportController',
                templateUrl: 'views/manageclub/data_import.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })

            // VOUCHER WIDGET — a tab of the Vouchers hub (_vouchers_nav.html)
            .state('dashboard.manage_club.voucher_widget', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/voucher_widget',
                controller: 'DashboardClubVoucherWidgetController',
                templateUrl: 'views/manageclub/voucher_widget.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })

            // (Cron status moved to the dashboard.super_admin hub.)

            // BOOKEDSCHEDULER SYNC
            .state('dashboard.manage_club.bs_sync', {
                parent: 'dashboard.manage_club.super_admin_hub',
                url: '/bs_sync',
                controller: 'DashboardClubBsSyncController',
                templateUrl: 'views/manageclub/bs_sync.html',
                controllerAs: 'vm',
                data: { area: 'super_admin' }
            })

            // ── AIRFIELD INTEGRATION hub — Airfield Bookout · AirfieldHub ──
            // Two leaf states sharing one tab bar (_airfield_nav.html). Their
            // URLs moved under /airfield/ on 2026-11-10; the old ones are
            // redirect STATES (below) so bookmarks and e-mail links keep working.
            .state('dashboard.manage_club.airfield_bookout', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/airfield/bookout',
                controller: 'DashboardClubAirfieldBookoutController',
                templateUrl: 'views/manageclub/airfield_bookout.html',
                controllerAs: 'vm',
                data: { area: 'ops' }
            })

            // AIRFIELDHUB — per-club settings (managers): enable, environment,
            // rollout stage, aircraft registration link, PPR status.
            // The server-wide half (environments / directory / queue) is
            // ToAviate-staff only — see dashboard.super_admin.airfield_hub.
            .state('dashboard.manage_club.airfield_hub', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/airfield/airfield_hub',
                controller: 'AirfieldHubClubController',
                templateUrl: 'views/manageclub/airfield_hub_club.html',
                controllerAs: 'vm',
                data: { area: 'ops' }
            })

            // Old URLs of the two Airfield pages (and the bare hub URL) → redirect
            // states. Why not $urlRouterProvider.when: see the note above
            // $urlRouterProvider.otherwise. The $timeout lets the entering
            // transition finish before the next one starts (no "superseded" noise).
            .state('dashboard.manage_club.airfield_bookout_legacy', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/airfield_bookout',
                template: '',
                controller: ['$state', '$timeout', function ($state, $timeout) {
                    $timeout(function () { $state.go('dashboard.manage_club.airfield_bookout', {}, { location: 'replace' }); });
                }],
                data: { area: 'ops' }
            })
            .state('dashboard.manage_club.airfield_hub_legacy', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/airfield_hub',
                template: '',
                controller: ['$state', '$timeout', function ($state, $timeout) {
                    $timeout(function () { $state.go('dashboard.manage_club.airfield_hub', {}, { location: 'replace' }); });
                }],
                data: { area: 'ops' }
            })
            .state('dashboard.manage_club.airfield_index', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/airfield',
                template: '',
                controller: ['$state', '$timeout', function ($state, $timeout) {
                    $timeout(function () { $state.go('dashboard.manage_club.airfield_bookout', {}, { location: 'replace' }); });
                }],
                data: { area: 'ops' }
            })


            // ════════════════════════════════════════════════════
            // SAFETY MANAGEMENT SYSTEM (SMS) — admin / SMS staff
            // All share SmsController; the screen is chosen by data.screen.
            // ════════════════════════════════════════════════════
            .state('dashboard.manage_club.reminders', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/reminders',
                controller: 'ClubRemindersController',
                templateUrl: 'views/manageclub/reminders.html',
                controllerAs: 'vm',
                data: { area: 'admin' }
            })

            // EMAIL LOG — scoped to the admin's club (managers)
            .state('dashboard.manage_club.email_log', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/email_log',
                controller: 'EmailLogController',
                templateUrl: 'views/manageclub/email_log.html',
                controllerAs: 'vm',
                data: { area: 'admin', scope: 'club'  },
            })

            .state('dashboard.manage_club.sms', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/dashboard.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'dashboard'  },
            })
            .state('dashboard.manage_club.sms_hazards', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/hazards',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/hazards.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'hazards'  },
            })
            .state('dashboard.manage_club.sms_occurrences', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/occurrences',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/occurrences.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'occurrences'  },
            })
            .state('dashboard.manage_club.sms_risks', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/risks',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/risks.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'risks'  },
            })
            .state('dashboard.manage_club.sms_actions', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/actions',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/actions.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'actions'  },
            })
            .state('dashboard.manage_club.sms_audits', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/audits',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/audits.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'audits'  },
            })
            .state('dashboard.manage_club.sms_documents', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/documents',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/documents.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'documents'  },
            })
            .state('dashboard.manage_club.sms_meetings', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/meetings',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/meetings.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'meetings'  },
            })
            .state('dashboard.manage_club.sms_change', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/change',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/change.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'change'  },
            })
            .state('dashboard.manage_club.sms_instructors', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/instructors',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/instructors.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'instructors'  },
            })
            .state('dashboard.manage_club.sms_students', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/students',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/students.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'students'  },
            })
            .state('dashboard.manage_club.sms_erp', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/erp',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/erp.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'erp'  },
            })
            .state('dashboard.manage_club.sms_bulletins', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/bulletins',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/bulletins.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'bulletins'  },
            })
            .state('dashboard.manage_club.sms_settings', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/settings',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/settings.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'settings'  },
            })
            .state('dashboard.manage_club.sms_audit_view', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/sms/audit_view',
                controller: 'SmsController',
                templateUrl: 'views/manageclub/sms/audit_view.html',
                controllerAs: 'vm',
                data: { area: 'admin', screen: 'audit_view'  },
            })

            // ── TRACKER COMMERCE (club side) ──
            // One controller (TrackerClubController) serves every screen,
            // dispatched by data.screen — same pattern as SMS. The URLs match
            // the deep links the backend puts in its emails
            // (dashboard/manage_club/trackers/…).
            .state('dashboard.manage_club.trackers', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/trackers',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/units.html',
                controllerAs: 'vm',
                data: { area: 'ops', screen: 'units'  },
            })
            .state('dashboard.manage_club.trackers_shop', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/trackers/shop',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/shop.html',
                controllerAs: 'vm',
                data: { area: 'accounting', screen: 'shop'  },
            })
            .state('dashboard.manage_club.trackers_orders', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/trackers/orders',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/orders.html',
                controllerAs: 'vm',
                data: { area: 'accounting', screen: 'orders'  },
            })
            .state('dashboard.manage_club.trackers_order_detail', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/trackers/orders/:id',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/order_detail.html',
                controllerAs: 'vm',
                data: { area: 'accounting', screen: 'order_detail'  },
            })
            .state('dashboard.manage_club.trackers_billing', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/trackers/billing',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/billing.html',
                controllerAs: 'vm',
                data: { area: 'accounting', screen: 'billing'  },
            })
            // GoCardless redirect-flow return page (?redirect_flow_id=RE…)
            .state('dashboard.manage_club.trackers_dd_confirm', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/trackers/billing/dd_confirm',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/dd_confirm.html',
                controllerAs: 'vm',
                data: { area: 'accounting', screen: 'dd_confirm'  },
            })
            .state('dashboard.manage_club.trackers_unit_detail', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/trackers/units/:id',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/unit_detail.html',
                controllerAs: 'vm',
                data: { area: 'ops', screen: 'unit_detail'  },
            })
            .state('dashboard.manage_club.trackers_returns', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/trackers/returns',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/returns.html',
                controllerAs: 'vm',
                data: { area: 'ops', screen: 'returns'  },
            })
            .state('dashboard.manage_club.trackers_return_detail', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/trackers/returns/:id',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/return_detail.html',
                controllerAs: 'vm',
                data: { area: 'ops', screen: 'return_detail'  },
            })
            .state('dashboard.manage_club.trackers_activity', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/trackers/activity',
                controller: 'TrackerClubController',
                templateUrl: 'views/manageclub/trackers/activity.html',
                controllerAs: 'vm',
                data: { area: 'ops', screen: 'activity'  },
            })

            // CLUB PAYMENTS TO:::
            .state('dashboard.manage_club.payments_to', {
                parent: 'dashboard.manage_club.accounting_hub',
                url: '/bank_settings',
                controller: 'ClubPaymentsController',
                templateUrl: 'views/manageclub/payment_to.html',
                controllerAs: 'vm',
                data: { area: 'accounting' }
            })

            .state('dashboard.manage_club.stripe_rtn', {
                parent: 'dashboard.manage_club.super_admin_hub',
                url: '/settings/stripe_return/:stripe_id',
                controller: 'DashboardClubSettingsController',
                templateUrl: 'views/manageclub/settings_strip_return.html',
                controllerAs: 'vm',
                data: {
                    area: 'super_admin',
                    action: "stripe_return"
                }
            })

            .state('dashboard.manage_club.stripe_refresh', {
                parent: 'dashboard.manage_club.super_admin_hub',
                url: '/settings/stripe_refresh/:stripe_id',
                controller: 'DashboardClubSettingsController',
                templateUrl: 'views/manageclub/settings_strip_refresh.html',
                controllerAs: 'vm',
                data: {
                    area: 'super_admin',
                    action: "stripe_refresh"
                }
            })

            ///manage_club/settings/stripe_return/%s



            // MEMBERSHIPS

            .state('dashboard.manage_club.memberships', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/memberships',
                controller: 'DashboardClubMembershipsController',
                templateUrl: 'views/manageclub/memberships.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.add_membership', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/add_membership',
                controller: 'DashboardClubMembershipsController',
                templateUrl: 'views/manageclub/membership_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.edit_membership', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/edit_membership/:membership_id',
                controller: 'DashboardClubMembershipsController',
                templateUrl: 'views/manageclub/membership_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'edit'
                }
            })


            // MEMBERS 

            .state('dashboard.manage_club.members', {
                parent: 'dashboard.manage_club.members_hub',
                url: '/members',
                controller: 'DashboardClubMembersController',
                templateUrl: 'views/manageclub/members.html',
                controllerAs: 'vm',
                data: {
                    action: 'list',
                    hub: { title: 'Members', subtitle: 'Manage your club members', icon: 'fa-users' }
                }
            })

            .state('dashboard.manage_club.add_member', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/add_member',
                controller: 'DashboardClubMembersController',
                templateUrl: 'views/manageclub/member_invite.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'add'
                }
            })

            .state('dashboard.manage_club.import_members', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/import_members',
                controller: 'MemberImportController',
                templateUrl: 'views/manageclub/member_import.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'list'
                }
            })



            .state('dashboard.manage_club.edit_member', {
                parent: 'dashboard.manage_club.ops_hub',
                url: '/edit_member/:member_id',
                controller: 'DashboardClubMembersController',
                templateUrl: 'views/manageclub/member_form.html',
                controllerAs: 'vm',
                data: {
                    area: 'ops',
                    action: 'edit'
                }
            })


            .state('dashboard.manage_club.edit_member.check_documents', {
                url: '/check_documents/:document_type',
                controller: 'DashboardClubMembersDocumentController',
                templateUrl: 'views/manageclub/member_documents.html',
                controllerAs: 'vm',
                data: {
                    action: 'checks'
                }
            })



            .state('dashboard.manage_club.booking_slots', {
                parent: 'dashboard.manage_club.admin_hub',
                url: '/booking_slots',
                controller: 'BookingSlotsAdminController',
                templateUrl: 'views/manageclub/booking_slots.html',
                controllerAs: 'vm',
                data: {
                    area: 'admin',
                    action: 'list'
                }
            })

            .state('dashboard.manage_club.member_requests', {
                parent: 'dashboard.manage_club.members_hub',
                url: '/member_requests',
                controller: 'DashboardClubMemberRequestsController',
                templateUrl: 'views/manageclub/member_requests.html',
                controllerAs: 'vm',
                data: {
                    action: 'list',
                    hub: { title: 'Membership Requests', subtitle: 'Welcome new members to your organisation', icon: 'fa-user-plus' }
                }
            })





            // THIS IS THE USER DASHBOARD BIT :)

            .state('dashboard.manage_user', {
                url: '/manage_user',
                controller: 'DashboardController',
                templateUrl: 'views/manage_user.html',
                controllerAs: 'vm'
            })

            //MY SCHEDULE
            .state('dashboard.manage_user.my_schedule', {
                url: '/instructor/my_schedule',
                controller: 'ReviewBookingsController',
                templateUrl: 'views/manageuser/my_schedule.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })


            // PLANES

            .state('dashboard.manage_user.instructor_availability', {
                url: '/instructor/availability',
                controller: 'InstructorScheduleController',
                templateUrl: 'views/manageuser/instructor_schedule.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })


            .state('dashboard.manage_user.instructor_holidays', {
                url: '/instructor/holidays',
                controller: 'InstructorScheduleController',
                templateUrl: 'views/manageuser/instructor_schedule.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })


            .state('dashboard.manage_user.instructor_holidays_form', {
                url: '/instructor/holidays/add',
                controller: 'InstructorScheduleController',
                templateUrl: 'views/manageuser/instructor_schedule.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                }
            })


            .state('dashboard.bookings', {
                url: '/bookings',
                controller: 'BookingsController',
                templateUrl: 'views/bookings.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                },
                params: {
                    plane_id: null,
                    start: null,
                    duration: null
                }
            })

            .state('dashboard.bookings.add', {
                url: '/add',
                controller: 'BookingsController',
                templateUrl: 'views/bookings/make_booking.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                },
                params: {
                    plane_id: null,
                    start: null,
                    duration: null
                }
            })


            // Scheduler v2 — the new timeline / phone day view alongside v1
            // (CLAUDE.md "Scheduler v2"). ?date&days are mirrored into the URL with a
            // notify:false + location:'replace' $state.go, so reloadOnSearch must be
            // off (same orphan-view trap as student_records above).
            // ?view=list&range&ac&free = the List view (10 Dec 2026: aircraft availability; kept only while it is shown).
            .state('dashboard.scheduler_v2', {
                url: '/bookings_v2?date&days&view&range&ac&free',
                controller: 'SchedulerV2Controller',
                templateUrl: 'views/scheduler_v2.html',
                controllerAs: 'vm',
                reloadOnSearch: false,
                data: {
                    action: 'list'
                }
            })

            // Scheduler v2 booking panel (CLAUDE.md "Scheduler v2 booking panel"):
            // CHILD states so the scheduler behind stays mounted — they render into
            // <ui-view name="panel"> of views/scheduler_v2.html and inherit ?date&days.
            // Same Bookings2Controller + data.action as the v1 add/edit pages; data.v2
            // is what tells the controller to pre-select from the params, skip the
            // embedded calendar and return to the parent with an 'sv2:refresh' broadcast.
            // ?request_id&request_date = "Book" from the waiting-list panel: the form pre-fills from that
            // request and marks its day fulfilled on save (CLAUDE.md "Scheduler v2" → Waiting list).
            .state('dashboard.scheduler_v2.add', {
                url: '/new?plane_id&instructor_id&start&duration&request_id&request_date',
                views: {
                    'panel@dashboard.scheduler_v2': {
                        templateUrl: 'views/scheduler_v2/booking_add.html',
                        controller: 'Bookings2Controller',
                        controllerAs: 'vm'
                    }
                },
                data: {
                    action: 'list',
                    v2: true
                }
            })
            .state('dashboard.scheduler_v2.edit', {
                url: '/edit/:booking_id',
                views: {
                    'panel@dashboard.scheduler_v2': {
                        templateUrl: 'views/scheduler_v2/booking_edit.html',
                        controller: 'Bookings2Controller',
                        controllerAs: 'vm'
                    }
                },
                data: {
                    action: 'edit',
                    return_to: 'bookings',
                    v2: true
                }
            })


            .state('dashboard.slot_search', {
                url: '/find_a_slot',
                controller: 'SlotSearchController',
                templateUrl: 'views/bookings/slot_search.html',
                controllerAs: 'vm',
                data: {
                    action: 'search'
                }
            })


            .state('dashboard.add_booking', {
                url: '/add_booking',
                controller: 'Bookings2Controller',
                templateUrl: 'views/bookings/new_add_booking.html',
                controllerAs: 'vm',
                data: {
                    action: 'list'
                },
                params: {
                    plane_id: null,
                    start: null,
                    duration: null
                }
            })


            .state('dashboard.edit_booking', {
                url: '/edit_booking/:booking_id',
                controller: 'Bookings2Controller',
                templateUrl: 'views/bookings/new_edit_booking.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit',
                    return_to: 'bookings'
                },
                params: {
                    plane_id: null,
                    start: null,
                    duration: null
                }
            })

            .state('dashboard.edit_from_bookout', {
                url: '/edit_from_bookout/:booking_id',
                controller: 'Bookings2Controller',
                templateUrl: 'views/bookings/new_edit_booking.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit',
                    return_to: 'bookout'
                },
                params: {
                    plane_id: null,
                    start: null,
                    duration: null
                }
            })






            .state('dashboard.bookings.edit', {
                url: '/edit/:booking_id',
                controller: 'BookingsController',
                templateUrl: 'views/bookings/edit_booking.html',
                controllerAs: 'vm',
                data: {
                    action: 'edit',
                    return_to: 'bookings'
                }
            })

            // Old route kept as redirect - now handled by dashboard.edit_from_bookout
            // .state('dashboard.bookings.edit_from_bookout', { ... })

            //instructor_holidays



            // .state('/upload_images', {
            //     controller: 'UploadController',
            //     templateUrl: 'views/upload_images.html',
            //     controllerAs: 'vm'
            // })



        //MY ACCOUNT PAGES

        .state('dashboard.my_account', {
            url: '/my_account',
            templateUrl: 'views/my_account/home.html',
            controllerAs: 'vm',
            controller: 'MyAccountController'
        })

        .state('dashboard.my_account.upcoming_bookings', {
            url: '/upcoming_bookings',
            templateUrl: 'views/my_account/upcoming_bookings.html',
            controllerAs: 'vm',
            controller: 'UpcomingBookingsController'
        })

        .state('dashboard.my_account.booking_audit_trail', {
            url: '/booking_history/:booking_id',
            templateUrl: 'views/my_account/booking_audit_trail.html',
            controllerAs: 'vm',
            controller: 'BookingAuditTrailController'
        })

        .state('dashboard.my_account.manage', {
            url: '/manage',
            templateUrl: 'views/my_account/account.html',
            controllerAs: 'vm',
            controller: 'ManageAccountController'
        })

        // Invite a pilot — the free-logbook referral loop (all users).
        .state('dashboard.my_account.invite_pilot', {
            url: '/invite_pilot',
            templateUrl: 'views/my_account/invite_pilot.html',
            controllerAs: 'vm',
            controller: 'InvitePilotController'
        })

        // Two-factor authentication + passkeys. Also the enrolment page the
        // route guard pins users to when their club mandates 2FA
        // (two_factor_setup_required at login).
        .state('dashboard.my_account.security', {
            url: '/security',
            templateUrl: 'views/my_account/security.html',
            controllerAs: 'vm',
            controller: 'SecuritySettingsController'
        })


        // BOOKOUT PAGES

        .state('dashboard.my_account.bookout', {
            url: '/bookout',
            templateUrl: 'views/my_account/booking_out_form.html',
            controller: 'BookoutController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.bookout.edit', {
            url: '/bookout/:bookout_id',
            templateUrl: 'views/my_account/booking_out_form.html',
            controller: 'BookoutController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })

        .state('dashboard.my_account.bookout_with_booking', {
            url: '/bookout/:booking_id/:lesson_id',
            templateUrl: 'views/my_account/booking_out_form.html',
            controller: 'BookoutController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })

        .state('dashboard.my_account.booked_out', {
            url: '/booked_out/:booking_id',
            templateUrl: 'views/my_account/booked_out.html',
            controller: 'BookoutController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })

        .state('dashboard.my_account.book_in', {
            url: '/book_in/:id',
            templateUrl: 'views/my_account/booking_in_form.html',
            controller: 'BookinController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })


        .state('dashboard.my_account.finish_and_pay', {
            url: '/finish_and_pay/:id',
            templateUrl: 'views/my_account/finish_and_pay.html',
            controller: 'FinishAndPayController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })


        //LICENCES

        .state('dashboard.my_account.licence', {
            url: '/licence',
            templateUrl: 'views/my_account/licence.html',
            controller: 'ManageLicenceController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.licence.edit', {
            url: '/edit/:licence_id',
            templateUrl: 'views/my_account/licence_form.html',
            controller: 'ManageLicenceController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })

        .state('dashboard.my_account.licence.add', {
            url: '/add',
            templateUrl: 'views/my_account/licence_form.html',
            controller: 'ManageLicenceController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })



        //MEDICALS
        .state('dashboard.my_account.medical', {
            url: '/medical',
            templateUrl: 'views/my_account/medical.html',
            controller: 'ManageMedicalController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.medical.edit', {
            url: '/edit/:medical_id',
            templateUrl: 'views/my_account/medical_form.html',
            controller: 'ManageMedicalController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })

        .state('dashboard.my_account.medical.add', {
            url: '/add',
            templateUrl: 'views/my_account/medical_form.html',
            controller: 'ManageMedicalController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })




        //DIFFERENCES TRAINING
        .state('dashboard.my_account.differences', {
            url: '/differences',
            templateUrl: 'views/my_account/differences.html',
            controller: 'ManageDifferencesController',
            controllerAs: 'vm'
        })

        .state('dashboard.my_account.claim_a_flight', {
            url: '/claim_a_flight',
            templateUrl: 'views/my_account/claim_a_flight.html',
            controller: 'ClaimAFlightController',
            controllerAs: 'vm'
        })



        .state('dashboard.my_account.aircraft_status2', {
            url: '/aircraft_status/:registration',
            templateUrl: 'views/my_account/aircraft_status.html',
            controller: 'AircraftStatusController',
            controllerAs: 'vm'
        })

        .state('dashboard.my_account.aircraft_status', {
            url: '/aircraft_status',
            templateUrl: 'views/my_account/aircraft_status.html',
            controller: 'AircraftStatusController',
            controllerAs: 'vm'
        })

        .state('dashboard.my_account.aircraft_journey_log', {
            url: '/aircraft_journey_log/:plane_id',
            templateUrl: 'views/my_account/aircraft_journey_log.html',
            controller: 'AircraftJourneyLogsController',
            controllerAs: 'vm'
        })


        .state('dashboard.my_account.my_journey_log', {
            url: '/my_journey_log',
            templateUrl: 'views/my_account/my_journey_log.html',
            controller: 'MyJourneyLogsController',
            controllerAs: 'vm'
        })


        // ════════════════════════════════════════════════════
        // PERSONAL LOGBOOK (verified club hours + manual entries)
        // One controller; the screen is chosen by data.screen.
        // ════════════════════════════════════════════════════
        .state('dashboard.my_account.logbook', {
            url: '/logbook',
            templateUrl: 'views/my_account/logbook/logbook.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'list' }
        })
        .state('dashboard.my_account.logbook_add', {
            url: '/logbook/add',
            templateUrl: 'views/my_account/logbook/manual_form.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'add' }
        })
        .state('dashboard.my_account.logbook_edit', {
            url: '/logbook/edit/:entry_id',
            templateUrl: 'views/my_account/logbook/manual_form.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'edit' }
        })
        .state('dashboard.my_account.logbook_stats', {
            url: '/logbook/stats',
            templateUrl: 'views/my_account/logbook/stats.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'stats' }
        })
        .state('dashboard.my_account.logbook_import', {
            url: '/logbook/import',
            templateUrl: 'views/my_account/logbook/import.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'import' }
        })
        .state('dashboard.my_account.logbook_skydemon', {
            url: '/logbook/skydemon',
            templateUrl: 'views/my_account/logbook/skydemon.html',
            controller: 'PersonalLogbookController',
            controllerAs: 'vm',
            data: { screen: 'skydemon' }
        })

        //ALL CLUB / PLANE DOCUMENTS
        .state('dashboard.my_account.all_documents', {
            url: '/all_documents',
            templateUrl: 'views/my_account/all_documents.html',
            controller: 'AllDocumentsController',
            controllerAs: 'vm'
        })



         //ALL CLUB / PLANE DOCUMENTS
        .state('dashboard.my_account.all_prices', {
            url: '/price_list',
            templateUrl: 'views/my_account/all_prices.html',
            controller: 'AllDocumentsController',
            controllerAs: 'vm'
        })


        //ALL INVOICES
        .state('dashboard.my_account.invoices', {
            url: '/invoices',
            templateUrl: 'views/my_account/all_invoices.html',
            controller: 'AllInvoicesController',
            controllerAs: 'vm'
        })

        //ALL PAYMENTS
        .state('dashboard.my_account.payments', {
            url: '/payments',
            templateUrl: 'views/my_account/all_payments.html',
            controller: 'AllPaymentsController',
            controllerAs: 'vm'
        })


        //PROOF OF ID
        .state('dashboard.my_account.poid', {
            url: '/proof_of_id',
            templateUrl: 'views/my_account/poid.html',
            controller: 'ManagePoidController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.poid.edit', {
            url: '/edit/:poid_id',
            templateUrl: 'views/my_account/poid_form.html',
            controller: 'ManagePoidController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })

        .state('dashboard.my_account.poid.add', {
            url: '/add',
            templateUrl: 'views/my_account/poid_form.html',
            controller: 'ManagePoidController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })



        //PAYMENT METHODS STRIPY
        .state('dashboard.my_account.payment_methods', {
            // setup_intent / redirect_status / setup_intent_client_secret are
            // appended by Stripe when a redirect-based card setup returns here;
            // club_id scopes the page to one of the member's clubs.
            url: '/payment_methods?club_id&setup_intent&setup_intent_client_secret&redirect_status',
            templateUrl: 'views/my_account/payments.html',
            controller: 'ManagePaymentsController',
            controllerAs: 'vm',
            // the controller strips Stripe's return params off the URL after
            // finalising a card setup — don't re-instantiate when that happens
            reloadOnSearch: false,
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.payment_methods.add', {
            // club_id is inherited from the parent state's query params
            url: '/add',
            templateUrl: 'views/my_account/payments_form.html',
            controller: 'ManagePaymentsAddController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })


        .state('dashboard.my_account.memberships', {
            url: '/memberships',
            templateUrl: 'views/my_account/memberships.html',
            controller: 'ManageMyMembershipsController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.memberships.direct_debit', {
            url: '/direct-debit',
            templateUrl: 'views/my_account/memberships_direct_debit.html',
            controller: 'ManageMyMembershipsDirectDebitController',
            controllerAs: 'vm',
                data: {
                    action: 'direct_debit'
                }
        })

        .state('dashboard.my_account.memberships.add', {
            url: '/add',
            templateUrl: 'views/my_account/memberships_join.html',
            controller: 'ManageMyMembershipsController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })
        
        .state('dashboard.my_account.memberships.accept', {
            url: '/accept/:request_id',
            templateUrl: 'views/my_account/memberships_accept.html',
            controller: 'ManageMyMembershipsController',
            controllerAs: 'vm',
                data: {
                    action: 'accept'
                }
        })

        .state('dashboard.my_account.memberships.edit', {
            url: '/edit/:membership_id',
            templateUrl: 'views/my_account/memberships_edit.html',
            controller: 'ManageMyMembershipsController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })


        .state('dashboard.my_account.memberships.update_direct_debit', {
            url: '/edit/:membership_id/update_direct_debit',
            templateUrl: 'views/my_account/update_direct_debit.html',
            controller: 'UpdateMyMembershipDirectDebitController',
            controllerAs: 'vm',
                data: {
                    action: 'direct_debit2'
                }
        })


        //update_direct_debit



        //MY VOUCHERS
        .state('dashboard.my_account.my_vouchers', {
            url: '/my_vouchers',
            templateUrl: 'views/my_account/my_vouchers.html',
            controller: 'MyVouchersController',
            controllerAs: 'vm'
        })

        // Student's own ground-exam purchases, results & CAA certificates
        .state('dashboard.my_account.my_exams', {
            url: '/my_exams',
            templateUrl: 'views/my_account/my_exams.html',
            controller: 'MyExamsController',
            controllerAs: 'vm'
        })


        // ════════════════════════════════════════════════════
        // SAFETY (SMS) — member-facing
        // SmsMemberController; the screen is chosen by data.screen.
        // ════════════════════════════════════════════════════
        .state('dashboard.my_account.reminders', {
            url: '/reminders',
            templateUrl: 'views/my_account/reminders.html',
            controller: 'RemindersController',
            controllerAs: 'vm'
        })

        .state('dashboard.my_account.sms', {
            url: '/safety',
            templateUrl: 'views/my_account/sms/home.html',
            controller: 'SmsMemberController',
            controllerAs: 'vm',
            data: { screen: 'home' }
        })
        .state('dashboard.my_account.sms_report_hazard', {
            url: '/safety/report_hazard',
            templateUrl: 'views/my_account/sms/report_hazard.html',
            controller: 'SmsMemberController',
            controllerAs: 'vm',
            data: { screen: 'report_hazard' }
        })
        .state('dashboard.my_account.sms_report_occurrence', {
            url: '/safety/report_occurrence',
            templateUrl: 'views/my_account/sms/report_occurrence.html',
            controller: 'SmsMemberController',
            controllerAs: 'vm',
            data: { screen: 'report_occurrence' }
        })
        .state('dashboard.my_account.sms_acknowledgements', {
            url: '/safety/acknowledgements',
            templateUrl: 'views/my_account/sms/acknowledgements.html',
            controller: 'SmsMemberController',
            controllerAs: 'vm',
            data: { screen: 'acknowledgements' }
        })
        .state('dashboard.my_account.sms_bulletins', {
            url: '/safety/bulletins',
            templateUrl: 'views/my_account/sms/bulletins.html',
            controller: 'SmsMemberController',
            controllerAs: 'vm',
            data: { screen: 'bulletins' }
        })


        //NEXT OF KIN
        .state('dashboard.my_account.nok', {
            url: '/next_of_kin',
            templateUrl: 'views/my_account/nok.html',
            controller: 'ManageNokController',
            controllerAs: 'vm',
                data: {
                    action: 'list'
                }
        })

        .state('dashboard.my_account.nok.edit', {
            url: '/edit/:nok_id',
            templateUrl: 'views/my_account/nok_form.html',
            controller: 'ManageNokController',
            controllerAs: 'vm',
                data: {
                    action: 'edit'
                }
        })

        .state('dashboard.my_account.nok.add', {
            url: '/add',
            templateUrl: 'views/my_account/nok_form.html',
            controller: 'ManageNokController',
            controllerAs: 'vm',
                data: {
                    action: 'add'
                }
        })

        

        //CLUB SIGNUP FORM

        .state('signup_maintenance', {
            url: '/signup/maintenance',
            templateUrl: 'views/forms/maintenance_signup/form.html',
            controller: 'MaintenanceSignupController',
            controllerAs: 'vm'
        })

        .state('club_signup', {
            url: '/club_signup',
            templateUrl: 'views/forms/club_signup/form.html',
            controller: 'ClubSignupController',
            controllerAs: 'vm',
                data: {
                }
        })
         
        .state('club_signup.my_profile', {
            url: '/my_profile',
            templateUrl: 'views/forms/club_signup/form-profile.html'
        })
        
        .state('club_signup.my_club', {
            url: '/my_club',
            templateUrl: 'views/forms/club_signup/form-club.html'
        })

        .state('club_signup.terms', {
            url: '/terms',
            templateUrl: 'views/forms/club_signup/form-terms.html'
        })

        .state('club_signup.verify', {
            url: '/verify',
            templateUrl: 'views/forms/club_signup/form-verify.html'
        })
        
        // .state('club_signup.payment', {
        //     url: '/payment',
        //     templateUrl: 'views/forms/club_signup/form-payment.html'
        // })

        // .state('club_signup.payment_setup_confirmation', {
        //     url: '/payment_setup_confirmation',
        //     templateUrl: 'views/forms/club_signup/form-payment-confirmation.html'
        // })

        
        .state('club_signup2', {
            url: '/club_signup2',
            templateUrl: 'views/forms/club_signup_continued/form.html',
            controller: 'ClubSignupController',
            controllerAs: 'vm'
                
        })

        .state('club_signup2.verify', {
            url: '/verified/:token/:userId',
            templateUrl: 'views/forms/club_signup_continued/form-verified_email.html'
        })

        // .state('registration_verification', {
        //         url: '/registration_verification/:userId/:token',
        //         controller: 'RegisterController',
        //         templateUrl: 'views/registration_verification.html',
        //         controllerAs: 'vm'
        //     })

        // (club_signup2.payment — legacy terms page whose submit went to a nonexistent state — removed 2026-11-02)

        // GoCardless OAuth return (the redirect URL the backend registers for club signup AND for an
        // admin's reconnect): ClubSignupController posts {code, state} to go_card/setup. It was removed
        // with the legacy payment pages on 2026-11-02, which sent every GoCardless return to /login —
        // no club could connect or reconnect GoCardless (restored 2026-11-07).
        .state('club_signup2.payment_setup_confirmation', {
            url: '/payment_setup_confirmation',
            templateUrl: 'views/forms/club_signup_continued/form-payment-confirmation.html'
        })

        .state('club_signup2.complete', {
            url: '/complete',
            templateUrl: 'views/forms/club_signup_continued/form-complete.html'
        })
        



        // .state('club_signup3', {
        //     url: '/club_signup3',
        //     templateUrl: 'views/forms/club_signup_continued/form.html',
        //     controller: 'ClubSignupController',
        //     controllerAs: 'vm',
        //         data: {
        //         }
        // })

        // .state('club_signup2.verify', {
        //     url: '/verified',
        //     templateUrl: 'views/forms/club_signup_continued/form-verified_email.html'
        // })

        // .state('club_signup2.payment', {
        //     url: '/payment',
        //     templateUrl: 'views/forms/club_signup_continued/form-payment.html'
        // })
        
        // .state('club_signup2.payment_setup_confirmation', {
        //     url: '/payment_confirmation',
        //     templateUrl: 'views/forms/club_signup_continued/form-payment-confirmation.html'
        // })

        // .state('club_signup2.payment2', {
        //     url: '/card_payment_confirmation',
        //     templateUrl: 'views/forms/club_signup_continued/form-payment-stripe.html'
        // })

        // .state('club_signup2.payment_setup_confirmation2', {
        //     url: '/payment_confirmation',
        //     templateUrl: 'views/forms/club_signup_continued/form-payment-confirmation.html'
        // })



        //INVITE A USER
        .state('invitations', {
            url: '/invitations/:token',
            templateUrl: 'views/forms/invitation_signup/form.html',
            controller: 'InvitationsSignupController',
            controllerAs: 'vm'
        })

        
        .state('invitations.introduction', {
            url: '/introduction',
            templateUrl: 'views/forms/invitation_signup/form-introduction.html'
        })
        
        .state('invitations.your_details', {
            url: '/your_details',
            templateUrl: 'views/forms/invitation_signup/form-profile.html'
        })
        
        .state('invitations.next_of_kin', {
            url: '/next_of_kin',
            templateUrl: 'views/forms/invitation_signup/form-nok.html'
        })

        .state('invitations.your_club', {
            url: '/your_club',
            templateUrl: 'views/forms/invitation_signup/form-club.html'
        })

        .state('invitations.direct_debit', {
            url: '/direct_debit',
            templateUrl: 'views/forms/invitation_signup/form-direct-debit.html'
        })

        // (invitations.tnc — the old standalone terms page — was removed 2026-11-02:
        // linked from nowhere, and its submit created the account with no
        // payment method. Terms + payment live on invitations.your_club.)

        .state('invitations.verified', {
            url: '/verified',
            templateUrl: 'views/forms/invitation_signup/verified.html'
        })




        //USER SIGNUP FORM
        // UNLINKED (2026-07): this wizard was a non-functional demo (hard-coded
        // club list, submit was a no-op). Real member onboarding is either the
        // club invitation flow (/invitations/:token) or /register followed by
        // My Account → Memberships → JOIN CLUB. /user_signup now falls through
        // to the login redirect. Re-enable by uncommenting these states and
        // re-adding '/user_signup' to publicPages + 'user_signup' to publicStates.
        // NB: email verification links use /registration_verification/:userId/:token
        // (the 'registration_verification' state), NOT user_signup.verify_account.

        // .state('user_signup', {
        //     url: '/user_signup',
        //     templateUrl: 'views/forms/user_signup/form.html',
        //     controller: 'UserSignupController'
        // })

        // .state('user_signup.next_of_kin', {
        //     url: '/next_of_kin',
        //     templateUrl: 'views/forms/user_signup/form-nok.html'
        // })

        // .state('user_signup.your_club', {
        //     url: '/your_club',
        //     templateUrl: 'views/forms/user_signup/form-club.html'
        // })

        // .state('user_signup.your_club_confirmation', {
        //     url: '/your_club_confirmation',
        //     templateUrl: 'views/forms/user_signup/form-club-two.html'
        // })

        // .state('user_signup.your_membership', {
        //     url: '/your_membership',
        //     templateUrl: 'views/forms/user_signup/form-club-three.html'
        // })

        // .state('user_signup.your_details', {
        //     url: '/your_details',
        //     templateUrl: 'views/forms/user_signup/form-profile.html'
        // })

        // .state('user_signup.your_license_check', {
        //     url: '/license_check',
        //     templateUrl: 'views/forms/user_signup/form-license-check.html'
        // })

        // .state('user_signup.your_license', {
        //     url: '/license',
        //     templateUrl: 'views/forms/user_signup/form-license.html'
        // })

        // .state('user_signup.your_medical', {
        //     url: '/medical',
        //     templateUrl: 'views/forms/user_signup/form-medical.html'
        // })

        // .state('user_signup.tnc', {
        //     url: '/terms-and-conditions',
        //     templateUrl: 'views/forms/user_signup/form-tnc.html'
        // })

        // .state('user_signup.verify_account', {
        //     url: '/verify/:user_id?verify',
        //     templateUrl: 'views/forms/user_signup/verify.html'
        // })

        // .state('user_signup.verified', {
        //     url: '/verified',
        //     templateUrl: 'views/forms/user_signup/verified.html'
        // })



        //PASSENGER SIGNUP FORM
        .state('passenger_signup', {
            url: '/passenger_signup/:token',
            templateUrl: 'views/forms/passenger_signup/form.html',
            controller: 'PassengerSignupController'
        })
         
        .state('passenger_signup.check', {
            url: '/check',
            templateUrl: 'views/forms/passenger_signup/form-check.html'
        })

        // .state('passenger_signup.login', {
        //     url: '/login',
        //     templateUrl: 'views/forms/passenger_signup/form-login.html'
        // })

        .state('passenger_signup.your_profile', {
            url: '/my_profile',
            templateUrl: 'views/forms/passenger_signup/form-profile.html'
        })
        
        // .state('passenger_signup.guardian', {
        //     url: '/guardian',
        //     templateUrl: 'views/forms/passenger_signup/form-guardian.html'
        // })

        .state('passenger_signup.next_of_kin', {
            url: '/next_of_kin',
            templateUrl: 'views/forms/passenger_signup/form-nok.html'
        })

        // .state('passenger_signup.remember_me', {
        //     url: '/remember_me',
        //     templateUrl: 'views/forms/passenger_signup/form-remember-me.html'
        // })

        .state('passenger_signup.thank_you', {
            url: '/thank-you',
            templateUrl: 'views/forms/passenger_signup/thank-you.html'
        })

        .state('passenger_signup.tnc', {
            url: '/terms-and-conditions',
            templateUrl: 'views/forms/passenger_signup/form-tnc.html'
        })





        //passenger_signup_complete
        



        .state('passenger_signup_complete', {
            url: '/passenger_signup_complete/:token',
            templateUrl: 'views/forms/passenger_signup_complete/form.html',
            controller: 'PassengerSignupCompleteController'
        })
        .state('passenger_signup_complete.check', {
            url: '/check',
            templateUrl: 'views/forms/passenger_signup_complete/check.html'
        })
        .state('passenger_signup_complete.your_profile', {
            url: '/create',
            templateUrl: 'views/forms/passenger_signup_complete/form-profile.html'
        })
        .state('passenger_signup_complete.thank_you', {
            url: '/thank-you',
            templateUrl: 'views/forms/passenger_signup_complete/thank_you.html'
        });

        // Moved Manage Club URLs are redirected by the *_legacy states above, NOT
        // by $urlRouterProvider.when: the Manage Club guard preventDefaults the
        // first state change of a page load (it waits for the server copy of the
        // user), and ui-router then resets the URL to the one it started from —
        // which re-fires a .when rule, and so on until $rootScope:infdig (seen
        // 2026-11-10). A redirect state is a normal transition, so the guard's
        // one-time wait and the redirect happen in order.

        $urlRouterProvider.otherwise('/login');

    }
    

    //CreateGalleryController

    //flow bits
    // flowFactoryProvider.defaults = {
    //     target: '/upload',
    //     permanentErrors:[404, 500, 501]
    // };
    // // You can also set default events:
    // flowFactoryProvider.on('catchAll', function (event) {
    //   //not sure?
    // });
    // Can be used with different implementations of Flow.js
    // flowFactoryProvider.factory = fustyFlowFactory;
  


    /**
     * AngularJS default filter with the following expression:
     * "person in people | filter: {name: $select.search, age: $select.search}"
     * performs a AND between 'name: $select.search' and 'age: $select.search'.
     * We want to perform a OR.
     */
    app.filter('propsFilter', function() {
      return function(items, props) {


        var out = [];

        var alpha = "";

        if (angular.isArray(items)) {
          var keys = Object.keys(props);
            
          items.forEach(function(item) {
            var itemMatches = false;
            for (var i = 0; i < keys.length; i++) {
              var prop = keys[i];
              if(props[prop] && item[prop]){
                  var text = props[prop].toLowerCase();
                  if (item[prop].toString().toLowerCase().indexOf(text) !== -1) {
                    itemMatches = true;
                    break;
                  }
                  // console.log("TEZT:", text);
                  // //potential catch here?
                  // if(text && text.length == 0){
                  //     console.log("nothing");
                  // }
                  // if(text && text.length > 0){
                  //     console.log("TEXT", text);
                  //     alpha = text;
                  // }
              }

            }

            if (itemMatches) {
              out.push(item);
            }
          });
        } else {
          // Let the output be the input untouched
          out = items;
        }



        //if no matches - return all options?
        // if(out && out.length == 0){
        //     out = items;
        // }

        // if(out.length == 0){
        //     // console.log("OUT --> ", props.length);
        //     var xo = 0;
        //     var keys = Object.keys(props);
        //     console.log("KEY LENGTH", keys.length);
        //     for (var i = 0; i < keys.length; i++) {
        //         var pop = keys[i];
        //         console.log("POP", pop);
        //         console.log("POP", props[pop]);
        //         if(props[keys[i]] == ""){
        //             console.log("t is blank", keys[i]);
        //             xo++;
        //         }
        //     }
        //     if(xo == keys.length){
        //         console.log("LOAD ALL");
        //     }
        // }
        

        return out;
      };
    });


     app.filter('propsFilterA', function() {
      return function(items, props) {


        var out = [];

        var alpha = "";

        if (angular.isArray(items)) {
          var keys = Object.keys(props);
            
          items.forEach(function(item) {
            var itemMatches = false;
            for (var i = 0; i < keys.length; i++) {
              var prop = keys[i];
              if(props[prop] && item[prop]){
                  var text = props[prop].toString().toLowerCase();
                  if (item[prop].toString().toLowerCase().indexOf(text) !== -1) {
                    itemMatches = true;
                    break;
                  }
                  // console.log("TEZT:", text);
                  // //potential catch here?
                  // if(text && text.length == 0){
                  //     console.log("nothing");
                  // }
                  // if(text && text.length > 0){
                  //     console.log("TEXT", text);
                  //     alpha = text;
                  // }
              }

            }

            if (itemMatches) {
              out.push(item);
            }
          });
        } else {
          // Let the output be the input untouched
          out = items;
        }



        //if no matches - return all options?
        if(out && out.length == 0){
            out = items;
        }

        // if(out.length == 0){
        //     // console.log("OUT --> ", props.length);
        //     var xo = 0;
        //     var keys = Object.keys(props);
        //     console.log("KEY LENGTH", keys.length);
        //     for (var i = 0; i < keys.length; i++) {
        //         var pop = keys[i];
        //         console.log("POP", pop);
        //         console.log("POP", props[pop]);
        //         if(props[keys[i]] == ""){
        //             console.log("t is blank", keys[i]);
        //             xo++;
        //         }
        //     }
        //     if(xo == keys.length){
        //         console.log("LOAD ALL");
        //     }
        // }
        

        return out;
      };
    });



 	
 	//RUN INJECT
    run.$inject = ['$rootScope', '$location', '$cookieStore', '$http', 'EnvConfig', '$state', '$uibModalStack', 'TwoFactorService', '$injector'];
    function run($rootScope, $location, $cookieStore, $http, EnvConfig, $state, $uibModalStack, TwoFactorService, $injector) {
        // the boot splash in index.html (the runway drawn inline, shown while the scripts downloaded): it stays until the FIRST
        // view has rendered (on a slow network the first template fetch is still ahead of us here), with a 15 s fallback
        (function () {
            var b = document.getElementById('ta-boot');
            if (!b) { return; }
            var off = null, done = false;
            function bootDone() {
                if (done) { return; }
                done = true;
                if (off) { off(); }
                b.className += ' ta-boot-done';
                setTimeout(function () { if (b.parentNode) { b.parentNode.removeChild(b); } }, 300);
            }
            off = $rootScope.$on('$viewContentLoaded', bootDone);
            setTimeout(bootDone, 15000);
        })();

        // keep user logged in after page refresh

        //console.log("RUNNING");

        // ── Api-Key on EVERY boot ──
        // $http defaults reset on each hard page load, and historically the
        // key was only set inside AuthenticationService's constructor (plus
        // hard-coded copies in the signup controllers) — so a fresh load of
        // any public page that doesn't happen to instantiate those (logbook
        // invite/signup, endorsement confirm, CAA form confirm) fired its
        // API calls with no Api-Key and got "No APP KEY provided … access
        // DENIED". Setting it here, before any route activates, covers every
        // page unconditionally.
        $http.defaults.headers.common['Api-Key'] = EnvConfig.getApiKey();

        // ── ToAviate platform staff ──
        // Single source of truth for gating the super-admin hub and its tools.
        // ToAviate staff = the account's flag (users.toaviate_staff), which the
        // server sends with the access read (GET users/{id}/access) and
        // AuthenticationService keeps as currentUser.access.toaviate_staff.
        // Not the e-mail address (every imported member has an @toaviate.com
        // placeholder) and not a role in any club (2026-11-11). Exposed on
        // $rootScope so any template can call isToAviateStaff() via prototype
        // inheritance. The backend remains authoritative for each tool.
        $rootScope.isToAviateStaff = function() {
            var u = $rootScope.globals && $rootScope.globals.currentUser;
            return !!(u && u.access && u.access.toaviate_staff === true);
        };

        // ── Session-expired freeze ──
        // The HTTP interceptor sets $rootScope.sessionFrozen on the first 401
        // instead of redirecting; the overlay in index.html blurs the screen
        // and calls this to acknowledge. Clear the flag BEFORE navigating so
        // the $locationChangeStart guard lets the login navigation through
        // (which also stores the return URL, as with any → /login hop).
        // ── A visiting examiner's browser (29 Nov 2026, Fable 5.2 end to end) ──
        // js/v2/examiner marks the browser (localStorage toaviate_exm_device) when an examiner-only account signs in with a code
        // or a link, or uses its pages. Signed out there, a skill-test page — or a CAA form link from their e-mails — goes to the
        // examiner sign-in (/examiner: an e-mailed code; they have no password), never /login; the page is kept for 30 minutes
        // (toaviate_exm_return) and opened after the sign-in. Sign out and the logged-out overlay use the same rule.
        var EXM_PATHS = /^\/dashboard\/(v2\/skill_tests(\/\d+(\/(result|form))?)?|caa_form\/\d+|v2\/caa_form\/\d+)$/;
        $rootScope.exmDevice = function() {
            var o = null;
            try { o = JSON.parse(localStorage.getItem('toaviate_exm_device') || 'null'); } catch (e) { o = null; }
            return !!(o && +o.uid > 0 && +o.at > Date.now() - 400 * 86400000);
        };
        $rootScope.exmSendToSignIn = function(url) {
            url = String(url || '');
            var path = url.split('?')[0];
            if (!$rootScope.exmDevice() || !EXM_PATHS.test(path)) { return false; }
            var m = /caa_form\/(\d+)$/.exec(path), back = m ? '/dashboard/v2/skill_tests?form=' + m[1] : url;
            // m: the page as a MEMBER opens it — on a shared computer the link may be a student's or the Head of Training's, and the
            // examiner sign-in's "sign in with their password" hands it to the members' sign-in (toaviate_return_url) (Fable 5.2, 29 Nov 2026)
            try { localStorage.setItem('toaviate_exm_return', JSON.stringify({ p: back, m: path, exp: Date.now() + 30 * 60000 })); } catch (e) {}
            $location.url('/examiner');
            return true;
        };

        $rootScope.sessionUnfreeze = function() {
            $rootScope.sessionFrozen = false;
            try { $uibModalStack.dismissAll(); } catch (e) {}   // no stale modals left over on the login screen
            if ($rootScope.exmSendToSignIn($location.url())) { return; }   // a visiting examiner signs in again with a code
            $location.path('/login');
        };

        // ── Idle privacy blur ──
        // After IDLE_BLUR_MS without any user activity, hide the screen
        // behind the same blur overlay (privacy on shared club machines) —
        // WITHOUT logging anything out. When someone comes back and clicks
        // through, a cheap authenticated probe decides what happens next:
        //   · session still valid  → just unblur and carry on;
        //   · session timed out    → the probe's 401 trips the interceptor's
        //     one-shot logout, sessionFrozen takes over, and the logged-out
        //     overlay (+ its navigation guard) replaces this one.
        // The window override exists for tests and per-deploy tuning.
        var IDLE_BLUR_MS = window.TOAVIATE_IDLE_BLUR_MS || (5 * 60 * 1000);
        var idleTimer = null;
        var lastArm = 0;

        // Kiosk screens: public, unattended-by-design displays that sit open all
        // day in a clubhouse or tower for students and instructors to walk up to.
        // They show nothing private, so the privacy blur is pure obstruction —
        // exempt them even if someone happens to be logged in on that machine.
        var idleExemptStates = ['airfield_bookout_form', 'airfield_bookout_display', 'schedule_display', 'display_pairing'];   // + the TV's pairing screen (11 Nov 2026)
        // Manage Club v2 (lead, 20 Nov 2026): the v2 twins of the tower board / pilot form, the desk screen handed over to a
        // customer, and the voucher pages a customer fills in on a club iPad that is signed in as staff
        idleExemptStates.push('airfield_bookout_form_v2', 'airfield_bookout_display_v2', 'mc_voucher_kiosk',
            'voucher_claim', 'voucher_claim_code', 'voucher_parent', 'voucher_desk');

        function isIdleExemptState() {
            return $state.current && idleExemptStates.indexOf($state.current.name) > -1;
        }

        function armIdleTimer() {
            if (idleTimer) { clearTimeout(idleTimer); }
            idleTimer = setTimeout(function () {
                var u = $rootScope.globals && $rootScope.globals.currentUser;
                // Only authenticated screens carry anything worth hiding.
                if (!u || !u.id || $rootScope.sessionFrozen || $rootScope.idleBlurred) { return; }
                // Re-check on fire, not just on arm: the user may have landed on
                // (or left) a kiosk screen since this timer was started. Keep the
                // timer alive so leaving a kiosk page re-protects the app.
                if (isIdleExemptState()) { armIdleTimer(); return; }
                $rootScope.idleBlurred = true;
                $rootScope.$applyAsync();
            }, IDLE_BLUR_MS);
        }

        function onActivity() {
            // Once blurred (or logged out), activity must NOT auto-dismiss —
            // waking goes through idleWake()'s session probe.
            if ($rootScope.idleBlurred || $rootScope.sessionFrozen) { return; }
            var now = new Date().getTime();
            if (now - lastArm < 1000) { return; }   // throttle mousemove spam
            lastArm = now;
            armIdleTimer();
        }

        var activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
        for (var ae = 0; ae < activityEvents.length; ae++) {
            document.addEventListener(activityEvents[ae], onActivity, true);
        }
        armIdleTimer();

        $rootScope.idleWake = function() {
            if ($rootScope.idleChecking) { return; }
            $rootScope.idleChecking = true;
            TwoFactorService.GetStatus().then(function () {
                $rootScope.idleChecking = false;
                // A 401 probe already flipped sessionFrozen via the
                // interceptor — the logged-out overlay takes over. Any other
                // outcome (success, or backend unreachable): don't trap the
                // user behind a best-effort privacy screen — unblur.
                $rootScope.idleBlurred = false;
                if (!$rootScope.sessionFrozen) { armIdleTimer(); }
            });
        };

        // ── Safe back navigation ──
        // Track the previous ui-router state so we can avoid going back to login/public pages.
        var previousStateName = null;
        var previousStateParams = null;
        var publicStates = ['login', 'gallery', 'disabled', 'club_signup', 'passenger_signup', 'schedule_display', 'display_pairing', 'airfield_bookout_form', 'airfield_bookout_display', 'password_reset', 'password_reset2', 'registration_verification', 'free_logbook', 'logbook_invite', 'endorsement_confirm', 'caa_form_confirm', 'email_confirm', 'email_cancel', 'passenger_decline', 'two_factor_reset_cancel', 'flight_share',
            'login_v2', 'password_reset_v2', 'password_reset2_v2',   // the v2 sign-in pages (js/v2/login/login.js)
            // Manage Club v2 build (19 Nov 2026): the public v2 pages its packages register (js/v2/caa_form, js/v2/mc_airfield,
            // js/v2/voucher_public) — also in publicPages below
            'caa_form_confirm_v2', 'airfield_bookout_form_v2', 'airfield_bookout_display_v2',
            'voucher_claim', 'voucher_claim_code', 'voucher_parent', 'voucher_desk',
            // 28 Nov 2026 build (mockups/v2-build/b28/CONTRACT.md §6, §7.3-3): a visiting examiner's sign-in (js/v2/examiner) —
            // also in publicPages below
            'examiner_signin'];

        $rootScope.$on('$stateChangeSuccess', function(event, toState, toParams, fromState, fromParams) {
            if (fromState && fromState.name) {
                previousStateName = fromState.name;
                previousStateParams = fromParams;
                // Read-only copy for pages with more than one way in (student
                // records, the CAA form…) to work out where BACK should go.
                // Null when arriving from a public page. Registered on
                // $rootScope, so it is set before the new view's controller runs.
                $rootScope.previousState = (!isPublicStateName(fromState.name))
                    ? { name: fromState.name, params: angular.copy(fromParams) || {} }
                    : null;
            }
        });

        // Moving to another page starts at the top (owner, 11 Nov 2026: scrolled down the Scheduler, "My Account" in the
        // header kept the scroll and looked odd). The "page" of a state is the state itself, or — for a PANEL (a child that
        // renders into a NAMED view of an ancestor, e.g. 'panel@dashboard.scheduler_v2', so the page behind stays mounted)
        // — the page it opens over. Kept: the same state with new params (the page decides, e.g. the scheduler's date),
        // opening / closing / switching panels over the same page, and any state with data.keepScroll.
        function isPanelState(state) {
            if (!state || !state.views) { return false; }
            for (var key in state.views) {
                if (state.views.hasOwnProperty(key) && key.indexOf('@') > 0) { return true; }
            }
            return false;
        }
        function pageOf(name) {
            var st = $state.get(name);
            while (st && isPanelState(st) && st.name.lastIndexOf('.') > 0) {
                st = $state.get(st.name.slice(0, st.name.lastIndexOf('.')));
            }
            return st ? st.name : name;
        }
        $rootScope.$on('$stateChangeSuccess', function(event, toState, toParams, fromState) {
            if (!fromState || !fromState.name || toState.name === fromState.name) { return; }
            if (toState.data && toState.data.keepScroll) { return; }
            if (pageOf(toState.name) === pageOf(fromState.name)) { return; }
            window.setTimeout(function() { window.scrollTo(0, 0); }, 0);
        });

        // True when the user arrived at the current page from state `name`.
        $rootScope.cameFrom = function(name) {
            return !!($rootScope.previousState && $rootScope.previousState.name === name);
        };

        // Signup wizards have child states (invitations.your_club, club_signup.terms…):
        // match them by prefix too.
        var publicStatePrefixes = ['invitations', 'club_signup', 'club_signup2', 'passenger_signup', 'passenger_signup_complete', 'signup_maintenance'];
        function isPublicStateName(name) {
            if (!name) { return false; }
            if (publicStates.indexOf(name) > -1) { return true; }
            for (var i = 0; i < publicStatePrefixes.length; i++) {
                if (name === publicStatePrefixes[i] || name.indexOf(publicStatePrefixes[i] + '.') === 0) { return true; }
            }
            return false;
        }

        $rootScope.safeBack = function() {
            if (previousStateName && !isPublicStateName(previousStateName)) {
                $state.go(previousStateName, previousStateParams);
            } else {
                $state.go('dashboard');
            }
        };

        // Upload URLs — point to the API server so the PHP upload scripts
        // run on the backend where the file system is accessible.
        // ng-flow's flowCtrl looks up these overrides by the original target string.
        $rootScope.uploadTargetOverrides = {
            '/upload_documents.php': EnvConfig.getApiBaseUrl() + '/upload_documents.php',
            '/upload.php': EnvConfig.getApiBaseUrl() + '/upload.php',
            'upload.php': EnvConfig.getApiBaseUrl() + '/upload.php'
        };
        $rootScope.uploadDocumentsUrl = EnvConfig.getApiBaseUrl() + '/upload_documents.php';
        $rootScope.uploadUrl = EnvConfig.getApiBaseUrl() + '/upload.php';

        // The SLIM login copy (AuthenticationService.PersistGlobals): identity,
        // session, role arrays, the admin club's id/title. The rest comes back
        // from AuthenticationService.Rehydrate() (DashboardController, and the
        // Manage Club guard below, which waits for it).
        $rootScope.globals = $cookieStore.get('globals') || {};
        if ($rootScope.globals.currentUser) {
            $http.defaults.headers.common['Authorization'] = 'Basic ' + $rootScope.globals.currentUser.authdata; // jshint ignore:line
           try{
            $http.defaults.headers.common["Session"] = $cookieStore.get('session');
        } catch(e){
            console.log("failed to get the session again.. no idea why.")
        }
        }
 
        // Pre-auth pages a logged-out user must reach (login, all signup/invite
        // wizards, password reset, email verification, public displays/boards).
        // Matched as exact path OR prefix (path === entry || path startsWith entry + '/').
        // NB: nested authed routes like /dashboard/my_account/bookout are NOT
        // matched by '/bookout' here because the guard requires the prefix at
        // index 0 (they start with /dashboard).
        var publicPages = [
            '/login', '/gallery', '/disabled',
            '/v2/login', '/v2/password_reset',   // the v2 sign-in pages (js/v2/login/login.js)
            '/password_reset', '/registration_verification',
            '/display',
            '/club_signup',                 // club signup wizard
            '/club_signup2',                // club signup, post email-verification (token)
            // '/user_signup' removed — dead demo wizard, states unlinked (see route block)
            '/passenger_signup',            // passenger invitation (token)
            '/passenger_signup_complete',   // returning passenger post-signup (token)
            '/invitations',                 // member invitation / BS-import conversion (token)
            '/signup/maintenance',          // maintenance organisation signup
            '/bookout',                     // public airfield book-out form (/bookout/:icao)
            '/bookout-display',             // public airfield board (token)
            '/free_logbook',                // free digital logbook signup
            '/logbook_invite',              // invite-a-pilot landing (token, in emails)
            '/endorsement_confirm',         // endorsement confirmation (token, in emails)
            '/caa_form_confirm',            // CAA form external signing (token, in emails)
            '/email_confirm',               // account email confirmation (token, in emails)
            '/email_cancel',                // account email recovery veto (token, in emails)
            '/passenger_decline',           // passenger "can't make it" (token, in invitation emails)
            '/two_factor_reset_cancel',     // stop a staff two-factor reset (token, in emails — C22)
            '/f',                           // shared flight replay (token, C30 — state flight_share in js/v2/replay/replay.js)
            // Manage Club v2 build (19 Nov 2026) — the public v2 pages (publicStates above)
            '/v2/caa_form_confirm',         // CAA form external signing, v2 (token, caa_form_confirm_v2)
            '/v2/bookout',                  // public airfield book-out form, v2 (/v2/bookout/:icao)
            '/v2/bookout-display',          // public airfield tower board, v2 (token)
            '/voucher',                     // voucher claim page (/voucher, /voucher/:code — the printed voucher's QR)
            '/voucher_parent',              // a parent / guardian confirms for an under-18 (token, e-mailed)
            '/voucher_desk',                // the one-time desk code scanned at the club (token, 15 minutes)
            '/examiner'                     // a visiting examiner signs in with an e-mailed code (28 Nov 2026 build; examiner_signin)
        ];
        // Shared with the HTTP interceptor: a 401 on a public page is never a
        // session expiry (the page needs no session), so it must not freeze it.
        $rootScope.isPublicPath = function (path) {
            path = path || '';
            for (var i = 0; i < publicPages.length; i++) {
                if (path === publicPages[i] || path.indexOf(publicPages[i] + '/') === 0) { return true; }
            }
            return false;
        };

        $rootScope.$on('$locationChangeStart', function (event, next, current) {
            // ── Session-expired freeze ──
            // While the logged-out overlay is up, hold the app perfectly
            // still: swallow every navigation — including the services' own
            // 401 → /login redirects — until the user acknowledges via the
            // overlay button (sessionUnfreeze clears the flag first, so its
            // own /login navigation passes this check).
            if ($rootScope.sessionFrozen) {
                event.preventDefault();
                return;
            }

            // redirect to login page if not logged in and trying to access a restricted page
            //console.log($location.path());
            var restrictedPage = $.inArray($location.path(), ['/login', '/gallery', '/disabled', '/club_signup', '/user_signup', '/passenger_signup']) === -1;

            //check if display page
            if($location.path().indexOf("/display/") > -1){
                restrictedPage = false;
            }

            //check again... if contains gallery:::
            if($location.path().indexOf("/user_signup") > -1){
                restrictedPage = true;
            }

            //check again... if contains gallery:::
            if($location.path().indexOf("/club_signup") > -1){
                restrictedPage = false;
            }

            //check again... if contains gallery:::
            if($location.path().indexOf("/passenger_signup") > -1){
                restrictedPage = false;
            }

            // Save the current path as a return destination when being redirected to /login
            // (auto-logout due to session timeout, 401, etc.). Manual logouts clear this separately.
            var navigatingToLogin = $location.path() === '/login';
            if (navigatingToLogin && current) {
                // Extract the path portion from the full current URL
                var parser = document.createElement('a');
                parser.href = current;
                var previousPath = parser.pathname;
                // Check that the page we're leaving isn't a public page
                var isPublicOrigin = false;
                for (var p = 0; p < publicPages.length; p++) {
                    if (previousPath === publicPages[p] || previousPath.indexOf(publicPages[p] + '/') === 0) {
                        isPublicOrigin = true;
                        break;
                    }
                }
                if (!isPublicOrigin && previousPath && previousPath !== '/') {
                    try { localStorage.setItem('toaviate_return_url', previousPath); } catch(e) {}
                }
            }

            console.log(restrictedPage);

            // ── Auth redirect for logged-out users ──
            // Decide using the FULL public-pages list (the same one used above for
            // the return-url logic) rather than the narrower `restrictedPage` list,
            // so genuinely public pages (/password_reset, /display, /registration_*,
            // etc.) are never bounced to login.
            var currentPath = $location.path();
            var isPublicPage = false;
            for (var pp = 0; pp < publicPages.length; pp++) {
                if (currentPath === publicPages[pp] || currentPath.indexOf(publicPages[pp] + '/') === 0) {
                    isPublicPage = true;
                    break;
                }
            }

            var loggedIn = $rootScope.globals.currentUser && $rootScope.globals.currentUser.id;

            if (!isPublicPage && !loggedIn && !navigatingToLogin) {
                // Cancel the disallowed navigation and send the user to login.
                // - navigatingToLogin guard above means we never redirect /login -> /login.
                // - preventDefault() stops the URL from ever resolving the protected
                //   page, so this handler won't re-fire for it (no double redirect).
                // - 401s from services also send users to /login, which is public, so
                //   this guard won't bounce again from there — no redirect loop.
                event.preventDefault();
                if (!$rootScope.exmSendToSignIn($location.url())) { $location.path('/login'); }   // a visiting examiner's browser → /examiner
            } else {
                // need to expand on this with regards to access control
                // $rootScope.globals.currentUser.access_level;
            }

            // ── 2FA enrolment lock (soft enforcement) ──
            // login2 returned two_factor_setup_required: the club mandates 2FA
            // and this user has neither TOTP nor a passkey. The session is
            // valid, but keep them pinned to the Security enrolment page until
            // they finish. The flag is set by loginController and cleared by
            // SecuritySettingsController once a second factor exists. The
            // backend re-asserts the flag at every login, so this is UX only —
            // clearing localStorage just defers the wizard to the next login.
            if (loggedIn && currentPath.indexOf('/dashboard') === 0) {
                var twoFactorSetupFor = null;
                try { twoFactorSetupFor = localStorage.getItem('toaviate_2fa_setup_required'); } catch(e) {}
                // the v2 design's Security page (js/v2/security) is allowed too; the
                // design router moves the v1 path to it while the v2 switch is on
                var securityPaths = ['/dashboard/my_account/security', '/dashboard/v2/my_account/security'];
                if (twoFactorSetupFor &&
                    String($rootScope.globals.currentUser.id) === twoFactorSetupFor &&
                    securityPaths.indexOf(currentPath) === -1) {
                    event.preventDefault();
                    $location.path(securityPaths[0]);
                    return;
                }

                // A visiting examiner (28 Nov 2026 build, CONTRACT §7.3-3): access.examiner_only = no live membership
                // anywhere and a live visiting club_examiners row. Their only place in the app is their skill tests, so any
                // other /dashboard path goes there. UX only: the server gates every read (skill_tests/v2/* through
                // SkillTestAccess; Manage Club refuses them NOT_A_MEMBER). The pages are js/v2/examiner's (dashboard.v2.skill_tests*).
                var cuAccess = $rootScope.globals.currentUser.access || {};
                if (cuAccess.examiner_only === true && currentPath.indexOf('/dashboard/v2/skill_tests') !== 0) {
                    event.preventDefault();
                    // a CAA form link (their "Form completed" e-mail) opens that test's form page (29 Nov 2026, Fable 5.2)
                    var exmForm = /^\/dashboard\/(v2\/)?caa_form\/(\d+)$/.exec(currentPath);
                    if (exmForm) { $location.url('/dashboard/v2/skill_tests?form=' + exmForm[2]); } else { $location.path('/dashboard/v2/skill_tests'); }
                    return;
                }

                // Invitation signup with its paid membership unfinished: the
                // account's only destination is that invitation's payment
                // step (public page). Set by loginController from the login
                // response, cleared by the wizard once payment is on file.
                var paymentGate = null;
                try { paymentGate = JSON.parse(localStorage.getItem('toaviate_payment_setup_required') || 'null'); } catch(e) { paymentGate = null; }
                if (paymentGate && paymentGate.token &&
                    String($rootScope.globals.currentUser.id) === String(paymentGate.user_id)) {
                    event.preventDefault();
                    $location.path('/invitations/' + paymentGate.token + '/your_club');
                }
            }

        });

        // ── Manage Club is for club admins (2026-11-06) ──
        // dashboard.manage_club and EVERY state below it — dotted children and
        // the states re-parented into it with `parent:` (the Members hub tabs,
        // dashboard.manage_instructor_bookings) — open only for a manager or
        // club super-admin of at least one club, or ToAviate staff.
        // Exceptions for non-admins — MANAGE_CLUB_ROLE_STATES maps a state to the
        // `access` role (AuthenticationService.ProcessAccess) that opens it:
        //   instructor — the questionnaire marking screen, which they open from
        //     the book-out pre-solo panel, the briefing, Student Records and
        //     Student Questionnaires (its API is instructor-gated);
        //   sms_post — the SMS screens, for the club's SMS post holders
        //     (accountable manager, head of training, safety / compliance
        //     manager, CFI in sms_settings — the backend's
        //     AccessControl::isClubSafetyAdmin). Reached from the "Safety
        //     Management" menu entry; SmsController picks their post club.
        // UX only — the backend gates every endpoint.
        var MANAGE_CLUB_ROOT = 'dashboard.manage_club';
        var MANAGE_CLUB_ROLE_STATES = {
            'dashboard.manage_club.questionnaire_review': 'instructor'
        };
        ['sms', 'sms_hazards', 'sms_occurrences', 'sms_risks', 'sms_actions', 'sms_audits',
         'sms_documents', 'sms_meetings', 'sms_change', 'sms_instructors', 'sms_students',
         'sms_erp', 'sms_bulletins', 'sms_settings', 'sms_audit_view'].forEach(function (s) {
            MANAGE_CLUB_ROLE_STATES[MANAGE_CLUB_ROOT + '.' + s] = 'sms_post';
        });
        var manageClubAccessRechecked = false;   // at most one server re-check per page load
        var manageClubWaitGaveUp = false;        // the server copy never came (API hung) — stop waiting for it
        var MANAGE_CLUB_WAIT_MS = 15000;

        function isManageClubState(st) {
            for (var depth = 0; st && depth < 25; depth++) {
                var name = st.name || '';
                if (name === MANAGE_CLUB_ROOT || name.indexOf(MANAGE_CLUB_ROOT + '.') === 0) { return true; }
                if (MC_V2_STATE.test(name)) { return true; }   // Manage Club v2 (dashboard.v2.mc_*)
                var parentName = (typeof st.parent === 'string') ? st.parent
                               : (st.parent && st.parent.name) ? st.parent.name
                               : (name.lastIndexOf('.') > 0 ? name.substring(0, name.lastIndexOf('.')) : '');
                if (!parentName) { return false; }
                st = $state.get(parentName);
            }
            return false;
        }

        function hasRole(access, key) {
            return !!(access && angular.isArray(access[key]) && access[key].length > 0);
        }

        function manageClubAllowed(toState, access) {
            if ($rootScope.isToAviateStaff()) { return true; }
            var v2 = mcV2Page(toState);
            if (v2) { return mcAreaAllowed(v2, access); }
            if (hasRole(access, 'manager') || hasRole(access, 'super_admin')) { return true; }
            // v2 switch on: the Manage Club home opens for the role holders the v2 menu shows it to (access.show_mc), until
            // the v2 home (mc_home) replaces it; each page under it is judged on its own
            if (toState.name === MANAGE_CLUB_ROOT && mcSwitchOn() && mcHoldsAny(access)) { return true; }
            var role = MANAGE_CLUB_ROLE_STATES.hasOwnProperty(toState.name) ? MANAGE_CLUB_ROLE_STATES[toState.name] : null;
            return !!role && hasRole(access, role);
        }

        // ── Manage Club v2 (19 Nov 2026, mockups/v2-build/manage-club/FACTS.md (c)) ──
        // A dashboard.v2.mc_* state says who opens it: data.mcArea = the lowest area allowed ('ops' | 'accounting' | 'admin' |
        // 'super_admin'), data.mcOpen = more areas / roles ('ops' | 'accounting' | 'admin' | 'sms_post' | 'instructor').
        // Areas per club come from access.mc_areas (AuthenticationService.processAccess); without them (an older cookie)
        // today's rule: super admin = every area, manager = ops + accounting + admin. While the v2 switch is on, a v1 Manage
        // Club state that opens a v2 page (DesignRoutes) is judged by that v2 page — roles are a v2 feature, so v1 pages keep
        // the manager / super-admin rule with the switch off.
        var MC_V2_STATE = /^dashboard\.v2\.mc_/;
        function mcSwitchOn() {
            try { return !!$injector.get('DesignService').isV2(); } catch (e) { return false; }
        }
        function mcV2Page(st) {
            if (!st || !st.name) { return null; }
            if (MC_V2_STATE.test(st.name)) { return st; }
            if (!mcSwitchOn()) { return null; }
            try {
                var v2 = $injector.get('DesignRoutes').v2For(st.name);
                return v2 && MC_V2_STATE.test(v2) ? $state.get(v2) : null;
            } catch (e) { return null; }
        }
        function mcAreasMap(access) {
            if (access && access.mc_areas && angular.isObject(access.mc_areas) && !angular.isArray(access.mc_areas)) { return access.mc_areas; }
            var m = {};
            ((access && access.manager) || []).forEach(function (id) { m[String(id)] = ['ops', 'accounting', 'admin']; });
            ((access && access.super_admin) || []).forEach(function (id) { m[String(id)] = ['ops', 'accounting', 'admin', 'super_admin']; });
            return m;
        }
        function mcHoldsAny(access) {
            var m = mcAreasMap(access);
            for (var c in m) { if (m.hasOwnProperty(c) && angular.isArray(m[c]) && m[c].length) { return true; } }
            return false;
        }
        function mcAreaAllowed(st, access) {
            var d = st.data || {}, need = [d.mcArea || 'admin'].concat(angular.isArray(d.mcOpen) ? d.mcOpen : []);
            var m = mcAreasMap(access);
            for (var c in m) {
                if (!m.hasOwnProperty(c) || !angular.isArray(m[c])) { continue; }
                for (var i = 0; i < need.length; i++) { if (m[c].indexOf(need[i]) > -1) { return true; } }
            }
            // roles that are not areas: the club's SMS post holders, instructors
            return need.some(function (r) { return (r === 'sms_post' || r === 'instructor') && hasRole(access, r); });
        }

        function refuseManageClub(fromState, toState) {
            if (toState && mcV2Page(toState)) {
                $injector.get('ToastService').warning('Not one of your pages', 'This Manage Club page is not part of your role at the club. A club super admin can change your role.');
                if (!fromState || !fromState.name || fromState.abstract) { $state.go('dashboard.my_account'); }
                return;
            }
            $injector.get('ToastService').warning('Club admins only', 'Manage Club is only available to club admins.');
            // A click inside the app just doesn't navigate; a deep link / refresh
            // (no page on screen yet) lands on My Account.
            if (!fromState || !fromState.name || fromState.abstract) {
                $state.go('dashboard.my_account');
            }
        }

        $rootScope.$on('$stateChangeStart', function (event, toState, toParams, fromState, fromParams) {
            if (!isManageClubState(toState)) { return; }
            var user = $rootScope.globals && $rootScope.globals.currentUser;
            if (!user || !user.id) { return; }   // logged out: the $locationChangeStart guard owns this

            // After a refresh / deep link the login comes from the slim `globals`
            // cookie (AuthenticationService.PersistGlobals): role arrays that may
            // be stale and only the id/title of the Manage Club club. So the
            // first Manage Club page of a page load waits for the server copy —
            // AuthenticationService.Rehydrate(), the same call DashboardController
            // makes — which restores the access rows and the full club row
            // before any Manage Club controller runs. After that, decide on the
            // spot with the data the menu uses.
            var auth = $injector.get('AuthenticationService');
            var ready = auth.IsHydrated() || manageClubWaitGaveUp;
            var access = user.access;
            if (ready && access && angular.isArray(access.manager) && manageClubAllowed(toState, access)) { return; }

            event.preventDefault();
            if (ready && manageClubAccessRechecked) {
                refuseManageClub(fromState, toState);
                return;
            }
            // Not loaded yet: load it, then decide. Loaded but it says no: it may
            // predate a role change, so ask the server once more (forced) before
            // refusing. Either way that is this page load's one server re-check.
            manageClubAccessRechecked = true;
            var decided = false;
            var $timeout = $injector.get('$timeout');
            var giveUp = $timeout(function () { manageClubWaitGaveUp = true; decide(); }, MANAGE_CLUB_WAIT_MS);
            function decide() {
                if (decided) { return; }
                decided = true;
                $timeout.cancel(giveUp);
                var current = $rootScope.globals && $rootScope.globals.currentUser;
                if (!current || String(current.id) !== String(user.id)) { return; }   // logged out meanwhile
                if (manageClubAllowed(toState, current.access)) {
                    $state.go(toState.name, toParams);
                } else {
                    refuseManageClub(fromState, toState);
                }
            }
            auth.Rehydrate(ready).then(decide, decide);
        });

        // ── ToAviate Admin (dashboard.super_admin and its tools) ──
        // Staff is the account's flag, which comes with the access read. After a
        // refresh / deep link the login is the slim cookie — and a cookie written
        // before the flag existed has none — so the first ToAviate Admin page of
        // a page load waits for the server copy, as Manage Club does above. The
        // pages' own controllers then read isToAviateStaff() on the spot.
        var staffAreaWaitGaveUp = false;
        function isStaffAreaState(st) {
            var name = (st && st.name) || '';
            return name === 'dashboard.super_admin' || name.indexOf('dashboard.super_admin.') === 0;
        }
        $rootScope.$on('$stateChangeStart', function (event, toState, toParams, fromState) {
            if (!isStaffAreaState(toState)) { return; }
            var user = $rootScope.globals && $rootScope.globals.currentUser;
            if (!user || !user.id) { return; }   // logged out: the $locationChangeStart guard owns this
            var auth = $injector.get('AuthenticationService');
            if (auth.IsHydrated() || staffAreaWaitGaveUp) {
                if ($rootScope.isToAviateStaff()) { return; }
                event.preventDefault();
                if (!fromState || !fromState.name || fromState.abstract) { $state.go('dashboard.my_account'); }
                return;
            }
            event.preventDefault();
            var decided = false;
            var $timeout = $injector.get('$timeout');
            var giveUp = $timeout(function () { staffAreaWaitGaveUp = true; decide(); }, MANAGE_CLUB_WAIT_MS);
            function decide() {
                if (decided) { return; }
                decided = true;
                $timeout.cancel(giveUp);
                var current = $rootScope.globals && $rootScope.globals.currentUser;
                if (!current || String(current.id) !== String(user.id)) { return; }   // logged out meanwhile
                if ($rootScope.isToAviateStaff()) {
                    $state.go(toState.name, toParams);
                } else if (!fromState || !fromState.name || fromState.abstract) {
                    $state.go('dashboard.my_account');
                }
            }
            auth.Rehydrate(false).then(decide, decide);
        });
    }