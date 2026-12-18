/*
 * Open World 2.29.1: jobs at the Vape Shop and the coffee shops, on the Jobs screen.
 * A new group, "Vape Shop and coffee shops", with jobs at the Vape Shop and at every coffee shop.
 * The Coffee Shop Barista job moves into that group too. Get hired with the usual interview,
 * then work shifts on the Work Day screen. The lists come from shop_jobs.py in the Linux game.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const SJ_CATEGORY = ["coffee_vape", "Vape Shop and coffee shops"];
const SJ_ROLES = [{"id": "vape_associate", "title": "Vape Shop Sales Associate", "employer": "The Vape Shop", "pay": 175, "category": "coffee_vape", "field": "vape", "sound": "register_beep", "tasks": ["You checked every customer's ID and sold a box mod and six flavor pods.", "You restocked the e-juice wall and helped a customer switch from cigarettes."], "remote": false, "desc": "Help customers pick a vape and a flavor, check IDs and run the register. $175 per shift. No degree needed."}, {"id": "vape_manager", "title": "Vape Shop Manager", "employer": "The Vape Shop", "pay": 260, "category": "coffee_vape", "field": "vape", "sound": "shop_bell", "tasks": ["You ordered new flavors and trained a new sales associate.", "You counted the register to the penny and set up a Mango display."], "remote": false, "desc": "Run the Vape Shop: order stock, train staff and count the register. $260 per shift. No degree needed."}, {"id": "coffee_shift_lead", "title": "Coffee Shop Shift Leader", "employer": "Maple Ridge Coffee House", "pay": 230, "category": "coffee_vape", "field": "food", "sound": "coffee_pour", "tasks": ["You opened the shop at six and kept the morning line moving.", "You trained a new barista on latte art."], "remote": false, "desc": "Lead the morning rush, open the shop and keep the line moving. $230 per shift. No degree needed."}, {"id": "coffee_roaster", "title": "Coffee Roaster", "employer": "Copper Kettle Roastery", "pay": 190, "category": "coffee_vape", "field": "food", "sound": "coffee_brew", "tasks": ["You roasted forty pounds of beans and bagged them fresh.", "You found the perfect roast for the new house blend."], "remote": false, "desc": "Roast the beans in the big copper drum and bag them fresh. $190 per shift. No degree needed."}, {"id": "espresso_barista", "title": "Espresso Barista", "employer": "Lighthouse Espresso Bar", "pay": 170, "category": "coffee_vape", "field": "food", "sound": "coffee_pour", "tasks": ["You pulled two hundred espresso shots and made a heart in every latte.", "You kept the espresso machine clean and the line happy."], "remote": false, "desc": "Pull espresso shots and steam milk for lattes and cappuccinos. $170 per shift. No degree needed."}, {"id": "tea_server", "title": "Tea and Coffee Server", "employer": "Blue Heron Tea and Coffee", "pay": 160, "category": "coffee_vape", "field": "food", "sound": "coffee_brew", "tasks": ["You brewed twelve kinds of tea and served the whole patio.", "You helped a guest find a caffeine-free tea they loved."], "remote": false, "desc": "Brew teas and coffees and serve them at the tables. $160 per shift. No degree needed."}, {"id": "night_barista", "title": "Night Shift Barista", "employer": "Night Owl Coffee", "pay": 175, "category": "coffee_vape", "field": "food", "sound": "coffee_pour", "tasks": ["You kept the coffee hot for a room full of students studying for exams.", "You served nurses coming off the night shift."], "remote": false, "desc": "Keep the coffee coming late at night for students and night workers. $175 per shift. No degree needed."}, {"id": "cafe_baker", "title": "Bakery Cafe Baker", "employer": "Sugar Pine Bakery Cafe", "pay": 185, "category": "coffee_vape", "field": "food", "sound": "coffee_brew", "tasks": ["You baked six dozen muffins before sunrise.", "Your cinnamon rolls sold out by nine."], "remote": false, "desc": "Bake muffins, scones and cinnamon rolls before the cafe opens. $185 per shift. No degree needed."}];
const SJ_MOVED = ["barista"];
const SJ_INTERVIEW = [["How old must a customer be to buy a vape in the United States?", "21", "16", "18", "12"], ["A customer looks young and has no ID. What do you do?", "Politely refuse the sale", "Sell it anyway", "Ask a friend to vouch for them", "Guess their age"], ["A customer asks which flavor is best. What do you say?", "Ask what flavors they like and suggest a few", "Tell them all flavors are bad", "Ignore them", "Pick the most expensive one"], ["Where should e-juice bottles be kept?", "Closed, and away from children and pets", "Open on the counter", "In the sun", "In the freezer"], ["A customer's vape is leaking. What do you do?", "Check the pod or tank and show them how to fit it right", "Tell them to shake it", "Throw it away", "Say it is not your problem"]];

for (const r of SJ_ROLES) if (!EMPLOYMENT_ROLES.some(x => x.id === r.id)) EMPLOYMENT_ROLES.push(r);
for (const r of EMPLOYMENT_ROLES) if (SJ_MOVED.includes(r.id)) r.category = SJ_CATEGORY[0];
if (typeof JOB_CATEGORIES !== "undefined" && !JOB_CATEGORIES.some(c => c[0] === SJ_CATEGORY[0])) JOB_CATEGORIES.push(SJ_CATEGORY);
if (typeof INTERVIEW !== "undefined" && !INTERVIEW.vape) INTERVIEW.vape = SJ_INTERVIEW;
if (typeof DAILY_JOB_CATEGORY_SOUNDS !== "undefined") DAILY_JOB_CATEGORY_SOUNDS.coffee_vape = "coffee_pour";


// 2.29.4: a Work section on the Vape Shop screen itself (before, its jobs were only on the Jobs screen).
// Get hired, then work a shift one step at a time. SJ_VAPE_STEPS come from shop_jobs.py.
const SJ_VAPE_SHOP = "The Vape Shop";
const SJ_VAPE_STEPS = [{"key": "k", "prompt": "Unlock the Vape Shop door.", "sound": "keys_jingle", "done": "The shop is open."}, {"key": "b", "prompt": "Greet a customer at the door.", "sound": "shop_bell", "done": "A customer wants a new vape."}, {"key": "i", "prompt": "Check the customer's ID.", "sound": "mouse_click", "done": "They are over 21. Good."}, {"key": "f", "prompt": "Help them pick a vape and a flavor.", "sound": "shop_chime", "done": "They choose a pod vape and Mango pods."}, {"key": "r", "prompt": "Ring up the sale at the register.", "sound": "register_beep", "done": "Paid. You bag it for them."}, {"key": "s", "prompt": "Restock the e-juice wall.", "sound": "shopping_bag", "done": "The shelves are full."}, {"key": "c", "prompt": "Count the register and close up.", "sound": "cash", "done": "Done. Your shift is over."}];
const SJ_VAPE_ROLES = SJ_ROLES.filter(r => r.employer === SJ_VAPE_SHOP);

function vapeJob() {
  const e = data.employment;
  return !!e.hired && SJ_VAPE_ROLES.some(r => r.id === e.role_id);
}

function vapeWorkSummary() {
  const e = data.employment;
  if (vapeJob()) return `You work as a ${e.role_title} at The Vape Shop. Press Work a shift. Shifts worked: ${e.shifts || 0}.`;
  return "Work at The Vape Shop: choose a job to get hired after a short interview. Getting hired here replaces the job you have now.";
}

function vapeHire(r) {
  const e = data.employment;
  if (e.hired && e.role_id === r.id) return no(`You already work as a ${r.title} at The Vape Shop. Press Work a shift.`);
  return getHired(r);
}

function vapeShift() {
  if (!notHandcuffed()) return false;
  if (!vapeJob()) return no("Get hired at The Vape Shop first. Choose a job below.");
  const r = findRole(data.employment.role_id);
  startTask("vape", `${r.title} shift at The Vape Shop`, SJ_VAPE_STEPS, () => {
    const before = data.stats.earned, shifts = data.employment.shifts;
    workShift();
    return `Shift ${shifts + 1} done. You earned ${money(data.stats.earned - before)}.`;
  }, "You walk in to start your shift.");
  return true;
}

function refreshVapeWork() {
  if (!$("vape-work")) return;
  setText("vape-work-info", vapeWorkSummary());
  const e = data.employment;
  syncButtons($("vape-work"), [
    ["shift", "Work a shift", vapeShift],
    ...SJ_VAPE_ROLES.map(r => [`hire-${r.id}`,
      `${e.hired && e.role_id === r.id ? "Your job: " : "Get hired: "}${r.title}, ${money(degreePay(data, r.pay))} per shift`,
      () => vapeHire(r), r.desc]),
  ]);
}
refreshAll = (orig => function () { orig(); if (data) refreshVapeWork(); })(refreshAll);
