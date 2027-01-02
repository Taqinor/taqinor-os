// Nouveau fichier car : le choix des gestes de la ligne est un module neuf, sans essai existant.
import { describe, it, expect, vi, afterEach , beforeEach } from 'vitest'
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { gestesDeLigne } from './gestesLigne'
import { RAISONS_CLASSER } from './libellesSuivi'
import { RAISONS_FROID } from '../raisonsFroid'
import { COLD_STAGE, SIGNED_STAGE } from '../stages'
import LigneSuivi from './LigneSuivi'
import suiviApi from './suiviApi'
import { traiterGesteTouche } from './refusGeste'
import { AnnulerArreterControl } from './AnnulerArreter'
import { PARCOURS, gestes as gestesDeLaTable, typeEtape } from './parcours'
import { LEXIQUE } from './lexique'

const APPEL = { canal: 'appel', overdue: false }
const simple = { tache: false }
const VIEUX = { overdue: true, jours_ouvres_retard: 5 }
const de = (etape, type) => gestesDeLigne(etape, () => true, type)

describe('gestesDeLigne — les colonnes', () => {
  it('une tâche : son premier geste et « reporter », aux mêmes colonnes', () => {
    expect(de(APPEL, { tache: true }).ligne).toEqual(['tache', null, null, 'reporter'])
  })

  it('un geste indisponible laisse sa colonne et ne chasse rien', () => {
    const sans = (code) => !['classer', 'confier', 'noter'].includes(code)
    expect(gestesDeLigne({ ...APPEL, ...VIEUX }, sans, simple).ligne)
      .toEqual(['appeler', 'pasjoint', 'repondu', 'reporter'])
  })
})

const ETAPE = {
  id: 3, lead: 30, lead_nom: 'Client Test', libelle: 'Appel de suivi', canal: 'appel', cadence: 'contact',
  statut: 'a_faire', lead_telephone: '+212500000001', overdue: false,
}
const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
const monter = (etape = {}, props = {}) => render(
  <MemoryRouter><ul><LigneSuivi etape={{ ...ETAPE, ...etape }} {...gestes} {...props} /></ul></MemoryRouter>,
)
afterEach(() => { window.localStorage.clear(); vi.restoreAllMocks(); Object.values(gestes).forEach((f) => f.mockClear()) })

describe('LigneSuivi — les gestes', () => {
  it('D-SUIVI-28 un signal à appeler : « Pas joint » et « Il a répondu » sur la ligne, comme tout appel', () => {
    monter({ libelle: 'Proposition rouverte — appeler', cle: '', cadence: 'generique', canal: 'appel', suites: { joint: [], non_joint: [] } })
    const noms = within(document.querySelector('.cs-ligne__gestes')).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(noms.slice(0, 4)).toEqual(['Appeler', 'Pas joint', 'Il a répondu', 'Reporter'])
  })

  it('quatre gestes et « ⋯ », sans survol nécessaire', () => {
    monter()
    const noms = within(document.querySelector('.cs-ligne__gestes')).getAllByRole('button')
    expect(noms.map((b) => b.getAttribute('aria-label') ?? b.textContent))
      .toEqual(['Appeler', 'Pas joint', 'Il a répondu', 'Reporter', 'Plus de gestes pour Client Test'])
  })

  it('« Reporter » ouvre le panneau de report existant', async () => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
    expect(await screen.findByLabelText(/Reporter au/)).toBeInTheDocument()
  })

  it('le menu range « Sauter » et ce que la page lui confie', () => {
    monter({}, { pied: <button type="button">Commande de la page</button> })
    expect(screen.queryByRole('button', { name: 'Sauter' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    expect(screen.getByRole('button', { name: 'Sauter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Commande de la page' })).toBeInTheDocument()
  })

  it('un message : « WhatsApp » appelle le gestionnaire de la page, rien d’autre', () => {
    const onOuvrirMessage = vi.fn()
    monter({ canal: 'whatsapp', lead_whatsapp: '+212500000002' }, { onOuvrirMessage })
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }))
    expect(onOuvrirMessage).toHaveBeenCalledTimes(1)
  })
})

/* Canal × ancienneté, sur les VRAIS types d'étape de la table, lus à l'écran. */
const BOUTON_DU_CANAL = { appel: 'Appeler', whatsapp: 'WhatsApp', email: 'E-mail' }
const TOUS_CANAUX = ['appel', 'whatsapp', 'email']
const ECRITS = ['whatsapp', 'email']
// Les 2e et 3e colonnes d'une étape, au canal appel puis en message.
const APPEL_CLIENT = { appel: ['Pas joint', 'Il a répondu'], message: ['Pas ouvert', 'Il a répondu'] }
const MESSAGE_CLIENT = { message: ['Pas ouvert', 'Il a répondu'] }
const AVEC_CLIENT = [
  ['contact_appel', ['appel'], APPEL_CLIENT],
  ['contact_message', ECRITS, MESSAGE_CLIENT],
  ['appel_apres_reponse', TOUS_CANAUX, APPEL_CLIENT],
  ['message_creneau', TOUS_CANAUX, { appel: [null, 'Il a répondu'], message: [null, 'Il a répondu'] }],
  ['dernier_appel', TOUS_CANAUX, APPEL_CLIENT],
  ['rappel_convenu', TOUS_CANAUX, APPEL_CLIENT],
  // Table 2.0 (L5S-077) : les pièces ont aussi leur réponse du client, sous le même libellé que partout.
  ['pieces_recues', TOUS_CANAUX, { appel: [null, 'Il a répondu'], message: [null, 'Il a répondu'] }],
  ['infos_devis', TOUS_CANAUX, APPEL_CLIENT],
  ['suivi_appel', ['appel'], APPEL_CLIENT],
  ['suivi_message', ECRITS, MESSAGE_CLIENT],
  ['confirmation', TOUS_CANAUX, {
    appel: ['Pas joint', 'Il a répondu'], message: ['Pas ouvert', 'Il a répondu'],
  }],
  ['debrief', TOUS_CANAUX, { appel: ['Pas joint', 'Il a répondu'], message: ['Pas ouvert', 'Il a répondu'] }],
  ['reveil_appel', ['appel'], APPEL_CLIENT],
  ['reveil_message', ECRITS, MESSAGE_CLIENT],
  // Générique écrit : la table n'a pas de réponse « pas de réponse », la colonne reste vide.
  ['generique', TOUS_CANAUX, { appel: ['Pas joint', null], message: [null, null] }],
]
// Les tâches : leur premier geste, à tout canal.
const TACHES = [
  ['devis', 'Devis envoyé — passer à la suite'],
  ['decider_suite', 'Perdu — clore la fiche'],
  ['question_prix', 'Décision prise — reprendre le suivi'],
  ['planifier', 'Oui, la date est calée'],
  ['devis_modifie', 'Devis modifié envoyé — passer à la suite'],
]
const CAS = [
  ...AVEC_CLIENT.flatMap(([id, canaux, colonnes]) => canaux.map((canal) => [id, canal,
    [BOUTON_DU_CANAL[canal], ...colonnes[canal === 'appel' ? 'appel' : 'message'], 'Reporter'], ['Sauter']])),
  ...TACHES.flatMap(([id, geste]) => TOUS_CANAUX.map((canal) => [id, canal, [geste, null, null, 'Reporter'], []])),
]

