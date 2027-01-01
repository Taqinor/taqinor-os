/* Nouveau fichier car : KanbanView.test.jsx (déjà regardé) monte LeadCard pour
   des signaux précis (stagnation, SLA, PII, devis auto, relance) et
   la carte n'a pas de geste « Archiver » (le tableau garde le sien) ; aucun fichier de test ne fige le rendu
   de la carte seule : identité, téléphone, ouverture et menu complet. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LeadCard from './LeadCard'
import PerduPopover from '../PerduPopover'
import { NEW_STAGE, CONTACTED_STAGE, TYPE_INSTALLATION_LABELS } from '../../../../features/crm/stages'

vi.mock('../PerduPopover', async (original) => {
  const { default: Reel } = await original()
  return { default: vi.fn((props) => <Reel {...props} />) }
})

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks() })

const fiche = (over = {}) => ({
  id: 7, nom: 'Golf', prenom: 'Hotel', societe: 'Société Inventée',
  stage: CONTACTED_STAGE, stage_since_days: 1, devis: [], ...over,
})
const rappels = () => ({
  onOpen: vi.fn(), onPlanifierRelance: vi.fn(), onAutoQuote: vi.fn(),
  onMarkPerdu: vi.fn(),
})
const monter = (lead, props = {}) => render(<LeadCard lead={lead} users={[]} {...props} />)
async function ouvrirMenu(user) {
  await user.click(screen.getByRole('button', { name: /^Actions du lead / }))
  return screen.findAllByRole('menuitem')
}
const libelles = (items) => items.map((i) => i.textContent.trim())

describe('LeadCard — identité et ouverture', () => {
  it('nom puis prénom, société en fin de deuxième ligne', () => {
    monter(fiche())
    expect(screen.getByText('Golf Hotel')).toBeInTheDocument()
    expect(zone('value')).toHaveTextContent('Société Inventée')
  })

  it.each([
    ['nom seul', { prenom: '' }, 'Golf'],
    ['prénom seul', { nom: null }, 'Hotel'],
  ])('%s : le nom écrit seul, sans espace de trop', (_cas, champs, attendu) => {
    monter(fiche(champs))
    expect(screen.getByRole('link').textContent).toBe(attendu)
  })

  it('sans nom : la société tient lieu de nom, une seule fois', () => {
    monter(fiche({ nom: '', prenom: '' }))
    expect(screen.getAllByText('Société Inventée')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Actions du lead Société Inventée' })).toBeInTheDocument()
  })

  it('un clic sur la carte ouvre la fiche', async () => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = fiche()
    monter(lead, r)
    await user.click(screen.getByText('Golf Hotel'))
    expect(r.onOpen).toHaveBeenCalledWith(lead)
  })
})

describe('LeadCard — le nom est un lien, le menu suit au clavier', () => {
  const nom = () => screen.getByRole('link', { name: 'Golf Hotel' })

  it('vise la fiche du lead ; un clic simple l’ouvre sur place', () => {
    const r = rappels()
    const lead = fiche()
    monter(lead, r)
    expect(nom()).toHaveAttribute('href', '/crm/leads/7')
    expect(fireEvent.click(nom())).toBe(false)
    expect(r.onOpen).toHaveBeenCalledTimes(1)
    expect(r.onOpen).toHaveBeenCalledWith(lead)
  })

  it.each(['ctrlKey', 'metaKey', 'shiftKey'])('%s + clic : le navigateur garde le lien', (touche) => {
    const r = rappels()
    monter(fiche(), r)
    expect(fireEvent.click(nom(), { [touche]: true })).toBe(true)
    expect(r.onOpen).not.toHaveBeenCalled()
  })

  it('Tab atteint le nom puis « ⋯ »', async () => {
    const user = userEvent.setup()
    monter(fiche(), rappels())
    await user.tab()
    expect(nom()).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Actions du lead Golf Hotel' })).toHaveFocus()
  })
})

describe('LeadCard — téléphone', () => {
  it('lien tel: nettoyé, qui n’ouvre pas la fiche', async () => {
    const user = userEvent.setup()
    const r = rappels()
    monter(fiche({ telephone: '+212 6 00-00-00-00' }), r)
    const lien = screen.getByRole('link', { name: 'Appeler Golf Hotel' })
    expect(lien).toHaveAttribute('href', 'tel:+212600000000')
    await user.click(lien)
    expect(r.onOpen).not.toHaveBeenCalled()
  })

  it('sans numéro : aucun lien d’appel', () => {
    monter(fiche({ telephone: '' }))
    expect(screen.queryByRole('link', { name: /^Appeler/ })).toBeNull()
  })
})

describe('LeadCard — menu de la carte', () => {
  const pret = { devis_auto: { pret: true } }

  it('tous les gestes, dans cet ordre', async () => {
    const user = userEvent.setup()
    monter(fiche(pret), rappels())
    expect(libelles(await ouvrirMenu(user))).toEqual([
      'Ouvrir', 'Planifier une relance', 'Devis auto', '✗ Marquer perdu',
    ])
  })

  it.each([
    ['Ouvrir', 'onOpen'],
    ['Planifier une relance', 'onPlanifierRelance'],
    ['Devis auto', 'onAutoQuote'],
  ])('« %s » appelle son rappel avec la fiche', async (libelle, rappel) => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = fiche(pret)
    monter(lead, r)
    await ouvrirMenu(user)
    await user.click(screen.getByRole('menuitem', { name: libelle }))
    expect(r[rappel]).toHaveBeenCalledWith(lead)
    for (const [nom, f] of Object.entries(r)) if (nom !== rappel) expect(f).not.toHaveBeenCalled()
  })

  it('« Marquer perdu » ouvre le choix du motif sans rien écrire encore', async () => {
    const user = userEvent.setup()
    const r = rappels()
    monter(fiche(), r)
    await ouvrirMenu(user)
    fireEvent.click(screen.getByRole('menuitem', { name: '✗ Marquer perdu' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(r.onMarkPerdu).not.toHaveBeenCalled()
  })

  it('fiche perdue : plus de « Marquer perdu » ; rappel absent : geste absent', async () => {
    const user = userEvent.setup()
    monter(fiche({ stage: NEW_STAGE, perdu: true, statut: 'perdu' }),
      { onOpen: vi.fn(), onMarkPerdu: vi.fn() })
    expect(libelles(await ouvrirMenu(user))).toEqual(['Ouvrir'])
  })
})

const carte = () => screen.getByRole('article')
const zone = (nom) => carte().querySelector(`.kb-card-${nom}`)
const TYPE = Object.keys(TYPE_INSTALLATION_LABELS)[0]
const pleine = (over = {}) => fiche({
  montant_estime: '12000', score: 80, stage_since_days: 4, ville: 'Ville Inventée',
  type_installation: TYPE, taille_souhaitee_kwc: '6.50', societe: null,
  tags: 'un, deux, trois', facture_hiver: '900', ...over,
})

describe('LeadCard — trois lignes, rien de plus', () => {
  it('rond, nom et menu ; ville, type et kWc ; prochaine action et responsable', () => {
    monter(pleine({ owner_nom: 'sami' }), rappels())
    expect(carte()).toHaveClass('kb-card', 'kb-card--lead')
    expect(Array.from(carte().children).map((n) => n.className))
      .toEqual(['kb-card-head', 'kb-card-value', 'kb-card-foot'])
    expect(zone('head').querySelector('.sg-rond')).not.toBeNull()
    expect(within(zone('head')).getByText('Golf Hotel')).toHaveClass('kb-card-name')
    expect(zone('value').querySelector('.kb-card-lieu'))
      .toHaveTextContent(`Ville Inventée · ${TYPE_INSTALLATION_LABELS[TYPE]} · 6,5 kWc`)
    expect(zone('foot').querySelector('.kb-quoi')).not.toBeNull()
    expect(zone('foot')).toHaveTextContent('S')
  })

  it.each([['absents', null], ['nuls', '0.00']])('kWc %s : rien n’est écrit', (_cas, taille) => {
    monter(pleine({ taille_souhaitee_kwc: taille }))
    expect(carte()).not.toHaveTextContent('kWc')
  })

  it('ni montant, ni score, ni âge, ni étiquettes sur la carte ; la stagnation reste le liseré', () => {
    monter(pleine({ stage_since_days: 60 }))
    expect(carte()).not.toHaveTextContent(/12|80|60 j|deux/)
    expect(carte()).toHaveAttribute('data-rot', 'danger')
  })

  it('le liseré de stagnation dit depuis combien de jours, à la souris et au lecteur d’écran', () => {
    monter(pleine({ stage_since_days: 60 }))
    const lisere = screen.getByRole('img', { name: 'Stagne depuis 60 j dans cette étape' })
    expect(lisere).toHaveAttribute('title', lisere.getAttribute('aria-label'))
    cleanup()
    monter(pleine({ stage_since_days: 1 }))
    expect(screen.queryByRole('img', { name: /Stagne/ })).toBeNull()
  })

  it.each(['Ville Inventée', 'Rappeler'])('un clic sur « %s » ouvre la fiche', async (texte) => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = pleine({ relance_date: '2000-01-01' })
    monter(lead, r)
    await user.click(screen.getByText(texte, { exact: false }))
    expect(r.onOpen).toHaveBeenCalledWith(lead)
  })
})

describe('LeadCard — la troisième ligne ne dit qu’une chose, par ordre de priorité', () => {
  const MAINTENANT = new Date('2026-06-10T12:00:00Z')
  const tout = {
    perdu: true, statut: 'perdu', touche_en_retard: true, parc_etat: 'au_parc',
    contact_preference: 'phone_ok', devis_auto: { pret: false, message: 'Facture manquante' },
  }
  const sans = (...cles) => Object.fromEntries(Object.entries(tout).filter(([k]) => !cles.includes(k)))
  const P = ['perdu', 'statut']
  const neuf = { stage: NEW_STAGE, date_creation: '2000-01-01T00:00:00Z' }
  const quoi = () => zone('foot').querySelectorAll('.kb-quoi')
  const monterLe = (champs, props) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(MAINTENANT)
    monter(fiche(champs), props)
  }

  it.each([
    ['perdu', 'Perdu', tout, {}],
    ['en retard', 'En retard· Rappeler', sans(...P), {}],
    ['premier contact en attente', 'À contacter — il y a', { ...neuf, devis_auto: tout.devis_auto }, { slaHours: 1 }],
    ['activité du jour', "Aujourd'hui· Visite inventée",
      { next_activity: { state: 'today', summary: 'Visite inventée', due_date: '2026-06-10' } }, {}],
    ['relance demain', 'Demain· Rappeler', { relance_date: '2026-06-11' }, {}],
    ['rappel demandé', '☎ Rappel demandé', sans(...P, 'touche_en_retard', 'parc_etat'), {}],
    ['facture à saisir', '→ Renseigner la facture', { devis_auto: tout.devis_auto }, {}],
    ['rien', 'Rien de prévu', {}, {}],
  ])('%s', (_cas, texte, champs, props) => {
    monterLe(champs, props)
    expect(quoi()).toHaveLength(1)
    expect(quoi()[0].textContent.startsWith(texte)).toBe(true)
  })

  it.each([
    ['activité du jour', { next_activity: { state: 'today', summary: 'Visite inventée', due_date: '2026-06-10' } }],
    ['en retard', { touche_en_retard: true }],
    ['lead parqué', { parc_etat: 'au_parc' }],
    ['rien de prévu', {}],
  ])('rappel demandé reste écrit, une seule fois : %s', (_cas, champs) => {
    monterLe({ ...champs, contact_preference: 'phone_ok' })
    expect(within(carte()).getAllByText('☎ Rappel demandé')).toHaveLength(1)
    expect(quoi()).toHaveLength(1)
  })

  it('perdu : aucun rappel demandé', () => {
    monterLe({ perdu: true, statut: 'perdu', contact_preference: 'phone_ok' })
    expect(carte()).not.toHaveTextContent('Rappel demandé')
  })

  it('premier contact dépassé : le ton vient du serveur', () => {
    monterLe(neuf, { slaHours: 1, slaEnRetard: true })
    expect(quoi()[0]).toHaveClass('kb-sla', 'kb-actionline-danger')
  })

  it('retard : la pastille seulement quand le serveur sert le nombre de jours', () => {
    monterLe({ touche_en_retard: true, jours_ouvres_retard: 3 })
    expect(quoi()[0].querySelector('.sg-jr')).toHaveTextContent('3 j')
    cleanup()
    monterLe({ touche_en_retard: true })
    expect(carte().querySelector('.sg-jr')).toBeNull()
  })

  it('la ligne qui porte la touche prévue est marquée, et dite en retard par le serveur', () => {
    monterLe({ prochaine_touche_at: '2026-06-05T08:30:00Z', touche_en_retard: true })
    expect(quoi()[0]).toHaveClass('kb-card-touche-micro', 'kb-card-touche-micro--retard')
  })

  it('« Planifier une relance » : un geste sur la ligne, sans ouvrir la fiche', async () => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = fiche({ stage: 'QUOTE_SENT' })
    monter(lead, r)
    await user.click(screen.getByRole('button', { name: /Planifier une relance/ }))
    expect(r.onPlanifierRelance).toHaveBeenCalledWith(lead)
    expect(r.onOpen).not.toHaveBeenCalled()
  })
})

describe('LeadCard — où en est le devis', () => {
  const devis = (statut, over = {}) => ({ id: 1, statut, is_active: true, total_ttc: '1000', retenu: true, ...over })
  const pictos = () => carte().querySelectorAll('.kb-card-devis')

  it.each([
    ['brouillon', 'Devis en brouillon'],
    ['envoye', 'Devis envoyé'],
  ])('%s : un pictogramme, les mots au survol et au lecteur d’écran', (statut, mots) => {
    monter(fiche({ devis: [devis(statut)] }))
    expect(pictos()).toHaveLength(1)
    expect(pictos()[0].getAttribute('title')).toBe(mots)
    expect(pictos()[0].textContent).toBe(mots)
  })

  it.each([
    ['aucun devis', []],
    ['accepté', [devis('accepte')]],
    ['refusé', [devis('refuse')]],
    ['expiré', [devis('expire')]],
  ])('%s : aucun pictogramme', (_cas, liste) => {
    monter(fiche({ devis: liste }))
    expect(pictos()).toHaveLength(0)
  })

  it('expiré : la carte le dit en toutes lettres', () => {
    monter(fiche({ devis: [devis('expire')] }))
    expect(screen.getByText('Devis expiré')).toHaveClass('kb-card-expire')
  })

  it.each([
    ['fiche perdue', { perdu: true }],
    ['relance en retard', { touche_en_retard: true }],
    ['rappel demandé', { contact_preference: 'phone_ok' }],
    ['un devis plus récent', { devis: [devis('envoye'), devis('expire')] }],
  ])('%s : « Devis expiré » ne s’affiche pas', (_cas, over) => {
    monter(fiche({ devis: [devis('expire')], ...over }))
    expect(screen.queryByText('Devis expiré')).toBeNull()
  })

  it('le devis de la fiche : le plus récent, sauté s’il est refusé ou remplacé', () => {
    monter(fiche({ devis: [devis('refuse', { retenu: false }), devis('brouillon', { is_active: false, retenu: false }), devis('envoye')] }))
    expect(pictos()[0].getAttribute('title')).toBe('Devis envoyé')
  })
})

describe('LeadCard — menu : devis auto et motif de perte partagé', () => {
  it('devis non prêt : pas de « Devis auto » dans le menu', async () => {
    const user = userEvent.setup()
    monter(fiche({ devis_auto: { pret: false } }), rappels())
    expect(libelles(await ouvrirMenu(user))).not.toContain('Devis auto')
  })

  it('le choix du motif est la fenêtre partagée, ancrée à la carte et ouverte par le menu', async () => {
    const user = userEvent.setup()
    const r = rappels()
    monter(fiche(), r)
    expect(carte().querySelector('.kb-perdu-anchor')).not.toBeNull()
    expect(carte().querySelector('datalist')).toBeNull()
    expect(vi.mocked(PerduPopover).mock.lastCall[0]).toMatchObject({ open: false, onMarkPerdu: r.onMarkPerdu })
    await ouvrirMenu(user)
    fireEvent.click(screen.getByRole('menuitem', { name: '✗ Marquer perdu' }))
    expect(vi.mocked(PerduPopover).mock.lastCall[0].open).toBe(false)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(vi.mocked(PerduPopover).mock.lastCall[0].open).toBe(true)
  })
})

describe('LeadCard — au doigt : la carte ne se traîne pas, appeler reste à un geste', () => {
  it('un balayage latéral ne déplace ni ne modifie rien, et laisse le défilement au navigateur', () => {
    const r = rappels()
    monter(fiche({ telephone: '0600000000' }), r)
    const avant = carte().outerHTML
    const doigt = (clientX) => ({ touches: [{ clientX, clientY: 40 }], changedTouches: [{ clientX, clientY: 40 }] })
    for (const cible of [carte(), screen.getByText('Golf Hotel')]) {
      expect(fireEvent.touchStart(cible, doigt(200))).toBe(true)
      expect(fireEvent.touchMove(cible, doigt(40))).toBe(true)
      expect(carte().outerHTML).toBe(avant)
      expect(fireEvent.touchEnd(cible, doigt(40))).toBe(true)
    }
    for (const f of Object.values(r)) expect(f).not.toHaveBeenCalled()
  })

  it('un seul lien d’appel et un seul lien WhatsApp', () => {
    monter(fiche({ telephone: '0600000000', whatsapp: '0600000000' }))
    expect(screen.getAllByRole('link', { name: /^Appeler/ })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: /^Ouvrir WhatsApp/ })).toHaveLength(1)
  })

  it('les actions rapides sont sur la deuxième ligne', () => {
    monter(fiche({ telephone: '0600000000', whatsapp: '0600000000' }))
    const actions = screen.getByLabelText('Actions rapides')
    expect(actions.closest('.kb-card-value')).not.toBeNull()
    for (const nom of [/^Appeler/, /^Ouvrir WhatsApp/]) {
      expect(actions).toContainElement(screen.getByRole('link', { name: nom }))
    }
  })

  it('après un appel, le retour dans l’onglet propose de noter le résultat', () => {
    monter(fiche({ telephone: '0600000000' }))
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.queryByText('Appel terminé — noter le résultat ?')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: /^Appeler/ }))
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByText('Appel terminé — noter le résultat ?')).toBeInTheDocument()
  })

  it('coordonnées masquées : un cadenas à la place des liens', () => {
    monter(fiche({ pii_masked: true, telephone: null, whatsapp: null }))
    expect(screen.getByLabelText('Coordonnées masquées (permission PII)')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^(Appeler|Ouvrir WhatsApp)/ })).toBeNull()
  })
})

describe('LeadCard — numéro dans une note en arabe', () => {
  it('le numéro est isolé de gauche à droite', () => {
    monter(fiche({ next_activity: { state: 'today', summary: 'اتصل على 06 12 34 56 78 غدا', due_date: '2026-06-10' } }))
    const numero = document.querySelector('.kb-quoi-texte bdi[dir="ltr"]')
    expect(numero?.textContent).toBe('06 12 34 56 78')
  })
})
