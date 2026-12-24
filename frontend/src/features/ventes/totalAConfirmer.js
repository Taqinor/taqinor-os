// Une longueur de câble inhabituelle (tracée au calepinage) entre dans le nouveau total du
// devis : le serveur n'écrit rien et répond 409 `apercu_a_confirmer` avec les deux totaux
// (contrat `devis_reappliquer_lead.json`, exemple_409_total). L'écran les montre, puis
// rejoue l'appel avec le total confirmé. Un total qui a encore changé se confirme de nouveau.
import { formatMAD } from '../../lib/format'

/**
 * @param {function} appel   (corps?) => Promise de l'appel API ; `corps` porte `total_confirme`
 * @param {function} confirm `confirm` de `useConfirmDialog`
 * @returns la réponse de l'appel, ou `null` quand le vendeur a annulé
 */
export async function avecTotalConfirme(appel, confirm) {
  let corps = null
  for (;;) {
    try {
      return await (corps ? appel(corps) : appel())
    } catch (err) {
      const refus = err?.response?.data
      if (err?.response?.status !== 409 || refus?.code !== 'apercu_a_confirmer') throw err
      const ok = await confirm({
        title: 'Confirmer le nouveau total du devis ?',
        description: `${refus.detail} Total actuel : ${formatMAD(refus.ancien_total_ttc)} TTC. `
          + `Nouveau total : ${formatMAD(refus.nouveau_total_ttc)} TTC.`,
        confirmLabel: 'Confirmer ce total',
      })
      if (!ok) return null
      corps = { total_confirme: refus.nouveau_total_ttc }
    }
  }
}
