// PEM48 — les seize écrans de la « Prise en main » (maquettes/) sur la vraie
// pile : axe sans violation (même appel que taches-a11y.spec.js), aucune boîte
// modale, aucun mot interdit, au plus six gestes par palier, une seule action
// dorée atteignable au clavier, aucun débordement horizontal à 390 px.
// `expect.soft` : un écran fautif dit tous ses écarts d'un coup.
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ADMIN, connexionApi, uniq } from './helpers'

const PE = '/api/django/onboarding/prise-en-main'
const MODULE = '/api/django/core/modules/prise_en_main'
const MDP = 'Essai-PEM-2026!'
const VIDE = { cookies: [], origins: [] }
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const INTERDITS = /(^|[^\p{L}])(onboarding|check-?list|tutoriel|tour)(?![\p{L}])/iu

const carte = (page) => page.getByRole('complementary', { name: 'Ma prise en main' })
const titre = (nom) => (page) => page.getByRole('heading', { name: nom }).first()
const validation = (page) => page.getByRole('region', { name: 'Validation' })
const bulle = (page) => page.getByRole('region', { name: 'Aide pour ce geste' })

// La carte dépliée dit déjà le geste : la bulle n'existe que carte fermée (bureau) ou repliée (téléphone).
const fermerCarte = (page) => page.getByRole('button', { name: 'Fermer la prise en main' }).click()
const replierCarte = (page) => page.getByRole('button', { name: 'Replier Ma prise en main en une ligne' }).click()

// [maquette, compte, chemin, au téléphone, repère d'écran, geste d'ouverture]
const ECRANS = [
  ['DirSuivi', 'directeur', () => '/prises-en-main', false, titre('Qui en est où')],
  ['DirReglages', 'directeur', () => '/prises-en-main/reglages', false, (p) => p.getByRole('switch', { name: 'Prise en main proposée aux nouveaux comptes' })],
  ['DirFiche', 'directeur', (c) => `/prises-en-main/${c.sara.id}`, false, (p) => p.getByRole('switch', { name: 'Accordée' })],
  ['DirNouvelEmploye', 'directeur', () => '/admin/users', false, (p) => p.getByRole('region', { name: 'Prise en main' }),
    async (page) => {
      await page.getByRole('button', { name: '+ Nouvel utilisateur' }).first().click()
      await page.locator('#new-role').click()
      await page.getByRole('option', { name: /^Commercial( \(Système\))?$/ }).click()
    }],
  ['Bienvenue', 'sara', () => '/prise-en-main', false, titre(/Bienvenue/)],
  ['Main', 'sara', () => '/crm/relances', false, carte],
  ['Geste', 'sara', () => '/crm/relances', false, bulle, fermerCarte],
  ['Referent', 'referent', (c) => `/prise-en-main/suivi/${c.sara.id}`, false, validation],
  ['TelCommercial', 'sara', () => '/mobile/commercial', true, carte],
  ['TelGeste', 'sara', () => '/crm/relances', true, bulle, replierCarte],
  ['TelAide', 'sara', () => '/crm/relances', true, (p) => p.getByRole('complementary', { name: 'Aide' }),
    (page) => page.getByRole('button', { name: '? Aide' }).click()],
  ['TelReferent', 'referentTech', (c) => `/prise-en-main/suivi/${c.youssef.id}`, true, validation],
  ['TelBienvenue', 'youssef', () => '/prise-en-main', true, (p) => p.getByRole('link', { name: 'Ouvrir ma journée' })],
  ['TelJournee', 'youssef', () => '/ma-journee', true, carte,
    async (page) => {
      const accepter = page.getByRole('button', { name: 'J\'ai lu et j\'accepte' })
      await expect(accepter.or(carte(page))).toBeVisible()
      if (await accepter.count()) await accepter.click()
    }],
  ['Termine', 'fini', () => '/prise-en-main', false, titre(/Vous êtes autonome|Votre prise en main est validée/)],
  // Nouveauté : un compte validé qui change de métier voit des gestes neufs.
  ['Nouveaute', 'change', () => '/prise-en-main', false, (p) => p.getByRole('region', { name: 'Nouveau pour vous' })],
]

