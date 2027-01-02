import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { mockMatchMedia } from '../../../test/matchMedia'
import { resumeEquipe } from './libellesSuivi'
import DispositionSuivi, { EquipeSuivi } from './ColonneSuivi'
import { FiltresFile, SuiteFile, useFiltreEtTranche } from './FileSuivi'
import PastilleFiltre from './PastilleFiltre'
import LigneSuivi from './LigneSuivi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import crmApi from '../../../api/crmApi'
import suiviApi from './suiviApi'
import GestesControle from './controle/GestesControle'
import { usePointsControle } from './controle/pointsControle'
import ControleSuiviPanel from '../../../pages/crm/ControleSuiviPanel'
import { toastSuccess } from '../../../lib/toast'
import { aujourdhuiCasa, decalerJour } from './datesSuivi'
import { STAGE_LABELS } from '../stages'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getControleSuivi: vi.fn(), getRelanceEtapesSuivi: vi.fn(), recontacterLead: vi.fn(),
    updateLead: vi.fn(), noterLead: vi.fn(), reporterRelanceEtape: vi.fn(), getRelanceEtapesDues: vi.fn(), getAssignableUsers: vi.fn(),
  },
}))
vi.mock('../../../hooks/useHasPermission', async (original) => ({ ...(await original()), useIsAdminOrResponsable: () => true }))
vi.mock('../../../lib/toast', () => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn() }))

/* L5S-134 — la disposition du suivi : large, la colonne « Prochaine action » suit la ligne marquée ;
   étroite, le contrôle et l’équipe passent au-dessus de la file, repliés (L5S-286). */
const LIGNES = [
  { id: 1, lead_nom: 'Client Un', libelle: 'Appel de suivi', canal: 'appel', lead_telephone: '+212 500 000 001', overdue: true, statut: 'a_faire' },
  { id: 2, lead_nom: 'Client Deux', libelle: 'Message après devis', canal: 'whatsapp', lead_whatsapp: '+212 500 000 002', statut: 'a_faire' },
]
const file = (
  <ul>
    {LIGNES.map((l) => (
      <li key={l.id} data-testid="relance-etape-row"><button type="button">Ouvrir {l.id}</button></li>
    ))}
  </ul>
)

const matchMediaDorigine = window.matchMedia
afterEach(() => { window.matchMedia = matchMediaDorigine })

function monter({ large, ...props }) {
  window.matchMedia = matchMediaDorigine
  if (large) mockMatchMedia(true)
  return render(
    <MemoryRouter>
      <DispositionSuivi file={file} lignes={LIGNES} onOuvrirMessage={vi.fn()} {...props} />
    </MemoryRouter>,
  )
}
const colonne = () => document.querySelector('.cs-colonne')

