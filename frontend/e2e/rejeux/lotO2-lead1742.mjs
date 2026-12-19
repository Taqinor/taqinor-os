// Lot O2 — calepinage du lead 1742 (devis envoyé, calepinage relié) : ACAL1953 (journal de longueur de chaîne, lu par API),
// ACAL1954 (un seul verdict de ratio panneaux / onduleur à l'étape Électrique et dans « Prêt à envoyer ? »),
// ACAL1956 (étape Résultats d'un calepinage lié à un devis envoyé). Lecture seule : aucun envoi, aucune simulation lancée.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 / PA2.4 — lead 1742 » sans nommer de compte).
// Taille : bureau 1440 × 900 (captures du plan). Durée : 2 minutes.
import { rejeu, dossier } from './_commun.mjs'
import { API_CAL, aller, dire } from './lotO2-outils.mjs'

// Le plan nomme le LEAD 1742 ; l'écran s'ouvre par l'identifiant du CALEPINAGE relié à ce lead (forme : calepinage du lead 1742).
const CALEPINAGE = dossier('CALEPINAGE_LEAD1742')

await rejeu('lotO2-lead1742', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, api } = outils

  await preuve('ACAL1953', "journal de longueur de chaîne : aucun écart contre le 16 des appels d'offres", async () => {
    const { statut, corps } = await api(`${API_CAL(CALEPINAGE)}resultat/`)
    if (statut !== 200 || !corps || !('journal_longueur_chaine' in corps)) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ ${statut} ; journal_longueur_chaine non servi` }
    }
    const journal = dire(corps.journal_longueur_chaine, 600)
    return { verdict: /contre 16/.test(journal) ? 'FAIL' : 'PASS', texte_lu: journal }
  })

  await aller(outils, CALEPINAGE, 'electrique')

  await preuve('ACAL1954', 'un seul verdict de ratio : Électrique et « Prêt à envoyer ? » disent la même chose', async () => {
    const electrique = await lire('#rp9-studio-inspecteur')
    const pret = await lire('[data-testid="cal-pret-a-envoyer"]')
    if (electrique === null || pret === null) {
      return { verdict: 'NON_PROUVE', texte_lu: electrique ?? pret, note: 'panneau Électrique ou « Prêt à envoyer ? » non lu (repère incertain : #rp9-studio-inspecteur)' }
    }
    const dit = (t) => /capacité publiée/i.test(t)
    const alerte = (t) => /1,50/.test(t)
    const lu = `Électrique : capacité publiée=${dit(electrique)}, « 1,50 »=${alerte(electrique)} ; Prêt à envoyer : capacité publiée=${dit(pret)}, « 1,50 »=${alerte(pret)}`
    if (dit(electrique) !== dit(pret) || alerte(electrique) !== alerte(pret)) return { verdict: 'FAIL', texte_lu: lu }
    if (!dit(electrique) && !alerte(electrique)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun ratio dit sur ce cas : pas un hybride à capacité publiée" }
    return { verdict: 'PASS', texte_lu: lu }
  })

  await aller(outils, CALEPINAGE, 'resultats')

  await preuve('ACAL1956', 'Résultats lié à un devis envoyé : « Production retenue par le devis : N kWh par an »', async () => {
    const zone = await lire('[data-zone="production-devis"]')
    return juger(zone, /Production (retenue par le devis : [\d\s  ]+kWh par an|: [\d\s  ]+kWh par an — le devis)/)
  })
})
