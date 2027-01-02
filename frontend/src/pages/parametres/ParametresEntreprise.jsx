import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useLocation, Link, useSearchParams } from 'react-router-dom'
import { useIsAdmin, useCanListAssignableUsers } from '../../hooks/useHasPermission'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import useDroitMetier from '../../features/sav/useDroitMetier'
import useDirtyGuard, { isAnyFormDirty } from '../../ui/useDirtyGuard'
import useEchecsLecture from './useEchecsLecture'
import viserChamp from './viserChamp'
import useListesParOnglet from './listesParOnglet'
import DerniereModification from './DerniereModification'
import { PhrasePortee, BarreEnregistrement, ResumeChangements } from './SectionEnregistrement'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import {
  fetchProfile, saveProfile,
  clearSaveSuccess,
} from '../../features/parametres/store/parametresSlice'
import {
  fetchCategories,
  fetchFournisseurs,
} from '../../features/stock/store/stockSlice'
import crmApi from '../../api/crmApi'
import ventesApi from '../../api/ventesApi'
import parametresApi from '../../api/parametresApi'
import installationsApi from '../../api/installationsApi'
import stockApi from '../../api/stockApi'
import customFieldsApi from '../../api/customFieldsApi'
import toutesLesPages from './toutesLesPages'
import { CheckCircle2, AlertCircle, Save, Search, X, Info } from 'lucide-react'
import {
  Button, Spinner, TooltipProvider, Input,
} from '../../ui'
import { useConfirmDialog } from '../../ui/confirm'
import {
  DEFAULT_PAYMENT_TERMS, DEFAULT_PREFIXES, DEFAULT_NUMBERING,
  saveModelForTab, SAVE_MODEL_HINTS, TOUS_LES_ONGLETS,
  formReglagesPompage, payloadReglagesPompage, formReperes, payloadReperes,
  CHAMP_ECART_RECETTE, nombreOuNull, payloadTermes, diffProfilePayload, jalonsDuMode,
} from './peConstants'
import SettingsSidebar from './SettingsSidebar'
import { useMenuReglages } from './menuReglages'
import { searchSettings } from './rechercheReglages'
import AccueilReglages from './AccueilReglages'
import { ErreursChamps, ValeursAvant, erreursDeReponse } from './valeursAvant'
import { estUnReglage, lireReglage } from './valeursReglages'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import OnboardingSection from './OnboardingSection'
import DemoOnboardingSection from './DemoOnboardingSection'
import SocieteSection from './SocieteSection'
import LeadsSection from './LeadsSection'
import ClientsSection from './ClientsSection'
import DevisSection from './DevisSection'
import DocumentsSection from './DocumentsSection'
import TarificationSection from './TarificationSection'
import StockSection from './StockSection'
import DonneesSection from './DonneesSection'
import StatutsSection from './StatutsSection'
import MonitoringSection from './MonitoringSection'
import ChecklistSection from './ChecklistSection'
import EtapesChantierSection from './EtapesChantierSection'
import KitsSection from './KitsSection'
import ShotListSection from './ShotListSection'
import AutomatisationsSection from './AutomatisationsSection'
import NotificationsAdminSection from './NotificationsAdminSection'
import SecuriteTerrainSection from './SecuriteTerrainSection'
import EquipeSection from './EquipeSection'
import MessagesSection from './MessagesSection'
import EchecLecture from './EchecLecture'
import EnvoisClientsSection from './EnvoisClientsSection'
import EmailSection from './EmailSection'
import ApiWebhooksSection from './ApiWebhooksSection'
import AvanceSection from './AvanceSection'
import { formReglagesCi, payloadReglagesCi } from './reglagesCi'
import ParcoursAutomatiquesSection from './ParcoursAutomatiquesSection'
import SecuriteCompteSection from './SecuriteCompteSection'
import TraductionsSection from './TraductionsSection'
import I18nCoverageSection from './I18nCoverageSection'
import ConfidentialiteSection from './ConfidentialiteSection'
import ApplicationsSection from './ApplicationsSection'
import ReferentielsSection from './ReferentielsSection'
import RealisationsSection from './RealisationsSection'
import ModelesBrandesSection from './ModelesBrandesSection'
import ExportsPlanifiesSection from './ExportsPlanifiesSection'
// EZ16 — message d'erreur FRANÇAIS, jamais du JSON brut.
import { frenchError } from '../../lib/frenchError'
import { slugifyCode } from '../../lib/champsPerso'
import { champsChanges, champsEnConflit, confirmerConflits, listerChangements, useEcritureSure } from './ecrituresConcurrentes'
import { toastErreurNonAffichee } from '../../lib/toast'

// APAR38 — onglets qui ÉCRIVENT des réglages de la société (garde serveur
// `parametres_modifier`) : en lecture seule pour un rôle qui ne le porte pas.
// Les onglets personnels (2FA) ou gouvernés par d'autres droits (équipe,
// rôles, API…) ne sont pas concernés.
const TABS_ECRITURE_PARAMETRES = [
  'societe', 'leads', 'devis', 'avance', 'messages', 'email', 'statuts',
  'automatisations', 'notifications', 'documents', 'tarification', 'realisations',
  'envois', 'modeles_brandes',
  // Mode présentation et remise à zéro de la démo écrivent sur la société.
  'demo_onboarding',
]
// Onglets dont le serveur réserve TOUTE écriture à l'administrateur
// (`IsAdminRole`) : un responsable terrain les lit, sans rien y changer.
const TABS_ADMINISTRATEUR = ['checklists', 'etapes_chantier', 'kits', 'shotlist']

// Réglages rangés ensemble dans un seul champ du profil : nommés d'un bloc.
const NOMS_GROUPES = {
  payment_terms: 'Échéancier de paiement', doc_prefixes: 'Préfixes des numéros',
  doc_numbering: 'Numérotation', reperes_energie_agricole: 'Repères énergie',
  forfaits_ci: 'Forfaits', bande_prix_kwc_ci: 'Fourchette de prix par kWc',
}
// Leur valeur est un code ou un numéro : on dit « modifié », jamais ce code.
const SANS_VALEUR = ['responsable_defaut_leads', 'default_installer', 'commission_mode']

const NOMS_NIVEAU = { nom: 'Nom', delai_jours: 'Jours', message: 'Message' }
const NOMS_MESSAGE = { corps_fr: 'Français', corps_darija: 'Darija' }

// ── Conteneur de la page Paramètres (D1) ───────────────────────────────────────
// Toute la logique (état du formulaire, chargements, handlers) vit ici, dans un
// seul <form> qui couvre tous les onglets — donc « Enregistrer » sauve TOUT,
// même les champs des onglets masqués (comportement inchangé). Chaque onglet est
// rendu par son propre composant de section ; les briques de présentation et les
// constantes sont partagées via ./peComponents et ./peConstants.
// AERR72 — une section AUTONOME déjà visitée reste montée (masquée) : changer
// d'onglet n'efface plus la saisie non enregistrée de son brouillon local.
// Éditer un échéancier le passe de l'ancienne forme à la liste : retaper la
// valeur d'origine n'est pas un changement.
const comparable = (f) => ({
  ...f,
  payment_terms: Object.fromEntries(Object.entries(f.payment_terms || {})
    .map(([mode, termes]) => [mode, jalonsDuMode(termes)])),
})

function SectionGardee({ actif, vue, children }) {
  return (actif || vue) ? <div hidden={!actif} className={actif ? 'flex flex-col gap-[1.1rem]' : undefined}>{children}</div> : null
}

