// Lot P4 — Résultats, Électrique, Pompage et Documents d'un calepinage, au bureau, en lecture seule.
// ACAL490 : aucune. ACAL1031 : ACAL700, 703, 709 (Production), ACAL737, 1188, 858, 864, 865, 935 (Électrique),
// ACAL792, 813 (Batterie, Optimiser), ACAL807, 815, 821 (Pompage), ACAL726, 942, 938 (Documents, Masse et lestage).
// Compte : un compte de la société de revue. Taille : bureau 1440 × 900. Durée : environ 6 minutes.
// Aucune simulation lancée, aucun enregistrement, aucun envoi : seules les LECTURES de l'écran sont prouvées ;
// les gestes qui écrivent (relancer, enregistrer une fenêtre, joindre) sont dans la carte, rubrique « Non automatisables ».
import { rejeu, dossier } from './_commun.mjs'
import { aller, texte, tout, panneau, presentOuNon, rect } from './lotP4-outils.mjs'

const INCOMPLET = dossier('CALEPINAGE_INCOMPLET', 2004) // société neuve : résultat « au plus » (ACAL700)
const COMPLET = dossier('CALEPINAGE_COMPLET', 2013) // simulé complet, avec consommation (ACAL703, 709)
const INDUSTRIEL = dossier('CALEPINAGE_INDUSTRIEL', 1962) // ratio onduleur élevé (ACAL737)
const BATTERIE = dossier('CALEPINAGE_BATTERIE', 2013) // batterie du stock (ACAL792)
const POMPAGE = dossier('CALEPINAGE_POMPAGE', 2041) // champ agricole avec réservoir (ACAL807, 815, 821)
const SOL = dossier('CALEPINAGE_CHAMP_SOL', 1960) // champ au sol (ACAL813)
const MICRO = dossier('CALEPINAGE_MICRO_ONDULEURS', 1969) // micro-onduleurs, plafond d'injection (ACAL1188)
const SANS_ONDULEUR = dossier('CAL_SANS_ONDULEUR', 2043) // sans onduleur désigné (ACAL858, 935)
const PAN_VIDE = dossier('CALEPINAGE_PAN_VIDE', 2003) // un pan sans module (ACAL864)
const SANS_SIMULATION = dossier('CALEPINAGE_SANS_SIMULATION', 1952) // conception enregistrée, calcul absent (ACAL942)
const LESTAGE = dossier('CALEPINAGE_LESTAGE', 2003) // paramètres de lestage manquants (ACAL938)

