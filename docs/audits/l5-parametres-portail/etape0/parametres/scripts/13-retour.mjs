// Rejeu : bouton Précédent et F5 avec une saisie non enregistrée (rien n'est enregistré).
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page; const R = s.log.mesures
p.on('dialog', async (d) => { s.log.notes.push({ dialogueNatif: d.type() }); await d.accept() })
const attendre = async (ms = 1200) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const champ = () => p.getByPlaceholder(/Ex : Acompte de 30/)
await s.aller('/apps', 800); await p.locator('main').getByText('PARAMÈTRES', { exact: true }).click(); await attendre()
await champ().fill('Saisie à perdre'); await champ().scrollIntoViewIfNeeded(); await s.cap('precedent')
await p.goBack(); await attendre()
R.precedent = { url: p.url().slice(21), dialogue: await p.locator('[role=dialog],[role=alertdialog]').count() }; await s.cap('precedent')
await p.goForward(); await attendre()
R.precedent.valeurAuRetour = await champ().inputValue().catch(() => 'champ absent')
await champ().fill('Saisie à perdre 2'); const n = s.log.notes.length
await p.reload(); await attendre()
R.f5 = { avertissementNatif: s.log.notes.length > n, valeurApres: await champ().inputValue() }
await s.fin('13-retour'); console.log('ok')
