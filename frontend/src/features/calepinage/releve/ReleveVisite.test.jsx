import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import process from 'node:process'
import { resolve } from 'node:path'
import { creerRepere, metresVersLngLat } from '../repere'
import { cotesDuToit, JOUR_JOINTIF_MAX_M, ligneProjet, mesureDuCapteur, noteHorsLigne, placesDesCotes } from './releveTelephone'
import { identiteCarte } from '../CalepinageList.helpers'
import { CHAINE_VIDE, validerAvantEnvoi } from './corpsReleve'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { toast } from '../../../ui/confirm'

/* Écran neuf « Relevé de visite » au téléphone (maquette Telephone) : structure, ordre et
   libellés de la maquette ; replis honnêtes (pastille « Hors ligne » seulement hors ligne ou
   file non vide, « mesurée » seulement depuis le capteur) ; et la PREUVE que « Terminer le
   relevé » envoie le MÊME corps que le panneau de l'atelier (`PanneauReleve`). */

const RELEVE_COURANT = { id: 9, releve_le: '2026-11-20', notes: '', chaines: [], azimut: null, photos: [] }
const ZONE = { id: 'z1', label: 'Pan sud', vertices: [[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]] }

const api = {
  releve: vi.fn(), get: vi.fn(), photos: vi.fn(), layout: vi.fn(),
  enregistrerReleve: vi.fn(), corrigerReleve: vi.fn(), supprimerReleve: vi.fn(),
  enregistrerSectionLayout: vi.fn(), appliquerCoteReleve: vi.fn(),
}
const carte = vi.fn(() => Promise.reject(new Error('sans carte')))
vi.mock('../../../api/axios', () => ({ default: { get: (...a) => carte(...a) } }))
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: new Proxy({}, { get: (_, nom) => (...a) => api[nom](...a) }) },
}))
const file = { compterEnAttente: vi.fn(), genresEnAttente: vi.fn(), apercusEnAttente: vi.fn(), deposerOuMettreEnFile: vi.fn(), rejouerFile: vi.fn() }
// Les photos sont simulées ; la file du RELEVÉ (ACAL1810) est la vraie (magasin en mémoire sous jsdom, comme sans IndexedDB).
vi.mock('../fileEnvoiPhotos', async (importOriginal) => ({
  ...(await importOriginal()),
  compterEnAttente: (...a) => file.compterEnAttente(...a),
  genresEnAttente: (...a) => file.genresEnAttente(...a),
  apercusEnAttente: (...a) => file.apercusEnAttente(...a),
  deposerOuMettreEnFile: (...a) => file.deposerOuMettreEnFile(...a),
  rejouerFile: (...a) => file.rejouerFile(...a),
}))
// ACAL1319 — « Terminer » revient à la fiche : la navigation est observée (l'écran reste monté pour les assertions de message).
const allerA = vi.fn()
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => (...a) => allerA(...a),
}))
const capteurs = { demarrerCapteurs: vi.fn(), lireInclinaison: vi.fn(), lireVisee: vi.fn(), arreter: vi.fn() }
vi.mock('../capteursTelephone', () => ({
  demarrerCapteurs: (...a) => capteurs.demarrerCapteurs(...a),
  lireInclinaison: (...a) => capteurs.lireInclinaison(...a),
  lireVisee: (...a) => capteurs.lireVisee(...a),
  arreter: (...a) => capteurs.arreter(...a),
}))

const {
  OP_PHOTO_CALEPINAGE, OP_RELEVE_CALEPINAGE, anciennesEnFile, mettreReleveEnFile, oublierReleveEnFile, rejouerReleve,
  releveEnAttente, supprimerAnciennes, viderRelevesEnFile,
} = await import('../fileEnvoiPhotos')
const { TYPES_BINAIRES_VIDES_A_LA_DECONNEXION, emitAuthLogout } = await import('../../../providers/session-bridge')
const { store } = await import('../../../store')
const { setCredentials, logout } = await import('../../auth/store/authSlice')
const { default: ReleveVisite } = await import('./ReleveVisite')
const { dessinDuReleve, tuilesDuCiel } = await import('./releveTelephone')
const { default: PanneauReleve } = await import('../atelier/PanneauReleve')

let enLigne = true
const rendre = () => render(
  <MemoryRouter initialEntries={['/calepinage/1/releve']}>
    <Routes><Route path="/calepinage/:id/releve" element={<ReleveVisite />} /></Routes>
  </MemoryRouter>,
)
const taper = (testId, valeur) => fireEvent.change(screen.getByTestId(testId), { target: { value: valeur } })

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  // Revue ACAL1949 — la file n'appartient qu'à un utilisateur CONNECTÉ : sans session, rien n'y est rejoué.
  store.dispatch(setCredentials({ user: { id: 1 } }))
  await oublierReleveEnFile('1')
  enLigne = true
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => enLigne })
  api.releve.mockResolvedValue({ data: { releves: [RELEVE_COURANT], releve_courant_id: 9 } })
  api.get.mockResolvedValue({ data: { nom: 'Calepinage 1', client: { nom: 'Villa Bennani', ville: '' }, lead: { nom: 'Bennani', ville: 'Casablanca' } } })
  api.photos.mockResolvedValue({ data: { photos: [{ id: 5, genre: 'drone', url: '/api/x/5/fichier/' }] } })
  api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE] }, empreinte_document: 'emp-1' } })
  api.corrigerReleve.mockResolvedValue({ data: { releve: { ...RELEVE_COURANT } } })
  api.enregistrerSectionLayout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE] }, empreinte_document: 'emp-2' } })
  file.compterEnAttente.mockResolvedValue(0)
  file.genresEnAttente.mockResolvedValue([])
  file.apercusEnAttente.mockResolvedValue({})
  file.rejouerFile.mockResolvedValue({ envoyees: 0, refusees: [], restantes: 0 })
  capteurs.demarrerCapteurs.mockResolvedValue({ indisponible: true, motif: 'Capteurs absents : saisissez l’azimut et la hauteur à la main.' })
})
afterEach(() => { cleanup() })


/* Lot 67 (point C) — un mot n'est jamais écrit en capitales pour insister ; seuls les sigles le sont. */
const motsEnCapitales = (texte) => Array.from(texte.matchAll(/(?<![\p{L}\d])\p{Lu}{2,}(?![\p{L}\d])/gu), (m) => m[0])

describe('Lot 67 (point C) — le refus d’une chaîne à deux cotes manquantes', () => {
  it('dit « qu’une seule » sans mot en capitales', () => {
    const motif = validerAvantEnvoi([CHAINE_VIDE()], '', '')['chaines[0]']
    expect(motif).toContain('peut en déduire qu’une seule par fermeture')
    expect(motsEnCapitales(motif)).toEqual([])
  })
})

describe('Relevé de visite — une seule règle de titre avec la liste', () => {
  it('la ligne du projet porte le titre de la liste (client, sinon lead, sinon nom propre), puis la ville', () => {
    const detail = { nom: 'p04-A-complet', lead: { nom: 'Maquettes Casablanca', ville: 'Casablanca' } }
    expect(identiteCarte(detail).titre).toBe('Maquettes Casablanca')
    expect(ligneProjet(detail)).toBe('Maquettes Casablanca')
    expect(ligneProjet({ ...detail, lead: { nom: 'Villa Bennani', ville: 'Fès' } })).toBe('Villa Bennani — Fès')
    expect(ligneProjet({ ...detail, client_apercu: { nom: 'Société Atlas' } })).toBe('Société Atlas — Casablanca')
    expect(ligneProjet({ nom: 'p04-A-complet' })).toBe('p04-A-complet')
  })
})

