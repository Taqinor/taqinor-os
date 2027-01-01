// Rejeu du retour navigateur, retours d'enregistrement, aperçu WhatsApp, journal, nouvel utilisateur.
import { session } from './lib.mjs'
const role = process.argv[2]
const s = await session(role, 'bur'); const p = s.page; const R = s.log.mesures
p.on('dialog', async (d) => { s.log.notes.push({ dialogueNatif: d.type(), m: d.message() }); await d.dismiss() })
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const toasts = () => p.evaluate(() => [...document.querySelectorAll('[data-sonner-toast],[role=status],[role=alert],.toast')].map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean).map((t) => t.slice(0, 160)))
const etape = async (nom, f) => { try { await f() } catch (e) { s.log.notes.push({ echec: nom, e: e.message.slice(0, 300) }) } }
const barre = () => p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const onglet = async (n) => { await barre().getByRole('button', { name: n, exact: true }).click(); await attendre() }

if (role === 'rev_directeur') {
  await etape('retour', async () => {
    await s.aller('/apps', 500); await p.locator('a[href="/parametres"]').last().click(); await attendre(1200)
    const champ = p.getByPlaceholder(/Ex : Acompte de 30/)
    await champ.fill('Saisie à perdre'); await onglet('Leads'); await onglet('Devis & Factures')
    await p.goBack(); await attendre(1200)
    R.retour = { url: p.url().slice(21), dialog: await p.locator('[role=dialog],[role=alertdialog]').count() }; await s.cap('retour2')
    await p.goForward(); await attendre(1500)
    R.retour.valeurApresAvant = await p.getByPlaceholder(/Ex : Acompte de 30/).inputValue().catch(() => 'champ absent ' + p.url())
  })
  await etape('msgRetour', async () => {
    await s.aller('/parametres?onglet=messages', 1500)
    R.apercus = await p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => !e.children.length && /^Aperçu \(exemple\)$/i.test(e.textContent.trim())).map((e) => e.parentElement.innerText.replace(/\n/g, ' | ')).filter((t) => /\{\w+\}/.test(t)).slice(0, 12))
    R.accolades = await p.evaluate(() => [...new Set(document.querySelector('main')?.innerText.match(/Aperçu \(exemple\)\n[^\n]*\{\w+\}[^\n]*/gi) || [])].slice(0, 12))
    const bn = p.getByRole('button', { name: 'Enregistrer les niveaux' }); await bn.scrollIntoViewIfNeeded(); await bn.click()
    await p.waitForTimeout(1800); R.msgToasts = await toasts(); R.msgBouton = await p.getByRole('button', { name: /Enregistr/ }).filter({ hasText: /niveaux|Enregistré/ }).allInnerTexts(); await s.cap('msg2')
  })
  await etape('journal', async () => {
    await s.aller('/parametres', 1200)
    const champ = p.getByPlaceholder(/Ex : Acompte de 30/)
    await champ.fill('Essai journal L5'); await p.getByRole('button', { name: /^Enregistrer$/ }).last().click(); await attendre(1500)
    await champ.fill(''); await p.getByRole('button', { name: /^Enregistr/ }).last().click(); await attendre(1500)
    let t0 = Date.now(); await onglet('Avancé'); R.journal = { ms: Date.now() - t0 }
    const h = p.getByText('Journal des modifications').first()
    R.journal.yAvantDefilement = await h.evaluate((e) => Math.round(e.getBoundingClientRect().top))
    await h.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await s.cap('journal')
    R.journal.texte = await h.evaluate((e) => { let c = e; for (let i = 0; i < 6 && c.innerText.length < 300; i++) c = c.parentElement; return c.innerText.slice(0, 2500) })
    await s.aller('/journal', 1500); R.pageJournal = { url: p.url().slice(21), texte: (await p.locator('main').innerText().catch(() => '')).slice(0, 1200) }; await s.cap('pagejournal')
  })
  await etape('equipe', async () => {
    await s.aller('/parametres?onglet=equipe', 1500); await s.cap('equipe'); R.equipe = (await p.locator('main').innerText()).slice(-1500)
    await s.aller('/roles', 1500); R.roles = { url: p.url().slice(21), texte: (await p.locator('main').innerText()).slice(0, 900) }; await s.cap('roles')
  })
  await etape('pwd', async () => {
    await s.aller('/parametres', 1200); await onglet('Sécurité du compte')
    const h = p.getByText(/Changer (mon|le) mot de passe|Mot de passe/).last()
    R.pwd = { yMotDePasse: await h.evaluate((e) => Math.round(e.getBoundingClientRect().top)) }
    await h.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await s.cap('pwd')
    R.pwd.champs = await p.locator('input[type=password]').evaluateAll((l) => l.map((e) => ({ v: e.value.length, ph: e.placeholder, ac: e.autocomplete })))
  })
}
if (role === 'rev_directeur' || role === 'rev_responsable') {
  await etape('nouvel', async () => {
    await s.aller('/admin/users', 2000); await s.cap('users')
    let t0 = Date.now(); await p.getByRole('button', { name: /Nouvel utilisateur/ }).click(); await p.waitForTimeout(900)
    const d = p.locator('[role=dialog]').last()
    R.nouvel = { ms: Date.now() - t0, dialog: await d.count(), texte: (await (await d.count() ? d : p.locator('main')).innerText()).slice(0, 2000) }
    R.nouvel.champs = await p.evaluate(() => [...(document.querySelector('[role=dialog]') || document.querySelector('main')).querySelectorAll('input,select,textarea,[role=combobox]')].map((e) => ({ t: e.type || e.getAttribute('role'), n: e.name || e.id, req: e.required, label: (e.labels?.[0]?.innerText || e.getAttribute('aria-label') || e.placeholder || '').slice(0, 40), ac: e.autocomplete, v: e.value?.slice(0, 20) })))
    await s.cap('nouvel')
    const cb = p.locator('[role=dialog] [role=combobox], [role=dialog] select').last()
    if (await cb.count()) { await cb.click(); await p.waitForTimeout(600); R.nouvel.roles = await p.locator('[role=option], [role=dialog] option').allInnerTexts(); await s.cap('nouvel'); await p.keyboard.press('Escape') }
  })
  await etape('toastsUsers', async () => { await s.aller('/admin/users', 2500); R.usersToasts = await toasts(); await s.cap('users') })
}
if (role === 'rev_commercial' || role === 'rev_technicien') {
  await etape('prefs', async () => {
    await s.aller('/apps', 800); await p.locator('header').getByText(role).click(); await p.getByText('Mes préférences').click(); await p.waitForTimeout(1200)
    const d = p.locator('[role=dialog]').last(); R.prefs = (await d.innerText()).replace(/\n+/g, ' | '); await s.cap('prefs')
    await d.evaluate((e) => { for (const x of [e, ...e.querySelectorAll('*')]) if (x.scrollHeight > x.clientHeight + 20) x.scrollTop = 99999 }); await p.waitForTimeout(300); await s.cap('prefs')
  })
  await etape('acces', async () => {
    R.acces = {}
    for (const c of ['/parametres?onglet=securite_compte', '/parametres', '/admin/users', '/mon-compte', '/profil']) { await s.aller(c, 900); R.acces[c] = [p.url().slice(21), (await p.locator('body').innerText()).replace(/\n+/g, ' ').slice(-220)] }
  })
}
await s.fin('08-reste-' + role); console.log('ok', role)
