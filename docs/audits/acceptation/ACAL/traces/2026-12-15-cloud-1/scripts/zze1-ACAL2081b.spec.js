import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('p7h', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7h', rect({ W: 12.4, H: 8.1, roofType: 'pitched', pitchDeg: 22, n: 0 })); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3500)
  const forme = () => page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0 && ['Plat', '1 pan', '2 pans', '4 pans'].includes(b.innerText.trim().split('\n').pop())).map(b => ({ t: b.innerText.trim().split('\n').pop(), pressed: b.getAttribute('aria-pressed'), bord: getComputedStyle(b).borderColor, bg: getComputedStyle(b).backgroundColor })))
  const info = async () => ({ pave: await page.evaluate(() => document.querySelector('[data-testid=cal-panneau-etape]').innerText.slice(0, 420)), pans: await page.evaluate(() => (document.body.innerText.match(/Pans\s*\n?\s*\d+/) || [''])[0]), pente: await page.evaluate(() => (document.body.innerText.match(/\d+° · [^\n]*|Toit plat/) || [''])[0]), pill: await page.evaluate(() => [...document.querySelectorAll('[role=status],[aria-live]')].map(e => e.innerText.trim()).filter(Boolean)) })
  R.avant = { f: await forme(), ...await info() }; await cap(page, 'ACAL2081-3-sans-obstacle-avant')
  await page.getByRole('button', { name: 'Plat', exact: true }).first().click(); await page.waitForTimeout(3500)
  R.apres = { f: await forme(), ...await info() }; await cap(page, 'ACAL2081-4-sans-obstacle-apres-plat')
  await page.reload(); await page.waitForTimeout(6000); await page.getByTestId('cal-etape-toit').click().catch(() => {}); await page.waitForTimeout(3000)
  R.apresF5 = { f: await forme(), ...await info() }
  ecrire('p7h', R)
})
