"""CIQ111 — combinaison d'onduleurs C&I au coût de vente minimal.

Catalogue = les onduleurs réseau Huawei SEEDÉS (``seed_catalogue.CATALOGUE``,
prix TTC du fondateur → HT 20 %), lus dans la table du seeder (jamais
recopiés). Module PUR : aucun Django, aucune base.
"""
import ast
import time
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from unittest import TestCase

from apps.stock.management.commands.seed_catalogue import CATALOGUE, ht_at
from apps.ventes.moteur_ci.onduleurs import combiner_onduleurs
from core.electrique.onduleurs import bornes_dc_ac

CHEMIN = (Path(__file__).resolve().parent.parent / 'moteur_ci'
          / 'onduleurs.py')


def _catalogue_huawei():
    out = []
    for i, (nom, sku, _cat, ttc, _achat, _q, _s) in enumerate(CATALOGUE):
        if not sku.startswith('OND-R-HUA-'):
            continue
        kw = float(sku.split('-')[3][:-1])
        out.append({
            'produit': i + 1, 'nom': nom, 'kw_ac': kw,
            'prix': ht_at(ttc, Decimal('20')),
            'triphase': sku.endswith('T'), 'eligible_ci': True,
            'motif_exclusion': None,
        })
    return out


def _prix(cat, kw):
    return next(c['prix'] for c in cat if c['kw_ac'] == kw and c['triphase'])


def _cout(resultat, cat):
    par_id = {c['produit']: c['prix'] for c in cat}
    return sum(par_id[x['produit']] * x['quantite']
               for x in resultat['combinaison'])


