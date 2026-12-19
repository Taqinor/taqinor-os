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
import { formatDateTime } from '../../lib/format'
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

  if (etat === 'invalide') {
    return (
      <div className="ui-root page" style={{ maxWidth: 480, margin: '40px auto' }}>
        <h2>Suivi de votre intervention</h2>
        <p role="alert" className="page-error">
          Ce lien de suivi est introuvable ou a expiré — contactez-nous pour en
          recevoir un nouveau.
        </p>
      </div>
    )
  }

  // ACHT1371 — le suivi du chantier (clé additive `suivi_client`) quand il est
  // servi ; l'intervention du jour (statut, technicien en route…) reste affichée.
  if (data?.suivi_client) {
    return (
      <SuiviClient suivi={data.suivi_client}>
        <section className="ch-suivi__carte" aria-label="Votre intervention">
          <h2 className="ch-suivi__h2">Votre intervention</h2>
          <InfosIntervention data={data} />
        </section>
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

      {/* L'ETA n'est servie QUE si le serveur a pu la calculer : jamais une
          estimation inventée côté page. */}
      {data?.eta_minutes != null && (
        <p data-testid="suivi-eta">
          Arrivée estimée dans environ {data.eta_minutes} minutes
          {data?.distance_km != null ? ` (${data.distance_km} km)` : ''}.
        </p>
      )}
    </>
  )
}
