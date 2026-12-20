// Lot 25 (D6, R86 1944_c_apres_pose) — l'en-tête dit « 1 onduleur 5 kW » (résultat servi) ; la carte de l'étape Électrique ne dit
// plus « Onduleur à désigner » sans rien d'autre : elle dit que le calcul compte cet onduleur et qu'aucun modèle n'est désigné.
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: {} } }))

import { sousTitrePose } from '../atelier/coque/projet'
import { CarteOnduleur } from './EtapeElectrique'
import CarteBatterie from './CarteBatterie'
import { ligneCalculSansModele } from './entreeElectrique'

const RESULTAT = {
  pose: { total_modules: 12, kwc: 6.96 },
  electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] },
}

describe('CarteOnduleur sans modèle désigné', () => {
  it('nomme l’onduleur que l’en-tête compte, avec les mêmes chiffres', () => {
    expect(sousTitrePose(RESULTAT)).toMatch(/1 onduleur 5 kW/)
    render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] } }} configs={{ configurations: [] }}
      resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    expect(screen.getByText('Onduleur à désigner')).toBeTruthy()
    expect(screen.getByText(/Le calcul compte 1 onduleur 5 kW ; aucun modèle n’est encore désigné ici\./)).toBeTruthy()
  })

  it('ne dit rien quand le résultat ne sert aucun onduleur', () => {
    expect(ligneCalculSansModele({ electrique: { onduleurs: [] } })).toBeNull()
    expect(ligneCalculSansModele(null)).toBeNull()
  })

  it('ne remplace pas le nom d’un modèle désigné', () => {
    render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: 'Huawei SUN2000-5KTL', produit_id: 7 } }, candidats: { onduleurs: [] } }}
      configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    expect(screen.getByText('Huawei SUN2000-5KTL')).toBeTruthy()
    expect(screen.queryByText(/aucun modèle n’est encore désigné/)).toBeNull()
  })

  const rendreSansModele = (resultat) => render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] } }}
    configs={{ configurations: [] }} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)

  it('modèle jamais désigné (aucune référence servie) : la phrase d’origine, sans nom de modèle', () => {
    rendreSansModele({ electrique: { onduleurs: [{ nombre: 1, taille_kw: 5, reference: '' }] } })
    expect(screen.getByText('Le calcul compte 1 onduleur 5 kW ; aucun modèle n’est encore désigné ici.')).toBeTruthy()
  })

  it('modèle employé par le calcul mais plus retrouvé : la phrase nomme la référence servie et ne dit plus « aucun modèle »', () => {
    rendreSansModele({ electrique: { onduleurs: [{ nombre: 1, taille_kw: 5, reference: 'Huawei SUN2000-5KTL' }] } })
    expect(screen.getByText('Le calcul compte 1 onduleur 5 kW (« Huawei SUN2000-5KTL ») ; ce modèle n’est plus désigné ici : choisissez-le ou recalculez.')).toBeTruthy()
    expect(screen.queryByText(/aucun modèle/)).toBeNull()
  })

  it('plusieurs onduleurs : mêmes chiffres que l’en-tête, chaque référence nommée une fois, accord au pluriel', () => {
    const resultat = { pose: { total_modules: 20, kwc: 11 }, electrique: { onduleurs: [
      { nombre: 2, taille_kw: 5, reference: 'Huawei SUN2000-5KTL' },
      { nombre: 1, taille_kw: 8, reference: 'Huawei SUN2000-8KTL' },
      { nombre: 1, taille_kw: 8, reference: 'Huawei SUN2000-8KTL' },
    ] } }
    expect(sousTitrePose(resultat)).toMatch(/2 onduleurs 5 kW \+ 1 onduleur 8 kW \+ 1 onduleur 8 kW/)
    rendreSansModele(resultat)
    expect(screen.getByText('Le calcul compte 2 onduleurs 5 kW + 1 onduleur 8 kW + 1 onduleur 8 kW (« Huawei SUN2000-5KTL », « Huawei SUN2000-8KTL ») ; ces modèles ne sont plus désignés ici : choisissez-les ou recalculez.')).toBeTruthy()
    expect(screen.queryByText(/aucun modèle/)).toBeNull()
  })
})

/* Lot 51 (point 2) — à 820 px le nom de l'onduleur était COUPÉ (256 px de texte pour 248 px de place, sans bulle). La feuille de
   l'étape est chargée dans le DOM de test et lue par getComputedStyle : jsdom ne mesure aucune largeur, ce test prouve que la
   règle qui s'applique au nom autorise le retour à la ligne (pas de points de suspension, pas de ligne unique, pas de masquage),
   pas que le nom tient à l'écran — le rendu à 820 px reste à voir sur l'appareil. */
describe('nom du matériel de la carte : lisible en entier', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
  })
  afterEach(() => style.remove())

  const NOM_LONG = 'Huawei SUN2000-10KTL-M1 onduleur triphasé hybride 10 kW'

  it.each([
    ['onduleur', () => render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: NOM_LONG, produit_id: 7 } }, candidats: { onduleurs: [] } }}
      configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)],
    ['batterie', () => render(<CarteBatterie id={1} lectureSeule={false} onApplique={() => {}}
      entree={{ materiel: { onduleur: { hybride: true } }, entree: { batterie: { produit: 3, packs: 1 } }, candidats: { batteries: [{ id: 3, libelle: NOM_LONG }] } }} />)],
  ])('%s : le nom passe à la ligne, il n’est ni coupé ni masqué', (_role, rendre) => {
    rendre()
    const nom = document.querySelector('.cel-choix-nom')
    expect(nom.textContent).toBe(NOM_LONG)
    const c = getComputedStyle(nom)
    expect(c.whiteSpace).toBe('normal')
    expect(c.textOverflow).not.toBe('ellipsis')
    expect(c.overflow).not.toBe('hidden')
    expect(c.overflowWrap).toBe('anywhere')
    // Le bloc rétrécit dans la rangée (le chevron garde sa place) : `min-width: 0` sur le nom et sur son conteneur.
    expect(getComputedStyle(nom).minWidth).toBe('0px')
    expect(getComputedStyle(nom.parentElement).minWidth).toBe('0px')
  })
})
