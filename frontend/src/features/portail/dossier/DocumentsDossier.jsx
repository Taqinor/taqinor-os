import { FileText } from 'lucide-react'
import portailApi from '../../../api/portailApi'
import { useT } from '../../lien/langueLien'
import { formatDate } from '../../../lib/format'

/* PT-30 — les documents du client sous un nom clair, et la durée de ses garanties. Les
   factures ont leur section juste au-dessus. */
const duree = (mois) => (mois % 12 === 0 ? `${mois / 12} an${mois > 12 ? 's' : ''}` : `${mois} mois`)

export default function DocumentsDossier({ token, documents, garanties }) {
  const t = useT()
  return (
    <section aria-label={t('Vos documents')} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('Vos documents')}</h2>
      {documents.length === 0
        ? <p className="text-sm text-muted-foreground">{t('Aucun document pour le moment.')}</p>
        : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card text-sm">
            {documents.map((d) => (
              <li key={`${d.type}-${d.id}`}>
                <a className="flex min-h-11 items-center gap-3 px-4 py-2" target="_blank" rel="noopener noreferrer"
                  href={portailApi.dossier.documentUrl(token, d.type, d.id)}>
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>
                    <span className="break-words font-medium underline underline-offset-2">{t(d.nom)}</span>
                    {d.date && <span className="block text-xs text-muted-foreground">{formatDate(d.date)}</span>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      {garanties.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-4 text-sm">
          <h3 className="font-medium">{t('Vos garanties')}</h3>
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
