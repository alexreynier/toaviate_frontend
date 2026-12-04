/* ═══════════════════════════════════════════════════════════════════════════
   HOW TO REACH SOMEONE — <ta-contact> (final fix 15, 3 Dec 2026; styles .ta-contact* in ta-base.css)

   Owner, 3 Dec 2026: "we need the ability to quickly and easily see the member's contact details, ie: to tell your student
   the weather is rubbish, or you want to ask them a question ... even for temporary users ... show the user's REAL email
   address, and telephone number. It should be so easy to see how to contact the user."

   <ta-contact contact="obj" first="{{ name }}" size="inline|block"></ta-contact>
     contact  what the server sends (Models\MemberContact: scheduler/v2/booking `contact`, bookings/v2/upcoming?role=instructor
              `pilot`): {phone, email, email_from, email_doubt, phone_from, temporary}. Nothing is drawn without it: the server
              sends it only to whoever may see it (the club's staff, the booking's instructor).
     first    the person's first name ("How to reach Sam", "Ask Sam for one")
     size     inline (default): one line for a list row — the number and the address as links; on a phone two buttons,
              "Call" and "E-mail", each 44px with the number / address under its word.
              block: the opened row / the booking card — Call · Text · E-mail, and Copy for each ("Copied" in place).
   A temporary member's details carry a quiet "From BookedScheduler" tag (block: one line saying so); an address the mail
   service could not deliver to says "Possibly incorrect" (the member page's words); nothing held = one quiet line.
   tel: / sms: hrefs keep only the digits and +. Angular's href whitelist has no sms:, so every href here is set by
   ta-contact-href (straight on the element), never ng-href.
   ═══════════════════════════════════════════════════════════════════════════ */
app.factory('TaContact', TaContact);
TaContact.$inject = ['$window', '$q', '$document'];
function TaContact($window, $q, $document) {
    var s = { view: view, copy: copy, doubtWords: doubtWords, fromWords: fromWords };
    return s;

    function digits(p) { return String(p || '').replace(/[^\d+]/g, ''); }
    function day(d) { var m = moment(String(d || ''), 'YYYY-MM-DD', true); return m.isValid() ? m.format('ddd D MMM') : ''; }

    /* the v2 member page's words for a "possibly incorrect" address (js/v2/mc_members/mc_member.js, mail3 24 Nov 2026) */
    function doubtWords(d) {
        if (!d) { return ''; }
        var w = day(d.day);
        return d.kind === 'refused' ? 'Possibly incorrect: the mail service would not send to it' + (w ? ' on ' + w : '') + ' (it bounced before)'
            : 'Possibly incorrect: an e-mail to it bounced' + (w ? ' on ' + w : '');
    }
    function fromWords(f) { return f === 'booked_scheduler' ? 'From BookedScheduler' : f === 'import' ? 'From the import' : ''; }

    /* everything the template draws, worked out once per contact */
    function view(c) {
        if (!c) { return null; }
        var phone = String(c.phone || '').trim(), email = String(c.email || '').trim(), at = email.lastIndexOf('@');
        var pd = digits(phone);
        var v = {
            phone: phone, email: email,
            mail: at > 0 ? [email.slice(0, at), email.slice(at)] : [email, ''],   // the address breaks before its "@" (<wbr>)
            telHref: pd ? 'tel:' + pd : '', smsHref: pd ? 'sms:' + pd : '', mailHref: email ? 'mailto:' + email : '',
            phoneFrom: phone ? fromWords(c.phone_from) : '', emailFrom: email ? fromWords(c.email_from) : '',
            doubt: email ? doubtWords(c.email_doubt) : '', temporary: !!c.temporary
        };
        v.two = !!(phone && email);
        v.none = !phone && !email;
        v.fromAny = v.emailFrom || v.phoneFrom;   // the inline line's one tag
        v.tempLine = '';
        if (v.temporary && !v.none) {
            v.tempLine = (c.email_from === 'import' && c.phone_from !== 'booked_scheduler')
                ? 'Temporary member: this is the address the club\'s import gave.'
                : 'Temporary member: these are the details the club holds in BookedScheduler.';
        }
        return v;
    }

    /* the clipboard: WRITE only (the viewer's frame never reads it); an older browser goes through a hidden text box */
    function copy(text) {
        var d = $q.defer(), nav = $window.navigator;
        function legacy() {
            var doc = $document[0], ta = doc.createElement('textarea'), ok = false, back = doc.activeElement;
            ta.value = text; ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true');
            ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
            doc.body.appendChild(ta); ta.select();
            try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
            doc.body.removeChild(ta);
            if (back && back.focus) { try { back.focus(); } catch (e2) {} }
            return ok;
        }
        try {
            if (nav && nav.clipboard && nav.clipboard.writeText && $window.isSecureContext !== false) {
                nav.clipboard.writeText(String(text)).then(function () { d.resolve(true); }, function () { d.resolve(legacy()); });
            } else { d.resolve(legacy()); }
        } catch (e) { d.resolve(legacy()); }
        return d.promise;
    }
}

