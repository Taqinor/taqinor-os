import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { espions } from '../../test/fixtures/calepinageApiMock'
import { MESSAGE_ILLISIBLE } from './useDocumentCalepinage'

/* ENF15 — l'onglet « Horizon lointain » (CALX1) est MONTÉ : lecture du document,
   un profil incomplet n'est pas enregistrable, un document illisible le dit. */

vi.mock('../../api/calepinageApi', async () => (await import('../../test/fixtures/calepinageApiMock')).apiDocument({ horizon: true }))

const { default: HorizonPanel } = await import('./HorizonPanel')

const rendre = () => render(<MemoryRouter><HorizonPanel calepinageId={7} /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('HorizonPanel — onglet monté', () => {
  it('3 points relevés : listés, mais « Enregistrer » refusé (tour incomplet)', async () => {
    const points = [0, 120, 240].map((azimuthDeg) => ({ azimuthDeg, heightDeg: 10 }))
    espions.layout.mockResolvedValue({ data: { roof_layout: { pin: { lat: 33.5, lng: -7.6 }, horizonProfile: { source: 'saisie', points } } } })
    rendre()
    const liste = await screen.findByTestId('cal-horizon-points')
    await vi.waitFor(() => expect(liste.querySelectorAll('li')).toHaveLength(3))
    expect(screen.getByRole('button', { name: 'Enregistrer le profil' })).toBeDisabled()
    expect(screen.getByText(/au moins 8 directions \(3 relevée/)).toBeInTheDocument()
  })

  it('ajouter un point à la saisie le met dans la liste', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: {} } })
    rendre()
    await screen.findByTestId('cal-horizon')
    fireEvent.change(screen.getByTestId('cal-horizon-champ-azimut').querySelector('input'), { target: { value: '90' } })
    fireEvent.change(screen.getByTestId('cal-horizon-champ-hauteur').querySelector('input'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le point' }))
    expect(screen.getByTestId('cal-horizon-hauteur-max')).toHaveTextContent('12,0°')
  })

  it('latitude du contexte sans épingle : la course du soleil est tracée (ACAL251)', async () => {
    // Calepinage NEUF : aucun pin dans le document ; le détail sert le repère.
    espions.layout.mockResolvedValue({ data: { roof_layout: {} } })
    espions.get.mockResolvedValue({ data: { contexte_geographique: { pin: { lat: 33.6, lng: -7.6 } } } })
    rendre()
    await screen.findByTestId('cal-horizon')
    await vi.waitFor(() => expect(espions.get).toHaveBeenCalledWith(7))
    await vi.waitFor(() => expect(screen.queryByText(/Latitude du site inconnue/)).toBeNull())
  })

  it('ni épingle ni repère servi : latitude inconnue, dite (jamais devinée)', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: {} } })
    espions.get.mockResolvedValue({ data: { contexte_geographique: { pin: null } } })
    rendre()
    await vi.waitFor(() => expect(espions.get).toHaveBeenCalled())
    expect(await screen.findByText(/Latitude du site inconnue/)).toBeInTheDocument()
  })

  it('lecture du document en échec : message d’illisibilité, rien d’enregistrable', async () => {
    espions.layout.mockRejectedValue(new Error('500'))
    rendre()
    expect(await screen.findByText(MESSAGE_ILLISIBLE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer le profil' })).toBeDisabled()
  })

  // ACAL1815 — au doigt : le message d'enregistrement passe SOUS « Enregistrer le profil » (pleine largeur, plus
  // sur sa rangée où il l'écrasait en colonne de ~60 px) ; champs et boutons de l'onglet ≥ 44 px de haut.
  it('après « Enregistrer le profil », le message est sous le bouton ; champs et boutons à 44 px', async () => {
    const points = [0, 45, 90, 135, 180, 225, 270, 315].map((azimuthDeg) => ({ azimuthDeg, heightDeg: 5 }))
    espions.layout.mockResolvedValue({ data: { roof_layout: { horizonProfile: { source: 'saisie', points } }, empreinte_document: 'E0' } })
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    rendre()
    const bouton = await screen.findByRole('button', { name: 'Enregistrer le profil' })
    await vi.waitFor(() => expect(bouton).toBeEnabled())
    fireEvent.click(bouton)
    const message = await screen.findByText(/Profil d’horizon enregistré/)
    const rangee = screen.getByTestId('cal-horizon-enregistrer-rangee')
    expect(rangee).toHaveClass('flex-col')
    expect(message.parentElement).toBe(rangee)
    expect(message).toHaveClass('w-full')
    expect(bouton.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const cibles = [
      bouton,
      screen.getByTestId('cal-horizon-champ-azimut').querySelector('input'),
      screen.getByTestId('cal-horizon-champ-hauteur').querySelector('input'),
      screen.getByTestId('cal-horizon-fichier'),
      // ACAL1815 (reste) — « Retirer » de chaque point et les deux conventions du fichier se touchent aussi au doigt.
      screen.getAllByRole('button', { name: /^Retirer le point/ })[0],
      screen.getByLabelText('0° = Nord, sens horaire').closest('label'),
      screen.getByLabelText('0° = Sud, + vers l’Ouest').closest('label'),
      ...['Ajouter le point', 'Importer', 'Récupérer depuis PVGIS'].map((name) => screen.getByRole('button', { name })),
    ]
    for (const el of cibles) expect(el).toHaveClass('min-h-11')
  })

  describe('ACAL458 — import de fichier', () => {
    const huit = (az) => az.map((a, i) => `${a};${i + 1}`).join('\n')
    async function choisir(contenu) {
      espions.layout.mockResolvedValue({ data: { roof_layout: {} } })
      rendre()
      await screen.findByTestId('cal-horizon')
      const f = new File([contenu], 'horizon.txt', { type: 'text/plain' })
      fireEvent.change(screen.getByTestId('cal-horizon-fichier'), { target: { files: [f] } })
      await new Promise((r) => setTimeout(r, 60)) // FileReader asynchrone
    }
    const liste = () => [...screen.getByTestId('cal-horizon-points').querySelectorAll('li')].map((li) => li.textContent)

    it('convention non choisie ⇒ bouton inactif ; Sud : −180→0, −90→90, 0→180, +90→270', async () => {
      await choisir(huit([-180, -135, -90, -45, 0, 45, 90, 135]))
      const bouton = screen.getByRole('button', { name: 'Importer' })
      await vi.waitFor(() => expect(bouton).toBeDisabled())
      fireEvent.click(screen.getByLabelText(/0° = Sud/))
      await vi.waitFor(() => expect(bouton).toBeEnabled())
      fireEvent.click(bouton)
      const lignes = liste()
      expect(lignes).toHaveLength(8)
      // azimut de face triés : 0 (−180), 45, 90 (−90), 135, 180 (0), 225, 270 (+90), 315
      expect(lignes.map((t) => t.split('°')[0])).toEqual(['0', '45', '90', '135', '180', '225', '270', '315'])
      expect(lignes[0]).toContain('1,0°')
      expect(screen.getByRole('status')).toHaveTextContent(/horizon\.txt.*0° = Sud/)
    })

    it('convention Nord : azimuts gardés tels quels', async () => {
      await choisir(huit([0, 45, 90, 135, 180, 225, 270, 315]))
      fireEvent.click(screen.getByLabelText(/0° = Nord/))
      fireEvent.click(screen.getByRole('button', { name: 'Importer' }))
      expect(liste().map((t) => t.split('°')[0])).toEqual(['0', '45', '90', '135', '180', '225', '270', '315'])
    })

    it('une colonne (userhorizon) : 8 hauteurs = directions de 45° depuis le Nord, sans convention', async () => {
      await choisir('# userhorizon\n1\n2\n3\n4\n5\n6\n7\n8')
      const bouton = screen.getByRole('button', { name: 'Importer' })
      await vi.waitFor(() => expect(bouton).toBeEnabled())
      fireEvent.click(bouton)
      expect(liste().map((t) => t.split('°')[0])).toEqual(['0', '45', '90', '135', '180', '225', '270', '315'])
      expect(liste()[2]).toContain('3,0°')
    })

    it('ligne illisible nommée ; tour incomplet refusé', async () => {
      await choisir('azimut;hauteur\n0;1\n45;abc\n90;3')
      fireEvent.click(screen.getByLabelText(/0° = Nord/))
      fireEvent.click(screen.getByRole('button', { name: 'Importer' }))
      expect(screen.getByRole('status')).toHaveTextContent(/ligne 3 illisible/)
      expect(screen.queryByTestId('cal-horizon-points').querySelectorAll('li')[0]).toHaveTextContent('Aucun point')
      fireEvent.change(screen.getByTestId('cal-horizon-fichier'), { target: { files: [new File(['0;1\n90;2\n180;3'], 'c.txt')] } })
      await new Promise((r) => setTimeout(r, 60))
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Importer' })).toBeEnabled())
      fireEvent.click(screen.getByRole('button', { name: 'Importer' }))
      await vi.waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tour complet/))
    })
  })
})

