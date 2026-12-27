from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
root=Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    try:
        p=browser.new_page(viewport=dict(width=390,height=844))
        p.set_default_timeout(3000)
        errors=[]
        p.on("pageerror", lambda e:errors.append(str(e)))
        def page(hash):
            p.goto((root/'prototipo/index.html').as_uri()+'#'+hash)
            p.wait_for_function("h=>route===h",arg=hash)
        def click(a):p.locator('[data-action="'+a+'"]').first.click()
        page('trilha')
        assert p.locator('.grove').count()==10 and p.locator('.stone').count()==40,errors
        page('1')
        p.evaluate("()=>document.querySelector('footer button').click()")
        p.wait_for_function("step===2")
        p.evaluate("()=>document.querySelector('footer button').click()")
        p.wait_for_timeout(420)
        assert p.evaluate("step") == 2
        if 'mapa' in sys.argv:sys.exit()
        page('trilha')
        click('stop-1')
        p.wait_for_timeout(420)
        click('reveal')
        p.wait_for_timeout(450)
        click('learn')
        p.wait_for_function("route==='nasceu'")
        assert p.evaluate("xp===20 && seeds===10")
        page('ninho')
        p.fill('#nome','carlos-Flui')
        assert 'Carlos-Flui' in p.inner_text('output')
        click('saveName')
        if 'ovo' in sys.argv:sys.exit()
        page('loja')
        assert p.locator('.goods').count()==24
        click('buy')
        assert p.evaluate("seeds===0 && xp===20")
        click('use')
        assert p.evaluate("affection===1")
        def shot(name):
            p.wait_for_timeout(150)
            p.screenshot(path=str(root/'capturas'/('019-'+name+'.jpg')),quality=72)
        page('trilha')
        shot('mata')
        page('ninho')
        shot('ninho')
        page('loja')
        click('item-4')
        shot('loja')
        assert not errors,errors
    finally:browser.close()
