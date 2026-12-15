import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrireReprise } from './_t1lib'
test('T4bis 1737', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T4b-1737', { facture_hiver: '900', facture_ete: '900' })
  const r = { id, lead, etat_depart: 'état préparé par le shell : CompanyProfile(pk=1).fuseau_horaire vidé (était « Africa/Casablanca », à restaurer) ; calepinage par API, toit créé à l\'écran' }
  r.err = await ouvrir(page, id, ''); await page.waitForTimeout(5000)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  await page.locator('#cal-toit-longueur').fill('12'); await page.locator('#cal-toit-largeur').fill('8')
  await page.locator('.cal-toit-creer').click(); await page.waitForTimeout(5000)
  const lire = () => page.evaluate(() => { const t = document.body.innerText; const ms = (t.match(/[^\n]*heure légale[^\n]*/gi) || []); const liens = [...document.querySelectorAll('a')].filter(a => /Site|imagerie|site/.test(a.innerText) && /reglages/.test(a.getAttribute('href') || '')).map(a => ({ href: a.getAttribute('href'), texte: a.innerText, visible: !!a.offsetParent })); return { phrases: ms, liens } })
  r.toitGuide = await lire(); await cap(page, 'T4b1737_1_toit_guide')
  // chercher la phrase : bouton Soleil / 3D ; sinon mode Expert
  for (const nom of ['Soleil', '3D']) { const b = page.getByRole('button', { name: nom, exact: true }).first(); if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(3500); r['apres' + nom] = await lire() } }
  await cap(page, 'T4b1737_2_soleil')
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(4000)
  r.expert = await lire(); await cap(page, 'T4b1737_3_expert')
  const lien = page.locator('a[href*="reglages#site"]').filter({ visible: true }).first()
  r.lienCount = await page.locator('a[href*="reglages#site"]').count()
  if (await lien.count()) {
    await lien.scrollIntoViewIfNeeded(); r.lienTexte = await lien.innerText(); r.lienHref = await lien.getAttribute('href')
    await cap(page, 'T4b1737_4_phrase_et_lien')
    const [nouv] = await Promise.all([context.waitForEvent('page', { timeout: 8000 }).catch(() => null), lien.click()])
    const p2 = nouv || page; await p2.waitForTimeout(4000)
    r.apresClic = { url: p2.url(), nouvelOnglet: !!nouv, sectionSite: await p2.evaluate(() => { const s = document.getElementById('site'); const b = s?.getBoundingClientRect(); return { present: !!s, titre: s?.innerText.slice(0, 100), top: b?.top, h: innerHeight } }) }
    await p2.screenshot({ path: '/tmp/claude-0/s/266761517275/scratchpad/sortie/traces/captures/T4b1737_5_apres_clic.png' })
  }
  ecrireReprise('ACAL1737', r)
})
