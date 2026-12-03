"""Record the two videos and the screenshots from the real app.
Needs: pip install websocket-client imageio-ffmpeg ; the app served at http://localhost:8123
Usage: python record.py <temp_dir> manual|demo|shots
"""
import base64, json, pathlib, subprocess, sys, time, urllib.request, os
import websocket, imageio_ffmpeg

TMP, what = pathlib.Path(sys.argv[1]), sys.argv[2]
OUT = pathlib.Path(__file__).parent.parent / "media"
OUT.mkdir(exist_ok=True)
PORT, FPS = 9400 + os.getpid() % 300, 12
CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
chrome = subprocess.Popen([CHROME, "--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", f"--remote-debugging-port={PORT}",
    "--remote-allow-origins=*", f"--user-data-dir={TMP / ('rec' + str(PORT))}", "--window-size=1280,720", "--hide-scrollbars", "--no-first-run", "about:blank"])
for _ in range(60):
    try:
        tabs = json.load(urllib.request.urlopen(f"http://localhost:{PORT}/json")); break
    except Exception: time.sleep(0.5)
ws = websocket.create_connection([t for t in tabs if t["type"] == "page"][0]["webSocketDebuggerUrl"], max_size=None, timeout=180)
n = 0
def call(method, **params):
    global n
    n += 1; ws.send(json.dumps(dict(id=n, method=method, params=params)))
    while True:
        m = json.loads(ws.recv())
        if m.get("id") == n:
            if "error" in m: raise RuntimeError(m["error"])
            return m["result"]
def js(code, wait=False):
    r = call("Runtime.evaluate", expression=code if wait else "(()=>{const v=eval(" + json.dumps(code) + ");return v&&typeof v==='object'&&!Array.isArray(v)?null:v})()", awaitPromise=wait, returnByValue=True)
    if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"])
    return r["result"].get("value")
call("Page.enable"); call("Emulation.setDeviceMetricsOverride", width=1280, height=720, deviceScaleFactor=1, mobile=False)
CAP = """(()=>{const d=document.createElement('div');d.id='cap';d.style.cssText='position:fixed;left:50%;top:76px;width:max-content;transform:translateX(-50%);background:#3a2614;color:#fff6e0;font:600 24px Georgia;padding:10px 22px;border-radius:6px;z-index:9;max-width:640px;text-align:center';document.body.append(d);
const s=document.createElement('style');s.textContent='.hl{outline:4px solid #1f5fa8;outline-offset:3px}';document.head.append(s)})()"""
def go(q):
    call("Page.navigate", url="http://localhost:8123/?" + q)
    for _ in range(240):
        time.sleep(0.25)
        try:
            if js(f"!!window.app&&location.search==={json.dumps('?' + q)}"): break
        except (RuntimeError, KeyError): pass
    js(CAP); js("document.getElementById('cap').hidden=true")
def png(fmt="jpeg", **k): return base64.b64decode(call("Page.captureScreenshot", format=fmt, **k)["data"])
proc = None
def start(name):
    global proc
    proc = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
        "-c:v", "libx264", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(OUT / name)], stdin=subprocess.PIPE)
def roll(sec, cap=None, hl=None, cam=None):
    """cam: (x,y,z,tx,ty,tz) glides there"""
    if cap is not None: js(f"(()=>{{const c=document.getElementById('cap');c.hidden={str(not cap).lower()};c.textContent={json.dumps(cap)}}})()")
    js("document.querySelectorAll('.hl').forEach(e=>e.classList.remove('hl'))")
    if hl: js(f"document.querySelector({json.dumps(hl)}).classList.add('hl')")
    if cam: js(f"window._a=[...app.camera.position.toArray(),...app.controls.target.toArray()];window._b={list(cam)}")
    total = int(sec * FPS)
    for i in range(total):
        if cam:
            t = (i + 1) / total; t = t * t * (3 - 2 * t)
            js(f"(()=>{{const v=_a.map((a,i)=>a+(_b[i]-a)*{t});app.camera.position.set(v[0],v[1],v[2]);app.controls.target.set(v[3],v[4],v[5])}})()")
        js(f"app.frame({1 / FPS})")
        proc.stdin.write(png(quality=88))
