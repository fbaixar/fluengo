from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
url=(root/'prototipo/index.html').as_uri()
errors=[]
with sync_playwright() as p:
 b=p.chromium.launch()
 page=b.new_page()
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
 for width in (390,1280):
  page.set_viewport_size(dict(width=width,height=844))
  for theme in ('light','dark'):
   page.emulate_media(color_scheme=theme,reduced_motion='reduce')
   for route in 'ola idiomas inicio trilha historia revisao progresso entrar criar vazio carregando erro offline fim 1 2 3 4 5 6 7 8 9 10'.split():
    page.goto(url+'#'+route)
    page.wait_for_selector('h1',timeout=1500)
    page.evaluate('document.fonts.ready')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(route,width)
    assert page.evaluate('innerWidth>390||document.querySelector("header").offsetHeight<=56'),route
    assert page.evaluate('[...document.querySelectorAll("a,button,input")].every(e=>e.offsetHeight>=44&&e.offsetWidth>=44)'),route
    if route in ('ola','inicio','3'):
     page.screenshot(path=root/f'capturas/{route}-{width}-{theme}.jpg',quality=78,full_page=True)
   page.goto(url+'#3')
   page.keyboard.press('Tab')
   assert page.evaluate('document.activeElement.matches(":focus-visible")')
   page.locator('.option').first.click()
   page.locator('footer button').last.click()
   assert 'pista' in page.locator('main').inner_text().lower()
   page.locator('footer button').last.click()
   page.locator('.option').nth(1).click()
   page.locator('footer button').last.click()
   assert 'Acertou' in page.locator('main').inner_text()
 b.close()
assert not errors,errors
print('96 telas, teclado e pista com nova tentativa OK. Console sem erros.')
