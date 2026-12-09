// ═══════════════════════════════════════════════════════════════════
//  WriteGuard
//  App-wide double-submit protection. Tracks every in-flight WRITE
//  request (POST / PUT / PATCH / DELETE) that goes through $http and
//  lets the companion ng-click / ng-submit directive (js/directives/
//  busyGuard.js) correlate "this press started that write" so it can
//  lock the pressed element — disabled + spinner — until the write
//  settles. Nothing here changes what any controller does; it only
//  observes requests and hands out ids.
//
//  How the correlation works: a capture-phase listener on <document>
//  snapshots the write counter at the very START of every click /
//  submit, before any handler runs. The directive compares that mark
//  with the counter one tick later: any write ids above the mark were
//  started by this press.
//
//  Opt an element out with the `no-busy-guard` attribute.
// ═══════════════════════════════════════════════════════════════════

app.factory('WriteGuard', WriteGuard);
WriteGuard.$inject = ['$window'];
function WriteGuard($window) {
    var seq = 0;            // id handed to each write request, strictly increasing
    var inflight = {};      // id -> true while that request hasn't settled
    var waiters = [];       // { ids:{id:true}, remaining:n, cb } — callbacks awaiting a set of ids
    var eventMark = { ev: null, seq: 0 };

    var service = {
        isWrite: isWrite,
        begin: begin,
        end: end,
        seq: function () { return seq; },
        markFor: markFor,
        startedSince: startedSince,
        whenSettled: whenSettled
    };

    var doc = $window.document;
    if (doc && doc.addEventListener) {
        doc.addEventListener('click', stamp, true);
        doc.addEventListener('submit', stamp, true);
    }

    return service;

    function stamp(ev) {
        eventMark.ev = ev;
        eventMark.seq = seq;
    }

    function isWrite(config) {
        var m = ((config && config.method) || 'GET').toUpperCase();
        return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE';
    }

    function begin() {
        var id = ++seq;
        inflight[id] = true;
        return id;
    }

    function end(id) {
        if (!id || !inflight[id]) { return; }
        delete inflight[id];
        var fire = [];
        for (var i = waiters.length - 1; i >= 0; i--) {
            var w = waiters[i];
            if (w.ids[id]) {
                w.remaining--;
                if (w.remaining <= 0) {
                    waiters.splice(i, 1);
                    fire.push(w.cb);
                }
            }
        }
        for (var k = 0; k < fire.length; k++) { fire[k](); }
    }

    // The counter value as it was when this DOM event began (so writes the
    // event's handlers start are "after" it). Falls back to the live counter
    // for synthetic events that never passed through the document (e.g.
    // ngTouch's triggerHandler('click') on a tap) — the directive's listener
    // runs before the handler in that case, so "now" is still "before".
    function markFor(ev) {
        var native = ev && (ev.originalEvent || ev);
        if (native && native === eventMark.ev) { return eventMark.seq; }
        return seq;
    }

    // Ids of writes that were started after `mark` and are still in flight.
    function startedSince(mark) {
        var ids = [];
        for (var id in inflight) {
            if (inflight.hasOwnProperty(id) && (+id) > mark) { ids.push(+id); }
        }
        return ids;
    }

    // Call cb once every id in `ids` has settled (success or failure).
    function whenSettled(ids, cb) {
        var set = {}, remaining = 0;
        for (var i = 0; i < ids.length; i++) {
            if (inflight[ids[i]]) { set[ids[i]] = true; remaining++; }
        }
        if (!remaining) { cb(); return; }
        waiters.push({ ids: set, remaining: remaining, cb: cb });
    }
}

