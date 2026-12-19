// Lot A — production unique (calepinage 1953) puis refus sans motif (calepinage 1934), fenêtre bureau 1440 x 900.
// Compte attendu : un compte de relecteur DIFFÉRENT de l'auteur du calepinage 1934 (condition du plan, ACAL1424) et
// qui porte le droit d'approuver ; le plan ne nomme pas de compte `rev_*`. Si le compte est l'auteur, le bouton
// « Refuser » n'existe pas : la preuve le dit (NON_PROUVE) au lieu de conclure.
// Ordre : lecture de 1953, puis le seul geste du script : « Refuser » sans motif sur 1934 (le serveur répond 400, aucun
// refus n'est enregistré ; le geste passe par ecriture() : non joué sous SANS_ECRITURE=1). Tâches : ACAL1418, ACAL1424.
import { rejeu, dossier } from './_commun.mjs'
import { toutesVraies } from './lotA-outils.mjs'

const PRODUCTION = dossier('CALEPINAGE_PROD', 1953)
const APPROBATION = dossier('CALEPINAGE_APPROB', 1934)

await rejeu('lotA-production-approbation-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquerEtAttendre, ouvrir, ecriture }) => {
  await ouvrir(`/calepinage/${PRODUCTION}?mode=expert`)

  await preuve('ACAL1418', 'trois chiffres de production sur le même écran : carte Recommandation, Total « Production estimée », « Année 1 » (4 636 kWh/an servi)', async () => {
    const total = await lire('#rp9-areas-total-prod')
    const annee1 = await lire(page.getByText(/Année 1/).first())
    const recommandation = await lire(page.getByText(/Recommandation/).first().locator('xpath=ancestor::*[self::section or self::div][1]'))
    const nombre = (t) => ((t || '').match(/\d[\d\s\u00a0\u202f]*\d\s*kWh\s*\/\s*an/) || [null])[0]
    const trois = [nombre(recommandation), nombre(total), nombre(annee1)]
    const lu = `Recommandation : ${trois[0]} ; Total Production estimée : ${trois[1]} ; Année 1 : ${trois[2]}`
    const norm = trois.map((t) => (t || '').replace(/[\s\u00a0\u202f]/g, ''))
    if (trois.some((t) => t === null)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'un des trois chiffres n\'a pas été trouvé (repère incertain : la carte Recommandation n\'a pas de data-testid relevé)' }
    return toutesVraies([norm[0] === norm[1], norm[1] === norm[2]], lu)
  })

  await ouvrir(`/calepinage/${APPROBATION}?onglet=approbation`)

  // Texte RÉEL du refus (services/approbation.py, rendu par Approbation.jsx sous « Motif », testid calx349-erreur-motif) :
  // « Un refus d'approbation exige un motif : dites ce qui est à reprendre. » — le plan citait « Dites pourquoi vous refusez »
  // (ancienne formule : ce n'est plus le texte du produit).
  await preuve('ACAL1424', '« Refuser » sans motif : un seul message « Un refus d\'approbation exige un motif… » sous le champ Motif, aucun bandeau « à corriger : motif »', () => ecriture('« Refuser » sans motif (le serveur répond 400, rien n\'est enregistré)', async () => {
    const refuser = page.getByTestId('calx349-refuser')
    if (!(await refuser.isVisible({ timeout: 8_000 }).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: await lire(page.getByTestId('calx349-panneau')), note: 'bouton « Refuser » absent : droit calepinage_approuver manquant sur ce compte' }
    }
    const envoi = await cliquerEtAttendre(refuser, { motifUrl: /\/calepinages\/\d+\/approbation\//, methode: 'POST' })
    const sousChamp = await lire(page.getByTestId('calx349-erreur-motif'), { delai: 8_000 })
    const panneau = (await lire(page.getByTestId('calx349-panneau'))) || ''
    const phrase = /Un refus d.approbation exige un motif\s*:\s*dites ce qui est à reprendre/
    const occurrences = (panneau.match(new RegExp(phrase.source, 'g')) || []).length
    const bandeau = /à corriger/i.test(panneau)
    if (sousChamp === null) return { verdict: 'NON_PROUVE', texte_lu: panneau.slice(0, 300), note: `aucun message sous le champ Motif (POST parti : ${envoi.parti}, statut ${envoi.statut})` }
    return toutesVraies([envoi.statut === 400, phrase.test(sousChamp), occurrences === 1, !bandeau],
      `POST approbation : statut ${envoi.statut} ; sous le champ Motif : « ${sousChamp} » ; phrase vue ${occurrences} fois dans le panneau ; bandeau « à corriger » présent : ${bandeau}`)
  }))
})
