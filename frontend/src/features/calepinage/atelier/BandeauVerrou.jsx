import { Link, useSearchParams } from 'react-router-dom'
import { RAISON_SANS_DROIT_MODIFIER, SORTIES_FERMETURE, fermetureAtelier } from '../conflitEcriture'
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

export default function BandeauVerrou({ contexte, calepinageId }) {
  const { etat, raison } = fermetureAtelier(contexte)
  const [params] = useSearchParams() // le lien du principal revient sur l'onglet ouvert (la comparaison des variantes)
  const onglet = params.get(PARAM_ONGLET)
  // Sans droit avec un motif servi : le bandeau, seul à parler, dit aussi qui peut modifier.
  const geste = GESTES_BANDEAU[etat] ?? (etat === 'sans_droit' && raison !== RAISON_SANS_DROIT_MODIFIER ? SORTIES_FERMETURE.sans_droit : null)
  // Classes de fermeture : la bande de la coque ne replie ni ne coupe ce bandeau (motif et sortie restent lus).
  return (
    <div className="cal-alerte-entiere cal-bandeau-fermeture mt-4 border border-brass-400/40 p-3" data-testid="cal-bandeau-lecture-seule">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">
        {etat === 'revisable' || etat === 'fige' ? 'Conception figée' : 'Lecture seule'}
      </p>
      <p className="mt-1 text-sm text-foreground" data-testid="cal-bandeau-lecture-seule-raison">{raison}</p>
      {geste ? <p className="mt-1 text-sm text-muted-foreground">{geste}</p> : null}
      {etat === 'variante' ? (
        <Link to={`/calepinage/${calepinageId}${onglet ? `?${PARAM_ONGLET}=${onglet}` : ''}`}
          className="inline-flex min-h-[44px] items-center text-sm underline">
          Ouvrir le calepinage principal
        </Link>
      ) : null}
    </div>
  )
}
