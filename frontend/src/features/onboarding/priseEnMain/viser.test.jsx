/* Le bouton doré « Le faire maintenant » a toujours un effet (B04, C-06, A-02) : il mène à
   l'écran du geste ; si l'on y est déjà, il montre l'endroit ; sans endroit, il le dit. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import CartePriseEnMain from './CartePriseEnMain'
import PanneauAide from './PanneauAide'
import { creerFicheExemple, lireFicheExemple, signalerOuverture } from './priseEnMainApi'
import { LIEUX, adresseDe, chemin } from './commun'
import { designer, oublier, useViser } from './viser'
import { nomEcran } from './nomEcran'
import { tailles } from './taillesEcrites'
// Z18 A3-02 — les écrans où vivent les repères (lus comme texte).
import relancesPage from '../../../pages/crm/RelancesSuiviPage.jsx?raw'
import identityRail from '../../crm/workspace/IdentityRail.jsx?raw'
import sectionVisite from '../../crm/workspace/sections/SectionVisite.jsx?raw'
import devisTab from '../../crm/workspace/DevisTab.jsx?raw'
import visiteTab from '../../crm/workspace/VisiteTab.jsx?raw'
import maJournee from '../../../pages/visites/MaJourneePage.jsx?raw'
import { Provider } from 'react-redux'
import { matchPath } from 'react-router-dom'
import { estAutoriseEntree } from '../../../router/moduleGating'
import crm from '../../crm/module.config'
import ventes from '../../ventes/module.config'
import visites from '../../visites/module.config'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

// Un repère jamais paru reste guetté huit secondes, au-delà du test qui l'a demandé.
afterEach(oublier)

const donnees = contrat.exemple // geste suivant : envoyer_whatsapp, sur /crm/relances
const technicien = {
  ...donnees,
  geste_suivant: 'pointer_arrivee',
  paliers: [{
    cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 1, total: 2,
    gestes: [
      { cle: 'ouvrir_ma_journee', titre: 'Ouvrir ma journée', pourquoi: 'Voir vos chantiers.', se_coche_quand: 'la journée est ouverte', module: 'Ma journée', chemin: '/ma-journee', ancre: 'geste-ouvrir-ma-journee', etat: 'fait', fait_le: null, preuve: null },
      { cle: 'pointer_arrivee', titre: 'Pointer mon arrivée', pourquoi: 'Dire que vous y êtes.', se_coche_quand: 'l\'arrivée est pointée', module: 'Ma journée', chemin: '/ma-journee', ancre: 'geste-pointer-arrivee', etat: 'a_faire', fait_le: null, preuve: null },
    ],
  }],
}
const lire = () => Promise.resolve(donnees)

const Ou = () => {
  const { pathname, search, state } = useLocation()
  return (<><output data-testid="ou">{pathname + search}</output><output data-testid="demande">{state?.viser?.cle}</output></>)
}
function monter(ui, chemin = '/crm/relances') {
  return render(<MemoryRouter initialEntries={[chemin]}>{ui}<Ou /></MemoryRouter>)
}
const ou = () => screen.getByTestId('ou').textContent
const dore = () => screen.findByRole('link', { name: /^Envoyer le message WhatsApp/ })
/* La fiche d'exemple : son bouton WhatsApp porte le repère, comme sur le vrai écran. Celui que
   la feuille de style cache (rail, au téléphone) ne compte pas. */
const Fiche = () => (useLocation().pathname.startsWith('/crm/leads/') ? (
  <>
    <button type="button" data-aide="geste-envoyer-whatsapp" style={{ display: 'none' }}>caché</button>
    <button type="button" data-aide="geste-envoyer-whatsapp">WhatsApp de la fiche</button>
    <button type="button" data-aide="geste-fixer-rappel">Relance le</button>
  </>
) : null)
const bouton = () => screen.findByRole('button', { name: 'WhatsApp de la fiche' })

