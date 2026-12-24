import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   ACAL208 — L'ONGLET PENTE PROPOSE LES MESURES DE LA VISITE, JAMAIS D'OFFICE.
   ----------------------------------------------------------------------------
   Une visite validée et reprise porte `pente_deg` et `orientation`
   (`calepinage_releve_visite.json`, échantillon committé lu par
   `exempleContrat`). L'onglet les AFFICHE, avec un bouton « Utiliser » qui remplit la saisie du
   pan choisi ; l'écriture passe par la primitive de section (`layout/section/`) et dit la
   provenance : `pitchSource.provenance = 'visite'`, `facingAzimuthSource = 'visite'`.
   Règle D7 : aucune conversion automatique — sans clic, rien n'est posé ni écrit.
   ========================================================================== */

const layout = vi.fn()
const releveVisite = vi.fn()
const enregistrerSectionLayout = vi.fn()
vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      layout: (...a) => layout(...a),
      releveVisite: (...a) => releveVisite(...a),
      enregistrerSectionLayout: (...a) => enregistrerSectionLayout(...a),
    },
  },
}))

const { default: SaisiePente } = await import('./SaisiePente')
const { penteDepuisPourcentage, penteDepuisCotes } = await import('./SaisiePente.helpers')
const { penteDepuisAide } = await import('@roofpro/penteAide')
const { mesuresDeVisite } = await import('./SaisiePente.helpers')

const VISITE = exempleContrat('calepinage', 'calepinage_releve_visite')
const mesure = (code) => VISITE.mesures.find((m) => m.code === code)

const PAN_A = { id: 'zA', label: 'Pan A', pitchDeg: 22 }
const PAN_B = { id: 'zB', label: 'Pan B', pitchDeg: 15 }

const rendre = () => render(
  <MemoryRouter><SaisiePente calepinageId={7} /></MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  layout.mockResolvedValue({ data: {
    roof_layout: { zones: [PAN_A, PAN_B], activeAreaId: 'zB' },
    empreinte_document: 'jeton-1',
  } })
  releveVisite.mockResolvedValue({ data: VISITE })
  enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'jeton-2' } })
})
afterEach(() => { cleanup() })

