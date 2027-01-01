import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* Lane CAD-ROW3 — la modale d'aperçu du message d'une touche (canaux,
   langues, messages). Charges utiles = les exemples COMMITTÉS
   `apps/crm/contract_samples/relance_etape_message.json` (le rendu) et
   `relance_etape_v2.json` (la touche) — jamais un objet retapé à la main
   (PACT10). */
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const TOUCHES = exempleContrat('crm', 'relance_etape_v2').results
// La touche WhatsApp du contrat (lead en français).
const ETAPE = TOUCHES.find((t) => t.canal === 'whatsapp')
const MESSAGE = exempleContrat('crm', 'relance_etape_message')
const MESSAGE_DARIJA = exempleContrat('crm', 'relance_etape_message', 'exemple_darija')

vi.mock('../../../api/crmApi', () => ({
  default: {
    getRelanceEtapeMessage: vi.fn(),
    getRelanceEtapeMessageLangue: vi.fn(),
    whatsappRelanceEtape: vi.fn(),
    whatsappRelanceEtapeLangue: vi.fn(),
    definirLangueRelanceEtape: vi.fn(),
  },
}))

import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import ToucheMessageDialog from './ToucheMessageDialog'

beforeEach(() => {
  crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE })
  crmApi.getRelanceEtapeMessageLangue.mockResolvedValue({ data: MESSAGE_DARIJA })
  crmApi.whatsappRelanceEtape.mockResolvedValue({ data: { ...MESSAGE, etape: ETAPE } })
  crmApi.whatsappRelanceEtapeLangue.mockResolvedValue({ data: { ...MESSAGE_DARIJA, etape: ETAPE } })
  crmApi.definirLangueRelanceEtape.mockResolvedValue({ data: { ...ETAPE, lead_langue: 'darija' } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CAD63 — changer la langue au moment utile', () => {
  it('le basculeur recharge le texte dans l’autre langue, sans toucher la fiche', async () => {
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'FR' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    await waitFor(() => expect(crmApi.getRelanceEtapeMessageLangue)
      .toHaveBeenCalledWith(ETAPE.id, { cle: undefined, langue: 'darija' }))
    expect(await screen.findByText(MESSAGE_DARIJA.message)).toBeInTheDocument()
    // Basculer l'aperçu n'enregistre rien : seule la confirmation le fait.
    expect(crmApi.definirLangueRelanceEtape).not.toHaveBeenCalled()
  })

  it('« C’est sa langue » enregistre la darija sur la fiche (confirmation explicite)', async () => {
    const onLangueEnregistree = vi.fn()
    render(
      <ToucheMessageDialog
        etape={ETAPE} open onOpenChange={() => {}} onLangueEnregistree={onLangueEnregistree}
      />,
    )
    await screen.findByText(MESSAGE.message)
    // Aucune proposition tant que la langue affichée est celle de la fiche.
    expect(screen.queryByTestId('enregistrer-langue-client')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    await screen.findByText(MESSAGE_DARIJA.message)
    fireEvent.click(screen.getByTestId('enregistrer-langue-client'))
    await waitFor(() => expect(crmApi.definirLangueRelanceEtape)
      .toHaveBeenCalledWith(ETAPE.id, 'darija'))
    await waitFor(() => expect(onLangueEnregistree).toHaveBeenCalledWith(ETAPE.id, 'darija'))
  })

  it('« Ouvrir WhatsApp » après bascule : le serveur vérifie le rendu dans la langue choisie', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    await screen.findByText(MESSAGE_DARIJA.message)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(openSpy).toHaveBeenCalledWith(MESSAGE_DARIJA.wa_url, '_blank', 'noopener')
    await waitFor(() => expect(crmApi.whatsappRelanceEtapeLangue)
      .toHaveBeenCalledWith(ETAPE.id, 'darija'))
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    openSpy.mockRestore()
  })
})

