// Shared helpers + constants for the Taqinor OS E2E suite.
// Selectors mirror the REAL components (no data-testids exist in the app, so we
// lean on visible text, placeholders, stable CSS classes and ARIA roles).
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test as base } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Seeded by `manage.py seed_demo` (company "TAQINOR Démo"). Throwaway only.
export const ADMIN = { username: 'demo_admin', password: 'Demo@2026!' }
export const SECOND_USER = 'demo_resp'

export const AUTH_FILE = 'e2e/.auth/admin.json'

// ── CAD177 — session partagée qui SURVIT à une matrice longue ──────────────
// `auth.setup.js` se connecte UNE fois et fige les cookies dans AUTH_FILE ;
// chaque test rouvre un contexte depuis ce fichier. Deux faits du backend
// rendent ce fichier périssable sur la matrice COMPLÈTE de release-verify
// (~60 min, contre ~5 min pour le shard par-merge) :
//   1. l'access JWT vit 30 min (ERR87) et le refresh TOURNE à usage unique
//      (ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION) : dès qu'un test
//      rafraîchit dans SON contexte, le refresh du fichier est en liste noire ;
//   2. une déconnexion (même cliquée par le singe gremlins) révoque la
//      session côté serveur (AUD408 — l'access meurt aussitôt).
// Run 36990128960 : le singe a cliqué « Déconnexion » sur /admin/impersonation
// à 09:46 → les 18 modules @monkey suivants, les 20 tests mobile et les 3
// tablette sont tous tombés sur /login (refresh 401). Ce n'est pas un défaut
// produit — c'est l'état de test partagé qui était périmé. Le remède : avant
// chaque test qui s'appuie sur AUTH_FILE, vérifier la session et, si elle est
// morte ou proche de l'expiration, la rafraîchir (ou se reconnecter par l'API)
// puis RÉÉCRIRE le fichier — les tests suivants repartent d'un état valide.
const MARGE_EXPIRATION_S = 10 * 60

function secondesRestantesAccess(cookies) {
  const access = cookies.find((c) => c.name === 'access_token')
  if (!access) return -1
  try {
    const charge = JSON.parse(
      Buffer.from(access.value.split('.')[1], 'base64url').toString('utf8'))
    return charge.exp - Math.floor(Date.now() / 1000)
  } catch {
    return -1
  }
}

/** Connexion par l'API (cookies posés dans `requete`, contexte API ou
 *  `page.request`). Le throttle « login » (5/min/IP) peut répondre 429 :
 *  on réessaie à intervalles jusqu'à ce que le serveur accepte — une
 *  condition observée, jamais une pause aveugle. */
export async function connexionApi(requete, { username, password } = ADMIN) {
  await expect(async () => {
    const res = await requete.post('/api/django/token/', { data: { username, password } })
    expect(res.status(), `connexion API de ${username}`).toBe(200)
  }).toPass({ intervals: [5_000, 10_000, 15_000], timeout: 75_000 })
}

/** Session vivante dans `requete` ? (`/auth/me/` 200). */
async function sessionVivante(requete) {
  // CAD177 : délai dur — un /auth/me/ qui pend échoue vite au lieu de consommer
  // le budget entier du test.
  return (await requete.get('/api/django/auth/me/', { timeout: 20_000 })).ok()
}

/** Rafraîchit AUTH_FILE si sa session est morte ou expire bientôt. */
export async function rafraichirEtatPartage(playwright, baseURL) {
  const ctx = await playwright.request.newContext({ baseURL, storageState: AUTH_FILE })
  try {
    const avant = (await ctx.storageState()).cookies
    if (secondesRestantesAccess(avant) > MARGE_EXPIRATION_S && await sessionVivante(ctx)) {
      return
    }
    const refresh = await ctx.post('/api/django/auth/token/refresh/', { data: {} })
    if (!(refresh.ok() && await sessionVivante(ctx))) {
      await connexionApi(ctx)
      expect(await sessionVivante(ctx), 'session admin après reconnexion').toBeTruthy()
    }
    // Les drapeaux localStorage du setup (bannière PWA, accueil vu) restent :
    // seul le jeu de cookies est remplacé.
    const ancien = JSON.parse(readFileSync(AUTH_FILE, 'utf8'))
    const { cookies } = await ctx.storageState()
    writeFileSync(AUTH_FILE, JSON.stringify({ ...ancien, cookies }, null, 2))
  } finally {
    await ctx.dispose()
  }
}

/** `test` dont l'état partagé (AUTH_FILE) est garanti vivant au démarrage de
 *  chaque test. Un `test.use({ storageState: {...} })` explicite (test à
 *  froid) passe tel quel. À utiliser par les specs des projets qui tournent
 *  APRÈS le gros projet `chromium` (monkey, mobile, mobile-safari, tablet). */
export const testSessionFraiche = base.extend({
  storageState: async ({ storageState, playwright, baseURL }, fournir) => {
    if (storageState === AUTH_FILE) await rafraichirEtatPartage(playwright, baseURL)
    await fournir(storageState)
  },
})

/** Dans un test déjà lancé (ex. le singe qui enchaîne les écrans) : si la
 *  session de CE contexte a été coupée (déconnexion cliquée), on se reconnecte
 *  par l'API avant l'écran suivant. */
export async function assurerSessionPage(page) {
  if (await sessionVivante(page.request)) return
  await connexionApi(page.request)
}

export const STAGE_LABELS = {
  NEW: 'Nouveau',
  CONTACTED: 'Contacté',
  QUOTE_SENT: 'Devis envoyé',
  FOLLOW_UP: 'Relance',
  SIGNED: 'Signé',
  COLD: 'Froid',
}

// Unique-ish suffix so created records never collide across specs/reruns.
let _seq = 0
export function uniq(prefix) {
  _seq += 1
  return `${prefix} ${Date.now().toString(36)}${_seq}`
}