class CombinaisonTests(TestCase):
    def setUp(self):
        self.cat = _catalogue_huawei()
        self.bornes = bornes_dc_ac(None)

    def test_190_kwc_moins_cher_que_deux_150_et_borne_haute(self):
        r = combiner_onduleurs(190, self.cat, phase='tri')
        self.assertIsNotNone(r['combinaison'])
        self.assertLessEqual(_cout(r, self.cat), 2 * _prix(self.cat, 150))
        ac = sum(x['kw_ac'] * x['quantite'] for x in r['combinaison'])
        self.assertLessEqual(190 / ac, self.bornes.borne_usuelle.valeur + 1e-9)
        self.assertEqual(r['ratio_dc_ac']['bornes']['source_haute'],
                         self.bornes.borne_usuelle.source)

    def test_35_kwc_au_plus_le_prix_d_un_50(self):
        r = combiner_onduleurs(35, self.cat, phase='tri')
        self.assertLessEqual(_cout(r, self.cat), _prix(self.cat, 50))
        self.assertEqual(Decimal(r['prix_vente_total_ht']),
                         _cout(r, self.cat).quantize(Decimal('0.01')))

    def test_le_moins_d_onduleurs_d_abord(self):
        # Fondateur 26/10/2026 (boulangerie 40 kWc) : 1 × 50 kW, jamais 2 × 15.
        r = combiner_onduleurs(40, self.cat, phase='tri')
        self.assertEqual([(x['kw_ac'], x['quantite']) for x in r['combinaison']],
                         [(50.0, 1)])

    def test_puissance_souscrite_jamais_depassee_si_evitable(self):
        r = combiner_onduleurs(70, self.cat, phase='tri', ac_max_kw=60)
        ac = sum(x['kw_ac'] * x['quantite'] for x in r['combinaison'])
        self.assertLessEqual(ac, 60)
        self.assertEqual(sum(x['quantite'] for x in r['combinaison']), 2)

    def test_fiche_incomplete_jamais_retenue_et_nommee(self):
        cat = [dict(c) for c in self.cat]
        for c in cat:
            if c['kw_ac'] == 150:
                c['eligible_ci'] = False
                c['motif_exclusion'] = ('fiche incomplète : courant maxi par '
                                        'MPPT (A)')
        r = combiner_onduleurs(190, cat, phase='tri')
        ids_150 = {c['produit'] for c in cat if c['kw_ac'] == 150}
        self.assertFalse(ids_150 & {x['produit'] for x in r['combinaison']})
        exclus = {e['produit']: e['motif'] for e in r['exclus']}
        for pid in ids_150:
            self.assertIn('courant maxi par MPPT', exclus[pid])

    def test_sans_prix_jamais_choisi(self):
        cat = [dict(c) for c in self.cat]
        for c in cat:
            c['prix'] = None
        r = combiner_onduleurs(50, cat, phase='tri')
        self.assertIsNone(r['combinaison'])
        self.assertTrue(r['motif'])

    def test_client_mono_sans_onduleur_mono_bloquant(self):
        cat = [c for c in self.cat if c['triphase']]
        r = combiner_onduleurs(20, cat, phase='mono')
        self.assertIsNone(r['combinaison'])
        self.assertIn('monophasé', r['motif'])
        self.assertTrue(any(a['niveau'] == 'bloquant' for a in r['alertes']))

    def test_client_mono_ne_recoit_que_du_mono(self):
        r = combiner_onduleurs(12, self.cat, phase='mono')
        par_id = {c['produit']: c for c in self.cat}
        for x in r['combinaison']:
            self.assertFalse(par_id[x['produit']]['triphase'])

    def test_phase_par_role_ci_et_phases_publiees(self):
        # ADEV86 (D-ACI-3=b) — les candidats du catalogue C&I portent leur
        # rôle et leur phase publiée : mono ⇒ seuls les monophasés, tri ⇒
        # seuls les triphasés.
        cat = []
        for source in self.cat:
            tri = source['triphase']
            c = {k: v for k, v in source.items() if k != 'triphase'}
            c['role_ci'] = 'onduleur_string_tri' if tri else 'onduleur_string_mono'
            c['phases'] = 3 if tri else 1
            cat.append(c)
        par_id = {c['produit']: c for c in cat}
        r = combiner_onduleurs(12, cat, phase='mono')
        self.assertTrue(r['combinaison'])
        for x in r['combinaison']:
            self.assertEqual(par_id[x['produit']]['role_ci'], 'onduleur_string_mono')
        r = combiner_onduleurs(60, cat, phase='tri')
        self.assertTrue(r['combinaison'])
        for x in r['combinaison']:
            self.assertEqual(par_id[x['produit']]['role_ci'], 'onduleur_string_tri')
        sans_mono = [c for c in cat if c['role_ci'] == 'onduleur_string_tri']
        r = combiner_onduleurs(12, sans_mono, phase='mono')
        self.assertIsNone(r['combinaison'])
        self.assertIn('aucun onduleur C&I monophasé éligible', r['motif'])

    def test_phase_inconnue_alerte(self):
        r = combiner_onduleurs(30, self.cat, phase='inconnu')
        self.assertTrue(any(a['code'] == 'OND_RACCORDEMENT_A_CONFIRMER'
                            for a in r['alertes']))

    def test_dc_max_publie_bloque(self):
        cat = [dict(c) for c in self.cat if c['kw_ac'] == 50]
        cat[0]['dc_max_kwc'] = 55.0
        r = combiner_onduleurs(60, cat, phase='tri')
        self.assertEqual(r['combinaison'][0]['quantite'], 2)

    def test_deterministe(self):
        a = combiner_onduleurs(330, self.cat, phase='tri')
        b = combiner_onduleurs(330, list(reversed(self.cat)), phase='tri')
        self.assertEqual(a['combinaison'], b['combinaison'])

    def test_aucune_taille_bornee_par_la_marche(self):
        r = combiner_onduleurs(830, self.cat, phase='tri')
        ac = sum(x['kw_ac'] * x['quantite'] for x in r['combinaison'])
        self.assertGreaterEqual(ac * self.bornes.borne_usuelle.valeur, 830)

    def test_un_mwc_en_moins_d_une_seconde(self):
        # Garde de complexite (la recherche ne doit pas exploser a 1 MWc), pas
        # un chronometre : sur un runner GitHub partage le meme appel a mesure
        # 1,19 s le 27/10/2026 (run 40585144160) et a ejecte #1105 de la merge
        # queue. Budget 5 s : une explosion combinatoire reste detectee, le bruit
        # de charge non.
        debut = time.perf_counter()
        r = combiner_onduleurs(1000, self.cat, phase='tri')
        self.assertLess(time.perf_counter() - debut, 5.0)
        self.assertIsNotNone(r['combinaison'])

    def test_chaines_a_verifier_sans_fiches(self):
        r = combiner_onduleurs(35, self.cat, phase='tri')
        self.assertIsNone(r['chaines'])
        self.assertTrue(any(a['code'] == 'OND_CHAINES_A_VERIFIER'
                            for a in r['alertes']))

    def _avec_fiches(self, onduleur):
        from apps.calepinage.services.chaines import specs_module, specs_onduleur
        module = specs_module({'vmp_v': 40, 'voc_v': 48, 'isc_a': 18, 'imp_a': 17,
                               'pmax_wc': 710}, 'Panneau 710W')[0]
        spec = specs_onduleur(dict(onduleur, ac_kw=50, phases=3), 'Onduleur 50kW')[0]
        cat = [dict(c, spec=spec) for c in self.cat if c['kw_ac'] == 50 and c['triphase']]
        return module, cat

    def test_chaines_rendues_avec_module_et_fiches(self):
        # ADEV87 — module + fiche de chaque candidat ⇒ chaînes conçues.
        module, cat = self._avec_fiches({'n_mppt': 4, 'mppt_v_min': 200, 'mppt_v_max': 1000,
                                         'v_max_abs': 1100, 'i_max_mppt_a': 30})
        r = combiner_onduleurs(35, cat, phase='tri', module=module)
        self.assertTrue(r['chaines'])
        self.assertGreater(sum(c['nb_chaines'] for c in r['chaines']), 0)
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 50)
        codes = [a['code'] for a in r['alertes']]
        self.assertNotIn('OND_CHAINES_A_VERIFIER', codes)
        self.assertNotIn('OND_CHAINES_NON_FAISABLES', codes)

    def test_chaines_infaisables_bloquant_nomme(self):
        # CMP1/CMP2 : fenêtre de tension VIDE (démarrage 600 V ≥ ce que la
        # tension maxi 700 V laisse monter) — la fenêtre 30-45 V d'avant
        # raccordait 1 module par appareil, désormais comptée dans la capacité.
        module, cat = self._avec_fiches({'n_mppt': 1, 'mppt_v_min': 600, 'mppt_v_max': 1000,
                                         'v_max_abs': 700, 'i_max_mppt_a': 30})
        r = combiner_onduleurs(35, cat, phase='tri', module=module)
        alerte = next(a for a in r['alertes'] if a['code'] == 'OND_CHAINES_NON_FAISABLES')
        self.assertEqual(alerte['niveau'], 'bloquant')

    def test_aucune_cle_prix_achat(self):
        r = combiner_onduleurs(100, self.cat, phase='tri')
        self.assertNotIn('prix_achat', repr(r))


