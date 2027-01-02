// Chaque tuile proposée à un rôle : s'ouvre-t-elle, ou refuse-t-elle ? (lecture seule, toute écriture coupée)
import { session, fermer, ecouter, nouveauJournal, photo, ecrire, aller, calme } from './lib.mjs'
const [profil, code] = process.argv.slice(2)
const J = nouveauJournal(); J.tuiles = []
const s = await session(profil); const { page } = s
ecouter(page, J)
await page.route('**/api/**', (r) => { const m = r.request().method(); return ['GET', 'HEAD', 'OPTIONS'].includes(m) || /refresh/.test(r.request().url()) ? r.continue() : r.abort() })
const noms = ['STOCK', 'APRÈS-VENTE', 'CRM', 'VISITES', 'VENTES', 'CHANTIERS', 'CALEPINAGE', 'INTELLIGENCE', 'TIERS', 'ANALYSE', 'TABLEAU DE BORD', 'DOCUMENTS']
for (const [i, nom] of noms.entries()) {
  await aller(page, '/apps')
  const t = page.locator('main').getByText(new RegExp(`^${nom}$`, 'i')).first()
  if (!(await t.count())) { J.tuiles.push({ nom, absente: true }); continue }
  const avant = J.reseau.length
  await t.click(); await page.waitForTimeout(3500)
  const txt = (await page.locator('main').first().innerText()).replace(/\n+/g, ' · ')
  J.tuiles.push({ nom, url: new URL(page.url()).pathname, refus: [...new Set(J.reseau.slice(avant).filter((x) => /^403/.test(x)))], acces: txt.match(/[^·]{0,50}(pas accès|pas la permission|refusé|Impossible)[^·]{0,50}/gi)?.slice(0, 5), toasts: await page.$$eval('[data-sonner-toast]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' '))), montants: txt.match(/\d[\d\s  .,]*\s?(DH|MAD)/g)?.slice(0, 4), debut: txt.slice(0, 260) })
  await photo(page, `bur-${code}-tuile-${i}`)
}
await fermer(s); ecrire(`13-tuiles-${code}`, J)
for (const x of J.tuiles) console.log(JSON.stringify({ ...x, debut: x.debut?.slice(0, 170) }))
