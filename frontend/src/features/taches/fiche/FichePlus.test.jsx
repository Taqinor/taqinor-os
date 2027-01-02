import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ZoneAnnonces } from '../coquille/CoquilleTaches'
import { reinitialiserGestes } from '../lib/gestes'
import Fiche from './Fiche'

const api = vi.hoisted(() => ({
  lireTache: vi.fn(), modifierTache: vi.fn(), poserRappel: vi.fn(), modifierReglages: vi.fn(), annulerGeste: vi.fn(),
  supprimerTache: vi.fn(), restaurerTache: vi.fn(), trancherTache: vi.fn(), attendreTache: vi.fn(), creerTache: vi.fn(),
  modifierRecurrence: vi.fn(), sauterTache: vi.fn(), retirerRappel: vi.fn(), repeterRappel: vi.fn(), rechercher: vi.fn(), recevoirTache: vi.fn(), chercherFiches: vi.fn(),
}))
vi.mock('../../../api/tachesApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }))

/* TCH85 — Fiche → Plus : rappel (+ la question du titre qui écrit `PATCH reglages/`), répéter, durée,
   en attente de…, jalon, lié à, confidentielle, sous-tâches, abandonner, supprimer (dialogue nommant).
   Réponses = échantillons du contrat. */

/** Critique serveur n° 7 — la fiche écrit ses champs en disant ses refus SOUS le champ (`erreurSousLeChamp`). */
const SOUS_LE_CHAMP = { erreurSousLeChamp: true }
const tache = exempleContrat('taches', 'tache')
const ecrite = exempleContrat('taches', 'tache_ecrite')
const AUJOURDHUI = '2026-11-17'
const erreurHttp = (data, status) => Object.assign(new Error('http'), { response: { status, data } })

const monter = (props = {}) => {
  const onFermer = vi.fn()
  render(<div className="tch"><Fiche id={20} aujourdhui={AUJOURDHUI} onFermer={onFermer} {...props} /><ZoneAnnonces /></div>)
  return { onFermer }
}
const ouvrirPlus = async (user) => {
  await screen.findByRole('textbox', { name: 'Titre' })
  await user.click(screen.getByRole('button', { name: 'Plus' }))
}

beforeEach(() => {
  api.lireTache.mockResolvedValue({ data: tache })
  api.modifierTache.mockResolvedValue({ data: ecrite })
  api.poserRappel.mockResolvedValue({ data: ecrite })
  api.modifierReglages.mockResolvedValue({ data: {} })
  api.annulerGeste.mockResolvedValue({ data: {} })
  api.supprimerTache.mockResolvedValue({ data: {} })
  api.restaurerTache.mockResolvedValue({ data: {} })
  api.trancherTache.mockResolvedValue({ data: { geste_id: 5 } })
  api.attendreTache.mockResolvedValue({ data: {} })
  api.creerTache.mockResolvedValue({ data: {} })
  api.modifierRecurrence.mockResolvedValue({ data: {} })
  api.sauterTache.mockResolvedValue({ data: {} })
})
afterEach(() => {
  vi.clearAllMocks()
  reinitialiserGestes()
})

describe('TCH85 — fiche → Plus', () => {
  it('F4 revue #17 — l\'ordre des lignes est celui de la référence (textes.md, « Plus »)', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: { ...tache, lien: { etat: 'ok', libelle: 'Devis D-2026-0042', url: '/ventes/devis/42' } } })
    monter()
    await ouvrirPlus(user)
    const plus = document.querySelector('.fiche-plus')
    const texte = plus.textContent
    const place = (mot) => texte.indexOf(mot)
    // Rappel · Répéter · Étiquettes · Durée · En attente de… · Jalon · Confidentielle · Sous-tâches (TT-47 : « Lié à » est en haut)
    const ordre = ['Rappel', 'Répéter', 'Étiquettes', 'Durée', 'En attente de', 'Jalon', 'Confidentielle']
    const places = ordre.map(place)
    expect(places.every((i) => i >= 0)).toBe(true)
    expect([...places].sort((x, y) => x - y)).toEqual(places)
  })

  it('R2-046 — un rappel ancré se lit sans « 0 jour avant l\'échéance » : jour prévu, jour même, n jours avant', async () => {
    const user = userEvent.setup()
    const rappels = [
      { id: 1, jour: '2026-11-17', heure: '22:00', ancre: 'jour_prevu', decalage_jours: 0, statut: 'en_attente' },
      { id: 2, jour: '2026-11-19', heure: '09:00', ancre: 'echeance', decalage_jours: 0, statut: 'en_attente' },
      { id: 3, jour: '2026-11-18', heure: '18:00', ancre: 'echeance', decalage_jours: -1, statut: 'en_attente' },
      { id: 4, jour: '2026-11-15', heure: '08:00', ancre: 'jour_prevu', decalage_jours: -2, statut: 'en_attente' },
    ]
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels } })
    monter()
    await ouvrirPlus(user)
    const lignes = [...document.querySelectorAll('.fiche-rappel-ligne')].map((p) => p.firstChild.textContent)
    expect(lignes).toEqual([
      'Le jour prévu à 22:00',
      'Le jour même à 09:00',
      "1 jour avant l'échéance à 18:00",
      '2 jours avant le jour prévu à 08:00',
    ])
  })

  it('rappel : posé sur l\'échéance ; la question du titre (1er rappel) écrit PATCH reglages/', async () => {
    const user = userEvent.setup()
    api.poserRappel.mockResolvedValue({ data: { ...ecrite, question_titres: true, rappel: { jour: '2026-11-19', heure: '09:00' } } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'echeance', decalage_jours: 0, heure: '09:00' }, { erreurSousLeChamp: true }))
    const question = await screen.findByRole('group', { name: "Question sur l'écran verrouillé" })
    expect(question).toHaveTextContent('Montrer le titre sur l\'écran verrouillé ?')
    expect(question).toHaveTextContent('Sans réponse, l\'écran verrouillé n\'affiche que des nombres.')
    await user.click(within(question).getByRole('button', { name: 'Oui' }))
    await waitFor(() => expect(api.modifierReglages).toHaveBeenCalledWith({ titres_notifications: true }))
    expect(screen.queryByRole('group', { name: "Question sur l'écran verrouillé" })).toBeNull()
  })

  it('sans échéance, « Le jour même » et « La veille » s\'ancrent au jour prévu : reportée, la tâche garde son rappel', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: { ...tache, echeance: null, echeance_heure: null, jour_prevu: '2026-11-20' } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'La veille' }))
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'jour_prevu', decalage_jours: -1, heure: '09:00' }, SOUS_LE_CHAMP))
  })

  it('« Non » à la question écrit aussi le réglage', async () => {
    const user = userEvent.setup()
    api.poserRappel.mockResolvedValue({ data: { ...ecrite, question_titres: true } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'La veille' }))
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'echeance', decalage_jours: -1, heure: '09:00' }, { erreurSousLeChamp: true }))
    await user.click(await screen.findByRole('button', { name: 'Non' }))
    await waitFor(() => expect(api.modifierReglages).toHaveBeenCalledWith({ titres_notifications: false }))
  })

  it('R4 couture — un refus du serveur se dit SOUS le champ du rappel, jamais en toast (l\'appel porte erreurSousLeChamp)', async () => {
    const user = userEvent.setup()
    api.poserRappel.mockRejectedValueOnce(erreurHttp({ heure: ['Heure attendue (HH:MM).'] }, 400))
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    const bloc = screen.getByRole('region', { name: 'Rappel' })
    expect(await within(bloc).findByText('Heure attendue (HH:MM).')).toHaveAttribute('role', 'alert')
    expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'echeance', decalage_jours: 0, heure: '09:00' }, { erreurSousLeChamp: true })
    // un refus d'ÉTAT nommé `rappel` (plafond de 5 par tâche) se dit au même endroit, et se retire à la pose suivante
    api.poserRappel.mockRejectedValueOnce(erreurHttp({ rappel: ['5 rappels au plus par tâche.'] }, 400))
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    expect(await within(bloc).findByText('5 rappels au plus par tâche.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
    await waitFor(() => expect(within(bloc).queryByRole('alert')).toBeNull())
  })

  describe('TT-60 — l\'heure proposée est à venir (heure de Casablanca)', () => {
    // 16 h UTC en juin = 17 h à Casablanca (seule l'heure compte ici : le jour est la propriété `aujourdhui`)
    beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-06-17T16:00:00Z')) })
    afterEach(() => { vi.useRealTimers() })
    const duJour = { ...tache, jour_prevu: AUJOURDHUI, echeance: null, rappels: [] }

    it('à 17 h, une tâche du jour propose 18:00, et c\'est 18:00 qui part ; la veille ou un autre jour : 09:00', async () => {
      const user = userEvent.setup()
      api.lireTache.mockResolvedValue({ data: duJour })
      monter()
      await ouvrirPlus(user)
      const champHeure = screen.getByLabelText('Heure du rappel')
      expect(champHeure).toHaveValue('18:00')
      await user.click(screen.getByRole('radio', { name: 'Choisir' }))
      fireEvent.change(screen.getByLabelText('Jour du rappel'), { target: { value: '2026-11-20' } })
      expect(champHeure).toHaveValue('09:00')
      await user.click(screen.getByRole('radio', { name: 'Le jour même' }))
      await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
      await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'jour_prevu', decalage_jours: 0, heure: '18:00' }, { erreurSousLeChamp: true }))
    })

    it('une heure tapée n\'est jamais remplacée', async () => {
      const user = userEvent.setup()
      api.lireTache.mockResolvedValue({ data: duJour })
      monter()
      await ouvrirPlus(user)
      fireEvent.change(screen.getByLabelText('Heure du rappel'), { target: { value: '07:15' } })
      expect(screen.getByLabelText('Heure du rappel')).toHaveValue('07:15')
    })
  })

  describe('R4-24 — rappel d\'une tâche SANS jour ni échéance', () => {
    const sansJour = { ...tache, jour_prevu: null, echeance: null, quelque_jour: false, heure_debut: null, rappels: [] }

    it('« Le jour même » / « La veille » ne sont pas proposés : le jour du rappel se choisit, la fiche le dit et propose de poser le jour', async () => {
      const user = userEvent.setup()
      api.lireTache.mockResolvedValue({ data: sansJour })
      monter()
      await ouvrirPlus(user)
      const bloc = screen.getByRole('region', { name: 'Rappel' })
      expect(within(bloc).queryByRole('radio', { name: 'Le jour même' })).toBeNull()
      expect(within(bloc).queryByRole('radio', { name: 'La veille' })).toBeNull()
      expect(bloc).toHaveTextContent("Cette tâche n'a pas de jour : choisis la date du rappel.")
      expect(within(bloc).getByLabelText('Jour du rappel')).toBeInTheDocument()
      // « Poser le jour » ouvre « Quand je la fais » de la fiche
      await user.click(within(bloc).getByRole('button', { name: 'Poser le jour' }))
      expect(screen.getByRole('button', { name: /^Quand je la fais/ })).toHaveAttribute('aria-expanded', 'true')
    })

    it('« Poser le rappel » sans jour choisi : rien ne part, « Choisis le jour du rappel. » SOUS le champ (jamais « Jour : Ce champ ne peut être nul. »)', async () => {
      const user = userEvent.setup()
      api.lireTache.mockResolvedValue({ data: sansJour })
      monter()
      await ouvrirPlus(user)
      await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
      expect(api.poserRappel).not.toHaveBeenCalled()
      const message = screen.getByText('Choisis le jour du rappel.')
      expect(message).toHaveAttribute('role', 'alert')
      expect(screen.getByLabelText('Jour du rappel')).toHaveAttribute('aria-invalid', 'true')
      // le jour choisi : le rappel part avec lui
      await user.type(screen.getByLabelText('Jour du rappel'), '2026-11-20')
      await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
      await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { jour: '2026-11-20', heure: '09:00' }, { erreurSousLeChamp: true }))
      expect(screen.queryByText('Choisis le jour du rappel.')).toBeNull()
    })

    it('un jour prévu sans échéance : « Le jour prévu » et « La veille » (jamais un rappel sur une échéance absente)', async () => {
      const user = userEvent.setup()
      api.lireTache.mockResolvedValue({ data: { ...sansJour, jour_prevu: '2026-11-19' } })
      monter()
      await ouvrirPlus(user)
      const bloc = screen.getByRole('region', { name: 'Rappel' })
      expect(within(bloc).getByRole('radio', { name: 'Le jour même' })).toHaveAttribute('aria-checked', 'true')
      expect(bloc).not.toHaveTextContent("Cette tâche n'a pas de jour")
      await user.click(screen.getByRole('button', { name: 'Poser le rappel' }))
      await waitFor(() => expect(api.poserRappel).toHaveBeenCalledWith(20, { ancre: 'jour_prevu', decalage_jours: 0, heure: '09:00' }, { erreurSousLeChamp: true }))
    })
  })

  it('rouvrir le volet montre les mêmes valeurs (durée, jalon, confidentielle, sous-tâches)', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    const verifier = () => {
      expect(screen.getByRole('spinbutton')).toHaveValue(60)
      expect(screen.getByRole('switch', { name: 'Jalon' })).toHaveAttribute('aria-checked', 'false')
      expect(screen.getByRole('switch', { name: 'Confidentielle' })).toHaveAttribute('aria-checked', 'false')
      expect(screen.getByText('Relire les quantités')).toBeInTheDocument()
    }
    verifier()
    await user.click(screen.getByRole('button', { name: 'Plus' }))
    expect(screen.queryByRole('switch', { name: 'Jalon' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Plus' }))
    verifier()
  })

  it('durée : enregistrée avec le lock_version ; l\'erreur « Entre 5 et 960 minutes. » est sous le champ', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    const champ = screen.getByRole('spinbutton')
    await user.clear(champ)
    await user.type(champ, '90')
    await user.tab()
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { estimation_minutes: 90, lock_version: 4 }, SOUS_LE_CHAMP))

    api.modifierTache.mockRejectedValueOnce(erreurHttp({ estimation_minutes: ['Entre 5 et 960 minutes.'] }, 400))
    await user.clear(champ)
    await user.type(champ, '2')
    await user.tab()
    expect(await screen.findByText('Entre 5 et 960 minutes.')).toBeInTheDocument()
    expect(champ).toHaveValue(2)
  })

  it('jalon et confidentielle s\'écrivent chacun par PATCH', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('switch', { name: 'Jalon' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { jalon: true, lock_version: 4 }, SOUS_LE_CHAMP))
    await user.click(screen.getByRole('switch', { name: 'Confidentielle' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { confidentiel: true, lock_version: 4 }, SOUS_LE_CHAMP))
  })

  it('répéter : « chaque mardi » (jour de la tâche) crée la règle', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'chaque mardi' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledTimes(1))
    expect(api.modifierTache).toHaveBeenCalledWith(20, expect.objectContaining({
      lock_version: 4,
      recurrence: expect.objectContaining({ frequence: 'hebdo', jours_semaine: '0100000', mode: 'calendrier', date_debut: '2026-11-17' }),
    }), SOUS_LE_CHAMP)
  })

  it('répéter, règle existante : libellé du serveur, Sauter cette fois · Arrêter de répéter', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: {
      ...tache,
      recurrente: true,
      recurrence: { id: 9, frequence: 'hebdo', intervalle: 1, jours_semaine: '0100000', jour_du_mois: null, rang_dans_mois: null, mode: 'calendrier', date_debut: '2026-11-17', date_fin: null, actif: true, libelle: 'chaque mardi' },
    } })
    monter()
    await ouvrirPlus(user)
    expect(screen.getByText('chaque mardi', { selector: 'p' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Arrêter de répéter' }))
    await waitFor(() => expect(api.modifierRecurrence).toHaveBeenCalledWith(9, { actif: false }))
    await user.click(screen.getByRole('button', { name: 'Sauter cette fois' }))
    await waitFor(() => expect(api.sauterTache).toHaveBeenCalledWith(20))
  })

  describe('répéter : changer la façon de répéter d\'une série', () => {
    const regle = {
      id: 9, frequence: 'mensuel', intervalle: 1, jours_semaine: '0000100', jour_du_mois: null, rang_dans_mois: -1,
      mode: 'calendrier', date_debut: '2026-10-30', date_fin: null, actif: true, libelle: 'chaque dernier vendredi du mois',
    }
    const ouvrirAvec = async (champs, user) => {
      api.lireTache.mockResolvedValue({ data: { ...tache, recurrente: true, recurrence: { ...regle, ...champs } } })
      monter()
      await ouvrirPlus(user)
    }

    it('le choix remplace TOUTE la règle (jours, rang, quantième) et part du jour de la tâche', async () => {
      const user = userEvent.setup()
      await ouvrirAvec({}, user)
      expect(within(screen.getByRole('radiogroup', { name: 'Répéter' })).queryByRole('radio', { checked: true })).not.toBeInTheDocument() // « dernier vendredi » n'est aucun des choix
      await user.click(screen.getByRole('radio', { name: 'chaque mois le 17' }))
      await waitFor(() => expect(api.modifierRecurrence).toHaveBeenLastCalledWith(9, {
        frequence: 'mensuel', intervalle: 1, jours_semaine: '0000000', jour_du_mois: 17, rang_dans_mois: null,
        mode: 'calendrier', date_debut: '2026-11-17',
      }))
      await user.click(screen.getByRole('radio', { name: 'chaque année le 17/11' }))
      await waitFor(() => expect(api.modifierRecurrence).toHaveBeenLastCalledWith(9, expect.objectContaining({
        frequence: 'annuel', jour_du_mois: null, rang_dans_mois: null, date_debut: '2026-11-17',
      })))
    })

    it('« après fait » et la fin ne se disent qu\'une fois, et le bon choix est coché', async () => {
      const user = userEvent.setup()
      const libelle = "chaque mardi après fait jusqu'au 01/03/2027"
      await ouvrirAvec({ frequence: 'hebdo', jours_semaine: '0100000', rang_dans_mois: null, mode: 'apres_fait', date_fin: '2027-03-01', libelle }, user)
      expect(screen.getByText(libelle, { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: 'chaque mardi' })).toBeChecked()
      await user.click(screen.getByRole('checkbox', { name: 'après fait' })) // décocher suffit : la série change
      await waitFor(() => expect(api.modifierRecurrence).toHaveBeenCalledWith(9, { mode: 'calendrier' }))
    })

    it('« chaque lundi et jeudi » ne coche pas « chaque mardi »', async () => {
      const user = userEvent.setup()
      await ouvrirAvec({ frequence: 'hebdo', jours_semaine: '1001000', rang_dans_mois: null, libelle: 'chaque lundi et jeudi' }, user)
      expect(screen.getByRole('radio', { name: 'chaque mardi' })).not.toBeChecked()
    })

    describe('PT-15 — régler la répétition dans la fiche', () => {
      const dernierEnvoi = async (corps) => waitFor(() => expect(api.modifierRecurrence).toHaveBeenLastCalledWith(9, corps))

      it('jours choisis : lundi et jeudi ; le dernier jour ne s\'enlève pas', async () => {
        const user = userEvent.setup()
        await ouvrirAvec({ frequence: 'hebdo', jours_semaine: '1000000', rang_dans_mois: null, libelle: 'chaque lundi' }, user)
        const jours = within(screen.getByRole('group', { name: 'Jours de la semaine' }))
        expect(jours.getByRole('button', { name: 'lundi' })).toHaveAttribute('aria-pressed', 'true')
        await user.click(jours.getByRole('button', { name: 'lundi' }))
        expect(api.modifierRecurrence).not.toHaveBeenCalled()
        await user.click(jours.getByRole('button', { name: 'jeudi' }))
        await dernierEnvoi({ jours_semaine: '1001000' })
      })

      it('toutes les 2 semaines ; un nombre impossible ne part pas', async () => {
        const user = userEvent.setup()
        await ouvrirAvec({ frequence: 'hebdo', jours_semaine: '1000000', rang_dans_mois: null, libelle: 'chaque lundi' }, user)
        const champ = screen.getByRole('spinbutton', { name: 'Intervalle' })
        await user.clear(champ)
        await user.type(champ, '0{Enter}')
        expect(api.modifierRecurrence).not.toHaveBeenCalled()
        await user.clear(champ)
        await user.type(champ, '2{Enter}')
        await dernierEnvoi({ intervalle: 2 })
      })

      it('le premier lundi du mois', async () => {
        const user = userEvent.setup()
        await ouvrirAvec({}, user) // chaque dernier vendredi
        await user.selectOptions(screen.getByRole('combobox', { name: 'Quel jour du mois' }), 'le premier')
        await dernierEnvoi({ rang_dans_mois: 1, jours_semaine: '0000100', jour_du_mois: null })
        await user.selectOptions(screen.getByRole('combobox', { name: 'Jour de la semaine' }), 'lundi')
        await dernierEnvoi({ rang_dans_mois: -1, jours_semaine: '1000000', jour_du_mois: null })
        await user.selectOptions(screen.getByRole('combobox', { name: 'Quel jour du mois' }), 'le 17')
        await dernierEnvoi({ rang_dans_mois: null, jours_semaine: '0000000', jour_du_mois: 17 })
      })

      it('une fin : à une date, après N fois, puis sans fin', async () => {
        const user = userEvent.setup()
        await ouvrirAvec({ date_fin: '2027-03-01' }, user)
        expect(screen.getByLabelText('Dernier jour de la répétition')).toHaveValue('2027-03-01')
        await user.click(screen.getByRole('radio', { name: 'Sans fin' }))
        await dernierEnvoi({ date_fin: null, fin_apres: null })
        await user.click(screen.getByRole('radio', { name: 'Après…' }))
        await dernierEnvoi({ date_fin: null, fin_apres: 5 })
      })

      it('« Une date » ne s\'écrit qu\'une fois la date choisie', async () => {
        const user = userEvent.setup()
        await ouvrirAvec({ fin_apres: 4, libelle: 'chaque jour, 4 fois', frequence: 'quotidien', rang_dans_mois: null, jours_semaine: '0000000' }, user)
        expect(screen.getByRole('radio', { name: 'chaque jour' })).toBeChecked()
        expect(screen.getByRole('spinbutton', { name: 'Nombre de fois' })).toHaveValue(4)
        await user.click(screen.getByRole('radio', { name: 'Une date' }))
        expect(api.modifierRecurrence).not.toHaveBeenCalled()
        fireEvent.change(screen.getByLabelText('Dernier jour de la répétition'), { target: { value: '2026-12-31' } })
        await dernierEnvoi({ date_fin: '2026-12-31', fin_apres: null })
      })
    })

    it('série arrêtée : plus de libellé ni d\'actions ; choisir la relance', async () => {
      const user = userEvent.setup()
      await ouvrirAvec({ actif: false }, user)
      expect(screen.queryByText(regle.libelle)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Arrêter de répéter' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Sauter cette fois' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('radio', { name: 'chaque jour' }))
      await waitFor(() => expect(api.modifierRecurrence).toHaveBeenCalledWith(9, expect.objectContaining({
        frequence: 'quotidien', actif: true, date_fin: null, date_debut: '2026-11-17',
      })))
    })
  })

  it('en attente de quelqu\'un : « De qui ou de quoi ? » est écrit à la sortie du champ', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    await user.type(screen.getByRole('textbox', { name: 'De qui ou de quoi ?' }), 'Lydec')
    await user.tab()
    // TT-78 — la relance part avec elle : dans 3 jours (mardi 17 → vendredi 20), puis la date tapée
    await waitFor(() => expect(api.attendreTache).toHaveBeenCalledWith(20, { en_attente_de: 'Lydec', relancer_le: '2026-11-20', lock_version: 4 }))
    const quand = screen.getByLabelText('Quand relancer ?')
    expect(screen.getByRole('button', { name: 'Dans 3 jours' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(quand, { target: { value: '2026-11-25' } })
    fireEvent.blur(quand)
    await waitFor(() => expect(api.attendreTache).toHaveBeenLastCalledWith(20, { en_attente_de: 'Lydec', relancer_le: '2026-11-25', lock_version: 4 }))
  })

  it('« Reçu » avant la relance : le nom quitte le champ, le message dit le jour et propose d\'annuler', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: { ...tache, statut: 'en_attente', en_attente_de: 'Lydec', jour_prevu: '2026-11-20' } })
    api.recevoirTache.mockResolvedValue({ data: { tache: { ...tache, statut: 'a_faire', en_attente_de: '' }, geste_id: 9 } })
    monter()
    expect(await screen.findByText('En attente de : Lydec')).toBeInTheDocument() // dit en haut, sans ouvrir « Plus »
    await ouvrirPlus(user)
    expect(screen.getByRole('textbox', { name: 'De qui ou de quoi ?' })).toHaveValue('Lydec')
    api.lireTache.mockResolvedValue({ data: { ...tache, statut: 'a_faire', en_attente_de: '', jour_prevu: '2026-11-17' } })
    await user.click(screen.getByRole('button', { name: 'Reçu' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'De qui ou de quoi ?' })).toHaveValue(''))
    const message = await screen.findByRole('group', { name: 'Geste effectué' })
    expect(message).toHaveTextContent("Reçue · à faire aujourd'hui")
    expect(within(message).getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Quand relancer ?')).not.toBeInTheDocument()
  })

  it('recherche en échec : dite une fois, sous le champ, sans le toast commun', async () => {
    const user = userEvent.setup()
    api.rechercher.mockRejectedValue(erreurHttp({ detail: 'Erreur du serveur.' }, 500))
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'Une autre tâche' }))
    await user.type(screen.getByRole('searchbox', { name: 'Chercher une tâche' }), 'p')
    const alerte = await screen.findByText('Erreur du serveur.')
    expect(alerte).toHaveClass('erreur-champ')
    expect(screen.getAllByText('Erreur du serveur.')).toHaveLength(1)
    expect(api.rechercher).toHaveBeenCalledWith({ q: 'p', limite: 8 }, { suppressErrorToast: true })
    // la recherche suivante réussit : l'erreur d'avant s'en va
    api.rechercher.mockResolvedValue({ data: { taches: [] } })
    await user.type(screen.getByRole('searchbox', { name: 'Chercher une tâche' }), 'o')
    await waitFor(() => expect(screen.queryByText('Erreur du serveur.')).toBeNull())
  })

  it('en attente d\'une autre tâche : cherche, choisit, écrit bloquee_par_id', async () => {
    const user = userEvent.setup()
    api.rechercher.mockResolvedValue({ data: { projets: [], taches: [{ ...tache, id: 43, titre: 'Obtenir le plan' }, { ...tache, id: 20 }] } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'Une autre tâche' }))
    await user.type(screen.getByRole('searchbox', { name: 'Chercher une tâche' }), 'plan')
    await user.click(await screen.findByRole('button', { name: 'Obtenir le plan' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { bloquee_par_id: 43, lock_version: 4 }, SOUS_LE_CHAMP))
    expect(screen.queryByRole('button', { name: 'Devis Settat' })).toBeNull()
  })

  it('critique serveur n° 7 — une boucle de blocage refusée (409 au champ `bloquee_par_id`, rendu en 400 de champ par `tachesApi`) se dit sous « En attente de »', async () => {
    const user = userEvent.setup()
    const message = '« Obtenir le plan » attend déjà « Devis Settat ».'
    const boucle = `Boucle : ${message}`
    api.modifierTache.mockRejectedValueOnce(Object.assign(new Error('http'), {
      response: { status: 400, statutServeur: 409, data: { bloquee_par_id: [boucle], detail: boucle, code: 'state_conflict' } },
    }))
    api.rechercher.mockResolvedValue({ data: { projets: [], taches: [{ ...tache, id: 43, titre: 'Obtenir le plan' }] } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'Une autre tâche' }))
    await user.type(screen.getByRole('searchbox', { name: 'Chercher une tâche' }), 'plan')
    await user.click(await screen.findByRole('button', { name: 'Obtenir le plan' }))
    const alerte = await screen.findByText(boucle)
    expect(alerte).toHaveClass('erreur-champ')
    // sous le choix « En attente de » (dans « Plus »), pas en bas de la fiche ; dit une fois
    expect(alerte.closest('.fiche-plus')).not.toBeNull()
    expect(screen.getAllByText(boucle)).toHaveLength(1)
  })

  it('critique serveur n° 7 — une règle refusée sans message de premier niveau (`{recurrence: {frequence: […]}}`) se dit sous « Répéter »', async () => {
    const user = userEvent.setup()
    api.modifierTache.mockRejectedValueOnce(Object.assign(new Error('http'), {
      response: { status: 400, statutServeur: 409, data: { recurrence: { frequence: ['Requis.'] }, detail: 'Requis.', code: 'state_conflict' } },
    }))
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('radio', { name: 'chaque mardi' }))
    const alerte = await screen.findByText('Requis.')
    expect(alerte).toHaveClass('erreur-champ')
    expect(alerte.closest('.fiche-plus')).not.toBeNull()
  })

  it('sous-tâches : « Découper en sous-tâches » crée l\'enfant et relit la tâche', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    await user.type(screen.getByRole('textbox', { name: 'Découper en sous-tâches' }), 'Faire le devis{Enter}')
    await waitFor(() => expect(api.creerTache).toHaveBeenCalledWith(expect.objectContaining({ titre: 'Faire le devis', parent_id: 20 })))
    await waitFor(() => expect(api.lireTache).toHaveBeenCalledTimes(2))
  })

  it('Abandonner : « Abandonnée · Annuler » et la fiche se ferme', async () => {
    const user = userEvent.setup()
    const { onFermer } = monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Abandonner' }))
    await waitFor(() => expect(api.trancherTache).toHaveBeenCalledWith(20, { choix: 'abandonner', lock_version: 4 }))
    expect(onFermer).toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Abandonnée')
  })

  it('Supprimer : le dialogue NOMME la tâche et ses sous-tâches ; rien n\'est supprimé avant la confirmation', async () => {
    const user = userEvent.setup()
    const { onFermer } = monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    const dialogue = screen.getByRole('alertdialog', { name: 'Supprimer « Devis Settat »' })
    expect(dialogue).toHaveTextContent('1 sous-tâche sera supprimée aussi.')
    expect(api.supprimerTache).not.toHaveBeenCalled()
    await user.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await user.click(screen.getByRole('button', { name: 'Supprimer « Devis Settat »' }))
    await waitFor(() => expect(api.supprimerTache).toHaveBeenCalledWith(20))
    expect(onFermer).toHaveBeenCalled()
    const toast = await screen.findByRole('group', { name: 'Geste effectué' })
    await user.click(within(toast).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.restaurerTache).toHaveBeenCalledWith(20))
  })

  it('R2-047 — la confirmation « Supprimer » est sur SA ligne (hors de la rangée Abandonner · Supprimer), Annuler dedans', async () => {
    const user = userEvent.setup()
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    const dialogue = screen.getByRole('alertdialog', { name: 'Supprimer « Devis Settat »' })
    const rangee = screen.getByRole('button', { name: 'Abandonner' }).parentElement
    expect(rangee.contains(dialogue)).toBe(false)
    expect(dialogue).toHaveClass('fiche-supprimer')
    expect(within(dialogue).getAllByRole('button').map((b) => b.textContent)).toEqual(['Supprimer « Devis Settat »', 'Annuler'])
  })

  it('Supprimer puis Annuler : le geste rendu par le serveur est défait (A7), jamais `restaurer/`', async () => {
    const user = userEvent.setup()
    api.supprimerTache.mockResolvedValue({ data: { geste_id: 77 } })
    api.annulerGeste.mockResolvedValue({ data: { restaurees: [{ objet: 'tache', id: 20 }], conflits: [], deja: false } })
    monter()
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await user.click(screen.getByRole('button', { name: 'Supprimer « Devis Settat »' }))
    const toast = await screen.findByRole('group', { name: 'Geste effectué' })
    await user.click(within(toast).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.annulerGeste).toHaveBeenCalledWith(77))
    expect(api.restaurerTache).not.toHaveBeenCalled()
  })
})