describe('CAD69 — les crochets ne partent jamais tels quels', () => {
  const CROCHETS = exempleContrat('crm', 'relance_etape_message', 'exemple_crochets')

  it('un texte contenant […] affiche l’avertissement et désactive « Ouvrir WhatsApp »', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: CROCHETS })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(CROCHETS.message)
    const bandeau = screen.getByTestId('crochets-a-completer')
    expect(bandeau).toHaveTextContent('[jour], [heure]')
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).toBeDisabled()
    // Le texte reste copiable pour être complété dans la conversation.
    expect(screen.getByRole('button', { name: /Copier/ })).not.toBeDisabled()
  })

  it('la conversation s’ouvre SANS texte pré-rempli (jamais un crochet envoyé)', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: CROCHETS })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(CROCHETS.message)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir la conversation/ }))
    const url = openSpy.mock.calls[0][0]
    expect(url).toBe(CROCHETS.wa_url.split('?text=')[0])
    expect(url).not.toContain('%5B')
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(ETAPE.id))
    openSpy.mockRestore()
  })

  it('sans crochet : aucun bandeau, « Ouvrir WhatsApp » actif', async () => {
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    expect(screen.queryByTestId('crochets-a-completer')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeDisabled()
  })
})

describe('CAD70 — sans catalogue Réalisations, le J4 le dit et guide', () => {
  const SANS_PREUVE = exempleContrat('crm', 'relance_etape_message', 'exemple_preuve_manquante')
  const ETAPE_J4 = TOUCHES.find((t) => t.template_cle === 'j4_preuve')

  it('catalogue vide : le CTA WhatsApp est remplacé par le message d’aide', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: SANS_PREUVE })
    render(<ToucheMessageDialog etape={ETAPE_J4} open onOpenChange={() => {}} />)
    const aide = await screen.findByTestId('preuve-manquante')
    expect(aide).toHaveTextContent('Aucune réalisation publiée : choisissez-en une ou passez cette étape.')
    expect(aide.querySelector('a')).toHaveAttribute('href', '/parametres')
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Copier/ })).not.toBeInTheDocument()
    // La phrase orpheline n'est jamais proposée.
    expect(screen.queryByText(SANS_PREUVE.message)).not.toBeInTheDocument()
  })

  it('catalogue rempli : le texte complet est proposé et part', async () => {
    render(<ToucheMessageDialog etape={ETAPE_J4} open onOpenChange={() => {}} />)
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
    expect(screen.queryByTestId('preuve-manquante')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeDisabled()
  })
})

describe('CAD78 — une touche e-mail n’est jamais présentée comme un WhatsApp', () => {
  it('titre « E-mail », aucun CTA WhatsApp, le texte reste copiable', async () => {
    render(<ToucheMessageDialog etape={{ ...ETAPE, canal: 'email' }} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    expect(screen.getByRole('heading', { name: /^E-mail — / })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copier/ })).toBeInTheDocument()
  })
})

describe('CAD152 — une touche d’appel n’est plus présentée comme un simple « WhatsApp »', () => {
  const APPEL = TOUCHES.find((t) => t.canal === 'appel')

  it('titre « Script d’appel », et la journalisation de l’envoi écrit est DITE', async () => {
    render(<ToucheMessageDialog etape={APPEL} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    expect(screen.getByRole('heading', { name: /^Script d’appel — envoi par WhatsApp — / }))
      .toBeInTheDocument()
    expect(screen.getByTestId('touche-appel-dialogue'))
      .toHaveTextContent('cette ouverture est journalisée')
    // Ouvrir la modale ne journalise RIEN : seul le clic d'envoi le fait.
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
  })

  it('une touche WhatsApp garde son intitulé, sans la mention d’appel', async () => {
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    expect(screen.getByRole('heading', { name: /^WhatsApp — / })).toBeInTheDocument()
    expect(screen.queryByTestId('touche-appel-dialogue')).not.toBeInTheDocument()
  })
})

describe('CAD79 — le « vocal » ne part plus en texte écrit', () => {
  const VOCAL = exempleContrat('crm', 'relance_etape_message', 'exemple_vocal')

  it('le CTA et l’intitulé disent « note vocale », le texte est un script à lire', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: VOCAL })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(VOCAL.message)
    expect(screen.getByRole('heading', { name: /^Note vocale — / })).toBeInTheDocument()
    expect(screen.getByTestId('script-vocal')).toHaveTextContent('Script à lire en note vocale')
    expect(screen.getByRole('button', { name: /Enregistrer une note vocale/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ouvrir WhatsApp/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copier/ })).not.toBeDisabled()
  })

  it('le texte n’est PAS pré-rempli dans le lien ouvert', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: VOCAL })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(VOCAL.message)
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer une note vocale/ }))
    const url = openSpy.mock.calls[0][0]
    expect(url).toBe(VOCAL.wa_url)
    expect(url).not.toContain('?text=')
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(ETAPE.id))
    openSpy.mockRestore()
  })
})