describe('Le bouton doré de la carte', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lireFicheExemple.mockResolvedValue({ fiche: null })
  })

  it('déjà sur l’écran : montre l’endroit du geste, y pose le focus, ne bouge pas', async () => {
    const vu = vi.fn()
    monter(
      <>
        <CartePriseEnMain variante="bureau" lire={lire} />
        <button type="button" data-aide="geste-envoyer-whatsapp" ref={(n) => { if (n) n.scrollIntoView = vu }}>WhatsApp</button>
      </>,
    )
    await userEvent.click(await dore())
    const cible = screen.getByRole('button', { name: 'WhatsApp' })
    expect(cible).toHaveFocus()
    expect(cible.style.outline).toContain('solid')
    expect(vu).toHaveBeenCalled()
    expect(ou()).toBe('/crm/relances')
    expect(screen.queryByRole('status', { name: 'Geste introuvable' })).toBeNull()
    expect(signalerOuverture).toHaveBeenCalledWith('envoyer_whatsapp')
  })

  it('déjà sur l’écran sans ligne ni fiche : le dit, propose la fiche, puis y montre le geste', async () => {
    creerFicheExemple.mockResolvedValue({ fiche: { lead: 9, avis: null } })
    monter(<><CartePriseEnMain variante="bureau" lire={lire} /><Fiche /></>)
    await userEvent.click(await dore())
    const dit = await screen.findByRole('status', { name: 'Geste introuvable' })
    expect(dit).toHaveTextContent('n’est pas à l’écran')
    expect(ou()).toBe('/crm/relances')
    await userEvent.click(await screen.findByRole('button', { name: 'Ouvrir ma fiche d’exemple' }))
    await waitFor(() => expect(ou()).toBe('/crm/leads/9'))
    const cible = await bouton()
    await waitFor(() => expect(cible).toHaveFocus())
  })

  // Z11 A2-05 — la ligne n'a plus le bouton (touche faite) : la fiche d'exemple l'a.
  it('sans ligne, avec une fiche d’exemple : mène à elle et y montre le bouton', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { lead: 4 } })
    monter(<><CartePriseEnMain variante="bureau" lire={lire} /><Fiche /></>)
    await userEvent.click(await dore())
    await waitFor(() => expect(ou()).toBe('/crm/leads/4'))
    const cible = await bouton()
    await waitFor(() => expect(cible).toHaveFocus())
    expect(screen.queryByRole('status', { name: 'Geste introuvable' })).toBeNull()
    expect(creerFicheExemple).not.toHaveBeenCalled()
  })

  // Z11 A2-08 — même chose pour le rappel : le champ « Relance le » de la fiche.
  it('rappel sans ligne : mène à la fiche d’exemple et y montre la date de relance', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { lead: 4 } })
    const rappel = {
      ...donnees,
      geste_suivant: 'fixer_rappel',
      paliers: donnees.paliers.map((p) => ({
        ...p, gestes: p.gestes.map((g) => (g.cle === 'fixer_rappel' ? { ...g, etat: 'a_faire' } : g)),
      })),
    }
    monter(<><CartePriseEnMain variante="bureau" lire={() => Promise.resolve(rappel)} /><Fiche /></>)
    await userEvent.click(await screen.findByRole('link', { name: /^Fixer un rappel/ }))
    await waitFor(() => expect(ou()).toBe('/crm/leads/4'))
    const cible = await screen.findByRole('button', { name: 'Relance le' })
    await waitFor(() => expect(cible).toHaveFocus())
  })

  // Z18 A3-01 — l'écran d'arrivée se lit après le clic : le repère est montré dès qu'il paraît.
  it('depuis un autre écran : y mène et montre le repère dès qu’il paraît', async () => {
    const Relances = () => {
      const { pathname } = useLocation()
      const [lue, setLue] = useState(false)
      useEffect(() => {
        if (pathname !== '/crm/relances') return undefined
        const t = setTimeout(() => setLue(true), 50)
        return () => clearTimeout(t)
      }, [pathname])
      return lue ? <button type="button" data-aide="geste-envoyer-whatsapp">WhatsApp de la ligne</button> : null
    }
    monter(<><CartePriseEnMain variante="paliers" lire={lire} /><Relances /></>, '/apps')
    await userEvent.click(await screen.findByRole('link', { name: /Envoyer le message WhatsApp/ }))
    // La fiche d'exemple se lit d'abord : la navigation suit le clic, elle n'est pas dedans.
    await waitFor(() => expect(ou()).toBe('/crm/relances'))
    const cible = await screen.findByRole('button', { name: 'WhatsApp de la ligne' })
    await waitFor(() => expect(cible).toHaveFocus())
  })

  // Z18 A3-01 — la page s'allonge après coup (fiche lue, consigne posée) : le repère reparti
  // hors de l'écran est ramené ; la main posée sur l'écran arrête ce recadrage.
  const repousse = async () => {
    const vu = vi.fn()
    monter(
      <>
        <CartePriseEnMain variante="bureau" lire={lire} />
        <button type="button" data-aide="geste-envoyer-whatsapp" ref={(n) => {
          if (!n) return
          n.scrollIntoView = vu
          n.getBoundingClientRect = () => ({ top: window.innerHeight + 300, bottom: window.innerHeight + 344 })
        }}>WhatsApp</button>
      </>,
    )
    await userEvent.click(await dore())
    expect(vu).toHaveBeenCalledTimes(1)
    return vu
  }

  it('le repère repoussé hors de l’écran est ramené en vue', async () => {
    const vu = await repousse()
    await waitFor(() => expect(vu.mock.calls.length).toBeGreaterThan(1))
  })

  // Au téléphone, la zone de la fiche s'arrête avant le bas de la fenêtre : le repère peut y
  // être masqué alors que ses coordonnées sont dans la fenêtre.
  it('le repère dans la fenêtre mais masqué est ramené en vue', async () => {
    document.elementFromPoint = () => document.body
    const vu = vi.fn()
    monter(
      <>
        <CartePriseEnMain variante="bureau" lire={lire} />
        <button type="button" data-aide="geste-envoyer-whatsapp" ref={(n) => {
          if (!n) return
          n.scrollIntoView = vu
          n.getBoundingClientRect = () => ({ top: 636, bottom: 657, left: 30, width: 90, height: 21 })
        }}>WhatsApp</button>
      </>,
    )
    await userEvent.click(await dore())
    try {
      await waitFor(() => expect(vu.mock.calls.length).toBeGreaterThan(1))
    } finally { delete document.elementFromPoint }
  })

  it('la personne fait défiler : on ne ramène plus', async () => {
    const vu = await repousse()
    window.dispatchEvent(new Event('wheel'))
    await new Promise((fini) => { setTimeout(fini, 900) })
    expect(vu).toHaveBeenCalledTimes(1)
  })

  it('technicien : un bouton éteint se montre par ce qui l’entoure', async () => {
    monter(
      <>
        <CartePriseEnMain variante="journee" donnees={technicien} />
        <div data-testid="bloc"><button type="button" data-aide="geste-pointer-arrivee" disabled>Arrivé</button></div>
      </>, '/ma-journee',
    )
    await userEvent.click(screen.getByRole('link', { name: /Le faire maintenant/ }))
    expect(screen.getByTestId('bloc')).toHaveFocus()
  })

  it('technicien sans repère à l’écran : « Ma journée » reçoit la demande, pas de fiche d’exemple', async () => {
    monter(<CartePriseEnMain variante="journee" donnees={technicien} />, '/ma-journee')
    await userEvent.click(screen.getByRole('link', { name: /Le faire maintenant/ }))
    await waitFor(() => expect(screen.getByTestId('demande').textContent).toBe('pointer_arrivee'))
    expect(screen.queryByRole('button', { name: 'Ouvrir ma fiche d’exemple' })).toBeNull()
  })
})


