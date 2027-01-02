import { useState } from 'react'
import { Check, Clock, ShieldCheck } from 'lucide-react'
import { SANS_REPONSE } from './envoi'
import { useT } from './langueLien'
import { useSuivreFocus } from './useSuivreFocus'

/* MAQ-1 (maquette Portail-TelLienExpire) — un lien mort a une sortie : un appui demande un
   nouveau lien. Rien à saisir, et rien ne dit si le dossier est reconnu (D-CHL5-16). */
export default function LienMort({ demander, entete = <span /> }) {
  const t = useT()
  const [envoi, setEnvoi] = useState('repos') // repos | encours | envoyee | echec | muet
  const zone = useSuivreFocus(envoi === 'envoyee')
  const Icone = envoi === 'envoyee' ? Check : Clock
  const appuyer = () => {
    setEnvoi('encours')
    return demander().then(() => setEnvoi('envoyee'), (err) => setEnvoi(err?.response ? 'echec' : 'muet'))
  }
  return (
    <>
      {entete}
      <section ref={zone} className="ch-suivi__carte ch-suivi__lien-mort" aria-label={t('Lien expiré')}>
        <span className="ch-suivi__lien-mort-icone"><Icone size={30} aria-hidden="true" /></span>
        {envoi === 'envoyee' ? (
          <div role="status" data-suite="" tabIndex={-1}>
            <h1 className="ch-suivi__lien-mort-titre">{t('Merci')}</h1>
            <p>{t('Si ce lien est reconnu, la personne qui suit votre dossier est prévenue et vous renvoie un lien.')}</p>
            <p>{t('Un lien plus récent vous a peut-être déjà été envoyé : regardez vos derniers messages.')}</p>
          </div>
        ) : (
          <>
            <h1 className="ch-suivi__lien-mort-titre">{t("Ce lien n'est plus valide")}</h1>
            <p role="alert">{t('Il est trop ancien ou incomplet. Votre dossier, lui, ne change pas.')}</p>
            <button type="button" className="ch-suivi__confirmer" disabled={envoi === 'encours'} onClick={appuyer}>
              {t(envoi === 'encours' ? 'Envoi…' : 'Demander un nouveau lien')}
            </button>
            {envoi === 'muet' && <p role="alert">{t(SANS_REPONSE)}</p>}
            {envoi === 'echec' && <p role="alert">{t("Votre demande n'est pas partie. Réessayez dans un instant.")}</p>}
            <p className="ch-suivi__lien-mort-suite">
              {t('Si votre dossier est reconnu, la personne qui le suit reçoit la demande et vous renvoie un lien.')}
            </p>
          </>
        )}
      </section>
      <p className="ch-suivi__lien-mort-note">
        <ShieldCheck size={20} aria-hidden="true" />
        <span>{t('Le nouveau lien part au numéro déjà noté dans votre dossier. Aucun numéro ne vous est demandé ici.')}</span>
      </p>
      <p className="ch-suivi__lien-mort-suite">{t('Vous pouvez aussi répondre au message qui vous a apporté ce lien.')}</p>
    </>
  )
}