/* ACAL876 C9 — la hauteur maximale de l'horizon porte son « ? » : la bulle dit la phrase du registre servi
   (`toit.horizon_hauteur_max`), à côté de la valeur lue sur le profil. */
describe('ACAL876 — le « ? » de la hauteur maximale d’horizon', () => {
  it('« Hauteur maximale » porte un « ? » dont la bulle dit la phrase du registre', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const userEvent = (await import('@testing-library/user-event')).default
    const { fichierContrat } = await import('../../test/fixtures/contractSamples')
    const { default: calepinageApi } = await import('../../api/calepinageApi')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications = vi.fn().mockResolvedValue({ data: { entrees: registre } })
    const points = [0, 120, 240].map((azimuthDeg, i) => ({ azimuthDeg, heightDeg: 4 + i }))
    espions.layout.mockResolvedValue({ data: { roof_layout: { horizonProfile: { source: 'saisie', points } } } })
    rendre()
    await vi.waitFor(() => expect(screen.getByTestId('cal-horizon-hauteur-max')).toHaveTextContent('6,0°'))
    const bouton = await vi.waitFor(() => {
      const b = document.querySelector('[data-grandeur="toit.horizon_hauteur_max"]')
      expect(b).not.toBeNull()
      return b
    })
    expect(bouton.closest('div')).toContainElement(screen.getByTestId('cal-horizon-hauteur-max'))
    await userEvent.click(bouton)
    expect(await screen.findByText(registre.find((e) => e.cle === 'toit.horizon_hauteur_max').phrase)).toBeInTheDocument()
  })
})

