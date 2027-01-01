// Commercial au téléphone : arrivée, menu du compte, Paramètres, mot de passe, déconnexion (sans la faire).
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, ecrire, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_commercial', 'tel'); const { page } = s
ecouter(page, J)
await page.route('**/api/**', (r) => { const m = r.request().method(); return ['GET', 'HEAD', 'OPTIONS'].includes(m) || /refresh/.test(r.request().url()) ? r.continue() : r.abort() })
const boites = () => page.$$eval('a, button, [role=menuitem]', (e) => e.map((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth ? `${(x.getAttribute('aria-label') || x.innerText || '?').replace(/\s+/g, ' ').trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}` : null }).filter(Boolean))
const corps = async () => (await page.locator('body').innerText()).replace(/\n+/g, ' · ').slice(0, 900)
const etat = async (n) => { J.mesures[n] = { url: new URL(page.url()).pathname, texte: await corps(), cibles: await boites(), m: await mesurer(page) }; await photo(page, `tel-com-${n}`) }
await aller(page, '/apps'); await etat('apps-1')
const compte = page.getByRole('button', { name: /rev_commercial|compte|profil/i }).first()
J.mesures.boutonCompte = await compte.count()
if (await compte.count()) { await compte.click(); await page.waitForTimeout(600); await etat('menu-compte-2'); J.mesures.entrees = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => x.innerText.trim() + ' ' + Math.round(x.getBoundingClientRect().height) + 'px'))
  const p = page.locator('[role=menuitem]').filter({ hasText: 'Paramètres' }); if (await p.count()) { await p.first().click(); await page.waitForTimeout(1500); await etat('parametres-403-3') } }
await aller(page, '/mot-de-passe'); await etat('mot-de-passe-4')
await fermer(s); ecrire('14-tel-commercial', J)
for (const [k, v] of Object.entries(J.mesures)) console.log(k, JSON.stringify(v.texte ? { url: v.url, t: v.texte.slice(0, 260), debordement: v.m.debordement ?? v.m.debordementH, c: v.cibles?.slice(0, 16) } : v))
