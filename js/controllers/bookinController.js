 app.controller('BookinController', BookinController);

    BookinController.$inject = ['$sce', 'UserService', 'MemberService', 'FoxService', 'InstructorService', 'MembershipService', 'HolidayService', '$rootScope', '$location', '$scope', '$state', '$stateParams', '$uibModal', '$log', '$window', '$compile', '$interval', '$timeout', 'uiCalendarConfig', 'BookingService', 'LicenceService', 'BookoutService', '$filter', 'PlaneService', 'InstructorCharges', 'PaymentService', 'InvoicesService', 'PackageService', 'CourseService', '$anchorScroll', 'smoothScroll', 'EnvConfig', 'ToastService', 'DefectMediaService', 'FoxTrackService'];
    function BookinController($sce, UserService, MemberService, FoxService, InstructorService, MembershipService, HolidayService, $rootScope, $location, $scope, $state, $stateParams, $uibModal, $log, $window, $compile, $interval, $timeout, uiCalendarConfig, BookingService, LicenceService, BookoutService, $filter, PlaneService, InstructorCharges, PaymentService, InvoicesService, PackageService, CourseService, $anchorScroll, smoothScroll, EnvConfig, ToastService, DefectMediaService, FoxTrackService) {
        
        var vm = this;

        vm.user = $rootScope.globals.currentUser;
        vm.user_id = vm.user.id;

        //this club ID needs to reflect the club that has been selected....
        vm.club_id = 0;
        vm.booking = {};

        //base location to sort the airfields below
        vm.wgs_n = "51.51";
        vm.wgs_e = "0.12";

        vm.split_flight = 0;
        vm.show_takeoff_landing_times = false;

        vm.change_booking = {};
        vm.show_change_plane = false;
        //we need to get the booking ID to pull as much data as we can!

        vm.bookout = {
            start: true,
            passengers: [],
            pic: {
                id: vm.user_id
            },
            plane: {}
        };

        vm.this_pls_id_raw = 0;

        // PUT plane_log_sheets/booking_in refusals that come back before anything is
        // saved (BACKEND_BOOKOUT_PILOT_CHECKS_GUIDE.md §16.2) → toast title. FORBIDDEN is a
        // writeGuard HANDLED code, so this page must say it.
        var BOOK_IN_REFUSALS = {
            FORBIDDEN: 'Not Allowed',
            ALREADY_BOOKED_IN: 'Already Booked In',
            NOT_OPEN: 'Flight Not Open',
            NOT_FOUND: 'Flight Not Found',
            INVALID_TIMES: 'Check the Times',
            SPLIT_SAVE_FAILED: 'Split Not Saved',
            // the tracker flight picked is already booked in on someone's flight
            // (BACKEND_FOX_CLAIM_ACCESS_GUIDE.md §7) — a writeGuard HANDLED code too
            ALREADY_CLAIMED: 'Already Claimed'
        };

        // instructor_charges reads (club / course): the rates, or [] when refused (§16.5)
        function charges_of(data){
            if(data && data.error === 'FORBIDDEN'){
                ToastService.warning('Tuition Rates Not Loaded', (typeof data.message === 'string' && data.message) || "You can't see this club's tuition rates.");
            }
            return (data && angular.isArray(data.items)) ? data.items : [];
        }

        vm.instructors = [];
        vm.pics = [];
        vm.instructor_charges = [];
        vm.club_courses = [];      

        vm.can_authorise = false;

        vm.dateFormat = 'date:HH:mm \'on\' dd/MM/yyyy';
        var setting_new_member;

        vm.flight_times_complete = false;
        vm.calculated_invoice = false;

        vm.show_loading = true;

        vm.reported_defects = [];

        vm.scroll = true;

        vm.previous_invoice;

        vm.defect_severity;
        vm.defect_severities = [
            { title: "No Fly Item - Ground the plane"},
            { title: "Flyable - needs to be checked at next maintenance"},
            { title: "Not urgent - but needs noting"},
            { title: "Unsure of severity"}
        ];  


        // ── Defect report panel state ──
        vm.showDefectPanel = false;
        vm.defectPanelRegistration = '';

        vm.openDefectPanel = function () {
            vm.defectPanelRegistration = vm.bookout.registration;
            vm.showDefectPanel = true;
        };

        vm.closeDefectPanel = function () {
            vm.showDefectPanel = false;
        };

        vm.submitDefect = function (defectData, pendingFiles) {
            var obj = {
                club_id:  vm.bookout.club_id,
                user_id:  vm.bookout.user_id,
                plane_id: vm.bookout.plane_id,
                defect:   defectData.defect,
                severity: defectData.severity,
                status:   'open'
            };

            PlaneService.AddDefect(obj)
                .then(function (data) {
                    data.item.can_delete = true;
                    vm.reported_defects.push(data.item);
                    ToastService.success('Defect Reported', 'The defect has been submitted.');

                    if (pendingFiles && pendingFiles.length > 0) {
                        pendingFiles.forEach(function (file, idx) {
                            DefectMediaService.UploadAndAttach(file, data.item.id, vm.bookout.club_id, idx, vm.user.id)
                                .then(function (mediaResult) {
                                    if (mediaResult && mediaResult.success) {
                                        data.item.media_count = (data.item.media_count || 0) + 1;
                                    }
                                });
                        });
                    }

                    vm.showDefectPanel = false;
                    vm.defect = '';
                    vm.defect_severity = '';
                });
        };


        vm.claim_a_flight = [];
        vm.claimed_flight = {};
        vm.auto_claim = 0;
        vm.ignore_next_tuition_change = false;

        vm.get_currency = function(iso_code){


           return $.grep(vm.currencies, function(e){ 
                        return e.iso_code == iso_code; 
                    })[0];

        }

        $scope.get_airfields = function(name){

            if(name.length > 2 && name.length < 5){

                 BookoutService.GetAirfieldsByCode(name)
                .then(function (data) {
                    //console.log(data);
                    if(data.success){
                        //use GB airfields first...
                        vm.airfields = data.airfields;
                       
                         if(vm.airfields.length == 0){
                            //console.log("SETTINGS HERE");
                               vm.airfields = [
                                    {
                                        id:0,
                                        title: "NOT LISTED : "+ name,
                                        code: "ZZZZ",
                                        wgs_n: "0",
                                        wgs_e: "0"
                                    }];
                        }

                    } else {


                        //console.log("WOOOPSIES...");
                        //this should be very very rare...
                    }

                });


            }

            if(name.length > 4){
                var code = name.replace(/\s/g, "_");
                BookoutService.GetAirfields(code)
                .then(function (data) {
                    //console.log(data);
                    if(data.success){
                        //use GB airfields first...
                        vm.airfields = data.airfields;


                        if(vm.airfields.length == 0){
                            //console.log("SETTINGS HERE");
                               vm.airfields = [
                                    {
                                        id:0,
                                        title: "NOT LISTED : "+ name,
                                        code: "ZZZZ",
                                        wgs_n: "0",
                                        wgs_e: "0"
                                    }];
                        }

                    } else {
                        //console.log("WOOOPSIES...");
                        //this should be very very rare...
                    }

                });

            }
        }
        vm.original_bookout = {};
        $scope.reset_claim_my_flight = function(){
            //console.log("RESET CLAIM");
            vm.bookout = vm.original_bookout;
            vm.different_date_warning = false; 
            vm.claimed_flight = {};
            vm.calculate_invoice_for_flight();
            vm.flight_times_complete = false;
        }

        vm.different_date_warning = false;
        vm.has_used_claimed_flight = false;


        var iconBank = '<svg viewBox="0 0 24 24"><path d="M3 10h18M4 10V8l8-5 8 5v2M5 10v8M9 10v8M15 10v8M19 10v8M3 18h18M2 20h20" fill="none" stroke="#4f46e5" stroke-width="1.6"/></svg>';
        var iconCard = '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2" ry="2" fill="none" stroke="#4f46e5" stroke-width="1.6"/><path d="M2 9h20M6 14h6" stroke="#4f46e5" stroke-width="1.6"/></svg>';
        var iconNew  = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#4f46e5" stroke-width="1.6"/><path d="M12 8v8M8 12h8" stroke="#4f46e5" stroke-width="1.6"/></svg>';
        var iconTerm = '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="14" rx="2" fill="none" stroke="#4f46e5" stroke-width="1.6"/><rect x="8" y="5" width="8" height="3" fill="none" stroke="#4f46e5" stroke-width="1.6"/><rect x="9" y="10" width="6" height="3" fill="none" stroke="#4f46e5" stroke-width="1.6"/></svg>';
        
        //direct-debit, saved-card, new-card, card-machine
        // ── Is this completion an instructor finishing an INSTRUCTIONAL flight? ──
        // True when the logged-in user is the instructor on a flight that has a
        // student (PUT). Works for BOTH book-in (instructor_id/pic_id loaded from
        // the booking) AND claim (where the instructor ticks "instructional" and
        // selects a student — update_put() then sets instructor_id/pic_id/put_id).
        // Used by both routing gates (donConfirm + after_success_bookin) so they
        // always agree and an instructional claim reliably reaches the student
        // record/debrief screen, matching the book-in flow.
        vm.is_instructional_completion = function(){
            var hasStudent = (vm.bookout.put_id > 0) ||
                             (vm.bookout.put && vm.bookout.put.user_id > 0) ||
                             vm.this_claim_was_instructional;
            // the PIC counts as "the instructor" only when the PIC IS an instructor: on an authorised student solo the
            // student is PIC and was sent to the instructor's debrief ("Load Failed") — owner 9 Nov
            var userIsInstructor = (vm.bookout.instructor_id > 0 && vm.user.id == vm.bookout.instructor_id) ||
                                   (vm.picIsInstructor() && ((vm.bookout.pic_id > 0 && vm.user.id == vm.bookout.pic_id) ||
                                   (vm.bookout.pic && vm.bookout.pic.user_id > 0 && vm.user.id == vm.bookout.pic.user_id)));
            return !!(hasStudent && userIsInstructor);
        };

        vm.donConfirm = function(methodLabel, paymentIntent){
            console.log("confirmation is called", methodLabel);
            console.log("paymentIntent", paymentIntent);
            //alert('Parent received D confirmation: ' + methodLabel);
            //vm.book_in_flight(methodLabel, paymentIntent);

            var where_to = "home";

            if(vm.user.id !== vm.bookout.payer_id && (vm.user.id == vm.bookout.pic_id || vm.user.id == vm.bookout.instructor_id)){
                //person booking in is the instructor - lets go to debrief:
                where_to = "debrief";
            } else if(vm.is_instructional_completion()){
                // Instructor completing an instructional flight (e.g. claimed) —
                // route to the student record/debrief even if the scalar payer/pic
                // ids didn't line up above.
                where_to = "debrief";
            } else if(vm.split_flight_confirmation == 1){
               // where_to = "split"; - i dont think we get here
            }

            // else if(vm.can_authorise){
            //    card-machine option?
            //}


            //where_to : home, next, split, debrief

            vm.book_in_flight(where_to, methodLabel, paymentIntent);
        };


        vm.default_payment = 'direct-debit';

        vm.methods = [
            { id: 'direct-debit', title: 'Direct Debit', subtitle: 'Use your BACS mandate', type: 'direct-debit', iconSvg: $sce.trustAsHtml(iconBank), visible: true },
            { id: 'saved-card',   title: 'Saved card',   subtitle: 'Use a card on file',    type: 'saved-card',  iconSvg: $sce.trustAsHtml(iconCard), visible: true },
            { id: 'new-card',     title: 'New card',     subtitle: 'Add a new debit/credit card', type: 'new-card', iconSvg: $sce.trustAsHtml(iconNew), visible: true },
            { id: 'card-machine', title: 'Card Machine', subtitle: 'Pay in person',          type: 'card-machine', iconSvg: $sce.trustAsHtml(iconTerm), visible: true }
          ];

          // vm.expandedId = 'direct-debit';
          // vm.selectedId = 'direct-debit';
          vm.savedCards = [
         
          ];

        
        $scope.claim_my_flight = function(force = false){
            // console.log("CLAIM MY FLGIHT PLEASE!!");
            // console.log("CAIMING", vm.claimed_flight);

            if(vm.bookout.flight_date !== vm.claimed_flight.flight_date && force === false){
                ToastService.warning('Date Mismatch', 'The bookout date and the flight you are claiming do not match - are you absolutely sure that this is your flight?');
                vm.different_date_warning = true;
                return false;
            }

            // Preserve the current person / instructional state before overriding flight details
            var preserved_pic = vm.bookout.pic;
            var preserved_pic_id = vm.bookout.pic_id;
            var preserved_put = vm.bookout.put;
            var preserved_put_id = vm.bookout.put_id;
            var preserved_instructor = vm.bookout.instructor;
            var preserved_instructor_id = vm.bookout.instructor_id;
            var preserved_payer_id = vm.bookout.payer_id;
            var preserved_user_id = vm.bookout.user_id;
            var preserved_instructional = vm.this_claim_was_instructional;
            var preserved_supervised_solo = vm.this_was_supervised_solo;
            var preserved_course = vm.bookout.course;
            var preserved_course_id = vm.bookout.course_id;
            var preserved_tuition_required = vm.bookout.tuition_required;
            var preserved_tuition_id = vm.bookout.tuition_id;
            var preserved_tuition_charges = vm.bookout.tuition_charges;
            var preserved_authorised_solo = vm.bookout.authorised_solo;

            vm.this_pls_id_raw = Object.assign({}, vm.bookout);
            console.log("vm.this_pls_id_raw", vm.this_pls_id_raw);

            vm.has_used_claimed_flight = true;

            // Override flight details only
            vm.bookout.from_airfield = vm.claimed_flight.from_airport;
            vm.bookout.to_airfield = vm.claimed_flight.to_airport;

            if(vm.claimed_flight.from_airport.id == vm.claimed_flight.to_airport.id){
                if(vm.claimed_flight.touch_and_go > 2){
                    // circuits 3?
                    var selected_detail_type = vm.flight_types.find(item => item.id === 3);
                    vm.bookout.flight_type = selected_detail_type;
                } else {
                    //local flight? 1 
                    var selected_detail_type = vm.flight_types.find(item => item.id === 1);
                    vm.bookout.flight_type = selected_detail_type;
                }

            } else {
                var selected_detail_type = vm.flight_types.find(item => item.id === 2);
                vm.bookout.flight_type = selected_detail_type;
            }
            
            vm.bookout.flight_date = vm.claimed_flight.flight_date;

            vm.bookout.brakes_off_rounded =  vm.claimed_flight.brakes_off_rounded;
            vm.bookout.brakes_on_rounded = vm.claimed_flight.brakes_on_rounded;

            vm.bookout.brakes_off = {time: vm.claimed_flight.brakes_off};
            vm.bookout.brakes_on = {time: vm.claimed_flight.brakes_on};

            vm.bookout.touch_and_go = vm.claimed_flight.touch_and_go;
            vm.bookout.landings = vm.claimed_flight.full_stop_landings;
            
            vm.bookout.stops = vm.claimed_flight.stops;
            vm.bookout.track_counts_source = vm.claimed_flight.track_counts_source || null;
            vm.bookout.tng = vm.claimed_flight.touch_and_go;
            prefill_counts_from_track(vm.claimed_flight.id);
            vm.split_choices = [];
            vm.split_flight_time = null;
            reset_split_phantom();

            vm.bookout.fox_log_id = vm.claimed_flight.fox_log_id;
            vm.bookout.fox_claimed = 1;

            vm.bookout.takeoff_time = vm.claimed_flight.takeoff_time;
            vm.bookout.landing_time = vm.claimed_flight.landing_time;


            vm.bookout.takeoff_rounded = vm.claimed_flight.takeoff_rounded;
            vm.bookout.landing_rounded = vm.claimed_flight.landing_rounded;
            //console.log("TAKEOFF TIME HERE : ", vm.bookout.takeoff_time);

            //THIS IS THE KEY HERE delete this one once selected / complete
            vm.bookout.claimed_fox_plane_log_sheet_id = vm.claimed_flight.id;

            // Carry over TPC flight time from the claimed flight
            if(vm.claimed_flight.tpc_flight_time && vm.claimed_flight.tpc_flight_time > 0){
                vm.bookout.tpc_flight_time = vm.claimed_flight.tpc_flight_time;
            }
            if(vm.claimed_flight.tpc_brakes_off){
                vm.bookout.tpc_brakes_off = vm.claimed_flight.tpc_brakes_off;
            }
            if(vm.claimed_flight.tpc_brakes_on){
                vm.bookout.tpc_brakes_on = vm.claimed_flight.tpc_brakes_on;
            }

            //set the important bits for the invoice now
            vm.flight_units.brakes_to_brakes = vm.claimed_flight.brakes_time;
            vm.flight_units.airborne_times = vm.claimed_flight.airborne_time;
            vm.flight_units.flight_time = vm.claimed_flight.flight_time;
            vm.flight_units.brakes_times_rounded = vm.bookout.brakes_times_rounded;

            // Restore the preserved person / instructional state
            vm.bookout.pic = preserved_pic;
            vm.bookout.pic_id = preserved_pic_id;
            vm.bookout.put = preserved_put;
            vm.bookout.put_id = preserved_put_id;
            vm.bookout.instructor = preserved_instructor;
            vm.bookout.instructor_id = preserved_instructor_id;
            vm.bookout.payer_id = preserved_payer_id;
            vm.bookout.user_id = preserved_user_id;
            vm.this_claim_was_instructional = preserved_instructional;
            vm.this_was_supervised_solo = preserved_supervised_solo;
            vm.bookout.course = preserved_course;
            vm.bookout.course_id = preserved_course_id;
            vm.bookout.tuition_required = preserved_tuition_required;
            vm.bookout.tuition_id = preserved_tuition_id;
            vm.bookout.tuition_charges = preserved_tuition_charges;
            vm.bookout.authorised_solo = preserved_authorised_solo;
            
            //calculate the invoice yay
            vm.calculate_invoice_for_flight();
            vm.flight_times_complete = true;

            if(vm.bookout.plane_charges.charge_type == "tacho" || vm.bookout.plane_charges.charge_type == "hobbs"){
                //alert("Charges are based on tacho - please enter the final tacho number!");
                //scroll to the the correct bit?
            }

            console.log("BOOKING : ", vm.bookout.booking_id);
            console.log("PLS ID : ", vm.bookout.id);
        }


        $scope.update_pic = function(){
            // //console.log("--> ", vm.user.id);
            // //console.log("--> ", vm.bookout.instructor_id);
            // //console.log("--> ", vm.bookout.pic.user_id);

            // if(vm.bookout.pic.user_id == vm.bookout.user_id){
            //     //user is P1
            //     var selected_pic = vm.pics.find(item => item.user_id === vm.bookout.pic.user_id);
            //     vm.bookout.pic = selected_pic;
            //     vm.bookout.pic_id = vm.bookout.pic.user_id;
            // }

            // if(vm.bookout.pic.user_id == vm.bookout.instructor_id){
            //     //instructor is P1
            //     var selected_put = vm.pics.find(item => item.user_id === vm.bookout.user_id);
            //     vm.bookout.put = selected_put;
            // }

            var selected_pic = vm.pics.find(item => item.user_id === vm.bookout.pic.user_id);
            vm.bookout.pic = selected_pic;
            vm.bookout.pic_id = vm.bookout.pic.user_id;
            // console.log("INSTRUCTION;:", vm.this_claim_was_instructional);

            if(!vm.this_claim_was_instructional || vm.this_claim_was_instructional == false){
                // console.log("yagh");
                PackageService.GetPackagesByUserId(vm.bookout.pic_id)
                .then(function (data) {
                // IF IT HAS A PACKAGE ID --> THEN WE NEED TO CHECK IT PUT THE CORRECT PAYMENT INFORMATION THERE
                    //console.log("BOOKOUT PACKAGE", data);
                    //console.log("BOOKOUT PACKAGE", data.packages);
                    vm.packages = data.items;

                    PlaneService.GetUpdatedCharges(vm.bookout.club_id, vm.bookout.plane_id, vm.bookout.pic_id)
                    .then(function (data) {
                            ////console.log("data is : ", data);
                            // a refusal (FORBIDDEN, §15) keeps the charges already on the form
                            if(data && data.plane_charges){
                                vm.bookout.plane_charges = data.plane_charges;
                            } else {
                                ToastService.warning('Charges not updated', (data && data.message) || 'The charges for this pilot could not be loaded.');
                            }


                            vm.bookout.put_id = 0;
                            vm.bookout.put = {};
                            vm.bookout.instructor_id = 0;
                            if(vm.bookout.pic_id > 0){
                                vm.bookout.payer_id = vm.bookout.pic_id;
                            } else if(vm.bookout.user_id > 0) {
                                vm.bookout.payer_id = vm.bookout.user_id;
                            } else {
                                //alert("It appears that no payer ID has been set yet.");
                            }


                            vm.calculate_invoice_for_flight();
                            // console.log("calc?");
                    });

                });


                

            } else {
                console.log("before change - this was instructional");
                if(vm.bookout.pic.instructor == 1){

                } else {
                    // Student picked as PIC on an instructional flight → authorised solo
                    enter_student_solo_mode();
                    vm.calculate_invoice_for_flight();
                }
               
            }
            
            vm.complete_flight = false;

            if(vm.bookout.pic.user_id == vm.user.id){
                vm.can_authorise = false;
            }

            if(!vm.bookout.booking || vm.bookout.booking.user_id == 0 || vm.bookout.user_id == 0){
                vm.bookout.user_id = vm.bookout.pic.user_id;
            }


            if(vm.bookout.put_id == 0 && vm.bookout.instructor_id == 0){
                // console.log("TRYING HERE ==> ", vm.bookout.pic_id);
                // console.log("TRYING TWO ==> ", vm.bookout.payer_id);
                vm.bookout.payer_id = vm.bookout.pic_id;
                // console.log("TRYING THREE ==> ", vm.bookout.payer_id);
            } else {
                // console.log("TRYING PUT ID ==> ", vm.bookout.put_id);
                // console.log("INSTRUCTOR ID ==> ", vm.bookout.instructor_id);

            }

             if(vm.bookout.payer_id == 0){
                // console.log("PAYER ID = 0");
                //vm.bookout.payer_id = vm.bookout.pic_id;
            }




            if(vm.complete_flight){
                vm.complete_this_flight();
            }

            // if(vm.bookout.pic.user_id == vm.user.id && vm.bookout.instructor_id > 0){
            //     //console.log("okay... so you want the instructor to be put? interesting...");
            //     //adheres to booking

            // } else if(vm.bookout.instructor_id > 0 && vm.bookout.pic.user_id == vm.bookout.instructor_id) {
            //     //console.log("okay so you now have your booked instructor as the PIC again - nice");
            //     //adheres to booking

            // } else {
            //     //console.log("you've change instructor? what happened?");
            //     //availability has been checked hence we're OK

            // }


        }

        $scope.update_put = function(){
            // //console.log("--> ", vm.user.id);
            // //console.log("--> ", vm.bookout.instructor_id);
            // //console.log("--> ", vm.bookout.pic.user_id);
            if(vm.bookout.put.user_id == vm.bookout.pic.user_id){
                ToastService.warning('Selection Error', 'Please select a different PIC to the PUT');
                vm.bookout.put = {};
                return false;
            }

            vm.complete_flight = false;
            
            var selected_put = vm.pics.find(item => item.user_id === vm.bookout.put.user_id);
            vm.bookout.put = selected_put;

            vm.bookout.put_id = selected_put.user_id;


            if(vm.bookout.put_id > 0){
                vm.bookout.instructor_id = vm.bookout.pic_id;

                vm.bookout.instructor = vm.bookout.pic;

                console.log("FI: ", vm.bookout.instructor);
                console.log("instructor_id: ", vm.bookout.instructor_id);

                $scope.update_pic();

            }



            PackageService.GetPackagesByUserId(vm.bookout.put_id)
            .then(function (data) {
            // IF IT HAS A PACKAGE ID --> THEN WE NEED TO CHECK IT PUT THE CORRECT PAYMENT INFORMATION THERE
                //console.log("BOOKOUT PACKAGE", data);
                //console.log("BOOKOUT PACKAGE", data.packages);
                vm.packages = data.items;
                PlaneService.GetUpdatedCharges(vm.bookout.club_id, vm.bookout.plane_id, vm.bookout.put_id)
                    .then(function (data) {
                            ////console.log("data is : ", data);
                            // a refusal (FORBIDDEN, §15) keeps the charges already on the form
                            if(!data || !data.plane_charges){
                                ToastService.warning('Charges not updated', (data && data.message) || 'The charges for this pilot could not be loaded.');
                                return;
                            }
                            vm.bookout.plane_charges = data.plane_charges;
                            vm.calculate_invoice_for_flight();
                    });
            });

            // if(vm.bookout.put_id > 0){
            //     vm.bookout.payer_id = vm.bookout.put_id;
            // }


            if(vm.bookout.pic_id !== 0 && vm.bookout.pic_id !== vm.bookout.instructor_id){
                vm.bookout.payer_id = vm.bookout.pic_id; //PIC is student supervised or otherwise solo
            } else if((vm.bookout.instructor_id > 0 && vm.bookout.put_id > 0) || vm.bookout.instructor_id > 0 && vm.bookout.user_id > 0){
                vm.bookout.payer_id = (vm.bookout.put_id > 0)? vm.bookout.put_id : vm.bookout.user_id; //put always pays
            } else if(vm.bookout.put_id > 0){
                vm.bookout.payer_id = vm.bookout.put_id;
            } else if(vm.bookout.put_id == 0 && vm.bookout.user_id == 0){
                vm.bookout.payer_id = vm.bookout.pic_id;
            } else {
                if(vm.bookout.instructor_id == 0){
                    vm.bookout.payer_id = vm.bookout.pic_id;
                }
                if(vm.bookout.payer_id == 0){
                    ToastService.warning('Payer Required', 'Please select a student or person paying for this flight');
                }
            }


            
            if(vm.complete_flight){
                vm.complete_this_flight();
            }

            // if(vm.bookout.put.user_id == vm.bookout.user_id){
            //     //user is P1
            //     var selected_put = vm.pics.find(item => item.user_id === vm.bookout.put.user_id);
            //     vm.bookout.put = selected_put;
            // }

            // if(vm.bookout.put.user_id == vm.bookout.instructor_id){
            //     //instructor is P1
            //     var selected_put = vm.pics.find(item => item.user_id === vm.bookout.user_id);
            //     vm.bookout.put = selected_put;
            // }


            // if(vm.bookout.pic.user_id == vm.user.id && vm.bookout.instructor_id > 0){
            //     //console.log("okay... so you want the instructor to be put? interesting...");
            //     //adheres to booking

            // } else if(vm.bookout.instructor_id > 0 && vm.bookout.pic.user_id == vm.bookout.instructor_id) {
            //     //console.log("okay so you now have your booked instructor as the PIC again - nice");
            //     //adheres to booking

            // } else {
            //     //console.log("you've change instructor? what happened?");
            //     //availability has been checked hence we're OK

            // }
        }

        $scope.update_instructor = function(){
            // //console.log("--> ", vm.user.id);
            // //console.log("--> ", vm.bookout.instructor_id);
            // //console.log("--> ", vm.bookout.pic.user_id);
            
            var selected_instructor = vm.instructors.find(item => item.user_id === vm.bookout.instructor.user_id);
            
            //console.log("INSTRUCTOR UPDATE: ", selected_instructor);

            if(selected_instructor && selected_instructor.user_id > 0){
                vm.bookout.instructor = selected_instructor;
                vm.bookout.instructor_id = selected_instructor.user_id;
                if(vm.bookout.pic_id !== 0 && vm.bookout.pic_id !== vm.bookout.instructor_id){
                    vm.bookout.payer_id = vm.bookout.pic_id; //PIC is student supervised or otherwise solo
                } else if((vm.bookout.instructor_id > 0 && vm.bookout.put_id > 0) || vm.bookout.instructor_id > 0 && vm.bookout.user_id > 0){
                    vm.bookout.payer_id = (vm.bookout.put_id > 0)? vm.bookout.put_id : vm.bookout.user_id; //put always pays
                } else if(vm.bookout.put_id > 0){
                    vm.bookout.payer_id = vm.bookout.put_id;
                } else if(vm.bookout.put_id == 0 && vm.bookout.user_id == 0){
                    vm.bookout.payer_id = vm.bookout.pic_id;
                } else {
                    if(vm.bookout.instructor_id == 0){
                        vm.bookout.payer_id = vm.bookout.pic_id;
                    }
                    if(vm.bookout.payer_id == 0){
                        ToastService.warning('Payer Required', 'Please select a student or person paying for this flight');
                    }
                }
                // if(vm.bookout.pic_id > 0){
                //     vm.bookout.payer_id = vm.bookout.pic_id;
                // }
            } else {
                vm.bookout.instructor = {};
                vm.bookout.instructor_id = 0;
                vm.bookout.payer_id = vm.bookout.pic_id;
            }

            if(vm.complete_flight){
                vm.complete_this_flight();
            }
            
        }


        


        // the ARRIVAL option should be automatically filled in when there was a departure prior to the flight and home airfield was
        //entered as the destination

        vm.flight_types = [
            {
                id: 1,
                title: "Local"
            }, 
            {
                id: 2,
                title: "Departure"
            },
            {
                id: 3,
                title: "Circuits"
            },
            {
                id: 4,
                title: "Other"
            }
        ];


        vm.biggin_hill = {

            routes: [
                {
                    id: 1,
                    title: "Kenley"
                },
                {
                    id: 2,
                    title: "Sevenoaks"
                },
                {
                    id: 3,
                    title: "Swanley"
                },
                {
                    id: 4,
                    title: "Other"
                }
            ],
            parking: ""

        }

        vm.flight_rules = [
            {
                id: 1,
                title: "VFR"
            },
            {
                id: 2,
                title: "IFR"
            }
        ];
        vm.split_flight_confirmation = 0;
        // who flew the second part: 'same' (continued flight — e.g. master left
        // on between two flights), 'solo' (student solo send-off), 'hire' (the
        // person under instruction carried on as an ordinary self-hire — a
        // licence holder, no instructor, no training record), 'other'
        vm.split_crew_mode = 'same';
        vm.split_crew_options = [
            { id: 'same',  title: 'Same crew',                   hint: 'the same people carried on flying (one flight, two tracker legs)' },
            { id: 'solo',  title: 'Student solo',                hint: 'the student flew part 2 alone — an authorised solo you supervised' },
            { id: 'hire',  title: 'Pilot continued as self-hire', hint: 'The person under instruction flew on alone as an ordinary hire — no instructor, no training record' },
            { id: 'other', title: 'Somebody else',               hint: 'a different pilot flew part 2 — leave it for them to claim' }
        ];
        vm.split_crew_can_solo = function(){
            return !!(vm.bookout && ((vm.bookout.put_id > 0) || (vm.bookout.put && vm.bookout.put.user_id > 0)));
        };
        // 'solo' and 'hire' both need a person under instruction on part 1
        vm.split_crew_opt_disabled = function(opt){
            return !!(opt && (opt.id == 'solo' || opt.id == 'hire') && !vm.split_crew_can_solo());
        };
        vm.split_crew_label = function(id){
            var o = vm.split_crew_options.find(function(x){ return x.id === id; });
            return o ? o.title : 'Same crew';
        };
        vm.split_crew_student_name = function(){
            var put = (vm.bookout && vm.bookout.put) || {};
            return put.first_name || 'the student';
        };
        // one line under the radios saying what the chosen mode does to part 2
        vm.split_crew_note = function(id){
            var who = vm.split_crew_student_name();
            switch(id){
                case 'solo':  return 'Part 2 is saved as an authorised student solo: ' + who + ' is pilot in command, you authorised it, and it gets its own training record.';
                case 'hire':  return 'Part 2 is saved as an ordinary self-hire for ' + who + ': pilot in command and payer, no instructor, no training record.';
                case 'other': return 'Part 2 is saved with no crew — whoever flew it claims and books it in.';
                default:      return 'Part 2 keeps the same pilot in command, student and instructor as this part.';
            }
        };
        // ── Split picker (FRONTEND_TRACK_DATA_GUIDE.md §3) ──────────────────
        // The "Split Flight At" options come from GET fox_track/pls/{id}/split_points
        // (every real ground stop, tracker + track file, in time order). The
        // tracker-only candidates the backend puts on vm.bookout.stops stay as
        // the fallback (NO_TRACK / error / no points) and are merged in when a
        // tracker gap isn't covered by a point. Each option posts exactly what
        // the old picker posted: { title: ISO …T…Z, time: 'HH:MM' }.
        vm.split_flight_time = null;
        vm.split_choices = [];                 // what the ui-select lists
        vm.split_points_status = 'idle';       // idle | loading | ok | none
        vm.split_points_note = '';
        vm.split_pairs_source = null;          // 'tracker' | 'track' (hypothetical response, §3)
        // §3.1 phantom split points: the pending "Split anyway?" confirm and
        // whether the current preview was forced past a phantom verdict
        vm.split_phantom = null;               // { warning, min_agl_ft, max_speed_kt, from_hm, to_hm, verdict, pls_id }
        vm.split_forced = false;
        var split_forced_title = null;         // the choice title the user forced (so rounding keeps force_split)
        var split_points_cache = {};           // pls_id → split_points[]

        function reset_split_phantom(){
            vm.split_phantom = null;
            vm.split_forced = false;
            split_forced_title = null;
            vm.split_pairs_source = null;
        }

        function split_pls_id(){
            var pls_id = vm.bookout.id;
            if(!pls_id || pls_id == null || pls_id == 0){
                pls_id = vm.this_pls_id_raw;
            }
            if(vm.has_used_claimed_flight && vm.claimed_flight && vm.claimed_flight.id > 0){
                pls_id = vm.claimed_flight.id;
            }
            return (pls_id && pls_id > 0) ? pls_id : 0;
        }

        // 'Y-m-d H:i:s' (UTC) → 'HH:MM'
        function hm_of(dt){
            if(!dt) { return ''; }
            var m = String(dt).match(/(\d{2}):(\d{2})(?::\d{2})?\s*Z?$/);
            return m ? (m[1] + ':' + m[2]) : String(dt);
        }
        // 'Y-m-d H:i:s' → 'Y-m-dTH:i:sZ' (what hypothetical_flight_split parses as title)
        function iso_of(dt){
            if(!dt) { return ''; }
            var str = String(dt);
            if(str.indexOf('T') > -1) { return /Z$/.test(str) ? str : str + 'Z'; }
            return str.replace(' ', 'T') + 'Z';
        }
        function ts_of(iso){
            var t = Date.parse(iso);
            return isNaN(t) ? 0 : Math.floor(t / 1000);
        }

        function tracker_stop_choice(stop){
            return {
                title: stop.title,
                time: stop.time,
                ts: ts_of(stop.title),
                source: 'tracker',
                from_hm: '', to_hm: '',
                kind_label: '',
                recommended: false,
                warning: null,
                verdict: null, verdict_label: '', selectable: true,
                floor_hm: stop.time, ceil_hm: stop.time, nearest_hm: stop.time,
                point: null
            };
        }

        function build_split_choices(points){
            var choices = [];
            var i;
            (points || []).forEach(function(pt){
                var r = pt.rounded_to_5_min || {};
                var nearest = hm_of(r.nearest || pt.midpoint);
                // §3.1: selectable:false = phantom verdict (the tracker's "landing"
                // is not in the track) — listed greyed-out, never a default
                var selectable = (pt.selectable !== false);
                choices.push({
                    title: iso_of(pt.midpoint),
                    time: nearest,
                    ts: pt.midpoint_ts || ts_of(iso_of(pt.midpoint)),
                    from_ts: pt.from_ts, to_ts: pt.to_ts,
                    source: pt.source || 'both',
                    from_hm: hm_of(pt.from), to_hm: hm_of(pt.to),
                    duration_s: pt.duration_s,
                    kind_label: pt.landing_kind ? FoxTrackService.landingKindLabel(pt.landing_kind) : '',
                    recommended: !!pt.recommended && selectable,
                    warning: pt.warning || null,
                    verdict: pt.verdict || null,
                    verdict_label: pt.verdict ? FoxTrackService.verdictLabel(pt.verdict) : '',
                    selectable: selectable,
                    floor_hm: hm_of(r.floor || pt.midpoint),
                    ceil_hm: hm_of(r.ceil || pt.midpoint),
                    nearest_hm: nearest,
                    tracker_pair_index: (pt.tracker_pair_index === undefined) ? null : pt.tracker_pair_index,
                    point: pt
                });
            });
            // merge the tracker-derived candidates that no point already covers
            // (de-duplicated by window / time)
            var stops = (vm.bookout && angular.isArray(vm.bookout.stops)) ? vm.bookout.stops : [];
            stops.forEach(function(stop){
                if(!stop || !stop.title) { return; }
                var sts = ts_of(stop.title);
                var covered = false;
                for(i = 0; i < choices.length; i++){
                    if(choices[i].time == stop.time) { covered = true; break; }
                    if(choices[i].from_ts && choices[i].to_ts && sts >= choices[i].from_ts - 60 && sts <= choices[i].to_ts + 60) { covered = true; break; }
                }
                if(!covered) { choices.push(tracker_stop_choice(stop)); }
            });
            choices.sort(function(a, b){ return (a.ts || 0) - (b.ts || 0); });
            return choices;
        }

        function use_tracker_stops_only(){
            var stops = (vm.bookout && angular.isArray(vm.bookout.stops)) ? vm.bookout.stops : [];
            vm.split_choices = stops.map(tracker_stop_choice);
            vm.split_points_status = 'none';
        }

        vm.load_split_points = function(){
            var pls_id = split_pls_id();
            if(!pls_id){ use_tracker_stops_only(); return; }
            if(split_points_cache[pls_id]){
                vm.split_choices = build_split_choices(split_points_cache[pls_id]);
                vm.split_points_status = 'ok';
                return;
            }
            use_tracker_stops_only();          // fallback shown while we fetch
            vm.split_points_status = 'loading';
            FoxTrackService.GetSplitPoints(pls_id)
                .then(function(data){
                    if(data && data.success !== false && angular.isArray(data.split_points) && data.split_points.length > 0){
                        split_points_cache[pls_id] = data.split_points;
                        vm.split_choices = build_split_choices(data.split_points);
                        vm.split_points_status = 'ok';
                        vm.split_points_note = (data.track_confidence !== null && data.track_confidence !== undefined && data.track_confidence < 0.5) ? 'Low confidence in the track analysis — treat the track-only points as unconfirmed.' : '';
                    } else {
                        // NO_TRACK / FORBIDDEN / empty → tracker candidates only, never block the form
                        console.log('split_points unavailable', data);
                        use_tracker_stops_only();
                        // the track was read but shows no ground stop ≠ the track is missing
                        if(data && data.success !== false && angular.isArray(data.split_points)){ vm.split_points_status = 'empty'; }
                    }
                }, function(){ use_tracker_stops_only(); });
        };

        // The landing counts on an unclaimed sheet are a snapshot taken when the
        // entry was analysed; the reconciliation recomputes from the track every
        // time. Most accurate wins: when the track file is analysed (and not cut
        // at a split / mis-linked / low confidence) seed the form from its
        // recommendation, otherwise keep the tracker-provided figures. Never
        // overrides counts a person set ('manual' / 'applied') or a value the
        // pilot has already changed on the form.
        function prefill_counts_from_track(pls_id){
            pls_id = parseInt(pls_id, 10);
            if(!(pls_id > 0) || !FoxTrackService || !FoxTrackService.GetPls){ return; }
            var src = vm.bookout.track_counts_source;
            if(src === 'manual' || src === 'applied'){ return; }
            var seeded_fs = vm.bookout.landings, seeded_tg = vm.bookout.tng;
            FoxTrackService.GetPls(pls_id).then(function(data){
                if(!data || data.success === false || !data.recommended){ return; }
                var track = data.track || null, ts = track ? (track.summary || track) : null;
                if(!ts || track.available === false){ return; }
                if(ts.confidence !== undefined && ts.confidence !== null && Number(ts.confidence) < 0.5){ return; }
                var rec = data.recommended, flags = rec.flags || [];
                if(flags.indexOf('SEGMENT_TRUNCATED') > -1 || flags.indexOf('TRACKER_PAIRS_OUTSIDE_TRACK') > -1 || flags.indexOf('NO_TRACK_EVENTS') > -1){ return; }
                var v = function(k){ var o = rec[k]; var n = (o && o.value !== undefined) ? parseInt(o.value, 10) : NaN; return isNaN(n) ? null : n; };
                var fs = v('full_stop_landings'), sg = v('stop_and_gos'), tg = v('touch_and_gos');
                if(fs === null || tg === null){ return; }
                fs = fs + (sg || 0);                      // the sheet counts stop-and-gos with full stops
                if(vm.bookout.landings != seeded_fs || vm.bookout.tng != seeded_tg){ return; }   // pilot already edited
                if(fs == seeded_fs && tg == seeded_tg){ return; }
                console.log("prefill counts from track", {fs: fs, tg: tg, was: [seeded_fs, seeded_tg]});
                vm.bookout.landings = fs; vm.bookout.full_stop_landings = fs;
                vm.bookout.tng = tg; vm.bookout.touch_and_go = tg;
                vm.bookout.track_counts_source = 'calculated';
                if(vm.calculate_invoice_for_flight){ vm.calculate_invoice_for_flight(); }
            });
        }

        vm.split_option_label = function(c){
            if(!c) { return ''; }
            var bits = [];
            if(c.kind_label) { bits.push(c.kind_label); }
            if(c.source === 'track') { bits.push('track file only'); }
            return c.time + (bits.length ? ' · ' + bits.join(' · ') : '');
        };

        // floor / nearest / ceil of the chosen point's midpoint on the 5-minute grid
        // Memoised per chosen point: this is called from an ng-repeat every digest,
        // and a fresh array of fresh objects each call is an infinite-digest loop.
        vm.split_round_options = function(){
            var c = vm.split_flight_time;
            if(!c || !c.point) { return []; }
            var key = [c.floor_hm, c.nearest_hm, c.ceil_hm].join('|');
            if(c._round_key === key && c._round_options) { return c._round_options; }
            var seen = {}, out = [];
            [['floor', c.floor_hm], ['nearest', c.nearest_hm], ['ceil', c.ceil_hm]].forEach(function(o){
                if(o[1] && !seen[o[1]]) { seen[o[1]] = true; out.push({ id: o[0], time: o[1] }); }
            });
            c._round_key = key;
            c._round_options = out.length > 1 ? out : [];
            return c._round_options;
        };
        vm.split_use_rounding = function(hm){
            if(!vm.split_flight_time || !hm || vm.split_flight_time.time == hm) { return; }
            vm.split_flight_time.time = hm;
            vm.update_split();
        };

        // force = true repeats the POST with force_split:1 (§3.1, after the user
        // confirmed "Split anyway?"). Left undefined, the force sticks only while
        // the same choice is selected (rounding floor/nearest/ceil re-posts).
        function post_hypothetical_split(pls_id, force){
            if(!vm.split_flight_time || !vm.split_flight_time.title){ return; }
            var forced = (force === undefined) ? (vm.split_forced && split_forced_title === vm.split_flight_time.title) : !!force;
            var split_send = {
                title: vm.split_flight_time.title,
                time: vm.split_flight_time.time,
                booking_id: vm.bookout.booking_id,
                this_pls_id: vm.bookout.id
            };
            if(forced){ split_send.force_split = 1; }
            // console.log("split_send : ", split_send);
            PlaneService.HypotheticalFlightSplit(pls_id, split_send)
             .then(function (data) {
                    console.log("data is : ", data);
                    if(data && data.error === 'PHANTOM_SPLIT_POINT'){
                        // the chosen time sits on a gap the track says was never a
                        // landing — ask inline, no browser dialog (§3.1)
                        var sp = data.split_point || {};
                        vm.split_phantom = {
                            warning: sp.warning || data.message || 'The tracker\'s landing here is not in the recorded track: splitting here would cut a flight in mid-air.',
                            min_agl_ft: (sp.min_agl_ft === undefined) ? null : sp.min_agl_ft,
                            max_speed_kt: (sp.max_speed_kt === undefined) ? null : sp.max_speed_kt,
                            from_hm: hm_of(sp.from), to_hm: hm_of(sp.to),
                            verdict: sp.verdict || null,
                            verdict_label: sp.verdict ? FoxTrackService.verdictLabel(sp.verdict) : '',
                            pls_id: pls_id
                        };
                        vm.split_forced = false;
                        split_forced_title = null;
                        vm.split_one = null;
                        vm.split_two = null;
                        return;
                    }
                    if(!data || data.success === false || !data.first_flight){
                        ToastService.warning('Split not possible', (data && data.message) || 'The selected timings dont work unfortunately.');
                        return;
                    }
                    vm.split_phantom = null;
                    vm.split_one = data.first_flight;

                    vm.split_flight = 1;
                    // vm.split_one.brakes_off = {"time": vm.split_one.brakes_off};
                    // vm.split_one.brakes_on = {"time": vm.split_one.brakes_on};
                    vm.split_two = data.second_flight;
                    vm.split_two.brakes_off = {"time": vm.split_two.brakes_off};
                    vm.split_two.brakes_on = {"time": vm.split_two.brakes_on};
                    // split_cut_utc (where the recorded track is cut) rides on
                    // second_flight and is posted back with split_two — keep it
                    if(!vm.split_two.split_cut_utc && vm.split_one && vm.split_one.split_cut_utc){
                        vm.split_two.split_cut_utc = vm.split_one.split_cut_utc;
                    }
                    // a forced split carries split_point (top level + both legs);
                    // it must reach the book-in PUT on split_two so the backend
                    // flags the pair for the manager's review
                    if(!vm.split_two.split_point && data.split_point){
                        vm.split_two.split_point = data.split_point;
                    }
                    vm.split_forced = !!(forced && vm.split_two.split_point && vm.split_two.split_point.selectable !== true);
                    split_forced_title = vm.split_forced ? vm.split_flight_time.title : null;
                    // "tracker" | "track" — track = pairs synthesised from the recording
                    vm.split_pairs_source = data.split_pairs_source || null;
                });
        }

        vm.split_phantom_confirm = function(){
            if(!vm.split_phantom){ return; }
            post_hypothetical_split(vm.split_phantom.pls_id || split_pls_id() || vm.bookout.id, true);
        };
        vm.split_phantom_cancel = function(){
            vm.split_phantom = null;
            vm.split_forced = false;
            split_forced_title = null;
            vm.split_flight_time = null;
        };

        vm.split_this_flight = function(){
            vm.split_flight = 1;
            vm.load_split_points();
            //add this pls_id to the split (only once a time has been picked)
            if(vm.split_flight_time && vm.split_flight_time.title){
                post_hypothetical_split(vm.bookout.id);
            }
        }

        vm.cancel_split = function(){
            vm.bookout = vm.original_bookout;
            vm.split_one = {};
            vm.split_two = {};
            vm.split_flight = 0;
            vm.split_flight_confirmation = 0;
            reset_split_phantom();

            process_bookout_to_bookin(vm.bookout);


        }

        vm.update_split = function(){
            // belt and braces behind ui-disable-choice: a phantom point is never a split
            if(vm.split_flight_time && vm.split_flight_time.selectable === false){
                ToastService.warning('Not a landing', vm.split_flight_time.warning || 'The tracker\'s landing here is not in the recorded track — pick another time.');
                vm.split_flight_time = null;
                return;
            }
            // a new choice drops any pending "Split anyway?" and any force on the old one
            if(vm.split_flight_time && split_forced_title !== vm.split_flight_time.title){
                vm.split_phantom = null;
                vm.split_forced = false;
                split_forced_title = null;
            }
            var pls_id = split_pls_id();
            if(!pls_id){ pls_id = vm.bookout.id; }
            //hypothetical_flight_split
            post_hypothetical_split(pls_id);
        }

        function clean_times(which, start_end, compared_to = null){

            var compare_date;

            // //console.log("CLEAN TIMES " ,which);


            var this_date = new Date();


            if(vm.bookout && vm.bookout.brakes_off){

                compare_date = new Date(compared_to);
                var split_time = vm.bookout.brakes_off.time.split(":");
                compare_date.setHours(split_time[0]);
                compare_date.setMinutes(split_time[1]);
                compare_date.setSeconds(0);

                this_date = new Date(compared_to);
                this_date.setHours(0);
                this_date.setMinutes(0);
                this_date.setSeconds(0);

            } else {
                switch(which){
                    case 'today':
                        // compare_date = new Date();
                        compare_date = new Date("1990-07-26");

                    break;
                    case 'past':
                        //we need to consider the back-dating as possible issue...
                        compare_date = new Date("1990-07-26");
                    break;
                    case 'future':
                        compare_date = new Date("1990-07-26");
                    break;
                    case 'after':
                    //differentiate here
                        compare_date = new Date(compared_to);
                        this_date = new Date(compared_to);
                    break;
                    case 'before':
                    //differentiate here
                        compare_date = new Date(compared_to);
                    break;
                }
            }

          

            //console.log("THIS DATE", this_date);
            //console.log("COMPARE DATE", compare_date);



            vm[start_end].forEach(function(time, i){

                        //this may very well be the case function here to change when the re-do the times            
                        var split_time = time.time.split(":");
                        this_date.setHours(split_time[0]);
                        this_date.setMinutes(split_time[1]);
                        this_date.setSeconds(0);


                        if( moment(this_date).isAfter(moment(compare_date)) ){
                            vm[start_end][i].disabled = 0;
                            //we should / could be checking airport opening hours...?
                            //vm[start_end][i].disabled = check_business_hours(parseInt(split_time[0]), parseInt(split_time[1]), (start_end == "start_times")? 1 : 0);
                        } else {
                            vm[start_end][i].disabled = 1;
                        }
                    });

                //by definition as we are changing something to cause this function from being called - we need to recalculate the times:
                //calculate_duration();

        }

        vm.start_times = [];
        vm.all_times = [];

        for(var i=0;i<24;i++){

                for(var j=0; j<(60/5); j++){
                    var k = 5 * j;
                    k = ((k < 10) ? '0' : '') + k;
                    vm.start_times.push({time: i+":"+k, disabled: false});
                }

                for(var j=0; j<(60/10); j++){
                    var k = 10 * j;
                    k = ((k < 10) ? '0' : '') + k;
                    vm.all_times.push({time: i+":"+k, disabled: false});
                }
           

        }
        //clean_times('today', 'start_times');
        clean_times('future', 'all_times');

        // vm.bookout.pic = vm.pics[0];
        vm.currency_days = 28;


        vm.dateTimeRangePickerOptions = {
                hour_step: 1,
                minute_step: 30,
                min_date: new Date(),
                business_hours: {
                    from: "09:00",
                    to: "22:30"
                }
            };


         vm.dateTimeRangePickerOptions2 = {
                hour_step: 1,
                minute_step: 5,
                min_date: new Date(),
                business_hours: {
                    from: "00:00",
                    to: "23:55"
                }
            };

            vm.options = {
                hour_step: 1,
                minute_step: 5,
                min_date: new Date(),
                business_hours: {
                    from: "00:00",
                    to: "23:55"
                }
            };




            vm.lubricant_type = [{ title: "Fuel"}, {title: "Oil"}];
            vm.who_paid = [{ title: "Me"}, {title: "Club"}];
            vm.receipt = {
                image: "",
                quantity: 0,
                price: 0,
                reimbursement: false,
                item: {title: "Fuel"}
            };

            $scope.processFiles = function(files){

                for(var i=0; i<files.length; i++){
                    // //console.log("JSON", files[i].file_return);
                    var j = JSON.parse(files[i].file_return);
                    // //console.log("PARSED", j);
                    files[i].file.temp_path = j.saved_url;
                    // //console.log("file", files[i].file);
                    vm.receipt_image = files[i].file;
                    vm.receipt.image = vm.receipt_image.temp_path;
                    //console.log("IMAGE", vm.receipt_image);
                }
               
            }

            vm.update_course = function(){

                console.log("do we need to update tuition to be offered from this?");

                // Keep the scalar course_id in sync with the selected course object.
                // The flight save (plane_log_sheet.course_id) and the debrief page both
                // read vm.bookout.course_id, NOT the object — so without this a manually
                // selected course was never persisted (course_id stayed 0), and the
                // debrief lesson picker showed "no course available".
                vm.bookout.course_id = (vm.bookout.course && vm.bookout.course.id > 0)
                    ? vm.bookout.course.id
                    : 0;

                // IF nothing selected --> give ALL OPTIONS
                if(vm.bookout.course && vm.bookout.course.id > 0){

                    console.log("vm.bookout.course", vm.bookout.course);

                     InstructorCharges.GetByCourseId(vm.bookout.course.id)
                    .then(function(data){
                        vm.instructor_charges = charges_of(data);

                        //check if updates selected tuition received list?
                        if(vm.instructor_charges.length == 1){
                            //set this automatically?
                            vm.bookout.tuition_required = vm.instructor_charges[0];
                        }
                         //UPDATE TUITION CHARGES
                        vm.ignore_next_tuition_change = true;
                        vm.update_tuition_charges(); //>> is this right?
                    });

                } else {
                     InstructorCharges.GetByClubId(vm.bookout.club_id)
                    .then(function(data){
                        vm.instructor_charges = charges_of(data);

                        //check if updates selected tuition received list?
                        if(vm.instructor_charges.length == 1){
                            //set this automatically?
                            vm.bookout.tuition_required = vm.instructor_charges[0];
                        }
                         //UPDATE TUITION CHARGES
                        vm.ignore_next_tuition_change = true;
                        vm.update_tuition_charges(); //>> is this right?

                    });
                }
                // InstructorCharges.GetByClubId(booking.club_id)
                // .then(function(data){
                //     vm.instructor_charges = data.items;  
                // });

                // IF course is selected --> GIVE ONLY THAT COURSE OPTION


               



            }

            vm.update_tuition_charges = function(){

                if(vm.bookout.tuition_required && vm.bookout.tuition_required.id > 0){


                    InstructorCharges.GetUpdatedCharges(vm.bookout.tuition_required.id)
                    .then(function (data) {
                        //console.log("data is : ", data);
                        // refused (FORBIDDEN, §15) or not found: keep the tuition already on the form
                        if(!data || data.success === false || !data.tuition_required){
                            ToastService.warning('Tuition not updated', (data && data.message) || 'That tuition rate could not be loaded.');
                            vm.ignore_next_tuition_change = false;
                            return;
                        }

                        vm.bookout.tuition_charges = data.tuition_charges;
                        vm.bookout.tuition_required = data.tuition_required;
                        vm.bookout.tuition_id = data.tuition_required.id;
                        console.log("tuition charges: ", vm.bookout);
                        vm.calculate_invoice_for_flight();

                        if(vm.complete_flight){
                            vm.complete_this_flight();
                        }
                        vm.ignore_next_tuition_change = false;
                    });

                } else {
                    if(!vm.ignore_next_tuition_change){
                        if(vm.bookout.instructor_id > 0){
                            ToastService.warning('Tuition Required', 'Please select a tuition type for this flight.');
                        }
                        vm.ignore_next_tuition_change = false;
                    }
                    
                }


            }

            vm.delete_receipt = function(id){

                 PlaneService.DeleteReceipt(id)
                .then(function (rcpt) {

                    // FORBIDDEN (not yours / no longer pending / flight booked in — see
                    // BACKEND_MONEY_ACCESS_GUIDE.md §3) is in writeGuard's HANDLED_CODES
                    if (rcpt && rcpt.success === false) {
                        ToastService.error('Receipt not deleted', rcpt.message || 'The receipt could not be deleted.');
                        return;
                    }

                    PlaneService.GetAllSheetReceipts(vm.bookout.id)
                    .then(function (data) {
                        ////console.log("data is : ", data);
                        if (angular.isArray(data)) {
                            vm.lubricant_receipts = data;
                        }
                        vm.calculate_invoice_for_flight();

                    });

                });
            }


            vm.check_reimbursement = function(){

                if(vm.receipt.price < 0.01 || vm.receipt.currency == ""){
                    return false;
                }

                var obj = {
                    price: vm.receipt.price,
                    currency: vm.receipt.currency.iso_code,
                    club_id: vm.bookout.club_id
                }

                PlaneService.CheckReimbursement(obj)
                    .then(function (data) {
                        //console.log("conversion", data);

                        // no exchange rate (Transferwise unreachable - RATE_UNAVAILABLE): say so; saving the
                        // receipt asks again (and refuses with the same message rather than save no amount)
                        if (!data || data.success === false || !data.reimburse) {
                            vm.receipt.reimbursed_amount = null;
                            vm.receipt.reimbursed_rate = null;
                            ToastService.warning('Exchange rate unavailable', (data && typeof data.message === 'string' && data.message) || "We couldn't get today's exchange rate - please try again in a few minutes.");
                            return;
                        }

                        vm.receipt.reimbursed_amount = data.reimburse.reimbursed_amount;
                        vm.receipt.reimbursed_currency = data.reimburse.reimbursed_currency;
                        vm.receipt.reimbursed_rate = data.reimburse.rate;
                        vm.receipt.reimbursed_datetime = data.reimburse.datetime;


                    });


            }


            vm.add_receipt = function(){

                if(vm.receipt.reimbursement && !vm.receipt.image){
                    ToastService.warning('Receipt Required', 'You must upload a copy of your receipt if you wish to be reimbursed.');
                    return false;
                }

                var obj = {
                    plane_id: vm.bookout.plane_id,
                    club_id: vm.bookout.club_id,
                    user_id: vm.user.id,
                    plane_log_sheet_id: vm.bookout.id,
                    reimbursement: vm.receipt.reimbursement,
                    image: vm.receipt.image,
                    currency: vm.receipt.currency.iso_code,
                    item: vm.receipt.item.title,
                    quantity: vm.receipt.quantity,
                    price: vm.receipt.price
                }

                //console.log("OBJ TO SEND: ", obj);


                PlaneService.AddReceipt(obj)
                .then(function (rcpt) {
                            //console.log("RECEIPTS", rcpt);
                            // refused (FORBIDDEN: not a member of this club / not your own
                            // receipt — BACKEND_MONEY_ACCESS_GUIDE.md §3) or not saved
                            if (!rcpt || rcpt.success === false || !rcpt.item) {
                                ToastService.error('Receipt not saved', (rcpt && rcpt.message) || 'The receipt could not be saved. Please try again.');
                                return;
                            }
                            vm.lubricant_receipts.push(rcpt.item);


                            //clear the uploaded items...
                            vm.receipt = {
                                image: "",
                                quantity: 0,
                                price: 0,
                                reimbursement: false,
                                item: {title: "Fuel"}
                            };

                            vm.calculate_invoice_for_flight();

                });


            }

            /* ADD OR EDIT THE BOOKING */

            function check_business_hours(i, k = null, start = 0){
            //i is hours
            //k is minutes
            k = parseInt(k);
            i = parseInt(i);

            var this_step_disabled = 0; 
            if(vm.options.business_hours){
                var split = vm.options.business_hours.from.split(":");
                var split2 = vm.options.business_hours.to.split(":");

                if(start == 0){
                    //adjust to match times / end min 1 hour slots
                   // split2[0] = parseInt(split2[0]) + 1;
                } else {
                    split2[0] = parseInt(split2[0]) - 1;
                }

                if(k || k == 0){
                    
                    if(i < parseInt(split[0]) ){
                        // //console.log("we disable because "+i+":"+k+" is before "+split.join(":") );
                        this_step_disabled = 1;
                    } else if(i == parseInt(split[0]) && k < parseInt(split[1])){
                         // //console.log("we disable because "+i+":"+k+" is before "+split.join(":") );
                        this_step_disabled = 1;
                    }

                    // if(i >= parseInt(split2[0]) && k >= parseInt(split2[1]) ){
                    //     // //console.log("we disable because "+i+":"+k+" is after "+split2.join(":") );
                    //     this_step_disabled = 1;
                    // } 


                    if(i > parseInt(split2[0])){
                        this_step_disabled = 1; 
                    } else if( i == parseInt(split2[0]) && k > parseInt(split2[1])){
                        this_step_disabled = 1;
                    }


                } else {
                    if(parseInt(split[0]) < i){
                        this_step_disabled = 1;
                    } 
                    if(parseInt(split2[0]) > i){
                        this_step_disabled = 1;
                    } 
                }
            }

            return this_step_disabled;
        }

        vm.options = {};
        vm.start_times = [];
        vm.end_times = [];

        vm.takeoff_times = [];
        vm.landing_times = [];

        


            function figure_out_steps(){
                //console.log("OPTIONS", vm.dateTimeRangePickerOptions2);
                vm.options = vm.dateTimeRangePickerOptions2;
                 for(var i=0;i<24;i+=vm.options.hour_step){

                    if(vm.options.minute_step && vm.options.minute_step > 0){
                        for(var j=0; j<(60/vm.options.minute_step); j++){
                            var k = vm.options.minute_step * j;
                            k = ((k < 10) ? '0' : '') + k;
                            vm.start_times.push({time: i+":"+k, disabled: check_business_hours(i, k)});
                            vm.end_times.push({time: i+":"+k, disabled: check_business_hours(i, k), duration: ""});
                        }
                    } else {
                        vm.start_times.push({time: i+":00", disabled: check_business_hours(i)});
                        vm.end_times.push({time: i+":00", disabled: check_business_hours(i), duration: ""});
                    }

                }
                // vm.takeoff_times = angular.copy(vm.start_times);
                // vm.landing_times = angular.copy(vm.end_times);
                angular.copy(vm.start_times, vm.takeoff_times);
                angular.copy(vm.end_times, vm.landing_times);
            }

            function init_times(){
               for(var i=0;i<24;i+=vm.options.hour_step){

                    if(vm.options.minute_step && vm.options.minute_step > 0){
                        for(var j=0; j<(60/vm.options.minute_step); j++){
                            var k = vm.options.minute_step * j;
                            k = ((k < 10) ? '0' : '') + k;
                            vm.start_times.push({time: i+":"+k, disabled: check_business_hours(i, k)});
                            vm.end_times.push({time: i+":"+k, disabled: check_business_hours(i, k), duration: ""});
                        }
                    } else {
                        vm.start_times.push({time: i+":00", disabled: check_business_hours(i)});
                        vm.end_times.push({time: i+":00", disabled: check_business_hours(i), duration: ""});
                    }

                } 
                // vm.takeoff_times = angular.copy(vm.start_times);
                // vm.landing_times = angular.copy(vm.end_times);
                angular.copy(vm.start_times, vm.takeoff_times);
                angular.copy(vm.end_times, vm.landing_times);
            }

            function get_duration_str(seconds){
                //var seconds = Math.floor(seconds);
                // //console.log(seconds);
                // //console.log(moment.duration(seconds));
                // //console.log("days: "+moment.duration(seconds).days());
                // //console.log("hours: "+moment.duration(seconds).hours());
                // //console.log("minutes: "+moment.duration(seconds).minutes());

                var days = moment.duration(seconds).days();
                var hours = moment.duration(seconds).hours();
                var minutes = moment.duration(seconds).minutes();

                //occasional issue showing 59 minutes - unsure where but this is a fix for it... think moment() has a bug
                if(minutes == 59){
                    hours++;
                    minutes = 0;
                }


                var string = "";
                if(days > 0){
                    string = string+" "+days+" day";
                    string = (days > 1)? string+"s" : string;
                }
                if(hours > 0){
                    string = string+" "+hours+" hour";
                    string = (hours > 1)? string+"s" : string;
                }
                if(minutes > 0){
                    string = string+" "+minutes+" minute";
                    string = (minutes > 1)? string+"s" : string;
                }

                 // //console.log("STR : "+string);

                return string;

            }

            vm.calculate_my_brakes_duration = function(){
             //   calculate_duration(); //symlink
                 if(vm.bookout.start_date && vm.bookout.brakes_off){
                    var start_datetime = new Date(vm.bookout.start_date);
                    var start_time = vm.bookout.brakes_off.time.split(":");
                    start_datetime.setHours(start_time[0]);
                    start_datetime.setMinutes(start_time[1]);
                    start_datetime.setSeconds(0);
                    // //console.log("START DATETIME", start_datetime);  

                    vm.end_times.forEach(function(time, i){ 
                        //no need to go through each element if its not required to be shown!
                        if(time.disabled == 0){

                            var end_datetime = new Date(vm.bookout.end_date);
                            var end_time = time.time.split(":");
                            end_datetime.setHours(end_time[0]);
                            end_datetime.setMinutes(end_time[1]);  
                            end_datetime.setSeconds(0);
                            // //console.log("END DATETIME", end_datetime);  

                            var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));

                            //now we need to calculate the difference in datetime
                            // //console.log("d: "+moment.duration(difference).days()+" h: "+moment.duration(difference).hours()+" m: "+moment.duration(difference).minutes());
                            var human_str = get_duration_str(difference);

                           


                            // //console.log("human string", human_str);
                            if(human_str == ""){
                                vm.end_times[i].disabled = 1;
                                //vm.takeoff_times[i].disabled = 1;
                            } else {
                                vm.end_times[i].duration = "( "+human_str+" )";
                            }


                        } else {
                            vm.end_times[i].duration = "";
                        }
                      //if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                    });

                    // console.log("SELECTED HERE: vm.show_takeoff_landing_times ", vm.show_takeoff_landing_times);

                    if(vm.show_takeoff_landing_times){
                        //also set the takeoff 5mins after taxi?
                        //vm.takeoff_times = vm.end_times;
                        angular.copy(vm.end_times, vm.takeoff_times);
                        // console.log("SELECTED HERE????", vm.takeoff_times);
                    }

                }
            }    

            function calculate_duration(){
                if(vm.bookout.start_date && vm.bookout.start_time){
                    var start_datetime = new Date(vm.bookout.start_date);
                    var start_time = vm.bookout.start_time.time.split(":");
                    start_datetime.setHours(start_time[0]);
                    start_datetime.setMinutes(start_time[1]);
                    start_datetime.setSeconds(0);
                    // //console.log("START DATETIME", start_datetime);  

                    vm.end_times.forEach(function(time, i){ 
                        //no need to go through each element if its not required to be shown!
                        if(time.disabled == 0){

                            var end_datetime = new Date(vm.bookout.end_date);
                            var end_time = time.time.split(":");
                            end_datetime.setHours(end_time[0]);
                            end_datetime.setMinutes(end_time[1]);  
                            end_datetime.setSeconds(0);
                            // //console.log("END DATETIME", end_datetime);  

                            var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));

                            //now we need to calculate the difference in datetime
                            // //console.log("d: "+moment.duration(difference).days()+" h: "+moment.duration(difference).hours()+" m: "+moment.duration(difference).minutes());
                            var human_str = get_duration_str(difference);

                           


                            // //console.log("human string", human_str);
                            if(human_str == ""){
                                vm.end_times[i].disabled = 1;
                                //vm.takeoff_times[i].disabled = 1;
                            } else {
                                vm.end_times[i].duration = "( "+human_str+" )";
                            }


                        } else {
                            vm.end_times[i].duration = "";
                        }
                      //if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                    });

                    //console.log("SELECTED HERE: vm.show_takeoff_landing_times ", vm.show_takeoff_landing_times);

                    if(vm.show_takeoff_landing_times){
                        //also set the takeoff 5mins after taxi?
                        //vm.takeoff_times = vm.end_times;
                        angular.copy(vm.end_times, vm.takeoff_times);
                        //console.log("SELECTED HERE????", vm.takeoff_times);
                    }

                }
            }


            vm.calculate_airborne_duration = function(){
                if(vm.bookout.takeoff_time){
                    var start_datetime = new Date(vm.bookout.start_date);
                    var start_time = vm.bookout.takeoff_time.time.split(":");
                    start_datetime.setHours(start_time[0]);
                    start_datetime.setMinutes(start_time[1]);
                    start_datetime.setSeconds(0);
                    // //console.log("START DATETIME", start_datetime);  

                    vm.landing_times.forEach(function(time, i){ 
                        //no need to go through each element if its not required to be shown!
                        if(time.disabled == 0){

                            var end_datetime = new Date(vm.bookout.end_date);
                            var end_time = time.time.split(":");
                            end_datetime.setHours(end_time[0]);
                            end_datetime.setMinutes(end_time[1]);  
                            end_datetime.setSeconds(0);
                            // //console.log("END DATETIME", end_datetime);  

                            var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));

                            //now we need to calculate the difference in datetime
                            // //console.log("d: "+moment.duration(difference).days()+" h: "+moment.duration(difference).hours()+" m: "+moment.duration(difference).minutes());
                            var human_str = get_duration_str(difference);

                           


                            // //console.log("human string", human_str);
                            if(human_str == ""){
                                vm.landing_times[i].disabled = 1;
                            } else {
                                vm.landing_times[i].duration = "( "+human_str+" )";
                            }


                        } else {
                            vm.landing_times[i].duration = "";
                        }
                      //if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                    });
                }
            }


            vm.calculate_after_landing_duration = function(){

                if(vm.show_takeoff_landing_times){
                        //also set the takeoff 5mins after taxi?

                        if(vm.bookout.start_date && vm.bookout.landing_time){
                            var start_datetime = new Date(vm.bookout.start_date);
                            var start_time = vm.bookout.landing_time.time.split(":");
                            start_datetime.setHours(start_time[0]);
                            start_datetime.setMinutes(start_time[1]);
                            start_datetime.setSeconds(0);
                            // //console.log("START DATETIME", start_datetime);  

                            vm.end_times.forEach(function(time, i){ 
                                //no need to go through each element if its not required to be shown!
                                if(time.disabled == 0){

                                    var end_datetime = new Date(vm.bookout.end_date);
                                    var end_time = time.time.split(":");
                                    end_datetime.setHours(end_time[0]);
                                    end_datetime.setMinutes(end_time[1]);  
                                    end_datetime.setSeconds(0);
                                    // //console.log("END DATETIME", end_datetime);  

                                    var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));

                                    //now we need to calculate the difference in datetime
                                    // //console.log("d: "+moment.duration(difference).days()+" h: "+moment.duration(difference).hours()+" m: "+moment.duration(difference).minutes());
                                    var human_str = get_duration_str(difference);

                                   


                                    // //console.log("human string", human_str);
                                    if(human_str == ""){
                                        vm.end_times[i].disabled = 1;
                                    } else {
                                        vm.end_times[i].duration = "( "+human_str+" )";
                                    }


                                } else {
                                    vm.end_times[i].duration = "";
                                }
                              //if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                            });

                            
                        }


                }


                
            }


            vm.flight_units = 
            {
                brakes_to_brakes: 0,
                airborne_times: 0,
                flight_time: 0,
                meter_units: (vm.bookout.end_tacho - vm.bookout.start_tacho)
            };

            vm.cancel_split = function(){
                vm.bookout = vm.original_bookout;
                vm.bookout.brakes_off = vm.bookout.brakes_off.time;
                vm.bookout.brakes_on = vm.bookout.brakes_on.time;
                console.log(vm.bookout);
                console.log(vm.bookout.brakes_on);
                vm.split_flight_confirmation = 0;
                vm.split_flight = 0;
                reset_split_phantom();
                // vm.split_one = {};
                // vm.split_two = {};
                process_bookout_to_bookin(vm.bookout);
                //vm.calculate_my_airborne_duration();
            }

            vm.confirm_split = function(){
                console.log("CONFIRM SPLIT");

                vm.try_split = true;

                vm.before_split_bookout = vm.bookout;
                vm.split_flight_confirmation = 1;

                vm.original_bookout = vm.bookout;
                vm.split_one.touch_and_go = vm.bookout.touch_and_go;
                vm.split_one.tng = vm.bookout.tng;
                console.log("TNG : ", vm.split_one.touch_and_go);

                vm.split_one.full_stop_landings = vm.bookout.full_stop_landings
                vm.split_one.landings = vm.bookout.landings;
                vm.split_one.remote_landings = vm.bookout.remote_landings;
                vm.split_one.pic = vm.bookout.pic;
                vm.split_one.pic_id = vm.bookout.pic_id;
                vm.split_one.put = vm.bookout.put;
                vm.split_one.put_id = vm.bookout.put_id;
                vm.split_one.payer_id = vm.bookout.payer_id;
                vm.split_one.instructor = vm.bookout.instructor;
                vm.split_one.instructor_id = vm.bookout.instructor_id;
                vm.split_one.booking = vm.bookout.booking;
                vm.split_one.booking_id = vm.bookout.booking_id;
                if(vm.bookout.course && vm.bookout.course.id){
                    vm.split_one.course_id = vm.bookout.course.id;
                }
                vm.split_one.course = vm.bookout.course;
                vm.split_one.tuition_required = vm.bookout.tuition_required;
                //vm.split_one.tuition = vm.bookout.course;
                // vm.split_one.plane = vm.bookout.plane;
                //vm.bookout.course

                vm.split_one.authorised_solo = vm.bookout.authorised_solo;
                // vm.split_one.plane = vm.bookout.plane;
                // vm.split_one.plane = vm.bookout.plane;
                // vm.split_one.plane = vm.bookout.plane;


                //UPDATE THE FLIGHT TIME UNITS NOW
                vm.flight_units.brakes_to_brakes = vm.split_one.brakes_times;

                vm.flight_units.airborne_times = vm.split_one.airborne_time;

                vm.flight_units.flight_time = vm.split_one.flight_time;

                vm.flight_units.brakes_times_rounded = vm.split_one.brakes_times_rounded;


                console.log("OLD ONE - ", vm.split_one);

                vm.bookout = vm.split_one;

                console.log("SPLIT 1 - ", vm.split_one);
                console.log("SPLIT 2 - ", vm.split_two);
                
                process_bookout_to_bookin(vm.bookout);

                console.log("new bookout = ", vm.bookout);

                //vm.calculate_invoice_for_flight();
            }
            
            vm.calculate_my_airborne_duration = function(){

                if(vm.has_used_claimed_flight) { //and not overridden??
                    //this should never happen....

                    vm.flight_units.brakes_to_brakes = vm.claimed_flight.brakes_time;
                    vm.flight_units.airborne_times = vm.claimed_flight.airborne_time;
                    vm.flight_units.flight_time = vm.claimed_flight.flight_time;
                    vm.flight_units.brakes_times_rounded = vm.claimed_flight.brakes_times_rounded;

                    vm.calculate_invoice_for_flight();
                

                } else {


                    if((vm.bookout.takeoff_time && vm.bookout.takeoff_time.time) && (vm.bookout.landing_time && vm.bookout.landing_time.time)){

                        //console.log("BOTH SET SO", vm.bookout.brakes_off.time);
                        //console.log("BOTH SET SO", vm.bookout.brakes_on.time);
                        var start_datetime = new Date();
                        var start_time = vm.bookout.takeoff_time.time.split(":");
                        start_datetime.setHours(start_time[0]);
                        start_datetime.setMinutes(start_time[1]);
                        start_datetime.setSeconds(0);


                        var end_datetime = new Date();
                        //var end_time = time.time.split(":");
                        var end_time = vm.bookout.landing_time.time.split(":");
                        end_datetime.setHours(end_time[0]);
                        end_datetime.setMinutes(end_time[1]);  
                        end_datetime.setSeconds(0);


                        var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));
                        // var human_str = get_duration_str(difference);

                        vm.flight_units.airborne_times = moment.duration(difference).asHours();
                        //console.log("HELLO DURATION CALC", vm.flight_units.brakes_to_brakes);

                        // Compute TPC flight time (takeoff to landing + 10 mins) when no fox data
                        if(is_tpc_charging() && (!vm.bookout.fox_log_id || vm.bookout.fox_log_id == 0)){
                            var tpc_end = moment(end_datetime).add(10, 'minutes');
                            var tpc_diff = moment(tpc_end.startOf('minute')).diff(moment(start_datetime).startOf('minute'));
                            vm.bookout.tpc_flight_time = moment.duration(tpc_diff).asHours();
                            console.log("TPC flight time (manual):", vm.bookout.tpc_flight_time);
                        }

                        vm.calculate_invoice_for_flight();
                        //  //console.log("HELLO DURATION CALC2", human_str);

                    }

                    if(vm.bookout.brakes_off && vm.bookout.brakes_off.time !== "" && vm.bookout.brakes_on && vm.bookout.brakes_on.time !== ""){


                        var bstart_datetime = new Date();
                        var bstart_time = vm.bookout.brakes_off.time.split(":");
                        bstart_datetime.setHours(bstart_time[0]);
                        bstart_datetime.setMinutes(bstart_time[1]);
                        bstart_datetime.setSeconds(0);


                        var bend_datetime = new Date();
                        //var end_time = time.time.split(":");
                        if(vm.bookout.brakes_on && vm.bookout.brakes_on.time){

                            var bend_time = vm.bookout.brakes_on.time.split(":");
                            bend_datetime.setHours(bend_time[0]);
                            bend_datetime.setMinutes(bend_time[1]);  
                            bend_datetime.setSeconds(0);


                            var difference = moment(moment(bend_datetime).startOf("minute")).diff(moment(bstart_datetime).startOf("minute"));
                            // var human_str = get_duration_str(difference);

                            vm.flight_units.brakes_to_brakes = moment.duration(difference).asHours();
                            //console.log("HELLO DURATION CALC", vm.flight_units.brakes_to_brakes);

                            //console.log("FLIGHT BRAKES UNITS : ", vm.flight_units.brakes_to_brakes);

                            // Compute TPC flight time from brakes times when no fox data and no takeoff/landing times available
                            if(is_tpc_charging() && (!vm.bookout.fox_log_id || vm.bookout.fox_log_id == 0)){
                                // If takeoff/landing times are set, prefer those (already computed in calculate_my_airborne_duration)
                                if(!vm.bookout.takeoff_time || !vm.bookout.takeoff_time.time || !vm.bookout.landing_time || !vm.bookout.landing_time.time){
                                    // Fallback: use brakes off to brakes on + 10 mins
                                    var tpc_end = moment(bend_datetime).add(10, 'minutes');
                                    var tpc_diff = moment(tpc_end.startOf('minute')).diff(moment(bstart_datetime).startOf('minute'));
                                    vm.bookout.tpc_flight_time = moment.duration(tpc_diff).asHours();
                                    console.log("TPC flight time (from brakes, manual):", vm.bookout.tpc_flight_time);
                                }
                            }

                            vm.calculate_invoice_for_flight();


                        }
                        

                    }

                    

                    
                }


                vm.flight_times_complete = true;

            }



            vm.update_dateTime = function(){
                //console.log("STARTED", vm.bookout.brakes_off);
                //console.log("STARTED", vm.bookout.brakes_on);
                if(vm.has_used_claimed_flight) { //and not overridden??


                    vm.flight_units.brakes_to_brakes = vm.claimed_flight.brakes_time;
                    vm.flight_units.airborne_times = vm.claimed_flight.airborne_time;
                    vm.flight_units.flight_time = vm.claimed_flight.flight_time;

                    vm.calculate_invoice_for_flight();
                
                } else {


                    if((vm.bookout.brakes_off && vm.bookout.brakes_off.time) && (vm.bookout.brakes_on && vm.bookout.brakes_on.time)){

                        //console.log("BOTH SET SO", vm.bookout.brakes_off.time);
                        //console.log("BOTH SET SO", vm.bookout.brakes_on.time);
                        var start_datetime = new Date();
                        var start_time = vm.bookout.brakes_off.time.split(":");
                        start_datetime.setHours(start_time[0]);
                        start_datetime.setMinutes(start_time[1]);
                        start_datetime.setSeconds(0);


                        var end_datetime = new Date();
                        //var end_time = time.time.split(":");
                        var end_time = vm.bookout.brakes_on.time.split(":");
                        end_datetime.setHours(end_time[0]);
                        end_datetime.setMinutes(end_time[1]);  
                        end_datetime.setSeconds(0);


                        var difference = moment(moment(end_datetime).startOf("minute")).diff(moment(start_datetime).startOf("minute"));
                        // var human_str = get_duration_str(difference);

                        vm.flight_units.brakes_to_brakes = moment.duration(difference).asHours();
                        //console.log("HELLO DURATION CALC", vm.flight_units.brakes_to_brakes);

                        // Compute TPC flight time from brakes off/on + 10 mins when no fox data
                        if(is_tpc_charging() && (!vm.bookout.fox_log_id || vm.bookout.fox_log_id == 0)){
                            var tpc_end = moment(end_datetime).add(10, 'minutes');
                            var tpc_diff = moment(tpc_end.startOf('minute')).diff(moment(start_datetime).startOf('minute'));
                            vm.bookout.tpc_flight_time = moment.duration(tpc_diff).asHours();
                            console.log("TPC flight time (update_dateTime):", vm.bookout.tpc_flight_time);
                        }

                        vm.calculate_invoice_for_flight();
                        //  //console.log("HELLO DURATION CALC2", human_str);

                    }
                }


                vm.flight_times_complete = true;

            }


            function check_relative_date(date, start_end = "start"){
                var relative = "today";
                //console.log("RELATIVE TIME CHECK", date);
                if(moment(moment(date).format("YYYY/MM/DD")).isAfter(moment().format("YYYY/MM/DD"))){
                    relative = "future";

                    //then is after today
                    // the catch is that if date == start / end date --> THEN we need to present that it is today even though it isnt - this is premise
                    // that is valid only for the "END" cases (so that we return AFTER rather than today) --> otherwise the end_times available won't reflect
                    //the fact that the start_times have been selected allowing the user to select an end time before start time (which is silly really...)

                    if(vm.bookout.start_date && vm.bookout.end_date && start_end == "end"){
                        if(moment(vm.bookout.start_date).isSame(moment(vm.bookout.end_date))){
                            relative = "after"; // because we need to act as though it is after in the clean_times (to not be able to select end < start times)
                        }
                    }
                    
                } else if(moment(date).format("YYYY/MM/DD") == moment().format("YYYY/MM/DD")){
                    //then today
                    relative = (start_end == "start") ? "today" : "after";
                } else {
                    //must be in the past...
                    relative = "past";
                }
                
                // //console.log("relative is ", relative);
                return relative;
            }

            // function add_hour_to_end(){
            //     var a = vm.bookout.start_time.time.split(":");
            //     //var b = new Date();
            //     var b = new Date(vm.bookout.start_date);
            //     b.setHours(a[0]);
            //     b.setMinutes(a[1]);
            //     b.setSeconds(0);
            //     var future = moment(b).add(1, "hour").format();
            //    // clean_times('after', 'end_times', future);
            //    //

            //      //clean_times(check_relative_date(vm.bookout.end_date, "end"), 'end_times', future);



            //     if(parseInt(a[0]) >= 23){
            //         if(moment(vm.bookout.start_date).isSame(moment(vm.bookout.end_date))){
            //              // //console.log("THIS ADD DAY");
            //             // //console.log("start", vm.bookout.start_date);
            //             // //console.log("end", vm.bookout.end_date);
            //              // //console.log("after or = 11pm - then we need to change the date that follows the same pattern");
            //             vm.bookout.end_date = new Date(moment(vm.bookout.end_date).add(1, "day").format());
            //             clean_times('future', 'end_times');

            //             //set it to 00:00 hours probably a wise thing...
            //             vm.bookout.end_time = vm.end_times[0];


            //         } 
            //     } else {
            //         clean_times('after', 'end_times', b);
            //     }

            // }

        function check_times(){

                var c = new Date();
                var a = (vm.bookout.start_time) ? vm.bookout.start_time.time.split(":") : [c.getHours(), c.getMinutes()];
                var b = new Date(vm.bookout.start_date);
                b.setHours(a[0]);
                b.setMinutes(a[1]);
                b.setSeconds(0);
                var future = moment(b).add(1, "hour").format();

                //check if the end_time is set && if the end time is > start time...
                if(start_after_end() || !vm.bookout.end_time){
                    
                    clean_times(check_relative_date(vm.bookout.end_date, "end"), 'end_times', b);

                    var id;
                    // vm.end_times.forEach(function(time, i){ 
                    //   if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                    // });
                    vm.end_times.some(function(time, i){ 
                      if(time.time == moment(future).format("H:mm")){ id = i; return i;};  
                    });

                    vm.bookout.end_time = {};
                    vm.bookout.end_time = vm.end_times[id];

                } else {
                    clean_times(check_relative_date(vm.bookout.end_date, "end"), 'end_times', b);
                }


                 //need to update the selection of the end time if this has been set
                if(vm.bookout.end_time && vm.bookout.end_time.disabled == 1){

                    var id;
                    //used to use a forEach loop but decided to run a some loop instead due to the benefit of not going through all elements
                    // vm.end_times.forEach(function(time, i){ 
                    //   if(time.time == moment(future).format("H:mm")){ id = i; return true;}; 
                    // });
                    vm.end_times.some(function(time, i){ 
                      if(time.time == moment(future).format("H:mm")){ id = i; return i;};  
                    });

                    vm.bookout.end_time = {};
                    vm.bookout.end_time = vm.end_times[id];

                }

                if(vm.bookout.start_time && vm.bookout.start_time.disabled == 1){

                    var id;
                    vm.start_times.some(function(time, i){ 
                      if(time.disabled == 0){ id = i; return i;}; 
                    });

                    vm.bookout.start_time = {};
                    vm.bookout.start_time = vm.start_times[id];

                    calculate_duration();
                }
        }




         function booking_today(){
                if(moment(vm.bookout.start_date).format("DD/MM/YYYY") == moment().format("DD/MM/YYYY")){
                    //console.log("WE ARE TODAY?");
                    clean_times('today', 'start_times');

                } else {
                    // //console.log("should get full day");
                    if(moment(vm.bookout.start_date).isAfter(moment()) ){
                        clean_times('future', 'start_times');
                    }
                }

                if(moment(vm.bookout.end_date).format("DD/MM/YYYY") == moment().format("DD/MM/YYYY")){
                    if(vm.bookout.start_time){
                       //console.log("START TIME", vm.bookout.start_time);
                        add_hour_to_end(); 
                    }
                    clean_times(check_relative_date(vm.bookout.start_date), 'end_times');
                }


                if(vm.bookout.end_date == vm.bookout.start_date){
                        // //console.log("booking today where end = start");
                        if(vm.bookout.start_time){
                            var a = vm.bookout.start_time.time.split(":");
                            var b = new Date(vm.bookout.start_date);
                            b.setHours(a[0]);
                            b.setMinutes(a[1]);
                            b.setSeconds(0);

                            //we need to check the times give
                            if(start_after_end()){
                                clean_times(check_relative_date(vm.bookout.start_date), 'start_times');
                                // //console.log("UPDATE END BITS IF START > END required?");
                                clean_times(check_relative_date(vm.bookout.end_date, "end"), 'end_times', b);
                                add_hour_to_end();
                            } else {
                                // //console.log("UPDATE END BITS IF START > END 2", check_relative_date(vm.bookout.start_date, "end"));
                                clean_times(check_relative_date(vm.bookout.end_date, "end"), 'end_times', b);
                            }


                        }
                }

            }

            // clean_times('today', 'start_times');
            booking_today();


        $scope.update_dateTime = function(which_update){

            //console.log("UPDATE TIME HERE", which_update);

            switch(which_update){

               

                case 'start_time':

                    //do we need to clean the times? if so.. 
                    booking_today();

                    check_times();

                    //we need to calculate the time in between the start and the end!
                    calculate_duration();
                    

                break;

                case 'end_time':
                    check_times();

                break;

                case 'edit':

                    // //this is the edit function that needs to be setup.
                    // booking_today();

                    // //number 1 = we have set start and end of the current date....
                    // // setTimeout(function(){
                    // //     check_times();
                    // //     // calculate_duration();
                    // // }, 5000);
                    // //console.log("ASD ",vm.bookout.start_date);
                    // // clean_times(check_relative_date(vm.bookout.start_date), 'start_times');
                    // check_times();
                    // calculate_duration();

                    booking_today();

                    clean_times(check_relative_date(vm.bookout.start_date), 'start_times');

                    check_times();

                    calculate_duration();

                    setTimeout(function(){
                        //do we need to clean the times? if so.. 
                        // pre_select_value_id("start_times", vm.bookout.start_time);
                        pre_select_value_id();
                        //we need to calculate the time in between the start and the end!
                    }, 500);




                    //we need to set the previously selected plane here...


                break;

            }


            //an update on the form would require an update of the plane / waiting lists available
          


        }



        function start_after_end(){
                var start_after_end = false;
                if(vm.bookout.end_time){
                    // //console.log("START AFTER END LOOP");
                    var start_datetime = new Date(vm.bookout.start_date);
                    var start_time = vm.bookout.start_time.time.split(":");
                    start_datetime.setHours(start_time[0]);
                    start_datetime.setMinutes(start_time[1]);
                    start_datetime.setSeconds(0);

                    var end_datetime = new Date(vm.bookout.end_date);
                    var end_time = vm.bookout.end_time.time.split(":");
                    end_datetime.setHours(end_time[0]);
                    end_datetime.setMinutes(end_time[1]);
                    end_datetime.setSeconds(0);

                    if(moment(start_datetime).isAfter(moment(end_datetime)) || moment(start_datetime).isSame(end_datetime) || end_datetime == start_datetime){
                        start_after_end = true;
                    }


                }
                return start_after_end;
        }

        figure_out_steps();
        init_times();

        switch($state.current.data.action){
            case "add":

                //console.log("bookout", $stateParams.id);
                //so now we can load the BOOKING with this ID, and therefore can sort it all out :)
                // let us preload the content required from the booking - fetch the booking
                //console.log("FETCH THE BOOKING");

                BookingService.GetForBookIn($stateParams.id)
                 .then(function (data) {
                    console.log("data is : ", data);
                    if(data.success){
                        //console.log("success");
                        

                        if(data.bookout.booked_in == 1){
                            ToastService.warning('Already Booked', 'It appears that you have already booked this flight back in.');
                            $state.go('dashboard.my_account', {}, { reload: true });
                        }

                        vm.original_bookout = data.bookout;
                        vm.bookout = data.bookout;

                        vm.claim_a_flight = data.unclaimed;
                        // split flights: the other half (part 1 when booking in part 2)
                        vm.split_prev_leg = data.split_prev_leg || null;
                        vm.split_next_leg = data.split_next_leg || null;
                        // BookingService.GetUnclaimedFlights(vm.bookout.plane_id).then(function (data) {
                        //         ////console.log("data is : ", data);
                        //         if(data.success){
                        //             console.log(data);
                        //         }
                        //     });


                        // FoxService.GetFoxEntriesByPlane(vm.bookout.plane_id)
                        // .then(function (data) {
                        //     if(data.success){
                        //         console.log(data);
                        //         vm.claim_a_flight = data.to_claim;
                        //     }

                        // });

                        //temporary bits to overcome the start and end times issues...
                        vm.bookout.start_date = new Date("2100/07/26");
                        vm.bookout.end_date = new Date("2100/07/26");
                        //console.log("RAW DATA HERE : ", data);
                        // MemberService.GetAllByPics(data.bookout.club_id, vm.user.id)

                        MemberService.GetAllByPicsBookinout(vm.bookout.booking_id, vm.bookout.club_id, vm.user.id, 1)
                            .then(function (pics) {
                                    vm.pics = tagMemberSource(pics);
                                    console.log("PICS: ", vm.pics);
                                    process_bookout_to_bookin(data.bookout);
                                    preselect_split_leg_crew(data.bookout);
                            });

                       MemberService.GetAllByClubInstructor(vm.bookout.club_id, vm.user.id)
                            .then(function (instructors) {
                                    vm.instructors = tagMemberSource(instructors.instructors);
                                    //process_bookout_to_bookin(data.bookout);
                            });


                        PackageService.GetPackagesForBookout(vm.bookout.id)
                            .then(function (data) {
                            // IF IT HAS A PACKAGE ID --> THEN WE NEED TO CHECK IT PUT THE CORRECT PAYMENT INFORMATION THERE
                                //console.log("BOOKOUT PACKAGE", data);
                                //console.log("BOOKOUT PACKAGE", data.packages);
                                vm.packages = data.packages;
                            });

                            // if(vm.bookout.put_id > 0){
                            //     vm.bookout.payer_id = vm.bookout.put_id;
                            // } else {
                            //     vm.bookout.payer_id = vm.bookout.pic_id;
                            // }

                            if(vm.bookout.payer_id == 0){
                                if(vm.bookout.pic_id !== 0 && vm.bookout.pic_id !== vm.bookout.instructor_id){
                                    vm.bookout.payer_id = vm.bookout.pic_id; //PIC is student supervised or otherwise solo
                                } else if((vm.bookout.instructor_id > 0 && vm.bookout.put_id > 0) || vm.bookout.instructor_id > 0 && vm.bookout.user_id > 0){
                                    vm.bookout.payer_id = (vm.bookout.put_id > 0)? vm.bookout.put_id : vm.bookout.user_id; //put always pays
                                } else if(vm.bookout.put_id > 0){
                                    vm.bookout.payer_id = vm.bookout.put_id;
                                } else if(vm.bookout.put_id == 0 && vm.bookout.user_id == 0){
                                    vm.bookout.payer_id = vm.bookout.pic_id;
                                } else {
                                    if(vm.bookout.instructor_id == 0){
                                        vm.bookout.payer_id = vm.bookout.pic_id;
                                    }
                                    if(vm.bookout.payer_id == 0){
                                        ToastService.warning('Payer Required', 'Please select a student or person paying for this flight');
                                    }
                                }
                            }




                    } else {
                        // GET plane_log_sheets/{id} refused (FORBIDDEN: not on the flight and not a
                        // current member / staff of its club — BACKEND_BOOKOUT_PILOT_CHECKS_GUIDE.md §15)
                        // or the sheet is gone (NOT_FOUND): say so and leave the empty form.
                        ToastService.warning('Flight not available', (data && data.message) || 'This flight could not be loaded.');
                        $state.go('dashboard.my_account');
                    }
                });

                
            break;
            case "edit":

            



            break;
            case "list":

             


            break;
            default:
                //console.log("none of the above... redirect somewhere?");
            break;
        }  
      

        vm.get_package_html = function(pack_obj){
            var used_on = "";
            for(var i=0;i<pack_obj.aircraft.length;i++){
                used_on = used_on + " " + pack_obj.aircraft[i].registration +" ("+ pack_obj.aircraft[i].plane_type +") <br />";
            }
            var text = "";
            if(pack_obj.validity == 0){
               text = "Package purchased on: "+moment(pack_obj.created_at).format("D MMM Y")+"<br /> Package does not expire <br /> To be used on:<br />";
            } else {
               text = "Package purchased on: "+moment(pack_obj.created_at).format("D MMM Y")+"<br /> Package expires on: "+ moment(pack_obj.created_at).add(pack_obj.validity, "days").format("D MMM Y") +" <br /> To be used on:<br />";
            }
    
            return text+used_on;

        }

        vm.this_was_a_supervised_solo = function(){
            vm.this_was_supervised_solo = !vm.this_was_supervised_solo;
            //pic probably is the payer
            if(vm.this_was_supervised_solo){
                vm.bookout.payer_id = vm.bookout.pic_id;
            } else if(vm.bookout.put_id > 0) {
                vm.bookout.payer_id = vm.bookout.put_id;
            } else if(vm.bookout.user_id > 0){
                vm.bookout.payer_id = vm.bookout.user_id;
            }

            // if(vm.complete_flight && vm.){
            //     vm.complete_this_flight();
            // }

        }

        // ── Student solo: send / stand down ─────────────────────────────
        // Activates (or closes) the provisional STUDENT SOLO airfield
        // bookout created at book-out. The gate re-runs the pre-solo checks
        // per club policy; a 'pilot_checks' block is shown inline with a
        // Force option for managers. Standing down is deliberately
        // friction-free — not going solo is completely normal.
        vm.solo_send = { working: false, failures: [], can_force: false };

        // Friendly next-step per unmet-requirement state (failures now carry
        // `state` — BACKEND_PRE_SOLO_COURSE_REQUIREMENTS_GUIDE.md §4.4).
        vm.soloStateAction = function(state){
            switch (state) {
                case 'pending_review':              return 'Review the questionnaire with the student, then send solo again';
                case 'in_progress':                 return 'The questionnaire was started but never submitted';
                case 'not_attempted':               return 'The linked questionnaire/exam has not been attempted';
                case 'below_min_score':             return 'The pass mark was not reached';
                case 'not_passed':                  return 'No passing exam result is recorded';
                case 'no_medical':                  return 'No acceptable medical on record';
                case 'medical_expired':             return 'The medical has expired';
                case 'medical_class_not_accepted':  return 'The medical held is not an accepted class for this course';
                case 'medical_limitation':          return 'The medical has a limitation (OSL) that rules out solo flight';
                case 'not_signed_off':              return 'Needs an instructor sign-off on the student record';
                default:                            return '';
            }
        };

        // A questionnaire is sat submitted-but-unreviewed — jump to the
        // student's attempts so it can be reviewed on the spot.
        vm.soloReviewStudent = function(){
            var student_id = vm.bookout.put_id || vm.bookout.pic_id;
            if (!student_id) { return; }
            $state.go('dashboard.manage_user.student_questionnaires', { student_id: student_id });
        };

        vm.send_solo = function(force){
            if (vm.solo_send.working) { return; }
            vm.solo_send.working = true;
            var opts = {};
            if (force) { opts.force_override = 1; }
            BookoutService.SendSolo(vm.bookout.id, opts).then(function(data){
                vm.solo_send.working = false;
                if (data && data.success){
                    vm.solo_send.failures = [];
                    vm.solo_send.can_force = false;
                    vm.bookout.solo_sent_at = new Date();
                    vm.bookout.authorised_by = data.authorised_by;
                    ToastService.success('Solo Sent!', 'Student solo confirmed — the airfield display has been updated. Have a great flight!');
                } else if (data && data.reason === 'pilot_checks'){
                    vm.solo_send.failures = data.failures || [{ message: data.message || 'The pre-solo checks did not pass.' }];
                    vm.solo_send.can_force = data.can_force_override === true;
                    ToastService.warning('Solo Blocked', data.message || 'The pre-solo checks did not pass — see the details on screen.');
                } else {
                    ToastService.error('Solo Not Sent', (data && data.message) || 'Could not send the solo — please try again.');
                }
            });
        };

        vm.cancel_solo = function(){
            if (vm.solo_send.working) { return; }
            vm.solo_send.working = true;
            BookoutService.CancelSolo(vm.bookout.id).then(function(data){
                vm.solo_send.working = false;
                if (data && data.success){
                    vm.solo_send.failures = [];
                    vm.bookout.solo_sent_at = null;
                    vm.bookout.solo_intent = null;
                    ToastService.success('Solo Stood Down', 'No problem — the planned solo has been removed from the airfield display.');
                } else {
                    ToastService.error('Not Stood Down', (data && data.message) || 'Could not stand the solo down — please try again.');
                }
            });
        };

        vm.picIsInstructor = function(){
            return !!(vm.bookout && vm.bookout.pic && vm.bookout.pic.instructor == 1);
        };

        // A student (non-instructor) as PIC on an instructional flight = an AUTHORISED
        // STUDENT SOLO: the student stays PIC, the chosen instructor authorised and
        // supervised it (authorised_solo / authorised_by) and gets the debrief. Defaults
        // the authoriser to the logged-in user when they instruct at this club.
        function enter_student_solo_mode(){
            vm.this_was_supervised_solo = true;
            vm.bookout.put_id = 0;
            vm.bookout.put = {};
            vm.bookout.payer_id = vm.bookout.pic_id || vm.bookout.payer_id;
            if(!(vm.bookout.instructor_id > 0) || vm.bookout.instructor_id == vm.bookout.pic_id){
                var me = (vm.instructors || []).find(function(i){ return i.user_id === vm.user.id; });
                if(me){
                    vm.bookout.instructor = me;
                    vm.bookout.instructor_id = me.user_id;
                } else {
                    vm.bookout.instructor = {};
                    vm.bookout.instructor_id = 0;
                }
            }
        }

        vm.this_was_instructional_claim = function(){
            //toggle as it worked
            vm.this_claim_was_instructional = !vm.this_claim_was_instructional;
            vm.complete_flight = false;
            if(vm.this_claim_was_instructional){

                vm.ignore_next_tuition_change = true;

                if(!vm.picIsInstructor()){
                    enter_student_solo_mode();
                } else {
                    //then PIC is the INSTRUCTOR
                    //vm.bookout.instructor_id = vm.bookout.pic.user_id;
                    vm.bookout.payer_id = vm.bookout.put_id;

                    if(vm.bookout.instructor_id == 0 && (vm.bookout.pic && vm.bookout.pic.user_id > 0)){
                        vm.bookout.instructor_id = vm.bookout.pic.user_id;
                    }
                }

                preselect_course_and_tuition();

            } else {
                vm.bookout.put_id = 0;
                vm.bookout.put = {};
                vm.bookout.instructor_id = 0;
                // off means off: an authorised solo left switched on made a plain hire demand an authorising instructor (owner 9 Nov)
                vm.this_was_supervised_solo = false;
                if(vm.bookout.pic_id > 0){
                    vm.bookout.payer_id = vm.bookout.pic_id;
                } else if(vm.bookout.user_id > 0) {
                    vm.bookout.payer_id = vm.bookout.user_id;
                } else {
                    //alert("It appears that no payer ID has been set yet.");
                }
            }

            vm.calculate_invoice_for_flight();

            // if(vm.complete_flight){
            //     vm.complete_this_flight();
            // }

        }


        // ── Part 2 of a split flight: quick crew switches ───────────────
        // The row already carries the crew chosen at the split (crew_mode);
        // these flip it on the form without re-picking everyone by hand.
        vm.split_prev_leg = null;
        vm.split_next_leg = null;
        vm.split_leg_student_id = function(){
            var prev = vm.split_prev_leg || {};
            return (prev.put_id > 0) ? prev.put_id : ((prev.authorised_solo == 1 && prev.pic_id > 0) ? prev.pic_id : 0);
        };
        vm.split_leg_use_solo = function(){
            var student_id = vm.split_leg_student_id();
            var student = (vm.pics || []).find(function(p){ return p.user_id === student_id; });
            if(!student){
                ToastService.warning('Student Not Found', 'The student from part 1 is not in the member list here — please pick the pilot in command by hand.');
                return;
            }
            vm.bookout.pic = student;
            vm.bookout.pic_id = student.user_id;
            vm.this_claim_was_instructional = true;
            enter_student_solo_mode();
            var prev_instr = (vm.instructors || []).find(function(i){ return i.user_id === vm.split_prev_leg.instructor_id; });
            if(prev_instr){
                vm.bookout.instructor = prev_instr;
                vm.bookout.instructor_id = prev_instr.user_id;
            }
            vm.bookout.authorised_solo = true;
            vm.bookout.payer_id = student.user_id;
            preselect_course_and_tuition();
            vm.calculate_invoice_for_flight();
        };
        vm.split_leg_use_same = function(){
            var prev = vm.split_prev_leg || {};
            var pic = (vm.pics || []).find(function(p){ return p.user_id === prev.pic_id; });
            var put = (vm.pics || []).find(function(p){ return p.user_id === prev.put_id; });
            var instr = (vm.instructors || []).find(function(i){ return i.user_id === prev.instructor_id; });
            vm.this_was_supervised_solo = false;
            vm.bookout.authorised_solo = false;
            if(pic){ vm.bookout.pic = pic; vm.bookout.pic_id = pic.user_id; }
            if(put){ vm.bookout.put = put; vm.bookout.put_id = put.user_id; } else { vm.bookout.put = {}; vm.bookout.put_id = 0; }
            if(instr){ vm.bookout.instructor = instr; vm.bookout.instructor_id = instr.user_id; } else { vm.bookout.instructor = {}; vm.bookout.instructor_id = 0; }
            vm.this_claim_was_instructional = (vm.bookout.put_id > 0 || vm.bookout.instructor_id > 0);
            vm.bookout.payer_id = (vm.bookout.put_id > 0) ? vm.bookout.put_id : (vm.bookout.pic_id || vm.bookout.payer_id);
            if(vm.this_claim_was_instructional){ preselect_course_and_tuition(); }
            vm.calculate_invoice_for_flight();
        };
        // Self-hire: the leg-1 student flew on alone as a licence holder — an
        // ordinary hire, no instructor, no training record (crew_mode 'hire').
        vm.split_leg_use_hire = function(){
            var student_id = vm.split_leg_student_id();
            var student = (vm.pics || []).find(function(p){ return p.user_id === student_id; });
            if(!student){
                ToastService.warning('Pilot Not Found', 'The pilot from part 1 is not in the member list here — please pick the pilot in command by hand.');
                return;
            }
            vm.bookout.pic = student;
            vm.bookout.pic_id = student.user_id;
            vm.this_claim_was_instructional = false;
            vm.this_was_supervised_solo = false;
            vm.bookout.authorised_solo = false;
            vm.bookout.put = {};
            vm.bookout.put_id = 0;
            vm.bookout.instructor = {};
            vm.bookout.instructor_id = 0;
            vm.bookout.course = {};
            vm.bookout.course_id = 0;
            vm.bookout.tuition_required = {};
            vm.bookout.tuition_id = 0;
            vm.bookout.payer_id = student.user_id;
            vm.calculate_invoice_for_flight();
        };
        // Which choice reflects the form right now (solo > hire > same > none)
        vm.split_leg_is_solo = function(){ return !!vm.this_was_supervised_solo; };
        vm.split_leg_is_hire = function(){
            var student_id = vm.split_leg_student_id();
            return !!(student_id > 0 && vm.bookout && vm.bookout.pic_id == student_id
                && !vm.this_claim_was_instructional && !vm.this_was_supervised_solo);
        };
        vm.split_leg_is_same = function(){
            var prev = vm.split_prev_leg || {};
            return !!(prev.pic_id > 0 && vm.bookout && vm.bookout.pic_id == prev.pic_id
                && !vm.this_was_supervised_solo && !vm.split_leg_is_hire());
        };
        vm.split_leg_student_name = function(){
            var prev = vm.split_prev_leg || {};
            if(prev.put_first_name){ return prev.put_first_name; }
            if(prev.authorised_solo == 1 && prev.pic_first_name){ return prev.pic_first_name; }
            return 'the student';
        };
        // On load: when the backend tells us which crew the split chose
        // (split_prev_leg.crew_mode / bookout crew_mode — tolerated when
        // absent), start from that choice rather than whatever the row carried.
        // The row itself already reflects 'solo' (authorised_solo + instructor)
        // and 'other' (no crew), so only a mismatch is acted on.
        function preselect_split_leg_crew(bookout){
            if(!vm.split_prev_leg){ return; }
            var prev = vm.split_prev_leg || {};
            var row = bookout || {};
            var mode = prev.crew_mode || row.crew_mode || row.split_crew_mode || '';
            if(!mode && row.tpc_split_mode == 'dual_to_solo'){ mode = 'solo'; }
            mode = String(mode).toLowerCase();
            if(mode == 'solo' && !vm.split_leg_is_solo() && vm.split_leg_student_id() > 0){
                vm.split_leg_use_solo();
            } else if(mode == 'hire' && !vm.split_leg_is_hire() && vm.split_leg_student_id() > 0){
                vm.split_leg_use_hire();
            } else if(mode == 'same' && !vm.split_leg_is_same()){
                vm.split_leg_use_same();
            }
            // 'other' / unknown: leave the row as the backend set it
        }

        // vm.convert_decimal_to_hours = function(decimal_time){
        //     var temp = new Array();
        //     temp = decimal_time.toString().split('.');
            
        //     var hours = temp[0];
        //     if(hours < 10){
        //         hours = "0"+hours;
        //     }
        //     if(temp[1]){
        //        var minutes = 100 / temp[1];
        //         minutes = Math.round(60 / minutes); 

        //         if(minutes < 10){
        //             minutes = "0"+minutes;
        //         }
        //     } else {
        //         minutes = "00"
        //     }

        //     return hours + ':' + minutes;
        // }



        $scope.applyFilter = function(model, filter) {
            if(filter){

                var pieces = filter.split(':');

                var filterName = pieces[0];

                var params = [model];

                if(pieces.length>1){
                    
                    // //console.log("hello", pieces.slice(1).join(":"));
                    if(filterName.toLowerCase() == "date"){
                       params.push( pieces.slice(1).join(":") );
                    }
                    //params = params.slice(1, -1);
                    // //console.log("contact it", params);

                } else {
                    params = params.concat(pieces.slice(1));
                }

                return $filter(filterName).apply(this,params);
            }else{
                return model;
            }
        }

        vm.add_defect = function(){


            var obj = {
                club_id: vm.bookout.club_id,
                user_id: vm.bookout.user_id,
                plane_id: vm.bookout.plane_id,
                defect: vm.defect,
                severity: vm.defect_severity.title,
                status: "open"
            }

            

        
            PlaneService.AddDefect(obj)
             .then(function (data) {
                    ////console.log("data is : ", data);
                    data.item.can_delete = true;

                   vm.reported_defects.push(data.item);

                   vm.defect = "";
                   vm.defect_severity = "";
                });

        }

        vm.delete_defect = function(id){
            //console.log("UNDO DEFECT ID ", id);

            PlaneService.DeleteDefect(id)
            .then(function (data) {
                    ////console.log("data is : ", data);
                   
                    PlaneService.GetOpenIssues(vm.bookout.plane_id)
                    .then(function (data) {
                            ////console.log("data is : ", data);
                           vm.reported_defects = data;
                        });


                });

        }

        vm.tacho_error_highlight = false;

        vm.check_tacho_bigger = function(){

         if(vm.bookout.start_tacho >= vm.bookout.end_tacho){
                    ToastService.warning('Tacho Error', 'Please check start and end tacho. You cannot end on a smaller tacho.');
                    vm.tacho_error_highlight = true;
                } else {
                    vm.tacho_error_highlight = false;
                }

         }


        // ── Billing-unit helpers (§3 FRONTEND_CHARGE_TYPES_AND_TIMES_GUIDE.md) ──
        // Mirrors backend PlaneLogSheets::billable_units: whole minutes billed as decimal
        // hours, durations wrap past midnight, 00:00:00 / empty = unrecorded -> fallback.

        function is_tpc_charging(){
            return !!(vm.bookout && vm.bookout.plane_charges &&
                   (vm.bookout.plane_charges.tpc_aircraft_surchages ||
                    vm.bookout.plane_charges.charge_type == "airborne_plus_allowance"));
        }

        // Human-readable name for the invoice line title ("Aircraft <label> Charge") and
        // the book-in summary. "tacho" must stay verbatim — the view's tacho-fields gate
        // compares plane_charge_type == 'tacho'.
        function charge_type_label(charge_type){
            switch(charge_type){
                case "brakes_exact":            return "brakes off to brakes on (actual)";
                case "brakes":
                case "flight":
                case "brakes_rounded":          return "brakes off to brakes on (rounded)";
                case "airborne_actual":         return "airborne (recorded)";
                case "flight_exact":            return "takeoff to landing (actual)";
                case "airborne":
                case "flight_rounded":          return "takeoff to landing (rounded)";
                case "airborne_plus_allowance": return "airborne + taxi allowance";
                default:                        return charge_type; // tacho, hobbs
            }
        }

        function recorded_time(t){
            if(t && t.time !== undefined){ t = t.time; }
            if(!t || t === "00:00:00" || t === "00:00"){ return null; }
            return t;
        }

        function clock_hours(from, to){
            var mins = minutesBetween(from, to); // datetime.js global: nearest-minute ends, midnight wrap
            return (mins === null) ? null : (mins / 60);
        }

        function nearest_five(t){
            t = recorded_time(t);
            if(t === null){ return null; }
            var mins = minutesBetween("00:00", t);
            if(mins === null){ return null; }
            var rounded = ((mins % 5) >= 2.5) ? (Math.floor(mins / 5) * 5 + 5) : (Math.floor(mins / 5) * 5);
            rounded = rounded % (24 * 60);
            return ("0" + Math.floor(rounded / 60)).slice(-2) + ":" + ("0" + (rounded % 60)).slice(-2);
        }

        function billable_units(charge_type){
            var cf = (vm.claimed_flight && vm.claimed_flight !== null) ? vm.claimed_flight : {};
            var fu = vm.flight_units || {};

            var brakes_off = recorded_time(cf.brakes_off) || recorded_time(vm.bookout.brakes_off);
            var brakes_on  = recorded_time(cf.brakes_on)  || recorded_time(vm.bookout.brakes_on);
            var takeoff    = recorded_time(cf.takeoff_time) || recorded_time(vm.bookout.takeoff_time);
            var landing    = recorded_time(cf.landing_time) || recorded_time(vm.bookout.landing_time);
            var takeoff_r  = recorded_time(cf.takeoff_rounded) || recorded_time(vm.bookout.takeoff_rounded) || nearest_five(takeoff);
            var landing_r  = recorded_time(cf.landing_rounded) || recorded_time(vm.bookout.landing_rounded) || nearest_five(landing);

            var hours;

            switch(charge_type){

                case "brakes_exact":
                    hours = clock_hours(brakes_off, brakes_on);
                    if(hours === null){
                        console.log("brakes_exact: no recorded brakes times - using stored brakes hours");
                        hours = parseFloat(fu.brakes_to_brakes || cf.brakes_time || vm.bookout.brakes_times) || 0;
                    }
                    return hours;

                case "brakes":         // legacy alias
                case "flight":         // legacy alias - "flight time" = block time (EASA)
                case "brakes_rounded":
                    hours = parseFloat(fu.brakes_times_rounded || cf.brakes_times_rounded || vm.bookout.brakes_times_rounded);
                    if(isNaN(hours) || hours <= 0){
                        hours = clock_hours(nearest_five(brakes_off), nearest_five(brakes_on));
                    }
                    if(hours === null || isNaN(hours)){
                        console.log("brakes_rounded: no rounded data - falling back to exact brakes hours");
                        hours = parseFloat(fu.brakes_to_brakes) || 0;
                    }
                    return hours;

                case "airborne_actual":
                    hours = parseFloat(cf.airborne_time !== undefined ? cf.airborne_time : fu.airborne_times);
                    if(!isNaN(hours) && hours > 0){ return hours; }
                    hours = clock_hours(takeoff, landing);
                    return (hours === null) ? 0 : hours;

                case "flight_exact":
                    hours = clock_hours(takeoff, landing);
                    if(hours === null){
                        console.log("flight_exact: no recorded takeoff/landing - using stored airborne hours");
                        hours = parseFloat(cf.airborne_time || fu.airborne_times) || 0;
                    }
                    return hours;

                case "airborne":       // legacy alias
                case "flight_rounded":
                    hours = clock_hours(takeoff_r, landing_r); // NEVER the flight_time column (block time)
                    if(hours === null){
                        hours = parseFloat(cf.airborne_rounded || vm.bookout.airborne_rounded) || 0;
                    }
                    return hours;

                case "airborne_plus_allowance":
                    // normally handled via the TPC branch before this is called - kept for safety
                    return parseFloat(vm.bookout.tpc_flight_time) || 0;

                default:               // tacho, hobbs, empty/unknown - meter difference
                    return (vm.bookout.end_tacho - vm.bookout.start_tacho);
            }
        }

        vm.calculate_invoice_for_flight = function(){
             console.log("RUN CALCULATION", vm.flight_units);
            //vm.flight_units where the units are stored
            if(vm.free_flight){
                if(vm.bookout.plane_charges){
                    vm.bookout.plane_charges.charge_rate_unit = 0;
                    vm.bookout.plane_charges.surcharge_fee = 0;
                    vm.bookout.plane_charges.landing_fee = 0;
                    vm.bookout.plane_charges.touch_and_go_fee = 0;
                }
                
                if(vm.bookout.tuition_charges){
                    vm.bookout.tuition_charges.price = 0;
                }
                
            }

            //vm.bookout.plane_cha
                // rges where th
                // console.lkogog, tpc_flight_time()e fees are stored
            var plane_units = 0;

            // §3 charging bases - one path for claimed and manual flights; billable_units
            // reads claimed-flight data first and falls back to the manually entered times.
            if(is_tpc_charging()){
                console.log("TPC / airborne_plus_allowance UNITS");
                plane_units = vm.bookout.tpc_flight_time;
            } else {
                plane_units = billable_units(vm.bookout.plane_charges.charge_type);
            }

            
            if((!vm.flight_units.brakes_to_brakes || vm.flight_units.brakes_to_brakes == 0) && vm.bookout.brakes_times && vm.bookout.brakes_times > 0){
                console.log("force it again");
                vm.flight_units.brakes_to_brakes = vm.bookout.brakes_times;
            }


            console.log(vm.bookout.plane_charges.tpc_aircraft_surchages);
            console.log("plane units 2: ", plane_units);
            vm.package_removed = [];
            vm.package_used = false;

            if(vm.packages && vm.packages.length > 0){

                for(var i=0;i<vm.packages.length;i++){
                                
                    vm.package_used = true;

                    if(vm.bookout.instructor_id && vm.bookout.instructor_id > 0){
                        //then its dual
                        if(vm.packages[i].remaining_hours_dual && vm.packages[i].remaining_hours_dual > 0){
                            if(plane_units < vm.packages[i].remaining_hours_dual){

                                var rem = vm.packages[i].remaining_hours_dual - plane_units;
                                vm.package_removed.push({solo_dual: "dual", title: vm.packages[i].title, member_packages_id: vm.packages[i].id, hours_dual_before: vm.packages[i].remaining_hours_dual, hours_dual_spent: plane_units, hours_dual_remaining_after: rem, hours_solo_remaining_after: vm.packages[i].remaining_hours_solo, package_id: vm.packages[i].package_id});
                                plane_units = 0;

                                break;
                            } else {

                                vm.package_removed.push({solo_dual: "dual", title: vm.packages[i].title, member_packages_id: vm.packages[i].id, hours_dual_before: vm.packages[i].remaining_hours_dual, hours_dual_spent: vm.packages[i].remaining_hours_dual, hours_dual_remaining_after: 0, hours_solo_remaining_after: vm.packages[i].remaining_hours_solo, package_id: vm.packages[i].package_id});
                                plane_units = plane_units - vm.packages[i].remaining_hours_dual;

                            }

                        }

                    } else {
                        //then its solo
                        if(vm.packages[i].remaining_hours_solo && vm.packages[i].remaining_hours_solo > 0){
                             if(plane_units < vm.packages[i].remaining_hours_solo){

                                var rem = vm.packages[i].remaining_hours_solo - plane_units;
                                vm.package_removed.push({solo_dual: "solo", title: vm.packages[i].title, member_packages_id: vm.packages[i].id, hours_solo_before: vm.packages[i].remaining_hours_solo, hours_solo_spent: plane_units, hours_solo_remaining_after: rem, hours_dual_remaining_after: vm.packages[i].remaining_hours_dual, package_id: vm.packages[i].package_id });
                                plane_units = 0;

                                break;
                            } else {

                                vm.package_removed.push({solo_dual: "solo", title: vm.packages[i].title, member_packages_id: vm.packages[i].id, hours_solo_before: vm.packages[i].remaining_hours_solo, hours_solo_spent: vm.packages[i].remaining_hours_solo, hours_solo_remaining_after: 0, hours_dual_remaining_after: vm.packages[i].remaining_hours_dual, package_id: vm.packages[i].package_id });
                                plane_units = plane_units - vm.packages[i].remaining_hours_solo;
                                
                            }

                        }

                    }

                }

            }    

            //console.log("charge rate: ", vm.bookout.plane_charges.charge_rate_unit);
            //console.log("plane_units: ", plane_units);
            var plane_total = (vm.bookout.plane_charges.charge_rate_unit * plane_units);
            //console.log("plane_total", plane_total);



            //plane surchages::::
            var surcharge_units = 0;
            if(vm.bookout.plane_charges.surcharge_type == "flight" || vm.bookout.plane_charges.surcharge_type == "taxi"){
                //then the units relate to the entered numbers:
                surcharge_units = 1;
            } else if(vm.bookout.plane_charges.surcharge_type !== "none") {
                //then the units are based on the plane units
                surcharge_units = plane_units;
            }

            var surcharge_total = (vm.bookout.plane_charges.surcharge_fee * surcharge_units);


            //landings and touch and goes etc...
            if(vm.bookout.landings < 0){
                vm.bookout.landings = 1;
            }
            var landing_units = vm.bookout.landings | 0;
            var landings_total = (landing_units * vm.bookout.plane_charges.landing_fee);

            if(vm.bookout.tng < 0){
                vm.bookout.tng = 1;
            }
            var tg_units = vm.bookout.tng | 0;
            var tng_total = (tg_units * vm.bookout.plane_charges.touch_and_go_fee);

            var tuition_charge_type = "none";
            var tuition_price = 0;
            var tuition_total = 0;
            var tuition_units = 0;

            if(!vm.packages || vm.packages.length == 0 || plane_units > 0){


                //TUITION CHARGES
                
                if(vm.bookout.instructor_id > 0 && vm.bookout.tuition_id > 0 && vm.bookout.tuition_charges){

                    tuition_charge_type = vm.bookout.tuition_charges.charge_type;
                    tuition_price = vm.bookout.tuition_charges.price;

                    if(tuition_charge_type == "brakes"){
                        tuition_units = vm.flight_units.brakes_to_brakes;
                        tuition_charge_type = "brakes off to brakes on hours";
                    } else if(tuition_charge_type == "brakes_rounded"){
                        tuition_units = vm.flight_units.brakes_times_rounded;
                        tuition_charge_type = "rounded brakes off to brakes on hours";
                    } else if(tuition_charge_type == "plane"){
                        tuition_units = plane_units;//(vm.bookout.end_tacho - vm.bookout.start_tacho);
                        tuition_charge_type = "plane units";
                    } else if(tuition_charge_type == "session"){
                        tuition_units = 1;
                        tuition_charge_type = "session";
                    }

                    tuition_total = (tuition_units * tuition_price);

                }


            }

            var total_to_remove = 0;
            var receipts = [];
            //need to process the reductions due to the receipts...
            if(vm.lubricant_receipts && vm.lubricant_receipts.length > 0){
                for(var i = 0;i<vm.lubricant_receipts.length;i++){

                    if(vm.lubricant_receipts[i].reimbursement == 1){
                        receipts.push(vm.lubricant_receipts[i]);
                        total_to_remove = Number.parseFloat(Number.parseFloat(total_to_remove) + Number.parseFloat(vm.lubricant_receipts[i].reimbursed_amount));
                    }

                } 
            }
            

            // //console.log("CALC HERE", total_to_remove);






            var total = (plane_total + surcharge_total + landings_total + tng_total + tuition_total - total_to_remove);
            // //console.log("plane_total plane_total", plane_total);
            // //console.log("plane_total surcharge_total", surcharge_total);
            // //console.log("plane_total landings_total", landings_total);
            // //console.log("plane_total tng_total", tng_total);
            // //console.log("plane_total tuition_total", tuition_total);
            // //console.log("plane_total total_to_remove", total_to_remove);

            vm.invoice_totals = vm.previous_total + total;

            vm.send.amount = vm.invoice_totals * 100;

            vm.plane_charges = {
                plane_charge_type: charge_type_label(vm.bookout.plane_charges.charge_type),
                plane_unit_price: vm.bookout.plane_charges.charge_rate_unit,
                plane_units: plane_units,
                plane_total: plane_total,
                surcharge_charge_type: vm.bookout.plane_charges.surcharge_type,
                surcharge_unit_price: vm.bookout.plane_charges.surcharge_fee,
                surcharge_units: surcharge_units,
                surcharge_total: surcharge_total,
                landing_units: landing_units,
                landing_unit_price: vm.bookout.plane_charges.landing_fee,
                landing_total: landings_total,
                tng_units: tg_units,
                tng_unit_price: vm.bookout.plane_charges.touch_and_go_fee,
                tng_total: tng_total,
                tuition_charge_type: tuition_charge_type,
                tuition_unit_price: tuition_price,
                tuition_units: tuition_units,
                tuition_total: tuition_total,
                receipts: receipts,
                total: total
            };

            //vm.bookout.tuition_charges


            vm.calculated_invoice = true;

        }

        vm.instructor_charges = []; 


        // vm.update_book_in_options = function(){
        //     vm.complete_flight = ( (vm.bookout.flight_type.title !== "Local" && vm.bookout.to_airfield.id !== vm.bookout.home_airport_id) || vm.bookout.to_airfield.id !== vm.bookout.home_airport_id) ? false : true;
        // }


        vm.complete_flight = false;
        vm.complete_this_flight = function(){



            if(vm.tacho_error_highlight){
                ToastService.highlightField('tacho_end');
                ToastService.error('Meter Error', 'You cannot complete a flight where the last meter reading is greater than the start meter reading!');
                return false;
            }

            if(vm.this_was_supervised_solo && (!(vm.bookout.instructor_id > 0) || vm.bookout.instructor_id == vm.bookout.pic_id)){
                ToastService.highlightField('instructor_id');
                ToastService.warning('Authorising instructor', 'Please choose the instructor who authorised and supervised this solo flight.');
                return false;
            }

            if(vm.this_claim_was_instructional && (vm.bookout.instructor_id == 0 || vm.bookout.tuition_id == 0)){
                ToastService.highlightField('instructor_id');
                ToastService.warning('Missing Details', 'You need to add an instructor and tuition type if this flight was instructional.');
                return false;
            }

            if(vm.bookout.instructor_id > 0 && vm.bookout.tuition_id == 0){
                ToastService.highlightField('tuition_id');
                ToastService.warning('Tuition Required', 'Please select a tuition type for this flight.');
                return false;
            }

            if(isNaN(vm.invoice_totals)){
                ToastService.warning('Form Incomplete', 'Please ensure you have filled in the form above - the current total for this invoice cannot be calculated without this.');
                return false;
            }


            // var getShort = {club_id: vm.bookout.booking.club_id,
            //     user_id: vm.bookout.booking.user_id};

            // //console.log("PASSING", getShort);
            // let's fetch some information about the user

            var club_id_confirmed = (vm.bookout.booking && vm.bookout.booking.club_id > 0)? vm.bookout.booking.club_id : vm.bookout.club_id;
            var user_id_confirmed = (vm.bookout.booking && vm.bookout.booking.user_id > 0)? vm.bookout.booking.user_id : vm.bookout.user_id;

            MemberService.GetMandate(vm.bookout.payer_id, club_id_confirmed)
                    .then(function (data) {
                            ////console.log("data is : ", data);

                            if(data.success){
                                vm.info = data.info;
                                // The member row comes back even when there is
                                // no BACS mandate (all mandate fields null) —
                                // only offer Direct Debit when there is
                                // actually a mandate to charge.
                                vm.methods[0].visible = !!(vm.info && vm.info.account_bank);

                                vm.machine = data.machine;
                                if(vm.machine && vm.machine.success){
                                    vm.methods[3].visible = true;
                                } else {
                                    vm.methods[3].visible = false;
                                    // machine.id set but success false = the club has
                                    // a terminal but it isn't online right now.
                                    if (vm.machine && vm.machine.id) {
                                        ToastService.warning('Card Machine Offline', 'The club card machine is not responding — wake it up and reopen payment to use it.');
                                    }
                                }
                            } else {
                                vm.methods[0].visible = false;
                                vm.methods[3].visible = false;
                            }

                        });

            vm.cards = [];

            //NEED TO UPDATE THIS!!!!!
           var send = {
               user_id: vm.bookout.payer_id,
               club_id: club_id_confirmed,
               membership_id: 1
           }
            PaymentService.GetMemberCards(send)
            .then(function (data) {

                //console.log(data);
                vm.cards = data.cards || [];
                vm.savedCards = data.cards || [];
                vm.methods[1].visible = vm.savedCards.length > 0;
                // vm.membership_now.cards = data.cards;
                // vm.membership_now.default_card = data.default_card;

            });



            console.log("CONFIRM BOOKING IS : ", vm.bookout.booking_id);

            vm.complete_flight = true;
        }





        var compile_invoice = function(){
            var items = [];
            // vm.plane_charges
            //add plane costs

            if(vm.package_used && vm.package_removed && vm.package_removed.length > 0){
                for(var i=0;i<vm.package_removed.length;i++){
                    var uuint = (vm.package_removed[i].hours_dual_spent > 0) ? vm.package_removed[i].hours_dual_spent : vm.package_removed[i].hours_solo_spent;
                    items.push({package_id: vm.package_removed[i].package_id, title: "Package: "+vm.package_removed[i].title, hours: uuint, hours_type: vm.package_removed[i].solo_dual, member_packages_id: vm.packages[i].id, unit_price: 0, total: 0, organise: 0});
                    
                }
            //items.push({title: "Plane "+vm.plane_charges.plane_charge_type+" Charge", unit: vm.plane_charges.plane_units, unit_price: vm.plane_charges.plane_unit_price, total: vm.plane_charges.plane_total, organise: 0});
            }

            items.push({title: "Aircraft "+vm.plane_charges.plane_charge_type+" Charge", unit: vm.plane_charges.plane_units, unit_price: vm.plane_charges.plane_unit_price, total: vm.plane_charges.plane_total, organise: 0});
            if(vm.plane_charges.surcharge_total > 0){
                items.push({title: "Surcharge per "+vm.plane_charges.surcharge_charge_type, unit: vm.plane_charges.surcharge_units, unit_price: vm.plane_charges.surcharge_unit_price, total: vm.plane_charges.surcharge_total, organise: 1});
            }
            if(vm.plane_charges.tuition_total > 0){
                items.push({title: "Tuition Charge - "+vm.bookout.tuition_required.title, unit: vm.plane_charges.tuition_units, unit_price: vm.plane_charges.tuition_unit_price, total: vm.plane_charges.tuition_total, organise: 2});
            }
            if(vm.plane_charges.landing_total > 0){
                items.push({title: "Home Landing", unit: vm.plane_charges.landing_units, unit_price: vm.plane_charges.landing_unit_price, total: vm.plane_charges.landing_total, organise: 4});
            }
            if(vm.plane_charges.tng_total > 0){
                items.push({title: "Home Touch and Go", unit: vm.plane_charges.tng_units, unit_price: vm.plane_charges.tng_unit_price, total: vm.plane_charges.tng_total, organise: 3});
            }
           

            //RENTAL ITEMS !? --> make it free for now...

            for(var i=0;i<vm.plane_charges.receipts.length;i++){
                var org = parseInt(5 + i)
                items.push({title: "Reimbursement - "+vm.plane_charges.receipts[i].item, unit: vm.plane_charges.receipts[i].quantity, unit_price: (vm.plane_charges.receipts[i].price / vm.plane_charges.receipts[i].quantity), total: -vm.plane_charges.receipts[i].price, organise: org});
            }

            return items;
        }



        vm.get_package_html = function(pack_obj){
            var used_on = "";
            for(var i=0;i<pack_obj.aircraft.length;i++){
                used_on = used_on + " " + pack_obj.aircraft[i].registration +" ("+ pack_obj.aircraft[i].plane_type +") <br />";
            }
            var text = "";
            if(pack_obj.validity == 0){
               text = "Package purchased on: "+moment(pack_obj.created_at).format("D MMM Y")+"<br /> Package does not expire <br /> To be used on:<br />";
            } else {
               text = "Package purchased on: "+moment(pack_obj.created_at).format("D MMM Y")+"<br /> Package expires on: "+ moment(pack_obj.created_at).add(pack_obj.validity, "days").format("D MMM Y") +" <br /> To be used on:<br />";
            }
    
            return text+used_on;

        }


        vm.convert_decimal_to_hours = function(number){
            
            var sign = (number >= 0) ? 1 : -1;

            // Set positive value of number of sign negative
            number = number * sign;

            // Separate the int from the decimal part
            var hour = Math.floor(number);
            var decpart = number - hour;

            var min = 1 / 60;
            // Round to nearest minute
            decpart = min * Math.round(decpart / min);

            var minute = Math.floor(decpart * 60) + '';

            // Add padding if need
            if (minute.length < 2) {
            minute = '0' + minute; 
            }

            // Add Sign in final result
            sign = sign == 1 ? '' : '-';

            // Concate hours and minutes
            var time = sign + hour + ':' + minute;

            return time;

        }




        //complete the booking back in
        vm.book_in_flight = function(where_to = "home", payment = "none", paymentIntent = ""){
            vm.show_loading = true;

            //need to make sure that this is not the instructor paying for the flight..... 
            //If the instructor / management fills in these details, we want to make sure that the actual user gets charged.
            // console.log("vm.this_pls_id_raw", vm.this_pls_id_raw);
            // console.log("vm.bookout.booking_id 1 - ", vm.bookout.booking_id);



            // //to generate the payment side::::
            // vm.plane_charges
            // vm.payment_card 
            // vm.user.id


            // //defects already reported
            // //receipts already reported

            // //need to check / update::: 
            // detail_type_id
            // from_airport_id
            // to_airport_id
            // //if from_airport_id == to_airport_id ==> detail_type_id = 1 (local)


            // pic_id
            // tacho_start
            // tacho_end
            // brakes_off
            // brakes_on
            // //need to total the added receipts's quantities
            // oil_uplift_litres
            // fuel_uplift_litres

            // full_stop_landings
            // touch_and_go 

            // booked_in = 1
            // flight_date = today


            // dual_flight - mention
            // var dual_flight = (vm.bookout.pic_id !== vm.bookout.user_id)? 1 : 0;


            // var from_airfield = (vm.bookout.)

            

            //
            var flag_flight = false;

            //need to check that the start tacho has not been altered ==> otherwise we need to flag this....
            var oil = 0;
            var fuel = 0;
            for(var i=0;i<vm.lubricant_receipts.length;i++){
                if(vm.lubricant_receipts[i].item == "Fuel"){
                    fuel = Number.parseFloat(fuel) + Number.parseFloat(vm.lubricant_receipts[i].quantity);
                } else {
                    oil = Number.parseFloat(oil) + Number.parseFloat(vm.lubricant_receipts[i].quantity);
                }
            }


            //landings
            var total_landings = parseInt(parseInt(vm.bookout.landings) + parseInt(vm.bookout.tng) + parseInt(vm.bookout.remote_landings));
            if(total_landings < 1){
                if(confirm("It looks as though you didn't land, is that correct?")){
                    //console.log("how does a plane go for a flight but doesn't land anywhere?");
                    flag_flight = true;
                    //repositioning on airfield, maybe?
                } else {
                    return false;
                }
            }

            //only if we charge by tacho - surely?
            //if start tacho was not start tacho....
            if(vm.bookout.plane_charges.charge_type == "tacho" || vm.bookout.plane_charges.charge_type == "hobbs"){
                if(Number.parseFloat(vm.start_tacho_orig) !== Number.parseFloat(vm.bookout.start_tacho)){
                   if(confirm("It looks as though your start meter reading ["+vm.bookout.start_tacho+"] is not the same as the previous flight's last meter reading of "+vm.start_tacho_orig+" - is that correct?")){
                        //console.log("Someone seems to have a different tacho reading... need to flag this to management to check...");
                        flag_flight = true;
                        //repositioning on airfield, maybe?
                    } else {
                        return false;
                    } 
                }
            }




            // WHEN A USER ENTERS A NEW AIRFIELD / STRIP INTO THE SYSTEM ::: 
            // the vm.bookout.from_airfield.id = 0 
            // OR
            // vm.bookout.to_airfield.id = 0
            // we need a switchcase to add the airport details in the send if a number is not already in there
            // then if the ID = 0, and the new_from_airport is filled in, we add it to the DB before we add the logbook entry
            // then we flag that entry as "NEW AIRFIELD --> PLEASE VERIFY THE ENTRY for an admin to double check"
            // should be straight forward entry 

            // then once this is complete - we need to look at the problem with empty brakes time / estimated flight time
            // then we need to look at the logbooks --> separate the Engine, Prop, Airframe logbooks, and keep a separate tab on there


            var is_dual_flight = 0;
            if(vm.bookout.instructor_id > 0 && vm.bookout.tuition_id > 0){
                is_dual_flight = 1;
            }

            if(is_dual_flight == 0 && vm.put_id > 0 && vm.pic_id !== vm.put_id){
                is_dual_flight = 1;
            } else if(is_dual_flight == 0 && vm.put_id > 0){
                is_dual_flight = 1;
            }

            var authorised_solo = 0;
            var authorised_by = 0;
            if(vm.this_was_supervised_solo){
                authorised_solo = 1;
                is_dual_flight = 0;   // the student flew alone — PIC time, never dual
                if(vm.bookout.instructor && vm.bookout.instructor.user_id){
                    authorised_by = vm.bookout.instructor.user_id;
                } else if(vm.bookout.instructor_id > 0){
                    authorised_by = vm.bookout.instructor_id;
                }
            }

            //must be a claimed flight
            var bookout_user_id = vm.bookout.user_id;
            if(!bookout_user_id || bookout_user_id == 0){
                bookout_user_id = vm.bookout.payer_id;
            }

            var bookout_instructor_id = vm.bookout.instructor_id;
            // Only a DUAL flight with no explicit instructor defaults the instructor
            // to the PIC. The old condition was `!x || (x == 0 && dual && pic)` —
            // operator precedence made every self-hire carry its pilot as "instructor".
            if((!bookout_instructor_id || bookout_instructor_id == 0) && is_dual_flight == 1 && vm.bookout.pic_id > 0){
                bookout_instructor_id = vm.bookout.pic_id;
            }
            if(is_dual_flight != 1 && !vm.this_was_supervised_solo && !vm.bookout.authorised_solo){
                bookout_instructor_id = 0;   // plain hire / P1: nobody instructed
            }



            var put_id = vm.bookout.put_id;
            if(put_id == 0 && is_dual_flight == 1){
                put_id = vm.bookout.payer_id;
            }
            if(authorised_solo == 1 && vm.bookout.pic_id > 0){
                // student solo: the PIC is also the student the training record belongs to
                // (backend logbook capacity stays PIC when put_id == pic_id / authorised_solo)
                put_id = vm.bookout.pic_id;
            }

            var pic_id = vm.bookout.pic_id;
            if(pic_id == 0 && is_dual_flight == 0){
                pic_id = vm.bookout.payer_id;
            }
            if(pic_id == 0 && vm.bookout.payer_id > 0 && bookout_instructor_id == 0){
                pic_id = vm.bookout.payer_id;
            }

            var to_airport_id = (vm.bookout.flight_type.id == 1)? vm.bookout.from_airfield.id : vm.bookout.to_airfield.id;

            if(is_dual_flight == 1 && bookout_instructor_id < 1){
                //instructor wasn't set above...
                console.log("did we forget to set the FI?");
            }

            var pay_with = {method: {}, method_name: ""};

            // if(payment == '' || payment == 'none'){
            //     // alert('unset payment method');
            // } else if(payment == 'cc'){
            //     // alert('pay by card');
            //     pay_with.method = vm.payment_card;
            //     pay_with.method_name = "stripe";
            // } else if (payment == 'dd'){
            //     // alert('pay by direct debit');
            //     pay_with.method = vm.info;
            //     pay_with.method_name = "gocardless";
            // } else if (payment == 'cm'){
            //     // alert('pay by card machine');
            //     pay_with.method_name = "cardmachine";
            // } else {
            //     alert('not sure on payment method');
            // }


           

            // console.log("PAY WITH : ", pay_with);
           // return false;


            var obj = {
                user_id: bookout_user_id,
                club_id: vm.bookout.club_id,
                plane_id: vm.bookout.plane_id,
                instructor_id: bookout_instructor_id,
                booking_id: vm.bookout.booking_id,
                payer_id: vm.bookout.payer_id,
                // top-level only: the backend's pilot gate reads it from the request and strips
                // it; inside plane_log_sheet every key becomes an UPDATE column (no such column).
                authorising_instructor_id: authorised_by,
                plane_log_sheet: {
                    dual_flight: is_dual_flight,
                    authorised_solo: authorised_solo,
                    authorised_by: authorised_by,
                    // The backend derives the sheet's / created booking's instructor from
                    // plane_log_sheet.instructor_id, falling back to "PIC when a different PUT
                    // exists" — which is 0 for an authorised solo (PIC == student). Send it so
                    // the authorising FI gets the flight in their debrief queue.
                    instructor_id: bookout_instructor_id,
                    tuition_id: vm.bookout.tuition_id,
                    course_id: vm.bookout.course_id,
                    club_id: vm.bookout.club_id,
                    plane_id: vm.bookout.plane_id,
                    pic_id: pic_id,
                    put_id: put_id,
                    user_id: bookout_user_id,
                    payer_id: vm.bookout.payer_id,
                    detail_type_id: vm.bookout.flight_type.id,
                    from_airport_id: vm.bookout.from_airfield.id,
                    to_airport_id: to_airport_id,
                    tacho_start: vm.bookout.start_tacho,
                    tacho_end: vm.bookout.end_tacho,
                    brakes_off: vm.bookout.brakes_off.time,
                    brakes_on: vm.bookout.brakes_on.time,
                    oil_uplift_litres: oil,
                    fuel_uplift_litres: fuel,
                    full_stop_landings: vm.bookout.landings,
                    touch_and_go: vm.bookout.tng,
                    remote_landings: vm.bookout.remote_landings,
                    booked_in: 1,
                    original_id: vm.this_pls_id_raw.id,
                    booked_in_by: vm.user.id //,
                    // authorised_solo: (vm.bookout.authorised_solo)? true : false
                },
                invoice: compile_invoice(),
                paying_now: vm.complete_flight,
                pay_with: pay_with,
                free_flight: vm.free_flight,
                paymentIntent: paymentIntent,
                // card_id: (vm.complete_flight && !vm.free_flight && !vm.can_authorise && vm.payment_card.id > 0)? vm.payment_card.id : 0,
                flag_flight: flag_flight
            };



            if(payment == "new-card"){
                obj.paymentIntent = paymentIntent;
                obj.method = payment;
                obj.pay_with.method = payment;
                obj.pay_with.method_name = payment;
            } else if(payment == "saved-card"){
                obj.paymentIntent = paymentIntent;
                obj.method = payment;
                obj.pay_with.method = payment;
                obj.pay_with.method_name = payment;
            } else if(payment == "direct-debit"){
                //nothing to add - it should just work...
                obj.method = payment;
                obj.pay_with.method = payment;
                obj.pay_with.method_name = payment;
            } else if(payment == "card-machine"){
                //nothing here at the moment?
                obj.paymentIntent = paymentIntent;
                obj.method = payment;
                obj.pay_with.method = payment;
                obj.pay_with.method_name = payment;
            } else if(payment == "free"){
                obj.method = payment;
                obj.pay_with.method = payment;
                obj.pay_with.method_name = payment;
            }

            //otherwise leave default




            if(to_airport_id == 0){
                obj.plane_log_sheet.new_to_airport = vm.bookout.to_airfield;
                obj.plane_log_sheet.new_to_airport.title = obj.plane_log_sheet.new_to_airport.title.replace("NOT LISTED : ", "");
            }

            if(vm.bookout.from_airfield.id == 0){
                obj.plane_log_sheet.new_from_airport = vm.bookout.from_airfield;
                obj.plane_log_sheet.new_from_airport.title = obj.plane_log_sheet.new_from_airport.title.replace("NOT LISTED : ", "");
            }    

            


            //we need to add some items if this links to a FOX AVIONIX FLIGHT LOG
            obj.plane_log_sheet.fox_log_id = vm.bookout.fox_log_id;
            obj.plane_log_sheet.fox_claimed = 1;

            obj.plane_log_sheet.takeoff_time = vm.bookout.takeoff_time;
            obj.plane_log_sheet.landing_time = vm.bookout.landing_time;

            if(vm.has_used_claimed_flight && vm.claimed_flight && vm.claimed_flight.takeoff_time && vm.claimed_flight.takeoff_time !== ""){
                obj.plane_log_sheet.takeoff_time = vm.claimed_flight.takeoff_time;
                obj.plane_log_sheet.landing_time = vm.claimed_flight.landing_time;

                obj.plane_log_sheet.landing_rounded = vm.claimed_flight.landing_rounded;
                obj.plane_log_sheet.takeoff_rounded = vm.claimed_flight.takeoff_rounded;
            }
            // console.log("TAKEOFF TIME 1 : ", obj.plane_log_sheet.takeoff_time);
            // console.log("TAKEOFF TIME 1 : ", vm.bookout.takeoff_time);
            // console.log("CLAIMED: ", vm.claimed_flight);

            
            
            // console.log("TAKEOFF TIME 2 : ", obj.plane_log_sheet.takeoff_time);

            // brakes_time / airborne_time are computed server-side at complete_book_in
            // (§6 FRONTEND_CHARGE_TYPES_AND_TIMES_GUIDE.md) - the backend ignores client values.


            //THIS IS THE KEY HERE delete this one once selected / complete
            obj.plane_log_sheet.claimed_fox_plane_log_sheet_id = vm.claimed_flight.id;

            if(vm.split_flight && vm.split_one){
                obj.plane_log_sheet.brakes_off_rounded = vm.split_one.brakes_off_rounded;
                obj.plane_log_sheet.brakes_on_rounded = vm.split_one.brakes_on_rounded;
                obj.plane_log_sheet.takeoff_time = vm.split_one.takeoff_time;
                obj.plane_log_sheet.landing_time = vm.split_one.landing_time;
                obj.plane_log_sheet.takeoff_rounded = vm.split_one.takeoff_rounded;
                obj.plane_log_sheet.landing_rounded = vm.split_one.landing_rounded;
                obj.plane_log_sheet.airborne_rounded = vm.split_one.airborne_rounded;
                obj.plane_log_sheet.brakes_times_rounded = vm.split_one.brakes_times_rounded;
                obj.plane_log_sheet.flight_time = vm.split_one.flight_time;
                obj.plane_log_sheet.flight_time = vm.split_one.flight_time;
            }

            if(vm.split_flight == 1 && vm.split_two && vm.split_two !== ""){

                //if there was a split - this is where we sort out the magic to go with it!
                console.log("vm.bookout.booking_id ", vm.bookout.booking_id);
                console.log("vm.split_two.booking ", vm.split_two.booking);
                delete vm.split_two.booking;
                delete vm.split_two.passengers;
                delete vm.split_two.from_airport;
                delete vm.split_two.to_airport;
                delete vm.split_two.plane_charges;
                delete vm.split_two.tuition_charges;
                delete vm.split_two.tuition_required;
                delete vm.split_two.pilot_in_command;
                delete vm.split_two.home_airport_id;
                delete vm.split_two.aircraft;
                delete vm.split_two.stops;
                delete vm.split_two.user;
                delete vm.split_two.last_tacho;
                delete vm.split_two.instructor;
                delete vm.split_two.id;

                // if there was an update of the destination on the book-in
                // and the flight was split - then they must start from that point 
                //on the next flight (hopefully anyway!!)

                if(to_airport_id > 0 && to_airport_id !== vm.split_two.from_airport_id){
                    vm.split_two.from_airport_id = to_airport_id;
                }
                //we didn't de-construct this - hence why this is not needed.
                // vm.split_two.brakes_on = vm.split_two.brakes_on.time;
                // vm.split_two.brakes_off = vm.split_two.brakes_off.time;

                if(vm.split_two && vm.split_two.brakes_on && vm.split_two.brakes_on.time){
                    vm.split_two.brakes_on = vm.split_two.brakes_on.time;
                }
                if(vm.split_two && vm.split_two.brakes_off && vm.split_two.brakes_off.time){
                    vm.split_two.brakes_off = vm.split_two.brakes_off.time;
                }
                if(vm.split_two){
                    vm.split_two.is_split_flight = 1;
                }

                if(vm.split_two && obj.plane_log_sheet.booking_id && obj.plane_log_sheet.booking_id > 0){
                    vm.split_two.booking_id = obj.plane_log_sheet.booking_id;
                }
                // who flew part 2 — same crew / student solo / somebody else
                // (FRONTEND_SPLIT_FLIGHT_SECOND_LEG_GUIDE.md)
                if(vm.split_two){
                    vm.split_two.crew_mode = vm.split_crew_mode || 'same';
                }
               

                obj.plane_log_sheet.split_two = vm.split_two;

                obj.plane_log_sheet.is_split_flight = 1;

            }
            
           

            //IF THIS IS THE COMPLETION OF THE SPLIT FLIGHTS
            if(vm.is_split_flight && vm.is_split_flight == 1 && vm.split_flight == 0){
                //chances are this is when it is complete??
                //vm.is_split_complete = 1;
                obj.plane_log_sheet.is_split_complete = 1;

            }

            // console.log("is_split_flight : ", vm.is_split_flight);
            // console.log("split_flight : ", vm.split_flight);
            // console.log("obj pls ", obj.plane_log_sheet);
            // return false;


            if(obj && obj.plane_log_sheet && obj.plane_log_sheet.takeoff_time && obj.plane_log_sheet.takeoff_time.time && obj.plane_log_sheet.takeoff_time.time !== ""){
                obj.plane_log_sheet.takeoff_time = obj.plane_log_sheet.takeoff_time.time;
            }

            if(obj && obj.plane_log_sheet && obj.plane_log_sheet.landing_time && obj.plane_log_sheet.landing_time.time && obj.plane_log_sheet.landing_time.time !== ""){
                obj.plane_log_sheet.landing_time = obj.plane_log_sheet.landing_time.time;
            }
            

             // console.log("TO BE SENDING : ", obj);
             // console.log("where_to : ", where_to);
             // console.log("TO BE SENDING : ", obj);

            // console.log(obj);
            // return false;

            //return false;
            //vm.bookout.id is actually a plane_log_sheet_id ??? 

            BookoutService.BookInFlight(vm.bookout.id, obj)
            .then(function(data){
                ////console.log("SENT - ", data);

                vm.after_where_to = where_to;
                vm.after_data = data;
                

                //STOPPPPP
                            //return false;
                //vm.show_loading = false;
                
                if(data.success){
                    console.log("paymentID", vm.paymentID);
                    if(data.paymentID){
                        vm.payment_id = data.paymentID;
                        vm.paymentID = data.paymentID;
                    }

                    if(pay_with.method_name == "cardmachine"){
                        console.log("paymentID 1", vm.paymentID);
                        console.log("paymentID 2", data.paymentID);

                        vm.show_cardmachine = true;
                      
                        poll_check_payment(data.paymentID, 30, function(result) {
                            if (result) {
                                //alert("Payment confirmed!");
                                vm.stop_polling = true;
                                 vm.show_loading = false;
                                after_success_bookin(where_to, data);
                            } else {
                                //alert("Payment not confirmed - please try again");
                                 vm.show_loading = false;
                            }
                        });
                        console.log("check_payment ", check_payment);
                       


                    } else {
                         vm.show_loading = false;
                        vm.stop_polling = true;
                        after_success_bookin(where_to, data);
                    }

                
                } else {

                    if(pay_with.method_name == "stripe" && data.card_processor){
                        //we need to show the 3DS secondary auth
                        // alert("Your card processor requires authentication");
                        console.log("BEFORE STRIPE = ", data);

                      // Initialize Stripe.js with this club's per-club publishable key
                      PaymentService.GetClubStripeKey(vm.club_id).then(function(stripeKey){
                        var stripe = PaymentService.StripeFor(vm.club_id, stripeKey);
                        stripe.confirmCardPayment(
                          data.client_secret,
                          {
                            payment_method: data.payment_method,
                            return_url: data.card_url.return_url
                          },
                          // Disable the default next action handling.
                          // {handleActions: false}
                        ).then(function(result) {
                          // Handle result.error or result.paymentIntent
                          // More details in Step 2.
                          console.log(result);
                         
                          if(result.error) {
                            console.error(result.error);
                            if(result.error.code == "payment_intent_authentication_failure"){
                                //alert("You have failed to pass your card issuer's authentication - please try again or pay with another payment method.");
                                vm.show_loading = false;
                                after_success_bookin(where_to, data);
                            }
                          } else if(result.paymentIntent.status === 'succeeded') {
                            console.log('Payment successful!');
                            //we need to let the server know the payment was successful so it can be entered into the transaction list
                            BookoutService.CheckPayment(data.paymentID)
                                .then(function(data){
                                    if(data.success){
                                       
                                        vm.show_loading = false;
                                        after_success_bookin(where_to, data);
                                        
                                    } else {
                                       // alert("We encountered an error - this invoice will be visible in your invoices for completion");
                                        console.log("NOTHING SENT?");
                                        vm.show_loading = false;
                                    }
                                });

                            

                          } else {
                            console.log("not sure what happened");
                             vm.show_loading = false;
                          }


                        });
                      }).catch(function(err){
                        // No usable publishable key for this club, or Stripe.js
                        // never loaded (CDN blocked) — can't complete 3DS.
                        vm.show_loading = false;
                        if(err && err.code === 'stripe_js_unavailable'){
                            ToastService.error('Card Form Not Loaded', "We couldn't load the secure card form. Your network or a browser extension may be blocking js.stripe.com — please allow it and try again.");
                        } else {
                            ToastService.error('Card Payments Unavailable', "Card payments aren't set up for this club yet. Please contact the club or try another payment method.");
                        }
                      }); // end GetClubStripeKey().then for booking 3DS auth


                    } else if(data.error && BOOK_IN_REFUSALS[data.error]){

                        // refused before anything was saved (§16.2) — this used to fall into
                        // the card-machine branch below
                        ToastService.warning(BOOK_IN_REFUSALS[data.error], (typeof data.message === 'string' && data.message) || 'This flight could not be booked in.');
                        vm.show_loading = false;

                    } else if(data.error){

                        //there was an error with the link to the card machine...
                        ToastService.error('Card Machine Error', 'There was an error connecting to the card machine - please ensure that the card machine is ON and connected to the internet.');
                         vm.show_loading = false;
                        vm.show_cardmachine = true;

                    } else {
                        ToastService.error('Error', 'An error occurred: ' + data.message);
                         vm.show_loading = false;
                    }

                    // //console.log(data);
                }
            });

        }

        vm.close_machine_popup = function(){

            //clear the card machine and close the popup??

            //at this point the flight probably has already been booked back in... lets consider how to give options for payment
             BookoutService.ClearMachine(vm.payment_id, vm.club_id)
            .then(function(data){
                if(data.success){
                    console.log("machine should be clear now?", data);
                    vm.show_cardmachine = false;
                    vm.show_after_bookedin = true;

                } else {
                    console.log("No success on card machine clear");
                    //at this point the flight probably has already been booked back in... lets consider how to give options for payment
                    vm.show_cardmachine = false;
                    vm.show_after_bookedin = true;
                }
            });



            // vm.show_cardmachine = false;
            // vm.show_after_bookedin = true;

        }

        vm.cancel_machine = function(){

            //cancel the payment request?
            BookoutService.ClearMachine(vm.payment_id, vm.club_id)
            .then(function(data){
                if(data.success){
                    console.log("machine should be clear now?", data);
                    vm.show_cardmachine = false;
                    //at this point the flight probably has already been booked back in... lets consider how to give options for payment
                    vm.show_after_bookedin = true;
                    vm.stop_polling = true;

                } else {
                    console.log("No success on card machine clear");
                    //at this point the flight probably has already been booked back in... lets consider how to give options for payment
                    vm.show_after_bookedin = true;

                }
            });



        }

        vm.close_bookedin = function(){

            BookoutService.ClearMachine(vm.payment_id, vm.club_id)
            .then(function(data){
                 //once cleared - we continue?
                 console.log("regardless of clear - should now be cleared?");
                 vm.show_cardmachine = false;
                 vm.show_after_bookedin = false;
                 vm.stop_polling = true;
                 after_success_bookin(vm.after_where_to, vm.after_data);
            });

        }


        vm.reset_card_machine = function(){

            console.log("retry", vm.payment_id);
            //try to send the request a second time to the machine?
             BookoutService.RetryPaymentMachine(vm.payment_id, vm.club_id)
            .then(function(data){
                console.log(data);
                if(data.success){
                    ToastService.success('Payment Sent', 'The card machine should hopefully be displaying the payment now');
                    //create new poll??
                    vm.stop_polling = false;
                    poll_check_payment(vm.payment_id, 30, function(result) {
                        if (result) {
                            ToastService.success('Payment Confirmed', 'Payment confirmed!');
                            vm.stop_polling = true;
                            after_success_bookin(vm.after_where_to, vm.after_data);
                        } else {
                            ToastService.error('Payment Failed', 'Payment not confirmed - please try again');
                        }
                    });
                } else {
                    if(data.success == false && data.message == "The payment has already been successfully made."){
                        vm.stop_polling = true;
                        after_success_bookin(vm.after_where_to, vm.after_data);
                    }
                    ToastService.error('Payment Error', data.message);
                }

            });


            vm.show_cardmachine = true;

        }

        function poll_check_payment(id, maxAttempts, finalCallback) {
            var attempts = 0;

                function attempt() {
                    check_payment(id, function(success) {
                        attempts++;
                        if (success) {
                            console.log("Payment confirmed!");
                            finalCallback(true);
                        } else if (attempts >= maxAttempts) {
                            console.log("Max attempts reached, giving up.");
                            finalCallback(false);
                        } else if (vm.stop_polling) {
                            console.log("called to stop polling");
                            finalCallback(false);
                            return;
                        } else {
                            console.log("Retrying in 10000 ms...");
                            setTimeout(attempt, 10000);
                        }
                    });
                }

                attempt(); // Start polling
        }

        function get_update_on_cardmachine(payment_id, retry, limit, callback2){
            if(retry <= limit){

                check_payment(payment_id, function(result) {
                    if (result) {
                        // do something if true
                        console.log("RESPONSE FROM CHECK PAYMENT IS TRUE");
                        callback2(true);//{success: true, message: "payment checked & done"};
                    } else {
                        // do something if false
                         console.log("delay and try again?");
                    
                        setTimeout(() => {
                          console.log("Delayed for 5 second.", payment_id);
                          console.log("Delayed for 5 second.", vm.payment_id);
                          retry++;
                          callback2(get_update_on_cardmachine(payment_id, retry, limit, callback));
                        }, 10000);
                    }
                });

                // var status_card = check_payment(payment_id);
                // console.log("STATUS HERE:", status_card);
                // if(status_card){
                //     console.log("RESPONSE FROM CHECK PAYMENT IS TRUE");
                //     return true;//{success: true, message: "payment checked & done"};
                // } else {
                //     console.log("delay and try again?");
                    
                //     setTimeout(() => {
                //       console.log("Delayed for 5 second.", payment_id);
                //       console.log("Delayed for 5 second.", vm.payment_id);
                //       retry++;
                //       return get_update_on_cardmachine(payment_id, retry, limit);
                //     }, 10000);
                // }
            } else {
                console.log("over limit?");
                callback2(false);// false;//{success: false, message: "too many attempts"};
            }
        }

        function check_payment(id, callback){

            BookoutService.CheckPayment(id)
            .then(function(data){
                if(data.success){
                    console.log("check payment", data);
                    if(data.status){
                        console.log("status = true");
                         callback(true);
                    } else {
                        console.log("status = false");
                         callback(false);
                    }
                    
                } else {
                        console.log("NOTHING SENT?");
                         callback(false);
                }
            });

           // return false;

        }



        // Part 2 of a split flight was just created by this book-in: go straight
        // to it rather than the dashboard (the debrief path carries it as
        // split_next_id instead). Returns true when it navigated.
        function go_to_split_leg_if_any(data){
            var next_id = (data && data.split && data.split.plane_log_sheet_id > 0) ? data.split.plane_log_sheet_id : 0;
            if(!next_id){ return false; }
            ToastService.success('Part 1 Booked In', 'Now book in the second part of the flight.');
            $state.go('dashboard.my_account.book_in', {id: next_id}, { reload: true });
            return true;
        }

        function after_success_bookin(where_to, data){
                // A zero-charge (package/free) instructional flight was sent "home"
                // and never debriefed — the record is owed regardless of payment.
                if(where_to == "home" && vm.is_instructional_completion()){
                    where_to = "debrief";
                }
                if(where_to == "home"){
                        if(go_to_split_leg_if_any(data)){ return; }
                        $state.go('dashboard.my_account', {}, { reload: true });
                    } else if(where_to == "debrief") {
                        console.log("DEBRIEF!!");
                        //if((vm.user.id == vm.bookout.instructor_id) && (vm.bookout.booking_id > 0 || vm.bookout.course_id > 0)){
                        // Route to the student record/debrief when the original gate
                        // passes OR when this is an instructor completing an
                        // instructional flight (covers claimed flights, where
                        // booking_id/course_id scalars may be 0 — see
                        // vm.is_instructional_completion).
                        if(((vm.user.id == vm.bookout.instructor_id || (vm.user.id == vm.bookout.pic_id && vm.bookout.put_id > 0)) && (vm.bookout.booking_id > 0 || vm.bookout.course_id > 0))
                           || vm.is_instructional_completion() ){
                          console.log("DEBRIEF 2!!");

                          // /debriefing/:booking_id/:plane_log_sheet_id
                          //:split_next_id/:split_booking_id
                          /*
                            "plane_log_sheet_id" => $split_two_id, --> data.split.plane_log_sheet_id
                            "booking_id" => $booking_id --> data.split.booking_id
                          */
                          //
                              var booking_id = 0;
                              if(vm.bookout.booking_id < 1){
                                  booking_id = (data && data.split && data.split.booking_id) ? data.split.booking_id : 0;
                              } else {
                                  booking_id = vm.bookout.booking_id;
                              }

                            if(data.split){
                              console.log("DEBRIEF WITH DATA RESPONSE");
                              console.log(data);
                              // return false;

                                $state.go('dashboard.manage_user.debriefing', { booking_id: booking_id, plane_log_sheet_id: vm.bookout.id, split_next_id: data.split.plane_log_sheet_id, split_booking_id: data.split.booking_id }, { reload: true });
                            } else {
                              console.log("DEBRIEF without DATA RESPONSE");
                              // return false;
                                $state.go('dashboard.manage_user.debriefing', { booking_id: booking_id, plane_log_sheet_id: vm.bookout.id, split_next_id: 0, split_booking_id: 0 }, { reload: true });
                            }

                        } else {
                          console.log("DEBRIEF 3!!");
                          // return false;
                            if(go_to_split_leg_if_any(data)){ return; }
                            $state.go('dashboard.my_account', {}, { reload: true });
                        }                        

                    } else if(where_to == "split") {

                        console.log("SPLIT HERE");
                        // //console.log("BOOKING _ID "+vm.bookout.booking_id);
                        //originally here --> but we don't want this...
                       // $state.go('dashboard.my_account.bookout_with_booking', {booking_id: vm.bookout.booking_id, claim_id: vm.claim_id, split: vm.split_two}, {reload: true });

                        var booking_id = 0;
                        if(vm.bookout.booking_id < 1){
                            booking_id = data.split.booking_id;
                        } else {
                            booking_id = vm.bookout.booking_id;
                        }

                       // same gate as the plain debrief branch (claimed instructional
                       // flights have booking_id/course_id 0 but still need a record)
                       if(((vm.user.id == vm.bookout.instructor_id || (vm.user.id == vm.bookout.pic_id && vm.bookout.put_id > 0)) && (vm.bookout.booking_id > 0 || vm.bookout.course_id > 0))
                          || vm.is_instructional_completion()){
                              console.log("SPLIT AND DEBRIEF???");
                          // /debriefing/:booking_id/:plane_log_sheet_id
                              // console.log("SPLIT and success in data obj");
                              // // split_flight_id: data.split.plane_log_sheet_id, 
                              // // split_flight_booking_id: data.split.booking_id, 
                              // // split: vm.split_two
                              // console.log("data.split.plane_log_sheet_id : ", data.split.plane_log_sheet_id);
                              // console.log("data.split.booking_id : ", data.split.booking_id);
                              // console.log("split : ", vm.split_two);
                              //  return false;
                              // leg 1's record belongs to leg 1's booking (booking_id computed above), not leg 2's
                              $state.go('dashboard.manage_user.debriefing', { booking_id: booking_id, plane_log_sheet_id: vm.bookout.id, split_next_id: data.split.plane_log_sheet_id, split_booking_id: data.split.booking_id }, { reload: true });

                            // $state.go('dashboard.manage_user.debriefing', {booking_id: vm.bookout.booking_id, plane_log_sheet_id: vm.bookout.id, split_flight_id: data.split.plane_log_sheet_id, split_flight_booking_id: data.split.booking_id, split: vm.split_two }, { reload: true });
                        } else {
                              // console.log("SPLIT back to account");
                              //  return false;
                            //$state.go('dashboard.my_account', {}, { reload: true });

                            //IF THIS PERSON IS BOOKING IT IN - I THINK THEY SHOULD CONTINUE THIS TO THE END....
                            $state.go('dashboard.my_account.book_in', {id: data.split.plane_log_sheet_id}, {reload: true });

                        }


                    } else {
                       $state.go('dashboard.my_account.bookout_with_booking', {booking_id: vm.bookout.booking_id}, {reload: true });
                    }
        }

        function preselect_course_and_tuition(){

            console.log("PRESELECT TUITION NOW");


            if(vm.club_courses.length == 1){
                //preset it??
                //console.log("length is 1", vm.bookout.course_id);
                if(!vm.bookout.course_id || vm.bookout.course_id == 0){
                   vm.bookout.course_id = vm.club_courses[0].id;
                   vm.bookout.course = vm.club_courses[0];
                    //console.log("HERE?", vm.bookout.course);
                }
            }
            console.log(vm.bookout.course_id);
            console.log(vm.club_courses);
            if(vm.bookout.course_id > 0){
                var selected_course = vm.club_courses.find(item => item.id === vm.bookout.course_id);
                vm.bookout.course = selected_course;
            }

            if(vm.instructor_charges.length == 1){
                //var selected_tuition = vm.instructor_charges.find(item => item.id === vm.bookout.instruction_required_id);
                vm.bookout.tuition_required = vm.instructor_charges[0];
            }

            vm.update_tuition_charges();

        }


        vm.this_claim_was_instructional = false;
        vm.this_was_supervised_solo = false;
        vm.start_tacho_orig;
        vm.send = {};

        function tagMemberSource(members) {
            if (!members || !members.length) return members || [];
            var bsPattern = /^bs\d+@toaviate\.com$/i;
            for (var i = 0; i < members.length; i++) {
                // a plain member's list carries no e-mails — the backend flags the stub as bs_placeholder
                members[i]._isBsMember = !!(members[i].bs_placeholder == 1 || (members[i].email && bsPattern.test(members[i].email)));
            }
            return members;
        }

        function process_bookout_to_bookin(booking){

            // console.log(booking);
            //vm.bookout is where we want to fill the content....
            vm.bookout.booking_id = booking.booking_id;
            vm.bookout.club_id = booking.club_id;
            vm.bookout.user_id = booking.user_id;
            vm.bookout.plane = booking.plane;
            vm.club_id = booking.club_id;
            vm.is_split_flight = booking.is_split_flight;
            // vm.bookout.return = new Date(booking.end);
            // vm.bookout.booking_start = new Date(booking.start);
            
            // vm.this_pls_id_raw = vm.bookout.id;
            //vm.this_pls_id_raw = Object.assign({}, booking);

            vm.send = {
                club_id: vm.bookout.club_id,
                user_id: vm.user.id
                // ,
                // plane_log_sheet_id: booking.id
            }
            // console.log("booking", booking);
            // console.log("booking_id", booking.booking_id);

            /*
            VM.SEND --> TO THE PAYMENT MODAL
                if invoice --> remove booking_id add invoice_id 
                if no invoice / booking --> remove both and add amount * 100
                ie: amount: vm.invoice_totals * 100,
                user must be the user for that invoice / PAYER ID --> careful on admin functions
            */



             PlaneService.GetCurrencies(vm.club_id)
             .then(function(data){
                        vm.currencies = data.currencies;   
                        vm.club_currency = data.club_currency;

                        vm.receipt.currency = $.grep(vm.currencies, function(e){ 
                            return e.iso_code == vm.club_currency; 
                        })[0];;

                });


            



             //&& vm.bookout.user_id !== vm.user.id --> if no bookout was done, this wont work
             if(((vm.user.access.instructor.indexOf(vm.club_id) > -1) || (vm.user.access.manager.indexOf(vm.club_id) > -1) ) ){
                // //console.log("NOT BOOKING FOR SELF?");
                vm.can_authorise = true;

            }



            vm.invoices = [];
            vm.previous_total = 0;

            vm.free_flight = false;

            // //console.log("actual stuff = ", booking);
            //there should also be a PILOT / OWNER -> NO MONEY REQUIRED bit
            if(booking.booking && booking.booking.maintenance_flight == 1){
                // //console.log("FREE FLIGHT WOOO");
                vm.free_flight = true;
                //vm.plane_charges.total = 0;
            }



                //IF THIS IS NOT SPLIT FLIGHT??? OTHERWISE... DISASTER?
                //need to check functionality before release!!
                if(vm.is_split_flight == 1){
                    //console.log("IS SPLIT?");

                    
                    InvoicesService.GetAllByBooking(booking.booking_id)
                    .then(function (data) {
                            //console.log("invoice data is : ", data);
                            // FORBIDDEN: not on this booking and not the club's instructor / admin
                            // (BACKEND_MONEY_ACCESS_GUIDE.md §5) — say so; the invoices list stays empty
                            if(data && data.error === 'FORBIDDEN'){
                                ToastService.error('Invoices Not Loaded', (typeof data.message === 'string' && data.message) || "You can't see this booking's invoices.");
                            }
                            if(data.success){
                                //console.log("data", data.invoices);
                                // vm.previous_invoice = data.invoice;
                                vm.previous_invoice = data.invoices;

                                // data.invoices.forEach((invoice) => function(){
                                //     console.log("each invoice", invoice);
                                //     invoice.flights.forEach((flight) => function(){
                                //         console.log("each flight", flight);
                                //         vm.invoices.push(flight);
                                //         vm.previous_total = (Number.parseFloat(vm.previous_total) + Number.parseFloat(flight.total));
                                //     });
                                // });
                                for(var i=0;i<data.invoices.length;i++){
                                     Object.keys(data.invoices[i].flights).forEach(function(key) {
                                        var flight = data.invoices[i].flights[key];
                                        //console.log(key, flight);
                                        vm.invoices.push(flight);
                                        vm.previous_total = (Number.parseFloat(vm.previous_total) + Number.parseFloat(flight.total));
                                    });



                                }

                               

                                // for (var key in data.invoices.flights) {
                                //     console.log("KEY ", key);
                                //     vm.invoices.push(data.invoices.flights[key]);
                                //     vm.previous_total = (Number.parseFloat(vm.previous_total) + Number.parseFloat(data.invoices.flights[key]["total"]));
                                //     // for(var i=0;i<data.invoice.flights[key].length;i++){
                                //     // }
                                // }


                                
                                
                                // console.log("invoices", vm.invoices);
                                // //console.log("FLIGHTS TOTAL", vm.previous_total);
                                // vm.invoices = data.invoice.flights;
                            } else {
                                // //console.log("no invoices have yet been issued for this flight");
                            }


                        });

                } else {
                    console.log("NOT SPLIT?");


                }

            


            PlaneService.GetOpenIssues(booking.plane_id)
            .then(function (data) {
                    ////console.log("data is : ", data);
                   vm.reported_defects = data;
                });

              PlaneService.GetAllSheetReceipts(vm.bookout.id)
                .then(function (data) {
                    ////console.log("data is : ", data);
                    vm.lubricant_receipts = data;
                });


                InstructorCharges.GetByClubId(booking.club_id)
                .then(function(data){
                    vm.instructor_charges = charges_of(data);
                });

                


                //vm.club_courses = data.items




            //we need to update the PICS now...

           
            //we need to know where the plane was last booked-in at 
            //(ie: if last flight bookout was completed - where the plane landed at last)
            //if the last booking was not yet completed, then we can assume that this last flight was returning to base.
            if((booking && booking.id > 0) || (vm.try_split)){
                console.log("PIC ID: ", booking.pic_id);
                if(vm.pics && booking.pic_id){
                    var selected_pic = vm.pics.find(item => item.user_id === booking.pic_id);
                    console.log("selected_pic : ", selected_pic);
                    vm.bookout.pic = selected_pic;
                }
                


                // //console.log("booking.detail_type_id", booking.detail_type_id);

                var selected_detail_type = vm.flight_types.find(item => item.id === booking.detail_type_id);
                vm.bookout.flight_type = selected_detail_type;

                // Resolve put_id: use put.id as fallback when put_id is 0 but the put object exists
                var effective_put_id = booking.put_id;
                if((!effective_put_id || effective_put_id == 0) && booking.put && booking.put.id > 0){
                    effective_put_id = booking.put.id;
                    vm.bookout.put_id = effective_put_id;
                }

                if(booking.instructor && booking.instructor !== "" && (booking.instructor.id == booking.pic_id || booking.instructor.user_id == booking.pic_id)){
                    // Instructor is PIC — the student (PUT) should be the user
                    if(!effective_put_id || effective_put_id == 0){
                        effective_put_id = booking.user_id;
                        vm.bookout.put_id = effective_put_id;
                    }
                    var selected_put = vm.pics.find(item => item.user_id === effective_put_id);
                    if(selected_put){
                        vm.bookout.put = selected_put;
                    } else if(booking.put && booking.put.id > 0){
                        vm.bookout.put = booking.put;
                    } else {
                        vm.bookout.put = booking.user;
                    }
                } else if(vm.pics && effective_put_id > 0){
                    var selected_put = vm.pics.find(item => item.user_id === effective_put_id);
                    console.log("selected_put : ", selected_put);
                    if(selected_put){
                        vm.bookout.put = selected_put;
                    }
                }

                vm.bookout.authorised_solo = (booking.authorised_solo == 1)? true : false;
                if(booking.authorised_solo == 1 && booking.instructor_id > 0){
                    vm.this_claim_was_instructional = true;
                    vm.this_was_supervised_solo = true;
                }


                vm.bookout.from_airfield = booking.from_airport;
                vm.bookout.to_airfield = booking.to_airport;
                
                if(booking.course_id > 0){
                    vm.bookout.course_id = booking.course_id;
                } else if(booking.booking && booking.booking.course_id && booking.booking.course_id > 0){
                    vm.bookout.course_id = booking.booking.course_id;
                }

                vm.bookout.start_tacho = Number.parseFloat(booking.last_tacho);
                
                vm.start_tacho_orig = booking.last_tacho;



               
                 //this is where we sort out some of the last bits....

                //var instructor = vm.pics.find(item => item.user_id === booking.instructor.id);
                vm.bookout.instructor = booking.instructor;
                var selected_pic = vm.pics.find(item => item.user_id === booking.pic_id);
                vm.bookout.pic = selected_pic;

                // Detect and pre-set instructional flight state from loaded bookout data
                if(booking.instructor_id > 0 && (
                    effective_put_id > 0 ||
                    booking.tuition_id > 0 ||
                    (booking.booking && booking.booking.course_id > 0) ||
                    (booking.user_id > 0 && booking.user_id !== booking.instructor_id)
                )){
                    vm.this_claim_was_instructional = true;
                }

            }





            // if(booking.instructor && booking.instructor !== "" && booking.instructor.id > 0){
            //     // then we need to set the PIC as the instructor
            //     //select from pics where user_id = booking.user_id;
            //     var selected_pic = vm.pics.find(item => item.user_id === booking.instructor.id);
            //     //set the PIC now...
            //     vm.bookout.pic = selected_pic;
            //     vm.bookout.instructor_id = booking.instructor.id;
            //     vm.bookout.instructor = booking.instructor;


            //     var selected_put = vm.pics.find(item => item.user_id === booking.user_id);
            //     vm.bookout.put = selected_put;

            // } else {
            //     //then the user is the PIC
            //     var selected_pic = vm.pics.find(item => item.user_id === booking.user_id);
            //     vm.bookout.pic = selected_pic;

            // }

       

            if(booking && booking.plane_details && booking.plane_details.location && booking.plane_details.location.wgs_n){
                vm.wgs_n = booking.plane_details.location.wgs_n
                vm.wgs_e = booking.plane_details.location.wgs_e;
            }
            var location_default = "";

            if(booking && booking.plane_details && booking.plane_details.location && booking.plane_details.location.code){
                location_default = booking.plane_details.location.code.slice(0, -1);
            } else {
                location_default = "EG";
            }

            //vm.update_book_in_options();

            BookoutService.GetAirfieldsByCode(location_default)
                .then(function (data) {
                    if(data.success){
                        //use GB airfields first...
                        vm.airfields = data.airfields;
                        // var selected_location = vm.airfields.find(item => item.id === booking.plane_details.location.id);
                        // //console.log("selected_location", selected_location);
                        // vm.bookout.from_airfield = selected_location;
                       }
                    });


            if(booking.fox_log_id && booking.fox_log_id > 0){
                vm.auto_claim = 1;
                //vm.has_used_claimed_flight = true;

                if(vm.bookout.from_airport.id == vm.bookout.to_airport.id){
                    if(vm.bookout.touch_and_go > 2){
                        // circuits 3?
                        var selected_detail_type = vm.flight_types.find(item => item.id === 3);
                        vm.bookout.flight_type = selected_detail_type;
                    } else {
                        //local flight? 1 
                        var selected_detail_type = vm.flight_types.find(item => item.id === 1);
                        vm.bookout.flight_type = selected_detail_type;
                    }

                } else {
                    var selected_detail_type = vm.flight_types.find(item => item.id === 2);
                    vm.bookout.flight_type = selected_detail_type;
                }

                vm.bookout.brakes_off = {time: vm.bookout.brakes_off};
                vm.bookout.brakes_on = {time: vm.bookout.brakes_on};

                //vm.bookout.touch_and_go = vm.bookout.touch_and_go;
                vm.bookout.tng = vm.bookout.touch_and_go;
                vm.bookout.landings = vm.bookout.full_stop_landings;
                prefill_counts_from_track(vm.bookout.id || booking.plane_log_sheet_id || $stateParams.id);

//                vm.bookout.fox_log_id = vm.claimed_flight.fox_log_id; already set
                vm.bookout.fox_claimed = 1;

                vm.has_used_claimed_flight = true;
                vm.has_requested_to_change_times = false;
                // vm.bookout.takeoff_time = vm.bookout.takeoff_time;
                // vm.bookout.landing_time = vm.bookout.landing_time;

                //THIS IS THE KEY HERE delete this one once selected / complete
                

                if(vm.claimed_flight && vm.claimed_flight.id > 0){
                    vm.bookout.claimed_fox_plane_log_sheet_id = vm.claimed_flight.id;
                }
                // (removed) claimed_fox_plane_log_sheet_id = fox_log_id — that is a
                // fox_entries id, not a log sheet id: the backend deletes the log
                // sheet with that id. A row loaded straight from Claim a Flight (or
                // part 2 of a split) IS the row being booked in; nothing to delete.




                //WHAT DOES THIS DO!?

                //set the important bits for the invoice now
                vm.flight_units.brakes_to_brakes = vm.bookout.brakes_time;
                vm.flight_units.airborne_times = vm.bookout.airborne_time;
                vm.flight_units.flight_time = vm.bookout.flight_time;
                vm.flight_units.brakes_times_rounded = vm.bookout.brakes_times_rounded;

                //calculate the invoice yay
                vm.calculate_invoice_for_flight();
                vm.flight_times_complete = true;

                // if(vm.bookout.instructor_id > 0 || vm.bookout.put_id > 0 || vm.this_was_instructional_claim || vm.this_claim_was_instructional || vm.bookout.course_id > 0){
                //    // console.log("process bookout to book in");

                //     preselect_course_and_tuition();
                // }

                //IF THE PIC is authorised to SOLO
                //OR IF THE USER IS OWNER-FLIER!!

                // we need to set the PIC as themselves automatically
                // it feels silly to have to fill it in otherwise. 



            } else { 
                if(vm.bookout.plane_charges.charge_type == "airborne" || vm.bookout.plane_charges.charge_type == "flight"){
                    vm.show_takeoff_landing_times = true;
                }
                // console.log('else');
                
            }



            CourseService.GetCoursesByClubId(booking.club_id)
                .then(function(data){
                    vm.club_courses = CourseService.sortByDisplayOrder(data.items);

                    if(vm.bookout.instructor_id > 0 || vm.bookout.put_id > 0 || vm.this_was_instructional_claim || vm.this_claim_was_instructional || vm.bookout.course_id > 0){
                        // console.log("process bookout to book in");
                        preselect_course_and_tuition();
                        //try_split??
                    }
                });
            //booking.plane_details.location.id
            // vm.bookout.pic = selected_pic;

            // $location.hash('top');
            // $anchorScroll();
            if(vm.scroll){
                vm.scroll = false;
                smoothScroll.toTop();
                vm.show_loading = false;
            }
            

        }


            //nice looking date pickers


            $scope.popup = [];

            $scope.open = function(id, $event) {
                // //console.log("THIS", id);
                //this comment would allow the event not to be affect by clicking it again... not sure this is a good idea
                if($scope.popup[id] && $scope.popup[id].opened == true){
                    $event.preventDefault();
                    $event.stopPropagation();
                } else {
                    $scope.popup[id] = {opened: true};
                }
            };

            $scope.formats = ['dd/MM/yyyy', 'yyyy/MM/dd', 'dd.MM.yyyy', 'shortDate'];
            $scope.format = $scope.formats[0];

            $scope.datePickerOptions = {
                                        format: 'dd/MM/yyyy',
                                        showWeeks: false
                                    };

           

         
        


    }