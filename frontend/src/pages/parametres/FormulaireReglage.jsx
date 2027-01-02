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
