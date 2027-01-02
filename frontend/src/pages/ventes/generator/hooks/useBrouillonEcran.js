// SPL54 — LE BROUILLON LOCAL ET LA GARDE DE SORTIE, déplacés tels quels de
// DevisGenerator.jsx : `draftKey`, `draftSnapshot`, le prédicat `dirty`
// (EZ4, QJR581 : référence d'écran), `useDraftAutosave`, `useDirtyGuard`,
// brouillon périmé / proposable, `marquerEnregistre`, `handleRestoreDraft`.
// Corps verbatim ; `ctx` porte, nom par nom, ce que le corps lit du
// composant. Appelé à la MÊME position (ordre des hooks inchangé).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { toast } from '../../../../ui/confirm'
import { useDirtyGuard } from '../../../../ui/useDirtyGuard'
import { suivreGestes } from '../../../../ui/suivreGestes'
import { useDraftAutosave } from '../../../../ui/useDraftAutosave'
import { DEFAULT_MONTHLY_BILLS } from '../../../../features/ventes/solar'
import { withKeys } from '../../../../features/ventes/quote/ligneFabrique.js'
import { profilCiVide } from '../../../../features/ventes/quote/profilCi'
import { cleBrouillon, oublierDevis, renvoiVersDevis } from '../cleBrouillon'

const signatureLignes = (ls) => JSON.stringify(ls.map((l) => [
  l._key, l.produit, l.designation, l.quantite, l.prixManuel, l.quantiteManuelle]))

// Les champs saisis du devis : jamais la frappe de RECHERCHE d'une liste, ni le champ natif caché (`aria-hidden`) d'une
// liste déroulante, qui émet un « change » quand l'ÉCRAN pose sa valeur.
const CHAMPS_DU_DEVIS = ['input:not([role="combobox"])', 'textarea', 'select']
  .map((champ) => `#gen-form ${champ}:not([aria-hidden])`).join(', ')

// Un état posé PENDANT la capture est rendu par le navigateur avant que le champ n'ait reçu sa frappe : React y remettait
// l'ancienne valeur et la première touche était perdue (« 2600 » tapé sur 1700 donnait 1700600). Il attend donc la fin.
const apresLEvenement = (faire) => { setTimeout(faire, 0) }

