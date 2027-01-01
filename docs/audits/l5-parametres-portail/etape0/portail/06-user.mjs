import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
try {
  await page.goto(BASE + '/admin/users'); await calme(page)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  const btns = r.locator('button')
  log('boutonsLigne', await btns.evaluateAll((e) => e.map((b) => b.textContent.trim() || b.getAttribute('aria-label') || b.title)))
  await btns.last().click(); await calme(page, 500)
  log('menu', await page.locator('[role=menuitem]').allTextContents())
  await cap(page, 'bureau-directeur-users-3')
  const m = page.getByRole('menuitem', { name: /Modifier|Éditer|mot de passe/i })
  if (await m.count()) { await m.first().click(); await calme(page) }
  await cap(page, 'bureau-directeur-users-4')
  log('form', await page.locator('[role=dialog], main form').first().innerText().catch(() => null))
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-users-erreur') }
ecrire('06-user.json', j)
await browser.close()
