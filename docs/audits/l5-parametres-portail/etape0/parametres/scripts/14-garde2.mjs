// La garde se réarme-t-elle après « Rester sur la page » ? Existe-t-il un avertissement à la fermeture/F5 ?
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page; const R = s.log.mesures
const attendre = async (ms = 1200) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const dlg = () => p.locator('[role=dialog],[role=alertdialog]').count()
await s.aller('/apps', 800); await p.locator('main').getByText('PARAMÈTRES', { exact: true }).click(); await attendre()
await p.getByPlaceholder(/Ex : Acompte de 30/).fill('Saisie à perdre')
R.fermeture = await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return { bloque: e.defaultPrevented } })
const essai = async () => { const r = { dialogue: await dlg(), url: p.url().slice(21) }; if (r.dialogue) { await p.getByRole('button', { name: 'Rester sur la page' }).click(); await attendre(700) } return r }
await p.locator('aside a[href="/admin/users"]').first().click(); await attendre(); R.menu1 = await essai()
await p.locator('aside a[href="/admin/users"]').first().click(); await attendre(); R.menu2 = await essai()
await p.goBack(); await attendre(); R.precedent3 = await essai()
await s.fin('14-garde2'); console.log('ok')
