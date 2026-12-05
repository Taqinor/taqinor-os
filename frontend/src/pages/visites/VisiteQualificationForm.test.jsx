// VISITE-QUALIF — l'étape « Qualification client » de fin de visite terrain :
// les 6 questions à un tap montrent TOUJOURS leur défaut pré-sélectionné, le
// « Quoi changer ? » n'est requis que si le devis ne convient pas (garde
// client + erreur SERVEUR toutes deux sous le champ fautif, jamais un message
// générique), l'enregistrement poste le payload EXACT du contrat, et la
// visite non modifiable (validée) rend un résumé texte au lieu des chips.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { qualifierVisite } = vi.hoisted(() => ({ qualifierVisite: vi.fn() }))
vi.mock('../../api/visitesApi', () => ({
  default: { qualifierVisite: (...a) => qualifierVisite(...a) },
}))

import VisiteQualificationForm from './VisiteQualificationForm'

// AVIS52 — plus aucune réponse présélectionnée : le test répond lui-même.
const REPONSES = ['Tiède', 'Le devis convient', 'Seul', 'Aucun', 'Les économies', 'Demain matin']
async function repondre(user, sauf = []) {
  for (const nom of REPONSES) {
    if (!sauf.includes(nom)) await user.click(screen.getByRole('button', { name: nom }))
  }
}

const PAYLOAD_DEFAUT = {
  temperature: 'tiede',
  devis: 'convient',
  devis_details: '',
  decideur: 'seul',
  frein: 'aucun',
  declencheur: 'economies',
  rappel: 'demain_matin',
  conseil_closing: '',
}

beforeEach(() => { vi.clearAllMocks(); localStorage.clear() })