describe('ACVI44 — le refus serveur du rendu est montré', () => {
  it('409 nommé : le texte du serveur, aucun bouton WhatsApp', async () => {
    crmApi.getRelanceEtapeMessage.mockRejectedValue({
      response: { status: 409, data: { detail: 'Message refusé : ne plus contacter.' } },
    })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    expect(await screen.findByText('Message refusé : ne plus contacter.')).toBeInTheDocument()
    expect(screen.queryByText('Message indisponible pour le moment.')).not.toBeInTheDocument()
  })

  it('autre panne : le repli de l’écran', async () => {
    crmApi.getRelanceEtapeMessage.mockRejectedValue({ response: { status: 500, data: {} } })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    expect(await screen.findByText('Message indisponible pour le moment.')).toBeInTheDocument()
  })
})

describe('CAD64 — le repli de langue est VISIBLE', () => {
  const REPLI = exempleContrat('crm', 'relance_etape_message', 'exemple_repli_langue')

  it('texte absent dans la langue du client : l’aperçu le dit, en nommant la langue', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: REPLI })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    const bloc = await screen.findByText(REPLI.message)
    expect(screen.getByTestId('repli-langue'))
      .toHaveTextContent('Version arabe à écrire : ce texte n’existe pas encore, c’est la version française qui partira.')
    // La version française partie en repli se lit de gauche à droite.
    expect(bloc).toHaveAttribute('dir', 'auto')
    expect(bloc).toHaveAttribute('lang', 'fr')
  })

  it('un lead darija dont la clé n’a pas de darija : « pas encore en darija »', async () => {
    const OMISE = exempleContrat('crm', 'relance_etape_message', 'exemple_phrase_omise')
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: OMISE })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(OMISE.message)
    expect(screen.getByTestId('repli-langue')).toHaveTextContent('Version darija à écrire')
  })

  it('texte présent dans la langue demandée : aucun avertissement', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE_DARIJA })
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    const bloc = await screen.findByText(MESSAGE_DARIJA.message)
    expect(screen.queryByTestId('repli-langue')).not.toBeInTheDocument()
    expect(bloc).toHaveAttribute('dir', 'rtl')
  })
})

// Z26 A5-01 — sur la fiche d'exemple, l'accusé de réponse ouvre aussi WhatsApp : noté comme le reste.
describe('Z26 — accusé de réponse sur la fiche d’exemple', () => {
  it.each([['fiche d’exemple', true, 1], ['vrai lead', false, 0]])('%s', async (_cas, exemple, appels) => {
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const poster = vi.spyOn(api, 'post').mockResolvedValue({ data: null })
    render(<ToucheMessageDialog etape={{ ...ETAPE, exemple, message_cle: 'stop_contact' }}
                                open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalled()
    expect(poster.mock.calls.map(([url]) => url))
      .toEqual(Array(appels).fill(`/crm/leads/${ETAPE.lead}/whatsapp-ouvert/`))
    ouvrir.mockRestore()
    poster.mockRestore()
  })
})

describe('A6-06 — sur la fiche d’exemple, un simple message WhatsApp prêt', () => {
  it('ni « Script d’appel », ni consigne de lecture au téléphone', async () => {
    const appel = { ...TOUCHES.find((t) => t.canal === 'appel'), exemple: true, lead_nom: 'Exemple' }
    render(<ToucheMessageDialog etape={appel} open onOpenChange={() => {}} />)
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'WhatsApp — Exemple' })).toBeInTheDocument()
    expect(screen.getByText('Message WhatsApp prêt : relisez-le, puis ouvrez WhatsApp.')).toBeInTheDocument()
    expect(screen.queryByTestId('touche-appel-dialogue')).toBeNull()
  })
})

/* MRY14/MRY13 — aperçu du message AVANT ouverture de WhatsApp (décision D5 :
   aucun envoi automatique, le clic humain reste seul maître). Cas venus de
   l'ancien chemin `pages/crm/`, retiré : même composant, mêmes attentes. */