describe('TT-71 — « Insister » sur un rappel posé', () => {
  const r = (id, h, jour = '2026-11-19') => ({ id, jour, heure: h, ancre: '', decalage_jours: 0, statut: 'en_attente' })
  const ouvrir = async (rappels) => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels } })
    api.repeterRappel.mockResolvedValue({ data: { rappel: rappels[0], geste_id: 7 } })
    monter()
    await ouvrirPlus(user)
    return user
  }

  it('cocher la case demande au serveur de faire insister le rappel', async () => {
    const user = await ouvrir([r(1, '16:30')])
    expect(screen.getByText('toutes les 10 min, 3 fois au plus')).toBeInTheDocument()
    const boite = screen.getByRole('checkbox', { name: /Insister/ })
    expect(boite).not.toBeChecked()
    await user.click(boite)
    await waitFor(() => expect(api.repeterRappel).toHaveBeenCalledWith(1, { insister: true }, { erreurSousLeChamp: true }))
  })

  it('trois rappels à dix minutes font UNE ligne ; décocher arrête d\'insister', async () => {
    const user = await ouvrir([r(1, '16:30'), r(2, '16:40'), r(3, '16:50')])
    const lignes = [...document.querySelectorAll('.fiche-rappel-ligne')].map((p) => p.firstChild.textContent)
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatch(/16:30, insiste jusqu'à 16:50$/)
    const boite = screen.getByRole('checkbox', { name: /Insister/ })
    expect(boite).toBeChecked()
    await user.click(boite)
    await waitFor(() => expect(api.repeterRappel).toHaveBeenCalledWith(1, { insister: false }, { erreurSousLeChamp: true }))
  })
})

