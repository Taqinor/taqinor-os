import {
  Fragment, useEffect, useState, useRef,
} from 'react'
import { CalendarClock } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import crmApi from '../../api/crmApi'
import {
  Card, CardHeader, CardTitle, CardDescription, CardContent, Segmented,
  Button, Input, Progress,
} from '../../ui'
import LigneSuivi from '../../features/crm/relances/LigneSuivi'
import ArretCadenceChamps from '../../features/crm/relances/ArretCadenceChamps'
import { FiltresFile, SuiteFile, useFiltreEtTranche } from '../../features/crm/relances/FileSuivi'
import useFileSuivi from '../../features/crm/relances/useFileSuivi'
import suiviApi from '../../features/crm/relances/suiviApi'
import useNouveautes from '../../features/crm/relances/useNouveautes'
import BandeauNouveautes from '../../features/crm/relances/BandeauNouveautes'
import GroupeSuivi from '../../features/crm/relances/GroupeSuivi'
import RappelsManuels from '../../features/crm/relances/RappelsManuels'
import { PAGE_MAXI, suiteDe } from '../../features/crm/relances/pagesFile'
import { aDessiner, suitesDeGroupes } from '../../features/crm/relances/groupesFile'
import BandeauAnnuler from '../../features/crm/relances/BandeauAnnuler'
import FaitAujourdhui from '../../features/crm/relances/FaitAujourdhui'
import { EtatFile, FileEnChargement, FilePasArrivee, FiltreSansResultat } from '../../features/crm/relances/EtatsFile'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import ToucheMessageDialog from '../../features/crm/relances/ToucheMessageDialog'
import useEstTelephone from '../../hooks/useEstTelephone'
import BoutonDeleguerDossiers from '../../features/crm/relances/DelegationDialog'
import { formatNumber } from '../../lib/format'
import { dontRappelsManuels, nombre, pl } from './controleSuiviTexte'
import { aujourdhuiCasa, heureCasa, jourTitre } from '../../features/crm/relances/datesSuivi'

