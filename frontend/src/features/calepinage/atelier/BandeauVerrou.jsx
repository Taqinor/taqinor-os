import { Link, useSearchParams } from 'react-router-dom'
import { RAISON_SANS_DROIT_MODIFIER, SORTIES_FERMETURE, fermetureAtelier } from '../conflitEcriture'
import useRestaurerDossier from '../commun/useRestaurerDossier'
import { PARAM_ONGLET } from './onglets'

/* ============================================================================
   ACAL42 — LE BANDEAU DE LECTURE SEULE : LE MOTIF DU SERVEUR, AUCUNE PORTE.
   ----------------------------------------------------------------------------
   Le verrou du calepinage EST le verdict ventes du geste CALEPINAGE (un devis
   envoyé se corrige ; accepté, refusé, expiré ou remplacé se RÉVISE). Il n'y a
   plus de « Déverrouiller » (CALX27 retiré) : le seul geste qui rouvre une
   conception figée est « Réviser (v2) », porté par `BoutonDevis` (même
   `reviserEtOuvrir`, jamais un second). Le motif est `contexte.raison_lecture_seule`,
   la phrase du serveur reprise MOT POUR MOT — aucun état local.
   ========================================================================== */
/* FERMETURE — la raison (et son état) vient de `fermetureAtelier`, les mêmes mots que les panneaux ; « figée » et
   « Réviser » ne se disent que d'un devis figé. Le compte sans droit : sa raison dit déjà qui peut modifier. */
const GESTE_REVISER = 'Pour changer cette conception, utilisez « Réviser (nouvelle version) » : une nouvelle version du devis rouvre l’écriture.'
const GESTES_BANDEAU = { revisable: GESTE_REVISER, archive: SORTIES_FERMETURE.archive }

/* Dossier archivé : « Réviser » y est impossible. Hors de la coque (`onRestaure` fourni), le bandeau porte lui-même
   la restauration, puis fait relire le contexte ; dans la coque, c'est `BandeauArchive` qui la porte. */
export default function BandeauVerrou({ contexte, calepinageId, onRestaure = null }) {
  const { etat, raison } = fermetureAtelier(contexte)
  const { restaurer, enCours, refus } = useRestaurerDossier(calepinageId, onRestaure)
  const restaurable = etat === 'archive' && !!onRestaure
  const [params] = useSearchParams() // le lien du principal revient sur l'onglet ouvert (la comparaison des variantes)
  const onglet = params.get(PARAM_ONGLET)
  // Sans droit avec un motif servi : le bandeau, seul à parler, dit aussi qui peut modifier.
  const geste = restaurable ? null : GESTES_BANDEAU[etat] ?? (etat === 'sans_droit' && raison !== RAISON_SANS_DROIT_MODIFIER ? SORTIES_FERMETURE.sans_droit : null)
  return (
    <div className="mt-4 border border-brass-400/40 p-3" data-testid="cal-bandeau-lecture-seule">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">
        {etat === 'archive' ? 'Dossier archivé' : etat === 'revisable' || etat === 'fige' ? 'Conception figée' : 'Lecture seule'}
      </p>
      <p className="mt-1 text-sm text-foreground" data-testid="cal-bandeau-lecture-seule-raison">{raison}</p>
      {geste ? <p className="mt-1 text-sm text-muted-foreground">{geste}</p> : null}
      {restaurable ? (
        <>
          {refus && <p className="mt-1 text-sm text-destructive" role="alert">{refus}</p>}
          <button type="button" onClick={restaurer} disabled={enCours}
            className="mt-2 min-h-11 text-sm font-semibold text-primary-text underline">
            {enCours ? 'Restauration…' : 'Restaurer le dossier'}
          </button>
        </>
      ) : null}
      {etat === 'variante' ? (
        <Link to={`/calepinage/${calepinageId}${onglet ? `?${PARAM_ONGLET}=${onglet}` : ''}`}
          className="inline-flex min-h-[44px] items-center text-sm underline">
          Ouvrir le calepinage principal
        </Link>
      ) : null}
    </div>
  )
}
