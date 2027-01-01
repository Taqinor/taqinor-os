import { useEffect, useState, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Plus, FilePlus2, PackageX, ShoppingCart } from 'lucide-react'
// APX11 — en-tête unique VX28 + accent de module (identité Ventes).
// APX13 — la chaîne documentaire devis→BC→facture, visible ici aussi.
import DocumentStageTrack from '../../ui/DocumentStageTrack'
import { DOC_STATUT_TRACK, bonCommandeTrack } from '../../features/ventes/documentChain'
import {
  fetchBonsCommande,
  createBonCommande,
  confirmerBC,
  marquerLivreBC,
  annulerBC,
  livrerPartielBC,
  creerFactureFromBC,
} from '../../features/ventes/store/ventesSlice'
import crmApi from '../../api/crmApi'
import fetchAllPages from '../../utils/fetchAllPages'
import ventesApi from '../../api/ventesApi'
import {
  Button, Badge, StatusPill, Card, EmptyState, Spinner,
  Tabs, TabsList, TabsTrigger,
  Input,
  Dialog, DialogContent, DialogHeader, DialogTitle,
  Form, FormField, FormActions,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Textarea, Label,
} from '../../ui'
import { OngletCompteur, SelectClient } from './ElementsListeVentes'
import { formatMAD } from '../../lib/format'
import { ouvrirPdfBlob } from '../../utils/pdfBlob'
// APX15(d) — plus jamais de JSON brut dans un message d'erreur.
import { frenchError } from '../../lib/frenchError'
// APX17 — confirmation maison (VX19/L152), jamais une popup du système.
import { useConfirmDialog } from '../../ui/confirm'
import { todayLocalIso } from '../../lib/dateLocale.js'
import { TableauLignes } from '../../ui/TableauDefilant'
import EnteteVentes from '../../features/ventes/EnteteVentes'
import { creerSoumission } from '../../lib/soumission'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { estRefusFranchissable } from '../../lib/passeOutre'

const STATUT_DISPLAY = {
  en_attente: 'En attente',
  confirme:   'Confirmé',
  livre:      'Livré',
  annule:     'Annulé',
}

const TABS = [
  { key: 'tous',       label: 'Tous' },
  { key: 'en_attente', label: 'En attente' },
  { key: 'confirme',   label: 'Confirmés' },
  { key: 'livre',      label: 'Livrés' },
  { key: 'annule',     label: 'Annulés' },
]

