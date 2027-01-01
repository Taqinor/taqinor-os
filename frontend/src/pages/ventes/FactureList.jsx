import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import { FileWarning, Plus, ReceiptText } from 'lucide-react'
import { fetchFactures, emettreFacture } from '../../features/ventes/store/ventesSlice'
import { Button, Card, EmptyState } from '../../ui'
import { RefusDeDroit, estRefusDeDroit } from '../../ui/Forbidden'
import { useConfirmDialog } from '../../ui/confirm'
import { todayLocalIso } from '../../lib/dateLocale.js'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import useEstTelephone from '../../hooks/useEstTelephone'
import { useFocusedRecordShortcuts } from '../../providers/focusedRecordShortcuts'
import PdfPreviewSheet from '../../features/ventes/PdfPreviewSheet'
import FactureForm from './FactureForm'
import FactureKanbanBoard from './FactureKanbanBoard'
import ListeTableSkeleton from './ListeTableSkeleton'
import NoteDebitDialog from './NoteDebitDialog'
import PaiementDialog from './PaiementDialog'
import { PageListeChargement } from './ElementsListeVentes'
import { OngletsListe, RechercheListe } from './gabaritListe'
import BarreLotFactures from './factureList/BarreLotFactures'
import DialoguesFacture from './factureList/DialoguesFacture.jsx'
import EnteteFactures, { FiltresFactures } from './factureList/EnteteFactures'
import FacturePanneau from './factureList/FacturePanneau'
import PayeeSecheDialog from './factureList/PayeeSecheDialog'
import TableFactures from './factureList/TableFactures'
import useEcheanceFacture from './factureList/useEcheanceFacture.js'
import useFactureCompta from './factureList/useFactureCompta.js'
import useFactureDocuments from './factureList/useFactureDocuments.js'
import useFactureGestes, { relireApresGeste } from './factureList/useFactureGestes.js'
import useFactureLot from './factureList/useFactureLot.js'
import useVueFactures from './factureList/useVueFactures.js'
import { VUES_FACTURES } from './factureList/vueFactures.js'

// VX21 — le squelette garde les colonnes du vrai tableau : rien ne saute à l'arrivée.
const ENTETES_SQUELETTE = [['Client'], ['Type'], ['Où ça en est'], ['Total TTC', 'ta-right'], ['Reste à payer', 'ta-right'], ['']]

/* EZ12 — après l'encaissement, la suite est offerte : l'encaissement de ce client
   dans la liste des Encaissements (pas le rapprochement bancaire, qui est distinct). */
function SuiteEncaissement({ facture, onFermer }) {
  return (
    <div role="status" data-testid="encaissement-suite"
      className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success-text">
      <span>Paiement enregistré sur {facture.reference}{facture.client_nom ? `, ${facture.client_nom}` : ''}.</span>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" data-testid="voir-encaissement">
          <Link to={facture.client ? `/ventes/paiements?client=${facture.client}` : '/ventes/paiements'}>Voir l’encaissement</Link>
        </Button>
        <Button variant="ghost" onClick={onFermer}>Fermer</Button>
      </div>
    </div>
  )
}

function ListeVide({ liste, onNouvelle }) {
  const filtree = Boolean(liste.search || liste.filtresActifs || liste.vue !== 'toutes')
  return (
    <EmptyState icon={ReceiptText}
      title={liste.search ? `Aucun résultat pour « ${liste.search} »` : filtree ? 'Aucune facture dans cette vue' : 'Aucune facture'}
      description={filtree ? undefined : 'Créez votre première facture.'}
      action={filtree ? undefined : <Button onClick={onNouvelle}><Plus /> Nouvelle facture</Button>} />
  )
}

/* VX231(a) — `?facture=<id>` (lien des Encaissements) : la ligne est amenée à l'écran et
   signalée trois secondes. Elle reste dans la liste même si sa vue l'écarterait. */
