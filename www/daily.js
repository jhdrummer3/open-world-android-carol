/* Primary owners: Carol Weeks and Joshua Hildebrand */
/* Open World 2.17.0 for phones and Windows: the Daily Life update.
 * No more truck deliveries or CDL trucking. Drive to work in your own vehicle (walk out, get in,
 * start, drive, turn off, get out, walk in), the Mechanic, the Gym, the Kitchen with breakfast,
 * lunch, dinner and a daily menu, the Home Office with Work From Home and online job applications,
 * IT jobs and an IT degree, a game clock, the YEAH! Store and fuller shops, online alerts, captions
 * for sighted players, and a Screen reader mode switch.
 * The rules match daily_life.py in the Linux game; the lists come from daily_data.js.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

// ---------------------------------------------------------------- the lists, merged once
(function mergeDaily() {
  for (let i = EMPLOYMENT_ROLES.length - 1; i >= 0; i--) if (DAILY_REMOVED_ROLE_IDS.includes(EMPLOYMENT_ROLES[i].id)) EMPLOYMENT_ROLES.splice(i, 1);
  for (const r of DAILY_IT_ROLES) if (!EMPLOYMENT_ROLES.some(x => x.id === r.id)) EMPLOYMENT_ROLES.push(r);
  if (!COLLEGE_MAJORS.some(m => m.id === "it")) COLLEGE_MAJORS.push(DAILY_IT_MAJOR);
  for (let i = SCHOOL_LESSONS.length - 1; i >= 0; i--) if (DAILY_REMOVED_LESSONS.includes(SCHOOL_LESSONS[i].id)) SCHOOL_LESSONS.splice(i, 1);
  const hex = c => "#" + c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
  DAILY_NEW_VEHICLES.forEach((v, k) => {
    if (!TRUCKS.some(t => t.name === v[0])) TRUCKS.push({ name: v[0], cls: v[1], price: v[2], top: v[3], accel: v[4], tank: v[5],
      lpk: v[6], colour: hex(v[7]), about: v[8], sound: DAILY_NEW_VEHICLE_SOUNDS[k] || "car" });
  });
  for (let i = 0; i < JOB_CATEGORIES.length; i++) if (JOB_CATEGORIES[i][0] === "trades") JOB_CATEGORIES[i] = ["trades", "Farm and trades"];
  if (!JOB_CATEGORIES.some(c => c[0] === "it")) JOB_CATEGORIES.splice(1, 0, ["it", "IT and computers"]);
  if (!INTERVIEW.it) INTERVIEW.it = DAILY_IT_INTERVIEW;
  for (const s of DAILY_NEW_MALL_STORES) if (!MALL_STORES.some(x => x.id === s.id)) MALL_STORES.push(s);
  for (const s of DAILY_NEW_TOWN_SHOPS) if (!TOWN_SHOPS.some(x => x.id === s.id)) TOWN_SHOPS.push(s);
  for (const s of [...MALL_STORES, ...TOWN_SHOPS]) {
    const names = new Set(s.items.map(i => i.name));
    for (const it of DAILY_MORE_STOCK[s.id] || []) if (!names.has(it.name)) s.items.push(it);
  }
  CHECKS.push(["captions", "Show captions of recent messages", "For sighted players: the last 8 messages on screen."],
              ["online_alerts", "Tell me when a player comes online", "A sound and the player's name."]);
})();
const forSale = i => !DAILY_COMMERCIAL_TRUCKS.includes(i) || data.owned.includes(i);

// ---------------------------------------------------------------- save data
function newDaily() {
  return { commute: { stage: "inside", place: "home", at_work_day: "", engine: false }, clock: { mode: "real", offset: 0 },
           hunger: 70, fitness: 20, gym_member_until: "", gym_visits: 0, workouts: 0,
           menu: { breakfast: "scrambled_eggs", lunch: "grilled_cheese", dinner: "spaghetti" }, meals_cooked: 0, last_meal: "",
           home_office: false, computer_on: false, wfh_shifts: 0, applications: [], tool_set: false, cars: {},
           last_hunger_ts: Date.now() / 1000 };
}
function ensureDaily(d) {
  const b = newDaily();
  d.daily = d.daily || {};
  for (const k in b) if (!(k in d.daily)) d.daily[k] = b[k];
  for (const k in b.commute) if (!(k in d.daily.commute)) d.daily.commute[k] = b.commute[k];
  for (const k in b.menu) if (!(k in d.daily.menu)) d.daily.menu[k] = b.menu[k];
  if (!("captions" in d.settings)) d.settings.captions = !screenReaderOn() && !NATIVE;
  if (!("online_alerts" in d.settings)) d.settings.online_alerts = true;
  if (!("talkback" in d.settings)) d.settings.talkback = true;
  return d.daily;
}
newSave = (orig => function () { const s = orig(); ensureDaily(s); return s; })(newSave);
load = (orig => function () { const d = orig(); ensureDaily(d); return d; })(load);
const daily = () => ensureDaily(data);

// A drive to work is not a delivery, so it never goes back on a job board.
save = (function () {
  return function () {
    let out = data;
    if (trip && !trip.job.school) data.fuel = trip.fuel;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(out)); } catch (e) { /* storage full */ }
  };
})();