describe('Relevé de visite — la maquette, dans son ordre', () => {
  it('en-tête, photos, mesures, pente, orientation, pied : libellés mot pour mot et dans l’ordre', async () => {
    rendre()
    expect(await screen.findByTestId('releve-projet')).toHaveTextContent('Villa Bennani — Casablanca')
    expect(await screen.findByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
    const texte = screen.getByTestId('cal-releve').textContent
    const attendus = ['Relevé de visite', 'Photos', '1 sur 3', 'Drone', 'Oblique (aérienne)', 'Depuis le sol',
      'Mesures', 'Longueur', 'Largeur', 'Pente du toit', 'Le toit regarde vers', 'Boussole', 'Voir en 3D', 'Terminer le relevé']
    let pos = -1
    for (const a of attendus) {
      const i = texte.indexOf(a, pos + 1)
      expect(i, `« ${a} » absent ou hors ordre`).toBeGreaterThan(pos)
      pos = i
    }
    // Catégorie sans photo = tuile pointillée qui ouvre l'appareil ; celle qui a sa photo, non.
    expect(screen.getByTestId('releve-photo-oblique').querySelector('input[type="file"]')).not.toBeNull()
    expect(screen.getByTestId('releve-photo-drone').querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByTestId('releve-hors-ligne')).toBeNull()
    expect(screen.queryByTestId('releve-note-hors-ligne')).toBeNull()
  })

  // Lot 69 — cap 160° enregistré « 340° » : le haut du téléphone vise le faîte et le pan regarde à l'opposé (ACAL516,
  // convention de `SaisiePente`). L'écran ne disait pas comment tenir l'appareil.
  it('« Le toit regarde vers » dit comment tenir le téléphone dès qu’on touche « Boussole » (L92M : la carte garde la hauteur de la maquette)', async () => {
    rendre()
    const bouton = await screen.findByTestId('releve-orientation-bouton')
    expect(screen.queryByTestId('releve-azimut-aide')).toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByTestId('releve-orientation'))
      .toHaveTextContent('Posez le téléphone à plat sur le toit, le haut vers le faîte.')
    expect(mesureDuCapteur({ betaDeg: 22, gammaDeg: 0 }, { azimutDeg: 160 }).azimutDeg).toBe(340)
  })

  it('la pastille « Hors ligne » et la note portent le compte RÉEL de la file', async () => {
    file.compterEnAttente.mockResolvedValue(2)
    enLigne = false
    rendre()
    expect(await screen.findByTestId('releve-hors-ligne')).toHaveTextContent('Hors ligne')
    await waitFor(() => expect(screen.getByTestId('releve-note-hors-ligne'))
      .toHaveTextContent('2 photos gardées sur ce téléphone. Elles partiront dès le retour du réseau.'))
    // Lot 64 (B62-G4-F2, ACAL1313 c7) — la note vit HORS du corps qui défile, juste au-dessus du pied : visible sans défiler.
    const note = screen.getByTestId('releve-note-hors-ligne')
    expect(note.closest('.cal-tel-corps')).toBeNull()
    expect(note.parentElement).toBe(note.closest('.cal-tel-feuille'))
    expect(note.compareDocumentPosition(document.querySelector('.cal-tel-pied')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  // R82 O4 — hors ligne, la flèche « Retour » menait à l'atelier : son démarrage recharge la page (le constructeur du toit ne
  // démarre qu'une fois par page), et une page ne se recharge pas sans réseau → « Une erreur est survenue » / page blanche.
  // Hors ligne, la flèche garde le technicien sur son relevé et DIT pourquoi ; en ligne, elle ramène comme avant.
  // Reprise lot 22 — la phrase suit l'état RÉEL : sans « Terminer », rien n'est en file et rien ne partira (l'ancienne
  // phrase « le relevé est gardé… et partira » était fausse) ; relevé terminé en file, il partira au retour du réseau.
  it('R82 O4 — hors ligne, la flèche « Retour » reste sur le relevé et dit l’état RÉEL de la file ; en ligne, elle ramène', async () => {
    const RIEN_EN_FILE = 'Vous êtes hors ligne : le relevé n’est pas encore enregistré, vos saisies restent sur cet écran. '
      + '« Terminer le relevé » garde le relevé sur cet appareil jusqu’au retour du réseau.'
    const EN_FILE = 'Vous êtes hors ligne. Le relevé terminé est gardé sur cet appareil : il partira dès le retour du réseau.'
    const rendreAvecFiche = () => render(
      <MemoryRouter initialEntries={['/calepinage/1/releve']}>
        <Routes>
          <Route path="/calepinage/:id/releve" element={<ReleveVisite />} />
          <Route path="/calepinage/:id" element={<p data-testid="fiche-atelier">Atelier</p>} />
        </Routes>
      </MemoryRouter>,
    )
    enLigne = false
    rendreAvecFiche()
    await screen.findByTestId('releve-projet')
    fireEvent.click(screen.getByRole('link', { name: 'Retour' }))
    expect(screen.queryByTestId('fiche-atelier')).toBeNull()
    expect(screen.getByTestId('cal-releve')).toBeInTheDocument()
    expect(await releveEnAttente('1')).toBe(false)
    expect(screen.getByTestId('releve-message').textContent).toBe(RIEN_EN_FILE)
    cleanup()
    // Le relevé terminé hors ligne attend dans la file (la vraie file, relue à l'ouverture de l'écran).
    await mettreReleveEnFile('1', { corps: { releve_le: '2026-11-20', notes: '', chaines: [] } })
    rendreAvecFiche()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(screen.getByTestId('releve-note-hors-ligne')).toHaveTextContent('Le relevé terminé est gardé'))
    fireEvent.click(screen.getByRole('link', { name: 'Retour' }))
    expect(screen.queryByTestId('fiche-atelier')).toBeNull()
    expect(screen.getByTestId('releve-message').textContent).toBe(EN_FILE)
    cleanup()
    await oublierReleveEnFile('1')
    enLigne = true
    rendreAvecFiche()
    await screen.findByTestId('releve-projet')
    fireEvent.click(screen.getByRole('link', { name: 'Retour' }))
    expect(await screen.findByTestId('fiche-atelier')).toBeInTheDocument()
  })
})

describe('ACAL2002 — « Terminer le relevé » est le bouton doré v2', () => {
  it('lit les jetons du bouton d’étape : fond d’action, rayon 15, 700, ombre dorée', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '56-coque-responsive.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      rendre()
      const bouton = await screen.findByTestId('releve-terminer')
      const cs = getComputedStyle(bouton)
      expect(cs.background).toContain('--cal-action')
      expect(cs.borderRadius).toBe('15px')
      expect(cs.boxShadow).toBe('var(--cal-action-ombre)')
      expect(cs.font).toContain('700')
    } finally { style.remove() }
  })
})

describe('ACAL1836 — les cibles tactiles du relevé font 44 px au moins', () => {
  it('la poignée de la feuille et la zone de saisie des mesures sont déclarées à 44 px de haut', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(style)
    try {
      rendre()
      const poignee = await screen.findByTestId('releve-poignee')
      expect(poignee).toHaveClass('cal-tel-poignee')
      expect(getComputedStyle(poignee).height).toBe('44px')
      const saisie = screen.getByTestId('releve-longueur')
      expect(saisie.parentElement).toHaveClass('cal-tel-saisie')
      expect(getComputedStyle(saisie).minHeight).toBe('44px')
      expect(getComputedStyle(screen.getByTestId('releve-largeur')).minHeight).toBe('44px')
      // L92M (ACAL1836) — les cotes de la maquette Telephone : cases de 50 px, rangées de 64 (10 + 44 + 10), libellés serrés.
      expect(getComputedStyle(saisie.parentElement).height).toBe('50px')
      const pente = screen.getByTestId('releve-pente')
      expect(getComputedStyle(pente).padding).toBe('10px 8px 10px 14px')
      expect(getComputedStyle(pente.querySelector('.cal-tel-carte-ligne')).minHeight).toBe('44px')
      expect(getComputedStyle(pente.querySelector('.cal-tel-libelle')).lineHeight).toBe('1.3')
    } finally { style.remove() }
  })

  /* ACAL2164 — un seul anneau : la boîte `.cal-tel-saisie` le porte (`:focus-within`), le champ focalisé n'en dessine
     pas un second, malgré la règle générale `.cal-tel :focus-visible`. */
  it('ACAL2164 — le champ Largeur focalisé n’a ni contour ni ombre propres (l’anneau est celui de sa boîte)', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(style)
    try {
      rendre()
      const largeur = await screen.findByTestId('releve-largeur')
      largeur.focus()
      expect(largeur.matches('.cal-tel :focus-visible')).toBe(true)
      expect(getComputedStyle(largeur).boxShadow).toBe('none')
      expect(getComputedStyle(largeur).outlineStyle || getComputedStyle(largeur).outline).toMatch(/^(0|none)/)
      expect(style.textContent).toMatch(/\.cal-tel-saisie:focus-within\s*\{\s*box-shadow:\s*var\(--focus-ring\)/)
    } finally { style.remove() }
  })
})

describe('Relevé de visite — « mesurée » seulement depuis le capteur', () => {
  it('une pente tapée à la main (capteur absent) se dit « saisie à la main », jamais « mesurée »', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(screen.getByTestId('releve-pente-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-pente-bouton'))
    taper(await screen.findByTestId('releve-pente-main').then(() => 'releve-pente-main'), '30')
    expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('30° · saisie à la main')
    expect(screen.getByTestId('releve-pente-valeur').textContent).not.toMatch(/mesurée/)
  })

  it('le capteur donne « 24° · mesurée » et écrit la pente du pan comme SaisiePente (provenance telephone)', async () => {
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    capteurs.lireInclinaison.mockReturnValue({ betaDeg: 24, gammaDeg: 0 })
    capteurs.lireVisee.mockReturnValue({ azimutDeg: 337.5, hauteurDeg: 0 })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-pente-bouton'))
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('24° mesurée'))
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalled())
    const [, corpsPente] = api.enregistrerSectionLayout.mock.calls[0]
    expect(corpsPente).toEqual({
      cle: 'zones', zone_id: 'z1', base_empreinte: 'emp-1',
      champs: { pitchDeg: expect.closeTo(24, 6), pitchSource: { mode: 'degres', degres: expect.closeTo(24, 6), provenance: 'telephone' } },
    })
  })
})

describe('Relevé de visite — même porte, même corps que le panneau de l’atelier', () => {
  it('Longueur, Largeur, orientation et précision partent dans le corps EXACT de PanneauReleve', async () => {
    // 1) Le panneau de l'atelier : deux chaînes à une cote, l'azimut et sa précision.
    render(<ConfirmProvider><MemoryRouter><PanneauReleve calepinageId={1} /></MemoryRouter></ConfirmProvider>)
    await waitFor(() => expect(screen.getByTestId('cal-releve-champ-releve_le').querySelector('input').value).toBe('2026-11-20'))
    const champ = (id) => screen.getByTestId(id).querySelector('input')
    fireEvent.change(champ('cal-releve-chaine-0-nom'), { target: { value: 'Longueur' } })
    fireEvent.change(champ('cal-releve-chaine-0-cote-0-nom'), { target: { value: 'Longueur' } })
    fireEvent.change(champ('cal-releve-chaine-0-cote-0-valeur'), { target: { value: '12.4' } })
    fireEvent.click(screen.getByTestId('cal-releve-chaine-0-cote-1-retirer'))
    fireEvent.click(screen.getByTestId('cal-releve-ajouter-chaine'))
    fireEvent.change(champ('cal-releve-chaine-1-nom'), { target: { value: 'Largeur' } })
    fireEvent.change(champ('cal-releve-chaine-1-cote-0-nom'), { target: { value: 'Largeur' } })
    fireEvent.change(champ('cal-releve-chaine-1-cote-0-valeur'), { target: { value: '8.6' } })
    fireEvent.click(screen.getByTestId('cal-releve-chaine-1-cote-1-retirer'))
    fireEvent.change(champ('cal-releve-champ-azimut_boussole_deg'), { target: { value: '157.5' } })
    fireEvent.change(champ('cal-releve-champ-precision_azimut_deg'), { target: { value: '10' } })
    fireEvent.click(screen.getByTestId('cal-releve-envoyer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    const [, idPanneau, corpsPanneau] = api.corrigerReleve.mock.calls[0]
    cleanup()

    // 2) L'écran téléphone : les mêmes valeurs, tapées à la française.
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    taper('releve-longueur', '12,4')
    taper('releve-largeur', '8,6')
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    capteurs.lireInclinaison.mockReturnValue({ betaDeg: 0, gammaDeg: 0 })
    capteurs.lireVisee.mockReturnValue({ azimutDeg: 337.5, hauteurDeg: 0 }) // le pan regarde à l'opposé : 157,5°
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    await waitFor(() => expect(screen.getByTestId('releve-orientation-valeur')).toHaveTextContent('Sud-sud-est'))
    expect(screen.getByTestId('releve-orientation-valeur').textContent).not.toMatch(/saisie à la main/)
    taper('releve-precision', '10')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(2))
    const [, idTel, corpsTel] = api.corrigerReleve.mock.calls[1]

    expect(idTel).toBe(idPanneau)
    expect(corpsTel).toEqual(corpsPanneau)
    expect(corpsTel.chaines).toEqual([
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 12.4 }] },
      { nom: 'Largeur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Largeur', valeur: 8.6 }] },
    ])
    expect(await screen.findByTestId('releve-message')).toHaveTextContent('Relevé corrigé.')
    expect(api.enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('un azimut de CAPTEUR sans précision est refusé AVANT envoi, l’erreur sous la carte', async () => {
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    capteurs.lireInclinaison.mockReturnValue({ betaDeg: 0, gammaDeg: 0 })
    capteurs.lireVisee.mockReturnValue({ azimutDeg: 0, hauteurDeg: 0 })
    rendre()
    await screen.findByTestId('releve-projet')
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    await screen.findByTestId('releve-precision')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    expect(await screen.findByTestId('releve-erreur-precision')).toHaveTextContent('précision')
    expect(api.corrigerReleve).not.toHaveBeenCalled()
  })
})

describe('ACAL1814 — une orientation TAPÉE reste une saisie à la main', () => {
  it('« 160 » tapé puis « Terminer » : aucun azimut boussole envoyé, le pan écrit en source « saisie », relu « saisie à la main »', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(screen.getByTestId('releve-orientation-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    taper(await screen.findByTestId('releve-azimut-main').then(() => 'releve-azimut-main'), '160')
    expect(screen.queryByTestId('releve-precision')).toBeNull() // aucune précision de boussole exigée pour une saisie
    expect(screen.getByTestId('releve-orientation-valeur')).toHaveTextContent('Sud-sud-est · saisie à la main')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    const [, , corps] = api.corrigerReleve.mock.calls[0]
    expect(corps.azimut_boussole_deg).toBeNull()
    expect(corps.precision_azimut_deg).toBeNull()
    expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1)
    expect(api.enregistrerSectionLayout.mock.calls[0][1]).toEqual({
      cle: 'zones', zone_id: 'z1', base_empreinte: 'emp-1',
      champs: { facingAzimuthDeg: 160, facingManual: true, facingAzimuthSource: 'saisie', facingAzimuthPrecisionDeg: null },
    })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé corrigé.'))
    fireEvent.click(screen.getByTestId('releve-terminer')) // déjà écrite : jamais réécrite
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(2))
    expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1)
  })

  it('relue du pan : l’orientation « saisie » du document se lit « Sud-sud-est · saisie à la main » ; une mesure de capteur reprend la main et exige sa précision', async () => {
    api.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ ...ZONE, facingAzimuthDeg: 160, facingAzimuthSource: 'saisie', facingManual: true }] },
      empreinte_document: 'emp-1',
    } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-orientation-valeur')).toHaveTextContent('Sud-sud-est · saisie à la main'))
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    capteurs.lireInclinaison.mockReturnValue({ betaDeg: 0, gammaDeg: 0 })
    capteurs.lireVisee.mockReturnValue({ azimutDeg: 0, hauteurDeg: 0 })
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    await screen.findByTestId('releve-precision')
    expect(screen.getByTestId('releve-orientation-valeur')).toHaveTextContent('Sud')
    expect(screen.getByTestId('releve-orientation-valeur').textContent).not.toMatch(/saisie à la main/)
  })
})