def _module_cs7n():
    from core.electrique.types import SpecModule
    return SpecModule(vmp_v=40.4, voc_v=48.3, isc_a=18.59, imp_a=17.59, pmax_wc=710,
                      temp_coeff_voc_pct_c=-0.25)


def _spec_ond(n_mppt, v_min, v_max, v_abs, i_max, kw):
    from core.electrique.types import SpecOnduleur
    return SpecOnduleur(n_mppt=n_mppt, mppt_v_min=v_min, mppt_v_max=v_max, v_max_abs=v_abs,
                        i_max_mppt_a=i_max, ac_kw=kw, phases=3)


def _cand(pid, nom, kw, prix, spec):
    return {'produit': pid, 'nom': nom, 'kw_ac': kw, 'prix': Decimal(prix), 'triphase': True,
            'eligible_ci': True, 'motif_exclusion': None, 'spec': spec}


def _vivier_huawei():
    h = lambda n, i, kw: _spec_ond(n, 200, 1000, 1100, i, kw)  # noqa: E731
    return [_cand(1, 'Huawei 15KTL-M5', 15, '19167', h(2, 20, 15)),
            _cand(2, 'Huawei 20KTL-M5', 20, '23333', h(2, 20, 20)),
            _cand(5, 'Huawei 50KTL-M3', 50, '45833', h(4, 30, 50)),
            _cand(6, 'Huawei 100KTL', 100, '65000', h(10, 30, 100)),
            _cand(7, 'Huawei 150K-MG0', 150, '102500', h(7, 48, 150))]


def _vivier_deye():
    d = lambda kw: _spec_ond(2, 160, 650, 800, 20, kw)  # noqa: E731
    return [_cand(10, 'Deye 10K', 10, '23333', d(10)), _cand(11, 'Deye 15K', 15, '30000', d(15)),
            _cand(12, 'Deye 20K', 20, '40000', d(20))]


#: Matériel DC de 1500 V déclaré au catalogue (forme de ``selectors_organes_dc``).
ORGANES_1500_V = tuple((organe, 1500.0) for organe in ('fusible', 'parafoudre', 'sectionneur'))


class ChainesCiTests(TestCase):
    """CMP1 — chaînes conçues appareil par appareil (valeurs calculées par la
    fenêtre ``fenetre_admissible`` : CS7N-710 → 6 à 19 modules sur Huawei, 21 avec
    du matériel DC de 1500 V au catalogue)."""

    def test_29_modules_sur_15ktl_deux_chaines_sans_reserve(self):
        from apps.ventes.moteur_ci.chaines_ci import concevoir_chaines_ci
        r = concevoir_chaines_ci(_module_cs7n(), _vivier_huawei()[0]['spec'], 29)
        self.assertEqual(r['bloquants'], [])
        self.assertEqual(r['nb_chaines'], 2)
        self.assertEqual(sorted((e['longueur'] for e in r['entrees']), reverse=True), [15, 14])
        self.assertEqual(sum(e['nb_chaines'] * e['longueur'] for e in r['entrees']), 29)

    def test_282_modules_sur_150k_mg0_deux_chaines_par_entree(self):
        from apps.ventes.moteur_ci.chaines_ci import concevoir_chaines_ci
        module = _module_cs7n()
        spec = _vivier_huawei()[4]['spec']
        refus = concevoir_chaines_ci(module, spec, 282)     # 7 × 2 × 19 = 266 sous 1000 V
        self.assertTrue(refus['coupe_impossible'])
        self.assertIn('matériel DC de 1000 V', refus['bloquants'][0])
        r = concevoir_chaines_ci(module, spec, 282, tensions_organes_dc=ORGANES_1500_V)
        self.assertEqual(r['bloquants'], [])
        self.assertEqual(r['nb_chaines'], 14)
        self.assertEqual(len(r['entrees']), 7)
        for e in r['entrees']:
            self.assertEqual(e['nb_chaines'], 2)
            self.assertIn(e['longueur'], (20, 21))
            self.assertLessEqual(e['nb_chaines'] * module.imp_a, 48 + 1e-9)
        self.assertEqual(sum(e['nb_chaines'] * e['longueur'] for e in r['entrees']), 282)

    def test_champ_non_raccordable_bloquant_nomme_jamais_partiel(self):
        from apps.ventes.moteur_ci.chaines_ci import concevoir_chaines_ci
        r = concevoir_chaines_ci(_module_cs7n(), _vivier_huawei()[0]['spec'], 60,
                                 nom='Huawei 15KTL-M5')
        self.assertTrue(r['bloquants'])
        self.assertIn('Huawei 15KTL-M5', r['bloquants'][0])
        self.assertEqual(r['entrees'], [])

    def test_froid_du_site_borne_la_chaine_et_se_dit(self):
        # ADEV122 (D-ACAL-80) — 715 Wc sur Huawei 20 kW : 18 modules à −5 °C, 19 au
        # minimum de l'année type de Casablanca (+4,18 °C) — matériel DC de 1000 V.
        from apps.ventes.moteur_ci.chaines_ci import longueur_max_appareil
        from core.electrique.types import froid_de_dimensionnement
        huawei = _vivier_huawei()[1]
        self.assertEqual(longueur_max_appareil(_module_715(), huawei['spec']), 18)
        self.assertEqual(longueur_max_appareil(
            _module_715(), huawei['spec'], froid_de_dimensionnement(4.18).valeur_c), 19)

        def froid_dit(froid):
            r = combiner_onduleurs(20.0, [huawei], phase='tri', module=_module_715(), froid=froid)
            return [h for h in r['hypotheses'] if h['cle'] == 'temperature_froid_c']
        site = froid_dit(froid_de_dimensionnement(4.18))
        self.assertEqual((site[0]['valeur'], site[0]['statut']), (4.18, 'source'))
        repli = froid_dit(froid_de_dimensionnement(None))
        self.assertEqual((repli[0]['valeur'], repli[0]['statut']), (-5.0, 'estimation'))
        self.assertIn('supposé', repli[0]['source'])
        self.assertEqual(froid_dit(None), [])

    def test_combiner_20_kwc_tous_les_modules_cables(self):
        cat = [c for c in _vivier_huawei() if c['kw_ac'] == 20]
        r = combiner_onduleurs(20.59, cat, phase='tri', module=_module_cs7n())
        self.assertEqual(r['chaines'][0]['nb_modules'], 29)
        self.assertEqual(r['chaines'][0]['nb_chaines'], 2)
        self.assertEqual([a for a in r['alertes'] if a['niveau'] == 'bloquant'], [])


