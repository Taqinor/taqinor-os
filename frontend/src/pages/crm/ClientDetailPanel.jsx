import { useEffect, useState } from 'react'
import FavoriButton from '../../features/uxviews/FavoriButton'
import { useNavigate } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import api from '../../api/axios'
import ventesApi from '../../api/ventesApi'
import { toastError } from '../../lib/toast'
import {
  Badge, Button, Spinner, RelationCounters,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { Table } from '../reporting/Table'
import ClientRgpdActions from './ClientRgpdActions'
import LienDossierClient from '../../features/portail/admin/LienDossierClient'
import OwnerChain from '../../components/OwnerChain'
import VisitesResumeBloc from '../../features/visites/VisitesResumeBloc'
// WIR16/NTCRM11 — Plan de compte (SWOT + objectifs + potentiel + timeline des
// revues), conçu pour `clientId`/`planId` en props — `plans-compte/`/
// `revues-compte/` déjà complets côté API.
import PlanComptePage from './comptes/PlanComptePage'
// CRX36 — un seul formateur de date dans l'application (lib/format).
import { formatDate, formatMAD } from '../../lib/format'
import { telHref, waHref } from '../../lib/contactLinks'
import { estOppose } from '../../features/crm/stages'
import ApercuWhatsAppDialog from '../../components/ApercuWhatsAppDialog'
import VoletPieces from '../../components/VoletPieces'
import useEstTelephone from '../../hooks/useEstTelephone'

// Panneau détail client (L4) — lecture seule : devis, factures et chantiers
// liés au client, avec référence / statut / total (montants client-facing
// uniquement, jamais de prix d'achat ni de marge). Source : l'endpoint scopé
// société GET /crm/clients/<id>/documents/.


function DocTable({ titre, rows, withTotal, withDate, emptyLabel, renderActions }) {
  // VX152 — un seul moteur de table : la fiche client rejoint le primitif `Table`
  // partagé (reporting) au lieu d'un troisième moteur `DocTable` maison.
  const columns = [
    { key: 'reference', header: 'Référence', cellClassName: 'font-medium', cell: (r) => r.reference || '—' },
    { key: 'statut', header: 'Statut', cell: (r) => <Badge tone="neutral">{r.statut || '—'}</Badge> },
    ...(withDate ? [{ key: 'date', header: 'Date', cell: (r) => formatDate(r.date) }] : []),
    ...(withTotal ? [{ key: 'total', header: 'Total TTC', align: 'right', cell: (r) => formatMAD(r.total_ttc) }] : []),
    // VX245(c) — colonne actions OPTIONNELLE (factures uniquement, pour
    // « Relancer par WhatsApp ») — jamais sur devis/chantiers.
    ...(renderActions ? [{ key: 'actions', header: '', align: 'right', cell: renderActions }] : []),
  ]
  return (
    <section className="mb-4">
      <h4 className="font-medium mb-2">
        {titre} <span className="count-badge">{rows.length}</span>
      </h4>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{emptyLabel}</p>
      ) : (
        <Table columns={columns} rows={rows} getRowKey={(r) => r.id} aria-label={titre} />
      )}
    </section>
  )
}

