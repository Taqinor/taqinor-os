// Lot B — étape Panneaux (guidé) + lectures d'API de la taille et du schéma. Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1500 (API cible-factures), ACAL1507 (API schéma PDF A3), ACAL1517, ACAL1514, ACAL1510, ACAL1502.
// Dossiers par défaut (copie de revue) : 1962 (lead industriel), 1969 (lead résidentiel), 1959.
//   CALEPINAGE_INDUSTRIEL=1962  CALEPINAGE_RESIDENTIEL=1969  CALEPINAGE_PLEIN_TOIT=1959
//   CALEPINAGE_TOIT_ETROIT  (sans défaut : lead 1 200 MAD/mois, toit plat 3 × 1,5 m posé par le Guide)
//   CALEPINAGE_TOIT_4PANS   (sans défaut : toit à 4 pans 12 × 9 m, Tanger)
// Ordre : lectures d'API, puis écrans en lecture seule ; le seul geste (clic « Couvrir la facture », ACAL1514) est le dernier.
import { rejeu, dossier } from './_commun.mjs'
import { pivot, optionnel, urlAtelier, dossierAbsent, nu, espionConsole } from './lotB-outils.mjs'

const INDUSTRIEL = dossier('CALEPINAGE_INDUSTRIEL', 1962)
const RESIDENTIEL = dossier('CALEPINAGE_RESIDENTIEL', 1969)
const PLEIN_TOIT = dossier('CALEPINAGE_PLEIN_TOIT', 1959)
const TOIT_ETROIT = optionnel('CALEPINAGE_TOIT_ETROIT')
const TOIT_4PANS = optionnel('CALEPINAGE_TOIT_4PANS')

const OPTION_FACTURE = '[data-testid="cal-panneaux-option-facture"]'
const OPTION_MAX = '[data-testid="cal-panneaux-option-max"]'
const SECTION_TAILLE = 'section.cal-pan-section:has([data-testid="cal-panneaux-option-facture"])'

