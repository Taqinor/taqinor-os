// Lot O2 — ACAL1972 (geste qui CRÉE un brouillon) : « Générer le devis » sur le calepinage 2047, puis la carte « Devis DEV-… créé » avec sa boîte.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — calepinage 2047 : clic réel »). Taille : bureau 1440 × 900.
// À lancer EN DERNIER (il crée un devis brouillon, listé en fin de run pour être retiré à la main). Aucun envoi, aucune acceptation.
// Durée : 2 minutes.
import { rejeu, dossier } from './_commun.mjs'
import { aller, rect } from './lotO2-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_2047', 2047)

await rejeu('lotO2-geste-devis-2047', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, cliquer, brouillon } = outils
  await aller(outils, CALEPINAGE, 'documents')

  await preuve('ACAL1972', 'la carte « Devis DEV-… créé — Voir le devis » apparaît avec une boîte non nulle après le clic réel', async () => {
    const dejaLie = await page.locator('[data-testid="cal-resynchroniser-devis"]').count()
    if (dejaLie > 0) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'calepinage déjà lié à un devis (« Resynchroniser ») : rien à générer, le cas doit être sans devis' }
    await cliquer('[data-testid="cal-generer-devis"]')
    const carte = page.locator('[data-testid="cal-devis-cree"]').first()
    const apparue = await carte.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false)
    if (!apparue) {
      const demande = await lire('[data-testid="cal-devis-bloquants"], [data-testid="cal-devis-confirmation-taille"], [data-testid="cal-devis-existant"], [data-testid="cal-devis-conflit"], [data-testid="cal-devis-refus"]', { delai: 2_000 })
      return { verdict: 'NON_PROUVE', texte_lu: demande, note: 'la carte « Devis créé » ne s’est pas affichée (une confirmation ou un blocage est lu ci-contre)' }
    }
    brouillon('devis', 'créé depuis le calepinage', `calepinage ${CALEPINAGE} (« Générer le devis »)`)
    const texte = await lire(carte)
    const boite = await rect(page, '[data-testid="cal-devis-cree"]')
    const lu = `${(texte || '').slice(0, 200)} ; boîte ${boite ? `${boite.w} × ${boite.h} px` : 'nulle'}`
    const bonne = Boolean(boite && boite.w > 0 && boite.h > 0)
    return { verdict: bonne && /Devis .+ créé/.test(texte || '') ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
