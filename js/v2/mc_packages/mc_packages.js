/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Packages (office) + My Account → Packages · package `memberships_packages` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/packages.html + package-world.js (the office) and mockups/my-account/packages.html (the member),
   the owner's rules of 17 / 18 Nov 2026. Contract: mockups/v2-build/manage-club/memberships_packages-be.md (+ -fix.md).
   Report: mockups/v2-build/manage-club/memberships_packages-fe.md.

   "Hours bought ahead, to be flown within a set time." One drawing of a held package (<pkg-pass>, the ring, the two pots,
   the clock) and one of an offer (<pkg-offer>) on both sides, and one history (<pkg-history>), as package-world.js draws them.
     The office (views/v2/mc_packages/, styles css/v2/mc-packages.css, prefix pkg-), gate 'ops' (sell, give, more time, move,
     refund / convert, take a card, ask the bank again, cancel); adding / changing / deleting a package is 'admin' (the server
     answers can.edit_offers — Ops staff see the lock note instead):
       • Packages            dashboard.v2.mc_packages        /manage_club/packages?tab&locked      (v1 dashboard.manage_club.package)
       • Add a package       dashboard.v2.mc_package_add     /manage_club/add_package?idea         (v1 dashboard.manage_club.add_package)
       • One package (form)  dashboard.v2.mc_package         /manage_club/edit_package/:package_id (v1 dashboard.manage_club.edit_package)
       • Members' packages   dashboard.v2.mc_packages_held   /manage_club/packages/members?held_id (v2 only; classic → the v1 list)
     The member (My Account; live members read only their own):
       • My packages         dashboard.v2.packages           /my_account/packages
       • What the club offers dashboard.v2.packages_offers   /my_account/packages/offers
       • One package         dashboard.v2.packages_one       /my_account/packages/{held_id:int}   (all v2 only; classic → My Account)
   Elsewhere (hot files, one line each): the v2 home's Packages tile + running-out chips (PkgHome), the v2 invoices' "Flying
   packages" link, and the v2 book-in's note under the charges (<pkg-bookin-note bk="vm">: use-by date, packages held back).
   Payments: a card-machine sale and "Take a card" go through the shared McPay (js/v2/mc_core/mc_pay.js); the member's "Pay by
   card instead" is the saved-card flow of v2 Invoices. No native <select>, alert, confirm or prompt anywhere.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_packages', {
            url: '/manage_club/packages?tab&locked',
            templateUrl: 'views/v2/mc_packages/list.html',
            controller: 'McPackagesController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', pkgPage: 'list' }
        })
        .state('dashboard.v2.mc_packages_held', {
            url: '/manage_club/packages/members?held_id&f',
            templateUrl: 'views/v2/mc_packages/held.html',
            controller: 'McPackagesController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', pkgPage: 'held' }
        })
        .state('dashboard.v2.mc_package_add', {
            url: '/manage_club/add_package?idea',
            templateUrl: 'views/v2/mc_packages/form.html',
            controller: 'McPackageFormController',
            controllerAs: 'vm',
            data: { mcArea: 'ops', pkgNew: true }
        })
        .state('dashboard.v2.mc_package', {
            url: '/manage_club/edit_package/:package_id',
            templateUrl: 'views/v2/mc_packages/form.html',
            controller: 'McPackageFormController',
            controllerAs: 'vm',
            data: { mcArea: 'ops' }
        })
        .state('dashboard.v2.packages', {
            url: '/my_account/packages',
            templateUrl: 'views/v2/mc_packages/mine.html',
            controller: 'PkgMineController',
            controllerAs: 'vm',
            data: { pkgPage: 'mine' }
        })
        .state('dashboard.v2.packages_offers', {
            url: '/my_account/packages/offers',
            templateUrl: 'views/v2/mc_packages/mine.html',
            controller: 'PkgMineController',
            controllerAs: 'vm',
            data: { pkgPage: 'offer' }
        })
        .state('dashboard.v2.packages_one', {
            url: '/my_account/packages/{held_id:int}',
            templateUrl: 'views/v2/mc_packages/mine.html',
            controller: 'PkgMineController',
            controllerAs: 'vm',
            data: { pkgPage: 'one' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.package', 'dashboard.v2.mc_packages');
    DesignRoutesProvider.map('dashboard.manage_club.add_package', 'dashboard.v2.mc_package_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_package', 'dashboard.v2.mc_package');
    DesignRoutesProvider.classic('dashboard.v2.mc_packages_held', 'dashboard.manage_club.package');
    DesignRoutesProvider.classic('dashboard.v2.packages', 'dashboard.my_account');
    DesignRoutesProvider.classic('dashboard.v2.packages_offers', 'dashboard.my_account');
    DesignRoutesProvider.classic('dashboard.v2.packages_one', 'dashboard.my_account');
}]);

/* ═════════════ PkgData — the office's API (memberships_packages-be.md "Packages (office)") ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('PkgData', PkgData);
PkgData.$inject = ['$http'];
function PkgData($http) {
    function base(club) { return '/api/v1/manage_club/v2/packages/' + (+club || 0); }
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
    return {
        overview: function (club) { return $http.get(base(club)).then(ok, bad); },
        offer: function (club, id) { return $http.get(base(club) + '/offer/' + (+id || 0)).then(ok, bad); },
        addOffer: function (club, body) { return $http.post(base(club) + '/offer', body).then(ok, bad); },
        editOffer: function (club, id, body) { return $http.put(base(club) + '/offer/' + (+id || 0), body).then(ok, bad); },
        delOffer: function (club, id) { return $http['delete'](base(club) + '/offer/' + (+id || 0)).then(ok, bad); },
        held: function (club, p) { return $http.get(base(club) + '/held' + qs(p)).then(ok, bad); },
        one: function (club, id) { return $http.get(base(club) + '/held/' + (+id || 0)).then(ok, bad); },
        act: function (club, id, action, body) { return $http.post(base(club) + '/held/' + (+id || 0) + '/' + action, body || {}).then(ok, bad); },
        sell: function (club, body) { return $http.post(base(club) + '/sell', body).then(ok, bad); },
        gift: function (club, body) { return $http.post(base(club) + '/gift', body).then(ok, bad); },
        rules: function (club, body) { return $http.put(base(club) + '/rules', body).then(ok, bad); },
        /* the members list (members package): finds a member's page (member_id) from their user id */
        memberRow: function (club, q) { return $http.get('/api/v1/manage_club/v2/members/' + (+club || 0) + '/list' + qs({ q: q, per_page: 25 })).then(ok, bad); }
    };
}

/* ═════════════ PkgMine — the member's API (packages/v2/…, signed in; their own packages only) ═════════════ */
app.factory('PkgMine', PkgMine);
PkgMine.$inject = ['$http'];
function PkgMine($http) {
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    return {
        mine: function (club) { return $http.get('/api/v1/packages/v2/mine' + (club ? '?club_id=' + (+club) : '')).then(ok, bad); },
        one: function (id) { return $http.get('/api/v1/packages/v2/mine/' + (+id || 0)).then(ok, bad); },
        sync: function (id) { return $http.post('/api/v1/packages/v2/mine/' + (+id || 0) + '/sync', {}).then(ok, bad); },
        // E2E 21 Nov 2026 (owner's Q26): the account credit covers the sale → paid from credit alone, no card
        payFromCredit: function (id) { return $http.post('/api/v1/packages/v2/mine/' + (+id || 0) + '/pay_from_credit', {}).then(ok, bad); },
        offers: function (club) { return $http.get('/api/v1/packages/v2/offers?club_id=' + (+club || 0)).then(ok, bad); }
    };
}

