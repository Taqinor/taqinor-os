import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ARABE_RELU, arabeCharge, chargerArabe, LangueContexte } from './langueLien'

/* La langue vit dans l'adresse (« ?langue=ar ») : ni compte, ni cookie. En français et avant
   la relecture, la page est rendue telle quelle, sans rien autour. POI-1 — les phrases arabes ne se
   téléchargent que pour qui les demande ; d'ici là, et si elles n'arrivent pas, la page est en français. */
export default function PageBilingue({ children, visible = ARABE_RELU }) {
  const [params, setParams] = useSearchParams()
  const demandee = params.get('langue')
  const [traduire, setTraduire] = useState(arabeCharge)
  const arabe = demandee === 'ar' && !!traduire
  const allerEn = (langue) => setParams((avant) => {
    const suite = new URLSearchParams(avant)
    suite.set('langue', langue)
    return suite
  }, { replace: true })
  useEffect(() => {
    if (demandee !== 'ar' || traduire) return
    chargerArabe().then((t) => setTraduire(() => t), () => allerEn('fr'))
  }) // rejoué sans effet : chargerArabe ne télécharge qu'une fois
  if (!visible && !demandee) return children

  const page = (
    <div className="lien-bilingue" lang={arabe ? 'ar' : 'fr'} dir={arabe ? 'rtl' : 'ltr'}>
      <div className="chantiers-v2 bg-[var(--ch-fond)]"><div className="lien-bilingue__barre">
        <button type="button" className="!rounded-xl !border !border-solid !border-[var(--ch-filet-fort)] !bg-[var(--ch-surface)] !no-underline" lang={arabe ? 'fr' : 'ar'} onClick={() => allerEn(arabe ? 'fr' : 'ar')}>{arabe ? 'Français' : 'العربية'}</button>
      </div></div>
      {children}
    </div>
  )
  return arabe ? <LangueContexte.Provider value={traduire}>{page}</LangueContexte.Provider> : page
}
