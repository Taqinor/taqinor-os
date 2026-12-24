/* ACAL266 — l'onglet Affectation GARDE et MONTRE les affectations obsolètes.

   Une ligne manuelle dont le module n'existe plus (pan réduit ou supprimé,
   `electrique.affectation_obsolete`, ACAL265) n'est JAMAIS élaguée en
   silence au POST : elle repart avec l'enregistrement d'une autre chaîne, et
   ne disparaît qu'après le geste nommé « Retirer l'affectation obsolète ».

   Réponses tirées du contrat COMMITTÉ `calepinage_resultat.json`
   (`exemple_perime` porte `affectation_obsolete: [{module: 'z2#9', …}]`) et
   `calepinage_entree_electrique.json` (relecture de l'entrée enregistrée). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

// Les portes lues/écrites par l'onglet + la relecture de l'entrée (ACAL266).
const PORTES_AFFECTATION = vi.hoisted(() => ['resultat', 'evaluerElectrique',
  'enregistrerEntreeElectrique', 'entreeElectrique'])
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: Object.fromEntries(PORTES_AFFECTATION.map((nom) => [nom, vi.fn()])) },
}))

import calepinageApi from '../../../api/calepinageApi'
import AffectationChaines, { BarreRaccordement } from './AffectationChaines'

const perime = () => reponseContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
const [OBSOLETE] = perime().data.electrique.affectation_obsolete
const [A1] = perime().data.electrique.affectation.map((ligne) => ligne.module)

/** L'entrée enregistrée : la forme du contrat, avec la ligne orpheline. */
const entreeEnregistree = () => {
  const reponse = reponseContrat('calepinage', 'calepinage_entree_electrique', 'exemple')
  const donnees = JSON.parse(JSON.stringify(reponse.data))
  donnees.entree.affectation_manuelle = [
    { module: OBSOLETE.module, chaine: 2, mppt: 2, onduleur: 1 },
  ]
  return { data: donnees }
}

const rendre = () => render(
  <MemoryRouter><AffectationChaines calepinageId={1} /></MemoryRouter>,
)

const affecterA1 = () => {
  const caseA1 = screen.getByTestId(`cal234-module-${A1}`)
  fireEvent.pointerDown(caseA1)
  fireEvent.pointerUp(caseA1)
  fireEvent.change(screen.getByTestId('cal234-champ-chaine'), { target: { value: '1' } })
  fireEvent.change(screen.getByTestId('cal234-champ-mppt'), { target: { value: '1' } })
  fireEvent.change(screen.getByTestId('cal234-champ-onduleur'), { target: { value: '1' } })
  fireEvent.click(screen.getByTestId('cal234-affecter'))
}

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.resultat.mockResolvedValue(perime())
  calepinageApi.calepinages.entreeElectrique.mockResolvedValue(entreeEnregistree())
  calepinageApi.calepinages.evaluerElectrique.mockResolvedValue({ data: {
    verdict: 'alerte', publiable: false, bloquants: [], alertes: [],
    manquantes: [], regle_mppt: null, regle_chaine: null, temperatures: null,
  } })
  calepinageApi.calepinages.enregistrerEntreeElectrique.mockResolvedValue(perime())
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AffectationChaines — affectations obsolètes (ACAL266)', () => {
  it("une orpheline n'est pas élaguée au POST", async () => {
    rendre()
    await screen.findByTestId('cal234-ecran')
    // L'écran AFFICHE l'obsolète avec son motif servi.
    expect(screen.getByTestId(`acal266-obsolete-${OBSOLETE.module}`))
      .toHaveTextContent(OBSOLETE.motif)
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique)
      .toHaveBeenCalledWith(1))

    affecterA1()
    await waitFor(() => expect(screen.getByTestId('cal234-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal234-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
      .toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(corps.affectation_manuelle).toEqual(expect.arrayContaining([
      { module: OBSOLETE.module, chaine: 2, mppt: 2, onduleur: 1 },
      { module: A1, chaine: 1, mppt: 1, onduleur: 1 },
    ]))
  })

  it('nomme le panneau en clair (libelle servi), jamais par sa clé (Lot 50)', async () => {
    rendre()
    await screen.findByTestId('cal234-ecran')
    const ligne = screen.getByTestId(`acal266-obsolete-${OBSOLETE.module}`)
    expect(OBSOLETE.libelle).toBe('le panneau n°9 du pan « PAN-B »')
    expect(ligne).toHaveTextContent('Le panneau n°9 du pan « PAN-B » — module introuvable')
    expect(screen.getByTestId(`acal266-retirer-${OBSOLETE.module}`))
      .toHaveTextContent('Retirer l’affectation obsolète (le panneau n°9 du pan « PAN-B »)')
    expect(ligne.textContent).not.toContain(OBSOLETE.module)
  })

  it('le geste « Retirer » la retire du POST suivant', async () => {
    rendre()
    await screen.findByTestId('cal234-ecran')
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalled())

    fireEvent.click(screen.getByTestId(`acal266-retirer-${OBSOLETE.module}`))
    await waitFor(() => expect(screen.getByTestId('cal234-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal234-enregistrer'))

    await waitFor(() => expect(calepinageApi.calepinages.enregistrerEntreeElectrique)
      .toHaveBeenCalled())
    const [, corps] = calepinageApi.calepinages.enregistrerEntreeElectrique.mock.calls[0]
    expect(corps.affectation_manuelle.map((l) => l.module))
      .not.toContain(OBSOLETE.module)
  })
})

