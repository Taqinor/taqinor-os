/* ACAL105 (D-ACAL-6) — le bandeau de provenance affiche la production du
   DEVIS (imprimée au client) et l'écart au P50 de l'étude, tels que servis par
   `GET resultat/` (`ecart_devis`, ACAL104). Aucune charge utile écrite à la
   main : l'échantillon vient du contrat partagé
   `apps/calepinage/contract_samples/calepinage_resultat.json` (PACT10). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { resultat: vi.fn(), pertes: vi.fn() }, parametres: { get: vi.fn() } },
}))

vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../../api/calepinageApi'
import ventesApi from '../../../api/ventesApi'
import BandeauProvenanceProduction from './BandeauProvenanceProduction'
import LigneValeursPubliees from './LigneValeursPubliees'
import ResultatIncomplet, { CeQuiEstSur } from './ResultatIncomplet'
import ResultatHeros from './ResultatHeros'
import TuileCouverture from './TuileCouverture'
import TuilesResultat from './TuilesResultat'
import { MoisParMois } from './GraphiqueMensuel'
import PiedResultats from './PiedResultats'
import LigneSurLaDuree from './LigneSurLaDuree'
import EtapeResultats, { ProductionDuDevis, ProductionDeLaConception } from '../atelier/coque/etapes/EtapeResultats'
import { oublierLecturesServies } from '../atelier/coque/etapes/panneaux/lectures'
import { declarerSource } from '../atelier/simulationFraiche'
import ResultatAvantSimulation from './ResultatAvantSimulation'
import { etatSimulation, mentionSimulation, natureSimulation, simulationAJour } from './chiffresServis'
import { productionPubliee } from '../atelier/coque/etapes/panneaux/sources'

// Charge du contrat partagé (variante nommée), servie par le mock d'API,
// puis bandeau rendu sous un routeur mémoire.
function afficherAvec(variante) {
  calepinageApi.calepinages.resultat.mockResolvedValue(
    reponseContrat('calepinage', 'calepinage_resultat', variante))
  return render(
    <MemoryRouter><BandeauProvenanceProduction calepinageId={1} /></MemoryRouter>)
}

const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
beforeEach(() => { vi.clearAllMocks(); localStorage.setItem(CLE_EXPERT, '1') })
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.removeItem(CLE_EXPERT) })

describe('BandeauProvenanceProduction — écart devis (ACAL105)', () => {
  it('affiche la production du devis et l’écart', async () => {
    afficherAvec('exemple_ecart_devis')

    const ecart = await screen.findByTestId('acal-ecart-devis')
    // `production_devis_kwh` 12600 et `ecart_pct` 3.2 de l'échantillon,
    // affichés tels quels (formatNumber met une espace fine dans « 12 600 »).
    expect(ecart).toHaveTextContent(/Devis DEV-202610-0042 : 12.600 kWh\/an/)
    expect(ecart).toHaveTextContent('(production imprimée au client)')
    expect(ecart).toHaveTextContent('écart +3,2 %')
  })

  it('ACAL2150 — un écart à 0,0 % servi sans mention dit « identique », jamais « écart 0,0 % »', async () => {
    const servi = reponseContrat('calepinage', 'calepinage_resultat', 'exemple_ecart_devis')
    Object.assign(servi.data.ecart_devis, { ecart_pct: 0, mention: '' })
    calepinageApi.calepinages.resultat.mockResolvedValue(servi)
    render(<MemoryRouter><BandeauProvenanceProduction calepinageId={1} /></MemoryRouter>)
    const ecart = await screen.findByTestId('acal-ecart-devis')
    expect(ecart).toHaveTextContent('identique à l’étude technique')
    expect(ecart).not.toHaveTextContent(/écart\s*0,0/)
  })

  // ACAL2015b / D-ACAL-275 — « imprimé au client » lit le devis ENVOYÉ, nommé : jamais le brouillon V2 plus récent lié.
  it('envoyé V1 puis brouillon V2 lié ⇒ le chiffre et la référence de V1, rien du brouillon', async () => {
    const servi = reponseContrat('calepinage', 'calepinage_resultat', 'exemple_ecart_devis')
    Object.assign(servi.data.ecart_devis, { devis: 1743, reference: 'DEV-202611-0002', production_devis_kwh: 10570, recu: false, mention: '' })
    servi.data.conception = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    calepinageApi.calepinages.resultat.mockResolvedValue(servi)
    render(<MemoryRouter><BandeauProvenanceProduction calepinageId={1} /></MemoryRouter>)
    const ecart = await screen.findByTestId('acal-ecart-devis')
    expect(ecart.textContent.replace(/\s/g, ' ')).toBe('Devis DEV-202611-0001 : 6 047 kWh/an (production imprimée au client)')
  })

  it('brouillon lié sans aucun devis envoyé ⇒ rien n’est dit « imprimé au client »', async () => {
    const servi = reponseContrat('calepinage', 'calepinage_resultat', 'exemple_ecart_devis')
    Object.assign(servi.data.ecart_devis, { recu: false, mention: '' })
    Object.assign(servi.data, { production_devis: null, conception: null })
    calepinageApi.calepinages.resultat.mockResolvedValue(servi)
    render(<MemoryRouter><BandeauProvenanceProduction calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId('calx65-simulation')
    expect(screen.queryByTestId('acal-ecart-devis')).toBeNull()
  })

  it('rien sans ecart_devis', async () => {
    afficherAvec('exemple')

    await screen.findByTestId('calx65-simulation')
    expect(screen.queryByTestId('acal-ecart-devis')).toBeNull()
  })
})

describe('Paquet 6a — clauses complétées (ACAL698, 700, 709, 710)', () => {
  it('ACAL698 — la ligne experte nomme le réglage avec le libellé du registre servi', async () => {
    calepinageApi.parametres.get.mockResolvedValue({ data: { registre: { pertes: [
      { cle: 'salissure_mensuelle_pct', libelle: 'Salissure (registre)' }] } } })
    render(<LigneValeursPubliees onVoirSources={() => {}} simulation={{ reglages_utilises: {
      salissure_mensuelle_pct: { reference: 'Profil de départ — PVsyst' } } }} />)
    await waitFor(() => expect(screen.getByTestId('acal698-texte')).toHaveTextContent('Salissure (registre)'))
  })

  it('ACAL700 — un résultat complet ne rend aucun des blocs « incomplet » (lignes à renseigner gardées)', () => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute'))
    expect(d.cascade.a_renseigner.lignes.length).toBeGreaterThan(0)
    d.production.total.complete = false
    const { unmount } = render(<MemoryRouter><ResultatIncomplet calepinageId={1} data={d} /></MemoryRouter>)
    expect(screen.queryByTestId('acal700-incomplet')).not.toBeNull()
    unmount()
    d.production.total.complete = true
    render(<MemoryRouter><ResultatIncomplet calepinageId={1} data={d} /></MemoryRouter>)
    expect(screen.queryByTestId('acal700-incomplet')).toBeNull()
  })

  it('ACAL700 — « Ce qui est déjà sûr » : le poste Ombres proches compté montre sa valeur, pas « à renseigner »', () => {
    const d = structuredClone(exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute'))
    d.production.total.complete = false
    const ombres = d.cascade.postes_lisibles.postes.find((q) => q.poste === 'ombres_proches')
    Object.assign(ombres, { statut: 'compte', perte_pct: 1.8, perte_kwh: 302.4 })
    render(<MemoryRouter><ResultatIncomplet calepinageId={1} data={d} /></MemoryRouter>)
    const sur = screen.getByTestId('acal700-sur')
    expect(sur).toHaveTextContent('Ombres proches')
    expect(sur).toHaveTextContent(/1,8\s*%/)
    expect(sur.textContent).not.toMatch(/Ombres proches\s*à renseigner/)
  })

  it('OMB-PROCHES — obstacle haut posé, rien de simulé : « à compter », jamais « à renseigner »', () => {
    render(<MemoryRouter><CeQuiEstSur data={{}} parcours={{ manque: [], ombres_a_compter: true }} /></MemoryRouter>)
    const sur = screen.getByTestId('acal700-sur')
    expect(sur.textContent).toMatch(/Ombres proches\s*à compter/)
    expect(sur.textContent).not.toMatch(/Ombres proches\s*à renseigner/)
  })


  it('ACAL709 — sans batterie, « batterie comprise » n’est pas dit', () => {
    const base = exempleContrat('calepinage', 'calepinage_simulation', 'exemple').autoconsommation
    const auto = { ...base, energie: { ...base.energie, apres_batterie: false } }
    render(<TuileCouverture autoconsommation={auto} />)
    const tuile = screen.getByTestId('acal709-couverture')
    expect(tuile).toHaveTextContent('71')
    expect(tuile).not.toHaveTextContent('batterie comprise')
  })

  it('ACAL709 — la tuile vit dans le bloc du chiffre héros, après les trois secondaires et avant les détails repliés', () => {
    const d = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    render(<ResultatHeros total={d.production.total} simule autoconsommation={d.autoconsommation} />)
    const heros = screen.getByTestId('cal236-total')
    const tuile = within(heros).getByTestId('acal709-couverture')
    expect(tuile).toHaveTextContent('71 %')
    const details = within(heros).getByTestId('acal443-details')
    expect(details.contains(tuile)).toBe(false)
    const suit = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(suit(within(heros).getByTestId('acal443-heros'), tuile)).toBe(true)
    expect(suit(tuile, details)).toBe(true)
  })

  it('ACAL710 — incomplet : « non publié » à la place de l’année basse ; colonne P50 du tableau', () => {
    const p = structuredClone(exempleContrat('calepinage', 'calepinage_simulation', 'exemple_borne_haute').production)
    const { unmount } = render(<MemoryRouter><LigneSurLaDuree production={p} /></MemoryRouter>)
    expect(screen.getByTestId('acal710-basse')).toHaveTextContent('non publié')
    expect(screen.getByTestId('acal710-basse')).not.toHaveTextContent('kWh')
    expect(screen.getByTestId('acal710-basse')).not.toHaveTextContent('non calculée')
    unmount()
    const q = structuredClone(exempleContrat('calepinage', 'calepinage_simulation', 'exemple').production)
    q.projection = Array.from({ length: 25 }, (_, i) => ({ annee: i + 1, p50_kwh: 13000 - 100 * i, facteur: 1 }))
    q.duree_de_vie = { ...q.duree_de_vie, motif_omission: null }
    render(<MemoryRouter><LigneSurLaDuree production={q} /></MemoryRouter>)
    expect(screen.getByTestId('acal710-annee-25')).toHaveTextContent(/10.600 kWh/)
  })

  it('ACAL710 — le tableau Sur N ans montre le facteur servi de chaque année', () => {
    const q = structuredClone(exempleContrat('calepinage', 'calepinage_simulation', 'exemple').production)
    q.projection = Array.from({ length: 25 }, (_, i) => ({ annee: i + 1, p50_kwh: 13000 - 100 * i, facteur: i === 0 ? 1 : 0.99 }))
    q.duree_de_vie = { ...q.duree_de_vie, motif_omission: null }
    render(<MemoryRouter><LigneSurLaDuree production={q} /></MemoryRouter>)
    expect(screen.getByTestId('acal710-annee-2')).toHaveTextContent('0,9900')
  })
})

/* ACAL1657 / ACAL1302 — la tuile de tête de l'étape Résultats (déplacés de `PanneauProduction.test.jsx`, qui dépasse 2 000
   lignes ; assertions inchangées). */
