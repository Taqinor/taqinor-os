import { devisRecuServi } from '../production/BandeauProvenanceProduction.helpers'

/* DOC-DEVIS-ENVOYE — le devis reçu par le client mais NON lié à ce calepinage, dit sur l'étape Documents avec les mots de
   l'étape Résultats. `resultat` est la lecture partagée de `GET resultat/`. Le devis LIÉ est déjà dit sur toutes les
   étapes, Expert compris, par la coque (`BandeauDevisLie`) : rien ici. Sans devis reçu, ou statut inconnu : rien. */
const STATUTS = { envoye: 'envoyé', accepte: 'accepté' }

export default function DevisEnvoye({ resultat, className }) {
  const devis = resultat ? devisRecuServi(resultat) : null
  const statut = devis ? STATUTS[devis.statut] : null
  const lie = resultat?.conception?.devis_lie?.reference || resultat?.devis_lie_reference
  if (!statut || devis.reference === lie) return null
  return <p className={className} data-zone="devis-envoye">{`Le devis ${devis.reference} ${statut} du lead n’est pas lié à ce calepinage.`}</p>
}