async function ok(reponse, quoi) {
  expect(reponse.ok(), `${quoi} → ${reponse.status()} ${await reponse.text()}`).toBeTruthy()
  return reponse.status() === 204 ? null : reponse.json()
}

test.describe('Prise en main — accessibilité des seize écrans (PEM48)', () => {
  test.describe.configure({ timeout: 300_000 })
  let api
  let baseURL
  let etaitAllumee
  const comptes = { directeur: ADMIN }
  const sessions = {}
  const crees = []

  const connecter = async (playwright, compte) => {
    const requete = await playwright.request.newContext({ baseURL, storageState: VIDE })
    await connexionApi(requete, compte)
    const tours = await requete.get('/api/django/onboarding/tours/')
    for (const t of tours.ok() ? await tours.json() : []) {
      if (!t.vu) await requete.post(`/api/django/onboarding/tours/${t.tour_key}/vu/`)
    }
    return { requete, etat: await requete.storageState() }
  }

  test.beforeAll(async ({ playwright }) => {
    test.setTimeout(600_000)
    baseURL = test.info().project.use.baseURL
    sessions.directeur = await connecter(playwright, ADMIN)
    api = sessions.directeur.requete
    etaitAllumee = (await api.get(`${PE}/registre/`)).ok()
    await ok(await api.post(`${MODULE}/activer/`), 'allumer la prise en main')
    const corps = await ok(await api.get('/api/django/roles/'), 'rôles')
    const roles = corps.results ?? corps
    const role = (nom) => roles.find((r) => r.nom === nom).id
    const creer = async (cle, nomRole, prenom) => {
      const username = uniq('e2e_pem').replace(' ', '_')
      const u = await ok(await api.post('/api/django/users/', {
        data: { username, password: MDP, first_name: prenom, last_name: 'Essai', role: role(nomRole) },
      }), `créer ${username}`)
      comptes[cle] = { id: u.id, username, password: MDP }
      crees.push(comptes[cle])
    }
    await creer('referent', 'Commercial', 'Rachid')
    await creer('referentTech', 'Technicien', 'Hamza')
    await creer('sara', 'Commercial', 'Sara')
    await creer('youssef', 'Technicien', 'Youssef')
    await creer('fini', 'Commercial', 'Imane')
    await creer('change', 'Commercial', 'Salma')
    for (const [cle, chef] of [['sara', 'referent'], ['youssef', 'referentTech'], ['fini', 'referent'], ['change', 'referent']]) {
      await ok(await api.post(`${PE}/employes/${comptes[cle].id}/accord/`, {
        data: { accorde: true, profil: 'debute', referent: comptes[chef].id },
      }), `accord ${cle}`)
    }
    for (const cle of Object.keys(comptes).filter((c) => c !== 'directeur')) {
      sessions[cle] = await connecter(playwright, comptes[cle])
    }
    await sessions.sara.requete.post('/api/django/crm/fiche-exemple/')
    // Une fiche à elle, avec un numéro : la file du jour a une ligne à aider.
    comptes.lead = await ok(await sessions.sara.requete.post('/api/django/crm/leads/', {
      data: { nom: uniq('e2e_pem_lead_'), telephone: '0600000000', ville: 'Casablanca' },
    }), 'fiche de Sara')
    // « Prêt » : tout est « sait déjà », puis le référent valide.
    for (const cle of ['fini', 'change']) {
      const moi = await ok(await sessions[cle].requete.get(`${PE}/moi/`), 'moi')
      for (const g of moi.paliers.filter((p) => p.cle !== 'ensuite').flatMap((p) => p.gestes)) {
        await ok(await api.post(`${PE}/employes/${comptes[cle].id}/sait-deja/`, { data: { cle: g.cle, sait_deja: true } }), g.cle)
      }
      await ok(await sessions.referent.requete.post(`${PE}/employes/${comptes[cle].id}/validation/`, {
        data: { decision: 'vu_faire' },
      }), `valider ${cle}`)
    }
    await ok(await api.patch(`/api/django/users/${comptes.change.id}/`, { data: { role: role('Technicien') } }), 'changer de métier')
  })

  test.afterAll(async () => {
    if (comptes.lead) await api.delete(`/api/django/crm/leads/${comptes.lead.id}/`)
    await sessions.sara?.requete.delete('/api/django/crm/fiche-exemple/')
    for (const c of crees) {
      await api.post(`${PE}/employes/${c.id}/accord/`, { data: { accorde: false } })
      if (!(await api.delete(`/api/django/users/${c.id}/`)).ok()) {
        await api.patch(`/api/django/users/${c.id}/`, { data: { is_active: false } })
      }
    }
    if (etaitAllumee === false) await api.post(`${MODULE}/desactiver/`)
    for (const s of Object.values(sessions)) await s.requete.dispose()
  })

  test('au plus six gestes par palier', async () => {
    for (const cle of ['sara', 'youssef']) {
      const moi = await ok(await sessions[cle].requete.get(`${PE}/moi/`), 'moi')
      for (const p of moi.paliers) {
        expect.soft(p.gestes.length, `${cle} · ${p.titre}`).toBeLessThanOrEqual(6)
      }
    }
  })

  for (const [nom, compte, chemin, tel, repere, ouvrir] of ECRANS) {
    test(`écran ${nom}`, async ({ browser }, info) => {
      const contexte = await browser.newContext({
        baseURL, storageState: sessions[compte].etat, locale: 'fr-FR', timezoneId: 'Africa/Casablanca',
        ...(tel ? TEL : { viewport: { width: 1440, height: 900 } }),
      })
      try {
        await contexte.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (r) => r.abort())
        await contexte.addInitScript(() => {
          localStorage.setItem('taqinor-pwa-install-dismissed', '1')
          localStorage.setItem('taqinor:welcome:seen:v1', '1')
          // La redirection d'accueil « une fois » ne détourne pas l'écran visé.
          const lire = Storage.prototype.getItem
          Storage.prototype.getItem = function getItem(cle) {
            return String(cle).startsWith('priseEnMain.accueil.') ? '1' : lire.call(this, cle)
          }
        })
        const page = await contexte.newPage()
        await page.goto(chemin(comptes))
        if (ouvrir) await ouvrir(page)
        await expect(repere(page)).toBeVisible()
        await page.waitForLoadState('networkidle').catch(() => {})
        await page.evaluate(() => Promise.all(document.getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {}))))
        await info.attach(nom, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect.soft(results.violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
          `${nom} : axe`).toEqual([])
        // K13 : rien ne s'impose. Le panneau « Aide » est demandé, et n'est pas une boîte.
        await expect.soft(page.locator('[role="dialog"]:visible, [role="alertdialog"]:visible, dialog[open]'), `${nom} : boîte modale`).toHaveCount(0)
        const texte = await page.locator('body').innerText()
        expect.soft(texte.split('\n').filter((l) => INTERDITS.test(l)), `${nom} : mot interdit`).toEqual([])

        const dorees = await page.evaluate(() => [...document.querySelectorAll('button, a[href]')]
          .filter((el) => el.getClientRects().length && getComputedStyle(el).backgroundColor === 'rgb(226, 181, 74)')
          .map((el) => { el.setAttribute('data-e2e-or', ''); return el.textContent.trim() }))
        expect.soft(dorees.length, `${nom} : actions dorées ${dorees.join(' | ')}`).toBeLessThanOrEqual(1)

        if (!tel) {
          // Clavier : l'action dorée (sinon une commande de l'écran) se rejoint par Tab.
          const cible = dorees.length ? '[data-e2e-or]' : 'main a[href], main button:not([disabled]), main input'
          let atteinte = false
          for (let i = 0; i < 150 && !atteinte; i += 1) {
            await page.keyboard.press('Tab')
            atteinte = await page.evaluate((s) => Boolean(document.activeElement?.matches(s)), cible)
          }
          expect.soft(atteinte, `${nom} : parcours au clavier`).toBe(true)
          await page.setViewportSize({ width: 390, height: 844 })
          await expect(repere(page)).toBeAttached()
        }
        await expect.soft.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
          { message: `${nom} : débordement horizontal à 390 px` }).toBeLessThanOrEqual(1)
      } finally {
        await contexte.close()
      }
    })
  }
})
