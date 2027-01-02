// CAD152 — le panneau d'appel guidé : le script SOUS LES YEUX pendant
// l'appel. Charges utiles = les exemples COMMITTÉS (PACT10) :
// `panneau_appel.json` (le panneau), `relance_etape_v2.json` (la touche),
// `relance_etape_message.json` (le script rendu) — jamais un objet retapé à
// la main.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import {
  exempleContrat, fichierContrat, reponseContrat,
} from '../../../test/fixtures/contractSamples'
import fieldLabels from '../workspace/fieldLabels'
import RelanceEtapeRow from './RelanceEtapeRow'
import PanneauScriptAppel from './PanneauScriptAppel'
import suiviApi from './suiviApi'
import * as guidance from './appelGuidance'
import {
  BANDEAU_PROFIL_SUPPOSE, MENTION_D7, CONSIGNE_ISSUE, ISSUE_EN_AVANCE,
  ORDRE_APPEL_1, scriptTouche, RAMADAN_PAS_DE_SOIR, decouperQuestion,
} from './appelGuidance'

vi.mock('../../../lib/toast', () => ({ toastInfo: vi.fn(), toastSuccess: vi.fn(), toastError: vi.fn() }))

vi.mock('../../../api/crmApi', () => ({
  default: {
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
    getPanneauAppel: vi.fn(),
    getRelanceEtapeMessage: vi.fn(),
    updateLead: vi.fn(),
    whatsappRelanceEtape: vi.fn(),
    journaliserMessageVisiteOuvert: vi.fn(),
  },
}))

import crmApi from '../../../api/crmApi'
import { toastInfo } from '../../../lib/toast'

const TOUCHES = exempleContrat('crm', 'relance_etape_v2').results
const ETAPE_APPEL = TOUCHES.find((t) => t.canal === 'appel')
const ETAPE_WHATSAPP = TOUCHES.find((t) => t.canal === 'whatsapp')
const MESSAGE = exempleContrat('crm', 'relance_etape_message')
const PANNEAU = exempleContrat('crm', 'panneau_appel')
const OCCUPATION = PANNEAU.champs_a_poser.find((q) => q.champ === 'occupation_jour')
// 24/09/2026 — ce que l'écran AFFICHE d'une question servie : le passage entre
// « … » seul (le préfixe « Question à l'appel : » ne se lit pas au client).
const QUESTION_OCCUPATION = decouperQuestion(OCCUPATION.question).question

afterEach(() => { cleanup(); vi.clearAllMocks(); window.sessionStorage.clear() })

function noop() {}

function ligne(etape = ETAPE_APPEL, props = {}) {
  return render(
    <RelanceEtapeRow
      etape={etape} onFait={noop} onSauter={noop} onReporter={noop}
      onOuvrirMessage={noop} {...props}
    />,
  )
}

function armer({ panneau = PANNEAU } = {}) {
  crmApi.getPanneauAppel.mockResolvedValue({ data: panneau })
  crmApi.getRelanceEtapeMessage.mockResolvedValue(reponseContrat('crm', 'relance_etape_message'))
}

describe('CAD152 — sur une touche d’appel, le script et les questions sans quitter la ligne', () => {
  it('la bascule « Script d’appel » déplie le script ET les questions encore à poser', async () => {
    armer()
    const onOuvrirMessage = vi.fn()
    ligne(ETAPE_APPEL, { onOuvrirMessage })
    const bascule = screen.getByRole('button', { name: /Script d’appel/ })
    expect(bascule).toHaveAttribute('aria-expanded', 'false')
    // Replié : rien n'est chargé (la file du jour ne paie aucune requête).
    expect(crmApi.getPanneauAppel).not.toHaveBeenCalled()
    fireEvent.click(bascule)
    expect(await screen.findByTestId('texte-touche-contenu')).toHaveTextContent(MESSAGE.message)
    await waitFor(() => expect(crmApi.getPanneauAppel).toHaveBeenCalledWith(ETAPE_APPEL.lead))
    // Le script est lu par le GET du rendu, jamais par le POST qui journalise.
    expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(ETAPE_APPEL.id)
    // La question servie (le help_text du champ, jamais réécrit ici — seulement
    // découpée : le passage entre « … »).
    expect(await screen.findByText(QUESTION_OCCUPATION)).toBeInTheDocument()
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    expect(onOuvrirMessage).not.toHaveBeenCalled()
  })

  it('Q5 — sans présence en journée : bandeau « profil supposé » et la question EN TÊTE', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    expect(bandeau).toHaveTextContent(BANDEAU_PROFIL_SUPPOSE)
    expect(within(bandeau).getByText(QUESTION_OCCUPATION)).toBeInTheDocument()
    // La question n'est pas répétée dans la liste ordonnée qui suit.
    expect(screen.getAllByTestId('question-appel-occupation_jour')).toHaveLength(1)
  })

  it('présence déjà renseignée : ni bandeau, ni question — elle est RELUE, pas reposée', async () => {
    armer({ panneau: exempleContrat('crm', 'panneau_appel', 'exemple_tout_repondu') })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('aucune-question')).toBeInTheDocument()
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
  })

  it('la mention D7 est affichée : orientation et ombrage ne font pas le chiffre', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('mention-d7')).toHaveTextContent(MENTION_D7)
  })
})