// ── Auth ────────────────────────────────────────────────────────────────────
export async function uiLogin(page, { username, password } = ADMIN) {
  await page.goto('/login')
  await page.getByPlaceholder('Entrez votre identifiant').fill(username)
  await page.locator('input[type="password"]').fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

/** CAD177 — connexion UI À FROID qui doit aboutir sur `/apps`, même quand le
 *  throttle « login » (5/min/IP, règle produit jamais assouplie — tout le
 *  run e2e partage 127.0.0.1) répond 429 « Requête ralentie » : la tentative
 *  est rejouée à intervalles jusqu'à l'arrivée sur `/apps` — une condition
 *  observée, comme `connexionApi`, jamais une pause aveugle. */
export async function uiLoginJusquAuxApps(page, identifiants = ADMIN) {
  await expect(async () => {
    await uiLogin(page, identifiants)
    await expect(page).toHaveURL(/\/apps/, { timeout: 10_000 })
  }).toPass({ intervals: [5_000, 10_000, 15_000], timeout: 90_000 })
}

// ── Leads ─────────────────────────────────────────────────────────────────
// Le nom « + Nouveau lead » est porte par TROIS controles selon l'etat :
// le bouton d'en-tete (desktop), le bouton flottant (mobile) et l'action
// de coach de l'etat vide du kanban (quand la societe n'a AUCUN lead).
// On vise donc explicitement celui de l'en-tete de page : sinon un run qui
// tombe sur une base sans lead resout deux elements et Playwright echoue en
// mode strict — ce qui n'a rien a voir avec ce que le test verifie.
export function boutonNouveauLead(page) {
  // Desktop : le bouton vit dans l'en-tete de page. Mobile : l'en-tete n'en
  // rend AUCUN (LB47) et l'action canonique est le bouton flottant. Les deux
  // ne coexistent jamais, donc `.or()` resout toujours a UN seul element —
  // tout en excluant l'action de coach de l'etat vide du kanban, qui porte le
  // meme nom accessible et faisait echouer le mode strict sur une base sans lead.
  return page.locator('.lp-header-actions')
    .getByRole('button', { name: '+ Nouveau lead' })
    .or(page.locator('.fab-button[aria-label="+ Nouveau lead"]'))
}

export async function gotoLeads(page) {
  await page.goto('/crm/leads')
  await expect(boutonNouveauLead(page)).toBeVisible()
}

// view: 'kanban' | 'liste'
// La rangée de vues est un radiogroup « Changer de vue » (« Liste », « Par
// étape ») ; la requête s'y limite car le regroupement de la liste offre aussi
// un choix « Par étape » au pied de l'écran.
export async function setLeadsView(page, view) {
  const label = view === 'liste' ? 'Liste' : 'Par étape'
  await page.getByRole('radiogroup', { name: 'Changer de vue' })
    .getByRole('radio', { name: new RegExp(`^${label}`) })
    .click()
}

const leadModal = (page) => page.locator('[role="dialog"]').filter({ has: page.locator('.modal-title') })

// Create a lead through the modal. Returns its display name (its nom).
// `facture` (winter bill, MAD) makes the lead "devis-ready" for residential.
export async function createLead(page, { nom, facture, ville = 'Casablanca' } = {}) {
  const name = nom || uniq('Lead E2E')
  await boutonNouveauLead(page).click()
  const modal = leadModal(page)
  await expect(modal.getByRole('heading', { name: 'Nouveau lead' })).toBeVisible()
  // Nom = the required Contact field. Target its stable id (#lf-nom) rather
  // than a CSS class: VX89/VX224 migrated it to the ui-core <Input> (no
  // legacy `form-control` class), but the id is a preserved contract.
  await modal.locator('#lf-nom').fill(name)
  if (facture != null) {
    await modal.getByPlaceholder('ex: 650').fill(String(facture))
  }
  // Ville par défaut (29/08/2026) : le dimensionnement passe TOUT ENTIER par
  // le moteur horaire, qui exige un ancrage de productible — un lead sans
  // ville ni GPS est désormais REFUSÉ par le devis auto (comportement voulu).
  // Les leads réels du tunnel portent toujours ville/GPS ; les fixtures e2e
  // suivent (même règle que les fixtures backend, leçon #86 : ancrer la
  // ville). Passer `ville: null` pour créer volontairement un lead sans ville.
  if (ville) {
    await modal.locator('#lf-ville').fill(ville)
  }
  await modal.getByRole('button', { name: 'Créer le lead' }).click()
  await expect(leadModal(page)).toHaveCount(0)
  return name
}

// La liste ne montre pas tout : une vue d'urgence par défaut, quelques cartes
// par colonne « Par étape ». La recherche porte sur toute la liste et suspend la
// vue : on cherche le lead par son nom, puis on rend sa carte et sa ligne (une
// seule des deux existe selon la vue). Le terme reste dans le champ.
export async function chercherLead(page, name) {
  await page.getByRole('searchbox', { name: 'Chercher' }).fill(name)
  // L'adresse porte `q` une fois la saisie appliquée : cliquer avant laisserait
  // la liste se redessiner sous le geste suivant.
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(name)
  const card = page.locator('article.kb-card', { hasText: name }).first()
  const row = page.locator('tr.lv-row', { hasText: name }).first()
  // Si la colonne ne monte pas encore la carte, « Voir les N suivantes ».
  const suite = page.locator('.kb-voir-suivantes').first()
  await expect(async () => {
    if (!(await card.or(row).isVisible()) && await suite.isVisible()) await suite.click()
    await expect(card.or(row)).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  return { card, row }
}

// Open a lead (works from kanban card or list row) into the edit modal.
export async function openLead(page, name) {
  const { card, row } = await chercherLead(page, name)
  // Click its NAME — the row's other cells are inline-editors that stop
  // propagation and would not open the lead.
  if (await card.isVisible()) {
    await card.locator('.kb-card-name').click()
  } else {
    await row.locator('.lv-lead-name').click()
  }
  await expect(leadModal(page).locator('.modal-title')).toContainText('Lead —')
}

export async function closeLeadModal(page) {
  await leadModal(page).locator('.modal-close').first().click()
  await expect(leadModal(page)).toHaveCount(0)
}

// ── VX71 — a11y DYNAMIQUE (extension de YHARD8, qui ne scanne que du statique) ─
// Scan axe-core APRÈS une interaction réelle (dialog ouvert, menu ouvert,
// formulaire en erreur, toast) : seuls les scans statiques (build) existaient
// jusqu'ici — un état atteint uniquement via interaction (ex. un dialog monté
// au clic) n'était jamais couvert. `include` restreint le scan à la zone
// pertinente (ex. le dialog ouvert) pour rester rapide et ciblé. Échoue
// SEULEMENT sur `serious`/`critical` (anti-flake : `moderate`/`minor` sont du
// bruit connu, pas un contrat gardé ici).
export async function assertNoSeriousA11yViolations(page, { include } = {}) {
  let builder = new AxeBuilder({ page })
  if (include) builder = builder.include(include)
  const results = await builder.analyze()
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(
    serious,
    serious.map((v) => `${v.id} (${v.impact}) — ${v.nodes.length} nœud(s)`).join('\n'),
  ).toEqual([])
}

// Generate the automatic devis from an already-open lead edit modal and wait for
// the PDF preview to actually render (no broken-file fallback).
export async function generateAutoDevis(page) {
  const modal = leadModal(page)
  // Le libellé accessible est « Devis automatique » : l'éclair est une icône
  // <Zap aria-hidden> (VX), pas un emoji dans le texte — ne pas le chercher.
  const autoBtn = modal.getByRole('button', { name: 'Devis automatique' })
  await expect(autoBtn).toBeEnabled()
  await autoBtn.click()
  // The inline panel renders the PDF on <canvas> via pdf.js.
  await expect(page.locator('.ldp-pdf-area canvas').first()).toBeVisible({ timeout: 45_000 })
  await expect(page.locator('.ldp-fallback')).toHaveCount(0)
}

// ── AOF187 — AO (Appel d'offres) ────────────────────────────────────────────
// Le module `ao` est sorti du MVP solaire (Groupe SOLMVP) : coquillage backend
// + retrait du frontend (SOLMVP15/32/40). Tous les helpers `data-ao-*` de ce
// bloc (routes, ouverture d'affaire démo, onglets de fiche, outils d'atelier,
// verdict, variantes, pièces, contrôles) n'avaient plus aucun appelant depuis
// que les specs `ao-*.spec.js` sont parties avec eux (SOLMVP30b) — retirés
// avec les specs (SOLMVP42, 2026-09-21). La recette de retour d'un module
// (docs/parked-modules.md) republie ces helpers en même temps que l'écran.

// ── PACT8 — Fumée des écrans : les routes LUES, jamais tenues à la main ─────
//
// Constat du 03/08/2026 : `AO_ROUTES.dashboard = '/ao'` est DÉCLARÉ plus haut
// dans ce fichier et AUCUNE spec ne le visite — l'écran qui a planté en
// production n'est ouvert par aucun test, nulle part. Une liste d'écrans tenue
// à la main périme le jour même où elle est écrite.
//
// Ces fonctions lisent donc la SOURCE DE VÉRITÉ : les `routes:` des
// `features/<app>/module.config.jsx`, exactement les déclarations que
// `router/moduleRoutes.jsx` monte dans l'application. Ajouter un écran l'ajoute
// à la fumée ; en supprimer un l'en retire. Rien à maintenir.
//
// Lecture par expression régulière et non par `import` : importer un
// `module.config.jsx` tirerait tout l'arbre React (imports paresseux compris)
// dans le processus Playwright. `path:` n'apparaît QUE dans les entrées de
// route (la navigation utilise `to:`), donc l'extraction est sans ambiguïté.

const DOSSIER_FEATURES = fileURLToPath(new URL('../src/features/', import.meta.url))

// `path: '/x/y'` — guillemets simples uniquement (convention du dépôt, vérifiée).
const MOTIF_ROUTE = /path:\s*'([^']+)'/g

// Un segment `:param` ne peut pas être visité à l'aveugle : un identifiant
// inventé ouvrirait un écran « introuvable » légitime, donc un rouge sur du
// code CORRECT. Ces routes restent couvertes par les specs de parcours
// (devis, ao-parcours, leads…), qui les ouvrent avec de VRAIES données.
export const estRouteParametree = (chemin) => chemin.includes(':')

// [{ module: 'stock', chemin: '/stock/mouvements' }, …] — trié, dédupliqué.
export function routesDesModules({ inclureParametrees = false } = {}) {
  const routes = []
  const vues = new Set()
  for (const entree of readdirSync(DOSSIER_FEATURES, { withFileTypes: true })) {
    if (!entree.isDirectory()) continue
    const config = join(DOSSIER_FEATURES, entree.name, 'module.config.jsx')
    if (!existsSync(config)) continue
    for (const trouve of readFileSync(config, 'utf8').matchAll(MOTIF_ROUTE)) {
      const chemin = trouve[1]
      if (!chemin.startsWith('/')) continue
      if (!inclureParametrees && estRouteParametree(chemin)) continue
      if (vues.has(chemin)) continue
      vues.add(chemin)
      routes.push({ module: entree.name, chemin })
    }
  }
  return routes.sort((a, b) => (a.module === b.module
    ? a.chemin.localeCompare(b.chemin)
    : a.module.localeCompare(b.module)))
}

// Regroupe par module : un test Playwright par module donne un rouge qui NOMME
// l'application fautive, et un budget de temps par test plutôt qu'un unique
// test de 300 navigations qui expirerait avant de rien dire.
export function routesParModule(options) {
  const parModule = new Map()
  for (const { module, chemin } of routesDesModules(options)) {
    if (!parModule.has(module)) parModule.set(module, [])
    parModule.get(module).push(chemin)
  }
  return parModule
}

// Titre de `components/RouteErrorBoundary.jsx` — l'écran de récupération FR
// affiché quand une page plante au rendu (`.map is not a function`, « objects
// are not valid as a React child »…). Sa présence EST le défaut.
export const TITRE_ECRAN_ERREUR = 'Une erreur est survenue'

// Écrans PLEIN ÉCRAN VOULUS : la route est servie sans la coquille ERP (donc sans
// `.header-title`) parce que sa maquette l'exige. Déclarés UN PAR UN, chacun avec
// sa preuve de vie (un `data-testid` stable de la page elle-même) et sa raison ;
// la fumée des écrans attend alors coquille OU écran d'erreur OU ce marqueur, et
// accuse toujours « page blanche » si rien n'apparaît. Une clé qui ne serait plus
// une route lue par `routesParModule()` fait échouer la garde d'union de la fumée
// (`declarerGardeUnion`, groupe 1).
const stockPlein = (chemin, nom) => [chemin, {
  marqueur: '[data-testid="st-bandeau"]',
  raison: `coque du module Stock (${nom}), maquette L5 approuvée le 26/12/2026 : le module porte son rail et son `
    + 'bandeau, sans la coquille (sous 768 px la coquille de l’app reste en place)',
}]
export const ECRANS_PLEIN_ECRAN = {
  ...Object.fromEntries([
    stockPlein('/stock', 'Produits'),
    stockPlein('/stock/catalogue', 'Catalogue complet'),
    stockPlein('/stock/aujourdhui', 'Aujourd’hui'),
    stockPlein('/stock/achats', 'Achats'),
    stockPlein('/stock/inventaire', 'Inventaire'),
    stockPlein('/stock/numero', 'Suivre un numéro de série'),
    stockPlein('/stock/demarrage', 'Démarrage guidé'),
    stockPlein('/stock/chercher', 'Chercher'),
    stockPlein('/stock/charger', 'Charger'),
    stockPlein('/stock/rendre', 'Rendre'),
    stockPlein('/stock/recevoir', 'Livraisons reçues'),
    stockPlein('/stock/mouvements/detail', 'Journal détaillé'),
    stockPlein('/stock/plus', 'Plus'),
    stockPlein('/stock/mouvements', 'Mouvements'),
    stockPlein('/stock/categories', 'Catégories et marques'),
    stockPlein('/stock/fournisseurs', 'Fournisseurs'),
    stockPlein('/stock/fournisseurs/conformite', 'Papiers des fournisseurs'),
    stockPlein('/stock/bons-commande-fournisseur', 'Commandes'),
    stockPlein('/stock/modeles-bcf', 'Modèles de commande'),
    stockPlein('/stock/receptions-fournisseur', 'Livraisons reçues'),
    stockPlein('/stock/factures-fournisseur', 'Factures'),
    stockPlein('/stock/retours-fournisseur', 'Retours et avoirs'),
    stockPlein('/stock/paiements-fournisseur', 'Paiements'),
    stockPlein('/stock/ocr-import', 'Lire un document fournisseur'),
    stockPlein('/stock/lots-entrepot', 'Lots et dates'),
    stockPlein('/stock/inventaires-annuels', 'Valeur de fin d’année'),
    stockPlein('/stock/revalorisations', 'Corriger un coût moyen'),
    stockPlein('/stock/conditionnements', 'Unités d’achat'),
    stockPlein('/stock/kits', 'Kits'),
    stockPlein('/stock/entrepot', 'Vue du dépôt'),
    stockPlein('/stock/entrepot/casiers', 'Casiers'),
    stockPlein('/stock/entrepot/scanner', 'Poste de scan'),
    stockPlein('/stock/entrepot/picking', 'Préparation groupée'),
    stockPlein('/stock/entrepot/quais', 'Quais et rendez-vous'),
    stockPlein('/stock/entrepot/expeditions', 'Colis et expéditions'),
    stockPlein('/stock/entrepot/qualite', 'Rappels et mises de côté'),
    stockPlein('/stock/negoce/consignations', 'Déposé chez un client'),
    stockPlein('/stock/negoce/rfa', 'Remises de fin d’année'),
    stockPlein('/stock/negoce/portails-tiers', 'Accès pour un dépôt extérieur'),
  ]),
  '/chantiers': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'cadre plein écran du module Chantiers (liste / vue Par étape), maquette L5 approuvée le '
      + '19/12/2026 : le module porte son rail et son en-tête, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/chantiers/aujourdhui': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'cadre plein écran du module Chantiers (Aujourd’hui), maquette L5 approuvée le '
      + '19/12/2026 : le module porte son rail et son en-tête, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/chantiers/materiel': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'cadre plein écran du module Chantiers (Matériel), maquette L5 approuvée le '
      + '19/12/2026 : le module porte son rail et son en-tête, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/parc': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'cadre plein écran du module Chantiers (Parc), maquette L5 approuvée le '
      + '19/12/2026 : le module porte son rail et son en-tête, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/planification': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'cadre plein écran du module Chantiers (Planification), maquette L5 approuvée le '
      + '19/12/2026 : le module porte son rail et son en-tête, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/chantiers/demandes-achat': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Demandes d’achat) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/chantiers/approvisionnement': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Approvisionnement) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/chantiers/import': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Import & douane) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/interventions': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Interventions) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/planification/suivi-gps': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Suivi GPS) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/ma-journee': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Ma journée) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/atelier': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Atelier) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/atelier/kits': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Paramétrage des kits) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/parc': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, vue parc) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/analytique': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, analytique) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/garanties': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, garanties) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/co2': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, CO₂) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/nettoyages': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, nettoyages) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/rapports': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, rapports) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/production/portail-client': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Production, portail client) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/outillage': {
    marqueur: '[data-testid="ch-entete-module"]',
    raison: 'ACHT1523 — page « Plus » du module Chantiers (Outillage) en plein cadre, décision du '
      + '23/12/2026 : une seule navigation, le rail et l’en-tête du module, sans la coquille '
      + '(sous 768 px la coquille de l’app reste en place)',
  },
  '/calepinage/reglages/demarrage-rapide': {
    marqueur: '[data-testid="cal-demarrage-rapide"]',
    raison: 'ACAL1826 — maquette v2 « Démarrage rapide » plein écran, sans coquille '
      + '(sortie par le fil d’Ariane « Réglages / Calepinage »)',
  },
  '/crm/cockpit': {
    marqueur: '[data-testid="cs-bandeau"]',
    raison: 'coque du suivi (Relances) : sur ordinateur la page porte son rail et son bandeau, sans la coquille '
      + '(au téléphone la coquille de l’app reste en place)',
  },
  '/crm/relances': {
    marqueur: '[data-testid="cs-bandeau"]',
    raison: 'coque du suivi (Suivi des relances) : sur ordinateur la page porte son rail et son bandeau, sans la '
      + 'coquille (au téléphone la coquille de l’app reste en place)',
  },
  '/crm/cockpit-equipe': {
    marqueur: '[data-testid="cs-bandeau"]',
    raison: 'coque du suivi (Cockpit d’équipe) : sur ordinateur la page porte son rail et son bandeau, sans la '
      + 'coquille (au téléphone la coquille de l’app reste en place)',
  },
}

