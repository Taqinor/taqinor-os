/* ACAL149/153/154 — ce que les trois onglets « entrée électrique » (Matériel,
   Saisies, Décisions) partagent : la forme d'un refus du serveur et les
   conversions de saisie. Aucune règle métier ici : le serveur est la seule
   autorité (`GET`/`POST calepinages/<pk>/entree-electrique/`, contrat
   `calepinage_entree_electrique.json`). */
import { texteOnduleurs } from '../atelier/coque/projet'
import { refusServeur } from '../commun/refusServeur'

/**
 * Les refus 400 du serveur, `{champ: message | [message]}`, rangés `{champ: texte}`. Le
 * message est celui du serveur MOT POUR MOT ; une clé à chemin pointé
 * (`transformateur.perte_a_vide_kw`) est conservée telle quelle pour s'afficher SOUS sa ligne.
 */
export function refusParChamp(donnees) {
  const { champs } = refusServeur({ response: { data: donnees } })
  const detail = typeof donnees?.detail === 'string' ? donnees.detail.trim() : ''
  return detail ? { ...champs, detail } : champs
}

/** Copie profonde d'une entrée JSON (aucun alias entre l'état de l'écran et la réponse). */
export function copieEntree(valeur) {
  return valeur == null ? valeur : JSON.parse(JSON.stringify(valeur))
}

/** Une saisie numérique → corps posté : un champ vidé vaut `null`, jamais `0` ni `''`. */
export function nombreOuNull(texte) {
  if (texte === null || texte === undefined) return null
  const brut = String(texte).trim().replace(',', '.')
  if (brut === '') return null
  const n = Number(brut)
  return Number.isFinite(n) ? n : null
}

/** Une saisie texte → corps posté : vide ⇒ `null`. */
export function texteOuNull(texte) {
  if (texte === null || texte === undefined) return null
  const brut = String(texte).trim()
  return brut === '' ? null : brut
}

/** Le corps d'un retrait : sans `produit` ni `packs` ; `null` quand plus rien d'autre n'est saisi. */
export function corpsSansBatterie(stockee) {
  const { produit: _produit, packs: _packs, ...reste } = stockee ?? {}
  const vide = (valeur) => valeur === null || valeur === undefined || valeur === ''
    || (Array.isArray(valeur) && valeur.length === 0)
  return Object.values(reste).every(vide) ? null : { ...reste, produit: null }
}

/* Lot 25 (D6, R86 1944_c_apres_pose) — l'en-tête dit « 1 onduleur 5 kW » (résultat servi : l'onduleur que le CALCUL compte,
   `electrique.onduleurs`) pendant que la carte dit « Onduleur à désigner » (le MODÈLE désigné : `entree-electrique/`, ou la
   configuration retenue). Ce sont deux choses : tant qu'aucun modèle n'est désigné, la carte nomme ce que le calcul compte au
   lieu de se taire, avec les mêmes chiffres que l'en-tête (`texteOnduleurs`). Rien de servi : aucune ligne. */
const modelesDuCalcul = (onduleurs) => [...new Set((Array.isArray(onduleurs) ? onduleurs : [])
  .filter((o) => Number(o?.nombre) > 0 && Number(o?.taille_kw) > 0)
  .map((o) => (typeof o.reference === 'string' ? o.reference.trim() : ''))
  .filter(Boolean))]

/** Lot 90 — le modèle que le résultat servi compte (celui de l'en-tête, des Résultats et du schéma), ou `null` : aucun, ou
    plusieurs modèles différents. */
export function modeleDuResultat(resultat) {
  const references = modelesDuCalcul(resultat?.electrique?.onduleurs)
  return references.length === 1 ? references[0] : null
}

/** Lot 90 (B40) — le nom de l'onduleur que le jugement servi concerne quand ce n'est PAS `choisi` (celui que la carte nomme) : la
    configuration retenue (comparée par son produit), sinon l'unique modèle du résultat (sa `reference` est la `designation` de
    l'entrée, même source serveur) ; `null` quand c'est le même, ou quand rien de servi ne permet de le dire. */
export function modeleJugeAutre(choisi, retenue, resultat) {
  if (choisi?.produit_id == null) return null
  if (retenue?.produit_id != null && String(retenue.produit_id) !== String(choisi.produit_id)) return retenue.libelle || 'un autre onduleur'
  const juge = modeleDuResultat(resultat)
  const nom = typeof choisi.designation === 'string' ? choisi.designation.trim() : ''
  return retenue?.produit_id == null && juge && nom && juge !== nom ? juge : null
}

/** Lot 90 — pourquoi l'onduleur du devis lié (ou de la conception du lead) n'est pas proposé ici : la phrase SERVIE par le
    résultat (`services/devis_apercu.py`, `services/equipements.py` : « … non proposé : le devis porte 8 panneaux, la pose en
    compte 12 »), sinon le seul fait servi (le devis porte un onduleur, le calcul n'en retient aucun) ; `null` sans rien à dire. */
export function raisonOnduleurNonPropose(resultat, devisRetenu) {
  const servie = (resultat?.avertissements ?? []).find((m) => typeof m === 'string'
    && /^onduleur (du devis lié|de la conception du lead)\s.* non proposé/i.test(m))
  if (servie) return `${servie.charAt(0).toUpperCase()}${servie.slice(1)}${/[.!?]$/.test(servie) ? '' : '.'}`
  const nom = devisRetenu?.onduleur?.designation
  return nom ? `Onduleur du devis lié (« ${nom} ») non retenu par le calcul : choisissez-le ici pour le garder.` : null
}

export function ligneCalculSansModele(resultat) {
  // Même lecture et même tournure que l'en-tête : `atelier/coque/projet.js::texteOnduleurs` (une seule définition).
  const onduleurs = resultat?.electrique?.onduleurs
  const texte = texteOnduleurs(onduleurs)
  if (!texte) return null
  // Le calcul a employé un modèle (`reference`, servie avec chaque onduleur compté) que l'écran ne retrouve plus (modèle retiré,
  // produit perdu, résultat calculé avant la désignation actuelle) : la phrase NOMME ce modèle au lieu de dire qu'aucun n'est désigné.
  const references = modelesDuCalcul(onduleurs)
  if (references.length === 0) return `Le calcul compte ${texte} ; aucun modèle n’est encore désigné ici.`
  const noms = references.map((r) => `« ${r} »`).join(', ')
  return references.length === 1
    ? `Le calcul compte ${texte} (${noms}) ; ce modèle n’est plus désigné ici : choisissez-le ou recalculez.`
    : `Le calcul compte ${texte} (${noms}) ; ces modèles ne sont plus désignés ici : choisissez-les ou recalculez.`
}

