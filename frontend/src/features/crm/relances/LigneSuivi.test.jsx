// Nouveau fichier car : la ligne de la file est un composant neuf, sans essai existant.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { mockMatchMedia } from '../../../test/matchMedia'
import crmApi from '../../../api/crmApi'
import DispositionSuivi from './ColonneSuivi'
import LigneSuivi from './LigneSuivi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { PARCOURS, reponsesDeLEtape, typeEtape } from './parcours'
import { AnnulerArreterControl } from './AnnulerArreter'
import { ecrireBrouillon } from './brouillonTouche'
import { STAGE_LABELS } from '../stages'

const ETAPE = {
  id: 1, lead: 10, lead_nom: 'Abderrahmane Bennani-Lahlou Essaidi Fils', libelle: 'Appel de suivi', canal: 'appel',
  cadence: 'contact', statut: 'a_faire', lead_telephone: '+212500000001', overdue: false,
}
const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
const monter = (etape = {}, props = {}) => render(
  <MemoryRouter><ul><LigneSuivi etape={{ ...ETAPE, ...etape }} {...gestes} {...props} /></ul></MemoryRouter>,
)
const ligne = () => document.querySelector('[data-ligne]')

afterEach(() => { window.localStorage.clear(); window.sessionStorage.clear() })