/* ═════════════ PkgModel — package-world.js on the API's shapes: words, the pass, an offer, the history ═════════════ */
app.factory('PkgModel', PkgModel);
PkgModel.$inject = ['McFmt', 'McPickCore'];
function PkgModel(McFmt, McPickCore) {
    var LASTS = [[3, '3 months'], [6, '6 months'], [12, 'A year'], [24, '2 years'], [0, 'It never runs out']];
    var ICONS = ['fa-box-open', 'fa-graduation-cap', 'fa-user', 'fa-user-friends', 'fa-layer-group', 'fa-exchange-alt', 'fa-moon', 'fa-snowflake', 'fa-sun'];
    /* one icon per history kind (package-world.js LOG + the server's kinds) */
    var LOG = { bought: 'fa-shopping-bag', cancel: 'fa-times', card: 'fa-credit-card', gift: 'fa-gift', time: 'fa-calendar-plus', moved: 'fa-exchange-alt',
        fix: 'fa-pen', edit: 'fa-pen', refund: 'fa-undo', convert: 'fa-undo', failed: 'fa-exclamation-circle', paid: 'fa-check-circle', back: 'fa-reply',
        retry: 'fa-redo', dd: 'fa-university', remind30: 'fa-bell', remind7: 'fa-bell', ran_out: 'fa-hourglass-end', not_paid: 'fa-hourglass-half' };
    var m = {
        LASTS: LASTS, ICONS: ICONS, hm: hm, hrs: hrs, lasts: lasts, typeName: typeName, chips: chips, words: words, inside: inside,
        pass: pass, offer: offer, history: history, status: status, firstOf: firstOf, byHour: byHour, worth: worth, r2: r2, num: num
    };
    return m;

    function num(v) { var x = parseFloat(v); return isNaN(x) ? 0 : x; }
    function r2(n) { return Math.round((n + 1e-9) * 100) / 100; }
    /* "3:30" for what is left (never below nought) */
    function hm(n) { return McFmt.hm(Math.max(0, num(n))); }
    /* "10 hours" for an offer, "2:30 hours" when not whole */
    function hrs(n) { n = num(n); return n % 1 ? McFmt.hm(n) + ' hours' : McFmt.plural(n, 'hour'); }
    function lasts(mo) { mo = +mo || 0; return !mo ? 'No use-by date' : mo === 12 ? 'a year' : mo === 24 ? '2 years' : McFmt.plural(mo, 'month'); }
    function typeName(code, list) { return McPickCore.typeName(list || null, code); }
    function firstOf(name) { return String(name || '').split(' ')[0] || 'The member'; }
    /* the aircraft a package is flown on: "Every Cessna 152 (3)" for a whole type, then single aircraft not covered by one.
       fleet = [{ plane_id, reg, type, c? }] (the club's, or the package's own covered aircraft) */
    function chips(p, fleet) {
        var types = p.types || [], out = [];
        fleet = fleet || [];
        types.forEach(function (t) {
            var regs = fleet.filter(function (a) { return a.type === t; }).map(function (a) { return a.reg; });
            out.push({ type: true, t: 'Every ' + typeName(t, fleet), n: regs.length, title: (regs.length ? regs.join(', ') + ', and any ' : 'Any ') + typeName(t, fleet) + ' the club adds' });
        });
        (p.plane_ids || []).forEach(function (id, i) {
            var a = fleet.filter(function (x) { return +x.plane_id === +id; })[0] || { reg: (p.regs || [])[i], type: '' };
            if (!a.reg || (a.type && types.indexOf(a.type) > -1)) { return; }
            out.push({ reg: a.reg, sub: a.type, c: a.c || '' });
        });
        return out;
    }
    /* "every Cessna 152, G-PKWD" (package-world.js acWords) */
    function words(p, fleet) {
        return chips(p, fleet).map(function (c) { return c.type ? c.t.charAt(0).toLowerCase() + c.t.slice(1) : c.reg; }).join(', ');
    }
    function inside(p) {
        return [num(p.dual) ? hrs(p.dual) + ' of instruction' : '', num(p.solo) ? hrs(p.solo) + ' of self-fly hire' : ''].filter(Boolean).join(' and ');
    }
    /* flown by the hour instead (the server's by_hour, worked out here for the form's draft): dual × (rate + instruction) + solo × rate */
    function byHour(p, fleet, instr) {
        var covered = (fleet || []).filter(function (a) { return (p.types || []).indexOf(a.type) > -1 || (p.plane_ids || []).map(Number).indexOf(+a.plane_id) > -1; });
        if (!covered.length) { return null; }
        var rs = covered.map(function (a) { return num(a.rate); }), lo = Math.min.apply(null, rs), hi = Math.max.apply(null, rs);
        var f = function (rate) { return r2(num(p.dual) * (rate + num(instr)) + num(p.solo) * rate); };
        return { lo: f(lo), hi: f(hi), rate: lo, rate_hi: hi, same: lo === hi, instruction: num(instr) };
    }
    /* what an hour of each kind is worth inside the package (moving hours): solo = (price − dual × diff) ÷ all, dual = solo + diff */
    function worth(p) {
        var n = num(p.dual) + num(p.solo), price = num(p.price), diff = num(p.diff);
        if (!n) { return { dual: 0, solo: 0 }; }
        var solo = (price - num(p.dual) * diff) / n;
        if (solo < 0) { solo = price / n; return { dual: r2(solo), solo: r2(solo) }; }
        return { dual: r2(solo + diff), solo: r2(solo) };
    }
    /* ONE status per held package, as the server says it (PW.status) */
    function status(h) {
        var s = h.status || {};
        return { key: s.key || '', tone: s.tone || 'muted', words: s.words || '', icon: s.icon || 'fa-circle', group: s.group || 'live' };
    }
    /* everything the pass draws, worked out once per held package (o.who = say whose it is) */
    function pass(h, o) {
        o = o || {};
        var st = status(h), left = h.left || { dual: 0, solo: 0, all: 0 }, tot = num(h.dual) + num(h.solo), n = h.days_left, pay = h.pay || {};
        var closed = !!h.closed || st.group === 'done';
        var dead = closed || (pay.state && pay.state !== 'paid') || (n !== null && n !== undefined && n < 0);
        var v = { st: st, cur: o.cur };
        v.ring = ring(tot ? left.all / tot * 100 : 0, closed && !left.all ? '—' : hm(left.all), 'of ' + hm(tot) + ' left',
            st.tone === 'bad' ? 'bad' : st.tone === 'warn' ? 'warn' : dead ? 'off' : '');
        v.cls = (dead ? 'pkg-pass--off ' : '') + (st.tone === 'warn' ? 'pkg-pass--warn' : st.tone === 'bad' ? 'pkg-pass--bad' : '');
        v.who = o.who && h.member ? h.member.name : '';
        v.how = (h.gift ? 'Given by the club' : 'Bought at the desk') + ' ' + McFmt.date(h.bought) + (num(h.price) ? ' · ' + McFmt.money(h.price, o.cur) : '');
        v.chips = chips(h, h.aircraft || []);
        v.hold = null;
        if (!closed) {
            if (pay.state === 'dd') { v.hold = { tone: '', icon: 'fa-lock', b: 'It can’t be flown on yet.', t: 'It was paid by direct debit: the hours unlock when the collection has succeeded' + (pay.clears_about ? ', usually about ' + McFmt.day(pay.clears_about) : '') + '.' }; }
            else if (pay.state === 'failed') { v.hold = { tone: 'bad', icon: 'fa-exclamation-circle', b: 'It can’t be flown on.', t: 'The direct debit for it was returned unpaid' + (pay.failed_on ? ' on ' + McFmt.day(pay.failed_on) : '') + '.' }; }
            else if (pay.state === 'unpaid') { v.hold = { tone: 'bad', icon: 'fa-hourglass-half', b: 'It can’t be flown on yet.', t: 'It hasn’t been paid for: the payment at the desk didn’t go through.' }; }
        }
        v.pots = [];
        if (num(h.dual)) { v.pots.push(pot('dual', left.dual, h.dual)); }
        if (num(h.solo)) { v.pots.push(pot('solo', left.solo, h.solo)); }
        v.clock = clock(h, st, left);
        return v;
    }
    function pot(kind, l, of) {
        l = num(l); of = num(of);
        return { k: kind, ic: kind === 'dual' ? 'fa-user-friends' : 'fa-key', w: kind === 'dual' ? 'Instruction' : 'Self-fly hire', l: hm(l), of: hm(of),
            out: l <= 0, bar: '--v:' + Math.round(of ? Math.max(0, l) / of * 100 : 0) + '%' };
    }
    function ring(pct, big, small, tone) {
        var r = 34, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
        return { style: '--c:' + c.toFixed(1) + ';--o:' + off.toFixed(1), big: big, small: small, tone: tone, long: String(big).length > 4 };
    }
    /* the time it has: bought ● ─── today ▲ ─── ○ use by */
    function clock(h, st, left) {
        if (!h.use_by) { return { open: true, bought: 'Bought ' + McFmt.date(h.bought) }; }
        var n = h.days_left === null || h.days_left === undefined ? McFmt.daysFrom(h.use_by) : +h.days_left;
        var all = Math.max(1, Math.round((McFmt.pd(h.use_by) - McFmt.pd(h.bought)) / 86400000));
        var gone = Math.max(0, Math.min(100, Math.round((all - n) / all * 100)));
        var tone = n < 0 ? 'bad' : (n <= 30 && num(left.all) > 0) ? 'warn' : '';
        return { open: false, useBy: McFmt.dayLong(h.use_by), tone: tone, bar: '--v:' + gone + '%',
            v: n < 0 ? 'Ran out ' + (n === -1 ? 'yesterday' : Math.abs(n) + ' days ago') : n === 0 ? 'Today is the last day' : McFmt.plural(n, 'day') + ' left',
            bought: 'Bought ' + McFmt.date(h.bought), pace: st.group === 'done' ? '' : (h.pace || '') };
    }
    /* an offer as a member sees it (PW.offer). fleet = [{ plane_id, reg, type, rate }]; the server's by_hour / saving when it has them */
    function offer(p, fleet, cur, instr) {
        var b = p.by_hour !== undefined ? p.by_hour : byHour(p, fleet, instr);
        var sv = p.saving !== undefined && p.by_hour !== undefined ? num(p.saving) : (b ? r2(b.lo - num(p.price)) : 0);
        var covered = (fleet || []).filter(function (a) { return (p.types || []).indexOf(a.type) > -1 || (p.plane_ids || []).map(Number).indexOf(+a.plane_id) > -1; });
        return {
            name: p.name, desc: p.desc, icon: p.icon || 'fa-box-open',
            ins: [num(p.dual) ? { ic: 'fa-user-friends', b: hrs(p.dual), t: 'of instruction' } : null, num(p.solo) ? { ic: 'fa-key', b: hrs(p.solo), t: 'of self-fly hire' } : null].filter(Boolean),
            chips: chips(p, fleet), hasAc: covered.length > 0 || (p.types || []).length > 0 || (p.plane_ids || []).length > 0,
            when: +p.months ? lasts(p.months) : '', price: num(p.price) > 0 ? McFmt.money(p.price, cur) : McFmt.money(0, cur).replace(/[\d.,]+/, '—'),
            save: sv > 0 && b ? McFmt.money(sv, cur) + ' less than by the hour' : ''
        };
    }
    /* everything that has happened to a held package, newest first (PW.history); staff also see who did it */
    function history(h, staff, cur) {
        return (h.history || []).map(function (e) {
            var f = e.flight;
            if (e.kind === 'flight' && f) {
                var sup = !!f.supervised, dual = f.kind === 'dual';
                var by = f.instructor && f.instructor.name;
                return { flight: true, id: e.id, day: McFmt.day(f.date), reg: f.reg, type: f.type, kind: dual ? (sup ? 'solo' : 'dual') : 'hire',
                    kic: dual ? (sup ? 'fa-user' : 'fa-user-friends') : 'fa-key', kw: dual ? (sup ? 'Supervised solo' : 'Lesson') : 'Self-fly hire',
                    small: by ? (sup ? 'solo, sent by ' : 'lesson with ') + by : dual ? (sup ? 'supervised solo' : 'lesson') : 'self-fly hire',
                    h: '−' + hm(f.hours), after: hm(f.left_after) + ' of ' + (dual ? 'instruction' : 'hire') + ' left' };
            }
            var t = e.words || '';
            if (e.kind === 'time' && e.to) { t += ': use by ' + McFmt.date(e.to); }
            // E1 (owner, 22 Nov 2026): account credit only, so the server's words say "credit"; one given back "as money"
            // before then keeps its words, and only the office sees how
            if ((e.kind === 'refund' || e.kind === 'convert') && e.amount !== null && e.amount !== undefined) { t += ': ' + McFmt.money(e.amount, cur) + (e.how === 'money' && staff ? ', as money' : ''); }
            if (e.what && /^(moved|back|edit|fix)$/.test(e.kind)) { t += ': ' + e.what; }
            var small = [staff && e.by && e.by.name ? e.by.name : '', e.note || ''].filter(Boolean).join(' · ');
            return { flight: false, id: e.id, day: McFmt.day(String(e.at || '').slice(0, 10)), ic: LOG[e.kind] || 'fa-circle', t: t, small: small };
        });
    }
}

/* {{ hours | pkgHm }} → "3:30" (never below nought) */
app.filter('pkgHm', pkgHmFilter);
pkgHmFilter.$inject = ['PkgModel'];
function pkgHmFilter(PkgModel) { return function (n) { return PkgModel.hm(n); }; }

/* ═════════════ the drawings, shared by the office and the member ═════════════ */
/* <pkg-pass held="h" who="true" cur="'GBP'">foot</pkg-pass> — one held package (PW.pass) */
app.directive('pkgPass', pkgPassDirective);
pkgPassDirective.$inject = ['PkgModel'];
function pkgPassDirective(PkgModel) {
    return {
        restrict: 'E',
        transclude: true,
        scope: { held: '=', who: '=?', cur: '=?', anim: '=?' },
        templateUrl: 'views/v2/mc_packages/_pass.html',
        link: function (scope) {
            scope.$watch(function () { var h = scope.held; return h ? [h.id, h.status && h.status.key, h.left && h.left.all, h.use_by, h.days_left, h.pay && h.pay.state, scope.who ? 1 : 0].join('|') : ''; },
                function () { scope.v = scope.held ? PkgModel.pass(scope.held, { who: scope.who, cur: scope.cur }) : null; });
        }
    };
}
/* <pkg-offer offer="o" fleet="vm.fleet" cur pill="{t, tone, ic}" under="{n, still}" anim i>buttons</pkg-offer> — an offer (PW.offer) */
app.directive('pkgOffer', pkgOfferDirective);
pkgOfferDirective.$inject = ['PkgModel'];
function pkgOfferDirective(PkgModel) {
    return {
        restrict: 'E',
        transclude: true,
        scope: { offer: '=', fleet: '=?', cur: '=?', instr: '=?', pill: '=?', under: '=?', anim: '=?', i: '=?', off: '=?' },
        templateUrl: 'views/v2/mc_packages/_offer.html',
        link: function (scope) {
            scope.$watch(function () { return angular.toJson([scope.offer, (scope.fleet || []).length, scope.instr]); },
                function () { scope.v = scope.offer ? PkgModel.offer(scope.offer, scope.fleet || [], scope.cur, scope.instr) : null; });
        }
    };
}
/* <pkg-history held="h" staff="true" max="7"> — what has happened to it, newest first (PW.history) */
app.directive('pkgHistory', pkgHistoryDirective);
pkgHistoryDirective.$inject = ['PkgModel'];
function pkgHistoryDirective(PkgModel) {
    return {
        restrict: 'E',
        scope: { held: '=', staff: '=?', max: '=?', cur: '=?' },
        templateUrl: 'views/v2/mc_packages/_history.html',
        link: function (scope) {
            scope.$watch(function () { var h = scope.held; return h ? h.id + ':' + (h.history || []).length + ':' + ((h.history || [])[0] || {}).id : ''; }, function () {
                var rows = scope.held ? PkgModel.history(scope.held, scope.staff, scope.cur) : [];
                var max = +scope.max || 0;
                scope.rows = max && rows.length > max ? rows.slice(0, max) : rows;
                scope.more = max && rows.length > max ? rows.length - max : 0;
            });
        }
    };
}

/* <pkg-bookin-note bk="vm"> — the v2 book-in (js/v2/bookin, Charges card): the use-by date of each package this flight
   uses, and the payer's packages that cover it but can't pay (context.packages_held_back: on hold, payment failed, not paid,
   ran out) — "this flight is invoiced as usual". Draws nothing when there is nothing to say. */
