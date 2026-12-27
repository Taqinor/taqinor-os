// Lot 25 (D6, R86 1944_c_apres_pose) — l'en-tête dit « 1 onduleur 5 kW » (résultat servi) ; la carte de l'étape Électrique ne dit
// plus « Onduleur à désigner » sans rien d'autre : elle dit que le calcul compte cet onduleur et qu'aucun modèle n'est désigné.
import { MESSAGE_DELAI_DEPASSE } from '../../../lib/apiError'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: {} } }))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastSuccess: vi.fn() }))

import { sousTitrePose } from '../atelier/coque/projet'
import EtapeElectrique, { AvisSectionMasquee, CarteOnduleur } from './EtapeElectrique'
import { ContexteCoque } from '../atelier/coque/contexteCoque'
import { PARAM_CHAMP, useOuvrirChamp } from '../atelier/ouvrirChamp'
import { publierLecturePret } from '../commun/lecturePretAEnvoyer'
import CarteBatterie from './CarteBatterie'
import VerdictElectrique from './VerdictElectrique'
import { ligneCalculSansModele } from './entreeElectrique'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { serveurEntree } from '../../../test/fixtures/serveurEntreeElectrique'
import calepinageApi from '../../../api/calepinageApi'
import { PAS_RETROUVE, RETROUVE, SANS_REPONSE } from './ecritureElectrique'
import { toastSuccess } from '../../../lib/toast'

// Les sections sont chargées à la demande depuis UN module : sous vitest, sa première transformation se paie ici, une fois.
await import('../atelier/panneauxAtelier')

const RESULTAT = {
  pose: { total_modules: 12, kwc: 6.96 },
  electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] },
}

describe('CarteOnduleur sans modèle désigné', () => {
  it('nomme l’onduleur que l’en-tête compte, avec les mêmes chiffres', () => {
    expect(sousTitrePose(RESULTAT)).toMatch(/1 onduleur 5 kW/)
    render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] } }} configs={{ configurations: [] }}
      resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    expect(screen.getByText('Onduleur à désigner')).toBeTruthy()
    expect(screen.getByText(/Le calcul compte 1 onduleur 5 kW ; aucun modèle n’est encore désigné ici\./)).toBeTruthy()
  })

  it('liste relue hors délai : la liste lue reste, « pas à jour » avec l’heure de la dernière lecture et « Réessayer »', () => {
    const relire = vi.fn()
    render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [{ id: 7, libelle: 'Onduleur 5 kW', champs_manquants: [] }] } }}
      entreeEtat={{ enCours: false, erreur: MESSAGE_DELAI_DEPASSE, lueA: new Date('2026-12-24T14:32:00Z'), relire }}
      configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('plus de temps que prévu')
    expect(screen.getByRole('alert')).toHaveTextContent('Pas à jour : dernière lecture réussie à 14:32.')
    expect(screen.getByRole('option', { name: 'Onduleur 5 kW' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(relire).toHaveBeenCalled()
  })

  it('ne dit rien quand le résultat ne sert aucun onduleur', () => {
    expect(ligneCalculSansModele({ electrique: { onduleurs: [] } })).toBeNull()
    expect(ligneCalculSansModele(null)).toBeNull()
  })

  it('ne remplace pas le nom d’un modèle désigné', () => {
    render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: 'Huawei SUN2000-5KTL', produit_id: 7 } }, candidats: { onduleurs: [] } }}
      configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    // Lot 73 (C) — le nom est aussi l'option courante du sélecteur (catalogue vide) : lu ici sur le libellé de la carte.
    expect(screen.getByText('Huawei SUN2000-5KTL', { selector: '.cel-choix-nom' })).toBeTruthy()
    expect(screen.queryByText(/aucun modèle n’est encore désigné/)).toBeNull()
  })

  const rendreSansModele = (resultat) => render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] } }}
    configs={{ configurations: [] }} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)

  /* Lot 90 — l'en-tête dit « 1 onduleur 10 kW », les Résultats et le schéma le nomment : le sélecteur (transparent par-dessus le
     texte visible) disait « Onduleur à désigner » tant que l'entrée n'était pas lue, puis à côté d'un devis à une autre taille. */
  it('lot 90 — entrée pas encore lue : l’onduleur compté par le résultat est nommé, jamais « à désigner »', () => {
    const resultat = { electrique: { onduleurs: [{ nombre: 1, taille_kw: 10, reference: 'Deye 10 kW' }] } }
    render(<CarteOnduleur id={1} entree={null} entreeEtat={{ enCours: true }} configs={null} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)
    expect(document.querySelector('.cel-choix-nom').textContent).toBe('Deye 10 kW')
    expect(screen.queryByText(/à désigner|plus désigné/)).toBeNull()
  })

  it('lot 90 — devis lié à 8 panneaux, 12 posés : la phrase servie dit pourquoi, et le devis n’est pas dit « repris »', () => {
    const motif = 'onduleur du devis lié (« Onduleur 15kW ») non proposé : le devis porte 8 panneaux, la pose en compte 12'
    const devis_retenu = { reference: 'DEV-202612-0001', option: 'sans', onduleur: { produit_id: 7, designation: 'Onduleur 15kW' }, nombre_onduleurs: 1, ecarts: [] }
    const carte = (avertissements) => (
      <CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] }, devis_retenu }} configs={{ configurations: [] }}
        resultat={{ electrique: { onduleurs: [] }, avertissements }} lectureSeule={false} onApplique={() => {}} />)
    const { rerender } = render(carte(['autre message', motif]))
    expect(screen.getByText(/^Onduleur du devis lié .* non proposé : le devis porte 8 panneaux, la pose en compte 12\.$/)).toBeVisible()
    expect(screen.getByTestId('cal-elec-devis-retenu')).toHaveTextContent('Au devis DEV-202612-0001 (option sans batterie) : Onduleur 15kW · 1 onduleur.')
    rerender(carte([]))
    expect(screen.getByText('Onduleur du devis lié (« Onduleur 15kW ») non retenu par le calcul : choisissez-le ici pour le garder.')).toBeVisible()
  })

  it('modèle jamais désigné (aucune référence servie) : la phrase d’origine, sans nom de modèle', () => {
    rendreSansModele({ electrique: { onduleurs: [{ nombre: 1, taille_kw: 5, reference: '' }] } })
    expect(screen.getByText('Le calcul compte 1 onduleur 5 kW ; aucun modèle n’est encore désigné ici.')).toBeTruthy()
  })

  it('modèle employé par le calcul mais plus retrouvé : la phrase nomme la référence servie et ne dit plus « aucun modèle »', () => {
    rendreSansModele({ electrique: { onduleurs: [{ nombre: 1, taille_kw: 5, reference: 'Huawei SUN2000-5KTL' }] } })
    expect(screen.getByText('Le calcul compte 1 onduleur 5 kW (« Huawei SUN2000-5KTL ») ; ce modèle n’est plus désigné ici : choisissez-le ou recalculez.')).toBeTruthy()
    expect(screen.queryByText(/aucun modèle/)).toBeNull()
  })

  it('plusieurs onduleurs : mêmes chiffres que l’en-tête, chaque référence nommée une fois, accord au pluriel', () => {
    const resultat = { pose: { total_modules: 20, kwc: 11 }, electrique: { onduleurs: [
      { nombre: 2, taille_kw: 5, reference: 'Huawei SUN2000-5KTL' },
      { nombre: 1, taille_kw: 8, reference: 'Huawei SUN2000-8KTL' },
      { nombre: 1, taille_kw: 8, reference: 'Huawei SUN2000-8KTL' },
    ] } }
    expect(sousTitrePose(resultat)).toMatch(/2 onduleurs 5 kW \+ 1 onduleur 8 kW \+ 1 onduleur 8 kW/)
    rendreSansModele(resultat)
    expect(screen.getByText('Le calcul compte 2 onduleurs 5 kW + 1 onduleur 8 kW + 1 onduleur 8 kW (« Huawei SUN2000-5KTL », « Huawei SUN2000-8KTL ») ; ces modèles ne sont plus désignés ici : choisissez-les ou recalculez.')).toBeTruthy()
    expect(screen.queryByText(/aucun modèle/)).toBeNull()
  })
})

