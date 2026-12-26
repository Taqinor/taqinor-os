// NTMOB25 — Accueil mobile rôle « Technicien responsable » :
// `/mobile/equipe-terrain`, distinct de « Ma journée » (F22, individuelle).
// Vue d'ÉQUIPE compacte : les interventions du jour de TOUS ses subordonnés
// directs (`CustomUser.supervisor`, déjà existant) — REV6A-03 : personne ne lui
// est rattaché ? toutes celles que le serveur sert —, les conflits d'affectation
// du jour (`installations/interventions/conflits-affectation/`, FG300 déjà
// construit) et la réaffectation d'une intervention à un collègue disponible.
// LECTURE + RÉAFFECTATION seulement : aucune nouvelle règle métier de planning,
// aucun nouvel endpoint, aucun nouveau modèle.
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { AlertTriangle, HardHat, Users } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
// L'annuaire de la société est DÉJÀ exposé par `coreApi.utilisateurs.list`
// (PACT120, `GET /users/`) — aucun nouvel endpoint.
import coreApi from '../../../api/coreApi'
import crmApi from '../../../api/crmApi'
import { useCanListAssignableUsers } from '../../../hooks/useHasPermission'
import { apiErrorMessage } from '../../../lib/apiError'
import useDroitMetier from '../../sav/useDroitMetier'
import { autresChantiersDuConflit, chantiersDuConflit } from '../../installations/phraseConflit'
import fetchAllPages from '../../../utils/fetchAllPages'
import { formatDate } from '../../../lib/format'
import {
  CardHeader, CardTitle, CardDescription, Spinner, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  CarteContenu,
} from '../../../ui'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import OnboardingTerrain from '../OnboardingTerrain'
import { todayLocalIso } from '../../../lib/dateLocale'
import EnteteCarteBadge from './EnteteCarteBadge'
import { EchecLecture } from './CommercialHome'

function todayIso() {
  return todayLocalIso()
}

