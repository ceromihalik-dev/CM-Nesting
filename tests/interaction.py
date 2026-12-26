"""Interactive CAD import, nesting, manual correction and project round trip.
Run after build.py. Set CHROME_BIN for a local Chromium executable.
"""
from io import BytesIO
from pathlib import Path
import json
import os
import shutil
import zipfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "win" / "cm-nesting.html"
SHELL = ROOT / "win" / ".tools" / "chrome-headless-shell-linux64" / "chrome-headless-shell"
FRAME = """<svg xmlns="http://www.w3.org/2000/svg" width="360mm" height="160mm" viewBox="0 0 360 160">
 <g id="Rahmen"><rect width="200" height="160"/><rect x="30" y="30" width="140" height="100"/></g>
 <g id="Plättchen"><rect x="230" y="20" width="58" height="34"/></g>
 <g id="Muster"><polygon points="310,50 345,50 345,75 328,75 328,90 310,90"/></g>
</svg>"""
LINES = """0 SECTION 2 HEADER 9 $INSUNITS 70 4 0 ENDSEC 0 SECTION 2 ENTITIES
0 LINE 8 Füllung 10 0 20 0 11 28 21 0
0 LINE 8 Füllung 10 28 20 0 11 28 21 19
0 LINE 8 Füllung 10 28 20 19 11 0 21 19
0 LINE 8 Füllung 10 0 20 19 11 0 21 0.08
0 ENDSEC 0 EOF"""

def data(name, value):
    return {"name":name, "mimeType":"application/octet-stream",
            "buffer":value.encode() if isinstance(value,str) else value}