// Registered FIRST in $httpProvider.interceptors (see app.js) so its
// request hook runs before apiUrlInterceptor and its responseError hook
// runs after it — a write that apiUrlInterceptor refuses at the request
// stage (session expired) still comes back through here with its config,
// so the pressed button is released rather than waiting for the safety
// timeout.
//
// It also owns the OUTCOME feedback for failed writes. Many handlers in this
// app redirect on success and do nothing at all on failure, so the user
// would see the button unlock in silence. When a write fails (HTTP error, or
// a 2xx whose body says success:false) and nothing else has put a toast up
// within 150 ms, a generic "not saved" toast is shown. Handlers that already
// report their own error keep doing so — ToastService.lastShownAt is the
// de-dup signal. Responses whose failure is part of a handled contract
// (CONFIRM_REQUIRED, FORBIDDEN gating, 3DS requires_action, …) are skipped.
app.factory('writeGuardInterceptor', ['WriteGuard', '$q', '$injector', function (WriteGuard, $q, $injector) {
    var DEDUP_MS = 150;
    // Backend codes that controllers handle with their own UI (modals,
    // hidden controls, retries) — never auto-toast these.
    var HANDLED_CODES = {
        CONFIRM_REQUIRED: 1, FORBIDDEN: 1, ALREADY_COPIED: 1, COPY_BUSY: 1,
        TOO_SOON: 1, NO_EMAIL: 1,   // C39 reminders (medicals/remind, course_assignments/{id}/remind): once a week (next_allowed_at); member muted e-mails — shown on the page
        NOT_CLAIMABLE: 1, SPLIT_LEG: 1, NOT_AMENDED: 1, AMEND_FAILED: 1, REVERT_FAILED: 1,
        NOT_ELIGIBLE: 1,   // scheduler/v2/reallocate on a day that has started — the Re-allocate panel shows the reason   // staff amending a waiting flight's times on Claim a Flight (owner, 10 Nov) — the dialog says why
        not_configured: 1, stripe_js_unavailable: 1, LOOKUP_UNAVAILABLE: 1,
        LOOKUP_FAILED: 1, AUTHENTICATION: 1, requires_action: 1, two_factor_required: 1,
        two_factor_setup_required: 1, existing_account: 1, out_of_stock: 1,
        ALREADY_SEPARATE: 1,  // bs_sync "create temporary account" → inline "Create anyway" confirm
        MERGE_CONFIRM_REQUIRED: 1,  // bs_sync convert → inline "merge into X?" confirm
        EMAIL_IN_USE: 1,      // bs_sync convert → inline field error on the typed email
        // Account email addresses + step-up (FRONTEND_ACCOUNT_EMAILS_GUIDE.md):
        // every one of these is rendered inline by the step-up modal, the
        // Security-page card, the public confirm pages or the staff recovery card.
        STEP_UP_REQUIRED: 1, WRONG_PASSWORD: 1, WRONG_CODE: 1, TOO_MANY_ATTEMPTS: 1,
        // 7 Dec 2026 (js/v2/core/second_factor.js, SecondFactorGate): a write refused because the session has not proved its
        // second factor brings up the gate's own dialog (or the Security page); SET_UP_YOURS_FIRST = the two-step switches
        // of Manage Club › Settings, said in the confirm dialog
        SECOND_FACTOR_REQUIRED: 1, TWO_FACTOR_SETUP_REQUIRED: 1, SET_UP_YOURS_FIRST: 1,
        EXPIRED: 1, INVALID_EMAIL: 1, LIMIT_REACHED: 1, IS_PRIMARY: 1, NOT_VERIFIED: 1,
        RATE_LIMITED: 1, ADMIN_2FA_REQUIRED: 1, FOUR_EYES: 1, OPEN_CASE_EXISTS: 1,
        ALREADY_ADDED: 1, SEND_FAILED: 1, BAD_PURPOSE: 1, EMAIL_TAKEN: 1, IMPORTED_USER: 1,
        VALIDATION_ERROR: 1, NO_PRIMARY: 1, ALREADY_ON_ACCOUNT: 1, CASE_CLOSED: 1,
        ALREADY_APPROVED: 1, COMPLETION_FAILED: 1,
        CANNOT_REACTIVATE: 1, NOT_REACTIVATED: 1,   // mail4: "This address is right" (account_emails/{id}/is_right) — v2 Profile / Security say it in the line
        // a new mobile number's 6-digit code (final fix 20, 4 Dec 2026: POST my_account/v2/phone_change/start | confirm | resend | cancel —
        // not a V2_URL): the v2 Profile's code dialog and Contact card say each (WRONG_CODE, EXPIRED, TOO_MANY_ATTEMPTS, SEND_FAILED are above)
        NOTHING_PENDING: 1, TOO_MANY_REQUESTS: 1, NO_NUMBER: 1, ALREADY_CONFIRMED: 1, NOT_MOBILE: 1,
        // Track data (FRONTEND_TRACK_DATA_GUIDE.md): reconciliation Apply + admin link tools
        // render these inline / as their own toasts.
        NOTHING_TO_APPLY: 1, BAD_FIELDS: 1, NO_TRACK: 1, UNAVAILABLE: 1, BAD_DECISION: 1,
        ENTRY_REQUIRED: 1, ENTRY_NOT_FOUND: 1, ENTRY_IMEI_MISMATCH: 1, ALREADY_LINKED: 1,
        ALREADY_UNLINKED: 1, FILE_MISSING: 1, APPLY_FAILED: 1, EMPTY_SEGMENT: 1,
        PHANTOM_SPLIT_POINT: 1, BLOCKED: 1, NOT_SUSPECT: 1, NOT_A_SPLIT: 1,  // split picker confirm / suspect-splits unsplit
        OTHER_LEG_ACKNOWLEDGEMENT_REQUIRED: 1,  // cancel-claim on a split pair → checkbox in the modal
        // Records entered on an instructor's behalf (BACKEND_ADMIN_STUDENT_RECORDS_GUIDE.md):
        // the debrief flags its instructor picker; confirm/edit toast their own outcome.
        INSTRUCTOR_REQUIRED: 1, NOTHING_TO_CONFIRM: 1, ALREADY_SUPERSEDED: 1,
        // clubs.double_booking_by (scheduler v2 drag / booking panel): the controller toasts its own
        // "this club only lets instructors and admins add a second booking" line.
        DOUBLE_BOOKING_NOT_ALLOWED: 1,
        // Rental items (23 Nov 2026): a new booking asks for an item with none left then (POST bookings): nothing is booked and
        // the booking panel says which item, on its Extras card
        RENTAL_ITEMS_NOT_AVAILABLE: 1,
        VOUCHER_NEEDS_INSTRUCTOR: 1,  // vouchers Q41 (21 Nov 2026): a voucher booking needs an instructor; every booking screen toasts / shows the message itself
        VOUCHER_SLOT_TOO_SHORT: 1,    // vouchers N39 (23 Nov 2026): the holder made their voucher flight shorter than its time at the airfield; the scheduler / panel toast the server's sentence
        VOUCHER_TIME_NOT_OFFERED: 1,  // vouchers N39 (24 Nov 2026): the holder moved it to a time that is not one of the club's booking times; the same toast
        // Cancellation fees (CancellationFeesService): the booking card / panel popup / Cancellations
        // panel toast their own "fee not added / not reversed" line.
        ALREADY_CLAIMED: 1, NO_FEE: 1, NO_PILOT: 1, NOT_CLAIMED: 1, ALREADY_COLLECTED: 1, NOT_AVAILABLE: 1,
        // Book-out refusals (POST plane_log_sheets): the book-out page opens its airworthiness /
        // pilot-checks dialogs or toasts and scrolls to the pre-flight check card itself.
        airworthiness: 1, pilot_checks: 1, aircraft_check_required: 1, booking_invalid: 1, not_allowed: 1,
        already_booked_out: 1, save_failed: 1, booking_waiting_list: 1, booking_not_approved: 1,
        SKILL_TEST_NOT_TODAY: 1,   // a skill test's booking on another day than the test's (29 Nov 2026, Fable 5.2 solo S1): the v2 book-out toasts the sentence
        // "Take another aircraft" (bookout_switch, 14 Nov 2026): the switch page says each of these in the page and
        // redraws its list; the book-out page scrolls to the "do not fly" report it still needs a tick for.
        NOT_SWITCHABLE: 1, ALREADY_FLOWN: 1, PLANE_NOT_AVAILABLE: 1, ACK_REQUIRED: 1, BOOKING_CHANGED: 1, SWITCH_FAILED: 1,
        no_fly_ack_required: 1,
        // Book-in v2 (be-alex-3e C4: context / quote / commit): the v2 book-in page shows its own message for each.
        QUOTE_CHANGED: 1, INCOMPLETE: 1, IN_PROGRESS: 1, SPLIT_NOT_SUPPORTED: 1, ALREADY_BOOKED_IN: 1, NOT_BUILT: 1,
        // …and C26 ("looks like yours"): a booking that can't take the flight — the page says so and books it in on its own.
        BOOKING_NOT_LINKABLE: 1,
        // Two-step sign-in safety (be-alex-3e C22): the v1/v2 turn-off dialogs show the club rule themselves; the
        // super-admin reset says "Not yet — until …" for a reset still inside its 24 h hold.
        CLUB_REQUIRES_2FA: 1, HOLD_NOT_PASSED: 1,
        // Manage Club v2 › Airfield, the pilot's side (POST plane_log_sheets + afh, plane_log_sheets/v2/airfields/…): the v2 book-out turns
        // the briefing tick red; "The airfields" says the retry / change-of-destination refusals itself
        BRIEFING_REQUIRED: 1, NOT_OPEN: 1, NOT_FAILED: 1,
        // "A lesson is always on a course" (owner, 23 Nov 2026): the v2 book-out (POST plane_log_sheets with course_id) and the v2
        // book-in (POST plane_log_sheets/v2/book_in/{pls}; a split's PUT booking_in with course_rule) refuse a lesson with no
        // course. Neither URL is a manage_club/v2 one, so it is listed here; both pages turn the course field red and go to it
        COURSE_REQUIRED: 1,
        // a screen handed over at the desk (vouchers kiosk): EVERY authenticated route answers it, v1 URLs too — the kiosk
        // interceptor in js/v2/mc_vouchers brings the hand-over page back, so no "Not saved" toast on top (lead, 20 Nov)
        KIOSK_LOCKED: 1,
        // Manage Club v2 › Courses (courses-be.md): the course / lesson / questionnaire / solo hirers pages say each of these
        // themselves (a stopped course, out of currency, publishing with no question, a fee already refunded or never charged)
        COURSE_NOT_OFFERED: 1, SOLO_HIRE_OUT_OF_CURRENCY: 1, SYLLABUS_ENROLLED_ONLY: 1, NO_SOLO_LESSON: 1, NO_QUESTIONS: 1,
        ALREADY_REFUNDED: 1, NOT_CHARGED: 1, COPY_FAILED: 1,
        NOT_ENROLLED_ON_COURSE: 1,   // Q64 (21 Nov 2026): a member booking their own lesson on a course they are not on (club switch); every booking screen toasts the message
        CURRENCY_ACK_REQUIRED: 1,    // E18 (22 Nov 2026): the v2 booking panel asks the pilot to tick "I know my currency is out of date" (only it sends currency_ack)
        // Take payment's "use their account credit" (McPay, 21 Nov 2026): the credit already covers it / is not enough — they
        // arrive on v1-style URLs and the payment dialogs say each of them themselves
        CREDIT_COVERS: 1, NOT_ENOUGH_CREDIT: 1,
        // account credit, round 2 (21 Nov 2026): the check right before a card is confirmed (CREDIT_CHANGED = the new amount, press
        // Pay again), and an earlier card payment for the same invoices still being confirmed — said in the payment dialogs
        CREDIT_CHANGED: 1, PAYMENT_OPEN: 1,
        // 28 Nov 2026 build (mockups/v2-build/b28/CONTRACT.md §9): the potential solo. POST solo_requirements/authorise (the brief's
        // box, the book-out's solo step) and the brief / book-out / Send solo refusals (bookings/set_briefed, POST plane_log_sheets,
        // PUT plane_log_sheets/send_solo) — none is a v2 URL; the brief, the v2 book-out and the v2 book-in say each themselves
        SOLO_UNMET: 1, NOT_A_LESSON: 1, SOLO_ALREADY_SENT: 1, SOLO_NOT_ANSWERED: 1, SOLO_NOT_AUTHORISED: 1,
        // … and a skill test's booking moved or cancelled from the scheduler / booking card / panel (PUT / DELETE bookings/…,
        // owner C12): the scheduler and the panel toast the server's sentence
        SKILL_TEST_BOOKING: 1,
        // time off the BookedScheduler sync brought in (an instructor's own "not available" block, final fix 9, 30 Nov 2026) is
        // changed only there: PUT / DELETE instructor_holiday/{id} and Manage Club v2's time off answer it; the v2 pages draw it
        // without Change / Remove and toast the server's sentence if one is pressed from an old page
        FROM_BOOKED_SCHEDULER: 1,
        // Emoji / 4-byte characters: unsupportedCharactersInterceptor (below) toasts its own
        // warning — for a request it blocked before sending AND for the backend's refusal.
        UNSUPPORTED_CHARACTERS: 1
    };
    var SILENT_URLS = [
        '/users/login',              // the login ladder reports its own outcomes
        '/users/two_factor_help',    // "Lost your phone?" on the code screen says what happened itself (C28)
        '/invitations/accept_existing',
        '/users/invited_phone',      // a read (which number the signup's code goes to): the code step works without it
        '/webauthn/',
        '/account_email_confirm/',  // public confirm/cancel pages render one uniform "invalid link" panel
        '/two_factor_reset_cancel/' // public "STOP THIS RESET" page — same uniform panel (C22)
    ];
    // a book-in v2 quote (POST plane_log_sheets/v2/book_in/{pls}/quote) saves nothing: the page shows what is missing
    var SILENT_URL_PATTERNS = [/\/plane_log_sheets\/v2\/book_in\/\d+\/quote(\?|$)/,
        // background writes nobody pressed for (v2 training): "viewed" when a row opens, the material heartbeat, the
        // questionnaire autosave — their pages say what they need to ("Not saved — trying again"); Mark as done toasts its own
        /\/course_assignments\/\d+\/viewed(\?|$)/, /\/course_materials\/\d+\/track(\?|$)/, /\/questionnaires\/attempt\/\d+\/save(\?|$)/];
    // Manage Club v2 (20 Nov 2026, mockups/v2-build/manage-club/FACTS.md): on the v2 dispatchers only (manage_club/v2/…, pub/v2/…), so
    // a v1 screen that relies on the generic toast for a NOT_FOUND keeps it. The foundation's gate answers NOT_FOUND / NOT_A_MEMBER,
    // and McPay (js/v2/mc_core/mc_pay.js, over the money package's take / machine endpoints) says each of these in its own dialog.
    // caa_forms/v2/…: the v2 CAA form page (package caa); questionnaires/v2/… and skill_tests/v2/…: the questionnaire review and
    // the examiner's page (28 Nov 2026 build, CONTRACT §7.3-5)
    var V2_URL = /\/api\/v1\/(manage_club|pub|caa_forms|questionnaires|skill_tests)\/v2\//;
    var HANDLED_V2_CODES = {
        NOT_A_MEMBER: 1, NOT_FOUND: 1,
        // the v2 CAA form page + its public signing page (caa-be.md §10): the page, its dialogs and the public page say each
        REQUIRED_CHOICE: 1, NO_DOCUMENTS: 1, REASON_REQUIRED: 1, NOT_REMINDABLE: 1, ALREADY_REMINDED: 1, EMAIL_FAILED: 1, NOT_COMPLETED: 1,
        WRONG_STATUS: 1, NOT_PENDING: 1, ALREADY_DONE: 1, LINK_CLOSED: 1, TOO_MANY_REQUESTS: 1, PDF_FAILED: 1, REFUSED: 1, READ_ONLY: 1,
        OVERLAP: 1,   // Manage Club v2 › Instructors: an extra date that overlaps another of theirs — the date dialog says so on the field
        // Manage Club v2 › Fuel and oil (fuel-be.md §9): the desk says each in the receipt / its dialogs (INVALID_UPLOAD is below)
        ALREADY_DECIDED: 1, ALREADY_ASKED: 1, AMOUNT_CHANGED: 1, RATE_UNAVAILABLE: 1,
        // Manage Club v2 › Today (today-be.md): the cancel / message dialogs and the two presses say each of these themselves
        FLEW: 1, NOT_OVERDUE: 1, NOT_RETURNED_FIRST: 1, NO_PHONE: 1, TOO_SOON: 1, TOO_MANY: 1, SEND_FAILED: 1,
        // Manage Club v2 › Aircraft + Maintenance (fleet-be.md): the add page, the Remove / back-online / limits / sign-off / certificate dialogs say each
        ALREADY_IN_FLEET: 1, BOOKINGS_NOT_CANCELLED: 1, NOT_OFFLINE: 1, NOT_FITTED: 1, ALREADY_RESOLVED: 1, NO_VALIDITY: 1, BUSY: 1, INVALID_UPLOAD: 1, UPLOAD_FAILED: 1,
        // Manage Club v2 › Accounting (accounting-be.md): the close / reopen / codes / export / connect dialogs and the link tab say each
        NOT_SET_UP: 1, CODES_FIRST: 1, ALREADY_CONNECTED: 1, STATE_MISMATCH: 1, PROVIDER_REFUSED: 1, NOT_CONNECTED: 1, PAUSED: 1, SIGNED_OUT: 1,
        MONTH_NOT_ENDED: 1, ALREADY_CLOSED: 1, LINES_WITHOUT_CODE: 1, NOT_CLOSED: 1, NOTHING_TO_EXPORT: 1, REF_TAKEN: 1,
        MIXED_MEMBERS: 1, INVOICE_NOT_PAYABLE: 1, NO_MANDATE: 1, NO_GOCARDLESS: 1, AMBIGUOUS_MEMBERSHIP: 1, BELOW_MINIMUM: 1,
        NO_CARD_MACHINE: 1, CANCELLED: 1, ALREADY_PAID: 1, CANCEL_FAILED: 1, STRIPE_UNAVAILABLE: 1,
        AMOUNT_MISMATCH: 1, CURRENCY_MISMATCH: 1, CUSTOMER_MISMATCH: 1, INVOICE_MISMATCH: 1, INVOICE_NOT_FOUND: 1,
        // Manage Club v2 › Trackers, Schedule display, Club documents (trackers_tv_docs-be.md): each page says these itself —
        // a message already closed, a staff move refused half-way, a TV code nobody shows, remind with confirming off, delete for good
        // before Remove (ALREADY_CLOSED / TOO_SOON / INVALID_UPLOAD are listed above)
        MOVE_FAILED: 1, CODE_NOT_FOUND: 1, NOT_ASKED: 1, NOT_REMOVED: 1,
        TRACKER_PERIOD_OVERLAP: 1,   // Trackers › staff fit / move (22 Nov 2026, N3): the dialog says it under "When did it happen"
        // Manage Club v2 › money (money-be.md §6): the opened invoice (void, "Is this the same money?"), the refund and Collect now
        // dialogs say each of these in the page themselves
        NOT_VOIDABLE: 1, ALREADY_VOIDED: 1, PAYMENT_IN_PROGRESS: 1, NOT_HELD: 1, PAYMENT_NOT_CONFIRMED: 1, PAYMENT_FAILED: 1,
        PAYMENT_ALREADY_LINKED: 1, CONFLICT: 1, COLLECTION_OFF: 1, COLLECTION_ERROR: 1, NOT_MIGRATED: 1, NOTHING_TO_REFUND: 1,
        NOT_REFUNDABLE: 1, REFUND_TOO_LARGE: 1, OUT_OF_SYNC: 1, REFUND_IN_PROGRESS: 1, REFUND_FAILED: 1,
        // Manage Club v2 › Airfield (airfield-be.md §5): the club page (links, rules, home, AirfieldHub), the public pilot form and the
        // tower board say each of these in the page themselves (NOT_SET_UP, ALREADY_CONNECTED, NOT_CONNECTED, CANCELLED: above)
        NO_HOME: 1, HUB_OFF: 1, AFH_FAILED: 1, TOO_MANY_CHANGES: 1, CODE_REQUIRED: 1, PAST_DAY: 1, BAD_TRANSITION: 1, NOT_ALLOWED: 1,
        // Manage Club v2 › Members (members-be.md): the list, the member page (Overview, Documents, Aircraft), Joining, Invite,
        // Import and the temporary member's page say each of these in the page themselves
        TEMPORARY_MEMBER: 1, NOTHING_MISSING: 1, PLANE_LOCKED: 1, MEMBERSHIP_REQUIRED: 1, ALREADY_CONVERTED: 1, EMAIL_REQUIRED: 1,
        END_DATE_REQUIRED: 1, OFFER_ALREADY_ACCEPTED: 1, REQUEST_PENDING: 1, INVITATION_FAILED: 1, ALREADY_MEMBER: 1,
        REQUEST_NOT_FOUND: 1, INVALID_MEMBERSHIP: 1, PAYMENT_UNCONFIRMED: 1,
        // Manage Club v2 › Packages + Membership types (memberships_packages-be.md): the sale / give / time / move / refund dialogs,
        // the held package's notes, the offer form and the type cards say each of these themselves (ALREADY_PAID, NO_GOCARDLESS,
        // NO_MANDATE, AMBIGUOUS_MEMBERSHIP, INVOICE_NOT_PAYABLE: above)
        TOLD_REQUIRED: 1, NOT_ON_SALE: 1, SOLD: 1, NOT_PAID: 1, CLOSED: 1, NO_USE_BY: 1, NOT_MOVABLE: 1, NOT_ENOUGH: 1, NOT_FAILED: 1,
        DD_ALREADY_SENT: 1, PERIOD_CLOSED: 1, HAS_MEMBERS: 1, PROTECTED: 1,
        // Manage Club v2 › Vouchers + Voucher setup + the desk form (vouchers_office-be.md §6): one voucher's dialogs, Sell a voucher,
        // From another seller, the code dialog and the handed-over screen say each of these themselves (NOT_ON_SALE, NOT_PAID,
        // NOT_PENDING, ALREADY_PAID, REFUND_FAILED, SEND_FAILED: above; EXPIRED, CONFIRM_REQUIRED, STEP_UP_REQUIRED: the main list)
        CODE_REFUSED: 1, NOT_PAID_YET: 1, NOT_BOOKED: 1, REFUNDED: 1, USED: 1, PLANE_NOT_FOR_FLIGHT: 1, PLANE_TAKEN: 1,
        INSTRUCTOR_NOT_VALID: 1, INSTRUCTOR_BUSY: 1, DUPLICATE_REF: 1, CODE_TAKEN: 1, KIOSK_LOCKED: 1, DESK_CODE_USED: 1,
        DESK_CODE_EXPIRED: 1, DESK_CODE_REPLACED: 1, DESK_WRONG_DEVICE: 1, DESK_DONE: 1, TOO_YOUNG: 1, NO_SLOTS: 1,
        // Manage Club v2 › Flights + Shop (flights_shop-be.md): the opened rows, Change a flight, the dialogs and the till say each
        // of these themselves (NOT_PAID, SEND_FAILED, NOT_SET_UP, CODE_REFUSED: above; BLOCKED, NOT_SUSPECT, OTHER_LEG_…: the v1 list)
        NO_CHANGES: 1, NO_ENTRY: 1, UNAVAILABLE: 1, INVALID_ITEM: 1, NOT_PRICED: 1, ONE_CODE: 1, NOT_CHANGEABLE: 1,
        NOT_CANCELLABLE: 1, NOT_PAYABLE: 1, USE_TAKE_PAYMENT: 1, MONTH_CLOSED: 1, NO_EMAIL: 1,
        // … Change a flight › "Delete this flight" (9 Dec 2026): the dialog says each (BLOCKED, OTHER_LEG_…, IN_PROGRESS: the v1 list;
        // the Cancel claim engine's own codes reach it too when the claim can't be cancelled first)
        DELETE_FAILED: 1, PARTLY_DONE: 1, RESET_FAILED: 1, DB_WRITE_FAILED: 1, UNSPLIT_FAILED: 1, EXCEPTION: 1,
        // Manage Club v2 › Training + BookedScheduler sync (training_bs-be.md): the find-the-student piece, "No record needed", the exam
        // result dialog, the exam rows, one import's take-back / read-again and the BookedScheduler tabs say each of these themselves
        // (CONFIRM_REQUIRED, FILE_MISSING, INVALID_EMAIL: the main list; NOT_CONNECTED: above)
        NO_FLIGHTS: 1, NOT_DISMISSABLE: 1, ALREADY_ENTERED: 1, SALE_CANCELLED: 1, HAS_RESULT: 1, RUN_BUSY: 1, NOTHING_TO_TAKE_BACK: 1,
        ALREADY_RUNNING: 1, BS_UNREACHABLE: 1, SETUP_FAILED: 1,
        // Manage Club v2 › Settings (settings-be.md): the confirm dialog, Changed recently, the check types, the nightly report and
        // How the club is paid say each of these themselves (CODE_TAKEN, SEND_FAILED, ALREADY_CONNECTED, NOT_CONNECTED, INVALID_UPLOAD: above)
        CHANGED_ELSEWHERE: 1, NOT_UNDOABLE: 1, ALREADY_THAT: 1, ALREADY_SET: 1, IN_USE: 1, NO_RECIPIENT: 1, INVALID_STRIPE_ACCOUNT: 1,
        STRIPE_ACCOUNT_MISMATCH: 1, STRIPE_ACCOUNT_IN_USE: 1, STRIPE_FAILED: 1, GOCARDLESS_FAILED: 1,
        // … Settings › Reminders and Emails sent (settings23-be.md, 23 Nov 2026): the panels' dialogs and toasts say each
        // (CONFIRM_REQUIRED, VALIDATION_ERROR: the main list; TOO_SOON, TOO_MANY, SEND_FAILED, CHANGED_ELSEWHERE, ALREADY_SET: above)
        KIND_OFF: 1, TOO_MANY_TESTS: 1, NO_ADDRESS: 1, NOT_RESENDABLE: 1, NOT_SENT: 1, NOT_AVAILABLE: 1,
        // … and back from GoCardless on the v2 page (payments/gocardless_return, 21 Nov 2026): the page's banner says it
        OAUTH_STATE_REQUIRED: 1, OAUTH_STATE_EXPIRED: 1, RECONNECT_FAILED: 1, RECONNECT_UNVERIFIED: 1, ORGANISATION_MISMATCH: 1,
        // Manage Club v2 › Safety (safety-be.md): one report's page, the registers' rows and every Safety dialog say each of these
        // themselves (CLOSED, NOT_CLOSED, INVALID_UPLOAD, PDF_FAILED: above)
        ALREADY: 1, WRONG_STEP: 1, SAME_PERSON: 1, FINDINGS_OPEN: 1, NEEDS_VERSION: 1, NOTHING_TO_DO: 1,
        // Manage Club v2 › the home (home-be.md): "Put the checklist away" before all five steps are done — the home says so itself
        SETUP_NOT_DONE: 1,
        // Manage Club v2 › Vouchers, the customer's side (vouchers_customer-be.md §8): the claim page, the parent's page, the desk form and
        // Change a flight's voucher field say each of these themselves (TOO_YOUNG, USED, REFUNDED, NOT_PAID, NO_SLOTS, SEND_FAILED, PDF_FAILED:
        // above; EXPIRED: the main list)
        TOO_MANY_TRIES: 1, SLOT_TAKEN: 1, WAITING_PARENT: 1, NOT_WAITING: 1, TOO_LATE_TO_MOVE: 1, ALREADY_CONFIRMED: 1, ALREADY_DECLINED: 1,
        LINK_EXPIRED: 1, LINK_REPLACED: 1, BOOKED_ELSEWHERE: 1,
        // Manage Club v2 › roles (owner, 21 Nov 2026): "Admin staff" is no longer given — the member page never asks for it, so this
        // only reaches a hand-made call; the refusal says "make them an Administrator instead"
        ROLE_RETIRED: 1,
        // Courses enrolment (22 Nov 2026): My Account "Start this course" (…/courses/{id}/start) and the Instructor Dashboard's enrol
        // dialog (…/courses/{id}/enrol_student), both manage_club/v2/courses/…: each dialog says these itself
        NOT_OPEN_TO_MEMBERS: 1, NOT_APPROVED: 1, ALREADY_ENROLLED: 1, FEE_CHANGED: 1,
        // Manage Club v2 › Rental items (23 Nov 2026, rental-be.md): the page says each of these itself (on the field, in the
        // dialog, or in its own toast): an item that was removed, a booking too old / not started / with nothing out to count,
        // nothing to undo, a picture that could not be stored
        REMOVED: 1, TOO_OLD: 1, NOT_STARTED: 1, NOTHING_TAKEN: 1, NOTHING_CHANGED: 1, NOTHING_TO_UNDO: 1, SAVE_FAILED: 1,
        // Manage Club v2 › Instruction prices (23 Nov 2026, prices23-be.md): the form says the same name twice on its field and a
        // price someone changed meanwhile above its fields; "Put prices up" shows the list as it is now; "Put it back" says why not
        DUPLICATE_NAME: 1, PRICE_CHANGED: 1, PRICES_CHANGED: 1, NOT_PUT_BACK: 1,
        // ── 28 Nov 2026 build (mockups/v2-build/b28/CONTRACT.md §9); codes already above are not repeated ──
        // the questionnaire review (questionnaires/v2/review/…): the review page says each
        UNMARKED: 1, OUTCOME_REQUIRED: 1, DECIDED: 1, NOT_DECIDED: 1, ATTEMPT_CHANGED: 1, OWN_ATTEMPT: 1, CANT_UNDECIDE: 1, NOT_SUBMITTED: 1,
        // "Remind them" (questionnaires/v2/prep/…/remind): <qrv-remind> says it (TOO_SOON / NOT_REMINDABLE: above)
        NOTHING_SENT: 1,
        // Instructors › Examiners (manage_club/v2/examiners/…): the examiners dialogs say each (TOO_MANY: above)
        ALREADY_EXAMINER: 1, LAST_KIND: 1, NOT_AN_INSTRUCTOR: 1, NOT_INVITED: 1, NOT_REVOKED: 1, IS_INSTRUCTOR_HERE: 1,
        // a course's skill test (manage_club/v2/skill_tests/…): <crs-st-arrange>, <crs-st-paper> and the card say each (NOTHING_CHANGED: above)
        NOT_ENROLLED: 1, NOT_YOUR_STUDENT: 1, ALREADY_ARRANGED: 1, ALREADY_PASSED: 1, EXAMINER_CANNOT_EXAMINE: 1, EXAMINER_BUSY: 1,
        AIRCRAFT_HELD_BY_TEST: 1, AIRCRAFT_NOT_AVAILABLE: 1, MOVE_ACK_REQUIRED: 1, SHARE_ACK_REQUIRED: 1, NOT_ARRANGED: 1,
        FILE_REQUIRED: 1, FILE_TOO_LARGE: 1, FILE_TYPE: 1, IN_THE_PAST: 1, STUDENT_BUSY: 1,
        // a visiting examiner's sign-in (pub/v2/examiner/…): the sign-in cards say each (TOO_MANY_REQUESTS, TOO_MANY_TRIES: above;
        // WRONG_CODE, EXPIRED: the main list)
        ACCESS_ENDED: 1, LINK_DEAD: 1,
        // the examiner's page (skill_tests/v2/…; the engine codes of skilltests / caatpl pass through): the result, form, sign,
        // print, mail and passkey parts say each (CANCELLED, INVALID_UPLOAD, UPLOAD_FAILED, NOT_PENDING, EMAIL_FAILED, PDF_FAILED,
        // NO_ADDRESS: above)
        RECORD_CLOSED: 1, TOO_EARLY: 1, TOO_LATE: 1, FORM_SIGNED: 1, PASS_WITH_AGAIN: 1, RETEST_SECTION_LOCKED: 1, NO_RESULT: 1,
        NO_FORM: 1, NOT_DRAFT: 1, NOT_PREPARED: 1, NO_FILE: 1, STALE_SESSION: 1,
        // examiner-be (28 Nov): "Attach the signed form" on a kind ToAviate prepares a form for; the passkey offer's WebAuthn
        // refusals through skill_tests/v2/passkey/verify (the offer note says each)
        NOT_NEEDED: 1, CHALLENGE_EXPIRED: 1, INVALID_CREDENTIAL: 1, VERIFICATION_FAILED: 1, ALREADY_REGISTERED: 1,
        // final fix 17 (3 Dec 2026): Members › one member › Logbook › "Certified hours (PDF)": the dialog says it (no flight at the
        // club in the dates chosen; NOT_AVAILABLE, PDF_FAILED, SAVE_FAILED: above); 17b: one's own hours (the dialog never offers it)
        NOTHING_TO_CERTIFY: 1, OWN_HOURS: 1
    };
    // Manage Club v2 › Instruction prices: "Put prices up" asks the server for each price before and after as you type (apply 0;
    // saves nothing): a refused look must never say "Not saved"
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/prices\/\d+\/bulk(\?|$)/);
    // Manage Club v2 › Rental items: what a change WOULD do (the confirm dialog and the hint under "How many the club has"; saves nothing)
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/rental\/\d+\/items\/\d+\/preview(\?|$)/);
    // Manage Club v2 › the home: "Pick up where you left off" (POST …/recent when anything is opened) and a search that found
    // nothing (POST …/missed) — nobody pressed "save"; a refused recent (a person who just left the club) must never say "Not saved"
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/home\/\d+\/(recent|missed)(\?|$)/);
    // Manage Club v2 › Safety: "opened" stamped when a member opens a bulletin / a document on My Account → Safety (nobody pressed for it)
    SILENT_URL_PATTERNS.push(/\/sms\/v2\/opened(\?|$)/);
    // McPay's card-machine poll (POST …/machine/{pi}/check every 2 s): nobody pressed for it, the dialog shows what the reader says
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/money\/\d+\/machine\/[^\/?]+\/check(\?|$)/);
    // fuel and oil "what comes back" as you type (the desk's preview, the pilot's preview): a POST that saves nothing
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/fuel\/\d+\/receipts\/\d+\/preview(\?|$)/, /\/lubricant_receipts\/v2\/preview(\?|$)/);
    // Manage Club v2 › Flights: what a change / a merge / cancelling a claim WOULD do (POSTs that save nothing; the page says any refusal)
    // (rental_preview, 23 Nov 2026, R2: what correcting the flight's rental charge would do; saves nothing)
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/flights\/\d+\/flights\/\d+\/(preview|cancel_preview|rental_preview)(\?|$)/, /\/manage_club\/v2\/flights\/\d+\/twins\/\d+\/preview(\?|$)/);
    // Manage Club v2 › Vouchers, the customer's public pages (vouchers_customer): every refusal of the claim / parent / desk form is said
    // in the page (a person with no account sees no "Not saved" toast from the app)
    SILENT_URL_PATTERNS.push(/\/pub\/v2\/vouchers\/(code|parent)\/[^\/?]+\/[a-z_]+(\?|$)/, /\/pub\/v2\/vouchers\/desk\/[^\/?]+\/(open|finish)(\?|$)/);
    // Manage Club v2 › Maintenance and the v2 scheduler › Book maintenance (9 Dec 2026): who the window moves, as you choose the times
    // (a POST that saves nothing; the dialog says a refusal on its field). The writes' codes (CONFIRM_REQUIRED, VALIDATION_ERROR,
    // NOT_CHANGEABLE, NOT_FOUND, NOT_OFFLINE) are in the lists above: the dialog and the card say each themselves.
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/fleet\/\d+\/planes\/\d+\/maintenance_preview(\?|$)/);
    // My Account v2 › Memberships › "Renew now" (POST my_account/v2/renewal/{member row}, owner 23 Nov 2026, N45): the renew dialog
    // says every answer itself (RENEWAL_CHANGED, RENEWAL_IN_PROGRESS, NOT_RENEWABLE, NO_CARD, CARD_UNAVAILABLE, a lost answer …),
    // after its runway, so a "Not saved" toast on top would be a second, earlier voice
    SILENT_URL_PATTERNS.push(/\/my_account\/v2\/renewal\/\d+(\?|$)/);
    // 28 Nov 2026 build (CONTRACT §7.3-5): background writes nobody pressed for — the reading beat of a course material, the
    // review's notes autosave, and "Not now" on the examiner's passkey offer
    SILENT_URL_PATTERNS.push(/\/course_materials\/\d+\/beat(\?|$)/, /\/questionnaires\/v2\/review\/\d+\/notes(\?|$)/,
        /\/skill_tests\/v2\/passkey\/later(\?|$)/);
    // package qreview (28 Nov 2026): the reading page RECORDS a download / a link pressed beside doing it (the copy is saved and the
    // other website opens whatever the record says), so a failed record is no "Not saved"
    SILENT_URL_PATTERNS.push(/\/course_materials\/\d+\/(download|go)(\?|$)/);
    // package solo (28 Nov 2026): "What this changes" in the before-the-first-solo dialogs, as you choose (POSTs that save nothing:
    // a course's, and a ToAviate template's in the Course library); the dialog says any refusal on its field
    SILENT_URL_PATTERNS.push(/\/manage_club\/v2\/courses\/\d+\/courses\/\d+\/requirements_preview(\?|$)/, /\/default_courses\/\d+\/requirements_preview(\?|$)/);

    function settle(x) {
        var cfg = x && x.config;
        if (!cfg && x && x.method && x.url) { cfg = x; } // a bare config was rejected
        if (cfg && cfg.__wgId) { WriteGuard.end(cfg.__wgId); }
    }

    function codeOf(data) {
        if (!data || typeof data !== 'object') { return null; }
        var c = data.error || data.code || data.fail || data.reason;
        if (data.requires_action) { return 'requires_action'; }
        if (data.out_of_stock) { return 'out_of_stock'; }
        return (typeof c === 'string') ? c : null;
    }

    function textOf(data) {
        if (!data) { return null; }
        if (typeof data === 'string') { return /^\s*</.test(data) ? null : data; } // not an HTML error page
        var m = data.message;
        if (m && typeof m === 'object') { m = m.message || m.error || null; }
        return (typeof m === 'string' && m) ? m : (typeof data.error === 'string' && data.error) || null;
    }

    function isSilentUrl(url) {
        if (!url) { return false; }
        for (var i = 0; i < SILENT_URLS.length; i++) { if (url.indexOf(SILENT_URLS[i]) > -1) { return true; } }
        for (var j = 0; j < SILENT_URL_PATTERNS.length; j++) { if (SILENT_URL_PATTERNS[j].test(url)) { return true; } }
        return false;
    }

    function reportFailure(config, status, data) {
        if (!config || !config.__wgId || isSilentUrl(config.url)) { return; }
        if (status === 401) { return; }                   // session freeze owns this
        var code = codeOf(data);
        if (code && HANDLED_CODES[code]) { return; }
        if (code && HANDLED_V2_CODES[code] && V2_URL.test(config.url || '')) { return; }
        var at = new Date().getTime();
        setTimeout(function () {
            var ToastService = $injector.get('ToastService');
            if (ToastService.lastShownAt >= at - 5) { return; }   // the handler spoke already
            var title, sub;
            if (status <= 0) {
                title = 'Not saved — no connection';
                sub = "We couldn't reach the server. Check your connection and try again.";
            } else if (status >= 500) {
                title = 'Not saved — server error';
                sub = textOf(data) || 'The server hit a problem handling that. Please try again.';
            } else {
                title = 'Not saved';
                sub = textOf(data) || 'The server rejected that change. Please check the details and try again.';
            }
            ToastService.error(title, sub);
        }, DEDUP_MS);
    }

    return {
        request: function (config) {
            if (WriteGuard.isWrite(config)) { config.__wgId = WriteGuard.begin(); }
            return config;
        },
        response: function (response) {
            settle(response);
            var d = response && response.data;
            if (response && response.config && response.config.__wgId && d && typeof d === 'object' && d.success === false) {
                reportFailure(response.config, response.status, d);
            }
            return response;
        },
        responseError: function (rejection) {
            settle(rejection);
            if (rejection && rejection.config && rejection.config.__wgId && !rejection._sessionExpired) {
                reportFailure(rejection.config, rejection.status, rejection.data);
            }
            return $q.reject(rejection);
        }
    };
}]);