// ---------------------------------------------------------------- game clock
function gameNow() {
  const c = daily().clock;
  return new Date(Date.now() + (c.mode === "custom" ? c.offset * 1000 : 0));
}
function timeWords(dt) {
  const h = dt.getHours() % 12 || 12, m = String(dt.getMinutes()).padStart(2, "0"), H = dt.getHours();
  const part = H < 5 ? "at night" : H < 12 ? "in the morning" : H < 17 ? "in the afternoon" : H < 21 ? "in the evening" : "at night";
  return `${h}:${m} ${part}`;
}
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function clockText() {
  const dt = gameNow();
  return `It is ${timeWords(dt)}, ${DAY_NAMES[dt.getDay()]}, ${daily().clock.mode === "custom" ? "custom time" : "real time"}.`;
}
function mealForTime(dt) {
  const h = dt.getHours();
  return h >= 4 && h < 11 ? "breakfast" : h >= 11 && h < 16 ? "lunch" : h >= 16 && h < 22 ? "dinner" : "snack";
}
function setClock(custom, hh, mm) {
  const c = daily().clock;
  if (!custom) { c.mode = "real"; c.offset = 0; }
  else {
    if (!(hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59)) return no("Choose an hour from 0 to 23 and minutes from 0 to 59.");
    const now = new Date(), want = new Date(now);
    want.setHours(hh, mm, 0, 0);
    c.mode = "custom"; c.offset = (want - now) / 1000;
  }
  sfx("alarm_clock");
  return done(`Game clock set. ${clockText()}`);
}

// ---------------------------------------------------------------- hunger
function hungerWords(h) { return h >= 80 ? "full" : h >= 55 ? "satisfied" : h >= 30 ? "getting hungry" : h >= 10 ? "hungry" : "starving"; }
function hungerTick() {
  const dl = daily(), now = Date.now() / 1000, pts = Math.floor((now - dl.last_hunger_ts) / DAILY_HUNGER_DROP_SECONDS);
  if (pts > 0) { dl.hunger = Math.max(0, dl.hunger - pts); dl.last_hunger_ts += pts * DAILY_HUNGER_DROP_SECONDS; }
  return dl.hunger;
}

