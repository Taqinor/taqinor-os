// Lane CAD-ROW3 — la ligne de touche : canaux, langues, messages. Étapes de
// départ = les touches du contrat COMMITTÉ `relance_etape_v2.json` (PACT10),
// jamais un objet retapé à la main.
import { describe, it, expect, vi, afterEach, onTestFinished } from 'vitest'
import { ligne } from '../../../test/relanceEtapeRowHarness'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import PanneauProposerVisite from './PanneauProposerVisite'
import { exempleContrat } from '../../../test/fixtures/contractSamples'



import { toastInfo } from '../../../lib/toast'

import crmApi from '../../../api/crmApi'

// La saisie « Fait » est gardée dans la session : chaque test repart à vide.
afterEach(() => window.sessionStorage.clear())

// Une réponse rangée derrière un groupe (« Pas joint », « Plus tard… ») ou derrière
// « Autre réponse » : on ouvre d'abord son groupe, puis on clique la réponse.
function cliquerDans(groupe, nom) {
  fireEvent.click(screen.getByRole('button', { name: groupe }))
  fireEvent.click(screen.getByRole('button', { name: nom }))
}

const TOUCHES = exempleContrat('crm', 'relance_etape_v2').results
const ETAPE_APPEL = TOUCHES.find((t) => t.canal === 'appel')
const ETAPE_WHATSAPP = TOUCHES.find((t) => t.canal === 'whatsapp')
const MESSAGE = exempleContrat('crm', 'relance_etape_message')
// Le WhatsApp du contrat est un message du SUIVI de proposition ; la prise de
// contact par message est le même WhatsApp rangé dans la cadence `contact`.
const ETAPE_CONTACT_MESSAGE = {
  ...ETAPE_WHATSAPP, cadence: 'contact', cle: '', libelle: 'Message d’identité',
}

afterEach(() => { cleanup(); vi.clearAllMocks(); window.sessionStorage.clear() })

describe('CAD63 — la réponse « ne parle que darija » sur la touche', () => {
  it('cochée, elle part AVEC la réponse et pose la langue sur la fiche', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ligne(ETAPE_APPEL, { onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /ne parle que darija/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(
      ETAPE_APPEL.id, { outcome: 'joint', langue: 'darija' }))
  })

  it('jamais cochée d’office, et absente pour un lead déjà en darija', () => {
    const { unmount } = ligne(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.getByRole('checkbox', { name: /ne parle que darija/ })).not.toBeChecked()
    unmount()
    window.sessionStorage.clear()
    ligne({ ...ETAPE_APPEL, lead_langue: 'darija' })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
  })

  it('n’apparaît qu’une fois le client JOINT : ni avant le choix, ni sur « Pas de réponse », « Refus »…', () => {
    ligne(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
    cliquerDans('Pas joint', 'Pas de réponse')
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Client refuse' }))
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
    cliquerDans('Plus tard…', 'À rappeler le…')
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Visite acceptée' }))
    expect(screen.getByTestId('ne-parle-que-darija')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    expect(screen.getByTestId('ne-parle-que-darija')).toBeInTheDocument()
  })

  it('jamais sur une TÂCHE (préparer le devis…), même avec une réponse « joint »', () => {
    ligne({ ...ETAPE_APPEL, cle: 'devis', libelle: 'Préparer et envoyer le devis (ou fixer un rappel)', cadence: 'generique' })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visite d’abord' }))
    expect(screen.queryByTestId('ne-parle-que-darija')).not.toBeInTheDocument()
  })

  it('la langue ne part pas si la case a été cochée puis la réponse changée pour « Pas de réponse »', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    ligne(ETAPE_APPEL, { onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /ne parle que darija/ }))
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalledWith(ETAPE_APPEL.id, { outcome: 'non_joint' }))
  })

  it('un refus serveur sur la langue s’affiche SOUS la case, avec le message exact', async () => {
    const erreur = { response: { status: 400, data: { erreurs: { langue: '« Langue du message » : « xx » n’est pas une langue de relance.' } } } }
    const onFait = vi.fn(() => Promise.reject(erreur))
    ligne(ETAPE_APPEL, { onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /ne parle que darija/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('erreur-langue')).toHaveTextContent('« Langue du message »')
  })
})