describe('LigneSuivi — la ligne au repos', () => {
  it('le nom entier, la phrase du serveur, aucun panneau', () => {
    monter()
    expect(within(ligne()).getByText(ETAPE.lead_nom)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Appel de suivi' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })

  it('une heure promise se dit « promis au client »', () => {
    monter({ rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z' })
    expect(ligne().querySelector('.cs-ligne__quand').textContent).toMatch(/^promis au client, \d{2}:\d{2}$/)
  })

  it('en retard : la pastille quand le serveur sert le nombre de jours, sinon le signe seul', () => {
    const vue = monter({ overdue: true, jours_ouvres_retard: 7, rappel_convenu_le: '2026-01-05' })
    expect(screen.getByText('7 j')).toBeInTheDocument()
    expect(screen.queryByText('En retard')).not.toBeInTheDocument()
    expect(screen.queryByText(/promis/)).not.toBeInTheDocument()
    vue.unmount()
    monter({ overdue: true })
    expect(screen.getByText('En retard')).toBeInTheDocument()
    expect(screen.queryByText(/\d+ j$/)).not.toBeInTheDocument()
  })

  it('la phrase ouvre les panneaux de la ligne sous elle, puis les referme', () => {
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(1)
  })
})

/* SE13 — la hauteur d'une ligne est bornée PAR CONSTRUCTION : phrase coupée à deux lignes tant que
   la ligne est fermée, à toute largeur. jsdom ne mesure rien : la hauteur réelle se vérifie au navigateur. */
describe('LigneSuivi — la phrase longue', () => {
  const PHRASE = 'Rappeler le client au sujet de son devis et de la visite technique. '.repeat(3).trim()
  const NOM = 'Abderrahmane Bennani-Lahlou Essaidi Filsx'

  it('la phrase reste entière dans le nom lu ; la coupe ne vise que la ligne fermée ; le nom n’est jamais coupé', () => {
    monter({ libelle: PHRASE, lead_nom: NOM })
    const bouton = screen.getByRole('button', { name: PHRASE })
    expect(bouton.querySelector('.cs-ligne__coupe')).toHaveTextContent(PHRASE)
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText(NOM).className).toBe('cs-ligne__nom')
    fireEvent.click(bouton)
    expect(bouton).toHaveAttribute('aria-expanded', 'true')
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')
    // En début de ligne : la règle n'est sous aucune requête de largeur.
    expect(css).toMatch(/^\.cs-ligne__phrase\[aria-expanded='false'\] \.cs-ligne__coupe \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/m)
    expect(css).not.toMatch(/\.cs-ligne__nom[^{]*\{[^}]*(line-clamp|ellipsis|nowrap)/)
  })
})

/* L5S-212 — la ligne marquée dans la disposition : un seul doré à l'écran. */
const DEUX = [ETAPE, { ...ETAPE, id: 2, lead: 11, lead_nom: 'Client Deux' }]
const matchMediaDorigine = window.matchMedia
const monterDisposition = (large) => {
  if (large) mockMatchMedia((q) => q.includes('min-width'))
  return render(
    <MemoryRouter>
      <DispositionSuivi
        lignes={DEUX} onOuvrirMessage={vi.fn()}
        file={<ul>{DEUX.map((e) => <LigneSuivi key={e.id} etape={e} {...gestes} />)}</ul>}
      />
    </MemoryRouter>,
  )
}
const racine = () => document.querySelector('.cs-suivi')
const marquees = () => [...document.querySelectorAll('[aria-current="true"]')]
const phrase = (i) => document.querySelector(`[data-ligne="${i}"] .cs-ligne__phrase`)
const dores = () => document.querySelectorAll('.cs-action__principal--dore')

describe('LigneSuivi — la ligne marquée', () => {
  afterEach(() => { window.matchMedia = matchMediaDorigine })

  it('large : marquée à sa place, le doré est dans « Prochaine action » et « Appeler » ouvre la ligne', async () => {
    monterDisposition(true)
    expect(marquees().map((l) => l.dataset.ligne)).toEqual(['1'])
    expect(document.querySelector('[data-ligne]').dataset.ligne).toBe('1')
    expect(dores()).toHaveLength(1)
    fireEvent.click(dores()[0])
    await waitFor(() => expect(phrase(1)).toHaveAttribute('aria-expanded', 'true'))
    expect(document.querySelector('[data-ligne="1"] [data-dessous]')).not.toBeNull()
    expect(dores()).toHaveLength(0)
  })

  // L5S-286 — maquette : sous le bouton doré, les trois gestes de la ligne suivie, branchés sur elle.
  it('L5S-286 large : « Prochaine action » porte les trois gestes de la ligne suivie, qui ouvrent SON panneau', async () => {
    monterDisposition(true)
    const colonne = document.querySelector('.cs-colonne')
    const enLigne = [...document.querySelectorAll('[data-ligne="1"] .cs-ligne__gestes > button.cs-geste')]
      .map((b) => b.textContent.trim())
    expect(enLigne).toHaveLength(4)
    await waitFor(() => expect(within(colonne).getAllByRole('button').map((b) => b.textContent.trim())
      .filter((t) => enLigne.slice(1).includes(t))).toEqual(enLigne.slice(1)))
    fireEvent.click(within(colonne).getByRole('button', { name: 'Reporter' }))
    await waitFor(() => expect(phrase(1)).toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(within(document.querySelector('[data-ligne="1"] [data-dessous]'))
      .getByRole('button', { name: 'Annuler' })).toBeInTheDocument())
    expect(phrase(2)).toHaveAttribute('aria-expanded', 'false')
  })

  // L5S-292 — `jours_ouvres_retard` vient du serveur : la ligne et le bloc disent la même chose.
  it.each([
    ['des jours servis', { overdue: true, jours_ouvres_retard: 7 }, 'En retard de 7 jours ouvrés7 j'],
    ['aucun nombre servi', { overdue: true, due_date: '2030-01-07', jours_ouvres_retard: undefined }, 'En retard, prévue lundi 7 janvier'],
    ['zéro jour ouvré : le jour prévu', { overdue: true, due_date: '2030-01-07', jours_ouvres_retard: 0 }, 'En retard, prévue lundi 7 janvier'],
    ['ni nombre ni jour', { overdue: true, due_date: null, jours_ouvres_retard: 0 }, 'En retard'],
    // Le nombre est celui de la FICHE : une étape à l'heure ne porte pas le retard d'une autre.
    ['une étape à l’heure', { overdue: false, jours_ouvres_retard: 7 }, null],
  ])('L5S-292 la ligne et « Prochaine action » disent le même retard : %s', (_cas, champs, attendu) => {
    mockMatchMedia(true)
    const etape = { ...ETAPE, ...champs }
    render(
      <MemoryRouter>
        <DispositionSuivi lignes={[etape]} onOuvrirMessage={vi.fn()} file={<ul><LigneSuivi etape={etape} {...gestes} /></ul>} />
      </MemoryRouter>,
    )
    const bloc = document.querySelector('.cs-colonne .cs-action__retard')
    const ligne = document.querySelector('.cs-ligne__quand')
    expect(bloc?.textContent ?? null).toBe(attendu)
    if (attendu) expect(ligne).toHaveTextContent(attendu)
    else expect(ligne?.textContent ?? '').not.toMatch(/retard|7 j/)
  })

  it('large : une ligne ouverte éteint le doré, qui revient quand elle se referme', () => {
    monterDisposition(true)
    fireEvent.click(phrase(2))
    expect(marquees().map((l) => l.dataset.ligne)).toEqual(['2'])
    expect(dores()).toHaveLength(0)
    expect(racine()).not.toHaveAttribute('data-dore')
    fireEvent.click(phrase(2))
    expect(dores()).toHaveLength(1)
    expect(racine()).toHaveAttribute('data-dore', 'oui')
  })

  it('étroite : la ligne marquée porte le doré à sa place, sans colonne', () => {
    monterDisposition(false)
    expect(racine()).toHaveAttribute('data-disposition', 'etroite')
    expect(racine()).toHaveAttribute('data-dore', 'oui')
    expect(marquees().map((l) => l.dataset.ligne)).toEqual(['1'])
    expect(dores()).toHaveLength(0)
  })

  it('étroite : un panneau ouvert éteint le doré de la carte', () => {
    monterDisposition(false)
    fireEvent.click(phrase(1))
    expect(racine()).not.toHaveAttribute('data-dore')
  })
})

describe('LigneSuivi — L5S-212 un seul bouton doré, aucun pendant un appel', () => {
  afterEach(() => { window.matchMedia = matchMediaDorigine; vi.restoreAllMocks() })
  // Tous les boutons dorés de l'écran : ceux des panneaux, « Prochaine action », et la carte en étroit.
  const dores = () => [
    ...[...document.querySelectorAll('button, a')]
      .filter((b) => /(^|\s)bg-primary(\s|$)/.test(b.className) || b.matches('.cs-action__principal--dore'))
      .map((b) => b.textContent.trim()),
    ...(racine().dataset.disposition === 'etroite' && racine().hasAttribute('data-dore') ? ['carte'] : []),
  ]
  const gesteDe = (id, nom) => {
    const li = within(document.querySelector(`[data-ligne="${id}"]`))
    fireEvent.click(li.getByRole('button', { name: /^Plus de gestes pour/ }))
    fireEvent.click(li.getByRole('button', { name: nom }))
  }

  it.each([['large', true, 'Appeler'], ['étroite', false, 'carte']])(
    'L5S-212 %s : « Noter » et « Confier » ouverts portent le seul doré, « Classer » aucun ; fermés, il revient', async (_nom, large, repos) => {
      vi.spyOn(crmApi, 'getAssignableUsers').mockResolvedValue({ data: [] })
      monterDisposition(large)
      expect(dores()).toEqual([repos])
      for (const [geste, attendu] of [['Noter', ['Écrire la note']], ['Confier', ['Confier la fiche']], ['Classer', []]]) {
        gesteDe(1, geste)
        expect(dores()).toEqual(attendu)
        fireEvent.click(within(screen.getByTestId(`panneau-${geste.toLowerCase()}`)).getByRole('button', { name: 'Annuler' }))
        await waitFor(() => expect(dores()).toEqual([repos]))
      }
    })

  it.each([['large', true], ['étroite', false]])('L5S-212 %s : aucun bouton doré pendant un appel, jusqu’à la saisie de son issue', async (_nom, large) => {
    monterDisposition(large)
    fireEvent.click(within(document.querySelector('[data-ligne="1"] .cs-ligne__gestes')).getByRole('button', { name: 'Appeler' }))
    await screen.findByText('Composer le numéro')
    expect(dores()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Autre issue' }))
    await screen.findByRole('button', { name: 'Confirmer' })
    expect(dores()).toEqual([])
  })

  it.each([['Reporter', ['Confirmer']]])(
    'L5S-212 « %s » : le choix pris se lit sans doré, seul « Confirmer » l’est', async (geste, attendu) => {
      monterDisposition(false)
      fireEvent.click(within(document.querySelector('[data-ligne="1"] .cs-ligne__gestes')).getByRole('button', { name: geste }))
      await screen.findByRole('button', { name: 'Confirmer' })
      await waitFor(() => expect(document.querySelector('[data-dessous] button[aria-pressed="true"]')).not.toBeNull())
      expect(dores()).toEqual(attendu)
    })

  it.each([['large', true], ['étroite', false]])('E4 %s : « Reporter » avec ses jours, puis « Date précise » : un seul bouton doré', async (_nom, large) => {
    const plage = { debut: '09:00', fin: '20:00', pause: null }
    const joursOuvres = [1, 2, 3].map((n) => ({ date: new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), appel: plage, message: plage }))
    mockMatchMedia(large)
    const etape = { ...ETAPE, canal: 'appel' }
    render(
      <MemoryRouter>
        <DispositionSuivi lignes={[etape]} onOuvrirMessage={vi.fn()} file={<ul><LigneSuivi etape={etape} joursOuvres={joursOuvres} {...gestes} /></ul>} />
      </MemoryRouter>,
    )
    fireEvent.click(within(document.querySelector('.cs-ligne__gestes')).getByRole('button', { name: 'Reporter' }))
    await screen.findByTestId('reporter-rapide')
    expect(dores()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^Date précise/ }))
    expect(dores()).toEqual(['Reporter à cette date'])
  })

  it('L5S-212 deux lignes ouvertes : le doré est à la dernière, passe à celle où l’on agit, puis revient à la première', () => {
    monterDisposition(true)
    fireEvent.click(phrase(1))
    const seul = dores()
    expect(seul).toHaveLength(1)
    gesteDe(2, 'Noter')
    expect(dores()).toEqual(['Écrire la note'])
    // Agir dans la première la reprend : son « Confirmer » est le seul doré.
    fireEvent.click(within(document.querySelector('[data-ligne="1"]')).getByRole('button', { name: 'Reporter' }))
    expect(dores()).toEqual(['Confirmer'])
    fireEvent.click(within(document.querySelector('[data-ligne="1"] [data-dessous]')).getByRole('button', { name: 'Annuler' }))
    fireEvent.click(within(screen.getByTestId('panneau-noter')).getByRole('button', { name: 'Annuler' }))
    expect(dores()).toEqual(seul)
  })
})

describe('LigneSuivi — L5S-155 l’appel : le numéro et les issues toujours sous les yeux', () => {
  afterEach(() => { window.matchMedia = matchMediaDorigine })
  const appeler = async (large) => {
    monterDisposition(large)
    fireEvent.click(within(document.querySelector('[data-ligne="1"] .cs-ligne__gestes')).getByRole('button', { name: 'Appeler' }))
    return screen.findByTestId('issues-appel')
  }

  it('large : « Prochaine action » devient « L’appel », les issues y remplacent les gestes', async () => {
    const grille = await appeler(true)
    const bloc = document.querySelector('.cs-colonne .cs-action')
    expect(bloc).toContainElement(grille)
    expect(screen.getAllByTestId('issues-appel')).toHaveLength(1)
    expect(within(bloc).getByText('L’appel')).toBeInTheDocument()
    expect(within(bloc).queryByRole('button', { name: 'Reporter' })).toBeNull()
    expect(within(grille).getByRole('link', { name: /^Composer le numéro/ })).toHaveAttribute('href', 'tel:+212500000001')
    const issues = [...grille.querySelectorAll('.cs-issues__grille .cs-issue b')].map((b) => b.textContent)
    const servies = reponsesDeLEtape(typeEtape(ETAPE), ETAPE).map((r) => r.label)
    expect(issues[0]).toBe('Pas de réponse')
    expect(issues.length).toBeGreaterThan(3)
    expect(issues.filter((i) => !servies.includes(i))).toEqual([])
    fireEvent.click(within(grille).getByRole('button', { name: 'Fermer sans noter' }))
    await waitFor(() => expect(within(bloc).getByText('Prochaine action')).toBeInTheDocument())
  })

  it('étroite : les issues sont sous le script, hors de ce qui défile ; « Pas de réponse » part d’un toucher', async () => {
    const grille = await appeler(false)
    const appel = document.querySelector('[data-ligne="1"] .cs-appel')
    expect(appel).toContainElement(grille)
    expect(appel.querySelector('.cs-appel__zone')).not.toContainElement(grille)
    gestes.onFait.mockClear()
    fireEvent.click(within(grille).getByRole('button', { name: /^Pas de réponse/ }))
    await waitFor(() => expect(gestes.onFait).toHaveBeenCalledWith(1, expect.objectContaining({ outcome: 'non_joint' })))
  })
})

describe('LigneSuivi — la ligne dépliée', () => {
  const ouvrir = (etape, props) => {
    monter(etape, props)
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    return screen.getByTestId('ligne-depliee')
  }

  it('le numéro groupé par deux, en lien tel:, et « Copier » met ce numéro', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const bloc = ouvrir()
    expect(within(bloc).getByRole('link', { name: '05 00 00 00 01' })).toHaveAttribute('href', 'tel:+212500000001')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Copier le numéro' }))
    expect(writeText).toHaveBeenCalledWith('05 00 00 00 01')
    expect(await within(bloc).findByRole('button', { name: 'Numéro copié' })).toBeInTheDocument()
    delete navigator.clipboard
  })

  it('les reports, le devis et la note servis ; ni montant ni étape de fiche quand rien n’est servi', () => {
    const bloc = ouvrir({ nb_reports: 2, due_initial_at: '2026-01-12T09:00:00Z', devis_reference: 'DEV-TEST-0001', note: 'Rappeler après la facture' })
    expect(bloc).toHaveTextContent(/Reporté 2 fois, prévu au départ le 12\/01/)
    expect(bloc).toHaveTextContent('Devis DEV-TEST-0001')
    expect(bloc).toHaveTextContent('Rappeler après la facture')
    expect(bloc.textContent).not.toMatch(/TTC|DH|MAD/)
  })

  it('L5S-293 l’étape de la fiche se lit quand la file la sert, avec le mot de STAGES ; absente ou inconnue : rien', () => {
    expect(ouvrir({ lead_stage: 'QUOTE_SENT' })).toHaveTextContent(`Étape de la fiche : ${STAGE_LABELS.QUOTE_SENT}`)
    cleanup()
    expect(ouvrir({ lead_stage: 'INCONNUE' }).textContent).not.toMatch(/Étape de la fiche/)
    cleanup()
    expect(ouvrir().textContent).not.toMatch(/Étape de la fiche/)
  })

  it('le nom et la phrase ne sont écrits qu’UNE fois ; le score porte son libellé ; la fiche reste ouvrable', () => {
    ouvrir({ lead_score: 68, lead_owner_nom: 'Compte A' })
    expect(within(ligne()).getAllByText(ETAPE.lead_nom)).toHaveLength(1)
    expect(within(ligne()).getAllByText(/Appel de suivi/)).toHaveLength(1)
    expect(within(ligne()).queryByText('68')).not.toBeInTheDocument()
    expect(within(ligne()).getByText('Score de qualité 68/100')).toBeInTheDocument()
    expect(ligne()).toHaveTextContent('Compte A')
    expect(within(ligne()).getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', '/crm/leads?lead=10')
  })

  it('numéro masqué ou « ne plus contacter » : aucun lien d’appel', () => {
    const bloc = ouvrir({ lead_ne_plus_contacter: true })
    expect(within(bloc).queryByRole('link')).not.toBeInTheDocument()
    expect(within(bloc).queryByRole('button', { name: /Copier/ })).not.toBeInTheDocument()
    expect(bloc).toHaveTextContent('Ne plus contacter')
  })
})

describe('LigneSuivi — la ligne ouverte au téléphone', () => {
  afterEach(() => { window.matchMedia = matchMediaDorigine; delete navigator.clipboard })

  it('la ligne se dit ouverte (son fond couvre le tout) et « Copier » reste offert', () => {
    mockMatchMedia(true)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(() => Promise.resolve()) } })
    monter()
    const li = ligne()
    expect(li).not.toHaveAttribute('data-ouverte')
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(li).toHaveAttribute('data-ouverte', 'oui')
    expect(within(screen.getByTestId('ligne-depliee')).getByRole('button', { name: 'Copier le numéro' })).toBeInTheDocument()
  })
})

