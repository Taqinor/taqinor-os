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
export function ligneCalculSansModele(resultat) {
  // Même lecture et même tournure que l'en-tête : `atelier/coque/projet.js::texteOnduleurs` (une seule définition).
  const texte = texteOnduleurs(resultat?.electrique?.onduleurs)
  return texte ? `Le calcul compte ${texte} ; aucun modèle n’est encore désigné ici.` : null
}

