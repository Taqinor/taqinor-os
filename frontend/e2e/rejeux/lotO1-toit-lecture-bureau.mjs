// Lot O1 — écran Toit en lecture seule, bureau 1440 x 900 (aucune écriture, aucun brouillon).
// Compte : celui que nomment les lignes du plan (parcours PA2.3 / PA2.4), donné par l'environnement.
// Dossiers : défauts = numéros de la copie de revue cités par le plan ; jumeaux de ACAL1900 par variable.
// Preuves : ACAL1900 (lecture), ACAL1918, ACAL1919, ACAL1920, ACAL1924, ACAL1925, ACAL1945.
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { aJuger, egaux, fixerTheme, lireMotif, ouvrirCal, premierEntier, texteBrut } from './lotO1-aide.mjs'

const CIBLE_5 = dossier('CAL_CIBLE5_16', 2052) // ACAL1900 : cible 5, 16 modules enregistrés
const PLAT_10X7 = dossierFabrique('toit_10x7', { variable: 'CAL_PLAT_10X7', defaut: 2045 }) // ACAL1918, 1919, 1945
const REOUVERT = dossier('CAL_ROUVERT', 2050) // ACAL1920
const COTES = dossier('CAL_COTES', 2057) // ACAL1924
const PAN_MODULE = dossier('CAL_PAN_MODULE', 2063) // ACAL1925
// ACAL1900 : dossiers jumeaux (clés de la fabrique, ou variables d'environnement) ; null = NON_PROUVE, le script continue
const JUMEAUX = [['60', dossierFabrique('jumeau_60_panneaux', { variable: 'CAL_JUMEAU_60' })], ['27', dossierFabrique('jumeau_27_panneaux', { variable: 'CAL_JUMEAU_27' })]]

/** Nombre de panneaux POSÉS que dit la note du constructeur (optimizer.ts) : « N posés / … » (devis), « On pose N panneaux » ou « … On pose N ». */
function poseeDeLaNote(note) {
  const m = /(\d[\d\s\u00a0\u202f]*)\s+posés/.exec(note || '') || /On pose\s+(\d[\d\s\u00a0\u202f]*)(?:\s+panneaux|\.)/.exec(note || '')
  return m ? premierEntier(m[1]) : null
}

