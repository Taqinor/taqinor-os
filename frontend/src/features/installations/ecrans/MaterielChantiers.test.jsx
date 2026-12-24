// Nouveau fichier car : vue neuve (ACHT1321, vue « Matériel » de tous les chantiers).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import postcss from 'postcss'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

const mocks = vi.hoisted(() => ({ get: vi.fn(), commanderBesoin: vi.fn(), peutAcheter: true }))

vi.mock('../../stock/useVoitPrixAchat', () => ({ usePermissionAchats: () => mocks.peutAcheter }))
vi.mock('../../../api/installationsApi', () => ({
  default: {
    getChantiersMateriel: (...a) => mocks.get(...a),
    commanderBesoin: (...a) => mocks.commanderBesoin(...a),
  },
}))

// Le dialogue « Planifier la pose » est éprouvé dans PlanificationPage.test.jsx ;
// ici on vérifie que la ligne le branche sur LE chantier.
vi.mock('../../../pages/installations/PlanificationPage', () => ({
  GestePlanifier: ({ cible, libelle, className }) => <button type="button" className={className} data-chantier={cible.installation_id}>{libelle}</button>,
}))

import { ContexteCoque } from '../coque/contexteCoque'
import MaterielChantiers, { GesteCommander } from './MaterielChantiers'

const reponse = (modif) => {
  const r = structuredClone(reponseContrat('installations', 'chantiers_materiel'))
  if (modif) modif(r.data)
  return r
}
const rendre = async (r = reponse()) => {
  mocks.get.mockResolvedValue(r)
  const vue = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
  await screen.findByText('À commander maintenant')
  return vue
}

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.peutAcheter = true })

describe('MaterielChantiers — contrat chantiers_materiel.json', () => {
  it('aucun prix rendu, même si la réponse en portait un', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_commander.forEach((a) => { a.prix_achat = 1234.5; a.prix_achat_min = 1234 })
    }))
    const texte = container.textContent
    expect(texte).not.toMatch(/1\s?234/)
    expect(texte).not.toMatch(/\b(DH|MAD|HT|TTC)\b|€/)
  })

  it('unité accordée à la quantité : « 20 m de câble… », « 216 unités de panneau »', async () => {
    const { container } = await rendre(reponse((d) => {
      d.a_charger.equipes[0].lignes = [
        { designation: 'Câble solaire 6 mm² (au mètre)', quantite: 20, unite: 'unité' },
        { designation: 'Panneau', quantite: 216, unite: 'unité' },
      ]
    }))
    const texte = container.querySelector('.mat-equipe').textContent
    expect(texte).toContain('20 m de câble solaire 6 mm²')
    expect(texte).toContain('216 unités de panneau')
    expect(texte).not.toMatch(/au mètre|unité de câble/)
  })

  it('un seul bouton or : « Préparer la commande (3 articles) »', async () => {
    const { container } = await rendre()
    const ors = container.querySelectorAll('.mat-bouton-or')
    expect(ors).toHaveLength(1)
    expect(ors[0].textContent).toBe('Préparer la commande (3 articles)')
  })

  it('un chantier sans nomenclature dit « à renseigner », jamais « complet »', async () => {
    await rendre(reponse((d) => {
      const c = d.chantiers.find((x) => x.etat === 'complet')
      Object.assign(c, { etat: 'sans_nomenclature', articles_ok: null, articles_total: null, ligne_etat: null })
    }))
    const ligne = screen.getByText('Nomenclature vide : à renseigner').closest('li')
    expect(within(ligne).queryByText(/complet/i)).toBeNull()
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
    const { container } = await rendre()
    const u = userEvent.setup()
    await u.click(container.querySelector('.mat-bouton-or'))
    expect(within(screen.getByRole('dialog')).getByText(/Vous relisez la commande avant tout envoi/)).toBeTruthy()
    expect(mocks.commanderBesoin).not.toHaveBeenCalled()
    await u.click(screen.getByRole('button', { name: 'Créer les bons en brouillon' }))
    await screen.findByText('2 bons de commande créés en brouillon')
    expect(screen.getByRole('link', { name: 'BCF-2026-0009' })).toBeTruthy()
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(103, { produits: [81, 12] })
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(105, { produits: [82] })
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
    expect(container.querySelector('.mat-bouton-or').textContent).toBe('Préparer la commande (2 articles)')
    await u.click(container.querySelector('.mat-bouton-or'))
    const dialogue = screen.getByRole('dialog')
    expect(within(dialogue).getByText('Riad Fassi')).toBeTruthy()
    expect(within(dialogue).queryByText(/Usine Atlas Plast/)).toBeNull()
    await u.click(within(dialogue).getByRole('button', { name: 'Créer les bons en brouillon' }))
    await screen.findByText('0 bon de commande créé en brouillon')
    expect(mocks.commanderBesoin).toHaveBeenCalledTimes(1)
    expect(mocks.commanderBesoin).toHaveBeenCalledWith(103, { produits: [81, 12] })
  })

  it('chaque bouton de ligne dit ce qu’il fait : fiche ouverte, date fixée pour CE chantier', async () => {
    await rendre()
    expect(screen.queryByText('Liste de chargement')).toBeNull()
    const bennani = screen.getByRole('link', { name: /Villa Bennani/ }).closest('li')
    expect(within(bennani).getByRole('link', { name: 'Ouvrir la fiche' }).getAttribute('href')).toBe('/chantiers?id=101')
    const idrissi = screen.getByRole('link', { name: /Villa Idrissi/ }).closest('li')
    expect(within(idrissi).getByRole('button', { name: 'Fixer la date' }).dataset.chantier).toBe('102')
  })

  it('« À commander maintenant » : une icône par famille d’article', async () => {
    const { container } = await rendre()
    const icones = [...container.querySelectorAll('.mat-commande .mat-icone svg')].map((i) => i.getAttribute('class'))
    expect(icones.some((c) => /lucide-cable/.test(c))).toBe(true)
    expect(icones.some((c) => /lucide-anchor/.test(c))).toBe(true)
    expect(icones.some((c) => /lucide-server/.test(c))).toBe(true)
  })
})

