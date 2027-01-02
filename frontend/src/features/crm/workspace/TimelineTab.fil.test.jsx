// Nouveau fichier car : dessin, filtres et note épinglée du fil ; TimelineTab.test.jsx compte déjà 500 lignes sur le
// contrat LW20.
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  render, screen, cleanup, within, fireEvent, waitFor, act,
} from '@testing-library/react'
import { initState } from './draftCore'
import TimelineTab from './TimelineTab'
import crmApi from '../../../api/crmApi'
import ApercuFil from './ApercuFil'

/* L5 CRM fiche — le dessin du fil du lead (L5F-262). Sa forme (colonnes, tailles, couleurs, sens
   du texte) se mesure dans le navigateur : e2e/fiche-forme.spec.js. */

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: [] })), post: vi.fn(() => Promise.resolve({ data: {} })) },
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadPointsContact: vi.fn(() => Promise.resolve({ data: { count: 0, timeline: [] } })),
    createPointContact: vi.fn(() => Promise.resolve({ data: {} })),
    getLeadJalonsDevis: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    logInteraction: vi.fn(() => Promise.resolve({ data: {} })),
    getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
  },
}))

afterEach(cleanup)

const lead = (extra = {}) => initState({ lead: { id: 7, nom: 'Yasmine El Exemple', ...extra }, mode: 'edit' })

function monter(historique, props = {}) {
  return render(
    <TimelineTab
      state={lead()}
      historique={historique}
      refreshHistorique={vi.fn()}
      composer={{ note: '', file: null }}
      setComposer={vi.fn()}
      resetComposer={vi.fn()}
      {...props}
    />,
  )
}

const lignes = () => [...document.querySelectorAll('.lw-fil__suite .lw-fil__ev')]

