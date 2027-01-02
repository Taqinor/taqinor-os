import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../test/matchMedia'
import { reinitialiserGestes } from '../../features/taches/lib/gestes'
import { ajouterAgendaExterne, exporterMesDonnees, lireReglages, listerAgendasExternes, modifierAgendaExterne } from '../../api/tachesApi'
import { listerJetons, modifierReglages, rafraichirAgendaExterne, retirerAgendaExterne, toutEffacer, lireBadge, saisieRapide } from '../../api/tachesApi'
import { memoryStore } from '../../lib/offlineOutbox'
import { creerFile, definirCompteFile, enfilerAjout, rejouerFile, remplacerFile } from '../../features/taches/horsligne/captureQueue'
import { ecrireJournee, lireJournee } from '../../features/taches/horsligne/cacheJournee'
import { reinitialiserBadgeTaches } from '../../features/taches/useBadgeTaches'
import Reglages from './Reglages'

vi.mock('../../api/tachesApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lireReglages: vi.fn(),
  modifierReglages: vi.fn(),
  exporterMesDonnees: vi.fn(),
  toutEffacer: vi.fn(),
  listerAgendasExternes: vi.fn(),
  listerJetons: vi.fn(),
  ajouterAgendaExterne: vi.fn(),
  modifierAgendaExterne: vi.fn(),
  rafraichirAgendaExterne: vi.fn(),
  retirerAgendaExterne: vi.fn(),
  lireBadge: vi.fn(),
  saisieRapide: vi.fn(),
}))

/* TCH108 — Réglages (cœur) : rubriques, Vie privée MOT POUR MOT (relue dans textes.md §6), Mes données
   (Exporter, Tout effacer EFFACER), Avancé (messages sans délai, agendas externes). Contrats :
   reglages.json, agendas_externes.json, agenda_externe.json, mes_donnees.json, tout_effacer.json. */

const exemple = (nom) => structuredClone(exempleContrat('taches', nom))
const erreur400 = (corps) => Object.assign(new Error('400'), { response: { status: 400, data: corps } })

function Lieu() {
  return <span data-testid="lieu">{useLocation().pathname}</span>
}

function monter(url = '/taches/reglages') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/taches/reglages/:rubrique?" element={<Reglages />} />
        <Route path="*" element={<Lieu />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  lireReglages.mockResolvedValue({ data: exemple('reglages') })
  listerAgendasExternes.mockResolvedValue({ data: exemple('agendas_externes') })
  listerJetons.mockResolvedValue({ data: exemple('jetons_liste') })
  lireBadge.mockResolvedValue({ data: { n: 0, jour: '2026-11-19', a_trier: 0 } })
})
afterEach(() => { vi.clearAllMocks(); reinitialiserGestes(); reinitialiserBadgeTaches() })

function paragraphesDeLaReference() {
  const source = readFileSync(resolve(process.cwd(), '..', 'docs', 'taches', 'reference', 'textes.md'), 'utf8')
  const bloc = source.slice(source.indexOf('## 6. Réglages → Vie privée'), source.indexOf('Sous le texte : interrupteur'))
  const lignes = bloc.split(/\r?\n/).filter((l) => l.startsWith('>')).map((l) => l.replace(/^>\s?/, ''))
  const paragraphes = []
  let courant = []
  for (const ligne of lignes) {
    if (ligne.trim() === '') { if (courant.length) paragraphes.push(courant.join(' ')); courant = [] } else courant.push(ligne.trim())
  }
  if (courant.length) paragraphes.push(courant.join(' '))
  return paragraphes.map((p) => p.replaceAll('**', ''))
}

