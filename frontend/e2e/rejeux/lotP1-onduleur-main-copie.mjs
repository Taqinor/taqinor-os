// Lot P1 — ACAL2052 (acceptation de D-ACAL-217 : l'onduleur désigné à la main sur l'original est repris par la copie s'il convient à sa pose,
// sinon l'aperçu du devis dit en français pourquoi le devis choisit le sien). Lecture seule : le script ne crée AUCUNE copie.
// Gestes de l'orchestrateur AVANT le lancement : sur l'original, désigner l'onduleur à la main (étape Électrique) et enregistrer ; le COPIER
// (« Dupliquer », le choix du lead de la copie est un sélecteur de l'écran de la fiche) vers le même lead puis vers un autre lead, avec un
// onduleur qui convient puis un qui ne convient pas à la pose copiée. Les copies sont des cas, nommés en variables (pas de défaut : formes).
//   CALEPINAGE_ORIGINAL            l'original, onduleur désigné à la main
//   CALEPINAGE_COPIE_CONVIENT      copie (même lead ou autre) dont la pose convient à l'onduleur repris
//   CALEPINAGE_COPIE_INADAPTEE     copie dont la pose ne convient pas à l'onduleur repris
// Taille : bureau 1440 × 900. Durée : 2 minutes. Compte : un compte de revue avec le droit de lire le calepinage.
import { rejeu, dossier } from './_commun.mjs'
import { API_CAL, aller, dire, trouverCles } from './lotP1-outils.mjs'

const ORIGINAL = dossier('CALEPINAGE_ORIGINAL')
const CONVIENT = dossier('CALEPINAGE_COPIE_CONVIENT')
const INADAPTEE = dossier('CALEPINAGE_COPIE_INADAPTEE')

await rejeu('lotP1-onduleur-main-copie', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, api } = outils
  const marqueur = async (id) => {
    const { statut, corps } = await api(`${API_CAL(id)}resultat/`)
    const cles = trouverCles(corps, /^onduleur_repris$/)
    return { statut, marqueur: cles.length ? cles[0].valeur : undefined }
  }
  const apercu = async (id) => {
    const { statut, corps } = await api(`${API_CAL(id)}apercu-devis/`)
    return { statut, options: (corps?.options || []).map((o) => o.onduleur).filter(Boolean), ecarts: (corps?.ecarts || []).map((e) => e.message), refus: corps?.refus ?? null }
  }
  const ecranDevis = async (id) => {
    await aller(outils, id, 'documents')
    return lire('[data-zone="apercu-materiel-devis"]', { delai: 10_000 })
  }

  const o = await apercu(ORIGINAL)
  await preuve('ACAL2052', `original ${ORIGINAL} : onduleur désigné à la main lu dans l'aperçu du devis`, async () => {
    const texte = await ecranDevis(ORIGINAL)
    return { verdict: o.options.length ? 'PASS' : 'NON_PROUVE', texte_lu: `API ${dire(o, 400)} ; écran : ${texte}` }
  })

  const cas = [
    { id: CONVIENT, cle: 'convient', phrase: "l'aperçu porte l'onduleur de l'original" },
    { id: INADAPTEE, cle: 'inadapte', phrase: 'l\'aperçu dit en français pourquoi le devis choisit le sien' },
  ]
  for (const c of cas) {
    const m1 = await marqueur(c.id)
    const a1 = await apercu(c.id)
    await preuve('ACAL2052', `copie ${c.id} (${c.cle}) : ${c.phrase}`, async () => {
      const texte = await ecranDevis(c.id)
      const lu = `marqueur onduleur_repris : ${dire(m1.marqueur)} ; API ${dire(a1, 600)} ; écran : ${texte}`
      if (m1.marqueur === undefined || m1.marqueur === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'marqueur onduleur_repris absent de resultat/ : copie faite avant D-ACAL-217, ou copie non issue de l\'original' }
      if (c.cle === 'convient') {
        const repris = a1.options.some((x) => o.options.includes(x))
        return { verdict: repris ? 'PASS' : 'FAIL', texte_lu: lu, note: repris ? undefined : "l'aperçu de la copie ne porte pas l'onduleur de l'original" }
      }
      const dit = a1.ecarts.some((m) => /onduleur/i.test(m))
      const autre = a1.options.length && !a1.options.some((x) => o.options.includes(x))
      return { verdict: dit && autre ? 'PASS' : (dit || autre ? 'NON_PROUVE' : 'FAIL'), texte_lu: lu, note: "la phrase doit être en français et nommer la raison : à lire sur la capture" }
    })
    await preuve('ACAL2052', `copie ${c.id} (${c.cle}) : relecture après rechargement, marqueur et aperçu identiques`, async () => {
      await page.reload()
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
      const m2 = await marqueur(c.id)
      const a2 = await apercu(c.id)
      const identique = JSON.stringify([m1, a1]) === JSON.stringify([m2, a2])
      return { verdict: identique ? 'PASS' : 'FAIL', texte_lu: `relu : ${dire([m2, a2], 700)}` }
    })
  }
})