// ── Rail guidé du calepinage (ACAL395/ACAL396) ──────────────────────────────
// En mode guidé, certains panneaux ne sont PAS des onglets : ils s'ouvrent dans
// l'ÉCRAN d'étape porté par un onglet « ouverture » (Électrique → synthèse,
// Résultats → Pertes unifiées) ; l'URL garde la clé demandée. Lu À LA SOURCE
// (`atelier/parcoursGuide.js`, `ECRANS_ETAPE`) — jamais énuméré en dur.
const PARCOURS_GUIDE_PATH = join(DOSSIER_FEATURES, 'calepinage', 'atelier', 'parcoursGuide.js')

/** La clé de l'onglet VISIBLE qui porte `cle` en mode guidé (elle-même sinon). */
export function ouvertureGuideeCalepinage(cle) {
  const source = readFileSync(PARCOURS_GUIDE_PATH, 'utf8')
  const bloc = source.split('export const ECRANS_ETAPE')[1]?.split(/\r?\n\}\r?\n/)[0] ?? ''
  const motif = /ouverture:\s*'([^']+)'[\s\S]*?onglets:\s*\[([^\]]*)\]/g
  for (const [, ouverture, liste] of bloc.matchAll(motif)) {
    const cles = [...liste.matchAll(/'([^']+)'/g)].map((m) => m[1])
    if (cles.includes(cle)) return ouverture
  }
  return cle
}

// ── Parcours de lead pro / agricole (AGR423, CIQ424, CIQ521) ────────────────
// Briques PARTAGÉES des specs « aller-retour en direct » : aucune ne simule le
// réseau, toutes parlent à la vraie pile locale (`seed_demo`).
export const API_DJANGO = '/api/django'

/** Corps JSON d'une réponse API, ou un échec qui NOMME l'appel et le statut. */
export async function lireJson(res, quoi) {
  expect(res.ok(), `${quoi} → HTTP ${res.status()} ${await res.text()}`).toBeTruthy()
  return res.json()
}

/** Lot 69 (toit-vide) — pose PAR L'API un toit tracé sur un calepinage neuf : le document d'exemple du contrat
 *  roof_layout_v2, ses sommets en mètres ramenés en lon/lat sur un toit de Casablanca (même procédé qu'ACAL987, la
 *  limite de 10 hectares d'ACAL2167 tenue). Sans toit, la garde « aucun toit tracé » (CoqueAtelier.jsx) ferme en Guidé
 *  les étapes après le Toit dès que l'outil a démarré. À appeler AVANT d'ouvrir (ou de rouvrir) l'atelier. */
export async function poserToitParApi(request, calepinageId, { simple = false, pose = null } = {}) {
  const CAL = `${API_DJANGO}/calepinage`
  const T = { timeout: 120_000 }
  const contrat = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', 'backend', 'django_core', 'apps',
    'calepinage', 'contract_samples', 'roof_layout_v2.schema.json')
  const document = JSON.parse(readFileSync(contrat, 'utf8')).exemple
  document.zones = document.zones.map((zone) => ({
    ...zone, vertices: zone.vertices.map(([x, y]) => [-7.5899 + x * 1.08e-5, 33.5732 + y * 9e-6]),
  }))
  // `pose` : l'orientation des modules, que l'atelier enregistre (ACAL608) et que l'exemple du contrat ne porte pas.
  if (pose) document.zones.forEach((zone) => { zone.geometry.panelOrientation = pose })
  if (simple) document.poseSurfaces = [] // toit seul : un champ au sol ajoute son entrée « Terrain » à l'étape Toit
  const lu = await lireJson(await request.get(`${CAL}/calepinages/${calepinageId}/layout/`, T), 'layout')
  await lireJson(await request.post(`${CAL}/calepinages/${calepinageId}/layout/`, {
    ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: document },
  }), 'écriture du layout')
}

/** Clé de carte FACTICE, imagerie refusée : l'atelier et l'écran client démarrent sur leur fond de repli, sur toute pile. Sans
 *  clé (la CI n'en a pas), ils disent « Carte indisponible » et ne montent aucune carte. */