// ═══════════════════════════════════════════════════════════════════
//  unsupportedCharactersInterceptor — emoji & other 4-byte characters
//  (backend: BACKEND_UNSUPPORTED_CHARACTERS_GUIDE.md).
//
//  The database connection can't store a character outside the Basic
//  Multilingual Plane (every emoji is one), so the API refuses any write
//  that carries one: {success:false, error:"UNSUPPORTED_CHARACTERS",
//  message:"Emoji and some special symbols can't be saved — please remove
//  them from: <fields>.", fields:[...]} (HTTP 200).
//
//  This interceptor catches it BEFORE sending: it scans the JSON body of
//  every API write for a surrogate pair, and when it finds one it does not
//  send the request — the caller gets exactly what the server would have
//  answered (a 200 whose body is that refusal, so every handler that reads
//  data.success / data.message behaves as for the real one) — and it toasts
//  the message, naming the field(s). It toasts the backend's refusal too
//  (UNSUPPORTED_CHARACTERS is in writeGuard's HANDLED_CODES, so the generic
//  "Not saved" toast stays out of the way). Never scanned: file uploads
//  (FormData / Blob / File / binary), password fields (hashed server-side,
//  never stored as text), non-API URLs, reads.
//
//  Registered LAST in app.js (after apiUrlInterceptor): a blocked request
//  never reaches the network or the circuit breaker's failure count.
// ═══════════════════════════════════════════════════════════════════
app.factory('unsupportedCharactersInterceptor', ['$q', '$injector', '$window', function ($q, $injector, $window) {
    var CODE = 'UNSUPPORTED_CHARACTERS';
    var SURROGATE_PAIR = /[\uD800-\uDBFF][\uDC00-\uDFFF]/;
    var SECRET_KEY = /password|passwd|passphrase/i;
    var MAX_NAMED = 5;
    var MAX_DEPTH = 40;

    function isWrite(config) {
        var m = ((config && config.method) || 'GET').toUpperCase();
        return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE';
    }

    function isApiUrl(url) {
        return typeof url === 'string' && url.indexOf('api/v1/') > -1;
    }

    function isOpaque(v) {
        var w = $window || {};
        if (w.FormData && v instanceof w.FormData) { return true; }
        if (w.Blob && v instanceof w.Blob) { return true; }              // File is a Blob
        if (w.ArrayBuffer && (v instanceof w.ArrayBuffer || (w.ArrayBuffer.isView && w.ArrayBuffer.isView(v)))) { return true; }
        if (w.URLSearchParams && v instanceof w.URLSearchParams) { return true; }
        if (v instanceof Date || typeof v.toJSON === 'function') { return true; }   // serialises to a date string
        return false;
    }

    // Field paths, in the backend's format: "nok.first_name", "items[2].title".
    function scan(value, path, depth, seen, out) {
        if (typeof value === 'string') {
            if (SURROGATE_PAIR.test(value)) { out.push(path || 'the request'); }
            return out;
        }
        if (!value || typeof value !== 'object' || depth > MAX_DEPTH || isOpaque(value)) { return out; }
        if (seen.indexOf(value) > -1) { return out; }
        seen.push(value);
        if (Array.isArray(value)) {
            for (var i = 0; i < value.length; i++) { scan(value[i], path + '[' + i + ']', depth + 1, seen, out); }
            return out;
        }
        for (var k in value) {
            if (!Object.prototype.hasOwnProperty.call(value, k)) { continue; }
            if (k.charAt(0) === '$' && k.charAt(1) === '$') { continue; }   // angular.toJson drops $$hashKey & co.
            if (typeof value[k] === 'function' || SECRET_KEY.test(k)) { continue; }
            if (SURROGATE_PAIR.test(k)) { out.push(path || '(a field name)'); continue; }
            scan(value[k], path ? path + '.' + k : k, depth + 1, seen, out);
        }
        return out;
    }

    function fieldsOf(data) {
        if (data === null || data === undefined) { return []; }
        if (typeof data === 'string') {
            if (!SURROGATE_PAIR.test(data)) { return []; }
            try { return scan(JSON.parse(data), '', 0, [], []); } catch (e) { return ['the request']; }
        }
        return scan(data, '', 0, [], []);
    }

    // "nok.first_name" → "nok › first name" — the backend's wording, word for word.
    function label(path) {
        return String(path).replace(/\[\d+\]/g, '').replace(/_/g, ' ').split('.').join(' › ').replace(/^\s+|\s+$/g, '');
    }

    function refusal(fields) {
        var labels = [];
        for (var i = 0; i < fields.length; i++) {
            var l = label(fields[i]);
            if (l && labels.indexOf(l) === -1) { labels.push(l); }
        }
        var list = labels.slice(0, MAX_NAMED).join(', ');
        if (labels.length > MAX_NAMED) { list += ' and ' + (labels.length - MAX_NAMED) + ' more'; }
        return {
            success: false,
            error: CODE,
            message: "Emoji and some special symbols can't be saved — please remove them from: " + list + '.',
            fields: fields
        };
    }

    function toast(data) {
        try {
            $injector.get('ToastService').warning('Not saved', data.message, { duration: 7000 });
        } catch (e) {}
    }

    function isRefusal(data) {
        return !!(data && typeof data === 'object' && data.error === CODE);
    }

    var service = {
        request: function (config) {
            if (!config || !isWrite(config) || !isApiUrl(config.url)) { return config; }
            var fields = fieldsOf(config.data);
            if (!fields.length) { return config; }
            return $q.reject({ data: refusal(fields), status: 200, config: config, _blockedClientSide: true,
                               statusText: 'Not sent: emoji / unsupported characters in the request.' });
        },
        response: function (response) {
            if (response && isRefusal(response.data)) { toast(response.data); }
            return response;
        },
        responseError: function (rejection) {
            if (rejection && rejection._blockedClientSide) {
                // Answer the caller the way the server would have: a 200 carrying the refusal.
                toast(rejection.data);
                return { data: rejection.data, status: 200, config: rejection.config, statusText: rejection.statusText,
                         headers: function () { return null; }, _blockedClientSide: true };
            }
            if (rejection && isRefusal(rejection.data)) { toast(rejection.data); }
            return $q.reject(rejection);
        },
        // exposed for tests
        _fieldsOf: fieldsOf,
        _refusal: refusal
    };
    return service;
}]);

