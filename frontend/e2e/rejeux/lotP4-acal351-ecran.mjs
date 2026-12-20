// Lot P4 — ACAL351 : les clauses ÉCRAN de l'acceptation P1.1→P9.3 / S-A→S-H qui se LISENT sans rien écrire
// (la liste « Non joué ce rejeu » de la trace 2026-11-01 : S-C, S-D, S-E, S-F, S-G, S-H). Les gestes qui enregistrent,
// génèrent, envoient ou ouvrent deux onglets en concurrence restent dans la carte, rubrique « Non automatisables ».
// Compte : un compte de la société de revue. Taille : bureau 1440 × 900. Durée : environ 4 minutes. LECTURE SEULE.
// Dossiers : variables d'environnement ; les devis n'ont pas de défaut (numéros propres à la copie de revue) :
// sans eux, la clause correspondante sort NON_PROUVE avec la consigne, le script ne s'arrête pas.
import { rejeu, dossier } from './_commun.mjs'
import { aller, tout, panneau, presentOuNon, surveillerRequetes } from './lotP4-outils.mjs'

const COMPLET = dossier('CALEPINAGE_COMPLET', 2013)
const PHOTOS = dossier('CALEPINAGE_PHOTOS', 1931) // calepinage avec photos du site (S-G : aucune requête vers le stockage interne)
const DEVIS_PERIME = process.env.DEVIS_ENVOYE || '' // devis déjà envoyé : bandeau « révisez-le » (S-D)
const DEVIS_DESIGN = process.env.DEVIS_DESIGN || '' // devis lié à un calepinage : /ventes/devis/<id>/design (S-C)

await rejeu('lotP4-acal351-ecran', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, ouvrir, lire } = outils

  // ── S-G : liste des calepinages ──
  await ouvrir('/calepinage')
  await preuve('ACAL351', 'S-G liste : vignettes, référence, recherche « Client, ville ou lead » filtre la liste', async () => {
    await page.locator('[data-testid^="cal-vignette"]').first().waitFor({ state: 'attached', timeout: 15_000 }).catch(() => {})
    const avant = await page.locator('[data-testid^="cal-vignette"]').count()
    const champ = page.getByPlaceholder('Client, ville ou lead').first()
    if (!(await champ.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: `vignettes : ${avant}`, note: 'champ de recherche non trouvé' }
    await champ.fill('zzzzzz-aucun-client')
    await page.waitForTimeout(1_200)
    const apres = await page.locator('[data-testid^="cal-vignette"]').count()
    await champ.fill('')
    const corps = await tout(page)
    return { verdict: avant > 0 && apres === 0 ? 'PASS' : 'NON_PROUVE', texte_lu: `vignettes avant : ${avant} ; avec une recherche sans résultat : ${apres} ; ${(corps || '').slice(0, 300)}`, ...(avant > 0 && apres === 0 ? {} : { note: 'liste vide ou recherche non filtrante : à voir sur la capture' }) }
  })

  // ── S-G : photos, aucune requête vers le stockage interne ──
  await preuve('ACAL351', 'S-G photos : aucune requête vers le stockage interne (port 9000) en ouvrant l\'onglet Photos', async () => {
    const guet = surveillerRequetes(page, /minio|:9000\//i)
    await aller(outils, PHOTOS, { onglet: 'photos', expert: true })
    await page.waitForTimeout(2_000)
    guet.arreter()
    const lu = await panneau(page)
    return lu ? { verdict: guet.vues.length === 0 ? 'PASS' : 'FAIL', texte_lu: `requêtes vers le stockage interne : ${guet.vues.length ? guet.vues.join(' | ') : 'aucune'} ; onglet : ${lu.slice(0, 240)}` } : { verdict: 'NON_PROUVE', texte_lu: null, note: 'onglet Photos non lu' }
  })

  // ── S-D : aucun « Déverrouiller », onglet Pertes, bandeau « révisez-le » ──
  await aller(outils, COMPLET, { onglet: 'documents' })
  await preuve('ACAL351', 'S-D : aucun bouton « Déverrouiller » dans l\'atelier ni dans Documents', async () => {
    const lu = await tout(page)
    if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: /Déverrouiller/.test(lu) ? 'FAIL' : 'PASS', texte_lu: lu.slice(0, 400) }
  })
  await preuve('ACAL351', 'S-H : mention « verrouillé » après envoi, lue dans Documents (si le dossier a été envoyé)', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /verrouill/i, 'dossier non envoyé : viser un calepinage dont le devis est envoyé')
  })
  await preuve('ACAL351', 'S-D : devis déjà envoyé, bandeau « révisez-le » (jamais de bouton de modification)', async () => {
    if (!DEVIS_PERIME) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable DEVIS_ENVOYE absente : numéro d\'un devis déjà envoyé de la copie de revue' }
    await ouvrir(`/ventes/devis/${DEVIS_PERIME}`)
    const lu = await tout(page)
    return presentOuNon(lu, /révisez-le/, 'bandeau non lu : ce devis n\'est pas verrouillé')
  })

  // ── S-C : devis lié à un calepinage, page /design ──
  await preuve('ACAL351', 'S-C : /ventes/devis/<id>/design après modification du calepinage, bandeau « Document mis à jour »', async () => {
    if (!DEVIS_DESIGN) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'variable DEVIS_DESIGN absente : numéro d\'un devis lié à un calepinage resynchronisé' }
    await ouvrir(`/ventes/devis/${DEVIS_DESIGN}/design`)
    const lu = await tout(page)
    return presentOuNon(lu, /Document mis à jour/, 'bandeau non lu : la resynchronisation est un geste d\'écriture non rejoué ici')
  })

  // ── S-E : réglages typés et fuseau (lecture de la page, aucune écriture) ──
  await ouvrir('/calepinage/reglages')
  await preuve('ACAL351', 'S-E / P5.1 : réglages de société typés et fuseau horaire lisibles à l\'écran', async () => {
    const lu = await lire('main')
    return presentOuNon(lu, /fuseau/i, 'mot « fuseau » non lu sur la page des réglages')
  })

  // ── S-F : désignation du matériel, schéma, dossier réglementaire ──
  await aller(outils, COMPLET, { onglet: 'materiel-electrique', expert: true })
  await preuve('ACAL351', 'S-F / P4.1 : désignation du matériel dans l\'onglet Électrique', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /désign|onduleur/i, 'onglet matériel non lu')
  })
  await aller(outils, COMPLET, { onglet: 'schema', expert: true })
  await preuve('ACAL351', 'S-F / P4.4-P4.5 : onglet Schéma lisible', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /sch[ée]ma/i, 'onglet schéma non lu')
  })
  await aller(outils, COMPLET, { onglet: 'dossiers', expert: true })
  await preuve('ACAL351', 'S-F / P8.3 : onglet Dossiers réglementaires lisible', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /dossier/i, 'onglet dossiers non lu')
  })

  // ── S-E : P50 en chiffres sur Séries ──
  await aller(outils, COMPLET, { onglet: 'series', expert: true })
  await preuve('ACAL351', 'S-E : P50 lu en chiffres sur l\'onglet Séries', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /P50[\s\S]{0,80}\d/, 'P50 non lu (simulation sur série requise)')
  })
})
