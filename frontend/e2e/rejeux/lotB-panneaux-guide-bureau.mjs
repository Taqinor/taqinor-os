// Lot B — étape Panneaux (guidé) + lectures d'API de la taille et du schéma. Bureau 1440 × 900.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1500 (API cible-factures), ACAL1507 (API schéma PDF A3), ACAL1517, ACAL1514, ACAL1510, ACAL1502.
// Dossiers : clés de la fabrique (voir lotB-carte.md, « Dossiers à fabriquer »), ou la variable d'environnement nommée.
//   lead_commercial_pose (CALEPINAGE_COMMERCIAL, défaut 1933)   lead_residentiel (CALEPINAGE_RESIDENTIEL, défaut 1969)
//   schema_complet (CALEPINAGE_SCHEMA)  toit_plein_20 (CALEPINAGE_PLEIN_TOIT)
//   toit_etroit_1_sur_6 (CALEPINAGE_TOIT_ETROIT)  toit_4_pans (CALEPINAGE_TOIT_4PANS)
// ACAL1500 / ACAL1517 : depuis ACAL2012 un lead commercial reçoit la taille de sa propre conception (moteur C&I) —
// la preuve attend ce comportement, pas un refus (test_design_context.py::test_acal1500_lead_commercial_cible_de_sa_conception_calculee).
// Aucune écriture : le seul geste (clic « Couvrir la facture », ACAL1514) est local à l'atelier, rien n'est enregistré.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { pivot, urlAtelier, dossierAbsent, nu, espionConsole, interroger, attendreTexte } from './lotB-outils.mjs'

const COMMERCIAL = dossierFabrique('lead_commercial_pose', { variable: 'CALEPINAGE_COMMERCIAL', defaut: 1933 })
const RESIDENTIEL = dossierFabrique('lead_residentiel', { variable: 'CALEPINAGE_RESIDENTIEL', defaut: 1969 })
const SCHEMA = dossierFabrique('schema_complet', { variable: 'CALEPINAGE_SCHEMA' })
const PLEIN_TOIT = dossierFabrique('toit_plein_20', { variable: 'CALEPINAGE_PLEIN_TOIT' })
const TOIT_ETROIT = dossierFabrique('toit_etroit_1_sur_6', { variable: 'CALEPINAGE_TOIT_ETROIT' })
const TOIT_4PANS = dossierFabrique('toit_4_pans', { variable: 'CALEPINAGE_TOIT_4PANS' })

const OPTION_FACTURE = '[data-testid="cal-panneaux-option-facture"]'
const OPTION_MAX = '[data-testid="cal-panneaux-option-max"]'
const SECTION_TAILLE = 'section.cal-pan-section:has([data-testid="cal-panneaux-option-facture"])'
// « Le plus de panneaux » porte un nombre, ou la cause qui s'affiche à sa place (EtapePanneaux.jsx, `motifMaxSansChiffre`).
const MAX_RENSEIGNE = /\d+ panneaux?|Aucun panneau ne tient sur ce toit|Ce chiffre se conna[iî]t|ne donne pas encore ce chiffre/