await rejeu('lotO1-toit-lecture-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  // ACAL1900 — le compteur lu après rechargement est le même partout : barre de résumé, note du constructeur.
  const compteurs = async (etiquette, id) => {
    await ouvrirCal(ouvrir, page, id, { etape: 'panneaux' })
    await page.reload()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    // La note et le résumé se peignent après le chargement : on attend qu'ils portent leur texte (jamais un délai aveugle).
    await page.waitForFunction(() => {
      const r = document.querySelector('[data-testid="cal-resume-panneaux"]')
      const n = document.getElementById('rp9-need-note')
      return !!r && /\d/.test(r.textContent || '') && !!n && (n.textContent || '').trim().length > 0
    }, null, { timeout: 30_000 }).catch(() => {})
    const resume = await lire(page.getByTestId('cal-resume-panneaux'))
    const note = await texteBrut(page, '#rp9-need-note')
    const pose = await lireMotif(page, lire, /Pose actuelle\s*:/)
    const lu = `résumé « ${resume} » ; note « ${note} » ; pose « ${pose} »`
    const verdict = egaux(premierEntier(resume), poseeDeLaNote(note), lu)
    return { ...verdict, note: `${etiquette} : ${verdict.verdict === 'PASS' ? 'même nombre en tête et dans la note' : 'comparer le nombre du résumé et celui de la note'}` }
  }
  await preuve('ACAL1900', 'après rechargement, le compteur de panneaux (16, cible 5) est le même en tête et dans la note du constructeur', () => compteurs('dossier cible 5', CIBLE_5))
  for (const [nombre, id] of JUMEAUX) {
    await preuve('ACAL1900', `jumeau à ${nombre} panneaux : même nombre en tête et dans la note`, async () => {
      if (!id) return { verdict: 'NON_PROUVE', texte_lu: null, note: `variable CAL_JUMEAU_${nombre} absente : donner le calepinage jumeau à ${nombre} panneaux` }
      return compteurs(`jumeau ${nombre}`, id)
    })
  }

  // ACAL1918 / ACAL1919 — « Comparer les poses » (Expert, vue Plan) : pas de ligne en double ; la ligne « Recommandé » = le nombre posé.
  await ouvrirCal(ouvrir, page, PLAT_10X7, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  const lignes = async () => {
    await cliquer(page.getByText('Comparer les poses', { exact: true }))
    await page.locator('#rp9-compare tr').first().waitFor({ state: 'visible', timeout: 15_000 })
    return page.locator('#rp9-compare tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim())))
  }
  let tableau = null
  const lire_tableau = async () => { if (!tableau) tableau = await lignes(); return tableau }
  await preuve('ACAL1918', 'Comparer les poses : aucune ligne en double', async () => {
    const t = await lire_tableau()
    const textes = t.map((cellules) => cellules.join(' | '))
    const doublons = textes.length - new Set(textes).size
    return { verdict: doublons === 0 ? 'PASS' : 'FAIL', texte_lu: `${textes.length} lignes, ${doublons} doublon(s) : ${textes.slice(0, 6).join(' // ')}` }
  })
  await preuve('ACAL1919', 'la ligne « Recommandé » porte le nombre de panneaux posé', async () => {
    const t = await lire_tableau()
    const reco = t.find((cellules) => /Recommandé/.test(cellules.join(' ')))
    const note = await texteBrut(page, '#rp9-need-note')
    const posees = poseeDeLaNote(note)
    const lu = `ligne « ${reco ? reco.join(' | ') : 'introuvable'} » ; note « ${note} »`
    const v = egaux(reco ? premierEntier(reco[1]) : null, posees, lu)
    return { ...v, note: 'les cartes sous la recommandation (un seul nombre cité) : à juger par un relecteur sur la capture' }
  })

  // ACAL1920 — un calepinage rouvert : la barre d'état n'annonce pas « pan existant … ses modules ne se modifient pas ».
  await ouvrirCal(ouvrir, page, REOUVERT, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  await preuve('ACAL1920', 'calepinage rouvert : la barre d\'état ne dit pas « pan existant … »', async () => {
    const statut = await texteBrut(page, '#rp9-status')
    if (statut === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const ok = !/pan existant/i.test(statut)
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `barre d'état : « ${statut} » (${statut ? 'non vide' : 'vide'})` }
  })

  // ACAL1924 — outil Sélection : quatre cotes lisibles (jugement à l'œil sur la capture 1440 x 900).
  await ouvrirCal(ouvrir, page, COTES, { etape: 'toit', onglet: 'plan' })
  await preuve('ACAL1924', 'outil Sélection sur le toit : quatre cotes lisibles', async () => {
    const outil = page.getByRole('button', { name: /^S[ée]lection$/ })
    if (await outil.count()) await cliquer(outil).catch(() => {})
    // La barre d'état dit l'outil actif dès qu'il est pris : on attend ce texte (pas de délai aveugle).
    await page.waitForFunction(() => ((document.getElementById('rp9-status') || {}).textContent || '').trim().length > 0, null, { timeout: 8_000 }).catch(() => {})
    return aJuger(`barre d'état : « ${await texteBrut(page, '#rp9-status')} »`, 'les quatre cotes du toit sont lisibles, sans chevauchement')
  })

  // ACAL1925 — Expert : l'étiquette est AU-DESSUS du champ et le sélecteur « Module du pan » est dans le panneau (clair puis sombre).
  await ouvrirCal(ouvrir, page, PAN_MODULE, { etape: 'toit', onglet: 'plan', mode: 'expert' })
  // Le sélecteur est DANS l'étiquette (zones.ts : <label>Module du pan<select/></label>, colonne) : la boîte de l'étiquette
  // englobe donc le champ. On mesure le TEXTE de l'étiquette (Range) contre la boîte du <select>.
  const geometrie = () => page.evaluate(() => {
    const l = document.querySelector('label[for="rp9-pan-module-select"]')
    const sel = document.getElementById('rp9-pan-module-select')
    if (!l || !sel) return null
    const texte = [...l.childNodes].find((n) => n.nodeType === 3 && /Module du pan/.test(n.textContent || ''))
    if (!texte) return null
    const r = document.createRange()
    r.selectNodeContents(texte)
    const t = r.getBoundingClientRect()
    const c = sel.getBoundingClientRect()
    if (!c.width || !t.width) return null
    const f = (b) => `x ${Math.round(b.x)}, y ${Math.round(b.y)}, largeur ${Math.round(b.width)} px, hauteur ${Math.round(b.height)} px`
    return { dessus: t.y + t.height <= c.y + 2, lu: `texte de l'étiquette : ${f(t)} ; champ : ${f(c)}` }
  })
  for (const theme of ['light', 'dark']) {
    await preuve('ACAL1925', `thème ${theme === 'light' ? 'clair' : 'sombre'} : étiquette au-dessus du champ « Module du pan »`, async () => {
      await fixerTheme(page, theme)
      await page.locator('#rp9-pan-module-select').first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
      const g = await geometrie()
      if (!g) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'sélecteur « Module du pan » (#rp9-pan-module-select) non affiché sur ce dossier' }
      return { verdict: g.dessus ? 'PASS' : 'FAIL', texte_lu: g.lu, note: 'aspect clair/sombre : à juger sur la capture' }
    })
  }
  await fixerTheme(page, 'light')

  // ACAL1945 — étape Toit en Guidé : aucun panneau rendu sur la carte ; étape Panneaux : ils reviennent (WebGL, pas de DOM).
  await ouvrirCal(ouvrir, page, PLAT_10X7, { etape: 'toit' })
  await preuve('ACAL1945', 'étape Toit (Guidé) : aucun panneau rendu', async () => aJuger(`résumé « ${await lire(page.getByTestId('cal-resume-panneaux'))} »`, 'aucun panneau posé n\'est dessiné sur le toit'))
  await ouvrirCal(ouvrir, page, PLAT_10X7, { etape: 'panneaux' })
  await preuve('ACAL1945', 'étape Panneaux : les panneaux sont dessinés', async () => aJuger(`résumé « ${await lire(page.getByTestId('cal-resume-panneaux'))} »`, 'les panneaux posés sont dessinés'))
})
