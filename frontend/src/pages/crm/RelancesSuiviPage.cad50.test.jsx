import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '../../test/relancesSuiviHarness'
import { isAdminOrResponsableMock } from '../../test/relancesSuiviMocks'
import { screen, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* CAD50 — « Annuler » (retour arrière 24h) et « Arrêter la cadence » (motif
   obligatoire) directement sur la ligne du Suivi des relances : les deux
   actions n'existaient auparavant que sur la fiche du lead. Contrairement
   au Cockpit (RelancesDuJourWidget.jsx), cet écran sert TOUS les statuts —
   une touche fait/sautée récente est donc directement dans la réponse
   serveur, sans suivi local séparé. */
import { exempleContrat } from '../../test/fixtures/contractSamples'

const ETAPE_MODELE = exempleContrat('crm', 'relance_etapes_suivi').results[0]

vi.mock('../../api/crmApi', async () => (await import('../../test/relancesSuiviMocks')).crmApiSuivi({
  getMesureCadence: vi.fn(() => Promise.reject(new Error('non pertinent ici'))),
  annulerRelanceEtape: vi.fn(),
  arreterCadence: vi.fn(),
}))

import crmApi from '../../api/crmApi'
import api from '../../api/axios'
import { arreterSuiviAvecMotif } from '../../features/crm/relances/arreterSuiviMotif.testkit'

function casaISO(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(d)
}

// L5S-245 — la carte « prise en main » lit `api` en direct, hors du mock de `crmApi` :
// réponse neutre (non accordée, aucune fiche d'exemple), aucun réseau réel.
beforeEach(() => {
  isAdminOrResponsableMock.mockReturnValue(false)
  vi.spyOn(api, 'get').mockImplementation((url) => Promise.resolve({
    data: url.includes('fiche-exemple')
      ? { fiche: null } : exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_non_accorde'),
  }))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('RelancesSuiviPage — CAD50 (« Annuler »/« Arrêter » hors fiche)', () => {
  it('une touche « a_faire » porte « Arrêter la cadence », motif obligatoire, appelle crmApi.arreterCadence(leadId, {motif})', async () => {
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{ ...ETAPE_MODELE, id: 900, statut: 'a_faire', traite_le: null, due_date: casaISO(new Date()) }],
        resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    crmApi.arreterCadence.mockResolvedValue({ data: { arretees: 1 } })
    mount()
    await screen.findAllByTestId('relance-etape-row')

    await arreterSuiviAvecMotif(crmApi, ETAPE_MODELE.lead)
  })

  it('une touche « fait » traitée il y a moins de 24h porte « Annuler », qui appelle crmApi.annulerRelanceEtape', async () => {
    const ilYA2H = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{
          ...ETAPE_MODELE, id: 901, statut: 'fait', traite_le: ilYA2H, due_date: casaISO(new Date()),
        }],
        resume: { a_faire: 0, en_retard: 0, fait: 1, sautee: 0, annulee: 0 },
      },
    })
    mount()
    await screen.findAllByTestId('relance-etape-row')

    const bouton = screen.getByRole('button', { name: 'Annuler' })
    // L5S-280 — « Annuler » est DANS la ligne de l'étape traitée : aucune rangée à part dessous.
    const ligne = screen.getAllByTestId('relance-etape-row').find((l) => l.dataset.ligne === '901')
    expect(ligne.querySelector('.cs-ligne__rang')).toContainElement(bouton)
    expect(ligne).toHaveAttribute('data-traitee', 'oui')
    expect(document.querySelector('li.cs-ligne-suite')).toBeNull()
    fireEvent.click(bouton)
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(901))
  })

  it('N8 : le serveur refuse l’annulation : aucun « Annuler », son motif à la place, comme dans le cockpit', async () => {
    const ilYA2H = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    const motif = 'Seule la personne qui a traité cette étape, ou son responsable, peut l’annuler.'
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{
          ...ETAPE_MODELE, id: 903, statut: 'fait', traite_le: ilYA2H, due_date: casaISO(new Date()),
          annulation: { possible: false, motif, jusqu_a: null },
        }],
        resume: { a_faire: 0, en_retard: 0, fait: 1, sautee: 0, annulee: 0 },
      },
    })
    mount()
    await screen.findAllByTestId('relance-etape-row')
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument()
    // F1 — la phrase passe SOUS le rang du nom : dedans, elle prenait la place du nom et de l'heure.
    const ligne = screen.getByText(motif).closest('[data-ligne]')
    expect(ligne).toHaveAttribute('data-ligne', '903')
    expect(ligne.querySelector('.cs-ligne__rang')).not.toHaveTextContent(motif)
  })

  it('une touche « fait » traitée il y a plus de 24h ne porte PAS « Annuler »', async () => {
    const ilYA48H = new Date(Date.now() - 48 * 3600 * 1000).toISOString()
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{
          ...ETAPE_MODELE, id: 902, statut: 'fait', traite_le: ilYA48H, due_date: casaISO(new Date()),
        }],
        resume: { a_faire: 0, en_retard: 0, fait: 1, sautee: 0, annulee: 0 },
      },
    })
    mount()
    await screen.findAllByTestId('relance-etape-row')
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument()
  })
})
