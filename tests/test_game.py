#!/usr/bin/env python3
# Primary owners: Carol Weeks and Joshua Hildebrand
# Tests for Open World for Android. Run with tests/run.sh.
import json
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

WWW = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "www")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []


def check(name, ok, extra=""):
    print(("ok   " if ok else "FAIL ") + name, "" if ok else extra, flush=True)
    if not ok:
        bad.append(name)


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_page(viewport={"width": 400, "height": 860})
    # The test browser must never talk over the player's screen reader.
    pg.add_init_script("try { Object.defineProperty(window, 'speechSynthesis', { value: undefined }); } catch (e) {}")
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "favicon" not in m.text and "404" not in m.text else None)
    pg.on("dialog", lambda d: d.accept())
    pg.goto(f"http://127.0.0.1:{srv.server_port}/index.html")
    js = pg.evaluate
    status = lambda: pg.inner_text("#status")
    # 2.21.0: greetings speak a moment after each tab; they are tested on their own at the end.
    js("data.settings.greetings = false")
    # 2.33.0: goal rewards would change the money the older checks expect; they are tested on their own below.
    js("window.GS_OFF = true")

    def go(n):
        pg.click(f'#tabs button[data-page="{n}"]')

    def key(box, k):
        pg.click(f'#{box} [data-key="{k}"]')

    def answer_quiz(plan):
        """Answer the questions screen. plan: True = right answer, False = wrong, a number = that choice."""
        for want in plan:
            if want is True or want is False:
                right = js("quiz.questions[quiz.choices.length].answer")
                pick = right if want else (right + 1) % 4
            else:
                pick = want
            pg.locator("#quiz-choices button").nth(pick).click()

    def take_job():  # 2.17.0: walk out, get in, start the engine and drive to the gym
        js("trip = null; daily().commute.stage = 'inside'; daily().commute.place = 'home'; destPick = 2; refreshAll()")
        go("drive")
        key("commute-actions", "c-walk_out")
        if js("daily().commute.stage") == "at_vehicle":
            key("commute-actions", "c-get_in"); key("commute-actions", "c-start"); key("commute-actions", "go")

    check("newSave starts at $50,000 minimum with Plane owned and stocked kitchen", js("""(() => {
        const d = newSave();
        return d.money === 50000 && d.plane.owned === true && d.plane.fuel === 100
          && d.inventory.groceries >= 6 && d.inventory.coffee >= 6;
    })()"""))
    pg.fill("#driver-name", "Tester")
    pg.click("#start-game")
    check("players get their money, on the Home screen", js("data.money") == 90467.49 and pg.is_visible("#page-home"))
    check("daily streak paid once on start", js("data.streak.count") == 1 and js("claimDailyStreak(data)") is None)
    check("developers get $800,000,000, once", js("""['Josh','carol Weeks',' CHASE','Kevin'].every(n => {
        const d = newSave(); d.driver = n; const m = d.money; grantMoney(d); grantMoney(d); return d.money === m + 800000000; })"""))
    check("developers with a game going get it once too", js("""(() => {
        const d = newSave(); d.driver = 'Carol'; d.grant = true; d.money = 1000;
        const said = grantMoney(d); grantMoney(d); return said.includes('800,000,000') && d.money === 800001000; })()"""))
    check("other players already paid get nothing more", js("""(() => {
        const d = newSave(); d.driver = 'Alex'; d.grant = true; const m = d.money; return grantMoney(d) === '' && d.money === m; })()"""))
    check("every city has a home with full-size kitchen, coffee pot, and fridge", js("Object.keys(CITIES).every(c => HOMES.some(h => h.city === c && h.desc.includes('Coffee Pot') && h.desc.includes('Fridge')) && PLACE_SOUNDS[c] && Sfx)"))
    js("data.money = 1000; refreshAll()")
    go("bank"); key("bank-actions", "open")
    check("bank says no without home and job", "denied" in status(), status())
    go("home"); key("home-actions", "rent")
    check("rent apartment", js("data.money") == 650 and js("data.home.inside") and js("data.home.fingerprint_enrolled"))
    key("home-actions", "fingerprint")
    check("fingerprint lock check verifies", "Fingerprint verified" in status(), status())
    key("home-actions", "door")
    check("locked fingerprint door denies exit", js("data.home.inside") and "fingerprint lock" in status().lower(), status())
    key("home-actions", "coffee")
    check("full-size kitchen coffee pot brews coffee", js("data.inventory.coffee") == 5 and "Coffee Pot" in status(), status())
    key("home-actions", "fridge")
    check("full-size kitchen fridge opens and uses groceries", js("data.inventory.groceries") == 5 and "Fridge" in status(), status())
    go("mall"); key("mall-actions", "walk-mall"); key("mall-actions", "quick-groceries"); key("mall-list", "espresso_kit")
    check("mall shopping and grocery restock work", js("data.inventory.groceries") == 17 and js("data.inventory.coffee") == 15 and js("data.inventory.mall_items.includes('espresso_kit')"), status())
    go("combat"); key("combat-gear", "gear-boxing_gloves"); key("combat-actions", "train"); key("combat-opponents", "fight-sparring_partner")
    check("combat fight starts", js("!!data.combat.active") and "Round 1" in status(), status())
    money_pre_fight = js("data.money")
    for _ in range(12):
        if not js("!!data.combat.active"):
            break
        if js("data.combat.combo >= 2 && data.combat.stamina >= 25"):
            key("combat-actions", "finisher")
        elif js("data.combat.active.intent === 'guard' && data.combat.stamina >= 22"):
            key("combat-actions", "kick")
        elif js("data.combat.stamina >= 10"):
            key("combat-actions", "jab")
        else:
            key("combat-actions", "block")
    check("combat victory awards cash and wins", js("data.combat.wins") >= 1 and js("data.combat.active") is None and js("data.money") > money_pre_fight, status())
    key("combat-actions", "rest")
    check("combat rest restores full HP and stamina", js("data.combat.hp === data.combat.max_hp && data.combat.stamina === 100"), status())
    check("no separate Plane screen", pg.locator('#tabs button[data-page="plane"]').count() == 0 and pg.locator("#page-travel #plane-list").count() == 1)
    go("travel"); key("plane-actions", "plane-start"); key("plane-list", "fly-Ironport")
    check("starter plane flies immediately to another town", js("data.city") == "Ironport" and js("data.plane.flights") == 1, status())
    js("flyPlane('Maple Ridge', false); data.money = 650; data.home.inside = true; data.home.room = 0; refreshAll()")
    go("jobs"); take_job()
    check("cannot drive while inside", js("trip") is None and "inside" in status(), status())
    go("jobs"); key("work-list", "it_desktop_support"); answer_quiz([True, True, True, True]); key("work-list", "shift")
    check("work pays cash", js("data.money") == 950, status())
    go("bank"); key("bank-actions", "open")
    check("bank opens", js("data.bank.opened"))
    key("bank-actions", "dep")
    check("deposit", js("data.bank.checking") == 125 and js("data.money") == 850)
    go("jobs"); key("work-list", "shift")
    check("pay goes to the bank", js("data.bank.checking") == 425)
    go("store"); key("store-list", "phone_flip"); key("store-list", "marriage_license")
    go("bank"); key("phone-actions", "call-ray")
    check("phone call", "Uncle Ray" in status())
    key("phone-actions", "text-boss")
    check("text", "Dispatch" in status())
    go("friends"); key("friends-list", "Maya-add"); key("friends-list", "Maya-marry")
    check("marry", js("data.spouse") == "Maya")
    go("home"); key("home-actions", "door")
    check("locked door keeps you in", js("data.home.inside"))
    key("home-actions", "lock"); key("home-actions", "door")
    go("jobs"); take_job()
    check("cannot drive with door unlocked", js("trip") is None and "unlocked" in status(), status())
    go("home"); key("home-actions", "smoke"); key("home-actions", "drink"); key("home-actions", "lock")

    # Focus stays on the same button after a refresh.
    pg.focus('#home-actions [data-key="lock"]'); js("refreshAll()")
    check("focus is kept", js("document.activeElement.dataset.key") == "lock")

    # A bot drives a whole trip. It obeys limits and red lights, and stops at the depot.
    js("""() => { window.bot = () => {
        let n = 0, t = trip;
        while (trip === t && t && n++ < 60000) {
          t.hornCool = 0;
          const lim = t.limitAt(t.pos + 60), left = t.length - t.pos;
          let want = Math.min(lim, t.limitAt(t.pos), t.topSpeed());
          const lt = t.lights.find(l => !l.done && l.pos > t.pos - 12 && l.state !== "green");
          if (lt && lt.pos - t.pos < 130) want = lt.pos - t.pos > 60 ? 25 : 0;
          if (left < 300) want = Math.min(want, 40);
          if (left < 120) want = 0;
          const near = t.roadworks.some(([s, e]) => s - 400 < t.pos && t.pos < e);
          if (t.lane === 0 && near) t.changeLane(1);
          t.target = want;
          const ev = []; t.update(0.05, ev); handleEvents(ev);
        }
        return n;
      }; }""")
    go("jobs"); take_job()
    check("job starts", js("!!trip") and pg.is_visible("#controls"), status())
    pg.wait_for_timeout(500)
    # 2.23.0: no manual driving buttons; the car drives itself.
    check("no manual driving buttons", all(pg.locator("#" + c).count() == 0 for c in
          ["c-faster", "c-fast20", "c-slow20", "c-slower", "c-brake", "c-left", "c-right", "c-pass", "c-fuel"]))
    for c in ["c-ahead", "c-traffic", "c-horn", "i-speed", "i-law", "i-dest"]:
        pg.click("#" + c)
    js("trip.target = 0; trip.speed = 0")
    pg.click("#c-out")
    check("get out", js("trip.outside") and pg.is_visible("#walk-controls") and not pg.is_visible("#controls"))
    pg.click("#w-forward"); check("walk", "Front left" in status(), status())
    pg.click("#w-smoke"); pg.click("#w-in")
    check("get in", not js("trip.outside") and pg.is_visible("#controls"))
    js("paused = true"); money0 = js("data.money"); js("bot()")
    check("drive arrives at the gym", js("trip") is None and js("daily().commute.place") == "gym"
          and js("daily().commute.stage") == "running" and "arrived" in status(), status())
    check("the drive wears the car", js("carState(data.truck).oil") < 100)
    go("drive"); key("commute-actions", "c-turn_off"); key("commute-actions", "c-get_out"); key("commute-actions", "c-walk_in")
    check("park and walk in", js("daily().commute.stage") == "inside" and "walk from the parking lot" in status(), status())

    # 2.24.0: no Driving School; everyone has a Driver's License, a CDL and five free cars.
    check("no Driving School screen", pg.locator('#tabs button[data-page="school"]').count() == 0 and pg.locator("#page-school").count() == 0)
    check("everyone has a license and a CDL", js("data.licenses.drivers === true && data.school.cdl === true"))
    check("free cars in the garage", js("""['Chevy Camaro', 'Cadillac DeVille', 'Dodge Viper', '1967 Chevy Impala', 'Chevy Nova']
        .every(n => data.owned.includes(TRUCKS.findIndex(t => t.name === n)))"""))
    check("free cars are last, same as the computer", js("TRUCKS.slice(-14, -9).map(t => t.name).join()") == "Cadillac DeVille,Dodge Viper,1967 Chevy Impala,Chevy Nova,1968 Chevy Corvette Stingray")
    check("electric vehicles are last, same as the computer", js("TRUCKS.slice(-9, -1).map(t => t.name).join()") == "Tesla Model 3,Tesla Model Y,Chevy Bolt EV,Nissan Leaf,Ford Mustang Mach-E,Ford F-150 Lightning,Hyundai Ioniq 5,Rivian R1T")
    check("the black Trans Am is at the very end, same as the computer", js("TRUCKS[TRUCKS.length - 1].name") == "1977 Pontiac Trans Am" and js("data.owned.includes(TRUCKS.length - 1)"))
    check("an old save gets them too", js("""(() => { const d = { owned: [0], licenses: {}, school: {} }; giveEveryone(d);
        return d.owned.length === 7 && d.owned.includes(TRUCKS.length - 1) && TRUCKS[TRUCKS.length - 1].name === '1977 Pontiac Trans Am' && TRUCKS[TRUCKS.length - 1].sound === 'veh_transam' && giveEveryone(d).length === 0 && d.licenses.drivers; })()"""))
    # Food delivery, Uber and Lyft (the waits are shortened for the test).
    money_before = js("data.money")
    js("window.RF_WAIT_MS = 50; window.HV_STEP_MS = 10; data.money = 500; daily().hunger = 10; rfPlace = 3; trip = null; daily().commute.place = 'home'")
    go("delivery"); js("refreshAll()")
    check("delivery screen", pg.is_visible("#page-delivery") and "Burger Barn" in pg.inner_text("#rf-food"))
    key("rf-food", "item0"); pg.wait_for_timeout(300)
    # 2.33.0: each step is told, then the doorbell rings; answering the door gets the food.
    check("told what is happening with the order", "is cooking your" in js("data.notifications.map(n => n.text).join(' ')"))
    check("doorbell rings for the food", "Ding dong" in status() and js("daily().hunger") == 10, status())
    go("rooms"); key("rooms-door", "answer")
    check("food is delivered and eaten", js("daily().hunger") > 10 and "Burger Barn" in status() and "Your order was successful" in status(), status())
    go("delivery")
    js("data.home.inside = false; data.home.locked = true; daily().commute.place = 'home'; daily().commute.stage = 'inside'; rfRide = 3; rfDest = 2; refreshAll()")
    m = js("data.money"); key("rf-ride", "book"); pg.wait_for_timeout(300)
    check("Lyft ride to the gym", js("daily().commute.place") == "gym" and js("data.money") < m, status())
    m = js("data.money"); key("rf-gig", "quick"); pg.wait_for_timeout(300)
    check("quick Uber trip pays", js("data.money") > m and js("data.rides_food.gigs.uber") == 1, status())
    js("rfGig = 2; data.fuel = truckStats().tank; refreshAll()"); key("rf-gig", "take")
    check("Uber Eats trip starts and drives itself", js("trip && trip.job.gig") == "ubereats", status())
    m = js("data.money")
    gig = js("""(() => { const t = trip; let n = 0;
        while (trip === t && t && n++ < 60000) { const ev = []; t.update(0.05, ev); handleEvents(ev); }
        return [trip === null, data.rides_food.gigs.ubereats]; })()""")
    check("the Uber Eats trip pays when you arrive", gig == [True, 1] and js("data.money") > m, str(gig))
    # 2.24.1: every free car has its own engine recording, and the screen has its own sound.
    check("free cars have their own engine sounds", js("""async () => {
        const kinds = ['Chevy Camaro', 'Cadillac DeVille', 'Dodge Viper', '1967 Chevy Impala', 'Chevy Nova', '1968 Chevy Corvette Stingray']
            .map(n => TRUCKS.find(t => t.name === n).sound);
        if (new Set(kinds).size !== 6 || !kinds.every(k => k.startsWith('veh_'))) return false;
        const files = kinds.flatMap(k => [k, k + '_loop']).concat(['page_delivery']);
        return (await Promise.all(files.map(async f => (await fetch(`sounds/${f}.wav`)).ok))).every(Boolean); }"""))
    check("delivery screen has its own background", js("DAILY_TAB_SCENES.delivery[0]") == "page_delivery")
    # A home comes with a navy blue 1968 Corvette with its V8 (2.25.0); convert it to electric and back.
    js("trip = null; data.money = 10000000; data.home.inside = false; refreshAll()")
    cv = js("corvetteIndex()")
    js("buyHome(HOMES.find(h => h.id !== 'apt' && !data.home.owned.includes(h.id)))")
    check("a home comes with the Corvette, first in the garage", js("data.owned[0]") == cv and js("data.corvette68.built"))
    go("garage")
    check("Corvette is first in the garage", pg.locator("#dealer button").first.get_attribute("data-key") == f"t{cv}")
    t0 = js("data.truck"); key("dealer", f"t{cv}")
    check("it comes with its V8", js("data.truck") == cv and js("truckDef().sound") == "veh_corvette68", status())
    js(f"data.truck = {t0}; refreshAll()")
    for _ in range(js("RF_TO_ELECTRIC_STEPS.length")):
        key("rf-corvette", "step")
    check("converted to electric", js("data.corvette68.electric") and "electric now" in status(), status())
    key("dealer", f"t{cv}")
    check("drive the electric Corvette", js("truckDef().sound") == "veh_corvette68_ev" and js("isElectricNow()"), status())
    js("data.fuel = 5"); m = js("data.money"); js("townRefuel()")
    check("charge the electric Corvette", "charging station" in status() and m - js("data.money") < 100, status())
    js(f"data.truck = {t0}; refreshAll()")
    for _ in range(js("RF_TO_V8_STEPS.length")):
        key("rf-corvette", "step")
    check("V8 back in", not js("data.corvette68.electric"), status())
    # 2.25.0: Electric Vehicles and Marketplace.
    go("market")
    bolt = js("TRUCKS.findIndex(t => t.name === 'Chevy Bolt EV')")
    check("electric vehicles have their own sounds", js("""async () => {
        const ks = MK_EVS.map(e => 'veh_ev_' + e[0]).flatMap(k => [k, k + '_loop']).concat(['page_market', 'veh_corvette68_ev']);
        return (await Promise.all(ks.map(async f => (await fetch(`sounds/${f}.wav`)).ok))).every(Boolean); }"""))
    m = js("data.money"); key("mk-evs", f"ev{bolt}")
    check("buy a Chevy Bolt", js("data.truck") == bolt and js("data.money") < m, status())
    js(f"data.truck = {t0}; refreshAll()")
    m = js("data.money"); key("mk-evs", f"evsell{bolt}")
    check("sell the Bolt", bolt not in js("data.owned") and js("data.money") > m, status())
    viper = js("TRUCKS.findIndex(t => t.name === 'Dodge Viper')")
    js("data.inventory.mall_items = [MALL_ITEMS[0].id]; data.combat.gear = ['boxing_gloves']; data.home.furniture = ['couch']; refreshAll()")
    n = pg.locator("#mk-sell button").count()
    m = js("data.money"); key("mk-sell", f"s-veh:{viper}")
    check("sell the Viper", viper not in js("data.owned") and js("data.money") > m and pg.locator("#mk-sell button").count() == n - 1, status())
    check("a sold free car stays sold", viper not in js("(() => { const d = { owned: [0], market: { sold_given: ['Dodge Viper'] }, home: {} }; giveEveryone(d); return d.owned; })()"))
    for k in ("s-mall:" + js("MALL_ITEMS[0].id"), "s-gear:boxing_gloves", "s-furn:couch"):
        m = js("data.money"); key("mk-sell", k)
        check("sell " + k, js("data.money") > m, status())
    # 2.25.1: brass knuckles, and real, clear fight sounds.
    js("data.money = 100000; refreshAll()")
    p0 = js("combatBonuses().punch"); js("buyCombatGear(COMBAT_GEAR.find(g => g.id === 'brass_knuckles'))")
    check("brass knuckles add 6 to punches", js("combatBonuses().punch") == p0 + 6 and "Brass Knuckles" in status(), status())
    check("brass knuckle sounds are there", js("""async () => (await Promise.all(['brass_on', 'brass_punch', 'brass_punch_2', 'punch_6', 'kick_3', 'heavy_hit_2']
        .map(async f => (await fetch(`sounds/${f}.wav`)).ok))).every(Boolean)"""))
    # 2.26.0: the Gas Station and a cab to work.
    js("window.RF_WAIT_MS = 50; data.money = 1000; refreshAll()")
    go("gas")
    check("gas station screen", pg.is_visible("#page-gas") and "Lotto" in pg.inner_text("#page-gas") and js("DAILY_TAB_SCENES.gas[0]") == "page_gas")
    d0 = js("data.inventory.drinks"); key("gas-store", "g-beer6")
    check("buy a six-pack", js("data.inventory.drinks") == d0 + 6, status())
    for g in ("g-chips", "g-candy", "g-cigs", "g-lighter"):
        m = js("data.money"); key("gas-store", g)
        check("buy " + g, js("data.money") < m, status())
    n0 = js("data.gas_station.tickets"); key("gas-lotto", "t-millionaire"); pg.wait_for_timeout(200)
    check("scratch a lotto ticket", js("data.gas_station.tickets") == n0 + 1 and "scratch the Millionaire Maker" in status(), status())
    check("tickets pay back about half", js("GS_TICKETS.every(t => { const b = t.prizes.reduce((a, [p, c]) => a + p * c, 0) / t.price; return b > 0.45 && b < 0.8; })"))
    js("data.home.inside = false; data.home.locked = true; daily().commute.place = 'home'; daily().commute.stage = 'inside'; data.employment.hired = true; refreshAll()")
    go("office"); m = js("data.money"); key("office-cab", "cab"); pg.wait_for_timeout(300)
    check("cab to work", js("daily().commute.place") == "work" and js("daily().commute.at_work_day") and js("data.money") < m, status())
    check("tab backgrounds are on the sound list", js("['page_delivery', 'page_market', 'page_gas'].every(n => Sfx.NAMES ? Sfx.NAMES.includes(n) : true)"))
    js("window.RF_WAIT_MS = undefined")
    # 2.27.0: the Vape Shop. Buying a vape replaces smoking.
    js("data.money = 1000; data.home.inside = true; refreshAll()")
    go("vape")
    check("vape shop screen", pg.is_visible("#page-vape") and "Vape Shop" in pg.inner_text("#page-vape") and js("DAILY_TAB_SCENES.vape[0]") == "page_vape")
    s0 = js("data.inventory.smokes")
    js("doSmoke()")
    check("smoking before a vape", js("data.inventory.smokes") == s0 - 1, status())
    key("vape-flavors", "f1")
    check("pick mango", js("data.vape_shop.flavor") == "Mango", status())
    key("vape-shelf", "r-pods")
    check("pods need a pod vape", js("data.vape_shop.puffs") == 0 and "pod vape first" in status(), status())
    key("vape-shelf", "d-pod")
    check("buy a pod vape", js("vaping()") and "replaces smoking" in status(), status())
    key("vape-shelf", "r-pods")
    check("buy pods", js("data.vape_shop.puffs") == 100, status())
    s0 = js("data.inventory.smokes"); js("doSmoke()")
    check("K vapes now", js("data.vape_shop.puffs") == 99 and js("data.inventory.smokes") == s0 and "Mango" in status(), status())
    go("home")
    check("home button says vape", "Have a vape" in pg.inner_text("#home-actions"), pg.inner_text("#home-actions")[:300])
    go("vape"); key("vape-shelf", "toggle"); js("doSmoke()")
    check("back to cigarettes", js("data.inventory.smokes") == s0 - 1 and not js("vaping()"), status())
    # 2.29.0: Aqua Sona and Sona Cleaning Services, next to the Home Office (Ctrl+U).
    js("trip = null; task = null; data.employment.hired = false; refreshAll()")
    go("cleaning")
    check("cleaning screen", pg.is_visible("#page-cleaning") and "Aqua Sona and Sona Cleaning Services" in pg.inner_text("#page-cleaning")
          and js("DAILY_TAB_SCENES.cleaning[0]") == "page_office")
    check("six jobs", js("EMPLOYMENT_ROLES.filter(r => r.category === 'cleaning').length") == 6
          and js("JOB_CATEGORIES.some(c => c[0] === 'cleaning')") and "cottage" not in pg.inner_text("#page-cleaning").lower())
    key("cleaning-list", "shift")
    check("no cleaning shift before hired", js("task") is None and "first" in status(), status())
    key("cleaning-list", "hire-aqua_installer"); answer_quiz([True, True, True, True])
    check("hired by Aqua Sona", js("data.employment.employer") == "Aqua Sona", status())
    # 2.29.3: Aqua Sona works from home too, with its own steps.
    js("daily().home_office = true; daily().computer_on = true; daily().commute.place = 'home'; daily().commute.stage = 'inside'; refreshAll()")
    sh0 = js("data.employment.shifts")
    key("cleaning-list", "wfh")
    check("Aqua Sona work from home", pg.is_visible("#page-office") and js("task && task.title") == "Work from home shift"
          and "Aqua Sona service portal" in js("task.steps[0].prompt"), status())
    for i in range(6):
        key("task-office", f"st-{i}")
    check("Aqua Sona work from home paid", js("data.employment.shifts") == sh0 + 1, status())
    go("cleaning")
    check("old pool job becomes water filtration", js("""(() => {
        const e = { hired: true, role_id: 'aqua_pool_tech' }; const r = CJ_ROLES.find(x => x.id === CJ_OLD_AQUA_IDS[e.role_id]);
        return r.title; })()""") == "Water Filtration Service Technician")
    sh = js("data.employment.shifts")
    key("cleaning-list", "shift")
    check("cleaning shift starts", js("task && task.page") == "cleaning", status())
    for i in range(6):
        key("task-cleaning", f"st-{i}")
    check("Aqua Sona shift paid", js("data.employment.shifts") == sh + 1 and js("task") is None and "earned" in status(), status())
    key("cleaning-list", "hire-sona_house_cleaner"); answer_quiz([True, True, True, True])
    check("hired by Sona Cleaning Services", js("data.employment.employer") == "Sona Cleaning Services", status())
    key("cleaning-list", "shift")
    for i in range(7):
        key("task-cleaning", f"st-{i}")
    check("Sona Cleaning shift paid", js("data.employment.shifts") == sh + 2, status())
    # 2.29.4: work at the Vape Shop right on its own screen.
    js("window._empBefore = JSON.parse(JSON.stringify(data.employment))")
    go("vape")
    check("Vape Shop has a work section", "Work at the Vape Shop" in pg.inner_text("#page-vape")
          and js("SJ_VAPE_ROLES.length") == 2)
    key("vape-work", "hire-vape_associate"); answer_quiz([True, True, True, True])
    check("hired at The Vape Shop", js("data.employment.employer") == "The Vape Shop" and "Your job" in pg.inner_text("#vape-work"), status())
    vs = js("data.employment.shifts")
    key("vape-work", "shift")
    check("Vape Shop shift starts", js("task && task.page") == "vape", status())
    for i in range(7):
        key("task-vape", f"st-{i}")
    check("Vape Shop shift paid", js("data.employment.shifts") == vs + 1 and js("task") is None and "earned" in status(), status())
    js("data.employment = window._empBefore; save(); refreshAll()")
    go("home"); pg.keyboard.press("Control+u")
    check("Ctrl+U opens the cleaning screen", pg.is_visible("#page-cleaning"))
    js("data.life.energy = 100; daily().home_office = false; daily().computer_on = false; daily().wfh_shifts = 0; refreshAll()")   # leave things as later tests expect
    # 2.29.1: jobs at the Vape Shop and the coffee shops, in their own group on the Jobs screen.
    grp = js("EMPLOYMENT_ROLES.filter(r => roleCategory(r) === 'coffee_vape').map(r => r.employer)")
    check("vape and coffee jobs group", js("JOB_CATEGORIES.some(c => c[0] === 'coffee_vape')") and "The Vape Shop" in grp
          and all(n in grp for n in ["Maple Ridge Coffee House", "Copper Kettle Roastery", "Lighthouse Espresso Bar",
                                     "Blue Heron Tea and Coffee", "Night Owl Coffee", "Sugar Pine Bakery Cafe"]), str(grp))
    js("trip = null; task = null; jobCat = 'coffee_vape'; refreshAll()")
    go("jobs")
    check("group shows on the Jobs screen", "Vape Shop Sales Associate" in pg.inner_text("#page-jobs"), pg.inner_text("#page-jobs")[:400])
    key("work-list", "vape_associate"); answer_quiz([True, True, True, True])
    check("hired at The Vape Shop", js("data.employment.employer") == "The Vape Shop", status())
    js("jobCat = 'all'; refreshAll()")
    # 2.28.2: Cook for Yourself and Your Family on the Kitchen screen; 2.28.0: Coffee Shops, Flea Markets and Antique Stores.
    cash0 = js("data.money = 5000; data.city_life.pay_with = 'cash'; data.money")
    fam0 = js("JSON.stringify([data.spouse || null, data.children || []])")
    js("data.spouse = 'Josh'; data.children = [{name: 'Lily', days: 150, care: 70}]")
    go("kitchen")
    js("daily().commute.place = 'work'; daily().commute.stage = 'inside'")
    key("cafe-list", "next")
    check("home cooking needs home", "inside at home" in status() and not js("data.home_cook.request"), status())
    js("daily().commute.place = 'home'; daily().commute.stage = 'inside'")
    key("cafe-list", "next")
    check("someone at home is hungry", js("!!data.home_cook.request") and ("making yourself" in status() or "comes into the kitchen" in status()), status())
    key("cafe-list", "make")
    check("cooking starts, groceries paid", js("task && task.page") == "kitchen" and js("data.money") < cash0
          and pg.locator("#task-kitchen button").count() >= 2, status())
    js("(() => { let n = 0; while (task && n++ < 40) taskPress(task.steps[task.pos].key); })()")
    check("food on the table", js("data.home_cook.dishes") >= 1 and js("data.home_cook.stars") == 3 and "stars" in status(), status())
    js("data.children[0].care = 70; data.home_cook.family_meals = 0; data.home_cook.request = {who: 'child', name: 'Lily', items: ['cocoa']}")
    key("cafe-list", "make")
    js("taskPress('__wrong__')")
    js("(() => { let n = 0; while (task && n++ < 40) taskPress(task.steps[task.pos].key); })()")
    check("cooking for a child", "Lily likes it" in status() and js("data.children[0].care") == 73 and js("data.home_cook.family_meals") == 1, status())
    check("no coffee for children", js("homeDishes(false).every(m => !m.grown_up)") and js("household().map(p => p.name).join()") == "You,Josh,Lily")
    key("cafe-upgrades", "u-espresso")
    check("espresso machine at home", js("data.home_cook.items.includes('espresso')") and "latte" in pg.inner_text("#cafe-info"), status())
    check("no cafe words on the kitchen screen", "cafe" not in pg.inner_text("#cafe-info").lower() and "customer" not in pg.inner_text("#page-kitchen").lower())
    old = js("(() => { const d = {money: 10, cafe: {served: 12, stars: 30, upgrades: ['espresso', 'lights', 'tip_jar']}}; homeCookState(d); return [d.money, d.home_cook.dishes, d.home_cook.items.join(), 'cafe' in d]; })()")
    check("old cafe saves move over", old == [105, 12, "espresso", False], str(old))
    js(f"(() => {{ const f = JSON.parse({json.dumps(fam0)}); data.spouse = f[0]; data.children = f[1]; save(); }})()")
    go("coffee")
    check("coffee shops screen", pg.is_visible("#page-coffee") and pg.locator("#coffee-shops button").count() == 6)
    key("coffee-shops", "s-night_owl")
    c0 = js("data.money")
    key("coffee-menu", "i-night_owl-0")
    check("order coffee", "Night Owl Midnight Blend" in status() and js("data.money") < c0
          and js("data.coffee_shops.punch.night_owl") == 1, status())
    go("fleamarket")
    check("markets screen", pg.is_visible("#page-fleamarket") and pg.locator("#flea-markets button").count() == 5
          and pg.locator("#flea-vendors button").count() == 6)
    key("flea-markets", "m-grandfather_oak"); key("flea-vendors", "v-grandfather_oakparlor")
    key("flea-items", "offer-grandfather_oak-parlor-0")
    check("make an offer", "agrees" in status() and "your deal" in pg.inner_text("#flea-items"), status())
    key("flea-items", "buy-grandfather_oak-parlor-0")
    check("buy an antique", "delivered to your home" in status() and
          pg.locator('#flea-items [data-key="sold-grandfather_oak-parlor-0"]').count() == 1, status())
    key("flea-markets", "m-riverside"); key("flea-vendors", "v-riversidebargain_barrel")
    key("flea-items", "offer-riverside-bargain_barrel-0")
    check("firm prices", "firm" in status(), status())
    check("market items match the Linux game", js("CM_MARKETS.reduce((a, m) => a + m.vendors.reduce((b, v) => b + v.items.length, 0), 0)") == 192)
    check("cannot sell the home you live in", pg.locator(f'#mk-sell [data-key="s-home:{js("data.home.active")}"]').count() == 0)
    js(f"window.RF_WAIT_MS = undefined; data.money = {money_before} + 1050")   # what the old driving lessons paid
    # 2.23.0: nobody at the wheel. The car drives itself to the gym, with no fines or crashes.
    js("data.home.inside = false; data.home.locked = true; daily().commute.place = 'home'; daily().commute.stage = 'running'; destPick = 2; data.fuel = 60; trip = null")
    js("startCommute(false)")
    alone = js("""(() => { const t = trip; let n = 0, fines = 0, crashes = 0;
        while (trip === t && t && n++ < 60000) { const ev = []; t.update(0.05, ev); fines = t.fines; crashes = t.crashes; handleEvents(ev); }
        return [trip === null, fines, crashes, daily().commute.place]; })()""")
    check("the car drives itself to the gym", alone == [True, 0, 0, "gym"], str(alone))
    check("no CDL lessons or delivery jobs left", not js("SCHOOL_LESSONS.some(l => l.id === 'cdl' || l.id === 'written')")
          and not js("EMPLOYMENT_ROLES.some(r => r.id === 'freight' || r.id === 'courier')"))

    # Crime and punishment, with the dice fixed.
    js("data.home.inside = false; data.home.locked = true; data.law.wanted = 0; refreshAll()")
    js("breakIn(STREET_VEHICLES[4], 0.99)"); js("hotwire(STREET_VEHICLES[4], 0.99)")
    check("steal a car", js("truckDef().sound") == "corvette" and js("data.law.wanted") == 1)
    js("breakIn(STREET_VEHICLES[0], 0)")
    check("alarm raises wanted level", js("data.law.wanted") == 2)
    js("hotwire(STREET_VEHICLES[0], 0)")
    check("arrested", js("data.law.in_jail") and js("data.stolen_vehicle") is None and pg.is_visible("#page-jail"))
    go("jobs"); take_job()
    check("no driving in handcuffs", js("trip") is None)
    go("jail"); key("jail-actions", "serve"); key("jail-actions", "court"); key("court-actions", "guilty")
    check("court frees you", not js("data.law.in_jail"))
    key("court-actions", "tickets"); check("tickets paid", js("data.law.tickets") == 0, status())
    js("arrest('a test', 'Test', 100, 2)"); pg.wait_for_timeout(3200)
    check("jail time passes", not js("data.law.in_jail"))
    # Arrest in the middle of a drive.
    go("jobs"); take_job(); js("data.law.wanted = 2; handleEvents([['light_fine', 'x']])")
    check("arrest ends the drive", js("trip") is None and js("data.law.in_jail"), status())
    js("pleadGuilty()")

    # Closing the app in the middle of a drive loses nothing.
    take_job(); js("save()")
    pg.reload()
    check("save survives closing", js("data.spouse") == "Maya" and js("trip") is None)
    take_job(); pg.click("#i-abandon")
    check("end a drive", js("trip") is None and "pull over" in status(), status())
    for n in ["drive", "jobs", "home", "store", "mall", "combat", "bank", "friends", "garage", "delivery", "jail", "court", "map", "stats", "settings", "help",
              "notifications", "streak", "pregnancy", "build", "pets", "classes", "lifepulse", "town", "restaurants", "travel", "fun", "library", "marina", "arcade",
              "mechanic", "gym", "kitchen", "office"]:
        go(n)
        blank = js("[...document.querySelectorAll('button')].filter(b => b.offsetParent && !(b.textContent.trim() || b.ariaLabel)).length")
        check("screen " + n, pg.is_visible("#page-" + n) and blank == 0)
    js("Sfx.unlock()")
    for _ in range(20):    # 2.27.0: 431 sounds, some of them long mall scenes
        pg.wait_for_timeout(500)
        got, _of, total = js("Sfx.loaded()").split(" ")
        if got == total:
            break
    check("all sounds load", js("Sfx.loaded()") == "431 of 431", js("Sfx.loaded()"))
    js("data.home.inside = true; data.home.room = 0; trip = null")
    js("for (let i = 0; i < 4; i++) walkRoom()"); js("useFurniture('computer')"); pg.wait_for_timeout(1000)
    js("trip = {rain: true, outside: false}; weatherSounds(20); trip = null; Sfx.engineOff(); Sfx.hush('room')")
    js("for (const k of ['truck','car','chevy','ford','corvette']) Sfx.engine(50, 1, true, k); Sfx.engineOff()")
    check("every sound the game asks for exists", js("""async () => {
        const src = await (await fetch('life.js')).text() + await (await fetch('life2.js')).text() + await (await fetch('classes.js')).text() + await (await fetch('game.js')).text() + await (await fetch('sounds.js')).text();
        const names = [...src.matchAll(/(?:sfx|play)\\("([a-z_]+)"/g)].map(m => m[1]);
        const res = await Promise.all([...new Set(names)].map(async n => (await fetch(`sounds/${n}.wav`)).ok ? '' : n));
        return res.filter(Boolean).join();
    }""") == "")
    # ---- 2.8.0: friend requests, pregnancy, building, pets, routine, everyday sounds
    js("show('friends'); data.friends = []; data.spouse = null; refreshAll()")
    js("sendFriendRequest(DEFAULT_PLAYERS[2])")
    check("friend request sent", js("data.friend_requests.sent.length") == 1)
    js("acceptSentRequest(DEFAULT_PLAYERS[2].name)")
    check("friend request accepted", js("data.friends.includes(DEFAULT_PLAYERS[2].name)") and js("unreadCount(data)") > 0)
    check("everyone who joined listed", "(you)" in pg.inner_text("#joined-list"))
    js("data.spouse = 'Maya'; data.money = 500000; show('pregnancy'); refreshAll()")
    pg.click('#preg-actions button[data-key="days"]')
    check("quick pregnancy started", js("data.pregnancy.active && data.pregnancy.mode === 'days'"))
    weeks = js("""[0,1,2,3,4,5,6,7,8,9].map(d => { const p = {...data.pregnancy, start: todayStr(new Date(localDate().getTime() - d * 864e5 - 36e5*0))};
        const g = pregnancyProgress(p); return [g.trimester, g.month, g.ready]; })""")
    check("9 days: 3 days per trimester, 1 day per month", [w[0] for w in weeks[:9]] == [1,1,1,2,2,2,3,3,3]
          and [w[1] for w in weeks[:9]] == list(range(1, 10)) and weeks[9][2] and not weeks[8][2], str(weeks))
    js("data.pregnancy.start = todayStr(new Date(localDate().getFullYear(), localDate().getMonth(), localDate().getDate() - 6)); refreshAll()")
    pg.click('#preg-actions button[data-key="appt"]'); pg.click('#preg-actions button[data-key="crave"]')
    pg.click('#preg-actions button[data-key="talk"]'); pg.click('#preg-actions button[data-key="kick"]')
    pg.fill("#baby-name", "Rosie"); pg.click('#preg-actions button[data-key="suggest"]')
    check("appointment, craving, names, kicks", js("data.pregnancy.done_appts.length === 1 && data.pregnancy.craving_fed && data.pregnancy.names.length === 2 && data.pregnancy.kicks === 1"))
    js("data.pregnancy.start = todayStr(new Date(localDate().getFullYear(), localDate().getMonth(), localDate().getDate() - 9)); refreshAll()")
    pg.click('#preg-actions button[data-key="birth"]')
    check("baby born", js("data.children.length") == 1 and js("data.children[0].name") == "Rosie")
    js("show('pets')"); pg.click('#shelter-list button[data-key="Buddy"]')
    m = js("data.money"); pg.click('#pets-care button[data-key="feed"]')
    check("pet adopted, feeding pays $800", js("data.pets.length") == 1 and js("data.money") == m + 800)
    m = js("data.money"); pg.click('#groomer-list button[data-key="bath"]'); pg.click('#vet-list button[data-key="checkup"]')
    check("groomer and vet pay $800 each", js("data.money") == m + 1600 - 40 - 75)
    js("show('build')"); pg.click('#build-lots button[data-key="farm"]')
    for _ in range(6): pg.click('#build-actions button[data-key="work"]')
    check("farm built", js("data.builds[0].done") and js("data.home.owned.includes(data.builds[0].id)"))
    pg.click('#build-actions button[data-key="plant"]')
    js("data.builds[0].fields.forEach(f => { f.ready_at = 0; })"); m = js("data.money")
    pg.click('#build-actions button[data-key="harvest"]')
    check("harvest sells crops", js("data.money") == m + 300)
    pg.click('#build-actions button[data-key="move"]')
    check("moved into built farm", js("data.home.active === data.builds[0].id"))
    js("show('home'); data.home.inside = true; data.home.apt_rented = true; refreshAll()")
    for k in js("DAILY_ROUTINE.map(r => r.id)"):
        pg.click(f'#routine-actions button[data-key="r-{k}"]')
    check("daily routine done", "All done" in pg.inner_text("#routine-info"))
    picks = js("""(() => { const s = new Set(); let x = 1; const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 300; i++) s.add(everydayLifeSound(new Date(2026, 11, 13, 9, 30), 'Maple Ridge', r)); return [...s]; })()""")
    check("Sunday morning sounds", "life_church_bells" in picks and "life_playground" in picks, str(picks))
    # ---- 2.9.0: archery classes and college
    js("data.money = 500000; data.archery = newArchery(); data.college = newCollege(); show('classes'); refreshAll()")
    check("archery classes listed", js("document.querySelectorAll('#archery-classes button').length") == 6)
    pg.click('#archery-classes button[data-key="draw"]')
    check("locked class refused", "Pass Archery 1" in status(), status())
    pg.click('#archery-classes button[data-key="safety"]')
    check("archery class started", js("data.archery.end !== null") and "Arrow 1 of 6" in status(), status())
    for _ in range(6):
        aim = {-1: "right", 0: "center", 1: "left"}[js("data.archery.end.drift")]
        pg.click(f'#archery-shoot button[data-key="{aim}"]')
    check("passed Archery 1 by aiming into the wind", js("data.archery.passed") == 1, status())
    check("shoot buttons hidden after the end", js("document.querySelectorAll('#archery-shoot button').length") == 0)
    pg.click('#college-majors button[data-key="justice"]')
    check("enrolled in criminal justice", js("data.college.major") == "justice")
    m = js("data.money"); pg.click('#college-actions button[data-key="pay"]')
    check("tuition paid", js("data.money") == m - 1500)
    for _ in range(3): pg.click('#college-actions button[data-key="lecture"]')
    pg.click('#college-actions button[data-key="exam"]')
    check("exam answers shown and focused", js("document.querySelectorAll('#exam-answers button').length") == 3
          and js("document.activeElement.parentElement.id") == "exam-answers")
    for _ in range(3):
        pos = js("""(() => { const [q, ans] = examQuestion(data);
            const l = findMajor('justice').courses[data.college.course].lessons.find(x => x[1] === q); return ans.indexOf(l[2]); })()""")
        pg.locator('#exam-answers button').nth(pos).click()
    check("course passed with an A", js("data.college.credits") == 4 and "with an A" in status(), status())
    js("data.college.degrees = ['Test degree']; data.employment = {hired: true, role_id: 'x', role_title: 'Clerk', employer: 'Shop', pay: 200, shifts: 0}; data.bank.opened = false")
    m = js("data.money"); js("workShift()")
    check("degree adds 20 percent to a shift", js("data.money") == m + 240, status())
    pg.reload()
    check("classes saved", js("data.archery.passed") == 1 and js("data.college.credits") == 4)
    # ---- 2.10.0: college degree career jobs
    check("every college major unlocks at least 2 degree jobs and valid sounds", js("""async () => {
        const missingJobs = COLLEGE_MAJORS.filter(m => degreeJobsFor(m.degree).length < 2).map(m => m.id);
        const sounds = [...new Set(EMPLOYMENT_ROLES.map(r => r.sound).filter(Boolean))];
        const badSfx = (await Promise.all(sounds.map(async s => (await fetch(`sounds/${s}.wav`)).ok ? '' : s))).filter(Boolean);
        return JSON.stringify({ missingJobs, badSfx });
    }""") == '{"missingJobs":[],"badSfx":[]}')
    js("data.college.degrees = []; data.employment = {hired: false, role_id: null, role_title: '', employer: '', pay: 0, shifts: 0}; show('jobs'); refreshAll()")
    pg.click('#work-list button[data-key="elem_teacher"]')
    check("degree job refused without degree", not js("data.employment.hired") and "Bachelor of Arts in Education" in status(), status())
    js("data.college.degrees = ['Bachelor of Arts in Education']; refreshAll()")
    check("education degree unlocks teaching jobs and leaves nursing locked",
          "Degree job:" in pg.inner_text('#work-list button[data-key="elem_teacher"]')
          and "Degree job:" in pg.inner_text('#work-list button[data-key="special_ed_teacher"]')
          and "Locked:" in pg.inner_text('#work-list button[data-key="registered_nurse"]'))
    pg.click('#work-list button[data-key="elem_teacher"]')
    check("a job interview starts with 4 questions", pg.is_visible("#page-quiz") and js("quiz.questions.length") == 4)
    answer_quiz([True, True, True, False])
    check("hired as Elementary School Teacher", js("data.employment.role_id") == "elem_teacher", status())
    check("interview score is spoken", "3 of 4" in status(), status())
    m = js("data.money"); js("data.bank.opened = false"); pg.click('#work-list button[data-key="shift"]')
    check("teaching shift pays degree bonus and speaks teaching task",
          js("data.money") == m + 744 and "phonics and reading lesson" in status(), status())
    # ---- 2.11.0 and 2.12.0
    check("new screens are in the menu", all(pg.locator(f'#tabs button[data-page="{n}"]').count() == 1
          for n in ("lifepulse", "town", "restaurants", "travel", "fun")))
    check("every degree has at least 2 jobs and every job sound exists", js("""async () => {
        const missingJobs = COLLEGE_MAJORS.filter(m => degreeJobsFor(m.degree).length < 2).map(m => m.id);
        const sounds = [...new Set(EMPLOYMENT_ROLES.map(r => r.sound).filter(Boolean)), ...MALL_STORES.map(s => s.sound), ...TOWN_SHOPS.map(s => s.sound)];
        const badSfx = (await Promise.all(sounds.map(async s => (await fetch(`sounds/${s}.wav`)).ok ? '' : s))).filter(Boolean);
        return JSON.stringify({ majors: COLLEGE_MAJORS.length, missingJobs, badSfx });
    }""") == '{"majors":19,"missingJobs":[],"badSfx":[]}')
    js("data.money = 5000; data.home.apt_rented = true; data.bank.opened = true; data.bank.checking = 1000; data.bank.savings = 0; refreshAll()")
    go("bank")
    pg.fill("#bank-amount", "123.45"); key("bank-extras", "dep")
    check("deposit any amount", abs(js("data.bank.checking") - 1123.45) < 0.001 and abs(js("data.money") - 4876.55) < 0.001, status())
    pg.fill("#bank-amount", "$2,000"); key("bank-extras", "wd")
    check("cannot withdraw more than checking", abs(js("data.bank.checking") - 1123.45) < 0.001 and "only have" in status(), status())
    pg.fill("#bank-amount", "23.45"); key("bank-extras", "wd")
    check("withdraw any amount", abs(js("data.bank.checking") - 1100) < 0.001, status())
    key("bank-extras", "card"); answer_quiz([6])
    check("bank card with fingerprint PIN", js("data.city_life.card.has && data.city_life.card.finger") == "Left index finger"
          and js("data.city_life.pay_with") == "card", status())
    js("data.children = [{name: 'Emma', days: 200, care: 50}]; show('mall'); refreshAll()")
    js("shopDept.mall = departmentsOf(MALL_STORES).indexOf('Toys'); refreshAll()")
    key("mall-stores", "s-toys")
    m, c = js("data.money"), js("data.bank.checking")
    key("mall-stores", "i-toys-0"); answer_quiz([6])
    check("buy a toy by card with the right finger", js("data.money") == m and abs(js("data.bank.checking") - (c - 25)) < 0.001
          and js("data.children[0].care") > 50, status())
    key("mall-stores", "i-toys-0"); answer_quiz([0])
    check("wrong finger is refused", "not recognized" in status() and abs(js("data.bank.checking") - (c - 25)) < 0.001, status())
    key("mall-stores", "back"); key("mall-stores", "paywith")
    check("switch to cash", js("data.city_life.pay_with") == "cash")
    check("mall has the asked-for stores", js("""['Furniture','Clothing','Sports','Technology','Jewelry','Books','Lingerie and sleepwear','Bath and body','Toys','Baby clothes']
        .every(k => MALL_STORES.some(s => s.kind === k))"""))
    go("restaurants")
    check("11 restaurants and 5 bars and clubs", js("RESTAURANTS.filter(v => v.kind === 'restaurant').length") == 11
          and js("RESTAURANTS.filter(v => v.kind !== 'restaurant').length") == 5)
    key("rest-list", "v-brass_owl"); m = js("data.money"); key("rest-list", "m-brass_owl-0")
    check("order a drink at the bar", js("data.money") == m - 7 and "do not drive" in status(), status())
    key("rest-list", "taxi")
    check("taxi home", js("data.inventory.buzz") == 0, status())
    go("travel"); js("data.city = 'Maple Ridge'; refreshAll()")
    key("travel-list", "t-bus"); key("travel-list", "d-bus-Granite City")
    check("ride the bus to Granite City", js("data.city") == "Granite City", status())
    key("travel-list", "back"); key("travel-list", "t-air"); key("travel-list", "d-air-Ocean Bay")
    check("fly to Ocean Bay", js("data.city") == "Ocean Bay" and js("data.city_life.trips.length") == 2, status())
    go("fun"); key("fun-list", "snack"); key("fun-list", "m-detective")
    check("watch a movie with popcorn", "popcorn" in status() and js("data.city_life.movies.length") == 1, status())
    key("fun-list", "c-thunder")
    check("go to a concert", "encore" in status(), status())
    js("data.employment = {hired: false, role_id: null, role_title: '', employer: '', pay: 0, shifts: 0}; show('jobs'); refreshAll()")
    check("jobs at hospitals, schools and doctor's offices", all(pg.locator(f'#work-list button[data-key="{k}"]').count() == 1
          for k in ("paramedic", "teacher_aide", "medical_receptionist", "bartender", "baggage_handler", "usher", "bank_teller")))
    pg.click('#work-list button[data-key="paramedic"]'); answer_quiz([True, True, False, False])
    check("2 of 4 is not hired", not js("data.employment.hired") and "need 3" in status(), status())
    pg.click('#work-list button[data-key="paramedic"]'); answer_quiz([True, True, True, True])
    check("4 of 4 is hired", js("data.employment.role_id") == "paramedic", status())
    for _ in range(3):   # all, IT and computers, schools, hospital
        key("work-cats", "cat")
    check("job category filter", js("[...document.querySelectorAll('#work-list button')].every(b => !EMPLOYMENT_ROLES.find(r => r.id === b.dataset.key) || roleCategory(EMPLOYMENT_ROLES.find(r => r.id === b.dataset.key)) === 'hospital')")
          and pg.locator('#work-list button[data-key="bartender"]').count() == 0)
    go("lifepulse"); key("lp-actions", "q8"); answer_quiz([0, 0, 1, 0, 0, 1, 2, 3])
    check("journal's 8 questions", js("data.city_life.journal_answers[todayStr()].length") == 8 and "Paramedic" in js("data.city_life.journal_answers[todayStr()][1].a"), status())
    check("journal writes the day down", "Daily Journal" not in pg.inner_text("#journal-today") and len(pg.inner_text("#journal-today")) > 40)
    key("lp-actions", "eod"); answer_quiz([0, 3])
    check("end of day check-in", "Good night" in status(), status())
    go("town"); js("data.combat.hp = 10; refreshAll()"); key("town-actions", "h-er")
    check("hospital emergency room", js("data.combat.hp") == js("data.combat.max_hp"), status())
    go("map")
    check("places to live, work and more on the map", pg.locator("#places-list button").count() > 100)
    js("placeKind = PLACE_KINDS.findIndex(k => k[0] === 'live'); refreshAll()")
    pg.click('#places-list button:has-text("Rent Ocean Bay Beach Condos")')
    check("rent a place in any town", js("data.city_life.rental") == "r_ocean" and js("data.home.rent_due") == 1100, status())
    js("data.phone.model = 'phone_smart'; textTo = 0; refreshAll()"); go("bank")
    names = js("textablePlayers()")
    js(f"textTo = {names.index('Ray') if 'Ray' in names else 0}; refreshAll()")
    pg.fill("#text-message", "Want to get tacos?"); key("text-actions", "send")
    check("text a player and get a reply", "texted back" in status(), status())
    js("localStorage.setItem('open-world-messages', JSON.stringify([...JSON.parse(localStorage.getItem('open-world-messages')), {from: 'Mia', to: data.driver, text: 'Movie tonight?', time: Date.now(), read: false}])); lifeChecks()")
    check("notified of a new text", js("data.notifications[0].text").startswith("You have"))
    key("text-actions", "read")
    check("read texts from players", "Movie tonight" in status(), status())
    go("friends"); pg.fill("#friend-search", "ironport")
    check("friend search and online list", "matching" in pg.inner_text("#online-list")
          and all("Ironport" in t or "Chase" in t for t in pg.locator("#friends-list button").all_inner_texts()))
    # ---- 2.13.0: Livestock Market
    js("data.builds = []; data.city_life.pay_with = 'cash'; data.money = 20000; show('store'); refreshAll()")
    key("livestock-list", "buy-pig"); answer_quiz([1])
    check("saying no starts no farm", js("data.builds.length") == 0)
    m = js("data.money"); key("livestock-list", "buy-pig"); answer_quiz([0])
    check("buy a pig and start a farm", js("data.builds.length") == 1 and js("data.builds[0].done && data.builds[0].animals.pig") == 1
          and js("data.money") == m - 3400, status())
    key("livestock-list", "buy-duck")
    check("next animal goes to the same farm without asking", js("data.builds[0].animals.duck") == 1 and js("data.builds.length") == 1, status())
    check("every farm animal has its own sound file", js("""async () => {
        const s = FARM_ANIMALS.map(a => a.sound);
        const bad = (await Promise.all(s.map(async n => (await fetch(`sounds/${n}.wav`)).ok ? '' : n))).filter(Boolean);
        return new Set(s).size === s.length && !bad.length; }"""))
    blank = js("[...document.querySelectorAll('input')].filter(i => !((i.id && document.querySelector(`label[for='${i.id}']`)) || i.closest('label') || i.ariaLabel)).length")
    check("every text box has a label", blank == 0)
    # ---- 2.14.0
    js("data.money = 5000000; data.city_life.pay_with = 'cash'; data.licenses = {drivers: true}; refreshAll()")
    go("marina"); key("marina-list", "buy-fishing")
    check("buy a fishing boat", js("data.marina.boats.includes('fishing')"), status())
    key("marina-list", "out-fishing")
    check("boat needs a boating license", "Boating License" in status(), status())
    key("marina-list", "lic-boating"); answer_quiz([True] * 6)
    m = js("data.marina.earned"); key("marina-list", "out-fishing")
    check("work trip on the water pays", js("data.marina.earned") > m, status())
    key("marina-list", "trip"); key("marina-list", "out-fishing")
    check("fun trip on the water", "Sunset" in status(), status())
    go("arcade"); key("arcade-games", "t10")
    check("buy arcade tokens", js("data.arcade.tokens") == 10)
    js("startGame(ARCADE_GAMES.find(g => g.id === 'skee')); clearGame(); skeePrompt()")
    for _ in range(9):
        js("clearGame(); arcadeInput(2); clearGame(); if (game) skeePrompt()")
    check("skee-ball pays tickets", js("game") is None and js("data.arcade.tickets") > 0, status())
    js("data.arcade.tickets = 100; refreshAll()"); key("prize-list", "prize-0")
    check("prize counter", "Sticker sheet" in js("data.arcade.prizes.join()"))
    js("startGame(ARCADE_GAMES[0]); clearGame(); whackNext()")
    side = js("game.wait"); js("clearGame()"); pg.keyboard.press(str(side + 1)); js("clearGame()")
    check("whack with the keyboard", js("game.score") == 1)
    js("game = null")
    go("library")
    check("library bookshelf", pg.locator("#lib-books button").count() >= 33)
    check("chapters from archive files", js("""libChaptersFrom({metadata: {identifier: 'b'}, files: [
        {name: 'b2.mp3', format: 'VBR MP3', title: 'Two', track: '2/2', length: '60'},
        {name: 'b1.mp3', format: 'VBR MP3', title: 'One', track: '1/2', length: '01:00'}]}).map(c => c.title + c.seconds).join()""") == "One60,Two60")
    check("liquor store and spa at the mall", js("MALL_STORES.some(s => s.id === 'liquor') && MALL_STORES.some(s => s.id === 'spa')")
          and js("[...MALL_STORES, ...TOWN_SHOPS].every(s => s.items.length >= 6)"))
    # ---- 2.17.0 Daily Life
    js("data.money = 100000; data.city_life.pay_with = 'cash'; data.home.inside = false; data.home.locked = true; trip = null;"
       "daily().commute.place = 'home'; daily().commute.stage = 'inside'; task = null; refreshAll()")
    go("kitchen"); key("kitchen-list", "cook-scrambled_eggs")
    for k in "fsctp":
        pg.keyboard.press(k)
    check("cook breakfast with the keyboard", js("daily().meals_cooked") == 1 and "eggs" in js("daily().last_meal").lower(), status())
    key("kitchen-list", "meal"); key("kitchen-list", "menu-turkey_sandwich")
    check("put lunch on the menu", js("daily().menu.lunch") == "turkey_sandwich")
    key("kitchen-list", "meal"); key("kitchen-list", "meal"); key("kitchen-list", "meal")
    key("kitchen-list", "cook-scrambled_eggs"); pg.keyboard.press("x")
    check("wrong key is not accepted", js("task.pos") == 0 and "Not that one" in status(), status())
    key("task-kitchen", "st-0")
    check("tap a step button on a phone", js("task.pos") == 1, status())
    key("task-kitchen", "stop")
    go("gym"); key("gym-list", "eq-treadmill")
    check("gym needs a pass", js("task") is None and "pass" in status(), status())
    key("gym-list", "day"); key("gym-list", "eq-treadmill")
    for _ in range(5):
        pg.keyboard.press(" ")
    check("treadmill workout", js("daily().workouts") == 1 and js("daily().fitness") > 20, status())
    go("mechanic"); js("carState(data.truck).oil = 10; refreshAll()"); key("mech-list", "diy-oil")
    check("tools needed to do it yourself", js("task") is None and "Tool Set" in status(), status())
    go("mall"); js("shopOpen.mall = 'yeah'; refreshAll()")
    key("mall-stores", f"i-yeah-{js('MALL_STORES.find(s => s.id === `yeah`).items.findIndex(i => i.tool_set)')}")
    check("YEAH! Store sells the tool set", js("daily().tool_set"), status())
    go("mechanic"); key("mech-list", "diy-oil")
    for k in "jwdfol":
        pg.keyboard.press(k)
    check("oil change yourself", js("carState(data.truck).oil") == 100, status())
    go("office"); key("office-list", "buy"); key("office-list", "power")
    pg.fill("#office-search", "help desk"); pg.wait_for_timeout(100)
    check("search jobs online", js("document.querySelectorAll('#office-list [data-key^=apply-]').length") == 1)
    key("office-list", "apply-it_help_desk")
    for k in "orts":
        pg.keyboard.press(k)
    pg.wait_for_timeout(2200); answer_quiz([True] * 4)
    check("apply online and get hired", js("data.employment.role_id") == "it_help_desk", status())
    sh = js("data.employment.shifts"); key("office-list", "wfh")
    for k in "ltrpns":
        pg.keyboard.press(k)
    check("work from home", js("data.employment.shifts") == sh + 1 and js("daily().wfh_shifts") == 1, status())
    js("setClock(true, 7, 30)")
    check("custom clock", js("gameNow().getHours()") == 7 and js("mealForTime(gameNow())") == "breakfast")
    js("setClock(false)")
    go("settings"); pg.click("#sr-mode")
    check("screen reader mode off shows captions", js("data.settings.talkback") is False and pg.is_visible("#captions")
          and js("document.getElementById('status').getAttribute('aria-live')") == "off")
    pg.click("#sr-mode")
    check("screen reader mode on", js("data.settings.talkback") is True)
    check("YEAH! Store and new shops", js("['yeah', 'kitchen', 'pcplanet'].every(id => MALL_STORES.some(s => s.id === id))")
          and js("['autoparts', 'grocery'].every(id => TOWN_SHOPS.some(s => s.id === id))"))
    check("every new sound file is there", js("""async () => {
        const n = ['gym_treadmill', 'cook_fry', 'impact_wrench', 'typing_fast', 'engine_off', 'store_supermarket', 'shop_chime'];
        return (await Promise.all(n.map(async x => (await fetch(`sounds/${x}.wav`)).ok))).every(Boolean); }"""))
    js("window.DRIVE_STEP_MS = 0; trip = null; daily().commute.place = 'gym'; daily().commute.stage = 'inside'; refreshAll()")
    go("drive"); key("commute-actions", "to-home")
    pg.wait_for_function("!!trip", timeout=5000)
    check("drive home with every step done for you", js("trip.job.dest") == "home", status())
    js("finishTrip()")
    check("arrive home", js("trip") is None and js("daily().commute.place") == "home", status())
    check("new engine and animal sounds are there", js("""async () => {
        const n = ['engine_sedan', 'engine_diesel', 'engine_start_sedan', 'engine_off_diesel', 'dog_bark_3', 'farm_cow_2', 'farm_chicken_3'];
        return (await Promise.all(n.map(async x => (await fetch(`sounds/${x}.wav`)).ok))).every(Boolean); }"""))
    check("every screen has its own sound", js("""async () => {
        const pages = [...document.querySelectorAll('#tabs button')].map(b => b.dataset.page);
        const old = ["jobs", "store", "mall", "combat", "plane", "bank", "friends", "garage", "school", "jail", "court", "map",
                     "home", "pets", "build", "classes", "restaurants", "travel", "fun", "marina", "arcade"];
        const missing = pages.filter(p => !old.includes(p) && !DAILY_TAB_SCENES[p]);
        const files = Object.values(DAILY_TAB_SCENES).map(v => v[0]).concat(Object.values(DAILY_JOB_CATEGORY_SOUNDS), Object.values(DAILY_DESTINATION_SOUNDS), Object.values(DAILY_MEAL_SOUNDS));
        const bad = (await Promise.all(files.map(async n => (await fetch(`sounds/${n}.wav`)).ok ? '' : n))).filter(Boolean);
        return JSON.stringify({ missing, bad }); }""") == '{"missing":[],"bad":[]}')
    # 2.18.0: music, a sound for every screen and category, Work Day, Children, every player.
    check("every screen has music and its own sound", js("""() => {
        const pages = [...document.querySelectorAll('#tabs button')].map(b => fwKey(b.dataset.page));
        return JSON.stringify(pages.filter(p => !FW_TAB_MUSIC[p] || !FW_TAB_ARRIVAL_SOUNDS[p])); }""") == "[]")
    check("music files are compressed Ogg and new sounds are there", js("""async () => {
        const ogg = await Promise.all(Object.keys(FW_TRACKS).map(async s => {
            const r = await fetch(`sounds/music/${s}.ogg`); if (!r.ok) return false;
            const b = new Uint8Array(await r.arrayBuffer()); return b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53; }));
        const wav = ['child_laugh', 'child_giggle', 'toy_squeak', 'playground_swing', 'backpack_zip', 'music_box', 'shift_bell', 'child_bath', 'child_feed'];
        const w = await Promise.all(wav.map(async x => (await fetch(`sounds/${x}.wav`)).ok));
        return ogg.every(Boolean) && w.every(Boolean); }"""))
    check("country concert plays country, jazz plays jazz", js("FW_TRACKS[concertSongs(CONCERTS.find(c => c.genre === 'country'))[0]][1].includes('country')")
          and js("FW_TRACKS[concertSongs(CONCERTS.find(c => c.genre === 'jazz'))[0]][1].includes('jazz')"))
    go("settings")
    check("music on by default with a volume", js("data.settings.music") is True and pg.input_value("#set-music-volume") == "30")
    labels = js("[...document.querySelectorAll('#settings-checks label')].map(l => l.textContent.trim())")
    check("sound effects and music switches, both on", labels.index("Music: on or off (Ctrl+M)") == labels.index("Sound effects: on or off") + 1
          and js("[...document.querySelectorAll('#settings-checks input')].slice(0, 3).filter(c => c.checked).length") >= 2
          and js("data.settings.sounds && data.settings.music"), str(labels))
    pg.keyboard.press("Control+m")
    check("Ctrl+M turns music off", js("data.settings.music") is False and "Music off" in status(), status())
    pg.keyboard.press("Control+m")
    check("and on again", js("data.settings.music") is True)
    go("fun")
    key("fun-extra", "p-dusty")
    check("concert preview", "country" in status() and js("concertOn") is True, status())
    key("fun-extra", "leave")
    check("leave the concert", js("concertOn") is False, status())
    js("data.employment.hired = true; data.employment.role_id = 'clerk'; data.employment.role_title = 'Clerk'; data.employment.employer = 'Sunvale Mart'; "
       "trip = null; daily().commute.place = 'home'; daily().commute.stage = 'inside'; data.home.inside = false; data.home.locked = true; data.fuel = 50; refreshAll()")
    go("workday")
    key("workday-actions", "wd-start")
    check("cannot start a shift from home", js("workday().on_shift") is False and "Drive to work" in status(), status())
    key("workday-actions", "wd-work")
    pg.wait_for_function("daily().commute.place === 'work' && daily().commute.stage === 'inside'", timeout=15000)
    check("drive to work, park and walk in", True)
    key("workday-actions", "wd-start")
    check("start shift", js("workday().on_shift") is True and "clocked in" in status(), status())
    sh = js("data.employment.shifts"); key("workday-actions", "wd-end")
    check("end shift pays", js("data.employment.shifts") == sh + 1 and js("workday().shifts_today") == 1, status())
    key("workday-actions", "wd-home")
    pg.wait_for_function("daily().commute.place === 'home' && daily().commute.stage === 'inside'", timeout=15000)
    check("drive home", True)
    js("data.children = []; data.pregnancy.active = false; refreshAll()")
    check("Children tab hidden before a family", pg.is_hidden('#tabs button[data-page="children"]'))
    js("data.children = [{name: 'Ava', sex: 'girl', born: todayStr(), days: 60, care: 50}]; refreshAll()")
    check("Children tab shows with a child", pg.is_visible('#tabs button[data-page="children"]'))
    go("children"); key("children-actions", "fw-care-feed")
    check("feed a child", js("data.children[0].care") == 56 and "Ava" in status(), status())
    key("children-actions", "fw-care-homework")
    check("no homework for a toddler", js("data.children[0].care") == 56, status())
    js("data.joined_players = [{name: 'Josh', city: 'Ironport', joined: '2026-12-02', last_seen: Date.now() - 7200000}]; refreshAll()")
    go("friends")
    check("every player, online and offline", "Josh - offline, last seen 2 hours ago" in pg.inner_text("#all-players")
          and "online now" in pg.inner_text("#all-players"), pg.inner_text("#all-players"))
    key("all-players-filter", "fw-filter"); key("all-players-filter", "fw-filter")
    check("offline only", "online now" not in pg.inner_text("#all-players"), pg.inner_text("#all-players"))
    # 2.19.0 / 2.20.0: Closet, Put Things Away, Josh offline.
    go("home")
    key("home-nav", "closet")
    check("closet screen", pg.is_visible("#page-closet") and "wearing" in pg.inner_text("#closet-info"))
    key("closet-actions", "outfit"); key("closet-actions", "dress")
    check("get dressed", "work uniform" in js("homeLife().outfit").lower(), status())
    nb = js("homeLife().bags.length")
    js("buyMallItem(MALL_ITEMS.find(x => x.id === 'milk_eggs')); const s = MALL_STORES.find(x => x.id === 'clothing'); applyItem(s, s.items[3]); refreshAll()")
    check("purchases go in the shopping bags", js("homeLife().bags.length") == nb + 2, js("JSON.stringify(homeLife().bags)"))
    pg.keyboard.press("Control+p")
    check("Ctrl+P opens Put Things Away", pg.is_visible("#page-storage"))
    key("storage-actions", "all")
    check("put everything away", js("homeLife().bags.length") == 0 and js("homeLife().stored.fridge.length") >= 1
          and js("hlOutfits().some(o => o[0] === 'Winter Coat')"), status())
    check("Josh is an offline player", "Josh - offline" in pg.evaluate("[...document.querySelectorAll('#all-players button')].map(b => b.textContent).join('|')"))
    # 2.20.0: stores, colors, the dealership, the park, day care, nursery, playroom, blind school, twins.
    js("data.money = 900000; refreshAll()")
    check("160 new stores, 40 products each, blind store 160", js("MALL_STORES.filter(s => s.dept && !['blind', 'adult'].includes(s.dept)).length") == 160
          and js("[...MALL_STORES, ...TOWN_SHOPS].filter(s => s.id !== 'brightpath').every(s => s.items.length >= 40)")
          and js("MALL_STORES.find(s => s.id === 'brightpath').items.length") == 160)
    js("shopOpen.mall = null; shopDept.mall = undefined; refreshAll()")
    go("mall")
    shoes = js("departmentsOf(MALL_STORES).indexOf('Shoes')")
    key("mall-stores", f"d-{shoes}-Shoes")
    key("mall-stores", "s-shoes_premium")
    key("mall-stores", "color"); key("mall-stores", "color"); key("mall-stores", "color")
    key("mall-stores", "i-shoes_premium-0")
    first_shoe = js("MALL_STORES.find(s => s.id === 'shoes_premium').items[0].name")
    check("buy shoes in a color", js(f"homeLife().bags.some(b => b.name === 'Brown {first_shoe}')"), status())
    key("mall-stores", "back"); key("mall-stores", "alldepts")
    adult = js("departmentsOf(MALL_STORES).findIndex(d => d.startsWith('Adults'))")
    key("mall-stores", f"d-{adult}-" + js("departmentsOf(MALL_STORES)[%d]" % adult))
    key("mall-stores", "s-velvetrose")
    check("the adult boutique asks first", pg.is_visible('#mall-stores [data-key="adult-yes"]'))
    key("mall-stores", "adult-no")
    check("and stays closed on No", js("shopOpen.mall") is None and not js("data.adult_ok"))
    go("dealership")
    for _ in range(4):
        key("dealer-actions", "cat")
    check("four wheelers", "Trail Boss" in pg.inner_text("#dealer-actions"))
    key("dealer-actions", "color"); key("dealer-actions", "buy")
    check("buy a white four wheeler", "White Trail Boss" in status(), status())
    key("dealer-actions", "use")
    check("drive it with its own sound", js("soundKind()") == "veh_trailboss", status())
    check("every vehicle sound is there", js("""async () => (await Promise.all(WM_VEHICLES.map(async v =>
        (await fetch(`sounds/veh_${v[0]}.wav`)).ok && (await fetch(`sounds/veh_${v[0]}_loop.wav`)).ok))).every(Boolean)"""))
    go("playground")
    key("pg-actions", "listen")
    check("listen to my children", "Ava is laughing" in status(), status())
    key("pg-actions", "pg-seesaw")
    check("seesaw", "Seesaw" in status(), status())
    key("pg-actions", "rent"); key("pg-actions", "ride")
    check("rent a bike and ride the path", js("bikes().rides") == 1, status())
    go("daycare"); key("dc-actions", "drop"); key("dc-actions", "pick")
    check("day care", "Today they had" in status(), status())
    go("home"); key("home-nav", "nursery"); key("nursery-actions", "paint"); key("nursery-actions", "nadd"); key("nursery-actions", "clean-vacuum")
    check("nursery", "percent clean" in status() and js("rooms().nursery.items.length") == 1, status())
    go("home"); key("home-nav", "playroom"); key("playroom-actions", "build"); key("playroom-actions", "padd"); key("playroom-actions", "play")
    check("playroom", "playroom" in status().lower(), status())
    go("blindschool"); key("bs-actions", "lesson")
    right = js("WM_BLIND_COURSES[0][3][0][2]")
    pg.click(f'#bs-actions [data-key="ans-' + str(js("bsQuiz.options.indexOf(%r)" % right)) + '-' + right + '"]')
    check("braille lesson", "Right" in status(), status())
    key("bs-actions", "apply"); key("bs-actions", "match")
    for _ in range(11):
        key("bs-actions", "train")
    key("bs-actions", "walk")
    check("guide dog school", js("data.guide_dog.graduated") is True and "Sunny" in status(), status())
    js("data.spouse = 'Josh'; data.pregnancy = newPregnancy(); refreshAll()")
    go("pregnancy"); key("preg-babies", "babies")
    js("startPregnancy('days')")
    check("twins", js("data.pregnancy.babies") == 2, status())
    check("big rigs are not for sale", not any(js("[...document.querySelectorAll('#dealer button')].map(b => b.dataset.key)").count(k) for k in ["t1", "t2", "t3"]))
    # 2.21.0: a funny greeting a moment after walking into a screen.
    js("data.settings.greetings = true; for (const k in greetLast) delete greetLast[k]")
    go("store"); pg.wait_for_timeout(1600)
    check("greeting in the store", status() in js("OW_GREETINGS.store"), status())
    go("mall"); go("bank"); pg.wait_for_timeout(1600)
    check("moving on quickly skips a greeting", js("greetLast.mall") is None and status() in js("OW_GREETINGS.bank"), status())
    go("store"); pg.wait_for_timeout(1600)
    check("no second greeting in the same screen soon", status() not in js("OW_GREETINGS.store") or js("Date.now() - greetLast.store") > 1500, status())
    check("every screen has three greetings", js("[...document.querySelectorAll('#tabs button')].every(b => (OW_GREETINGS[b.dataset.page] || []).length === 3)"),
          js("[...document.querySelectorAll('#tabs button')].map(b => b.dataset.page).filter(n => !OW_GREETINGS[n]).join(' ')"))
    js("window._played = []; window.Audio = function (src) { _played.push(src); this.play = () => Promise.resolve(); this.pause = () => {}; this.addEventListener = () => {}; };"
       "OW_GREETINGS_RECORDED.home = [true, true, true]")
    go("home"); pg.wait_for_timeout(1600)
    check("a recorded greeting plays its clip", len(js("_played")) == 1 and js("_played[0]").startswith("sounds/greetings/home_"), str(js("_played")))
    js("delete greetLast.garage"); key_box = js("[...document.querySelectorAll('#settings-checks label')].map(l => l.textContent).join('|')")
    check("Settings has the greetings switch", "Greetings when you walk into a screen" in key_box, key_box)
    js("setSetting('greetings', false)"); go("garage"); pg.wait_for_timeout(1600)
    check("greetings can be turned off", js("greetLast.garage") is None)
    # 2.21.2: the built-in player Carol is now Amy, and an old save moves over.
    check("built-in player is Amy", js("DEFAULT_PLAYERS.some(p => p.name === 'Amy') && !DEFAULT_PLAYERS.some(p => p.name === 'Carol')"))
    check("old save: Carol becomes Amy", js("(() => { const d = { driver: 'x', friends: ['Carol', 'Sam'], spouse: 'Carol', friend_requests: { sent: ['Carol'], received: [] } }; renameBuiltInPlayers(d); return d.friends.join() === 'Amy,Sam' && d.spouse === 'Amy' && d.friend_requests.sent[0] === 'Amy'; })()"))
    # 2.22.0: 160 different stores, mall sounds and Christmas at the mall.
    check("160 stores, 40 different products each", js("(() => { const st = MW_NEW_MALL.filter(s => s.specialty); const n = new Set(st.flatMap(s => s.items.map(i => i.name.toLowerCase()))); return st.length === 160 && st.every(s => s.items.length === 40) && n.size === 6400; })()"))
    check("Touch and Tone blind store has 200 products", js("(() => { const t = MALL_STORES.find(s => s.id === 'touchtone'); return !!t && t.items.length === 200 && new Set(t.items.map(i => i.name)).size === 200; })()"))
    js("data.settings.mall_holiday = 'christmas'; data.money = 1000; refreshAll()")
    go("mall")
    xm = js("[...document.querySelectorAll('#mall-xmas button')].map(b => b.textContent).join('|')")
    check("Christmas buttons on the Mall screen", "Look at the decorations" in xm and "Visit Santa" in xm and "Walk around the mall" in xm, xm)
    check("Christmas greeting", "decorated for Christmas" in js("document.getElementById('mall-xmas-info').textContent"))
    check("Holiday box on the Mall screen", js("document.getElementById('mall-holiday').value") == "christmas"
          and js("document.querySelector('label[for=mall-holiday]').textContent") == "Holiday at the mall")
    js("xmDecoration()"); check("first decoration", "Center court" in status(), status())
    js("xmSanta()"); check("visit Santa", js("data.money") == 1000 - js("XM_SANTA_PHOTO") and "Ho ho ho" in status(), status())
    js("xmGive(5)"); check("bell ringer", js("data.christmas.given") == 5, status())
    js("xmWrap()"); check("gift wrap", js("data.christmas.wrapped") == 1, status())
    js("xmWalk()"); check("walk around the mall", status() == js("XM_MALL_WALK[0][0]"), status())
    check("carols and holiday songs are WAV", js("XM_CAROL_ORDER.every(s => MUSIC_EXT[s] === 'wav') && Object.keys(HOL_MUSIC_WAV).every(s => MUSIC_EXT[s] === 'wav')"))
    js("data.settings.music = true; musicStop(); updateMusic('mall')")
    check("carols play on the Mall screen", js("musicCycle && musicCycle.length === XM_CAROL_ORDER.length && musicAudio.src.endsWith('.wav')"), js("musicAudio.src"))
    check("holiday calendar", js("[holForDate(new Date(2026, 0, 1)), holForDate(new Date(2026, 3, 5)), holForDate(new Date(2026, 9, 31)), holForDate(new Date(2026, 10, 26)), holForDate(new Date(2026, 10, 27)), holForDate(new Date(2026, 7, 20))].join()")
          == "new_year,easter,halloween,thanksgiving,christmas,", js("holForDate(new Date(2026, 3, 5))"))
    for hid in js("HOL_ORDER"):
        js(f"const hs = document.getElementById('mall-holiday'); hs.value = '{hid}'; hs.dispatchEvent(new Event('change'))")
        xm = js("[...document.querySelectorAll('#mall-xmas button')].map(b => b.textContent).join('|')")
        ok = "Look at the decorations" in xm and (("Visit Santa" in xm) == (hid == "christmas"))
        act = js(f"HOL_HOLIDAYS['{hid}'].activity")
        if act:
            ok = ok and act[0] in xm
            js("holActivity()")
            check(f"holiday {hid}: activity", js(f"data.holidays['{hid}']") == 1, str(js("data.holidays")) + status())
        js("musicStop(); updateMusic('mall')")
        check(f"holiday {hid}: music", js(f"!!musicCycle && musicCycle.every(s => HOL_HOLIDAYS['{hid}'].music.includes(s))"), str(js("[musicCycle, musicSlug, page, data.settings.music, holCurrent(), musicFailUntil - Date.now(), MUSIC_OK, concertOn, trip, bookPlaying(), HOL_HOLIDAYS[holCurrent()].music.filter(musicCanPlay)]")))
        check(f"holiday {hid}: buttons", ok, xm)
    js("buildSettings()")
    check("Settings has Holiday at the mall", js("!!document.getElementById('set-holiday') && document.querySelector('label[for=set-holiday]').textContent === 'Holiday at the mall'"))
    js("const sc = document.getElementById('set-holiday'); sc.value = 'none'; sc.dispatchEvent(new Event('change'))")
    go("mall")
    xm = js("[...document.querySelectorAll('#mall-xmas button')].map(b => b.textContent).join('|')")
    check("no holiday when set to No holiday", "Look at the decorations" not in xm and "Walk around the mall" in xm, xm)
    for snd in ["page_mall_xmas", "mall_escalator", "xmas_santa", "xmas_sleigh_bells", "page_mall_halloween", "hol_fireworks"]:
        r = pg.request.get(f"http://127.0.0.1:{srv.server_port}/sounds/{snd}.wav")
        check(f"sound {snd} is there", r.ok and r.body()[:4] == b"RIFF")
    r = pg.request.get(f"http://127.0.0.1:{srv.server_port}/sounds/music/xmas_jingle_bells.wav")
    check("carol file is uncompressed WAV", r.ok and r.body()[:4] == b"RIFF" and r.body()[20:22] == b"\x01\x00")
    # 2.33.0: Goals, Missions and Story, and Sona AI food delivery.
    js("window.GS_OFF = false; window.RF_WAIT_MS = 50; window.GS_WAIT_MS = 10; data.money = 50000; daily().hunger = 40; data.goals = undefined; gsEnsure(data); refreshAll()")
    go("goals")
    check("Goals screen opens", pg.is_visible("#page-goals"))
    check("three daily goals", js("document.querySelectorAll('#goals-daily li').length") == 3)
    check("achievement board", js("document.querySelectorAll('#goals-ach li').length") == js("GS_ACHIEVEMENTS.length"))
    check("phone picks the same daily goals as the computer", js("JSON.stringify(gsDailyPicks('2026-12-22'))") == "[6,2,7]",
          js("JSON.stringify(gsDailyPicks('2026-12-22'))"))
    key("goals-missions", "m-hungry_city")
    check("mission started", "Hungry City" in pg.inner_text("#goals-mission-info"), status())
    key("goals-story", "s-built-new_in_town")
    check("story started", "Moving Day" in pg.inner_text("#goals-story-info"), status())
    go("delivery")
    js("window.HV_STEP_MS = 10; daily().commute.place = 'home'; daily().commute.stage = 'inside'")
    key("rf-food", "item0")
    pg.wait_for_timeout(300)
    js("hvAnswerDoor()")
    check("food order counted", js("data.goals.counts.food_order") == 1)
    check("First Bite unlocked", js("!!data.goals.unlocked.first_bite"))
    check("story chapter 2", js("data.goals.story.chapter") == "first_job", pg.inner_text("#goals-story-info"))
    pg.fill("#ai-craving", "sushi")
    key("ai-food", "ask")
    check("Sona AI suggests sushi", "Sakura Sushi" in pg.inner_text("#ai-info"), pg.inner_text("#ai-info"))
    key("ai-food", "courier")
    key("ai-food", "order")
    pg.wait_for_timeout(300)
    check("Sona AI order by drone", js("data.goals.counts.ai_food") == 1 and "drone" in pg.inner_text("#ai-info"), pg.inner_text("#ai-info"))
    check("drone at the door", js("hvVisits().door.length") == 1)
    pg.keyboard.press("Control+r")
    check("Ctrl+R answers the door: order successful", "Your order was successful" in js("data.notifications.map(n => n.text).join(' ')"))
    key("rf-food", "item0")
    pg.wait_for_timeout(300)
    js("hvAnswerDoor()")
    check("Hungry City finished", js("data.goals.missions_done.includes('hungry_city')"), pg.inner_text("#goals-mission-info"))
    key("ai-food", "auto")
    js("daily().hunger = 5; gsAiBusyUntil = 0; gsAiAutoWatch()")
    check("Sona AI orders by itself when very hungry", js("data.goals.counts.ai_food") == 2, status())
    pg.wait_for_timeout(300)
    js("while (hvVisits().door.length) hvAnswerDoor()")
    # 2.33.0: rooms, and a friend who visits.
    js("data.home.active = 'house2'; data.home.inside = true; data.friends = ['Amy']; refreshAll()")
    go("rooms")
    rooms_txt = pg.inner_text("#rooms-list")
    check("bigger home has bedrooms and bathrooms", "Master Bedroom" in rooms_txt and "Guest Bedroom" in rooms_txt and "Master Bathroom" in rooms_txt, rooms_txt)
    bed = js("hvRooms().findIndex(r => r.kind === 'bedroom')")
    key("rooms-list", f"r{bed}")
    check("walk into a bedroom", "Walked into the Master Bedroom" in status() and "Take a nap" in pg.inner_text("#rooms-actions"), status())
    key("rooms-actions", "a-nap")
    check("take a nap", "nap" in status(), status())
    check("room sound follows the home", js("ROOM_SOUNDS[data.home.room]") == "room_living_3")
    key("rooms-friends", "f-Amy")
    check("invite a friend", "You text Amy" in status(), status())
    pg.wait_for_timeout(300)
    check("friend knocks", "Knock knock! Amy" in js("data.notifications.map(n => n.text).join(' ')") and js("hvVisits().door.length") == 1)
    key("rooms-door", "answer")
    check("friend comes in", js("hvVisits().guest && hvVisits().guest.name") == "Amy" and js("data.goals.counts.visit") == 1, status())
    key("rooms-guest", "g-tour")
    check("tour of the home", "master bedroom" in status(), status())
    key("rooms-guest", "bye")
    check("friend says goodbye", js("hvVisits().guest") is None, status())
    js("data.home.active = 'apt'; refreshAll()")
    # 2.34.0: the Craft Center.
    go("crafts")
    check("Craft Center lists fifteen crafts, crocheting too", js("document.querySelectorAll('#cr-list button').length") == 15 and "Crocheting" in pg.inner_text("#cr-list"))
    key("cr-list", "c-woodworking")
    key("cr-actions", "class")
    check("craft class starts", js("task && task.page") == "crafts", status())
    for i in range(5):
        key("task-crafts", f"st-{i}")
    check("craft class passed", js("data.crafts.levels.woodworking") == 1 and js("task") is None, status())
    key("cr-actions", "make0")
    for i in range(5):
        key("task-crafts", f"st-{i}")
    check("craft made and on the shelf", "birdhouse" in pg.inner_text("#cr-shelf").lower(), pg.inner_text("#cr-shelf"))
    key("cr-sell", "sell")
    check("sold at the craft fair", "craft fair" in status() and js("data.crafts.shelf.length") == 0, status())
    check("crafts count for goals", js("data.goals.counts.craft") == 2)
    # 2.35.0: cooking classes on the Kitchen screen.
    go("kitchen")
    check("five cooking classes", js("document.querySelectorAll('#ck-list button').length") == 5 and "Chef Marie" in pg.inner_text("#ck-list"))
    key("ck-list", "k-cook_italian")
    js("(() => { const g = gsRollDay(data); for (const dl of [g.daily, g.dmissions, g.dach]) { dl.done = dl.done.map(() => true); dl.bonus = true; } })()")  # today's goals, missions and achievements must not talk over the class
    cook0 = js("data.goals.counts.cook")
    key("ck-actions", "class")
    check("cooking class starts", js("task && task.page") == "kitchen", status())
    for i in range(5):
        key("task-kitchen", f"st-{i}")
    check("cooking class passed", js("data.crafts.levels.cook_italian") == 1 and "Chef Marco" in status(), status())
    js("daily().hunger = 10; data.inventory.groceries = 0")
    key("ck-actions", "cook0")
    for i in range(5):
        key("task-kitchen", f"st-{i}")
    check("cooked dish eaten, leftovers in the fridge", js("daily().hunger") > 10 and js("data.inventory.groceries") == 1 and "leftovers" in status(), status())
    # 2.35.1: missions count each thing once, and count every way to do it
    check("a cooking class and a dish count once each", js("data.goals.counts.cook") == cook0 + 2, js("data.goals.counts.cook"))
    f0 = js("data.goals.counts.friend")
    js("data.friend_requests.sent.push('Kevin'); acceptSentRequest('Kevin', true)")
    check("a friend who accepts your request counts", js("data.goals.counts.friend") == f0 + 1)
    js("data.friends = data.friends.filter(n => n !== 'Chase'); addFriend(everyoneJoined().find(p => p.name === 'Chase') || {name: 'Chase'})")
    check("a friend you add counts", js("data.goals.counts.friend") == f0 + 2)
    t0 = js("data.goals.counts.trip")
    js("data.fuel = 200; daily().commute.place = 'home'; daily().commute.stage = 'running'; destPick = DAILY_DESTINATIONS.findIndex(d => d[0] === 'gym'); startCommute(true)")
    pg.wait_for_timeout(5600)
    check("a quick drive counts as a drive", js("data.goals.counts.trip") == t0 + 1, status())
    # 2.36.0: Daily Goals, Daily Missions and Daily Achievements screens
    check("phone picks the same daily missions as the computer", js("JSON.stringify(gsMissionPicks('2026-12-23'))") == "[4,9,8]",
          js("JSON.stringify(gsMissionPicks('2026-12-23'))"))
    check("phone picks the same daily achievements as the computer", js("JSON.stringify(gsAchPicks('2026-12-23'))") == "[5,1,9,12]",
          js("JSON.stringify(gsAchPicks('2026-12-23'))"))
    js("data.goals.dmissions = {}; data.goals.dach = {}; gsRollDay(data); refreshAll()")   # start today's lists over for these checks
    go("dailygoals")
    check("Daily Goals screen opens", pg.is_visible("#page-dailygoals") and "Goal streak" in pg.inner_text("#dgoals-info"), pg.inner_text("#dgoals-info"))
    check("today's goals listed", js("document.querySelectorAll('#dgoals-list li').length") == 3)
    check("the last days listed", js("document.querySelectorAll('#dgoals-hist li').length") >= 1, pg.inner_text("#dgoals-hist"))
    go("dailymissions")
    check("Daily Missions screen opens", pg.is_visible("#page-dailymissions") and js("document.querySelectorAll('#dmissions-list li').length") == 3)
    js("""(() => { const g = data.goals, dm = g.dmissions, m = GS_DAILY_MISSION_POOL[dm.picks[0]];
         for (const [ev, n] of m.parts) { const have = g.counts[ev] - (dm.base[ev] || 0); if (have < n) gsRecord(data, ev, n - have); } refreshAll(); })()""")
    pg.wait_for_timeout(600)
    check("a daily mission finishes", js("data.goals.dmissions.done[0]") and js("data.goals.dstats.missions") >= 1, pg.inner_text("#dmissions-list"))
    check("daily mission shown as done", "Done." in pg.inner_text("#dmissions-list"), pg.inner_text("#dmissions-list"))
    go("dailyach")
    check("Daily Achievements screen opens", pg.is_visible("#page-dailyach") and js("document.querySelectorAll('#dach-list li').length") == 4)
    js("(() => { const g = data.goals; for (let i = 0; i < 8; i++) for (const e of GS_VARIETY_EVENTS.concat(['daily_goal', 'daily_mission'])) gsRecord(data, e); refreshAll(); })()")
    pg.wait_for_timeout(600)
    check("every daily achievement earned", js("data.goals.dach.done.every(Boolean)") and js("data.goals.dach.bonus"), pg.inner_text("#dach-list"))
    check("earned shown", pg.inner_text("#dach-list").count("Earned:") == 4, pg.inner_text("#dach-list"))
    # 2.38.0: Must Do Today
    js("data.goals.musts = {}; gsRollDay(data); refreshAll()")
    go("mustdo")
    check("Must Do Today screen opens", pg.is_visible("#page-mustdo") and "Must Do streak" in pg.inner_text("#must-info"), pg.inner_text("#must-info"))
    check("six things to do listed", js("document.querySelectorAll('#must-list li').length") == 6, pg.inner_text("#must-list"))
    check("phone has the same Must Do list as the computer", js("GS_MUST_DO.map(m => m[0]).join(',')") ==
          "must_reward,must_eat,must_work,must_exercise,must_out,must_friend", js("GS_MUST_DO.map(m => m[0]).join(',')"))
    js("(() => { for (const e of ['streak', 'food_order', 'gig', 'gym', 'ride', 'visit']) gsRecord(data, e); refreshAll(); })()")
    pg.wait_for_timeout(600)
    check("everything on the Must Do list done", js("data.goals.musts.done.every(Boolean)") and js("data.goals.musts.bonus")
          and js("data.goals.dstats.must_days") >= 1, pg.inner_text("#must-list"))
    check("Must Do shown as done", pg.inner_text("#must-list").count(": done.") == 6, pg.inner_text("#must-list"))
    check("Must Do streak grows day by day", js("""(() => { const d = {money: 0};
        for (const day of ['2026-12-23', '2026-12-24']) for (const e of ['streak', 'cook', 'task', 'gym', 'trip', 'friend']) gsRecord(d, e, 1, day);
        return gsMustStreak(d, '2026-12-24') === 2 && gsMustStreak(d, '2026-12-26') === 0; })()"""))
    js("(() => { const d = {money: 0}; gsRecord(d, 'task', 1, '2026-12-23'); gsRecord(d, 'task', 1, '2026-12-24'); window._dt = d.goals.counts.task - d.goals.dmissions.base.task; })()")
    check("the first thing after midnight counts for the new day", js("window._dt") == 1)
    # 2.37.0: the Bowling Alley.
    js("data.money = 50000; window.BW_ROLL_MS = 0; refreshAll()")
    go("bowling")
    check("Bowling Alley screen opens", pg.is_visible("#page-bowling") and "Twelve lanes" in pg.inner_text("#bw-info"), pg.inner_text("#bw-info"))
    check("six aims and three rolls", js("document.querySelectorAll('#bw-aim button').length") == 6 and js("document.querySelectorAll('#bw-roll button').length") == 3)
    bowls_before = js("data.goals.counts.bowl || 0")
    key("bw-lane", "start")
    check("bowling game starts", js("!!data.bowling.game") and "shoes" in status(), status())
    for _ in range(25):
        if not js("data.bowling.game"):
            break
        key("bw-roll", "r1")
        pg.wait_for_function("!bwBusy", timeout=5000)
    check("ten frames bowled", js("data.bowling.game") is None and js("data.bowling.games") == 1 and "Game over" in status(), status())
    check("bowling counts for goals", js("data.goals.counts.bowl") == bowls_before + 1)
    check("the 300 game scores 300", js("bwTotal(Array.from({length: 9}, () => [10]).concat([[10, 10, 10]]))") == 300)
    key("bw-pinball", "play")
    check("pinball starts", js("!!data.bowling.pinball"), status())
    for _ in range(40):
        if not js("data.bowling.pinball"):
            break
        key("bw-pinball", "f2")
    check("pinball game ends", js("data.bowling.pinball") is None and js("data.bowling.pinball_games") == 1, status())
    key("bw-laser", "play")
    for _ in range(20):
        if not js("data.bowling.laser"):
            break
        key("bw-laser", "z1")
    check("laser tag game ends", js("data.bowling.laser") is None and js("data.bowling.laser_games") == 1, status())
    key("bw-karaoke", "sing")
    check("karaoke starts with step buttons", js("task && task.page") == "bowling" and js("document.querySelectorAll('#task-bowling button').length") > 0, status())
    for i in range(js("task.steps.length")):
        key("task-bowling", f"st-{i}")
    check("karaoke song sung", js("data.bowling.songs") == 1 and js("task") is None, status())
    key("bw-snacks", "s0")
    check("snack bar sells", js("data.bowling.snacks") == 1, status())
    key("bw-shop", "shoes")
    check("own bowling shoes bought", js("data.bowling.own_shoes"), status())
    go("goals")
    pg.fill("#story-name", "Test Tale")
    key("goals-write", "new")
    pg.fill("#chapter-title", "One")
    pg.fill("#chapter-text", "Go for a ride.")
    pg.select_option("#chapter-goal", "ride")
    key("goals-write", "add")
    check("own story chapter added", js("data.goals.my_stories[0].chapters.length") == 1, status())
    key("goals-write", "read")
    check("own story read aloud", "Chapter 1, One" in status(), status())
    key("goals-story", "s-own-own1")
    check("own story followed", js("data.goals.story.kind") == "own", status())
    pg.reload()
    check("goals saved", js("data.goals.counts.food_order") >= 2 and js("data.goals.my_stories.length") == 1)
    js("window.RF_WAIT_MS = undefined; window.GS_WAIT_MS = undefined; window.HV_STEP_MS = undefined; window.BW_ROLL_MS = undefined")
    check("city life saved", js("data.city_life.card.has && data.city_life.trips.length === 2 && data.life.energy >= 0"))
    check("no script errors", not errs, str(errs))
    b.close()
print("FAILED: " + ", ".join(bad) if bad else "All tests passed.")
sys.exit(bool(bad))
