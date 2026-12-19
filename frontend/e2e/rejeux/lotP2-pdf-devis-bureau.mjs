// Lot P2 — devis au bureau (1440 × 900) : ACAL1222 (libellé du choix premium), ACAL1221 (puce des tarifs de référence
// dans les CGV), ACAL1218 (économie annuelle identique du texte au PDF, page 4).
// Compte : un compte de revue de la société de revue. Navigateur : Chromium. Taille : bureau 1440 × 900.
// Dossiers de la copie de revue : DEVIS_PREMIUM (plan : « devis 72 »), DEVIS_CASABLANCA (client de Casablanca, brouillon ; sans
// valeur imposée par le plan : on reprend le même devis), DEVIS_ECONOMIE (plan : 11 204 MAD/an).
// Durée : 2 minutes. Lecture seule : le PDF vient de GET /ventes/devis/<id>/proposal/ (le chemin unique du moteur), le bouton
// « Générer » du dialogue n'est JAMAIS cliqué (le dialogue est fermé par « Annuler »).
import { rejeu, dossier } from './_commun.mjs'
import { pdfParGet, phrasePdf, extrait, dire } from './lotP2-outils.mjs'

const DEVIS_PREMIUM = dossier('DEVIS_PREMIUM', 72)
const DEVIS_CASABLANCA = dossier('DEVIS_CASABLANCA', DEVIS_PREMIUM)
const ECONOMIE = String(dossier('DEVIS_ECONOMIE', 11204))
const motifMontant = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '[  \\u202f\\u00a0 ]?')

const API_DEVIS = (id) => `/api/django/ventes/devis/${id}/`
const PROPOSAL = (id, etude) => `${API_DEVIS(id)}proposal/?pdf_mode=full&include_etude=${etude ? 1 : 0}`

