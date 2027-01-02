// QG10, GAMMES — les deux créations de devis frères : trois variantes de prix (−p, standard, +p) et une seconde gamme.
// Leurs fenêtres, leurs clés d'idempotence, puis la comparaison côte à côte du devis source.
import { useRef, useState } from 'react'
import { toast } from '../../../ui'
import ventesApi from '../../../api/ventesApi.js'
import { frenchError } from './devisListHelpers.js'

export function useVariantesDevis({ accesVariantePct, relire, ecrire, fiche, ouvrirVersions }) {
  // ── QG10 — Modale « Variantes » : confirmer / éditer le pourcentage avant
  //    de créer les 3 variantes (−p / standard / +p) puis router vers la
  //    comparaison côte-à-côte (panneau versions de la liste). ──
  const [varianteTarget, setVarianteTarget] = useState(null) // devis source
  const [variantePct, setVariantePct] = useState('20')       // % éditable
  const [varianteBusy, setVarianteBusy] = useState(false)
  const [varianteLoadingCfg, setVarianteLoadingCfg] = useState(false)

  // ── GAMMES (fondateur 2026-08-18) — Modale « Créer une variante de gamme » :
  //    crée le devis FRÈRE d'une seconde gamme (mécanique de variantes QJ15).
  //    Les libellés sont LIBRES ; « Essentielle » / « Premium » ne sont que des
  //    défauts proposés, jamais une marque imposée. ──
  const [gammeTarget, setGammeTarget] = useState(null)
  const [gammeNom, setGammeNom] = useState('Premium')
  const [gammeNomSource, setGammeNomSource] = useState('Essentielle')
  const [gammeRecommandee, setGammeRecommandee] = useState(false)
  const [gammeBusy, setGammeBusy] = useState(false)

  // La comparaison s'ouvre sur le devis source, et l'adresse la garde (`?variantes=`).
  const comparer = (id) => {
    ouvrirVersions(id)
    ecrire(fiche ? { variantes: id } : { devis: id, variantes: id })
  }

  // QG10 — ouvre la modale Variantes : pré-remplit le pourcentage depuis la
  // config société (CompanyProfile.variante_pct via GET variante-config), avec
  // repli à 20 % si la lecture échoue. La saisie exige `parametres_modifier`
  // (sinon champ en lecture seule).
  // ACNC13 — une clé d'idempotence par ouverture de dialogue (variante, gamme),
  // gardée entre deux clics (renvoi après coupure réseau), remise à zéro au succès.
  // L92K-4 — variantes : UNE clé par devis et par pourcentage, gardée même si la fenêtre est fermée puis rouverte après
  // une réponse perdue : le serveur rejoue les mêmes variantes, jamais un second jeu.
  const clesVarianteRef = useRef(new Map())
  const varianteEnVolRef = useRef(false)
  const cleGammeRef = useRef(null)
  const nouvelleCle = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  const openVarianteModal = async (d) => {
    setVarianteTarget(d)
    setVariantePct('20')
    setVarianteBusy(false)
    setVarianteLoadingCfg(true)
    try {
      const res = await ventesApi.getVarianteConfig()
      const pct = res?.data?.variante_pct
      if (pct != null) {
        // Chaîne décimale (« 17.50 ») gardée telle quelle, jamais arrondie (AERR148).
        const n = parseFloat(pct)
        if (Number.isFinite(n)) setVariantePct(String(n))
      }
    } catch (err) {
      // Repli : 20 % par défaut déjà posé.
      console.warn('DevisList.openVarianteModal : config de variante indisponible', err)
    } finally {
      setVarianteLoadingCfg(false)
    }
  }
  // Tant qu'un envoi court, la fenêtre ne se ferme pas (Échap, clic dehors) : rouverte, elle permettait un second envoi.
  const closeVarianteModal = () => { if (!varianteEnVolRef.current) { setVarianteTarget(null); setVarianteBusy(false) } }

  // QG10 — crée les 3 variantes avec le pourcentage confirmé, puis navigue vers
  // la comparaison côte-à-côte : la liste avec le panneau « versions » du devis
  // source déplié (les variantes partagent son version_parent → elles y
  // apparaissent groupées). On passe le % en override de requête ; le backend
  // reste seul juge des rôles (403 si écriture non autorisée — ici on n'écrit
  // pas la config, on override juste la génération, ouverte aux responsables).
  const submitVariante = async () => {
    const d = varianteTarget
    if (!d || varianteEnVolRef.current) return
    varianteEnVolRef.current = true
    setVarianteBusy(true)
    try {
      const pct = parseFloat(variantePct)
      const payload = (accesVariantePct === 'visible' && Number.isFinite(pct) && pct > 0 && pct < 100)
        ? { variante_pct: pct } : {}
      const demande = `${d.id}|${payload.variante_pct ?? ''}`
      if (!clesVarianteRef.current.has(demande)) clesVarianteRef.current.set(demande, nouvelleCle())
      await ventesApi.dupliquerVariante(d.id, { ...payload, idempotency_key: clesVarianteRef.current.get(demande) })
      clesVarianteRef.current.delete(demande)
      varianteEnVolRef.current = false
      relire()
      toast.success(`Variantes créées pour ${d.reference}.`)
      closeVarianteModal()
      // Route vers la comparaison : panneau versions du devis source ouvert.
      comparer(d.id)
    } catch (err) {
      toast.error(frenchError(err, 'Création variantes impossible.'))
    } finally {
      varianteEnVolRef.current = false
      setVarianteBusy(false)
    }
  }

  // GAMMES — ouvre la modale « Créer une variante de gamme ». Les deux libellés
  // sont pré-remplis avec les défauts proposés et restent librement éditables.
  const openGammeModal = (d) => {
    cleGammeRef.current = nouvelleCle()
    setGammeTarget(d)
    setGammeNom('Premium')
    setGammeNomSource(d?.etude_resume?.gamme_nom || d?.etude_params?.gamme?.nom || 'Essentielle')
    setGammeRecommandee(false)
    setGammeBusy(false)
  }
  const closeGammeModal = () => { setGammeTarget(null); setGammeBusy(false) }

  // GAMMES — crée le devis frère de la seconde gamme puis ouvre la comparaison
  // côte-à-côte (les deux gammes partagent version_parent → panneau versions).
  const submitGamme = async () => {
    const d = gammeTarget
    if (!d) return
    const nom = (gammeNom || '').trim()
    if (!nom) { toast.error('Donnez un nom à la gamme.'); return }
    setGammeBusy(true)
    try {
      await ventesApi.dupliquerVarianteGamme(d.id, {
        nom,
        nom_source: (gammeNomSource || '').trim() || undefined,
        recommandee: gammeRecommandee,
        idempotency_key: cleGammeRef.current,
      })
      cleGammeRef.current = null
      relire()
      toast.success(`Gamme « ${nom} » créée pour ${d.reference}.`)
      closeGammeModal()
      comparer(d.id)
    } catch (err) {
      toast.error(frenchError(err, 'Création de la gamme impossible.'))
    } finally {
      setGammeBusy(false)
    }
  }

  return {
    varianteTarget, variantePct, setVariantePct, varianteBusy, varianteLoadingCfg,
    openVarianteModal, closeVarianteModal, submitVariante,
    gammeTarget, gammeNom, setGammeNom, gammeNomSource, setGammeNomSource, gammeRecommandee, setGammeRecommandee,
    gammeBusy, openGammeModal, closeGammeModal, submitGamme,
  }
}
