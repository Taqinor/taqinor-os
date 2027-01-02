// Tâches mesurées (directeur) : profil qui s'imprime, cadence, recherche, ?onglet=.
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page
const R = s.log.mesures
const attendre = async (ms = 900) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms) }
const toasts = () => p.evaluate(() => [...document.querySelectorAll('[data-sonner-toast], [role=status], [role=alert], .Toastify__toast')].map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean))
const barre = () => p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const onglet = async (n) => { await barre().getByRole('button', { name: n, exact: true }).click(); await attendre() }
const dansVue = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), dansEcran: r.top < innerHeight && r.bottom > 0 } })

// --- T1 : une ligne du profil qui s'imprime
await s.aller('/apps', 800)
let t0 = Date.now()
await p.locator('header button[aria-label*="Menu utilisateur"]').click()
await p.getByRole('menuitem', { name: 'Paramètres' }).click(); await attendre(300)
R.t1_ouvrirMs = Date.now() - t0
const champ = p.getByPlaceholder(/Ex : Acompte de 30/)
R.t1_champ = await dansVue(champ)
const ancien = '' // vide avant l'essai (capture bur-dir-plein-2)
await champ.fill('Essai L5 étape 0'); 
const enr = p.getByRole('button', { name: 'Enregistrer', exact: true })
R.t1_bouton = await dansVue(enr)
await s.cap('t1')
// garde : changer d'onglet avec une saisie non enregistrée
await onglet('Leads'); R.t1_gardeOnglet = await p.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.innerText.slice(0, 300))); await s.cap('t1')
await onglet('Société & identité'); R.t1_valeurApresAllerRetour = await champ.inputValue()
// garde : quitter par le menu
await p.locator('aside a[href="/admin/users"]').first().click(); await p.waitForTimeout(900)
R.t1_gardeMenu = { url: p.url().slice(21), dialog: await p.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.innerText.slice(0, 300))) }
await s.cap('t1')
const rester = p.getByRole('button', { name: /Rester|Annuler|Continuer l/ })
if (await rester.count()) await rester.first().click()
if (!p.url().includes('/parametres')) await s.aller('/parametres')
if ((await champ.inputValue()) !== 'Essai L5 étape 0') await champ.fill('Essai L5 étape 0')
t0 = Date.now(); await enr.click(); await p.waitForTimeout(250)
R.t1_retour = await toasts(); await attendre(600)
R.t1_saveMs = Date.now() - t0; R.t1_retour2 = await toasts(); await s.cap('t1')
await champ.fill(ancien); await enr.click(); await attendre()
R.t1_restaure = (await champ.inputValue()) === ancien

// --- T2 : cadence de relance, par les onglets
await s.aller('/parametres', 800)
const btnRef = barre().getByRole('button', { name: 'Référentiels', exact: true })
R.t2_ongletVisibleSansDefiler = await dansVue(btnRef)
await btnRef.scrollIntoViewIfNeeded(); await p.waitForTimeout(400)
await btnRef.click(); await attendre(1200)
await s.cap('t2')   // ce que voit l'utilisateur juste après le clic
const titre = p.getByText('Cadences de relance', { exact: true }).last()
R.t2_titreApresClic = await dansVue(titre)
R.t2_phraseApresClic = await dansVue(p.getByText(/Cet onglet dispose/).first())
for (const n of ['Avancé', 'Sécurité du compte', 'Exports planifiés']) {
  await s.aller('/parametres', 500)
  const b = barre().getByRole('button', { name: n, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click(); await attendre()
  R['apresClic_' + n] = await dansVue(p.getByText(/Cet onglet (dispose|s’enregistre)/).first()); await s.cap('t2')
}
await s.aller('/parametres?onglet=referentiels', 1200)
R.t2_urlDirecte = await p.evaluate(() => location.search)
await titre.scrollIntoViewIfNeeded(); await s.cap('t2')
const lib = p.locator('input[value="Message d\'identité"]').first()
R.t2_champ = await lib.count()
if (R.t2_champ) {
  const l = p.getByRole('textbox').filter({ hasText: '' }).nth(0)
  const h = await lib.elementHandle()
  await h.fill("Message d'identité (essai)"); t0 = Date.now(); await h.press('Tab'); await p.waitForTimeout(350)
  R.t2_retour = await toasts(); await attendre(); R.t2_saveMs = Date.now() - t0; await s.cap('t2')
  await h.fill("Message d'identité"); await h.press('Tab'); await attendre()
  R.t2_retourRestaure = await toasts()
  await s.aller('/parametres?onglet=referentiels', 1200)
  R.t2_restaure = await p.locator('input[value="Message d\'identité"]').count()
}
R.t2_onglesCadence = await p.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, droite: Math.round(r.right), vw: innerWidth } }))

// --- T7 : recherche des réglages
R.t7 = {}
for (const mot of ['TVA', 'relance', 'cadence', 'mot de passe', '2FA', 'notification', 'référentiel', 'application', 'logo', 'ICE', 'validité', 'RIB', 'utilisateur', 'couleur', 'devis', 'whatsapp', 'heure d\'appel', 'jours fériés']) {
  await s.aller('/parametres', 300)
  const q = p.getByPlaceholder(/Rechercher un réglage/)
  await q.fill(mot); await p.waitForTimeout(500)
  const res = await barre().evaluate((e) => e.innerText)
  R.t7[mot] = res.split('GÉNÉRAL')[0].replace(/\n+/g, ' | ').slice(0, 500)
  if (['cadence', 'relance', 'TVA'].includes(mot)) await s.cap('t7')
}
R.t7_placeholder = await p.getByPlaceholder(/Rechercher un réglage/).getAttribute('placeholder')
await p.getByPlaceholder(/Rechercher un réglage/).fill('relance'); await p.waitForTimeout(400)
const prem = barre().locator('button', { hasText: 'relance' }).first()
if (await prem.count()) { await prem.click(); await attendre(); R.t7_apresChoix = await p.evaluate(() => document.body.innerText.includes('Niveaux de relance')) ; await s.cap('t7') }

// --- T8 : ?onglet=
R.t8 = []
const etat = async (geste) => R.t8.push({ geste, url: p.url().slice(21), actif: await p.evaluate(() => (document.body.innerText.match(/Niveaux de relance|Cadences de relance|Hypothèses ROI|Double authentification|Identifiants légaux/) || ['?'])[0]) })
await s.aller('/parametres?onglet=messages', 1000); await etat('adresse ?onglet=messages')
await onglet('Avancé'); await etat('clic Avancé')
await p.reload(); await attendre(1500); await etat('F5'); await s.cap('t8')
await s.aller('/parametres', 800); await onglet('Sécurité du compte'); await etat('clic Sécurité du compte depuis /parametres')
await p.reload(); await attendre(1500); await etat('F5')
await s.aller('/apps', 500); await s.aller('/parametres', 500); await onglet('Avancé'); await p.goBack(); await attendre(); await etat('bouton retour après clic Avancé')
await s.aller('/parametres?onglet=nimporte', 800); await etat('?onglet inconnu'); await s.cap('t8')
await s.aller('/parametres?onglet=applications', 800); R.t8_applications = await p.evaluate(() => document.body.innerText.includes('Modules installés'))
await s.fin('05-taches')
console.log('ok')
