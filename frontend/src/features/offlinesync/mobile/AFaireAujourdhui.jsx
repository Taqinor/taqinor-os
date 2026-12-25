// NTMOB19 — widget « À faire aujourd'hui », unifié cross-rôle.
// Réutilisable par les accueils mobiles (NTMOB4/NTMOB5/NTMOB25/NTMOB26) et
// « Ma journée » : une seule liste, tous modules confondus, triée par urgence
// et bornée à 10 items cliquables vers leur écran source.
// AUCUN nouveau modèle ni endpoint : quatre appels de lecture déjà existants,
// chacun tolérant l'échec indépendamment (un module en panne n'éteint jamais
// le widget). Tri/normalisation dans `aFaireItems.js` (logique pure).
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { ListChecks, ChevronRight } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import reportingApi from '../../../api/reportingApi'
import installationsApi from '../../../api/installationsApi'
import {
  CardHeader, CardTitle, CardDescription, Badge, Button, Spinner, EmptyState,
  CarteContenu,
} from '../../../ui'
// NOTE : le module de logique s'appelle `aFaireItems.js` et NON
// `aFaireAujourdhui.js` — sur un système de fichiers insensible à la casse
// (Windows), `./AFaireAujourdhui` résoudrait vers le `.js` avant le `.jsx` et
// le composant deviendrait `undefined` au rendu.
import { aFaireAujourdhui } from './aFaireItems'
import { todayLocalIso } from '../../../lib/dateLocale'
import { peutLireInterventions } from '../../../hooks/useHasPermission'

// Lecture d'arrière-plan : une source indisponible ne doit jamais faire
// surgir un toast rouge (le widget se contente de ne rien montrer pour elle).
const SILENCIEUX = { suppressErrorToast: true }

const TONE = {
  approbation: 'warning',
  intervention: 'neutral',
  relance: 'warning',
  facture: 'danger',
}

// ERR-TECH-MAJOURNEE-RELANCES-403 — `GET /crm/leads/relances/` exige le code
// servi `crm_voir` (un Technicien ne l'a pas → 403). La permission est lue dans
// l'état d'auth servi (une seule source). Hors Provider redux (widget monté
// seul, ex. suites de test d'écrans), `useSelector` lève : on garde alors le
// comportement historique — la source est tentée, son échec reste silencieux.
// ADRG122 — même lecture pour la tournée : `ma-tournee` exige la lecture des
// interventions (un Commercial ne l'a pas → 403), règle `peutLireInterventions`.
const TOUT_TENTER = { relances: true, tournee: true, approuveAchats: true }

function useDroitsDesSources() {
  let auth = null
  try {
    auth = useSelector((s) => s.auth) // eslint-disable-line react-hooks/rules-of-hooks
  } catch {
    return TOUT_TENTER
  }
  if (!auth) return TOUT_TENTER
  return {
    relances: auth.role === 'admin' || (auth.permissions || []).includes('crm_voir'),
    tournee: peutLireInterventions(auth),
    // Même règle que DemandesAchatList : palier responsable/admin ET code
    // `approuver_demande_achat` (compte hérité sans codes : le palier suffit).
    approuveAchats: ['responsable', 'admin'].includes(auth.role)
      && (!(auth.permissions || []).length
        || auth.permissions.includes('approuver_demande_achat')),
  }
}

/**
 * @param {string[]} exclure — natures dont l'écran hôte est DÉJÀ la vue
 *   complète (ex. `['intervention']` sur « Ma journée ») : la source
 *   correspondante n'est alors même pas appelée — ni doublon d'affichage, ni
 *   second appel réseau sur le même endpoint.
 */
export default function AFaireAujourdhui({ exclure = [] }) {
  const navigate = useNavigate()
  const [items, setItems] = useState(null)
  const [incomplet, setIncomplet] = useState(false)
  const [essai, setEssai] = useState(0)
  const {
    relances: peutVoirRelances, tournee: peutLireTournee, approuveAchats: peutApprouverAchats,
  } = useDroitsDesSources()
  const exclureCle = exclure.join(',')

  useEffect(() => {
    let alive = true
    let panne = false
    const exclus = exclureCle ? exclureCle.split(',') : []
    const veut = (kind) => !exclus.includes(kind)
      && (kind !== 'relance' || peutVoirRelances)
      && (kind !== 'intervention' || peutLireTournee)
    const today = todayLocalIso()
    // Chaque source échoue INDÉPENDAMMENT. AERR121 — droit ou module absent
    // (401/403/404) = rien à montrer ; une PANNE (réseau, 5xx) n'est jamais
    // « rien d'urgent » : elle lève l'avis de lecture incomplète.
    const echec = (err) => {
      if (![401, 403, 404].includes(err?.response?.status)) panne = true
      return []
    }
    const safe = (call, pick) => {
      try {
        return Promise.resolve(call()).then((r) => pick(r) ?? []).catch(echec)
      } catch (err) {
        return Promise.resolve(echec(err))
      }
    }
    const rien = () => Promise.resolve([])
    Promise.all([
      veut('relance')
        ? safe(() => crmApi.getRelances({ scope: 'today' }, SILENCIEUX), (r) => r.data?.results)
        : rien(),
      veut('approbation')
        ? safe(() => reportingApi.approbationsEnAttente(undefined, SILENCIEUX), (r) => r.data?.items)
        : rien(),
      veut('intervention')
        ? safe(() => installationsApi.getMaTournee(today, { ...SILENCIEUX, sansRepli: true }), (r) => r.data?.stops)
        : rien(),
      veut('facture')
        ? safe(() => reportingApi.getNotifications(SILENCIEUX), (r) => r.data?.factures_impayees) // AERR — la clé servie (reporting/search.py)
        : rien(),
    ]).then(([relances, approbations, interventions, factures]) => {
      if (!alive) return
      setIncomplet(panne)
      setItems(aFaireAujourdhui(
        { relances, approbations, interventions, factures, peutApprouverAchats }, today,
      ))
    })
    return () => { alive = false }
  }, [exclureCle, peutVoirRelances, peutLireTournee, peutApprouverAchats, essai])

  return (
    <CarteContenu data-widget="a-faire-aujourdhui"
      entete={(
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ListChecks className="size-4 text-muted-foreground" aria-hidden="true" />
              À faire aujourd'hui
            </CardTitle>
            <CardDescription>Tous modules, par urgence</CardDescription>
          </div>
          {items && items.length > 0 && <Badge tone="warning">{items.length}</Badge>}
        </div>
      </CardHeader>
      )}>
      {incomplet && (
        <div role="status" className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Une partie de la journée n'a pas pu être lue.
          <Button type="button" size="sm" variant="outline" onClick={() => setEssai((n) => n + 1)}>
            Réessayer
          </Button>
        </div>
      )}
      {items === null
        ? <Spinner />
        : items.length === 0
          ? (!incomplet && <EmptyState title="Rien d'urgent aujourd'hui" />)
          : (
            <ul className="flex flex-col divide-y divide-border">
              {items.map((it) => (
                <li key={it.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 py-2 text-left"
                    onClick={() => navigate(it.to)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{it.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {it.sublabel}
                      </span>
                    </span>
                    <Badge tone={TONE[it.kind] || 'neutral'}>{it.kind}</Badge>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
    </CarteContenu>
  )
}
