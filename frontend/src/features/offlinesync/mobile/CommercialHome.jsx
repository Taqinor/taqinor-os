// NTMOB4 — Accueil mobile rôle Commercial : `/mobile/commercial`, rendu
// uniquement en largeur mobile (redirection automatique vers le dashboard
// existant en desktop). Cartes « Mes leads du jour » (relances dues
// aujourd'hui, triées par priorité), « Mes RDV » (agenda du jour via
// reporting/calendar/), « Carte de mes leads » (raccourci vers CartePage
// existante), raccourcis « Nouveau lead » / « Créer devis ». Lecture seule
// via les endpoints crm/reporting EXISTANTS (crm.selectors.relances_du_jour,
// reporting.calendar_events) — aucune nouvelle logique métier.
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  Target, CalendarClock, Map, UserPlus, FileText, ChevronRight, Phone,
} from 'lucide-react'
import crmApi from '../../../api/crmApi'
import reportingApi from '../../../api/reportingApi'
import {
  CardHeader, CardTitle, CardDescription, Badge, Button, Spinner, EmptyState,
  CarteContenu,
} from '../../../ui'
import { useModuleActif } from '../../../hooks/useModuleActif'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { formatDate } from '../../../lib/format'
import AFaireAujourdhui from './AFaireAujourdhui'
import OnboardingTerrain from '../OnboardingTerrain'
import { todayLocalIso } from '../../../lib/dateLocale'
import EnteteCarteBadge from './EnteteCarteBadge'
import CartePriseEnMain from '../../onboarding/priseEnMain/CartePriseEnMain'
import DoreDuJour from '../../onboarding/priseEnMain/DoreDuJour'
import { lirePriseEnMain } from '../../onboarding/priseEnMain/priseEnMainApi'

// Priorité haute → normale → basse (Lead.Priorite, crm/models.py).
const PRIORITY_ORDER = { haute: 0, normale: 1, basse: 2 }
const PRIORITY_TONE = { haute: 'danger', normale: 'neutral', basse: 'neutral' }

function todayIso() {
  return todayLocalIso()
}

function sortByPriority(leads) {
  return [...leads].sort((a, b) => {
    const pa = PRIORITY_ORDER[a.priorite] ?? 1
    const pb = PRIORITY_ORDER[b.priorite] ?? 1
    return pa - pb
  })
}

// AERR121 — une liste dont la lecture a échoué n'est jamais « aucune » :
// état d'erreur + Réessayer (partagé par les accueils d'équipe).
export function EchecLecture({ onRetry }) {
  return (
    <EmptyState
      title="Lecture impossible"
      description="La liste n'a pas pu être lue — elle n'est pas forcément vide."
      action={<Button type="button" size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>}
    />
  )
}

export default function CommercialHome() {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const userId = useSelector((s) => s.auth?.user?.id)
  const [leads, setLeads] = useState(null)
  const [events, setEvents] = useState(null)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    if (!isMobile) return undefined
    let alive = true
    crmApi.getRelances({ scope: 'today' })
      .then((r) => { if (alive) setLeads(sortByPriority(r.data?.results ?? [])) })
      .catch(() => { if (alive) setLeads(false) })
    const day = todayIso()
    reportingApi.getCalendar({ from: day, to: day, assignee: userId || undefined })
      .then((r) => { if (alive) setEvents(r.data?.events ?? []) })
      .catch(() => { if (alive) setEvents(false) })
    return () => { alive = false }
  }, [isMobile, userId, essai])
  const relire = () => { setLeads(null); setEvents(null); setEssai((n) => n + 1) }

  const allumee = useModuleActif('prise_en_main') // éteinte : aucune lecture, l'ancienne aide reste
  // PEM40 — `null` tant que la réponse manque : jamais les deux aides à la fois.
  // FB-02 — la réponse elle-même : le bouton doré vise le geste que la carte montre.
  const [accorde, setAccorde] = useState(null)
  const lireAccord = useCallback(() => lirePriseEnMain().then(
    (d) => { setAccorde(d?.accorde && d.paliers?.length ? d : false); return d },
    (e) => { setAccorde(false); throw e },
  ), [])

  if (!isMobile) return <Navigate to="/dashboard" replace />

  return (
    <div className="flex flex-col gap-3 p-3 pb-24">
      {allumee && <CartePriseEnMain variante="paliers" lire={lireAccord} />}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="secondary" className="flex-1 justify-center gap-2"
          onClick={() => navigate('/crm/leads?new=1')}
        >
          <UserPlus className="size-4" aria-hidden="true" /> Nouveau lead
        </Button>
        <Button
          variant="secondary" className="flex-1 justify-center gap-2"
          onClick={() => navigate('/ventes/devis/nouveau')}
        >
          <FileText className="size-4" aria-hidden="true" /> Créer devis
        </Button>
      </div>

      {/* NTMOB33 — aide contextuelle premiere utilisation terrain. */}
      {(!allumee || accorde === false) && <OnboardingTerrain userId={userId} />}

      {/* NTMOB19 — widget unifié cross-rôle, au-dessus des cartes du rôle. */}
      <AFaireAujourdhui />

      <CarteContenu
        entete={(
          <EnteteCarteBadge icone={Target} titre="Mes leads du jour"
            description="Relances dues aujourd'hui, par priorité"
            compte={leads?.length} tonCompte="warning" />
        )}>
        {leads === null
          ? <Spinner />
          : leads === false ? <EchecLecture onRetry={relire} />
          : leads.length === 0
            ? <EmptyState title="Aucune relance due aujourd'hui" />
            : (
              <ul className="flex flex-col divide-y divide-border">
                {leads.map((lead) => (
                  <li key={lead.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 py-2 text-left"
                      onClick={() => navigate(`/crm/leads/${lead.id}`)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {[lead.prenom, lead.nom].filter(Boolean).join(' ') || `Lead #${lead.id}`}
                        </span>
                        {lead.telephone && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Phone className="size-3" aria-hidden="true" /> {lead.telephone}
                          </span>
                        )}
                      </span>
                      {lead.priorite && (
                        <Badge tone={PRIORITY_TONE[lead.priorite] || 'neutral'}>
                          {lead.priorite}
                        </Badge>
                      )}
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
      </CarteContenu>

      <CarteContenu
        entete={(
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
            Mes RDV
          </CardTitle>
          <CardDescription>Agenda du jour</CardDescription>
        </CardHeader>
        )}>
        {events === null
          ? <Spinner />
          : events === false ? <EchecLecture onRetry={relire} />
          : events.length === 0
            ? <EmptyState title="Aucun rendez-vous aujourd'hui" />
            : (
              <ul className="flex flex-col divide-y divide-border">
                {events.map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(ev.date)}</span>
                  </li>
                ))}
              </ul>
            )}
      </CarteContenu>

      <Button
        variant="outline" className="justify-center gap-2"
        onClick={() => navigate('/carte')}
      >
        <Map className="size-4" aria-hidden="true" /> Carte de mes leads
      </Button>

      {/* L'action principale du jour reste sous le pouce (maquette `TelCommercial`). */}
      {/* FB-05 — sans barre d'onglets ici, le pied descend dans la réserve basse de la coquille. */}
      {accorde && (
        <div className="sticky bottom-[calc(-64px-max(0.9rem,env(safe-area-inset-bottom)))] z-10 -mx-3 bg-background px-3 py-3">
          <DoreDuJour donnees={accorde} className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#e2b54a] text-[17px] font-bold text-[#0c1335] no-underline shadow-[0_8px_20px_rgba(201,154,43,0.38)]" />
        </div>
      )}
    </div>
  )
}
