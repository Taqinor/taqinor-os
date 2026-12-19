// Lot P1 — ACAL2035 (acceptation de ACAL1956 et ACAL1755 : deux productions nommées, un seul chiffre quand elles sont égales, « Réviser le devis »).
// Dossiers : CALEPINAGE_LEAD1742 (le calepinage relié au lead 1742, devis envoyé, simulation complète ; pas de défaut : l'identifiant se lit sur la pile)
//            CALEPINAGE_PRODUCTIONS_EGALES (calepinage dont la production simulée égale celle du devis ; sans lui, le cas « un seul chiffre » reste NON_PROUVE).
// Compte : un compte de revue avec le droit de gérer le calepinage et de lire les devis. Taille : bureau 1440 × 900. Durée : 3 minutes.
// Écrit : « Réviser le devis » CRÉE une révision (V2 brouillon) : déclarée en brouillon, jamais supprimée, jamais envoyée ni acceptée.
// Le rapport d'étude PDF est LU (GET rapport-etude.pdf, texte par pdftotext), jamais envoyé. Le PDF /proposal n'est pas lu ici (règle #4,
// hors périmètre du plan : seulement l'égalité avant / après du devis envoyé, relevée par API).
import { rejeu, dossier } from './_commun.mjs'
import { PREFIXE_API, telecharger, phraseHttp, pagesDuPdf, pageEnPng, pageContenant, outilsPdfPresents } from './lotD-outils.mjs'
import { API_CAL, aller, dire, textePage, extrait } from './lotP1-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_LEAD1742')
const EGALES = process.env.CALEPINAGE_PRODUCTIONS_EGALES || null