export default function BonCommandeList() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { bonsCommande, loading, error } = useSelector(s => s.ventes)

  // APX17 — confirmation maison (Radix), jamais la popup du système.
  const { confirm } = useConfirmDialog()
  // Passe-outre du directeur (03/12/2026) — « Supprimer » un BC n'est offert
  // qu'au Directeur ; le serveur décide (refus marqué, ou 409 qui liste ce
  // qui dépend du BC : livraison, facture, chantier, mouvement de stock).
  const estDirecteur = useEstDirecteur()

  const [activeTab, setActiveTab] = useState('tous')
  // Lien depuis la ligne d'un devis : ?q=<référence> pré-remplit la recherche.
  const [searchParams] = useSearchParams()
  const [search, setSearch]       = useState(() => searchParams.get('q') ?? '')
  const [actionId, setActionId]   = useState(null)
  const [showForm, setShowForm]   = useState(false)
  const [editBC, setEditBC]       = useState(null)
  const [actionError, setActionError] = useState('')
  // XSAL12 — livraison partielle : BC ouvert dans le dialogue de saisie.
  const [livraisonBC, setLivraisonBC] = useState(null)
  // AUD119 (FG51) — BC dont on saisit la preuve de livraison (dialogue
  // « Livrer » : signataire + note + piece jointe optionnelle).
  const [livrerBC, setLivrerBC] = useState(null)

  useEffect(() => { dispatch(fetchBonsCommande()) }, [dispatch])

  const filtered = useMemo(() => {
    let list = activeTab === 'tous'
      ? bonsCommande
      : bonsCommande.filter(b => b.statut === activeTab)
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(b =>
        b.reference?.toLowerCase().includes(q) ||
        (b.client_nom ?? '').toLowerCase().includes(q)
      )
    }
    return list
  }, [bonsCommande, activeTab, search])

  const counts = useMemo(() => ({
    tous:       bonsCommande.length,
    en_attente: bonsCommande.filter(b => b.statut === 'en_attente').length,
    confirme:   bonsCommande.filter(b => b.statut === 'confirme').length,
    livre:      bonsCommande.filter(b => b.statut === 'livre').length,
    annule:     bonsCommande.filter(b => b.statut === 'annule').length,
  }), [bonsCommande])

  // APX17 — plus une seule popup du système : la confirmation passe par le
  // dialogue maison (VX19/L152, monté une seule fois à la racine).
  const doAction = async (thunk, id, confirmMsg) => {
    if (confirmMsg && !(await confirm({ title: confirmMsg }))) return
    setActionId(id)
    setActionError('')
    try {
      await dispatch(thunk(id)).unwrap()
    } catch (err) {
      // Les thunks rejettent avec le CORPS de la réponse : un refus encore
      // marqué `passe_outre` est un « Annuler » du Directeur dans le dialogue
      // commun du passe-outre — un choix, pas une erreur.
      if (err?.passe_outre !== 'directeur') {
        setActionError(frenchError(err, "L'action a échoué. Réessayez."))
      }
    } finally {
      setActionId(null)
    }
  }

  // Création de facture depuis un BC : message FR clair quand une facture
  // existe déjà (le backend renvoie un 400), avec un raccourci vers les factures.
  const handleCreerFacture = async (bc) => {
    const ok = await confirm({
      title: `Créer une facture pour ${bc.reference} ?`,
      confirmLabel: 'Créer la facture',
      destructive: false,
    })
    if (!ok) return
    setActionId(bc.id)
    setActionError('')
    try {
      await dispatch(creerFactureFromBC(bc.id)).unwrap()
      dispatch(fetchBonsCommande())
    } catch (err) {
      const detail = err?.detail ?? ''
      if (/existe déjà/i.test(detail)) {
        setActionError(`Une facture existe déjà pour le BC ${bc.reference}.`)
        const go = await confirm({
          title: 'Une facture existe déjà pour ce BC.',
          description: 'Ouvrir la liste des factures ?',
          confirmLabel: 'Ouvrir les factures',
          destructive: false,
        })
        if (go) navigate('/ventes/factures')
      } else {
        setActionError(detail || 'Création de la facture impossible. Réessayez.')
      }
    } finally {
      setActionId(null)
    }
  }

  // La requête part sans question ici : le serveur répond toujours d'abord par
  // le refus marqué, et le dialogue commun « Passer outre » pose la seule question.
  const handleSupprimerBC = async (bc) => {
    setActionId(bc.id)
    setActionError('')
    try {
      await ventesApi.deleteBonCommande(bc.id)
      dispatch(fetchBonsCommande())
    } catch (err) {
      // « Annuler » dans le dialogue du passe-outre : un choix, pas une erreur.
      if (!estRefusFranchissable(err)) {
        setActionError(frenchError(err, 'Suppression impossible. Réessayez.'))
      }
    } finally {
      setActionId(null)
    }
  }

  // ZSAL8 — PDF imprimable du bon de commande (blob, ouverture nouvel onglet).
  const handleTelechargerPdfBC = async (bc) => {
    setActionId(bc.id)
    setActionError('')
    try {
      const res = await ventesApi.getBonCommandePdf(bc.id)
      ouvrirPdfBlob(res.data, `${bc.reference}.pdf`)
    } catch {
      setActionError('PDF indisponible. Réessayez.')
    } finally {
      setActionId(null)
    }
  }

  const openNew  = () => { setEditBC(null); setShowForm(true) }
  const openEdit = bc => { setEditBC(bc);   setShowForm(true) }
  const closeForm = () => { setShowForm(false); setEditBC(null) }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Spinner /> Chargement des bons de commande…
      </div>
    )
  }
  if (error) {
    return (
      <div className="page">
        <EmptyState icon={PackageX} title="Erreur de chargement"
                    description="Impossible de charger les bons de commande. Réessayez." />
      </div>
    )
  }

  return (
    <div className="page">
      {/* APX11 — en-tête unique VX28 + accent Ventes. */}
      <EnteteVentes
        icon={ShoppingCart}
        title={(
          <>
            Bons de commande
            {bonsCommande.length > 0 && (
              <Badge tone="primary" className="ml-2 align-middle">{bonsCommande.length}</Badge>
            )}
          </>
        )}
        subtitle="Le maillon devis → bon de commande → facture"
        actions={(
          <>
            <Input
              type="search"
              className="w-full sm:w-64"
              leading={<Search />}
              placeholder="Référence, client…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <Button onClick={openNew}><Plus /> Nouveau BC</Button>
          </>
        )}
      />

      {actionError && (
        <div role="alert" className="mt-2 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionError}
        </div>
      )}

      {showForm && (
        <BCForm
          bc={editBC}
          onClose={closeForm}
          onSaved={() => { dispatch(fetchBonsCommande()); closeForm() }}
        />
      )}

      {livraisonBC && (
        <LivraisonPartielleDialog
          bc={livraisonBC}
          onClose={() => setLivraisonBC(null)}
          onSaved={() => { dispatch(fetchBonsCommande()); setLivraisonBC(null) }}
        />
      )}

      {livrerBC && (
        <PreuveLivraisonDialog
          bc={livrerBC}
          onClose={() => setLivrerBC(null)}
          onSaved={() => { dispatch(fetchBonsCommande()); setLivrerBC(null) }}
        />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-1">
        <TabsList className="flex-wrap">
          {TABS.map(t => (
            <OngletCompteur key={t.key} value={t.key} label={t.label} count={counts[t.key]} />
          ))}
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageX}
          title={search ? `Aucun résultat pour « ${search} »` : 'Aucun bon de commande'}
          description={
            search
              ? 'Affinez votre recherche.'
              : activeTab !== 'tous'
                ? 'Aucun BC dans cet onglet.'
                : 'Créez-en un ou convertissez un devis.'
          }
          className="mt-4"
        />
      ) : (
        <Card className="mt-4 overflow-hidden">
          <TableauLignes enveloppe="overflow-x-auto" className="data-table"
            tete={(
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Client</th>
                  <th>Devis</th>
                  <th className="ta-right">Total TTC</th>
                  <th>Livraison prévue</th>
                  <th>Statut</th>
                  <th>Reliquat</th>
                  <th>Facture</th>
                  <th>Actions</th>
                </tr>
              </thead>
            )}>
            {filtered.map(bc => {
              const busy = actionId === bc.id
              return (
                <tr key={bc.id}>
                  <td><strong>{bc.reference}</strong></td>
                  <td data-label="Client">{bc.client_nom ?? '—'}</td>
                  {/* APX13 — l'AMONT du document devient cliquable :
                      `?devis=<id>` est le paramètre que DevisList lit
                      déjà (QX12) pour surligner + scroller. */}
                  <td data-label="Devis">
                    {bc.devis_reference && bc.devis
                      ? (
                        <Link to={`/ventes/devis?devis=${encodeURIComponent(bc.devis)}`}
                              className="text-primary hover:underline">
                          {bc.devis_reference}
                        </Link>
                      )
                      : (bc.devis_reference ?? <span className="text-muted-foreground">—</span>)}
                  </td>
                  <td className="ta-right tabular-nums" data-label="Total TTC">
                    {bc.total_ttc != null
                      ? formatMAD(bc.total_ttc)
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td data-label="Livraison prévue">
                    {bc.date_livraison_prevue
                      ? new Date(bc.date_livraison_prevue).toLocaleDateString('fr-FR')
                      : '—'}
                  </td>
                  <td data-label="Statut">
                    <StatusPill status={bc.statut} label={STATUT_DISPLAY[bc.statut] ?? STATUT_DISPLAY.en_attente} />
                    {/* APX13 — la chaîne devis→BC→facture, visible à
                        CETTE étape aussi (le stepper VX141 n'existait
                        que sur la liste des devis). */}
                    <DocumentStageTrack
                      className="mt-1"
                      stages={DOC_STATUT_TRACK}
                      {...bonCommandeTrack(bc)}
                    />
                  </td>
                  <td data-label="Reliquat">
                    {/* XSAL12 — état dérivé de livraison partielle (lecture seule). */}
                    {bc.est_partiellement_livre
                      ? <Badge tone="warning">Partiel</Badge>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td data-label="Facture" title={bc.facturable && !bc.facturable.ok ? bc.facturable.motif : undefined}>
                    {bc.has_facture
                      ? <Badge tone="success">Oui</Badge>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      {(bc.statut === 'en_attente' || bc.statut === 'confirme') && (
                        <Button size="sm" variant="outline" onClick={() => openEdit(bc)}>
                          Éditer
                        </Button>
                      )}
                      {bc.statut === 'en_attente' && (
                        <Button size="sm" loading={busy} onClick={() => doAction(confirmerBC, bc.id)}>
                          Confirmer
                        </Button>
                      )}
                      {/* AUD119 (FG51) — « Livrer » ouvre desormais un
                          dialogue de PREUVE DE LIVRAISON. Le backend lisait
                          signataire/note/piece jointe depuis le debut ;
                          aucun ecran ne les envoyait, donc l'avertissement
                          « vous facturez sans BL signe » etait permanent et
                          sans valeur. */}
                      {bc.statut === 'confirme' && (
                        <Button size="sm" variant="success" loading={busy}
                                onClick={() => setLivrerBC(bc)}>
                          Livrer
                        </Button>
                      )}
                      {/* XSAL12 — livraison partielle : réservée aux BC avec devis, pas déjà livrés. */}
                      {bc.statut === 'confirme' && bc.devis_reference && (
                        <Button size="sm" variant="outline" loading={busy}
                                onClick={() => setLivraisonBC(bc)}>
                          Livrer partiellement
                        </Button>
                      )}
                      {/* ATOT49 — la porte vient du SERVEUR (`facturable`, même
                          fonction que creer-facture) ; aucune règle locale. */}
                      {bc.facturable?.ok && !bc.facture_active && (
                        <Button size="sm" variant="outline" loading={busy}
                                onClick={() => handleCreerFacture(bc)}>
                          <FilePlus2 /> Facture
                        </Button>
                      )}
                      {/* ZSAL8 — PDF imprimable du BC (layout legacy, jamais le moteur devis premium). */}
                      <Button size="sm" variant="outline" loading={busy}
                              onClick={() => handleTelechargerPdfBC(bc)}>
                        PDF
                      </Button>
                      {/* AUD118 — un BC deja facture ne s'annule pas :
                          le serveur refuse en 400 (la facture reste
                          vivante et orpheline sinon). On masque le bouton
                          plutot que de proposer un geste refuse ; la voie
                          correcte est d'annuler la FACTURE d'abord. */}
                      {bc.statut !== 'livre' && bc.statut !== 'annule'
                        && !bc.facture_active && (
                        <Button size="sm" variant="outline" loading={busy}
                                onClick={() => doAction(annulerBC, bc.id, `Annuler le BC ${bc.reference} ?`)}>
                          Annuler
                        </Button>
                      )}
                      {/* Passe-outre du directeur (03/12/2026) — un BC livré
                          s'annule pour le SEUL Directeur, matériel rendu au
                          stock. Aucune question ici : le serveur répond par le
                          refus marqué et le dialogue commun dit l'effet. */}
                      {estDirecteur && bc.statut === 'livre' && !bc.facture_active && (
                        <Button size="sm" variant="outline" loading={busy}
                                onClick={() => doAction(annulerBC, bc.id)}>
                          Annuler
                        </Button>
                      )}
                      {estDirecteur && (
                        <Button size="sm" variant="destructive" loading={busy}
                                onClick={() => handleSupprimerBC(bc)}>
                          Supprimer
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </TableauLignes>
        </Card>
      )}
    </div>
  )
}

// ── Formulaire BC (création / édition) ─────────────────────────────────────────

// Délai de livraison par défaut (jours) appliqué aux nouveaux bons de commande.
const BC_DELAI_LIVRAISON_DEFAUT = 14

// Date par défaut : aujourd'hui + délai (AAAA-MM-JJ).
function defaultLivraison(days = BC_DELAI_LIVRAISON_DEFAUT) {
  return todayLocalIso(new Date(Date.now() + days * 86400000))
}

function BCForm({ bc = null, onClose, onSaved }) {
  const dispatch = useDispatch()
  const isEdit = !!bc
  const estDirecteur = useEstDirecteur()

  const [clients, setClients] = useState([])
  const [saving, setSaving]   = useState(false)
  const [errors, setErrors]   = useState({})

  const [fields, setFields] = useState({
    client:               bc ? String(bc.client) : '',
    // Nouveau BC : pré-remplir la livraison prévue (émission + délai), éditable.
    date_livraison_prevue: bc?.date_livraison_prevue ?? (bc ? '' : defaultLivraison()),
    note:                 bc?.note ?? '',
  })

  useEffect(() => {
    // ALEA33 — TOUTES les pages (jamais les 50 premiers clients seulement).
    fetchAllPages((page) => crmApi.getClients({ page, page_size: 200 }).then((r) => r.data))
      .then((res) => setClients(Array.isArray(res) ? res : (res?.results ?? []))).catch(() => {})
  }, [])

  const setField = (k, v) => setFields(f => ({ ...f, [k]: v }))

  const validate = () => {
    const e = {}
    if (!fields.client) e.client = 'Client requis'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = creerSoumission(validate, setSaving, async () => {
    const payload = {
      client:               parseInt(fields.client),
      date_livraison_prevue: fields.date_livraison_prevue || null,
      note:                 fields.note || null,
    }
    if (isEdit) {
      // Appel direct (pas le thunk) : le rejet garde son statut, que lit le passe-outre.
      await ventesApi.patchBonCommande(bc.id, payload)
    } else {
      await dispatch(createBonCommande(payload)).unwrap()
    }
    onSaved()
  }, (err) => {
    // « Annuler » dans le dialogue du passe-outre : un choix, pas une erreur.
    if (estRefusFranchissable(err)) return
    // APX15(d) — le repli jetait du JSON BRUT à l'écran (un objet champ → liste
    // de messages) : message français, jamais de jargon.
    setErrors(prev => ({ ...prev, submit: frenchError(err, 'Enregistrement impossible. Réessayez.') }))
  })

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? `Éditer — ${bc.reference}` : 'Nouveau bon de commande'}</DialogTitle>
        </DialogHeader>
        <Form onSubmit={handleSubmit} className="gap-4">
          <FormField label="Client" required htmlFor="bc-client" error={errors.client} fullWidth>
            <SelectClient clients={clients} value={fields.client || undefined}
                          onValueChange={v => setField('client', v)}
                          disabled={isEdit && !estDirecteur} id="bc-client" invalid={!!errors.client} />
          </FormField>

          <FormField label="Date de livraison prévue" htmlFor="bc-livraison" fullWidth>
            <Input id="bc-livraison" type="date" value={fields.date_livraison_prevue}
                   onChange={e => setField('date_livraison_prevue', e.target.value)} />
          </FormField>

          <div className="grid gap-1.5">
            <Label htmlFor="bc-note">Note</Label>
            <Textarea id="bc-note" rows={3} value={fields.note}
                      onChange={e => setField('note', e.target.value)}
                      placeholder="Instructions, remarques..." />
          </div>

          {errors.submit && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.submit}
            </p>
          )}

          <FormActions sticky={false}>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={saving}>
              {isEdit ? 'Mettre à jour' : 'Créer le BC'}
            </Button>
          </FormActions>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

// ── XSAL12 — Dialogue de livraison partielle ────────────────────────────────
// Saisit, ligne par ligne, la quantité livrée MAINTENANT (bornée par le
// reliquat déjà calculé côté serveur `bc.reliquat_par_ligne`) ; le BC passe
// automatiquement à « livré » côté serveur seulement quand tout le reliquat
// est soldé — cet écran ne fait qu'envoyer la saisie.
function PreuveLivraisonDialog({ bc, onClose, onSaved }) {
  // AUD119 (FG51) — LA MOITIE MANQUANTE. `marquer-livre` sait lire
  // `signataire`, `note_pv` et le fichier `pv` (stocke via le meme
  // `store_attachment` que le reste du dossier) depuis le premier jour ; le
  // bouton « Livrer » appelait pourtant `doAction` sans le moindre formulaire.
  // Resultat : `pv_livraison` toujours vide, `has_proof_of_delivery` toujours
  // faux, et l'avertissement « vous facturez sans bon de livraison signe »
  // affiche a CHAQUE facturation — un bruit que tout le monde ignorait, alors
  // qu'aucun chemin produit ne permettait d'y repondre.
  const dispatch = useDispatch()
  const [signataire, setSignataire] = useState('')
  const [notePv, setNotePv] = useState('')
  const [fichier, setFichier] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      // La preuve reste OPTIONNELLE cote serveur : un BC peut etre livre sans
      // signataire (la facturation n'est jamais bloquee). On n'envoie donc un
      // corps multipart que s'il y a quelque chose a envoyer.
      const preuve = (signataire || notePv || fichier)
        ? { signataire, note_pv: notePv, pv: fichier }
        : null
      await dispatch(marquerLivreBC({ id: bc.id, preuve })).unwrap()
      onSaved()
    } catch (err) {
      setError(err?.detail ?? 'La livraison a echoue. Reessayez.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Livrer &mdash; {bc.reference}</DialogTitle>
        </DialogHeader>
        <Form onSubmit={handleSubmit} className="gap-4">
          <p className="text-sm text-muted-foreground">
            Le bon de livraison signe leve l&apos;avertissement affiche a la
            facturation. Tout est optionnel : le BC peut etre livre sans preuve.
          </p>

          <FormField label="Signataire" htmlFor="pv-signataire" fullWidth>
            <Input id="pv-signataire" value={signataire}
                   placeholder="Nom de la personne qui a receptionne"
                   onChange={e => setSignataire(e.target.value)} />
          </FormField>

          <div className="grid gap-1.5">
            <Label htmlFor="pv-note">Note</Label>
            <Textarea id="pv-note" rows={2} value={notePv}
                      onChange={e => setNotePv(e.target.value)}
                      placeholder="Reserves, transporteur, reference du BL..." />
          </div>

          <FormField label="Bon de livraison signe" htmlFor="pv-fichier" fullWidth>
            <Input id="pv-fichier" type="file"
                   onChange={e => setFichier(e.target.files?.[0] ?? null)} />
          </FormField>

          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </p>
          )}

          <FormActions sticky={false}>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={saving}>Marquer livre</Button>
          </FormActions>
        </Form>
      </DialogContent>
    </Dialog>
  )
}


function LivraisonPartielleDialog({ bc, onClose, onSaved }) {
  const dispatch = useDispatch()
  const reliquats = (bc.reliquat_par_ligne ?? []).filter(r => r.reliquat > 0)
  const [quantites, setQuantites] = useState(() =>
    Object.fromEntries(reliquats.map(r => [r.ligne_devis_id, ''])))
  const [dateLivraison, setDateLivraison] = useState(() => todayLocalIso())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const setQuantite = (ligneId, v) => setQuantites(q => ({ ...q, [ligneId]: v }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const lignes = Object.entries(quantites)
      .filter(([, v]) => parseFloat(v) > 0)
      .map(([ligne_devis, quantite]) => ({ ligne_devis: parseInt(ligne_devis, 10), quantite }))
    if (lignes.length === 0) {
      setError('Saisissez au moins une quantité à livrer.')
      return
    }
    setSaving(true)
    try {
      await dispatch(livrerPartielBC({
        id: bc.id,
        data: { lignes, date_livraison: dateLivraison, note: note || undefined },
      })).unwrap()
      onSaved()
    } catch (err) {
      setError(err?.detail ?? "La livraison partielle a échoué. Vérifiez les quantités.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Livraison partielle — {bc.reference}</DialogTitle>
        </DialogHeader>
        <Form onSubmit={handleSubmit} className="gap-4">
          {reliquats.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun reliquat à livrer sur ce BC.</p>
          ) : (
            <TableauLignes enveloppe="overflow-x-auto" className="data-table"
              tete={(
                <thead>
                  <tr>
                    <th>Ligne</th>
                    <th className="ta-right">Reliquat</th>
                    <th className="ta-right">Quantité livrée</th>
                  </tr>
                </thead>
              )}>
              {reliquats.map(r => (
                <tr key={r.ligne_devis_id}>
                  <td>{r.designation}</td>
                  <td className="ta-right tabular-nums">{r.reliquat}</td>
                  <td className="ta-right">
                    <Input
                      type="number" min="0" max={r.reliquat} step="any"
                      className="w-28 text-right"
                      aria-label={`Quantité livrée — ${r.designation}`}
                      value={quantites[r.ligne_devis_id] ?? ''}
                      onChange={e => setQuantite(r.ligne_devis_id, e.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </TableauLignes>
          )}

          <FormField label="Date de livraison" htmlFor="lp-date" fullWidth>
            <Input id="lp-date" type="date" value={dateLivraison}
                   onChange={e => setDateLivraison(e.target.value)} />
          </FormField>

          <div className="grid gap-1.5">
            <Label htmlFor="lp-note">Note</Label>
            <Textarea id="lp-note" rows={2} value={note}
                      onChange={e => setNote(e.target.value)}
                      placeholder="Référence bon de livraison, transporteur..." />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </p>
          )}

          <FormActions sticky={false}>
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={saving} disabled={reliquats.length === 0}>
              Enregistrer la livraison
            </Button>
          </FormActions>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