describe('Le bouton doré de l’aide, au téléphone', () => {
  const avant = window.matchMedia
  beforeEach(() => {
    vi.clearAllMocks()
    lireFicheExemple.mockResolvedValue({ fiche: null })
    window.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
  })
  afterEach(() => { window.matchMedia = avant })

  it('se ferme et montre l’endroit du geste', async () => {
    const fermer = vi.fn()
    monter(
      <>
        <PanneauAide donnees={donnees} ecran="/crm/relances" onFermer={fermer} />
        <button type="button" data-aide="geste-envoyer-whatsapp">WhatsApp</button>
      </>,
    )
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    expect(fermer).toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'WhatsApp' })).toHaveFocus())
    expect(ou()).toBe('/crm/relances')
  })

  it('la recherche trouve un geste d’un autre écran, ou dit qu’il n’y a rien (C04)', async () => {
    monter(<PanneauAide donnees={technicien} ecran="/crm/relances" onFermer={() => {}} />)
    const champ = screen.getByRole('searchbox', { name: 'Chercher un geste' })
    await userEvent.type(champ, 'arrivee')
    await userEvent.click(screen.getByRole('button', { name: /Pointer mon arrivée/ }))
    expect(screen.getByRole('link', { name: 'Y aller' })).toHaveAttribute('href', '/ma-journee')
    expect(screen.queryByText('Aucun geste à faire sur cet écran.')).not.toBeInTheDocument()

    await userEvent.clear(champ)
    await userEvent.type(champ, 'zzz')
    expect(screen.getByText('Rien trouvé pour « zzz »')).toHaveAttribute('role', 'status')
    await userEvent.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect(champ).toHaveValue('')
    expect(screen.getByText('Les gestes de cet écran')).toBeInTheDocument()
  })

  it('sans référent, « rien trouvé » ne renvoie pas vers lui (C04)', async () => {
    monter(<PanneauAide donnees={{ ...technicien, referent: null }} ecran="/crm/relances" onFermer={() => {}} />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher un geste' }), 'zzz')
    expect(screen.getByText('Essayez un autre mot.')).toBeInTheDocument()
  })

  it('pas plus de cinq tailles de texte (K15, B13)', async () => {
    const [palier] = technicien.paliers
    const avecNouvelle = {
      ...technicien, mots: [{ texte: 'Bon début.', auteur: 'Salma', le: '2027-01-04T09:00:00Z' }],
      paliers: [{ ...palier, gestes: [...palier.gestes, { ...palier.gestes[1], cle: 'signer_securite', titre: 'Signer la fiche sécurité' }] }],
    }
    monter(<PanneauAide donnees={avecNouvelle} ecran="/crm/relances" onFermer={() => {}} />)
    expect(screen.getByText('Bon début.', { exact: false })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Revoir' }))
    // L’aide seule : le repère d’adresse du test n’en fait pas partie. Le champ reste à 16,
    // taille imposée au téléphone (deploy/01-base.css, pas de zoom iOS) : cinq au plus.
    expect(tailles(screen.getByRole('complementary', { name: 'Aide' }))).toEqual([13, 15, 16, 17, 22])
  })

  it('sans ligne : reste ouverte et le dit', async () => {
    const fermer = vi.fn()
    monter(<PanneauAide donnees={donnees} ecran="/crm/relances" onFermer={fermer} />)
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    expect(await screen.findByRole('status', { name: 'Geste introuvable' })).toBeInTheDocument()
    expect(fermer).not.toHaveBeenCalled()
  })
})

