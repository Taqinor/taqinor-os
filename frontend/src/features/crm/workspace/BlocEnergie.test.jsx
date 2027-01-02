// Nouveau fichier car : BlocEnergie est un composant neuf ; ses cas comparent ses champs à ceux des sections Énergie,
// sans monter la fiche.
// L5F-225 — la carte « Énergie » : les dix champs, toujours ouverts, avec « N sur 10 ».
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { initState } from './draftCore'
import BlocEnergie from './BlocEnergie'
import SectionEnergie, { SectionEquipements } from './sections/SectionEnergie'

afterEach(cleanup)

const DIX = [
  'lf-facture-hiver', 'lf-facture-ete', 'lf-raccordement', 'lf-batterie', 'lf-surface-toiture',
  'lf-equip-clim', 'lf-equip-chauffe-eau', 'lf-equip-piscine', 'lf-equip-ve', 'lf-occupation-jour',
]
const etat = (lead = {}) => initState({ lead: { id: 4, ...lead }, mode: 'edit' })
const rendre = (lead, props = {}) => {
  const setField = vi.fn()
  const vue = render(<BlocEnergie state={etat(lead)} setField={setField} errors={{}} {...props} />)
  return { setField, vue }
}
const idsDe = (racine) => [...racine.querySelectorAll('input:not([type="checkbox"]), select')]
  .map((e) => e.id).filter(Boolean)
const ligne = (champ) => screen.getByTestId(`energie-ch-${champ}`)

describe('L5F-225 — les dix champs', () => {
  it('lead vide : 10 sur 10 affichés, tous « + Ajouter », compte 0 sur 10', () => {
    const { vue } = rendre()
    expect(idsDe(vue.container)).toEqual(DIX)
    expect(screen.getAllByText('Ajouter')).toHaveLength(10)
    expect(screen.getByTestId('energie-compte')).toHaveTextContent('0 sur 10')
    expect(vue.container.textContent).not.toContain('✓')
  })

  it('le compte dit le vrai nombre : « Non » est rempli, « — » ne l’est pas', () => {
    rendre({
      facture_hiver: '1150.00', surface_toiture_m2: '90', batterie_souhaitee: 'avec',
      equip_clim: true, equip_chauffe_eau_electrique: true, equip_piscine: false, occupation_jour: 'present',
      facture_ete: null, raccordement: '', equip_voiture_electrique: null,
    })
    expect(screen.getByTestId('energie-compte')).toHaveTextContent('7 sur 10')
    expect(screen.getAllByText('Ajouter')).toHaveLength(3)
    expect(ligne('facture_hiver').textContent).toMatch(/1\s150\s*MAD \/ mois/)
    expect(ligne('surface_toiture_m2').textContent).toMatch(/90\s*m²/)
    expect(ligne('equip_piscine')).toHaveTextContent('Non')
    expect(ligne('equip_clim')).toHaveTextContent('Oui')
  })

  it('le champ est toujours là avec son id ; y entrer l’ouvre, le quitter le referme', () => {
    rendre()
    const champ = document.getElementById('lf-surface-toiture')
    expect(ligne('surface_toiture_m2').className).not.toContain('--ouvert')
    fireEvent.focus(champ)
    expect(ligne('surface_toiture_m2').className).toContain('--ouvert')
    fireEvent.blur(champ)
    expect(ligne('surface_toiture_m2').className).not.toContain('--ouvert')
  })

  it('saisir passe par les mêmes clés et les mêmes valeurs que les sections', () => {
    const { setField } = rendre()
    fireEvent.change(document.getElementById('lf-equip-piscine'), { target: { value: 'non' } })
    fireEvent.change(document.getElementById('lf-raccordement'), { target: { value: 'triphase' } })
    fireEvent.change(document.getElementById('lf-surface-toiture'), { target: { value: '60,5' } })
    expect(setField.mock.calls).toEqual([
      ['equip_piscine', false], ['raccordement', 'triphase'], ['surface_toiture_m2', '60.5'],
    ])
  })

  it('facture d’été : la saisir dit aussi « l’été est différent de l’hiver »', () => {
    const { setField } = rendre()
    const ete = document.getElementById('lf-facture-ete')
    fireEvent.focus(ete)
    fireEvent.change(ete, { target: { value: '420' } })
    expect(setField.mock.calls).toEqual([['ete_differente', true], ['facture_ete', '420']])
    expect(screen.getByRole('checkbox', { name: /été est différent/ })).toBeInTheDocument()
  })

  it('facture de deux mois : enregistrée au mois, et dit ce qui est enregistré', () => {
    const { setField } = rendre({ facture_hiver: '650.00' })
    const hiver = document.getElementById('lf-facture-hiver')
    fireEvent.focus(hiver)
    fireEvent.change(screen.getByLabelText('La facture couvre'), { target: { value: 'bimestrielle' } })
    fireEvent.change(hiver, { target: { value: '1300' } })
    expect(setField).toHaveBeenLastCalledWith('facture_hiver', '650.00')
    expect(ligne('facture_hiver')).toHaveTextContent('Enregistré au mois : 650.00 MAD/mois')
  })

  it('agricole : les dix ; commercial : les cinq qui le concernent, raccordement renvoyé à « Professionnel »', () => {
    const { vue } = rendre({ type_installation: 'agricole' })
    expect(idsDe(vue.container)).toEqual(DIX)
    cleanup()
    const pro = rendre({ type_installation: 'commercial', raccordement: 'triphase' }).vue
    expect(idsDe(pro.container)).toEqual(['lf-facture-hiver', 'lf-facture-ete', 'lf-batterie', 'lf-surface-toiture'])
    expect(screen.getByTestId('energie-compte')).toHaveTextContent('1 sur 5')
    expect(ligne('raccordement').querySelector('button')).toHaveTextContent('Triphasé')
  })

  it('erreur du serveur : dite sous le champ, qui reste ouvert', () => {
    rendre({}, { errors: { facture_hiver: 'Montant trop grand.' } })
    expect(ligne('facture_hiver')).toHaveTextContent('Montant trop grand.')
    expect(ligne('facture_hiver').className).toContain('--ouvert')
  })
})

