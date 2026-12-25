import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useCanLireInterventions, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { usePermissionAchats, useVoitPrixAchat } from '../../features/stock/useVoitPrixAchat'
import { Plus, Trash2, Send, Check, X } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import stockApi from '../../api/stockApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { ecritureOuverte } from '../../features/installations/ecritures'
import { erreurLigne } from './demandeAchatLigne'
import CatalogueAchatPicker from '../../components/CatalogueAchatPicker'
import { formatMAD, formatDate } from '../../lib/format'
import { toastSuccess, toastError } from '../../lib/toast'
import {
  Button, IconButton, StatusPill, DataTable,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { AlerteErreur } from '../../ui/AlertesServeur'
import { RefusDeDroit, estRefusDeDroit } from '../../ui/Forbidden'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { TableauLignes } from '../../ui/TableauDefilant'

// FG310 — statuts de la demande d'achat. Les codes ne figurent pas dans le
// STATUS_TONES générique de StatusPill (propres à ce cycle), donc on passe une
// `tone` explicite pour une couleur porteuse de sens.
const STATUT_LABEL = {
  brouillon: 'Brouillon', soumise: 'Soumise', approuvee: 'Approuvée',
  refusee: 'Refusée', commandee: 'Commandée',
}
const STATUT_TONE = {
  brouillon: 'neutral', soumise: 'info', approuvee: 'success',
  refusee: 'danger', commandee: 'primary',
}
const PRIORITE_LABEL = {
  basse: 'Basse', normale: 'Normale', haute: 'Haute', urgente: 'Urgente',
}
const PRIORITES = ['basse', 'normale', 'haute', 'urgente']

// Traducteur d'erreur DRF → message français (mêmes formes que le reste de
// l'app : {detail} | {champ: [...]}).
function frError(err, fallback) {
  const d = err?.response?.data
  if (typeof d === 'string') return d
  if (d?.detail) return d.detail
  if (d && typeof d === 'object') {
    const first = Object.values(d)[0]
    if (Array.isArray(first) && first.length) return String(first[0])
    if (typeof first === 'string') return first
  }
  return fallback
}

let _keySeq = 0
const newLigne = () => ({
  _key: `l${++_keySeq}`, produit: null, designation: '', quantite: '', prix_estime: '',
})

// ACHT63 — libellé d'un chantier : sa RÉFÉRENCE (les chantiers n'ont pas de clé `nom`).
const libelleChantier = (c) => c?.reference || c?.nom || '—'

// ENF15 — le catalogue d'achat est paginé côté serveur : le picker lit TOUTES les pages du
// filtre `q` (nom / SKU / catégorie), jamais la seule première page tronquée en silence.
const lireCatalogue = (q) => lireToutesLesPages(
  (p) => stockApi.getCatalogueAchat(q ? { q, ...p } : p))

const emptyForm = () => ({
  objet: '', chantier: '', priorite: 'normale', date_besoin: '', note: '',
  lignes: [newLigne()],
})

// La liste dit aussi si ce compte peut créer une demande (`peut_creer`, sur l'enveloppe) :
// seul `false` retire le bouton, une clé absente laisse l'écran comme avant.
async function lireDemandes() {
  let peutCreer = true
  const rows = await lireToutesLesPages((p) => installationsApi.getDemandesAchat(p)
    .then((r) => { if (r.data?.peut_creer === false) peutCreer = false; return r }))
  return { rows, peutCreer }
}

// Actions du détail. `droits` : la ligne de la liste, qui porte `ecritures` (la réponse
// d'une action ne les porte pas) ; chaque bouton se retire quand sa route le refuserait.
function PiedDemande({
  demande, droits, acting, refusing, peutApprouver, peutCommander,
  soumettre, approuver, genererBcf, ouvrirRefus, confirmerRefus, annulerRefus, fermer,
}) {
  const soumise = demande.statut === 'soumise' && peutApprouver
  const peutSoumettre = demande.statut === 'brouillon' && ecritureOuverte(droits, 'soumettre')
  const peutValider = soumise && ecritureOuverte(droits, 'approuver')
  const peutRefuser = soumise && ecritureOuverte(droits, 'refuser')
  const peutGenerer = demande.statut === 'approuvee' && peutCommander
    && !demande.bon_commande && ecritureOuverte(droits, 'generer_bcf')
  return (
    <DialogFooter>
      {peutSoumettre && (
        <Button onClick={soumettre} loading={acting}>
          <Send /> Soumettre pour approbation
        </Button>
      )}
      {peutRefuser && !refusing && (
        <Button variant="outline" onClick={ouvrirRefus} disabled={acting}>
          <X /> Refuser
        </Button>
      )}
      {peutValider && !refusing && (
        <Button onClick={approuver} loading={acting}>
          <Check /> Approuver
        </Button>
      )}
      {peutRefuser && refusing && (
        <>
          <Button variant="ghost" onClick={annulerRefus} disabled={acting}>
            Annuler
          </Button>
          <Button variant="outline" onClick={confirmerRefus} loading={acting}>
            Confirmer le refus
          </Button>
        </>
      )}
      {peutGenerer && (
        <Button onClick={genererBcf} loading={acting}>Générer le BCF</Button>
      )}
      {!(peutSoumettre || peutValider || peutRefuser) && (
        <Button variant="ghost" onClick={fermer}>Fermer</Button>
      )}
    </DialogFooter>
  )
}

export default function DemandesAchatList() {
  const isManager = useIsAdminOrResponsable()
  // F3 — « Générer le BCF » crée un bon de commande : réservé à `achats_commander`.
  // ACHT1421 — sans le droit de voir les prix d'achat : ni préremplissage ni champ.
  const voitPrixAchat = useVoitPrixAchat()
  const peutCommander = usePermissionAchats('achats_commander')
  // ADRG86 — Approuver/Refuser : la route exige `approuver_demande_achat` (repli hérité sans codes).
  const aDroitApprobation = usePermissionAchats('approuver_demande_achat')
  const peutApprouver = isManager && aDroitApprobation
  // VX227 — pré-remplissage depuis une intervention : un tap dans la
  // préparation ouvre la DA avec le chantier (et l'intervention) déjà
  // renseignés dans l'objet, pour ne pas ressaisir le contexte terrain.
  const [searchParams, setSearchParams] = useSearchParams()

  const [{ rows: items, peutCreer }, setListe] = useState({ rows: [], peutCreer: true })
  const [loading, setLoading] = useState(true)
  // Rejeu lot 2 R4 — un 403 n'est jamais une liste vide qui invite à créer : l'écran dit le refus.
  const [refus, setRefus] = useState(false)
  // Rejeu 2 R4 — même règle que la garde serveur `LectureDuModule` et les autres écrans du module : un profil
  // SERVI (`portee` connue) sans code du module n'appelle rien (ni 403 en console, ni toast qui double le refus).
  const profilServi = useSelector((s) => s.auth.user?.portee) != null
  const lectureModule = useCanLireInterventions()
  const refusConnu = profilServi && !lectureModule
  const [produits, setProduits] = useState([])
  // NTP2P22 — ids produits à remonter en tête du picker (épinglés + récents).
  const [favoris, setFavoris] = useState([])
  // Dernière lecture du catalogue demandée : une réponse plus ancienne (lecture multi-pages
  // plus lente qu'une recherche tapée après elle) ne remplace jamais la plus récente.
  const catalogueSeq = useRef(0)
  const [chantiers, setChantiers] = useState([])

  // Dialogue de création (form) et de détail (une demande existante).
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const { errors: champErreurs, setFromResponse, clearAll } = useServerFieldErrors() // AERR85
  const [ligneErreur, setLigneErreur] = useState(null)
  // ACHT63 — reprise d'une création interrompue : id de la demande déjà créée et
  // nombre de lignes déjà postées (seules les lignes manquantes sont renvoyées).
  const reprise = useRef({ id: null, faites: 0 })

  const [detail, setDetail] = useState(null) // demande sélectionnée
  const [acting, setActing] = useState(false)
  const [refusing, setRefusing] = useState(false)
  const [motifRefus, setMotifRefus] = useState('')
  // Plan d'approbation par étapes (affiché quand le serveur répond 409) et BCF généré.
  const [etapes, setEtapes] = useState(null)
  const [bcfCree, setBcfCree] = useState(null) // { id, reference }

  const load = async () => {
    setLoading(true)
    try {
      setListe(await lireDemandes())
    } catch (e) {
      if (estRefusDeDroit(e)) setRefus(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // Chargement initial + listes de référence du formulaire (produits pour le
    // picker, chantiers pour le rattachement). L'état n'est posé que dans les
    // callbacks asynchrones (pas de setState synchrone dans le corps d'effet).
    if (refusConnu) return undefined
    let alive = true
    // ACHT62 — toutes les pages (liste + choix du chantier), jamais les 50 premières.
    lireDemandes().then(
      (liste) => { if (alive) { setListe(liste); setLoading(false) } },
      (e) => { if (alive) { setRefus(estRefusDeDroit(e)); setLoading(false) } },
    )
    // NTP2P3 — le picker de la demande d'achat lit le CATALOGUE D'ACHAT
    // (jamais `/stock/produits/`) : pas de `prix_vente`, donc pas de marge
    // visible du demandeur.
    catalogueSeq.current += 1
    const seq = catalogueSeq.current
    lireCatalogue('').then(
      (rows) => { if (alive && seq === catalogueSeq.current) setProduits(rows) },
      () => {},
    )
    // NTP2P22 — favoris : les articles épinglés puis les 5 derniers demandés
    // remontent en tête du picker. Un échec laisse simplement la liste dans
    // son ordre alphabétique (jamais un écran cassé).
    stockApi.getFavorisCatalogueAchat().then(
      (r) => { if (alive) setFavoris(r.data?.produit_ids ?? []) },
      () => {},
    )
    lireToutesLesPages((p) => installationsApi.getInstallations(p)).then(
      (rows) => { if (alive) setChantiers(rows) },
      () => {},
    )
    return () => { alive = false }
  }, [refusConnu])

  // VX227 — un lien « Autre besoin non prévu → Nouvelle demande d'achat »
  // depuis la préparation d'une intervention navigue vers
  // `/chantiers/demandes-achat?chantier={id}&intervention={id}` ; on ouvre
  // alors le formulaire de création avec le chantier pré-sélectionné et un
  // objet pré-rempli rappelant l'intervention d'origine. Consommé UNE fois,
  // puis les params sont retirés de l'URL pour ne pas re-déclencher au retour.
  useEffect(() => {
    const chantierParam = searchParams.get('chantier')
    // Attend la liste : elle dit si ce compte peut créer (sinon aucun formulaire à remplir).
    if (!chantierParam || loading) return
    const interventionParam = searchParams.get('intervention')
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-remplissage depuis l'URL au montage (D-ENF22)
    setForm({
      ...emptyForm(),
      chantier: chantierParam,
      objet: interventionParam
        ? `Besoin non prévu — intervention #${interventionParam}`
        : '',
    })
    setFormError('')
    setCreating(peutCreer)
    // Nettoie l'URL pour que le formulaire ne se rouvre pas sur un simple
    // remontage (retour arrière, refresh) — le pré-remplissage est ponctuel.
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams, loading, peutCreer])

  // F1 — `?da=<id>` (lien d'une référence DA depuis l'onglet « Matériel & BC » du
  // chantier) ouvre le DÉTAIL de cette demande, jamais le formulaire de création.
  // Attend la fin du chargement de la liste, puis retire le param de l'URL.
  useEffect(() => {
    const daParam = searchParams.get('da')
    if (!daParam || loading) return
    const d = items.find((x) => String(x.id) === daParam)
    if (d) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ouverture du détail depuis l'URL (comme le pré-remplissage ci-dessus)
      setDetail(d)
      setRefusing(false)
      setMotifRefus('')
      setEtapes(null)
      setBcfCree(null)
    }
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams, items, loading])

  const droits = items.find((d) => d.id === detail?.id)
  const openCreate = () => {
    reprise.current = { id: null, faites: 0 }
    setForm(emptyForm())
    setFormError('')
    setCreating(true)
  }

  const setLigne = (key, patch) =>
    setForm((f) => ({
      ...f,
      lignes: f.lignes.map((l) => (l._key === key ? { ...l, ...patch } : l)),
    }))
  const addLigne = () => setForm((f) => ({ ...f, lignes: [...f.lignes, newLigne()] }))
  const removeLigne = (key) =>
    setForm((f) => ({
      ...f,
      lignes: f.lignes.length > 1 ? f.lignes.filter((l) => l._key !== key) : f.lignes,
    }))

  // Sélection d'un article du catalogue d'achat. La désignation reste libre :
  // on ne la pré-remplit que si l'utilisateur ne l'a pas déjà saisie (jamais
  // l'écraser). NTP2P3 — le prix estimé est pré-rempli avec le DERNIER PRIX
  // D'ACHAT connu (donnée interne), pas avec un prix de vente.
  const pickProduit = (key, produitId, article) => {
    const p = article ?? produits.find((x) => String(x.id) === String(produitId))
    setForm((f) => ({
      ...f,
      lignes: f.lignes.map((l) => {
        if (l._key !== key) return l
        const patch = { produit: produitId || null }
        if (p && !(l.designation || '').trim()) patch.designation = p.nom
        if (voitPrixAchat && p && !String(l.prix_estime || '').trim()
            && p.prix_achat_dernier != null) {
          patch.prix_estime = String(p.prix_achat_dernier)
        }
        return { ...l, ...patch }
      }),
    }))
  }

  // NTP2P3 — recherche SERVEUR du catalogue (nom / SKU / catégorie), toutes pages du filtre.
  const chercherCatalogue = useCallback((q) => {
    catalogueSeq.current += 1
    const seq = catalogueSeq.current
    lireCatalogue(q).then(
      (rows) => { if (seq === catalogueSeq.current) setProduits(rows) },
      () => {},
    )
  }, [])

  // NTP2P23 — montant courant du formulaire (Σ quantité × prix estimé).
  const montantForm = useMemo(
    () => form.lignes.reduce(
      (acc, l) => acc + (Number(l.quantite) || 0) * (Number(l.prix_estime) || 0),
      0),
    [form.lignes])

  // NTP2P23 — simulation d'impact budgétaire, débouncée, LECTURE SEULE :
  // aucun engagement n'est posé tant que la demande n'est pas soumise.
  // Silencieuse en cas d'échec (le contrôle réel reste côté serveur).
  const [budgetSim, setBudgetSim] = useState(null)
  useEffect(() => {
    // Pas de setState synchrone ici : hors dialogue on ne relance rien et le
    // rendu du bandeau est de toute façon conditionné par `creating`.
    if (!creating) return undefined
    let alive = true
    const t = setTimeout(() => {
      stockApi.simulerBudgetDisponible(String(montantForm)).then(
        (r) => { if (alive) setBudgetSim(r.data ?? null) },
        () => { if (alive) setBudgetSim(null) },
      )
    }, 300)
    return () => { alive = false; clearTimeout(t) }
  }, [creating, montantForm])

  const submitCreate = async (thenSoumettre) => {
    setFormError('')
    clearAll()
    if (!form.objet.trim()) {
      setFormError("L'objet est obligatoire.")
      return
    }
    // On ne conserve que les lignes réellement renseignées (produit OU
    // désignation) — la garde serveur les rejette sinon.
    const lignes = form.lignes.filter(
      (l) => l.produit || (l.designation || '').trim(),
    )
    // ACHT63 — validation locale AVANT tout envoi : aucune demande créée si une ligne est invalide.
    for (const [rang, l] of lignes.entries()) {
      const msg = erreurLigne(l, rang)
      if (msg) {
        setFormError(msg)
        return
      }
    }
    setSaving(true)
    try {
      let id = reprise.current.id
      if (id == null) {
        const res = await installationsApi.createDemandeAchat({
          objet: form.objet.trim(),
          chantier: form.chantier || null,
          priorite: form.priorite,
          date_besoin: form.date_besoin || null,
          note: form.note || null,
        })
        id = res.data.id
        reprise.current = { id, faites: 0 }
      }
      for (const l of lignes.slice(reprise.current.faites)) {
        await installationsApi.createDemandeAchatLigne({
          demande: id,
          produit: l.produit || null,
          designation: (l.designation || '').trim() || null,
          quantite: l.quantite || 0,
          prix_estime: l.prix_estime || 0,
        })
        reprise.current.faites += 1
      }
      if (thenSoumettre) {
        await installationsApi.soumettreDemandeAchat(id)
      }
      reprise.current = { id: null, faites: 0 }
      toastSuccess(thenSoumettre ? 'Demande créée et soumise.' : 'Demande enregistrée.')
      setCreating(false)
      await load()
    } catch (err) {
      if (err?.response?.data?.quantite) {
        setFromResponse(err.response.data)
        setLigneErreur(lignes[reprise.current.faites]?._key ?? null)
      } else setFormError(frError(err, "Impossible d'enregistrer la demande."))
    } finally {
      setSaving(false)
    }
  }

  const runAction = async (fn, okMsg) => {
    setActing(true)
    try {
      const res = await fn()
      setDetail(res.data)
      toastSuccess(okMsg)
      await load()
    } catch (err) {
      toastError(frError(err, "L'action a échoué."))
    } finally {
      setActing(false)
    }
  }

  const soumettre = () =>
    runAction(() => installationsApi.soumettreDemandeAchat(detail.id), 'Demande soumise.')
  const chargerEtapes = async (id) => {
    const r = await installationsApi.getEtapesApprobationDA(id)
    setEtapes(r.data ?? [])
  }
  const approuver = async () => {
    setActing(true)
    try {
      const res = await installationsApi.approuverDemandeAchat(detail.id)
      setDetail(res.data)
      toastSuccess('Demande approuvée.')
      await load()
    } catch (err) {
      // Plan d'approbation en cours : on montre les étapes à valider une à une.
      if (err?.response?.status === 409 && /approuver-etape/.test(String(err.response?.data?.detail ?? ''))) {
        try { await chargerEtapes(detail.id) } catch (e) { toastError(frError(e, "Impossible de charger les étapes.")) }
      } else {
        toastError(frError(err, "L'action a échoué."))
      }
    } finally { setActing(false) }
  }
  const decideEtape = async (etape, approuve) => {
    setActing(true)
    try {
      const fn = approuve ? installationsApi.approuverEtapeDA : installationsApi.rejeterEtapeDA
      const res = await fn(detail.id, { etape: etape.id })
      setDetail(res.data)
      toastSuccess(approuve ? 'Étape approuvée.' : 'Étape rejetée.')
      await chargerEtapes(detail.id)
      await load()
    } catch (err) {
      toastError(frError(err, "L'action a échoué."))
    } finally { setActing(false) }
  }
  const genererBcf = async () => {
    setActing(true)
    try {
      const res = await installationsApi.genererBcfDemandeAchat(detail.id)
      setDetail(res.data)
      let reference = null
      if (res.data?.bon_commande) {
        try {
          const b = await stockApi.getBonCommandeFournisseur(res.data.bon_commande)
          reference = b.data?.reference ?? null
        } catch {
          reference = null // le lien reste utilisable sans la référence
        }
      }
      setBcfCree({ id: res.data?.bon_commande ?? null, reference })
      toastSuccess('Bon de commande généré.')
      await load()
    } catch (err) {
      toastError(frError(err, 'Impossible de générer le bon de commande.'))
    } finally { setActing(false) }
  }
  const confirmRefus = () =>
    runAction(
      () => installationsApi.refuserDemandeAchat(detail.id, motifRefus.trim()),
      'Demande refusée.',
    ).then(() => { setRefusing(false); setMotifRefus('') })

  const columns = useMemo(() => [
    { id: 'reference', header: 'Référence', accessor: (d) => d.reference, width: 140, searchable: true },
    { id: 'objet', header: 'Objet', accessor: (d) => d.objet, minWidth: 220, searchable: true },
    {
      id: 'chantier', header: 'Chantier',
      accessor: (d) => libelleChantier(chantiers.find((c) => c.id === d.chantier)),
      minWidth: 160,
    },
    {
      id: 'statut', header: 'Statut', accessor: (d) => d.statut, width: 130,
      cell: (v) => <StatusPill status={v} tone={STATUT_TONE[v]} label={STATUT_LABEL[v] || v} />,
    },
    {
      id: 'priorite', header: 'Priorité', accessor: (d) => d.priorite, width: 110,
      cell: (v) => PRIORITE_LABEL[v] || v,
    },
    // Rejeu 2 R4 — sans `prix_achat_voir` le serveur retire `montant_estime` : pas de colonne vide.
    ...(voitPrixAchat ? [{
      id: 'montant_estime', header: 'Montant estimé', accessor: (d) => d.montant_estime,
      align: 'right', width: 150,
      cell: (v) => formatMAD(v),
    }] : []),
    {
      id: 'date_besoin', header: 'Besoin le', accessor: (d) => d.date_besoin, width: 120,
      cell: (v) => (v ? formatDate(v) : '—'),
    },
  ], [chantiers, voitPrixAchat])

  if (refus || refusConnu) {
    return (
      <div className="ui-root space-y-4 p-4">
        <h1 className="text-xl font-semibold text-foreground">Demandes d'achat</h1>
        <RefusDeDroit objet="les demandes d'achat : ce profil n'a pas accès à cette page" />
      </div>
    )
  }

  return (
    <div className="ui-root space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Demandes d'achat</h1>
          <p className="text-sm text-muted-foreground">
            Réquisitions de matériel chantier soumises à approbation.
            {!peutCreer && ' Lecture seule : votre compte ne peut pas créer de demande.'}
          </p>
        </div>
        {peutCreer && (
          <Button onClick={openCreate}>
            <Plus /> Nouvelle demande
          </Button>
        )}
      </div>

      <DataTable codeExport="installation_export"
        data={items}
        columns={columns}
        loading={loading}
        getRowId={(d) => d.id}
        searchPlaceholder="Rechercher (référence, objet)…"
        globalColumns={['reference', 'objet']}
        onRowClick={(d) => { setDetail(d); setRefusing(false); setMotifRefus(''); setEtapes(null); setBcfCree(null) }}
        emptyTitle="Aucune demande d'achat"
        emptyDescription={peutCreer ? 'Créez une réquisition avec « Nouvelle demande ».' : undefined}
        emptyAction={peutCreer && <Button size="sm" onClick={openCreate}><Plus className="size-4" /> Nouvelle demande</Button>}
        aria-label="Demandes d'achat"
      />

      {/* ── Dialogue de création ── */}
      <Dialog open={creating} onOpenChange={(o) => { if (!o) setCreating(false) }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nouvelle demande d'achat</DialogTitle>
            <DialogDescription>
              Décrivez le besoin et les articles ; la demande part en approbation à la soumission.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="da-objet">Objet</label>
              <Input
                id="da-objet" value={form.objet}
                onChange={(e) => setForm((f) => ({ ...f, objet: e.target.value }))}
                placeholder="Ex. Matériel de fixation pour le chantier Villa Anfa"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Chantier</label>
                <Select
                  value={form.chantier ? String(form.chantier) : ''}
                  onValueChange={(v) => setForm((f) => ({ ...f, chantier: v }))}
                >
                  <SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger>
                  <SelectContent>
                    {chantiers.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nom || c.reference || `Chantier ${c.id}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Priorité</label>
                <Select
                  value={form.priorite}
                  onValueChange={(v) => setForm((f) => ({ ...f, priorite: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORITES.map((p) => (
                      <SelectItem key={p} value={p}>{PRIORITE_LABEL[p]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="da-besoin">Besoin le</label>
                <Input
                  id="da-besoin" type="date" value={form.date_besoin}
                  onChange={(e) => setForm((f) => ({ ...f, date_besoin: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Articles</label>
                <IconButton type="button" label="Ajouter une ligne" onClick={addLigne}>
                  <Plus />
                </IconButton>
              </div>
              <div className="space-y-2">
                {form.lignes.map((l) => (
                  <div key={l._key} className="grid grid-cols-12 items-start gap-2">
                    <div className="col-span-12 sm:col-span-5">
                      <CatalogueAchatPicker
                        items={produits}
                        favoris={favoris}
                        value={l.produit}
                        onSearch={chercherCatalogue}
                        onChange={(v, article) => pickProduit(l._key, v, article)}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-3">
                      <Input
                        aria-label="Désignation"
                        placeholder="Désignation libre"
                        value={l.designation}
                        onChange={(e) => setLigne(l._key, { designation: e.target.value })}
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-1">
                      <Input
                        aria-label="Quantité" type="number" step="any" min="0"
                        placeholder="Qté" value={l.quantite}
                        onChange={(e) => setLigne(l._key, { quantite: e.target.value })}
                        aria-invalid={ligneErreur === l._key && champErreurs.quantite ? true : undefined}
                      />
                      {ligneErreur === l._key && champErreurs.quantite && (
                        <p role="alert" className="mt-1 text-xs text-destructive">{champErreurs.quantite}</p>)}
                    </div>
                    {voitPrixAchat && (
                      <div className="col-span-3 sm:col-span-2">
                        <Input
                          aria-label="Prix estimé" type="number" step="any" min="0"
                          placeholder="Prix est." value={l.prix_estime}
                          onChange={(e) => setLigne(l._key, { prix_estime: e.target.value })}
                        />
                      </div>
                    )}
                    <div className="col-span-12 flex justify-end sm:col-span-1">
                      <IconButton
                        type="button" label="Supprimer la ligne"
                        onClick={() => removeLigne(l._key)}
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Un article = un produit du catalogue OU une désignation libre. Le prix estimé est
                indicatif (interne).
              </p>
              {/* NTP2P23 — impact budgétaire AVANT la soumission. Lecture
                  seule : rien n'est engagé tant que « Soumettre » n'est pas
                  cliqué. Silencieux quand le contrôle budgétaire est inactif
                  ou qu'aucun budget n'est configuré. */}
              {creating && budgetSim?.controle_actif && (
                <div
                  data-testid="da-impact-budget"
                  role={budgetSim.suffisant ? undefined : 'alert'}
                  className={
                    budgetSim.suffisant
                      ? 'rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground'
                      : 'rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive'
                  }
                >
                  {/* ERR-STK-PRIX-ACHAT-3-ROUTES — sans `prix_achat_voir`, le
                      serveur ne sert que le verdict (aucun montant). */}
                  {!('restant' in budgetSim) ? (
                    budgetSim.suffisant
                      ? 'Budget du département suffisant pour cette demande.'
                      : 'Cette demande dépasse le budget restant du département. La soumission sera refusée sans dérogation approuvée.'
                  ) : budgetSim.suffisant ? (
                    <>
                      Budget du département : {formatMAD(budgetSim.restant)} restant —
                      il resterait {formatMAD(Number(budgetSim.restant) - montantForm)} après
                      cette demande.
                    </>
                  ) : (
                    <>
                      Cette demande ({formatMAD(montantForm)}) dépasse le budget
                      restant du département ({formatMAD(budgetSim.restant)}) de{' '}
                      {formatMAD(budgetSim.montant_manquant)}. La soumission sera
                      refusée sans dérogation approuvée.
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="da-note">Note</label>
              <Textarea
                id="da-note" rows={2} value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Précisions éventuelles…"
              />
            </div>

            <AlerteErreur error={formError} />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreating(false)} disabled={saving}>
              Annuler
            </Button>
            <Button variant="outline" onClick={() => submitCreate(false)} loading={saving}>
              Enregistrer en brouillon
            </Button>
            <Button onClick={() => submitCreate(true)} loading={saving}>
              <Send /> Créer et soumettre
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialogue de détail + cycle de vie ── */}
      <Dialog open={!!detail} onOpenChange={(o) => { if (!o) { setDetail(null); setRefusing(false) } }}>
        <DialogContent className="max-w-2xl">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {detail.reference}
                  <StatusPill
                    status={detail.statut} tone={STATUT_TONE[detail.statut]}
                    label={STATUT_LABEL[detail.statut] || detail.statut}
                  />
                </DialogTitle>
                <DialogDescription>{detail.objet}</DialogDescription>
              </DialogHeader>

              <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1 text-sm">
                <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                  <div>Priorité : <span className="text-foreground">{PRIORITE_LABEL[detail.priorite] || detail.priorite}</span></div>
                  <div>Besoin le : <span className="text-foreground">{detail.date_besoin ? formatDate(detail.date_besoin) : '—'}</span></div>
                  <div>Chantier : <span className="text-foreground">
                    {detail.chantier
                      ? <Link className="underline" to={`/chantiers?id=${detail.chantier}`}>{libelleChantier(chantiers.find((c) => c.id === detail.chantier))}</Link>
                      : '—'}
                  </span></div>
                  {voitPrixAchat && <div>Montant estimé : <span className="text-foreground">{detail.montant_estime == null ? '—' : formatMAD(detail.montant_estime)}</span></div>}
                </div>

                <TableauLignes enveloppe="overflow-x-auto" className="w-full text-sm"
                  tete={(
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-1.5 pr-2 font-medium">Article</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Qté</th>
                        <th className="py-1.5 pr-2 text-right font-medium">Prix est.</th>
                        <th className="py-1.5 text-right font-medium">Total est.</th>
                      </tr>
                    </thead>
                  )}>
                  {(detail.lignes || []).map((l) => (
                    <tr key={l.id} className="border-b border-border/60">
                      <td className="py-1.5 pr-2">{l.designation || l.produit_nom || '—'}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{l.quantite}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{l.prix_estime == null ? '—' : formatMAD(l.prix_estime)}</td>
                      <td className="py-1.5 text-right tabular-nums">{l.total_estime == null ? '—' : formatMAD(l.total_estime)}</td>
                    </tr>
                  ))}
                  {(!detail.lignes || detail.lignes.length === 0) && (
                    <tr><td colSpan={4} className="py-2 text-muted-foreground">Aucun article.</td></tr>
                  )}
                </TableauLignes>

                {detail.note && (
                  <div className="rounded-lg bg-muted/40 p-2 text-muted-foreground">{detail.note}</div>
                )}
                {detail.statut === 'refusee' && detail.motif_refus && (
                  <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-destructive">
                    Motif du refus : {detail.motif_refus}
                  </div>
                )}

                {etapes && etapes.length > 0 && (
                  <div className="space-y-1.5" aria-label="Plan d'approbation">
                    <p className="font-medium">Plan d&apos;approbation</p>
                    {etapes.map((e) => (
                      <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                        <span>
                          Niveau {e.niveau} — {e.statut_display || e.statut}
                          {e.approbateur_nom ? ` (${e.approbateur_nom})` : ''}
                        </span>
                        {e.statut === 'en_attente' && peutApprouver && ( // ADRG133 — approuver_etape/rejeter_etape : PeutApprouverDemandeAchat
                          <span className="flex gap-1">
                            {ecritureOuverte(droits, 'rejeter_etape') && (
                              <Button size="sm" variant="outline" disabled={acting}
                                      onClick={() => decideEtape(e, false)}>Rejeter</Button>)}
                            {ecritureOuverte(droits, 'approuver_etape') && (
                              <Button size="sm" disabled={acting}
                                      onClick={() => decideEtape(e, true)}>Approuver l&apos;étape</Button>)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {(bcfCree || detail.bon_commande) && (
                  <div role="status" className="rounded-lg border border-success/30 bg-success/10 p-2">
                    Bon de commande :{' '}
                    <Link className="font-medium underline"
                          to="/stock/bons-commande-fournisseur"
                          state={{ ouvrirBcfId: bcfCree?.id ?? detail.bon_commande }}>
                      {bcfCree?.reference ?? `BCF #${detail.bon_commande}`}
                    </Link>
                  </div>
                )}

                {refusing && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium" htmlFor="da-motif">Motif du refus (optionnel)</label>
                    <Textarea
                      id="da-motif" rows={2} value={motifRefus}
                      onChange={(e) => setMotifRefus(e.target.value)}
                      placeholder="Ex. hors budget, fournisseur à revoir…"
                    />
                  </div>
                )}
              </div>

              <PiedDemande
                demande={detail} droits={droits} acting={acting} refusing={refusing}
                peutApprouver={peutApprouver} peutCommander={isManager && peutCommander}
                soumettre={soumettre} approuver={approuver} genererBcf={genererBcf}
                ouvrirRefus={() => setRefusing(true)} confirmerRefus={confirmRefus}
                annulerRefus={() => { setRefusing(false); setMotifRefus('') }}
                fermer={() => setDetail(null)}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
