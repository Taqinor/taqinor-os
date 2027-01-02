import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Users, UserPlus, Map as MapIcon } from 'lucide-react'
import { ModuleHero } from '../../ui/module'
import { Badge, Button } from '../../ui'
// NTI18N1 — rollout i18n : premier écran CRM migré (sous-titre du cockpit).
import { useT } from '../../i18n'
import { formatDate, formatNumber } from '../../lib/format'
import crmApi from '../../api/crmApi'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import CrmInsightsPanel from './leads/CrmInsightsPanel'
import DormantAccountsWidget from './DormantAccountsWidget'
import PortfolioWidget from './dashboard/PortfolioWidget'
import RelancesDuJourWidget from './RelancesDuJourWidget'
import ControleSuiviPanel from './ControleSuiviPanel'
import KpiRelancesPanel from './KpiRelancesPanel'
import PlacementAnciensLeadsCard from './PlacementAnciensLeadsCard'
import ListeFroideCard from './ListeFroideCard'
import { ChiffresCockpit } from '../../ui/module/ChiffresCockpit'
import CoqueSuivi from '../../features/crm/relances/coque/CoqueSuivi'
import Piece from '../../features/crm/relances/coque/Piece'
import DispositionSuivi, { EquipeSuivi } from '../../features/crm/relances/ColonneSuivi'
import { resumeEquipe } from '../../features/crm/relances/libellesSuivi'

/* ============================================================================
   ODY15 — Cockpit CRM : porte d'entrée de l'app (ModuleHero VX15 + actions
   rapides + KPI), premier item de `nav.items` (`/crm/cockpit`) — la même
   convention que `nav.items[0].to` déjà lue ailleurs comme « cockpit du
   module » (VX9 AppLauncher, VX10 PinnedApps, VX46 préférence d'atterrissage,
   cf. `pages/preferences/prefs.js:resolveLandingPath`).
   ----------------------------------------------------------------------------
   Aucune écriture, aucune liste téléchargée pour un nombre (L5S-223) : le
   compteur des leads actifs est servi par `leads/compteurs/`, celui des clients
   par le `count` de leur liste lue à une ligne ; le détail KPI réutilise TEL QUEL le panneau
   d'insights existant (VX219/WR9, `leads/CrmInsightsPanel.jsx` — objectifs,
   ROI par source, SLA premier contact). Zéro deuxième implémentation, zéro
   registre d'apps local (ODY1 reste l'unique source « mes apps »).
   ========================================================================== */
// PARAM-CADENCE (décision fondateur 25/09/2026 — « regarde aussi le
// cockpit, que tout soit bien fait maintenant que la cadence est bien
// faite ») — les trois compteurs intermédiaires de la chaîne
// appel → visite → devis → suivi de proposition, absents du cockpit jusqu'ici.
// PERSONNELS (même portée que la file du jour, transparence CKP5 : le
// manager voit les mêmes chiffres). Forme `chaine_commerciale` (contrat
// committé `apps/crm/contract_samples/chaine_commerciale.json`, PACT10) :
// aucun chiffre calculé ici, le serveur sert les comptes et les dates.
const TUILES_CHAINE = [
  { cle: 'joints_sans_devis', titre: 'Joints sans devis', dateChamp: 'joint_le' },
  { cle: 'visites_a_venir', titre: 'Visites à venir', dateChamp: 'visite_prevue_le' },
  { cle: 'devis_a_preparer', titre: 'Devis à préparer', dateChamp: 'prochaine_le' },
]

/** Une ligne « dossier » d'une tuile de la chaîne : nom, date utile de CETTE
 *  tuile, badges d'état servis tels quels par le serveur, lien vers la fiche
 *  lead (même route que les tuiles Clients/Leads actifs ci-dessus). */
