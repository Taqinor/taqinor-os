import { devisRecuServi } from '../production/BandeauProvenanceProduction.helpers'

/* DOC-DEVIS-ENVOYE — le devis que le client a reçu, dit sur l'étape Documents : référence et statut tels que
   `GET resultat/` les sert (la même règle que l'étape Résultats, `devisRecuServi`). `resultat` est la lecture partagée
   du panneau. Sans devis reçu, ou statut inconnu : rien n'est affirmé. */
const STATUTS = { envoye: 'envoyé au client', accepte: 'accepté par le client' }

export default function DevisEnvoye({ resultat, className }) {
  const devis = resultat ? devisRecuServi(resultat) : null
  const statut = devis ? STATUTS[devis.statut] : null
  if (!statut) return null
  return <p className={className} data-zone="devis-envoye">{`Devis ${devis.reference} ${statut}.`}</p>
}