/* Rejeu sur la pile (suite d'ACAL1815, 390 × 664) — une hauteur relevée de -0,04° s'affichait « -0.0° » ; les degrés se
   lisent en français (« 0° », « 2,5° »). Après « Enregistrer le profil », seule la première ligne du message passait le
   pli : le message entier est amené à la vue. */
describe('Horizon lointain — degrés en français et message amené à la vue', () => {
  const huit = (hauteurs) => [0, 45, 90, 135, 180, 225, 270, 315].map((azimuthDeg, i) => ({ azimuthDeg, heightDeg: hauteurs[i] }))

  it('une hauteur nulle se lit « 0° » (jamais « -0.0° »), une décimale avec la virgule', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: { horizonProfile: { source: 'saisie', points: huit([-0.04, 2.5, 0, 0, 0, 0, 0, 12]) } } } })
    rendre()
    const liste = await screen.findByTestId('cal-horizon-points')
    await vi.waitFor(() => expect(liste.querySelectorAll('li')).toHaveLength(8))
    const hauteurs = [...liste.querySelectorAll('li')].map((li) => li.querySelectorAll('.fig')[1].textContent)
    expect(hauteurs).toEqual(['0°', '2,5°', '0°', '0°', '0°', '0°', '0°', '12,0°'])
    expect(screen.getByTestId('cal-horizon-hauteur-max')).toHaveTextContent('12,0°')
  })

  it('« Enregistrer le profil » : le message entier est amené à la vue', async () => {
    const vers = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = vers
    try {
      espions.layout.mockResolvedValue({ data: { roof_layout: { horizonProfile: { source: 'saisie', points: huit([1, 2, 3, 4, 5, 6, 7, 8]) } } } })
      espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
      rendre()
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Enregistrer le profil' })).not.toBeDisabled())
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }))
      const message = await screen.findByText(/Profil d’horizon enregistré/)
      await vi.waitFor(() => expect(vers.mock.contexts).toContain(message))
      expect(vers).toHaveBeenCalledWith({ block: 'nearest' })
    } finally {
      Element.prototype.scrollIntoView = avant
    }
  })
})

