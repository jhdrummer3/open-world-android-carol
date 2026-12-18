/* Primary owners: Carol Weeks and Joshua Hildebrand */
/* Open World 2.16.0 for phones, iPhone (web), Windows and Linux: Everyday Life Update.
 * - Commute and Car Care: walk to your car, get in, fasten your seat belt, start the engine, drive to
 *   work (or home, or the gym), park, turn the engine off, get out and walk in. Work on your own car.
 * - Delivery Gigs: drive food and parcels for extra cash, with rush-hour bonuses.
 * - Gym: treadmill, exercise bike, free weights, bench press and stretching.
 * - Eat and Cook: cook breakfast, lunch and dinner yourself, one key per step.
 * - Home Office: work from home and apply for new jobs on your computer.
 * - New jobs: IT Support Technician, Systems Administrator, remote support and data entry, delivery driver.
 * - A game clock: real time, or a time you set yourself.
 * - Screen reader support can be turned on or off (for sighted players), and on Android a button opens
 *   the phone's accessibility settings to turn TalkBack on or off.
 * Every new sound is a real CC0 recording, 44.1 kHz 16-bit uncompressed WAV (see sounds/SOURCES.md).
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

// ---------------------------------------------------------------- new jobs
const LIFE4_ROLES = [
  { id: "it_support", title: "IT Support Technician", employer: "Open World Tech Help Desk", pay: 260, category: "office", field: "tech",
    remote: true, sound: "typing", desc: "Fix computers, printers and Wi-Fi, and help people with their passwords. Can be worked from home.",
    tasks: ["You reset three passwords and set up a new laptop for the front desk.", "You fixed the office Wi-Fi and swapped a jammed printer roller.",
            "You installed updates on twenty computers and answered the help desk phone.", "You set up a screen reader for a new employee and showed them the shortcuts."] },
  { id: "sysadmin", title: "Systems Administrator", employer: "Maple Ridge Data Center", pay: 340, category: "office", field: "tech",
    remote: true, sound: "typing", desc: "Keep servers, backups and networks running. Can be worked from home.",
    tasks: ["You checked last night's backups and replaced a failing hard drive.", "You patched the mail server and tested the firewall.",
            "You moved a website to a faster server with no downtime.", "You wrote a script that saves the team an hour a day."] },
  { id: "remote_support", title: "Remote Customer Support Specialist", employer: "HomeLine Support", pay: 200, category: "office", field: "general",
    remote: true, sound: "typing", desc: "Answer customer chats and emails from your home office.",
    tasks: ["You answered 40 customer chats and solved a tricky billing question.", "You helped a grandmother set up video calls with her family.",
            "You cleared the email queue before lunch."] },
  { id: "data_entry", title: "Work-from-Home Data Entry Clerk", employer: "Sunvale Records", pay: 170, category: "office", field: "general",
    remote: true, sound: "typing", desc: "Type up forms and check records, from home.",
    tasks: ["You typed up 200 order forms without a mistake.", "You checked and fixed 150 customer addresses."] },
  { id: "delivery_driver", title: "Delivery Driver", employer: "QuickDrop Delivery", pay: 190, category: "trades", field: "general",
    sound: "engine_car", desc: "Drive a full shift of food and parcel deliveries around town.",
    tasks: ["You made 14 deliveries and got a five-star rating.", "You drove 60 miles of deliveries and every order arrived hot."] },
];
for (const r of LIFE4_ROLES) if (!EMPLOYMENT_ROLES.some(x => x.id === r.id)) EMPLOYMENT_ROLES.push(r);
// Jobs that can also be done from the home office.
const REMOTE_ROLES = new Set(["it_support", "sysadmin", "remote_support", "data_entry", "software_dev", "a11y_engineer", "accountant", "marketing_manager"]);
const canWorkFromHome = id => { const r = findRole(id); return !!(r && (r.remote || REMOTE_ROLES.has(r.id))); };

// ---------------------------------------------------------------- save data
const newCommute = () => ({ at: "home", state: "foot", belt: false, condition: 100, trips: 0, jobs_done: [] });
const newGigs = () => ({ done: 0, earned: 0, best_tip: 0 });
const newGym = () => ({ member: false, visits: 0, minutes: 0, best: {} });
const newKitchen = () => ({ meals: 0, cooked: {}, last: "" });
const newOffice = () => ({ owned: false, computer: false, remote_shifts: 0, applications: 0 });
const LIFE4_SAVE = { commute: newCommute, gigs: newGigs, gym: newGym, kitchen: newKitchen, office: newOffice };
newSave = (orig => function () {
  const s = orig();
  for (const k in LIFE4_SAVE) s[k] = LIFE4_SAVE[k]();
  Object.assign(s.settings, { reader: true, clock_mode: "real", clock_offset: 0 });
  return s;
})(newSave);
load = (orig => function () {
  const d = orig();
  for (const k in LIFE4_SAVE) {
    const b = LIFE4_SAVE[k]();
    if (!d[k] || typeof d[k] !== "object") d[k] = b;
    for (const x in b) if (!(x in d[k])) d[k][x] = b[x];
  }
  for (const [k, v] of [["reader", true], ["clock_mode", "real"], ["clock_offset", 0]]) if (!(k in d.settings)) d.settings[k] = v;
  // A drive cut short when the app closed: you are still parked where you started, engine off.
  if (d.commute.state === "driving") d.commute.state = "seated";
  if (d.commute.state === "running") d.commute.state = "seated";
  return d;
})(load);

// ---------------------------------------------------------------- game clock
function gameNow() {
  const off = data && data.settings.clock_mode === "custom" ? data.settings.clock_offset || 0 : 0;
  return new Date(Date.now() + off);
}
function clockText(d = gameNow()) {
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0"), ap = h < 12 ? "AM" : "PM";
  h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
function sayTime() {
  const d = gameNow();
  say(`It is ${clockText(d)}, ${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}.` +
      (data.settings.clock_mode === "custom" ? " This is your custom game clock." : ""));
}
function setCustomClock(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return no("Type a time like 7:30 or 18:45.");
  const now = new Date(), want = new Date(now);
  want.setHours(+m[1], +m[2], 0, 0);
  data.settings.clock_mode = "custom";
  data.settings.clock_offset = want - now;
  return done(`Game clock set to ${clockText()}. It keeps running from there.`);
}
function useRealClock() {
  data.settings.clock_mode = "real"; data.settings.clock_offset = 0;
  return done(`The game clock now follows the real time: ${clockText()}.`);
}
function mealOfDay() { const h = gameNow().getHours(); return h < 11 ? "breakfast" : h < 16 ? "lunch" : "dinner"; }
function rushHour() { const h = gameNow().getHours(); return (h >= 11 && h < 14) || (h >= 17 && h < 21); }

// ---------------------------------------------------------------- screen reader on or off
// With screen reader support off, the game is silent of speech: sighted players read the screen.
say = (orig => function (text, urgent = true) {
  if (data && data.settings.reader === false) { $("status").textContent = text; return; }
  return orig(text, urgent);
})(say);
CHECKS.unshift(["reader", "Screen reader support", "Speak game messages and send them to TalkBack, NVDA, JAWS or Narrator. Turn off to play by sight only."]);

// ---------------------------------------------------------------- timed scenes with sound
// Plays a list of steps one after another: [delay ms, text or "", sound or "", loop sound or ""].
let busy = null;
function playScene(steps, finish, label) {
  if (busy) return no(`Wait a moment, you are still ${busy}.`);
  busy = label || "busy";
  setBusyLine(label);
  let t = 0;
  steps.forEach(([wait, text, sound, loop]) => {
    t += wait;
    setTimeout(() => {
      if (sound) sfx(sound);
      if (loop === "-") Sfx.hush("car"); else if (loop && snd()) Sfx.scene("car", loop, 0.32, true);
      if (text) { setBusyLine(text); say(text, false); }
    }, t);
  });
  setTimeout(() => { busy = null; setBusyLine(""); finish(); }, t + 900);
  return true;
}
function setBusyLine(t) { document.querySelectorAll(".life4-busy").forEach(p => { p.textContent = t || ""; p.hidden = !t; }); }
function walkSteps(n, indoor) {
  const s = [];
  for (let i = 0; i < n; i++) s.push([420, "", indoor ? "indoor_step" : "footstep", ""]);
  return s;
}

// ---------------------------------------------------------------- commute and car care
const PLACES = { home: "home", work: "work", gym: "the gym" };
const carName = () => truckDef().name;
const carLoop = () => truckDef().sound === "truck" ? "engine_idle" : "engine_car";
function carBroken() { return data.commute.condition < 15; }

function commuteItems() {
  const c = data.commute, at = c.at, items = [];
  const placeName = PLACES[at];
  if (trip) return [["busy", "You are on a delivery job on the Drive screen. Finish it first.", () => show("drive")]];
  switch (c.state) {
    case "foot":
      items.push(["tocar", "Walk to your car", walkToCar]);
      if (at === "work" && data.employment.hired) items.push(["shift", `Work your shift (${money(degreePay(data, data.employment.pay))})`, workAtWork]);
      if (at === "gym") items.push(["gymin", "Go inside the gym", () => show("gym")]);
      if (at === "home") items.push(["eat", "Go to the kitchen", () => show("eat")], ["office", "Go to your home office", () => show("office")]);
      break;
    case "by_car":
      items.push(["getin", `Unlock and get in your ${carName()}`, getIn], ["walkin", at === "home" ? "Walk back inside your home" : `Walk into ${placeName}`, walkIn]);
      break;
    case "seated":
      if (!c.belt) items.push(["belt", "Fasten your seat belt", () => belt(true)]);
      items.push(["start", "Start the engine", startCar]);
      items.push(["getout", c.belt ? "Unbuckle and get out" : "Get out of the car", getOut]);
      break;
    case "running":
      for (const dest of ["work", "home", "gym"]) {
        if (dest === at) continue;
        items.push([`to-${dest}`, `Drive to ${PLACES[dest]}`, () => driveTo(dest)]);
      }
      items.push(["off", "Turn off the engine", stopCar], ["horn", "Honk the horn", () => sfx("car_horn")]);
      break;
  }
  return items;
}
function commuteText() {
  const c = data.commute, where = PLACES[c.at];
  const state = { foot: `You are at ${where}, on foot.`, by_car: `You are standing next to your ${carName()} at ${where}.`,
                  seated: `You are sitting in your ${carName()} at ${where}, engine off${c.belt ? ", seat belt on" : ""}.`,
                  running: `You are in your ${carName()} at ${where}, engine running.`, driving: "You are driving." }[c.state];
  return `${state} Car condition ${c.condition} percent. ${c.trips} trips driven.`;
}
function walkToCar() {
  const c = data.commute;
  return playScene([...walkSteps(5, false), [300, `You walk out to your ${carName()}.`, "", ""]], () => { c.state = "by_car"; done(commuteText()); }, "walking to your car");
}
function walkIn() {
  const c = data.commute, indoor = c.at !== "home";
  return playScene([[0, "", "car_alarm", ""], [500, "You lock the car with a beep.", "", ""], ...walkSteps(6, false), [200, "", "door_open", ""], ...walkSteps(3, indoor),
                    [300, "", "door_close", ""]], () => {
    c.state = "foot";
    if (c.at === "home") { data.home.inside = true; roomSound(300); }
    done(c.at === "work" ? `You walk into work${data.employment.hired ? " at " + data.employment.employer : ""}. ${data.employment.hired ? "Work your shift when you are ready." : "You have no job yet; get hired on the Jobs screen."}`
                         : `You walk into ${PLACES[c.at]}.`);
  }, "walking in");
}
function getIn() {
  const c = data.commute;
  return playScene([[0, "", "keys_jingle", ""], [500, "", "door_unlock", ""], [500, "", "cab_open", ""], [700, "You get into the driver's seat.", "couch_sit", ""],
                    [600, "", "cab_close", ""]], () => { c.state = "seated"; c.belt = false; done("You are in the driver's seat. Fasten your seat belt, then start the engine."); }, "getting in");
}
function belt(on) {
  data.commute.belt = on; sfx("seat_belt");
  return done(on ? "Click. Your seat belt is fastened." : "You unbuckle your seat belt.");
}
function startCar() {
  const c = data.commute;
  if (!c.belt) { sfx("warning"); say("Ding ding. Fasten your seat belt first.", true); return false; }
  if (carBroken()) {
    sfx("engine_start_car");
    return no(`The engine cranks but will not start. Your car is at ${c.condition} percent. Work on it below, or have the mechanic repair it at the Garage.`);
  }
  Sfx.startEngine(truckDef().sound === "truck" ? "truck" : "car");
  setTimeout(() => { if (snd() && data.commute.state === "running") Sfx.scene("car", carLoop(), 0.3, true); }, 1300);
  c.state = "running";
  return done(`The engine starts. Your ${carName()} is idling.${c.condition < 40 ? " The check engine light is on. Your car needs work soon." : ""}`);
}
function stopCar() {
  const c = data.commute;
  Sfx.hush("car"); sfx("engine_off");
  c.state = "seated";
  return done("You turn off the engine and take out the key.");
}
function getOut() {
  const c = data.commute, steps = [];
  if (c.belt) steps.push([0, "", "seat_belt", ""]);
  steps.push([500, "", "cab_open", ""], [700, "You get out of the car.", "", ""], [300, "", "cab_close", ""]);
  return playScene(steps, () => { c.belt = false; c.state = "by_car"; done(`You are standing next to your ${carName()}.`); }, "getting out");
}
const ROAD_EVENTS = [
  [["You stop at a red light.", "air_brake"], ["Green light. You pull away.", "engine_rev"]],
  [["A car cuts in front of you, and you tap the brakes.", "skid"], ["Someone honks behind you.", "car_horn"]],
  [["Traffic is smooth on Main Street.", ""], ["You pass a school bus with its lights off.", "pass_whoosh"]],
  [["It starts to rain, and you turn on the wipers.", "rain"], ["The rain eases off.", ""]],
  [["A police car passes with its siren on, and you pull over to let it by.", "siren"], ["You pull back into traffic.", "indicator_on"]],
];
function driveTo(dest) {
  const c = data.commute;
  if (dest === "work" && !data.employment.hired) return no("You have no job to drive to yet. Get hired on the Jobs screen or apply online from your home office.");
  const ev = pick(ROAD_EVENTS), loop = carLoop();
  c.state = "driving";
  refreshAll();
  const steps = [[0, `You put it in drive and pull out, heading to ${PLACES[dest]}.`, "gear", loop], [2200, "", "indicator_on", loop], [1200, "", "indicator_off", ""],
                 [1600, ev[0][0], ev[0][1], ""], [3000, ev[1][0], ev[1][1], ""], [3000, `You turn into the parking lot at ${PLACES[dest]}.`, "indicator_on", ""],
                 [2000, "You park and shift into park. The engine is still running.", "gear", ""]];
  return playScene(steps, () => {
    c.at = dest; c.state = "running"; c.trips += 1;
    c.condition = clamp(c.condition - (1 + Math.floor(Math.random() * 3)));
    data.home.inside = false;
    if (data.life) useEnergy(data.life, 2);
    done(`You arrived at ${PLACES[dest]} at ${clockText()}. Turn off the engine and get out when you are ready.`);
  }, `driving to ${PLACES[dest]}`);
}
function workAtWork() {
  const e = data.employment;
  return playScene([[0, `You clock in at ${e.employer}.`, "door_open", ""], ...walkSteps(2, true)], () => {
    const before = e.shifts;
    workShift();
    if (e.shifts > before) {
      const bonus = 15;
      data.money = cents(data.money + bonus);
      save(); refreshAll();
      say(`You drove in and were on time, so your boss added a ${money(bonus)} on-time bonus.`, false);
    }
  }, "working");
}

// Work on your own car (do it yourself, cheaper than the mechanic).
const CAR_WORK = [
  { id: "oil", name: "Change the oil and filter", price: 45, fix: 12, sounds: ["car_hood", "toolbox", "wrench", "glug", "wrench"], text: "You drain the old oil, put on a new filter and pour in fresh oil." },
  { id: "tires", name: "Rotate the tires and check the pressure", price: 0, fix: 6, sounds: ["toolbox", "wrench", "wrench", "air_brake", "wrench"], text: "You jack up the car, swap the tires front to back and top up the air." },
  { id: "brakes", name: "Replace the brake pads", price: 80, fix: 15, sounds: ["toolbox", "wrench", "gear", "wrench", "wrench"], text: "You take off each wheel, put in new brake pads and test the pedal." },
  { id: "battery", name: "Put in a new battery", price: 120, fix: 10, sounds: ["car_hood", "wrench", "heavy_hit", "wrench", "engine_start_car"], text: "You swap the old battery for a new one. The engine starts right up." },
  { id: "filter", name: "Change the air filter", price: 25, fix: 5, sounds: ["car_hood", "cab_open", "cab_close"], text: "You pop out the dusty air filter and click in a clean one." },
  { id: "wash", name: "Wash and wax the car", price: 10, fix: 3, sounds: ["sink_faucet", "splash", "glug"], text: "You wash, rinse and wax your car until it shines." },
];
function carWork(w) {
  const c = data.commute;
  if (c.state === "running" || c.state === "driving") return no("Turn off the engine before you work on the car.");
  if (c.condition >= 100) return no("Your car is already in perfect shape.");
  return checkout(w.price, w.name.toLowerCase(), () => {
    const steps = w.sounds.map((s, i) => [i ? 1100 : 0, i ? "" : `${w.name}. You open the garage and get to work.`, s, ""]);
    steps.push([900, w.text, "", ""]);
    playScene(steps, () => {
      c.condition = clamp(c.condition + w.fix);
      if (data.life) useEnergy(data.life, 4);
      done(`Done! Your car is now at ${c.condition} percent.`);
    }, "working on your car");
    return true;
  });
}

// ---------------------------------------------------------------- delivery gigs
const GIG_PLACES = ["Pizza Palace", "Golden Dragon", "Burger Barn", "Taco Town", "Main Street Pharmacy", "Fresh Mart", "Corner Bakery", "Sushi Bay"];
const GIG_ITEMS = ["two large pizzas", "a family dinner", "burgers and fries", "a taco box", "a prescription", "a bag of groceries", "a dozen donuts", "a sushi platter"];
const GIG_NAMES = ["Maria", "James", "Aisha", "Tom", "Grace", "Luis", "Priya", "Ben", "Rose", "Sam"];
function takeGig() {
  if (trip) return no("Finish your drive on the Drive screen first.");
  if (carBroken()) return no(`Your car is too worn out to deliver, at ${data.commute.condition} percent. Fix it on the Commute and Car Care screen.`);
  if (data.life && data.life.energy < 8) return no("You are too tired to drive. Rest first.");
  const i = Math.floor(Math.random() * GIG_PLACES.length), place = GIG_PLACES[i], item = GIG_ITEMS[i], who = pick(GIG_NAMES);
  const miles = 2 + Math.floor(Math.random() * 9), rush = rushHour();
  let pay = 25 + miles * 5;
  if (rush) pay = Math.round(pay * 1.5);
  const tip = 5 + Math.floor(Math.random() * 26), loop = carLoop();
  const steps = [[0, `New order! Pick up ${item} at ${place} for ${who}, ${miles} miles. Pays ${money(pay)}${rush ? ", with a rush-hour bonus" : ""}.`, "notification", ""],
                 [2500, "You start the car and head to the restaurant.", "engine_start_car", ""], [1200, "", "", loop],
                 [3500, `You arrive at ${place} and run inside.`, "cab_close", "-"], [900, "", "shop_bell", ""],
                 [1200, "The order is ready. You grab the bag.", "shopping_bag", ""], [1200, "", "cab_close", ""],
                 [800, `You drive to ${who}'s house.`, "engine_start_car", ""], [1200, "", "", loop],
                 [4000, "You pull up and walk to the door.", "cab_close", "-"], ...walkSteps(4, false),
                 [300, "", "doorbell", ""], [2200, `${who} opens the door. "Thank you so much!"`, "door_open", ""]];
  return playScene(steps, () => {
    const g = data.gigs, total = pay + tip;
    g.done += 1; g.earned += total; g.best_tip = Math.max(g.best_tip, tip);
    data.stats.earned += total;
    data.commute.condition = clamp(data.commute.condition - 1);
    if (data.life) useEnergy(data.life, 4);
    let where;
    if (data.bank.opened) { data.bank.checking = cents(data.bank.checking + total); bankLog(`QuickDrop delivery pay, plus ${money(total)}`); where = "sent to your bank"; sfx("bank_atm"); }
    else { data.money = cents(data.money + total); where = "paid in cash"; sfx("cash"); }
    done(`Delivered! You earned ${money(pay)} plus a ${money(tip)} tip, ${money(total)} ${where}. ${g.done} deliveries, ${money(g.earned)} earned in all.`);
  }, "on a delivery");
}

// ---------------------------------------------------------------- gym
const GYM_WORKOUTS = [
  { id: "walk", name: "Walk on the treadmill", loop: "treadmill", ms: 6000, energy: 6, health: 4, mental: 4, minutes: 20, text: "You walk at a brisk pace on the treadmill." },
  { id: "jog", name: "Jog on the treadmill", loop: "treadmill", ms: 7000, energy: 10, health: 7, mental: 6, minutes: 25, text: "You jog steadily, the belt humming under your feet." },
  { id: "run", name: "Run on the treadmill", loop: "treadmill", ms: 8000, energy: 16, health: 10, mental: 8, minutes: 30, text: "You run hard, breathing fast. What a workout!" },
  { id: "bike", name: "Ride the exercise bike", loop: "exercise_bike", ms: 7000, energy: 8, health: 7, mental: 6, minutes: 25, text: "You pedal the exercise bike, the flywheel whirring." },
  { id: "bike_hard", name: "Ride the exercise bike uphill (hard)", loop: "exercise_bike", ms: 8000, energy: 14, health: 10, mental: 7, minutes: 30, text: "You crank up the resistance and climb the virtual hill." },
  { id: "weights", name: "Lift free weights", loop: "", ms: 6000, energy: 10, health: 8, mental: 5, minutes: 20, text: "You do curls and shoulder presses with the dumbbells." },
  { id: "bench", name: "Bench press", loop: "", ms: 6000, energy: 12, health: 9, mental: 5, minutes: 20, text: "You do three sets on the bench press with a spotter." },
  { id: "stretch", name: "Stretch and cool down", loop: "", ms: 5000, energy: -6, health: 3, mental: 8, minutes: 15, text: "You stretch slowly and catch your breath." },
];
function gymWorkout(w) {
  const g = data.gym;
  if (!g.member) return no("Buy a gym membership first, below.");
  if (data.life && w.energy > 0 && data.life.energy < w.energy) return no("You are too tired for that. Try stretching, or rest at home.");
  const steps = [[0, `${w.name}. ${w.text}`, w.loop ? "" : "weights_clank", w.loop || ""]];
  const beats = Math.floor(w.ms / 1500);
  for (let i = 0; i < beats; i++) steps.push([1500, "", w.loop ? "gym_breath" : (i % 2 ? "weights_clank" : "gym_breath"), ""]);
  steps.push([600, "", w.loop ? "" : "weights_clank", w.loop ? "-" : ""]);
  return playScene(steps, () => {
    Sfx.hush("car");
    g.visits += 1; g.minutes += w.minutes; g.best[w.id] = (g.best[w.id] || 0) + 1;
    if (data.life) {
      data.life.energy = clamp(data.life.energy - w.energy);
      data.life.health = clamp(data.life.health + w.health);
      data.life.mental = clamp(data.life.mental + w.mental);
    }
    done(`Great job! ${w.minutes} minutes done. ${data.life ? `Health ${data.life.health}, energy ${data.life.energy}, mood ${data.life.mental}. ` : ""}${g.minutes} gym minutes in all.`);
  }, "working out");
}
function buyGym() {
  if (data.gym.member) return no("You are already a member.");
  return checkout(40, "a gym membership", () => {
    data.gym.member = true; sfx("card_tap"); sfx("chime", 600);
    return done("Welcome to Iron Valley Fitness! Your membership card is ready. Pick a machine.");
  });
}

// ---------------------------------------------------------------- eat and cook
// Keys: F fridge, C chop, S stove, P pan or pot, K cook and stir, O toaster, M microwave, W wash, E eat.
const COOK_KEYS = {
  f: ["Open the fridge and take out the food", "fridge_open"], c: ["Chop", "knife_chop"], s: ["Turn on the stove", "stove_click"],
  p: ["Put the pan on the stove", "pots_pans"], k: ["Cook and stir", "frying"], b: ["Boil", "boiling"], o: ["Toast", "toaster"],
  m: ["Microwave", "microwave"], w: ["Wash your hands", "sink_faucet"], e: ["Sit down and eat", "eat_meal"],
};
const RECIPES = {
  breakfast: [
    { id: "eggs", name: "Scrambled eggs and toast", price: 4, energy: 20, health: 4, steps: [["w", "Wash your hands"], ["f", "Get eggs, butter and bread from the fridge"], ["s", "Turn on the stove"], ["p", "Put the frying pan on the stove"], ["k", "Scramble the eggs in the pan"], ["o", "Toast the bread"], ["e", "Sit down and eat"]] },
    { id: "pancakes", name: "Pancakes with syrup", price: 5, energy: 22, health: 2, steps: [["w", "Wash your hands"], ["f", "Get milk and eggs from the fridge"], ["s", "Turn on the stove"], ["p", "Put the griddle on the stove"], ["k", "Pour and flip the pancakes"], ["e", "Sit down and eat"]] },
    { id: "oatmeal", name: "Oatmeal with fruit", price: 3, energy: 18, health: 6, steps: [["f", "Get milk and berries from the fridge"], ["c", "Chop the banana"], ["m", "Microwave the oatmeal"], ["e", "Sit down and eat"]] },
  ],
  lunch: [
    { id: "grilled_cheese", name: "Grilled cheese and tomato soup", price: 5, energy: 22, health: 3, steps: [["w", "Wash your hands"], ["f", "Get cheese, butter and bread"], ["s", "Turn on the stove"], ["p", "Put the pan on the stove"], ["k", "Grill the sandwich until golden"], ["m", "Microwave the soup"], ["e", "Sit down and eat"]] },
    { id: "chicken_salad", name: "Chicken salad", price: 7, energy: 20, health: 8, steps: [["w", "Wash your hands"], ["f", "Get chicken, lettuce and tomatoes"], ["c", "Chop the lettuce and tomatoes"], ["c", "Slice the chicken"], ["e", "Sit down and eat"]] },
    { id: "turkey_sandwich", name: "Turkey sandwich", price: 6, energy: 20, health: 5, steps: [["f", "Get turkey, cheese and bread"], ["c", "Slice the tomato"], ["o", "Toast the bread"], ["e", "Sit down and eat"]] },
  ],
  dinner: [
    { id: "spaghetti", name: "Spaghetti with meat sauce", price: 9, energy: 30, health: 5, steps: [["w", "Wash your hands"], ["f", "Get ground beef and sauce"], ["c", "Chop the onion"], ["s", "Turn on the stove"], ["p", "Put a big pot of water on"], ["b", "Boil the pasta"], ["k", "Brown the beef and stir in the sauce"], ["e", "Sit down and eat"]] },
    { id: "steak", name: "Steak and baked potatoes", price: 15, energy: 32, health: 6, steps: [["w", "Wash your hands"], ["f", "Get the steaks and potatoes"], ["m", "Microwave the potatoes"], ["s", "Turn on the stove"], ["p", "Heat the cast iron pan"], ["k", "Sear the steaks"], ["e", "Sit down and eat"]] },
    { id: "stir_fry", name: "Chicken stir fry with vegetables", price: 11, energy: 28, health: 9, steps: [["w", "Wash your hands"], ["f", "Get chicken and vegetables"], ["c", "Chop the peppers and broccoli"], ["c", "Slice the chicken"], ["s", "Turn on the stove"], ["p", "Heat the wok"], ["k", "Stir fry everything"], ["e", "Sit down and eat"]] },
  ],
};
let cooking = null; // {meal, recipe, step}
function startCooking(meal, r) {
  if (!hasResidence()) return no("You need a kitchen. Rent an apartment or buy a home on the Home screen first.");
  if (cooking) return no("You are already cooking. Finish that first, or tap Stop cooking.");
  return checkout(r.price, `groceries for ${r.name.toLowerCase()}`, () => {
    cooking = { meal, recipe: r, step: 0 };
    data.home.inside = true;
    if (snd()) Sfx.scene("room", "room_kitchen", 0.3, true);
    refreshEat();
    say(`Cooking ${meal}: ${r.name}. ${r.steps.length} steps. ${cookPrompt()}`);
    return true;
  });
}
function cookPrompt() {
  const [k, what] = cooking.recipe.steps[cooking.step];
  return `Step ${cooking.step + 1}: ${what}. Press ${k.toUpperCase()}, or tap the button.`;
}
function cookKey(k) {
  if (!cooking || busy) return false;
  const [want, what] = cooking.recipe.steps[cooking.step];
  if (k !== want) {
    sfx("warning");
    return no(`Not that one. ${COOK_KEYS[k] ? COOK_KEYS[k][0] + " is not next. " : ""}${cookPrompt()}`);
  }
  const sound = COOK_KEYS[k][1], long = k === "k" || k === "b";
  const steps = [[0, "", sound, long ? sound : ""]];
  if (k === "c") steps.push([500, "", "knife_chop", ""], [500, "", "knife_chop", ""]);
  if (k === "f") steps.push([1400, "", "fridge_close", ""]);
  if (k === "w") steps.push([1800, "", "", ""]);
  if (long) steps.push([4500, "", "", "-"]);
  if (k === "e") steps.push([1500, "", "silverware", ""], [1500, "", "eat_meal", ""]);
  return playScene(steps, () => {
    Sfx.hush("car");
    cooking.step += 1;
    if (cooking.step < cooking.recipe.steps.length) { refreshEat(); return say(`Done: ${what}. ${cookPrompt()}`); }
    const { meal, recipe: r } = cooking, kt = data.kitchen;
    cooking = null;
    kt.meals += 1; kt.cooked[r.id] = (kt.cooked[r.id] || 0) + 1; kt.last = `${meal}: ${r.name}`;
    if (data.life) { data.life.energy = clamp(data.life.energy + r.energy); data.life.health = clamp(data.life.health + r.health); data.life.mental = clamp(data.life.mental + 3); }
    sfx("dishes", 600);
    done(`Delicious! You cooked and ate ${r.name} for ${meal}. ${data.life ? `Energy ${data.life.energy}, health ${data.life.health}. ` : ""}You have cooked ${kt.meals} meals.`);
  }, what.toLowerCase());
}
function stopCooking() { cooking = null; Sfx.hush("car"); return done("You stop cooking and put the food away."); }

// ---------------------------------------------------------------- home office
function buyOffice() {
  if (!hasResidence()) return no("You need a home first. Rent an apartment or buy a home on the Home screen.");
  if (data.office.owned) return no("You already have a home office.");
  return checkout(1500, "a home office: desk, chair, computer and headset", () => {
    data.office.owned = true;
    sfx("build_hammer"); sfx("computer_on", 1200);
    return done("Your home office is set up: a desk, a comfy chair, a fast computer with a screen reader, and a headset. Go to the Home Office screen to work from home or apply for jobs.");
  });
}
function computerPower(on) {
  if (!data.office.owned) return no("Set up your home office first.");
  data.office.computer = on;
  if (on) { sfx("computer_on"); sfx("mouse_click", 2200); } else sfx("light_switch");
  return done(on ? "Your computer starts up and the screen reader says: Desktop. Ready." : "You shut down your computer.");
}
function needComputer() {
  if (!data.office.owned) return no("Set up a home office first, on this screen.");
  if (!data.office.computer) return no("Turn on your computer first.");
  if (trip) return no("Finish your drive first.");
  return true;
}
function remoteShift() {
  if (needComputer() !== true) return false;
  const e = data.employment;
  if (!e.hired) return no("You have no job yet. Apply for one on this computer below.");
  if (!canWorkFromHome(e.role_id)) return no(`Your job as ${e.role_title} cannot be done from home. Apply for a remote job below, like IT Support Technician or Remote Customer Support Specialist.`);
  const steps = [[0, `You log in to work as ${e.role_title} from home.`, "mouse_click", ""], [700, "", "typing", ""], [2400, "", "mouse_click", ""],
                 [600, "A video meeting starts. You say good morning to the team.", "phone_ring", ""], [2600, "", "typing_2", ""], [3000, "", "mouse_click", ""]];
  return playScene(steps, () => {
    const before = e.shifts;
    workShift();
    if (e.shifts > before) { data.office.remote_shifts += 1; save(); say("No commute today, so you saved on gas and time.", false); }
  }, "working from home");
}
function applyOnline(r) {
  if (needComputer() !== true) return false;
  data.office.applications += 1;
  return playScene([[0, `You open the job site and apply for ${r.title} at ${r.employer}.`, "mouse_click", ""], [600, "", "typing", ""], [2300, "", "mouse_click", ""],
                    [600, "Application sent. They want to interview you by video right now.", "notification", ""]], () => getHired(r), "applying for a job");
}

// ---------------------------------------------------------------- screens
function refreshCommute() {
  if (!$("commute-info")) return;
  setText("commute-info", busy && data.commute.state === "driving" ? "You are driving." : commuteText());
  syncButtons($("commute-actions"), busy ? [] : commuteItems());
  syncButtons($("carwork-list"), CAR_WORK.map(w => [w.id, `${w.name} (${w.price ? money(w.price) : "free"}, plus ${w.fix} percent)`, () => carWork(w)]));
}
function refreshGigs() {
  if (!$("gig-info")) return;
  const g = data.gigs;
  setText("gig-info", `${g.done} deliveries done, ${money(g.earned)} earned, best tip ${money(g.best_tip)}. ${rushHour() ? "It is rush hour now: orders pay 50 percent more." : "Rush hours are 11 AM to 2 PM and 5 PM to 9 PM: orders pay 50 percent more."}`);
}
function refreshGym() {
  if (!$("gym-info")) return;
  const g = data.gym;
  setText("gym-info", g.member ? `Iron Valley Fitness member. ${g.visits} workouts, ${g.minutes} minutes.${data.life ? ` Energy ${data.life.energy}, health ${data.life.health}.` : ""}`
                               : "Iron Valley Fitness. A membership is $40. Treadmills, exercise bikes, free weights and a bench press.");
  syncButtons($("gym-list"), g.member ? GYM_WORKOUTS.map(w => [w.id, w.name, () => gymWorkout(w)]) : [["join", "Buy a gym membership ($40)", buyGym]]);
}
function refreshEat() {
  if (!$("eat-info")) return;
  const kt = data.kitchen;
  if (cooking) {
    const [k, what] = cooking.recipe.steps[cooking.step];
    setText("eat-info", `Cooking ${cooking.recipe.name}. Step ${cooking.step + 1} of ${cooking.recipe.steps.length}.`);
    setText("cook-key", `Press ${k.toUpperCase()}: ${what}`);
    $("cook-key").hidden = false;
    syncButtons($("eat-list"), [[`step${cooking.step}`, `${k.toUpperCase()}: ${what}`, () => cookKey(k)], ["stop", "Stop cooking", stopCooking]]);
    return;
  }
  $("cook-key").hidden = true;
  const now = mealOfDay();
  setText("eat-info", `It is ${clockText()}, time for ${now}. You have cooked ${kt.meals} meals.${kt.last ? " Last: " + kt.last + "." : ""} Choose a meal; each step has its own key.`);
  const items = [];
  for (const meal of [now, ...["breakfast", "lunch", "dinner"].filter(m => m !== now)]) {
    for (const r of RECIPES[meal]) items.push([`${meal}-${r.id}`, `${meal[0].toUpperCase() + meal.slice(1)}: ${r.name} (${money(r.price)} groceries)`, () => startCooking(meal, r)]);
  }
  syncButtons($("eat-list"), items);
}
function refreshOffice() {
  if (!$("office-info")) return;
  const o = data.office, e = data.employment;
  if (!o.owned) {
    setText("office-info", "You have no home office yet. Set one up for $1,500: a desk, chair, computer and headset.");
    syncButtons($("office-actions"), [["buy", "Set up a home office ($1,500)", buyOffice]]);
    syncButtons($("wfh-list"), []); syncButtons($("apply-list"), []);
    return;
  }
  setText("office-info", `Your home office. The computer is ${o.computer ? "on" : "off"}. ${o.remote_shifts} shifts worked from home, ${o.applications} applications sent.`);
  syncButtons($("office-actions"), [o.computer ? ["off", "Shut down the computer", () => computerPower(false)] : ["on", "Turn on the computer", () => computerPower(true)]]);
  const wfh = [];
  if (e.hired) wfh.push(["wfh", canWorkFromHome(e.role_id) ? `Work from home as ${e.role_title} (${money(degreePay(data, e.pay))})` : `Your job as ${e.role_title} is not a work-from-home job`, remoteShift]);
  else wfh.push(["nojob", "You have no job yet. Apply below.", () => say("Apply for a job below. Remote jobs can be worked right here.")]);
  syncButtons($("wfh-list"), o.computer ? wfh : []);
  const roles = [...EMPLOYMENT_ROLES].sort((a, b) => (canWorkFromHome(b.id) - canWorkFromHome(a.id)));
  syncButtons($("apply-list"), o.computer ? roles.filter(r => r.id !== e.role_id).map(r =>
    [`ap-${r.id}`, `Apply online: ${r.title}${canWorkFromHome(r.id) ? ", work from home" : ""} (${money(degreePay(data, r.pay))})`, () => applyOnline(r), `${r.employer}. ${r.desc}`]) : []);
}
function refreshLife4() {
  refreshCommute(); refreshGigs(); refreshGym(); refreshEat(); refreshOffice();
  if ($("clock-line")) setText("clock-line", clockText());
  if ($("set-clock")) $("set-clock").value = data.settings.clock_mode;
}
refreshAll = (orig => function () { orig(); refreshLife4(); })(refreshAll);
refreshHome = (orig => function () {
  orig();
  const box = $("home-life4");
  if (!box) return;
  syncButtons(box, hasResidence() ? [["office", data.office.owned ? "Go to your home office" : "Set up a home office ($1,500)", () => data.office.owned ? show("office") : buyOffice()],
                                     ["kitchen", "Cook a meal in the kitchen", () => show("eat")]] : []);
})(refreshHome);

PAGE_SOUNDS.push("gym");
show = (orig => function (name, announce = true) {
  if (busy === null && name !== "commute" && !["running", "driving"].includes(data.commute.state)) Sfx.hush("car");
  if (cooking && name !== "eat") { cooking = null; Sfx.hush("car"); }
  orig(name, announce);
  if (snd() && !trip && name === "office") Sfx.scene("room", "room_desk", 0.3, true);
  if (snd() && !trip && name === "eat") Sfx.scene("room", "room_kitchen", 0.3, true);
  if (name === "eat" || name === "office" || name === "gym") refreshLife4();
})(show);

// Keys: T says the time on any screen but Drive (Drive uses 5). Cooking keys on the Eat screen.
document.addEventListener("keydown", e => {
  if (!data || (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA"))) return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : "";
  if (page === "eat" && cooking && COOK_KEYS[k]) { e.preventDefault(); Sfx.unlock(); cookKey(k); return; }
  if (k === "t" && page !== "drive" && page !== "welcome") { e.preventDefault(); sayTime(); }
});

function setupLife4() {
  const on = (id, fn) => { const b = $(id); if (b) b.addEventListener("click", () => { Sfx.unlock(); fn(); }); };
  on("gig-take", takeGig);
  on("commute-garage", () => show("garage"));
  on("say-time", sayTime);
  on("set-clock-go", () => setCustomClock($("set-clock-time").value));
  on("open-a11y", () => { try { NATIVE.openAccessibilitySettings(); say("Opening Android accessibility settings. Turn TalkBack on or off there, then come back."); } catch (e) { no("This phone app cannot open settings."); } });
  const sel = $("set-clock");
  if (sel) sel.addEventListener("change", () => sel.value === "real" ? useRealClock() : say("Type a time in the box, like 7:30 or 18:45, then tap Set game clock."));
  const a11y = $("open-a11y");
  if (a11y) a11y.hidden = !(NATIVE && NATIVE.openAccessibilitySettings);
  setInterval(() => { if (data && $("clock-line")) setText("clock-line", clockText()); }, 5000);
}
if (typeof module === "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupLife4);
  else setupLife4();
}