export default function EquipeTerrainHome() {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const moi = useSelector((s) => s.auth?.user?.id)
  // { rattachee, membres } : ses subordonnés directs ; sinon les comptes à qui confier une intervention.
  const [equipe, setEquipe] = useState(null)
  const [interventions, setInterventions] = useState(null)
  const [conflits, setConflits] = useState([])
  const [busyId, setBusyId] = useState(null)
  const [refus, setRefus] = useState(null) // { id, message }
  // ACHT1933 — la route exige aussi ce droit ; `peut_redater` (servi par ligne)
  // porte le reste : jamais le Technicien, il faut écrire dans les interventions.
  const assigner = useDroitMetier('technicien_assign')
  // `GET /users/` n'est ouvert qu'aux paliers Administrateur et Responsable :
  // ailleurs on ne le lit pas et l'écran montre les interventions servies.
  const palier = useSelector((s) => s.auth?.role)
  const voitAnnuaire = palier === 'admin' || palier === 'responsable'
  const peutLister = useCanListAssignableUsers() && assigner

  const charger = useCallback(() => {
    const jour = todayIso()
    if (voitAnnuaire) fetchAllPages((page, { page_size: pageSize } = {}) =>
      coreApi.utilisateurs.list({ page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : (rows?.results ?? [])
        // Subordonnés DIRECTS uniquement (le sous-arbre complet est une autre
        // notion, portée par la visibilité des enregistrements — pas ici).
        const rattaches = list.filter((u) => u.supervisor === moi)
        if (rattaches.length > 0) return { rattachee: true, membres: rattaches }
        if (!peutLister) return { rattachee: false, membres: [] }
        return crmApi.getAssignableUsers({ permission: 'intervention_gerer' })
          .then((r) => ({ rattachee: false, membres: Array.isArray(r.data) ? r.data : [] }))
      })
      .then(setEquipe)
      .catch(() => setEquipe(false))
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      installationsApi.getInterventions({ date_prevue: jour, page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => setInterventions(Array.isArray(rows) ? rows : (rows?.results ?? [])))
      .catch(() => setInterventions(false))
    installationsApi.getConflitsAffectation({ debut: jour, fin: jour })
      .then((r) => setConflits(r.data?.conflits ?? r.data?.results ?? []))
      .catch(() => setConflits(false)) // AERR121 — échec ≠ « aucun »
  }, [moi, voitAnnuaire, peutLister])
  const relire = () => { setEquipe(null); setInterventions(null); setConflits([]); charger() }

  useEffect(() => {
    if (!isMobile || !moi) return
    charger()
  }, [isMobile, moi, charger])

  if (!isMobile) return <Navigate to="/dashboard" replace />

  const rattachee = equipe?.rattachee === true
  const membres = equipe?.membres ?? []
  const membreIds = new Set(membres.map((u) => u.id))
  const duJour = (interventions || []).filter((iv) => !rattachee || membreIds.has(iv.technicien))
  const nomTechnicien = (iv) => (rattachee
    ? membres.find((u) => u.id === iv.technicien)?.username
    : iv.technicien_nom) || '—'
  const peutReaffecter = (iv) => assigner && membres.length > 0 && iv.peut_redater === true
  const lectureEnCours = (voitAnnuaire && equipe === null) || interventions === null
  const lectureRatee = (voitAnnuaire && equipe === false) || interventions === false
  const phraseConflit = (c) => [
    c.ressource_nom,
    chantiersDuConflit(c),
    formatDate(c.date),
    autresChantiersDuConflit(c),
  ].filter(Boolean).join(' — ')

  const reaffecter = async (intervention, technicienId) => {
    setBusyId(intervention.id)
    setRefus(null)
    try {
      await installationsApi.updateIntervention(
        intervention.id, { technicien: Number(technicienId) })
      charger()
    } catch (e) {
      setRefus({ id: intervention.id, message: apiErrorMessage(e, 'Réaffectation impossible.') })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3 pb-24">
      {/* NTMOB33 — aide contextuelle premiere utilisation terrain. */}
      <OnboardingTerrain userId={moi} />

      {(conflits === false || conflits.length > 0) && (
        <CarteContenu
          entete={(
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
              Conflits d'affectation
            </CardTitle>
            <CardDescription>Double-réservation détectée aujourd'hui</CardDescription>
          </CardHeader>
          )}>
          {conflits === false ? <EchecLecture onRetry={relire} /> : (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {conflits.map((c, i) => (
              <li key={c.id ?? `conflit-${i}`} className="py-2">
                {c.libelle || c.message || phraseConflit(c)}
              </li>
            ))}
          </ul>
          )}
        </CarteContenu>
      )}

      <CarteContenu
        entete={(
          <EnteteCarteBadge icone={Users}
            titre={rattachee ? 'Interventions de mon équipe' : 'Interventions du jour'}
            description={rattachee ? "Aujourd'hui, les techniciens qui me sont rattachés"
              : voitAnnuaire ? "Aujourd'hui, tous techniciens" : "Aujourd'hui"}
            compte={duJour.length} tonCompte="neutral" />
        )}>
        {lectureEnCours
          ? <Spinner />
          : lectureRatee
            ? <EchecLecture onRetry={relire} />
          : duJour.length === 0
            ? (
              <EmptyState
                icon={HardHat}
                title={rattachee ? "Aucune intervention d'équipe aujourd'hui" : "Aucune intervention aujourd'hui"} />
            )
            : (
              <ul className="flex flex-col divide-y divide-border">
                {duJour.map((iv) => (
                  <li key={iv.id} className="flex flex-col gap-1.5 py-2">
                    {/* Il n'existe pas de route de DÉTAIL d'intervention :
                        la liste `/interventions` est l'écran source. */}
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => navigate('/interventions')}
                    >
                      <span className="block truncate font-medium">
                        {iv.client_nom || iv.installation_reference || `Intervention #${iv.id}`}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {nomTechnicien(iv)}
                        {iv.site_ville ? ` — ${iv.site_ville}` : ''}
                      </span>
                    </button>
                    {peutReaffecter(iv) && (
                      <Select
                        value={String(iv.technicien ?? '')}
                        disabled={busyId === iv.id}
                        onValueChange={(v) => reaffecter(iv, v)}
                      >
                        <SelectTrigger
                          className="h-9"
                          aria-label={`Réaffecter l'intervention ${iv.id}`}
                        >
                          <SelectValue placeholder="Réaffecter à…" />
                        </SelectTrigger>
                        <SelectContent>
                          {membres.map((u) => (
                            <SelectItem key={u.id} value={String(u.id)}>
                              {u.nom || u.username}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {refus?.id === iv.id && (
                      <p role="alert" className="text-xs text-destructive">{refus.message}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
        {!lectureEnCours && !lectureRatee && (!voitAnnuaire || duJour.length > 0)
          && !duJour.some(peutReaffecter) && (
          <p className="py-2 text-xs text-muted-foreground">
            Vous ne pouvez pas réaffecter : demandez à votre responsable ou au Directeur.
          </p>
        )}
      </CarteContenu>
    </div>
  )
}