describe('L’aide sur la fiche d’un lead (A-06)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('propose les gestes qui se font depuis la fiche', () => {
    monter(<PanneauAide donnees={donnees} ecran="/crm/leads/9" onFermer={() => {}} />, '/crm/leads/9')
    expect(screen.queryByText('Aucun geste sur cet écran.')).toBeNull()
    expect(screen.getByRole('button', { name: /Envoyer le message WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Planifier/ })).toBeInTheDocument()
  })
})

// Z5-7 — le registre ne nomme qu'un écran par geste ; il s'en fait aussi ailleurs.
describe('L’aide sur le chantier et sur la fiche (Z5-7)', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ['/ma-journee/sur-le-toit/9', '/ma-journee', ['cocher_materiel', 'pointer_arrivee', 'signer_securite',
      'prendre_photos', 'remplir_fiche', 'scanner_series', 'noter_consommation', 'signaler_reserve']],
    ['/ma-journee/fin-de-journee/9', '/ma-journee', ['signer_fin_journee', 'cloturer_chantier']],
    ['/crm/leads/9', '/ventes/devis', ['creer_devis', 'voir_pdf_devis', 'envoyer_devis']],
  ])('%s propose les gestes qui s’y font', (ecran, menu, cles) => {
    const gestes = [...cles, 'ailleurs'].map((cle) => ({
      ...technicien.paliers[0].gestes[1], cle, titre: `geste ${cle}`, chemin: menu, ancre: `geste-${cle}`,
    }))
    const ses = { ...technicien, paliers: [{ ...technicien.paliers[0], gestes }] }
    monter(<PanneauAide donnees={ses} ecran={ecran} onFermer={() => {}} />, ecran)
    for (const cle of cles) expect(screen.getByRole('button', { name: new RegExp(`geste ${cle}`) })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /geste ailleurs/ })).toBeNull()
  })
})