describe('MaterielChantiers — rejeu 4 F2', () => {
  it('pastille sans jour : « à dater » en une ligne ; « 1 jour de pose » au singulier, « 2 jours » au pluriel', async () => {
    const { container } = await rendre(reponse((d) => {
      d.deja_sur_chantier[0].jour = null
      d.deja_sur_chantier[0].date_pose = null
      d.poses_7_jours.jours = 1
    }))
    expect(container.querySelector('.mat-tuile--pose b').textContent).toBe('à dater')
    expect(container.textContent).not.toMatch(/jour à renseigner/)
    expect(container.querySelector('.mat-sept__total').textContent).toMatch(/^1\s*jour où une pose commence/)
    cleanup()
    const deux = await rendre(reponse((d) => { d.poses_7_jours.jours = 2 }))
    expect(deux.container.querySelector('.mat-sept__total').textContent).toMatch(/^2\s*jours où une pose commence/)
  })
})

describe('MaterielChantiers — NEUF-5 rejeu 3', () => {
  it('en pose sans pose ce jour-là : la tuile dit la date de pose servie, jamais « à dater »', async () => {
    const { container } = await rendre(reponse((d) => {
      Object.assign(d.deja_sur_chantier[0], { jour: null, jours_total: null, date_pose: '2026-12-24' })
    }))
    const tuile = container.querySelector('.mat-tuile--pose')
    expect(tuile.textContent).not.toMatch(/à dater/)
    expect(tuile.textContent).toMatch(/^pose24\s*déc/)
  })
})

describe('MaterielChantiers — NEUF-4 rejeu 3', () => {
  it('le bandeau compte des JOURS de début de pose et le dit : jamais « prêt » (mot des chantiers prêts à poser)', async () => {
    const { container } = await rendre()
    const bandeau = container.querySelector('.mat-sept')
    expect(bandeau.querySelector('.mat-sept__total').textContent).toMatch(/^5\s*jours où une pose commence : 3 complets et 2 avec un manque$/)
    expect(bandeau.textContent).not.toMatch(/prêt/)
    expect(bandeau.querySelector('.mat-sept__jour--pret').textContent).toMatch(/complet$/)
  })
})