/* ACAL2052 — copie vers un autre lead : l'onduleur de l'original n'est pas repris. La phrase SERVIE par entree-electrique/
   (`onduleur_non_repris`, recomposée à chaque GET : elle survit au rechargement) est dite dans la carte de l'onduleur ;
   l'onduleur que prend le devis refusé à son tour (D-ACAL-228) ⇒ alerte, jamais annoncé comme bon. */
describe('Lot 61 — un couple sous réserve est « à vérifier », un couple refusé « ne convient pas »', () => {
  const raison = 'le courant de fonctionnement des panneaux (17,6 A) dépasse ce qu’une entrée de cet onduleur accepte (13,5 A)'
  const servi = (verdict) => ({
    pose: { total_modules: 8, kwc: 5.68 },
    electrique: { onduleurs: [{ nombre: 1, taille_kw: 10 }], chainage: { modules: 8 },
      verdicts: [{ code: 'voc_cold_under_vmax', libelle: 'Tension à froid', conforme: true, bloquant: true }, verdict] },
  })
  const carte = (resultat) => render(<CarteOnduleur id={1}
    entree={{ materiel: { onduleur: { designation: 'Onduleur 10 kW', produit_id: 7 } }, candidats: { onduleurs: [] } }}
    configs={{ configurations: [] }} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)

  it('réserve servie (écrêtage) : l’étape et l’en-tête disent « à vérifier » et pourquoi, jamais « proposé » ni un code', () => {
    const resultat = servi({ code: 'courant_par_entree_mppt', libelle: 'Courant par entrée', conforme: false, bloquant: false, raison })
    carte(resultat)
    const attendu = `à vérifier pour 8 panneaux : ${raison} : la production sera écrêtée`
    expect(screen.getByText((_, el) => el?.textContent?.includes(attendu) && el.children.length === 0)).toBeTruthy()
    expect(screen.queryByText(/proposé pour/)).toBeNull()
    expect(sousTitrePose(resultat)).toBe(`8 panneaux · 5,68 kWc · 1 onduleur 10 kW à vérifier`)
    expect(sousTitrePose(resultat)).not.toMatch(/courant_par_entree_mppt/)
  })

  it('refus servi : l’en-tête dit « ne convient pas » et ce qui ne va pas, comme la carte', () => {
    const resultat = servi({ code: 'courant_par_entree_mppt', libelle: 'Courant par entrée', conforme: false, bloquant: true, raison })
    carte(resultat)
    expect(screen.getByText(/ne convient pas pour 8 panneaux/)).toBeTruthy()
    expect(sousTitrePose(resultat))
      .toBe('8 panneaux · 5,68 kWc · 1 onduleur 10 kW ne convient pas : courant des panneaux face à l’entrée de l’onduleur')
  })

  it('couple conforme : rien n’est ajouté (« proposé pour », en-tête inchangé)', () => {
    const resultat = servi({ code: 'courant_par_entree_mppt', libelle: 'Courant par entrée', conforme: true, bloquant: false })
    carte(resultat)
    expect(screen.getByText(/proposé pour 8 panneaux/)).toBeTruthy()
    expect(sousTitrePose(resultat)).toBe('8 panneaux · 5,68 kWc · 1 onduleur 10 kW')
  })
})

/* Lot 69 (couple-suite) — « 1 onduleur 10 kW ne convient pas » se lisait sur un champ au sol sans que rien ne dise quoi :
   tout verdict bloquant servi faisait dire « ne convient pas ». Mocks partis de l'exemple de contrat `calepinage_resultat`
   (ses verdicts réels), un seul verdict passé en échec à la fois. */
describe('Lot 69 — « ne convient pas » nomme ce qui ne va pas, et seulement pour un verdict du couple', () => {
  const SERVI = exempleContrat('calepinage', 'calepinage_resultat')
  const avecEchec = (code, autres = {}) => ({
    ...SERVI,
    electrique: { ...SERVI.electrique, verdicts: [
      ...SERVI.electrique.verdicts.map((v) => (v.code === code ? { ...v, conforme: false, bloquant: true, ...autres } : v)),
      ...(SERVI.electrique.verdicts.some((v) => v.code === code) ? [] : [{ code, conforme: false, bloquant: true, ...autres }]),
    ] },
  })
  const enTete = (resultat) => sousTitrePose(resultat).split(' · ').slice(2).join(' · ')
  const carte = (resultat) => {
    const { container } = render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: SERVI.electrique.onduleurs[0].reference, produit_id: 7 } },
      candidats: { onduleurs: [] } }} configs={{ configurations: [] }} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)
    return container.textContent
  }

  it('tension par grand froid refusée : l’en-tête nomme la ligne de « Prêt à envoyer ? » qui la porte', () => {
    const resultat = avecEchec('voc_cold_under_vmax', { raison: 'la tension à vide des chaînes, 51,3 V, dépasse les 40,0 V admis' })
    expect(enTete(resultat)).toMatch(/ ne convient pas : tension des chaînes par grand froid$/)
    const ligne = carte(resultat)
    expect(ligne).toContain('ne convient pas pour ')
    expect(ligne).toContain('51,3 V')
  })

  it('tension par forte chaleur refusée : nommée telle, jamais un code', () => {
    const resultat = avecEchec('vmp_hot_over_mppt_min')
    expect(enTete(resultat)).toMatch(/ ne convient pas : tension des chaînes par forte chaleur$/)
    expect(sousTitrePose(resultat)).not.toMatch(/vmp_hot_over_mppt_min/)
  })

  it('verdict bloquant d’un autre objet (optimiseur) : « à régler » et sa raison servie, jamais « ne convient pas »', () => {
    const raison = 'la tension à vide du module dépasse ce que l’entrée de l’optimiseur admet'
    const resultat = avecEchec('optimiseur_v_in_max', { libelle: 'tension à vide du module sous la tension d’entrée maximale de l’optimiseur', raison })
    expect(sousTitrePose(resultat)).not.toMatch(/ne convient pas/)
    expect(enTete(resultat)).toMatch(new RegExp(`· à régler : ${raison}$`))
    const ligne = carte(resultat)
    expect(ligne).not.toMatch(/ne convient pas|proposé pour/)
    expect(ligne).toContain(`à régler : ${raison}`)
  })

  it('sans raison servie, le libellé servi est dit ; un verdict du couple passe devant', () => {
    const libelle = 'tension à vide du module sous la tension d’entrée maximale de l’optimiseur'
    expect(enTete(avecEchec('optimiseur_v_in_max', { libelle }))).toMatch(new RegExp(`· à régler : ${libelle}$`))
    const deux = avecEchec('optimiseur_v_in_max', { libelle })
    deux.electrique.verdicts = deux.electrique.verdicts.map((v) => (v.code === 'courant_par_entree_mppt' ? { ...v, conforme: false, bloquant: true } : v))
    expect(enTete(deux)).toMatch(/ ne convient pas : courant des panneaux face à l’entrée de l’onduleur$/)
  })
})

