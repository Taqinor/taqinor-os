// Lot P3 (ACAL1327, clauses restées à prouver) — petits outils locaux des scripts `lotP3-*.mjs`.
// `_commun.mjs` n'est pas modifié : ce fichier ajoute ce qui lui manque pour ces clauses
// (dossier facultatif, écoute des écritures, second onglet, contexte de navigateur en anglais).
import { BASE_FRONT } from './_commun.mjs'

/** Numéro de dossier facultatif : la variable, sinon `null` (aucun défaut inventé). */
export function dossierFacultatif(nom) {
  const brut = process.env[nom]
  return brut ? String(brut) : null
}

/** Racines API lues par ces rejeux (préfixe `/api/django` de `frontend/src/api/axios.js`). */
export const API_DEVIS = (id) => `/api/django/ventes/devis/${id}/`
export const API_LEAD = (id) => `/api/django/crm/leads/${id}/`

/** Le générateur de devis rouvert en édition sur un devis existant. */
export const ECRAN_EDITION_DEVIS = (id) => `/ventes/devis/nouveau?edit=${id}`

/** Texte compact (espaces fines et insécables ramenées à une espace). */
export const compact = (t) => (t === null || t === undefined ? null : String(t).replace(/[\s\u00a0\u202f]+/g, ' ').trim())

/**
 * Écoute les écritures (POST, PUT, PATCH, DELETE) de `page` dont l'adresse suit `motif`.
 * Rend une fonction qui donne la liste « MÉTHODE statut chemin » relevée depuis l'appel.
 */
export function ecouterEcritures(page, motif) {
  const vues = []
  page.on('response', (reponse) => {
    const requete = reponse.request()
    const methode = requete.method()
    if (methode === 'GET' || methode === 'HEAD' || methode === 'OPTIONS') return
    if (!motif.test(reponse.url())) return
    vues.push(`${methode} ${reponse.status()} ${new URL(reponse.url()).pathname}`)
  })
  return () => [...vues]
}

/**
 * Second onglet du MÊME contexte (même session, mêmes gardes de route du socle).
 * Les dialogues natifs sont refusés et notés dans `incidents` (tableau fourni par l'appelant).
 */
export async function secondOnglet(contexte, incidents) {
  const onglet = await contexte.newPage()
  onglet.setDefaultTimeout(Number(process.env.DELAI_MS || 15_000))
  onglet.on('dialog', async (dialogue) => {
    incidents.push(`dialogue : ${dialogue.message().slice(0, 160)}`)
    await dialogue.dismiss().catch(() => {})
  })
  return onglet
}

/**
 * Contexte de navigateur à interface ANGLAISE (locale en-US), avec la session du contexte du socle.
 * Sert au rejeu de R1-N : la virgule était avalée par un Chrome dont l'interface n'est pas française.
 * Les écritures vers l'API y sont TOUTES coupées (lecture et frappe seulement, jamais d'enregistrement),
 * sauf le rafraîchissement du jeton de connexion.
 */
export async function contexteAnglais(contexte, { viewport = { width: 1440, height: 900 } } = {}) {
  const etat = await contexte.storageState()
  const autre = await contexte.browser().newContext({
    baseURL: BASE_FRONT,
    viewport, locale: 'en-US', timezoneId: 'Africa/Casablanca', storageState: etat,
  })
  const ecrituresCoupees = []
  await autre.route('**/*', async (route) => {
    const methode = route.request().method()
    if (methode !== 'GET' && methode !== 'HEAD' && methode !== 'OPTIONS'
        && /\/api\//.test(route.request().url()) && !/token\/refresh/.test(route.request().url())) {
      ecrituresCoupees.push(`${methode} ${new URL(route.request().url()).pathname}`)
      return route.abort('blockedbyclient')
    }
    return route.continue()
  })
  const page = await autre.newPage()
  page.setDefaultTimeout(Number(process.env.DELAI_MS || 15_000))
  page.on('dialog', async (dialogue) => { await dialogue.dismiss().catch(() => {}) })
  return { contexte: autre, page, ecrituresCoupees }
}

/** Valeur affichée d'un champ (ou `null` s'il n'est pas visible dans le délai). */
export async function valeurChamp(page, selecteur, delai = 6_000) {
  const champ = page.locator(selecteur).first()
  try {
    await champ.waitFor({ state: 'visible', timeout: delai })
    return await champ.inputValue()
  } catch {
    return null
  }
}

/** Toutes les conditions vraies ⇒ PASS ; une fausse ⇒ FAIL ; texte absent ⇒ NON_PROUVE. */
export function toutesVraies(conditions, texteLu, note) {
  if (texteLu === null || texteLu === undefined || texteLu === '') return { verdict: 'NON_PROUVE', texte_lu: null, note }
  return { verdict: conditions.every(Boolean) ? 'PASS' : 'FAIL', texte_lu: String(texteLu).slice(0, 600), ...(note ? { note } : {}) }
}