describe('Tuile de tête des Résultats — pastilles « Année basse » et « Dans N ans » (ACAL1657, ACAL1302)', () => {
  it('ACAL1657 / ACAL1302 — la tuile de tête de l’étape Résultats porte « Année basse … · Dans N ans … » (D-ACAL-233), le pied ne les redit pas', () => {
    const complet = exempleContrat('calepinage', 'calepinage_resultat')
    render(<MemoryRouter><TuilesResultat data={complet} /><PiedResultats production={complet.production} /></MemoryRouter>)
    const heros = document.querySelector('[data-tuile="heros"]')
    expect(within(heros).getByTestId('cal-resultats-heros-basse')).toHaveTextContent('Année basse 11 900 kWh')
    expect(within(heros).getByTestId('cal-resultats-heros-basse'))
      .toHaveAttribute('title', 'Année basse (variabilité météo seule, 9 années sur 10 au-dessus)')
    expect(within(heros).getByTestId('cal-resultats-heros-derniere')).toHaveTextContent('Dans 2 ans 12 929 kWh')
    expect(screen.getByTestId('cal-resultats-pied')).not.toHaveTextContent(/Année basse|Dans \d+ ans/)
  })

  it('ACAL1302 — écart PVGIS calculé : quatre tuiles dans la même rangée, valeurs servies ; sans lui trois ; sans valeur « — »', () => {
    const complet = exempleContrat('calepinage', 'calepinage_resultat')
    const tuiles = () => [...screen.getByTestId('cal-resultats-tuiles').children].map((t) => t.getAttribute('data-tuile'))
    const tuile = (nom) => document.querySelector(`[data-tuile="${nom}"]`)
    const { unmount } = render(<MemoryRouter><TuilesResultat data={complet} /></MemoryRouter>)
    expect(screen.getByTestId('cal-resultats-tuiles')).toHaveAttribute('data-tuiles', '4')
    expect(tuiles()).toEqual(['heros', 'couverture', 'pertes', 'ecart-pvgis'])
    expect(complet.validation.ecart_pct).toBe(-1.96)
    expect(tuile('ecart-pvgis')).toHaveTextContent(/Écart avec PVGIS.*− 2,0 %/)
    unmount()
    const sans = structuredClone(complet)
    sans.validation = null
    sans.production.total.total_loss_pct = null
    render(<MemoryRouter><TuilesResultat data={sans} /></MemoryRouter>)
    expect(screen.getByTestId('cal-resultats-tuiles')).toHaveAttribute('data-tuiles', '3')
    expect(tuiles()).toEqual(['heros', 'couverture', 'pertes'])
    expect(tuile('pertes')).toHaveTextContent('Pertes au total—Pertes non disponibles.')
  })

  it('ACAL1302 — une lecture non servie n’a pas de pastille : ni « Année basse » sans p90, ni « Dans N ans » sans projection', () => {
    const complet = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat')))
    delete complet.production.total.p90_kwh
    complet.production.projection = complet.production.projection.slice(0, 1)
    render(<MemoryRouter><TuilesResultat data={complet} /></MemoryRouter>)
    expect(screen.getByTestId('cal-resultats-tuiles')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-resultats-heros-basse')).toBeNull()
    expect(screen.queryByTestId('cal-resultats-heros-derniere')).toBeNull()
    expect(screen.queryByTestId('cal-resultats-heros-pastilles')).toBeNull()
  })

  // Lot 50 (rejeu 17) — un calcul existe mais il est périmé : la bannière « simulation périmée » le dit ; la carte du héros ne
  // redit pas « Production non calculée » (faux : il y a un calcul). Jamais calculé : la carte reste.
  it('lot 50 — simulation périmée : le héros se tait (une seule phrase, celle de la bannière) ; jamais calculé : « non calculée » reste', () => {
    const { rerender, container } = render(<ResultatHeros simule={false} perime motif="Simulation périmée depuis le calcul du 18/12." />)
    expect(screen.queryByTestId('acal443-non-calcule')).toBeNull()
    expect(container).not.toHaveTextContent(/non calculée|n'a encore été calculée/)
    rerender(<ResultatHeros simule={false} />)
    expect(screen.getByTestId('acal443-non-calcule')).toHaveTextContent('Production non calculée')
  })
})

/* Rejeu 24 — une pose de 12 panneaux simulée à 0 kWh : jamais « 0 kWh » sous « Production la première année » ; la raison
   en clair (jamais un nom de champ ni un code). Ici et non dans les modules de test des étapes (> 2 000 lignes). Une pose
   SANS panneau garde son 0 légitime. */
describe('Production servie à 0 pour une pose qui a des panneaux (rejeu 24)', () => {
  const RAISON = 'Aucune production trouvée : le raccordement des panneaux à l’onduleur est à corriger'
  const nul = () => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat')))
    d.production.total.p50_kwh = 0
    return d
  }

  it('la tuile de tête dit la raison, jamais « 0 kWh »', () => {
    const d = nul()
    expect(d.pose.total_modules).toBeGreaterThan(0)
    render(<MemoryRouter><TuilesResultat data={d} /></MemoryRouter>)
    const heros = document.querySelector('[data-tuile="heros"]')
    expect(heros).toHaveTextContent('Production la première année')
    expect(heros).not.toHaveTextContent(/(^|[^\d\s\u202f\u00a0])\s*0\s*kWh/)
    expect(heros).toHaveTextContent(RAISON)
    expect(heros.textContent).not.toMatch(/p50_kwh|D-ACAL/)
  })

  it('la ligne du devis envoyé dit la raison à la place de « Production la première année : 0 kWh »', () => {
    const bloc = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_ecart_devis').production_devis
    render(<MemoryRouter><ProductionDuDevis bloc={bloc} p50={0} pose={{ total_modules: 12 }} /></MemoryRouter>)
    const zone = document.querySelector('[data-zone="production-devis"]')
    expect(zone).not.toHaveTextContent(/(première année|Production) : 0 kWh/)
    expect(zone).toHaveTextContent(RAISON)
  })

  it('la bande de l’étape Panneaux ne publie rien ; sans panneau, le 0 reste', () => {
    const servi = (modules) => ({ simule: true, simulation_perimee: false,
      production: { total: { p50_kwh: 0, kwc: 8.64, complete: true } }, pose: { total_modules: modules, kwc: 8.64 } })
    expect(productionPubliee(servi(12))).toBeNull()
    expect(productionPubliee(servi(0))?.p50).toBe(0)
  })
})

/* R27-2 — un devis envoyé déjà révisé (`devis_envoye.version_plus_recente` servi) : l'étape Résultats nomme la version
   existante au lieu de proposer une seconde révision ; sans version plus récente, « Réviser le devis » reste. */
describe('Production de la conception — devis envoyé déjà révisé (R27-2), révision refusée (R27-3)', () => {
  const bloc = (plusRecente) => {
    const b = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    return { ...b, devis_envoye: { ...b.devis_envoye, version_plus_recente: plusRecente } }
  }
  const montrer = (b) => render(<MemoryRouter><ProductionDeLaConception bloc={b} /></MemoryRouter>)

  it('L93 (ACAL1833, dossier 984) — une seule carte pour une fiche absente : la désignation ne redit pas le refus du moteur', () => {
    const phrase = 'L’onduleur désigné à l’étape Électrique (« fiche produit #1273 ») n’est pas chiffré : il n’est pas au catalogue de vente de la société (inconnu ou archivé).'
    const refuse = { production_annuelle_kwh: null, designations: [phrase], devis_envoye: null, devis_lie: null }
    const lire = (motif, extra = {}) => {
      const { container, unmount } = render(<MemoryRouter><ProductionDeLaConception bloc={{ ...bloc(null), ...refuse, ...extra }} conceptionRefusee={motif && { champ: 'conception', motif }} /></MemoryRouter>)
      const lu = container.textContent
      unmount()
      return lu
    }
    const motif = 'Produit 1273 introuvable dans le catalogue vendable de la société (inconnu, archivé ou sans prix de vente).'
    expect(lire(motif)).toBe('')
    expect(lire(motif, { production_annuelle_kwh: 9000 })).toMatch(/^Production de la conception : 9.000 kWh par an$/)
    // une autre fiche, un autre refus, ou aucun refus : la phrase reste dite
    for (const autre of [motif.replace('1273', '88'), 'Aucune facture sur le lead.', null]) expect(lire(autre)).toContain(phrase)
  })

  it('lot 90 (B68) — l’onduleur nommé est celui de l’étape Électrique : une phrase écrite pour l’ancien est tue, et l’attente est dite', () => {
    const phrase = "Onduleur désigné à la main « Onduleur A 100kW » : il sert l'option sans batterie."
    const lire = (extra, reference) => {
      const { unmount } = render(<MemoryRouter><ProductionDeLaConception bloc={{ ...bloc(null), designations: [phrase], ...extra }}
        onduleurs={[{ reference, nombre: 1, taille_kw: 5 }]} /></MemoryRouter>)
      const lu = document.body.textContent
      unmount()
      return lu
    }
    expect(lire({}, 'Huawei Onduleur A 100kW')).toContain(phrase) // servi « Marque Nom »
    expect(lire({}, 'Onduleur B 5kW')).not.toContain('Onduleur A')
    expect(lire({}, 'Onduleur B 5kW')).toContain('Onduleur choisi à l’étape Électrique : « Onduleur B 5kW ».')
    expect(lire({ en_recalcul: true }, 'Onduleur A 100kW')).not.toContain('Onduleur A')
    expect(lire({ en_recalcul: true }, 'Onduleur A 100kW')).toContain('la conception se recalcule')
  })

  it('version plus récente servie : elle est nommée, aucun bouton « Réviser le devis »', () => {
    const v2 = exempleContrat('calepinage', 'calepinage_resultat', 'r27_2_version_plus_recente')
    montrer(bloc(v2))
    const phrase = document.querySelector('[data-zone="reviser-explique"]')
    expect(phrase).toHaveTextContent(`Une version plus récente de ce devis existe déjà : ${v2.reference} (brouillon).`)
    expect(within(phrase).getByRole('link', { name: v2.reference })).toHaveAttribute('href', `/ventes/devis/${v2.devis}`)
    expect(screen.queryByRole('button', { name: 'Réviser le devis' })).toBeNull()
    expect(document.body).toHaveTextContent(`Devis ${bloc(null).devis_envoye.reference} envoyé le 10/11/2026`)
  })

  // P95-06 — devis ACCEPTÉ puis révisé, même chiffre : la carte disait « Le devis envoyé DEV-…-0044 porte le même chiffre »
  // pendant que l'en-tête nommait la nouvelle version.
  it.each([['accepte', 'accepté'], ['envoye', 'envoyé']])('P95-06 — même chiffre, statut servi %s : « %s », et la version qui le remplace', (statut, mot) => {
    const v2 = exempleContrat('calepinage', 'calepinage_resultat', 'r27_2_version_plus_recente')
    const b = bloc(v2)
    const ref = b.devis_envoye.reference
    const memeChiffre = { ...b.devis_envoye, statut, production_annuelle_kwh: b.production_annuelle_kwh }
    const { unmount } = montrer({ ...b, devis_envoye: memeChiffre })
    expect(document.body).toHaveTextContent(`Le devis ${mot} ${ref}, remplacé par ${v2.reference}, porte le même chiffre.`)
    unmount()
    montrer({ ...b, devis_envoye: { ...memeChiffre, version_plus_recente: null } })
    expect(document.body).toHaveTextContent(`Le devis ${mot} ${ref} porte le même chiffre.`)
  })

  it('P95-06 — devis accepté, chiffres différents : dit accepté, et la révision ne le modifie pas', () => {
    const b = bloc(null)
    montrer({ ...b, devis_envoye: { ...b.devis_envoye, statut: 'accepte' } })
    expect(document.body).toHaveTextContent(`Devis ${b.devis_envoye.reference} accepté, envoyé le 10/11/2026`)
    expect(document.body).toHaveTextContent('Le devis accepté n’est pas modifié')
  })

  it('R28-3 — la raison de l’écart SERVIE (`devis_envoye.raison_ecart.phrase`) est dite, version plus récente ou non', () => {
    const raison = exempleContrat('calepinage', 'calepinage_resultat', 'r28_3_raison_ecart')
    const v2 = exempleContrat('calepinage', 'calepinage_resultat', 'r27_2_version_plus_recente')
    const b = bloc(v2)
    montrer({ ...b, devis_envoye: { ...b.devis_envoye, raison_ecart: raison } })
    expect(document.querySelector('[data-zone="raison-ecart"]')).toHaveTextContent(raison.phrase)
    expect(screen.getByText(/Une version plus récente de ce devis existe déjà/)).toBeInTheDocument()
  })

  it('R28-3 — sans raison servie (comptes égaux ou inconnus) : aucune phrase inventée', () => {
    montrer(bloc(null))
    expect(document.querySelector('[data-zone="raison-ecart"]')).toBeNull()
    expect(document.body).not.toHaveTextContent('Pourquoi les chiffres diffèrent')
  })

  it('aucune version plus récente : « Réviser le devis » est proposé', () => {
    montrer(bloc(null))
    expect(screen.getByRole('button', { name: 'Réviser le devis' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('Une version plus récente')
  })

  it('R27-3 — un refus de « Réviser le devis » reste DANS la page avec sa raison, jamais un bouton qui revient seul', async () => {
    const detail = 'La nouvelle version n’a pas pu suivre la conception du lead (choisissez une batterie) : aucune version créée.'
    ventesApi.reviserDevis.mockRejectedValue({ response: { status: 409, data: { detail, code: 'conception_non_appliquee' } } })
    montrer(bloc(null))
    fireEvent.click(screen.getByRole('button', { name: 'Réviser le devis' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(detail)
    expect(document.querySelector('[data-zone="reviser-refus"]')).toHaveTextContent('choisissez une batterie')
  })
})

/* Lot 66 — la tuile « Pertes au total » de l'étape Résultats (guidé) : un total partiel le dit sous sa valeur. */
describe('Tuile « Pertes au total » partielle (lot 66)', () => {
  it('incomplet : la mention servie sous la valeur ; complet : rien', () => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat')))
    Object.assign(d.production.total, { complete: false, mention_pertes: 'partiel — 7 pertes non renseignées, non comptées dans ce total' })
    const { unmount } = render(<MemoryRouter><TuilesResultat data={d} /></MemoryRouter>)
    expect(document.querySelector('[data-tuile="pertes"]'))
      .toHaveTextContent('partiel — 7 pertes non renseignées, non comptées dans ce total')
    unmount()
    d.production.total.complete = true
    render(<MemoryRouter><TuilesResultat data={d} /></MemoryRouter>)
    expect(document.querySelector('[data-tuile="pertes"]')).not.toHaveTextContent('partiel')
  })
})

/* Lot 69 (Y5) — avant simulation : un seul discours sur la production. */
describe('Résultats avant simulation — chiffre d’estimation ou « pas encore calculée », jamais les deux', () => {
  const avantSimulation = (chiffreAffiche) => render(
    <MemoryRouter><ResultatAvantSimulation calepinageId={1} data={{ simule: false }} chiffreAffiche={chiffreAffiche} /></MemoryRouter>)

  it('le chiffre de la conception porte « estimation avant simulation » ; simulé, il ne la porte pas', () => {
    const bloc = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    const { unmount } = render(<MemoryRouter><ProductionDeLaConception bloc={bloc} avant /></MemoryRouter>)
    expect(document.body).toHaveTextContent('kWh par an — estimation avant simulation')
    unmount()
    render(<MemoryRouter><ProductionDeLaConception bloc={bloc} /></MemoryRouter>)
    expect(document.body).not.toHaveTextContent('estimation avant simulation')
  })

  it('un chiffre à l’écran : « Simulation à lancer » ; aucun : « Production pas encore calculée »', () => {
    const { unmount } = avantSimulation(true)
    expect(screen.getByTestId('cal-avant-titre')).toHaveTextContent('Simulation à lancer')
    expect(document.body).not.toHaveTextContent('pas encore calculée')
    unmount()
    avantSimulation(false)
    expect(screen.getByTestId('cal-avant-titre')).toHaveTextContent('Production pas encore calculée')
  })
})

/* R104-3 — UNE vérité sur la fraîcheur : quand le serveur dit la simulation À JOUR (`simule`, `simulation_perimee: false`),
   aucun texte de l'étape ne demande de la relancer « si la consommation est déjà saisie » (le motif servi par le calcul le
   proposait, à côté de « Simulation à jour »). Périmée : le motif servi reste entier. */
describe('R104-3 — une simulation servie « à jour » ne demande pas d’être relancée', () => {
  const MOTIF = "L'autoconsommation n'est pas calculée : saisissez la consommation, ou relancez la simulation si elle l'est déjà."
  const sansConso = (perimee) => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    return { ...d, simule: true, simulation_perimee: perimee, consommation: null,
      autoconsommation: { ...d.autoconsommation, taux_couverture: null, taux_autoconsommation: null, energie: null, par_mois: null, motif_absence: MOTIF } }
  }
  const tuile = (data) => {
    render(<MemoryRouter><TuilesResultat data={data} /></MemoryRouter>)
    return screen.getByTestId('cal-resultats-tuiles').querySelector('[data-tuile="couverture"]')
  }

  it('à jour : la tuile « De la consommation » dit la raison sans « relancez la simulation »', () => {
    const t = tuile(sansConso(false))
    expect(t.querySelector('.cal-res-tuile-valeur').textContent).toBe('—')
    expect(t).toHaveTextContent('L\'autoconsommation n\'est pas calculée : saisissez la consommation.')
    expect(t.textContent).not.toMatch(/relancez la simulation/i)
  })

  it('périmée : le motif servi reste entier (la relance est alors la bonne réponse)', () => {
    expect(tuile(sansConso(true))).toHaveTextContent(MOTIF)
  })

  // La nature SERVIE (`production_nature`, la même fonction serveur que la liste) décide ; sans elle (serveur d'avant),
  // `simule` et `simulation_perimee`. Batterie du devis changée : les chiffres restent servis, jamais dits à jour.
  it('la nature servie décide, le repli ne sert que sans elle', () => {
    const lu = (etat, plus = {}) => {
      const d = { ...exempleContrat('calepinage', 'calepinage_resultat', etat), ...plus }
      return [natureSimulation(d), simulationAJour(d), etatSimulation(d).simule]
    }
    expect(lu('exemple')).toEqual(['simulation_a_jour', true, true])
    expect(lu('exemple_perime')).toEqual(['simulation_perimee', false, false])
    expect(lu('exemple_vide')).toEqual([null, false, false])
    const batterieChangee = { simulation_perimee: true, production_nature: 'simulation_perimee' }
    expect(lu('exemple', batterieChangee)).toEqual(['simulation_perimee', false, false])
    expect(lu('exemple', { production_nature: 'simulation_perimee' })).toEqual(['simulation_perimee', false, false])
    expect(lu('exemple', { production_nature: undefined })).toEqual(['simulation_a_jour', true, true])
    expect(lu('exemple', { production_nature: undefined, simulation_perimee: true })).toEqual(['simulation_perimee', false, false])
  })

  it('P50 rangé sans empreinte (R104-3-P50) : ni à jour ni périmée, « non vérifiée : relancez la simulation »', () => {
    const d = { ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'), production_nature: 'simulation_non_verifiee' }
    expect([d.simule, natureSimulation(d), etatSimulation(d).simule, mentionSimulation(d)])
      .toEqual([false, 'simulation_non_verifiee', false, null])
    render(<MemoryRouter><ResultatAvantSimulation calepinageId={1} data={d} /></MemoryRouter>)
    expect(screen.getByTestId('cal-avant-titre')).toHaveTextContent('Simulation non vérifiée : relancez la simulation')
  })

  it('la barre de l’atelier dit la même chose que l’étape : à jour, partielle, ou rien', () => {
    const d = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    const partielle = { avertissements: ['10 panneaux sont câblés mais absents de la simulation : …'] }
    expect(mentionSimulation(d)).toBe('Simulation à jour')
    expect(mentionSimulation({ ...d, ...partielle })).toBe('Simulation partielle')
    expect(mentionSimulation({ ...d, ...partielle, production_nature: 'simulation_perimee' })).toBeNull()
    // Un calcul rangé sans aucune production (`simule` faux) : l'étape n'affiche aucun chiffre, la barre ne dit pas « à jour ».
    expect(mentionSimulation({ ...d, simule: false, production_nature: null, simulation_perimee: false })).toBeNull()
    expect(mentionSimulation(null)).toBeNull()
  })

  it('la nature servie « périmée » garde le motif entier', () => {
    expect(tuile({ ...sansConso(false), production_nature: 'simulation_perimee' })).toHaveTextContent(MOTIF)
  })
})

/* R104-4 / R104-6 — autoconsommation et surplus absents : l'écran dit POURQUOI (consommation inconnue, simulation sans
   profil) et QUEL CHAMP de la fiche débloque la valeur, avec le lien quand le lead est connu. Rien n'est calculé. */
describe('R104-4 / R104-6 — une part absente dit pourquoi et quel champ la débloque', () => {
  const base = () => JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
  const sansConso = () => {
    const d = base()
    return { ...d, simule: true, simulation_perimee: false, consommation: null,
      autoconsommation: { ...d.autoconsommation, taux_couverture: null, taux_autoconsommation: null, energie: null, par_mois: null,
        motif_absence: "L'autoconsommation n'est pas calculée : saisissez la consommation, ou relancez la simulation si elle l'est déjà." } }
  }
  const tuile = (data, props = {}) => {
    render(<MemoryRouter><TuilesResultat data={data} {...props} /></MemoryRouter>)
    return screen.getByTestId('cal-resultats-tuiles').querySelector('[data-tuile="couverture"]')
  }

  it('consommation inconnue, lead connu : la tuile nomme le champ de la fiche et y mène', () => {
    const t = tuile(sansConso(), { leadId: 77 })
    const champ = t.querySelector('[data-tuile="champ-a-renseigner"]')
    expect(champ).toHaveTextContent('autoconsommation')
    expect(champ).toHaveTextContent('surplus')
    expect(champ).toHaveTextContent('facture mensuelle')
    expect(within(champ).getByRole('link', { name: 'Ouvrir la fiche du lead' })).toHaveAttribute('href', '/crm/leads/77?champ=facture_hiver')
  })

  it('consommation inconnue, sans lead : le champ est nommé, sans lien inventé', () => {
    const champ = tuile(sansConso()).querySelector('[data-tuile="champ-a-renseigner"]')
    expect(champ).toHaveTextContent('consommation du site')
    expect(within(champ).queryByRole('link')).toBeNull()
  })

  it('bloc d’autoconsommation non servi du tout : jamais « Aucune consommation connue » affirmé, la raison dit ce qui manque', () => {
    const t = tuile({ ...base(), autoconsommation: null })
    expect(t.querySelector('.cal-res-tuile-valeur').textContent).toBe('—')
    expect(t).toHaveTextContent('non servis par cette simulation')
    expect(t).not.toHaveTextContent('Aucune consommation connue')
  })

  /* Le serveur dit la raison, le champ et la cible (`consommation_a_renseigner`) : l'écran les LIT, sans déduire. */
  const servie = (exemple) => exempleContrat('calepinage', 'calepinage_resultat', exemple)

  it('raison, champ et cible SERVIS : la tuile les dit et mène à la fiche servie, jamais au lead deviné', () => {
    const attendu = servie('consommation_a_renseigner')
    const t = tuile({ ...sansConso(), consommation_a_renseigner: attendu }, { leadId: 77 })
    expect(t).toHaveTextContent(attendu.raison)
    expect(t).not.toHaveTextContent('saisissez la consommation')
    const champ = t.querySelector('[data-tuile="champ-a-renseigner"]')
    expect(champ).toHaveTextContent(attendu.champ)
    expect(within(champ).getByRole('link', { name: 'Ouvrir la fiche du lead' })).toHaveAttribute('href', `/crm/leads/${attendu.cible.lead}?champ=facture_hiver`)
  })

  it('servie sans cible : le champ sans lien ; sans champ (hors réseau) : la raison seule', () => {
    const sansLead = servie('consommation_a_renseigner_sans_lead')
    const champ = tuile({ ...sansConso(), consommation_a_renseigner: sansLead }, { leadId: 77 }).querySelector('[data-tuile="champ-a-renseigner"]')
    expect(champ).toHaveTextContent(sansLead.champ)
    expect(within(champ).queryByRole('link')).toBeNull()
    cleanup()
    const horsReseau = servie('consommation_a_renseigner_hors_reseau')
    const t = tuile({ ...sansConso(), consommation_a_renseigner: horsReseau }, { leadId: 77 })
    expect(t).toHaveTextContent(horsReseau.raison)
    expect(t.querySelector('[data-tuile="champ-a-renseigner"]')).toBeNull()
  })

  it('part servie : aucune ligne « à renseigner »', () => {
    expect(tuile(base(), { leadId: 77 }).querySelector('[data-tuile="champ-a-renseigner"]')).toBeNull()
  })
})

/* R104-12 — la simulation et le devis lié n'ont pas lu la même consommation : la phrase SERVIE (les deux valeurs et le
   champ d'où chacune vient) se lit sur chaque état de la tuile ; rien quand la clé est absente. */
describe('R104-12 — la consommation qui n’est pas celle du devis est dite', () => {
  const servie = exempleContrat('calepinage', 'calepinage_resultat', 'consommation_autre_que_le_devis')
  const base = (plus = { consommation_autre_que_le_devis: servie }) => ({
    ...structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')), ...plus })
  const note = (data, props = {}) => {
    render(<MemoryRouter><TuilesResultat data={data} {...props} /></MemoryRouter>)
    // L93 (ACAL1302) — sous l'anneau, un mot le dit et la phrase s'ouvre avec « Pourquoi ce chiffre ? » (tuile de 212 px).
    const [mot, pourquoi] = [document.querySelector('[data-tuile="devis-different"]'), screen.queryByRole('button', { name: 'Pourquoi ce chiffre ?' })]
    if (mot) {
      expect(mot).toHaveTextContent('Consommation autre que celle du devis')
      expect(document.querySelector('[data-tuile="consommation-du-devis"]')).toBeNull()
      fireEvent.click(pourquoi)
    }
    return screen.getByTestId('cal-resultats-tuiles').querySelector('[data-tuile="consommation-du-devis"]')
  }

  it.each([
    ['part servie', base(), {}],
    ['part d’une autre taille', base(), { phraseCouverture: 'Part calculée pour une autre taille.' }],
    ['part non servie', { ...base(), autoconsommation: { taux_couverture: null } }, {}],
  ])('%s : la phrase servie est lisible, mot pour mot', (_etat, data, props) => {
    expect(note(data, props).textContent).toBe(servie.phrase)
  })

  it('même consommation (clé absente) : aucune phrase', () => {
    expect(note(base({}))).toBeNull()
  })
})

/* R104-11 — le devis lié vend une batterie que la simulation ne compte pas : la phrase et le geste SERVIS
   (`batterie_du_devis_non_simulee`) se lisent sur CHAQUE état de la tuile, pas seulement à côté de l'anneau (à une autre
   taille que la conception, ou sans part servie, ils étaient perdus en silence). */
describe('R104-11 — la batterie du devis non simulée est dite sur chaque état de la tuile', () => {
  const servie = exempleContrat('calepinage', 'calepinage_resultat', 'batterie_du_devis_non_simulee')
  const base = () => ({ ...JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))), batterie_du_devis_non_simulee: servie })
  const tuile = (data, props = {}) => {
    render(<MemoryRouter><TuilesResultat data={data} {...props} /></MemoryRouter>)
    return screen.getByTestId('cal-resultats-tuiles').querySelector('[data-tuile="couverture"]')
  }

  it('part d’une autre taille (phrase des deux tailles) : la phrase et le geste servis restent', () => {
    const t = tuile(base(), { phraseCouverture: 'Part de la consommation : calculée pour 8,64 kWc — votre pose en compte 5,50 kWc.' })
    expect(t.querySelector('[data-tuile="batterie-du-devis"]')).toHaveTextContent(`${servie.phrase} ${servie.geste}`)
  })

  it('part non servie (« — ») : la phrase et le geste servis restent', () => {
    const d = base()
    d.autoconsommation = { ...d.autoconsommation, taux_couverture: null, motif_absence: 'Aucune courbe de consommation horaire pour ce calepinage.' }
    const t = tuile(d)
    expect(t.querySelector('.cal-res-tuile-valeur').textContent).toBe('—')
    expect(t.querySelector('[data-tuile="batterie-du-devis"]')).toHaveTextContent(servie.phrase)
  })

  it('`batterie_du_devis` servie (devis du lead, sans consommation) : dite sans l’ancienne clé, et seule quand les deux le sont', () => {
    const neuve = exempleContrat('calepinage', 'calepinage_resultat', 'batterie_du_devis_option')
    const d = { ...base(), batterie_du_devis: neuve }
    d.autoconsommation = { ...d.autoconsommation, taux_couverture: null }
    expect(tuile(d).querySelector('[data-tuile="batterie-du-devis"]').textContent).toBe(`${neuve.phrase} ${neuve.geste}`)
    cleanup()
    delete d.batterie_du_devis_non_simulee
    expect(tuile(d).querySelector('[data-tuile="batterie-du-devis"]').textContent).toBe(`${neuve.phrase} ${neuve.geste}`)
  })
})

/* R104-4 — facture saisie mais non convertie : le lien ouvre la fiche sur le champ NOMMÉ (le kWh mensuel déclaré). */
describe('Part de la consommation — la cible vise le champ nommé (R104-4)', () => {
  it('le lien de la tuile ouvre la fiche sur conso_mensuelle_kwh', () => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    d.autoconsommation = { ...d.autoconsommation, taux_couverture: null }
    d.consommation_a_renseigner = exempleContrat('calepinage', 'calepinage_resultat', 'consommation_a_renseigner_fiche_non_lue')
    render(<MemoryRouter><TuilesResultat data={d} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Ouvrir la fiche du lead' }))
      .toHaveAttribute('href', '/crm/leads/1742?champ=conso_mensuelle_kwh')
  })
})

/* R104-6 — une seule raison pour la part absente : « Mois par mois » dit celle de la tuile. */
describe('Part de la consommation — une seule raison en Guidé (R104-6)', () => {
  it('« Mois par mois » redit la raison servie, pas le motif rangé', () => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    d.autoconsommation = { taux_couverture: null, par_mois: null, motif_absence: 'saisissez la consommation' }
    d.production.mensuel = [{ mois: 6, p50_kwh: 1200 }]
    d.consommation_a_renseigner = exempleContrat('calepinage', 'calepinage_resultat', 'consommation_a_renseigner')
    render(<MemoryRouter><TuilesResultat data={d} /><MoisParMois data={d} calepinageId={1} /></MemoryRouter>)
    const { raison } = d.consommation_a_renseigner
    expect(document.querySelector('[data-tuile="couverture"]')).toHaveTextContent(raison)
    expect(screen.getByTestId('cal-res-mois-sans-conso').textContent).toBe(`Consommation non tracée : ${raison}`)
  })
})

/* R104-11 — période météo partielle (aucun P50 annuel) : ni tuiles ni « incomplet », mais la batterie du devis et la
   consommation à renseigner restent dites. */
describe('Étape Résultats — période météo partielle : batterie et consommation dites (R104-11)', () => {
  beforeEach(() => {
    oublierLecturesServies()
    declarerSource(1, `r104-11-periode-${Math.random()}`)
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
  })

  it('la phrase de la batterie, la raison, le champ et le lien de la fiche sont à l’écran', async () => {
    const d = JSON.parse(JSON.stringify(exempleContrat('calepinage', 'calepinage_resultat', 'exemple')))
    const batterie = exempleContrat('calepinage', 'calepinage_resultat', 'batterie_du_devis')
    const conso = exempleContrat('calepinage', 'calepinage_resultat', 'consommation_a_renseigner')
    Object.assign(d, {
      simule: true, simulation_perimee: false, conception: null, batterie_du_devis: batterie, consommation_a_renseigner: conso,
      periode_meteo: { mois: [1, 2], manquants: [3], perimee: false, message: 'Le fichier météo ne couvre que 2 mois.' },
    })
    d.autoconsommation = { ...d.autoconsommation, taux_couverture: null }
    Object.assign(d.production.total, { p50_kwh: null, complete: false })
    const lecture = (data) => ({ data })
    calepinageApi.calepinages.resultat.mockResolvedValue(lecture(d))
    render(<MemoryRouter><EtapeResultats calepinageId={1} /></MemoryRouter>)
    await screen.findByTestId('cal-periode-meteo-resultat', {}, { timeout: 8000 })
    expect(document.querySelector('[data-zone="batterie-du-devis"]').textContent).toBe(`${batterie.phrase} ${batterie.geste}`)
    const bloc = document.querySelector('[data-zone="consommation-a-renseigner"]')
    expect(bloc).toHaveTextContent(conso.raison)
    expect(bloc).toHaveTextContent(conso.champ)
    expect(within(bloc).getByRole('link', { name: 'Ouvrir la fiche du lead' }))
      .toHaveAttribute('href', '/crm/leads/1742?champ=facture_hiver')
    expect(screen.queryByTestId('cal-resultats-tuiles')).toBeNull()
  })
})