export default function ClientDetailPanel({ client, onClose, onNewDevis, onChanged }) {
  const telephone = useEstTelephone()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  // XSAL9 — rollup CA groupe (société mère + filiales). Best-effort : une
  // erreur de chargement n'empêche jamais le reste de la fiche de s'afficher.
  const [consolidation, setConsolidation] = useState(null)
  // VX245(c) — aperçu du rappel WhatsApp (facture en retard) avant ouverture
  // de wa.me — MÊME contrat que RelancesPage/FactureList (`whatsappFacture`,
  // jamais un 2ᵉ constructeur de message).
  const [waPreview, setWaPreview] = useState(null)
  const [waBusy, setWaBusy] = useState(false)

  useEffect(() => {
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début du chargement des documents (opération réseau de l'effet) (D-ENF22)
    setLoading(true)
    setError(false)
    api.get(`/crm/clients/${client.id}/documents/`)
      .then((res) => { if (alive) setData(res.data) })
      .catch(() => { if (alive) setError(true) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [client.id])

  useEffect(() => {
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- remise à zéro avant rechargement de la consolidation (D-ENF22)
    setConsolidation(null)
    api.get(`/crm/clients/${client.id}/consolidation/`)
      .then((res) => { if (alive) setConsolidation(res.data) })
      .catch(() => { /* best-effort — la fiche reste utilisable sans rollup */ })
    return () => { alive = false }
  }, [client.id])

  const nomComplet = [client.nom, client.prenom].filter(Boolean).join(' ')
  // VX108 — tap-to-call : le panneau n'affichait jusqu'ici aucun téléphone.
  const tel = telHref(client.telephone)
  const wa = waHref(client.whatsapp)
  // Personne opposée au contact : la clé vient du serveur, les deux gestes s'éteignent.
  const oppose = estOppose(client)

  // VX245(c) — construit le message « relance » côté serveur (même
  // constructeur que RelancesPage/FactureList) puis montre un aperçu avant
  // d'ouvrir wa.me. Jamais d'envoi automatique.
  const relancerWhatsApp = async (facture) => {
    setWaBusy(true)
    try {
      const res = await ventesApi.whatsappFacture(facture.id, { modele: 'relance', langue: 'fr' })
      setWaPreview({
        reference: facture.reference,
        message: res.data?.message ?? '',
        url: res.data?.url ?? '',
        wa_url: res.data?.wa_url ?? '',
      })
    } catch (err) {
      toastError(err?.response?.data?.detail ?? 'Envoi WhatsApp impossible.')
    } finally {
      setWaBusy(false)
    }
  }
  const ouvrirWhatsApp = () => {
    if (waPreview?.wa_url) window.open(waPreview.wa_url, '_blank', 'noopener')
    setWaPreview(null)
  }

  const gestesRares = (
    <>
      {/* WR9/FG26 — export d'accès du sujet + anonymisation (gatés rôle). */}
      <ClientRgpdActions
        client={client}
        onChanged={() => { onChanged?.(); onClose() }}
      />
      {/* WIR17(b) — même motif que le bouton dossier chantier
          d'InstallationDetail.jsx:883 (route déjà enregistrée, N32). */}
      <Button variant="outline" onClick={() => navigate(`/reporting/archive/client/${client.id}`)}>
        Voir dossier documentaire
      </Button>
    </>
  )

  return (
    // VX182 — shell fait-main remplacé par ResponsiveDialog (Escape + focus-
    // trap + bottom-sheet mobile) ; en-tête/pied conservés à l'identique.
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onClose() }} className="sm:max-w-lg" showClose={false}>
      <div className="modal-header">
        <h3 className="modal-title">Fiche client — {nomComplet || '—'}</h3>
        {/* NTUX12 — épingler la fiche dans les favoris */}
        <FavoriButton modele="crm.client" objectId={client.id} />
        <button type="button" className="modal-close" onClick={onClose}>✕</button>
      </div>
        <div className="modal-body">
          {/* VX159/VX250 — RelationCounters : réutilise `data` déjà chargé
              (endpoint /crm/clients/<id>/documents/ ci-dessus) — ZÉRO appel
              réseau nouveau. Devis/factures pré-filtrent désormais la liste
              cible par nom (DevisList.jsx/FactureList.jsx lisent ?q=, VX250) ;
              chantiers reste un compteur statique (InstallationsPage.jsx hors
              périmètre de cette tâche — jamais un lien qui MENT sur un
              pré-filtre qu'il n'applique pas). */}
          {data && (
            <RelationCounters
              className="mb-4"
              counters={[
                { label: 'devis', count: data.devis?.length ?? 0, to: `/ventes/devis?q=${encodeURIComponent(nomComplet)}` },
                { label: 'factures', count: data.factures?.length ?? 0, to: `/ventes/factures?q=${encodeURIComponent(nomComplet)}` },
                { label: 'chantiers', count: data.chantiers?.length ?? 0 },
              ]}
            />
          )}
          {oppose && (
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              <Button size="sm" variant="outline" disabled aria-describedby="client-oppose-motif">Appeler</Button>
              <Button size="sm" variant="outline" disabled aria-describedby="client-oppose-motif">WhatsApp</Button>
              {client.telephone && <span>{client.telephone}</span>}
              <p id="client-oppose-motif" role="status" className="w-full text-muted-foreground">
                Contact refusé : la personne a demandé à ne plus être contactée.
              </p>
            </div>
          )}
          {!oppose && (tel || wa) && (
            <div className="mb-4 flex flex-wrap gap-3 text-sm">
              {tel && (
                <a className="link-blue" href={tel} title="Appeler">
                  ☎ {client.telephone}
                </a>
              )}
              {wa && (
                <a className="link-blue" href={wa} target="_blank" rel="noopener noreferrer" title="Ouvrir WhatsApp">
                  WhatsApp
                </a>
              )}
            </div>
          )}
          <Tabs defaultValue="documents">
            <TabsList>
              <TabsTrigger value="documents">Documents</TabsTrigger>
              <TabsTrigger value="pieces">Pièces</TabsTrigger>
              <TabsTrigger value="plan-compte">Plan de compte</TabsTrigger>
            </TabsList>
            <TabsContent value="documents">
              {loading && (
                <p className="page-loading"><Spinner /> Chargement des documents…</p>
              )}
              {error && (
                <p className="page-error">
                  Impossible de charger les documents — réessayez.
                </p>
              )}
              {/* XSAL9 — hiérarchie de comptes : filiales + rollup CA groupe. */}
              {consolidation && consolidation.filiales.length > 0 && (
                <section className="mb-4">
                  <h4 className="font-medium mb-2">
                    Filiales <span className="count-badge">{consolidation.filiales.length}</span>
                  </h4>
                  <p className="text-sm mb-2">
                    CA groupe (devis) : <strong>{formatMAD(consolidation.ca_devis_total)}</strong>
                    {' · '}CA groupe (factures) : <strong>{formatMAD(consolidation.ca_factures_total)}</strong>
                  </p>
                  <ul className="text-sm">
                    {consolidation.filiales.map((f) => (
                      <li key={f.id}>{f.nom}</li>
                    ))}
                  </ul>
                </section>
              )}
              {client.parent_id != null && (
                <p className="text-sm text-muted-foreground mb-4">
                  Filiale de la société mère #{client.parent_id}.
                </p>
              )}
              {/* VX216(c) — chaîne de responsabilité, uniquement quand elle est
                  SANS AMBIGUÏTÉ (un client peut avoir plusieurs devis/chantiers —
                  on ne devine jamais lequel). L'endpoint fiche client n'expose ni
                  lead ni ticket SAV : chaîne partielle (Devis · Chantier), jamais
                  un lien inventé. */}
              {data && data.devis?.length === 1 && data.chantiers?.length === 1 && (
                <OwnerChain
                  className="mb-4"
                  devis={{ id: data.devis[0].id, nom: data.devis[0].reference }}
                  chantier={{ id: data.chantiers[0].id, nom: data.chantiers[0].reference }}
                />
              )}
              <LienDossierClient clientId={client.id} />
              {data && (
                <>
                  <DocTable
                    titre="Devis"
                    rows={data.devis}
                    withTotal
                    withDate
                    emptyLabel="Aucun devis lié."
                  />
                  <DocTable
                    titre="Factures"
                    rows={data.factures}
                    withTotal
                    withDate
                    emptyLabel="Aucune facture liée."
                    renderActions={(f) => (
                      f.statut_key === 'en_retard' ? (
                        <Button size="sm" variant="outline" disabled={waBusy}
                                onClick={() => relancerWhatsApp(f)}
                                title="Relancer par WhatsApp">
                          <MessageCircle className="size-4" /> Relancer
                        </Button>
                      ) : null
                    )}
                  />
                  <DocTable
                    titre="Chantiers"
                    rows={data.chantiers}
                    emptyLabel="Aucun chantier lié."
                  />
                </>
              )}
              {/* AVIS14 — visites techniques du client (lecture, lien « Ouvrir »). */}
              <VisitesResumeBloc className="mt-4" filtre={{ client: client.id }} />
            </TabsContent>
            {/* SEM-04, D-PP-19 — les fichiers du client, de son lead et de ses chantiers, à un clic. */}
            <TabsContent value="pieces">
              <VoletPieces model="crm.client" id={client.id} />
            </TabsContent>
            <TabsContent value="plan-compte">
              <PlanComptePage clientId={client.id} />
            </TabsContent>
          </Tabs>
          {/* Au téléphone, cinq boutons en pied ne laissaient voir ni les pièces ni leur envoi. */}
          {telephone && <div className="mt-6 flex flex-wrap gap-2">{gestesRares}</div>}
        </div>
        {/* AVIS335 (T2) — retour à la ligne : sans lui, les cinq boutons élargissent la modale (512 → ~621 px). */}
        <div className="modal-footer flex-wrap">
          {!telephone && gestesRares}
          <Button variant="outline" onClick={() => onNewDevis(client)}>
            Nouveau devis
          </Button>
          <Button onClick={onClose}>Fermer</Button>
        </div>
      {/* VX245(c) — Aperçu du rappel WhatsApp avant ouverture de wa.me (même
          patron que RelancesPage/FactureList — jamais un envoi automatique). */}
      <ApercuWhatsAppDialog apercu={waPreview}
        titre={<>Aperçu du rappel WhatsApp — {waPreview?.reference}</>}
        description="Vérifiez le texte et le lien, puis ouvrez WhatsApp."
        onFermer={() => setWaPreview(null)} onOuvrir={ouvrirWhatsApp} />
    </ResponsiveDialog>
  )
}
