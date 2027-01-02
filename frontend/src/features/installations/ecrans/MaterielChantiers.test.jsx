// Nouveau fichier car : vue neuve (ACHT1321, vue « Matériel » de tous les chantiers).
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, act, cleanup, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const mocks = vi.hoisted(() => ({ get: vi.fn(), commanderBesoin: vi.fn(), appro: vi.fn(), lien: vi.fn(), chantier: vi.fn(async () => ({ data: {} })), erreur: vi.fn(), noter: vi.fn(), equipes: vi.fn(), planifier: vi.fn(), intervention: vi.fn(), interventions: vi.fn(), deplacer: vi.fn(), mobile: false, peutAcheter: true, peutEcrire: true, peutLire: true, demandes: vi.fn(), planning: vi.fn() }))

vi.mock('../../stock/useVoitPrixAchat', () => ({ usePermissionAchats: () => mocks.peutAcheter }))
vi.mock('../../../hooks/useHasPermission', async (importer) => ({ ...(await importer()), useIsAdminOrResponsable: () => mocks.peutEcrire }))
vi.mock('../../../ui/ResponsiveDialog', async (importer) => ({ ...(await importer()), useIsMobile: () => mocks.mobile }))
vi.mock('../../sav/useDroitMetier', () => ({ default: (code) => (code === 'installation_voir' ? mocks.peutLire : mocks.peutEcrire) }))
vi.mock('../../../ui', async (importer) => {
  const ui = await importer()
  return { ...ui, toast: Object.assign(() => {}, ui.toast, { error: (...a) => mocks.erreur(...a) }) }
})
vi.mock('../../../api/installationsApi', () => ({
  default: {
    getChantiersMateriel: (...a) => mocks.get(...a),
    commanderBesoin: (...a) => mocks.commanderBesoin(...a),
    getDemandesAchat: (...a) => mocks.demandes(...a),
    getApprovisionnement: (...a) => mocks.appro(...a),
    getLienWhatsappChantier: (...a) => mocks.lien(...a),
    getInstallation: (...a) => mocks.chantier(...a),
    noterNouvelleDonnee: (...a) => mocks.noter(...a),
    getEquipesTerrain: (...a) => mocks.equipes(...a),
    planifierPose: (...a) => mocks.planifier(...a),
    getPlanningSemaine: (...a) => mocks.planning(...a),
    updateIntervention: (...a) => mocks.intervention(...a),
    getInterventions: (...a) => mocks.interventions(...a),
    deplacerPose: (...a) => mocks.deplacer(...a),
  },
}))

// Le dialogue « Planifier la pose » est éprouvé dans PlanificationPage.test.jsx ;
// ici on vérifie que la ligne le branche sur LE chantier.
vi.mock('../../../pages/installations/PlanificationPage', () => ({
  GestePlanifier: ({ cible, libelle, className }) => <button type="button" className={className} data-chantier={cible.installation_id} data-date={cible.date}>{libelle}</button>,
}))

import { ContexteCoque } from '../coque/contexteCoque'
import MaterielChantiers, { GesteCommander } from './MaterielChantiers'

const reponse = (modif) => {
  const r = structuredClone(reponseContrat('installations', 'chantiers_materiel'))
  if (modif) modif(r.data)
  return r
}
const page = (results) => ({ data: { count: results.length, next: null, previous: null, results } })
const semaine = (cartes = [], a_placer = []) => ({ data: { equipes: [{ jours: cartes.map(({ date, ...c }) => ({ date, cartes: [c] })) }], a_placer } })
beforeEach(() => { mocks.demandes.mockResolvedValue(page([])); mocks.planning.mockResolvedValue(semaine()); mocks.interventions.mockResolvedValue(page([])) })
/* Attentes DÉRIVÉES de l'exemple de contrat : il change avec le serveur. */
const manquesDe = (clients = () => true) => reponse().data.a_commander.filter((a) => a.chantiers.some((c) => clients(c.client)))
const parChantierDe = (articles) => articles.reduce((m, a) => { a.chantiers.forEach((c) => m.set(c.installation_id, [...(m.get(c.installation_id) ?? []), a.produit_id])); return m }, new Map())
const libelleOr = (n) => `Préparer la commande (${n} article${n > 1 ? 's' : ''})`
const rendre = async (r = reponse()) => {
  mocks.get.mockResolvedValue(r)
  const vue = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
  await screen.findByText('À commander maintenant')
  return vue
}

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.peutAcheter = true; mocks.peutEcrire = true; mocks.peutLire = true; mocks.mobile = false })

