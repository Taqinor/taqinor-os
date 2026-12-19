// Lot P3 — ACAL1327, les seules clauses qui restent à prouver après ACAL1841 (voir lotP3-carte.md) :
// les « essais non rejoués de la nuit » de la ligne ACAL1327 :
//   « jouer EN PLUS les essais non rejoués de la nuit : V3 points 6 (rail « Système » à deux lignes),
//     7 (verrou d'édition, deux onglets), 8 (non-régression R1), V1 n°1c (« vendus » d'un devis accepté) ».
// Bureau 1440 × 900, chromium (le point 8 ouvre en plus un contexte chromium à interface anglaise).
// Compte : celui de la société d'essai qui porte les dossiers ci-dessous (le plan ne nomme aucun compte `rev_*`).
//
// Dossiers : la ligne ACAL1327 n'en nomme AUCUN ; aucun défaut n'est donc écrit ici (rien d'inventé) :
//   DEVIS_DEUX_OPTIONS   devis dont les options « sans » et « avec batterie » n'ont PAS le même nombre de panneaux
//                        (ou pas la même puissance) — point 6 ; sert aussi au point 8 si DEVIS_R1 est absent ;
//   DEVIS_R1             (facultatif) devis rouvert en édition pour la frappe du point 8, jamais enregistré ;
//   DEVIS_VERROU         devis BROUILLON réservé au rejeu (jamais un devis remis à un client) — point 7 ;
//   LEAD_DEVIS_ACCEPTE   lead dont le calepinage porte un devis ACCEPTÉ — V1 n°1c (aucun script n'accepte un devis :
//                        l'acceptation est un geste fait avant, à la main, sur la copie de revue) ;
//   LEAD_DEVIS_NON_ACCEPTE (facultatif) lead dont le devis n'est pas accepté : contre-épreuve « devisés ».
// Écriture : SEUL le point 7 écrit (deux « Enregistrer » sur DEVIS_VERROU, chacun après une marque ajoutée au
// texte client du brouillon — la marque de l'onglet A y reste, déclarée en fin de rejeu), et seulement avec
// AVEC_ECRITURE=1. Aucun envoi, aucune acceptation, aucune suppression ; le point 8 tape sans enregistrer
// (toute écriture du contexte anglais est coupée).
import { join } from 'node:path'
import { CLICS_INTERDITS, SORTIE, rejeu } from './_commun.mjs'
import {
  API_DEVIS, API_LEAD, ECRAN_EDITION_DEVIS, compact, contexteAnglais, dossierFacultatif,
  ecouterEcritures, secondOnglet, toutesVraies, valeurChamp,
} from './lotP3-outils.mjs'

const DEUX_OPTIONS = dossierFacultatif('DEVIS_DEUX_OPTIONS')
const DEVIS_R1 = dossierFacultatif('DEVIS_R1') || DEUX_OPTIONS
const VERROU = dossierFacultatif('DEVIS_VERROU')
const LEAD_ACCEPTE = dossierFacultatif('LEAD_DEVIS_ACCEPTE')
const LEAD_NON_ACCEPTE = dossierFacultatif('LEAD_DEVIS_NON_ACCEPTE')
const AVEC_ECRITURE = process.env.AVEC_ECRITURE === '1'
const TACHE = 'ACAL1327'
const SOUMETTRE = 'button[type="submit"][form="gen-form"]:visible'
// Texte client du devis (CarteCreation.jsx, « Texte pour le client ») : chaque onglet y ajoute SA marque,
// car un corps IDENTIQUE renvoyé par le même utilisateur est rejoué par le serveur (clé dérivée
// `_cle_reprise_verrou`, devis_edition.py) au lieu d'être jugé par le verrou.
const TEXTE_CLIENT = '#gen-sec-texte textarea'
const CAPTURE = (nom) => join(SORTIE, 'captures', nom)

const manque = (variable, pourquoi) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `${variable} non fourni : ${pourquoi}` })

/** Attend le générateur rouvert en édition (formulaire et bouton d'enregistrement). */
async function attendreGenerateur(page) {
  await page.locator('#gen-form').first().waitFor({ state: 'attached', timeout: 25_000 })
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
}