click = lambda sel: js(f"document.querySelector({json.dumps(sel)}).click()")
def evolve_roll(cap):
    js("app.evolve()"); js(f"(()=>{{const c=document.getElementById('cap');c.hidden=false;c.textContent={json.dumps(cap)}}})()")
    k = 0
    while js("app.busy()") and k < 900:
        js("app.frame(0.08)"); proc.stdin.write(png(quality=88)); k += 1
def finish(): proc.stdin.close(); proc.wait()

def day(sec=2.2, cap=None):
    """one roll, shown, then the bot's answer"""
    js("app.rollDice()"); roll(0.6, cap)
    roll(sec)
    js("if(app.state.phase==='move')app.go(app.game().advise(app.me()))"); roll(1.1)
def days(n):
    js(f"app.jump({n})"); js("app.settle()")

if what == "manual":
    go("rec&env=best&dice=11"); start("instruction-manual.mp4")
    roll(4, "Mannahatta: how to play")
    roll(4, "You arrive by ship. Pick a glowing coast tile.")
    js("app.begin(app.pickStart())"); roll(3, "Your people land. Pale tiles are unknown.")
    roll(4, "One roll a day. The number says which land you may enter.", "#rolls")
    day(2.5, "Roll the dice."); day(2.5, "Click a glowing tile to move, or stay.")
    roll(4, "You gather from your land. People eat grain and meat.", "#res")
    for k in range(40):
        if js("app.game().canBuild(app.me(),'settlement')"): break
        days(0); js("(()=>{const g=app.game(),a=app.me();g.roll(a);g.move(a,g.advise(a));a.done=true;g.endDay()})()"); js("app.jump(0)")
    roll(4, "Enough resources? Build a settlement.", "#b-settlement")
    js("document.getElementById('b-settlement').click()"); roll(3, "Your land gets a red border.")
    for k in range(30):
        js("app.rollDice()"); roll(0.4)
        if js("app.state.phase==='move'&&app.me().options.cells.length>1"): break
        js("if(app.state.phase==='move')app.go(app.game().advise(app.me()))"); roll(0.4)
    roll(2, "Stuck? Hint: the robot shows its best move and why.", "#hint"); click("#hint"); roll(4)
    js("if(app.state.phase==='move')app.go(app.game().advise(app.me()))"); roll(1.5)
    roll(2.5, "Made a mistake? Undo takes back the day.", "#undo"); click("#undo"); roll(2.5)
    days(40); roll(4, "Keep development above the black line.", "#dev")
    roll(3, "Too low for 10 days, and people rebel.", "#mood")
    click("#memory"); roll(4, "Show memory: good sites, rich land, robbers.", "#legend"); click("#memory")
    js("document.getElementById('newRules').open=true"); roll(4.5, "New rules: roads, floods, seasons, landmarks and more. Tick to turn off.", "#newRules"); js("document.getElementById('newRules').open=false")
    click("#auto"); roll(4.5, "Autoplay: watch the robot play and explain itself.", "#auto"); click("#manual"); roll(1)
    roll(3, "New board makes a new environment.", "#new"); click("#new"); roll(3)
    js("app.setMode('choose')"); roll(3, "Choose: compare two boards.", "#tabs"); js("app.setAuto(true)"); roll(4); js("app.skip()")
    roll(3, "Keep one. You get two variations of it.", "#keepA"); click("#keepA"); roll(3)
    js("app.setMode('evolve')"); roll(3, "Evolve: the computer improves the land.", "#evolvePanel")
    js("document.getElementById('epochs').value='10'"); evolve_roll("Each epoch changes one thing. It stays if people do better.")
    roll(3, "Filled dots were kept.", "#chart"); finish()
