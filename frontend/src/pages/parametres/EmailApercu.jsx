// Aperçu d'un e-mail client rempli avec des valeurs d'exemple. Le serveur le
// rend avec le même moteur que l'envoi, à partir du texte affiché à l'écran,
// même pas encore enregistré.
import { useEffect, useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Button, Segmented } from '../../ui'
import frenchError from '../../lib/frenchError'

const LANGUES = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'Anglais' },
  { value: 'ar', label: 'Arabe' },
]
const CHAMPS = ['sujet', 'corps', 'sujet_en', 'corps_en', 'sujet_ar', 'corps_ar']
const ATTENTE_SAISIE_MS = 300

const texteSaisi = (modele, langue) => ({
  cle: modele.cle, langue,
  ...Object.fromEntries(CHAMPS.map(champ => [champ, modele[champ] ?? ''])),
})

// Rend `{ rendu }` ou `{ erreur }` pour la saisie courante, jamais un mélange.
function useApercu(modele, langue, ouvert) {
  const [etat, setEtat] = useState({})
  const demande = JSON.stringify(texteSaisi(modele, langue))
  useEffect(() => {
    if (!ouvert) return undefined
    let actif = true
    const minuterie = setTimeout(() => {
      parametresApi.apercuEmail(JSON.parse(demande))
        .then(res => { if (actif) setEtat({ rendu: res.data }) })
        .catch(e => { if (actif) setEtat({ erreur: frenchError(e, 'Aperçu impossible pour le moment.') }) })
    }, ATTENTE_SAISIE_MS)
    return () => { actif = false; clearTimeout(minuterie) }
  }, [demande, ouvert])
  return etat
}

function TexteRendu({ rendu, langue }) {
  const dir = langue === 'ar' && !rendu.repli_francais ? 'rtl' : 'ltr'
  return (
    <>
      <p dir={dir} className="text-sm font-semibold">{rendu.sujet}</p>
      <p dir={dir} className="mt-1 whitespace-pre-wrap text-[12.5px]">{rendu.corps}</p>
      {rendu.repli_francais && (
        <p className="mt-2 text-[11.5px] text-muted-foreground">
          La traduction n'est pas complète : là où elle manque, le client reçoit le texte français.
        </p>
      )}
      {rendu.remplaces?.length > 0 && (
        <p className="mt-2 text-[11.5px] text-warning">
          {rendu.remplaces.length === 2
            ? "Le sujet et le texte ne seront pas utilisés."
            : `Le ${rendu.remplaces[0] === 'sujet' ? 'sujet' : 'texte'} ne sera pas utilisé.`}
          {' '}Cet e-mail part avec le document joint et sans lien. Si un champ est vide ou contient {'{lien}'},
          l'application envoie son texte standard à la place.
        </p>
      )}
    </>
  )
}

export default function EmailApercu({ modele }) {
  const [ouvert, setOuvert] = useState(false)
  const [langue, setLangue] = useState('fr')
  const { rendu, erreur } = useApercu(modele, langue, ouvert)
  const zone = useId()

  return (
    <div className="mt-1.5">
      <Button type="button" size="sm" variant="outline" aria-expanded={ouvert} aria-controls={zone}
              onClick={() => setOuvert(o => !o)}>
        {ouvert
          ? <><EyeOff className="size-3.5" aria-hidden="true" /> Fermer l'aperçu</>
          : <><Eye className="size-3.5" aria-hidden="true" /> Voir l'aperçu</>}
      </Button>
      <div id={zone} hidden={!ouvert}>
        {ouvert && (
          <div className="mt-2 rounded-md border border-dashed border-border bg-muted/40 p-3">
            <Segmented size="sm" aria-label="Langue de l'aperçu" options={LANGUES}
                       value={langue} onChange={setLangue} />
            <p className="my-2 text-[11.5px] text-muted-foreground">
              Voici ce que le client recevra une fois ce texte enregistré. Le nom, la référence
              et les liens sont des exemples.
            </p>
            <div aria-live="polite">
              {erreur && <p role="alert" className="text-[12.5px] text-destructive">{erreur}</p>}
              {rendu && <TexteRendu rendu={rendu} langue={langue} />}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
