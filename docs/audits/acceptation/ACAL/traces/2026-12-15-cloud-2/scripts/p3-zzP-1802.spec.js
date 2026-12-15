import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
for (const th of ['dark', 'light']) test('ACAL1802 ' + th, async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(t => localStorage.setItem('taqinor-theme', t), th)
  const r = { th }
  const mes = () => page.evaluate(() => {
    const cs = (e, p) => e ? getComputedStyle(e)[p] : null
    const rail = document.querySelector('[data-testid=cal-rail-etapes]')
    const act = rail?.querySelector('[aria-current=step]')
    const gen = [...document.querySelectorAll('button')].find(b => /Générer le devis/.test(b.innerText))
    const btn = document.querySelector('.rp9-btn'); const inp = document.querySelector('.rp9-input')
    const press = document.querySelector('.rp9-btn[aria-pressed=true]')
    const pays = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Paysage')
    const pastilles = [...rail.querySelectorAll('*')].filter(e => e.children.length === 0 && /à régler|^\d/.test(e.innerText || '')).map(e => ({ t: e.innerText.trim(), bg: cs(e, 'backgroundColor'), c: cs(e, 'color') }))
    return { dark: document.documentElement.classList.contains('dark'),
      rail: act && { t: act.innerText.trim().slice(0, 20), bg: cs(act, 'backgroundColor'), c: cs(act, 'color') },
      gen: gen && { bg: cs(gen, 'backgroundColor'), c: cs(gen, 'color'), r: cs(gen, 'borderRadius') },
      btnR: btn && cs(btn, 'borderRadius'), inpR: inp && cs(inp, 'borderRadius'),
      press: press && { t: press.innerText.trim(), bg: cs(press, 'backgroundColor'), c: cs(press, 'color'), r: cs(press, 'borderRadius') },
      paysage: pays && { pressed: pays.getAttribute('aria-pressed'), bg: cs(pays, 'backgroundColor'), c: cs(pays, 'color'), sh: cs(pays, 'boxShadow') },
      pastilles }
  })
  r.err = await ouvrir(page, 6); await page.waitForTimeout(3000)
  r.guide = await mes(); await cap(page, `ACAL1802_${th}_1_guide`)
  await ouvrir(page, 6, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  const o = page.getByRole('button', { name: 'Obstacle polygonal' }); r.obs = await o.count()
  await o.scrollIntoViewIfNeeded().catch(() => {}); await o.click().catch(() => {}); await page.waitForTimeout(1000)
  r.obsPressed = await o.getAttribute('aria-pressed').catch(() => null)
  const p = page.getByRole('button', { name: 'Paysage', exact: true }); if (await p.count()) { await p.click(); await page.waitForTimeout(800) }
  r.expert = await mes(); await cap(page, `ACAL1802_${th}_2_expert_toit`)
  await o.scrollIntoViewIfNeeded().catch(() => {}); await cap(page, `ACAL1802_${th}_3_expert_outil`)
  ecrire(`ACAL1802_${th}`, r)
})
