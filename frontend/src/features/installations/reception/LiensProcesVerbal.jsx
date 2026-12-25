import { libelleAction } from '../../../pages/installations/contrats/outils'

/* Lire ou envoyer le procès-verbal : dans le cadre où le client le signe (ou sous « Réception signée »),
   parce que c'est là qu'on le lui fait lire. Le serveur dit s'il se lit et s'il s'envoie. */
export default function LiensProcesVerbal({ acte, occupe, onVoir, onEnvoyer }) {
  return (
    <span className="ch-reception__note ch-reception__liens ch-reception__liens-pv">
      <button type="button" className="ch-reception__lien" disabled={occupe} onClick={onVoir}>Voir le procès-verbal</button>
      {acte.sans_montant ? <strong data-sans-montant="">Version sans montant</strong> : null}
      {acte.peut_envoyer ? <button type="button" className="ch-reception__lien" disabled={occupe} onClick={onEnvoyer}>{libelleAction('whatsapp', acte)}</button> : null}
    </span>
  )
}