await rejeu('lotP1-rapport-reviser-1742', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, cliquer, api, brouillon } = outils
  const pdfOk = outilsPdfPresents()

  const rapport = async (id, nom) => {
    const d = await telecharger(page, `${PREFIXE_API}/${id}/rapport-etude.pdf`, `${nom}.pdf`)
    const pages = pdfOk && d.fichier && d.statut === 200 ? pagesDuPdf(d.fichier) : null
    return { d, pages, texte: pages ? pages.join(' ').replace(/\s+/g, ' ') : null }
  }
  const devisEnvoye = async () => {
    const { corps } = await api(`${API_CAL(CALEPINAGE)}resultat/`)
    const ecart = corps?.ecart_devis ?? null
    const id = ecart?.devis ?? ecart?.devis_id ?? null
    const fiche = id != null ? await api(`/api/django/ventes/devis/${id}/`) : null
    const sel = fiche?.corps ? Object.fromEntries(['id', 'reference', 'statut', 'version', 'total_ttc', 'total_ht', 'updated_at', 'date_modification'].filter((k) => k in fiche.corps).map((k) => [k, fiche.corps[k]])) : null
    return { ecart, devis: id, fiche: sel }
  }

  // Deux productions : rapport + écran Résultats.
  const lu = await rapport(CALEPINAGE, `rapport-${CALEPINAGE}`)
  await preuve('ACAL2035', `rapport d'étude ${CALEPINAGE} (PDF généré et lu) : les deux productions, nommées, avec l'écart`, async () => {
    if (lu.d.statut !== 200) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(lu.d, 'rapport'), note: 'rapport non servi' }
    if (!lu.texte) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(lu.d, 'rapport'), note: 'texte du PDF illisible (pdftotext absent ?)' }
    const devis = extrait(lu.texte, /Production retenue par le devis/, 120)
    const simulee = extrait(lu.texte, /Production simul[ée]e/, 120)
    const ecart = extrait(lu.texte, /[ÉE]cart (avec|au|du) devis/, 100)
    const remise = extrait(lu.texte, /d[ée]j[àa] remise au client/, 60)
    const texteLu = `${phraseHttp(lu.d)} ; devis : « ${devis} » ; pose : « ${simulee} » ; écart : « ${ecart} » ; mention « déjà remise » : ${remise ? 'oui' : 'non'}`
    if (lu.texte.match(/Production simul[ée]e/) && lu.texte.match(/Production retenue par le devis/)) {
      return { verdict: 'PASS', texte_lu: texteLu, note: 'raison de l\'écart (mention servie) à juger sur la page PNG ; « déjà remise » doit être absent si le devis est brouillon (ACAL2092)' }
    }
    return { verdict: 'FAIL', texte_lu: texteLu, note: "une des deux productions n'est pas nommée (cas « un seul chiffre » ? voir la preuve suivante)" }
  })
  if (lu.d.fichier) pageEnPng(lu.d.fichier, (lu.pages ? pageContenant(lu.pages, /Production retenue par le devis|Production simul[ée]e/) : 2) + 1, `rapport-${CALEPINAGE}`)

  await aller(outils, CALEPINAGE, 'resultats')
  await preuve('ACAL2035', 'étape Résultats : les deux chiffres nommés (écran) comme dans le rapport', async () => {
    const zone = await lire('[data-zone="production-devis"], [data-zone="production-conception"]')
    if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte de production du devis non trouvée' }
    const mode = await page.locator('[data-zone="production-devis"], [data-zone="production-conception"]').first().getAttribute('data-chiffre')
    return { verdict: mode === 'deux' && /Production retenue par le devis|Devis .* envoyé/.test(zone) ? 'PASS' : 'NON_PROUVE', texte_lu: `data-chiffre=${mode} ; ${zone}`, note: 'productions égales sur ce cas ? alors voir la preuve « un seul chiffre »' }
  })

  if (EGALES) {
    const egal = await rapport(EGALES, `rapport-${EGALES}`)
    await preuve('ACAL2035', `productions égales (calepinage ${EGALES}) : rapport PDF avec UN seul chiffre`, async () => {
      if (!egal.texte) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(egal.d, 'rapport'), note: 'rapport illisible' }
      const un = extrait(egal.texte, /Production/, 200)
      const deux = /Production retenue par le devis/.test(egal.texte) && /Production simul[ée]e de la pose/.test(egal.texte)
      return { verdict: deux ? 'FAIL' : 'PASS', texte_lu: `${phraseHttp(egal.d)} ; premier passage : « ${un} » ; deux productions imprimées : ${deux}`, note: 'attendu : une seule ligne « le devis … et la simulation portent le même chiffre » (libellé prod_devis_et_simulation)' }
    })
    await aller(outils, EGALES, 'resultats')
    await preuve('ACAL2035', 'productions égales : écran Résultats, un seul chiffre', async () => {
      const zone = await lire('[data-zone="production-devis"], [data-zone="production-conception"]')
      const mode = zone === null ? null : await page.locator('[data-zone="production-devis"], [data-zone="production-conception"]').first().getAttribute('data-chiffre')
      return { verdict: mode === 'un-seul' ? 'PASS' : (zone === null ? 'NON_PROUVE' : 'FAIL'), texte_lu: zone === null ? null : `data-chiffre=${mode} ; ${zone}` }
    })
    await aller(outils, CALEPINAGE, 'resultats')
  }

  // « Réviser le devis » : le devis envoyé reste identique, une version suivante naît.
  const avant = await devisEnvoye()
  await preuve('ACAL2035', '« Réviser le devis » : version suivante créée (brouillon), devis envoyé identique avant / après', async () => {
    const bouton = page.locator('[data-testid="cal-reviser-devis-ecart"]').first()
    if (!(await bouton.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: dire(avant, 400), note: 'bouton « Réviser le devis » absent (écarts non révisables, ou productions égales sur ce cas)' }
    await cliquer(bouton)
    await page.waitForURL(/\/ventes\/devis\/\d+/, { timeout: 30_000 }).catch(() => {})
    const url = page.url()
    const nouveau = (url.match(/\/ventes\/devis\/(\d+)/) || [])[1] || null
    if (nouveau) brouillon('devis (révision)', nouveau, `créé par « Réviser le devis » depuis le calepinage ${CALEPINAGE}`)
    const apres = await devisEnvoye()
    const identique = JSON.stringify(avant.fiche) === JSON.stringify(apres.fiche) && avant.devis === apres.devis
    const entete = await textePage(page)
    const texteLu = `devis envoyé avant ${dire(avant.fiche)} ; après ${dire(apres.fiche)} ; adresse après le clic : ${url.replace(/^https?:\/\/[^/]+/, '')} ; écran : ${entete.slice(0, 200)}`
    if (!nouveau || nouveau === String(avant.devis)) return { verdict: 'FAIL', texte_lu: texteLu, note: 'aucune version suivante ouverte (ou le devis envoyé lui-même)' }
    if (!avant.fiche) return { verdict: 'NON_PROUVE', texte_lu: texteLu, note: "fiche du devis envoyé non relue par l'API (clé ecart_devis.devis ou route ventes : repère incertain)" }
    return { verdict: identique ? 'PASS' : 'FAIL', texte_lu: texteLu }
  })

  await preuve('ACAL2035', 'persistance : rapport régénéré après rechargement, mêmes deux productions', async () => {
    const encore = await rapport(CALEPINAGE, `rapport-${CALEPINAGE}-relu`)
    if (!encore.texte || !lu.texte) return { verdict: 'NON_PROUVE', texte_lu: phraseHttp(encore.d, 'rapport relu') }
    const cle = (t) => [extrait(t, /Production retenue par le devis/, 120), extrait(t, /Production simul[ée]e/, 120)].join(' | ')
    return { verdict: cle(encore.texte) === cle(lu.texte) ? 'PASS' : 'FAIL', texte_lu: `avant : ${cle(lu.texte)} ; relu : ${cle(encore.texte)}`, note: 'si la révision a resynchronisé la conception, une différence est à nommer par le relecteur' }
  })
})
