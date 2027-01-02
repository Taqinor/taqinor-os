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
import suiviApi from './suiviApi'
import api from '../../../api/axios'

const ETAPE = {
  id: 1, lead: 10, lead_nom: 'Société Exemple du Nord et Associés Fils', libelle: 'Appel de suivi', canal: 'appel',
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

  it.each([['2030-01-07', 'surveiller'], ['2020-01-06', 'regler']])(
    'L5S-286 une heure promise le %s porte le signe « %s » et s’écrit « 10 h 30 »', (jour, etat) => {
      monter({ rappel_convenu_le: jour, due_at: `${jour}T09:30:00Z` })
      const quand = ligne().querySelector('.cs-ligne__quand')
      expect(quand.querySelector('.cs-signe')).toHaveClass(`cs-signe--${etat}`)
      expect(quand.textContent).toMatch(/\sh\s30$/)
    })

  it('une heure promise se dit « promis au client »', () => {
    monter({ rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z' })
    expect(ligne().querySelector('.cs-ligne__quand').textContent).toMatch(/^promis au client, \d{1,2}\sh(\s\d{2})?$/)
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
  const NOM = 'Société Exemple du Nord et Associés Filsx'

  it('la phrase reste entière dans le nom lu ; la coupe ne vise que la ligne fermée ; le nom n’est coupé que plié, au téléphone', () => {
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
    // L5S-176 — la coupe du nom (deux lignes, ligne fermée, téléphone) se mesure à l'écran : e2e/suivi-telephone.spec.js.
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

  // L5S-292 — la même règle, sur la ligne telle que le serveur la SERT (exemple du contrat), sans rien y réécrire.
  it('L5S-292 l’étape en retard du contrat : la ligne et « Prochaine action » écrivent son nombre de jours servi', () => {
    mockMatchMedia(true)
    const servie = exempleContrat('crm', 'relance_etape_v2').results.find((e) => e.overdue && e.jours_ouvres_retard > 0)
    const jours = servie.jours_ouvres_retard
    render(
      <MemoryRouter>
        <DispositionSuivi lignes={[servie]} onOuvrirMessage={vi.fn()} file={<ul><LigneSuivi etape={servie} {...gestes} /></ul>} />
      </MemoryRouter>,
    )
    const attendu = `En retard de ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}`
    expect(document.querySelector('.cs-colonne .cs-action__retard')).toHaveTextContent(attendu)
    expect(document.querySelector('.cs-ligne__quand')).toHaveTextContent(attendu)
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
      for (const [geste, attendu, code] of [['Noter (une note libre)', ['Écrire la note'], 'noter'], ['Confier', ['Confier la fiche'], 'confier'], ['Classer', [], 'classer']]) {
        gesteDe(1, geste)
        expect(dores()).toEqual(attendu)
        fireEvent.click(within(screen.getByTestId(`panneau-${code}`)).getByRole('button', { name: 'Annuler' }))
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
    gesteDe(2, 'Noter (une note libre)')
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

  it.each([['large', true], ['étroite', false]])('L5S-144 %s : « À rappeler le… » pendant l’appel demande sa date ; rien ne part avant', async (_nom, large) => {
    const grille = await appeler(large)
    gestes.onFait.mockClear()
    fireEvent.click(within(grille).getByRole('button', { name: /^À rappeler le…/ }))
    const date = await screen.findByLabelText('Rappeler le')
    expect(gestes.onFait).not.toHaveBeenCalled()
    fireEvent.change(date, { target: { value: '2099-03-02' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(gestes.onFait).toHaveBeenCalledTimes(1))
    expect(gestes.onFait).toHaveBeenCalledWith(1, expect.objectContaining({ outcome: 'rappel', rappel_le: '2099-03-02' }))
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
    const bloc = ouvrir({ nb_reports: 2, due_initial_at: '2026-01-12T09:00:00Z', devis_reference: 'DEV-TEST-0001', note: 'Rappeler après la facture', note_personne: { texte: 'Rappeler après la facture', report: true } })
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

  it('L5S-293 le montant du devis : écrit TTC dès qu’il est servi, rien quand la clé manque ou est nulle', () => {
    expect(ouvrir({ devis_montant: { ttc: '84500.00', options: null } }).textContent.replace(/\s/g, ' ')).toMatch(/Montant du devis : 84.500,00 MAD TTC/)
    for (const devis_montant of [undefined, null, { ttc: null }, { ttc: '' }]) {
      cleanup()
      expect(ouvrir({ devis_montant }).textContent).not.toMatch(/TTC|MAD|Montant/)
    }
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

describe('LigneSuivi — N-1 la note de la personne (`note_personne`) : toujours, entière, une seule fois', () => {
  const courte = 'Rappeler après la paie'
  const longue = `Le client attend la réponse de sa banque pour le crédit, ${'puis il rappelle son frère. '.repeat(20)}`.slice(0, 499).trimEnd()
  // 500 signes dont une longue chaîne sans espace : elle se coupe (CSS), elle est écrite entière.
  const dUnTenant = `Lien envoyé : ${'x'.repeat(480)} fin.`
  const PHRASES = {
    'la phrase cite la note, coupée': (note, debut) => ({ code: 'note', texte: `${debut} : « ${note.length > 68 ? `${note.slice(0, 67)}…` : note} »` }),
    'un devis passe devant': () => ({ code: 'devis', texte: 'Devis envoyé, jamais ouvert : renvoyez-lui le lien.' }),
    'une réponse du client passe devant': () => ({ code: 'reponse', texte: 'A répondu hier : « Rappelez-moi lundi »' }),
    'une remarque du responsable passe devant': () => ({ code: 'remarque', texte: 'Remarque du responsable : « Voir le toit »' }),
    'une phrase ordinaire': () => ({ code: 'ordinaire', texte: 'Premier appel : se présenter.' }),
    'aucune phrase servie': () => undefined,
  }
  const detail = (champs) => {
    monter({ id: 43, ...champs }, { showStatut: true })
    fireEvent.click(phraseDeLigne())
    return screen.queryByTestId('ligne-depliee')
  }
  const NOTES = [
    ['courte', courte], ['avec « touche » dedans', 'Il touche son salaire le 5'], ['avec « cadence » dedans', 'Garder la cadence : il veut un appel par semaine'],
    ['de 499 signes', longue], ['de 500 signes d’un seul tenant', dUnTenant],
  ]
  const cas = NOTES.flatMap(([nom, note]) => Object.keys(PHRASES).flatMap((phrase) => [true, false].map((report) => [nom, phrase, report, note])))
  it.each(cas)('note %s, %s, report %s', (_nom, phrase, report, note) => {
    expect(note.length).toBeLessThanOrEqual(500)
    const debut = report ? 'Note du report' : 'Note'
    // `note` brute et `nb_reports` ne décident de rien : seule `note_personne` compte.
    const bloc = detail({ note, nb_reports: report ? 0 : 3, note_personne: { texte: note, report }, phrase: PHRASES[phrase](note, debut) })
    expect(within(bloc).getByText(`${debut} : « ${note} »`)).toHaveClass('cs-depliee__note')
    expect(bloc.textContent.split(note)).toHaveLength(2)
    expect(bloc.textContent.includes('Note du report')).toBe(report)
  })

  it.each([
    ['null : note du moteur, le serveur a tranché', { note: 'Posée automatiquement : aucune autre relance ouverte.', note_personne: null }],
    ['null sur une étape reportée', { note: 'Posée automatiquement : le devis est accepté.', nb_reports: 2, note_personne: null }],
    ['clé absente (ancienne réponse)', { note: courte, nb_reports: 1, phrase: PHRASES['la phrase cite la note, coupée'](courte, 'Note du report') }],
    ['texte vide', { note: '', note_personne: { texte: '', report: true } }],
  ])('rien n’est écrit : %s', (_cas, champs) => {
    detail(champs)
    expect(document.querySelector('.cs-depliee__note')).toBeNull()
    expect(screen.queryByTestId('ligne-depliee')?.textContent ?? '').not.toMatch(/Note( du report)? :/)
  })
})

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
    expect(noms.filter((n) => n.startsWith('Passer'))).toEqual([])
    fireEvent.click(ligne().querySelector('.cs-ligne__phrase'))
    const barre = await waitFor(() => within(ligne().querySelector('[data-dessous]')).getByRole('button', { name: 'Sauter' }))
    expect(barre).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Passer/ })).toBeNull()
  })

  it('L5S-282 « Reporter » puis « Annuler » du panneau : le focus revient au bouton « Reporter »', async () => {
    monter()
    fireEvent.click(bouton('Reporter'))
    const zone = () => ligne().querySelector('[data-dessous]')
    const annuler = await waitFor(() => within(zone()).getByRole('button', { name: 'Annuler' }))
    annuler.focus()
    fireEvent.click(annuler)
    await waitFor(() => expect(within(zone()).queryByRole('button', { name: 'Annuler' })).toBeNull())
    expect(bouton('Reporter')).toHaveFocus()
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
    monter({ rappel_convenu_le: '2030-01-07', due_at: '2030-01-07T09:00:00Z', lead_nom: 'Société Exemple du Nord et Associés Fils' })
    const quand = ligne().querySelector('.cs-ligne__quand')
    expect(quand.textContent).toMatch(/^promis au client, \d{1,2}\sh(\s\d{2})?$/)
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

  it('L5S-142 L5S-286 la suite se lit avant le clic, ligne pliée : une fois dans la file, là où elle reste quand on marque une autre ligne ; et dans « Prochaine action »', () => {
    const suites = { non_joint: ['touche_suivante'] }
    const etape = { ...ETAPE, suites }
    const message = { ...ETAPE, id: 3, lead: 12, canal: 'whatsapp' }
    const file = [message, etape, { ...etape, id: 2, lead: 11 }]
    const vue = (lignes) => (
      <MemoryRouter>
        <DispositionSuivi lignes={lignes} onOuvrirMessage={vi.fn()} file={<ul>{lignes.map((e) => <LigneSuivi key={e.id} etape={e} {...gestes} />)}</ul>} />
      </MemoryRouter>
    )
    const { rerender } = render(vue(file))
    const disent = () => [...document.querySelectorAll('li[data-dit-suite]')].map((l) => l.dataset.ligne)
    expect(disent()).toEqual(['1'])
    const effet = document.querySelector('li[data-dit-suite] > .cs-ligne__effet')
    const suite = effet.textContent
    expect(suite).toMatch(/^Pas joint : .{10,}/)
    expect(phrase(1)).toHaveAttribute('aria-expanded', 'false')
    expect(effet.previousElementSibling).toHaveClass('cs-ligne__rang')
    fireEvent.focus(phrase(2))
    expect(marquees().map((l) => l.dataset.ligne)).toEqual(['2'])
    expect(disent()).toEqual(['1'])
    // Cette ligne partie, la suivante qui l'offre prend le relais.
    rerender(vue([file[0], file[2]]))
    expect(disent()).toEqual(['2'])
    // La feuille ne la montre, étroite, que là et sous une ligne ouverte.
    const css = readFileSync(resolve(cwd(), 'src/styles/lead/46-suivi.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect([...css.matchAll(/([^{}]*\.cs-ligne__effet) \{[^}]*display: block/g)].map((m) => m[1].trim()))
      .toEqual([".cs-suivi[data-disposition='etroite'] :is(li[data-dit-suite], li[data-ouverte]) > .cs-ligne__effet"])
    cleanup()
    window.localStorage.clear()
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

  it('L5S-189 « Pas sur WhatsApp » passe par « Autre réponse », et ne propose jamais Perdu', async () => {
    const { onFait, panneau } = ouvrir({ canal: 'whatsapp', message_ouvert_le: '2030-01-07T08:00:00Z' })
    expect(panneau().queryByText('Pas sur WhatsApp')).toBeNull()
    fireEvent.click(panneau().getByRole('button', { name: 'Autre réponse' }))
    const l = within(ligne())
    fireEvent.click(await l.findByRole('button', { name: 'Autre réponse' }))
    fireEvent.click(l.getByRole('button', { name: 'Pas sur WhatsApp' }))
    expect(screen.queryByTestId('panneau-repondu')).toBeNull()
    expect(l.queryByRole('checkbox', { name: /perdu/i })).toBeNull()
    expect(l.queryByTestId('motif-perte')).toBeNull()
    expect(l.queryAllByRole('button', { name: /perdu|classer la fiche/i })).toEqual([])
    fireEvent.click(l.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(onFait.mock.calls).toEqual([[ETAPE.id, { outcome: 'non_joint', note: 'Pas sur WhatsApp' }]]))
  })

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
    await suite.findByRole('option', { name: 'Prix trop élevé' })
    fireEvent.click(suite.getByRole('button', { name: PARCOURS.modeles.perdu.label }))
    expect(suite.getByRole('alert')).toHaveTextContent('Choisissez le motif de perte.')
    expect(updateLead).not.toHaveBeenCalled()
    fireEvent.change(suite.getByRole('combobox'), { target: { value: 'Prix trop élevé' } })
    fireEvent.click(suite.getByRole('button', { name: PARCOURS.modeles.perdu.label }))
    await waitFor(() => expect(updateLead).toHaveBeenCalledWith(ETAPE.lead, { perdu: true, motif_perte: 'Prix trop élevé' }))
    // Le suivi est arrêté : la ligne n'offre plus aucun geste, sans attendre la relecture de la liste.
    await waitFor(() => expect(ligne().querySelectorAll('.cs-geste')).toHaveLength(0))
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
    // Le gris est expliqué, à l'œil et au lecteur d'écran, et la phrase part avec lui.
    expect(bouton_('joint')).toHaveAccessibleDescription(/^Les réponses grisées parlent de ce message.*cochez la case/)
    expect(bouton_('refuse')).not.toHaveAccessibleDescription()
    fireEvent.click(panneau().getByRole('checkbox'))
    expect(panneau().queryByText(/réponses grisées/)).toBeNull()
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
    expect(within(feuille).getByRole('button', { name: 'Noter (une note libre)' })).toBeInTheDocument()
    expect(ligne()).not.toContainElement(feuille)
    fireEvent.keyDown(feuille, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(plus).toHaveFocus())
  })

  it('un geste choisi dans la feuille ouvre son panneau sous la ligne', async () => {
    mockMatchMedia(true)
    monter()
    fireEvent.click(screen.getByRole('button', { name: /^Plus de gestes pour/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Noter (une note libre)' }))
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


describe('LigneSuivi — L5S-188 une remarque, une demande de décision', () => {
  afterEach(() => vi.restoreAllMocks())

  const ouvrirSignal = (nom, etape) => {
    monter(etape)
    fireEvent.click(screen.getByRole('button', { name: `Plus de gestes pour ${ETAPE.lead_nom}` }))
    fireEvent.click(screen.getByRole('button', { name: nom }))
  }
  const enregistrer = () => fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  const saisir = (texte) => fireEvent.change(screen.getByRole('textbox'), { target: { value: texte } })

  it.each([
    ['Laisser une remarque', 'remarque', 'Une remarque est ouverte.'],
    ['Demander une décision', 'decision', 'Une demande de décision est ouverte.'],
  ])('« %s » envoie le corps exact, ferme le formulaire et la ligne le dit', async (nom, type, annonce) => {
    const creer = vi.spyOn(suiviApi, 'creerSignal').mockResolvedValue({ data: { id: 5, type, texte: 'Texte', statut: 'ouvert' } })
    ouvrirSignal(nom)
    expect(screen.getByTestId(`panneau-${type}`)).toHaveTextContent('Rien ne part au client.')
    saisir('  Texte  ')
    enregistrer()
    expect(await screen.findByTestId('signaux-ouverts')).toHaveTextContent(annonce)
    expect(creer).toHaveBeenCalledTimes(1)
    expect(creer.mock.calls[0][0]).toStrictEqual({
      lead: 10, etape: 1, type, texte: 'Texte', ...(type === 'decision' && { relance_attend: false }),
    })
    expect(screen.queryByTestId(`panneau-${type}`)).not.toBeInTheDocument()
  })

  it('L5S-091 la décision : « continue » par défaut ; « attend » dit sa conséquence et part dans le corps', async () => {
    const poste = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
    ouvrirSignal('Demander une décision')
    const groupe = screen.getByRole('radiogroup', { name: 'La relance pendant l’attente' })
    expect(within(groupe).getByRole('radio', { name: 'La relance continue' })).toBeChecked()
    expect(screen.queryByText(/deux jours ouvrés/)).not.toBeInTheDocument()
    fireEvent.click(within(groupe).getByRole('radio', { name: 'La relance attend la réponse' }))
    expect(screen.getByText('La prochaine relance recule de deux jours ouvrés au plus et reprend dès la réponse.')).toBeInTheDocument()
    saisir('Remise ?')
    enregistrer()
    await waitFor(() => expect(poste).toHaveBeenCalled())
    expect(poste.mock.calls[0][1]).toStrictEqual({ lead: 10, etape: 1, type: 'decision', texte: 'Remise ?', relance_attend: true })
  })

  it('L5S-091 une remarque : aucun choix, et la clé ne part pas', async () => {
    const poste = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
    ouvrirSignal('Laisser une remarque')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    saisir('Texte')
    enregistrer()
    await waitFor(() => expect(poste).toHaveBeenCalled())
    expect(poste.mock.calls[0][1]).toStrictEqual({ lead: 10, etape: 1, type: 'remarque', texte: 'Texte' })
  })

  it('L5S-091 le refus `erreurs.relance_attend` se lit sous le choix, pas sous le champ', async () => {
    const data = { erreurs: { relance_attend: ['Choix refusé.'] } }
    vi.spyOn(suiviApi, 'creerSignal').mockRejectedValue({ response: { status: 409, data } })
    ouvrirSignal('Demander une décision')
    saisir('Remise ?')
    enregistrer()
    expect(await screen.findByRole('alert')).toHaveTextContent('Choix refusé.')
    expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription('Choix refusé.')
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByRole('textbox')).toHaveValue('Remise ?')
  })

  it('vide ou trop long : l’erreur sous le champ, rien ne part', () => {
    const creer = vi.spyOn(suiviApi, 'creerSignal')
    ouvrirSignal('Laisser une remarque')
    enregistrer()
    expect(screen.getByRole('alert')).toHaveTextContent('Écrivez la remarque avant de l’enregistrer.')
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
    saisir('a'.repeat(503))
    enregistrer()
    expect(screen.getByRole('alert')).toHaveTextContent('500 signes au plus : enlevez-en 3.')
    expect(screen.getByTestId('panneau-remarque')).toHaveTextContent('503 / 500 signes')
    expect(creer).not.toHaveBeenCalled()
  })

  it('le refus du serveur se lit sous le champ, la saisie reste', async () => {
    vi.spyOn(suiviApi, 'creerSignal').mockRejectedValue({ response: { status: 409, data: { detail: 'Déjà demandée.' } } })
    ouvrirSignal('Demander une décision')
    saisir('Remise ?')
    enregistrer()
    expect(await screen.findByRole('alert')).toHaveTextContent('Déjà demandée.')
    expect(screen.getByRole('textbox')).toHaveValue('Remise ?')
    expect(screen.queryByTestId('signaux-ouverts')).not.toBeInTheDocument()
  })

  it('le refus servi sous `erreurs` se lit en phrase sous le champ', async () => {
    vi.spyOn(suiviApi, 'creerSignal').mockRejectedValue({ response: { status: 400, data: { erreurs: { texte: ['Texte refusé.'] } } } })
    ouvrirSignal('Laisser une remarque')
    saisir('Texte')
    enregistrer()
    expect(await screen.findByRole('alert')).toHaveTextContent('Texte refusé.')
  })
})

describe('LigneSuivi — L5S-188 la réponse se lit sur la ligne', () => {
  afterEach(() => vi.restoreAllMocks())
  const SIGNAL = { id: 4, lead: 10, type: 'decision', type_libelle: 'Décision demandée', texte: 'Remise ?', auteur: 1, auteur_nom: 'Compte A', statut: 'traite', reponse: 'Non, parlez de la visite.', traite_par: 2, traite_par_nom: 'Compte B' }
  const servis = (...results) => ({ data: { count: results.length, results } })
  const deplier = () => fireEvent.click(screen.getByRole('button', { name: 'Appel de suivi' }))

  it('ligne fermée : aucune lecture, rien sur les signaux', () => {
    const lire = vi.spyOn(suiviApi, 'signaux')
    monter()
    expect(lire).not.toHaveBeenCalled()
    expect(screen.queryByTestId('signaux-ouverts')).not.toBeInTheDocument()
    expect(screen.queryByTestId('signaux-ligne')).not.toBeInTheDocument()
  })

  it('ligne ouverte : une lecture ; type servi, texte, auteur, réponse et qui a traité', async () => {
    const lire = vi.spyOn(suiviApi, 'signaux').mockResolvedValue(servis(SIGNAL))
    monter()
    deplier()
    const zone = await screen.findByTestId('signaux-ligne')
    expect(zone).toHaveTextContent('Décision demandée de Compte A : Remise ?')
    expect(zone).toHaveTextContent('Réponse : Non, parlez de la visite. (traité par Compte B)')
    expect(lire.mock.calls).toEqual([[{ lead: 10 }]])
  })

  it('L5S-091 « la relance attend » : seulement sur une demande ouverte qui le porte', async () => {
    const ouverte = { ...SIGNAL, statut: 'ouvert', reponse: '', traite_par_nom: null }
    vi.spyOn(suiviApi, 'signaux').mockResolvedValue(servis(
      { ...ouverte, id: 1, texte: 'Un', relance_attend: true }, { ...ouverte, id: 2, texte: 'Deux', relance_attend: false },
      { ...ouverte, id: 3, texte: 'Trois' }, { ...SIGNAL, id: 4, texte: 'Quatre', relance_attend: true }))
    monter()
    deplier()
    const zone = await screen.findByTestId('signaux-ligne')
    const lignes = within(zone).getAllByRole('listitem')
    expect(lignes[0]).toHaveTextContent('Un (la relance attend)')
    for (const autre of lignes.slice(1)) expect(autre).not.toHaveTextContent('la relance attend')
  })

  it('ancien serveur (404) : rien, aucune erreur', async () => {
    const lire = vi.spyOn(suiviApi, 'signaux').mockRejectedValue({ response: { status: 404 } })
    monter()
    deplier()
    await waitFor(() => expect(lire).toHaveBeenCalled())
    expect(screen.queryByTestId('signaux-ligne')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('panne de lecture : le message et « Réessayer », qui relit', async () => {
    vi.spyOn(suiviApi, 'signaux')
      .mockRejectedValueOnce(new Error('panne'))
      .mockResolvedValue(servis(SIGNAL))
    monter()
    deplier()
    expect(await screen.findByRole('alert')).toHaveTextContent('la lecture n’est pas arrivée')
    fireEvent.click(within(screen.getByTestId('signaux-ligne')).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Remise ?')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
