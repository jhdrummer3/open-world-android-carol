/*
 * Open World 2.33.0: more rooms in every home (bedrooms, bathrooms and more), the front door, food that
 * waits at the door until you answer it, and friends who come to visit. The rules match home_visits.py in
 * the Linux game; the lists come from goals_data.js (tools/export_goals.py).
 * Loaded before goals.js, so the goals count what happens here.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const HV_STEP_MS = () => (window.HV_STEP_MS === undefined ? 3500 : window.HV_STEP_MS);
const hvPick = xs => xs[Math.floor(Math.random() * xs.length)];

// ---- rooms
function hvBedNames(n) {
  const names = ["Master Bedroom"];
  for (let i = 2; i <= n; i++) names.push(i === n && n >= 3 ? "Guest Bedroom" : `Bedroom ${i}`);
  return names.slice(0, n);
}
function hvBathNames(n) {
  if (n === 1) return ["Bathroom"];
  const names = ["Main Bathroom", "Master Bathroom"];
  for (let i = 3; i <= n; i++) names.push(`Bathroom ${i}`);
  return names.slice(0, n);
}
function hvRoomsFor(id) {
  const [beds, baths, special] = HV_HOME_LAYOUT[id] || HV_DEFAULT_LAYOUT;
  return [...HV_BASE_ROOMS.map(r => ({ ...r })),
          ...hvBedNames(beds).map(name => ({ name, kind: "bedroom", sound: HV_BEDROOM_SOUND })),
          ...hvBathNames(baths).map(name => ({ name, kind: "bathroom", sound: HV_BATHROOM_SOUND })),
          ...special.map(s => ({ ...HV_SPECIAL_ROOMS[s] }))];
}
function hvLayoutWords(id) {
  const [beds, baths, special] = HV_HOME_LAYOUT[id] || HV_DEFAULT_LAYOUT;
  return `${beds} bedroom${beds !== 1 ? "s" : ""}, ${baths} bathroom${baths !== 1 ? "s" : ""}` +
    special.map(s => `, a ${HV_SPECIAL_ROOMS[s].name.toLowerCase()}`).join("") + ", a living room, a desk corner and a full-size kitchen";
}
const hvRooms = () => hvRoomsFor(activeHome().id);
const hvRoom = () => { const r = hvRooms(); return r[(data.home.room || 0) % r.length]; };
// The older code walks HOME_ROOMS and plays ROOM_SOUNDS by number: keep both in step with this home.
function hvSyncRooms() {
  if (!data || !data.home) return;
  const rooms = hvRooms();
  HOME_ROOMS.length = 0; ROOM_SOUNDS.length = 0;
  for (const r of rooms) { HOME_ROOMS.push(r.name); ROOM_SOUNDS.push(r.sound); }
  if ((data.home.room || 0) >= rooms.length) data.home.room = 0;
}
const hvAtHome = () => daily().commute.place === "home";

function hvGoToRoom(i) {
  const h = data.home;
  if (!h.inside && !(hvAtHome() && daily().commute.stage === "inside")) return no("Unlock and enter your home first to walk through the rooms.");
  const rooms = hvRooms();
  h.inside = true;
  h.room = i % rooms.length;
  hvSyncRooms();
  const room = rooms[h.room];
  Sfx.hush("room"); roomSound(700);
  const step = ["living", "bedroom"].includes(room.kind) ? "carpet_step" : "indoor_step";
  sfx(step); sfx(step, 380);
  const acts = (HV_ROOM_ACTIONS[room.kind] || []).map(a => a[1].toLowerCase());
  const g = hvVisits().guest;
  return done(`Walked into the ${room.name}.` + (acts.length ? ` You can ${acts.join(", or ")}.` : "") + (g ? ` ${g.name} is visiting.` : ""));
}
walkRoom = function () { return hvGoToRoom((data.home.room || 0) + 1); };
function hvRoomAction(aid) {
  const room = hvRoom(), a = (HV_ROOM_ACTIONS[room.kind] || []).find(x => x[0] === aid);
  if (!a) return no("There is nothing like that to do in this room.");
  const [, , text, sound, energy, health, mental] = a, life = data.life;
  life.energy = clamp(life.energy + energy); life.health = clamp(life.health + health); life.mental = clamp(life.mental + mental);
  sfx(sound);
  const g = hvVisits().guest;
  return done(text + (g ? ` ${g.name} waits for you in the living room.` : ""));
}

// ---- the front door
function hvVisits() {
  const v = data.visits = data.visits || {};
  v.door = v.door || []; if (v.guest === undefined) v.guest = null;
  v.hosted = v.hosted || 0; v.answered = v.answered || 0; if (v.coming === undefined) v.coming = null;
  return v;
}

function hvFoodSteps(o, ai) {
  const item = o.item.toLowerCase(), place = o.place;
  if (ai) {
    const c = o.courier === "drone" ? "drone" : "robot car";
    return [`Sona AI sent your order to ${place}. The restaurant accepted it.`, `The kitchen at ${place} is cooking your ${item}.`,
            `Your food is packed and loaded into the delivery ${c}. It is on the way.`, `The ${c} is almost at your place, about one minute away.`];
  }
  return [`${place} accepted your order. Thank you!`, `The kitchen is cooking your ${item}.`,
          `Your driver, ${o.driver}, picked up your food and is on the way.`, `${o.driver} is almost there, about one minute away.`];
}
function hvEat(o) { const dl = daily(); dl.hunger = Math.min(100, (dl.hunger || 0) + (o.hunger || 0)); }
function hvTell(text, sound) { if (sound) sfx(sound); notify(text, null); save(); refreshAll(); say(text, false); }
function hvFoodOnTheWay(o, ai) {
  hvFoodSteps(o, ai).forEach((line, i) => setTimeout(() => hvTell(line, "phone_text"), HV_STEP_MS() * (i + 1)));
  setTimeout(() => {
    const v = hvVisits();
    const who = ai ? (o.courier === "drone" ? "the delivery drone" : "the robot car") : `your driver, ${o.driver},`;
    if (hvAtHome()) {
      v.door.push({ kind: "food", order: o, ai });
      const text = ai && o.courier === "drone"
        ? `Ding dong! The delivery drone is hovering at your front door with your ${o.item.toLowerCase()}. Answer the door to get your food: Ctrl+R on the computer, or Answer the door on the Rooms screen.`
        : `Ding dong! The doorbell rings. ${who[0].toUpperCase() + who.slice(1)} is at your front door with your ${o.item.toLowerCase()} from ${o.place}. Answer the door to get your food: Ctrl+R on the computer, or Answer the door on the Rooms screen.`;
      sfx("door_bell"); notify(text, null); done(text);
    } else {
      hvEat(o); v.answered += 1;
      sfx("notification"); sfx("eat_meal", 1500);
      const text = `Your phone buzzes: ${who.replace(/,$/, "")} found you. You take the bag. Your order was successful! Your ${o.item.toLowerCase()} from ${o.place} is here, and you eat it while it is hot.`;
      notify(text, null); done(text);
    }
  }, HV_STEP_MS() * 5);
}
// Food delivery now comes to the door (replaces the 2.24.0 order that was eaten straight away).
rfOrderFood = function (itemIdx) {
  const p = RF_FOOD_PLACES[rfPlace], it = p.items[itemIdx];
  if (!it) return no("Choose something from the menu first.");
  const [name, price, hunger] = it, t = foodTotal(price);
  if (data.money < t.total) return no(`You need ${rfCents(t.total)} for ${name.toLowerCase()} with delivery, fees and tip.`);
  data.money -= t.total;
  ensureRides(data).orders += 1;
  sfx("phone_dial"); sfx("notification", 1500);
  done(`Ordered ${name.toLowerCase()} from ${p.name}: food ${rfCents(t.food)}, delivery ${rfCents(t.fee)}, service ${rfCents(t.service)}, ` +
       `tip ${rfCents(t.tip)}. Total ${rfCents(t.total)}. About ${p.minutes} minutes. Your driver is on the way.`);
  hvFoodOnTheWay({ place: p.name, item: name, hunger, total: t.total, driver: hvPick(HV_DRIVERS) }, false);
  return true;
};

function hvAnswerDoor() {
  const v = hvVisits();
  if (!v.door.length) return no("Nobody is at the door right now.");
  if (!hvAtHome()) return no("You are not at home. Go home to answer your front door.");
  const who = v.door.shift();
  v.answered += 1;
  sfx("door_open");
  if (who.kind === "food") {
    const o = who.order;
    hvEat(o);
    const hand = who.ai ? (o.courier === "drone" ? "The drone lowers a warm bag into your hands on its cable, then hums away."
                                                 : "The robot car beeps, its food locker pops open, and you lift out a warm bag.")
                        : `Order for you? asks ${o.driver || "the driver"}, and hands you a warm bag. You say thank you.`;
    sfx("eat_meal", 1200);
    const text = `You open the front door. ${hand} Your order was successful! Your ${o.item.toLowerCase()} from ${o.place} is here. You eat it while it is hot.`;
    notify(text, null);
    return done(text);
  }
  const name = who.name;
  if (v.guest) {
    sfx("door_close", 1200);
    return done(`You open the door. ${name} came by, but sees you already have ${v.guest.name} over. ${name} says: I will come back another time! and waves goodbye.`);
  }
  v.guest = { name };
  v.hosted += 1;
  sfx("footstep", 1200); sfx("door_close", 2400);
  const greet = hvPick([`${name} gives you a big hug.`, `${name} grins and says: Nice place!`, `${name} holds up a bag of snacks and says: I brought chips!`]);
  const text = `You open the front door. ${name} is standing on the porch. ${greet} You invite ${name} in, and you both sit down in the living room. Choose what to do together on the Rooms screen.`;
  notify(text, null);
  done(text);
  if (typeof goalsTrack === "function") goalsTrack("visit");
  return true;
}
function hvFriendKnocks(name, surprise) {
  const v = hvVisits();
  v.coming = null;
  v.door.push({ kind: "friend", name });
  const text = surprise
    ? `Knock knock! ${name} dropped by to say hi and is knocking at your front door. Answer the door: Ctrl+R on the computer, or Answer the door on the Rooms screen.`
    : `Knock knock! ${name} is at your front door. Answer the door: Ctrl+R on the computer, or Answer the door on the Rooms screen.`;
  sfx("door_knock"); notify(text, null); done(text);
}
function hvInvite(name) {
  const v = hvVisits();
  if (!hvAtHome()) return no("Go home first. Friends visit you at your home.");
  if (!data.friends.includes(name)) return no("Choose one of your friends first. Make friends on the Friends screen.");
  if (v.guest) return no(`${v.guest.name} is already over. Say goodbye first.`);
  if (v.coming) return no(`${v.coming} is already on the way.`);
  if (v.door.some(w => w.kind === "friend")) return no("Someone is already at your door. Answer it first.");
  v.coming = name;
  const steps = [`You text ${name}: Want to come over to my place?`, `${name} texts back: Sure! On my way. See you soon.`,
                 `${name} is driving over. About two minutes away.`, `A car pulls into your driveway. ${name} gets out and walks up to your front door.`];
  sfx("phone_text");
  done(steps[0]);
  steps.slice(1).forEach((line, i) => setTimeout(() => hvTell(line, ["phone_text", "phone_text", "car_door_out"][i]), HV_STEP_MS() * (i + 1)));
  setTimeout(() => hvFriendKnocks(name, false), HV_STEP_MS() * steps.length);
  return true;
}
function hvGuestDo(aid) {
  const v = hvVisits(), g = v.guest;
  if (!g) return no("Nobody is visiting right now. Invite a friend over first.");
  if (!hvAtHome()) return no(`${g.name} is waiting at your home. Go home first.`);
  const a = HV_GUEST_ACTIVITIES.find(x => x[0] === aid);
  if (!a) return no("Choose something to do together.");
  const [, , texts, sound, mental] = a, name = g.name;
  let text;
  if (aid === "tour") {
    const names = hvRooms().map(r => r.name.split(" (")[0].toLowerCase());
    text = `You show ${name} around: the ${names.slice(0, -1).join(", the ")} and the ${names[names.length - 1]}. ${name} says: Wow, ${names.length} rooms! I love it.`;
  } else if (aid === "snack") {
    if ((data.inventory.groceries || 0) <= 0) return no("Your fridge is empty. Order food delivery for both of you instead.");
    data.inventory.groceries -= 1;
    hvEat({ hunger: 15 });
    text = hvPick(texts).replace(/\{name\}/g, name);
  } else text = hvPick(texts).replace(/\{name\}/g, name);
  data.life.mental = clamp(data.life.mental + mental);
  sfx(sound);
  return done(text);
}
function hvGoodbye() {
  const v = hvVisits(), g = v.guest;
  if (!g) return no("Nobody is visiting right now.");
  v.guest = null;
  sfx("door_open"); sfx("car_door_out", 1500); sfx("door_close", 2600);
  return done(`You walk ${g.name} to the front door. ${g.name} says: Thanks for having me! They wave from the driveway and drive away.`);
}
function hvDoorStatus() {
  const v = hvVisits(), parts = [];
  if (v.door.length) parts.push("At your front door: " + (v.door[0].kind === "food" ? "a food delivery" : v.door[0].name) + (v.door.length > 1 ? `, and ${v.door.length - 1} more` : "") + ".");
  else parts.push("Nobody is at your front door.");
  if (v.coming) parts.push(`${v.coming} is on the way over.`);
  if (v.guest) parts.push(`${v.guest.name} is visiting you.`);
  return parts.join(" ");
}
setInterval(() => {
  try {
    if (!data || trip) return;
    const v = hvVisits();
    if (!hvAtHome() || !data.friends.length || v.guest || v.coming || v.door.length || Math.random() >= HV_SURPRISE_CHANCE) return;
    hvFriendKnocks(hvPick(data.friends), true);
  } catch (e) { console.error("friend visit", e); }
}, 60000);

// ---- the Rooms, Front Door and Visitors screen
function refreshRooms() {
  if (!$("rooms-door")) return;
  const h = data.home, home = activeHome(), rooms = hvRooms(), cur = (h.room || 0) % rooms.length, v = hvVisits();
  setText("rooms-info", `${home.name} has ${hvLayoutWords(home.id)}. ` + (h.inside ? `You are in the ${rooms[cur].name}.` : "You are not inside your home."));
  setText("rooms-door-info", hvDoorStatus());
  syncButtons($("rooms-door"), [["answer", "Answer the door", hvAnswerDoor, "Open the front door for whoever rang or knocked"]]);
  syncButtons($("rooms-list"), rooms.map((r, i) => ["r" + i, `${r.name}${h.inside && i === cur ? ", you are here" : ""}`, () => hvGoToRoom(i)]));
  const acts = h.inside ? (HV_ROOM_ACTIONS[rooms[cur].kind] || []) : [];
  setText("rooms-here", acts.length ? `Things to do in the ${rooms[cur].name}:` : "Walk into a bedroom, bathroom or special room to see what you can do there.");
  syncButtons($("rooms-actions"), acts.map(a => ["a-" + a[0], a[1], () => hvRoomAction(a[0])]));
  syncButtons($("rooms-friends"), data.friends.length
    ? data.friends.map(n => ["f-" + n, `Invite ${n} over`, () => hvInvite(n)])
    : [["none", "No friends yet. Make friends on the Friends screen", () => no("Make friends on the Friends screen first.")]]);
  setText("rooms-guest-info", v.guest ? `${v.guest.name} is visiting you. Choose something to do together.` : "Nobody is visiting right now.");
  syncButtons($("rooms-guest"), v.guest ? [...HV_GUEST_ACTIVITIES.map(a => ["g-" + a[0], a[1], () => hvGuestDo(a[0])]), ["bye", "Say goodbye", hvGoodbye]] : []);
}
refreshAll = (orig => function () { if (data) hvSyncRooms(); orig(); if (data) refreshRooms(); })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.rooms = ["room_hall", 0.3];
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.rooms = "morning";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.rooms = "door_unlock";
document.addEventListener("keydown", e => {
  if (!e.ctrlKey || e.altKey || (e.key !== "r" && e.key !== "R") || !data) return;
  e.preventDefault();
  if (hvVisits().door.length) hvAnswerDoor();
  else { const b = document.querySelector('#tabs button[data-page="rooms"]'); if (b) b.click(); }
}, true);
