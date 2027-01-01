// Nouveau fichier car : composant neuf (bloc « Prochaine action », monté par un lot suivant).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockMatchMedia } from '../../../test/matchMedia'
import ProchaineAction from './ProchaineAction'

const TITRE = <>Rappeler <bdi>Client Test</bdi></>
const NUMERO = { affiche: '06 00 00 00 01', tel: '+212 6 00 00 00 01', aCorriger: false }

const rendre = (props = {}) => render(<ProchaineAction titre={TITRE} {...props} />)
const bloc = (container) => container.querySelector('.cs-action')
const geste = (code, libelle, plus = {}) => ({ code, libelle, onClick: vi.fn(), ...plus })

afterEach(() => { cleanup(); delete window.matchMedia })

describe('Prochaine action : le bloc et ses propriétés', () => {
  it('avec le titre seul : surtitre et titre de niveau 2, ni trou ni bouton mort', () => {
    const { container } = rendre()
    expect(bloc(container)).toHaveClass('crm-jetons')
    expect(screen.getByRole('region', { name: 'Prochaine action' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Rappeler Client Test')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    for (const partie of ['raison', 'retard', 'numero', 'refus', 'principal', 'suite']) {
      expect(container.querySelector(`.cs-action__${partie}`)).toBeNull()
    }
    expect(container.querySelector('.cs-action__bas')).toBeEmptyDOMElement()
  })

  it('surtitre et niveau de titre choisis par l’appelant', () => {
    rendre({ surtitre: 'L’appel', niveauTitre: 3 })
    expect(screen.getByRole('region', { name: 'L’appel' })).toHaveTextContent('L’appel')
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument()
  })

  it('la raison est la phrase reçue, telle quelle', () => {
    rendre({ raison: 'Devis 84 000 DH TTC, reporté 2 fois' })
    expect(screen.getByText('Devis 84 000 DH TTC, reporté 2 fois')).toHaveClass('cs-action__raison')
  })

  it('sur ordinateur : le numéro et « Copier », qui copie le numéro écrit', async () => {
    const user = userEvent.setup()
    rendre({ numero: NUMERO })
    expect(screen.getByText(NUMERO.affiche)).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Copier le numéro' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Numéro copié' })).toHaveTextContent('Copié'))
    expect(await navigator.clipboard.readText()).toBe(NUMERO.affiche)
  })

  it('au toucher : le numéro est un lien d’appel, sans « Copier »', () => {
    mockMatchMedia(true)
    rendre({ numero: NUMERO })
    expect(screen.getByRole('link', { name: NUMERO.affiche })).toHaveAttribute('href', 'tel:+212600000001')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    [{ jours: 7 }, ['7 j', 'En retard de 7 jours ouvrés']],
    [{ texte: 'promis au client, 9 h 30', signe: 'regler' }, ['promis au client, 9 h 30']],
    [{ texte: 'rappel annoncé, 11 h 30', signe: 'surveiller' }, ['rappel annoncé, 11 h 30']],
    [{ texte: 'ven. 25, 19 h 12' }, ['ven. 25, 19 h 12']],
    [{ signe: 'regler' }, ['à régler']],
  ])('retard %o : écrit tel que reçu', (retard, textes) => {
    const { container } = rendre({ retard })
    textes.forEach((t) => expect(screen.getByText(t)).toBeInTheDocument())
    const signe = container.querySelector('[class*="cs-signe--"]')
    if (retard.signe) expect(signe).toHaveClass(`cs-signe--${retard.signe}`)
    else expect(signe).toBeNull()
  })

  it('un retard à zéro jour et sans texte n’écrit rien', () => {
    const { container } = rendre({ retard: { jours: 0 } })
    expect(container.querySelector('.cs-action__retard')).toBeNull()
  })

  it('un seul bouton doré : le geste principal, avec son icône ; les secondaires jamais', () => {
    const appeler = geste('appeler', 'Appeler', { icone: <svg data-testid="icone" /> })
    const { container } = rendre({ gestePrincipal: appeler, gestesSecondaires: [geste('reporter', 'Reporter', { dore: true })] })
    expect(container.querySelectorAll('.cs-action__principal--dore')).toHaveLength(1)
    const bouton = screen.getByRole('button', { name: 'Appeler' })
    expect(bouton).toHaveClass('cs-action__principal--dore')
    expect(bouton).toContainElement(screen.getByTestId('icone'))
    fireEvent.click(bouton)
    expect(appeler.onClick).toHaveBeenCalledTimes(1)
  })

  it('dore à faux : aucun bouton doré', () => {
    const { container } = rendre({ gestePrincipal: geste('appeler', 'Appeler', { dore: false }) })
    expect(screen.getByRole('button', { name: 'Appeler' })).toHaveClass('cs-action__principal')
    expect(container.querySelector('.cs-action__principal--dore')).toBeNull()
  })

  it('un geste avec une adresse est un lien ; sans adresse ni action, aucun faux bouton', () => {
    rendre({
      gestePrincipal: { code: 'whatsapp', libelle: 'WhatsApp', href: 'https://wa.me/212600000001' },
      gestesSecondaires: [{ code: 'classer', libelle: 'Classer' }],
    })
    const lien = screen.getByRole('link', { name: 'WhatsApp' })
    expect(lien).toHaveAttribute('href', 'https://wa.me/212600000001')
    expect(lien).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByText('Classer')).toBeNull()
    cleanup()
    rendre({ gestePrincipal: { code: 'appeler', libelle: 'Appeler' } })
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('les gestes secondaires restent dans l’ordre reçu, six au plus, sur deux rangées au plus', () => {
    const noms = ['Pas joint', 'Il a répondu', 'Reporter', 'Classer', 'Confier', 'Planifier', 'De trop']
    const { container } = rendre({ gestesSecondaires: noms.map((n) => geste(n, n)) })
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(noms.slice(0, 6))
    expect(container.querySelector('.cs-action__suite').style.getPropertyValue('--cs-colonnes')).toBe('3')
  })

  it('trois gestes tiennent sur une rangée ; un geste inactif est grisé et sans effet', () => {
    const attente = geste('verif', 'On vérifie…', { inactif: true })
    const { container } = rendre({ gestesSecondaires: [geste('pasjoint', 'Pas joint'), attente, geste('reporter', 'Reporter')] })
    expect(container.querySelector('.cs-action__suite').style.getPropertyValue('--cs-colonnes')).toBe('3')
    const bouton = screen.getByRole('button', { name: 'On vérifie…' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(attente.onClick).not.toHaveBeenCalled()
  })

  it('children remplace les gestes (l’issue d’un appel)', () => {
    rendre({
      gestePrincipal: geste('appeler', 'Appeler'),
      gestesSecondaires: [geste('reporter', 'Reporter')],
      children: <p>Comment s’est passé l’appel ?</p>,
    })
    expect(screen.getByText('Comment s’est passé l’appel ?')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('un nom en arabe reste isolé dans son bdi', () => {
    const { container } = rendre({ titre: <>Rappeler <bdi>زبون تجريبي</bdi></> })
    expect(container.querySelector('h2 bdi')).toHaveTextContent('زبون تجريبي')
  })
})

describe('Prochaine action : L5S-209 les états', () => {
  const APPELS = [
    geste('appeler', 'Appeler'),
    geste('whatsapp', 'WhatsApp'),
    geste('email', 'Écrire l’e-mail'),
    { code: 'autre', libelle: 'Composer', href: 'tel:+212600000001' },
    { code: 'autre2', libelle: 'Discuter', href: 'https://wa.me/212600000001' },
    { code: 'autre3', libelle: 'Texto', href: 'sms:+212600000001' },
    { code: 'autre4', libelle: 'Courriel', href: 'mailto:client@example.com' },
  ]

  it('rien de prévu : sans titre, le bloc le dit et ne porte aucun bouton', () => {
    render(<ProchaineAction />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Rien de prévu')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each(APPELS)('ne plus contacter : « $libelle » est retiré, en principal comme en secondaire', (contact) => {
    const { container } = rendre({ nePlusContacter: true, gestePrincipal: contact, gestesSecondaires: [contact, geste('classer', 'Classer')] })
    expect(screen.queryByText(contact.libelle)).toBeNull()
    expect(container.querySelector('a')).toBeNull()
    expect(screen.getByRole('button', { name: 'Classer' })).toBeInTheDocument()
    expect(screen.getByText('Ne plus contacter')).toBeInTheDocument()
  })

  it.each([true, false])('ne plus contacter (toucher : %s) : le numéro reste écrit, sans lien ni « Copier »', (toucher) => {
    mockMatchMedia(toucher)
    userEvent.setup()
    rendre({ nePlusContacter: true, numero: NUMERO })
    expect(screen.getByText(NUMERO.affiche)).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    geste('appeler', 'Appeler'),
    { code: 'whatsapp', libelle: 'WhatsApp', href: 'https://wa.me/212600000001' },
  ])('enregistrement en cours : « $libelle » est bloqué et annoncé occupé', (principal) => {
    rendre({ gestePrincipal: { ...principal, occupe: true } })
    const bouton = screen.getByRole('button', { name: principal.libelle })
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it.each([
    ['le bouton', { gestePrincipal: geste('appeler', 'Appeler') }],
    ['le panneau de l’appelant', { children: <button type="button">Appeler</button> }],
  ])('un refus est écrit avant %s', (_nom, props) => {
    rendre({ refus: 'Enregistrement refusé : réessayez.', ...props })
    const refus = screen.getByRole('alert')
    expect(refus).toHaveTextContent('Enregistrement refusé : réessayez.')
    const bouton = screen.getByRole('button', { name: 'Appeler' })
    expect(refus.compareDocumentPosition(bouton)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it.each([true, false])('numéro à corriger (toucher : %s) : barré et dit, sans lien ni « Copier »', (toucher) => {
    mockMatchMedia(toucher)
    userEvent.setup()
    rendre({ numero: { ...NUMERO, aCorriger: true } })
    expect(screen.getByText(NUMERO.affiche)).toHaveClass('cs-action__chiffres--barre')
    expect(screen.getByText('numéro à corriger')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    geste('appeler', 'Appeler'),
    geste('rappeler', 'Rappeler'),
    { code: 'autre', libelle: 'Composer', href: 'tel:+212600000001' },
  ])('numéro à corriger : « $libelle » disparaît, les messages restent, rien n’est promu doré', (appel) => {
    const whatsapp = { code: 'whatsapp', libelle: 'WhatsApp', href: 'https://wa.me/212600000001' }
    const { container } = rendre({
      numero: { ...NUMERO, aCorriger: true },
      gestePrincipal: appel,
      gestesSecondaires: [whatsapp, geste('email', 'E-mail'), { ...appel, libelle: 'Encore' }],
    })
    for (const nom of [appel.libelle, 'Encore']) {
      expect(screen.queryByRole('button', { name: nom })).toBeNull()
      expect(screen.queryByRole('link', { name: nom })).toBeNull()
    }
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    expect(container.querySelector('.cs-action__principal')).toBeNull()
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'E-mail' })).toBeInTheDocument()
  })

  it('numéro à corriger : un geste principal de message reste en place', () => {
    rendre({ numero: { ...NUMERO, aCorriger: true }, gestePrincipal: geste('whatsapp', 'WhatsApp') })
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toHaveClass('cs-action__principal--dore')
  })

  it('chargement : les rangées du bloc plein, annoncé, rien d’écrit ni de cliquable', () => {
    const { container } = rendre({ chargement: true, raison: 'Phrase', numero: NUMERO, gestePrincipal: geste('appeler', 'Appeler') })
    expect(bloc(container)).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Chargement')
    for (const rangee of ['titre', 'raison', 'numero', 'principal', 'suite']) {
      expect(container.querySelector(`.cs-action__${rangee}`)).not.toBeNull()
    }
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByText('Phrase')).toBeNull()
    expect(screen.queryByText(NUMERO.affiche)).toBeNull()
  })
})

describe('Prochaine action : lisibilité', () => {
  const jetons = readFileSync(resolve(process.cwd(), 'src/styles/lead/00-jetons-crm.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const jeton = (nom) => new RegExp(`${nom}:\\s*([^;]+);`).exec(jetons)[1].trim()
  const rvb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const luminance = (c) => c
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((somme, v, i) => somme + v * [0.2126, 0.7152, 0.0722][i], 0)
  const contraste = (a, b) => {
    const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (clair + 0.05) / (sombre + 0.05)
  }
  const voile = (dessus, dessous, part) => dessous.map((v, i) => v + (dessus[i] - v) * part)
  // Le plus clair du panneau : le haut du dégradé, sous la lumière dorée à 10 %.
  const hautDegrade = /linear-gradient\(165deg,\s*(#[0-9a-f]{6})/i.exec(jeton('--panneau-lumiere'))[1]
  const lumiere = voile(rvb(jeton('--or')), rvb(hautDegrade), 0.1)
  const fonds = [rvb(jeton('--panneau-nuit')), lumiere]

  // Les jetons n'ont pas de bloc sombre : les mêmes valeurs servent aux deux thèmes.
  it.each(['--nuit-texte', '--nuit-detail', '--or', '--retard-fort-fond'])(
    '%s sur le panneau : 4,5 pour 1 au moins',
    (nom) => {
      fonds.forEach((fond) => expect(contraste(rvb(jeton(nom)), fond)).toBeGreaterThanOrEqual(4.5))
    },
  )

  it('le texte des boutons, doré ou en tuile : 4,5 pour 1 au moins', () => {
    for (const or of ['--or', '--or-haut']) {
      expect(contraste(rvb(jeton('--nuit')), rvb(jeton(or)))).toBeGreaterThanOrEqual(4.5)
    }
    for (const fond of fonds) {
      const tuile = voile(rvb(jeton('--nuit-texte')), fond, 0.18)
      expect(contraste(rvb(jeton('--nuit-texte')), tuile)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('Prochaine action : L5S-208 une propriété absente à la fois', () => {
  const PLEIN = {
    raison: 'Devis envoyé', retard: { texte: 'ven. 25, 19 h 12' }, numero: NUMERO, refus: 'Refusé par le serveur',
    gestePrincipal: geste('appeler', 'Appeler'), gestesSecondaires: [geste('reporter', 'Reporter')],
  }
  const PARTIES = {
    raison: 'raison', retard: 'retard', numero: 'numero', refus: 'refus',
    gestePrincipal: 'principal', gestesSecondaires: 'suite',
  }

  it.each(Object.keys(PARTIES))('L5S-208 sans « %s » : sa place disparaît, les autres restent, ni trou ni bouton mort', (absente) => {
    mockMatchMedia(true)
    const { container } = rendre({ ...PLEIN, [absente]: undefined })
    Object.entries(PARTIES).forEach(([prop, partie]) => {
      const noeud = container.querySelector(`.cs-action__${partie}`)
      if (prop === absente) expect(noeud).toBeNull()
      else expect(noeud).not.toBeNull()
    })
    // Aucun élément vide laissé derrière, aucun bouton sans nom.
    const vides = [...container.querySelectorAll('.cs-action p, .cs-action div, .cs-action button, .cs-action a')]
      .filter((n) => !n.textContent.trim())
    expect(vides).toEqual([])
  })
})
