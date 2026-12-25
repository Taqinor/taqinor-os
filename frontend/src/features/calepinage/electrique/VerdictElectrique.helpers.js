// ENF22 — helpers extraits de VerdictElectrique.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import LIBELLES_CODES from './libellesCodesVerdict.json'
import { estDelaiDepasse } from '../delaiReseau'
import { refusParChamp } from './entreeElectrique'
import { ROLES } from './MaterielElectrique.helpers'
import { CHAMPS, EXIGENCE } from './SaisiesElectriques.helpers'

/** ACAL879 — UN seul mot pour le statut « omis », lu par les deux écrans
 *  (Verdict électrique et Raccordement). */
export const LIBELLE_OMIS = 'Non calculé'

/**
 * Les statuts publiés par `verdict_publiable`, chacun avec SON apparence.
 *
 * `refuse` dit si le statut empêche de publier — c'est la règle du serveur
 * (`verdict_publiable` : zéro bloquant ET zéro `sans_source`), recopiée ici
 * pour EXPLIQUER le booléen, jamais pour le recalculer.
 */
export const STATUTS = {
  bloquant: { libelle: 'Bloquant', ton: 'danger', refuse: true },
  sans_source: { libelle: 'Sans provenance', ton: 'outline', refuse: true },
  alerte: { libelle: 'À surveiller', ton: 'warning', refuse: false },
  non_verifiable: { libelle: LIBELLE_OMIS, ton: 'info', refuse: false },
  omis: { libelle: LIBELLE_OMIS, ton: 'neutral', refuse: false },
  ok: { libelle: 'Conforme', ton: 'success', refuse: false },
}

/** Le libellé d'un statut — un statut inconnu est NOMMÉ, jamais tu. */
export function libelleStatut(statut) {
  return STATUTS[statut]?.libelle ?? `statut « ${statut} »`
}

/**
 * Le ton du badge. Un statut INCONNU ne prend jamais le ton de `ok` : une
 * valeur que cet écran ne comprend pas ne peut pas se lire comme un succès.
 */
export function tonStatut(statut) {
  return STATUTS[statut]?.ton ?? 'primary'
}

/**
 * R3-09 — l'intitulé de métier d'un code de motif. La table est le JSON voisin
 * (lu AUSSI par le test serveur, qui échoue si le serveur prononce un code
 * absent de la table). Un code inconnu ne s'affiche jamais brut : repli
 * lisible, la phrase du serveur en dessous dit le détail.
 */
export const LIBELLE_CODE_INCONNU = 'Autre contrôle électrique'

export function libelleCode(code) {
  return LIBELLES_CODES[code] ?? LIBELLE_CODE_INCONNU
}

/** Vrai pour un statut d'ABSTENTION : le contrôle n'a pas eu lieu, rien à sourcer. */
export function statutAbstention(statut) {
  return statut === 'non_verifiable' || statut === 'omis'
}

/** Vrai quand CE statut est l'un des deux que le serveur juge refusants. */
export function statutRefuse(statut) {
  return STATUTS[statut]?.refuse === true
}

/**
 * Les domaines, dans l'ordre de lecture, et l'onglet qui en RÉPOND.
 *
 * Les codes sont ceux que produisent les producteurs du verdict :
 * `core/electrique/chaines.py` (`CH_*`), `services/norme.py`,
 * `services/raccordement.py` (`CODE_*`, en minuscules),
 * `services/troncons.py` (`CODE_VERDICT`), `services/terre.py` et la garde de
 * fiche de `services/electrique.py`. Un code inconnu tombe dans `autre` avec
 * son libellé intact : il est AFFICHÉ, jamais avalé.
 */
export const DOMAINES = [
  {
    cle: 'fiches',
    libelle: 'Fiches équipements',
    onglet: 'fiches',
    codes: ['FICHE_INCOMPLETE'],
    prefixes: [],
  },
  {
    cle: 'chaines',
    libelle: 'Chaînes et entrées MPPT',
    onglet: 'affectation',
    // R52 reprise — le refus de l'affectation IMPOSÉE (`electrique.py::CODE_AFFECTATION`) se règle dans
    // cet onglet, comme les règles de chaîne : il n'est plus rangé dans « Autres contrôles ».
    codes: ['AFFECTATION_REFUSEE'],
    prefixes: ['CH_'],
  },
  {
    cle: 'norme',
    // Réglage SOCIÉTÉ : l'atelier d'un calepinage n'en répond pas, donc
    // aucun bouton — mieux vaut pas de bouton qu'un bouton qui ment.
    libelle: 'Norme électrique',
    onglet: null,
    codes: ['NORME_NON_APPLICABLE'],
    prefixes: [],
  },
  {
    cle: 'raccordement',
    libelle: 'Raccordement réseau',
    onglet: 'raccordement',
    codes: ['RACCORDEMENT_REFUSE', 'puissance_souscrite', 'regime_phases',
      'tension_nominale', 'elevation_tension', 'desequilibre_phases'],
    prefixes: [],
  },
  {
    cle: 'troncons',
    libelle: 'Cheminement et câbles',
    onglet: 'cheminement-cables',
    codes: ['TRONCON_NON_CALCULABLE', 'chute_cumulee_dc', 'chute_cumulee_ac'],
    prefixes: [],
  },
  {
    cle: 'terre',
    // La terre est le troisième côté des tronçons (`LIBELLES_COTE` de
    // `CheminementCables.jsx`) : c'est là qu'elle se lit.
    libelle: 'Mise à la terre',
    onglet: 'cheminement-cables',
    codes: [],
    prefixes: ['TERRE_'],
  },
]