describe('Relevé de visite — « Voir en 3D » ouvre la vue client (ACAL1811)', () => {
  it('le lien du pied mène à /calepinage/<id>/client, jamais à l’atelier ; le geste inverse reste « Retour au relevé »', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    expect(screen.getByTestId('releve-voir-3d').getAttribute('href')).toBe('/calepinage/1/client')
    expect(screen.getByTestId('releve-voir-3d')).toHaveTextContent('Voir en 3D')
  })

  // T4-X8-007 — la vue client sait qu'on vient du relevé (son « Retour » y ramène) ; ouverte d'ailleurs, elle ramène à l'atelier.
  it('T4-X8-007 — « Voir en 3D » dit à la vue client qu’on vient du relevé', async () => {
    const Sonde = () => <p data-testid="sonde-depuis">{useLocation().state?.depuis ?? 'aucune'}</p>
    render(
      <MemoryRouter initialEntries={['/calepinage/1/releve']}>
        <Routes>
          <Route path="/calepinage/:id/releve" element={<ReleveVisite />} />
          <Route path="/calepinage/:id/client" element={<Sonde />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByTestId('releve-projet')
    fireEvent.click(screen.getByTestId('releve-voir-3d'))
    expect(await screen.findByTestId('sonde-depuis')).toHaveTextContent('releve')
  })
})

describe('Relevé de visite — « Terminer » répond EN VUE (ACAL1812)', () => {
  it('un refus ramène le champ fautif (focus) et s’écrit dans une bannière posée AVANT le pied fixe', async () => {
    capteurs.demarrerCapteurs.mockResolvedValue({ ok: true })
    capteurs.lireInclinaison.mockReturnValue({ betaDeg: 0, gammaDeg: 0 })
    capteurs.lireVisee.mockReturnValue({ azimutDeg: 340, hauteurDeg: 0 }) // 160° vers le pan
    rendre()
    await screen.findByTestId('releve-projet')
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    await screen.findByTestId('releve-precision')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    const bandeau = await screen.findByTestId('releve-message')
    expect(bandeau).toHaveAttribute('role', 'alert')
    expect(bandeau).toHaveTextContent('précision')
    expect(document.activeElement).toBe(document.getElementById('releve-precision'))
    // Entre le corps défilant et le pied : ni dans le corps (que la barre fixe recouvre), ni après le pied.
    expect(bandeau.closest('.cal-tel-corps')).toBeNull()
    expect(bandeau.nextElementSibling).toBe(document.querySelector('.cal-tel-pied'))
    expect(api.corrigerReleve).not.toHaveBeenCalled()
  })

  it('un refus du serveur sous la clé `chaines[0]` se dit en clair, sans la clé brute, et ramène la Longueur', async () => {
    api.corrigerReleve.mockRejectedValueOnce({ response: { status: 400, data: {
      'chaines[0]': '« cote Longueur » doit être > 0 (reçu : -5).' } } })
    rendre()
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    taper('releve-longueur', '-5')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    const bandeau = await screen.findByTestId('releve-message')
    expect(bandeau).toHaveTextContent('« cote Longueur » doit être > 0 (reçu : -5).')
    expect(bandeau.textContent).not.toMatch(/chaines\[/i)
    expect(document.activeElement).toBe(screen.getByTestId('releve-longueur'))
  })

  it('le succès est dit dans la même bannière (focus) et la pente tapée reste lue « saisie à la main », écrite UNE fois', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(screen.getByTestId('releve-pente-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-pente-bouton'))
    taper(await screen.findByTestId('releve-pente-main').then(() => 'releve-pente-main'), '22')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    const bandeau = await screen.findByTestId('releve-message')
    await waitFor(() => expect(bandeau).toHaveTextContent('Relevé corrigé.'))
    expect(bandeau).toHaveAttribute('role', 'status')
    expect(document.activeElement).toBe(bandeau)
    expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('22° · saisie à la main')
    expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(2))
    expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1)
  })

  it('la feuille : la bannière ne rétrécit pas (flex: none) et ne sort pas du flux', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(style)
    try {
      const regle = [...style.sheet.cssRules].find((r) => r.selectorText === '.cal-tel-message')
      expect(regle.style.flex).toMatch(/none|0 0/)
      expect(['', 'static', 'relative']).toContain(regle.style.position)
    } finally { style.remove() }
  })
})

describe('Relevé de visite — terminé hors ligne : gardé sur le téléphone, envoyé seul au retour du réseau (ACAL1810)', () => {
  const remplir = () => { taper('releve-longueur', '12,4'); taper('releve-largeur', '8,6') }

  it('Terminer sans réseau met le relevé en file ; l’événement online l’envoie UNE fois, avec le même corps', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    enLigne = false
    remplir()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message'))
      .toHaveTextContent('Relevé gardé sur cet appareil : il partira au retour du réseau.'))
    expect(api.corrigerReleve).not.toHaveBeenCalled()
    expect(api.enregistrerReleve).not.toHaveBeenCalled()
    expect(await releveEnAttente('1')).toBe(true)
    expect(screen.getByTestId('releve-note-hors-ligne')).toHaveTextContent('Le relevé terminé est gardé sur cet appareil')

    enLigne = true
    window.dispatchEvent(new Event('online'))
    window.dispatchEvent(new Event('online')) // deux retours simultanés : UN seul envoi
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
    const [calepinage, releveId, corps] = api.corrigerReleve.mock.calls[0]
    expect([calepinage, releveId]).toEqual(['1', 9])
    expect(corps.chaines).toEqual([
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 12.4 }] },
      { nom: 'Largeur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Largeur', valeur: 8.6 }] },
    ])
    expect(await releveEnAttente('1')).toBe(false)
    await act(async () => { window.dispatchEvent(new Event('online')) }) // file vide : rien à renvoyer
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
  })

  it('une réponse PASSAGÈRE au retour du réseau (502 pendant un redémarrage) garde le relevé ; le retour suivant l’envoie', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    enLigne = false
    remplir()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé sur cet appareil'))
    expect(await releveEnAttente('1')).toBe(true)

    api.corrigerReleve.mockRejectedValueOnce({ response: { status: 502, data: {} } })
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    expect(await releveEnAttente('1')).toBe(true) // ni perdu, ni dit « refusé »

    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    expect(api.corrigerReleve).toHaveBeenCalledTimes(2)
    expect(await releveEnAttente('1')).toBe(false)
  })

  it('une coupure en route (aucune réponse du serveur) garde aussi le relevé ; au rechargement hors ligne il attend toujours', async () => {
    api.corrigerReleve.mockRejectedValueOnce({ code: 'ERR_NETWORK', message: 'Network Error' })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    remplir()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé sur cet appareil'))
    cleanup()
    enLigne = false
    rendre() // rechargement hors ligne : rien ne part, la file garde le relevé et l’écran le dit
    await waitFor(() => expect(screen.getByTestId('releve-note-hors-ligne')).toHaveTextContent('Le relevé terminé est gardé sur cet appareil'))
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
    expect(await releveEnAttente('1')).toBe(true)
  })

  it('un relevé NEUF dont la réponse se perd est gardé avec la clé du premier envoi : le rejeu repart avec CETTE clé', async () => {
    api.releve.mockResolvedValue({ data: { releves: [], releve_courant_id: null } })
    // Le serveur a créé le relevé, mais la réponse n'arrive pas : pour l'écran, c'est une coupure.
    api.enregistrerReleve.mockRejectedValueOnce({ code: 'ERR_NETWORK', message: 'Network Error' })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    remplir()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé sur cet appareil'))
    expect(await releveEnAttente('1')).toBe(true)

    api.enregistrerReleve.mockResolvedValueOnce({ data: { releve: { id: 12 } } }) // la réponse mémorisée du serveur
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    expect(api.enregistrerReleve).toHaveBeenCalledTimes(2)
    const [premier, rejeu] = api.enregistrerReleve.mock.calls
    expect(premier[2].idempotencyKey).toEqual(expect.any(String))
    expect(rejeu[2].idempotencyKey).toBe(premier[2].idempotencyKey)
    expect(rejeu[1]).toEqual(premier[1])
    expect(await releveEnAttente('1')).toBe(false)
  })

  it('un relevé terminé en ligne n’est jamais renvoyé : la copie gardée est retirée', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    enLigne = false
    remplir()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé'))
    enLigne = true
    fireEvent.click(screen.getByTestId('releve-terminer')) // le réseau est revenu AVANT l'événement : envoi direct
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé corrigé.'))
    expect(await releveEnAttente('1')).toBe(false)
    await act(async () => { window.dispatchEvent(new Event('online')) }) // file vide : rien à renvoyer
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL1949 — le relevé gardé est celui de SON utilisateur, porte sa clé, et part à la déconnexion', () => {
  const CORPS = { releve_le: '2026-11-20', notes: '', chaines: [] }
  const connecter = (id) => store.dispatch(setCredentials({ user: { id } }))
  afterEach(async () => { await viderRelevesEnFile(); store.dispatch(logout()) })

  it('relevé de A, connexion de B : rien d’envoyé ni montré ; A reconnecté : envoyé UNE fois, la même clé au rejeu coupé', async () => {
    connecter(1)
    await mettreReleveEnFile('1', { corps: CORPS })
    connecter(2)
    expect(await releveEnAttente('1')).toBe(false)
    const deB = await rejouerReleve('1')
    expect(api.enregistrerReleve).not.toHaveBeenCalled()
    expect(deB).toEqual({ envoye: false, releve: null, refus: null, ancien: false, restantes: 0 })
    await oublierReleveEnFile('1') // B n'efface pas non plus le relevé de A

    connecter(1)
    expect(await releveEnAttente('1')).toBe(true)
    // Rejeu coupé APRÈS la réponse du serveur : le client ne la reçoit pas, le relevé reste en file…
    api.enregistrerReleve.mockRejectedValueOnce({ code: 'ERR_NETWORK', message: 'Network Error' })
    expect((await rejouerReleve('1')).restantes).toBe(1)
    // … et repart avec la MÊME clé : le serveur rejoue sa réponse au lieu de créer un second relevé.
    api.enregistrerReleve.mockResolvedValueOnce({ data: { releve: { id: 12 } } })
    const deA = await rejouerReleve('1')
    expect(deA).toMatchObject({ envoye: true, releve: { id: 12 }, restantes: 0 })
    expect(api.enregistrerReleve).toHaveBeenCalledTimes(2)
    const [premier, second] = api.enregistrerReleve.mock.calls
    expect(premier.slice(0, 2)).toEqual(['1', CORPS])
    expect(premier[2].idempotencyKey).toEqual(expect.any(String))
    expect(second[2].idempotencyKey).toBe(premier[2].idempotencyKey)
  })

  it('la déconnexion vide la file du relevé (poste partagé)', async () => {
    connecter(1)
    await mettreReleveEnFile('1', { corps: CORPS })
    expect(await releveEnAttente('1')).toBe(true)
    emitAuthLogout() // le point de passage de TOUTE déconnexion (locale ou propagée d'un autre onglet)
    await waitFor(async () => expect(await releveEnAttente('1')).toBe(false))
    connecter(1)
    expect(await releveEnAttente('1')).toBe(false)
  })

  it('deux onglets : le 409 « en cours » garde le relevé (aucun refus) ; la réponse mémorisée le retire ; un vrai conflit est dit', async () => {
    connecter(1)
    await mettreReleveEnFile('1', { corps: CORPS })
    // Corps servi par core/idempotency.py::IdempotencyEnCours (code à la racine).
    api.enregistrerReleve.mockRejectedValueOnce({ response: { status: 409, data: {
      detail: 'Une requête identique est déjà en cours de traitement — réessayez dans quelques secondes.',
      code: 'idempotency_en_cours' } } })
    expect(await rejouerReleve('1')).toEqual({ envoye: false, releve: null, refus: null, ancien: false, restantes: 1 })
    api.enregistrerReleve.mockResolvedValueOnce({ data: { releve: { id: 12 } } }) // la réponse mémorisée du 1er onglet
    expect(await rejouerReleve('1')).toMatchObject({ envoye: true, releve: { id: 12 }, refus: null, restantes: 0 })

    await mettreReleveEnFile('1', { corps: CORPS })
    // IdempotencyConflict (même clé, corps différent) : un 409 SANS ce code, vrai refus.
    api.enregistrerReleve.mockRejectedValueOnce({ response: { status: 409, data: {
      detail: 'Cette « Idempotency-Key » a déjà été utilisée avec un corps de requête différent.' } } })
    const conflit = await rejouerReleve('1')
    expect(conflit.refus).not.toBeNull()
    expect(conflit.restantes).toBe(0)
  })

  describe('un relevé gardé AVANT la règle (aucun utilisateur noté) : montré, jamais envoyé seul ni jeté en silence', () => {
    const garderAncien = async () => {
      store.dispatch(logout()) // gardé sans utilisateur : la forme d'une entrée d'avant la mise à jour
      await mettreReleveEnFile('1', { corps: CORPS })
      connecter(1)
    }
    const RELEVE_SANS_ID = { data: { releves: [], releve_courant_id: null } }

    it('« Envoyer sous mon compte » l’envoie UNE fois, avec sa clé ; rien ne partait avant le geste', async () => {
      await garderAncien()
      api.releve.mockResolvedValue(RELEVE_SANS_ID)
      api.enregistrerReleve.mockResolvedValue({ data: { releve: { id: 30 } } })
      rendre()
      expect(await screen.findByTestId('releve-anciennes')).toHaveTextContent('Relevé enregistré avant la mise à jour — à vérifier')
      expect(api.enregistrerReleve).not.toHaveBeenCalled()
      fireEvent.click(screen.getByTestId('releve-anciennes-envoyer'))
      await waitFor(() => expect(api.enregistrerReleve).toHaveBeenCalledTimes(1))
      const [calepinage, corps, options] = api.enregistrerReleve.mock.calls[0]
      expect([calepinage, corps]).toEqual(['1', CORPS])
      expect(options.idempotencyKey).toEqual(expect.any(String))
      await waitFor(() => expect(screen.queryByTestId('releve-anciennes')).toBeNull())
      expect((await anciennesEnFile('1')).releve).toBe(false)
    })

    it('« Supprimer » le retire sans rien envoyer', async () => {
      await garderAncien()
      rendre()
      await screen.findByTestId('releve-anciennes')
      fireEvent.click(screen.getByTestId('releve-anciennes-supprimer'))
      await waitFor(() => expect(screen.queryByTestId('releve-anciennes')).toBeNull())
      expect((await anciennesEnFile('1')).releve).toBe(false)
      expect(api.enregistrerReleve).not.toHaveBeenCalled()
      expect(api.corrigerReleve).not.toHaveBeenCalled()
    })

    it('sans session connue (démarrage), rien n’est proposé, envoyé ni retiré', async () => {
      await garderAncien()
      store.dispatch(logout())
      expect(await anciennesEnFile('1')).toEqual({ releve: false, photos: 0 })
      await supprimerAnciennes('1')
      expect(await rejouerReleve('1')).toMatchObject({ envoye: false, restantes: 0 })
      connecter(1)
      expect((await anciennesEnFile('1')).releve).toBe(true) // toujours là, la session revenue
    })
  })

  it('juste après « Se connecter » (store = { username } seul, /auth/me/ pas revenu) : le relevé gardé est bien le sien', async () => {
    // Login.jsx / SessionProvider.jsx posent `{ username }` ; /auth/me/ (sans attendre) peut ne jamais revenir hors ligne.
    store.dispatch(setCredentials({ user: { username: 'alice' } }))
    await mettreReleveEnFile('1', { corps: CORPS })
    expect(await releveEnAttente('1')).toBe(true)
    expect(await anciennesEnFile('1')).toEqual({ releve: false, photos: 0 }) // jamais rangé « avant la mise à jour »
    store.dispatch(setCredentials({ user: { username: 'bruno' } }))
    expect(await releveEnAttente('1')).toBe(false)
    store.dispatch(setCredentials({ user: { id: 1, username: 'alice' } })) // /auth/me/ revenu
    api.enregistrerReleve.mockResolvedValueOnce({ data: { releve: { id: 40 } } })
    expect(await rejouerReleve('1')).toMatchObject({ envoye: true, restantes: 0 })
  })

  it('pan et mesures gardés par A hors ligne : B ne les relit ni ne les rejoue ; A reconnecté, son pan part UNE fois', async () => {
    connecter(1)
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-pente-bouton'))
    await screen.findByTestId('releve-pente-main')
    enLigne = false
    taper('releve-longueur', '11')
    taper('releve-pente-main', '18')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('La pente du toit partira avec lui.'))
    cleanup()
    connecter(2)
    enLigne = true
    rendre()
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(screen.getByTestId('releve-longueur')).not.toHaveValue('11')
    expect(screen.queryByTestId('releve-envois')?.textContent ?? '').not.toContain('Pente du toit')
    expect(api.enregistrerSectionLayout).not.toHaveBeenCalled()
    cleanup()
    connecter(1)
    rendre()
    await waitFor(() => expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(api.enregistrerSectionLayout.mock.calls[0][1].champs.pitchDeg).toBe(18)
  })

  it('la déconnexion retire du téléphone les mesures tapées : le même utilisateur reconnecté ne les relit pas', async () => {
    connecter(1)
    rendre()
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    taper('releve-longueur', '9,5')
    cleanup()
    emitAuthLogout()
    connecter(1)
    rendre()
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('releve-longueur')).not.toHaveValue('9,5')
    expect(screen.queryByTestId('releve-note-hors-ligne')).toBeNull()
  })

  it('la purge centrale connaît les types de CETTE file (photos et relevé)', () => {
    expect(TYPES_BINAIRES_VIDES_A_LA_DECONNEXION).toEqual(
      expect.arrayContaining([OP_PHOTO_CALEPINAGE, OP_RELEVE_CALEPINAGE]))
  })
})

