/* « ? Aide » des écrans du terrain (maquettes TelJournee et TelGeste) : au
   téléphone, l'en-tête de l'ERP y est masqué. Ouvre le panneau d'aide existant ;
   rien sans accord. */
import { lazy, Suspense, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'

const PanneauAide = lazy(() => import('../../onboarding/priseEnMain/PanneauAide'))

export default function BoutonAide({ donnees }) {
  // Sans accord, le bouton ne monte rien, pas même ses crochets.
  return donnees ? <Bouton donnees={donnees} /> : null
}

function Bouton({ donnees }) {
  const [ouverte, setOuverte] = useState(false)
  const fermer = useCallback(() => setOuverte(false), [])
  const { pathname } = useLocation()
  return (
    <>
      <button type="button" aria-expanded={ouverte} onClick={() => setOuverte((v) => !v)}
        className="inline-flex h-11 min-w-11 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-solid border-[rgba(12,19,53,0.14)] bg-white pl-2.5 pr-3 text-[15px] font-bold text-[#0c1335] dark:border-white/20 dark:bg-[#1a2350] dark:text-white">
        <span aria-hidden="true" className="flex size-[22px] items-center justify-center rounded-full bg-[#0c1335] text-[#e2b54a]">?</span>
        Aide
      </button>
      {ouverte && createPortal(
        <Suspense fallback={null}>
          <PanneauAide donnees={donnees} ecran={pathname} onFermer={fermer} />
        </Suspense>, document.body,
      )}
    </>
  )
}