describe('DispositionSuivi', () => {
  it('large : la prochaine action est la première ligne, puis suit la ligne marquée', () => {
    const onOuvrirMessage = vi.fn()
    monter({ large: true, onOuvrirMessage })
    expect(within(colonne()).getByRole('heading', { name: 'Rappeler Client Un' })).toBeInTheDocument()
    expect(within(colonne()).getByText('Appel de suivi')).toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')[0]).toHaveAttribute('data-marquee', 'oui')

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir 2' }))
    expect(within(colonne()).getByRole('heading', { name: 'Écrire à Client Deux' })).toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')[0]).not.toHaveAttribute('data-marquee')

    fireEvent.click(within(colonne()).getByRole('button', { name: 'WhatsApp' }))
    expect(onOuvrirMessage).toHaveBeenCalledWith(LIGNES[1])
  })

  it('large : le numéro masqué et le « ne plus contacter » ne donnent ni numéro ni envoi', () => {
    monter({
      large: true,
      lignes: [{ ...LIGNES[1], lead_pii_masquee: true, lead_ne_plus_contacter: true }],
    })
    expect(within(colonne()).queryByText('+212 500 000 002')).not.toBeInTheDocument()
    expect(within(colonne()).queryByRole('button', { name: 'WhatsApp' })).not.toBeInTheDocument()
  })

  it('large : la file précède la colonne, qui porte le contrôle et l’équipe', () => {
    monter({ large: true, controle: <p>Contrôle servi</p>, equipe: <p>Équipe servie</p> })
    const racine = document.querySelector('.cs-suivi')
    expect(racine).toHaveAttribute('data-disposition', 'large')
    expect(racine.firstElementChild).toHaveClass('cs-file')
    expect(within(colonne()).getByText('Contrôle servi')).toBeInTheDocument()
    expect(within(colonne()).getByText('Équipe servie')).toBeInTheDocument()
  })

  it('L5S-286 étroite : le contrôle et l’équipe AU-DESSUS de la file, repliés sur leur résumé', () => {
    monter({
      large: false, controle: <p>Contrôle servi</p>, equipe: <p>Équipe servie</p>,
      resumeControle: { etat: 'regler', texte: '3 points à voir' }, resumeEquipe: { etat: null, texte: '3 personnes' },
      tete: <h2>10 relances</h2>, filtres: <p>Pastilles</p>, telephone: true,
    })
    expect(colonne()).toBeNull()
    // Maquette : le titre, Contrôle et Équipe, les pastilles, puis la pièce.
    const [tete, bas, pastilles, piece] = document.querySelector('.cs-suivi').children
    expect(tete).toHaveTextContent(/^10 relances$/)
    expect(pastilles).toHaveTextContent('Pastilles')
    expect(bas).toHaveClass('cs-etages')
    expect(piece).toHaveClass('cs-file')
    expect(document.querySelector('.cs-suivi').children).toHaveLength(4)
    // Le signe du contrôle se lit par sa forme ET ses mots.
    expect(within(bas).getByRole('button', { name: 'Contrôle : 3 points à voir' }).firstChild).toHaveClass('cs-signe--regler')
    expect(within(bas).getByRole('button', { name: 'Équipe : 3 personnes' }).querySelector('.cs-signe')).toBeNull()
    expect(within(bas).getByText('3 points à voir')).toBeVisible()
    expect(within(bas).getByText('3 personnes')).toBeVisible()
    expect(within(bas).getByText('Contrôle servi')).not.toBeVisible()
    expect(within(bas).getByText('Équipe servie')).not.toBeVisible()
    fireEvent.click(within(bas).getByRole('button', { name: /^Contrôle/ }))
    expect(within(bas).getByText('Contrôle servi')).toBeVisible()
    expect(within(bas).getByText('Équipe servie')).not.toBeVisible()
  })

  it('L5S-286 la ligne repliée de l’équipe : les retards servis et leur signe ; rien d’inventé sans eux', () => {
    expect(resumeEquipe([{ retards: 2 }, { retards: 0 }])).toEqual({ etat: 'surveiller', texte: '2 retards, 2 personnes' })
    expect(resumeEquipe([{ retards: 0 }])).toEqual({ etat: 'ok', texte: 'à l’heure, 1 personne' })
    expect(resumeEquipe([{}, {}])).toEqual({ etat: null, texte: '2 personnes' })
    // L5S-173 — relecture ratée : aucun nombre d'avant.
    expect(resumeEquipe([{ retards: 2 }], true)).toEqual({ etat: null, texte: 'pas à jour' })
  })

  it('large : une liste filtrée vide garde la prochaine action de la file entière', () => {
    monter({ large: true, lignes: [], entiere: LIGNES })
    expect(within(colonne()).getByRole('heading', { name: 'Rappeler Client Un' })).toBeInTheDocument()
    expect(within(colonne()).queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('large : une file jamais lue ne dit pas « Rien de prévu »', () => {
    monter({ large: true, lignes: [], illisible: true })
    expect(within(colonne()).queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('large : le numéro se lit à la marocaine, le lien d’appel garde le numéro servi', () => {
    window.matchMedia = matchMediaDorigine
    mockMatchMedia(true)
    render(
      <MemoryRouter>
        <DispositionSuivi file={file} lignes={LIGNES} onOuvrirMessage={vi.fn()} />
      </MemoryRouter>,
    )
    const lien = within(colonne()).getByRole('link', { name: /05 00 00 00 01/ })
    expect(lien.getAttribute('href').replace(/\s|%20/g, '')).toBe('tel:+212500000001')
  })

  it('la file dit en pied ce qu’elle sait', () => {
    monter({ large: false })
    expect(screen.getByText('D’après ce que vous notez : l’ERP ne lit pas WhatsApp.')).toBeInTheDocument()
  })
})

/* L5S-136 — filtres et tranches : 50 lignes à l'ouverture, les comptes restent ceux de la liste entière. */
const BEAUCOUP = [
  ...Array.from({ length: 120 }, (_, i) => ({ id: i + 1, canal: 'appel' })),
  { id: 201, canal: 'email' }, { id: 202, canal: 'whatsapp' }, { id: 203, canal: 'appel', est_tache: true },
  { id: 204, canal: 'appel', exemple: true },
]

function Liste() {
  const { filtre, setFiltre, limite, garde, voirSuite } = useFiltreEtTranche('jour')
  const retenues = BEAUCOUP.filter(garde)
  const montrees = retenues.slice(0, limite)
  return (
    <>
      <FiltresFile lignes={BEAUCOUP} actif={filtre} onChoisir={setFiltre} />
      <ul>{montrees.map((l) => <li key={l.id}>{l.id}</li>)}</ul>
      <SuiteFile reste={retenues.length - montrees.length} onSuite={voirSuite} />
    </>
  )
}

describe('EquipeSuivi', () => {
  const rendreEquipe = (props) => render(<MemoryRouter><EquipeSuivi {...props} /></MemoryRouter>)

  it('par personne, les retards servis ; « à l’heure » à zéro ; rien quand le chiffre n’est pas servi', () => {
    rendreEquipe({
      commerciaux: [
        { id: 1, nom: 'Personne A', retards: 4 }, { id: 2, nom: 'Personne B', retards: 1 },
        { id: 3, nom: 'Personne C', retards: 0 }, { id: 4, nom: 'Personne D' },
      ],
    })
    const [a, b, c, d] = screen.getAllByRole('listitem')
    expect(a).toHaveTextContent('Personne A4 retards')
    expect(b).toHaveTextContent('Personne B1 retard')
    expect(c).toHaveTextContent('Personne Cà l’heure')
    expect(d).not.toHaveTextContent(/retard|heure/)
    expect(screen.getByRole('link', { name: 'Ouvrir le cockpit d’équipe' }))
      .toHaveAttribute('href', '/crm/cockpit-equipe')
  })

  it('dit le segment servi et que les chiffres ne sont pas à jour', () => {
    rendreEquipe({ commerciaux: [{ id: 1, nom: 'Personne A', retards: 2 }], segment: 'Industriel', perime: true })
    expect(screen.getByText('Segment : Industriel · Pas à jour')).toBeInTheDocument()
  })
})

describe('Pièce repliée — un seul titre à l’écran', () => {
  it('étroite : le titre visible est celui de la barre ; celui de la pièce reste son nom accessible', () => {
    monter({ large: false, equipe: <EquipeSuivi commerciaux={[{ id: 1, nom: 'Personne A' }]} /> })
    fireEvent.click(screen.getByRole('button', { name: 'Équipe' }))
    expect(screen.getByRole('heading', { name: 'Équipe' })).toHaveClass('sr-only')
  })

  it('large : la pièce de la colonne garde son titre visible', () => {
    monter({ large: true, equipe: <EquipeSuivi commerciaux={[{ id: 1, nom: 'Personne A' }]} /> })
    expect(screen.getByRole('heading', { name: 'Équipe' })).not.toHaveClass('sr-only')
  })
})

describe('FileSuivi — filtres et tranches', () => {
  const pastilles = () => screen.getByRole('group', { name: 'Filtrer par type' })
  const textes = () => within(pastilles()).getAllByRole('button').map((b) => b.textContent)

  it('50 lignes, puis les suivantes ; les comptes ne bougent pas', () => {
    render(<Liste />)
    const comptes = ['Tout123', 'Appels120', 'Messages1', 'Tâches1', 'E-mails1']
    expect(textes()).toEqual(comptes)
    expect(screen.getAllByRole('listitem')).toHaveLength(50)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 50 suivantes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(100)
    expect(textes()).toEqual(comptes)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 24 suivantes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(124)
    expect(screen.queryByRole('button', { name: /^Voir/ })).not.toBeInTheDocument()
  })

  it('changer de filtre repart de 50 et ne garde que le type demandé', () => {
    render(<Liste />)
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 50 suivantes' }))
    fireEvent.click(within(pastilles()).getByRole('button', { name: /^E-mails/ }))
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['201'])
    fireEvent.click(within(pastilles()).getByRole('button', { name: /^Tout/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(50)
  })
})

describe('Pastille de filtre', () => {
  it('le compte est à côté du mot, le choix est annoncé, le clic remonte', () => {
    const choisir = vi.fn()
    render(<PastilleFiltre actif compte={0} onClick={choisir}>Appels</PastilleFiltre>)
    const bouton = screen.getByRole('button', { name: /Appels/ })
    expect(bouton).toHaveTextContent('Appels0')
    expect(bouton).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(bouton)
    expect(choisir).toHaveBeenCalledTimes(1)
  })

  it('sans compte servi, aucun chiffre ; non choisie par défaut', () => {
    render(<PastilleFiltre>Tout</PastilleFiltre>)
    expect(screen.getByRole('button', { name: 'Tout' })).toHaveAttribute('aria-pressed', 'false')
  })
})

/* L5S-285 — au téléphone la rangée de filtres défile de côté : elle dit, mesure à l'appui, de quel côté il
   reste des pastilles. Rien quand tout tient. */
describe('FiltresFile — l’indice de défilement', () => {
  const rangee = () => screen.getByRole('group', { name: 'Filtrer par type' })
  const mesures = (el, { large, vue, parcouru }) => {
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: large })
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: vue })
    Object.defineProperty(el, 'scrollLeft', { configurable: true, value: parcouru })
    fireEvent.scroll(el)
  }

  it('L5S-285 la rangée qui dépasse le dit du bon côté ; celle qui tient ne dit rien', () => {
    render(<FiltresFile lignes={LIGNES} actif="tout" onChoisir={() => {}} />)
    const el = rangee()
    mesures(el, { large: 480, vue: 340, parcouru: 0 })
    expect(el).toHaveAttribute('data-suite', 'oui')
    expect(el).not.toHaveAttribute('data-avant')
    mesures(el, { large: 480, vue: 340, parcouru: 70 })
    expect(el).toHaveAttribute('data-suite', 'oui')
    expect(el).toHaveAttribute('data-avant', 'oui')
    mesures(el, { large: 480, vue: 340, parcouru: 140 })
    expect(el).not.toHaveAttribute('data-suite')
    expect(el).toHaveAttribute('data-avant', 'oui')
    mesures(el, { large: 340, vue: 340, parcouru: 0 })
    expect(el).not.toHaveAttribute('data-suite')
    expect(el).not.toHaveAttribute('data-avant')
  })
})

describe('FiltresFile — L5S-135 la pastille choisie', () => {
  it('L5S-135 hors du bord, la rangée glisse juste ce qu’il faut pour la montrer entière', () => {
    const boites = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function boite() {
      if (this.getAttribute('role') === 'group') return { left: 0, right: 340 }
      return /^E-mails/.test(this.textContent) ? { left: 300, right: 410 } : { left: 0, right: 60 }
    })
    const { rerender } = render(<FiltresFile lignes={LIGNES} actif="tout" onChoisir={() => {}} />)
    const rangee = screen.getByRole('group', { name: 'Filtrer par type' })
    rangee.scrollBy = vi.fn()
    rerender(<FiltresFile lignes={LIGNES} actif="emails" onChoisir={() => {}} />)
    expect(screen.getByRole('button', { name: /^E-mails/ })).toHaveAttribute('aria-pressed', 'true')
    expect(rangee.scrollBy.mock.calls).toEqual([[{ left: 70 }]])
    boites.mockRestore()
  })
})

// L5S-134 — la bascule à 1280 px se joue écran ouvert : la largeur change, les écouteurs sont prévenus.
function fenetreQuiChange(largeur) {
  const ecouteurs = new Set()
  let px = largeur
  window.matchMedia = (query) => ({
    media: query,
    get matches() { return query === '(min-width: 1280px)' && px >= 1280 },
    addEventListener: (_, f) => { if (query === '(min-width: 1280px)') ecouteurs.add(f) },
    removeEventListener: (_, f) => { ecouteurs.delete(f) },
    addListener: () => {}, removeListener: () => {},
  })
  return (suivante) => act(() => { px = suivante; ecouteurs.forEach((f) => f({ matches: px >= 1280 })) })
}

describe('DispositionSuivi — L5S-134 de 1279 à 1280 px', () => {
  it('L5S-134 passer de 1279 à 1280 px (et retour) garde la ligne marquée et la saisie', () => {
    const redimensionner = fenetreQuiChange(1279)
    const etapes = LIGNES.map((l) => ({ ...l, lead: 100 + l.id, cadence: 'contact' }))
    const gestes = { onFait: vi.fn(), onSauter: vi.fn(), onReporter: vi.fn(), onOuvrirMessage: vi.fn() }
    render(
      <MemoryRouter>
        <DispositionSuivi
          lignes={etapes} onOuvrirMessage={vi.fn()}
          file={<ul>{etapes.map((e) => <LigneSuivi key={e.id} etape={e} {...gestes} />)}</ul>}
        />
      </MemoryRouter>,
    )
    const disposition = () => document.querySelector('.cs-suivi').dataset.disposition
    const marquee = () => [...document.querySelectorAll('[aria-current="true"]')].map((l) => l.dataset.ligne)
    fireEvent.click(screen.getByRole('button', { name: 'Plus de gestes pour Client Deux' }))
    fireEvent.click(screen.getByRole('button', { name: 'Noter (une note libre)' }))
    const saisie = document.querySelector('[data-ligne="2"] textarea')
    fireEvent.change(saisie, { target: { value: 'Rappeler après la facture' } })
    expect(disposition()).toBe('etroite')
    expect(marquee()).toEqual(['2'])

    redimensionner(1280)
    expect(disposition()).toBe('large')
    expect(marquee()).toEqual(['2'])
    expect(document.querySelector('[data-ligne="2"] textarea')).toHaveValue('Rappeler après la facture')
    expect(within(colonne()).getByRole('heading', { name: 'Écrire à Client Deux' })).toBeInTheDocument()

    redimensionner(1279)
    expect(disposition()).toBe('etroite')
    expect(marquee()).toEqual(['2'])
    expect(document.querySelector('[data-ligne="2"] textarea')).toHaveValue('Rappeler après la facture')
  })
})

/* L5S-161/162/163/165/166 — la pièce Contrôle ouverte en page entière (`pleine`). Charge utile : les exemples
   committés de `controle_suivi.json`, noms remplacés par des noms neutres. */
describe('La pièce Contrôle en page entière', () => {
  const BASE = exempleContrat('crm', 'controle_suivi')
  const ALERTE = exempleContrat('crm', 'controle_suivi', 'exemple_alerte')
  const LISTE = exempleContrat('crm', 'controle_suivi', 'exemple_liste')
  const SANS = { ...ALERTE.exceptions.sans_prochaine_etape.lignes[0], lead: 71, lead_nom: 'Compte A' }
  const FROID = { ...BASE.exceptions.mises_au_froid.lignes[0], lead: 72, lead_nom: 'Compte B' }
  const ETAPE = { ...BASE.exceptions.en_retard.lignes[0], lead: 73, lead_nom: 'Compte C' }
  const DONNEES = {
    ...BASE,
    exceptions: {
      ...BASE.exceptions,
      sans_prochaine_etape: { total: 1, sans_responsable: 0, lignes: [SANS] },
      mises_au_froid: { total: 1, lignes: [FROID] },
    },
  }

  let servi
  /** `n` lignes d'étape distinctes, à la forme de la liste du contrat. */
  const lignes = (n, debut = 0) => Array.from({ length: n }, (_, i) => ({
    ...LISTE.lignes[0], etape: 9000 + debut + i, lead: 900 + debut + i, lead_nom: `Compte ${debut + i}`,
  }))

  let signaux
  beforeEach(() => {
    signaux = vi.spyOn(suiviApi, 'signaux').mockResolvedValue({ data: { count: 0, results: [] } })
    servi = DONNEES
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { results: [] } })
    crmApi.getControleSuivi.mockImplementation(({ liste, page, owner }) => {
      if (!liste) return Promise.resolve({ data: servi })
      const total = liste === 'en_retard' ? (owner ? 1 : 2) : servi.verdict.comptes[liste]
      const toutes = liste === 'en_retard' ? [ETAPE, ...lignes(1)].slice(0, total) : lignes(total)
      return Promise.resolve({ data: { ...servi, liste: { ...LISTE, cle: liste, page, total, lignes: toutes.slice((page - 1) * 50, page * 50) } } })
    })
  })
  afterEach(() => { signaux.mockRestore(); vi.clearAllMocks(); window.localStorage.clear() })

  async function monterPage() {
    render(<MemoryRouter><ControleSuiviPanel pleine /></MemoryRouter>)
    return screen.findByTestId('controle-page')
  }
  const bouton = (zone, name) => within(zone).getByRole('button', { name })
  const listesLues = () => crmApi.getControleSuivi.mock.calls.map(([p]) => p).filter((p) => p.liste)

  const DEMANDE = { id: 8, lead: 71, type: 'decision', texte: 'Remise ?', auteur: 1, auteur_nom: 'Compte Auteur', statut: 'ouvert', created_at: `${decalerJour(aujourdhuiCasa(), -3)}T12:00:00Z` }
  const decisions = async () => (await monterPage()) && screen.getByTestId('controle-decisions')

  it('L5S-188 aucune demande : « Aucune décision attendue »', async () => {
    const zone = await decisions()
    expect(await within(zone).findByText('Aucune décision attendue')).toBeInTheDocument()
    expect(signaux.mock.calls[0][0]).toEqual({ statut: 'ouvert', type: 'decision' })
  })

  it('L5S-188 fiche, texte, auteur, âge ; « Répondre » envoie la réponse et la demande part', async () => {
    signaux.mockResolvedValue({ data: { count: 1, results: [DEMANDE] } })
    const traiter = vi.spyOn(suiviApi, 'traiterSignal').mockResolvedValue({ data: {} })
    const zone = await decisions()
    const ligne = await within(zone).findByTestId('decision-8')
    for (const mot of ['Fiche n° 71', 'Remise ?', 'Compte Auteur, il y a 3 jours']) expect(ligne).toHaveTextContent(mot)
    await userEvent.click(bouton(ligne, 'Répondre'))
    await userEvent.click(bouton(ligne, 'Enregistrer la réponse'))
    expect(within(ligne).getByRole('alert')).toHaveTextContent('Écrivez la réponse')
    expect(traiter).not.toHaveBeenCalled()
    await userEvent.type(within(ligne).getByRole('textbox'), ' Non. ')
    await userEvent.click(bouton(ligne, 'Enregistrer la réponse'))
    expect(traiter.mock.calls).toEqual([[8, 'Non.']])
    expect(await within(zone).findByText('Aucune décision attendue')).toBeInTheDocument()
    traiter.mockRestore()
  })

  it('L5S-091 la demande qui retient la relance le dit ; clé absente : rien', async () => {
    signaux.mockResolvedValue({ data: { count: 2, results: [{ ...DEMANDE, relance_attend: true }, { ...DEMANDE, id: 9 }] } })
    const zone = await decisions()
    expect(await within(zone).findByTestId('decision-8')).toHaveTextContent('il y a 3 jours, la relance attend')
    expect(within(zone).getByTestId('decision-9')).not.toHaveTextContent('la relance attend')
  })

  it('L5S-188 seul le responsable répond : le 403 servi se lit sous le champ ; ancien serveur : pas de bloc', async () => {
    signaux.mockResolvedValue({ data: { count: 1, results: [DEMANDE] } })
    const phrase = 'Seul le responsable de l’auteur répond.'
    const traiter = vi.spyOn(suiviApi, 'traiterSignal').mockRejectedValue({ response: { status: 403, data: { erreurs: { reponse: phrase } } } })
    const ligne = await within(await decisions()).findByTestId('decision-8')
    await userEvent.click(bouton(ligne, 'Répondre'))
    await userEvent.type(within(ligne).getByRole('textbox'), 'Non.')
    await userEvent.click(bouton(ligne, 'Enregistrer la réponse'))
    expect(await within(ligne).findByRole('alert')).toHaveTextContent(phrase)
    traiter.mockRestore()
    cleanup()
    signaux.mockRejectedValue({ response: { status: 404 } })
    await monterPage()
    await waitFor(() => expect(screen.queryByTestId('controle-decisions')).not.toBeInTheDocument())
  })

  it('L5S-188 panne : le message et « Réessayer », jamais « aucune décision »', async () => {
    signaux.mockRejectedValueOnce(new Error('panne'))
    const zone = await decisions()
    expect(await within(zone).findByRole('alert')).toHaveTextContent('n’est pas arrivée')
    expect(within(zone).queryByText('Aucune décision attendue')).not.toBeInTheDocument()
    await userEvent.click(bouton(zone, 'Réessayer'))
    expect(await within(zone).findByText('Aucune décision attendue')).toBeInTheDocument()
  })

  it('L5S-160 la ligne repliée : le signe du niveau et les points à voir ; une panne n’est jamais « rien à signaler »', async () => {
    const { en_retard: retard, sans_prochaine_etape: sansSuite } = DONNEES.exceptions
    const vide = { total: 0, lignes: [] }
    const calme = { ...DONNEES.exceptions, en_retard: vide, sans_prochaine_etape: vide }
    const reponse = (niveau, exceptions = DONNEES.exceptions) => ({ data: { ...DONNEES, verdict: { ...DONNEES.verdict, niveau }, exceptions } })
    const dire = async (servie) => {
      cleanup()
      const onResume = vi.fn()
      if (servie) crmApi.getControleSuivi.mockResolvedValue(servie)
      else crmApi.getControleSuivi.mockRejectedValue(new Error('panne'))
      render(<MemoryRouter><ControleSuiviPanel onResume={onResume} /></MemoryRouter>)
      await waitFor(() => expect(onResume.mock.lastCall?.[0]).toBeTruthy())
      return onResume.mock.lastCall[0]
    }
    const n = retard.total + sansSuite.total
    expect(await dire(reponse('alerte'))).toEqual({ etat: 'regler', texte: `${n} ${n > 1 ? 'points' : 'point'} à voir` })
    expect(await dire(reponse('ok', calme))).toEqual({ etat: 'ok', texte: 'rien à signaler' })
    expect(await dire(reponse('attention', calme))).toEqual({ etat: 'surveiller', texte: 'à surveiller' })
    expect(await dire(null)).toEqual({ etat: null, texte: 'indisponible, réessayer' })
  })

  describe('Contrôle ouvert par-dessus la file', () => {
    const monterPiece = async (props) => {
      render(<MemoryRouter><RailCompte /><ControleSuiviPanel {...props} /></MemoryRouter>)
      await screen.findByTestId('controle-chiffre-retard')
    }
    const RailCompte = () => <output data-testid="compte-rail">{usePointsControle() ?? ''}</output>
    const points = (d) => d.exceptions.en_retard.total + d.exceptions.sans_prochaine_etape.total

    it('L5S-161 « Ouvrir » pose le même contenu que la page entière, qui garde son adresse ; Échap rend la pièce', async () => {
      const user = userEvent.setup()
      await monterPiece()
      expect(screen.queryByTestId('controle-page')).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Ouvrir le contrôle' }))
      const panneau = await screen.findByRole('dialog', { name: 'Contrôle du suivi' })
      expect(await within(panneau).findByTestId('controle-nuit')).toBeInTheDocument()
      expect(within(panneau).getByRole('link', { name: 'Page entière' })).toHaveAttribute('href', '/crm/cockpit?vue=controle')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: 'Ouvrir le contrôle' })).toHaveFocus()
    })

    it('L5S-161 la ligne marquée et le défilement de la file sont les mêmes après fermeture', async () => {
      mockMatchMedia(true)
      const user = userEvent.setup()
      const rien = vi.fn()
      render(
        <MemoryRouter>
          <div data-testid="defile" style={{ overflow: 'auto' }}>
            <DispositionSuivi
              lignes={LIGNES} onOuvrirMessage={rien} controle={<ControleSuiviPanel />}
              file={<ul>{LIGNES.map((e) => <LigneSuivi key={e.id} etape={e} onFait={rien} onSauter={rien} onReporter={rien} onOuvrirMessage={rien} />)}</ul>}
            />
          </div>
        </MemoryRouter>,
      )
      await screen.findByTestId('controle-chiffre-retard')
      fireEvent.focus(document.querySelector('[data-ligne="2"] button'))
      const marquee = () => document.querySelector('[data-ligne][aria-current="true"]')
      await waitFor(() => expect(marquee()?.dataset.ligne).toBe('2'))
      const [ligne, zone] = [marquee(), screen.getByTestId('defile')]
      zone.scrollTop = 260
      await user.click(screen.getByRole('button', { name: 'Ouvrir le contrôle' }))
      await screen.findByTestId('controle-page')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(marquee()).toBe(ligne)
      expect(screen.getByTestId('defile')).toBe(zone)
      expect(zone.scrollTop).toBe(260)
    })

    it('L5S-161 la page dessous n’est relue qu’à la fermeture, et seulement si un geste a écrit', async () => {
      const user = userEvent.setup()
      const onEcrit = vi.fn()
      crmApi.recontacterLead.mockResolvedValue({ data: {} })
      await monterPiece({ onEcrit })
      await user.click(screen.getByRole('button', { name: 'Ouvrir le contrôle' }))
      await screen.findByTestId('controle-page')
      await user.keyboard('{Escape}')
      expect(onEcrit).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'Ouvrir le contrôle' }))
      await user.click(bouton(await screen.findByTestId('controle-froid'), /^Reprendre/))
      await waitFor(() => expect(crmApi.recontacterLead).toHaveBeenCalledTimes(1))
      expect(onEcrit).not.toHaveBeenCalled()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(onEcrit).toHaveBeenCalledTimes(1))
    })

    it('L5S-160 le compte du rail = la somme des deux nombres de la pièce = le titre du contrôle ouvert', async () => {
      const user = userEvent.setup()
      await monterPiece()
      const attendu = points(DONNEES)
      expect(attendu).toBeGreaterThan(1)
      expect(screen.getByTestId('compte-rail')).toHaveTextContent(new RegExp(`^${attendu}$`))
      await user.click(screen.getByRole('button', { name: 'Ouvrir le contrôle' }))
      expect(await screen.findByRole('heading', { name: `${attendu} points à voir` })).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByTestId('compte-rail')).toHaveTextContent(new RegExp(`^${attendu}$`))
    })

    it('L5S-160 une relecture en panne retire le compte : jamais un nombre périmé', async () => {
      const { rerender } = render(<MemoryRouter><RailCompte /><ControleSuiviPanel rafraichir={0} /></MemoryRouter>)
      await waitFor(() => expect(screen.getByTestId('compte-rail')).not.toBeEmptyDOMElement())
      crmApi.getControleSuivi.mockRejectedValue(new Error('panne'))
      rerender(<MemoryRouter><RailCompte /><ControleSuiviPanel rafraichir={1} /></MemoryRouter>)
      await waitFor(() => expect(screen.getByTestId('compte-rail')).toBeEmptyDOMElement())
    })
  })

  describe('Contrôle en page entière : les nombres', () => {
    it('D-SUIVI-24 le bloc des retards dit sa part de rappels posés à la main, quand le serveur la sert', async () => {
      const enRetard = DONNEES.exceptions.en_retard
      servi = { ...DONNEES, exceptions: { ...DONNEES.exceptions, en_retard: { ...enRetard, rappels_manuels: 116 } } }
      await monterPage()
      expect(screen.getByTestId('controle-nuit-manuels').textContent)
        .toBe('dont 116 rappels posés à la main, sans ligne d’étape dans la file')
    })

    it.each([
      ['servie', 'En retard : échéance passée, étape encore à faire.'],
      ['nulle', null],
    ])('R3 la règle du retard %s : écrite dans le bloc des retards, ou rien', async (_cas, regle) => {
      const enRetard = DONNEES.exceptions.en_retard
      servi = { ...DONNEES, exceptions: { ...DONNEES.exceptions, en_retard: { ...enRetard, regle } } }
      await monterPage()
      const bloc = screen.getByTestId('controle-nuit')
      if (regle) expect(bloc).toHaveTextContent(regle)
      else expect(bloc).not.toHaveTextContent(enRetard.regle)
    })

    it('D-SUIVI-24 part nulle ou non servie : aucune phrase', async () => {
      await monterPage()
      expect(screen.queryByTestId('controle-nuit-manuels')).toBeNull()
    })

    it('« points à voir » = retards + fiches sans suite, les deux nombres de la page', async () => {
      await monterPage()
      expect(screen.getByRole('heading', { name: '3 points à voir' })).toBeInTheDocument()
      expect(screen.getByTestId('controle-nuit')).toHaveTextContent('2')
      expect(screen.getByTestId('controle-carte-sans-suite')).toHaveTextContent('1 fiche')
    })

    it('une barre par personne, dans l’ordre servi, longue de son nombre sur le plus grand ; zéro ne s’ouvre pas', async () => {
      await monterPage()
      const part = (id) => screen.getByTestId(`controle-barre-${id}`).querySelector('i').style.getPropertyValue('--part')
      expect([...screen.getByTestId('controle-nuit').querySelectorAll('li')].map((li) => li.dataset.testid))
        .toEqual(DONNEES.commerciaux.map((c) => `controle-barre-${c.id}`))
      expect(part(7)).toBe('1')
      expect(part(3)).toBe('0')
      expect(within(screen.getByTestId('controle-barre-3')).queryByRole('button')).toBeNull()
    })

    it('L5S-161 neuf retards : neuf fois 1 ; trois : un tiers ; zéro : piste vide, sans bouton', async () => {
      const gens = [{ id: 7, nom: 'Une' }, { id: 3, nom: 'Deux' }, { id: 5, nom: 'Trois' }]
      const nombres = { 7: 9, 3: 3, 5: 0 }
      servi = {
        ...DONNEES, commerciaux: gens,
        par_commercial: gens.map((g) => ({ ...DONNEES.par_commercial[0], id: g.id, nom: g.nom, en_retard_actuel: nombres[g.id] })),
      }
      await monterPage()
      const part = (id) => Number(screen.getByTestId(`controle-barre-${id}`).querySelector('i').style.getPropertyValue('--part'))
      expect(part(7)).toBe(1)
      expect(part(3)).toBeCloseTo(3 / 9, 10)
      expect(part(5)).toBe(0)
      expect(within(screen.getByTestId('controle-barre-7')).getByRole('button')).toBeInTheDocument()
      expect(within(screen.getByTestId('controle-barre-5')).queryByRole('button')).toBeNull()
    })

    it('une barre ouvre les retards de cette personne seulement', async () => {
      await monterPage()
      fireEvent.click(within(screen.getByTestId('controle-barre-7')).getByRole('button'))
      const zone = await screen.findByTestId('controle-retards-ouverts')
      await within(zone).findByText('Compte C')
      expect(within(zone).getAllByTestId('controle-exception-ligne')).toHaveLength(1)
      expect(listesLues()).toEqual([{ jours: 14, liste: 'en_retard', page: 1, owner: 7 }])
    })

    it('les six sorts font le total annoncé, et chacun ouvre autant de lignes que son nombre', async () => {
      await monterPage()
      const sorts = ['faites', 'tentees_sans_joindre', 'reportees', 'sautees', 'retirees', 'ouvertes']
      const comptes = DONNEES.verdict.comptes
      expect(screen.getByTestId('controle-sorts')).toHaveTextContent(`${comptes.total} étapes`)
      let somme = 0
      for (const cle of sorts) {
        const rang = screen.getByTestId(`controle-sort-${cle}`)
        const b = within(rang).getByRole('button')
        somme += Number(b.textContent)
        fireEvent.click(b)
        await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(comptes[cle]))
      }
      expect(somme).toBe(comptes.total)
    })

    it('au-delà d’une page, « Voir la suite » lit la suivante et garde les lignes lues', async () => {
      servi = { ...DONNEES, verdict: { ...DONNEES.verdict, comptes: { ...DONNEES.verdict.comptes, faites: 60, total: 79 } } }
      await monterPage()
      const rang = screen.getByTestId('controle-sort-faites')
      fireEvent.click(within(rang).getByRole('button'))
      fireEvent.click(await within(rang).findByRole('button', { name: 'Voir la suite (encore 10 lignes)' }))
      await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(60))
    })

    it('une liste qui n’arrive pas le dit et se relance, sans toucher aux nombres', async () => {
      await monterPage()
      crmApi.getControleSuivi.mockRejectedValueOnce(new Error('réseau'))
      const rang = screen.getByTestId('controle-sort-faites')
      fireEvent.click(within(rang).getByRole('button'))
      await within(rang).findByText('La liste n’est pas arrivée.')
      fireEvent.click(bouton(rang, 'Réessayer'))
      await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(31))
    })

    it('une panne est écrite, jamais « Rien à signaler »', async () => {
      crmApi.getControleSuivi.mockRejectedValue(new Error('réseau'))
      render(<MemoryRouter><ControleSuiviPanel pleine /></MemoryRouter>)
      await screen.findByTestId('controle-panne')
      expect(screen.queryByText('Rien à signaler')).toBeNull()
    })
  })

  describe('Contrôle en page entière : les gestes des lignes', () => {
    it('chaque ligne de chaque liste montrée porte au moins un geste, sauf celles à lire seulement (D-SUIVI-29)', async () => {
      const page = await monterPage()
      const aLire = screen.getByTestId('controle-avant-regle')
      const rangs = within(page).getAllByTestId('controle-exception-ligne').filter((r) => !aLire.contains(r))
      expect(rangs.length).toBeGreaterThan(3)
      for (const r of rangs) expect(within(r).getAllByRole('button').length).toBeGreaterThan(0)
    })

    it('D-SUIVI-29 « Rangées avant la règle » : à part, son total, sa liste entière, aucun geste ni raison inventée', async () => {
      const LIGNE = BASE.exceptions.froid_avant_regle.lignes[0]
      const fiches = Array.from({ length: 12 }, (_, i) => ({ ...LIGNE, lead: 800 + i, lead_nom: `Ancienne ${i}`, date: i === 1 ? null : '2026-09-03' }))
      const total = { ...DONNEES, exceptions: { ...DONNEES.exceptions, froid_avant_regle: { total: 12, lignes: fiches.slice(0, 10) } } }
      crmApi.getControleSuivi.mockImplementation(({ liste }) => Promise.resolve({
        data: liste ? { ...total, liste: { cle: liste, page: 1, par_page: 50, total: 12, lignes: fiches } } : total,
      }))
      await monterPage()
      const zone = screen.getByTestId('controle-avant-regle')
      expect(zone).toHaveTextContent('Rangées avant la règle12 fiches')
      const rangs = within(zone).getAllByTestId('controle-exception-ligne')
      expect(rangs).toHaveLength(10)
      expect(rangs[0]).toHaveTextContent(`Ancienne 0au Froid depuis le 03/09 · Responsable : ${LIGNE.owner_nom}`)
      expect(rangs[1]).toHaveTextContent('date du passage au Froid inconnue')
      for (const r of rangs) {
        expect(within(r).queryByRole('button')).toBeNull()
        expect(r).not.toHaveTextContent(/raison/i)
      }
      // Ni un point à voir, ni une fiche sans suite.
      expect(screen.getByTestId('controle-carte-sans-suite')).toHaveTextContent('1 fiche')
      fireEvent.click(bouton(zone, 'Voir la suite (encore 2 lignes)'))
      await waitFor(() => expect(within(zone).getAllByTestId('controle-exception-ligne')).toHaveLength(12))
      expect(listesLues()).toEqual([expect.objectContaining({ liste: 'froid_avant_regle', page: 1 })])
    })

    it('D-SUIVI-29 sans fiche rangée avant la règle : pas de ligne', async () => {
      servi = { ...DONNEES, exceptions: { ...DONNEES.exceptions, froid_avant_regle: { total: 0, lignes: [] } } }
      await monterPage()
      expect(screen.queryByTestId('controle-avant-regle')).toBeNull()
    })

    it('« Reprendre » envoie le canal `reprise` et la ligne part sans attendre la relecture', async () => {
      crmApi.recontacterLead.mockResolvedValue({ data: exempleContrat('crm', 'lead_recontact', 'exemple_reprise') })
      await monterPage()
      const zone = screen.getByTestId('controle-froid')
      crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
      fireEvent.click(bouton(zone, 'Reprendre'))
      await waitFor(() => expect(within(zone).queryByText('Compte B')).toBeNull())
      expect(crmApi.recontacterLead.mock.calls[0].slice(0, 2)).toEqual([72, { canal: 'reprise' }])
      expect(screen.getByTestId('controle-liste-mises_au_froid')).toHaveFocus()
    })

    it('L5S-089 « Annuler le passage au Froid » : la fiche quitte la liste et l’état retrouvé est dit', async () => {
      const annuler = vi.spyOn(suiviApi, 'annulerPassageAuFroid').mockResolvedValue({ data: { lead: 72, stage: 'QUOTE_SENT' } })
      await monterPage()
      const zone = screen.getByTestId('controle-froid')
      crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
      fireEvent.click(bouton(zone, 'Annuler le passage au Froid'))
      await waitFor(() => expect(within(zone).queryByText('Compte B')).toBeNull())
      expect(annuler).toHaveBeenCalledWith(72)
      expect(toastSuccess).toHaveBeenLastCalledWith(expect.stringContaining(`revient à « ${STAGE_LABELS.QUOTE_SENT} »`))
      annuler.mockRestore()
    })

    it.each([
      [403, 'Seul l’auteur du geste ou son responsable peut l’annuler.'],
      [409, 'Ce passage date de plus de 24 h.'],
    ])('L5S-089 refus %i : la phrase servie se lit sous le bouton et la fiche reste', async (status, phrase) => {
      const annuler = vi.spyOn(suiviApi, 'annulerPassageAuFroid')
        .mockRejectedValue({ response: { status, data: { erreurs: { lead: phrase } } } })
      await monterPage()
      const zone = screen.getByTestId('controle-froid')
      fireEvent.click(bouton(zone, 'Annuler le passage au Froid'))
      expect(await within(zone).findByRole('alert')).toHaveTextContent(phrase)
      expect(within(zone).getByText('Compte B')).toBeInTheDocument()
      annuler.mockRestore()
    })

    it('« Classer » demande sa raison, met au Froid et retire la fiche de « Sans suite »', async () => {
      crmApi.updateLead.mockResolvedValue({ data: {} })
      await monterPage()
      const zone = screen.getByTestId('controle-sans-suite')
      fireEvent.click(bouton(zone, 'Classer'))
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      fireEvent.click(bouton(zone, 'Trop cher pour lui'))
      await waitFor(() => expect(within(zone).queryByText('Compte A')).toBeNull())
      expect(crmApi.updateLead).toHaveBeenCalledWith(71, { stage: 'COLD', parc_raison: 'trop_cher' })
    })

    it('L5S-165 « Confier » depuis « Sans suite » : rien ne part sans personne choisie, puis la fiche passe au collègue', async () => {
      crmApi.getAssignableUsers.mockResolvedValue({ data: [{ id: 12, nom: 'Collègue Un' }, { id: 13, nom: 'Collègue Deux' }] })
      crmApi.updateLead
        .mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Seul le responsable réaffecte une fiche.' } } })
        .mockResolvedValueOnce({ data: {} })
      await monterPage()
      const zone = screen.getByTestId('controle-sans-suite')
      fireEvent.click(bouton(zone, 'Confier'))
      const envoyer = within(zone).getByRole('button', { name: 'Confier la fiche' })
      await within(zone).findByRole('option', { name: 'Collègue Deux' })
      const champ = within(zone).getByLabelText('À qui confier cette fiche ?')
      // Personne choisie : ce qui manque est écrit sous le champ, rien n'est envoyé.
      fireEvent.click(envoyer)
      const manque = within(zone).getByRole('alert')
      expect(manque).toHaveTextContent('Choisissez à qui confier la fiche.')
      expect(champ).toHaveAttribute('aria-describedby', manque.id)
      expect(champ).toHaveFocus()
      expect(crmApi.updateLead).not.toHaveBeenCalled()
      fireEvent.change(champ, { target: { value: '13' } })
      fireEvent.click(envoyer)
      // Le refus du serveur se lit sous son champ, et la fiche reste.
      const refus = await within(zone).findByRole('alert')
      expect(refus).toHaveTextContent('Seul le responsable réaffecte une fiche.')
      expect(champ).toHaveAttribute('aria-describedby', refus.id)
      expect(within(zone).getByText('Compte A')).toBeInTheDocument()
      fireEvent.change(champ, { target: { value: '13' } })
      fireEvent.click(within(zone).getByRole('button', { name: 'Confier la fiche' }))
      await waitFor(() => expect(crmApi.updateLead).toHaveBeenLastCalledWith(71, { owner: 13 }))
      // Confiée, elle n'a toujours pas de suite : elle reste dans « Sans suite », le panneau se referme.
      await waitFor(() => expect(within(zone).queryByTestId('panneau-confier')).toBeNull())
      expect(within(zone).getByText('Compte A')).toBeInTheDocument()
    })

    // L5S-163 — chaque liste, chaque geste qu'elle offre : joué jusqu'à l'appel qui part au serveur.
    const LIGNE_163 = { lead: 71, lead_nom: 'Compte A', etape: 901, lead_stage: 'CONTACTED', canal: 'appel' }
    const JOUER = {
      Classer: (u) => { fireEvent.click(u.getByRole('button', { name: 'Trop cher pour lui' })); return [crmApi.updateLead, [71, { stage: 'COLD', parc_raison: 'trop_cher' }]] },
      Confier: async (u) => {
        await u.findByRole('option', { name: 'Collègue Un' })
        fireEvent.change(u.getByLabelText('À qui confier cette fiche ?'), { target: { value: '12' } })
        fireEvent.click(u.getByRole('button', { name: 'Confier la fiche' }))
        return [crmApi.updateLead, [71, { owner: 12 }]]
      },
      Noter: (u) => {
        fireEvent.change(u.getByLabelText('Note pour la fiche'), { target: { value: 'Rappelle lundi' } })
        fireEvent.click(u.getByRole('button', { name: 'Écrire la note' }))
        return [crmApi.noterLead, [71, 'Rappelle lundi']]
      },
      Reporter: (u) => { fireEvent.click(within(u.getByRole('group', { name: 'Jour' })).getAllByRole('button')[0]); return [crmApi.reporterRelanceEtape, [901, expect.objectContaining({ rappel_le: expect.any(String) })]] },
      'Poser une suite': (u, poser) => { fireEvent.click(within(u.getByRole('group', { name: 'Jour' })).getAllByRole('button')[0]); return [poser, [71, expect.objectContaining({ type: 'appel' })]] },
      Reprendre: () => [crmApi.recontacterLead, [71, { canal: 'reprise' }, expect.anything()]],
      'Annuler le passage au Froid': (u, poser, annuler) => [annuler, [71]],
    }
    const OUVERTE_163 = ['Reporter', 'Classer', 'Confier']
    const CLOSE_163 = ['Confier', 'Noter']
    it.each([
      ['sans_prochaine_etape', ['Poser une suite', 'Classer', 'Confier']],
      ['mises_au_froid', ['Reprendre', 'Annuler le passage au Froid', 'Noter']],
      ['standby_echus', ['Classer', 'Confier', 'Noter']],
      ['premier_contact_hors_delai', ['Classer', 'Confier', 'Noter']],
      ...['en_retard', 'taches_en_attente', 'reports', 'ouvertes'].map((cle) => [cle, OUVERTE_163]),
      ...['faites', 'tentees_sans_joindre', 'reportees', 'sautees', 'retirees'].map((cle) => [cle, CLOSE_163]),
    ])('L5S-163 « %s » : chacun de ses gestes part au serveur', async (cle, gestes) => {
      crmApi.getAssignableUsers.mockResolvedValue({ data: [{ id: 12, nom: 'Collègue Un' }] })
      const poser = vi.spyOn(suiviApi, 'poserSuite').mockResolvedValue({ data: { libelle: 'Appeler le client', due_at: '2099-01-06T09:30:00Z' } })
      const annuler = vi.spyOn(suiviApi, 'annulerPassageAuFroid').mockResolvedValue({ data: { lead: 71, stage: 'CONTACTED' } })
      crmApi.updateLead.mockResolvedValue({ data: {} })
      crmApi.noterLead.mockResolvedValue({ data: {} })
      crmApi.recontacterLead.mockResolvedValue({ data: {} })
      crmApi.reporterRelanceEtape.mockResolvedValue({ data: { due_at: '2099-01-06T09:30:00Z' } })
      const plage = { debut: '09:00', fin: '18:00', pause: null }
      const jours = [{ date: decalerJour(aujourdhuiCasa(), 1), appel: plage, message: plage }]
      const rang = () => within(screen.getByRole('group', { name: 'Gestes : Compte A' }))
      for (const [i, geste] of gestes.entries()) {
        const { unmount, container } = render(<MemoryRouter><GestesControle cle={cle} ligne={LIGNE_163} joursOuvres={jours} onSortie={() => {}} onEcrit={() => {}} /></MemoryRouter>)
        if (i === 0) expect(rang().getAllByRole('button').map((b) => b.textContent)).toEqual(gestes)
        fireEvent.click(rang().getByRole('button', { name: geste }))
        const [appel, avec] = await JOUER[geste](within(container), poser, annuler)
        await waitFor(() => expect(appel).toHaveBeenLastCalledWith(...avec))
        unmount()
      }
      poser.mockRestore()
      annuler.mockRestore()
    })

    it('L5S-164 chaque nombre porte sa période d’avant, quand le serveur la sert', async () => {
      const comptes = { total: 46, faites: 27, tentees_sans_joindre: 9, reportees: 3, sautees: 2, retirees: 4, ouvertes: 1 }
      servi = { ...DONNEES, periode_precedente: { du: '2026-09-03', au: '2026-09-16', comptes, mises_au_froid: 5 } }
      await monterPage()
      expect(screen.getByTestId('controle-sorts')).toHaveTextContent('Période d’avant : 46 étapes.')
      for (const cle of Object.keys(comptes).filter((c) => c !== 'total')) {
        expect(screen.getByTestId(`controle-sort-${cle}`)).toHaveTextContent(`période d’avant : ${comptes[cle]}`)
      }
      expect(screen.getByTestId('controle-carte-froid')).toHaveTextContent('Les 7 jours d’avant : 5.')
    })

    it('L5S-161 quatre cartes en tête : les retards, puis trois nombres servis', async () => {
      const servie = DONNEES.exceptions.taches_en_attente
      const avec = (bloc) => ({ ...DONNEES, exceptions: { ...DONNEES.exceptions, taches_en_attente: bloc } })
      servi = avec({ ...servie, total: 5, decisions_attendues: 4 })
      await monterPage()
      const noms = [...screen.getByTestId('controle-nuit').parentElement.children].slice(1).map((c) => c.firstChild.textContent)
      expect(noms).toEqual(['Sans suite', 'Décisions attendues', 'Passées au Froid'])
      expect(screen.getByTestId('controle-carte-decisions')).toHaveTextContent('Décisions attendues4 demandesDepuis 2 jours ouvrés ou plus. Le bon nombre est 0.')
      expect(screen.getByTestId('controle-bloc-taches_en_attente')).toHaveTextContent('dont 4 décisions attendues')
      // Un « dont » : le titre de la page reste retards + fiches sans suite.
      expect(screen.getByRole('heading', { level: 2, name: /point|Rien à signaler/ })).toHaveTextContent(`${DONNEES.exceptions.en_retard.total + DONNEES.exceptions.sans_prochaine_etape.total} point`)
      cleanup()
      servi = avec({ ...servie, decisions_attendues: undefined })
      await monterPage()
      expect(screen.queryByTestId('controle-carte-decisions')).toBeNull()
    })

    it('sans période d’avant servie : rien d’inventé', async () => {
      servi = { ...DONNEES, periode_precedente: null }
      await monterPage()
      expect(screen.getByTestId('controle-page')).not.toHaveTextContent(/période d’avant|jours d’avant/i)
    })

    it('D2 les jours servis par le contrôle suffisent : aucune lecture de plus ; une étape reportée dit sa date de départ', async () => {
      const plage = { debut: '09:00', fin: '18:00', pause: null }
      const taches = DONNEES.exceptions.taches_en_attente
      servi = {
        ...DONNEES, jours_ouvres: [{ date: decalerJour(aujourdhuiCasa(), 1), appel: plage, message: plage }],
        exceptions: { ...DONNEES.exceptions, taches_en_attente: { ...taches, lignes: [{ ...taches.lignes[0], nb_reports: 2, prevu_au_depart: '2026-09-27' }] } },
      }
      await monterPage()
      const zone = screen.getByTestId('controle-bloc-taches_en_attente')
      expect(zone).toHaveTextContent('prévue au départ le 27/09')
      fireEvent.click(bouton(zone, 'Reporter'))
      expect(within(zone).getByRole('group', { name: 'Jour' })).toBeInTheDocument()
      expect(crmApi.getRelanceEtapesDues).not.toHaveBeenCalled()
    })

    it('B1 « Classer » est fermé par défaut : ni sans étape servie, ni sur une fiche signée ou froide', async () => {
      const { stage: _stage, lead_stage: _etapeFiche, ...sansEtape } = SANS
      const fiches = [
        { ...sansEtape, lead: 81, lead_nom: 'Muette' },
        { ...sansEtape, lead: 82, lead_nom: 'Signée', lead_stage: 'SIGNED' },
        { ...sansEtape, lead: 83, lead_nom: 'Froide', lead_stage: 'COLD' },
        { ...sansEtape, lead: 84, lead_nom: 'Inconnue', lead_stage: 'AUTRE' },
        { ...sansEtape, lead: 85, lead_nom: 'Chiffrée', lead_stage: 'QUOTE_SENT' },
      ]
      const taches = DONNEES.exceptions.taches_en_attente
      const sansEtapeDeFiche = taches.lignes.map((l) => ({ ...l, lead_stage: undefined }))
      servi = {
        ...DONNEES,
        exceptions: {
          ...DONNEES.exceptions,
          sans_prochaine_etape: { total: 5, sans_responsable: 0, lignes: fiches },
          taches_en_attente: { ...taches, lignes: sansEtapeDeFiche },
        },
      }
      await monterPage()
      const avec = within(screen.getByTestId('controle-sans-suite')).getAllByRole('group')
        .filter((g) => within(g).queryByRole('button', { name: 'Classer' })).map((g) => g.getAttribute('aria-label'))
      expect(avec).toEqual(['Gestes : Chiffrée'])
      // Une étape en retard sans `lead_stage` : « Reporter » et « Confier » restent, « Classer » non.
      const blocTaches = screen.getByTestId('controle-bloc-taches_en_attente')
      expect(within(blocTaches).getAllByRole('button', { name: 'Confier' }).length).toBeGreaterThan(0)
      expect(within(blocTaches).queryByRole('button', { name: 'Classer' })).toBeNull()
    })

    it('« Classer » revient sur une étape en retard dès que son étape de fiche est servie, sauf signée', async () => {
      const taches = DONNEES.exceptions.taches_en_attente
      const ligne = (etape, lead_nom, lead_stage) => ({ ...taches.lignes[0], etape, lead: etape, lead_nom, lead_stage })
      servi = { ...DONNEES, exceptions: { ...DONNEES.exceptions, taches_en_attente: { ...taches, lignes: [ligne(91, 'Contactée', 'CONTACTED'), ligne(92, 'Signée', 'SIGNED')] } } }
      await monterPage()
      const avec = within(screen.getByTestId('controle-bloc-taches_en_attente')).getAllByRole('group')
        .filter((g) => within(g).queryByRole('button', { name: 'Classer' })).map((g) => g.getAttribute('aria-label'))
      expect(avec).toEqual(['Gestes : Contactée'])
    })

    it('D2 « Reporter » : les jours travaillés servis, et la date rendue par le serveur', async () => {
      const jour = decalerJour(aujourdhuiCasa(), 1)
      const plage = { debut: '09:00', fin: '18:00', pause: null }
      servi = { ...DONNEES, jours_ouvres: [{ date: jour, appel: plage, message: plage }] }
      crmApi.reporterRelanceEtape.mockResolvedValue({ data: { due_at: '2099-01-06T09:30:00Z' } })
      await monterPage()
      const zone = screen.getByTestId('controle-bloc-taches_en_attente')
      fireEvent.click(within(zone).getAllByRole('button', { name: 'Reporter' })[0])
      const jours = await within(zone).findByRole('group', { name: 'Jour' })
      expect(zone).toHaveTextContent('Toucher un jour enregistre tout de suite')
      fireEvent.click(within(jours).getAllByRole('button')[0])
      await waitFor(() => expect(toastSuccess).toHaveBeenCalled())
      const dit = toastSuccess.mock.calls[0][0]
      expect(dit).toMatch(/6 janvier.*(09:30|9 h 30).*replacée/)
      expect(crmApi.reporterRelanceEtape.mock.calls[0][1].rappel_le).toBe(jour)
    })

    it('D2 sans jours servis : une date et une heure, et l’aide ne parle pas de boutons absents', async () => {
      servi = { ...DONNEES, jours_ouvres: [] }
      crmApi.getRelanceEtapesDues.mockRejectedValue(new Error('panne'))
      await monterPage()
      const zone = screen.getByTestId('controle-bloc-taches_en_attente')
      fireEvent.click(within(zone).getAllByRole('button', { name: 'Reporter' })[0])
      await within(zone).findByLabelText('Reporter au')
      expect(zone).toHaveTextContent('la date retenue s’affiche après')
      expect(zone).not.toHaveTextContent('Toucher un jour')
    })

    it('L5S-165 « Poser une suite » : un type et une date ; le refus reste sous la date, puis la fiche sort sans attendre de relecture', async () => {
      const jour = decalerJour(aujourdhuiCasa(), 1)
      const plage = { debut: '09:00', fin: '18:00', pause: null }
      servi = { ...DONNEES, jours_ouvres: [{ date: jour, appel: plage, message: plage }] }
      const poserSuite = vi.spyOn(suiviApi, 'poserSuite')
        .mockRejectedValueOnce({ response: { status: 409, data: { erreurs: { rappel_heure: 'Cette heure est fermée.' } } } })
        .mockResolvedValueOnce({ data: { id: 2, libelle: 'Préparer et envoyer le devis', due_at: '2099-01-06T09:30:00Z' } })
      await monterPage()
      const zone = screen.getByTestId('controle-sans-suite')
      fireEvent.click(bouton(zone, 'Poser une suite'))
      const types = within(zone).getByRole('group', { name: 'Type de suite' })
      expect(within(types).getAllByRole('button').map((b) => b.textContent))
        .toEqual(['Appeler le client', 'Préparer et envoyer le devis', 'Décider la suite'])
      fireEvent.click(bouton(types, 'Préparer et envoyer le devis'))
      const jours = await within(zone).findByRole('group', { name: 'Jour' })
      fireEvent.change(within(zone).getByLabelText('Note'), { target: { value: 'Facture attendue' } })
      fireEvent.click(within(jours).getAllByRole('button')[0])
      expect(await within(zone).findByTestId('refus-report')).toHaveTextContent('Cette heure est fermée.')
      expect(within(zone).getAllByRole('alert')).toHaveLength(1)
      expect(within(zone).getByText('Compte A')).toBeInTheDocument()
      // La relecture des totaux ne répond jamais : la fiche sort quand même.
      crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
      await new Promise((r) => { setTimeout(r, 450) })
      fireEvent.click(within(jours).getAllByRole('button')[0])
      await waitFor(() => expect(within(zone).queryByText('Compte A')).toBeNull())
      const [fiche, corps] = poserSuite.mock.calls[1]
      expect([fiche, corps]).toEqual([71, { type: 'devis', rappel_le: jour, rappel_heure: expect.stringMatching(/^\d\d:\d\d$/), note: 'Facture attendue' }])
      expect(toastSuccess.mock.calls.at(-1)[0]).toMatch(/Préparer et envoyer le devis.*Compte A.*6 janvier/)
      poserSuite.mockRestore()
    })

    it('B1 au Froid, « Sans suite » offre « Reprendre » à la place de « Poser une suite »', async () => {
      const { lead_stage: _etape, ...sans } = SANS
      const fiches = [{ ...sans, lead: 86, lead_nom: 'Froide', stage: 'COLD' }, { ...sans, lead: 87, lead_nom: 'Contactée', stage: 'CONTACTED' }]
      servi = { ...DONNEES, exceptions: { ...DONNEES.exceptions, sans_prochaine_etape: { total: 2, sans_responsable: 0, lignes: fiches } } }
      crmApi.recontacterLead.mockResolvedValue({ data: {} })
      await monterPage()
      const zone = screen.getByTestId('controle-sans-suite')
      const gestesDe = (nom) => within(within(zone).getByRole('group', { name: `Gestes : ${nom}` })).getAllByRole('button').map((b) => b.textContent)
      expect(gestesDe('Froide')).toEqual(['Reprendre', 'Confier'])
      expect(gestesDe('Contactée')).toEqual(['Poser une suite', 'Classer', 'Confier'])
      fireEvent.click(bouton(zone, 'Reprendre'))
      await waitFor(() => expect(within(zone).queryByText('Froide')).toBeNull())
      expect(crmApi.recontacterLead.mock.calls[0].slice(0, 2)).toEqual([86, { canal: 'reprise' }])
    })

    it('B1 une fiche passée au Froid entre-temps : le 409 se lit sur la ligne, « Reprendre » à côté', async () => {
      const plage = { debut: '09:00', fin: '18:00', pause: null }
      servi = { ...DONNEES, jours_ouvres: [{ date: decalerJour(aujourdhuiCasa(), 1), appel: plage, message: plage }] }
      const poserSuite = vi.spyOn(suiviApi, 'poserSuite')
        .mockRejectedValue({ response: { status: 409, data: { detail: 'Lead au Froid : utilisez « Reprendre » pour le rouvrir.' } } })
      await monterPage()
      const zone = screen.getByTestId('controle-sans-suite')
      fireEvent.click(bouton(zone, 'Poser une suite'))
      fireEvent.click(within(await within(zone).findByRole('group', { name: 'Jour' })).getAllByRole('button')[0])
      expect(await within(zone).findByRole('alert')).toHaveTextContent('utilisez « Reprendre »')
      expect(bouton(zone, 'Reprendre')).toBeInTheDocument()
      expect(within(zone).queryByRole('button', { name: 'Poser une suite' })).toBeNull()
      expect(within(zone).queryByRole('group', { name: 'Jour' })).toBeNull()
      poserSuite.mockRestore()
    })

    it('un refus du serveur se lit sur la ligne, qui reste', async () => {
      crmApi.recontacterLead.mockRejectedValue({ response: { status: 409, data: { detail: 'Lead archivé : restaurez-le pour le rouvrir.' } } })
      await monterPage()
      const zone = screen.getByTestId('controle-froid')
      fireEvent.click(bouton(zone, 'Reprendre'))
      expect(await within(zone).findByRole('alert')).toHaveTextContent('Lead archivé')
      expect(within(zone).getByText('Compte B')).toBeInTheDocument()
    })

    it('un report sort une étape de « En retard », jamais des tâches en attente', async () => {
      crmApi.reporterRelanceEtape.mockResolvedValue({ data: {} })
      await monterPage()
      const reporter = async (zone) => {
        fireEvent.click(within(zone).getAllByRole('button', { name: 'Reporter' })[0])
        fireEvent.change(await within(zone).findByLabelText('Reporter au'), { target: { value: '2099-01-05' } })
        fireEvent.click(bouton(zone, 'Reporter à cette date'))
        await waitFor(() => expect(within(zone).queryByTestId('reporter-rapide')).toBeNull())
      }
      const taches = screen.getByTestId('controle-bloc-taches_en_attente')
      await reporter(taches)
      expect(within(taches).getAllByTestId('controle-exception-ligne')).toHaveLength(1)

      fireEvent.click(screen.getByRole('button', { name: 'Voir toutes les étapes en retard' }))
      const retards = await screen.findByTestId('controle-retards-ouverts')
      await within(retards).findByText('Compte C')
      crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
      await reporter(retards)
      expect(within(retards).queryByText('Compte C')).toBeNull()
    })
  })
})