class CapaciteEntreesTests(TestCase):
    """CMP2 — la capacité d'un appareil est bornée par ses entrées."""

    def test_64_kwc_jamais_un_seul_50kw_et_tout_le_champ_raccorde(self):
        module = _module_cs7n()
        r = combiner_onduleurs(64, _vivier_huawei(), phase='tri', module=module)
        self.assertNotEqual([(x['kw_ac'], x['quantite']) for x in r['combinaison']], [(50.0, 1)])
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 91)
        self.assertEqual([a for a in r['alertes'] if a['niveau'] == 'bloquant'], [])
        self.assertTrue(any(h['cle'] == 'raccordement_entrees' for h in r['hypotheses']))

    def test_50ktl_porte_59_6_kwc_pas_67_5(self):
        cat = [c for c in _vivier_huawei() if c['kw_ac'] == 50]
        r = combiner_onduleurs(60, cat, phase='tri', module=_module_cs7n())
        self.assertEqual(r['combinaison'][0]['quantite'], 2)

    def test_sans_module_borne_dc_ac_seule(self):
        cat = [c for c in _vivier_huawei() if c['kw_ac'] == 50]
        r = combiner_onduleurs(60, cat, phase='tri')
        self.assertEqual(r['combinaison'][0]['quantite'], 1)


class ParalleleMaxTests(TestCase):
    """CMP3 — au plus ``max_appareils`` hybrides en parallèle."""

    def test_500_kwc_au_dela_de_10_appareils_aucune_combinaison_nommee(self):
        r = combiner_onduleurs(500, _vivier_deye(), phase='tri', module=_module_cs7n(),
                               max_appareils=10)
        self.assertIsNone(r['combinaison'])
        self.assertIn('10 appareils', r['motif'])
        self.assertTrue(any(a['code'] == 'OND_PARALLELE_MAX' for a in r['alertes']))

    def test_sous_la_borne_la_combinaison_est_rendue(self):
        r = combiner_onduleurs(100, _vivier_deye(), phase='tri', module=_module_cs7n(),
                               max_appareils=10)
        self.assertLessEqual(sum(x['quantite'] for x in r['combinaison']), 10)

    def test_sans_max_appareils_inchange(self):
        r = combiner_onduleurs(500, _vivier_deye(), phase='tri', module=_module_cs7n())
        self.assertGreater(sum(x['quantite'] for x in r['combinaison']), 10)


class ParalleleMemeModeleTests(TestCase):
    """CMP11 — hybrides en parallèle d'un seul modèle (manuel Deye SG05LP3)."""

    def test_combinaison_homogene_un_seul_modele(self):
        for kwc in (35, 50, 64, 120, 150):
            r = combiner_onduleurs(kwc, _vivier_deye(), phase='tri', module=_module_cs7n(),
                                   max_appareils=10, homogene=True)
            self.assertEqual(len(r['combinaison']), 1, (kwc, r['combinaison']))
            self.assertTrue(any(h['cle'] == 'parallele_meme_modele' for h in r['hypotheses']))

    def test_sans_homogene_inchange(self):
        a = combiner_onduleurs(64, _vivier_deye(), phase='tri', module=_module_cs7n())
        b = combiner_onduleurs(64, _vivier_deye(), phase='tri', module=_module_cs7n(),
                               homogene=False)
        self.assertEqual(a['combinaison'], b['combinaison'])

    def test_aucun_modele_seul_ne_porte_le_champ(self):
        r = combiner_onduleurs(500, _vivier_deye(), phase='tri', module=_module_cs7n(),
                               max_appareils=10, homogene=True)
        self.assertIsNone(r['combinaison'])
        self.assertTrue(r['motif'])


def _module_715():
    """Module 715 Wc, classe Voc 49,5 V (fenêtre Deye SG05LP3 : 5 à 14 modules)."""
    from core.electrique.types import SpecModule
    return SpecModule(vmp_v=41.6, voc_v=49.5, isc_a=18.3, imp_a=17.2, pmax_wc=715,
                      temp_coeff_voc_pct_c=-0.25)


def _hybrides_deye_fiche(dc_max_15=30, dc_max_20=40):
    """Deye SUN-15K/20K-SG05LP3 aux fiches de la lane stock (17/11/2026) :
    36 A par MPPT, Isc 54 A, 2 chaînes par MPPT ; ``dc_max_kwc`` publié ou
    non (``None``)."""
    from core.electrique.types import SpecOnduleur
    sortie = []
    for pid, kw, prix, dc in ((11, 15, '30000', dc_max_15), (12, 20, '40000', dc_max_20)):
        spec = SpecOnduleur(n_mppt=2, mppt_v_min=160, mppt_v_max=650, v_max_abs=800,
                            i_max_mppt_a=36, ac_kw=kw, phases=3, isc_max_mppt_a=54)
        sortie.append(dict(_cand(pid, 'Deye %dK' % kw, kw, prix, spec), dc_max_kwc=dc,
                           chaines_max_par_mppt=2))
    return sortie