function LigneChaineDossier({ lead, dateChamp, navigate }) {
  const date = lead[dateChamp]
  const nom = [lead.prenom, lead.nom].filter(Boolean).join(' ') || `Lead ${lead.id}`
  return (
    <li className="flex flex-wrap items-center gap-1.5 text-sm">
      <a
        href={`/crm/leads?lead=${lead.id}`}
        className="font-medium text-primary-text underline"
        onClick={(e) => {
          e.preventDefault()
          navigate(`/crm/leads?lead=${lead.id}`)
        }}
      >
        {nom}
      </a>
      {date && <span className="text-muted-foreground">{formatDate(date)}</span>}
      {lead.en_retard && <Badge tone="danger">en retard</Badge>}
      {lead.sans_devis && <Badge tone="warning">sans devis</Badge>}
      {lead.apres_visite && <Badge tone="outline">après visite</Badge>}
    </li>
  )
}

/** Une tuile (« Joints sans devis », « Visites à venir », « Devis à
 *  préparer ») : le total, puis les dossiers servis, puis « et N autres »
 *  si le serveur en a plus que ce qu'il a envoyé — `N` et `limite` viennent
 *  TOUJOURS de la réponse, jamais devinés côté écran. */
function TuileChaine({ cle, titre, data, dateChamp, limite, navigate }) {
  const total = data?.total ?? 0
  const leads = data?.leads ?? []
  const reste = total - leads.length
  return (
    <div className="rounded-lg border border-border bg-card p-3" data-testid={`chaine-tuile-${cle}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {titre}
        </span>
        <span
          className="font-display text-lg font-semibold tabular-nums"
          data-testid={`chaine-total-${cle}`}
        >
          {formatNumber(total)}
        </span>
      </div>
      {leads.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted-foreground">Aucune fiche.</p>
      ) : (
        <ul className="mt-1.5 space-y-2">
          {leads.map((lead) => (
            <LigneChaineDossier
              key={lead.id} lead={lead} dateChamp={dateChamp} navigate={navigate}
            />
          ))}
        </ul>
      )}
      {reste > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          et {reste} autre{reste > 1 ? 's' : ''} (au-delà des {limite} affichés ici)
        </p>
      )}
    </div>
  )
}

/** « Où en est la chaîne » — au-dessus de la file du jour. Une lecture ratée se
 *  dit et se relance à la place des tuiles ; un droit refusé (403) n'est pas une
 *  panne : le panneau reste absent. */
function ChaineCommercialePanel({ navigate }) {
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [tentative, setTentative] = useState(0)

  useEffect(() => {
    let active = true
    crmApi.getChaineCommerciale()
      .then((r) => { if (active) { setDonnees(r.data); setErreur(false) } })
      .catch((e) => { if (active) setErreur(e?.response?.status !== 403) })
    return () => { active = false }
  }, [tentative])

  if (erreur) {
    return (
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">Où en est la chaîne</h2>
        <BlocPanne onReessayer={() => setTentative((n) => n + 1)}>
          La chaîne commerciale n’a pas pu être chargée.
        </BlocPanne>
      </div>
    )
  }
  if (!donnees) return null

  return (
    <div data-testid="chaine-commerciale-panel">
      <h2 className="mb-2 text-sm font-semibold text-foreground">Où en est la chaîne</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {TUILES_CHAINE.map((t) => (
          <TuileChaine
            key={t.cle} cle={t.cle} titre={t.titre} dateChamp={t.dateChamp}
            data={donnees[t.cle]} limite={donnees.limite} navigate={navigate}
          />
        ))}
      </div>
    </div>
  )
}

/* L5S-224 — un compteur n'est connu qu'une fois SA lecture terminée.
   L5S-223 — le cockpit ne télécharge plus aucune liste : le nombre de leads actifs est
   compté par le serveur (`leads/compteurs/`), celui des clients est le `count` de leur liste
   paginée, lue à UNE ligne (`clients/?page_size=1`) : jamais une liste recomptée ici. */
const EN_ATTENTE = { clients: 'attente', leads: 'attente' }

const COMPTEUR_INCONNU = {
  attente: { signe: '…', texte: 'chargement en cours' },
  echec: { signe: '—', texte: 'indisponible' },
}

/** Les leads actifs, lus des nombres servis : ni archivés (`total` les écarte par défaut) ni perdus.
    `null` si la réponse ne porte pas deux entiers : jamais un nombre inventé. */
function leadsActifsServis(data) {
  const { total, perdus } = data || {}
  return Number.isInteger(total) && Number.isInteger(perdus) ? Math.max(0, total - perdus) : null
}

function valeurCompteur(etat, nombre) {
  const inconnu = COMPTEUR_INCONNU[etat]
  if (!inconnu) return formatNumber(nombre)
  return (
    <>
      <span aria-hidden="true">{inconnu.signe}</span>
      <span className="sr-only">{inconnu.texte}</span>
    </>
  )
}

/** Le nombre de clients : le `count` servi, `null` s'il n'est pas un entier. */
function clientsServis(data) {
  return Number.isInteger(data?.count) && data.count >= 0 ? data.count : null
}

function phrasePanne({ leads, clients }) {
  if (leads === 'echec' && clients === 'echec') return 'Les nombres de leads actifs et de clients n’ont pas pu être chargés.'
  if (leads === 'echec') return 'Le nombre de leads actifs n’a pas pu être chargé.'
  return clients === 'echec' ? 'Le nombre de clients n’a pas pu être chargé.' : null
}

/* L5S-161 — `?vue=controle` : le contrôle en page entière, dans la même coque et sous le même droit que la file. */
export default function CrmCockpit({ configCoque } = {}) {
  const [recherche] = useSearchParams()
  if (!configCoque || recherche.get('vue') !== 'controle') return <Cockpit configCoque={configCoque} />
  return (
    <CoqueSuivi config={configCoque} titre="Contrôle">
      <div className="page">
        <h1 className="sr-only">Contrôle du suivi</h1>
        <ControleSuiviPanel pleine />
      </div>
    </CoqueSuivi>
  )
}

function Cockpit({ configCoque }) {
  const t = useT()
  const navigate = useNavigate()
  // COCKPIT-CONTRÔLE — la file et le contrôle lisent le même suivi : quand la file
  // vient d'écrire (étape traitée, reportée, cadence arrêtée, message ouvert…), le
  // compteur avance et le « Contrôle du suivi » relit le serveur. Sans lui, le bandeau
  // continuait d'annoncer un retard que la commerciale venait de traiter.
  const [versionFile, setVersionFile] = useState(0)
  // Liste froide (17/11/2026) — une prise pose des appels : la file du jour et le
  // contrôle les relisent (la file, elle, ne se relit pas sur ses propres gestes).
  const [versionPrise, setVersionPrise] = useState(0)
  // L5S-211 — ce que la file a lu, redit au bandeau de la coque.
  const [lecture, setLecture] = useState({ faites: null, total: null, lueA: null })
  // L5S-134 — les commerciaux servis au contrôle, redits à la pièce Équipe.
  const [equipe, setEquipe] = useState({ lignes: [] })
  const redireEquipe = useCallback((lignes, info) => setEquipe({ lignes, ...info }), [])
  const [resumeControle, setResumeControle] = useState(null)

  // Une réponse tardive n'écrit plus rien après le démontage ni après « Réessayer ».
  const [etats, setEtats] = useState(EN_ATTENTE)
  const [nombres, setNombres] = useState({ leads: null, clients: null })
  const [tentative, setTentative] = useState(0)
  useEffect(() => {
    let active = true
    const lire = (cle, appel, servi) => {
      const poser = (nombre = null) => {
        if (!active) return
        setNombres((n) => ({ ...n, [cle]: nombre }))
        setEtats((e) => ({ ...e, [cle]: nombre === null ? 'echec' : 'connu' }))
      }
      Promise.resolve().then(appel).then(({ data } = {}) => poser(servi(data)), () => poser())
    }
    lire('leads', () => crmApi.leadCompteurs(), leadsActifsServis)
    lire('clients', () => crmApi.getClients({ page_size: 1 }), clientsServis)
    return () => { active = false }
  }, [tentative])
  const panne = phrasePanne(etats)
  const reessayer = () => { setEtats(EN_ATTENTE); setTentative((n) => n + 1) }

  // Aucune clé d'étape de STAGES.py n'est lue ici (règle #2) : deux nombres servis.
  const stats = useMemo(() => [
    { label: 'Clients', value: valeurCompteur(etats.clients, nombres.clients), to: '/crm' },
    { label: 'Leads actifs', value: valeurCompteur(etats.leads, nombres.leads), to: '/crm/leads' },
  ], [nombres, etats])

  const contenu = (
    <div className="page">
      {/* L5S-134 (maquette du suivi) — la file est le PREMIER bloc, avec à sa droite « Prochaine action »,
          le contrôle et l'équipe ; les autres blocs suivent. COCKPIT-CONTRÔLE passe 2 reste vrai : une
          seule page, le même ordre pour tous les rôles. */}
      <RelancesDuJourWidget
        onChange={() => setVersionFile((v) => v + 1)} rafraichir={versionPrise}
        onLecture={setLecture} enCoque={Boolean(configCoque)}
        habiller={({ carte, lignes, entiere, illisible, chargement, ouvrirMessage, bandeau, mouvement, relireLead, tete, filtres, telephone, onSuite }) => (
          <DispositionSuivi
            tete={tete} filtres={filtres} telephone={telephone}
            file={<div data-testid="cockpit-file">{carte}</div>}
            lignes={lignes} entiere={entiere} illisible={illisible}
            chargement={chargement} onOuvrirMessage={ouvrirMessage} bandeau={bandeau} mouvement={mouvement} onSuite={onSuite} onFicheModifiee={relireLead}
            controle={(
              <div data-testid="cockpit-controle-suivi">
                <ControleSuiviPanel
                  rafraichir={versionFile + versionPrise}
                  onCommerciaux={redireEquipe} onResume={setResumeControle}
                  onEcrit={() => setVersionPrise((v) => v + 1)}
                />
              </div>
            )}
            equipe={equipe.lignes.length > 0
              ? <EquipeSuivi commerciaux={equipe.lignes} segment={equipe.segment} perime={equipe.perime} />
              : null}
            resumeControle={resumeControle}
            resumeEquipe={resumeEquipe(equipe.lignes, equipe.perime)}
          />
        )}
      />

      <Piece as="div" className="cs-bloc cs-bloc--marge mt-4">
      <ModuleHero
        title="CRM"
        subtitle={t('crm.cockpit.subtitle', null, 'Pistes, clients, activités et carte commerciale')}
        accent="var(--module-accent-azur)"
        actions={(
          <>
            <Button variant="outline" onClick={() => navigate('/crm/leads?new=1')}>
              <UserPlus /> Nouveau lead
            </Button>
            <Button variant="outline" onClick={() => navigate('/crm?new=1')}>
              <Users /> Nouveau client
            </Button>
            <Button variant="outline" onClick={() => navigate('/carte')}>
              <MapIcon /> Carte
            </Button>
          </>
        )}
        kpiSlot={<ChiffresCockpit stats={stats} onOpen={navigate} colonnes="grid-cols-2" testId="crm-cockpit-stats" />}
      />
      </Piece>

      {panne && (
        <div className="mt-4" data-testid="cockpit-compteurs-panne">
          <BlocPanne onReessayer={reessayer}>{panne}</BlocPanne>
        </div>
      )}

      <Piece as="div" className="cs-bloc mt-4">
        <CrmInsightsPanel />
      </Piece>

      <Piece as="div" className="cs-bloc cs-bloc--marge mt-4">
        <ChaineCommercialePanel navigate={navigate} />
      </Piece>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Piece as="div" className="cs-bloc"><KpiRelancesPanel /></Piece>
        {/* MRY33 — la carte se gate elle-même aux rôles responsable/admin
            (`useIsAdminOrResponsable`, `null` sinon) — même esprit que le
            badge « vient de la pub » de `IdentityRail.jsx`. */}
        <Piece as="div" className="cs-bloc"><PlacementAnciensLeadsCard /></Piece>
        {/* Liste froide (17/11/2026) — se tait pour qui n'a aucun dossier au vivier. */}
        <Piece as="div" className="cs-bloc"><ListeFroideCard onPris={() => setVersionPrise((v) => v + 1)} /></Piece>
        <Piece as="div" className="cs-bloc"><DormantAccountsWidget /></Piece>
        <Piece as="div" className="cs-bloc"><PortfolioWidget /></Piece>
      </div>
    </div>
  )

  if (!configCoque) return contenu
  return <CoqueSuivi config={configCoque} titre="Relances" {...lecture}>{contenu}</CoqueSuivi>
}