describe('ACAL2052 — l’onduleur de l’original non repris, dit à côté de l’onduleur', () => {
  const rendreAvec = (notes) => render(<CarteOnduleur id={1} entree={{ materiel: {}, candidats: { onduleurs: [] }, onduleur_non_repris: notes }}
    configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)

  it('la note servie (contrat) est rendue dans la carte ; une option nommée est préfixée ; refusé ⇒ alerte', () => {
    const [servie] = exempleContrat('calepinage', 'calepinage_entree_electrique').onduleur_non_repris
    const refusee = { option: 'avec', libelle: 'Avec batterie', refuse: true,
      note: 'Le devis prend « Onduleur hybride 5 kW », mais il ne se raccorde pas au panneau « Module 710 Wc » : raison du juge.' }
    rendreAvec([servie, refusee])
    const lues = screen.getAllByTestId('cal-elec-onduleur-non-repris')
    expect(lues.map((p) => [p.textContent, p.getAttribute('role')]))
      .toEqual([[servie.note, 'status'], [`Avec batterie : ${refusee.note}`, 'alert']])
    expect(lues.every((p) => screen.getByTestId('cal-elec-onduleur').contains(p))).toBe(true)
  })

  it('aucune note servie : rien n’est dit', () => {
    rendreAvec(exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide').onduleur_non_repris)
    expect(screen.queryByTestId('cal-elec-onduleur-non-repris')).toBeNull()
  })

  it('pose changée depuis l’entrée servie (R73-elec) : la note, jugée sur l’ancienne pose, se tait', () => {
    render(<CarteOnduleur id={1} perime configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}}
      entree={{ materiel: {}, candidats: { onduleurs: [] }, ...exempleContrat('calepinage', 'calepinage_entree_electrique') }} />)
    expect(screen.queryByTestId('cal-elec-onduleur-non-repris')).toBeNull()
  })
})

/* Rejeu 29 (d) — la raison d'un triphasé plus gros que la pose (`onduleur_raison`, servie par entree-electrique/, la même
   phrase que l'aperçu du devis) est dite dans la carte de l'onduleur, mot pour mot ; absente ou pose changée : rien. */
describe('Rejeu 29 — la raison du calibre de l’onduleur, dite dans la carte', () => {
  const rendreAvec = (entree, perime = false) => render(<CarteOnduleur id={1} perime={perime} configs={{ configurations: [] }}
    resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} entree={{ materiel: {}, candidats: { onduleurs: [] }, ...entree }} />)

  it('la raison servie (contrat) est rendue dans la carte de l’onduleur', () => {
    const servie = exempleContrat('calepinage', 'calepinage_entree_electrique')
    rendreAvec(servie)
    const raison = screen.getByTestId('cal-elec-onduleur-raison')
    expect(raison.textContent).toBe(servie.onduleur_raison)
    expect(screen.getByTestId('cal-elec-onduleur').contains(raison)).toBe(true)
  })

  it('aucune raison servie, ou pose changée depuis : rien n’est dit', () => {
    rendreAvec(exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide'))
    expect(screen.queryByTestId('cal-elec-onduleur-raison')).toBeNull()
  })

  it('pose changée depuis l’entrée servie (R73-elec) : la raison se tait', () => {
    rendreAvec(exempleContrat('calepinage', 'calepinage_entree_electrique'), true)
    expect(screen.queryByTestId('cal-elec-onduleur-raison')).toBeNull()
  })
})

/* R26-7 — un onduleur CHOISI À LA MAIN ne se dit jamais « proposé ». Le signal est celui que sert déjà entree-electrique/
   (`materiel.onduleur.provenance === 'explicite'`, forme de l'exemple de contrat, assertée côté serveur) ; s'il ne convient pas,
   la carte reprend MOT POUR MOT la phrase que « Prêt à envoyer ? » sert pour le ratio (jamais recalculée à l'écran). L'exemple
   de contrat ne porte aucun ratio refusé : le contrôle réel `ratio_dc_ac` y est repris, passé à « à régler » avec une phrase au
   format de `ratio_devis.detail_ratio` (test_elec_ratio_dc_ac.py). Cas automatique (`moteur`) : inchangé. */
describe('R26-7 — l’onduleur choisi à la main n’est jamais « proposé »', () => {
  const ENTREE = exempleContrat('calepinage', 'calepinage_entree_electrique')
  // Les deux exemples de contrat nomment des produits différents : la configuration retenue est ici celle de l'entrée, comme servi.
  const EXEMPLE = exempleContrat('calepinage', 'calepinage_configurations_onduleur')
  const CONFIGS = { ...EXEMPLE, configurations: EXEMPLE.configurations.map((c) => (
    c.role === 'retenue' ? { ...c, produit_id: ENTREE.materiel.onduleur.produit_id } : c)) }
  const RESULTAT_SERVI = exempleContrat('calepinage', 'calepinage_resultat')
  const PHRASE_REFUSEE = 'Rapport de puissance (kWc des panneaux ÷ kW de l’onduleur) : 3,41 — au-delà de la capacité publiée de l’onduleur (fiche constructeur : 10 kWc au plus)'
  const CONTROLE_RATIO = exempleContrat('calepinage', 'calepinage_pret_a_envoyer').controles.find((c) => c.code === 'ratio_dc_ac')
  const avecProvenance = (provenance) => ({ ...ENTREE, materiel: { ...ENTREE.materiel, onduleur: { ...ENTREE.materiel.onduleur, provenance } } })
  const rendre = (provenance, id) => {
    render(<CarteOnduleur id={id} entree={avecProvenance(provenance)} configs={CONFIGS} resultat={RESULTAT_SERVI}
      lectureSeule={false} onApplique={() => {}} />)
    return screen.getByTestId('cal-elec-onduleur').querySelector('.cel-choix-ligne').textContent
  }

  it('choisi à la main et qui convient : « choisi à la main », jamais « proposé »', () => {
    const ligne = rendre('explicite', 9101)
    expect(ligne).toContain('choisi à la main')
    expect(ligne).not.toMatch(/proposé/)
  })

  it('choisi à la main et refusé par le ratio : « choisi à la main » puis la phrase du bandeau, mot pour mot', () => {
    publierLecturePret(9102, 'electrique', [{ ...CONTROLE_RATIO, etat: 'a_regler', valeur_texte: PHRASE_REFUSEE,
      seuil_source: 'capacité publiée de l’onduleur', geste: 'Revoir le choix de l’onduleur' }])
    const ligne = rendre('explicite', 9102)
    expect(ligne).toContain('choisi à la main')
    expect(ligne).toContain(`ne convient pas pour 12 panneaux : ${PHRASE_REFUSEE} — comparez avec un autre onduleur`)
    expect(ligne).not.toMatch(/proposé/)
  })

  it('choisi par le moteur (cas automatique) : inchangé, « proposé pour N panneaux », même avec un ratio refusé au bandeau', () => {
    publierLecturePret(9103, 'electrique', [{ ...CONTROLE_RATIO, etat: 'a_regler', valeur_texte: PHRASE_REFUSEE,
      seuil_source: 'capacité publiée de l’onduleur' }])
    const ligne = rendre('moteur', 9103)
    expect(ligne).toContain('proposé pour 12 panneaux')
    expect(ligne).not.toContain('choisi à la main')
    expect(ligne).not.toContain(PHRASE_REFUSEE)
  })
})

/* Lot 51 (point 2) — à 820 px le nom de l'onduleur était COUPÉ (256 px de texte pour 248 px de place, sans bulle). La feuille de
   l'étape est chargée dans le DOM de test et lue par getComputedStyle : jsdom ne mesure aucune largeur, ce test prouve que la
   règle qui s'applique au nom autorise le retour à la ligne (pas de points de suspension, pas de ligne unique, pas de masquage),
   pas que le nom tient à l'écran — le rendu à 820 px reste à voir sur l'appareil. */
