import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import crmApi from '../../api/crmApi'
import { Button, Spinner } from '../../ui'
import { apiErrorMessage } from '../../lib/apiError'
import BlocPanne from '../../features/crm/relances/BlocPanne'
import CoqueSuivi from '../../features/crm/relances/coque/CoqueSuivi'
import TableauxEquipe from '../../features/crm/relances/equipe/TableauxEquipe'
import useEstTelephone from '../../hooks/useEstTelephone'

/* ============================================================================
   Cockpit d'équipe (fondateur, 28/10/2026) — `/crm/cockpit-equipe`.
   Pour le responsable d'équipe commerciale, le directeur commercial et
   Direction/Admin : chaque membre sur tous ses points (objectifs contre
   réalisé, discipline de suivi, pipeline) + la ligne d'équipe, et la pose des
   objectifs par membre. Lit `GET /crm/cockpit-equipe/` (contrat
   `apps/crm/contract_samples/cockpit_equipe.json`) ; écrit par `crm/objectifs/`.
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

  const enCoque = (contenu) => (configCoque
    ? <CoqueSuivi config={configCoque} titre="Cockpit d’équipe" titreEnH1 lueA={lueA}>{contenu}</CoqueSuivi>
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
  if (!data.equipe) {
    return enCoque(
      <p className="p-6 text-sm text-muted-foreground" data-testid="cockpit-equipe-aucune">
        Vous ne dirigez aucune équipe commerciale.
      </p>,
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

  return enCoque(
    <div className="space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        {/* L5S-286 — au téléphone dans la coque, l'en-tête de l'ERP écrit déjà le titre : celui-ci reste lu. */}
        {!auBandeau && (
          <h1 className={configCoque ? 'sr-only' : 'text-xl font-semibold text-foreground'}>Cockpit d’équipe</h1>
        )}
        {data.equipes_accessibles.length > 1 ? (
          <select aria-label="Équipe" value={equipeId}
                  onChange={(e) => setParams({ equipe: Number(e.target.value) })}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            {data.equipes_accessibles.map((eq) => <option key={eq.id} value={eq.id}>{eq.nom}</option>)}
          </select>
        ) : <span className="text-sm text-muted-foreground">{equipe.nom}</span>}
        <select aria-label="Période" value={periode.type} onChange={(e) => typePeriode(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          {PERIODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" aria-label="Période précédente" onClick={() => aller(-1)}>‹</Button>
          <span className="min-w-[8rem] text-center text-sm font-medium" data-testid="cockpit-periode">{periode.libelle}</span>
          <Button type="button" variant="outline" size="sm" aria-label="Période suivante" onClick={() => aller(1)}>›</Button>
        </div>
      </header>
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}

      <TableauxEquipe donnees={data} onEnregistre={charger} />
    </div>
  )
}
