import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

import api from '../../api/axios'
import SuiviClient from '../installations/client/SuiviClient'
import DossierClientPage from '../portail/dossier/DossierClientPage'
import { traduire } from './arabe'
import { ARABE_RELU, arabeCharge } from './langueLien'
import PageBilingue from './PageBilingue'
import temoin from '../../../../backend/django_core/apps/portail/tests/arabe_relu.json'

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

const ouvrir = (adresse, page) => render(
  <MemoryRouter initialEntries={[adresse]}>
    <Routes><Route path="/lien/:token" element={page} /></Routes>
  </MemoryRouter>)
// Les noms propres, références et sigles restent en lettres latines, rien d'autre.
const motsFrancais = (texte, permis) => (texte.replace(/^Français/, '').replace('12, rue des Exemples, Casablanca', '').match(/\p{Script=Latin}{2,}/gu) ?? [])
  .filter((mot) => !permis.includes(mot))

describe('PT-41, PT-42 — l’arabe des pages par lien', () => {
  // Le même témoin est affirmé côté messages (`apps/portail/tests/test_txt_messages_client.py`).
  it('question N : l’arabe s’allume côté pages et côté messages, ou d’aucun', () => {
    expect(ARABE_RELU).toBe(temoin.arabe_relu)
  })

  it('avant la relecture : ni bouton ni arabe, sauf pour qui relit avec ?langue=ar', async () => {
    ouvrir('/lien/x', <PageBilingue><p>Bonjour</p></PageBilingue>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(arabeCharge()).toBeNull() // POI-1 : en français, les phrases arabes ne se téléchargent pas
    cleanup()
    const { container } = ouvrir('/lien/x?langue=ar', <PageBilingue><p>Bonjour</p></PageBilingue>)
    expect(container.firstChild).toHaveAttribute('dir', 'ltr') // lisible en attendant
    await screen.findByRole('button', { name: 'Français' })
    expect(container.firstChild).toHaveAttribute('dir', 'rtl')
    fireEvent.click(screen.getByRole('button', { name: 'Français' }))
    expect(container.firstChild).toHaveAttribute('dir', 'ltr')
  })

  it('« Votre dossier » se lit entièrement en arabe', async () => {
    api.get.mockResolvedValueOnce(reponseContrat('portail', 'dossier_client'))
    const { container } = ouvrir('/lien/x?langue=ar', <DossierClientPage />)
    expect(await screen.findByRole('heading', { name: 'ملفكم' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'الأداء بتحويل بنكي' }))
    fireEvent.click(screen.getByRole('button', { name: 'رفض' }))
    expect(motsFrancais(container.textContent, ['Soleil', 'Atlas', 'SARL', 'Banque', 'Exemple', 'Nadia', 'Alaoui',
      'DEV', 'FAC', 'MAD', 'PDF', 'RIB', 'WhatsApp',
      // le nom d'un document partagé est celui que le bureau a écrit
      'Attestation', 'de', 'conformité'])).toEqual([])
  })

  it('la page de suivi se lit entièrement en arabe, à chaque étape', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T09:00:00Z') })
    const suivi = exempleContrat('installations', 'chantier_suivi_client')
    const permis = [...Object.values({
      a: suivi.societe?.nom, b: suivi.salutation_client?.appel, c: suivi.conseiller?.prenom, d: suivi.equipe?.chef_prenom,
      e: suivi.dossier_reseau?.organisme,
    }).filter(Boolean).join(' ').split(/[^\p{L}]+/u), 'WhatsApp']
    suivi.etapes.forEach((_, i) => {
      const etapes = suivi.etapes.map((e, j) => ({ ...e, etat: j < i ? 'fait' : j === i ? 'en_cours' : 'a_venir' }))
      const { container } = ouvrir('/lien/x?langue=ar',
        <PageBilingue><SuiviClient suivi={{ ...suivi, etapes, etape_courante: i + 1 }} onRepondre={vi.fn()} /></PageBilingue>)
      expect(motsFrancais(container.textContent, permis), `étape ${i + 1}`).toEqual([])
      cleanup()
    })
  })

  it.each([
    "L'équipe de Hamza arrive entre\u00a08\u00a0h\u00a0et\u00a09\u00a0h\u00a030.",
    "Notre équipe est attendue cet après-midi.", 'Trois personnes, pendant deux jours.', 'Pendant une journée.',
    'Raccordement\u00a0: arrivée prévue lundi 28\u00a0décembre, à partir de 9\u00a0h.', "Contrôle prévu aujourd'hui.",
    'Mise en service, prévue le 28 décembre', "Mise en service\u00a0: l'équipe est attendue ce matin.",
    'Votre équipe revient mardi 1er\u00a0décembre, dernier jour prévu de la pose.', "Aujourd'hui, jour 1 sur 2.",
    'Garantie de pose\u00a0: 2\u00a0ans · Garantie d\'étanchéité\u00a0: 18\u00a0mois',
    'accepté le lundi 4\u00a0janvier (ONEE), déposé le mardi 1er\u00a0décembre.',
    "déposé. En attente de la réponse de l'organisme.", 'déposé le mardi 1er\u00a0décembre. Un complément est demandé (ONEE).',
    "Vous avez proposé lundi 4\u00a0janvier. Votre demande est transmise à la personne qui suit votre dossier. Tant qu'une "
      + 'nouvelle date n\'est pas fixée avec vous, la pose reste prévue mercredi 23\u00a0décembre.',
    'La pose du mercredi 23\u00a0décembre\u00a0: confirmée avec vous par téléphone.',
    'Ce devis a expiré. Demandez une modification pour en recevoir un à jour.',
    'La signature se fait sur le devis final, après une visite technique gratuite.', 'Demander votre visite gratuite',
    'Visite technique demandée : nous vous contactons pour fixer le jour.', 'Avant la signature de votre devis DEV-1.',
    'Visite technique prévue le 12/01/2027 à 09:30.', 'Visite technique faite : votre devis final est en préparation.', 'À régler',
    'Vous avez annoncé 34\u202f000,00 MAD virés le 15/12/2026, avec votre reçu. La facture reste due jusqu’à ce que nous '
      + 'ayons vu l’argent sur notre compte.',
  ])('dit en arabe : %s', (phrase) => {
    expect(motsFrancais(traduire(phrase), ['Hamza', 'ONEE', 'MAD', 'DEV'])).toEqual([])
  })

  it('le jour et son mois ne se séparent pas ; la virgule du contact est arabe', () => {
    expect(traduire('mardi 5 janvier')).toBe('الثلاثاء 5\u00a0يناير')
    expect(traduire('Salma,')).toBe('\u2068Salma\u2069،')
  })

  it('une phrase inconnue reste en français, jamais un trou', () => {
    expect(traduire('Notice du fabricant')).toBe('Notice du fabricant')
    expect(traduire(null)).toBe(null)
  })
})
