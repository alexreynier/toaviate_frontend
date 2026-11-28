/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Ops → The Shop · package `flights_shop` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/shop.html (+ shop.js, shop-world.js, shop-forms.js, shop-notes.js).
   Contract: mockups/v2-build/manage-club/flights_shop-be.md "SHOP" (+ flights_shop-fix.md): every call is a v2 route under
   /api/v1/manage_club/v2/shop/{club}/… Report: mockups/v2-build/manage-club/flights_shop-fe.md.

   One hub, three tabs (views/v2/mc_shop/, styles css/v2/mc-shop.css, prefix shp-):
     dashboard.v2.mc_shop            /manage_club/the_shop?tab        Sell — the till     ← v1 dashboard.manage_club.the_shop
     dashboard.v2.mc_shop_sales      /manage_club/the_shop/sales?f&q  Sales               (new; classic → the_shop)
     dashboard.v2.mc_shop_items      /manage_club/shop?f&q&cat         Shop items          ← v1 dashboard.manage_club.shop_items
     dashboard.v2.mc_shop_item_add   /manage_club/add_shop_item?copy&idea                  ← v1 dashboard.manage_club.add_shop_item
     dashboard.v2.mc_shop_item       /manage_club/edit_shop_items/:item_id                 ← v1 dashboard.manage_club.edit_shop_item
   A sale: find or tap what they buy, say who it is for, "Take payment" records ONE invoice (POST sales) and opens McPay (a
   member) or the page's own small dialog (someone who is not a member: the card machine, or cash / a bank transfer) → POST
   …/complete → "Sold". Interrupted, it waits as "Not paid yet" (till + Sales): Take payment again, change it (PUT, same invoice)
   or cancel it (void). The sale on the till lives in McShopTill, so it survives the tabs. Who: the Ops area sells (admins,
   Ops staff, super admins, ToAviate staff); items are added / changed / deleted by admins + super admins
   (`can.items` / `can_edit`). No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    function st(url, page, tpl, ctrl, more) {
        return angular.extend({ url: url, templateUrl: 'views/v2/mc_shop/' + tpl, controller: ctrl, controllerAs: 'vm', data: { mcArea: 'ops', shopPage: page } }, more || {});
    }
    $stateProvider
        .state('dashboard.v2.mc_shop', st('/manage_club/the_shop?tab', 'till', 'shop.html', 'McShopController', { reloadOnSearch: false }))
        .state('dashboard.v2.mc_shop_sales', st('/manage_club/the_shop/sales?f&q', 'sales', 'shop.html', 'McShopController', { reloadOnSearch: false }))
        .state('dashboard.v2.mc_shop_items', st('/manage_club/shop?f&q&cat', 'items', 'shop.html', 'McShopController', { reloadOnSearch: false }))
        .state('dashboard.v2.mc_shop_item_add', st('/manage_club/add_shop_item?copy&idea&cat', 'item', 'item.html', 'McShopItemController'))
        .state('dashboard.v2.mc_shop_item', st('/manage_club/edit_shop_items/:item_id', 'item', 'item.html', 'McShopItemController'));
    DesignRoutesProvider.map('dashboard.manage_club.the_shop', 'dashboard.v2.mc_shop');
    DesignRoutesProvider.map('dashboard.manage_club.shop_items', 'dashboard.v2.mc_shop_items');
    DesignRoutesProvider.map('dashboard.manage_club.add_shop_item', 'dashboard.v2.mc_shop_item_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_shop_item', 'dashboard.v2.mc_shop_item');
    DesignRoutesProvider.classic('dashboard.v2.mc_shop_sales', 'dashboard.manage_club.the_shop');
}]);

/* ═════════════ McShopV2Data — the package's API (flights_shop-be.md "SHOP") ═════════════ */
app.factory('McShopV2Data', McShopV2Data);
McShopV2Data.$inject = ['$http', '$q'];
function McShopV2Data($http, $q) {
    var pics = {};
    function base(club) { return '/api/v1/manage_club/v2/shop/' + (+club || 0) + '/'; }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false && (d.error || d.message)) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var q = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return q.length ? '?' + q.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function del(club, path) { return $http.delete(base(club) + path).then(ok, bad); }
    function sale(id) { return 'sales/' + (+id || 0); }
    function item(id) { return 'items/' + (+id || 0); }
    return {
        till: function (club) { return get(club, 'till'); },
        sales: function (club, p) { return get(club, 'sales', p); },
        sale: function (club, id) { return get(club, sale(id)); },
        createSale: function (club, body) { return post(club, 'sales', body); },
        updateSale: function (club, id, body) { return put(club, sale(id), body); },
        complete: function (club, id, body) { return post(club, sale(id) + '/complete', body); },
        record: function (club, id, body) { return post(club, sale(id) + '/record', body); },
        cancel: function (club, id, body) { return post(club, sale(id) + '/cancel', body); },
        receipt: function (club, id, body) { return post(club, sale(id) + '/receipt', body); },
        items: function (club) { return get(club, 'items'); },
        item: function (club, id) { return get(club, item(id)); },
        addItem: function (club, body) { return post(club, 'items', body); },
        editItem: function (club, id, body) { return put(club, item(id), body); },
        deleteItem: function (club, id) { return del(club, item(id)); },
        stock: function (club, id, body) { return post(club, item(id) + '/stock', body); },
        setPicture: function (club, id, body) { delete pics[club + ':' + id]; return post(club, item(id) + '/picture', body); },
        /* an item's photo as a data URI (null = none), asked once per item */
        picture: function (club, id) {
            var k = club + ':' + id;
            if (!pics[k]) { pics[k] = get(club, item(id) + '/picture').then(function (r) { return r && r.success ? r.data_uri || null : null; }); }
            return pics[k];
        },
        forget: function (club, id) { delete pics[club + ':' + id]; }
    };
}

/* ═════════════ McShopTill — the sale on the till (it survives the tabs), and the shop's shared words ═════════════ */
app.factory('McShopTill', McShopTill);
McShopTill.$inject = [];
function McShopTill() {
    var sales = {};
    var CATTONE = 5;
    var t = {
        ICONS: ['fa-tag', 'fa-book', 'fa-book-open', 'fa-map', 'fa-compass', 'fa-clipboard', 'fa-drafting-compass', 'fa-ruler-combined', 'fa-headset', 'fa-tshirt', 'fa-hard-hat', 'fa-oil-can', 'fa-tint',
            'fa-coffee', 'fa-hamburger', 'fa-cookie-bite', 'fa-glass-whiskey', 'fa-key', 'fa-plane-arrival', 'fa-warehouse', 'fa-door-open', 'fa-tasks', 'fa-lightbulb', 'fa-gift'],
        STARTERS: [['Pilot’s logbook', 'Pilot supplies', 'fa-book'], ['Kneeboard', 'Pilot supplies', 'fa-clipboard'], ['Chart', 'Books and charts', 'fa-map'], ['Checklist', 'Books and charts', 'fa-tasks'],
            ['Hi-vis vest', 'Clothing', 'fa-tshirt'], ['Headset hire', 'Fees and hire', 'fa-headset'], ['Landing fee', 'Fees and hire', 'fa-plane-arrival'], ['Coffee', 'Food and drink', 'fa-coffee']],
        ST: { unpaid: ['warn', 'Not paid yet', 'fa-hourglass-half', 'ta-ic--warn'], paid: ['good', 'Paid', 'fa-check', 'ta-ic--good'], dd: ['info', 'In next direct debit', 'fa-university', 'ta-ic--info'],
            cancelled: ['muted', 'Cancelled', 'fa-ban', ''], refunded: ['muted', 'Refunded', 'fa-undo', ''], closed: ['muted', 'Settled another way', 'fa-check-double', ''] },
        get: function (club) { if (!sales[club]) { sales[club] = t.blank(); } return sales[club]; },
        reset: function (club) { sales[club] = t.blank(); return sales[club]; },
        blank: function () { return { stage: 'edit', m: null, guest: null, lines: [], rec: null, tried: false, clear: false, codeFor: null, step: 0, cancel: false, err: null, whoV: '' }; },
        tone: function (cats, name) { var i = (cats || []).indexOf(name); return i < 0 ? 't1' : 't' + (i % CATTONE + 1); },
        /* "25% off" · "£30.00 off" · "For £350.00" → the price after it, never below 0 */
        after: function (worth, price) {
            var w = String(worth || ''), n = parseFloat(w.replace(/[^0-9.]/g, '')), p = +price || 0;
            if (isNaN(n)) { return p; }
            if (/%/.test(w)) { return Math.max(0, Math.round(p * (100 - n)) / 100); }
            if (/off/i.test(w)) { return Math.max(0, Math.round((p - n) * 100) / 100); }
            if (/^for/i.test(w)) { return Math.max(0, Math.round(Math.min(p, n) * 100) / 100); }
            return p;
        }
    };
    return t;
}