const MESSAGE_OMISE = exempleContrat('crm', 'relance_etape_message', 'exemple_phrase_omise')
const MESSAGE_INVALIDE = exempleContrat('crm', 'relance_etape_message', 'exemple_numero_invalide')
const ETAPE_SIMPLE = { id: 412, lead: 1489, lead_nom: 'Client Test' }

describe('MRY14 ToucheMessageDialog', () => {
  it('charge et affiche le message rendu au montage', async () => {
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={() => {}} />)
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(ETAPE_SIMPLE.id))
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
  })

  it('« Ouvrir WhatsApp » ouvre le lien PUIS marque la touche côté serveur', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    const onSent = vi.fn()
    const onOpenChange = vi.fn()
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={onOpenChange} onSent={onSent} />)
    await screen.findByText(MESSAGE.message)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(openSpy).toHaveBeenCalledWith(MESSAGE.wa_url, '_blank', 'noopener')
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(ETAPE_SIMPLE.id))
    await waitFor(() => expect(onSent).toHaveBeenCalledWith(ETAPE_SIMPLE.id, expect.any(Object)))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    openSpy.mockRestore()
  })

  it('affiche l\'avertissement quand une phrase a été omise (placeholder manquant)', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE_OMISE })
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={() => {}} />)
    expect(await screen.findByText(MESSAGE_OMISE.message)).toBeInTheDocument()
    expect(screen.getByText(/date_validite/)).toBeInTheDocument()
  })

  it('numéro inexploitable : bouton « Ouvrir WhatsApp » désactivé', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE_INVALIDE })
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE_INVALIDE.message)
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).toBeDisabled()
    expect(screen.getByText(/Aucun numéro exploitable/)).toBeInTheDocument()
  })

  it('un message en darija se lit de droite à gauche (dir="rtl")', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: { ...MESSAGE, langue: 'darija' } })
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={() => {}} />)
    const bloc = await screen.findByText(MESSAGE.message)
    expect(bloc).toHaveAttribute('dir', 'rtl')
    expect(bloc).toHaveAttribute('lang', 'ar')
  })

  it('un message en français garde le sens de lecture automatique', async () => {
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open onOpenChange={() => {}} />)
    const bloc = await screen.findByText(MESSAGE.message)
    expect(bloc).toHaveAttribute('dir', 'auto')
  })

  it('ne charge rien quand fermé', () => {
    render(<ToucheMessageDialog etape={ETAPE_SIMPLE} open={false} onOpenChange={() => {}} />)
    expect(crmApi.getRelanceEtapeMessage).not.toHaveBeenCalled()
  })

  // CAD-A — l'accusé de RÉPONSE (« stop_contact », « rappel_plus_tard ») : même
  // forme de contrat, rendu pour le client de la touche ; la touche est DÉJÀ
  // close, donc rien n'est journalisé comme « message ouvert ».
  it('message_cle : charge le texte de réponse et ne marque aucune touche', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    const onOpenChange = vi.fn()
    const etape = { ...ETAPE_SIMPLE, message_cle: 'stop_contact' }
    render(<ToucheMessageDialog etape={etape} open onOpenChange={onOpenChange} />)
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage)
      .toHaveBeenCalledWith(ETAPE_SIMPLE.id, 'stop_contact'))
    await screen.findByText(MESSAGE.message)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(openSpy).toHaveBeenCalledWith(MESSAGE.wa_url, '_blank', 'noopener')
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    openSpy.mockRestore()
  })
})

describe('L5S-212 — un seul doré dans la fenêtre : l’envoi', () => {
  it('la langue choisie se lit à son cadre, jamais en doré', async () => {
    render(<ToucheMessageDialog etape={ETAPE} open onOpenChange={() => {}} />)
    await screen.findByText(MESSAGE.message)
    const dores = () => [...document.querySelectorAll('button')]
      .filter((b) => /(^| )bg-primary( |$)/.test(b.className)).map((b) => b.textContent.trim())
    expect(dores()).toEqual(['Ouvrir WhatsApp'])
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    await screen.findByText(MESSAGE_DARIJA.message)
    expect(screen.getByRole('button', { name: 'Darija' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Darija' })).toHaveClass('border-foreground')
    expect(dores()).toEqual(['Ouvrir WhatsApp'])
  })
})