describe('ACAL208 — la mesure de la visite est proposée, posée au pan choisi sur clic', () => {
  it('propose la mesure de la visite et la pose au pan choisi sur clic', async () => {
    rendre()
    expect(await screen.findByTestId('cal-pente-visite-mesure'))
      .toHaveTextContent(`Mesure de la visite : ${mesure('pente_deg').valeur}°`)
    // L'orientation (choix « sud » du contrat) : azimut boussole et précision de secteur.
    expect(screen.getByTestId('cal-pente-visite-orientation-mesure'))
      .toHaveTextContent('Orientation de la visite : sud, 180° boussole, précision 22,5°')

    // Le pan choisi (défaut : le pan actif zB), puis « Utiliser ».
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zB'))
    fireEvent.click(screen.getByTestId('cal-pente-visite-utiliser'))
    expect(screen.getByLabelText(/Pente \(°\)/)).toHaveValue(String(mesure('pente_deg').valeur))
    fireEvent.click(screen.getByTestId('cal-pente-visite-orientation-utiliser'))
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))

    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout).toHaveBeenCalledWith(7, {
      cle: 'zones',
      zone_id: 'zB',
      champs: {
        pitchDeg: mesure('pente_deg').valeur,
        pitchSource: { mode: 'degres', degres: mesure('pente_deg').valeur, provenance: 'visite' },
        facingAzimuthDeg: 180,
        facingAzimuthSource: 'visite',
        facingAzimuthPrecisionDeg: 22.5,
      },
      base_empreinte: 'jeton-1',
    })
  })

  it('n’applique rien sans clic', async () => {
    rendre()
    await screen.findByTestId('cal-pente-visite-mesure')
    // La saisie reste celle du pan (15°), pas la mesure de la visite ; rien n'est écrit.
    await waitFor(() => expect(screen.getByLabelText(/Pente \(°\)/)).toHaveValue(String(PAN_B.pitchDeg)))
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const { champs } = enregistrerSectionLayout.mock.calls[0][1]
    // Pas d'orientation de la visite, pas de provenance « visite » : l'utilisateur n'a rien retenu.
    expect(champs.facingAzimuthSource).toBeUndefined()
    expect(champs.pitchSource.provenance).toBeUndefined()
  })

  // Lot 22 (reprise 74ec38028) — un `type="number"` laissait un Chrome en anglais avaler la virgule (« 22,5 » → 225).
  it('« 22,5 » tapé à la française part en 22,5°, tel qu’affiché', async () => {
    rendre()
    await screen.findByTestId('cal-pente-visite-mesure')
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zB'))
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '22,5' } })
    expect(screen.getByLabelText(/Pente \(°\)/)).toHaveValue('22,5')
    // ACAL1823 — le champ actif lit le fond de champ du langage (--cal-surface, suit le thème), jamais un noir translucide.
    expect(screen.getByLabelText(/Pente \(°\)/).classList).toContain('bg-[var(--cal-surface)]')
    expect(screen.getByLabelText(/Pente \(°\)/).className).not.toMatch(/bg-(black|white)\//)
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].champs.pitchDeg).toBe(22.5)
  })

  it('une saisie manuelle après « Utiliser » retire la provenance visite', async () => {
    rendre()
    await screen.findByTestId('cal-pente-visite-mesure')
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zB'))
    fireEvent.click(screen.getByTestId('cal-pente-visite-utiliser'))
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '31' } })
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const { champs } = enregistrerSectionLayout.mock.calls[0][1]
    expect(champs.pitchDeg).toBe(31)
    expect(champs.pitchSource.provenance).toBeUndefined()
  })

  it('sans visite reprise, aucune proposition n’est affichée', async () => {
    releveVisite.mockResolvedValue({ data: exempleContrat(
      'calepinage', 'calepinage_releve_visite', 'exemple_vide') })
    rendre()
    await screen.findByTestId('cal-pente')
    await waitFor(() => expect(releveVisite).toHaveBeenCalled())
    expect(screen.queryByTestId('cal-pente-visite')).toBeNull()
    expect(screen.queryByTestId('cal-pente-visite-orientation')).toBeNull()
  })
})

describe('ACAL208 — la rose des vents de la visite', () => {
  it('sud-ouest = 225° boussole, précision de 22,5°', () => {
    const etat = { mesures: [
      { code: 'pente_deg', valeur: 28 }, { code: 'orientation', valeur: 'sud_ouest' }] }
    expect(mesuresDeVisite(etat)).toEqual({
      penteDeg: 28,
      orientation: { libelle: 'sud-ouest', azimutDeg: 225, precisionDeg: 22.5 },
    })
  })

  it('un choix hors rose (« autre ») ne fabrique aucun azimut', () => {
    expect(mesuresDeVisite({ mesures: [{ code: 'orientation', valeur: 'autre' }] }).orientation)
      .toBeNull()
  })
})