const etapeDeType = (id, canal) => {
  const { cles, libelles, cadences } = PARCOURS.etapes.find((t) => t.id === id).reconnaissance
  return {
    cle: cles?.[0], libelle: libelles?.[0] ?? 'Étape de test', cadence: cadences?.[0] ?? 'autre', canal,
    lead_whatsapp: '+212500000001', lead: 30,
  }
}
const NOTER = 'Noter (une note libre)'
// L5S-188 — les deux signaux suivent « Noter » sous « ⋯ ».
const SIGNAUX = ['Laisser une remarque', 'Demander une décision']
// L5S-189 — « Numéro à corriger » se lit sous « ⋯ » de toute ligne d'appel ou de message.
const NUM = 'Numéro à corriger'
const AVEC_HORS_WHATSAPP = ['contact_message', 'suivi_message', 'reveil_message', 'generique']
// Ce que l'écran montre : les quatre colonnes (null : vide) puis les boutons de « ⋯ ».
const aLEcran = (etape) => {
  monter(etape)
  const colonnes = [...document.querySelector('.cs-ligne__gestes').children].slice(0, -1)
    .map((n) => n.textContent || null)
  fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
  const menu = [...screen.getByRole('group', { name: 'Plus de gestes' }).querySelectorAll('button')]
    .map((b) => b.textContent)
  cleanup()
  return { colonnes, menu }
}

describe('LigneSuivi — les gestes par type d’étape, canal et ancienneté', () => {
  it('chaque type de la table est couvert', () => {
    expect(new Set(CAS.map(([id]) => id))).toEqual(new Set(PARCOURS.etapes.map((t) => t.id)))
  })

  // L5S-291 — à l'heure : « Noter » et « Confier » sous « ⋯ ». En vieux retard (5 jours ouvrés, D-SUIVI-8) :
  // « Confier » prend la 3e colonne, le geste qu'il remplace passe en tête du menu, le premier geste et
  // « Reporter » ne bougent pas. Rouge si l'un des deux gestes du cahier manque.
  it.each(CAS)('L5S-291 %s (%s) : la ligne à l’heure, puis en vieux retard', (id, canal, colonnes, menu) => {
    const etape = etapeDeType(id, canal)
    expect(typeEtape(etape).id).toBe(id)
    // L5S-286 — un message WhatsApp dont la table a la réponse offre « Pas sur WhatsApp » sous « ⋯ ».
    const hors = canal === 'whatsapp' && AVEC_HORS_WHATSAPP.includes(id) ? ['Pas sur WhatsApp'] : []
    const num = typeEtape(etape).tache ? [] : [NUM]
    const aLHeure = { colonnes, menu: [...menu, NOTER, ...SIGNAUX, ...num, ...hors, 'Confier', 'Classer'] }
    expect(aLEcran(etape)).toEqual(aLHeure)
    // Quatre jours ouvrés : sous le seuil, rien ne bouge.
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 4 })).toEqual(aLHeure)
    // Vieux retard : « Classer » et « Confier » sur la ligne, les gestes remplacés en tête du menu.
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 5 })).toEqual({
      colonnes: [colonnes[0], 'Classer', 'Confier', 'Reporter'],
      menu: [...(colonnes[1] ? [colonnes[1]] : []), ...(colonnes[2] ? [colonnes[2]] : []), ...menu, NOTER, ...SIGNAUX, ...num, ...hors],
    })
  })

  it('L5S-291 un appel de décision en vieux retard : « Classer » (Froid, jamais la réponse « Perdu ») et « Confier » montent sur la ligne', () => {
    const etape = { ...etapeDeType('suivi_appel', 'appel'), appel_decision: true }
    expect(aLEcran(etape)).toEqual({
      colonnes: ['Appeler', 'Pas joint', 'Il a répondu', 'Reporter'],
      menu: ['Sauter', NOTER, ...SIGNAUX, NUM, 'Confier', 'Classer'],
    })
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 5 })).toEqual({
      colonnes: ['Appeler', 'Classer', 'Confier', 'Reporter'],
      menu: ['Pas joint', 'Il a répondu', 'Sauter', NOTER, ...SIGNAUX, NUM],
    })
  })

  it('une ligne en vieux retard, DÉPLIÉE, garde « Classer » et « Confier » dans ses colonnes, et « Confier » s’ouvre sans la refermer', () => {
    monter({ ...etapeDeType('suivi_appel', 'appel'), overdue: true, jours_ouvres_retard: 5 })
    fireEvent.click(document.querySelector('.cs-ligne__phrase'))
    expect(document.querySelector('.cs-ligne')).toHaveAttribute('data-ouverte', 'oui')
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    const noms = [...screen.getByRole('group', { name: 'Plus de gestes' }).querySelectorAll('button')].map((b) => b.textContent)
    expect(noms).toEqual(['Pas joint', 'Il a répondu', 'Sauter', NOTER, ...SIGNAUX, NUM])
    expect([...document.querySelectorAll('.cs-ligne__gestes > [data-code]')].map((b) => b.textContent)).toEqual(['Appeler', 'Classer', 'Confier', 'Reporter'])
    fireEvent.click(screen.getByRole('button', { name: 'Confier' }))
    expect(screen.getByRole('button', { name: 'Confier la fiche' })).toBeInTheDocument()
    expect(document.querySelector('.cs-ligne')).toHaveAttribute('data-ouverte', 'oui')
  })

  it('L5S-291 l’exemple de la prise en main n’a pas de fiche : ni « Noter » ni « Confier »', () => {
    expect(aLEcran({ ...etapeDeType('suivi_appel', 'appel'), exemple: true }).menu).toEqual(['Sauter'])
  })
})