// Z8-2 — la matrice geste × écran de départ : « Le faire maintenant » mène toujours à l'endroit.
describe('Le technicien n’est jamais dans une impasse (C01, C02)', () => {
  beforeEach(() => vi.clearAllMocks())

  const PARTIES = {
    cocher_materiel: 'prep', pointer_arrivee: 'trajet', signer_securite: 'safety', prendre_photos: 'photos',
    remplir_fiche: 'fiche', scanner_series: 'serials', noter_consommation: 'conso', signaler_reserve: 'reserves',
    signer_fin_journee: 'signature', cloturer_chantier: null,
  }
  const DEPARTS = ['/ma-journee', '/ma-journee/sur-le-toit/9', '/ma-journee/fin-de-journee/9', '/crm/leads/9']
  const matrice = Object.keys(PARTIES).flatMap((cle) => DEPARTS.map((depart) => [cle, depart]))
  const gesteDe = (cle) => ({
    ...technicien.paliers[0].gestes[1], cle, titre: `geste ${cle}`, ancre: `geste-${cle}`,
  })

  it('la matrice couvre tous les gestes qui ont un lieu', () => {
    expect(Object.keys(LIEUX).sort()).toEqual(Object.keys(PARTIES).sort())
  })

  // Le même `viser` sert la carte, « ? Aide » et « Y aller ».
  function Bouton({ geste, fermer }) {
    const { absent, viser } = useViser()
    return (<><a href="/ma-journee" onClick={(clic) => viser(geste, clic, fermer)}>Y aller</a>{absent && <p>introuvable</p>}</>)
  }
  const toucher = async (cle, depart) => {
    const fermer = vi.fn()
    monter(<Bouton geste={gesteDe(cle)} fermer={fermer} />, depart)
    await userEvent.click(screen.getByRole('link', { name: 'Y aller' }))
    return fermer
  }

  it.each(matrice)('%s depuis %s', async (cle, depart) => {
    const fermer = await toucher(cle, depart)
    const chantier = depart.includes('/9') && depart.startsWith('/ma-journee')
    const partie = PARTIES[cle]
    const voulu = !chantier ? '/ma-journee'
      : partie ? `/ma-journee/sur-le-toit/9?detail=${partie}` : '/ma-journee/fin-de-journee/9'
    await waitFor(() => expect(ou()).toBe(voulu))
    // Hors d'un chantier, « Ma journée » reçoit la demande et trouve le chantier du jour.
    expect(screen.getByTestId('demande').textContent).toBe(chantier ? '' : cle)
    expect(fermer).toHaveBeenCalled()
    expect(screen.queryByText('introuvable')).toBeNull()
  })

  it('le repère d’un écran qu’on vient d’ouvrir reçoit le focus dès qu’il paraît', async () => {
    await toucher('prendre_photos', '/ma-journee/sur-le-toit/9')
    const tard = document.createElement('button')
    tard.dataset.aide = 'geste-prendre_photos'
    tard.scrollIntoView = vi.fn()
    document.body.append(tard)
    await waitFor(() => expect(tard).toHaveFocus())
    expect(tard.scrollIntoView).toHaveBeenCalled()
    tard.remove()
  })

  it('la carte nomme le vrai endroit, pas « Ma journée »', () => {
    expect(nomEcran(gesteDe('signaler_reserve'))).toBe('le chantier du jour')
    expect(nomEcran(gesteDe('cloturer_chantier'))).toBe('la fin de journée')
  })

  // B4-01 — le geste de signature mène au cadre de signature ; signé, il reste à finir la journée.
  it('B4-01 — la signature mène à sa zone ; déjà signée, à la fin de journée', () => {
    expect(adresseDe('signer_fin_journee', 9)).toBe('/ma-journee/sur-le-toit/9?detail=signature')
    expect(adresseDe('signer_fin_journee', 9, { signe: true })).toBe('/ma-journee/fin-de-journee/9')
    expect(adresseDe('prendre_photos', 9, { signe: true })).toBe('/ma-journee/sur-le-toit/9?detail=photos')
    expect(nomEcran(gesteDe('signer_fin_journee'))).toBe('le chantier du jour')
  })
})

