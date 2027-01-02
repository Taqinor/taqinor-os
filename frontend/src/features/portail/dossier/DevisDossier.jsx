import portailApi from '../../../api/portailApi'
import { formatDate } from '../../../lib/format'
import { useT } from '../../lien/langueLien'
import { Button } from '../../../ui/Button'
import RepondreDevis from './RepondreDevis'

/* PAR-1 — « visite d'abord, signature après » : pourquoi le devis ne se signe pas encore. */
const phraseVisite = ({ etat, date_prevue: jour, heure_debut: heure }) => ({
  a_demander: 'La signature se fait sur le devis final, après une visite technique gratuite.',
  demandee: 'Visite technique demandée : nous vous contactons pour fixer le jour.',
  planifiee: `Visite technique prévue le ${formatDate(jour)}${heure ? ` à ${heure}` : ''}.`,
  faite: 'Visite technique faite : votre devis final est en préparation.',
}[etat])

function UnDevis({ token, devis: d, onRepondu }) {
  const t = useT()
  const envoyer = async (corps) => {
    const r = await portailApi.dossier.repondreDevis(token, d.id, corps)
    onRepondu(d.id)
    return r.data.reponse
  }
  return (
    <li className="ch-suivi__carte flex flex-col gap-3">
      <p id={`devis-${d.id}-ref`} className="font-medium">{d.reference}</p>
      {d.statut === 'expire' && <p className="text-sm">{t('Ce devis a expiré. Demandez une modification pour en recevoir un à jour.')}</p>}
      {!d.url && !d.pdf && d.statut !== 'expire' && <p className="text-sm text-muted-foreground">{t('Pour le lire, demandez-nous son lien.')}</p>}
      <RepondreDevis devis={d} envoyer={envoyer} avant={d.visite && <p className="text-sm">{t(phraseVisite(d.visite))}</p>}>
        {d.url && (
          <Button asChild size="sm" variant="outline">
            <a href={d.url} aria-describedby={`devis-${d.id}-ref`}>{t(d.a_signer ? 'Lire et signer' : 'Lire le devis')}</a>
          </Button>
        )}
        {!d.url && d.pdf && (
          <Button asChild size="sm" variant="outline">
            <a href={portailApi.dossier.documentUrl(token, 'devis', d.id)} target="_blank" rel="noopener noreferrer"
              aria-describedby={`devis-${d.id}-ref`}>{t('Lire le devis')}</a>
          </Button>
        )}
      </RepondreDevis>
    </li>
  )
}

export default function DevisDossier({ token, devis, onRepondu }) {
  const t = useT()
  if (devis.length === 0) return null
  return (
    <section aria-label={t('Votre devis')} className="flex flex-col gap-3">
      <h2 className="ch-suivi__h2">{t(devis.length > 1 ? 'Vos devis' : 'Votre devis')}</h2>
      <ul className="flex flex-col gap-3">{devis.map((d) => <UnDevis key={d.id} token={token} devis={d} onRepondu={onRepondu} />)}</ul>
    </section>
  )
}