describe('MaterielChantiers — contrat chantiers_materiel.json', () => {
  it('aucun prix rendu, même si la réponse en portait un', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_commander.forEach((a) => { a.prix_achat = 1234.5; a.prix_achat_min = 1234 })
    }))
    const texte = container.textContent
    expect(texte).not.toMatch(/1\s?234/)
    expect(texte).not.toMatch(/\b(DH|MAD|HT|TTC)\b|€/)
  })

  it('unité accordée à la quantité : « 20 m de câble… » ; à la pièce, aucune unité (maquette)', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_charger.equipes[0].lignes = [
        { designation: 'Câble solaire 6 mm² (au mètre)', quantite: 20, unite: 'unité' },
        { designation: 'Panneau', quantite: 216, unite: 'unité' },
      ]
    }))
    const texte = container.querySelector('.mat-equipe').textContent
    expect(texte).toContain('20 m de câble solaire 6 mm²')
    expect(texte).toContain('216 panneau')
    expect(texte).not.toMatch(/au mètre|unité/)
  })

  it('un seul bouton or : « Préparer la commande », qui compte les manques commandables servis', async () => {
    const { container } = await rendre()
    const ors = container.querySelectorAll('.mat-bouton-or')
    expect(ors).toHaveLength(1)
    expect(ors[0].textContent).toBe(libelleOr(manquesDe().length))
  })

  it('tout est déjà sur un bon au brouillon : plus de commande à préparer, un lien vers le bon', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_commander.forEach((a) => { a.au_brouillon = a.quantite })
      Object.assign(d.chantiers.find((c) => c.etat === 'a_commander'), { ligne_etat: 'Commande au brouillon, à envoyer', geste: 'envoyer_commande' })
    }))
    expect(container.querySelector('.mat-bouton-or')).toBeNull()
    for (const nom of ['envoyer la commande', 'Envoyer la commande']) {
      expect(screen.getByRole('link', { name: nom }).getAttribute('href')).toBe('/stock/bons-commande-fournisseur')
    }
  })

  it('un chantier sans nomenclature dit « à renseigner », jamais « complet »', async () => {
    await rendre(reponse((d) => {
      const c = d.chantiers.find((x) => x.etat === 'complet')
      Object.assign(c, { etat: 'sans_nomenclature', articles_ok: null, articles_total: null, ligne_etat: null })
    }))
    const ligne = screen.getByText('Nomenclature vide : à renseigner').closest('li')
    expect(within(ligne).queryByText(/complet/i)).toBeNull()
  })

  it('un article demandé du terrain est listé et mène à sa demande, sans être compté ni commandé', async () => {
    const [crochets] = reponse().data.demandes_terrain
    const { container } = await rendre()
    const ligne = screen.getByRole('link', { name: crochets.designation }).closest('li')
    expect(ligne.closest('.mat-commande')).toBeTruthy()
    expect(ligne.textContent).toContain(`× ${crochets.quantite}`)
    expect(within(ligne).getByText(`${crochets.chantiers[0].client} · demande à décider`)).toBeTruthy()
    expect(within(ligne).getByRole('link').getAttribute('href')).toBe(`/chantiers/demandes-achat?da=${crochets.demande_id}`)
    await userEvent.setup().click(container.querySelector('.mat-bouton-or'))
    expect(within(screen.getByRole('dialog')).queryByText(new RegExp(crochets.designation))).toBeNull()
    cleanup()
    await rendre(reponse((d) => { d.a_commander = []; d.demandes_terrain = [{ ...crochets, produit_id: null, fournisseur_nom: null, stock_total: null }] }))
    expect(screen.queryByText(/Aucun manque/)).toBeNull()
    expect(screen.queryByText(/en stock/)).toBeNull()
  })

  it('sans le droit d’acheter : aucun geste de commande, la raison est dite', async () => {
    mocks.peutAcheter = false
    const { container } = await rendre()
    expect(container.querySelector('.mat-bouton-or')).toBeNull()
    expect(screen.queryByRole('button', { name: /Commander les manques/ })).toBeNull()
    expect(screen.getByText(/réservé aux personnes qui ont le droit d.acheter/)).toBeTruthy()
  })

  it('« Préparer la commande » ouvre le geste existant commander-besoin, un appel par chantier', async () => {
    mocks.commanderBesoin
      .mockResolvedValueOnce({ data: { bons_commande: [{ id: 9, reference: 'BCF-2026-0009', fournisseur_nom: 'Fournisseur A' }] } })
      .mockResolvedValueOnce({ data: { bons_commande: [{ id: 10, reference: 'BCF-2026-0010', fournisseur_nom: null }] } })
    // Un manque sur un SECOND chantier : un appel, donc un bon, par chantier.
    const { container } = await rendre(reponse((d) => {
      d.a_commander.push({ ...d.a_commander[0], produit_id: 90, designation: 'Rails', chantiers: [{ installation_id: 102, client: 'Villa Idrissi' }] })
    }))
    const u = userEvent.setup()
    await u.click(container.querySelector('.mat-bouton-or'))
    expect(within(screen.getByRole('dialog')).getByText(/Vous relisez la commande avant tout envoi/)).toBeTruthy()
    expect(mocks.commanderBesoin).not.toHaveBeenCalled()
    await u.click(screen.getByRole('button', { name: 'Créer les bons en brouillon' }))
    await screen.findByText('2 bons de commande créés en brouillon')
    expect(screen.getByRole('link', { name: 'BCF-2026-0009' })).toBeTruthy()
    expect(mocks.commanderBesoin).toHaveBeenCalledTimes(2)
    parChantierDe(manquesDe()).forEach((produits, id) => expect(mocks.commanderBesoin).toHaveBeenCalledWith(id, { produits }))
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(102, { produits: [90] })
  })

  it('« Préparer la commande » dit pourquoi le chantier reste à « Signé »', async () => {
    const raison = 'Un bon de commande au brouillon ne suffit pas.'
    mocks.commanderBesoin.mockResolvedValue({ data: { bons_commande: [], statut_chantier: 'signe', statut_raison: raison } })
    const { container } = await rendre(reponse())
    const u = userEvent.setup()
    await u.click(container.querySelector('.mat-bouton-or'))
    await u.click(screen.getByRole('button', { name: 'Créer les bons en brouillon' }))
    expect((await screen.findAllByText(new RegExp(raison))).length).toBeGreaterThan(0)
  })

  it('lot 2 · un chantier complet qui « attend l’acompte » dit le texte servi, sans « Fixer la date »', async () => {
    await rendre(reponse((d) => {
      const c = d.chantiers.find((x) => x.etat === 'complet')
      c.ligne_etat = "Complet, attend l'acompte"
      c.geste = null
    }))
    const ligne = screen.getByText("Complet, attend l'acompte").closest('li')
    expect(within(ligne).queryByText('Fixer la date')).toBeNull()
    expect(within(ligne).queryByRole('button')).toBeNull()
  })

  it('ligne Riad Fassi : la pastille seule, aucun bouton de ligne (maquette)', async () => {
    await rendre()
    const ligne = screen.getByRole('link', { name: /Riad Fassi/ }).closest('li')
    expect(within(ligne).getByText('À commander')).toBeTruthy()
    expect(within(ligne).queryByRole('button')).toBeNull()
    expect(ligne.querySelectorAll('a')).toHaveLength(1)
  })

  it('après une recherche, le compteur et le dialogue ne reprennent que ce qui est listé', async () => {
    mocks.commanderBesoin.mockResolvedValue({ data: { bons_commande: [] } })
    const { container } = await rendre()
    const u = userEvent.setup()
    await u.type(screen.getByRole('searchbox', { name: /Rechercher/ }), 'Riad')
    const riad = manquesDe((c) => c.includes('Riad'))
    expect(container.querySelector('.mat-bouton-or').textContent).toBe(libelleOr(riad.length))
    await u.click(container.querySelector('.mat-bouton-or'))
    const dialogue = screen.getByRole('dialog')
    expect(within(dialogue).getAllByText(/Riad Fassi/)).toHaveLength(riad.length)
    expect(within(dialogue).queryByText(/Usine Atlas Plast/)).toBeNull()
    await u.click(within(dialogue).getByRole('button', { name: 'Créer les bons en brouillon' }))
    await screen.findByText('0 bon de commande créé en brouillon')
    expect(mocks.commanderBesoin).toHaveBeenCalledTimes(1)
    parChantierDe(riad).forEach((produits, id) => expect(mocks.commanderBesoin).toHaveBeenCalledWith(id, { produits }))
  })

  it('chaque bouton de ligne dit ce qu’il fait : liste de chargement, date fixée pour CE chantier', async () => {
    await rendre()
    const bennani = screen.getByRole('link', { name: /Villa Bennani/ }).closest('li')
    expect(within(bennani).getByRole('button', { name: 'Liste de chargement' })).toBeTruthy()
    const idrissi = screen.getByRole('link', { name: /Villa Idrissi/ }).closest('li')
    expect(within(idrissi).getByRole('button', { name: 'Fixer la date' }).dataset.chantier).toBe('102')
  })

  it('« À commander maintenant » : une icône par famille d’article', async () => {
    const { container } = await rendre()
    const dessin = (nom) => [...container.querySelectorAll('.mat-commande li')].find((li) => nom.test(li.textContent)).querySelector('.mat-icone svg').innerHTML
    // Tracés de la maquette : un coffret (cadre et lignes), une bobine (deux cercles), un crochet.
    expect(dessin(/coffret/i)).toMatch(/<rect[^>]*height="17"/)
    expect(dessin(/câble/i).match(/<circle/g)).toHaveLength(2)
    expect(dessin(/crochet/i)).toMatch(/M14 11h6/)
  })
})