describe('Z18 A3-02/07/09 — une destination par geste de la commerciale', () => {
  const gestes = donnees.paliers.flatMap((p) => p.gestes)
  // Le geste → l'écran qui porte son repère, et ce qui s'ouvre sur la fiche pour le montrer.
  const DESTINATIONS = {
    noter_appel: { ecran: identityRail },
    envoyer_whatsapp: { ecran: identityRail },
    fixer_rappel: { ecran: identityRail },
    planifier_visite: { ecran: sectionVisite },
    creer_devis: { ecran: devisTab, onglet: 'devis' },
    voir_pdf_devis: { ecran: devisTab, onglet: 'devis' },
    envoyer_devis: { ecran: devisTab, onglet: 'devis' },
    terminer_visite: { ecran: visiteTab, onglet: 'visite' },
  }
  // La file du jour a son propre écran ; les deux derniers, la fiche d'exemple ne les permet pas.
  const AILLEURS = ['ouvrir_file_du_jour', 'noter_decision', 'encaisser_paiement']
  const Aller = ({ geste, fermer }) => {
    const { viser, absent } = useViser()
    return (<><Link to={chemin(geste)} onClick={(clic) => viser(geste, clic, fermer)}>Y aller</Link>
      {absent && <output>absent : {absent.cle}</output>}</>)
  }
  // La section « Visite technique » du centre, repliée comme sur la vraie fiche.
  const Centre = () => {
    const [ouverte, setOuverte] = useState(false)
    if (!useLocation().pathname.startsWith('/crm/leads/')) return null
    return (
      <div className="lw-center"><section data-nav-id="visite">
        <button type="button" className="lw-section-head" aria-expanded={ouverte} onClick={() => setOuverte(true)}>Visite</button>
        {ouverte && <button type="button" data-aide="geste-planifier-visite">Planifier</button>}
      </section></div>
    )
  }

  beforeEach(() => { vi.clearAllMocks(); lireFicheExemple.mockResolvedValue({ fiche: { lead: 103 } }) })

  it('A3-09 : depuis la file, la file qui répond garde la main, sans quitter l’écran', async () => {
    const geste = gestes.find((g) => g.cle === 'noter_appel')
    const repondre = (e) => { e.preventDefault(); e.detail.montrer() }
    window.addEventListener('relances:montrer-exemple', repondre)
    try {
      monter(<><Aller geste={geste} /><Centre /></>, '/crm/relances')
      await userEvent.click(screen.getByRole('link', { name: 'Y aller' }))
      expect(ou()).toBe('/crm/relances')
      expect(lireFicheExemple).not.toHaveBeenCalled()
    } finally { window.removeEventListener('relances:montrer-exemple', repondre) }
  })

  it.each([
    ['sans fiche : « ? Aide » reste ouverte et le dit', null, 0],
    ['fiche gardée mais hors de la file : « ? Aide » se ferme et la fiche s’ouvre', { lead: 103 }, 1],
  ])('F1, depuis la file, %s', async (_cas, fiche, fermetures) => {
    lireFicheExemple.mockResolvedValue({ fiche })
    const geste = gestes.find((g) => g.cle === 'envoyer_whatsapp')
    const repondre = (e) => { e.preventDefault(); e.detail.sinon() }
    const fermer = vi.fn()
    window.addEventListener('relances:montrer-exemple', repondre)
    try {
      monter(<Aller geste={geste} fermer={fermer} />, '/crm/relances')
      await userEvent.click(screen.getByRole('link', { name: 'Y aller' }))
      if (fiche) await waitFor(() => expect(ou()).toBe('/crm/leads/103'))
      else expect(await screen.findByText('absent : envoyer_whatsapp')).toBeInTheDocument()
      expect(fermer).toHaveBeenCalledTimes(fermetures)
    } finally { window.removeEventListener('relances:montrer-exemple', repondre) }
  })

  it('la table couvre tous les gestes du contrat', () => {
    expect([...Object.keys(DESTINATIONS), ...AILLEURS].sort()).toEqual(gestes.map((g) => g.cle).sort())
    expect(relancesPage).toContain('geste-ouvrir-file-du-jour')
  })

  it.each(Object.keys(DESTINATIONS))('%s : mène à la fiche d’exemple, qui porte son repère', async (cle) => {
    const geste = gestes.find((g) => g.cle === cle)
    const { ecran, onglet } = DESTINATIONS[cle]
    expect(ecran).toMatch(new RegExp(`${geste.ancre}['"]`))
    const demandes = []
    const noter = (e) => demandes.push(e.detail.onglet)
    window.addEventListener('lw:open-onglet', noter)
    try {
      monter(<><Aller geste={geste} /><Centre /></>, '/prise-en-main/gestes')
      await userEvent.click(screen.getByRole('link', { name: 'Y aller' }))
      await waitFor(() => expect(ou()).toBe('/crm/leads/103'))
      if (onglet) await waitFor(() => expect(demandes).toContain(onglet))
      if (cle === 'planifier_visite') await waitFor(() => expect(screen.getByRole('button', { name: 'Planifier' })).toHaveFocus())
    } finally { window.removeEventListener('lw:open-onglet', noter) }
  })
})