class FicheFaitFoiTests(TestCase):
    """D1 (fondateur 17/11/2026, lead « CPE Go Plus ») — la limite de
    panneaux d'un HYBRIDE est la puissance PV maximale de sa fiche (40 kWc sur
    le 20 kW), plus la borne atelier 1,35 × AC ; les onduleurs réseau gardent
    la règle d'avant."""

    def _combiner(self, nb, hybrides, fiche=True):
        return combiner_onduleurs(nb * 715 / 1000.0, hybrides, phase='tri', module=_module_715(),
                                  max_appareils=10, homogene=True, fiche_fait_foi=fiche)

    def test_un_seul_20kw_porte_le_champ_sous_sa_fiche(self):
        # 48 et 50 modules (34,3 / 35,75 kWc, DC/AC 1,72 / 1,79) : 1 × 20 kW,
        # chaînes faisables (2 entrées × 2 chaînes de 12 / 13 modules).
        for nb in (48, 50):
            r = self._combiner(nb, _hybrides_deye_fiche())
            self.assertEqual([(x['kw_ac'], x['quantite']) for x in r['combinaison']],
                             [(20.0, 1)], nb)
            self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), nb)
            self.assertEqual([a for a in r['alertes'] if a['niveau'] == 'bloquant'], [])
            self.assertEqual(r['ratio_dc_ac']['bornes']['haute_fiche'], 2.0)
            self.assertGreater(r['ratio_dc_ac']['valeur'], 1.35)
            fiche = [h for h in r['hypotheses'] if h['cle'] == 'dc_max_kwc']
            self.assertEqual([h['valeur'] for h in fiche], [40.0])
            self.assertIn('puissance PV maximale de la fiche : 40 kWc', fiche[0]['source'])
            self.assertNotIn("seule la borne DC/AC s'applique", repr(r['hypotheses']))

    def test_49_modules_la_fiche_porte_mais_les_chaines_non(self):
        # 49 modules : sous les 40 kWc de la fiche, mais 2 entrées × 2 chaînes
        # (une longueur par entrée, ≤ 14 modules) n'en raccordent jamais un
        # nombre impair ⇒ la découpe rejette 1 × 20 kW, deux appareils.
        r = self._combiner(49, _hybrides_deye_fiche())
        self.assertEqual(sum(x['quantite'] for x in r['combinaison']), 2)
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 49)
        self.assertEqual([a for a in r['alertes'] if a['niveau'] == 'bloquant'], [])

    def test_fiche_muette_la_borne_dc_ac_reste(self):
        for nb in (48, 50):
            r = self._combiner(nb, _hybrides_deye_fiche(None, None))
            self.assertEqual(sum(x['quantite'] for x in r['combinaison']), 2, nb)
            self.assertNotIn('haute_fiche', r['ratio_dc_ac']['bornes'])
            self.assertIn("seule la borne DC/AC s'applique", repr(r['hypotheses']))

    def test_onduleur_reseau_inchange(self):
        # Sans ``fiche_fait_foi`` (option « sans ») : ``dc_max_kwc`` ne fait
        # que baisser la capacité — 1,35 × 20 = 27 kWc, deux appareils.
        a = self._combiner(50, _hybrides_deye_fiche(), fiche=False)
        b = combiner_onduleurs(35.75, _hybrides_deye_fiche(), phase='tri', module=_module_715(),
                               max_appareils=10, homogene=True)
        self.assertEqual(a, b)
        self.assertEqual(sum(x['quantite'] for x in a['combinaison']), 2)
        self.assertNotIn('haute_fiche', a['ratio_dc_ac']['bornes'])

    def test_au_dela_de_40_kwc_hybrides_identiques_en_parallele(self):
        # 100 modules (71,5 kWc) : 2 × 20 kW (2 × 40 kWc) avant 3 × 15 kW.
        r = self._combiner(100, _hybrides_deye_fiche())
        self.assertEqual([(x['kw_ac'], x['quantite']) for x in r['combinaison']], [(20.0, 2)])
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 100)

    def test_le_moteur_ci_et_le_calepinage_appellent_la_meme_regle(self):
        # ADEV121 — D-HYB-1 vit UNE fois, dans le noyau : le moteur C&I
        # l'importe (plus de copie locale) ; le calepinage la lit aussi.
        from types import SimpleNamespace
        from unittest import mock
        from apps.ventes.moteur_ci import onduleurs as moteur
        from core.electrique import onduleurs as noyau
        self.assertIs(moteur.capacite_dc_appareil_kwc, noyau.capacite_dc_appareil_kwc)
        # Hybride 20 kW publiant 40 kWc : 40 kWc des deux côtés.
        candidat = {'kw_ac': 20.0, 'dc_max_kwc': 40, '_fiche_fait_foi': True}
        deye = SimpleNamespace(designation='Onduleur hybride Deye 20K', dc_max_kwc=40)
        self.assertEqual(moteur._capacite_kwc(candidat, 1.35)[0], 40.0)
        self.assertEqual(noyau.capacite_publiee_hybride(deye), 40.0)
        # Mutant « copie locale gardée » : le moteur ne suivrait pas la règle.
        with mock.patch.object(moteur, 'capacite_dc_appareil_kwc', return_value=7.0):
            self.assertEqual(moteur._capacite_kwc(candidat, 1.35)[0], 7.0)