describe('LigneSuivi — l’arabe reste isolé', () => {
  it('un nom en arabe, un numéro et une date gardent chacun leur sens de lecture', () => {
    const nom = 'فاطمة الزهراء العلوي'
    monter({ lead_nom: nom, rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z', nb_reports: 1, due_initial_at: '2026-01-12T09:00:00Z' })
    expect(within(ligne()).getByText(nom).tagName).toBe('BDI')
    expect(ligne().querySelector('.cs-ligne__quand bdi')).toHaveAttribute('dir', 'ltr')
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    expect(within(screen.getByTestId('ligne-depliee')).getByRole('link')).toHaveAttribute('dir', 'ltr')
  })
})

const bouton = (nom) => screen.getByRole('button', { name: nom })
const phraseDeLigne = () => bouton('Appel de suivi')

describe('LigneSuivi — le geste cliqué ouvre son propre panneau', () => {
  afterEach(() => { window.sessionStorage.clear() })

  it('« Reporter » après une saisie laissée : le panneau de report, et la saisie reste gardée', async () => {
    monter({ id: 41 })
    fireEvent.click(bouton('Il a répondu'))
    fireEvent.click(bouton('Autre réponse'))
    fireEvent.click(await screen.findByRole('button', { name: 'Client joint' }))
    fireEvent.change(await screen.findByPlaceholderText('Note (optionnelle)'), { target: { value: 'Rappeler après la facture' } })
    fireEvent.click(phraseDeLigne())
    fireEvent.click(bouton('Reporter'))
    expect(await screen.findByLabelText('Reporter au')).toBeInTheDocument()
    // Refermer le report puis la ligne : la saisie du « Fait » revient telle quelle.
    fireEvent.click(bouton('Annuler'))
    fireEvent.click(phraseDeLigne())
    fireEvent.click(phraseDeLigne())
    expect(screen.getByPlaceholderText('Note (optionnelle)')).toHaveValue('Rappeler après la facture')
  })

  it('« Sauter » depuis « ⋯ » remplace le panneau de report déjà ouvert', async () => {
    monter({ id: 42 })
    fireEvent.click(bouton('Reporter'))
    expect(await screen.findByLabelText('Reporter au')).toBeInTheDocument()
    fireEvent.click(bouton(`Plus de gestes pour ${ETAPE.lead_nom}`))
    fireEvent.click(bouton('Sauter'))
    await waitFor(() => expect(screen.queryByLabelText('Reporter au')).not.toBeInTheDocument())
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer' }))
    expect(gestes.onSauter).toHaveBeenCalledWith(42, '')
  })
})

describe('LigneSuivi — le menu « ⋯ »', () => {
  it('s’ouvre sans avertissement React, « Arrêter le suivi » en dernier', () => {
    const erreurs = vi.spyOn(console, 'error')
    monter({ id: 43 }, {
      pied: <AnnulerArreterControl etape={{ ...ETAPE, id: 43 }} busyId={null} onAnnuler={vi.fn()} onArreter={vi.fn()} />,
    })
    fireEvent.click(bouton(`Plus de gestes pour ${ETAPE.lead_nom}`))
    const menu = screen.getByRole('group', { name: 'Plus de gestes' })
    const entrees = within(menu).getAllByRole('button')
    expect(entrees.at(-1)).toHaveTextContent('Arrêter le suivi')
    expect(erreurs).not.toHaveBeenCalled()
    erreurs.mockRestore()
  })
})

describe('LigneSuivi — le focus', () => {
  const plus = () => bouton(`Plus de gestes pour ${ETAPE.lead_nom}`)
  const menu = () => screen.queryByRole('group', { name: 'Plus de gestes' })

  it('Échap dans « ⋯ » le ferme et rend le focus à son bouton', () => {
    monter()
    fireEvent.click(plus())
    const entree = within(menu()).getByRole('button', { name: 'Sauter' })
    entree.focus()
    fireEvent.keyDown(entree, { key: 'Escape' })
    expect(menu()).not.toBeInTheDocument()
    expect(plus()).toHaveFocus()
  })

  it('un clic dehors ferme « ⋯ », un clic dedans non', () => {
    monter()
    fireEvent.click(plus())
    fireEvent.pointerDown(menu())
    expect(menu()).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(menu()).not.toBeInTheDocument()
  })

  it('un geste activé au clavier mène le focus dans le panneau ouvert', async () => {
    monter()
    bouton('Reporter').focus()
    fireEvent.click(bouton('Reporter'))
    await waitFor(() => expect(document.activeElement.closest('[data-dessous]')).not.toBeNull())
    expect(document.activeElement.matches('input, textarea, select')).toBe(true)
  })

  it('« Il a répondu » au clavier : le focus entre dans le panneau, et « Fermer » le rend au bouton', async () => {
    monter()
    fireEvent.click(bouton('Il a répondu'))
    const panneau = screen.getByTestId('panneau-repondu')
    expect(panneau.contains(document.activeElement)).toBe(true)
    fireEvent.click(within(panneau).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(bouton('Il a répondu')).toHaveFocus())
  })

  // L5S-284 — un geste, un mot : l'entrée du menu et le bouton de la ligne ouverte disent « Sauter »,
  // le mot de la table du parcours. « Passer » (rien ne s'écrit) n'est le nom d'aucun geste qui clôt.
  it('L5S-284 lexique : le geste qui clôt l’étape s’appelle « Sauter » dans le menu comme dans la ligne', async () => {
    monter()
    fireEvent.click(plus())
    const noms = within(menu()).getAllByRole('button').map((b) => b.textContent.trim())
    expect(noms).toContain('Sauter')
    expect(noms).not.toContain('Passer')
    fireEvent.click(ligne().querySelector('.cs-ligne__phrase'))
    const barre = await waitFor(() => within(ligne().querySelector('[data-dessous]')).getByRole('button', { name: 'Sauter' }))
    expect(barre).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Passer' })).toBeNull()
  })

  it('L5S-282 « Reporter » puis « Annuler » du panneau : le focus revient au bouton « Reporter »', async () => {
    monter()
    fireEvent.click(bouton('Reporter'))
    const zone = () => ligne().querySelector('[data-dessous]')
    const annuler = await waitFor(() => within(zone()).getByRole('button', { name: 'Annuler' }))
    annuler.focus()
    fireEvent.click(annuler)
    await waitFor(() => expect(within(zone()).queryByRole('button', { name: 'Annuler' })).toBeNull())
    const reporter = within(zone()).getByRole('button', { name: 'Reporter' })
    expect(reporter).toHaveFocus()
  })

  it('Échap pendant la saisie du motif d’arrêt ne perd pas le motif tapé', () => {
    monter({}, { pied: <AnnulerArreterControl etape={ETAPE} onAnnuler={vi.fn()} onArreter={vi.fn()} /> })
    fireEvent.click(plus())
    fireEvent.click(bouton('Arrêter le suivi'))
    const motif = screen.getByTestId('cad50-arreter-motif')
    fireEvent.change(motif, { target: { value: 'Client injoignable' } })
    fireEvent.keyDown(motif, { key: 'Escape' })
    expect(screen.getByTestId('cad50-arreter-motif')).toHaveValue('Client injoignable')
  })
})

describe('LigneSuivi — une étape à venir n’offre aucun geste verrouillé', () => {
  const offerts = () => within(ligne().querySelector('.cs-ligne__gestes')).getAllByRole('button')
    .map((b) => b.textContent.trim()).filter(Boolean)

  it('un appel : « Appeler » et « Reporter » seuls, la raison du verrou lue à l’ouverture', () => {
    monter({}, { enAvance: true })
    expect(offerts()).toEqual(['Appeler', 'Reporter'])
    fireEvent.click(bouton(`Plus de gestes pour ${ETAPE.lead_nom}`))
    expect(within(screen.getByRole('group', { name: 'Plus de gestes' })).queryByRole('button', { name: /Classer|Passer/ })).not.toBeInTheDocument()
    fireEvent.click(phraseDeLigne())
    expect(screen.getByTestId('touche-en-avance')).toHaveTextContent('Étape à venir')
  })

  it('un message pas encore ouvert : « WhatsApp » et « Reporter » seuls', () => {
    monter({ canal: 'whatsapp', lead_whatsapp: ETAPE.lead_telephone }, { enAvance: true })
    expect(offerts()).toEqual(['WhatsApp', 'Reporter'])
  })

  it('un message déjà ouvert depuis l’ERP : les réponses restent offertes', () => {
    monter({ canal: 'whatsapp', lead_whatsapp: ETAPE.lead_telephone, message_ouvert_le: '2026-01-05T09:00:00Z' }, { enAvance: true })
    expect(offerts()).toContain('Il a répondu')
  })
})

describe('LigneSuivi — L5S-212 la ligne marquée ne bouge pas', () => {
  afterEach(() => { window.matchMedia = matchMediaDorigine })
  const ordre = () => [...document.querySelectorAll('.cs-file__cadre [data-ligne]')].map((l) => l.dataset.ligne)

  it.each([['large', true], ['étroite', false]])('L5S-212 %s : marquer la seconde ligne la laisse à sa place, avec aria-current', (_, large) => {
    monterDisposition(large)
    expect(ordre()).toEqual(['1', '2'])
    const seconde = document.querySelector('[data-ligne="2"]')
    fireEvent.focus(phrase(2))
    expect(marquees()).toEqual([seconde])
    expect(ordre()).toEqual(['1', '2'])
    expect(document.querySelector('[data-ligne="2"]')).toBe(seconde)
  })

  it('L5S-212 aucune règle de la ligne marquée ne touche à sa place ni à sa hauteur', () => {
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, corps]) => [sel.trim(), corps])
      .filter(([sel]) => sel.includes('[data-marquee]'))
    expect(regles.length).toBeGreaterThan(5)
    const deplace = /(^|;)\s*(order|position|top|transform|float|display|height|min-height|max-height|padding|padding-block|padding-top|padding-bottom|margin-top|margin-bottom|border-width|font-size|line-height)\s*:/
    // `margin: 0 -8px` et `padding-inline` n'élargissent que de côté.
    const fautives = regles.filter(([, corps]) => deplace.test(corps) || /(^|;)\s*margin\s*:(?!\s*0(\s|;|$))/.test(corps))
    expect(fautives.map(([sel]) => sel)).toEqual([])
  })
})

