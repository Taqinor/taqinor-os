// Lot 25 (D6, R86 1944_c_apres_pose) — l'en-tête dit « 1 onduleur 5 kW » (résultat servi) ; la carte de l'étape Électrique ne dit
// plus « Onduleur à désigner » sans rien d'autre : elle dit que le calcul compte cet onduleur et qu'aucun modèle n'est désigné.
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: {} } }))

import { sousTitrePose } from '../atelier/coque/projet'
import { CarteOnduleur } from './EtapeElectrique'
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
