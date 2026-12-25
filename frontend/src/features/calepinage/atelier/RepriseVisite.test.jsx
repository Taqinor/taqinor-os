/* CALX365 — l'onglet « Reprise de la visite » de l'atelier.

   Tout ce qui est affirmé ici l'est sur l'échantillon COMMITTÉ
   `apps/calepinage/contract_samples/calepinage_releve_visite.json` (CALX336,
   `reponseContrat`) — jamais une charge utile écrite à la main : le test
   backend jumeau (`tests/test_calx364_reprise_visite.py`) rejoue le MÊME
   fichier, les deux moitiés ne peuvent donc pas diverger.

   Ce qui est prouvé :
   1. une visite validée non reprise : chaque mesure TELLE QUE SAISIE (unité
      déclarée, jamais convertie), chaque photo retenue, bouton actif ;
   2. une visite déjà reprise : bouton DÉSACTIVÉ avec sa raison, bandeau qui
      dit la date et l'auteur de la reprise ;
   3. aucune visite validée : état vide qui affiche `motif_absence` TEL QUEL,
      aucun bouton ;
   4. `validee_le: null` est accepté — l'écran le dit, aucune autre date ;
   5. « Reprendre » appelle la porte et affiche la réponse du serveur ;
   6. un refus 400 s'affiche SOUS le bouton et le bandeau NOMME le champ. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { releveVisite: vi.fn(), reprendreVisite: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import RepriseVisite from './RepriseVisite'

const NOM = 'calepinage_releve_visite'
const echantillon = (variante) => exempleContrat('calepinage', NOM, variante)

const servir = (variante) => {
  calepinageApi.calepinages.releveVisite
    .mockResolvedValue(reponseContrat('calepinage', NOM, variante))
}

const rendre = () => render(
  <MemoryRouter><RepriseVisite calepinageId={1} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

const ENVELOPPE = { code: 'conflict', message: 'x', fields: {}, request_id: 'r-1' }

describe('RepriseVisite (CALX365) — visite validée, pas encore reprise', () => {
  it('liste chaque mesure telle que saisie, avec son unité déclarée', async () => {
    servir('exemple_avant_reprise')
    rendre()
    const liste = await screen.findByTestId('cal-reprise-mesures')

    const exemple = echantillon('exemple_avant_reprise')
    expect(within(liste).getAllByRole('listitem')).toHaveLength(exemple.mesures.length)
    expect(screen.getByTestId('cal-reprise-mesure-longueur_m'))
      .toHaveTextContent('Longueur de la zone utile (m) : 12.5 m')
    // Une orientation reste le CHOIX saisi — jamais un azimut deviné.
    expect(screen.getByTestId('cal-reprise-mesure-orientation'))
      .toHaveTextContent('Orientation du pan : sud')
    expect(screen.getByTestId('cal-reprise-mesure-toit_plat'))
      .toHaveTextContent('Toit plat : non')
  })

  it('liste chaque photo retenue, par sa pièce jointe', async () => {
    servir('exemple_avant_reprise')
    rendre()
    const liste = await screen.findByTestId('cal-reprise-photos')
    const exemple = echantillon('exemple_avant_reprise')
    expect(within(liste).getAllByRole('listitem')).toHaveLength(exemple.photos.length)
    expect(screen.getByTestId('cal-reprise-photo-43')).toHaveTextContent('Obstacles et ombrages')
  })

  it('le bouton « Reprendre » est actif, sans raison affichée', async () => {
    servir('exemple_avant_reprise')
    rendre()
    const bouton = await screen.findByTestId('cal-reprise-bouton')
    expect(bouton).toBeEnabled()
    expect(bouton).toHaveTextContent('Reprendre dans ce calepinage')
    expect(screen.queryByTestId('cal-reprise-raison')).toBeNull()
    expect(screen.queryByTestId('cal-reprise-bandeau')).toBeNull()
  })
})

describe('RepriseVisite (CALX365) — visite déjà reprise', () => {
  it('désactive le bouton AVEC sa raison, et dit la date et l’auteur de la reprise', async () => {
    servir('exemple')
    rendre()
    const bouton = await screen.findByTestId('cal-reprise-bouton')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('cal-reprise-raison')).toHaveTextContent('déjà reprise')

    const releve = echantillon('exemple').releve
    const bandeau = screen.getByTestId('cal-reprise-bandeau')
    expect(bandeau).toHaveTextContent('Visite reprise le 19/09/2026')
    expect(bandeau).toHaveTextContent(`par ${releve.releve_par}`)
    expect(bandeau).toHaveTextContent(`${releve.photos.length} photo(s)`)
  })
})

describe('RepriseVisite (CALX365) — aucune visite validée', () => {
  it('affiche le motif du serveur TEL QUEL, sans bouton', async () => {
    servir('exemple_vide')
    rendre()
    const vide = await screen.findByTestId('cal-reprise-vide')
    expect(vide.textContent).toBe(echantillon('exemple_vide').motif_absence)
    expect(screen.queryByTestId('cal-reprise-bouton')).toBeNull()
    expect(screen.queryByTestId('cal-reprise-mesures')).toBeNull()
  })

  it('une réponse sans motif garde un état vide qui NOMME le manque', async () => {
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: {} })
    rendre()
    expect(await screen.findByTestId('cal-reprise-vide'))
      .toHaveTextContent('Aucune visite technique validée')
  })
})

describe('RepriseVisite (CALX365) — `validee_le` absent', () => {
  it('accepte `validee_le: null` et le DIT, sans aucune autre date', async () => {
    const exemple = { ...echantillon('exemple_avant_reprise'), validee_le: null }
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: exemple })
    rendre()
    const entete = await screen.findByTestId('cal-reprise-visite-entete')
    expect(entete).toHaveTextContent(`Visite technique n° ${exemple.visite_id}`)
    expect(entete).toHaveTextContent('n’enregistre pas encore l’heure de sa validation')
    expect(entete.textContent).not.toMatch(/\d{2}\/\d{2}\/\d{4}/)
  })
})

describe('RepriseVisite (CALX365) — reprendre', () => {
  it('« Reprendre » appelle la porte et affiche le bandeau de la reprise', async () => {
    servir('exemple_avant_reprise')
    calepinageApi.calepinages.reprendreVisite
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    fireEvent.click(await screen.findByTestId('cal-reprise-bouton'))

    expect(await screen.findByTestId('cal-reprise-bandeau')).toHaveTextContent('Visite reprise le')
    expect(calepinageApi.calepinages.reprendreVisite).toHaveBeenCalledWith(1)
    expect(screen.getByTestId('cal-reprise-bouton')).toBeDisabled()
  })

  it('un refus 400 s’affiche SOUS le bouton, et le bandeau NOMME le champ', async () => {
    servir('exemple_avant_reprise')
    const motif = echantillon('exemple_vide').motif_absence
    calepinageApi.calepinages.reprendreVisite
      .mockRejectedValue({ response: { status: 400, data: { visite_id: motif, error: ENVELOPPE } } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-reprise-bouton'))

    expect(await screen.findByTestId('cal-reprise-erreur-visite_id')).toHaveTextContent(motif)
    const bandeau = screen.getByTestId('cal-reprise-refus-bandeau')
    expect(bandeau.textContent).toBe('Reprise refusée — champ en cause : Visite technique')
    expect(screen.queryByTestId('cal-reprise-erreur-error')).toBeNull()
  })

  it('un refus 409 {detail, error} dit la phrase du serveur, sans clé brute ni enveloppe', async () => {
    servir('exemple_avant_reprise')
    calepinageApi.calepinages.reprendreVisite
      .mockRejectedValue({ response: { status: 409, data: { detail: 'Aucune visite validée à reprendre.', error: ENVELOPPE } } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-reprise-bouton'))

    expect(await screen.findByTestId('cal-reprise-erreur-detail')).toHaveTextContent('Aucune visite validée à reprendre.')
    const bandeau = screen.getByTestId('cal-reprise-refus-bandeau')
    expect(bandeau.textContent).toBe('Reprise refusée.')
    expect(screen.queryByTestId('cal-reprise-erreur-error')).toBeNull()
  })
})

/* ACAL208 — RepriseVisite expose le retour vers l'atelier depuis son lien profond. */
describe('RepriseVisite (ACAL208) — le retour vers l’atelier', () => {
  it('expose RetourAtelier sur la route profonde /calepinage/:id/reprise-visite', async () => {
    servir('exemple_avant_reprise')
    render(
      <MemoryRouter initialEntries={['/calepinage/1/reprise-visite']}>
        <Routes>
          <Route path="/calepinage/:id/:panneau" element={<RepriseVisite />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByTestId('cal-reprise-mesures')
    expect(screen.getByTestId('cal-retour-atelier-lien'))
      .toHaveAttribute('href', '/calepinage/1?onglet=reprise-visite')
  })

  it('dans l’atelier (hors lien profond) il ne rend rien', async () => {
    servir('exemple_avant_reprise')
    rendre()
    await screen.findByTestId('cal-reprise-mesures')
    expect(screen.queryByTestId('cal-retour-atelier')).toBeNull()
  })
})

/* ACAL211 — relevé repris, visite modifiée depuis : l'écart et « Mettre à jour depuis la visite ».
   Réponses lues sur l'échantillon committé (`exemple_a_corriger`, `exemple` pour a_jour: true). */
describe('RepriseVisite (ACAL211) — écart relevé / visite', () => {
  it('affiche l’écart et met à jour sur clic', async () => {
    servir('exemple_a_corriger')
    calepinageApi.calepinages.reprendreVisite
      .mockResolvedValue(reponseContrat('calepinage', NOM, 'exemple'))
    rendre()
    const ecart = echantillon('exemple_a_corriger').ecart[0]
    expect(echantillon('exemple_a_corriger').a_jour).toBe(false)

    const tableau = await screen.findByTestId('cal-reprise-ecart')
    expect(tableau).toBeInTheDocument()
    expect(screen.getByTestId(`cal-reprise-ecart-${ecart.code}-releve`))
      .toHaveTextContent(`${ecart.releve} °`)
    expect(screen.getByTestId(`cal-reprise-ecart-${ecart.code}-visite`))
      .toHaveTextContent(`${ecart.visite} °`)
    // Plus de « déjà reprise » trompeur : le bouton « Reprendre » n'est pas proposé.
    expect(screen.queryByTestId('cal-reprise-bouton')).toBeNull()
    expect(screen.queryByTestId('cal-reprise-raison')).toBeNull()

    fireEvent.click(screen.getByTestId('cal-reprise-maj'))
    await vi.waitFor(() => expect(calepinageApi.calepinages.reprendreVisite)
      .toHaveBeenCalledWith(1, { remplacer: true }))
    // Rechargé : plus d'écart, « Reprise à jour », plus de bouton de mise à jour.
    expect(await screen.findByTestId('cal-reprise-a-jour')).toHaveTextContent('Reprise à jour')
    expect(screen.queryByTestId('cal-reprise-ecart')).toBeNull()
    expect(screen.queryByTestId('cal-reprise-maj')).toBeNull()
  })

  it('a_jour: true => « Reprise à jour » sans bouton de mise à jour', async () => {
    servir('exemple')
    rendre()
    expect(await screen.findByTestId('cal-reprise-a-jour')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-reprise-maj')).toBeNull()
    expect(screen.queryByTestId('cal-reprise-ecart')).toBeNull()
  })
})

describe('Lot 2 critique #32 — lecture seule', () => {
  it('« Reprendre » désactivé, la raison dite, rien n’est envoyé', async () => {
    servir('exemple_avant_reprise')
    render(<MemoryRouter><RepriseVisite calepinageId={1} lectureSeule /></MemoryRouter>)
    const bouton = await screen.findByTestId('cal-reprise-bouton')
    expect(bouton).toBeDisabled()
    expect(screen.getByTestId('cal-reprise-lecture-seule')).toBeInTheDocument()
    fireEvent.click(bouton)
    expect(calepinageApi.calepinages.reprendreVisite).not.toHaveBeenCalled()
  })

  it('FERMETURE — la raison est celle de l’atelier (variante), pas la phrase générique', async () => {
    servir('exemple_avant_reprise')
    render(<MemoryRouter><RepriseVisite calepinageId={1} lectureSeule fermeture={{ etat: 'variante', raison: 'Vous êtes sur une variante du calepinage.' }} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-reprise-lecture-seule')).toHaveTextContent('Vous êtes sur une variante du calepinage. Ouvrez le calepinage principal pour modifier.')
  })
})

describe('ACAL527 — bandeau « n écarts avec la visite »', () => {
  const avecEcarts = () => {
    const base = echantillon('exemple_avant_reprise')
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: { ...base, ecart_dessin: [
      { pan: 'z1', mesure: 'pente', visite: 22, dessin: 15, ecart: 7, source_dessin: 'valeur de départ' },
      { pan: 'z1', mesure: 'longueur', visite: 12.5, dessin: 12.1, ecart: 0.4, source_dessin: 'contour tracé' },
      { pan: 'z1', mesure: 'largeur', visite: 8, dessin: null, ecart: null, source_dessin: null },
      { pan: 'z1', mesure: 'orientation', visite: 'sud', dessin: 180, ecart: null, source_dessin: 'face du pan' },
    ] } })
  }

  it('sans ecart_dessin : aucun bandeau', async () => {
    const { ecart_dessin: _retire, ...sansEcart } = echantillon('exemple_avant_reprise')
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: sansEcart })
    rendre()
    await screen.findByTestId('cal-reprise-mesures')
    expect(screen.queryByTestId('cal-reprise-ecarts')).toBeNull()
  })

  it('2 écarts : bandeau, puis tableau Visite / Dessin / Écart, sans coloriage d’erreur', async () => {
    avecEcarts()
    rendre()
    const bandeau = await screen.findByTestId('cal-reprise-ecarts')
    expect(bandeau).toHaveAttribute('role', 'status')
    expect(bandeau).toHaveTextContent('2 écarts avec la visite')
    fireEvent.click(within(bandeau).getByRole('button'))
    const tableau = within(bandeau).getByRole('table')
    for (const t of ['Visite', 'Dessin', 'Écart']) expect(within(tableau).getByText(t)).toBeInTheDocument()
    expect(within(tableau).getByText('7°')).toBeInTheDocument()
    expect(within(tableau).getByText('non relevé')).toBeInTheDocument()
    expect(within(tableau).getByText('sud')).toBeInTheDocument()
    expect(bandeau).toHaveTextContent('Pente : valeur de départ')
    expect(bandeau.innerHTML).not.toMatch(/red|destructive|alert/)
  })

  it('la source de pente servie sous sa clé brute (degres, pourcentage, cotes) se lit en libellé, jamais en code', async () => {
    for (const [cle, libelle] of [['degres', 'saisie en degrés'], ['pourcentage', 'convertie depuis un pourcentage de pente'],
      ['cotes', 'mesurée aux cotes (portée et hauteur de faîtage)']]) {
      const base = echantillon('exemple_avant_reprise')
      calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: { ...base, ecart_dessin: [
        { pan: 'z1', mesure: 'pente', visite: 22, dessin: 15, ecart: 7, source_dessin: cle }] } })
      const { unmount } = rendre()
      const bandeau = await screen.findByTestId('cal-reprise-ecarts')
      fireEvent.click(within(bandeau).getByRole('button'))
      expect(bandeau).toHaveTextContent(`Pente : ${libelle}`)
      expect(bandeau).not.toHaveTextContent(new RegExp(`: ${cle}`))
      unmount()
    }
  })

  it('ACAL1411 — lignes à motif sans écart : « Comparaison à faire à la main », jamais « Aucun écart mesurable »', async () => {
    const base = echantillon('exemple_avant_reprise')
    calepinageApi.calepinages.releveVisite.mockResolvedValue({
      data: { ...base, ecart_dessin: echantillon('exemple_ecart_dessin_plusieurs_pans') } })
    rendre()
    const bandeau = await screen.findByTestId('cal-reprise-ecarts')
    expect(bandeau).toHaveTextContent('Comparaison à faire à la main')
    expect(bandeau).toHaveTextContent('pans à rapprocher à la main')
    expect(bandeau).not.toHaveTextContent('Aucun écart mesurable')
    fireEvent.click(within(bandeau).getByRole('button'))
    expect(within(bandeau).getByRole('table')).toHaveTextContent('15°') // la valeur de la visite est gardée
  })

  it('ACAL1411 — tableau déplié, plusieurs pans : la colonne Écart porte le motif servi, jamais « non relevé » pour une valeur relevée', async () => {
    const base = echantillon('exemple_avant_reprise')
    calepinageApi.calepinages.releveVisite.mockResolvedValue({
      data: { ...base, ecart_dessin: echantillon('exemple_ecart_dessin_plusieurs_pans') } })
    rendre()
    const bandeau = await screen.findByTestId('cal-reprise-ecarts')
    fireEvent.click(within(bandeau).getByRole('button'))
    const tableau = within(bandeau).getByRole('table')
    expect(within(tableau).queryByText('non relevé')).toBeNull()
    expect(within(tableau).getAllByText('pans à rapprocher à la main')).toHaveLength(4)
  })

  it('ACAL527 — une grandeur « non relevé » n’est pas présentée comme comparée : le bandeau compte les non relevées', async () => {
    const base = echantillon('exemple_avant_reprise')
    const ligne = (mesure, visite, dessin, ecart, motif) => ({ pan: 'z1', mesure, visite, dessin, ecart, ...(motif ? { motif } : {}) })
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: { ...base, ecart_dessin: [
      ligne('pente', null, 15, null, 'non relevé'), ligne('longueur', 10, 10, 0), ligne('largeur', 6, 6, 0),
    ] } })
    rendre()
    const bandeau = await screen.findByTestId('cal-reprise-ecarts')
    expect(bandeau).toHaveTextContent('Aucun écart sur les grandeurs relevées ; 1 non relevée')
    expect(bandeau).not.toHaveTextContent('Aucun écart mesurable')
    expect(bandeau).toHaveAttribute('role', 'status')
  })

  it('aucun écart mesurable', async () => {
    const base = echantillon('exemple_avant_reprise')
    calepinageApi.calepinages.releveVisite.mockResolvedValue({ data: { ...base, ecart_dessin: [] } })
    rendre()
    expect(await screen.findByTestId('cal-reprise-ecarts')).toHaveTextContent('Aucun écart mesurable avec la visite')
  })
})