/* the href of a tel: / sms: / mailto: link, set straight on the element (ng-href would turn sms: into "unsafe:") */
app.directive('taContactHref', taContactHref);
taContactHref.$inject = [];
function taContactHref() {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            scope.$watch(attrs.taContactHref, function (v) {
                if (v) { element[0].setAttribute('href', v); } else { element[0].removeAttribute('href'); }
            });
        }
    };
}

app.directive('taContact', taContact);
taContact.$inject = ['TaContact', '$timeout'];
function taContact(TaContact, $timeout) {
    return {
        restrict: 'E',
        scope: { contact: '=', first: '@', size: '@' },
        template:
            '<div class="ta-contact" ng-if="v" ng-class="block ? \'ta-contact--block\' : \'ta-contact--inline\'">' +
            // ── inline: a list row ──
            '<div class="ta-contact__line" ng-if="!block" ng-class="{\'ta-contact__line--two\': v.two}">' +
              '<a class="ta-contact__it" ng-if="v.phone" ta-contact-href="v.telHref" aria-label="Call {{ who }} on {{ v.phone }}"><i class="fas fa-phone-alt" aria-hidden="true"></i><span class="ta-contact__go">Call</span><span class="ta-contact__v">{{ v.phone }}</span></a>' +
              '<a class="ta-contact__it" ng-if="v.email" ta-contact-href="v.mailHref" aria-label="E-mail {{ who }} at {{ v.email }}"><i class="fas fa-envelope" aria-hidden="true"></i><span class="ta-contact__go">E-mail</span><span class="ta-contact__v">{{ v.mail[0] }}<wbr>{{ v.mail[1] }}</span></a>' +
              '<span class="ta-contact__more" ng-if="v.fromAny || v.doubt"><span class="ta-tag ta-contact__from" ng-if="v.fromAny" title="A temporary member: the details the club holds">{{ v.fromAny }}</span>' +
                '<span class="ta-contact__doubt" ng-if="v.doubt" title="{{ v.doubt }}"><i class="fas fa-exclamation-circle" aria-hidden="true"></i>Possibly incorrect</span></span>' +
              '<span class="ta-contact__none" ng-if="v.none"><i class="fas fa-address-card" aria-hidden="true"></i>No phone number or e-mail on file</span>' +
            '</div>' +
            // ── block: the opened row / the booking card ──
            '<div class="ta-sec-k" ng-if="block">How to reach {{ who }}</div>' +
            '<div class="ta-contact__row" ng-if="block && v.phone">' +
              '<div class="ta-contact__what"><i class="fas fa-phone-alt" aria-hidden="true"></i><span class="ta-contact__vt"><b class="ta-contact__v">{{ v.phone }}</b><span class="ta-tag ta-contact__from" ng-if="v.phoneFrom">{{ v.phoneFrom }}</span></span></div>' +
              '<div class="ta-contact__acts ta-contact__acts--3">' +
                '<a class="ta-btn ta-btn--sm ta-contact__btn" ta-contact-href="v.telHref" aria-label="Call {{ who }}"><i class="fas fa-phone-alt" aria-hidden="true"></i>Call</a>' +
                '<a class="ta-btn ta-btn--sm ta-contact__btn" ta-contact-href="v.smsHref" aria-label="Text {{ who }}"><i class="fas fa-comment-dots" aria-hidden="true"></i>Text</a>' +
                '<button type="button" class="ta-btn ta-btn--sm ta-contact__btn" ng-class="{\'ta-contact__btn--done\': copied === \'phone\'}" ng-click="copy(\'phone\', v.phone)" aria-label="Copy the phone number" no-busy-guard><i class="fas" ng-class="copied === \'phone\' ? \'fa-check\' : \'fa-copy\'" aria-hidden="true"></i>{{ copied === \'phone\' ? \'Copied\' : (copied === \'x-phone\' ? \'Couldn’t copy\' : \'Copy\') }}</button>' +
              '</div>' +
            '</div>' +
            '<div class="ta-contact__row" ng-if="block && v.email">' +
              '<div class="ta-contact__what"><i class="fas fa-envelope" aria-hidden="true"></i><span class="ta-contact__vt"><b class="ta-contact__v">{{ v.mail[0] }}<wbr>{{ v.mail[1] }}</b><span class="ta-tag ta-contact__from" ng-if="v.emailFrom">{{ v.emailFrom }}</span></span></div>' +
              '<div class="ta-contact__acts">' +
                '<a class="ta-btn ta-btn--sm ta-contact__btn" ta-contact-href="v.mailHref" aria-label="E-mail {{ who }}"><i class="fas fa-envelope" aria-hidden="true"></i>E-mail</a>' +
                '<button type="button" class="ta-btn ta-btn--sm ta-contact__btn" ng-class="{\'ta-contact__btn--done\': copied === \'email\'}" ng-click="copy(\'email\', v.email)" aria-label="Copy the e-mail address" no-busy-guard><i class="fas" ng-class="copied === \'email\' ? \'fa-check\' : \'fa-copy\'" aria-hidden="true"></i>{{ copied === \'email\' ? \'Copied\' : (copied === \'x-email\' ? \'Couldn’t copy\' : \'Copy\') }}</button>' +
              '</div>' +
              '<div class="ta-contact__doubt ta-contact__doubt--full" ng-if="v.doubt"><i class="fas fa-exclamation-circle" aria-hidden="true"></i><span>{{ v.doubt }}</span></div>' +
            '</div>' +
            '<p class="ta-contact__temp" ng-if="block && v.tempLine"><i class="fas fa-info-circle" aria-hidden="true"></i><span>{{ v.tempLine }}</span></p>' +
            '<p class="ta-contact__none" ng-if="block && v.none"><i class="fas fa-address-card" aria-hidden="true"></i><span>No phone number or e-mail on file. Ask {{ who }} for one when you next see them.</span></p>' +
            '<span class="sr-only" aria-live="polite">{{ copied === \'phone\' || copied === \'email\' ? \'Copied\' : \'\' }}</span>' +
            '</div>',
        link: function (scope) {
            var t = null;
            scope.block = scope.size === 'block';
            scope.copied = '';
            scope.$watch(function () { return scope.first; }, function (f) { scope.who = String(f || '').trim() || 'them'; });
            scope.$watch('contact', function (c) { scope.v = TaContact.view(c); }, true);
            scope.copy = function (k, text) {
                TaContact.copy(text).then(function (ok) {
                    scope.copied = ok ? k : 'x-' + k;
                    $timeout.cancel(t);
                    t = $timeout(function () { scope.copied = ''; }, 1800);
                });
            };
            scope.$on('$destroy', function () { $timeout.cancel(t); });
        }
    };
}