export default function ParametresEntreprise() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirm: confirmerAction, confirmDelete: confirmerSuppression } = useConfirmDialog()
  const dispatch = useDispatch()
  const { profile, loading, saving, uploading, error, erreurLecture, saveSuccess, verrouUpdatedAt } = useSelector(s => s.parametres)
  const { categories, fournisseurs } = useSelector(s => s.stock)
  // WR12 — rôle courant : les réglages sensibles (commission, DGI) ne sont
  // éditables que par un directeur/admin. Le backend gate déjà l'écriture
  // (IsAdminOrResponsableTier) ; ce contrôle UI empêche un rôle non autorisé
  // de voir/modifier les champs sensibles.
  const canManageSensitive = useIsAdmin()
  const canListAssignables = useCanListAssignableUsers()
  const peutLireChantiers = useDroitMetier('installation_voir') // ADRG111 — LectureDuModule installations
  const peutLireCrm = useDroitMetier('crm_voir') // idem : sans le droit, rien n'est demandé au serveur
  const peutLireVentes = useDroitMetier('ventes_voir')
  // APAR38 — droit d'écrire les réglages : palier admin/responsable + permission
  // `parametres_modifier` (calcul dans useCanModifierParametres).
  const canModifier = useCanModifierParametres()

  // TP-26 — la recherche ne montre un montant qu'à qui le voit à l'écran.
  const accesMontant = useAccesMontant()
  const accesAdmin = useAccesMontant({ administrateur: true })

  // L790 — recherche de réglage : saute à l'onglet contenant un libellé.
  const [search, setSearch] = useState('')
  const { onglets: allTabs, groupes: tabGroups, horsMenu } = useMenuReglages()
  // TP-19 — la section ouverte EST celle de l'adresse (`?onglet=<clé>`, liens
  // déjà partagés) : Retour et Avancer la changent. Absente, inconnue ou non
  // proposée : l'accueil (chercher un réglage). Le chemin ne bouge pas, la garde de saisie non plus.
  const [searchParams, setSearchParams] = useSearchParams()
  const demande = searchParams.get('onglet')
  const tab = allTabs.some(t => t.key === demande) ? demande : 'accueil'
  const fermee = tab === demande ? null : TOUS_LES_ONGLETS.find(t => t.key === demande)
  const setTab = (key) => {
    if (key === tab) return
    setSearchParams((prev) => {
      const suite = new URLSearchParams(prev)
      suite.set('onglet', key)
      return suite
    })
  }
  // VX35 — onglets rangés en familles : la même liste que les écrans à adresse
  // propre (`useMenuReglages`).
  const entrees = [...tabGroups.flatMap(g => g.tabs), ...horsMenu]
  const familleDe = (key) => tabGroups.find(g => g.tabs.some(t => t.key === key))?.label ?? 'Autres réglages'
  const tabLabel = (key) => (entrees.find(t => t.key === key)?.label ?? key)
  // TP-18 — seules les sections que la personne voit sont proposées
  // (« Applications » est fermée à qui n'est pas administrateur).
  const searchResults = searchSettings(search).filter(r =>
    entrees.some(t => t.key === r.tab) && (r.tab !== 'applications' || canManageSensitive))
  // Champ à viser une fois sa section ouverte (résultat de recherche ; TP-12).
  const cible = useRef(null)
  const [viseeDemandee, setViseeDemandee] = useState(0)
  const ouvrir = (key, champ) => {
    cible.current = champ ? { tab: key, champ } : null
    setViseeDemandee(n => n + 1)
    setTab(key)
  }
  const accueil = tab === 'accueil'
  const jumpToTab = (key, champ) => { ouvrir(key, champ); setSearch('') }
  const ouvrirTvaDefaut = () => ouvrir('devis', '#pe-tva-standard')
  useEffect(() => {
    if (cible.current?.tab !== tab) return undefined
    const { champ } = cible.current
    cible.current = null
    return viserChamp(champ)
  }, [tab, viseeDemandee])
  // TP-29 — « Régler » depuis un devis ou un chantier : l'adresse nomme le champ
  // (`?onglet=devis#pe-validity`). Changer de section efface le « # ».
  const { hash } = useLocation()
  useEffect(() => (/^#pe-[\w-]+$/.test(hash) ? viserChamp(hash) : undefined), [hash, tab])
  // TP-21 — au bureau, le contenu choisi se montre depuis le haut de la page.
  const pageRef = useRef(null)
  const remonter = () => pageRef.current?.scrollIntoView?.({ block: 'start' })
  // Onglets déjà visités (état dérivé pendant le rendu — patron React).
  const [vues, setVues] = useState({})
  if (!vues[tab]) setVues((v) => ({ ...v, [tab]: true }))

  const [form, setForm] = useState({
    nom: '', adresse: '', email: '', telephone: '',
    siret: '', tva_intra: '', rib: '', banque: '',
    capital_social: '', forme_juridique: '', // APDF22 (D-APDF-1)
    instructions_paiement: '', conditions_generales: '',
    ice: '', identifiant_fiscal: '', rc: '', patente: '', cnss: '',
    couleur_principale: '#1d4ed8',
    responsable_defaut_leads: '',
    default_installer: '',
    payment_terms: DEFAULT_PAYMENT_TERMS,
    quote_validity_days: 30,
    agricole_pump_hours: 7,
    // AGR108 — réglages pompage SANS défaut (vides tant que rien n'est saisi).
    ...formReglagesPompage({}),
    // AGR209 — repères énergie datés et sourcés, VIDES (jamais 50 / 128).
    reperes_energie_agricole: formReperes({}),
    // AGR607 — écart de recette pompage toléré, SANS défaut.
    [CHAMP_ECART_RECETTE]: '',
    // Q5 — delais commerciaux INDICATIFS (texte libre ; vide = non affiche).
    delai_visite_technique: '48-72 h',
    delai_installation: '7-14 jours ouvres',
    doc_prefixes: DEFAULT_PREFIXES,
    doc_numbering: DEFAULT_NUMBERING,
    tva_standard: 20,
    tva_panneaux: 10,
    onee_tarif_kwh: 1.75,
    productible_kwh_kwc: '',
    discount_approval_threshold: '',
    // CIQ639 — seuils 82-21 = SURCHARGES vides (seuils des textes servis par
    // `seuils_sources`) + réglages C&I de CIQ622, tous sans défaut.
    ...formReglagesCi({}),
    rendement_global: 0.8,
    prix_cible_kwc_defaut: '',
    remise_max_pct: '',
    commission_mode: 'off',
    commission_valeur: '',
    referral_enabled: false,
    referral_reward: '',
    // WR12 — flags jusqu'ici backend-only désormais éditables en Paramètres.
    lead_sla_hours: 24,       // FG28
    dgi_export_actif: false,  // N105 (interrupteur maître DGI, sensible/admin)
    // MRY28/MRY8 — fenêtres de contact de la société (heures « HH:MM », dates
    // Ramadan « YYYY-MM-DD » ou vides). Défauts = ceux du Guide de Meryem,
    // avec la scission du 07/09/2026 : message dès 08:30, appel jamais avant
    // 09:00.
    heure_depart_depot: '', // ACHT1951 — vide = non réglée, rien n'est affiché
    message_heure_debut: '08:30',
    appel_heure_debut: '09:00',
    appel_heure_fin: '20:00',
    vendredi_pause_debut: '11:30',
    vendredi_pause_fin: '15:00',
    ramadan_debut: '',
    ramadan_fin: '',
    ramadan_appel_debut: '10:00',
    ramadan_appel_fin: '14:00',
    premier_contact_objectif_min: 5,
    // XSAL11 — round-robin équilibré des leads entrants (OFF par défaut).
    round_robin_leads_actif: false,
    round_robin_plafond_leads_ouverts: 20,
    // ZSTK13 — capacités stock (True = comportement actuel inchangé).
    stock_lots_series_actif: true,
    stock_colisage_actif: true,
    stock_scan_actif: true,
  })
  const [saved, setSaved] = useState(false)
  const [assignables, setAssignables] = useState([])
  const [niveaux, setNiveaux] = useState([])
  const [niveauxLus, setNiveauxLus] = useState([])
  const [niveauxSaved, setNiveauxSaved] = useState(false)
  // ERR63 — message d'erreur par-ligne de l'enregistrement des niveaux.
  const [niveauxError, setNiveauxError] = useState('')
  const [tags, setTags] = useState([])
  const [motifs, setMotifs] = useState([])
  const [newTag, setNewTag] = useState('')
  const [newMotif, setNewMotif] = useState('')
  const [messages, setMessages] = useState([])
  const [messagesLus, setMessagesLus] = useState([])
  const [msgSavedCle, setMsgSavedCle] = useState(null)
  // Refus du serveur pour une ligne de liste, dit sous son champ :
  // `{ 'niveau-3-delai_jours': phrase }` ; oublié dès qu'on retouche la ligne.
  const [refusLignes, setRefusLignes] = useState({})
  const poserRefus = (prefixe, champs) => setRefusLignes(r => ({
    ...Object.fromEntries(Object.entries(r).filter(([c]) => !c.startsWith(prefixe))),
    ...Object.fromEntries(Object.entries(champs).map(([c, phrase]) => [prefixe + c, phrase])),
  }))
  const ecritureSure = useEcritureSure()
  // Le nom d'une ligne de liste (`ChampLigne`) ; `recharger` reflète une
  // normalisation du nom par le serveur (ERR102).
  const nomDeLigne = (champ, lire, ecrire, recharger) => (ligne) => ({
    ligne, champ, nom: 'Nom',
    relire: async () => (await toutesLesPages(lire)).find(x => x.id === ligne.id),
    ecrire: async (changes) => { await ecrire(ligne.id, changes); recharger() },
  })
  // Listes gérées additives (T6) : canaux, types d'intervention, marques.
  const [canaux, setCanaux] = useState([])
  const [typesItv, setTypesItv] = useState([])
  const [checklistEtapes, setChecklistEtapes] = useState([])
  const [marques, setMarques] = useState([])
  const [newCanal, setNewCanal] = useState('')
  const [newType, setNewType] = useState('')
  const [newMarque, setNewMarque] = useState('')
  // L777 — états de chargement par liste de référentiel (spinner pendant fetch).
  const [refLoading, setRefLoading] = useState({
    tags: peutLireCrm, motifs: peutLireCrm, canaux: peutLireCrm, typesItv: peutLireChantiers,
  })
  const setRefDone = (key) =>
    setRefLoading(p => (p[key] ? { ...p, [key]: false } : p))
  const [echecs, suivre] = useEchecsLecture() // TP-10
  const refuserLecture = (cle) => suivre(cle, Promise.reject({ response: { status: 403 } }))
  // L770/L786 — aperçu du prochain numéro RÉEL par type de pièce (serveur).
  const [numberingNext, setNumberingNext] = useState(null)
  // Une lecture du store ratée répond une action marquée `error`.
  const parLeStore = async (action) => { if ((await action)?.error) throw new Error('lecture') }
  const loadNumberingPreview = () => suivre('numerotation', ventesApi.numerotationPreview()
    .then(r => setNumberingNext(r.data)))
  const loadCanaux = () => suivre('canaux', toutesLesPages((params) => crmApi.getCanaux(params))
    .then(setCanaux))
    .finally(() => setRefDone('canaux'))
  const loadTypesItv = () => suivre('typesItv', toutesLesPages((params) => installationsApi.getTypesIntervention(params))
    .then(setTypesItv))
    .finally(() => setRefDone('typesItv'))
  const loadChecklistEtapes = () => suivre('checklist', toutesLesPages((params) => installationsApi.getChecklistEtapes(undefined, params))
    .then(setChecklistEtapes))
  const loadMarques = () => suivre('marques', toutesLesPages((params) => stockApi.getMarques(params))
    .then(setMarques))
  // Champs personnalisés (T11) — module choisi (lead/client/produit).
  const [cfModule, setCfModule] = useState('lead')
  const [cfDefs, setCfDefs] = useState([])
  const [newCf, setNewCf] = useState({
    libelle: '', type: 'text', options: '', obligatoire: false,
    visible_liste: false,
  })
  // L809 — édition inline d'un champ existant : id en cours + brouillon.
  const [cfEditId, setCfEditId] = useState(null)
  const [cfEdit, setCfEdit] = useState(null)
  const [cfEditDepart, setCfEditDepart] = useState(null)
  const loadCfDefs = (mod) => suivre('cf',
    toutesLesPages((params) => customFieldsApi.getDefs(mod, params)).then(setCfDefs,
      (e) => { setCfDefs([]); throw e })) // jamais les champs d'un autre module
  const addCf = async () => {
    const libelle = newCf.libelle.trim()
    if (!libelle) return
    try {
      await customFieldsApi.saveDef(null, {
        module: cfModule, code: slugifyCode(libelle), libelle, type: newCf.type,
        obligatoire: newCf.obligatoire, visible_liste: newCf.visible_liste,
        options: newCf.type === 'choice'
          ? newCf.options.split(',').map(o => o.trim()).filter(Boolean) : null,
      })
      setNewCf({
        libelle: '', type: 'text', options: '', obligatoire: false,
        visible_liste: false,
      })
      loadCfDefs(cfModule)
    } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const versSaisieCf = (d) => ({
    libelle: d.libelle, type: d.type, obligatoire: !!d.obligatoire,
    visible_liste: !!d.visible_liste,
    options: Array.isArray(d.options) ? d.options.join(', ') : '',
  })
  // L809/L811/L812 — ouvre/ferme l'éditeur inline d'un champ existant.
  const openCfEdit = (d) => {
    setCfEditId(d.id)
    setCfEdit(versSaisieCf(d))
    setCfEditDepart(versSaisieCf(d))
    poserRefus('cf-', {})
  }
  const cancelCfEdit = () => { setCfEditId(null); setCfEdit(null) }
  const saveCfEdit = async (d) => {
    const libelle = (cfEdit?.libelle || '').trim()
    if (!libelle) return
    try {
      const changes = await ecritureSure({
        lire: async () => {
          const actuel = (await toutesLesPages(p => customFieldsApi.getDefs(cfModule, p))).find(x => x.id === d.id)
          return actuel && versSaisieCf(actuel)
        },
        lu: cfEditDepart, saisi: cfEdit,
        noms: { libelle: 'Libellé', type: 'Type', options: 'Options', obligatoire: 'Obligatoire', visible_liste: 'Visible dans la liste' },
      })
      if (!changes) return
      // Le code (clé JSON) n'est jamais renvoyé : protégé serveur (L814).
      await customFieldsApi.saveDef(d.id, {
        libelle, type: cfEdit.type, obligatoire: cfEdit.obligatoire,
        visible_liste: cfEdit.visible_liste,
        options: cfEdit.type === 'choice'
          ? cfEdit.options.split(',').map(o => o.trim()).filter(Boolean) : null,
      })
      cancelCfEdit()
      loadCfDefs(cfModule)
    } catch (e) { poserRefus('cf-', { libelle: frenchError(e, 'Modification impossible.'), ...erreursDeReponse(e) }) }
  }
  // L810 — bascule actif/inactif sans perdre custom_data.
  const toggleCfActif = async (d) => {
    try {
      await customFieldsApi.saveDef(d.id, { actif: !d.actif })
      loadCfDefs(cfModule)
    } catch (e) { toastErreurNonAffichee(e, 'Modification impossible.') }
  }
  // L813 — réordonne le champ d'un cran (haut/bas) et persiste l'ordre.
  const moveCf = async (d, dir) => {
    const ordered = [...cfDefs]
    const i = ordered.findIndex(x => x.id === d.id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= ordered.length) return
    ;[ordered[i], ordered[j]] = [ordered[j], ordered[i]]
    setCfDefs(ordered)
    try {
      await customFieldsApi.reorder(ordered.map(x => x.id))
      loadCfDefs(cfModule)
    } catch (e) { toastErreurNonAffichee(e, 'Réordonnancement impossible.') }
  }
  const delCf = async (d) => {
    if (!(await confirmerSuppression({ title: `Supprimer le champ « ${d.libelle} » ?` }))) return
    try { await customFieldsApi.deleteDef(d.id); loadCfDefs(cfModule) }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  const slugify = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

  const lireNiveaux = () => toutesLesPages((params) => ventesApi.getNiveauxRelance(params))
  const loadNiveaux = () => {
    suivre('niveaux', lireNiveaux()
      .then(lus => { setNiveaux(lus); setNiveauxLus(lus) }))
  }
  const loadTags = () => suivre('tags', toutesLesPages((params) => crmApi.getTags(params))
    .then(setTags))
    .finally(() => setRefDone('tags'))
  const loadMotifs = () => suivre('motifs', toutesLesPages((params) => crmApi.getMotifsPerte(params))
    .then(setMotifs))
    .finally(() => setRefDone('motifs'))
  const loadMessages = () => suivre('messages', parametresApi.getMessages()
    .then(r => { setMessages(r.data); setMessagesLus(r.data) }))
  const loadAssignables = () => suivre('assignables', crmApi.getAssignableUsers()
    .then(r => setAssignables(r.data)))

  useEffect(() => { dispatch(fetchProfile()) }, [dispatch])
  useListesParOnglet(tab, search, {
    categories: () => suivre('categories', parLeStore(dispatch(fetchCategories()))),
    fournisseurs: () => suivre('fournisseurs', parLeStore(dispatch(fetchFournisseurs()))),
    assignables: canListAssignables ? loadAssignables : null,
    niveaux: () => (peutLireVentes ? loadNiveaux() : refuserLecture('niveaux')),
    tags: () => (peutLireCrm ? loadTags() : refuserLecture('tags')),
    motifs: () => (peutLireCrm ? loadMotifs() : refuserLecture('motifs')),
    canaux: () => (peutLireCrm ? loadCanaux() : refuserLecture('canaux')),
    messages: loadMessages,
    typesItv: peutLireChantiers ? loadTypesItv : null,
    checklist: peutLireChantiers ? loadChecklistEtapes : null,
    marques: loadMarques,
    cf: () => loadCfDefs('lead'),
    numerotation: loadNumberingPreview,
  })

  const addCanal = async () => {
    const libelle = newCanal.trim()
    if (!libelle) return
    try {
      await crmApi.saveCanal(null, { cle: slugify(libelle), libelle })
      setNewCanal(''); loadCanaux()
    } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const nomCanal = nomDeLigne('libelle', p => crmApi.getCanaux(p), (id, x) => crmApi.saveCanal(id, x), loadCanaux)
  const delCanal = async (c) => {
    if (!(await confirmerSuppression({ title: `Supprimer le canal « ${c.libelle} » ?` }))) return
    try { await crmApi.deleteCanal(c.id); loadCanaux() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  // L778 — archiver/réactiver un canal (préserve l'historique des leads).
  const archiveCanal = async (c) => {
    try { await crmApi.saveCanal(c.id, { archived: !c.archived }); loadCanaux() }
    catch (e) { toastErreurNonAffichee(e, 'Action impossible.') }
  }
  const addType = async () => {
    const libelle = newType.trim()
    if (!libelle) return
    try {
      await installationsApi.saveTypeIntervention(null, { cle: slugify(libelle), libelle })
      setNewType(''); loadTypesItv()
    } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const nomType = nomDeLigne('libelle', p => installationsApi.getTypesIntervention(p), (id, x) => installationsApi.saveTypeIntervention(id, x), loadTypesItv)
  const delType = async (t) => {
    if (!(await confirmerSuppression({ title: `Supprimer le type « ${t.libelle} » ?` }))) return
    try { await installationsApi.deleteTypeIntervention(t.id); loadTypesItv() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  const addMarque = async () => {
    const nom = newMarque.trim()
    if (!nom) return
    try { await stockApi.saveMarque(null, { nom }); setNewMarque(''); loadMarques() }
    catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const delMarque = async (m) => {
    if (!(await confirmerSuppression({ title: `Supprimer la marque « ${m.nom} » ?` }))) return
    try { await stockApi.deleteMarque(m.id); loadMarques() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }

  const setMsgField = (cle, key, val) => {
    poserRefus(`message-${cle}-`, {})
    setMessages(ms => ms.map(m => (m.cle === cle ? { ...m, [key]: val } : m)))
  }
  const saveMessage = async (m) => {
    try {
      const lu = messagesLus.find(x => x.cle === m.cle)
      const changes = champsChanges(lu, m, Object.keys(NOMS_MESSAGE))
      const actuel = (await parametresApi.getMessages()).data.find(x => x.cle === m.cle)
      const conflits = champsEnConflit(changes, lu, actuel)
        .map(c => ({ quoi: NOMS_MESSAGE[c], serveur: actuel[c] }))
      if (!(await confirmerConflits(conflits, confirmerAction))) return
      await parametresApi.saveMessage({ cle: m.cle, ...changes })
      const garde = x => (x.cle === m.cle ? { ...x, ...actuel, ...changes } : x)
      setMessages(ms => ms.map(garde))
      setMessagesLus(ms => ms.map(garde))
      setMsgSavedCle(m.cle)
      setTimeout(() => setMsgSavedCle(null), 2500)
    } catch (e) {
      poserRefus(`message-${m.cle}-`, { corps_fr: frenchError(e, 'Enregistrement impossible.'), ...erreursDeReponse(e) })
    }
  }
  // L776 — réinitialiser un modèle WhatsApp au texte par défaut (endpoint reset).
  const resetMessage = async (m) => {
    if (!(await confirmerAction({
      title: `Remettre le texte d'origine de « ${m.label} » ?`,
      description: "Vos textes en français et en darija seront remplacés. L'ancien texte reste lisible dans l'historique des réglages.",
      confirmLabel: 'Remettre', destructive: false,
    }))) return
    try {
      const r = await parametresApi.saveMessage({ cle: m.cle, reset: true })
      setMessages(ms => ms.map(x => (x.cle === m.cle
        ? { ...x, corps_fr: r.data.corps_fr, corps_darija: r.data.corps_darija } : x)))
      setMessagesLus(ms => ms.map(x => (x.cle === m.cle
        ? { ...x, corps_fr: r.data.corps_fr, corps_darija: r.data.corps_darija } : x)))
      setMsgSavedCle(m.cle)
      setTimeout(() => setMsgSavedCle(null), 2500)
    } catch (e) {
      toastErreurNonAffichee(e, "Texte d'origine non remis.")
    }
  }

  const addTag = async () => {
    const nom = newTag.trim()
    if (!nom) return
    try { await crmApi.saveTag(null, { nom }); setNewTag(''); loadTags() } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const nomTag = nomDeLigne('nom', p => crmApi.getTags(p), (id, x) => crmApi.saveTag(id, x), loadTags)
  // L781 — couleur d'une étiquette (color-picker), persistée immédiatement.
  const setTagColor = async (t, couleur) => {
    setTags(ts => ts.map(x => (x.id === t.id ? { ...x, couleur } : x)))
    try { await crmApi.saveTag(t.id, { couleur }) } catch (e) { toastErreurNonAffichee(e, 'Changement de couleur impossible.') }
  }
  const delTag = async (t) => {
    if (!(await confirmerSuppression({ title: `Supprimer l'étiquette « ${t.nom} » ?` }))) return
    // L780 — la suppression est bloquée (409) si l'étiquette est utilisée :
    // on remonte le message serveur (qui propose l'archivage).
    try { await crmApi.deleteTag(t.id); loadTags() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  // L778 — archiver/réactiver une étiquette.
  const archiveTag = async (t) => {
    try { await crmApi.saveTag(t.id, { archived: !t.archived }); loadTags() }
    catch (e) { toastErreurNonAffichee(e, 'Action impossible.') }
  }
  const addMotif = async () => {
    const nom = newMotif.trim()
    if (!nom) return
    try { await crmApi.saveMotifPerte(null, { nom }); setNewMotif(''); loadMotifs() } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
  }
  const nomMotif = nomDeLigne('nom', p => crmApi.getMotifsPerte(p), (id, x) => crmApi.saveMotifPerte(id, x), loadMotifs)
  const delMotif = async (m) => {
    if (!(await confirmerSuppression({ title: `Supprimer le motif « ${m.nom} » ?` }))) return
    // L779 — bloqué (409) si le motif est utilisé : on remonte le message
    // serveur (qui propose l'archivage).
    try { await crmApi.deleteMotifPerte(m.id); loadMotifs() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  // L778 — archiver/réactiver un motif de perte.
  const archiveMotif = async (m) => {
    try {
      await crmApi.saveMotifPerte(m.id, { archived: !m.archived }); loadMotifs()
    } catch (e) { toastErreurNonAffichee(e, 'Action impossible.') }
  }

  const setNiveau = (id, key, val) => {
    poserRefus(`niveau-${id}-${key}`, {})
    setNiveaux(ns => ns.map(n => (n.id === id ? { ...n, [key]: val } : n)))
  }

  const saveNiveaux = async () => {
    // ERR63 — on ne « swallow » plus les échecs : chaque ligne est tentée
    // (allSettled, donc une ligne en échec ne rejette pas les autres déjà
    // enregistrées) et toute défaillance est remontée en français.
    setNiveauxError('')
    const lu = (n) => niveauxLus.find(l => l.id === n.id)
    const changes = (n) => champsChanges(lu(n), {
      ...n, delai_jours: n.delai_jours === '' ? '' : Number(n.delai_jours), message: n.message || '',
    }, ['nom', 'delai_jours', 'message'])
    const aEnvoyer = niveaux.filter(n => Object.keys(changes(n)).length > 0)
    const horsBornes = aEnvoyer.filter(n => !(Number.isInteger(Number(n.delai_jours))
      && String(n.delai_jours).trim() !== '' && Number(n.delai_jours) >= 0))
    if (horsBornes.length > 0) {
      horsBornes.forEach(n => poserRefus(`niveau-${n.id}-`, { delai_jours: 'Jours de retard : un nombre entier, 0 ou plus.' }))
      setNiveauxError('Rien n’est enregistré. Corrigez le champ signalé.')
      return
    }
    let serveur
    try { serveur = await lireNiveaux() } catch {
      setNiveauxError('Échec de l’enregistrement des niveaux. Réessayez.')
      return
    }
    const conflits = aEnvoyer.flatMap(n => {
      const actuel = serveur.find(x => x.id === n.id)
      return champsEnConflit(changes(n), lu(n), actuel)
        .map(c => ({ quoi: `${NOMS_NIVEAU[c]} du niveau ${n.ordre}`, serveur: actuel[c] }))
    })
    if (!(await confirmerConflits(conflits, confirmerAction))) return
    const results = await Promise.allSettled(
      aEnvoyer.map(n => ventesApi.saveNiveauRelance(n.id, changes(n))))
    const failed = aEnvoyer.filter((n, i) => results[i].status === 'rejected')
    if (failed.length > 0) {
      aEnvoyer.forEach((n, i) => poserRefus(`niveau-${n.id}-`, erreursDeReponse(results[i].reason)))
      // TP-39 — relire effacerait la saisie refusée : seuls les niveaux acceptés
      // deviennent la référence, les autres restent « non enregistrés ».
      setNiveauxLus(lus => lus.map(l =>
        niveaux.find(n => n.id === l.id && !failed.includes(n)) ?? l))
      const noms = failed.map(n => `« ${n.nom} »`).join(', ')
      setNiveauxError(
        failed.length === aEnvoyer.length
          ? (results.some(r => r.reason?.response?.status < 500)
            ? 'Rien n’est enregistré. Corrigez le champ signalé.'
            : 'Échec de l’enregistrement des niveaux. Réessayez.')
          : `Niveau(x) non enregistré(s) : ${noms}. Les autres ont bien été sauvegardés.`)
      return
    }
    loadNiveaux()
    setNiveauxSaved(true)
    setTimeout(() => setNiveauxSaved(false), 3000)
  }
  // L767 — ajout/suppression d'un niveau de relance depuis la carte.
  const addNiveau = async () => {
    const ordre = niveaux.length
    try {
      const { data } = await ventesApi.saveNiveauRelance(null, {
        nom: `Niveau ${ordre + 1}`, delai_jours: 7, ordre, message: '',
      })
      loadNiveaux()
      return data?.id
    } catch (e) { toastErreurNonAffichee(e, 'Ajout impossible.') }
    return undefined
  }
  const delNiveau = async (n) => {
    if (!(await confirmerSuppression({ title: `Supprimer le niveau « ${n.nom} » ?` }))) return
    try { await ventesApi.deleteNiveauRelance(n.id); loadNiveaux() }
    catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') }
  }
  // L768 — crée les niveaux par défaut (J+7 / J+15 / J+30) quand il n'y en a pas.
  const seedNiveaux = async () => {
    try { await ventesApi.seedNiveauxRelance(); loadNiveaux() }
    catch (e) { toastErreurNonAffichee(e, 'Création impossible.') }
  }

  // VX169 — garde de navigation IN-APP : snapshot pris à chaque resynchro
  // depuis `profile` (montage ET après un enregistrement réussi qui refetch
  // le profil — la garde s'éteint alors naturellement, saisie sauvegardée).
  const [initialSnapshot, setInitialSnapshot] = useState(null)
  const dirty = initialSnapshot != null
    && listerChangements(comparable(initialSnapshot), comparable(form)).length > 0
  // M-8 — chaque onglet déclare sa saisie au registre : quitter la page avertit
  // pour tous, pas seulement pour le formulaire principal.
  useNavigationGuard(isAnyFormDirty)
  // TP-08 — fermeture ou rechargement : le formulaire, et les saisies des
  // blocs dont l'état vit ici (messages, niveaux, champ personnalisé ouvert).
  const messageModifie = (m) => {
    const lu = messagesLus.find(x => x.cle === m.cle)
    return lu != null
      && (lu.corps_fr !== m.corps_fr || lu.corps_darija !== m.corps_darija)
  }
  const niveauxModifies = JSON.stringify(niveaux) !== JSON.stringify(niveauxLus)
  const cfModifie = cfEdit != null && Object.keys(champsChanges(cfEditDepart, cfEdit)).length > 0
  useDirtyGuard(dirty
    || messages.some(messageModifie) || niveauxModifies || cfModifie)
  // APAR74 — saisie de l'utilisateur mise de côté le temps de relire le profil
  // serveur après un 409 ; la resynchro ci-dessous la ré-applique par-dessus.
  const saisieARetablir = useRef(null)

  useEffect(() => {
    // Synchronisation du formulaire avec le profil chargé depuis le store
    if (!profile) return
    // APAR39 — aucun défaut NUMÉRIQUE recopié ici : la valeur vient de
    // `GET /parametres/` (le serveur a ses défauts) ; absente = vide.
    const next = {
      nom:               profile.nom               ?? '',
      adresse:           profile.adresse           ?? '',
      email:             profile.email             ?? '',
      telephone:         profile.telephone         ?? '',
      siret:             profile.siret             ?? '',
      tva_intra:         profile.tva_intra         ?? '',
      rib:               profile.rib               ?? '',
      banque:            profile.banque            ?? '',
      capital_social:    profile.capital_social    ?? '',
      forme_juridique:   profile.forme_juridique   ?? '',
      instructions_paiement: profile.instructions_paiement ?? '',
      conditions_generales:  profile.conditions_generales  ?? '',
      ice:               profile.ice               ?? '',
      identifiant_fiscal: profile.identifiant_fiscal ?? '',
      rc:                profile.rc                ?? '',
      patente:           profile.patente           ?? '',
      cnss:              profile.cnss              ?? '',
      couleur_principale: profile.couleur_principale ?? '#1d4ed8',
      responsable_defaut_leads: profile.responsable_defaut_leads ?? '',
      default_installer: profile.default_installer ?? '',
      // CIQ225 — les jalons EFFECTIFS servis par le profil (réglage société, sinon
      // défaut serveur) priment : plus de pourcentages recopiés côté écran.
      payment_terms: { ...DEFAULT_PAYMENT_TERMS, ...(profile.payment_terms || {}),
                       ...(profile.payment_terms_effectifs || {}) },
      quote_validity_days: profile.quote_validity_days ?? '',
      agricole_pump_hours: profile.agricole_pump_hours ?? '',
      // AGR108 — vide reste vide (aucun repli numérique).
      ...formReglagesPompage(profile),
      reperes_energie_agricole: formReperes(profile),
      // CIQ106 — forfaits C&I et bande interne prix/kWc, relus TELS QUE le
      // serveur les sert (CIQ105) : sans cette relecture, une saisie partielle
      // écraserait les autres prestations au PATCH.
      forfaits_ci: profile.forfaits_ci ?? {},
      bande_prix_kwc_ci: profile.bande_prix_kwc_ci ?? null,
      [CHAMP_ECART_RECETTE]: profile[CHAMP_ECART_RECETTE] ?? '',
      delai_visite_technique: profile.delai_visite_technique ?? '',
      delai_installation: profile.delai_installation ?? '',
      doc_prefixes: { ...DEFAULT_PREFIXES, ...(profile.doc_prefixes || {}) },
      doc_numbering: Object.fromEntries(Object.keys(DEFAULT_NUMBERING).map(k => [
        k, { ...DEFAULT_NUMBERING[k], ...((profile.doc_numbering || {})[k] || {}) },
      ])),
      tva_standard: profile.tva_standard ?? '',
      tva_panneaux: profile.tva_panneaux ?? '',
      onee_tarif_kwh: profile.onee_tarif_kwh ?? '',
      productible_kwh_kwc: profile.productible_kwh_kwc ?? '',
      discount_approval_threshold: profile.discount_approval_threshold ?? '',
      // CIQ639 — surcharges 82-21 et réglages C&I : vide = '' (aucun défaut).
      ...formReglagesCi(profile),
      rendement_global: profile.rendement_global ?? '',
      prix_cible_kwc_defaut: profile.prix_cible_kwc_defaut ?? '',
      remise_max_pct: profile.remise_max_pct ?? '',
      commission_mode: profile.commission_mode ?? 'off',
      commission_valeur: profile.commission_valeur ?? '',
      referral_enabled: profile.referral_enabled ?? false,
      referral_reward: profile.referral_reward ?? '',
      // WR12 — FG28 (SLA) + N105 (DGI) exposés en Paramètres.
      lead_sla_hours: profile.lead_sla_hours ?? '',
      dgi_export_actif: profile.dgi_export_actif ?? false,
      // MRY28/MRY8 — fenêtres de contact (message ≠ appel, 07/09/2026).
      heure_depart_depot: profile.heure_depart_depot ?? '',
      message_heure_debut: profile.message_heure_debut ?? '08:30',
      appel_heure_debut: profile.appel_heure_debut ?? '09:00',
      appel_heure_fin: profile.appel_heure_fin ?? '20:00',
      vendredi_pause_debut: profile.vendredi_pause_debut ?? '11:30',
      vendredi_pause_fin: profile.vendredi_pause_fin ?? '15:00',
      ramadan_debut: profile.ramadan_debut ?? '',
      ramadan_fin: profile.ramadan_fin ?? '',
      ramadan_appel_debut: profile.ramadan_appel_debut ?? '10:00',
      ramadan_appel_fin: profile.ramadan_appel_fin ?? '14:00',
      premier_contact_objectif_min: profile.premier_contact_objectif_min ?? '',
      // XSAL11 — round-robin équilibré des leads entrants (OFF par défaut).
      round_robin_leads_actif: profile.round_robin_leads_actif ?? false,
      round_robin_plafond_leads_ouverts:
        profile.round_robin_plafond_leads_ouverts ?? '',
      // FG22 — politique de sécurité (défauts inertes).
      password_min_length: profile.password_min_length ?? '',
      password_require_complexity: profile.password_require_complexity ?? false,
      lockout_max_attempts: profile.lockout_max_attempts ?? '',
      lockout_duration_minutes: profile.lockout_duration_minutes ?? '',
      password_expiry_days: profile.password_expiry_days ?? '',
      // FG26 — rétention RGPD du journal d'audit.
      audit_retention_days: profile.audit_retention_days ?? '',
      // ZSTK13 — capacités stock (True = comportement actuel inchangé).
      stock_lots_series_actif: profile.stock_lots_series_actif ?? true,
      stock_colisage_actif: profile.stock_colisage_actif ?? true,
      stock_scan_actif: profile.stock_scan_actif ?? true,
    }
    /* eslint-disable react-hooks/set-state-in-effect -- resynchro depuis `profile` (D-ENF22) */
    setInitialSnapshot(next)
    setForm({ ...next, ...saisieARetablir.current })
    saisieARetablir.current = null
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [profile])

  useEffect(() => {
    if (saveSuccess) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- feedback de sauvegarde temporisé (D-ENF22)
      setSaved(true)
      const t = setTimeout(() => { dispatch(clearSaveSuccess()); setSaved(false) }, 3000)
      return () => clearTimeout(t)
    }
  }, [saveSuccess, dispatch])

  // Le libellé que la personne a sous les yeux, pour la barre d'enregistrement.
  const [libelles, setLibelles] = useState(NOMS_GROUPES)
  const set = (e) => {
    const { name, type, checked, value, labels } = e.target
    const libelle = labels?.[0]?.textContent?.trim()
    if (libelle) setLibelles(p => (p[name] === libelle ? p : { ...p, [name]: libelle }))
    // FG22 — gère aussi les cases à cocher (booléens) sans changer le reste.
    setForm(p => ({ ...p, [name]: type === 'checkbox' ? checked : value }))
  }
  const setPT = (mode, key, val) => setForm(p => ({
    ...p, payment_terms: { ...p.payment_terms,
      [mode]: { ...p.payment_terms[mode], [key]: val } } }))
  const setPrefix = (key, val) => setForm(p => ({
    ...p, doc_prefixes: { ...p.doc_prefixes, [key]: val } }))
  const setNumbering = (key, field, val) => setForm(p => ({
    ...p, doc_numbering: {
      ...p.doc_numbering,
      [key]: { ...(p.doc_numbering?.[key] || DEFAULT_NUMBERING[key]), [field]: val },
    } }))
  // Aperçu du prochain numéro (L770/L786). Quand le serveur a renvoyé le vrai
  // prochain numéro (séquence réelle la plus haute + 1) ET que les réglages de
  // numérotation N'ONT PAS été modifiés localement (mêmes préfixe/largeur/
  // période que le profil enregistré), on l'affiche tel quel. Dès que l'utilisateur
  // édite un de ces réglages, on retombe sur l'aperçu calculé (au n°1) car le
  // « seau » de numérotation change avec le préfixe/période.
  const numberingUnchanged = (key) => {
    const sp = profile?.doc_prefixes?.[key] ?? DEFAULT_PREFIXES[key]
    const sn = { ...DEFAULT_NUMBERING[key], ...((profile?.doc_numbering || {})[key] || {}) }
    const fp = form.doc_prefixes?.[key] ?? DEFAULT_PREFIXES[key]
    const fn = form.doc_numbering?.[key] || DEFAULT_NUMBERING[key]
    return String(sp) === String(fp)
      && Number(sn.padding) === Number(fn.padding)
      && (sn.reset || 'monthly') === (fn.reset || 'monthly')
  }
  const numberingPreview = (key) => {
    if (numberingNext?.[key] && numberingUnchanged(key)) return numberingNext[key]
    const px = String(form.doc_prefixes?.[key] || DEFAULT_PREFIXES[key] || key)
    const pad = Math.max(1, Number(form.doc_numbering?.[key]?.padding) || 4)
    const reset = form.doc_numbering?.[key]?.reset || 'monthly'
    const now = new Date()
    const yyyy = String(now.getFullYear())
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const seg = reset === 'yearly' ? yyyy : reset === 'none' ? '' : `${yyyy}${mm}`
    const num = '1'.padStart(pad, '0')
    return seg ? `${px}-${seg}-${num}` : `${px}-${num}`
  }

  const handleSave = (e) => {
    e.preventDefault()
    // Un seul <form> couvre tous les onglets : un bouton sans `type`, la touche
    // Entrée ou un dialogue (portail React) d'une section qui s'enregistre
    // elle-même ne doit jamais écrire le profil de la société.
    if (saveModelForTab(tab) !== 'form') return
    enregistrerProfil()
  }

  const enregistrerProfil = () => {
    // APAR16 — le payload est construit par la MÊME coercition pour l'état
    // chargé (`initialSnapshot`) et pour la saisie : seuls les champs dont la
    // valeur envoyée diffère partent, avec l'`updated_at` lu au chargement
    // (verrou optimiste serveur → 409 si quelqu'un a écrit entre-temps).
    const construire = (f) => {
      // L769 — taux de TVA : on PRÉSERVE la valeur tapée (y compris un 0
      // délibéré) et on transmet le vide tel quel (le serveur le rejette avec
      // une erreur claire au lieu d'un re-snap silencieux à 20/10).
      const keepNum = (v) => (v === '' || v == null ? v : Number(v))
      // Coercition douce : pourcentages en nombres ; FK '' → null.
      const pt = {}
      for (const mode of Object.keys(f.payment_terms || {})) {
        const t = f.payment_terms[mode]
        pt[mode] = payloadTermes(t)
      }
      // Coercition de la numérotation (D3) : largeur en nombre, période valide.
      const dn = {}
      for (const k of Object.keys(f.doc_numbering || {})) {
        const e = f.doc_numbering[k] || {}
        dn[k] = {
          // APAR39 — largeur tapée telle quelle (le serveur juge).
          padding: keepNum(e.padding),
          reset: ['monthly', 'yearly', 'none'].includes(e.reset) ? e.reset : 'monthly',
        }
      }
      const payload = {
        ...f,
        responsable_defaut_leads: f.responsable_defaut_leads === ''
          ? null : f.responsable_defaut_leads,
        default_installer: f.default_installer === ''
          ? null : f.default_installer,
        payment_terms: pt,
        doc_numbering: dn,
        // APAR39 — valeurs TAPÉES telles quelles (vide → vide, refusé par le
        // serveur sous le champ) : plus aucun `Number(x) || défaut`.
        quote_validity_days: keepNum(f.quote_validity_days),
        agricole_pump_hours: keepNum(f.agricole_pump_hours),
        // AGR108 — un champ pompage vidé part `null`, jamais un chiffre.
        ...payloadReglagesPompage(f),
        // AGR209 — un repère vidé part vide (null), jamais 50 / 128.
        reperes_energie_agricole: payloadReperes(f.reperes_energie_agricole),
        // AGR607 — vide = null (écart affiché sans verdict) ; tapé = tel quel.
        [CHAMP_ECART_RECETTE]: nombreOuNull(f[CHAMP_ECART_RECETTE]),
        // Q5 — chaine VIDE conservee telle quelle : elle SIGNIFIE
        // « ne pas afficher ce delai », ce n'est pas une valeur manquante.
        delai_visite_technique: (f.delai_visite_technique ?? '').trim(),
        delai_installation: (f.delai_installation ?? '').trim(),
        tva_standard: keepNum(f.tva_standard),
        tva_panneaux: keepNum(f.tva_panneaux),
        onee_tarif_kwh: keepNum(f.onee_tarif_kwh),
        // AMOT64 — vide = PVGIS de la ville (NULL), jamais une sentinelle.
        productible_kwh_kwc: f.productible_kwh_kwc === '' || f.productible_kwh_kwc == null ? null : Number(f.productible_kwh_kwc),
        discount_approval_threshold: f.discount_approval_threshold === '' ? null : Number(f.discount_approval_threshold),
        // CIQ639 — vide = null (seuil des textes / non engagé), tapé = tel quel.
        ...payloadReglagesCi(f),
        rendement_global: keepNum(f.rendement_global),
        prix_cible_kwc_defaut: f.prix_cible_kwc_defaut === '' ? null : Number(f.prix_cible_kwc_defaut),
        remise_max_pct: f.remise_max_pct === '' ? null : Number(f.remise_max_pct),
        commission_mode: ['off', 'pct_devis', 'par_kwc'].includes(f.commission_mode) ? f.commission_mode : 'off',
        commission_valeur: f.commission_valeur === '' ? null : Number(f.commission_valeur),
        referral_enabled: !!f.referral_enabled,
        referral_reward: f.referral_reward === '' ? null : Number(f.referral_reward),
        // WR12/FG28 — SLA premier contact (heures) : entier ≥ 0, 0 = désactivé.
        // APAR39 — un champ vidé n'envoie plus 0 (SLA désactivé) en silence.
        lead_sla_hours: keepNum(f.lead_sla_hours),
        // MRY28/MRY8 — fenêtres de contact : dates Ramadan vides = null (jamais
        // une période devinée), heures conservées telles quelles (« HH:MM »).
        heure_depart_depot: f.heure_depart_depot || null,
        message_heure_debut: f.message_heure_debut || '08:30',
        appel_heure_debut: f.appel_heure_debut || '09:00',
        appel_heure_fin: f.appel_heure_fin || '20:00',
        vendredi_pause_debut: f.vendredi_pause_debut || '11:30',
        vendredi_pause_fin: f.vendredi_pause_fin || '15:00',
        ramadan_debut: f.ramadan_debut || null,
        ramadan_fin: f.ramadan_fin || null,
        ramadan_appel_debut: f.ramadan_appel_debut || '10:00',
        ramadan_appel_fin: f.ramadan_appel_fin || '14:00',
        premier_contact_objectif_min: keepNum(f.premier_contact_objectif_min),
        // XSAL11 — round-robin équilibré des leads entrants.
        round_robin_leads_actif: !!f.round_robin_leads_actif,
        round_robin_plafond_leads_ouverts: keepNum(f.round_robin_plafond_leads_ouverts),
        // ZSTK13 — capacités stock (booléens simples, jamais désactivées
        // silencieusement).
        stock_lots_series_actif: f.stock_lots_series_actif !== false,
        stock_colisage_actif: f.stock_colisage_actif !== false,
        stock_scan_actif: f.stock_scan_actif !== false,
      }
      // WR12 — réglages SENSIBLES : ne les transmettre que si l'utilisateur est
      // autorisé (admin). Un rôle non autorisé ne les voit pas et ne peut donc
      // pas les modifier ; on les retire du payload par sécurité (défense en
      // profondeur — le backend reste l'autorité).
      if (canManageSensitive) {
        payload.commission_mode = ['off', 'pct_devis', 'par_kwc']
          .includes(f.commission_mode) ? f.commission_mode : 'off'
        payload.commission_valeur = f.commission_valeur === ''
          ? null : Number(f.commission_valeur)
        payload.dgi_export_actif = !!f.dgi_export_actif
      } else {
        delete payload.commission_mode
        delete payload.commission_valeur
        delete payload.dgi_export_actif
      }
      return payload
    }
    dispatch(saveProfile(diffProfilePayload(
      construire(initialSnapshot ?? form), construire(form),
      // APAR73 — le verrou rangé à part suit les écritures instantanées.
      verrouUpdatedAt ?? profile?.updated_at)))
  }

  // APAR74 — bandeau 409 : relit le profil serveur en gardant les champs que
  // l'utilisateur avait modifiés ; l'enregistrement suivant porte le nouvel
  // `updated_at` (posé par `fetchProfile`).
  const rechargerDepuisServeur = () => {
    saisieARetablir.current = diffProfilePayload(initialSnapshot ?? {}, form)
    dispatch(fetchProfile()).then((action) => {
      if (fetchProfile.rejected.match(action)) saisieARetablir.current = null
    })
  }

  const accent = form.couleur_principale || '#1d4ed8'
  // Le bouton d'enregistrement du profil n'apparaît que sur les onglets qui
  // portent des champs du profil (les autres réglages s'enregistrent seuls).
  const showSave = saveModelForTab(tab) === 'form'
  const reserveDirection = !canManageSensitive && TABS_ADMINISTRATEUR.includes(tab)
  const lectureSeule = reserveDirection || (!canModifier && TABS_ECRITURE_PARAMETRES.includes(tab))

  // AERR169 — écran d'attente seulement tant qu'AUCUN profil n'est là : une relecture
  // (revisite, 409) ne démonte plus les sections (sinon chaque panneau relit et alerte deux fois).
  if (!profile && (loading || !erreurLecture)) return (
    <div className="flex min-h-[200px] items-center justify-center gap-3 text-sm text-muted-foreground">
      <Spinner className="size-5 text-primary" />
      Chargement…
    </div>
  )

  // Bouton d'enregistrement du profil. Le NOM ACCESSIBLE reste exactement
  // « Enregistrer » (contrat e2e) : pendant l'envoi le bouton est désactivé et
  // affiche un spinner, l'état « Enregistré ! » n'apparaît qu'après succès.
  const boutonProfil = (props) => (
    <Button {...props} loading={saving}
      variant={saved ? 'success' : 'default'}>
      {saving ? 'Enregistrement…' : saved ? (
        <><CheckCircle2 className="size-4" aria-hidden="true" /> Enregistré !</>
      ) : (
        <><Save className="size-4" aria-hidden="true" /> Enregistrer</>
      )}
    </Button>
  )
  // TP-38 — le bouton n'existe qu'à partir du premier changement, une seule
  // fois, dans la barre collée en bas. L'onglet Stock écrit par `type="button"` :
  // ses référentiels (marques…) ne doivent jamais soumettre le formulaire.
  const aEnregistrer = (showSave || tab === 'stock') && canModifier
    && (dirty || saving || saved)

  const changements = aEnregistrer && dirty && initialSnapshot
    ? listerChangements(comparable(initialSnapshot), comparable(form), libelles)
      .map(c => (SANS_VALEUR.includes(c.cle) ? { ...c, avant: null, apres: null } : c))
    : []
  // Ces deux champs disent déjà leur refus eux-mêmes, à côté de leur détail.
  const { payment_terms: _pt, [CHAMP_ECART_RECETTE]: _er, ...erreursProfil } = { ...erreursDeReponse(error), ...refusLignes }
  const valeursAvant = Object.fromEntries(changements.map(c => [c.cle, c.avant]))

  // Tout l'état + tous les handlers passés tels quels aux sections. Chaque
  // section ne destructure que ce dont elle a besoin ; comme le sac contient
  // tout, aucune prop ne peut être oubliée silencieusement.
  const ctx = {
    profile, form, set, setForm, accent, uploading, dispatch,
    // Ce qui est enregistré : un bloc replié sait dire « À enregistrer ».
    formLu: initialSnapshot,
    canManageSensitive,
    // AGR607 — refus 400 du profil (`{champ: [msg]}`), affiché sous le champ.
    profileError: error,
    categories, fournisseurs,
    assignables,
    niveaux, niveauxModifies, setNiveau, saveNiveaux, niveauxSaved, niveauxError, addNiveau, delNiveau, seedNiveaux,
    tags, newTag, setNewTag, addTag, nomTag, delTag, archiveTag, setTagColor,
    motifs, newMotif, setNewMotif, addMotif, nomMotif, delMotif, archiveMotif,
    messages, messageModifie, setMsgField, saveMessage, resetMessage, msgSavedCle,
    canaux, newCanal, setNewCanal, addCanal, nomCanal, delCanal, archiveCanal,
    refLoading,
    echecs,
    relire: {
      assignables: loadAssignables, canaux: loadCanaux, tags: loadTags,
      motifs: loadMotifs, typesItv: loadTypesItv, checklist: loadChecklistEtapes,
      marques: loadMarques, cf: () => loadCfDefs(cfModule), niveaux: loadNiveaux,
      messages: loadMessages, numerotation: loadNumberingPreview,
    },
    typesItv, newType, setNewType, addType, nomType, delType,
    checklistEtapes,
    marques, newMarque, setNewMarque, addMarque, delMarque,
    cfModule, setCfModule, cfDefs, newCf, setNewCf, addCf, delCf, loadCfDefs,
    cfEditId, cfEdit, cfModifie, setCfEdit, openCfEdit, cancelCfEdit, saveCfEdit,
    toggleCfActif, moveCf,
    setPT, setPrefix, setNumbering, numberingPreview,
  }

  // ── L790 — recherche de réglage (saute à l'onglet correspondant). Rendue en
  //    tête de la sidebar (VX35) ; sa logique — searchSettings, jumpToTab — est
  //    inchangée. ──
  // TP-26 — un résultat par réglage trouvé, sinon un par section.
  // Un prix réservé n'a pas de champ à l'écran : le résultat n'irait nulle part.
  const affiche = (champ) => accesMontant === 'visible' || !/^#pe-(ci|bande-ci)-/.test(champ)
  const lignesRecherche = searchResults.flatMap((r) => {
    if (!r.champs.some(affiche)) return [{ ...r, id: r.tab }]
    return r.champs.filter(affiche).map((champ) => ({
      ...r, champ, id: r.tab + champ,
      reglage: estUnReglage(champ)
        ? lireReglage(champ, { form, assignables, niveaux }, { montant: accesMontant, admin: accesAdmin })
        : { libelle: r.libelles[champ], valeur: null },
    }))
  })

  const searchBlock = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search" value={search} onChange={e => setSearch(e.target.value)}
        placeholder="Rechercher un réglage"
        aria-label="Rechercher un réglage"
        className="pl-9 pr-9 max-md:h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {search && (
        <button type="button" onClick={() => setSearch('')}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground max-md:right-0 max-md:flex max-md:size-11 max-md:items-center max-md:justify-center">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
      {search.trim().length >= 2 && (
        <div className="absolute z-20 mt-1 max-h-[60vh] w-full overflow-y-auto rounded-lg border border-border bg-popover shadow-ui-md">
          {lignesRecherche.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-muted-foreground">Aucun réglage correspondant.</p>
          ) : (
            lignesRecherche.map(({ id, tab: rt, hits, champ, reglage }) => {
              // TP-25 — un résultat à route propre est un lien vers son adresse.
              const Resultat = rt.startsWith('/') ? Link : 'button'
              const cible = rt.startsWith('/') ? { to: rt + (champ ?? '') } : { type: 'button', onClick: () => jumpToTab(rt, champ) }
              const famille = familleDe(rt)
              // TP-26 — un réglage : son nom, son chemin, sa valeur actuelle.
              return (
                <Resultat key={id} {...cible} data-resultat-reglage
                          className="flex w-full flex-col items-start gap-0.5 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-accent">
                  <span className="text-sm font-medium text-foreground">{reglage?.libelle ?? tabLabel(rt)}</span>
                  <span className="text-[11px] text-muted-foreground">{reglage ? `${famille} › ${tabLabel(rt)}` : famille}</span>
                  {!reglage && <span className="text-[11px] text-muted-foreground">{hits.slice(0, 4).join(' · ')}</span>}
                  {reglage && reglage.valeur != null && (
                    <span className="w-full truncate text-xs text-foreground">{reglage.valeur}</span>
                  )}
                </Resultat>
              )
            })
          )}
        </div>
      )}
    </div>
  )

  return (
    <TooltipProvider delayDuration={200}>
      <div ref={pageRef} className="mx-auto max-w-[1280px] p-6 max-md:p-4">

        {/* ── VX35 — sidebar verticale groupée + colonne de contenu ── */}
        <div className="flex flex-col gap-6 md:flex-row md:items-start">

          <SettingsSidebar
            groups={tabGroups}
            activeTab={tab}
            onSelect={setTab}
            onRemonter={remonter}
            searchSlot={accueil ? null : searchBlock}
          />

          <div className="min-w-0 flex-1">

        {/* ── Titre : le nom de la section, sous celui de sa famille ── */}
        {!accueil && (
        <div className="mb-4">
          <p className="text-xs text-muted-foreground">{tabGroups.find(g => g.tabs.some(t => t.key === tab))?.label}</p>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            {tabLabel(tab)}
          </h2>
          {/* TP-22 — vrai pour cette section seulement : c'est elle qui remplit l'en-tête. */}
          {tab === 'societe' && (
            <p className="mt-1 text-sm text-muted-foreground">
              Ces informations apparaissent dans l'en-tête de vos devis et factures PDF.
            </p>
          )}
        </div>
        )}

        {/* ── Bandeaux de feedback ── */}
        {saved && (
          <div className="mb-4 flex animate-pop-in items-center gap-2.5 rounded-lg border border-success/30 bg-success/12 px-4 py-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
            <span className="text-sm font-medium text-success">Profil enregistré avec succès.</span>
          </div>
        )}
        <EchecLecture erreur={erreurLecture} onRetry={() => dispatch(fetchProfile())}
          precision="Les réglages de la société n’ont pas pu être lus." />
        {error && !saved && (
          <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5">
            <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
            <span className="text-sm text-destructive">{frenchError(error, 'Enregistrement impossible. Réessayez.')}</span>
            {error.code === 'profil_modifie' && (
              <Button type="button" variant="outline" size="sm" className="ml-auto"
                onClick={rechargerDepuisServeur}>
                Recharger les valeurs du serveur
              </Button>
            )}
          </div>
        )}

        {/* ── VX151 — modèle de sauvegarde annoncé AVANT édition : chaque onglet
              dit s'il s'enregistre via le bouton partagé du bas, via ses
              propres boutons de section, ou s'il n'a rien à enregistrer. ── */}
        {!accueil && !lectureSeule && <p
          className="mb-4 flex items-center gap-2 text-[13px] text-muted-foreground"
          data-testid="settings-save-hint"
          data-save-model={saveModelForTab(tab)}
        >
          <Info className="size-3.5 shrink-0" aria-hidden="true" />
          {SAVE_MODEL_HINTS[saveModelForTab(tab)]}
        </p>}
        <div className="mb-4 flex flex-col gap-3 empty:hidden">
          <DerniereModification onglet={tab} />
        </div>

        {/* ── Formulaire (un seul <form> couvre tous les onglets ; les champs
              masqués restent dans l'état React, donc Enregistrer sauve tout).
              noValidate (ERR28) : la validation HTML5 native (min/max/step) ne
              doit JAMAIS bloquer/snapper une valeur tapée — la coercition douce
              se fait en JS dans handleSave. ── */}
        {fermee && (
          <p role="status" className="mb-4 rounded-lg border border-border bg-muted px-4 py-2.5 text-[13px] text-foreground">
            « {fermee.label} » n’est pas proposé à votre compte.
          </p>
        )}
        {accueil && (
          <AccueilReglages search={search} setSearch={setSearch} profile={profile} peutRegler={canModifier}
            onOuvrir={jumpToTab}
            resultats={lignesRecherche.map(({ id, tab: rt, hits, champ, reglage }) => {
              const famille = familleDe(rt)
              return {
                id, champ, tab: rt, to: rt.startsWith('/') ? rt + (champ ?? '') : null,
                titre: reglage?.libelle ?? tabLabel(rt),
                chemin: reglage ? `${famille} › ${tabLabel(rt)}` : famille,
                valeur: reglage?.valeur ?? null, mots: hits.slice(0, 4).join(' · '),
              }
            })} />
        )}
        {lectureSeule && (
          <p data-testid="parametres-lecture-seule"
             className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-muted px-4 py-2.5 text-[13px] text-muted-foreground">
            <Info className="size-3.5 shrink-0" aria-hidden="true" />
            {reserveDirection
              ? 'Lecture seule : ces réglages sont réservés à la direction.'
              : 'Lecture seule : votre rôle ne porte pas le droit « Modifier les paramètres ».'}
          </p>
        )}
        <ErreursChamps.Provider value={erreursProfil}>
        <ValeursAvant.Provider value={valeursAvant}>
        {/* Profil non lu : des valeurs par défaut passeraient pour les réglages. */}
        <form noValidate onSubmit={handleSave} data-testid="parametres-formulaire"
              className={!profile && showSave ? 'hidden' : 'flex flex-col gap-[1.1rem]'}>
          {/* APAR38 — `fieldset disabled` : tous les contrôles d'écriture de
              l'onglet sont inertes en lecture seule (le serveur refuse de
              toute façon : 403). */}
          <fieldset disabled={lectureSeule} className="contents">

          {/* FG16 — onglet « Prise en main » (checklist + rejeu du guide). */}
          {tab === 'onboarding' && <OnboardingSection />}
          {/* NTDMO27 — onglet « Démo & Onboarding » (regroupement des toggles). */}
          {tab === 'demo_onboarding' && <DemoOnboardingSection />}
          {tab === 'societe'  && <SocieteSection {...ctx} />}
          <SectionGardee actif={tab === 'leads'} vue={vues.leads}><LeadsSection {...ctx} /></SectionGardee>
          <SectionGardee actif={tab === 'clients'} vue={vues.clients}><ClientsSection {...ctx} /></SectionGardee>
          <SectionGardee actif={tab === 'devis'} vue={vues.devis}><DevisSection {...ctx} /></SectionGardee>
          {/* D2/N60/N67/N26/N59 — section autonome (textes éditables du devis). */}
          <SectionGardee actif={tab === 'documents'} vue={vues.documents}><DocumentsSection /></SectionGardee>
          {/* N64/N65 — section autonome (barème ONEE + ROI/productible). */}
          <SectionGardee actif={tab === 'tarification'} vue={vues.tarification}><TarificationSection /></SectionGardee>
          <SectionGardee actif={tab === 'stock'} vue={vues.stock}><StockSection {...ctx} lectureSeule={!canModifier} /></SectionGardee>
          {/* WR5 — opérations stock avancées + export/sauvegarde (admin). */}
          <SectionGardee actif={tab === 'donnees'} vue={vues.donnees}><DonneesSection /></SectionGardee>
          {/* N58 — section autonome (charge & enregistre sa propre config). */}
          <SectionGardee actif={tab === 'statuts'} vue={vues.statuts}><StatutsSection /></SectionGardee>
          {/* N52 — section autonome (seuil de sous-performance + auto-ticket SAV). */}
          <SectionGardee actif={tab === 'monitoring'} vue={vues.monitoring}><MonitoringSection /></SectionGardee>
          {/* N74 — éditeur de modèles de checklist par type d'installation. */}
          <SectionGardee actif={tab === 'checklists'} vue={vues.checklists}><ChecklistSection /></SectionGardee>
          <SectionGardee actif={tab === 'etapes_chantier'} vue={vues.etapes_chantier}><EtapesChantierSection /></SectionGardee>
          {/* F2 — éditeur de kits d'outillage (liste ordonnée d'outils). */}
          <SectionGardee actif={tab === 'kits'} vue={vues.kits}><KitsSection /></SectionGardee>
          {/* F7/F8 — éditeur de la shot list (créneaux photo avant/pendant/après). */}
          <SectionGardee actif={tab === 'shotlist'} vue={vues.shotlist}><ShotListSection /></SectionGardee>
          {/* N72 / N73 — moteur d'automatisations + approbations. */}
          <SectionGardee actif={tab === 'automatisations'} vue={vues.automatisations}><AutomatisationsSection /></SectionGardee>
          {/* WIR154 — administration Notifications (routage, calendrier ouvré,
              annonces, gabarits WhatsApp). */}
          <SectionGardee actif={tab === 'notifications'} vue={vues.notifications}><NotificationsAdminSection /></SectionGardee>
          {/* F18/F12/F14/F20 — consignes de sécurité + seuil dépassement + services swappables. */}
          <SectionGardee actif={tab === 'securite'} vue={vues.securite}><SecuriteTerrainSection /></SectionGardee>
          <SectionGardee actif={tab === 'equipe'} vue={vues.equipe}><EquipeSection {...ctx} /></SectionGardee>
          <SectionGardee actif={tab === 'messages'} vue={vues.messages}><MessagesSection {...ctx} /></SectionGardee>
          {/* N87/N88 — état du compte d'envoi email & capture entrante (autonome). */}
          <SectionGardee actif={tab === 'envois'} vue={vues.envois}><EnvoisClientsSection /></SectionGardee>
          <SectionGardee actif={tab === 'email'} vue={vues.email}><EmailSection /></SectionGardee>
          {/* N89 — clés d'API publiques & webhooks signés (section autonome). */}
          <SectionGardee actif={tab === 'api'} vue={vues.api}><ApiWebhooksSection /></SectionGardee>
          <SectionGardee actif={tab === 'avance'} vue={vues.avance}><AvanceSection {...ctx} /></SectionGardee>
          {/* AMET17 — drapeaux de parcours servis par `drapeaux_parcours`. */}
          {tab === 'avance'   && (
            <ParcoursAutomatiquesSection profile={profile} dispatch={dispatch}
              lectureSeule={!canModifier} saving={saving} />
          )}
          {/* N94 — traductions d'interface éditables par langue (autonome). */}
          <SectionGardee actif={tab === 'traductions'} vue={vues.traductions}><TraductionsSection /></SectionGardee>
          {/* NTI18N28 — rapport de couverture i18n (lecture seule, autonome). */}
          {tab === 'i18n_couverture' && <I18nCoverageSection />}
          {/* XPLT23 — registre CNDP + demandes de personnes concernées (autonome). */}
          <SectionGardee actif={tab === 'confidentialite'} vue={vues.confidentialite}><ConfidentialiteSection /></SectionGardee>
          {/* ODX5 — catalogue de modules (admin-gated, autonome). */}
          {tab === 'applications' && <ApplicationsSection />}
          {/* WIR66 — référentiels société : TVA / conditions / unités. */}
          <SectionGardee actif={tab === 'referentiels'} vue={vues.referentiels}><ReferentielsSection onOuvrirTvaDefaut={ouvrirTvaDefaut} profil={profile}
            onOuvrirHeuresAppel={() => ouvrir('leads', '#pe-appel-heure-debut')} /></SectionGardee>
          {/* Catalogue des installations réelles (preuve de la touche J4). */}
          <SectionGardee actif={tab === 'realisations'} vue={vues.realisations}><RealisationsSection /></SectionGardee>
          {/* PACT117 — modèles brandés PDF/email/WhatsApp + aperçu serveur. */}
          <SectionGardee actif={tab === 'modeles_brandes'} vue={vues.modeles_brandes}><ModelesBrandesSection /></SectionGardee>
          {/* PACT123 — exports planifiés vers SFTP/S3 (statut explicite). */}
          <SectionGardee actif={tab === 'exports_planifies'} vue={vues.exports_planifies}><ExportsPlanifiesSection /></SectionGardee>

          {/* Bouton d'enregistrement du profil (onglets porteurs de champs) */}
          {showSave && !lectureSeule && <PhrasePortee section={tab} />}
          {aEnregistrer && (
            <BarreEnregistrement>
              <ResumeChangements changements={changements} />
              {dirty && (
                <Button type="button" variant="outline" disabled={saving}
                  onClick={() => setForm(initialSnapshot)}>Annuler</Button>
              )}
              {boutonProfil(tab === 'stock'
                ? { type: 'button', onClick: enregistrerProfil, disabled: saving }
                : { type: 'submit', disabled: saving })}
            </BarreEnregistrement>
          )}
          </fieldset>
        </form>
        </ValeursAvant.Provider>
        </ErreursChamps.Provider>
        {/* N96 — hors du <form> : Chrome n'envoie pas un formulaire imbriqué (la
            page se rechargeait), et chacun change son mot de passe. */}
        {tab === 'securite_compte' && <SecuriteCompteSection />}

          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
