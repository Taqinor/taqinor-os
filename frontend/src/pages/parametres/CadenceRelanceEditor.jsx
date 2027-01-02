// MRY28 — Paramètres → CRM : éditeur des trois cadences de relance nommées
// (gabarit `parametres.CadenceRelanceEtape`, MRY4 — contrat `cadence_relance_v2`
// de MRY25). Édition EN PLACE des lignes seedées par cadence.
//
// CAD53 (décision fondateur du 21/09/2026) — l'éditeur OUVRE l'ajout et la
// suppression d'un barreau, et expose la case « Autorisée le dimanche
// (16 h-19 h) » que le moteur lit déjà (`dimanche_ok`). Garde-fou décisif :
// **jamais rétroactif**. Le gabarit est copié barreau par barreau à
// l'initialisation d'un plan (`initialiser_plan_relance`), donc un plan DÉJÀ
// lancé garde ses touches, ses libellés et ses dates — l'écran le rappelle en
// toutes lettres plutôt que de laisser la commerciale le deviner.
//
// CAD113 — un refus serveur ne part plus en toast générique : le sérialiseur
// renvoie ses erreurs PAR CHAMP (`validate_delai_minutes`,
// `validate_libelle`…), donc `detail` était `undefined` et le message EXACT
// était jeté. Le message s'affiche SOUS le champ fautif, avec un bandeau qui
// le NOMME et y renvoie (règle fondateur du 08/09/2026).
import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2, Info, AlertTriangle, ChevronRight } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import {
  Input, Switch, Spinner, Label, Button, IconButton, FormErrorSummary, Badge,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { toast } from '../../ui/confirm'
import EchecLecture from './EchecLecture'
import { phraseNonEnregistre } from './enregistrement'
import { useEcritureSure } from './ecrituresConcurrentes'
import useDirtyGuard from '../../ui/useDirtyGuard'
import { EtatEnregistrement, PhrasePortee } from './SectionEnregistrement'

const CADENCES = [
  { value: 'contact', label: 'Contact' },
  { value: 'apres_devis', label: 'Après devis' },
  { value: 'reveil', label: 'Réveil' },
  // PARAM-CADENCE (décision fondateur 25/09/2026) — deux cadences À CLÉ : le
  // moteur retrouve chacun de leurs barreaux par sa `cle` STABLE (contrat
  // `cadence_relance_v2`, `notes.cle`), jamais par le libellé — une société
  // peut donc renommer, décaler ou changer le canal sans rien casser côté
  // moteur. Édition EN PLACE identique aux cadences ci-dessus ; seule
  // différence : la clé s'affiche (lecture seule) et une aide rappelle la
  // règle (voir `CadenceTable`, `avecCle`).
  { value: 'apres_contact', label: "Après l'appel (avant devis)" },
  { value: 'visite', label: 'Visite technique' },
]

// PARAM-CADENCE — les deux cadences dont les barreaux sont retrouvés par
// `cle` plutôt que par libellé (contrat `cadence_relance_v2`).
const CADENCES_AVEC_CLE = new Set(['apres_contact', 'visite'])

// PARAM-CADENCE — texte tiré MOT POUR MOT de `notes.cle` du contrat
// `cadence_relance_v2` (jamais un chiffre ni une règle inventée ici) :
// piliers (devis, planifier, confirmation, debrief, devis_modifie,
// rappel_convenu, decider_suite) retombent sur le défaut de la plateforme si leur
// barreau est supprimé/désactivé ; paliers (appel_apres_reponse,
// message_creneau, dernier_appel) sont simplement sautés. Pour
// « Confirmer la visite (veille) », `delai_jours` compte les jours AVANT la
// visite (la veille = 1) — pas après, contrairement aux autres cadences.
const AIDE_CADENCE_A_CLE = (
  'Ces relances suivent l’appel et la visite. Vous pouvez changer leur nom, leur délai ou leur canal. '
  + 'Si vous supprimez ou désactivez « appel après réponse », « message créneau » ou « dernier appel », '
  + 'elle est simplement sautée. Pour les autres, le réglage d’origine s’applique. '
  + 'Pour « Confirmer la visite (veille) », le délai compte les jours AVANT la visite.'
)

// D3 — un barreau ajouté à la main sur ces deux cadences n'a jamais de clé
// (l'API le POSE désormais en refusant l'ajout, 400 nommé sur `cadence`) : le
// bouton « Ajouter un barreau » est masqué ici (voir `avecCle` plus bas),
// donc l'aide n'a plus à décrire un geste devenu impossible depuis l'écran.

// L'enum du GABARIT de cadence, jamais `crm.Canal` (source du lead).
//
// CAD114 — `visite` n'est PLUS proposé à la configuration : la ligne de
// relance ne teste `etape.canal` que pour `appel` et les canaux de message,
// jamais pour `visite` ; une touche de canal « Visite » affichait donc un
// badge et proposait Appeler/WhatsApp comme les autres — un canal qui ne
// déclenche rien. Garde-fou du round 2 : on n'y câble SURTOUT PAS la modale
// de planification. Le seul barreau de canal visite est le J+35 générique,
// porté par des leads legacy souvent SANS devis : l'ouvrir
// institutionnaliserait la visite AVANT le devis, contre la doctrine du
// 15/09 (`PanneauProposerVisite` est gaté `apres_devis`).
const CANAUX = [
  { value: 'appel', label: 'Appel' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'E-mail' },
]

// CAD43 — canaux SILENCIEUX, les seuls pour lesquels ouvrir le samedi n'a pas
// de coût pour le prospect (un message ne réveille personne). Un appel le
// samedi n'est pas dans le protocole : on le signale sans l'interdire.
const CANAUX_SILENCIEUX = ['whatsapp', 'email']

// CAD114 — un barreau EXISTANT qui porte déjà `visite` (le J+35 générique)
// doit continuer d'afficher sa valeur : elle est montrée en lecture, désactivée
// et étiquetée pour ce qu'elle est. Rien n'est réécrit en base — le canal se
// change vers un canal qui, lui, fait quelque chose.
const CANAL_VISITE_HERITE = {
  value: 'visite', label: 'Visite (héritée — ne déclenche rien)',
}

// CAD43 × CAD114 — le libellé lisible d'un canal, y compris le `visite`
// hérité (retiré des canaux PROPOSÉS mais encore porté par des barreaux).
const CANAL_LABEL = Object.fromEntries(
  [...CANAUX, CANAL_VISITE_HERITE].map(c => [c.value, c.label]))

// Sentinel pour l'option « aucun » : Radix Select n'autorise pas la valeur ''.
const NONE = '__none__'

const asList = (data) => (Array.isArray(data) ? data : (data?.results ?? []))

// CAD53 — la phrase que l'écran doit dire, et qu'il ne disait pas : modifier
// le gabarit ne touche AUCUN plan en cours.
const ID_LIMITE = 'cre-limite-delai'
const LIMITE_DELAI = 'Un délai va de 0 à 3 650 jours, plus 0 à 1 439 minutes.'
const AVERTISSEMENT_NON_RETROACTIF = (
  'Ces réglages ne s’appliquent qu’aux relances à venir : un plan déjà lancé '
  + 'garde ses relances, leurs noms et leurs dates.'
)

// CAD113 — une cadence dont TOUS les barreaux sont désactivés devient muette
// sans un mot : plus aucune relance n'en naîtra. L'écran le dit.
const AVERTISSEMENT_CADENCE_MUETTE = (
  'Toutes les relances de cette cadence sont désactivées : elle ne programmera '
  + 'plus aucune relance.'
)

// CAD113 — libellé FR de chaque champ, pour que le bandeau NOMME le champ
// fautif au lieu de citer sa clé technique. `id` = celui du champ à l'écran,
// pour que le clic du bandeau y renvoie.
const LIBELLES_CHAMPS = {
  libelle: ['Libellé', 'lib'],
  delai_jours: ['Délai (j)', 'jours'],
  delai_minutes: ['Délai (min)', 'min'],
  heure_cible: ['Heure cible', 'heure'],
  canal: ['Canal', 'canal'],
  template_cle: ['Gabarit de message', 'gab'],
  dimanche_ok: ['Autorisée le dimanche', 'dim'],
  actif: ['Active', 'actif'],
  ordre: ['Rang', 'ordre'],
}

/** CAD113 — le message du serveur, SOUS le champ. */
function ErreurChamp({ id, message }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-xs text-destructive">{message}</p>
  )
}

