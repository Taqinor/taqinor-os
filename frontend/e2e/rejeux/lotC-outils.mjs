/**
 * Lot C (production, consommation, résultats) — petits outils communs aux scripts `lotC-*.mjs`.
 * Ce fichier n'est pas un script : il ne se lance pas. Il complète `_commun.mjs` (qu'on ne modifie pas)
 * avec ce qu'il ne fournit pas : lecture des octets d'un PDF / d'un CSV, état de la météo de la société lu
 * (jamais écrit).
 *
 * L'état de la météo (« pluriannuel » 2014-2023 ou « année type ») est un réglage de SOCIÉTÉ : aucun script du lot
 * ne le change. L'orchestrateur le bascule à la main entre deux lancers et le dit au script par la variable
 * `ETAT_METEO` (`pluriannuel` ou `annee_type`) ; le script LIT l'état servi et le compare.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BASE_API } from './_commun.mjs'

export const RACINE = '/api/django/calepinage/calepinages'

/** `GET resultat/` du calepinage (corps JSON) ou `null`. */
export async function lireResultat(api, id) {
  const r = await api(`${RACINE}/${id}/resultat/`)
  return r.statut === 200 ? r.corps : null
}

/** Nombre fini ou `null`. */
export function nombre(valeur) {
  return typeof valeur === 'number' && Number.isFinite(valeur) ? valeur : null
}

/** Première entrée (n'importe où dans l'arbre) dont `code` vaut `code`. */
export function trouverParCode(arbre, code) {
  if (Array.isArray(arbre)) {
    for (const element of arbre) {
      const trouve = trouverParCode(element, code)
      if (trouve) return trouve
    }
  } else if (arbre && typeof arbre === 'object') {
    if (arbre.code === code) return arbre
    for (const valeur of Object.values(arbre)) {
      const trouve = trouverParCode(valeur, code)
      if (trouve) return trouve
    }
  }
  return null
}

/** Les couples `chemin=valeur` dont la clé correspond au motif (pour LIRE un réglage servi sans en connaître la forme). */
export function chercherCles(arbre, motif, chemin = '', sortie = []) {
  if (arbre && typeof arbre === 'object') {
    for (const [cle, valeur] of Object.entries(arbre)) {
      const ici = chemin ? `${chemin}.${cle}` : cle
      if (valeur !== null && typeof valeur === 'object') chercherCles(valeur, motif, ici, sortie)
      else if (motif.test(cle)) sortie.push(`${ici}=${valeur}`)
    }
  }
  return sortie
}

/** Octets d'une réponse GET (PDF, CSV) avec la session de la page. */
export async function octets(page, chemin) {
  let reponse = await page.request.get(`${BASE_API}${chemin}`)
  // ACAL2174 — 202 = préparation en cours : la même route est redemandée.
  for (let essai = 0; reponse.status() === 202 && essai < 100; essai += 1) {
    await new Promise((suite) => { setTimeout(suite, 3000) })
    reponse = await page.request.get(`${BASE_API}${chemin}`)
  }
  const corps = await reponse.body().catch(() => Buffer.alloc(0))
  return { statut: reponse.status(), type: reponse.headers()['content-type'] || '', corps }
}

/** Texte, nombre de pages et signature d'un PDF. `texte` vaut `null` si `pdftotext` n'est pas installé. */
export async function lirePdf(page, chemin) {
  const { statut, type, corps } = await octets(page, chemin)
  const signature = corps.subarray(0, 5).toString('latin1')
  let texte = null
  let pages = null
  if (statut === 200 && signature === '%PDF-') {
    const dossierTmp = mkdtempSync(join(tmpdir(), 'rejeu-pdf-'))
    try {
      const fichier = join(dossierTmp, 'doc.pdf')
      writeFileSync(fichier, corps)
      texte = execFileSync('pdftotext', ['-layout', fichier, '-'], { encoding: 'utf8', timeout: 30_000 })
      pages = Math.max(0, texte.split('\f').length - 1)
    } catch {
      texte = null
      pages = (corps.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length || null
    } finally {
      rmSync(dossierTmp, { recursive: true, force: true })
    }
  }
  return { statut, type, signature, taille: corps.length, texte, pages }
}

/** Texte brut d'une réponse GET (CSV). */
export async function lireTexte(page, chemin) {
  const { statut, type, corps } = await octets(page, chemin)
  return { statut, type, texte: corps.toString('utf8') }
}

/** Tout espace (insécable compris) devient une espace simple : pour comparer des nombres « 1 752 ». */
export function aplatir(texte) {
  return String(texte ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * État de la météo de la société tel que le résultat le SERT (lecture seule) : `meteo.mode`, fenêtre, années.
 * Rend `{ etat: 'pluriannuel'|'annee_type'|null, texte }`.
 */
export function etatServi(resultat) {
  const mode = resultat?.meteo?.mode ?? null
  const fenetre = resultat?.meteo?.fenetre_annees ?? null
  const annees = resultat?.production?.total?.annees_fenetre ?? resultat?.meteo?.annees ?? null
  let etat = null
  if (typeof mode === 'string' && mode) etat = /pluri/i.test(mode) ? 'pluriannuel' : 'annee_type'
  return { etat, texte: `météo servie : mode « ${mode} », fenêtre « ${fenetre} », années ${JSON.stringify(annees)}` }
}

/**
 * Verdict de « la société est bien dans l'état attendu » : lit `meteo` dans `resultat/` ET les réglages de société
 * servis (GET `/api/django/calepinage/parametres/`, jamais écrit). Compare à `ETAT_METEO`.
 */
export async function jugerEtatMeteo(api, resultat) {
  const servi = etatServi(resultat)
  const reglages = await api('/api/django/calepinage/parametres/')
  const cles = reglages.statut === 200 ? chercherCles(reglages.corps, /meteo|fenetre|pluri|annee/i).slice(0, 6) : []
  const lu = `${servi.texte} ; réglages société (GET) : ${cles.length ? cles.join(', ') : `non lus (statut ${reglages.statut})`}`
  const voulu = (process.env.ETAT_METEO || '').trim().toLowerCase()
  if (!['pluriannuel', 'annee_type'].includes(voulu)) {
    return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'variable ETAT_METEO absente ou inconnue (pluriannuel | annee_type)' }
  }
  if (!servi.etat) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'mode météo non servi (calepinage non simulé ?)' }
  return { verdict: servi.etat === voulu ? 'PASS' : 'FAIL', texte_lu: lu, note: `état attendu : ${voulu}` }
}
