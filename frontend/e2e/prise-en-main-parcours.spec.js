// PEM48 — les cinq parcours de bout en bout de la « Prise en main » (K5).
// Un geste se coche parce que le fait réel a eu lieu dans les vrais écrans : ce
// fichier n'appelle jamais `ouvertures/`. L'état (comptes, fiche, intervention)
// est préparé par l'API puis défait ; aucun identifiant n'est écrit en dur.
import { test, expect } from '@playwright/test'
import { ADMIN, connexionApi, uniq } from './helpers'

const PE = '/api/django/onboarding/prise-en-main'
const MODULE = '/api/django/core/modules/prise_en_main'
const MDP = 'Essai-PEM-2026!'
const VIDE = { cookies: [], origins: [] }
const AUJOURD_HUI = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

async function ok(reponse, quoi) {
  expect(reponse.ok(), `${quoi} → ${reponse.status()} ${await reponse.text()}`).toBeTruthy()
  return reponse.status() === 204 ? null : reponse.json()
}
const liste = (corps) => corps.results ?? corps

/** Le Directeur (session API propre), la fonction allumée, et un ménage. */
async function preparer(browser, playwright, baseURL) {
  const api = await playwright.request.newContext({ baseURL, storageState: VIDE })
  await connexionApi(api, ADMIN)
  const etaitAllumee = (await api.get(`${PE}/registre/`)).ok()
  await ok(await api.post(`${MODULE}/activer/`), 'allumer la prise en main')
  const roles = liste(await ok(await api.get('/api/django/roles/'), 'rôles'))
  const menage = []

  const compte = async (roleNom, prenom, champs = {}) => {
    const role = roles.find((r) => r.nom === roleNom)
    expect(role, `rôle « ${roleNom} » présent`).toBeTruthy()
    const username = uniq('e2e_pem').replace(' ', '_')
    const u = await ok(await api.post('/api/django/users/', {
      data: { username, password: MDP, first_name: prenom, last_name: 'Essai', role: role.id, ...champs },
    }), `créer ${username}`)
    return { id: u.id, username, password: MDP, prenom }
  }
  const accorder = async (employe, referent, extra = {}) => ok(await api.post(`${PE}/employes/${employe.id}/accord/`, {
    data: { accorde: true, profil: 'debute', referent: referent?.id ?? null, ...extra },
  }), `accord de ${employe.username}`)

  /** Session navigateur d'un compte, comme un habitué (accueils produit fermés). */
  const session = async (c, options = {}) => {
    const contexte = await browser.newContext({
      baseURL, storageState: VIDE, locale: 'fr-FR', timezoneId: 'Africa/Casablanca', ...options,
    })
    await contexte.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (r) => r.abort())
    await contexte.addInitScript(() => {
      localStorage.setItem('taqinor-pwa-install-dismissed', '1')
      localStorage.setItem('taqinor:welcome:seen:v1', '1')
    })
    await connexionApi(contexte.request, c)
    const tours = await contexte.request.get('/api/django/onboarding/tours/')
    for (const t of tours.ok() ? liste(await tours.json()) : []) {
      if (!t.vu) await contexte.request.post(`/api/django/onboarding/tours/${t.tour_key}/vu/`)
    }
    menage.push(() => contexte.close())
    return { contexte, page: await contexte.newPage(), requete: contexte.request }
  }

  const defaire = async (comptes) => {
    for (const geste of menage.splice(0).reverse()) await geste().catch(() => {})
    await api.post(`${MODULE}/activer/`)
    for (const c of comptes) {
      await api.post(`${PE}/employes/${c.id}/accord/`, { data: { accorde: false } })
      const sup = await api.delete(`/api/django/users/${c.id}/`)
      if (!sup.ok()) await api.patch(`/api/django/users/${c.id}/`, { data: { is_active: false } })
    }
    if (!etaitAllumee) await api.post(`${MODULE}/desactiver/`)
    await api.dispose()
  }
  return { api, roles, compte, accorder, session, menage, defaire }
}

const gestes = (moi) => moi.paliers.flatMap((p) => p.gestes)
const etatDe = async (requete, cle) => gestes(await (await requete.get(`${PE}/moi/`)).json())
  .find((g) => g.cle === cle)?.etat
/** Attend que le serveur, relisant les faits, dise le geste fait. */
const coche = (requete, cle) => expect.poll(() => etatDe(requete, cle), { message: `geste ${cle} coché`, timeout: 30_000 })
  .toBe('fait')