// « 150 min » se dit « 2 h 30 ».
function dureeEnMots(minutes) {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60]
  if (!h) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

// La ligne fermée : « 2 jours après, à 16:00 » ; la veille d'une visite compte
// à rebours.
function quand(row) {
  const n = Number(row.delai_jours) || 0
  const minutes = Number(row.delai_minutes) || 0
  const heure = row.heure_cible ? `, à ${row.heure_cible.slice(0, 5)}` : ''
  if (row.cle === 'confirmation') return `${n === 1 ? 'La veille' : `${n} jours avant`}${heure}`
  if (!n) return `${minutes ? `${dureeEnMots(minutes)} après` : 'Tout de suite'}${heure}`
  const plus = minutes ? ` et ${dureeEnMots(minutes)}` : ''
  return `${n === 1 ? 'Le lendemain' : `${n} jours après`}${plus}${heure}`
}

// Une relance repliée. Un refus sur l'un de ses champs l'ouvre.
function Relance({ row, erreurs, nouvelle, children }) {
  const bloc = useRef(null)
  const refusee = Object.keys(erreurs ?? {}).length > 0
  useEffect(() => { if (refusee) bloc.current.open = true }, [refusee, erreurs])
  // Une relance ajoutée naît en bas de la liste : on y va, ouverte, nom en main.
  useEffect(() => {
    if (!nouvelle) return
    bloc.current.open = true
    bloc.current.scrollIntoView?.({ block: 'center' })
    bloc.current.querySelector('input')?.focus({ preventScroll: true })
  }, [nouvelle])
  return (
    <details ref={bloc} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
        <span className="shrink-0 text-sm text-muted-foreground">#{row.ordre}</span>
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{row.libelle}</span>
          <span className="block text-xs text-muted-foreground group-open:hidden">
            {[quand(row), CANAL_LABEL[row.canal] ?? row.canal, !row.actif && 'désactivée'].filter(Boolean).join(' · ')}
          </span>
          {refusee && <span className="block text-xs text-destructive group-open:hidden">Non enregistré, à corriger</span>}
        </span>
      </summary>
      {children}
    </details>
  )
}