describe('MaterielChantiers — rejeu 4 F2', () => {
  it('pastille sans jour : « à dater » en une ligne ; « 1 jour d’intervention » au singulier, « 2 jours » au pluriel', async () => {
    const { container } = await rendre(reponse((d) => {
      d.deja_sur_chantier[0].jour = null
      d.deja_sur_chantier[0].date_pose = null
      Object.assign(d.poses_7_jours, { jours: 1, libelle: "1 jour d'intervention" })
    }))
    expect(container.querySelector('.mat-tuile--pose b').textContent).toBe('à dater')
    expect(container.textContent).not.toMatch(/jour à renseigner/)
    expect(container.querySelector('.mat-sept__total').textContent).toMatch(/^1\s*jour d'intervention, /)
    cleanup()
    const deux = await rendre(reponse((d) => Object.assign(d.poses_7_jours, { jours: 2, libelle: "2 jours d'intervention" })))
    expect(deux.container.querySelector('.mat-sept__total').textContent).toMatch(/^2\s*jours d'intervention, /)
  })
})

describe('MaterielChantiers — passe 3', () => {
  it.each([[1, 'jours de pose'], [0, "jours d'intervention"]])('le bandeau dit « jours de pose » quand chaque jour servi en porte une (%i pose le premier jour)', async (n, mot) => {
    const { container } = await rendre(reponse((d) => d.poses_7_jours.par_jour.forEach((j, i) => { j.nb_poses = i === 0 ? n : 1 })))
    expect(container.querySelector('.mat-sept__total').textContent).toBe(`5${mot}, 3 prêts et 2 avec un manque`)
  })
})

describe('MaterielChantiers — NEUF-5 rejeu 3', () => {
  it('en pose sans pose ce jour-là : la tuile dit la date de pose servie, jamais « à dater »', async () => {
    const { container } = await rendre(reponse((d) => {
      Object.assign(d.deja_sur_chantier[0], { jour: null, jours_total: null, date_pose: '2026-12-24' })
    }))
    const tuile = container.querySelector('.mat-tuile--pose')
    expect(tuile.textContent).not.toMatch(/à dater/)
    expect(tuile.textContent).toBe('pose24')
    // Le mois ne tient pas dans la tuile (56 px) : la date entière est dans le détail.
    expect(screen.getByText(/· pose jeu\. 24 déc\./)).toBeTruthy()
  })
})

describe('MaterielChantiers — NEUF-4 rejeu 3', () => {
  it('ACHT1926 : le bandeau reprend le mot du serveur, avec le mot « prêt » de la maquette (verdict du lot 3)', async () => {
    const { container } = await rendre()
    const bandeau = container.querySelector('.mat-sept')
    expect(bandeau.querySelector('.mat-sept__total').textContent).toMatch(/^5\s*jours d'intervention, 3 prêts et 2 avec un manque$/)
    expect(bandeau.textContent).not.toMatch(/complet/)
    expect(bandeau.querySelector('.mat-sept__jour--pret').textContent).toMatch(/prêt$/)
  })
})

describe('MaterielChantiers — réponse réduite et plafond (variantes du contrat)', () => {
  it('technicien / commercial sans droit : `{date, a_charger}` seul, rendu sans planter', async () => {
    mocks.peutAcheter = false
    mocks.get.mockResolvedValue(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    const { container } = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    await screen.findByText('À charger demain matin')
    expect(screen.getByText(/Équipe Hamza — Usine Atlas Plast/)).toBeTruthy()
    expect(screen.getByText(/réservé aux personnes qui gèrent l’approvisionnement/)).toBeTruthy()
    expect(screen.queryByText('À commander maintenant')).toBeNull()
    expect(screen.queryByText(/Poses des 7 prochains jours/)).toBeNull()
    expect(container.textContent).not.toMatch(/\b(DH|MAD)\b/)
    expect(container.textContent).not.toMatch(/prix|marge/i)
    expect(screen.queryByRole('button', { name: /commande|commander/i })).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('`tronque` servi : une ligne claire « liste limitée à 60 chantiers à venir sur 64 »', async () => {
    const r = reponse()
    expect(r.data.tronque).toEqual({ a_venir_servis: 60, a_venir_total: 64, en_pose_servis: 3, en_pose_total: 3 })
    await rendre(r)
    expect(screen.getByText(/Liste limitée à 60 chantiers à venir sur 64/)).toBeTruthy()
    expect(screen.queryByText(/en pose sur/)).toBeNull()
  })

  it('`tronque` nul (exemple_vide) : aucune ligne de plafond', async () => {
    mocks.get.mockResolvedValue(reponseContrat('installations', 'chantiers_materiel', 'exemple_vide'))
    render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    await screen.findByText('À commander maintenant')
    expect(screen.queryByText(/Liste limitée/)).toBeNull()
  })

  it('ACHT1403 : la ligne de plafond est dans la liste « Par chantier », pas au-dessus des comptes', async () => {
    await rendre()
    const note = screen.getByText(/Liste limitée à 60 chantiers à venir sur 64/)
    expect(note.closest('section[aria-label="Par chantier, dans l\'ordre des poses"]')).not.toBeNull()
  })

  it('ACHT1403 : après une recherche, le sous-titre de la liste compte ce qui est listé', async () => {
    const r = reponse()
    await rendre(r)
    const liste = screen.getByRole('region', { name: /Par chantier/ })
    expect(within(liste).getByText(`${r.data.chantiers.length} à venir, ${r.data.deja_sur_chantier.length} sur le chantier`)).toBeTruthy()
    await userEvent.setup().type(screen.getByRole('searchbox', { name: /Rechercher/ }), 'Riad')
    const nb = r.data.chantiers.filter((c) => /riad/i.test(c.client)).length
    expect(within(liste).getByText(new RegExp(`^${nb} à venir, \\d+ sur le chantier, selon la recherche$`))).toBeTruthy()
  })

  it('ACHT1403 : titre d’onglet « Chantiers — Matériel »', async () => {
    await rendre()
    expect(document.title).toBe('Chantiers — Matériel')
  })
})

/* Géométrie, couleurs et impression : règles vérifiées par
   `styles/chantiers/materiel.test.mjs` (node --test) ; ici, l'écran rendu seulement. */
describe('MaterielChantiers — ACHT1403 lot 3, écart 1 : l’action principale sans défiler', () => {
  it('le bouton or et « À charger demain matin » sont HORS des deux listes qui défilent', async () => {
    const { container } = await rendre()
    const colonne = container.querySelector('.mat-colonne')
    const bouton = screen.getByRole('button', { name: /Préparer la commande/ })
    expect(bouton.closest('ul')).toBeNull()
    expect(bouton.parentElement).toBe(colonne.querySelector('.mat-commande'))
    expect([...colonne.children].map((e) => e.getAttribute('aria-label'))).toEqual(['À commander maintenant', 'À charger demain matin'])
  })
})

describe('MaterielChantiers — ACHT1403 lot 3, écart 3 : le bandeau des 7 jours', () => {
  it('phrase courte, accordée : « 1 prêt », jamais « au matériel complet »', async () => {
    const { container } = await rendre(reponse((d) => { d.poses_7_jours.prets = 1 }))
    const phrase = container.querySelector('.mat-sept__total').textContent
    expect(phrase).toMatch(/, 1 prêt et 2 avec un manque$/)
    expect(phrase).not.toMatch(/au matériel|complet/)
  })
})

describe('MaterielChantiers — ACHT1403 lot 3 : écarts de forme relevés face à la maquette', () => {
  it('« À commander maintenant » : la quantité « × N » est un morceau à part, sur la ligne du nom', async () => {
    const { container } = await rendre()
    const fois = [...container.querySelectorAll('.mat-commande li strong .mat-fois')]
    expect(fois.length).toBe(reponse().data.a_commander.length + reponse().data.demandes_terrain.length)
    fois.forEach((f) => expect(f.textContent).toMatch(/^× \d/))
  })
})

describe('MaterielChantiers — ACHT1403 lot 3, écart 2 : « À charger demain matin » (contrat ACHT1513)', () => {
  // Clés du contrat de `origin/lane/l5ch3-srv-syntheses` (commit 5a4f14dc61).
  const SORTIE_SANS_LISTE = { equipe_id: 1, equipe: 'Équipe Hamza', initiale: 'H', chantier: 'Usine Atlas Plast — Mohammedia', lignes: [], installation_id: 105, intervention_id: 301, type_libelle: 'Pose', jour_rang: 4, jour_total: 4 }

  it('une équipe sort demain sans liste préparée : dite, avec sa journée, jamais « Aucun chargement prévu »', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [SORTIE_SANS_LISTE] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('Équipe Hamza — Usine Atlas Plast')).toBeTruthy()
    expect(within(carte).getByText('Pose, jour 4 sur 4 · aucun article listé')).toBeTruthy()
    expect(carte.textContent).not.toMatch(/Aucun chargement|Aucune équipe/)
    // Rien à imprimer tant qu'aucune liste n'est préparée.
    expect(within(carte).queryByRole('button', { name: /Imprimer/ })).toBeNull()
  })

  it('journée non servie (pose datée sans intervention) : la sortie reste dite, sans « jour N sur M » inventé', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [{ ...SORTIE_SANS_LISTE, intervention_id: null, type_libelle: null, jour_rang: null, jour_total: null }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('aucun article listé')).toBeTruthy()
    expect(carte.textContent).not.toMatch(/jour|null|undefined|à préparer/)
  })

  it('pose datée sans équipe (`equipe` nul servi) : « équipe à choisir », jamais une ligne qui commence par « · »', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [{ ...SORTIE_SANS_LISTE, installation_id: 999, equipe_id: null, equipe: null, initiale: null, chantier: 'Villa X — Rabat', intervention_id: null, type_libelle: null, jour_rang: null, jour_total: null }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('équipe à choisir — Villa X — Rabat')).toBeTruthy()
    expect(carte.querySelector('.mat-initiale').textContent).toBe('?')
  })

  it('deux sorties de la même équipe, une avec liste : chacune sa ligne, l’impression est proposée', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [d.a_charger.equipes[0], { ...SORTIE_SANS_LISTE, chantier: 'Riad Fassi — Fès', installation_id: 101, intervention_id: 302 }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(carte.querySelectorAll('.mat-equipe').length).toBe(2)
    expect(carte.querySelectorAll('.mat-equipe__ouvrir').length).toBe(1)
    expect(within(carte).getByRole('button', { name: 'Imprimer la liste de chargement' })).toBeTruthy()
  })

  it('personne ne sort demain (`equipes` vide) : « Aucune équipe ne sort demain. »', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('Aucune équipe ne sort demain.')).toBeTruthy()
    expect(within(carte).queryByRole('button', { name: /Imprimer/ })).toBeNull()
  })

  it('D-CHL5-10 : le lecteur sans droit d’achat voit la même sortie sans liste, et rien d’autre', async () => {
    mocks.peutAcheter = false
    const r = structuredClone(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    r.data.a_charger.equipes = [SORTIE_SANS_LISTE]
    mocks.get.mockResolvedValue(r)
    render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    expect(await screen.findByText('Pose, jour 4 sur 4 · aucun article listé')).toBeTruthy()
    expect(screen.queryByText('À commander maintenant')).toBeNull()
  })
})

describe('MaterielChantiers — ACHT1403, verdict 1 du lot 3', () => {
  const ligneDe = (nom) => screen.getByRole('link', { name: nom }).closest('li')

  it('forme 1 : en plein cadre, le champ du module (« Ctrl K » y pose le curseur), dans l’en-tête', async () => {
    mocks.get.mockResolvedValue(reponse())
    const emplacement = document.body.appendChild(document.createElement('div'))
    render(<ContexteCoque.Provider value={{ plein: true, emplacementRecherche: emplacement }}><MemoryRouter><MaterielChantiers /></MemoryRouter></ContexteCoque.Provider>)
    await screen.findByText('À commander maintenant')
    const champ = within(emplacement).getByRole('searchbox', { name: /Rechercher un article/ })
    expect(within(emplacement).getByText('Ctrl K')).toBeTruthy()
    expect(emplacement.querySelector('.ch-entete__ajour').textContent).toMatch(/^Tout est à jour · \d{2}:\d{2}$/)
    const u = userEvent.setup()
    await u.keyboard('{Control>}k{/Control}')
    expect(document.activeElement).toBe(champ)
    await u.type(champ, 'Riad')
    expect(screen.queryByRole('link', { name: /Villa Bennani/ })).toBeNull()
    emplacement.remove()
  })

  it('forme 3 : une liste qui dépasse sa carte annonce « Déjà sur le chantier : 1 » et y mène ; au bout, plus rien', async () => {
    const haut = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function h() { return this.matches('.mat-liste ul') ? 760 : 0 })
    const vu = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function h() { return this.matches('.mat-liste ul') ? 502 : 0 })
    const boite = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function b() {
      const ul = this.closest('.mat-liste ul')
      if (this === ul) return { top: 0, bottom: 502 }
      if (this.matches('.mat-intertitre')) return { top: 600 - ul.scrollTop, bottom: 630 - ul.scrollTop }
      return { top: 0, bottom: 0 }
    })
    try {
      const { container } = await rendre()
      const u = userEvent.setup()
      const ul = container.querySelector('.mat-liste ul')
      await u.click(screen.getByRole('button', { name: 'Déjà sur le chantier : 1' }))
      expect(ul.scrollTop).toBe(600)
      expect(container.querySelector('.mat-defile__suite')).toBeNull()
    } finally { [haut, vu, boite].forEach((f) => f.mockRestore()) }
  })

  it('forme 3 : une liste qui tient dans sa carte n’annonce rien', async () => {
    const { container } = await rendre()
    expect(container.querySelector('.mat-defile__suite')).toBeNull()
  })

  it('forme 4 : « × 1 » sans « unité » ; en route, la tuile « liv. » même datée, la pose passe dans le détail', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_commander[0].unite = 'unité'
      d.chantiers.find((c) => c.etat === 'en_route').date_pose = '2026-12-25'
    }))
    expect(container.querySelector('.mat-commande .mat-fois').textContent).toBe('× 1')
    const ferme = ligneDe(/Ferme Aït Lahcen/)
    expect(ferme.querySelector('.mat-tuile--liv').textContent).toBe('liv.22')
    expect(within(ferme).getByText(/pose ven\. 25/)).toBeTruthy()
  })

  it('« Liste de chargement » : la nomenclature du chantier, quantités requises, aucun prix', async () => {
    mocks.appro.mockResolvedValue(reponseContrat('installations', 'chantier_approvisionnement'))
    await rendre()
    await userEvent.setup().click(within(ligneDe(/Villa Bennani/)).getByRole('button', { name: 'Liste de chargement' }))
    const dialogue = await screen.findByRole('dialog', { name: /Liste de chargement · Villa Bennani/ })
    expect(mocks.appro).toHaveBeenCalledWith(101)
    const panneaux = (await within(dialogue).findByText('Panneau Canadian Solar 710W')).closest('li')
    expect(panneaux.textContent).toMatch(/× 10$/)
    expect(within(dialogue).getByText('Câble solaire 6 mm²').closest('li').textContent).toMatch(/× 60 m$/)
    expect(within(dialogue).getByRole('button', { name: 'Imprimer' })).toBeTruthy()
    expect(dialogue.textContent).not.toMatch(/\b(DH|MAD)\b|prix/i)
  })

  it('« Liste de chargement » refusée : le motif du serveur, rien à imprimer', async () => {
    mocks.appro.mockRejectedValue({ response: { data: { detail: 'Accès réservé.' } } })
    await rendre()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Liste de chargement' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Accès réservé.')
    expect(screen.queryByRole('button', { name: 'Imprimer' })).toBeNull()
  })

  it('MAT-2 : datée sans équipe → « Choisir l’équipe » ; au téléphone, le geste du planning sur la date servie', async () => {
    mocks.mobile = true
    await rendre(reponse((d) => { Object.assign(d.chantiers.find((c) => c.installation_id === 102), { date_pose: '2026-12-21', equipe: null, geste: 'fixer_date_pose' }) }))
    const bouton = within(ligneDe(/Villa Idrissi/)).getByRole('button', { name: 'Choisir l’équipe' })
    expect(bouton.dataset.date).toBe('2026-12-21')
    expect(screen.queryByRole('button', { name: 'Fixer la date' })).toBeNull()
  })

  it.each(['cablerie', 'Câblerie', 'CABLERIE'])('MAT-3 : « %s » trouve l’article ET le chantier qui le demande', async (saisie) => {
    const { container } = await rendre()
    await userEvent.setup().type(screen.getByRole('searchbox', { name: /Rechercher/ }), saisie)
    expect(container.querySelectorAll('.mat-commande li')).toHaveLength(1)
    expect(ligneDe(/Riad Fassi/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Villa Bennani/ })).toBeNull()
  })

  it('MAT-4 : « Préparer la commande » dit quantité et fournisseur ; le bouton principal est en or, « Annuler » effacé', async () => {
    const { container } = await rendre()
    await userEvent.setup().click(container.querySelector('.mat-bouton-or'))
    const dialogue = screen.getByRole('dialog')
    const cable = within(dialogue).getByText('Câble 6 mm²').closest('li')
    expect(cable.textContent).toBe('Câble 6 mm²Riad Fassi · Câblerie du Nord× 20 m')
    expect(within(dialogue).getByRole('button', { name: 'Créer les bons en brouillon' }).className).toMatch(/--or/)
    expect(within(dialogue).getByRole('button', { name: 'Annuler' }).className).toMatch(/--doux/)
    expect(dialogue.className).toMatch(/mat-dialogue/)
  })

  it('MAT-5 : « Donner des nouvelles » prépare le message WhatsApp ; un refus du serveur est dit tel quel', async () => {
    mocks.lien.mockResolvedValueOnce({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    await rendre()
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Donner des nouvelles à Ferme Aït Lahcen' })
    expect(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }).disabled).toBe(false)
    expect(mocks.lien.mock.calls[0][0]).toBe(107)
    await u.click(within(dialogue).getByRole('button', { name: 'Annuler' }))
    mocks.lien.mockRejectedValueOnce({ response: { data: { detail: 'Ce client ne veut plus être contacté.' } } })
    await u.click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    await vi.waitFor(() => expect(mocks.erreur).toHaveBeenCalledWith('Ce client ne veut plus être contacté.'))
  })

  it('MAT-5 : client opposé, bouton désactivé et motif servi avant tout appui ; opposé depuis, au refus', async () => {
    const motif = 'Contact refusé : la personne a demandé à ne plus être contactée'
    mocks.chantier.mockResolvedValueOnce({ data: { client_site: { motif } } })
    const vue = await rendre()
    expect(await screen.findByText(motif)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Donner des nouvelles' })).toHaveProperty('disabled', true)
    expect(mocks.lien).not.toHaveBeenCalled()
    vue.unmount()
    await rendre()
    mocks.lien.mockRejectedValueOnce({ response: { status: 409, data: { detail: motif } } })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    expect(await screen.findByText(motif)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Donner des nouvelles' })).toHaveProperty('disabled', true)
  })

  it('MAT-5 : sans le droit d’écrire au client, la ligne mène à la fiche et le dit', async () => {
    mocks.peutEcrire = false
    await rendre()
    expect(within(ligneDe(/Ferme Aït Lahcen/)).getByRole('link', { name: 'Ouvrir la fiche' }).getAttribute('href')).toBe('/chantiers?id=107')
  })
})

