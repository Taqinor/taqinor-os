/* ============================================================================
   TCH44/TCH46 — Formats de texte de l'app Tâches : jours, heures, durées, accords.
   JUMEAU de `apps/taches/moteur/gabarits.py` (TCH30) : mêmes règles, mêmes sorties,
   testées sur les mêmes dates (`textes.test.js`). Source : docs/taches/reference/textes.md
   « Conventions d'écriture ». Fonctions PURES : aucune horloge cachée — le jour courant
   est toujours un argument (ISO `AAAA-MM-JJ`), défaut = le jour de Casablanca.

   Jours : « aujourd'hui », « demain », sinon « jeu. 19 » dans les 13 jours, « mar. 1 déc. »
   au-delà, « 12/11/2027 » hors de l'année, et au passé « jeu. 12 nov. » (UNE forme de date à l'écran).
   Heures : « 10:00 » sur une puce ou une ligne ; « 10 h », « 10 h 30 » dans une phrase lue.
   Durées : « 45 min », « 1 h », « 3 h 10 ». Accord : 0 et 1 au singulier, ≥ 2 au pluriel.
   ========================================================================== */

import { heureMaroc } from '../../../lib/dateLocale.js'
import { maintenant } from './horloge.js'
import { useEffect, useState } from 'react'

export const ABR_JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
export const ABR_MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre',
  'novembre', 'décembre']

const deux = (n) => String(n).padStart(2, '0')

const JOUR_MAROC = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' })

/** Le jour de Casablanca, en ISO `AAAA-MM-JJ`, quel que soit le fuseau de l'appareil (textes.md §6). */
export function aujourdhuiIso(date = maintenant()) {
  return JOUR_MAROC.format(date)
}

const HORLOGE_MAROC = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

/** Le jour courant d'un écran resté ouvert (ATCH13) : relu au premier plan et au minuit suivant de Casablanca. */
export function useJourCourant() {
  const [jour, setJour] = useState(() => aujourdhuiIso())
  useEffect(() => {
    let minuteur
    const relire = () => {
      setJour(aujourdhuiIso())
      const [h, m, s] = HORLOGE_MAROC.format(maintenant()).split(':').map(Number)
      clearTimeout(minuteur)
      minuteur = setTimeout(relire, (86401 - (h * 3600 + m * 60 + s)) * 1000)
    }
    const auPremierPlan = () => { if (document.visibilityState === 'visible') relire() }
    relire()
    document.addEventListener('visibilitychange', auPremierPlan)
    return () => { clearTimeout(minuteur); document.removeEventListener('visibilitychange', auPremierPlan) }
  }, [])
  return jour
}

function composants(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m) return null
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const utc = Date.UTC(annee, mois - 1, jour)
  return { annee, mois, jour, utc, joursem: new Date(utc).getUTCDay() }
}

/** Écart en jours entiers entre deux dates ISO (positif = `iso` est après `reference`). */
export function ecartJours(iso, reference = aujourdhuiIso()) {
  const a = composants(iso)
  const b = composants(reference)
  if (!a || !b) return null
  return Math.round((a.utc - b.utc) / 86400000)
}

/** « aujourd'hui » · « demain » · « jeu. 19 » · « mar. 1 déc. » · « 12/11/2027 » · passé « jeu. 12 nov. ». */
export function jourCourt(iso, aujourdhui = aujourdhuiIso()) {
  const c = composants(iso)
  const ref = composants(aujourdhui)
  const ecart = ecartJours(iso, aujourdhui)
  if (!c || !ref || ecart === null) return ''
  if (ecart === 0) return "aujourd'hui"
  if (ecart === 1) return 'demain'
  // à plus de six mois, l'année se dit aussi : « 28/12 » écrit début janvier part presque un an plus loin
  // (à treize jours au plus du changement d'année, elle encombre : « jeu. 31 déc. », pas « 31/12/2026 »)
  if ((c.annee !== ref.annee && Math.abs(ecart) > 13) || ecart > 183) return `${deux(c.jour)}/${deux(c.mois)}/${c.annee}`
  if (ecart > 0 && ecart <= 13) return `${ABR_JOURS[c.joursem]} ${c.jour}`
  return `${ABR_JOURS[c.joursem]} ${c.jour} ${ABR_MOIS[c.mois - 1]}`
}