// ---------------------------------------------------------------- step tasks (keys or buttons)
let task = null;
const keyName = k => k === "space" ? "Space" : k === "enter" ? "Enter" : k.toUpperCase();
function taskPrompt(t) {
  const s = t.steps[t.pos];
  return `Step ${t.pos + 1} of ${t.steps.length}: ${s.prompt} ${NATIVE ? "Tap" : "Press"} ${NATIVE ? `"${s.prompt.replace(/\.$/, "")}"` : keyName(s.key)}.`;
}
function startTask(page, title, steps, onDone, intro = "") {
  task = { page, title, steps, pos: 0, onDone };
  refreshTaskBox();
  const b = $(`task-${page}`).querySelector("button");
  if (b) b.focus();
  say((intro ? intro + " " : "") + taskPrompt(task));
}
function taskPress(key) {
  if (!task) return false;
  const t = task, s = t.steps[t.pos];
  if (key !== s.key) { t.misses = (t.misses || 0) + 1; sfx("menu_click"); say(`Not that one. ${s.prompt}`); return true; }
  sfx(s.sound);
  t.pos += 1;
  if (t.pos < t.steps.length) { refreshTaskBox(); say(`${s.done} ${taskPrompt(t)}`); return true; }
  task = null;
  const msg = t.onDone(t);
  refreshTaskBox(t.page);
  done(`${s.done} ${msg}`);
  return true;
}
function refreshTaskBox(page) {
  for (const p of ["mechanic", "gym", "kitchen", "office", "cleaning", "vape", "crafts", "bowling"]) {
    const box = $(`task-${p}`);
    if (!box) continue;
    if (!task || task.page !== p) { syncButtons(box, []); setText(`task-${p}-info`, p === page ? "Done." : "No task started."); continue; }
    setText(`task-${p}-info`, `${task.title}. ${taskPrompt(task)}`);
    // Every step of this task as a button, so phones can play without a keyboard.
    const seen = new Set(), items = [];
    task.steps.forEach(s => {
      const k = s.key + "|" + s.prompt;
      if (seen.has(k)) return;
      seen.add(k);
      items.push([`st-${items.length}`, `${s.prompt}${NATIVE ? "" : ` (${keyName(s.key)})`}`, () => {
        const cur = task && task.steps[task.pos];
        if (cur && cur.prompt === s.prompt) taskPress(s.key); else taskPress("__wrong__");
      }]);
    });
    items.push(["stop", "Stop", () => { task = null; refreshTaskBox(); say("Stopped."); }]);
    syncButtons(box, items);
  }
}
document.addEventListener("keydown", e => {
  if (!task || page !== task.page || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  let k = e.key === " " ? "space" : e.key === "Enter" ? "enter" : e.key.length === 1 ? e.key.toLowerCase() : "";
  if (e.key === "Escape") { task = null; refreshTaskBox(); say("Stopped."); e.preventDefault(); return; }
  if (k === "enter" && e.target && e.target.tagName === "BUTTON") return;   // Enter presses the focused button
  if (!k) return;
  e.preventDefault(); e.stopPropagation();
  taskPress(k);
}, true);

// ---------------------------------------------------------------- the commute (Drive screen)
const placeName = (p) => p === "work" && data.employment.hired ? data.employment.employer : (DAILY_DESTINATIONS.find(d => d[0] === p) || [p, p])[1];
function commuteStatus() {
  const c = daily().commute, v = truckDef().name, where = placeName(c.place);
  return { inside: `You are inside at ${where}. Your ${v} is parked outside. Next: walk out to your vehicle.`,
           at_vehicle: `You are standing beside your ${v} at ${where}. Next: get in, or walk inside.`,
           seated: `You are sitting in your ${v} at ${where} with the engine off. Next: start the engine, or get out.`,
           running: `Your ${v} is running at ${where}. Next: choose where to drive, or turn off the engine.` }[c.stage];
}
function playSeq(seq) {
  for (const [n, d] of seq) {
    if (n === "engine_start") { if (snd()) setTimeout(() => Sfx.startEngine(soundKind()), d); }
    else if (n === "engine_off") sfx(["diesel", "truck"].includes(soundKind()) ? "engine_off_diesel" : "engine_off", d);
    else sfx(n, d);
  }
}
// 2.17.1: one tap to drive to work or home. Every step plays its own sounds, then you drive.
function driveAllSteps(dest) {
  if (trip) return no("You are already driving.");
  if (dest === "work" && !data.employment.hired) return no("You do not have a job yet. Get hired on the Jobs screen first.");
  const c = daily().commute;
  if (c.place === dest) return no(`You are already at ${placeName(dest)}.`);
  const order = { inside: ["walk_out", "get_in", "start"], at_vehicle: ["get_in", "start"], seated: ["start"], running: [] }[c.stage];
  destPick = DAILY_DESTINATIONS.findIndex(d => d[0] === dest);
  const next = steps => {
    if (!steps.length) return startCommute(false);
    if (!commuteStep(steps[0])) return false;
    setTimeout(() => next(steps.slice(1)), window.DRIVE_STEP_MS === undefined ? (steps[0] === "walk_out" ? 3600 : 2800) : window.DRIVE_STEP_MS);
    return true;
  };
  return next(order);
}
function commuteStep(action) {
  if (trip) return no("You are driving. Stop and end the drive first.");
  const c = daily().commute, st = c.stage, v = truckDef().name, here = placeName(c.place);
  let msg = "", seq = [];
  if (action === "walk_out") {
    if (st === "seated" || st === "running") return no("You are in your vehicle. Get out first, or drive somewhere.");
    if (st !== "inside") return no("You are already outside beside your vehicle. Get in, or walk inside.");
    if (c.place === "home" && !homeDoorOk()) return false;
    c.stage = "at_vehicle"; msg = `You walk outside to your ${v} and take out your keys.`;
    seq = [["door_open", 0], ["door_close", 700], ["footstep", 1200], ["footstep_2", 1650], ["footstep_3", 2100], ["footstep_4", 2550], ["keys_jingle", 3000]];
    setTimeout(() => { if (snd() && !trip) Sfx.scene("room", PLACE_SOUNDS[data.city] || "outdoors", 0.26, true); }, 800);
  } else if (action === "get_in") {
    if (st !== "at_vehicle") return no(st === "inside" ? "Walk out to your vehicle first." : "You are already in your vehicle.");
    c.stage = "seated"; msg = `You unlock your ${v}, open the door, sit down, close the door and buckle your seat belt.`;
    seq = [["door_unlock", 0], ["car_door_out", 500], ["seat_belt", 2200]];
  } else if (action === "start") {
    if (st !== "seated") return no(st === "running" ? "The engine is already running." : "Get in your vehicle first.");
    c.stage = "running"; c.engine = true; msg = `You turn the key. The engine of your ${v} starts.`; seq = [["engine_start", 0]];
  } else if (action === "turn_off") {
    if (st !== "running") return no("The engine is not running.");
    c.stage = "seated"; c.engine = false; msg = `You put it in park and turn off the engine at ${here}.`;
    seq = [["engine_off", 0], ["keys_jingle", 1600]];
  } else if (action === "get_out") {
    if (st === "running") return no("Turn off the engine before you get out.");
    if (st !== "seated") return no("You are not in your vehicle.");
    c.stage = "at_vehicle"; msg = `You unbuckle, get out of your ${v}, close the door and lock it.`;
    seq = [["seat_belt", 0], ["car_door_in", 400], ["door_lock", 2600]];
  } else if (action === "walk_in") {
    if (st !== "at_vehicle") return no(st === "inside" ? "You are already inside." : "Get out of your vehicle first.");
    c.stage = "inside"; msg = `You walk from the parking lot into ${here}.`;
    if (c.place === "work") { c.at_work_day = todayStr(); msg += " You clock in on time. Work your shift on the Jobs screen for a 10 percent in-person bonus."; }
    seq = [["footstep", 0], ["footstep_2", 450], ["footstep_3", 900], ["footstep_4", 1350], ["footstep_5", 1800], ["door_open", 2300], ["door_close", 3100]];
    const scene = { gym: "gym_ambience", mall: "page_mall", grocery: "store_supermarket", mechanic: "page_garage" }[c.place];
    if (scene) setTimeout(() => { if (snd() && !trip) Sfx.scene("room", scene, 0.28, true); }, 3300);
  }
  playSeq(seq);
  return done(msg);
}
let destPick = 0;
// 2.23.0: both ways are automatic; there is no manual driving. easy = false is the full
// self-driving trip on the road (you hear the whole drive); easy = true is the quick drive.
function startCommute(easy) {
  if (trip) return no("You are already driving.");
  if (!notHandcuffed()) return false;
  const c = daily().commute;
  if (c.stage !== "running") return no("Before you drive, " + ({ inside: "walk out to your vehicle, get in and start the engine", at_vehicle: "get in and start the engine", seated: "start the engine" }[c.stage]) + ".");
  const dest = DAILY_DESTINATIONS[destPick][0];
  if (dest === c.place) return no(`You are already at ${placeName(dest)}.`);
  if (dest === "work" && !data.employment.hired) return no("You do not have a job yet. Get hired on the Jobs screen first.");
  if (data.fuel < 2) return no("Your tank is nearly empty. Tap Buy fuel first.");
  const km = DAILY_COMMUTE_KM[dest] || 3;
  const job = { commute: true, dest, to: placeName(dest), km, cargo: `Drive to ${placeName(dest)}`, cls: 1, pay: 0, weight: 0.1,
                fragile: false, hazard: false, deadline: Math.round(km * 1000 / (40 / 3.6) + 60) };
  if (easy) {
    data.fuel = Math.max(0, data.fuel - km * truckStats().lpk * 0.1);
    if (snd()) Sfx.play("pass_whoosh");
    say(`You pull out and drive ${km.toFixed(1)} km to ${job.to}.`);
    setTimeout(() => { sfx("air_brake"); if (typeof goalsTrack === "function") goalsTrack("trip"); arrive(job, 0, 0); }, 5000);
    return true;
  }
  beginTrip(new Trip(job, truckStats(), data.settings, data.fuel));
  Sfx.hush("room");
  say(`Driving to ${job.to}, ${km.toFixed(1)} km. Your car drives itself and stops when you get there. Tap Ahead or Traffic to hear how it is going.`);
  return true;
}
function carState(i) {
  const cars = daily().cars, st = cars[i] = cars[i] || {};
  for (const [k] of DAILY_PARTS) if (!(k in st)) st[k] = 100;
  return st;
}
function arrive(job, crashes, fines) {
  const c = daily().commute;
  c.place = job.dest; c.stage = "running";
  const st = carState(data.truck);
  for (const k in DAILY_WEAR_PER_KM) st[k] = Math.max(0, Math.round((st[k] - DAILY_WEAR_PER_KM[k] * job.km) * 10) / 10);
  st.battery = Math.max(0, st.battery - 0.5);
  data.stats.km += job.km; data.stats.fines += fines; data.stats.crashes += crashes; data.money -= fines;
  const warn = DAILY_PARTS.filter(([k]) => k !== "clean" && st[k] < 25).map(([, n]) => n.toLowerCase());
  return done(`You arrived at ${job.to}. ` + (fines ? `Speeding fines ${money(fines)}. ` : "") +
    (warn.length ? `Your vehicle needs work: ${warn.join(", ")}. Visit the Mechanic screen. ` : "") +
    "Turn off the engine, get out, and walk inside.");
}
finishTrip = (orig => function () {
  if (!trip || !trip.job.commute) return orig();
  const t = trip;
  data.fuel = t.fuel; data.damage = Math.min(100, data.damage + t.damageTruck);
  endTrip();
  show("drive", false);
  return arrive(t.job, t.crashes, t.fines);
})(finishTrip);
abandon = (orig => function () {
  if (!trip || !trip.job.commute) return orig();
  const to = trip.job.to;
  data.fuel = trip.fuel; data.damage = Math.min(100, data.damage + trip.damageTruck);
  endTrip();
  return done(`You pull over and stop. You did not reach ${to}. Your engine is still running; choose where to drive, or turn off the engine.`);
})(abandon);
function refreshCommute() {
  if (!$("commute-actions")) return;
  setText("commute-info", commuteStatus());
  const c = daily().commute;
  const steps = c.stage === "inside" ? [["walk_out", "Walk out to your vehicle"]] :
    c.stage === "at_vehicle" ? [["get_in", "Get in"], ["walk_in", "Walk inside"]] :
    c.stage === "seated" ? [["start", "Start the engine"], ["get_out", "Get out"]] : [["turn_off", "Turn off the engine"]];
  syncButtons($("commute-actions"), [
    ...steps.map(([a, l]) => ["c-" + a, l, () => commuteStep(a)]),
    ...(c.stage === "running" ? [
      ["dest", `Drive to: ${DAILY_DESTINATIONS[destPick][1]}. Tap to change`, () => { destPick = (destPick + 1) % DAILY_DESTINATIONS.length; sfx(DAILY_DESTINATION_SOUNDS[DAILY_DESTINATIONS[destPick][0]]); refreshAll(); say(`Drive to ${placeName(DAILY_DESTINATIONS[destPick][0])}.`); }],
      ["go", "Drive there, hear the whole drive", () => startCommute(false)],
      ["easy", "Quick drive, there in a few seconds", () => startCommute(true)]] : []),
    ...(data.employment.hired && c.place !== "work" ? [["to-work", "Drive to work, all steps", () => driveAllSteps("work")]] : []),
    ...(c.place !== "home" ? [["to-home", "Drive home, all steps", () => driveAllSteps("home")]] : []),
    ["fuel", "Buy fuel", townRefuel],
  ]);
}
// Section sound when the job category changes (the button lives in city.js).
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest('#work-cats [data-key="cat"]');
  if (b && data) setTimeout(() => sfx(DAILY_JOB_CATEGORY_SOUNDS[jobCat] || "menu_click"), 0);
});
refreshJobs = function () { setText("jobs-title", `Jobs in ${data.city}`); };
workShift = (orig => function () {
  const onsite = daily().commute.at_work_day === todayStr() && daily().commute.place === "work" && daily().commute.stage === "inside";
  const before = data.employment.shifts, res = orig();
  if (onsite && data.employment.shifts > before) {
    const bonus = Math.round(degreePay(data, data.employment.pay) * DAILY_ONSITE_BONUS * 100) / 100;
    data.money += bonus; data.stats.earned += bonus; save();
    say(`You worked on site: ${money(bonus)} in-person bonus, in cash.`, false);
  }
  return res;
})(workShift);
refreshGarage = (orig => function () {
  orig();
  for (const b of [...$("dealer").children]) { const i = +String(b.dataset.key).slice(1); if (!forSale(i)) b.remove(); }
  $("garage-info").textContent = $("garage-info").textContent.replace("Your truck:", "Your vehicle:");
})(refreshGarage);

