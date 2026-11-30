/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — THE ONE PICKER (foundation, 19 Nov 2026). Design: mockups/manage-club/ac-pick.js (MCAc.pick, MCPick.pick)
   and components.html. Owner, 19 Nov 2026: "no old-fashioned drop-downs" — no Manage Club v2 page uses a native <select>.
   It is picker B of the design system (.ta-combo in ta-base.css + .mc-acp* in css/v2/mc-core.css): click / tap / start typing
   and the list is there; typing narrows it (part of a name, initials "ke", an e-mail, a code, several words in any order,
   accents and capitals ignored; "mtj" / "gbmtj" / "152" / "pa28" for aircraft); ↑ ↓ move, Enter chooses, Esc closes, Tab
   leaves; the match is underlined; a row that can't be chosen is grey and says why. It opens only when ASKED (a click, a key,
   typing — never on focus alone). Inside something that would cut the list off (a dialog, a scrolling card or table) it is
   laid over the window (fixed); on a phone (≤ 768px) it takes the whole screen with Cancel (one) or Done (several).

   ── <mc-ac-pick ng-model="vm.reg"> — an aircraft ──────────────────────────────────────────────────────────────────────
     ng-model     one: 'G-BMTJ' | ''        several (multi): ['G-BMTJ', 'type:C152', …] (always a NEW array is written back)
     list         [{ reg, type, model, c, id?, sub?, r?, off? }] — default: McFleet.list(club-id or McClub.id())
                    sub = a quiet second line, r = a short note on the right (html: '£159<small>an hour</small>'),
                    off = why it can't be chosen here (shown grey, not selectable)
     key="id"     the model holds the aircraft's id (as a string) instead of its registration ('type:C152' stays)
     club-id      which club's fleet when there is no list (default McClub.id())
     multi        several; types (multi only) = a row "Every Cessna 152" per type (value 'type:C152'; its aircraft show
                  ticked and locked, an aircraft of that type added later is covered); later="false" = today's only
     none="All aircraft"   a first row that means none (value ''), and the × in the field clears to it
     recent="['G-GFIG']"   shown first under "Lately" while nothing is typed (recent-label="Suggested")
     free / free="Not on ToAviate yet"   one only: a registration that is not on the list can be typed and used ("Use G-ABCD";
                  Enter or Tab takes it, in capitals)
     all          multi: "Choose them all" / "Clear them all" under the list
     placeholder, label (screen-reader name when there is no visible label), pick-id (the input's id: McPick.open(id)),
     type-names="{ PA28: 'PA28' }", wide, bar (250px for a toolbar), tight (a table row: no icon, no ×, 40px high),
     sub-wrap (the rows' second line wraps instead of being cut: when its end is the point, "Booked 10:00–12:00 by Sam"),
     error="vm.err", disabled / disabled="!vm.canEdit", on-change="vm.changed(value)"
   ── <mc-pick ng-model="vm.who" list="vm.people"> — anything else ────────────────────────────────────────────────────
     list         [{ v, t, s?, r?, q?, grp?, off?, c?, av?, ic?, lead?, cs? }]
                    v = the value · t = its name · s = a quiet second line · r = a note on the right · q = more words to find
                    it by (an e-mail, a code) · grp = a group heading (items of a group sit together) · off = why it can't be
                    chosen · c = a colour for the left edge · av = { code, colour } an INSTRUCTOR's initials, 'member' anyone
                    else (the grey person) · ic = an icon in a square ('fa-map-marker-alt') · lead = the page's own small picture
                    (trusted html, 40 × 32) · cs = shown beside the name in the closed field (an airfield's code)
     the same multi / none / recent / free (a new entry: "Use “…”", free="A new name: it is kept for next time") / all /
     placeholder / label / pick-id / wide / bar / tight / error / disabled / on-change as above, plus
     noun="member" ("No member matches"), icon="fa-user" (the field's icon), clear (a × without a "none" row),
     closed-sub (the chosen item's s beside its name when closed), search-sub="false" (typing looks in the names only),
     pin="{ v, t, s, ic }" (one row always at the bottom: "Someone new"), more="Showing 25 of 312: type to find the rest",
     on-search="vm.find(q)" → a promise of items (or { items, more }) for a big set searched on the server (2+ letters,
     250 ms, latest wins; McPickLists.memberSearch(clubId) is the members one)
   ── Services ──────────────────────────────────────────────────────────────────────────────────────────────────────────
     McPick.open('pick-id')                          open a picker from the page (send someone to the field that is missing)
     McAcWords.words(values, list[, key]) → "G-BMTJ, G-GFIG and every Cessna 172"   .regs(values, list[, key]) → covered regs
     McPickLists.people(rows), .airfields({ EGLD: 'Denham' }), .times('07:00', '21:00', 30), .simple([…] | [[v, t, s]]),
     .memberSearch(clubId[, { instructors: true }]) → function (q) for on-search, .label(list, v)
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* matching, words and the registry of open pickers — shared by both directives */
app.factory('McPickCore', McPickCore);
McPickCore.$inject = [];
function McPickCore() {
    var TYPE_NAMES = { C150: 'Cessna 150', C152: 'Cessna 152', C172: 'Cessna 172', C182: 'Cessna 182', PA28: 'Piper PA-28', PA38: 'Piper Tomahawk',
        DA40: 'Diamond DA40', DA42: 'Diamond DA42', R22: 'Robinson R22', R44: 'Robinson R44' };
    var all = [];          // live pickers: { id, open(), close(commit) }
    var seq = 0;
    var core = {
        norm: norm, initials: initials, esc: esc, mark: mark, plural: plural,
        typeName: typeName, types: types, regs: regs, words: words,
        register: register, open: openById, closeOthers: closeOthers, nextId: function () { seq++; return 'mcp-' + seq; }
    };
    return core;

    function norm(s) {
        s = String(s == null ? '' : s);
        if (s.normalize) { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
        return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    }
    function initials(t) { return String(t || '').split(/[\s\-·,]+/).filter(Boolean).map(function (w) { return w.charAt(0); }).join(''); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }
    /* underline q among the letters and digits of t, whatever the hyphens and spaces (G-BMTJ ← "bmt"); escapes every piece */
    function mark(t, q) {
        t = String(t == null ? '' : t);
        if (!q) { return esc(t); }
        var plain = norm(t), i = plain.indexOf(q);
        if (i < 0) { return esc(t); }
        var out = '', n = 0, open = false;
        for (var c = 0; c < t.length; c++) {
            var ch = t.charAt(c), an = norm(ch).length > 0;
            if (an && n === i && !open) { out += '<mark>'; open = true; }
            out += esc(ch);
            if (an) { n++; if (open && n === i + q.length) { out += '</mark>'; open = false; } }
        }
        return out + (open ? '</mark>' : '');
    }
    function typeName(list, t, names) {
        if (names && names[t]) { return names[t]; }
        if (TYPE_NAMES[t]) { return TYPE_NAMES[t]; }
        var a = (list || []).filter(function (x) { return x.type === t; })[0];
        return a && a.model ? String(a.model).replace(/^(.*-\d+)-\d+$/, '$1') : String(t || '');
    }
    function types(list) { var seen = {}, out = []; (list || []).forEach(function (x) { if (x.type && !seen[x.type]) { seen[x.type] = 1; out.push(x.type); } }); return out; }
    function valOf(a, key) { return key === 'id' ? String(a.id) : a.reg; }
    /* the registrations a list of values covers (a whole type covers every aircraft of it) */
    function regs(values, list, key) {
        values = (values || []).map(String);
        return (list || []).filter(function (x) { return values.indexOf(valOf(x, key)) > -1 || values.indexOf('type:' + x.type) > -1; }).map(function (x) { return x.reg; });
    }
    /* "G-BMTJ, G-GFIG and every Cessna 172" */
    function words(values, list, key, names) {
        list = list || []; values = (values || []).map(String);
        var order = types(list);
        var ts = values.filter(function (v) { return v.indexOf('type:') === 0; }).map(function (v) { return v.slice(5); }).sort(function (x, y) { return order.indexOf(x) - order.indexOf(y); });
        var pos = function (v) { for (var i = 0; i < list.length; i++) { if (valOf(list[i], key) === v) { return i; } } return 999; };
        var rs = values.filter(function (v) { return v.indexOf('type:') !== 0; }).sort(function (x, y) { return pos(x) - pos(y); })
            .map(function (v) { var a = list.filter(function (x) { return valOf(x, key) === v; })[0]; return a || { reg: v, type: '' }; })
            .filter(function (a) { return ts.indexOf(a.type) < 0; }).map(function (a) { return a.reg; });
        var parts = rs.concat(ts.map(function (t) { return 'every ' + typeName(list, t, names); }));
        if (!parts.length) { return ''; }
        return parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
    }
    function register(api) {
        all.push(api);
        return function () { var i = all.indexOf(api); if (i > -1) { all.splice(i, 1); } };
    }
    function closeOthers(except) { all.forEach(function (p) { if (p !== except) { p.close(true); } }); }
    function openById(id) { for (var i = 0; i < all.length; i++) { if (all[i].id() === id) { all[i].open(true); return true; } } return false; }
}

/* McPick.open(id) — open a picker from the page */
app.factory('McPick', McPick);
McPick.$inject = ['McPickCore', '$timeout'];
function McPick(McPickCore, $timeout) {
    return {
        // after a redraw the field may not exist yet: try now, then once the digest has run
        open: function (id) { if (!McPickCore.open(id)) { $timeout(function () { McPickCore.open(id); }, 0); } }
    };
}

/* McAcWords — the words for a set of chosen aircraft */
app.factory('McAcWords', McAcWords);
McAcWords.$inject = ['McPickCore'];
function McAcWords(McPickCore) {
    return {
        words: function (values, list, key, typeNames) { return McPickCore.words(values, list, key, typeNames); },
        regs: function (values, list, key) { return McPickCore.regs(values, list, key); },
        typeName: function (list, t, typeNames) { return McPickCore.typeName(list, t, typeNames); }
    };
}

/* McPickLists — ready-made lists for <mc-pick> */
app.factory('McPickLists', McPickLists);
McPickLists.$inject = ['$http', '$q', 'McPickCore'];
function McPickLists($http, $q, McPickCore) {
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    var lists = {
        /* [{ name, sub?, email?, v?, instructor?: { code, colour } | true, off?, grp?, r? }] → people: an instructor gets the
           initials circle, everyone else the grey person (the app-wide rule) */
        people: function (arr) {
            return (arr || []).map(function (p) {
                var ins = p.instructor ? (angular.isObject(p.instructor) ? p.instructor : { code: McPickCore.initials(p.name).slice(0, 2).toUpperCase() }) : null;
                return { v: p.v != null ? p.v : p.name, t: p.name, s: p.sub || '', q: p.email || '', r: p.r, off: p.off, grp: p.grp, av: ins ? { code: ins.code, colour: ins.colour } : 'member' };
            });
        },
        /* { EGLD: 'Denham' } → airfields (by name or four-letter code; the code shows beside the name when closed) */
        airfields: function (map) { return Object.keys(map || {}).map(function (k) { return { v: k, t: map[k], s: k, cs: k, q: k, ic: 'fa-map-marker-alt' }; }); },
        /* every time from → to in steps of n minutes ("9", "930", "09:30" all find 09:30) */
        times: function (from, to, step) {
            var out = [], a = String(from).split(':'), b = String(to).split(':'), m = +a[0] * 60 + +a[1], end = +b[0] * 60 + +b[1];
            for (; m <= end; m += (step || 30)) {
                var t = pad(Math.floor(m / 60)) + ':' + pad(m % 60);
                out.push({ v: t, t: t, q: t.replace(':', '') + ' ' + t.replace(':', '.') + ' ' + String(+t.slice(0, 2)) + t.slice(3) });
            }
            return out;
        },
        /* ['Monthly', 'Yearly'] or [[value, label, sub?]] */
        simple: function (arr) { return (arr || []).map(function (x) { return angular.isString(x) ? { v: x, t: x } : { v: x[0], t: x[1], s: x[2] || '' }; }); },
        label: function (list, v) { var x = (list || []).filter(function (y) { return String(y.v) === String(v); })[0]; return x ? x.t : (v == null ? '' : String(v)); },
        /* on-search for the club's current members (GET members/search/{club}, club staff only; 25 a time) */
        memberSearch: function (clubId, opts) {
            opts = opts || {};
            return function (q) {
                return $http.get('/api/v1/members/search/' + (+clubId || 0) + '?q=' + encodeURIComponent(q || '') + '&limit=' + (opts.limit || 25) + (opts.instructors ? '&instructors=1' : ''))
                    .then(function (res) {
                        var d = res.data || {};
                        var rows = (d.members || []).map(function (m) {
                            return { name: m.name || ((m.first_name || '') + ' ' + (m.last_name || '')).trim(), sub: m.membership_name || (m.instructor ? 'Instructor' : 'Member'), email: m.email || '',
                                v: String(m.user_id || m.id), instructor: +m.instructor === 1 };
                        });
                        return { items: lists.people(rows), more: !!d.more };
                    }, function () { return $q.when({ items: [], more: false, failed: true }); });
            };
        }
    };
    return lists;
}

/* ═══ the two directives share one link (aircraft = ac true) ═══ */
app.directive('mcAcPick', mcAcPickDirective);
mcAcPickDirective.$inject = ['McPickCore', 'McFleet', 'McClub', '$document', '$timeout', '$sce', '$window', '$q'];
function mcAcPickDirective(McPickCore, McFleet, McClub, $document, $timeout, $sce, $window, $q) {
    return mcPickDefinition(true, McPickCore, McFleet, McClub, $document, $timeout, $sce, $window, $q);
}
app.directive('mcPick', mcPickDirective);
mcPickDirective.$inject = ['McPickCore', 'McFleet', 'McClub', '$document', '$timeout', '$sce', '$window', '$q'];
function mcPickDirective(McPickCore, McFleet, McClub, $document, $timeout, $sce, $window, $q) {
    return mcPickDefinition(false, McPickCore, McFleet, McClub, $document, $timeout, $sce, $window, $q);
}

function mcPickDefinition(AC, C, McFleet, McClub, $document, $timeout, $sce, $window, $q) {
    /* the small picture in front of a row (x = the row's name in the template): the page's own, a person, an icon */
    function lead(x) {
        return '<span class="mc-acp__pic" ng-if="' + x + '.lead" ng-bind-html="trust(' + x + '.lead)"></span>' +
            '<span class="ta-av ta-av--member ta-combo__av" ng-if="!' + x + '.lead && ' + x + '.av === \'member\'"><i class="fas fa-user" aria-hidden="true"></i></span>' +
            '<span class="ta-av ta-combo__av" ng-if="!' + x + '.lead && ' + x + '.av && ' + x + '.av !== \'member\'" ng-attr-style="{{ ' + x + '.av.colour ? \'--av:\' + ' + x + '.av.colour : undefined }}">{{ ' + x + '.av.code }}</span>' +
            '<span class="ta-combo__lead" ng-if="!' + x + '.lead && !' + x + '.av && ' + x + '.ic"><i class="fas {{ ' + x + '.ic }}" aria-hidden="true"></i></span>';
    }
    var LEAD = lead('r');
    var template =
        '<div class="mc-acp" ng-class="rootCls()">' +
          '<div class="ta-combo" ng-class="{\'ta-combo--open\': open}">' +
            '<label class="ta-combo__box" for="{{ fid }}" ng-click="boxClick($event)">' +
              '<i class="fas {{ fieldIcon() }} ta-combo__ic" aria-hidden="true" ng-if="fieldIcon()"></i>' +
              '<span class="ta-combo__val mc-acp__val" ng-if="!multi && shownVal()">' +
                '<span class="ta-ac" ng-if="ac" ng-attr-style="{{ cur.c ? \'--ac:\' + cur.c : undefined }}">{{ cur ? cur.reg : freeVal }}<span ng-if="cur && cur.type">{{ cur.type }}</span></span>' +
                '<span class="ta-combo__pv" ng-if="!ac">' +
                  '<span class="mc-acp__pvlead" ng-if="cur && hasLead(cur)">' + lead('cur') + '</span>' +
                  '<i class="mc-acp__dot" ng-if="cur && !hasLead(cur) && cur.c" ng-attr-style="{{ \'--ac:\' + cur.c }}"></i>' +
                  '<span class="ta-combo__pvn">{{ cur ? cur.t : freeVal }}</span>' +
                  '<small class="mc-acp__cs" ng-if="cur && (cur.cs || (closedSub && cur.s))">{{ cur.cs || cur.s }}</small>' +
                '</span>' +
              '</span>' +
              '<input class="ta-combo__in" id="{{ fid }}" type="text" autocomplete="off" autocorrect="off" spellcheck="false" role="combobox"' +
                ' ng-attr-autocapitalize="{{ ac ? \'characters\' : undefined }}" aria-autocomplete="list" aria-controls="{{ fid }}-menu"' +
                ' aria-expanded="{{ open ? \'true\' : \'false\' }}" ng-attr-aria-label="{{ label || undefined }}"' +
                ' ng-attr-aria-activedescendant="{{ open && hi ? fid + \'-o\' + hi._i : undefined }}"' +
                ' ng-model="s.q" ng-change="typed()" ng-disabled="isDisabled()" placeholder="{{ ph() }}">' +
              '<span class="ta-combo__sum" ng-if="multi"><b ng-if="sumN()">{{ sumN() }}</b>{{ sumN() ? \' of \' + total() : \'\' }}</span>' +
              '<button type="button" class="ta-combo__x" ng-if="showClear()" ng-click="clear($event)" no-busy-guard aria-label="Clear"><i class="fas fa-times" aria-hidden="true"></i></button>' +
              '<i class="fas fa-chevron-down ta-combo__chev" aria-hidden="true"></i>' +
            '</label>' +
            '<button type="button" class="ta-combo__cancel" ng-click="done()" no-busy-guard>{{ multi ? \'Done\' : \'Cancel\' }}</button>' +
            '<div class="ta-combo__menu ta-combo__menu--in mc-acp__menu" id="{{ fid }}-menu" role="listbox" ng-attr-aria-multiselectable="{{ multi ? \'true\' : undefined }}" ng-if="open">' +
              '<div class="mc-acp__grp" ng-repeat="g in view.groups">' +
                '<div class="ta-combo__grp" ng-if="g.label"><span>{{ g.label }}</span><span ng-if="g.n != null">{{ g.n }}</span></div>' +
                '<button type="button" class="ta-combo__opt mc-acp__opt" ng-repeat="r in g.rows" ng-class="rowCls(r)" role="option" id="{{ fid }}-o{{ r._i }}"' +
                  ' aria-selected="{{ r._on ? \'true\' : \'false\' }}" ng-attr-aria-disabled="{{ (r.off || r._lock) ? \'true\' : undefined }}"' +
                  ' ng-attr-style="{{ r.c ? \'--ac:\' + r.c : undefined }}" ng-mousedown="$event.preventDefault()" ng-click="choose(r, $event)" no-busy-guard>' +
                  '<span class="ta-combo__lead" ng-if="r.kind === \'none\' || r.kind === \'type\'"><i class="fas fa-layer-group" aria-hidden="true"></i></span>' +
                  '<span class="ta-combo__lead" ng-if="r.kind === \'free\'"><i class="fas fa-keyboard" aria-hidden="true"></i></span>' +
                  LEAD +
                  '<span class="ta-combo__txt"><span class="ta-combo__t" ng-bind-html="r._t"></span><span class="ta-combo__s" ng-class="{\'ta-combo__s--wrap\': subWrap}" ng-if="r._s">{{ r._s }}</span></span>' +
                  '<span class="ta-combo__r" ng-if="r.r && !r.off" ng-bind-html="r.r"></span>' +
                  '<span class="mc-acp__with" ng-if="r._lock">with every {{ r._lock }}</span>' +
                  '<i class="fas fa-check ta-combo__on" aria-hidden="true" ng-show="r._on || r._lock"></i>' +
                '</button>' +
              '</div>' +
              '<div class="ta-combo__busy" ng-if="busy"><span class="ta-spin ta-spin--dark"></span>Searching…</div>' +
              '<div class="ta-combo__none" ng-if="view.nomatch && !busy"><b>No {{ ac ? \'aircraft\' : (noun || \'item\') }} matches</b><span>{{ ac ? \'Try the last letters of the registration, or the type: “mtj”, “152”.\' : \'Try fewer letters, or another word for it.\' }}</span></div>' +
              '<button type="button" class="ta-combo__opt mc-acp__opt mc-acp__opt--pin" ng-if="view.pin" ng-class="rowCls(view.pin)" role="option" id="{{ fid }}-o{{ view.pin._i }}" aria-selected="false" ng-mousedown="$event.preventDefault()" ng-click="choose(view.pin, $event)" no-busy-guard>' +
                '<span class="ta-combo__lead"><i class="fas {{ view.pin.ic || \'fa-plus\' }}" aria-hidden="true"></i></span>' +
                '<span class="ta-combo__txt"><span class="ta-combo__t">{{ view.pin.t }}</span><span class="ta-combo__s" ng-if="view.pin.s">{{ view.pin.s }}</span></span>' +
              '</button>' +
              '<div class="ta-combo__hint mc-acp__more" ng-if="more"><i class="fas fa-search" aria-hidden="true"></i><span>{{ more }}</span></div>' +
              '<div class="ta-combo__foot ta-combo__foot--keys"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to choose</span><span><kbd>Esc</kbd> to close</span>' +
                '<button type="button" class="ta-link mc-acp__done" ng-if="multi" ng-click="done()" no-busy-guard>Done</button></div>' +
              '<div class="ta-combo__foot mc-acp__all" ng-if="multi && allBtns"><button type="button" class="ta-link" ng-click="chooseAll()" no-busy-guard>Choose them all</button>' +
                '<button type="button" class="ta-link" ng-click="clearAll()" no-busy-guard>Clear them all</button></div>' +
            '</div>' +
          '</div>' +
          '<div class="mc-acp__chips" ng-if="multi && chips.length">' +
            '<span class="mc-acp__chip" ng-repeat="c in chips" ng-class="{\'mc-acp__chip--type\': c.type, \'mc-acp__chip--plain\': c.plain}" ng-attr-style="{{ c.c ? \'--ac:\' + c.c : undefined }}">' +
              '<i class="fas fa-layer-group" aria-hidden="true" ng-if="c.type"></i>{{ c.t }}<small ng-if="c.small">{{ c.small }}</small>' +
              '<button type="button" ng-if="!isDisabled()" ng-click="removeChip(c, $event)" no-busy-guard aria-label="Remove {{ c.t }}"><i class="fas fa-times" aria-hidden="true"></i></button>' +
            '</span>' +
          '</div>' +
        '</div>';

    return {
        restrict: 'E',
        require: 'ngModel',
        scope: { list: '=?', recent: '=?', typeNames: '=?', pin: '=?', error: '=?', dis: '=?disabled', onChange: '&?', onSearch: '&?' },
        template: template,
        link: function (scope, element, attrs, ngModel) {
            var phone = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
            var input = element[0].querySelector('.ta-combo__in');
            var has = function (k) { return attrs.hasOwnProperty(k) && attrs[k] !== false && attrs[k] !== 'false'; };
            scope.ac = AC;
            scope.fid = attrs.pickId || C.nextId();
            scope.multi = has('multi');
            scope.allBtns = has('all');
            scope.closedSub = has('closedSub');
            scope.subWrap = has('subWrap');   // 29 Nov 2026: sub-wrap = the rows' second line wraps instead of being cut
            scope.s = { q: '' };
            scope.open = false;
            scope.view = { groups: [], flat: [], nomatch: false, pin: null };
            scope.hi = null;
            scope.busy = false;
            scope.chips = [];
            scope.cur = null;
            scope.freeVal = '';
            scope.trust = function (h) { return $sce.trustAsHtml(String(h || '')); };
            attrs.$observe('label', function (v) { scope.label = v || ''; });
            attrs.$observe('noun', function (v) { scope.noun = v || ''; });
            attrs.$observe('more', function (v) { scope.more = v || ''; });

            var key = attrs.key === 'id' ? 'id' : 'reg';
            var base = [];            // normalised rows of the list (or the fleet)
            var found = null;         // server search results while typing (on-search)
            var known = {};           // value → row, every row ever seen (the closed field and the chips read it)
            var work = null;          // multi: the values while the list is open (committed on close)
            var wasAtOpen = '';
            // this picker in the registry (McPick.open(id); opening one closes the others)
            var me = {
                id: function () { return scope.fid; },
                open: function (focus) { scope.$evalAsync(function () { show(); if (focus && input) { input.focus(); } }); },
                close: function (commitMulti) { if (scope.open) { scope.$evalAsync(function () { hide(commitMulti); }); } }
            };
            var unreg = C.register(me);

            /* ── rows ── */
            function acRow(a) {
                var v = key === 'id' ? String(a.id) : String(a.reg);
                var reg = String(a.reg || ''), model = a.model || '';
                return { kind: 'ac', v: v, reg: reg, type: a.type || '', model: model, c: a.c || a.colour || '', sub: a.sub || '', r: a.r || '', off: a.off || '',
                    hay: C.norm(reg) + ' ' + C.norm(reg).replace(/^G/, '') + ' ' + C.norm(a.type) + ' ' + C.norm(model) + ' ' + String(model).toUpperCase() };
            }
            function genRow(x) {
                var noSub = attrs.searchSub === 'false';
                return { kind: 'gen', v: String(x.v), t: x.t == null ? String(x.v) : String(x.t), s: x.s || '', r: x.r || '', off: x.off || '', c: x.c || '', av: x.av || null, ic: x.ic || '',
                    lead: x.lead || '', cs: x.cs || '', grp: x.grp || '',
                    hay: [C.norm(x.t), String(x.t || '').toUpperCase(), noSub ? '' : C.norm(x.s), noSub ? '' : String(x.s || '').toUpperCase(), C.norm(C.initials(x.t)), C.norm(x.q), String(x.q || '').toUpperCase()].join(' ') };
            }
            function setBase(list) {
                base = (list || []).map(AC ? acRow : genRow);
                base.forEach(function (r) { known[r.v] = r; });
                render();
                if (scope.open) { build(); }
            }
            function find(v) { return known[String(v)] || null; }
            function names() { return scope.typeNames || null; }

            /* ── values ── */
            function modelVals() {
                var m = ngModel.$viewValue;
                if (scope.multi) { return angular.isArray(m) ? m.map(String) : (m ? String(m).split(',') : []); }
                return m === null || m === undefined || m === '' ? [] : [String(m)];
            }
            function vals() { return scope.multi && work ? work : modelVals(); }
            /* whole types first (in the fleet's type order), then the list's own order */
            function inOrder(v) {
                var order = C.types(base);
                var pos = function (x) { if (String(x).indexOf('type:') === 0) { return -1000 + order.indexOf(String(x).slice(5)); } for (var i = 0; i < base.length; i++) { if (base[i].v === x) { return i; } } return 9999; };
                return v.slice().sort(function (a, b) { return pos(a) - pos(b); });
            }
            function commit(value) {
                ngModel.$setViewValue(value);
                if (scope.onChange) { scope.onChange({ value: value }); }
                render();
            }
            function render() {
                var v = modelVals();
                if (!scope.multi) {
                    scope.cur = v.length ? find(v[0]) : null;
                    // a value not (yet) on the list: a typed registration / free entry is shown as it is; an id is not
                    scope.freeVal = v.length && !scope.cur && (has('free') || (AC && key === 'reg')) ? v[0] : '';
                }
                chipsOf(vals());
            }
            ngModel.$render = render;
            function hasLead(r) { return !!(r && (r.lead || r.av || r.ic)); }
            scope.hasLead = hasLead;
            function chipsOf(v) {
                if (!scope.multi) { scope.chips = []; return; }
                var out = [], ts = v.filter(function (x) { return x.indexOf('type:') === 0; }).map(function (x) { return x.slice(5); });
                var order = C.types(base);
                ts.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }).forEach(function (t) { out.push({ v: 'type:' + t, t: 'Every ' + C.typeName(base, t, names()), type: true }); });
                inOrder(v.filter(function (x) { return x.indexOf('type:') !== 0; })).forEach(function (x) {
                    var r = find(x);
                    if (AC) { if (r && ts.indexOf(r.type) > -1) { return; } out.push({ v: x, t: r ? r.reg : x, small: r ? r.type : '', c: r ? r.c : '' }); }
                    else { out.push({ v: x, t: r ? r.t : x, plain: true, c: r ? r.c : '' }); }
                });
                scope.chips = out;
            }

            /* ── what the closed field shows ── */
            scope.shownVal = function () { return !!(scope.cur || scope.freeVal); };
            scope.fieldIcon = function () {
                if (AC) { return 'fa-plane'; }
                if (!scope.multi && scope.cur && hasLead(scope.cur)) { return ''; }
                return attrs.icon || 'fa-search';
            };
            scope.ph = function () {
                var picked = !scope.multi && scope.shownVal();
                if (scope.open && picked) { return 'Type to search'; }
                if (picked) { return 'Change'; }
                return attrs.placeholder || (AC ? (scope.multi ? 'Add an aircraft or a type' : 'Registration or type') : (scope.multi ? 'Add one' : 'Choose, or type to search'));
            };
            scope.isDisabled = function () { return attrs.disabled === '' || attrs.disabled === 'disabled' || !!scope.dis; };
            scope.showClear = function () {
                if (scope.multi || scope.isDisabled() || !scope.shownVal()) { return false; }
                return attrs.hasOwnProperty('none') || (!AC && has('clear'));
            };
            scope.sumN = function () { var v = vals(); return AC ? C.regs(v, base, key).length : v.length; };
            scope.total = function () { return base.length; };
            scope.rootCls = function () {
                return { 'mc-acp--gen': !AC, 'mc-acp--multi': scope.multi, 'mc-acp--wide': has('wide'), 'mc-acp--bar': has('bar'), 'mc-acp--tight': has('tight'), 'mc-acp--error': !!scope.error };
            };
            scope.rowCls = function (r) {
                return { 'ta-combo__opt--hi': r === scope.hi, 'ta-combo__opt--ac': !!r.c, 'ta-combo__opt--quiet': !!r.off, 'mc-acp__opt--off': !!r.off, 'mc-acp__opt--lock': !!r._lock,
                    'mc-acp__opt--none': r.kind === 'none', 'mc-acp__opt--type': r.kind === 'type', 'mc-acp__opt--free': r.kind === 'free', 'mc-acp__opt--pin': r.kind === 'pin' };
            };

            /* ── the list as it stands (rebuilt when the list opens, on every keystroke, and on every multi toggle) ── */
            function build(keepHi) {
                var raw = scope.s.q || '', q = C.norm(raw), words = raw.toUpperCase().split(/\s+/).filter(Boolean), typing = !!q;
                var v = vals(), groups = [], any = false, rows = (typing && found) ? found : base, serverRows = typing && !!found;
                function hit(r) {
                    if (serverRows || !typing) { return true; }
                    return r.hay.indexOf(q) > -1 || (words.length > 1 && words.every(function (w) { return r.hay.indexOf(C.norm(w)) > -1 || r.hay.indexOf(w) > -1; }));
                }
                function dress(r, lock) {
                    var o = angular.extend({}, r);
                    o._on = v.indexOf(r.v) > -1;
                    o._lock = lock || null;
                    if (r.kind === 'ac') {
                        o._t = $sce.trustAsHtml(C.mark(r.reg, typing ? q : ''));
                        o._s = (r.model || r.type) + (r.off ? ' · ' + r.off : r.sub ? ' · ' + r.sub : '');
                    } else {
                        o._t = $sce.trustAsHtml(C.mark(r.t, typing ? q : ''));
                        o._s = r.off ? (r.s ? r.s + ' · ' : '') + r.off : r.s;
                    }
                    return o;
                }
                if (attrs.hasOwnProperty('none') && !typing) {
                    groups.push({ rows: [{ kind: 'none', v: '', t: attrs.none || 'None', _on: !v.length, _t: $sce.trustAsHtml(C.esc(attrs.none || 'None')), _s: '' }] });
                }
                var rec = (scope.recent || []).map(find).filter(Boolean);
                var lockOf = function (r) { return AC && r.type && v.indexOf('type:' + r.type) > -1 ? C.typeName(base, r.type, names()) : null; };
                if (!typing && rec.length) { groups.push({ label: attrs.recentLabel || 'Lately', rows: rec.map(function (r) { return dress(r, lockOf(r)); }) }); }
                if (AC) {
                    C.types(rows).forEach(function (t) {
                        var of = rows.filter(function (x) { return x.type === t; }), nm = C.typeName(rows, t, names()), tOn = v.indexOf('type:' + t) > -1, out = [];
                        if (scope.multi && has('types')) {
                            var hay = C.norm(t) + ' ' + C.norm(nm) + ' ' + nm.toUpperCase() + ' EVERY ALL';
                            if (!typing || hay.indexOf(q) > -1 || (words.length > 1 && words.every(function (w) { return hay.indexOf(C.norm(w)) > -1 || hay.indexOf(w) > -1; }))) {
                                out.push({ kind: 'type', v: 'type:' + t, t: 'Every ' + nm, _on: tOn, _t: $sce.trustAsHtml(C.esc('Every ' + nm)),
                                    _s: C.plural(of.length, 'aircraft', 'aircraft') + (attrs.later === 'false' ? '' : ' now, and any added later') });
                            }
                        }
                        of.forEach(function (a) { if (hit(a)) { out.push(dress(a, tOn ? nm : null)); } });
                        if (out.length) { groups.push({ label: nm, n: of.length, rows: out }); if (out.some(function (r) { return r.kind === 'ac'; })) { any = true; } }
                    });
                    // rows without a type (a registration on its own)
                    var loose = rows.filter(function (x) { return !x.type && hit(x); }).map(function (a) { return dress(a, null); });
                    if (loose.length) { groups.push({ rows: loose }); any = true; }
                } else {
                    var i = 0;
                    while (i < rows.length) {
                        var g = rows[i].grp || '', j = i, out2 = [];
                        while (j < rows.length && (rows[j].grp || '') === g) { if (hit(rows[j])) { out2.push(dress(rows[j], null)); } j++; }
                        if (out2.length) { groups.push({ label: g, n: g ? (j - i) : null, rows: out2 }); any = true; }
                        i = j;
                    }
                }
                var freeShown = false;
                if (has('free') && !scope.multi && typing) {
                    var typed = AC ? raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8) : raw.replace(/\s+/g, ' ').trim();
                    var exact = base.some(function (r) { return C.norm(r.v) === q || (r.reg && C.norm(r.reg) === q); });
                    if (!exact && (q.length >= 4 || (q.length >= 2 && !any))) {
                        freeShown = true;
                        groups.push({ rows: [{ kind: 'free', v: typed, t: typed, _on: false, _t: $sce.trustAsHtml(AC ? 'Use ' + C.esc(typed) : 'Use “' + C.esc(typed) + '”'),
                            _s: attrs.free && attrs.free !== 'true' ? attrs.free : (AC ? 'Not one of the aircraft listed here' : 'Not on the list') }] });
                    }
                }
                var pin = !AC && scope.pin && scope.pin.t ? angular.extend({ kind: 'pin', _on: false }, scope.pin, { v: String(scope.pin.v == null ? '' : scope.pin.v) }) : null;
                var flat = [];
                groups.forEach(function (g) { g.rows.forEach(function (r) { r._i = flat.length; flat.push(r); }); });
                if (pin) { pin._i = flat.length; flat.push(pin); }
                scope.view = { groups: groups, flat: flat, nomatch: typing && !any && !freeShown, pin: pin };
                if (keepHi && scope.hi) {
                    var same = flat.filter(function (r) { return r.v === scope.hi.v && r.kind === scope.hi.kind; })[0];
                    scope.hi = same || null;
                    return;
                }
                var sel = selectable(flat);
                scope.hi = typing ? (sel[0] || null) : (sel.filter(function (r) { return r._on; })[0] || null);
            }
            function selectable(flat) { return (flat || scope.view.flat).filter(function (r) { return !r.off && !r._lock; }); }

            /* ── open / close ── */
            function isPhone() { return !!(phone && phone.matches); }
            function show() {
                if (scope.open || scope.isDisabled()) { return; }
                C.closeOthers(me);
                scope.open = true;
                work = scope.multi ? modelVals().slice() : null;
                wasAtOpen = modelVals().join(',');
                build();
                if (isPhone()) { document.body.classList.add('ta-combo-lock'); }
                $document.on('click', outside);
                $timeout(function () { if (scope.open) { place(); seeHi(); } }, 0, false);
            }
            function hide(commitMulti) {
                if (!scope.open) { return; }
                unplace();
                scope.open = false;
                scope.s.q = ''; found = null; scope.busy = false;
                document.body.classList.remove('ta-combo-lock');
                $document.off('click', outside);
                if (scope.multi && commitMulti !== false && work) {
                    var now = inOrder(work);
                    work = null;
                    if (now.join(',') !== wasAtOpen) { commit(now); } else { render(); }
                } else { work = null; render(); }
            }
            function outside(ev) {
                if (!document.documentElement.contains(ev.target) || element[0].contains(ev.target)) { return; }
                var menu = element[0].querySelector('.ta-combo__menu');
                if (menu && menu.contains(ev.target)) { return; }
                scope.$apply(function () { settleFree(); hide(true); });
            }
            /* free mode: leaving the field keeps what was typed, as Enter would — the one listed row it matches, else as typed */
            function settleFree() {
                if (!has('free') || scope.multi || !scope.open) { return false; }
                var q = C.norm(scope.s.q || ''); if (!q) { return false; }
                var listed = selectable().filter(function (r) { return r.kind === 'ac' || r.kind === 'gen'; });
                var exact = listed.filter(function (r) { var v = C.norm(r.reg || r.v); return v === q || v.replace(/^G/, '') === q; })[0];
                if (exact || listed.length === 1) { choose(exact || listed[0]); return true; }
                var fr = scope.view.flat.filter(function (r) { return r.kind === 'free'; })[0];
                if (fr) { choose(fr); return true; }
                return false;
            }

            /* ── choosing ── */
            function choose(r) {
                if (!r || r.off || r._lock) { return; }
                if (scope.multi && (r.kind === 'ac' || r.kind === 'gen' || r.kind === 'type')) {
                    var i = work.indexOf(r.v);
                    if (i > -1) { work.splice(i, 1); }
                    else {
                        work.push(r.v);
                        if (r.kind === 'type') { var t = r.v.slice(5); base.forEach(function (a) { if (a.type === t) { var j = work.indexOf(a.v); if (j > -1) { work.splice(j, 1); } } }); }
                    }
                    if (scope.s.q) { scope.s.q = ''; found = null; }
                    chipsOf(work);
                    build(true);
                    return;
                }
                if (scope.multi && r.kind === 'none') { work.length = 0; chipsOf(work); build(true); return; }
                // one value (or, with several, the pinned row added to what is chosen)
                var next = scope.multi ? inOrder((work || []).concat([r.v])) : r.v;
                hide(false);
                commit(next);
            }
            scope.choose = function (r, ev) {
                if (ev) { ev.preventDefault(); ev.stopPropagation(); }
                choose(r);
                if (scope.open && !isPhone() && input) { input.focus(); }
            };
            scope.done = function () { hide(true); if (input && document.activeElement === input) { input.blur(); } };
            scope.clear = function (ev) {
                if (ev) { ev.preventDefault(); ev.stopPropagation(); }
                hide(false);
                commit(scope.multi ? [] : '');
            };
            scope.removeChip = function (c, ev) {
                if (ev) { ev.preventDefault(); ev.stopPropagation(); }
                var now = modelVals().filter(function (x) { return x !== c.v; });
                hide(false);
                commit(now);
            };
            scope.chooseAll = function () {
                var live = base.filter(function (a) { return !a.off; });
                work.length = 0;
                if (AC && has('types') && !base.some(function (a) { return a.off; })) { C.types(live).forEach(function (t) { work.push('type:' + t); }); }
                else { live.forEach(function (a) { work.push(a.v); }); }
                chipsOf(work); build(true);
            };
            scope.clearAll = function () { work.length = 0; chipsOf(work); build(true); };

            /* ── the field ── */
            scope.boxClick = function (ev) {
                if (scope.isDisabled()) { return; }
                var onInput = ev.target === input;
                if (!onInput) { ev.preventDefault(); }          // no second (synthetic) click on the input
                if (scope.open && !onInput) { hide(true); return; }
                show();
                if (input && document.activeElement !== input) { input.focus(); }
            };
            var searchSeq = 0, searchTimer = null;
            scope.typed = function () {
                if (!scope.open) { show(); }
                if (scope.onSearch) {
                    var q = (scope.s.q || '').trim();
                    if (searchTimer) { $timeout.cancel(searchTimer); searchTimer = null; }
                    if (q.length >= 2) {
                        var mine = ++searchSeq;
                        scope.busy = true;
                        searchTimer = $timeout(function () {
                            $q.when(scope.onSearch({ q: q })).then(function (res) {
                                if (mine !== searchSeq) { return; }
                                var items = angular.isArray(res) ? res : ((res && res.items) || []);
                                found = items.map(genRow);
                                found.forEach(function (r) { known[r.v] = r; });
                                scope.busy = false;
                                if (scope.open) { build(); $timeout(seeHi, 0, false); }
                            }, function () { if (mine === searchSeq) { scope.busy = false; found = null; } });
                        }, 250);
                    } else { searchSeq++; scope.busy = false; found = null; }
                }
                build();
                $timeout(seeHi, 0, false);
            };
            function seeHi() {
                var h = element[0].querySelector('.ta-combo__opt--hi');
                if (h && h.scrollIntoView) { h.scrollIntoView({ block: 'nearest' }); }
            }
            function move(step) {
                var sel = selectable();
                if (!sel.length) { scope.hi = null; return; }
                var i = sel.indexOf(scope.hi);
                scope.hi = sel[(i + step + sel.length) % sel.length] || sel[0];
            }
            if (input) {
                angular.element(input).on('keydown', function (ev) {
                    var k = ev.key;
                    if (k === 'ArrowDown' || k === 'ArrowUp') {
                        ev.preventDefault();
                        scope.$apply(function () { if (!scope.open) { show(); return; } move(k === 'ArrowDown' ? 1 : -1); });
                        seeHi();
                    } else if (k === 'Enter') {
                        if (!scope.open) { return; }
                        ev.preventDefault(); ev.stopPropagation();
                        scope.$apply(function () { choose(scope.hi || selectable()[0]); });
                    } else if (k === 'Escape' || k === 'Esc') {
                        if (!scope.open) { return; }
                        ev.preventDefault(); ev.stopPropagation();
                        scope.$apply(function () { hide(true); });
                    } else if (k === 'Tab') {
                        if (!scope.open) { return; }
                        scope.$apply(function () { if (!(!ev.shiftKey && settleFree())) { hide(true); } });
                    } else if (k === 'Backspace' && !input.value && scope.multi && scope.open && work && work.length) {
                        scope.$apply(function () { work.pop(); chipsOf(work); build(true); });
                    }
                });
            }

            /* ── laid over the window when a container would cut the list off (desktop) ── */
            var fixed = false, edge = false;
            function clipped() {
                if (element[0].closest && element[0].closest('.ta-dlg, .ta-dlg-scrim')) { return true; }
                for (var el = element[0].parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
                    var cs = $window.getComputedStyle(el);
                    if (/(auto|scroll|hidden|clip)/.test(cs.overflowY + ' ' + cs.overflowX)) { return true; }
                }
                return false;
            }
            function menuEl() { return element[0].querySelector('.ta-combo__menu'); }
            function place() {
                var m = menuEl(); if (!m || isPhone()) { return; }
                var box = element[0].querySelector('.ta-combo__box').getBoundingClientRect(), vw = $window.innerWidth, vh = $window.innerHeight;
                if (!clipped()) {
                    if (box.left + Math.max(box.width, 340) > vw - 8 && box.right - 340 >= 8) { m.style.left = 'auto'; m.style.right = '0'; edge = true; }
                    if (m.scrollIntoView) { m.scrollIntoView({ block: 'nearest' }); }
                    return;
                }
                var below = vh - box.bottom - 14, above = box.top - 14, down = below >= 260 || below >= above, w = Math.min(Math.max(box.width, 340), vw - 16);
                m.style.position = 'fixed'; m.style.right = 'auto'; m.style.width = w + 'px'; m.style.left = Math.max(8, Math.min(box.left, vw - w - 8)) + 'px';
                m.style.maxHeight = Math.max(160, Math.min(452, (down ? below : above) - 6)) + 'px';
                if (down) { m.style.top = (box.bottom + 6) + 'px'; m.style.bottom = 'auto'; } else { m.style.top = 'auto'; m.style.bottom = (vh - box.top + 6) + 'px'; }
                m.style.zIndex = '10060';
                fixed = true;
            }
            function unplace() {
                var m = menuEl();
                if (m) { ['position', 'right', 'width', 'left', 'maxHeight', 'top', 'bottom', 'zIndex'].forEach(function (k) { m.style[k] = ''; }); }
                fixed = false; edge = false;
            }
            function replace(ev) {
                if (!scope.open || !fixed) { return; }
                var m = menuEl();
                if (ev && ev.target && m && (ev.target === m || (m.contains && ev.target.nodeType && m.contains(ev.target)))) { return; }   // a resize's target is the window, not a Node
                place();
            }
            $window.addEventListener('scroll', replace, true);
            $window.addEventListener('resize', replace);

            /* ── the list: given, or the club's fleet ── */
            if (attrs.hasOwnProperty('list')) {
                scope.$watchCollection('list', function (l) { setBase(l || []); });
            } else if (AC) {
                var clubId = +attrs.clubId || McClub.id();
                McFleet.list(clubId).then(function (l) { if (!attrs.hasOwnProperty('list')) { setBase(l || []); } });
            }
            scope.$watchCollection(function () { return scope.multi ? modelVals() : [ngModel.$viewValue]; }, function () { if (!scope.open) { render(); } });
            scope.$watch('pin', function () { if (scope.open) { build(true); } }, true);

            scope.$on('$destroy', function () {
                unreg();
                $document.off('click', outside);
                if (scope.open) { document.body.classList.remove('ta-combo-lock'); }
                $window.removeEventListener('scroll', replace, true);
                $window.removeEventListener('resize', replace);
                if (input) { angular.element(input).off('keydown'); }
                if (searchTimer) { $timeout.cancel(searchTimer); }
            });
        }
    };
}
