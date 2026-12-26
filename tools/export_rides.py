#!/usr/bin/env python3
"""2.24.0: make www/rides_data.js from rides_food.py in the Linux game, so both versions have the
same free cars, delivery restaurants, Uber and Lyft rides and driving jobs.

Usage: python3 tools/export_rides.py ../open-world
Primary owners: Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later."""
import json
import os
import sys

src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "open-world"))
sys.path.insert(0, src)
import rides_food as rf  # noqa: E402

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "www", "rides_data.js")
names = ["FREE_CARS", "FREE_CAR_SOUNDS", "GIVEN_CARS", "CORVETTE_68", "CORVETTE_NAME", "CORVETTE_VALUE", "CORVETTE_EV",
         "CORVETTE_EV_SOUND", "TO_ELECTRIC_STEPS", "TO_V8_STEPS", "FOOD_PLACES", "DELIVERY_FEE", "SERVICE_FEE", "TIP",
         "RIDE_OPTIONS", "MIN_FARE", "GIGS", "RIDERS", "DROP_OFFS", "LATE_FREE_CARS"]
with open(out, "w", encoding="utf-8") as f:
    f.write("// Primary owners: Carol Weeks and Joshua Hildebrand\n")
    f.write("// Open World 2.25.0 food delivery, Uber and Lyft data, made from rides_food.py by tools/export_rides.py. Do not edit by hand.\n")
    for n in names:
        f.write(f"const RF_{n} = {json.dumps(getattr(rf, n), ensure_ascii=False)};\n")
print("wrote", out)

# 2.25.0: electric vehicles and the marketplace, from market.py.
import market as mk  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["EVS", "CHARGE_PRICE", "SELL_BIG", "SELL_SMALL", "STARTER_VALUE"]:
        f.write(f"const MK_{n} = {json.dumps(getattr(mk, n), ensure_ascii=False)};\n")
print("added the market lists")

# 2.26.0: the Gas Station, from gas_station.py.
import gas_station as gs  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["ITEMS", "TICKETS"]:
        f.write(f"const GS_{n} = {json.dumps(getattr(gs, n), ensure_ascii=False)};\n")
print("added the gas station lists")

# 2.27.0: the Vape Shop, from vape_shop.py.
import vape_shop as vs  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["DEVICES", "REFILLS", "FLAVORS"]:
        f.write(f"const VS_{n} = {json.dumps(getattr(vs, n), ensure_ascii=False)};\n")
print("added the vape shop lists")

# 2.28.0/2.28.2: home cooking (Cook for Yourself and Your Family), the Coffee Shops, and the Flea Markets and Antique Stores, from cafe_market.py.
import cafe_market as cm  # noqa: E402

with open(out, "a", encoding="utf-8") as f:
    for n in ["HOME_COOK_NAME", "LEVEL_EVERY", "HOME_DISHES", "HOME_KITCHEN_ITEMS", "OLD_CAFE_REFUNDS",
              "PUNCH_FREE", "COFFEE_SHOPS", "MARKETS", "TAB_SCENES"]:
        f.write(f"const CM_{n} = {json.dumps(getattr(cm, n), ensure_ascii=False)};\n")
print("added the cafe, coffee shop and market lists")
