// Parcours d'essai : créer le rôle essai-l5-etape0 et le compte essai-l5-etape0, se connecter avec, changer le rôle, mesurer.
// Le mot de passe est tiré au hasard, gardé en mémoire seulement, jamais écrit ni affiché.
import { randomBytes } from 'node:crypto'
import { session, fermer, ecouter, nouveauJournal, photo, texte, ecrire, aller, R, BUREAU } from './lib.mjs'
const NOM = 'essai-l5-etape0'
const MDP = 'Es!' + randomBytes(12).toString('base64url') + '9a'
const J = nouveauJournal(); J.temps = {}
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
const now = () => Date.now()
const etape = async (n, f) => { try { await f() } catch (e) { J.notes.push(`${n}: ${String(e.message).split('\n')[0].slice(0, 200)}`) } ecrire('10-essai', J) }
const ligne = (p, nom) => p.locator('tbody tr').filter({ has: p.getByText(nom, { exact: true }) }).first()
const marquer = (p) => p.evaluate(() => { for (const c of document.querySelectorAll('main button[role=checkbox]')) { let a = c.parentElement; while (a && !/Tout (dé)?cocher/.test(a.innerText)) a = a.parentElement; c.dataset.g = a ? a.innerText.split('\n')[0].trim() : ''; c.dataset.l = c.parentElement.innerText.trim() } })
const cocher = async (g, l) => { await marquer(page); const c = page.locator(`main button[role=checkbox][data-l="${l}"]`); const n = await c.count(); for (let i = 0; i < n; i++) if ((await c.nth(i).getAttribute('data-g') || '').toUpperCase().startsWith(g)) { await c.nth(i).click(); return true } J.notes.push(`case introuvable ${g}/${l}`); return false }

await etape('role', async () => {
  await aller(page, '/admin/roles')
  await page.getByRole('button', { name: /Nouveau rôle/ }).click(); await page.waitForTimeout(900)
  await photo(page, 'bur-dir-essai-role-1')
  await page.locator('main input[type=text]').first().fill(NOM)
  await marquer(page)
  J.mesures.groupes = await page.$$eval('main button[role=checkbox]', (e) => [...new Set(e.map((x) => x.dataset.g))])
  await cocher('CRM', 'Voir'); await cocher('STOCK', 'Voir')
  J.mesures.formRole = (await texte(page, 'main', 60000)).match(/Applications visibles[\s\S]{0,600}/)?.[0]
  const b = page.getByRole('button', { name: 'Créer le rôle' }); await b.scrollIntoViewIfNeeded(); await photo(page, 'bur-dir-essai-role-bas-2')
  const t = now(); await b.click(); await ligne(page, NOM).waitFor({ timeout: 15000 }); J.temps.creerRole = now() - t
  await page.waitForTimeout(800); await photo(page, 'bur-dir-essai-role-cree-3')
  J.mesures.ligneRole = await ligne(page, NOM).innerText()
})
await etape('compte', async () => {
  await aller(page, '/admin/users')
  await page.getByRole('button', { name: /Nouvel utilisateur/ }).click(); await page.waitForTimeout(900)
  await page.getByLabel(/Nom d'utilisateur/).fill(NOM)
  await page.locator('main input[type=password]').first().fill('abc')
  await page.getByRole('button', { name: 'Créer', exact: true }).click(); await page.waitForTimeout(2000)
  J.mesures.mdpFaible = (await texte(page, 'main', 1500))
  await photo(page, 'bur-dir-essai-compte-mdp-faible-1')
  await page.locator('main input[type=password]').first().fill(MDP)
  await page.locator('main [role=combobox]').first().click(); await page.getByRole('option', { name: NOM }).click()
  await photo(page, 'bur-dir-essai-compte-2')
  const t = now(); await page.getByRole('button', { name: 'Créer', exact: true }).click(); await ligne(page, NOM).waitFor({ timeout: 15000 }); J.temps.creerCompte = now() - t
  await page.waitForTimeout(800); await photo(page, 'bur-dir-essai-compte-cree-3')
  J.mesures.ligneCompte = await ligne(page, NOM).innerText()
  J.mesures.retourCompte = await page.$$eval('[data-sonner-toast], [role=status], [role=alert]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter(Boolean))
})

// Le compte d'essai se connecte dans son propre contexte.
const ctx = await s.browser.newContext({ viewport: BUREAU, locale: 'fr-FR' }); const u = await ctx.newPage()
const JU = nouveauJournal(); ecouter(u, JU)
const base = new URL(page.url()).origin
const apps = async () => (await u.locator('main').first().innerText()).replace(/\n+/g, ' · ')
const connecter = async () => { await u.goto(base + '/login'); await u.locator('input').nth(0).fill(NOM); await u.locator('input[type=password]').fill(MDP); const t = now(); await u.getByRole('button', { name: /Se connecter/ }).click(); await u.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 20000 }); await u.waitForTimeout(2500); return now() - t }
await etape('connexion', async () => {
  J.temps.connexion = await connecter()
  J.mesures.u_url = new URL(u.url()).pathname
  J.mesures.u_apps = await apps()
  J.mesures.u_corps = (await u.locator('body').innerText()).replace(/\n+/g, ' · ').slice(0, 600)
  await photo(u, 'bur-essai-arrivee-1')
})