function CadenceTable({ cadence, gabarits, lectureSeule }) {
  const [rows, setRows] = useState(null)
  const [echec, setEchec] = useState(null)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setEchec(null); setEssai(n => n + 1) }
  // CAD53 — suppression d'un barreau : confirmation explicite, jamais un
  // `window.confirm` (patron maison `ConfirmDialog`).
  const [aSupprimer, setASupprimer] = useState(null)
  const [suppression, setSuppression] = useState(false)
  const [ajout, setAjout] = useState(false)
  const [ajoutee, setAjoutee] = useState(null)
  // CAD113 — erreurs serveur PAR LIGNE puis PAR CHAMP : { [id]: { champ: msg } }
  const [erreurs, setErreurs] = useState({})
  // TP-39 — la dernière ligne enregistrée, jusqu'à la saisie suivante.
  const [ligneEnregistree, setLigneEnregistree] = useState(null)
  const verifier = useEcritureSure()
  // Saisies pas encore enregistrées ({ « id.champ » : true }) : quitter prévient.
  const [enAttente, setEnAttente] = useState({})
  useDirtyGuard(Object.values(enAttente).some(Boolean))
  const saisir = (row, champ, texte, servi) => setEnAttente(
    a => ({ ...a, [`${row.id}.${champ}`]: texte !== String(servi ?? '') }))

  useEffect(() => {
    let cancelled = false
    // Toutes les pages (ERR-LISTES-PAGE1-17-SITES), jamais la seule page 1.
    fetchAllPages((page, o) => parametresApi.getCadenceRelance(cadence, { page, ...o })
      .then(r => r?.data))
      .then(data => { if (!cancelled) setRows(asList(data)) })
      .catch((e) => { if (!cancelled) setEchec(e || true) })
    return () => { cancelled = true }
  }, [cadence, essai])

  const lireBarreaux = () => fetchAllPages((page, o) => parametresApi.getCadenceRelance(cadence, { page, ...o })
    .then(r => r?.data))
    .then(asList)

  const recharger = () => lireBarreaux()
    .then(setRows)
    .catch(() => { /* la liste affichée reste celle qu'on avait */ })

  const ajouter = async () => {
    setAjout(true)
    try {
      // `ordre` est calculé par le serveur (le seul à connaître la cadence
      // entière) ; le libellé est modifiable juste après, en place.
      const { data: creee } = await parametresApi.createCadenceRelanceEtape({
        cadence, libelle: 'Nouvelle relance', delai_jours: 1,
        delai_minutes: 0, canal: 'appel', template_cle: '',
        dimanche_ok: false, actif: true,
      })
      setAjoutee(creee?.id ?? null)
      await recharger()
    } catch (e) {
      const data = e?.response?.data
      toast.error(data?.ordre ?? data?.detail ?? 'Ajout impossible.')
    } finally {
      setAjout(false)
    }
  }

  const confirmerSuppression = async () => {
    if (!aSupprimer) return
    setSuppression(true)
    try {
      await parametresApi.deleteCadenceRelanceEtape(aSupprimer.id)
      setASupprimer(null)
      await recharger()
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Suppression impossible.')
    } finally {
      setSuppression(false)
    }
  }

  const patch = async (row, data) => {
    const prev = rows
    setErreurs(e => ({ ...e, [row.id]: {} }))
    setLigneEnregistree(null)
    try {
      // Une case bascule part telle quelle ; le reste est relu avant d'écrire.
      if (Object.values(data).some(v => typeof v !== 'boolean')) {
        const changes = await verifier({
          lire: () => lireBarreaux().then(l => l.find(r => r.id === row.id)),
          lu: row, saisi: data, champs: Object.keys(data),
          noms: Object.fromEntries(Object.entries(LIBELLES_CHAMPS).map(([c, [l]]) => [c, l])),
        })
        if (!changes) return
      }
      // Optimiste : reflète tout de suite, revient en arrière si le serveur refuse.
      setRows(rs => rs.map(r => (r.id === row.id ? { ...r, ...data } : r)))
      await parametresApi.updateCadenceRelanceEtape(row.id, data)
      setLigneEnregistree(row.id)
      setEnAttente(a => ({
        ...a, ...Object.fromEntries(Object.keys(data).map(c => [`${row.id}.${c}`, false])),
      }))
    } catch (e) {
      setRows(prev)
      // CAD113 — le serveur renvoie ses refus PAR CHAMP
      // (`validate_delai_minutes`, `validate_libelle`…) : `detail` est alors
      // `undefined` et le toast générique jetait le message EXACT. Une 400 de
      // VALIDATION s'affiche désormais SOUS le champ fautif, avec un bandeau
      // qui le NOMME (règle fondateur du 08/09/2026, patron CKP4 de
      // `PlanifierVisiteModal`). Toute autre erreur (réseau, 500) garde une
      // phrase claire — jamais un « Modification impossible » muet.
      const corps = e?.response?.data
      if (e?.response?.status === 400 && corps && typeof corps === 'object'
          && !Array.isArray(corps)) {
        const parChamp = {}
        for (const [champ, messages] of Object.entries(corps)) {
          parChamp[champ] = Array.isArray(messages)
            ? String(messages[0]) : String(messages)
        }
        setErreurs(er => ({ ...er, [row.id]: parChamp }))
      } else if (!e?.response) {
        // TP-39 — réseau coupé : la phrase paraît au champ, la saisie reste.
        setErreurs(er => ({
          ...er, [row.id]: { [Object.keys(data)[0]]: phraseNonEnregistre(e) },
        }))
      } else {
        toast.error(corps?.detail
          ?? 'La modification n’a pas pu être enregistrée — réessayez.')
      }
    }
  }

  if (echec) return <EchecLecture erreur={echec} onRetry={reessayer} />
  if (rows === null) return <Spinner />
  // CAD113 — helpers de rendu des erreurs serveur.
  const erreurDe = (row, champ) => erreurs[row.id]?.[champ] ?? ''
  const bandeau = (row) => Object.entries(erreurs[row.id] ?? {}).map(
    ([champ, message]) => {
      const [libelle, suffixe] = LIBELLES_CHAMPS[champ] ?? [champ, null]
      return {
        field: suffixe ? `cre-${suffixe}-${row.id}` : undefined,
        message: `${libelle} : ${message}`,
      }
    })
  // CAD113 — la cadence est-elle devenue MUETTE (tous ses barreaux inactifs) ?
  const muette = rows.length > 0 && rows.every(r => !r.actif)
  // PARAM-CADENCE — deux cadences dont les barreaux sont retrouvés par `cle`.
  const avecCle = CADENCES_AVEC_CLE.has(cadence)
  const entete = (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground"
           role="note">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{AVERTISSEMENT_NON_RETROACTIF} <span id={ID_LIMITE}>{LIMITE_DELAI}</span></span>
        </p>
        {/* D3 — ces deux cadences n'acceptent plus l'ajout à la main (le
            serveur le refuse, 400 nommé sur `cadence`) : le bouton n'a plus
            sa place ici. */}
        {!avecCle && !lectureSeule && (
          <Button size="sm" variant="outline" onClick={ajouter} disabled={ajout}>
            <Plus className="size-3.5" /> Ajouter une relance
          </Button>
        )}
      </div>
      {avecCle && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground"
           role="note" data-testid={`cadence-aide-cle-${cadence}`}>
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {AIDE_CADENCE_A_CLE}
        </p>
      )}
    </div>
  )
  if (rows.length === 0) {
    return (
      <div className="space-y-2" data-testid={`cadence-table-${cadence}`}>
        {entete}
        <p className="py-2 text-xs text-muted-foreground">Aucune relance pour cette cadence.</p>
      </div>
    )
  }
  return (
    <div className="space-y-2" data-testid={`cadence-table-${cadence}`}>
      {entete}
      {muette && (
        <p role="alert"
           className="flex items-start gap-1.5 rounded-md border border-warning/40 px-3 py-2 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {AVERTISSEMENT_CADENCE_MUETTE}
        </p>
      )}
      {/* TP-42 — lecture seule : tout est figé, les onglets restent ouverts. */}
      <fieldset disabled={lectureSeule} className="contents">
      {rows.map(row => (
        <div key={row.id} role="group" aria-label={`Relance ${row.ordre} : ${row.libelle}`} onInput={() => setLigneEnregistree(null)}
             className="rounded-md border border-border">
          <Relance row={row} erreurs={erreurs[row.id]} nouvelle={row.id === ajoutee}>
          <div className="flex flex-wrap items-end gap-2 px-3 pb-2">
          {ligneEnregistree === row.id && (
            <div className="w-full"><EtatEnregistrement resultat={{ ok: true }} /></div>
          )}
          {/* PARAM-CADENCE — la clé du barreau (lecture seule : jamais posée
              par cet écran, jamais envoyée au PATCH). « Sans clé » ne peut
              plus venir que d'un barreau posé AVANT la clé (D3 : l'ajout à
              la main est refusé côté serveur sur ces deux cadences). */}
          {avecCle && (
            <div className="shrink-0 pb-2">
              <Badge tone={row.cle ? 'outline' : 'neutral'}
                     data-testid={`cre-cle-${row.id}`}>
                {row.cle ? `clé : ${row.cle}` : 'sans clé'}
              </Badge>
            </div>
          )}
          {/* CAD113 — le bandeau NOMME le champ fautif et y renvoie ; le
              message exact du serveur est répété sous le champ. */}
          {bandeau(row).length > 0 && (
            <div className="w-full">
              <FormErrorSummary errors={bandeau(row)} />
            </div>
          )}
          {/* TP-15 — libellé et gabarit sur leur propre ligne : rien de coupé. */}
          <div className="flex basis-full flex-col gap-1">
            <Label className="text-xs" htmlFor={`cre-lib-${row.id}`}>Libellé</Label>
            <Input id={`cre-lib-${row.id}`} className="w-full" defaultValue={row.libelle}
                   aria-invalid={!!erreurDe(row, 'libelle') || undefined}
                   aria-describedby={erreurDe(row, 'libelle') ? `cre-lib-${row.id}-err` : undefined}
                   onChange={e => saisir(row, 'libelle', e.target.value, row.libelle)}
                   onBlur={e => {
                     const v = e.target.value.trim()
                     if (v && v !== row.libelle) patch(row, { libelle: v })
                   }} />
            <ErreurChamp id={`cre-lib-${row.id}-err`} message={erreurDe(row, 'libelle')} />
          </div>
          <div className="grid basis-full grid-cols-2 items-end gap-2 sm:flex sm:basis-auto sm:flex-wrap">
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`cre-jours-${row.id}`}>Délai (j)</Label>
            <Input id={`cre-jours-${row.id}`} className="w-full sm:w-28" type="number" min="0" step="1"
                   defaultValue={row.delai_jours}
                   aria-invalid={!!erreurDe(row, 'delai_jours') || undefined}
                   aria-describedby={erreurDe(row, 'delai_jours') ? `cre-jours-${row.id}-err ${ID_LIMITE}` : ID_LIMITE}
                   onChange={e => saisir(row, 'delai_jours', e.target.value, row.delai_jours)}
                   onBlur={e => {
                     const v = Math.trunc(Number(e.target.value) || 0)
                     if (v !== row.delai_jours) patch(row, { delai_jours: v })
                   }} />
            <ErreurChamp id={`cre-jours-${row.id}-err`} message={erreurDe(row, 'delai_jours')} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`cre-min-${row.id}`}>Délai (min)</Label>
            <Input id={`cre-min-${row.id}`} className="w-full sm:w-28" type="number" min="0" max="1439" step="1"
                   defaultValue={row.delai_minutes}
                   aria-invalid={!!erreurDe(row, 'delai_minutes') || undefined}
                   aria-describedby={erreurDe(row, 'delai_minutes') ? `cre-min-${row.id}-err ${ID_LIMITE}` : ID_LIMITE}
                   onChange={e => saisir(row, 'delai_minutes', e.target.value, row.delai_minutes)}
                   onBlur={e => {
                     const v = Math.trunc(Number(e.target.value) || 0)
                     if (v !== row.delai_minutes) patch(row, { delai_minutes: v })
                   }} />
            <ErreurChamp id={`cre-min-${row.id}-err`} message={erreurDe(row, 'delai_minutes')} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`cre-heure-${row.id}`}>Heure cible</Label>
            <Input id={`cre-heure-${row.id}`} className="w-full sm:w-28" type="time"
                   defaultValue={row.heure_cible ? row.heure_cible.slice(0, 5) : ''}
                   aria-invalid={!!erreurDe(row, 'heure_cible') || undefined}
                   aria-describedby={erreurDe(row, 'heure_cible') ? `cre-heure-${row.id}-err` : undefined}
                   onChange={e => saisir(row, 'heure_cible', e.target.value, row.heure_cible?.slice(0, 5))}
                   onBlur={e => {
                     const v = e.target.value || null
                     if (v !== (row.heure_cible ? row.heure_cible.slice(0, 5) : null)) {
                       patch(row, { heure_cible: v })
                     }
                   }} />
            <ErreurChamp id={`cre-heure-${row.id}-err`} message={erreurDe(row, 'heure_cible')} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" id={`cre-canal-lbl-${row.id}`}>Canal</Label>
            <Select value={row.canal} onValueChange={v => patch(row, { canal: v })}>
              <SelectTrigger className="w-full whitespace-nowrap sm:w-32" aria-labelledby={`cre-canal-lbl-${row.id}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CANAUX.map(c => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
                {/* CAD114 — proposé à AUCUNE nouvelle configuration ; présent
                    seulement pour que le barreau qui le porte déjà affiche sa
                    valeur au lieu d'un champ vide. */}
                {row.canal === CANAL_VISITE_HERITE.value && (
                  <SelectItem value={CANAL_VISITE_HERITE.value} disabled>
                    {CANAL_VISITE_HERITE.label}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            <ErreurChamp id={`cre-canal-${row.id}-err`} message={erreurDe(row, 'canal')} />
          </div>
          </div>
          <div className="flex basis-full flex-col gap-1">
            <Label className="text-xs" id={`cre-gab-lbl-${row.id}`}>Gabarit de message</Label>
            <Select value={row.template_cle || NONE}
                    onValueChange={v => patch(row, { template_cle: v === NONE ? '' : v })}>
              <SelectTrigger className="w-full" aria-labelledby={`cre-gab-lbl-${row.id}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>— Aucun —</SelectItem>
                {gabarits.map(g => (
                  <SelectItem key={g.cle} value={g.cle}>{g.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ErreurChamp id={`cre-gab-${row.id}-err`} message={erreurDe(row, 'template_cle')} />
          </div>
          <div className="grid basis-full grid-cols-2 items-center gap-x-2 sm:flex sm:basis-auto sm:gap-3">
          {/* CAD53 — la case que le moteur lit déjà (`dimanche_ok`) : seule
              une touche marquée ainsi peut tomber un dimanche, dans la
              fenêtre 16 h-19 h du protocole v3. Elle était invisible ici. */}
          <label className="flex min-h-11 items-center gap-1.5 text-sm text-foreground">
            <Switch checked={!!row.dimanche_ok}
                    onCheckedChange={v => patch(row, { dimanche_ok: v })}
                    aria-label={`Autorisée le dimanche (16 h-19 h), relance ${row.ordre}`} />
            Dimanche
          </label>
          {/* CAD43 — drapeau PAR TOUCHE, symétrique de `dimanche_ok` : ouvrir
              le samedi à CETTE touche seule (le message d'identité du lead
              arrivé le vendredi soir) sans ouvrir les six appels d'un coup.
              Décoché partout par défaut. */}
          <label className="flex min-h-11 items-center gap-1.5 text-sm text-foreground">
            <Switch checked={!!row.samedi_ok}
                    onCheckedChange={v => patch(row, { samedi_ok: v })}
                    aria-label={`Autorisée le samedi, relance ${row.ordre}`} />
            Samedi
          </label>
          <label className="flex min-h-11 items-center gap-1.5 text-sm text-foreground">
            <Switch checked={row.actif} onCheckedChange={v => patch(row, { actif: v })}
                    aria-label={`Active, relance ${row.ordre}`} />
            Active
          </label>
          {!lectureSeule && (
            <IconButton className="justify-self-start" variant="ghost" size="sm"
                        aria-label={`Supprimer la relance ${row.ordre}`}
                        onClick={() => setASupprimer(row)}>
              <Trash2 className="size-4" />
            </IconButton>
          )}
          </div>
          {row.samedi_ok && !CANAUX_SILENCIEUX.includes(row.canal) && (
            <p data-testid={`cre-samedi-appel-${row.id}`}
               className="w-full text-[12.5px] text-amber-700 dark:text-amber-300">
              Cette relance est un {CANAL_LABEL[row.canal] || row.canal} :
              ouvrir le samedi fera sonner le téléphone du prospect un jour de
              week-end. Le samedi est prévu pour les canaux silencieux
              (WhatsApp, e-mail).
            </p>
          )}
          </div>
          </Relance>
        </div>
      ))}
      </fieldset>
      {/* CAD24 — la case « Dimanche » ci-dessus (ouverte à l'édition par
          CAD53) ne dit pas la RÈGLE qu'elle commande : une seule touche par
          cadence, une fenêtre de trois heures, et une heure cible qui n'est
          honorée que dedans. Le fondateur réglait une heure sans savoir
          laquelle comptait. */}
      <p className="pt-1 text-xs text-muted-foreground"
         data-testid={`cadence-regle-dimanche-${cadence}`}>
        Une seule relance par cadence peut être autorisée le dimanche, entre 16 h et 19 h.
        C'est le rendez-vous réservé aux prospects qu'on ne trouve jamais en semaine.
        Son heure cible n'est respectée que si elle tombe entre ces heures. Sinon la relance
        est prévue à 16 h 30.
      </p>
      <ConfirmDialog
        open={aSupprimer != null}
        onOpenChange={o => { if (!o) setASupprimer(null) }}
        title="Supprimer cette relance ?"
        description={
          `« ${aSupprimer?.libelle ?? ''} » ne sera plus prévue pour les prochains `
          + `plans. ${AVERTISSEMENT_NON_RETROACTIF}`
        }
        confirmLabel="Supprimer"
        loading={suppression}
        onConfirm={confirmerSuppression}
      />
    </div>
  )
}

// CAD143 (21/09/2026) — la cadence « Générique » (`Cadence.GENERIQUE`, 5
// barreaux J+2/5/10/20/35) n'a pas d'onglet d'édition alors qu'elle reste
// LUE et actionnable côté fiche : des leads d'avant le protocole v3 tournent
// encore dessus (`materialiser_touche_suivante` ne l'exclut pas). Aucun
// appelant ne DÉMARRE plus de cadence générique (round 2) — cet onglet est
// donc en LECTURE SEULE, pour que le fondateur puisse au moins la voir ; rien
// n'est réorganisé, les trois onglets ci-dessus sont inchangés.
const CADENCE_GENERIQUE = {
  value: 'generique',
  label: 'Générique — historique, ne plus assigner',
}

function CadenceTableReadOnly({ cadence }) {
  const [rows, setRows] = useState(null)
  const [echec, setEchec] = useState(null)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setEchec(null); setEssai(n => n + 1) }

  useEffect(() => {
    let cancelled = false
    // Toutes les pages (ERR-LISTES-PAGE1-17-SITES), jamais la seule page 1.
    fetchAllPages((page, o) => parametresApi.getCadenceRelance(cadence, { page, ...o })
      .then(r => r?.data))
      .then(data => { if (!cancelled) setRows(asList(data)) })
      .catch((e) => { if (!cancelled) setEchec(e || true) })
    return () => { cancelled = true }
  }, [cadence, essai])

  if (echec) return <EchecLecture erreur={echec} onRetry={reessayer} />
  if (rows === null) return <Spinner />
  if (rows.length === 0) {
    return <p className="py-2 text-xs text-muted-foreground">Aucune relance pour cette cadence.</p>
  }
  return (
    <div className="space-y-2" data-testid={`cadence-table-${cadence}`}>
      {rows.map(row => (
        <div key={row.id}
             className="flex flex-wrap items-center gap-4 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">
          <span className="w-8 shrink-0">#{row.ordre}</span>
          <span className="text-foreground">{row.libelle}</span>
          <span>J+{row.delai_jours}</span>
          <span>{CANAUX.find(c => c.value === row.canal)?.label ?? row.canal}</span>
          <span>{row.actif ? 'Active' : 'Inactive'}</span>
        </div>
      ))}
    </div>
  )
}

