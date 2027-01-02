import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Plus, AlertTriangle,
} from 'lucide-react'
import {
  // parametres-requete: page, page_size, q, statut_effectif, actifs, auteurs, avec_exemple
  // parametres-requete: brouillons, onglet, client, corriges_non_relus, tri
  fetchDevis,
  rafraichirDevis,
  convertirDevisEnBC,
} from '../../features/ventes/store/ventesSlice'
import ventesApi, { acceptationDejaFaite } from '../../api/ventesApi'
import installationsApi from '../../api/installationsApi'
import crmApi from '../../api/crmApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  Button, Card, EmptyState, Spinner, toast,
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
import { DL_ECRAN, NOMBRE_COLONNES } from './devisList/devisListConstants.js'
// SPL204 — flux PDF et son dialogue (move only).
import { useDevisPdf } from './devisList/useDevisPdf.js'
import DevisPdfDialog from './devisList/DevisPdfDialog.jsx'
import { corpsRefus, frenchError, montantSigne, useDevisListSynthese } from './devisList/devisListHelpers.js'
// SPL205 — parcours d'envoi et ses dialogues (move only).
import { useDevisEnvoi } from './devisList/useDevisEnvoi.js'
import EnvoiDialogs from './devisList/EnvoiDialogs.jsx'
// Dialogues d'acceptation, de refus, de variantes et de gamme (move only).
import DialogueAcceptation from './devisList/DialogueAcceptation.jsx'
import DialogueRefus from './devisList/DialogueRefus.jsx'
import { DialogueVariantes, DialogueGamme } from './devisList/DialoguesVariantes.jsx'
// Lot 7 — l'état de la liste dans l'URL, puis ses pièces : en-tête, onglets, barre, « Filtres », tableau, sélection.
import { useListeUrlEtat } from './devisList/useListeUrlEtat.js'
import DevisFiltres, { DevisPageHeader } from './devisList/DevisListChrome.jsx'
import DevisOnglets from './devisList/DevisOnglets.jsx'
import DevisBarre from './devisList/DevisBarre.jsx'
import PanneauDevis from './devisList/PanneauDevis.jsx'
import { useDevisOuvert } from './devisList/useDevisOuvert.js'
import { useSectionsDevis } from './devisList/useSectionsDevis.js'
import { relireVueCourante, reponseCourante } from './devisList/reponseCourante.js'
import { useVariantesDevis } from './devisList/useVariantesDevis.js'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import EntetesTableau from './devisList/EntetesTableau.jsx'
import { BarreBrouillons, BarreLotPdf } from './devisList/BarresSelection.jsx'
import {
  corpsAcceptation, raisonSocialeConnue, ENTREPRISE_VIDE,
} from '../../features/ventes/quote/acceptationEntreprise'
import { todayLocalIso } from '../../lib/dateLocale.js'
import ListeTableSkeleton from './ListeTableSkeleton'

// J141 — Squelette de la liste : reprend les colonnes du vrai tableau pour que la mise en page ne saute pas à
// l'arrivée des données, dans la même carte que le tableau réel, l'en-tête de page restant visible.
const DEVISTABLESKELETON_ENTETES = [['Client'], ['Créé le'], ['Où ça en est'], ['Total TTC', 'ta-right'], ['Actions']]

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
// La vue des vieux brouillons se range par lots : une page plus longue (le serveur accepte jusqu'à 200).
const TAILLE_PAGE_BROUILLONS = 100

const DEVIS_DT_COLUMNS = [
  { id: 'reference', header: 'Référence', sortable: false, hideable: false, reorderable: false },
  { id: 'client', header: 'Client', sortable: false, hideable: false, reorderable: false },
  { id: 'date_creation', header: 'Créé le', sortable: false, hideable: false, reorderable: false },
  { id: 'date_validite', header: 'Validité', sortable: false, hideable: false, reorderable: false },
  { id: 'total_ttc', header: 'Total TTC', align: 'right', sortable: false, hideable: false, reorderable: false },
  { id: 'statut', header: 'Statut', sortable: false, hideable: false, reorderable: false },
  { id: 'actions', header: 'Actions', sortable: false, hideable: false, reorderable: false },
]