describe('L5S-190 — le compteur du script d’appel', () => {
  const CONTROLE = exempleContrat('crm', 'controle_suivi')
  const bloc = () => screen.getByTestId('controle-scripts')
  const page = async () => {
    const vue = render(<MemoryRouter><ControleSuiviPanel pleine /></MemoryRouter>)
    await screen.findByTestId('controle-page')
    return vue
  }
  let compteurs
  beforeEach(() => {
    crmApi.getControleSuivi.mockResolvedValue({ data: CONTROLE })
    compteurs = vi.spyOn(suiviApi, 'compteursScripts').mockResolvedValue({ data: { scripts: [] } })
  })
  afterEach(() => { cleanup(); compteurs.mockRestore() })

  it('vide, puis plein : par script, sans aucun nom de personne ; un nombre absent se dit', async () => {
    const vue = await page()
    await waitFor(() => expect(bloc()).toHaveTextContent('Aucune ouverture de script sur la période.'))
    expect(compteurs).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    vue.unmount()
    compteurs.mockResolvedValue({
      data: {
        scripts: [
          { script_cle: 'cle_a', ouvertures: 12, appels_notes: 1, reponses_notees: 3 },
          { script_cle: 'cle_b', ouvertures: 2 },
        ],
      },
    })
    await page()
    await waitFor(() => expect(bloc()).toHaveTextContent('12 ouvertures · 1 appel noté script ouvert · 3 réponses notées'))
    expect(bloc()).toHaveTextContent('2 ouvertures · appels notés script ouvert : donnée absente · réponses notées : donnée absente')
    for (const { nom } of CONTROLE.commerciaux) expect(bloc()).not.toHaveTextContent(nom)
  })

  it('panne : elle se dit, « Réessayer » relit', async () => {
    compteurs.mockRejectedValueOnce(new Error('réseau'))
    await page()
    await waitFor(() => expect(bloc()).toHaveTextContent('Les compteurs du script ne sont pas arrivés.'))
    fireEvent.click(within(bloc()).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(bloc()).toHaveTextContent('Aucune ouverture de script sur la période.'))
  })
})
