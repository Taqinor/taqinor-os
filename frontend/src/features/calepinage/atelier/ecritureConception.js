// Lot 69 — l'écriture de la conception par l'atelier (sorti de pages/ventes/ToitureDesign.jsx).
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { estPanneReseau } from '../brouillon'
import { empreinteSansVue } from '../brouillonServeur'
import { ECRITURE_LENTE, ecrireOuRelire, ecrireOuRetrouver, estDelaiDepasse } from '../delaiReseau'
import { MESSAGE_SYNC_NON_CONFIRMEE } from '../BoutonDevis'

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
 * L'écriture de la conception, décrite par UNE valeur : `{ calepinageId, varianteId, paramsContexte, layout, empreinte }`. Le
 * premier envoi et le renvoi au retour du réseau passent tous deux ici : le renvoi rejoue la même écriture, à la même adresse
 * (une variante ne part jamais sur le calepinage principal). Une variante n'a pas de jeton d'écriture : un délai dépassé est
 * relu par le contexte `?devis=`, qui sert le document de la variante.
 */
export function ecrireConception({ calepinageId, varianteId, paramsContexte, layout, empreinte }) {
  if (!varianteId) return calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel(calepinageId, layout, empreinte, ECRITURE_LENTE)
  const envoye = empreinteSansVue(layout)
  return ecrireOuRetrouver(
    async () => calepinageApi.calepinages.modifierVariante(calepinageId, varianteId, { roof_layout: layout }),
    async () => calepinageApi.calepinages.designContext(calepinageId, paramsContexte),
    (data) => data.geometrie?.roof_layout != null && empreinteSansVue(data.geometrie.roof_layout) === envoye,
  )
}

/**
 * La mise à jour du devis lié. Sans réponse dans le délai, l'aperçu relu dit s'il reste quelque chose à changer (la même
 * preuve que « Resynchroniser le devis ») ; sinon l'erreur d'origine remonte.
 */
export async function resynchroniserOuRetrouver(calepinageId, charge) {
  let relu = false
  const res = await ecrireOuRetrouver(
    async () => calepinageApi.calepinages.syncDevis(calepinageId, charge),
    async () => {
      relu = true
      const config = { suppressErrorToast: true }
      return calepinageApi.calepinages.apercuResync(calepinageId,
        charge.devis ? { params: { devis: charge.devis }, ...config } : config)
    },
    (data) => data.inchange === true,
  )
  // Les avertissements d'un APERÇU ne sont pas ceux de l'écriture : aucun n'est affiché.
  return relu ? { data: { inchange: false, avertissements: [] } } : res
}

/** Mise à jour du devis restée sans code servi : un délai dépassé se dit « non confirmée », le reste garde `sinon`. */
export const messageResyncSansCode = (err, sinon) => (estDelaiDepasse(err) ? MESSAGE_SYNC_NON_CONFIRMEE : sinon)

const RELECTURE_MAX_MS = 5000

/** Le document servi : `{ empreinte, contenu }`, ou `null` s'il ne se lit pas (réseau coupé, refus, trop lent). */
async function lireDocumentServi(calepinageId) {
  let minuterie
  const tropLent = new Promise((ok) => { minuterie = globalThis.setTimeout(ok, RELECTURE_MAX_MS, null) })
  try {
    const res = await Promise.race([calepinageApi.calepinages.layout(calepinageId), tropLent])
    const empreinte = res?.data?.empreinte_document
    const contenu = res?.data?.roof_layout
    return typeof empreinte === 'string' && empreinte && contenu != null ? { empreinte, contenu: empreinteSansVue(contenu) } : null
  } catch {
    return null
  } finally {
    globalThis.clearTimeout(minuterie)
  }
}

/**
 * Lot 69 — `ecrireConception`, quand la réponse peut se PERDRE après que le serveur a écrit. `sansReponse` (un `Set` tenu par
 * l'écran) retient le contenu des écritures parties d'ici dont la réponse n'est pas revenue.
 *  - Sans réponse : le document servi est relu ; s'il est celui qu'on vient d'envoyer, l'écriture est faite (sa réponse est
 *    refaite avec l'empreinte servie) ; sinon l'erreur d'origine remonte.
 *  - 409 « modifié ailleurs » alors qu'une réponse manque : même relecture. Le document servi est celui-ci ⇒ fait ; c'est une
 *    écriture précédente de CET écran ⇒ celle-ci repart une fois sur son empreinte ; celui d'un autre ⇒ le refus reste.
 * L'empreinte d'un document que cet écran n'a pas envoyé n'est jamais adoptée. Une variante n'a pas de jeton : voir ci-dessus.
 */
export async function ecrireSansPerdreLaReponse(ecriture, sansReponse) {
  if (ecriture.varianteId) return ecrireConception(ecriture)
  const { calepinageId, layout, empreinte } = ecriture
  const envoye = empreinteSansVue(layout)
  const rendre = (res) => { sansReponse.clear(); return res }
  const faite = (servi) => rendre({ data: { empreinte_document: servi.empreinte }, headers: {} })
  const envoyer = async (jeton) => {
    try {
      // ACAL1905 — un délai dépassé a déjà sa relecture (`ecrireOuRelire`).
      return rendre(await ecrireOuRelire(() => ecrireConception({ ...ecriture, empreinte: jeton }), calepinageId, jeton,
        (relu) => relu != null && empreinteSansVue(relu) === envoye))
    } catch (err) {
      if (estDelaiDepasse(err)) sansReponse.add(envoye)
      if (!estPanneReseau(err)) throw err
      sansReponse.add(envoye)
      const servi = await lireDocumentServi(calepinageId)
      if (servi?.contenu === envoye && servi.empreinte !== jeton) return faite(servi)
      throw err
    }
  }
  try {
    return await envoyer(empreinte)
  } catch (err) {
    const refus = err?.response
    if (refus?.status !== 409 || refus.data?.code !== 'document_modifie' || sansReponse.size === 0) throw err
    const servi = await lireDocumentServi(calepinageId)
    if (servi?.contenu === envoye) return faite(servi)
    if (servi && sansReponse.has(servi.contenu)) return envoyer(servi.empreinte)
    throw err
  }
}

/**
 * ACAL945 — tant qu'une `ecriture` attend le réseau, l'événement `online` la confie à `renvoyer(ecriture)` ; `null` = aucune.
 * Lot 69 — `enVol` : la file d'enregistrement travaille. Un `online` reçu à ce moment est RETENU : quand la file se libère, une
 * écriture qui attend encore part une fois (l'envoi en vol a échoué) ; sinon (il a réussi) le signal est oublié.
 */
export function useRenvoiAuRetourDuReseau(ecriture, enVol, renvoyer) {
  const retenuRef = useRef(false)
  const surRetour = useEffectEvent(() => {
    if (enVol) retenuRef.current = true
    else if (ecriture) renvoyer(ecriture)
  })
  useEffect(() => {
    const ecouter = () => { surRetour() }
    window.addEventListener('online', ecouter)
    return () => window.removeEventListener('online', ecouter)
  }, [])
  const surFileLibre = useEffectEvent(() => {
    const retenu = retenuRef.current
    retenuRef.current = false
    if (retenu && ecriture) renvoyer(ecriture)
  })
  useEffect(() => { if (!enVol) surFileLibre() }, [enVol])
}
