// Lot P2 — générateur de devis ouvert depuis la fiche d'un lead, au bureau (1440 × 900) :
// ACAL1216 (un lead sans facture n'affiche plus d'économie d'exemple « 9 160 MAD »),
// ACAL1260 (le lead de pompage 7,5 CV, triphasé 380 V, 8 h/jour ouvre le générateur agricole avec plaque kW, alimentation, heures actuelles).
// Compte : un compte de revue de la société de revue. Taille : bureau 1440 × 900.
// Dossiers de la copie de revue : LEAD_POMPAGE (plan : lead 151), LEAD_SANS_FACTURE (le plan ne nomme pas de lead : un lead
// résidentiel SANS facture ni consommation ; sans lui, ACAL1216 reste NON_PROUVE, rien n'est inventé).
// Durée : 2 minutes. Lecture seule : le générateur est ouvert et lu, rien n'est enregistré, aucun brouillon n'est créé.
// Non rejoué ici : « Persistance : enregistrer le devis puis le rouvrir » d'ACAL1260 (écrit un devis : geste manuel, voir la carte).
import { rejeu, dossier } from './_commun.mjs'

const LEAD_POMPAGE = dossier('LEAD_POMPAGE', 151)
const LEAD_SANS_FACTURE = process.env.LEAD_SANS_FACTURE || null

