// Un changement de « Niveaux de relance » laisse-t-il une trace ? Retour visuel de l'enregistrement. Où est /journal ?
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page; const R = s.log.mesures
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const zone = async () => { await s.aller('/parametres?onglet=avance', 1800); const t = await p.locator('main').innerText(); const i = t.indexOf('Journal des modifications'); return t.slice(i, i + 700) }
R.avant = await zone()
await s.aller('/parametres?onglet=messages', 1500)
const note = p.getByPlaceholder(/Rappel amiable/).first(); const bn = p.getByRole('button', { name: 'Enregistrer les niveaux' })
const avant = await note.inputValue()
await note.fill('Essai de trace L5'); await bn.scrollIntoViewIfNeeded(); await bn.click(); await attendre(700); await s.cap('niveaux')
R.retour = await p.evaluate(() => ({ toasts: [...document.querySelectorAll('[data-sonner-toast],[role=status],[role=alert]')].map((e) => e.innerText.trim()).filter(Boolean), texteRegion: [...document.querySelectorAll('button')].filter((b) => /niveau/i.test(b.innerText)).map((b) => b.parentElement.parentElement.innerText.slice(-200)) }))
await s.aller('/parametres?onglet=messages', 1500); R.persiste = await p.getByPlaceholder(/Rappel amiable/).first().inputValue()
R.apres = await zone()
await s.aller('/journal', 1800); R.journalActivite = (await p.locator('main').innerText()).split('Détail')[1]?.slice(0, 700)
await s.aller('/parametres?onglet=messages', 1500); await note.fill(avant); await bn.click(); await attendre()
await s.aller('/parametres?onglet=messages', 1500); R.restaure = (await p.getByPlaceholder(/Rappel amiable/).first().inputValue()) === avant
// Liens vers /journal dans les accueils d'applications
await s.aller('/apps', 900)
const noms = (await p.locator('main').innerText()).split('\n').filter((t) => /^[A-ZÉÈÀÊ\- ’']{4,}$|^Tâches$/.test(t) && !/TOUTES/.test(t))
R.journalDans = []
for (const n of noms) {
  try {
    await s.aller('/apps', 400); await p.locator('main').getByText(n, { exact: true }).first().click(); await attendre(500)
    const l = await p.locator('aside a[href="/journal"]').count(); if (l) R.journalDans.push(n)
  } catch (e) { R.journalDans.push('échec ' + n) }
}
R.appsVisitees = noms
await s.fin('10-journal'); console.log('ok')
