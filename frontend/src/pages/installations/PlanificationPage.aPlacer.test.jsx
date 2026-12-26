import { describe, it, expect, vi } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { api, preparer, appliquerFeuille, style, renderPage, droits, lot3, servir, carteDe, bandeDe, sansConflit, sansPhrase } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import { todayLocalIso } from '../../lib/dateLocale'
import { decaler } from './PlanningSemaine.helpers'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* « Planning » (`/planification`) — les cartes « À placer » : ce qui se glisse, ce qui attend, ce qui avertit. */

preparer()

describe('PlanificationPage — Planning de la semaine : à placer', () => {
  it('T12 (F1) · au-delà de deux cartes, « Se place dès que… » cède sa ligne ; jusqu’à deux, la colonne garde les espaces de la maquette', async () => {
    const d = lot3()
    const attend = d.a_placer.find((p) => !p.prete)
    servir(d)
    const { unmount } = renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getAllByText(/^Se place dès que/)).toHaveLength(1)
    expect(document.querySelector('.pl-cote')).toHaveAttribute('data-aise', 'oui')
    unmount()
    d.a_placer = [...d.a_placer, { ...attend, installation_id: 990, client: 'Riad Zitoun' }]
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByText(/^Se place dès que/)).toBeNull()
    expect(screen.getAllByText(/^Attend /)).toHaveLength(2)
    expect(document.querySelector('.pl-cote')).not.toHaveAttribute('data-aise')
  })

  it('attend l’acompte ET le matériel : la raison du matériel distingue le bon parti de rien de commandé', async () => {
    const d = lot3()
    const modele = d.a_placer.find((p) => !p.prete)
    d.a_placer = [['commandé, en route', 981], ['pas encore commandé', 982]].map(([raison, id]) => (
      { ...modele, installation_id: id, manques: ['acompte', 'materiel'], raison_materiel: raison }))
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getAllByText(/^Attend /).map((n) => n.textContent)).toEqual([
      "Attend l'acompte et le matériel (commandé, en route)", "Attend l'acompte et le matériel (pas encore commandé)"])
  })

  it('ACHT1404 écart 5 · « À placer » : poignée sur la carte prête, cadenas sur celle qui attend, phrase « Glissez… » quand une carte se glisse', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    const sansPrete = JSON.parse(JSON.stringify(data))
    sansPrete.a_placer = sansPrete.a_placer.filter((p) => !p.prete)
    api.getPlanningSemaine.mockResolvedValue({ data: sansPrete })
    renderPage('responsable', droits)
    // Relecture du 24/12 (G8) : aucune carte ne se glisse, la phrase ne le promet donc pas.
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByText('Glissez une carte sur un jour libre de la grille.')).toBeNull()
    const attente = screen.getByText('Boulangerie Nour — Salé').closest('.pl-placer__item')
    expect(attente.querySelector('.pl-placer__cadenas')).not.toBeNull()
    expect(attente.querySelector('.pl-placer__poignee')).toBeNull()
    expect(attente).toHaveAttribute('aria-disabled', 'true')
    cleanup()
    api.getPlanningSemaine.mockResolvedValue({ data })
    renderPage('responsable', droits)
    const prete = (await screen.findByText('Villa Idrissi — Mohammedia')).closest('.pl-placer__item')
    expect(prete.querySelector('.pl-placer__poignee')).not.toBeNull()
    expect(prete.querySelector('.pl-placer__cadenas')).toBeNull()
    // La poignée précède le texte, comme la maquette (icône à gauche).
    expect(prete.firstElementChild).toHaveClass('pl-placer__poignee')
  })

  it('le titre compte les prêts à poser de la liste, tous sans date, jamais toute la liste ni les poses déjà datées', async () => {
    const titre = async (pretes) => {
      cleanup()
      const d = lot3()
      d.a_placer = d.a_placer.map((p, i) => ({ ...p, prete: i < pretes }))
      servir({ ...d, nb_prets_a_poser: 7 })
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      return document.querySelector('.pl-placer .pl-cote__titre').textContent
    }
    expect(lot3().a_placer).toHaveLength(2)
    expect(await titre(1)).toBe('À placer 1 prêt à poser, sans date')
    expect(await titre(2)).toBe('À placer 2 prêts à poser, sans date')
    expect(await titre(0)).toBe('À placer Aucun prêt à poser')
  })

  it('tour 2 (6) · « À placer » dit le nombre de panneaux dès qu’il est servi', async () => {
    const d = lot3()
    d.a_placer[0].nb_panneaux = 10
    servir(d)
    renderPage('responsable', droits)
    const [avec, sans] = (await screen.findAllByText(/kWc$/, { selector: '.pl-placer__detail' })).map((e) => e.textContent)
    expect(avec).toMatch(/^10 panneaux · 5,8/)
    expect(sans).not.toContain('panneau')
  })

  it('tour 3 (E2, G9) · « À placer » en 13 px, et la petite fenêtre de retrait garde sa marge haute', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const item = document.querySelector('.pl-placer__item')
    expect(style(item.querySelector('.pl-placer__detail')).fontSize).toBe('13px')
    expect(style(document.querySelector('.pl-placer .pl-cote__titre span')).fontFamily).toMatch(/Hanken Grotesk/)
    await userEvent.click(screen.getAllByRole('button', { name: /^Retirer l’indisponibilité/ })[0])
    const fenetre = await screen.findByRole('alertdialog')
    expect(fenetre).toHaveClass('chantiers-v2', 'pl-dialogue')
  })

  it('tour 5 (F1) · « Charge de la semaine » ne descend plus : la colonne fait la fenêtre, « À placer » défile', async () => {
    const d = lot3()
    d.conflits = [21, 22, 23, 24, 25].map((n) => ({ ...d.conflits[0], date: `2026-12-${n}`, conflit_id: `c${n}`, remede: n === 21 ? d.conflits[0].remede : null }))
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const [cote, placer, charge] = ['.pl-cote', '.pl-placer', '.pl-charge'].map((x) => document.querySelector(x))
    expect(style(cote).height).toBe('calc(100vh - 104px)')
    expect(style(placer).overflowY).toBe('auto')
    expect([style(placer).flexGrow, style(placer).flexShrink, style(charge).flexGrow, style(charge).flexShrink]).toEqual(['1', '1', '0', '0'])
    // Cinq conflits : trois dits, les autres comptés, le panneau ne pousse pas la charge.
    const panneau = document.querySelector('.pl-conflit')
    expect(within(panneau).getAllByText(/^Aussi : /)).toHaveLength(2)
    expect(panneau).toHaveTextContent('Et 2 autres, encadrés en rouge dans la grille.')
  })

  it('cartes sous le bord de « À placer » : leur nombre se lit, un appui les montre, le signe s’en va quand tout est vu', async () => {
    const d = lot3()
    const attend = d.a_placer.find((p) => !p.prete)
    d.a_placer = [1, 2, 3, 4, 5].map((n) => ({ ...attend, installation_id: 990 + n, client: `Client ${n}` }))
    servir(d)
    // Cadre de 100 à 300 ; cinq cartes de 60 px ; le défilement les remonte.
    const mesure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      const cadre = this.closest('.pl-placer')
      const rang = cadre ? [...cadre.querySelectorAll('.pl-placer__item')].indexOf(this) : -1
      const bottom = this === cadre ? 300 : rang < 0 ? 0 : 160 + rang * 60 - cadre.scrollTop
      return { top: 0, left: 0, right: 0, width: 0, height: 0, bottom, x: 0, y: 0 }
    })
    try {
      renderPage('responsable', droits)
      const cadre = await screen.findByRole('region', { name: 'À placer' })
      const signe = await within(cadre).findByRole('button', { name: '+ 3 autres à voir plus bas' })
      fireEvent.click(signe)
      expect(cadre.scrollTop).toBeGreaterThan(0)
      fireEvent.scroll(cadre)
      expect(within(cadre).getByRole('button', { name: '+ 2 autres à voir plus bas' })).toBeInTheDocument()
      cadre.scrollTop = 200
      fireEvent.scroll(cadre)
      expect(within(cadre).queryByRole('button', { name: /plus bas/ })).toBeNull()
    } finally { mesure.mockRestore() }
  })

  it('le mode d’emploi reste au bas du cadre quand quatre cartes entières tiennent au-dessus, sinon il suit la liste', async () => {
    const d = lot3()
    d.a_placer = [1, 2, 3, 4, 5].map((n) => ({ ...d.a_placer.find((p) => p.prete), installation_id: 990 + n, client: `Client ${n}` }))
    servir(d)
    // Cartes de 60 px à partir de 60 ; mode d'emploi de 30 px ; seul le bas du cadre change.
    let basDuCadre = 344
    const mesure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      const cadre = this.closest('.pl-placer')
      const rang = cadre ? [...cadre.querySelectorAll('.pl-placer__item')].indexOf(this) : -1
      const bottom = this === cadre ? basDuCadre : rang < 0 ? 0 : 120 + rang * 60 - 20
      return { top: 0, left: 0, right: 0, width: 0, height: this.className === 'pl-placer__aide' ? 30 : 0, bottom, x: 0, y: 0 }
    })
    try {
      renderPage('responsable', droits)
      const cadre = await screen.findByRole('region', { name: 'À placer' })
      const aide = () => within(cadre).getByText('Glissez une carte sur un jour libre de la grille.').parentElement
      appliquerFeuille()
      await waitFor(() => expect(aide()).toHaveAttribute('data-colle', 'oui'))
      expect(within(aide()).getByRole('button', { name: '+ 1 autre à voir plus bas' })).toBeInTheDocument()
      basDuCadre = 310
      fireEvent.scroll(cadre)
      expect(aide()).not.toHaveAttribute('data-colle')
      expect(within(aide()).queryByRole('button')).toBeNull()
      expect(within(cadre).getByRole('button', { name: /plus bas$/ })).toBeInTheDocument()
    } finally { mesure.mockRestore() }
  })

  it('charge de la semaine : chaque compte de jours finit au bord droit, même court', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const comptes = [...document.querySelectorAll('.pl-charge__ligne em')]
    expect(comptes.length).toBeGreaterThan(0)
    for (const em of comptes) {
      expect(style(em).textAlign).toBe('right')
      expect(style(em).minWidth).not.toBe('84px')
      // La place libre passe entre le nom et le compte, jamais après lui.
      expect(style(em.parentElement.querySelector('strong')).marginLeft).toBe('auto')
    }
  })

  it('cinq équipes sous un conflit : une équipe sans jour pris tient sur une ligne, la place va à « À placer » ; à quatre, rien ne bouge', async () => {
    const d = lot3()
    const libre = (n) => ({ ...d.charge[0], equipe_id: 90 + n, nom: `Équipe N${n}`, nb_cartes: 0, jours_occupes: 0, jours_en_double: [], premier_jour: null, dernier_jour: null, jours_indisponibles: [], raisons_indisponibles: [] })
    const sens = (nom) => style(screen.getByRole('img', { name: new RegExp(`^${nom} : `) })).flexDirection
    d.charge = [...d.charge, libre(1)].slice(-4)
    servir(d)
    const { unmount } = renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    expect(sens('Équipe N1')).toBe('column')
    unmount()
    d.charge = [...d.charge, libre(2), libre(3)].slice(-5)
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(sens('Équipe N1')).toBe('row')
    expect(sens(d.charge[0].nom)).toBe('column')
  })

  it('tour 3 · « À placer » : les panneaux non servis se lisent sur la fiche du chantier', async () => {
    api.getInstallation.mockImplementation((id) => (id === '102' ? Promise.resolve({ data: { entete: { resume_materiel: '10 panneaux · 5,8 kWc · 1 onduleur 5 kW' } } }) : Promise.reject(new Error('non lue'))))
    renderPage('responsable', droits)
    expect(await screen.findByText(/^10 panneaux · 5,8/, { selector: '.pl-placer__detail' })).toBeInTheDocument()
    expect(screen.getByText(/^16/, { selector: '.pl-placer__detail' })).not.toHaveTextContent('panneau')
  })

  // Forme RÉELLE du serveur (`planning_semaine._a_placer`) : le dossier réseau n'est jamais dans
  // `manques`, il est servi à part et avertit sans bloquer.
  it.each([
    ['non approuvé (échantillon du contrat)', undefined, 'Dossier réseau non approuvé'],
    ['à renseigner', 'Dossier réseau à renseigner', 'Dossier réseau à renseigner'],
  ])('dossier réseau %s : la carte prête ne le dit pas en règle, montre l’avertissement servi et se glisse', async (_nom, servi, dit) => {
    const d = lot3()
    const p = d.a_placer.find((x) => x.prete)
    if (servi) p.avertissement_dossier = servi
    d.a_placer.reverse()
    servir(d)
    renderPage('responsable', droits)
    const carte = (await screen.findByText((t) => t.startsWith(p.client), { selector: '.pl-placer__titre' })).closest('.pl-placer__item')
    expect(carte.querySelector('.pl-placer__ok')).toHaveTextContent(/^Prête : matériel complet, acompte reçu$/)
    expect(within(carte).getByRole('link', { name: `${dit} : ouvrir la fiche de ${p.client}` })).toHaveAttribute('href', `/chantiers?id=${p.installation_id}`)
    expect(carte).toHaveAttribute('draggable', 'true')
    // Prête d'abord : la carte qui se glisse est la première vue.
    expect(document.querySelector('.pl-placer__item')).toBe(carte)
    fireEvent.drop(document.querySelector('.pl-case[data-jour="2026-12-26"]'), { dataTransfer: { getData: () => String(p.installation_id) } })
    expect(await screen.findByText(`Planifier la pose · ${p.client}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-26')
  })

  it('dossier réseau : rien de servi (`null`, « non concerné » compris, ou clé absente), la carte n’en dit rien', async () => {
    const d = lot3()
    const p = d.a_placer.find((x) => x.prete)
    d.a_placer = [{ ...p, avertissement_dossier: null }, { ...p, installation_id: 9102, client: 'Villa Sans Clé' }]
    delete d.a_placer[1].avertissement_dossier
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const [nul, inconnu] = document.querySelectorAll('.pl-placer__ok')
    expect(nul).toHaveTextContent(/^Prête : matériel complet, acompte reçu$/)
    expect(inconnu).toHaveTextContent(/^Prête : matériel complet, acompte reçu$/)
    expect(document.querySelector('.pl-placer__dossier')).toBeNull()
  })

  it('dossier réseau : une carte qui attend montre aussi l’avertissement servi', async () => {
    const d = lot3()
    const p = d.a_placer.find((x) => !x.prete)
    p.avertissement_dossier = 'Dossier réseau non approuvé'
    servir(d)
    renderPage('responsable', droits)
    const carte = (await screen.findByText((t) => t.startsWith(p.client), { selector: '.pl-placer__titre' })).closest('.pl-placer__item')
    expect(carte).toHaveTextContent('Attend le matériel')
    expect(within(carte).getByRole('link', { name: /^Dossier réseau non approuvé/ })).toBeInTheDocument()
    expect(carte).not.toHaveAttribute('draggable', 'true')
  })

  // ── Tour 7 (PLA7-F1) : une pose se retire du planning, sans rien supprimer ──
  const pose = { type_intervention: 'pose', statut: 'a_preparer', technicien: 41, technicien_nom: 'Youssef', equipe_ref: 7 }
  const boite = () => { const b = {}; return { setData: (k, v) => { b[k] = v }, getData: (k) => b[k] ?? '' } }
  const versAPlacer = (client) => {
    const dataTransfer = boite()
    fireEvent.dragStart(carteDe(client).closest('.pl-rang'), { dataTransfer })
    fireEvent.drop(screen.getByRole('region', { name: 'À placer' }), { dataTransfer })
  }

  it('tour 7 (PLA7-F1) · déposée sur « À placer », la pose perd sa date après confirmation, et se remet', async () => {
    const d = sansConflit()
    const c = d.equipes[0].jours[0].cartes[0]
    const jour = decaler(todayLocalIso(), 3)
    servir(d)
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 302, date_prevue: jour }, { ...pose, id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', date_prevue: decaler(jour, 2) }] })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    versAPlacer('Riad Fassi')
    const fenetre = await screen.findByRole('dialog', { name: 'Retirer du planning · Riad Fassi' })
    expect(await within(fenetre).findByText(/^Son raccordement garde sa date/)).toBeInTheDocument()
    expect(api.updateIntervention).not.toHaveBeenCalled()
    api.getPlanningSemaine.mockReturnValue(new Promise(() => {}))
    await userEvent.click(within(fenetre).getByRole('button', { name: 'Retirer du planning' }))
    await waitFor(() => expect(api.retirerDatePose).toHaveBeenCalledWith(c.installation_id))
    expect(api.updateIntervention.mock.calls).toEqual([[302, { date_prevue: null }, { suppressErrorToast: true }]])
    // La grille ne montre plus la carte, sans attendre la relecture.
    await waitFor(() => expect(screen.queryByText('Riad Fassi', { selector: '.pl-carte__client' })).toBeNull())
    expect(document.querySelector('.pl-placee')).toHaveTextContent('Riad Fassi : pose retirée du')
    await userEvent.click(screen.getByRole('button', { name: /^Remettre au/ }))
    expect(await screen.findByLabelText('Date de pose')).toHaveValue(jour)
  })

  it('tour 7 (PLA7-F1) · une pose commencée ne se retire pas, et le retrait n’y est pas proposé (PLA8-F2)', async () => {
    servir(sansConflit())
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 301, statut: 'terminee', date_prevue: '2026-12-19' }, { ...pose, id: 302, date_prevue: '2026-12-21' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    // PLA8-F2 — commencée : le retrait n'est pas proposé, la fenêtre dit pourquoi.
    expect(await screen.findByText('Cette pose a déjà commencé : elle ne se retire plus du planning.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retirer du planning' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    versAPlacer('Riad Fassi')
    const fenetre = await screen.findByRole('dialog', { name: 'Retirer du planning · Riad Fassi' })
    expect(await within(fenetre).findByRole('alert')).toHaveTextContent('Cette pose a déjà commencé (samedi 19 décembre)')
    expect(within(fenetre).queryByRole('button', { name: 'Retirer du planning' })).toBeNull()
    expect(api.updateIntervention).not.toHaveBeenCalled()
    expect(api.retirerDatePose).not.toHaveBeenCalled()
  })

  it('tour 7 (PLA7-F1) · retrait coupé en route : dit, et le second essai ne reprend que ce qui manque', async () => {
    servir(sansConflit())
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 302, date_prevue: '2026-12-21' }] })
    api.retirerDatePose.mockRejectedValueOnce(sansPhrase)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    versAPlacer('Riad Fassi')
    const geste = await screen.findByRole('button', { name: 'Retirer du planning' })
    await waitFor(() => expect(geste).toBeEnabled())
    await userEvent.click(geste)
    expect(await screen.findByRole('alert')).toHaveTextContent('La pose n’est retirée qu’en partie')
    await userEvent.click(geste)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.updateIntervention).toHaveBeenCalledTimes(1)
    expect(api.retirerDatePose).toHaveBeenCalledTimes(2)
  })

  it('tour 7 (PLA7-F1) · replacée, une pose de deux jours reprend ses deux jours et paraît aussitôt', async () => {
    const d = lot3()
    d.conflits = []
    const p = d.a_placer.find((x) => x.prete)
    servir(d)
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 612, date_prevue: null }, { ...pose, id: 611, date_prevue: null }] })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 611 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const libre = d.equipes.find((e) => e.jours.every((j) => j.cartes.length === 0))
    fireEvent.drop(bandeDe(libre.nom).querySelector('.pl-case[data-jour="2026-12-24"]'), { dataTransfer: { getData: () => String(p.installation_id) } })
    expect(await screen.findByText('Pose de 2 jours, placée en entier : jeudi 24 décembre, vendredi 25 décembre.')).toBeInTheDocument()
    api.getPlanningSemaine.mockReturnValue(new Promise(() => {}))
    await userEvent.click(screen.getByRole('button', { name: 'Planifier la pose' }))
    await waitFor(() => expect(carteDe(p.client).closest('.pl-bande')).toBe(bandeDe(libre.nom)))
    expect(api.deplacerPose.mock.calls[0][1]).toMatchObject({ jours: [{ intervention: 611, date: '2026-12-24' }, { intervention: 612, date: '2026-12-25' }], equipe: libre.equipe_id })
    expect(carteDe(p.client).closest('.pl-rang')).toHaveAttribute('data-au', '2026-12-25')
    expect(screen.queryByText((t) => t.startsWith(p.client), { selector: '.pl-placer__titre' })).toBeNull()
    // Posée par erreur : le bandeau mène droit au retrait.
    await userEvent.click(within(document.querySelector('.pl-placee')).getByRole('button', { name: 'Retirer du planning' }))
    expect(await screen.findByRole('dialog', { name: `Retirer du planning · ${p.client}` })).toBeInTheDocument()
  })
})