await rejeu('lotP2-pdf-devis-bureau', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, cliquer, ouvrir, api } = outils

  // ── ACAL1222 ── dialogue PDF du devis : libellé du choix premium, puis PDF inchangé.
  await preuve('ACAL1222', `Quand je choisis le format du PDF d'un devis, le choix premium se lit « Devis premium — options, analyse, garanties », sans « 3 pages » (dossier ${DEVIS_PREMIUM})`, async () => {
    await ouvrir('/ventes/devis')
    const ligne = page.locator(`[data-testid="ref-cell-${DEVIS_PREMIUM}"]`).first().locator('xpath=ancestor::tr')
    const present = await ligne.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: null, note: `ligne du devis ${DEVIS_PREMIUM} introuvable dans la liste (filtre ou page) : ouvrir la liste sur ce devis puis relancer` }
    await cliquer(ligne.locator('button[title="Générer le PDF (choix du format)"]'))
    const dialogue = await lire('[role="dialog"]')
    const choix = await page.locator('[role="dialog"] label').filter({ has: page.locator('[role="radio"]') }).first().innerText().catch(() => null)
    const phrase = choix ? choix.replace(/\s+/g, ' ').trim() : null
    const condition = await lire('[data-testid="pdf-etude-condition"]', { delai: 1_500 })
    await cliquer(page.locator('[role="dialog"]').getByRole('button', { name: 'Annuler' }))
    if (!phrase) return { verdict: 'NON_PROUVE', texte_lu: dialogue, note: 'libellé du choix premium non lu' }
    const bon = phrase.includes('Devis premium — options, analyse, garanties') && !/3\s*pages/i.test(phrase)
    const reste = condition && /3 pages/.test(condition) ? ` Reste d'écran : sous « Inclure l'étude », « ${condition} »` : ''
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `choix lu : « ${phrase} ».${reste}`, note: reste ? "le plan vise le LIBELLÉ du choix ; la phrase de condition de l'étude garde « 3 pages » (à décider hors rejeu)" : undefined }
  })

  await preuve('ACAL1222', `Et le PDF premium sans étude reste inchangé : 3 pages (dossier ${DEVIS_PREMIUM})`, async () => {
    const pdf = await pdfParGet(page, PROPOSAL(DEVIS_PREMIUM, false), `lotP2-devis-${DEVIS_PREMIUM}-premium.pdf`)
    if (!pdf.pages) return { verdict: 'NON_PROUVE', texte_lu: phrasePdf(pdf), note: 'PDF non lu (statut, type ou pdftotext)' }
    return { verdict: pdf.pages.length === 3 ? 'PASS' : 'NON_PROUVE', texte_lu: phrasePdf(pdf), note: pdf.pages.length === 3 ? undefined : 'autre nombre de pages : comparer à la version précédente (un PDF isolé ne prouve pas « inchangé »)' }
  })

  // ── ACAL1221 ── CGV d'un brouillon de Casablanca.
  await preuve('ACAL1221', `Sur un brouillon d'un client de Casablanca, la puce des CGV se lit « Tarifs de référence : barème national de l'électricité », plus « barème ONEE/SRM » (dossier ${DEVIS_CASABLANCA})`, async () => {
    const fiche = await api(API_DEVIS(DEVIS_CASABLANCA))
    const ville = JSON.stringify(fiche.corps || {}).match(/casablanca/i)
    const pdf = await pdfParGet(page, PROPOSAL(DEVIS_CASABLANCA, true), `lotP2-devis-${DEVIS_CASABLANCA}-cgv.pdf`)
    if (!pdf.pages) return { verdict: 'NON_PROUVE', texte_lu: phrasePdf(pdf), note: 'PDF non lu' }
    const tout = pdf.pages.join('\n')
    const bonne = extrait(tout, /Tarifs de r[ée]f[ée]rence\s*:?\s*bar[èe]me national de l[’']électricité/i, 30)
    const ancienne = extrait(tout, /ONEE\s*\/\s*SRM/i, 40)
    const lu = `${phrasePdf(pdf)} ; client de Casablanca dans la fiche : ${ville ? 'oui' : 'NON LU'} ; puce : ${bonne ? `« ${bonne} »` : 'absente'} ; « ONEE/SRM » : ${ancienne ? `présent (« ${ancienne} »)` : 'absent'}`
    if (!bonne && !ancienne) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucune puce « Tarifs de référence » dans ce PDF (autre mode, ou CGV non rendues)' }
    if (ancienne) return { verdict: 'FAIL', texte_lu: lu }
    return { verdict: ville ? 'PASS' : 'NON_PROUVE', texte_lu: lu, note: ville ? undefined : "texte conforme, mais le client de ce devis n'est pas lu comme étant de Casablanca : choisir DEVIS_CASABLANCA" }
  })

  // ── ACAL1218 ── la même économie partout, page 4 : facture avec solaire = facture sans − économie.
  await preuve('ACAL1218', `Dans le PDF premium avec étude, page 4, l'économie ${ECONOMIE} MAD/an est la même partout (pas ${ECONOMIE} puis ${Number(ECONOMIE) + 1}) et facture avec solaire = facture sans − économie (dossier ${DEVIS_PREMIUM})`, async () => {
    const pdf = await pdfParGet(page, PROPOSAL(DEVIS_PREMIUM, true), `lotP2-devis-${DEVIS_PREMIUM}-etude.pdf`)
    if (!pdf.pages) return { verdict: 'NON_PROUVE', texte_lu: phrasePdf(pdf), note: 'PDF non lu' }
    const page4 = pdf.pages[3] || ''
    const voisin = Number(ECONOMIE) + 1
    const tout = pdf.pages.join('\n')
    const nbBonnes = (tout.match(new RegExp(motifMontant(ECONOMIE), 'g')) || []).length
    const nbVoisines = (tout.match(new RegExp(motifMontant(voisin), 'g')) || []).length
    const nombres = (texte) => (texte.match(/\d[\d \u202f\u00a0]*\d/g) || []).map((s) => Number(s.replace(/\D/g, ''))).filter((n) => n > 0)
    const ligneSans = page4.split('\n').find((l) => /sans\s+(le\s+)?(solaire|installation)/i.test(l) && /facture/i.test(l))
    const ligneAvec = page4.split('\n').find((l) => /avec\s+(le\s+)?(solaire|installation)/i.test(l) && /facture/i.test(l))
    let calcul = 'lignes « facture sans / avec solaire » non repérées sur la page 4'
    let coherent = null
    if (ligneSans && ligneAvec) {
      const sans = nombres(ligneSans).pop()
      const avec = nombres(ligneAvec).pop()
      coherent = sans !== undefined && avec !== undefined && sans - Number(ECONOMIE) === avec
      calcul = `facture sans = ${sans}, avec = ${avec}, sans − ${ECONOMIE} = ${sans - Number(ECONOMIE)}`
    }
    const lu = `${phrasePdf(pdf)} ; « ${ECONOMIE} » lu ${nbBonnes} fois, « ${voisin} » lu ${nbVoisines} fois ; page 4 ${page4 ? `présente (${dire(extrait(page4, /facture/i, 120))})` : 'ABSENTE'} ; ${calcul}`
    if (!nbBonnes && !nbVoisines) return { verdict: 'NON_PROUVE', texte_lu: lu, note: `ni ${ECONOMIE} ni ${voisin} dans ce PDF : ce n'est pas le devis « avec batterie » du plan (régler DEVIS_PREMIUM / DEVIS_ECONOMIE)` }
    if (nbVoisines) return { verdict: 'FAIL', texte_lu: lu }
    if (!page4) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'pas de page 4 : étude non chiffrée sur ce devis' }
    return { verdict: coherent === false ? 'FAIL' : 'PASS', texte_lu: lu, note: coherent === null ? 'soustraction non vérifiée automatiquement : relire la capture et le PDF' : undefined }
  })
})