await rejeu('lotP4-resultats-pompage', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, cliquer } = outils

  // ── Production ──
  await aller(outils, INCOMPLET, { onglet: 'production' })
  await preuve('ACAL700', 'résultat incomplet : « au plus », « C\'est un plafond », « Pour un résultat complet » avec « Renseigner »', async () => {
    const lu = await panneau(page)
    const mots = ['au plus', "C'est un plafond", 'Pour un résultat complet', 'Renseigner']
    const manquants = mots.filter((m) => !(lu || '').includes(m))
    return manquants.length === 0 ? { verdict: 'PASS', texte_lu: lu.slice(0, 600) } : presentOuNon(lu, /^$/, `mots non lus : ${manquants.join(', ')} (société neuve requise : CALEPINAGE_INCOMPLET)`)
  })
  await aller(outils, COMPLET, { onglet: 'production' })
  await preuve('ACAL709', 'tuile « De la consommation » : un pourcentage, ou « non calculée » avec son motif', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /De la consommation[\s\S]{0,60}(\d+\s*%|non calculée)/, 'tuile non lue (courbe de charge requise : CALEPINAGE_COMPLET)')
  })
  await preuve('ACAL700', 'résultat complet : plus de « C\'est un plafond »', async () => {
    const lu = await panneau(page)
    if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return /C'est un plafond/.test(lu) ? { verdict: 'FAIL', texte_lu: lu.slice(0, 600) } : { verdict: 'PASS', texte_lu: lu.slice(0, 600) }
  })
  await aller(outils, COMPLET, { onglet: 'pertes' })
  await preuve('ACAL703', 'pastille « inhabituel » (texte) et « Dans la plage habituelle » sous le total des pertes', async () => {
    const lu = await panneau(page)
    const a = /inhabituel/.test(lu || '')
    const b = /Dans la plage habituelle/.test(lu || '')
    if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: a && b ? 'PASS' : 'NON_PROUVE', texte_lu: `« inhabituel » lu=${a} ; « Dans la plage habituelle » lu=${b} ; ${lu.slice(0, 400)}`, ...(a && b ? {} : { note: 'bande de pertes servie requise sur ce dossier' }) }
  })

  // ── Électrique ──
  await aller(outils, INDUSTRIEL, { onglet: 'verdict-electrique', expert: true })
  await preuve('ACAL737', 'expert, Électrique : histogramme d\'écrêtage et phrase « x % de l\'énergie des panneaux est perdue : l\'onduleur plafonne à y kW »', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /de l'énergie des panneaux est perdue\s*:\s*l'onduleur plafonne à/, 'phrase non lue (calepinage à ratio élevé, simulation fraîche requis)')
  })
  await aller(outils, MICRO, { onglet: 'raccordement', expert: true })
  await preuve('ACAL1188', 'Raccordement : « Limitation de l\'injection » avec son statut et le champ « Dispositif qui limite l\'injection »', async () => {
    const lu = await panneau(page)
    const ok = /Limitation de l'injection/.test(lu || '') && /Dispositif qui limite l'injection/.test(lu || '')
    if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: ok ? 'PASS' : 'NON_PROUVE', texte_lu: lu.slice(0, 600), ...(ok ? {} : { note: 'champ à micro-onduleurs et plafond 0 kW requis (CALEPINAGE_MICRO_ONDULEURS)' }) }
  })
  await aller(outils, SANS_ONDULEUR, { etape: 'electrique' })
  await preuve('ACAL858', '« Prêt à envoyer ? » : « matériel non désigné » signalé, plus de « Publiable » seul', async () => {
    const lu = await texte(page, '[data-testid="cal-pret-a-envoyer"]')
    return presentOuNon(lu, /matériel non désigné|Matériel non désigné/i, 'ligne non lue (calepinage sans onduleur désigné requis : CAL_SANS_ONDULEUR)')
  })
  await preuve('ACAL865', 'panneau « Prêt à envoyer ? » en tête de l\'étape Électrique : « n points à régler » ou « Prêt à envoyer », boutons « Régler »', async () => {
    const lu = await texte(page, '[data-testid="cal-pret-a-envoyer"]')
    const regler = await page.getByRole('button', { name: /^Régler/ }).count()
    const res = presentOuNon(lu, /\d+ points? à régler|Prêt à envoyer/, 'panneau non lu')
    return { ...res, texte_lu: res.texte_lu ? `${res.texte_lu} ; boutons « Régler » : ${regler}` : null }
  })
  await preuve('ACAL935', 'résumé de l\'affectation : mêmes mots que le cadre de génération (« À compléter : N points » / « Bloquant : N » / « Prêt »)', async () => {
    const lu = await tout(page)
    return presentOuNon(lu, /À compléter : \d+ points?|Bloquant : \d+|Prêt\b/, 'libellé d\'état non lu ; la comparaison avec le cadre « Générer le devis » est un geste d\'écriture : non rejoué')
  })
  await aller(outils, PAN_VIDE, { etape: 'electrique' })
  await preuve('ACAL864', 'contrôle orange « le pan … n\'a aucun panneau »', async () => {
    const lu = await tout(page)
    return presentOuNon(lu, /n'a aucun panneau/, 'aucun pan vide sur ce dossier (CALEPINAGE_PAN_VIDE)')
  })

  // ── Batterie, Optimiser ──
  await aller(outils, BATTERIE, { onglet: 'batterie', expert: true })
  await preuve('ACAL792', 'stratégie « Décalage horaire » : fenêtres de charge et de décharge, « Ajouter une fenêtre » (lecture ; l\'enregistrement n\'est pas rejoué)', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /Décalage horaire[\s\S]*Ajouter une fenêtre|Ajouter une fenêtre[\s\S]*Décalage horaire/, 'stratégie à choisir sur ce dossier : la sélection écrit dans le brouillon, non rejouée')
  })
  await aller(outils, SOL, { onglet: 'optimiser', expert: true })
  await preuve('ACAL813', '« Optimiser pour le mois de » : liste de 12 mois et « Toute l\'année » par défaut (lecture ; le balayage n\'est pas lancé)', async () => {
    const lu = await panneau(page)
    const liste = page.getByLabel(/Optimiser pour le mois de/i).first()
    const options = (await liste.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false)) ? await liste.locator('option').allInnerTexts().catch(() => []) : []
    const ok = /Optimiser pour le mois de/.test(lu || '')
    return { verdict: ok && options.length >= 13 ? 'PASS' : 'NON_PROUVE', texte_lu: `options : ${options.join(' | ') || '(liste non lue)'} ; ${(lu || '').slice(0, 300)}`, ...(ok && options.length >= 13 ? {} : { note: 'liste non lue sous forme de <select> : à relire sur la capture' }) }
  })

  // ── Pompage ──
  await aller(outils, POMPAGE, { onglet: 'pompage', expert: true })
  await preuve('ACAL807', 'onglet Pompage : carte « Réservoir jour par jour » (ou son motif d\'absence)', async () => {
    const lu = await texte(page, '[data-testid="cal-pompage-panel"]') ?? await panneau(page)
    return presentOuNon(lu, /Réservoir jour par jour/, 'carte non lue (calepinage agricole avec réservoir et calcul fait : CALEPINAGE_POMPAGE)')
  })
  await preuve('ACAL815', 'deux cartes EMPILÉES « Pompage direct » et « Avec le réservoir »', async () => {
    const lu = await texte(page, '[data-testid="cal-pompage-comparaison"]')
    if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'comparaison absente : réservoir et heures de demande requis' }
    const direct = await rect(page, 'text=/Pompage direct/')
    const avec = await rect(page, 'text=/Avec le réservoir/')
    const empile = direct && avec && avec.y > direct.y && Math.abs(avec.x - direct.x) < 40
    return { verdict: /Pompage direct/.test(lu) && /Avec le réservoir/.test(lu) && empile ? 'PASS' : 'FAIL', texte_lu: `${lu.slice(0, 300)} ; direct=${JSON.stringify(direct)} réservoir=${JSON.stringify(avec)}` }
  })
  await preuve('ACAL821', 'groupe « Plusieurs pompes sur ce variateur » avec « Ajouter une pompe » (lecture ; la ligne de verdict suit un calcul non lancé ici)', async () => {
    const lu = await texte(page, '[data-testid="cal-pompage-panel"]') ?? await panneau(page)
    const ligne = await texte(page, '[data-testid="cal-pompage-pompes"]', 2_000)
    const res = presentOuNon(lu, /Plusieurs pompes sur ce variateur/, 'groupe non lu (variateur retenu requis)')
    return { ...res, texte_lu: res.texte_lu ? `${res.texte_lu} ; ligne cal-pompage-pompes : « ${ligne} »` : null }
  })

  // ── Documents, lestage ──
  await aller(outils, COMPLET, { onglet: 'documents' })
  await preuve('ACAL726', 'Documents : « Joindre la carte de chaleur » (lecture ; rien n\'est joint)', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /Joindre la carte de chaleur/, 'bouton non lu (carte de chaleur calculée requise)')
  })
  await aller(outils, SANS_SIMULATION, { onglet: 'documents' })
  await preuve('ACAL942', 'Documents : « Conception enregistrée — il manque le calcul : lancez la simulation dans l\'onglet Production. »', async () => {
    const lu = await panneau(page)
    return presentOuNon(lu, /Conception enregistrée — il manque le calcul/, 'motif non lu (conception enregistrée sans résultat requise)')
  })
  await aller(outils, LESTAGE, { onglet: 'masse-lestage', expert: true })
  await preuve('ACAL938', '« Aller aux réglages de lestage » ouvre /calepinage/reglages#<ancre> (lecture de la page, aucune écriture)', async () => {
    const lien = page.getByRole('link', { name: /Aller aux réglages de lestage/i }).or(page.getByRole('button', { name: /Aller aux réglages de lestage/i })).first()
    if (!(await lien.waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'lien non trouvé (paramètres de lestage manquants requis : CALEPINAGE_LESTAGE)' }
    }
    await cliquer(lien)
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
    const url = page.url()
    const ancre = new URL(url).hash.replace(/^#/, '')
    const visible = ancre ? await page.locator(`[id="${ancre}"]`).first().isVisible().catch(() => false) : false
    return { verdict: /\/calepinage\/reglages/.test(url) && ancre && visible ? 'PASS' : 'FAIL', texte_lu: `adresse : ${url.replace(/^https?:\/\/[^/]+/, '')} ; champ ancré visible : ${visible}` }
  })
})