export async function carteRefusee(context) {
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal988', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page ou contexte fermés pendant la requête : rien à servir */ }
  })
  // ACAL1346 — l'atelier d'un LEAD (`/devis-design/:id`) lit sa clé sur `/ventes/roof-config/` : même clé factice.
  await context.route(/\/ventes\/roof-config\/(\?|$)/, (route) => route.fulfill({
    json: { available: true, maptilerKey: 'cle-factice-acal988', mapboxToken: null },
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
}

/** CADV132 (« visite d'abord, signature après ») — coche « Devis final » comme
 *  l'écran (LeadDevisPanel / DevisFinalPropose : PATCH `etude-params`
 *  `{devis_final: true}`). Sans elle, un devis ENVOYÉ refuse toute signature
 *  client (lien public, code, virement, portail : 409 `visite_avant_signature`).
 *  À appeler AVANT de lire l'empreinte servie (la case entre dans le contenu
 *  signable). `r` = contexte responsable ou administrateur. `visiteFaite` : coche
 *  d'abord « Visite effectuée » du lead (site C&I qui exige la visite avant le devis final). */
export async function cocherDevisFinal(r, devisId, { visiteFaite = false } = {}) {
  if (visiteFaite) {
    // T4-X6-004 — un site commercial / industriel aux données inconnues exige la visite AVANT
    // le devis final (409 sinon).
    const devis = await lireJson(await r.get(`${API_DJANGO}/ventes/devis/${devisId}/`), `lecture du devis ${devisId}`)
    const leadId = devis.lead?.id ?? devis.lead
    expect(leadId, `le devis ${devisId} porte un lead`).toBeTruthy()
    // « Visite effectuée » ne se coche pas à la main (400) : elle se pose quand la visite
    // technique est terminée — une visite du jour, puis « Visite faite » en un geste (CADV133).
    const visite = await lireJson(await r.post(`${API_DJANGO}/visites/visites/`, {
      data: { lead: leadId, date_prevue: isoDansJours(0) },
    }), `visite du jour créée pour le lead ${leadId}`)
    await lireJson(await r.post(`${API_DJANGO}/visites/visites/${visite.id}/terminer/`, {
      data: { constat: true },
    }), `« Visite faite » sur la visite ${visite.id}`)
  }
  return lireJson(await r.patch(`${API_DJANGO}/ventes/devis/${devisId}/etude-params/`, {
    timeout: 120_000, data: { devis_final: true },
  }), `« Devis final » coché sur le devis ${devisId}`)
}

/** Liste d'une réponse DRF paginée ou non. */
export const listeDe = (corps) => (Array.isArray(corps) ? corps : (corps?.results || []))

let _chiffresSeq = 0
const chiffres = (n) => { _chiffresSeq += 1; return String(Date.now() + _chiffresSeq).slice(-n) }
/** Mobile marocain E.164 UNIQUE (la cadence ne démarre pas sur un doublon). */
export const telephoneMobileUnique = () => `+2126${chiffres(8)}`
/** Fixe marocain E.164 UNIQUE (05 2x xx xx xx). */
export const telephoneFixeUnique = () => `+21252${chiffres(7)}`

/** `AAAA-MM-JJ` dans `n` jours. */
export function isoDansJours(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const j = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${j}`
}

// Secret du récepteur de leads du site (`WEBSITE_LEAD_WEBHOOK_SECRET`, fermé
// tant qu'il est vide). La pile e2e doit le poser ET exporter le même
// `E2E_WEBHOOK_SECRET` à Playwright ; sans cela le récepteur répond 401 et les
// specs qui en dépendent se SAUTENT en le disant (jamais un faux vert).
export const SECRET_WEBHOOK_E2E = process.env.E2E_WEBHOOK_SECRET || 'e2e-webhook-secret'

/** Poste un payload du site sur le vrai webhook. Renvoie `{ status, corps }`. */
export async function posterWebhookSite(request, payload) {
  const res = await request.post(`${API_DJANGO}/crm/webhooks/website-leads/`, {
    data: { idempotencyKey: globalThis.crypto.randomUUID(), consent: true, ...payload },
    headers: { 'X-Webhook-Secret': SECRET_WEBHOOK_E2E },
  })
  let corps = null
  try { corps = await res.json() } catch { /* corps non JSON */ }
  return { status: res.status(), corps }
}

/** Nombre de pages d'un PDF lu par pdfjs. Le moteur sert du PDF 1.7 à flux
 *  d'objets compressés (`/Type /Page` n'apparaît plus en clair) : compter les
 *  objets à la regex rendait 0 (nocturne 37585800165, CIQ665). */
export async function nombrePagesPdf(octets) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(octets), useSystemFonts: true, disableFontFace: true,
  }).promise
  return doc.numPages
}

/** Ouvre la fiche chantier sur l'onglet « Jalons & gates » : depuis APX25 la
 *  fiche est en 6 onglets et le parcours, la fiche de recette (CH3/AGR613) et
 *  le pack de remise ne vivent que dans cet onglet (l'« Aperçu » s'ouvre par
 *  défaut). */
export async function ouvrirJalonsChantier(page, chantierId) {
  await page.goto(`/chantiers?id=${chantierId}`)
  // Fiche v2 (L5) : « Tout le détail » (onglets, champs, barre de commandes) est replié à l'ouverture.
  await page.getByRole('button', { name: 'Ouvrir tout le détail' }).click({ timeout: 60_000 })
  await page.getByRole('tab', { name: /Jalons/ }).click({ timeout: 30_000 })
  await expect(page.getByTestId('ch6-recette')).toBeVisible({ timeout: 30_000 })
}

/** Texte brut d'un PDF (pdfjs-dist, déjà une dépendance du frontend). */
export async function textePdf(octets) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(octets), useSystemFonts: true, disableFontFace: true,
  }).promise
  let texte = ''
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const contenu = await page.getTextContent()
    texte += `${contenu.items.map((it) => it.str).join(' ')}\n`
  }
  return texte
}

// Mois de consommation d'un site commercial (kWh), profil saisonnier plausible.
export const KWH_COMMERCIAL = [9800, 9200, 10100, 10800, 12500, 14800, 17200, 17600, 14900, 12100, 10200, 9900]

/** Choisit le MARCHÉ du générateur. QX23 : dès que des lignes existent (la
 *  table par défaut du simulateur en pose une fois le stock chargé), changer
 *  de marché demande confirmation (« Changer de marché ? ») — on la confirme
 *  quand elle s'ouvre, puis on exige le marché coché. */
export async function choisirMarche(page, nom) {
  const radio = page.getByRole('radio', { name: nom })
  await radio.click()
  const confirmation = page.getByRole('alertdialog', { name: 'Changer de marché ?' })
  await expect.poll(async () => (await confirmation.isVisible()) || (await radio.isChecked()))
    .toBeTruthy()
  if (await confirmation.isVisible()) {
    await confirmation.getByRole('button', { name: 'Changer de marché' }).click()
  }
  await expect(radio).toBeChecked()
}

/** ADEV102 — la tension (détail d'analyste) est repliée sous « Affiner l'étude (facultatif) » :
 *  l'ouvrir avant d'y toucher (sans effet si déjà ouverte). */
export async function ouvrirAffinerCi(page) {
  const affiner = page.getByTestId('ci-affiner')
  if (!(await affiner.evaluate((el) => el.open))) {
    await affiner.locator('summary').click()
  }
}

/** Le PROFIL DÉCLARÉ minimal que le moteur C&I exige (D-CIQ-2, CIQ131 :
 *  « profil déclaré exigé », aucun archétype supposé ; CIQ222 : « aucun prix
 *  plat supposé » sans contrat) : jours ouverts lundi→samedi, plage des jours
 *  ouvrés 8 h → 18 h, contrat BT patenté (grille ONEE officielle) — en MT le
 *  contrat est le Tarif Général, reconnu par la tension. Sans ces saisies
 *  l'aperçu serveur rend `taille: null` + une alerte BLOQUANTE
 *  (`profil_declare_exige`, puis `jours_ouverts_non_declares`, `tarif_omis`)
 *  — constaté au nocturne CAD177.
 *  Et une TAILLE SAISIE (D-QJR5-13, souveraine) : le catalogue `seed_catalogue`
 *  porte des articles C&I « prix à renseigner » (D-CIQ-12, jamais chiffrés
 *  par la démo), sur lesquels le BALAYAGE s'arrête (`prix_manquants`,
 *  bloquant) ; la taille saisie est calculée telle quelle, ses lignes
 *  chiffrées posées par Auto-remplir (même chemin que CIQ127, 20 kWc). */
export async function declarerProfilCi(page, { contrat = 'bt_patente', tailleKwc = '20' } = {}) {
  for (let i = 0; i < 6; i += 1) await page.getByTestId(`gen-ci-jour-${i}`).check()
  await page.getByTestId('gen-ci-plage-ouvre-debut').fill('8')
  await page.getByTestId('gen-ci-plage-ouvre-fin').fill('18')
  if (contrat) await page.locator('#gen-tarif-contrat').selectOption(contrat)
  if (tailleKwc) await page.locator('#gen-ci-taille').fill(tailleKwc)
}

/** CAD177 — AGNR31 (3c555d045, `validate()` de usePersistanceDevis.js) : une
 *  ligne « prix à renseigner » (sans produit) posée par Auto-remplir BLOQUE
 *  désormais « Créer le devis » AVANT tout appel réseau (avant AGNR31, l'envoi
 *  la retirait en silence). Le catalogue de la démo en porte toujours en C&I
 *  (prestations sans `forfaits_ci`, articles D-CIQ-12) et en pompage (articles
 *  du kit sans prix). Geste du vendeur sans prix : supprimer ces lignes (la
 *  corbeille de la ligne) — le serveur reçoit exactement ce qu'il recevait
 *  avant AGNR31 (seules les lignes à prix connu). */
export async function retirerLignesPrixARenseigner(page) {
  const designation = 'td[data-label="Désignation"] input'
  const cles = await page.locator('table.lines-table tbody tr[data-line-key]').evaluateAll(
    (lignes, sel) => lignes
      .filter((tr) => /prix à renseigner/i.test(tr.querySelector(sel)?.value || ''))
      .map((tr) => tr.getAttribute('data-line-key')),
    designation)
  for (const cle of cles) {
    const ligne = page.locator(`table.lines-table tbody tr[data-line-key="${cle}"]`)
    await ligne.getByRole('button', { name: 'Supprimer la ligne' }).click()
    await expect(ligne).toHaveCount(0)
  }
  return cles.length
}

/** CAD177 — l'irradiation d'un devis agricole ne vient que du SITE du lead
 *  (AGQ26 : ville/GPS du lead, jamais inventés) : choisi par un client seul, le
 *  champ PV n'est pas dimensionné et Auto-remplir est REFUSÉ, à raison
 *  (« kit incomplet … Irradiation du site inconnue », nocturne 40664182387).
 *  Chaque passe crée donc SON lead agricole dans une ville de la table PVGIS de
 *  référence (aucun appel réseau) et ouvre le générateur depuis lui, stock
 *  chargé et lead appliqué (`#gen-tel` = téléphone du lead), marché Agricole. */
export async function ouvrirGenerateurDepuisLeadAgricole(page, request, prefixe) {
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    data: { nom: uniq(prefixe), ville: 'Marrakech', type_installation: 'agricole',
      telephone: telephoneMobileUnique() },
  }), 'lead agricole de la passe')
  await page.goto(`/ventes/devis/nouveau?lead=${lead.id}`)
  await expect(page.getByRole('heading', { name: 'Générateur de Devis Solaire' }))
    .toBeVisible({ timeout: 30_000 })
  await expect(page.locator('table.lines-table tbody tr').first())
    .toBeVisible({ timeout: 45_000 })
  await expect(page.locator('#gen-tel')).not.toHaveValue('', { timeout: 30_000 })
  await choisirMarche(page, /Agricole/)
  return lead
}

