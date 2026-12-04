/* ═══════════════════════════════════════════════════════════════════════════
   A PERSON'S CONTACT CARD ON THEIR NAME — ta-person-pop (4 Dec 2026, Alex; styles .ta-person / .ta-pp in ta-base.css)

   Owner, 4 Dec 2026: "flights like this (for instructors) have the ability to hover over / click the name of the student and
   it gives you a stunning tooltip with the telephone number & email address of the student ... Same applies on mobile -
   maybe a tap on the name to show it?"

   <button type="button" class="ta-person" ta-person-pop="contactExpr" pop-name="{{ full name }}" pop-sub="{{ one line }}">
       …the avatar and the name, as the page draws them…
   </button>
     ta-person-pop  the person's contact, what the server sends (Models\MemberContact: {phone, email, email_from, email_doubt,
                    phone_from, temporary}). Put the attribute on a name only when the read carried one: the server sends it
                    only to whoever may see it (D10: the booking's instructor, the club's staff).
     pop-name       the full name (the card's title; its first word is "Call Sam", "Ask Sam for one")
     pop-sub        optional, one quiet line under the name ("Your student · 08:30 in G-WACY")

   Opens:  a mouse resting on the name (a short delay, so passing over it does nothing); a click / tap (it then stays open
           until closed); Enter / Space (focus moves into the card). Closes: the mouse leaving the name and the card (unless
           clicked open), a click / tap anywhere else, Escape (focus back on the name), the name scrolling out of sight, another
           card opening, the page changing.
   The card is put on <body> (position: fixed, placed under the name — above it when there is no room below — and kept on
   screen with a 12px margin), so no card, list or row can clip it; body.night-mode's tokens reach it there.
   The details and their words are TaContact's (js/v2/core/contact.js): one rule for "From BookedScheduler", "Possibly
   incorrect" and the temporary member's line. tel: / sms: / mailto: hrefs go through ta-contact-href (no "unsafe:" sms:).
   ═══════════════════════════════════════════════════════════════════════════ */