describe('ACAL1974 — une photo hors ligne n’est jamais « refusée » sur une réponse passagère du serveur', () => {
  const PHOTO = { arrayBuffer: async () => new ArrayBuffer(3), name: 'drone.jpg', type: 'image/jpeg' }
  const CHAMPS = { genre: 'drone', prise_le: '2026-11-20' }
  let reel
  beforeEach(async () => {
    reel = await vi.importActual('../fileEnvoiPhotos') // la VRAIE file des photos (simulée dans le reste du fichier)
    api.ajouterPhoto = vi.fn()
    enLigne = false
    expect(await reel.deposerOuMettreEnFile('1', PHOTO, CHAMPS)).toEqual({ enFile: true })
    enLigne = true
  })

  it('502 puis 401 au rejeu : la photo reste en file, rien n’est dit refusé ; la réponse normale suivante l’envoie', async () => {
    for (const status of [502, 401]) {
      api.ajouterPhoto.mockRejectedValueOnce({ response: { status, data: {} } })
      expect(await reel.rejouerFile('1')).toEqual({ envoyees: 0, refusees: [], anciennes: [], restantes: 1 })
    }
    api.ajouterPhoto.mockResolvedValueOnce({ data: { id: 7 } })
    expect(await reel.rejouerFile('1')).toEqual({ envoyees: 1, refusees: [], anciennes: [], restantes: 0 })
    expect(api.ajouterPhoto).toHaveBeenCalledTimes(3)
  })

  it('un vrai refus (400) retire la photo de la file et le dit', async () => {
    api.ajouterPhoto.mockRejectedValueOnce({ response: { status: 400, data: { photo: ['Format refusé.'] } } })
    const r = await reel.rejouerFile('1')
    expect(r.envoyees).toBe(0)
    expect(r.refusees).toHaveLength(1)
    expect(r.refusees[0].genre).toBe('drone')
    expect(r.restantes).toBe(0)
  })

  it('400 au rejeu, à l’écran : la tuile ne dit plus « en attente d’envoi » mais le refus, et le compteur la retire', async () => {
    api.photos.mockResolvedValue({ data: { photos: [] } })
    file.genresEnAttente.mockResolvedValue(['drone'])
    file.compterEnAttente.mockResolvedValue(1)
    enLigne = false
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-photo-drone-etat')).toHaveTextContent('en attente d’envoi'))
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
    file.rejouerFile.mockResolvedValueOnce({ envoyees: 0, refusees: [{ message: 'Format refusé.', genre: 'drone' }], restantes: 0 })
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-photo-drone-etat')).toHaveTextContent('refusée : à reprendre'))
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('0 sur 3')
    expect(screen.getByTestId('releve-photo-drone').querySelector('input[type="file"]')).not.toBeNull()
    expect(screen.getByTestId('releve-photos-erreur')).toHaveTextContent('Format refusé.')
  })
})

