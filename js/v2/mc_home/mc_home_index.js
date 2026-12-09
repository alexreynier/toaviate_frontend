/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — the ONE map of Manage Club and the search built on it (package `home`, 20 Nov 2026).
   Design: mockups/manage-club/home-index.js (MCH.*). Report: mockups/v2-build/manage-club/home-fe.md.

   McHomeIndex — area → section → page, the ACTIONS people do, single SETTINGS (each with the Settings package's id, so a
   result lands on /manage_club/settings#<id>), the words people use (SAYS) and search(q, you, opt). It replaces today's
   MC_AREAS (js/controllers/areaHubController.js) for v2: the home's area cards, its A to Z, the page bar's area menu and the
   search all read this one map. Each page names the v2 state it opens (`go`) plus the detail states that belong to it
   (`states`, so a "Needs you" row or the page you are on finds its page and section). A page that is still classic names the
   v1 state (`cl`: today's admins-only rule decides). People and aircraft come from the server (home read / find) and are
   handed to search() in `opt`.
   Who: an entry opens when the person holds one of its areas (you.areas from GET manage_club/v2/home/{club}) AND the target
   state's own guard (data.mcArea / mcOpen) lets them in — so the map can never offer what the Manage Club guard refuses.
   `only`: 'admin' (club admins = the Admin area) · 'manager' (admins = is_manager + super admins; not an old Admin-staff grant)
   · 'money' (accounting staff) · 'super' (club super admins) · 'staff'. `feat`: a club switch the entry needs (see off()).
   Area keys are the app's: ops · accounting · admin · safety · super_admin (the mockup's "super").
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('McHomeIndex', McHomeIndex);
McHomeIndex.$inject = ['$state'];
function McHomeIndex($state) {
    var AREA_ORDER = ['ops', 'accounting', 'admin', 'safety', 'super_admin'];
    var V2 = 'dashboard.v2.';
    var MC = /^dashboard\.v2\.mc_/;

    /* the person's role (you.role from the server) → what the home says about it (home-index.js ROLES + world.js MC.PEOPLE) */
    /* ONE admin tier (owner, 21 Nov 2026): 'manager' = an admin (is_manager: everything Ops staff and Accounting staff do);
       'admin' = the old Admin-staff grant (no longer given; one given before keeps Admin + Ops) */
    var ROLES = {
        super: { ic: 'fa-crown', label: 'Club super admin', line: 'You hold every area, and you are the one who gives roles.' },
        manager: { ic: 'fa-user-shield', label: 'Club admin', line: 'You run the club: everything Ops staff and Accounting staff do, except what is kept for club super admins.' },
        admin: { ic: 'fa-user-cog', label: 'Admin staff (old role)', line: 'You set the club up and can work the desk. This role is no longer given: a club super admin can make you an admin.' },
        ops: { ic: 'fa-concierge-bell', label: 'Ops staff', line: 'The front desk: the day, the aircraft and the people in front of you.' },
        accounts: { ic: 'fa-calculator', label: 'Accounting staff', line: 'The money: invoices, payments, direct debit and the books.' },
        safety: { ic: 'fa-shield-alt', label: 'Safety post holder', line: 'You hold a safety post. You are not a club admin, so Safety is the part of Manage Club you see.' }
    };
    var NEED_WORD = { super: 'the club', manager: 'the club', admin: 'you', ops: 'the front desk', accounts: 'Accounting', safety: 'Safety' };
    var WHO_AREA = { ops: 'Ops staff, admins and super admins', accounting: 'Accounting staff, admins and super admins', admin: 'Admins and super admins',
        safety: 'Safety post holders and admins', super_admin: 'Club super admins' };
    var WHO_ONLY = { admin: 'Admins and super admins', manager: 'Admins and super admins', money: 'Accounting staff, admins and super admins', super: 'Club super admins', staff: 'ToAviate staff' };
    var WHO_CLASSIC = 'Admins and super admins';

    /* ── pages: p(id, title, icon, [v2 state, params], the words that find it, options) ──
       o.states = more states that belong to this page (its detail pages) · o.also = other areas that list it · o.only / o.who ·
       o.cl = a classic (v1) page: its state · o.v1 = the classic page to open while the v2 state is not there yet ·
       o.feat = a switch of the CLUB the page needs (`club.<feat>` of the home / search read; 22 Nov 2026: 'workbook_import'):
       while it is off the page is not there at all, for everyone (never "locked") */
    function p(id, t, ic, go, kw, o) {
        o = o || {};
        var e = { id: id, k: 'page', t: t, ic: ic, go: go || null, kw: kw || '', states: [], also: o.also || [], only: o.only || null, who: o.who || null, cl: o.cl || null, v1: o.v1 || null, feat: o.feat || null };
        if (go) { e.states.push(go[0]); }
        (o.states || []).forEach(function (s) { e.states.push(V2 + s); });
        if (o.cl) { e.states.push(o.cl); }
        return e;
    }
    function v(name, params) { return [V2 + name, params || {}]; }
    function sec(id, t, ic, pages, refs) { return { id: id, t: t, ic: ic, pages: pages, refs: refs || [] }; }

    var AREAS = {
        ops: { t: 'Ops', sub: 'The front desk: run the day', ic: 'fa-concierge-bell', secs: [
            sec('today', 'Today', 'fa-plane-departure', [
                p('booked-out', 'Booked out', 'fa-plane-departure', v('mc_today'), 'flying now, airborne, who is flying, who is out, overdue, overdue back, log sheet, open book-outs, tech log, in the air')
            ]),
            sec('diary', 'Scheduler', 'fa-calendar-alt', [
                p('scheduler', 'Scheduler', 'fa-calendar-alt', ['dashboard.scheduler_v2', {}], 'bookings, diary, calendar, timetable, lessons, slots, waiting list, cancellations, book a lesson', { states: [] }),
                p('instructors', 'Instructors’ week', 'fa-user-tie', v('mc_instructors'), 'availability, rota, time off, holiday, days off, who is working, instructor hours, team', { states: ['mc_instructor'] }),
                // under Scheduler, named with "TV" (owner, 9 Dec 2026: people could not find it under Aircraft)
                p('tv', 'Schedule display (TV)', 'fa-tv', v('mc_schedule_display'), 'tv, telly, television, screen, club-house, clubhouse, display, pair, monitor, schedule display')
            ]),
            sec('flights', 'Flights', 'fa-paper-plane', [
                p('flights', 'Flights', 'fa-paper-plane', v('mc_flights'), 'flight log, every flight, edit flight, split flights, split review, claim, tracker flights, hours flown, landings', { states: ['mc_flights_review'] }),
                p('flight-changes', 'Changes made to flights', 'fa-history', v('mc_flight_changes'), 'audit, history, who changed, edits log', { states: ['mc_flight_change'] })
            ]),
            sec('aircraft', 'Aircraft', 'fa-plane', [
                p('fleet', 'Fleet', 'fa-plane', v('mc_fleet'), 'aircraft, planes, aeroplanes, registration, hire price, rates, hourly rate, who can fly, insurance, documents', { states: ['mc_aircraft', 'mc_aircraft_add'] }),
                p('maintenance', 'Maintenance', 'fa-wrench', v('mc_maintenance'), 'checks, 50 hour, 100 hour, annual, arc, cofa, defects, engine, propeller, logbook, hours to run, crs, workpack, what is due',
                    { states: ['mc_maintenance_aircraft', 'mc_record_check', 'mc_airframe_logbook', 'mc_engine_logbook', 'mc_propeller_logbook', 'mc_journey_log'] }),
                p('fuel-oil', 'Fuel and oil', 'fa-gas-pump', v('mc_fuel_oil'), 'fuel, avgas, petrol, oil, uplift, lubricant, receipts, claims, reimburse, pay back, lubricant approval', { also: ['accounting'], states: ['mc_fuel_oil_all'] }),
                p('airfield', 'Airfield', 'fa-broadcast-tower', v('mc_airfield'), 'tower, atc, book-out board, ppr, airfieldhub, pilot form, movements, visitors'),
                p('trackers', 'Trackers', 'fa-map-marker-alt', v('mc_trackers'), 'fox, tracker, gps, units, track, replay, tracker returns, tracker orders, tracker activity, quiet tracker', { also: ['accounting'] })   // also Accounting (E25, 22 Nov): the page and its server let them in (read)
            ]),
            sec('people', 'Members', 'fa-users', [
                // also Accounting (final fix 12, 2 Dec 2026, owner: "yes all staff"): the list and one member open for Accounting staff
                p('members', 'Members', 'fa-users', v('mc_members'), 'people, pilots, students, member list, approve, licence, medical, documents, contact, phone number', { states: ['mc_member', 'mc_import'], also: ['accounting'] }),
                p('joining', 'Joining', 'fa-user-plus', v('mc_joining'), 'requests, asked to join, applications, invitations, invited, new members', { states: ['mc_invite'] }),
                p('temps', 'Temporary members', 'fa-user-clock', v('mc_members', { filter: 'temp' }), 'imported, temporary, bookedscheduler users, convert')
            ]),
            sec('desk', 'Take payment', 'fa-cash-register', [
                p('take-payment', 'Take payment', 'fa-cash-register', v('mc_take_payment'), 'pay, card machine, terminal, cash, owes, to pay, desk, settle up, balance')
            ], ['instructor-charges']),   // Instruction prices (23 Nov): Ops staff read them, to answer a member who asks what a lesson costs
            sec('vouchers', 'Vouchers', 'fa-ticket-alt', [
                p('vouchers', 'Vouchers', 'fa-ticket-alt', v('mc_vouchers'), 'trial lesson, trial flight, gift, experience, air experience, voucher code, redeem, voucher flight, certificate', { states: ['mc_voucher', 'mc_voucher_sell', 'mc_voucher_other'] })
            ]),
            sec('shop', 'Shop', 'fa-store', [
                p('shop', 'Shop: sell', 'fa-store', v('mc_shop'), 'till, pos, counter, sell, sale'),
                p('shop-sales', 'Shop sales', 'fa-receipt', v('mc_shop_sales'), 'sold, sales history, unpaid sale'),
                p('shop-items', 'Shop items', 'fa-shopping-cart', v('mc_shop_items'), 'catalogue, stock, products, charts, headsets, prices', { states: ['mc_shop_item', 'mc_shop_item_add'] }),
                // Rental items (23 Nov 2026, package rental): Ops › Shop, beside Shop items; still listed under Accounting › Fees and rates
                p('rental-items', 'Rental items', 'fa-headset', v('mc_rental'), 'headset, life jacket, life raft, hire items, equipment, rental price, lend, borrow, camera, ipad, who has what, not back', { states: ['mc_rental_who', 'mc_rental_add', 'mc_rental_item'], also: ['accounting'] })
            ]),
            sec('hours', 'Packages', 'fa-box-open', [
                p('held-packages', 'Members’ packages', 'fa-box-open', v('mc_packages_held'), 'hours, block hours, hour building, prepaid, bundle, use by, hours left, running out')
            ], ['packages']),   // the package offers: an Ops page (mc_packages' guard is mcArea 'ops'), read-only for Ops staff
            sec('docs', 'Documents', 'fa-folder-open', [
                p('documents', 'Club documents', 'fa-folder-open', v('mc_documents'), 'files, manuals, forms, flying order book, fob, price list, terms, pdf, shelf')
            ]),
            sec('reports', 'Reports', 'fa-chart-bar', [], ['statistics'])   // E25 (22 Nov): Statistics for Ops staff, hours only (the server leaves money out)
        ] },
        accounting: { t: 'Accounting', sub: 'The money', ic: 'fa-calculator', secs: [
            sec('invoices', 'Invoices', 'fa-file-invoice-dollar', [
                p('invoices', 'Invoices', 'fa-file-invoice-dollar', v('mc_invoices'), 'bills, owed, to pay, unpaid, void, credit, statement, invoice number, who owes')
            ]),
            sec('payments', 'Payments', 'fa-credit-card', [
                p('payments', 'Payments', 'fa-credit-card', v('mc_payments'), 'refund, card, fees, stripe, received, cash, transfer, came in, payout')
            ]),
            sec('dd', 'Direct debit', 'fa-university', [
                p('direct-debit', 'Direct debit', 'fa-university', v('mc_direct_debit'), 'dd, gocardless, mandate, collection, run, bank, bacs, next collection')
            ]),
            sec('books', 'The books', 'fa-book', [
                p('books', 'The books', 'fa-book', v('mc_accounting', { tab: 'books' }), 'ledger, month, period, totals, reconcile, sales by code'),
                p('export', 'Export', 'fa-file-export', v('mc_accounting', { tab: 'export' }), 'csv, xero, quickbooks, sage, accountant, journal, month end, download'),
                p('codes', 'Accounting codes', 'fa-hashtag', v('mc_accounting', { tab: 'codes' }), 'nominal, ledger codes, refs, xero codes, billing codes, account codes')
            ]),
            sec('rates', 'Fees and rates', 'fa-tags', [
            ], ['instructor-charges', 'rental-items', 'packages', 'voucher-flights', 'courses']),   // instructor-charges: Instruction prices, read with their codes (23 Nov); rental-items: the v2 page lives in Ops › Shop (23 Nov); courses: Accounting staff open a course to refund its fee (E25, 22 Nov)
            sec('payouts', 'Payouts', 'fa-university', [], ['card-payments', 'accounting-links', 'invoice-details']),
            sec('people', 'Members', 'fa-users', [], ['members']),   // final fix 12: a member's money and flights, from their own page
            sec('reports', 'Reports', 'fa-chart-bar', [
                p('statistics', 'Statistics', 'fa-chart-bar', v('mc_statistics'), 'stats, numbers, hours flown, revenue, report, utilisation, chart, figures, how busy, aircraft figures, instructor figures', { v1: 'dashboard.manage_club.club_stats', also: ['ops'] }),
                p('voucher-sales', 'Voucher sales', 'fa-ticket-alt', v('mc_vouchers', { tab: 'sales' }), 'vouchers sold, billing codes, still to fly')
                // "Paying for trackers" (trackers.html#paying) is NOT here: the v2 Trackers page is the "now" step only (no money);
                // the classic page is mapped to it while the switch is on, so v2 has nowhere to land (home-fe.md "Not built / hidden").
                // The Trackers page itself is listed here for Accounting staff (E25, 22 Nov: its server lets them read it)
            ], ['trackers'])
        ] },
        admin: { t: 'Admin', sub: 'Set the club up and keep it running', ic: 'fa-sliders-h', secs: [
            sec('memberships', 'Memberships', 'fa-id-card', [
                p('membership-types', 'Membership types', 'fa-id-card', v('mc_memberships'), 'tiers, subscription, subs, joining, prices, student rate, what people join', { states: ['mc_membership', 'mc_membership_add'] }),
                p('renewals-terms', 'Renewals and terms', 'fa-sync-alt', v('mc_membership_renewals'), 'renew, renewal, reminder, terms, conditions, privacy policy')
            ]),
            sec('training', 'Training', 'fa-chalkboard-teacher', [
                p('courses', 'Courses', 'fa-graduation-cap', v('mc_courses'), 'syllabus, lessons, ppl, lapl, questionnaire, briefing, material, course content, grades',
                    { also: ['accounting'], states: ['mc_course', 'mc_course_add', 'mc_lesson', 'mc_lesson_add', 'mc_course_content', 'mc_questionnaire', 'mc_questionnaire_attempts', 'mc_material_access'] }),
                // Instruction prices (23 Nov 2026): the Courses hub's "Prices" tab. It replaces the classic "Instructor hours and charges"
                // entry that sat under Instructors (same id, so a pin or a recent of it still opens). Accounting staff and Ops staff read it.
                p('instructor-charges', 'Instruction prices', 'fa-pound-sign', v('mc_prices'), 'instruction price, instructor rate, tuition price, lesson price, course fees, enrolment fee, exam fee, instructor charges, instructor fee, charge per hour, what a lesson costs, price list',
                    { also: ['accounting', 'ops'], states: ['mc_prices_add'] }),
                p('training', 'Training: to do', 'fa-tasks', v('mc_training'), 'training hub, queues, records waiting'),
                p('records', 'Records to file', 'fa-file-signature', v('mc_records_to_file'), 'debrief, training record, unfiled, lesson record, student record'),
                p('missing-students', 'Missing students', 'fa-user-times', v('mc_missing_students'), 'no student, unmatched, imported flights'),
                p('exams', 'Exam results', 'fa-pencil-alt', v('mc_exam_results'), 'ground exam, theory, pass, fail, exam fee'),
                p('imports', 'Imports', 'fa-file-import', v('mc_data_import'), 'workbook, excel, tpc import, old records, reassign, data import', { states: ['mc_import_run'], feat: 'workbook_import' }),   // only where the club's workbook import is on (E32, 22 Nov: The Pilot Centre)
                p('packages', 'Packages you sell', 'fa-cube', v('mc_packages'), 'offers, block hours, bundle, package price, hour building', { also: ['ops'], states: ['mc_package', 'mc_package_add'] })   // also Ops: its state's guard is mcArea 'ops' and refuses Accounting staff (e2e 22 Nov)
            ]),
            sec('teach', 'Instructors', 'fa-user-tie', [
                p('who-teaches', 'Who teaches what', 'fa-user-check', v('mc_instructors', { view: 'what' }), 'qualifications, who can teach, instructor settings, courses taught')
            ]),
            sec('vsetup', 'Vouchers setup', 'fa-ticket-alt', [
                p('voucher-flights', 'Voucher flights', 'fa-plane', v('mc_voucher_setup'), 'air experiences, experiences, trial lesson products, what you sell, voucher pricing, voucher price',
                    { also: ['accounting'], states: ['mc_voucher_flight', 'mc_voucher_flight_add'] }),
                p('discount-codes', 'Discount codes', 'fa-percentage', v('mc_voucher_codes'), 'discounts, promo, coupon, offer code', { states: ['mc_voucher_code', 'mc_voucher_code_add'] }),
                p('widget', 'Website widget', 'fa-code', v('mc_voucher_widget'), 'embed, website, sell online, paste, widget'),
                p('voucher-look', 'The voucher and the certificate', 'fa-award', v('mc_voucher_setup', { tab: 'voucher' }), 'printed voucher, email, certificate, look'),
                p('voucher-rules', 'Voucher rules', 'fa-gavel', v('mc_voucher_setup', { tab: 'rules' }), 'other sellers, billing codes, what people agree to, consent')
            ]),
            sec('settings', 'Settings', 'fa-cog', [
                p('settings', 'Settings', 'fa-cog', v('mc_settings'), 'configuration, options, rules, preferences, booking rules, aircraft rules, set up'),
                p('booking-slots', 'Opening hours and slots', 'fa-th', v('mc_settings_hours'), 'booking slots, slot length, slot template, lesson length, start times'),
                p('settings-history', 'Settings changed recently', 'fa-history', v('mc_settings_changes'), 'who changed a setting, history, changed recently'),
                /* the club's AIRCRAFT and paperwork reminders (ARC, CofA or permit, check by date / by hours, radio licence, insurance) and who is
                   told; nothing about members' licences or medicals. Ops staff change them, Accounting staff read them */
                p('reminders', 'Reminders', 'fa-bell', v('mc_settings_reminders'), 'aircraft and paperwork reminders, reminders, arc due, cofa, permit, maintenance due, check due, hours to maintenance, hours to the next check, radio licence, insurance reminder, insurance expiring, certificate expiring, who is reminded, who is told, reminder rules',
                    { also: ['ops', 'accounting'] }),
                p('email-log', 'Emails sent', 'fa-inbox', v('mc_settings_emails'), 'email log, e-mail log, emails sent, did not get the email, never got it, did not arrive, bounced, bounce, muted, spam, delivered, sent again, resend',
                    { also: ['ops', 'accounting'] })
            ]),
            /* BookedScheduler sync is the Admin area's (owner, 22 Nov 2026, E22: "admins + super-admins only"): admins and club super
               admins (and ToAviate staff), as its server answers (McBsSync 'manager'); not Ops or Accounting staff, nor an old Admin-staff
               grant (`only: 'manager'`). Its page bar and "Needs you" rows say Admin too; Super admin → Connected to still lists it */
            sec('bsched', 'BookedScheduler', 'fa-sync-alt', [
                p('bs-sync', 'BookedScheduler sync', 'fa-sync-alt', v('mc_bs_sync'), 'bookedscheduler, booked scheduler, sync, import bookings, old booking system', { only: 'manager', who: 'Admins and super admins' })
            ]),
            /* 23 Nov 2026 (owner: "aircraft reminders + email-log need to live inside the club-settings page"): Reminders and
               Emails sent are tabs of Settings now (js/v2/mc_settings/mc_settings_reminders.js, mc_settings_emails.js), listed in the
               Settings section above; the Comms section is gone (its third page, the nightly report's recipients, is a setting) */
            sec('auto', 'Automations', 'fa-robot', [
                p('automations', 'Automations', 'fa-robot', v('mc_settings_jobs'), 'overnight jobs, schedule, when emails go, cron, timings', { only: 'super', who: 'Club super admins' })
            ])
        ] },
        safety: { t: 'Safety', sub: 'Reports, risks, checks and what members must read', ic: 'fa-shield-alt', secs: [   // the sections and page names are safety.html's own
            sec('s-over', 'Worklist', 'fa-inbox', [
                p('safety', 'Worklist', 'fa-inbox', v('mc_safety'), 'sms, safety management, safety dashboard, safety overview, to do')
            ]),
            sec('s-reports', 'Reports', 'fa-clipboard-list', [
                p('safety-reports', 'Reports', 'fa-clipboard-list', v('mc_safety_reports'), 'hazard, hazards, occurrence, occurrences, incident, accident, near miss, airprox, mor, safety report, triage, pick up', { states: ['mc_safety_report'] })
            ]),
            sec('s-risk', 'Risks & actions', 'fa-exclamation-triangle', [
                p('risks', 'Risk register', 'fa-exclamation-triangle', v('mc_safety_risks'), 'risk, likelihood, severity, matrix', { states: ['mc_safety_risk'] }),
                p('safety-actions', 'Actions', 'fa-tasks', v('mc_safety_actions'), 'corrective action, overdue action, follow up', { states: ['mc_safety_action'] }),
                p('change', 'Changes', 'fa-exchange-alt', v('mc_safety_changes'), 'management of change, moc, new aircraft type, approve a change', { states: ['mc_safety_change'] })
            ]),
            sec('s-audit', 'Checks', 'fa-clipboard-check', [
                p('audits', 'Audits & findings', 'fa-clipboard-check', v('mc_safety_audits'), 'audit, finding, compliance', { states: ['mc_safety_finding'] }),
                p('meetings', 'Meetings', 'fa-users', v('mc_safety_meetings'), 'minutes, safety review board, safety committee, safety meeting'),
                p('oversight', 'Instructors & students', 'fa-chalkboard-teacher', v('mc_safety_oversight'), 'instructor oversight, standardisation, instructor certificates, student oversight, solo sign-offs'),
                p('erp', 'Emergency plan', 'fa-first-aid', v('mc_safety_erp'), 'emergency response plan, erp, accident plan, who to ring'),
                p('caa-view', 'Auditor’s view', 'fa-landmark', v('mc_safety_auditor'), 'caa, caa audit view, inspector, inspection, authority')
            ]),
            sec('s-read', 'Members', 'fa-bullhorn', [
                p('acks', 'To acknowledge', 'fa-signature', v('mc_safety_acks'), 'acknowledgements, who has confirmed, read and sign, sign-off'),
                p('bulletins', 'Bulletins', 'fa-bullhorn', v('mc_safety_bulletins'), 'notice, safety notice, bulletin'),
                p('safety-docs', 'Safety documents', 'fa-book', v('mc_safety_docs'), 'safety manual, sms manual, versions')
            ]),
            sec('s-set', 'Posts', 'fa-user-shield', [
                // open to the Safety post holders too (22 Nov 2026, E46): its guard (mcOpen sms_post) and its read (McSafetyPosts::posts_page,
                // 'manage') let them in, and Safety's "Needs you" sends them here ("Nobody is the accountable manager"); only an admin
                // changes who holds a post (the setting "Safety post holders" below stays `only: 'admin'`)
                p('safety-settings', 'People & posts', 'fa-user-shield', v('mc_safety_posts'), 'post holders, safety manager, accountable manager, cfi, head of training, compliance manager, safety settings')
            ])
        ] },
        super_admin: { t: 'Super admin', sub: 'The keys: roles, club details and what the club is connected to', ic: 'fa-key', secs: [
            sec('roles', 'Roles', 'fa-user-tag', [
                p('roles', 'Roles: who can do what', 'fa-user-tag', v('mc_settings', { '#': 'staff-roles' }), 'permissions, access, admins, staff, make admin, who can, rights, ops staff, accounting staff')
            ]),
            sec('club', 'Club details', 'fa-building', [
                p('club-details', 'Club details', 'fa-building', v('mc_settings', { '#': 'club-name' }), 'company, name, address, contact, logo, phone, email'),
                p('invoice-details', 'What prints on an invoice', 'fa-file-invoice', v('mc_settings', { '#': 'invoice-logo' }), 'invoice header, invoice footer, vat number, bank details, invoice logo', { also: ['accounting'] })
            ]),
            sec('integ', 'Connected to', 'fa-plug', [
                p('card-payments', 'How the club is paid', 'fa-credit-card', v('mc_settings_paid'), 'card payments, direct debit, stripe, stripe connect, gocardless, payouts, bank account, payment mode', { also: ['accounting'] }),
                p('accounting-links', 'Xero or QuickBooks', 'fa-plug', v('mc_accounting', { tab: 'link' }), 'xero, quickbooks, accounting software, link', { also: ['accounting'] }),
                p('airfieldhub', 'AirfieldHub', 'fa-route', v('mc_airfield_hub'), 'ppr, airfieldhub, prior permission', { also: ['ops'] })
            ], ['bs-sync'])   // BookedScheduler sync lives in Admin since 22 Nov (E22); listed here too, where super admins found it
            // "Danger zone" (proposed in the structure plan, not drawn): no page exists, so it is not offered
        ] }
    };

    /* ── actions: a(id, title, area, the page it lands on, icon, the words that find it, one line of what happens, options) ──
       o.go = a target of its own ([state, params]) when it lands somewhere more exact than its page · o.alt = { area: page id } */
    function a(id, t, area, on, ic, kw, d, o) {
        o = o || {};
        return { id: id, k: 'act', t: t, area: area, on: on, ic: ic, kw: kw || '', d: d || '', also: o.also || [], only: o.only || null, who: o.who || null, alt: o.alt || null, go: o.go || null, feat: o.feat || null };
    }
    var ACTIONS = [
        a('a-pay', 'Take a payment', 'ops', 'take-payment', 'fa-cash-register', 'pay, card, card machine, terminal, cash, owes, balance, settle, to pay, desk, money in, pay an invoice', 'Find the person, then card machine, card, cash or transfer', { also: ['accounting'], alt: { accounting: 'invoices' } }),
        a('a-book', 'Add a booking', 'ops', 'scheduler', 'fa-calendar-plus', 'book, new booking, lesson, reserve, slot, diary, hire, book a lesson', 'Opens the Scheduler with the booking panel', { go: ['dashboard.scheduler_v2.add', {}] }),
        a('a-noshow', 'Mark a no-show or cancel a booking', 'ops', 'scheduler', 'fa-calendar-times', 'no show, did not turn up, late cancel, cancellation, cancel lesson, cancel booking', 'On the booking in the Scheduler, with the reason and any fee'),
        a('a-fee', 'Charge or waive a cancellation fee', 'ops', 'scheduler', 'fa-receipt', 'no-show fee, late cancellation fee, charge fee, waive, reverse fee, cancellations', 'Scheduler → Cancellations: charge, waive or reverse', { also: ['accounting'], alt: { accounting: 'invoices' } }),
        a('a-realloc', 'Re-allocate aircraft for a day', 'ops', 'scheduler', 'fa-random', 'swap aircraft, reallocate, move bookings, shuffle aircraft', 'Previews every move before anything changes', { only: 'admin', who: 'Club admins' }),
        a('a-invite', 'Invite a member', 'ops', 'members', 'fa-user-plus', 'add member, new member, join, sign up, onboard, invitation, add someone, add a person', 'One email with their membership offer', { go: v('mc_invite') }),
        a('a-join', 'Answer people who asked to join', 'ops', 'joining', 'fa-user-check', 'requests, accept, decline, applications, joiners, asked to join', 'Accept or decline each request'),
        a('a-approve', 'Approve a new member to book', 'ops', 'members', 'fa-user-shield', 'approve, cannot book, can’t book, unapproved, check flight, known person', 'On the member’s page, once the five things are in place', { go: v('mc_members', { filter: 'unapproved' }) }),
        a('a-docs', 'Check a member’s licence, medical or ID', 'ops', 'members', 'fa-id-card', 'documents, licence, license, medical, passport, proof of id, expiry, originals, check documents, licence expiring, medical expiring, expired licence, expired medical', 'See the originals and tick them as checked'),
        a('a-import', 'Import a list of members', 'ops', 'members', 'fa-file-import', 'csv, spreadsheet, upload, bulk, excel, member list', 'A CSV file becomes invitations', { go: v('mc_import') }),
        a('a-addac', 'Add an aircraft', 'ops', 'fleet', 'fa-plus', 'new aircraft, new plane, registration, add plane, add to fleet', 'From its registration, then a short checklist', { go: v('mc_aircraft_add') }),
        a('a-offline', 'Take an aircraft offline', 'ops', 'maintenance', 'fa-ban', 'ground, grounded, unserviceable, tech, offline, out of service, not flying, stop bookings', 'Says which bookings it touches before you confirm'),
        a('a-online', 'Bring an aircraft back online', 'ops', 'maintenance', 'fa-check-circle', 'back online, serviceable, return to service, release'),
        a('a-check', 'Record a maintenance check', 'ops', 'maintenance', 'fa-clipboard-check', '50 hour, 100 hour, annual, service, inspection, crs, workpack, release certificate, check done', 'A page with a checklist, the workpack and the release certificate'),
        a('a-defect', 'Sign off a defect', 'ops', 'maintenance', 'fa-tools', 'defect, squawk, snag, fixed, tech log, issue, fault, no fly, do not fly', 'What was done, the workpack and who signed'),
        a('a-ext', 'Give a maintenance extension', 'ops', 'maintenance', 'fa-hourglass-half', 'extend, extension, arc, more hours, overrun'),
        a('a-engine', 'Replace an engine or propeller', 'ops', 'maintenance', 'fa-cogs', 'engine change, overhaul, tbo, propeller, prop'),
        a('a-fuel', 'Check fuel and oil receipts', 'ops', 'fuel-oil', 'fa-gas-pump', 'fuel, avgas, petrol, oil, uplift, lubricant, receipt, reimburse, claim, pay back, approve receipt', 'Each record beside its receipt: approve, correct or decline', { also: ['accounting'] }),
        a('a-flight', 'Change a flight’s times or crew', 'ops', 'flights', 'fa-pen', 'edit flight, wrong times, amend, tacho, hobbs, wrong pilot, correct a flight, landings', 'Shows what it changes and what it costs first'),
        a('a-addflight', 'Add a flight by hand', 'ops', 'flights', 'fa-plus', 'manual flight, missing flight, no tracker, skydemon, add flight'),
        a('a-unclaim', 'Cancel a claim on a flight', 'ops', 'flights', 'fa-undo', 'unclaim, release a flight, wrong person claimed, claim a flight', 'Money reversed, the flight goes back to Claim a Flight', { only: 'admin', who: 'Club admins' }),
        a('a-split', 'Review split flights', 'ops', 'flights', 'fa-code-branch', 'split, two legs, dual then solo, suspect split, undo split', '', { go: v('mc_flights_review') }),
        a('a-sellv', 'Sell a voucher', 'ops', 'vouchers', 'fa-ticket-alt', 'trial lesson, trial flight, gift, experience, air experience, present, telephone sale, gift voucher', 'At the desk or on the phone, ready to print or email', { go: v('mc_voucher_sell') }),
        a('a-bookv', 'Book a voucher flight', 'ops', 'vouchers', 'fa-calendar-check', 'redeem, claim voucher, trial lesson date, voucher code, book trial lesson'),
        a('a-flownv', 'Mark a voucher flown, or rebook it', 'ops', 'vouchers', 'fa-plane-arrival', 'flown, did it fly, weather, rebook, cancelled trial lesson'),
        a('a-otherv', 'Add a voucher from another seller', 'ops', 'vouchers', 'fa-handshake', 'into the blue, virgin, red letter, third party, experience days', '', { go: v('mc_voucher_other') }),
        a('a-shop', 'Sell something in the shop', 'ops', 'shop', 'fa-store', 'till, pos, sale, chart, headset, kneeboard, checklist, logbook, merchandise', 'Tap what they are buying, say who it is for, take the payment'),
        // Rental items (23 Nov 2026, package rental)
        a('a-rentwho', 'See who has a rental item', 'ops', 'rental-items', 'fa-calendar-alt', 'who has the headset, life raft, life jacket, camera, not back, double booked, lent, borrowed, equipment out', 'Seven days, a line for each thing the club has', { go: v('mc_rental_who'), also: ['accounting'] }),
        a('a-rentback', 'Count a rental item back', 'ops', 'rental-items', 'fa-undo-alt', 'returned, handed back, back on the shelf, did not take it, took fewer, headset back', 'Optional: it is back by itself once the flight is booked in', { go: v('mc_rental_who') }),
        a('a-rentadd', 'Add a rental item or change its price', 'ops', 'rental-items', 'fa-headset', 'new rental item, hire price, headset price, life jacket price, stop offering, remove item, how many', 'In the list: a new price reaches new bookings only', { go: v('mc_rental', { add: 1 }), only: 'manager', who: 'Admins and super admins' }),
        a('a-sellpkg', 'Sell a package of hours', 'ops', 'held-packages', 'fa-box-open', 'package, hours, block, bundle, prepaid, hour building, sell hours', 'With the use-by date confirmed before the sale goes through'),
        a('a-pkgtime', 'Give more time on a package', 'ops', 'held-packages', 'fa-hourglass-half', 'extend package, use by, running out, expired hours, more time'),
        a('a-pkgrefund', 'Refund or convert a package', 'ops', 'held-packages', 'fa-undo', 'refund package, convert, credit, unused hours'),
        a('a-adddoc', 'Add club documents', 'ops', 'documents', 'fa-cloud-upload-alt', 'upload, manual, form, price list, flying order book, file, pdf'),
        a('a-terms', 'Replace the club’s terms', 'ops', 'documents', 'fa-file-contract', 'terms, conditions, privacy policy, passenger terms, membership terms', 'Every member is told on their account', { also: ['admin'], go: v('mc_documents', { terms: 'membership' }) }),
        a('a-tvday', 'Put another day on the club-house TV', 'ops', 'tv', 'fa-tv', 'tv, telly, screen, display, tomorrow, show date'),
        a('a-tvpair', 'Pair a TV', 'ops', 'tv', 'fa-qrcode', 'tv, pair, code, new screen'),
        a('a-poster', 'Print the pilot form poster', 'ops', 'airfield', 'fa-print', 'poster, pilot form, visitors, book out form, square to scan'),
        a('a-tracker', 'Fit or move a tracker', 'ops', 'trackers', 'fa-map-marker-alt', 'tracker, fox, move tracker, assign tracker, swap tracker'),
        a('a-ihours', 'Set an instructor’s hours or time off', 'ops', 'instructors', 'fa-user-clock', 'availability, holiday, leave, rota, days off, sick, time off, working days', 'Shows the lessons that collide before you save'),
        a('a-refund', 'Refund a payment', 'accounting', 'payments', 'fa-undo', 'refund, money back, reverse, give back, chargeback, return a payment', 'On the payment itself, in two steps'),
        a('a-void', 'Void an invoice', 'accounting', 'invoices', 'fa-ban', 'cancel invoice, void, credit note, write off, should not have been charged', 'With a reason. Nothing is collected', { only: 'money', who: 'Accounting staff and club super admins' }),
        a('a-cash', 'Record cash or a bank transfer', 'accounting', 'invoices', 'fa-money-bill-wave', 'cash, bank transfer, paid by transfer, manual payment, mark as paid', '', { also: ['ops'], alt: { ops: 'take-payment' } }),
        a('a-credit', 'Give a member account credit', 'accounting', 'invoices', 'fa-hand-holding-usd', 'credit, on account, top up, goodwill', '', { also: ['ops'], alt: { ops: 'take-payment' } }),
        a('a-collect', 'Collect direct debits now', 'accounting', 'direct-debit', 'fa-university', 'collection, run, collect now, mandate, direct debit run', 'Lists what goes before anything is asked of a bank', { only: 'money', who: 'Accounting staff and club super admins' }),
        a('a-hold', 'Settle a direct debit on hold', 'accounting', 'direct-debit', 'fa-pause-circle', 'held, on hold, duplicate, same money'),
        a('a-retry', 'Ask the bank again after a failed direct debit', 'accounting', 'payments', 'fa-redo', 'retry, failed, bounced, refused, try again, insufficient funds'),
        a('a-export', 'Export the month for your accountant', 'accounting', 'export', 'fa-file-export', 'export, csv, xero, quickbooks, sage, books, ledger, journal, month end, accountant'),
        a('a-addtype', 'Add a membership type', 'admin', 'membership-types', 'fa-id-card', 'tier, new membership, subscription, price, student rate', '', { go: v('mc_membership_add') }),
        a('a-addcourse', 'Add a course', 'admin', 'courses', 'fa-graduation-cap', 'syllabus, new course, ppl, lapl, training course', '', { go: v('mc_course_add') }),
        a('a-addlesson', 'Add or change a lesson', 'admin', 'courses', 'fa-chalkboard', 'lesson, exercise, briefing, syllabus item'),
        a('a-price', 'Change what a lesson costs', 'admin', 'instructor-charges', 'fa-pound-sign', 'instruction price, instructor rate, tuition price, lesson price, hourly rate for an instructor, change a price, stop offering a price', 'Each price is changed in place, with how far the change reaches', { only: 'admin', who: 'Club admins' }),
        a('a-priceadd', 'Add an instruction price or a course fee', 'admin', 'instructor-charges', 'fa-plus', 'new instruction type, new tuition rate, enrolment fee, joining fee, ground school fee, add a price', 'For every course, or for one course', { go: v('mc_prices_add'), only: 'admin', who: 'Club admins' }),
        a('a-pricesup', 'Put instruction prices up', 'admin', 'instructor-charges', 'fa-percentage', 'price rise, increase prices, put prices up, new year prices, percent, raise prices', 'By a percentage or an amount: every price before and after, then one press', { only: 'admin', who: 'Club admins' }),
        a('a-file', 'File a training record for an instructor', 'admin', 'records', 'fa-file-signature', 'debrief, training record, unfiled, lesson record'),
        a('a-exam', 'Enter an exam result', 'admin', 'exams', 'fa-pencil-alt', 'exam, ground exam, theory, pass, fail, result'),
        a('a-timport', 'Import training records from a workbook', 'admin', 'imports', 'fa-file-import', 'excel, workbook, tpc import, old records, spreadsheet', '', { feat: 'workbook_import' }),
        a('a-addvf', 'Add a voucher flight to sell', 'admin', 'voucher-flights', 'fa-plane', 'experience, air experience, product, trial lesson price, what you sell', '', { go: v('mc_voucher_flight_add') }),
        a('a-code', 'Add a discount code', 'admin', 'discount-codes', 'fa-percentage', 'promo, coupon, discount, offer code', '', { go: v('mc_voucher_code_add') }),
        a('a-widget', 'Put the voucher shop on your website', 'admin', 'widget', 'fa-code', 'embed, website, widget, sell online, paste'),
        a('a-addpkg', 'Add or change a package you sell', 'admin', 'packages', 'fa-cube', 'package offer, block hours, bundle price'),
        a('a-teach', 'Choose who teaches a course', 'admin', 'who-teaches', 'fa-user-check', 'qualifications, who can teach, instructor course'),
        a('a-reminder', 'Choose who is told when an aircraft’s paperwork is due', 'admin', 'reminders', 'fa-bell', 'reminder, reminders, arc due, cofa expiring, permit expiring, maintenance due, check due, insurance reminder, insurance expiring, radio licence expiring, who is reminded, who is told, change the reminders', 'Settings → Reminders: who hears about each kind, and how long before', { also: ['ops'] }),
        a('a-emails', 'See whether an email arrived', 'admin', 'email-log', 'fa-inbox', 'email, e-mail, did not get the email, never got it, did not arrive, bounced, spam, sent, muted, did it send, email log, what emails were sent, send it again, resend', 'Settings → Emails sent: look for the person, then open the e-mail', { also: ['ops', 'accounting'] }),
        a('a-triage', 'Pick up a safety report', 'safety', 'safety-reports', 'fa-clipboard-list', 'hazard, occurrence, incident, accident, airprox, mor, near miss, triage, new report'),
        a('a-risk', 'Add a risk to the register', 'safety', 'risks', 'fa-exclamation-triangle', 'risk, likelihood, severity, register'),
        a('a-saction', 'Add or close a safety action', 'safety', 'safety-actions', 'fa-tasks', 'action, overdue, corrective'),
        a('a-bulletin', 'Publish a safety bulletin', 'safety', 'bulletins', 'fa-bullhorn', 'notice, bulletin, safety notice, sign-off, acknowledge'),
        a('a-meeting', 'Record a safety meeting', 'safety', 'meetings', 'fa-users', 'minutes, safety meeting, committee'),
        a('a-role', 'Give someone a role', 'super_admin', 'roles', 'fa-user-tag', 'permission, access, admin, make admin, staff, ops staff, accounting staff, who can, rights', 'Ops staff or Accounting staff. Kept with who gave it and when'),
        a('a-stripe', 'Connect card payments', 'super_admin', 'card-payments', 'fa-credit-card', 'stripe, connect, payouts, bank account, gocardless'),
        a('a-club', 'Change the club’s name, address or logo', 'super_admin', 'club-details', 'fa-building', 'address, name, logo, company, contact'),
        a('a-xero', 'Connect Xero or QuickBooks', 'super_admin', 'accounting-links', 'fa-plug', 'xero, quickbooks, accounting software, link'),
        a('a-sync', 'Run a BookedScheduler sync', 'admin', 'bs-sync', 'fa-sync-alt', 'bookedscheduler, sync, import bookings', '', { only: 'manager', who: 'Admins and super admins' })   // E22, 22 Nov: admins + super admins
    ];

    /* ── single settings: s(id, title, area, group in Settings, the words that find it, options) ──
       id = the setting's id in the Settings package (McSetCat / the server's catalogue): "a.b" lands on #a. Its value now is the
       server's words (home read `settings[id].words`), never drawn here. o.on = a page that owns it instead of Settings. */
    var G1 = 'The club', G2 = 'Bookings and the diary', G3 = 'Flying and aircraft rules', G4 = 'Members', G5 = 'Money and payments', G6 = 'Emails and reports', G7 = 'Connections';
    function s(id, t, area, grp, kw, o) {
        o = o || {};
        return { id: id, k: 'set', t: t, area: area, grp: grp, kw: kw || '', ic: 'fa-sliders-h', also: o.also || [], only: o.only || null, who: o.who || null, on: o.on || null, part: o.part !== undefined ? o.part : null };
    }
    var SETTINGS = [
        s('opening-hours', 'Opening hours', 'admin', G2, 'open, close, closed, hours, opening times, when open, closing time'),
        s('booking-slots', 'Booking slots', 'admin', G2, 'slots, slot times, slot length, start times'),
        s('max-future-bookings', 'Bookings a member may hold ahead', 'admin', G2, 'how many bookings, booking limit, hoarding, future bookings'),
        s('instructor-confirms', 'An instructor confirms a student’s booking', 'admin', G2, 'confirm lesson, unconfirmed, lesson request'),
        s('hide-instructors', 'Hide instructors who aren’t working that day', 'admin', G2, 'scheduler rows, days off, instructor rows, not working'),
        s('double-booking', 'Who can add a second booking on a taken slot', 'admin', G2, 'waiting list, double booking, double-book, overbook, second booking'),
        s('name-visibility', 'Who sees names on the scheduler', 'admin', G2, 'privacy, names, anonymous, who booked'),
        s('edit-limits', 'How long after it ends a booking can be changed', 'admin', G2, 'edit window, lock, change booking, time limit, edit time limits, edit limits'),
        s('cancellation-fees', 'No-show fee', 'admin', G2, 'no show, did not turn up, missed lesson, cancellation fees', { also: ['accounting'], part: /no-show/i }),
        s('cancellation-fees.late', 'Late cancellation fee', 'admin', G2, 'late cancel, short notice, cancellation fees', { also: ['accounting'], part: /late/i }),
        s('cancellation-fees.who', 'Who can charge a cancellation fee', 'admin', G2, 'who charges, no-show, late cancellation, cancellation fees', { also: ['accounting'], part: false }),
        s('voucher-bookings', 'Voucher flights in the diary', 'admin', G2, 'trial lesson request, confirm date, daily limit, trial lessons per day'),
        s('time-display', 'How flight times are shown', 'admin', G3, 'rounding, block time, airborne, tacho, hobbs, flight times display'),
        s('unairworthy-booking', 'Booking an aircraft with a paperwork problem', 'admin', G3, 'insurance, arc expired, airworthiness, block booking'),
        s('unairworthy-bookout', 'Booking out an aircraft with a paperwork problem', 'admin', G3, 'insurance, arc expired, airworthiness, block book-out'),
        s('pilot-checks-bookout', 'Checking the pilot at book-out', 'admin', G3, 'licence check, medical check, expired licence, expired medical'),
        s('solo-hire-currency', 'Stop solo bookings when a hirer is out of currency', 'admin', G3, 'currency, 28 days, recency, out of check'),
        s('check-types', 'Pre-flight check types', 'admin', G3, 'check a, daily inspection, walk-round, transit, aircraft check types'),
        s('claim-times', 'Who can amend a tracked flight’s times', 'admin', G3, 'amend times, tracker times, wrong times, claim a flight'),
        s('flight-tracks', 'Who can replay a flight’s track', 'admin', G3, 'replay, track, privacy, tracker'),
        s('pre-solo', 'What a student needs before a first solo', 'admin', G3, 'pre-solo, first solo, medical, questionnaire, air law'),
        s('fuel-oil-rules', 'Fuel and oil a pilot pays for', 'ops', G3, 'fuel price, home price, pay back, reimburse limit, avgas price, oil price', { also: ['admin'] }),
        s('new-member-bookings', 'What a new member can book before approval', 'admin', G4, 'unapproved, new member, check flight, first booking'),
        s('payment-method-to-book', 'A member needs a payment method to book', 'admin', G4, 'card on file, direct debit required, no payment method'),
        s('renewals', 'Membership renewals', 'admin', G4, 'renew, renewal, reminder days, auto renew'),
        s('terms', 'Membership terms, passenger terms and privacy policy', 'admin', G4, 'terms, conditions, privacy, gdpr', { also: ['ops'] }),
        s('vat', 'VAT', 'accounting', G5, 'vat, tax, vat number, vat registered, vat rate', { also: ['super_admin'] }),
        s('collection-day', 'How often direct debits are collected', 'accounting', G5, 'collection day, direct debit day, weekly run'),
        s('invoice-prefix', 'Invoice numbers begin with', 'accounting', G5, 'invoice number, prefix, numbering'),
        s('invoice-logo', 'Logo on invoices', 'accounting', G5, 'invoice logo, invoice header, picture on invoices', { also: ['super_admin'] }),
        s('taxi-on-invoices', 'Show taxi time inside the aircraft line', 'accounting', G5, 'taxi, invoice line, taxi time'),
        s('split-taxi', 'Taxi time when one booking is flown as two legs', 'admin', G5, 'split, taxi, parked time'),
        s('card-machine-members', 'Members can pay at the card machine', 'admin', G5, 'terminal, pay at desk, card reader', { also: ['accounting'] }),
        s('fuel-review-amount', 'Tell the admins about a fuel or oil claim above', 'ops', G5, 'fuel claim limit, flag, large receipt', { also: ['accounting', 'admin'] }),
        s('toaviate-fees', 'What ToAviate charges the club', 'accounting', G5, 'platform fee, toaviate fee, charges, cost', { only: 'money', who: 'Accounting staff and club super admins' }),
        s('daily-report', 'The nightly aircraft report', 'ops', G6, 'daily report, morning email, status report, recipients, daily status report, daily report recipients, daily aircraft status', { also: ['admin'] }),
        s('airworthiness-in-reminders', 'Mention aircraft paperwork problems in reminders', 'admin', G6, 'booking reminder, flying tomorrow, insurance'),
        s('send-times', 'When the automatic emails and jobs run', 'admin', G6, 'cron, schedule, timings, overnight, automations', { only: 'super', who: 'Club super admins' }),
        s('club-name', 'Trading name', 'super_admin', G1, 'club name, company name, called'),
        s('club-logo', 'Club logo', 'super_admin', G1, 'logo, picture, branding, crest'),
        s('registered-address', 'Registered address', 'super_admin', G1, 'address, postcode, where we are'),
        s('club-email', 'Club email address', 'super_admin', G1, 'email, contact email, reply to'),
        s('club-website', 'Website', 'super_admin', G1, 'website, web address, url'),
        s('two-step', 'Everyone must use two-step sign-in', 'super_admin', G1, '2fa, two factor, security, passkey, login, sign in'),
        s('two-step-admins', 'Admins must use two-step sign-in', 'super_admin', G1, '2fa, two factor, security, passkey, login, sign in, admins, staff'),
        s('two-step-documents', 'Two-step to open members’ documents', 'super_admin', G1, '2fa, two factor, security, passkey, documents, licence, medical, proof of id, scans, sensitive'),
        s('home-airfield', 'Home airfield', 'super_admin', G1, 'base, home base, where we fly from, icao', { also: ['ops'] }),
        s('conn-stripe', 'Stripe (card payments)', 'super_admin', G7, 'stripe connect, card payments, payouts, bank account', { also: ['accounting'] }),
        s('conn-gocardless', 'GoCardless (direct debit)', 'super_admin', G7, 'direct debit, mandate, bank', { also: ['accounting'] }),
        s('conn-stripe.mode', 'Payment mode: test or live', 'super_admin', G7, 'sandbox, test payments, live payments', { only: 'staff', who: 'ToAviate staff' }),
        s('schedule-display', 'When the TV moves on to tomorrow', 'ops', 'Schedule display (TV)', 'tv, tomorrow, day switch', { on: 'tv' }),
        s('safety-posts', 'Safety post holders', 'safety', 'Safety settings', 'safety manager, accountable manager, cfi, head of training, compliance manager', { on: 'safety-settings', only: 'admin', who: 'Club admins' })
    ];

    /* ── the words people actually use: what is typed → what it means here (home-index.js SAYS, verbatim) ── */
    var SAYS = {
        'dd': 'direct debit', 'd/d': 'direct debit', 'ddr': 'direct debit', 'gocardless': 'direct debit', 'go cardless': 'direct debit', 'mandate': 'direct debit', 'standing order': 'direct debit',
        'trial lesson': 'voucher', 'trial flight': 'voucher', 'trial': 'voucher', 'experience': 'voucher', 'air experience': 'voucher', 'gift': 'voucher', 'gift card': 'voucher', 'taster': 'voucher',
        'plane': 'aircraft', 'planes': 'aircraft', 'aeroplane': 'aircraft', 'aeroplanes': 'aircraft', 'airplane': 'aircraft', 'airframe': 'aircraft',
        'avgas': 'fuel', 'petrol': 'fuel', 'lubricant': 'fuel and oil', 'lubricants': 'fuel and oil',
        'u/s': 'offline', 'grounded': 'offline', 'unserviceable': 'offline',
        'noshow': 'no-show', 'dna': 'no-show', 'no shows': 'no-show',
        't&cs': 'terms', 't&c': 'terms', 'tcs': 'terms', 'tc': 'terms', 'small print': 'terms',
        'tv': 'schedule display', 'telly': 'schedule display', 'screen': 'schedule display',
        'pos': 'shop', 'till': 'shop', 'counter': 'shop',
        'subs': 'membership', 'sub': 'membership', 'subscription': 'membership', 'tier': 'membership type', 'tiers': 'membership type',
        'promo': 'discount code', 'coupon': 'discount code', 'money off': 'discount code',
        'squawk': 'defect', 'snag': 'defect', 'fault': 'defect',
        'incident': 'occurrence', 'accident': 'occurrence', 'near miss': 'hazard',
        'rota': 'instructors week', 'holiday': 'time off', 'leave': 'time off',
        'staff': 'roles', 'permissions': 'roles', 'access': 'roles', 'admins': 'roles',
        'stats': 'statistics', 'numbers': 'statistics', 'kpi': 'statistics',
        'bill': 'invoice', 'bills': 'invoices',
        'pupil': 'student', 'pupils': 'students', 'customer': 'member', 'customers': 'members', 'pilot': 'member', 'pilots': 'members',
        'hours': 'packages', 'block hours': 'packages', 'tacho': 'flight times', 'hobbs': 'flight times',
        'sage': 'export', 'accountant': 'export', 'bookkeeper': 'export',
        'opening times': 'opening hours', 'closing time': 'opening hours'
    };
    var VERBS = ['add', 'new', 'sell', 'take', 'record', 'invite', 'refund', 'void', 'book', 'cancel', 'check', 'give', 'change', 'import', 'export', 'pair', 'print', 'file', 'enter', 'send', 'make', 'connect', 'replace', 'sign', 'mark', 'approve', 'collect', 'triage', 'publish', 'put', 'set', 'run', 'charge', 'answer', 'review'];
    var STOP = { a: 1, an: 1, the: 1, to: 1, of: 1, 'for': 1, my: 1, our: 1, 'in': 1, on: 1, at: 1, and: 1, or: 1, how: 1, 'do': 1, i: 1, can: 1, is: 1, it: 1 };

    /* what the search offers before you type, by role, and the words to try (home-world.js SUGGEST / TRY, without the sample
       world's people and registrations: the club's own first aircraft is added by the search) */
    var SUGGEST = { super: ['a-invite', 'a-check', 'a-role'], manager: ['a-invite', 'a-check', 'a-fuel'], admin: ['a-invite', 'a-addlesson', 'a-emails'], ops: ['a-book', 'a-invite', 'a-fuel'], accounts: ['a-refund', 'a-cash', 'a-export'], safety: ['a-triage', 'a-bulletin', 'a-saction'] };
    var TRY = { super: ['refund', 'no-show fee', 'add aircraft', 'VAT', 'opening hours'], manager: ['refund', 'no-show fee', 'add aircraft', 'opening hours'], admin: ['opening hours', 'no-show fee', 'invite', 'exam'],
        ops: ['take payment', 'trial lesson', 'fuel'], accounts: ['refund', 'dd', 'VAT', 'export'], safety: ['hazard', 'bulletin', 'overdue', 'CAA'] };

    /* ── build the index ── */
    var PAGES = [], BY = {}, SECS = {};
    AREA_ORDER.forEach(function (ak) {
        AREAS[ak].secs.forEach(function (sc) {
            sc.area = ak; SECS[ak + ':' + sc.id] = sc;
            sc.pages.forEach(function (pg) { pg.area = ak; pg.sec = sc.id; pg.secT = sc.t; pg.w = AREAS[ak].t + ' → ' + (sc.pages.length > 1 || sc.t !== pg.t ? sc.t : pg.t); PAGES.push(pg); });
        });
    });
    PAGES.forEach(function (x) { BY[x.id] = x; });
    ACTIONS.forEach(function (x) { var pg = BY[x.on]; x.w = AREAS[x.area].t + ' → ' + (pg ? pg.t : x.on); x.sec = pg ? pg.sec : ''; BY[x.id] = x; });
    SETTINGS.forEach(function (x) { var pg = x.on ? BY[x.on] : null; x.w = pg ? AREAS[pg.area].t + ' → ' + pg.t : 'Settings → ' + x.grp; BY[x.id] = x; });
    var STATIC = [].concat(ACTIONS, PAGES, SETTINGS);
    function words(str) { return String(str || '').toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9£]+/).filter(Boolean); }
    function prep(e) {
        e._kp = String(e.kw || '').split(',').map(function (x) { return words(x).join(' '); }).filter(Boolean);
        e._t = words(e.t); e._k = words(e.kw); e._w = words((e.w || '') + ' ' + (e.grp || '') + ' ' + (e.k === 'who' ? '' : (e.d || '')));
        return e;
    }
    STATIC.forEach(prep);
    var VOCAB = {};
    STATIC.forEach(function (e) { e._t.concat(e._k).forEach(function (w) { if (w.length > 3) { VOCAB[w] = 1; } }); });
    Object.keys(SAYS).forEach(function (k) { words(k).forEach(function (w) { if (w.length > 3) { VOCAB[w] = 1; } }); });

    /* ── who can open an entry ── */
    function holds(you, ar) { return !!you && (!!you.staff || (you.areas || []).indexOf(ar) > -1); }
    function areasOf(e) { return [e.area].concat(e.also || []); }
    /* the Manage Club guard's own rule (js/app.js mcAreaAllowed) on the state an entry opens */
    function stateOk(name, you) {
        if (!name) { return false; }
        var st = $state.get(name);
        if (!st) { return false; }
        if (!MC.test(name)) { return true; }
        if (you && you.staff) { return true; }
        var d = st.data || {};
        if (d.mcArea === 'staff') { return false; }
        var need = [d.mcArea || 'admin'].concat(angular.isArray(d.mcOpen) ? d.mcOpen : []);
        return need.some(function (n) { return n === 'sms_post' ? !!(you && you.sms_post) : n === 'instructor' ? !!(you && you.instructor) : holds(you, n); });
    }
    /* an entry that needs a switch of the club (o.feat) the club has off: it is not offered at all, to anyone, ToAviate staff
       included, and never shown as locked. `you.feats` = the club's switches from the home / search read (McHomeSearch adds
       them); until that read answers, a page that needs a switch counts as off (22 Nov 2026: Imports, E32) */
    function off(e, you) {
        if (!e) { return false; }
        var pg = e.k === 'page' ? e : (e.k === 'act' || e.k === 'set') && e.on ? BY[e.on] : null;
        var need = e.feat || (pg && pg.feat) || null;
        return !!need && !(you && you.feats && you.feats[need]);
    }
    function onlyOk(e, you) {
        if (!e.only) { return true; }
        if (e.only === 'admin') { return holds(you, 'admin'); }
        if (e.only === 'manager') { return !!(you.staff || you.manager || you.super_admin); }   // admins (is_manager) + super admins, not an old Admin-staff grant
        if (e.only === 'money') { return !!(you.staff || you.accounting_staff); }
        if (e.only === 'super') { return !!(you.staff || you.super_admin); }
        if (e.only === 'staff') { return !!you.staff; }
        return false;
    }
    function classicOk(you) { return !!(you.staff || you.manager || you.super_admin); }
    /* where an entry goes: { state, params } or null (nowhere this person can land) */
    function target(e, you, area) {
        if (!e) { return null; }
        if (e.k === 'page') {
            if (e.go && $state.get(e.go[0])) { return { state: e.go[0], params: angular.copy(e.go[1] || {}) }; }
            var cl = e.cl || e.v1;
            return cl && $state.get(cl) && classicOk(you) ? { state: cl, params: {} } : null;
        }
        if (e.k === 'act') {
            var ar = area || areaFor(e, you);
            if (e.alt && e.alt[ar]) { return target(BY[e.alt[ar]], you); }
            if (e.go) { return $state.get(e.go[0]) ? { state: e.go[0], params: angular.copy(e.go[1] || {}) } : null; }
            return target(BY[e.on], you);
        }
        if (e.k === 'set') {
            if (e.on) { return target(BY[e.on], you); }
            return { state: V2 + 'mc_settings', params: { '#': e.id.split('.')[0] } };
        }
        return e.to || null;   // people, aircraft, "look inside", "with …": made with their target
    }
    function can(e, you) {
        if (!e || !you) { return false; }
        if (e.k === 'who') { return !!you.see_people; }
        if (e.k === 'ac') { return !!you.see_aircraft; }
        if (e.k === 'in' || e.k === 'with') { var t0 = e.to; return !!t0 && stateOk(t0.state, you); }
        if (off(e, you)) { return false; }
        if (!onlyOk(e, you)) { return false; }
        if (e.k === 'set' && !e.on && !you.can_settings && !you.staff) { return false; }
        if (!areasOf(e).some(function (x) { return holds(you, x); })) { return false; }
        var t = target(e, you);
        if (!t) { return false; }
        var pg = e.k === 'page' ? e : e.k === 'act' ? BY[e.on] : e.on ? BY[e.on] : null;
        if (pg && pg.cl && t.state === pg.cl) { return classicOk(you); }
        if (e.k === 'page' && e.v1 && t.state === e.v1) { return classicOk(you); }
        return stateOk(t.state, you);
    }
    /* the area an entry is shown under for this person: its own when they hold it, else the first of theirs that lists it
       ("the chrome follows the area you entered": Ops → Take payment stays Ops) */
    function areaFor(e, you) {
        var l = areasOf(e), mine = (you && you.areas) || [];
        for (var i = 0; i < l.length; i++) { if (mine.indexOf(l[i]) > -1) { return l[i]; } }
        return e.area;
    }
    function where(e, you) {
        var ar = areaFor(e, you);
        if (e.alt && e.alt[ar] && BY[e.alt[ar]]) { return AREAS[ar].t + ' → ' + BY[e.alt[ar]].t; }
        if (e.k === 'set' && !e.on) { return e.w; }
        // a page another area lists as a reference ("Packages you sell" under Ops → Packages): name that section, not its home one
        if (e.k === 'page' && e.area !== ar && AREAS[ar]) { var rs = AREAS[ar].secs.filter(function (sc) { return sc.refs.indexOf(e.id) > -1; })[0]; if (rs) { return AREAS[ar].t + ' → ' + rs.t; } }
        return e.w && e.w.indexOf('→') > -1 && e.area !== ar && AREAS[ar] ? e.w.replace(/^[^→]+/, AREAS[ar].t + ' ') : e.w;
    }
    function whoCan(e) {
        if (e.who) { return e.who; }
        if (e.only && WHO_ONLY[e.only]) { return WHO_ONLY[e.only]; }
        var pg = e.k === 'page' ? e : e.k === 'act' ? BY[e.on] : e.on ? BY[e.on] : null;
        if (pg && (pg.cl || (!pg.go && pg.v1))) { return WHO_CLASSIC; }
        // a target state that asks for more than the entry's area (e.g. Invite a member: the Admin area) says so; an ACTION that
        // asks for more than the page it lands on (Add or change a package you sell: Admin, on an Ops page) keeps its own area
        var go = e.k === 'act' && e.go ? e.go[0] : pg && pg.go ? pg.go[0] : null, st = go ? $state.get(go) : null;
        if (st && st.data && st.data.mcArea && WHO_AREA[st.data.mcArea]) {
            var need = [st.data.mcArea].concat(st.data.mcOpen || []), RANK = { ops: 1, accounting: 1, safety: 1, admin: 2, super_admin: 3 };
            if (need.indexOf(e.area) < 0 && !(e.k === 'act' && (RANK[st.data.mcArea] || 0) < (RANK[e.area] || 0))) { return WHO_AREA[st.data.mcArea]; }
        }
        return WHO_AREA[e.area] || 'Club admins';
    }

    /* ── the search (home-index.js search(), on the app's roles) ── */
    function lev(x, y) {
        var m = x.length, n = y.length, d = [], i, j;
        for (i = 0; i <= m; i++) { d[i] = [i]; }
        for (j = 0; j <= n; j++) { d[0][j] = j; }
        for (i = 1; i <= m; i++) { for (j = 1; j <= n; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); } }
        return d[m][n];
    }
    /* a query → tokens; a phrase people say ("trial lesson", "dd") becomes ONE token that also means its plain word */
    function read(q) {
        var raw = String(q || '').toLowerCase().replace(/[’']/g, '').trim(), toks = [], rest = raw.split(/\s+/).filter(Boolean), i = 0;
        while (i < rest.length) {
            var hit = null, n;
            for (n = Math.min(3, rest.length - i); n >= 1 && !hit; n--) {
                var ph = rest.slice(i, i + n).join(' ');
                if (SAYS[ph] && SAYS[ph] !== ph) { hit = { raw: ph, alts: /^[a-z0-9 -]+$/.test(ph) ? [words(ph), words(SAYS[ph])] : [null, words(SAYS[ph])], means: SAYS[ph] }; i += n; }
            }
            if (!hit) {
                var w = words(rest[i]); i++;
                if (!w.length) { continue; }
                if (w.length === 1 && STOP[w[0]] && rest.length > 1) { continue; }
                hit = { raw: w.join(' '), alts: [w] };
            }
            toks.push(hit);
        }
        return toks;
    }
    function has(list, w, exactOnly) {
        var i;
        for (i = 0; i < list.length; i++) { if (list[i] === w) { return 2; } }
        if (exactOnly) { return 0; }
        for (i = 0; i < list.length; i++) { if (list[i].indexOf(w) === 0) { return 1; } }
        return 0;
    }
    /* how well ONE way of saying a token (a list of words) fits an entry: null = not at all */
    function fit(e, ws, short) {
        var sc = 0, inTitle = true;
        for (var i = 0; i < ws.length; i++) {
            var w = ws[i], x = w.length === 1 && !short, t = has(e._t, w, x), k = short ? 0 : has(e._k, w, x), o = short ? 0 : has(e._w, w, x);
            if (t) { sc += t === 2 ? 34 : 28; if (e._t[0] === w || e._t[0].indexOf(w) === 0) { sc += 6; } }
            else if (k) { sc += k === 2 ? 17 : 12; inTitle = false; }
            else if (o) { sc += 5; inTitle = false; }
            else { return null; }
        }
        return { sc: sc, inTitle: inTitle };
    }
    /* opt: { pins, recent, more: {k: 1}, people: [who entries, server order], peopleTotal (the server's count), aircraft: [ac entries], noPartial } */
    function search(q, you, opt) {
        opt = opt || {};
        var toks = read(q), out = { q: q, groups: [], locked: [], dym: null, n: 0, toks: toks, top: 0 };
        if (!toks.length) { return out; }
        var one = toks.length === 1 && toks[0].raw.length === 1, verb = VERBS.indexOf(toks[0].raw) > -1, reg = /^g-?[a-z]{1,4}$/.test(String(q).trim().toLowerCase());
        var said = [toks.map(function (tk) { return (tk.alts[0] || tk.alts[1]).join(' '); }).join(' '), toks.map(function (tk) { return (tk.alts[1] || tk.alts[0]).join(' '); }).join(' ')];
        var big = you.areas && you.areas.length < 4 ? you.areas[0] : null;
        var hits = [];
        var all = STATIC.concat(opt.aircraft || [], opt.people || []);
        all.forEach(function (e) {
            if (off(e, you)) { return; }   // not at this club at all (a club switch is off): never a result, never "locked"
            var total = 0, via = null, lit = [], means = null, i;
            for (i = 0; i < toks.length; i++) {
                var tk = toks[i], best = null, bestAlt = -1;
                for (var j = 0; j < tk.alts.length; j++) {
                    if (!tk.alts[j]) { continue; }
                    var f = fit(e, tk.alts[j], one);
                    if (f && j > 0) { f.sc -= 4; }
                    if (f && (!best || f.sc > best.sc)) { best = f; bestAlt = j; }
                }
                if (!best) {
                    // a person the server found (by e-mail, say) is a match even when the name has none of the words
                    if (e.k === 'who' && e._srv) { total = 28; lit = []; break; }
                    return;
                }
                total += best.sc;
                if (bestAlt > 0) { means = [tk.raw, tk.means]; lit = lit.concat(tk.alts[bestAlt]); }
                else { lit = lit.concat(tk.alts[0]); if (!best.inTitle && !via) { via = 'also called “' + tk.raw + '”'; } }
            }
            if (e.t.toLowerCase() === String(q).trim().toLowerCase()) { total += 40; }
            if (said.some(function (ph) { return e._kp.indexOf(ph) > -1; })) { total += 18; }   // exactly one of the words people use for it
            if (verb && e.k === 'act') { total += 22; }
            if (reg && e.k === 'ac') { total += 60; }
            if (e.k === 'who' || e.k === 'ac') { total += 14; }   // a name typed is nearly always the person or the aircraft
            if (e.k === 'who' && e._rank != null) { total -= e._rank * 0.01; }   // keep the server's best-match order
            if ((opt.pins || []).indexOf(e.id) > -1) { total += 6; }
            if ((opt.recent || []).indexOf(e.id) > -1) { total += 3; }
            total -= Math.min(4, e._t.length) * 0.6;   // of two that fit, the shorter name is the closer one
            if (big && big === e.area) { total += 2; }
            hits.push({ e: e, sc: total, via: via, lit: lit, means: means, locked: !can(e, you) });
        });
        hits.sort(function (x, y) { return y.sc - x.sc || x.e.t.localeCompare(y.e.t); });
        if (hits.length && hits[0].sc >= 40) { var floor = hits[0].sc * 0.3; hits = hits.filter(function (h) { return h.sc >= floor; }); }   // drop the faint echoes of a strong match
        var open = hits.filter(function (h) { return !h.locked; });
        out.locked = hits.filter(function (h) { return h.locked && h.e.k !== 'who' && h.e.k !== 'ac'; }).slice(0, 3);
        var G = { act: 'Actions', page: 'Pages', set: 'Settings', who: 'People', ac: 'Aircraft' }, CAP = { act: 5, page: 4, set: 4, who: 4, ac: 4 }, by = {};
        open.forEach(function (h) { (by[h.e.k] = by[h.e.k] || []).push(h); });
        Object.keys(by).sort(function (x, y) { return by[y][0].sc - by[x][0].sc; }).forEach(function (k) {
            var more = (opt.more || {})[k];
            out.groups.push({ k: k, label: G[k], rows: more ? by[k] : by[k].slice(0, CAP[k]), total: k === 'who' ? Math.max(by[k].length, +opt.peopleTotal || 0) : by[k].length });
        });
        out.n = open.length; out.top = open.length ? open[0].sc : 0;
        // a word people say that means something else here: said ONCE above the results, when most of them came that way
        var viaSyn = open.slice(0, 6).filter(function (h) { return h.means; });
        if (viaSyn.length && viaSyn.length >= Math.min(open.length, 6) / 2) { out.means = viaSyn[0].means; }
        // a person or an aircraft found by name: the things you most often do with them come straight after
        var top = open[0];
        if (top && (top.e.k === 'who' || top.e.k === 'ac') && top.sc >= 28) { out.withTop = top.e; }
        if (!open.length && toks.length > 1 && !opt.noPartial) {   // nothing fits every word: offer what fits the rarest single word
            var bp = null;
            toks.forEach(function (tk) {
                var r1 = search(tk.raw, you, { noPartial: 1, aircraft: opt.aircraft });
                if (r1.n && (!bp || r1.n < bp.n)) { bp = { raw: tk.raw, n: r1.n, rows: [].concat.apply([], r1.groups.map(function (g) { return g.rows; })).sort(function (x, y) { return y.sc - x.sc; }).slice(0, 3) }; }
            });
            out.partial = bp;
        }
        if (!open.length && !out.locked.length && !opt.noPartial) {
            var plain = toks.map(function (tk) { return (tk.alts[0] || tk.alts[1]).join(' '); }).join(' ');
            var fix = toks.map(function (tk) {
                var w = (tk.alts[0] || tk.alts[1]).join(' ');
                if (VOCAB[w] || w.length < 4) { return w; }
                var best = null, bd = 9;
                Object.keys(VOCAB).forEach(function (vv) { if (Math.abs(vv.length - w.length) > 2) { return; } var dd = lev(w, vv); if (dd < bd) { bd = dd; best = vv; } });
                return best && bd <= (w.length > 5 ? 2 : 1) ? best : w;
            }).join(' ');
            if (fix !== plain && search(fix, you, { noPartial: 1 }).n) { out.dym = fix; }
        }
        return out;
    }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    /* mark the typed letters in a title (escaped HTML) */
    function mark(title, lit) {
        if (!lit || !lit.length) { return esc(title); }
        return String(title).split(/(\s+|-)/).map(function (part) {
            var low = part.toLowerCase().replace(/[’']/g, ''), best = '';
            lit.forEach(function (w) { if (w.length > best.length && low.replace(/[^a-z0-9£]/g, '').indexOf(w) === 0) { best = w; } });
            if (!best) { return esc(part); }
            var n = 0, i = 0;
            while (i < part.length && n < best.length) { if (/[a-z0-9£]/i.test(part[i])) { n++; } i++; }
            return '<mark>' + esc(part.slice(0, i)) + '</mark>' + esc(part.slice(i));
        }).join('');
    }

    /* the page (and its section) a state + params belongs to: the page whose params match best, in the area given first */
    function pageOf(stateName, params, area) {
        var best = null, bestSc = -1;
        PAGES.forEach(function (pg) {
            if (pg.states.indexOf(stateName) < 0) { return; }
            var sc = 1, gp = pg.go && pg.go[0] === stateName ? pg.go[1] || {} : {};
            Object.keys(gp).forEach(function (k) { if (k === '#') { return; } if (params && String(params[k]) === String(gp[k])) { sc += 3; } else if (params && params[k] != null && params[k] !== '') { sc -= 2; } else { sc -= 1; } });
            if (area && (pg.area === area || pg.also.indexOf(area) > -1)) { sc += 2; }
            if (sc > bestSc) { bestSc = sc; best = pg; }
        });
        return best;
    }
    function section(area, id) { return SECS[area + ':' + id] || null; }
    /* a section's pages (+ the pages it lists from another area) */
    function secPages(sc) { return sc.pages.concat(sc.refs.map(function (id) { return BY[id]; }).filter(Boolean)); }

    return {
        AREA_ORDER: AREA_ORDER, AREAS: AREAS, ROLES: ROLES, NEED_WORD: NEED_WORD, PAGES: PAGES, ACTIONS: ACTIONS, SETTINGS: SETTINGS, SAYS: SAYS, BY: BY,
        SUGGEST: SUGGEST, TRY: TRY, WHO_AREA: WHO_AREA,
        prep: prep, words: words, can: can, off: off, holds: holds, stateOk: stateOk, target: target, areaFor: areaFor, where: where, whoCan: whoCan,
        search: search, mark: mark, esc: esc, read: read, pageOf: pageOf, section: section, secPages: secPages
    };
}
