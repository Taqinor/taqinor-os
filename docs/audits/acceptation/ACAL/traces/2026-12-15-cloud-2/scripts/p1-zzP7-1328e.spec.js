import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { amorcer, ouvrir, carteRefusee, creerCal, rect } from './_e2lib'
const S = (page, n) => page.screenshot({ path: `/home/user/sortie/p1/captures/ACAL1328r_${n}.png` })
test('1328e', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  const R = { writes: [], all: [], phase: 'avant' }
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const cal = await creerCal(request, 'P7-cotes', (ex) => { const d = rect({ W: 12.4, H: 8.1, n: 0 })(ex); delete d.poseSurfaces; return d }); R.cal = cal
  R.err = await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2500)
  await S(page, '3_atelier_avant')
  R.btns0 = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)).filter(Boolean))
  // on n'écoute qu'à partir d'ici
  page.on('request', q => { const m = q.method(); R.all.push(`[${R.phase}] ` + m + ' ' + q.url().slice(0, 140)); if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') R.writes.push(`[${R.phase}] ` + m + ' ' + q.url().slice(0, 160) + ' body=' + (q.postData() || '').slice(0, 80)) })
  writeFileSync('/home/user/sortie/p1/ACAL1328re.json', JSON.stringify(R, null, 2))
  R.mark = R.all.length; R.phase = 'glisse'
  await page.mouse.move(722, 342); await page.mouse.down(); await page.mouse.move(760, 320, { steps: 8 }); await page.mouse.move(800, 300, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(2500)
  await page.waitForTimeout(3000); R.phase = 'avant-annuler'; R.phase = 'avant-annuler'
  await S(page, '4_atelier_glisse')
  R.btns1 = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)).filter(Boolean))
  R.statut1 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0]).catch(() => null)
  writeFileSync('/home/user/sortie/p1/ACAL1328re.json', JSON.stringify(R, null, 2))
  R.nAnnuler = await page.getByRole('button', { name: /^Annuler$/ }).count()
  R.phase = 'annuler'; await page.getByRole('button', { name: /^Annuler$/ }).first().click(); await page.waitForTimeout(3000)
  await S(page, '5_atelier_annule')
  R.statut2 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0]).catch(() => null)
  R.surface2 = await page.evaluate(() => document.body.innerText.match(/Surface du toit\s*\n?\s*[\d\s,]+/)?.[0])
  await page.waitForTimeout(12000)
  R.statut3 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0]).catch(() => null)
  R.nReqApres = R.all.length - R.mark
  R.reqsApres = R.all.slice(R.mark)
  const bd = await request.get('http://127.0.0.1:8001/api/django/calepinage/calepinages/' + cal.id + '/layout/'); R.layoutServeur = (await bd.text()).slice(0, 0) + (bd.status())
  writeFileSync('/home/user/sortie/p1/ACAL1328re.json', JSON.stringify(R, null, 2))
})