describe('TCH108 — Réglages', () => {
  it('liste les rubriques construites avec leur résumé, et ouvre celle qu\'on touche', async () => {
    monter()
    const liste = await screen.findByRole('list')
    const lignes = within(liste).getAllByRole('listitem')
    expect(lignes.map((l) => l.querySelector('b').textContent)).toEqual(['Notifications', 'Mon iPhone', 'Vie privée', "L'ERP me suggère", 'Mes données', 'Avancé'])
    expect(within(liste).getByText('Ce qui part au Copilote, qui peut lire')).toBeInTheDocument()
    expect(within(liste).getByText('Télécharger, tout effacer')).toBeInTheDocument()
    await userEvent.click(within(liste).getByRole('button', { name: /Avancé/ }))
    expect(await screen.findByRole('switch', { name: 'Messages sans délai' })).toBeInTheDocument()
  })

  it('/reglages/iphone?etape=calendrier ouvre l\'étape calendrier : « Mes agendas » et « Adresse de l\'agenda » rendus', async () => {
    monter('/taches/reglages/iphone?etape=calendrier')
    expect(await screen.findByRole('heading', { name: 'Mes agendas' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /^Adresse de l'agenda/ })).toBeInTheDocument()
  })

  it('là où le lien se crée : changer de mot de passe l\'arrête, dit une fois', async () => {
    monter('/taches/reglages/iphone?etape=calendrier')
    await screen.findByRole('button', { name: 'Créer le lien du calendrier' })
    expect(screen.getAllByText('Si tu changes ton mot de passe, ce lien s\'arrête : recrée-le ici.')).toHaveLength(1)
  })

  it('Avancé ne porte plus « Mes agendas » (il vit dans Mon iPhone)', async () => {
    monter('/taches/reglages/avance')
    await screen.findByRole('switch', { name: 'Messages sans délai' })
    expect(screen.queryByRole('heading', { name: 'Mes agendas' })).toBeNull()
  })

  it('Vie privée : le texte est celui de la référence, mot pour mot', async () => {
    const { container } = monter('/taches/reglages/vie-privee')
    await screen.findByRole('switch', { name: 'Comprendre mon rythme' })
    const attendus = paragraphesDeLaReference()
    expect(attendus.length).toBeGreaterThanOrEqual(10)
    const verite = container.querySelector('.es-verite')
    const rendus = [verite.querySelector('h2'), ...verite.querySelectorAll('p')].map((n) => n.textContent.replace(/\s+/g, ' ').trim())
    expect(rendus).toEqual(attendus)
  })

  it('Vie privée : « Comprendre mon rythme » est lu, se bascule et le lien mène à Mes données', async () => {
    modifierReglages.mockResolvedValue({ data: {} })
    monter('/taches/reglages/vie-privee')
    const interrupteur = await screen.findByRole('switch', { name: 'Comprendre mon rythme' })
    expect(interrupteur).toBeChecked()
    await userEvent.click(interrupteur)
    expect(modifierReglages).toHaveBeenCalledWith({ comprendre_mon_rythme: false })
    expect(await screen.findByRole('switch', { name: 'Comprendre mon rythme', checked: false })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mes données' }))
    expect(await screen.findByRole('button', { name: 'Tout effacer' })).toBeInTheDocument()
  })

  it('un réglage refusé garde son état et dit pourquoi sous lui', async () => {
    modifierReglages.mockRejectedValue(erreur400({ messages_sans_delai: ['Non modifiable ici.'] }))
    monter('/taches/reglages/avance')
    const interrupteur = await screen.findByRole('switch', { name: 'Messages sans délai' })
    await userEvent.click(interrupteur)
    expect(await screen.findByRole('alert')).toHaveTextContent('Non modifiable ici.')
    expect(screen.getByRole('switch', { name: 'Messages sans délai' })).not.toBeChecked()
  })

  it('Mes données : Exporter lit le fichier ; Tout effacer exige EFFACER puis revient à Aujourd\'hui', async () => {
    exporterMesDonnees.mockResolvedValue({ data: exemple('mes_donnees') })
    toutEffacer.mockResolvedValue({ data: exemple('tout_effacer') })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    monter('/taches/reglages/donnees')
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger mes données' }))
    expect(exporterMesDonnees).toHaveBeenCalledTimes(1)
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Tout effacer ?' })
    expect(within(dialogue).getByText(/Tes tâches, projets, réglages et jetons de cette société/)).toBeInTheDocument()
    await userEvent.type(within(dialogue).getByRole('textbox', { name: 'Confirmation' }), 'effacer')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(await within(dialogue).findByRole('alert')).toHaveTextContent('Tape EFFACER pour confirmer.')
    expect(toutEffacer).not.toHaveBeenCalled()

    await userEvent.clear(within(dialogue).getByRole('textbox', { name: 'Confirmation' }))
    await userEvent.type(within(dialogue).getByRole('textbox', { name: 'Confirmation' }), 'EFFACER')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(toutEffacer).toHaveBeenCalledWith({ confirmation: 'EFFACER' })
    expect(await screen.findByTestId('lieu')).toHaveTextContent('/taches/aujourdhui')
  })

  it('R3-097 — après « Tout effacer », la pastille « À trier » se relit tout de suite (badge/ forcé)', async () => {
    toutEffacer.mockResolvedValue({ data: exemple('tout_effacer') })
    monter('/taches/reglages/donnees')
    await userEvent.click(await screen.findByRole('button', { name: 'Tout effacer' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Tout effacer ?' })
    await userEvent.type(within(dialogue).getByRole('textbox', { name: 'Confirmation' }), 'EFFACER')
    expect(lireBadge).not.toHaveBeenCalled()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(toutEffacer).toHaveBeenCalledTimes(1)
    expect(lireBadge).toHaveBeenCalledTimes(1)
  })

  it('Tout effacer empêché (409 `effacement_occupe`) : la phrase du serveur sous le champ, la feuille reste, on peut réessayer', async () => {
    const occupe = exempleContrat('taches', 'erreurs').effacement_occupe
    toutEffacer.mockRejectedValueOnce(Object.assign(new Error('409'), { response: { status: 409, data: occupe } }))
    toutEffacer.mockResolvedValueOnce({ data: exemple('tout_effacer') })
    monter('/taches/reglages/donnees')
    await userEvent.click(await screen.findByRole('button', { name: 'Tout effacer' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Tout effacer ?' })
    await userEvent.type(within(dialogue).getByRole('textbox', { name: 'Confirmation' }), 'EFFACER')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(await within(dialogue).findByRole('alert')).toHaveTextContent("Rien n'a été effacé : tes données étaient en cours d'utilisation. Réessaie dans un instant.")
    expect(within(dialogue).getByRole('textbox', { name: 'Confirmation' })).toHaveValue('EFFACER')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(await screen.findByTestId('lieu')).toHaveTextContent('/taches/aujourdhui')
  })

  it('Tout effacer vide aussi la file et la journée gardées sur cet appareil', async () => {
    const occupe = exempleContrat('taches', 'erreurs').effacement_occupe
    toutEffacer.mockRejectedValueOnce(Object.assign(new Error('409'), { response: { status: 409, data: occupe } }))
    toutEffacer.mockResolvedValueOnce({ data: exemple('tout_effacer') })
    saisieRapide.mockRejectedValue(Object.assign(new Error('503'), { response: { status: 503, data: {} } }))
    const store = memoryStore()
    const file = creerFile({ store })
    remplacerFile(file)
    window.localStorage.clear()
    monter('/taches/reglages/donnees')
    await userEvent.click(await screen.findByRole('button', { name: 'Tout effacer' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Tout effacer ?' })
    expect(dialogue).toHaveTextContent('ni tes autres appareils ne sont touchés ; sur cet appareil, les gestes en attente et la journée gardée sont effacés aussi.')

    definirCompteFile(7, 1)
    await enfilerAjout([{ index: 0, collage: 0, client_id: 'c1:0', titre: 'Rdv notaire' }])
    await rejouerFile(file) // 503 : l'ajout reste en file
    ecrireJournee(7, 1, '2026-11-19', { titre: 'Rdv notaire' }, new Date('2026-11-19T09:00:00'))
    const gardees = ['taqinor:draft:taches:plan-projet:3', 'taches:brouillon:1:7', 'taches:fiche:1:7:42', 'taches:conflits:7']
    for (const cle of gardees) window.localStorage.setItem(cle, '"Rdv notaire"')
    window.localStorage.setItem('taqinor:taches:sans-delai:7', '1') // un réglage d'affichage : pas touché
    const clesTaches = () => Object.keys(window.localStorage)
      .filter((c) => c.startsWith('taches:') || c.startsWith('taqinor:draft:taches:'))

    await userEvent.type(within(dialogue).getByRole('textbox', { name: 'Confirmation' }), 'EFFACER')
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    await within(dialogue).findByRole('alert') // 409 : rien n'est vidé
    expect(await file.count()).toBe(1)
    expect(clesTaches()).toHaveLength(5)

    saisieRapide.mockClear()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Tout effacer' }))
    expect(await screen.findByTestId('lieu')).toHaveTextContent('/taches/aujourdhui')
    expect(await creerFile({ store }).pending()).toEqual([]) // relu comme après un rechargement
    expect(clesTaches()).toEqual([])
    expect(lireJournee(7, 1, '2026-11-19')).toBeNull()
    expect(window.localStorage.getItem('taqinor:taches:sans-delai:7')).toBe('1')
    definirCompteFile(7, 1)
    await rejouerFile(file) // retour du réseau : rien n'est recréé
    expect(saisieRapide).not.toHaveBeenCalled()
    remplacerFile(null)
    definirCompteFile(null)
    window.localStorage.clear()
  })

  it('Mon iPhone : les agendas (étape 2) sont listés avec leur état lisible ; Avancé : « Messages sans délai » se pose', async () => {
    modifierReglages.mockResolvedValue({ data: {} })
    monter('/taches/reglages/iphone')
    await userEvent.click(await screen.findByRole('button', { name: /Voir tes tâches dans le Calendrier/ }))
    expect(await screen.findByText('Microsoft 365 · outlook.office365.com')).toBeInTheDocument()
    expect(screen.getByText('À jour à 09:05.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Avancé/ }))
    await userEvent.click(await screen.findByRole('switch', { name: 'Messages sans délai' }))
    expect(modifierReglages).toHaveBeenCalledWith({ messages_sans_delai: true })
    expect(await screen.findByRole('switch', { name: 'Messages sans délai', checked: true })).toBeInTheDocument()
  })

  it('Mon iPhone : ajouter un agenda, refus d\'une adresse sous le champ, rafraîchir, masquer et retirer', async () => {
    const refus = { ...exemple('agenda_externe'), id: 3, libelle: 'Bureau', hote: 'agenda.example', dernier_etat: 'illisible' }
    ajouterAgendaExterne.mockRejectedValueOnce(erreur400({ url: ['3 agendas au plus.'] }))
    ajouterAgendaExterne.mockResolvedValueOnce({ data: refus })
    rafraichirAgendaExterne.mockResolvedValue({ data: { ...exemple('agenda_externe'), dernier_etat: 'injoignable' } })
    modifierAgendaExterne.mockResolvedValue({ data: { ...exemple('agenda_externe'), actif: false } })
    retirerAgendaExterne.mockResolvedValue({ data: null })
    monter('/taches/reglages/iphone')
    await userEvent.click(await screen.findByRole('button', { name: /Voir tes tâches dans le Calendrier/ }))
    await screen.findByText('Microsoft 365 · outlook.office365.com')

    const adresse = screen.getByRole('textbox', { name: "Adresse de l'agenda (https://… ou webcal://…)" })
    await userEvent.type(adresse, 'https://agenda.example/a.ics')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('3 agendas au plus.')
    expect(adresse).toHaveValue('https://agenda.example/a.ics')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(ajouterAgendaExterne).toHaveBeenLastCalledWith({ url: 'https://agenda.example/a.ics', libelle: '' }, { erreurSousLeChamp: true })
    expect(await screen.findByText('Bureau · agenda.example')).toBeInTheDocument()
    expect(screen.getByText(/Agenda illisible : ce n'est pas une adresse de calendrier \(\.ics\)\./)).toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('button', { name: 'Rafraîchir' })[0])
    expect(rafraichirAgendaExterne).toHaveBeenCalledWith(2)
    expect(await screen.findByText(/Agenda injoignable pour l'instant\./)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: 'Afficher Microsoft 365' }))
    expect(modifierAgendaExterne).toHaveBeenCalledWith(2, { actif: false })

    await userEvent.click(screen.getAllByRole('button', { name: 'Retirer' })[0])
    const dialogue = await screen.findByRole('dialog', { name: 'Retirer « Microsoft 365 » ?' })
    expect(within(dialogue).getByText(/Ses rendez-vous disparaissent de Tâches ; ton agenda n'est pas touché\./)).toBeInTheDocument()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Retirer' }))
    expect(retirerAgendaExterne).toHaveBeenCalledWith(2)
    expect(screen.queryByText('Microsoft 365 · outlook.office365.com')).toBeNull()
  })

  it('R2-130 — Mes données : les deux gestes forment UNE liste groupée de deux rangées, sans vide de 150 pt entre eux', async () => {
    const { container } = monter('/taches/reglages/donnees')
    await screen.findByRole('button', { name: 'Télécharger mes données' })
    const groupe = container.querySelector('.es-groupe-actions')
    expect(groupe).not.toBeNull()
    expect([...groupe.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Télécharger mes données', 'Tout effacer'])
    expect(container.querySelector('.es-loin')).toBeNull()
  })

  it('R2-127 — pendant la lecture d\'une adresse : « Lecture de l\'agenda… », le bouton est tenu, puis l\'injoignable se dit sous le champ', async () => {
    let refuser
    ajouterAgendaExterne.mockReturnValueOnce(new Promise((_resolve, rejeter) => { refuser = rejeter }))
    monter('/taches/reglages/iphone')
    await userEvent.click(await screen.findByRole('button', { name: /Voir tes tâches dans le Calendrier/ }))
    await screen.findByText('Microsoft 365 · outlook.office365.com')
    await userEvent.type(screen.getByRole('textbox', { name: "Adresse de l'agenda (https://… ou webcal://…)" }), 'https://agenda-invalide.example/x.ics')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(await screen.findByText("Lecture de l'agenda…", { selector: 'p' })).toHaveAttribute('role', 'status')
    expect(screen.getByRole('button', { name: "Lecture de l'agenda…" })).toBeDisabled()
    expect(ajouterAgendaExterne).toHaveBeenCalledTimes(1)
    await act(async () => { refuser(erreur400({ url: ['Adresse injoignable : vérifie le lien.'] })) })
    expect(await screen.findByRole('alert')).toHaveTextContent('Adresse injoignable : vérifie le lien.')
    expect(screen.queryByText("Lecture de l'agenda…", { selector: 'p' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled()
  })

  it('R2-127 — un agenda jamais lu avec succès le dit ; un agenda lu une fois dit QUAND, même s\'il échoue ensuite', async () => {
    const jamais = { ...exemple('agenda_externe'), id: 5, libelle: 'Jamais', hote: 'jamais.example', dernier_etat: '', dernier_chargement_le: null }
    const echoue = { ...exemple('agenda_externe'), id: 6, libelle: 'Ancien', hote: 'ancien.example', dernier_etat: 'delai', dernier_chargement_le: '2026-11-17T09:05:00+01:00' }
    const lu = { ...exemple('agenda_externe'), id: 7, libelle: 'Lu', hote: 'lu.example', dernier_etat: '', dernier_chargement_le: '2026-11-17T09:05:00+01:00' }
    listerAgendasExternes.mockResolvedValue({ data: { results: [jamais, echoue, lu] } })
    monter('/taches/reglages/iphone')
    await userEvent.click(await screen.findByRole('button', { name: /Voir tes tâches dans le Calendrier/ }))
    const ligne = async (nom) => (await screen.findByText(nom)).closest('li')
    expect(await ligne('Jamais · jamais.example')).toHaveTextContent('Pas encore lu.')
    expect(await ligne('Ancien · ancien.example')).toHaveTextContent(/Agenda trop lent à répondre\. Dernière lecture réussie : .* 09:05\./)
    expect(await ligne('Lu · lu.example')).toHaveTextContent(/Dernière lecture réussie : .* 09:05\./)
    expect(await ligne('Lu · lu.example')).not.toHaveTextContent('Pas encore lu')
  })

  it('passe visuelle n° 47 — iPhone : une rubrique s\'ouvre en sous-page (son titre, « ‹ Réglages », liste cachée)', async () => {
    const avant = window.matchMedia
    mockMatchMedia(true)
    try {
      const { container } = monter('/taches/reglages/donnees')
      expect(await screen.findByRole('heading', { level: 1, name: 'Mes données' })).toBeInTheDocument()
      expect(container.querySelector('.es-reglages-grille')).toHaveClass('es-ouverte')
      expect(screen.queryByRole('heading', { level: 2, name: 'Mes données' })).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Réglages' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Réglages' })).toBeInTheDocument()
      expect(container.querySelector('.es-reglages-grille')).not.toHaveClass('es-ouverte')
    } finally {
      window.matchMedia = avant
    }
  })

  it('passe visuelle n° 47 — bureau : la liste reste à gauche, le panneau porte le nom de la rubrique', async () => {
    monter('/taches/reglages/notifications')
    expect(await screen.findByRole('heading', { level: 2, name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Réglages' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réglages' })).toBeNull()
  })

  it('R2-128 — bureau : /reglages ouvre « Notifications » d\'office, une seule rubrique est marquée courante', async () => {
    const { container } = monter('/taches/reglages')
    expect(await screen.findByRole('heading', { level: 2, name: 'Notifications' })).toBeInTheDocument()
    expect(container.querySelectorAll('.es-rubrique[aria-current="page"]')).toHaveLength(1)
    expect(container.querySelector('.es-rubrique[aria-current="page"]')).toHaveTextContent('Notifications')
  })

  it('R2-128 — iPhone : la sous-page a UN retour, celui de la coquille (`retour`), et la liste n\'ouvre rien d\'office', async () => {
    const avant = window.matchMedia
    mockMatchMedia(true)
    try {
      const { container } = monter('/taches/reglages/donnees')
      await screen.findByRole('heading', { level: 1, name: 'Mes données' })
      expect(container.querySelectorAll('.entete-retour')).toHaveLength(1)
      expect(container.querySelector('.ep-retour')).toBeNull()
      expect(screen.getAllByRole('button', { name: 'Réglages' })).toHaveLength(1)
      cleanup()
      monter('/taches/reglages')
      expect(await screen.findByRole('heading', { level: 1, name: 'Réglages' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 2, name: 'Notifications' })).toBeNull()
    } finally {
      window.matchMedia = avant
    }
  })

  it('un échec de lecture dit « Pas à jour » et garde la liste des rubriques', async () => {
    lireReglages.mockRejectedValueOnce(new Error('Network Error'))
    monter()
    expect(await screen.findByText('Pas à jour')).toBeInTheDocument()
    expect(screen.getByRole('list')).toBeInTheDocument()
  })
})

describe('TT-95 — les raccourcis à une lettre se coupent', () => {
  afterEach(() => { window.localStorage.clear() })

  it('allumés par défaut ; coupés : gardé sur l\'appareil, sans requête, `n` et l\'aide se taisent', async () => {
    const saisies = vi.fn()
    window.addEventListener('taqinor:taches:saisir', saisies)
    const premier = monter('/taches/reglages/avance')
    const interrupteur = await screen.findByRole('switch', { name: 'Raccourcis clavier' })
    expect(interrupteur).toBeChecked()
    await userEvent.keyboard('n')
    expect(saisies).toHaveBeenCalledTimes(1)
    await userEvent.keyboard('{Escape}')
    await userEvent.click(interrupteur)
    expect(interrupteur).not.toBeChecked()
    expect(modifierReglages).not.toHaveBeenCalled()
    premier.unmount()
    monter('/taches/reglages/avance')
    expect(await screen.findByRole('switch', { name: 'Raccourcis clavier' })).not.toBeChecked()
    saisies.mockClear()
    await userEvent.keyboard('n')
    expect(saisies).not.toHaveBeenCalled()
    window.removeEventListener('taqinor:taches:saisir', saisies)
  })
})

describe('TT-95 — `?`, `/` et `*` se coupent avec les lettres (fondateur 02/01/2027)', () => {
  afterEach(() => { window.localStorage.clear() })

  it.each([['allumés', '', true], ['coupés', '0', false]])('raccourcis %s', async (_nom, garde, allumes) => {
    window.localStorage.setItem('taqinor:taches:raccourcis-lettre', garde)
    const erp = vi.fn() // l'écouteur général de l'ERP, posé sur `window` : il ne reçoit jamais ces touches ici
    window.addEventListener('keydown', erp)
    monter('/taches/reglages/avance')
    await screen.findByRole('switch', { name: 'Raccourcis clavier' })
    await userEvent.keyboard('?')
    expect(screen.queryAllByRole('dialog', { name: 'Touches de Tâches' })).toHaveLength(allumes ? 1 : 0)
    if (allumes) await userEvent.keyboard('{Escape}')
    erp.mockClear()
    await userEvent.keyboard('/')
    expect(erp).not.toHaveBeenCalled()
    expect(screen.queryAllByRole('switch', { name: 'Raccourcis clavier' })).toHaveLength(allumes ? 0 : 1) // `/` quitte pour la Recherche
    window.removeEventListener('keydown', erp)
  })
})

describe('TT-98 — la pastille : ce qu\'elle compte, et le point', () => {
  afterEach(() => { window.localStorage.clear(); delete navigator.setAppBadge; delete navigator.clearAppBadge })

  it('la phrase est à l\'écran ; le point se choisit, reste sur l\'appareil et repose l\'icône sans nombre', async () => {
    navigator.setAppBadge = vi.fn().mockResolvedValue()
    navigator.clearAppBadge = vi.fn().mockResolvedValue()
    lireBadge.mockResolvedValue({ data: { n: 4, jour: '2026-11-19', a_trier: 2 } })
    const premier = monter('/taches/reglages/avance')
    expect(await screen.findByText('Elle compte tes tâches d\'aujourd\'hui gardées et pas encore faites. Jamais Proposé ni À trier.')).toBeInTheDocument()
    const interrupteur = screen.getByRole('switch', { name: 'Un point au lieu du nombre' })
    expect(interrupteur).not.toBeChecked()
    await userEvent.click(interrupteur)
    expect(interrupteur).toBeChecked()
    await vi.waitFor(() => expect(navigator.setAppBadge.mock.lastCall).toEqual([]))
    expect(modifierReglages).not.toHaveBeenCalled()
    premier.unmount()
    monter('/taches/reglages/avance')
    expect(await screen.findByRole('switch', { name: 'Un point au lieu du nombre' })).toBeChecked()
    await userEvent.click(screen.getByRole('switch', { name: 'Un point au lieu du nombre' }))
    await vi.waitFor(() => expect(navigator.setAppBadge.mock.lastCall).toEqual([4]))
  })
})

describe('F15 — jours fériés non saisis', () => {
  it('Réglages le dit, fêtes à date variable comprises', async () => {
    lireReglages.mockResolvedValue({ data: { ...exemple('reglages'), feries_manquants: [{ annee: 2027, manque: 'mobiles' }] } })
    monter()
    expect(await screen.findByText(/Des fêtes à date variable manquent pour 2027 : Tâches les compte comme des jours travaillés\./))
      .toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Saisir les jours fériés' }))
      .toHaveAttribute('href', '/parametres?onglet=notifications')
  })
})
