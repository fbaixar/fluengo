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
        p.locator('.stone[aria-current]').click()
        p.wait_for_function('step===1')
        p.evaluate("document.querySelector('footer button').click()")
        p.wait_for_timeout(410)
        assert p.evaluate('step===1')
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
        def demo(state,route,lang='en'):
            p.goto((root/'prototipo/index.html').as_uri()+'?curso='+lang+'&demo='+state+'#'+route)
            p.wait_for_function("r=>route===r",arg=route)
        demo('ovo','ninho')
        click('pat')
        shot('ovo')
        demo('filhote','nasceu')
        p.wait_for_timeout(1100)
        shot('nasceu')
        demo('colecao','loja')
        assert 'Coleção completa' in p.inner_text('.store')
        shot('colecao')
        p.context.set_offline(True)
        demo('jovem','loja')
        assert 'Sem conexão' in p.inner_text('.store')
        shot('offline')
        p.context.set_offline(False)
        click('item-4')
        click('buy')
        click('use')
        assert p.evaluate('wardrobe.chapeu===4')
        click('item-20')
        click('buy')
        click('use')
        assert p.evaluate('wardrobe.ninho===20')
        page('ninho')
        shot('vestir')
        p.emulate_media(reduced_motion='reduce')
        page('trilha')
        assert not p.evaluate("document.querySelector('.woods').getAnimations({subtree:true}).length")
        p.locator('.compass select').focus()
        p.keyboard.press('ArrowUp')
        p.keyboard.press('Tab')
        p.keyboard.press('Enter')
        p.wait_for_function("route==='ninho'")
        p.emulate_media(reduced_motion='no-preference')
        for width,height in [(360,640),(390,844),(412,915),(1280,800)]:
            p.set_viewport_size(dict(width=width,height=height))
            for theme in ['dark','light']:
                p.emulate_media(color_scheme=theme)
                for view in ['trilha','ninho','loja']:
                    demo('jovem' if view=='trilha' else 'colecao',view,'es')
                    p.evaluate("theme=>root.dataset.theme=theme",theme)
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,view)
                    assert p.evaluate("Array.from(document.querySelectorAll('button,a,input,select')).filter(e=>e.offsetWidth).every(e=>e.offsetWidth>=44&&e.offsetHeight>=44)"),(width,view)
                    if width in [390,1280]:shot(f'{view}-{width}-{theme}')
        count=p.evaluate("""()=>{
          let cells=[]
          catalog.forEach((o,i)=>{
            for(let a=minAge(o);a<=4;a++)cells.push('<div>'+pet(a,{[o.category]:i})+'</div>')
          })
          document.body.innerHTML='<style>body{display:grid;grid-template-columns:repeat(8,1fr);background:#d0f4ea}body .pet{width:146px;height:136px}</style>'+cells.join('')
          return cells.length
        }""")
        assert count==87
        print(count,'combinações')
        p.screenshot(path=str(root/'capturas/019-itens.jpg'),full_page=True,quality=80)
        p.set_viewport_size(dict(width=390,height=844))
        demo('jovem','trilha','es')
        cdp=p.context.new_cdp_session(p)
        cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
        print('FPS 4x',p.evaluate("""()=>new Promise(resolve=>{
        const w=document.querySelector('.woods')
        let start,frames=0
        function tick(t){
          start??=t
          w.scrollTop-=4
          if(t-start>=3000)return resolve(frames*1000/(t-start))
          frames++
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        })"""))
        assert not errors,errors
    finally:browser.close()
