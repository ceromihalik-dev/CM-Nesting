"""Cross-window stock consistency, QR labels, opt-in and explicit consumption."""
from pathlib import Path
import os, sys, time
import fitz, zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright,expect

html=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def open_store(p):
    p.click('#stock')
    p.click('#manageOffcuts')
    p.wait_for_selector('#offcutManager')

def desk(p):
    p.locator('#modal').wait_for(state='hidden')
    p.locator('#busy').wait_for(state='hidden')

def arranged(p):
    until=time.monotonic()+15
    while time.monotonic()<until:
        if p.evaluate('!!result&&!worker'):
            return
        p.wait_for_timeout(50)
    raise AssertionError(p.inner_text('#modalBody'))

def ok(p):
    p.click('#modalButtons .primary')

def close(p):
    p.click('#close')

def next_role(p,selector):
    p.locator(selector).first.wait_for()

def main():
  with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    ctx=browser.new_context(offline=True,locale='de-DE',accept_downloads=True,viewport={'width':1366,'height':768})
    errors=[]
    def create():
        page=ctx.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(html.as_uri())
        desk(page)
        return page
    p=create()
    before=p.evaluate('projectJSON()')
    p.click('#stock')
    assert not p.locator('#manageOffcuts').count()
    close(p)
    p.click('#preferences')
    assert not p.is_checked('#enableOffcuts')
    p.check('#enableOffcuts');close(p)
    assert not p.evaluate('inventory098.enabled()')
    p.click('#preferences');p.check('#enableOffcuts');ok(p);desk(p)
    assert p.evaluate('projectJSON()')==before
    p.reload();desk(p)
    assert p.evaluate('inventory098.enabled()')
    open_store(p)
    p.click('#ocNew')
    p.fill('#ocWidth','-1');p.fill('#ocHeight','1100');ok(p)
    assert p.inner_text('#ocError')
    p.fill('#ocWidth','1650');p.fill('#ocPlace','Regal Ä <B>');ok(p)
    next_role(p,'[data-oc]')
    assert 'R-000001' in p.inner_text('#ocList') and 'Regal Ä <B>' in p.inner_text('#ocList')
    assert '76,23' in p.inner_text('#ocList')
    p.fill('#ocSearch','R-000005')
    assert not p.locator('[data-oc]').count()
    p.fill('#ocSearch','R-000001')
    with p.expect_download() as save:p.click('[data-oc-qr]')
    with fitz.open(stream=save.value.path().read_bytes(),filetype='pdf') as doc:
        pix=doc[0].get_pixmap(matrix=fitz.Matrix(3,3))
        text=zxingcpp.read_barcode(Image.frombytes('RGB',(pix.width,pix.height),pix.samples)).text
        assert 'R-000001' in text and 'Regal Ä <B>' in text and '1650' in text.replace('.',''),text
    print('PASS default off, preference cancel and reload, validation, value, filtering and decoded QR PDF.')
    q=create()
    assert q.evaluate('archiveId')!=p.evaluate('archiveId')
    q.set_viewport_size(dict(width=920,height=640))
    open_store(q)
    assert q.evaluate("$('modalBody').scrollWidth===$('modalBody').clientWidth")
    p.click('[data-oc-reserve]')
    next_role(p,'[data-oc-release]')
    q.click('[data-oc-reserve]')
    expect(q.locator('#modalBody')).to_contain_text('Bestand hat sich geändert')
    assert q.evaluate('work.stocks.length')==0
    ok(q);next_role(q,'[data-oc-release]')
    assert not q.locator('[data-oc-reserve]').count()
    assert p.evaluate('work.stocks[0].qty===1&&work.stocks[0].offcut==="R-000001"&&stockList()[1].preferRest')
    p.uncheck('#ocPrefer');assert not p.evaluate('stockList()[1].preferRest')
    p.check('#ocPrefer')
    close(p)
    p.evaluate('work.seconds=.6;work.alternatives=1;parts.forEach((v,i)=>{v.on=i===0;v.qty=1});changedPlan()')
    p.click('#run')
    arranged(p)
    assert p.evaluate('result.stockIds[0]===work.stocks[0].id'),p.evaluate('result.stockIds')
    p.click('#preferences');p.uncheck('#enableOffcuts');ok(p);desk(p)
    p.click('#run')
    expect(p.locator('#modalBody')).to_contain_text('Projekt enthält reservierte Reststücke')
    close(p)
    p.click('#preferences');p.check('#enableOffcuts');ok(p);desk(p)
    open_store(p);next_role(p,'[data-oc-release]')
    assert p.evaluate('work.stocks.length')==1
    print('PASS conflicting reservation, preferred larger offcut, disabling preserves stock and blocks re-use.')
    q.click('[data-oc-release]');ok(q);next_role(q,'[data-oc-reserve]')
    ok(p)
    assert p.locator('#offcutBooking').is_visible()
    p.check('#ocCut0');p.check('#ocConfirm');ok(p)
    expect(p.locator('#modalBody')).to_contain_text('Bestand hat sich geändert')
    ok(p);next_role(p,'[data-unlink]');p.click('[data-unlink]');ok(p)
    assert not p.evaluate('result')
    close(p);open_store(p);p.click('[data-oc-reserve]');next_role(p,'[data-oc-release]');close(p)
    p.click('#run');arranged(p)
    assert p.evaluate('result.stockIds[0]===work.stocks[0].id')
    stale=p.evaluate('projectJSON()')
    close(q)
    assert q.evaluate('async raw=>await loadProject(new Blob([raw]))',stale)
    open_store(q);ok(q)
    open_store(p);ok(p)
    assert not p.is_enabled('#modalButtons .primary')
    p.check('#ocCut0');p.check('#ocKeep0')
    assert not p.is_enabled('#modalButtons .primary')
    p.fill('#ocW0','1800');p.check('#ocConfirm');ok(p)
    assert p.inner_text('#ocError')
    p.fill('#ocW0','125');p.fill('#ocH0','75');p.fill('#ocL0','B 02')
    p.check('#ocConfirm');ok(p)
    next_role(p,'#offcutManager')
    assert 'R-000002' in p.inner_text('#ocList') and '125 × 75 mm' in p.inner_text('#ocList')
    assert p.locator('[data-oc]').count()==1
    q.check('#ocCut0');q.check('#ocKeep0');q.check('#ocConfirm');ok(q)
    expect(q.locator('#modalBody')).to_contain_text('bereits gebucht')
    ok(q);next_role(q,'[data-unlink]')
    assert q.locator('[data-oc]').count()==1
    close(q)
    q.set_viewport_size(dict(width=1366,height=768))
    q.click('#run');next_role(q,'[data-unlink]')
    assert q.evaluate('!worker')
    close(q)
    assert q.evaluate('async raw=>await loadProject(new Blob([raw]),false,true)',stale)
    assert q.evaluate('!work.stocks.length&&!result')
    assert q.evaluate('archiveId')!=p.evaluate('archiveId')
    assert not errors,errors
    print('PASS stale reservation, confirmed measured remnant, repeated consumption blocked across windows, detached template.')
    browser.close()

if __name__=='__main__':main()
