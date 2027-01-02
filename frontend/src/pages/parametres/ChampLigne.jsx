/* Champ d'une ligne de liste enregistré quand on le quitte : rien ne part sans
   changement, la ligne est relue avant d'écrire (un collègue a pu passer), un
   refus se lit sous le champ et la saisie reste. */
import { useId, useRef, useState } from 'react'
import { Input } from '../../ui'
import useDirtyGuard from '../../ui/useDirtyGuard'
import { champsChanges, useEcritureSure } from './ecrituresConcurrentes'
import { phraseNonEnregistre } from './enregistrement'
import { erreursDeReponse } from './valeursAvant'

export function RefusSousChamp({ id, champ, phrase }) {
  if (!phrase) return null
  return <p id={id} role="alert" data-testid={`erreur-${champ}`} className="text-xs text-destructive">{phrase}</p>
}

const nonVide = (texte) => (texte.trim() ? texte : undefined)

/** `ligne` : la ligne telle que lue ; `relire()` : la même, relue ;
    `ecrire(changes)` : l'écriture ; `valeurDe(texte)` : la valeur envoyée,
    `undefined` = saisie impossible, dite par
    `regle`. */
export default function ChampLigne({
  ligne, champ, nom, relire, ecrire, valeurDe = nonVide, regle = 'Ce champ ne peut pas rester vide.', classeBoite, ...props
}) {
  const verifier = useEcritureSure()
  const [brouillon, setBrouillon] = useState(null) // { texte, lu }
  const [refus, setRefus] = useState('')
  const enCours = useRef(false)
  const suivant = useRef(null) // saisie quittée pendant qu'une écriture partait
  const idErreur = useId()
  useDirtyGuard(brouillon !== null
    && Object.keys(champsChanges(brouillon.lu, { [champ]: brouillon.texte }, [champ])).length > 0)

  const taper = (texte) => {
    setRefus('')
    setBrouillon((b) => ({ texte, lu: b?.lu ?? ligne }))
  }

  const quitter = async (texte, lu = brouillon?.lu ?? ligne) => {
    if (props.disabled) return
    if (enCours.current) { suivant.current = texte; return }
    setBrouillon({ texte, lu })
    const valeur = valeurDe(texte)
    if (valeur === undefined) {
      if (texte !== String(lu?.[champ] ?? '')) setRefus(regle)
      return
    }
    enCours.current = true
    let ecrit // ce que le serveur tient désormais, pour la saisie suivante
    try {
      const changes = await verifier({
        lire: relire, lu, saisi: { [champ]: valeur }, champs: [champ], noms: { [champ]: nom },
      })
      if (!changes) return
      if (champ in changes) await ecrire(changes)
      setRefus('')
      ecrit = { ...lu, ...changes }
      setBrouillon((b) => (!b || b.texte === texte ? null : { ...b, lu: ecrit }))
    } catch (e) {
      setRefus(erreursDeReponse(e)[champ] ?? phraseNonEnregistre(e))
    } finally {
      enCours.current = false
      const attente = suivant.current
      suivant.current = null
      if (ecrit && attente !== null && attente !== texte) quitter(attente, ecrit)
    }
  }

  return (
    <div className={['flex flex-col gap-1', classeBoite].filter(Boolean).join(' ')}>
      <Input aria-label={props.id ? undefined : nom} {...props} value={brouillon?.texte ?? ligne?.[champ] ?? ''}
        aria-invalid={refus ? true : undefined}
        aria-describedby={refus ? idErreur : undefined}
        onChange={(e) => taper(e.target.value)}
        onBlur={(e) => quitter(e.target.value)} />
      <RefusSousChamp id={idErreur} champ={champ} phrase={refus} />
    </div>
  )
}