class GardeAstTests(TestCase):
    def test_module_pur(self):
        arbre = ast.parse(CHEMIN.read_text(encoding='utf-8'))
        for noeud in ast.walk(arbre):
            if isinstance(noeud, ast.ImportFrom):
                mod = noeud.module or ''
            elif isinstance(noeud, ast.Import):
                mod = noeud.names[0].name
            else:
                continue
            self.assertFalse(mod.startswith(('django', 'apps', 'rest_framework')),
                             mod)


def _vivier_huawei_10_a_150():
    """Pool 10/15/20/25/50/100/150 kW, prix de vente HT (CMP1 : balayage)."""
    h = lambda n, i, kw: _spec_ond(n, 200, 1000, 1100, i, kw)  # noqa: E731
    return [_cand(1, 'Huawei 10KTL', 10, '20000', h(2, 20, 10)),
            _cand(2, 'Huawei 15KTL-M5', 15, '23000', h(2, 20, 15)),
            _cand(3, 'Huawei 20KTL-M5', 20, '28000', h(2, 20, 20)),
            _cand(4, 'Huawei 25KTL', 25, '35000', h(3, 30, 25)),
            _cand(5, 'Huawei 50KTL-M3', 50, '55000', h(4, 30, 50)),
            _cand(6, 'Huawei 100KTL', 100, '78000', h(10, 30, 100)),
            _cand(7, 'Huawei 150K-MG0', 150, '123000', h(7, 48, 150))]


class BalayageCablageTests(TestCase):
    """CMP1 — aucun kWc de 190 a 232 ne reste bloque par la decoupe."""

    def _verifier(self, kwc, vivier, module):
        r = combiner_onduleurs(kwc, vivier, phase='tri', module=module)
        attendu = int(-(-round(kwc * 1000.0, 6) // 710))
        self.assertIsNotNone(r['combinaison'], kwc)
        self.assertEqual([a['code'] for a in r['alertes']
                          if a['code'] == 'OND_CHAINES_NON_FAISABLES'], [], kwc)
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), attendu, kwc)
        return r

    def test_balayage_190_a_232_kwc_aucun_bloquant_tous_modules_cables(self):
        vivier, module = _vivier_huawei_10_a_150(), _module_cs7n()
        t0 = time.perf_counter()
        for pas in range(1900, 2321):
            self._verifier(pas / 10.0, vivier, module)
        self.assertLess(time.perf_counter() - t0, 120)

    def test_302_modules_repartis_275_27_recables_276_26(self):
        vivier = [c for c in _vivier_huawei_10_a_150() if c['kw_ac'] in (15, 150)]
        r = self._verifier(213.8, vivier, _module_cs7n())
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 302)
        self.assertNotEqual(sorted(c['nb_modules'] for c in r['chaines']), [27, 275])

    def test_champ_vraiment_infaisable_reste_bloquant(self):
        # 150K seul : 253 modules (impair) = 14 chaines -> 8 entrees > 7,
        # aucune autre combinaison possible dans ce vivier.
        cat = [c for c in _vivier_huawei_10_a_150() if c['kw_ac'] == 150]
        r = combiner_onduleurs(179.63, cat, phase='tri', module=_module_cs7n(),
                               max_appareils=1)
        self.assertIsNotNone(r['combinaison'])
        self.assertTrue(any(a['code'] == 'OND_CHAINES_NON_FAISABLES'
                            and a['niveau'] == 'bloquant' for a in r['alertes']))


