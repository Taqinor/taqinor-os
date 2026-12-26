import { useCallback } from 'react'
import { useSelector } from 'react-redux'
import installationsApi from '../../../../api/installationsApi'
import useLecture from '../../commun/useLecture'

/* « Demander au bureau » : la demande d'achat du module Chantiers. Le bouton n'existe que si le serveur dit
   que ce compte peut créer (`peut_creer`). */
export const DEMANDES = '/installations/demandes-achat/'
export const SUITES = {
  soumise: 'reçue par le bureau, pas encore commandé.',
  approuvee: 'acceptée par le bureau, pas encore commandé.',
  commandee: 'commandé.',
  refusee: 'refusée par le bureau.',
}

export function useDemandes() {
  const moi = useSelector((s) => s.auth.user?.id)
  const lire = useCallback(() => installationsApi.getDemandesAchat().then((r) => r.data), [])
  const { donnees, relire } = useLecture(lire)
  const miennes = (donnees?.results ?? [])
    .filter((d) => moi != null && d.created_by === moi && SUITES[d.statut] && d.lignes?.length)
    .sort((a, b) => b.id - a.id)
  return { peutDemander: donnees?.peut_creer === true, demande: miennes[0] ?? null, relire }
}
