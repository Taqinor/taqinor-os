// QJR533 (Groupe QJR5, D-QJR5-2) — UN seul geste « Réviser (nouvelle version) »
// pour la liste et le cockpit lead : avertit si un chantier est en cours, appelle
// le serveur, DIT ce qui se passe (toast) puis ouvre la V2 en Édition complète.
// Aucun masquage par rôle : le droit est porté par le serveur (IsResponsableOrAdmin).
import { createElement } from 'react'
import ventesApi from '../../api/ventesApi'
import { toast } from '../../ui'
import { chantierEnCours } from './devisStatuts'
import { demanderConfirmation } from '../../lib/demandeConfirmation'
import { relireCreationVersion } from '../calepinage/useVersion2AConfirmer'
import ChangementsVersion from './ChangementsVersion'

const MESSAGE_ECHEC = 'La révision a échoué — réessayez.'
// R5A-N1 — la requête est partie mais aucune réponse n'est revenue : le serveur a peut-être créé la version.
const MESSAGE_SANS_REPONSE = 'Le serveur n’a pas répondu et la révision n’apparaît pas encore : la nouvelle version a peut-être '
  + 'été créée, regardez la liste des devis avant de relancer.'

const MESSAGE_RELECTURE = 'Le serveur met du temps à répondre : la nouvelle version est peut-être déjà créée. '
  + 'Vérification en cours, ne relancez pas.'
// Aucune réponse du serveur lui-même : délai du navigateur, réseau coupé, ou passerelle qui a cessé d'attendre.
const CODES_SANS_REPONSE = ['ECONNABORTED', 'ETIMEDOUT', 'ERR_NETWORK']
const estSansReponse = (err) => (err?.response ? [502, 503, 504].includes(err.response.status)
  : CODES_SANS_REPONSE.includes(err?.code))

/** Lot 90 (B4) — la révision restée sans réponse a pu aboutir (244 s mesurées) : le devis révisé est RELU (toutes les 10 s,
    3 minutes au plus). Remplacé ⇒ la version qui le remplace, relue ; sinon `null`. */
async function relireVersionCreee(devis) {
  const lire = async (id) => {
    try { return (await ventesApi.getDevisById(id))?.data ?? null } catch { return null }
  }
  const relu = await relireCreationVersion(() => lire(devis.id), (d) => d?.superseded_by != null)
  if (!relu) return null
  return (await lire(relu.superseded_by)) ?? { id: relu.superseded_by, reference: relu.superseded_by_ref }
}

/** Les avis servis avec la version créée, en phrases ; `[]` quand le serveur n'en dit aucun. */
function avisDeLaRevision(revision) {
  const raisons = (Array.isArray(revision?.non_appliquees) ? revision.non_appliquees : []).map((n) => n?.raison)
  return [...new Set([...raisons, revision?.message_simulation].map((p) => String(p ?? '').trim()).filter(Boolean))]
}

/** `{changements, avis, total}` à montrer avant d'ouvrir la version ; `null` quand il n'y a rien à dire. */
function bilanDeLaRevision(revision) {
  // Lot 90 (B65) — mêmes quantité et prix des deux côtés : rien à lire, la ligne n'est pas listée.
  const changements = (Array.isArray(revision?.lignes_changees) ? revision.lignes_changees : [])
    .filter((l) => l.avant !== l.apres || l.prix_avant !== l.prix_apres)
  const avis = avisDeLaRevision(revision)
  const { total_ttc_avant: avant, total_ttc_apres: apres } = revision ?? {}
  const total = avant && apres ? { avant, apres } : null // C11 : servis ensemble, option recommandée
  return changements.length || avis.length || (total && avant !== apres) ? { changements, avis, total } : null
}

/** Les lignes changées et les avis (lignes gardées à vérifier, simulation à relancer), lus AVANT d'ouvrir la version ; faux quand la personne préfère rester où elle est. */
async function montrerLesChangements(nouveau) {
  const bilan = bilanDeLaRevision(nouveau?.revision)
  if (!bilan) return true
  return demanderConfirmation({
    title: `${nouveau.reference || 'La nouvelle version'} : ${bilan.changements.length || (bilan.total && bilan.total.avant !== bilan.total.apres) ? 'ce qui change dans le devis' : 'à vérifier'}`,
    description: createElement(ChangementsVersion, bilan),
    confirmLabel: 'Ouvrir la nouvelle version',
    cancelLabel: 'Rester ici',
    destructive: false,
    longue: true,
  })
}

/**
 * VNT80 — un refus serveur qui NOMME un autre devis (forme unique VNT24 :
 * `version_remplacee.successeur` ou `vente_active_existante.vente_active`,
 * `{id, reference}`) ⇒ `{code, conflit, successeur}` ; sinon `null`. Lit le
 * CORPS (son `code`), jamais le statut HTTP.
 */
export function conflitDevis(data) {
  if (!data || typeof data !== 'object') return null
  const cible = data.code === 'vente_active_existante' ? data.vente_active : data.successeur
  if (!cible || cible.id == null) return null
  return {
    code: data.code || '',
    conflit: (typeof data.detail === 'string' && data.detail) || MESSAGE_ECHEC,
    successeur: { id: cible.id, reference: cible.reference || `#${cible.id}` },
  }
}

/** Durée (ms) du message « version créée » : assez pour être lu, avec le lien (sonner : 4 s par défaut). */
export const DUREE_MESSAGE_VERSION_MS = 12000