export function useBrouillonEcran(ctx) {
  const {
    editId, leadId, clientId, dateValidite, scenario, recommendedChoice, note, fHiver, fEte,
    monthly, provenanceMois, distributeur, realBillMode, realBillMad, realBillKwh, realBillSaisi,
    distributeurChoisi, nbPanneaux, panelW, structureType, structureProduitId, lines,
    tauxTva, discountPct, multiMode, nombreProprietes, villaGroups, modeInstallation,
    consoMensuelle, categorieCommerciale, commercialAnswers, tensionRaccordement, profilCi,
    prixCible, remiseMax, accessoiresOnly, horsReseau, horsReseauTouched, pompeCv, pompeType,
    pompeAlim, pompeHmt, pompeDebit, pompeProfondeur, pompeDistance, farmRegion, farmCrop,
    farmSurfaceHa, farmIrrigation, ecoPompage, attestationAgricole, farmHmtStatic, farmHmtDrawdown,
    pompageSaisie, conditions, echeancierSaisie, tarifSaisie, ecoCi, captureReferenceJusqua,
    editDevis, setLeadId, setClientId, setDateValidite, dispatchSizing, setRecommendedChoice,
    setNote, setFHiver, setFEte, setMonthly, setConditions, setEcheancierSaisie, setTarifSaisie,
    setEcoCi, setProvenanceMois, setDistributeur, setRealBillMode, setRealBillMad, setRealBillKwh,
    setRealBillSaisi, setDistributeurChoisi, setLines, linesInitialized, setTauxTva,
    setDiscountPct, setMultiMode, setNombreProprietes, setVillaGroups, setConsoMensuelle,
    setCategorieCommerciale, setCommercialAnswers, setProfilCi, setPrixCible, setRemiseMax,
    setAccessoiresOnly, setHorsReseau, setHorsReseauTouched, setPompeCv, setPompeType, setPompeHmt,
    setPompeDebit, setPompeProfondeur, setPompeDistance, setFarmRegion, setFarmCrop,
    setFarmSurfaceHa, setFarmIrrigation, setEcoPompage, setAttestationAgricole, setFarmHmtStatic,
    setFarmHmtDrawdown, setPompageSaisie,
    // V-E-12 — la porte d'entrée de l'écran : { lead, client, auto }.
    entree = {},
  } = ctx

  // ── VX62 — Brouillon auto + garde de sortie ──
  // Le formulaire (2 300+ lignes, ~20 min de saisie) n'avait NI brouillon NI
  // garde : un onglet fermé/un swipe retour = tout perdu. On sauvegarde un
  // snapshot débouncé dans localStorage (clé scopée lead/client/édition), on
  // propose « Reprendre le brouillon » au montage, on purge au succès, et on
  // pose useDirtyGuard pour la fermeture d'onglet.
  // V-E-12 — juste après une reconnexion, le compte n'a pas encore d'identifiant
  // (`setCredentials` puis `/auth/me/`) : le dernier connu tient.
  const compte = useSelector((s) => s.auth?.user?.id ?? null)
  const [premierCompte] = useState(compte)
  const auteur = compte ?? premierCompte
  const { lead: leadEntree, client: clientEntree } = entree
  // Devis créé DEPUIS cet écran de création : sa saisie est rangée sous SA clé d'édition, et la porte d'entrée y renvoie.
  // Sans cela, la page rechargée remettait la saisie en création et en faisait un second devis.
  const creeIci = editId ? null : editDevis?.id ?? null
  const porte = useMemo(
    () => cleBrouillon({ lead: leadEntree, client: clientEntree }, premierCompte, globalThis.localStorage),
    [leadEntree, clientEntree, premierCompte])
  const edite = editId || creeIci
  const draftKey = useMemo(
    () => (edite ? cleBrouillon({ edit: edite }, premierCompte, globalThis.localStorage) : porte),
    [edite, porte, premierCompte])
  const renvoi = useMemo(() => (creeIci ? renvoiVersDevis(porte, creeIci, auteur) : null), [creeIci, porte, auteur])
  // `{ creation: { cle, corps? } }` : la demande de création partie d'ici, gardée avec la saisie.
  const creationRef = useRef(null)
  const lireCreation = useCallback(() => creationRef.current ?? {}, [])
  // Snapshot des champs éditables saillants (les référentiels leads/clients/
  // produits ne sont jamais persistés — seulement la saisie de l'utilisateur).
  const draftSnapshot = useMemo(() => ({
    leadId, clientId, dateValidite, scenario, recommendedChoice, note,
    fHiver, fEte, monthly, provenanceMois, distributeur, realBillMode, realBillMad, realBillKwh,
    realBillSaisi, distributeurChoisi,
    nbPanneaux, panelW, structureType, structureProduitId, lines, tauxTva, discountPct,
    multiMode, nombreProprietes, villaGroups, modeInstallation, consoMensuelle,
    categorieCommerciale, commercialAnswers,
    tensionRaccordement, profilCi,
    prixCible, remiseMax, accessoiresOnly, horsReseau, horsReseauTouched,
    pompeCv, pompeType, pompeAlim, pompeHmt, pompeDebit, pompeProfondeur,
    pompeDistance, farmRegion, farmCrop, farmSurfaceHa,
    farmIrrigation, ecoPompage, attestationAgricole, farmHmtStatic,
    farmHmtDrawdown, pompageSaisie,
    // AGNR30 — conditions, échéancier, tarif déclaré et éco C&I : les
    // modifier arme la garde de sortie et crée un brouillon local.
    conditions, echeancierSaisie, tarifSaisie, ecoCi,
  }), [
    leadId, clientId, dateValidite, scenario, recommendedChoice, note,
    fHiver, fEte, monthly, provenanceMois, distributeur, realBillMode, realBillMad, realBillKwh,
    realBillSaisi, distributeurChoisi,
    nbPanneaux, panelW, structureType, structureProduitId, lines, tauxTva, discountPct,
    multiMode, nombreProprietes, villaGroups, modeInstallation, consoMensuelle,
    categorieCommerciale, commercialAnswers,
    tensionRaccordement, profilCi,
    prixCible, remiseMax, accessoiresOnly, horsReseau, horsReseauTouched,
    pompeCv, pompeType, pompeAlim, pompeHmt, pompeDebit, pompeProfondeur,
    pompeDistance, farmRegion, farmCrop, farmSurfaceHa,
    farmIrrigation, ecoPompage, attestationAgricole, farmHmtStatic,
    farmHmtDrawdown, pompageSaisie,
    conditions, echeancierSaisie, tarifSaisie, ecoCi,
  ])
  // « Dirty » = l'utilisateur a réellement saisi quelque chose de significatif
  // (au moins un identifiant de cible OU une note OU des factures OU des
  // paramètres techniques). Tant que le formulaire est vierge, ni brouillon ni
  // garde ne s'activent (évite un bandeau/blocage sur un simple montage).
  // EZ4 — L'ANGLE MORT DU BROUILLON : `dirty` ignorait `lines`, `discountPct`,
  // `tauxTva` et `villaGroups` — or ces quatre champs sont DÉJÀ dans
  // `draftSnapshot` ci-dessus. Un utilisateur qui n'avait fait qu'ajouter des
  // LIGNES (le cœur du devis) n'était donc ni sauvegardé ni protégé par la
  // garde de fermeture d'onglet. Seul ce prédicat était à corriger.
  const [compositionDefaut, setCompositionDefaut] = useState(null)
  if (compositionDefaut == null && !editId && lines.length > 0 && lines.every((l) => l.compose)) {
    setCompositionDefaut(signatureLignes(lines))
  }
  // ATST56 — la composition par défaut (lignes `compose`) n'est pas une
  // saisie : sa signature est capturée UNE fois en création, et seul un écart
  // (désignation, produit, quantité, verrous) compte ; prix et TVA exclus.
  const lignesSaisies = compositionDefaut != null
    ? signatureLignes(lines) !== compositionDefaut
    : lines.some(
      (l) => l.produit || (l.designation || '').trim() || parseFloat(l.prix_unit_ttc) > 0,
    )
  const remiseSaisie = parseFloat(discountPct) > 0
  // AGNR28 — le taux d'EN-TÊTE n'est plus saisissable (aucun total ne le lit) :
  // il ne rend plus le formulaire « non vierge ».
  // `villaGroups` a des libellés PAR DÉFAUT : le signal utile est le mode
  // multi-propriétés lui-même (défaut 'none'), pas la présence de libellés.
  const villasSaisies = multiMode !== 'none'
  const formulaireNonVierge = Boolean(
    leadId || clientId || note || fHiver || fEte || nbPanneaux
    || consoMensuelle || prixCible || pompeHmt || pompeDebit || farmSurfaceHa
    || lignesSaisies || remiseSaisie || villasSaisies,
  )
  // QJR581 — « dirty » veut dire « DIFFÉRENT de la référence » : l'état que le
  // mappeur `?edit=` vient de poser (édition) ou le dernier enregistrement
  // réussi. Sans référence : non-vacuité en création, jamais en édition (le
  // devis n'est pas encore chargé). Avant, ouvrir un devis sans rien toucher
  // écrivait un « brouillon non enregistré » et armait la garde de sortie,
  // même après un enregistrement réussi.
  const snapshotJson = useMemo(() => JSON.stringify(draftSnapshot), [draftSnapshot])
  const [referenceEcran, setReferenceEcran] = useState(null)
  // R5A-N5 — en ÉDITION, « modifié » ne compte qu'à partir d'un vrai geste de l'utilisateur : jusque-là la référence suit
  // l'écran (le mappeur `?edit=`, les réglages société et les relectures qui se posent APRÈS la fenêtre de 1,5 s ne
  // sont pas ses retouches). Au premier geste (capture, avant qu'il n'agisse) la référence est figée à l'écran d'avant lui.
  const gestesRef = useRef(null)
  // Le geste est AUSSI un état : `dirty` ne peut jamais être vrai, même le temps d'un rendu, avant lui (la référence qui suit
  // l'écran n'est posée qu'en effet, un rendu plus tard : sans cela l'écran affichait un instant « Modifications non enregistrées »).
  const [gesteSur, setGesteSur] = useState(null)
  const snapshotRef = useRef(snapshotJson)
  snapshotRef.current = snapshotJson // eslint-disable-line react-hooks/refs -- dernier écran rendu, lu au geste (D-ENF22)
  // D1 — une retouche faite PENDANT la fenêtre de capture entre dans la référence : `dirty` ne la voit pas. Elle est
  // retenue ici, pour ne jamais dire « rien à enregistrer » à qui vient de saisir.
  const retoucheAbsorbeeRef = useRef(false)
  // V-E-12 — saisie remise en place toute seule : la référence reste celle du devis CHARGÉ jusqu'au prochain
  // enregistrement (ou rechargement) ; sinon ce qui vient d'être remis passerait pour « déjà enregistré ».
  const referenceFigeeRef = useRef(false)
  useEffect(() => {
    if (!editId) {
      // Arrivée par un lead ou un client : ce que l'écran pré-remplit seul n'est pas une saisie. Gardé, il reviendrait
      // à la visite suivante à la place de la fiche à jour.
      // Compte : une frappe dans un champ, ou un bouton du formulaire (« Auto-remplir », « + Ligne », une liste).
      const surSaisie = (e) => {
        const cible = e.target
        if (e.type === 'click' ? cible?.closest?.('#gen-form button') : cible?.matches?.(CHAMPS_DU_DEVIS)) apresLEvenement(() => setGesteSur('creation'))
      }
      const gestes = ['input', 'change', 'click']
      gestes.forEach((nom) => document.addEventListener(nom, surSaisie, { capture: true }))
      return () => gestes.forEach((nom) => document.removeEventListener(nom, surSaisie, { capture: true }))
    }
    retoucheAbsorbeeRef.current = false
    const suivi = suivreGestes(document, () => {
      if (!referenceFigeeRef.current) setReferenceEcran(snapshotRef.current)
      setGesteSur(editId)
    })
    gestesRef.current = suivi
    // V-E-12 — une FRAPPE pendant la fenêtre de capture (1,5 s après l'ouverture) entrait dans la référence : jamais
    // dite « non enregistrée », jamais gardée sur l'appareil. La référence se fige donc à l'écran d'avant la frappe.
    const surFrappe = (e) => {
      if (referenceFigeeRef.current || Date.now() >= captureReferenceJusqua.current || !e.target?.matches?.(CHAMPS_DU_DEVIS)) return
      const avant = snapshotRef.current
      referenceFigeeRef.current = true
      apresLEvenement(() => { setReferenceEcran(avant); setGesteSur(editId) })
    }
    const frappes = ['input', 'change']
    frappes.forEach((nom) => document.addEventListener(nom, surFrappe, { capture: true }))
    return () => {
      suivi.arreter(); gestesRef.current = null
      frappes.forEach((nom) => document.removeEventListener(nom, surFrappe, { capture: true }))
    }
  }, [editId]) // eslint-disable-line react-hooks/exhaustive-deps -- captureReferenceJusqua est un ref (stable) (D-ENF22)
  useEffect(() => {
    if (referenceFigeeRef.current) return
    // Création jamais enregistrée en entier : aucune référence à suivre. Le registre du devis à peine créé rouvrait la
    // fenêtre, et toute la saisie passait pour « déjà enregistrée » : plus gardée, plus de mise en garde à la sortie.
    if (!editId && referenceEcran == null) return
    const sansGeste = Boolean(editId) && gestesRef.current != null && !gestesRef.current.aGeste()
    if (sansGeste || Date.now() < captureReferenceJusqua.current) {
      if (!sansGeste) retoucheAbsorbeeRef.current = true
      setReferenceEcran(snapshotJson)
    }
  }, [snapshotJson, editId]) // eslint-disable-line react-hooks/exhaustive-deps -- captureReferenceJusqua est un ref (stable), referenceEcran se lit sans relancer (D-ENF22)
  const dirty = referenceEcran != null
    ? (!editId || gesteSur === editId) && snapshotJson !== referenceEcran
    : (editId ? false : formulaireNonVierge)
  const { restored, restore, discard, clear: purger, savedAt, garder } = useDraftAutosave(draftKey, draftSnapshot, {
    enabled: dirty && Boolean(edite || gesteSur || !(leadEntree || clientEntree)),
    auteur, annexe: edite ? null : lireCreation, renvoi,
    version: edite ? (editDevis?.updated_at ?? null) : undefined,
  })
  useDirtyGuard(dirty)
  const creeRef = useRef(null)
  const clear = () => {
    referenceFigeeRef.current = false
    creationRef.current = null
    purger()
    oublierDevis(editId || creeRef.current, auteur, globalThis.localStorage)
  }
  const creation = {
    enCours: () => creationRef.current?.creation ?? null,
    // Écrit AVANT l'envoi : une page fermée pendant la requête retrouve la même demande.
    noter: (demande) => { creationRef.current = { creation: demande }; garder() },
    // La réponse est là : tout de suite, sans attendre un rendu, la porte renvoie au devis et sa saisie le suit.
    faite: (devis) => {
      creationRef.current = null
      creeRef.current = devis.id
      const magasin = globalThis.localStorage
      const { cle, valeur } = renvoiVersDevis(porte, devis.id, auteur)
      try {
        magasin.setItem(`taqinor:draft:${cleBrouillon({ edit: devis.id }, premierCompte, magasin)}`, JSON.stringify({
          savedAt: new Date().toISOString(), version: devis.updated_at ?? null,
          ...(auteur == null ? {} : { auteur }), data: draftSnapshot,
        }))
        magasin.setItem(`taqinor:draft:${cle}`, JSON.stringify(valeur))
      } catch (e) {
        console.warn('Saisie non gardée : stockage de cet appareil indisponible.', e)
      }
    },
  }
  // QJR581 — un brouillon local d'édition n'est repris que s'il porte la
  // version COURANTE du devis ; sinon (devis modifié depuis, ou brouillon
  // d'avant QJR581 sans version) il est purgé, avec une notice.
  const brouillonPerime = Boolean(editId && restored && editDevis
    && restored.version !== editDevis.updated_at)
  const brouillonProposable = Boolean(restored
    && (!editId || (editDevis && restored.version === editDevis.updated_at)))
  useEffect(() => {
    if (!brouillonPerime) return
    discard()
    toast.info('Brouillon local ignoré : ce devis a été modifié depuis.')
  }, [brouillonPerime, discard])
  // Après un enregistrement réussi, l'état courant DEVIENT la référence.
  const marquerEnregistre = () => {
    retoucheAbsorbeeRef.current = false
    referenceFigeeRef.current = false
    setReferenceEcran(snapshotJson)
  }

  // Restauration : réinjecte le snapshot sauvegardé dans tous les setters.
  const handleRestoreDraft = () => {
    if (!editId && restored?.creation) creationRef.current = { creation: restored.creation }
    const d = restore()
    if (!d) return
    // Des lignes reprises sont une saisie, même encore marquées « composées ».
    setCompositionDefaut('')
    if (d.leadId != null) setLeadId(d.leadId)
    if (d.clientId != null) setClientId(d.clientId)
    if (d.dateValidite != null) setDateValidite(d.dateValidite)
    // QJR641 — un vieux brouillon qui porte encore `instType` : clé ignorée.
    // Le scénario du brouillon local est lui aussi un choix déjà posé : un lead
    // sélectionné après restauration ne le réécrit pas. QJR99 — même effet
    // qu'avant (`scenarioTouched.current = true` + `setScenario`), en UNE
    // transition. Il DOIT précéder le marché ci-dessous : c'est ce qui empêche
    // `MARCHE_CHANGE` de reposer le défaut du marché par-dessus.
    if (d.scenario != null) dispatchSizing({ type: 'SAISI', champ: 'scenario', valeur: d.scenario })
    if (d.recommendedChoice != null) setRecommendedChoice(d.recommendedChoice)
    if (d.note != null) setNote(d.note)
    if (d.fHiver != null) setFHiver(d.fHiver)
    if (d.fEte != null) setFEte(d.fEte)
    if (d.monthly != null) setMonthly(d.monthly)
    // AGNR30 — conditions, échéancier, tarif déclaré, éco C&I.
    if (d.conditions != null) setConditions(d.conditions)
    if (d.echeancierSaisie != null) setEcheancierSaisie(d.echeancierSaisie)
    if (d.tarifSaisie != null) setTarifSaisie(d.tarifSaisie)
    if (d.ecoCi != null) setEcoCi(d.ecoCi)
    // AGNR13 — la provenance revient avec le brouillon ; un brouillon ancien
    // (sans elle) garde la règle d'avant : une série modifiée = saisie.
    if (Array.isArray(d.provenanceMois) && d.provenanceMois.length === 12) {
      setProvenanceMois(d.provenanceMois)
    } else if (Array.isArray(d.monthly)
      && d.monthly.some((v, i) => Number(v) !== DEFAULT_MONTHLY_BILLS[i])) {
      setProvenanceMois(Array(12).fill('tapee'))
    }
    if (d.distributeur != null) setDistributeur(d.distributeur)
    if (d.realBillMode != null) setRealBillMode(d.realBillMode)
    if (d.realBillMad != null) setRealBillMad(d.realBillMad)
    if (d.realBillKwh != null) setRealBillKwh(d.realBillKwh)
    if (d.realBillSaisi != null) setRealBillSaisi(!!d.realBillSaisi)
    if (d.distributeurChoisi != null) setDistributeurChoisi(!!d.distributeurChoisi)
    // QJR99 — les champs du reducer se restaurent par dispatch. `REOUVERTURE`
    // pose le compte de panneaux SANS le marquer « touché » (comportement
    // historique : un brouillon restauré n'est pas une frappe) ; `SAISI panelW`
    // n'a jamais eu de drapeau propre. `MARCHE_CHANGE` en origine
    // `programme` ne marque pas le marché non plus — le lead peut encore le
    // pré-régler, exactement comme avant.
    if (d.panelW != null) dispatchSizing({ type: 'SAISI', champ: 'panelW', valeur: d.panelW })
    if (d.nbPanneaux != null) dispatchSizing({ type: 'REOUVERTURE', devis: { panneaux: d.nbPanneaux } })
    if (d.structureType != null) dispatchSizing({ type: 'SAISI', champ: 'structure', valeur: d.structureType })
    // STKCAT10 — le PRODUIT de structure se restaure comme le reste du
    // brouillon : sans ça, reprendre un brouillon reperdait la pergola
    // choisie et recomposait en acier, en silence.
    if (d.structureProduitId != null) {
      dispatchSizing({ type: 'SAISI', champ: 'structureProduit', valeur: d.structureProduitId })
    }
    // AGNR44 — un ancien brouillon peut porter `dayUsage` : ignoré (plus de curseur).
    // eslint-disable-next-line react-hooks/immutability -- linesInitialized : useRef de la coquille reçu du ctx (D-ENF22)
    if (Array.isArray(d.lines)) { setLines(withKeys(d.lines)); linesInitialized.current = true }
    if (d.tauxTva != null) setTauxTva(d.tauxTva)
    if (d.discountPct != null) setDiscountPct(d.discountPct)
    if (d.multiMode != null) setMultiMode(d.multiMode)
    if (d.nombreProprietes != null) setNombreProprietes(d.nombreProprietes)
    if (Array.isArray(d.villaGroups)) setVillaGroups(d.villaGroups)
    if (d.modeInstallation != null) {
      dispatchSizing({ type: 'MARCHE_CHANGE', mode: d.modeInstallation, origine: 'programme' })
    }
    if (d.consoMensuelle != null) setConsoMensuelle(d.consoMensuelle)
    if (d.categorieCommerciale != null) setCategorieCommerciale(d.categorieCommerciale)
    if (d.commercialAnswers && typeof d.commercialAnswers === 'object') setCommercialAnswers(d.commercialAnswers)
    if (d.tensionRaccordement != null) {
      dispatchSizing({ type: 'SAISI', champ: 'tension', valeur: d.tensionRaccordement })
    }
    if (d.profilCi && typeof d.profilCi === 'object') setProfilCi({ ...profilCiVide(), ...d.profilCi })
    if (d.prixCible != null) setPrixCible(d.prixCible)
    if (d.remiseMax != null) setRemiseMax(d.remiseMax)
    if (d.accessoiresOnly != null) setAccessoiresOnly(d.accessoiresOnly)
    // OFFGRID — un choix déjà posé (brouillon local) est un choix EXPLICITE :
    // il ferme `horsReseauTouched`, sinon un lead appliqué après restauration
    // écraserait le raccordement que le vendeur avait retenu.
    if (d.horsReseau != null) { setHorsReseau(d.horsReseau); setHorsReseauTouched(true) }
    if (d.pompeCv != null) setPompeCv(d.pompeCv)
    if (d.pompeType != null) setPompeType(d.pompeType)
    if (d.pompeAlim != null) dispatchSizing({ type: 'SAISI', champ: 'pompeAlim', valeur: d.pompeAlim })
    if (d.pompeHmt != null) setPompeHmt(d.pompeHmt)
    if (d.pompeDebit != null) setPompeDebit(d.pompeDebit)
    if (d.pompeProfondeur != null) setPompeProfondeur(d.pompeProfondeur)
    if (d.pompeDistance != null) setPompeDistance(d.pompeDistance)
    // AGNR26 — `pompeHeures` d'un brouillon ancien est ignoré (champ retiré).
    if (d.farmRegion != null) setFarmRegion(d.farmRegion)
    if (d.farmCrop != null) setFarmCrop(d.farmCrop)
    if (d.farmSurfaceHa != null) setFarmSurfaceHa(d.farmSurfaceHa)
    if (d.farmIrrigation != null) setFarmIrrigation(d.farmIrrigation)
    if (d.ecoPompage && typeof d.ecoPompage === 'object') setEcoPompage(d.ecoPompage)
    if (d.attestationAgricole && typeof d.attestationAgricole === 'object') {
      setAttestationAgricole(d.attestationAgricole)
    }
    if (d.farmHmtStatic != null) setFarmHmtStatic(d.farmHmtStatic)
    if (d.farmHmtDrawdown != null) setFarmHmtDrawdown(d.farmHmtDrawdown)
    if (d.pompageSaisie && typeof d.pompageSaisie === 'object') setPompageSaisie(d.pompageSaisie)
  }

  // V-E-12 — LA SAISIE RETROUVÉE SE REMET EN PLACE TOUTE SEULE, quand elle est du compte connecté. Un brouillon sans
  // auteur (d'avant ce lot) reste proposé par le bandeau ; un devis automatique (`auto`) crée le sien : rien n'est remis.
  const repriseAuto = brouillonProposable && !entree.auto
    && auteur != null && String(restored.auteur ?? '') === String(auteur)
  const [reprise, setReprise] = useState(null) // { savedAt } : bandeau « remise en place »
  const reprendreSeul = () => {
    setGesteSur(editId || 'creation')
    if (editId) {
      setReferenceEcran(snapshotRef.current)
      referenceFigeeRef.current = true
    }
    setReprise({ savedAt: restored.savedAt, choix: restored.data })
    handleRestoreDraft()
  }

  return {
    restored, discard, clear, savedAt, brouillonProposable, marquerEnregistre, handleRestoreDraft,
    // EDC7 — l'état « non enregistré » suivi par le panneau (onDirtyChange).
    dirty, retoucheAbsorbeeRef,
    repriseAuto, reprise, setReprise, reprendreSeul, creation,
  }
}
