import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
import { id161, reprise, capCadree } from './_t7lib'
test('T7f 1737', async ({ page, context }) => {
  test.setTimeout(300_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const av = page.getByRole('button', { name: /Avancé/ }); r.avance = await av.count(); if (r.avance) { await av.first().click(); await page.waitForTimeout(1500) }
  r.phrases = await page.evaluate(() => (document.body.innerText.match(/[^\n]*heure légale[^\n]*/gi) || []).slice(0, 5))
  const ph = page.locator('*').filter({ hasText: /heure légale non calculée/ }).last()
  r.phraseCount = await page.getByText(/heure légale non calculée/).count()
  const el = page.getByText(/heure légale non calculée/).first()
  if (r.phraseCount) {
    r.phraseTexte = await el.innerText()
    const lien = el.locator('a'); const lienB = el.locator('xpath=ancestor-or-self::*[.//a][1]').locator('a').first()
    r.lien = await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => /Site & imagerie|Site &amp; imagerie/.test(x.innerText) && /heure légale/.test(x.parentElement?.innerText || '')); return a && { href: a.getAttribute('href'), target: a.target, texte: a.innerText, parent: a.parentElement.innerText.slice(0, 200) } })
    await capCadree(page, el, 'T7_1737_1_phrase')
    const a = page.locator('a:not([target])[href="/calepinage/reglages#site"]').filter({ visible: true }).filter({ hasText: /Site/ }).and(page.locator('a').filter({ has: page.locator('xpath=self::*') })).filter({ visible: true }); r.liensHref = await a.count(); r.cibles = await page.evaluate(() => [...document.querySelectorAll('a')].filter(x => /Site & imagerie/.test(x.innerText)).map(x => ({ href: x.getAttribute('href'), target: x.target, ctx: x.parentElement.innerText.slice(0, 70) }))); r.liensBornes = r.liensHref
    const url0 = page.url(); const pagesAvant = context.pages().length
    if (r.liensBornes) { await a.first().click(); await page.waitForTimeout(3000) }
    r.apres = { url0, url: page.url(), hash: new URL(page.url()).hash, nouvelOnglet: context.pages().length > pagesAvant, section: await page.evaluate(() => { const s = document.getElementById('site'); const b = s?.getBoundingClientRect(); return { present: !!s, titre: s?.innerText.slice(0, 100), top: b?.top, h: innerHeight } }) }
    await cap(page, 'T7_1737_2_arrivee_site')
  } else { await cap(page, 'T7_1737_0_pas_de_phrase') }
  reprise('ACAL1737', 'reprise_t7', r); ecrire('T7f', r)
})
