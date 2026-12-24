import { useCallback, useEffect, useState } from 'react'
import calepinageApi from '../../api/calepinageApi'
import { lireConflit } from './conflitEcriture'
import { messageRefus } from './commun/refusServeur'
import { avancerJeton } from './brouillon'
import { ecrireOuRelire, estDelaiDepasse, MESSAGE_ENREGISTREMENT_EXPIRE } from './delaiReseau'
import { memeReglage } from './electrique/ecritureElectrique'

/* ============================================================================
   ACAL24 (C-ACAL-044) — LE DOCUMENT DU CALEPINAGE, LU UNE FOIS, JAMAIS INVENTÉ.
   ----------------------------------------------------------------------------
   Constat : Horizon, Terrain, Ombrière et Pente relisaient chacun le document
   (`const [layout, setLayout] = useState(null)` + GET au montage) avec
   `.catch(() => setLayout(null))` — un GET en échec laissait un document
   VIDE, puis « Enregistrer » postait ce document réduit à sa seule clé : tout
   le reste de la conception était écrasé (portes ATL-G1-04 / SIT-03).

   Ce hook est l'UNIQUE lecture :
     { etat: 'chargement' | 'ok' | 'erreur', document, empreinte, recharger }
   * `ok` seulement quand le serveur a répondu : `document` est alors l'objet
     lu (jamais `null`) et `empreinte` son jeton d'écriture (empreinte
     « document », contrat `calepinage_layout_section.json`) ;
   * un échec de lecture donne `erreur` — jamais un document vide : l'écran
     désactive ses boutons d'enregistrement et le dit ;
   * `appliquerSection(cle, valeur, empreinte)` reporte localement une section
     que l'écran vient d'écrire (document et jeton restent alignés).

   `ecrireSection` est l'UNIQUE écriture d'un onglet : `POST layout/section/`
   `{cle, valeur, base_empreinte}` (jamais le document entier), puis la clé est
   poussée dans l'atelier vivant (`documentVivant.appliquerSection`) pour que
   « Enregistrer le calepinage » ne la republie pas dans son état d'avant.
   ========================================================================== */

export const MESSAGE_ILLISIBLE = 'Conception illisible : rien n’est enregistré.'