/** Libellé attendu du badge de conception, dérivé de ce que l'API sert (même règle que IdentityRail.jsx). */
function libelleAttendu(conception) {
  const kwc = Number(conception?.kwc)
  const devis = conception?.devis && conception.devis.id != null ? conception.devis : null
  if (!Number.isFinite(kwc) || kwc <= 0) return null
  if (!devis) return /kWc conçus/
  if (devis.statut !== 'accepte') return /kWc devisés/
  if (!('kwc' in devis)) return /kWc vendus/
  const vendu = devis.kwc === null ? null : Number(devis.kwc)
  if (vendu === null || !Number.isFinite(vendu)) return /kWc conçus$/
  if (Math.round(vendu * 100) === Math.round(kwc * 100)) return /kWc vendus/
  return /kWc conçus · devis accepté/
}

await rejeu('lotP3-essais-nuit-1327', { taille: 'bureau' }, async (outils) => {
  const { page, contexte, preuve, lire, cliquer, ouvrir, api, brouillon } = outils

  // ---------- V3 point 6 : rail « Système » à deux lignes (R2-21) ----------
  await preuve(TACHE, 'essai de la nuit V3 point 6 : « rail « Système » à deux lignes » — devis à deux options de panneaux différentes', async () => {
    if (!DEUX_OPTIONS) return manque('DEVIS_DEUX_OPTIONS', 'devis aux options « sans » et « avec batterie » de panneaux différents, sans numéro dans le plan')
    await ouvrir(ECRAN_EDITION_DEVIS(DEUX_OPTIONS))
    await attendreGenerateur(page)
    const rail = await lire(page.getByTestId('gen-rail-systeme'), { delai: 12_000 })
    if (rail === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc gen-rail-systeme introuvable' }
    const lignes = await page.getByTestId('gen-rail-systeme').first().locator(':scope > div').allInnerTexts().catch(() => [])
    const sans = compact(lignes.find((l) => /^Sans batterie/.test(compact(l))) || '')
    const avec = compact(lignes.find((l) => /^Avec batterie/.test(compact(l))) || '')
    const forme = /\d kWc( · \d+ panneaux)?$/
    return toutesVraies(
      [lignes.length === 2, forme.test(sans), forme.test(avec), sans.replace('Sans', '') !== avec.replace('Avec', '')],
      `rail lu : « ${compact(rail)} » ; ${lignes.length} ligne(s)`,
      'deux lignes attendues : « Sans batterie : X kWc · N panneaux » et « Avec batterie : … », chacune lue sur SON option',
    )
  })

  // ---------- V3 point 7 : verrou d'édition, deux onglets (R2-19) ----------
  await preuve(TACHE, 'essai de la nuit V3 point 7 : « verrou d\'édition, deux onglets » — même compte, deux onglets, deux modifications : la seconde est refusée (409) « par vous, dans un autre onglet », jamais « un autre utilisateur »', async () => {
    if (!VERROU) return manque('DEVIS_VERROU', 'devis brouillon réservé au rejeu, sans numéro dans le plan')
    if (!AVEC_ECRITURE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'AVEC_ECRITURE=1 absent : le geste enregistre deux fois le devis, non lancé' }
    const fiche = await api(API_DEVIS(VERROU))
    if (fiche.statut !== 200 || fiche.corps?.statut !== 'brouillon') {
      return { verdict: 'NON_PROUVE', texte_lu: `statut HTTP ${fiche.statut} ; statut du devis ${fiche.corps?.statut}`, note: 'le geste n\'est joué que sur un devis BROUILLON' }
    }
    const incidents = []
    const ongletB = await secondOnglet(contexte, incidents)
    try {
      const ecrituresA = ecouterEcritures(page, new RegExp(`/ventes/devis/${VERROU}/`))
      const ecrituresB = ecouterEcritures(ongletB, new RegExp(`/ventes/devis/${VERROU}/`))
      await ouvrir(ECRAN_EDITION_DEVIS(VERROU))
      await attendreGenerateur(page)
      await ongletB.goto(ECRAN_EDITION_DEVIS(VERROU))
      await attendreGenerateur(ongletB)
      // Onglet A : une marque dans le texte client, puis « Enregistrer » (le jeton du devis avance).
      const texteA = page.locator(TEXTE_CLIENT).first()
      await texteA.waitFor({ state: 'visible', timeout: 10_000 })
      await texteA.fill(`${await texteA.inputValue()} · rejeu lotP3 onglet A`)
      await cliquer(page.locator(SOUMETTRE))
      await page.waitForTimeout(5_000)
      brouillon('devis', VERROU, 'texte client marqué « rejeu lotP3 onglet A » et réenregistré par lotP3-essais-nuit-1327')
      // Onglet B, ouvert AVANT l'enregistrement de A : une autre marque, puis « Enregistrer » avec l'ancien jeton.
      await ongletB.bringToFront()
      const texteB = ongletB.locator(TEXTE_CLIENT).first()
      await texteB.waitFor({ state: 'visible', timeout: 10_000 })
      await texteB.fill(`${await texteB.inputValue()} · rejeu lotP3 onglet B`)
      const boutonB = ongletB.locator(SOUMETTRE).first()
      await boutonB.waitFor({ state: 'visible', timeout: 8_000 })
      const libelleB = compact(await boutonB.innerText().catch(() => ''))
      if (CLICS_INTERDITS.some((motif) => motif.test(libelleB || ''))) throw new Error(`clic interdit : « ${libelleB} »`)
      await boutonB.click()
      await ongletB.waitForTimeout(5_000)
      const bandeau = await ongletB.getByTestId('devis-verrou-banner').first().innerText({ timeout: 6_000 })
        .then(compact).catch(() => null)
      await ongletB.screenshot({ path: CAPTURE('lotP3-essais-nuit-1327-onglet-B.png') }).catch(() => {})
      const a = ecrituresA()
      const b = ecrituresB()
      const texte = `onglet A : ${a.join(' ; ') || 'aucune écriture'} | onglet B : ${b.join(' ; ') || 'aucune écriture'} | bandeau B : ${bandeau ?? 'absent'}${incidents.length ? ` | ${incidents.join(' ; ')}` : ''}`
      if (!a.some((e) => / 2\d\d /.test(e))) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'l\'onglet A n\'a pas enregistré : rien à refuser' }
      return toutesVraies(
        [b.some((e) => / 409 /.test(e)), /par vous, dans un autre onglet/.test(bandeau || ''),
          !/un autre utilisateur|pendant votre édition/.test(bandeau || '')],
        texte,
        'capture de l\'onglet B : captures/lotP3-essais-nuit-1327-onglet-B.png',
      )
    } finally {
      await ongletB.close().catch(() => {})
    }
  })

  // ---------- V3 point 8 : non-régression R1 (R1-N virgule décimale, CFIN3 « 12,0 ») ----------
  await preuve(TACHE, 'essai de la nuit V3 point 8 : « non-régression R1 » — dans un Chrome à interface anglaise, « 12,5 » kWc reste 12,5 (jamais 125) et « 12,0 » panneaux reste lisible', async () => {
    if (!DEVIS_R1) return manque('DEVIS_R1 (ou DEVIS_DEUX_OPTIONS)', 'devis rouvert en édition pour la frappe, sans numéro dans le plan')
    const anglais = await contexteAnglais(contexte)
    try {
      const p = anglais.page
      await p.goto(ECRAN_EDITION_DEVIS(DEVIS_R1))
      await attendreGenerateur(p)
      const panelW = Number(String(await valeurChamp(p, '#gen-panelw') || '').replace(',', '.'))
      const cible = p.locator('#gen-kwc-cible').first()
      await cible.waitFor({ state: 'visible', timeout: 10_000 })
      await cible.fill('')
      await cible.pressSequentially('12,5', { delay: 40 })
      await p.locator('#gen-nbpanneaux').first().focus()
      const vuCible = await valeurChamp(p, '#gen-kwc-cible')
      const nbDeduit = Number(String(await valeurChamp(p, '#gen-nbpanneaux') || '').replace(',', '.'))
      const champN = p.locator('#gen-nbpanneaux').first()
      await champN.fill('')
      await champN.pressSequentially('12,0', { delay: 40 })
      await cible.focus()
      const vuN = await valeurChamp(p, '#gen-nbpanneaux')
      const illisibles = await p.locator('[data-champ-illisible]').allInnerTexts().catch(() => [])
      await p.screenshot({ path: CAPTURE('lotP3-essais-nuit-1327-r1-anglais.png') }).catch(() => {})
      // Panneaux déduits de 12,5 kWc : ≈ 12 500 / W ; de 125 kWc ce serait dix fois plus.
      const attendu = panelW > 0 ? Math.round(12_500 / panelW) : null
      const nbCoherent = attendu === null ? true : Math.abs(nbDeduit - attendu) <= 1
      const texte = `locale en-US ; kWc cible lu « ${vuCible} » ; panneaux déduits ${nbDeduit} (W panneau ${panelW || '?'}, attendu ≈ ${attendu ?? '?'}) ; panneaux tapés « 12,0 » lus « ${vuN} » ; messages illisible : ${illisibles.length ? illisibles.map(compact).join(' | ') : 'aucun'} ; écritures coupées : ${anglais.ecrituresCoupees.length}`
      return toutesVraies([vuCible === '12,5', vuN === '12,0', illisibles.length === 0, nbCoherent], vuCible === null ? null : texte,
        'R1-P (PDF suivi par ?demande=) n\'est pas joué ici : geste manuel, voir lotP3-carte.md')
    } finally {
      await anglais.contexte.close().catch(() => {})
    }
  })

  // ---------- V1 n°1c : « vendus » d'un devis accepté (R2-11, règle ACAL2021) ----------
  const badge = async (lead, etiquette) => {
    const fiche = await api(API_LEAD(lead))
    const conception = fiche.corps?.conception ?? null
    await ouvrir(`/crm/leads/${lead}`)
    const lu = compact(await lire(page.getByTestId('lw-chip-conception'), { delai: 12_000 }))
    const motif = libelleAttendu(conception)
    const devis = conception?.devis ?? null
    const texte = `${etiquette} ${lead} : badge « ${lu} » ; API conception kWc ${conception?.kwc ?? '—'}, devis ${devis ? `${devis.id} statut ${devis.statut} kWc ${devis.kwc ?? '—'}` : 'aucun'}`
    return { lu, motif, devis, texte, statutHttp: fiche.statut }
  }

  await preuve(TACHE, 'essai de la nuit V1 n°1c : « « vendus » d\'un devis accepté » — le badge de la fiche du lead dit « kWc vendus » (ou « conçus · devis accepté X kWc » si la puissance vendue diffère, ACAL2021)', async () => {
    if (!LEAD_ACCEPTE) return manque('LEAD_DEVIS_ACCEPTE', 'lead dont le devis est accepté, sans numéro dans le plan ; aucun script n\'accepte un devis')
    const r = await badge(LEAD_ACCEPTE, 'lead')
    if (r.statutHttp !== 200) return { verdict: 'NON_PROUVE', texte_lu: `statut HTTP ${r.statutHttp}` }
    if (r.devis?.statut !== 'accepte') return { verdict: 'NON_PROUVE', texte_lu: r.texte, note: 'le devis servi n\'est pas accepté : mauvais dossier' }
    if (r.lu === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: `badge lw-chip-conception introuvable ; ${r.texte}` }
    return toutesVraies([r.motif !== null && r.motif.test(r.lu), !/devisés/.test(r.lu)], r.texte)
  })

  await preuve(TACHE, 'contre-épreuve de V1 n°1c (vue la nuit) : devis non accepté ⇒ « kWc devisés », jamais « vendus »', async () => {
    if (!LEAD_NON_ACCEPTE) return manque('LEAD_DEVIS_NON_ACCEPTE', 'contre-épreuve facultative')
    const r = await badge(LEAD_NON_ACCEPTE, 'lead')
    if (!r.devis || r.devis.statut === 'accepte') return { verdict: 'NON_PROUVE', texte_lu: r.texte, note: 'il faut un lead dont le devis n\'est PAS accepté' }
    if (r.lu === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: `badge introuvable ; ${r.texte}` }
    return toutesVraies([/kWc devisés/.test(r.lu), !/vendus/.test(r.lu)], r.texte)
  })
})