await rejeu('lotB-panneaux-guide-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquerEtAttendre, ouvrir, api }) => {
  const erreursConsole = espionConsole(page)
  await ouvrir('/calepinage')

  // ── ACAL1500 — `GET cible-factures/` : lead commercial (sa propre conception) puis résidentiel (API seulement) ──
  await preuve('ACAL1500', 'GET cible-factures/ d\'un lead commercial : la taille de sa conception (panneaux > 0), sans refus', async () => {
    if (!COMMERCIAL) return dossierAbsent('lead_commercial_pose', 'calepinage d\'un lead commercial avec une facture')
    // Le premier appel lance le calcul (calcul_en_cours) : on relit jusqu'à la fin, bornée.
    const { statut, corps, pret } = await interroger(api, `${pivot(COMMERCIAL)}cible-factures/`, (c) => c.calcul_en_cours === false)
    const cible = corps?.cible_factures ?? null
    const lu = `statut ${statut} · calcul_en_cours=${corps?.calcul_en_cours} · cible_factures=${JSON.stringify(cible)} · refus=« ${corps?.refus ?? ''} »`
    if (!corps || statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'lecture impossible' }
    if (!pret) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'calcul toujours en cours à la fin de l\'attente' }
    if (!cible && !corps.refus) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'ni cible ni refus : le lead n\'a probablement pas de facture' }
    return { verdict: cible && cible.panneaux > 0 && !corps.refus ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1500', 'GET cible-factures/ d\'un lead résidentiel : clé refus vide', async () => {
    const { statut, corps } = await api(`${pivot(RESIDENTIEL)}cible-factures/`)
    const lu = `statut ${statut} · cle refus présente=${corps ? 'refus' in corps : false} · refus=« ${corps?.refus ?? ''} » · cible_factures ${corps?.cible_factures ? 'servie' : 'absente'}`
    if (statut !== 200 || !corps) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'lecture impossible' }
    return { verdict: ('refus' in corps) && !corps.refus ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL1507 — `GET schema-unifilaire.pdf/` : fichier PDF servi, format lu dans le PDF ──
  await preuve('ACAL1507', 'GET schema-unifilaire.pdf/ : un PDF est servi, au format A3', async () => {
    if (!SCHEMA) return dossierAbsent('schema_complet', 'dossier complet : module, onduleur, strings affectés, températures saisies')
    const reponse = await page.request.get(`${pivot(SCHEMA)}schema-unifilaire.pdf/`)
    const corps = await reponse.body()
    if (reponse.status() === 409) {
      // Le serveur refuse un dossier incomplet en NOMMANT le champ manquant : c'est une donnée absente, pas un défaut.
      return { verdict: 'NON_PROUVE', texte_lu: `statut 409 · ${corps.toString('utf8').slice(0, 300)}`, note: 'dossier incomplet : le serveur nomme le champ manquant' }
    }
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

  // ── ACAL1517 — lead commercial : la carte « Couvrir la facture » porte la taille de SA conception ──
  if (COMMERCIAL) await ouvrir(urlAtelier(COMMERCIAL, 'fiches'))
  await preuve('ACAL1517', 'Lead commercial : « Couvrir la facture » porte « Recommandé » et un nombre de panneaux, sans refus « étude C&I » ni lien « Renseigner la facture »', async () => {
    if (!COMMERCIAL) return dossierAbsent('lead_commercial_pose', 'calepinage d\'un lead commercial avec une facture')
    // « Calcul en cours » d'abord, puis la taille : on attend le nombre, pas un délai.
    const section = await attendreTexte(page, SECTION_TAILLE, /\d+ panneaux?/)
    if (section === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte de taille introuvable' }
    const liens = await page.locator(`${SECTION_TAILLE} a.cal-pan-lien`).filter({ hasText: /Renseigner la facture/ }).count()
    const lu = `${section} · liens « Renseigner la facture » : ${liens}`
    if (/calcul en cours/i.test(section) && !/Recommand[ée]/.test(section)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'calcul encore en cours' }
    const bon = /Recommand[ée]/.test(section) && /\d+ panneaux?/.test(section) && !/[ée]tude C&I/i.test(section) && liens === 0
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'couleur de la carte à juger sur la capture' }
  })

  // ── ACAL1510 — toit à 4 pans : « Le plus de panneaux » donne un nombre ou la cause d'un zéro ──
  if (TOIT_4PANS) await ouvrir(urlAtelier(TOIT_4PANS, 'fiches'))
  await preuve('ACAL1510', '4 pans : « Le plus de panneaux » = un nombre ou « Aucun panneau ne tient sur ce toit : cause », console propre', async () => {
    if (!TOIT_4PANS) return dossierAbsent('toit_4_pans', 'toit à 4 pans 12 × 9 m, Tanger')
    const texte = await attendreTexte(page, OPTION_MAX, MAX_RENSEIGNE)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    if (/^Le plus de panneaux$/i.test(texte)) {
      return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'la carte ne porte ni nombre ni motif : à juger sur la capture' }
    }
    const lu = `${texte} · erreurs de console : ${erreursConsole.length}`
    const base = juger(texte, MAX_RENSEIGNE)
    if (base.verdict === 'PASS' && erreursConsole.length) return { verdict: 'FAIL', texte_lu: lu }
    return { ...base, texte_lu: lu, note: '« aucune simulation avec 0 panneau » : à juger sur la capture (pastilles de simulation)' }
  })

  // ── ACAL1502 — toit étroit : « Recommandé » dit 1 panneau · 0,71 kWc et ce qui manque à la cible de 6 ──
  if (TOIT_ETROIT) await ouvrir(urlAtelier(TOIT_ETROIT, 'fiches'))
  await preuve('ACAL1502', 'Toit étroit : carte Recommandé « 1 panneau · 0,71 kWc », « 6 cible », « 5 de moins que la cible », jamais « 6 panneaux · 4,26 kWc »', async () => {
    if (!TOIT_ETROIT) return dossierAbsent('toit_etroit_1_sur_6', 'lead 1 200 MAD/mois, toit plat 3 × 1,5 m posé par le Guide')
    const texte = await attendreTexte(page, OPTION_FACTURE, /de moins que la cible|\d+ panneaux?/)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const bon = /1 panneau\s*·\s*0,71\s*kWc/.test(texte) && /6 cible/.test(texte) && /5 de moins que la cible/.test(texte)
      && !/6 panneaux\s*·\s*4,26\s*kWc/.test(texte)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: texte }
  })

  // ── ACAL1514 — plein toit : « Le plus de panneaux » = 20 panneaux · 14,20 kWc, à l'ouverture et après rechargement ──
  if (PLEIN_TOIT) await ouvrir(urlAtelier(PLEIN_TOIT, 'fiches'))
  await preuve('ACAL1514', 'Plein toit : « Le plus de panneaux » = « 20 panneaux · 14,20 kWc » à l\'ouverture', async () => {
    if (!PLEIN_TOIT) return dossierAbsent('toit_plein_20', 'toit libre 20 panneaux de 710 Wc (14,20 kWc) sur un lead avec facture')
    const texte = await attendreTexte(page, OPTION_MAX, MAX_RENSEIGNE)
    return juger(texte, /20 panneaux\s*·\s*14,20\s*kWc/)
  })
  if (PLEIN_TOIT) await page.reload({ waitUntil: 'networkidle' }).catch(() => {})
  await preuve('ACAL1514', '… et après rechargement de la page', async () => {
    if (!PLEIN_TOIT) return dossierAbsent('toit_plein_20', 'toit libre 20 panneaux de 710 Wc (14,20 kWc) sur un lead avec facture')
    const texte = await attendreTexte(page, OPTION_MAX, MAX_RENSEIGNE)
    return juger(texte, /20 panneaux\s*·\s*14,20\s*kWc/)
  })
  // Geste local (change la taille choisie dans l'atelier, rien n'est enregistré sans « Enregistrer ») : dernier de l'écran.
  await preuve('ACAL1514', 'Après clic sur « Couvrir la facture » : la carte garde sa part de la consommation (« ≈ N % »)', async () => {
    if (!PLEIN_TOIT) return dossierAbsent('toit_plein_20', 'toit libre 20 panneaux de 710 Wc (14,20 kWc) sur un lead avec facture')
    const avant = nu((await lire(OPTION_FACTURE)) ?? '')
    const partAvant = avant.match(/≈\s*(\d+)\s*%\s*de la consommation/)
    if (!avant) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Couvrir la facture » introuvable' }
    if (!partAvant) return { verdict: 'NON_PROUVE', texte_lu: avant, note: 'aucune part affichée avant le clic (simulation absente) : rien à comparer' }
    const { parti } = await cliquerEtAttendre(OPTION_FACTURE, {
      apres: () => page.waitForFunction((r) => document.querySelector(r)?.getAttribute('aria-pressed') === 'true', OPTION_FACTURE, { timeout: 10_000 }),
    })
    if (!parti) return { verdict: 'NON_PROUVE', texte_lu: avant, note: 'la carte n\'est pas passée à l\'état choisi' }
    const apres = nu((await lire(OPTION_FACTURE)) ?? '')
    return juger(apres, new RegExp(`≈\\s*${partAvant[1]}\\s*%\\s*de la consommation`))
  })
})