describe('MaterielChantiers — ACHT1403, verdict 2 du lot 3', () => {
  const ligneDe = (nom) => screen.getByRole('link', { name: nom }).closest('li')

  it('G1 : « Imprimer » la liste d’un chantier sort une feuille propre, posée sur la page et seule imprimée', async () => {
    const imprime = vi.spyOn(window, 'print').mockImplementation(() => {})
    mocks.appro.mockResolvedValue(reponseContrat('installations', 'chantier_approvisionnement'))
    await rendre()
    const u = userEvent.setup()
    await u.click(within(ligneDe(/Villa Bennani/)).getByRole('button', { name: 'Liste de chargement' }))
    await u.click(await screen.findByRole('button', { name: 'Imprimer' }))
    expect(imprime).toHaveBeenCalledTimes(1)
    const feuille = document.querySelector('body > .mat-feuille')
    expect(feuille.textContent).toMatch(/^Liste de chargementVilla Bennani/)
    expect(feuille.textContent).toMatch(/pose mercredi 23 décembre · Équipe Hamza/)
    const lignes = [...feuille.querySelectorAll('tbody tr')].map((l) => l.textContent)
    expect(lignes.some((l) => /^Panneau Canadian Solar 710W.*10$/.test(l))).toBe(true)
    expect(lignes.some((l) => /^Câble solaire 6 mm².*60 m$/.test(l))).toBe(true)
    expect(feuille.textContent).not.toMatch(/DH|MAD|prix/i)
    await u.click(screen.getAllByRole('button', { name: 'Fermer' })[0])
    expect(document.querySelector('.mat-feuille')).toBeNull()
    imprime.mockRestore()
  })

  it('G1 : « Imprimer la liste de chargement » du lendemain : même feuille, retirée après l’impression', async () => {
    let feuille
    const imprime = vi.spyOn(window, 'print').mockImplementation(() => { feuille = document.querySelector('body > .mat-feuille')?.textContent })
    await rendre()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Imprimer la liste de chargement' }))
    expect(feuille).toMatch(/À charger pour le samedi 19 décembre/)
    expect(feuille).toMatch(/Usine Atlas Plast — Mohammedia/)
    window.dispatchEvent(new Event('afterprint'))
    await vi.waitFor(() => expect(document.querySelector('.mat-feuille')).toBeNull())
    imprime.mockRestore()
  })

  it('G2 : « Ouvrir WhatsApp » note la nouvelle au journal puis relit l’écran ; « Annuler » ne note rien', async () => {
    const ouvre = vi.spyOn(window, 'open').mockImplementation(() => null)
    mocks.lien.mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    mocks.noter.mockResolvedValue({ data: {} })
    await rendre()
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    await u.click(await screen.findByRole('button', { name: 'Annuler' }))
    expect(mocks.noter).not.toHaveBeenCalled()
    const lectures = mocks.get.mock.calls.length
    await u.click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    // Marge haute du titre : le pied marqué est l'enfant direct du dialogue commun.
    expect((await screen.findByRole('dialog')).querySelector(':scope > .mat-apercu__pied')).toBeTruthy()
    await u.click(await screen.findByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvre).toHaveBeenCalledWith('https://wa.me/212600000000?text=x', '_blank', 'noopener')
    await vi.waitFor(() => expect(mocks.get.mock.calls.length).toBe(lectures + 1))
    expect(mocks.noter).toHaveBeenCalledExactlyOnceWith(107)
    mocks.noter.mockRejectedValueOnce({ response: { data: { detail: 'Chantier clôturé.' } } })
    await u.click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    await u.click(await screen.findByRole('button', { name: /Ouvrir WhatsApp/ }))
    await vi.waitFor(() => expect(mocks.erreur).toHaveBeenCalledWith(expect.stringMatching(/pas été noté au journal\. Chantier clôturé\./)))
    ouvre.mockRestore()
  })

  const datee = () => reponse((d) => { Object.assign(d.chantiers.find((c) => c.installation_id === 102), { date_pose: '2026-12-21', equipe: null, geste: 'fixer_date_pose', ligne_etat: 'Complet, équipe à choisir' }) })

  it('G3 : « Choisir l’équipe » propose les équipes actives et enregistre celle choisie sur la pose', async () => {
    mocks.equipes.mockResolvedValue({ data: [{ id: 4, nom: 'Équipe Hamza', membres_noms: ['Hamza', 'Karim'] }, { id: 5, nom: 'Équipe Youssef', membres_noms: [] }] })
    mocks.planifier.mockResolvedValue(reponseContrat('installations', 'chantier_planifier_pose'))
    mocks.intervention.mockResolvedValue({ data: {} })
    await rendre(datee())
    const lectures = mocks.get.mock.calls.length
    const u = userEvent.setup()
    await u.click(within(ligneDe(/Villa Idrissi/)).getByRole('button', { name: 'Choisir l’équipe' }))
    const dialogue = await screen.findByRole('dialog', { name: /Choisir l’équipe · Villa Idrissi/ })
    expect(await within(dialogue).findAllByRole('radio')).toHaveLength(2)
    expect(mocks.equipes).toHaveBeenCalledWith(expect.objectContaining({ actif: true }))
    expect(within(dialogue).getByLabelText('Date de pose').value).toBe('2026-12-21')
    await u.click(within(dialogue).getByRole('button', { name: 'Enregistrer l’équipe' }))
    expect(within(dialogue).getByRole('alert').textContent).toMatch(/choisissez l’équipe/)
    expect(mocks.planifier).not.toHaveBeenCalled()
    await u.click(within(dialogue).getByRole('radio', { name: /Équipe Youssef/ }))
    await u.click(within(dialogue).getByRole('button', { name: 'Enregistrer l’équipe' }))
    await vi.waitFor(() => expect(mocks.get.mock.calls.length).toBe(lectures + 1))
    expect(mocks.planifier).toHaveBeenCalledWith(102, { date_pose_prevue: '2026-12-21' })
    expect(mocks.intervention).toHaveBeenCalledWith(57, { equipe_ref: 5 }, { suppressErrorToast: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sans équipe active, le lien mène à la section « Équipe & rôles »', async () => {
    mocks.equipes.mockResolvedValue({ data: [] })
    await rendre(datee())
    await userEvent.setup().click(screen.getByRole('button', { name: 'Choisir l’équipe' }))
    const lien = await screen.findByRole('link', { name: 'Paramètres' })
    expect(lien.getAttribute('href')).toBe('/parametres?onglet=equipe')
  })

  it('G3 : refus du serveur dit tel quel ; date passée mais équipe refusée : les deux sont dits', async () => {
    mocks.equipes.mockResolvedValue({ data: [{ id: 4, nom: 'Équipe Hamza', membres_noms: [] }] })
    mocks.planifier.mockRejectedValueOnce({ response: { data: { detail: 'Acompte non encaissé.' } } })
    await rendre(datee())
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Choisir l’équipe' }))
    await u.click(await screen.findByRole('radio', { name: /Équipe Hamza/ }))
    await u.click(screen.getByRole('button', { name: 'Enregistrer l’équipe' }))
    expect((await screen.findByRole('alert')).textContent).toBe('L’équipe n’a pas été enregistrée : Acompte non encaissé.')
    mocks.planifier.mockResolvedValueOnce(reponseContrat('installations', 'chantier_planifier_pose'))
    mocks.intervention.mockRejectedValueOnce({ response: { data: { equipe_ref: ['Équipe inconnue.'] } } })
    await u.click(screen.getByRole('button', { name: 'Enregistrer l’équipe' }))
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe('La date est enregistrée, mais pas l’équipe : Équipe inconnue.'))
  })

  it('ACHT1935 : pose déjà datée, tous ses jours et son équipe partent en un seul appel ; refusée, rien n’est écrit', async () => {
    mocks.equipes.mockResolvedValue({ data: [{ id: 4, nom: 'Équipe Hamza', membres_noms: [] }] })
    const jour = (id, date_prevue, plus) => ({ id, type_intervention: 'pose', statut: 'a_preparer', date_prevue, ...plus })
    mocks.interventions.mockResolvedValue(page([jour(58, '2026-12-23'), jour(57, '2026-12-21'), jour(60, '2026-12-28', { type_intervention: 'mise_en_service' })]))
    mocks.deplacer.mockRejectedValueOnce({ response: { status: 409, data: { date_prevue: ['Pose refusée : équipe indisponible.'] } } })
    await rendre(datee())
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Choisir l’équipe' }))
    await u.click(await screen.findByRole('radio', { name: /Équipe Hamza/ }))
    await u.click(screen.getByRole('button', { name: 'Enregistrer l’équipe' }))
    expect((await screen.findByRole('alert')).textContent).toBe('L’équipe n’a pas été enregistrée : Pose refusée : équipe indisponible.')
    expect(mocks.deplacer).toHaveBeenLastCalledWith(102, { jours: [{ intervention: 57, date: '2026-12-21' }, { intervention: 58, date: '2026-12-23' }], equipe: 4 })
    mocks.deplacer.mockResolvedValueOnce({ data: {} })
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    await u.click(screen.getByRole('button', { name: 'Enregistrer l’équipe' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mocks.deplacer).toHaveBeenLastCalledWith(102, { jours: [{ intervention: 57, date: '2026-12-22' }, { intervention: 58, date: '2026-12-24' }], equipe: 4 })
    expect(mocks.planifier).not.toHaveBeenCalled()
    expect(mocks.intervention).not.toHaveBeenCalled()
  })

  it('petits écarts : « équipe à choisir » une seule fois, « pour l’Équipe »', async () => {
    const r = datee()
    r.data.chantiers.find((c) => c.installation_id === 101).ligne_etat = 'Complet, rangé pour Équipe Hamza'
    const { container } = await rendre(r)
    expect(ligneDe(/Villa Idrissi/).textContent.match(/équipe à choisir/g)).toHaveLength(1)
    expect(within(ligneDe(/Villa Bennani/)).getByText("Complet, rangé pour l'Équipe Hamza")).toBeTruthy()
    expect(within(ligneDe(/Ferme Aït Lahcen/)).getByText('équipe à choisir')).toBeTruthy()
    expect(container.querySelector('.mat-sept__total').textContent).toBe("5jours d'intervention, 3 prêts et 2 avec un manque")
  })

  const TOUT_SORTI = [{ produit_id: 1, designation: 'Panneaux', requis: 216, deja_sorti: 216 }]
  const reduite = () => {
    const r = structuredClone(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    r.data.a_charger.equipes[0].lignes = []
    return r
  }

  it('rejeu final — une liste vide dit sa raison : tout est chargé, ou matériel à renseigner', async () => {
    for (const [source, dit] of [['charge', /tout est chargé/], ['a_renseigner', /matériel à renseigner/]]) {
      const { unmount } = await rendre(reponse((d) => { Object.assign(d.a_charger.equipes[0], { lignes: [], source }) }))
      expect(screen.getByRole('region', { name: 'À charger demain matin' })).toHaveTextContent(dit)
      unmount()
    }
  })

  it('verdict 3, n° 2 : sortie sans article → le matériel du CHANTIER ENTIER, nommé comme tel et déjà sorti', async () => {
    mocks.appro.mockResolvedValue({ data: { lignes: TOUT_SORTI } })
    await rendre(reponse((d) => { Object.assign(d.a_charger.equipes[0], { lignes: [], source: 'deja_sorti' }) }))
    expect(screen.queryByText(/liste à préparer/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Voir le matériel du chantier' }))
    const dialogue = await screen.findByRole('dialog', { name: 'Matériel du chantier · Usine Atlas Plast' })
    expect(mocks.appro).toHaveBeenCalledWith(105)
    expect(await within(dialogue).findByText('Tout le matériel du chantier, pas seulement le chargement du samedi 19 décembre. Tout est déjà sorti du stock.')).toBeTruthy()
    expect(dialogue.textContent).not.toMatch(/Liste de chargement|pose vendredi/)
    // La feuille imprimée porte le même titre et la même mention.
    const feuille = document.querySelector('.mat-feuille')
    expect(feuille.querySelector('h1').textContent).toBe('Matériel du chantier')
    expect(feuille.textContent).toMatch(/pas seulement le chargement/)
  })

  it('verdict 3, n° 2 : le Technicien (réponse réduite) ouvre ce matériel lui aussi ; un refus du serveur est dit', async () => {
    mocks.peutAcheter = false; mocks.peutEcrire = false
    mocks.appro.mockRejectedValue({ response: { data: { detail: 'Pas trouvé.' } } })
    mocks.get.mockResolvedValue(reduite())
    render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Voir le matériel du chantier' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Pas trouvé.')
  })

  it('verdict 3, n° 3 : le Commercial (sans code du module) lit « À charger », sans geste, sans montant, sans autre lecture', async () => {
    mocks.peutAcheter = false; mocks.peutEcrire = false; mocks.peutLire = false
    mocks.get.mockResolvedValue(reduite())
    const { container } = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    const carte = await screen.findByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText(/Équipe Hamza — Usine Atlas Plast/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.textContent).not.toMatch(/\b(DH|MAD|HT|TTC)\b/)
    expect(mocks.demandes).not.toHaveBeenCalled()
  })

  describe('verdict 3, n° 4 et 5 : la demande du chantier', () => {
    const OBJET = 'Besoin non prévu — intervention #4'
    const da = (plus) => ({ ...reponseContrat('installations', 'demande_achat').data.results[0], id: 31, chantier: 105, objet: OBJET, note: 'Demandé depuis « Ma journée ».', lignes: [{ id: 5, produit: null, designation: 'Crochets de toit', quantite: '3.00', prix_estime: '99.00' }], ...plus })
    const avec = (libelle = OBJET) => reponse((d) => { d.deja_sur_chantier[0].demande = { libelle } })
    const lien = () => screen.getByRole('link', { name: 'Voir la demande' }).getAttribute('href')

    it('dit la chose, la quantité et le moment ; le bouton ouvre CETTE demande ; aucun numéro interne ni prix', async () => {
      mocks.demandes.mockResolvedValue(page([da({ id: 40, chantier: 999 }), da({ date_creation: '2026-12-18T08:10:00Z' })]))
      const { container } = await rendre(avec())
      expect(await screen.findByText('3 crochets de toit demandés par l’équipe ce matin')).toBeTruthy()
      expect(lien()).toBe('/chantiers/demandes-achat?da=31')
      expect(mocks.demandes).toHaveBeenCalledWith(expect.objectContaining({ statut: 'soumise' }))
      expect(container.textContent).not.toMatch(/intervention #|99/)
    })

    it('demande d’un autre jour : sa date ; saisie ailleurs que sur le terrain : « pour ce chantier »', async () => {
      mocks.demandes.mockResolvedValue(page([da({ note: '', date_creation: '2026-12-16T15:00:00' })]))
      await rendre(avec())
      expect(await screen.findByText('3 crochets de toit demandés pour ce chantier le mer. 16 déc.')).toBeTruthy()
    })

    it('demandes illisibles : ni numéro interne ni article inventé, le bouton mène à la liste des demandes', async () => {
      mocks.demandes.mockRejectedValue({ response: { status: 403 } })
      await rendre(avec())
      expect(screen.getByText('Demande de matériel du chantier')).toBeTruthy()
      expect(lien()).toBe('/chantiers/demandes-achat?da=41') // identifiant servi avec l'écran
      cleanup()
      await rendre(reponse((d) => { d.deja_sur_chantier[0].demande = { libelle: OBJET }; d.demandes_terrain = [] }))
      expect(lien()).toBe('/chantiers/demandes-achat')
    })

    it('un objet écrit par quelqu’un est dit tel quel ; sans demande, aucune lecture', async () => {
      await rendre(avec('Rallonge de câble'))
      expect(screen.getByText('Rallonge de câble')).toBeTruthy()
      cleanup(); mocks.demandes.mockClear()
      await rendre(reponse((d) => { d.deja_sur_chantier[0].demande = null }))
      expect(mocks.demandes).not.toHaveBeenCalled()
    })
  })
})

describe('GesteCommander — « Commander les manques » hors de la vue Matériel', () => {
  it('ouvre le même dialogue « Préparer la commande », limité au chantier', async () => {
    mocks.get.mockResolvedValue(reponse())
    render(<MemoryRouter><GesteCommander installationId={103} client="Riad Fassi" className="x" /></MemoryRouter>)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Commander les manques' }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByText('Préparer la commande')).toBeTruthy()
    expect(within(dialogue).getByText(/Coffret AC/)).toBeTruthy()
    expect(within(dialogue).queryByText(/Usine Atlas Plast/)).toBeNull()
  })

  it('AU4-16 : pendant la lecture, le bouton est inactif et dit « Préparation… »', async () => {
    let repondre
    mocks.get.mockReturnValue(new Promise((ok) => { repondre = ok }))
    render(<MemoryRouter><GesteCommander installationId={103} client="Riad Fassi" className="x" /></MemoryRouter>)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Commander les manques' }))
    expect(screen.getByRole('button', { name: 'Préparation…' })).toBeDisabled()
    repondre(reponse())
    await screen.findByRole('dialog')
    expect(screen.queryByText('Préparation…')).toBeNull()
  })

  it('sans le droit d’acheter : mène aux manques, sans faux bouton de commande', () => {
    mocks.peutAcheter = false
    render(<MemoryRouter><GesteCommander installationId={103} client="Riad Fassi" /></MemoryRouter>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('link', { name: 'Voir les manques' }).getAttribute('href')).toBe('/chantiers/materiel')
  })
})

describe('MaterielChantiers — ACHT1403, verdict 4 du lot 3', () => {
  const RIAD = 103
  const charger = (plus) => (d) => { Object.assign(d.a_charger.equipes[0], { installation_id: RIAD, chantier: 'Riad Fassi — Fès' }, plus) }
  const LIGNES = [{ designation: 'Panneau', quantite: 12, unite: 'u', etat: 'a_charger' }, { designation: 'Pompe', quantite: 1, unite: 'u', etat: 'manquant' }, { designation: 'Câble 6 mm²', quantite: 50, unite: 'm', etat: 'manquant' }]
  const EN_ROUTE = 107 // Ferme Aït Lahcen : tout est commandé, rien n'est « à commander »
  const carte = () => screen.getByRole('region', { name: 'À charger demain matin' })

  const papierDe = async (nom) => {
    let papier = null
    const espion = vi.spyOn(window, 'print').mockImplementation(() => { papier = document.querySelector('.mat-feuille').cloneNode(true) })
    await userEvent.setup().click(within(carte()).getByRole('button', { name: nom }))
    espion.mockRestore()
    return [...papier.querySelectorAll('tbody')].map((x) => x.textContent)
  }
  const verifierCarte = async () => {
    const [aCharger, manquant] = [...carte().querySelectorAll('.mat-equipe > div > span')].map((x) => x.textContent)
    expect(aCharger).toBe('12 panneaux')
    expect(manquant).toBe('Manquant : 1 pompe, 50 m de câble 6 mm²')
    expect(await papierDe('Imprimer la liste de chargement')).toEqual(['Panneau12', 'Manquant, pas en stockPompe1Câble 6 mm²50 m'])
  }

  it('m1 : `etat: manquant` avec une réception en route → jamais « à charger », ni à l’écran ni sur la feuille ; les compteurs restent ceux du serveur', async () => {
    const r = reponse(charger({ installation_id: EN_ROUTE, chantier: 'Ferme Aït Lahcen — Berrechid', lignes: LIGNES }))
    const { chantiers, manques_a_commander: manques, en_attente_livraison: attente } = r.data
    expect(chantiers.find((c) => c.installation_id === EN_ROUTE)).toMatchObject({ etat: 'en_route', manque: [] })
    const { container } = await rendre(r)
    await verifierCarte()
    const comptes = [...container.querySelectorAll('.mat-compte > div strong')].map((x) => x.textContent)
    expect(comptes.slice(1)).toEqual([String(attente.nombre), String(manques.articles)])
  })

  it('m1 : la vue réduite (Technicien) lit le même état, papier compris', async () => {
    mocks.peutAcheter = false; mocks.peutEcrire = false
    const r = structuredClone(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    charger({ lignes: LIGNES })(r.data)
    mocks.get.mockResolvedValue(r)
    render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    await screen.findByRole('region', { name: 'À charger demain matin' })
    await verifierCarte()
  })

  it('m1 : l’état servi est la seule source : ni `manque` ni `a_commander` ne reclassent une ligne', async () => {
    await rendre(reponse(charger({ lignes: [{ designation: 'Coffret AC', quantite: 1, unite: 'u', etat: 'a_charger' }] })))
    expect(carte().textContent).not.toMatch(/Manquant/)
    expect(await papierDe('Imprimer la liste de chargement')).toEqual(['Coffret AC1'])
  })

  it('m1 : tout manque → la feuille n’a que le groupe des manquants', async () => {
    await rendre(reponse(charger({ lignes: LIGNES.slice(1) })))
    expect(await papierDe('Imprimer la liste de chargement')).toEqual(['Manquant, pas en stockPompe1Câble 6 mm²50 m'])
  })

  it('le matériel d’un chantier dit ce qui est servi par ligne (manque, commandé), sans rien reclasser', async () => {
    mocks.appro.mockResolvedValue(reponseContrat('installations', 'chantier_approvisionnement'))
    await rendre(reponse(charger({ lignes: [] })))
    await userEvent.setup().click(within(carte()).getByRole('button', { name: 'Voir le matériel du chantier' }))
    const lignes = within(await screen.findByRole('dialog')).getAllByRole('listitem').map((li) => li.textContent)
    expect(lignes).toEqual(expect.arrayContaining(['Batterie Dyness 5 kWh commandé : 2× 2', 'Tableau de protection AC/DC manque : 1× 1']))
    expect(document.querySelector('.mat-feuille tbody').textContent).toContain('Batterie Dyness 5 kWh (commandé : 2)2')
  })

  it('tout est sorti (`source: deja_sorti`) : dit tel quel', async () => {
    await rendre(reponse(charger({ lignes: [], source: 'deja_sorti' })))
    expect(within(carte()).getByText('Pose, jour 3 sur 4 · déjà sorti du stock')).toBeTruthy()
  })

  it.each([['onduleur', ['Riad Fassi', 'Villa Bennani', 'Villa Idrissi']], ['Panneau', ['Riad Fassi', 'Villa Bennani', 'Villa Idrissi', 'Usine Atlas Plast']], ['POMPES', ['Ferme Aït Lahcen']], ['fixation', ['Villa Bennani', 'Usine Atlas Plast']]])('m3 : « %s » trouve les chantiers qui en portent ; jamais « Aucun chantier » au-dessus d’un résultat (f1)', async (saisie, attendus) => {
    const { container } = await rendre()
    await userEvent.setup().type(screen.getByRole('searchbox'), saisie)
    expect([...container.querySelectorAll('.mat-ligne__texte a')].map((a) => a.textContent.split(' — ')[0])).toEqual(attendus)
    expect(screen.queryByText(/Aucun chantier ne correspond/)).toBeNull()
  })

  it('f1 : seul un chantier en pose correspond : lui seul ; rien ne correspond : c’est dit', async () => {
    const { container } = await rendre()
    const u = userEvent.setup()
    await u.type(screen.getByRole('searchbox'), 'crochets')
    expect(container.querySelectorAll('.mat-ligne')).toHaveLength(1)
    expect(screen.queryByText(/Aucun chantier ne correspond/)).toBeNull()
    await u.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText('Aucun chantier ne correspond à la recherche.')).toBeTruthy()
  })

  it('f2 : le nom et son adjectif s’accordent, une marque jamais', async () => {
    const lignes = ['Onduleur hybride Deye', 'Tableau AC', 'Batterie', 'Canadian Solar 710W'].map((designation) => ({ designation, quantite: 2, unite: 'u' }))
    await rendre(reponse((d) => { d.a_charger.equipes[0].lignes = lignes }))
    expect(carte().querySelector('.mat-equipe > div > span').textContent).toBe('2 onduleurs hybrides Deye · 2 tableaux AC · 2 batteries · 2 canadian Solar 710W')
  })

  it('f3 : l’article demandé, pas l’objet du document, même quand la demande n’est pas lisible', async () => {
    await rendre(reponse((d) => { d.deja_sur_chantier[0].demande.libelle = 'Complément chantier' }))
    expect(screen.getByText('3 crochets de toit demandés pour ce chantier')).toBeTruthy()
    expect(screen.queryByText('Complément chantier')).toBeNull()
  })
})

describe('MaterielChantiers — ACHT1403, verdict 5 du lot 3', () => {
  const zoneCharger = () => document.querySelector('.mat-charger__equipes')
  // jsdom ne met rien en page : trois équipes de 80 px dans une zone de 100 px.
  const poserPlace = (zone, hauteur) => {
    const rect = (top, h) => ({ top, bottom: top + h })
    zone.getBoundingClientRect = () => rect(0, hauteur)
    ;[...zone.children].forEach((x, i) => { x.getBoundingClientRect = () => rect(i * 80 - zone.scrollTop, 80) })
    Object.defineProperties(zone, { scrollHeight: { value: zone.children.length * 80 }, clientHeight: { value: hauteur } })
    fireEvent.scroll(zone)
  }
  const deuxDePlus = (d) => {
    const [e] = d.a_charger.equipes
    d.a_charger.equipes = [1, 2, 3].map((n) => ({ ...e, equipe_id: n, equipe: `Équipe ${n}`, intervention_id: n }))
  }

  it('E2 : les chargements hors de la zone sont comptés dans le titre ; on y va, puis on revient', async () => {
    await rendre(reponse(deuxDePlus))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).queryByRole('button', { name: /de plus/ })).toBeNull()
    poserPlace(zoneCharger(), 100)
    const plus = within(carte).getByRole('button', { name: '2 de plus' })
    expect(zoneCharger().dataset.dessous).toBe('true')
    const u = userEvent.setup()
    await u.click(plus)
    expect(zoneCharger().scrollTop).toBe(80)
    await u.click(within(carte).getByRole('button', { name: '1 de plus' }))
    await u.click(within(carte).getByRole('button', { name: 'Revenir au début' }))
    expect(zoneCharger().scrollTop).toBe(0)
  })

  it('E2 : même indice pour les articles à commander, sans bouton posé sur la liste', async () => {
    const { container } = await rendre()
    const liste = container.querySelector('.mat-commande__liste')
    poserPlace(liste, 100)
    const carte = screen.getByRole('region', { name: 'À commander maintenant' })
    expect(within(carte).getByRole('button', { name: `${liste.children.length - 1} de plus` })).toBeTruthy()
    expect(carte.querySelector('.mat-defile__suite')).toBeNull()
  })

  it.each([[5, 'Ven. 18'], [6, 'Ven. 18'], [7, 'Ven. 18']])('E3 : %i jours de pose → première date « %s »', async (n, date) => {
    const { container } = await rendre(reponse((d) => {
      d.poses_7_jours.par_jour = Array.from({ length: n }, (_, i) => ({ date: `2026-12-${18 + i}`, etat: 'manque' }))
    }))
    expect(container.querySelectorAll('.mat-sept__jour')).toHaveLength(n)
    expect(container.querySelector('.mat-sept__jour strong').textContent).toBe(date)
    expect(Boolean(container.querySelector('.mat-sept__serre'))).toBe(n > 5)
  })

  it('Commercial, Technicien : aucune sortie dans leur portée ≠ « aucune équipe ne sort »', async () => {
    mocks.peutAcheter = false; mocks.peutEcrire = false; mocks.peutLire = false
    const r = structuredClone(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    r.data.a_charger.equipes = []
    mocks.get.mockResolvedValue(r)
    render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    expect(await screen.findByText(/^Rien à charger demain sur les chantiers ouverts à votre profil/)).toBeTruthy()
    expect(screen.queryByText(/Aucune équipe ne sort demain/)).toBeNull()
  })

  it('Admin Ventes (vue entière, sans code du module) : ni lecture des demandes d’achat, ni lien vers leur écran', async () => {
    mocks.peutAcheter = false; mocks.peutLire = false
    const { container } = await rendre()
    expect(screen.getByText('3 crochets de toit demandés pour ce chantier')).toBeTruthy()
    expect(mocks.demandes).not.toHaveBeenCalled()
    expect(container.querySelector('a[href*="demandes-achat"]')).toBeNull()
    expect(screen.getByRole('region', { name: 'À commander maintenant' }).textContent).toMatch(/Crochets de toit × 3.*demande à décider/)
  })
})

describe('MaterielChantiers — ACHT1403, verdict 6 du lot 3', () => {
  it.each([
    ['à venir', '2026-12-22', 'La livraison du matériel attendu est prévue le mardi 22 décembre.'],
    ['passée', '2026-12-17', null],
    ['non servie', null, null],
  ])('r4 : « Donner des nouvelles », livraison %s', async (_, date, phrase) => {
    mocks.lien.mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    await rendre(reponse((d) => { d.chantiers.find((c) => c.installation_id === 107).livraison_prevue = date }))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Donner des nouvelles' }))
    await screen.findByRole('dialog')
    const [id, message] = mocks.lien.mock.calls.at(-1)
    expect(id).toBe(107)
    expect(message).toBe(['Bonjour, nous revenons vers vous au sujet de votre installation solaire.', phrase, 'N’hésitez pas à nous répondre ici pour toute question.'].filter(Boolean).join(' '))
    expect(screen.getByRole('dialog').textContent).toContain(message)
  })
})

describe('MaterielChantiers — ACHT1403, verdict 7 du lot 3', () => {
  it('T6-1 : la bande dit l’état et les comptes servis, sans les recalculer', async () => {
    const { container } = await rendre()
    const { poses_7_jours: p7 } = reponse().data
    expect([...container.querySelectorAll('.mat-sept__jour')].map((li) => li.classList.contains('mat-sept__jour--manque'))).toEqual(p7.par_jour.map((j) => j.etat === 'manque'))
    expect(container.querySelector('.mat-sept__total').textContent).toContain(`${p7.avec_manque} avec un manque`)
  })

  it('Planning illisible, la page reste ; sans le droit du module, il n’est pas demandé', async () => {
    mocks.planning.mockRejectedValue(new Error('réseau'))
    await rendre()
    cleanup(); mocks.planning.mockClear(); mocks.peutLire = false
    await rendre()
    expect(mocks.planning).not.toHaveBeenCalled()
  })

  it('r3 : le jour d’électricité vient du raccordement du Planning quand aucune note n’est servie', async () => {
    mocks.planning.mockImplementation((lundi) => Promise.resolve(semaine(lundi <= '2026-12-23' ? [{ date: '2026-12-23', installation_id: 103, type: 'raccordement', materiel_manques: 0 }] : [])))
    await rendre(reponse((d) => { d.chantiers.find((c) => c.installation_id === 103).note = null }))
    expect(await screen.findByText(/ · électricité mer\. 23$/)).toBeTruthy()
    cleanup()
    await rendre()
    expect(screen.getByText(/ · électricité mar\. 22$/)).toBeTruthy()
    expect(screen.queryByText(/électricité mer\. 23/)).toBeNull()
  })

  /* Forme servie : `avertissement` est une phrase ou `null` (`null` = en règle, ou « Non concerné »
     dit par quelqu'un) ; il ne change ni la ligne d'état ni le geste. */
  const ligneIdrissi = () => screen.getByRole('link', { name: /^Villa Idrissi/ }).closest('li')
  const avecDossier = (avertissement, plus) => reponse((d) => { Object.assign(d.chantiers.find((c) => c.installation_id === 102), { avertissement, ...plus }) })
  it.each([
    ['à renseigner', 'Dossier réseau (loi 82-21) à renseigner'],
    ['déposé, pas encore approuvé', 'Dossier réseau (loi 82-21) déposé, pas encore approuvé'],
    ['« Non concerné » ou en règle', null],
  ])('T7-2 : dossier réseau %s, « Fixer la date » reste offert', async (_, avertissement) => {
    await rendre(avecDossier(avertissement))
    const ligne = ligneIdrissi()
    expect(within(ligne).getByRole('button', { name: 'Fixer la date' }).getAttribute('data-chantier')).toBe('102')
    expect(within(ligne).getByText(/prêt à poser dès qu.une date est fixée/)).toBeTruthy()
    if (avertissement) expect(within(ligne).getByText(avertissement)).toBeTruthy()
    else expect(ligne.textContent).not.toMatch(/dossier|82-21/i)
  })

  it('T8-1 : la phrase du contrat s’affiche telle quelle, à côté de « Fixer la date »', async () => {
    const servi = reponse().data.chantiers.filter((c) => c.etat === 'complet' && c.avertissement)
    expect(servi.map((c) => c.geste)).toContain('fixer_date_pose')
    const { container } = await rendre()
    expect([...container.querySelectorAll('.mat-avertissement')].map((p) => p.textContent)).toEqual(servi.map((c) => c.avertissement))
  })

  it.each(['a_commander', 'en_route', 'sans_nomenclature'])('T10-1 : l’avertissement se lit aussi sur une ligne « %s », après son état', async (etat) => {
    const phrase = 'Dossier réseau (loi 82-21) à renseigner'
    const servi = reponse((d) => { Object.assign(d.chantiers.find((c) => c.etat === etat) ?? d.chantiers[0], { etat, avertissement: phrase }) })
    const { client } = servi.data.chantiers.find((c) => c.avertissement === phrase)
    await rendre(servi)
    const lignes = [...screen.getByRole('link', { name: new RegExp(`^${client}`) }).closest('li').querySelectorAll('.mat-ligne__texte > p')]
    expect(lignes).toHaveLength(2)
    expect(lignes[1].textContent).toBe(phrase)
  })

  it('T7-2 : l’acompte manque, la ligne garde la phrase servie et n’offre pas de date', async () => {
    await rendre(avecDossier('Dossier réseau (loi 82-21) à renseigner', { geste: null, ligne_etat: "Complet, attend l'acompte" }))
    expect(within(ligneIdrissi()).queryByRole('button', { name: 'Fixer la date' })).toBeNull()
    expect(within(ligneIdrissi()).getByText("Complet, attend l'acompte")).toBeTruthy()
  })

  it('T7-1 : serveur trop lent, l’écran le dit, garde ce qui est affiché et réessaie seul', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const lent = Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
      mocks.get.mockRejectedValueOnce(lent).mockResolvedValueOnce(reponse()).mockRejectedValueOnce(lent).mockResolvedValue(reponse())
      render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
      await act(async () => {})
      expect(screen.getByRole('alert').textContent).toContain('Le serveur met du temps à répondre')
      expect(screen.queryByText(/Hors ligne/)).toBeNull()
      await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
      expect(mocks.get.mock.calls[1][0].timeout).toBe(60000)
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByText('À commander maintenant')).toBeTruthy()
      await act(async () => { window.dispatchEvent(new Event('online')) })
      expect(screen.getByRole('alert').textContent).toContain('Le serveur met du temps à répondre')
      expect(screen.getByText('À commander maintenant')).toBeTruthy()
      await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(mocks.get).toHaveBeenCalledTimes(4)
    } finally { vi.useRealTimers() }
  })
})

describe('MaterielChantiers — ACHT1403 : chaque ligne mène à sa fiche', () => {
  it('chaque ligne, à poser comme déjà sur le chantier, porte /chantiers?id=<son chantier> sur le nom du client', async () => {
    const r = reponse((d) => { d.deja_sur_chantier.push({ ...structuredClone(d.deja_sur_chantier[0]), installation_id: 990, client: 'Villa Témoin', ville: 'Rabat' }) })
    const attendus = [...r.data.chantiers, ...r.data.deja_sur_chantier].map((c) => [`${c.client}${c.ville ? ` — ${c.ville}` : ''}`, `/chantiers?id=${c.installation_id}`])
    expect(r.data.chantiers.length).toBeGreaterThan(1)
    expect(r.data.deja_sur_chantier.length).toBeGreaterThan(1)
    const { container } = await rendre(r)
    // Une ligne sans lien rend [null, null] : elle ne peut pas passer inaperçue.
    const rendus = [...container.querySelectorAll('.mat-ligne')].map((li) => {
      const lien = li.querySelector('.mat-ligne__texte a')
      return [lien?.textContent ?? null, lien?.getAttribute('href') ?? null]
    })
    expect(rendus).toEqual(attendus)
  })
})