describe('TT-76 C4 — Plus : lier une tâche existante à une fiche', () => {
  const sansLien = { ...tache, lien: null }
  const resultats = (q) => ({
    data: {
      query: q,
      groups: [
        { type: 'chantier', label: 'Chantiers', results: [{ id: 7, label: 'CH-0007', sublabel: 'Rabat' }] },
        { type: 'facture', label: 'Factures', results: [{ id: 1, label: 'F-0001', sublabel: '' }] },
        { type: 'lead', label: 'Leads', results: [{ id: 12, label: 'Benali', sublabel: 'Casablanca' }] },
      ],
    },
  })
  const ouvrirRecherche = async (user, nom = 'Lier à une fiche') => {
    await ouvrirPlus(user)
    await user.click(screen.getByRole('button', { name: nom }))
    return screen.findByRole('dialog', { name: 'Lier à une fiche' })
  }

  beforeEach(() => {
    api.lireTache.mockResolvedValue({ data: sansLien })
    api.chercherFiches.mockImplementation((q) => Promise.resolve(resultats(q)))
  })

  it('sans lien : cherche dès 2 caractères, groupe les 4 types, ignore les autres, écrit `lien` et offre « Annuler »', async () => {
    const user = userEvent.setup()
    api.modifierTache.mockResolvedValue({ data: { tache: { ...sansLien, lien: { cible: 'crm.lead', id: 12, libelle: 'Lead Benali', url: '/crm/leads/12', etat: 'ok' } }, geste_id: 41 } })
    monter()
    const feuille = await ouvrirRecherche(user)
    const champ = within(feuille).getByRole('searchbox', { name: 'Chercher une fiche' })
    await user.type(champ, 'b')
    await new Promise((fin) => { setTimeout(fin, 400) })
    expect(api.chercherFiches).not.toHaveBeenCalled()
    await user.type(champ, 'en')
    const lead = await within(feuille).findByRole('button', { name: /Benali.*Casablanca/ })
    expect(api.chercherFiches).toHaveBeenCalledTimes(1) // la frappe est groupée
    expect(api.chercherFiches).toHaveBeenCalledWith('ben')
    expect([...feuille.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Leads', 'Chantiers'])
    expect(feuille).not.toHaveTextContent('F-0001')
    await user.click(lead)
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { lien: { cible: 'crm.lead', id: 12 }, lock_version: sansLien.lock_version }, SOUS_LE_CHAMP))
    expect(await screen.findByText('Lead Benali', { exact: false })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.annulerGeste).toHaveBeenCalledWith(41))
  })

  it('une réponse périmée est ignorée ; rien trouvé le dit ; une panne offre « Réessayer »', async () => {
    const user = userEvent.setup()
    let repondreVieux
    api.chercherFiches.mockImplementationOnce(() => new Promise((fin) => { repondreVieux = fin }))
    api.chercherFiches.mockImplementationOnce((q) => Promise.resolve({ data: { query: q, groups: [] } }))
    monter()
    const feuille = await ouvrirRecherche(user)
    const champ = within(feuille).getByRole('searchbox', { name: 'Chercher une fiche' })
    await user.type(champ, 'be')
    await waitFor(() => expect(api.chercherFiches).toHaveBeenCalledWith('be'))
    await user.type(champ, 'x')
    await within(feuille).findByText('Rien pour « bex »')
    repondreVieux(resultats('be'))
    await new Promise((fin) => { setTimeout(fin, 20) })
    expect(within(feuille).queryByRole('button', { name: /Benali/ })).toBeNull()
    api.chercherFiches.mockRejectedValueOnce(erreurHttp({}, 500))
    await user.type(champ, 'y')
    await user.click(await within(feuille).findByRole('button', { name: 'Réessayer' }))
    await within(feuille).findByRole('button', { name: /Benali/ })
    expect(api.chercherFiches).toHaveBeenLastCalledWith('bexy')
  })

  it('avec un lien : « Changer la fiche liée » et « Retirer le lien », annulable', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: tache })
    api.modifierTache.mockResolvedValue({ data: { tache: sansLien, geste_id: 42 } })
    monter()
    await ouvrirPlus(user)
    expect(screen.queryByRole('button', { name: 'Lier à une fiche' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Changer la fiche liée' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Retirer le lien' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { lien: null, lock_version: tache.lock_version }, SOUS_LE_CHAMP))
    expect(await screen.findByRole('button', { name: 'Lier à une fiche' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.annulerGeste).toHaveBeenCalledWith(42))
  })

  it('un refus du serveur (fiche hors portée) se lit sous le bloc du lien', async () => {
    const user = userEvent.setup()
    const phrase = 'Élément introuvable ou hors de ta portée.'
    api.modifierTache.mockRejectedValue(erreurHttp({ lien: [phrase], detail: phrase }, 400))
    monter()
    const feuille = await ouvrirRecherche(user)
    await user.type(within(feuille).getByRole('searchbox', { name: 'Chercher une fiche' }), 'ben')
    await user.click(await within(feuille).findByRole('button', { name: /CH-0007/ }))
    const bloc = screen.getByRole('region', { name: 'Fiche liée' })
    expect(await within(bloc).findByRole('alert')).toHaveTextContent(phrase)
  })

  it('hors ligne : grisé, avec « Possible une fois connecté »', async () => {
    const user = userEvent.setup()
    const reseau = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    api.lireTache.mockResolvedValue({ data: tache })
    monter()
    await ouvrirPlus(user)
    reseau.mockReturnValue(false)
    fireEvent(window, new Event('offline'))
    const bloc = screen.getByRole('region', { name: 'Fiche liée' })
    await waitFor(() => expect(within(bloc).getByRole('button', { name: 'Changer la fiche liée' })).toBeDisabled())
    expect(within(bloc).getByRole('button', { name: 'Retirer le lien' })).toBeDisabled()
    expect(bloc).toHaveTextContent('Possible une fois connecté')
    reseau.mockRestore()
  })
})
