import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Plus, Check,
  Copy, X, AlertTriangle,
} from 'lucide-react'
import {
  // parametres-requete: page, page_size, q, statut_effectif, actifs, auteurs, avec_exemple
  fetchDevis,
  rafraichirDevis,
  convertirDevisEnBC,
  devisInsere,
} from '../../features/ventes/store/ventesSlice'
import ventesApi, { acceptationDejaFaite } from '../../api/ventesApi'
import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  Button, Card, EmptyState, Spinner,
  Skeleton,
  RadioGroup, RadioGroupItem, Checkbox, Label, Input, toast,
  Select, SelectTrigger, SelectContent, SelectItem, SelectValue,
  Textarea,
} from '../../ui'
import { PageListeChargement } from './ElementsListeVentes'
// VX236 — `?equipe=<id>` (lien depuis MesEquipesCard) filtre la liste sur les
// membres de cette équipe — filtre client-side, aucun endpoint nouveau.
import { useEquipeMembreIds } from '../../hooks/useEquipeMembreIds'
import { useServerSavedViews } from '../../features/uxviews/useServerSavedViews'
import { useDelayedLoading } from '../../hooks/useDelayedLoading'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import { useHasPermission, useCanValiderVente, useIsAdminOrResponsable, useEstDirecteur } from '../../hooks/useHasPermission'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import useRepere from '../../features/onboarding/priseEnMain/useRepere'
// VX248 — raccourci d'ACTION sur le devis focalisé (le deep-link ?devis=,
// même « record focalisé » que la surbrillance de ligne existante).
import { useFocusedRecordShortcuts } from '../../providers/focusedRecordShortcuts'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import FacturerVenteDialog from '../../features/ventes/vente/FacturerVenteDialog'
import { conflitDevis } from '../../features/ventes/reviserDevis'
// La fête « affaire signée » est rendue par l'hôte global (ShellGlobal).
import { annoncerAffaireSignee, effacerAffaireSignee } from '../../ui/dealSignedBus'
import { DataTable } from '../../ui/datatable'
import { StateBlock } from '../../components/StateBlock'
// APX14 — aperçu PDF INLINE (panneau latéral) : plus d'onglet à quitter.
import PdfPreviewSheet from '../../features/ventes/PdfPreviewSheet'
// APX15 — le VRAI board Ventes : les devis par statut DOCUMENT (règle #4).
import DevisKanbanBoard from './DevisKanbanBoard'
// APX17 — confirmation maison (VX19/L152), jamais une popup du système.
import { useConfirmDialog } from '../../ui/confirm'
import {
  peutEditerDevis, chantierEnCours,
} from '../../features/ventes/devisStatuts'
// SPL203 — la ligne de la liste vit dans son propre fichier (move only).
import DevisRow from './devisList/DevisRow.jsx'
import { STATUT_DISPLAY, DL_ECRAN } from './devisList/devisListConstants.js'
// SPL204 — flux PDF et son dialogue (move only).
import { useDevisPdf } from './devisList/useDevisPdf.js'
import DevisPdfDialog from './devisList/DevisPdfDialog.jsx'
import { corpsRefus, frenchError, useDevisListSynthese } from './devisList/devisListHelpers.js'
// SPL205 — parcours d'envoi et ses dialogues (move only).
import { useDevisEnvoi } from './devisList/useDevisEnvoi.js'
import EnvoiDialogs from './devisList/EnvoiDialogs.jsx'
// SPL206 — en-tête de page (titre, synthèse KPI, filtres, barre de lot).
import DevisListChrome, { DevisPageHeader } from './devisList/DevisListChrome.jsx'
// CIQ324 — identité d'entreprise facultative à l'acceptation d'un C&I.
import IdentiteEntrepriseFields from '../../features/ventes/quote/IdentiteEntrepriseFields'
import {
  estDevisCi, corpsAcceptation, raisonSocialeConnue, ENTREPRISE_VIDE,
} from '../../features/ventes/quote/acceptationEntreprise'
import { todayLocalIso } from '../../lib/dateLocale.js'
import ListeTableSkeleton from './ListeTableSkeleton'

// J141 — Squelette de la liste : reprend les 8 colonnes du vrai tableau pour que
// la mise en page ne saute pas à l'arrivée des données. Affiché dans la même
// carte que le tableau réel, en gardant l'en-tête de page visible.
const DEVISTABLESKELETON_ENTETES = [['Référence'], ['Client'], ['Créé le'], ['Validité'], ['Total TTC', 'ta-right'], ['Statut'], ['Actions']]

function DevisTableSkeleton() {
  return <ListeTableSkeleton largeurSelection="w-8" entetes={DEVISTABLESKELETON_ENTETES} />
}

// ── ARC49 — Colonnes du frame `ui/datatable` en mode « ligne custom ».
// L'écran rend chaque ligne via `renderRow` (<DevisRow>), donc ces définitions
// ne servent qu'à décrire la grille au moteur (identité de colonnes) : aucun
// `cell` n'est utilisé, le tri/filtre/pagination sont désactivés (seams manuels).
// Le rendu réel (cellules, boutons, panneaux) reste 100 % dans <DevisRow>.
// T4-X4-005 — l'écran demande UNE page de devis à la fois au serveur (forme
// légère), jamais plus tous les devis par pages de 200.
const TAILLE_PAGE_DEVIS = 25

const DEVIS_DT_COLUMNS = [
  { id: 'reference', header: 'Référence', sortable: false, hideable: false, reorderable: false },
  { id: 'client', header: 'Client', sortable: false, hideable: false, reorderable: false },
  { id: 'date_creation', header: 'Créé le', sortable: false, hideable: false, reorderable: false },
  { id: 'date_validite', header: 'Validité', sortable: false, hideable: false, reorderable: false },
  { id: 'total_ttc', header: 'Total TTC', align: 'right', sortable: false, hideable: false, reorderable: false },
  { id: 'statut', header: 'Statut', sortable: false, hideable: false, reorderable: false },
  { id: 'actions', header: 'Actions', sortable: false, hideable: false, reorderable: false },
]

// VX141 — piste `<DocumentStageTrack>` : couche STATUTS DOCUMENT (règle #4)
// uniquement — brouillon/envoyé/accepté puis BC/facturé/chantier. Jamais les
// stages STAGES.py du funnel CRM (règle #2) : aucune clé de stage n'est
// importée ici, les deux couches ne se mélangent jamais.
// APX13 — la piste est désormais partagée avec FactureList et la liste des
// bons de commande (`features/ventes/documentChain.js`) : UNE définition.

// ADRG19 — un geste de la liste n'est offert qu'avec le code que sa route
// exige (palier admin : rôles porteurs de tous les codes ; compte hérité sans
// rôle fin : son palier, comme `HasPermissionOrLegacy`).
function useDroitVentes(code) {
  const droit = useHasPermission(code)
  const { role, role_nom: roleNom, permissions } = useSelector(s => s.auth)
  return droit || role === 'admin'
    || (role === 'responsable' && !roleNom && !(permissions || []).length)
}

/* ECRAN DEVIS (fondateur 15/12/2026) — `ficheId` : la FICHE d'un devis (`/ventes/devis/:id`,
   `features/ventes/FicheDevisParId.jsx`) rend CE composant restreint à UN devis : la ligne et SES actions
   (mêmes gestes, mêmes gardes de rôle, mêmes dialogues, même aperçu PDF `/proposal`), sans en-tête de page,
   filtres, pagination ni relecture de la liste. Le devis est posé dans le store par la fiche (un seul appel de
   détail). Sans `ficheId`, la liste est strictement inchangée. */