const attendre = async (cle, attendu) => {
  const t0 = now(); const r = { sansAction: null, apresNavigation: null, apresRechargement: null }
  for (let i = 0; i < 12; i++) { if (attendu.test(await apps())) { r.sansAction = now() - t0; break } await u.waitForTimeout(5000) }
  r.attenteSansAction = now() - t0
  if (r.sansAction === null) {
    await u.locator('main a, main button').filter({ hasText: /\S/ }).first().click(); await u.waitForTimeout(2000)
    await u.getByText('Toutes les apps').first().click(); await u.waitForTimeout(2000)
    r.apresNavigation = attendu.test(await apps())
    if (!r.apresNavigation) { await u.reload(); await u.waitForTimeout(3000); r.apresRechargement = attendu.test(await apps()) }
  }
  r.apps = await apps(); J.mesures[cle] = r; await photo(u, `bur-essai-${cle}`)
}
await etape('changement-permissions', async () => {
  await aller(page, '/admin/roles')
  await ligne(page, NOM).hover(); await ligne(page, NOM).getByRole('button', { name: 'Modifier' }).click(); await page.waitForTimeout(1200)
  await marquer(page)
  J.mesures.casesCochees = await page.$$eval('main button[role=checkbox][aria-checked=true]', (e) => e.map((x) => `${x.dataset.g}/${x.dataset.l}`))
  await cocher('SAV', 'Voir'); await cocher('APRÈS', 'Voir'); await cocher('CHANTIER', 'Voir'); await cocher('INSTALL', 'Voir')
  const b = page.getByRole('button', { name: 'Mettre à jour' }); await b.scrollIntoViewIfNeeded()
  const t = now(); await b.click(); await page.waitForTimeout(1500); J.temps.majRole = now() - t
  await photo(page, 'bur-dir-essai-role-maj-4')
  J.mesures.retourMaj = await page.$$eval('[data-sonner-toast], [role=status], [role=alert]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter(Boolean))
  await attendre('apres-permissions', /APRÈS-VENTE|CHANTIERS/i)
})
await etape('changement-role', async () => {
  await aller(page, '/admin/users')
  await ligne(page, NOM).hover(); await ligne(page, NOM).locator('button').last().click(); await page.waitForTimeout(400)
  await page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Modifier' }).click(); await page.waitForTimeout(1200)
  const d = page.locator('[role=dialog]')
  if (!(await d.innerText()).includes(NOM)) throw new Error('mauvaise fenêtre')
  await d.locator('[role=combobox]').first().click(); await page.getByRole('option', { name: /^Technicien \(Système\)$/ }).click()
  const t = now(); await d.getByRole('button', { name: 'Enregistrer' }).click(); await d.waitFor({ state: 'hidden', timeout: 15000 }); J.temps.majCompte = now() - t
  await attendre('apres-role', /CALEPINAGE/i)
})
await etape('admin-ventes', async () => {
  const av = await session('rev_adminventes'); const JA = nouveauJournal(); ecouter(av.page, JA)
  await aller(av.page, '/admin/users')
  await ligne(av.page, NOM).hover(); await ligne(av.page, NOM).locator('button').last().click(); await av.page.waitForTimeout(400)
  await av.page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Désactiver' }).click(); await av.page.waitForTimeout(2000)
  J.mesures.adminventesRetour = await av.page.$$eval('[data-sonner-toast], [role=status], [role=alert]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter(Boolean))
  J.mesures.adminventesLigne = await ligne(av.page, NOM).innerText()
  J.mesures.adminventesReseau = JA.reseau
  await photo(av.page, 'bur-adminventes-users-desactiver-refus-4')
  await fermer(av)
})
await etape('deconnexion', async () => {
  await u.goto(base + '/apps'); await u.waitForTimeout(2000)
  const t = now(); await u.getByText('Déconnexion').first().click(); await u.waitForURL(/login|landing/, { timeout: 15000 }); J.temps.deconnexion = now() - t
  J.mesures.sortieUrl = new URL(u.url()).pathname; await photo(u, 'bur-essai-sortie-1')
  await u.goBack(); await u.waitForTimeout(2500); J.mesures.retourArriere = new URL(u.url()).pathname; J.mesures.retourArriereTexte = (await u.locator('body').innerText()).replace(/\n+/g, ' · ').slice(0, 200); await photo(u, 'bur-essai-sortie-retour-2')
  await u.goto(base + '/chantiers'); await u.waitForTimeout(2500); J.mesures.adresseApresSortie = new URL(u.url()).pathname + new URL(u.url()).search
  J.temps.reconnexion = await connecter()
  J.mesures.u_urlRetour = new URL(u.url()).pathname + new URL(u.url()).search
})
await etape('suppression-compte', async () => {
  await aller(page, '/admin/users')
  await ligne(page, NOM).hover(); await ligne(page, NOM).locator('button').last().click(); await page.waitForTimeout(400)
  await page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Supprimer' }).click(); await page.waitForTimeout(700)
  const d = page.locator('[role=dialog], [role=alertdialog]')
  if (!(await d.innerText()).includes(`« ${NOM} »`)) throw new Error('mauvaise cible : on ne confirme pas')
  await d.getByRole('button', { name: 'Supprimer' }).click(); await page.waitForTimeout(2500)
  J.mesures.supprDialogue = (await d.count()) ? await d.first().innerText() : null
  J.mesures.supprRetour = await page.$$eval('[data-sonner-toast], [role=status], [role=alert]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter(Boolean))
  J.mesures.resteCompte = await ligne(page, NOM).count()
  await photo(page, 'bur-dir-essai-compte-supprime-4')
  const t0 = now()
  const liens = u.locator('a[href="/chantiers"], main a, main button').filter({ hasText: /\S/ })
  if (await liens.count()) await liens.first().click()
  await u.waitForTimeout(3500)
  J.mesures.sessionApresSuppr = { url: new URL(u.url()).pathname, texte: (await u.locator('body').innerText()).replace(/\n+/g, ' · ').slice(0, 300), ms: now() - t0 }
  await photo(u, 'bur-essai-apres-suppression-1')
})
await etape('suppression-role', async () => {
  await aller(page, '/admin/roles')
  await ligne(page, NOM).hover(); await ligne(page, NOM).locator('button').last().click(); await page.waitForTimeout(500)
  J.mesures.menuRole = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => x.innerText.trim()))
  await photo(page, 'bur-dir-essai-role-menu-5')
})
J.journalEssai = { reseau: JU.reseau, console: JU.console?.slice(0, 10) }
await ctx.close(); await fermer(s); ecrire('10-essai', J)
console.log(JSON.stringify({ temps: J.temps, m: { ...J.mesures, formRole: J.mesures.formRole?.replace(/\n+/g, ' · '), mdpFaible: J.mesures.mdpFaible?.replace(/\n+/g, ' · ').slice(0, 900) }, notes: J.notes, reseau: [...new Set(J.reseau)], essai: [...new Set(JU.reseau)] }, null, 1))