describe('Lot 2 critique #32 — lecture seule et verrou', () => {
  it('lecture seule : « Enregistrer la pente » désactivé, la raison dite', async () => {
    render(<MemoryRouter><SaisiePente calepinageId={7} lectureSeule /></MemoryRouter>)
    expect(await screen.findByTestId('cal-pente-lecture-seule')).toBeInTheDocument()
    expect(screen.getByTestId('cal-pente-enregistrer')).toBeDisabled()
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('FERMETURE — la raison est celle de l’atelier (variante), pas la phrase générique', async () => {
    render(<MemoryRouter><SaisiePente calepinageId={7} lectureSeule fermeture={{ etat: 'variante', raison: 'Vous êtes sur une variante du calepinage.' }} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-pente-lecture-seule')).toHaveTextContent('Vous êtes sur une variante du calepinage. Ouvrez le calepinage principal pour modifier.')
  })

  it('verrou 409 : le motif serveur, jamais « a changé ailleurs »', async () => {
    enregistrerSectionLayout.mockRejectedValue({ response: { status: 409, data: {
      roof_layout: ['Devis accepté : révisez-le'] } } })
    rendre()
    await screen.findByTestId('cal-pente-visite-mesure')
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zB'))
    fireEvent.click(screen.getByTestId('cal-pente-visite-utiliser'))
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(screen.getByTestId('cal-pente-message'))
      .toHaveTextContent('Devis accepté : révisez-le'))
    expect(screen.getByTestId('cal-pente-message')).not.toHaveTextContent('a changé ailleurs')
  })
})

describe('ACAL416 — la carte et l’onglet Pente convertissent pareil', () => {
  it('pourcentage et cotes : mêmes degrés que SaisiePente.helpers', () => {
    expect(penteDepuisAide({ pourcentage: '50' }, 'pourcentage').degres).toBeCloseTo(penteDepuisPourcentage(50), 10)
    expect(penteDepuisAide({ porteeM: '5', hauteurFaitageM: '2' }, 'cotes').degres).toBeCloseTo(penteDepuisCotes(5, 2), 10)
  })

  it('portée nulle : l’un et l’autre refusent (jamais 0°)', () => {
    expect(penteDepuisCotes(0, 2)).toBeNull()
    expect(penteDepuisAide({ porteeM: '0', hauteurFaitageM: '2' }, 'cotes').erreur).toContain('portée')
  })
})

// Maquette Main (22/11) — « Modifier la pente » de l'étape Toit ouvre CE formulaire sur le pan ACTIF de
// l'atelier ; une pente enregistrée le dit à la carte, qui relit son document.
describe('étape Toit — ouvert depuis la carte « Pente et orientation »', () => {
  it('`zoneInitiale` choisit le pan ; `onEnregistre` suit l’écriture réussie', async () => {
    const onEnregistre = vi.fn()
    render(<MemoryRouter><SaisiePente calepinageId={7} zoneInitiale="zA" onEnregistre={onEnregistre} /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zA'))
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '27' } })
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(onEnregistre).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1]).toMatchObject({ cle: 'zones', zone_id: 'zA', champs: { pitchDeg: 27 } })
    expect(screen.getByTestId('cal-pente-message')).toHaveTextContent('Pente enregistrée sur le pan « Pan A ».')
  })
})

// ACAL1341 — un pan « Toit plat » n'a pas de pente : ni « Enregistrer la pente » ni « Confirmer » n'y écrivent 22°.
describe('ACAL1341 — pan plat : aucune pente écrite', () => {
  const PLAT = { id: 'zP', label: 'Terrasse', roofType: 'flat', pitchDeg: 22 }

  it('l’onglet Pente ne s’offre pas pour un pan plat', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT], activeAreaId: 'zP' }, empreinte_document: 'jeton-1' } })
    rendre()
    expect(await screen.findByTestId('cal-pente-plat')).toHaveTextContent('Toit plat')
    expect(screen.queryByTestId('cal-pente-enregistrer')).toBeNull()
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('« Confirmer » sur un pan plat : pitchDeg 0, jamais la pente de départ', async () => {
    const { enregistrerPentePan } = await import('./atelier/coque/etapes/EtapeToit.helpers')
    const doc = { empreinte: 'jeton-1', appliquerSection: vi.fn(), recharger: vi.fn() }
    const rendu = await enregistrerPentePan({ calepinageId: 7, doc, zone: PLAT, zones: [PLAT],
      champs: { pitchDeg: 22, pitchSource: { mode: 'degres', degres: 22 } } })
    expect(rendu.ok).toBe(true)
    expect(enregistrerSectionLayout.mock.calls[0][1].champs).toEqual({ pitchDeg: 0 })
    expect(doc.appliquerSection.mock.calls[0][1][0]).toMatchObject({ roofType: 'flat', pitchDeg: 0 })
  })
})

