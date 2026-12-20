// Lot O2 — lectures API seules (aucun écran, aucun geste) : ACAL1960 (heures écrêtées par an, calepinage 2041)
// et ACAL1959 (cascade lue sur la fiche du module posé, calepinage 2039).
// Compte : un compte de revue de la société de revue (le plan n'en nomme aucun pour ces lignes) ; rien n'est codé ici.
// Taille : bureau (sans effet, aucune mesure d'écran). Durée estimée : 1 minute. À lancer en premier.
// État attendu de la société pour ACAL1960 : ETAT_METEO=pluriannuel (geste manuel de l'orchestrateur, voir lotO2-carte.md).
import { rejeu, dossierFabrique } from './_commun.mjs'
import { API_CAL, trouverCles, dire } from './lotO2-outils.mjs'

// Clés de fabrique : `pluriannuel_ecretage_hors_reseau` (calepinage simulé en météo pluriannuelle avec écrêtage et hors réseau)
// et `deux_modules_simule` (deux modules posés de technologies de cellule différentes, simulation faite) — voir lotO2-carte.md.
const PLURIANNUEL = dossierFabrique('pluriannuel_ecretage_hors_reseau', { variable: 'CALEPINAGE_PLURIANNUEL', defaut: 2041 })
const SIMULE_CANADIAN = dossierFabrique('deux_modules_simule', { variable: 'CALEPINAGE_FICHE_POSEE', defaut: 2039 })
const ETAT_METEO = process.env.ETAT_METEO || ''
const LID_ATTENDU = process.env.LID_ATTENDU || ''

await rejeu('lotO2-lecture-2041-2039', { taille: 'bureau' }, async ({ page, preuve, api, ouvrir }) => {
  await ouvrir('/calepinage')

  await preuve('ACAL1960', 'heures écrêtées et heures hors réseau comptées par an en météo pluriannuelle', async () => {
    const { statut, corps } = await api(`${API_CAL(PLURIANNUEL)}resultat/`)
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ a répondu ${statut}` }
    const reglage = await api('/api/django/calepinage/parametres/')
    const meteo = trouverCles(reglage.corps, /meteo|pluri/i).map((c) => `${c.chemin}=${dire(c.valeur, 60)}`).join(' ; ')
    const ecretees = corps.autoconsommation?.heures_ecretees
    const horsReseau = corps.hors_reseau?.heures
    const portee = corps.hors_reseau?.portee_heures
    const lu = `heures_ecretees=${dire(ecretees)} ; hors_reseau.heures=${dire(horsReseau)} ; portee_heures=${dire(portee)} ; réglage météo lu : ${meteo || 'non lu'} ; état attendu : ${ETAT_METEO || 'non précisé'}`
    if (ETAT_METEO && !new RegExp(ETAT_METEO, 'i').test(meteo)) {
      return { verdict: 'NON_PROUVE', texte_lu: lu, note: "la société n'est pas dans l'état météo attendu (geste manuel de l'orchestrateur)" }
    }
    if (ecretees == null && horsReseau == null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'ni heures écrêtées ni heures hors réseau servies : simulation absente ou périmée' }
    const annuel = [ecretees, horsReseau].every((h) => h == null || (typeof h === 'number' && h <= 8760))
    const dit = typeof portee === 'string' && /an/i.test(portee)
    return { verdict: annuel && dit ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  await preuve('ACAL1959', 'la cascade lit la fiche du module posé (valeur de LID relue)', async () => {
    const { statut, corps } = await api(`${API_CAL(SIMULE_CANADIAN)}resultat/`)
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ a répondu ${statut}` }
    const etapes = trouverCles(corps.cascade ?? corps, /^etapes$/)[0]?.valeur
    const etapeLid = Array.isArray(etapes) ? etapes.find((e) => e?.etape === 'lid') : null
    const lid = etapeLid ? `lid: techno_lue=${dire(etapeLid.entree?.techno_lue)} pct=${dire(etapeLid.entree?.pct)} omission=${dire(etapeLid.motif_omission)}`
      : trouverCles(corps.cascade ?? corps, /lid/i).map((c) => `${c.chemin}=${dire(c.valeur, 120)}`).join(' ; ')
    if (!lid) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune étape LID servie : calepinage non simulé (donnée absente)' }
    const technoLue = etapeLid?.entree?.techno_lue ?? null
    if (LID_ATTENDU) return { verdict: lid.includes(LID_ATTENDU) ? 'PASS' : 'FAIL', texte_lu: `${lid.slice(0, 400)} ; attendu ${LID_ATTENDU}` }
    // Sans valeur imposée : la techno lue par la LID est comparée à celle de la fiche du ou des modules POSÉS (layout → produit → fiche).
    const cal = await api(API_CAL(SIMULE_CANADIAN))
    const layout = cal.corps?.layout ?? cal.corps?.layout_json ?? null
    const posesIds = new Set((layout?.zones ?? []).map((z) => z?.geometry?.moduleId).filter(Boolean))
    const produits = [...new Set((layout?.modules ?? []).filter((m) => posesIds.has(m.id)).map((m) => m.produitId).filter(Boolean))]
    const technos = []
    for (const id of produits) {
      const fiche = await api(`/api/django/stock/produits/${id}/`)
      const t = trouverCles(fiche.corps, /^techno_cellule$/)[0]?.valeur
      if (t) technos.push(String(t))
    }
    const lu = `${lid.slice(0, 300)} ; modules posés (produits) : ${dire(produits)} ; technos des fiches : ${dire(technos)}`
    if (!technoLue || technos.length === 0) {
      return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'techno de la fiche du module posé non relue par API (donnée absente : voir LID_ATTENDU)' }
    }
    return { verdict: technos.includes(String(technoLue)) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