/* ============================================================================
   RELANCE FOUNDATION / MRY14 — panneau « Relances du jour » v2, aujourd'hui
   titré « À faire aujourd'hui » (plan de relance structuré multi-touches,
   crm.RelanceEtape). Liste les étapes dues
   AUJOURD'HUI + EN RETARD (scope=all par défaut, mêmes règles de portée que
   le reste du CRM — voir crm.selectors.relance_etapes_dues). Trois cadences
   nommées (contact/après devis/réveil, MRY4/MRY5) : message prêt + WhatsApp
   (MRY13, aperçu-puis-clic, décision D5 — AUCUN envoi automatique), appel
   (`tel:`), Fait (avec issue/note/rappel — MRY10, déclenche les règles
   d'arrêt de MRY9), Sauter, Reporter (décale cette touche ET les suivantes,
   MRY10).

   MRY31 — `RelanceEtapeRow` (badges + panneaux Fait/Sauter/Reporter) est
   désormais EXTRAIT dans `features/crm/relances/RelanceEtapeRow.jsx`, partagé
   avec l'écran « Suivi des relances » et la frise de la fiche lead (MRY32).
   Ce widget l'importe tel quel — comportement/markup INCHANGÉS.

   MRY32 — sélecteur « Maintenant | Demain | 7 jours » (scopes
   `all`/`tomorrow`/`week` de MRY30). CAD44 (TRANCHÉ 21/09/2026, MRY32
   rouverte) : une ligne dont l'échéance tombe APRÈS aujourd'hui n'est plus en
   lecture seule — Appeler, WhatsApp et Reporter y sont actionnables (agir en
   avance), « Fait » et « Sauter » restent verrouillés (`enAvance`) : on ne
   coche jamais une touche qui n'a pas encore eu lieu. La frise de la fiche
   applique la MÊME règle.

   COCKPIT-CONTRÔLE F2 (fondateur, 30/09/2026) — la file du jour suit la
   cadence. Passe 2 : son titre est « À faire aujourd'hui » (« Ma journée » est
   déjà le nom de l'app terrain) et ses hooks de test sont `file-*`.
     · UNE file « Maintenant » : les relances dues aujourd'hui ou en retard ET
       les TÂCHES ouvertes (préparer le devis, décider la suite…) quelle que
       soit leur date — le serveur les y met (`file.maintenant`). Le sélecteur
       porte les compteurs du bloc `file` du contrat `relance_etape_v2`
       (Maintenant / Demain / 7 jours), jamais recomptés ici ;
     · filtres d'un clic Tout / Appels / Messages / Tâches, avec leur compteur —
       le SEUL calcul écran de ce widget, sur la liste chargée (`est_tache`,
       sinon canal appel ou message) ;
     · une ligne de progression sobre (`file.traitees_aujourdhui`,
       `file.maintenant`) ; rien quand les deux valent 0 ;
     · l'aide n'annonce plus « dues aujourd'hui ou en retard » pour les trois
       segments, et l'état vide est utile (« Voir demain (n) ») ;
     · le sous-bloc « N leads sans cadence » (CAD117) a disparu, avec l'appel
       `getKpiAdherence` (méthode retirée de `crmApi.js`) qui ne servait qu'à lui : il mélangeait « jamais placé »
       et « sorti du suivi » — l'exception « Dossiers sans prochaine étape » du
       Contrôle du suivi (`ControleSuiviPanel.jsx`) le remplace. « Cadences
       échues à clore » reste.

   CAD50 — « Annuler »/« Arrêter » n'existaient que sur la fiche du lead.
   « Arrêter la cadence » (`crmApi.arreterCadence`, motif obligatoire — même
   contrat que `SectionPipeline.jsx RelanceCadenceControls`) se pose sur
   CHAQUE ligne : ce cockpit ne montre que des touches `a_faire`, donc une
   cadence toujours ouverte à arrêter. « Annuler » (retour arrière à 24h,
   `crmApi.annulerRelanceEtape`) n'a en revanche RIEN à annuler dans la liste
   ci-dessous par construction : le serveur ne sert ici que des étapes encore
   `a_faire` (`crm.selectors.relance_etapes_dues`), jamais fait/sautée. Les
   gestes de la séance sont donc gardés à part (`useGestesSuivi`) : « Dernier
   geste » (`BandeauAnnuler`, L5S-146) propose d'annuler le dernier, puis celui
   d'avant ; ceux du jour se relisent dans « Fait aujourd'hui ».
   ========================================================================== */

// Chaque segment lit SON compteur dans le bloc `file` du serveur (`cle`).
const SCOPES = [
  { value: 'all', label: 'Maintenant', cle: 'maintenant' },
  { value: 'tomorrow', label: 'Demain', cle: 'demain' },
  { value: 'week', label: '7 jours', cle: 'semaine' },
]

// L'aide dit CE que montre le segment choisi — plus jamais « dues aujourd'hui
// ou en retard » pour les trois.
const AIDE_SCOPE = {
  all: "Relances dues aujourd'hui ou en retard, et tâches à traiter dès maintenant.",
  tomorrow: 'Relances prévues demain.',
  week: 'Relances prévues dans les 7 prochains jours.',
}

// État vide par segment : dit ce que « rien » veut dire.
const VIDE_SCOPE = {
  all: 'Tout est traité pour maintenant.',
  tomorrow: 'Rien de prévu pour demain.',
  week: 'Rien de prévu dans les 7 prochains jours.',
}
// Les périodes sont sous la file : le titre dit laquelle on lit.
const QUAND_SCOPE = { tomorrow: ' demain', week: ' sous 7 jours' }
const TITRE_VIDE = { tomorrow: 'Demain est libre', week: 'La semaine est libre' }

