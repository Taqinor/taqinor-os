/* Nouveau fichier car : KanbanView.test.jsx (déjà regardé) monte LeadCard pour
   des signaux précis (stagnation, SLA, PII, devis auto, relance) et
   KanbanView ne câble pas « Archiver » ; aucun fichier de test ne fige le rendu
   de la carte seule : identité, téléphone, ouverture et menu complet. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LeadCard from './LeadCard'
import crmApi from '../../../../api/crmApi'
import PerduPopover from '../PerduPopover'
import { fuseauMaroc } from '../../../../lib/dateLocale'
import { NEW_STAGE, CONTACTED_STAGE, CANAL_LABELS, TYPE_INSTALLATION_LABELS } from '../../../../features/crm/stages'

vi.mock('../PerduPopover', async (original) => {
  const { default: Reel } = await original()
  return { default: vi.fn((props) => <Reel {...props} />) }
})

vi.mock('../../../../api/crmApi', () => ({
  default: { getCanaux: vi.fn(() => Promise.resolve({ data: [] })) },
}))

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks() })

const fiche = (over = {}) => ({
  id: 7, nom: 'Golf', prenom: 'Hotel', societe: 'Société Inventée',
  stage: CONTACTED_STAGE, stage_since_days: 1, devis: [], ...over,
})
const rappels = () => ({
  onOpen: vi.fn(), onPlanifierRelance: vi.fn(), onAutoQuote: vi.fn(),
  onMarkPerdu: vi.fn(), onArchive: vi.fn(),
})
const monter = (lead, props = {}) => render(<LeadCard lead={lead} users={[]} {...props} />)
async function ouvrirMenu(user) {
  await user.click(screen.getByRole('button', { name: /^Actions du lead / }))
  return screen.findAllByRole('menuitem')
}
const libelles = (items) => items.map((i) => i.textContent.trim())

describe('LeadCard — identité et ouverture', () => {
  it('nom puis prénom, société à côté', () => {
    monter(fiche())
    expect(screen.getByText('Golf Hotel')).toBeInTheDocument()
    expect(screen.getByText('Société Inventée')).toBeInTheDocument()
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
      'Ouvrir', 'Planifier une relance', 'Devis auto', '✗ Marquer perdu', 'Archiver',
    ])
  })

  it.each([
    ['Ouvrir', 'onOpen'],
    ['Planifier une relance', 'onPlanifierRelance'],
    ['Devis auto', 'onAutoQuote'],
    ['Archiver', 'onArchive'],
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
const signaux = () => within(zone('value')).queryAllByRole('img')
  .filter((n) => n.classList.contains('kb-card-signal'))
const pleine = (over = {}) => fiche({
  montant_estime: '12000', score: 80, stage_since_days: 4, ville: 'Ville Inventée',
  type_installation: Object.keys(TYPE_INSTALLATION_LABELS)[0],
  canal: Object.keys(CANAL_LABELS)[0],
  tags: 'un, deux, trois, quatre, cinq', facture_hiver: '900', ...over,
})

describe('LeadCard — trois lignes au repos, le reste révélé', () => {
  it('la tête ne porte que nom, société et menu ; le score est sur la ligne du montant', () => {
    monter(pleine(), rappels())
    expect(carte()).toHaveClass('kb-card', 'kb-card--lead')
    expect(within(zone('head')).getByText('Golf Hotel')).toHaveClass('kb-card-name')
    expect(within(zone('head')).getByText('Société Inventée')).toHaveClass('kb-card-societe')
    expect(zone('head')).not.toHaveTextContent('80')
    expect(within(zone('value')).getByText(/^est\./)).toHaveClass('kb-card-montant', 'num')
    expect(zone('value').querySelector('.kb-card-score-micro')).toHaveTextContent('80')
  })

  it('le pied : points d’étiquettes (3 puis + n), âge, responsable', () => {
    monter(pleine())
    const points = within(zone('foot')).getByLabelText('Étiquettes : un, deux, trois, quatre, cinq')
    expect(points.querySelectorAll('.kb-tag-dot')).toHaveLength(3)
    expect(points).toHaveTextContent('+2')
    expect(within(zone('foot')).getByText('4 j')).toHaveClass('kb-age-pill')
    expect(zone('foot').querySelector('.kb-card-assignee [style]')).toHaveStyle({ width: '16px', height: '16px' })
    expect(carte()).not.toHaveTextContent(/Inactif/)
  })

  it('type, action, canal et ville, préparation et étiquettes en clair : révélés, après le pied', () => {
    const lead = pleine()
    monter(lead)
    const revele = zone('reveal')
    for (const classe of ['.kb-card-type', '.kb-card-actionline', '.kb-foot-meta', '.kb-readi', '.kb-tags']) {
      expect(revele.querySelector(classe)).not.toBeNull()
    }
    expect(revele).toHaveTextContent(`${CANAL_LABELS[lead.canal]} · Ville Inventée`)
    const suit = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(suit(zone('value'), zone('foot'))).toBe(true)
    expect(suit(zone('foot'), revele)).toBe(true)
  })

  it('les actions rapides sont sur la ligne du montant, pas dans la zone révélée', () => {
    monter(pleine({ telephone: '0600000000' }))
    expect(within(zone('value')).getByRole('link', { name: /^Appeler/ })).toBeInTheDocument()
    expect(within(zone('reveal')).queryByRole('link', { name: /^Appeler/ })).toBeNull()
  })

  it.each(['est. ', '4 j', 'Ville Inventée'])('un clic sur « %s » ouvre la fiche', async (texte) => {
    const user = userEvent.setup()
    const r = rappels()
    const lead = pleine()
    monter(lead, r)
    await user.click(screen.getByText(texte, { exact: false }))
    expect(r.onOpen).toHaveBeenCalledWith(lead)
  })
})

describe('LeadCard — un seul signal d’action, par ordre de priorité', () => {
  const tout = {
    perdu: true, statut: 'perdu', relance_date: '2000-01-01', contact_preference: 'phone_ok',
    touche_en_retard: true,
    devis: [{ statut: 'expire', total_ttc: '100' }],
    next_activity: { state: 'today', summary: 'Visite inventée', due_date: '2000-01-02' },
    devis_auto: { pret: false, message: 'Facture manquante' },
  }
  const sans = (...cles) => Object.fromEntries(Object.entries(tout).filter(([k]) => !cles.includes(k)))
  const P = ['perdu', 'statut']
  const neuf = { stage: NEW_STAGE, date_creation: '2000-01-01T00:00:00Z' }

  it.each([
    ['Perdu', 'perdu', 'Perdu', tout, {}],
    ['Relance en retard', 'danger', '⚠ Relance en retard', sans(...P), {}],
    ['Rappel demandé', 'info', '☎ Rappel demandé', sans(...P, 'touche_en_retard'), {}],
    ['Devis expiré', 'warning', 'Devis expiré', sans(...P, 'touche_en_retard', 'contact_preference'), {}],
    ['Activité planifiée', 'warning', '⏰ Visite inventée',
      sans(...P, 'touche_en_retard', 'contact_preference', 'devis'), {}],
    ['À contacter — premier contact en attente', 'warning', '⏱ À contacter',
      { ...neuf, devis_auto: tout.devis_auto }, { slaHours: 1 }],
    ['À contacter — premier contact en attente', 'danger', '⏱ À contacter',
      neuf, { slaHours: 1, slaEnRetard: true }],
    ['Facture à renseigner', 'warning', '→ Renseigner la facture', { devis_auto: tout.devis_auto }, {}],
    ['Envoyer un devis', 'muted', '→ Envoyer un devis', {}, {}],
  ])('%s (%s)', (label, ton, texte, champs, props) => {
    monter(fiche(champs), props)
    expect(signaux()).toHaveLength(1)
    expect(signaux()[0]).toHaveAccessibleName(label)
    expect(signaux()[0]).toHaveClass(`kb-signal-${ton}`)
    expect(zone('reveal')).not.toContainElement(signaux()[0])
    const lignes = carte().querySelectorAll('.kb-card-actionline')
    expect(lignes).toHaveLength(1)
    expect(lignes[0].textContent.trim().startsWith(texte)).toBe(true)
    expect(zone('reveal')).toContainElement(lignes[0])
  })

  it('une fiche qui stagne porte la pastille sur la ligne du montant', () => {
    monter(fiche({ stage_since_days: 60 }))
    expect(within(zone('value')).getByRole('img', { name: 'Lead qui stagne' })).toHaveClass('kb-rot-dot')
  })
})

describe('LeadCard — préparation au devis (icônes, jamais un « manquant »)', () => {
  const contour = [[0, 0], [0, 1], [1, 1]]
  const noms = () => Array.from(carte().querySelectorAll('.kb-readi [role="img"]'))
    .map((n) => n.getAttribute('aria-label'))

  it.each([
    ['contour tracé (3 sommets)', { roof_outline: contour, roof_point: { lat: 0 } }, ['Contour de toit tracé']],
    ['2 sommets et un repère', { roof_outline: contour.slice(0, 2), roof_point: { lat: 0 } }, ['Toit épinglé (GPS)']],
    ['facture saisie', { facture_hiver: '900' }, ['Facture saisie']],
    ['devis prêt', { devis_auto: { pret: true } }, ['Prêt à deviser en 1 clic']],
    ['relevé du point d’eau à faire',
      { devis_auto: { pret: true, visite_point_eau_avant_devis: { requise: true, motifs: ['niveau'] } } }, []],
    ['rien de saisi', { facture_hiver: '' }, []],
  ])('%s', (_cas, champs, attendu) => {
    monter(fiche(champs))
    expect(noms()).toEqual(attendu)
    if (attendu.length) expect(zone('reveal')).toContainElement(carte().querySelector('.kb-readi'))
    else expect(carte().querySelector('.kb-readi')).toBeNull()
  })

  it('contour tracé et repère GPS se distinguent à l’œil : deux dessins d’icône', () => {
    const dessin = (champs) => {
      monter(fiche(champs))
      const svg = carte().querySelector('.kb-readi [role="img"] svg').innerHTML
      cleanup()
      return svg
    }
    const trace = dessin({ roof_outline: contour, roof_point: { lat: 0 } })
    const repere = dessin({ roof_point: { lat: 0 } })
    expect(trace).not.toBe('')
    expect(repere).not.toBe('')
    expect(trace).not.toBe(repere)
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

describe('LeadCard — prochaine touche de cadence', () => {
  const MAINTENANT = new Date('2026-06-10T12:00:00Z')
  const format = (iso, options) => new Intl.DateTimeFormat('fr-FR', {
    ...options, timeZone: fuseauMaroc(iso),
  }).format(new Date(iso))
  const heure = (iso) => format(iso, { hour: '2-digit', minute: '2-digit' })
  const jour = (iso) => format(iso, { weekday: 'short' })
  const badge = () => carte().querySelector('.kb-card-touche-micro')
  const monterLe = (over) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(MAINTENANT)
    monter(fiche(over))
  }

  it.each([['aucune', null], ['vide', '']])('%s touche programmée : aucun badge', (_c, iso) => {
    monterLe({ prochaine_touche_at: iso })
    expect(badge()).toBeNull()
  })

  it('aujourd’hui : l’heure du Maroc seule', () => {
    const iso = '2026-06-10T08:30:00Z'
    monterLe({ prochaine_touche_at: iso })
    expect(badge().textContent).toBe(heure(iso))
    expect(badge()).toHaveAttribute('aria-label', expect.stringContaining('Prochaine touche'))
    expect(badge()).not.toHaveClass('kb-card-touche-micro--retard')
  })

  it.each([
    ['dans trois jours', '2026-06-13T08:30:00Z'],
    ['il y a cinq jours', '2026-06-05T08:30:00Z'],
  ])('%s : jour court puis heure', (_c, iso) => {
    monterLe({ prochaine_touche_at: iso })
    expect(badge().textContent).toBe(`${jour(iso)} ${heure(iso)}`)
  })

  it('le jour est celui du Maroc, pas celui d’UTC', () => {
    const iso = '2026-06-09T23:30:00Z'
    monterLe({ prochaine_touche_at: iso })
    expect(badge().textContent).toBe(heure(iso))
  })

  it('en retard : classe et nom dédiés', () => {
    monterLe({ prochaine_touche_at: '2026-06-05T08:30:00Z', touche_en_retard: true })
    expect(badge()).toHaveClass('kb-card-touche-micro--retard')
    expect(badge()).toHaveAttribute('aria-label', expect.stringContaining('Touche en retard'))
  })

  // Comportement actuel, figé tel quel : un horodatage illisible laisse un
  // badge vide dont le nom accessible dit « null ».
  it('horodatage illisible : badge vide, nom « … — null »', () => {
    monterLe({ prochaine_touche_at: 'pas-une-date' })
    expect(badge().textContent).toBe('')
    expect(badge().getAttribute('aria-label')).toMatch(/— null$/)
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

  // La zone repliée se referme au doigt : les actions doivent vivre hors d'elle.
  it('les actions rapides sont sur la rangée du montant, hors de la zone repliée', () => {
    monter(fiche({ telephone: '0600000000', whatsapp: '0600000000' }))
    const actions = screen.getByLabelText('Actions rapides')
    expect(actions.closest('.kb-card-value')).not.toBeNull()
    expect(actions.closest('.kb-card-reveal')).toBeNull()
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

describe('LeadCard — canal ajouté dans les Paramètres', () => {
  it('dit son nom, et plusieurs cartes ne lisent la liste qu’une fois', async () => {
    crmApi.getCanaux.mockImplementation(() => Promise.resolve({ data: [
      { cle: 'zone_pilote', libelle: 'Zone pilote', ordre: 50, archived: false },
    ] }))
    render(<>
      {[1, 2, 3].map((id) => (
        <LeadCard key={id} users={[]} lead={fiche({ id, canal: 'zone_pilote', ville: 'Ville Inventée' })} />
      ))}
    </>)
    await waitFor(() => expect(screen.getAllByText('Zone pilote · Ville Inventée')).toHaveLength(3))
    expect(crmApi.getCanaux).toHaveBeenCalledTimes(1)
  })

  it('archivé depuis, il garde son nom sur les anciens leads', async () => {
    crmApi.getCanaux.mockImplementation(() => Promise.resolve({ data: [
      { cle: 'ancien_salon', libelle: 'Ancien salon', ordre: 60, archived: true },
    ] }))
    monter(fiche({ canal: 'ancien_salon' }))
    expect(await screen.findByText('Ancien salon')).toBeInTheDocument()
  })
})
