import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap } from './_e1lib'
test('sai', async ({ page, context }) => {
  test.setTimeout(200_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 31, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  await page.getByText('Saisies électriques', { exact: true }).first().click(); await page.waitForTimeout(3000)
  const ins = await page.locator('input, select, textarea, button').evaluateAll(es => es.filter(e=>e.getBoundingClientRect().width>0).map(e => (e.tagName+'|'+(e.id||'')+'|'+(e.name||'')+'|'+(e.getAttribute('data-testid')||'')+'|'+(e.getAttribute('aria-label')||'')+'|'+(e.innerText||'').slice(0,40))))
  console.log('INS\n'+ins.join('\n'))
  await cap(page, 'ACAL1833b-saisies')
})