describe('VisiteQualificationForm — VISITE-QUALIF', () => {
  it('AVIS52 — aucune réponse présélectionnée sur une visite jamais qualifiée', () => {
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    for (const nom of REPONSES) {
      expect(screen.getByRole('button', { name: nom })).toHaveAttribute('aria-pressed', 'false')
    }
    expect(screen.queryByLabelText(/quoi changer/i)).not.toBeInTheDocument()
  })

  it('AVIS52 — « Enregistrer » sans réponses nomme les questions manquantes et n’envoie rien', async () => {
    const user = userEvent.setup()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    const alertes = await screen.findAllByRole('alert')
    expect(alertes.map((a) => a.textContent).join(' ')).toMatch(/Le client est/)
    expect(qualifierVisite).not.toHaveBeenCalled()
  })

  it('AVIS52 — une qualification déjà enregistrée se rouvre avec ses réponses', () => {
    render(<VisiteQualificationForm visiteId={7} qualification={PAYLOAD_DEFAUT} onSaved={() => {}} />)
    for (const nom of REPONSES) {
      expect(screen.getByRole('button', { name: nom })).toHaveAttribute('aria-pressed', 'true')
    }
  })

  it('« Enregistrer » poste EXACTEMENT le payload par défaut quand rien n’a été touché', async () => {
    qualifierVisite.mockResolvedValue({ data: { id: 7, qualification: PAYLOAD_DEFAUT } })
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={onSaved} />)
    await repondre(user)
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    expect(qualifierVisite).toHaveBeenCalledWith(7, PAYLOAD_DEFAUT, expect.objectContaining({ silencieuxExpiration: true }))
    // `onSaved` n'arrive qu'APRÈS résolution de la promesse mockée — on
    // attend l'appel plutôt que de vérifier un état DOM déjà présent
    // (un bouton désactivé reste « trouvable », `findByRole` ne suffit pas).
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 7, qualification: PAYLOAD_DEFAUT }))
  })

  it('choisir « À modifier » exige « Quoi changer ? » — garde CLIENT sous le champ, aucun appel réseau', async () => {
    const user = userEvent.setup()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    await repondre(user, ['Le devis convient'])
    await user.click(screen.getByRole('button', { name: /modifier/i }))
    expect(screen.getByLabelText(/quoi changer/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    expect(await screen.findByText('Précisez ce qu’il faut changer.')).toBeInTheDocument()
    // AVIS52 — l'écran vient au champ fautif : focus + erreur annoncée.
    expect(screen.getByLabelText(/quoi changer/i)).toHaveFocus()
    expect(screen.getByText('Précisez ce qu’il faut changer.')).toHaveAttribute('role', 'alert')
    expect(qualifierVisite).not.toHaveBeenCalled()
  })

  it('« Quoi changer ? » rempli passe dans le payload devis_details, poste bien', async () => {
    qualifierVisite.mockResolvedValue({ data: { id: 7 } })
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={onSaved} />)
    await repondre(user, ['Le devis convient'])
    await user.click(screen.getByRole('button', { name: /modifier/i }))
    await user.type(screen.getByLabelText(/quoi changer/i), 'Ajouter une batterie')
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    expect(qualifierVisite).toHaveBeenCalledWith(7, {
      ...PAYLOAD_DEFAUT,
      devis: 'a_modifier',
      devis_details: 'Ajouter une batterie',
    }, expect.objectContaining({ silencieuxExpiration: true }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('erreur SERVEUR (400 par champ) affichée sous le champ fautif exact, jamais un message générique', async () => {
    // Forme RÉELLE du serveur (contrat qualification/ + VisiteMesuresForm) :
    // l'enveloppe {erreurs: {champ: [messages]}} — jamais l'objet nu.
    qualifierVisite.mockRejectedValue({
      response: { status: 400, data: { erreurs: { frein: ['Choix de frein invalide.'] } } },
    })
    const user = userEvent.setup()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    await repondre(user)
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    expect(await screen.findByText('Choix de frein invalide.')).toBeInTheDocument()
  })

  it('refus statut terminée affiché en alerte', async () => {
    qualifierVisite.mockRejectedValue({
      response: { status: 400, data: { erreurs: { statut: ['Visite terminée : qualification verrouillée.'] } } },
    })
    const user = userEvent.setup()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    await repondre(user)
    await user.click(screen.getByRole('button', { name: /enregistrer la qualification/i }))
    const alerte = await screen.findByText('Visite terminée : qualification verrouillée.')
    expect(alerte).toHaveAttribute('role', 'alert')
  })

  it('lectureSeule (visite validée) rend un résumé texte, jamais les chips interactives', () => {
    render(
      <VisiteQualificationForm
        visiteId={7}
        lectureSeule
        qualification={{
          temperature: 'chaud', devis: 'convient', devis_details: '', decideur: 'seul',
          frein: 'prix', declencheur: 'economies', rappel: 'cette_semaine', conseil_closing: 'Aime la marque Deye.',
        }}
        onSaved={() => {}}
      />,
    )
    expect(screen.getByText('Chaud — prêt à signer')).toBeInTheDocument()
    expect(screen.getByText('Aime la marque Deye.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /enregistrer la qualification/i })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('lectureSeule sans qualification enregistrée affiche un texte de repli, jamais un cadre vide', () => {
    render(<VisiteQualificationForm visiteId={7} lectureSeule qualification={null} onSaved={() => {}} />)
    expect(screen.getByText('Qualification non renseignée.')).toBeInTheDocument()
  })
})

/* AVIS71 — la qualification en cours survit à la fermeture de l'appli. */
describe('VisiteQualificationForm — AVIS52 (correction T3 : cible tactile)', () => {
  it('« Enregistrer la qualification » est une cible ≥ 48 px (min-h-12), comme les actions du wizard', () => {
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    expect(screen.getByRole('button', { name: 'Enregistrer la qualification' }).className).toMatch(/min-h-12/)
  })
})

describe('VisiteQualificationForm — AVIS71 (brouillon)', () => {
  it('choix + conseil tapés, appli fermée, rouverte : tout revient ; envoyé ⇒ brouillon effacé', async () => {
    const user = userEvent.setup()
    const premier = render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Chaud — prêt à signer' }))
    await user.type(screen.getByLabelText(/conseil pour l’appel de closing/i), 'Rappeler après 18 h')
    premier.unmount()
    render(<VisiteQualificationForm visiteId={7} qualification={null} onSaved={() => {}} />)
    expect(screen.getByRole('button', { name: 'Chaud — prêt à signer' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText(/conseil pour l’appel de closing/i)).toHaveValue('Rappeler après 18 h')
    qualifierVisite.mockResolvedValue({ data: { id: 7 } })
    await repondre(user, ['Tiède']) // AVIS52 : aucune réponse présélectionnée, le reste se répond
    await user.click(screen.getByRole('button', { name: /enregistrer/i }))
    await vi.waitFor(() => expect(qualifierVisite).toHaveBeenCalled())
    expect(localStorage.getItem('taqinor:visites:brouillon:qualification:7')).toBeNull()
  })
})