// ═══════════════════════════════════════════════════════════════════
//  errorBodyInterceptor (9 Nov) — an API error that comes back as an HTML page (PHP fatal, proxy 502) or with no body
//  reached the services as a raw string: many services hand `res.data` straight back, a string passes every
//  `data.success !== false` check (so a failed save read as done), and the HTML landed in toasts. Error responses
//  (status ≥ 400 except 401, or 0 = network) whose body is not an object become
//  { success:false, error:'SERVER_ERROR'|'NETWORK_ERROR'|'REQUEST_FAILED', message, status }. JSON error bodies are
//  untouched; 401 is left to the session freeze; successful responses are never changed.
// ═══════════════════════════════════════════════════════════════════
app.factory('errorBodyInterceptor', ['$q', function ($q) {
    return {
        responseError: function (response) {
            var cfg = response && response.config, url = cfg && cfg.url || '';
            if (url.indexOf('/api/') > -1 && response.status !== 401 && (response.data === null || response.data === undefined || typeof response.data !== 'object')) {
                var status = response.status || 0;
                response.data = {
                    success: false,
                    error: status === 0 || status === -1 ? 'NETWORK_ERROR' : (status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED'),
                    message: status === 0 || status === -1 ? 'We couldn’t reach the server — check your connection and try again.'
                        : (status >= 500 ? 'The server had a problem — please try again in a moment.' : 'That request didn’t go through — please try again.'),
                    status: status
                };
                // code that glues the body into a sentence ('Error: ' + data.message) gets the message, not [object Object]
                Object.defineProperty(response.data, 'toString', { value: function () { return this.message; } });
            }
            return $q.reject(response);
        }
    };
}]);