/* ═════════════ the hub: Sell (the till), Sales, Shop items ═════════════ */
app.controller('McShopController', McShopController);
McShopController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', '$document', 'McShopV2Data', 'McShopTill', 'McClub', 'McRoles', 'McFmt', 'McPay', 'McPayData', 'McPickLists', 'ToastService'];
function McShopController($scope, $state, $stateParams, $timeout, $q, $window, $document, McShopV2Data, McShopTill, McClub, McRoles, McFmt, McPay, McPayData, McPickLists, ToastService) {
    var vm = this, D = McShopV2Data, data = $state.current.data || {}, alive = true, undoTimer = null;
    var MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
    vm.fmt = McFmt;
    vm.page = data.shopPage || 'till';
    if (vm.page === 'till' && ($stateParams.tab === 'sales' || $stateParams.tab === 'items')) { $state.go($stateParams.tab === 'sales' ? 'dashboard.v2.mc_shop_sales' : 'dashboard.v2.mc_shop_items', {}, { location: 'replace' }); return; }
    vm.club = McClub.id('ops');
    vm.loading = true;
    vm.err = null;
    vm.phone = $window.innerWidth <= 768;
    vm.T = McShopTill;
    vm.who = [['ops', 'make a sale and take the payment'], ['manager', 'the same, and <b>add, change or delete</b> shop items'], ['superadmin', 'the same as admins'],
        ['member', 'can’t open the shop. They see what they bought under My Account → Invoices', 'no']];
    vm.sub = vm.page === 'items' ? 'What the club sells: add, change, take off sale or delete' : vm.page === 'sales' ? 'What was sold, who to, and how it was paid' : 'Find it or tap it, say who it is for, take the payment';
    vm.pin = { v: 'new', t: 'Someone new', s: 'A visitor: their name and an email for the receipt', ic: 'fa-user-plus' };
    vm.pics = {};
    $scope.$on('$destroy', function () { alive = false; if (undoTimer) { $timeout.cancel(undoTimer); } });
    $window.addEventListener('resize', onResize);
    $scope.$on('$destroy', function () { $window.removeEventListener('resize', onResize); });
    function onResize() { var p = $window.innerWidth <= 768; if (p !== vm.phone) { $scope.$applyAsync(function () { vm.phone = p; }); } }

    if (!vm.club) { vm.loading = false; vm.err = { icon: 'fa-lock', title: 'Not one of your pages', text: 'The shop is for the club’s office: Ops staff, admins and super admins.' }; return; }
    McRoles.load(vm.club);
    vm.s = McShopTill.get(vm.club);
    vm.findMember = McPickLists.memberSearch(vm.club);
    vm.canAccounts = function () { return McRoles.can('accounting', vm.club); };

    /* ─────────── reads ─────────── */
    function failOf(r) {
        if (r && (r.error === 'FORBIDDEN' || r.error === 'NOT_A_MEMBER')) { return { icon: 'fa-lock', title: 'Not one of your pages', text: (r.message || 'The shop is for the club’s office: Ops staff, admins and super admins.') }; }
        if (r && r.error === 'NOT_AVAILABLE') { return { icon: 'fa-tools', title: 'The till is not ready on this server yet', text: r.message || 'Ask ToAviate to finish setting up the shop.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'The shop could not be loaded', text: (r && r.message) || 'Try again in a moment.', retry: true };
    }
    function load() {
        vm.err = null;
        var calls = [D.till(vm.club)];
        if (vm.page === 'sales') { calls.push(D.sales(vm.club, { from: McFmt.addDays(McFmt.today(), -7), to: McFmt.today(), status: 'all' }), D.sales(vm.club, { status: 'unpaid' }), D.sales(vm.club, { status: 'to_finish' })); }
        if (vm.page === 'items') { calls.push(D.items(vm.club)); }
        return $q.all(calls).then(function (res) {
            if (!alive) { return; }
            vm.loading = false;
            var t = res[0];
            if (!t || !t.success) { vm.err = failOf(t); return; }
            vm.t = t;
            vm.cur = (t.club && t.club.currency) || McClub.currency();
            vm.vatOn = !!(t.club && t.club.vat_registered);
            vm.canItems = !!(t.can && t.can.items);
            vm.ready = !(t.can && t.can.ready === false);
            vm.cats = t.categories || [];
            buildEntries();
            if (vm.page === 'sales') {
                var all = (res[1] && res[1].sales) || [], un = (res[2] && res[2].sales) || [], tf = (res[3] && res[3].sales) || [], seen = {};
                vm.salesErr = res[1] && res[1].success === false ? failOf(res[1]) : null;
                vm.sales = [].concat(un, tf, all).filter(function (x) { if (seen[x.invoice_id]) { return false; } seen[x.invoice_id] = true; return true; }).map(decoSale);
                buildSales();
            }
            if (vm.page === 'items') {
                var it = res[1] || {};
                if (!it.success) { vm.err = failOf(it); return; }
                vm.items = it.items || [];
                vm.canItems = !!it.can_edit;
                vm.v2cols = it.v2_columns !== false;
                vm.cats = it.categories || vm.cats;
                buildItems();
            }
            vm.needs = needsItems();
            syncSale();
        });
    }
    vm.reload = function () { vm.loading = true; load(); };
    load();

    /* the needs strip: unpaid sales and paid sales nobody finished (the items tab: stock and codes) */
    function needsItems() {
        var t = vm.t, out = [], onTill = vm.s.rec ? vm.s.rec.invoice_id : null;
        if (vm.page === 'items') { return itemNeeds(); }
        (t.unpaid || []).filter(function (r) { return r.invoice_id !== onTill; }).forEach(function (r) {
            out.push({ tone: 'warn', icon: 'fa-hourglass-half', t: custName(r) + ' · ' + McFmt.money(r.total, vm.cur) + ' not paid', s: (r.lines || []).map(function (l) { return l.title; }).join(', ') + ' · ' + McFmt.time(r.at), go: 'Take payment', sale: r, act: 'take' });
        });
        (t.to_finish || []).forEach(function (r) {
            out.push({ tone: 'warn', icon: 'fa-box-open', t: custName(r) + ' · ' + McFmt.money(r.total, vm.cur) + ' paid, not finished', s: 'The stock, hours, vouchers and receipt wait for “Finish the sale”', go: 'Finish the sale', sale: r, act: 'finish' });
        });
        return out;
    }
    vm.needGo = function (item) {
        if (item.act === 'take') { vm.take(item.sale); return; }
        if (item.act === 'finish') { vm.finish(item.sale); return; }
        if (item.act === 'item') { vm.iOpen(item.id); return; }
        if (item.act === 'filter') { vm.iFilter(item.v); return; }
        if (item.act === 'edit') { vm.iEdit(item.id); }
    };
    function custName(r) { var c = r.customer || {}; return c.kind === 'walkin' || !c.name ? 'Walk-in customer' : c.name; }
    vm.custName = custName;

    /* ─────────── SELL: what can be sold, one list of entries whatever it is ─────────── */
    function buildEntries() {
        var t = vm.t, out = [];
        (t.items || []).forEach(function (i) {
            if (!i.on_sale) { return; }
            var g = i.category || 'Other';
            out.push({ key: 'i:' + i.id, kind: 'item', id: i.id, t: i.title, s: i.description, price: +i.price, vat: +i.vat_rate || 0, ic: i.icon || 'fa-tag', tone: McShopTill.tone(vm.cats, i.category),
                group: g, cat: i.category || '', stock: i.stock == null ? null : +i.stock, low: i.stock_warn == null ? 0 : +i.stock_warn, sold: +i.sold30 || 0, pic: !!i.has_picture });
        });
        (t.vouchers || []).forEach(function (v) { out.push({ key: 'v:' + v.id, kind: 'voucher', id: v.id, t: v.title, s: v.description, price: +v.price, vat: +v.vat_rate || 0, ic: 'fa-ticket-alt', tone: 'v', group: 'Vouchers' }); });
        (t.packages || []).forEach(function (p) {
            var hrs = [p.hours_dual ? McFmt.hm(p.hours_dual) + ' instruction' : '', p.hours_solo ? McFmt.hm(p.hours_solo) + ' self-fly hire' : ''].filter(Boolean).join(' + ');
            out.push({ key: 'p:' + p.id, kind: 'package', id: p.id, t: p.title, s: hrs + (p.validity_days ? ' · use within ' + Math.round(p.validity_days / 30.4) + ' months' : ''), price: +p.price, vat: vm.vatOn ? +(t.club.vat_rate || 0) : 0, ic: 'fa-hourglass-half', tone: 'p', group: 'Hour packages' });
        });
        (t.exams || []).forEach(function (c) {
            (c.exams || []).forEach(function (x) { out.push({ key: 'e:' + x.id, kind: 'exam', id: x.id, t: x.title, s: (c.course_title || '') + ' exam', price: x.effective_price == null ? null : +x.effective_price, vat: +c.exam_vat_rate || 0, ic: 'fa-graduation-cap', tone: 'e', course: c.course_id, own: !!x.has_override, group: 'Exams' }); });
        });
        vm.entries = out;
        vm.byKey = {};
        out.forEach(function (e) { vm.byKey[e.key] = e; if (e.pic) { loadPic(e.id); } });
        vm.courses = (t.exams || []).filter(function (c) { return (c.exams || []).length; });
        if (!vm.course || !vm.courses.some(function (c) { return c.course_id === vm.course; })) { vm.course = vm.courses.length ? vm.courses[0].course_id : null; }
        vm.anything = out.length > 0;
        vm.kinds = [['all', 'All', out.length], ['item', 'Shop items', count('item')], ['voucher', 'Vouchers', count('voucher')], ['package', 'Hour packages', count('package')], ['exam', 'Exams', count('exam')]]
            .filter(function (k) { return k[0] === 'all' || k[2]; });
        if (!vm.kind) { vm.kind = 'all'; }
        catalogue();
        function count(k) { return out.filter(function (e) { return e.kind === k; }).length; }
    }
    function loadPic(id) { D.picture(vm.club, id).then(function (u) { if (u) { vm.pics[id] = u; } }); }
    vm.picOf = function (e) { return e && e.kind === 'item' ? vm.pics[e.id] || null : null; };
    vm.q = '';
    vm.view = 'tiles';
    function catalogue() {
        var all = vm.entries || [], q = (vm.q || '').trim().toLowerCase(), secs = [];
        if (q) {
            var words = q.split(/\s+/);
            var hits = all.filter(function (e) { var hay = (e.t + ' ' + (e.s || '') + ' ' + e.group).toLowerCase(); return (vm.kind === 'all' || e.kind === vm.kind) && words.every(function (w) { return hay.indexOf(w) > -1; }); })
                .sort(function (a, b) { var t = function (e) { var x = e.t.toLowerCase(); return words.every(function (w) { return x.indexOf(w) > -1; }) ? 0 : 1; }; return t(a) - t(b); });
            vm.found = hits;
            vm.secs = hits.length ? [{ ic: 'fa-search', t: 'Found for “' + vm.q.trim() + '”', n: hits.length, list: hits.filter(function (e) { return e.kind !== 'exam'; }), exams: hits.filter(function (e) { return e.kind === 'exam'; }), key: true }] : [];
            return;
        }
        vm.found = null;
        if (vm.kind === 'all') {
            var top = all.filter(function (e) { return e.kind === 'item' && e.sold; }).sort(function (a, b) { return b.sold - a.sold; }).slice(0, 5);
            if (top.length > 3) { secs.push({ ic: 'fa-fire', t: 'Sold most this month', n: top.length, list: top }); }
        }
        if (vm.kind === 'all' || vm.kind === 'item') {
            vm.cats.forEach(function (c) { var l = all.filter(function (e) { return e.kind === 'item' && e.cat === c; }); if (l.length) { secs.push({ ic: 'fa-tag', t: c, n: l.length, list: l }); } });
            var other = all.filter(function (e) { return e.kind === 'item' && (!e.cat || vm.cats.indexOf(e.cat) < 0); });
            if (other.length) { secs.push({ ic: 'fa-tag', t: vm.cats.length ? 'Other' : 'Shop items', n: other.length, list: other }); }
        }
        if (vm.kind === 'all' || vm.kind === 'voucher') { var v = all.filter(function (e) { return e.kind === 'voucher'; }); if (v.length) { secs.push({ ic: 'fa-ticket-alt', t: 'Vouchers', n: v.length, list: v, hint: 'voucher' }); } }
        if (vm.kind === 'all' || vm.kind === 'package') { var p = all.filter(function (e) { return e.kind === 'package'; }); if (p.length) { secs.push({ ic: 'fa-hourglass-half', t: 'Hour packages', n: p.length, list: p, hint: 'package' }); } }
        vm.secs = secs;
        vm.showExams = (vm.kind === 'all' || vm.kind === 'exam') && vm.courses.length;
    }
    vm.examsOf = function () { return (vm.entries || []).filter(function (e) { return e.kind === 'exam' && e.course === vm.course; }); };
    vm.examsNoPrice = function () { return vm.examsOf().some(function (e) { return e.price == null; }); };
    vm.setKind = function (k) { vm.kind = k; catalogue(); };
    vm.setCourse = function (c) { vm.course = c; };
    vm.search = function () { catalogue(); };
    vm.setView = function (v) { vm.view = v; };
    vm.qKey = function (ev) {
        if (ev.keyCode !== 13 || !(vm.q || '').trim()) { return; }
        var hit = (vm.found || []).filter(function (e) { return e.price != null; })[0];
        if (hit) { ev.preventDefault(); vm.add(hit); vm.q = ''; catalogue(); }
    };
    vm.leftOf = function (e) {
        if (!e || e.stock == null) { return ''; }
        var n = e.stock - vm.inQ(e.key);
        return n <= 0 ? 'None left' : n <= (e.low || 0) ? n + ' left' : '';
    };
    vm.leftOut = function (e) { return !!(e && e.stock != null && e.stock - vm.inQ(e.key) <= 0); };
    vm.RATES3 = [['20', '20%', 'Standard'], ['5', '5%', 'Reduced'], ['0', '0%', 'Zero or exempt']];

    /* ─────────── the sale ─────────── */
    function line(key) { return vm.s.lines.filter(function (l) { return l.key === key; })[0]; }
    vm.inQ = function (key) { var l = vm.s.stage === 'edit' ? line(key) : null; return l ? l.q : 0; };
    vm.add = function (e) {
        var s = vm.s;
        if (!e) { return; }
        if (s.stage === 'sold') { s = vm.s = McShopTill.reset(vm.club); }
        if (s.stage !== 'edit') { ToastService.warning('Take the payment for ' + (s.rec ? s.rec.number : 'this sale') + ', or cancel it, before starting another sale'); return; }
        if (e.price == null) { ToastService.warning(e.t + ' has no price yet', 'Set one under Exam results → Prices.'); return; }
        var l = line(e.key);
        if (e.kind === 'exam') { if (l) { s.lines.splice(s.lines.indexOf(l), 1); return fx({ tot: 1 }); } s.lines.push(toLine(e)); }
        else if (l) { l.q += 1; } else { s.lines.push(toLine(e)); }
        s.clear = false;
        fx({ bump: e.key, line: l ? null : e.key, tot: 1 });
    };
    function toLine(e) { return { key: e.key, kind: e.kind, id: e.id, t: e.t, s: e.s, price: e.price, vat: e.vat, q: 1, ic: e.ic, tone: e.tone, code: null }; }
    function fx(o) { vm.fx = o || {}; if (vm.fxTimer) { $timeout.cancel(vm.fxTimer); } vm.fxTimer = $timeout(function () { vm.fx = {}; }, 400); }
    vm.qty = function (l, n) { l.q = Math.max(1, Math.round((l.q + n) * 100) / 100); fx({ tot: 1 }); };
    vm.rm = function (l) { var s = vm.s; s.lines.splice(s.lines.indexOf(l), 1); fx({ tot: 1 }); };
    vm.codesFor = function (l) { return ((vm.t && vm.t.codes) || []).filter(function (c) { return c.scope === 'all' || (angular.isArray(c.scope) && c.scope.indexOf(+l.id) > -1); }); };
    vm.codeOf = function (l) { return l.code ? ((vm.t && vm.t.codes) || []).filter(function (c) { return c.id === l.code; })[0] || null : null; };
    vm.codeUsed = function () { return vm.s.lines.some(function (l) { return !!l.code; }); };
    vm.codeAsk = function (l) { vm.s.codeFor = l ? l.key : null; };
    vm.codePick = function (l, c) { l.code = c ? c.id : null; vm.s.codeFor = null; fx({ tot: 1 }); };
    vm.unit = function (l) { var c = vm.codeOf(l); return c ? McShopTill.after(c.worth, l.price) : l.price; };
    vm.sums = function (lines) {
        var n = 0, tot = 0, vat = 0, full = 0;
        (lines || vm.s.lines).forEach(function (l) { var a = l.q * vm.unit(l); n += l.q; tot += a; full += l.q * l.price; if (vm.vatOn && l.vat > 0) { vat += a - a / (1 + l.vat / 100); } });
        return { n: n % 1 ? (lines || vm.s.lines).length : n, total: Math.round(tot * 100) / 100, vat: Math.round(vat * 100) / 100, saved: Math.round((full - tot) * 100) / 100 };
    };
    vm.count = function (lines) { var n = (lines || []).reduce(function (a, l) { return a + (+l.q || +l.quantity || 0); }, 0); return McFmt.plural(n % 1 ? lines.length : n, 'item'); };
    function guestOk(g) { return !!g && (!g.email.trim() || MAIL.test(g.email.trim())); }
    function named(g) { return !!(g && (g.first.trim() || g.last.trim()) && MAIL.test(g.email.trim())); }
    vm.badMail = function () { var g = vm.s.guest; return !!(vm.s.tried && g && g.email.trim() && !MAIL.test(g.email.trim())); };
    vm.guestEmpty = function () { var g = vm.s.guest; return g && !g.first.trim() && !g.last.trim() && !g.email.trim(); };
    vm.buyerName = function () {
        var s = vm.s, g = s.guest;
        if (s.m) { return s.m.name; }
        if (!g) { return ''; }
        var n = (g.first.trim() + ' ' + g.last.trim()).trim();
        return n || 'the customer';
    };
    vm.buyerFirst = function () { var n = vm.buyerName(); return n === 'the customer' ? 'they' : n.split(' ')[0]; };
    var missKey = null, missVal = [];
    vm.missing = function () {
        var s = vm.s, out = [];
        var key = [s.lines.length, s.lines.map(function (l) { return l.kind; }).join(','), !!s.m, s.guest ? [s.guest.first, s.guest.last, s.guest.email].join('|') : '-'].join('#');
        if (key === missKey) { return missVal; }
        if (!s.lines.length) { out.push(['find', 'Add something to sell', 'fa-plus']); }
        if (!s.m && !s.guest) { out.push(['who', 'Choose who it is for', 'fa-user']); }
        else if (s.guest && !guestOk(s.guest)) { out.push(['guest', 'That email doesn’t look right', 'fa-at']); }
        else if (s.guest && !named(s.guest) && s.lines.some(function (l) { return l.kind === 'package'; })) { out.push(['guest', 'Hours need an account: add their name and email', 'fa-hourglass-half']); }
        if (s.guest && s.lines.some(function (l) { return l.kind === 'exam'; })) { out.push(['who', 'An exam needs a member, not someone new', 'fa-graduation-cap']); }
        missKey = key; missVal = out;
        return out;
    };
    vm.miss = function (k) {
        if (k === 'who') { if (vm.s.guest && vm.s.lines.some(function (l) { return l.kind === 'exam'; })) { vm.s.guest = null; vm.s.whoV = ''; } $timeout(function () { McPickOpen('shp-who'); }, 0); return; }
        if (k === 'find') { vm.sheet = false; $timeout(function () { var el = document.getElementById('shp-q'); if (el) { el.focus(); } }, 0); return; }
        vm.s.tried = true;
        $timeout(function () { var el = document.getElementById(vm.badMail() ? 'shp-g-email' : 'shp-g-first'); if (el) { el.focus(); } }, 0);
    };
    function McPickOpen(id) { var el = document.getElementById(id); if (el) { el.focus(); el.click(); } }
    vm.whoPicked = function (v) {
        var s = vm.s;
        if (v === 'new') { s.m = null; s.guest = s.guest || { first: '', last: '', email: '' }; s.payHint = ''; vm.whoList = [{ v: 'new', t: 'Someone new', s: 'Not a member', ic: 'fa-user-plus' }]; return; }
        if (!v) { s.m = null; s.guest = null; s.payHint = ''; return; }
        var it = (vm.whoList || []).filter(function (x) { return x.v === v; })[0] || {};
        s.m = { user_id: +v, name: it.t || 'The member', email: it.q || '' };
        s.guest = null;
        s.payHint = '';
        McPayData.member(vm.club, +v).then(function (d) {
            if (!alive || !s.m || s.m.user_id !== +v || !d || d.success === false) { return; }
            var bits = [], card = ((d.cards && d.cards.list) || []).filter(function (c) { return c.default; })[0] || ((d.cards && d.cards.list) || [])[0];
            if (d.mandate && d.mandate.works) { bits.push('Direct debit'); }
            if (card) { bits.push((card.brand || 'Card') + ' •••• ' + card.last4 + ' saved'); }
            s.payHint = bits.length ? bits.join(' · ') : 'Nothing saved to pay with' + (vm.t.club.card_machine ? ': card machine, or a card typed in' : ': a card typed in');
        });
    };
    vm.whoList = [];
    vm.findWho = function (q) { return vm.findMember(q).then(function (res) { vm.whoList = (res.items || []).slice(); return res; }); };
    vm.clearAsk = function () { vm.s.clear = true; };
    vm.clearNo = function () { vm.s.clear = false; };
    vm.clearGo = function () { var rec = vm.s.rec; vm.s = McShopTill.reset(vm.club); if (rec) { ToastService.warning(rec.number + ' is unchanged, and still not paid'); } vm.needs = needsItems(); };
    function syncSale() {
        var s = vm.s;
        if (!s.rec || !vm.t) { return; }
        var fresh = [].concat(vm.t.unpaid || [], vm.t.to_finish || []).filter(function (x) { return x.invoice_id === s.rec.invoice_id; })[0];
        if (fresh && s.stage !== 'edit') { s.rec = fresh; }
    }

    /* the payment: record the sale (one invoice), then Take payment */
    function body() {
        var s = vm.s, lines = [];
        s.lines.forEach(function (l) {
            if (l.kind === 'item') { lines.push({ kind: 'item', item_id: l.id, quantity: l.q }); }
            else if (l.kind === 'oneoff') { lines.push({ kind: 'oneoff', title: l.t, quantity: l.q, price: l.price, vat_rate: vm.vatOn ? l.vat : 0 }); }
            else if (l.kind === 'voucher') { for (var i = 0; i < Math.max(1, Math.round(l.q)); i++) { var c = i === 0 ? vm.codeOf(l) : null; lines.push(c ? { kind: 'voucher', experience_id: l.id, code: c.code } : { kind: 'voucher', experience_id: l.id }); } }
            else if (l.kind === 'package') { lines.push({ kind: 'package', package_id: l.id, quantity: l.q }); }
            else if (l.kind === 'exam') { lines.push({ kind: 'exam', exam_id: l.id }); }
        });
        var g = s.guest, cust = s.m ? { kind: 'member', user_id: s.m.user_id }
            : g && (g.first.trim() || g.last.trim() || g.email.trim()) ? { kind: 'new', first_name: g.first.trim(), last_name: g.last.trim(), email: g.email.trim() } : { kind: 'walkin' };
        return { customer: cust, lines: lines };
    }
    var WHY = { NOT_A_MEMBER: 'Choose a member who belongs to the club.', ONE_CODE: 'One discount code per sale: take one of them off.', NOT_PRICED: 'One of the exams has no price yet: set it under Exam results → Prices.' };
    vm.pay = function () {
        var s = vm.s, miss = vm.missing();
        if (miss.length) { s.tried = true; fx({ shake: 1 }); ToastService.warning(miss[0][1] + ' first'); return; }
        if (!vm.ready) { ToastService.warning('The till is not ready on this server yet'); return; }
        s.err = null; s.stage = 'working'; s.step = 0;
        var b = body(), was = s.rec;
        (was ? D.updateSale(vm.club, was.invoice_id, b) : D.createSale(vm.club, b)).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) {
                s.stage = 'edit'; s.step = 0;
                var lineAt = r && r.line != null ? +r.line : null;
                s.err = r && r.error === 'CODE_REFUSED' ? (r.message || 'That code can’t be used.') : (r && WHY[r.error]) || (r && r.message) || 'The sale could not be recorded. Nothing was taken.';
                s.errLine = lineAt;
                ToastService.handledInline();
                return;
            }
            s.rec = r.sale; s.step = 1;
            $timeout(function () { openPay(r.sale, true); }, 600);
        });
    };
    function methodOf(how) { return { machine: 'card_machine', saved: 'saved_card', 'new': 'new_card', dd: 'direct_debit', record: 'credit' }[how] || null; }
    function openPay(rec, mine) {
        var c = rec.customer || {};
        if (c.kind === 'member' || c.member) {
            McPay.take({ club_id: vm.club, user_id: c.user_id, invoices: [rec.invoice_id], name: c.name }).then(function (res) {
                if (!alive) { return; }
                if (res && res.done) { complete(rec, { method: methodOf(res.how) }, mine, res.how); return; }
                notPaid(rec, mine, 'The payment box was closed before anything was taken.');
            });
            return;
        }
        vm.other = { rec: rec, mine: mine, step: 'choose', how: 'cash', ref: '', err: null, machine: !!(vm.t.club && vm.t.club.card_machine) };
    }
    function notPaid(rec, mine, why) {
        if (mine && vm.s.rec && vm.s.rec.invoice_id === rec.invoice_id) { vm.s.stage = 'unpaid'; vm.s.why = why; }
        refreshTill();
    }
    function complete(rec, b, mine, how) {
        D.complete(vm.club, rec.invoice_id, b || {}).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) {
                notPaid(rec, mine, r && r.error === 'NOT_PAID' ? (how === 'record' ? 'Less than the sale was recorded: it went on their account as credit, and this sale is still to pay.' : 'The payment has not gone through yet.') : (r && r.message) || 'The sale could not be finished.');
                ToastService.handledInline();
                return;
            }
            if (mine && vm.s.rec && vm.s.rec.invoice_id === rec.invoice_id) { vm.s.rec = r.sale; vm.s.stage = 'sold'; vm.fx = { sold: 1 }; if (vm.phone) { vm.sheet = true; } }
            else { ToastService.success(r.sale.number + (r.sale.status === 'dd' ? ' goes out with the next direct debit' : ' is paid')); vm.snew = r.sale.invoice_id; }
            refreshTill();
        });
    }
    var METHOD = { card_machine: 'The card machine', saved_card: 'A saved card', new_card: 'A card', direct_debit: 'Direct debit', credit: 'Cash or bank transfer, as account credit', cash: 'Cash', transfer: 'Bank transfer' };
    vm.howOf = function (r) {
        if (!r) { return ''; }
        var m = r.method ? METHOD[r.method] || String(r.method).replace(/_/g, ' ') : '';
        return r.method === 'cash' || r.method === 'transfer' ? m + (r.method_detail ? ' · ' + r.method_detail : '') : r.method_detail || m;
    };
    /* what else the Sold panel says that the server's sentences leave out: no e-mail = nothing sent; stock running low */
    function soldNotes() {
        var s = vm.s, r = s.rec;
        if (!r || s.stage !== 'sold') { return; }
        var out = [], said = (r.happened || []).join(' ');
        if (!(r.customer && r.customer.email) && !/receipt/i.test(said)) { out.push(['fa-print', 'quiet', 'No email was given, so no receipt was sent.']); }
        (r.lines || []).forEach(function (l) {
            var e = l.shop_item_id ? vm.byKey['i:' + l.shop_item_id] : null;
            if (e && e.stock != null && e.stock <= (e.low || 0)) { out.push(['fa-box-open', 'careful', '<b>' + String(e.t).replace(/[&<>"]/g, '') + '</b>: ' + (e.stock > 0 ? e.stock + ' left' : 'none left') + ' by ToAviate’s count.']); }
        });
        s.notes = out;
    }
    function refreshTill() {
        D.till(vm.club).then(function (t) {
            if (!alive || !t || !t.success) { return; }
            vm.t = t; buildEntries(); vm.needs = needsItems(); soldNotes();
            if (vm.page === 'sales') { load(); }
        });
    }
    vm.take = function (rec) { if (!rec) { return; } openPay(rec, vm.s.rec && vm.s.rec.invoice_id === rec.invoice_id); };
    vm.finish = function (rec) { complete(rec, {}, vm.s.rec && vm.s.rec.invoice_id === rec.invoice_id); };
    vm.change = function (rec) {
        var s = vm.s;
        rec = rec || s.rec;
        if (!rec) { return; }
        if (s.rec !== rec && (s.lines.length || s.stage !== 'edit') && s.stage !== 'sold' && !(s.rec && s.rec.invoice_id === rec.invoice_id)) { ToastService.warning('The till has a sale in progress', 'Finish it or start again first.'); return; }
        s = vm.s = McShopTill.reset(vm.club);
        s.rec = rec;
        var c = rec.customer || {};
        if (c.kind === 'member') { s.m = { user_id: c.user_id, name: c.name, email: c.email || '' }; s.whoV = String(c.user_id); vm.whoList = [{ v: String(c.user_id), t: c.name, s: 'Member', av: 'member' }]; }
        else if (c.kind === 'new' || c.kind === 'walkin') { var p = String(c.name || '').split(' '); s.guest = { first: c.kind === 'walkin' ? '' : p[0] || '', last: c.kind === 'walkin' ? '' : p.slice(1).join(' '), email: c.email || '' }; s.whoV = 'new'; vm.whoList = [{ v: 'new', t: 'Someone new', s: 'Not a member', ic: 'fa-user-plus' }]; }
        s.lines = (rec.lines || []).map(function (l, i) {
            var kind = l.kind === 'shop' && l.shop_item_id ? 'item' : l.kind === 'voucher' ? 'voucher' : l.kind === 'pkg' ? 'package' : l.kind === 'exam' ? 'exam' : 'oneoff';
            var key = kind === 'item' ? 'i:' + l.shop_item_id : kind === 'voucher' ? 'v:' + (l.experience_id || l.voucher_id || i) : kind === 'package' ? 'p:' + l.package_id : kind === 'exam' ? 'e:' + (l.exam_id || i) : 'x:' + l.id;
            var e = vm.byKey[key] || {};
            return { key: key, kind: kind, id: e.id || l.shop_item_id || l.package_id || l.exam_id || 0, t: e.t || l.title, s: e.s || '', price: e.price != null ? e.price : +l.price, vat: l.vat_rate, q: +l.quantity || 1, ic: e.ic || 'fa-pen', tone: e.tone || 'x', code: null };
        });
        if (vm.page !== 'till') { $state.go('dashboard.v2.mc_shop', {}); return; }
        if (vm.phone) { vm.sheet = true; }
    };
    vm.voidAsk = function () { vm.s.cancel = true; };
    vm.voidNo = function () { vm.s.cancel = false; };
    vm.voidGo = function (rec) {
        rec = rec || vm.s.rec;
        D.cancel(vm.club, rec.invoice_id, {}).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not cancelled', (r && r.message) || 'The sale could not be cancelled.'); return; }
            if (vm.s.rec && vm.s.rec.invoice_id === rec.invoice_id) { vm.s = McShopTill.reset(vm.club); }
            vm.sconfirm = null;
            ToastService.success(rec.number + ' is cancelled', custName(rec) + ' owes nothing for it.');
            refreshTill();
        });
    };
    vm.newSale = function () { vm.s = McShopTill.reset(vm.club); vm.sheet = false; vm.q = ''; catalogue(); };

    /* someone who is not a member: the card machine, or cash / a bank transfer recorded by hand */
    vm.otherClose = function () {
        var O = vm.other; if (!O || O.step === 'busy' || O.step === 'machine') { return; }
        vm.other = null; notPaid(O.rec, O.mine, 'The payment box was closed before anything was taken.');
    };
    vm.otherMachine = function () {
        var O = vm.other, r = O.rec, walkin = !(r.customer && r.customer.name) || (r.customer && r.customer.kind === 'walkin');
        O.step = 'machine';
        // Q45 (owner, 21 Nov 2026): the server takes a walk-in's card at the reader like a member's; the receipt line only
        // when they gave an e-mail (Stripe sends the card receipt to it, the shop its own)
        vm.machineRun = { club_id: vm.club, user_id: (r.customer && r.customer.user_id) || 0, invoice_ids: [r.invoice_id], amount: r.total, what: 'Shop sale · ' + r.number, name: custName(r),
            first: walkin ? 'the customer' : custName(r).split(' ')[0], receipt: !!(r.customer && r.customer.email) };
    };
    /* Q45: "A card, typed in" for someone who is not a member — McPay's guest mode (no credit, no saved card), the sale's
       invoice only; it is finished on the server when paid, then the Sold panel as for any way */
    vm.otherCard = function () {
        var O = vm.other, r = O.rec;
        vm.other = null;
        McPay.take({ club_id: vm.club, guest: true, user_id: (r.customer && r.customer.user_id) || 0, invoices: [r.invoice_id], name: custName(r), prefer: 'new' }).then(function (res) {
            if (!alive) { return; }
            if (res && res.done && !res.unrecorded) {
                var m = res.how === 'machine' ? 'card_machine' : res.how === 'record' ? (res.record_how === 'transfer' ? 'transfer' : 'cash') : 'new_card';
                complete(O.rec, { method: m }, O.mine, res.how);
                return;
            }
            notPaid(O.rec, O.mine, res && res.unrecorded ? 'The card was charged but could not be put on the sale: the club will check it. Don’t take it again.' : 'The payment box was closed before anything was taken.');
        });
    };
    vm.machinePaid = function () { if (vm.other) { vm.other.paid = true; } };
    vm.machineClosed = function (how, err) {
        var O = vm.other; vm.machineRun = null;
        if (!O) { return; }
        if (how === 'done' || O.paid) { vm.other = null; complete(O.rec, { method: 'card_machine' }, O.mine, 'machine'); return; }
        O.step = 'choose';
        if (err) { O.err = 'The card machine could not take it: ' + err + ' Take it in cash or by bank transfer instead.'; }
    };
    vm.otherCash = function () { vm.other.step = 'cash'; };
    vm.otherGo = function () {
        var O = vm.other;
        if ((O.ref || '').length > 120) { O.err = 'Keep the note to 120 characters.'; return; }
        O.step = 'busy';
        D.record(vm.club, O.rec.invoice_id, { how: O.how, reference: (O.ref || '').trim() || null }).then(function (r) {
            if (!vm.other) { return; }
            if (!r || !r.success) {
                O.step = 'cash';
                O.err = r && r.error === 'USE_TAKE_PAYMENT' ? 'They are a member: take it through Take payment, as account credit.' : (r && r.message) || 'It could not be recorded.';
                ToastService.handledInline();
                return;
            }
            vm.other = null;
            if (O.mine && vm.s.rec && vm.s.rec.invoice_id === O.rec.invoice_id) { vm.s.rec = r.sale; vm.s.stage = 'sold'; vm.fx = { sold: 1 }; }
            else { ToastService.success(O.rec.number + ' is recorded as paid'); }
            refreshTill();
        });
    };

    /* the receipt by e-mail (again) */
    vm.receipt = function (rec, email) {
        D.receipt(vm.club, rec.invoice_id, email ? { email: email } : {}).then(function (r) {
            if (r && r.success) { rec._ask = false; ToastService.success('The receipt is on its way', (email || (rec.customer && rec.customer.email) || '') + ''); return; }
            if (r && r.error === 'NO_EMAIL') { rec._ask = true; rec._email = ''; ToastService.handledInline(); return; }
            rec._mailErr = (r && r.message) || 'The receipt could not be sent.';
            ToastService.handledInline();
        });
    };
    vm.receiptTo = function (rec) { if (!MAIL.test((rec._email || '').trim())) { rec._mailErr = 'That doesn’t look like an email address.'; return; } rec._mailErr = null; vm.receipt(rec, rec._email.trim()); };
    vm.openInvoice = function (rec) { $state.go('dashboard.v2.mc_invoices', { open: rec.invoice_id, q: rec.number }); };

    /* a one-off item (today's CUSTOM ITEM tab) */
    vm.oneOff = function (fromQ) {
        var s = vm.s;
        if (s.stage === 'sold') { s = vm.s = McShopTill.reset(vm.club); }
        else if (s.stage !== 'edit') { ToastService.warning('Take the payment for ' + (s.rec ? s.rec.number : 'this sale') + ', or cancel it, before starting another sale'); return; }
        if (vm.page !== 'till') { $state.go('dashboard.v2.mc_shop', {}).then(function () { }); return; }
        vm.one = { t: fromQ ? (vm.q || '').trim() : '', p: '', q: '1', vat: '20', keep: false, err: {} };
        vm.sheet = false;
        $timeout(function () { var el = document.getElementById(vm.one && vm.one.t ? 'shp-o-p' : 'shp-o-t'); if (el) { el.focus(); } }, 40);
    };
    vm.oneAdd = function () {
        var o = vm.one, p = parseFloat(o.p), q = parseFloat(o.q), e = {}, vat = vm.vatOn ? parseFloat(o.vat) : 0;
        if (!o.t.trim()) { e.t = 'Say what it is.'; }
        if (o.p === '' || isNaN(p) || p < 0 || p > 100000) { e.p = 'A price between ' + McFmt.money(0, vm.cur) + ' and ' + McFmt.money(100000, vm.cur) + '.'; }
        if (isNaN(q) || q <= 0 || q > 1000) { e.q = 'More than 0, and 1,000 at most.'; }
        o.err = e;
        if (Object.keys(e).length) { return; }
        var add = function (key, kind, id) {
            vm.s.lines.push({ key: key, kind: kind, id: id, t: o.t.trim(), s: 'One-off item', price: Math.round(p * 100) / 100, vat: vat, q: Math.round(q * 100) / 100, ic: kind === 'item' ? 'fa-tag' : 'fa-pen', tone: kind === 'item' ? 't1' : 'x', code: null });
            vm.one = null; vm.q = ''; catalogue();
            fx({ line: key, tot: 1 });
            if (vm.phone) { vm.sheet = true; }
        };
        if (o.keep && vm.canItems) {
            o.busy = true;
            D.addItem(vm.club, { title: o.t.trim(), price: Math.round(p * 100) / 100, vat_rate: vat, on_sale: 1 }).then(function (r) {
                o.busy = false;
                if (!r || !r.success) { o.err = { t: (r && r.message) || 'It could not be kept as a shop item.' }; ToastService.handledInline(); return; }
                var id = (r.item && r.item.id) || r.id;
                add('i:' + id, 'item', id);
                ToastService.success('Added to the sale, and kept as a shop item');
                refreshTill();
            });
            return;
        }
        add('x:' + Date.now(), 'oneoff', 0);
        ToastService.success('Added to the sale');
    };
    vm.oneClose = function () { vm.one = null; };

    /* phones: the sale waits behind one button */
    vm.openSheet = function () { vm.sheet = true; };
    vm.closeSheet = function () { vm.sheet = false; };

    /* ─────────── SALES ─────────── */
    vm.sf = $stateParams.f || 'all';
    vm.sq = $stateParams.q || '';
    function decoSale(r) {
        r._st = McShopTill.ST[r.status] || McShopTill.ST.closed;
        r._who = custName(r);
        r._what = (r.lines || []).map(function (l) { return (l.quantity !== 1 ? l.quantity + ' × ' : '') + l.title; }).join(', ');
        r._day = String(r.at || '').split(' ')[0];
        r._examOpen = r.status !== 'cancelled' && (r.exams || []).some(function (x) { return x.result_needed; });
        r._done = r.status === 'paid' || r.status === 'dd';
        return r;
    }
    function buildSales() {
        var all = vm.sales || [], q = (vm.sq || '').trim().toLowerCase(), f = vm.sf, T = McFmt.today();
        var done = function (r) { return r._done; }, sum = function (l) { return Math.round(l.reduce(function (n, r) { return n + (+r.total || 0); }, 0) * 100) / 100; };
        var today = all.filter(function (r) { return done(r) && r._day === T; }), week = all.filter(done), un = all.filter(function (r) { return r.status === 'unpaid'; }), tf = all.filter(function (r) { return r.needs_complete; });
        var top = ((vm.t && vm.t.items) || []).slice().sort(function (a, b) { return (b.sold30 || 0) - (a.sold30 || 0); })[0];
        vm.tiles = [{ k: 'Today', v: McFmt.money(sum(today), vm.cur), s: McFmt.plural(today.length, 'sale') },
            { k: 'The last 7 days', v: McFmt.money(sum(week), vm.cur), s: McFmt.plural(week.length, 'sale') + ', paid or in a direct debit' },
            { k: 'Not paid yet', v: McFmt.money(sum(un), vm.cur), s: un.length ? McFmt.plural(un.length, 'sale') + ' waiting at the top of the list' : 'Every sale is paid', tone: un.length ? 'attn' : 'good' },
            { k: 'Sold most this month', v: top && top.sold30 ? top.title : 'Nothing yet', words: true, s: top && top.sold30 ? top.sold30 + ' sold' : 'It shows here after the first sale' }];
        vm.schips = [['all', 'All', all.length], ['unpaid', 'Not paid yet', un.length, 1], ['to_finish', 'To finish', tf.length, 1], ['paid', 'Paid', week.length], ['cancelled', 'Cancelled', all.filter(function (r) { return r.status === 'cancelled'; }).length]]
            .filter(function (c) { return c[0] === 'all' || c[2] || f === c[0]; });
        var list = all.filter(function (r) {
            var okF = f === 'all' || (f === 'unpaid' ? r.status === 'unpaid' : f === 'to_finish' ? r.needs_complete : f === 'paid' ? done(r) : r.status === f);
            return okF && (!q || (r._who + ' ' + r.number + ' ' + (r.seller && r.seller.name || '') + ' ' + r._what).toLowerCase().indexOf(q) > -1);
        });
        vm.spin = list.filter(function (r) { return r.status === 'unpaid' || r.needs_complete; });
        vm.spinSum = sum(vm.spin);
        var rest = list.filter(function (r) { return !(r.status === 'unpaid' || r.needs_complete); }), groups = [], by = {};
        rest.forEach(function (r) { if (!by[r._day]) { by[r._day] = []; groups.push(r._day); } by[r._day].push(r); });
        vm.sgroups = groups.map(function (d) { var n = McFmt.daysFrom(d); return { d: d, label: (n === 0 ? 'Today · ' : n === -1 ? 'Yesterday · ' : '') + McFmt.day(d), sum: McFmt.money(sum(by[d].filter(done)), vm.cur), rows: by[d] }; });
        vm.snone = !list.length;
        vm.sempty = !all.length;
    }
    function syncSales() { $state.go('.', { f: vm.sf === 'all' ? null : vm.sf, q: vm.sq || null }, { notify: false, location: 'replace' }); }
    vm.setSf = function (f) { vm.sf = f; vm.sopen = null; buildSales(); syncSales(); };
    vm.searchSales = function () { vm.sopen = null; buildSales(); syncSales(); };
    vm.sReset = function () { vm.sf = 'all'; vm.sq = ''; buildSales(); syncSales(); };
    vm.sToggle = function (r) { vm.sopen = vm.sopen === r.invoice_id ? null : r.invoice_id; vm.sconfirm = null; };
    vm.vatOfSale = function (r) { return Math.round((r.lines || []).reduce(function (n, l) { return n + (+l.vat || 0); }, 0) * 100) / 100; };

    /* ─────────── SHOP ITEMS ─────────── */
    vm.iq = $stateParams.q || '';
    vm.if = $stateParams.f || 'all';
    vm.icat = $stateParams.cat || '';
    function iState(i) { var s = i.stock; return s == null ? 'none' : +s <= 0 ? 'out' : +s <= (+i.stock_warn || 0) ? 'low' : 'ok'; }
    vm.iState = iState;
    function itemNeeds() {
        var out = [], on = (vm.items || []).filter(function (i) { return i.on_sale; });
        on.filter(function (i) { return iState(i) === 'out'; }).forEach(function (i) { out.push({ tone: 'bad', icon: 'fa-box-open', t: i.title + ': none left', s: (i.sold30 || 0) + ' sold in the last 30 days', go: 'Open', act: 'item', id: i.id }); });
        var low = on.filter(function (i) { return iState(i) === 'low'; });
        if (low.length) { out.push({ tone: 'warn', icon: 'fa-boxes', t: low.length === 1 ? low[0].title + ': ' + low[0].stock + ' left' : low.length + ' items are running low', s: low.length === 1 ? 'You asked to be warned at ' + low[0].stock_warn : low.map(function (i) { return i.title; }).join(', '), go: low.length === 1 ? 'Show it' : 'Show them', act: 'filter', v: 'low' }); }
        if (vm.canItems) { on.filter(function (i) { return !i.accounting_ref; }).slice(0, 1).forEach(function (i) { out.push({ tone: '', icon: 'fa-calculator', t: i.title + ' has no accounting code', s: 'Its sales are filed under “other” in the export', go: 'Add one', act: 'edit', id: i.id }); }); }
        return out;
    }
    function buildItems() {
        var all = vm.items || [], q = (vm.iq || '').trim().toLowerCase(), f = vm.if;
        var lowish = function (i) { var s = iState(i); return i.on_sale && (s === 'low' || s === 'out'); };
        vm.ichips = [['all', 'All', all.length], ['on', 'On sale', all.filter(function (i) { return i.on_sale; }).length], ['off', 'Not on sale', all.filter(function (i) { return !i.on_sale; }).length], ['low', 'Low or none left', all.filter(lowish).length, 1]]
            .filter(function (c) { return c[0] === 'all' || c[2] || f === c[0]; });
        vm.icats = vm.cats.filter(function (c) { return all.some(function (i) { return i.category === c; }); });
        vm.ilist = all.filter(function (i) {
            return (f === 'all' || (f === 'on' ? i.on_sale : f === 'off' ? !i.on_sale : lowish(i))) && (!vm.icat || i.category === vm.icat)
                && (!q || (i.title + ' ' + (i.description || '') + ' ' + (i.category || '') + ' ' + (i.accounting_ref || '')).toLowerCase().indexOf(q) > -1);
        }).map(function (i) {
            i._tone = McShopTill.tone(vm.cats, i.category); i._st = iState(i);
            if (i.has_picture) { loadPic(i.id); }
            var v = vm.vatOn ? +i.vat_rate || 0 : 0; i._net = Math.round(i.price / (1 + v / 100) * 100) / 100; i._v = v;
            return i;
        });
    }
    function syncItems() { $state.go('.', { f: vm.if === 'all' ? null : vm.if, q: vm.iq || null, cat: vm.icat || null }, { notify: false, location: 'replace' }); }
    vm.iFilter = function (f) { vm.if = f; vm.iopen = null; vm.idel = null; buildItems(); syncItems(); };
    vm.iSearch = function () { vm.iopen = null; buildItems(); syncItems(); };
    vm.iCat = function (c) { vm.icat = c; vm.iopen = null; buildItems(); syncItems(); };
    vm.iReset = function () { vm.if = 'all'; vm.iq = ''; vm.icat = ''; buildItems(); syncItems(); };
    vm.iOpen = function (id) {
        if (vm.page !== 'items') { $state.go('dashboard.v2.mc_shop_items', {}); return; }
        vm.iopen = vm.iopen === id ? null : id; vm.idel = null; vm.inew = null;
        if (vm.iopen) { $timeout(function () { var el = document.querySelector('[data-row="i' + id + '"]'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 40); }
    };
    vm.iNew = function () { $state.go('dashboard.v2.mc_shop_item_add', { cat: vm.icat || null }); };
    vm.iEdit = function (id) { $state.go('dashboard.v2.mc_shop_item', { item_id: id }); };
    vm.iDup = function (id) { $state.go('dashboard.v2.mc_shop_item_add', { copy: id }); };
    vm.starter = function (i) { $state.go('dashboard.v2.mc_shop_item_add', { idea: i }); };
    vm.iOn = function (i) {
        var to = !i.on_sale;
        D.editItem(vm.club, i.id, { on_sale: to ? 1 : 0 }).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not saved', (r && r.message) || 'The item could not be changed.'); return; }
            i.on_sale = to; buildItems(); vm.needs = needsItems();
            ToastService.success(to ? i.title + ' is back on the till' : i.title + ' is off sale', to ? '' : 'It stays in this list.');
        });
    };
    vm.iStock = function (i, change) {
        D.stock(vm.club, i.id, { change: change }).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not saved', (r && r.message) || 'The stock could not be put right.'); return; }
            var it = r.item || {}; i.stock = it.stock !== undefined ? it.stock : Math.max(0, (+i.stock || 0) + change); buildItems(); vm.needs = needsItems();
        });
    };
    vm.iCount = function (i) {
        D.stock(vm.club, i.id, { count: 0 }).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not saved', (r && r.message) || 'Counting could not be started.'); return; }
            i.stock = 0; if (i.stock_warn == null) { i.stock_warn = 2; } buildItems(); vm.needs = needsItems();
            ToastService.success('Counting ' + i.title + ' from 0', 'Set what is on the shelf.');
        });
    };
    vm.iDel = function (id) { vm.idel = id || null; };
    vm.iDelGo = function (i) {
        var at = vm.items.indexOf(i);
        vm.items.splice(at, 1); vm.iopen = null; vm.idel = null;
        var u = vm.undo = { item: i, at: at };
        buildItems(); vm.needs = needsItems();
        if (undoTimer) { $timeout.cancel(undoTimer); }
        undoTimer = $timeout(function () {
            if (vm.undo !== u) { return; }
            vm.undo = null;
            D.deleteItem(vm.club, i.id).then(function (r) {
                if (!r || !r.success) { vm.items.splice(Math.min(u.at, vm.items.length), 0, i); buildItems(); ToastService.error('Not deleted', (r && r.message) || i.title + ' could not be deleted.'); }
            });
        }, 10000);
    };
    vm.iUndo = function () { var u = vm.undo; if (!u) { return; } if (undoTimer) { $timeout.cancel(undoTimer); } vm.items.splice(u.at, 0, u.item); vm.undo = null; vm.inew = u.item.id; buildItems(); vm.needs = needsItems(); ToastService.success('“' + u.item.title + '” is back'); };
    vm.iUndoX = function () { var u = vm.undo; if (!u) { return; } if (undoTimer) { $timeout.cancel(undoTimer); } vm.undo = null; D.deleteItem(vm.club, u.item.id); };
    /* leaving the page inside the ten seconds sends the delete */
    $scope.$on('$destroy', function () { if (vm.undo) { D.deleteItem(vm.club, vm.undo.item.id); } });

    vm.go = function (p) {
        if (p === 'sales') { $state.go('dashboard.v2.mc_shop_sales', {}); return; }
        if (p === 'items') { $state.go('dashboard.v2.mc_shop_items', {}); return; }
        $state.go('dashboard.v2.mc_shop', {});
    };
}

