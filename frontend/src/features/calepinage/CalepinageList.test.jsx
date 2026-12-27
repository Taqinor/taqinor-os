import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* ============================================================================
   CAL35 — la liste `/calepinage`, prouvée sur les VRAIS filtres.
   ----------------------------------------------------------------------------
   Deux invariants, exactement ceux du « Done » de la tâche :
     1. CHAQUE filtre déclenche l'appel serveur correspondant — la leçon PV22
        est qu'un filtre ignoré fait ouvrir le mauvais objet ;
     2. une vignette SANS image rend le repli, jamais une balise cassée.

   Les lignes viennent de l'échantillon de contrat committé
   (`apps/calepinage/contract_samples/calepinage_liste.json`, PACT10) et non
   d'un PAYLOAD écrit à la main : un mock maison est une DEUXIÈME source de
   vérité, et c'est elle qui a fait passer l'écran AO Tableau de bord en
   production le 03/08/2026 avec zéro clé sur six concordante.
   ========================================================================== */

import { mocks } from '../../test/calepinageListMocks'

import CalepinageList from './CalepinageList'
import {
  STATUTS_CALEPINAGE, apercuVide, identiteCarte, initiales, modifieDe, morceauxMesures,
} from './CalepinageList.helpers'
import { documentContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

// L'exemple du contrat = un calepinage AVEC aperçu ; `exemple_vide` = un
// calepinage neuf dont `image.url` vaut `null` (et non `0`, ni clé absente).
// ACAL197 — la forme de la LISTE (`calepinage_liste.json`, D06-T01), jamais
// celle du détail : `client_apercu`, `responsable` + `responsable_nom`.
const LIGNE = (variante) => exempleContrat('calepinage', 'calepinage_liste', variante).results[0]
const AVEC_IMAGE = LIGNE('exemple')
const SANS_IMAGE = LIGNE('exemple_sans_image')
const CLIENT_SEUL = LIGNE('exemple_client_seul')

const rendre = () => render(
  <MemoryRouter><ThemeProvider><CalepinageList /></ThemeProvider></MemoryRouter>,
)

// Les filtres de la dernière lecture ; la taille de page (constante de l'écran) a son propre test.
const derniersParams = () => {
  const filtres = { ...(mocks.list.mock.calls.at(-1)?.[0] ?? {}) }
  delete filtres.page_size
  return filtres
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.list.mockResolvedValue({
    data: { count: 2, next: null, previous: null, results: [AVEC_IMAGE, SANS_IMAGE] },
  })
  mocks.getLeads.mockResolvedValue({ data: [] })
  mocks.searchClients.mockResolvedValue({ data: [] })
})