/** Le fourre-tout NOMMÉ des codes que cet écran ne connaît pas encore. */
export const DOMAINE_AUTRE = {
  cle: 'autre',
  libelle: 'Autres contrôles',
  onglet: null,
  codes: [],
  prefixes: [],
}

/** Le domaine d'un code — `DOMAINE_AUTRE` quand aucun ne le revendique. */
export function domaineDuMotif(code) {
  const nom = String(code ?? '')
  for (const domaine of DOMAINES) {
    if (domaine.codes.includes(nom)) return domaine
    if (domaine.prefixes.some((prefixe) => nom.startsWith(prefixe))) {
      return domaine
    }
  }
  return DOMAINE_AUTRE
}

/**
 * Les motifs rangés par domaine : `[{domaine, motifs}]`, dans l'ordre de
 * `DOMAINES` puis `autre`. Un domaine sans motif n'est pas rendu — une section
 * vide se lirait comme « tout va bien ici », ce que personne n'a dit.
 */
export function grouperMotifs(motifs) {
  const liste = Array.isArray(motifs) ? motifs : []
  const groupes = []
  for (const domaine of [...DOMAINES, DOMAINE_AUTRE]) {
    const siens = liste.filter(
      (motif) => domaineDuMotif(motif?.code).cle === domaine.cle)
    if (siens.length > 0) groupes.push({ domaine, motifs: siens })
  }
  return groupes
}

/** Les motifs qui EMPÊCHENT de publier — bloquants et valeurs sans source. */
export function motifsRefusants(motifs) {
  const liste = Array.isArray(motifs) ? motifs : []
  return liste.filter((motif) => statutRefuse(motif?.statut))
}

/* ELEC-EXPERT — POURQUOI le verdict n'a pas pu être lu, et le geste qui le lève. */

const NON_LU = 'Le verdict électrique n’a pas pu être lu : '

/** L'écran (et le champ, quand il a un id dans la page) qui corrige le champ refusé par le serveur ; `null` quand aucun
    écran ne le porte (on ne promet pas un geste qui n'existe pas). */
export function cibleDuRefus(cle) {
  const role = ROLES.find((r) => r.champ === cle)
  if (role) return { onglet: 'materiel-electrique', champ: `acal149-champ-${cle}` }
  const terre = /^terre\.([^.]+)$/.exec(cle)
  if (terre) return { onglet: 'decisions-electriques', champ: `acal154-champ-${terre[1]}` }
  if (/^(protections|terre|polystring)(\.|$)/.test(cle)) return { onglet: 'decisions-electriques' }
  const saisie = CHAMPS.find((c) => c.cle === cle)
  if (/^cheminement(\.|$)/.test(cle) || saisie?.dans === 'cheminement') return { onglet: 'cheminement-cables' }
  if (saisie) return { onglet: 'saisies-electriques', champ: `acal153-champ-${cle}` }
  const [tete, queue] = cle.split('.')
  if (tete === 'transformateur' || (tete === 'exigence_marche' && (!queue || EXIGENCE.some((c) => c.cle === queue)))) {
    return { onglet: 'saisies-electriques' }
  }
  return null
}

/** `{ lignes: [{ texte, cible }], relire }` depuis l'erreur de la lecture : les phrases SERVIES quand le serveur refuse
    (4xx), sinon ce qui a empêché de lire ; `relire` quand le même appel peut aboutir sans rien corriger. */
export function raisonIndisponible(erreur) {
  const statut = erreur?.response?.status
  const seule = (suite) => ({ lignes: [{ texte: `${NON_LU}${suite}`, cible: null }], relire: true })
  if (!statut) {
    return seule(estDelaiDepasse(erreur)
      ? 'le serveur n’a pas répondu dans le délai ; réessayez dans un instant.'
      : 'vérifiez la connexion puis réessayez.')
  }
  if (statut >= 500) return seule('le serveur a rencontré une erreur ; réessayez dans un instant.')
  const lignes = Object.entries(refusParChamp(erreur.response.data))
    .map(([cle, texte]) => ({ texte, cible: cibleDuRefus(cle) }))
  return lignes.length ? { lignes, relire: false } : seule('le serveur a refusé la lecture sans en donner la raison.')
}