def run():
    chrome = os.environ.get("CHROME_BIN") or (str(SHELL) if SHELL.exists() else shutil.which("chromium"))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome)
        p = browser.new_page(viewport={"width":1440,"height":920},locale="de-DE",accept_downloads=True)
        p.set_default_timeout(5000)
        js = p.evaluate
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto(APP.as_uri())
        def ready():
            p.locator("#busy").wait_for(state="hidden",timeout=20000)
            assert not p.locator("#modal").is_visible(), p.inner_text("#modalBody")
        def compute():
            p.click("#run")
            ready()
            return js("encodePlan()")
        def download(trigger):
            with p.expect_download() as dl:
                trigger()
            return dl.value.path().read_bytes()
        def bbox(i):
            b = p.locator(f'[data-piece="{i}"] path').bounding_box()
            return (b['x'], b['y'], b['width'], b['height'])
        def circle(i):
            x,y,w,h = bbox(i)
            p.mouse.move(x-7,y-7)
            p.mouse.down()
            for u,v in [(x+w+7,y-7),(x+w+7,y+h+7),(x-7,y+h+7),(x-7,y-7)]:
                p.mouse.move(u,v,steps=6)
            p.mouse.up()
        def move(i, millimetres_x, millimetres_y):
            x,y,w,h = bbox(i)
            s = js("view.scale")
            p.mouse.move(x+w/2,y+h/2)
            p.mouse.down()
            p.mouse.move(x+w/2+s*millimetres_x,y+h/2+s*millimetres_y,steps=6)
            p.mouse.up()

        # Initial demo is replaced, valid inputs are kept even if another is broken.
        ready()
        p.set_input_files("#cad", [data("Rahmen.svg",FRAME), data("Füllung.dxf","\n".join(LINES.split())+"\n"),data("bad.svg","<svg><bad/>")])
        p.locator("#modal").wait_for()
        assert "bad.svg" in p.inner_text("#modalBody")
        p.click("#close")
        assert js("files.map(f=>f.name)") == ["Rahmen.svg","Füllung.dxf"]
        assert js("files[1].open.length") == 1
        p.click('[data-settings="1"]')
        p.select_option("#tol",value=".1")
        p.click('#modalButtons .primary')
        assert js("files[1].items.length") == 1, js("files[1].warnings")
        p.click('[data-settings="0"]')
        p.locator('.incl').nth(2).uncheck()
        p.select_option("#inputUnit",value="mm")
        p.click('#modalButtons .primary')
        assert js("parts.map(a=>[a.w,a.h])") == [[200,160],[58,34],[28,19]]
        assert p.locator(".partRow").count() == 3

        # Typing a quantity, then immediately clicking the corresponding shape
        # must retain the quantity and toggle the checkbox precisely once.
        box = p.locator('[data-count="1"]')
        box.fill("5")
        p.locator('[data-piece="1"] path').click()
        assert box.input_value() == "5" and js("parts[1].qty===5 && !parts[1].on")
        box.fill("1")
        box.blur()
        # Lasso, additive selection and selection between drawings.
        p.click('#none')
        assert p.is_disabled('#run')
        p.click('button[data-tool="lasso"]')
        # A concave lasso containing each corner but intersecting an edge
        # must leave the entire rectangle outside the selection.
        x,y,w,h = bbox(0)
        p.mouse.move(x-7,y-7)
        p.mouse.down()
        for u,v in [(x+8,y-7),(x+w/2,y+h/3),(x+w-8,y-7),(x+w+7,y-7),
                    (x+w+7,y+h+7),(x-7,y+h+7),(x-7,y-7)]:
            p.mouse.move(u,v,steps=6)
        p.mouse.up()
        assert js("parts.map(a=>a.on)") == [False,False,False]
        circle(0)
        assert js("parts.map(a=>a.on)") == [True,False,False]
        p.keyboard.down('Shift')
        circle(1)
        p.keyboard.up('Shift')
        assert js("parts.map(a=>a.on)") == [True,True,False]
        p.select_option('#sourceFile',value='1')
        p.click('#recognize')
        assert js("parts.map(a=>a.on)") == [True,True,True]
        p.locator('[data-enable="2"]').uncheck()
        p.click('[data-rename="1"]')
        p.fill('#rename','Einlage <A> & "B"')
        p.click('#modalButtons .primary')
        assert p.inner_text('[data-rename="1"]').endswith('Einlage <A> & "B"')
        p.click('[data-inc="1"]')
        p.click('[data-dec="1"]')
        p.fill("#w","220")
        p.fill("#h","180")
        p.fill("#margin","10")
        p.fill("#gap","5")
        p.uncheck("#multi")
        p.uncheck("#holes")
        limited = compute()
        assert len(limited['missing']) == 1 and len(limited['sheets']) == 1
        p.click("#report button")
        assert 'Einlage <A>' in p.inner_text("#modalBody")
        p.click("#close")
        p.check("#multi")
        assert len(compute()['sheets']) == 2
        p.select_option("#which",value='1')
        assert p.locator('.piece').count() == 1
        p.check("#holes")
        p.uncheck("#multi")
        plan = compute()
        assert len(plan["sheets"]) == 1 and not plan["missing"]
        assert p.locator(".stat b").nth(2).inner_text() == "1"
        assert p.locator('.piece').count() == 2

        # A colliding drag must revert. A valid drag can rotate and be undone.
        move(1,-20,0)
        assert js("encodePlan()") == plan
        move(1,30,27)
        moved = js("encodePlan()")
        assert moved != plan and not p.is_disabled("#undo")
        p.keyboard.press("r")
        rotated = js("encodePlan()")
        assert rotated != moved
        p.keyboard.press("Control+z")
        assert js("encodePlan()") == moved
        p.click("#undo")
        assert js("encodePlan()") == plan
        move(1,30,27)
        p.click('#turn')
        assert js("encodePlan()") == rotated

        # Save, reopen, reject a colliding plan, and retain the prior valid project.
        saved = download(lambda: p.click("#save"))
        decoded = json.loads(saved)
        assert decoded['plan'] == rotated
        p.click("#new")
        assert p.locator('.piece').count() == 0
        p.set_input_files('#project',data('Rahmen.cmnest',saved))
        p.locator('.piece').first.wait_for()
        assert js("encodePlan()") == rotated
        assert js("files[0].excluded") == ['Muster'] and js("files[1].tol") == .1
        assert js("parts.map(a=>a.on)") == [True,True,False]
        assert js("parts[1].name") == 'Einlage <A> & "B"'
        decoded['plan']['sheets'][0][1].update(x=10,y=10)
        p.set_input_files('#project',data("bad.cmnest",json.dumps(decoded)))
        p.locator('#modal').wait_for()
        assert 'Abstand' in p.inner_text("#modalBody")
        p.click('#close')
        assert js("encodePlan()") == rotated

        # ZIP contains one drawing of each type, both import back with a nested part.
        p.click("#export")
        zipped = download(lambda: p.click("#modalButtons .primary"))
        with zipfile.ZipFile(BytesIO(zipped)) as z:
            assert z.testzip() is None and len(z.namelist()) == 3
            drawings = [data(n,z.read(n)) for n in z.namelist() if n.endswith(('.svg','.dxf'))]
        p.click("#new")
        p.set_input_files("#cad",drawings)
        p.locator('#sourceFile').wait_for()
        assert js("files.map(f=>f.items.map(a=>a.rings.length))") == [[2,1],[2,1]]
        assert js("files.every(f=>!f.warnings.length)")
        p.click("#new")
        p.locator('#modal').wait_for()
        p.click('#modalButtons button:first-child')
        assert p.locator('.partRow').count() == 4

        # Compact view and touch-sized controls.
        p.set_viewport_size(dict(width=390,height=820))
        p.click('[data-pane="left"]')
        p.click('[data-file="1"]')
        assert p.locator('#sourceFile').is_visible()
        p.click('[data-pane="right"]')
        p.fill("#w","0")
        assert p.is_disabled('#run')
        p.fill("#w","800")
        assert len(compute()['sheets']) == 1
        assert p.locator('#stage').is_visible()
        assert not errors, errors
        print("PASS: mixed import, layers, tolerance, lasso, hole use, extra sheets, invalid and valid drags, rotation, undo, project round trip, bad project, ZIP reimport, compact view")
        browser.close()

if __name__ == "__main__":
    run()
