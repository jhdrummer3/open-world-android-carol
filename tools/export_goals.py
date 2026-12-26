#!/usr/bin/env python3
"""2.33.0: make www/goals_data.js from goals_story.py in the Linux game, so both versions have the same
daily goals, missions, achievements, story lines and Sona AI food delivery rules.

Usage: python3 tools/export_goals.py ../open-world
Primary owners: Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later."""
import json
import os
import sys

src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "open-world"))
sys.path.insert(0, src)
import goals_story as gs  # noqa: E402

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "www", "goals_data.js")
names = ["EVENTS", "STORY_GOAL_EVENTS", "DAILY_POOL", "DAILY_REWARD", "DAILY_BONUS", "DAILY_COUNT", "MISSIONS",
         "ACHIEVEMENTS", "STORY_CHAPTER_REWARD", "OWN_CHAPTER_REWARD", "STORY_END_REWARD", "STORIES",
         "AI_FEE", "AI_COURIERS", "BUDGETS", "AI_WORDS", "AUTO_HUNGER",
         # 2.36.0: Daily Missions and Daily Achievements
         "DAILY_MISSION_POOL", "DAILY_MISSION_COUNT", "DAILY_MISSION_BONUS", "DAILY_MISSION_SALT",
         "DAILY_ACH_POOL", "DAILY_ACH_COUNT", "DAILY_ACH_BONUS", "DAILY_ACH_SALT", "VARIETY_EVENTS",
         # 2.38.0: Must Do Today
         "MUST_DO", "MUST_COUNT", "MUST_REWARD", "MUST_BONUS"]
with open(out, "w", encoding="utf-8") as f:
    f.write("// Primary owners: Carol Weeks and Joshua Hildebrand\n")
    f.write("// Open World 2.33.0 goals, missions, achievements, stories and Sona AI data, made from goals_story.py "
            "by tools/export_goals.py. Do not edit by hand.\n")
    for n in names:
        f.write(f"const GS_{n} = {json.dumps(getattr(gs, n), ensure_ascii=False)};\n")
print("wrote", out)

# 2.33.0: rooms, the front door and friends who visit, from home_visits.py.
import home_visits as hv  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["BASE_ROOMS", "HOME_LAYOUT", "DEFAULT_LAYOUT", "SPECIAL_ROOMS", "BEDROOM_SOUND", "BATHROOM_SOUND",
              "ROOM_ACTIONS", "DRIVERS", "GUEST_ACTIVITIES", "SURPRISE_CHANCE"]:
        f.write(f"const HV_{n} = {json.dumps(getattr(hv, n), ensure_ascii=False)};\n")

# 2.34.0: the Craft Center, from crafts.py.
import crafts as cr  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["LEVELS", "CLASS_PRICES", "MATERIALS", "SELL_VALUES", "CRAFTS", "COOKING"]:
        f.write(f"const CR_{n} = {json.dumps(getattr(cr, n), ensure_ascii=False)};\n")

# 2.37.0: the Bowling Alley, from bowling.py.
import bowling as bw  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["PIN_X", "PIN_ROW", "ALL_PINS", "AIMS", "POCKET", "POWERS", "GUTTER_X", "BALL_REACH", "LANE_FEE", "SHOE_FEE",
              "OWN_SHOES_PRICE", "OWN_BALL_PRICE", "OWN_BALL_SKILL", "HIGH_GAME", "HIGH_GAME_PRIZE", "PERFECT_PRIZE",
              "WIN_PRIZE", "RIVALS", "PINBALL_PRICE", "PINBALL_REPLAY", "PINBALL_SIDES", "PINBALL_SHOTS", "PINBALL_SLIP",
              "LASER_PRICE", "LASER_ROUNDS", "LASER_WIN", "LASER_PRIZE", "LASER_SPOTS", "KARAOKE_PRICE", "SONGS", "SNACKS"]:
        f.write(f"const BW_{n} = {json.dumps(getattr(bw, n), ensure_ascii=False)};\n")
    f.write(f"const BW_KARAOKE_STEPS = {json.dumps([bw.karaoke_steps(i) for i in range(len(bw.SONGS))], ensure_ascii=False)};\n")