describe('LigneSuivi — L5S-138 l’heure promise et L5S-140 le survol', () => {
  it('L5S-138 l’heure promise est écrite entière et aucune règle ne la coupe', () => {
    monter({ rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z', lead_nom: 'Abderrahmane Bennani-Lahlou Essaidi Fils' })
    const quand = ligne().querySelector('.cs-ligne__quand')
    expect(quand.textContent).toMatch(/^promis au client, \d{2}:\d{2}$/)
    expect(quand.className).toBe('cs-ligne__quand')
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')
    expect(css).not.toMatch(/\.cs-ligne__(quand|tete)[^{}]*\{[^}]*(line-clamp|ellipsis|overflow\s*:\s*hidden)/)
  })

  it('L5S-140 la ligne ouverte ne garde aucun texte pour le seul survol', () => {
    monter({ nb_reports: 2, due_initial_at: '2026-01-12T09:00:00Z', devis_reference: 'DEV-TEST-0001', note: 'Rappeler après la facture', lead_score: 68 })
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    const bloc = screen.getByTestId('ligne-depliee')
    // Une infobulle ne peut que redire un texte déjà écrit (le rond redit le nom), jamais en ajouter.
    const caches = [...ligne().querySelectorAll('.cs-ligne__rang [title], .cs-depliee [title], .cs-depliee[title]')]
      .map((n) => n.getAttribute('title')).filter((t) => !ligne().textContent.includes(t))
    expect(caches).toEqual([])
    expect(bloc.innerHTML).not.toMatch(/hover:|group-hover|data-tooltip/)
  })
})

/* L5S-142 — « Pas joint » d'un clic. Le corps attendu est celui que « Fait », « Pas joint », « Confirmer »
   envoie aujourd'hui : l'essai joue les DEUX chemins et compare. */
describe('L5S-142 « Pas joint » depuis la ligne', () => {
  const jouer = (geste) => within(ligne()).getAllByRole('button', { name: geste })[0]

  it('un clic, le même corps d’API que par « Fait » puis « Confirmer »', async () => {
    const parPanneau = vi.fn().mockResolvedValue({})
    const vue = monter({}, { onFait: parPanneau })
    fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))
    fireEvent.click(jouer('Fait'))
    fireEvent.click(jouer('Pas joint'))
    fireEvent.click(jouer('Confirmer'))
    await waitFor(() => expect(parPanneau).toHaveBeenCalledTimes(1))
    vue.unmount(); window.localStorage.clear()
    const direct = vi.fn().mockResolvedValue({})
    monter({}, { onFait: direct })
    fireEvent.click(jouer('Pas joint'))
    await waitFor(() => expect(direct).toHaveBeenCalledTimes(1))
    expect(direct.mock.calls[0]).toEqual(parPanneau.mock.calls[0])
    expect(screen.queryByRole('button', { name: 'Confirmer' })).toBeNull()
  })

  it('la suite se lit avant le clic : sur la ligne, et dans « Prochaine action »', () => {
    const etape = { ...ETAPE, suites: { non_joint: ['touche_suivante'] } }
    monter(etape)
    const suite = ligne().querySelector('.cs-ligne__effet').textContent
    expect(suite).toMatch(/^Pas joint : .{10,}/)
    expect(jouer('Pas joint')).toHaveAttribute('title', suite.replace('Pas joint : ', ''))
    cleanup()
    mockMatchMedia(true)
    render(
      <MemoryRouter>
        <DispositionSuivi lignes={[etape]} onOuvrirMessage={vi.fn()} file={<ul><LigneSuivi etape={etape} {...gestes} /></ul>} />
      </MemoryRouter>,
    )
    expect(within(screen.getByRole('region', { name: 'Prochaine action' })).getByText(suite)).toBeInTheDocument()
  })

  it('un refus du serveur s’écrit sous la ligne ; une saisie laissée n’est jamais écrasée', async () => {
    const onFait = vi.fn().mockRejectedValue({ response: { status: 400, data: { erreurs: { etape: 'Cette étape est déjà traitée.' } } } })
    const vue = monter({}, { onFait })
    fireEvent.click(jouer('Pas joint'))
    expect(await screen.findByTestId('refus-ligne')).toHaveTextContent('Cette étape est déjà traitée.')
    vue.unmount()
    ecrireBrouillon(ETAPE.id, { note: 'à garder' })
    onFait.mockClear()
    monter({}, { onFait })
    // La ligne s'est rouverte avec sa saisie : « Pas joint » n'y est plus un envoi direct.
    expect(ligne()).toHaveAttribute('data-ouverte', 'oui')
    expect(onFait).not.toHaveBeenCalled()
  })
})