describe('ACAL1836 — le relevé sur la maquette v2 : la carte du toit, les cotes reprises, la feuille', () => {
  // Un toit RECTANGLE créé 12,4 × 8,6 m (sommets servis en [lng, lat] autour de Casablanca).
  const rectangle = () => {
    const repere = creerRepere({ origine_lnglat: [-7.6, 33.5], ordre: 'lnglat' })
    return [[0, 0], [12.4, 0], [12.4, 8.6], [0, 8.6]].map(([x, y]) => metresVersLngLat(repere, { x, y }))
  }
  const avecToit = (vertices) => api.layout.mockResolvedValue({
    data: { roof_layout: { zones: [{ ...ZONE, id: 'z1', vertices }] }, empreinte_document: 'emp-1' },
  })

  it('L93 (ACAL1836) — la vue du ciel passe sous le contour doré, calée sur le toit ; une tuile perdue rend le schéma', async () => {
    carte.mockResolvedValue({ data: { available: true, maptilerKey: 'cle-essai' } })
    avecToit(rectangle())
    rendre()
    const plan = () => within(screen.getByTestId('releve-carte-toit')).getByTestId('client-plan')
    await waitFor(() => expect(plan().querySelectorAll('image').length).toBeGreaterThan(0))
    expect(carte).toHaveBeenCalledWith('/ventes/roof-config/')
    const images = [...plan().querySelectorAll('image')]
    expect(images.length).toBeLessThanOrEqual(4)
    expect(images[0].getAttribute('href')).toMatch(/^https:\/\/api\.maptiler\.com\/tiles\/satellite-v2\/19\/\d+\/\d+\.jpg\?key=cle-essai$/)
    expect(plan().querySelectorAll('.cal-client-poignee')).toHaveLength(4)
    expect(screen.getByTestId('releve-credit-carte')).toHaveTextContent('© MapTiler © OpenStreetMap')
    // M2 — le réseau tombe : la vue déjà obtenue reste sous le toit.
    enLigne = false
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(plan().querySelectorAll('image')).toHaveLength(images.length)
    fireEvent.error(images[0])
    await waitFor(() => expect(plan().querySelector('image')).toBeNull())
    expect(screen.queryByTestId('releve-credit-carte')).toBeNull()
    carte.mockRejectedValue(new Error('sans carte'))
  })

  it('L93 (ACAL1836) — les tuiles se posent à leurs coordonnées : le coin du toit tombe au même endroit que son pixel de tuile', () => {
    const sommet = rectangle()[0]
    const plan = { origine: sommet, minX: 0, maxX: 12.4, minY: 0, maxY: 8.6 }
    const tuiles = tuilesDuCiel(plan, 'k')
    const n = 2 ** 19
    const [xt, yt] = [((sommet[0] + 180) / 360) * n, ((1 - Math.asinh(Math.tan((sommet[1] * Math.PI) / 180)) / Math.PI) / 2) * n]
    const dessous = tuiles.find((t) => t.url.includes(`/19/${Math.floor(xt)}/${Math.floor(yt)}.jpg`))
    expect(dessous.x + (xt % 1) * dessous.largeur).toBeCloseTo(0, 1) // l'origine du plan, en mètres
    expect(dessous.y - (yt % 1) * dessous.hauteur).toBeCloseTo(0, 1)
    // tout le plan et son tour sont couverts
    expect(Math.min(...tuiles.map((t) => t.x))).toBeLessThan(-10)
    expect(Math.max(...tuiles.map((t) => t.x + t.largeur))).toBeGreaterThan(22)
    expect(tuilesDuCiel(plan, null)).toBeNull()
  })

  it('un toit rectangle déjà créé préremplit Longueur et Largeur, DITES « reprises du toit » ; jamais envoyées comme mesures (T4-X8-001)', async () => {
    avecToit(rectangle())
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-longueur')).toHaveValue('12,4'))
    expect(screen.getByTestId('releve-largeur')).toHaveValue('8,6')
    expect(screen.getByTestId('releve-cotes-reprises')).toHaveTextContent('Cotes reprises du toit dessiné, jamais mesurées')
    // ACAL1836 — la mention se LIT sans toucher (`toBeVisible` refuse un texte replié dans un <details> fermé), et aucun « ? »
    // pour un toit à un seul pan.
    expect(screen.getByTestId('releve-cotes-reprises')).toBeVisible()
    expect(screen.queryByTestId('releve-cotes-explication')).toBeNull()
    // La carte du toit porte le plan servi et les mêmes cotes en pilules.
    expect(within(screen.getByTestId('releve-carte-toit')).getByTestId('client-plan')).toBeInTheDocument()
    expect(screen.getByTestId('releve-cote-longueur')).toHaveTextContent('12,4')
    expect(screen.getByTestId('releve-cote-largeur')).toHaveTextContent('8,6')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    expect(api.corrigerReleve.mock.calls[0][2].chaines).toEqual([])
    await waitFor(() => expect(screen.getByTestId('releve-message'))
      .toHaveTextContent('Longueur et largeur reprises du toit dessiné : non envoyées comme mesures.'))
  })

  it('une saisie remplace la reprise (et la note disparaît) ; un champ vidé reste vide ; un contour non rectangle ne reprend rien', async () => {
    avecToit(rectangle())
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-longueur')).toHaveValue('12,4'))
    taper('releve-longueur', '12,6')
    // Lot 90 — l'autre cote reste reprise tant qu'elle n'est pas retapée : la mention la nomme, elle seule.
    expect(screen.getByTestId('releve-cotes-reprises')).toHaveTextContent('Largeur reprise du toit dessiné, jamais mesurée')
    taper('releve-largeur', '')
    expect(screen.queryByTestId('releve-cotes-reprises')).toBeNull()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    expect(api.corrigerReleve.mock.calls[0][2].chaines).toEqual([
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 12.6 }] },
    ])
    cleanup()
    avecToit([[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001]]) // triangle
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.layout).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('releve-longueur')).toHaveValue('')
    expect(screen.queryByTestId('releve-cotes-reprises')).toBeNull()
  })

  /* ACAL1836 (preuves R89) — un toit 12,4 × 8,6 fait de DEUX pans 12,4 × 4,3 : la largeur reprise était celle d'UN pan
     (4,3) à côté du contour entier. Les cotes se lisent sur TOUS les pans, et chaque pan est nommé avec les siennes. */
  const pan = (x0, y0, x1, y1) => {
    const repere = creerRepere({ origine_lnglat: [-7.6, 33.5], ordre: 'lnglat' })
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => metresVersLngLat(repere, { x, y }))
  }
  const DEUX_PANS = [
    { id: 'n', label: 'Pan nord', vertices: pan(0, 4.3, 12.4, 8.6) },
    { id: 's', label: 'Pan sud', vertices: pan(0, 0, 12.4, 4.3) },
  ]

  it('la fonction pure : un toit à deux pans donne les cotes du toit ENTIER et celles de chaque pan nommé', () => {
    expect(cotesDuToit(DEUX_PANS)).toEqual({
      Longueur: 12.4, Largeur: 8.6,
      pans: [{ nom: 'Pan nord', Longueur: 12.4, Largeur: 4.3 }, { nom: 'Pan sud', Longueur: 12.4, Largeur: 4.3 }],
    })
    // Un toit en L (deux pans qui ne forment pas un rectangle) : aucune cote d'ensemble inventée, chaque pan garde les siennes.
    const enL = cotesDuToit([{ id: 'a', vertices: pan(0, 0, 12.4, 4.3) }, { id: 'b', vertices: pan(0, 4.3, 5, 8.6) }])
    expect(enL).toEqual({
      Longueur: null, Largeur: null,
      pans: [{ nom: 'Pan 1', Longueur: 12.4, Largeur: 4.3 }, { nom: 'Pan 2', Longueur: 5, Largeur: 4.3 }],
    })
    // Un seul pan rectangle : inchangé (ses cotes sont celles du toit).
    expect(cotesDuToit([{ id: 'z1', label: 'Pan sud', vertices: rectangle() }])).toMatchObject({ Longueur: 12.4, Largeur: 8.6 })
  })

  /* Décision du fondateur du 15/12/2026 : un jour de 10 cm OU MOINS entre deux pans est jointif pour la cote d'ensemble. */
  it('un jour de 5 cm ou de 10 cm entre deux pans n’est pas compté dans la cote d’ensemble ; 11 cm, il l’est comme avant', () => {
    const avecJour = (jour) => [
      { id: 'n', label: 'Pan nord', vertices: pan(0, 4.3 + jour, 12.4, 8.6 + jour) },
      { id: 's', label: 'Pan sud', vertices: pan(0, 0, 12.4, 4.3) },
    ]
    expect(JOUR_JOINTIF_MAX_M).toBe(0.1)
    expect(cotesDuToit(avecJour(0.05))).toMatchObject({ Longueur: 12.4, Largeur: 8.6 })
    expect(cotesDuToit(avecJour(0.1))).toMatchObject({ Longueur: 12.4, Largeur: 8.6 })
    expect(cotesDuToit(avecJour(0.11))).toMatchObject({ Longueur: 12.4, Largeur: 8.7 })
    // Les cotes de chaque pan ne bougent pas.
    expect(cotesDuToit(avecJour(0.1)).pans).toEqual([
      { nom: 'Pan nord', Longueur: 12.4, Largeur: 4.3 }, { nom: 'Pan sud', Longueur: 12.4, Largeur: 4.3 },
    ])
    // Le jour peut aussi séparer les pans dans le sens de la longueur.
    const enLongueur = (jour) => [
      { id: 'o', vertices: pan(0, 0, 6.2, 8.6) }, { id: 'e', vertices: pan(6.2 + jour, 0, 12.4 + jour, 8.6) },
    ]
    expect(cotesDuToit(enLongueur(0.1))).toMatchObject({ Longueur: 12.4, Largeur: 8.6 })
    expect(cotesDuToit(enLongueur(0.11))).toMatchObject({ Longueur: 12.5, Largeur: 8.6 })
  })

  it('l’écran : un toit à deux pans reprend 12,4 × 8,6 et nomme les cotes de chaque pan', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: DEUX_PANS }, empreinte_document: 'emp-1' } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-longueur')).toHaveValue('12,4'))
    expect(screen.getByTestId('releve-largeur')).toHaveValue('8,6')
    expect(screen.getByTestId('releve-cote-largeur')).toHaveTextContent('8,6')
    // Lot 90 — le détail pan par pan reste replié derrière « ? » ; la mention, elle, est visible sans l'ouvrir.
    expect(screen.getByTestId('releve-cotes-pans')).not.toBeVisible()
    expect(screen.getByTestId('releve-cotes-reprises')).toBeVisible()
    const pans = screen.getByTestId('releve-cotes-pans')
    expect(pans).toHaveTextContent('Pan nord : 12,4 × 4,3 m')
    expect(pans).toHaveTextContent('Pan sud : 12,4 × 4,3 m')
  })

  /* D-ACAL-228 — un toit dont AUCUN pan n'est un rectangle : une phrase dit ce qui manque et pourquoi, jamais un bloc vide. */
  it('un toit sans aucun pan rectangulaire dit pourquoi aucune cote n’est reprise ; un toit rectangulaire ou sans pan ne le dit pas', async () => {
    const trapeze = (() => {
      const repere = creerRepere({ origine_lnglat: [-7.6, 33.5], ordre: 'lnglat' })
      return [[0, 0], [12, 0], [10, 6], [2, 6]].map(([x, y]) => metresVersLngLat(repere, { x, y }))
    })()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [
      { ...ZONE, id: 'z1', label: 'Pan nord', vertices: trapeze }, { ...ZONE, id: 'z2', label: 'Pan sud', vertices: trapeze },
    ] }, empreinte_document: 'emp-1' } })
    rendre()
    const phrase = await screen.findByTestId('releve-cotes-aucun-rectangle')
    expect(phrase).toHaveTextContent('Aucune cote reprise du toit dessiné')
    expect(phrase).toHaveTextContent('les cotes ne sont données que pour les pans rectangulaires')
    expect(screen.getByTestId('releve-longueur')).toHaveValue('')
    expect(screen.queryByTestId('releve-cotes-pans')).toBeNull()
    cleanup()
    avecToit(rectangle())
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-longueur')).toHaveValue('12,4'))
    expect(screen.queryByTestId('releve-cotes-aucun-rectangle')).toBeNull()
    cleanup()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'emp-1' } })
    rendre()
    await screen.findByTestId('releve-projet')
    expect(screen.queryByTestId('releve-cotes-aucun-rectangle')).toBeNull()
  })

  /* Les cotes viennent du plan vu du dessus (projection horizontale), pas de la longueur sur la pente : l'écran le dit. */
  it('les cotes reprises du toit dessiné disent qu’elles sont vues de dessus (reprise seule, liste pan par pan, toit sans rectangle)', async () => {
    avecToit(rectangle())
    rendre()
    expect(await screen.findByTestId('releve-cotes-reprises')).toHaveTextContent('jamais mesurées (vues de dessus).')
    cleanup()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: DEUX_PANS }, empreinte_document: 'emp-1' } })
    rendre()
    expect(await screen.findByTestId('releve-cotes-pans')).toHaveTextContent('Cotes du toit dessiné, pan par pan (cotes vues de dessus, pas la longueur sur la pente)')
    cleanup()
    avecToit([[-7.6, 33.5], [-7.5999, 33.5], [-7.5999, 33.5001], [-7.6, 33.5002]])
    rendre()
    expect(await screen.findByTestId('releve-cotes-aucun-rectangle')).toHaveTextContent('(vues de dessus)')
  })

  /* P89-2 — le toit de l'atelier (12,4 × 8,6) était dessiné sous les cotes du relevé (12,6 × 8,1). */
  it('P89-2 — le dessin est à l’échelle des cotes relevées ; un toit dessiné debout porte sa longueur sur son grand côté', async () => {
    const boite = () => {
      const pts = screen.getByTestId('client-plan').querySelector('.cal-client-pan').getAttribute('points').split(' ').map((p) => p.split(',').map(Number))
      const cote = (i) => Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i]))
      return [cote(0), cote(1)]
    }
    api.releve.mockResolvedValue({ data: { releves: [{ ...RELEVE_COURANT, chaines: [
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 12.6 }] },
      { nom: 'Largeur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Largeur', valeur: 8.1 }] },
    ] }], releve_courant_id: 9 } })
    avecToit(rectangle())
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-cote-longueur')).toHaveTextContent('12,6'))
    await screen.findByTestId('client-plan')
    expect(screen.getByTestId('releve-cote-largeur')).toHaveTextContent('8,1')
    expect(boite()[0]).toBeCloseTo(12.6, 2)
    expect(boite()[1]).toBeCloseTo(8.1, 2)
    // Une seule des deux cotes connue : le plan de l'atelier reste, sans une cote qui n'est pas la sienne.
    taper('releve-largeur', '')
    expect(boite()[0]).toBeCloseTo(12.4, 1)
    expect(screen.queryByTestId('releve-cote-longueur')).toBeNull()
    cleanup()
    api.releve.mockResolvedValue({ data: { releves: [RELEVE_COURANT], releve_courant_id: 9 } })
    avecToit(pan(0, 0, 8.6, 12.4))
    rendre()
    expect(await screen.findByTestId('releve-cote-longueur')).toHaveClass('cal-tel-cote-largeur') // à droite, contre le côté vertical
    expect(screen.getByTestId('releve-cote-largeur')).toHaveClass('cal-tel-cote-longueur')
  })

  it('L93K-1836-1 — les cotes suivent le bord du toit dessiné : à 23 px sur un toit étroit comme sur la maquette', () => {
    const cadre = { left: 0, top: 0, width: 390, height: 270 }
    const pan = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top })
    // La maquette (toit de 12,4 × 8,6 m) : « 12,4 m » à y 88, « 8,6 m » à x 290, y 138.
    expect(placesDesCotes(cadre, [pan(123, 99, 267, 199)])).toEqual({ longueur: { top: 88, left: 191 }, largeur: { top: 138, left: 290, right: 'auto' } })
    // Toit étroit et haut, deux pans : le bord est celui de l'ENSEMBLE ; jamais sous l'en-tête (y 74).
    expect(placesDesCotes(cadre, [pan(164, 149, 226, 218), pan(164, 80, 226, 149)])).toEqual({ longueur: { top: 74, left: 191 }, largeur: { top: 138, left: 249, right: 'auto' } })
    // Toit large : la cote reste entière dans la carte. Rien de mesurable (caché) : la place de la feuille de style.
    expect(placesDesCotes(cadre, [pan(20, 100, 370, 200)]).largeur.left).toBe(318)
    expect(placesDesCotes(cadre, [pan(0, 0, 0, 0)])).toBeNull()
  })

  it('L93K-1836-1 — l’écran pose les deux cotes à ces places', async () => {
    const boites = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function lire() {
      const [left, top, right, bottom] = this.classList.contains('cal-client-pan') ? [164, 85, 226, 218] : [0, 0, 390, 270]
      return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top }
    })
    try {
      api.releve.mockResolvedValue({ data: { releves: [RELEVE_COURANT], releve_courant_id: 9 } })
      avecToit(pan(0, 0, 8.6, 12.4))
      rendre()
      await waitFor(() => expect(screen.getByTestId('releve-cote-longueur')).toHaveStyle({ left: '249px', top: '141px' })) // debout : à droite
      expect(screen.getByTestId('releve-cote-largeur')).toHaveStyle({ left: '191px', top: '74px' })
    } finally { boites.mockRestore() }
  })

  it('ACAL1836 (M2) — corriger 12,4 en 12,5 garde le toit et ses panneaux ; le « ? » est dans la ligne du titre « Mesures »', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: DEUX_PANS }, empreinte_document: 'emp-1' } })
    rendre()
    await screen.findByTestId('client-plan')
    expect(within(screen.getByTestId('releve-cotes-explication')).getByRole('heading', { name: 'Mesures' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: 'Mesures' })).toHaveLength(1)
    const repere = { Longueur: 12.4, Largeur: 8.6 }
    const plan = { minX: 0, maxX: 12.4, minY: 0, maxY: 8.6, modules: [[]] }
    expect(dessinDuReleve({ plan, cotesToit: repere, longueur: '12.5', largeur: '8.6' })).toMatchObject({ plan, source: 'atelier', montrerLongueur: true, montrerLargeur: true })
    expect(dessinDuReleve({ plan, cotesToit: repere, longueur: '14', largeur: '8.6' }).source).toBe('releve')
  })

  it('une mesure déjà relevée prime sur le toit dessiné', async () => {
    api.releve.mockResolvedValue({ data: { releves: [{ ...RELEVE_COURANT, chaines: [
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 13.1 }] },
    ] }], releve_courant_id: 9 } })
    avecToit(rectangle())
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-largeur')).toHaveValue('8,6'))
    expect(screen.getByTestId('releve-longueur')).toHaveValue('13,1')
  })

  it('la poignée réduit puis agrandit la feuille (aria-expanded), sans rien perdre', async () => {
    rendre()
    const poignee = await screen.findByTestId('releve-poignee')
    expect(poignee).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(poignee)
    expect(poignee).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('cal-releve')).toHaveAttribute('data-feuille-reduite', '1')
    expect(screen.getByTestId('releve-terminer')).toBeInTheDocument()
    fireEvent.click(poignee)
    expect(screen.getByTestId('cal-releve')).not.toHaveAttribute('data-feuille-reduite')
  })

  it('« Photos » dit N sur M avec un trait par genre servi (M = 3), pris = or', async () => {
    rendre()
    expect(await screen.findByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
    const traits = [...screen.getByRole('progressbar', { name: 'Photos prises' }).querySelectorAll('.cal-tel-barre-trait')]
    expect(traits).toHaveLength(3)
    expect(traits.filter((t) => t.hasAttribute('data-fait'))).toHaveLength(1)
  })

  it('la feuille : arrondie en haut (26 px), l’en-tête flotte, l’action fait 54 px — lus dans la feuille de style', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '56-coque-responsive.css']
      .map((f) => readFileSync(resolve(process.cwd(), `src/styles/calepinage/${f}`), 'utf8')).join('\n')
    document.head.appendChild(style)
    try {
      rendre()
      await screen.findByTestId('releve-projet')
      expect(getComputedStyle(document.querySelector('.cal-tel-feuille')).borderRadius).toBe('26px 26px 0 0')
      expect(getComputedStyle(document.querySelector('.cal-tel-entete')).position).toBe('absolute')
      expect(getComputedStyle(screen.getByTestId('releve-terminer')).height).toBe('54px')
    } finally { style.remove() }
  })
})