app.directive('pkgBookinNote', pkgBookinNoteDirective);
pkgBookinNoteDirective.$inject = ['McFmt', 'PkgModel'];
function pkgBookinNoteDirective(McFmt, PkgModel) {
    var WHY = {
        on_hold: 'is on hold until the direct debit for it has been collected',
        payment_failed: 'can’t be used: the direct debit for it was returned unpaid',
        not_paid: 'can’t be used: it hasn’t been paid for yet',
        ran_out: 'ran out'
    };
    return {
        restrict: 'E',
        scope: { bk: '=' },
        template:
            '<div class="pkg-bkn" ng-if="used.length || back.length" data-e2e="pkg-bookin-note">' +
            '  <div class="pkg-bkn__row" ng-repeat="u in used track by u.id"><i class="fas fa-box-open"></i><span><b>{{ u.title }}</b>: {{ u.left }} {{ u.kind }} left after this flight{{ u.by ? ", to fly by " + u.by : ", no use-by date" }}.</span></div>' +
            '  <div class="pkg-bkn__row pkg-bkn__row--held" ng-repeat="b in back track by b.id" ng-class="{\'pkg-bkn__row--bad\': b.bad}"><i class="fas" ng-class="b.ic"></i><span>Your package <b>{{ b.title }}</b> {{ b.why }}: this flight is invoiced as usual.</span></div>' +
            '</div>',
        link: function (scope) {
            scope.used = []; scope.back = [];
            scope.$watch(function () {
                var bk = scope.bk || {}, q = bk.quote || {}, c = bk.ctx || {};
                return angular.toJson([(q.packages_used || []).map(function (p) { return [p.member_package_id, p.hours, p.remaining_after, p.hours_type]; }),
                    (c.packages || []).map(function (p) { return [p.member_package_id, p.use_by]; }), c.packages_held_back || []]);
            }, function () {
                var bk = scope.bk || {}, q = bk.quote || {}, c = bk.ctx || {};
                var by = {};
                (c.packages || []).forEach(function (p) { by[p.member_package_id] = p; });
                scope.used = (q.packages_used || []).map(function (p) {
                    var cp = by[p.member_package_id] || {};
                    return { id: p.member_package_id, title: p.title, left: PkgModel.hm(p.remaining_after), kind: p.hours_type === 'dual' ? 'of instruction' : 'of self-fly hire',
                        by: cp.use_by ? McFmt.dayLong(cp.use_by) : '' };
                });
                scope.back = (c.packages_held_back || []).map(function (b) {
                    var why = WHY[b.why] || 'can’t be used';
                    if (b.why === 'ran_out' && b.use_by) { why += ' on ' + McFmt.dayLong(b.use_by); }
                    return { id: b.member_package_id, title: b.title, why: why, bad: b.why !== 'on_hold', ic: b.why === 'on_hold' ? 'fa-lock' : b.why === 'ran_out' ? 'fa-hourglass-end' : 'fa-exclamation-circle' };
                });
            });
        }
    };
}

/* ═════════════ PkgHome — the v2 My Account home: a Packages tile and "Needs you" chips (packages/v2/mine notices) ═════════════
   PkgHome.load() → promise of { tile: {k, t, ic, state, s, tone} | null, chips: [{key, tone, title, sub, go, label, icon}] } —
   never rejects; nothing when the member holds no package. */
