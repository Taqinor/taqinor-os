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
})
