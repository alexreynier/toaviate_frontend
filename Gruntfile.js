module.exports = function (grunt) {

    // --env flag: 'development' (default), 'staging', or 'production'
    var env = grunt.option('env') || 'development';
    grunt.log.writeln('>> Building for environment: ' + env);

    grunt.initConfig({
        pkg: grunt.file.readJSON('package.json'),
 
        clean: {

          before: { src: ["dist", '.tmp'] },
          after: { src: ["dist/js/*.js", "!dist/js/*.min.js", "dist/css/*.css", "!dist/css/*.compiled.min.css"] }


        },
 
        // copy: {
        //     main: {
        //         expand: true,
        //         cwd: '/',
        //         src: ['**', '!js/**', '!libs/**', '!**/*.css', '!node_modules/**', '!ocr_trial/**', '!bkup_nodes/**', '!api/**', '!backupanothertime/**', '!temp/**', '!upload/**'],
        //         dest: 'dist/'
        //     }
        // },

        copy: {
          main: {
            files: [
              // includes files within path
              // {expand: true, src: ['**'], dest: 'dest/', filter: 'isFile'},
              //'js/**', 'libs/**',
              // includes files within path and its sub-directories
              {expand: true, src: [ 'views/**', 'js/directives/*.html', 'js/app.js', 'images/**', 'css/**', 'favicon/**', 'index.html', 'libs/img/**', '.htaccess', 'share.php'], dest: 'dist/'},

              // the phone field's number checker: intl-tel-input fetches it by this address after the page has loaded
              // (utilsScript in js/app.js). Without it every phone number is refused (4 Dec 2026).
              {expand: true, src: [ 'libs/js/phone_utils.js'], dest: 'dist/'},

              {expand: true, flatten: true, src: [ 'libs/css/fonts/**'], dest: 'dist/css/fonts'},
              {expand: true, flatten: true, src: [ 'libs/css/webfonts/**'], dest: 'dist/css/webfonts'},
              {expand: true, flatten: true, src: [ 'libs/css/images/**'], dest: 'dist/css/images'},

              // PDF.js library (kept separate from libs bundle, served from /js/ alongside other built assets)
              {expand: true, flatten: true, src: [ 'libs/js/pdf.min.js', 'libs/js/pdf.worker.min.js'], dest: 'dist/js'},


              //'libs/css/images/**', 'libs/css/fonts/**', 'libs/css/webfonts/**'

              // makes all src relative to cwd
              // {expand: true, cwd: 'path/', src: ['**'], dest: 'dest/'},

              // flattens results to a single level
              // {expand: true, flatten: true, src: ['path/**'], dest: 'dest/', filter: 'isFile'},
            ],
          },
        },

        concat: {
            options: {
              stripBanners: true,
              banner: '/*! <%= pkg.name %> - v<%= pkg.version %> - ' +
                '<%= grunt.template.today("yyyy-mm-dd") %> */',
            },
            controllers: {
              src: ['js/controllers/*.js', 'js/v2/core/*.js', 'js/v2/*/*.js'],
              dest: 'dist/js/controllers.js',
            },
            directives: {
              src: ['js/directives/*.js', 'libs/js/angular-timepicker.js', 'libs/js/rangepicker.js', 'libs/js/calendar.js'],
              dest: 'dist/js/directives.js',
            },
            services: {
              src: ['js/services/*.js'],
              dest: 'dist/js/services.js',
            },
            libs: { //
                src: ['libs/js/jquery.min.js', 'libs/js/isotope.js', 'libs/js/angular.min.js', 'libs/js/angular-bootstrap.js', 'libs/js/touch.js', 'libs/js/boostrap.collapse.js', 'libs/js/ui.bootstrap.js', 'libs/js/angular-ui-route.js', 'libs/js/angular-drag-drop.js', 'libs/js/angular-cookies.js', 'libs/js/angular-toggle.js', 'libs/js/angular-edit.js', 'libs/js/typeahead.js', 'libs/js/angular-tags-input.js', 'libs/js/angular-isotope.js', 'libs/js/angular-animate.js', 'libs/js/angular-sanitize.js', 'libs/js/select.js', 'libs/js/datetime.js', 'libs/js/moment.js', 'libs/js/angular-credit-cards.js', 'libs/js/phone.js', 'libs/js/phone2.js', 'libs/js/timepicker.js', 'libs/js/datetimepicker.js', 'libs/js/slider.js', 'libs/js/daterangepicker.min.js', 'libs/js/fullcalendar.js', 'libs/js/gcal.min.js', 'libs/js/scheduler.js', 'libs/js/flow.js', 'libs/js/ng-flow.js', 'libs/js/luxon.js', 'libs/js/qrcode-generator.js', 'libs/js/signature_pad.js', 'libs/js/toaviate-scheduler.js', 'libs/js/toaviate-datepicker.js', 'libs/js/toaviate-display.js'],
                dest: 'dist/js/libs.js'
            },
            css: {
                // IMPORTANT: this list must stay in the SAME ORDER as the <link>
                // tags inside the build:css block in index.html. CSS cascade is
                // order-dependent — a different order here makes the compiled build
                // look different from local. Local is the source of truth for order.
                src: [
                    'libs/css/bootstrap.datetime.css',
                    'libs/css/jquery-ui.min.css',
                    'libs/css/bootstrap.min.css',
                    'libs/css/font-awesome.css',
                    'libs/css/select.css',
                    'libs/css/timepicker.css',
                    'libs/css/bootstrap-datepicker.css',
                    'libs/css/phone.css',
                    'libs/css/toggle.css',
                    'css/styles.css',
                    'css/snazzy-pages.css',
                    // ToAviate design system — shared base + night mode for new / redesigned pages (DESIGN_GUIDELINES.md)
                    'css/ta-base.css',
                    'css/ta-night.css',
                    'css/v2/core.css',
                    'css/v2/home.css',
                    'css/v2/bookings.css',
                    'css/v2/bookin.css',
                    'css/v2/claim.css',
                    'css/v2/aircraft.css',
                    'css/v2/logbook.css',
                    'css/v2/replay.css',
                    'css/v2/training.css',
                    'css/v2/exams.css',
                    'css/v2/invoices.css',
                    'css/v2/memberships.css',
                    'css/v2/documents.css',
                    'css/v2/licences.css',
                    'css/v2/profile.css',
                    'css/v2/security.css',
                    'css/v2/safety.css',
                    'css/v2/bookout.css',
                    'css/v2/switch.css',
                    'css/v2/enquiries.css',
                    'css/v2/enquiries_admin.css',
                    'css/v2/login.css',
                    // ── Instructor Dashboard v2 (mockups-40) — same order as index.html ──
                    'css/v2/instructor.css',
                    'css/v2/debrief.css',
                    'css/v2/instructor-home.css',
                    'css/v2/instructor-schedule.css',
                    'css/v2/instructor-briefings.css',
                    'css/v2/instructor-debriefs.css',
                    'css/v2/instructor-students.css',
                    'css/v2/instructor-questionnaires.css',
                    'css/v2/instructor-signatures.css',
                    'css/v2/instructor-caa-forms.css',
                    'css/v2/instructor-hours.css',
                    'css/v2/instructor-availability.css',
                    'css/v2/find_a_slot.css',
                    // ── Manage Club v2 (19 Nov 2026) — same order as index.html; one commented line per package, add a package's extra CSS beside it ──
                    // mc · foundation · Shared Manage Club pieces
                    'css/v2/mc-core.css',
                    // mc · fleet · Fleet: Aircraft + Maintenance (Ops)
                    'css/v2/mc-fleet.css',
                    // mc · instructors · Instructors (Ops)
                    'css/v2/mc-instructors.css',
                    // mc · members · Members, joining, invite, import, temporary members (Ops)
                    'css/v2/mc-members.css',
                    'css/v2/mc-member-logbook.css',   // final fix 11 · Members › one member › Logbook
                    // mc · memberships_packages · Membership types (Admin)
                    'css/v2/mc-memberships.css',
                    // mc · memberships_packages · Packages (office) + My Account Packages
                    'css/v2/mc-packages.css',
                    // mc · money · Invoices, Payments, Direct debit, Ops Take payment (Accounting)
                    'css/v2/mc-money.css',
                    // mc · accounting · Accounting: the books, export, codes, Xero / QuickBooks
                    'css/v2/mc-accounting.css',
                    // mc · statistics · Club statistics (Accounting; Ops / Admin hours only)
                    'css/v2/mc-statistics.css',
                    // mc · fuel · Fuel and oil (office desk) + the pilot's claims page
                    'css/v2/mc-fuel.css',
                    // mc · vouchers_office · Vouchers (Ops) + Voucher setup, shared voucher pieces
                    'css/v2/mc-vouchers.css',
                    // mc · vouchers_customer · Vouchers: the customer's public pages
                    'css/v2/vouchers-public.css',
                    // mc · airfield · Airfield: club page + public pilot form and tower board
                    'css/v2/mc-airfield.css',
                    // mc · today · Today / Booked out (Ops)
                    'css/v2/mc-today.css',
                    // mc · trackers_tv_docs · Trackers (Ops)
                    'css/v2/mc-trackers.css',
                    // mc · trackers_tv_docs · Schedule display (clubhouse TV) settings, re-framed
                    'css/v2/mc-display.css',
                    // mc · trackers_tv_docs · Club documents (Ops)
                    'css/v2/mc-documents.css',
                    // mc · safety · Safety: the staff side of the SMS (Admin + post holders)
                    'css/v2/mc-safety.css',
                    // mc · flights_shop · Flights (with the split review)
                    'css/v2/mc-flights.css',
                    // mc · flights_shop · The Shop (Ops)
                    'css/v2/mc-shop.css',
                    // mc · rental · Rental items: the list, Who has what (Ops, beside Shop items)
                    'css/v2/mc-rental.css',
                    // mc · courses · Courses, lessons, questionnaires, pilot checks, solo hirers, grades (Admin)
                    'css/v2/mc-courses.css',
                    // mc · prices · Instruction prices: every course's prices and fees (Admin › Courses › Prices; also a course's own card)
                    'css/v2/mc-prices.css',
                    // mc · training_bs · Training hub: records, missing students, exams, imports (Admin)
                    'css/v2/mc-training.css',
                    // mc · training_bs · BookedScheduler sync
                    'css/v2/mc-bs.css',
                    // mc · settings · Settings, opening hours / booking slots, how the club is paid, changed recently (Admin)
                    'css/v2/mc-settings.css',
                    // mc · caa · The v2 UK CAA form page + the public signing page
                    'css/v2/caa-form.css',
                    // mc · home · Manage Club home and search
                    'css/v2/mc-home.css',
                    // ── /Manage Club v2 ──
                    // ── 28 Nov 2026 build (mockups/v2-build/b28/CONTRACT.md §7.3-2; the same order as index.html) ──
                    // b28 · solo · the shared first-solo readiness drawing (prs-)
                    'css/v2/presolo.css',
                    // b28 · qreview · the questionnaire review + "Before this lesson" (qrv-)
                    'css/v2/questionnaire-review.css',
                    // b28 · brief · the brief into the book-out (bfl-)
                    'css/v2/brief-flow.css',
                    // b28 · examiner · the examiner's own page and sign-in (exm-)
                    'css/v2/examiner.css',
                    // ── /28 Nov 2026 build ──
                    'libs/css/slider.css',
                    'css/calendar.css',
                    'css/instructor-schedule.css',
                    'css/slot-search.css',
                    'css/voucher-booking.css',
                    'css/schedule-display.css',
                    'css/display-pairing.css',
                    // Schedule display (clubhouse TV) v2: the TV + pairing pages (same place as in index.html)
                    'css/schedule-display-v2.css',
                    'css/voucher-widget.css',
                    'css/flight-edit.css',
                    'css/flight-merge.css',
                    'css/flight-needs-review.css',
                    'css/manual-flight.css',
                    'css/cancel-claim.css',
                    'css/defect-media.css',
                    'css/defect-report.css',
                    'css/experience-form.css',
                    'css/instructor-qualifications.css',
                    'css/booking-preferences.css',
                    'css/bs-sync.css',
                    'css/member-requests.css',
                    'css/airfield-bookout.css',
                    'css/airfield-hub.css',
                    'css/club-stats.css',
                    'css/cron-status.css',
                    'css/accounting-export.css',
                    'css/fox-tracker.css',
                    'css/tracker-plane.css',
                    'css/plane-form.css',
                    'css/booking-audit-trail.css',
                    'css/bookings-calendar.css',
                    'css/logbook-hours-correction.css',
                    'css/logbook-export.css',
                    'css/flight-replay.css',
                    'css/track-reconciliation.css',
                    'css/book-in-split.css',
                    'css/fox-track-tools.css',
                    'css/suspect-splits.css',
                    'css/instructed-hours.css',
                    'css/my-schedule.css',
                    'css/daily-aircraft-status.css',
                    'css/club-automations.css',
                    'css/maintenance-org.css',
                    'css/sms.css',
                    'css/trackers.css',
                    'css/gcl-monitor.css',
                    'css/aircraft-registry.css',
                    'css/reminders.css',
                    'css/solo-checks.css',
                    'css/payment-mode.css',
                    'css/logbook.css',
                    'css/course-content.css',
                    'css/exam-sales.css',
                    'css/tpc-import.css',
                    'css/flight-weather.css',
                    'css/airfield-admin.css',
                    'css/student-records.css',
                    'css/debrief.css',
                    'css/flight-times.css',
                    'css/email-log.css',
                    'css/courses.css',
                    'css/membership-payments.css',
                    'css/payment-methods.css',
                    'css/missing-students.css',
                    'css/records-to-file.css',
                    'css/bookout.css',
                    'css/booked-out.css',
                    'css/student-snapshot.css',
                    'css/snazzy-pager.css',
                    'css/platform-keys.css',
                    'css/security.css',
                    'css/step-up.css',
                    'css/account-emails.css',
                    'css/email-confirm.css',
                    'css/admin-email-recovery.css',
                    'css/account.css',
                    'css/endorsements.css',
                    'css/address-lookup.css',
                    'css/caa-forms.css',
                    'css/default-courses.css',
                    // After trackers.css: overrides .trk-tab for the manage_club hub tab bars.
                    'css/manage-club-hubs.css',
                    'css/busy-guard.css',
                    'libs/css/scheduler.css',
                    // Scheduler v2: the two libraries, then the page chrome on top (same order as index.html).
                    'libs/css/toaviate-scheduler.css',
                    'libs/css/toaviate-datepicker.css',
                    // Schedule display v2: the renderer library (after the scheduler's two, as in index.html)
                    'libs/css/toaviate-display.css',
                    'css/scheduler-v2.css',
                    'css/booking-form.css',
                    'css/currency-ack.css',
                    'css/club-opening-hours.css',
                    'css/cancellation-fees.css',
                    'css/reallocate-aircraft.css',
                    'css/schedule-display-settings.css',
                    'css/member-import.css',
                    'css/bookout-presolo.css'
                    // NOTE: css/accordion.css is deliberately NOT bundled. It is a
                    // leftover standalone-page stylesheet that carries a GLOBAL
                    // `body { padding: 24px }` rule. It isn't linked in index.html
                    // (so dev never loads it), but when it was concatenated LAST here
                    // its body rule overrode styles.css's `body { padding: 50px 0 }`
                    // in the prod bundle only — dropping the 50px top padding that
                    // clears the fixed #main_header2, so every page sat too high on
                    // built/v1 while dev looked correct. Nothing uses its
                    // `.accordionpay` classes. Leave it unbundled so prod matches dev.
                ],
                dest: 'dist/css/compiled.css'
            }
        },

        // ngAnnotate: {
        //     options: {
        //         singleQuotes: true
        //     },
        //     app: {
        //         files: {
        //             'dist/directives.ann.js': ['dist/directives.js'],
        //             'dist/controllers.ann.js': ['dist/controllers.js'],
        //             'dist/services.ann.js': ['dist/services.js']
        //         }
        //     }
        // },
        babel: { 
            options: { sourceMap: true, presets: ["@babel/preset-env"], plugins: ['angularjs-annotate'] },
            dist: {
                files: {
                    'dist/js/app.ann.js': 'dist/js/app.js',
                    'dist/js/directives.ann.js': 'dist/js/directives.js',
                    'dist/js/controllers.ann.js': 'dist/js/controllers.js',
                    'dist/js/services.ann.js': 'dist/js/services.js'
                }
            }
        },
 
        rev: {
            files: {
                src: ['dist/**/*.{js,css}', '!dist/js/shims/**', '!dist/js/pdf.min.js', '!dist/js/pdf.worker.min.js'],
                filter: function(filepath) {
                    return filepath.indexOf('pdf.min.js') === -1 && filepath.indexOf('pdf.worker.min.js') === -1;
                }
            }
        },
 
        useminPrepare: {
            html: '/index.html'
        },
 
        usemin: {
            html: ['dist/index.html']
        },

        cssmin: {
          options: {
            mergeIntoShorthands: false,
            roundingPrecision: -1
          },
          target: {
            files: {
              'dist/css/compiled.min.css': ['dist/css/compiled.css']
            }
          }
        },
        'string-replace': {
            envConfig: {
                files: {
                    'dist/js/services.js': 'dist/js/services.js'
                },
                options: {
                    replacements: [{
                        pattern: /var environment = '[^']*';/,
                        replacement: "var environment = '" + env + "';"
                    }]
                }
            },
            pdfPaths: {
                files: {
                    'dist/index.html': 'dist/index.html'
                },
                options: {
                    replacements: [{
                        pattern: 'libs/js/pdf.min.js',
                        replacement: 'js/pdf.min.js'
                    }]
                }
            }
        },

        uglify: {
            options: {
                report: 'min',
                mangle: true,
                compress: {
                    drop_console: true  // Strips all console.* calls from production builds
                }
            },
            my_target: {
                files: {
                    'dist/js/libs.min.js': ['dist/js/libs.js'],
                    'dist/js/app.min.js': ['dist/js/app.ann.js'],
                    'dist/js/controllers.min.js': ['dist/js/controllers.ann.js'],
                    'dist/js/services.min.js': ['dist/js/services.ann.js'],
                    'dist/js/directives.min.js': ['dist/js/directives.ann.js']
                }
            }
        }
    });
 
    grunt.loadNpmTasks('grunt-contrib-clean');
    grunt.loadNpmTasks('grunt-contrib-copy');
    grunt.loadNpmTasks('grunt-contrib-concat');
    grunt.loadNpmTasks('grunt-contrib-cssmin');
    grunt.loadNpmTasks('grunt-contrib-uglify');
    grunt.loadNpmTasks('grunt-rev');
    grunt.loadNpmTasks('grunt-usemin');
    grunt.loadNpmTasks('grunt-babel');
    grunt.loadNpmTasks('grunt-string-replace');



    // Tell Grunt what to do when we type "grunt" into the terminal --> 
    grunt.registerTask('default', [
        'clean:before', 'copy', 'useminPrepare', 'concat', 'string-replace:envConfig', 'babel', 'cssmin', 'uglify', 'rev', 'usemin', 'string-replace:pdfPaths', 'clean:after'
    ]);

    // Convenience aliases:
    //   grunt staging    -->  grunt --env=staging
    //   grunt production -->  grunt --env=production
    grunt.registerTask('staging', 'Build for staging', function () {
        grunt.option('env', 'staging');
        grunt.config.set('string-replace.envConfig.options.replacements', [{
            pattern: /var environment = '[^']*';/,
            replacement: "var environment = 'staging';"
        }]);
        grunt.task.run('default');
    });

    grunt.registerTask('production', 'Build for production', function () {
        grunt.option('env', 'production');
        grunt.config.set('string-replace.envConfig.options.replacements', [{
            pattern: /var environment = '[^']*';/,
            replacement: "var environment = 'production';"
        }]);
        grunt.task.run('default');
    });
};