/* Z22 — la table de vérité : pour chaque geste de chaque rôle, le bouton doré mène à un écran que
   ce compte ouvre ET qui porte le repère ; sinon la phrase, sans bouton. Jamais un bouton vers rien.
   Les droits sont ceux de `apps/roles/permissions_registre.py` (ceux qu'une route lit). */
describe('Z22 — chaque geste du Commercial et du Commercial terrain', () => {
  const gestes = donnees.paliers.flatMap((p) => p.gestes)
  const ROLES = {
    Commercial: {
      permissions: ['crm_voir', 'crm_modifier', 'visites_voir', 'visites_creer', 'ventes_voir', 'ventes_creer', 'encaisser'],
      cles: gestes.map((g) => g.cle),
    },
    // Ses deux seuls gestes : les droits des autres lui manquent, le serveur ne les lui envoie pas.
    'Commercial terrain': {
      permissions: ['visites_voir', 'visites_creer', 'visites_modifier', 'app_visites_voir'],
      cles: ['planifier_visite', 'terminer_visite'],
    },
  }
  const PHRASE = 'Ce geste se fera sur votre premier vrai client.'
  const VRAI_CLIENT = {
    Commercial: ['noter_decision', 'encaisser_paiement'], 'Commercial terrain': ['planifier_visite'],
  }
  const SUR_LA_FICHE = {
    noter_appel: identityRail, envoyer_whatsapp: identityRail, fixer_rappel: identityRail,
    planifier_visite: sectionVisite, creer_devis: devisTab, voir_pdf_devis: devisTab,
    envoyer_devis: devisTab, terminer_visite: visiteTab,
  }
  const ECRANS = { '/crm/relances': relancesPage, '/visites': maJournee }
  const routes = [crm, ventes, visites].flatMap((c) => c.routes)
  const CAS = Object.entries(ROLES).flatMap(([role, { cles }]) => cles.map((cle) => [role, cle]))

  beforeEach(() => vi.clearAllMocks())

  it.each(CAS)('%s · %s', async (role, cle) => {
    const { permissions } = ROLES[role]
    const auth = { role: 'normal', role_nom: role, permissions }
    const store = { getState: () => ({ auth }), subscribe: () => () => {}, dispatch: () => {} }
    // La fiche d'exemple se lit avec `crm_voir` : sans lui, le serveur répond 403.
    if (permissions.includes('crm_voir')) lireFicheExemple.mockResolvedValue({ fiche: { lead: 103 } })
    else lireFicheExemple.mockRejectedValue({ response: { status: 403 } })
    // Ce que le serveur envoie à ce rôle, le geste visé encore à faire.
    const moi = { ...donnees, geste_suivant: cle, paliers: donnees.paliers.map((p) => ({
      ...p,
      gestes: p.gestes.filter((g) => ROLES[role].cles.includes(g.cle))
        .map((g) => (g.cle === cle ? { ...g, etat: 'a_faire', fait_le: null } : g)),
    })).filter((p) => p.gestes.length) }
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/prise-en-main/gestes']}>
          <CartePriseEnMain lire={() => Promise.resolve(moi)} variante="journee" /><Ou />
        </MemoryRouter>
      </Provider>,
    )
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    if (VRAI_CLIENT[role].includes(cle)) {
      expect(screen.getByRole('complementary', { name: 'Ma prise en main' }).textContent).toContain(PHRASE)
      expect(screen.queryByRole('link', { name: 'Le faire maintenant' })).toBeNull()
      return
    }
    expect(screen.queryByText(PHRASE)).toBeNull()
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    await waitFor(() => expect(ou()).not.toBe('/prise-en-main/gestes'))
    const arrivee = ou()
    const route = routes.find((r) => matchPath(r.path, arrivee))
    expect(route, arrivee).toBeTruthy()
    if (route.roles) expect(estAutoriseEntree(route, 'normal', permissions, role), arrivee).toBe(true)
    if (!permissions.includes('crm_voir')) expect(arrivee).not.toMatch(/^\/crm/)
    const ecran = arrivee === '/crm/leads/103' ? SUR_LA_FICHE[cle] : ECRANS[arrivee]
    expect(ecran, `écran de ${arrivee}`).toBeTruthy()
    expect(ecran, arrivee).toMatch(new RegExp(`${gestes.find((g) => g.cle === cle).ancre}['"]`))
  })
})

