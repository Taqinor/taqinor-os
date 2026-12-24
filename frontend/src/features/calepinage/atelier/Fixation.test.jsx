/* CALX360 — l'onglet « Fixation » de l'atelier.

   Tout ce qui est affirmé ici l'est sur les échantillons COMMITTÉS
   `calepinage_fixation_bom.json` (contrat CALX335) et `calepinage_sorties.json`
   (CALX19, pour le téléchargement du classeur) — jamais une charge utile
   écrite à la main.

   Ce qui est prouvé :
   1. le système appliqué et ses lignes sont recopiés du serveur ;
   2. une ligne non calculable affiche le `manquant` SERVEUR, jamais un tiret
      muet ni un zéro ;
   3. un catalogue vide affiche l'état vide nommant le réglage à remplir ;
   4. ACAL82 — « Appliquer » PERSISTE le choix (`POST fixation/`) puis relit
      `bom-fixation/` SANS paramètre ; le champ reprend le système que le
      serveur dit persisté (`systeme_source: 'calepinage'`) ;
   5. le téléchargement du classeur utilise l'`endpoint` de l'inventaire des
      sorties TEL QUEL, jamais un chemin reconstruit. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      bomFixation: vi.fn(), sorties: vi.fn(), telechargerSortie: vi.fn(), appliquerFixation: vi.fn(),
    },
    systemesFixation: { liste: vi.fn() },
  },
}))
vi.mock('../../../utils/downloadBlob', () => ({
  downloadBlob: vi.fn(),
  filenameFromResponse: vi.fn((res, repli) => repli),
}))

import calepinageApi from '../../../api/calepinageApi'
import { downloadBlob } from '../../../utils/downloadBlob'
import Fixation from './Fixation'
import { OPTIONS_TELECHARGEMENT } from '../documents/telechargement'

const echantillon = (variante) => reponseContrat('calepinage', 'calepinage_fixation_bom', variante).data
const sortiesEchantillon = (variante) => reponseContrat('calepinage', 'calepinage_sorties', variante).data

const servir = (variante) => {
  calepinageApi.calepinages.bomFixation
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_fixation_bom', variante))
}
const servirSorties = (variante) => {
  calepinageApi.calepinages.sorties
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_sorties', variante))
}

const rendre = () => render(
  <MemoryRouter><Fixation calepinageId={41} /></MemoryRouter>,
)

// ACAL560 — le catalogue servi (contrat `calepinage_systemes_fixation.json`).
const servirCatalogue = (variante = 'exemple') => {
  calepinageApi.systemesFixation.liste
    .mockResolvedValue(reponseContrat('calepinage', 'calepinage_systemes_fixation', variante))
}

beforeEach(() => { vi.clearAllMocks(); servirCatalogue() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Fixation (CALX360) — système et lignes', () => {
  it('affiche le système appliqué et chaque ligne, sans invention', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')

    const exemple = echantillon('exemple')
    expect(screen.getByTestId('calx360-systeme-applique'))
      .toHaveTextContent(exemple.systeme.code)
    exemple.lignes.forEach((ligne) => {
      const row = screen.getByTestId(`calx360-ligne-${ligne.role}`)
      expect(row).toHaveTextContent(ligne.composant)
    })
  })

  it('une ligne non calculable affiche le « manquant » SERVEUR, jamais un tiret muet', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')

    const exemple = echantillon('exemple')
    const ligneManquante = exemple.lignes.find((l) => l.quantite === null)
    expect(ligneManquante).toBeTruthy()
    const cellule = screen.getByTestId(`calx360-quantite-${ligneManquante.role}`)
    expect(cellule).toHaveTextContent(ligneManquante.manquant)
    expect(cellule.textContent).not.toBe('—')
  })
})

describe('Fixation — en-têtes du tableau', () => {
  it('les titres ne se coupent jamais au milieu d’un mot', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    const tableau = await screen.findByTestId('calx360-tableau')
    expect(tableau.className).not.toMatch(/anywhere|break-all|break-word/)
    tableau.querySelectorAll('th').forEach((th) => {
      expect(th.className).not.toMatch(/anywhere|break-all|break-word/)
    })
    expect(tableau.className).not.toMatch(/min-w-\[/)
    expect(tableau.parentElement.className).not.toMatch(/overflow-x/)
  })
})

describe('Fixation (ACAL1518) — quantité à la française', () => {
  it('la quantité 13.24 s’écrit « 13,24 m », jamais le nombre brut', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_fixation_bom', 'exemple')
    reponse.data.lignes = reponse.data.lignes.map((l, i) => (
      i === 0 ? { ...l, quantite: 13.24, unite: 'm' } : l))
    calepinageApi.calepinages.bomFixation.mockResolvedValue(reponse)
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')
    const cellule = screen.getByTestId(`calx360-quantite-${reponse.data.lignes[0].role}`)
    expect(cellule.textContent).toBe('13,24 m')
    expect(screen.getByTestId('calx360-panneau').className).toContain('min-w-0')
  })

  it('la quantité est la première colonne de la ligne et de l’en-tête', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_fixation_bom', 'exemple')
    reponse.data.lignes = reponse.data.lignes.map((l, i) => (
      i === 0 ? { ...l, quantite: 13.24, unite: 'm' } : l))
    calepinageApi.calepinages.bomFixation.mockResolvedValue(reponse)
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')
    const ligne = screen.getByTestId(`calx360-ligne-${reponse.data.lignes[0].role}`)
    expect(ligne.firstElementChild.textContent).toBe('13,24 m')
    const entete = screen.getByTestId('calx360-tableau').querySelector('thead th')
    expect(entete.textContent).toBe('Quantité')
  })
})

describe('Fixation (ACAL1518) — le rôle se lit en français', () => {
  it('la colonne Rôle dit « Pince de milieu », jamais la clé technique ; un rôle inconnu ne fuit pas', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_fixation_bom', 'exemple')
    reponse.data.lignes = [
      { ...reponse.data.lignes[0], role: 'pince_milieu' },
      { ...reponse.data.lignes[0], role: 'role_inventé_x' },
    ]
    calepinageApi.calepinages.bomFixation.mockResolvedValue(reponse)
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')
    expect(screen.getByTestId('calx360-role-pince_milieu').textContent).toBe('Pince de milieu')
    expect(screen.getByTestId('calx360-role-role_inventé_x').textContent).toBe('Autre composant')
    expect(screen.getByTestId('calx360-tableau').textContent).not.toContain('pince_milieu')
  })
})

describe('Fixation (CALX360) — catalogue vide', () => {
  it('affiche l’état vide nommant le réglage à remplir', async () => {
    servir('exemple_vide')
    servirSorties('exemple_vide')
    rendre()
    await screen.findByTestId('calx360-panneau')

    const vide = echantillon('exemple_vide')
    expect(screen.getByTestId('calx360-systeme-absent')).toBeInTheDocument()
    expect(screen.getByTestId('calx360-vide')).toHaveTextContent(vide.refus[0].message)
    // R69 — la phrase n'est dite qu'UNE fois : dans la carte de la nomenclature, pas dans la liste des refus.
    expect(screen.queryByTestId('calx360-refus-0')).toBeNull()
    expect(screen.getAllByText(vide.refus[0].message)).toHaveLength(1)
  })
})

describe('Fixation (ACAL82) — choix du système persisté', () => {
  it('« Appliquer » → POST fixation/ ; remonté avec systeme_source calepinage → S2 sélectionné', async () => {
    const parametre = reponseContrat('calepinage', 'calepinage_fixation_bom', 'exemple_parametre')
    const persiste = reponseContrat('calepinage', 'calepinage_fixation_bom', 'exemple')
    const post = exempleContrat('calepinage', 'calepinage_fixation_bom', 'fixation_post')
    calepinageApi.calepinages.bomFixation
      .mockResolvedValueOnce(parametre)
      .mockResolvedValue(persiste)
    calepinageApi.calepinages.appliquerFixation.mockResolvedValue({ data: post.exemple })
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')

    // Lecture sans paramètre : le serveur décide (jamais `?systeme=`).
    expect(calepinageApi.calepinages.bomFixation).toHaveBeenCalledWith(41)
    // Source « parametre » : rien n'est persisté, le champ est vide.
    expect(await screen.findByTestId('acal82-champ-systeme')).toHaveValue('')

    const choisi = String(post.corps.systeme_id)
    fireEvent.change(screen.getByTestId('acal82-champ-systeme'), { target: { value: choisi } })
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))

    await waitFor(() => expect(calepinageApi.calepinages.appliquerFixation)
      .toHaveBeenCalledWith(41, { systeme_id: choisi }))
    await waitFor(() => expect(calepinageApi.calepinages.bomFixation).toHaveBeenCalledTimes(2))
    calepinageApi.calepinages.bomFixation.mock.calls.forEach((appel) => {
      expect(appel).toEqual([41])
    })
    const champ = await screen.findByTestId('acal82-champ-systeme')
    expect(champ).toHaveValue(String(persiste.data.systeme.id))
  })

  it('au rechargement, le champ montre le système PERSISTÉ lu du serveur', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    await screen.findByTestId('calx360-panneau')

    const exemple = echantillon('exemple')
    expect(exemple.systeme_source).toBe('calepinage')
    expect(await screen.findByTestId('acal82-champ-systeme')).toHaveValue(String(exemple.systeme.id))
  })

  it('un refus 400 du serveur est affiché en nommant son motif', async () => {
    servir('exemple_parametre')
    servirSorties('exemple')
    calepinageApi.calepinages.appliquerFixation.mockRejectedValue({
      response: { data: { systeme_id: 'Système de fixation introuvable : « 999 ».' } },
    })
    rendre()
    await screen.findByTestId('calx360-panneau')
    fireEvent.change(await screen.findByTestId('acal82-champ-systeme'), { target: { value: '4' } })
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))

    expect(await screen.findByTestId('acal82-erreur-application'))
      .toHaveTextContent('introuvable')
  })
})

describe('Fixation (ACAL560) — le choix se fait dans la liste servie', () => {
  it('une liste des systèmes actifs (libellé, fabricant), jamais un champ texte', async () => {
    servir('exemple_parametre')
    servirSorties('exemple')
    rendre()
    const champ = await screen.findByTestId('acal82-champ-systeme')
    expect(champ.tagName).toBe('SELECT')
    expect(screen.queryByRole('textbox')).toBeNull()
    const [systeme] = exempleContrat('calepinage', 'calepinage_systemes_fixation').systemes
    const libelles = [...champ.options].map((o) => o.textContent)
    expect(libelles[0]).toBe('Aucun (le système unique actif s’applique)')
    expect(libelles[1]).toBe(`${systeme.libelle} — ${systeme.fabricant}`)
    expect(libelles.some((t) => t.includes(String(systeme.id)))).toBe(false)
  })

  // Lot 20 — avec DEUX systèmes actifs, « le système unique actif s'applique » est faux (le serveur refuse : plusieurs actifs).
  it('deux systèmes actifs : l’option vide dit « Choisir un système… », non valide, et « Appliquer » n’envoie rien', async () => {
    servir('exemple_parametre')
    servirSorties('exemple')
    const base = reponseContrat('calepinage', 'calepinage_systemes_fixation', 'exemple')
    const [premier] = base.data.systemes
    servirCatalogue()
    calepinageApi.systemesFixation.liste.mockResolvedValue({
      ...base,
      data: { ...base.data, systemes: [
        { ...premier, actif: true },
        { ...premier, id: premier.id + 1000, code: `${premier.code}-bis`, libelle: `${premier.libelle} (2)`, actif: true },
      ] },
    })
    rendre()
    const champ = await screen.findByTestId('acal82-champ-systeme')
    const vide = [...champ.options][0]
    expect(vide.value).toBe('')
    expect(vide.textContent).toBe('Choisir un système…')
    expect(vide.disabled).toBe(true)
    expect(vide.textContent).not.toContain('système unique')
    expect(screen.getByTestId('calx360-appliquer-systeme')).toBeDisabled()
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))
    expect(calepinageApi.calepinages.appliquerFixation).not.toHaveBeenCalled()
  })

  it('« Aucun » envoie systeme_id: null', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.appliquerFixation.mockResolvedValue({ data: {} })
    rendre()
    fireEvent.change(await screen.findByTestId('acal82-champ-systeme'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))
    await waitFor(() => expect(calepinageApi.calepinages.appliquerFixation)
      .toHaveBeenCalledWith(41, { systeme_id: null }))
  })

  it('catalogue vide : le dit avec un lien vers les réglages, aucun champ', async () => {
    servir('exemple_vide')
    servirSorties('exemple')
    servirCatalogue('exemple_vide')
    rendre()
    const vide = await screen.findByTestId('acal560-catalogue-vide')
    expect(vide).toHaveTextContent('Aucun système de fixation n’est saisi')
    expect(vide.querySelector('a')).toHaveAttribute('href', '/calepinage/reglages/fixation')
    expect(screen.queryByTestId('acal82-champ-systeme')).toBeNull()
  })

  it('liste en erreur : un message, aucun champ texte de repli', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.systemesFixation.liste.mockRejectedValue(new Error('réseau'))
    rendre()
    expect(await screen.findByTestId('acal560-erreur-liste')).toBeInTheDocument()
    expect(screen.queryByTestId('acal82-champ-systeme')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('Fixation (CALX360) — téléchargement du classeur', () => {
  it('télécharge l’endpoint de l’inventaire des sorties TEL QUEL', async () => {
    servir('exemple')
    servirSorties('exemple')
    const sorties = sortiesEchantillon('exemple')
    const entreeClasseur = sorties.sorties.find((s) => s.code === 'tableur_xlsx')
    const blob = new Blob(['x'])
    calepinageApi.calepinages.telechargerSortie.mockResolvedValue({ data: blob, headers: {} })

    rendre()
    await screen.findByTestId('calx360-telecharger')

    fireEvent.click(screen.getByTestId('calx360-telecharger'))

    await waitFor(() => expect(calepinageApi.calepinages.telechargerSortie)
      .toHaveBeenCalledWith(entreeClasseur.endpoint, undefined, OPTIONS_TELECHARGEMENT))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(downloadBlob.mock.calls[0][0]).toBe(blob)
  })

  it('un classeur trop long dit le délai en français (R3)', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.telechargerSortie.mockRejectedValue({ code: 'ECONNABORTED' })
    rendre()
    fireEvent.click(await screen.findByTestId('calx360-telecharger'))
    expect(await screen.findByText(/n'a pas fini de préparer ce document en 2 minutes/)).toBeInTheDocument()
  })

  it('un classeur indisponible affiche le motif SERVEUR, aucun bouton', async () => {
    servir('exemple')
    servirSorties('exemple_vide')
    rendre()
    await screen.findByTestId('calx360-panneau')

    const sorties = sortiesEchantillon('exemple_vide')
    const entreeClasseur = sorties.sorties.find((s) => s.code === 'tableur_xlsx')
    expect(screen.queryByTestId('calx360-telecharger')).toBeNull()
    expect(screen.getByTestId('calx360-telechargement-indisponible'))
      .toHaveTextContent(entreeClasseur.motif_indisponible)
  })
})

describe('Fixation (ACAL2164) — le bouton du classeur se lit en deux lignes propres', () => {
  it('libellé entier, retour à la ligne permis, texte centré, hauteur qui suit, taille 14 px gardée', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    const bouton = await screen.findByTestId('calx360-telecharger')
    expect(bouton.textContent).toBe('Télécharger le classeur (nomenclature incluse)')
    expect(bouton.className).toContain('whitespace-normal')
    expect(bouton.className).not.toContain('whitespace-nowrap')
    expect(bouton.className).toContain('text-center')
    expect(bouton.className).toContain('h-auto')
    expect(bouton.className).not.toMatch(/break-all|anywhere|truncate|tracking-\[|text-(xs|\[1[0-3]px\])/)
  })
})

describe('Fixation (ACAL2164) — la règle appliquée se lit dans le panneau étroit', () => {
  it('chaque ligne s’empile : ni largeur minimale, ni défilement caché, ni cellule tronquée', async () => {
    servir('exemple')
    servirSorties('exemple')
    rendre()
    const tableau = await screen.findByTestId('calx360-tableau')
    expect(tableau.className).toContain('block')
    expect(tableau.getAttribute('role')).toBe('table')
    expect(tableau.querySelector('tbody tr').getAttribute('role')).toBe('row')
    expect(tableau.querySelector('tbody th').getAttribute('role')).toBe('rowheader')
    expect(tableau.querySelector('tbody td').getAttribute('role')).toBe('cell')
    expect(tableau.className).not.toMatch(/min-w-\[|table-fixed/)
    tableau.querySelectorAll('td, th[scope="row"]').forEach((c) => {
      expect(c.className).toContain('block')
      expect(c.className).not.toMatch(/truncate|text-ellipsis|whitespace-nowrap|min-w-/)
    })
    const regle = tableau.querySelector('[data-testid^="calx360-regle-"]')
    expect(regle.getAttribute('data-etiquette')).toBe('Règle appliquée : ')
    expect(regle.textContent.length).toBeGreaterThan(0)
  })
})

describe('Fixation — lectures en échec (lot 69)', () => {
  const reessayer = () => fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

  it('premier chargement en échec : « Réessayer » relit', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.bomFixation.mockRejectedValueOnce(new Error('réseau'))
    rendre()
    await screen.findByTestId('calx360-erreur')
    reessayer()
    expect(await screen.findByTestId('calx360-panneau')).toBeTruthy()
  })

  it('relecture après « Appliquer » en échec : le contenu reste, dit « pas à jour »', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.appliquerFixation.mockResolvedValue({ data: {} })
    rendre()
    await screen.findByTestId('acal82-champ-systeme')
    calepinageApi.calepinages.bomFixation.mockRejectedValueOnce(new Error('réseau'))
    const choix = screen.getByTestId('acal82-champ-systeme')
    fireEvent.change(choix, { target: { value: choix.options[1].value } })
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))

    expect(await screen.findByTestId('calx360-erreur')).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('calx360-tableau')).toBeTruthy()
    reessayer()
    await waitFor(() => expect(screen.queryByTestId('calx360-erreur')).toBeNull())
  })

  it('liste des systèmes en échec : « Réessayer » la relit', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.systemesFixation.liste.mockRejectedValueOnce(new Error('réseau'))
    rendre()
    await screen.findByTestId('acal560-erreur-liste')
    reessayer()
    expect(await screen.findByTestId('acal82-champ-systeme')).toBeTruthy()
  })

  it('inventaire du classeur en échec : ni « non disponible », et « Réessayer » le relit', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.sorties.mockRejectedValueOnce(new Error('réseau'))
    rendre()
    await screen.findByTestId('acal82-champ-systeme')
    await screen.findByTestId('calx360-erreur-inventaire')
    expect(screen.queryByTestId('calx360-telechargement-indisponible')).toBeNull()
    reessayer()
    await waitFor(() => expect(screen.queryByTestId('calx360-erreur-inventaire')).toBeNull())
  })

  it('un refus sous enveloppe serveur dit le motif, jamais « [object Object] »', async () => {
    servir('exemple')
    servirSorties('exemple')
    calepinageApi.calepinages.appliquerFixation.mockRejectedValue({
      response: { data: { systeme_id: ['Système inactif.'], error: { code: 'x', message: 'x' } } },
    })
    rendre()
    await screen.findByTestId('acal82-champ-systeme')
    const choix = screen.getByTestId('acal82-champ-systeme')
    fireEvent.change(choix, { target: { value: choix.options[1].value } })
    fireEvent.click(screen.getByTestId('calx360-appliquer-systeme'))
    expect((await screen.findByTestId('acal82-erreur-application')).textContent).toBe('Système inactif.')
  })
})