/* Délai dépassé : la section a pu être écrite — l'écran RELIT le document avant d'annoncer un échec. */
describe('HorizonPanel — écriture restée sans réponse', () => {
  const delai = Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
  const points = [0, 45, 90, 135, 180, 225, 270, 315].map((azimuthDeg) => ({ azimuthDeg, heightDeg: 5 }))
  const ancien = { source: 'saisie', points: points.slice(0, 1) }
  const enregistrer = async () => {
    rendre()
    const bouton = await screen.findByRole('button', { name: 'Enregistrer le profil' })
    await vi.waitFor(() => expect(bouton).toBeEnabled())
    fireEvent.click(bouton)
  }

  it('la relecture porte le profil envoyé : « enregistré », aucun échec', async () => {
    let document = { horizonProfile: { source: 'saisie', points } }
    let empreinte = 'E0'
    espions.layout.mockImplementation(async () => ({ data: { roof_layout: document, empreinte_document: empreinte } }))
    espions.enregistrerSectionLayout.mockImplementation((id, corps) => {
      document = { horizonProfile: corps.valeur }
      empreinte = 'E1'
      return Promise.reject(delai)
    })
    await enregistrer()
    expect(await screen.findByText(/Profil d’horizon enregistré/)).toBeInTheDocument()
  })

  it('un collègue a écrit ailleurs entre-temps : profil dit enregistré, et l’écran propose de recharger', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: { horizonProfile: { source: 'saisie', points } }, empreinte_document: 'E0' } })
    espions.enregistrerSectionLayout.mockImplementation((id, corps) => {
      espions.layout.mockResolvedValue({ data: {
        roof_layout: { horizonProfile: corps.valeur, poseSurfaces: [{ id: 'collegue' }] }, empreinte_document: 'E2' } })
      return Promise.reject(delai)
    })
    await enregistrer()
    expect(await screen.findByText(/Profil d’horizon enregistré.*rechargez la page/i)).toBeInTheDocument()
    // Le geste suivant repart de l'ancien jeton : le serveur le refusera au lieu d'effacer l'autre travail.
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le profil' }))
    await vi.waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(2))
    expect(espions.enregistrerSectionLayout.mock.calls[1][1].base_empreinte).toBe('E0')
  })

  it('pendant la vérification le bouton le dit et ne réécrit pas', async () => {
    const lu = { data: { roof_layout: { horizonProfile: { source: 'saisie', points } }, empreinte_document: 'E0' } }
    let finir = null
    espions.layout.mockResolvedValue(lu)
    espions.enregistrerSectionLayout.mockImplementation((id, corps) => {
      espions.layout.mockImplementation(() => new Promise((resolve) => {
        finir = () => resolve({ data: { roof_layout: { horizonProfile: corps.valeur }, empreinte_document: 'E1' } })
      }))
      return Promise.reject(delai)
    })
    await enregistrer()
    const bouton = await screen.findByRole('button', { name: 'Vérification…' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    finir()
    expect(await screen.findByText(/Profil d’horizon enregistré/)).toBeInTheDocument()
    expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Enregistrer le profil' })).toBeEnabled()
  })

  it('la relecture porte l’ancien état : l’échec est dit', async () => {
    let lectures = 0
    espions.layout.mockImplementation(async () => {
      lectures += 1
      return { data: { roof_layout: { horizonProfile: lectures === 1 ? { source: 'saisie', points } : ancien }, empreinte_document: 'E0' } }
    })
    espions.enregistrerSectionLayout.mockRejectedValue(delai)
    await enregistrer()
    await vi.waitFor(() => expect(lectures).toBeGreaterThan(1), { timeout: 4000 })
    await vi.waitFor(() => expect(document.body.textContent).toMatch(/l’enregistrement n’est pas confirmé/), { timeout: 8000 })
    expect(document.body.textContent).not.toMatch(/n’a pas pu être enregistré/)
    expect(screen.queryByText(/Profil d’horizon enregistré/)).toBeNull()
  }, 15000)
})
