// Lot O2 — ACAL1972 (geste qui CRÉE un brouillon) : « Générer le devis » sur le calepinage 2047, puis la carte « Devis DEV-… créé » avec sa boîte.
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — calepinage 2047 : clic réel »). Taille : bureau 1440 × 900.
// À lancer EN DERNIER (il crée un devis brouillon, listé en fin de run pour être retiré à la main). Aucun envoi, aucune acceptation.
// SANS_ECRITURE=1 l'emporte : le geste n'est alors pas joué (`ecriture`) et la preuve dit NON_PROUVE.
// Durée : 2 minutes.
//
// Constat 17 (2019, 2015) : le devis est bien créé côté serveur (DEV-202612-0085, 0086), mais la carte « Devis créé » n'apparaît pas et le
// bouton reste « Génération du devis… » pendant 30 s. Ce rejeu attend la RÉPONSE réseau, puis l'état affiché : si l'écran ne change pas
// alors que la réponse est arrivée, c'est un FAIL (un défaut possible du produit, jamais masqué).
import { rejeu, dossierFabrique } from './_commun.mjs'
import { aller, rect } from './lotO2-outils.mjs'

// Clé de fabrique `calepinage_sans_devis_lie` (forme dans lotO2-carte.md) ; le 2047 du plan reste le défaut.
const CALEPINAGE = dossierFabrique('calepinage_sans_devis_lie', { variable: 'CALEPINAGE_2047', defaut: 2047 })

await rejeu('lotO2-geste-devis-2047', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, cliquerEtAttendre, ecriture, brouillon } = outils

  await preuve('ACAL1972', 'la carte « Devis DEV-… créé — Voir le devis » apparaît avec une boîte non nulle après le clic réel', async () => {
    return ecriture('Générer le devis (calepinage sans devis lié)', async () => {
      await aller(outils, CALEPINAGE, 'documents')
      await page.locator('[data-testid="cal-bouton-devis"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
      const dejaLie = await page.locator('[data-testid="cal-resynchroniser-devis"]').count()
      if (dejaLie > 0) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'donnée absente : calepinage déjà lié à un devis (« Resynchroniser ») ; le cas doit être sans devis (clé calepinage_sans_devis_lie)' }

      // Le clic envoie « generer-devis » : on attend SA réponse, pas un délai.
      const { parti, statut } = await cliquerEtAttendre('[data-testid="cal-generer-devis"]', { methode: 'POST', motifUrl: /generer-devis/, delai: 90_000 })
      if (!parti) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune requête « generer-devis » partie (confirmation ou blocage devant le clic ?)' }

      // Puis l'état : la carte « Devis créé », ou une demande lisible (confirmation de taille, blocage, refus).
      const carte = page.locator('[data-testid="cal-devis-cree"]').first()
      const apparue = await carte.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false)
      if (!apparue) {
        const bouton = await lire('[data-testid="cal-generer-devis"]', { delai: 2_000 })
        const demande = await lire('[data-testid="cal-devis-bloquants"], [data-testid="cal-devis-confirmation-taille"], [data-testid="cal-devis-existant"], [data-testid="cal-devis-conflit"], [data-testid="cal-devis-refus"]', { delai: 2_000 })
        const lu = `réponse ${statut ?? '?'} ; bouton « ${bouton ?? 'absent'} » ; demande à l'écran : ${demande ?? 'aucune'}`
        brouillon('devis', 'peut-être créé côté serveur', `calepinage ${CALEPINAGE} : réponse ${statut ?? '?'} sans carte « Devis créé » (à vérifier dans la liste des devis)`)
        if (demande) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'une confirmation ou un blocage est lu : la carte « Devis créé » n’est pas attendue tant qu’il n’est pas traité' }
        // La réponse est arrivée, aucune demande n'est posée, et l'écran ne change pas : défaut du produit, pas un manque du rejeu.
        return { verdict: 'FAIL', texte_lu: lu, note: 'la réponse du serveur est arrivée mais la carte « Devis créé » ne s’affiche pas (le bouton reste en génération) : défaut possible du produit' }
      }
      brouillon('devis', 'créé depuis le calepinage', `calepinage ${CALEPINAGE} (« Générer le devis »)`)
      const texte = await lire(carte)
      const boite = await rect(page, '[data-testid="cal-devis-cree"]')
      const lu = `${(texte || '').slice(0, 200)} ; boîte ${boite ? `${boite.w} × ${boite.h} px` : 'nulle'} ; réponse ${statut ?? '?'}`
      const bonne = Boolean(boite && boite.w > 0 && boite.h > 0)
      return { verdict: bonne && /Devis .+ créé/.test(texte || '') ? 'PASS' : 'FAIL', texte_lu: lu }
    })
  })
})