describe('Relevé de visite — la pente est celle du PAN, lue comme l’atelier la lit', () => {
  const avecZone = (zone) => api.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ ...ZONE, ...zone }] }, empreinte_document: 'emp-1' } })

  it('un pan « Toit plat » (pitchDeg 22 de panVierge, tables à 10°) se dit « Toit plat », jamais « 22° »', async () => {
    avecZone({ roofType: 'flat', pitchDeg: 22, geometry: { tiltDeg: 10 } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('Toit plat'))
    expect(screen.getByTestId('releve-pente-valeur').textContent).not.toMatch(/22|10/)
    expect(screen.getByTestId('releve-pente-bouton')).toHaveTextContent('Mesurer')
  })

  it('lot 69 (ACAL1313) — un pan « Toit plat » n’a pas de pente à mesurer : bouton inactif, phrase dite, rien écrit sur le pan', async () => {
    avecZone({ roofType: 'flat', pitchDeg: 22 })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('Toit plat'))
    expect(screen.getByTestId('releve-pente-bouton')).toBeDisabled()
    expect(screen.getByTestId('releve-pente-aide')).toHaveTextContent('Toit plat : ce pan n’a pas de pente à saisir.')
    expect(screen.queryByTestId('releve-pente-main')).toBeNull()
  })

  it('un pan en pente sans provenance : « à confirmer » + l’aide « valeur de départ » ; tapée = « saisie à la main »', async () => {
    avecZone({ roofType: 'pitched', pitchDeg: 22 })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('22° · valeur de départ, à confirmer'))
    expect(screen.queryByTestId('releve-pente-aide')).toBeNull() // sur la ligne de la valeur, comme la maquette (L92M)
    cleanup()
    avecZone({ roofType: 'pitched', pitchDeg: 18, pitchSource: { mode: 'degres', degres: 18 } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('18° · saisie à la main'))
    cleanup()
    avecZone({ roofType: 'pitched', pitchDeg: 24, pitchSource: { mode: 'degres', degres: 24, provenance: 'telephone' } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-pente-valeur')).toHaveTextContent('24° mesurée'))
    expect(screen.getByTestId('releve-pente-bouton')).toHaveTextContent('Mesurer encore')
  })

  it('la ligne projet : le client servi — la ville ; sans rattachement, le nom du calepinage', async () => {
    api.get.mockResolvedValue({ data: { nom: 'Calepinage 9', client: null, lead: null } })
    rendre()
    expect(await screen.findByTestId('releve-projet')).toHaveTextContent(/^Calepinage 9$/)
  })
})

