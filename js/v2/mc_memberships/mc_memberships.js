/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Membership types (Admin) · package `memberships_packages` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/memberships.html (approved 14 Nov 2026): the types, one type, renewals & terms.
   Contract: mockups/v2-build/manage-club/memberships_packages-be.md "Membership types" (every read and write is a v2 route
   under /api/v1/manage_club/v2/memberships/{club}/…, gate 'admin' = admins, club super admins, ToAviate staff).
   Report: mockups/v2-build/manage-club/memberships_packages-fe.md.

   Three pages (views/v2/mc_memberships/, styles css/v2/mc-memberships.css, prefix mst-):
     • the types       dashboard.v2.mc_memberships          /manage_club/memberships          (v1 dashboard.manage_club.memberships)
     • one type        dashboard.v2.mc_membership_add       /manage_club/add_membership       (v1 dashboard.manage_club.add_membership)
                       dashboard.v2.mc_membership           /manage_club/edit_membership/:membership_id  (v1 …edit_membership)
                       :membership_id is a VERSION id, as on v1 (the v1 list links a version): the read asks ?by=version, so a
                       v1 link, an e-mail and the switch both ways open the same type.
     • renewals & terms dashboard.v2.mc_membership_renewals /manage_club/memberships/renewals (v2 only; classic → the v1 list)
   Everything is a click: no native <select>, alert, confirm or prompt. The terms are replaced in Club documents.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_memberships', {
            url: '/manage_club/memberships',
            templateUrl: 'views/v2/mc_memberships/types.html',
            controller: 'McMembershipTypesController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_membership_renewals', {
            url: '/manage_club/memberships/renewals',
            templateUrl: 'views/v2/mc_memberships/renewals.html',
            controller: 'McMembershipRenewalsController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_membership_add', {
            url: '/manage_club/add_membership',
            templateUrl: 'views/v2/mc_memberships/type.html',
            controller: 'McMembershipTypeController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', mstNew: true }
        })
        .state('dashboard.v2.mc_membership', {
            url: '/manage_club/edit_membership/:membership_id',
            templateUrl: 'views/v2/mc_memberships/type.html',
            controller: 'McMembershipTypeController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.memberships', 'dashboard.v2.mc_memberships');
    DesignRoutesProvider.map('dashboard.manage_club.add_membership', 'dashboard.v2.mc_membership_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_membership', 'dashboard.v2.mc_membership');
    DesignRoutesProvider.classic('dashboard.v2.mc_membership_renewals', 'dashboard.manage_club.memberships');
}]);

/* ═════════════ McMstData — the package's API (memberships_packages-be.md "Membership types") ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McMstData', McMstData);
McMstData.$inject = ['$http'];
function McMstData($http) {
    function base(club) { return '/api/v1/manage_club/v2/memberships/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    return {
        types: function (club) { return $http.get(base(club)).then(ok, bad); },
        type: function (club, id, byVersion) { return $http.get(base(club) + '/type/' + (+id || 0) + (byVersion ? '?by=version' : '')).then(ok, bad); },
        add: function (club, body) { return $http.post(base(club) + '/type', body).then(ok, bad); },
        edit: function (club, id, body) { return $http.put(base(club) + '/type/' + (+id || 0), body).then(ok, bad); },
        stop: function (club, id) { return $http.post(base(club) + '/type/' + (+id || 0) + '/stop', {}).then(ok, bad); },
        offer: function (club, id) { return $http.post(base(club) + '/type/' + (+id || 0) + '/offer', {}).then(ok, bad); },
        del: function (club, id) { return $http['delete'](base(club) + '/type/' + (+id || 0)).then(ok, bad); },
        renewals: function (club) { return $http.get(base(club) + '/renewals').then(ok, bad); },
        setDays: function (club, n) { return $http.put(base(club) + '/renewals', { reminder_days: n }).then(ok, bad); },
        /* the terms as a file (public_terms streams the PDF the server resolves) → an object URL for the lightbox */
        termsBlob: function (route) {
            return $http.get('/api/v1/' + String(route || '').replace(/^\/+/, ''), { responseType: 'blob' }).then(function (res) {
                return res && res.data ? { url: URL.createObjectURL(res.data), type: (res.data.type || '') } : null;
            }, function () { return null; });
        }
    };
}

