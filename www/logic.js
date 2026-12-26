/* Primary owners: Carol Weeks and Joshua Hildebrand */
/* Open World - game rules, road and traffic (no screen code, so it can be tested).
 * A JavaScript port of open_world.py for phones.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const CITIES = {
  "Maple Ridge": [0, 0], "Ironport": [9, 2], "Cedar Falls": [4, 8],
  "Sunvale": [13, 9], "Harbor Point": [-6, 6], "Redstone": [7, -6],
  "Lakeshore": [-4, -7], "Pine Junction": [15, -3], "Granite City": [-10, -1],
  "Westbrook": [2, 14], "Ocean Bay": [-12, 9], "Snowpeak": [10, -11], "Willow Farm": [-8, -12], "Desert Springs": [18, 4],
};

// name, class needed, pay per km, weight (0-1), fragile, hazardous
const CARGO = [
  ["Groceries", 1, 260, 0.30, false, false],
  ["Furniture", 1, 280, 0.35, true, false],
  ["Mail and parcels", 1, 250, 0.20, false, false],
  ["Fresh fruit", 1, 300, 0.30, true, false],
  ["Lumber", 2, 330, 0.55, false, false],
  ["Fuel tanker", 2, 420, 0.60, false, true],
  ["Glass panels", 2, 400, 0.45, true, false],
  ["New cars", 3, 470, 0.65, true, false],
  ["Steel beams", 3, 450, 0.80, false, false],
  ["Chemicals", 3, 540, 0.60, false, true],
  ["Wind turbine blade", 4, 650, 0.85, true, false],
  ["Mining excavator", 4, 700, 1.00, false, false],
];

const TRUCKS = [
 {
  "name": "Rookie 200",
  "cls": 1,
  "price": 0,
  "top": 95,
  "accel": 7.0,
  "tank": 120,
  "lpk": 7.5,
  "colour": "#d92626",
  "about": "A small red starter truck. Slow but reliable.",
  "sound": "truck"
 },
 {
  "name": "Road Hauler",
  "cls": 2,
  "price": 14000,
  "top": 105,
  "accel": 8.5,
  "tank": 160,
  "lpk": 7.0,
  "colour": "#1a59d9",
  "about": "A blue mid-size truck that can pull lumber, glass and fuel tankers.",
  "sound": "truck"
 },
 {
  "name": "Highway King",
  "cls": 3,
  "price": 38000,
  "top": 115,
  "accel": 10.0,
  "tank": 200,
  "lpk": 6.5,
  "colour": "#f2b20d",
  "about": "A big yellow rig for cars, steel and chemicals.",
  "sound": "truck"
 },
 {
  "name": "Titan XL",
  "cls": 4,
  "price": 85000,
  "top": 125,
  "accel": 11.5,
  "tank": 260,
  "lpk": 6.0,
  "colour": "#269940",
  "about": "A huge green heavy-haul tractor for oversized loads.",
  "sound": "truck"
 },
 {
  "name": "Chevy Camaro",
  "cls": 1,
  "price": 12000,
  "top": 145,
  "accel": 13.0,
  "tank": 75,
  "lpk": 9.0,
  "colour": "#d92626",
  "about": "A classic Chevy V8 muscle car for fast Class 1 courier runs.",
  "sound": "chevy"
 },
 {
  "name": "Ford F-150",
  "cls": 1,
  "price": 16000,
  "top": 135,
  "accel": 11.5,
  "tank": 95,
  "lpk": 8.5,
  "colour": "#2666d9",
  "about": "A rugged Ford pickup built for quick Class 1 deliveries.",
  "sound": "ford"
 },
 {
  "name": "Corvette Stingray",
  "cls": 1,
  "price": 32000,
  "top": 175,
  "accel": 16.0,
  "tank": 70,
  "lpk": 10.0,
  "colour": "#f2cc0d",
  "about": "An iconic American V8 sports car for blistering Class 1 express runs.",
  "sound": "corvette"
 }
];

const UPGRADES = {
  engine: ["Engine tune", "Faster acceleration and plus 5 km/h top speed per level.", 3000],
  tank: ["Bigger fuel tank", "Plus 40 litres of fuel per level.", 2000],
  eco: ["Eco kit", "Uses 8 percent less fuel per level.", 2500],
};
const MAX_UPGRADE = 3;
const FUEL_PRICE = 2.10;
const REPAIR_PRICE = 45;
const LANES = 3;
const SIDE_NAMES = ["left lane", "middle lane", "right lane"];

function money(v) {
  const n = Math.round(v);
  return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US");
}

function cityDistance(a, b) {
  const [x1, y1] = CITIES[a], [x2, y2] = CITIES[b];
  return Math.round(Math.max(2.5, Math.hypot(x1 - x2, y1 - y2) * 0.55) * 10) / 10;
}

function rand(a, b) { return a + Math.random() * (b - a); }
function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

function roundDist(m) {
  if (m >= 1000) return (m / 1000).toFixed(1) + " kilometres";
  return (Math.round(m / 50) * 50 || 10) + " metres";
}

function fmtTime(s) {
  s = Math.floor(s);
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
}

// Money every player starts with ($50,000 minimum). The makers of the game get more.
const STARTING_MONEY = 50000;
const DEVELOPERS = ["josh", "joshua", "carol", "chase", "kevin"];
const DEVELOPER_MONEY = 800000000, PLAYER_MONEY = 50467.49;
// 2.38.0: every developer gets $800,000,000 once, also when they already had a game going.
const DEV_GRANT_FLAG = "dev_grant_800m";
function grantMoney(d) {
  if (!d.driver || !d.driver.trim()) return "";
  const dev = DEVELOPERS.includes(d.driver.trim().toLowerCase().split(/\s+/)[0]);
  if (dev) {
    if (d[DEV_GRANT_FLAG]) return "";
    d.money += DEVELOPER_MONEY;
    d.grant = d[DEV_GRANT_FLAG] = true;
    return `You are a developer of this game, so you were given $${DEVELOPER_MONEY.toLocaleString("en-US")}. `;
  }
  if (d.grant) return "";
  const topup = d.money >= STARTING_MONEY ? Math.max(0, Math.round((PLAYER_MONEY - d.money) * 100) / 100) : PLAYER_MONEY;
  d.money = Math.round((d.money + topup) * 100) / 100;
  d.grant = true;
  return "You were given $50,467.49 to spend. ";
}

// 2.9.0 classes: the archery range and the college (rules in classes.js)
function newArchery() { return { passed: 0, arrows: 0, bullseyes: 0, best: 0, ends: 0, end: null }; }
function newCollege() { return { major: "", course: 0, lesson: 0, paid: false, exam: null, credits: 0, degrees: [], grades: [] }; }
function newSave() {
  return {
    driver: "", grant: false, money: STARTING_MONEY, city: "Maple Ridge", owned: [0], truck: 0,
    fuel: TRUCKS[0].tank, damage: 0,
    upgrades: { "0": { engine: 0, tank: 0, eco: 0 } },
    stats: { deliveries: 0, km: 0, earned: 0, fines: 0, crashes: 0, on_time: 0 },
    settings: { speech: true, talkback: true, rate: 1.0, sounds: true, engine: true,
                vibrate: true, large: false, contrast: false, autobrake: true,
                traffic: 2, chatty: true, everyday: true, greetings: true },
    school: { lessons: [], written: false, cdl: false },
    home: { owned: [], active: "apt", inside: false, locked: true, fingerprint_enrolled: false, room: 0,
            furniture: [], apt_rented: false, rent_due: 350 },
    employment: { hired: false, role_id: null, role_title: "", employer: "", pay: 0, shifts: 0 },
    bank: { opened: false, account_no: "", checking: 0, savings: 0, direct_deposit: true, history: [] },
    phone: { model: null, model_name: "", tier: 0, number: "", messages: [] },
    inventory: { smokes: 2, drinks: 2, groceries: 6, coffee: 6, marriage_license: false, buzz: 0, mall_items: [], gifts: 0 },
    plane: { owned: true, name: "SkyRunner Prop Plane", fuel: 100, flights: 0, air_km: 0 },
    combat: { hp: 100, max_hp: 100, stamina: 100, level: 1, xp: 0, wins: 0, losses: 0, ko_count: 0, combo: 0, gear: [], champion: false, active: null },
    mall_area: 0,
    law: { wanted: 0, in_jail: false, handcuffed: false, jail_seconds: 0, bail: 0, charges: [],
           arrests: 0, stolen: 0, passed: 0, tickets: 0 },
    stolen_vehicle: null, broken_in: [],
    friends: [], spouse: null, jobs: [],
    notifications: [], friend_requests: { sent: [], received: [] }, joined: "",
    streak: { last_day: "", count: 0, best: 0, days: 0, total: 0, history: [] },
    pregnancy: { active: false, mode: "", start: "", partner: "", done_appts: [], notified: [], craving_day: "", craving: "",
                 craving_fed: false, cravings_satisfied: 0, kicks: 0, sex: "", sex_known: false, names: [], talks: 0, nursery: [] },
    children: [], builds: [], pets: [], adopted_names: [], pet_alerts: [],
    pet_supplies: { food: 5, treats: 0, toy: 0, bed: 0, leash: 0, litter: 0 },
    routine: { day: "", done: [] },
    archery: newArchery(), college: newCollege(),
  };
}

function makeJobs(city, cls) {
  const others = Object.keys(CITIES).filter(c => c !== city);
  others.sort(() => Math.random() - 0.5);
  const jobs = others.slice(0, 7).map(dest => {
    let options = CARGO.filter(c => c[1] <= cls);
    if (Math.random() < 0.25) {
      const up = CARGO.filter(c => c[1] === Math.min(4, cls + 1));
      if (up.length) options = up;
    }
    const c = pick(options);
    const km = cityDistance(city, dest);
    return {
      to: dest, km, cargo: c[0], cls: c[1],
      pay: Math.floor(km * c[2] * rand(0.9, 1.15) / 10) * 10,
      weight: c[3], fragile: c[4], hazard: c[5],
      deadline: Math.floor(km * 1000 / (72 / 3.6) * 1.3 + 30),
    };
  });
  jobs.sort((a, b) => a.km - b.km);
  return jobs;
}

class Car {
  constructor(lane, pos, speed, kind) {
    this.lane = lane;
    this.pos = pos;
    this.want = speed;
    this.speed = speed;
    this.kind = kind;
    this.seenAhead = false; this.passed = false;
    this.length = { car: 4.5, van: 6.0, lorry: 12.0 }[kind];
    this.colour = pick(["#e6e6e6", "#33333f", "#bf1a1a", "#1a4db3", "#f2cc33", "#4d994d", "#9999a6"]);
  }
}

class Trip {
  constructor(job, stats, settings, fuel) {
    this.TRUCK_LEN = 16;
    this.job = job;
    this.length = job.km * 1000;
    this.stats = stats;
    this.settings = settings;
    this.weight = job.weight;
    this.pos = 0; this.speed = 0; this.target = 0;
    this.lane = 2; this.laneAnim = 2;
    this.fuel = fuel;
    this.elapsed = 0;
    this.damageTruck = 0; this.damageCargo = 0;
    this.fines = 0; this.fuelCost = 0; this.crashes = 0;
    this.cars = [];
    this.rain = Math.random() < 0.25;
    this.night = Math.random() < 0.3;
    this.done = false;
    this.crashCool = 0; this.refuelling = 0; this.hornCool = 0;
    this.throttle = 0; this.autobraking = false; this.gear = 0;
    this.lastLimit = null; this.towed = false;
    this.outside = false; this.walkX = -1; this.walkY = 0; this.passedCount = 0;
    // 2.23.0: every drive drives itself from where you are to where you are going.
    this.autoFuelled = new Set();
    this.buildRoad();
  }

  buildRoad() {
    const L = this.length;
    this.zones = []; this.roadworks = []; this.cameras = []; this.stations = [];
    this.lights = [];
    this.announced = new Set();
    this.passedCameras = new Set();
    if (this.job.school) return this.buildSchoolRoad(this.job.school.id);
    this.lights.push(this.makeLight(480));
    this.zones.push([0, 700, 50, "town"]);
    let cursor = 700;
    while (cursor < L - 1200) {
      const end = Math.min(cursor + rand(1200, 2600), L - 900);
      this.zones.push([cursor, end, 90, "highway"]);
      if (Math.random() < 0.45 && end - cursor > 1500) {
        const rs = cursor + rand(500, end - cursor - 900);
        this.roadworks.push([rs, rs + rand(350, 600)]);
      }
      if (Math.random() < 0.5) this.cameras.push(cursor + rand(300, end - cursor - 100));
      cursor = end;
      if (cursor < L - 1800 && Math.random() < 0.35) {
        this.zones.push([cursor, cursor + 600, 60, "village"]);
        this.lights.push(this.makeLight(cursor + 220));
        this.cameras.push(cursor + 420);
        cursor += 600;
      }
    }
    this.zones.push([cursor, L + 2000, 50, "town"]);
    this.lights.push(this.makeLight(Math.max(cursor + 120, L - 420)));
    this.cameras.push(cursor + 250);
    let p = rand(1500, 2500);
    while (p < L - 1000) { this.stations.push(p); p += rand(3000, 4500); }
    if (!this.stations.length && L > 2500) this.stations.push(L / 2);
    this.cameras.sort((a, b) => a - b);
  }

  buildSchoolRoad(id) {
    const L = this.length;
    this.rain = false; this.night = false;
    const end = m => [L - m, L + 2000, 50, "school yard"];
    if (id === "l1") {
      this.zones = [[0, 450, 50, "school yard"], [450, L - 400, 70, "practice track"], end(400)];
    } else if (id === "l2") {
      this.zones = [[0, 500, 50, "town"], [500, L - 500, 80, "highway"], end(500)];
    } else if (id === "l3") {
      this.zones = [[0, 500, 50, "town"], [500, L - 600, 80, "highway"], end(600)];
      this.roadworks = [[1100, 1550]];
      this.cameras = [850, L - 350];
      this.stations = [1950];
      this.lights = [this.makeLight(420, "red"), this.makeLight(L - 450)];
    } else {
      this.zones = [[0, 600, 50, "town"], [600, 2100, 90, "highway"], [2100, 2700, 60, "village"],
                    [2700, L - 600, 90, "highway"], end(600)];
      this.roadworks = [[1300, 1750]];
      this.cameras = [950, 2400, L - 350];
      this.stations = [3000];
      this.lights = [this.makeLight(480, "red"), this.makeLight(2320), this.makeLight(L - 450)];
    }
  }

  makeLight(pos, state) {
    return { pos, state: state || pick(["red", "green"]), timer: rand(8, 13),
             stoppedFor: 0, warned: false, done: false };
  }

  limitAt(pos) {
    let limit = 90;
    for (const [s, e, lim] of this.zones) if (s <= pos && pos < e) limit = lim;
    for (const [s, e] of this.roadworks) if (s <= pos && pos < e) limit = Math.min(limit, 60);
    return limit;
  }

  zoneLabel(pos) {
    for (const [s, e, , lab] of this.zones) if (s <= pos && pos < e) return lab;
    return "highway";
  }

  laneClosed(lane, pos) {
    return lane === 0 && this.roadworks.some(([s, e]) => s - 10 <= pos && pos <= e);
  }

  upcoming() {
    const out = [], p = this.pos;
    for (const [s, , lim, lab] of this.zones) if (s > p) out.push([s - p, "zone", `Speed limit ${lim}, entering ${lab}`]);
    for (const [s, e] of this.roadworks) {
      if (s > p) out.push([s - p, "works", "Roadworks, left lane closed, speed limit 60"]);
      else if (s <= p && p < e) out.push([0, "worksend", `Roadworks end in ${Math.round(e - p)} metres`]);
    }
    for (const c of this.cameras) if (c > p) out.push([c - p, "camera", "Speed camera"]);
    for (const lt of this.lights) if (!lt.done && lt.pos > p) out.push([lt.pos - p, "light", `Traffic light, ${lt.state}`]);
    for (const st of this.stations) if (st > p - 30) out.push([Math.max(0, st - p), "fuel", "Fuel station on the right"]);
    out.push([this.length - p, "depot", `Depot at ${this.job.to}`]);
    out.sort((a, b) => a[0] - b[0]);
    return out;
  }

  spawnTraffic() {
    if (this.job.school && this.job.school.id === "l1") return;
    const density = [4, 7, 11][(this.settings.traffic || 2) - 1];
    const ahead = this.cars.filter(c => c.pos > this.pos + 60);
    if (ahead.length >= density || Math.random() >= 0.08) return;
    const lane = Math.floor(Math.random() * LANES);
    const pos = this.pos + rand(300, 520);
    if (this.laneClosed(lane, pos) || pos > this.length - 150) return;
    if (this.cars.some(c => c.lane === lane && Math.abs(c.pos - pos) < 40)) return;
    const r = Math.random() * 10;
    const kind = r < 6 ? "car" : r < 8 ? "van" : "lorry";
    let base = [95, 82, 70][lane] + rand(-10, 8);
    if (kind === "lorry") base = Math.min(base, 78);
    const car = new Car(lane, pos, base, kind);
    car.speed = Math.min(base, this.limitAt(pos) + 5);
    this.cars.push(car);
  }

  carAhead(lane, pos, exclude) {
    let best = null;
    for (const c of this.cars) {
      if (c === exclude || c.lane !== lane) continue;
      if (c.pos - c.length > pos && (!best || c.pos < best.pos)) best = c;
    }
    return best;
  }

  beside(lane) {
    if (lane < 0 || lane >= LANES) return null;
    for (const c of this.cars) {
      if (c.lane === lane && this.pos - this.TRUCK_LEN - 3 < c.pos && c.pos < this.pos + c.length + 3) return c;
    }
    return null;
  }

  gapAhead() {
    const c = this.carAhead(this.lane, this.pos);
    if (!c) return [null, null];
    return [c.pos - c.length - this.pos, c];
  }

  moveTraffic(dt) {
    for (const c of this.cars) {
      let want = Math.min(c.want, this.limitAt(c.pos) + 6);
      if (this.laneClosed(c.lane, c.pos + 80)) c.lane = 1;
      let front = this.carAhead(c.lane, c.pos, c);
      let gap = front ? front.pos - front.length - c.pos : null;
      let leadSpeed;
      if (this.lane === c.lane && this.pos - this.TRUCK_LEN > c.pos) {
        const pg = this.pos - this.TRUCK_LEN - c.pos;
        if (gap === null || pg < gap) { gap = pg; leadSpeed = this.speed; }
        else leadSpeed = front.speed;
      } else {
        leadSpeed = front ? front.speed : want;
      }
      if (gap !== null && gap < 45) want = Math.min(want, leadSpeed - (gap < 15 ? 8 : 0));
      if (this.lights.some(lt => (lt.state === "red" || lt.state === "yellow") && lt.pos - c.pos > 0 && lt.pos - c.pos < 45)) want = 0;
      if (c.speed < want) c.speed = Math.min(want, c.speed + 10 * dt);
      else c.speed = Math.max(Math.max(want, 0), c.speed - 25 * dt);
      c.pos += c.speed / 3.6 * dt;
    }
    this.cars = this.cars.filter(c => this.pos - 200 < c.pos && c.pos < this.pos + 700);
  }

  topSpeed() { return this.stats.top; }

  changeLane(d) {
    const nl = this.lane + d;
    if (nl < 0 || nl >= LANES) return [false, "No more lanes that way."];
    if (this.speed < 3) return [false, "Get moving before you change lanes."];
    if (this.laneClosed(nl, this.pos) || this.laneClosed(nl, this.pos + 40)) return [false, "That lane is closed for roadworks."];
    const c = this.beside(nl);
    if (c) return [false, `Blocked. A ${c.kind} is beside you in the ${SIDE_NAMES[nl]}.`];
    this.lane = nl;
    return [true, `Moved to the ${SIDE_NAMES[nl]}.`];
  }

  update(dt, events) {
    if (this.done) return;
    this.elapsed += dt;
    this.crashCool = Math.max(0, this.crashCool - dt);
    this.hornCool = Math.max(0, this.hornCool - dt);
    if (this.outside) {
      this.speed = 0; this.target = 0; this.throttle = 0; this.autobraking = false;
      this.moveTraffic(dt);
      return;
    }
    if (this.refuelling > 0) {
      this.refuelling -= dt;
      this.speed = 0;
      if (this.refuelling <= 0) events.push(["refuelled", null]);
      this.moveTraffic(dt);
      return;
    }
    this.autopilot(events);
    let target = Math.min(this.target, this.topSpeed());
    if (this.fuel <= 0) target = 0;
    // brake assist: the car always keeps a safe gap to the vehicle ahead
    const [gap, front] = this.gapAhead();
    let autobraking = false;
    if (front) {
      const closing = this.speed - front.speed;
      const stopDist = (this.speed / 3.6) ** 2 / (2 * 5.0) + 12;
      if (gap < 25 || (closing > 0 && gap < stopDist)) {
        if (target > front.speed - 3) { target = Math.max(0, front.speed - 3); autobraking = true; }
      }
    }
    const accel = this.stats.accel * (1 - 0.45 * this.weight);
    let brake = 18 * (this.rain ? 0.7 : 1);
    if (autobraking || this.target === 0) brake *= 1.6;
    if (this.speed < target) { this.speed = Math.min(target, this.speed + accel * dt); this.throttle = 1; }
    else { this.speed = Math.max(target, this.speed - brake * dt); this.throttle = 0; }
    this.autobraking = autobraking;

    const dist = this.speed / 3.6 * dt;
    this.pos += dist;
    const use = this.stats.lpk * (0.6 + 0.8 * this.weight) * (0.5 + 0.5 * this.throttle) * dist / 1000;
    const before = this.fuel;
    this.fuel = Math.max(0, this.fuel - use);
    if (before >= this.stats.tank * 0.15 && this.stats.tank * 0.15 > this.fuel) {
      events.push(["lowfuel", "Low fuel! Under 15 percent. The car will stop at the next fuel station."]);
    }
    const gear = Math.floor(this.speed / 22);
    if (gear !== this.gear) { if (gear > this.gear) events.push(["gear", null]); this.gear = gear; }
    this.laneAnim += (this.lane - this.laneAnim) * Math.min(1, dt * 6);

    this.moveTraffic(dt);
    this.spawnTraffic();
    this.updateLights(dt, events);
    this.checkCollisions(events);
    this.checkPassing(events);
    this.checkRoad(events);
  }

  // Metres needed to slow from v to `to` km/h with normal braking.
  stopDist(v, to = 0) {
    const b = 18 * (this.rain ? 0.7 : 1) / 3.6;
    return Math.max(0, ((v / 3.6) ** 2 - (to / 3.6) ** 2) / (2 * b));
  }

  // 2.23.0: the vehicle drives itself. It keeps to the right lane and the speed limit,
  // stops at red lights, follows traffic, pulls in for fuel when it needs it, and parks
  // at the destination. There is no manual driving any more.
  autopilot(events) {
    const p = this.pos, v = this.speed;
    const look = this.stopDist(v) + 40;
    let target = this.topSpeed();
    for (let d = 0; d <= look + 10; d += 10) target = Math.min(target, this.limitAt(p + d));
    if (this.lane !== 2 && v >= 3) this.changeLane(1);
    for (const lt of this.lights) {
      if (lt.done || lt.state === "green") continue;
      const d = lt.pos - p;
      if (d < -10) continue;      // already across
      if (lt.state === "yellow" && (d + 18) / Math.max(v / 3.6, 0.1) < lt.timer - 0.4) continue;   // 2.25.0: only go on yellow if clear before red
      if (d < this.stopDist(v) + 45) target = 0;
    }
    const tank = this.stats.tank || 100;
    const need = Math.max(0, this.length - p) / 1000 * this.stats.lpk * 1.5 + 2;
    if (this.fuel < tank * 0.6 || this.fuel < need) {
      for (const st of this.stations) {
        if (this.autoFuelled.has(st) || st - p < -40 || st - p > this.stopDist(v, 35) + 160) continue;
        target = Math.min(target, 35);
        if (this.canRefuel()[0]) {
          this.autoFuelled.add(st);
          target = 0;
          events.push(["auto_refuel", null]);
        }
        break;
      }
    }
    if (this.length - p < this.stopDist(v) + 45) target = 0;
    this.target = target;
  }

  updateLights(dt, events) {
    for (const lt of this.lights) {
      if (lt.done) continue;
      const d = lt.pos - this.pos;
      const near = d >= -15 && d <= 300;
      const waiting = d >= -8 && d <= 85 && this.speed < 2.5;
      const green = () => {
        lt.state = "green"; lt.timer = 12; lt.warned = false;
        if (near) events.push(["light_green", "The stop light turned green. Go ahead."]);
      };
      lt.timer -= dt;
      if (lt.state === "red" && waiting) {
        lt.stoppedFor += dt;
        if (lt.stoppedFor >= 2.8) { green(); continue; }
      }
      if (lt.timer <= 0) {
        if (lt.state === "green") {
          lt.state = "yellow"; lt.timer = 3;
          if (near) events.push(["light_warn", "Traffic light turns yellow!"]);
        } else if (lt.state === "yellow") {
          lt.state = "red"; lt.timer = 11; lt.stoppedFor = 0; lt.warned = false;
          if (near) events.push(["light_warn", "Traffic light is red. Stop before the line."]);
        } else if (!waiting) green();
      }
      if (lt.state === "red" && d >= 10 && d <= 95 && this.speed > 14 && !lt.warned) {
        lt.warned = true;
        events.push(["light_warn", "Red stop light ahead. Slowing to a stop."]);
      }
      if (d < -12) {
        lt.done = true;
        if (lt.state === "red") {
          this.fines += 150;
          events.push(["light_fine", "Red light violation! $150 fine."]);
        }
      }
    }
  }

  // Move into a free lane to pass. Returns [lane change, ok, message].
  passAhead() {
    if (this.speed < 5) return [0, false, "Get moving before trying to pass."];
    const [gap, front] = this.gapAhead();
    if (!front || gap > 120) return [0, false, "No slower vehicle ahead right now to pass."];
    for (const d of [-1, 1]) {
      const nl = this.lane + d;
      if (nl < 0 || nl >= LANES || this.laneClosed(nl, this.pos) || this.laneClosed(nl, this.pos + 40)) continue;
      if (this.beside(nl)) continue;
      this.lane = nl;
      this.target = Math.min(this.topSpeed(), Math.max(this.target, front.speed + 15));
      return [d, true, `Moving to the ${SIDE_NAMES[nl]} to pass the ${front.kind}.`];
    }
    return [0, false, "Passing lane is blocked right now. Slow down or wait."];
  }

  checkPassing(events) {
    for (const c of this.cars) {
      if (c.pos > this.pos - 4) c.seenAhead = true;
      else if (c.seenAhead && !c.passed && c.lane !== this.lane &&
               this.pos - this.TRUCK_LEN > c.pos && this.speed > c.speed + 3) {
        c.passed = true;
        this.passedCount += 1;
        const pan = c.lane > this.lane ? 0.65 : -0.65;
        if (this.speed > this.limitAt(this.pos) + 18) {
          events.push(["pass_reckless", `Reckless high-speed pass on the ${c.kind}! Police spotted you.`, pan]);
        } else {
          events.push(["passed", `Passed the ${c.kind}. Total passed ${this.passedCount}.`, pan]);
        }
      }
    }
  }

  // Walk around the parked vehicle. Returns [moved, pan, message].
  walk(dx, dy) {
    const nx = Math.max(-1, Math.min(1, this.walkX + dx)), ny = Math.max(-1, Math.min(2, this.walkY + dy));
    if (nx === this.walkX && ny === this.walkY) return [false, nx * 0.7, "Edge of the shoulder. Step back toward the vehicle."];
    this.walkX = nx; this.walkY = ny;
    const spots = [
      ["Front left corner by the tire and headlight.", "In front of the hood and grille.", "Front right corner by the passenger headlight."],
      ["Beside the driver door. Tap Get back in to climb in.", "Standing by the cab steps.", "Beside the passenger door and mirrors."],
      ["Left side beside the drive wheels.", "Between the cab and the load.", "Right side beside the fuel tank."],
      ["Left rear corner.", "Behind the rear doors and brake lights.", "Right rear corner."],
    ];
    return [true, nx * 0.7, spots[ny + 1][nx + 1]];
  }

  checkCollisions(events) {
    if (this.crashCool > 0) return;
    let hit = null;
    for (const c of this.cars) {
      if (c.lane === this.lane && c.pos - c.length <= this.pos && c.pos >= this.pos - this.TRUCK_LEN) { hit = c; break; }
    }
    const cone = this.lane === 0 && this.laneClosed(0, this.pos);
    if (!hit && !cone) return;
    const impact = Math.max(10, this.speed - (hit ? hit.speed : 0));
    this.damageTruck = Math.min(100, this.damageTruck + impact * 0.35);
    this.damageCargo = Math.min(100, this.damageCargo + impact * 0.3 * (this.job.fragile ? 2 : 1));
    this.crashes += 1;
    this.crashCool = 2;
    let what;
    if (hit) {
      hit.pos = this.pos + hit.length + 6;
      hit.speed = Math.max(hit.speed, this.speed * 0.6 + 10);
      what = `Crash! You hit a ${hit.kind}.`;
    } else {
      this.lane = 1;
      what = "Crash! You drove into the roadworks cones.";
    }
    this.speed = Math.max(0, this.speed * 0.35);
    this.target = Math.min(this.target, this.speed);
    events.push(["crash", `${what} Cargo damage now ${Math.round(this.damageCargo)} percent.`]);
  }

  checkRoad(events) {
    const p = this.pos;
    for (const [d, kind, text] of this.upcoming()) {
      if (d <= 0) continue;
      const where = Math.round((p + d) / 10);
      for (const mark of [600, 200]) {
        if (kind === "zone" && mark === 600) continue;
        const key = `${kind}|${text}|${where}`;
        if (d <= mark && !this.announced.has(key + "|" + mark)) {
          this.announced.add(key + "|600");
          this.announced.add(key + "|200");
          events.push(["ahead", `${text} in ${roundDist(d)}.`]);
        }
      }
    }
    const lim = this.limitAt(p);
    if (this.lastLimit !== lim) {
      if (this.lastLimit !== null) events.push(["limit", `Speed limit now ${lim}.`]);
      this.lastLimit = lim;
    }
    for (const cpos of this.cameras) {
      if (cpos <= p && !this.passedCameras.has(cpos)) {
        this.passedCameras.add(cpos);
        const limC = this.limitAt(cpos);
        if (this.speed > limC + 5) {
          const fine = Math.floor(100 + (this.speed - limC) * 15);
          this.fines += fine;
          events.push(["fine", `Flash! Speed camera caught you at ${Math.round(this.speed)} in a ${limC} zone. Fine ${money(fine)}.`]);
        } else {
          events.push(["camera_ok", "Passed the speed camera. Good driving."]);
        }
      }
    }
    for (const st of this.stations) {
      const key = "fuelhere|" + st;
      if (st - 120 <= p && p <= st + 30 && !this.announced.has(key)) {
        this.announced.add(key);
        events.push(["fuelhere", "Fuel station here."]);
      }
    }
    if (this.length - 150 <= p && p <= this.length + 25 && this.speed < 0.5) {
      this.done = true;
      events.push(["arrived", null]);
    } else if (p > this.length + 60) {
      this.pos = this.length - 450;
      this.elapsed += 60;
      this.cars = [];
      for (const k of [...this.announced]) if (k.startsWith("depot")) this.announced.delete(k);
      events.push(["missed", "You drove past the depot. You turned around, which cost one minute."]);
    }
    if (this.fuel <= 0 && this.speed < 0.5 && !this.towed) {
      this.towed = true;
      events.push(["empty", null]);
    }
  }

  canRefuel() {
    for (const st of this.stations) {
      if (st - 150 <= this.pos && this.pos <= st + 40) {
        if (this.lane !== 2) return [false, "Move into the right lane to reach the fuel station."];
        if (this.speed > 40) return [false, "Too fast to pull in. Slow to 40 or less."];
        return [true, ""];
      }
    }
    return [false, "There is no fuel station here."];
  }
}

if (typeof module !== "undefined") {
  module.exports = { CITIES, CARGO, TRUCKS, UPGRADES, Trip, makeJobs, newSave, cityDistance, money, roundDist, fmtTime };
}