// Lot 50 (rejeu 18) — une pente hors des bornes du moteur (de 0 à 60°, en degrés comme en %)
// est refusée EN CLAIR à l'enregistrement : le pan et le champ nommés, rien n'est envoyé.
// Mutant : retirer le contrôle `refusPenteHorsBornes` d'`enregistrer` ⇒ 200° part au serveur, rouge.
describe('Lot 50 — pente hors bornes refusée en clair', () => {
  it('200° : le pan et le champ nommés, aucun envoi', async () => {
    render(<MemoryRouter><SaisiePente calepinageId={7} zoneInitiale="zA" /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zA'))
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '200' } })
    expect(screen.getByLabelText(/Pente \(°\)/)).toHaveValue('200') // jamais rabattu à la frappe
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    const alerte = await screen.findByTestId('cal-pente-refus')
    expect(alerte).toHaveAttribute('role', 'alert')
    expect(alerte).toHaveTextContent('sur le pan « Pan A » (champ « Pente (°) ») : vérifiez l’unité, degrés ou %')
    expect(alerte).toHaveTextContent('Pente de 200°')
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('-5 % : refusé dans le champ « Pente (%) », aucun envoi', async () => {
    render(<MemoryRouter><SaisiePente calepinageId={7} zoneInitiale="zA" /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zA'))
    fireEvent.click(screen.getByTestId('cal-pente-mode-pourcentage'))
    fireEvent.change(screen.getByLabelText(/Pente \(%\)/), { target: { value: '-5' } })
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    expect(await screen.findByTestId('cal-pente-refus'))
      .toHaveTextContent('La pente du pan « Pan A » (champ « Pente (%) ») ne peut pas être négative : -5 % n’est pas possible.')
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('60° reste enregistrable', async () => {
    render(<MemoryRouter><SaisiePente calepinageId={7} zoneInitiale="zA" /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('cal-pente-pan')).toHaveValue('zA'))
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '60' } })
    fireEvent.click(screen.getByTestId('cal-pente-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('cal-pente-refus')).toBeNull()
  })
})

// Lot 50 (rejeu 19) — sur un TOIT PLAT il n'y a aucun « Enregistrer » : une pente hors bornes tapée s'y
// affichait « 200.0° PENTE RETENUE · 36.4 % » (tan 200°). Une pente refusée n'est JAMAIS dite retenue :
// dès que la saisie se lit, la phrase de refus (`refusPenteHorsBornes`, la même qu'à l'enregistrement) prend
// sa place, sans pourcentage ; la frappe reste telle quelle. Mutant : afficher `retenue` sans ce contrôle ⇒ rouge.
describe('Lot 50 — rejeu 19 : pente hors bornes jamais affichée « retenue »', () => {
  const PLAT = { id: 'zP', label: 'Terrasse', roofType: 'flat', pitchDeg: 0 }
  const surToitPlat = async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT], activeAreaId: 'zP' }, empreinte_document: 'jeton-1' } })
    rendre()
    await screen.findByTestId('cal-pente-plat')
  }

  it('toit plat, 200° : refus en clair, ni « retenue » ni 36,4 %', async () => {
    await surToitPlat()
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '200' } })
    expect(screen.getByLabelText(/Pente \(°\)/)).toHaveValue('200') // jamais rabattu
    expect(screen.queryByText(/Pente retenue/i)).toBeNull()
    expect(screen.queryByTestId('cal-pente-valeur')).toBeNull()
    expect(screen.queryByTestId('cal-pente-equivalent')).toBeNull()
    expect(screen.getByTestId('cal-pente').textContent).not.toMatch(/36[.,]4/)
    const alerte = screen.getByTestId('cal-pente-refus')
    expect(alerte).toHaveAttribute('role', 'alert')
    expect(alerte).toHaveTextContent('Pente de 200° sur le pan « Terrasse » (champ « Pente (°) ») : vérifiez l’unité, degrés ou %. Une toiture va de 0 à 60°.')
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('toit plat, -5 % : refus en clair, aucune conversion affichée', async () => {
    await surToitPlat()
    fireEvent.click(screen.getByTestId('cal-pente-mode-pourcentage'))
    fireEvent.change(screen.getByLabelText(/Pente \(%\)/), { target: { value: '-5' } })
    expect(screen.queryByText(/Pente retenue/i)).toBeNull()
    expect(screen.getByTestId('cal-pente-refus'))
      .toHaveTextContent('La pente du pan « Terrasse » (champ « Pente (%) ») ne peut pas être négative : -5 % n’est pas possible.')
  })

  it('toit plat, 60° : retenue normale, sans refus', async () => {
    await surToitPlat()
    fireEvent.change(screen.getByLabelText(/Pente \(°\)/), { target: { value: '60' } })
    expect(screen.getByTestId('cal-pente-valeur')).toHaveTextContent('60.0 °')
    expect(screen.getByTestId('cal-pente-valeur')).toHaveTextContent(/Pente retenue/i)
    expect(screen.getByTestId('cal-pente-equivalent')).toHaveTextContent('%')
    expect(screen.queryByTestId('cal-pente-refus')).toBeNull()
  })
})

