import { Suspense, lazy, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import { useModuleActif } from '../../../../hooks/useModuleActif'
import { useMoi } from '../../../onboarding/priseEnMain/commun'
import { lirePriseEnMain } from '../../../onboarding/priseEnMain/priseEnMainApi'
import { useRelireApresEnvoi } from '../../../onboarding/priseEnMain/usePriseEnMain'
import { isPortalUser } from '../../../portail/portalScope'

/* Au bureau la coque remplace le cadre de l'ERP : « ? Aide » et l'aide posée de la prise en main, qui y
   vivaient, sont montés ici. Mêmes composants, même condition que la coquille (module allumé, compte
   interne, accord servi). */
const PanneauAide = lazy(() => import('../../../onboarding/priseEnMain/PanneauAide'))
const AidePosee = lazy(() => import('../../../onboarding/priseEnMain/AidePosee'))
const sansAide = () => null

export default function AideSuivi() {
  const allumee = useModuleActif('prise_en_main')
  const user = useSelector((s) => s.auth?.user)
  const { pathname } = useLocation()
  const interne = allumee && user?.id != null && !isPortalUser(user)
  const donnees = useMoi(interne ? lirePriseEnMain : sansAide, `${interne ? user.id : null}:${pathname}`)
  useRelireApresEnvoi(Boolean(donnees))
  const [ouverte, setOuverte] = useState(false)
  const fermer = useCallback(() => setOuverte(false), [])
  if (!donnees) return null
  return (
    <>
      <button type="button" className="cs-aide" aria-expanded={ouverte} data-aide-bouton
        onClick={() => setOuverte((v) => !v)}>
        ? Aide
      </button>
      <Suspense fallback={null}>
        {ouverte && createPortal(<PanneauAide donnees={donnees} ecran={pathname} onFermer={fermer} />, document.body)}
        <AidePosee donnees={donnees} ecran={pathname} />
      </Suspense>
    </>
  )
}