/** Dit, en clair, que la nouvelle version existe et offre d'y aller. Le numéro n'est dit que si le serveur le donne. */
function annoncerVersionCreee(nouveau, navigate) {
  const ref = nouveau?.reference ? ` : ${nouveau.reference}` : ''
  const quelle = Number.isInteger(nouveau?.version) && nouveau.version > 1
    ? `La version ${nouveau.version} du devis` : 'La nouvelle version du devis'
  const options = { duration: DUREE_MESSAGE_VERSION_MS }
  if (nouveau?.id != null) {
    options.action = {
      label: nouveau.reference ? `Ouvrir ${nouveau.reference}` : 'Ouvrir la nouvelle version',
      onClick: () => navigate(`/ventes/devis/nouveau?edit=${nouveau.id}`),
    }
  }
  toast.success(`${quelle} est créée${ref}.`, options)
}

/** P95-04 — réviser un devis ACCEPTÉ se confirme : la question dit ce qui arrive au devis signé. Le numéro de la version
    créée n'est dit que si celui du devis est connu. */
export function questionReviserAccepte(devis) {
  const ref = devis?.reference ? ` ${devis.reference}` : ''
  const version = Number.isInteger(devis?.version) ? `une version ${devis.version + 1}` : 'une nouvelle version'
  return {
    title: `Réviser le devis accepté${ref} ?`,
    description: `Le devis accepté${ref} reste signé et consultable ; ${version} en brouillon est créée. `
      + 'Il reste la vente en vigueur tant que cette nouvelle version n’est pas acceptée à son tour.',
    confirmLabel: 'Créer la nouvelle version',
    cancelLabel: 'Annuler',
    destructive: false,
  }
}

/**
 * @param {object}   p
 * @param {object}   p.devis     ligne devis (id, reference, statut, version?, chantier?) ; `statut` « accepte » ⇒ confirmation
 * @param {Function} p.navigate  react-router navigate
 * @param {Function} [p.onApres] appelé après une révision réussie (rechargement)
 * @param {Function} [p.onRefus] R27-3 — reçoit la phrase d'un refus qui ne nomme aucun autre devis, pour
 *   la garder affichée dans la page (le toast passe)
 * @param {Function} [p.onConflit] VNT80 — reçoit `{conflit, successeur}` quand le
 *   serveur nomme un autre devis : l'appelant montre l'erreur sous la carte et
 *   propose « Ouvrir <ref> » (aucun toast alors)
 * @returns {Promise<object|null>} le devis V2 ; `{conflit, successeur}` sur un
 *   refus qui nomme un autre devis ; `{annule: true}` si la personne renonce ; null sur tout autre échec
 */
export async function reviserEtOuvrir({ devis, navigate, onApres, onConflit, onRefus, surLaConception = false }) {
  if (chantierEnCours(devis?.chantier)) {
    toast.warning(
      `Le chantier ${devis.chantier.reference} lié à ${devis.reference} est en cours — sa nomenclature est gelée.`,
    )
  }
  if (devis?.statut === 'accepte' && !(await demanderConfirmation(questionReviserAccepte(devis)))) return { annule: true }
  let nouveau
  // Lot 93 (P5) — UNE clé par geste : la même demande renvoyée rend la réponse perdue, jamais une seconde version.
  const cle = { idempotencyKey: globalThis.crypto?.randomUUID?.() }
  // T4-X5-011 — l'atelier compose la V2 sur la conception courante du lead (corps `sur_la_conception`).
  const reviser = () => ventesApi.reviserDevis(devis.id, surLaConception ? { sur_la_conception: true } : undefined, cle)
  try {
    nouveau = (await reviser())?.data
  } catch (err) {
    if (estSansReponse(err)) {
      const attente = toast.info?.(MESSAGE_RELECTURE, { duration: Infinity })
      nouveau = await relireVersionCreee(devis)
      // Lot 93 (P5) — la version relue ne dit pas ce qui a changé : la réponse perdue est redemandée, sinon la fenêtre
      // « ce qui change » ne s'ouvrait jamais après une révision lente.
      if (nouveau && cle.idempotencyKey) nouveau = (await reviser().catch(() => null))?.data ?? nouveau
      if (attente != null) toast.dismiss?.(attente)
    }
    const data = err?.response?.data
    const c = nouveau ? null : conflitDevis(data)
    if (c && onConflit) {
      onConflit({ conflit: c.conflit, successeur: c.successeur })
      return { conflit: c.conflit, successeur: c.successeur }
    }
    // R5A-N1 — un refus qui nomme la version déjà créée : le toast offre de l'OUVRIR (jamais un message sans issue).
    if (c) {
      toast.error(c.conflit, {
        action: { label: `Ouvrir ${c.successeur.reference}`, onClick: () => navigate(`/ventes/devis/nouveau?edit=${c.successeur.id}`) },
      })
      return { conflit: c.conflit, successeur: c.successeur }
    }
    const phrase = (typeof data?.detail === 'string' && data.detail) || (estSansReponse(err) || !err?.response ? MESSAGE_SANS_REPONSE : MESSAGE_ECHEC)
    if (!nouveau) {
      toast.error(phrase)
      onRefus?.(phrase)
      return null
    }
  }
  if (onApres) onApres(nouveau)
  // Lot 90 (B79) — la fenêtre « ce qui change » nomme déjà la version : l'avis passe APRÈS elle, il couvrait son total et ses boutons.
  const ouvrir = nouveau?.id != null && await montrerLesChangements(nouveau)
  annoncerVersionCreee(nouveau, navigate)
  if (ouvrir) navigate(`/ventes/devis/nouveau?edit=${nouveau.id}`)
  return nouveau
}