// Casablanca EXPLICITE (jamais le fuseau du navigateur) — même trick que
// `RelancesSuiviPage.jsx`/`LeadCard.jsx` (`en-CA` -> AAAA-MM-JJ, comparable
// par simple ordre de chaîne). Copié plutôt qu'importé (même motif que
// `CadenceFrise.jsx heureDueAt` — deux dérivations de présentation
// indépendantes du même state, pas une logique métier partagée).
// CAD50 — « Arrêter la cadence » depuis la ligne, motif OBLIGATOIRE (même
// contrat que `SectionPipeline.jsx RelanceCadenceControls`, jamais recopié —
// deux petits composants indépendants sur le même appel serveur). Rendu en
// `<li>` SIBLING de `RelanceEtapeRow` (jamais À L'INTÉRIEUR : ce composant
// est possédé par une autre lane) — les deux sont des enfants directs du même
// `<ul>` via un `Fragment` keyé.
function ArreterCadenceControl({ leadId, onArreter }) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [busy, setBusy] = useState(false)

  if (leadId == null) return null

  const confirmer = async () => {
    const m = motif.trim()
    if (!m) return
    setBusy(true)
    try {
      const ok = await onArreter(leadId, m)
      if (ok) { setOuvert(false); setMotif('') }
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-1.5 pb-1 pl-1" data-testid="cad50-arreter">
      <ArretCadenceChamps
        ouvert={ouvert} motif={motif} busy={busy}
        onOuvrir={() => setOuvert(true)}
        onFermer={() => { setOuvert(false); setMotif('') }}
        onMotif={setMotif} onConfirmer={confirmer}
      />
    </li>
  )
}

// CAD99 — seuil de retard INITIAL de la liste « cadences échues à clore ».
// Le sélecteur CAD75 exige que l'APPELANT fournisse ce nombre et l'affiche :
// ni la tâche ni un réglage société ne le portent. C'est une valeur
// d'AFFICHAGE, visible et modifiable à l'écran (« en retard de plus de N
// jours »), jamais une règle métier — elle ne ferme rien, ne déplace rien.
const SEUIL_ECHUES_DEFAUT = 7