describe('nom du matériel de la carte : lisible en entier', () => {
  let style
  beforeEach(() => {
    style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/53-etape-electrique.css`, 'utf8')
    document.head.appendChild(style)
  })
  afterEach(() => style.remove())

  const NOM_LONG = 'Huawei SUN2000-10KTL-M1 onduleur triphasé hybride 10 kW'

  it.each([
    ['onduleur', () => render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: NOM_LONG, produit_id: 7 } }, candidats: { onduleurs: [] } }}
      configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)],
    ['batterie', () => render(<CarteBatterie id={1} lectureSeule={false} onApplique={() => {}}
      entree={{ materiel: { onduleur: { hybride: true } }, entree: { batterie: { produit: 3, packs: 1 } }, candidats: { batteries: [{ id: 3, libelle: NOM_LONG }] } }} />)],
  ])('%s : le nom passe à la ligne, il n’est ni coupé ni masqué', (_role, rendre) => {
    rendre()
    const nom = document.querySelector('.cel-choix-nom')
    expect(nom.textContent).toBe(NOM_LONG)
    const c = getComputedStyle(nom)
    expect(c.whiteSpace).toBe('normal')
    expect(c.textOverflow).not.toBe('ellipsis')
    expect(c.overflow).not.toBe('hidden')
    expect(c.overflowWrap).toBe('anywhere')
    // Le bloc rétrécit dans la rangée (le chevron garde sa place) : `min-width: 0` sur le nom et sur son conteneur.
    expect(getComputedStyle(nom).minWidth).toBe('0px')
    expect(getComputedStyle(nom.parentElement).minWidth).toBe('0px')
  })
})

/* Rejeu 31 (1, 3) — la provenance servie (`onduleur_provenance`, contrat) : l'onduleur repris de l'original est dit
   « repris de l’original » comme au devis, jamais « choisi à la main » ; l'original écarté et rien de désigné, la carte
   nomme l'onduleur que le devis prend, avec son mot servi — sans rien enregistrer (lecture seule). */
describe('Rejeu 31 — d’où vient l’onduleur de la carte, dit comme le devis le dit', () => {
  const RESULTAT_12 = { ...RESULTAT, electrique: { ...RESULTAT.electrique, chainage: { modules: 12 } } }
  const rendreEtat = (etat, perime = false) => render(<CarteOnduleur id={1} perime={perime} configs={{ configurations: [] }}
    resultat={RESULTAT_12} lectureSeule={false} onApplique={() => {}}
    entree={{ candidats: { onduleurs: [] }, ...exempleContrat('calepinage', 'calepinage_entree_electrique', etat) }} />)

  it('onduleur repris qui convient : le mot servi remplace « choisi à la main »', () => {
    const servi = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_onduleur_repris')
    rendreEtat('exemple_onduleur_repris')
    expect(screen.getByText(servi.onduleur_provenance.designation, { selector: '.cel-choix-nom' })).toBeTruthy()
    expect(screen.getByText(`${servi.onduleur_provenance.mot} pour 12 panneaux`)).toBeTruthy()
    expect(screen.queryByText(/choisi à la main/)).toBeNull()
  })

  it('original écarté, rien de désigné : l’onduleur que le devis prend et son mot, sans aucune écriture', () => {
    const servi = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_onduleur_catalogue')
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn(() => Promise.resolve({}))
    rendreEtat('exemple_onduleur_catalogue')
    expect(screen.getByText(servi.onduleur_provenance.designation)).toBeTruthy()
    expect(screen.getByText('choisi au catalogue pour le devis, à confirmer')).toBeTruthy()
    expect(screen.queryByText('Onduleur à désigner')).toBeNull()
    expect(screen.getByTestId('cal-elec-onduleur').querySelector('select').value).toBe('')
    expect(calepinageApi.calepinages.enregistrerEntreeElectrique).not.toHaveBeenCalled()
  })

  it('pose changée depuis l’entrée servie : la provenance se tait', () => {
    rendreEtat('exemple_onduleur_catalogue', true)
    expect(screen.getByText('Onduleur à désigner')).toBeTruthy()
  })
})

/* Rejeu 33 — UN onduleur par calepinage : celui que le devis prendra. Le serveur sert le même modèle à la carte
   (entree-electrique/), au calcul (resultat/, lu par l'en-tête Guidé ET Expert : `sousTitrePose` de la coque) et à
   « Le devis portera » (apercu-devis/) ; l'écran lit chacun tel quel, sans réécrire un nom ni une taille. */
describe('Rejeu 33 — la carte, l’en-tête et « Le devis portera » nomment le même onduleur', () => {
  const nom = 'Onduleur réseau 10 kW Triphasé'
  const resultat = { pose: { total_modules: 8, kwc: 5.68 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 10, reference: nom }],
    chainage: { modules: 8 }, verdicts: [{ code: 'voc_cold_under_vmax', libelle: 'Tension à froid', conforme: true, bloquant: true }] } }

  it('mêmes nom et taille partout, jamais l’ancien monophasé', async () => {
    const { default: ApercuMaterielDevis } = await import('../commun/ApercuMaterielDevis')
    calepinageApi.calepinages.apercuDevis = vi.fn(() => Promise.resolve({ data: { source: 'composition', ecarts: [], refus: null,
      options: [{ option: null, libelle: '', module: 'Module 580 Wc', onduleur: nom }] } }))
    render(<CarteOnduleur id={1} entree={{ materiel: { onduleur: { designation: nom, produit_id: 7 } }, candidats: { onduleurs: [] } }}
      configs={{ configurations: [] }} resultat={resultat} lectureSeule={false} onApplique={() => {}} />)
    render(<ApercuMaterielDevis calepinageId={7} />)
    const carte = screen.getByTestId('cal-elec-onduleur')
    expect(carte.textContent).toContain(nom)
    expect(sousTitrePose(resultat)).toBe('8 panneaux · 5,68 kWc · 1 onduleur 10 kW')
    expect(await screen.findByText(`Module 580 Wc · ${nom}`)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/5 ?kW Monophasé/)
  })
})

describe('Lien d\u2019un refus vers une section masquée (pose changée depuis le raccordement)', () => {
  it('dit la vraie première étape puis le geste demandé, et le bouton refait le raccordement', () => {
    const onRefaire = vi.fn()
    render(<AvisSectionMasquee champ="acal154-champ-justification_continuite" onRefaire={onRefaire} />)
    expect(screen.getByText('La pose a changé depuis le raccordement : refaites le raccordement, puis cochez la justification de la continuité de la terre (« Mise à la terre »).')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pose et refaire le raccordement' }))
    expect(onRefaire).toHaveBeenCalledTimes(1)
  })

  it('en lecture seule le geste est grisé', () => {
    render(<AvisSectionMasquee champ="acal154-champ-justification_continuite" onRefaire={() => {}} lectureSeule />)
    expect(screen.getByRole('button', { name: /refaire le raccordement/ }).disabled).toBe(true)
  })
})

/* Le câblage dans l'ÉTAPE : arrivée par `?champ=` sur une section masquée → l'avis → le geste relance le calcul → la case est
   rendue et prend le focus (le Rail fait `useOuvrirChamp(?champ=)` : le harnais en fait autant). */
describe('Étape Électrique — « Régler » vers une section masquée par une pose changée', () => {
  const CHAMP = 'acal154-champ-justification_continuite'
  const servi = (modules) => {
    const r = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    r.electrique.chainage.modules = modules
    return r
  }
  function Rail({ builderApi, enregistrerAvant }) {
    const [parametres] = useSearchParams()
    useOuvrirChamp(parametres.get(PARAM_CHAMP), parametres.get('onglet'))
    return <EtapeElectrique calepinageId={7} builderApi={builderApi} ouvert="decisions-electriques" enregistrerAvant={enregistrerAvant}
      action={{ libelle: 'Voir les résultats', onClick: () => {} }} />
  }

  it('l’avis est rendu, son geste enregistre la pose et relit le raccordement, puis la case de la terre est rendue et focalisée', async () => {
    const api = calepinageApi.calepinages
    api.resultat = vi.fn().mockResolvedValue({ data: servi(15) })
    api.entreeElectrique = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_entree_electrique')) })
    api.configurationsOnduleur = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_configurations_onduleur')) })
    api.pretAEnvoyer = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_pret_a_envoyer')) })
    api.explications = vi.fn().mockResolvedValue({ data: { entrees: [] } })
    api.evaluerElectrique = vi.fn().mockResolvedValue({ data: { modules_sous_seuil: [] } })
    const builderApi = { serializeLayout: () => ({ zones: [{ geometry: { count: 9, kwc: 6.3 } }], poseSurfaces: [] }), setAffectationChaines: vi.fn() }
    const enregistrerAvant = vi.fn().mockResolvedValue(true)
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
    render(
      <MemoryRouter initialEntries={[`/calepinage/7?onglet=decisions-electriques&champ=${CHAMP}`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<ContexteCoque.Provider value={coque}><Rail builderApi={builderApi} enregistrerAvant={enregistrerAvant} /></ContexteCoque.Provider>} />
        </Routes>
      </MemoryRouter>,
    )
    const avis = await screen.findByTestId('cal-elec-section-masquee')
    expect(avis.textContent).toContain('La pose a changé depuis le raccordement : refaites le raccordement, puis cochez la justification de la continuité de la terre')
    expect(document.getElementById(CHAMP)).toBeNull()
    const lectures = api.resultat.mock.calls.length
    api.resultat.mockResolvedValue({ data: servi(9) })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la pose et refaire le raccordement' }))
    await waitFor(() => expect(enregistrerAvant).toHaveBeenCalledWith({ silencieux: true, sansDevis: true }))
    await waitFor(() => expect(api.resultat.mock.calls.length).toBeGreaterThan(lectures))
    // La section est un chargement paresseux : tant qu'elle n'est pas arrivée, l'avis reste masqué sous le Suspense.
    await waitFor(() => expect(screen.queryByTestId('cal-elec-section-masquee')).toBeNull(), { timeout: 20000 })
    const case_ = await screen.findByLabelText(/justification/i, {}, { timeout: 20000 })
    expect(case_.id).toBe(CHAMP)
    await waitFor(() => expect(document.activeElement).toBe(case_))
  }, 60000)
})

describe('CarteOnduleur : le catalogue des onduleurs n’est jamais une liste vide muette (F4)', () => {
  const rendre = (entree, etat, configurations = [], retenue = null) => render(<CarteOnduleur id={1} entree={entree} entreeEtat={etat}
    configs={{ retenue, configurations }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)

  it('pendant la lecture : un état d’attente dans le sélecteur, pas « — à désigner — » seul', () => {
    rendre(null, { enCours: true, erreur: null, relire: () => {} })
    const choix = document.getElementById('cel-onduleur-choix')
    expect(choix.disabled).toBe(true)
    expect(choix.textContent).toContain('Chargement des onduleurs')
  })

  it('lecture en échec : le message et « Réessayer » qui relance la lecture', () => {
    const relire = vi.fn()
    rendre(null, { enCours: false, erreur: 'Chargement impossible.', relire })
    expect(screen.getByRole('alert').textContent).toContain('liste des onduleurs')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(relire).toHaveBeenCalledTimes(1)
  })

  it('lue et vide : le sélecteur dit que le catalogue n’a aucun onduleur', () => {
    rendre({ materiel: {}, candidats: { onduleurs: [] } }, { enCours: false, erreur: null, relire: () => {} })
    expect(document.getElementById('cel-onduleur-choix').textContent).toContain('Aucun onduleur au catalogue')
  })

  // Lot 73 (C) — un onduleur déjà désigné reste la valeur du sélecteur quand la liste est en attente ou en échec.
  const DESIGNE = { produit_id: 7, designation: 'Onduleur désigné 5 kW', provenance: 'explicite' }
  const RETENUE = [{ role: 'retenue', produit_id: 7, libelle: 'Onduleur désigné 5 kW' }]
  const attendreLeDesigne = () => {
    const choix = document.getElementById('cel-onduleur-choix')
    expect(choix.value).toBe('7')
    expect(choix.textContent).toContain('Onduleur désigné 5 kW')
    expect(choix.textContent).not.toContain('— à désigner —')
  }

  it('relecture en échec, entrée lue avant gardée : l’onduleur désigné reste affiché, l’échec dit à côté', () => {
    const relire = vi.fn()
    rendre({ materiel: { onduleur: DESIGNE }, candidats: { onduleurs: [] } }, { enCours: false, erreur: 'Échec.', relire })
    attendreLeDesigne()
    expect(screen.getByRole('alert').textContent).toContain('liste des onduleurs')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(relire).toHaveBeenCalledTimes(1)
  })

  // Lot 69 (onduleur-sol) — la provenance de l'onduleur retenu est celle que configurations/ sert (forme de l'exemple de contrat).
  const retenueServie = (provenance) => ({ ...exempleContrat('calepinage', 'calepinage_configurations_onduleur').retenue,
    produit_id: 7, libelle: 'Onduleur désigné 5 kW', provenance })

  it('première lecture en échec : l’onduleur retenu servi reste la valeur, pas « — à désigner — »', () => {
    rendre(null, { enCours: false, erreur: 'Échec.', relire: () => {} }, RETENUE, retenueServie('explicite'))
    attendreLeDesigne()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('pendant la lecture : l’onduleur retenu servi reste la valeur', () => {
    rendre(null, { enCours: true, erreur: null, relire: () => {} }, RETENUE, retenueServie('explicite'))
    attendreLeDesigne()
  })

  it('onduleur proposé par le calcul (provenance « moteur ») : jamais la valeur, nommé à côté', () => {
    expect(exempleContrat('calepinage', 'calepinage_configurations_onduleur', 'exemple_indetermine').retenue.provenance).toBe('moteur')
    for (const etat of [{ enCours: true, erreur: null, relire: () => {} }, { enCours: false, erreur: 'Échec.', relire: () => {} }]) {
      const { unmount } = rendre(null, etat, RETENUE, retenueServie('moteur'))
      const choix = document.getElementById('cel-onduleur-choix')
      expect(choix.value).toBe('')
      expect(choix.textContent).not.toContain('Onduleur désigné 5 kW')
      expect(choix.textContent).toContain(etat.enCours ? 'Chargement des onduleurs' : '— à désigner —')
      // Lot 90 — rien n'est lu : la carte dit l'attente ou l'échec, jamais « à désigner » d'un onduleur qu'elle n'a pas lu.
      expect(document.querySelector('.cel-choix-nom').textContent).toBe(etat.enCours ? 'Lecture de l’onduleur en cours…' : 'Onduleur non lu')
      expect(screen.getByTestId('cal-elec-onduleur-propose').textContent).toBe('proposé par le calcul : Onduleur désigné 5 kW')
      unmount()
    }
  })
})

describe('CarteOnduleur : l\u2019enregistrement d\u2019un onduleur est annoncé, son refus dit sous le sélecteur', () => {
  const CANDIDATS = [{ id: 7, libelle: 'Huawei SUN2000-5KTL', marque: 'Huawei' }, { id: 8, libelle: 'Deye 5K', marque: 'Deye' }]
  const ENTREE = { materiel: {}, candidats: { onduleurs: CANDIDATS } }
  const CONFIGS = { configurations: [{ role: 'retenue', produit_id: 7, libelle: 'A' }, { role: 'alternative', produit_id: 8, libelle: 'Deye 5K' }] }
  const rendre = (entree = ENTREE, onApplique = vi.fn()) => render(<CarteOnduleur id={1} entree={entree} configs={CONFIGS}
    resultat={RESULTAT} lectureSeule={false} onApplique={onApplique} />)

  beforeEach(() => { toastSuccess.mockClear() })

  it('sélecteur : succès ⇒ « Onduleur enregistré », modèle affiché, entrée relue', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn().mockResolvedValue({ data: {} })
    const onApplique = vi.fn()
    rendre(ENTREE, onApplique)
    fireEvent.change(document.getElementById('cel-onduleur-choix'), { target: { value: '8' } })
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Onduleur enregistré'))
    expect(onApplique).toHaveBeenCalledTimes(1)
    expect(document.getElementById('cel-onduleur-choix').value).toBe('8')
    expect(screen.getByText('Deye 5K', { selector: '.cel-choix-nom' })).toBeTruthy()
  })

  it('lot 90 (B40) — après un choix : le jugement de l’ancien onduleur n’est jamais à côté du nouveau nom, ni avant ni après la relecture', async () => {
    let repondre
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn(() => new Promise((ok) => { repondre = ok }))
    const entreeDe = (c) => ({ materiel: { onduleur: { produit_id: c.id, designation: c.libelle, provenance: 'explicite' } }, candidats: { onduleurs: CANDIDATS } })
    const configsDe = (c, verdict, motif) => ({ configurations: [{ role: 'retenue', produit_id: c.id, libelle: c.libelle, verdict, bloquants: motif ? [motif] : [] }] })
    const [ancien, nouveau] = CANDIDATS
    const refusee = configsDe(ancien, 'bloquant', 'tension trop haute par grand froid')
    const carte = (entree, configs, enRelecture) => (
      <CarteOnduleur id={1} entree={entree} configs={configs} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} enRelecture={enRelecture} />)
    const lu = () => [document.querySelector('.cel-choix-nom').textContent, document.querySelector('.cel-choix-ligne')?.textContent ?? '']
    const avant = entreeDe(ancien)
    const { rerender } = render(carte(avant, refusee, false))
    expect(lu()).toEqual([ancien.libelle, expect.stringContaining('ne convient pas : tension trop haute par grand froid')])
    fireEvent.change(document.getElementById('cel-onduleur-choix'), { target: { value: String(nouveau.id) } })
    const enCours = [nouveau.libelle, 'vérification de cet onduleur en cours…']
    await waitFor(() => expect(repondre).toBeTruthy())
    expect(lu()).toEqual(enCours) // B68 — l'écriture n'a pas encore répondu : jamais l'ancien nom
    await act(async () => { repondre({ data: {} }) })
    expect(lu()).toEqual(enCours)
    rerender(carte(entreeDe(nouveau), refusee, true)) // l'entrée est relue la première, le jugement est encore l'ancien
    expect(lu()).toEqual(enCours)
    rerender(carte(entreeDe(nouveau), refusee, false)) // le calcul porte vraiment sur un autre onduleur : il est nommé
    expect(lu()).toEqual([nouveau.libelle, `le calcul porte sur « ${ancien.libelle} », pas sur cet onduleur : recalculez`])
    rerender(carte(entreeDe(nouveau), configsDe(nouveau, 'conforme'), false))
    expect(lu()).toEqual([nouveau.libelle, 'choisi à la main'])
  })

  it('sélecteur : refus ⇒ erreur sous le sélecteur, aucune annonce, choix affiché = valeur enregistrée', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn().mockRejectedValue({ response: { data: { onduleur_produit: ['Fiche incomplète.'] } } })
    rendre({ materiel: { onduleur: { produit_id: 7, designation: 'Huawei SUN2000-5KTL' } }, candidats: { onduleurs: CANDIDATS } })
    fireEvent.change(document.getElementById('cel-onduleur-choix'), { target: { value: '8' } })
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(document.getElementById('cel-onduleur-choix').value).toBe('7')
  })

  it('« Appliquer » de la comparaison : même annonce, même relecture', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn().mockResolvedValue({ data: {} })
    calepinageApi.calepinages.configurationsOnduleur = vi.fn().mockResolvedValue({ data: CONFIGS })
    const onApplique = vi.fn()
    rendre(ENTREE, onApplique)
    fireEvent.click(screen.getByRole('button', { name: /Comparer avec 1 autre onduleur/ }))
    fireEvent.click(await screen.findByTestId('acal617-appliquer-8'))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Onduleur enregistré'))
    expect(onApplique).toHaveBeenCalledTimes(1)
  })

  it('« Appliquer » refusé : l\u2019erreur est sous le sélecteur, pas d\u2019annonce', async () => {
    calepinageApi.calepinages.enregistrerEntreeElectrique = vi.fn().mockRejectedValue({ response: { data: { onduleur_produit: ['Refusé par le serveur.'] } } })
    calepinageApi.calepinages.configurationsOnduleur = vi.fn().mockResolvedValue({ data: CONFIGS })
    rendre()
    fireEvent.click(screen.getByRole('button', { name: /Comparer avec 1 autre onduleur/ }))
    fireEvent.click(await screen.findByTestId('acal617-appliquer-8'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Refusé'))
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(screen.queryByTestId('acal617-erreur')).toBeNull()
  })

  it('désigné mais catalogue pas encore lu : le sélecteur montre le modèle, jamais « — à désigner — »', () => {
    rendre({ materiel: { onduleur: { produit_id: 9, designation: 'Growatt 6K' } }, candidats: { onduleurs: [] } })
    const choix = document.getElementById('cel-onduleur-choix')
    expect(choix.value).toBe('9')
    expect(choix.textContent).toContain('Growatt 6K')
    expect(choix.textContent).not.toContain('à désigner')
  })
})

/* P102-03 — la chute de tension servie se lit avec sa longueur ; la longueur saisie qui ne compte pas encore est dite. */
describe('Étape Électrique — la chute de tension et sa longueur', () => {
  const rendreEtape = (resultat) => {
    const api = calepinageApi.calepinages
    api.resultat = vi.fn().mockResolvedValue({ data: resultat })
    api.entreeElectrique = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_entree_electrique')) })
    api.configurationsOnduleur = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_configurations_onduleur')) })
    api.pretAEnvoyer = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_pret_a_envoyer')) })
    api.explications = vi.fn().mockResolvedValue({ data: { entrees: [] } })
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const coque = { noeuds: { surCarte, panneau: null, pied: null }, prendrePied: () => () => {} }
    return render(
      <MemoryRouter initialEntries={['/calepinage/7?onglet=verdict-electrique']}>
        <Routes>
          <Route path="/calepinage/:id" element={<ContexteCoque.Provider value={coque}><EtapeElectrique calepinageId={7} builderApi={null}
            ouvert="verdict-electrique" action={{ libelle: 'Voir les résultats', onClick: () => {} }} /></ContexteCoque.Provider>} />
        </Routes>
      </MemoryRouter>,
    )
  }
  const servi = () => ({ ...structuredClone(exempleContrat('calepinage', 'calepinage_resultat')),
    ...structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'longueurs_saisies_non_comptees')) })

  it('P102-03 — l’étape affiche la chute avec sa longueur et la longueur saisie qui ne compte pas encore ; masquée en recalcul', async () => {
    const r = servi()
    const { unmount } = rendreEtape(r)
    const carte = await screen.findByTestId('p102-chutes-tension')
    expect(carte).toHaveTextContent('1,62 % sur 28 m, câble 6 mm² — au-dessus de la cible de 1,5 %')
    expect(carte).toHaveTextContent('longueur saisie : 80,0 m ; longueur utilisée : aucune')
    unmount()
    rendreEtape({ ...r, conception: { ...(r.conception ?? {}), en_recalcul: true } })
    await screen.findByTestId('cal-elec-en-recalcul')
    expect(screen.queryByTestId('p102-chutes-tension')).toBeNull()
  })
})

describe('B73-D4 — carte de la batterie, devis à deux modèles', () => {
  it('ancienne entrée sans packs : la carte compte les unités du modèle désigné, pas celles du parc', () => {
    render(<CarteBatterie id={1} lectureSeule={false} onApplique={() => {}} entree={{
      materiel: { onduleur: { hybride: true } },
      entree: { batterie: { produit: 905 } },
      candidats: { batteries: [], batterie_du_devis: { produit_id: 904, designation: '2 × A + 3 × B', packs: 5,
        lignes: [{ produit_id: 904, packs: 2 }, { produit_id: 905, packs: 3 }] } },
    }} />)
    expect(screen.getByTestId('cal-elec-batterie-packs').textContent).toBe('3 batteries')
  })
})

/* P102-04 (reste) — la carte Onduleur redit l'écart avec le devis : la phrase d'`apercu-devis/` (`ecarts`, champ
   `onduleur_produit`), la même que « Le devis portera » à l'étape Documents, jamais recomposée. */
describe('P102-04 — la carte Onduleur redit l’écart avec le devis', () => {
  const ECART = exempleContrat('calepinage', 'calepinage_apercu_devis').ecarts[0]
  const ENTREE = { materiel: { onduleur: { designation: 'Onduleur hybride 6 kW', produit_id: 7 } }, candidats: { onduleurs: [] } }
  const carte = (props = {}) => (
    <CarteOnduleur id={1} entree={ENTREE} configs={{ configurations: [] }} resultat={null} lectureSeule={false} onApplique={() => {}} {...props} />)
  beforeEach(() => {
    calepinageApi.calepinages.apercuDevis = vi.fn(() => Promise.resolve({ data: { options: [], refus: null, ecarts: [
      { champ: 'module_produit', message: 'Le module désigné n’est pas celui du devis.' }, ECART] } }))
  })
  afterEach(() => { delete calepinageApi.calepinages.apercuDevis })

  it('la phrase servie de l’onduleur, et elle seule ; muette quand la pose a changé', async () => {
    const { rerender } = render(carte())
    expect(await screen.findByText(`Écart avec le devis — ${ECART.message}`)).toBeInTheDocument()
    expect(screen.getByTestId('cal-elec-onduleur')).not.toHaveTextContent('Le module désigné')
    rerender(carte({ perime: true }))
    expect(screen.queryByText(/Écart avec le devis/)).toBeNull()
  })

  it('devis lié (`devis_retenu`) ou onduleur de l’original écarté : l’écart déjà servi par l’entrée, jamais deux fois', async () => {
    const lie = exempleContrat('calepinage', 'calepinage_entree_electrique').devis_retenu
    const { unmount } = render(carte({ entree: { ...ENTREE, devis_retenu: lie } }))
    expect(screen.getAllByText(/Écart avec le devis/)).toHaveLength(1)
    unmount()
    render(carte({ entree: { ...ENTREE, onduleur_non_repris: [{ option: null, note: 'Non repris.', refuse: false }] } }))
    await Promise.resolve()
    expect(calepinageApi.calepinages.apercuDevis).not.toHaveBeenCalled()
  })

  it('lecture en échec : rien n’est affirmé', async () => {
    calepinageApi.calepinages.apercuDevis = vi.fn(() => Promise.reject(new Error('réseau')))
    render(carte())
    await waitFor(() => expect(calepinageApi.calepinages.apercuDevis).toHaveBeenCalled())
    expect(screen.queryByText(/Écart avec le devis/)).toBeNull()
  })
})

describe('P100-07 — le nombre d’onduleurs se saisit dans la carte de l’onduleur', () => {
  const entree = (nombre) => ({ entree: nombre ? { nombre_onduleurs: nombre } : {}, materiel: {}, candidats: { onduleurs: [] } })
  const poste = vi.fn()
  const apres = vi.fn()
  beforeEach(() => {
    poste.mockReset().mockResolvedValue({ data: {} })
    apres.mockReset()
    calepinageApi.calepinages.enregistrerEntreeElectrique = poste
  })
  afterEach(() => { delete calepinageApi.calepinages.enregistrerEntreeElectrique })
  const carte = (nombre) => render(<CarteOnduleur id={1} entree={entree(nombre)} configs={{ configurations: [] }}
    resultat={RESULTAT} lectureSeule={false} onApplique={apres} />)
  const saisir = (valeur) => {
    fireEvent.change(screen.getByTestId('cal-elec-nombre-onduleurs'), { target: { value: valeur } })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  }

  it('relit le nombre enregistré, envoie le nombre saisi seul puis relit ; vide = `null` (le calcul propose)', async () => {
    carte(3)
    expect(screen.getByTestId('cal-elec-nombre-onduleurs').value).toBe('3')
    saisir('4')
    await waitFor(() => expect(apres).toHaveBeenCalled())
    expect(poste).toHaveBeenCalledWith(1, { nombre_onduleurs: 4 }, expect.anything())
    await waitFor(() => expect(screen.getByTestId('cal-elec-nombre-onduleurs').disabled).toBe(false))
    saisir('')
    await waitFor(() => expect(poste).toHaveBeenLastCalledWith(1, { nombre_onduleurs: null }, expect.anything()))
  })

  it('rien n’est rejeté à l’écran : le refus du serveur est dit sous la case', async () => {
    poste.mockRejectedValue({ response: { data: { nombre_onduleurs: 'Le nombre d’onduleurs doit être un entier.' } } })
    carte(0)
    saisir('2.5')
    expect((await screen.findByRole('alert')).textContent).toBe('Le nombre d’onduleurs doit être un entier.')
    expect(poste).toHaveBeenCalledWith(1, { nombre_onduleurs: 2.5 }, expect.anything())
    expect(screen.getByTestId('cal-elec-nombre-onduleurs').value).toBe('2.5')
    expect(apres).not.toHaveBeenCalled()
  })

  // Lot 80 — un délai dépassé n'est pas un refus : la carte relit le serveur et dit UNE fois ce qui est enregistré.
  it.each([
    ['le serveur a enregistré', true, false, null],
    ['le serveur n’a pas enregistré', false, false, PAS_RETROUVE],
    ['la relecture échoue aussi', true, true, SANS_REPONSE],
  ])('délai dépassé, %s : un seul message, jamais « refusé »', async (_cas, enregistre, coupee, phrase) => {
    toastSuccess.mockClear()
    poste.mockRejectedValue(Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' }))
    const lire = vi.fn()
    if (coupee) lire.mockRejectedValue(new Error('coupé'))
    else lire.mockResolvedValue({ data: entree(enregistre ? 3 : 1) })
    calepinageApi.calepinages.entreeElectrique = lire
    carte(1)
    saisir('3')
    await waitFor(() => expect(screen.getByTestId('cal-elec-nombre-onduleurs').disabled).toBe(false))
    expect(lire).toHaveBeenCalledTimes(1)
    expect(poste.mock.calls[0][2]).toMatchObject({ suppressErrorToast: true, silencieuxExpiration: true })
    if (phrase) {
      expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([phrase])
      expect(toastSuccess).not.toHaveBeenCalled()
      expect(apres).not.toHaveBeenCalled()
    } else {
      expect(screen.queryByRole('alert')).toBeNull()
      expect(toastSuccess.mock.calls).toEqual([[RETROUVE]])
      expect(apres).toHaveBeenCalledTimes(1)
    }
    delete calepinageApi.calepinages.entreeElectrique
  })
})

describe('Lot 69 — deux onglets sur l’étape Électrique : les cartes écrivent avec le jeton de leur lecture', () => {
  const EXEMPLE = exempleContrat('calepinage', 'calepinage_entree_electrique')
  const complet = { ...EXEMPLE, candidats: { ...EXEMPLE.candidats, onduleurs: [
    { id: 901, libelle: 'Onduleur A', fiche_complete: true }, { id: 902, libelle: 'Onduleur B', fiche_complete: true },
    { id: 903, libelle: 'Onduleur C', fiche_complete: true }] } }
  const ouvrir = () => {
    const api = calepinageApi.calepinages
    api.entreeElectrique = vi.fn()
    api.enregistrerEntreeElectrique = vi.fn()
    return serveurEntree(api, complet, complet.entree)
  }

  it('onduleur choisi pendant qu’un autre onglet règle un autre champ : les deux restent', async () => {
    const { etat, ecrireAilleurs, document: servi } = ouvrir()
    render(<CarteOnduleur id={1} entree={servi()} configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    ecrireAilleurs({ dc_m: 40 })
    fireEvent.change(screen.getByLabelText('Onduleur'), { target: { value: '902' } })
    await waitFor(() => expect(etat.entree.onduleur_produit).toBe(902))
    expect(etat.entree.dc_m).toBe(40)
    expect(screen.queryByTestId('acal153-conflit')).toBeNull()
  })

  it('le même onduleur changé ailleurs : rien n’est écrasé, l’écran nomme les deux et laisse choisir', async () => {
    const { etat, ecrireAilleurs, document: servi } = ouvrir()
    render(<CarteOnduleur id={1} entree={servi()} configs={{ configurations: [] }} resultat={RESULTAT} lectureSeule={false} onApplique={() => {}} />)
    ecrireAilleurs({ onduleur_produit: 903 })
    fireEvent.change(screen.getByLabelText('Onduleur'), { target: { value: '902' } })
    expect(await screen.findByTestId('acal153-conflit')).toHaveTextContent('Onduleur : Onduleur C enregistré, Onduleur B saisi ici')
    expect(etat.entree.onduleur_produit).toBe(903)
    fireEvent.click(screen.getByTestId('acal153-garder'))
    await waitFor(() => expect(etat.entree.onduleur_produit).toBe(902))
  })

  it('batterie changée des deux côtés : la valeur de l’autre onglet n’est pas remplacée en silence', async () => {
    const { etat, ecrireAilleurs, document: servi } = ouvrir()
    const lue = servi()
    const materiel = { ...lue.materiel, onduleur: { ...lue.materiel.onduleur, hybride: true } }
    render(<CarteBatterie id={1} lectureSeule={false} onApplique={() => {}} entree={{ ...lue, materiel }} />)
    ecrireAilleurs({ batterie: { ...lue.entree.batterie, packs: 5 } })
    fireEvent.click(screen.getByRole('button', { name: 'Une batterie de plus' }))
    expect(await screen.findByTestId('acal153-conflit')).toHaveTextContent('Batterie')
    expect(etat.entree.batterie.packs).toBe(5)
  })
})

describe('Lot 69 — étape Électrique en lecture seule', () => {
  const servir = () => {
    const api = calepinageApi.calepinages
    const resultat = structuredClone(exempleContrat('calepinage', 'calepinage_resultat'))
    resultat.electrique.verdicts = [{ code: 'ratio_dc_ac', libelle: 'Ratio DC/AC', conforme: false, bloquant: false, source: 'fiche', detail: '' }]
    api.resultat = vi.fn().mockResolvedValue({ data: resultat })
    api.entreeElectrique = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_entree_electrique')) })
    api.configurationsOnduleur = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_configurations_onduleur')) })
    api.pretAEnvoyer = vi.fn().mockResolvedValue({ data: structuredClone(exempleContrat('calepinage', 'calepinage_pret_a_envoyer')) })
    api.explications = vi.fn().mockResolvedValue({ data: { entrees: [] } })
    api.evaluerElectrique = vi.fn().mockResolvedValue({ data: { publication: null, manquantes: [] } })
  }
  const rendreEtape = async (props) => {
    servir()
    render(<MemoryRouter><EtapeElectrique calepinageId={7} builderApi={null} {...props} /></MemoryRouter>)
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalled())
  }
  const DROIT = { peut_modifier: true }

  it.each([
    ['devis accepté', { raison_lecture_seule: 'Le devis lié est accepté.', permissions: DROIT },
      ['Le devis lié est accepté.', 'utilisez « Réviser (nouvelle version) »'], /Demandez/],
    ['compte sans droit', { raison_lecture_seule: '', permissions: { peut_modifier: false } },
      ['seul un compte qui gère les calepinages', 'Demandez la modification'], /Réviser/],
    ['variante ouverte', { raison_lecture_seule: '', permissions: DROIT, variante: { id: 3 } },
      ['Vous êtes sur une variante', 'depuis le calepinage principal'], /Réviser/],
  ])('%s : l’étape dit une fois pourquoi et quoi faire', async (_cas, contexte, phrases, absente) => {
    await rendreEtape({ contexte, lectureSeule: true })
    const avis = screen.getByTestId('elec-lecture-seule')
    phrases.forEach((phrase) => expect(avis).toHaveTextContent(phrase))
    expect(avis).not.toHaveTextContent(absente)
  })

  it('étape modifiable : aucun avis', async () => {
    await rendreEtape({ contexte: { permissions: DROIT } })
    expect(screen.queryByTestId('elec-lecture-seule')).toBeNull()
  })

  it('une alerte se lit, « Passer outre » est fermé', async () => {
    servir()
    render(<MemoryRouter><VerdictElectrique calepinageId={7} lectureSeule /></MemoryRouter>)
    expect(await screen.findByTestId('acal284-passer-outre-ratio_dc_ac')).toBeDisabled()
  })

  /* « Réglages avancés » relit `evaluer-electrique` : refusée (409 archivé, 403 sans droit de modifier), la section
     Verdict tombait en échec ; servie, elle montre le verdict du dossier. */
  it.each([['409, dossier archivé', 409], ['403, droit de lire seul', 403], ['servie', 200]])(
    'lecture seule, évaluation %s', async (_cas, status) => {
      await rendreEtape({ contexte: { archive: true, permissions: DROIT }, lectureSeule: true })
      if (status !== 200) calepinageApi.calepinages.evaluerElectrique = vi.fn().mockRejectedValue({ response: { status, data: {} } })
      fireEvent.click(await screen.findByRole('button', { name: 'Réglages avancés' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Verdict' }))
      const [vu, absent] = status === 200 ? ['calx249-panneau', 'calx249-erreur'] : ['calx249-erreur', 'calx249-panneau']
      expect(await screen.findByTestId(vu)).toHaveTextContent(status === 200 ? 'Verdict électrique' : 'Verdict électrique indisponible.')
      expect(screen.queryByTestId(absent)).toBeNull()
    })
})
