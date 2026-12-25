// Une carte d'acte dans le parcours « Contrats » : titre, référence, statut EN
// MOTS, avertissements du serveur et les gestes que le serveur autorise.
import { Badge, Button } from '../../../ui'
import {
  actionPrincipale, idTitreActe, libelleAction, libelleStatut, raisonAncienClient, tonStatut,
} from './outils'

export default function ActeEtape({
  acte, occupe, erreur, onAction, enVariante = false, estDirecteur = false,
}) {
  const annule = acte.statut === 'annule'
  // Les gestes d'écriture suivent les `peut_*` du serveur (rôle, droit, état de
  // l'acte, chantier annulé) — la règle de l'équipe. Seule exception : le
  // Directeur (règle du 03/12/2026) voit aussi les gestes qu'un statut gèle
  // (modifier un acte émis ou signé, rouvrir ou régénérer un acte signé) ; la
  // requête part, et le dialogue commun du passe-outre (api/axios.js) demande.
  const principal = actionPrincipale(acte)
  // Une version écartée (la jumelle d'une livraison déjà émise ou signée) ne
  // propose que l'aperçu : aucun geste d'écriture, aucun avertissement périmé.
  const ecarte = !!acte.ecarte
  const directeurFige = estDirecteur && (acte.statut === 'emis' || acte.statut === 'signe')
  const directeurSigne = estDirecteur && acte.statut === 'signe'
  // D-ACAL-165 : un acte à montants n'est pas rendu à qui ne voit pas les prix
  // de vente (le serveur sert `lisible: false` et refuse aperçu, PDF, éditeur
  // et lien) — sa carte ne dit que son état, sans aucun geste.
  const lisible = acte.lisible !== false
  const ancienClient = raisonAncienClient(acte)
  const gestes = !lisible ? [] : [
    ['apercu', true, 'outline'],
    ['modifier', !ecarte && (acte.peut_modifier || directeurFige), 'outline'],
    ['emettre', !ecarte && acte.peut_emettre, principal === 'emettre' ? 'default' : 'outline'],
    ['signer', !ecarte && acte.peut_signer, principal === 'signer' ? 'default' : 'outline'],
    ['papier', !ecarte && acte.peut_signer, 'outline'],
    // Régénérer = rouvrir + émettre en un geste : même droit, même état.
    ['regenerer', !ecarte && (acte.peut_rouvrir || directeurSigne), 'outline'],
    ['rouvrir', !ecarte && (acte.peut_rouvrir || directeurSigne), 'outline'],
    // Remettre l'acte au client sans l'imprimer (acte émis ou signé) ; émis,
    // le client le signe depuis le lien (« Faire signer par WhatsApp »).
    // Établi au nom de l'ancien client : le bouton reste, éteint, avec la raison du serveur.
    ['whatsapp', !ecarte && (acte.peut_envoyer || ancienClient), 'outline'],
    ['telecharger', !ecarte, 'ghost'],
  ].filter(([, visible]) => visible)

  return (
    <div
      className="contrats-acte"
      data-statut={acte.statut}
      data-ecarte={acte.ecarte ? 'oui' : 'non'}
      data-variante={enVariante ? 'oui' : 'non'}
    >
      <div className="contrats-acte__tete">
        <h4 className="contrats-acte__titre" id={idTitreActe(acte)}>{acte.titre}</h4>
        <span className="contrats-acte__ref">{acte.reference}</span>
      </div>

      <div className="contrats-acte__etat">
        <Badge tone={tonStatut(acte)}>{libelleStatut(acte)}</Badge>
        {acte.personnalise && <Badge tone="outline">Texte personnalisé</Badge>}
        {/* D-CHL5-18 : sans le droit des prix, livraison et réception sont
            servies (aperçu, lien, PDF signé) sans aucun montant — drapeau du serveur. */}
        {lisible && acte.sans_montant && <Badge tone="outline">Version sans montant</Badge>}
        {acte.ecarte && <Badge tone="outline">Écartée : l’autre version est retenue</Badge>}
        {acte.version > 1 && <span className="contrats-acte__version">Version {acte.version}</span>}
      </div>

      {/* Émis puis rouvert (vente changée, prix plus soldé, ou geste du bureau) : la carte le dit, et
          les phrases du serveur dessous disent ce qui empêche de l'émettre à nouveau. */}
      {!ecarte && acte.statut === 'brouillon' && acte.version > 1 && (
        <p className="contrats-acte__rouvert">
          {`La version ${acte.version - 1} avait été émise ; elle ne vaut plus : ce document est redevenu un brouillon.`}
        </p>
      )}
      {!ecarte && acte.avertissements?.length > 0 && (
        <ul className="contrats-acte__avertissements">
          {acte.avertissements.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      {!lisible && (
        <p className="contrats-acte__masque">
          Ce document porte des montants : il n’est pas visible avec votre profil.
        </p>
      )}

      {erreur && (
        <p className="contrats-acte__erreur" role="alert">{erreur}</p>
      )}

      {!annule && gestes.length > 0 && (
        <div className="contrats-acte__gestes">
          {gestes.map(([nom, , variante]) => (
            <Button
              key={nom}
              size="sm"
              variant={variante}
              className="contrats-acte__bouton disabled:pointer-events-auto"
              disabled={occupe || (nom === 'whatsapp' && !!ancienClient)}
              title={(nom === 'whatsapp' && ancienClient) || undefined}
              aria-describedby={idTitreActe(acte)}
              onClick={() => onAction(nom, acte)}
            >
              {libelleAction(nom, acte)}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