// ---------------------------------------------------------------- Mechanic
let mechCar = 0;
const ownedCars = () => [...new Set([...(data.owned || [0]), data.truck])].sort((a, b) => a - b);
function mechCost(j, diy, dmg) { return j.id === "body" ? Math.round(dmg * (diy ? DAILY_BODY_DIY_PER_PERCENT : DAILY_BODY_SHOP_PER_PERCENT) * 100) / 100 : (diy ? j.diy : j.shop); }
function conditionWords(v) { return v >= 80 ? "good" : v >= 50 ? "fair" : v >= 25 ? "worn" : "needs work now"; }
function refreshMechanic() {
  if (!$("mech-list")) return;
  const cars = ownedCars(), idx = cars[mechCar % cars.length], st = carState(idx), dmg = idx === data.truck ? data.damage : 0;
  setText("mech-info", `${TRUCKS[idx].name}: body damage ${Math.round(dmg)} percent. ` +
    DAILY_PARTS.map(([k, n]) => `${n} ${Math.round(st[k])} percent, ${conditionWords(st[k])}`).join(", ") + ". " +
    (daily().tool_set ? "You have a Mechanic Tool Set." : "To do work yourself, buy a Mechanic Tool Set at the YEAH! Store, Auto Parts or the Hardware store."));
  syncButtons($("mech-list"), [
    ["car", `Vehicle: ${TRUCKS[idx].name}. Tap to change`, () => { mechCar = (mechCar + 1) % cars.length; sfx("keys_jingle"); refreshAll(); say(`Working on the ${TRUCKS[ownedCars()[mechCar]].name}.`); }],
    ...DAILY_MECHANIC_JOBS.flatMap(j => [
      [`diy-${j.id}`, `${j.name}, do it myself (${money(mechCost(j, true, dmg))})`, () => mechStart(j, idx, true)],
      [`shop-${j.id}`, `${j.name}, pay the shop (${money(mechCost(j, false, dmg))})`, () => mechStart(j, idx, false)]])]);
}
function mechStart(j, idx, diy) {
  if (trip) return no("Stop driving first.");
  const dmg = idx === data.truck ? data.damage : 0;
  if (j.part === "damage" && dmg < 0.5) return no("This vehicle has no body damage.");
  if (j.part !== "damage" && carState(idx)[j.part] >= 99) return no(`${j.name} is not needed yet. That part is in good shape.`);
  if (diy && !daily().tool_set) return no("You need a Mechanic Tool Set first. Buy one at the YEAH! Store at the Mall, or at Auto Parts or the Hardware store.");
  const cost = mechCost(j, diy, dmg);
  return checkout(cost, `${j.name} ${diy ? "parts" : "at the shop"}`, () => {
    const fin = () => { if (j.part === "damage") data.damage = 0; else carState(idx)[j.part] = 100; return `${j.name} finished on your ${TRUCKS[idx].name}. Paid ${money(cost)}.` + paidNote(); };
    if (!diy) { playSeq([["air_compressor", 0], ["impact_wrench", 1800], ["ratchet", 3600], ["cash", 5200]]); return done("The shop mechanic takes your keys and gets to work. " + fin()); }
    if (snd()) Sfx.scene("room", "page_garage", 0.22, true);
    startTask("mechanic", j.name, j.steps, fin, `You roll your toolbox over to the ${TRUCKS[idx].name}.`);
    return true;
  });
}