describe('CalepinageList (CAL35)', () => {
  it('charge la liste au montage, SANS filtre inventé', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    expect(derniersParams()).toEqual({})
  })

  it('rend une vignette par calepinage, avec sa référence', async () => {
    rendre()
    expect(await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).toBeInTheDocument()
    expect(screen.getByTestId(`cal-vignette-${SANS_IMAGE.id}`)).toBeInTheDocument()
    // La référence et le rattachement vivent dans la même ligne de texte :
    // on interroge la vignette, pas un nœud de texte isolé.
    expect(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`))
      .toHaveTextContent(AVEC_IMAGE.reference)
  })

  it('une vignette SANS image rend le repli — jamais une balise cassée', async () => {
    rendre()
    await screen.findByTestId(`cal-vignette-${SANS_IMAGE.id}`)

    // Le calepinage neuf du contrat a `image.url === null` : aucune `<img>` ne
    // doit être émise pour lui (une `src` vide affiche l'icône cassée).
    expect(SANS_IMAGE.image.url).toBeNull()
    expect(screen.getByTestId('cal-vignette-sans-image')).toBeInTheDocument()
    const images = screen.getAllByTestId('cal-vignette-image')
    expect(images).toHaveLength(1)
    expect(images[0]).toHaveAttribute('src', AVEC_IMAGE.image.url)
    // Maquette Liste : le toit TIENT dans le cadre (cadré en entier, marge sur fond neutre), jamais rogné par `cover`.
    expect(images[0]).toHaveClass('object-contain')
    expect(images[0]).not.toHaveClass('object-cover')
    for (const img of document.querySelectorAll('img')) {
      expect(img.getAttribute('src')).toBeTruthy()
    }
  })

  it('rend la vignette, la référence et le client d’un calepinage client seul', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 1, next: null, previous: null, results: [CLIENT_SEUL] },
    })
    rendre()
    const vignette = await screen.findByTestId(`cal-vignette-${CLIENT_SEUL.id}`)
    expect(vignette).toHaveTextContent(CLIENT_SEUL.reference)
    expect(vignette).toHaveTextContent(CLIENT_SEUL.client_apercu.nom)
    expect(vignette).not.toHaveTextContent('Sans rattachement')
    expect(vignette).toHaveTextContent('Modifié 3 octobre')
    expect(screen.getByTestId('cal-vignette-image'))
      .toHaveAttribute('src', CLIENT_SEUL.image.url)
  })

  it('propose les trois statuts même si la page n’en contient qu’un', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 1, next: null, previous: null, results: [CLIENT_SEUL] },
    })
    rendre()
    await screen.findByTestId(`cal-vignette-${CLIENT_SEUL.id}`)
    fireEvent.click(screen.getByRole('combobox', { name: 'Statut' }))
    await screen.findByRole('listbox')
    for (const { libelle } of documentContrat('calepinage', 'calepinage_liste').statuts_publies) {
      expect(screen.getByRole('option', { name: libelle })).toBeInTheDocument()
    }
  })

  it('STATUTS_CALEPINAGE égale statuts_publies du contrat', () => {
    const publies = documentContrat('calepinage', 'calepinage_liste').statuts_publies
    expect(STATUTS_CALEPINAGE).toEqual(publies.map((x) => [x.valeur, x.libelle]))
  })

  it('la vignette mène à l’atelier du calepinage', async () => {
    rendre()
    const vignette = await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    expect(vignette).toHaveAttribute('href', `/calepinage/${AVEC_IMAGE.id}`)
  })

  it('ACAL957 — les filtres sont repliés derrière « Filtres » ; l’appui les déplie', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    const conteneur = screen.getByTestId('acal957-filtres')
    const bouton = screen.getByTestId('acal957-filtres-basculer')
    expect(conteneur.className).toContain('hidden')
    expect(bouton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(bouton)
    expect(bouton.getAttribute('aria-expanded')).toBe('true')
    expect(conteneur.className).not.toContain('hidden')
    expect(screen.getByLabelText('Modifié depuis le')).toBeTruthy()
  })

  it('ACAL1310 — le libellé « Filtres » est lisible à l’écran, sans filtre actif', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    const libelle = screen.getByTestId('acal957-filtres-basculer').querySelector('span')
    expect(libelle.textContent).toBe('Filtres')
    expect(libelle.classList.contains('sr-only')).toBe(false)
  })

  it('un filtre avancé actif garde la barre ouverte et compte dans « Filtres · N actif »', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Modifié depuis le'), { target: { value: '2026-09-01' } })
    expect(screen.getByTestId('acal957-filtres').className).not.toContain('hidden')
    expect(screen.getByTestId('acal957-filtres-basculer')).toHaveTextContent('Filtres · 1 actif')
  })

  it('la RECHERCHE part en `?q=` — le filtre servi par CAL16', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Rechercher un calepinage'), { target: { value: 'toiture' } })
    await waitFor(() => expect(derniersParams()).toEqual({ q: 'toiture' }))
  })

  it('la DATE part en `?depuis=`', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Modifié depuis le'), { target: { value: '2026-09-01' } })
    await waitFor(() => expect(derniersParams()).toEqual({ depuis: '2026-09-01' }))
  })

  it('les filtres se CUMULENT dans une seule requête', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Rechercher un calepinage'), { target: { value: 'hangar' } })
    fireEvent.change(screen.getByLabelText('Modifié depuis le'), { target: { value: '2026-09-10' } })
    await waitFor(() => expect(derniersParams()).toEqual({ q: 'hangar', depuis: '2026-09-10' }))
  })

  it('un filtre VIDÉ disparaît de la requête (jamais `?q=` vide)', async () => {
    rendre()
    const champ = screen.getByLabelText('Rechercher un calepinage')
    fireEvent.change(champ, { target: { value: 'hangar' } })
    await waitFor(() => expect(derniersParams()).toEqual({ q: 'hangar' }))
    fireEvent.change(champ, { target: { value: '' } })
    await waitFor(() => expect(derniersParams()).toEqual({}))
  })

  it('le filtre LEAD cherche CÔTÉ SERVEUR (bornage société), jamais dans une liste locale', async () => {
    mocks.getLeads.mockResolvedValue({ data: [{ id: 4, nom: 'Lead d’essai', ville: 'Casablanca' }] })
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('combobox', { name: 'Lead' }))
    // Une liste pré-chargée côté écran ne peut pas être bornée société : la
    // recherche DOIT partir au serveur.
    await waitFor(() => expect(mocks.getLeads).toHaveBeenCalled())
    expect(await screen.findByText('Lead d’essai')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Lead d’essai'))
    await waitFor(() => expect(derniersParams()).toEqual({ lead: '4' }))
  })

  it('le filtre CLIENT cherche CÔTÉ SERVEUR et part en `?client=`', async () => {
    mocks.searchClients.mockResolvedValue({ data: [{ id: 9, nom: 'Client d’essai' }] })
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('combobox', { name: 'Client' }))
    await waitFor(() => expect(mocks.searchClients).toHaveBeenCalled())
    fireEvent.click(await screen.findByText('Client d’essai'))
    await waitFor(() => expect(derniersParams()).toEqual({ client: '9' }))
  })

  it.each([
    ['brouillon', 'Brouillon'], ['pret_a_envoyer', 'Prêt à envoyer'],
    ['devis_envoye', 'Devis envoyé'], ['signe', 'Signé'],
  ])('ACAL1310 — la carte dit l’étape que comptent les pastilles (%s), pas l’état d’approbation', async (etape, libelle) => {
    mocks.list.mockResolvedValue({
      data: {
        count: 1, next: null, previous: null,
        results: [{ ...AVEC_IMAGE, statut: 'brouillon', statut_libelle: 'Validé', etape_commerciale: etape }],
      },
    })
    rendre()
    const carte = await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    expect(within(carte).getByText(libelle)).toBeInTheDocument()
    expect(within(carte).queryByText('Validé')).toBeNull()
    expect(screen.getByRole('button', { name: libelle })).toBeInTheDocument()
  })

  it('état vide : il EXPLIQUE le geste de création', async () => {
    mocks.list.mockResolvedValue({ data: { count: 0, next: null, previous: null, results: [] } })
    rendre()
    expect(await screen.findByText(/Aucun calepinage pour l’instant/)).toBeInTheDocument()
    expect(screen.getByText(/part d’un lead ou d’un client/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Créer un calepinage/ }))
    expect(mocks.navigate).toHaveBeenCalledWith('/calepinage/nouveau')
  })

  it('état vide SOUS FILTRE : il propose de réinitialiser, pas de créer', async () => {
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    mocks.list.mockResolvedValue({ data: { count: 0, next: null, previous: null, results: [] } })
    fireEvent.change(screen.getByLabelText('Rechercher un calepinage'), { target: { value: 'introuvable' } })
    expect(await screen.findByText(/Aucun calepinage ne correspond à ces filtres/)).toBeInTheDocument()
  })

  it('la PAGINATION suit le serveur : « Suivant » n’est actif que s’il y a une page suivante', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 3, next: 'http://x/?page=2', previous: null, results: [AVEC_IMAGE] },
    })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    const suivant = screen.getByRole('button', { name: 'Suivant' })
    expect(suivant).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Précédent' })).toBeDisabled()
    fireEvent.click(suivant)
    await waitFor(() => expect(derniersParams()).toEqual({ page: 2 }))
  })

  it('changer un filtre REVIENT à la page 1 (sinon la page 3 d’une autre liste s’affiche vide)', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 9, next: 'http://x/?page=2', previous: null, results: [AVEC_IMAGE] },
    })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }))
    await waitFor(() => expect(derniersParams()).toEqual({ page: 2 }))
    fireEvent.change(screen.getByLabelText('Rechercher un calepinage'), { target: { value: 'toit' } })
    await waitFor(() => expect(derniersParams()).toEqual({ q: 'toit' }))
  })

  it('une erreur serveur s’affiche telle quelle, jamais un texte fabriqué', async () => {
    mocks.list.mockRejectedValue({ response: { data: { detail: 'Accès refusé à ce module.' } } })
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Accès refusé à ce module.')
  })

  // T4-B4-002 — une lecture restée SANS réponse (délai dépassé : « annulée » au réseau) est relancée par l'écran monté.
  it('une première lecture sans réponse est relancée : la liste s’affiche, aucun message mort', async () => {
    mocks.list.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
    rendre()
    expect(await screen.findByText('2 projets')).toBeInTheDocument()
    expect(mocks.list).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // T4-B4-013 — « 0 projet » s'affichait pendant la lecture, avant « 40 projets » : jamais un faux zéro.
  it('pendant la lecture : « Chargement… » à la place du compte, jamais « 0 projet »', async () => {
    let servir
    mocks.list.mockReturnValueOnce(new Promise((ok) => { servir = ok }))
    rendre()
    await waitFor(() => expect(mocks.list).toHaveBeenCalled())
    expect(screen.queryByText('0 projet')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Calepinages' }).parentElement).toHaveTextContent('Chargement…')
    // Le squelette des vignettes tient la place de la liste pendant l'attente : pas d'écran vide.
    expect(screen.getByRole('status', { name: 'Chargement des calepinages' })).toBeInTheDocument()
    servir({ data: { count: 2, next: null, previous: null, results: [AVEC_IMAGE, SANS_IMAGE] } })
    expect(await screen.findByText('2 projets')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Chargement des calepinages' })).toBeNull()
  })

  // ACAL1747 — le compteur est posé sur le jeton de texte secondaire de l'écran (pas sur le gris pâle du thème).
  it('le compteur « N projets » porte la classe du jeton --cal-texte-2, défini en clair et en sombre', async () => {
    const { readFileSync } = await import('node:fs')
    rendre()
    const compteur = await screen.findByTestId('liste-compteur')
    expect(compteur).toHaveClass('cliste-compteur')
    expect(compteur).not.toHaveClass('text-muted-foreground')
    const racine = `${globalThis.process.cwd()}/src/styles/calepinage`
    expect(readFileSync(`${racine}/57-liste.css`, 'utf8')).toMatch(/\.cliste-compteur\s*\{\s*color:\s*var\(--cal-texte-2\);?\s*\}/)
    const jetons = readFileSync(`${racine}/49-jetons-v2.css`, 'utf8')
    expect(jetons).toMatch(/\.cliste,[^{]*\{[^}]*--cal-texte-2:/)
    expect(jetons).toMatch(/\.dark \.cliste,[^{]*\{[^}]*--cal-texte-2:/)
  })

  // ACAL1825 — la page de la liste est posée sur le papier de la maquette v2 ; cartes et puces lisent les jetons d'ombre
  // posée et d'actif (49-jetons-v2.css), plus l'ombre locale `--cliste-ombre`.
  it('la page de liste porte la classe de fond papier ; ombres et pastille active par les jetons', async () => {
    const { readFileSync } = await import('node:fs')
    const { container } = rendre()
    await screen.findByTestId('liste-compteur')
    expect(container.querySelector('.cliste')).toHaveClass('cliste-page')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    expect(css).toMatch(/\.cliste-page\s*\{[^}]*background:\s*var\(--cal-papier\)/)
    expect(css).not.toContain('--cliste-ombre')
    expect(css).toMatch(/\.cliste-carte\s*\{[^}]*box-shadow:\s*var\(--cal-ombre-posee\)/)
    expect(css).toMatch(/\.cliste-puce\[aria-pressed='true'\]\s*\{[^}]*background:\s*var\(--cal-actif\)/)
  })

  // ACAL1825 (R48) — la bande de 32 px (le padding haut de `.layout-content`, 2 rem) restait au fond de l'ERP au-dessus du
  // titre : le papier se prolonge d'autant, en haut. Lot 65 — en bas, une liste courte (page de 84 à 540 px à 1280 × 720)
  // laissait le fond de l'ERP de 572 px au bas de la colonne (720) : le papier descend jusqu'au bas de la colonne, qui rogne.
  // Valeur calculée de la feuille réelle ; la couleur des pixels se mesure dans le navigateur. Mutant : `-2rem` en bas ⇒ échec.
  it('ACAL1825 / lot 65 — le papier de la liste couvre les 2 rem du haut et descend jusqu’au bas de la colonne', async () => {
    const { readFileSync } = await import('node:fs')
    const { container } = rendre()
    await screen.findByTestId('liste-compteur')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    document.head.appendChild(feuille)
    try {
      expect(getComputedStyle(container.querySelector('.cliste-page')).clipPath).toBe('inset(-2rem -100vmax -100vmax)')
    } finally {
      feuille.remove()
    }
  })

  // ACAL1825 — écarts qui se lisent : la recherche de la maquette v2 fait 46 px (marge 14 px) ; le texte secondaire des
  // cartes lit les jetons de texte de la v2 (unité et reste du chiffre : texte-2 ; ville et pied : texte-3).
  it('ACAL1825 — la recherche fait 46 px et les textes des cartes lisent les jetons de texte de la v2', async () => {
    const { readFileSync } = await import('node:fs')
    const { container } = rendre()
    await screen.findByTestId('liste-compteur')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    document.head.appendChild(feuille)
    try {
      const recherche = getComputedStyle(container.querySelector('.cliste-recherche'))
      expect(recherche.height).toBe('46px')
      expect(recherche.paddingLeft).toBe('14px')
    } finally {
      feuille.remove()
    }
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    expect(css).toMatch(/\.cliste-unite\s*\{[^}]*color:\s*var\(--cal-texte-2\)/)
    expect(css).toMatch(/\.cliste-reste\s*\{[^}]*color:\s*var\(--cal-texte-2\)/)
    expect(css).toMatch(/\.cliste-ville\s*\{[^}]*color:\s*var\(--cal-texte-3\)/)
    expect(css).toMatch(/\.cliste-pied\s*\{[^}]*color:\s*var\(--cal-texte-3\)/)
  })

  // ACAL1819 — au téléphone (≤ 639 px) : titre + « + » 44 × 44 sur une ligne, recherche puis « Filtres », les pastilles
  // d'état derrière « Filtres » : la première carte se lit dans le premier écran. Le DOM garde tout (jsdom n'applique pas le CSS).
  it('ACAL1819 — les pastilles sont repliées derrière « Filtres » (donnée), le libellé du bouton « Nouveau calepinage » reste son nom', async () => {
    const { readFileSync } = await import('node:fs')
    rendre()
    const groupe = await screen.findByTestId('cal-liste-filtres-etat')
    expect(groupe).toHaveClass('cliste-puces')
    expect(groupe).toHaveAttribute('data-replie', 'true')
    fireEvent.click(screen.getByTestId('acal957-filtres-basculer'))
    expect(groupe).toHaveAttribute('data-replie', 'false')
    fireEvent.click(screen.getByTestId('acal957-filtres-basculer'))
    expect(groupe).toHaveAttribute('data-replie', 'true')
    // Un statut choisi garde les pastilles à la vue : un filtre actif ne se cache jamais.
    fireEvent.click(screen.getByRole('button', { name: /^Brouillon/ }))
    expect(groupe).toHaveAttribute('data-replie', 'false')
    const nouveau = screen.getByRole('button', { name: /Nouveau calepinage/ })
    expect(nouveau.querySelector('.cliste-action-texte')).toHaveTextContent('Nouveau calepinage')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    const telephone = css.slice(css.indexOf('@media (max-width: 639px)'))
    expect(telephone).toMatch(/\.cliste-puces\[data-replie='true'\]\s*\{\s*display:\s*none/)
    expect(telephone).toMatch(/\.cliste-action\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/)
    expect(telephone).toMatch(/\.cliste-action-texte\s*\{[^}]*clip:/)
  })

  it('un échec qui dure propose « Réessayer », qui relance la lecture', async () => {
    mocks.list.mockRejectedValue({ response: { status: 503, data: { detail: 'Service indisponible.' } } })
    rendre()
    const alerte = await screen.findByRole('alert')
    mocks.list.mockResolvedValue({ data: { count: 2, next: null, previous: null, results: [AVEC_IMAGE, SANS_IMAGE] } })
    fireEvent.click(within(alerte).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('2 projets')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // P93-02 — la liste se demande par petites pages, et une relecture ne la vide jamais.
  it('lit des pages de 24 lignes et garde la liste affichée pendant une relecture', async () => {
    rendre()
    expect(await screen.findByText('2 projets')).toBeInTheDocument()
    expect(mocks.list.mock.calls.at(-1)[0]).toMatchObject({ page_size: 24 })
    const avant = screen.getByText(/calepinages? affichés?/).textContent
    mocks.list.mockReturnValue(new Promise(() => {}))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'toit' } })
    expect(await screen.findByText('Actualisation de la liste…')).toBeInTheDocument()
    expect(screen.getByText(/calepinages? affichés?/).textContent).toBe(avant)
  })

  // Lot 69 — une page qui échoue ou se charge ne vide rien et ne fait jamais sauter de page.
  const PAGE_1 = { data: { count: 60, next: 'http://x/?page=2', previous: null, results: [AVEC_IMAGE] } }
  const bouton = (nom) => screen.getByRole('button', { name: nom })

  it('pendant le chargement d’une page : les lignes restent et « Suivant » attend (aucune page sautée)', async () => {
    mocks.list.mockResolvedValueOnce(PAGE_1).mockReturnValue(new Promise(() => {}))
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.click(bouton('Suivant'))
    expect(await screen.findByText('Actualisation de la liste…')).toBeInTheDocument()
    expect(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).toBeInTheDocument()
    expect(bouton('Suivant')).toBeDisabled()
    expect(bouton('Précédent')).toBeDisabled()
  })

  it('échec de la page suivante : message et liste intacte ; « Suivant » et « Réessayer » redemandent la MÊME page', async () => {
    mocks.list.mockResolvedValueOnce(PAGE_1)
      .mockRejectedValue({ response: { status: 503, data: { detail: 'Service indisponible.' } } })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.click(bouton('Suivant'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Service indisponible.')
    expect(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).toBeInTheDocument()
    const lectures = mocks.list.mock.calls.length
    fireEvent.click(bouton('Suivant'))
    await waitFor(() => expect(mocks.list.mock.calls.length).toBe(lectures + 1))
    expect(derniersParams()).toEqual({ page: 2 })
    mocks.list.mockResolvedValue({
      data: { count: 60, next: null, previous: 'http://x/', results: [SANS_IMAGE] },
    })
    fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId(`cal-vignette-${SANS_IMAGE.id}`)).toBeInTheDocument()
    expect(derniersParams()).toEqual({ page: 2 })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('filtre en échec : la liste reste, et la pagination de l’ancien filtre n’est plus proposée', async () => {
    mocks.list.mockResolvedValueOnce(PAGE_1)
      .mockRejectedValue({ response: { status: 503, data: { detail: 'Service indisponible.' } } })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'toit' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Service indisponible.')
    expect(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).toBeInTheDocument()
    expect(bouton('Suivant')).toBeDisabled()
  })

  describe('ACAL1310 — les filtres vivent dans l’URL', () => {
    const Sonde = () => <span data-testid="sonde-url">{useLocation().search}</span>
    const rendreA = (url) => render(
      <MemoryRouter initialEntries={[url]}><ThemeProvider><CalepinageList /><Sonde /></ThemeProvider></MemoryRouter>,
    )

    it('un lien `?etape=brouillon&q=toit` rend le même filtre : la requête le porte, la pastille est enfoncée', async () => {
      rendreA('/calepinage?etape=brouillon&q=toit')
      await waitFor(() => expect(derniersParams()).toEqual({ etape_commerciale: 'brouillon', q: 'toit' }))
      expect(screen.getByRole('button', { name: /^Brouillon/ })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByLabelText('Rechercher un calepinage')).toHaveValue('toit')
    })

    it('choisir une pastille écrit `?etape=` dans l’adresse ; « Tous » l’efface', async () => {
      rendreA('/calepinage')
      await waitFor(() => expect(mocks.list).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: /^Brouillon/ }))
      await waitFor(() => expect(screen.getByTestId('sonde-url')).toHaveTextContent('?etape=brouillon'))
      expect(derniersParams()).toEqual({ etape_commerciale: 'brouillon' })
      fireEvent.click(screen.getByRole('button', { name: /^Tous/ }))
      await waitFor(() => expect(screen.getByTestId('sonde-url')).toHaveTextContent(/^$/))
      expect(derniersParams()).toEqual({})
    })

    it('un filtre posé garde le tri de l’adresse', async () => {
      rendreA('/calepinage?ordering=statut')
      await waitFor(() => expect(mocks.list).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: /^Brouillon/ }))
      await waitFor(() => expect(derniersParams()).toEqual({ ordering: 'statut', etape_commerciale: 'brouillon' }))
    })

    it('« Périmé » et « Refusé » restent atteignables par le filtre « Statut » de « Filtres » : `?statut=` part toujours', async () => {
      rendreA('/calepinage?statut=perime')
      await waitFor(() => expect(derniersParams()).toEqual({ statut: 'perime' }))
      expect(screen.getByRole('combobox', { name: 'Statut' })).toBeInTheDocument()
    })
  })

  // CALX32 — le sélecteur de tri, limité aux 4 champs de `ordering_fields`
  // (`views/calepinages.py:173-174`) : created_at, updated_at, statut, titre.
  describe('CALX32 — le tri', () => {
    it('le sélecteur ne propose QUE les 4 champs réellement servis', async () => {
      rendre()
      await waitFor(() => expect(mocks.list).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('combobox', { name: 'Tri' }))
      await screen.findByRole('listbox')
      for (const libelle of ['Date de création', 'Date de modification', 'Statut', 'Titre']) {
        expect(screen.getByRole('option', { name: libelle })).toBeInTheDocument()
      }
      // Rien d'autre n'est inventé : ces 4 + le repli « Tri par défaut ».
      expect(screen.getAllByRole('option')).toHaveLength(5)
    })

    it('changer le tri relance la requête avec `ordering=` et remet la page à 1', async () => {
      mocks.list.mockResolvedValue({
        data: { count: 9, next: 'http://x/?page=2', previous: null, results: [AVEC_IMAGE] },
      })
      rendre()
      await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
      fireEvent.click(screen.getByRole('button', { name: 'Suivant' }))
      await waitFor(() => expect(derniersParams()).toEqual({ page: 2 }))

      fireEvent.click(screen.getByRole('combobox', { name: 'Tri' }))
      fireEvent.click(await screen.findByRole('option', { name: 'Titre' }))
      // `ordering=` part, et la page est revenue à 1 (absente des params).
      await waitFor(() => expect(derniersParams()).toEqual({ ordering: 'titre' }))
    })

    it('le sens croissant/décroissant inverse le préfixe `-` de `ordering=`', async () => {
      rendre()
      await waitFor(() => expect(mocks.list).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('combobox', { name: 'Tri' }))
      fireEvent.click(await screen.findByRole('option', { name: 'Statut' }))
      await waitFor(() => expect(derniersParams()).toEqual({ ordering: 'statut' }))

      fireEvent.click(screen.getByRole('combobox', { name: 'Ordre' }))
      fireEvent.click(await screen.findByRole('option', { name: 'Décroissant' }))
      await waitFor(() => expect(derniersParams()).toEqual({ ordering: '-statut' }))
    })
  })
})

/* CALX406 — la colonne « Responsable », lue sur le contrat committé
   `calepinage_liste.json` (`responsable` = identifiant, `responsable_nom`). */
describe('CALX406 — la colonne « Responsable » de la liste', () => {
  const SANS_RESPONSABLE = { ...SANS_IMAGE, id: 90, responsable: null, responsable_nom: null }

  it('chaque vignette dit son responsable, ou qu’il n’y en a pas — jamais un nom deviné', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 2, next: null, previous: null, results: [AVEC_IMAGE, SANS_RESPONSABLE] },
    })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    expect(screen.getByTestId(`cal-responsable-${AVEC_IMAGE.id}`))
      .toHaveTextContent(`Responsable : ${AVEC_IMAGE.responsable_nom}`)
    expect(screen.getByTestId(`cal-responsable-${SANS_RESPONSABLE.id}`))
      .toHaveTextContent('Sans responsable')
  })

  it('la colonne « Responsable » FILTRE la liste : `?responsable=<id>` part au serveur', async () => {
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.click(screen.getByRole('combobox', { name: 'Responsable' }))
    fireEvent.click(await screen.findByRole('option', { name: AVEC_IMAGE.responsable_nom }))
    await waitFor(() => expect(derniersParams())
      .toEqual({ responsable: String(AVEC_IMAGE.responsable) }))
  })

  it('« Tous les responsables » retire le filtre de la requête', async () => {
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    fireEvent.click(screen.getByRole('combobox', { name: 'Responsable' }))
    fireEvent.click(await screen.findByRole('option', { name: AVEC_IMAGE.responsable_nom }))
    await waitFor(() => expect(derniersParams())
      .toEqual({ responsable: String(AVEC_IMAGE.responsable) }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Responsable' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Tous les responsables' }))
    await waitFor(() => expect(derniersParams()).toEqual({}))
  })

  it('la forme du sérialiseur de liste (identifiant + `responsable_nom`) s’affiche aussi', async () => {
    const ligneListe = { ...SANS_IMAGE, id: 42, responsable: 7, responsable_nom: 'Concepteur d’essai' }
    mocks.list.mockResolvedValue({
      data: { count: 1, next: null, previous: null, results: [ligneListe] },
    })
    rendre()
    expect(await screen.findByTestId('cal-responsable-42'))
      .toHaveTextContent('Responsable : Concepteur d’essai')
  })
})

/* ============================================================================
   ACAL115 — le statut DÉRIVÉ (servi) est affiché et alimente le filtre.
   ========================================================================== */
describe('CalepinageList (ACAL115)', () => {
  it('statut dérivé affiché', async () => {
    mocks.list.mockResolvedValue({
      data: {
        count: 1, next: null, previous: null,
        results: [{ ...AVEC_IMAGE, statut: 'perime', statut_libelle: 'Périmé' }],
      },
    })
    rendre()
    expect(await within(await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).findByText('Périmé')).toBeInTheDocument()
    // ACAL1310 — l’étape (celle des pastilles) reste dite à côté de l’alerte.
    expect(within(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).getByText('Devis envoyé ·')).toBeInTheDocument()
  })
})

/* Maquette « Liste » — la carte et les puces d'état : rien que ce que le serveur SERT. */
describe('CalepinageList — maquette Liste', () => {
  const COMPTEURS = { tous: 6, brouillon: 2, pret_a_envoyer: 1, devis_envoye: 2, signe: 1 }

  it('titre « Calepinages » + « N projets » + recherche + « Nouveau calepinage »', async () => {
    rendre()
    expect(screen.getByRole('heading', { name: 'Calepinages' })).toBeInTheDocument()
    expect(await screen.findByText('2 projets')).toBeInTheDocument()
    expect(screen.getByLabelText('Rechercher un calepinage')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nouveau calepinage/ }))
    expect(mocks.navigate).toHaveBeenCalledWith('/calepinage/nouveau')
  })

  it('les puces de la maquette v2 : Tous, Brouillon, Prêt à envoyer, Devis envoyé, Signé, avec leur effectif servi', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 6, next: null, previous: null, results: [AVEC_IMAGE], compteurs_etape: COMPTEURS },
    })
    rendre()
    const groupe = await screen.findByTestId('cal-liste-filtres-etat')
    const noms = [...groupe.querySelectorAll('button')].map((b) => b.textContent)
    expect(noms).toEqual(['Tous6', 'Brouillon2', 'Prêt à envoyer1', 'Devis envoyé2', 'Signé1'])
    fireEvent.click(screen.getByRole('button', { name: /^Signé/ }))
    await waitFor(() => expect(derniersParams()).toEqual({ etape_commerciale: 'signe' }))
    expect(screen.getByRole('button', { name: /^Signé/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('sans `compteurs_etape`, les puces n’affichent AUCUN nombre', async () => {
    rendre()
    const groupe = await screen.findByTestId('cal-liste-filtres-etat')
    expect([...groupe.querySelectorAll('button')].map((b) => b.textContent))
      .toEqual(['Tous', 'Brouillon', 'Prêt à envoyer', 'Devis envoyé', 'Signé'])
  })

  it('un rafraîchissement en échec garde la liste à l’écran, avec « Réessayer » ; les effectifs restent ceux de la dernière réponse', async () => {
    mocks.list.mockResolvedValue({
      data: { count: 2, next: null, previous: null, results: [AVEC_IMAGE, SANS_IMAGE], compteurs_etape: COMPTEURS },
    })
    rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    mocks.list.mockRejectedValue({ response: { status: 503, data: { detail: 'Service indisponible.' } } })
    fireEvent.click(screen.getByRole('button', { name: /^Signé/ }))
    const alerte = await screen.findByRole('alert')
    expect(within(alerte).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).toBeInTheDocument()
    expect(screen.getByTestId(`cal-vignette-${SANS_IMAGE.id}`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Brouillon/ })).toHaveTextContent('Brouillon2')
  })

  it('la ligne « kWc · panneaux · kWh/an » n’affiche que les morceaux servis', async () => {
    const complete = { ...AVEC_IMAGE, id: 301, kwc: 6.96, layout_nb_panneaux: 12, production_kwh_an: 11480, production_calculee_le: null }
    const partielle = { ...SANS_IMAGE, id: 302, kwc: null, layout_nb_panneaux: 8, production_kwh_an: null }
    const nulle = { ...SANS_IMAGE, id: 303, kwc: null, layout_nb_panneaux: null, production_kwh_an: null }
    mocks.list.mockResolvedValue({
      data: { count: 3, next: null, previous: null, results: [complete, partielle, nulle] },
    })
    rendre()
    const c1 = await screen.findByTestId('cal-vignette-301')
    // Le séparateur de milliers français est une espace fine insécable : on compare à l'espace simple.
    // ACAL1310 (langage v2) — le kWc en grand chiffre, panneaux et production à côté.
    expect(c1.textContent.replace(/\s/g, ' ')).toContain('6,96 kWc12 panneaux · 11 480 kWh/an, simulation non vérifiée')
    expect(within(c1).getByText('kWc').className).toContain('cliste-unite')
    expect(screen.getByTestId('cal-vignette-302')).toHaveTextContent('8 panneaux')
    expect(screen.getByTestId('cal-vignette-302')).not.toHaveTextContent('kWc')
    expect(screen.getByTestId('cal-vignette-303').textContent).not.toMatch(/panneau|kWc|kWh/)
  })

  it('un kWh/an n’est jamais écrit nu : la date de la simulation le suit, au jour du Maroc', () => {
    const ligne = AVEC_IMAGE
    expect(ligne.production_nature).toBe('simulation_non_verifiee')
    const lire = (sur, maintenant = new Date('2026-12-23T10:00:00Z')) =>
      morceauxMesures({ ...ligne, ...sur }, maintenant).at(-1).texte.replace(/\s/g, ' ')
    expect(lire({})).toBe('11 480 kWh/an, simulation du 02/10')
    // 23:30 UTC : déjà le lendemain à Casablanca (UTC+1 à cette date).
    expect(lire({ production_calculee_le: '2026-03-31T23:30:00Z' })).toBe('11 480 kWh/an, simulation du 01/04')
    expect(lire({}, new Date('2027-01-05T10:00:00Z'))).toBe('11 480 kWh/an, simulation du 02/10/2026')
    for (const illisible of [null, undefined, '', 'hier']) {
      expect(lire({ production_calculee_le: illisible })).toBe('11 480 kWh/an, simulation non vérifiée')
    }
  })

  it('simulation périmée (`production_nature`) : aucun kWh/an, la carte dit « simulation à refaire »', async () => {
    // Forme de l'exemple du contrat calepinage_liste.json : P50 nul + nature `simulation_perimee`.
    const perimee = {
      ...AVEC_IMAGE, id: 321, kwc: 5.72, layout_nb_panneaux: 8,
      production_kwh_an: null, production_nature: 'simulation_perimee',
    }
    const fraiche = {
      ...AVEC_IMAGE, id: 322, kwc: 6.96, layout_nb_panneaux: 12,
      production_kwh_an: 11480, production_nature: 'simulation_non_verifiee', production_calculee_le: '2026-10-02T14:20:00Z',
    }
    mocks.list.mockResolvedValue({ data: { count: 2, next: null, previous: null, results: [perimee, fraiche] } })
    rendre()
    const c1 = await screen.findByTestId('cal-vignette-321')
    expect(c1).toHaveTextContent('simulation à refaire')
    expect(c1.textContent).not.toMatch(/kWh\/an/)
    const c2 = screen.getByTestId('cal-vignette-322')
    expect(c2.textContent.replace(/\s/g, ' ')).toContain('11 480 kWh/an, simulation du 02/10')
    expect(c2).not.toHaveTextContent('simulation à refaire')
  })

  it('la grille a TROIS colonnes au plus, comme la maquette (jamais quatre)', async () => {
    const { container } = rendre()
    await screen.findByTestId(`cal-vignette-${AVEC_IMAGE.id}`)
    const grille = container.querySelector('[class*="lg:grid-cols-3"]')
    expect(grille).not.toBeNull()
    expect(grille.className).not.toMatch(/grid-cols-4/)
  })

  it('« points à régler » : seulement quand le serveur le sert et > 0 ; avatar = initiales du responsable', async () => {
    const avec = { ...AVEC_IMAGE, id: 311, points_a_regler: 1, responsable_nom: 'Hamza Bennani' }
    const sans = { ...SANS_IMAGE, id: 312 }
    mocks.list.mockResolvedValue({ data: { count: 2, next: null, previous: null, results: [avec, sans] } })
    rendre()
    const carteAvec = await screen.findByTestId('cal-vignette-311')
    expect(carteAvec).toHaveTextContent('1 point à régler')
    expect(screen.getByTestId('cal-vignette-312')).not.toHaveTextContent('à régler')
    expect(screen.getByTestId('cal-responsable-311')).toHaveTextContent('HB')
    expect(screen.getByTestId('cal-responsable-311')).toHaveTextContent('Responsable : Hamza Bennani')
  })

  // L62A-G3-01 — « 7 points à régler » renvoyait les initiales seules sur une ligne, à gauche, et la carte grandissait
  // (355 px contre 316). jsdom ne mesure pas : on lit le style calculé de la feuille de la liste.
  it('L62A-G3-01 — pied sur une ligne : la date cède, signal et initiales restent à droite ; rangées de même hauteur', async () => {
    const { readFileSync } = await import('node:fs')
    const longue = { ...AVEC_IMAGE, id: 321, points_a_regler: 7, responsable_nom: 'Hamza Bennani' }
    mocks.list.mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [longue] } })
    rendre()
    const carte = await screen.findByTestId('cal-vignette-321')
    const feuille = document.createElement('style')
    feuille.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/57-liste.css`, 'utf8')
    document.head.appendChild(feuille)
    try {
      const pied = carte.querySelector('.cliste-pied')
      // Lot 69 — la date ne se coupe jamais (« … ») : le pied passe à la ligne, la date garde sa largeur entière.
      expect(getComputedStyle(pied).flexWrap).toBe('wrap')
      const [date] = pied.children
      expect(getComputedStyle(date).flexShrink).toBe('0')
      expect(getComputedStyle(date).textOverflow).not.toBe('ellipsis')
      expect(getComputedStyle(date).whiteSpace).toBe('nowrap')
      // Lot 90 — seul le mot « Modifié » peut céder dans une carte étroite (`@container`) : il reste lu, la date est hors de ce mot.
      expect(date.querySelector('.cliste-modifie-mot').textContent).toBe('Modifié ')
      expect(date.textContent).toMatch(/^Modifié \S/)
      expect(getComputedStyle(within(pied).getByTestId('cal-signal-321')).flexShrink).toBe('0')
      expect(pied.lastElementChild).toBe(screen.getByTestId('cal-responsable-321'))
      expect(getComputedStyle(carte.closest('.grid')).gridAutoRows).toBe('1fr')
    } finally {
      feuille.remove()
    }
  })

  it('ACAL1310 — le verdict rangé : « N points à régler », « À relire » si le document a changé, rien sinon ; l’état sur l’aperçu', async () => {
    // Les trois cas du contrat : rangé (1 point), jamais lu (null), périmé (null + « à relire »).
    const range = { ...AVEC_IMAGE, id: 341 }
    const jamais = { ...CLIENT_SEUL, id: 342 }
    const perime = { ...SANS_IMAGE, id: 343 }
    const zero = { ...AVEC_IMAGE, id: 344, points_a_regler: 0 }
    mocks.list.mockResolvedValue({ data: { count: 4, next: null, previous: null, results: [range, jamais, perime, zero] } })
    rendre()
    expect(await screen.findByTestId('cal-signal-341')).toHaveTextContent('1 point à régler')
    expect(screen.queryByTestId('cal-signal-342')).toBeNull()
    expect(screen.getByTestId('cal-signal-343')).toHaveTextContent('À relire')
    expect(screen.getByTestId('cal-signal-343')).toHaveAttribute('data-ton', 'relire')
    expect(screen.queryByTestId('cal-signal-344')).toBeNull()
    const etat = within(screen.getByTestId('cal-vignette-341')).getByText('Devis envoyé')
    expect(etat.className).toContain('cliste-etat')
    expect(etat.closest('.cliste-apercu')).not.toBeNull()
  })

  it('la ville se lit sur le client rattaché, à défaut sur le lead', async () => {
    const parLead = { ...SANS_IMAGE, id: 321, client_apercu: null, lead: { id: 1, nom: 'L', ville: 'Fès', supprime: false } }
    mocks.list.mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [parLead] } })
    rendre()
    expect(await screen.findByTestId('cal-vignette-321')).toHaveTextContent('Fès')
  })

  it('le titre de la carte est le client (puis la ville), le nom propre passe en petit ; sans rattachement il reste le titre', async () => {
    const lie = { ...SANS_IMAGE, id: 331, nom: 'ACAL987 Toiture x7', client_apercu: { id: 4, nom: 'Villa Bennani' }, lead: { id: 5, nom: 'Villa Bennani', ville: 'Casablanca', supprime: false } }
    const libre = { ...SANS_IMAGE, id: 332, nom: 'Toiture libre', client_apercu: null, lead: null }
    mocks.list.mockResolvedValue({ data: { count: 2, next: null, previous: null, results: [lie, libre] } })
    rendre()
    const carte = await screen.findByTestId('cal-vignette-331')
    expect(within(carte).getByText('Villa Bennani').className).toContain('font-semibold')
    expect(carte).toHaveTextContent('Casablanca')
    expect(within(carte).getByTestId('liste-vignette-nom')).toHaveTextContent('ACAL987 Toiture x7')
    const libreCarte = screen.getByTestId('cal-vignette-332')
    expect(within(libreCarte).getByText('Toiture libre').className).toContain('font-semibold')
    expect(within(libreCarte).queryByTestId('liste-vignette-nom')).toBeNull()
    expect(screen.getByPlaceholderText('Client, ville ou lead')).toBeInTheDocument()
  })

  it('ACAL1336 — sans image, la carte dessine les pans servis ; sans tracé, « Aucun aperçu »', async () => {
    const trace = { ...SANS_IMAGE, id: 351, apercu_toit: AVEC_IMAGE.apercu_toit }
    const rien = { ...SANS_IMAGE, id: 352 }
    mocks.list.mockResolvedValue({ data: { count: 3, next: null, previous: null, results: [trace, rien, AVEC_IMAGE] } })
    rendre()
    const carte = await screen.findByTestId('cal-vignette-351')
    const polygones = carte.querySelectorAll('[data-testid="cal-vignette-toit"] polygon')
    expect(polygones).toHaveLength(AVEC_IMAGE.apercu_toit.contours.length)
    expect(polygones[0].getAttribute('points')).toBe(
      AVEC_IMAGE.apercu_toit.contours[0].map(([x, y]) => `${x},${y}`).join(' '))
    expect(within(carte).queryByText('Aucun aperçu')).toBeNull()
    expect(within(screen.getByTestId('cal-vignette-352')).getByText('Aucun aperçu')).toBeInTheDocument()
    // Une image servie reste l'aperçu (le tracé ne la remplace pas).
    expect(within(screen.getByTestId(`cal-vignette-${AVEC_IMAGE.id}`)).getByTestId('cal-vignette-image')).toBeInTheDocument()
  })

  it('ACAL2098 — la vignette cadre le toit sur sa boîte englobante', async () => {
    const etroit = { ...SANS_IMAGE, id: 353, apercu_toit: { viewBox: '0 0 100 100',
      contours: [[[10, 40], [90, 40], [90, 60], [10, 60]]] } }
    mocks.list.mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [etroit] } })
    rendre()
    const carte = await screen.findByTestId('cal-vignette-353')
    const [x, y, l, h] = carte.querySelector('[data-testid="cal-vignette-toit"] svg')
      .getAttribute('viewBox').split(' ').map(Number)
    // Chaque sommet est dans le cadre, et le cadre colle au toit (marge bornée) : pas un 0 0 100 100 fixe.
    expect(x).toBeLessThanOrEqual(10); expect(x + l).toBeGreaterThanOrEqual(90)
    expect(y).toBeLessThanOrEqual(40); expect(y + h).toBeGreaterThanOrEqual(60)
    expect(l).toBeLessThan(100); expect(h).toBeLessThan(40)
  })

  it('une image qui ne se charge pas retombe sur « Aucun aperçu »', async () => {
    const sansTrace = { ...AVEC_IMAGE, apercu_toit: null }
    mocks.list.mockResolvedValue({ data: { count: 1, next: null, previous: null, results: [sansTrace] } })
    rendre()
    const img = await screen.findByTestId('cal-vignette-image')
    fireEvent.error(img)
    expect(await screen.findByTestId('cal-vignette-sans-image')).toHaveTextContent('Aucun aperçu')
    expect(screen.queryByTestId('cal-vignette-image')).toBeNull()
  })

  it('sans `calepinage_gerer` (Technicien) : aucun « Nouveau calepinage », et la liste vide ne propose pas « Créer un calepinage »', async () => {
    const magasin = configureStore({ reducer: { auth: () => ({ role: 'normal', permissions: ['calepinage_voir', 'calepinage_releve'] }) } })
    const monter = () => render(
      <Provider store={magasin}>
        <MemoryRouter><ThemeProvider><CalepinageList /></ThemeProvider></MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter()
    await screen.findByTestId('cal-liste-filtres-etat')
    expect(screen.queryByRole('button', { name: /Nouveau calepinage/ })).toBeNull()
    unmount()
    mocks.list.mockResolvedValue({ data: { count: 0, next: null, previous: null, results: [] } })
    monter()
    expect(await screen.findByText(/Aucun calepinage pour l’instant/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Créer un calepinage/ })).toBeNull()
    expect(screen.queryByText(/choisissez-en un/)).toBeNull()
  })

  it('avec `calepinage_gerer` : le bouton « Nouveau calepinage » est proposé', async () => {
    const magasin = configureStore({ reducer: { auth: () => ({ role: 'normal', permissions: ['calepinage_voir', 'calepinage_gerer'] }) } })
    render(
      <Provider store={magasin}>
        <MemoryRouter><ThemeProvider><CalepinageList /></ThemeProvider></MemoryRouter>
      </Provider>,
    )
    expect(await screen.findByRole('button', { name: /Nouveau calepinage/ })).toBeInTheDocument()
  })

  it('« Mes calepinages » : absent sans personne connectée', async () => {
    rendre()
    await screen.findByTestId('cal-liste-filtres-etat')
    expect(screen.queryByRole('button', { name: 'Mes calepinages' })).toBeNull()
  })

  it('« Mes calepinages » : filtre `?responsable=<mon id>` puis le retire', async () => {
    const magasin = configureStore({ reducer: { auth: () => ({ user: { id: 3 } }) } })
    render(
      <Provider store={magasin}>
        <MemoryRouter><ThemeProvider><CalepinageList /></ThemeProvider></MemoryRouter>
      </Provider>,
    )
    const puce = await screen.findByRole('button', { name: 'Mes calepinages' })
    fireEvent.click(puce)
    await waitFor(() => expect(derniersParams()).toEqual({ responsable: '3' }))
    expect(puce).toHaveAttribute('aria-pressed', 'true')
    // « mon id » n'est pas un filtre avancé : la barre reste repliée.
    expect(screen.getByTestId('acal957-filtres').className).toContain('hidden')
    fireEvent.click(puce)
    await waitFor(() => expect(derniersParams()).toEqual({}))
  })
})