describe('LigneSuivi — L5S-291 « Noter » et « Confier » écrivent sur la fiche', () => {
  const ouvrirGeste = (nom) => {
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    fireEvent.click(screen.getByRole('button', { name: nom }))
  }

  it('« Noter » : la note part sur la fiche, l’étape n’est pas touchée', async () => {
    const noter = vi.spyOn(crmApi, 'noterLead').mockResolvedValue({ data: {} })
    monter()
    ouvrirGeste(NOTER)
    const bouton = screen.getByRole('button', { name: 'Écrire la note' })
    fireEvent.click(bouton)
    expect(screen.getByRole('alert')).toHaveTextContent('Écrivez la note avant de l’enregistrer.')
    expect(noter).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Note pour la fiche'), { target: { value: ' Rappeler après 18 h ' } })
    fireEvent.click(bouton)
    await waitFor(() => expect(noter).toHaveBeenCalledWith(30, 'Rappeler après 18 h'))
    await waitFor(() => expect(screen.queryByTestId('panneau-noter')).not.toBeInTheDocument())
    expect(gestes.onFait).not.toHaveBeenCalled()
    expect(gestes.onSauter).not.toHaveBeenCalled()
  })

  it.each([
    ['sans réponse', { code: 'ECONNABORTED' }, 'Peut-être enregistré'],
    ['erreur 500', { response: { status: 500, data: {} } }, 'Peut-être enregistré'],
    ['refus 400 muet', { response: { status: 400, data: {} } }, 'Rien n’a été modifié'],
  ])('N6 « Noter », %s : « Rien n’a été modifié » n’est dit que si le serveur a refusé', async (_cas, erreur, phrase) => {
    vi.spyOn(crmApi, 'noterLead').mockRejectedValue(erreur)
    monter()
    ouvrirGeste(NOTER)
    fireEvent.change(screen.getByLabelText('Note pour la fiche'), { target: { value: 'Rappeler' } })
    fireEvent.click(screen.getByRole('button', { name: 'Écrire la note' }))
    const dit = await screen.findByRole('alert')
    expect(dit).toHaveTextContent(phrase)
    if (!phrase.startsWith('Rien')) expect(dit).not.toHaveTextContent('Rien n’a été modifié')
    expect(screen.getByLabelText('Note pour la fiche')).toHaveValue('Rappeler')
  })

  it('« Confier » demande à qui, puis passe la fiche ; un refus se lit sous le champ et rien ne se ferme', async () => {
    vi.spyOn(crmApi, 'getAssignableUsers').mockResolvedValue({ data: [{ id: 12, nom: 'Collègue Un' }, { id: 13, nom: 'Collègue Deux' }] })
    const patch = vi.spyOn(crmApi, 'updateLead')
      .mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Seul le responsable réaffecte une fiche.' } } })
      .mockResolvedValueOnce({ data: {} })
    const onLeadEcrit = vi.fn()
    monter({}, { onLeadEcrit })
    ouvrirGeste('Confier')
    const bouton = screen.getByRole('button', { name: 'Confier la fiche' })
    expect(bouton).toBeDisabled()
    await screen.findByRole('option', { name: 'Collègue Deux' })
    fireEvent.change(screen.getByLabelText('À qui confier cette fiche ?'), { target: { value: '13' } })
    fireEvent.click(bouton)
    expect(await screen.findByRole('alert')).toHaveTextContent('Seul le responsable réaffecte une fiche.')
    expect(screen.getByTestId('panneau-confier')).toBeInTheDocument()
    expect(onLeadEcrit).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('À qui confier cette fiche ?'), { target: { value: '13' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confier la fiche' }))
    await waitFor(() => expect(onLeadEcrit).toHaveBeenCalledTimes(1))
    expect(patch).toHaveBeenLastCalledWith(30, { owner: 13 })
  })

  it('L5S-139 « Classer » met la fiche au Froid avec la raison touchée, jamais « Perdu » ; un refus se lit et rien ne se ferme', async () => {
    const motifs = vi.spyOn(crmApi, 'getMotifsPerte')
    const patch = vi.spyOn(crmApi, 'updateLead')
      .mockRejectedValueOnce({ response: { status: 409, data: { parc_raison: ['injoignable exige 5 appels tracés (2 trouvés)'] } } })
      .mockResolvedValueOnce({ data: {} })
    const onLeadEcrit = vi.fn()
    monter({ overdue: true, jours_ouvres_retard: 5 }, { onLeadEcrit })
    // En vieux retard, « Classer » est SUR la ligne.
    fireEvent.click(within(document.querySelector('.cs-ligne__gestes')).getByRole('button', { name: 'Classer' }))
    const raisons = screen.getByRole('group', { name: 'Pourquoi classer cette fiche ?' })
    // Les quatre raisons de la maquette ; rien ne part tant qu'aucune n'est touchée.
    expect(within(raisons).getAllByRole('button').map((b) => b.textContent))
      .toEqual(['Projet repoussé', 'Trop cher pour lui', 'Déjà équipé', 'Injoignable après plusieurs essais'])
    expect(screen.getByTestId('panneau-classer')).toHaveTextContent('Elle passe en « Froid », avec cette raison écrite. Elle se reprend à tout moment.')
    expect(patch).not.toHaveBeenCalled()
    fireEvent.click(within(raisons).getByRole('button', { name: 'Injoignable après plusieurs essais' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('injoignable exige 5 appels tracés (2 trouvés)')
    expect(onLeadEcrit).not.toHaveBeenCalled()
    fireEvent.click(within(raisons).getByRole('button', { name: 'Projet repoussé' }))
    await waitFor(() => expect(onLeadEcrit).toHaveBeenCalledTimes(1))
    expect(patch.mock.calls).toEqual([
      [30, { stage: COLD_STAGE, parc_raison: 'injoignable' }], [30, { stage: COLD_STAGE, parc_raison: 'pas_maintenant_sans_date' }],
    ])
    expect(screen.queryByTestId('panneau-classer')).not.toBeInTheDocument()
    expect(motifs).not.toHaveBeenCalled()
  })

  it('L5S-139 chaque raison de « Classer » est un code que le serveur accepte pour le Froid', () => {
    const acceptes = RAISONS_FROID.map(([code]) => code)
    expect(RAISONS_CLASSER.filter(([code]) => !acceptes.includes(code))).toEqual([])
  })

  const SANS_CONTACT = ['Faux numéro', 'Doublon', 'Fiche de test']
  const raisonsOffertes = () => within(screen.getByRole('group', { name: 'Pourquoi classer cette fiche ?' })).getAllByRole('button').map((b) => b.textContent)
  const ouvrirClasser = (champs) => {
    monter({ overdue: true, jours_ouvres_retard: 5, ...champs })
    fireEvent.click(within(document.querySelector('.cs-ligne__gestes')).getByRole('button', { name: 'Classer' }))
  }
  it('C1 une fiche qui attend son premier contact ne montre que les raisons acceptées sans contact ; « Nouveau » seul les garde toutes', () => {
    ouvrirClasser({ attend_depuis_heures: 30 })
    expect(raisonsOffertes()).toEqual(SANS_CONTACT)
    cleanup()
    ouvrirClasser({ lead_stage: 'NEW' })
    expect(raisonsOffertes()).toHaveLength(4)
  })
  it('C1 le refus « jamais contacté » remplace les raisons par celles qu’il nomme ; un autre refus les garde', async () => {
    const refus = (phrase) => ({ response: { status: 400, data: { parc_raison: [phrase] } } })
    const patch = vi.spyOn(crmApi, 'updateLead')
      .mockRejectedValueOnce(refus('injoignable exige 5 appels tracés (2 trouvés)'))
      .mockRejectedValueOnce(refus('Choisissez une raison qui ne demande pas de contact : Faux numéro, Doublon ou Fiche de test.'))
    ouvrirClasser({ lead_stage: 'CONTACTED' })
    fireEvent.click(screen.getByRole('button', { name: 'Injoignable après plusieurs essais' }))
    await screen.findByText(/5 appels tracés/)
    expect(raisonsOffertes()).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Projet repoussé' }))
    await waitFor(() => expect(raisonsOffertes()).toEqual(SANS_CONTACT))
    patch.mockRestore()
  })

  it('L5S-139 une fiche signée ne se classe pas d’ici : le Froid dés-accepterait son devis', () => {
    expect(aLEcran({ ...etapeDeType('suivi_appel', 'appel'), lead_stage: SIGNED_STAGE }).menu).toEqual(['Sauter', NOTER, ...SIGNAUX, NUM, 'Confier'])
  })
})

describe('LigneSuivi — L5S-139 les libellés et le survol', () => {
  const lire = (chemin) => readFileSync(resolve(cwd(), chemin), 'utf8')

  it('L5S-139 aucune étiquette écrite dans gestesLigne.js', () => {
    const source = lire('src/features/crm/relances/gestesLigne.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    const etiquettes = [
      ...gestesDeLaTable().map((g) => g.label),
      ...PARCOURS.etapes.flatMap((t) => (t.reponses ?? []).map((r) => r.label)),
      'WhatsApp', 'E-mail', 'Noter', 'Confier',
    ].filter(Boolean)
    expect(etiquettes).toContain('Appeler')
    // Une étiquette s'écrirait entre guillemets ou en texte JSX ; les codes sont en minuscules.
    expect(etiquettes.filter((e) => source.includes(`'${e}'`) || source.includes(`"${e}"`) || source.includes(`\`${e}\``))).toEqual([])
    expect(source).not.toMatch(/libelle|label/)
  })

  it('L5S-139 le libellé entier de la table est le texte et le nom lu du geste, jamais un mot court', () => {
    monter({ ...etapeDeType('planifier', 'appel') })
    const premier = document.querySelector('.cs-ligne__gestes > button')
    expect(premier).toHaveAccessibleName('Oui, la date est calée')
    expect(premier).toHaveTextContent('Oui, la date est calée')
    expect(premier).not.toHaveAttribute('aria-label')
  })

  it('L5S-139 un message : le bouton s’écrit « Sans réponse », jamais « Pas de réponse » ; le libellé entier reste le nom lu', () => {
    monter({ ...etapeDeType('confirmation', 'whatsapp'), message_ouvert_le: new Date().toISOString() })
    const boutons = [...document.querySelectorAll('.cs-ligne__gestes > button')]
    expect(boutons[1]).toHaveTextContent(/^Sans réponse$/)
    expect(boutons[1]).toHaveAccessibleName('Sans réponse — la visite reste prévue')
    expect(document.querySelector('.cs-ligne__gestes').textContent).not.toMatch(/Pas de réponse/)
    cleanup()
    monter({ ...etapeDeType('suivi_message', 'whatsapp'), message_ouvert_le: new Date().toISOString() })
    const simple = [...document.querySelectorAll('.cs-ligne__gestes > button')][1]
    expect(simple).toHaveTextContent(/^Sans réponse$/)
    expect(simple).not.toHaveAttribute('aria-label')
  })

  it('L5S-143 message ouvert depuis l’ERP : un clic, un seul appel d’API, aucun « Confirmer » — la table le dit', async () => {
    monter({ ...etapeDeType('suivi_message', 'whatsapp'), message_ouvert_le: new Date().toISOString() })
    fireEvent.click(screen.getByRole('button', { name: 'Sans réponse' }))
    await waitFor(() => expect(gestes.onFait).toHaveBeenCalledTimes(1))
    expect(gestes.onFait.mock.calls[0][1]).toEqual({ outcome: 'non_joint' })
    expect(screen.queryByRole('button', { name: 'Confirmer' })).toBeNull()
    expect(PARCOURS.gestes.find((g) => g.id === 'sans_reponse').effet).toMatch(/un clic note « pas de réponse »/)
  })

  it('L5S-143 message jamais ouvert : « Pas ouvert » exige la case, puis envoie le même corps qu’aujourd’hui', async () => {
    const etape = etapeDeType('suivi_message', 'whatsapp')
    monter(etape)
    expect(screen.queryByRole('button', { name: 'Sans réponse' })).toBeNull()
    const geste = screen.getByRole('button', { name: 'Pas encore ouvert' })
    expect(geste).toHaveTextContent(/^Pas ouvert$/)
    fireEvent.click(geste)
    const panneau = within(screen.getByTestId('panneau-pasouvert'))
    const envoyer = panneau.getByRole('button', { name: 'Sans réponse' })
    expect(envoyer).toBeDisabled()
    fireEvent.click(panneau.getByRole('checkbox', { name: 'Le message est parti de mon téléphone' }))
    expect(gestes.onFait).not.toHaveBeenCalled()
    fireEvent.click(envoyer)
    await waitFor(() => expect(gestes.onFait).toHaveBeenCalledTimes(1))
    expect(gestes.onFait.mock.calls[0]).toEqual([expect.any(Number), {
      outcome: 'non_joint', body: 'Marquée faite sans ouverture du message depuis l’ERP.',
    }])
  })

  it('L5S-139 « Arrêter » est dans la table, avec le mot du bouton et son motif obligatoire', async () => {
    const onArreter = vi.fn().mockResolvedValue(true)
    const { label, effet } = PARCOURS.gestes.find((g) => g.id === 'arreter')
    render(<ul><AnnulerArreterControl etape={{ id: 1, lead: 30, statut: 'a_faire' }} onArreter={onArreter} /></ul>)
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled()
    fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client parti' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onArreter).toHaveBeenCalledWith(30, 'Client parti'))
    expect(effet).toMatch(/motif, obligatoire/)
  })

  it('L5S-139 le lexique et la table disent le même mot : « Confier », jamais « Déléguer », pour le geste d’une fiche', () => {
    expect(LEXIQUE.confier).toBe('confier')
    expect(PARCOURS.gestes.find((g) => g.id === 'confier').label.toLowerCase()).toBe(LEXIQUE.confier)
  })

  it('L5S-139 aucun geste visible au survol seulement', () => {
    const css = lire('src/styles/lead/46-suivi.css').replace(/\/\*[\s\S]*?\*\//g, '')
    const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, corps]) => [sel.trim(), corps])
    const cache = /(^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(\.0+)?\s*(;|$))/
    const surLeGeste = regles.filter(([sel]) => /\.cs-(geste|plus__bouton|ligne__gestes|plus(?![\w-]))/.test(sel))
    expect(surLeGeste.length).toBeGreaterThan(5)
    expect(surLeGeste.filter(([, corps]) => cache.test(corps)).map(([sel]) => sel)).toEqual([])
    // Le survol n'ajoute qu'une couleur, un trait ou un fond : il ne fait rien apparaître.
    expect(surLeGeste.filter(([sel, corps]) => sel.includes(':hover') && /display|visibility|opacity/.test(corps))).toEqual([])
    monter()
    expect(document.querySelector('.cs-ligne__gestes').innerHTML).not.toMatch(/hover:|group-hover|invisible|opacity-0/)
  })
})

/* L5S-150 — les jours servis par `file.jours_ouvres`. Fuseau et jour fixés : chaque cas dit les boutons, dans
   l'ordre, et la date qui part. */
describe('L5S-150 « Reporter » : des boutons datés', () => {
  const PLAGE = {
    appel: { debut: '09:00', fin: '20:00', pause: { debut: '11:30', fin: '15:00' } },
    message: { debut: '08:30', fin: '20:00', pause: null },
  }
  const jours = (...dates) => dates.map((date) => ({ date, ...PLAGE }))
  const SEMAINES = {
    // vendredi 9 octobre 2026 ; lundi 12 ; mardi 13 ; férié posé au mercredi 14
    vendredi: ['2026-10-09', jours('2026-10-09', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-19')],
    veille: ['2026-10-13', jours('2026-10-13', '2026-10-15', '2026-10-16', '2026-10-19', '2026-10-20', '2026-10-21')],
    lundi: ['2026-10-12', jours('2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-19', '2026-10-20')],
  }
  const ouvrir = (jour, joursOuvres, etape = {}, props = {}) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${jour}T09:00:00Z`) })
    monter({ ...etapeDeType('contact_appel', 'appel'), ...etape }, { joursOuvres, ...props })
    fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
    return within(screen.getByTestId('panneau-reporter'))
  }
  const boutonsJour = (p) => within(p.getByRole('group', { name: 'Jour' })).getAllByRole('button').map((b) => b.textContent)
  afterEach(() => vi.useRealTimers())

  it.each([
    ['un vendredi', 'vendredi', ['Prochain jour travaillélundi 12, 11:00', 'Dans une semainevendredi 16, 11:00'], ['2026-10-12', '2026-10-16']],
    ['une veille de férié', 'veille', ['Prochain jour travailléjeudi 15, 11:00', 'La semaine prochainelundi 19, 11:00', 'Dans une semainemardi 20, 11:00'], ['2026-10-15', '2026-10-19', '2026-10-20']],
    ['un lundi', 'lundi', ['Demainmardi 13, 11:00', 'Cette semainejeudi 15, 11:00', 'Dans une semainelundi 19, 11:00'], ['2026-10-13', '2026-10-15', '2026-10-19']],
  ])('%s : les bonnes dates, une seule fois chacune, et c’est la date écrite qui part', async (_nom, cas, textes, dates) => {
    const [jour, servis] = SEMAINES[cas]
    for (let i = 0; i < dates.length; i += 1) {
      gestes.onReporter.mockReset().mockResolvedValue({})
      const p = ouvrir(jour, servis)
      expect(boutonsJour(p)).toEqual([...textes, 'Date précise…vous choisissez'])
      fireEvent.click(within(p.getByRole('group', { name: 'Jour' })).getAllByRole('button')[i])
      expect(gestes.onReporter.mock.calls.map(([, corps]) => corps)).toEqual([{ rappel_le: dates[i], rappel_heure: '11:00' }])
      await waitFor(() => expect(screen.queryByTestId('panneau-reporter')).toBeNull())
      cleanup()
    }
  })

  it('les heures proposées sont celles où l’on peut appeler ; l’heure touchée est celle du bouton et de l’envoi', () => {
    gestes.onReporter.mockReset().mockResolvedValue({})
    const p = ouvrir(...SEMAINES.lundi)
    expect(within(p.getByRole('group', { name: 'Heure' })).getAllByRole('button').map((b) => b.textContent))
      .toEqual(['09:00', '10:00', '11:00', '15:00', '16:00', '17:00', '18:00', '19:00', 'Sans heure'])
    fireEvent.click(p.getByRole('button', { name: '16:00' }))
    fireEvent.click(p.getByRole('button', { name: /^Demain/ }))
    expect(gestes.onReporter.mock.calls[0][1]).toEqual({ rappel_le: '2026-10-13', rappel_heure: '16:00' })
  })

  it('« Sans heure » : le bouton le dit et aucune heure ne part, ni d’un jour ni d’une date précise', () => {
    gestes.onReporter.mockReset().mockResolvedValue({})
    let p = ouvrir(...SEMAINES.lundi)
    fireEvent.click(p.getByRole('button', { name: 'Sans heure' }))
    expect(boutonsJour(p)[0]).toBe('Demainmardi 13, sans heure')
    fireEvent.click(p.getByRole('button', { name: /^Demain/ }))
    expect(gestes.onReporter.mock.calls[0][1]).toEqual({ rappel_le: '2026-10-13' })
    cleanup()
    gestes.onReporter.mockReset().mockResolvedValue({})
    p = ouvrir(...SEMAINES.lundi)
    fireEvent.click(p.getByRole('button', { name: /^Date précise/ }))
    fireEvent.change(p.getByLabelText('Reporter au'), { target: { value: '2026-10-15' } })
    fireEvent.change(p.getByLabelText(/^Heure/), { target: { value: '' } })
    fireEvent.click(p.getByRole('button', { name: 'Reporter à cette date' }))
    expect(gestes.onReporter.mock.calls[0][1]).toEqual({ rappel_le: '2026-10-15' })
  })

  it('un jour dont la plage ferme l’heure choisie annonce l’heure qui partira vraiment', () => {
    const [jour, servis] = SEMAINES.lundi
    const courts = servis.map((j) => (j.date === '2026-10-13' ? { ...j, appel: { debut: '09:00', fin: '11:00', pause: null } } : j))
    const p = ouvrir(jour, courts)
    expect(boutonsJour(p)[0]).toBe('Demainmardi 13, 09:00')
  })

  it('une seule phrase d’aide, au pied ; `feriesMaroc.js` n’est jamais lu', () => {
    const p = ouvrir(...SEMAINES.lundi)
    expect(p.getAllByText(/^Toucher un jour enregistre tout de suite/)).toHaveLength(1)
    for (const f of ['ReporterRapide.jsx', 'datesSuivi.js']) {
      expect(readFileSync(resolve(cwd(), `src/features/crm/relances/${f}`), 'utf8')).not.toMatch(/import .*feriesMaroc/)
    }
  })

  it('L5S-151 « Reporter » et « À rappeler le… » : les mêmes jours, la même date et la même heure envoyées', () => {
    gestes.onReporter.mockReset().mockResolvedValue({}); gestes.onFait.mockReset().mockResolvedValue({})
    const [jour, servis] = SEMAINES.vendredi
    const p = ouvrir(jour, servis)
    const proposes = boutonsJour(p)
    fireEvent.click(p.getByRole('button', { name: '16:00' }))
    fireEvent.click(p.getByRole('button', { name: /^Dans une semaine/ }))
    cleanup()
    monter(etapeDeType('contact_appel', 'appel'), { joursOuvres: servis })
    fireEvent.click(screen.getByRole('button', { name: 'Il a répondu' }))
    const r = within(screen.getByTestId('panneau-repondu'))
    fireEvent.click(r.getByText(PARCOURS.modeles.rappel.label, { selector: 'b' }).closest('button'))
    expect(boutonsJour(r)).toEqual(proposes)
    fireEvent.click(r.getByRole('button', { name: '16:00' }))
    fireEvent.click(r.getByRole('button', { name: /^Dans une semaine/ }))
    const dates = ({ rappel_le, rappel_heure }) => ({ rappel_le, rappel_heure })
    expect(dates(gestes.onFait.mock.calls[0][1])).toEqual({ rappel_le: '2026-10-16', rappel_heure: '16:00' })
    expect(dates(gestes.onReporter.mock.calls[0][1])).toEqual(dates(gestes.onFait.mock.calls[0][1]))
  })

  it('L5S-151 « Mettre en veille » reste offerte, dit sa différence, et part avec `mode: veille`', () => {
    gestes.onReporter.mockReset().mockResolvedValue({})
    const p = ouvrir(...SEMAINES.lundi)
    const decaler = p.getByTestId('suite-report').textContent
    fireEvent.click(p.getByRole('button', { name: /^Mettre en veille/ }))
    expect(p.getByTestId('suite-report').textContent).toMatch(/se tait jusqu’à cette date/)
    expect(p.getByTestId('suite-report').textContent).not.toBe(decaler)
    fireEvent.click(p.getByRole('button', { name: /^Demain/ }))
    expect(gestes.onReporter.mock.calls[0][1]).toEqual({ rappel_le: '2026-10-13', rappel_heure: '11:00', mode: 'veille' })
  })

  it('L5S-151 ligne ouverte : son « Reporter » ouvre le même panneau, jamais un second formulaire', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-12T09:00:00Z') })
    monter(etapeDeType('contact_appel', 'appel'), { joursOuvres: SEMAINES.lundi[1] })
    fireEvent.click(document.querySelector('.cs-ligne__phrase'))
    // Un seul « Reporter » sous les yeux : celui de la ligne.
    fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
    expect(screen.getAllByTestId('reporter-rapide')).toHaveLength(1)
    expect(screen.queryByLabelText('Reporter au')).toBeNull()
  })

  const precise = (p, date, heure) => {
    fireEvent.click(p.getByRole('button', { name: /^Date précise/ }))
    fireEvent.change(p.getByLabelText('Reporter au'), { target: { value: date } })
    if (heure) fireEvent.change(p.getByLabelText('Heure'), { target: { value: heure } })
    fireEvent.click(p.getByRole('button', { name: 'Reporter à cette date' }))
  }

  it.each([
    ['un jour férié', '2026-10-14', null, /mercredi 14 n’est pas un jour travaillé/],
    ['une heure fermée', '2026-10-16', '12:30', /12:30 est hors des heures ouvertes ce jour-là : de 09:00 à 20:00, sauf de 11:30 à 15:00/],
    ['une date passée', '2026-10-09', null, /déjà passée/],
  ])('L5S-152 %s : écrit sous le champ, rien ne part, la saisie reste', (_nom, date, heure, phrase) => {
    gestes.onReporter.mockReset().mockResolvedValue({})
    const p = ouvrir(...SEMAINES.veille)
    fireEvent.change(p.getByLabelText('Note'), { target: { value: 'Voir le toit' } })
    precise(p, date, heure)
    expect(gestes.onReporter).not.toHaveBeenCalled()
    const refus = p.getByRole('alert')
    expect(refus).toHaveTextContent(phrase)
    expect(p.getByLabelText('Reporter au')).toHaveAttribute('aria-describedby', refus.id)
    expect(p.getByLabelText('Reporter au')).toHaveValue(date)
    expect(p.getByLabelText('Note')).toHaveValue('Voir le toit')
  })

  it('L5S-152 un refus du serveur se lit sous le champ, la date et la note restent', async () => {
    gestes.onReporter.mockReset().mockRejectedValue({ response: { status: 409, data: { erreurs: { rappel_le: 'cette date n’est plus libre.' } } } })
    const p = ouvrir(...SEMAINES.lundi)
    fireEvent.change(p.getByLabelText('Note'), { target: { value: 'Voir le toit' } })
    precise(p, '2026-10-15')
    expect(await p.findByRole('alert')).toHaveTextContent('« Reporter au » : cette date n’est plus libre.')
    expect(p.getByLabelText('Reporter au')).toHaveValue('2026-10-15')
    expect(p.getByLabelText('Note')).toHaveValue('Voir le toit')
  })

  it('L5S-152 un rappel promis : « prévenez-le avant », sans bloquer ; la note part avec le report', () => {
    gestes.onReporter.mockReset().mockResolvedValue({})
    const p = ouvrir(...SEMAINES.lundi, { rappel_convenu_le: '2026-10-12', due_at: '2026-10-12T10:00:00Z' })
    expect(p.getByTestId('rappel-promis')).toHaveTextContent(/^Rappel promis au client à \d{2}:\d{2} : prévenez-le avant/)
    fireEvent.change(p.getByLabelText('Note'), { target: { value: ' Voir le toit ' } })
    fireEvent.click(p.getByRole('button', { name: /^Demain/ }))
    expect(gestes.onReporter.mock.calls[0][1]).toMatchObject({ rappel_le: '2026-10-13', note: 'Voir le toit' })
  })

  it('L5S-152 la note traverse jusqu’au serveur ; sans note, l’appel d’aujourd’hui est inchangé', async () => {
    const avec = vi.spyOn(suiviApi, 'reporterAvecNote').mockResolvedValue({ data: {} })
    const sans = vi.spyOn(crmApi, 'reporterRelanceEtape').mockResolvedValue({ data: {} })
    const envoyer = (payload) => traiterGesteTouche({ action: 'reporter', id: 3, payload, setBusyId: vi.fn() })
    const corps = { rappel_le: '2026-10-13', rappel_heure: '11:00' }
    await envoyer({ ...corps, note: 'Voir le toit' })
    expect(avec).toHaveBeenCalledWith(3, { ...corps, note: 'Voir le toit' })
    await envoyer(corps)
    expect(sans).toHaveBeenCalledWith(3, corps)
    expect(avec).toHaveBeenCalledTimes(1)
  })

  it('L5S-152 la note servie se relit sur la ligne : « Note » sans report, « Note du report » après un report', () => {
    const phrase = (debut) => ({ code: 'note', texte: `${debut} : « Voir le toit »` })
    const vue = monter({ note: 'Voir le toit', nb_reports: 0, phrase: phrase('Note') })
    fireEvent.click(document.querySelector('.cs-ligne__phrase'))
    expect(screen.getByText('Note : « Voir le toit »')).toBeInTheDocument()
    vue.unmount()
    monter({ note: 'Voir le toit', nb_reports: 1, phrase: phrase('Note du report') })
    fireEvent.click(document.querySelector('.cs-ligne__phrase'))
    expect(screen.getByText('Note du report : « Voir le toit »')).toBeInTheDocument()
  })
})

describe('LigneSuivi — L5S-286 les mots de la maquette sous « ⋯ »', () => {
  it('« Pas sur WhatsApp » ouvre la réponse de l’étape, sans rien envoyer d’abord', async () => {
    const onOuvrirMessage = vi.fn()
    monter(etapeDeType('contact_message', 'whatsapp'), { onOuvrirMessage })
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pas sur WhatsApp' }))
    // La réponse de l'étape est choisie, sous « Autre réponse » : il reste à la confirmer.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pas sur WhatsApp' })).toHaveAttribute('aria-pressed', 'true'))
    expect(onOuvrirMessage).not.toHaveBeenCalled()
  })
})

describe('L5S-189 — « Numéro à corriger »', () => {
  const menu = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    return screen.getByRole('group', { name: 'Plus de gestes' })
  }
  const formulaire = () => screen.getByTestId('panneau-numero')
  const signaler = () => fireEvent.click(within(formulaire()).getByRole('button', { name: 'Signaler ce numéro' }))
  beforeEach(() => window.sessionStorage.clear())
  const espion = () => vi.spyOn(suiviApi, 'creerSignal').mockResolvedValue({ data: {} })

  it.each([['appel'], ['whatsapp']])('menu d’une ligne %s : le corps exact, et jamais « Perdu »', async (canal) => {
    const envoi = espion()
    monter(canal === 'appel' ? {} : etapeDeType('contact_message', 'whatsapp'))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Numéro à corriger' }))
    expect(formulaire()).toHaveTextContent('Rien ne part au client.')
    expect(formulaire()).not.toHaveTextContent(/perdu|motif/i)
    expect(within(formulaire()).queryAllByRole('checkbox')).toHaveLength(0)
    fireEvent.change(within(formulaire()).getByRole('textbox'), { target: { value: ' Il manque un chiffre ' } })
    signaler()
    await waitFor(() => expect(screen.queryByTestId('panneau-numero')).toBeNull())
    const { lead, id } = canal === 'appel' ? ETAPE : { ...ETAPE, ...etapeDeType('contact_message', 'whatsapp') }
    expect(envoi.mock.calls).toEqual([[{ lead, etape: id, type: 'numero_a_corriger', texte: 'Il manque un chiffre' }]])
    expect(gestes.onFait).not.toHaveBeenCalled()
  })

  it('le refus se lit sous le champ, le formulaire reste ; au-delà de 500 signes, rien ne part', async () => {
    const envoi = vi.spyOn(suiviApi, 'creerSignal').mockRejectedValue({ response: { data: { erreurs: { texte: ['Texte refusé.'] } } } })
    monter()
    fireEvent.click(within(menu()).getByRole('button', { name: 'Numéro à corriger' }))
    fireEvent.change(within(formulaire()).getByRole('textbox'), { target: { value: 'x'.repeat(501) } })
    signaler()
    expect(within(formulaire()).getByRole('alert')).toHaveTextContent('500 caractères au plus')
    expect(envoi).not.toHaveBeenCalled()
    fireEvent.change(within(formulaire()).getByRole('textbox'), { target: { value: '' } })
    signaler()
    await waitFor(() => expect(within(formulaire()).getByRole('alert')).toHaveTextContent('Texte refusé.'))
  })

  it.each([['Pas joint'], ['Il a répondu']])('depuis « %s », sous les réponses du panneau', async (depart) => {
    const envoi = espion()
    monter(etapeDeType('contact_appel', 'appel'))
    if (depart === 'Il a répondu') {
      fireEvent.click(screen.getByRole('button', { name: 'Il a répondu' }))
      fireEvent.click(within(screen.getByTestId('panneau-repondu')).getByRole('button', { name: 'Autre réponse' }))
    } else {
      fireEvent.click(document.querySelector('.cs-ligne__phrase'))
      fireEvent.click(screen.getByRole('button', { name: 'Fait' }))
    }
    const groupe = await waitFor(() => screen.getByTestId(depart === 'Pas joint' ? 'groupe-pas_joint' : 'groupe-autre'))
    if (groupe.getAttribute('aria-expanded') !== 'true') fireEvent.click(groupe)
    fireEvent.click(screen.getByRole('button', { name: 'Numéro à corriger' }))
    expect(formulaire()).not.toHaveTextContent(/perdu/i)
    signaler()
    await waitFor(() => expect(envoi).toHaveBeenCalledTimes(1))
    expect(envoi.mock.calls[0][0]).toMatchObject({ type: 'numero_a_corriger', texte: '' })
  })

  it('marquée : « Appeler » absent, WhatsApp gardé ; corrigé : « Appeler » revient', () => {
    const vue = monter({ numero_a_corriger: true, ...etapeDeType('contact_message', 'whatsapp') })
    expect(screen.getByText('Numéro à corriger')).toBeInTheDocument()
    expect(document.querySelector('[data-code="whatsapp"]')).not.toBeNull()
    vue.unmount()
    const appel = (numero) => (
      <MemoryRouter><ul><LigneSuivi etape={{ ...ETAPE, numero_a_corriger: numero }} {...gestes} /></ul></MemoryRouter>
    )
    const { rerender } = render(appel(true))
    expect(screen.queryByRole('button', { name: 'Appeler' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Corriger le numéro' })).toHaveAttribute('href', '/crm/leads?lead=30')
    fireEvent.click(document.querySelector('.cs-ligne__phrase'))
    expect(screen.queryByRole('button', { name: /Script d’appel|Appeler/ })).toBeNull()
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
    // Le numéro à corriger n'est pas une fiche « Ne plus contacter ».
    expect(screen.getByTestId('ligne-depliee')).not.toHaveTextContent('Ne plus contacter')
    rerender(appel(false))
    expect(screen.getByRole('button', { name: 'Appeler' })).toBeInTheDocument()
    expect(screen.queryByText('Numéro à corriger')).toBeNull()
  })

  it('juste après le geste, la ligne le dit et ne propose plus « Appeler »', async () => {
    espion()
    monter()
    fireEvent.click(within(menu()).getByRole('button', { name: 'Numéro à corriger' }))
    signaler()
    await waitFor(() => expect(screen.getByRole('link', { name: 'Corriger le numéro' })).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Appeler' })).toBeNull()
  })
})