// ---------------------------------------------------------------- Gym
const gymMember = () => daily().gym_member_until >= todayStr();
function refreshGym() {
  if (!$("gym-list")) return;
  const dl = daily();
  setText("gym-info", (gymMember() ? "You can work out today. " : "Buy a day pass or a month to work out. ") +
    `Fitness ${dl.fitness} of 100. Workouts done: ${dl.workouts}. Energy ${data.life.energy} of 100. You feel ${hungerWords(dl.hunger)}.`);
  syncButtons($("gym-list"), [
    ["day", `Buy a day pass (${money(DAILY_GYM_DAY_PASS)})`, () => gymJoin(false)],
    ["month", `Buy a month (${money(DAILY_GYM_MONTH)})`, () => gymJoin(true)],
    ...DAILY_GYM_EQUIPMENT.map(e => [`eq-${e.id}`, `Work out on the ${e.name.toLowerCase()}`, () => gymStart(e)]),
    ["shower", "Shower in the locker room", () => { playSeq([["door_open", 0], ["shower", 600]]); data.life.mental = clamp(data.life.mental + 2); return done("You take a hot shower in the locker room and change into clean clothes."); }]]);
}
function gymJoin(monthly) {
  const price = monthly ? DAILY_GYM_MONTH : DAILY_GYM_DAY_PASS;
  return checkout(price, monthly ? "Gym month" : "Gym day pass", () => {
    const dl = daily(), today = new Date(todayStr() + "T12:00:00");
    if (monthly) {
      const start = dl.gym_member_until && dl.gym_member_until >= todayStr() ? new Date(dl.gym_member_until + "T12:00:00") : today;
      if (dl.gym_member_until >= todayStr()) start.setDate(start.getDate() + 1);
      start.setDate(start.getDate() + 29);
      dl.gym_member_until = isoDate(start);
    } else if (!(dl.gym_member_until >= todayStr())) dl.gym_member_until = todayStr();
    dl.gym_visits += 1;
    sfx("card_tap"); setTimeout(() => { if (snd()) Sfx.scene("room", "gym_ambience", 0.26, true); }, 400);
    return done(`The front desk scans your card. Welcome to ${DAILY_GYM_NAME}!` + paidNote());
  });
}
function gymStart(e) {
  if (trip) return no("Stop driving first.");
  if (!gymMember()) return no("Buy a day pass or a month first.");
  if (data.life.energy < 10 && e.energy > 0) return no("You are too tired to work out. Eat something or rest first.");
  if (snd()) Sfx.scene("room", "gym_ambience", 0.18, true);
  const steps = e.rounds.map(r => ({ key: "space", prompt: r + " Keep going.", sound: e.sound, done: r }));
  startTask("gym", e.name, steps, () => {
    const dl = daily();
    dl.fitness = Math.min(100, dl.fitness + e.fitness); dl.workouts += 1; dl.hunger = Math.max(0, dl.hunger - 6);
    data.life.energy = clamp(data.life.energy - e.energy); data.life.health = clamp(data.life.health + e.health); data.life.mental = clamp(data.life.mental + 3);
    return `Workout done on the ${e.name.toLowerCase()}. Fitness ${dl.fitness} of 100.`;
  }, `You step onto the ${e.name.toLowerCase()}.`);
  return true;
}