describe('T4-U4-020..023 — ce qui est tapé n’est jamais perdu, l’écran dit où en est chaque envoi', () => {
  const ouvrirSaisiesMain = async () => {
    await waitFor(() => expect(screen.getByTestId('releve-pente-bouton')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('releve-pente-bouton'))
    await screen.findByTestId('releve-pente-main')
    fireEvent.click(screen.getByTestId('releve-orientation-bouton'))
    await screen.findByTestId('releve-azimut-main')
  }

  it('U4-020 : pente et orientation tapées hors ligne partent au retour du réseau, avec le relevé ; la phrase est accordée', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    await ouvrirSaisiesMain()
    enLigne = false
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    taper('releve-longueur', '9,8')
    taper('releve-largeur', '6,4')
    taper('releve-pente-main', '18')
    taper('releve-azimut-main', '170')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message'))
      .toHaveTextContent('Relevé gardé sur cet appareil : il partira au retour du réseau. La pente et l’orientation du toit partiront avec lui.'))
    expect(api.enregistrerSectionLayout).not.toHaveBeenCalled()
    expect(screen.getByTestId('releve-envois')).toHaveTextContent('Pente et orientation du toit : en attente')
    expect(screen.getByTestId('releve-envois')).toHaveTextContent('Relevé : en attente')

    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(api.enregistrerSectionLayout.mock.calls[0][1]).toEqual({
      cle: 'zones', zone_id: 'z1', base_empreinte: 'emp-1',
      champs: {
        pitchDeg: 18, pitchSource: { mode: 'degres', degres: 18 },
        facingAzimuthDeg: 170, facingManual: true, facingAzimuthSource: 'saisie', facingAzimuthPrecisionDeg: null,
      },
    })
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('releve-envois')).toHaveTextContent('Pente et orientation du toit : envoyées'))
    expect(screen.getByTestId('releve-envois')).toHaveTextContent('Relevé : envoyé')
  })

  it('U4-020 : le pan en attente survit au rechargement hors ligne et part à l’ouverture suivante en ligne', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await ouvrirSaisiesMain()
    enLigne = false
    taper('releve-pente-main', '18')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('La pente du toit partira avec lui.'))
    cleanup()
    enLigne = true
    rendre()
    await waitFor(() => expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(api.enregistrerSectionLayout.mock.calls[0][1].champs.pitchDeg).toBe(18)
  })

  it.each([
    ['la pente seule', '', 0],
    ['la pente et l’orientation', '170', 1],
  ])('lot 69 — pente gardée hors ligne (%s), toit devenu plat : la pente est écartée et dite, jamais « enregistrée »', async (_cas, azimut, ecritures) => {
    rendre()
    await screen.findByTestId('releve-projet')
    await ouvrirSaisiesMain()
    enLigne = false
    taper('releve-pente-main', '18')
    if (azimut) taper('releve-azimut-main', azimut)
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('partir'))
    cleanup()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ ...ZONE, roofType: 'flat' }] }, empreinte_document: 'emp-2' } })
    enLigne = true
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Toit plat : aucune pente à enregistrer.'))
    expect(screen.getByTestId('releve-message').textContent).not.toMatch(/Pente[^.]*enregistrée/)
    await waitFor(() => expect(api.enregistrerSectionLayout).toHaveBeenCalledTimes(ecritures))
    for (const [, corps] of api.enregistrerSectionLayout.mock.calls) expect(Object.keys(corps.champs)).not.toContain('pitchDeg')
    await waitFor(() => expect(screen.getByTestId('releve-message').textContent).toContain(azimut ? 'Orientation du toit enregistrée.' : 'aucune pente'))
  })

  it('EZ16 : stockage du téléphone indisponible — l’écran le dit au lieu de promettre que les mesures sont gardées', async () => {
    const refus = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
    try {
      rendre()
      await screen.findByTestId('releve-projet')
      await waitFor(() => expect(api.releve).toHaveBeenCalled())
      expect(screen.queryByTestId('releve-stockage-indisponible')).toBeNull()
      taper('releve-longueur', '9,5')
      expect(await screen.findByTestId('releve-stockage-indisponible'))
        .toHaveTextContent('Cet appareil ne peut pas garder vos mesures : terminez le relevé tant que vous avez du réseau.')
    } finally {
      refus.mockRestore()
    }
  })

  it('U4-022 : en ligne, les mesures tapées sont gardées sur le téléphone, dites telles, et relues à la réouverture', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    taper('releve-longueur', '9,5')
    taper('releve-largeur', '6,2')
    expect(screen.getByTestId('releve-note-hors-ligne'))
      .toHaveTextContent('2 mesures gardées sur ce téléphone : elles s’enregistrent avec « Terminer le relevé ».')
    cleanup()
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('releve-longueur')).toHaveValue('9,5')
    expect(screen.getByTestId('releve-largeur')).toHaveValue('6,2')
    // Terminé en ligne : le serveur les a prises, le brouillon est retiré.
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé corrigé.'))
    expect(screen.queryByTestId('releve-note-hors-ligne')).toBeNull()
  })

  it('U4-021 : après l’envoi, la tuile et le compteur suivent ce que le serveur a ; l’étiquette en attente est lisible', async () => {
    file.deposerOuMettreEnFile.mockResolvedValue({ enFile: true })
    rendre()
    expect(await screen.findByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
    enLigne = false
    file.compterEnAttente.mockResolvedValue(1)
    const entree = screen.getByTestId('releve-photo-oblique').querySelector('input[type="file"]')
    await act(async () => { fireEvent.change(entree, { target: { files: [new File(['x'], 'o.jpg', { type: 'image/jpeg' })] } }) })
    await waitFor(() => expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('2 sur 3'))
    expect(screen.getByTestId('releve-photo-oblique-etat')).toHaveTextContent('à envoyer')
    expect(screen.getByTestId('releve-photo-oblique')).toHaveTextContent('Oblique (aérienne)')

    let servir
    api.photos.mockImplementationOnce(() => new Promise((r) => { servir = r }))
    file.rejouerFile.mockResolvedValue({ envoyees: 1, refusees: [], restantes: 0 })
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-photo-oblique-etat')).toHaveTextContent('envoyée'))
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('2 sur 3') // jamais « 1 sur 3 » pendant la relecture
    await act(async () => { servir({ data: { photos: [{ id: 5, genre: 'drone', url: '/a/5/' }, { id: 6, genre: 'oblique', url: '/a/6/' }] } }) })
    await waitFor(() => expect(screen.getByTestId('releve-photo-oblique').querySelector('img')).not.toBeNull())
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('2 sur 3')
  })

  it('Lot 69 : une photo envoyée après plus de 20 h en file porte la mention « ajouté il y a plus de 20 heures », une récente non', async () => {
    file.deposerOuMettreEnFile.mockResolvedValue({ enFile: true })
    rendre()
    expect(await screen.findByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
    enLigne = false
    file.compterEnAttente.mockResolvedValue(1)
    const entree = screen.getByTestId('releve-photo-oblique').querySelector('input[type="file"]')
    await act(async () => { fireEvent.change(entree, { target: { files: [new File(['x'], 'o.jpg', { type: 'image/jpeg' })] } }) })
    await waitFor(() => expect(screen.getByTestId('releve-photo-oblique-etat')).toHaveTextContent('à envoyer'))
    expect(screen.queryByTestId('releve-photo-oblique-ancienne')).toBeNull()
    file.rejouerFile.mockResolvedValue({ envoyees: 1, refusees: [], anciennes: ['oblique'], restantes: 0 })
    api.photos.mockResolvedValue({ data: { photos: [{ id: 5, genre: 'drone', url: '/a/5/' }, { id: 6, genre: 'oblique', url: '/a/6/' }] } }) // le serveur a pris la photo
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByTestId('releve-photo-oblique-ancienne')).toHaveTextContent('ajouté il y a plus de 20 heures — vérifiez après l’envoi qu’il n’apparaît pas deux fois')
  })

  it('ACAL1313 : sans pan dessiné, la zone de la carte le dit au lieu de rester un rectangle vide ; avec un pan, le message disparaît', async () => {
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'emp-0' } })
    rendre()
    const vide = await screen.findByTestId('releve-carte-vide')
    expect(vide).toHaveTextContent('Aucun toit dessiné pour l’instant')
    expect(within(screen.getByTestId('releve-carte-toit')).queryByTestId('client-plan')).toBeNull()
    cleanup()
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [ZONE] }, empreinte_document: 'emp-1' } })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(within(screen.getByTestId('releve-carte-toit')).getByTestId('client-plan')).toBeInTheDocument())
    expect(screen.queryByTestId('releve-carte-vide')).toBeNull()
  })

  it('ACAL1836 : une photo gardée hors ligne montre sa vignette (l’image locale) et la marque « à envoyer »', async () => {
    const avant = { c: URL.createObjectURL, r: URL.revokeObjectURL }
    URL.createObjectURL = vi.fn(() => 'blob:vignette-oblique')
    URL.revokeObjectURL = vi.fn()
    try {
      file.deposerOuMettreEnFile.mockResolvedValue({ enFile: true })
      rendre()
      expect(await screen.findByTestId('releve-photos-compte')).toHaveTextContent('1 sur 3')
      enLigne = false
      file.compterEnAttente.mockResolvedValue(1)
      const entree = screen.getByTestId('releve-photo-oblique').querySelector('input[type="file"]')
      await act(async () => { fireEvent.change(entree, { target: { files: [new File(['x'], 'o.jpg', { type: 'image/jpeg' })] } }) })
      const vignette = await screen.findByTestId('releve-photo-oblique-vignette')
      expect(vignette).toHaveAttribute('src', 'blob:vignette-oblique')
      expect(screen.getByTestId('releve-photo-oblique-etat')).toHaveTextContent('à envoyer')
      expect(screen.getByTestId('releve-photo-oblique')).toHaveTextContent('Oblique (aérienne)')
      expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('2 sur 3')
    } finally {
      URL.createObjectURL = avant.c
      URL.revokeObjectURL = avant.r
    }
  })

  it('X8-003 : 3 photos gardées, rechargement hors ligne puis retour du réseau : « 3 sur 3 », tuiles « en attente d’envoi », pastille juste', async () => {
    api.photos.mockResolvedValue({ data: { photos: [] } })
    file.compterEnAttente.mockResolvedValue(3)
    file.genresEnAttente.mockResolvedValue(['drone', 'oblique', 'sol'])
    enLigne = false
    rendre() // rechargement hors ligne
    await waitFor(() => expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('3 sur 3'))
    for (const g of ['drone', 'oblique', 'sol']) {
      expect(screen.getByTestId(`releve-photo-${g}-etat`)).toHaveTextContent('en attente d’envoi')
      expect(screen.getByTestId(`releve-photo-${g}`).querySelector('input[type="file"]')).toBeNull()
    }
    expect(screen.getByTestId('releve-hors-ligne')).toHaveTextContent('Hors ligne')

    let liberer
    file.rejouerFile.mockImplementationOnce(() => new Promise((r) => { liberer = r }))
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    // Pendant l'envoi : rien ne se vide, et la pastille ne dit plus « Hors ligne ».
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('3 sur 3')
    expect(screen.getByTestId('releve-photo-sol').querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByTestId('releve-hors-ligne')).toBeNull()
    expect(screen.getByTestId('releve-envoi-attente')).toHaveTextContent('En attente d’envoi')
    file.genresEnAttente.mockResolvedValue([])
    api.photos.mockResolvedValue({ data: { photos: ['drone', 'oblique', 'sol'].map((genre, i) => ({ id: 20 + i, genre, url: `/a/${i}/` })) } })
    await act(async () => { liberer({ envoyees: 3, refusees: [], restantes: 0 }) })
    await waitFor(() => expect(screen.getByTestId('releve-photo-sol').querySelector('img')).not.toBeNull())
    expect(screen.getByTestId('releve-photos-compte')).toHaveTextContent('3 sur 3')
    expect(screen.queryByTestId('releve-envoi-attente')).toBeNull()
  })

  it('U4-021 : deux retours du réseau rapprochés ne rejouent la file des photos qu’UNE fois', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(file.rejouerFile).toHaveBeenCalledTimes(1)) // à l'ouverture
    let liberer
    file.rejouerFile.mockImplementationOnce(() => new Promise((r) => { liberer = r }))
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(file.rejouerFile).toHaveBeenCalledTimes(2)
    await act(async () => { liberer({ envoyees: 0, refusees: [], restantes: 0 }) })
  })

  it('U4-021 : après « Relevé envoyé. », l’écran relit le relevé du serveur', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(1))
    enLigne = false
    taper('releve-longueur', '9,8')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé'))
    api.releve.mockResolvedValue({ data: { releves: [{ ...RELEVE_COURANT, chaines: [
      { nom: 'Longueur', total_mesure: null, tolerance_m: null, cotes: [{ nom: 'Longueur', valeur: 9.8 }] },
    ] }], releve_courant_id: 9 } })
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('releve-longueur')).toHaveValue('9,8')
  })

  /* T4-X8-001 — ce que les champs MONTRENT à « Terminer » est ce qui part : une mesure reprise du brouillon compte comme
     tapée ; une cote du toit dessiné jamais touchée n'est pas envoyée comme mesure, et le message le dit. */
  const toit10x4 = () => {
    const repere = creerRepere({ origine_lnglat: [-7.6, 33.5], ordre: 'lnglat' })
    api.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ ...ZONE, vertices: [[0, 0], [10, 0], [10, 4], [0, 4]]
      .map(([x, y]) => metresVersLngLat(repere, { x, y })) }] }, empreinte_document: 'emp-1' } })
  }
  const cote = (nom, valeur) => ({ nom, total_mesure: null, tolerance_m: null, cotes: [{ nom, valeur }] })

  it('X8-001 : hors ligne, Longueur et Largeur tapées, rechargement, seule la Longueur changée : les DEUX partent au retour du réseau', async () => {
    toit10x4()
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(1))
    enLigne = false
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    taper('releve-longueur', '12,4')
    taper('releve-largeur', '8,1')
    cleanup()
    rendre() // rechargement, toujours hors ligne
    await waitFor(() => expect(screen.getByTestId('releve-largeur')).toHaveValue('8,1'))
    expect(screen.getByTestId('releve-longueur')).toHaveValue('12,4')
    taper('releve-longueur', '12,6')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé sur cet appareil'))
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
    expect(api.corrigerReleve.mock.calls[0][2].chaines).toEqual([cote('Longueur', 12.6), cote('Largeur', 8.1)])
  })

  it('X8-001 : rejoué en ligne (reprise du brouillon puis une seule correction) : les deux mesures partent', async () => {
    toit10x4()
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(1))
    taper('releve-longueur', '12,6')
    taper('releve-largeur', '8,2')
    cleanup()
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-largeur')).toHaveValue('8,2'))
    taper('releve-longueur', '12,7')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé corrigé.'))
    expect(api.corrigerReleve.mock.calls[0][2].chaines).toEqual([cote('Longueur', 12.7), cote('Largeur', 8.2)])
  })

  it('X8-001 : une cote du toit dessiné jamais touchée n’est pas envoyée comme mesure, et le message le dit', async () => {
    toit10x4()
    rendre()
    await waitFor(() => expect(screen.getByTestId('releve-largeur')).toHaveValue('4'))
    taper('releve-longueur', '12,6')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé corrigé.'))
    expect(api.corrigerReleve.mock.calls[0][2].chaines).toEqual([cote('Longueur', 12.6)])
    expect(screen.getByTestId('releve-message'))
      .toHaveTextContent('Largeur reprise du toit dessiné : non envoyée comme mesure.')
  })

  it('X8-004 : « Notes de terrain » au téléphone — le champ du relevé servi, gardé au rechargement hors ligne, parti avec « Terminer »', async () => {
    api.releve.mockResolvedValue({ data: { releves: [{ ...RELEVE_COURANT, notes: 'Accès par l’escalier' }], releve_courant_id: 9 } })
    rendre()
    await waitFor(() => expect(screen.getByLabelText('Notes de terrain')).toHaveValue('Accès par l’escalier'))
    expect(screen.getByLabelText('Notes de terrain').tagName).toBe('TEXTAREA')
    enLigne = false
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    fireEvent.change(screen.getByLabelText('Notes de terrain'), { target: { value: 'Tuiles fragiles côté rue' } })
    cleanup()
    rendre() // rechargement hors ligne : la note tapée prime sur celle du serveur
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByLabelText('Notes de terrain')).toHaveValue('Tuiles fragiles côté rue'))
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé sur cet appareil'))
    enLigne = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé envoyé.'))
    expect(api.corrigerReleve.mock.calls[0][2].notes).toBe('Tuiles fragiles côté rue')
  })

  it('D-ACAL-106 — un calepinage hors des visites du Technicien (404 / 403 du serveur) : un refus, jamais un formulaire vide avec « Terminer le relevé »', async () => {
    api.releve.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Introuvable.' } } })
    rendre()
    const refus = await screen.findByText(/Vous n'avez pas le droit d'ouvrir ce relevé\./)
    expect(refus).toBeInTheDocument()
    expect(screen.queryByTestId('releve-terminer')).toBeNull()
    expect(screen.queryByTestId('releve-lecture-erreur')).toBeNull()
  })

  it('U4-021 : un relevé enregistré illisible le dit (jamais des champs vides muets) et « Réessayer » relit', async () => {
    api.releve.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
    rendre()
    expect(await screen.findByTestId('releve-lecture-erreur'))
      .toHaveTextContent('Le relevé enregistré n’a pas pu être relu')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.releve).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByTestId('releve-lecture-erreur')).toBeNull())
  })
})