describe('CalepinageList.helpers — modifieDe / initiales', () => {
  const MAINTENANT = new Date('2026-11-22T16:00:00Z')

  it('modifieDe : aujourd’hui, hier, puis la date', () => {
    expect(modifieDe('2026-11-22T14:41:00Z', MAINTENANT)).toBe("Modifié aujourd'hui à 14:41")
    expect(modifieDe('2026-11-21T17:20:00Z', MAINTENANT)).toBe('Modifié hier à 17:20')
    expect(modifieDe('2026-10-18T09:00:00Z', MAINTENANT)).toBe('Modifié 18 octobre')
    expect(modifieDe('2025-11-18T09:00:00Z', MAINTENANT)).toBe('Modifié 18 novembre 2025')
    expect(modifieDe(null, MAINTENANT)).toBeNull()
  })

  it('initiales : deux lettres au plus, null sans nom', () => {
    expect(initiales('Hamza Bennani')).toBe('HB')
    expect(initiales('demo_admin')).toBe('D')
    expect(initiales('Exemple (votre fiche d’essai)')).toBe('EV')
    expect(initiales('')).toBeNull()
  })
})

describe('CalepinageList.helpers — identiteCarte / apercuVide', () => {
  it('identiteCarte : client, sinon lead, sinon nom propre', () => {
    expect(identiteCarte({ nom: 'N', client_apercu: { nom: 'C' }, lead: { nom: 'L', ville: 'Fès' } }))
      .toEqual({ titre: 'C', ville: 'Fès', propre: 'N' })
    expect(identiteCarte({ nom: 'N', lead: { nom: 'L', ville: 'Rabat' } }))
      .toEqual({ titre: 'L', ville: 'Rabat', propre: 'N' })
    expect(identiteCarte({ nom: 'N' })).toEqual({ titre: 'N', ville: null, propre: null })
    expect(identiteCarte({ nom: 'Pareil', client_apercu: { nom: 'Pareil' } }).propre).toBeNull()
  })

  it('apercuVide : tout blanc ou transparent = vide ; un pixel sombre = non', () => {
    expect(apercuVide(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0]))).toBe(true)
    expect(apercuVide(new Uint8ClampedArray([255, 255, 255, 255, 20, 30, 40, 255]))).toBe(false)
    expect(apercuVide(new Uint8ClampedArray([]))).toBe(false)
  })
})
