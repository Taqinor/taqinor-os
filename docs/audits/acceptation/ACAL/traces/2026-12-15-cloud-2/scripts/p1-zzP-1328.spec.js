import { test } from '@playwright/test'
import { amorcer, ecrire, ouvrir, carteRefusee, creerCal, rect } from './_e2lib'
const S = (page, n) => page.screenshot({ path: `/home/user/sortie/p1/captures/ACAL1328_${n}.png` })
test('1328', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const cal = await creerCal(request, 'P1-cotes', (ex) => { const d = rect({ W: 12.4, H: 8.1, n: 0 })(ex); delete d.poseSurfaces; return d }); R.cal = cal
  R.err = await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2500)
  await S(page, '1_plan')
  const cotes = async () => page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.children.length===0 && /^\d+,\d m$/.test((e.textContent||'').trim())).map(e => e.textContent.trim()))
  R.cotes0 = await cotes()
  await page.mouse.move(722,342); await page.mouse.down(); await page.mouse.move(760,320,{steps:8}); await page.mouse.move(800,300,{steps:8}); await page.mouse.up(); await page.waitForTimeout(1200)
  await S(page,'2_glisse'); R.cotes1 = await cotes()
  await page.getByRole('button',{name:'3D',exact:true}).click(); await page.waitForTimeout(2500)
  await S(page,'3_3d'); R.cotes3d = await cotes()
  await page.getByRole('button',{name:'Plan',exact:true}).click(); await page.waitForTimeout(1500); R.cotesPlan2 = await cotes()
  await page.getByRole('link',{name:/Montrer au client/}).click(); await page.waitForTimeout(4000)
  await S(page,'4_presentation'); R.url = page.url(); R.cotesPres = await cotes()
  R.txtPres = (await page.locator('body').innerText()).slice(0,400)
  await page.goto('http://localhost:4173/devis/mon-toit'); await page.waitForTimeout(3000)
  await S(page,'5_public'); R.pub = (await page.locator('body').innerText()).slice(0,600); R.cotesPub = await cotes()
  R.pitch = await page.evaluate(() => (window.__taqinorMap || null) && 1)
  // pointer drag du sommet haut-droit : repéré par pixel (cercles blancs à liseré or) -> on tente les coordonnées de la capture 1 (à ajuster après lecture)
  R.vp = page.viewportSize()
  ecrire('ACAL1328a', R)
})