await rejeu('lotB-panneaux-guide-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir, api }) => {
  const erreursConsole = espionConsole(page)
  await ouvrir('/calepinage')

  // ── ACAL1500 — `GET cible-factures/` : lead industriel puis résidentiel (API seulement) ──
  await preuve('ACAL1500', 'GET cible-factures/ d\'un lead industriel : cible_factures null et refus « étude C&I »', async () => {
    const { statut, corps } = await api(`${pivot(INDUSTRIEL)}cible-factures/`)
    const lu = `statut ${statut} · cible_factures=${JSON.stringify(corps?.cible_factures ?? null)} · refus=« ${corps?.refus ?? ''} »`
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'lecture impossible' }
    const ok = corps.cible_factures === null && /étude C&I/i.test(nu(corps.refus))
    return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1500', 'GET cible-factures/ d\'un lead résidentiel : clé refus vide', async () => {
    const { statut, corps } = await api(`${pivot(RESIDENTIEL)}cible-factures/`)
    const lu = `statut ${statut} · cle refus présente=${corps ? 'refus' in corps : false} · refus=« ${corps?.refus ?? ''} » · cible_factures ${corps?.cible_factures ? 'servie' : 'absente'}`
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'lecture impossible' }
    return { verdict: ('refus' in corps) && !corps.refus ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1507 — `GET schema-unifilaire.pdf/` : fichier PDF servi, format lu dans le PDF ──
  await preuve('ACAL1507', 'GET schema-unifilaire.pdf/ : un PDF est servi, au format A3', async () => {
    const reponse = await page.request.get(`${pivot(RESIDENTIEL)}schema-unifilaire.pdf/`)
    const corps = await reponse.body()
    const entete = corps.subarray(0, 8).toString('latin1')
    const medias = [...corps.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.\s-]+)\]/g)].map((m) => m[1].trim().split(/\s+/).map(Number))
    const [x0, y0, x1, y1] = medias[0] || []
    const dims = medias.length ? `${Math.round(x1 - x0)} × ${Math.round(y1 - y0)} pt` : 'MediaBox non lisible en clair'
    const lu = `statut ${reponse.status()} · ${reponse.headers()['content-type']} · ${corps.length} octets · entête ${entete.slice(0, 5)} · page 1 : ${dims}`
    if (reponse.status() !== 200 || !entete.startsWith('%PDF')) return { verdict: 'FAIL', texte_lu: lu }
    if (!medias.length) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'PDF servi ; format à relire dans un lecteur (PyMuPDF) — non lisible en clair' }
    const [petit, grand] = [Math.abs(x1 - x0), Math.abs(y1 - y0)].sort((a, b) => a - b)
    const a3 = Math.abs(petit - 841.9) < 3 && Math.abs(grand - 1190.6) < 3
    return { verdict: a3 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1517 — lead industriel : carte grise, phrase C&I, pas de lien « Renseigner la facture » ──
  await ouvrir(urlAtelier(INDUSTRIEL, 'fiches'))
  await preuve('ACAL1517', 'Lead industriel : « La taille se décide par l\'étude C&I de l\'écran devis. », sans lien « Renseigner la facture »', async () => {
    const section = await lire(SECTION_TAILLE)
    const lien = await page.locator(`${SECTION_TAILLE} a.cal-pan-lien`).filter({ hasText: /Renseigner la facture/ }).count()
    const base = juger(section === null ? null : nu(section), /La taille se d[ée]cide par l'[ée]tude C&I de l'[ée]cran devis/)
    const lu = `${base.texte_lu ?? ''} · liens « Renseigner la facture » : ${lien}`
    if (base.verdict === 'PASS' && lien > 0) return { verdict: 'FAIL', texte_lu: lu }
    return { ...base, texte_lu: lu, note: 'carte grise : couleur à juger sur la capture' }
  })

  // ── ACAL1510 — toit à 4 pans : « Le plus de panneaux » donne un nombre ou « Aucun module : <cause> » ──
  if (TOIT_4PANS) await ouvrir(urlAtelier(TOIT_4PANS, 'fiches'))
  await preuve('ACAL1510', '4 pans : « Le plus de panneaux » = un nombre ou « Aucun module : cause », console propre', async () => {
    if (!TOIT_4PANS) return dossierAbsent('CALEPINAGE_TOIT_4PANS', 'toit à 4 pans 12 × 9 m, Tanger')
    const texte = await lire(OPTION_MAX)
    if (texte !== null && /^Le plus de panneaux$/i.test(nu(texte))) {
      return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'la carte ne porte ni nombre ni motif : à juger sur la capture' }
    }
    const lu = `${texte ?? ''} · erreurs de console : ${erreursConsole.length}`
    const base = juger(texte === null ? null : nu(texte), /\d+\s*panneaux?|Aucun module\s*:\s*\S+/)
    if (base.verdict === 'PASS' && erreursConsole.length) return { verdict: 'FAIL', texte_lu: lu }
    return { ...base, texte_lu: lu, note: '« aucune simulation avec 0 module » : à juger sur la capture (pastilles de simulation)' }
  })

  // ── ACAL1502 — toit étroit : « Recommandé » dit 1 panneau · 0,71 kWc sur 6 nécessaires ──
  if (TOIT_ETROIT) await ouvrir(urlAtelier(TOIT_ETROIT, 'fiches'))
  await preuve('ACAL1502', 'Toit étroit : carte Recommandé « 1 panneau · 0,71 kWc » avec « sur 6 nécessaires », jamais « 6 · 4,26 kWc »', async () => {
    if (!TOIT_ETROIT) return dossierAbsent('CALEPINAGE_TOIT_ETROIT', 'lead 1 200 MAD/mois, toit plat 3 × 1,5 m posé par le Guide')
    const texte = await lire(OPTION_FACTURE)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const t = nu(texte)
    const bon = /1 panneau\s*·\s*0,71\s*kWc/.test(t) && /sur 6 n[ée]cessaires/.test(t) && !/6\s*·\s*4,26\s*kWc/.test(t)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: t }
  })

  // ── ACAL1514 — plein toit (1959) : « Le plus de panneaux » = 20 panneaux · 14,20 kWc, à l'ouverture et après rechargement ──
  await ouvrir(urlAtelier(PLEIN_TOIT, 'fiches'))
  await preuve('ACAL1514', 'Plein toit : « Le plus de panneaux » = « 20 panneaux · 14,20 kWc » à l\'ouverture', async () => {
    const texte = await lire(OPTION_MAX)
    return juger(texte === null ? null : nu(texte), /20 panneaux\s*·\s*14,20\s*kWc/)
  })
  await page.reload({ waitUntil: 'networkidle' }).catch(() => {})
  await preuve('ACAL1514', '… et après rechargement de la page', async () => {
    const texte = await lire(OPTION_MAX)
    return juger(texte === null ? null : nu(texte), /20 panneaux\s*·\s*14,20\s*kWc/)
  })
  // Geste local (change la taille choisie dans l'atelier, rien n'est enregistré sans « Enregistrer ») : dernier de l'écran.
  await preuve('ACAL1514', 'Après clic sur « Couvrir la facture » : la carte garde « ≈ 63 % de la consommation »', async () => {
    await cliquer(OPTION_FACTURE)
    const texte = await lire(OPTION_FACTURE)
    return juger(texte === null ? null : nu(texte), /≈\s*63\s*%\s*de la consommation/)
  })
})