app.directive('taPersonPop', taPersonPop);
taPersonPop.$inject = ['$compile', '$document', '$window', '$timeout', 'TaContact'];
function taPersonPop($compile, $document, $window, $timeout, TaContact) {
    var OPEN_DELAY = 140, CLOSE_DELAY = 220, GAP = 10, MARGIN = 12;
    var current = null;      // the open card's close(), so only one is ever open
    var seq = 0;
    var TPL =
        '<div class="ta-pp" role="dialog" aria-label="How to reach {{ name }}" ng-class="{\'ta-pp--above\': above}">' +
          '<span class="ta-pp__arrow" aria-hidden="true"></span>' +
          '<div class="ta-pp__hd">' +
            '<span class="ta-pp__av" aria-hidden="true">{{ initials }}</span>' +
            '<span class="ta-pp__who"><b class="ta-pp__n">{{ name }}</b><span class="ta-pp__s" ng-if="sub">{{ sub }}</span></span>' +
            '<button type="button" class="ta-pp__x" ng-click="close(true)" aria-label="Close" no-busy-guard><i class="fas fa-times" aria-hidden="true"></i></button>' +
          '</div>' +
          '<div class="ta-pp__body">' +
            '<div class="ta-pp__row" ng-if="v.phone">' +
              '<a class="ta-pp__main" ta-contact-href="v.telHref" aria-label="Call {{ first }} on {{ v.phone }}">' +
                '<span class="ta-pp__ic"><i class="fas fa-phone-alt" aria-hidden="true"></i></span>' +
                '<span class="ta-pp__txt"><span class="ta-pp__k">Phone<span class="ta-pp__from" ng-if="v.phoneFrom">{{ v.phoneFrom }}</span></span><b class="ta-pp__v">{{ v.phone }}</b></span>' +
              '</a>' +
              '<a class="ta-pp__act" ta-contact-href="v.smsHref" title="Text {{ first }}" aria-label="Text {{ first }}"><i class="fas fa-comment-dots" aria-hidden="true"></i></a>' +
              '<button type="button" class="ta-pp__act" ng-class="{\'ta-pp__act--done\': copied === \'phone\'}" ng-click="copy(\'phone\', v.phone)" title="{{ copied === \'phone\' ? \'Copied\' : \'Copy the number\' }}" aria-label="Copy the phone number" no-busy-guard><i class="fas" ng-class="copied === \'phone\' ? \'fa-check\' : \'fa-copy\'" aria-hidden="true"></i></button>' +
            '</div>' +
            '<div class="ta-pp__row" ng-if="v.email">' +
              '<a class="ta-pp__main" ta-contact-href="v.mailHref" aria-label="E-mail {{ first }} at {{ v.email }}">' +
                '<span class="ta-pp__ic"><i class="fas fa-envelope" aria-hidden="true"></i></span>' +
                '<span class="ta-pp__txt"><span class="ta-pp__k">E-mail<span class="ta-pp__from" ng-if="v.emailFrom">{{ v.emailFrom }}</span></span><b class="ta-pp__v">{{ v.mail[0] }}<wbr>{{ v.mail[1] }}</b></span>' +
              '</a>' +
              '<button type="button" class="ta-pp__act" ng-class="{\'ta-pp__act--done\': copied === \'email\'}" ng-click="copy(\'email\', v.email)" title="{{ copied === \'email\' ? \'Copied\' : \'Copy the address\' }}" aria-label="Copy the e-mail address" no-busy-guard><i class="fas" ng-class="copied === \'email\' ? \'fa-check\' : \'fa-copy\'" aria-hidden="true"></i></button>' +
            '</div>' +
            '<p class="ta-pp__line ta-pp__line--warn" ng-if="v.doubt"><i class="fas fa-exclamation-circle" aria-hidden="true"></i><span>{{ v.doubt }}</span></p>' +
            '<p class="ta-pp__line" ng-if="v.tempLine"><i class="fas fa-info-circle" aria-hidden="true"></i><span>{{ v.tempLine }}</span></p>' +
            '<p class="ta-pp__line ta-pp__line--none" ng-if="v.none"><i class="fas fa-address-card" aria-hidden="true"></i><span>No phone number or e-mail on file. Ask {{ first }} for one when you next see them.</span></p>' +
          '</div>' +
          '<p class="ta-pp__copied" ng-if="copied === \'phone\' || copied === \'email\'" aria-live="polite"><i class="fas fa-check-circle" aria-hidden="true"></i>{{ copied === \'phone\' ? \'Number\' : \'Address\' }} copied</p>' +
          '<p class="ta-pp__copied ta-pp__copied--bad" ng-if="copied === \'x-phone\' || copied === \'x-email\'" aria-live="polite">Couldn’t copy: select it and copy instead</p>' +
        '</div>';

    function initials(name) {
        var w = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!w.length) { return '?'; }
        return ((w[0].charAt(0) || '') + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase();
    }

    return {
        restrict: 'A',
        link: function (scope, el, attrs) {
            var doc = $document[0], win = $window, btn = el[0];
            var id = 'ta-pp-' + (++seq);
            var contact = null, cs = null, card = null, pinned = false, tOpen = null, tClose = null, tCopied = null, raf = 0;

            btn.setAttribute('aria-haspopup', 'dialog');
            btn.setAttribute('aria-expanded', 'false');

            scope.$watch(attrs.taPersonPop, function (c) { contact = c || null; if (cs) { cs.v = TaContact.view(contact); } }, true);
            attrs.$observe('popName', function (n) { if (cs) { fill(cs); } });
            attrs.$observe('popSub', function () { if (cs) { fill(cs); } });

            function fill(s) {
                var name = String(attrs.popName || '').trim();
                s.name = name || 'This person';
                s.first = name ? name.split(/\s+/)[0] : 'them';
                s.initials = initials(name);
                s.sub = String(attrs.popSub || '').trim();
                s.v = TaContact.view(contact);
            }
            function digest(s) { if (!scope.$root.$$phase) { s.$digest(); } }
            function isOpen() { return !!card; }

            function open(focusIn) {
                if (card) { return; }
                if (current) { current(false); }
                cs = scope.$new(true);
                fill(cs);
                cs.copied = '';
                cs.above = false;
                cs.close = function (refocus) { close(refocus); };
                cs.copy = function (k, text) {
                    TaContact.copy(text).then(function (ok) {
                        if (!cs) { return; }
                        cs.copied = ok ? k : 'x-' + k;
                        $timeout.cancel(tCopied);
                        tCopied = $timeout(function () { if (cs) { cs.copied = ''; } }, ok ? 1600 : 3200);
                        $timeout(place, 0, false);
                    });
                };
                card = $compile(TPL)(cs)[0];
                card.id = id;
                card.style.visibility = 'hidden';
                doc.body.appendChild(card);
                btn.setAttribute('aria-expanded', 'true');
                btn.setAttribute('aria-controls', id);
                btn.classList.add('ta-person--open');
                card.addEventListener('pointerenter', onCardEnter);
                card.addEventListener('pointerleave', onCardLeave);
                card.addEventListener('focusout', onCardFocusOut);
                doc.addEventListener('pointerdown', onDocDown, true);
                doc.addEventListener('keydown', onKey, true);
                win.addEventListener('scroll', onMove, true);
                win.addEventListener('resize', onMove);
                current = close;
                digest(cs);
                place();
                card.style.visibility = '';
                // the details can change the card's height once drawn (a long address wraps): place it again
                raf = win.requestAnimationFrame(place);
                if (focusIn) {
                    $timeout(function () {
                        var f = card && (card.querySelector('.ta-pp__main') || card.querySelector('.ta-pp__x'));   // the first way to reach them, else Close
                        if (f) { f.focus(); }
                    }, 0, false);
                }
            }

            function close(refocus) {
                $timeout.cancel(tOpen); $timeout.cancel(tClose); $timeout.cancel(tCopied);
                if (raf) { win.cancelAnimationFrame(raf); raf = 0; }
                if (!card) { return; }
                var c = card, s = cs;
                card = null; cs = null; pinned = false;
                if (current === close) { current = null; }
                doc.removeEventListener('pointerdown', onDocDown, true);
                doc.removeEventListener('keydown', onKey, true);
                win.removeEventListener('scroll', onMove, true);
                win.removeEventListener('resize', onMove);
                btn.setAttribute('aria-expanded', 'false');
                btn.removeAttribute('aria-controls');
                btn.classList.remove('ta-person--open');
                c.classList.add('ta-pp--out');
                $timeout(function () { if (c.parentNode) { c.parentNode.removeChild(c); } s.$destroy(); }, 130, false);
                if (refocus) { try { btn.focus(); } catch (e) { /* gone */ } }
            }

            // under the name, centred on it (above when there is no room below); on screen; the arrow points at the name
            function place() {
                raf = 0;
                if (!card) { return; }
                var r = btn.getBoundingClientRect();
                var vw = doc.documentElement.clientWidth || win.innerWidth, vh = win.innerHeight;
                if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) { close(false); return; }
                var cw = card.offsetWidth, ch = card.offsetHeight;
                var roomBelow = vh - r.bottom - GAP - MARGIN, roomAbove = r.top - GAP - MARGIN;
                var above = ch > roomBelow && roomAbove > roomBelow;
                var top = above ? r.top - GAP - ch : r.bottom + GAP;
                top = Math.max(MARGIN, Math.min(top, vh - MARGIN - ch));
                var mid = r.left + Math.min(r.width, 160) / 2;                 // a long name: point at its start
                var left = Math.max(MARGIN, Math.min(mid - cw / 2, vw - MARGIN - cw));
                card.style.top = Math.round(top) + 'px';
                card.style.left = Math.round(left) + 'px';
                card.style.setProperty('--pp-arrow', Math.round(Math.max(22, Math.min(cw - 22, mid - left))) + 'px');
                if (cs && cs.above !== above) { cs.above = above; card.classList.toggle('ta-pp--above', above); }
            }
            function onMove() { if (card && !raf) { raf = win.requestAnimationFrame(place); } }

            // ── the mouse: rest on the name to open; leave the name and the card to close (unless clicked open) ──
            function later(fn, ms) { return $timeout(fn, ms, false); }
            function onEnter(e) {
                if (e.pointerType !== 'mouse') { return; }
                $timeout.cancel(tClose);
                if (!isOpen()) { $timeout.cancel(tOpen); tOpen = later(function () { open(false); }, OPEN_DELAY); }
            }
            function onLeave(e) {
                if (e.pointerType !== 'mouse') { return; }
                $timeout.cancel(tOpen);
                if (isOpen() && !pinned) { $timeout.cancel(tClose); tClose = later(function () { close(false); }, CLOSE_DELAY); }
            }
            function onCardEnter(e) { if (e.pointerType === 'mouse') { $timeout.cancel(tClose); } }
            function onCardLeave(e) {
                if (e.pointerType !== 'mouse' || pinned) { return; }
                $timeout.cancel(tClose); tClose = later(function () { close(false); }, CLOSE_DELAY);
            }
            // ── a click / tap / Enter: open and stay open; again: close ──
            function onClick(e) {
                e.preventDefault();
                e.stopPropagation();
                $timeout.cancel(tOpen); $timeout.cancel(tClose);
                var keyboard = e.detail === 0;
                if (isOpen() && (pinned || keyboard)) { close(keyboard); return; }
                if (isOpen()) { pinned = true; return; }            // opened by resting the mouse: the click keeps it
                open(keyboard);
                pinned = true;
            }
            function onDocDown(e) {
                if (!card) { return; }
                if (card.contains(e.target) || btn.contains(e.target)) { return; }
                close(false);
            }
            function onKey(e) {
                if (!card) { return; }
                if (e.key === 'Escape' || e.keyCode === 27) { e.stopPropagation(); close(true); return; }
                // the card sits at the end of <body>: tabbing off either end goes back to the name, not to the page's end
                if ((e.key === 'Tab' || e.keyCode === 9) && card.contains(doc.activeElement)) {
                    var f = card.querySelectorAll('a[href], button');
                    if (!f.length) { return; }
                    var atEnd = e.shiftKey ? doc.activeElement === f[0] : doc.activeElement === f[f.length - 1];
                    if (atEnd) { e.preventDefault(); close(true); }
                }
            }
            function onCardFocusOut(e) {
                var to = e.relatedTarget;
                if (!card || !to) { return; }                       // focus left the window, or a tel: link opened an app
                if (!card.contains(to) && !btn.contains(to)) { close(false); }
            }

            btn.addEventListener('pointerenter', onEnter);
            btn.addEventListener('pointerleave', onLeave);
            btn.addEventListener('click', onClick);
            scope.$on('$destroy', function () {
                btn.removeEventListener('pointerenter', onEnter);
                btn.removeEventListener('pointerleave', onLeave);
                btn.removeEventListener('click', onClick);
                close(false);
            });
            scope.$on('$stateChangeStart', function () { close(false); });
        }
    };
}