/* ═════════════ McMstModel — the mockup's words (MC.TERM, price, tags, the who strip), shared by the three pages ═════════════ */
app.factory('McMstModel', McMstModel);
McMstModel.$inject = ['McFmt'];
function McMstModel(McFmt) {
    var TERM = { free: ['Free', ''], daily: ['Daily', 'a day'], monthly: ['Monthly', 'a month'], quarterly: ['Quarterly', 'a quarter'], annually: ['Yearly', 'a year'], once: ['One-off', 'once, for life'] };
    var TERMS = [['free', 'fa-gift', 'Free'], ['monthly', 'fa-calendar-day', 'Monthly'], ['annually', 'fa-calendar-alt', 'Yearly'], ['once', 'fa-infinity', 'One-off']];
    var EXTRA = { daily: ['daily', 'fa-sun', 'Daily'], quarterly: ['quarterly', 'fa-calendar-week', 'Quarterly'] };
    var WHO = [
        ['superadmin', '<b>Add, change and retire membership types</b>, set their prices and aircraft prices, set the renewal reminder and choose the club’s terms.'],
        ['manager', 'All of that.'],
        ['member', 'See the types that are open to join, with the price and the terms, in My Account → Memberships.', 'part'],
        ['instructor', 'Can’t open this page.', 'no'],
        ['staff', 'ToAviate staff can do everything here, and are the only ones who can <b>pause renewals</b> for a club.', 'part']
    ];
    var m = { TERM: TERM, TERMS: TERMS, WHO: WHO, isFree: isFree, price: price, per: per, tags: tags, terms: terms, hint: hint, num: num };
    return m;

    function num(v) { var x = parseFloat(v); return isNaN(x) ? 0 : x; }
    function isFree(t) { return !t || t.term === 'free' || !(num(t.price) > 0); }
    function price(t, cur) { return isFree(t) ? 'Free' : McFmt.money(num(t.price), cur); }
    function per(t) { return isFree(t) ? '' : (TERM[t.term] || ['', ''])[1]; }
    /* what is special about a type, as small tags (the mockup's tags()) */
    function tags(t) {
        var x = [];
        if (t.passenger_only) { x.push(['fa-user-friends', 'Passengers only']); }
        if (t.passenger_only_default) { x.push(['fa-star', 'Given to invited passengers']); }
        if (t.is_admin) { x.push(['fa-user-tie', 'Staff type']); }
        if (t.plane_access) { x.push(['fa-plane', 'Its own aircraft prices']); }
        x.push(t.joinable ? ['fa-door-open', 'Anyone can ask to join'] : ['fa-envelope', 'By invitation only']);
        return x.map(function (y) { return { ic: y[0], t: y[1] }; });
    }
    /* the segment: the four common choices, plus daily / quarterly only on a type that already uses it (drawn decision) */
    function terms(cur) { return TERMS.concat(EXTRA[cur] ? [EXTRA[cur]] : []); }
    function hint(term) {
        return term === 'free' ? 'Nothing is ever charged and it never needs renewing.' : term === 'once' ? 'Paid once, for life. It never renews.'
            : term === 'daily' ? 'Charged every day.' : 'Renews by itself each ' + (term === 'annually' ? 'year' : term === 'quarterly' ? 'quarter' : 'month') + ', on the day the member joined.';
    }
}