function useFactureSignalee(factures) {
  const [searchParams] = useSearchParams()
  const [signaleeId, setSignaleeId] = useState(() => searchParams.get('facture') || null)
  useEffect(() => {
    if (!signaleeId || factures.length === 0) return undefined
    document.getElementById(`facture-row-${signaleeId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = setTimeout(() => setSignaleeId(null), 3000)
    return () => clearTimeout(t)
  }, [signaleeId, factures.length])
  return { signaleeId, cible: searchParams.get('facture') || '' }
}

export default function FactureList() {
  useDocumentTitle('Factures')
  const dispatch = useDispatch()
  const { confirm } = useConfirmDialog()
  const telephone = useEstTelephone()
  const { factures, loading, error } = useSelector(s => s.ventes)
  const isAdmin = useSelector(s => s.auth.role) === 'admin'
  const { showSpinner, showSkeleton } = useDelayedLoading(loading)
  // AERR3 — après un geste d'argent la liste est relue, d'un seul point.
  const relire = () => relireApresGeste(dispatch)
  const lot = useFactureLot({ factures, dispatch, relire, confirm })
  const docs = useFactureDocuments({ dispatch })
  const gestes = useFactureGestes({ dispatch, confirm, lot, relire })
  const compta = useFactureCompta()
  const echeance = useEcheanceFacture(relire)
  const { signaleeId, cible } = useFactureSignalee(factures)
  const liste = useVueFactures(factures, cible)
  const { ouverte, visibles } = liste

  const [showForm, setShowForm] = useState(false)
  const [editFacture, setEditFacture] = useState(null)
  const [payTarget, setPayTarget] = useState(null) // facture à encaisser (PaiementDialog partagé)
  const [noteDebitTarget, setNoteDebitTarget] = useState(null)
  const [dernierEncaissement, setDernierEncaissement] = useState(null)
  const [choixMultiple, setChoixMultiple] = useState(false)
  const openNew = () => { setEditFacture(null); setShowForm(true) }
  const openEdit = (f) => { setEditFacture(f); setShowForm(true) }

  useEffect(() => { dispatch(fetchFactures()) }, [dispatch])

  // VX248 — « a » génère le PDF de la facture FOCALISÉE : le formulaire s'il est ouvert,
  // sinon la fiche. AERR15 — une boîte posée par-dessus coupe la touche (`scopeRef`).
  const formScopeRef = useRef(null)
  const panneauRef = useRef(null)
  const focalisee = showForm ? editFacture : ouverte
  useFocusedRecordShortcuts('factureDetail', { a: () => focalisee && docs.handleGenererPdf(focalisee) },
    !!focalisee, { scopeRef: showForm ? formScopeRef : panneauRef })

  const fermerFiche = () => {
    const id = ouverte?.id
    liste.fermer()
    // Le clavier revient sur la ligne quittée.
    setTimeout(() => document.getElementById(`facture-ouvrir-${id}`)?.focus(), 0)
  }

  const ctx = {
    ...docs, ...gestes, ...echeance,
    factures, isAdmin, telephone, relire, emettreFacture, openEdit,
    selectedIds: lot.selectedIds, toggleSelect: lot.toggleSelect, choixMultiple,
    openPayModal: setPayTarget, openNoteDebit: setNoteDebitTarget,
    today: todayLocalIso(), decimals: liste.decimals,
    ouvrirFacture: liste.ouvrir, factureOuverteId: ouverte?.id ?? null, highlightFactureId: signaleeId,
  }

  const pageHeader = (
    <EnteteFactures factures={factures} liste={liste} compta={compta} gestes={gestes} isAdmin={isAdmin} onNouvelle={openNew}
      ficheOuverte={!!ouverte} />
  )

  // AERR1 / AFAC105 — écran plein (squelette, erreur) seulement si rien n'a jamais été
  // chargé : une relecture après un geste garde lignes, formulaire et boîtes montés.
  if (loading && !showForm && factures.length === 0) {
    return (
      <PageListeChargement pageHeader={pageHeader} showSpinner={showSpinner}
        showSkeleton={showSkeleton} libelle="Chargement des factures…">
        <ListeTableSkeleton largeurSelection="w-10" entetes={ENTETES_SQUELETTE} />
      </PageListeChargement>
    )
  }
  // T4-X8-015 — un 403 dit le droit manquant : ni « Réessayer », ni « Nouvelle facture ».
  if (error && factures.length === 0 && estRefusDeDroit(error)) {
    return <div className="page"><RefusDeDroit objet="les factures" className="mt-4" /></div>
  }
  if (error && factures.length === 0) {
    return (
      <div className="page">
        {pageHeader}
        <EmptyState className="mt-4" icon={FileWarning} title="Erreur de chargement"
                    description="Impossible de charger les factures."
                    action={<Button variant="outline" onClick={() => dispatch(fetchFactures())}>Réessayer</Button>} />
      </div>
    )
  }

  // Au téléphone ou en pleine page, la fiche remplace la liste ; sinon elle se pose à côté.
  const ficheSeule = !!ouverte && (telephone || liste.pleine)
  return (
    <div className="page">
      {!ficheSeule && pageHeader}
      {error && (
        <div role="status" data-testid="factures-pas-a-jour" className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Liste pas à jour : la dernière relecture a échoué, les lignes datent du dernier chargement réussi.</span>
          <Button type="button" variant="outline" onClick={() => dispatch(fetchFactures())}>Réessayer</Button>
        </div>
      )}
      {dernierEncaissement && <SuiteEncaissement facture={dernierEncaissement} onFermer={() => setDernierEncaissement(null)} />}

      <div className={ouverte && !ficheSeule ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,32.5rem)]' : undefined}>
        {!ficheSeule && (
          <div className={`min-w-0 ${ouverte ? 'max-lg:hidden' : ''}`}>
            <OngletsListe vues={VUES_FACTURES} valeur={liste.vue} onChange={liste.changerVue} comptes={liste.comptes} libelle="Factures par état" />
            <div className="my-3 flex flex-wrap items-center gap-2">
              <RechercheListe valeur={liste.search} onChange={liste.chercher} invite="Référence ou client" className="min-w-0 flex-1 sm:max-w-72" />
              <FiltresFactures liste={liste} docs={docs} choixMultiple={choixMultiple} setChoixMultiple={setChoixMultiple} telephone={telephone} />
              {!liste.tri && !ouverte && <span className="ml-auto text-sm text-muted-foreground max-md:hidden">Les plus en retard d’abord</span>}
            </div>
            <BarreLotFactures lot={lot} gestes={gestes} />
            {liste.kanban ? <FactureKanbanBoard factures={visibles} today={ctx.today} onOpenFacture={liste.ouvrir} />
              : visibles.length === 0 ? <Card><ListeVide liste={liste} onNouvelle={openNew}
      ficheOuverte={!!ouverte} /></Card>
                : <TableFactures liste={liste} lot={lot} ctx={ctx} />}
          </div>
        )}
        {ouverte && (
          <FacturePanneau f={ouverte} ctx={ctx} panneauRef={panneauRef} rang={liste.rang} total={visibles.length}
            onRang={(i) => liste.ouvrir(visibles[i])} pleine={liste.pleine} telephone={telephone}
            onPleine={liste.basculerPleine} onFermer={fermerFiche} />
        )}
      </div>

      <PayeeSecheDialog gestes={gestes} />
      {showForm && (
        <FactureForm facture={editFacture} onClose={() => { setShowForm(false); setEditFacture(null) }}
          onSaved={() => dispatch(fetchFactures())} scopeRef={formScopeRef} />
      )}
      <PaiementDialog
        facture={payTarget}
        onOpenChange={(o) => { if (!o) setPayTarget(null) }}
        onSaved={() => { relire(); setDernierEncaissement(payTarget) }}
      />
      {/* APX14 — aperçu du PDF LEGACY propre aux factures ; `/proposal` reste réservé
          au PDF de DEVIS (règle #4). */}
      <PdfPreviewSheet
        open={!!docs.previewFacture}
        onOpenChange={(o) => { if (!o) docs.setPreviewFacture(null) }}
        title={`Aperçu — Facture ${docs.previewFacture?.reference ?? ''}`}
        description="Facture. Téléchargeable ou ouvrable dans un onglet."
        filename={docs.previewFacture ? `${docs.previewFacture.reference}.pdf` : undefined}
        fetchBlob={docs.fetchFacturePreviewBlob}
      />
      {/* WIR103/ZFAC4 — note de débit : création et PDF. */}
      <NoteDebitDialog
        facture={noteDebitTarget ? (factures.find(x => x.id === noteDebitTarget.id) ?? noteDebitTarget) : null}
        onChanged={relire}
        open={!!noteDebitTarget}
        onOpenChange={(o) => { if (!o) setNoteDebitTarget(null) }}
      />
      <DialoguesFacture gestes={gestes} lot={lot} docs={docs} factures={factures} />
    </div>
  )
}
