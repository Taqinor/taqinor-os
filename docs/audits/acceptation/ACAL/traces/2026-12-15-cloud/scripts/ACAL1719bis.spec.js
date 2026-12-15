import { test } from '@playwright/test'
import { writeFileSync } from 'fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, rect, OUT } from './_t1lib'
test('ACAL1719 bis explo', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2b-1719', (ex) => { const d = rect({ W: 30, H: 20, n: 18, neededPanels: 400 })(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, id); await page.waitForTimeout(2000)
  const r = { id }
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const sel = page.locator('#rp9-pan-module-select')
  await sel.selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(2500)
  r.moduleChoisi = await sel.evaluate(e => e.options[e.selectedIndex].text)
  await cap(page, 'ACAL1719bis_1_module_jinko')
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true })
  r.ddN = await dd.count()
  r.options = await dd.first().evaluate(e => [...e.options].map(o => o.text))
  await cap(page, 'ACAL1719bis_2_menu_onduleur')
  const huawei = r.options.find(t => /Huawei 10kW/.test(t)); r.huawei = huawei || null
  if (huawei) { await dd.first().selectOption({ label: huawei }); await page.waitForTimeout(3000) }
  await cap(page, 'ACAL1719bis_3_onduleur_choisi')
  r.apresChoix = await page.getByTestId('cal-panneau-etape').innerText()
  const b = page.getByRole('button', { name: /Raccorder automatiquement/ }).filter({ visible: true }).first()
  r.auto = await b.count()
  if (r.auto) { await b.click(); await page.waitForTimeout(6000) }
  await cap(page, 'ACAL1719bis_4_apres_raccorder')
  r.apresRaccord = await page.getByTestId('cal-panneau-etape').innerText()
  r.messages = await page.evaluate(() => [...document.querySelectorAll('[role=alert],[role=status],.toast,[data-sonner-toast]')].map(e => e.innerText.trim()).filter(Boolean))
  r.flash = await page.evaluate(() => document.querySelector('#rp9-status')?.innerText)
  r.apresRaccordGuide = r.apresRaccord
  await cap(page, 'ACAL1719bis_5_guide_plan')
  r.legende = await page.evaluate(() => document.body.innerText.match(/[^\n]*(chaîne|Chaîne)[^\n]*/g)?.slice(0, 40))
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first()
  await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1500)
  r.depl = await dep.evaluate(e => e.innerText + ' | ' + (e.getAttribute('aria-pressed') ?? ''))
  await cap(page, 'ACAL1719bis_6_deplacer_actif')
  const texte = () => page.evaluate(() => document.body.innerText)
  const base = await texte()
  r.survols = []
  let k = 0
  for (const [x, y] of [[490, 560], [540, 590], [600, 620], [640, 650], [520, 640]]) {
    await page.mouse.move(x, y); await page.waitForTimeout(900)
    const t = await texte(); const nouveau = t.split('\n').filter(l => l.trim() && !base.includes(l))
    r.survols.push({ x, y, nouveau })
    await cap(page, 'ACAL1719bis_8_survol_' + (++k))
  }
  const fs = await import('fs')
  const merge = (nom, extra) => { let prev = {}; try { prev = JSON.parse(fs.readFileSync(`${OUT}/${nom}.json`, 'utf8')) } catch {} ; prev.reprise = { theme: 'clair', ...extra }; writeFileSync(`${OUT}/${nom}.json`, JSON.stringify(prev, null, 2)) }
  merge('ACAL1719', r)
  merge('ACAL1641', { id: r.id, depl: r.depl, survols: r.survols, moduleChoisi: r.moduleChoisi, huawei: r.huawei })
})