describe('L5F-225 — les sections sans le bloc : aucun champ perdu, aucun id en double', () => {
  const COMPLET = {
    ete_differente: true, equip_piscine: true, equip_voiture_electrique: true,
    equip_clim: true, equip_chauffe_eau_electrique: true, raccordement: 'triphase',
  }
  const tous = (sansBloc, type) => {
    const state = etat({ ...COMPLET, type_installation: type })
    const vue = render(
      <>
        <SectionEnergie state={state} setField={() => {}} errors={{}} sansBloc={sansBloc} />
        <SectionEquipements state={state} setField={() => {}} errors={{}} sansBloc={sansBloc} />
        {sansBloc && <BlocEnergie state={state} setField={() => {}} errors={{}} />}
      </>,
    )
    const ids = [...vue.container.querySelectorAll('input, select')].map((e) => e.id).filter(Boolean)
    cleanup()
    return ids
  }

  it.each(['residentiel', 'agricole'])('%s', (type) => {
    const avant = tous(false, type)
    const apres = tous(true, type)
    expect(new Set(apres).size).toBe(apres.length)
    // Les champs repliés par le bloc (période de facture) n'apparaissent qu'à l'ouverture.
    const manquants = avant.filter((i) => !apres.includes(i))
    expect(manquants).toEqual(['lf-facture-periode'])
    expect(apres).toEqual(expect.arrayContaining(['lf-batterie', 'lf-surface-toiture']))
  })
})

describe('Essai 2, n° 10 — le compte et « Il manque » disent la même chose', () => {
  const pro = (champ) => ({
    server: {
      type_installation: 'industriel', facture_hiver: '900.00', facture_ete: '900.00', raccordement: 'inconnu',
      batterie_souhaitee: 'sans', surface_toiture_m2: '90',
      devis_auto: { pret: false, manquants: [champ.label], manquants_detail: [champ] },
    },
    draft: {},
  })

  it.each([
    ['un champ hors de la carte', { champ: 'jours_ouverture', label: 'Jours d’ouverture' }, '5 sur 5 · 1 à compléter ailleurs'],
    ['une case de la carte sans réponse utile', { champ: 'raccordement', label: 'Phase du site' }, '4 sur 5'],
  ])('%s : le compte n’est pas plein', (_, manque, compte) => {
    render(<BlocEnergie state={pro(manque)} setField={() => {}} />)
    expect(screen.getByTestId('lw-manque-devis')).toHaveTextContent(manque.label)
    expect(screen.getByTestId('energie-compte')).toHaveTextContent(compte)
  })

  // Essai 5 — « 0 sur 11 » au-dessus de dix lignes.
  it('le total est toujours le nombre de lignes de la carte', () => {
    const state = { server: { devis_auto: { pret: false, manquants: ['Ville'], manquants_detail: [{ champ: 'ville', label: 'Ville' }] } }, draft: {} }
    render(<BlocEnergie state={state} setField={() => {}} />)
    const lignes = document.querySelectorAll('[data-testid^="energie-ch-"]').length
    expect(lignes).toBe(10)
    expect(screen.getByTestId('energie-compte').textContent).toBe('0 sur 10 · 1 à compléter ailleurs')
  })
})