/** ADEV79 (D-ACI-6=a, 23/10/2026) — le moteur C&I REFUSE (devis automatique)
 *  ou laisse l'investissement NON chiffré (générateur, D-ACI-8 : aucun retour,
 *  TRI ni VAN imprimés) tant qu'un poste fixe n'a pas de prix ; le seed livre
 *  les articles C&I et les forfaits « à renseigner » par conception. La société
 *  de la démo tarifie donc ses postes ICI, par l'API (comme Reda dans
 *  Paramètres › Devis › Prestations C&I et sur les fiches produit) :
 *  idempotent, valeurs d'essai, aucune ligne à 0. `partages` (tableau, opt-in) :
 *  tarife AUSSI les articles partagés au rôle C&I déduit (voir plus bas). */
/** Prix d'essai d'un article C&I : 900 MAD l'unité, mais un câble vendu AU MÈTRE
 *  prend un prix au mètre réaliste (solaire DC 15, cuivre AC 40) — un câble à
 *  900 MAD/m (×120 m DC + 30 m AC par onduleur) empêchait tout module de batterie
 *  de passer la règle marginale des 10 ans (aucune option « avec batterie »). */
function prixEssaiCi(nom) {
  if (!/au mètre/i.test(nom || '')) return '900'
  return /solaire|H1Z2Z2|DC/i.test(nom) ? '15' : '40'
}

export async function tariferPostesCiDemo(request, { partages } = {}) {
  const forfaits = Object.fromEntries(['etudes_ingenierie', 'pose_structure', 'pose_modules', 'raccordement_ac',
    'mise_en_service', 'dossier_raccordement', 'levage_acces', 'transport_ci']
    .map((k) => [k, { fixe_ht: 2500, source: 'e2e C&I (valeur d’essai)', date: '2026-10-23' }]))
  let profil = await request.patch(`${API_DJANGO}/parametres/update/`, { data: { forfaits_ci: forfaits } })
  if (profil.status() === 405) profil = await request.put(`${API_DJANGO}/parametres/update/`, { data: { forfaits_ci: forfaits } })
  if (!profil.ok()) throw new Error(`forfaits C&I → HTTP ${profil.status()} ${await profil.text()}`)
  let suivant = `${API_DJANGO}/stock/produits/?page_size=200`
  let tarifes = 0
  while (suivant) {
    const page_ = await lireJson(await request.get(suivant), 'catalogue')
    const items = Array.isArray(page_) ? page_ : (page_.results || [])
    for (const p of items) {
      if (p.role_ci && !(parseFloat(p.prix_vente) > 0)) {
        await lireJson(await request.patch(`${API_DJANGO}/stock/produits/${p.id}/`, { data: { prix_vente: prixEssaiCi(p.nom) } }), `prix ${p.nom}`)
        tarifes += 1
      }
    }
    suivant = Array.isArray(page_) ? null : page_.next
  }
  if (partages) tarifes += await tariferPostesCiPartages(request, partages)
  return tarifes
}

/** CAD177 — un poste C&I peut n'être servi que par un article PARTAGÉ, sans
 *  `role_ci` déclaré mais au rôle C&I DÉDUIT (`stock.selectors.produits_ci` :
 *  rôle de devis, fiche ou nom — ADEV87 : le câble solaire DC est le seed
 *  `CAB-H1Z2Z2-*-M`, prix vide). La boucle `role_ci` ne le voit pas : le PDF
 *  industriel imprimait « Investissement non encore chiffré (1 article sans
 *  prix) », sans TRI (nocturne 40664182387). On lit donc la MÊME source que le
 *  moteur (« Prêt pour le devis C&I ») et on tarifie les articles « prix de
 *  vente non saisi » des postes matière à compléter (hors panneau/onduleur, qui
 *  fixent la taille). Ces articles servent aussi le résidentiel et le pompage :
 *  leurs ids vont dans `partages`, que l'appelant remet à 0 en afterAll
 *  (`retablirPrixPartages`). */
async function tariferPostesCiPartages(request, partages) {
  const pret = await lireJson(await request.get(`${API_DJANGO}/stock/produits/pret-devis-ci/`),
    'prêt pour le devis C&I')
  let tarifes = 0
  for (const poste of pret.postes || []) {
    if (poste.groupe !== 'materiel' || poste.statut !== 'a_completer'
      || ['panneau', 'onduleur_string'].includes(poste.cle)) continue
    for (const article of poste.articles || []) {
      if (article.motif !== 'prix de vente non saisi' || partages.includes(article.id)) continue
      await lireJson(await request.patch(`${API_DJANGO}/stock/produits/${article.id}/`,
        { data: { prix_vente: prixEssaiCi(article.nom) } }), `prix ${article.nom}`)
      partages.push(article.id)
      tarifes += 1
    }
  }
  return tarifes
}

/** CAD177 — remet à 0 (prix vide du seed) les articles partagés tarifés par
 *  `tariferPostesCiDemo(request, { partages })` : best-effort, afterAll. */
export async function retablirPrixPartages(request, partages) {
  await Promise.all(partages.map((id) => request.patch(`${API_DJANGO}/stock/produits/${id}/`,
    { data: { prix_vente: '0' } }).catch(() => null)))
}

/** CAD177 — « Créer le devis » (bouton du formulaire) puis l'issue : la réponse
 *  attendue (`attente`, un `page.waitForResponse` posé AVANT le clic), ou le
 *  refus affiché sous le formulaire (`erreur-enregistrement`), dont le TEXTE fait
 *  échouer le test — jamais plus un délai muet de 15 s quand `validate()` bloque
 *  sans appel réseau (nocturnes 38041876480 → 38236408895). */
export async function cliquerCreerDevis(page, attente) {
  await page.locator('#gen-form').getByRole('button', { name: /Créer le devis/ }).click()
  const refus = page.getByTestId('erreur-enregistrement')
  const issue = await Promise.race([
    attente.then((reponse) => ({ reponse })),
    refus.waitFor({ state: 'visible', timeout: 15_000 })
      .then(async () => ({ refus: (await refus.textContent()) || '' }), () => new Promise(() => {})),
  ])
  if (issue.refus !== undefined) throw new Error(`« Créer le devis » refusé à l'écran : ${issue.refus}`)
  return issue.reponse
}

/** Crée un devis COMMERCIAL par le vrai générateur, depuis un lead : profil
 *  déclaré (12 mois, calendrier, contrat) → Auto-remplir (aperçu serveur) →
 *  « Créer le devis ». Le client est résolu côté serveur depuis le lead.
 *  Renvoie l'id du devis. */
export async function creerDevisCommercialDepuisLead(page, leadId) {
  await page.goto(`/ventes/devis/nouveau?lead=${leadId}`)
  await expect(page.getByRole('heading', { name: 'Générateur de Devis Solaire' }))
    .toBeVisible({ timeout: 30_000 })
  // Lead appliqué (ville → site PVGIS) AVANT de choisir le marché : sinon l'étude C&I part sans site.
  await expect(page.locator('#gen-tel')).not.toHaveValue('', { timeout: 90_000 })
  await choisirMarche(page, /Commercial/)
  await expect(page.getByTestId('ci-profil')).toBeVisible()
  for (let i = 0; i < 12; i += 1) await page.locator(`#gen-ci-kwh-${i}`).fill(String(KWH_COMMERCIAL[i]))
  await declarerProfilCi(page)
  await expect(page.getByTestId('ci-taille-retenue')).toBeVisible({ timeout: 45_000 })
  const auto = page.waitForResponse((r) => r.request().method() === 'POST'
    && /\/ventes\/etude-ci\/preview\/$/.test(new URL(r.url()).pathname))
  await page.getByTestId('btn-auto-remplir').click()
  await auto
  // Le POST etude-ci/preview de l'aperçu en direct peut répondre AVANT celui d'Auto-remplir : attendre la fin d'Auto-remplir (lignes posées).
  await expect(page.getByTestId('btn-auto-remplir')).not.toHaveAttribute('aria-busy', 'true', { timeout: 180_000 })
  await retirerLignesPrixARenseigner(page)
  const creation = page.waitForResponse((r) => r.request().method() === 'POST'
    && /\/ventes\/devis\/atomic\/$/.test(new URL(r.url()).pathname) && r.status() < 300)
  const cree = await (await cliquerCreerDevis(page, creation)).json()
  const id = cree.id ?? cree.devis?.id
  expect(id, 'identifiant du devis créé').toBeTruthy()
  return id
}