describe('AffectationChaines — numéros hors du matériel (lot 50, rejeu 18)', () => {
  const avecControle = (controle) => {
    const reponse = JSON.parse(JSON.stringify(perime()))
    reponse.data.electrique.controle_affectation = controle
    return reponse
  }

  it("une affectation fausse déjà rangée s'ouvre et montre « à revoir » avec sa raison", async () => {
    const raison = "Chaîne 99 : l'onduleur 9 n'existe pas, le matériel désigné n'en compte qu'un : choisissez 1."
    calepinageApi.calepinages.resultat.mockResolvedValue(avecControle({ a_revoir: [raison], non_verifie: [] }))
    rendre()
    await screen.findByTestId('cal234-ecran')
    expect(screen.getByTestId('lot50-a-revoir')).toHaveTextContent('Affectation à revoir')
    expect(screen.getByTestId('lot50-a-revoir-raison')).toHaveTextContent(raison)
    expect(screen.queryByTestId('lot50-non-verifie')).toBeNull()
  })

  it('rejeu 19 — 99 / 99 / 9 rangée : l’écran ne cite que les numéros saisis ou existants, jamais 115', async () => {
    const reponse = avecControle({ a_revoir: [
      "Chaîne 99 : l'onduleur 9 n'existe pas, le matériel désigné n'en compte qu'un : choisissez 1.",
      "Chaîne 99 : chaque onduleur n'a que 2 entrées MPPT : choisissez 1 ou 2."], non_verifie: [] })
    reponse.data.electrique.affectation = reponse.data.electrique.affectation.map((ligne) => (
      { ...ligne, chaine: 99, mppt: 99, onduleur: 9, source: 'affectation manuelle' }))
    calepinageApi.calepinages.resultat.mockResolvedValue(reponse)
    rendre()
    await screen.findByTestId('cal234-ecran')
    expect(screen.getByTestId('lot50-a-revoir')).toHaveTextContent('Affectation à revoir')
    fireEvent.click(screen.getByText('Teinter par MPPT'))
    const texte = document.body.textContent
    const cites = [...texte.matchAll(/(?:entrées? MPPT|MPPT|[Oo]nduleur|[Cc]haînes?) (\d+)(?![\d,]| ?kW| ?V\b)/g)]
      .map((m) => Number(m[1]))
    expect(texte).toContain('Onduleur 9 — MPPT 99')
    expect(texte).not.toContain('115')
    expect(cites.filter((n) => ![99, 9, 1, 2].includes(n))).toEqual([])
  })

  it('fiche muette sur ses entrées MPPT : « non vérifié » est dit, rien « à revoir »', async () => {
    const phrase = "Numéros d'onduleur et d'entrée MPPT non vérifiés : la fiche de l'onduleur ne donne pas son "
      + "nombre d'entrées MPPT."
    calepinageApi.calepinages.resultat.mockResolvedValue(avecControle({ a_revoir: [], non_verifie: [phrase] }))
    rendre()
    await screen.findByTestId('cal234-ecran')
    expect(screen.getByTestId('lot50-non-verifie')).toHaveTextContent(phrase)
    expect(screen.queryByTestId('lot50-a-revoir')).toBeNull()
  })

  it('un refus serveur est montré sous le champ onduleur et sous le champ MPPT', async () => {
    const onduleur = "Chaîne 1 : l'onduleur 9 n'existe pas, le matériel désigné n'en compte qu'un : choisissez 1."
    const mppt = "Chaîne 1 : chaque onduleur n'a que 2 entrées MPPT : choisissez 1 ou 2."
    calepinageApi.calepinages.enregistrerEntreeElectrique.mockRejectedValue(
      { response: { status: 400, data: { onduleur, mppt } } })
    rendre()
    await screen.findByTestId('cal234-ecran')
    affecterA1()
    await waitFor(() => expect(screen.getByTestId('cal234-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal234-enregistrer'))
    expect(await screen.findByTestId('cal234-erreur-onduleur')).toHaveTextContent(onduleur)
    expect(screen.getByTestId('cal234-erreur-mppt')).toHaveTextContent(mppt)
    expect(screen.queryByText('Affectation manuelle enregistrée.')).toBeNull()
  })
})

describe('FERMETURE — sans panneau sur un dossier fermé : un constat, aucune invitation (R5-4)', () => {
  it('ni « posez les panneaux » ni bouton vers l’étape Panneaux', () => {
    render(<BarreRaccordement calepinageId={1} sansPanneau lectureSeule onAllerAuxPanneaux={() => {}} onRaccorde={() => {}} onModifier={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent(/^Aucun panneau n’est posé\.$/)
    expect(screen.queryByRole('button', { name: 'Aller à l’étape Panneaux' })).toBeNull()
  })
})