elif what == "demo":
    go("rec&env=worst&dice=3"); start("demo.mp4")
    roll(4, "Demo: from untouched land to a better environment")
    js("app.begin(app.pickStart())"); roll(3, "We land on a hard board: Robber country.")
    for k in range(3): day(1.2, "Day by day, the dice decide." if k == 0 else None)
    for k in range(400):
        if js("(()=>{const g=app.game();if(g.over)return true;g.autoDay();return g.groups.length>1})()"): break
    js("app.jump(0);app.settle();document.getElementById('reveal').click()"); roll(5, "Development stayed too low. Rebels formed a new group.", "#us")
    days(365); roll(5, "The year ends here.")
    js("app.setMode('choose')")
    for r in range(1, 4):
        js("app.setAuto(true)"); roll(4, f"Round {r}: two variations side by side."); js("app.skip()")
        a, b = js("app.state.slots.map(s=>s.game.scores().total)"); w = "A" if a >= b else "B"
        roll(4, f"{w} scores higher ({max(a, b):.0f} vs {min(a, b):.0f}). Keep {w}.", f"#keep{w}"); click(f"#keep{w}")
    js("app.setMode('evolve')"); roll(2, "Now evolution continues from our choice.", "#evolvePanel")
    evolve_roll("25 epochs: how people do decides what stays."); roll(5, "The result.", "#evolvePanel")
    js("app.setAuto(true)"); roll(6, "A year on the new board."); js("app.skip()"); roll(4, "The finished environment.", "#sideA"); finish()
else:
    def shot(name, q, extra="", hide=False):
        go("rec&" + q)
        if extra: js(extra)
        if hide: js("document.querySelectorAll('.card').forEach(e=>e.style.display='none')")
        js("app.settle();app.frame(0.01);app.settle();app.frame(0.01);app.frame(0.01)"); (OUT / (name + ".jpg")).write_bytes(png(quality=88))
    for d in range(1, 13):
        go(f"rec&env=divided&dice={d}&mode=evolve"); js("app.skip()")
        if js("app.game().groups.filter(g=>g.alive&&g.towns.length).length") >= 3: break
    for e in ("worst", "evolved", "best", "divided", "dry", "maze"): shot("env-" + e, f"env={e}&dice={d if e == 'divided' else 2}&mode=evolve", "app.skip()", True)
    shot("hero", "env=best&dice=11", "app.jump(80)", True)
    shot("start", "env=best&dice=11")
    shot("nature", "env=best&dice=11", "app.begin(app.pickStart())")
    shot("move", "env=best&dice=11", "app.begin(app.pickStart());for(let i=0;i<60;i++){app.rollDice();app.frame(0.1);app.frame(0.1);app.frame(0.1);app.frame(0.1);if(app.state.phase==='move'){if(app.me().options.cells.length)break;app.go(null)}}")
    shot("grown", "env=best&dice=11", "app.jump(80)")
    shot("memory", "env=best&dice=11", "app.jump(95);document.getElementById('memory').click()")
    shot("split", "env=worst&dice=3", "app.jump(0);(()=>{const g=app.game();while(!g.over&&g.groups.length<2)g.autoDay();for(let i=0;i<12;i++)g.autoDay()})();app.jump(0);app.lookAt(app.game().groups[1].cell,true);document.getElementById('reveal').click()")
    shot("winter", "env=best&dice=11", "app.jump(296)")
    shot("true-height", "env=best&mode=evolve", "document.getElementById('height').click()", True)
    shot("choose", "env=worst&mode=choose", "app.skip()")
    go("rec&env=worst&mode=evolve"); js("app.evolve()")
    while js("app.busy()"): time.sleep(0.5)
    js("app.settle();app.frame(0.01);app.frame(0.01)"); (OUT / "evolve.jpg").write_bytes(png(quality=88))
call("Browser.close")