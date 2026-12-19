/**
 * WIR264/XFSM7 — Page PUBLIQUE « technicien en route » d'une intervention.
 * Route /intervention/:token — autonome (aucun login, aucun layout ERP).
 *
 * Le jeton existait et l'endpoint aussi, mais AUCUNE page ne les consommait :
 * l'action `lien-client` renvoyait un chemin amputé qui ne menait nulle part.
 * Même patron que TicketSuiviPage (XSAV10/FG86) : le jeton EST l'autorisation,
 * un jeton inconnu/expiré donne un message FRANÇAIS (jamais du JSON brut), et
 * le payload est celui du serveur — aucune donnée interne, aucun coût.
 */
import { useParams } from 'react-router-dom'
import installationsApi from '../../api/installationsApi'
// VX75 — tout horodatage passe par lib/format.js (jamais un toLocaleString nu).
import { formatDateTime, formatNumber } from '../../lib/format'
import { usePagePublique } from './usePagePublique'
import SuiviClient from '../../features/installations/client/SuiviClient'

// `formatDateTime` renvoie « — » sur une valeur vide/illisible : ici on veut
// masquer la ligne, donc on distingue explicitement l'absence.
const fmtHeure = (iso) => {
  if (!iso) return null
  const rendu = formatDateTime(iso)
  return rendu === '—' ? null : rendu
}

export default function InterventionSuiviPublicPage() {
  const { token } = useParams()
  const { etat, data } = usePagePublique(installationsApi.getInterventionPublique, token)

  if (etat === 'loading') {
    return (
      <div className="ui-root page" style={{ maxWidth: 480, margin: '40px auto' }}>
        <p>Chargement…</p>
      </div>
    )
  }

  // Lien expiré : le serveur ne renvoie que `detail` (ni société, ni numéro) ;
  // aucun numéro n'est inventé, le client passe par le message qui lui a
  // apporté le lien.
  if (etat === 'invalide') {
    return (
      <div className="chantiers-v2 ch-suivi">
        <header className="ch-suivi__entete">
          <span />
          <span className="ch-suivi__lead">Suivi de votre intervention</span>
        </header>
        <section className="ch-suivi__carte" aria-label="Lien expiré">
          <h2 className="ch-suivi__h2">Ce lien n'est plus valide</h2>
          <p role="alert">
            Ce lien de suivi est introuvable ou a expiré.
          </p>
          <p>
            Pour en recevoir un nouveau, répondez simplement au message qui
            vous a transmis ce lien : votre installateur vous renverra un lien
            à jour.
          </p>
        </section>
      </div>
    )
  }

  // ACHT1371 — le suivi du chantier (clé additive `suivi_client`) quand il est
  // servi ; l'intervention du jour (statut, technicien en route…) reste affichée.
  // Le bloc « Votre intervention » n'apparaît que s'il apprend quelque chose
  // que le suivi ne dit pas déjà : technicien en route, distance ou ETA.
  if (data?.suivi_client) {
    const apporte = data.statut === 'en_route' || data.eta_minutes != null || data.distance_km != null
    return (
      <SuiviClient suivi={data.suivi_client}>
        {apporte && (
          <section className="ch-suivi__carte" aria-label="Votre intervention">
            <h2 className="ch-suivi__h2">Votre intervention</h2>
            {data.technicien_nom && <p>Technicien : {data.technicien_nom}</p>}
            <LigneArrivee data={data} />
          </section>
        )}
      </SuiviClient>
    )
  }

  return (
    <div className="ui-root page" style={{ maxWidth: 480, margin: '40px auto' }}>
      <h2>Suivi de votre intervention</h2>
      <InfosIntervention data={data} />
    </div>
  )
}

function InfosIntervention({ data }) {
  const fenetreDebut = fmtHeure(data?.fenetre_debut)
  const fenetreFin = fmtHeure(data?.fenetre_fin)

  return (
    <>
      <p role="status" data-testid="suivi-statut">
        Statut : <strong>{data?.statut_display ?? data?.statut ?? '—'}</strong>
      </p>

      {data?.technicien_nom && (
        <p>Technicien : {data.technicien_nom}</p>
      )}
      {data?.site_ville && <p>Site : {data.site_ville}</p>}

      {(fenetreDebut || fenetreFin) && (
        <p>
          Créneau prévu : {fenetreDebut ?? '—'}
          {fenetreFin ? ` → ${fenetreFin}` : ''}
        </p>
      )}

      {data?.eta_minutes != null && <LigneArrivee data={data} />}
    </>
  )
}

// Distance à la française (« 4,2 km »), via lib/format.
const km = (v) => `${formatNumber(v, { maxDecimals: 1 })} km`

/* L'ETA et la distance ne sont servies QUE si le serveur a pu les calculer :
   jamais une estimation inventée côté page. */
function LigneArrivee({ data }) {
  if (data?.eta_minutes != null) {
    return (
      <p data-testid="suivi-eta">
        Arrivée estimée dans environ {data.eta_minutes} minutes
        {data?.distance_km != null ? ` (${km(data.distance_km)})` : ''}.
      </p>
    )
  }
  if (data?.distance_km != null) {
    return <p data-testid="suivi-eta">Le technicien est à environ {km(data.distance_km)}.</p>
  }
  if (data?.statut === 'en_route') {
    return <p data-testid="suivi-eta">Le technicien est en route.</p>
  }
  return null
}
