// Garde de saisie non enregistrée (rejeu), retour d'enregistrement par mode, préférence de notification.
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page
const R = s.log.mesures; const ecr = []
p.on('request', (r) => { if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method()) && !r.url().includes('/token') && !r.url().includes('login')) ecr.push(r.method() + ' ' + r.url().replace('http://127.0.0.1:5261', '')) })
p.on('dialog', async (d) => { s.log.notes.push({ dialogueNatif: d.type(), m: d.message() }); await d.dismiss() })
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const dlg = () => p.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.innerText.slice(0, 300)))
const pris = () => ecr.splice(0)
const barre = () => p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const onglet = async (n) => { await barre().getByRole('button', { name: n, exact: true }).click(); await attendre() }

await s.aller('/parametres', 1200)
const champ = p.getByPlaceholder(/Ex : Acompte de 30/)
R.valeurAuChargement = await champ.inputValue()
await champ.fill('Saisie non enregistrée')
await p.locator('aside a[href="/admin/users"]').first().click(); await attendre()
R.garde = { url: p.url().slice(21), dialog: await dlg() }; await s.cap('garde')
await p.getByRole('button', { name: 'Rester sur la page' }).click(); await attendre()
R.garde.valeurApresRester = await champ.inputValue()
await p.goBack().catch(() => {}); await attendre(1200)
R.retourNavigateur = { url: p.url().slice(21), dialog: await dlg() }; await s.cap('retour')
if (R.retourNavigateur.dialog.length) { await p.getByRole('button', { name: 'Quitter sans enregistrer' }).click(); await attendre() }
await s.aller('/parametres', 1200); R.retourNavigateur.valeurAuRechargement = await champ.inputValue()
R.garde.ecritures = pris()

// Messages & relances : bouton propre (consigne de niveau, vide au départ)
await onglet('Messages & relances'); await p.evaluate(() => 0)
const note = p.getByPlaceholder(/Rappel amiable/).first()
await note.scrollIntoViewIfNeeded()
R.msg = { avant: await note.inputValue() }
await note.fill('Essai L5 non enregistré'); await onglet('Leads'); R.msg.dialogAuChangement = await dlg()
await onglet('Messages & relances'); R.msg.apresAllerRetour = await note.inputValue()
await note.scrollIntoViewIfNeeded()
const bn = p.getByRole('button', { name: 'Enregistrer les niveaux' })
await bn.scrollIntoViewIfNeeded(); let t0 = Date.now(); await bn.click(); await p.waitForTimeout(500); await s.cap('msg'); await attendre(); R.msg.ms = Date.now() - t0; R.msg.ecritures = pris()
await note.fill(R.msg.avant); await bn.click(); await attendre(); pris()
await s.aller('/parametres?onglet=messages', 1200); R.msg.restaure = (await p.getByPlaceholder(/Rappel amiable/).first().inputValue()) === R.msg.avant

// Cadence : enregistrement en quittant le champ
await s.aller('/parametres?onglet=referentiels', 1500)
const lib = await p.locator('input[value="Message d\'identité"]').first().elementHandle()
await lib.scrollIntoViewIfNeeded()
await lib.fill("Message d'identité (essai)"); await p.keyboard.press('Tab'); await p.waitForTimeout(400); await s.cap('cad'); await attendre(); await s.cap('cad'); R.cad = { ecritures: pris() }
await lib.fill("Message d'identité"); await p.keyboard.press('Tab'); await attendre(); R.cad.retourEcritures = pris()
await s.aller('/parametres?onglet=referentiels', 1500); R.cad.restaure = await p.locator('input[value="Message d\'identité"]').count()

await s.fin('06-save'); console.log('ok')