describe('CAD152 — une réponse écrit le champ, par le chemin de la fiche', () => {
  it('un choix PATCH la fiche, recharge le panneau et affiche le score recalculé par le serveur', async () => {
    armer()
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead, score: 64 } })
    const onOuvrirMessage = vi.fn()
    ligne(ETAPE_APPEL, { onOuvrirMessage })
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    fireEvent.click(within(bandeau).getByRole('button', { name: OCCUPATION.choix[0].libelle }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { occupation_jour: OCCUPATION.choix[0].valeur }))
    expect(await screen.findByTestId('score-recalcule')).toHaveTextContent('64/100')
    // La question répondue disparaît parce que le SERVEUR le dit : relecture.
    await waitFor(() => expect(crmApi.getPanneauAppel).toHaveBeenCalledTimes(2))
    // Garde-fou : aucun envoi, aucune activité « WhatsApp ouvert ».
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
    expect(crmApi.journaliserMessageVisiteOuvert).not.toHaveBeenCalled()
    expect(onOuvrirMessage).not.toHaveBeenCalled()
  })

  it('un refus du serveur s’affiche SOUS le champ, en le nommant', async () => {
    armer()
    crmApi.updateLead.mockRejectedValue({
      response: { status: 400, data: { occupation_jour: ['« xx » n’est pas un choix valide.'] } },
    })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    fireEvent.click(within(bandeau).getByRole('button', { name: OCCUPATION.choix[1].libelle }))
    const erreur = await screen.findByTestId('erreur-question-occupation_jour')
    expect(erreur).toHaveTextContent(`« ${OCCUPATION.libelle} » : « xx » n’est pas un choix valide.`)
  })

  it('une saisie libre à la française est NORMALISÉE ; une saisie illisible est refusée en nommant le champ', async () => {
    // Même forme que le contrat : l'entrée « nombre » de l'exemple, posée
    // sur la PREMIÈRE étape de l'appel (la facture).
    const libre = PANNEAU.champs_a_poser.find((q) => q.nature === 'nombre')
    const facture = {
      ...libre, champ: 'facture_hiver', section: 'energie', libelle: 'Facture mensuelle', question: '',
    }
    armer({ panneau: { ...PANNEAU, champs_a_poser: [facture], prefill: { occupation_jour: 'present' } } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead, score: 40 } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const question = await screen.findByTestId('question-appel-facture_hiver')
    const champ = within(question).getByRole('textbox')
    fireEvent.change(champ, { target: { value: 'beaucoup' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByTestId('erreur-question-facture_hiver'))
      .toHaveTextContent('« Facture mensuelle » : « beaucoup » n’est pas un nombre.')
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    fireEvent.change(champ, { target: { value: '1 200,50' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    // CSV15 — le montant part AVEC sa période (« 1 mois » affiché par défaut).
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { facture_hiver: '1200.50', facture_periodicite: 'mensuelle' }))
  })

  it('CSV15 — résidentiel : « 2 mois » envoie la période avec le montant (la fiche lira la moitié)', async () => {
    const libre = PANNEAU.champs_a_poser.find((q) => q.nature === 'nombre')
    const facture = {
      ...libre, champ: 'facture_hiver', section: 'energie', libelle: 'Facture mensuelle', question: '',
    }
    armer({ panneau: { ...PANNEAU, champs_a_poser: [facture], prefill: { occupation_jour: 'present' } } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead, score: 40 } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const question = await screen.findByTestId('question-appel-facture_hiver')
    // Le bouton dit la période : « 1 mois » est visiblement choisi par défaut.
    expect(within(question).getByRole('button', { name: '1 mois' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(within(question).getByRole('textbox'), { target: { value: '1 400' } })
    fireEvent.click(within(question).getByRole('button', { name: '2 mois' }))
    expect(within(question).getByRole('button', { name: '2 mois' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { facture_hiver: '1400', facture_periodicite: 'bimestrielle' }))
  })

  it('CSV16 — « Non » à l’été écrit aussi la facture d’été égale à l’hiver ; sans facture d’hiver, seul « Non » part', async () => {
    const ete = PANNEAU.champs_a_poser.find((q) => q.nature === 'choix')
    const question = {
      ...ete, champ: 'ete_differente', section: 'energie', libelle: 'L’été est différent de l’hiver ?',
      question: 'Question à l’appel : « L’été, votre facture d’électricité change-t-elle beaucoup par rapport à l’hiver ? »',
      choix: [{ valeur: true, libelle: 'Oui' }, { valeur: false, libelle: 'Non' }],
    }
    armer({ panneau: { ...PANNEAU, champs_a_poser: [question], prefill: { facture_hiver: 900 } } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bloc = await screen.findByTestId('question-appel-ete_differente')
    expect(bloc).toHaveTextContent('change-t-elle beaucoup par rapport à l’hiver')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Non' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { ete_differente: false, facture_ete: 900 }))
    cleanup()
    vi.clearAllMocks()
    armer({ panneau: { ...PANNEAU, champs_a_poser: [question], prefill: {} } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    fireEvent.click(within(await screen.findByTestId('question-appel-ete_differente'))
      .getByRole('button', { name: 'Non' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { ete_differente: false }))
    cleanup()
    vi.clearAllMocks()
    armer({ panneau: { ...PANNEAU, champs_a_poser: [question], prefill: { facture_hiver: 900 } } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    fireEvent.click(within(await screen.findByTestId('question-appel-ete_differente'))
      .getByRole('button', { name: 'Oui' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { ete_differente: true }))
  })

  it('CSV15 — la facture d’été porte aussi sa période ; un lead pro n’a pas de sélecteur de période', async () => {
    const libre = PANNEAU.champs_a_poser.find((q) => q.nature === 'nombre')
    const ete = {
      ...libre, champ: 'facture_ete', section: 'energie', libelle: 'Facture d’été', question: '',
    }
    armer({ panneau: { ...PANNEAU, champs_a_poser: [ete], prefill: { occupation_jour: 'present' } } })
    crmApi.updateLead.mockResolvedValue({ data: { id: ETAPE_APPEL.lead } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const question = await screen.findByTestId('question-appel-facture_ete')
    fireEvent.change(within(question).getByRole('textbox'), { target: { value: '900' } })
    fireEvent.click(within(question).getByRole('button', { name: '2 mois' }))
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      ETAPE_APPEL.lead, { facture_ete: '900', facture_periodicite: 'bimestrielle' }))
    cleanup()
    armer({ panneau: exempleContrat('crm', 'panneau_appel', 'exemple_commercial') })
    render(<PanneauScriptAppel mode="fiche" leadId={1} />)
    await screen.findByTestId('questions-appel')
    expect(screen.queryByTestId('periode-facture_hiver')).not.toBeInTheDocument()
  })
})

describe('CAD152 — « Appeler » ouvre le panneau AVANT de composer', () => {
  it('le bouton déplie le panneau (jamais un tel: nu) ; on compose depuis le panneau', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /^Appeler$/ }))
    expect(screen.getByRole('button', { name: /Script d’appel/ })).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('button', { name: /Composer le numéro/ })).toBeInTheDocument()
  })

  it('sur une touche WhatsApp aussi, « Appeler » ouvre le panneau — sans le texte WhatsApp comme script', async () => {
    armer()
    const etape = { ...ETAPE_WHATSAPP, lead_telephone: ETAPE_APPEL.lead_telephone }
    ligne(etape)
    // Replié et absent tant qu'on n'appelle pas (le panneau est gaté appel).
    expect(screen.queryByTestId('panneau-script-appel')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Appeler$/ }))
    expect(await screen.findByTestId('questions-appel')).toBeInTheDocument()
    expect(screen.queryByTestId('texte-touche')).not.toBeInTheDocument()
    expect(crmApi.getRelanceEtapeMessage).not.toHaveBeenCalled()
  })

  it('« Saisir l’issue » mène aux réponses EXISTANTES de la touche (CKP4)', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('consigne-issue')).toHaveTextContent(CONSIGNE_ISSUE)
    fireEvent.click(screen.getByRole('button', { name: /Saisir l’issue/ }))
    // Le panneau « Fait » de la ligne, avec son vocabulaire (jamais refait ici) :
    // « Pas joint » range Pas de réponse et Répondeur.
    fireEvent.click(screen.getByRole('button', { name: 'Pas joint' }))
    expect(screen.getByRole('button', { name: 'Pas de réponse' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Répondeur' })).toBeInTheDocument()
  })

  it('touche À VENIR (CAD44, SUIVI-BLOCAGE 30/09/2026) : le panneau reste ouvert ET l’issue d’un appel passé en avance se saisit', async () => {
    armer()
    ligne(ETAPE_APPEL, { enAvance: true })
    fireEvent.click(screen.getByRole('button', { name: /^Appeler$/ }))
    expect(await screen.findByTestId('consigne-issue')).toHaveTextContent(ISSUE_EN_AVANCE)
    const bouton = screen.getByRole('button', { name: /Saisir l’issue/ })
    expect(bouton).not.toBeDisabled()
    fireEvent.click(bouton)
    // Le panneau « Fait » s'ouvre bien sur une touche à venir, et DIT que la
    // réponse sera datée d'aujourd'hui.
    expect(screen.getByRole('button', { name: 'Pas joint' })).toBeInTheDocument()
    expect(screen.getByTestId('reponse-en-avance')).toHaveTextContent(/traitée en avance/)
  })
})

describe('CAD152 — sur la fiche : le panneau déplié, l’accroche servie par le contrat', () => {
  it('mode fiche : accroche de la prochaine touche, et une réponse prévient la fiche', async () => {
    armer()
    crmApi.updateLead.mockResolvedValue({ data: { id: PANNEAU.lead_id, score: 51 } })
    const onLeadEcrit = vi.fn()
    const onComposer = vi.fn()
    render(
      <PanneauScriptAppel
        mode="fiche" leadId={PANNEAU.lead_id} telephone="0612345678"
        onComposer={onComposer} onLeadEcrit={onLeadEcrit}
      />,
    )
    expect(await screen.findByTestId('script-accroche')).toHaveTextContent(PANNEAU.script.message)
    fireEvent.click(screen.getByRole('button', { name: /Composer le numéro/ }))
    expect(onComposer).toHaveBeenCalled()
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    fireEvent.click(within(bandeau).getByRole('button', { name: OCCUPATION.choix[2].libelle }))
    await waitFor(() => expect(onLeadEcrit).toHaveBeenCalledWith({ id: PANNEAU.lead_id, score: 51 }))
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CAD153 — T9 : les tests qui FIGENT le script guidé (moitié écran ; la moitié
// serveur est `apps/crm/tests_cad153_script_guide.py`).
// ════════════════════════════════════════════════════════════════════════════

// `docs/crm/messages_meryem.md`, localisé depuis la racine du dépôt que la
// fixture de contrat sait déjà trouver (…/backend/django_core/apps/crm/…).
// C'est une DOC (la source des textes), jamais du code source.
const RACINE = join(fichierContrat('crm', 'panneau_appel'), '..', '..', '..', '..', '..', '..')
const MESSAGES = readFileSync(join(RACINE, 'docs', 'crm', 'messages_meryem.md'), 'utf8')
  .replace(/\r\n/g, '\n').split('\n')

/** Les lignes `CLE : texte` de la section « Panneau d'appel — consignes
 *  d'écran » du fichier source. */
function consignesDEcran() {
  const debut = MESSAGES.findIndex((l) => l.startsWith('## Panneau d\'appel — consignes d\'écran'))
  expect(debut, 'section des consignes du panneau absente de messages_meryem.md').toBeGreaterThanOrEqual(0)
  const out = {}
  for (const ligne of MESSAGES.slice(debut + 1)) {
    if (ligne.startsWith('#')) break
    const trouve = /^([A-Z][A-Z0-9_]*) : (.*)$/.exec(ligne)
    if (trouve) out[trouve[1]] = trouve[2].trim()
  }
  return out
}

//: Les consignes d'écran livrées par CAD152 (les tâches suivantes en ajoutent :
//: la section les porte toutes, la garde les compare toutes).
const CONSIGNES_CAD152 = [
  'MENTION_D7', 'BANDEAU_PROFIL_SUPPOSE', 'EXPLICATION_PROFIL_SUPPOSE',
  'CONSIGNE_ISSUE', 'ISSUE_EN_AVANCE', 'AUCUNE_QUESTION',
]

//: Les cinq touches d'appel qui n'avaient AUCUN script (Appel 4, Appel 6,
//: suivis J2/J7/J11) — la moitié serveur prouve leur `template_cle`.
const CINQ_TOUCHES = [
  ['contact', 'repondeur'], ['contact', 'appel_dernier'],
  ['apres_devis', 'appel_suivi_j2'], ['apres_devis', 'appel_suivi_j7'],
  ['apres_devis', 'appel_suivi_j11'],
]

describe('CAD153 — les textes du panneau sont ceux du fichier source', () => {
  it('chaque consigne d’écran est re-dérivée de messages_meryem.md, mot pour mot', () => {
    const source = consignesDEcran()
    for (const cle of CONSIGNES_CAD152) expect(source, cle).toHaveProperty(cle)
    for (const [cle, texte] of Object.entries(source)) {
      expect(guidance[cle], `${cle} absent de appelGuidance.js`).toBe(texte)
    }
  })

  it('aucune consigne d’écran ne porte un chiffre ni un crochet', () => {
    for (const [cle, texte] of Object.entries(consignesDEcran())) {
      expect(texte, cle).not.toMatch(/[0-9٠-٩۰-۹]/)
      expect(texte, cle).not.toMatch(/[[\]]/)
    }
  })
})

describe('CAD153 — chaque touche d’appel a son script, sur la ligne', () => {
  it('les cinq touches sans script d’avant CAD67/CAD98 affichent leur titre et leur texte', async () => {
    crmApi.getPanneauAppel.mockResolvedValue({ data: PANNEAU })
    crmApi.getRelanceEtapeMessage.mockResolvedValue(reponseContrat('crm', 'relance_etape_message'))
    for (const [cadence, cle] of CINQ_TOUCHES) {
      const titre = scriptTouche(cle)?.titre
      expect(titre, cle).toBeTruthy()
      const { unmount } = ligne({ ...ETAPE_APPEL, cadence, template_cle: cle })
      fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
      expect(await screen.findByText(titre)).toBeInTheDocument()
      expect(await screen.findByTestId('texte-touche-contenu')).toHaveTextContent(MESSAGE.message)
      unmount()
    }
    expect(crmApi.whatsappRelanceEtape).not.toHaveBeenCalled()
  })
})

describe('CAD153 — tout champ que le panneau écrit est déclaré à l’écran (fieldLabels)', () => {
  it('chaque colonne des étapes (appel, rappel, agricole, pro) a son libellé', () => {
    const champs = [
      ...ORDRE_APPEL_1, ...guidance.ORDRE_AGRICOLE, ...guidance.ORDRE_PRO,
    ].flatMap((e) => e.champs)
    expect(champs.length).toBeGreaterThan(0)
    for (const champ of champs) {
      expect(fieldLabels[champ], `${champ} absent de fieldLabels.js`).toBeTruthy()
      expect(fieldLabels[champ].label.trim().length, champ).toBeGreaterThan(0)
    }
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CAD155 — pendant le Ramadan, l'appel du soir n'existe pas : le panneau le dit
// ════════════════════════════════════════════════════════════════════════════
describe('CAD155 — la fenêtre RÉELLE du jour, lue du moteur', () => {
  /** « HH:MM » → minutes. */
  const minutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number)
    return h * 60 + m
  }

  it('en période de Ramadan saisie, le panneau annonce 10 h-14 h et ne propose aucun créneau du soir', async () => {
    const RAMADAN = exempleContrat('crm', 'panneau_appel', 'exemple_ramadan')
    armer({ panneau: RAMADAN })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('fenetre-plage')).toHaveTextContent('10:00–14:00')
    expect(screen.getByTestId('ramadan-pas-de-soir')).toHaveTextContent(RAMADAN_PAS_DE_SOIR)
    const creneaux = screen.getAllByTestId('creneau-propose').map((c) => c.textContent)
    expect(creneaux).toEqual(['10:00–14:00'])
    // Aucun créneau ne déborde de la fenêtre servie (donc aucun créneau du soir).
    const fin = minutes(RAMADAN.fenetre_du_jour.fin)
    for (const creneau of creneaux) {
      const [debut, finCreneau] = creneau.split('–')
      expect(minutes(debut)).toBeLessThan(fin)
      expect(minutes(finCreneau)).toBeLessThanOrEqual(fin)
    }
  })

  it('un vendredi ordinaire : la pause de la prière découpe la fenêtre en deux créneaux', async () => {
    const vendredi = exempleContrat('crm', 'panneau_appel', 'exemple_sans_cadence_active').fenetre_du_jour
    armer({ panneau: { ...PANNEAU, fenetre_du_jour: vendredi } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('fenetre-plage'))
      .toHaveTextContent(`${vendredi.debut}–${vendredi.fin} (pause ${vendredi.pause.debut}–${vendredi.pause.fin})`)
    expect(screen.getAllByTestId('creneau-propose').map((c) => c.textContent)).toEqual([
      `${vendredi.debut}–${vendredi.pause.debut}`, `${vendredi.pause.fin}–${vendredi.fin}`,
    ])
    expect(screen.queryByTestId('ramadan-pas-de-soir')).not.toBeInTheDocument()
  })

  it('un jour non ouvré : aucun créneau proposé, le panneau le dit', async () => {
    armer({ panneau: exempleContrat('crm', 'panneau_appel', 'exemple_tout_repondu') })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('jour-non-appelable')).toBeInTheDocument()
    expect(screen.queryAllByTestId('creneau-propose')).toHaveLength(0)
  })

  it('horaire illisible côté serveur (null) : le panneau ne dit rien de l’horaire, jamais un supposé', async () => {
    armer({ panneau: { ...PANNEAU, fenetre_du_jour: null } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('mention-d7')).toBeInTheDocument()
    expect(screen.queryByTestId('fenetre-du-jour')).not.toBeInTheDocument()
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CAD157 — dire à l'écran ce qui n'est PAS compté
// ════════════════════════════════════════════════════════════════════════════
describe('CAD157 — les quatre cas « pas compté » affichent leur mention', () => {
  it('D7, charges futures, tranche ONEE et équipement déclaré sans grandeur — aucun calcul touché', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bloc = await screen.findByTestId('non-compte')
    // 1. Orientation, inclinaison, ombrage (décision D7).
    expect(within(bloc).getByTestId('mention-d7')).toHaveTextContent(guidance.MENTION_D7)
    expect(guidance.MENTION_D7).toContain('inclinaison')
    // 2. Charges futures cochées sur le site.
    expect(within(bloc).getByTestId('non-compte-futures-charges'))
      .toHaveTextContent(guidance.NON_COMPTE_FUTURES_CHARGES)
    // 3. Tranche ONEE, texte libre qu'aucun calcul ne lit.
    expect(within(bloc).getByTestId('non-compte-tranche-onee'))
      .toHaveTextContent(guidance.NON_COMPTE_TRANCHE_ONEE)
    // 4. Équipement déclaré sans sa grandeur : le DRAPEAU SERVI décide, et le
    //    champ qui manque est nommé par son libellé d'écran.
    const clim = within(bloc).getByTestId('non-compte-equipement-clim')
    expect(clim).toHaveTextContent('Climatisation : pas compté dans le chiffre')
    expect(clim).toHaveTextContent(fieldLabels.equip_clim_kw.label)
    expect(clim).toHaveTextContent('photo de la plaque pour que ce soit compté')
    expect(within(bloc).getByTestId('non-compte-equipement-chauffe_eau'))
      .toHaveTextContent(fieldLabels.equip_chauffe_eau_kw.label)
    // Une couche comptée, ou un équipement non déclaré : aucune mention.
    expect(within(bloc).queryByTestId('non-compte-equipement-piscine')).not.toBeInTheDocument()
    expect(within(bloc).queryByTestId('non-compte-equipement-ve')).not.toBeInTheDocument()
    // Aucun calcul modifié : l'affichage n'écrit rien.
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('mentionEquipementNonCompte : une grandeur qui n’est pas une puissance ne parle pas de plaque', () => {
    const ve = { cle: 've', libelle: 'Véhicule électrique', declare: true, compte_dans_etude: false,
      champs_manquants: ['equip_ve_km_semaine'] }
    const texte = guidance.mentionEquipementNonCompte(ve, (c) => fieldLabels[c].label)
    expect(texte).toContain(fieldLabels.equip_ve_km_semaine.label)
    expect(texte).not.toContain('plaque')
    expect(guidance.mentionEquipementNonCompte({ ...ve, compte_dans_etude: true })).toBeNull()
    expect(guidance.mentionEquipementNonCompte({ ...ve, declare: false })).toBeNull()
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CAD175 — seconde livraison : agricole (pompage) et industriel
// ════════════════════════════════════════════════════════════════════════════
describe('CAD175 — le bon jeu de questions, et aucune estimation chiffrée', () => {
  // Les entrées sont construites À PARTIR de celles du contrat (même forme),
  // seul l'ÉTAT (quelles colonnes restent à poser) est posé par le test.
  const AGRICOLE = exempleContrat('crm', 'panneau_appel', 'exemple_sans_cadence_active')
  const nombre = AGRICOLE.champs_a_poser[0]
  const entree = (champ, extra = {}) => ({
    ...nombre, champ, libelle: fieldLabels[champ]?.label ?? champ, question: '', ...extra,
  })
  const occupationServie = PANNEAU.champs_a_poser.find((q) => q.champ === 'occupation_jour')

  /** Une estimation chiffrée : un nombre accolé à une unité d'argent,
   *  d'énergie ou à un pourcentage. */
  const ESTIMATION = /\d[\d\s.,]*\s*(MAD|DH|dirhams?|%|kWh)/i

  it('lead agricole (AGR418) : énergie → eau → heures/distance → irrigation, les consignes à noter, le garde-fou carburant — aucun chiffre', async () => {
    armer({
      panneau: {
        ...AGRICOLE,
        champs_a_poser: [
          occupationServie, entree('butane_bouteilles_jour'), entree('carburant_prix_unitaire_mad'),
          entree('debit_forage_m3h'), ...AGRICOLE.champs_a_poser, entree('irrigation_methode'),
        ],
      },
    })
    render(<PanneauScriptAppel mode="fiche" leadId={AGRICOLE.lead_id} />)
    const liste = await screen.findByTestId('questions-appel')
    const posees = [...liste.querySelectorAll('[data-testid^="question-appel-"]')]
      .map((n) => n.getAttribute('data-testid').replace('question-appel-', ''))
    // `pompe_alim_actuelle` (butane) est déjà sur la fiche : bouteilles/jour
    // ouvre l'étape, le prix payé la complète.
    expect(posees).toEqual([
      'butane_bouteilles_jour', 'debit_forage_m3h', 'pompage_heures_jour', 'irrigation_methode',
    ])
    // Une colonne sans question écrite se lit avec le libellé de la FICHE.
    expect(within(liste).getByText(fieldLabels.butane_bouteilles_jour.label)).toBeInTheDocument()
    // La présence à la maison n'est pas une question de pompage.
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
    expect(screen.getByTestId('a-noter')).toHaveTextContent(guidance.A_NOTER_FORCE_MOTRICE)
    const gardeFous = screen.getAllByTestId('garde-fou-segment').map((n) => n.textContent)
    expect(gardeFous).toEqual([guidance.SANS_CHIFFRE_AU_TELEPHONE, guidance.CARBURANT_DECLARE_SEUL])
    expect(screen.getByTestId('panneau-script-appel').textContent).not.toMatch(ESTIMATION)
  })

  it('lead industriel (CIQ420) : cinq étapes servies par le contrat — jamais la présence, aucun chiffre', async () => {
    const INDUSTRIEL = exempleContrat('crm', 'panneau_appel', 'exemple_industriel')
    armer({ panneau: INDUSTRIEL })
    render(<PanneauScriptAppel mode="fiche" leadId={INDUSTRIEL.lead_id} />)
    const liste = await screen.findByTestId('questions-appel')
    const posees = [...liste.querySelectorAll('[data-testid^="question-appel-"]')]
      .map((n) => n.getAttribute('data-testid').replace('question-appel-', ''))
    // CSV2 — l'étape facture sert les DEUX saisies (kWh d'abord, dirhams à côté).
    expect(posees).toEqual([
      'conso_mensuelle_kwh', 'facture_hiver', 'compteur_puissance_kva', 'secteur_industriel',
      'type_surface', 'decideur',
    ])
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
    expect(screen.getByTestId('a-noter')).toHaveTextContent(guidance.A_NOTER_PROCESS)
    expect(screen.getAllByTestId('garde-fou-segment').map((n) => n.textContent))
      .toEqual([guidance.SANS_CHIFFRE_AU_TELEPHONE])
    expect(screen.getByTestId('panneau-script-appel').textContent).not.toMatch(ESTIMATION)
  })

  it('une réponse agricole s’écrit par le chemin de la fiche, normalisée', async () => {
    armer({ panneau: { ...AGRICOLE, champs_a_poser: [entree('debit_forage_m3h')] } })
    crmApi.updateLead.mockResolvedValue({ data: { id: AGRICOLE.lead_id, score: 30 } })
    render(<PanneauScriptAppel mode="fiche" leadId={AGRICOLE.lead_id} />)
    const question = await screen.findByTestId('question-appel-debit_forage_m3h')
    fireEvent.change(within(question).getByRole('textbox'), { target: { value: '7,5' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(AGRICOLE.lead_id, { debit_forage_m3h: '7.5' }))
  })
})

// ════════════════════════════════════════════════════════════════════════════
// AGR418 — le script agricole réécrit, nourri de `exemple_agricole` (contrat
// panneau_appel.json, sortie RÉELLE du serveur AGR407).
// ════════════════════════════════════════════════════════════════════════════
describe('AGR418 — script d’appel agricole en cinq étapes', () => {
  const EXEMPLE_AGRICOLE = exempleContrat('crm', 'panneau_appel', 'exemple_agricole')
  const DEVIS_AUTO_AGRICOLE = exempleContrat('crm', 'devis_auto_pret', 'exemple_agricole')

  const posees = async () => {
    const liste = await screen.findByTestId('questions-appel')
    return [...liste.querySelectorAll('[data-testid^="question-appel-"]')]
      .map((n) => n.getAttribute('data-testid').replace('question-appel-', ''))
  }

  it('une étape déjà répondue est sautée (énergie, eau, besoin pré-remplis)', async () => {
    armer({ panneau: EXEMPLE_AGRICOLE })
    render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
    expect(await posees()).toEqual([
      'butane_bouteilles_jour', 'debit_forage_m3h', 'pompe_actuelle_debit_m3h', 'irrigation_methode',
    ])
    expect(screen.queryByTestId('question-appel-besoin_eau_m3j')).not.toBeInTheDocument()
    expect(screen.queryByTestId('question-appel-source_eau')).not.toBeInTheDocument()
  })

  it('CSV17 — la HMT porte sa consigne quand le client ne la connaît pas ; la phase de la pompe a deux choix', async () => {
    const hmt = EXEMPLE_AGRICOLE.champs_a_poser.find((q) => q.champ === 'pompe_hmt_m')
    const phase = EXEMPLE_AGRICOLE.champs_a_poser.find((q) => q.champ === 'raccordement')
    expect(hmt).toBeTruthy()
    expect(phase.choix.map((c) => c.valeur)).toEqual(['monophase', 'triphase'])
    armer({ panneau: { ...EXEMPLE_AGRICOLE, champs_a_poser: [hmt] } })
    render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
    expect(await screen.findByTestId('consigne-hmt-inconnue'))
      .toHaveTextContent(guidance.CONSIGNE_HMT_INCONNUE)
  })

  it('aucune clé d’économie n’est rendue, aucun chiffre d’économie', async () => {
    armer({ panneau: EXEMPLE_AGRICOLE })
    render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
    await screen.findByTestId('questions-appel')
    expect(screen.getByTestId('panneau-script-appel').textContent)
      .not.toMatch(/\d[\d\s.,]*\s*(MAD|DH|dirhams?|%|kWh)/i)
  })

  it('visite requise (devis_auto servi) : la proposition de visite apparaît, avec son message', async () => {
    armer({ panneau: EXEMPLE_AGRICOLE })
    crmApi.getLead = vi.fn(() => Promise.resolve({ data: DEVIS_AUTO_AGRICOLE }))
    try {
      render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
      const bloc = await screen.findByTestId('visite-point-eau')
      expect(bloc).toHaveTextContent(guidance.VISITE_POINT_EAU_TITRE)
      for (const motif of DEVIS_AUTO_AGRICOLE.devis_auto.visite_point_eau_avant_devis.motifs) {
        expect(bloc).toHaveTextContent(motif)
      }
      expect(within(bloc).getByRole('button', { name: /Proposer la visite/ })).toBeInTheDocument()
    } finally {
      delete crmApi.getLead
    }
  })

  it('AGR536 — une objection agricole s’affiche (et jamais chez un résidentiel)', async () => {
    armer({ panneau: EXEMPLE_AGRICOLE })
    const { unmount } = render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
    const objection = await screen.findByTestId('objection-objection_debit_forage')
    expect(objection).toHaveTextContent(guidance.OBJECTION_DEBIT_FORAGE.reponse)
    expect(screen.getByTestId('objection-objection_loi_8221')).toBeInTheDocument()
    unmount()
    armer({ panneau: PANNEAU })
    render(<PanneauScriptAppel mode="fiche" leadId={PANNEAU.lead_id} />)
    await screen.findByTestId('objections-appel')
    expect(screen.queryByTestId('objection-objection_debit_forage')).not.toBeInTheDocument()
  })

  it('visite non requise : aucune proposition', async () => {
    armer({ panneau: EXEMPLE_AGRICOLE })
    crmApi.getLead = vi.fn(() => Promise.resolve({
      data: { devis_auto: { visite_point_eau_avant_devis: { requise: false, motifs: [] } } },
    }))
    try {
      render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
      await screen.findByTestId('questions-appel')
      await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
      expect(screen.queryByTestId('visite-point-eau')).not.toBeInTheDocument()
    } finally {
      delete crmApi.getLead
    }
  })

  it('mois d’irrigation : douze boutons à cocher, « Enregistrer » écrit la liste', async () => {
    const mois = EXEMPLE_AGRICOLE.champs_a_poser.find((q) => q.champ === 'mois_irrigation')
    armer({ panneau: { ...EXEMPLE_AGRICOLE, champs_a_poser: [mois], prefill: {} } })
    crmApi.updateLead.mockResolvedValue({ data: { id: EXEMPLE_AGRICOLE.lead_id } })
    render(<PanneauScriptAppel mode="fiche" leadId={EXEMPLE_AGRICOLE.lead_id} />)
    const question = await screen.findByTestId('question-appel-mois_irrigation')
    const groupe = within(question).getByRole('group')
    expect(within(groupe).getAllByRole('button')).toHaveLength(12)
    fireEvent.click(within(groupe).getByRole('button', { name: 'Juillet' }))
    fireEvent.click(within(groupe).getByRole('button', { name: 'Mai' }))
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    fireEvent.click(within(question).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(EXEMPLE_AGRICOLE.lead_id, { mois_irrigation: [5, 7] }))
  })
})

// ════════════════════════════════════════════════════════════════════════════
// Décision fondateur du 24/09/2026 — revue des questions d'appel : plus de
// question « abonnement et entretien du compteur » (CAD168 retiré), plus de
// question ni de flux « propriétaire ou locataire » (Q8/Q19 retirés), et la
// question s'affiche SEULE, sa remarque interne en retrait.
// ════════════════════════════════════════════════════════════════════════════
describe('24/09/2026 — les questions retirées ne s’affichent plus', () => {
  it('résidentiel, appel 1 : ni lignes fixes de la facture, ni flux locataire', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('questions-appel')).toBeInTheDocument()
    expect(screen.queryByTestId('question-charges-fixes')).not.toBeInTheDocument()
    expect(screen.queryByTestId('flux-locataire')).not.toBeInTheDocument()
    expect(screen.queryByText(/abonnement et l'entretien du compteur/)).not.toBeInTheDocument()
  })

  it('touche de rappel, client déjà noté locataire : aucun flux locataire, aucun bouton propriétaire', async () => {
    // Le panneau du contrat porte une touche de RAPPEL (`appel_j2`) : c'est là
    // que « propriétaire ou locataire » se posait avant la décision.
    armer({ panneau: { ...PANNEAU, prefill: { ...PANNEAU.prefill, ownership: 'locataire' } } })
    render(<PanneauScriptAppel mode="fiche" leadId={1} />)
    expect(await screen.findByText('Questions du rappel')).toBeInTheDocument()
    expect(screen.queryByTestId('question-appel-ownership')).not.toBeInTheDocument()
    expect(screen.queryByTestId('flux-locataire')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /propriétaire/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/locataire/i)).not.toBeInTheDocument()
  })

  it('la question s’affiche seule : le passage entre « … », jamais le préfixe « Question à l’appel »', async () => {
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const question = await screen.findByTestId('question-appel-occupation_jour')
    expect(within(question).getByText(QUESTION_OCCUPATION)).toBeInTheDocument()
    expect(screen.queryByText(OCCUPATION.question)).not.toBeInTheDocument()
    expect(question).not.toHaveTextContent(/Question à l'appel/)
    // La question servie n'a aucune remarque après « … » : aucune consigne.
    expect(screen.queryByTestId('consigne-question-occupation_jour')).not.toBeInTheDocument()
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CAD172 — occupation non posée : présence supposée + bandeau (même drapeau)
// ════════════════════════════════════════════════════════════════════════════
describe('CAD172 — le drapeau « profil supposé » du serveur pilote le bandeau', () => {
  it('drapeau servi : bandeau « Profil supposé, à confirmer » et la question de présence en tête', async () => {
    expect(PANNEAU.profil_suppose).toBe(true)
    armer()
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    expect(bandeau).toHaveTextContent('Profil supposé, à confirmer')
    expect(within(bandeau).getByTestId('question-appel-occupation_jour')).toBeInTheDocument()
  })

  it('avec la réponse (drapeau faux), ni bandeau ni question', async () => {
    const REPONDU = exempleContrat('crm', 'panneau_appel', 'exemple_tout_repondu')
    expect(REPONDU.profil_suppose).toBe(false)
    armer({ panneau: REPONDU })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('non-compte')).toBeInTheDocument()
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
    expect(screen.queryByTestId('question-appel-occupation_jour')).not.toBeInTheDocument()
  })

  it('le drapeau du serveur prime : faux, le bandeau se tait même si la question était servie', async () => {
    armer({ panneau: { ...PANNEAU, profil_suppose: false } })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('non-compte')).toBeInTheDocument()
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
  })
})

describe('CAD153 — une question déjà répondue n’est JAMAIS reposée', () => {
  it('même si le serveur la servait encore, une colonne présente en prefill ne s’affiche pas', async () => {
    // Incohérence simulée À PARTIR du contrat : la présence est à la fois
    // « à poser » et « déjà sur la fiche » — le prefill gagne toujours (et le
    // drapeau CAD172 d'un lead qui a répondu est faux).
    armer({
      panneau: {
        ...PANNEAU, profil_suppose: false,
        prefill: { ...PANNEAU.prefill, occupation_jour: 'present' },
      },
    })
    ligne()
    fireEvent.click(screen.getByRole('button', { name: /Script d’appel/ }))
    expect(await screen.findByTestId('mention-d7')).toBeInTheDocument()
    expect(screen.queryByTestId('bandeau-profil-suppose')).not.toBeInTheDocument()
    expect(screen.queryByTestId('question-appel-occupation_jour')).not.toBeInTheDocument()
  })
})

// ════════════════════════════════════════════════════════════════════════════
// CIQ420 — l'appel pro en cinq étapes (exemples du contrat panneau_appel.json)
// ════════════════════════════════════════════════════════════════════════════
describe('CIQ420 — script d’appel pro', () => {
  const COMMERCIAL = exempleContrat('crm', 'panneau_appel', 'exemple_commercial')
  const INDUSTRIEL = exempleContrat('crm', 'panneau_appel', 'exemple_industriel')
  const DEVIS_AUTO_COMMERCIAL = exempleContrat('crm', 'devis_auto_pret', 'exemple_commercial')

  const posees = async () => {
    const liste = await screen.findByTestId('questions-appel')
    return [...liste.querySelectorAll('[data-testid^="question-appel-"]')]
      .map((n) => n.getAttribute('data-testid').replace('question-appel-', ''))
  }

  it('une étape déjà répondue est sautée (commercial : tension et catégorie pré-remplies)', async () => {
    armer({ panneau: COMMERCIAL })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    // CSV1 — les jours ouvrent l'étape d'activité : les réponses propres à
    // l'activité (clés vides) ne la bloquent plus.
    expect(await posees()).toEqual([
      'facture_hiver', 'conso_mensuelle_kwh', 'contrat_electricite', 'jours_ouverture',
      'type_surface', 'decideur',
    ])
    // CSV3 — « ne sait pas » : on propose la photo de la facture par WhatsApp.
    expect(screen.getByTestId('consigne-contrat-inconnu'))
      .toHaveTextContent(guidance.CONSIGNE_CONTRAT_INCONNU)
    expect(screen.queryByTestId('question-appel-tension_raccordement')).not.toBeInTheDocument()
  })

  // CSV1 — un panneau d'hôtel dont tout le reste de l'étape est répondu : la
  // question « réponses propres à l'activité » devient la principale.
  const sousQuestions = (cles) => cles.map((c) => ({
    cle: c, libelle: COMMERCIAL_LIBELLES[c],
  }))
  const COMMERCIAL_LIBELLES = {
    chambres: 'Nombre de chambres',
    occupation_pct: '« Quel est votre taux d’occupation moyen sur l’année, à peu près ? »',
    piscine: 'Piscine chauffée',
  }
  const hotel = (reponses, cles) => {
    const objet = COMMERCIAL.champs_a_poser.find((q) => q.champ === 'reponses_categorie')
    return {
      ...COMMERCIAL,
      champs_a_poser: [{ ...objet, sous_questions: sousQuestions(cles) }],
      prefill: {
        ...COMMERCIAL.prefill,
        jours_ouverture: [1, 2, 3, 4, 5], heure_debut: 8, heure_fin: 18, fermeture_mois: [8],
        ...(reponses ? { reponses_categorie: reponses } : {}),
      },
    }
  }

  it('CSV1 — réponses d’activité : une entrée par clé, objet fusionné (nombre numérique, booléen JSON)', async () => {
    armer({ panneau: hotel(null, ['chambres', 'occupation_pct', 'piscine']) })
    // Après la première écriture, le serveur rend la clé répondue dans `prefill`.
    crmApi.getPanneauAppel
      .mockResolvedValueOnce({ data: hotel(null, ['chambres', 'occupation_pct', 'piscine']) })
      .mockResolvedValue({ data: hotel({ occupation_pct: 60 }, ['chambres', 'piscine']) })
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id, score: 40 } })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    // Pas de champ texte unique « objet » : une entrée par clé.
    for (const cle of ['chambres', 'occupation_pct', 'piscine']) {
      expect(await screen.findByTestId(`sous-question-${cle}`)).toBeInTheDocument()
    }
    const occupation = screen.getByTestId('sous-question-occupation_pct')
    fireEvent.change(within(occupation).getByRole('textbox'), { target: { value: '60' } })
    fireEvent.click(within(occupation).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(COMMERCIAL.lead_id, { reponses_categorie: { occupation_pct: 60 } }))
    // Rouvert : la clé répondue est dans `prefill`, plus dans les sous-questions.
    await waitFor(() => expect(screen.queryByTestId('sous-question-occupation_pct')).not.toBeInTheDocument())
    fireEvent.click(within(screen.getByTestId('sous-question-piscine'))
      .getByRole('button', { name: 'Oui' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenLastCalledWith(
      COMMERCIAL.lead_id, { reponses_categorie: { occupation_pct: 60, piscine: true } }))
  })

  it('CSV1 — deux réponses d’activité coup sur coup : la seconde garde la première (panneau pas encore rechargé)', async () => {
    // Rejeu en direct (lead 2232) : « 65 » puis « Oui » avant le rechargement
    // ⇒ la fusion partait de l'ancien `prefill` et effaçait le taux.
    armer({ panneau: hotel(null, ['chambres', 'occupation_pct', 'piscine']) })
    crmApi.getPanneauAppel.mockResolvedValue({ data: hotel(null, ['chambres', 'occupation_pct', 'piscine']) })
    crmApi.updateLead.mockImplementation((_id, corps) => Promise.resolve({
      data: { id: COMMERCIAL.lead_id, reponses_categorie: corps.reponses_categorie },
    }))
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    const occupation = await screen.findByTestId('sous-question-occupation_pct')
    fireEvent.change(within(occupation).getByRole('textbox'), { target: { value: '65' } })
    fireEvent.click(within(occupation).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(within(screen.getByTestId('sous-question-piscine'))
      .getByRole('button', { name: 'Oui' })).not.toBeDisabled())
    fireEvent.click(within(screen.getByTestId('sous-question-piscine'))
      .getByRole('button', { name: 'Oui' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenLastCalledWith(
      COMMERCIAL.lead_id, { reponses_categorie: { occupation_pct: 65, piscine: true } }))
  })

  it('Rejeu CSV11 — « Aucun mois » de fermeture écrit une liste vide (réponse), sans rien cocher', async () => {
    const fermeture = COMMERCIAL.champs_a_poser.find((q) => q.champ === 'fermeture_mois')
    armer({ panneau: { ...COMMERCIAL, champs_a_poser: [fermeture] } })
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id } })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    fireEvent.click(await screen.findByTestId('fermeture-aucun-mois'))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(COMMERCIAL.lead_id, { fermeture_mois: [] }))
  })

  it('CSV2 — la case de facture affiche son unité (kWh / mois ou MAD / mois)', async () => {
    armer({ panneau: COMMERCIAL })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    await screen.findByTestId('questions-appel')
    const unites = ['conso_mensuelle_kwh', 'facture_hiver']
      .map((c) => screen.queryByTestId(`unite-${c}`)?.textContent).filter(Boolean)
    expect(unites.length).toBeGreaterThan(0)
    for (const u of unites) expect(u).toMatch(/^(kWh|MAD) \/ mois$/)
  })

  it('CSV1 — une clé « choix » (restaurant : horaires) s’écrit en chaîne, pas en booléen', async () => {
    const panneau = hotel(null, ['horaires'])
    panneau.prefill.categorie_commerciale = 'restaurant'
    panneau.champs_a_poser[0].sous_questions = [{ cle: 'horaires', libelle: 'Horaires' }]
    armer({ panneau })
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id } })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    const horaires = await screen.findByTestId('sous-question-horaires')
    fireEvent.click(within(horaires).getByRole('button', { name: 'Soir' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      COMMERCIAL.lead_id, { reponses_categorie: { horaires: 'soir' } }))
  })

  it('CSV13 — heures de cuisson : deux cases, écrites en [[début, fin]] avec les réponses déjà données', async () => {
    const panneau = hotel({ four: 'electrique', cuisson_nocturne: true }, ['heures_cuisson'])
    panneau.prefill.categorie_commerciale = 'boulangerie'
    panneau.champs_a_poser[0].sous_questions = [
      { cle: 'heures_cuisson', libelle: '« De quelle heure à quelle heure le four électrique tourne-t-il la nuit ? »' },
    ]
    armer({ panneau })
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id } })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    const cuisson = await screen.findByTestId('sous-question-heures_cuisson')
    const [debut, fin] = within(cuisson).getAllByRole('textbox')
    // Deux heures identiques : refus sous le champ, rien n'est écrit.
    fireEvent.change(debut, { target: { value: '2' } })
    fireEvent.change(fin, { target: { value: '2' } })
    fireEvent.click(within(cuisson).getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByTestId('erreur-question-reponses_categorie')).toBeInTheDocument()
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    fireEvent.change(fin, { target: { value: '6' } })
    fireEvent.click(within(cuisson).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      COMMERCIAL.lead_id,
      { reponses_categorie: { four: 'electrique', cuisson_nocturne: true, heures_cuisson: [[2, 6]] } }))
  })

  it('CSV13 — fermeture d’été : une date par clé, écrite en chaîne', async () => {
    const panneau = hotel({ fermeture_estivale: true }, ['fermeture_du'])
    panneau.prefill.categorie_commerciale = 'ecole'
    panneau.champs_a_poser[0].sous_questions = [
      { cle: 'fermeture_du', libelle: '« À quelle date commence la fermeture d’été ? »' },
    ]
    armer({ panneau })
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id } })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    const fermeture = await screen.findByTestId('sous-question-fermeture_du')
    const date = fermeture.querySelector('input[type="date"]')
    expect(date).not.toBeNull()
    fireEvent.change(date, { target: { value: '2026-07-01' } })
    fireEvent.click(within(fermeture).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      COMMERCIAL.lead_id,
      { reponses_categorie: { fermeture_estivale: true, fermeture_du: '2026-07-01' } }))
  })

  it('CSV6 — lead pro ou agricole : ni mention D7 ni bloc « ce que le chiffre ne compte pas », la consigne renvoie au devis', async () => {
    for (const panneau of [INDUSTRIEL, COMMERCIAL, exempleContrat('crm', 'panneau_appel', 'exemple_agricole')]) {
      armer({ panneau })
      render(<PanneauScriptAppel mode="fiche" leadId={panneau.lead_id} />)
      await screen.findByTestId('questions-appel')
      expect(screen.queryByTestId('mention-d7')).not.toBeInTheDocument()
      expect(screen.queryByTestId('non-compte')).not.toBeInTheDocument()
      expect(screen.getAllByTestId('garde-fou-segment')[0])
        .toHaveTextContent(guidance.SANS_CHIFFRE_AU_TELEPHONE)
      expect(screen.getByTestId('panneau-script-appel').textContent).not.toContain('ne sait pas encore')
      cleanup()
    }
  })

  it('CSV2 — la facture : une seule question, DEUX saisies étiquetées de leur unité', async () => {
    armer({ panneau: COMMERCIAL })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    const groupe = await screen.findByTestId('groupe-appel-visible')
    // Dirhams d'abord pour un commerce BT, kWh à côté — jamais « Ensuite… ».
    const saisies = within(groupe).getAllByRole('textbox')
    expect(saisies).toHaveLength(2)
    expect(within(groupe).getByText(fieldLabels.facture_hiver.label)).toBeInTheDocument()
    expect(within(groupe).getByText(fieldLabels.conso_mensuelle_kwh.label)).toBeInTheDocument()
    expect(groupe.textContent).not.toContain('Ensuite, selon la réponse')
    crmApi.updateLead.mockResolvedValue({ data: { id: COMMERCIAL.lead_id } })
    fireEvent.change(saisies[1], { target: { value: '6 000' } })
    fireEvent.click(within(screen.getByTestId('question-appel-conso_mensuelle_kwh'))
      .getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead)
      .toHaveBeenCalledWith(COMMERCIAL.lead_id, { conso_mensuelle_kwh: '6000' }))
  })

  it('CSV2 — consigne sous les heures : ouvert jour et nuit se note 0 et 24', async () => {
    const heures = {
      ...COMMERCIAL,
      champs_a_poser: COMMERCIAL.champs_a_poser.filter((q) => q.champ === 'heure_debut'),
      prefill: { ...COMMERCIAL.prefill, jours_ouverture: [1, 2, 3, 4, 5] },
    }
    armer({ panneau: heures })
    render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
    expect(await screen.findByTestId('consigne-24h-heure_debut'))
      .toHaveTextContent(guidance.CONSIGNE_OUVERT_24H)
  })

  it('« avec le conjoint / la famille » est absent pour un pro', async () => {
    armer({ panneau: INDUSTRIEL })
    render(<PanneauScriptAppel mode="fiche" leadId={INDUSTRIEL.lead_id} />)
    const decideur = await screen.findByTestId('question-appel-decideur')
    expect(decideur.textContent.toLowerCase()).not.toContain('conjoint')
    expect(decideur.textContent.toLowerCase()).not.toContain('famille')
  })

  it('visite requise (devis_auto servi) : la proposition de visite apparaît, avec ses motifs', async () => {
    armer({ panneau: COMMERCIAL })
    crmApi.getLead = vi.fn(() => Promise.resolve({ data: DEVIS_AUTO_COMMERCIAL }))
    try {
      render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
      const bloc = await screen.findByTestId('visite-avant-devis-pro')
      expect(bloc).toHaveTextContent(guidance.VISITE_PRO_TITRE)
      for (const motif of DEVIS_AUTO_COMMERCIAL.devis_auto.visite_avant_devis.motifs) {
        expect(bloc).toHaveTextContent(motif)
      }
      expect(within(bloc).getByRole('button', { name: /Proposer la visite/ })).toBeInTheDocument()
    } finally {
      delete crmApi.getLead
    }
  })

  it('client qui ne veut plus être contacté : la raison remplace la proposition par message', async () => {
    armer({ panneau: COMMERCIAL })
    crmApi.getLead = vi.fn(() => Promise.resolve({ data: DEVIS_AUTO_COMMERCIAL }))
    try {
      render(
        <PanneauScriptAppel
          mode="fiche" leadId={COMMERCIAL.lead_id} etape={{ lead_ne_plus_contacter: true }}
        />,
      )
      const bloc = await screen.findByTestId('visite-avant-devis-pro')
      expect(bloc).toHaveTextContent('Ce client ne veut plus être contacté : pas de message WhatsApp.')
      expect(within(bloc).queryByRole('button', { name: /Proposer la visite/ })).toBeNull()
    } finally {
      delete crmApi.getLead
    }
  })

  it('visite non requise : aucune proposition', async () => {
    armer({ panneau: COMMERCIAL })
    crmApi.getLead = vi.fn(() => Promise.resolve({
      data: { devis_auto: { visite_avant_devis: { requise: false, motifs: [] } } },
    }))
    try {
      render(<PanneauScriptAppel mode="fiche" leadId={COMMERCIAL.lead_id} />)
      await screen.findByTestId('questions-appel')
      await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
      expect(screen.queryByTestId('visite-avant-devis-pro')).not.toBeInTheDocument()
    } finally {
      delete crmApi.getLead
    }
  })

  it('aucune clé ni chiffre d’économie n’est rendu', async () => {
    armer({ panneau: INDUSTRIEL })
    render(<PanneauScriptAppel mode="fiche" leadId={INDUSTRIEL.lead_id} />)
    await screen.findByTestId('questions-appel')
    expect(screen.getByTestId('panneau-script-appel').textContent)
      .not.toMatch(/\d[\d\s.,]*\s*(MAD|DH|dirhams?|%|kWh)/i)
  })
})

// GEL — la fenêtre « Appeler » de la fiche (`workspace/IdentityRail.jsx`) monte
// le panneau avec : mode="fiche", leadId, telephone, onComposer, onLeadEcrit.
// Une propriété que le panneau cesserait de lire rend le test rouge.
describe('GEL PanneauScriptAppel — réglages du rail de la fiche', () => {
  function rail(props = {}) {
    armer()
    crmApi.updateLead.mockResolvedValue({ data: { id: PANNEAU.lead_id, score: 51 } })
    const onComposer = vi.fn()
    const onLeadEcrit = vi.fn()
    render(
      <PanneauScriptAppel
        mode="fiche" leadId={PANNEAU.lead_id} telephone="0612345678"
        onComposer={onComposer} onLeadEcrit={onLeadEcrit} {...props}
      />,
    )
    return { onComposer, onLeadEcrit }
  }

  it('mode="fiche" : panneau déjà déplié, sans bascule, et lu pour le leadId donné', async () => {
    rail()
    expect(screen.queryByRole('button', { name: /Script d’appel/ })).not.toBeInTheDocument()
    expect(await screen.findByTestId('questions-appel')).toBeInTheDocument()
    expect(crmApi.getPanneauAppel).toHaveBeenCalledWith(PANNEAU.lead_id)
  })

  it('leadId et onLeadEcrit : une réponse écrit CE lead et remonte la fiche relue', async () => {
    const { onLeadEcrit } = rail()
    const bandeau = await screen.findByTestId('bandeau-profil-suppose')
    fireEvent.click(within(bandeau).getByRole('button', { name: OCCUPATION.choix[0].libelle }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      PANNEAU.lead_id, { occupation_jour: OCCUPATION.choix[0].valeur }))
    await waitFor(() => expect(onLeadEcrit).toHaveBeenCalledWith({ id: PANNEAU.lead_id, score: 51 }))
  })

  it('telephone et onComposer : « Composer le numéro » appelle la fiche ; pas de « Saisir l’issue »', async () => {
    const { onComposer } = rail()
    fireEvent.click(await screen.findByRole('button', { name: /Composer le numéro/ }))
    expect(onComposer).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /Saisir l’issue/ })).not.toBeInTheDocument()
  })

  it('sans telephone : aucun bouton « Composer le numéro »', async () => {
    rail({ telephone: '' })
    expect(await screen.findByTestId('questions-appel')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Composer le numéro/ })).not.toBeInTheDocument()
  })
})

describe('L5S-153/154/156 — l’appel sous la ligne de la file', () => {
  const CHOIX = [{ valeur: 'oui', libelle: 'Oui' }, { valeur: 'non', libelle: 'Non' }]
  // Cinq questions à choix, dans l'ordre du serveur : les champs du contrat, réponses raccourcies pour l'essai.
  const CHAMPS = ['occupation_jour', 'facture_hiver', 'ete_differente', 'type_bien', 'objectif_projet']
  const CINQ = { ...PANNEAU, prefill: {}, champs_a_poser: CHAMPS.map((champ) => ({ ...OCCUPATION, champ, question: `« Question ${champ} ? »`, libelle: champ, choix: CHOIX })) }
  // Comme le serveur : une question répondue n'est plus servie.
  const serveur = () => {
    const ecrits = {}
    crmApi.getRelanceEtapeMessage.mockResolvedValue(reponseContrat('crm', 'relance_etape_message'))
    crmApi.getPanneauAppel.mockImplementation(() => Promise.resolve({ data: { ...CINQ, prefill: { ...ecrits }, champs_a_poser: CINQ.champs_a_poser.filter((q) => !(q.champ in ecrits)) } }))
    crmApi.updateLead.mockImplementation((_id, corps) => { Object.assign(ecrits, corps); return Promise.resolve({ data: corps }) })
  }
  const monter = async () => {
    const vue = render(
      <MemoryRouter>
        <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} dansLigne panneauAppelInitial />
      </MemoryRouter>,
    )
    await screen.findByTestId('questions-appel')
    await screen.findByTestId('texte-touche-contenu')
    return vue
  }
  const questions = () => [...document.querySelectorAll('[data-testid^="question-appel-"]')]
  const coches = () => screen.queryAllByRole('img', { name: 'Réponse enregistrée' })
  afterEach(() => window.localStorage.clear())

  it('L5S-154 : script entier pour qui n’a jamais choisi ; un clic bascule, le choix est gardé, la saisie aussi', async () => {
    serveur()
    const { unmount } = await monter()
    const entier = questions().length
    expect(entier).toBeGreaterThan(3)
    fireEvent.click(within(questions()[0]).getByRole('button', { name: 'Oui' }))
    await waitFor(() => expect(coches()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Revenir à trois questions' }))
    expect(questions()).toHaveLength(3)
    expect(coches()).toHaveLength(1)
    unmount()
    await monter()
    expect(questions()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Voir tout le script' }))
    expect(questions()).toHaveLength(entier)
  })

  it('L5S-154 : changer de forme garde la note en cours', async () => {
    serveur()
    await monter()
    fireEvent.click(screen.getByRole('button', { name: 'Saisir l’issue de l’appel' }))
    const note = () => document.querySelector('textarea')
    fireEvent.change(note(), { target: { value: 'Sa femme décide avec lui' } })
    fireEvent.click(screen.getByRole('button', { name: 'Revenir à trois questions' }))
    expect(note()).toHaveValue('Sa femme décide avec lui')
    fireEvent.click(screen.getByRole('button', { name: 'Voir tout le script' }))
    expect(note()).toHaveValue('Sa femme décide avec lui')
  })

  it('L5S-154 : la fiche montre toujours son panneau entier, même quand la file est en forme courte', async () => {
    serveur()
    window.localStorage.setItem('taqinor.relance.forme-appel.moi', '"courte"')
    render(<MemoryRouter><PanneauScriptAppel mode="fiche" leadId={ETAPE_APPEL.lead} telephone={ETAPE_APPEL.lead_telephone} onComposer={noop} /></MemoryRouter>)
    await screen.findByTestId('questions-appel')
    expect(questions().length).toBeGreaterThan(3)
    expect(screen.queryByRole('button', { name: 'Voir tout le script' })).toBeNull()
  })

  it('L5S-153 : la forme courte dit la phrase, sans une consigne dedans', async () => {
    serveur()
    window.localStorage.setItem('taqinor.relance.forme-appel.moi', '"courte"')
    await monter()
    const dit = await screen.findByText((_t, el) => el.matches('.cs-appel__dire'))
    expect(dit.textContent).toBe(MESSAGE.message)
    expect(questions()).toHaveLength(3)
    expect(readFileSync(join(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')).toMatch(/\.cs-appel__dire \{[^}]*font-size: var\(--t-18\)/)
  })

  it('L5S-156 : cinq réponses, cinq coches à leur place, aucun message ; corrigeables, et rendues à la réouverture', async () => {
    serveur()
    const { unmount } = await monter()
    const ordre = questions().map((q) => q.dataset.testid)
    for (const [i, id] of ordre.entries()) {
      await waitFor(() => expect(within(screen.getByTestId(id)).getByRole('button', { name: 'Oui' })).toBeEnabled())
      fireEvent.click(within(screen.getByTestId(id)).getByRole('button', { name: 'Oui' }))
      await waitFor(() => expect(coches()).toHaveLength(i + 1))
    }
    expect(ordre).toHaveLength(5)
    expect(questions().map((q) => q.dataset.testid)).toEqual(ordre)
    expect(toastInfo).not.toHaveBeenCalled()
    await waitFor(() => expect(within(screen.getByTestId(ordre[1])).getByRole('button', { name: 'Non' })).toBeEnabled())
    fireEvent.click(within(screen.getByTestId(ordre[1])).getByRole('button', { name: 'Non' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledTimes(6))
    await waitFor(() => expect(coches()).toHaveLength(5))
    unmount()
    await monter()
    expect(questions().map((q) => q.dataset.testid)).toEqual(ordre)
    expect(coches()).toHaveLength(5)
    expect(within(screen.getByTestId(ordre[1])).getByRole('button', { name: 'Non' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('L5S-156 : une réponse en échec garde le choix et le dit, sans coche', async () => {
    serveur()
    crmApi.updateLead.mockRejectedValue({ response: { status: 500 } })
    await monter()
    fireEvent.click(within(questions()[0]).getByRole('button', { name: 'Oui' }))
    expect(await within(questions()[0]).findByText(/n’a pas pu être enregistrée/)).toBeInTheDocument()
    expect(within(questions()[0]).getByRole('button', { name: 'Oui' })).toHaveAttribute('aria-pressed', 'true')
    expect(coches()).toHaveLength(0)
  })

  it.each([[400, 'false'], [500, 'true']])('N3 : écriture en échec %s, rouverte : la réponse non enregistrée n’est pas choisie', async (status, pressee) => {
    serveur()
    crmApi.updateLead.mockRejectedValue({ response: { status } })
    const { unmount } = await monter()
    const oui = () => within(questions()[0]).getByRole('button', { name: 'Oui' })
    fireEvent.click(oui())
    expect(await within(questions()[0]).findByText(/n’a pas pu être enregistrée/)).toBeInTheDocument()
    expect(oui()).toHaveAttribute('aria-pressed', pressee)
    unmount()
    await monter()
    expect(oui()).toHaveAttribute('aria-pressed', 'false')
    expect(coches()).toHaveLength(0)
  })
})

describe('L5S-190 — une ouverture du script = un envoi', () => {
  const bascule = () => screen.getByRole('button', { name: /Script d’appel/ })
  const CLE = { lead: ETAPE_APPEL.lead, script_cle: ETAPE_APPEL.template_cle }
  const ouverte = () => render(
    <StrictMode>
      <RelanceEtapeRow etape={ETAPE_APPEL} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />
    </StrictMode>,
  )

  it('une ouverture, un envoi ; deux ouvertures, deux envois — même en mode strict', async () => {
    armer()
    const envoi = vi.spyOn(suiviApi, 'noterOuvertureScript').mockResolvedValue({ data: {} })
    ouverte()
    expect(envoi).not.toHaveBeenCalled()
    fireEvent.click(bascule())
    await waitFor(() => expect(envoi).toHaveBeenCalledTimes(1))
    await screen.findByText(QUESTION_OCCUPATION)
    expect(envoi.mock.calls).toEqual([[CLE]])
    fireEvent.click(bascule())
    await new Promise((fini) => { setTimeout(fini, 10) })
    fireEvent.click(bascule())
    await waitFor(() => expect(envoi).toHaveBeenCalledTimes(2))
    envoi.mockRestore()
  })

  it('un échec ne montre rien et ne casse rien', async () => {
    armer()
    const envoi = vi.spyOn(suiviApi, 'noterOuvertureScript').mockRejectedValue(new Error('réseau'))
    ligne()
    fireEvent.click(bascule())
    await waitFor(() => expect(envoi).toHaveBeenCalledTimes(1))
    await screen.findByText(QUESTION_OCCUPATION)
    expect(screen.queryByRole('alert')).toBeNull()
    envoi.mockRestore()
  })
})