// ── VNT82 — monter une vente « devis accepté » par l'API ─────────────────────
// Montage PARTAGÉ des specs de la vente (budget de clics, panneau de vente) :
// lead → devis (une ligne produit au prix imposé) → lignes → acceptation, tout
// par l'API, hors budget. Renvoie `{ lead, devis, produit }` ; la fiche du lead
// s'ouvre ensuite par `/crm/leads/<id>` puis l'onglet « Devis ». Le prix de la
// ligne est posé (HT) pour qu'un acompte libre de 15 000 MAD tienne toujours
// dans le prix convenu, quel que soit le catalogue de la pile.
export async function monterVenteAcceptee(request, { tag = 'Vente E2E', prixHt = '50000.00' } = {}) {
  const produits = listeDe(await lireJson(
    await request.get(`${API_DJANGO}/stock/produits/?page_size=100`), 'catalogue'))
  const produit = produits.find((p) => parseFloat(p.prix_vente) > 0)
  expect(produit, 'catalogue sans produit chiffré — jouer `manage.py seed_catalogue`').toBeTruthy()
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    data: {
      nom: uniq(tag), ville: 'Casablanca', telephone: telephoneMobileUnique(),
      type_installation: 'residentiel', facture_hiver: '800',
    },
  }), 'création du lead')
  const devis = await lireJson(await request.post(`${API_DJANGO}/ventes/devis/`, {
    data: { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' },
  }), 'création du devis')
  await lireJson(await request.post(`${API_DJANGO}/ventes/devis/${devis.id}/replace-lines/`, {
    data: {
      lignes: [{
        produit: produit.id, designation: produit.nom, quantite: '1.00',
        prix_unitaire: prixHt, remise: '0.00', taux_tva: '20.00',
        type_ligne: 'produit', ordre: 0,
      }],
    },
  }), 'lignes du devis')
  await lireJson(await request.post(`${API_DJANGO}/ventes/devis/${devis.id}/accepter/`, {
    data: { nom: `Client ${tag}` },
  }), 'acceptation du devis')
  return { lead, devis, produit }
}

// ── Parcours « site professionnel » (CIQ650, CIQ665) ────────────────────────
// PNG 1×1 valide : une vraie photo de slot (magic-bytes contrôlés par le serveur).
export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64')

// Mois de consommation d'un site industriel (kWh) : le profil commercial ×12.
export const KWH_INDUSTRIEL = KWH_COMMERCIAL.map((v) => v * 12)

/** Lit les mesures d'un exemple du contrat PARTAGÉ `visite_terrain.json` (jamais
 *  un jeu de valeurs écrit à la main : le contrat est la source). Copie neuve. */
export function mesuresContratVisite(cleExemple) {
  const url = new URL(
    '../../backend/django_core/apps/visites/contract_samples/visite_terrain.json', import.meta.url)
  const contrat = JSON.parse(readFileSync(fileURLToPath(url), 'utf-8'))
  expect(contrat[cleExemple]?.mesures, `exemple « ${cleExemple} » du contrat visite_terrain`).toBeTruthy()
  return JSON.parse(JSON.stringify(contrat[cleExemple].mesures))
}

/** Exécute du Python dans `manage.py shell` : `E2E_DJANGO_EXEC` s'il est posé, sinon
 *  le conteneur `django_core` du compose local, sinon le Django de l'hôte (job e2e
 *  de la CI : `backend/django_core`). Une ligne de code ; échec = erreur nommée. */
export function executerDansDjango(code) {
  const surmesure = process.env.E2E_DJANGO_EXEC
  const tentatives = []
  if (surmesure) {
    const [cmd, ...args] = surmesure.split(' ')
    tentatives.push({ cmd, args: [...args, 'python'], cwd: undefined })
  } else {
    tentatives.push({ cmd: 'docker', args: ['compose', 'exec', '-T', 'django_core', 'python'], cwd: undefined })
    tentatives.push({
      cmd: process.platform === 'win32' ? 'python' : 'python3', args: [],
      cwd: fileURLToPath(new URL('../../backend/django_core', import.meta.url)),
    })
  }
  const echecs = []
  for (const { cmd, args, cwd } of tentatives) {
    try {
      return execFileSync(cmd, [...args, 'manage.py', 'shell', '-c', code],
        { stdio: 'pipe', cwd, timeout: 120_000 }).toString()
    } catch (err) {
      echecs.push(`${cmd}: ${String(err.stderr || err.message).slice(0, 300)}`)
    }
  }
  throw new Error(`manage.py shell inaccessible (E2E_DJANGO_EXEC) — ${echecs.join(' | ')}`)
}

/** Planifie une visite technique depuis la fiche du lead, par la vraie fenêtre.
 *  Renvoie le texte de l'avertissement « visite sans devis » affiché avant. */
export async function planifierVisiteDepuisLead(page, leadId, jours = 3) {
  await page.goto(`/crm/leads/${leadId}`)
  const tete = page.locator('section.lw-section[data-nav-id="visite"] .lw-section-head')
  await expect(tete, 'section « visite » de la fiche').toBeVisible({ timeout: 30_000 })
  if ((await tete.getAttribute('aria-expanded')) === 'false') await tete.click()
  const avertissement = page.getByTestId('visite-sans-devis')
  await expect(avertissement).toBeVisible({ timeout: 30_000 })
  const texte = await avertissement.textContent()
  await page.getByRole('button', { name: 'Planifier la visite technique' }).click()
  await page.locator('#pv-date-prevue').fill(isoDansJours(jours))
  await page.getByRole('button', { name: 'Planifier la visite', exact: true }).click()
  await expect(page.getByTestId('section-visite-row').first()).toBeVisible({ timeout: 30_000 })
  return texte || ''
}

/** Saisit les mesures d'une visite `ci` (comptage d'abord : le niveau constaté
 *  décide des catégories MT servies), puis une vraie photo dans chaque slot requis.
 *  Renvoie la visite relue par le serveur (complétude comprise). */
export async function remplirVisiteCi(request, visiteId, mesures) {
  const ordre = Object.keys(mesures).sort((a, b) => (b === 'comptage') - (a === 'comptage'))
  for (const categorie of ordre) {
    const valeurs = mesures[categorie]
    if (!valeurs || !Object.keys(valeurs).length) continue
    await lireJson(await request.patch(`${API_DJANGO}/visites/visites/${visiteId}/mesures/`,
      { data: { categorie, valeurs } }), `mesures « ${categorie} »`)
  }
  const visite = await lireJson(
    await request.get(`${API_DJANGO}/visites/visites/${visiteId}/`), 'visite')
  for (const bloc of visite.checklist) {
    for (const slot of bloc.slots.filter((s) => s.requis)) {
      for (let i = 0; i < (slot.min_photos || 1); i += 1) {
        await lireJson(await request.post(`${API_DJANGO}/visites/visites/${visiteId}/photos/`, {
          multipart: {
            slot_code: slot.code,
            fichier: { name: `${slot.code}-${i}.png`, mimeType: 'image/png', buffer: PNG_1PX },
          },
        }), `photo « ${slot.code} »`)
      }
    }
  }
  return lireJson(await request.get(`${API_DJANGO}/visites/visites/${visiteId}/`), 'visite complétée')
}

/** Crée un devis INDUSTRIEL par le vrai générateur depuis un lead (profil déclaré
 *  12 mois, tension MT) → Auto-remplir (aperçu serveur) → « Créer le devis ». */
export async function creerDevisIndustrielDepuisLead(page, leadId, { tension = 'mt' } = {}) {
  await page.goto(`/ventes/devis/nouveau?lead=${leadId}`)
  await expect(page.getByRole('heading', { name: 'Générateur de Devis Solaire' }))
    .toBeVisible({ timeout: 30_000 })
  // Lead appliqué (ville → site PVGIS) AVANT de choisir le marché : sinon l'étude C&I part sans site.
  await expect(page.locator('#gen-tel')).not.toHaveValue('', { timeout: 90_000 })
  await choisirMarche(page, /Industriel/)
  await expect(page.getByTestId('ci-profil')).toBeVisible()
  await expect(page.getByTestId('ci-industriel-mt')).toBeVisible()
  for (let i = 0; i < 12; i += 1) await page.locator(`#gen-ci-kwh-${i}`).fill(String(KWH_INDUSTRIEL[i]))
  await ouvrirAffinerCi(page)
  await page.locator('#gen-ci-tension').selectOption(tension)
  // Calendrier + taille saisie (voir declarerProfilCi) ; en MT le contrat est
  // le Tarif Général, reconnu par la tension.
  await declarerProfilCi(page, { contrat: tension === 'mt' ? null : 'bt_patente' })
  await expect(page.getByTestId('ci-taille-retenue')).toBeVisible({ timeout: 45_000 })
  const auto = page.waitForResponse((r) => r.request().method() === 'POST'
    && /\/ventes\/etude-ci\/preview\/$/.test(new URL(r.url()).pathname))
  await page.getByTestId('btn-auto-remplir').click()
  await auto
  // Le POST etude-ci/preview de l'aperçu en direct peut répondre AVANT celui d'Auto-remplir : attendre la fin d'Auto-remplir (lignes posées).
  await expect(page.getByTestId('btn-auto-remplir')).not.toHaveAttribute('aria-busy', 'true', { timeout: 180_000 })
  await retirerLignesPrixARenseigner(page)
  const creation = page.waitForResponse((r) => r.request().method() === 'POST'
    && /\/ventes\/devis\/atomic\/$/.test(new URL(r.url()).pathname) && r.status() < 300)
  const cree = await (await cliquerCreerDevis(page, creation)).json()
  const id = cree.id ?? cree.devis?.id
  expect(id, 'identifiant du devis créé').toBeTruthy()
  return id
}

/** Ajoute les trois documents de sécurité (plan de prévention, analyse de risques,
 *  permis de travail en hauteur) AVEC une révision : aucune API ne les expose (le
 *  module QHSE est parqué), le gate de CIQ623 les lit en base. */
export function ajouterDocumentsHse(chantierId) {
  executerDansDjango(
    'import datetime; from apps.installations.models import Installation, DocumentProjet, RevisionDocument; '
    + `i = Installation.objects.get(pk=${Number(chantierId)}); `
    + '[RevisionDocument.objects.create(company=i.company, indice="A", date_revision=datetime.date.today(), '
    + 'document=DocumentProjet.objects.create(company=i.company, installation=i, type_doc=t, titre="E2E " + t)) '
    + 'for t in ("plan_prevention", "analyse_risques", "permis_travail_hauteur")]')
}

/** Ouvre (ou retrouve) le compte portail du client, lui pose un mot de passe connu et
 *  renvoie un contexte API CONNECTÉ en client (à `dispose()` par l'appelant). */
