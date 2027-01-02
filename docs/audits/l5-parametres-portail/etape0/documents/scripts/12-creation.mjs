import { session, go, texte, measure } from './outils.mjs'
for (const [role, view] of [['tech','tel']]) {
  const s = await session(role, view); const { page, log, shot } = s
  await go(page, '/ged')
  await page.getByRole('button', { name: 'Dossier', exact: true }).click(); await page.waitForTimeout(700)
  await shot('creer-1-dialogue-dossier')
  const dlg = page.getByRole('dialog')
  log.m.dlg = await texte(page, 600, '[role=dialog]')
  await dlg.locator('input').first().fill('essai-l5-etape0-' + role)
  await dlg.getByRole('button', { name: 'Valider' }).click(); await page.waitForTimeout(2000)
  await shot('creer-2-apres-envoi')
  log.m.apres = await texte(page, 1500)
  console.log(role, log.m.dlg.replace(/\n/g,' / '), '\nAPRES', log.m.apres.slice(-700).replace(/\n/g,' / '), '\n', log.api, log.net)
  await s.done(`12-creation-${view}-${role}`)
}