await rejeu('lotP2-generateur-lead-bureau', { taille: 'bureau' }, async (outils) => {
  const { page, contexte, preuve, lire, ouvrir } = outils
  // Le générateur ouvert garde la page (« quitter sans enregistrer ») que le socle refuse : on la désarme à chaque nouveau document,
  // rien n'est modifié dans le générateur, aucune donnée n'est perdue.
  await contexte.addInitScript(() => { window.addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true) })

  // ── ACAL1216 ── lead sans facture : pas d'économie d'exemple.
  await preuve('ACAL1216', `Quand l'aperçu du générateur s'affiche pour un lead sans facture ni consommation, aucune économie d'exemple (9 160 MAD) ne s'écrit : « renseignez la facture hiver/été du lead » (dossier ${LEAD_SANS_FACTURE ?? 'non fourni'})`, async () => {
    if (!LEAD_SANS_FACTURE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable LEAD_SANS_FACTURE absente : le plan ne nomme pas de lead sans facture' }
    await ouvrir(`/ventes/devis/nouveau?lead=${LEAD_SANS_FACTURE}`)
    const simulation = await lire('#gen-sec-simulation', { delai: 15_000 })
    if (simulation === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: "carte « Aperçu de la Simulation » non affichée (lead agricole, ou générateur non ouvert)" }
    const economies = await page.locator('#gen-sec-simulation [data-figure="economie_annuelle"]').evaluateAll(
      (els) => els.map((el) => el.getAttribute('data-figure-value') || el.textContent || '').map((t) => t.replace(/\s+/g, ' ').trim()))
    const lu = `économies lues (${economies.length}) : ${JSON.stringify(economies)} ; texte de la carte : « ${simulation.slice(0, 380)} »`
    if (/9[   \u202f]?160/.test(simulation) || economies.some((e) => /9[   \u202f]?160/.test(e))) return { verdict: 'FAIL', texte_lu: lu }
    const invite = /renseign\w*[^.]{0,60}(facture|consommation)/i.test(simulation)
    const chiffre = economies.some((e) => /\d/.test(e) && !/non|—|n\/a/i.test(e))
    if (chiffre) return { verdict: 'FAIL', texte_lu: lu, note: "une économie chiffrée s'affiche pour un lead sans facture : ce lead a-t-il vraiment une facture ? (le plan veut « ni économie ni retour »)" }
    return { verdict: invite ? 'PASS' : 'NON_PROUVE', texte_lu: lu, note: invite ? undefined : "plus d'économie d'exemple, mais la phrase « renseignez la facture » n'est pas lue : relire la capture" }
  })

  // ── ACAL1260 ── lead de pompage : plaque, alimentation, heures actuelles.
  await ouvrir(`/ventes/devis/nouveau?lead=${LEAD_POMPAGE}`)
  const champ = (id) => page.locator(`#${id}`).first()
  const valeur = async (id) => champ(id).inputValue({ timeout: 8_000 }).catch(() => null)
  const bloc = await lire('[data-testid="bloc-plaque"]', { delai: 15_000 })
  const provenance = await lire('[data-testid="provenance-lead-pompage"]', { delai: 3_000 })
  const derive = await lire('[data-testid="plaque-kw-derive"]', { delai: 3_000 })

  await preuve('ACAL1260', `Quand le générateur agricole s'ouvre depuis le lead ${LEAD_POMPAGE} (7,5 CV, triphasé 380 V, 8 h/jour), « Plaque : puissance (kW) » vaut 5,5 avec la provenance « tiré des CV du lead »`, async () => {
    if (bloc === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « plaque » absent : le générateur agricole en « pompe existante » ne s\'est pas ouvert depuis ce lead' }
    const kw = await valeur('gen-plaque-kw')
    const cv = await valeur('gen-pompecv')
    const lu = `kW (champ) = « ${kw} » ; CV (champ) = « ${cv} » ; sous le champ : « ${derive ?? 'rien'} » ; provenance du lead : « ${(provenance ?? 'non lue').slice(0, 300)} »`
    if (kw === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'champ #gen-plaque-kw non lu' }
    const cinqCinq = /^5[.,]5/.test(kw.trim())
    const tireDesCv = /tiré des CV/i.test(`${provenance ?? ''} ${derive ?? ''}`)
    if (cinqCinq && tireDesCv) return { verdict: 'PASS', texte_lu: lu }
    return { verdict: 'FAIL', texte_lu: lu, note: derive ? "le champ reste vide, le kW tiré des CV n'est montré que dessous (« ≈ … kW dérivé des CV ») : écart au plan, décision D-ACAL-293 ouverte" : 'ni kW dans le champ ni kW dérivé sous le champ' }
  })

  await preuve('ACAL1260', `Et l'alimentation est « tri » (Plaque : phases, lead ${LEAD_POMPAGE})`, async () => {
    const phases = await valeur('gen-plaque-phases')
    const alim = await lire('xpath=//label[normalize-space()="Alimentation"]/following-sibling::*[1]', { delai: 3_000 })
    const lu = `Plaque : phases = « ${phases} » ; bloc « Alimentation » : « ${alim ?? 'non lu'} »`
    if (phases === null) return { verdict: 'NON_PROUVE', texte_lu: alim === null ? null : lu, note: "champ « Plaque : phases » absent (le bloc plaque n'existe qu'en « pompe existante ») : rien à comparer à « tri »" }
    return { verdict: phases === 'tri' ? 'PASS' : 'FAIL', texte_lu: lu, note: phases === 'tri' ? undefined : "l'alimentation de la plaque n'est pas « tri » (le sélecteur « Alimentation » de la pompe se lit sur la capture)" }
  })

  await preuve('ACAL1260', `Et les heures de pompage ACTUELLES valent 8, les heures de pompage SOLAIRE restent vides (lead ${LEAD_POMPAGE})`, async () => {
    const actuelles = await valeur('gen-besoin-heures-actuelles')
    const solaire = await champ('gen-heures').count()
    const lu = `heures actuelles = « ${actuelles} » ; champ « heures solaire » (#gen-heures) ${solaire ? 'PRÉSENT' : 'absent (aucune heure solaire écrite)'}`
    if (actuelles === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "champ « Heures de pompage actuelles / jour » absent : choisir le besoin « Pompe actuelle » ou le lead n'a pas de pompe existante" }
    return { verdict: actuelles.trim() === '8' && !solaire ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
