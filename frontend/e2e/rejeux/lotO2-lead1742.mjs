// Lot O2 — calepinage du lead 1742 (devis envoyé, calepinage relié) : ACAL1953 (journal de longueur de chaîne, lu par API),
// ACAL1954 (un seul verdict de ratio panneaux / onduleur à l'étape Électrique et dans « Prêt à envoyer ? »),
// ACAL1956 (étape Résultats d'un calepinage lié à un devis envoyé). Lecture seule : aucun envoi, aucune simulation lancée.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 / PA2.4 — lead 1742 » sans nommer de compte).
// Taille : bureau 1440 × 900 (captures du plan). Durée : 2 minutes.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { API_CAL, aller, dire, trouverCles } from './lotO2-outils.mjs'

// Le plan nomme le LEAD 1742 ; l'écran s'ouvre par l'identifiant du CALEPINAGE relié à ce lead (forme : calepinage du lead 1742).
// Clé de la fabrique `calepinage_lead_1742_devis_envoye` (forme dans lotO2-carte.md) : calepinage relié à un lead dont le devis
// est ENVOYÉ, avec un onduleur désigné et un résultat déjà calculé. Pas de défaut : sans cette clé les trois preuves disent NON_PROUVE.
const CALEPINAGE = dossierFabrique('calepinage_lead_1742_devis_envoye', { variable: 'CALEPINAGE_LEAD1742' })

await rejeu('lotO2-lead1742', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, api } = outils

  if (!CALEPINAGE) {
    for (const t of ['ACAL1953', 'ACAL1954', 'ACAL1956']) {
      await preuve(t, 'calepinage du lead 1742 à fabriquer', async () => ({
        verdict: 'NON_PROUVE', texte_lu: null, note: 'donnée absente : clé calepinage_lead_1742_devis_envoye non fabriquée (voir lotO2-carte.md)',
      }))
    }
    return
  }

  await preuve('ACAL1953', "journal de longueur de chaîne : aucun écart contre le 16 des appels d'offres", async () => {
    const { statut, corps } = await api(`${API_CAL(CALEPINAGE)}resultat/`)
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ ${statut} : rien lu` }
    // Le journal n'existe QUE quand un écart a été constaté (services/electrique.py, JOURNAL_ECARTS_MAX) : sa clé absente est un état
    // légitime, pas un manque de lecture. Ce qui prouve la clause est l'absence de « contre 16 » dans tout ce que l'API sert,
    // et une référence de longueur du dossier qui n'est pas 16 pour un lead.
    const longueur = trouverCles(corps, /^longueur_chaine$/)[0]?.valeur
    if (!longueur) return { verdict: 'NON_PROUVE', texte_lu: dire(Object.keys(corps)), note: 'longueur_chaine non servie : résultat non calculé sur ce dossier (donnée absente)' }
    const journal = trouverCles(corps, /^journal_longueur_chaine$/)[0]?.valeur
    const lu = `longueur_chaine.longueur_dossier=${dire(longueur.longueur_dossier)} ecart=${dire(longueur.ecart)} ; journal=${dire(journal ?? 'absent', 400)}`
    const tout = JSON.stringify(corps)
    return { verdict: /contre 16\b/.test(tout) || Number(longueur.longueur_dossier) === 16 ? 'FAIL' : 'PASS', texte_lu: lu }
  })

  await aller(outils, CALEPINAGE, 'electrique')

  await preuve('ACAL1954', 'un seul verdict de ratio : Électrique et « Prêt à envoyer ? » disent la même chose', async () => {
    // Les deux zones sont lues APRÈS qu'elles ont rendu (le panneau d'étape et la carte « Prêt à envoyer ? » chargent leurs données).
    await page.locator('#rp9-studio-inspecteur').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    await page.locator('[data-testid="cal-pret-a-envoyer"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    await page.waitForFunction(() => /ratio|capacité publiée|onduleur/i.test(document.querySelector('#rp9-studio-inspecteur')?.innerText || ''), null, { timeout: 15_000 }).catch(() => {})
    const electrique = await lire('#rp9-studio-inspecteur')
    const pret = await lire('[data-testid="cal-pret-a-envoyer"]')
    if (electrique === null || pret === null) {
      return { verdict: 'NON_PROUVE', texte_lu: electrique ?? pret, note: 'panneau Électrique ou « Prêt à envoyer ? » non rendu après 20 s' }
    }
    const dit = (t) => /capacité publiée/i.test(t)
    const alerte = (t) => /1,50/.test(t)
    const lu = `Électrique : capacité publiée=${dit(electrique)}, « 1,50 »=${alerte(electrique)} ; Prêt à envoyer : capacité publiée=${dit(pret)}, « 1,50 »=${alerte(pret)}`
    if (dit(electrique) !== dit(pret) || alerte(electrique) !== alerte(pret)) return { verdict: 'FAIL', texte_lu: lu }
    if (!dit(electrique) && !alerte(electrique)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun ratio dit sur ce cas : pas un hybride à capacité publiée (donnée absente : forme à fabriquer)" }
    return { verdict: 'PASS', texte_lu: lu }
  })

  await aller(outils, CALEPINAGE, 'resultats')

  await preuve('ACAL1956', 'Résultats lié à un devis envoyé : « Production retenue par le devis : N kWh par an »', async () => {
    // La zone n'existe que lorsque le calepinage est relié à un devis ; on attend qu'elle soit rendue avant de la lire.
    await page.locator('[data-zone="production-devis"]').first().waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
    const zone = await lire('[data-zone="production-devis"]', { delai: 5_000 })
    if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'zone production-devis absente : calepinage non relié à un devis (donnée absente)' }
    return juger(zone, /Production (retenue par le devis : [\d\s  ]+kWh par an|: [\d\s  ]+kWh par an — le devis)/)
  })
})
