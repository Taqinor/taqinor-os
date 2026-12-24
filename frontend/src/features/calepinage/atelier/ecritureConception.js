// Lot 69 — l'écriture de la conception par l'atelier (sorti de pages/ventes/ToitureDesign.jsx).
import { useEffect, useEffectEvent, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { ECRITURE_LENTE } from '../delaiReseau'

/**
 * ACAL23 — le JETON d'écriture : l'empreinte « document » (contrat `calepinage_layout_section.json`, jamais `layout_hash`)
 * du document sur lequel la scène à l'écran est fondée. Il est pris UNE fois, au premier contexte lu (celui qui hydrate la
 * scène), puis ne change que par `poser(empreinte)` : la réponse d'une écriture réussie de CET écran.
 *
 * Une RELECTURE du contexte (retour du réseau, après une écriture, après « Générer le devis ») ne le change jamais : elle ne
 * redessine pas la scène. L'adopter ferait passer le dessin d'ici pour une suite du travail d'un collègue, que le serveur
 * accepterait d'écraser sans son refus « modifié ailleurs ».
 *
 * `null` = document encore vide (jeton vide de l'API).
 */
export function useJetonEcriture(contexte) {
  const [jeton, poser] = useState(undefined)
  const lu = contexte ? (contexte.geometrie?.empreinte_document ?? null) : undefined
  if (jeton === undefined && lu !== undefined) poser(lu)
  return [(jeton === undefined ? lu : jeton) ?? null, poser]
}

/**
 * L'écriture de la conception, décrite par UNE valeur : `{ calepinageId, varianteId, layout, empreinte }`. Le premier envoi et
 * le renvoi au retour du réseau passent tous deux ici : le renvoi rejoue la même écriture, à la même adresse (une variante ne
 * part jamais sur le calepinage principal). Une variante n'a pas de jeton d'écriture.
 */
export function ecrireConception({ calepinageId, varianteId, layout, empreinte }) {
  return varianteId
    ? calepinageApi.calepinages.modifierVariante(calepinageId, varianteId, { roof_layout: layout })
    : calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel(calepinageId, layout, empreinte, ECRITURE_LENTE)
}

/** ACAL945 — tant qu'une `ecriture` attend le réseau, l'événement `online` la confie à `renvoyer(ecriture)` ; `null` = aucune. */
export function useRenvoiAuRetourDuReseau(ecriture, renvoyer) {
  const surRetour = useEffectEvent(() => renvoyer(ecriture))
  useEffect(() => {
    if (!ecriture) return undefined
    const ecouter = () => { surRetour() }
    window.addEventListener('online', ecouter)
    return () => window.removeEventListener('online', ecouter)
  }, [ecriture])
}