/* L5S-144 — « Il a répondu ». Les codes, libellés, avertissements et suites viennent de la table et du serveur. */
describe('L5S-144 « Il a répondu » : les réponses et leur suite', () => {
  const JOURS = ['2030-01-07', '2030-01-08', '2030-01-10', '2030-01-14', '2030-01-15'].map((date) => ({
    date, appel: { debut: '09:00', fin: '20:00', pause: null }, message: { debut: '08:30', fin: '20:00', pause: null },
  }))
  // Une étape de suivi de devis : la seule famille qui porte aussi « Question de prix ».
  const SUIVI = {
    cle: PARCOURS.etapes.find((t) => t.id === 'suivi_appel').reconnaissance.cles?.[0], cadence: 'apres_devis',
    suites: {
      joint: ['touche_suivante'], rappel: ['touche_suivante_a_la_date'], refuse: ['relances_arretees'],
      question_prix: ['question_prix_pause'], ne_plus_contacter: ['relances_arretees', 'ne_plus_contacter'], non_joint: ['touche_suivante'],
    },
  }
  const etape = { ...ETAPE, ...SUIVI }
  const table = (id) => reponsesDeLEtape(typeEtape(etape), etape).find((r) => r.id === id)
  const ouvrir = (champs = {}, props = {}) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-07T09:00:00Z') })
    const onFait = vi.fn().mockResolvedValue({})
    monter({ ...SUIVI, ...champs }, { onFait, joursOuvres: JOURS, ...props })
    fireEvent.click(screen.getByRole('button', { name: 'Il a répondu' }))
    return { onFait, panneau: () => within(screen.getByTestId('panneau-repondu')) }
  }
  const toucher = (p, label) => fireEvent.click(p.getByText(label, { selector: 'b' }).closest('button'))
  afterEach(() => vi.useRealTimers())

  it.each([['joint', { outcome: 'joint' }], ['question_prix', { reponse: 'question_prix' }], ['refus', { outcome: 'refuse' }]])(
    '%s : deux gestes, le corps attendu', (id, corps) => {
      const { onFait, panneau } = ouvrir()
      toucher(panneau(), table(id).label)
      expect(onFait.mock.calls).toEqual([[ETAPE.id, corps]])
    })

  it('veut être rappelé : rien ne part sans sa date, puis un jour touché suffit', () => {
    const { onFait, panneau } = ouvrir()
    toucher(panneau(), table('rappel').label)
    expect(onFait).not.toHaveBeenCalled()
    fireEvent.click(panneau().getByRole('button', { name: /^Date précise/ }))
    expect(panneau().getByRole('button', { name: table('rappel').label })).toBeDisabled()
    fireEvent.click(panneau().getByRole('button', { name: /^Demain/ }))
    expect(onFait.mock.calls).toEqual([[ETAPE.id, { outcome: 'rappel', rappel_le: '2030-01-08', rappel_heure: '11:00' }]])
  })

  it('« Ne plus me contacter » : l’avertissement est écrit avant le clic, la confirmation reste exigée', () => {
    const { onFait, panneau } = ouvrir()
    const { label, avertissement, confirmation } = table('ne_plus_contacter')
    expect(panneau().getByText(avertissement)).toBeInTheDocument()
    toucher(panneau(), label)
    expect(onFait).not.toHaveBeenCalled()
    expect(panneau().getByText(avertissement)).toBeInTheDocument()
    expect(panneau().getByRole('button', { name: label })).toBeDisabled()
    fireEvent.click(panneau().getByRole('checkbox', { name: confirmation }))
    fireEvent.click(panneau().getByRole('button', { name: label }))
    expect(onFait.mock.calls).toEqual([[ETAPE.id, { reponse: 'ne_plus_contacter' }]])
  })

  it('« Perdu » demande son motif, et ne clôt la fiche qu’avec lui', async () => {
    const updateLead = vi.spyOn(crmApi, 'updateLead').mockResolvedValue({ data: {} })
    vi.spyOn(crmApi, 'getMotifsPerte').mockResolvedValue({ data: { count: 1, results: [{ id: 1, nom: 'Prix trop élevé' }] } })
    const { onFait, panneau } = ouvrir()
    toucher(panneau(), PARCOURS.modeles.perdu.label)
    const suite = within(screen.getByTestId('panneau-perdu'))
    expect(suite.getByRole('button', { name: PARCOURS.modeles.perdu.label })).toBeDisabled()
    await suite.findByRole('option', { name: 'Prix trop élevé' })
    fireEvent.change(suite.getByRole('combobox'), { target: { value: 'Prix trop élevé' } })
    fireEvent.click(suite.getByRole('button', { name: PARCOURS.modeles.perdu.label }))
    await waitFor(() => expect(updateLead).toHaveBeenCalledWith(ETAPE.lead, { perdu: true, motif_perte: 'Prix trop élevé' }))
    expect(onFait).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('message jamais ouvert : la case est exigée, sauf pour un refus ou une opposition ; le corps reste tracé', () => {
    const { onFait, panneau } = ouvrir({ canal: 'whatsapp', lead_whatsapp: ETAPE.lead_telephone })
    const message = { ...etape, canal: 'whatsapp' }
    const offertes = reponsesDeLEtape(typeEtape(message), message)
    const bouton_ = (issue) => panneau().getByText(offertes.find((r) => r.outcome === issue).label, { selector: 'b' }).closest('button')
    expect(bouton_('joint')).toBeDisabled()
    expect(bouton_('refuse')).toBeEnabled()
    fireEvent.click(panneau().getByRole('checkbox'))
    fireEvent.click(bouton_('joint'))
    expect(onFait.mock.calls).toEqual([[ETAPE.id, { outcome: 'joint', body: 'Marquée faite sans ouverture du message depuis l’ERP.' }]])
  })

  it('sur chaque étape du contrat, toute réponse montrée dit sa suite', () => {
    let vues = 0
    for (const servie of exempleContrat('crm', 'relance_etape_v2').results) {
      monter({ ...servie, statut: 'a_faire' })
      const geste = screen.queryByRole('button', { name: 'Il a répondu' })
      if (geste) {
        fireEvent.click(geste)
        for (const s of document.querySelectorAll('.cs-reponse [data-suite]')) { vues += 1; expect(s.textContent).not.toBe('') }
      }
      cleanup()
    }
    expect(vues).toBeGreaterThan(4)
  })

  it('aucun libellé de réponse n’est écrit dans l’écran', () => {
    const source = readFileSync(resolve(cwd(), 'src/features/crm/relances/PanneauReponse.jsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const labels = Object.values(PARCOURS.modeles).map((m) => m.label)
    expect(labels.filter((l) => source.includes(l))).toEqual([])
  })
})

describe('L5S-176/177 — la ligne au téléphone', () => {
  const avant = window.matchMedia
  afterEach(() => { cleanup(); window.matchMedia = avant })

  it('« ⋯ » ouvre une feuille du bas qui porte les mêmes gestes ; Échap la ferme et rend le focus', async () => {
    mockMatchMedia(true)
    monter()
    const plus = screen.getByRole('button', { name: `Plus de gestes pour ${ETAPE.lead_nom}` })
    fireEvent.click(plus)
    const feuille = screen.getByRole('dialog', { name: `Plus de gestes pour ${ETAPE.lead_nom}` })
    expect(feuille).toHaveClass('cs-plus__feuille')
    expect(within(feuille).getByRole('button', { name: 'Noter' })).toBeInTheDocument()
    expect(ligne()).not.toContainElement(feuille)
    fireEvent.keyDown(feuille, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(plus).toHaveFocus())
  })

  it('un geste choisi dans la feuille ouvre son panneau sous la ligne', async () => {
    mockMatchMedia(true)
    monter()
    fireEvent.click(screen.getByRole('button', { name: /^Plus de gestes pour/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Noter' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(ligne().querySelector('.cs-ligne__hors')).toBeInTheDocument()
  })

  it('« Il a répondu » se raccourcit à l’œil seulement : son nom reste entier', () => {
    monter()
    const bouton = screen.getByRole('button', { name: 'Il a répondu' })
    expect(bouton.querySelector('.cs-geste__mot')).toHaveTextContent('répondu')
  })
})

describe('L5S-157/178 — appeler, puis revenir', () => {
  const avant = window.matchMedia
  let compte
  beforeEach(() => { mockMatchMedia((q) => q.includes('max-width')); compte = vi.spyOn(crmApi, 'appelerRelanceEtape').mockResolvedValue({}) })
  afterEach(() => { cleanup(); compte.mockRestore(); gestes.onFait.mockReset(); window.matchMedia = avant })
  const revenir = () => act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  const question = () => screen.queryByRole('dialog', { name: 'Alors, cet appel ?' })
  const composer = () => {
    const lien = screen.getByRole('link', { name: 'Appeler' })
    lien.addEventListener('click', (e) => e.preventDefault()) // jsdom ne compose pas
    fireEvent.click(lien)
    return lien
  }

  it('« Appeler » est le lien d’appel ; au retour, « Pas de réponse » en premier, noté d’un toucher avec sa note', () => {
    gestes.onFait.mockResolvedValue({})
    monter()
    expect(composer()).toHaveAttribute('href', 'tel:+212500000001')
    expect(compte).toHaveBeenCalledWith(1)
    expect(question()).not.toBeInTheDocument()
    revenir()
    const boutons = within(question()).getAllByRole('button')
    expect(boutons[0].querySelector('b')).toHaveTextContent('Pas de réponse')
    fireEvent.change(within(question()).getByLabelText(/dicter/), { target: { value: 'sonne dans le vide' } })
    fireEvent.click(boutons[0])
    expect(gestes.onFait).toHaveBeenCalledWith(1, { note: 'sonne dans le vide', outcome: 'non_joint' })
    expect(question()).not.toBeInTheDocument()
  })

  it('L5S-185 « par écrit uniquement » : « Appeler » ne compose pas, il ouvre la ligne, qui le dit', async () => {
    monter({ lead_contact_preference: 'whatsapp_only' })
    expect(screen.queryByRole('link', { name: 'Appeler' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Appeler' }))
    expect(await screen.findByTestId('preference-contact')).toHaveTextContent('par écrit uniquement')
    expect(compte).not.toHaveBeenCalled()
  })

  it('page rechargée : la question est là ; la fermer n’écrit rien et l’étape reste à faire', () => {
    const vue = monter()
    composer()
    vue.unmount()
    monter()
    expect(question()).toBeInTheDocument()
    fireEvent.click(within(question()).getByRole('button', { name: /^Fermer sans noter/ }))
    expect(question()).not.toBeInTheDocument()
    expect(gestes.onFait).not.toHaveBeenCalled()
    expect(compte).toHaveBeenCalledTimes(1)
    revenir()
    expect(question()).toBeInTheDocument()
  })

  it('une autre issue ouvre « Fait » avec la note déjà dictée', async () => {
    monter()
    composer()
    revenir()
    fireEvent.change(within(question()).getByLabelText(/dicter/), { target: { value: 'rappeler lundi' } })
    fireEvent.click(within(question()).getByRole('button', { name: /^Il a répondu, ou une autre issue/ }))
    expect(await screen.findByDisplayValue('rappeler lundi')).toBeInTheDocument()
  })

  it('pas de question sur une autre ligne, ni sur une étape traitée', () => {
    window.localStorage.setItem('taqinor.relance.appel', '2')
    monter()
    expect(question()).not.toBeInTheDocument()
    cleanup()
    monter({ id: 2, statut: 'fait' }, { readOnly: true })
    expect(question()).not.toBeInTheDocument()
  })

  it('exemple, ne plus contacter ou grand écran : un bouton, jamais un lien d’appel', () => {
    for (const plus of [{ exemple: true }, { lead_ne_plus_contacter: true }]) {
      monter(plus)
      expect(screen.queryByRole('link', { name: 'Appeler' })).not.toBeInTheDocument()
      cleanup()
    }
    mockMatchMedia(false)
    monter()
    expect(screen.getByRole('button', { name: 'Appeler' })).toBeInTheDocument()
  })
})


/* L5S-179 — la file au clavier (maquette, « Au clavier »). Chaque touche déplace, ouvre ou replie ; aucune
   n'enregistre, ne ferme une étape ni n'arrête un suivi. */
describe('L5S-179 — parcourir la file sans souris', () => {
  const TROIS = [...DEUX, { ...ETAPE, id: 3, lead: 12, lead_nom: 'Client Trois' }]
  const ecrits = ['onFait', 'onSauter', 'onReporter', 'onOuvrirMessage']
  const monterFile = (lignes = TROIS) => {
    mockMatchMedia((q) => q.includes('min-width'))
    return render(
      <MemoryRouter>
        <DispositionSuivi
          lignes={lignes} onOuvrirMessage={vi.fn()}
          file={<ul>{lignes.map((e) => <LigneSuivi key={e.id} etape={e} {...gestes} />)}</ul>}
        />
      </MemoryRouter>,
    )
  }
  const touche = (key, cible = document.activeElement ?? document.body, plus = {}) => fireEvent.keyDown(cible, { key, ...plus })
  const marquee = () => marquees().map((l) => l.dataset.ligne).join()
  beforeEach(() => { ecrits.forEach((g) => gestes[g].mockReset()) })
  afterEach(() => { cleanup(); window.matchMedia = matchMediaDorigine })

  it('flèches ou J et K : la file entière se parcourt, la marque et le clavier suivent, et s’arrêtent aux bords', () => {
    monterFile()
    expect(marquee()).toBe('1')
    touche('j', document.body)
    expect(phrase(2)).toHaveFocus()
    expect(marquee()).toBe('2')
    touche('ArrowDown')
    expect(phrase(3)).toHaveFocus()
    touche('j')
    expect(phrase(3)).toHaveFocus()
    touche('k')
    touche('ArrowUp')
    expect(phrase(1)).toHaveFocus()
    touche('k')
    expect(phrase(1)).toHaveFocus()
    expect(marquee()).toBe('1')
  })

  it('Entrée ouvre la ligne marquée puis la replie ; Échap replie la ligne ouverte', () => {
    monterFile()
    touche('Enter', document.body)
    expect(phrase(1)).toHaveAttribute('aria-expanded', 'true')
    expect(phrase(1)).toHaveFocus()
    // Sur le bouton même, Entrée garde son sens : le clavier de la file ne s'en mêle pas.
    expect(touche('Enter', phrase(1))).toBe(true)
    touche('Escape')
    expect(phrase(1)).toHaveAttribute('aria-expanded', 'false')
    expect(phrase(1)).toHaveFocus()
  })

  it('P passe à la suivante sans rien écrire, et le dit une seule fois', () => {
    monterFile()
    touche('p', document.body)
    expect(marquee()).toBe('2')
    expect(phrase(2)).toHaveFocus()
    expect(screen.getByTestId('avis-file')).toHaveTextContent('rien n’est noté, l’étape reste à faire')
    ecrits.forEach((g) => expect(gestes[g]).not.toHaveBeenCalled())
  })

  it('A, I et R ouvrent leur panneau ; Échap le replie et rend le clavier au bouton', async () => {
    monterFile()
    touche('i', document.body)
    const panneau = screen.getByTestId('panneau-repondu')
    expect(panneau.contains(document.activeElement)).toBe(true)
    touche('Escape', within(panneau).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByTestId('panneau-repondu')).not.toBeInTheDocument())
    await waitFor(() => expect(document.querySelector('[data-ligne="1"] [data-code="repondu"]')).toHaveFocus())
    touche('r')
    await waitFor(() => expect(document.activeElement.matches('[data-ligne="1"] :is(input, textarea, select)')).toBe(true))
    cleanup()
    monterFile()
    touche('a', document.body)
    await waitFor(() => expect(phrase(1)).toHaveAttribute('aria-expanded', 'true'))
    ecrits.forEach((g) => expect(gestes[g]).not.toHaveBeenCalled())
  })

  it('aucune touche n’enregistre : un bouton qui note d’un clic ne répond à aucune lettre', () => {
    monterFile()
    const directs = [...document.querySelectorAll('[data-ligne="1"] [data-direct]')]
    expect(directs.map((b) => b.dataset.code)).toContain('pasjoint')
    for (const key of 'abcdefghijklmnopqrstuvwxyz0123456789 '.split('').concat(['Enter', 'Escape', 'Delete', 'Backspace', 'ArrowDown', 'ArrowUp', '?'])) {
      touche(key, document.body)
      if (key === '?') fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    }
    ecrits.forEach((g) => expect(gestes[g]).not.toHaveBeenCalled())
    expect(screen.queryByText('Arrêter le suivi')).not.toBeInTheDocument()
  })

  it('dans un champ de saisie, aucune lettre n’agit ; avec Ctrl, Alt ou après « g », non plus', async () => {
    monterFile()
    touche('r', document.body)
    await waitFor(() => expect(document.activeElement.matches('[data-ligne="1"] :is(input, textarea, select)')).toBe(true))
    const champ = document.activeElement
    champ.focus()
    for (const key of ['j', 'k', 'p', 'a', 'i', 'r', 'ArrowDown', 'Escape', '?']) touche(key, champ)
    expect(champ).toHaveFocus()
    expect(marquee()).toBe('1')
    expect(screen.queryByRole('dialog', { name: 'Au clavier' })).not.toBeInTheDocument()
    cleanup()
    monterFile()
    touche('j', document.body, { ctrlKey: true })
    touche('j', document.body, { altKey: true })
    touche('g', document.body)
    touche('j', document.body)
    expect(marquee()).toBe('1')
  })

  it('« ? » ouvre l’aide ; éteints, les raccourcis se taisent, et le choix est gardé', () => {
    const vue = monterFile()
    touche('?', document.body)
    const aide = screen.getByRole('dialog', { name: 'Au clavier' })
    expect(within(aide).getAllByRole('listitem')).toHaveLength(9)
    expect(aide).toHaveTextContent('Aucune touche ne ferme une étape, n’archive une fiche ni n’arrête un suivi.')
    // Sous l'aide, la file ne bouge pas.
    touche('j', aide)
    expect(marquee()).toBe('1')
    fireEvent.click(within(aide).getByRole('checkbox', { name: 'Raccourcis allumés' }))
    vue.unmount()
    monterFile()
    touche('j', document.body)
    touche('p', document.body)
    expect(marquee()).toBe('1')
    // « ? » et le bouton « Clavier » restent : on peut les rallumer.
    fireEvent.click(screen.getByRole('button', { name: /^Clavier/ }))
    const case_ = screen.getByRole('checkbox', { name: 'Raccourcis allumés' })
    expect(case_).not.toBeChecked()
    fireEvent.click(case_)
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    cleanup()
    monterFile()
    touche('j', document.body)
    expect(marquee()).toBe('2')
  })

  it('le cadre du clavier : 2 px partout dans la feuille du suivi, jamais retiré sans remplaçant', () => {
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const cadres = [...css.matchAll(/outline:\s*([^;}]+)/g)].map((m) => m[1].trim())
    expect(cadres.length).toBeGreaterThan(5)
    expect(cadres.filter((c) => !/^2px solid var\(--[\w-]+\)$/.test(c))).toEqual([])
  })
})