describe('CAD80 — « Appeler » ne fait plus perdre la note en cours', () => {
  const NOTE = 'Répond après 18 h, a déjà une offre concurrente'

  it('une note saisie puis un appel : la note est toujours là après remontage', () => {
    const { unmount } = ligne(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'), { target: { value: NOTE } })
    // L'appel part du panneau lui-même (la page peut se décharger ensuite).
    fireEvent.click(screen.getByRole('button', { name: /Appeler \(note gardée\)/ }))
    unmount()
    ligne(ETAPE_APPEL)
    // Le panneau « Fait » est rouvert, avec SA note.
    expect(screen.getByPlaceholderText('Note (optionnelle)')).toHaveValue(NOTE)
  })

  it('la touche enregistrée efface le brouillon', async () => {
    const onFait = vi.fn(() => Promise.resolve({}))
    const { unmount } = ligne(ETAPE_APPEL, { onFait })
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'), { target: { value: NOTE } })
    cliquerDans('Pas joint', 'Pas de réponse')
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait).toHaveBeenCalled())
    await waitFor(() => expect(window.sessionStorage.length).toBe(0))
    unmount()
    ligne(ETAPE_APPEL)
    expect(screen.queryByPlaceholderText('Note (optionnelle)')).not.toBeInTheDocument()
  })

  it('« Annuler » efface le brouillon (geste explicite de la commerciale)', () => {
    const { unmount } = ligne(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.change(screen.getByPlaceholderText('Note (optionnelle)'), { target: { value: NOTE } })
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    unmount()
    ligne(ETAPE_APPEL)
    expect(screen.queryByPlaceholderText('Note (optionnelle)')).not.toBeInTheDocument()
  })
})

describe('CAD81 — la langue du lead affichée avant de décrocher', () => {
  it('le badge de langue est rendu sur la ligne pour un lead darija', () => {
    ligne({ ...ETAPE_APPEL, lead_langue: 'darija' })
    const badge = screen.getByTestId('badge-langue')
    expect(badge).toHaveTextContent('Darija')
    expect(badge).toHaveAttribute('title', 'Langue du client : Darija')
  })

  it('un lead en français porte aussi sa langue (jamais un silence ambigu)', () => {
    ligne(ETAPE_APPEL)
    expect(screen.getByTestId('badge-langue')).toHaveTextContent('FR')
  })

  it('le badge est aussi sur la ligne compacte de la frise', () => {
    ligne({ ...ETAPE_APPEL, lead_langue: 'darija' }, { compact: true })
    expect(screen.getByTestId('badge-langue')).toHaveTextContent('Darija')
  })
})

describe('CAD78 — le script d’appel du fondateur est ENFIN affiché', () => {
  it('sur une touche d’appel scriptée, le script est visible sans modale et sans POST /whatsapp/', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE })
    const onOuvrirMessage = vi.fn()
    ligne(ETAPE_APPEL, { onOuvrirMessage })
    // La bulle est AU-DESSUS du bouton « Appeler », repliée par défaut.
    const bascule = screen.getByRole('button', { name: /Script d’appel/ })
    expect(bascule).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(bascule)
    expect(await screen.findByTestId('texte-touche-contenu')).toHaveTextContent(MESSAGE.message)
    // Lecture pure : le GET du rendu, jamais le POST qui journalise.
    expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(ETAPE_APPEL.id)
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    expect(onOuvrirMessage).not.toHaveBeenCalled()
    // Le bouton « Appeler » reste là, à côté du script.
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
  })

  it('une touche d’appel sans gabarit n’a pas de bulle de script', () => {
    ligne({ ...ETAPE_APPEL, template_cle: '' })
    expect(screen.queryByTestId('texte-touche')).not.toBeInTheDocument()
  })

  it('sur une touche e-mail, le bouton ne dit plus « WhatsApp » et n’ouvre plus la modale', async () => {
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE })
    const onOuvrirMessage = vi.fn()
    ligne({ ...ETAPE_WHATSAPP, canal: 'email' }, { onOuvrirMessage })
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^E-mail$/ }))
    expect(await screen.findByTestId('texte-touche-contenu')).toHaveTextContent(MESSAGE.message)
    expect(onOuvrirMessage).not.toHaveBeenCalled()
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
  })

  it('une touche WhatsApp garde son bouton WhatsApp (la modale d’aperçu)', () => {
    const onOuvrirMessage = vi.fn()
    // La touche WhatsApp du contrat n'a pas de numéro (CAD82 : bouton
    // désactivé) — on lui prête celui de la touche d'appel.
    const etape = {
      ...ETAPE_WHATSAPP,
      lead_telephone: ETAPE_APPEL.lead_telephone, lead_whatsapp: ETAPE_APPEL.lead_whatsapp,
    }
    ligne(etape, { onOuvrirMessage })
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    expect(onOuvrirMessage).toHaveBeenCalledWith(etape)
  })
})