export default function DevisList({ ficheId = null } = {}) {
  const fiche = ficheId != null
  // VX82 — titre d'onglet dédié (chrome navigateur vivant).
  useDocumentTitle('Devis')
  const repere = useRepere()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  // APX17 — confirmations maison (VX19/L152) : plus une seule popup du système.
  const { confirm, confirmDelete } = useConfirmDialog()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    devis, loading, error, devisCount, devisSynthese, devisSyntheseEchec,
    devisSyntheseChargement,
  } = useSelector(s => s.ventes)
  const role = useSelector(s => s.auth.role)
  const canDelete = role === 'admin'  // règle existante : destroy = admin
  // Passe-outre du directeur (03/12/2026) — le Directeur se voit offrir
  // « Supprimer » à tout statut ; le serveur décide (refus marqué, dialogue
  // commun « Passer outre », ou 409 qui liste ce qui dépend du devis).
  const estDirecteur = useEstDirecteur()
  // QG10 / ADRG11 (D-ADRG-5) — MODIFIER le pourcentage des variantes exige
  // `parametres_modifier` (le backend variante-config renvoie 403 sinon).
  // Les autres rôles voient la valeur par défaut en lecture seule.
  const canEditVariantePct = useHasPermission('parametres_modifier')
  const accesVariantePct = useAccesMontant()
  // VX199 — accepter/refuser un devis exige la permission ERP fine
  // `ventes_valider` (garde backend HasPermissionOrLegacy) : on cache
  // l'affordance pour les rôles « lecture + une écriture » (ex. Commercial)
  // qui recevraient sinon 403 sur l'appel direct.
  const canValiderVente = useCanValiderVente()
  const peutExporter = useDroitVentes('ventes_export')
  const peutCreer = useDroitVentes('ventes_creer')
  const peutModifier = useDroitVentes('ventes_modifier')
  const peutPdf = useDroitVentes('ventes_pdf')
  // PUB53 — badge « Vient de la pub » (lien retour vers /publicite/ad/:id) sur
  // une ligne dont le lead lié est un lead Meta : gaté aux mêmes rôles que le
  // module Publicité (responsable/admin — module.config.jsx).
  const canSeePublicite = useIsAdminOrResponsable()
  // ANALYT1 (audit item 64) — « Lecture par le client » (visites distinctes
  // par section + alerte de friction) n'est chargée QUE pour ce rôle — même
  // périmètre que la garde serveur (IsResponsableOrAdmin sur
  // `lecture-client/`) : un rôle sans ce droit ne déclenche même pas l'appel.
  const canSeeLectureClient = useIsAdminOrResponsable()
  // J141 — chargement différé anti-scintillement : spinner discret puis squelette.
  const { showSpinner, showSkeleton } = useDelayedLoading(loading)

  const [convertingId, setConvertingId] = useState(null)
  // VNT79 — sous-ligne « Vente » ouverte par la puce de résumé (une à la fois).
  const [panneauVenteOpenId, setPanneauVenteOpenId] = useState(null)
  const [statutActionId, setStatutActionId] = useState(null) // envoi/refus en cours
  // APX15(b) — mode d'affichage de la liste : tableau ou board par statut
  // DOCUMENT. Parité exacte avec la bascule Liste/Kanban des factures.
  const [viewMode, setViewMode] = useState('liste')
  // Panneau « historique des versions » : id du devis dont la chaîne est ouverte.
  // QG10 — deep-link ?variantes=<id> ouvre directement la comparaison au montage.
  const [versionsOpenId, setVersionsOpenId] = useState(() => {
    const v = searchParams.get('variantes')
    return v ? Number(v) : null
  })

  /* ── WIR225 — Le panneau de comparaison est alimenté par le SERVEUR ───────
     `GET /ventes/devis/<id>/variantes/` (QJ15) renvoie le groupe COMPLET de
     variantes (même `version_parent`, actives) — il n'avait aucun appelant.
     Le panneau se contentait de `versionChain`, une chaîne reconstruite
     LOCALEMENT à partir des devis DÉJÀ CHARGÉS dans la liste : une variante
     hors page (pagination, filtre de statut, recherche) en disparaissait
     purement et simplement, et la promesse de comparaison n'était pas tenue.
     On interroge donc le serveur, seul à connaître le groupe entier. */
  const [variantesEtat, setVariantesEtat] = useState({
    id: null, rows: [], loading: false, error: false,
  })
  const variantesRef = useRef(null)

  const chargerVariantes = (id) => {
    variantesRef.current = id
    if (id == null) {
      setVariantesEtat({ id: null, rows: [], loading: false, error: false })
      return
    }
    setVariantesEtat({ id, rows: [], loading: true, error: false })
    ventesApi.getVariantes(id)
      .then((r) => {
        if (variantesRef.current !== id) return
        const rows = Array.isArray(r.data) ? r.data : (r.data?.results ?? [])
        setVariantesEtat({ id, rows, loading: false, error: false })
      })
      .catch(() => {
        if (variantesRef.current !== id) return
        setVariantesEtat({ id, rows: [], loading: false, error: true })
      })
  }

  // Bascule du panneau : un seul chemin, partagé par le bouton de ligne, le
  // deep-link `?variantes=` et les deux créations (variantes / gamme).
  const basculerVersions = (id) => {
    const cible = versionsOpenId === id ? null : id
    setVersionsOpenId(cible)
    chargerVariantes(cible)
  }

  // Deep-link `?variantes=<id>` : charger le groupe au MONTAGE (l'état initial
  // ci-dessus pose déjà l'id ; il ne déclenche aucun chargement à lui seul).
  useEffect(() => {
    if (versionsOpenId == null) return undefined
    // Déféré d'un tick : un `setState` SYNCHRONE dans un effet déclenche des
    // rendus en cascade (react-hooks/set-state-in-effect). Le timer est
    // annulé au démontage — aucun chargement orphelin.
    const tick = setTimeout(() => chargerVariantes(versionsOpenId), 0)
    return () => clearTimeout(tick)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement du lien profond ?variantes= au montage uniquement (D-ENF22)
  }, [])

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

  // ── QG11/QG12 — Panneau « Voir le design 3D » : id du devis dont le plan de
  //    toiture (roof_layout) est ouvert en lecture seule dans le détail.
  //    Deep-link ?design3d=<id> l'ouvre directement au montage. ──
  const [roofOpenId, setRoofOpenId] = useState(() => {
    const r = searchParams.get('design3d')
    return r ? Number(r) : null
  })

  // VX97 — Panneau « Historique » (journal des changements DevisActivity : qui a
  // fait quoi / ancien→nouveau) — distinct de la chaîne de VERSIONS ci-dessus.
  // `prix_achat` n'apparaît jamais (le journal ne le porte pas).
  //
  // WIR274 — le commentaire annonçait une migration vers `ChatterTimeline`
  // « quand il atterrira » : il a atterri (VX23, `components/ChatterTimeline`),
  // et cette note était donc périmée. La migration n'est PAS faite ici, et
  // volontairement : ce composant attend la forme `crm.LeadActivity` (avec
  // `kind`), que `DevisActivity` ne porte pas — le brancher tel quel rendrait
  // TOUTE entrée comme une note manuelle. Le rendu ci-dessous distingue déjà
  // note et changement de champ. Ce qui manquait vraiment, c'est le
  // COMPOSEUR : `noterDevis` n'était appelé que par l'auto-note de relance
  // WhatsApp (VX222) — personne ne pouvait écrire une note à la main.
  const [histoOpenId, setHistoOpenId] = useState(null)
  const [histoCache, setHistoCache] = useState({})   // id → entrées
  const [histoLoadingId, setHistoLoadingId] = useState(null)

  // Recharge le fil DEPUIS LE SERVEUR (jamais un ajout optimiste local : la
  // note doit être vue telle que le serveur l'a enregistrée, horodatage et
  // auteur compris).
  const rechargerHistorique = (id) => {
    setHistoLoadingId(id)
    return ventesApi.historiqueDevis(id)
      .then(res => setHistoCache(c => ({ ...c, [id]: res.data || [] })))
      .catch(() => setHistoCache(c => ({ ...c, [id]: c[id] ?? [] })))
      .finally(() => setHistoLoadingId(l => (l === id ? null : l)))
  }

  const toggleHistorique = (id) => {
    if (histoOpenId === id) { setHistoOpenId(null); return }
    setHistoOpenId(id)
    if (histoCache[id] === undefined) rechargerHistorique(id)
  }

  // WIR274 — composeur de note manuelle. Réservé au palier responsable/admin,
  // comme la garde serveur de l'action `noter`.
  const peutNoter = ['admin', 'responsable'].includes(role)
  const [noteBrouillon, setNoteBrouillon] = useState({}) // id → texte
  const [noteBusyId, setNoteBusyId] = useState(null)
  const ecrireNote = (id, texte) =>
    setNoteBrouillon(b => ({ ...b, [id]: texte }))
  const publierNote = async (id) => {
    const texte = (noteBrouillon[id] || '').trim()
    if (!texte) return
    setNoteBusyId(id)
    try {
      await ventesApi.noterDevis(id, texte)
      setNoteBrouillon(b => ({ ...b, [id]: '' }))
      await rechargerHistorique(id)
    } catch (err) {
      toast.error(frenchError(err, "La note n'a pas pu être ajoutée."))
    } finally {
      setNoteBusyId(null)
    }
  }

  // ANALYT1 — panneau « Lecture par le client » : id → {sections, friction}
  // (voir DevisSuiviPartagePanel). N'est chargé QUE pour un rôle responsable/
  // admin (canSeeLectureClient) — un rôle sans ce droit n'émet même pas
  // l'appel (qui recevrait de toute façon 403 côté serveur). Même patron
  // repliable que l'historique.
  const [suiviOpenId, setSuiviOpenId] = useState(null)
  const [lectureClientCache, setLectureClientCache] = useState({})
  const toggleSuiviPartage = (id) => {
    if (suiviOpenId === id) { setSuiviOpenId(null); return }
    setSuiviOpenId(id)
    if (canSeeLectureClient && lectureClientCache[id] === undefined) {
      ventesApi.getLectureClientDevis(id)
        .then(res => setLectureClientCache(c => ({ ...c, [id]: res.data || null })))
        .catch(() => setLectureClientCache(c => ({ ...c, [id]: null })))
    }
  }

  // PV43 — Panneau « Conception électrique » : id du devis dont l'étude
  // électrique (chaînes/conformité/schéma/surcharges) est ouverte. Le
  // composant `<ConceptionElectrique>` gère lui-même son chargement/cache —
  // ce state ne fait QUE basculer sa visibilité (même patron que roofOpenId).
  const [conceptionOpenId, setConceptionOpenId] = useState(null)

  // PV76 — Carte « Étude bancable » : id du devis dont la carte
  // P50/P90/PR/cascade/payback/VAN/TRI est ouverte. `<EtudeBancable>` lit
  // `d.etude_params.simulation` directement (déjà porté par la ligne, comme
  // `roof_layout`) — aucun cache séparé nécessaire ici.
  const [etudeOpenId, setEtudeOpenId] = useState(null)

  // ── Filtre statut + recherche (référence / client) ──
  // QX12 — deep-link ?statut=<key> pré-règle le filtre au montage (liens de
  // notification / Dashboard). Une valeur inconnue retombe sur « tous ».
  const [statutFilter, setStatutFilter] = useState(() => {
    const s = searchParams.get('statut')
    return s && (s === 'tous' || STATUT_DISPLAY[s]) ? s : 'tous'
  })
  // VX250 — deep-link ?q=<texte> pré-règle la recherche (référence/client) au
  // montage — même convention que ?statut= ci-dessus. Jusqu'ici posé par
  // LIST_ROUTE.devis (entityRoutes.js, « voir tout » de GlobalSearch/⌘K) et
  // RelationCounters (fiches 360°) sans jamais être lu : le lien n'atterrissait
  // que sur la liste NUE. Le filtre `query` existant fait déjà exactement
  // référence/client (ligne ci-dessous) — aucune nouvelle logique de filtre.
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  // QX12 — deep-link ?devis=<pk> ouvre/surligne ce devis précis au montage
  // (notifications « Devis accepté »/« Devis expiré » qui pointaient vers une
  // route inexistante /devis/{pk} — le producteur redirige maintenant ici).
  const [highlightId, setHighlightId] = useState(() => {
    const v = searchParams.get('devis')
    return v ? Number(v) : null
  })
  // VNT80 — un refus qui NOMME un autre devis (`version_remplacee.successeur`,
  // `vente_active_existante.vente_active`) s'affiche sous la ligne refusée avec
  // « Ouvrir <réf> » ⇒ `?devis=<id>` (même surlignage/défilement que QX12).
  const [conflitLigne, setConflitLigne] = useState(null) // {devisId, conflit, successeur}
  const signalerConflit = (d, err) => {
    const c = conflitDevis(err?.response?.data)
    if (!c) return false
    setConflitLigne({ devisId: d.id, conflit: c.conflit, successeur: c.successeur })
    return true
  }
  const ouvrirDevis = (id) => {
    setConflitLigne(null)
    // En mode fiche, la page ne garde que SON devis : `?devis=` n'y montrerait rien. On ouvre la fiche de l'autre.
    if (fiche) { navigate(`/ventes/devis/${id}`); return }
    setHighlightId(id)
    setSearchParams({ devis: String(id) }, { replace: true })
  }
  // U7 — masque par défaut les révisions remplacées (is_active=False) pour
  // qu'un devis révisé n'apparaisse plus comme un doublon « vivant ». Un
  // bouton « voir les versions remplacées » les réaffiche, toujours badgées
  // « Remplacé » + lien vers la version courante.
  const [showSuperseded, setShowSuperseded] = useState(false)

  // VX236 — `?equipe=<id>` (lien depuis MesEquipesCard) : filtre additif sur
  // les membres de l'équipe (commercial créateur du devis).
  const equipeId = searchParams.get('equipe')
  const equipeMembreIds = useEquipeMembreIds(equipeId)

  /* T4-X4-005 — PAGINATION SERVEUR. Sur les données de la production, l'écran
     chargeait TOUS les devis (pages de 200, ≈ 48 Mo pour 590 devis) et ne
     s'ouvrait jamais. Il demande désormais UNE page légère ; recherche,
     statut, versions remplacées et équipe partent en paramètres de requête
     (le filtre local ci-dessous ne fait plus que reconfirmer la page servie).
     La recherche part 300 ms après la dernière frappe. Changer un filtre
     revient à la page 1 (la page retenue est attachée à SES filtres). */
  const [qServeur, setQServeur] = useState(() => (searchParams.get('q') ?? '').trim())
  useEffect(() => {
    const t = setTimeout(() => setQServeur(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])
  const auteurs = equipeId && equipeMembreIds ? ([...equipeMembreIds].join(',') || '0') : ''
  const cleFiltres = JSON.stringify([qServeur, statutFilter, showSuperseded, auteurs])
  const [pageEtat, setPageEtat] = useState({ cle: cleFiltres, page: 1 })
  const page = pageEtat.cle === cleFiltres ? pageEtat.page : 1
  const allerPage = (n) => setPageEtat({ cle: cleFiltres, page: n })
  const requete = useMemo(() => {
    const r = { page, page_size: TAILLE_PAGE_DEVIS, avec_exemple: 1 }
    if (qServeur) r.q = qServeur
    if (statutFilter !== 'tous') r.statut_effectif = statutFilter
    if (!showSuperseded) r.actifs = 1
    if (auteurs) r.auteurs = auteurs
    return r
  }, [page, qServeur, statutFilter, showSuperseded, auteurs])
  // Relit la page affichée (et la synthèse de l'en-tête) après un geste.
  const relire = () => dispatch(fiche ? rafraichirDevis(ficheId) : fetchDevis(requete))
  const nbPages = devisCount ? Math.max(1, Math.ceil(devisCount / TAILLE_PAGE_DEVIS)) : 1
  // Une page déjà servie : jamais le squelette pleine page (le champ de
  // recherche resterait démonté pendant la frappe).
  const pageDejaServie = devisCount != null
  // WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11 :
  // vues EQUIPE désormais visibles par l'équipe, cf. ViewsManagerPopover).
  // En mode fiche, ni le sélecteur de vues ni « enregistrer la vue » n'existent : `null` (garde `!ecran` du crochet)
  // n'envoie aucune requête de vues à l'ouverture d'un devis.
  const { createView: createDevisView } = useServerSavedViews(fiche ? null : DL_ECRAN)
  const saveCurrentDevisView = () => {
    const name = window.prompt('Nom de la vue enregistrée :')
    const trimmed = (name || '').trim()
    if (!trimmed) return
    createDevisView({
      nom: trimmed, configuration: { statutFilter, query }, visibilite: 'PERSONNELLE',
    }).catch(() => toast.error('Enregistrement de la vue impossible.'))
  }
  const applyDevisView = (configuration) => {
    if (configuration?.statutFilter !== undefined) setStatutFilter(configuration.statutFilter)
    if (configuration?.query !== undefined) setQuery(configuration.query)
  }

  // ── Sélection multiple pour génération PDF par lot ──
  const [selectedIds, setSelectedIds] = useState([]) // ids cochés
  // SPL204 — flux PDF (format, génération + sondage WIR217, aperçu, partage).
  // ACAL345 — gardé en OBJET (`pdf`) : il est passé tel quel au sac de ligne
  // (rowCtx) et à <DevisPdfDialog>, au lieu de recopier sa liste de retour.
  const pdf = useDevisPdf({ dispatch, devis, selectedIds, setSelectedIds })
  const {
    previewDevis, setPreviewDevis, openBatchPdfModal, fetchDevisPreviewBlob,
  } = pdf

  // ── Modale d'acceptation inline (nom / date / option) ──
  const [acceptTarget, setAcceptTarget] = useState(null) // devis en cours d'acceptation
  const [acceptNom, setAcceptNom] = useState('')
  const [acceptDate, setAcceptDate] = useState('')
  const [acceptOption, setAcceptOption] = useState('')
  const [acceptEntreprise, setAcceptEntreprise] = useState(ENTREPRISE_VIDE)
  const [acceptBusy, setAcceptBusy] = useState(false)
  // ADEV15 — refus 403 serveur (avertissement de vente bloquant / blocage
  // crédit) : { nature: 'sale_warning'|'credit_hold', detail } ; le serveur
  // reste juge (ADEV14), le bouton « Passer outre » n'est qu'une commodité
  // pour Administrateur / Responsable.
  const [acceptBlocage, setAcceptBlocage] = useState(null)
  // AERR5 — refus 400 : erreur sous le champ nommé (`champ`), saisie conservée.
  const acceptErreurs = useServerFieldErrors()

  // VX248 — « a » génère le PDF du devis FOCALISÉ (le deep-link ?devis=<pk>
  // déjà surligné/scrollé — même record que highlightId ci-dessus, jamais un
  // second concept de « devis actif »). Absent hors deep-link (liste nue) :
  // aucun devis n'est « focalisé » sans lien profond.
  const highlightedDevis = highlightId ? devis.find(d => d.id === highlightId) : null
  // AERR14 — `scopeRef` : « a » se tait quand une boîte est posée par-dessus.
  const pageRef = useRef(null)
  useFocusedRecordShortcuts(
    'devisDetail',
    { a: () => ouvrirPdf(highlightedDevis) },
    !!highlightedDevis,
    { scopeRef: pageRef },
  )

  /* T4-U1-014 / MAJEUR1j — l'option que le DOCUMENT du devis recommande, servie (`option_recommandee`), que le vendeur
     l'ait choisie ou non ; `null` quand le devis n'en porte pas : le client choisit, rien n'est coché d'avance. */
  const optionRecommandee = (d) => ({ 'Sans batterie': 'sans_batterie', 'Avec batterie': 'avec_batterie' })[
    d?.option_recommandee ?? d?.etude_resume?.recommended_option ?? d?.etude_params?.recommended_option] ?? null
  const openAcceptModal = (d) => {
    setAcceptTarget(d)
    setAcceptNom('')
    setAcceptDate(todayLocalIso())
    // T4-U1-014 — jamais « Sans batterie » d'office : seule l'option que le DEVIS recommande est présélectionnée.
    setAcceptOption(optionRecommandee(d) ?? '')
    setAcceptEntreprise({ ...ENTREPRISE_VIDE, raison_sociale: raisonSocialeConnue(d) })
    setAcceptBusy(false)
    setAcceptBlocage(null)
    acceptErreurs.clearAll()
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
      setVersionsOpenId(d.id)
      chargerVariantes(d.id)
      setSearchParams({ variantes: String(d.id) }, { replace: true })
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
      setVersionsOpenId(d.id)
      chargerVariantes(d.id)
      setSearchParams({ variantes: String(d.id) }, { replace: true })
    } catch (err) {
      toast.error(frenchError(err, 'Création de la gamme impossible.'))
    } finally {
      setGammeBusy(false)
    }
  }

  // VX55 — annule la requête en vol au démontage : sans ça, une réponse tardive
  // (3G qui cale) peut écraser l'état d'un AUTRE écran après navigation.
  // T4-X4-005 — et à chaque changement de page / filtre (une page à la fois).
  useEffect(() => {
    if (fiche) return undefined // la fiche lit UN devis (détail), jamais la page de liste
    const thunk = dispatch(fetchDevis(requete))
    return () => thunk?.abort?.()
  }, [dispatch, requete, fiche])

  /* T4-X4-005 — un geste qui lit le devis COMPLET (aperçu des lignes du
     dialogue PDF, plan de toiture, étude bancable) relit d'abord la ligne
     LÉGÈRE de la liste (`detail_partiel`) : `GET devis/<id>/`, qui remplace la
     ligne dans la page. Une ligne déjà complète part telle quelle. */
  const avecDetail = async (d) => {
    if (d?.detail_partiel !== true) return d
    const res = await dispatch(rafraichirDevis(d.id))
    const complet = res?.payload
    if (complet && complet.id === d.id) return complet
    toast.error(`Le devis ${d.reference} n’a pas pu être lu — réessayez.`)
    return null
  }
  const ouvrirPdf = async (d) => {
    const complet = await avecDetail(d)
    if (complet) pdf.openPdfModal(complet)
  }
  // Plan de toiture / étude bancable ouverts (clic ou lien profond
  // `?design3d=`) sur une ligne légère : relecture du devis complet.
  const detailDemandeRef = useRef(new Set())
  useEffect(() => {
    for (const id of [roofOpenId, etudeOpenId]) {
      const ligne = id != null ? devis.find(x => x.id === id) : null
      if (ligne?.detail_partiel === true && !detailDemandeRef.current.has(id)) {
        detailDemandeRef.current.add(id)
        // Un échec referme le panneau et le dit (jamais une relance en boucle).
        dispatch(rafraichirDevis(id)).then((r) => {
          detailDemandeRef.current.delete(id)
          if (r?.payload) return
          if (roofOpenId === id) setRoofOpenId(null)
          if (etudeOpenId === id) setEtudeOpenId(null)
          toast.error('Ce devis n’a pas pu être lu — rouvrez le panneau pour réessayer.')
        })
      }
    }
  }, [roofOpenId, etudeOpenId, devis, dispatch])

  // T4-X4-005 — lien profond `?devis=<id>` vers un devis absent de la page
  // servie : il est lu et posé en tête ; seul un devis que le serveur ne rend
  // pas est dit « introuvable ».
  const [introuvableId, setIntrouvableId] = useState(null)
  const rechercheLienRef = useRef(null)
  useEffect(() => {
    if (!highlightId || loading || !pageDejaServie) return
    if (devis.some(d => d.id === highlightId) || rechercheLienRef.current === highlightId) return
    rechercheLienRef.current = highlightId
    ventesApi.getDevisById(highlightId)
      .then((r) => {
        if (r?.data?.id === highlightId) dispatch(devisInsere(r.data))
        else setIntrouvableId(highlightId)
      })
      .catch(() => setIntrouvableId(highlightId))
  }, [highlightId, loading, pageDejaServie, devis, dispatch])

  // QX12 — une fois les devis chargés, fait défiler jusqu'à la ligne ciblée par
  // ?devis=<pk> et efface le paramètre après un court délai (la surbrillance
  // CSS reste tant que highlightId est posé ; on ne la clignote pas plus).
  useEffect(() => {
    if (!highlightId || loading) return
    const row = document.getElementById(`devis-row-${highlightId}`)
    if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlightId, loading, devis])

  // Création ET édition passent par la page générateur solaire (QJR540 :
  // l'ancien modal d'édition est supprimé, ses blocs vivent dans l'Édition
  // complète).
  const openNew  = () => navigate('/ventes/devis/nouveau')
  const openEdit = (d) => {
    // QJR532 — un devis figé (accepté, remplacé) dit POURQUOI au lieu de
    // sortir en silence ; un envoyé s'ouvre (D-QJR5-1).
    if (!peutEditerDevis(d, { estDirecteur })) {
      toast.error(d.raison_non_modifiable
        || 'Ce devis ne peut plus être modifié — révisez-le pour créer une nouvelle version.')
      return
    }
    // VX216(a) — garde défensive : un devis normalement brouillon ne porte
    // pas encore de chantier, mais si un lien existe malgré tout (ex. flux
    // hérité), le vendeur est prévenu avant d'éditer une composition gelée.
    if (chantierEnCours(d.chantier)) {
      toast.warning(
        `Le chantier ${d.chantier.reference} lié à ${d.reference} est en cours — sa nomenclature est gelée.`,
      )
    }
    navigate(`/ventes/devis/nouveau?edit=${d.id}`)
  }

  const [deletingId, setDeletingId] = useState(null)
  // APX17 — la confirmation de suppression passe par le dialogue maison
  // (AlertDialog Radix), plus par la popup du système. Elle vit ICI plutôt
  // que dans la ligne : une seule définition, un seul libellé.
  const handleDelete = async (d) => {
    // Directeur, hors brouillon : le dialogue commun du passe-outre (axios) pose la seule question.
    const ok = (estDirecteur && d.statut !== 'brouillon') || await confirmDelete({
      title: `Supprimer le devis ${d.reference} ?`,
      description: 'Cette action est définitive et irréversible.',
    })
    if (!ok) return
    setDeletingId(d.id)
    try {
      await ventesApi.deleteDevis(d.id)
      toast.success(`Devis ${d.reference} supprimé.`)
      // Fiche : le devis n'existe plus, retour à la liste (pas de relecture d'un devis supprimé).
      if (fiche) navigate('/ventes/devis', { replace: true })
      else relire()
    } catch (err) {
      // AERR22 — le pont axios toaste déjà le refus (sauf 404) : un seul toast.
      if (err?.response?.status === 404) toast.error(frenchError(err, 'Suppression impossible.'))
    } finally {
      setDeletingId(null)
    }
  }

  // SPL205 — parcours d'envoi (email, liens, WhatsApp + relance, EZ3, supérieur).
  // ACAL345 — gardé en OBJET (`envoi`), passé tel quel à rowCtx et <EnvoiDialogs>.
  const envoi = useDevisEnvoi({
    dispatch, setPreviewDevis, setStatutActionId,
    highlightId, highlightedDevis, loading, searchParams, setSearchParams,
  })

  // WR1/QX26 — Refuser un devis envoyé : passe par l'action dédiée `refuser`
  // (motif/date/chatter + événement devis_refused qui clôt le lead), plus
  // JAMAIS un PATCH statut direct qui contournait ce chemin (funnel intact).
  // QX26 — le motif n'est plus un window.prompt optionnel (perdu, illisible en
  // reporting) : une modale OBLIGATOIRE impose un motif de la taxonomie
  // MotifPerte (partagée avec le CRM, endpoint company-scoped existant) + une
  // note libre optionnelle. Sans motif sélectionné, la confirmation reste
  // bloquée — les données de perte redeviennent exploitables.
  const [refusTarget, setRefusTarget] = useState(null)
  const [motifsPerte, setMotifsPerte] = useState([])
  const [motifsErreur, setMotifsErreur] = useState('') // AERR22 — motifs illisibles
  const [refusMotifId, setRefusMotifId] = useState('')
  const [refusNote, setRefusNote] = useState('')
  const [refusBusy, setRefusBusy] = useState(false)
  // VX172 — pending visible sur « Exporter Excel » (VX49 pose déjà le toast
  // d'erreur ; ceci ajoute juste l'état chargement manquant).
  const [xlsxBusy, setXlsxBusy] = useState(false)

  const openRefusModal = (d) => {
    setRefusTarget(d)
    setRefusMotifId('')
    setRefusNote('')
    setRefusBusy(false)
    setMotifsErreur('')
    fetchAllPages((page, extra) => crmApi.getMotifsPerte({ page, ...extra }).then(r => r.data))
      // ADEV119 — motifs actifs seuls (le refus valide un motif NON archivé).
      .then(rows => setMotifsPerte((Array.isArray(rows) ? rows : (rows?.results ?? [])).filter((m) => !m.archived)))
      .catch((err) => { setMotifsPerte([]); setMotifsErreur(`Les motifs de refus n’ont pas pu être lus (${frenchError(err, 'erreur réseau')}).`) })
  }
  const closeRefusModal = () => { setRefusTarget(null); setRefusBusy(false) }

  const submitRefus = async () => {
    const d = refusTarget
    if (!d || !refusMotifId) return
    setRefusBusy(true)
    try {
      await ventesApi.refuserDevis(d.id, corpsRefus({
        motifsPerte, motifId: refusMotifId, note: refusNote,
      }))
      dispatch(rafraichirDevis(d.id))
      toast.success(`Devis ${d.reference} marqué « Refusé ».`)
      closeRefusModal()
    } catch (err) {
      if (signalerConflit(d, err)) closeRefusModal()
      else toast.error(frenchError(err, 'Refus impossible.'))
    } finally {
      setRefusBusy(false)
    }
  }

  // T9 — Acceptation via la modale inline (nom / date / option).
  const submitAccept = async (overrides = {}) => {
    const d = acceptTarget
    if (!d) return
    const corps = corpsAcceptation({
      nom: acceptNom,
      date: acceptDate,
      option: d.nb_options === 2 ? acceptOption : '',
    }, d, acceptEntreprise)
    // VX40/VX155 — le SEUL moment célébré de l'app : devis envoyé→accepté
    // (montant réel ; pas de kWc dans la vue liste — jamais inventé).
    // Décision fondateur 08/10/2026 — la fête part DÈS le clic ; l'acceptation
    // (chantier, contrat, PDF scellé… souvent > 20 s) se fait PENDANT la fête.
    setAcceptTarget(null)
    acceptErreurs.clearAll()
    annoncerAffaireSignee({
      reference: d.reference,
      montantTtc: parseFloat(d.total_affiche ?? d.total_ttc) || 0,
      kwc: null,
    })
    setAcceptBusy(true)
    let accepte = false
    try {
      await ventesApi.accepterDevis(d.id, { ...corps, ...overrides })
      accepte = true
      setAcceptBlocage(null)
    } catch (err) {
      const data = err?.response?.data
      // Déjà accepté (réponse précédente perdue) = c'est signé : on garde la fête.
      if (!acceptationDejaFaite(err)) {
        effacerAffaireSignee()
        if (err?.response?.status === 403 && (data?.sale_warning || data?.credit_hold)) {
          // ADEV15 × décision 08/10 — la fête partie au clic est retirée, la
          // modale ROUVRE sur ce devis (saisie conservée) avec le motif serveur ;
          // « Passer outre » (admin/responsable) relance submitAccept(overrides).
          setAcceptBlocage({
            nature: data.credit_hold ? 'credit_hold' : 'sale_warning',
            detail: data.detail || 'Acceptation bloquée.',
          })
          setAcceptTarget(d)
        } else if (err?.response?.status === 400 || (err?.response?.status === 409 && data?.date_acceptation)) {
          if (data?.champ) acceptErreurs.setErrors({ [data.champ]: data.detail || 'Valeur refusée.' })
          else acceptErreurs.setFromResponse(data, { fallbackField: /^Date/.test(data?.detail || '') ? 'date' : 'submit' })
          setAcceptTarget(d)
          toast.error(frenchError(err, 'Acceptation impossible.'))
        } else if (!signalerConflit(d, err)) {
          setAcceptTarget(d) // AERR162 — panne : la modale rouvre, saisie gardée
          toast.error(frenchError(err, 'Acceptation impossible.'))
        }
      }
    } finally {
      setAcceptBusy(false)
      const maj = await dispatch(rafraichirDevis(d.id))
      // Revue chantier 26/10/2026 — l'acceptation crée le chantier : on le dit
      // et on y mène d'un clic (le devis relu porte `chantier`, comme la ligne).
      const chantier = accepte ? maj?.payload?.chantier : null
      if (chantier?.id) {
        toast.success(`Devis accepté — chantier ${chantier.reference ?? ''} créé.`, {
          action: {
            label: `Voir le chantier ${chantier.reference ?? ''}`.trim(),
            onClick: () => navigate(`/chantiers?id=${chantier.id}`),
          },
        })
      }
    }
  }

  const [chantierBusy, setChantierBusy] = useState(null)
  // « Créer le chantier » sur un devis accepté : crée (ou ouvre s'il existe
  // déjà) le chantier pré-rempli, puis navigue DIRECTEMENT sur SA fiche
  // (CHT21 — la liste nue `/chantiers` forçait à re-sélectionner le chantier
  // qu'on venait pourtant de désigner ; patron `?id=` déjà lu par
  // InstallationsPage.jsx:343).
  const handleChantier = async (d) => {
    if (d.chantier) { navigate(`/chantiers?id=${d.chantier.id}`); return }
    setChantierBusy(d.id)
    try {
      const res = await installationsApi.createFromDevis(d.id)
      dispatch(rafraichirDevis(d.id))
      navigate(`/chantiers?id=${res.data.id}`)
    } catch (err) {
      toast.error(frenchError(err, 'Création du chantier impossible.'))
    } finally {
      setChantierBusy(null)
    }
  }

  const handleConvertBC = async (d) => {
    const ok = await confirm({
      title: `Convertir « ${d.reference} » en bon de commande ?`,
      confirmLabel: 'Convertir',
      destructive: false,
    })
    if (!ok) return
    setConvertingId(d.id)
    try {
      await dispatch(convertirDevisEnBC(d.id)).unwrap()
      dispatch(rafraichirDevis(d.id))
      toast.success(`Bon de commande créé depuis ${d.reference}.`)
    } catch (err) {
      toast.error(frenchError(err, 'Conversion en bon de commande impossible.'))
    } finally {
      setConvertingId(null)
    }
  }

  // ADOC131 (D-ADOC-4) — « Révoquer le lien client » d'un devis accepté :
  // le lien public (proposition + suivi de chantier) répond 404 aussitôt.
  const handleRevoquerLienPublic = async (d) => {
    const ok = await confirm({
      title: `Révoquer le lien client de « ${d.reference} » ?`,
      description: 'Le client ne pourra plus ouvrir sa proposition ni le suivi de son chantier avec ce lien.',
      confirmLabel: 'Révoquer',
      destructive: true,
    })
    if (!ok) return
    try {
      const res = await ventesApi.revoquerLienPublic(d.id)
      toast.success(res.data?.revoques > 0
        ? `Lien client de ${d.reference} révoqué.`
        : `Aucun lien client actif pour ${d.reference}.`)
    } catch (err) {
      toast.error(frenchError(err, 'Révocation du lien impossible.'))
    }
  }

  const [facturerTarget, setFacturerTarget] = useState(null)

  // Statut effectif : un devis dont la validité est dépassée s'affiche « Expiré »
  // sans changer son statut stocké (logique T7, partagée filtre/résumé/tableau).
  const effStatutOf = (d) => (d.is_expired ? 'expire' : d.statut)

  // T5 — Liste filtrée (statut effectif) + recherche (référence / client).
  // U7 — les révisions remplacées (is_active === false) sont masquées tant que
  // le bouton « voir les versions remplacées » n'est pas activé.
  const filteredDevis = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (fiche) return devis.filter(d => d.id === ficheId)
    return devis.filter(d => {
      // P95-04 — la recherche montre aussi le devis accepté en cours de révision (servi tant qu'il est la vente en vigueur).
      if (!showSuperseded && d.is_active === false && !(q && d.statut === 'accepte')) return false
      if (statutFilter !== 'tous' && effStatutOf(d) !== statutFilter) return false
      if (equipeId && equipeMembreIds && !equipeMembreIds.has(d.created_by)) return false
      if (!q) return true
      const ref = String(d.reference ?? '').toLowerCase()
      const client = String(d.client_nom ?? '').toLowerCase()
      return ref.includes(q) || client.includes(q)
    })
  }, [devis, statutFilter, query, showSuperseded, equipeId, equipeMembreIds, fiche, ficheId])

  // VX79 — lien profond ?devis=<pk> pointant vers un devis introuvable parmi
  // ceux chargés (une fois le chargement terminé) : signalé par un EmptyState
  // inline, jamais une page blanche. Un devis masqué (révision remplacée) reste
  // « trouvé » — on cherche dans TOUS les devis chargés, pas seulement filtrés.
  // T4-X4-005 — en pagination serveur, « introuvable » = le serveur ne rend
  // pas ce devis (la lecture par id a échoué), pas « absent de la page ».
  const highlightMissing = !!highlightId && !loading
    && !devis.some(d => d.id === highlightId)
    && (!pageDejaServie || introuvableId === highlightId)

  // U7 — nombre de révisions remplacées actuellement masquées (pour le bouton
  // de bascule + le compteur).
  const supersededCountPage = useMemo(
    () => devis.filter(d => d.is_active === false).length,
    [devis],
  )

  // WIR225 — la chaîne de révisions reconstruite LOCALEMENT (`versionChain`)
  // a été retirée : elle ne voyait que les devis déjà chargés dans la page, et
  // le panneau lit désormais le groupe complet servi par `getVariantes`.

  // SPL206 — dérivés de la synthèse (T6 / T15 / T16), déplacés avec l'en-tête.
  // T4-X4-005 — l'écran ne tient plus qu'une page : l'en-tête lit la synthèse
  // SERVIE sur toute la portée (`devis/synthese/`). Le calcul local ne sert
  // que tant qu'aucune page n'a été demandée au serveur ; une synthèse en
  // échec masque les cartes (jamais des totaux d'une seule page).
  const syntheseLocale = useDevisListSynthese(devis, effStatutOf)
  // Synthèse en cours de calcul (≈ 11 s à froid) : mêmes règles qu'un échec —
  // jamais les totaux d'une seule page — mais l'écran dit « Calcul des totaux… ».
  const syntheseAbsente = devisSyntheseEchec || (devisSyntheseChargement && !devisSynthese)
  const summary = devisSynthese?.par_statut
    ?? (syntheseAbsente ? null : syntheseLocale.summary)
  const expiringSoon = devisSynthese?.a_relancer
    ?? (syntheseAbsente ? [] : syntheseLocale.expiringSoon)
  const batteryInsight = devisSynthese?.batterie
    ?? (syntheseAbsente ? { avec: 0, sans: 0 } : syntheseLocale.batteryInsight)
  const supersededCount = devisSynthese?.remplaces ?? supersededCountPage
  const nombreTotal = devisSynthese?.total ?? devisCount ?? devis.length

  const toggleSelected = (id) => setSelectedIds(prev =>
    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  const allFilteredSelected = filteredDevis.length > 0
    && filteredDevis.every(d => selectedIds.includes(d.id))
  const toggleSelectAll = () => setSelectedIds(prev => (
    allFilteredSelected
      ? prev.filter(id => !filteredDevis.some(d => d.id === id))
      : [...new Set([...prev, ...filteredDevis.map(d => d.id)])]
  ))

  // ── ARC49 — Sac de contexte passé à chaque <DevisRow> (« lignes divisées »).
  // Regroupe l'état + les handlers que la ligne utilisait déjà depuis la clôture ;
  // aucune valeur n'est transformée. L'état des variantes est chargé sur
  // `versionsOpenId` (seule la ligne ouverte le rend), donc le partager est sûr.
  const rowCtx = {
    // ACAL345 — état + handlers des flux PDF (SPL204) et d'envoi (SPL205),
    // passés tels quels : DevisRow n'en lit que ce qu'il destructure.
    ...pdf, ...envoi,
    // T4-X4-005 — le dialogue PDF lit les lignes : relecture d'une ligne légère.
    openPdfModal: ouvrirPdf,
    repere, selectedIds, toggleSelected, effStatutOf, navigate, dispatch,
    versionsOpenId, setVersionsOpenId, roofOpenId, setRoofOpenId,
    // WIR225 - comparaison des variantes servie par le serveur.
    variantesEtat, basculerVersions,
    histoOpenId, toggleHistorique, histoCache, histoLoadingId,
    // WIR274 - composeur de note manuelle sur le panneau Historique.
    peutNoter, noteBrouillon, ecrireNote, publierNote, noteBusyId,
    suiviOpenId, toggleSuiviPartage, lectureClientCache, canSeeLectureClient,
    conceptionOpenId, setConceptionOpenId, etudeOpenId, setEtudeOpenId,
    role, canDelete, estDirecteur, canValiderVente, canSeePublicite, highlightId,
    peutCreer, peutModifier, peutPdf,
    deletingId, statutActionId, convertingId, chantierBusy, setFacturerTarget,
    panneauVenteOpenId, setPanneauVenteOpenId,
    conflitLigne, setConflitLigne, ouvrirDevis,
    openEdit, openVarianteModal, openGammeModal, handleDelete,
    openAcceptModal, openRefusModal, handleConvertBC,
    handleChantier, handleRevoquerLienPublic, confirm,
  }

  // ── ARC49 — Rangée d'en-tête du tableau (8 colonnes), partagée par le cas
  //    « filtre sans résultat » (rendu direct) et le mode `renderRow` du moteur
  //    (via `renderHeaderRow` → ses enfants <th>). Mêmes libellés/classes/case
  //    « tout sélectionner » que l'écran historique — DOM inchangé. ──
  const devisHeaderRow = (
    <tr>
      <th className="w-8">
        {/* T7 — tout sélectionner (devis affichés / filtrés). */}
        <Checkbox
          checked={allFilteredSelected}
          onCheckedChange={toggleSelectAll}
          aria-label="Tout sélectionner"
        />
      </th>
      <th>Référence</th>
      <th>Client</th>
      <th>Créé le</th>
      <th>Validité</th>
      <th className="ta-right">Total TTC</th>
      <th>Statut</th>
      <th>Actions</th>
    </tr>
  )

  // J141 — l'en-tête de page reste TOUJOURS visible (chargement, erreur, données)
  // pour éviter le saut de mise en page. Le contenu interne varie selon l'état.
  // APX11 — l'en-tête unique de l'app (VX28, `<h2>` conservé donc les ancres
  // e2e `getByRole('heading')` sont inchangées) + icône et accent du module :
  // l'œil doit dire « je suis dans Ventes » sans lire le fil d'Ariane.
  const pageHeader = (
    <DevisPageHeader
      devis={devis}
      nombreTotal={nombreTotal}
      /* T4-X9-015 — seulement avec la synthèse (son `total` les compte) :
         sans elle, `devisCount` est déjà le compte de la pagination. */
      versionsRemplacees={devisSynthese?.remplaces ?? 0}
      remplaceesVisibles={showSuperseded}
      filtreActif={!!devisSynthese && (!!qServeur || statutFilter !== 'tous' || !!auteurs)}
      expiringSoon={expiringSoon}
      loading={loading}
      error={error}
      xlsxBusy={xlsxBusy}
      setXlsxBusy={setXlsxBusy}
      openNew={openNew}
      peutExporter={peutExporter}
      peutCreer={peutCreer}
    />
  )

  // AERR2 — squelette / StateBlock seulement si AUCUN devis n'a été chargé :
  // une relecture (suppression, variante, gamme) ne démonte plus la liste.
  // T4-X4-005 — une page vide APRÈS une première page servie (filtre sans
  // résultat, page suivante) garde l'écran : en-tête, filtres, message.
  if (!fiche && loading && devis.length === 0 && !pageDejaServie) {
    return (
      <PageListeChargement pageHeader={pageHeader} showSpinner={showSpinner}
        showSkeleton={showSkeleton} libelle="Chargement des devis…">
        {/* Bandeau de résumé squelette (5 cartes statut). */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((unused, i) => (
            <div key={i} className="rounded-lg border border-border bg-card p-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="mt-2 h-3 w-16" />
            </div>
          ))}
        </div>
        <DevisTableSkeleton />
      </PageListeChargement>
    )
  }
  if (!fiche && error && devis.length === 0 && !pageDejaServie) {
    // VX67 — StateBlock unifie l'état d'erreur avec un bouton « Réessayer »
    // (relance le même thunk que le montage initial), là où l'ancien
    // EmptyState d'erreur n'offrait aucun moyen de réessayer sans recharger
    // la page entière.
    // VX63 — plus de JSON brut à l'écran : le payload d'erreur (chaîne OU objet
    // DRF `{detail}`/`{champ:[...]}`) est traduit en message FR lisible via
    // `frenchError`, au lieu d'un « Erreur de chargement. » générique qui
    // masquait la vraie cause.
    return (
      <div className="page">
        {pageHeader}
        <StateBlock
          className="mt-4"
          error={frenchError(error, 'Erreur de chargement.')}
          onRetry={relire}
        />
      </div>
    )
  }

  return (
    <div className={fiche ? 'mt-4' : 'page'} ref={pageRef}>
      {!fiche && pageHeader}
      {!fiche && error && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="status" data-testid="devis-pas-a-jour">
          <span className="text-sm text-muted-foreground">
            Liste pas à jour — {frenchError(error, 'le serveur n’a pas répondu.')} Les lignes datent du dernier chargement réussi.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={relire}>Réessayer</Button>
        </div>
      )}
      {!fiche && devisSyntheseEchec && !devisSynthese && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="status" data-testid="devis-synthese-echec">
          <span className="text-sm text-muted-foreground">
            Les totaux par statut n’ont pas pu être calculés — la liste reste à jour.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={relire}>Réessayer</Button>
        </div>
      )}

      {/* SPL206 — en-tête de page : synthèse, filtres, barre de lot (move only). */}
      {!fiche && <DevisListChrome
        devis={devis}
        nombreTotal={nombreTotal}
        summary={summary}
        syntheseChargement={!!devisSyntheseChargement && !devisSynthese}
        totauxEnAttente={devisSynthese?.totaux_a_jour === false ? (devisSynthese?.totaux_en_attente ?? 0) : 0}
        batteryInsight={batteryInsight}
        expiringSoon={expiringSoon}
        statutFilter={statutFilter}
        setStatutFilter={setStatutFilter}
        query={query}
        setQuery={setQuery}
        saveCurrentDevisView={saveCurrentDevisView}
        applyDevisView={applyDevisView}
        supersededCount={supersededCount}
        showSuperseded={showSuperseded}
        setShowSuperseded={setShowSuperseded}
        viewMode={viewMode}
        setViewMode={setViewMode}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
        openBatchPdfModal={openBatchPdfModal}
      />}

      {/* Fiche d'un devis : l'aperçu du PDF (même geste que « Aperçu du PDF » du menu de la ligne, mêmes droits)
          est offert en clair, au-dessus des actions de la ligne. */}
      {fiche && peutPdf && filteredDevis[0] && (
        <div className="mb-3">
          <Button type="button" variant="outline" className="min-h-11"
            onClick={() => pdf.handlePreview(filteredDevis[0])}>
            Aperçu du PDF
          </Button>
        </div>
      )}

      {/* ── ARC49 — Modale de génération PDF (extraite en composant ; flux PDF
          inchangé, règle #4). MB4 — ResponsiveDialog → tiroir bas sur mobile. ── */}
      <DevisPdfDialog
        {...pdf}
        selectedIds={selectedIds}
        onClose={() => { pdf.setPdfTarget(null); pdf.setBatchPdf(false) }}
        onGenererLot={pdf.handleGenererPdfLot}
        onGenererUn={pdf.handleGenererPdf}
      />

      <FacturerVenteDialog
        devis={facturerTarget}
        onOpenChange={(o) => { if (!o) setFacturerTarget(null) }}
        onDone={() => dispatch(rafraichirDevis(facturerTarget?.id))}
      />

      {/* ── T9 — Modale d'acceptation inline (nom / date / option) — MB4
          ResponsiveDialog (tiroir bas plein écran sur mobile) ── */}
      <ResponsiveDialog
        open={!!acceptTarget}
        onOpenChange={(o) => { if (!o) setAcceptTarget(null) }}
        title={`Accepter le devis — ${acceptTarget?.reference ?? ''}`}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setAcceptTarget(null)}>Annuler</Button>
            {acceptBlocage && peutNoter && (
              <Button
                variant="outline"
                loading={acceptBusy}
                onClick={() => submitAccept(acceptBlocage.nature === 'credit_hold'
                  ? { override_credit: true } : { override_avertissement: true })}
              >
                Passer outre
              </Button>
            )}
            <Button onClick={() => submitAccept()} loading={acceptBusy}
                    disabled={acceptTarget?.nb_options === 2 && !acceptOption}>
              <Check /> Confirmer l'acceptation
            </Button>
          </>
        )}
      >
          <div className="flex flex-col gap-4">
            {acceptErreurs.errors.submit && (
              <p className="text-sm text-destructive">{acceptErreurs.errors.submit}</p>
            )}
            {acceptBlocage && (
              <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                {acceptBlocage.detail}
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="accept-nom">Nom de la personne qui accepte</Label>
              <Input id="accept-nom" value={acceptNom}
                     onChange={e => setAcceptNom(e.target.value)}
                     placeholder="Nom et prénom" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="accept-date">Date d'acceptation</Label>
              <Input id="accept-date" type="date" value={acceptDate} max={todayLocalIso()}
                     onChange={e => setAcceptDate(e.target.value)} />
              {(acceptErreurs.errors.date || acceptErreurs.errors.date_acceptation) && (
                <p className="text-xs text-destructive">{acceptErreurs.errors.date || acceptErreurs.errors.date_acceptation}</p>
              )}
            </div>
            {acceptTarget?.nb_options === 2 && (
              <div className="grid gap-2">
                <Label>Option retenue par le client</Label>
                <RadioGroup value={acceptOption} onValueChange={setAcceptOption} className="flex flex-col gap-2">
                  {[['sans_batterie', 'Sans batterie'], ['avec_batterie', 'Avec batterie']].map(([valeur, libelle]) => (
                    <label key={valeur} className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value={valeur} aria-label={libelle} />
                      <span>{libelle}</span>
                      {optionRecommandee(acceptTarget) === valeur && (
                        <span className="text-xs text-muted-foreground" data-testid="accept-option-recommandee">
                          · recommandée par le devis
                        </span>
                      )}
                    </label>
                  ))}
                </RadioGroup>
                {!acceptOption && (
                  <p className="text-xs text-muted-foreground">Choisissez l’option que le client a retenue.</p>
                )}
              </div>
            )}
            {estDevisCi(acceptTarget) && (
              <IdentiteEntrepriseFields value={acceptEntreprise} onChange={setAcceptEntreprise}
                                        idPrefix="accept" errors={acceptErreurs.errors} />
            )}
          </div>
      </ResponsiveDialog>

      {/* APX14 — l'aperçu du PDF de proposition, INLINE. Même source
          `/proposal` que le téléchargement (règle #4 : le moteur vendorisé
          reste le SEUL chemin PDF devis client, et il ne fait que RENDRE). */}
      <PdfPreviewSheet
        open={!!previewDevis}
        onOpenChange={(o) => { if (!o) setPreviewDevis(null) }}
        title={`Aperçu — Devis ${previewDevis?.reference ?? ''}`}
        description="Proposition client. Téléchargeable ou ouvrable dans un onglet."
        filename={previewDevis ? `${previewDevis.reference}.pdf` : undefined}
        fetchBlob={fetchDevisPreviewBlob}
        geste="voir_pdf_devis"
      />

      {/* QX26 — Modale de refus OBLIGATOIRE : motif MotifPerte (taxonomie
          partagée CRM) + note libre optionnelle. Le bouton de confirmation
          reste désactivé tant qu'aucun motif n'est choisi — plus de refus
          « silencieux » (données de perte enfin exploitables en reporting). */}
      <ResponsiveDialog
        open={!!refusTarget}
        onOpenChange={(o) => { if (!o) closeRefusModal() }}
        title={`Refuser le devis — ${refusTarget?.reference ?? ''}`}
        description="Le motif est obligatoire — il alimente le reporting des pertes."
        footer={(
          <>
            <Button variant="ghost" onClick={closeRefusModal} disabled={refusBusy}>Annuler</Button>
            <Button
              onClick={submitRefus}
              loading={refusBusy}
              disabled={!refusMotifId}
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              <X className="size-4 mr-1" aria-hidden="true" />
              Confirmer le refus
            </Button>
          </>
        )}
      >
          <div className="flex flex-col gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="refus-motif">Motif du refus</Label>
              <Select value={refusMotifId} onValueChange={setRefusMotifId}>
                <SelectTrigger id="refus-motif">
                  <SelectValue placeholder="Choisir un motif…" />
                </SelectTrigger>
                <SelectContent>
                  {motifsPerte.map(m => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.nom ?? m.libelle}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {motifsErreur && <p role="alert" className="text-xs text-destructive">{motifsErreur} Fermez puis rouvrez pour réessayer.</p>}
              {motifsPerte.length === 0 && !motifsErreur && (
                <p className="text-xs text-muted-foreground">
                  Aucun motif configuré — ajoutez-en dans les paramètres CRM.
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="refus-note">Détail (optionnel)</Label>
              <Textarea id="refus-note" value={refusNote}
                        onChange={e => setRefusNote(e.target.value)}
                        placeholder="Précisions sur le refus…" rows={3} />
            </div>
          </div>
      </ResponsiveDialog>

      {/* SPL205 — dialogues d'envoi (email + WhatsApp), JSX déplacé. */}
      <EnvoiDialogs {...envoi} />

      {/* QG10 — Modale « Variantes » : confirmer / éditer le pourcentage puis
          créer les 3 variantes et router vers la comparaison. Le champ % n'est
          éditable qu'avec le droit « Modifier les paramètres ». */}
      <ResponsiveDialog
        open={!!varianteTarget}
        onOpenChange={(o) => { if (!o) closeVarianteModal() }}
        title={`Créer des variantes — ${varianteTarget?.reference ?? ''}`}
        description="Trois variantes de taille sont générées : réduite (−p %), standard, et augmentée (+p %), pour une comparaison côte-à-côte."
        footer={(
          <>
            <Button variant="ghost" onClick={closeVarianteModal} disabled={varianteBusy}>
              Annuler
            </Button>
            <Button onClick={submitVariante} loading={varianteBusy} disabled={varianteLoadingCfg}>
              <Copy className="size-4 mr-1" aria-hidden="true" />
              Créer les variantes
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-3">
          {varianteBusy && (
            <p role="status" className="text-sm">
              Création des trois variantes en cours : jusqu’à deux minutes. Gardez cette fenêtre ouverte, la comparaison
              s’affiche à la fin.
            </p>
          )}
          {accesVariantePct === 'reserve' && (
            <p className="text-sm">Pourcentage de variation : réservé</p>
          )}
          {accesVariantePct === 'visible' && (
          <div className="grid gap-1.5">
            <Label htmlFor="variante-pct">Pourcentage de variation (%)</Label>
            <Input
              id="variante-pct"
              type="number"
              min="1"
              max="99"
              step="any"
              value={variantePct}
              onChange={e => setVariantePct(e.target.value)}
              readOnly={!canEditVariantePct}
              aria-readonly={!canEditVariantePct}
              disabled={varianteLoadingCfg}
            />
            <p className="text-xs text-muted-foreground">
              {canEditVariantePct
                ? 'Par défaut, la valeur de la société. Modifiez-la pour cette génération uniquement.'
                : 'Valeur par défaut de la société (modification réservée au droit « Modifier les paramètres »).'}
            </p>
            {/* Aperçu des 3 échelles dérivées du pourcentage. */}
            {(() => {
              const p = parseFloat(variantePct)
              if (!Number.isFinite(p) || !(p > 0 && p < 100)) return null
              return (
                <p className="text-xs text-muted-foreground">
                  Échelles : <strong>−{p} %</strong> · <strong>Standard</strong> · <strong>+{p} %</strong>
                </p>
              )
            })()}
          </div>
          )}
        </div>
      </ResponsiveDialog>

      {/* GAMMES (fondateur 2026-08-18) — Modale « Créer une variante de gamme » :
          crée le devis FRÈRE d'une seconde gamme (composition et prix propres,
          à retoucher ensuite). Les deux libellés sont LIBRES ; « Essentielle » /
          « Premium » ne sont que des défauts proposés. */}
      <ResponsiveDialog
        open={!!gammeTarget}
        onOpenChange={(o) => { if (!o) closeGammeModal() }}
        title={`Créer une variante de gamme — ${gammeTarget?.reference ?? ''}`}
        description="Une seconde gamme est créée comme devis frère : mêmes lignes au départ, à retoucher ensuite (composition et prix propres). Le client choisira au moment de la signature si vous envoyez les deux."
        footer={(
          <>
            <Button variant="ghost" onClick={closeGammeModal} disabled={gammeBusy}>
              Annuler
            </Button>
            <Button onClick={submitGamme} loading={gammeBusy}>
              <Copy className="size-4 mr-1" aria-hidden="true" />
              Créer la gamme
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="gamme-nom-source">Nom de la gamme de ce devis</Label>
            <Input
              id="gamme-nom-source"
              value={gammeNomSource}
              onChange={e => setGammeNomSource(e.target.value)}
              placeholder="Essentielle"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="gamme-nom">Nom de la nouvelle gamme</Label>
            <Input
              id="gamme-nom"
              value={gammeNom}
              onChange={e => setGammeNom(e.target.value)}
              placeholder="Premium"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={gammeRecommandee}
              onChange={e => setGammeRecommandee(e.target.checked)}
            />
            <span>Recommander la nouvelle gamme (badge « Recommandé » côté client)</span>
          </label>
          <p className="text-xs text-muted-foreground">
            Sans cette case, c’est ce devis-ci qui porte la recommandation.
          </p>
        </div>
      </ResponsiveDialog>

      {/* VX79 — lien profond ?devis=<pk> ciblant un devis introuvable :
          EmptyState inline (jamais une page blanche). */}
      {!fiche && highlightMissing && (
        <EmptyState
          icon={AlertTriangle}
          title="Devis introuvable"
          description="Le devis de ce lien n'existe plus ou n'est pas accessible."
          className="mt-4 border-warning/40"
        />
      )}

      {!fiche && devis.length === 0 && nombreTotal === 0 ? (
        <EmptyState
          illustrated
          title="Aucun devis"
          description="Créez votre premier devis depuis le générateur solaire."
          action={peutCreer && <Button onClick={openNew}><Plus /> Nouveau devis</Button>}
          className="mt-4"
        />
      ) : !fiche && viewMode === 'board' ? (
        /* APX15(b) — LE board Ventes : colonnes = statuts DOCUMENT (règle #4),
           montant en héros, et AUCUNE action d'état par glisser-déposer —
           accepter/refuser restent des actions explicites de la vue liste. */
        <div className="mt-4">
          <DevisKanbanBoard devis={filteredDevis} onOpenDevis={openEdit} />
        </div>
      ) : (
        <Card className="mt-4 overflow-hidden">
          <div className="overflow-x-auto">
            {filteredDevis.length === 0 ? (
              /* ── ARC49 — Filtre sans résultat : ligne pleine largeur conservée
                  à l'identique (le moteur ne rend renderRow que pour ≥1 ligne). ── */
              <table className="data-table">
                <thead>{devisHeaderRow}</thead>
                <tbody>
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-sm text-muted-foreground">
                      Aucun devis ne correspond à ces filtres.
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              /* ── ARC49 — Tableau sur le frame `ui/datatable` (mode ligne custom).
                  L'écran garde 100 % de son DOM : `table.data-table`, son en-tête
                  8 colonnes, `<DevisRow>` verbatim (boutons à état, menu « Plus »
                  VX20, confirmation maison à la suppression (APX17),
                  panneaux versions/3D pilotés par l'état de page + deep-links), sa
                  sélection propre (`selectedIds`) et son flux PDF (règle #4). Le
                  moteur ne fait que dérouler le pipeline de lignes ; il n'ajoute
                  aucune cellule technique, ni tri client, ni pagination, ni carte
                  mobile, ni barre d'outils (seams manuels + hideToolbar). ── */
              <DataTable
                data={filteredDevis}
                columns={DEVIS_DT_COLUMNS}
                getRowId={d => d.id}
                manualSorting
                manualFiltering
                manualPagination
                rowCount={filteredDevis.length}
                pageSize={filteredDevis.length}
                pageSizeOptions={[filteredDevis.length]}
                searchable={false}
                hideToolbar
                hidePagination
                tableClassName="data-table calm-list"
                aria-label="Devis"
                renderHeaderRow={() => devisHeaderRow.props.children}
                renderRow={d => <DevisRow key={d.id} d={d} ctx={rowCtx} />}
              />
            )}
          </div>
        </Card>
      )}

      {/* T4-X4-005 — pages servies par le serveur (nombre total servi). */}
      {!fiche && devisCount != null && devisCount > TAILLE_PAGE_DEVIS && (
        <nav className="mt-3 flex flex-wrap items-center justify-between gap-2" aria-label="Pages de la liste des devis" data-testid="devis-pagination">
          <span className="text-sm text-muted-foreground">
            Page {page} sur {nbPages} · {devisCount} devis
          </span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" className="min-h-11"
              disabled={page <= 1 || loading} onClick={() => allerPage(page - 1)}>
              Page précédente
            </Button>
            <Button type="button" size="sm" variant="outline" className="min-h-11"
              disabled={page >= nbPages || loading} onClick={() => allerPage(page + 1)}>
              Page suivante
            </Button>
          </div>
        </nav>
      )}
    </div>
  )
}
