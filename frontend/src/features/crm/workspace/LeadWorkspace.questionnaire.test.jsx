/* Ouvrir « Envoyer un questionnaire » est une lecture : le lien n'est créé qu'au clic, et la ligne que le serveur
   écrit alors au journal ne prend pas la place de la « Dernière note ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import crmApi from '../../../api/crmApi'
import QuestionnaireDialog from './QuestionnaireDialog'
import { EnHaut } from './TimelineTab'

vi.mock('../../../api/crmApi', () => ({
  default: {
    mintQuestionnaireLien: vi.fn(() => Promise.resolve({
      data: { url: 'https://exemple.test/q/abc', questions: { energie: true }, manquantes: { energie: true } },
    })),
  },
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Envoyer un questionnaire', () => {
  it('à l’ouverture rien n’est créé ; le clic crée le lien et montre ses questions', async () => {
    render(<QuestionnaireDialog lead={{ id: 7, nom: 'El Exemple', telephone: '0612345678' }} onClose={vi.fn()} />)
    const creer = await screen.findByRole('button', { name: 'Créer le lien' })
    expect(crmApi.mintQuestionnaireLien).not.toHaveBeenCalled()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await userEvent.click(creer)
    expect(await screen.findByRole('checkbox', { name: "Factures d'électricité" })).toBeChecked()
    expect(crmApi.mintQuestionnaireLien).toHaveBeenCalledTimes(1)
    expect(crmApi.mintQuestionnaireLien).toHaveBeenCalledWith(7)
    expect(screen.getByRole('button', { name: 'Copier le lien' })).toBeInTheDocument()
  })

  it('la ligne écrite par la création du lien n’est pas la « Dernière note »', () => {
    const note = (id, body) => ({ id, kind: 'note', body, user_nom: 'commercial1', created_at: '2026-03-02T09:00:00Z' })
    render(<EnHaut entrees={[
      note(2, 'Lien questionnaire créé (sections : factures)'),
      note(1, 'Décide avec un proche'),
    ]}
    />)
    expect(screen.getByText(/Dernière note/).parentElement).toHaveTextContent('Décide avec un proche')
    expect(screen.queryByText(/Lien questionnaire/)).toBeNull()
  })
})
