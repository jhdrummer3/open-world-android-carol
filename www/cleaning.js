/*
 * Open World 2.29.0: Aqua Sona and Sona Cleaning Services, jobs on their own screen (Ctrl+U).
 * 2.29.3: Aqua Sona is a water filtration company: work from home (repair systems and set up new ones
 * remotely) or in person. Sona Cleaning Services cleans homes and offices.
 * Get hired (a short interview first), then work a cleaning shift one step at a time:
 * the company's work van picks you up, so you do not drive. The jobs are on the Jobs screen too.
 * The rules match cleaning_jobs.py in the Linux game.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const CJ_TITLE = "Aqua Sona and Sona Cleaning Services";
const CJ_AQUA = "Aqua Sona", CJ_SONA = "Sona Cleaning Services";

// 2.29.3: Aqua Sona is a water filtration company (from home or in person). The lists come from cleaning_jobs.py.
const CJ_ROLES = [{"id": "aqua_remote_tech", "title": "Remote Water System Technician", "employer": "Aqua Sona", "pay": 230, "category": "cleaning", "field": "water", "sound": "typing_fast", "tasks": ["You fixed a stuck valve remotely and the family had clean water again by lunch.", "You updated twenty filtration systems and caught a failing pump before it broke."], "remote": true, "desc": "Connect to customers' smart water filtration systems, find what is wrong and fix it remotely. $230 per shift. No degree needed. Work from home on the Home Office tab, or in person: the work van takes you to the customer."}, {"id": "aqua_installer", "title": "Water Filtration Installer", "employer": "Aqua Sona", "pay": 240, "category": "cleaning", "field": "water", "sound": "sink_faucet", "tasks": ["You installed a whole-house filter and tested the water: crystal clear.", "You set up a new reverse osmosis system and showed the family how it works."], "remote": true, "desc": "Install new whole-house and under-sink filtration systems, and set them up remotely for customers. $240 per shift. No degree needed. Work from home on the Home Office tab, or in person: the work van takes you to the customer."}, {"id": "aqua_service_tech", "title": "Water Filtration Service Technician", "employer": "Aqua Sona", "pay": 215, "category": "cleaning", "field": "water", "sound": "ratchet", "tasks": ["You changed six filter cartridges and every water test came back clean.", "You found a leak under a sink and fixed it in ten minutes."], "remote": true, "desc": "Repair filtration systems, change filters and membranes, and test the water. $215 per shift. No degree needed. Work from home on the Home Office tab, or in person: the work van takes you to the customer."}, {"id": "sona_house_cleaner", "title": "House Cleaner", "employer": "Sona Cleaning Services", "pay": 170, "category": "cleaning", "field": "cleaning", "sound": "vacuum", "tasks": ["You cleaned two homes from top to bottom.", "You made a kitchen shine, and the family left you a thank-you note."], "remote": false, "desc": "Clean kitchens, bathrooms and living rooms in people's homes. $170 per shift. No degree needed. The company van takes you to each job."}, {"id": "sona_office_cleaner", "title": "Office Cleaner", "employer": "Sona Cleaning Services", "pay": 180, "category": "cleaning", "field": "cleaning", "sound": "vacuum", "tasks": ["You cleaned a whole office floor after everyone went home.", "You vacuumed twenty offices and restocked the restrooms."], "remote": false, "desc": "Empty the trash, vacuum and clean the restrooms in offices after hours. $180 per shift. No degree needed. The company van takes you to each job."}, {"id": "sona_crew_lead", "title": "Cleaning Crew Leader", "employer": "Sona Cleaning Services", "pay": 260, "category": "cleaning", "field": "cleaning", "sound": "pg_broom", "tasks": ["You led a crew of four through a big move-out clean.", "You checked every room and the customer booked you again."], "remote": false, "desc": "Lead a cleaning crew, check their work and talk with customers. $260 per shift. No degree needed. The company van takes you to each job."}];
const CJ_INTERVIEW = [["You find a customer's ring on the floor. What do you do?", "Put it somewhere safe and tell the customer", "Keep it", "Throw it away", "Leave it on the floor"], ["Why should you never mix bleach and ammonia?", "Together they make a poison gas", "They smell too nice", "They stop working", "It wastes soap"], ["A floor is wet after mopping. What do you do?", "Put out a wet floor sign", "Nothing", "Turn off the lights", "Leave quickly"], ["How do you clean a room?", "Top to bottom, so dust falls on parts you have not cleaned yet", "Floor first, then the shelves", "Only the middle", "Whatever is easiest"], ["Why do pool cleaners test the water?", "So the chlorine is right and the water is safe to swim in", "To see how cold it is", "It is just for fun", "To count the leaves"], ["A customer is not happy with a room. What do you say?", "Thank them, ask what was missed and fix it", "Tell them it is fine", "Argue", "Leave"]];
const CJ_WATER_INTERVIEW = [["What does a water filtration system do?", "Removes dirt, chemicals and germs from the water", "Makes the water hotter", "Adds sugar to the water", "Turns water into ice"], ["Before you change a filter, what do you do first?", "Turn off the water supply", "Turn on every faucet", "Shake the pipes", "Nothing"], ["A customer's water tastes bad after a year. What is the likely fix?", "Change the filter cartridges", "Buy a new house", "Add more pipes", "Ignore it"], ["How can you fix a smart filtration system without driving there?", "Connect to it remotely, check its sensors and reset or update it", "Shout at it", "Mail a letter", "You never can"], ["What does a water test check?", "That the water is clean and safe to drink", "How cold it is", "How loud it is", "Its color only"], ["A customer is worried about a new install. What do you do?", "Explain each step and show them how the system works", "Hurry and leave", "Tell them not to worry", "Give them the manual and hang up"]];
const CJ_AQUA_STEPS = [{"key": "v", "prompt": "Climb into the Aqua Sona work van.", "sound": "veh_workvan", "done": "The van pulls up at the customer's house."}, {"key": "o", "prompt": "Turn off the water supply.", "sound": "ratchet", "done": "The water is off."}, {"key": "i", "prompt": "Install the new filtration system under the sink.", "sound": "ratchet", "done": "The new system is in place."}, {"key": "f", "prompt": "Put in fresh filter cartridges.", "sound": "mouse_double", "done": "The filters click into place."}, {"key": "w", "prompt": "Turn the water back on and flush the system.", "sound": "sink_faucet", "done": "Clean water runs through."}, {"key": "t", "prompt": "Test the water and show the customer.", "sound": "splash", "done": "The test is perfect. Done. The van heads back."}];
const CJ_AQUA_WFH_STEPS = [{"key": "l", "prompt": "Log in to the Aqua Sona service portal.", "sound": "typing_slow", "done": "You are logged in."}, {"key": "c", "prompt": "Answer a customer's video call.", "sound": "phone_ring", "done": "Their water is running slowly."}, {"key": "r", "prompt": "Connect to their system remotely and read its sensors.", "sound": "mouse_click", "done": "A clogged filter and a stuck valve."}, {"key": "f", "prompt": "Reset the valve and update the system remotely.", "sound": "typing_fast", "done": "Fixed. The water flows again."}, {"key": "n", "prompt": "Guide another customer through setting up a new system.", "sound": "computer_on", "done": "Their new system is online."}, {"key": "s", "prompt": "Write your service reports and sign off.", "sound": "mouse_double", "done": "Reports sent. Your shift is done."}];
const CJ_SONA_STEPS = [{"key": "v", "prompt": "Climb into the Sona Cleaning Services van.", "sound": "veh_workvan", "done": "The van parks outside the first job."}, {"key": "k", "prompt": "Knock and let yourself in.", "sound": "door_open", "done": "The customer says hello."}, {"key": "t", "prompt": "Empty the trash cans.", "sound": "trash_bin", "done": "The trash is out."}, {"key": "w", "prompt": "Wash the dishes and wipe the counters.", "sound": "dishes", "done": "The kitchen sparkles."}, {"key": "b", "prompt": "Scrub the bathroom sink and tub.", "sound": "sink_faucet", "done": "The bathroom is spotless."}, {"key": "s", "prompt": "Sweep the hard floors.", "sound": "pg_broom", "done": "The floors are swept."}, {"key": "u", "prompt": "Vacuum the carpets.", "sound": "vacuum", "done": "Done. The place looks brand new."}];
const CJ_OLD_AQUA_IDS = {"aqua_pool_tech": "aqua_service_tech", "aqua_spa_tech": "aqua_service_tech"};
for (const r of CJ_ROLES) if (r.employer === CJ_AQUA) r.wfh_steps = CJ_AQUA_WFH_STEPS;

// The jobs join the Jobs screen in their own category, with their own interview.
for (const r of CJ_ROLES) if (!EMPLOYMENT_ROLES.some(x => x.id === r.id)) EMPLOYMENT_ROLES.push(r);
if (typeof JOB_CATEGORIES !== "undefined" && !JOB_CATEGORIES.some(c => c[0] === "cleaning"))
  JOB_CATEGORIES.push(["cleaning", "Aqua Sona water filtration and Sona Cleaning Services"]);
if (typeof INTERVIEW !== "undefined" && !INTERVIEW.cleaning) INTERVIEW.cleaning = CJ_INTERVIEW;
if (typeof INTERVIEW !== "undefined" && !INTERVIEW.water) INTERVIEW.water = CJ_WATER_INTERVIEW;
// 2.29.3: the 2.29.0 pool and spa jobs became water filtration jobs.
load = (orig => function () {
  const d = orig();
  const e = d && d.employment, nid = e && CJ_OLD_AQUA_IDS[e.role_id];
  if (nid) { const r = CJ_ROLES.find(x => x.id === nid); Object.assign(e, { role_id: r.id, role_title: r.title, employer: r.employer, pay: r.pay }); }
  return d;
})(load);
if (typeof DAILY_JOB_CATEGORY_SOUNDS !== "undefined") DAILY_JOB_CATEGORY_SOUNDS.cleaning = "vacuum";

function cleaningJob() {
  const e = data.employment;
  return !!e.hired && CJ_ROLES.some(r => r.id === e.role_id);
}

function cleaningSummary() {
  const e = data.employment;
  if (cleaningJob() && e.employer === CJ_AQUA) return `You work as a ${e.role_title} at Aqua Sona, a water filtration company. ` +
    "Work from home on the Home Office screen or with Work from home below, repairing systems and setting up new ones remotely. " +
    `Or work in person: press Work in person and the van takes you to the customer. Shifts worked: ${e.shifts || 0}.`;
  if (cleaningJob()) return `You work as a ${e.role_title} at ${e.employer}. Press Work in person. ` +
    `The work van picks you up, so you do not need to drive. Shifts worked: ${e.shifts || 0}.`;
  const head = "Aqua Sona is a water filtration company: repair and install systems, from home or in person. Sona Cleaning Services cleans homes and offices. ";
  if (e.hired) return head + `You work as a ${e.role_title} now. Getting a cleaning job here replaces that job.`;
  return head + "Choose a job to get hired. There is a short interview first.";
}

function cleaningHire(r) {
  const e = data.employment;
  if (e.hired && e.role_id === r.id) return no(`You already work as a ${r.title} at ${r.employer}. Press Work in person.`);
  return getHired(r);
}

function cleaningShift() {
  if (!notHandcuffed()) return false;
  if (!cleaningJob()) return no("Get hired by Aqua Sona or Sona Cleaning Services first. Choose a job below.");
  const r = findRole(data.employment.role_id);
  startTask("cleaning", r.employer === CJ_AQUA ? "In-person service visit for Aqua Sona" : `Cleaning shift for ${r.employer}`, r.employer === CJ_AQUA ? CJ_AQUA_STEPS : CJ_SONA_STEPS, () => {
    const before = data.stats.earned, shifts = data.employment.shifts;
    workShift();
    return `Shift ${shifts + 1} done. You earned ${money(data.stats.earned - before)}.`;
  }, `The ${r.employer} van honks outside.`);
  return true;
}

function refreshCleaning() {
  if (!$("cleaning-list")) return;
  setText("cleaning-info", cleaningSummary());
  const e = data.employment;
  syncButtons($("cleaning-list"), [
    ["shift", "Work in person", cleaningShift],
    ["wfh", "Work from home (Aqua Sona)", () => {
      if (!cleaningJob() || data.employment.employer !== CJ_AQUA) return no("Only Aqua Sona jobs can be done from home. Get hired by Aqua Sona first.");
      show("office");
      return officeWfh();
    }],
    ...CJ_ROLES.map(r => [`hire-${r.id}`,
      `${e.hired && e.role_id === r.id ? "Your job: " : "Get hired: "}${r.title} at ${r.employer}, ${money(degreePay(data, r.pay))} per shift`,
      () => cleaningHire(r), r.desc]),
  ]);
}
refreshAll = (orig => function () { orig(); if (data) refreshCleaning(); })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.cleaning = ["page_office", 0.24];
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.cleaning = "wallpaper";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.cleaning = "veh_workvan";
document.addEventListener("keydown", e => {
  if (e.ctrlKey && (e.key === "u" || e.key === "U")) { e.preventDefault(); show("cleaning"); }
});