describe('R26-9 — le pan NOMMÉ par un refus de simulation : où se règle son angle', () => {
  it('surface de pose → son onglet, son id et le champ de l’angle ; pan de toit → son id ; nom inconnu → rien', async () => {
    const { destinationDuPanNomme } = await import('./SaisiePente.helpers')
    const doc = {
      zones: [{ id: 'z1', label: 'Toit sud' }, { id: 'z2' }, { label: 'sans id' }],
      poseSurfaces: [{ id: 'TERRAIN', kind: 'sol', label: 'Champ au sol 1' }, { id: 'OMB', kind: 'ombriere', label: 'Ombrière 1' }],
    }
    expect(destinationDuPanNomme(doc, 'Champ au sol 1', 'orientation')).toEqual({ onglet: 'terrain', surface: 'TERRAIN', champ: 'cal-terrain-rowAzimuthDeg' })
    expect(destinationDuPanNomme(doc, 'Champ au sol 1', 'inclinaison')).toEqual({ onglet: 'terrain', surface: 'TERRAIN', champ: 'cal-terrain-tiltDeg' })
    expect(destinationDuPanNomme(doc, 'Ombrière 1', 'orientation')).toEqual({ onglet: 'ombriere', surface: 'OMB', champ: 'cal-ombriere-flowAzimuthDeg' })
    expect(destinationDuPanNomme(doc, 'Toit sud', 'orientation')).toEqual({ pan: 'z1' })
    expect(destinationDuPanNomme(doc, 'z2', 'orientation')).toEqual({ pan: 'z2' })
    expect(destinationDuPanNomme(doc, 'Inconnu', 'orientation')).toBeNull()
    expect(destinationDuPanNomme(null, 'Champ au sol 1', 'orientation')).toBeNull()
  })
})

describe('Pente d’un pan — réponse perdue (délai dépassé)', () => {
  const PAN = PAN_A
  it('réponse perdue et conception changée ailleurs : la pente est dite enregistrée, l’ancien jeton gardé, aucun autre pan écrit', async () => {
    const { enregistrerPentePan } = await import('./atelier/coque/etapes/EtapeToit.helpers')
    const A = { ...PAN, vertices: [[0, 0], [1, 0], [1, 1]] }
    const B = { ...PAN, id: 'zB', label: 'Pan 2', vertices: [[1, 0], [1, 1], [2, 0]] }
    const champs = { pitchDeg: 22, pitchSource: { mode: 'degres', degres: 22 } }
    enregistrerSectionLayout.mockRejectedValue({ code: 'ECONNABORTED' })
    layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ ...A, ...champs }, { ...B, pitchDeg: 35 }] }, empreinte_document: 'jeton-collegue' } })
    const doc = { empreinte: 'jeton-1', document: { zones: [A, B] }, appliquerSection: vi.fn(), recharger: vi.fn() }
    const rendu = await enregistrerPentePan({ calepinageId: 7, doc, zone: A, zones: [A, B], champs })
    expect(rendu.ok).toBe(true)
    expect(rendu.message).toMatch(/Pente enregistrée sur le pan « Pan A »\..*rechargez la page/i)
    expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1)
    expect(doc.appliquerSection).toHaveBeenCalledWith('zones', [{ ...A, ...champs }, B], null)
  })

  it('réponse perdue et relecture qui ne confirme pas : la pente est dite non confirmée, jamais un échec affirmé', async () => {
    const { enregistrerPentePan } = await import('./atelier/coque/etapes/EtapeToit.helpers')
    enregistrerSectionLayout.mockRejectedValue({ code: 'ECONNABORTED' })
    layout.mockRejectedValue({ response: { status: 503 } })
    const doc = { empreinte: 'jeton-1', document: { zones: [PAN] }, appliquerSection: vi.fn(), recharger: vi.fn() }
    const rendu = await enregistrerPentePan({ calepinageId: 7, doc, zone: PAN, zones: [PAN], champs: { pitchDeg: 22 } })
    expect(rendu).toEqual({ ok: false, message: expect.stringMatching(/l’enregistrement n’est pas confirmé/) })
  })
})