describe('L5F-262 — le dessin du fil', () => {
  it('date à gauche sur deux lignes (fuseau société), rond, titre puis détail « par … »', () => {
    monter([
      { id: 2, kind: 'appel', outcome: 'non_joint', body: 'messagerie', user_nom: 'Commercial 1', created_at: '2026-12-25T15:42:00Z' },
      { id: 1, kind: 'whatsapp', body: 'Demande de facture', user_nom: 'Commercial 2', created_at: '2026-12-24T10:05:00Z' },
    ])
    const [appel, wa] = lignes()
    const date = appel.querySelector('.lw-fil__date')
    expect(date.firstChild.textContent).toBe('Ven. 25')
    // Maroc à l'heure GMT depuis le 20/09/2026 (P94-08).
    expect(date.lastChild.textContent).toBe('15:42')
    expect(date).toHaveAttribute('title', '25/12/2026 à 15:42')
    expect(appel.children[0]).toBe(date)
    expect(appel.children[1]).toHaveClass('lw-rond', 'lw-rond--appel-sans-reponse')
    expect(appel.querySelector('.lw-fil__titre').textContent).toBe('Appel sans réponse : messagerie')
    expect(appel.querySelector('.lw-fil__detail').textContent).toContain('par Commercial 1')
    expect(within(wa).getByRole('img', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(wa.querySelector('.lw-fil__detail').textContent).toContain('WhatsApp')
  })

  it('tout est trié du plus récent au plus ancien, même si le serveur sert l’épinglée en premier', () => {
    monter([
      { id: 1, kind: 'note', body: 'ancienne épinglée', pinned: true, user_nom: 'Commercial 1', created_at: '2026-12-01T09:00:00Z' },
      { id: 2, kind: 'note', body: 'récente', user_nom: 'Commercial 1', created_at: '2026-12-20T09:00:00Z' },
    ])
    expect(lignes().map((l) => l.querySelector('.lw-fil__titre').textContent)).toEqual(['récente', 'ancienne épinglée'])
  })

  it('une entrée d’un type inconnu s’affiche sans planter ; une date nue n’invente pas d’heure', () => {
    monter([
      { id: 9, kind: 'pigeon_voyageur', body: 'Message étrange', user_nom: 'Commercial 1', created_at: '2026-12-20' },
    ])
    const [l] = lignes()
    expect(l.textContent).toContain('Message étrange')
    expect(l.querySelector('.lw-fil__date').textContent).toBe('Dim. 20')
  })

  it('le mois est redit quand on remonte sur un mois passé', () => {
    monter([
      { id: 2, kind: 'note', body: 'a', user_nom: 'Commercial 1', created_at: '2026-03-20T09:00:00Z' },
      { id: 1, kind: 'note', body: 'b', user_nom: 'Commercial 1', created_at: '2026-02-01T09:00:00Z' },
    ])
    expect([...document.querySelectorAll('.lw-fil__mois')].map((m) => m.textContent))
      .toEqual(['Mars 2026', 'Février 2026'])
  })

  it('garde les détails d’une entrée : champ modifié, en masse, pièce jointe, titre du fil', async () => {
    monter([
      { id: 1, kind: 'note', body: 'photo du toit', bulk: true, attachment_url: '/x/toit.png', attachment_filename: 'toit.png', user_nom: 'Commercial 1', created_at: '2026-12-20T09:00:00Z' },
    ])
    expect(screen.getByRole('heading', { name: 'Le fil du lead' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /toit\.png/ })).toHaveAttribute('href', '/x/toit.png')
    expect(lignes()[0].textContent).toContain('en masse')
  })
})

const a = (id, extra) => ({
  id, user_nom: 'Commercial 1', created_at: `2026-12-${String(id).padStart(2, '0')}T09:00:00Z`, ...extra,
})
const JOURNAL = [
  a(20, { kind: 'whatsapp', body: 'message préparé' }),
  a(19, { kind: 'appel', outcome: 'joint', body: 'intéressée' }),
  a(18, { kind: 'note', body: 'pense aux impôts' }),
  a(17, { kind: 'modification', field_label: 'Facture', old_value: '800', new_value: '900' }),
  a(16, { kind: 'note', field: 'conception_version', body: 'Conception recalculée : 6 panneaux', user_nom: null }),
  a(15, { kind: 'appel', outcome: 'non_joint', body: 'messagerie' }),
  a(14, { kind: 'note', body: 'deuxième note' }),
  a(13, { kind: 'creation', body: 'Lead créé', user_nom: null }),
]
const puce = (nom) => screen.getByRole('button', { name: new RegExp(`^${nom}`) })
// L'espace insécable du français est lue comme une espace.
const titres = () => lignes().map((l) => l.querySelector('.lw-fil__titre').textContent.replace(/\u00a0/g, ' '))
const groupe = () => document.querySelector('.lw-fil__auto')

describe('L5F-222 — quatre filtres, « Échanges » par défaut, l’automatique sur une ligne', () => {
  it('les puces portent leur nombre et on ouvre sur « Échanges »', () => {
    monter(JOURNAL)
    const puces = [...document.querySelectorAll('.lw-fil__puce')].map((p) => p.textContent)
    expect(puces).toEqual(['Échanges 5', 'Notes 2', 'Appels 2', 'Tout le détail'])
    expect(puce('Échanges')).toHaveAttribute('aria-pressed', 'true')
  })

  it('les 5 échanges sont visibles (et la création), les 2 automatiques tiennent sur une ligne ouvrable', () => {
    monter(JOURNAL)
    expect(titres()).toEqual([
      'message préparé', 'Appel répondu : intéressée', 'pense aux impôts',
      'Appel sans réponse : messagerie', 'deuxième note', 'Lead créé',
    ])
    expect(groupe().textContent).toBe('2 événements automatiques (conception recalculée, champ modifié)')
    expect(groupe()).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(groupe())
    expect(groupe()).toHaveAttribute('aria-expanded', 'true')
    expect(titres().slice(3, 5)).toEqual(['Facture : 800 → 900', 'Conception recalculée : 6 panneaux'])
  })

  it('« Tout le détail » montre tout, sans regroupement', () => {
    monter(JOURNAL)
    fireEvent.click(puce('Tout le détail'))
    expect(lignes()).toHaveLength(8)
    expect(groupe()).toBeNull()
  })

  it('« Notes » : les notes écrites par une personne ; « Appels » : les appels', () => {
    monter(JOURNAL)
    fireEvent.click(puce('Notes'))
    expect(titres()).toEqual(['pense aux impôts', 'deuxième note'])
    fireEvent.click(puce('Appels'))
    expect(titres()).toEqual(['Appel répondu : intéressée', 'Appel sans réponse : messagerie'])
  })

  it('un geste du client écrit par le système reste un échange, jamais rangé avec l’automatique', () => {
    monter([
      a(2, { kind: 'note', body: 'Le client a ouvert le devis DEV-TEST-1', user_nom: null }),
      a(1, { kind: 'note', body: 'Score recalculé', user_nom: null }),
    ])
    expect(titres()).toEqual(['Le client a ouvert le devis DEV-TEST-1'])
    expect(groupe().textContent).toBe('1 événement automatique (note du système)')
  })

  it('un journal non lu n’annonce aucun nombre', () => {
    monter([], { historiqueNonLu: true })
    expect([...document.querySelectorAll('.lw-fil__puce')].map((p) => p.textContent))
      .toEqual(['Échanges', 'Notes', 'Appels', 'Tout le détail'])
  })
})

const bloc = () => document.querySelector('.lw-fil__epingle')

describe('L5F-223 — la note épinglée, sinon la dernière note, en haut du fil', () => {
  const epinglee = a(2, { kind: 'note', body: 'Rappeler après 18 h', pinned: true })
  const recente = a(20, { kind: 'note', body: 'note récente' })
  const appel = a(21, { kind: 'appel', outcome: 'joint', body: 'appel du jour' })

  it('note épinglée : en haut, hors du défilement, et aussi à sa date avec le signe et la mention', () => {
    monter([epinglee, appel, recente])
    expect(bloc().textContent).toContain('Note épinglée · 2 déc.')
    expect(bloc().textContent).toContain('Rappeler après 18 h')
    expect(bloc().closest('.lw-fil__suite')).toBeNull()
    expect(bloc().compareDocumentPosition(document.querySelector('.lw-fil__suite')))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    const aSaDate = lignes()[2]
    expect(within(aSaDate).getByRole('img', { name: 'Note épinglée' })).toBeInTheDocument()
    expect(aSaDate.querySelector('.lw-fil__detail').textContent).toContain('Note épinglée en haut du fil · par Commercial 1')
    expect(puce('Notes').textContent).toBe('Notes 2')
    expect(puce('Échanges').textContent).toBe('Échanges 3')
  })

  it('sans note épinglée : la dernière note, jamais un appel ni une note du système', () => {
    monter([appel, recente, a(22, { kind: 'note', body: 'Score recalculé', user_nom: null })])
    expect(bloc().textContent).toContain('Dernière note · 20 déc.')
    expect(bloc().textContent).toContain('note récente')
    expect(bloc().textContent).not.toContain('appel du jour')
  })

  it('le bloc reste sous chaque filtre ; sans aucune note, pas de bloc', () => {
    monter([epinglee, appel])
    fireEvent.click(puce('Appels'))
    expect(bloc().textContent).toContain('Rappeler après 18 h')
    cleanup()
    monter([appel])
    expect(bloc()).toBeNull()
  })

  it('un appel épinglé est nommé comme un appel, et on le désépingle depuis le haut', () => {
    monter([a(3, { kind: 'appel', outcome: 'joint', body: 'accord verbal', pinned: true })])
    expect(bloc().textContent).toContain('Appel épinglé · 3 déc.')
    expect(bloc().textContent).not.toContain('Note')
    expect(within(bloc()).getByRole('button', { name: 'Désépingler cette note' })).toBeInTheDocument()
  })

  it('un appel épinglé ne prend pas la place de la note : la dernière note reste en haut, à côté de lui', () => {
    monter([
      a(5, { kind: 'note', body: 'rappeler après la paie' }),
      a(3, { kind: 'appel', outcome: 'joint', body: 'accord verbal', pinned: true }),
    ])
    const haut = document.querySelector('.lw-fil__epingles').textContent
    expect(haut).toContain('Appel épinglé')
    expect(haut).toContain('Dernière note')
    expect(haut).toContain('rappeler après la paie')
  })

  // Essai 6, NF6-2 — la ligne que le serveur écrit à l'ajout d'un point de contact (au nom de qui a cliqué) passait
  // pour la « Dernière note » et comptait dans « Notes ».
  it('« Point de contact ajouté » est une ligne automatique : ni « Dernière note », ni comptée dans Notes', () => {
    monter([a(6, { kind: 'note', body: 'Point de contact ajouté : WhatsApp (CTWA).' }), a(4, { kind: 'note', body: 'vraie note' })])
    const haut = document.querySelector('.lw-fil__epingles').textContent
    expect(haut).toContain('vraie note')
    expect(haut).not.toContain('Point de contact ajouté')
    expect(puce('Notes').textContent).toBe('Notes 1')
  })

  // Essai 6, NF6-3 — le texte tapé dans « Détail du point de contact » n'était affiché nulle part.
  it('le détail d’un point de contact se lit sous le compte des contacts', async () => {
    crmApi.getLeadPointsContact.mockResolvedValueOnce({ data: { count: 2, timeline: [
      { id: 1, canal: 'site_web', source: '', detail: '', date_contact: '2026-12-01T09:00:00Z' },
      { id: 2, canal: 'whatsapp', source: 'CTWA', detail: 'a vu la publicité du salon', date_contact: '2026-12-03T09:00:00Z' },
    ] } })
    monter([a(4, { kind: 'note', body: 'vraie note' })])
    const liste = await screen.findByTestId('points-contact-liste')
    expect(liste.textContent).toContain('a vu la publicité du salon')
    expect(liste.textContent).toContain('CTWA')
    expect(within(liste).getAllByRole('listitem')).toHaveLength(2)
  })

  it('une note épinglée suffit : la dernière note ne s’ajoute pas', () => {
    monter([a(5, { kind: 'note', body: 'plus récente' }), a(3, { kind: 'note', body: 'à garder', pinned: true })])
    const haut = document.querySelector('.lw-fil__epingles').textContent
    expect(haut).toContain('à garder')
    expect(haut).not.toContain('Dernière note')
    expect(haut).not.toContain('plus récente')
  })
})

describe('L5F-224 — une note en arabe s’écrit dans le bon sens', () => {
  const courte = 'اتصل بي غدا'
  const longue = 'السلام عليكم، اتصل بي على الرقم 06 00 11 22 33 بعد السادسة مساء\nشكرا جزيلا\nإلى اللقاء'

  it('le texte d’une note porte dir="auto", dans le fil comme en haut ; le nom est isolé', () => {
    monter([a(3, { kind: 'note', body: courte, user_nom: 'كريم' })])
    const bulle = lignes()[0].querySelector('.lw-fil__dit')
    expect(bulle).toHaveAttribute('dir', 'auto')
    expect(bulle.textContent).toBe(courte)
    expect(bloc().querySelector('[dir="auto"]').textContent).toBe(courte)
    expect(lignes()[0].querySelector('.lw-fil__detail bdi').textContent).toBe('كريم')
  })

  it('un numéro dans un texte arabe reste dans l’ordre : isolé de gauche à droite', () => {
    monter([
      a(3, { kind: 'note', body: longue }),
      a(2, { kind: 'appel', outcome: 'joint', body: 'رقم 06 00 11 22 33' }),
    ])
    const bulle = lignes()[0].querySelector('.lw-fil__dit')
    expect(bulle.textContent).toBe(longue)
    expect(bulle.querySelector('[dir="ltr"]').textContent).toBe('06 00 11 22 33')
    const corps = lignes()[1].querySelector('.lw-fil__titre bdi')
    expect(corps.querySelector('[dir="ltr"]').textContent).toBe('06 00 11 22 33')
  })

  it('une heure et un nombre à virgule restent d’un seul tenant (« 18:30 », jamais « 30:18 »)', () => {
    monter([a(3, { kind: 'note', body: 'اتصل بي الساعة 18:30 أو 19 h 15 من أجل 12,5 كيلوواط', pinned: true })])
    for (const texte of [bloc().querySelector('.lw-fil__texte'), lignes()[0].querySelector('.lw-fil__dit')]) {
      expect([...texte.querySelectorAll('[dir="ltr"]')].map((n) => n.textContent)).toEqual(['18:30', '19 h 15', '12,5'])
    }
  })

  it('« Dernier appel » (arrivée au téléphone) : le numéro reste dans l’ordre, comme dans le fil', () => {
    const appel = a(2, { kind: 'appel', outcome: 'joint', body: 'رقم 06 00 11 22 33' })
    render(<ApercuFil state={lead()} historique={[appel]} refreshHistorique={vi.fn()} onOuvrirFil={vi.fn()} />)
    const texte = document.querySelector('.lw-dernier-appel__texte')
    expect(texte.textContent).toBe('رقم 06 00 11 22 33')
    expect(texte.querySelector('[dir="ltr"]')?.textContent).toBe('06 00 11 22 33')
  })

  it('un texte français n’est pas découpé', () => {
    monter([a(3, { kind: 'note', body: 'Rappeler au 06 00 11 22 33' })])
    expect(lignes()[0].querySelector('[dir="ltr"]')).toBeNull()
  })
})

describe('L5F-210 — les canaux du point de contact viennent des Paramètres', () => {
  it('canal ajouté : listé ; renommé : son libellé ; archivé : retiré ; jamais envoyé s’il serait refusé', async () => {
    const { default: crmApi } = await import('../../../api/crmApi')
    crmApi.getCanaux.mockResolvedValueOnce({ data: [
      { cle: 'salon_exemple', libelle: 'Salon Exemple', ordre: 0 },
      { cle: 'site_web', libelle: 'Site vitrine', ordre: 1 },
      { cle: 'walk_in', libelle: 'Visite/Walk-in', archived: true },
    ] })
    monter([])
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter un point de contact' }))
    const liste = screen.getByRole('combobox', { name: 'Canal du point de contact' })
    const ajoute = await within(liste).findByRole('option', { name: /Salon Exemple/ })
    // Le serveur n'accepte que les canaux du modèle : le canal ajouté se lit, il ne se choisit pas.
    expect(ajoute).toBeDisabled()
    expect(within(liste).getByRole('option', { name: 'Site vitrine' })).toBeEnabled()
    expect(within(liste).queryByRole('option', { name: 'Visite/Walk-in' })).toBeNull()
    expect(liste).toHaveValue('site_web')
    fireEvent.submit(liste.closest('form'))
    await waitFor(() => expect(crmApi.createPointContact)
      .toHaveBeenCalledWith(expect.objectContaining({ lead: 7, canal: 'site_web' })))
  })
})

describe('L5F-287 — « Aucune activité » jamais pendant le chargement du journal', () => {
  const vide = () => screen.queryByText(/Aucune activité/)

  it('ni journal ni résumé de la fiche encore arrivés : « Chargement du journal… », sans nombres', async () => {
    const { default: crmApi } = await import('../../../api/crmApi')
    monter([])
    await waitFor(() => expect(crmApi.getLeadJalonsDevis).toHaveBeenCalled())
    await act(async () => {})
    expect(vide()).toBeNull()
    expect(screen.getByText('Chargement du journal…')).toBeInTheDocument()
    expect(puce('Notes').textContent).toBe('Notes')
  })

  it('fiche lue et journal vide : « Aucune activité » et les nombres à zéro', async () => {
    monter([], { state: lead({ chatter_recent: [] }) })
    expect(await screen.findByText('Aucune activité pour le moment.')).toBeInTheDocument()
    expect(screen.queryByText('Chargement du journal…')).toBeNull()
    expect(puce('Notes').textContent).toBe('Notes 0')
  })
})
