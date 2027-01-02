import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import viserChamp from './viserChamp'
import { ErreursChamps, ValeursAvant } from './valeursAvant'
import { BoutonEnregistrer } from './SectionEnregistrement'

/** Enveloppe les champs : chaque `Field` (par son `champ`, ou le `name` de son
    contrôle) y trouve sa valeur d'avant et son refus. */
export function ChampsReglage({ formulaire, children }) {
  const avant = Object.fromEntries(formulaire.changements.map(c => [c.cle, c.avant]))
  return (
    <ErreursChamps.Provider value={formulaire.erreurs}>
      <ValeursAvant.Provider value={avant}>{children}</ValeursAvant.Provider>
    </ErreursChamps.Provider>
  )
}

/** La barre d'un `useFormulaireReglage` : absente tant que rien n'a changé. */
export function BarreReglage({ formulaire, save, ...props }) {
  const { enCours, resultat, modifie, changements, annuler } = formulaire
  return (
    <BoutonEnregistrer save={save} saving={enCours} resultat={resultat} modifie={modifie}
      changements={changements} onAnnuler={annuler} {...props} />
  )
}

/** Le formulaire entier d'une page de réglages : champs inertes sans le droit
    d'écrire, puis la barre. */
export function FormulairePage({ formulaire, save, peutModifier, desactive, children }) {
  // « Ouvrir le réglage » depuis la recherche : l'adresse nomme le champ.
  const { hash } = useLocation()
  useEffect(() => (/^#[\w-]+$/.test(hash) ? viserChamp(hash) : undefined), [hash])
  return (
    <form noValidate className="flex flex-col gap-4"
      onSubmit={(e) => { e.preventDefault(); save() }}>
      <fieldset disabled={!peutModifier} className="contents">
        <ChampsReglage formulaire={formulaire}>{children}</ChampsReglage>
      </fieldset>
      <BarreReglage formulaire={formulaire} save={save}
        lectureSeule={!peutModifier} desactive={desactive} />
    </form>
  )
}
