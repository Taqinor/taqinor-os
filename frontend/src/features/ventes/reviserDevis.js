// QJR533 (Groupe QJR5, D-QJR5-2) — UN seul geste « Réviser (nouvelle version) »
// pour la liste et le cockpit lead : avertit si un chantier est en cours, appelle
// le serveur, DIT ce qui se passe (toast) puis ouvre la V2 en Édition complète.
// Aucun masquage par rôle : le droit est porté par le serveur (IsResponsableOrAdmin).
import ventesApi from '../../api/ventesApi'
import { toast } from '../../ui'
import { chantierEnCours } from './devisStatuts'
import { demanderConfirmation } from '../../lib/demandeConfirmation'

const MESSAGE_ECHEC = 'La révision a échoué — réessayez.'
// R5A-N1 — la requête est partie mais aucune réponse n'est revenue : le serveur a peut-être créé la version.
const MESSAGE_SANS_REPONSE = 'La révision a échoué — réessayez. Sans réponse du serveur : la nouvelle version a peut-être été créée, '
  + 'regardez la liste des devis avant de relancer.'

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

const MESSAGE_ETUDE_EN_COURS = 'Recalcul de l’étude en cours : ses chiffres peuvent encore changer.'

/** Révisions en cours, par devis : un second clic, d'où qu'il vienne, rejoint la première (une seule version créée). */
const revisionsEnCours = new Map()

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
  // Lot 69 — l'étude se recalcule en arrière-plan : dit seulement quand le serveur l'a vraiment mise en file.
  if (nouveau?.recalcul_en_cours === true) options.description = MESSAGE_ETUDE_EN_COURS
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
 * Lot 69 — un seul geste à la fois par devis : tant que la première demande n'a pas répondu, un second clic
 * reçoit SA réponse et n'appelle pas le serveur.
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
export function reviserEtOuvrir(p) {
  const cle = p.devis?.id
  if (revisionsEnCours.has(cle)) return revisionsEnCours.get(cle)
  const demande = reviser(p).finally(() => revisionsEnCours.delete(cle))
  revisionsEnCours.set(cle, demande)
  return demande
}

async function reviser({ devis, navigate, onApres, onConflit, onRefus, surLaConception = false }) {
  if (chantierEnCours(devis?.chantier)) {
    toast.warning(
      `Le chantier ${devis.chantier.reference} lié à ${devis.reference} est en cours — sa nomenclature est gelée.`,
    )
  }
  if (devis?.statut === 'accepte' && !(await demanderConfirmation(questionReviserAccepte(devis)))) return { annule: true }
  let nouveau
  // Visible même quand le menu qui portait le geste s'est refermé (liste des devis).
  const attente = toast.loading('Création de la nouvelle version…')
  try {
    // T4-X5-011 — l'atelier compose la V2 sur la conception courante du lead (corps `sur_la_conception`).
    const res = await (surLaConception ? ventesApi.reviserDevis(devis.id, { sur_la_conception: true })
      : ventesApi.reviserDevis(devis.id))
    nouveau = res?.data
  } catch (err) {
    const data = err?.response?.data
    const c = conflitDevis(data)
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
    const phrase = (typeof data?.detail === 'string' && data.detail) || (err?.response ? MESSAGE_ECHEC : MESSAGE_SANS_REPONSE)
    toast.error(phrase)
    onRefus?.(phrase)
    return null
  } finally {
    toast.dismiss(attente)
  }
  if (onApres) onApres(nouveau)
  annoncerVersionCreee(nouveau, navigate)
  if (nouveau?.id != null) navigate(`/ventes/devis/nouveau?edit=${nouveau.id}`)
  return nouveau
}
