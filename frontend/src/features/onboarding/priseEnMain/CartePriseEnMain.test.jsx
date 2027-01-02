import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import CartePriseEnMain from './CartePriseEnMain'
import { marquer } from './copieLocale.js'
import { heure } from './commun'
import PanneauAide from './PanneauAide'
import { creerFicheExemple, lireFicheExemple, remettrePlusTard, signalerOuverture } from './priseEnMainApi'
import { oublier } from './viser'

// Le repère encore attendu d'un écran démonté ne survit pas à son essai.
afterEach(oublier)

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.reject(new Error('hors ligne'))),
  lireFicheExemple: vi.fn(() => Promise.reject(new Error('404'))),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

const MAINTENANT = new Date('2027-01-04T10:40:00+01:00')

function monter(reponse = contrat.exemple, props = {}) {
  const lire = vi.fn(() => Promise.resolve(reponse))
  const rendu = render(
    <MemoryRouter>
      <CartePriseEnMain prenom="Yasmine" lire={lire} maintenant={MAINTENANT} {...props} />
    </MemoryRouter>,
  )
  return { ...rendu, lire }
}
const carte = () => screen.findByRole('complementary', { name: 'Ma prise en main' })

describe('CartePriseEnMain', () => {
  beforeEach(() => vi.clearAllMocks())

  it('au téléphone, chaque titre de palier couvre les gestes listés dessous (C11)', () => {
    const g = (cle, titre, plus) => ({ cle, titre, pourquoi: 'p', se_coche_quand: 'q', chemin: '/ma-journee', ancre: cle, etat: 'a_faire', fait_le: null, preuve: null, ...plus })
    const donnees = {
      ...contrat.exemple,
      geste_suivant: 'c',
      paliers: [
        { cle: 'aujourd_hui', titre: 'Aujourd’hui', gestes: [g('a', 'Cocher le matériel', { attente: true }), g('b', 'Prendre les photos', { attente: true })] },
        { cle: 'cette_semaine', titre: 'Cette semaine', gestes: [g('c', 'Remplir la fiche')] },
      ],
    }
    render(<MemoryRouter><CartePriseEnMain donnees={donnees} variante="journee" /></MemoryRouter>)
    const texte = screen.getByRole('complementary', { name: 'Ma prise en main' }).textContent
    // Le geste suivant vient sous son palier, avant les gestes à envoyer, qui gardent le leur.
    expect(texte).toMatch(/Cette semaine · 0 sur 1.*Remplir la fiche.*Aujourd’hui · 2 sur 2 · dont 2 à envoyer.*Cocher le matériel.*Prendre les photos/)
  })

  it('au téléphone, une fin de journée à moitié en file dit ce qu’il faut encore, sans la cocher', () => {
    const g = (cle, titre) => ({ cle, titre, pourquoi: 'p', se_coche_quand: 'q', chemin: '/ma-journee', ancre: cle, etat: 'a_faire', fait_le: null, preuve: null })
    const ecran = (suivant) => {
      const moi = { ...contrat.exemple, geste_suivant: suivant, paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd’hui', gestes: [g('signer_fin_journee', 'Faire signer et finir'), g('b', 'Prendre les photos')] }] }
      const ops = [{ op_type: 'intervention.retour', payload: { intervention: 7 } }]
      return <MemoryRouter><CartePriseEnMain donnees={marquer(moi, { ops })} variante="journee" /></MemoryRouter>
    }
    const dit = /Retour à envoyer\. Il faut aussi la signature du client\./
    const texte = () => screen.getByRole('complementary', { name: 'Ma prise en main' }).textContent
    const { rerender } = render(ecran('signer_fin_journee'))
    expect(screen.getAllByText(dit)).toHaveLength(1)
    // Quand un autre geste est en cours, elle reste dite, sous « À envoyer ».
    rerender(ecran('b'))
    expect(texte()).toMatch(/Prendre les photos.*À envoyer.*Faire signer et finir.*Retour à envoyer\. Il faut aussi la signature du client\./)
    expect(texte()).toContain('0 sur 2')
    expect(texte()).not.toContain('Fait, à envoyer')
  })

  it('après « Prêt », un geste nouveau ne rouvre pas le palier : la carte et l’aide le disent nouveau (B4-06)', () => {
    const g = (cle, etat) => ({ cle, titre: cle === 'n' ? 'Remplir la fiche' : `Geste ${cle}`, pourquoi: 'p', se_coche_quand: 'q',
      chemin: '/ma-journee', ancre: cle, etat, fait_le: null, preuve: null })
    const donnees = {
      ...contrat.exemple, geste_suivant: 'n', pret: { le: '2027-01-04T09:00:00+01:00', par: 'Salim Bennis' },
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd’hui', gestes: [g('j', 'fait')] },
        { cle: 'cette_semaine', titre: 'Cette semaine', gestes: [g('a', 'fait'), g('b', 'fait'), g('n', 'nouveau')] }],
    }
    const { rerender } = render(<MemoryRouter><CartePriseEnMain donnees={donnees} variante="journee" /></MemoryRouter>)
    const c = screen.getByRole('complementary', { name: 'Ma prise en main' })
    expect(c.textContent).toContain('Cette semaine · 2 sur 2 · 1 nouveau')
    expect(within(c).getByText('Nouveau', { exact: true })).toBeInTheDocument()
    expect(within(c).getByRole('img', { name: 'Cette semaine : 2 sur 2' }).children).toHaveLength(2)
    rerender(<MemoryRouter><PanneauAide donnees={donnees} ecran="/ma-journee" onFermer={() => {}} /></MemoryRouter>)
    expect(screen.getByRole('complementary', { name: 'Aide' }).textContent).toContain('3 sur 3 · 1 nouveau')
  })

  it('bureau, après « Prêt » : un geste arrivé depuis ne montre que la petite carte `Nouveaute`', async () => {
    const onFermer = vi.fn()
    render(<MemoryRouter initialEntries={['/crm/relances']}>
      <CartePriseEnMain prenom="Yasmine" donnees={contrat.exemple_valide} variante="bureau" onFermer={onFermer} />
    </MemoryRouter>)
    const c = screen.getByRole('complementary', { name: 'Ma prise en main' })
    expect(within(c).getByRole('region', { name: 'Nouveau pour vous' })).toHaveTextContent('Nouveau pour vous · 1 geste')
    expect(within(c).getByRole('heading', { level: 2, name: 'Encaisser un paiement' })).toBeInTheDocument()
    expect(within(c).getByRole('link', { name: 'L’essayer maintenant' })).toHaveAttribute('href', '/ventes/paiements')
    expect(c.textContent).toContain('Prise en main terminée, rien n’a été décoché.')
    expect(c.textContent).not.toMatch(/Bonjour|Cette semaine|Ensuite|Créer ma fiche/)
    await userEvent.click(within(c).getByRole('button', { name: 'Plus tard' }))
    expect(remettrePlusTard).toHaveBeenCalled()
    expect(onFermer).toHaveBeenCalled()
  })

  it('les deux premiers paliers faits, pas encore « Prêt » : le référent doit confirmer, dit avant « Ensuite » (B4-03)', () => {
    const g = (cle, etat) => ({ cle, titre: `Geste ${cle}`, pourquoi: 'p', se_coche_quand: 'q',
      chemin: '/ma-journee', ancre: cle, etat, fait_le: null, preuve: null })
    const donnees = {
      ...contrat.exemple, geste_suivant: 'e', pret: null,
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd’hui', gestes: [g('j', 'fait')] },
        { cle: 'cette_semaine', titre: 'Cette semaine', gestes: [g('a', 'fait'), g('b', 'sait_deja')] },
        { cle: 'ensuite', titre: 'Ensuite', gestes: [g('e', 'a_faire')] }],
    }
    const dit = 'Vos gestes sont faits. Salma doit maintenant confirmer vous avoir vu faire.'
    for (const variante of ['journee', 'bureau', 'paliers']) {
      const { container, unmount } = render(<MemoryRouter><CartePriseEnMain donnees={donnees} variante={variante} /></MemoryRouter>)
      const texte = container.textContent
      expect(texte, variante).toContain(dit)
      expect(texte.indexOf(dit), variante).toBeLessThan(texte.indexOf('Ensuite'))
      unmount()
    }
    const reste = { ...donnees, paliers: [donnees.paliers[0], { ...donnees.paliers[1], gestes: [g('a', 'a_faire')] }, donnees.paliers[2]] }
    const { container } = render(<MemoryRouter><CartePriseEnMain donnees={reste} variante="journee" /></MemoryRouter>)
    expect(container.textContent).not.toContain('doit maintenant confirmer')
  })

  it('compte 2 sur 3 sans les gestes déjà sus', async () => {
    monter()
    const c = await carte()
    expect(c.textContent).toContain('2 sur 3 aujourd\'hui')
    const barre = within(c).getByRole('img', { name: "Aujourd'hui : 2 sur 3" })
    expect(barre.children).toHaveLength(3)
    expect(c.textContent).toContain('Vous savez déjà, coché par Reda')
  })

  it('montre les faits datés, le geste suivant, les autres paliers et le référent', async () => {
    monter()
    const c = await carte()
    expect(c.textContent).toContain('Bonjour Yasmine')
    // Le Maroc est à GMT depuis le 20/09/2026 : « 09:12+01:00 » se lit 8 h 12.
    expect(c.textContent).toContain('Fait à 8 h 12')
    expect(c.textContent).not.toContain('Votre file du jour')
    expect(c.textContent).toContain('Fait à 9 h 31 · M. Karim Bennis')
    expect(within(c).getByRole('link', { name: /Envoyer le message WhatsApp/ })).toHaveAttribute('href', '/crm/relances')
    expect(within(c).getByRole('button', { name: /Cette semaine/ })).toHaveTextContent('5 gestes')
    expect(within(c).getByRole('button', { name: /Ensuite/ })).toHaveTextContent('2 gestes')
    expect(within(c).getByRole('link', { name: 'Écrire à Salma sur WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/212600000012')
    expect(c.innerHTML).not.toMatch(/onboarding|checklist|tutoriel|\btour\b/i)
  })

  it('au téléphone, l’aide ouverte sur la carte garde seule l’action dorée', async () => {
    const avant = window.matchMedia
    window.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
    const dorees = () => screen.queryAllByRole('link', { name: 'Le faire maintenant' })
      .filter((l) => l.className.includes('bg-[#e2b54a]'))
    try {
      const { rerender } = monter()
      await carte()
      expect(dorees()).toHaveLength(1)
      const ecran = (aide) => (
        <MemoryRouter>
          <CartePriseEnMain prenom="Yasmine" donnees={contrat.exemple} maintenant={MAINTENANT} />
          {aide && <PanneauAide donnees={contrat.exemple} ecran="/crm/relances" onFermer={() => {}} />}
        </MemoryRouter>
      )
      rerender(ecran(true))
      const aide = screen.getByRole('complementary', { name: 'Aide' })
      expect(screen.getAllByRole('link', { name: 'Le faire maintenant' })).toHaveLength(2)
      expect(dorees()).toHaveLength(1)
      expect(aide.contains(dorees()[0])).toBe(true)
      rerender(ecran(false))
      expect(dorees()).toHaveLength(1)
    } finally {
      window.matchMedia = avant
    }
  })

  it('ne rend rien sans accord', async () => {
    const { container, lire } = monter(contrat.exemple_non_accorde)
    await vi.waitFor(() => expect(lire).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('ne rend rien quand la route échoue', async () => {
    const lire = vi.fn(() => Promise.reject(new Error('404')))
    const { container } = render(<MemoryRouter><CartePriseEnMain lire={lire} /></MemoryRouter>)
    await vi.waitFor(() => expect(lire).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('« Plus tard » replie', async () => {
    monter()
    const c = await carte()
    await userEvent.click(within(c).getByRole('button', { name: 'Plus tard' }))
    expect(remettrePlusTard).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Fixer un rappel')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ma prise en main/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('« Le faire maintenant » signale l\'ouverture du geste suivant', async () => {
    monter(contrat.exemple, { variante: 'journee' })
    const c = await carte()
    await userEvent.click(within(c).getByRole('link', { name: 'Le faire maintenant' }))
    expect(signalerOuverture).toHaveBeenCalledWith(contrat.exemple.geste_suivant)
    expect(await carte()).toBeInTheDocument()
  })

  it('au téléphone : le geste suivant, « Demander à » et le repli', async () => {
    monter(contrat.exemple, { variante: 'journee' })
    const c = await carte()
    expect(within(c).getByRole('link', { name: 'Le faire maintenant' })).toBeInTheDocument()
    expect(within(c).getByRole('link', { name: 'Demander à Salma' })).toBeInTheDocument()
    await userEvent.click(within(c).getByRole('button', { name: /Replier/ }))
    expect(screen.queryByRole('link', { name: 'Le faire maintenant' })).not.toBeInTheDocument()
  })

  it('en paliers, référent sans numéro : son nom en clair, jamais « Demander à » sans rien à toucher', async () => {
    monter({ ...contrat.exemple, referent: { ...contrat.exemple.referent, telephone: '' } }, { variante: 'paliers' })
    const c = await carte()
    expect(c.textContent).toContain('Votre référent : Salma')
    expect(c.textContent).not.toContain('Demander à')
  })

  it('en paliers : le geste en cours est ouvert, sans action or', async () => {
    monter(contrat.exemple, { variante: 'paliers' })
    const c = await carte()
    expect(c.textContent).toContain('Le geste en cours')
    expect(within(c).queryByRole('link', { name: 'Le faire maintenant' })).not.toBeInTheDocument()
    expect(within(c).queryByText('Tout est envoyé')).not.toBeInTheDocument()
  })

  it('en paliers sous la date (maquette `TelCommercial`) : « 0 sur 2 » et l’état d’envoi', async () => {
    monter(contrat.exemple, { variante: 'paliers', sansPlusTard: true })
    const c = await carte()
    expect(within(c).getByRole('button', { name: /Ensuite/ })).toHaveTextContent('0 sur 2')
    expect(await within(c).findByText('Tout est envoyé')).toBeInTheDocument()
  })

  const FICHE = {
    lead: 9, client: 4, etape: 31, nom: 'Exemple (votre fiche d’essai)',
    telephone: '+212600000000', avis: null,
  }

  it('en paliers : « Ma fiche d’exemple · Rouvrir » quand elle existe', async () => {
    lireFicheExemple.mockResolvedValueOnce({ fiche: FICHE })
    monter(contrat.exemple, { variante: 'paliers' })
    const lien = await screen.findByRole('link', { name: /Ma fiche d’exemple\s*Rouvrir/ })
    expect(lien).toHaveAttribute('href', '/crm/leads/9')
  })

  it('en paliers : sans fiche, elle se crée d’ici et le refus se dit', async () => {
    lireFicheExemple.mockResolvedValueOnce({ fiche: null })
    creerFicheExemple.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Refus du serveur.' } } })
    monter(contrat.exemple, { variante: 'paliers' })
    await userEvent.click(await screen.findByRole('button', { name: 'Créer ma fiche d’exemple' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Refus du serveur.')
  })

  it.each(['bureau', 'journee'])('A2-09 : la carte « %s » rouvre aussi la fiche d’exemple', async (variante) => {
    lireFicheExemple.mockResolvedValueOnce({ fiche: FICHE })
    monter(contrat.exemple, { variante })
    const lien = await screen.findByRole('link', { name: /Ma fiche d’exemple\s*Rouvrir/ })
    expect(lien).toHaveAttribute('href', '/crm/leads/9')
  })

  it.each(['bureau', 'journee'])('A-19 : la carte « %s » dépliée se déclare, repliée non', async (variante) => {
    monter(contrat.exemple, { variante })
    expect(await carte()).toHaveAttribute('data-carte-detaillee')
    await userEvent.click(screen.getByRole('button', { name: /Plus tard/ }))
    expect(await carte()).not.toHaveAttribute('data-carte-detaillee')
  })

  it('pour un technicien : aucun appel fiche-exemple', async () => {
    const technicien = structuredClone(contrat.exemple)
    technicien.paliers[0].gestes[0].cle = 'ouvrir_ma_journee'
    monter(technicien, { variante: 'journee' })
    expect(await carte()).not.toHaveAttribute('data-carte-detaillee')
    expect(lireFicheExemple).not.toHaveBeenCalled()
  })

  // A2-01 — le message « pas à l’écran » prend la place du bouton qui n’a rien pu faire :
  // empilé sous lui, il coupait la liste des gestes.
  it('un geste introuvable remplace le bouton doré au lieu de s’empiler dessous', async () => {
    const donnees = JSON.parse(JSON.stringify(contrat.exemple))
    const suivant = donnees.paliers.flatMap((p) => p.gestes).find((g) => g.cle === donnees.geste_suivant)
    Object.assign(suivant, { ancre: 'geste-repere-retire', chemin: '/crm/relances' })
    render(<MemoryRouter initialEntries={['/crm/relances']}><CartePriseEnMain donnees={donnees} variante="bureau" /></MemoryRouter>)
    await userEvent.click(screen.getByRole('link', { name: suivant.titre }))
    expect(await screen.findByRole('status', { name: 'Geste introuvable' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: suivant.titre })).toBeNull()
  })

  // Z22 — un geste que la fiche d’exemple ne permet pas : la phrase, jamais un bouton vers rien.
  const SUR_UN_VRAI = 'Ce geste se fera sur votre premier vrai client.'
  const attend = (cle, plus) => {
    const donnees = structuredClone(contrat.exemple)
    donnees.geste_suivant = cle
    const geste = donnees.paliers.flatMap((p) => p.gestes).find((g) => g.cle === cle)
    Object.assign(geste, plus)
    return { donnees, geste }
  }
  const CAS = [['noter_decision'], ['encaisser_paiement'], ['planifier_visite', { chemin: '/visites', detourne: true }]]

  it.each(CAS.flatMap(([cle, plus]) => ['bureau', 'journee', 'paliers'].map((v) => [cle, v, plus])))(
    '%s, carte « %s » : « sur votre premier vrai client », aucun lien vers le geste', async (cle, variante, plus) => {
      const { donnees, geste } = attend(cle, plus)
      render(<MemoryRouter><CartePriseEnMain donnees={donnees} variante={variante} /></MemoryRouter>)
      const c = await carte()
      expect(c.textContent).toContain(SUR_UN_VRAI)
      expect(within(c).queryByRole('link', { name: 'Le faire maintenant' })).toBeNull()
      expect(within(c).queryByRole('link', { name: geste.titre })).toBeNull()
    })

  it('au téléphone, l’aide dit la même phrase au lieu de son bouton doré', () => {
    const avant = window.matchMedia
    window.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
    try {
      const { donnees } = attend('encaisser_paiement')
      render(<MemoryRouter><PanneauAide donnees={donnees} ecran="/ventes/paiements" onFermer={() => {}} /></MemoryRouter>)
      const aide = screen.getByRole('complementary', { name: 'Aide' })
      expect(aide.textContent).toContain(SUR_UN_VRAI)
      expect(within(aide).queryByRole('link', { name: 'Le faire maintenant' })).toBeNull()
    } finally {
      window.matchMedia = avant
    }
  })
})

describe('Z24 A4-13 — aucune visite au nom du commercial terrain', () => {
  const PHRASE = 'Ces gestes se feront à votre première vraie visite.'
  const VIDE = {
    ...contrat.exemple, attente: PHRASE, geste_suivant: null,
    paliers: contrat.exemple.paliers.map((p) => ({ ...p, faits: 0, total: 0, gestes: [] })),
  }

  it.each(['bureau', 'journee', 'paliers'])('%s : ses gestes à venir et son référent (A5-14)', async (variante) => {
    monter({ ...VIDE, a_venir: ['Planifier une visite', 'Terminer la visite'] }, { variante })
    const c = await carte()
    const liste = within(c).getByRole('list', { name: 'Vos gestes à venir' })
    expect(within(liste).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual(['Planifier une visite', 'Terminer la visite'])
    expect(c).toHaveTextContent(`Votre référent : ${contrat.exemple.referent.nom}`)
    expect(within(c).queryByRole('link')).not.toBeInTheDocument()
  })

  it.each(['bureau', 'journee', 'paliers'])('%s : la carte le dit, sans bouton', async (variante) => {
    monter(VIDE, { variante })
    const c = await carte()
    expect(c).toHaveTextContent(PHRASE)
    expect(c).not.toHaveTextContent('Tous vos gestes sont faits.')
    expect(within(c).queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('A4-14 — un palier sans geste ne s’affiche pas', () => {
  it.each(['bureau', 'journee', 'paliers'])('%s : « Ensuite » vide n’a ni titre ni repli', (variante) => {
    const paliers = contrat.exemple.paliers.map((p) => (p.cle === 'ensuite' ? { ...p, gestes: [] } : p))
    const { container } = render(
      <MemoryRouter><CartePriseEnMain donnees={{ ...contrat.exemple, paliers }} variante={variante} /></MemoryRouter>)
    expect(container.textContent).not.toContain('Ensuite')
  })
})

describe('B5-06 — l’heure 0 du Maroc s’écrit', () => {
  it('« 0 h 16 » après minuit, « 9 h 05 » le matin', () => {
    expect(heure('2026-12-27T00:16:00Z')).toBe('0 h 16')
    expect(heure('2026-12-27T09:05:00Z')).toBe('9 h 05')
  })
})
