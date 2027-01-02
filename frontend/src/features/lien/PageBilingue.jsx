import { useSearchParams } from 'react-router-dom'
import { traduire } from './arabe'
import { ARABE_RELU, LangueContexte } from './langueLien'

/* La langue vit dans l'adresse (« ?langue=ar ») : ni compte, ni cookie. En français et avant
   la relecture, la page est rendue telle quelle, sans rien autour. */
export default function PageBilingue({ children, visible = ARABE_RELU }) {
  const [params, setParams] = useSearchParams()
  const demandee = params.get('langue')
  const arabe = demandee === 'ar'
  if (!visible && !demandee) return children

  const changer = () => setParams((avant) => {
    const suite = new URLSearchParams(avant)
    suite.set('langue', arabe ? 'fr' : 'ar')
    return suite
  }, { replace: true })
  const page = (
    <div className="lien-bilingue" lang={arabe ? 'ar' : 'fr'} dir={arabe ? 'rtl' : 'ltr'}>
      <div className="chantiers-v2 bg-[var(--ch-fond)]"><div className="lien-bilingue__barre">
        <button type="button" className="!rounded-xl !border !border-solid !border-[var(--ch-filet-fort)] !bg-[var(--ch-surface)] !no-underline" lang={arabe ? 'fr' : 'ar'} onClick={changer}>{arabe ? 'Français' : 'العربية'}</button>
      </div></div>
      {children}
    </div>
  )
  return arabe ? <LangueContexte.Provider value={traduire}>{page}</LangueContexte.Provider> : page
}
