/* Les écritures de l'atelier (`ToitureDesign.jsx`) : un délai dépassé est relu avant d'annoncer un échec. */
import calepinageApi from '../../../api/calepinageApi'
import { ECRITURE_LENTE, ecrireOuRelire, ecrireOuRetrouver, estDelaiDepasse } from '../delaiReseau'
import { empreinteSansVue } from '../brouillonServeur'
import { MESSAGE_SYNC_NON_CONFIRMEE } from '../BoutonDevis'

/** La conception : sur la VARIANTE quand l'atelier en montre une (relue par le contexte `?devis=`), sinon sur le
 *  calepinage sous If-Match. L'écriture principale et le renvoi après panne réseau passent par ici. */
export function ecrireConception({ calepinageId, varianteId, paramsContexte, layout, empreinte }) {
  const estLeDocument = (relu) => relu != null && empreinteSansVue(relu) === empreinteSansVue(layout)
  if (varianteId) {
    return ecrireOuRetrouver(
      async () => calepinageApi.calepinages.modifierVariante(calepinageId, varianteId, { roof_layout: layout }),
      async () => calepinageApi.calepinages.designContext(calepinageId, paramsContexte),
      (data) => estLeDocument(data.geometrie?.roof_layout),
    )
  }
  return ecrireOuRelire(
    () => calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel(calepinageId, layout, empreinte, ECRITURE_LENTE),
    calepinageId, empreinte, estLeDocument, // la NÔTRE, pas celle d'un autre onglet
  )
}

/** La resynchronisation du devis : sans réponse, l'aperçu relu dit s'il reste quelque chose à changer. */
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
  // Les avertissements d'un APERÇU ne sont pas ceux de l'écriture : on n'en affiche aucun.
  return relu ? { data: { inchange: false, avertissements: [] } } : res
}

/** Resynchronisation restée sans réponse (aucun code servi) : la phrase qui le dit. */
export const messageResyncSansCode = (err, sinon) => (estDelaiDepasse(err) ? MESSAGE_SYNC_NON_CONFIRMEE : sinon)