export async function contextePortailClient(playwright, request, baseURL, clientId, motDePasse) {
  const existants = listeDe(await lireJson(await request.get(`${API_DJANGO}/portail/comptes-portail/`),
    'comptes portail'))
  const compte = existants.find((c) => c.client === clientId)
    ?? await lireJson(await request.post(`${API_DJANGO}/portail/comptes-portail/`,
      { data: { client: clientId } }), 'compte portail du client')
  const prov = await lireJson(await request.post(
    `${API_DJANGO}/portail/comptes-portail/${compte.id}/provisionner-acces/`, { data: {} }), 'accès portail')
  executerDansDjango(
    'from django.contrib.auth import get_user_model as g; '
    + `u = g().objects.get(username=${JSON.stringify(prov.username)}); `
    + `u.set_password(${JSON.stringify(motDePasse)}); u.save()`)
  return connecterPortail(playwright, baseURL, prov.username, motDePasse)
}

/** Connecte un compte portail par le login JWT standard. Un compte provisionné
 *  porte `must_change_password` (N96) et AUD139 refuse toute route portail
 *  (403 `mot_de_passe_a_changer`) tant que le mot de passe temporaire n'est
 *  pas remplacé : comme le vrai client à sa 1re session, on le change par
 *  `/auth/change-password/` puis on se reconnecte avec le nouveau. */
export async function connecterPortail(playwright, baseURL, username, motDePasse) {
  const premier = await playwright.request.newContext({ baseURL })
  const login = await premier.post(`${API_DJANGO}/token/`, { data: { username, password: motDePasse } })
  expect(login.status(), 'connexion du client portail').toBe(200)
  const nouveau = `${motDePasse}-${Date.now().toString(36)}`
  const change = await premier.post(`${API_DJANGO}/auth/change-password/`,
    { data: { current_password: motDePasse, new_password: nouveau } })
  expect(change.ok(), `changement du mot de passe portail → HTTP ${change.status()} ${await change.text()}`)
    .toBeTruthy()
  await premier.dispose()
  const portail = await playwright.request.newContext({ baseURL })
  const relogin = await portail.post(`${API_DJANGO}/token/`, { data: { username, password: nouveau } })
  expect(relogin.status(), 'reconnexion du client portail').toBe(200)
  return portail
}

/** Script d'amorce (`context.addInitScript`) qui capte la carte MapLibre de l'atelier calepinage : la carte n'expose
 *  ni zoom ni centre, `window.__carte440()` rend celle de `#rp9-map` (même sonde que `acceptation/acal10.spec.js`).
 *  Partagée par `calepinage-perf.spec.js` (ACAL440) et `calepinage-parcours.spec.js` (CALX130). */
export function sondeCarte() {
  window.__cartes440 = []
  Object.defineProperty(Object.prototype, '_maxTileCacheSize', {
    configurable: true,
    get() { return undefined },
    set(v) {
      Object.defineProperty(this, '_maxTileCacheSize', { value: v, writable: true, configurable: true, enumerable: true })
      if (typeof this.project === 'function' && typeof this.getContainer === 'function') window.__cartes440.push(this)
    },
  })
  window.__carte440 = () => window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
}

// Lit la VRAIE réponse, la laisse modifier (mutation de `corps`, ou valeur rendue) puis la sert. Une lecture encore en vol
// quand le test finit ou que la page s'en va (réponse libérée, cible fermée) est abandonnée en silence : sans cela le
// gestionnaire lève et rougit un test dont les assertions sont passées. Toute autre erreur remonte.
export async function repondreEnModifiant(route, modifier) {
  try {
    const reelle = await route.fetch()
    const corps = await reelle.json()
    await route.fulfill({ response: reelle, json: modifier(corps) ?? corps })
  } catch (erreur) {
    if (!/has been (disposed|closed)|Test ended/i.test(String(erreur?.message))) throw erreur
    await route.abort().catch(() => {})
  }
}

/** L5S-177 — les cibles tactiles fautives d'une zone : sous 44 px, ou à moins de 8 px d'une voisine. La phrase
 *  d'une ligne du suivi se mesure par le bloc de texte qu'elle couvre ; un bandeau flottant n'est le voisin
 *  que de ses propres boutons. Ce qu'une zone défilante cache n'est le voisin de rien. */
export async function ciblesFautives(page, racine) {
  return page.locator(racine).first().evaluate((zone) => {
    const CHOIX = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio], [role=tab], [role=checkbox], [role=combobox]'
    const visible = (e) => {
      const r = e.getBoundingClientRect()
      return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden=true], .sr-only, [inert]')
    }
    const coche = (e) => e.matches('[role=checkbox], [type=checkbox], [type=radio]') && (e.closest('label') ?? document.querySelector(`label[for="${e.id}"]`))
    // La part visible : ce qui reste une fois coupé par les zones qui défilent de haut en bas.
    const montre = (e, r) => {
      let [top, bottom] = [r.top, r.bottom]
      for (let p = e.parentElement; p && p !== zone; p = p.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(p).overflowY) || p.scrollHeight <= p.clientHeight) continue
        const bord = p.getBoundingClientRect()
        top = Math.max(top, bord.top)
        bottom = Math.min(bottom, bord.bottom)
      }
      return { left: r.left, right: r.right, top, bottom }
    }
    const cibles = [...new Set([...zone.querySelectorAll(CHOIX)].filter(visible).map((e) => coche(e) || e))].map((e) => ({
      e, flotte: e.closest('.cs-dernier'), r: (e.matches('.cs-ligne__phrase') ? e.closest('.cs-ligne__texte') : e).getBoundingClientRect(),
      nom: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
    }))
    const fautes = cibles.filter(({ r }) => r.width < 43.9 || r.height < 43.9)
      .map(({ nom, r }) => `${nom} : ${Math.round(r.width)} x ${Math.round(r.height)}`)
    const vues = cibles.map((c) => ({ ...c, r: montre(c.e, c.r) })).filter(({ r }) => r.bottom - r.top > 1)
    vues.forEach((a, i) => vues.slice(i + 1).forEach((b) => {
      if (a.flotte !== b.flotte || a.e.contains(b.e) || b.e.contains(a.e)) return
      const ecart = Math.max(a.r.left - b.r.right, b.r.left - a.r.right, a.r.top - b.r.bottom, b.r.top - a.r.bottom)
      if (ecart < 7.9) fautes.push(`${a.nom} | ${b.nom} : ${Math.round(ecart)} px d'écart`)
    }))
    return { nombre: cibles.length, fautes }
  })
}

// ── Suivi commercial simulé ─────────────────────────────────────────────────
// Les mesures du suivi ne dépendent ni de la base ni de l'heure : toute l'API est simulée à partir des exemples des
// contrats du serveur. Un écran qui n'affiche aucune ligne fait donc échouer l'essai, au lieu de le passer sans rien voir.
/**
 * Lisibilité de ce qui est affiché dans la zone, telle que le navigateur la dessine : `faibles`, les textes actifs
 * sous 4,5 pour 1 sur leurs fonds composés ; `blancs`, les surfaces claires (hors doré et petits ronds).
 */