export default function CadenceRelanceEditor({ lectureSeule = false }) {
  const [tab, setTab] = useState('contact')
  const [gabarits, setGabarits] = useState([])

  useEffect(() => {
    parametresApi.getMessages()
      .then(r => setGabarits(asList(r.data).map(m => ({ cle: m.cle, label: m.label }))))
      .catch(() => setGabarits([]))
  }, [])

  return (
    <Tabs value={tab} onValueChange={setTab} data-testid="cadence-relance-editor">
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        {CADENCES.map(c => (
          <TabsTrigger key={c.value} value={c.value}>{c.label}</TabsTrigger>
        ))}
        <TabsTrigger value={CADENCE_GENERIQUE.value} className="whitespace-normal text-left">{CADENCE_GENERIQUE.label}</TabsTrigger>
      </TabsList>
      {!lectureSeule && <PhrasePortee section="cadences" className="my-2" />}
      {CADENCES.map(c => (
        <TabsContent key={c.value} value={c.value}>
          {c.value === 'reveil' && (
            // CAD68 — le moteur (apps.crm.services._adapter_gabarits_reveil)
            // remplace le gabarit choisi ici selon le dossier du lead : le
            // texte réglé pour la ligne J60 ne part donc jamais tel quel.
            <p className="mb-2 text-xs text-muted-foreground"
               data-testid="reveil-gabarit-note">
              Gabarit choisi selon que le lead a déjà reçu un devis : à J30, « reveil_a1 »
              part s'il en a déjà reçu un, « reveil_a2 » sinon ; à J60, tous reçoivent
              « reveil_a3 » — le gabarit réglé ici pour la ligne J60 ne part jamais tel quel.
            </p>
          )}
          <CadenceTable cadence={c.value} gabarits={gabarits}
                        lectureSeule={lectureSeule} />
        </TabsContent>
      ))}
      <TabsContent value={CADENCE_GENERIQUE.value}>
        <CadenceTableReadOnly cadence={CADENCE_GENERIQUE.value} />
      </TabsContent>
    </Tabs>
  )
}