// ---------------------------------------------------------------- Kitchen
let mealPick = 0;
const findRecipe = id => DAILY_RECIPES.find(r => r.id === id);
const menuText = () => ["breakfast", "lunch", "dinner"].map(m => `${m[0].toUpperCase() + m.slice(1)}: ${findRecipe(daily().menu[m]).name}`).join("; ") + ".";
function refreshKitchen() {
  if (!$("kitchen-list")) return;
  const dl = daily(), now = gameNow(), meal = DAILY_MEALS[mealPick];
  setText("kitchen-info", `${timeWords(now)}, ${mealForTime(now)} time. You feel ${hungerWords(dl.hunger)} (hunger ${dl.hunger} of 100). Today's menu: ${menuText()}` +
    (dl.last_meal ? ` Last meal: ${dl.last_meal}.` : ""));
  syncButtons($("kitchen-list"), [
    ["meal", `Recipes for: ${meal}. Tap to change`, () => { mealPick = (mealPick + 1) % DAILY_MEALS.length; sfx(DAILY_MEAL_SOUNDS[DAILY_MEALS[mealPick]]); refreshAll(); say(`${DAILY_MEALS[mealPick]} recipes.`); }],
    ["next", "Cook the next meal on my menu", () => cook(mealForTime(gameNow()) === "snack" ? findRecipe("popcorn") : findRecipe(daily().menu[mealForTime(gameNow())]))],
    ...DAILY_RECIPES.filter(r => r.meal === meal).flatMap(r => [
      [`cook-${r.id}`, `Cook ${r.name} (${r.steps.length} steps, ${money(r.cost)})`, () => cook(r)],
      ...(meal !== "snack" ? [[`menu-${r.id}`, `Put ${r.name} on today's menu`, () => { daily().menu[meal] = r.id; sfx("class_writing"); return done(`${meal[0].toUpperCase() + meal.slice(1)} on today's menu: ${r.name}.`); }]] : [])])]);
}
function cook(r) {
  if (trip) return no("Stop driving first.");
  const c = daily().commute;
  if (c.place !== "home" || c.stage !== "inside") return no("You need to be inside at home to cook. Drive home and walk inside on the Drive screen.");
  return checkout(r.cost, `Groceries for ${r.name}`, () => {
    if (snd()) Sfx.scene("room", "room_kitchen", 0.2, true);
    startTask("kitchen", r.name, r.steps, () => {
      const dl = daily();
      dl.hunger = Math.min(100, dl.hunger + r.hunger); dl.meals_cooked += 1; dl.last_meal = `${r.name} at ${timeWords(gameNow())}`;
      data.life.energy = clamp(data.life.energy + r.energy); data.life.health = clamp(data.life.health + r.health);
      return `You ate ${r.name.toLowerCase()}. You feel ${hungerWords(dl.hunger)}.` + paidNote();
    }, `Let's make ${r.name.toLowerCase()}.`);
    return true;
  });
}

