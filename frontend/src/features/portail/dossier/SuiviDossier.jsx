import { ChevronRight, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { avecLangue, useT } from '../../lien/langueLien'

/* PAR-4 — avec ce seul lien, le client ne trouvait ni l'avancement de son chantier ni où
   signaler une panne : la page mène au suivi, quand son lien est ouvert. */
export default function SuiviDossier({ chantiers }) {
  const t = useT()
  if (chantiers.length === 0) return null
  return (
    <section aria-label={t('Votre installation')} className="flex flex-col gap-3">
      <h2 className="ch-suivi__h2">{t('Votre installation')}</h2>
      <ul className="ch-suivi__carte flex flex-col divide-y divide-border">
        {chantiers.map((c) => (
          <li key={c.id}>
            <Link className="ch-suivi__document !min-h-12 py-1" to={avecLangue(c.suivi, t)}>
              <span className="ch-suivi__doc-picto"><Sun size={17} aria-hidden="true" /></span>
              <span className="ch-suivi__doc-nom break-words">
                {t(c.panne_signalable ? 'Suivre ou signaler une panne' : 'Suivre votre chantier')}{' '}
                {c.lieu && <span className="block font-normal">{t(`Chantier ${c.lieu}`)}</span>}
              </span>
              <ChevronRight size={18} className="shrink-0 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
