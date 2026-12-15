import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, OUT } from './_e1lib'
const LIRE = () => { const pan = document.querySelector('[data-testid=cal-panneau-etape]'); const o = [...pan.querySelectorAll('*')].find(e => /^Obstacles/.test((e.innerText || '').trim()) && e.children.length < 4); const r = o && o.getBoundingClientRect(); const pb = pan.getBoundingClientRect(); const foot = [...document.querySelectorAll('button')].find(b => /Poser les panneaux/.test(b.innerText)); return { texte: pan.innerText.slice(0, 700), obstacles: o ? { t: o.innerText.slice(0, 40), y: Math.round(r.y), bottom: Math.round(r.bottom), visible: r.bottom <= (foot ? foot.getBoundingClientRect().top : innerHeight) } : null, longueur: document.getElementById('cal-toit-longueur')?.value, largeur: document.getElementById('cal-toit-largeur')?.value, scroll: pan.scrollHeight + '/' + pan.clientHeight } }
test('1827r', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7r1827', null); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: '2 pans', exact: true }).first().click(); await page.waitForTimeout(500)
  await page.locator('#cal-toit-longueur').fill('12,4'); await page.locator('#cal-toit-largeur').fill('8,6')
  await page.getByRole('button', { name: 'Créer le toit' }).click(); await page.waitForTimeout(4000)
  R.apresToit = await page.evaluate(LIRE); await cap(page, 'ACAL1827-r1-toit-cree')
  for (let i = 1; i <= 2; i++) {
    await page.getByRole('button', { name: '+ Ajouter' }).first().click(); await page.waitForTimeout(1500)
    R['ajout' + i] = { btn: await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().x > 1000).map(b => b.innerText.trim().slice(0, 30))), ...await page.evaluate(LIRE) }
    await cap(page, `ACAL1827-r${i + 1}-apres-ajout${i}`)
    // pose de l'obstacle : clic sur le toit
    await page.mouse.click(560 + i * 90, 380 + i * 30); await page.waitForTimeout(1500)
    R['pose' + i] = await page.evaluate(LIRE)
  }
  await cap(page, 'ACAL1827-r4-final')
  ecrire('ACAL1827-reprise', R)
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Main.dc.html'); await p2.waitForTimeout(1500)
  await p2.screenshot({ path: OUT + '/captures/ACAL1827-r5-maquette.png' })
})