// ---------------------------------------------------------------- Home Office
const remoteOk = r => !!r && ("remote" in r ? !!r.remote : (DAILY_REMOTE_CATEGORIES.includes(roleCategory(r)) || DAILY_REMOTE_ROLE_IDS.includes(r.id)));
function needComputer() {
  const dl = daily();
  if (!dl.home_office) return no(`Set up a home office first, for ${money(DAILY_HOME_OFFICE_PRICE)}.`);
  if (dl.commute.place !== "home" || dl.commute.stage !== "inside") return no("Your home office is at home. Drive home and walk inside first.");
  if (!dl.computer_on) return no("Turn the computer on first.");
  return true;
}
function refreshOffice() {
  if (!$("office-list")) return;
  const dl = daily(), role = data.employment.hired ? findRole(data.employment.role_id) : null;
  setText("office-info", (dl.home_office ? `Your home office has ${DAILY_HOME_OFFICE_ITEMS}. Computer ${dl.computer_on ? "on" : "off"}.` :
      `No home office yet. Set one up for ${money(DAILY_HOME_OFFICE_PRICE)}: ${DAILY_HOME_OFFICE_ITEMS}.`) +
    (role ? (remoteOk(role) ? ` Your job as ${role.title} can be done from home.` : ` Your job as ${role.title} is on site. Drive to work.`) : "") +
    ` Applications sent: ${dl.applications.length ? dl.applications.slice(0, 3).join("; ") : "none yet"}.`);
  const q = ($("office-search") ? $("office-search").value : "").trim().toLowerCase();
  const roles = EMPLOYMENT_ROLES.filter(r => !q || r.title.toLowerCase().includes(q) || r.employer.toLowerCase().includes(q) || roleCategory(r) === q || (q === "remote" && remoteOk(r)));
  syncButtons($("office-list"), [
    ...(!dl.home_office ? [["buy", `Set up a home office (${money(DAILY_HOME_OFFICE_PRICE)})`, officeBuy]] : [
      ["power", dl.computer_on ? "Turn the computer off" : "Turn the computer on", () => {
        dl.computer_on = !dl.computer_on; sfx(dl.computer_on ? "computer_on" : "mouse_click");
        return done(dl.computer_on ? "The computer starts up. You are at your desk." : "You shut down the computer."); }],
      ["wfh", "Work from home shift", officeWfh],
      ["mail", "Check email", () => { if (!needComputer()) return false; sfx("mouse_click"); sfx("notification", 500);
        return no(dl.applications.length ? `You have ${dl.applications.length} job applications sent. The latest: ${dl.applications[0]}.` : "No new email. Apply for a job below."); }]]),
    ...roles.map(r => [`apply-${r.id}`, `Apply online: ${r.title} at ${r.employer}, ${money(degreePay(data, r.pay))} per shift${remoteOk(r) ? ", remote OK" : ""}`, () => officeApply(r)])]);
}
function officeBuy() {
  return checkout(DAILY_HOME_OFFICE_PRICE, "Home office setup", () => {
    daily().home_office = true;
    playSeq([["cash", 0], ["build_hammer", 900], ["computer_on", 2600]]);
    return done(`The delivery crew sets up your home office: ${DAILY_HOME_OFFICE_ITEMS}.` + paidNote());
  });
}
function officeWfh() {
  if (!notHandcuffed() || !needComputer()) return false;
  if (!data.employment.hired) return no("You do not have a job yet. Apply for one below.");
  const role = findRole(data.employment.role_id);
  if (!remoteOk(role)) return no(`Your job as ${data.employment.role_title} has to be done on site. Drive to work on the Drive screen.`);
  startTask("office", "Work from home shift", role.wfh_steps || (roleCategory(role) === "it" ? DAILY_IT_WFH_STEPS : DAILY_WFH_STEPS), () => {
    workShift(); daily().wfh_shifts += 1;
    return "You worked from home.";
  }, "You put on your headset.");
  return true;
}
function officeApply(r) {
  if (!needComputer()) return false;
  if (data.employment.hired && data.employment.role_id === r.id) return no(`You already work as a ${r.title}.`);
  if (!hasDegreeForRole(data, r)) return no(`This job needs a ${r.degree}. Earn it on the Classes screen.`);
  startTask("office", `Apply online: ${r.title}`, DAILY_APPLY_STEPS, () => {
    const apps = daily().applications;
    apps.unshift(`${r.title} at ${r.employer}, ${todayStr()}`); apps.splice(20);
    setTimeout(() => { sfx("phone_ring"); getHired(r); }, 1800);
    sfx("notification", 900);
    return `Application sent to ${r.employer}. An email arrives: they want a video interview right now.`;
  }, `You open the listing for ${r.title}.`);
  return true;
}

// ---------------------------------------------------------------- shops: tool set and store sounds
applyItem = (orig => function (store, it) {
  let notes = orig(store, it);
  if (it.tool_set) { daily().tool_set = true; notes = (notes ? notes + ", " : "") + "now you can work on your own car on the Mechanic screen"; }
  return notes;
})(applyItem);

