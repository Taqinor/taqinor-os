import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Users, UserPlus, Map as MapIcon } from 'lucide-react'
import { ModuleHero } from '../../ui/module'
import { Badge, Button } from '../../ui'
// NTI18N1 — rollout i18n : premier écran CRM migré (sous-titre du cockpit).
import { useT } from '../../i18n'
import { fetchClients, fetchLeads } from '../../features/crm/store/crmSlice'
import { formatDate, formatNumber } from '../../lib/format'
import crmApi from '../../api/crmApi'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import CrmInsightsPanel from './leads/CrmInsightsPanel'
import { nomLead } from '../../features/crm/stages'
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

/* ============================================================================
   ODY15 — Cockpit CRM : porte d'entrée de l'app (ModuleHero VX15 + actions
   rapides + KPI), premier item de `nav.items` (`/crm/cockpit`) — la même
   convention que `nav.items[0].to` déjà lue ailleurs comme « cockpit du
   module » (VX9 AppLauncher, VX10 PinnedApps, VX46 préférence d'atterrissage,
   cf. `pages/preferences/prefs.js:resolveLandingPath`).
   ----------------------------------------------------------------------------
   Aucune écriture, aucun appel réseau dupliqué : les compteurs viennent des
   slices REDUX déjà chargées par les écrans CRM (clients/leads — même patron
   que `Dashboard.jsx`) et le détail KPI réutilise TEL QUEL le panneau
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
  const nom = nomLead(lead) || `Lead ${lead.id}`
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
        <ul className="mt-1.5 space-y-1">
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

/* L5S-224 — un compteur n'est connu qu'une fois SA lecture terminée : avant,
   la tranche est vide ou partielle (les leads arrivent page par page). */
const EN_ATTENTE = { clients: 'attente', leads: 'attente' }

const COMPTEUR_INCONNU = {
  attente: { signe: '…', texte: 'chargement en cours' },
  echec: { signe: '—', texte: 'indisponible' },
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

function phrasePanne({ clients, leads }) {
  if (clients === 'echec' && leads === 'echec') {
    return 'Les nombres de clients et de leads actifs n’ont pas pu être chargés.'
  }
  if (clients === 'echec') return 'Le nombre de clients n’a pas pu être chargé.'
  if (leads === 'echec') return 'Le nombre de leads actifs n’a pas pu être chargé.'
  return null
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
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { clients, leads } = useSelector((s) => s.crm)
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

  // VX55 — annule les requêtes en vol au démontage (même patron que
  // ClientList/LeadsPage) : une réponse tardive ne doit jamais écraser
  // l'état d'un autre écran après navigation.
  const [etats, setEtats] = useState(EN_ATTENTE)
  const [tentative, setTentative] = useState(0)
  useEffect(() => {
    let active = true
    const tc = dispatch(fetchClients())
    const tl = dispatch(fetchLeads())
    // `unwrap` : la fin et l'échec de la lecture lancée ICI, pas le drapeau
    // `loading` de la tranche (partagé avec d'autres requêtes).
    const suivre = (cle, tache) => {
      const poser = (etat) => { if (active) setEtats((e) => ({ ...e, [cle]: etat })) }
      Promise.resolve(tache?.unwrap?.()).then(() => poser('connu'), () => poser('echec'))
    }
    suivre('clients', tc)
    suivre('leads', tl)
    return () => { active = false; tc?.abort?.(); tl?.abort?.() }
  }, [dispatch, tentative])
  const panne = phrasePanne(etats)
  const reessayer = () => { setEtats(EN_ATTENTE); setTentative((n) => n + 1) }

  // Compteurs légers, dérivés des mêmes champs que Dashboard.jsx
  // (`leadsChauds`) : is_archived/perdu, jamais un statut de pipeline
  // STAGES.py (règle #2) — aucune clé de stage n'est lue ici.
  const stats = useMemo(() => {
    const leadsActifs = (leads ?? []).filter((l) => l && !l.is_archived && !l.perdu).length
    return [
      { label: 'Clients', value: valeurCompteur(etats.clients, (clients ?? []).length), to: '/crm' },
      { label: 'Leads actifs', value: valeurCompteur(etats.leads, leadsActifs), to: '/crm/leads' },
    ]
  }, [clients, leads, etats])

  const contenu = (
    <div className="page">
      {/* L5S-134 (maquette du suivi) — la file est le PREMIER bloc, avec à sa droite « Prochaine action »,
          le contrôle et l'équipe ; les autres blocs suivent. COCKPIT-CONTRÔLE passe 2 reste vrai : une
          seule page, le même ordre pour tous les rôles. */}
      <RelancesDuJourWidget
        onChange={() => setVersionFile((v) => v + 1)} rafraichir={versionPrise}
        onLecture={setLecture} enCoque={Boolean(configCoque)}
        habiller={({ carte, lignes, entiere, illisible, chargement, ouvrirMessage, bandeau, mouvement, relireLead }) => (
          <DispositionSuivi
            file={<div data-testid="cockpit-file">{carte}</div>}
            lignes={lignes} entiere={entiere} illisible={illisible}
            chargement={chargement} onOuvrirMessage={ouvrirMessage} bandeau={bandeau} mouvement={mouvement} onFicheModifiee={relireLead}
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
            resumeEquipe={`${equipe.lignes.length} ${equipe.lignes.length > 1 ? 'personnes' : 'personne'}`}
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
