/*
 * Open World 2.33.0: daily goals, missions, the achievement board, story lines (follow one or write
 * your own) and Sona AI food delivery. The rules match goals_story.py in the Linux game; the lists come
 * from goals_data.js (tools/export_goals.py).
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";

const GS_EVENT_IDS = GS_EVENTS.map(e => e[0]);
const GS_EVENT_BY_ID = Object.fromEntries(GS_EVENTS.map(e => [e[0], e]));
const GS_MISSION_BY_ID = Object.fromEntries(GS_MISSIONS.map(m => [m.id, m]));
const GS_STORY_BY_ID = Object.fromEntries(GS_STORIES.map(s => [s.id, s]));
const GS_COURIER_BY_ID = Object.fromEntries(GS_AI_COURIERS.map(c => [c.id, c]));
const gsNum = n => Math.round(n).toLocaleString("en-US");
const gsCount = (ev, n) => `${n} ${n === 1 ? GS_EVENT_BY_ID[ev][2] : GS_EVENT_BY_ID[ev][3]}`;

function gsSeed(text) {
  let s = 0;
  for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  return s;
}
function gsDailyPicks(day) {
  let s = gsSeed(day) || 1;
  const left = GS_DAILY_POOL.map((_x, i) => i), picks = [], used = new Set();
  while (picks.length < GS_DAILY_COUNT && left.length) {
    s = (s * 48271) % 2147483647;
    const idx = left.splice(s % left.length, 1)[0];
    if (!used.has(GS_DAILY_POOL[idx][0])) { used.add(GS_DAILY_POOL[idx][0]); picks.push(idx); }
  }
  return picks;
}

// 2.36.0: the same picking as gsDailyPicks, for daily missions and daily achievements (goals_story._pick_from).
function gsPickFrom(day, salt, size, count, kindOf) {
  let s = gsSeed(salt + day) || 1;
  for (let i = 0; i < 7; i++) s = (s * 48271 + 11) % 2147483647;
  const left = [...Array(size).keys()], picks = [], used = new Set();
  while (picks.length < count && left.length) {
    s = (s * 48271) % 2147483647;
    const idx = left.splice(s % left.length, 1)[0];
    if (!used.has(kindOf(idx))) { used.add(kindOf(idx)); picks.push(idx); }
  }
  return picks;
}
const gsMissionPicks = day => gsPickFrom(day, GS_DAILY_MISSION_SALT, GS_DAILY_MISSION_POOL.length, GS_DAILY_MISSION_COUNT, i => i);
const gsAchPicks = day => gsPickFrom(day, GS_DAILY_ACH_SALT, GS_DAILY_ACH_POOL.length, GS_DAILY_ACH_COUNT, i => GS_DAILY_ACH_POOL[i][4] || GS_DAILY_ACH_POOL[i][3]);

function gsEnsure(d) {
  const g = d.goals = d.goals || {};
  g.counts = g.counts || {};
  for (const e of GS_EVENT_IDS) g.counts[e] = g.counts[e] || 0;
  g.unlocked = g.unlocked || {};
  g.daily = g.daily || {};
  if (g.mission === undefined) g.mission = null;
  g.missions_done = g.missions_done || [];
  if (g.story === undefined) g.story = null;
  g.stories_done = g.stories_done || [];
  g.my_stories = g.my_stories || [];
  g.ai = Object.assign({ auto: false, orders: 0, last: "" }, g.ai || {});
  g.earned = g.earned || 0;
  // 2.36.0: Daily Missions, Daily Achievements, and totals with the daily goal streak
  g.dmissions = g.dmissions || {};
  g.dach = g.dach || {};
  g.dstats = Object.assign({ goal_days: 0, goal_streak: 0, best_goal_streak: 0, last_goal_day: "", missions: 0,
                             mission_days: 0, badges: 0, badge_days: 0 }, g.dstats || {});
  g.dstats.history = g.dstats.history || [];
  // 2.38.0: Must Do Today
  g.musts = g.musts || {};
  g.dstats = Object.assign({ must_days: 0, must_streak: 0, best_must_streak: 0, last_must_day: "" }, g.dstats);
  return g;
}
load = (orig => function () { const d = orig(); if (d) gsEnsure(d); return d; })(load);

function gsPay(d, g, amount) {
  if (!amount) return;
  d.money = Math.round(((d.money || 0) + amount) * 100) / 100;
  g.earned += amount;
}
function gsDaily(d, g, day) {
  day = day || todayStr();
  const dl = g.daily;
  if (dl.day !== day) {
    for (const k of Object.keys(dl)) delete dl[k];
    Object.assign(dl, { day, picks: gsDailyPicks(day), base: { ...g.counts }, done: new Array(GS_DAILY_COUNT).fill(false), bonus: false });
  }
  return dl;
}
function gsDailyRows(d) {
  const g = gsEnsure(d), dl = gsDaily(d, g);
  return dl.picks.map((idx, i) => {
    const [ev, n, text] = GS_DAILY_POOL[idx];
    const have = Math.min(n, g.counts[ev] - (dl.base[ev] || 0));
    return `${text}: ${dl.done[i] ? "done" : `${have} of ${n}`}. Reward $${gsNum(GS_DAILY_REWARD)}.`;
  });
}
// ---- 2.36.0: Daily Goals, Daily Missions and Daily Achievements
function gsDayList(g, key, day, picks, count) {
  const dl = g[key];
  if (dl.day !== day) {
    for (const k of Object.keys(dl)) delete dl[k];
    Object.assign(dl, { day, picks: picks(day), base: { ...g.counts }, done: new Array(count).fill(false), bonus: false });
  }
  return dl;
}
function gsRollDay(d, day) {
  const g = gsEnsure(d);
  day = day || todayStr();
  gsDaily(d, g, day);
  gsDayList(g, "dmissions", day, gsMissionPicks, GS_DAILY_MISSION_COUNT);
  gsDayList(g, "dach", day, gsAchPicks, GS_DAILY_ACH_COUNT);
  gsMusts(g, day);
  return g;
}
// ---- 2.38.0: Must Do Today, the same everyday things on the list every day
function gsMusts(g, day) {
  day = day || todayStr();
  const ml = g.musts;
  if (ml.day !== day || !Array.isArray(ml.done) || ml.done.length !== GS_MUST_COUNT) {
    for (const k of Object.keys(ml)) delete ml[k];
    Object.assign(ml, { day, base: { ...g.counts }, done: new Array(GS_MUST_COUNT).fill(false), bonus: false });
  }
  return ml;
}
const gsMustHave = (g, base, events) => events.reduce((t, e) => t + gsToday(g, base, e), 0);
function gsMustRows(d, day) {
  const g = gsRollDay(d, day), ml = g.musts;
  return GS_MUST_DO.map(([_id, text], i) => `${text}: ${ml.done[i] ? "done" : "not done yet"}. Reward $${gsNum(GS_MUST_REWARD)}.`);
}
function gsMustStreak(d, day) {
  const st = gsEnsure(d).dstats;
  day = day || todayStr();
  return [day, gsYesterday(day)].includes(st.last_must_day) ? st.must_streak : 0;
}
function gsMustInfo(d, day, now) {
  const g = gsRollDay(d, day), ml = g.musts, st = g.dstats;
  const done = ml.done.filter(Boolean).length, left = GS_MUST_COUNT - done, n = gsMustStreak(d, day);
  const head = `Must Do Today: ${done} of ${GS_MUST_COUNT} done` +
    (left ? `, ${left} still to do. ` : ". Everything is done for today, well done! ");
  return head + `These are the same everyday things each day. Each one pays $${gsNum(GS_MUST_REWARD)}, and doing all ` +
    `${GS_MUST_COUNT} pays a $${gsNum(GS_MUST_BONUS)} bonus. The list starts again in ${gsTimeLeft(now)}. ` +
    `Must Do streak: ${gsPlural(n, "day")} in a row with everything done (best ${st.best_must_streak}). ` +
    `Days with everything done: ${st.must_days}.`;
}
function gsMustLeftWords(d, day) {
  const g = gsRollDay(d, day), ml = g.musts;
  const left = GS_MUST_DO.filter((_m, i) => !ml.done[i]).map(m => m[1].split(":")[0]);
  return left.length ? `Still to do today: ${left.join("; ")}.` : "Everything on today's Must Do list is done.";
}
function gsRecordMusts(d, g, day) {
  const out = [], ml = gsMusts(g, day);
  GS_MUST_DO.forEach(([_id, text, events, need], i) => {
    if (!ml.done[i] && gsMustHave(g, ml.base, events) >= need) {
      ml.done[i] = true;
      gsPay(d, g, GS_MUST_REWARD);
      out.push([`Must Do done: ${text.split(":")[0]}. You earn $${gsNum(GS_MUST_REWARD)}.`, "chime"]);
    }
  });
  if (ml.done.every(Boolean) && !ml.bonus) {
    ml.bonus = true;
    gsPay(d, g, GS_MUST_BONUS);
    out.push([`Everything on today's Must Do list is done! Bonus $${gsNum(GS_MUST_BONUS)}. The list starts again tomorrow.`, "fanfare"]);
    const st = g.dstats;
    st.must_streak = st.last_must_day === gsYesterday(day) ? st.must_streak + 1 : 1;
    st.last_must_day = day;
    st.must_days += 1;
    st.best_must_streak = Math.max(st.best_must_streak, st.must_streak);
  }
  return out;
}
const gsToday = (g, base, ev) => (g.counts[ev] || 0) - (base[ev] || 0);
const gsYesterday = day => { const t = parseIso(day); t.setDate(t.getDate() - 1); return isoDate(t); };
function gsNoteHistory(g, day) {
  const dl = g.daily, dm = g.dmissions, da = g.dach, sum = a => (a || []).filter(Boolean).length;
  const row = [day, dl.day === day ? sum(dl.done) : 0, dm.day === day ? sum(dm.done) : 0, da.day === day ? sum(da.done) : 0];
  const h = g.dstats.history;
  if (h.length && h[h.length - 1][0] === day) h[h.length - 1] = row; else h.push(row);
  h.splice(0, Math.max(0, h.length - 7));
}
function gsGoalStreak(d, day) {
  const st = gsEnsure(d).dstats;
  day = day || todayStr();
  return [day, gsYesterday(day)].includes(st.last_goal_day) ? st.goal_streak : 0;
}
function gsTimeLeft(now) {
  now = now || new Date();
  const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.max(1, Math.floor((mid - now) / 60000)), h = Math.floor(mins / 60), m = mins % 60;
  return (h ? `${h} hour${h !== 1 ? "s" : ""} and ` : "") + `${m} minute${m !== 1 ? "s" : ""}`;
}
const gsPlural = (n, w) => `${n} ${w}${n !== 1 ? "s" : ""}`;
function gsDailyGoalsInfo(d, day, now) {
  const g = gsRollDay(d, day), dl = g.daily, st = g.dstats, n = gsGoalStreak(d, day);
  return `Today's goals: ${dl.done.filter(Boolean).length} of ${GS_DAILY_COUNT} done. Each pays $${gsNum(GS_DAILY_REWARD)}, and all ${GS_DAILY_COUNT} ` +
    `pay a $${gsNum(GS_DAILY_BONUS)} bonus. New goals in ${gsTimeLeft(now)}. ` +
    `Goal streak: ${gsPlural(n, "day")} in a row with every goal done (best ${st.best_goal_streak}). Days with every goal done: ${st.goal_days}.`;
}
function gsHistoryRows(d, day) {
  const g = gsRollDay(d, day);
  gsNoteHistory(g, day || todayStr());
  return [...g.dstats.history].reverse().map(([dday, goals, missions, badges]) => {
    const name = parseIso(dday).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    return `${name}: ${goals} of ${GS_DAILY_COUNT} goals, ${missions} of ${GS_DAILY_MISSION_COUNT} daily missions, ${badges} of ${GS_DAILY_ACH_COUNT} daily achievements.`;
  });
}
function gsDailyMissionRows(d, day) {
  const g = gsRollDay(d, day), dm = g.dmissions;
  return dm.picks.map((idx, i) => {
    const m = GS_DAILY_MISSION_POOL[idx];
    const state = dm.done[i] ? "done" : m.parts.map(([ev, n]) => `${gsCount(ev, n)} (${Math.min(n, gsToday(g, dm.base, ev))} done)`).join("; ");
    return `${m.name}: ${m.about} ${state[0].toUpperCase() + state.slice(1)}. Reward $${gsNum(m.reward)}.`;
  });
}
function gsDailyMissionsInfo(d, day, now) {
  const g = gsRollDay(d, day), dm = g.dmissions;
  return `Today's missions: ${dm.done.filter(Boolean).length} of ${GS_DAILY_MISSION_COUNT} done. They all run at once, nothing to start: ` +
    `just play. Finish all ${GS_DAILY_MISSION_COUNT} today for a $${gsNum(GS_DAILY_MISSION_BONUS)} bonus. ` +
    `New missions in ${gsTimeLeft(now)}. Daily missions finished so far: ${g.dstats.missions}.`;
}
const gsAchHave = (g, base, a) => a[3] === "variety" ? GS_VARIETY_EVENTS.filter(e => gsToday(g, base, e) > 0).length : gsToday(g, base, a[4]);
function gsDailyAchRows(d, day) {
  const g = gsRollDay(d, day), da = g.dach;
  return da.picks.map((idx, i) => {
    const a = GS_DAILY_ACH_POOL[idx];
    return da.done[i] ? `Earned: ${a[1]}. ${a[2]}` : `Not yet: ${a[1]}. ${a[2]} ${Math.min(a[5], gsAchHave(g, da.base, a))} of ${a[5]}. Reward $${gsNum(a[6])}.`;
  });
}
function gsDailyAchInfo(d, day, now) {
  const g = gsRollDay(d, day), da = g.dach, st = g.dstats;
  return `Today's achievements: ${da.done.filter(Boolean).length} of ${GS_DAILY_ACH_COUNT} earned. Earn all ${GS_DAILY_ACH_COUNT} today for a ` +
    `$${gsNum(GS_DAILY_ACH_BONUS)} bonus. New achievements in ${gsTimeLeft(now)}. ` +
    `Daily achievements earned so far: ${st.badges}, on ${st.badge_days} perfect days. The lifetime achievement board is on the Goals, Missions and Story screen.`;
}
function gsRecordDaily(d, g, day) {
  let out = [];
  const st = g.dstats, dm = g.dmissions, da = g.dach;
  dm.picks.forEach((idx, i) => {
    const m = GS_DAILY_MISSION_POOL[idx];
    if (!dm.done[i] && m.parts.every(([ev, n]) => gsToday(g, dm.base, ev) >= n)) {
      dm.done[i] = true;
      st.missions += 1;
      gsPay(d, g, m.reward);
      out.push([`Daily mission complete: ${m.name}! You earn $${gsNum(m.reward)}.`, "fanfare"]);
      out = out.concat(gsRecord(d, "daily_mission", 1, day));
    }
  });
  if (dm.done.every(Boolean) && !dm.bonus) {
    dm.bonus = true;
    st.mission_days += 1;
    gsPay(d, g, GS_DAILY_MISSION_BONUS);
    out.push([`Every daily mission is done! Bonus $${gsNum(GS_DAILY_MISSION_BONUS)}. New missions at midnight.`, "fanfare"]);
  }
  da.picks.forEach((idx, i) => {
    const a = GS_DAILY_ACH_POOL[idx];
    if (!da.done[i] && gsAchHave(g, da.base, a) >= a[5]) {
      da.done[i] = true;
      st.badges += 1;
      gsPay(d, g, a[6]);
      out.push([`Daily achievement earned: ${a[1]}! ${a[2]} Reward $${gsNum(a[6])}.`, "arcade_win"]);
    }
  });
  if (da.done.every(Boolean) && !da.bonus) {
    da.bonus = true;
    st.badge_days += 1;
    gsPay(d, g, GS_DAILY_ACH_BONUS);
    out.push([`You earned every daily achievement today! Bonus $${gsNum(GS_DAILY_ACH_BONUS)}.`, "fanfare"]);
  }
  gsNoteHistory(g, day);
  return out;
}

const gsMissionProgress = (g, m, base) => m.parts.map(([ev, n]) => [ev, n, Math.min(n, g.counts[ev] - (base[ev] || 0))]);
function gsMissionStatus(d) {
  const g = gsEnsure(d), cur = g.mission;
  if (!cur) return "No mission running. Choose one below to start it.";
  const m = GS_MISSION_BY_ID[cur.id];
  return `${m.name}: ` + gsMissionProgress(g, m, cur.base).map(([ev, n, have]) => `${gsCount(ev, n)} (${have} done)`).join("; ") + ".";
}
function gsStartMission(d, m) {
  const g = gsEnsure(d), cur = g.mission;
  if (cur && cur.id === m.id) return [false, `You are already on ${m.name}. ` + gsMissionStatus(d)];
  const again = g.missions_done.includes(m.id);
  g.mission = { id: m.id, base: { ...g.counts } };
  let msg = `Mission started: ${m.name}. ${m.about} ` + gsMissionStatus(d);
  if (cur) msg = `You leave ${GS_MISSION_BY_ID[cur.id].name} for later. ` + msg;
  if (again) msg += " You already finished this one, so it pays half this time.";
  return [true, msg];
}

// ---- stories
const gsOwnStory = (g, id) => g.my_stories.find(s => s.id === id) || null;
function gsChapter(g, st) {
  if (!st) return null;
  if (st.kind === "built") return GS_STORY_BY_ID[st.id].chapters[st.chapter] || null;
  const s = gsOwnStory(g, st.id);
  if (!s || st.chapter < 0 || st.chapter >= s.chapters.length) return null;
  const ch = s.chapters[st.chapter];
  return { title: ch.title, text: ch.text, goal: ch.goal };
}
const gsStoryName = (g, st) => st.kind === "built" ? GS_STORY_BY_ID[st.id].name : ((gsOwnStory(g, st.id) || {}).name || "your story");
function gsIntro(g, st) {
  const ch = gsChapter(g, st);
  return `${ch.title}. ${ch.text} Goal: ${gsCount(ch.goal[0], ch.goal[1])}.`;
}
function gsStartStory(d, kind, id) {
  const g = gsEnsure(d);
  let s, st;
  if (kind === "built") {
    s = GS_STORY_BY_ID[id];
    if (!s) return [false, "Choose a story first."];
    st = { kind, id, chapter: s.start, base: { ...g.counts }, path: [], choose: false };
  } else {
    s = gsOwnStory(g, id);
    if (!s) return [false, "Choose a story first."];
    if (!s.chapters.length) return [false, `${s.name} has no chapters yet. Add a chapter first.`];
    st = { kind, id, chapter: 0, base: { ...g.counts }, path: [], choose: false };
  }
  g.story = st;
  return [true, `Story started: ${s.name}. Chapter 1, ` + gsIntro(g, st)];
}
function gsStoryStatus(d) {
  const g = gsEnsure(d), st = g.story;
  if (!st) return "You are not following a story. Choose one below, or write your own.";
  const ch = gsChapter(g, st);
  if (!ch) return "Your story is missing. Choose another one.";
  const num = st.path.length + 1;
  if (st.choose) return `${gsStoryName(g, st)}, chapter ${num} done. Make a choice: ` + ch.choices.map((c, i) => `${i + 1}, ${c[0]}`).join(" or ") + ".";
  const [ev, n] = ch.goal, have = Math.min(n, g.counts[ev] - (st.base[ev] || 0));
  return `${gsStoryName(g, st)}, chapter ${num}: ${ch.title}. ${ch.text} Goal: ${gsCount(ev, n)}, ${have} done.`;
}
function gsNextChapter(g, st) {
  if (st.kind === "built") {
    const ch = GS_STORY_BY_ID[st.id].chapters[st.chapter];
    if (ch.choices) { st.choose = true; return "choose"; }
    if (ch.next) { st.path.push(st.chapter); st.chapter = ch.next; st.base = { ...g.counts }; return st.chapter; }
    return null;
  }
  const s = gsOwnStory(g, st.id);
  if (st.chapter + 1 < s.chapters.length) { st.path.push(st.chapter); st.chapter += 1; st.base = { ...g.counts }; return st.chapter; }
  return null;
}
function gsChoose(d, i) {
  const g = gsEnsure(d), st = g.story;
  if (!st || !st.choose) return [false, "There is nothing to choose right now."];
  const ch = gsChapter(g, st), c = ch.choices[i];
  if (!c) return [false, "Choose one of the choices."];
  st.path.push(st.chapter); st.chapter = c[1]; st.choose = false; st.base = { ...g.counts };
  return [true, `You chose: ${c[0]}. Chapter ${st.path.length + 1}, ` + gsIntro(g, st)];
}
function gsNewStory(d, name) {
  const g = gsEnsure(d);
  name = (name || "").trim().slice(0, 60);
  if (!name) return [false, "Give your story a name.", null];
  if (g.my_stories.some(s => s.name.toLowerCase() === name.toLowerCase())) return [false, `You already have a story called ${name}.`, null];
  let n = 1;
  while (gsOwnStory(g, `own${n}`)) n += 1;
  const s = { id: `own${n}`, name, chapters: [] };
  g.my_stories.push(s);
  return [true, `New story: ${name}. Now add its first chapter.`, s];
}
function gsAddChapter(d, id, title, text, ev, count) {
  const g = gsEnsure(d), s = gsOwnStory(g, id);
  if (!s) return [false, "Choose one of your own stories first."];
  title = (title || "").trim().slice(0, 80); text = (text || "").trim().slice(0, 1000);
  if (!title || !text) return [false, "A chapter needs a title and what happens in it."];
  if (!GS_STORY_GOAL_EVENTS.includes(ev)) return [false, "Choose a goal for the chapter."];
  count = Math.max(1, Math.min(20, parseInt(count, 10) || 1));
  s.chapters.push({ title, text, goal: [ev, count] });
  return [true, `Chapter ${s.chapters.length} of ${s.name} added: ${title}. Goal: ${gsCount(ev, count)}.`];
}
function gsOwnStoryText(d, id) {
  const s = gsOwnStory(gsEnsure(d), id);
  if (!s) return "";
  if (!s.chapters.length) return `${s.name} has no chapters yet.`;
  return [`${s.name}.`, ...s.chapters.map((ch, i) => `Chapter ${i + 1}, ${ch.title}. ${ch.text} Goal: ${gsCount(ch.goal[0], ch.goal[1])}.`)].join(" ");
}

// ---- recording progress
function gsRecord(d, ev, n = 1, day) {
  const g = gsEnsure(d);
  if (!(ev in g.counts)) return [];
  day = day || todayStr();
  gsRollDay(d, day);        // 2.36.0: a new day starts BEFORE this counts, so the first thing you do counts today
  g.counts[ev] += n;
  let out = [];
  const dl = gsDaily(d, g, day);
  dl.picks.forEach((idx, i) => {
    const [e, need, text] = GS_DAILY_POOL[idx];
    if (!dl.done[i] && g.counts[e] - (dl.base[e] || 0) >= need) {
      dl.done[i] = true;
      gsPay(d, g, GS_DAILY_REWARD);
      out.push([`Daily goal done: ${text}. You earn $${gsNum(GS_DAILY_REWARD)}.`, "chime"]);
      out = out.concat(gsRecord(d, "daily_goal", 1, day));
    }
  });
  if (dl.done.every(Boolean) && !dl.bonus) {
    dl.bonus = true;
    gsPay(d, g, GS_DAILY_BONUS);
    out.push([`All of today's goals are done! Bonus $${gsNum(GS_DAILY_BONUS)}. Come back tomorrow for new ones.`, "fanfare"]);
    const st = g.dstats;
    st.goal_streak = st.last_goal_day === gsYesterday(day) ? st.goal_streak + 1 : 1;
    st.last_goal_day = day;
    st.goal_days += 1;
    st.best_goal_streak = Math.max(st.best_goal_streak, st.goal_streak);
  }
  out = out.concat(gsRecordMusts(d, g, day));     // 2.38.0: Must Do Today
  out = out.concat(gsRecordDaily(d, g, day));
  const cur = g.mission;
  if (cur) {
    const m = GS_MISSION_BY_ID[cur.id];
    if (gsMissionProgress(g, m, cur.base).every(([_e, need, have]) => have >= need)) {
      const again = g.missions_done.includes(m.id), pay = again ? Math.floor(m.reward / 2) : m.reward;
      g.mission = null;
      if (!again) g.missions_done.push(m.id);
      gsPay(d, g, pay);
      out.push([`Mission complete: ${m.name}! You earn $${gsNum(pay)}.`, "fanfare"]);
      out = out.concat(gsRecord(d, "mission", 1, day));
    }
  }
  const st = g.story;
  if (st && !st.choose) {
    const ch = gsChapter(g, st);
    if (ch && g.counts[ch.goal[0]] - (st.base[ch.goal[0]] || 0) >= ch.goal[1]) {
      const reward = st.kind === "built" ? GS_STORY_CHAPTER_REWARD : GS_OWN_CHAPTER_REWARD;
      gsPay(d, g, reward);
      const name = gsStoryName(g, st), nxt = gsNextChapter(g, st);
      let msg = `Chapter done: ${ch.title}. You earn $${gsNum(reward)}. `;
      if (nxt === "choose") msg += "Now you choose what happens next, on the Goals screen: " + ch.choices.map(c => c[0]).join(" or ") + ".";
      else if (nxt === null) {
        g.story = null;
        if (st.kind === "built" && !g.stories_done.includes(st.id)) {
          g.stories_done.push(st.id);
          gsPay(d, g, GS_STORY_END_REWARD);
          msg += `The end of ${name}! Story bonus $${gsNum(GS_STORY_END_REWARD)}.`;
        } else msg += `The end of ${name}!`;
      } else msg += "Next chapter: " + gsIntro(g, st);
      out.push([msg, "page_turn"]);
      out = out.concat(gsRecord(d, "chapter", 1, day));
    }
  }
  return out.concat(gsCheckAchievements(d));
}
function gsCheckAchievements(d) {
  const g = gsEnsure(d), out = [];
  for (const [id, name, about, kind, ev, need, reward] of GS_ACHIEVEMENTS) {
    if (g.unlocked[id]) continue;
    const have = kind === "count" ? (g.counts[ev] || 0) : (d.money || 0);
    if (have >= need) {
      g.unlocked[id] = todayStr();
      gsPay(d, g, reward);
      out.push([`Achievement unlocked: ${name}! ${about}` + (reward ? ` Reward $${gsNum(reward)}.` : ""), "arcade_win"]);
    }
  }
  return out;
}
function gsAchievementRows(d) {
  const g = gsEnsure(d);
  return GS_ACHIEVEMENTS.map(([id, name, about, kind, ev, need, reward]) => {
    if (g.unlocked[id]) return [id, `Unlocked: ${name}. ${about}`];
    const have = kind === "count" ? (g.counts[ev] || 0) : Math.floor(d.money || 0);
    const prog = kind === "money" ? `$${gsNum(have)} of $${gsNum(need)}` : `${have} of ${need}`;
    return [id, `Locked: ${name}. ${about} ${prog}.` + (reward ? ` Reward $${gsNum(reward)}.` : "")];
  });
}

// Count something you did, and tell the player what it finished or unlocked, one message at a time.
function goalsTrack(ev, n = 1) {
  if (!data || window.GS_OFF) return;      // GS_OFF: only the tests turn goals off
  const msgs = gsRecord(data, ev, n);
  if (!msgs.length) return;
  save();
  msgs.forEach(([text, sound], i) => setTimeout(() => {
    notify(text, sound);
    say(text, false);
    refreshAll();
  }, (window.GS_WAIT_MS === undefined ? 1800 : window.GS_WAIT_MS) + i * 2500));
}

// ---- Sona AI food delivery
const gsClean = t => (t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
function gsAiPick(craving, budget, hunger, hour) {
  const words = gsClean(craving);
  const wants = words.map(w => [w, [w, ...(GS_AI_WORDS[w] || [])]]);
  const cheap = words.some(w => ["cheap", "budget", "broke"].includes(w));
  const fast = words.some(w => ["fast", "quick", "hurry", "now"].includes(w));
  let best = null;
  for (const p of RF_FOOD_PLACES) {
    p.items.forEach(([name, price, fill], i) => {
      if (budget && price > budget) return;
      const hay = `${name} ${p.kind} ${p.name}`.toLowerCase();
      const matched = wants.filter(([_w, menu]) => menu.some(m => m.length > 2 && hay.includes(m))).map(([w]) => w);
      let score = 10 * new Set(matched).size;
      const need = Math.max(0, 100 - hunger);
      score -= Math.abs(fill - Math.min(60, need * 0.6)) / 6;
      if (hour < 11 && p.id === "breakfast") score += 4;
      if (hour >= 11 && p.id === "breakfast" && !matched.length) score -= 2;
      if (cheap) score -= price / 2;
      if (fast) score -= p.minutes / 5;
      if (!best || score > best[0]) best = [score, p, i, matched];
    });
  }
  if (!best) return [null, -1, "Nothing on any menu fits that budget."];
  const [, p, i, matched] = best, why = [];
  if (matched.length) why.push("it matches " + [...new Set(matched)].sort().slice(0, 3).join(", "));
  if (hunger < 30) why.push("you are very hungry, so it is a filling meal");
  else if (hunger > 70) why.push("you are not very hungry, so it is a lighter bite");
  if (hour < 11 && p.id === "breakfast") why.push("it is morning");
  if (cheap) why.push("it is easy on your wallet");
  if (fast) why.push(`it comes fast, about ${p.minutes} minutes`);
  if (budget) why.push(`it is under $${budget}`);
  return [p, i, why.length ? "I picked it because " + why.join(", and ") + "." : "It is a good fit for right now."];
}
const gsAiTotal = (price, cid) => Math.round((price + GS_AI_FEE + GS_COURIER_BY_ID[cid].fee) * 100) / 100;
let gsBudget = 0, gsCourier = 0, gsAiChoice = null, gsAiBusyUntil = 0, gsStorySel = 0, gsGoalPick = 0;
const gsCraving = () => ($("ai-craving") ? $("ai-craving").value : "");
function gsAiSuggest() {
  const [p, i, why] = gsAiPick(gsCraving(), GS_BUDGETS[gsBudget][2], daily().hunger, new Date().getHours());
  if (!p) { gsAiChoice = null; setText("ai-info", why); return no(why); }
  const c = GS_AI_COURIERS[gsCourier], [name, price] = p.items[i];
  gsAiChoice = [p, i];
  const text = `Sona AI suggests ${name.toLowerCase()} from ${p.name}, $${gsAiTotal(price, c.id).toFixed(2)} by ${c.name.toLowerCase()}. ${why} ` +
               "Tap Order what Sona AI picked to get it.";
  setText("ai-info", text);
  sfx("computer_on"); sfx("typing_fast", 500);
  say(text);
  return true;
}
function gsAiOrder(surprise = false, auto = false) {
  let p, i, why = "";
  if (surprise || auto || !gsAiChoice) [p, i, why] = gsAiPick(surprise || auto ? "" : gsCraving(), GS_BUDGETS[gsBudget][2], daily().hunger, new Date().getHours());
  else [p, i] = gsAiChoice;
  const c = GS_AI_COURIERS[auto ? 0 : gsCourier];
  if (!p || !p.items[i]) return auto ? false : no("Sona AI could not find a meal for that. Try other words.");
  const [name, price, fill] = p.items[i], total = gsAiTotal(price, c.id);
  if (data.money < total) {
    return auto ? false : no(`Sona AI found ${name.toLowerCase()} from ${p.name}, but it costs $${total.toFixed(2)} and you do not have enough cash.`);
  }
  data.money -= total;
  const g = gsEnsure(data);
  g.ai.orders += 1; g.ai.last = `${name} from ${p.name}`;
  ensureRides(data).orders += 1;
  gsAiChoice = null;
  const minutes = Math.max(5, p.minutes - c.minutes_off);
  let msg = `Sona AI ordered ${name.toLowerCase()} from ${p.name} for $${total.toFixed(2)}, with no tip needed. ` +
            `A ${c.name.toLowerCase()} brings it in about ${minutes} minutes.`;
  if (auto) msg = "You are very hungry, so Sona AI ordered for you. " + msg;
  else if (surprise && why) msg += " " + why;
  setText("ai-info", msg);
  sfx("computer_on"); sfx("notification", 1200); sfx(c.sound, 5000);
  if (auto) { notify(msg, null); save(); refreshAll(); } else done(msg);
  goalsTrack("ai_food");
  // 2.33.0: each step is told, then the food waits at the front door (visits.js).
  hvFoodOnTheWay({ place: p.name, item: name, hunger: fill, total, courier: c.id }, true);
  return true;
}
function gsAiAutoToggle() {
  const g = gsEnsure(data);
  g.ai.auto = !g.ai.auto;
  return done(g.ai.auto ? "Sona AI will now order a meal by itself when you get very hungry, using your cash."
                        : "Sona AI will not order by itself any more.");
}
function gsAiAutoWatch() {
  try {
    if (!data || !data.goals) return;
    const busy = !!trip || !!task || gsAiBusyUntil > Date.now();
    if (data.goals.ai.auto && !busy && daily().hunger <= GS_AUTO_HUNGER && gsAiOrder(false, true)) gsAiBusyUntil = Date.now() + 600000;
  } catch (e) { console.error("Sona AI auto order", e); }
}
setInterval(gsAiAutoWatch, 60000);

// ---- hooks: what counts
rfOrderFood = (orig => function (i) { const r = orig(i); if (r === true) goalsTrack("food_order"); return r; })(rfOrderFood);
rideTo = (orig => function (r, dest) { const ok = orig(r, dest); if (ok === true) goalsTrack("ride"); return ok; })(rideTo);
finishGig = (orig => function (job, fines) { const r = orig(job, fines); goalsTrack("gig"); return r; })(finishGig);
startTask = (orig => function (page, title, steps, onDone, intro) {
  return orig(page, title, steps, t => {
    const msg = onDone(t);
    if (page === "gym") goalsTrack("gym");
    if (page === "kitchen") goalsTrack("cook");
    goalsTrack("task");
    return msg;
  }, intro);
})(startTask);
finishTrip = (orig => function () { const job = trip && trip.job; orig(); if (job && !job.gig && !job.school) goalsTrack("trip"); })(finishTrip);
buyItem = (orig => function (it) { const m = data.money, r = orig(it); if (data.money < m && it.kind !== "phone") goalsTrack("buy"); return r; })(buyItem);
buyMallItem = (orig => function (it) { const m = data.money, r = orig(it); if (data.money < m) goalsTrack("buy"); return r; })(buyMallItem);
acceptFriendRequest = (orig => function (p) { const had = data.friends.includes(p.name), r = orig(p); if (!had) goalsTrack("friend"); return r; })(acceptFriendRequest);
// 2.35.1: friends who accept your request, and friends you add yourself, count for missions too.
acceptSentRequest = (orig => function (name, quiet) { const had = data.friends.includes(name), r = orig(name, quiet); if (!had && data.friends.includes(name)) goalsTrack("friend"); return r; })(acceptSentRequest);
addFriend = (orig => function (p) { const had = data.friends.includes(p.name), r = orig(p); if (!had && data.friends.includes(p.name)) goalsTrack("friend"); return r; })(addFriend);
checkDailyStreak = (orig => function () { const r = orig(); if (r) goalsTrack("streak"); return r; })(checkDailyStreak);

// ---- the Goals, Missions and Story screen
function gsFillList(id, rows) {
  const ul = $(id), key = JSON.stringify(rows);
  if (!ul || ul.dataset.rows === key) return;
  ul.dataset.rows = key;
  ul.textContent = "";
  for (const r of rows) { const li = document.createElement("li"); li.textContent = r; ul.appendChild(li); }
}
function refreshGoals() {
  if (!$("goals-daily")) return;
  const g = gsEnsure(data);
  gsCheckAchievements(data);
  const dl = gsDaily(data, g);
  setText("goals-info", `Achievements: ${Object.keys(g.unlocked).length} of ${GS_ACHIEVEMENTS.length} unlocked. ` +
    `Today's goals: ${dl.done.filter(Boolean).length} of ${GS_DAILY_COUNT} done. Missions finished: ${g.missions_done.length} of ${GS_MISSIONS.length}. ` +
    `Earned from goals: $${gsNum(g.earned)}. Cash: ${money(data.money)}.`);
  gsFillList("goals-daily", gsDailyRows(data));
  setText("goals-mission-info", gsMissionStatus(data));
  syncButtons($("goals-missions"), GS_MISSIONS.map(m => {
    const state = g.missions_done.includes(m.id) ? "finished" : ((g.mission || {}).id === m.id ? "in progress" : "not started");
    return ["m-" + m.id, `Start ${m.name} (${state}). Reward $${gsNum(m.reward)}`,
      () => { const [ok, msg] = gsStartMission(data, m); if (ok) sfx("notification"); return ok ? done(msg) : no(msg); },
      `${m.about} Do: ${m.parts.map(([e, n]) => gsCount(e, n)).join(", ")}.`];
  }));
  setText("goals-story-info", gsStoryStatus(data));
  const st = g.story, ch = st && st.choose ? gsChapter(g, st) : null;
  const stories = [...GS_STORIES.map(s => ["built", s.id, `${s.name}${g.stories_done.includes(s.id) ? ", finished" : ""}`, s.about]),
                   ...g.my_stories.map(s => ["own", s.id, `Your story, ${s.name}, ${s.chapters.length} chapters`, "A story you wrote"])];
  gsStorySel = Math.min(gsStorySel, stories.length - 1);
  syncButtons($("goals-story"), [
    ...(ch ? ch.choices.map((c, i) => ["c" + i, `Choose: ${c[0]}`, () => { const [ok, msg] = gsChoose(data, i); sfx("page_turn"); return ok ? done(msg) : no(msg); }]) : []),
    ...stories.map(([kind, id, label, about]) => [`s-${kind}-${id}`, `Follow ${label}`,
      () => { const [ok, msg] = gsStartStory(data, kind, id); if (ok) sfx("page_turn"); return ok ? done(msg) : no(msg); }, about]),
    ["where", "Where am I in the story?", () => say(gsStoryStatus(data))],
    ...(st ? [["stop", "Stop the story", () => { const n = gsStoryName(g, g.story); g.story = null; return done(`You put ${n} down. Start it again any time.`); }]] : []),
  ]);
  // write your own
  const own = g.my_stories;
  const pick = own[Math.min(gsGoalPick, own.length - 1)];
  setText("goals-write-info", own.length ? `Writing: ${pick.name}, ${pick.chapters.length} chapters.` : "You have not written a story yet. Type a name and tap New story.");
  syncButtons($("goals-write"), [
    ["new", "New story with the name typed above", () => {
      const [ok, msg] = gsNewStory(data, $("story-name").value);
      if (ok) { gsGoalPick = gsEnsure(data).my_stories.length - 1; $("story-name").value = ""; sfx("class_writing"); }
      return ok ? done(msg) : no(msg);
    }],
    ...(own.length ? [
      ["pick", `Story to write: ${pick.name}. Tap to change`, () => { gsGoalPick = (own.indexOf(pick) + 1) % own.length; refreshAll(); say(own[gsGoalPick].name); }],
      ["add", "Add the chapter typed below", () => {
        const [ok, msg] = gsAddChapter(data, pick.id, $("chapter-title").value, $("chapter-text").value, $("chapter-goal").value, $("chapter-count").value);
        if (ok) { $("chapter-title").value = ""; $("chapter-text").value = ""; sfx("class_writing"); }
        return ok ? done(msg) : no(msg);
      }],
      ["read", "Read the story", () => say(gsOwnStoryText(data, pick.id))],
      ["undo", "Remove the last chapter", () => {
        const s = data.goals.story;
        if (!pick.chapters.length) return no("That story has no chapters.");
        if (s && s.kind === "own" && s.id === pick.id && s.chapter >= pick.chapters.length - 1) return no("You are on that chapter right now. Stop the story first.");
        const c = pick.chapters.pop();
        return done(`Removed the last chapter of ${pick.name}: ${c.title}.`);
      }],
      ["del", "Delete this story", () => {
        if (!confirm(`Delete your story ${pick.name} for good?`)) return no("Nothing deleted.");
        const s = data.goals.story;
        if (s && s.kind === "own" && s.id === pick.id) data.goals.story = null;
        data.goals.my_stories = own.filter(x => x !== pick);
        gsGoalPick = 0;
        return done(`Deleted your story ${pick.name}.`);
      }]] : []),
  ]);
  const sel = $("chapter-goal");
  if (sel && !sel.options.length) {
    for (const e of GS_STORY_GOAL_EVENTS) { const o = document.createElement("option"); o.value = e; o.textContent = GS_EVENT_BY_ID[e][1]; sel.appendChild(o); }
  }
  gsFillList("goals-ach", gsAchievementRows(data).map(r => r[1]));
}
function refreshDailyTabs() {
  if (!$("dgoals-list")) return;
  setText("dgoals-info", gsDailyGoalsInfo(data) + ` Cash: ${money(data.money)}.`);
  gsFillList("dgoals-list", gsDailyRows(data));
  gsFillList("dgoals-hist", gsHistoryRows(data));
  syncButtons($("dgoals-actions"), [["hear", "Hear today's goals", () => say(gsDailyRows(data).join(" "))]]);
  setText("dmissions-info", gsDailyMissionsInfo(data) + ` Cash: ${money(data.money)}.`);
  gsFillList("dmissions-list", gsDailyMissionRows(data));
  syncButtons($("dmissions-actions"), [["hear", "Hear today's missions", () => say(gsDailyMissionRows(data).join(" "))]]);
  setText("dach-info", gsDailyAchInfo(data) + ` Cash: ${money(data.money)}.`);
  gsFillList("dach-list", gsDailyAchRows(data));
  syncButtons($("dach-actions"), [["hear", "Hear today's achievements", () => say(gsDailyAchRows(data).join(" "))]]);
  if ($("must-list")) {
    setText("must-info", gsMustInfo(data) + ` Cash: ${money(data.money)}.`);
    gsFillList("must-list", gsMustRows(data));
    syncButtons($("must-actions"), [["left", "Hear what is left", () => say(gsMustLeftWords(data))],
                                    ["all", "Hear the whole list", () => say(gsMustRows(data).join(" "))]]);
  }
}
function refreshAi() {
  if (!$("ai-food")) return;
  const g = gsEnsure(data), c = GS_AI_COURIERS[gsCourier];
  syncButtons($("ai-food"), [
    ["budget", `Budget: ${GS_BUDGETS[gsBudget][1]}. Tap to change`, () => { gsBudget = (gsBudget + 1) % GS_BUDGETS.length; refreshAll(); say(GS_BUDGETS[gsBudget][1]); }],
    ["courier", `Delivered by: ${c.name}${c.fee ? `, $${c.fee.toFixed(2)} extra` : ""}. Tap to change`,
      () => { gsCourier = (gsCourier + 1) % GS_AI_COURIERS.length; sfx(GS_AI_COURIERS[gsCourier].sound); refreshAll(); say(GS_AI_COURIERS[gsCourier].name); }],
    ["ask", "Ask Sona AI", gsAiSuggest, "Sona AI picks a meal and tells you why"],
    ["order", "Order what Sona AI picked", () => gsAiOrder()],
    ["surprise", "Surprise me", () => gsAiOrder(true)],
    ["auto", `Sona AI orders when I am very hungry: ${g.ai.auto ? "on" : "off"}`, gsAiAutoToggle],
  ]);
}
refreshAll = (orig => function () { orig(); if (data) { refreshGoals(); refreshAi(); refreshDailyTabs(); } })(refreshAll);
if (typeof DAILY_TAB_SCENES !== "undefined") DAILY_TAB_SCENES.goals = ["page_library", 0.2];
// 2.36.0: the three daily screens
if (typeof DAILY_TAB_SCENES !== "undefined") Object.assign(DAILY_TAB_SCENES, { dailygoals: ["page_streak", 0.2], mustdo: ["page_streak", 0.2], dailymissions: ["page_map", 0.2], dailyach: ["page_stats", 0.2] });
if (typeof FW_TAB_MUSIC !== "undefined") Object.assign(FW_TAB_MUSIC, { dailygoals: "happy_alley", mustdo: "carefree", dailymissions: "carefree", dailyach: "happy_alley" });
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") Object.assign(FW_TAB_ARRIVAL_SOUNDS, { dailygoals: "chime", mustdo: "chime", dailymissions: "notification", dailyach: "arcade_win" });
if (typeof FW_TAB_MUSIC !== "undefined") FW_TAB_MUSIC.goals = "happy_alley";
if (typeof FW_TAB_ARRIVAL_SOUNDS !== "undefined") FW_TAB_ARRIVAL_SOUNDS.goals = "page_turn";
document.addEventListener("DOMContentLoaded", () => {
  const box = $("ai-craving");
  if (box) box.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); gsAiSuggest(); } });
});