describe('MaterielChantiers — réponse réduite et plafond (variantes du contrat)', () => {
  it('technicien / commercial sans droit : `{date, a_charger}` seul, rendu sans planter', async () => {
    mocks.peutAcheter = false
    mocks.get.mockResolvedValue(reponseContrat('installations', 'chantiers_materiel', 'exemple_technicien'))
    const { container } = render(<MemoryRouter><MaterielChantiers /></MemoryRouter>)
    await screen.findByText('À charger demain matin')
    expect(screen.getByText(/Équipe Hamza · Usine Atlas Plast/)).toBeTruthy()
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

/* Géométrie : jsdom ne calcule aucune position. Ces tests lisent les RÈGLES de
   la feuille (postcss) et la structure rendue ; les pixels restent « à juger à
   l'écran ». */
const FEUILLE = postcss.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../styles/chantiers/65-materiel.css'), 'utf8'))
/* Déclarations d'un sélecteur exact ; `dans` = paramètres de la règle @ qui l'enveloppe (null : aucune). */
const regle = (selecteur, dans = null) => {
  const decls = {}
  FEUILLE.walkRules((r) => {
    const env = r.parent.type === 'atrule' ? r.parent.params : null
    if (env !== dans || !r.selectors.includes(selecteur)) return
    r.walkDecls((d) => { decls[d.prop] = d.value })
  })
  return decls
}
const PLEIN = '(min-width: 1366px) and (min-height: 760px)'
const plein = (classe) => regle(`.ch-coque[data-cadre='plein'] ${classe}`, PLEIN)

describe('MaterielChantiers — ACHT1403 lot 3, écart 1 : l’action principale sans défiler', () => {
  it('la colonne de droite ne s’étire plus à la hauteur de la liste ; le bouton or suit les articles', () => {
    expect(regle('.chantiers-v2 .mat-colonne')['align-self']).toBe('flex-start')
    expect(regle('.chantiers-v2 .mat-commande').flex).toBe('none')
    expect(regle('.chantiers-v2 .mat-bouton-or')['margin-top']).toBe('16px')
  })

  it('en plein cadre au bureau, l’écran tient dans la fenêtre : chaque liste défile dans sa carte', () => {
    expect(plein('.mat')).toMatchObject({ height: 'calc(100vh - 104px)', 'min-height': '0' })
    expect(plein('.mat-rangee--bas')).toMatchObject({ flex: '1 1 0', 'min-height': '0' })
    expect(plein('.mat-liste > ul')).toMatchObject({ 'min-height': '0', 'overflow-y': 'auto' })
    expect(plein('.mat-commande ul')).toMatchObject({ 'min-height': '0', 'overflow-y': 'auto' })
    // Le bouton or et « À charger demain matin » ne défilent pas avec les articles.
    expect(plein('.mat-bouton-or')['margin-top']).toBe('auto')
    expect(plein('.mat-charger')['overflow-y']).toBe('auto')
  })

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
  it('phrase courte, accordée : « 1 complet », « 0 complet », jamais « au matériel complet » ni « prêt »', async () => {
    const { container } = await rendre(reponse((d) => { d.poses_7_jours.prets = 1 }))
    const phrase = container.querySelector('.mat-sept__total').textContent
    expect(phrase).toMatch(/: 1 complet et 2 avec un manque$/)
    expect(phrase).not.toMatch(/au matériel|prêt/)
  })

  it('une pastille de jour garde un cinquième de la rangée (plus « flex: 1 » qui l’étirait à deux jours)', () => {
    expect(regle('.chantiers-v2 .mat-sept__jour').flex).toBe('0 1 calc((100% - 32px) / 5)')
    expect(regle('.chantiers-v2 .mat-sept__total')['align-items']).toBe('last baseline')
  })
})

describe('MaterielChantiers — ACHT1403 lot 3 : écarts de forme relevés face à la maquette', () => {
  it('« À commander maintenant » : la quantité « × N » est un morceau à part, sur la ligne du nom', async () => {
    const { container } = await rendre()
    const fois = [...container.querySelectorAll('.mat-commande li strong .mat-fois')]
    expect(fois.length).toBe(reponse().data.a_commander.length)
    fois.forEach((f) => expect(f.textContent).toMatch(/^× \d/))
    expect(regle('.chantiers-v2 .mat-commande li strong .mat-fois')).toMatchObject({ display: 'inline', 'font-family': 'var(--ch-police-titre)' })
  })

  it('écran resserré : « Imprimer la liste de chargement » garde la largeur de sa carte', () => {
    expect(regle('.chantiers-v2 .mat-geste--large', 'mat (max-width: 1239px)').width).toBe('100%')
  })

  it('tuile « liv. » : le jour a la teinte de la pastille « En route »', () => {
    expect(regle('.chantiers-v2 .mat-tuile--liv strong').color).toBe(regle('.chantiers-v2 .mat-pastille--en_route').color)
  })
})

describe('MaterielChantiers — ACHT1403 lot 3, écart 2 : « À charger demain matin » (contrat ACHT1513)', () => {
  // Clés du contrat de `origin/lane/l5ch3-srv-syntheses` (commit 5a4f14dc61).
  const SORTIE_SANS_LISTE = { equipe_id: 1, equipe: 'Équipe Hamza', initiale: 'H', chantier: 'Usine Atlas Plast — Mohammedia', lignes: [], installation_id: 105, intervention_id: 301, type_libelle: 'Pose', jour_rang: 4, jour_total: 4 }

  it('une équipe sort demain sans liste préparée : dite, avec sa journée, jamais « Aucun chargement prévu »', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [SORTIE_SANS_LISTE] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('Équipe Hamza · Usine Atlas Plast — Mohammedia')).toBeTruthy()
    expect(within(carte).getByText('Pose, jour 4 sur 4 · liste de chargement à préparer')).toBeTruthy()
    expect(carte.textContent).not.toMatch(/Aucun chargement|Aucune équipe/)
    // Rien à imprimer tant qu'aucune liste n'est préparée.
    expect(within(carte).queryByRole('button', { name: /Imprimer/ })).toBeNull()
  })

  it('journée non servie (pose datée sans intervention) : la sortie reste dite, sans « jour N sur M » inventé', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [{ ...SORTIE_SANS_LISTE, intervention_id: null, type_libelle: null, jour_rang: null, jour_total: null }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('liste de chargement à préparer')).toBeTruthy()
    expect(carte.textContent).not.toMatch(/jour|null|undefined/)
  })

  it('pose datée sans équipe (`equipe` nul servi) : « équipe à choisir », jamais une ligne qui commence par « · »', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [{ ...SORTIE_SANS_LISTE, equipe_id: null, equipe: null, initiale: null, chantier: 'Villa X — Rabat', intervention_id: null, type_libelle: null, jour_rang: null, jour_total: null }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(within(carte).getByText('équipe à choisir · Villa X — Rabat')).toBeTruthy()
    expect(carte.querySelector('.mat-initiale').textContent).toBe('?')
  })

  it('deux sorties de la même équipe, une avec liste : chacune sa ligne, l’impression est proposée', async () => {
    await rendre(reponse((d) => { d.a_charger.equipes = [d.a_charger.equipes[0], { ...SORTIE_SANS_LISTE, chantier: 'Riad Fassi — Fès', installation_id: 101, intervention_id: 302 }] }))
    const carte = screen.getByRole('region', { name: 'À charger demain matin' })
    expect(carte.querySelectorAll('.mat-equipe').length).toBe(2)
    expect(carte.querySelectorAll('.mat-equipe__a-preparer').length).toBe(1)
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
    expect(await screen.findByText('Pose, jour 4 sur 4 · liste de chargement à préparer')).toBeTruthy()
    expect(screen.queryByText('À commander maintenant')).toBeNull()
  })
})

describe('en-tête commun du module', () => {
  it('plein cadre : le champ commun avec « Ctrl K », puis « Tout est à jour »', async () => {
    const emplacementRecherche = document.createElement('div')
    document.body.appendChild(emplacementRecherche)
    try {
      mocks.get.mockResolvedValue(reponse())
      render(<MemoryRouter><ContexteCoque.Provider value={{ plein: true, emplacementRecherche }}><MaterielChantiers /></ContexteCoque.Provider></MemoryRouter>)
      await screen.findByText('À commander maintenant')
      const champ = within(emplacementRecherche).getByRole('searchbox', { name: /Rechercher un article/ }).closest('.ch-entete__champ')
      expect(champ.querySelector('kbd').textContent).toBe('Ctrl K')
      expect(emplacementRecherche.querySelector('.ch-entete__ajour').textContent).toMatch(/^Tout est à jour · \d{2}:\d{2}$/)
      await userEvent.setup().type(champ.querySelector('input'), 'Riad')
      expect(document.querySelector('.mat-bouton-or').textContent).toBe('Préparer la commande (2 articles)')
    } finally { emplacementRecherche.remove() }
  })
})

describe('GesteCommander — « Commander les manques » hors de la vue Matériel', () => {
  it('ouvre le même dialogue « Préparer la commande », limité au chantier', async () => {
    mocks.get.mockResolvedValue(reponse())
    render(<MemoryRouter><GesteCommander installationId={103} client="Riad Fassi" className="x" /></MemoryRouter>)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Commander les manques' }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByText('Préparer la commande')).toBeTruthy()
    // Titre jamais collé au bord, geste principal plus fort qu'« Annuler ».
    expect(dialogue.classList.contains('ch-dialogue')).toBe(true)
    expect(within(dialogue).getByRole('button', { name: 'Créer les bons en brouillon' }).classList.contains('ch-dialogue__action')).toBe(true)
    expect(within(dialogue).getByText(/Coffret AC/)).toBeTruthy()
    expect(within(dialogue).queryByText(/Usine Atlas Plast/)).toBeNull()
  })

  it('sans le droit d’acheter : mène aux manques, sans faux bouton de commande', () => {
    mocks.peutAcheter = false
    render(<MemoryRouter><GesteCommander installationId={103} client="Riad Fassi" /></MemoryRouter>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('link', { name: 'Voir les manques' }).getAttribute('href')).toBe('/chantiers/materiel')
  })
})
