/**
 * Which tuition is chosen BY ITSELF at v2 book-out and v2 book-in (Instruction prices, the owner's price for every
 * course, 23 Nov 2026): bo_default_tuition (js/v2/bookout/bookout.js) and bki_default_tuition (js/v2/bookin/bookin.js).
 *
 * Since a course's list holds its own types AND the club's every-course ones ("PPL £70", "Flight instruction £60"),
 * "the only one on the list" no longer finds the course's own. The rule must pick the course's OWN type (£70), never
 * the cheaper every-course one by accident; the every-course one only where the course has none (or there is no course).
 *
 * The two functions live inside their controllers, so this test lifts their source out of the real files and runs it
 * on the lists the API gives The Pilot Centre after migration 2026_11_23_190000_tpc_every_course_instruction_price.
 *
 * Run: node tests/instruction-default-tuition-test.js
 */
var fs = require('fs');
var path = require('path');

function lift(file, name) {
    var src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    var at = src.indexOf('function ' + name + '(');
    if (at < 0) { throw new Error(name + ' is not in ' + file); }
    var i = src.indexOf('{', at), depth = 0, end = -1;
    for (; i < src.length; i++) {
        if (src[i] === '{') { depth++; }
        else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return new Function('return (' + src.slice(at, end) + ');')();
}
var bo = lift('js/v2/bookout/bookout.js', 'bo_default_tuition');
var bki = lift('js/v2/bookin/bookin.js', 'bki_default_tuition');
// "The instruction type follows the course" (owner, 23 Nov 2026, B7): what the type becomes when a course's list arrives.
// They call the two functions above, so each is lifted with its sibling in scope.
function liftWith(file, name, dep, depFn) {
    var src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    var at = src.indexOf('function ' + name + '(');
    if (at < 0) { throw new Error(name + ' is not in ' + file); }
    var i = src.indexOf('{', at), depth = 0, end = -1;
    for (; i < src.length; i++) {
        if (src[i] === '{') { depth++; }
        else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    return new Function(dep, 'return (' + src.slice(at, end) + ');')(depFn);
}
var boFollow = liftWith('js/v2/bookout/bookout.js', 'bo_type_for_course', 'bo_default_tuition', bo);
var bkiFollow = liftWith('js/v2/bookin/bookin.js', 'bki_type_for_course', 'bki_default_tuition', bki);

var pass = 0, fail = 0;
function is(got, want, what) {
    var g = got ? got.id : null;
    if (g === want) { pass++; } else { fail++; console.log('FAIL ' + what + ': got ' + g + ', wanted ' + want); }
}

// The Pilot Centre's types, as instructor_charges gives them (offer_shape: any_course marks the club's own)
var PPL = { id: 2, course_id: 13, title: 'PPL', price: 70, any_course: false };
var ADV_IMC = { id: 3, course_id: 3, title: 'Advanced', price: 80, any_course: false };
var ADV_NIGHT = { id: 6, course_id: 6, title: 'Advanced', price: 80, any_course: false };
var ADV_CPL = { id: 7, course_id: 7, title: 'Advanced', price: 80, any_course: false };
var PPL_DUAL = { id: 9, course_id: 12, title: 'PPL', price: 70, any_course: false };
var EVERY = { id: 1404, course_id: 0, title: 'Flight instruction', price: 60, any_course: true };
var COURSE_13 = [PPL, EVERY];                 // instructor_charges/course/13: its own first, then the club's
var COURSE_NONE_OF_ITS_OWN = [EVERY];         // instructor_charges/course/5 (NPPL)
var NO_COURSE = [EVERY];                      // instructor_charges/club/3?offered=1
var WHOLE_CLUB = [ADV_IMC, ADV_NIGHT, ADV_CPL, PPL_DUAL, PPL, EVERY];   // instructor_charges/club/3: the list the book-in opens with

[['book-out', bo], ['book-in', bki]].forEach(function (f) {
    var name = f[0], fn = f[1];
    // (a) a lesson of a course with its own price: the course's own, £70 — never the £60 one
    is(fn(COURSE_13, null), 2, name + ' (a) course with its own price, nothing chosen');
    is(fn(COURSE_13, ''), 2, name + ' (a) nothing chosen (the server sends "")');
    is(fn([EVERY, PPL], null), 2, name + ' (a) whatever the order of the list');
    is(fn(COURSE_13, PPL_DUAL), 2, name + ' (a) a type of ANOTHER course was chosen: the course\'s own');
    // THE case at The Pilot Centre: its bookings arrive with NO course, so the £60 one is already chosen by itself when the
    // instructor picks the course. Picking the course must take the course's own (£70): the cheaper one never stays by accident
    is(fn(COURSE_13, EVERY), 2, name + ' (a) the £60 one was chosen (no course yet), then the course is picked: its own');
    is(fn(COURSE_13, PPL), null, name + ' the course\'s own is already chosen: nothing changes');
    is(fn([ADV_IMC, EVERY], EVERY), 3, name + ' IMC picked after no course: its own Advanced');
    is(fn([PPL, PPL_DUAL, EVERY], EVERY), null, name + ' two of its own: what was chosen stays');
    // (b) a course with none of its own, (c) no course: the club's one for every course
    is(fn(COURSE_NONE_OF_ITS_OWN, null), 1404, name + ' (b) a course with no price of its own');
    is(fn(NO_COURSE, null), 1404, name + ' (c) no course');
    is(fn(NO_COURSE, PPL), 1404, name + ' one on the list replaces what was chosen (as it always did)');
    // several to choose from: none
    is(fn([PPL, PPL_DUAL, EVERY], null), null, name + ' two of its own: the instructor chooses');
    is(fn([EVERY, { id: 1500, any_course: true }], null), null, name + ' two for every course and none of its own: the instructor chooses');
    is(fn([], null), null, name + ' an empty list');
    is(fn(null, null), null, name + ' no list');
    // an older server (no any_course): the rule as it was — only "the one on the list"
    is(fn([{ id: 1 }, { id: 2 }], null), null, name + ' rows without any_course, two: none');
    is(fn([{ id: 1 }], null), 1, name + ' rows without any_course, one: that one');
});

// the book-in page OPENS with every type of the club: "its own" = the types of the FLIGHT's course
is(bki(WHOLE_CLUB, null, 13), 2, 'book-in opens (a) on PPL (HCAP): PPL £70, not the other "PPL" nor the £60 one');
is(bki(WHOLE_CLUB, null, 12), 9, 'book-in opens on Dual check: its own "PPL"');
is(bki(WHOLE_CLUB, null, 5), 1404, 'book-in opens (b) on a course with none of its own: £60');
is(bki(WHOLE_CLUB, null, 0), 1404, 'the rule itself, no course: the one for every course (the page does NOT apply it when it opens: see bki_default_tuition_on_load)');
is(bki(WHOLE_CLUB, PPL, 13), null, 'book-in opens with a tuition already on the flight: nothing changes');
is(bki(WHOLE_CLUB, EVERY, 13), 2, 'the rule itself with the £60 one chosen: the course\'s own (the page does NOT apply it when it opens with a tuition on the flight: the guard below)');
is(bki(WHOLE_CLUB.concat([{ id: 1500, course_id: 0, any_course: true }]), null, 0), null, 'two for every course, no course: the instructor chooses');
is(bki([ADV_IMC, ADV_NIGHT, ADV_CPL, PPL_DUAL, PPL], null, 5), null, 'no every-course price and a course with none: nothing (as before the migration)');
is(bki([ADV_IMC, ADV_NIGHT, ADV_CPL, PPL_DUAL, PPL], null, 0), null, 'no every-course price and no course: nothing (as before the migration)');
is(bki([ADV_IMC, ADV_NIGHT, ADV_CPL, PPL_DUAL, PPL], null, 13), null, 'a club with NO every-course price: the page opens as it always did, nothing chosen by itself');

// the page-opens guard (bki_default_tuition_on_load), read from the source: an instructor on board, not a supervised solo,
// nothing chosen yet, and a course on the flight
var src = fs.readFileSync(path.join(__dirname, '..', 'js/v2/bookin/bookin.js'), 'utf8');
var guard = src.slice(src.indexOf('function bki_default_tuition_on_load('), src.indexOf('vm.instructors = [];'));
[['an instructor on board', /if\(!\(b\.instructor_id > 0\) \|\| b\.authorised_solo \|\| vm\.this_was_supervised_solo\)\{ return false; \}/],
 ['nothing chosen yet', /if\(b\.tuition_required && b\.tuition_required\.id > 0\)\{ return false; \}/],
 ['a course on the flight', /if\(!\(\+b\.course_id > 0\)\)\{ return false; \}/]].forEach(function (g) {
    if (g[1].test(guard)) { pass++; } else { fail++; console.log('FAIL the page-opens guard: ' + g[0]); }
});

// ── "The instruction type follows the course, never the other way" (owner, 23 Nov 2026, B7) ──
// fn(list of the course just chosen, the type chosen until now, the type picked BY HAND for this course [, supervised solo])
var COURSE_IMC = [ADV_IMC, EVERY];                                   // instructor_charges/course/3
var TWO_OWN = [{ id: 20, course_id: 30, any_course: false }, { id: 21, course_id: 30, any_course: false }, EVERY];   // a course with two of its own
[['book-out', boFollow], ['book-in', bkiFollow]].forEach(function (f) {
    var name = f[0] + ' follows the course: ', fn = f[1];
    is(fn(COURSE_13, null, 0), 2, name + 'the course\'s own type (PPL £70)');
    is(fn(COURSE_NONE_OF_ITS_OWN, null, 0), 1404, name + 'a course with none of its own: the club\'s every-course type (£60)');
    is(fn(COURSE_IMC, PPL, 0), 3, name + 'the course changed from PPL to IMC: IMC\'s own, the PPL type goes');
    is(fn(COURSE_NONE_OF_ITS_OWN, PPL, 0), 1404, name + 'changed to a course with none of its own: £60, the PPL type goes');
    is(fn(COURSE_13, EVERY, 0), 2, name + '£60 chosen by itself, then PPL picked: £70');
    // a type picked BY HAND for that same course is kept…
    is(fn(COURSE_13, PPL, 1404), 1404, name + '£60 picked by hand on PPL: it stays when PPL\'s list arrives again');
    is(fn(COURSE_13, ADV_IMC, 1404), 1404, name + 'back on PPL after IMC: the type picked by hand for PPL comes back');
    // …but a hand-pick for ANOTHER course does not travel (hand_id is this course\'s: none)
    is(fn(COURSE_IMC, EVERY, 0), 3, name + '£60 picked by hand on PPL, course changed to IMC: IMC\'s own');
    is(fn(COURSE_13, PPL, 999), 2, name + 'a hand-pick that is no longer offered: the type already chosen stays');
    // several to choose from: none by itself; the one already chosen stays only while this course offers it
    is(fn(TWO_OWN, null, 0), null, name + 'two of its own: the instructor chooses');
    is(fn(TWO_OWN, PPL, 0), null, name + 'two of its own and a type of another course chosen: it goes, none chosen');
    is(fn(TWO_OWN, TWO_OWN[1], 0), 21, name + 'two of its own, one already chosen: it stays');
    is(fn([], PPL, 0), null, name + 'the course offers nothing: none');
});
// book-in only: a supervised solo is never given a type by itself; what it has stays while the course offers it
is(bkiFollow(COURSE_13, null, 0, true), null, 'book-in, a supervised solo: nothing by itself');
is(bkiFollow(COURSE_13, EVERY, 0, true), 1404, 'book-in, a supervised solo: the type it has stays (offered on this course)');
is(bkiFollow(COURSE_IMC, PPL, 0, true), null, 'book-in, a supervised solo, a type of another course: it goes');
is(bkiFollow(COURSE_13, null, 2, true), 2, 'book-in, a supervised solo: the type picked by hand (the book-out\'s pair) is kept');
// the book-in opens with the book-out's course and type: that pair counts as picked by hand (£60 chosen at book-out on PPL)
is(bkiFollow(COURSE_13, EVERY, 1404, false), 1404, 'book-in opens with the book-out\'s pair: £60 on PPL stays');
// …even when that type has been taken off sale since the book-out (no longer on the course's list): a flight that already
// has a course and a type is charged exactly as before
var OFF_SALE = { id: 77, course_id: 13, title: 'PPL (old price)', price: 65, any_course: false };
is(bkiFollow(COURSE_13, OFF_SALE, 77, false), 77, 'book-in, the flight\'s own type taken off sale since: it stays');
is(bkiFollow(COURSE_13, OFF_SALE, 0, false), 2, 'book-in, a type off sale that is NOT the flight\'s own pair: the course\'s own');
// with NO course on a flight that needs one, no type is offered or chosen: the pages say so in their source
var boSrc = fs.readFileSync(path.join(__dirname, '..', 'js/v2/bookout/bookout.js'), 'utf8');
[['book-out: no course yet, no type', /else if\(bo_course_required\(\)\)\{[\s\S]{0,200}vm\.instructor_charges = \[\];\s*vm\.bookout\.tuition_required = null;/, boSrc],
 ['book-in: no course yet, no type', /if\(!cid\)\{[\s\S]{0,200}vm\.instructor_charges = \[\];\s*bki_set_tuition\(null\);/, src],
 ['book-out sends course_id with every book-out', /course_id: \(vm\.bookout\.instructor_id > 0 && vm\.bo_course_chosen\(\) && !vm\.bo_instr_pax_on\(\)\) \? vm\.bookout\.selected_course\.id : 0,/, boSrc],
 // the instructor aboard only as a passenger (24 Nov 2026): the page sends the case only then, and names no instructor
 ['book-out sends instructor_aboard only for a passenger', /instructor_aboard: vm\.bo_instr_pax_on\(\) \? 'passenger' : undefined,/, boSrc],
 ['book-out names no instructor when the instructor is a passenger', /instructor_id: vm\.bo_instr_pax_on\(\) \? 0 : vm\.bookout\.instructor_id,/, boSrc],
 ['book-in: no "No course" choice on a lesson', /&& !vm\.bk_course_required\(\)\)\{ citems\.unshift\(\{ id: 0, kind: 'course', c: null, t: 'No course'/, src]].forEach(function (g) {
    if (g[1].test(g[2])) { pass++; } else { fail++; console.log('FAIL ' + g[0]); }
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
