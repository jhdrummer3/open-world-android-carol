/*
 * Open World 2.34.0: the Craft Center. Take classes to learn ten crafts, make projects step by step, and sell
 * them at the craft fair. The rules match crafts.py in the Linux game; the lists come from goals_data.js.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const CR_BY_ID = Object.fromEntries(CR_CRAFTS.map(c => [c.id, c]));
let crPick = 0;
function crState(d) {
  const c = d.crafts = d.crafts || {};
  c.levels = c.levels || {}; c.shelf = c.shelf || [];
  c.made = c.made || 0; c.sold = c.sold || 0; c.earned = c.earned || 0;
  return c;
}
const crLevel = id => crState(data).levels[id] || 0;
const crMoney = n => "$" + n.toLocaleString("en-US");

function crClass(c) {
  if (task) return no("Finish what you are doing first, or tap Stop.");
  const lv = crLevel(c.id);
  if (lv >= CR_LEVELS.length) return no(`You passed every ${c.name} class. Make a project instead.`);
  const price = CR_CLASS_PRICES[lv];
  if (data.money < price) return no(`The ${CR_LEVELS[lv]} ${c.name} class costs ${crMoney(price)}. You do not have enough cash.`);
  data.money -= price;
  const title = `${CR_LEVELS[lv]} ${c.name} class with ${c.teacher}`;
  sfx("class_bell");
  if (snd()) Sfx.scene("room", "page_college", 0.2, true);
  save();
  startTask("crafts", title, c.classes[lv], () => {
    const st = crState(data);
    st.levels[c.id] = Math.min(CR_LEVELS.length, (st.levels[c.id] || 0) + 1);
    data.life.mental = clamp(data.life.mental + 5);
    const n = st.levels[c.id];
    sfx("fanfare", 400);
    if (typeof goalsTrack === "function") goalsTrack("craft");
    return `You passed the ${CR_LEVELS[n - 1]} ${c.name} class! ${c.teacher} says: Well done. Now you can make a ${c.projects[n - 1].toLowerCase()} at home.`;
  }, `You pay ${crMoney(price)} and sit down for the ${title}. ${c.teacher} says: Let's begin!`);
  return true;
}

function crMake(c, lv) {
  if (task) return no("Finish what you are doing first, or tap Stop.");
  if (lv >= crLevel(c.id)) return no(crLevel(c.id) ? `Pass the ${CR_LEVELS[lv]} ${c.name} class first.` : `Take the Beginner ${c.name} class first.`);
  const cost = CR_MATERIALS[lv], name = c.projects[lv];
  if (data.money < cost) return no(`Materials for a ${name.toLowerCase()} cost ${crMoney(cost)}. You do not have enough cash.`);
  data.money -= cost;
  save();
  startTask("crafts", `Making a ${name.toLowerCase()}`, c.classes[lv], () => {
    const st = crState(data);
    st.shelf.push({ craft: c.id, level: lv, name });
    st.made += 1;
    data.life.mental = clamp(data.life.mental + 4);
    sfx("chime", 400);
    if (typeof goalsTrack === "function") goalsTrack("craft");
    return `You made a ${name.toLowerCase()}! It goes on your craft shelf. It would sell for ${crMoney(CR_SELL_VALUES[lv])} at the craft fair.`;
  }, `You buy materials for ${crMoney(cost)} and set up your craft table. Let's make a ${name.toLowerCase()}.`);
  return true;
}

function crSell() {
  const st = crState(data);
  if (!st.shelf.length) return no("Your craft shelf is empty. Make something first.");
  const total = st.shelf.reduce((a, it) => a + CR_SELL_VALUES[it.level], 0), n = st.shelf.length;
  st.shelf = []; st.sold += n; st.earned += total;
  data.money += total;
  sfx("mall_crowd"); sfx("cash", 1200);
  return done(`You set up a table at the craft fair. Shoppers love your work, and you sell ${n} craft${n !== 1 ? "s" : ""} for ${crMoney(total)} in all.`);
}

function refreshCrafts() {
  if (!$("cr-list")) return;
  const st = crState(data), c = CR_CRAFTS[crPick];
  const passed = Object.values(st.levels).reduce((a, b) => a + b, 0);
  const masters = Object.values(st.levels).filter(v => v >= CR_LEVELS.length).length;
  setText("cr-info", `Take classes with real teachers, make things, and sell them at the craft fair. Classes passed: ${passed} of ${CR_CRAFTS.length * 3}. ` +
    `Crafts mastered: ${masters} of ${CR_CRAFTS.length}. Things you made: ${st.made}. On your shelf: ${st.shelf.length}. ` +
    `Sold at the craft fair: ${st.sold}, for ${crMoney(st.earned)}. Cash: ${money(data.money)}.`);
  syncButtons($("cr-list"), CR_CRAFTS.map((x, i) => {
    const lv = crLevel(x.id);
    return ["c-" + x.id, `${x.name} with ${x.teacher}${i === crPick ? ", chosen" : ""}. ${lv >= 3 ? "Mastered" : `Passed ${lv} of 3`}`,
      () => { crPick = i; sfx("class_book"); refreshAll(); say(`${x.name}. ${x.about}`); }, x.about];
  }));
  const lv = crLevel(c.id);
  setText("cr-chosen", `${c.name} with ${c.teacher}. ${c.about} ` +
    (lv >= 3 ? "You passed all three classes." : `Next class: ${CR_LEVELS[lv]}, ${crMoney(CR_CLASS_PRICES[lv])}.`));
  syncButtons($("cr-actions"), [
    ...(lv < 3 ? [["class", `Take the ${CR_LEVELS[lv]} ${c.name} class, ${crMoney(CR_CLASS_PRICES[lv])}`, () => crClass(c)]] : []),
    ...c.projects.slice(0, lv).map((p, i) => ["make" + i,
      `Make a ${p.toLowerCase()}: materials ${crMoney(CR_MATERIALS[i])}, sells for ${crMoney(CR_SELL_VALUES[i])}`, () => crMake(c, i)]),
  ]);
  setText("cr-shelf", st.shelf.length
    ? st.shelf.map(it => `${it.name} (${CR_BY_ID[it.craft].name}), worth ${crMoney(CR_SELL_VALUES[it.level])}.`).join(" ")
    : "Your craft shelf is empty. Make a project to fill it.");
  syncButtons($("cr-sell"), [["sell", "Sell everything at the craft fair", crSell]]);
}
// ---- 2.35.0: cooking classes on the Kitchen screen. A dish you cook is eaten, and the leftovers go in the fridge.
let ckPick = 0;
function ckCook(c, lv) {
  if (task) return no("Finish what you are doing first, or tap Stop.");
  if (lv >= crLevel(c.id)) return no(`Take the ${CR_LEVELS[lv]} ${c.name} class first.`);
  const cost = CR_MATERIALS[lv], name = c.projects[lv];
  if (data.money < cost) return no(`Ingredients for ${name.toLowerCase()} cost ${crMoney(cost)}. You do not have enough cash.`);
  data.money -= cost;
  if (snd()) Sfx.scene("room", "room_kitchen", 0.2, true);
  save();
  startTask("kitchen", `Cooking ${name.toLowerCase()}`, c.classes[lv], () => {
    const st = crState(data), dl = daily();
    st.cooked = (st.cooked || 0) + 1;
    dl.hunger = Math.min(100, dl.hunger + c.hunger[lv]);
    data.inventory.groceries = (data.inventory.groceries || 0) + 1;
    data.life.mental = clamp(data.life.mental + 4);
    sfx("eat_meal", 400);
    return `You made ${name.toLowerCase()}! You eat a plate while it is hot, and put the leftovers in your fridge for later.`;
  }, `You buy ingredients for ${crMoney(cost)} and tie on your apron. Let's cook ${name.toLowerCase()}.`);
  return true;
}
function ckClass(c) {
  if (task) return no("Finish what you are doing first, or tap Stop.");
  const lv = crLevel(c.id);
  if (lv >= CR_LEVELS.length) return no(`You passed every ${c.name} class. Cook a dish instead.`);
  const price = CR_CLASS_PRICES[lv];
  if (data.money < price) return no(`The ${CR_LEVELS[lv]} ${c.name} class costs ${crMoney(price)}. You do not have enough cash.`);
  data.money -= price;
  const title = `${CR_LEVELS[lv]} ${c.name} class with ${c.teacher}`;
  if (snd()) Sfx.scene("room", "room_kitchen", 0.2, true);
  save();
  startTask("kitchen", title, c.classes[lv], () => {
    const st = crState(data);
    st.levels[c.id] = Math.min(CR_LEVELS.length, (st.levels[c.id] || 0) + 1);
    data.life.mental = clamp(data.life.mental + 5);
    const n = st.levels[c.id];
    sfx("fanfare", 400);
    return `You passed the ${CR_LEVELS[n - 1]} ${c.name} class! ${c.teacher} says: Well done. Now you can cook ${c.projects[n - 1].toLowerCase()} in your kitchen.`;
  }, `You pay ${crMoney(price)} and sit down for the ${title}. ${c.teacher} says: Let's begin!`);
  return true;
}
function refreshCooking() {
  if (!$("ck-list")) return;
  const c = CR_COOKING[ckPick], lv = crLevel(c.id);
  syncButtons($("ck-list"), CR_COOKING.map((x, i) => {
    const l = crLevel(x.id);
    return ["k-" + x.id, `${x.name} with ${x.teacher}${i === ckPick ? ", chosen" : ""}. ${l >= 3 ? "Master chef" : `Passed ${l} of 3`}`,
      () => { ckPick = i; sfx("cook_timer"); refreshAll(); say(`${x.name}. ${x.about}`); }, x.about];
  }));
  setText("ck-info", `${c.name} with ${c.teacher}. ${c.about} ` +
    (lv >= 3 ? "You passed all three classes." : `Next class: ${CR_LEVELS[lv]}, ${crMoney(CR_CLASS_PRICES[lv])}.`));
  syncButtons($("ck-actions"), [
    ...(lv < 3 ? [["class", `Take the ${CR_LEVELS[lv]} ${c.name} class, ${crMoney(CR_CLASS_PRICES[lv])}`, () => ckClass(c)]] : []),
    ...c.projects.slice(0, lv).map((p, i) => ["cook" + i, `Cook ${p.toLowerCase()}: ingredients ${crMoney(CR_MATERIALS[i])}`, () => ckCook(c, i)]),
  ]);
}
refreshAll = (orig => function () { orig(); if (data) { refreshCrafts(); refreshCooking(); } })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.crafts = ["page_college", 0.2];
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.crafts = "carefree";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.crafts = "class_book";