const rien = async (page) => {
  await expect(page.getByRole('complementary', { name: 'Ma prise en main' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '? Aide' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Prises? en main/ })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Aide pour ce geste' })).toHaveCount(0)
}

test.describe('Prise en main — parcours de bout en bout (PEM48)', () => {
  test.describe.configure({ timeout: 300_000 })
  let m
  let crees
  test.beforeEach(async ({ browser, playwright, baseURL }) => {
    crees = []
    m = await preparer(browser, playwright, baseURL)
  })
  test.afterEach(async () => { await m.defaire(crees) })

  test('(a) le Directeur crée un compte, accorde, nomme un référent, coche un « sait déjà »', async () => {
    const referent = await m.compte('Commercial', 'Rachid')
    crees.push(referent)
    const directeur = await m.session(ADMIN)
    const { page } = directeur
    const username = uniq('e2e_pem').replace(' ', '_')
    await page.goto('/admin/users')
    await page.getByRole('button', { name: '+ Nouvel utilisateur' }).first().click()
    await page.locator('#new-username').fill(username)
    if (await page.locator('#new-fonction').count()) {
      await page.locator('#new-fonction').click()
      await page.getByRole('option').first().click()
    }
    await page.locator('#new-role').click()
    await page.getByRole('option', { name: /^Commercial( \(Système\))?$/ }).click()
    const bloc = page.getByRole('region', { name: 'Prise en main' })
    const accorde = bloc.getByRole('switch', { name: 'Accorder la prise en main' })
    if (!(await accorde.isChecked())) await accorde.click()
    await bloc.getByLabel('Référent').selectOption(String(referent.id))
    await bloc.getByRole('checkbox', { name: /Sait déjà : Envoyer le message WhatsApp/ }).click()
    // Élision française : « de Yasmine », « d’e2e… ».
    await page.getByRole('button', { name: new RegExp(`^Créer le compte (de |d’)${username}$`) }).click()

    // Le serveur plafonne à 200 lignes par page : suivre `next` jusqu'au compte.
    const compteCree = async () => {
      let chemin = '/api/django/users/?page_size=200'
      while (chemin) {
        const corps = await (await m.api.get(chemin)).json()
        const trouve = liste(corps).find((u) => u.username === username)
        if (trouve) return trouve
        chemin = corps.next ? `/api/django/users/${new URL(corps.next).search}` : null
      }
      return undefined
    }
    await expect.poll(compteCree).toBeTruthy()
    const cree = { ...(await compteCree()), password: MDP }
    // La personne choisit son mot de passe par son lien ; personne ne le tape pour elle.
    const { lien } = await ok(await m.api.post(`/api/django/users/${cree.id}/invitation/lien/`), 'lien')
    await ok(await m.api.post('/api/django/auth/mot-de-passe-oublie/choisir/', {
      data: { jeton: lien.split('#')[1], mot_de_passe: MDP },
    }), 'choisir son mot de passe')
    crees.push(cree)
    const commerciale = await m.session(cree)
    const moi = await ok(await commerciale.requete.get(`${PE}/moi/`), 'moi')
    expect(moi.accorde).toBe(true)
    expect(moi.referent?.id).toBe(referent.id)
    expect(gestes(moi).find((g) => g.cle === 'envoyer_whatsapp')?.etat).toBe('sait_deja')
  })

  test('(b0) la fiche d’exemple laisse appeler et écrire (compte avec son numéro)', async () => {
    // La fiche d'exemple porte le numéro du compte : sans lui, boutons grisés.
    const sara = await m.compte('Commercial', 'Sara', { phone_number: '0600000001' })
    crees.push(sara)
    await m.accorder(sara, null)
    const { page, requete } = await m.session(sara)
    await page.goto('/prise-en-main')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Essayer sur la fiche d’exemple' }).click()
    await expect(page).toHaveURL(/\/crm\/leads\/\d+/)
    await expect.poll(async () => {
      const r = await requete.get('/api/django/crm/fiche-exemple/')
      return r.ok() ? (await r.json()).fiche?.nom ?? null : r.status()
    }, { message: 'la fiche d’exemple existe après « Essayer »' }).toMatch(/exemple/i)
    m.menage.push(() => requete.delete('/api/django/crm/fiche-exemple/'))
    await page.goto('/crm/relances')
    await expect(page.locator('[data-aide="geste-noter-appel"]'), 'la fiche d’exemple est dans la file du jour').toBeVisible()
    await expect(page.locator('[data-aide="geste-noter-appel"]')).toBeEnabled()
    await expect(page.locator('[data-aide="geste-envoyer-whatsapp"]')).toBeEnabled()
  })

  test('(b) la commerciale fait ses trois gestes du jour par les vrais écrans', async () => {
    const sara = await m.compte('Commercial', 'Sara')
    crees.push(sara)
    await m.accorder(sara, null)
    const { page, requete } = await m.session(sara)
    // Sa fiche, avec un numéro : le fait réel (la fiche d'exemple est jugée en b0).
    const lead = await ok(await requete.post('/api/django/crm/leads/', {
      data: { nom: uniq('e2e_pem_lead_'), telephone: '0600000000', whatsapp: '0600000000', ville: 'Casablanca' },
    }), 'sa fiche')
    m.menage.push(() => m.api.delete(`/api/django/crm/leads/${lead.id}/`))

    await page.goto('/crm/relances')
    const carte = page.getByRole('complementary', { name: 'Ma prise en main' })
    await expect(carte).toBeVisible()
    await expect(carte.getByRole('checkbox')).toHaveCount(0)
    // Geste de preuve « ouverture » : être sur la file le coche (cf. b1) ; le
    // lien de la carte disparaît alors, un clic dessus serait une course.
    await coche(requete, 'ouvrir_file_du_jour')
    // La première touche d'un lead saisi un week-end n'est due que le lundi.
    const premiere = liste(await ok(await requete.get(`/api/django/crm/relance-etapes/?lead=${lead.id}`), 'sa touche'))[0]
    expect(premiere, 'le lead saisi à la main a une première touche').toBeTruthy()
    if (premiere.due_date > AUJOURD_HUI()) await page.getByRole('tab', { name: '7 prochains jours' }).click()

    await expect(page.locator('[data-aide="geste-envoyer-whatsapp"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'WhatsApp', exact: true }).first().click()
    await page.getByRole('button', { name: 'Ouvrir WhatsApp', exact: true }).click()
    await coche(requete, 'envoyer_whatsapp')
    await page.keyboard.press('Escape')

    await expect(page.locator('[data-aide="geste-fixer-rappel"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Reporter', exact: true }).first().click()
    await page.getByLabel('Reporter au').fill(AUJOURD_HUI())
    await page.getByLabel('Heure').fill('23:00')
    await page.getByRole('button', { name: 'Confirmer', exact: true }).click()
    await coche(requete, 'fixer_rappel')

    await expect(page.locator('[data-aide="geste-noter-appel"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Appeler', exact: true }).first().click()
    await page.getByRole('button', { name: 'Saisir l’issue de l’appel' }).click()
    // La première touche d'un lead neuf est un MESSAGE : seule cette réponse dit
    // qu'un APPEL a eu lieu (« Le client a répondu » noterait un WhatsApp).
    await page.getByRole('button', { name: 'Client joint au téléphone' }).click()
    const confirmer = page.getByRole('button', { name: 'Confirmer', exact: true })
    const sansOuverture = page.getByTestId('confirmer-sans-ouverture').locator('input')
    if (await sansOuverture.count()) await sansOuverture.check()
    await confirmer.click()
    await coche(requete, 'noter_appel')

    await page.reload()
    await expect(carte).toContainText(/4 sur 4, fait/)
  })

  // La carte promet « se coche tout seul quand la file du jour est ouverte » :
  // l'ouvrir par son adresse (le menu) doit donc suffire.
  test('(b1) ouvrir la file du jour sans passer par la carte coche le geste', async () => {
    const sara = await m.compte('Commercial', 'Sara')
    crees.push(sara)
    await m.accorder(sara, null)
    const { page, requete } = await m.session(sara)
    await page.goto('/crm/relances')
    await expect(page.getByRole('heading', { name: 'Suivi des relances' })).toBeVisible()
    await coche(requete, 'ouvrir_file_du_jour')
  })

  test('(c) le technicien fait cinq gestes, dont l’arrivée hors réseau ; (d) le référent valide « Prêt »', async () => {
    const referent = await m.compte('Technicien', 'Hamza')
    const youssef = await m.compte('Technicien', 'Youssef')
    crees.push(youssef, referent)
    await m.accorder(youssef, referent)
    const chantier = liste(await ok(await m.api.get('/api/django/installations/chantiers/?page_size=1'), 'un chantier'))[0]
    expect(chantier, 'un chantier existe dans la base de revue').toBeTruthy()
    const iv = await ok(await m.api.post('/api/django/installations/interventions/', {
      data: { installation: chantier.id, type_intervention: 'pose', technicien: youssef.id, date_prevue: AUJOURD_HUI() },
    }), 'intervention du jour')
    m.menage.push(() => m.api.delete(`/api/django/installations/interventions/${iv.id}/`))

    const { page, contexte, requete } = await m.session(youssef, {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      permissions: ['geolocation'], geolocation: { latitude: 33.5731, longitude: -7.5898 },
    })
    await page.goto('/ma-journee')
    const accepter = page.getByRole('button', { name: 'J\'ai lu et j\'accepte' })
    await expect(accepter.or(page.getByRole('button', { name: /(Commencer|Continuer) le chantier/ }))).toBeVisible()
    if (await accepter.count()) await accepter.click()
    await expect(accepter).toHaveCount(0)
    await page.getByRole('complementary', { name: 'Ma prise en main' })
      .getByRole('link', { name: 'Le faire maintenant' }).click()
    await coche(requete, 'ouvrir_ma_journee')
    await page.getByRole('button', { name: /(Commencer|Continuer) le chantier/ }).click()
    await page.getByRole('button', { name: 'Tout le détail de l’intervention' }).click()

    // Cases et bouton arrivent ensemble ; un chantier sans matériel n'a pas de case.
    await expect(page.locator('[data-aide="geste-cocher-materiel"]')).toBeVisible()
    // La case ne change qu'après la réponse du serveur : on clique puis on attend.
    for (const caseACocher of await page.getByRole('checkbox').all()) {
      await caseACocher.click()
      await expect(caseACocher).toBeChecked()
    }
    await page.locator('[data-aide="geste-cocher-materiel"]').click()
    await coche(requete, 'cocher_materiel')

    // Hors réseau : le geste est gardé sur le téléphone puis part au retour.
    await page.getByRole('button', { name: 'Trajet', exact: true }).click()
    await expect(page.locator('[data-aide="geste-pointer-arrivee"]')).toBeEnabled()
    await contexte.setOffline(true)
    await page.locator('[data-aide="geste-pointer-arrivee"]').click()
    await expect(page.getByText(/à envoyer|en attente|hors (ligne|réseau)/i).first()).toBeVisible()
    await contexte.setOffline(false)
    await coche(requete, 'pointer_arrivee')

    await page.getByRole('button', { name: 'Sécurité', exact: true }).click()
    const signer = page.locator('[data-aide="geste-signer-securite"]')
    await expect(signer).toBeVisible()
    for (const caseACocher of await page.getByRole('checkbox').all()) {
      if (await caseACocher.isVisible()) {
        await caseACocher.click()
        await expect(caseACocher).toBeChecked()
      }
    }
    await signer.click()
    await coche(requete, 'signer_securite')

    await page.getByRole('button', { name: 'Sur le toit' }).click()
    const choix = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Prendre la photo suivante' }).click()
    await (await choix).setFiles({
      name: 'toit.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    })
    await coche(requete, 'prendre_photos')

    // (d) le référent valide : le reste de la première semaine est « sait déjà ».
    const moi = await ok(await requete.get(`${PE}/moi/`), 'moi')
    for (const g of moi.paliers.find((p) => p.cle === 'cette_semaine').gestes) {
      await ok(await m.api.post(`${PE}/employes/${youssef.id}/sait-deja/`, { data: { cle: g.cle, sait_deja: true } }), g.cle)
    }
    const hamza = await m.session(referent)
    await hamza.page.goto(`/prise-en-main/suivi/${youssef.id}`)
    const validation = hamza.page.getByRole('region', { name: 'Validation' })
    const vuFaire = validation.getByRole('button', { name: 'Je l’ai vu faire', exact: true })
    const confirmation = validation.getByRole('group', { name: 'Confirmer la validation' })
    // Définitif, donc confirmé sur place : « Annuler » revient en arrière sans rien poser.
    await vuFaire.click()
    await confirmation.getByRole('button', { name: 'Annuler' }).click()
    await expect(confirmation).toHaveCount(0)
    await expect(vuFaire).toBeVisible()
    await expect(hamza.page.getByText(/Vu faire par/)).toHaveCount(0)
    expect((await ok(await requete.get(`${PE}/moi/`), 'moi')).pret).toBeFalsy()
    await vuFaire.click()
    await confirmation.getByRole('button', { name: 'Oui, je l’ai vu faire' }).click()
    await expect(hamza.page.getByText(/Vu faire par/)).toBeVisible()
    expect((await ok(await requete.get(`${PE}/moi/`), 'moi')).pret).toBeTruthy()
  })

  test('(e) sans accord rien ne s’affiche, et fonction éteinte pareil', async () => {
    const sansAccord = await m.compte('Commercial', 'Nora')
    const accordee = await m.compte('Commercial', 'Salma')
    crees.push(sansAccord, accordee)
    await m.accorder(accordee, null)

    const visiter = async (compte) => {
      const { page } = await m.session(compte)
      await page.goto('/crm/relances')
      await expect(page.getByRole('heading').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      await rien(page)
      await page.goto('/prise-en-main')
      await expect(page).toHaveURL(/\/(apps|app-non-activee)/)
    }
    await visiter(sansAccord)
    await ok(await m.api.post(`${MODULE}/desactiver/`), 'éteindre')
    await visiter(accordee)
    const directeur = await m.session(ADMIN)
    await directeur.page.goto('/admin/users')
    await directeur.page.getByRole('button', { name: '+ Nouvel utilisateur' }).first().click()
    await expect(directeur.page.locator('#new-username')).toBeVisible()
    await expect(directeur.page.getByRole('region', { name: 'Prise en main' })).toHaveCount(0)
    await rien(directeur.page)
  })
})
