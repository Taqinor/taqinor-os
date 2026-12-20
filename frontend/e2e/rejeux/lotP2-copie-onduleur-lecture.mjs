// Lot P2 — copie d'un calepinage : onduleur repris et même P50 (ACAL1253), en LECTURE SEULE, au bureau 1440 × 900.
// Compte : un compte de revue de la société de revue. Navigateur : Chromium.
// Dossiers de la copie de revue : CALEPINAGE_ORIGINE = le calepinage « 9 » du plan (réf. R3-11) ; CALEPINAGE_COPIE = sa copie,
// SANS valeur par défaut : la duplication est une écriture que ce script ne fait pas (geste manuel : fiche du calepinage,
// « Dupliquer », choisir un AUTRE lead, Confirmer, puis « Lancer la simulation » sur la copie). Sans CALEPINAGE_COPIE, les clauses
// sont NON_PROUVE, rien n'est inventé.
// Lecture : GET .../entree-electrique/ (matériel résolu + provenance), GET .../resultat/ (lecture pure : production.total.p50_kwh),
// puis l'écran de la copie (bandeau de l'onduleur). Aucune simulation lancée, aucun clic.
// Durée : 1 minute.
import { rejeu, dossier } from './_commun.mjs'
import { dire } from './lotP2-outils.mjs'

const CALEPINAGE_ORIGINE = dossier('CALEPINAGE_ORIGINE', 9)
const CALEPINAGE_COPIE = process.env.CALEPINAGE_COPIE || null
const BASE = '/calepinage/calepinages'

await rejeu('lotP2-copie-onduleur-lecture', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, api, ouvrir } = outils

  async function lireDossier(id) {
    const entree = await api(`${BASE}/${id}/entree-electrique/`)
    const resultat = await api(`${BASE}/${id}/resultat/`)
    const onduleur = entree.corps?.materiel?.onduleur || null
    return {
      statuts: `entrée ${entree.statut}, résultat ${resultat.statut}`,
      onduleurEntree: entree.corps?.entree?.onduleur_produit ?? null,
      onduleurResolu: onduleur ? { produit_id: onduleur.produit_id ?? null, designation: onduleur.designation ?? null, provenance: onduleur.provenance ?? null } : null,
      p50: resultat.corps?.production?.total?.p50_kwh ?? null,
    }
  }
  const sansCopie = { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable CALEPINAGE_COPIE absente : le plan ne nomme pas la copie du calepinage 9 (la duplication est une écriture, geste manuel)' }

  let origine = null
  let copie = null
  if (CALEPINAGE_COPIE) {
    origine = await lireDossier(CALEPINAGE_ORIGINE)
    copie = await lireDossier(CALEPINAGE_COPIE)
  }

  await preuve('ACAL1253', `Quand le calepinage ${CALEPINAGE_ORIGINE} (onduleur lu sur son devis) est dupliqué, l'entrée de la copie désigne explicitement cet onduleur (provenance « copie de l'original »)`, async () => {
    if (!copie) return sansCopie
    const lu = `original ${CALEPINAGE_ORIGINE} (${origine.statuts}) : onduleur de l'entrée = ${dire(origine.onduleurEntree)}, matériel résolu = ${dire(origine.onduleurResolu)} ; copie ${CALEPINAGE_COPIE} (${copie.statuts}) : onduleur de l'entrée = ${dire(copie.onduleurEntree)}, matériel résolu = ${dire(copie.onduleurResolu)}`
    const idOrigine = origine.onduleurEntree ?? origine.onduleurResolu?.produit_id ?? null
    if (idOrigine === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "l'original ne porte aucun onduleur lisible : rien à comparer" }
    if (copie.onduleurEntree === null) return { verdict: 'FAIL', texte_lu: lu, note: "la copie n'a aucun onduleur désigné dans son entrée (elle simule sans onduleur, étape omise)" }
    if (copie.onduleurEntree !== idOrigine) return { verdict: 'FAIL', texte_lu: lu, note: "l'onduleur de la copie n'est pas celui de l'original" }
    return { verdict: 'PASS', texte_lu: lu, note: "même onduleur désigné dans l'entrée de la copie ; la mention « copie de l'original » est lue à l'écran (clause suivante)" }
  })

  await preuve('ACAL1253', `Et l'écran de la copie nomme l'onduleur repris de l'original (calepinage ${CALEPINAGE_COPIE ?? 'non fourni'})`, async () => {
    if (!copie) return sansCopie
    await ouvrir(`/calepinage/${CALEPINAGE_COPIE}`)
    const texte = await page.locator('body').innerText({ timeout: 10_000 }).catch(() => '')
    const trouve = texte.match(/[^\n]{0,120}onduleur repris[^\n]{0,200}/i)
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: "aucune phrase « onduleur repris » sur l'écran de la copie (le bandeau n'apparaît que si l'onduleur diffère de celui du devis) : relire la capture" }
    return { verdict: 'PASS', texte_lu: trouve[0].trim() }
  })

  await preuve('ACAL1253', `Et la simulation de la copie égale celle de l'original à conception égale : même P50, pas de « + 1,9 % » (originaux ${CALEPINAGE_ORIGINE} / copie ${CALEPINAGE_COPIE ?? 'non fourni'})`, async () => {
    if (!copie) return sansCopie
    const lu = `P50 de l'original = ${dire(origine.p50)} kWh ; P50 de la copie = ${dire(copie.p50)} kWh`
    if (origine.p50 === null || copie.p50 === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "une des deux simulations n'est pas lue (non lancée ou périmée) : lancer « Lancer la simulation » sur la copie, puis relancer" }
    return origine.p50 === copie.p50 ? { verdict: 'PASS', texte_lu: lu } : { verdict: 'FAIL', texte_lu: lu, note: `écart de ${(((copie.p50 - origine.p50) / origine.p50) * 100).toFixed(2)} % entre la copie et l'original` }
  })
})
