// Lot O2 — lectures API seules : ACAL1961 (aucun poste principal si la chaîne produit PLUS que PVGIS) et
// ACAL1962 (aucune courbe de base de 24 zéros pour un lead sans facture ni socle).
// Compte : un compte de revue de la société de revue (aucun nom cité par le plan pour ces lignes). Taille : bureau. Durée : 1 minute.
// Cas par FORME (aucun numéro dans le plan, donc aucun défaut) : voir lotO2-carte.md.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { API_CAL, trouverCles, dire } from './lotO2-outils.mjs'

// Clés de fabrique `chaine_au_dessus_pvgis` et `lead_sans_facture_ni_socle` (formes dans lotO2-carte.md) ; sans clé : NON_PROUVE dit.
const CHAINE_PLUS_QUE_PVGIS = dossierFabrique('chaine_au_dessus_pvgis', { variable: 'CALEPINAGE_CHAINE_PVGIS' })
const SANS_FACTURE_NI_SOCLE = dossierFabrique('lead_sans_facture_ni_socle', { variable: 'CALEPINAGE_SANS_FACTURE' })
const ABSENT = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `donnée absente : clé ${cle} non fabriquée (voir lotO2-carte.md)` })

await rejeu('lotO2-lecture-cas-forme', { taille: 'bureau' }, async ({ preuve, api, ouvrir }) => {
  await ouvrir('/calepinage')

  await preuve('ACAL1961', "aucun poste principal quand la chaîne produit plus que PVGIS (écart positif hors tolérance)", async () => {
    if (!CHAINE_PLUS_QUE_PVGIS) return ABSENT('chaine_au_dessus_pvgis')
    const { statut, corps } = await api(`${API_CAL(CHAINE_PLUS_QUE_PVGIS)}resultat/`)
    const validation = corps?.validation
    if (statut !== 200 || !validation) return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ ${statut} ; validation absente (calepinage non simulé ?)` }
    const ecarts = trouverCles(validation, /ecart/i).filter((c) => typeof c.valeur === 'number')
    const lu = `poste_principal=${dire(validation.poste_principal)} ; écarts : ${ecarts.map((c) => `${c.chemin}=${c.valeur}`).join(' ; ') || 'aucun lu'}`
    if (!ecarts.some((c) => c.valeur > 0)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "le cas n'a pas d'écart positif lu : pas la forme voulue (chaîne au-dessus de PVGIS)" }
    return { verdict: validation.poste_principal == null ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  await preuve('ACAL1962', 'aucune courbe de base de 24 zéros écrite au document', async () => {
    if (!SANS_FACTURE_NI_SOCLE) return ABSENT('lead_sans_facture_ni_socle')
    const { statut, corps } = await api(`${API_CAL(SANS_FACTURE_NI_SOCLE)}layout/`)
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: null, note: `layout/ a répondu ${statut}` }
    const courbes = trouverCles(corps, /^(base|courbe_base|base24|courbe24)$/i)
    const lu = courbes.map((c) => `${c.chemin}=${dire(c.valeur, 100)}`).join(' ; ') || `aucune clé de base ; consumption=${dire(corps.consumption ?? corps.roof_layout?.consumption, 200)}`
    const vingtQuatreZeros = courbes.some((c) => Array.isArray(c.valeur) && c.valeur.length === 24 && c.valeur.every((v) => v === 0))
    return { verdict: vingtQuatreZeros ? 'FAIL' : 'PASS', texte_lu: lu, note: 'le calepinage doit avoir été ENREGISTRÉ après ACAL1962 (geste manuel : ouvrir puis enregistrer depuis l’écran)' }
  })
})
