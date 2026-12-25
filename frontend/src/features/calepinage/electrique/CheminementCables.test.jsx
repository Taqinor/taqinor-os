/* CALX229 — le panneau « Cheminement & câbles » de l'atelier.

   Ce qui est prouvé ici :
     1. une ligne par tronçon de l'exemple COMMITTÉ (`calepinage_troncons.json`,
        CALX203, relu par `node:fs` — jamais recopié à la main) ;
     2. une valeur `null` rend un TIRET, jamais un `0` (`ch5`, sans norme
        électrique choisie) ;
     3. les omissions du serveur sont recopiées SANS reformulation ;
     4. un 404 de la porte (calepinage inconnu ou d'une autre société)
        affiche « Calepinage introuvable », jamais une erreur générique. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { champsOuverts } from '../../../test/fixtures/lectureSeule'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const CONTRAT = documentContrat('calepinage', 'calepinage_troncons')

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { troncons: vi.fn(), layout: vi.fn(), entreeElectrique: vi.fn(), enregistrerEntreeElectrique: vi.fn(), explications: vi.fn(), resultat: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import CheminementCables from './CheminementCables'
import { celluleLongueur, libelleCote, libelleOrigine } from './CheminementCables.helpers'
import { documentContrat, fichierContrat } from '../../../test/fixtures/contractSamples'
import { serveurEntree } from '../../../test/fixtures/serveurEntreeElectrique'

const servir = (data) => { calepinageApi.calepinages.troncons.mockResolvedValue({ data }) }
const refuser404 = () => {
  calepinageApi.calepinages.troncons.mockRejectedValue({ response: { status: 404 } })
}

const rendre = () => render(
  <MemoryRouter><CheminementCables calepinageId={12} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CheminementCables (CALX229)', () => {
  it('une ligne par tronçon de l’exemple committé', async () => {
    servir(CONTRAT.exemple)

    rendre()

    for (const t of CONTRAT.exemple.troncons) {
      expect(await screen.findByTestId(`calx229-troncon-${t.id}`)).toBeInTheDocument()
    }
    expect(CONTRAT.exemple.troncons).toHaveLength(5)
  })

  it('ch5 (section/chute non calculables) rend un TIRET, jamais un 0', async () => {
    servir(CONTRAT.exemple)

    rendre()

    expect(await screen.findByTestId('calx229-chute-ch5')).toHaveTextContent('—')
    expect(screen.getByTestId('calx229-section-ch5')).toHaveTextContent('—')
    expect(screen.getByTestId('calx229-chute-ch5')).not.toHaveTextContent('0')
    expect(screen.getByTestId('calx229-section-ch5')).not.toHaveTextContent('0')
  })

  it('celluleLongueur publie TOUJOURS le nombre ET son origine', () => {
    expect(celluleLongueur({ longueur_m: 18.4, longueur_origine: 'plan' }))
      .toBe('18,4 m (tracé sur le plan)')
    expect(celluleLongueur({ longueur_m: 12, longueur_origine: 'saisie' }))
      .toBe('12,0 m (saisie au clavier)')
    expect(celluleLongueur({ longueur_m: null, longueur_origine: 'plan' })).toBe('—')
  })

  it('libelleCote/libelleOrigine NOMMENT un code inconnu, ne le masquent jamais', () => {
    expect(libelleCote('dc')).toBe('DC')
    expect(libelleCote('hydraulique')).toBe('côté « hydraulique »')
    expect(libelleOrigine('mixte')).toBe('tracé + saisie (mixte)')
    expect(libelleOrigine('devinee')).toBe('origine « devinee »')
  })

  it('les omissions du serveur sont recopiées SANS reformulation', async () => {
    servir(CONTRAT.exemple)

    rendre()

    const omission = CONTRAT.exemple.omissions[0]
    expect(await screen.findByTestId('calx229-omission-0')).toHaveTextContent(omission.motif)
  })

  it('ACAL1540 — sans norme, la même phrase servie pour chaque tronçon ne s’affiche qu’une fois', async () => {
    const motif = 'Aucune norme électrique n’est choisie : sections et chutes de tension sont omises.'
    servir({
      ...CONTRAT.exemple,
      omissions: [
        { champ: 'troncons[0].section_mm2', motif },
        { champ: 'troncons[1].section_mm2', motif },
        { champ: 'troncons[2].section_mm2', motif },
        { champ: 'troncons[0].section_mm2', motif: 'Longueur non saisie.' },
      ],
    })

    rendre()

    await screen.findByTestId('calx229-omission-0')
    const lignes = screen.getByTestId('calx229-omissions').querySelectorAll('li')
    expect([...lignes].filter((li) => li.textContent.includes(motif))).toHaveLength(1)
    // Un autre motif sur le même champ reste dit : seule la répétition tombe.
    expect(lignes).toHaveLength(2)
    expect(lignes[1]).toHaveTextContent('Longueur non saisie.')
  })

  it('ACAL1938 : aucune clé pointée dans la ligne des omissions — le champ est dit en mots', async () => {
    servir(CONTRAT.exemple_vide)

    rendre()

    const ligne = await screen.findByTestId('calx229-omission-0')
    expect(ligne).toHaveTextContent('le cheminement des câbles')
    expect(ligne.textContent).not.toContain('electrical.cheminements')
    servir(CONTRAT.exemple)
  })

  it('métré par section : une ligne par section, section absente NOMMÉE', async () => {
    servir(CONTRAT.exemple)

    rendre()

    const bloc = await screen.findByTestId('calx229-metre-section')
    expect(bloc).toHaveTextContent('Section non déterminée')
    expect(bloc).toHaveTextContent('6,0 mm²')
    expect(bloc).toHaveTextContent('10,0 mm²')
  })

  it('totaux DC/AC recopiés du serveur, jamais recalculés', async () => {
    servir(CONTRAT.exemple)

    rendre()

    expect(await screen.findByTestId('calx229-total-dc')).toHaveTextContent('0,70 %')
    expect(screen.getByTestId('calx229-total-ac')).toHaveTextContent('1,18 %')
    // Lot 69 (Y8) — des mots de vendeur, pas de développeur.
    expect(document.body).toHaveTextContent('La longueur des câbles et la tension perdue en route')
    expect(document.body.textContent).not.toMatch(/serveur|côté écran|tronçon par tronçon/)
  })

  it('ACAL874 — les chutes DC/AC cumulées, la section et la longueur de chaque tronçon portent leur « ? » (phrase du registre, valeur servie)', async () => {
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: registre } })
    servir(CONTRAT.exemple)

    rendre()

    const totaux = await screen.findByTestId('calx229-totaux')
    expect(totaux.querySelectorAll('[data-grandeur="electrique.chute_dc_cumulee"]')).toHaveLength(1)
    expect(totaux.querySelectorAll('[data-grandeur="electrique.chute_ac_cumulee"]')).toHaveLength(1)
    for (const t of CONTRAT.exemple.troncons) {
      const ligne = await screen.findByTestId(`calx229-troncon-${t.id}`)
      expect(ligne.querySelectorAll('[data-grandeur="electrique.longueur_troncon"]')).toHaveLength(1)
      expect(ligne.querySelectorAll('[data-grandeur="electrique.section_troncon"]')).toHaveLength(1)
    }
    // La bulle de la chute DC dit la valeur servie, pas un chiffre écrit.
    fireEvent.click(totaux.querySelector('[data-grandeur="electrique.chute_dc_cumulee"]'))
    expect(await screen.findByText(/Chute de tension cumulée côté courant continu, des panneaux jusqu.à l.onduleur : 0,7 %/))
      .toBeInTheDocument()
  })

  it('aucun tracé : l’exemple_vide du contrat, une omission qui le dit', async () => {
    servir(CONTRAT.exemple_vide)

    rendre()

    expect(await screen.findByTestId('calx229-vide')).toBeInTheDocument()
    // P102-03 — aucun champ de longueur ici : le lien mène à la case, dans « Saisies électriques ».
    expect(screen.getByRole('link', { name: 'Saisir les longueurs' }).getAttribute('href'))
      .toMatch(/^\/calepinage\/[^/?]+\?onglet=saisies-electriques&champ=acal153-champ-dc_m$/)
    expect(await screen.findByTestId('calx229-omission-0')).toHaveTextContent(
      CONTRAT.exemple_vide.omissions[0].motif,
    )
  })

  it('404 : un 404 affiche « Calepinage introuvable », jamais une erreur générique', async () => {
    refuser404()

    rendre()

    expect(await screen.findByTestId('calx229-introuvable')).toBeInTheDocument()
    expect(screen.getByText('Calepinage introuvable')).toBeInTheDocument()
    expect(screen.queryByTestId('calx229-erreur')).toBeNull()
  })

  it('ACAL472 : « Proposer le tracé » appelle l’API du builder avec côté, de, vers ; un refus est NOMMÉ', async () => {
    servir(CONTRAT.exemple)
    const proposerCheminement = vi.fn()
      .mockReturnValueOnce({ ok: true, cheminement: { id: 'ch9', points: [{}, {}, {}] } })
      .mockReturnValueOnce({ ok: false, champ: 'electrical.cheminements.points', message: 'Aucun chemin entre les deux organes.' })
    const builderApi = {
      electrique: {
        proposerCheminement,
        documentElectrique: () => ({ equipements: [{ id: 'eq1', label: 'Onduleur' }, { id: 'eq2', label: 'Coffret' }] }),
      },
    }

    render(<MemoryRouter><CheminementCables calepinageId={12} builderApi={builderApi} /></MemoryRouter>)

    await screen.findByTestId('acal472-proposer')
    fireEvent.change(screen.getByTestId('acal472-cote'), { target: { value: 'ac' } })
    fireEvent.change(screen.getByTestId('acal472-de'), { target: { value: 'eq1' } })
    fireEvent.change(screen.getByTestId('acal472-vers'), { target: { value: 'eq2' } })
    fireEvent.click(screen.getByTestId('acal472-proposer'))

    expect(proposerCheminement).toHaveBeenCalledWith({ cote: 'ac', de: 'eq1', vers: 'eq2' })
    expect(screen.getByTestId('acal472-resultat')).toHaveTextContent('3 points')
    fireEvent.click(screen.getByTestId('acal472-proposer'))
    expect(screen.getByTestId('acal472-resultat')).toHaveTextContent('Aucun chemin entre les deux organes.')
  })

  it('ACAL472 : sans outil 3D prêt, le motif est nommé, rien n’est inventé', async () => {
    servir(CONTRAT.exemple)

    rendre()

    fireEvent.click(await screen.findByTestId('acal472-proposer'))
    expect(screen.getByTestId('acal472-resultat')).toHaveTextContent('Outil 3D non prêt')
  })

  it('ACAL641 : le motif et le point d’un pan partent dans cheminement.pans.<clé> et la longueur est relue', async () => {
    const corpsContrat = documentContrat('calepinage', 'calepinage_entree_electrique').exemple_corps_cheminement_pans
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [
        { id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 1, cx: 0.5, cy: 0.5 }, { n: 2, cx: 2.4, cy: 1.1 }] } },
        { id: 'z2', label: 'Pan vide', geometry: { panels: [] } },
      ] },
      empreinte_document: 'E0',
    } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: { cheminement: { descente_m: 4 } } } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue({ data: {} })

    rendre()
    const motif = await screen.findByTestId('acal641-motif-z1')
    expect(motif).toHaveValue('') // aucun motif présélectionné
    expect(screen.queryByTestId('acal641-motif-z2')).toBeNull() // pan sans module
    const avant = calepinageApi.calepinages.troncons.mock.calls.length
    fireEvent.change(motif, { target: { value: 'aller_retour' } })
    fireEvent.change(screen.getByTestId('acal641-point-z1'), { target: { value: '1' } })
    fireEvent.click(screen.getByTestId('acal641-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique).toHaveBeenCalledTimes(1))
    const [id, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(id).toBe(12)
    expect(corps).toEqual({ cheminement: { descente_m: 4, ...corpsContrat.cheminement } }) // clé du pan, fusionnée
    await waitFor(() => expect(calepinageApi.calepinages.troncons.mock.calls.length).toBeGreaterThan(avant))
  })

  it('lot 69 — le parcours d’un autre pan, enregistré dans un autre onglet, n’est pas perdu', async () => {
    const exemple = documentContrat('calepinage', 'calepinage_entree_electrique').exemple
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 1, cx: 0.5, cy: 0.5 }] } }] }, empreinte_document: 'E0',
    } })
    const { etat, ecrireAilleurs } = serveurEntree(
      calepinageApi.calepinages, exemple, { ...exemple.entree, cheminement: { descente_m: 4 } })
    rendre()
    const motif = await screen.findByTestId('acal641-motif-z1')
    const ailleurs = { motif_parcours: 'aller_retour' }
    ecrireAilleurs({ cheminement: { descente_m: 4, pans: { z2: ailleurs } } })
    fireEvent.change(motif, { target: { value: 'aller_retour' } })
    fireEvent.click(screen.getByTestId('acal641-enregistrer'))
    await waitFor(() => expect(etat.entree.cheminement.pans.z1).toEqual(expect.objectContaining(ailleurs)))
    expect(etat.entree.cheminement.pans.z2).toEqual(ailleurs)
  })

  it('ACAL1547 : le point de collecte enregistré est relu et affiché (« Module n° 2 »), pas « non choisi »', async () => {
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 1, cx: 0.5, cy: 0.5 }, { n: 2, cx: 2.4, cy: 1.1 }] } }] },
      empreinte_document: 'E0',
    } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: {
      cheminement: { pans: { z1: { motif_parcours: 'aller_retour', point_collecte: { cx: 2.4, cy: 1.1 } } } },
    } } })

    rendre()

    const point = await screen.findByTestId('acal641-point-z1')
    expect(point).toHaveValue('1')
    expect(point.selectedOptions[0]).toHaveTextContent('Module n° 2')
  })

  it('D-ACAL-315 : le point de collecte nomme les panneaux par le numéro servi, pas par l’identifiant', async () => {
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 2, cx: 0.5, cy: 0.5 }, { n: 13, cx: 2.4, cy: 1.1 }] } }] },
      empreinte_document: 'E0',
    } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: {} } })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { resultat: { electrique: { affectation: [
      { module: 'z1#2', numero_affiche: 1 }, { module: 'z1#13', numero_affiche: 2 },
    ] } } } })

    rendre()

    const point = await screen.findByTestId('acal641-point-z1')
    await waitFor(() => expect([...point.options].map((o) => o.textContent))
      .toEqual(['— non choisi —', 'Module n° 1', 'Module n° 2']))
  })

  it('lecture seule (lot 69) : ni tracé proposé, ni parcours de pan modifiable', async () => {
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 1, cx: 0.5, cy: 0.5 }] } }] },
      empreinte_document: 'E0',
    } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: {} } })
    render(<MemoryRouter><CheminementCables calepinageId={12} lectureSeule /></MemoryRouter>)
    await screen.findByTestId('acal641-motif-z1')
    expect(champsOuverts(screen.getByTestId('calx229-panneau'))).toEqual([])
    expect(screen.getByTestId('acal472-proposer')).toBeDisabled()
  })

  it('ACAL641 : un refus 400 s’affiche SOUS le champ du pan', async () => {
    const refus = documentContrat('calepinage', 'calepinage_entree_electrique').exemple_refus_motif_parcours
    servir(CONTRAT.exemple)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'z1', label: 'Pan Sud', geometry: { panels: [{ n: 1, cx: 0.5, cy: 0.5 }] } }] },
      empreinte_document: 'E0',
    } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { entree: {} } })
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue({ response: { data: refus } })
    rendre()
    fireEvent.change(await screen.findByTestId('acal641-motif-z1'), { target: { value: 'aller_retour' } })
    fireEvent.click(screen.getByTestId('acal641-enregistrer'))
    expect(await screen.findByTestId('acal641-erreur-z1')).toHaveTextContent('motif de parcours inconnu')
  })

  // ACAL2075 — une lecture en panne (hors 404) : la phrase PARTAGÉE nomme la simulation et le geste, jamais une erreur
  // générique, et « Réessayer » relance la lecture.
  it('ACAL2075 — lecture en panne : « La simulation n’a pas pu être lue… » et « Réessayer » relit les tronçons', async () => {
    calepinageApi.calepinages.troncons.mockRejectedValue(new Error('boum'))
    rendre()
    expect((await screen.findByTestId('calx229-erreur')).textContent).toBe('La simulation n’a pas pu être lue : vérifiez la connexion puis réessayez.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.troncons).toHaveBeenCalledTimes(2))
  })
})
