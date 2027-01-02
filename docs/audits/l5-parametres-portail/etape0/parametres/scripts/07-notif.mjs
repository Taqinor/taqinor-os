// Garde de saisie non enregistrée (rejeu), retour d'enregistrement par mode, préférence de notification.
import { session } from './lib.mjs'
const s = await session(process.argv[2], 'bur'); const p = s.page
const R = s.log.mesures; const ecr = []
p.on('request', (r) => { if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method()) && !r.url().includes('/token') && !r.url().includes('login')) ecr.push(r.method() + ' ' + r.url().replace('http://127.0.0.1:5261', '')) })
p.on('dialog', async (d) => { s.log.notes.push({ dialogueNatif: d.type(), m: d.message() }); await d.dismiss() })
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const dlg = () => p.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.innerText.slice(0, 300)))
const pris = () => ecr.splice(0)
const barre = () => p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const onglet = async (n) => { await barre().getByRole('button', { name: n, exact: true }).click(); await attendre() }

// Préférence de notification (son propre compte), par la cloche
await s.aller('/apps', 800); let t0 = Date.now()
await p.locator('header button[aria-label^="Notifications"]').click(); await s.cap('cloche'); await p.getByRole('button', { name: 'Préférences de notifications' }).or(p.getByRole('link', { name: 'Préférences de notifications' })).first().click(); await attendre(300)
R.notif = { ms: Date.now() - t0, url: p.url().slice(21) }
const ligne = p.locator('tr', { hasText: 'Nouveau lead assigné' })
const sw = ligne.getByRole('switch')
R.notif.nbInter = await sw.count()
const etats = async () => sw.evaluateAll((l) => l.map((e) => ({ nom: e.getAttribute('aria-label'), on: e.getAttribute('aria-checked'), off: e.disabled, h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })))
R.notif.avant = await etats()
R.notif.push = await p.evaluate(async () => ({ permission: window.Notification?.permission, abo: !!(await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()), interOn: [...document.querySelectorAll('tbody tr')].map((tr) => tr.querySelectorAll('[role=switch]')[3]?.getAttribute('aria-checked')).filter((v) => v === 'true').length, lignes: document.querySelectorAll('tbody tr').length }))
await sw.nth(2).click(); await p.waitForTimeout(400); await s.cap('notif'); await attendre()
R.notif.ecritures = pris(); await p.reload(); await attendre(); R.notif.apresRecharge = await etats()
await sw.nth(2).click(); await attendre(); await p.reload(); await attendre(); R.notif.restaure = await etats(); pris()
// l'interrupteur push : que se passe-t-il au clic ?
await sw.nth(3).click(); await p.waitForTimeout(700); await s.cap('push'); await attendre(); R.notif.pushClic = { etat: await etats(), ecritures: pris() }
await p.reload(); await attendre(); R.notif.pushApres = await etats()
if (R.notif.pushApres[3]?.on !== R.notif.avant[3]?.on) { await sw.nth(3).click(); await attendre(); R.notif.pushRestaure = await etats() }
await s.fin('07-notif-' + process.argv[2]); console.log('ok')
