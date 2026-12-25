import { refusServeur as refusCommun } from './commun/refusServeur'
import { sansCleInterne } from './commun/PretAEnvoyer.helpers'
/* ============================================================================
   Lot 2 critique #23 / #29 — LE décodeur des refus du pont devis, partagé par
   « Générer / Resynchroniser le devis » (`BoutonDevis`) et l'enregistrement
   de la conception sur la route devis (`ToitureDesign`, resynchro du devis
   lié). Une seule lecture des refus serveur : jamais deux règles pour un même
   comportement. Rien n'est reformulé : on choisit seulement QUEL message
   montrer et on nomme le champ.
   ========================================================================== */

/** Les champs que le pont devis peut nommer, en français lisible. */
export const LIBELLE_CHAMP = {
  roof_layout: 'Conception de toiture',
  composition: 'Composition',
  client: 'Rattachement client',
  calepinage: 'Calepinage',
  devis: 'Devis',
  taux_tva: 'Taux de TVA',
  remise_globale: 'Remise globale',
  detail: 'Devis',
  electrique: 'Verdict électrique',
  derogation_electrique: 'Dérogation électrique',
  // Lot 2 critique #32 — les portes ACAL116 nomment ces deux champs.
  approbation: 'Approbation',
  feu_vert: 'Feu vert bureau d’études',
}

/** ACAL935 — le titre d'un refus, avec les mots de l'ÉCRAN. Les clés pointées du serveur (`poseSurfaces.0.moduleWc`,
 *  `zones.2.geometry.moduleId`) nomment un champ du dossier par son rang : on dit « Surface de pose 1 · Module —
 *  puissance (Wc) », jamais la clé. Une clé inconnue n'est jamais montrée telle quelle (un nom de code n'est pas
 *  une consigne) : « Point à corriger » ; la phrase du serveur, elle, dit quoi faire et où. */
export function libelleChamp(champ) {
  if (LIBELLE_CHAMP[champ]) return LIBELLE_CHAMP[champ]
  const surface = /^poseSurfaces\.(\d+)\.moduleWc$/.exec(champ || '')
  if (surface) return `Surface de pose ${Number(surface[1]) + 1} · Module — puissance (Wc)`
  const pan = /^zones\.(\d+)\.geometry\.moduleId$/.exec(champ || '')
  if (pan) return `Pan ${Number(pan[1]) + 1} · Module`
  if (champ === 'poseSurfaces') return 'Surfaces de pose'
  return 'Point à corriger'
}

/* ACAL171 (D-ACAL-9) — dérogation « Passer outre » : offerte SEULEMENT à un
   porteur de `calepinage_approuver` (le serveur répond 403 sinon). */
export const MESSAGE_DEROGATION_RESERVEE = 'Dérogation réservée aux approbateurs'
export const MESSAGE_MOTIF_OBLIGATOIRE = 'Saisissez le motif de la dérogation.'

/** Le refus ÉLECTRIQUE, 409 (contrat `calepinage_publication_electrique.json`),
 *  ou `null`. Le 422 reste lu : un onglet ouvert avant le déploiement. */
export function bloquageElectrique(erreur) {
  const data = erreur?.response?.data
  const electrique = data?.electrique
  const statut = erreur?.response?.status
  if ((statut !== 409 && statut !== 422) || !electrique
    || electrique.verdict !== 'bloquant') return null
  return {
    detail: typeof data.detail === 'string' ? data.detail : '',
    bloquants: Array.isArray(electrique.bloquants) ? electrique.bloquants : [],
    derogationPossible: !!electrique.derogation_possible,
  }
}

/** T4-X5-007 — le libellé d'un bloquant, sans la clé interne finale (« … (terre.justification_continuite) ») :
    le MÊME nettoyage que les points de « Prêt à envoyer ? » (`sansCleInterne`), jamais une clé à l'écran. */
export function texteBloquant(b) {
  if (typeof b === 'string') return sansCleInterne(b)
  return sansCleInterne(String(b?.libelle || b?.code || ''))
}

/**
 * Le refus SERVEUR, décomposé en `{champ, message}`. Rien n'est reformulé :
 * on choisit seulement QUEL message montrer quand le serveur en donne
 * plusieurs, et on nomme le champ fautif.
 */
/* R42-13 — une réponse 5xx ou NON JSON (page d'erreur HTML du serveur, corps brut) n'est jamais montrée telle quelle :
   `serveur: true` et une phrase ; l'écran qui fait le geste peut nommer ce qui a échoué (« Générer le devis »). */
export const MESSAGE_SERVEUR_EN_ERREUR = 'Le serveur a rencontré une erreur. Réessayez dans un instant.'
export function estErreurServeur(erreur) {
  const statut = erreur?.response?.status
  return (typeof statut === 'number' && statut >= 500) || typeof erreur?.response?.data === 'string'
}

export function refusServeur(erreur) {
  if (estErreurServeur(erreur)) return { champ: 'detail', message: MESSAGE_SERVEUR_EN_ERREUR, serveur: true }
  const data = erreur?.response?.data
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string' && data.detail.trim()) {
      return { champ: 'detail', message: data.detail.trim() }
    }
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      return { champ: 'composition', message: String(data.errors[0]) }
    }
    // ACAL279 — LE décodeur commun : l'enveloppe `error` n'est jamais un champ.
    const { message, champs } = refusCommun(erreur)
    const champ = Object.keys(champs)[0]
    if (champ) return { champ, message: champs[champ] }
    if (message) return { champ: 'detail', message }
  }
  return {
    champ: 'detail',
    message: 'Le serveur n’a pas répondu. Réessayez dans un instant.',
  }
}

export const MOTIF_SANS_PANNEAU = 'Aucun panneau posé : posez des panneaux à l’étape « Panneaux », puis générez le devis.'

/** La SEULE règle « le devis serait refusé, à dire avant le clic », lue de l'agrégat de détail par le bouton du pied ET par
    celui du bandeau : le motif servi (`devis_refus_connu`), sinon aucune surface posée à chiffrer (`surfaces_chiffrables`
    servi vide, et aucun compte de panneaux). Clé absente : rien n'est deviné. */
export function refusConnuDuDetail(detail) {
  if (detail?.devis_refus_connu) return detail.devis_refus_connu
  const sansPose = Array.isArray(detail?.surfaces_chiffrables) && detail.surfaces_chiffrables.length === 0
    && !(Number(detail.layout_nb_panneaux) > 0)
  return sansPose ? MOTIF_SANS_PANNEAU : null
}