app.factory('PkgHome', PkgHome);
PkgHome.$inject = ['PkgMine', 'McFmt', 'PkgModel'];
function PkgHome(PkgMine, McFmt, PkgModel) {
    /* the packages that can't be flown on now, in the "Needs you" order; the tile says so in the chip's tone (owner: on hold
       must be obvious everywhere) — never "0:00 left to fly" for hours that are only held back */
    var BACK = {
        failed: { n: 0, tone: 'bad', icon: 'fa-exclamation-circle', s: function (l) { return 'Payment failed: ' + PkgModel.hm(l) + ' can’t be flown on'; } },
        on_hold: { n: 1, tone: 'info', icon: 'fa-lock', s: function (l) { return PkgModel.hm(l) + ' on hold until the direct debit is collected'; } },
        not_paid: { n: 2, tone: 'bad', icon: 'fa-hourglass-half', s: function (l) { return 'Not paid yet: ' + PkgModel.hm(l) + ' can’t be flown on'; } },
        ran_out: { n: 3, tone: 'bad', icon: 'fa-hourglass-end', s: function (l, hs) {
            var days = hs.map(function (h) { return h.use_by || ''; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
            return (hs.length === 1 && days.length === 1 ? 'Ran out on ' + McFmt.day(days[0]) : McFmt.plural(hs.length, 'package') + ' ran out') + ': ' + PkgModel.hm(l) + ' not flown';
        } }
    };
    var TONE = { bad: 3, warn: 2, info: 1 };
    return { load: load, line: line };
    /* the tile's line: what can be flown (running out first), then what is held back; tone = the most serious of the two */
    function line(open) {
        var hrs = function (hs) { return hs.reduce(function (n, h) { return n + PkgModel.num(h.left && h.left.all); }, 0); };
        var usable = open.filter(function (h) { return h.usable; });
        var soon = usable.filter(function (h) { return h.use_by && h.days_left !== null && h.days_left !== undefined && h.days_left <= 30 && PkgModel.num(h.left && h.left.all) > 0; })
            .sort(function (a, b) { return a.days_left - b.days_left; })[0];
        var parts = [], tone = soon ? 'warn' : '', icon = soon ? 'fa-exclamation-circle' : '';
        if (soon) { parts.push(PkgModel.hm(soon.left.all) + ' to fly by ' + McFmt.day(soon.use_by)); }
        else if (usable.length) { parts.push(PkgModel.hm(hrs(usable)) + ' left to fly'); }
        var kinds = Object.keys(BACK).filter(function (k) { return open.some(function (h) { return !h.usable && (h.status || {}).key === k; }); })
            .sort(function (a, b) { return BACK[a].n - BACK[b].n; });
        if (kinds.length) {
            var k = kinds[0], hs = open.filter(function (h) { return !h.usable && (h.status || {}).key === k; });
            var others = open.filter(function (h) { return !h.usable && kinds.indexOf((h.status || {}).key) > 0; }).length;
            parts.push(BACK[k].s(hrs(hs), hs) + (others ? ' · ' + others + ' more can’t be flown on' : ''));
            kinds.forEach(function (x) { if ((TONE[BACK[x].tone] || 0) > (TONE[tone] || 0)) { tone = BACK[x].tone; icon = BACK[x].icon; } });
        }
        if (!parts.length) { parts.push(open.length ? ((open[0].status || {}).words || 'Finished') : 'Finished'); }
        return { s: parts.join(' · '), tone: tone, icon: icon };
    }
    function load() {
        return PkgMine.mine().then(function (d) {
            if (!d || !d.success || !angular.isArray(d.items) || !d.items.length) { return { tile: null, chips: [] }; }
            var open = d.items.filter(function (h) { return (h.status || {}).group !== 'done'; });
            var ln = line(open);
            var tile = { k: 'packages', t: 'Packages', ic: 'fa-box-open', state: 'dashboard.v2.packages', s: ln.s, tone: ln.tone, toneIcon: ln.icon };
            var chips = (d.notices || []).map(function (n) {
                var name = '“' + n.name + '”';
                var c = { key: 'pkg_' + n.kind, go: 'dashboard.v2.packages', icon: 'fa-box-open', label: 'Open it' };
                if (n.kind === 'failed') { return angular.extend(c, { tone: 'bad', title: name + ': the direct debit failed', sub: 'You can’t fly on it until it is paid', label: n.can_pay_by_card ? 'Pay by card' : 'Open it', icon: 'fa-exclamation-circle' }); }
                if (n.kind === 'on_hold') { return angular.extend(c, { tone: 'info', title: name + ' is on hold', sub: 'It unlocks once the direct debit is collected' + (n.clears_about ? ', usually about ' + McFmt.day(n.clears_about) : ''), icon: 'fa-lock' }); }
                if (n.kind === 'not_paid') { return angular.extend(c, { tone: 'bad', title: name + ' isn’t paid for yet', sub: 'Ask at the desk to take the payment', icon: 'fa-hourglass-half' }); }
                if (n.kind === 'ran_out') { return angular.extend(c, { tone: 'bad', title: name + ' ran out', sub: PkgModel.hm(n.left) + ' not flown: only the club can give more time', icon: 'fa-hourglass-end' }); }
                return angular.extend(c, { tone: 'warn', title: PkgModel.hm(n.left) + ' to fly on ' + name, sub: 'By ' + McFmt.dayLong(n.use_by) + ': ' + McFmt.plural(+n.days_left || 0, 'day') + ' left', label: 'Open it', icon: 'fa-hourglass-half' });
            });
            return { tile: tile, chips: chips };
        }, function () { return { tile: null, chips: [] }; });
    }
}

/* ═════════════ the office: Packages (list) and Members' packages (held) — one controller, two pages ═════════════
   The page bar, the four tiles and "Needs you" come from the one overview read; the held list is paged on the server.
   Every dialog of the mockup's overlay lives here: Sell a package (card machine → the shared reader, direct debit, cash or
   transfer), Give one, Give more time, Move hours, Refund / Convert what is left, How packages work, Take a card (McPay). */
app.controller('McPackagesController', McPackagesController);
McPackagesController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$document', '$http', 'McClub', 'McFmt', 'McFleet', 'McPay', 'McPayData', 'McPickLists', 'PkgData', 'PkgModel', 'ToastService', 'McCreditOff'];
function McPackagesController($scope, $state, $stateParams, $timeout, $document, $http, McClub, McFmt, McFleet, McPay, McPayData, McPickLists, PkgData, PkgModel, ToastService, McCreditOff) {
    var vm = this, PER = 25, qTimer = null;
    vm.page = ($state.current.data && $state.current.data.pkgPage) || 'list';
    vm.club = McClub.id('ops');
    vm.P = PkgModel;
    vm.fmt = McFmt;
    vm.loading = true;
    vm.err = null;
    vm.d = null;
    vm.offers = [];
    vm.fleet = [];
    vm.tiles = [];
    vm.needs = undefined;
    vm.f = /^(all|needs|soon|wait|live|ran|done)$/.test($stateParams.f || '') ? $stateParams.f : 'all';
    vm.q = '';
    vm.rows = [];
    vm.total = 0;
    vm.listBusy = false;
    vm.open = null;          // the held id open in place
    vm.one = {};             // held id → the full held package (with its history)
    vm.flash = null;
    vm.confirm = null;
    vm.dlg = null;
    vm.locked = !!$stateParams.locked;
    vm.who = [
        ['ops', 'sell or give a package, see every member’s, give more time, move hours, refund or convert'],
        ['manager', 'all of that, and add, change or delete a package'],
        ['superadmin', 'all of that, and add, change or delete a package'],
        ['instructor', 'see what their own students have left', 'part'],
        ['member', 'see their own, under My Account → Packages; they buy one at the desk', 'part']
    ];
    vm.FILTERS = [['all', 'All'], ['needs', 'Needs you'], ['soon', 'Running out'], ['wait', 'On hold'], ['live', 'In use'], ['ran', 'Ran out'], ['done', 'Finished']];

    vm.cur = function () { return (vm.d && vm.d.currency) || McClub.currency(vm.club) || 'GBP'; };
    vm.money = function (n) { return McFmt.money(n, vm.cur()); };
    vm.retry = function () { load(true); };
    vm.go = function (p) { $state.go(p === 'held' ? 'dashboard.v2.mc_packages_held' : 'dashboard.v2.mc_packages', {}); };
    vm.add = function (idea) { $state.go('dashboard.v2.mc_package_add', { idea: idea || null }); };
    vm.edit = function (o) { $state.go('dashboard.v2.mc_package', { package_id: o.id }); };
    vm.tile = tile;
    vm.needGo = needGo;
    vm.setF = setF;
    vm.search = search;
    vm.reset = function () { vm.q = ''; setF('all'); };
    vm.more = function () { loadHeld(true); };
    vm.row = row;
    vm.memberPage = memberPage;
    vm.leftTxt = function (h) { return h.closed ? '—' : PkgModel.hm(h.left && h.left.all); };

    if (vm.page === 'list' && $stateParams.tab === 'held') { $state.go('dashboard.v2.mc_packages_held', {}, { location: 'replace' }); return; }
    load();
    var focusId = +$stateParams.held_id || 0;

    /* ── reads ── */
    function load(again) {
        if (!again) { vm.loading = true; }
        vm.err = null;
        return PkgData.overview(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = refusal(d); return; }
            vm.d = d;
            vm.offers = (d.offers || []).map(function (o) {
                o._pill = o.on_sale ? { t: 'On sale', tone: 'good', ic: 'fa-check-circle' } : { t: 'No longer sold', tone: 'muted' };
                o._under = { n: +o.holding || 0, still: PkgModel.num(o.still_to_fly) };
                return o;
            });
            vm.fleet = (d.fleet || []).slice();
            colours();
            vm.instr = d.instruction ? d.instruction.rate : 0;
            vm.can = d.can || {};
            buildTop(d);
            if (vm.page === 'held') {
                if (focusId) { vm.f = 'all'; vm.q = ''; }
                loadHeld(false).then(function () { if (focusId) { openFocus(focusId); focusId = 0; } });
            }
        });
    }
    function colours() {
        McFleet.list(vm.club).then(function (list) {
            var by = {};
            (list || []).forEach(function (a) { by[String(a.id)] = a; });
            vm.fleet = vm.fleet.map(function (a) { var x = by[String(a.plane_id)]; return angular.extend({}, a, { c: x ? x.c : '', model: x ? x.model : '' }); });
        });
    }
    function refusal(d) {
        if (d && d.error === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Packages are for Ops staff, admins and super admins.' }; }
        if (d && d.error === 'NOT_A_MEMBER') { return { icon: 'fa-lock', title: 'Not a member here', text: d.message || 'You are not a member of this club.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'Packages could not be loaded', text: (d && d.message) || 'Try again in a moment.', retry: true };
    }
    function buildTop(d) {
        var t = d.tiles || {}, still = t.still || {}, soon = t.soon || {}, year = t.year || {}, ran = t.ran || {}, held = vm.page === 'held';
        vm.tiles = [
            { act: 'live', on: held && vm.f === 'live', icon: 'fa-plane', k: 'Still to fly', v: PkgModel.hm(still.hours), s: vm.money(still.value || 0) + ' paid for and not yet flown' },
            { act: 'soon', on: held && vm.f === 'soon', tone: soon.count ? 'attn' : '', icon: 'fa-hourglass-half', k: 'Running out in 30 days', v: String(+soon.count || 0), s: soon.count ? PkgModel.hm(soon.hours) + ' still on them' : 'Nobody is close' },
            { icon: 'fa-cash-register', k: 'Sold in the last year', v: vm.money(year.value || 0), s: McFmt.plural(+year.count || 0, 'package') },
            { act: 'ran', on: held && vm.f === 'ran', icon: 'fa-hourglass-end', k: 'Ran out unflown', v: PkgModel.hm(ran.hours), s: ran.count ? McFmt.plural(+ran.count, 'package') + ': the hours are lost' : 'None' }
        ];
        var c = d.counts || {};
        vm.counts = c;
        vm.onSale = vm.offers.filter(function (o) { return o.on_sale; }).length;
        vm.heldOpen = Math.max(0, (+c.all || 0) - (+c.done || 0) - (+c.ran || 0));
        vm.needs = vm.offers.length ? (d.needs || []).map(function (n) {
            var txt = String(n.text || ''), i = txt.indexOf(': '), s = i > -1 ? txt.slice(i + 2) : '';
            return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: i > -1 ? txt.slice(0, i) : txt, s: s ? s.charAt(0).toUpperCase() + s.slice(1) : '',
                go: n.status === 'failed' ? 'Sort it' : 'Open it', held_id: n.held_id || (n.params && n.params.held_id) };
        }) : undefined;
        vm.chips = vm.FILTERS.filter(function (x) { return x[0] === 'all' || vm.f === x[0] || +c[x[0]] > 0; })
            .map(function (x) { return { f: x[0], t: x[1], n: x[0] === 'all' ? +c.all || 0 : +c[x[0]] || 0, attn: x[0] === 'needs' }; });
    }
    function loadHeld(more) {
        var page = more ? vm.pageNo + 1 : 1;
        if (more) { vm.moreBusy = true; } else { vm.listBusy = true; }
        return PkgData.held(vm.club, { f: vm.f, q: vm.q.trim(), page: page, per_page: PER }).then(function (d) {
            vm.listBusy = false; vm.moreBusy = false;
            if (!d || d.success === false) {
                if (!more) { vm.rows = []; vm.total = 0; }
                ToastService.warning('The list could not be loaded', (d && d.message) || 'Try again in a moment.');
                return;
            }
            vm.pageNo = +d.page || page;
            vm.total = +d.total || 0;
            vm.rows = more ? vm.rows.concat(d.items || []) : (d.items || []);
            if (d.counts) { vm.d.counts = d.counts; }
            if (d.tiles) { vm.d.tiles = d.tiles; }
            if (d.needs) { vm.d.needs = d.needs; }
            buildTop(vm.d);
        });
    }
    function setF(f) {
        vm.f = vm.f === f && f !== 'all' ? 'all' : f;
        vm.open = null;
        if (vm.page !== 'held') { $state.go('dashboard.v2.mc_packages_held', { f: vm.f }); return; }
        buildTop(vm.d);
        loadHeld(false);
    }
    function tile(item) {
        if (!item || !item.act) { return; }
        if (vm.page !== 'held') { $state.go('dashboard.v2.mc_packages_held', { f: item.act }); return; }
        setF(item.act);
    }
    function search() {
        if (qTimer) { $timeout.cancel(qTimer); }
        qTimer = $timeout(function () { vm.open = null; loadHeld(false); }, 300);
    }
    function needGo(item) {
        var id = +item.held_id || 0;
        if (!id) { return; }
        if (vm.page !== 'held') { $state.go('dashboard.v2.mc_packages_held', { held_id: id }); return; }
        vm.f = 'all'; vm.q = '';
        buildTop(vm.d);
        loadHeld(false).then(function () { openFocus(id); });
    }
    /* open one held package in place (and bring it in when the page does not have it) */
    function openFocus(id) {
        PkgData.one(vm.club, id).then(function (d) {
            if (!d || !d.success || !d.held) { ToastService.warning('That package could not be opened', (d && d.message) || 'It may belong to another club.'); return; }
            vm.one[id] = d.held;
            if (!vm.rows.some(function (r) { return +r.id === id; })) { vm.rows.unshift(d.held); }
            else { vm.rows = vm.rows.map(function (r) { return +r.id === id ? d.held : r; }); }
            vm.open = id; flashRow(id); scrollTo(id);
        });
    }
    function row(h) {
        if (vm.open === h.id) { vm.open = null; vm.confirm = null; return; }
        vm.open = h.id; vm.confirm = null; vm.anim = h.id;
        PkgData.one(vm.club, h.id).then(function (d) { if (d && d.success && d.held) { vm.one[h.id] = d.held; } });
    }
    function refreshOne(id, flash) {
        return PkgData.one(vm.club, id).then(function (d) {
            if (d && d.success && d.held) {
                vm.one[id] = d.held;
                vm.rows = vm.rows.map(function (r) { return +r.id === +id ? d.held : r; });
            }
            if (flash) { flashRow(id); }
            load(true);
        });
    }
    function flashRow(id) { vm.flash = id; $timeout(function () { if (vm.flash === id) { vm.flash = null; } }, 1400); }
    function scrollTo(id) { $timeout(function () { var el = document.getElementById('pkg-h-' + id); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 120); }
    function memberPage(h) {
        var m = h.member || {};
        PkgData.memberRow(vm.club, m.name || '').then(function (d) {
            var r = ((d && d.rows) || []).filter(function (x) { return +x.user_id === +m.user_id; })[0];
            if (r && r.member_id) { $state.go('dashboard.v2.mc_member', { member_id: r.member_id }); }
            else { $state.go('dashboard.v2.mc_members', { q: m.name || '' }); }
        });
    }
    vm.heldOf = function (id) { return vm.one[id] || vm.rows.filter(function (r) { return +r.id === +id; })[0] || null; };

    /* ═════ dialogs ═════ */
    vm.close = function () { if (vm.dlgBusy()) { return; } vm.dlg = null; };
    vm.dlgBusy = function () { return !!(vm.sl && vm.sl.stage === 'busy' && vm.dlg === 'sell') || !!vm.acting; };
    function onKey(e) { if ((e.which || e.keyCode) === 27 && vm.dlg) { $scope.$applyAsync(vm.close); } else if ((e.which || e.keyCode) === 27 && vm.confirm) { $scope.$applyAsync(function () { vm.confirm = null; }); } }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () { $document.off('keydown', onKey); if (qTimer) { $timeout.cancel(qTimer); } });
    function inline(d) { ToastService.handledInline(); return (d && d.message) || 'That didn’t work. Try again in a moment.'; }

    /* the member picker: the first 25 current members, then the server's search as you type */
    var memNames = {};
    function seedMembers() {
        vm.memList = vm.memList || [];
        $http.get('/api/v1/members/search/' + (+vm.club || 0) + '?q=&limit=25').then(function (res) {
            var d = (res && res.data) || {};
            vm.memList = (d.members || []).map(memItem);
            vm.memMore = d.more ? 'Showing ' + vm.memList.length + ' members: type a name to find the rest' : '';
        }, function () { vm.memList = []; });
    }
    function memItem(m) {
        var name = m.name || ((m.first_name || '') + ' ' + (m.last_name || '')).trim(), v = String(m.user_id || m.id);
        memNames[v] = name;
        return { v: v, t: name, s: m.membership_name || 'Member', q: m.email || '', av: 'member' };
    }
    var search25 = McPickLists.memberSearch(vm.club);
    vm.findMember = function (q) {
        return search25(q).then(function (r) {
            var items = angular.isArray(r) ? r : (r && r.items) || [];
            items.forEach(function (x) { memNames[String(x.v)] = x.t; });
            return r;
        });
    };
    function pkgList() {
        return vm.offers.map(function (o) {
            return { v: String(o.id), t: o.name, ic: o.icon || 'fa-box-open', s: PkgModel.inside(o), r: vm.money(o.price), off: o.on_sale ? '' : 'No longer sold' };
        });
    }
    vm.offerOf = function (id) { return vm.offers.filter(function (o) { return String(o.id) === String(id); })[0] || null; };
    vm.nameOf = function (v) { return memNames[String(v)] || ''; };
    vm.byDate = function (o) { return o && +o.months ? McFmt.addMonths(McFmt.today(), +o.months) : ''; };
    vm.acWords = function (o) { return o ? PkgModel.words(o, vm.fleet) : ''; };

    /* ── Sell a package at the desk ── */
    vm.sell = function (o) {
        var on = vm.offers.filter(function (x) { return x.on_sale; });
        if (!on.length) { ToastService.warning('Add a package first', 'Nothing is on sale yet.'); return; }
        vm.pkgList = pkgList();
        vm.sl = { who: '', pid: String((o && o.on_sale ? o : on[0]).id), how: '', ok: false, err: null, msg: '', stage: 'form', step: 0,
            machine: { checking: true, has: false, online: false, msg: '' } };
        seedMembers();
        vm.dlg = 'sell';
        McPayData.machine(vm.club).then(function (m) {
            var M = vm.sl && vm.sl.machine; if (!M) { return; }
            M.checking = false; M.has = !!(m && m.has); M.online = !!(m && m.online); M.msg = (m && m.message) || '';
            if (!vm.sl.how) { vm.sl.how = M.has && M.online ? 'machine' : 'cash'; }
        });
        $timeout(function () { var el = document.getElementById('pkg-sl-q'); if (el && window.innerWidth > 768) { el.focus(); } }, 120);
    };
    vm.slPkg = function () { if (vm.sl) { vm.sl.ok = false; vm.sl.err = vm.sl.err === 'ok' ? null : vm.sl.err; } };
    vm.slHow = function (h) { var L = vm.sl; if (h === 'machine' && !(L.machine.has && L.machine.online)) { return; } L.how = h; L.msg = ''; if (L.err === 'how') { L.err = null; } };
    vm.slBtn = function () {
        var L = vm.sl, o = L && vm.offerOf(L.pid); if (!o) { return 'Sell it'; }
        var p = vm.money(o.price);
        return L.how === 'machine' ? 'Take ' + p + ' on the card machine' : L.how === 'dd' ? 'Sell it · ' + p + ' by direct debit' : 'Sell it · ' + p + ' received';
    };
    // the runway's steps, one list per way to pay (the same array every digest: <ta-runway steps> is a two-way binding)
    var SELL_STEPS = { machine: ['Raising the invoice', 'Sending it to the card machine'], dd: ['Raising the invoice', 'Adding it to the direct debit', 'Putting the package on hold'],
        cash: ['Raising the invoice', 'Recording the payment', 'Adding the hours'] };
    vm.slSteps = function () { return SELL_STEPS[(vm.sl && vm.sl.how) || 'cash'] || SELL_STEPS.cash; };
    vm.slGo = function () {
        var L = vm.sl, o = vm.offerOf(L.pid);
        if (L.stage === 'busy' || !o) { return; }
        L.msg = '';
        if (!L.who) { L.err = 'who'; return; }
        if (!L.how) { L.err = 'how'; return; }
        if (+o.months && !L.ok) { L.err = 'ok'; return; }
        L.stage = 'busy'; L.step = 0;
        var steps = vm.slSteps().length, started = Date.now();
        var tick = function () { if (vm.sl === L && L.stage === 'busy' && L.step < steps - 1) { L.step++; L.timer = $timeout(tick, 650); } };
        L.timer = $timeout(tick, 650);
        PkgData.sell(vm.club, { user_id: +L.who, package_id: +L.pid, how: L.how, told: !!L.ok }).then(function (d) {
            var wait = Math.max(0, 1300 - (Date.now() - started));
            $timeout(function () {
                if (L.timer) { $timeout.cancel(L.timer); }
                if (vm.sl !== L) { return; }
                if (!d || !d.success) { L.stage = 'form'; slRefused(L, d); return; }
                L.step = steps;
                var h = d.held || {}, name = vm.nameOf(L.who) || (h.member && h.member.name) || 'the member', first = PkgModel.firstOf(name);
                vm.dlg = null;
                if (L.how === 'machine' && d.invoice) {
                    vm.reader = { club_id: vm.club, user_id: +L.who, invoice_ids: [d.invoice.id], amount: d.invoice.total, what: 'Package: ' + o.name, name: name, first: first, held_id: h.id };
                    return;
                }
                if (L.how === 'dd') { ToastService.success('Sold', 'It is on hold until the direct debit has been collected' + (h.pay && h.pay.clears_about ? ', usually about ' + McFmt.day(h.pay.clears_about) : '') + '.'); }
                else { ToastService.success('Sold', first + ' can fly on it now.'); }
                showHeld(h.id);
            }, wait);
        });
    };
    function slRefused(L, d) {
        var e = d && d.error, f = d && d.field;
        if (e === 'NOT_A_MEMBER' || (e === 'VALIDATION_ERROR' && f === 'user_id')) { L.err = 'who'; L.whoMsg = inline(d); return; }
        if (e === 'TOLD_REQUIRED') { L.err = 'ok'; inline(d); return; }
        if (e === 'NO_GOCARDLESS' || e === 'NO_MANDATE' || (e === 'VALIDATION_ERROR' && f === 'how')) { L.err = 'how'; L.msg = inline(d); return; }
        L.msg = inline(d);
    }
    /* the reader (the shared McPay card machine) for a card-machine sale */
    vm.readerPaid = function () {
        var R = vm.reader; if (!R) { return; }
        PkgData.act(vm.club, R.held_id, 'sync').then(function () { ToastService.success('Paid', R.first + ' can fly on it now.'); });
    };
    vm.readerClosed = function (how, err) {
        var R = vm.reader; vm.reader = null;
        if (!R) { return; }
        if (how !== 'done') { ToastService.warning('Sold, not paid yet', (err ? err + ' ' : '') + R.first + '’s package can’t be flown on until it is paid: take a card from the package, or cancel the sale.'); }
        showHeld(R.held_id);
    };
    function showHeld(id) {
        if (vm.page !== 'held') { $state.go('dashboard.v2.mc_packages_held', { held_id: id }); return; }
        vm.f = 'all'; vm.q = '';
        buildTop(vm.d);
        load(true).then(function () { loadHeld(false).then(function () { openFocus(id); }); });
    }

    /* ── Give one (no sale) ── */
    vm.gift = function () {
        var on = vm.offers.filter(function (x) { return x.on_sale; });
        if (!on.length) { ToastService.warning('Add a package first', 'Nothing is on sale yet.'); return; }
        vm.pkgList = pkgList();
        vm.gf = { who: '', pid: String(on[0].id), why: '', ok: false, err: null, msg: '' };
        seedMembers();
        vm.dlg = 'gift';
    };
    vm.gfGo = function () {
        var G = vm.gf, o = vm.offerOf(G.pid);
        if (!o || vm.acting) { return; }
        G.msg = '';
        if (!G.who) { G.err = 'who'; return; }
        if (!String(G.why || '').trim()) { G.err = 'why'; return; }
        if (+o.months && !G.ok) { G.err = 'ok'; return; }
        vm.acting = true;
        PkgData.gift(vm.club, { user_id: +G.who, package_id: +G.pid, why: G.why.trim(), told: !!G.ok }).then(function (d) {
            vm.acting = false;
            if (!d || !d.success) {
                var e = d && d.error, f = d && d.field;
                if (e === 'NOT_A_MEMBER' || f === 'user_id') { G.err = 'who'; G.whoMsg = inline(d); return; }
                if (f === 'why') { G.err = 'why'; inline(d); return; }
                if (e === 'TOLD_REQUIRED') { G.err = 'ok'; inline(d); return; }
                G.msg = inline(d); return;
            }
            vm.dlg = null;
            var name = vm.nameOf(G.who) || 'The member';
            ToastService.success('Given', PkgModel.firstOf(name) + ' has “' + o.name + '”, and has been told.');
            showHeld(d.held && d.held.id);
        });
    };

    /* ── Give more time ── */
    vm.time = function (h) { vm.tm = { h: h, add: 1, why: '', err: false, msg: '' }; vm.dlg = 'time'; };
    vm.tmTo = function () {
        var M = vm.tm; if (!M) { return ''; }
        var base = !M.h.use_by || M.h.use_by < McFmt.today() ? McFmt.today() : M.h.use_by;
        return McFmt.addMonths(base, M.add);
    };
    vm.tmRan = function () { var M = vm.tm; return !!(M && M.h.use_by && M.h.use_by < McFmt.today()); };
    vm.tmGo = function () {
        var M = vm.tm; if (vm.acting) { return; }
        if (!String(M.why || '').trim()) { M.err = true; return; }
        vm.acting = true;
        PkgData.act(vm.club, M.h.id, 'time', { months: M.add, why: M.why.trim() }).then(function (d) {
            vm.acting = false;
            if (!d || !d.success) { if (d && d.field === 'why') { M.err = true; inline(d); return; } M.msg = inline(d); return; }
            vm.dlg = null;
            var to = d.held && d.held.use_by ? McFmt.date(d.held.use_by) : McFmt.date(vm.tmTo());
            ToastService.success('More time given', PkgModel.firstOf(M.h.member && M.h.member.name) + ' has until ' + to + ', and has been told.');
            refreshOne(M.h.id, true);
        });
    };

    /* ── Move hours between the two kinds (the value stays the same) ── */
    vm.move = function (h) { vm.mv = { h: h, d: 0, msg: '' }; vm.dlg = 'move'; };
    vm.mvCalc = function () {
        var V = vm.mv; if (!V) { return null; }
        var h = V.h, w = h.worth || PkgModel.worth(h), L = h.left || {}, ratio = PkgModel.num(w.solo) ? PkgModel.num(w.dual) / PkgModel.num(w.solo) : 1;
        var dual = PkgModel.r2(PkgModel.num(L.dual) + V.d), solo = PkgModel.r2(PkgModel.num(L.solo) - V.d * ratio);
        return { w: w, ratio: ratio, dual: dual, solo: solo, canUp: solo - 0.5 * ratio >= -0.001, canDown: dual - 0.5 >= -0.001, half: PkgModel.hm(0.5 * ratio), L: L };
    };
    vm.mvStep = function (n) { var c = vm.mvCalc(); if ((n > 0 && !c.canUp) || (n < 0 && !c.canDown)) { return; } vm.mv.d = PkgModel.r2(vm.mv.d + n * 0.5); };
    vm.mvGo = function () {
        var V = vm.mv; if (!V.d || vm.acting) { return; }
        vm.acting = true;
        PkgData.act(vm.club, V.h.id, 'move', { dual: V.d }).then(function (d) {
            vm.acting = false;
            if (!d || !d.success) { V.msg = inline(d); return; }
            vm.dlg = null;
            ToastService.success('Moved', PkgModel.firstOf(V.h.member && V.h.member.name) + ' has been told.');
            refreshOne(V.h.id, true);
        });
    };

    /* ── Refund the package, or convert what is left of one that ran out: ACCOUNT CREDIT ONLY (owner, 22 Nov 2026, E1:
          "credit only for now"; the server refuses anything else, CREDIT_ONLY). A club that pays the money back itself does
          it outside ToAviate and then takes it off the credit (McCreditOff, js/v2/mc_money). ── */
    vm.refund = function (h) {
        vm.rf = { h: h, amount: PkgModel.num(h.refund_due).toFixed(2), why: '', err: null, msg: '', ran: !!(h.can && h.can.convert) && !(h.can && h.can.refund), gift: !PkgModel.num(h.price) };
        if (vm.rf.gift) { vm.rf.amount = '0.00'; }
        vm.dlg = 'refund';
    };
    vm.rfAmt = function () { return parseFloat(vm.rf && vm.rf.amount); };
    vm.rfOk = function () { var a = vm.rfAmt(); return a >= 0 && a <= PkgModel.num(vm.rf.h.price) + 0.001; };
    vm.rfChanged = function () { return Math.abs(vm.rfAmt() - PkgModel.num(vm.rf.h.refund_due)) > 0.004 || !vm.rfOk(); };
    vm.rfReset = function () { vm.rf.amount = PkgModel.num(vm.rf.h.refund_due).toFixed(2); vm.rf.err = null; };
    vm.rfGo = function () {
        var R = vm.rf, amt = R.gift ? 0 : vm.rfAmt();
        if (vm.acting) { return; }
        if (!R.gift && !vm.rfOk()) { R.err = 'amount'; return; }
        if (!String(R.why || '').trim()) { R.err = 'why'; return; }
        vm.acting = true;
        PkgData.act(vm.club, R.h.id, 'refund', { amount: amt, why: R.why.trim() }).then(function (d) {
            vm.acting = false;
            if (!d || !d.success) {
                if (d && d.field === 'amount') { R.err = 'amount'; inline(d); return; }
                if (d && d.field === 'why') { R.err = 'why'; inline(d); return; }
                R.msg = inline(d); return;
            }
            vm.dlg = null;
            var first = PkgModel.firstOf(R.h.member && R.h.member.name);
            ToastService.success('Closed', !(amt > 0) ? 'The package is closed.' : vm.money(amt) + ' is on ' + first + '’s account credit.');
            refreshOne(R.h.id, true);
        });
    };
    /* a package closed to account credit: the club may pay the money back itself, outside ToAviate, and then take it off the
       credit (E1, 22 Nov 2026; the shared McCreditOff dialog, js/v2/mc_money) */
    vm.creditNote = function (h) {
        var c = h && h.closed;
        return !!(c && (c.kind === 'refunded' || c.kind === 'converted') && c.how !== 'money' && PkgModel.num(c.amount) > 0);
    };
    vm.creditOff = function (h) {
        if (!h || !h.member) { return; }
        McCreditOff.open({ club_id: vm.club, user_id: h.member.user_id, name: h.member.name, amount: h.closed && h.closed.amount,
            reason: 'Package “' + h.name + '”' });
    };

    /* ── Take a card instead / now (the shared McPay), ask the bank again, cancel the sale ── */
    vm.card = function (h) {
        if (vm.acting) { return; }
        vm.acting = true;
        PkgData.act(vm.club, h.id, 'card').then(function (d) {
            vm.acting = false;
            if (!d || !d.success || !d.invoice) {
                if (d && d.error === 'ALREADY_PAID') { inline(d); ToastService.success('Already paid', 'It can be flown on.'); refreshOne(h.id, true); return; }
                ToastService.warning('No card taken', inline(d));
                return;
            }
            McPay.take({ club_id: vm.club, user_id: d.invoice.user_id || (h.member && h.member.user_id), invoices: [d.invoice.id], name: h.member && h.member.name,
                onDone: function () { PkgData.act(vm.club, h.id, 'sync').then(function () { refreshOne(h.id, true); }); } })
                .then(function (r) { if (r && r.done) { ToastService.success('Paid', PkgModel.firstOf(h.member && h.member.name) + ' can fly on it now.'); } });
        });
    };
    vm.retryDd = function (h) {
        if (vm.acting) { return; }
        vm.acting = true;
        PkgData.act(vm.club, h.id, 'retry').then(function (d) {
            vm.acting = false;
            if (!d || !d.success) { ToastService.warning('The bank was not asked again', inline(d)); return; }
            var p = (d.held && d.held.pay) || {};
            ToastService.success('The bank is asked again', (p.collect_on ? 'On ' + McFmt.day(p.collect_on) + '. ' : '') + 'It stays on hold until that has been collected.');
            refreshOne(h.id, true);
        });
    };
    vm.cancelSale = function (h) {
        if (vm.acting) { return; }
        vm.acting = true;
        PkgData.act(vm.club, h.id, 'cancel', { why: 'Never paid for' }).then(function (d) {
            vm.acting = false;
            vm.confirm = null;
            if (!d || !d.success) { ToastService.warning('The sale was not cancelled', inline(d)); return; }
            ToastService.success('Sale cancelled', 'The invoice is voided and ' + PkgModel.firstOf(h.member && h.member.name) + ' has been told.');
            refreshOne(h.id, true);
        });
    };

    /* the dialogs' before → after and "what happens" (arrays rebuilt only when what they show changes) */
    $scope.$watch(function () { var M = vm.dlg === 'time' && vm.tm; return M ? [M.h.id, M.add].join(':') : ''; }, function (k) {
        if (!k) { return; }
        var M = vm.tm, first = PkgModel.firstOf(M.h.member && M.h.member.name);
        vm.tmRows = [['Use by', M.h.use_by ? McFmt.date(M.h.use_by) : 'No date', McFmt.dayLong(vm.tmTo())], ['Still to fly', '', PkgModel.hm(M.h.left && M.h.left.all)]];
        vm.tmFx = [['fa-envelope', 'ok', '<b>' + first + ' is told</b> the new date, by email and on their Packages page.'], ['fa-bell', 'quiet', 'The reminders start again from the new date.']];
    });
    $scope.$watch(function () { var V = vm.dlg === 'move' && vm.mv; return V ? [V.h.id, V.d].join(':') : ''; }, function (k) {
        if (!k) { return; }
        var V = vm.mv, c = vm.mvCalc(), first = PkgModel.firstOf(V.h.member && V.h.member.name);
        vm.mvRows = [['Instruction', PkgModel.hm(c.L.dual), PkgModel.hm(c.dual)], ['Self-fly hire', PkgModel.hm(c.L.solo), PkgModel.hm(c.solo)], ['Worth', '', vm.money(V.h.value) + ', unchanged']];
        vm.mvFx = [['fa-envelope', 'quiet', first + ' is told what was moved.']];
    });
    $scope.$watch(function () { var R = vm.dlg === 'refund' && vm.rf; return R ? [R.h.id, R.amount].join(':') : ''; }, function (k) {
        if (!k) { return; }
        var R = vm.rf, amt = R.gift ? 0 : vm.rfAmt(), first = PkgModel.firstOf(R.h.member && R.h.member.name), left = PkgModel.num(R.h.left && R.h.left.all);
        var fx = [['fa-times-circle', 'no', '<b>The package closes.</b> ' + (left ? 'Its ' + PkgModel.hm(left) + ' can no longer be flown.' : '')]];
        if (!R.gift && amt > 0) {
            fx.push(['fa-coins', 'ok', '<b>' + vm.money(amt) + ' of credit</b> goes on ' + first + '’s account, on a credit note.']);
            fx.push(['fa-university', 'quiet', 'No money is paid back through ToAviate. If the club pays it back itself, take it off ' + first + '’s credit afterwards.']);
        }
        fx.push(['fa-envelope', 'quiet', first + ' gets an email with the figures.']);
        vm.rfFx = fx;
    });
    vm.RULES = [['fa-cash-register', 'quiet', '<b>Sold at the desk.</b> Members see what is on offer, and ask.'],
        ['fa-plane', 'quiet', '<b>A package pays for the aircraft, and the instructor on hours of instruction.</b> Never landing fees or per-flight charges.'],
        ['fa-user-graduate', 'quiet', '<b>A student’s supervised solo uses instruction hours,</b> like a lesson. Hours of self-fly hire are for a pilot flying on their own licence.'],
        ['fa-hourglass-half', 'quiet', '<b>Each one has its own use-by date,</b> fixed the day it is sold.'],
        ['fa-hourglass-end', 'no', '<b>Hours not flown by then are lost,</b> unless you give more time or convert what is left.'],
        ['fa-university', 'quiet', '<b>Paid by direct debit, it can be flown on only once the collection has succeeded:</b> when the bank confirms it was paid in full. A card makes it usable at once.'],
        ['fa-sort-amount-down', 'quiet', '<b>When two fit a flight, the one that runs out first is used.</b>'],
        ['fa-pen', 'quiet', '<b>When a flight is corrected,</b> the hours it took go back and the corrected hours come off. Anything beyond what the package has left is invoiced at your standard prices.'],
        ['fa-user-lock', 'quiet', '<b>It belongs to one member</b> and can’t be passed on.'],
        ['fa-undo', 'quiet', '<b>A refund</b> is the price paid less the hours flown at your full prices, or whatever you agree. It goes on the member’s account credit; if the club pays money back itself, that is done outside ToAviate and then taken off the credit.'],
        ['fa-wrench', 'quiet', 'A maintenance flight, or a flight you make free, uses no hours. If a flight’s charge is undone altogether, its hours go back.']];

    /* ── How packages work (+ the reminders switch, admins and super admins) ── */
    vm.rules = function () { vm.rl = { remind: !(vm.d && vm.d.rules && vm.d.rules.remind === false), msg: '' }; vm.dlg = 'rules'; };
    vm.rlGo = function () {
        var X = vm.rl, was = !(vm.d && vm.d.rules && vm.d.rules.remind === false);
        if (!vm.can.rules || X.remind === was) { vm.dlg = null; return; }
        vm.acting = true;
        PkgData.rules(vm.club, { remind: !!X.remind }).then(function (d) {
            vm.acting = false;
            if (!d || !d.success) { X.msg = inline(d); return; }
            vm.d.rules = d.rules || { remind: X.remind };
            vm.dlg = null;
            ToastService.success('Saved', X.remind ? 'Members are reminded before a package runs out.' : 'Members are no longer reminded.');
        });
    };
}

/* ═════════════ the office: one package, the form (add / change / delete — admins, super admins) ═════════════
   What it is called · what is in it (two steppers, "Flown on" = the shared aircraft picker: whole types and single aircraft) ·
   the price with the "flown by the hour" sum · how long it lasts · on sale; beside it what a member sees and the save box
   (changes before → after; packages already held never change). Ops staff are sent back to the list with the lock note. */
app.controller('McPackageFormController', McPackageFormController);
McPackageFormController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McClub', 'McFmt', 'McFleet', 'PkgData', 'PkgModel', 'ToastService'];
function McPackageFormController($scope, $state, $stateParams, $timeout, McClub, McFmt, McFleet, PkgData, PkgModel, ToastService) {
    var vm = this;
    var IDEAS = { ppl: { name: 'PPL starter', icon: 'fa-graduation-cap', dual: 15, solo: 0, months: 12, desc: 'Hours of instruction to start a licence: lessons, and the first solo flights.' },
        hours: { name: 'Hour builder', icon: 'fa-layer-group', dual: 0, solo: 25, months: 12, desc: 'Hours of hire, towards a commercial licence.' },
        conversion: { name: 'An aircraft conversion', icon: 'fa-exchange-alt', dual: 5, solo: 0, months: 3, desc: 'Hours of instruction on another aircraft.' } };
    vm.club = McClub.id('ops');
    vm.isNew = !!($state.current.data && $state.current.data.pkgNew);
    vm.P = PkgModel;
    vm.fmt = McFmt;
    vm.loading = true;
    vm.err = null;
    vm.F = null;
    vm.er = {};
    vm.saving = false;
    vm.confirm = null;
    vm.ch = [];
    vm.ICONS = PkgModel.ICONS;
    vm.LASTS = PkgModel.LASTS;
    vm.phone = window.innerWidth <= 768;

    vm.cur = function () { return (vm.d && vm.d.currency) || McClub.currency(vm.club) || 'GBP'; };
    vm.money = function (n) { return McFmt.money(n, vm.cur()); };
    vm.sym = function () { return { GBP: '£', EUR: '€', USD: '$' }[vm.cur()] || ''; };
    vm.back = function () { $state.go('dashboard.v2.mc_packages'); };
    vm.retry = load;
    vm.step = function (k, n) { var F = vm.F; F[k] = Math.max(0, Math.min(100, (+F[k] || 0) + n)); clear('hours'); };
    vm.icon = function (ic) { vm.F.icon = ic; };
    vm.months = function (m) { vm.F.months = m; };
    vm.acChange = function () { clear('regs'); };
    vm.clear = clear;
    vm.save = save;
    vm.reset = function () { vm.F = angular.copy(vm.orig); vm.er = {}; ToastService.success('Back to what is saved', ''); };
    vm.askDel = function () { vm.confirm = vm.confirm === 'del' ? null : 'del'; };
    vm.del = del;
    vm.useBy = function () { return vm.F && +vm.F.months ? McFmt.dayLong(McFmt.addMonths(McFmt.today(), +vm.F.months)) : ''; };

    load();

    // the draft, the sum and "Not saved yet" follow the form (rebuilt only when the form changes)
    $scope.$watch(function () { return vm.F ? angular.toJson(vm.F) : ''; }, rebuild);

    function load() {
        vm.loading = true; vm.err = null;
        PkgData.overview(vm.club).then(function (d) {
            if (!d || d.success === false) { vm.loading = false; vm.err = refusal(d); return; }
            vm.d = d;
            if (d.can && d.can.edit_offers === false) { $state.go('dashboard.v2.mc_packages', { locked: 1 }, { location: 'replace' }); return; }
            vm.fleet = (d.fleet || []).slice();
            vm.instr = d.instruction ? PkgModel.num(d.instruction.rate) : 0;
            acList();
            if (vm.isNew) {
                vm.loading = false;
                vm.F = blank();
                var idea = IDEAS[$stateParams.idea];
                if (idea) { angular.extend(vm.F, { name: idea.name, icon: idea.icon, dual: idea.dual, solo: idea.solo, months: idea.months, desc: idea.desc }); }
                vm.orig = null;
                return;
            }
            PkgData.offer(vm.club, $stateParams.package_id).then(function (r) {
                vm.loading = false;
                if (!r || r.success === false || !r.offer) { vm.err = refusal(r, true); return; }
                vm.o = r.offer;
                vm.F = formOf(r.offer);
                vm.orig = angular.copy(vm.F);
            });
        });
    }
    function refusal(d, one) {
        if (d && d.error === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Packages are for Ops staff, admins and super admins.' }; }
        if (d && d.error === 'NOT_FOUND' && one) { return { icon: 'fa-box-open', title: 'This package is not one of the club’s', text: 'It may have been deleted, or it belongs to another club.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'The package could not be loaded', text: (d && d.message) || 'Try again in a moment.', retry: true };
    }
    /* the club's fleet for the picker, with what an hour costs by the hour (the sum beside it uses the same prices) */
    function acList() {
        var base = vm.fleet.map(function (a) { return { reg: a.reg, type: a.type, model: '', c: '', id: String(a.plane_id), r: McFmt.money(a.rate, vm.cur()) + '<small>an hour</small>' }; });
        vm.acList = base;
        McFleet.list(vm.club).then(function (list) {
            var by = {};
            (list || []).forEach(function (a) { by[String(a.id)] = a; });
            vm.acList = base.map(function (a) { var x = by[a.id]; return x ? angular.extend({}, a, { model: x.model || '', c: x.c || '' }) : a; });
        });
    }
    function money2(v) { var x = parseFloat(v); return isNaN(x) ? '' : x.toFixed(2); }
    function blank() { return { id: 0, name: '', desc: '', icon: 'fa-box-open', dual: 0, solo: 0, ac: [], price: '', diff: money2(vm.instr || 0) || '0.00', months: 12, on: true }; }
    function formOf(o) {
        var types = o.types || [], ac = types.map(function (t) { return 'type:' + t; });
        (o.plane_ids || []).forEach(function (id) {
            var a = vm.fleet.filter(function (x) { return +x.plane_id === +id; })[0];
            if (!a || types.indexOf(a.type) < 0) { ac.push(String(id)); }
        });
        return { id: o.id, name: o.name || '', desc: o.desc || '', icon: o.icon || 'fa-box-open', dual: PkgModel.num(o.dual), solo: PkgModel.num(o.solo), ac: ac,
            price: money2(o.price), diff: money2(o.diff), months: +o.months || 0, on: !!o.on_sale };
    }
    function clear(k) { if (vm.er[k]) { delete vm.er[k]; } }
    function split(ac) {
        var types = (ac || []).filter(function (v) { return String(v).indexOf('type:') === 0; }).map(function (v) { return String(v).slice(5); });
        var ids = (ac || []).filter(function (v) { return String(v).indexOf('type:') !== 0; }).map(Number).filter(function (id) {
            var a = vm.fleet.filter(function (x) { return +x.plane_id === id; })[0];
            return !a || types.indexOf(a.type) < 0;
        });
        return { types: types, plane_ids: ids };
    }
    /* the draft as an offer (for the preview and the sum) */
    function draft(F) {
        var s = split(F.ac);
        return { id: F.id, name: String(F.name || '').trim(), desc: String(F.desc || '').trim(), icon: F.icon, dual: +F.dual || 0, solo: +F.solo || 0, types: s.types, plane_ids: s.plane_ids,
            regs: s.plane_ids.map(function (id) { var a = vm.fleet.filter(function (x) { return +x.plane_id === id; })[0]; return a ? a.reg : ''; }),
            price: PkgModel.num(F.price), diff: PkgModel.num(F.diff), months: +F.months || 0, on_sale: !!F.on };
    }
    function rebuild() {
        var F = vm.F; if (!F) { return; }
        var D = vm.D = draft(F);
        var b = vm.b = PkgModel.byHour(D, vm.fleet, vm.instr);
        vm.w = PkgModel.worth(D);
        vm.sv = b ? PkgModel.r2(b.lo - D.price) : 0;
        vm.svPct = b && b.lo ? Math.round(Math.abs(vm.sv) / b.lo * 100) : 0;
        vm.ch = vm.orig ? changes(vm.orig, F) : [];
        vm.chShown = vm.ch.length > 6 ? vm.ch.slice(0, 6).concat([['And ' + (vm.ch.length - 6) + ' more', '', '']]) : vm.ch;
        var hs = +(vm.o && vm.o.holding) || 0;
        vm.fx = vm.orig ? (vm.ch.length ? [['fa-cash-register', 'ok', '<b>Packages sold from now on</b> are the new one.']].concat(hs ? [['fa-lock', 'quiet', 'The <b>' + McFmt.plural(hs, 'package') + ' already held</b> keep their hours, their price and their use-by date.']] : []) : [])
            : [['fa-store', 'ok', F.on ? 'It can be sold at the desk straight away, and members see it under My Account → Packages.' : 'It is saved, not on sale yet.'],
               ['fa-hourglass-half', 'quiet', +F.months ? 'Each one sold gets its own use-by date, ' + PkgModel.lasts(F.months) + ' after it is bought.' : 'It has no use-by date.']];
        vm.lastsFx = +F.months ? [['fa-hourglass-end', 'no', '<b>When the time is up, hours not flown are lost.</b> The member is reminded 30 days and 7 days before.'],
            ['fa-calendar-plus', 'quiet', 'You can give anyone more time, before the date or after it.'],
            ['fa-undo', 'quiet', 'You can also convert what is left to account credit: the price paid, less the hours flown at your full prices.']] : null;
        vm.pill = F.on ? null : { t: 'Not on sale', tone: 'muted' };
    }
    function changes(o, F) {
        var out = [], a = draft(o), b = draft(F), say = function (k, x, y) { if (x !== y) { out.push([k, x, y]); } };
        say('Name', a.name, b.name);
        say('Instruction', PkgModel.hrs(a.dual), PkgModel.hrs(b.dual));
        say('Self-fly hire', PkgModel.hrs(a.solo), PkgModel.hrs(b.solo));
        say('Flown on', PkgModel.words(a, vm.fleet) || 'Nothing', PkgModel.words(b, vm.fleet) || 'Nothing');
        say('Price', vm.money(a.price), vm.money(b.price));
        say('Lasts', PkgModel.lasts(a.months), PkgModel.lasts(b.months));
        say('On sale', a.on_sale ? 'Yes' : 'No', b.on_sale ? 'Yes' : 'No');
        if (a.desc !== b.desc) { out.push(['Description', '', 'Changed']); }
        if (a.icon !== b.icon) { out.push(['Picture', '', 'Changed']); }
        if (a.diff !== b.diff) { out.push(['An hour of instruction is worth', vm.money(a.diff) + ' more', vm.money(b.diff) + ' more']); }
        return out;
    }
    function save() {
        var F = vm.F, D = draft(F), er = {};
        if (!D.name) { er.name = 'Give the package a name'; }
        if (!(D.dual + D.solo)) { er.hours = 'Put at least one hour in it'; }
        if (!D.types.length && !D.plane_ids.length) { er.regs = 'Choose a type, or at least one aircraft'; }
        if (!(D.price > 0)) { er.price = 'A price above ' + vm.money(0); }
        // final check, 22 Nov 2026 night: a third decimal is refused here and by the server (it was rounded without a word)
        else if (Math.abs(D.price * 100 - Math.round(D.price * 100)) > 0.000001) { er.price = 'Two decimal places at most, for example 1999.50.'; }
        if (D.diff && Math.abs(D.diff * 100 - Math.round(D.diff * 100)) > 0.000001) { er.diff = 'Two decimal places at most, for example 42.50.'; }
        if (Object.keys(er).length) {
            vm.er = er;
            ToastService.warning('Something is missing', 'It is marked in red.');
            focusErr();
            return;
        }
        var body = { name: D.name, desc: D.desc, icon: D.icon, dual: D.dual, solo: D.solo, types: D.types, plane_ids: D.plane_ids, price: D.price, diff: D.diff, months: D.months, on_sale: D.on_sale };
        if (!vm.isNew) {
            var o = draft(vm.orig), out = {};
            ['name', 'desc', 'icon', 'dual', 'solo', 'price', 'diff', 'months', 'on_sale'].forEach(function (k) { if (o[k] !== D[k]) { out[k] = body[k]; } });
            if (angular.toJson(o.types) !== angular.toJson(D.types) || angular.toJson(o.plane_ids) !== angular.toJson(D.plane_ids)) { out.types = D.types; out.plane_ids = D.plane_ids; }
            body = out;
            if (!Object.keys(body).length) { return; }
        }
        vm.saving = true;
        (vm.isNew ? PkgData.addOffer(vm.club, body) : PkgData.editOffer(vm.club, F.id, body)).then(function (d) {
            vm.saving = false;
            if (d && d.success) {
                if (vm.isNew) {
                    ToastService.success('“' + D.name + '” added', D.on_sale ? 'It is on sale at the desk.' : 'It is saved, not on sale yet.');
                    $state.go('dashboard.v2.mc_packages');
                    return;
                }
                ToastService.success('Saved', 'Packages sold from now on are the new one.');
                if (d.offer) { vm.o = d.offer; vm.F = formOf(d.offer); vm.orig = angular.copy(vm.F); }
                return;
            }
            if (d && d.error === 'VALIDATION_ERROR' && d.field) {
                var k = /^(types|plane_ids|aircraft)$/.test(d.field) ? 'regs' : d.field;
                vm.er = {}; vm.er[k] = d.message || 'Check this';
                ToastService.handledInline();
                focusErr();
                return;
            }
            ToastService.warning('Not saved', (d && d.message) || 'Try again in a moment.');
        });
    }
    function del() {
        vm.saving = true;
        PkgData.delOffer(vm.club, vm.F.id).then(function (d) {
            vm.saving = false;
            vm.confirm = null;
            if (d && d.success) { ToastService.success('“' + vm.F.name + '” deleted', ''); $state.go('dashboard.v2.mc_packages'); return; }
            if (d && d.error === 'SOLD') { vm.o.can_delete = false; vm.o.sold_ever = vm.o.sold_ever || 1; }
            ToastService.warning('Not deleted', (d && d.message) || 'Try again in a moment.');
            ToastService.handledInline();
        });
    }
    function focusErr() {
        $timeout(function () { var el = document.querySelector('.pkg-form .ta-field--error'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60);
    }
}

/* ═════════════ My Account → Packages (the member's side): my packages · one package · what the club offers ═════════════
   On hold / failed / not paid / running out / ran out is said FIRST, in words (packages/v2/mine notices). "Pay by card
   instead" (a direct-debit package not yet at the bank): the saved-card flow of v2 Invoices on the sale's invoice, then
   POST packages/v2/mine/{id}/sync (paying the invoice IS the withdrawal: a paid invoice is never collected). The account
   credit is used first (owner's Q26; E2E 21 Nov 2026): the server's split (`held.credit`) is read when the dialog opens;
   credit that covers it pays it (POST …/pay_from_credit), otherwise the card is asked for the rest (`use_credit`) and a
   3-D Secure confirm waits for the server's word that the credit is still there (InvoicesV2Data.CreditCheck). */
app.controller('PkgMineController', PkgMineController);
PkgMineController.$inject = ['$rootScope', '$scope', '$state', '$stateParams', '$timeout', '$document', 'McFmt', 'PkgMine', 'PkgModel', 'MemberService', 'PaymentService', 'BookoutService', 'ToastService', 'InvoicesV2Data'];
function PkgMineController($rootScope, $scope, $state, $stateParams, $timeout, $document, McFmt, PkgMine, PkgModel, MemberService, PaymentService, BookoutService, ToastService, InvoicesV2Data) {
    var vm = this;
    vm.page = ($state.current.data && $state.current.data.pkgPage) || 'mine';
    vm.user = ($rootScope.globals && $rootScope.globals.currentUser) || {};
    vm.P = PkgModel;
    vm.fmt = McFmt;
    vm.loading = true;
    vm.err = null;
    vm.items = [];
    vm.live = [];
    vm.old = [];
    vm.notices = [];
    vm.offers = null;
    vm.cd = null;
    vm.phone = window.innerWidth <= 768;

    vm.go = function (p) { $state.go(p === 'offer' ? 'dashboard.v2.packages_offers' : 'dashboard.v2.packages'); };
    vm.see = function (h) { $state.go('dashboard.v2.packages_one', { held_id: h.id }); };
    vm.home = function () { $state.go('dashboard.my_account'); };
    vm.book = function () { $state.go('dashboard.bookings'); };
    vm.retry = load;
    vm.cur = function (h) { return (h && h.currency) || (vm.offers && vm.offers.currency) || 'GBP'; };
    vm.flights = function (h) { return +h.uses ? McFmt.plural(+h.uses, 'flight') + ' so far' : 'No flight has used it yet'; };

    load();

    function load() {
        vm.loading = true; vm.err = null;
        PkgMine.mine().then(function (d) {
            if (!d || d.success === false) { vm.loading = false; vm.err = { icon: 'fa-exclamation-triangle', title: 'Your packages could not be loaded', text: (d && d.message) || 'Try again in a moment.' }; return; }
            vm.items = d.items || [];
            vm.live = vm.items.filter(function (h) { return (h.status || {}).group !== 'done'; });
            vm.old = vm.items.filter(function (h) { return (h.status || {}).group === 'done'; });
            vm.notices = (d.notices || []).map(notice);
            vm.clubId = (vm.items[0] && vm.items[0].club_id) || firstClub();
            if (vm.page === 'one') { loadOne(); }
            else { vm.loading = false; }
            loadOffers();
        });
    }
    function firstClub() { var a = vm.user.access || {}; return +((a.pilot || [])[0] || (a.instructor || [])[0] || (a.manager || [])[0] || 0); }
    function loadOffers() {
        if (!vm.clubId) { vm.offers = { offers: [], fleet: [] }; return; }
        PkgMine.offers(vm.clubId).then(function (d) { vm.offers = d && d.success ? d : { offers: [], fleet: [], club: '' }; });
    }
    function loadOne() {
        var id = +$stateParams.held_id || 0;
        PkgMine.one(id).then(function (d) {
            vm.loading = false;
            if (!d || !d.success || !d.held) { vm.err = { icon: 'fa-box-open', title: 'This package isn’t one of yours', text: 'It may have been closed, or it belongs to someone else.', back: true }; return; }
            var h = d.held, row = vm.items.filter(function (x) { return +x.id === +h.id; })[0] || {};
            vm.h = angular.extend({}, row, h);
            vm.oneNotices = vm.notices.filter(function (n) { return +n.held_id === +h.id; });
            vm.rules = rulesOf(vm.h);
        });
    }
    /* what needs saying first (the mockup's notices()), from the server's notices */
    function notice(n) {
        var name = '“' + n.name + '”';
        var x = { held_id: n.held_id, kind: n.kind, can_card: !!n.can_pay_by_card, club: n.club || '' };
        if (n.kind === 'failed') { return angular.extend(x, { tone: 'bad', icon: 'fa-exclamation-circle', b: 'The direct debit for ' + name + ' didn’t go through, so you can’t fly on it.', t: 'Your flights are invoiced as usual meanwhile.', card: 'Pay by card now', desk: 'Or talk to the desk' + (n.club ? ' at ' + n.club : '') + '.' }); }
        if (n.kind === 'on_hold') { return angular.extend(x, { tone: 'info', icon: 'fa-lock', b: 'You can’t fly on ' + name + ' yet.', t: 'You paid by direct debit: it goes to your bank' + (n.collect_on ? ' on ' + McFmt.day(n.collect_on) : ' with the next collection') + ' and the hours unlock as soon as it has been collected' + (n.clears_about ? ', usually about ' : '.'), tb: n.clears_about ? McFmt.day(n.clears_about) : '', ta: n.clears_about ? '. A flight before then is invoiced as usual.' : ' A flight before then is invoiced as usual.', card: 'Pay by card instead, and fly on it today' }); }
        if (n.kind === 'not_paid') { return angular.extend(x, { tone: 'bad', icon: 'fa-hourglass-half', b: name + ' hasn’t been paid for yet, so you can’t fly on it.', t: 'Ask at the desk to take the payment. Your flights are invoiced as usual meanwhile.' }); }
        if (n.kind === 'ran_out') { return angular.extend(x, { tone: 'bad', icon: 'fa-hourglass-end', b: name + ' ran out' + (n.use_by ? ' on ' + McFmt.day(n.use_by) : '') + ' with ' + PkgModel.hm(n.left) + ' not flown.', t: 'Hours not flown in time are lost. Only the club can give more time or convert them: ask at the desk.' }); }
        return angular.extend(x, { tone: 'warn', icon: 'fa-hourglass-half', b: PkgModel.hm(n.left) + ' to fly on ' + name + ' by ' + McFmt.dayLong(n.use_by), t: ': ' + (+n.days_left === 0 ? 'today is the last day' : McFmt.plural(+n.days_left || 0, 'day') + ' left') + '. Anything not flown by then is lost.', book: true, more: 'Need longer? Only the club can give more time: ask at the desk.' });
    }
    /* "The rules of this package", as they were when it was bought */
    function rulesOf(h) {
        var out = [{ ic: 'fa-plane', t: 'Flown on ' + (PkgModel.words(h, h.aircraft || []) || 'the aircraft it was sold for') + '. A flight on another aircraft is invoiced as usual.' }];
        if (PkgModel.num(h.dual)) { out.push({ ic: 'fa-user-friends', b: 'Instruction', t: ' hours are used on your lessons, and on solo flights your instructor sends you on; the instructor is included.' }); }
        if (PkgModel.num(h.solo)) { out.push({ ic: 'fa-key', b: 'Self-fly hire', t: ' hours are used when you fly on your own licence.' }); }
        out.push({ ic: 'fa-pen', t: 'If a flight is corrected afterwards, its hours are put right here by themselves.' });
        out.push({ ic: 'fa-receipt', t: 'Landing fees and any per-flight charge are invoiced as usual.' });
        if (h.use_by) { out.push({ ic: 'fa-hourglass-end', b: 'Hours not flown by ' + McFmt.date(h.use_by) + ' are lost.', t: ' Only the club can give more time or convert them.' }); }
        // E1 (owner, 22 Nov 2026): never promise money back; an admin decides, and what is left becomes account credit
        out.push({ ic: 'fa-user-lock', t: 'It is yours alone: it can’t be passed to someone else. To end it early, ask the club: an admin is told, and when they approve it the hours you have flown are charged at the ordinary prices and what is left of what you paid is added to your account credit.' });
        return out;
    }
    vm.itemOf = function (id) { return vm.items.filter(function (h) { return +h.id === +id; })[0] || (vm.h && +vm.h.id === +id ? vm.h : null); };
    vm.flown = function (h) { var f = h && h.flown; return f ? PkgModel.hm(PkgModel.num(f.dual && f.dual.h) + PkgModel.num(f.solo && f.solo.h)) : '0:00'; };

    /* ═════ "Pay by card instead" ═════ */
    vm.card = function (id) {
        var h = vm.itemOf(id);
        if (!h || !h.pay || !h.pay.invoice) { ToastService.warning('Not possible here', 'Ask at the desk to take the payment.'); return; }
        var C = vm.cd = { h: h, stage: 'loading', cards: [], card: null, err: '', step: 0, credit: null };
        // the server's split first (Q26): credit that covers it needs no card at all
        readCredit(C, '');
    };
    /* the account credit the server says this payment uses ({covers, from_credit, to_pay, words} or null), then the cards */
    function readCredit(C, msg) {
        C.stage = 'loading';
        PkgMine.one(C.h.id).then(function (o) {
            if (vm.cd !== C) { return; }
            C.credit = (o && o.success && o.held && o.held.credit) ? o.held.credit : null;
            if (o && o.success && o.held && !o.held.can_pay_by_card) {
                vm.cd = null;
                if (o.held.usable) { ToastService.success('Already paid', 'You can fly on “' + C.h.name + '” now.'); }
                else { ToastService.warning('Not possible here now', 'Its direct debit has gone to the bank. Ask at the desk.'); }
                load(); return;
            }
            if (C.credit && C.credit.covers) { ask(C, msg); return; }
            if (C.cards.length) { ask(C, msg); return; }
            MemberService.GetMandate(vm.user.id, C.h.club_id).then(function (data) {
                if (vm.cd !== C) { return; }
                var cards = (data && data.success && data.cards) || [];
                C.cards = cards.map(function (k) {
                    return { id: k.stripe_id, t: brand(k.brand) + ' ending ' + k.last4, s: k.exp_month && k.exp_year ? 'Expires ' + ('0' + k.exp_month).slice(-2) + '/' + String(k.exp_year).slice(-2) : '', def: !!+k.default };
                });
                var def = C.cards.filter(function (k) { return k.def; })[0] || C.cards[0];
                C.card = def ? def.id : null;
                ask(C, msg);
            });
        });
    }
    function ask(C, msg) { C.stage = 'ask'; C.err = msg || ''; if (msg) { ToastService.handledInline(); } }
    function brand(b) { b = String(b || '').toLowerCase(); return /visa/.test(b) ? 'Visa' : /master/.test(b) ? 'Mastercard' : /amex|american/.test(b) ? 'Amex' : b ? b.charAt(0).toUpperCase() + b.slice(1) : 'Card'; }
    vm.cdClose = function () { var C = vm.cd; if (C && C.stage === 'paying') { return; } vm.cd = null; };
    vm.cdCard = function () { var C = vm.cd; return C && C.cards.filter(function (k) { return k.id === C.card; })[0]; };
    vm.cdFromCredit = function () { var C = vm.cd; return !!(C && C.credit && C.credit.covers); };
    vm.cdPart = function () { var C = vm.cd; return !!(C && C.credit && !C.credit.covers && +C.credit.from_credit >= 0.005); };
    vm.cdToPay = function () { var C = vm.cd; if (!C) { return 0; } return vm.cdFromCredit() ? 0 : vm.cdPart() ? +C.credit.to_pay : +C.h.price; };
    vm.cdGo = function () {
        var C = vm.cd, h = C && C.h;
        if (!C || C.stage !== 'ask') { return; }
        if (vm.cdFromCredit()) { payFromCredit(C); return; }
        if (!C.card) { return; }
        C.stage = 'paying'; C.step = 0; C.err = ''; C.started = Date.now();
        // use_credit: the card is asked only for what is left after the account credit (held until the card succeeds)
        var send = { club_id: h.club_id, user_id: vm.user.id, invoice_id: h.pay.invoice.id, card_id: C.card, use_credit: 1 };
        PaymentService.CreateSavedPaymentIntent(send).then(function (data) {
            if (vm.cd !== C) { return; }
            if (data && data.success) { record(C, data.payment); return; }
            // the credit grew meanwhile and covers it now: nothing was charged, read the split again
            if (data && data.error === 'CREDIT_COVERS') { readCredit(C, why(data) || 'Your account credit covers this now. Nothing was charged.'); return; }
            if (!data || !data.client_secret) { failed(C, why(data) || 'The payment could not be taken: nothing was charged. Try again, or ask at the desk.'); return; }
            // the bank wants to check it's you (3-D Secure), once the server says the credit beside it is still there
            creditCheck(C, data.paymentID, function () {
            PaymentService.GetClubStripeKey(h.club_id).then(function (key) {
                PaymentService.StripeFor(h.club_id, key).confirmCardPayment(data.client_secret, { payment_method: data.payment_method, return_url: data.card_url && data.card_url.return_url }).then(function (res) {
                    $scope.$applyAsync(function () {
                        if (vm.cd !== C) { return; }
                        if (res.error) { failed(C, res.error.code === 'payment_intent_authentication_failure' ? 'Your card issuer’s check wasn’t passed. Try again.' : (res.error.message || 'Your card was not charged. Try again.')); return; }
                        if (res.paymentIntent && res.paymentIntent.status === 'succeeded') {
                            BookoutService.CheckPayment(data.paymentID).then(function (chk) {
                                if (chk && chk.success) { record(C, res.paymentIntent); }
                                else { failed(C, 'The payment was approved but couldn’t be confirmed. Check Invoices & payments before trying again.'); }
                            });
                            return;
                        }
                        failed(C, 'The payment didn’t complete. Try again.');
                    });
                });
            }).catch(function () { $scope.$applyAsync(function () { failed(C, 'Card payments aren’t set up for this club yet. Ask at the desk.'); }); });
            });
        });
    };
    /* a card the account credit made smaller is confirmed only once the server says that credit is still there (as v2
       Invoices). No credit in it: straight on. CREDIT_CHANGED: that card payment was cancelled; the new split is read and said. */
    function creditCheck(C, intentId, go) {
        if (!vm.cdPart() || !intentId) { go(); return; }
        InvoicesV2Data.CreditCheck(intentId).then(function (d) {
            if (vm.cd !== C) { return; }
            if (d && d.success !== false && d.go !== false) { go(); return; }
            if (d && d.error === 'CREDIT_CHANGED') { readCredit(C, why(d) || 'Your account credit has changed. Nothing was charged: check the amount and press Pay again.'); return; }
            if (d && d.error === 'ALREADY_PAID') { readCredit(C, why(d)); return; }
            failed(C, why(d) || 'The payment could not be checked. Nothing was charged: try again in a moment.');
        });
    }
    /* the account credit covers it: paid from credit alone (POST packages/v2/mine/{id}/pay_from_credit), no card */
    function payFromCredit(C) {
        C.stage = 'paying'; C.step = 0; C.err = ''; C.started = Date.now();
        PkgMine.payFromCredit(C.h.id).then(function (d) {
            if (vm.cd !== C) { return; }
            if (!d || !d.success) {
                ToastService.handledInline();   // said in the dialog (packages/v2 is not one of the write guard's v2 URLs)
                if (d && (d.error === 'NOT_ENOUGH_CREDIT' || d.error === 'ALREADY_PAID')) { readCredit(C, why(d)); return; }
                failed(C, why(d) || 'Your account credit couldn’t pay this. Nothing was taken: try again, or ask at the desk.'); return;
            }
            C.step = 3;
            $timeout(function () {   // the runway is seen for at least a moment, however fast the answer
                if (vm.cd !== C) { return; }
                C.stage = 'done';
                C.done = d.held || C.h;
                ToastService.success('Paid from your credit', 'You can fly on “' + C.h.name + '” now.');
                load();
            }, Math.max(400, 1800 - (Date.now() - C.started)));
        });
    }
    function record(C, paymentIntent) {
        var h = C.h;
        C.step = 1;
        PaymentService.ProcessPayment({ user_id: vm.user.id, club_id: h.club_id, paymentIntent: paymentIntent, method: 'saved-card', invoice_id: h.pay.invoice.id }).then(function (d) {
            if (vm.cd !== C) { return; }
            if (!d || !d.success) {
                C.stage = 'unrecorded';
                C.err = why(d) || 'Your card was charged, but the package wasn’t updated. Don’t pay again: tell the desk.';
                ToastService.error('Payment not recorded', C.err);
                return;
            }
            C.step = 2;
            PkgMine.sync(h.id).then(function (r) {
                if (vm.cd !== C) { return; }
                C.step = 3;
                $timeout(function () {   // the runway is seen for at least a moment, however fast the answers
                    if (vm.cd !== C) { return; }
                    C.stage = 'done';
                    C.done = r && r.held ? r.held : h;
                    ToastService.success('Paid', 'You can fly on “' + h.name + '” now.');
                    load();
                }, Math.max(400, 1800 - (Date.now() - C.started)));
            });
        });
    }
    function failed(C, msg) { C.stage = 'ask'; C.err = msg; ToastService.handledInline(); }
    function why(d) {
        if (!d) { return ''; }
        var m = d.message; if (m && typeof m === 'object') { m = m.message; }
        return (typeof m === 'string' && m && !/^\s*</.test(m) && m.length < 300) ? m : '';
    }
    vm.cdSteps = ['Taking the payment', 'Withdrawing the direct debit', 'Unlocking the hours'];
    vm.payMethods = function () { $state.go('dashboard.my_account.payment_methods'); };
    function onKey(e) { if ((e.which || e.keyCode) === 27 && vm.cd) { $scope.$applyAsync(vm.cdClose); } }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () { $document.off('keydown', onKey); });
}