// CAD99 — la liste des dossiers dont la cadence est ÉCHUE et que personne n'a
// clos (moitié écran de CAD75). LECTURE SEULE : chaque ligne ouvre la fiche
// du lead, où la décision humaine se prend — aucun bouton de clôture ici
// (garde-fou de la tâche). Absente quand le serveur ne renvoie rien. Une
// lecture ratée ne vide jamais la liste : elle se dit et se relance.
function CadencesEchues({ navigate, masque }) {
  const [seuil, setSeuil] = useState(SEUIL_ECHUES_DEFAUT)
  const [lignes, setLignes] = useState([])
  const [ouvert, setOuvert] = useState(false)
  const [erreur, setErreur] = useState(false)
  // Le seuil et l'heure des lignes à l'écran (dernière lecture réussie).
  const [reussite, setReussite] = useState(null)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let active = true
    // Garde défensive (même motif que CAD117) : les suites existantes
    // mockent `crmApi` sans `getCadencesEchues` — la section se tait.
    if (typeof crmApi.getCadencesEchues !== 'function') return undefined
    crmApi.getCadencesEchues({ jours: seuil })
      .then((r) => {
        if (!active) return
        setErreur(false)
        setLignes(r.data?.results ?? [])
        setReussite({ seuil, instant: new Date().toISOString() })
      })
      .catch(() => { if (active) setErreur(true) })
    return () => { active = false }
  }, [seuil, essai])

  const panne = erreur && (
    <BlocPanne
      role={reussite ? 'status' : 'alert'} className="mb-2" data-testid="echues-panne"
      onReessayer={() => setEssai((n) => n + 1)}
    >
      {reussite
        ? `Pas à jour — le serveur n’a pas répondu. Suivis à clore à jour à ${heureCasa(reussite.instant)?.replace(':', ' h ')}`
          + `${reussite.seuil === seuil ? '' : `, en retard de plus de ${reussite.seuil} j`}.`
        : 'La liste des suivis à clore n’a pas pu être chargée.'}
    </BlocPanne>
  )

  // F6 — pas de compte tant que la file n'est pas lue (chargement ou panne).
  if (masque || lignes.length === 0) return panne || null
  return (
    <div className="mb-3" data-testid="cad99-cadences-echues">
      {panne}
      <button
        type="button"
        className="text-xs font-medium text-warning-text hover:underline"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
      >
        {lignes.length} suivi{lignes.length > 1 ? 's' : ''} en retard à clore
      </button>
      {ouvert && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          <label className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Dernière étape en retard de plus de
            <Input
              type="number" min={0} step="1" className="w-16"
              aria-label="Retard de plus de (jours)"
              value={seuil}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(n) && n >= 0) setSeuil(n)
              }}
            />
            jours — personne n’a clos ces fiches : ouvrez-les pour décider (aucune clôture automatique).
          </label>
          <ul className="flex flex-col gap-1">
            {lignes.map((ligne) => (
              <li key={ligne.etape_id}>
                <button
                  type="button"
                  className="w-full rounded-md border border-border p-1.5 text-left text-xs hover:bg-muted"
                  onClick={() => navigate(`/crm/leads?lead=${ligne.lead_id}`)}
                >
                  <span className="font-medium">{ligne.lead}</span>
                  {ligne.ville ? ` · ${ligne.ville}` : ''}
                  {` · ${ligne.libelle} · en retard de ${ligne.jours_de_retard} j`}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** La progression du jour, sobre : deux nombres du serveur et une barre fine.
 *  Rien quand les deux valent 0. La barre est un simple dessin de la part
 *  « traitées » sur (traitées + restantes) — aucun pourcentage n'est écrit. */
function Progression({ file }) {
  const traitees = Number(file?.traitees_aujourdhui) || 0
  const restantes = Number(file?.maintenant) || 0
  if (traitees === 0 && restantes === 0) return null
  const part = Math.round((traitees / (traitees + restantes)) * 100)
  return (
    <div className="mb-3" data-testid="file-progression">
      <p className="text-xs text-muted-foreground">
        {formatNumber(traitees)} {pl(traitees, 'traitée', 'traitées')} aujourd&apos;hui
        {' · '}
        {formatNumber(restantes)} {pl(restantes, 'restante', 'restantes')}
      </p>
      <Progress value={part} className="mt-1 h-1" aria-label="Avancement de la journée" />
    </div>
  )
}

export default function RelancesDuJourWidget({ onChange, rafraichir = 0, onLecture, habiller, enCoque = false } = {}) {
  const navigate = useNavigate()
  const {
    relireLead, relireFiche, scope, setScope, loading, error, etapes, reussite, file, pages, lectureSuite, chargerSuite, busyId,
    signaler, charger, retirer, retirerFiche, traiter, annuler, bandeau, mouvement, echecs, reessayer, arreterCadenceLead,
  } = useFileSuivi({ onChange, rafraichir })
  const telephone = useEstTelephone()
  // Relecture ratée après une réussite (lignes à l'écran, ou file lue vide dans
  // cette fenêtre) : on garde ce qui est montré au lieu d'annoncer une panne nue.
  const perimee = error && (etapes.length > 0 || reussite?.scope === scope)
  const { filtre, canal, setFiltre, limite, garde, libelleVide, voirSuite, montrerJusqua } = useFiltreEtTranche(scope)
  const [messageEtape, setMessageEtape] = useState(null)

  // L5S-211 — le bandeau de la coque dit l'avancement et l'heure de lecture : ce sont les nombres du bloc
  // `file` et l'instant de la dernière lecture réussie, jamais recomptés.
  const faites = file && Number.isInteger(file.traitees_aujourdhui) ? file.traitees_aujourdhui : null
  const total = faites !== null && Number.isInteger(file.maintenant) ? faites + file.maintenant : null
  const lueA = reussite?.instant ?? null
  const attente = loading ? 'chargement' : error ? 'panne' : null
  useEffect(() => {
    onLecture?.({ faites, total, lueA, attente })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seul un changement de nombre, d'heure ou d'état est à dire.
  }, [faites, total, lueA, attente])

  // Sélecteur : le compteur du segment vient du bloc `file`, jamais recompté.
  const optionsScope = SCOPES.map(({ value, label, cle }) => ({
    value,
    // L5S-173 — pendant un chargement ou après une panne, aucun nombre d'avant ne se lit comme celui de maintenant.
    label: file && !loading && !error && Number.isFinite(file[cle]) ? `${label} (${formatNumber(file[cle])})` : label,
  }))

  const toutes = etapes.filter(garde)
  // L5S-135 — les groupes ne valent que pour « Maintenant » : leurs titres viennent du serveur, l'ordre aussi.
  const maintenant = scope === 'all'
  const [replies, setReplies] = useState([])
  const plier = (cle) => setReplies((r) => (r.includes(cle) ? r.filter((c) => c !== cle) : [...r, cle]))
  // L5S-227 — la file se lit par pages : ses nombres sont ceux du bloc `file`, jamais ceux des lignes lues. Sous un
  // filtre, le serveur ne dit pas le compte de chaque groupe : tant que la suite manque, le titre n'en porte aucun.
  const comptes = maintenant && file?.canaux ? { ...file.canaux, tout: file.maintenant } : null
  const suiteServie = maintenant ? suiteDe(pages, canal) : null
  const titres = maintenant ? (file?.groupes ?? []).map((g) => (canal ? { ...g, compte: suiteServie ? null : undefined } : g)) : []
  const groupes = aDessiner(suitesDeGroupes(toutes, titres), limite, replies)
  const visibles = groupes.flatMap((g) => g.lignes)
  const repliees = groupes.reduce((n, g) => n + (g.replie ? g.chargees : 0), 0)
  const nonLues = suiteServie ? Math.max(1, (comptes?.[canal ?? 'tout'] ?? 0) - toutes.filter((e) => !e.exemple && !e.part).length) : 0
  const reste = toutes.length - repliees - visibles.length + nonLues
  const etatSuite = lectureSuite?.canal === canal ? lectureSuite.etat : null
  // La page suivante est lue quand il manque des lignes à montrer : « Voir les suivantes », un filtre, des lignes
  // traitées, un groupe replié. Un groupe replié se passe par grandes pages.
  const manque = suiteServie !== null && toutes.length - repliees < limite
  const lireLaSuite = () => chargerSuite(canal, groupes.at(-1)?.replie ? PAGE_MAXI : undefined)
  useEffect(() => {
    if (manque && !loading && lectureSuite?.etat !== 'charge' && etatSuite !== 'panne') lireLaSuite()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rejoué quand ce qui manque ou l'état d'une lecture change.
  }, [manque, loading, error, pages, lectureSuite, canal])
  const nouveautes = useNouveautes({ actif: maintenant && !loading, etapes, prochain: suiteDe(pages, null) ? file?.prochain_rappel_promis_a : null, instant: reussite?.scope === scope ? lueA : null })
  // « Afficher » relit la file, puis mène à ce que l'avis annonçait : la première ligne arrivée depuis, sinon le
  // premier rappel promis. Un groupe replié, un filtre ou la tranche de 50 ne la cachent pas.
  const aTrouver = useRef(null)
  const [trouvee, setTrouvee] = useState(null)
  // Les fiches arrivées en dernier portent les plus grands numéros : la première d'entre elles dans l'ordre servi.
  const chercherNouvelle = async (avant) => {
    try {
      const ordre = (await suiviApi.ordreDeLaFile()).data?.ordre ?? []
      const recentes = [...new Set(ordre.map((o) => o.lead))].sort((a, b) => b - a).slice(0, avant.nouvelles)
      const rang = ordre.findIndex((o) => recentes.includes(o.lead))
      if (rang < 0 || aTrouver.current !== avant) return
      avant.cible = ordre[rang].etape
      chargerSuite(null, rang + 1)
    } catch {
      aTrouver.current = null  // l'avis est parti avec la relecture ; les lignes, elles, sont à jour
    }
  }
  const afficherNouveautes = () => {
    aTrouver.current = { connues: new Set(etapes.map((e) => e.id)), nouvelles: nouveautes.nouvelles, promis: nouveautes.promis[0], lueA }
    charger()
  }
  useEffect(() => {
    const avant = aTrouver.current
    if (!avant || avant.lueA === lueA || lectureSuite?.etat === 'charge') return
    const tete = etapes.filter((e) => !e.horsTete)
    // L5S-227 — au-delà de la dernière ligne connue, c'est la suite de la file, pas une nouveauté.
    const fin = pages.suite ? tete.findLastIndex((e) => avant.connues.has(e.id)) : tete.length
    const neuve = avant.loin ? -1 : tete.findIndex((e, i) => i < fin && !avant.connues.has(e.id))
    const promise = Date.parse(avant.promis?.promis_le)
    const rang = neuve >= 0 ? neuve : tete.findIndex((e) => (avant.cible ? e.id === avant.cible
      : avant.promis && (avant.promis.id ? e.id === avant.promis.id : Date.parse(e.promis_le) === promise)))
    if (rang < 0) {
      if (!pages.suite || lectureSuite) { aTrouver.current = null; return }
      // Ce que l'avis annonçait est plus loin que la partie lue : on lit jusque-là.
      avant.loin = true
      if (avant.nouvelles > 0 && !avant.cible) chercherNouvelle(avant)
      else chargerSuite(null, PAGE_MAXI)
      return
    }
    aTrouver.current = null
    setReplies([])
    montrerJusqua(rang)
    setTrouvee({ id: tete[rang].id })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seule une lecture plus récente, puis ses pages, répondent à « Afficher ».
  }, [lueA, pages, lectureSuite])
  useEffect(() => {
    if (!trouvee) return
    const ligne = document.querySelector(`[data-ligne="${trouvee.id}"]`)
    ligne?.scrollIntoView?.({ block: 'center' })
    ligne?.querySelector('a, button')?.focus({ preventScroll: true })
  }, [trouvee])
  const illisible = error && !perimee

  // Sous la coque, le titre porte le compte servi de la période et les filtres tiennent sur sa ligne ; le
  // bandeau dit déjà l'avancement : la jauge ne reste que pour les lecteurs d'écran.
  const restantes = file?.[SCOPES.find((s) => s.value === scope)?.cle]
  const titre = enCoque && Number.isInteger(restantes) && !loading && !error
    ? `${formatNumber(restantes)} ${pl(restantes, 'relance', 'relances')} à faire${QUAND_SCOPE[scope] ?? ''}`
    : "À faire aujourd'hui"
  const porte = (
    <>
      <Link to="/crm/relances" className="text-xs font-medium text-primary-text hover:underline">
        Voir le suivi
      </Link>
      {/* 17/11/2026 — confier ses dossiers (et leurs touches) à un collègue. */}
      <BoutonDeleguerDossiers onDone={() => { charger(); signaler() }} />
    </>
  )
  // L5S-286 (maquette) — dans la coque, le titre et les pastilles sont au-dessus de la pièce blanche ; les périodes et
  // ces portes, absentes de la maquette, passent sous la file.
  const teteDehors = enCoque && Boolean(habiller)
  // L5S-173 — pas arrivée : les pastilles gardent leur place, sans aucun nombre.
  const filtres = <FiltresFile lignes={etapes} actif={filtre} onChoisir={setFiltre} comptes={comptes} attente={loading || illisible} />
  const periodes = (
    <Segmented
      className="max-w-full flex-wrap" size="sm" aria-label="Période de la file"
      options={optionsScope} value={scope} onChange={setScope}
    />
  )

  const dernierGeste = <BandeauAnnuler {...bandeau} onOuvrirMessage={setMessageEtape} />

  const dessiner = (etape) => (
        <LigneSuivi
      key={etape.id}
        etape={etape} busyId={busyId} navigate={navigate}
        enAvance={etape.due_date > aujourdhuiCasa()}
        onFait={(id, payload) => traiter(id, 'fait', payload)}
        onSauter={(id, note) => traiter(id, 'sauter', note)}
        onReporter={(id, dueAt) => traiter(id, 'reporter', dueAt)} joursOuvres={file?.jours_ouvres}
        echec={echecs[etape.id]} onReessayer={reessayer}
        onOuvrirMessage={setMessageEtape}
        // CAD101 — « pièce reçue » : la touche est close et une étape
        // « préparer le devis » est née. L5S-125 : seule la fiche est relue.
        onPieceRecue={(id) => { retirer(id); relireLead(etape.lead) }}
        // SUIVI-BLOCAGE — une visite planifiée / déplacée / abandonnée
        // ferme, annule ou décale des étapes : les lignes de la fiche
        // sont fusionnées EN PLACE (`key` inchangée).
        onVisiteChanged={() => relireLead(etape.lead)}
        // CAD152 — une réponse écrite sur la fiche depuis le panneau
        // d'appel : le score servi a changé, la fiche seule est relue.
        onLeadEcrit={() => relireFiche(etape.lead)} onFicheSortie={retirerFiche}
        // L5S-139 — « Arrêter le suivi » est rangé sous « ⋯ ».
        pied={etape.exemple ? null : <ArreterCadenceControl leadId={etape.lead} onArreter={arreterCadenceLead} />}
      />
  )

  const carte = (
    <Card data-testid="relances-du-jour-widget">
      {!teteDehors && (
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4" /> {titre}</CardTitle>
            <CardDescription>{AIDE_SCOPE[scope]}</CardDescription>
          </div>
          {/* MRY31 — porte vers l'écran « Suivi des relances » (tous jours,
              tous statuts, filtre Responsable) — ce widget reste volontairement
              limité à la file d'action. */}
          <div className="flex shrink-0 flex-col items-end gap-1">{porte}</div>
        </CardHeader>
      )}
      <CardContent>
        {!teteDehors && <div className="mb-3">{periodes}</div>}
        {enCoque ? <div className="sr-only"><Progression file={file} /></div> : <Progression file={file} />}
        {/* CAD99 — les cadences échues que personne n'a closes (CAD75),
            en lecture seule. */}
        <CadencesEchues navigate={navigate} masque={Boolean(attente)} />
        {/* AERR101 — relecture échouée après une réussite : ce qui est à l'écran
            reste, avec son heure (Casablanca) + Réessayer. */}
        {perimee && (
          <BlocPanne role="status" className="mb-2" data-testid="file-pas-a-jour" onReessayer={charger}>
            Pas à jour — le serveur n’a pas répondu.
            {/* L'heure ne vaut que pour les lignes du segment affiché. */}
            {reussite?.scope === scope && ` Liste à jour à ${heureCasa(reussite.instant)?.replace(':', ' h ')}.`}
          </BlocPanne>
        )}
        {maintenant && !illisible && !loading && (file?.ordre_phrase || nouveautes.nouvelles > 0 || nouveautes.promis.length > 0) && (
          <BandeauNouveautes
            ordre={etapes.length > 0 ? file?.ordre_phrase : null} court={telephone} titree={Boolean(groupes[0]?.titre)} {...nouveautes} onAfficher={afficherNouveautes}
          />
        )}
        {loading ? (
          <FileEnChargement titreDeGroupe={maintenant} />
        ) : error && !perimee ? (
          <FilePasArrivee onReessayer={charger}>La file du jour n’a pas pu être chargée.</FilePasArrivee>
        ) : etapes.length === 0 && !suiteServie ? (
          // « C'est fait » ne se dit que si des étapes ont été faites aujourd'hui (nombre servi).
          <EtatFile
            // Relue sans succès : vide à la dernière lecture, mais rien ne dit que c'est fini.
            genre={error ? 'panne' : 'fini'} role={undefined} data-testid="file-vide"
            titre={error ? 'Liste vide à la dernière lecture' : TITRE_VIDE[scope] ?? (faites > 0 ? 'C’est fait pour aujourd’hui' : 'Rien à faire maintenant')}
            /* État vide UTILE : la suite de la journée est un clic, avec son compteur. */
            geste={scope === 'all' && file?.demain > 0 && (
              <Button type="button" variant="outline" onClick={() => setScope('tomorrow')}>
                Voir demain ({formatNumber(file.demain)})
              </Button>
            )}
          >
            {!error && scope === 'all' && faites > 0 && <p>{formatNumber(faites)} {pl(faites, 'étape faite', 'étapes faites')} aujourd’hui.</p>}
            {!error && <p>{VIDE_SCOPE[scope]}</p>}
            {!error && scope === 'all' && !faites && <p>Les suivis démarrent seuls à l&apos;arrivée d&apos;un lead.</p>}
          </EtatFile>
        ) : (
          <>
            {!teteDehors && filtres}
            {/* A2-17 — listée, jamais comptée (K7) : on le dit. */}
            {etapes.some((e) => e.exemple) && (
              <p className="mb-2 text-xs text-muted-foreground">Plus votre fiche d’exemple, hors compteurs.</p>
            )}
            {toutes.length === 0 && suiteServie && etatSuite !== 'panne' ? (
              <FileEnChargement />
            ) : toutes.length === 0 && !suiteServie ? (
              <FiltreSansResultat reste={comptes?.tout ?? etapes.filter((e) => !e.exemple).length} onEnlever={() => setFiltre('tout')} data-testid="file-filtre-vide">
                {libelleVide}
              </FiltreSansResultat>
            ) : (
              groupes.map((g, rang) => {
                const lignes = <ul className="space-y-2">{g.lignes.map(dessiner)}</ul>
                return g.titre ? (
                  <GroupeSuivi
                    key={g.cle} titre={g.titre} compte={g.compte} replie={g.replie}
                    onReplier={g.cle === 'en_retard' ? () => plier(g.cle) : undefined}
                  >
                    {lignes}
                  </GroupeSuivi>
                ) : <Fragment key={`sans-${rang}`}>{lignes}</Fragment>
              })
            )}
            <SuiteFile reste={reste} onSuite={voirSuite} etat={etatSuite} onReessayer={lireLaSuite} />
          </>
        )}
        {maintenant && !illisible && !loading && <RappelsManuels rappels={file?.rappels_manuels} />}
        {/* D-SUIVI-24 — LE nombre de retards (le même que le contrôle) et sa part sans étape, quand le serveur les sert. */}
        {maintenant && !illisible && !loading && dontRappelsManuels(file?.en_retard?.rappels_manuels) && Number.isInteger(file.en_retard.total) && (
          <p className="cs-controle__nom" data-testid="file-retards-manuels">
            {nombre(file.en_retard.total)} {pl(file.en_retard.total, 'retard', 'retards')} en tout, {dontRappelsManuels(file.en_retard.rappels_manuels)}.
          </p>
        )}
        {faites !== null && <FaitAujourdhui compte={faites} lueA={lueA} onAnnuler={annuler} />}
        {/* L5S-146 — seul, le widget porte « Dernier geste » ; dans la disposition, c'est le pied de la file. */}
        {!habiller && dernierGeste}
        {teteDehors && <div className="cs-file__suite">{periodes}{porte}</div>}
      </CardContent>
      <ToucheMessageDialog
        etape={messageEtape}
        open={!!messageEtape}
        onOpenChange={(o) => { if (!o) setMessageEtape(null) }}
        // Un message ouvert depuis l'ERP vaut premier contact : le contrôle est relu.
        onSent={() => relireLead(messageEtape.lead)}
        // CAD63 — la langue du client vient d'être enregistrée depuis
        // l'aperçu : la fiche seule est relue (`lead_langue` a changé).
        onLangueEnregistree={() => relireFiche(messageEtape.lead)}
      />
    </Card>
  )

  // L5S-134 — le cockpit pose la file dans sa disposition (colonne de droite) ; seul, le widget se dessine tel quel.
  return habiller
    ? habiller({
      carte, lignes: loading ? [] : visibles, entiere: loading ? [] : etapes, illisible,
      chargement: loading, ouvrirMessage: setMessageEtape, bandeau: dernierGeste, mouvement, relireLead, telephone,
      onSuite: !loading && reste > 0 ? (etatSuite === 'panne' ? lireLaSuite : etatSuite === 'charge' ? () => {} : voirSuite) : null,
      tete: teteDehors && (
        <div className="cs-suivi-titre">
          <h2 className="cs-suivi-compte">{titre}</h2>
          {telephone && <p className="cs-suivi-date">{jourTitre(aujourdhuiCasa())}</p>}
        </div>
      ),
      filtres: teteDehors && (loading || illisible || etapes.length > 0) && filtres,
    })
    : carte
}
