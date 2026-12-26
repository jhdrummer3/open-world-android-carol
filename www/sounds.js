/* Primary owners: Carol Weeks and Joshua Hildebrand */
/* Open World sound effects: real recordings from the sounds folder, plus beeps made live
 * with the Web Audio API. Also phone vibration.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
"use strict";
window.Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null;
  let eng = null; // {osc, osc2, filter, gain}
  let enabled = true, vibrate = true;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      loadAll();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function out(pan) {
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan || 0));
      p.connect(master);
      return p;
    }
    return master;
  }

  function tone(freq, ms = 70, pan = 0, vol = 0.3, wave = "sine", delay = 0) {
    if (!enabled || !ac()) return;
    const t = ctx.currentTime + delay / 1000;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.setValueAtTime(vol, t + ms / 1000 - 0.015);
    g.gain.linearRampToValueAtTime(0, t + ms / 1000);
    o.connect(g).connect(out(pan));
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
  }

  function noise(ms, vol = 0.4, pan = 0, cutoff = 4000, delay = 0, type = "lowpass") {
    if (!enabled || !ac()) return;
    const t = ctx.currentTime + delay / 1000;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    f.type = type;
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    s.connect(f).connect(g).connect(out(pan));
    s.start(t);
    s.stop(t + ms / 1000 + 0.05);
  }

  function seq(notes, gap = 110, ms = 90, vol = 0.3, wave = "sine") {
    notes.forEach((f, i) => { if (f) tone(f, ms, 0, vol, wave, i * gap); });
  }

  function buzz(pattern) {
    if (vibrate && navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) { /* not supported */ }
    }
  }

  // ---- recordings -----------------------------------------------------
  const NAMES = ["air_brake", "air_compressor", "airport", "alarm_clock", "alarm_clock_2", "applause", "arcade", "arcade_coin", "arcade_hit", "arcade_miss", "arcade_prize", "arcade_start", "arcade_win", "archery_draw", "archery_hit", "archery_hit_2", "archery_hit_3", "arena_cheer", "baby_heartbeat", "backpack_zip", "bank_atm", "bank_denied", "bank_open", "bar_crowd", "bike_bell", "bike_brake", "bike_gravel", "bike_ride", "block", "block_2", "boat_engine", "brailler", "brailler_bell", "brass_on", "brass_punch", "brass_punch_2", "build_hammer", "build_hammer_2", "build_hammer_3", "build_hammer_4", "build_saw", "bus", "cab_close", "cab_close_2", "cab_close_3", "cab_open", "car_alarm", "car_beside", "car_breakin", "car_door_in", "car_door_out", "car_horn", "card_tap", "carpet_step", "carpet_step_2", "carpet_step_3", "cash", "cat_meow", "cat_meow_2", "cat_meow_3", "cat_meow_4", "cat_meow_5", "child_bath", "child_feed", "child_giggle", "child_laugh", "chime", "church_bell", "cinema", "class_bell", "class_book", "class_writing", "club_music", "coffee_brew", "coffee_pour", "computer_on", "computer_on_2", "computer_on_3", "concert_crowd", "cook_boil", "cook_bread", "cook_chop", "cook_chop_2", "cook_egg", "cook_fry", "cook_fry_2", "cook_kettle", "cook_mixer", "cook_oven", "cook_plate", "cook_saute", "cook_stove", "cook_timer", "couch_sit", "crash", "crash_2", "crash_3", "cupboard", "daycare_room", "dealer_door", "dealer_horn", "dealer_lock", "ding", "dishes", "dishes_2", "dishes_3", "dog_bark", "dog_bark_2", "dog_bark_3", "dog_bark_4", "door_close", "door_close_2", "door_close_3", "door_close_4", "door_lock", "door_open", "door_open_2", "door_unlock", "drawer_close", "drawer_open", "drink", "drink_open", "eat_meal", "ecg_beep", "engine_car", "engine_chevy", "engine_corvette", "engine_diesel", "engine_ford", "engine_idle", "engine_off", "engine_off_diesel", "engine_rev", "engine_sedan", "engine_sport", "engine_start", "engine_start_car", "engine_start_car_2", "engine_start_diesel", "engine_start_sedan", "fanfare", "farm_alpaca", "farm_bees", "farm_chicken", "farm_chicken_2", "farm_chicken_3", "farm_cow", "farm_cow_2", "farm_duck", "farm_duck_2", "farm_duck_3", "farm_goat", "farm_goat_2", "farm_horse", "farm_horse_2", "farm_pig", "farm_rabbit", "farm_rabbit_2", "farm_sheep", "farm_sheep_2", "fight_bell", "fingerprint_denied", "fingerprint_scan", "flash", "footstep", "footstep_2", "footstep_3", "footstep_4", "footstep_5", "fridge_close", "fridge_open", "friend_accept", "friend_request", "gas_beer", "gas_beer_2", "gas_candy", "gas_chips", "gas_cigs", "gas_crunch", "gas_lighter", "gas_scratch", "gas_scratch_2", "gavel", "gavel_2", "gavel_3", "gear", "get_dressed", "glass_clink", "glass_clink_2", "glug", "grass_step", "grass_step_2", "grass_step_3", "grass_step_4", "grass_step_5", "grocery_scan", "groom_bath", "groom_dryer", "gym_ambience", "gym_bike", "gym_breath", "gym_rower", "gym_treadmill", "gym_weights", "handcuff_unlock", "handcuffs", "hangers", "heavy_hit", "heavy_hit_2", "hol_birds", "hol_chains", "hol_champagne", "hol_cheers", "hol_creak_door", "hol_firecracker", "hol_fireplace", "hol_fireworks", "hol_kisses", "hol_party_horn", "hol_witch_laugh", "hood_close", "horn", "hotwire", "hurt", "hurt_2", "impact_wrench", "impact_wrench_2", "indicator_off", "indicator_on", "indoor_step", "indoor_step_2", "indoor_step_3", "indoor_step_4", "indoor_step_5", "jail_door", "job_hired", "keys_jingle", "keys_jingle_2", "keys_jingle_3", "kick", "kick_2", "kick_3", "ko_hit", "lease_sign", "life_ac_unit", "life_church_bells", "life_highway", "life_playground", "light_switch", "light_switch_2", "lorry_beside", "lotto_win", "mail_open", "mall_arcade", "mall_baby_laugh", "mall_cafe", "mall_checkout", "mall_crowd", "mall_escalator", "mall_food_court", "mall_fountain", "mall_heels", "mall_kids_laugh", "mall_registers", "mall_steps", "marina", "menu_click", "microwave", "mouse_click", "mouse_double", "music_box", "music_box_wind", "newborn_cry", "notification", "office_printer", "outdoors", "outdoors_2", "page_bank", "page_build", "page_church", "page_college", "page_combat", "page_court", "page_delivery", "page_drive", "page_family", "page_friends", "page_garage", "page_gas", "page_help", "page_jail", "page_jobs", "page_journal", "page_library", "page_mall", "page_mall_easter", "page_mall_halloween", "page_mall_july4", "page_mall_new_year", "page_mall_st_patricks", "page_mall_thanksgiving", "page_mall_valentines", "page_mall_xmas", "page_map", "page_market", "page_mechanic", "page_notifications", "page_office", "page_pets", "page_plane", "page_pregnancy", "page_school", "page_settings", "page_stats", "page_store", "page_streak", "page_town", "page_turn", "page_turn_2", "page_vape", "paint_brush", "pass_whoosh", "pet_adopt", "pet_bowl", "pet_eat", "pet_eat_2", "pet_toy", "pg_bars", "pg_bounce", "pg_boy", "pg_broom", "pg_climb", "pg_girl", "pg_kick", "pg_kids", "pg_merry", "pg_park", "pg_seesaw", "pg_slide", "pg_trampoline", "phone_dial", "phone_hangup", "phone_ring", "phone_text", "place_beach", "place_city", "place_city_2", "place_desert", "place_farm", "place_farm_2", "place_forest", "place_forest_2", "place_harbor", "place_lake", "place_mountain", "place_stream", "plane_cruise", "plane_land", "plane_start", "plane_takeoff", "playground_swing", "popcorn", "punch", "punch_2", "punch_3", "punch_4", "punch_5", "punch_6", "rain", "ratchet", "ratchet_big", "register_beep", "restaurant", "room_desk", "room_desk_2", "room_hall", "room_kitchen", "room_kitchen_2", "room_living", "room_living_2", "room_living_3", "rumble", "school_bus", "seat_belt", "shift_bell", "ship_horn", "shop_bell", "shop_bell_2", "shop_chime", "shop_door", "shopping_bag", "shower", "silverware", "silverware_2", "silverware_3", "sink_faucet", "siren", "skid", "skid_2", "smoke", "spa", "splash", "store_scan", "store_supermarket", "streak_reward", "taxi_door", "taxi_horn", "thunder", "thunder_2", "toaster", "toaster_2", "toilet_flush", "toy_squeak", "train", "trash_bin", "tv_on", "typing_fast", "typing_slow", "vacuum", "vape_hit", "vitamins", "warning", "waves", "wedding_bells", "whoosh", "whoosh_2", "xmas_bell_ringer", "xmas_gift_open", "xmas_santa", "xmas_santa_2", "xmas_sleigh_bells"];
  const bufs = {};
  let loading = false;
  // Some sounds have several recordings (footstep, footstep_2, ...). Pick one at random,
  // never the same one twice running, so walking does not sound like a machine.
  const takes = {}, lastTake = {};
  for (const n of NAMES) {
    const base = n.replace(/_\d+$/, "");
    (takes[base] = takes[base] || []).push(n);
  }
  function pick(name) {
    const fresh = (takes[name] || [name]).filter(n => bufs[n] && n !== lastTake[name]);
    if (!fresh.length) return name;
    return lastTake[name] = fresh[Math.floor(Math.random() * fresh.length)];
  }
  const chans = {}, pendingScenes = {};
  function loadAll() {
    if (loading || !ctx) return;
    loading = true;
    for (const n of NAMES) {
      fetch(`sounds/${n}.wav`).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
        .then(a => ctx.decodeAudioData(a)).then(b => {
          bufs[n] = b;
          const base = n.replace(/_\d+$/, "");
          for (const chan of Object.keys(pendingScenes)) {
            const pend = pendingScenes[chan];
            if (pend && pend.name === base && !chans[chan]) {
              scene(chan, pend.name, pend.vol, pend.loop);
            }
          }
        })
        .catch(() => console.error("sound missing: " + n));
    }
  }

  // 2.20.0: sounds that are not in NAMES (the 80 vehicle recordings) load the first time they are needed.
  const lazy = {};
  function need(name, then) {
    if (bufs[name] || !ac()) { if (then && bufs[name]) then(); return; }
    if (!lazy[name]) {
      lazy[name] = [];
      fetch(`sounds/${name}.wav`).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
        .then(a => ctx.decodeAudioData(a)).then(b => { bufs[name] = b; for (const f of lazy[name]) f(); lazy[name] = []; })
        .catch(() => console.error("sound missing: " + name));
    }
    if (then) lazy[name].push(then);
  }
  // 2.29.2: at most FX_MAX effects at once (the oldest stops), and the same sound is not started
  // again within FX_REPEAT_MS, so running through the shops cannot pile up hundreds of sounds.
  const FX_MAX = 12, FX_REPEAT_MS = 90, fxPlaying = [], fxStarted = {};
  function play(name, pan = 0, vol = 0.75) {
    if (!enabled || !ac()) return false;
    if (name.startsWith("veh_") && !bufs[name]) { need(name, () => play(name, pan, vol)); return true; }
    const base = name, now = Date.now();
    name = pick(name);
    // 2.37.0: any sound not in NAMES loads the first time it is needed (before, only vehicle sounds did, so the
    // doorbell, the delivery drone, the craft sounds and other newer sounds stayed silent on the phone).
    if (!bufs[name]) {
      if (NAMES.includes(name)) return false;            // still loading with the others
      need(name, () => play(base, pan, vol));
      return true;
    }
    if (now - (fxStarted[base] || 0) < FX_REPEAT_MS) return true;
    fxStarted[base] = now;
    while (fxPlaying.length >= FX_MAX) { try { fxPlaying.shift().stop(); } catch (e) { /* already finished */ } }
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bufs[name];
    g.gain.value = vol;
    s.connect(g).connect(out(pan));
    s.onended = () => { const i = fxPlaying.indexOf(s); if (i >= 0) fxPlaying.splice(i, 1); };
    fxPlaying.push(s);
    s.start();
    return true;
  }

  // Constant background soundscapes (buildings, home rooms, weather, natural scapes).
  function hush(chan) {
    delete pendingScenes[chan];
    const prev = chans[chan];
    if (!prev) return;
    delete chans[chan];
    try { (prev.src || prev).stop(); } catch (e) { /* already finished */ }
  }
  function scene(chan, name, vol = 0.36, loop = true) {
    if (!enabled || !ac()) return;
    const active = chans[chan];
    if (loop && active && active.loop && active.baseName === name) {
      if (Math.abs(active.vol - vol) > 0.02) {
        active.vol = vol;
        active.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.15);
      }
      return;
    }
    hush(chan);
    const picked = pick(name);
    if (!bufs[picked]) {
      if (loop) {
        pendingScenes[chan] = { name, vol, loop };
        // 2.37.0: a scene not in NAMES loads now, then starts if it is still wanted.
        if (!NAMES.includes(picked)) need(picked, () => { const pend = pendingScenes[chan]; if (pend && pend.name === name && !chans[chan]) scene(chan, name, vol, loop); });
      }
      return;
    }
    const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = bufs[picked];
    s.loop = !!loop;
    if (loop) {
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.18);
    } else {
      g.gain.value = vol;
    }
    s.connect(g).connect(master);
    s.start();
    chans[chan] = { src: s, gain: g, baseName: name, vol, loop: !!loop };
    s.onended = () => {
      if (chans[chan] && chans[chan].src === s) delete chans[chan];
    };
  }

  // ---- engine ---------------------------------------------------------
  // Two looping recordings, idle and revving, mixed and sped up with the road speed.
  const ENGINES = { truck: ["engine_idle", "engine_rev"], car: ["engine_car", "engine_car"], chevy: ["engine_chevy", "engine_chevy"],
                    ford: ["engine_ford", "engine_ford"], corvette: ["engine_corvette", "engine_corvette"],
                    sedan: ["engine_sedan", "engine_sedan"], diesel: ["engine_diesel", "engine_diesel"] };

  function engineStart(kind) {
    const want = kind;   // keep the vehicle's name, so a stand-in engine is not restarted on every tick
    if (kind.startsWith("veh_")) {
      const l = kind + "_loop";
      if (!bufs[l]) { need(l); kind = "car"; } else ENGINES[kind] = [l, l];
    }
    const [a, b] = ENGINES[kind];
    if (!bufs[a] || !bufs[b]) return;
    const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = "lowpass"; filter.frequency.value = 20000;   // 2.17.1: nothing filtered out
    gain.gain.value = 0;
    filter.connect(gain).connect(master);
    const loop = n => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = bufs[n]; s.loop = true;
      s.connect(g).connect(filter);
      s.start();
      return [s, g];
    };
    const [idle, idleG] = loop(a), [rev, revG] = loop(b);
    eng = { kind: want, idle, idleG, rev, revG, filter, gain };
  }

  function engineKill() {
    if (!eng) return;
    const e = eng;
    eng = null;
    e.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    e.idle.stop(ctx.currentTime + 0.4); e.rev.stop(ctx.currentTime + 0.4);
  }

  function engine(speed, throttle, on, kind = "truck") {
    if (!ctx) return;
    if (!on || !enabled) return engineKill();
    if (!ENGINES[kind] && !String(kind).startsWith("veh_")) kind = "truck";
    if (eng && eng.kind !== kind) engineKill();
    if (!eng) engineStart(kind);
    if (!eng) return;
    const within = (speed % 22) / 22, t = ctx.currentTime;
    const rate = 0.78 + Math.min(speed, 130) * 0.0028 + within * 0.30 + throttle * 0.08;
    const mix = Math.min(1, 0.15 + 0.55 * throttle + 0.25 * within);
    eng.idle.playbackRate.setTargetAtTime(rate, t, 0.05);
    eng.rev.playbackRate.setTargetAtTime(rate * 0.92, t, 0.05);
    eng.idleG.gain.setTargetAtTime(1 - mix, t, 0.08);
    eng.revG.gain.setTargetAtTime(mix, t, 0.08);
    // A little brighter than on the desktop, because phone speakers have no bass.
    eng.filter.frequency.setTargetAtTime(20000, t, 0.1);
    eng.gain.gain.setTargetAtTime(0.34 + 0.16 * throttle, t, 0.08);
  }

  function engineOff() {
    engineKill();
    hush("weather"); hush("zone");
  }

  return {
    unlock() { ac(); },
    setEnabled(v) { enabled = v; if (!v) { engineOff(); hush("room"); hush("zone"); hush("weather"); } },
    setVibrate(v) { vibrate = v; },
    tone, engine, engineOff, buzz, play, scene, hush, need,
    loaded() { return NAMES.filter(n => bufs[n]).length + " of " + NAMES.length; },
    startEngine(kind = "truck") { if (String(kind).startsWith("veh_")) { play(kind); need(kind + "_loop"); buzz([60, 80, 60]); return; } play(kind === "truck" ? "engine_start" : bufs["engine_start_" + kind] ? "engine_start_" + kind : "engine_start_car"); buzz([60, 80, 60]); },
    beep(gap) { tone(500 + (90 - gap) * 9, 55, 0, 0.32); if (gap < 30) buzz(30); },
    sideKnock(dir, kind) { play(kind === "lorry" ? "lorry_beside" : "car_beside", 0.9 * dir, 0.52); },
    indicator(dir) {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => play("indicator_on", 0.8 * dir, 0.65), i * 260);
        setTimeout(() => play("indicator_off", 0.8 * dir, 0.55), i * 260 + 130);
      }
      buzz(25);
    },
    rumble(dir) { play("rumble", 0.8 * dir); buzz([40, 30, 40, 30, 40]); },
    speedClick(v) { tone(500 + v * 4, 40, 0, 0.18); },
    airBrake() { play("air_brake"); },
    horn(kind = "truck") { play(kind === "truck" ? "horn" : "car_horn"); buzz(200); },
    crash() { play("crash", 0, 0.85); buzz([300, 100, 200]); },
    flash() { play("flash"); buzz([50, 50, 50]); },
    gear() { play("gear", 0, 0.62); },
    ding() { play("ding", 0, 0.55); },
    warning() { play("warning"); buzz([150, 100, 150, 100, 150]); },
    chime() { play("chime", 0, 0.65); },
    glug() { setTimeout(() => play("glug", 0.6), 700); },
    cash() { play("cash"); },
    pause() { seq([660, 440], 120); },
    click() { play("menu_click", 0, 0.45); },
    error() { tone(160, 160, 0, 0.35, "triangle"); },
  };
})();