/* ═════════════ the types (dashboard.v2.mc_memberships) ═════════════ */
app.controller('McMembershipTypesController', McMembershipTypesController);
McMembershipTypesController.$inject = ['$scope', '$state', 'McClub', 'McFmt', 'McMstData', 'McMstModel', 'ToastService'];
function McMembershipTypesController($scope, $state, McClub, McFmt, McMstData, McMstModel, ToastService) {
    var vm = this;
    vm.club = McClub.id('admin');
    vm.who = McMstModel.WHO;
    vm.loading = true;
    vm.err = null;
    vm.types = [];
    vm.needs = undefined;
    vm.confirm = null;
    vm.busy = null;
    vm.M = McMstModel;

    vm.retry = load;
    vm.add = function () { $state.go('dashboard.v2.mc_membership_add'); };
    vm.edit = function (t) { $state.go('dashboard.v2.mc_membership', { membership_id: t.version_id }); };
    vm.renewals = function () { $state.go('dashboard.v2.mc_membership_renewals'); };
    vm.ask = function (t) { vm.confirm = vm.confirm === t.id ? null : t.id; };
    vm.keep = function () { vm.confirm = null; };
    vm.needGo = function (item) { if (item && item.state) { $state.go(item.state, item.params || {}); } };
    vm.stop = stop;
    vm.offerAgain = offerAgain;
    vm.del = del;
    vm.sub = function () { return vm.types.length ? 'What people can belong to at ' + String((vm.d && vm.d.club) || McClub.title(vm.club) || 'the club').trim() + ', and what each costs' : 'What people can belong to, and what it costs'; };

    load();

    function load() {
        vm.loading = true; vm.err = null;
        return McMstData.types(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) {
                vm.err = refusal(d);
                return;
            }
            vm.d = d;
            vm.types = (d.types || []).map(shape);
            vm.needs = vm.types.length ? (d.needs || []).map(needItem) : undefined;
        });
    }
    function shape(t) {
        t._price = McMstModel.price(t, vm.d && vm.d.currency);
        t._per = McMstModel.per(t);
        t._tags = McMstModel.tags(t);
        t._members = McFmt.plural(+t.members || 0, 'member');
        return t;
    }
    function needItem(n) {
        var go = /terms/.test(n.id) ? 'Upload' : /paused/.test(n.id) ? 'See why' : 'Open';
        var parts = String(n.text || '').split(': '), sub = parts.slice(1).join(': ');
        return { tone: n.tone === 'bad' || n.tone === 'now' ? 'bad' : (n.tone || 'warn'), icon: n.icon, t: parts[0], s: sub ? sub.charAt(0).toUpperCase() + sub.slice(1) : '', go: go, state: n.page_state, params: n.params || {} };
    }
    function refusal(d) {
        if (d && d.error === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Membership types are for the club’s admins and super admins.' }; }
        if (d && d.error === 'NOT_A_MEMBER') { return { icon: 'fa-lock', title: 'Not a member here', text: d.message || 'You are not a member of this club.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'The membership types could not be loaded', text: (d && d.message) || 'Try again in a moment.', retry: true };
    }
    function stop(t) {
        vm.busy = t.id;
        McMstData.stop(vm.club, t.id).then(function (d) {
            vm.busy = null;
            if (d && d.success) {
                vm.confirm = null;
                ToastService.success(t.name + ' is no longer offered', 'Its ' + McFmt.plural(+t.members || 0, 'member') + ' carry on as before.');
                load();
            } else { said(d, 'Not stopped'); }
        });
    }
    function offerAgain(t) {
        vm.busy = t.id;
        McMstData.offer(vm.club, t.id).then(function (d) {
            vm.busy = null;
            if (d && d.success) { vm.confirm = null; ToastService.success(t.name + ' is offered again', 'Anyone can ask to join it.'); load(); }
            else { said(d, 'Not changed'); }
        });
    }
    function del(t) {
        vm.busy = t.id;
        McMstData.del(vm.club, t.id).then(function (d) {
            vm.busy = null;
            if (d && d.success) { vm.confirm = null; ToastService.success(t.name + ' deleted', ''); load(); }
            else {
                if (d && d.error === 'HAS_MEMBERS') { t.members = +d.members || t.members; shape(t); }
                said(d, 'Not deleted');
            }
        });
    }
    function said(d, title) {
        ToastService.warning(title, (d && d.message) || 'Try again in a moment.');
    }
}

/* ═════════════ one type (dashboard.v2.mc_membership_add / dashboard.v2.mc_membership) ═════════════ */
app.controller('McMembershipTypeController', McMembershipTypeController);
McMembershipTypeController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McClub', 'McFmt', 'McFleet', 'McMstData', 'McMstModel', 'ToastService'];
function McMembershipTypeController($scope, $state, $stateParams, $timeout, McClub, McFmt, McFleet, McMstData, McMstModel, ToastService) {
    var vm = this;
    var RATE_KEYS = [['tacho_hour_fee', 'Per hour'], ['landing_fee', 'Landing'], ['touch_and_go_fee', 'Touch-and-go']];
    vm.club = McClub.id('admin');
    vm.isNew = !!($state.current.data && $state.current.data.mstNew);
    vm.M = McMstModel;
    vm.RATE_KEYS = RATE_KEYS;
    vm.loading = true;
    vm.err = null;
    vm.f = null;
    vm.orig = null;
    vm.errs = {};
    vm.saving = false;
    vm.delta = null;
    vm.prev = { tags: [] };

    vm.back = function () { $state.go('dashboard.v2.mc_memberships'); };
    vm.retry = load;
    vm.setTerm = setTerm;
    vm.setPax = setPax;
    vm.planesOn = function () { if (vm.f.plane_access && !vm.f.planes.length) { loadPlanesForNew(); } };
    vm.termOpts = McMstModel.terms('');
    vm.acOn = function (p) { p.on = !p.on; };
    vm.clearErr = function (k) { if (vm.errs[k]) { delete vm.errs[k]; } };
    vm.save = save;
    vm.termHint = function () { return vm.f ? McMstModel.hint(vm.f.term) : ''; };
    vm.cur = function () { return (vm.d && vm.d.currency) || McClub.currency(vm.club) || 'GBP'; };
    vm.sym = function () { return { GBP: '£', EUR: '€', USD: '$' }[vm.cur()] || ''; };

    load();

    // the preview and "what this changes" are rebuilt only when what they show changes (never a new array every digest)
    $scope.$watch(function () {
        var f = vm.f; if (!f) { return ''; }
        return angular.toJson([f.name, f.term, f.price, f.joinable, f.passenger_only, f.passenger_only_default, f.plane_access, ratesKey(f)]);
    }, rebuild);

    function load() {
        vm.loading = true; vm.err = null;
        McMstData.types(vm.club).then(function (d) {
            if (!d || d.success === false) { vm.loading = false; vm.err = refusal(d); return; }
            vm.d = d;
            vm.vat = !!d.vat_registered;
            if (vm.isNew) {
                vm.loading = false;
                vm.f = blank();
                vm.orig = null;
                vm.otherDefault = (d.types || []).filter(function (t) { return t.passenger_only_default; })[0] || null;
                return;
            }
            McMstData.type(vm.club, $stateParams.membership_id, true).then(function (r) {
                vm.loading = false;
                if (!r || r.success === false || !r.type) { vm.err = refusal(r, true); return; }
                vm.t = r.type;
                vm.otherDefault = r.passenger_default_elsewhere || null;
                vm.f = formOf(r.type);
                vm.orig = angular.copy(vm.f);
                vm.termOpts = McMstModel.terms(vm.orig.term);
            });
        });
    }
    function refusal(d, one) {
        if (d && d.error === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Membership types are for the club’s admins and super admins.' }; }
        if (d && d.error === 'NOT_FOUND' && one) { return { icon: 'fa-id-card', title: 'This membership type is not one of the club’s', text: 'It may have been deleted, or it belongs to another club.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'The membership type could not be loaded', text: (d && d.message) || 'Try again in a moment.', retry: true };
    }
    function blank() { return { id: 0, name: '', term: 'monthly', price: '', joinable: true, passenger_only: false, passenger_only_default: false, plane_access: false, accounting_ref: '', planes: [], was: '' }; }
    function money2(v) { var x = parseFloat(v); return isNaN(x) ? '' : x.toFixed(2); }
    function formOf(t) {
        return {
            id: t.id, name: t.name || '', term: t.term || 'monthly', price: McMstModel.isFree(t) ? '' : money2(t.price), was: '',
            joinable: !!t.joinable, passenger_only: !!t.passenger_only, passenger_only_default: !!t.passenger_only_default, plane_access: !!t.plane_access,
            accounting_ref: t.accounting_ref || '', members: +t.members || 0,
            planes: (t.planes || []).map(planeOf)
        };
    }
    function planeOf(p) {
        var own = p.own || {}, club = p.club || {}, rates = {}, ph = {};
        RATE_KEYS.forEach(function (k) {
            rates[k[0]] = own[k[0]] === null || own[k[0]] === undefined ? '' : money2(own[k[0]]);
            ph[k[0]] = club[k[0]] === null || club[k[0]] === undefined ? 'club price' : money2(club[k[0]]) + ' club price';
        });
        return { plane_id: p.plane_id, reg: p.reg, type: p.type, model: p.model || '', on: p.access !== false, rates: rates, ph: ph, c: p.c || '' };
    }
    /* a NEW type has no aircraft rows of its own yet: every type answers the club's aircraft with the club's prices, so borrow
       them from the first type (only plane, registration and the club's price are used); a club with no type yet gets its
       fleet with blank club prices */
    function loadPlanesForNew() {
        var any = ((vm.d && vm.d.types) || [])[0];
        vm.planesDone = false;
        if (any) {
            McMstData.type(vm.club, any.id).then(function (r) {
                vm.planesDone = true;
                if (r && r.success && r.type && vm.f && !vm.f.planes.length) {
                    vm.f.planes = (r.type.planes || []).map(function (p) { return planeOf({ plane_id: p.plane_id, reg: p.reg, type: p.type, club: p.club, own: {}, access: true }); });
                    colours();
                }
            });
            return;
        }
        McFleet.list(vm.club).then(function (list) {
            vm.planesDone = true;
            if (vm.f && !vm.f.planes.length) {
                vm.f.planes = (list || []).map(function (a) { return planeOf({ plane_id: a.id, reg: a.reg, type: a.type, model: a.model, c: a.c, club: {}, own: {}, access: true }); });
            }
        });
    }
    function colours() {
        McFleet.list(vm.club).then(function (list) {
            var by = {};
            (list || []).forEach(function (a) { by[String(a.id)] = a; });
            ((vm.f && vm.f.planes) || []).forEach(function (p) { var a = by[String(p.plane_id)]; if (a) { p.c = a.c || p.c; p.model = p.model || a.model || ''; } });
        });
    }
    $scope.$watch(function () { return vm.f && vm.f.planes && vm.f.planes.length; }, function (n) { if (n) { colours(); } });

    function setTerm(v) {
        var f = vm.f;
        if (f.term !== 'free' && v === 'free') { f.was = f.price; }
        if (f.term === 'free' && v !== 'free' && f.was) { f.price = f.was; }
        f.term = v;
        vm.clearErr('price');
    }
    function setPax(on) {
        var f = vm.f;
        f.passenger_only = !!on;
        if (!f.passenger_only) { f.passenger_only_default = false; } else { f.plane_access = false; }
    }
    function ratesKey(f) { return (f.planes || []).map(function (p) { return [p.plane_id, p.on ? 1 : 0, p.rates.tacho_hour_fee, p.rates.landing_fee, p.rates.touch_and_go_fee].join(':'); }).join('|'); }
    function rebuild() {
        var f = vm.f;
        if (!f) { return; }
        vm.prev = { name: f.name, price: McMstModel.price(f, vm.cur()), per: McMstModel.per(f), tags: McMstModel.tags(f) };
        var o = vm.orig;
        if (!o) { vm.delta = null; return; }
        var priceMoved = String(McMstModel.num(f.price)) !== String(McMstModel.num(o.price)) || f.term !== o.term;
        var ratesMoved = f.plane_access && (ratesKey(f) !== ratesKey(o) || !o.plane_access);
        if (!priceMoved && !ratesMoved) { vm.delta = null; return; }
        var rows = [];
        if (priceMoved) {
            rows.push(['Price', McMstModel.price(o, vm.cur()) + ' ' + McMstModel.per(o), McMstModel.price(f, vm.cur()) + ' ' + McMstModel.per(f)]);
            rows.push(['The ' + McFmt.plural(o.members || 0, 'member') + ' on it', '', 'From their next renewal']);
        }
        if (ratesMoved) { rows.push(['Its aircraft prices', '', 'At once, for everyone on it']); }
        rows.push(['Charged today', '', 'Nothing']);
        vm.delta = rows;
    }

    function save() {
        var f = vm.f, errs = {};
        if (!String(f.name || '').trim()) { errs.name = 'Give the type a name, such as “Flying member”'; }
        if (f.term !== 'free' && !(parseFloat(f.price) > 0)) { errs.price = 'Add a price above ' + McFmt.money(0, vm.cur()) + ', or choose Free'; }
        // final check, 22 Nov 2026 night: a third decimal is refused here and by the server (it was rounded without a word)
        else if (f.term !== 'free' && Math.abs(parseFloat(f.price) * 100 - Math.round(parseFloat(f.price) * 100)) > 0.000001) { errs.price = 'Two decimal places at most, for example 42.50.'; }
        if (errs.name || errs.price) {
            vm.errs = errs;
            ToastService.warning('A couple of things to fill in first', 'They are marked in red.');
            focusErr();
            return;
        }
        var body = bodyOf(f, vm.isNew ? null : vm.orig);
        if (!vm.isNew && !Object.keys(body).length) { ToastService.success('Nothing to save', 'Everything is as it was.'); vm.back(); return; }
        vm.saving = true;
        var call = vm.isNew ? McMstData.add(vm.club, body) : McMstData.edit(vm.club, f.id, body);
        call.then(function (d) {
            vm.saving = false;
            if (d && d.success) {
                var name = String(f.name).trim();
                ToastService.success(vm.isNew ? name + ' added' : name + ' saved',
                    vm.isNew ? '' : (d.price_from === 'next_renewal' ? 'The new price applies from each member’s next renewal.' : d.aircraft_prices === 'at_once' ? 'Its aircraft prices apply at once.' : ''));
                vm.back();
                return;
            }
            if (d && d.error === 'VALIDATION_ERROR' && d.field) {
                var k = d.field === 'payment_term' ? 'price' : d.field;
                vm.errs = {}; vm.errs[k] = d.message || 'Check this';
                ToastService.handledInline();
                focusErr();
                return;
            }
            ToastService.warning('Not saved', (d && d.message) || 'Try again in a moment.');
        });
    }
    function bodyOf(f, o) {
        var all = {
            name: String(f.name).trim(), term: f.term, price: f.term === 'free' ? 0 : parseFloat(f.price), joinable: !!f.joinable,
            passenger_only: !!f.passenger_only, passenger_only_default: !!(f.passenger_only && f.passenger_only_default),
            plane_access: !!(f.plane_access && !f.passenger_only), accounting_ref: String(f.accounting_ref || '').trim()
        };
        var rates = (f.planes || []).map(function (p) {
            var r = { plane_id: p.plane_id, access: !!p.on };
            RATE_KEYS.forEach(function (k) { var v = String(p.rates[k[0]] == null ? '' : p.rates[k[0]]).trim(); r[k[0]] = v === '' ? null : parseFloat(v); });
            return r;
        });
        if (!o) { if (all.plane_access) { all.rates = rates; } return all; }
        var out = {};
        if (all.name !== String(o.name).trim()) { out.name = all.name; }
        if (all.term !== o.term) { out.term = all.term; }
        if ((all.term !== 'free' || o.term !== 'free') && McMstModel.num(all.price) !== McMstModel.num(o.term === 'free' ? 0 : o.price)) { out.price = all.price; }
        if (out.term && out.price === undefined) { out.price = all.price; }
        ['joinable', 'passenger_only', 'passenger_only_default', 'plane_access'].forEach(function (k) { if (all[k] !== !!o[k]) { out[k] = all[k]; } });
        if (all.accounting_ref !== String(o.accounting_ref || '').trim()) { out.accounting_ref = all.accounting_ref; }
        if (all.plane_access && (ratesKey(f) !== ratesKey(o) || !o.plane_access)) { out.rates = rates; }
        return out;
    }
    function focusErr() {
        $timeout(function () { var el = document.querySelector('.mst .ta-field--error input'); if (el) { el.focus(); if (el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } } }, 60);
    }
}

/* ═════════════ renewals & terms (dashboard.v2.mc_membership_renewals) ═════════════ */
app.controller('McMembershipRenewalsController', McMembershipRenewalsController);
McMembershipRenewalsController.$inject = ['$scope', '$state', '$timeout', 'McClub', 'McFmt', 'McMstData', 'McMstModel', 'ToastService', 'TaDocFull', 'EnquiryAsk'];
function McMembershipRenewalsController($scope, $state, $timeout, McClub, McFmt, McMstData, McMstModel, ToastService, TaDocFull, EnquiryAsk) {
    var vm = this, timer = null, objUrl = null;
    vm.club = McClub.id('admin');
    vm.who = McMstModel.WHO;
    vm.loading = true;
    vm.err = null;
    vm.days = 14;
    vm.saved = '';
    vm.files = [];
    // how early the payment is taken (owner, 22 Nov 2026; the server's `take`): 7 until clubs.renewal_take_days exists
    vm.take = { days: 7, ready: false, capLine: '' };

    vm.types = function () { $state.go('dashboard.v2.mc_memberships'); };
    vm.goTake = function () { $state.go('dashboard.v2.mc_settings', { '#': (vm.d && vm.d.take && vm.d.take.setting_id) || 'renewal-take-days' }); };
    vm.retry = load;
    vm.step = step;
    vm.view = view;
    vm.replace = function (f) { $state.go('dashboard.v2.mc_documents', { terms: f.kind }); };
    vm.ask = function () { EnquiryAsk.open({ topic: 'general', context: { source: 'mc_membership_renewals', club_id: vm.club } }); };
    vm.pausedOn = function () { return vm.d && vm.d.paused && vm.d.paused.at ? McFmt.date(vm.d.paused.at) : ''; };

    load();
    $scope.$on('$destroy', function () { if (timer) { $timeout.cancel(timer); flush(); } if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) { /* gone */ } } });

    function load() {
        vm.loading = true; vm.err = null;
        McMstData.renewals(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) {
                vm.err = d && d.error === 'FORBIDDEN' ? { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Renewals are for the club’s admins and super admins.' }
                    : { icon: 'fa-exclamation-triangle', title: 'Renewals could not be loaded', text: (d && d.message) || 'Try again in a moment.', retry: true };
                return;
            }
            vm.d = d;
            vm.days = +d.reminder_days || 14;
            vm.paused = !!(d.paused && d.paused.on);
            var tk = d.take || {}, caps = tk.caps || {}, n = +tk.days || 7, cut = [];
            // the shorter terms never go more than their cap early (Members::RENEW_TAKE_DAYS_TERM_CAP)
            if (caps.monthly && n > +caps.monthly) { cut.push('a monthly membership ' + caps.monthly + ' days'); }
            if (caps.quarterly && n > +caps.quarterly) { cut.push('a quarterly one ' + caps.quarterly); }
            vm.take = { days: n, ready: !!tk.ready, capLine: cut.length ? ' (at most: ' + cut.join(', ') + ')' : '' };
            var T = d.terms || {};
            // the three sets Club documents keeps (E38, owner 22 Nov 2026: the privacy terms as well, the same way)
            vm.files = [['membership', 'Membership terms', 'What a member agrees to when they join'], ['privacy', 'Privacy terms', 'How the club uses and keeps personal data'],
                ['passenger', 'Passenger terms', 'What a passenger agrees to when a pilot invites them']].filter(function (x) { return x[0] !== 'privacy' || !!T.privacy; }).map(function (x) {
                var t = T[x[0]] || {};
                return { kind: x[0], t: x[1], what: x[2], set: !!t.set, at: t.updated_at ? McFmt.date(t.updated_at) : '', route: t.route || '' };
            });
        });
    }
    function step(n) {
        var v = Math.max(3, Math.min(60, vm.days + n));
        if (v === vm.days) { return; }
        vm.days = v;
        vm.saved = 'saving';
        if (timer) { $timeout.cancel(timer); }
        timer = $timeout(flush, 600);
    }
    function flush() {
        timer = null;
        var n = vm.days;
        McMstData.setDays(vm.club, n).then(function (d) {
            // the saved value is the one to put back if a later save fails (the review's note)
            if (d && d.success) { if (vm.d) { vm.d.reminder_days = n; } vm.saved = n === vm.days ? 'saved' : vm.saved; return; }
            vm.saved = '';
            if (d && d.error === 'VALIDATION_ERROR') { ToastService.handledInline(); }
            ToastService.warning('Not saved', (d && d.message) || 'The reminder could not be saved. Try again.');
            vm.days = +(vm.d && vm.d.reminder_days) || 14;
        });
    }
    function view(f) {
        if (!f.route) { return; }
        f.opening = true;
        McMstData.termsBlob(f.route).then(function (b) {
            f.opening = false;
            if (!b) { ToastService.warning('The file could not be opened', 'Try again in a moment.'); return; }
            if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) { /* gone */ } }
            objUrl = b.url;
            var pdf = /pdf/i.test(b.type) || !/image/i.test(b.type);
            TaDocFull.open({ index: 0, count: 1, at: function () { return { url: b.url, kind: pdf ? 'pdf' : 'image', title: f.t, sub: f.at ? 'Uploaded ' + f.at : '', name: f.t + (pdf ? '.pdf' : ''), ext: pdf ? 'pdf' : '' }; } });
        });
    }
}