describe('ACAL1319 / D-ACAL-68 — « Terminer le relevé » enregistre puis revient à la fiche', () => {
  it('relevé enregistré en ligne : le serveur est appelé, puis retour à la fiche du calepinage (aucun autre appel de statut)', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(allerA).toHaveBeenCalledWith('/calepinage/1'))
    expect(api.corrigerReleve).toHaveBeenCalledTimes(1)
    expect(allerA).toHaveBeenCalledTimes(1)
  })

  /* 6g — la pente et l'orientation tapées partent sur le pan, pas dans le relevé : la confirmation ne dit donc aucun compte de
     mesures (il contredirait la note « N mesures gardées » du téléphone) ; seules les photos rattachées par le serveur. */
  it.each([
    ['1 photo rattachée', [{ id: 1 }], 'Relevé terminé et enregistré, avec 1 photo.'],
    ['2 photos rattachées', [{ id: 1 }, { id: 2 }], 'Relevé terminé et enregistré, avec 2 photos.'],
    ['aucune photo', [], 'Relevé terminé et enregistré.'],
  ])('6g — « Terminer » confirme à l’arrivée sans compte de mesures (%s)', async (_cas, photos, phrase) => {
    const succes = vi.spyOn(toast, 'success').mockImplementation(() => {})
    api.corrigerReleve.mockResolvedValueOnce({ data: { releve: {
      ...RELEVE_COURANT,
      chaines: [{ nom: 'A', cotes: [{ nom: 'x', valeur: 12.7 }, { nom: 'y', valeur: 8.2 }, { nom: 'z', valeur: null }] }],
      azimut: null,
      photos,
    } } })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(allerA).toHaveBeenCalledWith('/calepinage/1'))
    expect(succes).toHaveBeenCalledTimes(1)
    expect(succes).toHaveBeenCalledWith(phrase)
    expect(succes.mock.calls[0][0]).not.toMatch(/mesure/)
    succes.mockRestore()
  })

  it('relevé gardé sur le téléphone (hors ligne) : on reste sur l’écran qui le dit', async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    enLigne = false
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Relevé gardé'))
    expect(allerA).not.toHaveBeenCalled()
  })

  it('refus du serveur : on reste sur l’écran, sans retour', async () => {
    api.corrigerReleve.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'refusé' } } })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toBeInTheDocument())
    expect(allerA).not.toHaveBeenCalled()
  })

  it('les vignettes sont exactement les genres stockés (PhotoSite.Genre), dans leur ordre et avec leurs libellés', async () => {
    rendre()
    const section = await screen.findByTestId('releve-photos')
    expect(within(section).getAllByTestId(/^releve-photo-(drone|oblique|sol)$/).map((e) => e.getAttribute('data-testid')))
      .toEqual(['releve-photo-drone', 'releve-photo-oblique', 'releve-photo-sol'])
    expect(within(section).getByLabelText('Prendre la photo « Oblique (aérienne) »')).toBeInTheDocument()
    expect(within(section).getByLabelText('Prendre la photo « Depuis le sol »')).toBeInTheDocument()
  })

  const deposerPhoto = (genre) => act(async () => {
    const entree = screen.getByTestId(`releve-photo-${genre}`).querySelector('input[type="file"]')
    fireEvent.change(entree, { target: { files: [new File(['x'], 'o.jpg', { type: 'image/jpeg' })] } })
  })

  it('une photo encore en cours d’envoi : le relevé part mais on RESTE, et l’écran le dit', async () => {
    let finir
    file.deposerOuMettreEnFile.mockImplementation(() => new Promise((r) => { finir = r }))
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    await deposerPhoto('oblique')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Une photo est encore en cours d’envoi'))
    expect(allerA).not.toHaveBeenCalled()
    await act(async () => { finir({ enFile: true }) })
  })

  it('une photo refusée : on RESTE et l’écran le dit', async () => {
    file.deposerOuMettreEnFile.mockRejectedValue(new DOMException('The I/O read operation failed.', 'NotReadableError'))
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    await deposerPhoto('oblique')
    // L93 (ACAL1836) — le texte brut du navigateur (en anglais sur iPhone) ne s'affiche jamais.
    expect(await screen.findByTestId('releve-photos-erreur')).toHaveTextContent('La photo n’a pas pu être gardée sur ce téléphone : reprenez-la, ou choisissez-en une autre.')
    expect(document.body).not.toHaveTextContent('The I/O read operation failed.')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(screen.getByTestId('releve-message')).toHaveTextContent('Une photo a été refusée'))
    expect(allerA).not.toHaveBeenCalled()
  })

  it('L93 (ACAL1836) : photos et mesures en UNE phrase ; « Elles partiront » seulement une fois le relevé en file', () => {
    expect(noteHorsLigne(2, false, true, 1)).toBe('2 photos et 1 mesure gardées sur ce téléphone. Elles partiront dès le retour du réseau.')
    expect(noteHorsLigne(2, false, false, 1)).toBe('2 photos et 1 mesure gardées sur ce téléphone. «\u00a0Terminer le relevé\u00a0» enregistre la mesure.')
    expect(noteHorsLigne(2, false)).toBe('2 photos gardées sur ce téléphone. Elles partiront dès le retour du réseau.')
    expect(noteHorsLigne(1, true, false, 3)).toBe('1 photo et 3 mesures gardées sur ce téléphone. «\u00a0Terminer le relevé\u00a0» enregistre les mesures.')
  })

  it('Lot 22 — une photo refusée avec un champ nommé : le texte du serveur, jamais le nom du champ', async () => {
    file.deposerOuMettreEnFile.mockRejectedValue({ response: { status: 400, data: { genre: 'Genre inconnu.' } } })
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    await deposerPhoto('oblique')
    const erreur = await screen.findByTestId('releve-photos-erreur')
    expect(erreur).toHaveTextContent('Photo refusée : Genre inconnu.')
    expect(erreur.textContent).not.toMatch(/genre :|\(genre/i)
  })

  const rendreDepuis = (entree) => render(
    <MemoryRouter initialEntries={[entree]}>
      <Routes><Route path="/calepinage/:id/releve" element={<ReleveVisite />} /></Routes>
    </MemoryRouter>,
  )

  it('ouvert depuis la page devis (état d’adresse) : « Terminer » ET la flèche « Retour » ramènent là', async () => {
    rendreDepuis({ pathname: '/calepinage/1/releve', state: { depuis: '/ventes/devis/7/design' } })
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'Retour' }).getAttribute('href')).toBe('/ventes/devis/7/design')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(allerA).toHaveBeenCalledWith('/ventes/devis/7/design'))
  })

  it('lien profond (aucun état) : retour à la fiche du calepinage ; une adresse hors application n’est jamais suivie', async () => {
    rendreDepuis({ pathname: '/calepinage/1/releve', state: { depuis: '//autre.exemple/x' } })
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'Retour' }).getAttribute('href')).toBe('/calepinage/1')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(allerA).toHaveBeenCalledWith('/calepinage/1'))
  })
})

describe('Lot 69 — les obstacles du toit', () => {
  const pret = async () => {
    rendre()
    await screen.findByTestId('releve-projet')
    await waitFor(() => expect(api.releve).toHaveBeenCalled())
  }
  const ajouter = () => fireEvent.click(screen.getByTestId('releve-obstacle-ajouter'))

  it('saisis avec la virgule, ils partent dans le corps ; une cote non relevée vaut null', async () => {
    await pret()
    ajouter()
    taper('releve-obstacle-0-type', 'cheminee')
    taper('releve-obstacle-0-largeur_m', '0,6')
    taper('releve-obstacle-0-longueur_m', '0,6')
    taper('releve-obstacle-0-distance_gauche_m', '2,1')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    expect(api.corrigerReleve.mock.calls[0][2].obstacles).toEqual([{
      type: 'cheminee', largeur_m: 0.6, longueur_m: 0.6, hauteur_m: null, distance_gauche_m: 2.1,
      distance_bas_m: null, note: '',
    }])
  })

  it('un type, une cote manquante ou illisible : refus sous le champ, rien ne part', async () => {
    await pret()
    ajouter()
    taper('releve-obstacle-0-longueur_m', '0,6')
    taper('releve-obstacle-0-hauteur_m', 'un mètre')
    fireEvent.click(screen.getByTestId('releve-terminer'))
    for (const champ of ['type', 'largeur_m', 'hauteur_m']) {
      expect(await screen.findByTestId(`releve-obstacle-0-${champ}-erreur`)).toBeInTheDocument()
    }
    expect(screen.queryByTestId('releve-obstacle-0-longueur_m-erreur')).toBeNull()
    expect(api.corrigerReleve).not.toHaveBeenCalled()
  })

  it('relus du serveur, puis retirés : la liste vide part ; sans obstacle touché ni servi, la clé est absente', async () => {
    api.releve.mockResolvedValue({ data: { releve_courant_id: 9, releves: [{
      ...RELEVE_COURANT,
      obstacles: [{ type: 'antenne', largeur_m: 0.3, longueur_m: 0.3, hauteur_m: null,
        distance_gauche_m: null, distance_bas_m: null, note: 'sur mât' }],
    }] } })
    await pret()
    expect((await screen.findByTestId('releve-obstacle-0-largeur_m')).value).toBe('0,3')
    fireEvent.click(screen.getByTestId('releve-obstacle-0-retirer'))
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(1))
    expect(api.corrigerReleve.mock.calls[0][2].obstacles).toEqual([])
    cleanup()
    api.releve.mockResolvedValue({ data: { releves: [RELEVE_COURANT], releve_courant_id: 9 } })
    await pret()
    fireEvent.click(screen.getByTestId('releve-terminer'))
    await waitFor(() => expect(api.corrigerReleve).toHaveBeenCalledTimes(2))
    expect(api.corrigerReleve.mock.calls[1][2]).not.toHaveProperty('obstacles')
  })

  it('tapé puis écran fermé : l’obstacle est encore là à la réouverture', async () => {
    await pret()
    ajouter()
    taper('releve-obstacle-0-largeur_m', '1,2')
    cleanup()
    await pret()
    expect(screen.getByTestId('releve-obstacle-0-largeur_m').value).toBe('1,2')
  })
})