/** `true` si `x` est un objet « document » (ni `null`, ni tableau). */
function estDocument(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

const CHARGEMENT = { etat: 'chargement', document: null, empreinte: null }
const ILLISIBLE = { etat: 'erreur', document: null, empreinte: null }

export default function useDocumentCalepinage(calepinageId, { actif = true } = {}) {
  const [essai, setEssai] = useState(0)
  const cle = `${calepinageId ?? ''}|${essai}`
  // La lecture porte la clé (calepinage + essai) qui l'a produite : une lecture
  // d'un autre essai vaut « chargement » — sans setState dans l'effet.
  const [lecture, setLecture] = useState({ cle: null, ...CHARGEMENT })

  useEffect(() => {
    if (!actif || !calepinageId) return undefined
    let annule = false
    // `then` : un échec SYNCHRONE de l'appel est aussi une lecture en échec.
    Promise.resolve()
      .then(() => calepinageApi.calepinages.layout(calepinageId))
      .then((res) => {
        if (annule) return
        const donnees = res?.data
        if (!estDocument(donnees)) {
          setLecture({ cle, ...ILLISIBLE })
          return
        }
        const brut = donnees.roof_layout
        setLecture({
          cle,
          etat: 'ok',
          document: estDocument(brut) ? brut : {},
          // ACAL360 — un document vide n'a pas d'empreinte : son jeton est ''.
          empreinte: donnees.empreinte_document ?? '',
        })
      })
      .catch(() => {
        if (!annule) setLecture({ cle, ...ILLISIBLE })
      })
    return () => { annule = true }
  }, [calepinageId, actif, cle])

  const recharger = useCallback(() => setEssai((n) => n + 1), [])

  const appliquerSection = useCallback((cleSection, valeur, empreinte) => {
    setLecture((courant) => (courant.etat !== 'ok' ? courant : {
      ...courant,
      document: { ...courant.document, [cleSection]: valeur },
      empreinte: empreinte ?? courant.empreinte,
    }))
  }, [])

  let courant = lecture.cle === cle ? lecture : CHARGEMENT
  if (actif && !calepinageId) courant = ILLISIBLE
  return {
    etat: courant.etat,
    document: courant.document,
    empreinte: courant.empreinte,
    // Change à CHAQUE lecture serveur (jamais à une application locale) : un
    // écran s'en sert pour n'hydrater sa saisie qu'une fois par lecture.
    generation: cle,
    recharger,
    appliquerSection,
  }
}

/** Vrai quand le document relu porte la section envoyée (`valeur`, ou les `champs` du pan `zone_id`). */
function sectionPortee(document, { cle, valeur, zone_id: zoneId, champs }) {
  if (zoneId == null) return memeReglage(document?.[cle], valeur)
  const pan = document?.[cle]?.find?.((z) => String(z.id) === String(zoneId))
  return !!pan && Object.entries(champs).every(([champ, v]) => memeReglage(pan[champ], v))
}

/** Le document sans les clés que l'empreinte ignore (miroir de `CLES_VOLATILES`, `services/layout.py`). */
function sansVolatiles(document) {
  const { activeAreaId: _a, scene: _s, plafondsNumerotation: _p, ...reste } = document ?? {}
  if (reste.consumption?.source) {
    const { saisi_le: _l, ...source } = reste.consumption.source
    reste.consumption = { ...reste.consumption, source }
  }
  if (Array.isArray(reste.zones)) {
    reste.zones = reste.zones.map((z) => {
      if (!z?.geometry?.solarAccess) return z
      const { computedAt: _c, ...solarAccess } = z.geometry.solarAccess
      return { ...z, geometry: { ...z.geometry, solarAccess } }
    })
  }
  return reste
}

/**
 * Vrai quand, l'envoi mis à part, le document relu est celui que l'écran connaît (`lu`, lu SOUS le jeton envoyé). Un
 * document non lu, ou lu sous un autre jeton, ne prouve rien : `false`.
 */
function resteConnu(relu, lu, { cle, zone_id: zoneId, champs, base_empreinte: base }) {
  if (!estDocument(lu?.document) || lu.empreinte !== base) return false
  let section = relu?.[cle]
  if (zoneId != null) {
    const pan = section?.find?.((z) => String(z.id) === String(zoneId))
    const ecrits = Object.fromEntries(Object.keys(champs).map((champ) => [champ, pan?.[champ]]))
    section = lu.document[cle]?.map?.((z) => (String(z?.id) === String(zoneId) ? { ...z, ...ecrits } : z))
  }
  return memeReglage(sansVolatiles({ ...lu.document, [cle]: section }), sansVolatiles(relu))
}

/** La section est écrite, mais le reste du document relu n'est pas (ou pas à coup sûr) celui de l'écran. */
export const MESSAGE_RECHARGER = 'La conception a pu changer ailleurs entre-temps : rechargez la page avant de continuer.'

/**
 * `POST layout/section/`, relu quand il reste sans réponse : si le document servi porte l'envoi, l'écriture est tenue
 * pour faite ; sinon l'erreur d'origine est relancée.
 *
 * Le jeton relu couvre le document ENTIER : il n'est rendu (`{data: {empreinte_document, roof_layout}}`) que si le reste
 * est celui que l'écran a lu (`documentLu` = `{document, empreinte}`). Sinon `{data: {empreinte_document: null},
 * aRecharger: true}` : l'appelant garde son ancien jeton, et le prochain enregistrement complet sera refusé (409) au lieu
 * d'effacer le travail d'un collègue.
 * `surRelecture()` est appelée quand la réponse manque et que la vérification commence.
 */
export async function enregistrerSectionOuRelire(calepinageId, corps, documentLu = null, surRelecture = null) {
  let relu = null
  const res = await ecrireOuRelire(
    async () => {
      try {
        return await calepinageApi.calepinages.enregistrerSectionLayout(calepinageId, corps)
      } catch (err) {
        if (estDelaiDepasse(err)) surRelecture?.()
        throw err
      }
    },
    calepinageId, corps.base_empreinte, (document) => {
      if (!sectionPortee(document, corps)) return false
      relu = document
      return true
    },
  )
  if (!relu) return res
  if (!resteConnu(relu, documentLu, corps)) return { ...res, data: { empreinte_document: null }, aRecharger: true }
  return { ...res, data: { ...res.data, roof_layout: relu } }
}

/**
 * Écrit UNE section du document par `layout/section/`.
 *
 * Le jeton est celui de l'atelier vivant quand il existe (il a pu avancer
 * depuis la lecture de l'onglet), sinon celui de la lecture. Rend
 * `{ ok: true, empreinte }` ou `{ ok: false, conflit, motif }` ; un 409 est un
 * `conflit` (le document a changé ailleurs : l'appelant relit). `documentLu` =
 * la lecture de l'onglet (`{document, empreinte}`) ; un succès qui porte `avis`
 * demande de recharger (voir `enregistrerSectionOuRelire`) : l'écran le dit.
 */
export async function ecrireSection({
  calepinageId, cle, valeur, empreinte, documentVivant = null, documentLu = null, surRelecture = null,
}) {
  const base = documentVivant?.empreinte || empreinte
  // `''` = jeton d'un document encore vide (ACAL360) ; `null` = jamais lu.
  if (base == null) {
    return { ok: false, conflit: false, motif: MESSAGE_ILLISIBLE }
  }
  try {
    const res = await enregistrerSectionOuRelire(
      calepinageId, { cle, valeur, base_empreinte: base }, documentLu, surRelecture,
    )
    const apres = res?.data?.empreinte_document ?? null
    if (documentVivant?.appliquerSection) {
      documentVivant.appliquerSection(cle, valeur, apres)
    }
    return { ok: true, empreinte: apres, ...(res?.aRecharger ? { avis: MESSAGE_RECHARGER } : {}) }
  } catch (e) {
    // Réponse perdue et rien de confirmé à la relecture : l'écriture peut encore aboutir, aucun échec n'est affirmé.
    if (estDelaiDepasse(e)) return { ok: false, conflit: false, motif: MESSAGE_ENREGISTREMENT_EXPIRE }
    // ACAL280 — DEUX 409 : jeton périmé (`document_modifie` → relire) ≠ verrou
    // (devis accepté : SON motif, jamais « a changé ailleurs ») ; un 400 dit le
    // motif de son champ (décodeur commun). Jamais un message générique quand
    // le serveur a parlé.
    const lu = lireConflit(e)
    const conflit = lu?.documentModifie === true
    return { ok: false, conflit, motif: (conflit ? '' : lu?.motif) || messageRefus(e) }
  }
}

/**
 * ACAL1816 — `documentVivant.appliquerSection` de l'atelier (`ecrireSection` ci-dessus) :
 * appliquer à la scène une section ÉCRITE par l'onglet et reprendre le jeton rendu. Une section
 * écrite (empreinte servie) EST enregistrée : si la scène était propre avant, sa référence est
 * reprise (`rebaserScene`), sinon le profil d'horizon enregistré repassait l'en-tête à
 * « Modifications non enregistrées ». Une scène déjà modifiée ailleurs le reste.
 */
export function appliquerSectionEcrite(
  { appliquerALaScene, poserEmpreinte, sceneModifiee, rebaserScene }, cle, valeur, empreinteApres,
) {
  const propreAvant = !sceneModifiee()
  appliquerALaScene(cle, valeur)
  if (!empreinteApres) return
  poserEmpreinte(empreinteApres)
  avancerJeton(empreinteApres) // « Reprendre » et « Réessayer » rechargent sur CE document
  if (propreAvant) rebaserScene()
}

/** Une latitude lisible (nombre fini dans [-90, 90]), sinon `null`. */
function latitude(brut) {
  if (brut === null || brut === undefined || brut === '') return null
  const v = Number(brut)
  return Number.isFinite(v) && v >= -90 && v <= 90 ? v : null
}

/**
 * ACAL251 — LA latitude du site pour les onglets Horizon / Course du soleil :
 * celle de l'épingle du document (`pin.lat`) ; à défaut (calepinage NEUF, aucun
 * pin écrit), celle du repère servi par le détail
 * (`contexte_geographique.pin`, crm.selectors.repere_toit). `null` sinon —
 * jamais une latitude devinée.
 */
export function useLatitudeDuSite(calepinageId, document) {
  const duDocument = latitude(document?.pin?.lat)
  const aRelire = document != null && duDocument === null && !!calepinageId
  const [repli, setRepli] = useState({ cle: null, valeur: null })
  useEffect(() => {
    if (!aRelire) return undefined
    let annule = false
    Promise.resolve()
      .then(() => calepinageApi.calepinages.get(calepinageId))
      .then((res) => {
        if (!annule) {
          setRepli({ cle: calepinageId, valeur: latitude(res?.data?.contexte_geographique?.pin?.lat) })
        }
      })
      .catch(() => {})
    return () => { annule = true }
  }, [aRelire, calepinageId])
  if (duDocument !== null) return duDocument
  return repli.cle === calepinageId ? repli.valeur : null
}