class MaterielDcTests(TestCase):
    """Le devis ne vend jamais une chaîne que l'étude électrique refuse : la longueur vendue est
    bornée par le matériel DC (1000 V, ou ce que le catalogue déclare), pas par le seul onduleur."""

    def _module(self):
        from core.electrique.types import SpecModule
        return SpecModule(voc_v=48.0, isc_a=18.0, vmp_v=40.0, imp_a=17.0, pmax_wc=710.0,
                          temp_coeff_voc_pct_c=-0.25, temp_coeff_pmax_pct_c=-0.30)

    def _vivier(self, organes=(), n_mppt=4, **autres):
        cand = _cand(1, 'Huawei 50kW', 50, '45833.33', _spec_ond(n_mppt, 200, 1000, 1100, 30, 50))
        return [dict(cand, tensions_organes_dc=organes, **autres)]

    def _combiner(self, nb_modules, vivier, **kw):
        return combiner_onduleurs(nb_modules * 0.71, vivier, phase='tri', module=self._module(), **kw)

    def _etude(self, nb_modules, r, vivier):
        """Le verdict de l'étude électrique sur les chaînes VENDUES."""
        from core.electrique import concevoir
        from core.electrique.types import EntreeElectrique, GroupePan, OnduleurImpose
        imposes = tuple(OnduleurImpose(
            onduleur=vivier[0]['spec'],
            entrees=tuple((e['mppt'], e['nb_chaines'], e['longueur']) for e in c['entrees']))
            for c in r['chaines'])
        n_mppt = vivier[0]['spec'].n_mppt
        onduleur = vivier[0]['spec']
        if len(imposes) > 1:
            onduleur = replace(onduleur, n_mppt=n_mppt * len(imposes), mppt_par_onduleur=n_mppt)
        return concevoir(EntreeElectrique(
            module=self._module(), onduleur=onduleur, phases=3, dc_m=30.0, ac_m=15.0,
            groupes=(GroupePan('Toiture', nb_modules, 0.0, 0.0),),
            tensions_organes_dc=vivier[0]['tensions_organes_dc'], onduleurs_imposes=imposes))

    def _quantites(self, r):
        return [(x['kw_ac'], x['quantite']) for x in r['combinaison']]

    def test_78_modules_un_deuxieme_onduleur_plutot_que_1032_v(self):
        # 1 × 50 kW, 20/20/19/19 : 1032 V à −5 °C, refusé par l'étude (sectionneur, parafoudre).
        vivier = self._vivier()
        r = self._combiner(78, vivier)
        self.assertEqual(self._quantites(r), [(50.0, 2)])
        self.assertEqual(sum(c['nb_modules'] for c in r['chaines']), 78)
        self.assertEqual(self._etude(78, r, vivier).conformite.bloquants, ())

    def test_78_modules_materiel_1500_v_declare_un_seul_onduleur(self):
        vivier = self._vivier(ORGANES_1500_V)
        r = self._combiner(78, vivier)
        self.assertEqual(self._quantites(r), [(50.0, 1)])
        self.assertEqual(sorted(e['longueur'] for e in r['chaines'][0]['entrees']), [19, 19, 20, 20])
        self.assertEqual(self._etude(78, r, vivier).conformite.bloquants, ())

    def test_onduleur_1500_v_chaines_plus_longues_et_un_onduleur_de_moins(self):
        # Décision fondateur 26/12/2026 : un matériel 1 500 V ajouté au catalogue
        # doit marcher. La borne est LUE sur les fiches, jamais figée à 1 000 V.
        from apps.ventes.moteur_ci.chaines_ci import longueur_max_appareil

        def vendu(tension_onduleur, organes):
            vivier = self._vivier(organes)
            vivier[0]['spec'] = _spec_ond(4, 200, tension_onduleur, tension_onduleur, 30, 50)
            longueur_max = longueur_max_appareil(
                self._module(), vivier[0]['spec'], tensions_organes_dc=organes)
            r = self._combiner(78, vivier)
            self.assertEqual(self._etude(78, r, vivier).conformite.bloquants, ())
            chaines = [e['longueur'] for c in r['chaines'] for e in c['entrees']]
            return longueur_max, self._quantites(r), max(chaines)

        courte = vendu(1000, ORGANES_1500_V)
        longue = vendu(1500, ORGANES_1500_V)
        self.assertEqual(courte[:2], (19, [(50.0, 2)]))
        self.assertEqual(longue, (29, [(50.0, 1)], 26))    # 3 chaînes de 26
        self.assertGreater(longue[2], courte[2])
        # L'onduleur 1 500 V seul ne suffit pas : sans sectionneur ni parafoudre
        # 1 500 V au catalogue, la chaîne reste bornée à 1 000 V.
        self.assertEqual(vendu(1500, ())[:2], (19, [(50.0, 2)]))

    def test_protections_dc_integrees_ouvrent_la_borne_de_cet_onduleur(self):
        # Sectionneur et parafoudre intégrés à l'onduleur, déclarés sur sa fiche : aucune
        # protection externe 1 100 V n'est demandée au catalogue pour allonger la chaîne.
        from apps.ventes.moteur_ci.chaines_ci import longueur_max_appareil
        from core.electrique.types import spec_onduleur_pour_empreinte

        def vendu(nb_modules, integrees):
            vivier = self._vivier()
            vivier[0]['spec'] = replace(vivier[0]['spec'], prot_dc_integrees_v=integrees)
            r = self._combiner(nb_modules, vivier)
            self.assertEqual(self._etude(nb_modules, r, vivier).conformite.bloquants, ())
            return longueur_max_appareil(self._module(), vivier[0]['spec']), r

        borne, r = vendu(78, None)
        self.assertEqual((borne, self._quantites(r)), (19, [(50.0, 2)]))   # 1 000 V, inchangé
        borne, r = vendu(78, 1100.0)
        self.assertEqual((borne, self._quantites(r)), (21, [(50.0, 1)]))
        self.assertEqual(sorted(e['longueur'] for e in r['chaines'][0]['entrees']), [19, 19, 20, 20])
        # Même découpe (38 modules) : le champ ne change ni appareils ni chaînes, donc aucune
        # ligne chiffrée.
        self.assertEqual(vendu(38, 1100.0)[1], vendu(38, None)[1])
        # Non déclaré : l'empreinte de l'étude rangée garde les clés d'avant.
        nu = self._vivier()[0]['spec']
        self.assertNotIn('prot_dc_integrees_v', spec_onduleur_pour_empreinte(nu))

    def test_protections_integrees_jamais_le_fusible_ni_au_dela_des_appareils_poses(self):
        from types import SimpleNamespace

        from core.electrique.tensions_dc import FUSIBLE, limites_des_organes
        nu = self._vivier()[0]['spec']
        integre = replace(nu, prot_dc_integrees_v=1100.0)

        def limites(*poses):
            return dict(limites_des_organes(SimpleNamespace(
                onduleur=integre, onduleurs_imposes=tuple(
                    SimpleNamespace(onduleur=o) for o in poses))))

        self.assertEqual(limites()['sectionneur'], 1100.0)
        self.assertEqual(limites()['parafoudre'], 1100.0)
        self.assertEqual(limites()[FUSIBLE], 1000.0)
        # Un seul des onduleurs posés sans protections déclarées : retour à 1 000 V.
        self.assertEqual(limites(integre, nu)['sectionneur'], 1000.0)

    def _refus_de_l_etude(self, nb_modules, coupes, specs):
        """Les bloquants de tension de l'étude sur une découpe à PLUSIEURS modèles,
        entrées numérotées comme ``chaines_schema_ci.imposer_les_chaines``."""
        from core.electrique import concevoir
        from core.electrique.types import EntreeElectrique, GroupePan, OnduleurImpose
        imposes = tuple(OnduleurImpose(
            onduleur=specs[c['produit']],
            entrees=tuple((e['mppt'], e['nb_chaines'], e['longueur']) for e in c['entrees']))
            for c in coupes)
        par = max(i.onduleur.n_mppt for i in imposes)
        onduleur = imposes[0].onduleur
        if len(imposes) > 1:
            onduleur = replace(onduleur, n_mppt=par * len(imposes), mppt_par_onduleur=par)
        resultat = concevoir(EntreeElectrique(
            module=self._module(), onduleur=onduleur, phases=3, dc_m=30.0, ac_m=15.0,
            groupes=(GroupePan('Toiture', nb_modules, 0.0, 0.0),), onduleurs_imposes=imposes))
        return [b for b in resultat.conformite.bloquants if ' V' in b]

    def test_composition_mixte_la_meme_regle_que_l_etude(self):
        # Un 50 kW et un 100 kW ensemble : la tension intégrée est la plus basse des deux,
        # et rien (1 000 V) si un seul n'en déclare pas, à la vente comme à l'étude.
        from apps.ventes.moteur_ci.onduleurs import chaines_des_appareils

        def vivier(integrees_50, integrees_100):
            return [dict(_cand(pid, 'Huawei %dkW' % kw, kw, prix, replace(
                _spec_ond(n_mppt, 200, 1000, 1100, 30, kw), prot_dc_integrees_v=v)),
                tensions_organes_dc=()) for pid, kw, prix, n_mppt, v in (
                    (1, 50, '45833.33', 4, integrees_50), (2, 100, '75000', 10, integrees_100))]

        for declarees, plus_longue in (((1100.0, None), 19), ((None, 1100.0), 19),
                                       ((1100.0, 1100.0), 21)):
            cands = vivier(*declarees)
            specs = {c['produit']: c['spec'] for c in cands}
            longueurs, mixtes = [], 0
            for nb_modules in range(100, 701, 3):
                with self.subTest(declarees=declarees, nb_modules=nb_modules):
                    r = self._combiner(nb_modules, cands)
                    if len(r['combinaison']) < 2:
                        continue
                    mixtes += 1
                    self.assertFalse([a for a in r['alertes'] if a['niveau'] == 'bloquant'])
                    self.assertEqual(self._refus_de_l_etude(nb_modules, r['chaines'], specs), [])
                    longueurs += [e['longueur'] for c in r['chaines'] for e in c['entrees']]
            self.assertTrue(mixtes)
            self.assertLessEqual(max(longueurs), plus_longue)
            if plus_longue == 21:
                self.assertGreater(max(longueurs), 19)
            # Les appareils VENDUS (le schéma du devis) suivent la même règle.
            vendus = [dict(c, quantite=1) for c in cands]
            coupes = [coupe for _c, coupe in chaines_des_appareils(234, self._module(), vendus)]
            self.assertEqual(self._refus_de_l_etude(234, coupes, specs), [])
            self.assertLessEqual(
                max(e['longueur'] for c in coupes for e in c['entrees']), plus_longue)

    def test_aucune_taille_vendue_n_est_refusee_par_l_etude(self):
        # Chaque entrée prend 1, puis 3 chaînes (là, le fusible est exigé) ; 1500 V sans fusible
        # assorti ne suffit donc pas.
        sans_fusible = ORGANES_1500_V[1:]
        for organes, imposees in (((), None), (ORGANES_1500_V, None), (sans_fusible, 3)):
            vivier = self._vivier(organes, chaines_max_par_mppt=imposees)
            if imposees:
                vivier[0]['spec'] = replace(vivier[0]['spec'], i_max_mppt_a=60.0)
            for nb_modules in range(40, 706, 7):
                with self.subTest(organes=organes, nb_modules=nb_modules):
                    r = self._combiner(nb_modules, vivier)
                    self.assertTrue(r['chaines'])
                    self.assertFalse([a for a in r['alertes'] if a['niveau'] == 'bloquant'])
                    refus = [b for b in self._etude(nb_modules, r, vivier).conformite.bloquants
                             if ' V' in b]
                    self.assertEqual(refus, [])

    def test_aucune_combinaison_refus_nomme(self):
        r = self._combiner(78, self._vivier(), max_appareils=1)
        self.assertTrue([a for a in r['alertes'] if a['niveau'] == 'bloquant'])
        self.assertFalse(r['chaines'])

    def test_onduleur_sans_borne_haute_publiee_reste_a_verifier(self):
        # Le matériel DC ne remplace pas la fiche muette de l'onduleur.
        from apps.ventes.moteur_ci.chaines_ci import concevoir_chaines_ci
        self.assertIsNone(concevoir_chaines_ci(
            self._module(), _spec_ond(4, 200, 0, 0, 30, 50), 78))

    def test_fenetre_fermee_par_le_materiel_dc_un_autre_appareil_peut_convenir(self):
        # Démarrage à 850 V : l'onduleur seul admettrait 21 modules, le matériel DC 19.
        from apps.ventes.moteur_ci.chaines_ci import concevoir_chaines_ci
        spec = _spec_ond(4, 850, 1000, 1100, 30, 50)
        r = concevoir_chaines_ci(self._module(), spec, 78)
        self.assertTrue(r['coupe_impossible'])
        self.assertIn('matériel DC', r['bloquants'][0])