/** « jeu. 19 » sans « aujourd'hui » ni « demain » : pour « Reporter à lun. 23 », « → lun. 23 ». */
export function jourNomme(iso, aujourdhui = aujourdhuiIso()) {
  const c = composants(iso)
  if (!c) return ''
  const ecart = ecartJours(iso, aujourdhui)
  if (ecart !== null && ecart >= 0 && ecart <= 13) {
    return `${ABR_JOURS[c.joursem]} ${c.jour}`
  }
  return jourCourt(iso, aujourdhui)
}

/** « Sam. 9 janv. · jour non travaillé » : la date reste dite un jour chômé (C25). */
export function jourChome(iso) {
  const c = composants(iso)
  if (!c) return 'Jour non travaillé'
  const texte = `${ABR_JOURS[c.joursem]} ${c.jour} ${ABR_MOIS[c.mois - 1]} · jour non travaillé`
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

/** « Vendredi 20 novembre » : le jour au-dessus du titre d'Aujourd'hui. */
export function jourLong(iso = aujourdhuiIso()) {
  const c = composants(iso)
  if (!c) return ''
  const texte = `${JOURS[c.joursem]} ${c.jour} ${MOIS[c.mois - 1]}`
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

/** « 10:00 » (secondes retirées) ; vide si l'heure est absente. */
export function heure(valeur) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(valeur ?? ''))
  return m ? `${deux(m[1])}:${m[2]}` : ''
}

/**
 * « 10:42 » du bandeau de conflit (textes.md §2.2) : l'heure de la version de l'autre appareil, lue dans la réponse
 * 409 (`actuel.updated_at`, ISO servi à l'heure du Maroc) — jamais l'horloge du navigateur ; '' si absente.
 */
export function heureDuConflit(actuel) {
  return heure(String(actuel?.updated_at ?? '').slice(11, 16))
}

/** « 10 h » · « 10 h 30 » : l'heure dans une phrase lue ou dite. */
export function heureDite(valeur) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(valeur ?? ''))
  if (!m) return ''
  const h = Number(m[1])
  return m[2] === '00' ? `${h} h` : `${h} h ${m[2]}`
}

/** « 45 min » · « 1 h » · « 3 h 10 » ; vide pour 0, null ou négatif. */
export function duree(minutes) {
  const n = Math.round(Number(minutes))
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 60) return `${n} min`
  const h = Math.floor(n / 60)
  const reste = n % 60
  return reste === 0 ? `${h} h` : `${h} h ${reste}`
}

/** « 1 faite » · « 0 tâche » · « 3 tâches » : 0 et 1 au singulier. */
export function accord(n, singulier, pluriel = `${singulier}s`) {
  return `${n} ${Math.abs(n) >= 2 ? pluriel : singulier}`
}

/**
 * La puce d'échéance d'une ligne : `{ texte, ton }`, `ton` ∈ `alerte` (aujourd'hui ou dépassée,
 * seul usage du rouge avec le destructif) · `fort` (échéance proche : `--foreground` 500, sans teinte).
 */
export function echeanceTexte(echeance, aujourdhui = aujourdhuiIso()) {
  const ecart = ecartJours(echeance, aujourdhui)
  if (ecart === null) return null
  if (ecart === 0) return { texte: "échéance aujourd'hui", ton: 'alerte' }
  if (ecart < 0) {
    const c = composants(echeance)
    return { texte: `échéance dépassée le ${deux(c.jour)}/${deux(c.mois)}`, ton: 'alerte' }
  }
  return { texte: `échéance ${jourCourt(echeance, aujourdhui)}`, ton: 'fort' }
}

/** Une obligation de l'ERP prévue un jour passé et pas finie : jamais « Toute la journée » d'aujourd'hui. */
export function texteRetard(iso) {
  const c = composants(iso)
  return c ? `en retard, prévue le ${deux(c.jour)}/${deux(c.mois)}` : 'en retard'
}

/** Ce que dit l'écran d'un lien ERP qui n'est plus lisible (textes.md « Lien ERP ») : jamais un libellé ni une adresse. */
export const ETATS_LIEN = {
  archive: 'Élément archivé', introuvable: 'Élément introuvable ou hors de ta portée', inaccessible: 'Hors de ta portée', efface: 'Lead effacé',
}

/** Les familles de suggestions de l'ERP et leur phrase (textes.md « L'ERP me suggère »), dans l'ordre du serveur. */
export const FAMILLES_SUGGESTIONS = [
  ['devis_accepte', 'Devis accepté : préparer le chantier'],
  ['chantier_receptionne', 'Chantier réceptionné : demander un avis'],
  ['chantier_annule', 'Chantier annulé : comprendre pourquoi'],
  ['visite_validee', 'Visite validée : préparer le devis'],
]