// WIR21 — ce qu'une vue enregistrée retient : le statut et la recherche comme hier, plus ce qui a été choisi.
function configurationVue({ statutFilter, query, onglet, tri, brouillons, corriges, showSuperseded, client, equipeId }) {
  return {
    statutFilter, query,
    ...(client && { client }), ...(equipeId && { equipe: equipeId }),
    ...(onglet !== 'tous' && { onglet }), ...(tri && { tri }), ...(brouillons && { brouillons }),
    ...(corriges && { corriges }), ...(showSuperseded && { remplacees: true }),
  }
}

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
  const ventes = useSelector(s => s.ventes)
  const {
    devis, loading, error, devisCount, devisSynthese, devisSyntheseEchec, devisSyntheseChargement, devisOnglets,
  } = ventes
  // Lot 7 (V-E-09) — onglet, filtres, tri et page vivent dans l'URL.
  const urlEtat = useListeUrlEtat(searchParams, setSearchParams)
  const {
    ecrire, statutFilter, query, qServeur, equipeId, showSuperseded, page, viewMode, brouillons, onglet, tri,
    client: clientFiltre, corriges,
  } = urlEtat
  const [filtresOuverts, setFiltresOuverts] = useState(false)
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
  const [statutActionId, setStatutActionId] = useState(null) // envoi/refus en cours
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
    montrer(id)
  }
  // VX236 — `?equipe=<id>` (lien depuis MesEquipesCard) : filtre additif sur
  // les membres de l'équipe (commercial créateur du devis).
  const equipeMembreIds = useEquipeMembreIds(equipeId)

  /* T4-X4-005 — PAGINATION SERVEUR. Sur les données de la production, l'écran
     chargeait TOUS les devis (pages de 200, ≈ 48 Mo pour 590 devis) et ne
     s'ouvrait jamais. Il demande désormais UNE page légère ; recherche,
     statut, versions remplacées et équipe partent en paramètres de requête
     (le filtre local ci-dessous ne fait plus que reconfirmer la page servie).
     La recherche part 300 ms après la dernière frappe ; changer un filtre
     revient à la page 1 (`useListeUrlEtat`). */
  const auteurs = equipeId && equipeMembreIds ? ([...equipeMembreIds].join(',') || '0') : ''
  const taillePage = brouillons ? TAILLE_PAGE_BROUILLONS : TAILLE_PAGE_DEVIS
  const requete = useMemo(() => {
    // V-F-04 — les vieux brouillons sont cachés par défaut ; une recherche les retrouve (règle du serveur).
    const r = { page, page_size: taillePage, brouillons: brouillons || 'recents' }
    // A4-19 — le devis d'exemple n'a sa place que dans la liste entière.
    if (!brouillons && onglet === 'tous') r.avec_exemple = 1
    if (qServeur) r.q = qServeur
    if (statutFilter !== 'tous') r.statut_effectif = statutFilter
    if (!showSuperseded) r.actifs = 1
    if (auteurs) r.auteurs = auteurs
    if (onglet !== 'tous') r.onglet = onglet
    if (clientFiltre) r.client = clientFiltre
    if (corriges) r.corriges_non_relus = 1
    if (tri || brouillons) r.tri = tri || 'modification'
    return r
  }, [page, taillePage, brouillons, onglet, qServeur, statutFilter, showSuperseded, auteurs, clientFiltre, corriges, tri])
  // Relit la page affichée (et la synthèse de l'en-tête) après un geste.
  const relire = () => dispatch(fiche ? rafraichirDevis(ficheId) : relireVueCourante(requete))
  const { aJour, nbPages, pagePerdue } = reponseCourante(ventes, { requete, page, taillePage, fiche })
  const vueDAvant = !aJour && !!ventes.devisRequete
  useEffect(() => { if (pagePerdue) ecrire({ page: null }) }, [pagePerdue, ecrire])
  // Une page déjà servie : jamais le squelette pleine page (le champ de
  // recherche resterait démonté pendant la frappe).
  const pageDejaServie = devisCount != null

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
      // Le temps de la lecture, les lignes de la vue d'avant restent (grisées) : rien ne saute.
      const cherche = !q || [d.reference, d.client_nom].some(v => String(v ?? '').toLowerCase().includes(q))
      if (vueDAvant) return cherche
      // P95-04 — la recherche montre aussi le devis accepté en cours de révision (servi tant qu'il est la vente en vigueur).
      if (!showSuperseded && d.is_active === false && !(q && d.statut === 'accepte')) return false
      if (statutFilter !== 'tous' && effStatutOf(d) !== statutFilter) return false
      if (equipeId && equipeMembreIds && !equipeMembreIds.has(d.created_by)) return false
      if (brouillons === 'vieux' ? !d.vieux_brouillon : brouillons && !d.range_le) return false
      return cherche
    })
  }, [devis, statutFilter, query, showSuperseded, equipeId, equipeMembreIds, fiche, ficheId, brouillons, vueDAvant])

  // Lot 8 (V-B-07) — le devis ouvert à côté de la liste (`?devis=`), et ce qui s'ouvre dedans.
  const ouverture = useDevisOuvert({
    fiche, searchParams, ecrire, devis, visibles: filteredDevis, loading: loading || !aJour, pageDejaServie,
    page, nbPages, taillePage, total: aJour ? devisCount : null,
  })
  const { highlightId, introuvableId, montrer, lireDetail } = ouverture
  const sections = useSectionsDevis({
    fiche, searchParams, ouvertId: highlightId, montrer, devis, lireDetail, role, canSeeLectureClient,
  })
  // Sous 1 240 px, une liste resserrée ne montrerait plus le client : le devis prend la page.
  const large = !useIsMobile('(max-width: 1239px)')
  const aCote = ouverture.ouvert ? (large ? 'a-cote' : 'pleine-page') : null
  const variantes = useVariantesDevis({
    accesVariantePct, relire, ecrire, fiche, ouvrirVersions: sections.ouvrirVersions,
  })
  // WIR21 — vues sauvegardées côté serveur (remplace le localStorage FG11 :
  // vues EQUIPE désormais visibles par l'équipe, cf. ViewsManagerPopover).
  // En mode fiche, ni le sélecteur de vues ni « enregistrer la vue » n'existent : `null` (garde `!ecran` du crochet)
  // n'envoie aucune requête de vues à l'ouverture d'un devis.
  const { createView: createDevisView, defaultRoleView: vueDuRole, loading: vuesEnLecture } = useServerSavedViews(fiche ? null : DL_ECRAN)
  const saveCurrentDevisView = () => {
    const name = window.prompt('Nom de la vue enregistrée :')
    const trimmed = (name || '').trim()
    if (!trimmed) return
    createDevisView({
      nom: trimmed, configuration: configurationVue(urlEtat), visibilite: 'PERSONNELLE',
    }).catch(() => toast.error('Enregistrement de la vue impossible.'))
  }
  // ── Sélection multiple pour génération PDF par lot ──
  const [selectedIds, setSelectedIds] = useState([]) // ids cochés
  // Une sélection appartient à SA vue : entrer dans les vieux brouillons (ou en sortir) repart de rien.
  const [vueCochee, setVueCochee] = useState(brouillons)
  if (vueCochee !== brouillons) {
    setVueCochee(brouillons)
    setSelectedIds([])
  }
  /* T4-X4-005 — un geste qui lit le devis COMPLET (aperçu des lignes du
     dialogue PDF, plan de toiture, étude bancable) relit d'abord la ligne
     LÉGÈRE de la liste (`detail_partiel`) : `GET devis/<id>/`, qui remplace la
     ligne dans la page. Une ligne déjà complète part telle quelle. */
  const avecDetail = async (d) => {
    const complet = await lireDetail(d)
    if (complet) return complet
    toast.error(`Le devis ${d.reference} n’a pas pu être lu — réessayez.`)
    return null
  }
  // SPL204 — flux PDF (format, génération + sondage WIR217, aperçu, partage).
  // ACAL345 — gardé en OBJET (`pdf`) : il est passé tel quel au sac de ligne
  // (rowCtx) et à <DevisPdfDialog>, au lieu de recopier sa liste de retour.
  const pdf = useDevisPdf({ dispatch, devis, selectedIds, setSelectedIds, avecDetail })
  const {
    previewDevis, setPreviewDevis, previewFormat, openBatchPdfModal, fetchDevisPreviewBlob,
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

  // VX55 — annule la requête en vol au démontage : sans ça, une réponse tardive
  // (3G qui cale) peut écraser l'état d'un AUTRE écran après navigation.
  // T4-X4-005 — et à chaque changement de page / filtre (une page à la fois).
  useEffect(() => {
    if (fiche) return undefined // la fiche lit UN devis (détail), jamais la page de liste
    const thunk = dispatch(fetchDevis(requete))
    return () => thunk?.abort?.()
  }, [dispatch, requete, fiche])

  const ouvrirPdf = async (d) => {
    const complet = await avecDetail(d)
    if (complet) pdf.openPdfModal(complet)
  }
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
      else {
        if (highlightId === d.id) ouverture.fermer()
        relire()
      }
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
    const montantTtc = montantSigne(d, acceptOption)
    if (montantTtc !== null) annoncerAffaireSignee({ reference: d.reference, montantTtc, kwc: null })
    setAcceptBusy(true)
    let accepte = false
    try {
      await ventesApi.accepterDevis(d.id, { ...corps, ...overrides })
      accepte = true
      if (montantTtc === null) toast.success(`Affaire signée — ${d.reference}.`)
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

  // Changer de page soi-même referme le devis ouvert : il n'est plus dans ce que l'on regarde.
  const allerPage = (n) => ecrire({ page: n, devis: null, variantes: null, design3d: null })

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
  const disposition = fiche ? 'fiche' : aCote === 'a-cote' ? 'compacte' : brouillons ? 'brouillons' : 'liste'
  const rowCtx = {
    disposition, enAttente: !aJour,
    // ACAL345 — état + handlers des flux PDF (SPL204) et d'envoi (SPL205),
    // passés tels quels : DevisRow n'en lit que ce qu'il destructure.
    ...pdf, ...envoi,
    // T4-X4-005 — le dialogue PDF lit les lignes : relecture d'une ligne légère.
    openPdfModal: ouvrirPdf,
    repere, selectedIds, toggleSelected, effStatutOf, navigate, dispatch,
    ...sections,
    role, canDelete, estDirecteur, canValiderVente, canSeePublicite, highlightId,
    peutCreer, peutModifier, peutPdf,
    deletingId, statutActionId, convertingId, chantierBusy, setFacturerTarget,
    conflitLigne, setConflitLigne, ouvrirDevis,
    openEdit, openVarianteModal: variantes.openVarianteModal, openGammeModal: variantes.openGammeModal, handleDelete,
    openAcceptModal, openRefusModal, handleConvertBC,
    handleChantier, handleRevoquerLienPublic, confirm,
  }

  // ── ARC49 — Rangée d'en-tête, partagée par le cas « filtre sans résultat » et le mode `renderRow` du moteur.
  const devisHeaderRow = (
    <EntetesTableau disposition={disposition} tri={tri} trier={(t) => ecrire({ tri: t })}
      toutCoche={allFilteredSelected} basculerTout={toggleSelectAll} enAttente={!aJour} />
  )

  // V-F-03 — { clé d'onglet: nombre } servi ; inconnu = aucun nombre affiché.
  const nombresOnglets = devisOnglets?.onglets && Object.fromEntries(devisOnglets.onglets.map(o => [o.cle, o.nombre]))

  // J141 — l'en-tête de page reste TOUJOURS visible (chargement, erreur, données)
  // pour éviter le saut de mise en page. Le contenu interne varie selon l'état.
  // APX11 — l'en-tête unique de l'app (VX28, `<h2>` conservé donc les ancres
  // e2e `getByRole('heading')` sont inchangées) + icône et accent du module :
  // l'œil doit dire « je suis dans Ventes » sans lire le fil d'Ariane.
  const pageHeader = (
    <DevisPageHeader
      devis={devis}
      nombreListe={aJour ? devisCount : null}
      requete={requete}
      versionsRemplacees={devisSynthese?.remplaces ?? 0}
      remplaceesVisibles={showSuperseded}
      vue={devisOnglets?.vue ?? null}
      vueEnLecture={!devisOnglets?.vue && (!!ventes.devisOngletsLecture || vueDAvant)}
      brouillons={brouillons}
      filtreActif={!!qServeur || statutFilter !== 'tous' || !!auteurs || onglet !== 'tous' || !!clientFiltre || corriges || !!brouillons}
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

  const enLecture = loading || (!aJour && !error) || undefined
  const messageVide = !aJour && error ? 'Cette vue n’a pas pu être lue.' : loading || !aJour ? 'Chargement des devis…'
    : brouillons === 'vieux' ? 'Aucun vieux brouillon : rien à ranger.'
      : brouillons === 'ranges' ? 'Aucun brouillon rangé.'
        : 'Aucun devis ne correspond à ces filtres.'

  return (
    <div className={fiche ? 'mt-4' : aCote ? `page devis-page devis-page-${aCote}` : 'page'} ref={pageRef}>
      {!fiche && pageHeader}
      {!fiche && error && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="status" data-testid="devis-pas-a-jour">
          <span className="text-sm text-muted-foreground">
            Liste pas à jour — {frenchError(error, 'le serveur n’a pas répondu.')} Les lignes datent du dernier chargement réussi.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={relire}>Réessayer</Button>
        </div>
      )}

      {!fiche && (
        <>
          {aCote !== 'a-cote' && (
            <DevisOnglets actif={brouillons ? '' : onglet} nombres={nombresOnglets} enLecture={!!ventes.devisOngletsLecture}
              choisir={(cle) => ecrire({ onglet: cle === 'tous' ? null : cle, brouillons: null })} />
          )}
          <DevisBarre compacte={aCote === 'a-cote'} nombres={nombresOnglets} url={urlEtat} compteurs={devisOnglets} filtresOuverts={filtresOuverts} idFiltres="devis-filtres"
            setFiltresOuverts={setFiltresOuverts} equipeId={equipeId}
            nomClient={devisOnglets?.client?.nom ?? devis.find(d => d.client === clientFiltre)?.client_nom} />
          {/* Toujours monté : ouvrir « Filtres » ne doit pas rejouer la vue enregistrée par-dessus la vue en cours. */}
          <DevisFiltres id="devis-filtres" ouvert={filtresOuverts} url={urlEtat} compteurs={devisOnglets} summary={summary} relire={relire}
            syntheseChargement={!!devisSyntheseChargement && !devisSynthese}
            syntheseEchec={!!devisSyntheseEchec && !devisSynthese}
            batteryInsight={batteryInsight} expiringSoon={expiringSoon} supersededCount={supersededCount}
            saveCurrentDevisView={saveCurrentDevisView} vueDuRole={vueDuRole} vuesEnLecture={vuesEnLecture} />
          {brouillons
            ? <BarreBrouillons vue={brouillons} ids={filteredDevis.map(d => d.id)} selection={selectedIds}
              setSelection={setSelectedIds} relire={relire} enAttente={!aJour} />
            : <BarreLotPdf nombre={selectedIds.length} generer={openBatchPdfModal} effacer={() => setSelectedIds([])} />}
        </>
      )}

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

      <DialogueAcceptation
        acceptTarget={acceptTarget} setAcceptTarget={setAcceptTarget} acceptBlocage={acceptBlocage}
        acceptBusy={acceptBusy} acceptErreurs={acceptErreurs} peutNoter={sections.peutNoter} submitAccept={submitAccept}
        acceptNom={acceptNom} setAcceptNom={setAcceptNom} acceptDate={acceptDate} setAcceptDate={setAcceptDate}
        acceptOption={acceptOption} setAcceptOption={setAcceptOption} optionRecommandee={optionRecommandee}
        acceptEntreprise={acceptEntreprise} setAcceptEntreprise={setAcceptEntreprise}
      />

      {/* APX14 — l'aperçu du PDF de proposition, INLINE. Même source
          `/proposal` que le téléchargement (règle #4 : le moteur vendorisé
          reste le SEUL chemin PDF devis client, et il ne fait que RENDRE). */}
      <PdfPreviewSheet
        open={!!previewDevis}
        onOpenChange={(o) => { if (!o) setPreviewDevis(null) }}
        title={`Aperçu — Devis ${previewDevis?.reference ?? ''}`}
        description={`${previewFormat}. Téléchargeable ou ouvrable dans un onglet.`}
        filename={previewDevis ? `${previewDevis.reference}.pdf` : undefined}
        fetchBlob={fetchDevisPreviewBlob}
        geste="voir_pdf_devis"
      />

      <DialogueRefus
        refusTarget={refusTarget} closeRefusModal={closeRefusModal} submitRefus={submitRefus} refusBusy={refusBusy}
        refusMotifId={refusMotifId} setRefusMotifId={setRefusMotifId} motifsPerte={motifsPerte}
        motifsErreur={motifsErreur} refusNote={refusNote} setRefusNote={setRefusNote}
      />

      {/* SPL205 — dialogues d'envoi (email + WhatsApp), JSX déplacé. */}
      <EnvoiDialogs {...envoi} />

      <DialogueVariantes {...variantes} accesVariantePct={accesVariantePct} canEditVariantePct={canEditVariantePct} />
      <DialogueGamme {...variantes} />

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

      {!fiche && aJour && devis.length === 0 && nombreTotal === 0 && !brouillons ? (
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
        <div id="devis-tableau" className="mt-4" inert={!aJour} aria-busy={enLecture}>
          <DevisKanbanBoard devis={filteredDevis} onOpenDevis={openEdit} />
        </div>
      ) : (
        <Card id="devis-tableau" aria-busy={enLecture} className={fiche ? 'mt-4 overflow-hidden' : 'devis-liste mt-4 overflow-hidden'}>
          <div className="overflow-x-auto">
            {filteredDevis.length === 0 ? (
              /* ── ARC49 — Filtre sans résultat : ligne pleine largeur conservée
                  à l'identique (le moteur ne rend renderRow que pour ≥1 ligne). ── */
              <table className="data-table">
                <thead><tr>{devisHeaderRow}</tr></thead>
                <tbody>
                  <tr>
                    <td colSpan={NOMBRE_COLONNES[disposition]} className="py-6 text-center text-sm text-muted-foreground">
                      {messageVide}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              /* ── ARC49 — Tableau sur le frame `ui/datatable` (mode ligne custom).
                  L'écran garde 100 % de son DOM : `table.data-table`, son en-tête,
                  `<DevisRow>` verbatim (boutons à état, menu « Plus »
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
                renderHeaderRow={() => devisHeaderRow}
                renderRow={d => <DevisRow key={d.id} d={d} ctx={rowCtx} />}
              />
            )}
          </div>
        </Card>
      )}

      {/* T4-X4-005 — pages servies par le serveur (nombre total servi). */}
      {!fiche && devisCount != null && devisCount > taillePage && (
        <nav className="mt-3 flex flex-wrap items-center justify-between gap-2" aria-label="Pages de la liste des devis" data-testid="devis-pagination">
          <span className="text-sm text-muted-foreground">
            {aJour ? `Page ${page} sur ${nbPages} · ${devisCount} devis` : `Page ${page}`}
          </span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" className="min-h-11"
              disabled={page <= 1 || loading} onClick={() => allerPage(page - 1)}>
              Page précédente
            </Button>
            <Button type="button" size="sm" variant="outline" className="min-h-11"
              disabled={page >= nbPages || loading || !aJour} onClick={() => allerPage(page + 1)}>
              Page suivante
            </Button>
          </div>
        </nav>
      )}

      {aCote && <PanneauDevis ouverture={ouverture} ctx={rowCtx} pleinePage={!large} />}
    </div>
  )
}
