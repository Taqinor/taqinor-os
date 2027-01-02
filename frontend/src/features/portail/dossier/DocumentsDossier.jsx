import { FileText } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import { useT } from '../../lien/langueLien'
import PhraseRef from '../../lien/PhraseRef'
import { formatDate } from '../../../lib/format'

/* PT-30 — les documents du client sous un nom clair, et la durée de ses garanties. Les
   factures ont leur section juste au-dessus. */
const duree = (mois) => (mois % 12 === 0 ? `${mois / 12} an${mois > 12 ? 's' : ''}` : `${mois} mois`)

export default function DocumentsDossier({ token, documents, garanties }) {
  const t = useT()
  return (
    <section aria-label={t('Vos documents')} className="flex flex-col gap-3">
      <h2 className="ch-suivi__h2">{t('Vos documents')}</h2>
      {documents.length === 0
        ? <p className="text-sm text-muted-foreground">{t('Aucun document pour le moment.')}</p>
        : (
          <ul className="ch-suivi__carte flex flex-col divide-y divide-border">
            {documents.map((d) => (
              <li key={`${d.type}-${d.id}`}>
                <a className="ch-suivi__document !min-h-12 flex-wrap py-1" target="_blank" rel="noopener noreferrer"
                  href={portailApi.dossier.documentUrl(token, d.type, d.id)}>
                  <span className="ch-suivi__doc-picto"><FileText size={17} aria-hidden="true" /></span>
                  <span className="ch-suivi__doc-nom !basis-32 break-words">
                    <PhraseRef>{t(d.nom)}</PhraseRef>
                    {d.lieu && <span className="block font-normal">{t(`Chantier ${d.lieu}`)}</span>}
                  </span>
                  {d.date && <span className="ch-suivi__lead shrink-0">{formatDate(d.date)}</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
      {garanties.length > 0 && (
        <div className="ch-suivi__carte">
          <h3 className="ch-suivi__h2">{t('Vos garanties')}</h3>
          {garanties.map((g) => (
            <div key={g.chantier} className="mt-1">
              {garanties.length > 1 && <p className="text-muted-foreground">{t(`Chantier ${g.lieu || g.chantier}`)}</p>}
              <ul>{g.garanties.map((l) => <li key={l.cle}>{t(`${l.libelle} : ${duree(l.duree_mois)}`)}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
