// Lot M (ACAL2028, ACAL2029) — petits outils locaux des scripts `lotM-*.mjs`.
// Lecture seule : aucune écriture, aucun envoi, aucun clic sur « Mettre à jour », « Recharger », « Réviser le devis » ou « Relancer ».
// Le socle `_commun.mjs` vient de la branche `lot49/rejeux` (voir lotM-carte.md).

/** Racine API d'un calepinage (préfixe `/api/django` de `frontend/src/api/axios.js`). */
export const API_CAL = (id) => `/api/django/calepinage/calepinages/${id}/`
/** Conception d'un lead (`getConceptionLead` de `frontend/src/api/ventesApi.js`). */
export const API_CONCEPTION = (lead) => `/api/django/ventes/conception/${lead}/`

/** Les trois états rejoués. `devis` = identifiant du devis (écran /ventes/devis/<id>), absent pour « sans devis ». */
export const ETATS = [
  { cle: 'sans-devis', libelle: 'lead sans devis', calepinage: 'CALEPINAGE_SANS_DEVIS', lead: 'LEAD_SANS_DEVIS', devis: null },
  { cle: 'brouillon', libelle: 'devis brouillon', calepinage: 'CALEPINAGE_BROUILLON', lead: 'LEAD_BROUILLON', devis: 'DEVIS_BROUILLON' },
  { cle: 'envoye', libelle: 'devis envoyé (déjà envoyé, lu seulement)', calepinage: 'CALEPINAGE_ENVOYE', lead: 'LEAD_ENVOYE', devis: 'DEVIS_ENVOYE' },
]

/** Variable d'environnement, ou `null`. */
export const optionnel = (nom) => (process.env[nom] ? String(process.env[nom]) : null)

/** Verdict « dossier non fourni » : la carte dit quelle forme de dossier il faut. */
export const dossierAbsent = (nom, forme) =>
  ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier non fourni : variable ${nom} (${forme})` })

/** Ouvre l'atelier d'un calepinage puis, si `cle` est donnée, l'étape du rail (`cal-etape-<cle>`). */
export async function aller({ page, ouvrir, cliquer }, id, cle = null) {
  await ouvrir(`/calepinage/${id}`)
  if (cle) {
    await cliquer(`[data-testid="cal-etape-${cle}"]`)
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  }
}

/** Texte court d'une valeur JSON, pour `texte_lu`. */
export const dire = (valeur, max = 480) => {
  const texte = JSON.stringify(valeur)
  return texte === undefined ? 'undefined' : texte.slice(0, max)
}

/** Texte normalisé : espaces insécables → espace, apostrophes typographiques → droites. */
export const nu = (texte) => String(texte ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()

/** Chiffres seuls d'un texte (« 12 345 » → 12345) ; null si aucun. */
export const entier = (texte) => {
  const c = String(texte ?? '').replace(/\D/g, '')
  return c === '' ? null : Number(c)
}

/** Texte de toute la page, espaces normalisés. */
export async function texteCorps(page) {
  return nu(await page.locator('body').innerText().catch(() => ''))
}

/**
 * La conception du lead, lue par l'API : `{ option, nb, kwc, production, ratio, brut }` ou `null`.
 * Forme : `frontend/src/api/ventesApi.js` (getConceptionLead) et `apps/ventes/contract_samples/conception_lead.json`.
 */
export async function ficheConception(api, lead) {
  const { statut, corps } = await api(API_CONCEPTION(lead))
  if (statut !== 200 || !corps || !corps.valeurs) return null
  const option = corps.option_retenue === 'avec' ? 'avec' : 'sans'
  const v = corps.valeurs[option] || corps.valeurs.sans || {}
  const val = (c) => (v[c] && typeof v[c] === 'object' && 'valeur' in v[c] ? v[c].valeur : null)
  return { option, nb: val('nb_panneaux'), kwc: val('puissance_kwc'), production: val('production_annuelle'),
    ratio: val('ratio_dc_ac'), version: corps.version ?? null, brut: corps }
}

/** Rejoue `corps(etat, outils)` pour chacun des trois états ; l'état dont la variable manque rend NON_PROUVE. */
export async function parEtat(outils, tache, clause, variable, forme, corps) {
  for (const etat of ETATS) {
    const nom = etat[variable]
    if (nom === null) continue
    await outils.preuve(`${tache}-${etat.cle}`, `${clause} — ${etat.libelle}`, async () => {
      const id = optionnel(nom)
      if (!id) return dossierAbsent(nom, forme(etat))
      return corps(etat, id)
    })
  }
}
