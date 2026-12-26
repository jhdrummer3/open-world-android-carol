/*
 * Open World 2.37.0: the Bowling Alley. Bowl ten frames alone or against a friend, play pinball and laser tag,
 * sing karaoke, and eat at the snack bar. The rules match bowling.py in the Linux game; the lists come from
 * goals_data.js (tools/export_goals.py).
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const bwTri = rng => (rng() + rng() + rng() - 1.5) / 1.5;

// Throw a ball at the standing pins. Returns [pins down, where it went, gutter].
function bwThrow(standing, aimX, power, skill, rng, firstBall) {
  const [, wander, action] = BW_POWERS[power];
  const spread = Math.max(0.15, 0.85 - skill * 0.0065) * wander;
  const x = aimX + bwTri(rng) * spread;
  if (Math.abs(x) > BW_GUTTER_X) return [[], x, true];
  const down = standing.filter(p => Math.abs(BW_PIN_X[p] - x) <= BW_BALL_REACH);
  if (!down.length) return [[], x, false];
  const pocket = firstBall && standing.length === 10 ? Math.max(0, 1 - Math.abs(x - 0.25) / 0.5) : 0;
  const chance = 0.22 + action + 0.38 * pocket + skill * 0.002;
  const fallen = [...down];
  for (let i = 0; i < fallen.length; i++) {
    const f = fallen[i];
    for (const q of standing) {
      if (fallen.includes(q)) continue;
      const dx = Math.abs(BW_PIN_X[q] - BW_PIN_X[f]), drow = BW_PIN_ROW[q] - BW_PIN_ROW[f];
      let p;
      if (drow === 1 && dx <= 0.5) p = chance;
      else if (drow === 0 && dx <= 1.0) p = chance * 0.45;
      else if (drow === 2 && dx <= 0.0001) p = chance * 0.35;
      else continue;
      if (rng() < Math.min(0.97, p)) fallen.push(q);
    }
  }
  return [fallen.sort((a, b) => a - b), x, false];
}
function bwPinWords(pins) {
  pins = [...pins].sort((a, b) => a - b);
  if (!pins.length) return "no pins";
  if (pins.length === 1) return `the ${pins[0]} pin`;
  return "the " + pins.slice(0, -1).join(", ") + ` and ${pins[pins.length - 1]} pins`;
}
function bwIsSplit(standing) {
  if (standing.includes(1) || standing.length < 2) return false;
  const xs = [...new Set(standing.map(p => BW_PIN_X[p]))].sort((a, b) => a - b);
  return xs.some((x, i) => i && x - xs[i - 1] > 0.6);
}
function bwBestAim(standing, firstBall) {
  if ((firstBall && standing.length === 10) || !standing.length) return BW_POCKET;
  const mid = standing.reduce((s, p) => s + BW_PIN_X[p], 0) / standing.length;
  let best = 0;
  BW_AIMS.forEach((a, i) => { if (Math.abs(a[1] - mid) < Math.abs(BW_AIMS[best][1] - mid)) best = i; });
  return best;
}

// ---- scoring
function bwFrameScores(frames) {
  const rolls = frames.flat(), out = [];
  let total = 0, i = 0;
  for (let n = 0; n < frames.length; n++) {
    const f = frames[n];
    if (n === 9) {
      if (f.length === 3 || (f.length === 2 && f[0] + f[1] < 10)) { total += f.reduce((a, b) => a + b, 0); out.push(total); } else out.push(null);
      break;
    }
    if (!f.length) break;
    if (f[0] === 10) {
      const bonus = rolls.slice(i + 1, i + 3);
      if (bonus.length < 2) out.push(null); else { total += 10 + bonus[0] + bonus[1]; out.push(total); }
      i += 1;
    } else if (f.length === 2) {
      if (f[0] + f[1] === 10) {
        const bonus = rolls.slice(i + 2, i + 3);
        if (!bonus.length) out.push(null); else { total += 10 + bonus[0]; out.push(total); }
      } else { total += f[0] + f[1]; out.push(total); }
      i += 2;
    } else { out.push(null); break; }
  }
  return out;
}
function bwTotal(frames) { const d = bwFrameScores(frames).filter(s => s !== null); return d.length ? d[d.length - 1] : 0; }
function bwFrameText(f, tenth = false) {
  return f.map((r, i) => {
    const prev = i ? f[i - 1] : null;
    if (r === 10 && (i === 0 || (tenth && (prev === 10 || (i === 2 && f[0] + f[1] === 10))))) return "strike";
    if (i && prev !== null && prev !== 10 && prev + r === 10 && !(tenth && i === 2 && f[0] + f[1] === 10)) return "spare";
    return r === 0 ? "gutter" : String(r);
  }).join(", ");
}
function bwFrameDone(frames) {
  const n = frames.length - 1, f = frames[n];
  if (n < 9) return (f.length && f[0] === 10) || f.length === 2;
  if (f.length === 3) return true;
  return f.length === 2 && f[0] + f[1] < 10;
}
function bwNewRack(frames) {
  const f = frames[frames.length - 1];
  if (frames.length < 10) return false;
  if (f.length === 1 && f[0] === 10) return true;
  return f.length === 2 && ((f[1] === 10 && f[0] === 10) || (f[0] !== 10 && f[0] + f[1] === 10));
}

// ---- save data
function bwEnsure(d) {
  const b = d.bowling = d.bowling || {};
  const defs = { games: 0, best: 0, strikes: 0, spares: 0, skill: 10, own_shoes: false, own_ball: false, wins: 0, game: null,
                 pinball_best: 0, pinball_games: 0, laser_best: 0, laser_games: 0, laser_wins: 0, songs: 0, snacks: 0,
                 pinball: null, laser: null };
  for (const [k, v] of Object.entries(defs)) if (b[k] === undefined) b[k] = v;
  return b;
}
const bwSkill = b => Math.min(100, b.skill + (b.own_ball ? BW_OWN_BALL_SKILL : 0));
function bwRivals(d) {
  const names = BW_RIVALS.map(r => r[0]);
  const out = (d.friends || []).filter(f => !names.includes(f)).map(f => [f, 40 + ([...f].reduce((s, c) => s + c.charCodeAt(0), 0) % 41)]);
  return out.concat(BW_RIVALS);
}
function bwSummary(d) {
  const b = bwEnsure(d);
  return `Games bowled: ${b.games}. Best game: ${b.best}. Strikes: ${b.strikes}. Spares: ${b.spares}. ` +
    `Wins against friends: ${b.wins}. Your bowling skill: ${b.skill} of 100. ` +
    `${b.own_shoes ? "You own your shoes. " : ""}${b.own_ball ? "You bowl with your own ball. " : ""}`;
}

// ---- a game
function bwStartGame(d, rival) {
  const b = bwEnsure(d);
  if (b.game) return [false, "You are already bowling. Finish your game first, or tap Quit game."];
  const cost = BW_LANE_FEE + (b.own_shoes ? 0 : BW_SHOE_FEE);
  if ((d.money || 0) < cost) return [false, `A game costs $${cost}. You do not have enough cash.`];
  d.money -= cost;
  b.game = { frames: [[]], standing: [...BW_ALL_PINS], rival: rival ? rival[0] : null, rival_skill: rival ? rival[1] : 0,
             rival_frames: [[]], streak: 0 };
  const shoes = b.own_shoes ? "You put on your own bowling shoes." : `You rent a pair of shoes for $${BW_SHOE_FEE}.`;
  const vs = rival ? ` You are bowling against ${rival[0]}.` : " You are bowling by yourself.";
  return [true, `You pay $${BW_LANE_FEE} for lane 7. ${shoes}${vs} Frame 1. All ten pins are standing. ` +
    "Choose where to aim, the pocket is 4, then choose soft, medium or hard to roll."];
}
function bwBall(frames, standing, rng, skill, aim = null, power = 1) {
  const f = frames[frames.length - 1], first = standing.length === 10;
  if (aim === null) { aim = bwBestAim(standing, first); power = first ? 2 : 1; }
  const [down, , gutter] = bwThrow(standing, BW_AIMS[aim][1], power, skill, rng, first);
  for (const p of down) standing.splice(standing.indexOf(p), 1);
  f.push(down.length);
  return [down, gutter];
}
function bwRivalFrame(g, rng) {
  const frames = g.rival_frames;
  let standing = [...BW_ALL_PINS];
  for (;;) {
    bwBall(frames, standing, rng, g.rival_skill);
    if (bwFrameDone(frames)) break;
    if (bwNewRack(frames) || !standing.length) standing = [...BW_ALL_PINS];
  }
  const words = bwFrameText(frames[frames.length - 1], frames.length === 10);
  if (frames.length < 10) frames.push([]);
  return `${g.rival} bowls: ${words}. ${g.rival} has ${bwTotal(frames)}.`;
}
function bwRoll(d, aim, power, rng = Math.random) {
  const b = bwEnsure(d), g = b.game;
  if (!g) return [false, "Start a game first: tap Bowl a game.", {}];
  const frames = g.frames, standing = g.standing, n = frames.length;
  const first = standing.length === 10;
  const [down, gutter] = bwBall(frames, standing, rng, bwSkill(b), aim, power);
  const cnt = down.length, lines = [];
  let cheer = false;
  if (gutter) lines.push("Oh no, the ball rolls into the gutter.");
  if (cnt === 10 && first) {
    lines.push("Strike!");
    b.strikes += 1; g.streak += 1; cheer = true;
    if (g.streak === 3) lines.push("Three strikes in a row. That's a turkey!");
    else if (g.streak > 3) lines.push(`${g.streak} strikes in a row!`);
  } else if (!standing.length && !first) {
    lines.push("Spare!");
    b.spares += 1; g.streak = 0; cheer = true;
  } else {
    g.streak = 0;
    if (cnt === 0 && !gutter) lines.push("The ball slips past without touching a pin.");
    else if (cnt) lines.push(`${cnt} pin${cnt !== 1 ? "s" : ""} down.`);
  }
  const sound = cnt === 10 && first ? "strike" : (gutter || cnt === 0 ? "gutter" : (cnt >= 5 ? "many" : "few"));
  const info = { down: cnt, sound, cheer, over: false };
  if (bwFrameDone(frames)) {
    lines.push(`Frame ${n}: ${bwFrameText(frames[n - 1], n === 10)}.`);
    if (g.rival) lines.push(bwRivalFrame(g, rng));
    if (n === 10) return [true, lines.concat([bwFinish(d, b, g)]).join(" "), Object.assign(info, { over: true })];
    frames.push([]);
    g.standing = [...BW_ALL_PINS];
    lines.push(`Your score: ${bwTotal(frames)}. Frame ${n + 1}. All ten pins are standing. Aim for the pocket, 4.`);
  } else if (bwNewRack(frames) || !standing.length) {
    g.standing = [...BW_ALL_PINS];
    lines.push("Bonus ball! A fresh rack of ten pins.");
  } else {
    const a = bwBestAim(standing, false);
    lines.push(`Pins left: ${bwPinWords(standing)}.${bwIsSplit(standing) ? " That's a split." : ""} For the spare, aim ${a + 1}: ${BW_AIMS[a][0].toLowerCase()}.`);
  }
  return [true, lines.join(" "), info];
}
function bwFinish(d, b, g) {
  const score = bwTotal(g.frames);
  b.games += 1;
  const best = score > b.best;
  b.best = Math.max(b.best, score);
  b.skill = Math.min(100, b.skill + (score >= 150 ? 3 : 2));
  b.game = null;
  const words = [`Game over. Your final score is ${score}.`];
  if (best) words.push("That's your best game ever!");
  if (score === 300) {
    d.money += BW_PERFECT_PRIZE;
    words.push(`A perfect game! Twelve strikes in a row. The alley gives you $${BW_PERFECT_PRIZE.toLocaleString("en-US")} and your name goes on the wall.`);
  } else if (score >= BW_HIGH_GAME) {
    d.money += BW_HIGH_GAME_PRIZE;
    words.push(`Over ${BW_HIGH_GAME}! The alley pays you a $${BW_HIGH_GAME_PRIZE} high game prize.`);
  }
  if (g.rival) {
    const theirs = bwTotal(g.rival_frames);
    if (score > theirs) {
      b.wins += 1; d.money += BW_WIN_PRIZE;
      words.push(`You beat ${g.rival}, ${score} to ${theirs}! ${g.rival} buys the next round: $${BW_WIN_PRIZE}.`);
    } else if (score < theirs) words.push(`${g.rival} wins this time, ${theirs} to ${score}. Ask for a rematch!`);
    else words.push(`A tie with ${g.rival}, ${score} to ${score}!`);
  }
  return words.join(" ");
}
function bwStatus(d) {
  const g = bwEnsure(d).game;
  if (!g) return "No game running. Choose who to bowl against and tap Bowl a game.";
  const f = g.frames, st = g.standing;
  let t = `Frame ${f.length}, ball ${f[f.length - 1].length + 1}. Score ${bwTotal(f)}.`;
  t += st.length === 10 ? " All ten pins are standing." : ` Pins left: ${bwPinWords(st)}.`;
  if (g.rival) t += ` ${g.rival} has ${bwTotal(g.rival_frames)}.`;
  return t;
}
function bwScoreRows(d) {
  const g = bwEnsure(d).game;
  if (!g) return [];
  const sc = bwFrameScores(g.frames);
  return g.frames.map((f, i) => f.length ? `Frame ${i + 1}: ${bwFrameText(f, i === 9)}. ` +
    (sc[i] !== null && sc[i] !== undefined ? `Total ${sc[i]}.` : "Waiting for bonus balls.") : null).filter(Boolean);
}
function bwShop(d, what) {
  const b = bwEnsure(d);
  if (what === "shoes") {
    if (b.own_shoes) return [false, "You already own bowling shoes."];
    if (d.money < BW_OWN_SHOES_PRICE) return [false, `Bowling shoes cost $${BW_OWN_SHOES_PRICE}. You do not have enough cash.`];
    d.money -= BW_OWN_SHOES_PRICE; b.own_shoes = true;
    return [true, `You buy your own bowling shoes for $${BW_OWN_SHOES_PRICE}. No more rental shoes!`];
  }
  if (b.own_ball) return [false, "You already have your own ball."];
  if (d.money < BW_OWN_BALL_PRICE) return [false, `A ball drilled for your hand costs $${BW_OWN_BALL_PRICE}. You do not have enough cash.`];
  d.money -= BW_OWN_BALL_PRICE; b.own_ball = true;
  return [true, `The pro shop drills a shiny ball to fit your hand for $${BW_OWN_BALL_PRICE}. It goes where you aim more often.`];
}

// ---- pinball
function bwStartPinball(d, rng = Math.random) {
  const b = bwEnsure(d);
  if (b.pinball) return [false, "You are already playing pinball."];
  if (b.laser) return [false, "Finish your laser tag game first."];
  if (d.money < BW_PINBALL_PRICE) return [false, `Pinball costs $${BW_PINBALL_PRICE}. You do not have enough cash.`];
  d.money -= BW_PINBALL_PRICE;
  const side = Math.floor(rng() * 3);
  b.pinball = { ball: 1, score: 0, side, flips: 0 };
  return [true, `You drop in a dollar and pull the plunger. Ball 1 of 3. ${BW_PINBALL_SIDES[side][1]}`];
}
function bwFlip(d, choice, rng = Math.random) {
  const b = bwEnsure(d), p = b.pinball;
  if (!p) return [false, "Start a pinball game first.", {}];
  const right = choice === p.side;
  const slip = rng() < BW_PINBALL_SLIP + Math.min(0.2, p.flips * 0.01);
  if (right && !slip) {
    const pts = (1 + Math.floor(rng() * 5)) * 1000 * (1 + Math.floor(p.flips / 5));
    p.score += pts; p.flips += 1;
    p.side = Math.floor(rng() * 3);
    const shot = BW_PINBALL_SHOTS[Math.floor(rng() * BW_PINBALL_SHOTS.length)];
    return [true, `${shot}. ${pts.toLocaleString("en-US")} points. Score ${p.score.toLocaleString("en-US")}. ${BW_PINBALL_SIDES[p.side][1]}`, { hit: true }];
  }
  const why = right ? "The ball slips right between the flippers." : "Wrong flipper! The ball drains.";
  p.ball += 1; p.flips = 0;
  if (p.ball > 3) {
    const score = p.score;
    b.pinball = null; b.pinball_games += 1;
    const best = score > b.pinball_best;
    b.pinball_best = Math.max(b.pinball_best, score);
    let msg = `${why} Game over. Final score ${score.toLocaleString("en-US")}.` + (best ? " A new high score!" : "");
    const replay = score >= BW_PINBALL_REPLAY;
    if (replay) { d.money += BW_PINBALL_PRICE; msg += " Knock! You won a free game."; }
    return [true, msg, { drain: true, over: true, replay }];
  }
  p.side = Math.floor(rng() * 3);
  return [true, `${why} Ball ${p.ball} of 3. ${BW_PINBALL_SIDES[p.side][1]}`, { drain: true }];
}

// ---- laser tag
function bwStartLaser(d, rng = Math.random) {
  const b = bwEnsure(d);
  if (b.laser) return [false, "You are already in the laser tag arena."];
  if (b.pinball) return [false, "Finish your pinball game first."];
  if (d.money < BW_LASER_PRICE) return [false, `Laser tag costs $${BW_LASER_PRICE}. You do not have enough cash.`];
  d.money -= BW_LASER_PRICE;
  const spot = Math.floor(rng() * 3);
  b.laser = { round: 1, tags: 0, hits: 0, spot };
  return [true, `You pay $${BW_LASER_PRICE}, strap on a glowing vest and grab a blaster. The lights go down and the fog rolls in. ` +
    `Round 1 of ${BW_LASER_ROUNDS}. ${BW_LASER_SPOTS[spot][1]}`];
}
function bwFire(d, choice, rng = Math.random) {
  const b = bwEnsure(d), lz = b.laser;
  if (!lz) return [false, "Start a laser tag game first.", {}];
  const info = {};
  let msg;
  if (choice === lz.spot) { lz.tags += 1; msg = "Zap! You tag them. Their vest buzzes."; info.tag = true; } else {
    msg = "You miss!";
    if (rng() < 0.4) { lz.hits += 1; msg += " Zap, they tag you back. Your vest flashes."; info.hit = true; }
  }
  lz.round += 1;
  if (lz.round > BW_LASER_ROUNDS) {
    const tags = lz.tags, won = tags >= BW_LASER_WIN;
    b.laser = null; b.laser_games += 1; b.laser_best = Math.max(b.laser_best, tags);
    msg += ` The lights come up. You made ${tags} tags and got tagged ${lz.hits} times.`;
    if (won) { b.laser_wins += 1; d.money += BW_LASER_PRIZE; msg += ` Your team wins! The prize is $${BW_LASER_PRIZE}.`; } else msg += " The other team wins this time.";
    return [true, msg, Object.assign(info, { over: true, won })];
  }
  lz.spot = Math.floor(rng() * 3);
  return [true, `${msg} Round ${lz.round} of ${BW_LASER_ROUNDS}. ${BW_LASER_SPOTS[lz.spot][1]}`, info];
}

// ---- karaoke and the snack bar
function bwFinishKaraoke(d, i, rng = Math.random) {
  const b = bwEnsure(d);
  b.songs += 1;
  const stars = 3 + Math.floor(rng() * 3), tip = stars === 5 ? 5 * stars : 0;
  d.money += tip;
  return `The karaoke screen gives you ${stars} stars out of 5 for ${BW_SONGS[i][0]}.` + (tip ? ` A perfect score! The crowd tips you $${tip}.` : "");
}
function bwBuySnack(d, i, day) {
  const s = BW_SNACKS[i];
  if (!s) return [false, "Choose something from the snack bar first.", null];
  const [name, price, fill, sound] = s;
  if (d.money < price) return [false, `${name} costs $${price.toFixed(2)}. You do not have enough cash.`, null];
  d.money = Math.round((d.money - price) * 100) / 100;
  bwEnsure(d).snacks += 1;
  day.hunger = Math.min(100, (day.hunger === undefined ? 50 : day.hunger) + fill);
  return [true, `You buy ${name.toLowerCase()} for $${price.toFixed(2)}. Yum!`, sound];
}

// ---- the Bowling Alley screen
const BW_SOUNDS = { strike: "bowl_strike", many: "bowl_hit_many", few: "bowl_hit_few", gutter: "bowl_gutter" };
let bwAim = BW_POCKET, bwRival = 0, bwSong = 0, bwBusy = false;
const bwPan = x => Math.max(-1, Math.min(1, x));
function bwPlayRoll(power) {
  if (bwBusy) return no("The ball is still rolling.");
  if (!bwEnsure(data).game) return no("Start a game first: tap Bowl a game.");
  const aim = bwAim, [ok, msg, info] = bwRoll(data, aim, power);
  if (!ok) return no(msg);
  bwBusy = true;
  save();
  sfx(BW_SOUNDS[info.sound], 0, bwPan(BW_AIMS[aim][1] / 2));
  if (info.cheer) sfx("bowl_cheer", (window.BW_ROLL_MS === undefined ? 2300 : window.BW_ROLL_MS) + 700);
  say(`You roll the ball ${BW_POWERS[power][0].toLowerCase()}ly toward ${BW_AIMS[aim][0].toLowerCase()}.`, false);
  setTimeout(() => {
    bwBusy = false;
    if (info.over && typeof goalsTrack === "function") goalsTrack("bowl");
    const g = bwEnsure(data).game;
    if (g) bwAim = bwBestAim(g.standing, g.standing.length === 10);
    done(msg);
  }, snd() ? (window.BW_ROLL_MS === undefined ? 2300 : window.BW_ROLL_MS) : 50);
  return true;
}
function bwLaserCue() {
  const lz = bwEnsure(data).laser;
  if (!lz) return;
  const pan = [-0.9, 0, 0.9][lz.spot];
  sfx("footstep_3", 400, pan); sfx("footstep_4", 800, pan);
}
function refreshBowling() {
  if (!$("bw-lane")) return;
  const b = bwEnsure(data), rivals = bwRivals(data);
  bwRival = Math.min(bwRival, rivals.length);
  setText("bw-info", "Twelve lanes, a pinball machine, a laser tag arena, karaoke on the little stage and a snack bar. " + bwSummary(data) +
    `Pinball high score: ${b.pinball_best.toLocaleString("en-US")}. Laser tag best: ${b.laser_best} tags. Cash: ${money(data.money)}.`);
  setText("bw-status", bwStatus(data) + ` Aiming at ${bwAim + 1}.`);
  const who = bwRival ? rivals[bwRival - 1][0] : "By myself";
  syncButtons($("bw-lane"), [
    ["rival", `Bowl against: ${who}. Tap to change`, () => { bwRival = (bwRival + 1) % (rivals.length + 1); refreshAll(); say(bwRival ? rivals[bwRival - 1][0] : "By myself"); }],
    ["start", `Bowl a game ($${BW_LANE_FEE})`, () => {
      const [ok, msg] = bwStartGame(data, bwRival ? rivals[bwRival - 1] : null);
      if (ok) { bwAim = BW_POCKET; bwBusy = false; sfx("register_beep"); }
      return ok ? done(msg) : no(msg);
    }],
    ["quit", "Quit game", () => { if (!b.game) return no("You are not bowling right now."); b.game = null; return done("You stop bowling and return your shoes. No refunds for the lane."); }],
    ["score", "Hear the score", () => say(bwStatus(data))],
  ]);
  syncButtons($("bw-aim"), BW_AIMS.map((a, i) => [`a${i}`, `${i + 1}: ${a[0]}${i === bwAim ? ", chosen" : ""}`,
    () => { bwAim = i; sfx("menu_click", 0, bwPan(a[1] / 1.5)); refreshAll(); say(`Aim ${i + 1}: ${a[0]}.`); }]));
  syncButtons($("bw-roll"), BW_POWERS.map((p, i) => [`r${i}`, `${p[0]} roll`, () => bwPlayRoll(i)]));
  gsFillList("bw-sheet", bwScoreRows(data).length ? bwScoreRows(data) : ["No game yet."]);
  syncButtons($("bw-shop"), [
    ["shoes", `Buy bowling shoes ($${BW_OWN_SHOES_PRICE})`, () => { const [ok, msg] = bwShop(data, "shoes"); if (ok) sfx("shopping_bag"); return ok ? done(msg) : no(msg); }],
    ["ball", `Buy your own ball ($${BW_OWN_BALL_PRICE})`, () => { const [ok, msg] = bwShop(data, "ball"); if (ok) sfx("shopping_bag"); return ok ? done(msg) : no(msg); }],
  ]);
  syncButtons($("bw-pinball"), [
    ["play", `Play pinball ($${BW_PINBALL_PRICE})`, () => {
      const [ok, msg] = bwStartPinball(data);
      if (ok) { sfx("arcade_coin"); if (snd()) Sfx.scene("room", "pinball_play", 0.3, true); }
      return ok ? done(msg) : no(msg);
    }],
    ...["Left flipper", "Right flipper", "Both flippers"].map((w, i) => [`f${i}`, w, () => {
      const [ok, msg, info] = bwFlip(data, i);
      if (!ok) return no(msg);
      sfx(info.hit ? "arcade_hit" : "arcade_miss", 0, [-0.6, 0.6, 0][i]);
      if (info.replay) sfx("pinball_freegame", 500);
      if (info.over && snd()) Sfx.scene("room", "page_bowling", 0.26, true);
      return done(msg);
    }]),
  ]);
  syncButtons($("bw-laser"), [
    ["play", `Play laser tag ($${BW_LASER_PRICE})`, () => { const [ok, msg] = bwStartLaser(data); if (ok) bwLaserCue(); return ok ? done(msg) : no(msg); }],
    ...["Fire left", "Fire ahead", "Fire right"].map((w, i) => [`z${i}`, w, () => {
      const [ok, msg, info] = bwFire(data, i);
      if (!ok) return no(msg);
      const pan = [-0.8, 0, 0.8][i];
      sfx("laser_blast", 0, pan);
      if (info.tag) sfx("arcade_hit", 350, pan);
      if (info.hit) sfx("laser_blast_2", 450);
      if (info.won) sfx("fanfare", 900);
      done(msg);
      bwLaserCue();
      return true;
    }]),
  ]);
  syncButtons($("bw-karaoke"), [
    ["song", `Song: ${BW_SONGS[bwSong][0]} (${BW_SONGS[bwSong][1]}). Tap to change`, () => { bwSong = (bwSong + 1) % BW_SONGS.length; refreshAll(); say(BW_SONGS[bwSong][0]); }],
    ["sing", `Sing karaoke ($${BW_KARAOKE_PRICE})`, () => {
      if (task) return no("Finish what you are doing first, or tap Stop.");
      if (data.money < BW_KARAOKE_PRICE) return no(`A karaoke song costs $${BW_KARAOKE_PRICE}. You do not have enough cash.`);
      data.money -= BW_KARAOKE_PRICE;
      const i = bwSong, name = BW_SONGS[i][0];
      sfx("bar_crowd");
      save();
      startTask("bowling", `Karaoke: ${name}`, BW_KARAOKE_STEPS[i], () => bwFinishKaraoke(data, i),
        `You pay $${BW_KARAOKE_PRICE} and the DJ calls your name. Your song is ${name}.`);
      return true;
    }],
  ]);
  syncButtons($("bw-snacks"), BW_SNACKS.map((s, i) => [`s${i}`, `${s[0]}, $${s[1].toFixed(2)}`, () => {
    const [ok, msg, sound] = bwBuySnack(data, i, daily());
    if (ok && sound) sfx(sound);
    return ok ? done(msg) : no(msg);
  }]));
}
load = (orig => function () { const d = orig(); if (d) bwEnsure(d); return d; })(load);
refreshAll = (orig => function () { orig(); if (data) refreshBowling(); })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.bowling = ["page_bowling", 0.26];
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.bowling = "funky_chunk";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.bowling = "bowl_strike";