describe('CAD101 — pièce reçue sur WhatsApp : le geste pour l’enregistrer', () => {
  const REPONSE = exempleContrat('crm', 'relance_piece_recue')

  it('le geste apparaît sur toute touche ouverte (appel, WhatsApp, même à venir), jamais en lecture seule', () => {
    const { unmount } = ligne(ETAPE_APPEL)
    expect(screen.getByRole('button', { name: /Pièce reçue/ })).toBeInTheDocument()
    unmount()
    const { unmount: u2 } = ligne(ETAPE_CONTACT_MESSAGE, { enAvance: true })
    expect(screen.getByRole('button', { name: /Pièce reçue/ })).toBeInTheDocument()
    u2()
    ligne(ETAPE_APPEL, { readOnly: true })
    expect(screen.queryByRole('button', { name: /Pièce reçue/ })).not.toBeInTheDocument()
  })

  it('le bouton est retiré du suivi après devis (appel ET message) et des tâches qui ne l’attendent pas', () => {
    const SUIVI_APPEL = { ...ETAPE_APPEL, cadence: 'apres_devis', cle: '', libelle: 'Appel de suivi' }
    const types = {
      suivi_message: ETAPE_WHATSAPP,
      suivi_appel: SUIVI_APPEL,
      question_prix: { ...ETAPE_APPEL, cle: '', libelle: 'Question de prix — préparer l’appel du fondateur (aucune offre avant sa décision)', cadence: 'generique' },
      devis_modifie: { ...ETAPE_APPEL, cle: 'devis_modifie', libelle: 'Préparer le devis modifié — rappeler le client', cadence: 'apres_devis' },
      decider_suite: { ...ETAPE_APPEL, cle: 'decider_suite', libelle: 'Décider la suite', cadence: 'generique' },
      // 17/11/2026 — visite, réveils, générique et relance des pièces.
      planifier: { ...ETAPE_APPEL, cle: 'planifier', libelle: 'planifier', cadence: 'generique' },
      debrief: { ...ETAPE_APPEL, cle: 'debrief', libelle: 'Débrief', cadence: 'apres_devis' },
      reveil_appel: { ...ETAPE_APPEL, cle: '', libelle: 'Réveil', cadence: 'reveil' },
      generique: { ...ETAPE_APPEL, cle: '', libelle: 'Rappeler le client (il l’a demandé)', cadence: 'generique' },
      pieces_recues: { ...ETAPE_WHATSAPP, cle: 'pieces_recues', libelle: 'Pièces reçues ?', cadence: 'generique' },
    }
    for (const [type, etape] of Object.entries(types)) {
      const { unmount } = ligne(etape)
      expect(screen.queryByRole('button', { name: /Pièce reçue/ }), type).not.toBeInTheDocument()
      unmount()
    }
    // … et il reste sur les types qui l'attendent (devis, dernier essai avant de chiffrer).
    for (const cle of ['devis', 'dernier_appel']) {
      const { unmount } = ligne({ ...ETAPE_APPEL, cle, libelle: cle, cadence: 'generique' })
      expect(screen.getByRole('button', { name: /Pièce reçue/ }), cle).toBeInTheDocument()
      unmount()
    }
  })

  it('« Facture » + Confirmer : la touche est close et l’étape « préparer le devis » annoncée', async () => {
    // L'horloge est calée sur la réponse du contrat : son étape suivante est à venir.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(REPONSE.prochaine_touche.due_at).getTime() - 60000 })
    onTestFinished(() => { vi.useRealTimers() })
    crmApi.enregistrerPieceRecue.mockResolvedValue({ data: REPONSE })
    const onPieceRecue = vi.fn()
    ligne(ETAPE_CONTACT_MESSAGE, { onPieceRecue })
    fireEvent.click(screen.getByRole('button', { name: /Pièce reçue/ }))
    expect(screen.getByTestId('suite-piece-recue'))
      .toHaveTextContent('l’étape « Préparer et envoyer le devis » est posée')
    // Confirmer reste bloqué tant que la pièce n'est pas choisie.
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Facture' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.enregistrerPieceRecue).toHaveBeenCalledWith(
      ETAPE_WHATSAPP.id, { type_piece: 'facture', note: undefined, fichier: undefined }))
    await waitFor(() => expect(onPieceRecue).toHaveBeenCalledWith(ETAPE_WHATSAPP.id, REPONSE))
    // La confirmation vient de LA RÉPONSE (`prochaine_touche`), jamais d'un calcul d'écran —
    // et elle NOMME l'étape (SUIVI E9) : plus jamais « prochain appel » pour une étape de
    // préparation du devis.
    expect(toastInfo).toHaveBeenCalledWith(
      expect.stringMatching(/^Étape suivante : « Préparer et envoyer le devis/))
  })

  it('un refus serveur s’affiche SOUS le panneau, avec le message exact', async () => {
    const erreur = { response: { status: 400, data: { erreurs: { etape: '« Pièce reçue » : cette touche est déjà traitée.' } } } }
    crmApi.enregistrerPieceRecue.mockRejectedValue(erreur)
    ligne(ETAPE_APPEL)
    fireEvent.click(screen.getByRole('button', { name: /Pièce reçue/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Adresse' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(await screen.findByTestId('erreur-piece-recue'))
      .toHaveTextContent('« Pièce reçue » : cette touche est déjà traitée.')
  })
})

describe('CAD82 — « Appeler » désactivé EXPLIQUÉ, préférence du client visible', () => {
  const PII = exempleContrat('crm', 'relance_etape_v2', 'exemple_pii_masquee').results[0]
  const ECRIT = exempleContrat('crm', 'relance_etape_v2', 'exemple_whatsapp_uniquement').results[0]

  it('numéro absent de la fiche : le bouton désactivé dit pourquoi (et WhatsApp aussi)', () => {
    // 2e touche du contrat : aucun numéro, coordonnées NON masquées.
    ligne(ETAPE_WHATSAPP)
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeDisabled()
    expect(screen.getByTestId('raison-appeler'))
      .toHaveTextContent('« Appeler » : aucun numéro de téléphone sur la fiche du lead.')
    // Garde symétrique : WhatsApp ne fait plus d'aller-retour vers une impasse.
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeDisabled()
    expect(screen.getByTestId('raison-whatsapp')).toHaveTextContent('« WhatsApp » : aucun numéro')
  })

  it('droits PII manquants : la raison nomme les droits, jamais « aucun numéro »', () => {
    ligne(PII)
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeDisabled()
    const raison = screen.getByTestId('raison-appeler')
    expect(raison).toHaveTextContent('numéro masqué')
    expect(raison).toHaveTextContent('client_pii_voir')
    expect(raison).not.toHaveTextContent('aucun numéro')
  })

  it('un numéro présent : aucun motif affiché', () => {
    ligne(ETAPE_APPEL)
    expect(screen.getByRole('button', { name: /Appeler/ })).not.toBeDisabled()
    expect(screen.queryByTestId('raison-appeler')).not.toBeInTheDocument()
    expect(screen.queryByTestId('raison-whatsapp')).not.toBeInTheDocument()
  })

  it('lead « WhatsApp uniquement » : la mention est visible sur la ligne', () => {
    ligne(ECRIT)
    expect(screen.getByTestId('preference-contact'))
      .toHaveTextContent('joint par écrit uniquement (WhatsApp)')
  })

  it('sans préférence posée, aucune mention', () => {
    ligne(ETAPE_APPEL)
    expect(screen.queryByTestId('preference-contact')).not.toBeInTheDocument()
  })
})

const RAISON_OPPOSE = 'Ce client ne veut plus être contacté : pas de message WhatsApp.'

describe('D-CHL5-61 — client qui ne veut plus être contacté : la ligne de touche', () => {
  const oppose = (etape) => ({ ...etape, lead_ne_plus_contacter: true })

  it('« WhatsApp » disparaît et la raison s’affiche ; « Appeler » reste', () => {
    ligne(oppose(ETAPE_WHATSAPP))
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
    expect(screen.getByTestId('raison-whatsapp')).toHaveTextContent(RAISON_OPPOSE)
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
  })

  it('client non opposé : « WhatsApp » reste, aucune raison', () => {
    ligne({ ...ETAPE_WHATSAPP, lead_ne_plus_contacter: false })
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.queryByText(RAISON_OPPOSE)).toBeNull()
  })

  it('« Proposer la visite » : le message prêt disparaît, la raison s’affiche, on peut toujours fixer', () => {
    render(<PanneauProposerVisite etape={oppose({ ...ETAPE_WHATSAPP, cadence: 'apres_devis' })} />)
    fireEvent.click(screen.getByRole('button', { name: /Proposer la visite|Fixer la visite/ }))
    expect(screen.queryByRole('button', { name: /Message visite prêt/ })).toBeNull()
    expect(screen.getByText(RAISON_OPPOSE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Planifier la visite/ })).toBeInTheDocument()
  })
})