export function lisibilite(page, zone = '.cs-coque') {
  return page.locator(zone).first().evaluate((racine) => {
    const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const memoire = new Map()
    // Toute écriture de couleur (oklch, color-mix…) devient rouge, vert, bleu, opacité.
    const rvba = (c) => {
      if (!memoire.has(c)) {
        toile.clearRect(0, 0, 1, 1)
        toile.fillStyle = c
        toile.fillRect(0, 0, 1, 1)
        const d = toile.getImageData(0, 0, 1, 1).data
        memoire.set(c, [d[0], d[1], d[2], d[3] / 255])
      }
      return memoire.get(c)
    }
    const poser = (dessus, dessous) => dessous.map((v, i) => dessus[i] * dessus[3] + v * (1 - dessus[3]))
    const clarte = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((somme, v, i) => somme + v * [0.2126, 0.7152, 0.0722][i], 0)
    const rapport = (a, b) => (Math.max(clarte(a), clarte(b)) + 0.05) / (Math.min(clarte(a), clarte(b)) + 0.05)
    const fondDe = (e) => {
      const couches = []
      for (let p = e; p && !couches.some((c) => c[3] > 0.99); p = p.parentElement) {
        const style = getComputedStyle(p)
        const degrade = /linear-gradient/.test(style.backgroundImage) && style.backgroundImage.match(/(?:rgba?|color|oklch|oklab)\([^()]*\)/g)
        if (degrade) couches.push(rvba(degrade.at(-1)))
        couches.push(rvba(style.backgroundColor))
      }
      return couches.reverse().reduce((dessous, c) => poser(c, dessous), [255, 255, 255])
    }
    const faibles = new Set()
    const blancs = new Set()
    let textes = 0
    for (const e of racine.querySelectorAll('*')) {
      const r = e.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || e.closest('.sr-only') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const style = getComputedStyle(e)
      const propre = rvba(style.backgroundColor)
      const dore = propre[0] - propre[2] > 60
      if (propre[3] > 0.9 && !dore && clarte(propre) > 0.5 && r.width * r.height > 1600) blancs.add(`${e.className} ${style.backgroundColor}`)
      if (e.closest(':disabled, [aria-disabled="true"], [aria-hidden="true"]')) continue
      if (![...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue
      textes += 1
      const fond = fondDe(e)
      const mesure = rapport(poser(rvba(style.color), fond), fond)
      if (mesure < 4.5) faibles.add(`${mesure.toFixed(2)} « ${e.textContent.trim().slice(0, 40)} » ${style.color} sur ${fond.map(Math.round)}`)
    }
    return { textes, faibles: [...faibles], blancs: [...blancs] }
  })
}

const contratSuivi = (app, nom) => JSON.parse(readFileSync(
  new URL(`../../backend/django_core/apps/${app}/contract_samples/${nom}.json`, import.meta.url), 'utf8',
))

/** Dix étapes d'aujourd'hui (trois en retard, un appel promis, un nom de quarante lettres), à la forme du contrat ;
 *  au-delà de dix (`nombre`), des appels et des messages du jour. */
export function etapesSimulees(nombre = 10) {
  const base = contratSuivi('crm', 'relance_etape_v2').exemple.results[0]
  const casa = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(d)
  const jour = casa(new Date())
  const avant = casa(new Date(Date.now() - 4 * 864e5))
  const APPEL = { canal: 'appel', libelle: 'Appel d’ouverture' }
  const MESSAGE = { canal: 'whatsapp', type_etape: 'contact_message', libelle: 'Message d’identité' }
  const RETARD = { groupe: 'en_retard', overdue: true, jours_ouvres_retard: 3, due_date: avant, due_at: `${avant}T10:00:00Z` }
  return [
    { ...APPEL, groupe: 'client_attend', promis_le: `${jour}T15:00:00Z` },
    { ...APPEL, ...RETARD, libelle: 'Rappeler : il attendait le devis corrigé depuis lundi' }, { ...MESSAGE, ...RETARD }, { ...APPEL, ...RETARD },
    APPEL, MESSAGE, { ...MESSAGE, canal: 'email', libelle: 'E-mail de présentation' }, APPEL, MESSAGE,
    { ...APPEL, lead_nom: 'Client Essai Au Nom De Quarante Lettres.' },
    ...Array.from({ length: nombre - 10 }, (_, i) => (i % 4 === 0 ? MESSAGE : APPEL)),
  ].map((plus, i) => ({
    ...base, id: 900 + i, lead: 800 + i, lead_nom: `Client Essai ${i + 1}`, lead_owner_nom: 'commerciale', lead_email: 'client@example.test',
    lead_telephone: '+212500000001', lead_whatsapp: '+212500000001', groupe: 'aujourd_hui', promis_le: null,
    due_date: jour, due_at: `${jour}T10:30:00Z`, ...plus,
  }))
}

/** La file « Maintenant » par pages, comme le contrat (`ajout_l5s074_pages`) : les nombres sont ceux de la file entière,
 *  le curseur dit la dernière étape rendue, et chaque jeu de suites n'est servi qu'une fois. */
function filePaginee(dues, compteurs, params) {
  const canal = (e) => ({ whatsapp: 'message' }[e.canal] ?? e.canal)
  const canaux = { appel: 0, message: 0, tache: 0, email: 0 }
  dues.forEach((e) => { canaux[canal(e)] += 1 })
  const file = { ...compteurs, maintenant: dues.length, canaux }
  const limite = Number(params.get('limite'))
  if (!limite) return { count: dues.length, results: dues, file }
  const voulues = dues.filter((e) => e.id > Number(params.get('curseur') ?? 0) && [null, canal(e)].includes(params.get('canal')))
  const page = voulues.slice(0, limite)
  return {
    count: dues.length, file, curseur_suivant: voulues.length > limite ? String(page.at(-1).id) : null,
    suites_par_type: Object.fromEntries(page.map((e) => [e.type_etape, e.suites])),
    results: page.map((e) => ({ ...e, suites: undefined, suites_ref: e.type_etape })),
  }
}

/** Simule toute l'API pour les écrans du suivi. `tenir` : la file n'arrive qu'après `lacher()` ; `refuser` : chaque
 *  écriture est refusée (400, cette phrase) ; `nombre` : la longueur de la file. Rend les écritures vues. */
export async function simulerSuivi(page, { tenir = false, refuser = null, nombre = 10 } = {}) {
  const crm = (nom, cle = 'exemple') => contratSuivi('crm', nom)[cle]
  const etapes = Object.assign(etapesSimulees(nombre), { jour: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date()) })
  const file = contratSuivi('crm', 'relance_etape_v2').ajout_l5s063_groupes_de_la_file.exemple.file
  // Les jours à toucher de « Reporter » : ceux du contrat sont passés, les mêmes heures sur les sept jours qui viennent.
  const jours_ouvres = Array.from({ length: 7 }, (_, i) => ({ ...file.jours_ouvres[0], date: new Date(Date.now() + (i + 1) * 864e5).toISOString().slice(0, 10) }))
  const groupes = file.groupes.map((g) => ({ ...g, compte: etapes.filter((e) => e.groupe === g.cle).length }))
  // Un geste écrit se relit ensuite : reportée, l'étape change de jour et garde sa note ; traitée, elle quitte la file.
  const dansLesBornes = (u, e) => !(e.due_date < u.searchParams.get('date_debut') || e.due_date > (u.searchParams.get('date_fin') ?? '9999'))
  const dues = () => etapes.filter((e) => e.statut !== 'fait' && e.due_date <= etapes.jour)
  const controle = crm('controle_suivi')
  const panneau = crm('panneau_appel')
  const question = panneau.champs_a_poser.find((q) => q.champ === 'occupation_jour')
  const questions = ['occupation_jour', 'facture_hiver', 'ete_differente', 'type_bien', 'objectif_projet']
    .map((champ) => panneau.champs_a_poser.find((q) => q.champ === champ) ?? { ...question, champ })
  const reponses = [
    [/\/auth\/me\/$/, () => ({ id: 42, username: 'essai', email: 'essai@example.test', menu_tier: 'admin', role: 'admin', role_nom: 'Direction', permissions: [], modules_desactives: ['prise_en_main'], company: 1 })],
    [/\/relance-etapes\/suivi\/$/, (u) => ({ count: etapes.length, date_debut: etapes[1].due_date, date_fin: etapes[0].due_date, resume: { a_faire: 10, en_retard: 3, fait: 0, sautee: 0, annulee: 0 }, jours_ouvres, results: etapes.filter((e) => dansLesBornes(u, e)) })],
    [/\/relance-etapes\/$/, (u) => (u.searchParams.get('scope') === 'faites' ? { count: 0, results: etapes.filter((e) => e.statut === 'fait') } : filePaginee(dues(), { ...crm('relance_etape_v2').file, ...file, groupes, jours_ouvres }, u.searchParams))],
    [/\/relance-etapes\/controle\/$/, (u) => {
      const cle = u.searchParams.get('liste')
      if (!cle) return controle
      const ligne = crm('controle_suivi', 'exemple_liste').lignes?.[0] ?? crm('controle_suivi', 'exemple_liste').liste.lignes[0]
      return { ...controle, liste: { cle, page: 1, par_page: 50, total: nombre > 10 ? nombre : 1, lignes: nombre > 10 ? etapes.slice(0, 50).map((e) => ({ ...ligne, etape: e.id, lead: e.lead, lead_nom: e.lead_nom })) : [ligne] } }
    }],
    [/\/relance-etapes\/cadences-echues\/$/, () => crm('cadences_echues', 'exemple_vide')],
    [/\/relance-etapes\/\d+\/message\/$/, () => crm('relance_etape_message')],
    [/\/panneau-appel\/$/, () => ({ ...panneau, prefill: {}, champs_a_poser: questions })],
    [/\/relance-etapes\/chaine-commerciale\/$/, () => crm('chaine_commerciale')],
    [/\/crm\/cockpit-equipe\/$/, () => crm('cockpit_equipe')],
    [/\/crm\/assignable-users\/$/, () => [crm('assignable_users')].flat()],
    [/\/leads\/mesure-cadence\/$/, () => crm('mesure_cadence')],
    [/\/leads\/kpi-cadences\/$/, () => crm('kpi_cadences')],
    [/\/leads\/kpi-premier-contact\/$/, () => crm('kpi_premier_contact')],
    [/\/leads\/liste-froide\/$/, () => crm('liste_froide')],
    [/objectifs\/attainment|roi-sources|clients\/dormants|maintenance-windows|mes-entites|jobs-status|messages-accueil/, () => []],
  ]
  const ecritures = []
  const suites = new Map()
  let lacher = () => {}
  const barriere = tenir ? new Promise((r) => { lacher = r }) : null
  await page.route((u) => u.pathname.startsWith('/api/'), async (route) => {
    const u = new URL(route.request().url())
    const methode = route.request().method()
    if (methode !== 'GET') ecritures.push(`${methode} ${u.pathname}`)
    if (refuser && methode !== 'GET') {
      await route.fulfill({ status: 400, json: { detail: refuser } }).catch(() => {})
      return
    }
    if (barriere && /\/relance-etapes\/(suivi\/)?$/.test(u.pathname)) await barriere
    const suivie = u.searchParams.get('scope') === 'lead' && suites.get(u.searchParams.get('lead'))
    const trouve = suivie ? [null, () => ({ count: 1, results: [suivie] })] : reponses.find(([motif]) => motif.test(u.pathname))
    // Un geste sur une étape la rend traitée et annulable, comme le serveur.
    const geste = etapes.find((e) => u.pathname.includes(`/relance-etapes/${e.id}/`))
    if (geste && methode !== 'GET') {
      const { rappel_le: le, rappel_heure: heure, note = '' } = route.request().postDataJSON() ?? {}
      Object.assign(geste, u.pathname.endsWith('/reporter/')
        ? { due_date: le, due_at: `${le}T${heure ?? '09:00'}:00Z`, note, overdue: false, jours_ouvres_retard: 0, nb_reports: 1 }
        : { statut: 'fait', statut_libelle: 'Fait', traite_le: new Date().toISOString(), annulation: { possible: true, motif: '', jusqu_a: null } })
    }
    // Après un appel traité, le serveur nomme l'étape qui suit : ici, le message de la même fiche.
    const suite = geste?.statut === 'fait' && geste.canal === 'appel' && { ...geste, id: geste.id + 1000, canal: 'whatsapp', type_etape: 'contact_message', libelle: 'Message d’identité', statut: 'a_faire', annulation: null }
    if (suite && methode !== 'GET') suites.set(String(geste.lead), suite)
    const ecrit = { ...geste, ...(suite && { prochaine_touche: { due_at: new Date(Date.now() + 864e5).toISOString(), canal: 'whatsapp', libelle: suite.libelle, cle: '' } }) }
    await route.fulfill({ json: methode === 'GET' ? (trouve ? trouve[1](u) : { count: 0, results: [] }) : ecrit }).catch(() => {})
  })
  return { ecritures, etapes, lacher: () => lacher() }
}
