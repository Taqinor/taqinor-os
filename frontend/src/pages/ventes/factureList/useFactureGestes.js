// VNT102 (patron SPL212) — gestes de la liste des factures : les six actions
// WIR183 (remettre en brouillon, pénalités, abandon du solde, retour client,
// consolidation, encaissement groupé), l'avoir, l'annulation (AFAC13), le
// marquage sec « payée » (EZ13) et `doAction`. Déplacés tels quels (move only)
// depuis FactureList.jsx ; `lot` = useFactureLot (sélection encaissable).
import { useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { useEstDirecteur, useHasPermission } from '../../../hooks/useHasPermission'
import { useServerFieldErrors } from '../../../hooks/useServerFieldErrors'
import ventesApi from '../../../api/ventesApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import { fetchFactures, annulerFacture } from '../../../features/ventes/store/ventesSlice'
import { frenchError } from '../../../lib/frenchError'
import { errorMessageFrom } from '../../../lib/toast'
import { toNumber } from '../../../lib/format'
import { montantPropose, retenueDue } from './factureHelpers.js'
import { toast } from '../../../ui'
import { todayLocalIso } from '../../../lib/dateLocale.js'
import { estRefusFranchissable } from '../../../lib/passeOutre'

// AERR3 — LE point « relire après un geste d'argent » : compteurs, total de la vue et
// fiche ouverte viennent tous de cette liste ; un échec la dit « pas à jour ».
// ACNC3 — clé d'envoi d'un geste rejouable (créée à l'ouverture du dialogue).
const nouvelleCle = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`

export function relireApresGeste(dispatch) {
  return dispatch(fetchFactures())
}

export default function useFactureGestes({ dispatch, confirm, lot, relire = () => relireApresGeste(dispatch) }) {
  const {
    facturesEncaissables, facturesEcartees, clientSelectionUnique, clearSelection,
  } = lot
  /* ══ WIR183 — Six actions Facture COMPLÈTES côté serveur, sans aucune UI ══
     ZFAC1 (remettre-brouillon), XFAC13 (abandonner-solde), XPOS7
     (retour-client), XFAC6 (facturer-pénalités), XFAC11 (consolider) et ZFAC6
     (encaissement-groupe) vivaient toutes dans `apps/ventes/views/facture.py`
     sans qu'aucun écran ne puisse les déclencher.

     Toutes sont gardées `IsResponsableOrAdmin` côté serveur : les points
     d'entrée ne s'affichent donc qu'au palier responsable/admin, et TOUT
     message d'erreur serveur est affiché TEL QUEL (le serveur explique
     précisément pourquoi il refuse : paiement existant, période verrouillée,
     quantité retournée trop grande, aucun niveau de relance atteint… — un
     texte maison masquerait la cause). */
  const canManage = ['admin', 'responsable'].includes(
    useSelector(s => s.auth.role))
  // ASEC64 — gestes d'argent : le droit `encaisser`, comme le serveur.
  const peutEncaisser = useHasPermission('encaisser')
  // ADRG18 — les autres gestes de la ligne suivent aussi le code de leur route ;
  // compte hérité sans rôle fin : le palier (repli serveur `HasPermissionOrLegacy`).
  const roleFin = useSelector(s => (s.auth.permissions || []).length > 0)
  const viaModifier = useHasPermission('ventes_modifier')
  const viaPdf = useHasPermission('ventes_pdf')
  const viaExport = useHasPermission('ventes_export')
  const peutModifier = roleFin ? viaModifier : canManage
  const peutPdf = roleFin ? viaPdf : canManage
  const peutExporter = roleFin ? viaExport : canManage
  const [wir183Busy, setWir183Busy] = useState(false)
  // Passe-outre du directeur (règle fondateur du 03/12/2026) : les gestes gelés
  // lui restent offerts ; le refus du serveur passe par le dialogue commun.
  const estDirecteur = useEstDirecteur()
  // « Annuler » dans le dialogue du passe-outre : un choix, pas une erreur.
  const erreurServeur = (err, repli) =>
    estRefusFranchissable(err) || toast.error(err?.response?.data?.detail ?? repli)

  // ZFAC1 — retour au brouillon (référence CONSERVÉE).
  const handleRemettreBrouillon = async (f) => {
    // Directeur, facture en retard ou payée : la requête part, le dialogue
    // commun du passe-outre (axios) pose la seule question.
    const ok = (estDirecteur && f.statut !== 'emise') || await confirm({
      title: `Remettre la facture ${f.reference} en brouillon ?`,
      description: 'La référence est conservée. Le serveur refuse si un '
        + 'paiement ou un avoir existe, ou si la période comptable est '
        + 'verrouillée.',
    })
    if (!ok) return
    setWir183Busy(true)
    try {
      await ventesApi.remettreBrouillonFacture(f.id)
      toast.success(`Facture ${f.reference} remise en brouillon.`)
      relire()
    } catch (err) {
      erreurServeur(err, 'Remise en brouillon impossible.')
    } finally { setWir183Busy(false) }
  }

  // XFAC6 — la pénalité de retard devient une facture de frais SÉPARÉE.
  const handleFacturerPenalites = async (f) => {
    const ok = await confirm({
      title: `Facturer les pénalités de retard de ${f.reference} ?`,
      description: 'Une facture de frais SÉPARÉE est créée au niveau de '
        + "relance courant. La facture d'origine n'est pas modifiée.",
    })
    if (!ok) return
    setWir183Busy(true)
    try {
      const { data } = await ventesApi.facturerPenalitesFacture(f.id)
      toast.success(`Facture de pénalités ${data?.reference ?? ''} créée.`)
      relire()
    } catch (err) {
      erreurServeur(err, 'Facturation des pénalités impossible.')
    } finally { setWir183Busy(false) }
  }

  // XFAC13 — abandon du résiduel : le motif est OBLIGATOIRE côté serveur.
  const MOTIFS_ABANDON = [
    ['irrecouvrable', 'Irrécouvrable'],
    ['geste_commercial', 'Geste commercial'],
    ['ecart_reglement', 'Écart de règlement'],
    ['liquidation', 'Liquidation'],
  ]
  const [abandonTarget, setAbandonTarget] = useState(null)
  const [abandonMotif, setAbandonMotif] = useState('irrecouvrable')
  const openAbandonSolde = (f) => { setAbandonMotif('irrecouvrable'); setAbandonTarget(f) }
  const handleAbandonnerSolde = async () => {
    if (!abandonTarget) return
    setWir183Busy(true)
    try {
      await ventesApi.abandonnerSoldeFacture(abandonTarget.id, abandonMotif)
      toast.success(`Solde de ${abandonTarget.reference} abandonné.`)
      setAbandonTarget(null)
      relire()
    } catch (err) {
      erreurServeur(err, 'Abandon du solde impossible.')
    } finally { setWir183Busy(false) }
  }

  // XPOS7 — retour client : l'avoir est créé contre la facture d'origine, avec
  // option de re-stockage. Le serveur n'accepte QUE des lignes portant un
  // produit (le re-stockage s'appuie dessus) : les lignes libres sont donc
  // exclues du tableau, jamais envoyées pour être refusées.
  const [retourTarget, setRetourTarget] = useState(null)
  const [retourMotif, setRetourMotif] = useState('')
  const [retourRestocker, setRetourRestocker] = useState(false)
  const [retourQtes, setRetourQtes] = useState({})
  // ACNC3 — clé gardée entre deux clics, renouvelée à l'ouverture et au succès.
  const cleRetour = useRef(null)
  const cleAvoir = useRef(null)
  const openRetourClient = async (f) => {
    cleRetour.current = nouvelleCle()
    setRetourMotif('')
    setRetourRestocker(false)
    setRetourQtes({})
    try {
      const res = await ventesApi.getFacture(f.id)
      setRetourTarget(res.data)
    } catch {
      setRetourTarget(f)
    }
  }
  const lignesRetournables = (retourTarget?.lignes ?? []).filter(l => l.produit)
  const handleRetourClient = async () => {
    if (!retourTarget) return
    const lignes = lignesRetournables
      .map(l => ({ produit: l.produit, quantite: retourQtes[l.id] }))
      .filter(l => toNumber(l.quantite) > 0)
    if (lignes.length === 0) {
      toast.error('Indiquez au moins une quantité retournée.')
      return
    }
    setWir183Busy(true)
    try {
      await ventesApi.retourClientFacture(retourTarget.id, {
        motif: retourMotif, restocker: retourRestocker, lignes,
        idempotency_key: cleRetour.current,
      })
      cleRetour.current = nouvelleCle()
      toast.success(`Retour enregistré pour ${retourTarget.reference}.`)
      setRetourTarget(null)
      relire()
    } catch (err) {
      erreurServeur(err, 'Retour client impossible.')
      if (!err?.response) relire()  // ACNC3 — sans réponse : la liste est relue
    } finally { setWir183Busy(false) }
  }

  // XFAC11 — consolidation : elle consomme des ids de DEVIS acceptés, PAS la
  // sélection de factures. La monter sur la barre de masse produirait un 400
  // garanti — elle vit donc dans les actions de l'écran, avec son propre
  // sélecteur de devis.
  const [consoliderOpen, setConsoliderOpen] = useState(false)
  const [consoliderDevis, setConsoliderDevis] = useState([])
  const [consoliderSel, setConsoliderSel] = useState([])
  const openConsolider = async () => {
    setConsoliderSel([])
    setConsoliderOpen(true)
    try {
      // ADEV70 — TOUTES les pages (jamais les 50 premiers devis acceptés).
      const res = await fetchAllPages((page) => ventesApi.getDevis({ statut: 'accepte', page, page_size: 200 }).then((r) => r.data))
      setConsoliderDevis(Array.isArray(res) ? res : (res?.results ?? []))
    } catch {
      // AERR21 — un échec n'est pas « aucun devis » : la boîte se referme et le dit.
      setConsoliderOpen(false)
      toast.error('Devis à consolider indisponibles.', { action: { label: 'Réessayer', onClick: () => openConsolider() } })
    }
  }
  const handleConsolider = async () => {
    if (consoliderSel.length < 2) {
      toast.error('Sélectionnez au moins deux devis du même client.')
      return
    }
    setWir183Busy(true)
    try {
      const { data } = await ventesApi.consoliderFactures(consoliderSel)
      toast.success(`Facture consolidée ${data?.reference ?? ''} créée.`)
      setConsoliderOpen(false)
      relire()
    } catch (err) {
      erreurServeur(err, 'Consolidation impossible.')
    } finally { setWir183Busy(false) }
  }

  // ZFAC6 — un règlement client réparti sur PLUSIEURS factures. Répartition
  // FIFO par échéance par défaut ; `repartition` (montant par facture) la
  // force quand l'utilisateur la renseigne.
  const [encaissementOpen, setEncaissementOpen] = useState(false)
  const [encaissementForm, setEncaissementForm] = useState({
    montant: '', mode: 'virement', date: todayLocalIso(), reference: '',
  })
  const [encaissementRepartition, setEncaissementRepartition] = useState({})

  // ── Avoir (note de crédit) : modale total OU partiel ──
  const [avoirTarget, setAvoirTarget] = useState(null) // facture ciblée
  const [avoirMotif, setAvoirMotif]   = useState('')
  const [avoirSaving, setAvoirSaving] = useState(false)
  // Quantités à créditer par ligne (clé = id de ligne) ; vide = avoir total.
  const [avoirQtes, setAvoirQtes]     = useState({})
  // ATOT36 (décision fondateur 10/10) — une CORRECTION est remise au solde de
  // l'échéancier ; un geste commercial réduit le dû de cette facture.
  const [avoirType, setAvoirType]     = useState('geste_commercial')

  const openAvoirModal = async (f) => {
    cleAvoir.current = nouvelleCle()
    setAvoirMotif('')
    setAvoirQtes({})
    setAvoirType('geste_commercial')
    // Charge le détail des lignes pour permettre un avoir partiel.
    try {
      const res = await ventesApi.getFacture(f.id)
      setAvoirTarget(res.data)
    } catch {
      setAvoirTarget(f)
    }
  }

  const handleCreerAvoir = async (mode) => {
    if (!avoirTarget) return
    setAvoirSaving(true)
    try {
      const payload = { motif: avoirMotif, type: avoirType, idempotency_key: cleAvoir.current }
      if (mode === 'partiel') {
        const lignes = (avoirTarget.lignes || [])
          .map(l => ({ ...l, _qte: parseFloat(avoirQtes[l.id] ?? 0) }))
          .filter(l => l._qte > 0)
          .map(l => ({
            produit: l.produit ?? null,
            designation: l.designation,
            quantite: l._qte,
            prix_unitaire: l.prix_unitaire,
            remise: l.remise ?? 0,
            taux_tva: l.taux_tva,
          }))
        if (lignes.length === 0) {
          toast.error('Saisissez au moins une quantité à créditer.')
          setAvoirSaving(false)
          return
        }
        payload.lignes = lignes
      }
      await ventesApi.creerAvoir(avoirTarget.id, payload)
      cleAvoir.current = nouvelleCle()
      setAvoirTarget(null)
      relire()
      toast.success('Avoir créé. Retrouvez-le dans Ventes → Avoirs.')
    } catch (err) {
      toast.error(frenchError(err, "Création de l'avoir impossible."))
      if (!err?.response) relire()  // ACNC3 — sans réponse : la liste est relue
    } finally {
      setAvoirSaving(false)
    }
  }

  const [actionId, setActionId]       = useState(null)

  // APX17 — confirmation maison (AlertDialog Radix), jamais la popup du
  // système.
  // AERR20 — rend vrai au succès (l'appelant ferme sa boîte seulement alors).
  const doAction = async (thunk, id, confirmMsg) => {
    if (confirmMsg && !(await confirm({ title: confirmMsg }))) return false
    setActionId(id)
    try {
      await dispatch(thunk(id)).unwrap()
      // T4-V2-023 — la ligne se mettait à jour (réducteur) mais pas les tuiles :
      // « Total dû » restait sans l'acompte émis que l'onglet comptait déjà.
      relire()
      return true
    } catch (err) {
      // VX63 — plus de JSON brut à l'écran : message FR lisible extrait du
      // payload d'erreur (le sweep alert→toast reste la propriété de VX19).
      toast.error(errorMessageFrom({ response: { data: err } }, 'Action impossible.'))
      return false
    } finally {
      setActionId(null)
    }
  }

  // AFAC13 — annulation : confirmation simple sans argent rattaché, dialogue
  // « transférer / rembourser » sinon (ou si le serveur exige la directive).
  const [annulTarget, setAnnulTarget] = useState(null)
  const [annulErreur, setAnnulErreur] = useState(null)
  const [annulBusy, setAnnulBusy] = useState(false)
  const demanderAnnulation = async (f) => {
    if (toNumber(f.montant_paye) > 0) {
      setAnnulErreur(null); setAnnulTarget(f); return
    }
    if (!(await confirm({ title: `Annuler la facture ${f.reference} ?` }))) return
    setActionId(f.id)
    try {
      await dispatch(annulerFacture(f.id)).unwrap()
    } catch (err) {
      if (err?.code === 'directive_acompte_requise') {
        setAnnulErreur(err.detail || null); setAnnulTarget(f)
      } else {
        toast.error(errorMessageFrom({ response: { data: err } }, 'Action impossible.'))
      }
    } finally { setActionId(null) }
  }
  const confirmerAnnulation = async (directive) => {
    setAnnulBusy(true); setAnnulErreur(null)
    try {
      await dispatch(annulerFacture({ id: annulTarget.id, directive })).unwrap()
      toast.success(`Facture ${annulTarget.reference} annulée.`)
      setAnnulTarget(null)
      relire()
    } catch (err) {
      setAnnulErreur(err?.detail
        || errorMessageFrom({ response: { data: err } }, 'Annulation impossible.'))
    } finally { setAnnulBusy(false) }
  }

  // EZ13 — marquage sec « payée » : facture ciblée par la confirmation qui
  // EXPLIQUE la perte (mode, date et référence du règlement ne seront pas
  // enregistrés). Jamais une popup « êtes-vous sûr ? ».
  const [payeeSecheTarget, setPayeeSecheTarget] = useState(null)
  // AUD124 — le marquage sec exige un MOTIF (le serveur refuse sans) : il est
  // tracé dans le chatter de la facture avec son auteur.
  const [payeeSecheMotif, setPayeeSecheMotif] = useState('')
  const openMarquerPayee = (f) => setPayeeSecheTarget(f)

  // AERR13 — un refus PAR CHAMP s'écrit sous le champ de la boîte ; sans champ, le `detail`.
  const egErreurs = useServerFieldErrors()
  const cleEncaissement = useRef(null)  // ACNC9 — gardée entre deux clics
  const openEncaissementGroupe = () => {
    cleEncaissement.current = nouvelleCle()
    egErreurs.clearAll()
    // Une retenue de garantie ne se règle pas maintenant : chaque part est posée, pour que
    // la répartition automatique ne la solde pas au passage.
    setEncaissementRepartition(facturesEncaissables.some((f) => retenueDue(f) > 0)
      ? Object.fromEntries(facturesEncaissables.map((f) => [f.id, String(montantPropose(f) ?? '')])) : {})
    setEncaissementForm({
      montant: String(facturesEncaissables.reduce(
        (s, f) => s + toNumber(montantPropose(f) ?? 0), 0)),
      mode: 'virement', date: todayLocalIso(), reference: '',
    })
    setEncaissementOpen(true)
  }
  const handleEncaissementGroupe = async () => {
    const repartition = Object.fromEntries(
      Object.entries(encaissementRepartition)
        .filter(([, v]) => toNumber(v) > 0))
    setWir183Busy(true)
    try {
      const { data } = await ventesApi.encaissementGroupeFactures({
        client: clientSelectionUnique,
        montant: encaissementForm.montant,
        mode: encaissementForm.mode,
        date: encaissementForm.date,
        reference: encaissementForm.reference,
        factures: facturesEncaissables.map(f => f.id),
        ...(Object.keys(repartition).length ? { repartition } : {}),
        idempotency_key: cleEncaissement.current,
      })
      cleEncaissement.current = nouvelleCle()
      const n = Array.isArray(data) ? data.length : 0
      toast.success(`Encaissement réparti sur ${n} facture(s).`
        + (facturesEcartees.length
          ? ` Écartée(s) car non encaissable(s) : ${facturesEcartees.map(f => f.reference).join(', ')}.`
          : ''))
      setEncaissementOpen(false)
      clearSelection()
      relire()
    } catch (err) {
      const d = err?.response?.data
      // AERR139 — `repartition: {<id facture>: [msg]}` : erreur sous la part de CETTE facture.
      const rep = d?.repartition && typeof d.repartition === 'object' && !Array.isArray(d.repartition)
        ? Object.fromEntries(Object.entries(d.repartition).map(([id, m]) => [`repartition.${id}`, m])) : {}
      if (d && typeof d === 'object' && (Object.keys(rep).length || ['montant', 'date', 'mode', 'reference'].some(k => k in d))) {
        egErreurs.setFromResponse({ ...d, repartition: undefined, ...rep })
      } else {
        egErreurs.clearAll()
        erreurServeur(err, 'Encaissement groupé impossible.')
        if (!err?.response) relire()  // ACNC9 — sans réponse : la liste est relue
      }
    } finally { setWir183Busy(false) }
  }

  return {
    canManage, peutEncaisser, wir183Busy, handleRemettreBrouillon, handleFacturerPenalites,
    estDirecteur,
    peutModifier, peutPdf, peutExporter,
    MOTIFS_ABANDON, abandonTarget, setAbandonTarget, abandonMotif, setAbandonMotif,
    openAbandonSolde, handleAbandonnerSolde,
    retourTarget, setRetourTarget, retourMotif, setRetourMotif, retourRestocker,
    setRetourRestocker, retourQtes, setRetourQtes, openRetourClient, lignesRetournables,
    handleRetourClient,
    consoliderOpen, setConsoliderOpen, consoliderDevis, consoliderSel, setConsoliderSel,
    openConsolider, handleConsolider,
    encaissementOpen, setEncaissementOpen, encaissementForm, setEncaissementForm,
    encaissementRepartition, setEncaissementRepartition,
    openEncaissementGroupe, handleEncaissementGroupe, egErreurs: egErreurs.errors,
    avoirTarget, setAvoirTarget, avoirMotif, setAvoirMotif, avoirSaving, avoirQtes,
    setAvoirQtes, avoirType, setAvoirType, openAvoirModal, handleCreerAvoir,
    actionId, doAction,
    annulTarget, setAnnulTarget, annulErreur, annulBusy, demanderAnnulation, confirmerAnnulation,
    payeeSecheTarget, setPayeeSecheTarget, payeeSecheMotif, setPayeeSecheMotif, openMarquerPayee,
  }
}
