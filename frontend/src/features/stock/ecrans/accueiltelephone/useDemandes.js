import { useCallback } from 'react'
import { useSelector } from 'react-redux'
import installationsApi from '../../../../api/installationsApi'
import useLecture from '../../commun/useLecture'
import { nomDe } from './phrases'

/* La demande d'achat du module Chantiers. Le bouton suit `droits.demander_au_bureau` de `aujourdhui/` ;
   « Votre demande » vient de `demandes[]` d'`aujourdhui/`, et son état de la liste des demandes quand elle
   se lit. */
export const DEMANDES = '/installations/demandes-achat/'
export const SUITES = {
  soumise: 'reçue par le bureau, pas encore commandé.',
  approuvee: 'acceptée par le bureau, pas encore commandé.',
  commandee: 'commandé.',
  refusee: 'refusée par le bureau.',
}

const suiteDe = (d) => SUITES[d?.statut]

/** La demande à montrer : celle qu'`aujourdhui/` sert, sinon la dernière des miennes. */
export function useDemandes(servies, chantiers) {
  const moi = useSelector((s) => s.auth.user?.id)
  const lire = useCallback(() => installationsApi.getDemandesAchat().then((r) => r.data), [])
  const { donnees, relire } = useLecture(lire)
  const liste = donnees?.results ?? []
  const servie = (servies ?? []).find((d) => d.articles?.length)
  if (servie) {
    const lue = liste.find((d) => d.id === servie.id)
    const [a] = servie.articles
    return {
      demande: {
        quantite: a.quantite, nom: nomDe(a), chantier: servie.chantier,
        suite: suiteDe(lue) ?? 'reçue par le bureau.', motif: lue?.statut === 'refusee' ? lue.motif_refus : null,
      },
      relire,
    }
  }
  const [mienne] = liste
    .filter((d) => moi != null && d.created_by === moi && suiteDe(d) && d.lignes?.length)
    .sort((a, b) => b.id - a.id)
  if (!mienne) return { demande: null, relire }
  const [ligne] = mienne.lignes
  return {
    demande: {
      quantite: ligne.quantite, nom: ligne.designation || ligne.produit_nom || '',
      chantier: chantiers.find((c) => c.id === mienne.chantier)?.nom,
      suite: suiteDe(mienne), motif: mienne.statut === 'refusee' ? mienne.motif_refus : null,
    },
    relire,
  }
}
