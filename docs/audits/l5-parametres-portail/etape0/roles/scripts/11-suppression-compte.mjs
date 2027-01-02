// Supprimer MON compte d'essai : que dit l'écran quand le serveur refuse (409) ? Rejoué une fois.
import { session, fermer, ecouter, nouveauJournal, photo, ecrire, aller } from './lib.mjs'
const NOM = 'essai-l5-etape0'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
const corps = []
page.on('response', async (r) => { if (r.request().method() === 'DELETE') corps.push(`${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`) })
const ligne = () => page.locator('tbody tr').filter({ has: page.getByText(NOM, { exact: true }) }).first()
const vu = () => page.evaluate(() => ({ messages: [...document.querySelectorAll('[role=dialog], [role=alertdialog], [data-sonner-toast], [role=status], [role=alert], [class*=toast i]')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean), tete: document.querySelector('main').innerText.replace(/\n+/g, ' · ').slice(0, 400) }))
await aller(page, '/admin/users')
J.mesures.avant = await ligne().innerText()
for (const essai of [1, 2]) {
  if (!(await ligne().count())) break
  await ligne().hover(); await ligne().locator('button').last().click(); await page.waitForTimeout(400)
  await page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Supprimer' }).click(); await page.waitForTimeout(700)
  const d = page.locator('[role=dialog], [role=alertdialog]')
  if (!(await d.innerText()).includes(`« ${NOM} »`)) throw new Error('mauvaise cible : on ne confirme pas')
  await d.getByRole('button', { name: 'Supprimer' }).click()
  for (const ms of [500, 2500]) { await page.waitForTimeout(ms); J.mesures[`essai${essai}_${ms}`] = await vu(); await photo(page, `bur-dir-essai-suppr-${essai}-${ms}`) }
}
J.mesures.serveur = corps
J.mesures.apres = (await ligne().count()) ? await ligne().innerText() : 'ligne disparue'
await fermer(s); ecrire('11-suppression-compte', J)
console.log(JSON.stringify(J.mesures, null, 1))
