/*
 * Open World 2.25.0: electric vehicles and the Marketplace.
 * - Buy, drive and sell 8 electric vehicles. They charge at a charging station for less than gas.
 * - Sell what you own for extra cash: vehicles, extra homes, boats, bikes, furniture, mall and shop items,
 *   combat gear, and playroom and nursery things. Vehicles, homes and boats sell for 60 percent of what
 *   they cost; everything else for half. You cannot sell the vehicle you drive or the home you live in.
 * The rules match market.py in the Linux game; the lists come from rides_data.js.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

// ---------------------------------------------------------------- electric vehicles (after the Corvette)
const hexColour = c => "#" + c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
MK_EVS.forEach(e => {
  if (!TRUCKS.some(t => t.name === e[1]))
    TRUCKS.push({ name: e[1], cls: 1, price: e[2], top: e[3], accel: e[4], tank: e[5], lpk: e[6],
                  colour: hexColour(e[7]), about: e[8], sound: "veh_ev_" + e[0], electric: true });
});
// 2.33.1: a black 1977 Pontiac Trans Am for everyone, at the very end so saves keep their numbers.
(typeof RF_LATE_FREE_CARS !== "undefined" ? RF_LATE_FREE_CARS : []).forEach(v => {
  if (!TRUCKS.some(t => t.name === v[0]))
    TRUCKS.push({ name: v[0], cls: v[1], price: v[2], top: v[3], accel: v[4], tank: v[5], lpk: v[6],
                  colour: hexColour(v[7]), about: v[8], sound: RF_FREE_CAR_SOUNDS[v[0]] || "car" });
});
const isEvName = n => MK_EVS.some(e => e[1] === n);
function isElectricNow() {
  if (data.stolen_vehicle) return false;
  const n = TRUCKS[data.truck].name;
  return isEvName(n) || (n === RF_CORVETTE_NAME && corvetteElectric());
}
function ensureMarket(d) {
  const m = d.market = d.market || {};
  m.sold = m.sold || 0; m.earned = m.earned || 0; m.sold_given = m.sold_given || [];
  return m;
}
load = (orig => function () { const d = orig(); ensureMarket(d); return d; })(load);
// Free cars you sold are not given back.
giveEveryone = (orig => function (d) {
  const sold = (d.market && d.market.sold_given) || [];
  const keep = sold.map(n => TRUCKS.findIndex(t => t.name === n)).filter(i => i >= 0 && !(d.owned || []).includes(i));
  const added = orig(d);
  if (keep.length) d.owned = d.owned.filter(i => !keep.includes(i));
  return added.filter(n => !sold.includes(n));
})(giveEveryone);

// ---------------------------------------------------------------- charging
function charge(need, onRoad) {
  if (need < 1) return say("Your battery is already full.");
  const units = Math.min(need, Math.max(0, data.money) / MK_CHARGE_PRICE);
  if (units < 1) return say("You cannot afford to charge.");
  const cost = units * MK_CHARGE_PRICE;
  data.money -= cost;
  sfx("dealer_lock"); sfx("chime", 1500);
  if (onRoad) {
    trip.fuel += units; trip.fuelCost += cost; trip.refuelling = 4; trip.target = 0; trip.speed = 0;
    return say(`Pulling in at the charging station. Charging for ${money(cost)}. Please wait.`);
  }
  data.fuel += units;
  save(); refreshAll();
  return say(`You plug in at the charging station. Charged for ${money(cost)}. Battery ${Math.round(data.fuel)} of ${tankSize()}.`);
}
townRefuel = (orig => function () {
  if (trip || !isElectricNow()) return orig();
  return charge(tankSize() - data.fuel, false);
})(townRefuel);
refuel = (orig => function () {
  if (!trip || !isElectricNow() || trip.job.school) return orig();
  const [ok, msg] = trip.canRefuel();
  if (!ok) return say(msg);
  return charge(trip.stats.tank - trip.fuel, true);
})(refuel);

// ---------------------------------------------------------------- selling
const mkValue = (price, share) => Math.round(Math.max(0, price) * share * 100) / 100;
function sellables() {
  const out = [], h = data.home;
  for (const i of [...new Set(data.owned)].sort((a, b) => a - b)) {
    if (i === data.truck || !TRUCKS[i]) continue;
    const t = TRUCKS[i], price = t.price || (t.name === RF_CORVETTE_NAME ? RF_CORVETTE_VALUE : MK_STARTER_VALUE);
    out.push({ key: `veh:${i}`, kind: isEvName(t.name) ? "Electric vehicle" : "Vehicle", name: t.name, value: mkValue(price, MK_SELL_BIG) });
  }
  for (const hid of h.owned || []) {
    const hs = HOMES.find(x => x.id === hid);
    if (hid === "apt" || hid === h.active || !hs) continue;
    out.push({ key: `home:${hid}`, kind: "Home", name: `${hs.name} in ${hs.city}`, value: mkValue(hs.price, MK_SELL_BIG) });
  }
  for (const bid of (data.marina && data.marina.boats) || []) {
    const b = BOATS.find(x => x.id === bid);
    if (b) out.push({ key: `boat:${bid}`, kind: "Boat", name: b.name, value: mkValue(b.price, MK_SELL_BIG) });
  }
  ((data.bikes && data.bikes.owned) || []).forEach((ob, n) => {
    const b = WM_BIKES.find(x => x[0] === ob.id);
    if (b) out.push({ key: `bike:${n}`, kind: "Bike", name: (ob.color ? ob.color + " " : "") + b[1], value: mkValue(b[2], MK_SELL_SMALL) });
  });
  for (const fid of h.furniture || []) {
    const it = STORE_ITEMS.find(x => x.id === fid);
    if (it) out.push({ key: `furn:${fid}`, kind: "Furniture", name: it.name, value: mkValue(it.price, MK_SELL_SMALL) });
  }
  for (const mid of data.inventory.mall_items || []) {
    const it = MALL_ITEMS.find(x => x.id === mid);
    if (it) out.push({ key: `mall:${mid}`, kind: "Mall item", name: it.name, value: mkValue(it.price, MK_SELL_SMALL) });
  }
  for (const gid of (data.combat && data.combat.gear) || []) {
    const it = COMBAT_GEAR.find(x => x.id === gid);
    if (it) out.push({ key: `gear:${gid}`, kind: "Combat gear", name: it.name, value: mkValue(it.price, MK_SELL_SMALL) });
  }
  const owned = (data.city_life && data.city_life.owned_items) || {};
  for (const key of Object.keys(owned).sort()) {
    const i = key.indexOf(":"), sid = key.slice(0, i), name = key.slice(i + 1), count = owned[key];
    const store = [...MALL_STORES, ...TOWN_SHOPS].find(s => s.id === sid);
    if (!store || count < 1) continue;
    const it = store.items.find(x => x.name === name || name.endsWith(" " + x.name));
    if (it) out.push({ key: `shop:${key}`, kind: store.name, name: name + (count > 1 ? `, you have ${count}` : ""), value: mkValue(it.price, MK_SELL_SMALL) });
  }
  const r = data.rooms || {};
  for (const pid of (r.playroom && r.playroom.items) || []) {
    const it = WM_PLAYROOM_ITEMS.find(x => x[0] === pid);
    if (it) out.push({ key: `play:${pid}`, kind: "Playroom", name: it[1], value: mkValue(it[2], MK_SELL_SMALL) });
  }
  for (const nid of (r.nursery && r.nursery.items) || []) {
    const it = WM_NURSERY_ITEMS.find(x => x[0] === nid);
    if (it) out.push({ key: `nurs:${nid}`, kind: "Nursery", name: it[1], value: mkValue(it[2], MK_SELL_SMALL) });
  }
  return out;
}
function forgetInHome(name) {
  const hl = data.home_life;
  if (!hl) return;
  const bi = (hl.bags || []).findIndex(b => b.name === name);
  if (bi >= 0) { hl.bags.splice(bi, 1); return; }
  for (const names of Object.values(hl.stored || {})) {
    const k = names.indexOf(name);
    if (k >= 0) { names.splice(k, 1); return; }
  }
}
const removeOne = (list, v) => { const k = list.indexOf(v); if (k >= 0) list.splice(k, 1); };
function sellThing(key) {
  if (trip) return no("Finish your drive first.");
  const item = sellables().find(x => x.key === key);
  if (!item) return no("Choose something to sell first.");
  const i = key.indexOf(":"), kind = key.slice(0, i), ref = key.slice(i + 1);
  if (kind === "veh") {
    const v = +ref, name = TRUCKS[v].name;
    removeOne(data.owned, v);
    if (data.upgrades) delete data.upgrades[String(v)];
    if (RF_GIVEN_CARS.includes(name)) ensureMarket(data).sold_given.push(name);
    if (name === RF_CORVETTE_NAME) corvetteState(data).sold = true;
  } else if (kind === "home") removeOne(data.home.owned, ref);
  else if (kind === "boat") removeOne(data.marina.boats, ref);
  else if (kind === "bike") data.bikes.owned.splice(+ref, 1);
  else if (kind === "furn") removeOne(data.home.furniture, ref);
  else if (kind === "mall") { removeOne(data.inventory.mall_items, ref); forgetInHome(item.name); }
  else if (kind === "gear") {
    const c = data.combat; removeOne(c.gear, ref);
    if (ref === "mma_belt" && c.max_hp) { c.max_hp = Math.max(100, c.max_hp - 25); c.hp = Math.min(c.hp, c.max_hp); }
  } else if (kind === "shop") {
    const owned = data.city_life.owned_items;
    owned[ref] -= 1;
    if (owned[ref] <= 0) delete owned[ref];
    forgetInHome(ref.slice(ref.indexOf(":") + 1));
  } else if (kind === "play") removeOne(data.rooms.playroom.items, ref);
  else if (kind === "nurs") removeOne(data.rooms.nursery.items, ref);
  data.money += item.value;
  const m = ensureMarket(data);
  m.sold += 1; m.earned = Math.round((m.earned + item.value) * 100) / 100;
  sfx("register_beep"); sfx("cash", 400);
  return done(`Sold the ${item.name.split(", you have")[0]} for ${money(item.value)}. You have ${money(data.money)} cash.`);
}

// ---------------------------------------------------------------- the screen
function evBuyOrDrive(i) {
  const had = data.owned.includes(i);
  buyTruck(i);
  if (data.truck === i && !data.stolen_vehicle) { if (!had) sfx("cash"); sfx(TRUCKS[i].sound, 1200); }
}
function refreshMarket() {
  if (!$("mk-evs")) return;
  const m = ensureMarket(data);
  setText("mk-info", `You are driving the ${truckDef().name}, ${isElectricNow() ? "an electric vehicle" : "a gas vehicle"}. ` +
    `Charging costs ${money(MK_CHARGE_PRICE * 100)} for 100 units of charge. Things sold: ${m.sold}, for ${money(m.earned)} in all.`);
  syncButtons($("mk-evs"), [
    ...MK_EVS.map(e => {
      const i = TRUCKS.findIndex(t => t.name === e[1]);
      const state = i === data.truck && !data.stolen_vehicle ? "Driving now" : data.owned.includes(i) ? `Drive your ${e[1]}` : `Buy the ${e[1]}, ${money(e[2])}`;
      return ["ev" + i, state, () => evBuyOrDrive(i), `Top speed ${e[3]} km/h, battery ${e[5]}. ${e[8]}`];
    }),
    ...MK_EVS.map(e => TRUCKS.findIndex(t => t.name === e[1])).filter(i => data.owned.includes(i) && i !== data.truck)
      .map(i => ["evsell" + i, `Sell your ${TRUCKS[i].name}, for ${money(mkValue(TRUCKS[i].price, MK_SELL_BIG))}`, () => sellThing(`veh:${i}`)]),
    ["charge", "Charge my battery", townRefuel],
  ]);
  const list = sellables();
  syncButtons($("mk-sell"), list.length ? list.map(x => ["s-" + x.key, `Sell ${x.kind}: ${x.name}, for ${money(x.value)}`, () => sellThing(x.key)])
                                        : [["none", "Nothing to sell yet. Things you buy show up here.", () => say("Nothing to sell yet.")]]);
}
refreshAll = (orig => function () { orig(); if (data) refreshMarket(); })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.market = ["page_market", 0.24];
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.market = "funky_chunk";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.market = "dealer_door";