/* ═════════════ one item: add or change it, with a live tile and invoice line beside the form ═════════════ */
app.controller('McShopItemController', McShopItemController);
McShopItemController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', 'McShopV2Data', 'McShopTill', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McShopItemController($scope, $state, $stateParams, $timeout, $q, $window, McShopV2Data, McShopTill, McClub, McRoles, McFmt, ToastService) {
    var vm = this, D = McShopV2Data, alive = true;
    vm.fmt = McFmt;
    vm.T = McShopTill;
    vm.club = McClub.id('ops');
    vm.id = +$stateParams.item_id || 0;
    /* add or change: the bar's words come from the STATE, so the edit page never says "Add an item" while it loads or when the read fails */
    vm.isEdit = $state.current.name === 'dashboard.v2.mc_shop_item';
    vm.loading = true;
    vm.RATES = [['20', '20%', 'Standard'], ['5', '5%', 'Reduced'], ['0', '0%', 'Zero or exempt'], ['other', 'Other', 'Type it']];
    $scope.$on('$destroy', function () { alive = false; });
    if (!vm.club) { vm.loading = false; vm.err = { icon: 'fa-lock', title: 'Not one of your pages', text: 'Shop items are added and changed by the club’s admins and super admins.' }; return; }
    McRoles.load(vm.club);

    vm.reload = function () { vm.err = null; vm.f = null; vm.loading = true; load(); };
    load();
    function load() {
        var calls = [D.till(vm.club)], src = vm.id || +$stateParams.copy || 0;
        if (src) { calls.push(D.item(vm.club, src)); }
        $q.all(calls).then(function (res) {
            if (!alive) { return; }
            vm.loading = false;
            var t = res[0];
            if (!t || !t.success) { vm.err = t && (t.error === 'FORBIDDEN' || t.error === 'NOT_A_MEMBER') ? { icon: 'fa-lock', title: 'Not one of your pages', text: 'Shop items are added and changed by the club’s admins and super admins.' } : { icon: 'fa-exclamation-triangle', title: 'The shop could not be loaded', text: (t && t.message) || 'Try again in a moment.', retry: true }; return; }
            vm.cur = (t.club && t.club.currency) || McClub.currency();
            vm.vatOn = !!(t.club && t.club.vat_registered);
            vm.canEdit = !!(t.can && t.can.items);
            vm.cats = (t.categories || []).slice();
            if (!vm.canEdit) { vm.err = { icon: 'fa-lock', title: 'Only an admin can change shop items', text: 'You can sell everything on the till. Ask an admin or a super admin to add or change an item.' }; return; }
            var it = null;
            if (src) {
                var r = res[1];
                if (!r || !r.success) { vm.err = r && r.error === 'NOT_FOUND' ? { icon: 'fa-tag', title: 'That item is not in the shop', text: r.message || 'It may have been deleted.' } : { icon: 'fa-exclamation-triangle', title: 'The item could not be loaded', text: (r && r.message) || 'Try again in a moment.', retry: true }; return; }
                it = r.item;
                vm.moves = r.stock_moves || [];
                if (it.has_picture) { D.picture(vm.club, it.id).then(function (u) { if (u && vm.f) { vm.f.pic = u; vm.f.pic0 = u; } }); }
            }
            if (vm.id) { vm.f = formOf(it); }
            else if (it) { var c = formOf(it); c.id = null; c.title = it.title + ' (copy)'; c.name = ''; c.stock = it.stock == null ? '' : '0'; c.pic = null; c.pic0 = null; vm.f = c; }
            else {
                var idea = McShopTill.STARTERS[+$stateParams.idea];
                vm.f = formOf(idea ? { title: idea[0], category: idea[1], icon: idea[2], on_sale: true, vat_rate: 20 } : { on_sale: true, category: $stateParams.cat || '' });
                if (idea && vm.cats.indexOf(idea[1]) < 0) { vm.cats.push(idea[1]); }
            }
            if (vm.f.cat && vm.cats.indexOf(vm.f.cat) < 0) { vm.cats.push(vm.f.cat); }
        });
    }

    function formOf(i) {
        i = i || {};
        var std = ['20', '5', '0'], v = String(i.vat_rate == null ? 20 : +i.vat_rate);
        return { id: i.id || null, name: i.title || '', title: i.title || '', description: i.description || '', price: i.price == null ? '' : Number(i.price).toFixed(2), vat: std.indexOf(v) > -1 ? v : 'other', vatOther: std.indexOf(v) > -1 ? '' : v,
            cat: i.category || '', newCat: '', addCat: false, ic: i.icon || 'fa-tag', pic: null, pic0: null, accounting_ref: i.accounting_ref || '', count: i.stock != null, stock: i.stock == null ? '' : String(i.stock),
            low: i.stock_warn == null ? '2' : String(i.stock_warn), on: i.on_sale !== false && i.on_sale !== 0, tried: false, saving: false, del: false };
    }
    vm.rate = function () { var f = vm.f, v = f.vat === 'other' ? parseFloat(f.vatOther) : parseFloat(f.vat); return isNaN(v) ? 0 : v; };
    vm.net = function () { var p = parseFloat(vm.f.price); return isNaN(p) ? 0 : Math.round(p / (1 + (vm.vatOn ? vm.rate() : 0) / 100) * 100) / 100; };
    vm.priceOk = function () { return !isNaN(parseFloat(vm.f.price)); };
    vm.errors = function () {
        var f = vm.f, e = {}, p = parseFloat(f.price), v = parseFloat(f.vatOther);
        if (!f.title.trim()) { e.title = 'Give it a name.'; } else if (f.title.trim().length > 255) { e.title = 'A shorter name, please: 255 characters at most.'; }
        if (f.price === '' || isNaN(p)) { e.price = 'Type what the customer pays.'; } else if (p < 0 || p > 100000) { e.price = 'Between ' + McFmt.money(0, vm.cur) + ' and ' + McFmt.money(100000, vm.cur) + '.'; }
        if (vm.vatOn && f.vat === 'other' && (isNaN(v) || v < 0 || v > 100)) { e.vat = 'A rate between 0 and 100.'; }
        // E6 (owner, 22 Nov 2026): a rate with decimals is kept exactly (12.5), two decimal places at most; until the server's
        // migration has run it still refuses decimals itself, and that refusal shows under this box (f.server.vat)
        else if (vm.vatOn && f.vat === 'other' && Math.abs(v * 100 - Math.round(v * 100)) > 0.000001) { e.vat = 'Two decimal places at most, for example 12.5.'; }
        if (f.count && !/^\d+$/.test(String(f.stock).trim())) { e.stock = 'A whole number, 0 or more.'; }
        if (f.count && f.low !== '' && !/^\d+$/.test(String(f.low).trim())) { e.low = 'A whole number, 0 or more.'; }
        if (f.server) { angular.forEach(f.server, function (m, k) { if (!e[k]) { e[k] = m; } }); }
        return e;
    };
    vm.err0 = function () { return vm.f && vm.f.tried ? vm.errors() : {}; };
    vm.missKeys = function () { return Object.keys(vm.errors()); };
    vm.left = function () {
        var f = vm.f, st = f.count && /^\d+$/.test(f.stock) ? parseInt(f.stock, 10) : null, lowAt = parseInt(f.low, 10) || 0;
        return st == null ? '' : st <= 0 ? 'None left' : st <= lowAt ? st + ' left' : '';
    };
    vm.tone = function () { return McShopTill.tone(vm.cats, vm.f.cat); };
    vm.setCat = function (c) { vm.f.cat = vm.f.cat === c ? '' : c; };
    vm.catNew = function () { vm.f.addCat = true; vm.f.newCat = ''; $timeout(function () { var el = document.getElementById('shp-i-nc'); if (el) { el.focus(); } }, 0); };
    vm.catAdd = function () {
        var name = (vm.f.newCat || '').trim(); if (!name) { return; }
        var same = vm.cats.filter(function (c) { return c.toLowerCase() === name.toLowerCase(); })[0];
        if (!same) { same = name; vm.cats.push(name); }
        vm.f.cat = same; vm.f.addCat = false;
    };
    vm.setIc = function (ic) { vm.f.ic = ic; vm.f.pic = null; };
    vm.setVat = function (v) { vm.f.vat = v; if (v === 'other') { $timeout(function () { var el = document.getElementById('shp-i-v'); if (el) { el.focus(); } }, 0); } };
    vm.photo = function (files) {
        var file = files && files[0];
        if (!file) { return; }
        if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { ToastService.warning('A JPEG, PNG or WebP picture, please'); return; }
        if (file.size > 2 * 1024 * 1024) { ToastService.warning('That picture is over 2 MB', 'Choose a smaller one.'); return; }
        var rd = new FileReader();
        rd.onload = function () { $scope.$applyAsync(function () { vm.f.pic = rd.result; }); };
        rd.readAsDataURL(file);
    };
    vm.photoOff = function () { vm.f.pic = null; };
    vm.focus = function (k) { var el = document.getElementById({ title: 'shp-i-t', price: 'shp-i-p', vat: 'shp-i-v', stock: 'shp-i-s', low: 'shp-i-l' }[k]); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } };
    vm.save = function () {
        var f = vm.f, e;
        f.tried = true; f.server = null;
        e = vm.errors();
        var keys = Object.keys(e);
        if (keys.length) { ToastService.warning(e[keys[0]]); $timeout(function () { vm.focus(keys[0]); }, 0); return; }
        f.saving = true;
        var b = { title: f.title.trim(), description: f.description.trim(), price: Math.round(parseFloat(f.price) * 100) / 100, vat_rate: vm.vatOn ? vm.rate() : 0, accounting_ref: f.accounting_ref.trim(),
            category: f.cat || null, icon: f.ic || 'fa-tag', on_sale: f.on ? 1 : 0, stock: f.count ? parseInt(f.stock, 10) : null, stock_warn: f.count && f.low !== '' ? parseInt(f.low, 10) : null };
        (f.id ? D.editItem(vm.club, f.id, b) : D.addItem(vm.club, b)).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) {
                f.saving = false;
                if (r && r.field) { f.server = {}; f.server[r.field === 'stock_warn' ? 'low' : r.field === 'vat_rate' ? 'vat' : r.field] = r.message || 'Check this'; }
                else { f.saveErr = (r && r.message) || 'The item could not be saved.'; }
                ToastService.handledInline();
                return;
            }
            var id = f.id || (r.item && r.item.id) || r.id;
            var pic = f.pic !== f.pic0 ? (f.pic ? D.setPicture(vm.club, id, { data: f.pic }) : D.setPicture(vm.club, id, { remove: true })) : $q.when({ success: true });
            pic.then(function (p) {
                if (p && p.success === false) { ToastService.warning('Saved, but the picture was not', p.message || ''); }
                D.forget(vm.club, id);
                ToastService.success(f.id ? b.title + ' is saved' : b.title + ' is in the shop' + (b.on_sale ? ' and on the till' : ''));
                $state.go('dashboard.v2.mc_shop_items', {});
            });
        });
    };
    vm.delAsk = function (v) { vm.f.del = !!v; };
    vm.delGo = function () {
        D.deleteItem(vm.club, vm.f.id).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not deleted', (r && r.message) || 'The item could not be deleted.'); return; }
            ToastService.success('“' + vm.f.name + '” is deleted', 'Its past sales stay on their invoices.');
            $state.go('dashboard.v2.mc_shop_items', {});
        });
    };
    vm.back = function () { $state.go('dashboard.v2.mc_shop_items', {}); };
}

