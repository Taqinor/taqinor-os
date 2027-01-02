import { useT } from '../../lien/langueLien'
import PhraseRef from '../../lien/PhraseRef'
import { formatDate, formatMAD } from '../../../lib/format'

/* PT-28 — ce qui attend le client, en premier sur la page ; et quand rien ne l'attend, la
   page le dit au lieu de se taire. MAQ-2 : la carte de la maquette, un seul bouton doré. */
const LIEN = 'inline-flex min-h-12 items-center font-semibold underline underline-offset-2'
const PREMIER = 'ch-suivi__confirmer mt-3 text-center !whitespace-normal !leading-tight'

function Ligne({ tache, premier }) {
  const t = useT()
  const classe = premier ? PREMIER : LIEN
  if (tache.type === 'signer_devis') {
    return tache.url
      ? <a className={classe} href={tache.url}><span><PhraseRef>{t(`Lire et signer le devis ${tache.reference}`)}</PhraseRef></span></a>
      : <span>{t(`Le devis ${tache.reference} est prêt à signer : demandez-nous son lien.`)}</span>
  }
  if (tache.type === 'demander_visite') {
    return (
      <>
        <a className={classe} href={tache.url}>{t('Demander votre visite gratuite')}</a>
        <span className="ch-suivi__detail block"><PhraseRef>{t(`Avant la signature de votre devis ${tache.reference}.`)}</PhraseRef></span>
      </>
    )
  }
  return (
    <>
      <a className={classe} href={`#facture-${tache.id}`}><span><PhraseRef>{t(`Régler la facture ${tache.reference}`)}</PhraseRef></span></a>
      <span className="ch-suivi__detail block">
        {t(`${formatMAD(tache.montant)}${tache.date_echeance ? `, avant le ${formatDate(tache.date_echeance)}` : ''}`)}
      </span>
    </>
  )
}

export default function AFaire({ taches, nom }) {
  const t = useT()
  return (
    <section aria-label={t('À faire de votre côté')} className="ch-suivi__une">
      {nom && <p className="ch-suivi__bonjour"><bdi>{nom}</bdi></p>}
      <h2 className="ch-suivi__titre">{t('À faire de votre côté')}</h2>
      {taches.length === 0
        ? <p className="ch-suivi__detail">{t('Rien pour le moment. Vous n’avez aucune action à faire.')}</p>
        : (
          <ul className="mt-1 flex flex-col">
            {taches.map((x, i) => <li key={`${x.type}-${x.id}`} className="pb-1"><Ligne tache={x} premier={i === 0} /></li>)}
          </ul>
        )}
    </section>
  )
}
