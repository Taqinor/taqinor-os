import { test } from '@playwright/test'
import { execSync } from 'node:child_process'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_t1lib'
const shell = (code) => execSync(`cd /home/user/taqinor-os/backend/django_core && . /tmp/claude-0/s/266761517275/scratchpad/env.sh && PYTHONPATH=/tmp/claude-0/s/266761517275/scratchpad/pysettings DJANGO_SETTINGS_MODULE=fast_settings python manage.py shell -c "${code}" 2>&1 | tail -2`, { shell: '/bin/bash' }).toString()
const lire = (page) => page.evaluate(() => {
  const coque = document.querySelector('[data-testid=cal-coque]').innerText
  const pan = document.querySelector('[data-testid=cal-panneau-etape]')
  return { panneauTexte: pan?.innerText.slice(0, 1200), messageDansPanneau: /ne figure plus dans le catalogue/.test(pan?.innerText || ''), messageDansCoque: (coque.match(/[^\n]*ne figure plus dans le catalogue[^\n]*/g) || []), rp9: document.querySelector('#rp9-status')?.innerText }
})
test('ACAL1980', async ({ page, request }) => {
  test.setTimeout(600_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 22, H: 30, n: 13 })
  const { id } = await creerCal(request, 'T2-1980', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  const r = { id }
  try {
    r.err = await ouvrir(page, id); await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
    const sel = page.locator('label').filter({ hasText: 'Module du pan' }).first().locator('select')
    await sel.scrollIntoViewIfNeeded(); await sel.selectOption('produit-32'); await page.waitForTimeout(2500)
    r.apresChoix = await sel.inputValue()
    // forcer l'enregistrement si le bouton existe
    const enr = page.getByTestId('cal-enregistrer-calepinage'); if (await enr.count() && await enr.isVisible()) { await enr.click(); await page.waitForTimeout(2500) }
    const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
    r.moduleEnregistre = l.roof_layout?.zones?.[0]?.geometry?.moduleId ?? l.roof_layout?.zones?.[0]?.moduleId
    r.zoneCles = Object.keys(l.roof_layout?.zones?.[0] || {}).filter(k => /modul/i.test(k))
    r.avantArchivage = await lire(page)
    r.shell = shell("from apps.stock.models import Produit; p=Produit.objects.get(pk=32); p.is_archived=True; p.save(update_fields=['is_archived']); print('archive', p.pk, p.is_archived)")
    await page.goto('/apps'); r.err2 = await ouvrir(page, id); await page.waitForTimeout(2500)
    await page.getByRole('button', { name: 'Guidé', exact: true }).click().catch(() => {}); await page.waitForTimeout(1500); r.guideToit = await lire(page); await cap(page, 'ACAL1980_1_guide_ouverture')
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
    r.guidePanneaux = await lire(page); await cap(page, 'ACAL1980_2_guide_panneaux')
    await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
    r.guideElec = await lire(page); await cap(page, 'ACAL1980_3_guide_electrique')
    await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
    r.expertElec = await lire(page); await cap(page, 'ACAL1980_4_expert_electrique')
  } finally {
    r.restauration = shell("from apps.stock.models import Produit; p=Produit.objects.get(pk=32); p.is_archived=False; p.save(update_fields=['is_archived']); print('restaure', p.pk, p.is_archived)")
    ecrire('ACAL1980', r)
  }
})