/* ═════════════ {{ sale.method | shpMethod }} — how a sale was paid, in words ═════════════ */
app.filter('shpMethod', ShpMethodFilter);
ShpMethodFilter.$inject = [];
function ShpMethodFilter() {
    var W = { card_machine: 'The card machine', saved_card: 'A saved card', new_card: 'A card', direct_debit: 'Direct debit', credit: 'Cash or bank transfer, as account credit', cash: 'Cash', transfer: 'Bank transfer' };
    return function (m) { return m ? W[m] || String(m).replace(/_/g, ' ') : ''; };
}

/* ═════════════ shp-file="vm.photo(files)" — a picture chosen (the input inside) or dropped on the element ═════════════ */
app.directive('shpFile', ShpFileDirective);
ShpFileDirective.$inject = [];
function ShpFileDirective() {
    return {
        restrict: 'A',
        link: function (scope, el, attrs) {
            function give(files) { if (files && files.length) { scope.$apply(function () { scope.$eval(attrs.shpFile, { files: files }); }); } }
            var input = el[0].querySelector('input[type="file"]');
            if (input) { input.addEventListener('change', function () { give(input.files); input.value = ''; }); }
            el.on('dragover', function (ev) { ev.preventDefault(); el.addClass('ta-drop--over'); });
            el.on('dragleave', function () { el.removeClass('ta-drop--over'); });
            el.on('drop', function (ev) { ev.preventDefault(); el.removeClass('ta-drop--over'); var dt = ev.dataTransfer || (ev.originalEvent && ev.originalEvent.dataTransfer); give(dt && dt.files); });
        }
    };
}