const minutesDe = (r) => Date.parse(`${r.jour}T${String(r.heure).slice(0, 5)}:00Z`) / 60000

/** TT-71 — les rappels en attente, groupés dans l'ordre : `{ premier, suite }`. La suite à +10 puis
 *  +20 min (même ancre) est ce qui fait insister le premier (services/rappels.py). */
export function grouperRappels(rappels) {
  const poses = (rappels ?? []).filter((r) => r.statut === 'en_attente')
    .sort((a, b) => minutesDe(a) - minutesDe(b))
  const pris = new Set()
  const groupes = []
  for (const premier of poses) {
    if (pris.has(premier)) continue
    pris.add(premier)
    const suite = []
    for (const rang of [1, 2]) {
      const suivant = poses.find((r) => !pris.has(r) && (r.ancre ?? '') === (premier.ancre ?? '')
        && minutesDe(r) === minutesDe(premier) + 10 * rang)
      if (!suivant) break
      pris.add(suivant)
      suite.push(suivant)
    }
    groupes.push({ premier, suite })
  }
  return groupes
}

/** F5 — le prochain rappel en attente, pour la ligne « Plus » : « Rappel 14:15 », « Rappel ven. 20 08:00 » (+n). */
export function phraseRappel(rappels, aujourdhui) {
  const poses = grouperRappels(rappels)
  if (!poses.length) return ''
  const r = poses[0].premier
  const jour = r.jour === aujourdhui ? '' : `${jourCourt(r.jour, aujourdhui)} `
  return `Rappel ${jour}${heure(r.heure)}${poses.length > 1 ? ` (+${poses.length - 1})` : ''}`
}

/** F9 — « Abandonnée le jeu. 12 nov. » ; sans date servie : « Abandonnée ». */
export function phraseAbandon(annuleLe, aujourdhui) {
  const jour = annuleLe ? jourCourt(annuleLe.slice(0, 10), aujourdhui) : ''
  if (!jour) return 'Abandonnée'
  return jour === "aujourd'hui" ? `Abandonnée ${jour}` : `Abandonnée le ${jour}`
}

/** TT-74 — pourquoi l'ERP a fermé la tâche (`RaisonClotureErp`) ; '' quand ce n'est pas lui. */
const RAISONS_ERP = {
  devis_accepte: 'devis accepté', devis_refuse: 'devis refusé', devis_expire: 'devis expiré', chantier_annule: 'chantier annulé',
  acceptation_annulee: 'acceptation du devis annulée', chantier_receptionne: 'chantier réceptionné',
}
export const phraseCloseParErp = (raison) => (RAISONS_ERP[raison] ? `Close par l'ERP : ${RAISONS_ERP[raison]}` : '')

/** Le corps de `planifier/` : sans clé `heure_debut`, le serveur garde l'heure ; `null` l'efface. */
export const corpsQuand = (quand) => ({ jour_prevu: null, moment: '', quelque_jour: false, ...quand })

/** L'heure qui suit la tâche sur un autre jour (même règle que le serveur) : déjà passée aujourd'hui, elle part. */
export function heureSurJour(heure, jour, ancienJour, aujourdhui) {
  if (!heure || !jour) return null
  const passee = jour !== ancienJour && jour === aujourdhui && heure.slice(0, 5) <= heureMaroc(maintenant())
  return passee ? null : heure
}

/** Le « Quand » à AFFICHER pour ce corps (l'affichage optimiste). */
export function quandAffiche(corps, item, aujourdhui) {
  if ('heure_debut' in corps) return corps
  const jour = corps.quelque_jour ? null : corps.jour_prevu
  return { ...corps, heure_debut: heureSurJour(item.heure_debut, jour, item.jour_prevu, aujourdhui) }
}

/** TT-82 — ce que le partage du téléphone apporte (`share_target`, vite.config.js) : `{titre, note}` coupés à 280 et
 *  2 000, ou `null`. Sans titre, la première ligne du texte (sinon l'adresse) en tient lieu. */
export function lirePartage(params) {
  const [titreRecu, texte, adresse] = ['partage_titre', 'partage_texte', 'partage_adresse']
    .map((cle) => (params.get(cle) ?? '').trim())
  const titre = (titreRecu || texte.split('\n')[0] || adresse).replace(/\s+/g, ' ').slice(0, 280).trim()
  const note = [texte === titre ? '' : texte, texte.includes(adresse) || adresse === titre ? '' : adresse]
    .filter(Boolean).join('\n').slice(0, 2000)
  return titre ? { titre, note } : null
}
