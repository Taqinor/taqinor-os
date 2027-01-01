import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import crmApi from '../../api/crmApi'
import { Button, Spinner } from '../../ui'
import { apiErrorMessage } from '../../lib/apiError'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import CoqueSuivi from '../../features/crm/relances/coque/CoqueSuivi'
import Piece from '../../features/crm/relances/coque/Piece'
import Absences from '../../features/crm/relances/equipe/Absences'
import CompteArrete from '../../features/crm/relances/equipe/CompteArrete'
import EquipeDuJour from '../../features/crm/relances/equipe/EquipeDuJour'
import PermanenceWeekend from '../../features/crm/relances/equipe/PermanenceWeekend'
import RetardsDePersonne from '../../features/crm/relances/equipe/RetardsDePersonne'
import TableauxEquipe from '../../features/crm/relances/equipe/TableauxEquipe'
import useDroitMetier from '../../features/sav/useDroitMetier'
import useEstTelephone from '../../hooks/useEstTelephone'
import { useIsAdmin, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import RelancesEquipePanel from './RelancesEquipePanel'

/* ============================================================================
   Cockpit d'équipe (fondateur, 28/10/2026) — `/crm/cockpit-equipe`.
   Pour le responsable d'équipe commerciale, le directeur commercial et
   Direction/Admin : chaque membre sur tous ses points (objectifs contre
   réalisé, discipline de suivi, pipeline) + la ligne d'équipe, et la pose des
   objectifs par membre. Lit `GET /crm/cockpit-equipe/` (contrat
   `apps/crm/contract_samples/cockpit_equipe.json`) ; écrit par `crm/objectifs/`.
   L5S-168 — la seule vue d'équipe du suivi : le travail du jour de chacun et ses
   retards, les comptes fermés à vider, la permanence, puis la « Vue d'équipe »
   du contrôle (`RelancesEquipePanel`, qui lit la route pour toute la page) et les
   tableaux de la période.
   ========================================================================== */

const PERIODES = [['month', 'Mois'], ['quarter', 'Trimestre'], ['year', 'Année']]

// Période voisine (précédent/suivant) à partir de la période affichée.
function periodeVoisine(p, sens) {
  if (!p) return {}
  if (p.type === 'year') return { periode: 'year', annee: p.annee + sens }
  if (p.type === 'quarter') {
    let q = (p.trimestre ?? 1) + sens
    let a = p.annee
    if (q < 1) { q = 4; a -= 1 } else if (q > 4) { q = 1; a += 1 }
    return { periode: 'quarter', annee: a, trimestre: q }
  }
  let m = (p.mois ?? 1) + sens
  let a = p.annee
  if (m < 1) { m = 12; a -= 1 } else if (m > 12) { m = 1; a += 1 }
  return { periode: 'month', annee: a, mois: m }
}

// Le serveur sert cette page à tout compte (un responsable d'équipe l'ouvre même sans lire le CRM) : il répond
// « aucune équipe », jamais 403, à qui n'a aucun droit sur le CRM. Un rôle sans codes garde la réponse du serveur.
const sansDroitCrm = ({ auth }) => auth?.role !== 'admin' && (auth?.permissions ?? []).length > 0
  && !auth.permissions.includes('crm_voir')

export default function CockpitEquipePage({ configCoque } = {}) {
  // L5S-211 — en pleine fenêtre, le titre est au bandeau de la coque ; au téléphone, pas de bandeau.
  const telephone = useEstTelephone()
  const auBandeau = Boolean(configCoque) && !telephone
  const [lueA, setLueA] = useState(null)
  const [params, setParams] = useState({})
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [interdit, setInterdit] = useState(false)
  const sansDroit = useSelector(sansDroitCrm)
  const navigate = useNavigate()
  const estAdmin = useIsAdmin()
  const responsable = useIsAdminOrResponsable()
  const peutConfier = useDroitMetier('crm_reassign')
  // Le contrôle du suivi, lu une seule fois par la « Vue d'équipe » ; une panne garde ce qui a été lu.
  const [controle, setControle] = useState({ donnees: null, panne: false })
  const recevoir = useCallback((lu) => setControle((avant) => ({ ...avant, ...lu })), [])
  const [version, setVersion] = useState(0)
  const [personne, setPersonne] = useState(null)
  const [collegues, setCollegues] = useState(null)
  const lireCollegues = Boolean(data?.equipe) && peutConfier
  useEffect(() => {
    if (!lireCollegues) return undefined
    let actif = true
    crmApi.getAssignableUsers()
      .then((r) => { if (actif) setCollegues(r.data) })
      .catch(() => {})
    return () => { actif = false }
  }, [lireCollegues])

  // Clés EXPLICITES (garde ENF D1 : chaque ?x= doit être déclaré au schéma).
  const charger = useCallback(() => crmApi.getCockpitEquipe({
    equipe: params.equipe, periode: params.periode, annee: params.annee,
    mois: params.mois, trimestre: params.trimestre,
  })
    .then((res) => { setData(res.data); setErreur(null); setInterdit(false); setLueA(new Date().toISOString()) })
    .catch((e) => {
      if (e?.response?.status === 403) { setInterdit(true); return }
      setErreur(apiErrorMessage(e, 'Le chargement du cockpit d’équipe a échoué.'))
    }), [params])

  useEffect(() => { charger() }, [charger])

  // Un geste de cette page a écrit : les deux lectures repartent, l'écran garde ses chiffres en attendant.
  const relire = () => { setVersion((v) => v + 1); charger() }
  const choisir = (id) => setPersonne((p) => (!id || p === id ? null : id))

  const enCoque = (contenu) => (configCoque
    ? <CoqueSuivi config={configCoque} titre="Équipe" titreEnH1 lueA={lueA}>{contenu}</CoqueSuivi>
    : contenu)

  if (interdit || (data && !data.equipe && sansDroit)) {
    // L5S-279 — refusé (403, ou aucun droit sur le CRM et aucune équipe) : la phrase dit QUI ouvre la page ; ce n'est pas « aucune équipe dirigée ».
    return enCoque(
      <p role="alert" className="p-6 text-sm text-muted-foreground" data-testid="cockpit-equipe-refus">
        Vous n’avez pas accès au cockpit d’équipe. Seuls le responsable d’une équipe commerciale, le directeur
        commercial et la Direction l’ouvrent.
      </p>,
    )
  }
  if (erreur && !data) {
    return enCoque(
      <BlocPanne className="p-6" onReessayer={charger}>
        Le cockpit d’équipe n’a pas pu être chargé.
      </BlocPanne>,
    )
  }
  if (!data) return enCoque(<div className="p-6"><Spinner /></div>)
  const vueEquipe = (
    <Piece as="div" className="cs-bloc">
      <RelancesEquipePanel owner={personne ?? ''} onChoisirOwner={choisir} rafraichir={version} onLecture={recevoir} />
    </Piece>
  )
  if (!data.equipe) {
    // L5S-169 — le réglage des équipes est réservé à l'administrateur ; pour les autres, la phrase seule.
    return enCoque(
      <div className="cs-pile">
        <Piece as="div" className="cs-vide" data-testid="cockpit-equipe-aucune">
          {estAdmin ? (
            <>
              <h2 className="cs-controle__points">L’équipe n’est pas encore réglée</h2>
              <p>Dites qui travaille avec qui, et cet écran montrera le travail du jour de chacun et les retards.</p>
              <Link to="/parametres?onglet=leads" className="cs-vide__geste">Régler l’équipe</Link>
            </>
          ) : <p>Vous ne dirigez aucune équipe commerciale.</p>}
        </Piece>
        {responsable && vueEquipe}
      </div>,
    )
  }

  const { equipe, periode } = data
  const equipeId = equipe.id
  const aller = (sens) => setParams({ equipe: equipeId, ...periodeVoisine(periode, sens) })
  const typePeriode = (t) => setParams({
    equipe: equipeId, periode: t, annee: periode.annee,
    ...(t === 'month' ? { mois: periode.mois ?? 1 } : {}),
    ...(t === 'quarter' ? { trimestre: periode.trimestre ?? Math.ceil((periode.mois ?? 1) / 3) } : {}),
  })

  const { donnees: suivi, panne } = controle
  const deduits = peutConfier && collegues && suivi && !data.comptes_a_vider
    ? (suivi.commerciaux ?? []).filter((c) => !collegues.some((u) => u.id === c.id)) : []
  const fermes = peutConfier && data.comptes_a_vider ? data.comptes_a_vider : deduits
  const ouverte = [...data.membres, ...(suivi?.commerciaux ?? [])].find((m) => m.id === personne)

  return enCoque(
    <div className="cs-pile">
      <header className="flex flex-wrap items-center gap-3">
        {/* L5S-286 — au téléphone dans la coque, l'en-tête de l'ERP écrit déjà le titre : celui-ci reste lu. */}
        {!auBandeau && (
          <h1 className={configCoque ? 'sr-only' : 'text-xl font-semibold text-foreground'}>Équipe</h1>
        )}
        {data.equipes_accessibles.length > 1 ? (
          <select aria-label="Équipe" value={equipeId}
                  onChange={(e) => setParams({ equipe: Number(e.target.value) })}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            {data.equipes_accessibles.map((eq) => <option key={eq.id} value={eq.id}>{eq.nom}</option>)}
          </select>
        ) : <span className="text-sm text-muted-foreground">{equipe.nom}</span>}
      </header>
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}

      <div className="cs-equipe-grille">
        <div className="cs-pile">
          <Piece className="cs-bloc cs-bloc--equipe" aria-label="Aujourd’hui">
            <EquipeDuJour membres={data.membres} controle={suivi} perime={panne} ouvert={personne} onOuvrir={choisir} />
          </Piece>
          {ouverte && (
            <Piece className="cs-bloc cs-bloc--equipe" aria-label={`Retards de ${ouverte.nom}`}>
              <RetardsDePersonne
                key={ouverte.id} personne={ouverte} jours={suivi?.periode_jours ?? 14} version={version}
                collegues={collegues ?? []} navigate={navigate} onEcrit={relire} onFermer={() => setPersonne(null)}
              />
            </Piece>
          )}
        </div>
        <div className="cs-pile">
          {fermes.map((c, i) => <CompteArrete key={c.id} personne={c} version={version} dore={i === 0} onEcrit={relire} />)}
          <Piece className="cs-bloc cs-bloc--equipe" aria-label="Permanence du week-end">
            <PermanenceWeekend key={equipeId} equipeId={equipeId} membres={data.membres} />
          </Piece>
          <Piece className="cs-bloc cs-bloc--equipe" aria-label="Absences">
            <Absences membres={data.membres} onEcrit={relire} />
          </Piece>
        </div>
      </div>
      {vueEquipe}
      <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Période des tableaux">
        <select aria-label="Période" value={periode.type} onChange={(e) => typePeriode(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          {PERIODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" aria-label="Période précédente" onClick={() => aller(-1)}>‹</Button>
          <span className="min-w-[8rem] text-center text-sm font-medium" data-testid="cockpit-periode">{periode.libelle}</span>
          <Button type="button" variant="outline" size="sm" aria-label="Période suivante" onClick={() => aller(1)}>›</Button>
        </div>
      </div>
      <TableauxEquipe donnees={data} onEnregistre={charger} />
    </div>
  )
}