// ---------------------------------------------------------------- top bar, captions, online alerts
let captionLines = [];
say = (orig => function (text, urgent = true) {
  orig(text, urgent);
  if (!data) return;
  captionLines = [`${String(gameNow().getHours()).padStart(2, "0")}:${String(gameNow().getMinutes()).padStart(2, "0")}  ${text}`, ...captionLines].slice(0, 8);
  if ($("captions")) { $("captions").textContent = captionLines.join("\n"); }
})(say);
function refreshTopbar() {
  if (!$("topbar")) return;
  const c = daily().commute;
  const state = trip ? `driving to ${trip.job.to}` : `${placeName(c.place)}, ${{ inside: "inside", at_vehicle: "by your vehicle", seated: "in your vehicle", running: "engine on" }[c.stage]}`;
  setText("topbar", `${timeWords(gameNow())}, ${DAY_NAMES[gameNow().getDay()]}. ${money(data.money)} cash. ${state}. ${hungerWords(daily().hunger)[0].toUpperCase() + hungerWords(daily().hunger).slice(1)}. Energy ${data.life.energy}.`);
  $("captions").hidden = !data.settings.captions;
  // Screen reader mode: when it is off, the status line stops talking to TalkBack and other screen readers.
  $("status").setAttribute("aria-live", NATIVE || !data.settings.talkback ? "off" : "polite");
}
let onlineSeen = null;
function checkOnline() {
  if (!data || !data.driver) return;
  const now = Date.now();
  const online = new Set(everyoneJoined().filter(p => !p.you && p.joined && p.last_seen && now - p.last_seen <= ONLINE_MS).map(p => p.name));
  if (onlineSeen) for (const n of online) if (!onlineSeen.has(n)) {
    notify(`${n} came online.`, data.settings.online_alerts ? "friend_request" : null);
    if (data.settings.online_alerts && !trip) say(`${n} came online.`, false);
  }
  onlineSeen = online;
}
let searchTimer = 0;
if ($("friend-search")) $("friend-search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const q = $("friend-search").value.trim().toLowerCase();
    if (!q) return say("Showing all players.", false);
    const found = everyoneJoined().filter(p => p.name.toLowerCase().includes(q) || (p.city || "").toLowerCase().includes(q));
    say(`${found.length} ${found.length === 1 ? "player matches" : "players match"} ${q}. ${found.slice(0, 3).map(p => p.name).join(", ")}.`, false);
  }, 700);
});
if ($("office-search")) $("office-search").addEventListener("input", () => { refreshOffice(); });

// ---------------------------------------------------------------- settings: clock and screen reader mode
function refreshDailySettings() {
  if (!$("sr-mode")) return;
  const on = !!data.settings.talkback;
  $("sr-mode").setAttribute("aria-checked", on ? "true" : "false");
  $("sr-mode").textContent = `Screen reader mode: ${on ? "On" : "Off"}`;
  $("open-a11y").hidden = !(NATIVE && NATIVE.openAccessibilitySettings);
  setText("clock-now", clockText());
}
function toggleScreenReaderMode() {
  const s = data.settings;
  s.talkback = !s.talkback;
  if (!s.talkback) { s.captions = true; }
  save(); refreshAll();
  buildSettings();
  say(s.talkback ? "Screen reader mode on. Game messages go to TalkBack and your screen reader." :
                   "Screen reader mode off. Messages show on screen as captions. Turn the game voice on or off below.");
}
if ($("sr-mode")) $("sr-mode").addEventListener("click", toggleScreenReaderMode);
if ($("sr-mode-welcome")) $("sr-mode-welcome").addEventListener("click", () => { toggleScreenReaderMode(); $("sr-mode-welcome").textContent = `Screen reader mode: ${data.settings.talkback ? "On" : "Off"}`; });
if ($("open-a11y")) $("open-a11y").addEventListener("click", () => { try { NATIVE.openAccessibilitySettings(); } catch (e) { /* old app */ } });
if ($("clock-set")) $("clock-set").addEventListener("click", () => {
  const custom = $("clock-mode").value === "custom", [hh, mm] = ($("clock-time").value || "08:00").split(":").map(Number);
  setClock(custom, hh, mm);
});
if ($("say-time")) $("say-time").addEventListener("click", () => say(clockText()));
document.addEventListener("keydown", e => {
  if (e.key === "F2" || (e.ctrlKey && (e.key === "t" || e.key === "T"))) { e.preventDefault(); say(clockText()); }
  if (e.ctrlKey && (e.key === "o" || e.key === "O")) { e.preventDefault(); show("office"); }
  if (e.ctrlKey && (e.key === "f" || e.key === "F")) { e.preventDefault(); show("friends"); if ($("friend-search")) $("friend-search").focus(); }
});

// ---------------------------------------------------------------- refresh and ticks
// 2.17.2: every screen has its own real background sound (the audiobook is the sound on the Library screen while it plays).
show = (orig => function (name, announce = true) {
  orig(name, announce);
  const sc = DAILY_TAB_SCENES[name];
  if (snd() && !trip && sc && !(name === "library" && typeof bookAudio !== "undefined" && !bookAudio.paused)) Sfx.scene("room", sc[0], sc[1], true);
  if (name === "mall" || name === "store") {
    const s = [...MALL_STORES, ...TOWN_SHOPS].find(x => x.id === shopOpen[name]);
    const scene = s && (s.scene || DAILY_STORE_SCENES[s.id]);
    if (scene && snd() && !trip) Sfx.scene("room", scene, 0.3, true);
  }
})(show);
refreshAll = (orig => function () {
  orig();
  if (!data) return;
  const nj = $("no-job"); if (nj) nj.hidden = !!trip;
  refreshCommute(); refreshMechanic(); refreshGym(); refreshKitchen(); refreshOffice(); refreshTaskBox(); refreshTopbar(); refreshDailySettings();
})(refreshAll);
setInterval(() => {
  if (!data) return;
  const before = daily().hunger, h = hungerTick();
  if (before >= 30 && h < 30 && !trip) say("Your stomach growls. You are getting hungry. Cook something on the Kitchen screen.", false);
  checkOnline();
  refreshTopbar();
}, 20000);

if (typeof module !== "undefined") module.exports = { mealForTime, timeWords, hungerWords, conditionWords };