describe('B5-02 — un repère plus haut que l’écran se montre par son début', () => {
  const montrer = (height) => {
    const panneau = document.body.appendChild(document.createElement('div'))
    panneau.scrollIntoView = vi.fn()
    panneau.getBoundingClientRect = () => ({ height, top: 64, bottom: 64 + height, left: 0, width: 390 })
    designer(panneau)
    const [{ block }] = panneau.scrollIntoView.mock.calls[0]
    return { panneau, block }
  }
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

  it('le panneau des photos arrive en haut, sous l’en-tête, et n’est pas ramené sans cesse', () => {
    vi.useFakeTimers()
    const { panneau, block } = montrer(2400)
    expect(block).toBe('start')
    expect(panneau.style.scrollMarginTop).toBe('64px')
    vi.advanceTimersByTime(3000)
    expect(panneau.scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('un bouton reste centré', () => { expect(montrer(48).block).toBe('center') })

  // D1/D2 — la consigne posée au-dessus du repère se lit en entier quand le geste est désigné.
  it.each([['un panneau entier', 2400, 64], ['un bouton éteint sous la ligne', 48, 1000]])('la bulle du geste passe en haut : %s', (_, height, top) => {
    const bulle = document.body.appendChild(document.createElement('div'))
    bulle.dataset.aideBulle = 'geste-x'
    bulle.scrollIntoView = vi.fn()
    bulle.getBoundingClientRect = () => ({ height: 175, top: top - 185, bottom: top - 10, left: 0, width: 390 })
    const cadre = document.body.appendChild(document.createElement('div'))
    const cible = cadre.appendChild(document.createElement('button'))
    cible.dataset.aide = 'geste-x'
    cible.disabled = height === 48
    cible.getBoundingClientRect = () => ({ height, top, bottom: top + height, left: 0, width: 390 })
    cadre.scrollIntoView = cible.scrollIntoView = vi.fn()
    designer(cible)
    expect(bulle.scrollIntoView.mock.calls[0]?.[0].block).toBe('start')
    expect(bulle.style.scrollMarginTop).toBe('64px')
    expect(cible.scrollIntoView).not.toHaveBeenCalled()
  })
})
