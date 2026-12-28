import {
  useCallback, useEffect, useRef, useState,
} from 'react'
import { X } from 'lucide-react'
import { IconButton, Sheet, SheetClose, SheetContent, SheetTitle } from '../../../ui'
import NoteComposer from './NoteComposer'
import useRetourDabord from './useRetourDabord'

// Au téléphone, écrire une note ne dépend plus de la page. Dans le fil de la fiche, tout ce qui se charge au-dessus
// (doublons, client lié, cadence…) poussait la zone de saisie hors de l'écran ; ici elle est fixée au bas de l'écran,
// par-dessus la barre du pouce, et remonte avec le clavier. Le brouillon est celui du moteur (`state.composer`), le
// même que dans l'onglet Historique : fermer, rouvrir ou recevoir la fiche complète ne touche pas au texte.

// En dessous, ce n'est pas un clavier : la barre d'adresse du navigateur qui se replie.
const CLAVIER_MIN = 120
const hauteurClavier = (vue) => {
  const haut = Math.round(window.innerHeight - vue.height * vue.scale - vue.offsetTop)
  return haut > CLAVIER_MIN ? haut : 0
}

function Saisie({ dispatch, ...props }) {
  const racineRef = useRef(null)
  const setComposer = useCallback((patch) => dispatch({ type: 'SET_COMPOSER', patch }), [dispatch])
  const resetComposer = useCallback(() => dispatch({ type: 'RESET_COMPOSER' }), [dispatch])

  // Le clavier virtuel recouvre le bas de l'écran sans déplacer ce qui y est fixé : la feuille se pose sur lui.
  useEffect(() => {
    const vue = window.visualViewport
    const feuille = racineRef.current?.closest('.lw-note-feuille')
    if (!vue || !feuille) return undefined
    const poser = () => feuille.style.setProperty('--lw-note-clavier', `${hauteurClavier(vue)}px`)
    poser()
    vue.addEventListener('resize', poser)
    vue.addEventListener('scroll', poser)
    return () => {
      vue.removeEventListener('resize', poser)
      vue.removeEventListener('scroll', poser)
    }
  }, [])

  return (
    <div ref={racineRef}>
      <NoteComposer setComposer={setComposer} resetComposer={resetComposer} {...props} />
    </div>
  )
}

/** Feuille de note du téléphone. S'ouvre sur `lw:open-note-composer` (bouton « Note », « n », palette) ; `boutonRef`
    est le bouton qui reçoit le curseur à la fermeture. */
export default function NoteFeuille({ boutonRef, ...saisie }) {
  const [ouverte, setOuverte] = useState(false)
  const fermer = useCallback(() => setOuverte(false), [])
  useEffect(() => {
    const ouvrir = () => setOuverte(true)
    window.addEventListener('lw:open-note-composer', ouvrir)
    return () => window.removeEventListener('lw:open-note-composer', ouvrir)
  }, [])
  useRetourDabord(ouverte, fermer)

  return (
    <Sheet open={ouverte} onOpenChange={setOuverte}>
      <SheetContent
        side="bottom"
        showClose={false}
        className="lw-note-feuille"
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          const champ = e.currentTarget.querySelector('.chatter-note-input')
          if (!champ) return
          e.preventDefault()
          champ.focus({ preventScroll: true })
          champ.setSelectionRange(champ.value.length, champ.value.length)
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          boutonRef.current?.focus({ preventScroll: true })
        }}
      >
        <div className="lw-note-feuille-tete">
          <SheetTitle>Nouvelle note</SheetTitle>
          <SheetClose asChild>
            <IconButton type="button" variant="ghost" label="Fermer" className="lw-note-feuille-fermer">
              <X aria-hidden="true" size={20} />
            </IconButton>
          </SheetClose>
        </div>
        <Saisie {...saisie} onEnvoyee={fermer} />
      </SheetContent>
    </Sheet>
  )
}
