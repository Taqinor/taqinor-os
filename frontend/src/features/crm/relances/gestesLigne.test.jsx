// Nouveau fichier car : le choix des gestes de la ligne est un module neuf, sans essai existant.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { gestesDeLigne } from './gestesLigne'
import LigneSuivi from './LigneSuivi'
import { PARCOURS, typeEtape } from './parcours'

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
afterEach(() => { window.localStorage.clear() })

describe('LigneSuivi — les gestes', () => {
  it('quatre gestes et « ⋯ », sans survol nécessaire', () => {
    monter()
    const noms = within(document.querySelector('.cs-ligne__gestes')).getAllByRole('button')
    expect(noms.map((b) => b.getAttribute('aria-label') ?? b.textContent))
      .toEqual(['Appeler', 'Pas joint', expect.stringContaining('joint'), 'Reporter', 'Plus de gestes pour Client Test'])
  })

  it('« Reporter » ouvre le panneau de report existant', async () => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Reporter' }))
    expect(await screen.findByLabelText(/Reporter au/)).toBeInTheDocument()
  })

  it('le menu range « Passer » et ce que la page lui confie', () => {
    monter({}, { pied: <button type="button">Commande de la page</button> })
    expect(screen.queryByRole('button', { name: 'Passer' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Test' }))
    expect(screen.getByRole('button', { name: 'Passer' })).toBeInTheDocument()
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
const APPEL_CLIENT = { appel: ['Pas joint', 'Client joint'], message: ['Pas de réponse', 'Client joint'] }
const MESSAGE_CLIENT = { message: ['Pas de réponse', 'Le client a répondu'] }
const VISITE_DEBRIEF = 'Oui, client joint après la visite'
const VISITE_TIENT = 'Confirmé — le rendez-vous tient'
const AVEC_CLIENT = [
  ['contact_appel', ['appel'], APPEL_CLIENT],
  ['contact_message', ECRITS, MESSAGE_CLIENT],
  ['appel_apres_reponse', TOUS_CANAUX, APPEL_CLIENT],
  ['message_creneau', TOUS_CANAUX, { appel: [null, 'Le client a répondu'], message: [null, 'Le client a répondu'] }],
  ['dernier_appel', TOUS_CANAUX, APPEL_CLIENT],
  ['rappel_convenu', TOUS_CANAUX, APPEL_CLIENT],
  // Table 2.0 (L5S-077) : « Le client a répondu » existe aussi sur les pièces.
  ['pieces_recues', TOUS_CANAUX, { appel: [null, 'Le client a répondu'], message: [null, 'Le client a répondu'] }],
  ['infos_devis', TOUS_CANAUX, APPEL_CLIENT],
  ['suivi_appel', ['appel'], APPEL_CLIENT],
  ['suivi_message', ECRITS, MESSAGE_CLIENT],
  ['confirmation', TOUS_CANAUX, {
    appel: ['Pas joint', VISITE_TIENT], message: ['Pas de réponse — la visite reste prévue', VISITE_TIENT],
  }],
  ['debrief', TOUS_CANAUX, { appel: ['Pas joint', VISITE_DEBRIEF], message: ['Pas de réponse', VISITE_DEBRIEF] }],
  ['reveil_appel', ['appel'], APPEL_CLIENT],
  ['reveil_message', ECRITS, MESSAGE_CLIENT],
  // Générique écrit : la table n'a pas de réponse « pas de réponse », la colonne reste vide.
  ['generique', TOUS_CANAUX, { appel: ['Pas joint', null], message: [null, null] }],
]
// Les tâches : leur premier geste, à tout canal.
const TACHES = [
  ['devis', 'Devis envoyé — passer à la suite'],
  ['decider_suite', 'Perdu — clore le dossier'],
  ['question_prix', 'Décision prise — reprendre le suivi'],
  ['planifier', 'Oui, la date est calée'],
  ['devis_modifie', 'Devis modifié envoyé — passer à la suite'],
]
const CAS = [
  ...AVEC_CLIENT.flatMap(([id, canaux, colonnes]) => canaux.map((canal) => [id, canal,
    [BOUTON_DU_CANAL[canal], ...colonnes[canal === 'appel' ? 'appel' : 'message'], 'Reporter'], ['Passer']])),
  ...TACHES.flatMap(([id, geste]) => TOUS_CANAUX.map((canal) => [id, canal, [geste, null, null, 'Reporter'], []])),
]

const etapeDeType = (id, canal) => {
  const { cles, libelles, cadences } = PARCOURS.etapes.find((t) => t.id === id).reconnaissance
  return {
    cle: cles?.[0], libelle: libelles?.[0] ?? 'Étape de test', cadence: cadences?.[0] ?? 'autre', canal,
    lead_whatsapp: '+212500000001',
  }
}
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

  it.each(CAS)('%s (%s) : les mêmes gestes à l’heure et très en retard', (id, canal, colonnes, menu) => {
    const etape = etapeDeType(id, canal)
    expect(typeEtape(etape).id).toBe(id)
    expect(aLEcran(etape)).toEqual({ colonnes, menu })
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 12 })).toEqual({ colonnes, menu })
  })

  it('un appel de décision très en retard : « Classer le dossier » monte sur la ligne', () => {
    const etape = { ...etapeDeType('suivi_appel', 'appel'), appel_decision: true }
    expect(aLEcran(etape)).toEqual({
      colonnes: ['Appeler', 'Pas joint', 'Client joint', 'Reporter'], menu: ['Passer', 'Classer le dossier'],
    })
    // Quatre jours : sous le seuil, rien ne bouge.
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 4 }).colonnes).toEqual(['Appeler', 'Pas joint', 'Client joint', 'Reporter'])
    expect(aLEcran({ ...etape, overdue: true, jours_ouvres_retard: 12 })).toEqual({
      colonnes: ['Appeler', 'Classer le dossier', 'Client joint', 'Reporter'], menu: ['Pas joint', 'Passer'],
    })
  })
})
