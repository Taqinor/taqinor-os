# -*- coding: utf-8 -*-
"""L-2OPT — DEUX OPTIMISEURS : l'option « avec batterie » a son propre champ PV.

CE QUE CES TESTS VERROUILLENT, ET POURQUOI
------------------------------------------
Le moteur calibré (``apps.ventes.dimensionnement``) désigne DEUX gagnants
depuis DIM2 : ``recommandation`` (meilleur payback SANS stockage) et
``recommandation_avec`` (balayage CONJOINT champ × stockage). Le second
n'alimentait AUCUN chemin de génération de lignes — un devis « Les deux »
composait UN champ PV et se contentait de le regarder de deux façons, le
découpage sans/avec du PDF n'étant qu'un filtrage par MOTS-CLÉS. Panneaux,
structures, socles et pose tombaient donc dans les DEUX options à la MÊME
quantité, et une option « avec » économiquement plus grande était
inexprimable.

Cinq garanties, une classe chacune :

1. **La fusion** — deux dimensionnements DIFFÉRENTS produisent des lignes
   VARIANTÉES ; deux dimensionnements ÉGAUX fusionnent AUSSI (RSIZ3, 27/10 :
   plus jamais l'onduleur réseau ET l'hybride communs dans une même offre).
2. **Le devis mono « avec »** est dimensionné sur l'optimum AVEC (champ ET
   capacité de stockage), plus sur celui d'un champ sans batterie.
3. **La resynchronisation 3D** traite le calepinage comme un PLAFOND
   physique, par variante : une option qui dépasse est ramenée dessus, une
   option en dessous n'est JAMAIS augmentée.
4. **L'aval** (bon de commande / facture / chantier) respecte la variante :
   une ligne « avec » ne part jamais dans un document « sans », et
   réciproquement.
5. **Le repli** — moteur muet sur l'axe batterie ⇒ les deux options sur le
   MÊME champ (fusion à champs égaux), et JAMAIS un chiffre inventé.

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_deux_optimiseurs -v 2
"""
import types
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Client, Lead
from apps.stock.models import FicheTechnique, Produit
from apps.ventes import dimensionnement, services
# QJR76 — `build_devis_auto` vit dans `domain/creation` et y LIT
# `_panneaux_dimensionnement_horaire` (importé au niveau module depuis
# `domain/taille`). Un `patch` ne double que l'espace de noms qu'il vise :
# la doublure du moteur se pose donc sur le LECTEUR, pas sur la façade.
# SPL244 — le lecteur est résolu par le module qui DÉFINIT `build_devis_auto`
# (`domain/creation`, puis `domain/creation_auto` après SPL267) : un patch
# posé sur l'ancien module réussirait encore mais n'intercepterait plus rien.
from apps.ventes.tests.test_split_devis_domaine import module_de
# QJR77 — même règle pour le moteur de paliers : `echelle_paliers_batterie`
# et le mur physique vivent dans `domain/dimensionnement_devis` et s'y
# appellent entre eux. `apps.ventes.dimensionnement` ne fait que les
# ré-exporter par un import de niveau module — un cliché, qu'un patch ne
# traverse pas.
from apps.ventes.domain import dimensionnement_devis, paliers_plancher_vendu
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.utils.options import (
    AVEC_BATTERIE, SANS_BATTERIE, filter_lines_for_option, option_lines,
)
from authentication.models import Company
from apps.ventes.domain import taille as domaine_taille

# SPL312 — le corps résidentiel (et sa lecture ``_panneaux_dimensionnement_horaire``)
# vit dans ``creation_auto_residentiel`` : le patch vise ce PORTEUR.
domain_creation = module_de('_build_devis_auto_residentiel')
User = get_user_model()

#: Même catalogue que celui semé par ``seed_catalogue`` — les DÉSIGNATIONS
#: font foi (c'est par elles que la composition et le moteur PDF classent).
CATALOGUE = [
    ('Panneau Jinko 550W', 'PAN550', '1100'),
    ('Onduleur réseau Huawei 5kW Monophasé', 'ONDR5', '14000'),
    ('Onduleur hybride Deye 5kW Monophasé', 'ONDH5', '17000'),
    ('Batterie Dyness 5 kWh', 'BAT5', '16000'),
    ('Batterie Dyness 10 kWh', 'BAT10', '30000'),
    ('Structures acier', 'STR-ACIER', '500'),
    ('Socles', 'SOC-BET', '80'),
    ('Smart Meter', 'SMART-MET', '1800'),
    ('Wifi Dongle', 'WIFI-DON', '1200'),
    ('Accessoires', 'ACC-CAT', '2000'),
    ('Tableau De Protection AC/DC', 'TAB-PROT', '2000'),
    ('Installation', 'INST-CAT', '4800'),
    ('Transport', 'TRANS-CAT', '1000'),
]

#: L-FORFAIT — le barème AU PANNEAU vit dans le STOCK (fixe HT, par panneau HT).
#: Il est indispensable ici : c'est LUI qui fait diverger le prix de la pose
#: entre deux champs de tailles différentes, donc qui prouve la fusion.
BAREMES_FORFAIT = {
    'INST-CAT': ('2000', '250'),
    'ACC-CAT': ('0', '52.0833'),
    'TAB-PROT': ('0', '203.1250'),
}


class _Base(TestCase):
    """Catalogue résidentiel complet, fiches techniques comprises."""

    slug = 'l2opt-co'

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug=self.slug, defaults={'nom': 'L2OPT'})
        self.user = User.objects.create_user(
            username='l2opt-%s' % self.slug, password='x',
            role_legacy='responsable', company=self.company)
        self.produits = {}
        for nom, sku, prix in CATALOGUE:
            fixe, par_panneau = BAREMES_FORFAIT.get(sku, (None, None))
            self.produits[sku] = Produit.objects.create(
                company=self.company, nom=nom, sku='%s-%s' % (sku, self.slug),
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=500,
                prix_fixe_ht=None if fixe is None else Decimal(fixe),
                prix_par_panneau_ht=(None if par_panneau is None
                                     else Decimal(par_panneau)))
        self._poser_fiches_techniques()
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Deux Optimums',
            email='client-%s@example.com' % self.slug)

    def _poser_fiches_techniques(self):
        """PVFCH — « never invent numbers » : le catalogue porte ses fiches.

        Sans elles la composition « avec batterie » n'aurait AUCUNE batterie
        (le garde de tension exige une tension MESURÉE) et la conception
        électrique refuserait — on ne testerait alors plus la fusion.
        """
        FicheTechnique.objects.create(
            company=self.company, produit=self.produits['PAN550'],
            type_fiche='module',
            pmax_wc=Decimal('550.00'), voc_v=Decimal('49.90'),
            isc_a=Decimal('14.02'), vmp_v=Decimal('41.80'),
            imp_a=Decimal('13.16'),
            temp_coeff_voc_pct_c=Decimal('-0.270'),
            temp_coeff_pmax_pct_c=Decimal('-0.350'))
        for sku in ('ONDR5', 'ONDH5'):
            FicheTechnique.objects.create(
                company=self.company, produit=self.produits[sku],
                type_fiche='onduleur',
                ond_ac_kw=Decimal('5.00'), ond_phases=1, ond_n_mppt=2,
                ond_mppt_v_min=Decimal('90.0'),
                ond_mppt_v_max=Decimal('560.0'),
                ond_v_max_abs=Decimal('600.0'),
                ond_i_max_mppt_a=Decimal('13.5'),
                ond_rendement_euro_pct=Decimal('97.0'),
                ond_bat_aucune=(sku == 'ONDR5'),
                ond_bat_v_min=(None if sku == 'ONDR5' else Decimal('40.0')),
                ond_bat_v_max=(None if sku == 'ONDR5' else Decimal('60.0')))
        for sku, kwh_nom, kwh_util, charge_kw in (
                ('BAT5', '5.12', '4.60', '3.84'),
                ('BAT10', '10.24', '9.22', '5.12')):
            FicheTechnique.objects.create(
                company=self.company, produit=self.produits[sku],
                type_fiche='batterie',
                bat_kwh_nominal=Decimal(kwh_nom),
                bat_kwh_usable=Decimal(kwh_util),
                bat_dod_pct=Decimal('90.0'),
                bat_v_nominal=Decimal('51.2'),
                bat_max_charge_kw=Decimal(charge_kw))

    # ── Raccourcis ──────────────────────────────────────────────────────────
    def _catalogue(self):
        return services.catalogue_de_la_societe(self.company)

    def _lead(self, email='deux@example.com', **extra):
        return Lead.objects.create(
            company=self.company, nom='Deux', prenom='Optimums',
            email=email, **extra)

    def _empreinte(self, lignes):
        """La signature COMPLÈTE d'une composition — c'est elle qui doit être
        byte-identique quand les deux dimensionnements sont égaux."""
        return [(getattr(ligne.produit, 'sku', None), ligne.designation,
                 int(ligne.quantite), Decimal(ligne.prix_unitaire),
                 ligne.variante)
                for ligne in lignes]

    def _par_designation(self, lignes):
        """``{désignation: [(quantité, variante), ...]}`` — une désignation
        peut porter DEUX lignes quand la fusion a distingué les options."""
        carte = {}
        for ligne in lignes:
            carte.setdefault(ligne.designation, []).append(
                (int(ligne.quantite), ligne.variante))
        return carte


# ═══════════════════════════════════════════════════════════════════════════
# 1. LA FUSION
# ═══════════════════════════════════════════════════════════════════════════
class LaFusionDesDeuxKits(_Base):
    slug = 'l2opt-fusion'

    def test_deux_dimensionnements_differents_variantent_les_lignes(self):
        """8 panneaux « sans » contre 10 « avec » : tout ce qui diffère se
        dédouble, tout ce qui coïncide reste une ligne commune."""
        lignes = services.composition_deux_optimiseurs(
            self._catalogue(), panel_watt=550,
            kwc_sans=4.4, nb_panneaux_sans=8,
            kwc_avec=5.5, nb_panneaux_avec=10,
            batterie_cible_kwh=10.0)
        carte = self._par_designation(lignes)

        # Les panneaux : DEUX lignes, une par option.
        self.assertEqual(sorted(carte['Panneau Jinko 550W']),
                         [(8, 'sans'), (10, 'avec')])
        # La ferrure suit son champ, elle aussi.
        self.assertEqual(sorted(carte['Structures acier']),
                         [(8, 'sans'), (10, 'avec')])
        self.assertEqual(sorted(carte['Socles']),
                         [(16, 'sans'), (20, 'avec')])

        # Les onduleurs : un par option, jamais commun.
        self.assertEqual(carte['Onduleur réseau Huawei 5kW Monophasé'],
                         [(1, 'sans')])
        self.assertEqual(carte['Onduleur hybride Deye 5kW Monophasé'],
                         [(1, 'avec')])
        # La batterie n'existe QUE dans l'option avec — et c'est la capacité
        # dictée par le moteur (10 kWh), pas la règle kWc/5 (qui aurait donné
        # un module de 5 kWh à 5,5 kWc).
        self.assertEqual(carte['Batterie Dyness 10 kWh'], [(1, 'avec')])
        self.assertNotIn('Batterie Dyness 5 kWh', carte)

        # Le forfait de pose se cote AU PANNEAU : deux champs = deux prix,
        # donc deux lignes (2 000 + 250×8 = 4 000 ; 2 000 + 250×10 = 4 500).
        poses = {ligne.variante: Decimal(ligne.prix_unitaire)
                 for ligne in lignes if ligne.designation == 'Installation'}
        self.assertEqual(poses,
                         {'sans': Decimal('4000.00'),
                          'avec': Decimal('4500.00')})

        # Le transport ne dépend pas du champ : UNE ligne, commune.
        self.assertEqual(carte['Transport'], [(1, '')])

    def test_toute_ligne_variante_appartient_a_une_option_reelle(self):
        """Aucune variante fantaisiste : '' , 'sans' ou 'avec', rien d'autre."""
        lignes = services.composition_deux_optimiseurs(
            self._catalogue(), panel_watt=550,
            kwc_sans=4.4, nb_panneaux_sans=8,
            kwc_avec=5.5, nb_panneaux_avec=10)
        self.assertTrue(
            {ligne.variante for ligne in lignes} <= {'', 'sans', 'avec'})
        self.assertTrue(getattr(lignes, 'variantes', False))
        self.assertEqual(lignes.nb_panneaux, 8)
        self.assertEqual(lignes.nb_panneaux_avec, 10)

    # ── RSIZ3 — PLUS JAMAIS LA FORME COMMUNE RÉSEAU + HYBRIDE ───────────────
    def _egaux(self, **extra):
        return services.composition_deux_optimiseurs(
            self._catalogue(), panel_watt=550,
            kwc_sans=4.4, nb_panneaux_sans=8,
            kwc_avec=4.4, nb_panneaux_avec=8, **extra)

    def test_dimensionnements_egaux_fusionnent_aussi(self):
        """MÊME nombre de panneaux ⇒ la fusion joue quand même (RSIZ3) : le
        champ et la pose restent COMMUNS, mais l'onduleur réseau (et le duo
        Huawei) part dans « sans », l'hybride et la batterie dans « avec »."""
        carte = self._par_designation(self._egaux())
        self.assertEqual(carte['Panneau Jinko 550W'], [(8, '')])
        self.assertEqual(carte['Structures acier'], [(8, '')])
        self.assertEqual(carte['Transport'], [(1, '')])
        self.assertEqual(carte['Onduleur réseau Huawei 5kW Monophasé'],
                         [(1, 'sans')])
        self.assertEqual(carte['Smart Meter'], [(1, 'sans')])
        self.assertEqual(carte['Onduleur hybride Deye 5kW Monophasé'],
                         [(1, 'avec')])
        self.assertEqual(carte['Batterie Dyness 5 kWh'], [(1, 'avec')])

    def test_aucun_onduleur_n_est_commun_aux_deux_options(self):
        for ligne in self._egaux():
            if 'Onduleur' in ligne.designation:
                self.assertNotEqual(ligne.variante, '', ligne.designation)

    def test_optimum_avec_absent_vaut_optimum_sans(self):
        """``nb_panneaux_avec`` à 0 (moteur muet) = les deux champs sont le
        même : la fusion à champs égaux, jamais une fusion à moitié."""
        fusionnee = services.composition_deux_optimiseurs(
            self._catalogue(), panel_watt=550,
            kwc_sans=4.4, nb_panneaux_sans=8,
            kwc_avec=None, nb_panneaux_avec=0)
        self.assertEqual(self._empreinte(fusionnee),
                         self._empreinte(self._egaux()))

    def test_option_avec_sans_batterie_rend_la_seule_option_sans(self):
        """Aucune batterie composable dans l'option « avec » ⇒ seule l'option
        « sans » est rendue, et c'est DIT (jamais un hybride sans stockage
        présenté comme l'option batterie)."""
        from apps.ventes.domain.composition import (
            avertissement_option_avec_retiree)
        Produit.objects.filter(
            company=self.company, sku__startswith='BAT').update(
                quantite_stock=0)
        canal = []
        lignes = self._egaux(avertissements=canal)
        carte = self._par_designation(lignes)
        self.assertNotIn('Onduleur hybride Deye 5kW Monophasé', carte)
        self.assertEqual(carte['Onduleur réseau Huawei 5kW Monophasé'],
                         [(1, '')])
        self.assertIn(avertissement_option_avec_retiree(), canal)
        self.assertIn(avertissement_option_avec_retiree(),
                      list(lignes.avertissements_composition))

    def test_client_triphase_sans_hybride_triphase_ne_recoit_jamais_de_batterie(self):
        """Lot 69 — INVARIANT : la batterie n'entre dans un kit qu'avec un onduleur hybride compatible. Le seul
        hybride du catalogue est monophasé : ni la fusion ni l'option « avec » seule ne portent de batterie, et
        c'est dit."""
        from apps.ventes.domain.composition import avertissement_batterie_sans_onduleur
        canal = []
        carte = self._par_designation(self._egaux(phase='triphase', avertissements=canal))
        self.assertFalse([d for d in carte if 'atterie' in d or 'hybride' in d], carte)
        self.assertIn(avertissement_batterie_sans_onduleur(), canal)
        self.assertIn('Batterie Dyness 5 kWh', self._par_designation(self._egaux(phase='monophase')))

    def test_regles_d_origine_gardent_la_forme_commune_servie(self):
        """Un devis EXISTANT aux règles < 3 (``regles_2710=False``) garde la
        forme « deux options » commune qu'il a servie (devis envoyés
        intouchés) ; aucune option n'est retirée."""
        carte = self._par_designation(self._egaux(regles_2710=False))
        self.assertEqual(carte['Onduleur réseau Huawei 5kW Monophasé'],
                         [(1, '')])
        self.assertEqual(carte['Onduleur hybride Deye 5kW Monophasé'],
                         [(1, '')])
        Produit.objects.filter(
            company=self.company, sku__startswith='BAT').update(
                quantite_stock=0)
        carte = self._par_designation(self._egaux(regles_2710=False))
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', carte)


# ═══════════════════════════════════════════════════════════════════════════
# 2. LE DEVIS AUTO LIT recommandation_avec
# ═══════════════════════════════════════════════════════════════════════════
class LeDevisAutoSuitLOptimumAvec(_Base):
    slug = 'l2opt-auto'

    #: Ce que le moteur calibré renvoie : 8 panneaux sans stockage, 10 avec —
    #: et 10 kWh de batterie sur ce second champ.
    OPTIMUM_AVEC = {'nb_panneaux': 10, 'kwc': 5.5, 'panel_watt': 550,
                    'batterie_kwh': 10.0}

    def _auto(self, *, scenario, optimum_avec, email):
        # Depuis le 29/08/2026, AUCUN prédicat ne garde plus l'entrée du moteur
        # (« ALL sizing should go through the new sizing tool ») : tout lead y
        # passe, donc seul le moteur est simulé ici. Le prédicat historique
        # ``profil_reel_existe`` a été SUPPRIMÉ par QJR107 (30/08/2026).
        with patch.object(domain_creation, '_panneaux_dimensionnement_horaire',
                          return_value=(8, 550, 'moteur_horaire',
                                        optimum_avec)):
            return services.build_devis_auto(
                lead=self._lead(email=email), user=self.user,
                company=self.company, scenario=scenario)

    def test_mono_avec_est_dimensionne_sur_loptimum_avec(self):
        """Le devis ne propose QUE le stockage : il doit être dimensionné sur
        le champ que l'axe batterie a choisi (10 panneaux), et porter la
        capacité de ce même optimum (10 kWh) — pas les 8 panneaux d'un champ
        sans batterie que personne n'achètera, ni les 5 kWh de la règle kWc/5.
        """
        devis = self._auto(scenario='avec', optimum_avec=self.OPTIMUM_AVEC,
                           email='mono-avec@example.com')
        carte = self._par_designation(devis.lignes.all())

        self.assertEqual(carte['Panneau Jinko 550W'], [(10, '')])
        self.assertEqual(carte['Batterie Dyness 10 kWh'], [(1, '')])
        self.assertNotIn('Batterie Dyness 5 kWh', carte)
        self.assertEqual(carte['Onduleur hybride Deye 5kW Monophasé'],
                         [(1, '')])
        self.assertNotIn('Onduleur réseau Huawei 5kW Monophasé', carte)
        # Devis MONO-option : aucune ligne n'a de raison de porter une variante.
        self.assertEqual({li.variante for li in devis.lignes.all()}, {''})

    def test_mono_sans_ignore_completement_loptimum_avec(self):
        """L'axe batterie ne concerne pas un devis « sans batterie » : le champ
        reste celui de ``recommandation`` (8 panneaux)."""
        devis = self._auto(scenario='sans', optimum_avec=self.OPTIMUM_AVEC,
                           email='mono-sans@example.com')
        carte = self._par_designation(devis.lignes.all())
        self.assertEqual(carte['Panneau Jinko 550W'], [(8, '')])
        self.assertEqual({li.variante for li in devis.lignes.all()}, {''})

    def test_les_deux_composent_les_deux_champs(self):
        devis = self._auto(scenario='les_deux',
                           optimum_avec=self.OPTIMUM_AVEC,
                           email='les-deux@example.com')
        carte = self._par_designation(devis.lignes.all())
        self.assertEqual(sorted(carte['Panneau Jinko 550W']),
                         [(8, 'sans'), (10, 'avec')])
        self.assertEqual(carte['Batterie Dyness 10 kWh'], [(1, 'avec')])
        # Le scénario stocké reste « Les deux » : le moteur PDF doit rendre la
        # comparaison, pas un libellé mono.
        self.assertEqual((devis.etude_params or {}).get('scenario'),
                         services.SCENARIO_LES_DEUX)

    # ── LE REPLI : moteur muet sur l'axe batterie ───────────────────────────
    def test_recommandation_avec_indisponible_ne_change_rien(self):
        """Aucune configuration « avec » livrable ⇒ les deux options se
        composent sur le MÊME champ (fusion à champs égaux, RSIZ3) : le champ
        reste commun, les onduleurs se répartissent, aucun chiffre inventé."""
        devis = self._auto(scenario='les_deux', optimum_avec=None,
                           email='repli@example.com')
        carte = self._par_designation(devis.lignes.all())
        self.assertEqual(carte['Panneau Jinko 550W'], [(8, '')])
        self.assertEqual(carte['Onduleur réseau Huawei 5kW Monophasé'],
                         [(1, 'sans')])
        self.assertEqual(carte['Onduleur hybride Deye 5kW Monophasé'],
                         [(1, 'avec')])
        # 4,4 kWc → la règle historique kWc/5 : un module de 5 kWh.
        self.assertEqual(carte['Batterie Dyness 5 kWh'], [(1, 'avec')])

    def test_le_pompage_reste_hors_de_ce_chantier(self):
        """Garde-fou : le devis auto refuse toujours un lead NON résidentiel.

        L-2OPT ne vit que dans la composition RÉSIDENTIELLE ; l'agricole
        (pompage — jamais de batterie) et l'industriel n'y passent même pas.
        """
        lead = self._lead(email='pompage@example.com',
                          type_installation='agricole')
        with patch.object(domain_creation, '_panneaux_dimensionnement_horaire',
                          return_value=(8, 550, 'moteur_horaire',
                                        self.OPTIMUM_AVEC)):
            with self.assertRaises(services.AutoDevisError):
                services.build_devis_auto(
                    lead=lead, user=self.user, company=self.company,
                    scenario='les_deux')

    def test_lecture_de_la_recommandation_avec_du_moteur(self):
        """``_recommandation_avec_rendue`` ne retient que du CHIFFRÉ, et
        répond ``None`` — donc « repli » — à tout le reste."""
        lu = domaine_taille._recommandation_avec_rendue(
            {'panneaux': 12, 'kwc': 6.6, 'panel_watt': 550,
             'batterie_kwh': 15.0, 'payback_avec_annees': 6.2})
        self.assertEqual(lu, {'nb_panneaux': 12, 'kwc': 6.6,
                              'panel_watt': 550, 'batterie_kwh': 15.0})
        for muet in (None, {}, {'panneaux': 0}, {'panneaux': 'douze'},
                     'pas un dict'):
            self.assertIsNone(domaine_taille._recommandation_avec_rendue(muet), muet)
        # Une capacité nulle n'est pas une capacité : on ne la transmet pas.
        self.assertIsNone(
            domaine_taille._recommandation_avec_rendue(
                {'panneaux': 8, 'batterie_kwh': 0})['batterie_kwh'])


# ═══════════════════════════════════════════════════════════════════════════
# 3. LA RESYNCHRONISATION 3D — LE CALEPINAGE EST UN PLAFOND
# ═══════════════════════════════════════════════════════════════════════════
class LeCalepinagePlafonneChaqueOption(_Base):
    slug = 'l2opt-resync'

    def _devis_variante(self, *, sans, avec):
        devis = Devis.objects.create(
            company=self.company, reference='DEV-L2OPT-%s-%s' % (sans, avec),
            client=self.client_obj,
            statut=Devis.Statut.BROUILLON, created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL,
            etude_params={'scenario': services.SCENARIO_LES_DEUX})
        pan = self.produits['PAN550']
        LigneDevis.objects.create(
            devis=devis, produit=pan, designation=pan.nom,
            quantite=Decimal(str(sans)), prix_unitaire=Decimal('1100'),
            variante='sans', ordre=1)
        LigneDevis.objects.create(
            devis=devis, produit=pan, designation=pan.nom,
            quantite=Decimal(str(avec)), prix_unitaire=Decimal('1100'),
            variante='avec', ordre=2)
        for sku, variante, quantite in (
                ('STR-ACIER', 'sans', sans), ('STR-ACIER', 'avec', avec),
                ('SOC-BET', 'sans', sans * 2), ('SOC-BET', 'avec', avec * 2)):
            produit = self.produits[sku]
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal(str(quantite)),
                prix_unitaire=Decimal(produit.prix_vente), variante=variante)
        for sku, variante in (('ONDR5', 'sans'), ('ONDH5', 'avec'),
                              ('BAT10', 'avec')):
            produit = self.produits[sku]
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal('1'),
                prix_unitaire=Decimal(produit.prix_vente), variante=variante)
        return devis

    @staticmethod
    def _layout(panels):
        return {'scenario': 'reseau', 'panelWatt': 550,
                'result': {'panels': panels,
                           'kwc': round(panels * 550 / 1000.0, 3)}}

    def _quantites(self, devis, designation):
        return {li.variante: int(li.quantite)
                for li in devis.lignes.filter(designation=designation)}

    def test_seule_loption_qui_deborde_est_ramenee_au_plafond(self):
        """9 panneaux tiennent sur le toit : l'option « avec » (10) est
        ramenée à 9, l'option « sans » (8) n'est PAS montée à 9 — l'optimum
        économique a le droit de choisir moins que le toit."""
        devis = self._devis_variante(sans=8, avec=10)
        resultat = services.sync_devis_from_layout(
            devis, self._layout(9), self.user)

        self.assertEqual(self._quantites(devis, 'Panneau Jinko 550W'),
                         {'sans': 8, 'avec': 9})
        # La ferrure suit le compte DE SA VARIANTE.
        self.assertEqual(self._quantites(devis, 'Structures acier'),
                         {'sans': 8, 'avec': 9})
        self.assertEqual(self._quantites(devis, 'Socles'),
                         {'sans': 16, 'avec': 18})
        # Le compte rendu annonce l'option 1, jamais la somme des deux paniers.
        self.assertEqual(resultat['panneaux'], 8)
        self.assertFalse(resultat['inchange'])

    def test_un_toit_qui_ecrete_sous_le_sans_fait_converger_les_deux_options(
            self):
        """VERROU DU TOIT — quand le calepinage ne tient PAS plus que le
        compte « sans » lui-même, les DEUX options débordent et sont
        ramenées au MÊME plafond : la divergence entre les deux optimiseurs
        ne survit pas à un toit trop petit pour porter ne serait-ce que
        l'option la plus modeste.

        Contraste avec ``test_seule_loption_qui_deborde_est_ramenee_au_
        plafond`` juste au-dessus (toit à 9 : seule l'option « avec » (10)
        déborde, elles restent divergentes 8/9). Ici le toit tombe à 6 —
        SOUS le compte « sans » (8) — donc les deux options débordent et
        convergent sur le même compte écrêté.
        """
        devis = self._devis_variante(sans=8, avec=10)
        resultat = services.sync_devis_from_layout(
            devis, self._layout(6), self.user)

        quantites = self._quantites(devis, 'Panneau Jinko 550W')
        self.assertEqual(
            quantites, {'sans': 6, 'avec': 6},
            'un toit à 6 panneaux (sous le compte « sans » de 8) doit '
            'ramener LES DEUX options au même plafond : obtenu %s'
            % quantites)
        self.assertEqual(
            quantites['sans'], quantites['avec'],
            'le verrou du toit doit faire CONVERGER les deux optimiseurs '
            'quand aucun des deux ne tient sur le toit : sans=%s avec=%s'
            % (quantites.get('sans'), quantites.get('avec')))
        # La ferrure suit, elle aussi, le même plafond des deux côtés.
        self.assertEqual(self._quantites(devis, 'Structures acier'),
                         {'sans': 6, 'avec': 6})
        self.assertEqual(self._quantites(devis, 'Socles'),
                         {'sans': 12, 'avec': 12})
        self.assertEqual(resultat['panneaux'], 6)
        self.assertFalse(resultat['inchange'])

    def test_un_toit_plus_grand_n_augmente_aucune_option(self):
        """20 panneaux posables : ni l'une ni l'autre option ne grossit."""
        devis = self._devis_variante(sans=8, avec=10)
        services.sync_devis_from_layout(devis, self._layout(20), self.user)
        self.assertEqual(self._quantites(devis, 'Panneau Jinko 550W'),
                         {'sans': 8, 'avec': 10})
        self.assertEqual(self._quantites(devis, 'Structures acier'),
                         {'sans': 8, 'avec': 10})

    def test_la_batterie_et_les_deux_onduleurs_survivent(self):
        """Garde L-2OPT conservée : un calepinage « réseau » ne retire ni la
        batterie ni l'onduleur de l'option qu'elle sert."""
        devis = self._devis_variante(sans=8, avec=10)
        services.sync_devis_from_layout(devis, self._layout(9), self.user)
        designations = set(devis.lignes.values_list('designation', flat=True))
        self.assertIn('Batterie Dyness 10 kWh', designations)
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', designations)
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', designations)
        self.assertEqual((devis.etude_params or {}).get('scenario'),
                         services.SCENARIO_LES_DEUX)

    def test_deux_lignes_variantees_ne_font_pas_deux_modeles(self):
        """L'avertissement « ce devis porte N modèles de panneau différents »
        ne doit PAS se déclencher pour deux lignes variantées du MÊME modèle,
        sinon tout devis à deux optimiseurs crierait au faux problème."""
        devis = self._devis_variante(sans=8, avec=10)
        cible = services.cible_depuis_lignes(devis)
        self.assertEqual(
            [a for a in cible['avertissements'] if 'modèles' in a], [])
        # La cible dessinée par l'écran 3D est celle de l'option 1.
        self.assertEqual(cible['panneaux'], 8)
        # CTX3D (25/08/2026) — CETTE ASSERTION DISAIT LE DÉFAUT. Le scénario se
        # lisait sur TOUTES les lignes : la cible annonçait « avec_batterie »
        # au-dessus du compte de panneaux de l'option SANS (dont l'onduleur est
        # RÉSEAU et qui ne porte aucune batterie) — une installation que rien
        # ne décrit. Les quatre grandeurs viennent maintenant du MÊME
        # sous-ensemble ; l'option 2 a sa propre vue (``variante='avec'``, et
        # la clé ``cible_avec`` du contexte PV17).
        self.assertEqual(cible['scenario'], 'reseau')
        self.assertFalse(cible['batterie'])
        avec = services.cible_depuis_lignes(devis, variante='avec')
        self.assertEqual((avec['panneaux'], avec['scenario']),
                         (10, 'avec_batterie'))


# ═══════════════════════════════════════════════════════════════════════════
# 4. L'AVAL RESPECTE LA VARIANTE
# ═══════════════════════════════════════════════════════════════════════════
class LAvalNeMelangeJamaisLesOptions(_Base):
    slug = 'l2opt-aval'

    def _devis_variante(self):
        devis = Devis.objects.create(
            company=self.company, reference='DEV-L2OPT-AVAL',
            client=self.client_obj,
            statut=Devis.Statut.BROUILLON, created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL,
            etude_params={'scenario': services.SCENARIO_LES_DEUX})
        pan = self.produits['PAN550']
        for variante, quantite in (('sans', 8), ('avec', 10)):
            LigneDevis.objects.create(
                devis=devis, produit=pan, designation=pan.nom,
                quantite=Decimal(str(quantite)),
                prix_unitaire=Decimal('1100'), variante=variante)
        for sku, variante in (('ONDR5', 'sans'), ('ONDH5', 'avec'),
                              ('BAT10', 'avec'), ('TRANS-CAT', '')):
            produit = self.produits[sku]
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal('1'),
                prix_unitaire=Decimal(produit.prix_vente), variante=variante)
        return devis

    def test_le_bon_de_commande_sans_ne_prend_que_le_champ_sans(self):
        devis = self._devis_variante()
        lignes = option_lines(devis, SANS_BATTERIE)
        quantites = {li.designation: int(li.quantite) for li in lignes}
        self.assertEqual(quantites['Panneau Jinko 550W'], 8)
        self.assertNotIn('Batterie Dyness 10 kWh', quantites)
        self.assertNotIn('Onduleur hybride Deye 5kW Monophasé', quantites)
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', quantites)
        # La ligne COMMUNE part dans les deux documents.
        self.assertIn('Transport', quantites)
        # Une seule ligne de panneaux : jamais les deux options commandées.
        self.assertEqual(
            len([li for li in lignes
                 if li.designation == 'Panneau Jinko 550W']), 1)

    def test_le_bon_de_commande_avec_ne_prend_que_le_champ_avec(self):
        devis = self._devis_variante()
        lignes = option_lines(devis, AVEC_BATTERIE)
        quantites = {li.designation: int(li.quantite) for li in lignes}
        self.assertEqual(quantites['Panneau Jinko 550W'], 10)
        self.assertIn('Batterie Dyness 10 kWh', quantites)
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', quantites)
        self.assertNotIn('Onduleur réseau Huawei 5kW Monophasé', quantites)
        self.assertIn('Transport', quantites)

    def test_lacceptation_ne_touche_ni_statut_ni_lignes(self):
        """L'acceptation ENREGISTRE le choix ; c'est le filtre aval qui s'en
        sert. La chaîne de statuts reste celle d'hier (règle #4)."""
        devis = self._devis_variante()
        devis.statut = Devis.Statut.ENVOYE
        devis.save(update_fields=['statut'])
        nb_lignes = devis.lignes.count()

        services.accept_devis(devis=devis, user=self.user, nom='Client',
                              option=SANS_BATTERIE)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(devis.option_acceptee, SANS_BATTERIE)
        self.assertEqual(devis.lignes.count(), nb_lignes)
        self.assertEqual(
            {int(li.quantite) for li in option_lines(devis)
             if li.designation == 'Panneau Jinko 550W'}, {8})

    def test_le_filtre_pur_reste_celui_dhier_sur_une_ligne_commune(self):
        """Non-régression : une ligne SANS variante (toutes celles d'hier)
        reste classée par les MOTS-CLÉS, mot pour mot."""
        class _Ligne:
            def __init__(self, designation, variante=''):
                self.designation = designation
                self.variante = variante
                self.produit = None

        lignes = [_Ligne('Panneau Jinko 550W'),
                  _Ligne('Batterie Dyness 10 kWh'),
                  _Ligne('Onduleur hybride Deye 5kW'),
                  _Ligne('Onduleur réseau Huawei 5kW')]
        sans = [li.designation
                for li in filter_lines_for_option(lignes, SANS_BATTERIE)]
        avec = [li.designation
                for li in filter_lines_for_option(lignes, AVEC_BATTERIE)]
        self.assertEqual(sans, ['Panneau Jinko 550W',
                                'Onduleur réseau Huawei 5kW'])
        self.assertEqual(avec, ['Panneau Jinko 550W',
                                'Batterie Dyness 10 kWh',
                                'Onduleur hybride Deye 5kW'])
        # Sans option : rien n'est filtré, comme avant.
        self.assertEqual(len(filter_lines_for_option(lignes, '')), 4)

    def test_f14_une_ligne_declaree_contredisant_les_mots_cles_reste_dans_son_panier(self):
        """F14 — une ligne DÉCLARÉE ('sans'/'avec') tranche SEULE, même quand
        les mots-clés la contrediraient. Une batterie taguée 'sans' (résidu de
        composition, ou correction manuelle du vendeur) doit rester dans le
        panier « sans » : c'est exactement ce que rend le PDF
        (``builder._repartir_options``, la déclaration prime) — écran et PDF
        doivent facturer la MÊME chose, jamais l'écran qui l'oublie."""
        class _Ligne:
            def __init__(self, designation, variante):
                self.designation = designation
                self.variante = variante
                self.produit = None

        lignes = [_Ligne('Panneau Jinko 550W', ''),
                  _Ligne('Batterie Dyness 10 kWh', 'sans'),
                  _Ligne('Onduleur hybride Deye 5kW', 'avec'),
                  _Ligne('Onduleur réseau Huawei 5kW', 'avec')]
        sans = [li.designation
                for li in filter_lines_for_option(lignes, SANS_BATTERIE)]
        avec = [li.designation
                for li in filter_lines_for_option(lignes, AVEC_BATTERIE)]
        # La batterie déclarée 'sans' PART dans le panier sans (contrat F14),
        # et jamais dans le panier avec malgré son mot-clé.
        self.assertIn('Batterie Dyness 10 kWh', sans)
        self.assertNotIn('Batterie Dyness 10 kWh', avec)
        # L'onduleur réseau déclaré 'avec' reste dans le panier avec malgré
        # son mot-clé (symétrique).
        self.assertIn('Onduleur réseau Huawei 5kW', avec)
        self.assertNotIn('Onduleur réseau Huawei 5kW', sans)


# ═══════════════════════════════════════════════════════════════════════════
# 5. L'ÉTUDE DE DIMENSIONNEMENT NE PEUT RIEN CASSER
# ═══════════════════════════════════════════════════════════════════════════
class LEtudeDeDimensionnementResteInoffensive(_Base):
    slug = 'l2opt-etude'

    def test_rafraichir_dimensionnement_ne_leve_jamais_et_ne_touche_rien(self):
        """``rafraichir_dimensionnement_devis`` porte ``recommandation`` ET
        ``recommandation_avec`` dans ``etude_params`` — et RIEN d'autre : ni
        statut, ni ligne, ni total, même quand le moteur explose."""
        # Un lead FACTURÉ : sans lui le profil serait vide et l'étude
        # s'arrêterait AVANT le moteur — le test ne prouverait plus rien.
        lead = self._lead(email='etude@example.com',
                          facture_hiver=Decimal('1200'))
        devis = Devis.objects.create(
            company=self.company, reference='DEV-L2OPT-ETUDE',
            client=self.client_obj, lead=lead,
            statut=Devis.Statut.ENVOYE, created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL)
        produit = self.produits['PAN550']
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('8'), prix_unitaire=Decimal('1100'))
        avant = (devis.statut, devis.lignes.count(), devis.total_ttc,
                 devis.etude_params)

        with patch('apps.ventes.dimensionnement.recommander_taille',
                   side_effect=RuntimeError('moteur en panne')):
            self.assertIsNone(
                services.rafraichir_dimensionnement_devis(devis, force=True))

        devis.refresh_from_db()
        self.assertEqual(
            (devis.statut, devis.lignes.count(), devis.total_ttc,
             devis.etude_params), avant)

    def test_le_balayage_lit_les_bornes_au_niveau_du_devis(self):
        """AMOT130 (C-AMOT-VER5-121) — chaque lecture de bornes batterie du
        balayage des tailles reçoit LE devis, par ses deux appelants
        (``rafraichir_dimensionnement_devis`` et ``_dimensionnement_variante``) :
        un devis envoyé au niveau 11 garde les bornes d'hier. Mutant : ôter
        ``devis=`` à l'un des trois maillons ⇒ ``None`` reçu, rouge."""
        from apps.ventes.horaire import batterie_lignes as module_bl
        from apps.ventes.profils_comparatifs import _dimensionnement_variante
        # Une VILLE : sans elle, pas de productible ⇒ ``balayer_tailles`` rend
        # ``[]`` avant toute composition et l'espion ne verrait jamais rien.
        lead = self._lead(email='amot130@example.com', ville='Casablanca',
                          facture_hiver=Decimal('1200'))
        devis = Devis.objects.create(
            company=self.company, reference='DEV-L2OPT-AMOT130',
            client=self.client_obj, lead=lead,
            statut=Devis.Statut.ENVOYE, created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL)
        produit = self.produits['PAN550']
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('8'), prix_unitaire=Decimal('1100'))
        # Import DANS le corps de ``balayer_tailles`` : on espionne le module SOURCE.
        vrai = module_bl.puissances_batterie_des_lignes
        recus = []

        def espion(*args, **kwargs):
            recus.append(getattr(kwargs.get('devis'), 'pk', None))
            return vrai(*args, **kwargs)

        for appel in (lambda: services.rafraichir_dimensionnement_devis(devis, force=True),
                      lambda: _dimensionnement_variante(devis, 'jour')):
            recus.clear()
            with patch.object(module_bl, 'puissances_batterie_des_lignes', espion):
                appel()
            self.assertTrue(recus, 'le balayage ne lit aucune borne batterie')
            self.assertEqual(set(recus), {devis.pk})


# ═══════════════════════════════════════════════════════════════════════════
# 6. LA DOCTRINE D'OPTIMUM (25/08/2026)
# ═══════════════════════════════════════════════════════════════════════════
def _ligne_tableau(panneaux, cout, economie, couverture, paliers=None):
    """Une ligne de tableau FABRIQUÉE — la forme que rend ``balayer_tailles``.

    Les tableaux de ces tests sont synthétiques À DESSEIN : ils épinglent la
    RÈGLE (quel pas est admis, jusqu'où on monte), pas les chiffres du
    catalogue. Les chiffres RÉELS du moteur sont épinglés, eux, par
    ``test_dimensionnement_exemples`` sur le catalogue semé.
    """
    payback = dimensionnement._payback(cout, economie)
    return {
        'panneaux': panneaux, 'kwc': round(panneaux * 0.55, 3),
        'composable': True,
        'payback_sans_annees': None if payback is None else round(payback, 2),
        'cout_sans_ttc': cout, 'economie_sans_mad': economie,
        'couverture_sans': couverture,
        'verdicts_bloquants_sans': [], 'verdicts_bloquants_avec': [],
        'batterie_disponible': bool(paliers),
        'payback_avec_annees': (paliers[0]['payback_annees']
                                if paliers else None),
        'residuel_kwh_mois': 400.0,
        'batterie_kwh': paliers[0]['capacite_kwh'] if paliers else 0.0,
        'balayage_stockage': list(paliers or []),
    }


def _palier_tableau(capacite, cout, economie, residuel):
    """Un palier de ``balayage_stockage`` FABRIQUÉ."""
    payback = dimensionnement._payback(cout, economie)
    return {
        'capacite_kwh': capacite, 'cout_ttc': cout, 'economie_mad': economie,
        'payback_annees': None if payback is None else round(payback, 2),
        'residuel_kwh_mois': residuel, 'tranche_apres': {'libelle': 'T'},
        'couverture': 0.7, 'taux_autoconso': 0.6,
        'remplissage': {'moyen': 1.0, 'pire_mois': {'ratio': 1.0}},
        'lignes': [], 'lignes_batterie': [],
    }


class LaDoctrineDOptimum(SimpleTestCase):
    """« L'optimum = celui qui réduit la facture le PLUS, avec un ROI
    raisonnable — pas seulement le meilleur payback. »

    LE MEILLEUR PAYBACK EST DEVENU LE POINT DE DÉPART, PLUS LE POINT
    D'ARRIVÉE : on monte tant que chaque dirham ajouté se rembourse dans la vie
    de ce qu'il achète — dix ans pour des panneaux, sept pour du stockage.

    Tous les écarts de payback de ces fixtures sont VOLONTAIREMENT supérieurs à
    ``EGALITE_PAYBACK_ANNEES`` : sinon c'est le départage historique (« à
    égalité, meilleure couverture ») qui choisirait, et ces tests ne
    prouveraient rien de la montée.
    """

    #: 8 panneaux = LE MEILLEUR PAYBACK (5,00 ans) — l'ancien choix.
    #: 9 panneaux : pas marginal 9 000 / 1 000 =  9,0 ans ≤ 10 → ADMIS.
    #: 10 panneaux : pas marginal 8 000 /   500 = 16,0 ans > 10 → REFUSÉ.
    TABLEAU = None

    def setUp(self):
        self.TABLEAU = [
            _ligne_tableau(8, 40000, 8000, 0.50),
            _ligne_tableau(9, 49000, 9000, 0.56),
            _ligne_tableau(10, 57000, 9500, 0.60),
        ]

    def test_les_deux_horizons_sont_ceux_de_la_duree_de_vie(self):
        """Le stockage vit moins longtemps que les panneaux, donc son dirham a
        moins de temps pour se rembourser : son seuil est le plus STRICT."""
        self.assertEqual(dimensionnement.HORIZON_MARGINAL_PV, 10)
        self.assertEqual(dimensionnement.HORIZON_MARGINAL_BATTERIE, 7)
        self.assertLess(dimensionnement.HORIZON_MARGINAL_BATTERIE,
                        dimensionnement.HORIZON_MARGINAL_PV)

    def test_un_pas_qui_ne_rapporte_rien_n_a_pas_de_prix(self):
        """« L'optimum s'arrête quand des panneaux en plus n'apportent que des
        gains négligeables » : aucun seuil de « négligeable » n'est inventé —
        un pas qui coûte sans rapporter n'a tout simplement PAS de ratio."""
        ratio = dimensionnement.ratio_pas_marginal
        self.assertEqual(ratio(100, 10, 200, 20), 10.0)
        self.assertIsNone(ratio(100, 10, 200, 10))   # coûte, ne rapporte rien
        self.assertIsNone(ratio(100, 10, 90, 8))     # moins cher ET moins bon
        self.assertEqual(ratio(100, 10, 90, 12), 0.0)  # gratuit et meilleur

    def test_la_montee_prend_la_plus_grande_taille_dont_chaque_pas_tient(self):
        """PIN DÉPLACÉ (25/08/2026) — ANCIEN : 8 panneaux (meilleur payback pur,
        5,00 ans). NOUVEAU : 9 panneaux (payback global 5,44 ans), parce que le
        9ᵉ panneau se rembourse en 9,0 ans, sous l'horizon de 10 ans. Le 10ᵉ,
        lui, mettrait 16,0 ans : la montée s'arrête là."""
        ancien = min(self.TABLEAU, key=lambda x: x['payback_sans_annees'])
        self.assertEqual(ancien['panneaux'], 8)

        reco, motivation = dimensionnement.choisir_recommandation(self.TABLEAU)
        self.assertEqual(reco['panneaux'], 9)
        self.assertEqual(reco['payback_sans_annees'], 5.44)
        self.assertIn('9.0', motivation)
        self.assertIn('10 ans', motivation)

    def test_le_payback_global_reste_sous_l_horizon(self):
        """LA PROPRIÉTÉ MATHÉMATIQUE, vérifiée plutôt qu'affirmée.

        Départ à 3,00 ans puis SIX pas marginaux à 9,50 ans chacun — tous
        admis. Si « chaque pas ≤ H » n'impliquait pas « payback global ≤ H »,
        la doctrine promettrait un ROI qu'elle ne tient pas. L'inégalité des
        médiants dit le contraire, et ce test le constate sur le vrai code.
        """
        tableau = [_ligne_tableau(8, 30000, 10000, 0.40)]
        cout, economie = 30000, 10000
        for rang in range(6):
            cout, economie = cout + 9500, economie + 1000
            tableau.append(_ligne_tableau(9 + rang, cout, economie,
                                          0.42 + 0.02 * rang))

        reco, _motivation = dimensionnement.choisir_recommandation(tableau)
        self.assertEqual(reco['panneaux'], 14, 'les six pas doivent passer')
        self.assertLessEqual(reco['payback_sans_annees'],
                             dimensionnement.HORIZON_MARGINAL_PV)
        # ... et il s'est bien DÉGRADÉ par rapport au départ : la doctrine
        # ACHÈTE de la réduction de facture avec du payback, elle ne prétend
        # pas faire mieux sur les deux tableaux à la fois.
        self.assertGreater(reco['payback_sans_annees'], 3.0)
        self.assertGreater(reco['economie_sans_mad'],
                           tableau[0]['economie_sans_mad'])

    def test_dossier_faible_retombe_sur_le_choix_pur_meilleur_payback(self):
        """GARDE DU DOSSIER FAIBLE : meilleur payback déjà au-delà de dix ans ⇒
        aucune montée. La nouvelle doctrine ne peut JAMAIS rendre un dossier
        plus mauvais qu'avant le 25/08."""
        self.assertFalse(dimensionnement.depart_dans_horizon(10.5))
        self.assertTrue(dimensionnement.depart_dans_horizon(10.0))
        self.assertFalse(dimensionnement.depart_dans_horizon(None))
        self.assertFalse(dimensionnement.depart_dans_horizon(0))

        faible = [_ligne_tableau(8, 100000, 8000, 0.50),
                  _ligne_tableau(9, 115000, 8400, 0.56)]
        reco, motivation = dimensionnement.choisir_recommandation(faible)
        self.assertEqual(reco['panneaux'], 8)
        self.assertEqual(reco, min(faible,
                                   key=lambda x: x['payback_sans_annees']))
        self.assertIn('10 ans', motivation)

    def test_horizon_ramene_au_meilleur_payback_reproduit_l_ancien_choix(self):
        """LE BOUTON EST BIEN LE BOUTON : ramener l'horizon au meilleur payback
        du dossier redonne, à la ligne près, le choix pur d'avant le 25/08."""
        with patch.object(dimensionnement, 'HORIZON_MARGINAL_PV', 5.0), \
                patch.object(dimensionnement,
                             'HORIZON_MARGINAL_BATTERIE', 5.0):
            reco, _motivation = dimensionnement.choisir_recommandation(
                self.TABLEAU)
        self.assertEqual(reco['panneaux'], 8)
        self.assertEqual(reco, min(self.TABLEAU,
                                   key=lambda x: x['payback_sans_annees']))

    # ── LA GRILLE CONJOINTE champ × stockage ────────────────────────────────
    def test_un_pas_de_stockage_est_juge_a_sept_ans(self):
        """5 → 10 kWh coûte 6,0 ans : ADMIS (≤ 7). 10 → 15 kWh en coûte 9,0 :
        REFUSÉ — et c'est bien le seuil BATTERIE qui l'arrête, puisque 9,0 ans
        passerait sans problème l'horizon de dix ans des panneaux."""
        grille = [_ligne_tableau(
            8, 20000, 8000, 0.50,
            paliers=[_palier_tableau(5.0, 30000, 10000, 320.0),
                     _palier_tableau(10.0, 42000, 12000, 260.0),
                     _palier_tableau(15.0, 51000, 13000, 230.0)])]
        reco, motivation = dimensionnement.choisir_recommandation_avec(grille)
        self.assertEqual(reco['batterie_kwh'], 10.0)
        self.assertEqual(reco['payback_avec_annees'], 3.5)
        self.assertIn('7 ans', motivation)
        self.assertLessEqual(reco['payback_avec_annees'],
                             dimensionnement.HORIZON_MARGINAL_PV)

    def test_un_pas_de_champ_est_juge_a_dix_ans(self):
        """Le MÊME pas de 9,0 ans, mais qui achète des PANNEAUX, est admis."""
        grille = [
            _ligne_tableau(8, 20000, 8000, 0.50,
                           paliers=[_palier_tableau(5.0, 30000, 10000, 320.0)]),
            _ligne_tableau(10, 26000, 9000, 0.60,
                           paliers=[_palier_tableau(5.0, 39000, 11000, 250.0)]),
        ]
        reco, motivation = dimensionnement.choisir_recommandation_avec(grille)
        self.assertEqual((reco['panneaux'], reco['batterie_kwh']), (10, 5.0))
        self.assertIn('10 ans', motivation)

    def test_un_pas_mixte_est_juge_au_seuil_du_stockage(self):
        """Un pas qui monte les DEUX dimensions n'est pas décomposable ici : il
        est jugé au seuil de son composant DOMINANT, le stockage (sept ans)."""
        courant = {'panneaux': 8, 'capacite_kwh': 5.0}
        self.assertEqual(
            dimensionnement.horizon_du_pas(
                courant, {'panneaux': 8, 'capacite_kwh': 10.0}),
            dimensionnement.HORIZON_MARGINAL_BATTERIE)
        self.assertEqual(
            dimensionnement.horizon_du_pas(
                courant, {'panneaux': 10, 'capacite_kwh': 5.0}),
            dimensionnement.HORIZON_MARGINAL_PV)
        self.assertEqual(
            dimensionnement.horizon_du_pas(
                courant, {'panneaux': 10, 'capacite_kwh': 10.0}),
            dimensionnement.HORIZON_MARGINAL_BATTERIE)

    def test_la_ligne_du_tableau_n_est_jamais_mutee(self):
        """``recommandation_avec`` rend une COPIE : la même ligne sert aussi la
        recommandation SANS batterie et reste dans ``tableau``, où le rapport
        l'imprime. La muter ferait afficher au tableau un stockage qu'il n'a
        pas évalué pour cette taille."""
        grille = [_ligne_tableau(
            8, 20000, 8000, 0.50,
            paliers=[_palier_tableau(5.0, 30000, 10000, 320.0),
                     _palier_tableau(10.0, 42000, 12000, 260.0)])]
        avant = dict(grille[0])
        reco, _motivation = dimensionnement.choisir_recommandation_avec(grille)
        self.assertEqual(reco['batterie_kwh'], 10.0)
        self.assertEqual(grille[0], avant)
        self.assertEqual(grille[0]['batterie_kwh'], 5.0)
        # La copie porte bien les colonnes « avec » du palier RETENU.
        self.assertEqual(reco['cout_avec_ttc'], 42000)
        self.assertEqual(reco['economie_avec_mad'], 12000)
        self.assertEqual(reco['residuel_kwh_mois'], 260.0)

    def test_grille_vide_ne_recommande_rien_et_le_dit(self):
        """Aucun point livrable ⇒ ``None`` + un motif en français, jamais une
        configuration inventée pour ne pas laisser l'écran vide."""
        reco, motivation = dimensionnement.choisir_recommandation_avec([])
        self.assertIsNone(reco)
        self.assertIn('aucune configuration', motivation)


# ═══════════════════════════════════════════════════════════════════════════
# 7. L'ÉCHELLE DE PALIERS BATTERIE
# ═══════════════════════════════════════════════════════════════════════════
#: Le CONTRAT, mot pour mot (PACT10) : la lane qui sert cette échelle à l'écran
#: code contre CES clés, ni plus ni moins. A1 (revue adversariale Fable,
#: 26/08/2026, AJOUT ADDITIF) — ``nb_modules``/``module_kwh`` généralisent
#: ``nb_batteries_5``/``10`` à tout calibre (16 kWh Deye BOS-B-Pack16 compris).
CLES_PALIER_ECHELLE = {
    'capacite_kwh', 'nb_batteries_5', 'nb_batteries_10',
    'nb_modules', 'module_kwh', 'nb_panneaux',
    'puissance_kwc', 'prix_ttc', 'economies_annuelles', 'payback_annees',
    'remplissage_ok', 'retenu',
}


class LEchelleDePaliersBatterie(_Base):
    """« more than just 2 batteries in the web page battery option ; extra
    batteries might add extra panels with extra cost, that is still fine »
    (fondateur, 25/08/2026).

    LA RÈGLE DU 24/08 EST RETOURNÉE, PAS ABANDONNÉE : « batteries toujours
    pleines » ne REJETTE plus un palier trop gros pour le champ — elle TIRE les
    panneaux nécessaires pour le charger.
    """

    slug = 'l2opt-echelle'

    def _devis_residentiel(self, *, email, occupation_jour=None,
                           facture_hiver=1200, roof_layout=None):
        lead = self._lead(email=email, ville='Casablanca',
                          facture_hiver=Decimal(str(facture_hiver)),
                          ete_differente=False,
                          **({'occupation_jour': occupation_jour}
                             if occupation_jour else {}))
        return Devis.objects.create(
            company=self.company, reference='DEV-ECH-%s' % email.split('@')[0],
            client=self.client_obj, lead=lead,
            statut=Devis.Statut.BROUILLON, created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL,
            roof_layout=roof_layout, etude_params={})

    def test_le_contrat_la_monotonie_et_le_palier_retenu(self):
        """UN SEUL balayage pour les trois garanties structurelles (le calcul
        coûte douze jours types par taille de champ sondée)."""
        devis = self._devis_residentiel(email='echelle@example.com')
        # Le bloc de dimensionnement d'abord : il fixe les MÊMES entrées que
        # l'échelle (jamais un second calcul sur d'autres hypothèses). Il ne
        # décide en revanche PLUS du palier marqué « retenu » — voir plus bas.
        bloc = services.rafraichir_dimensionnement_devis(devis, force=True)
        self.assertIsNotNone(bloc, 'profil non exploitable : le test ne '
                                   'prouverait plus rien')

        # Finding #5b (revue critique 25/08/2026) — « Retenu pour ce devis »
        # doit suivre les LIGNES RÉELLEMENT VENDUES, pas l'optimum du moteur :
        # le générateur pose les lignes sur un champ ARRONDI (``autoFillLines``
        # cible ``round(kwc/5)×5``), si bien que les deux capacités divergent
        # régulièrement — la pilule affichait alors le prix d'une AUTRE
        # capacité que celle du devis. On vend donc ici UNE batterie de 10 kWh
        # (9,22 kWh UTILES d'après sa fiche technique, cf. le catalogue de
        # cette classe) et c'est CETTE capacité que le marquage doit désigner.
        LigneDevis.objects.create(
            devis=devis, produit=self.produits['BAT10'],
            designation='Batterie Dyness 10 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('30000'))

        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertIsInstance(echelle, list)
        self.assertTrue(
            echelle,
            'aucun palier de batterie dérivable sur un profil pourtant '
            'exploitable — l\'écran batterie serait vide')

        for palier in echelle:
            self.assertEqual(set(palier), CLES_PALIER_ECHELLE, palier)
            self.assertGreater(palier['capacite_kwh'], 0, palier)
            self.assertGreater(palier['nb_panneaux'], 0, palier)
            self.assertGreater(palier['prix_ttc'], 0, palier)
            self.assertIsInstance(palier['nb_batteries_5'], int)
            self.assertIsInstance(palier['nb_batteries_10'], int)
            self.assertIsInstance(palier['remplissage_ok'], bool)
            self.assertIsInstance(palier['retenu'], bool)
            # A1 — nb_modules/module_kwh généralisent nb_batteries_5/10 à
            # tout calibre ; sur ce fixture (5/10 kWh seulement), nb_modules
            # égale la somme des deux anciennes clés.
            self.assertIsInstance(palier['nb_modules'], int)
            self.assertGreater(palier['nb_modules'], 0, palier)
            self.assertEqual(
                palier['nb_modules'],
                palier['nb_batteries_5'] + palier['nb_batteries_10'], palier)
            self.assertIn(palier['module_kwh'], (5.0, 10.0), palier)
            # Règle #4 : aucun prix d'achat, aucune marge ne fuit ici.
            self.assertNotIn('prix_achat', palier)
            self.assertNotIn('marge', palier)

        capacites = [p['capacite_kwh'] for p in echelle]
        self.assertEqual(capacites, sorted(set(capacites)),
                         'les paliers ne montent pas strictement : %s'
                         % capacites)
        # Plus de batteries ⇒ jamais MOINS de panneaux (le champ est tiré par
        # la banque à charger).
        panneaux = [p['nb_panneaux'] for p in echelle]
        for avant, apres in zip(panneaux, panneaux[1:]):
            self.assertGreaterEqual(
                apres, avant,
                'le champ DIMINUE quand la banque grandit : %s' % panneaux)
        # ``remplissage_ok=False`` ne peut être que le DERNIER palier.
        for palier in echelle[:-1]:
            self.assertTrue(palier['remplissage_ok'], palier)

        # ── Finding #5b — le marquage suit les LIGNES, jamais le moteur ──────
        vendue = dimensionnement.capacite_batterie_des_lignes(devis)
        self.assertIsNotNone(
            vendue, 'la ligne batterie vendue doit être lue : sans elle le '
                    'test ne prouverait plus rien')
        self.assertGreater(vendue, 0)

        retenus = [p for p in echelle if p['retenu']]
        correspond = [p for p in echelle
                      if abs(p['capacite_kwh'] - vendue) < 0.05]
        # L'INVARIANT, sans condition : un palier est marqué SI ET SEULEMENT SI
        # l'échelle propose EXACTEMENT la capacité vendue — jamais un marquage
        # approché (le prix affiché serait celui d'un autre kit), jamais deux.
        self.assertEqual(
            bool(retenus), bool(correspond),
            'marquage et capacité vendue (%s kWh) divergent : %s'
            % (vendue, capacites))
        self.assertLessEqual(len(retenus), 1, capacites)
        for palier in retenus:
            self.assertAlmostEqual(palier['capacite_kwh'], vendue, places=1)

    def test_bathomo_devis_a_5_kwh_echelle_denominee_en_5_kwh_seulement(self):
        """BATHOMO (fondateur 26/08/2026) — « if the quote has 5 kWh
        batteries the web page should only show 5 kWh batteries ». Ce devis
        vend une ligne 5 kWh ; le catalogue de cette classe porte AUSSI le
        10 kWh (en stock) — sans le pin, certains rangs choisiraient le
        10 kWh (économie/tie-break). Avec le pin, TOUS les rangs restent en
        modules 5 kWh, jusqu'à ce que le champ (ou le toit) arrête
        l'échelle."""
        devis = self._devis_residentiel(email='pin5-ech@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=self.produits['BAT5'],
            designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('16000'))

        self.assertEqual(dimensionnement.module_batterie_du_devis(devis), 5.0)

        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(echelle, 'échelle vide : le test ne prouverait rien')
        for palier in echelle:
            self.assertEqual(
                palier['nb_batteries_10'], 0,
                'un rang de l\'échelle a basculé vers le 10 kWh alors que '
                'ce devis vend du 5 kWh : %s' % palier)
            self.assertGreater(palier['nb_batteries_5'], 0, palier)

    def test_bathomo_10_kwh_a_stock_zero_jamais_laddere(self):
        """BATHOMO — LE bug réel : ``BAT-DEY-10`` à 0 en stock (aucune ligne
        vendue sur ce devis, donc aucun pin) ne doit JAMAIS apparaître dans
        l'échelle — même garde que la composition (``_batterie_en_stock``),
        héritée automatiquement puisque le balayage compose CHAQUE rang par
        ``composition_residentielle``."""
        Produit.objects.filter(pk=self.produits['BAT10'].pk).update(
            quantite_stock=0)
        devis = self._devis_residentiel(email='stock0-ech@example.com')
        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(echelle, 'échelle vide : le test ne prouverait rien')
        for palier in echelle:
            self.assertEqual(
                palier['nb_batteries_10'], 0,
                'un rang propose du 10 kWh alors que son stock est à 0 : %s'
                % palier)
            self.assertGreater(palier['nb_batteries_5'], 0, palier)

    def test_f1_ladder_module_du_devis_survit_a_son_propre_stock_a_zero(self):
        """F1 (revue adversariale 26/08/2026) — un devis qui vend DÉJÀ du
        5 kWh voit son 5 kWh tomber à 0 en stock : l'échelle reste
        DÉNOMMÉE EN 5 kWh (le pin bypasse le stock), jamais repeinte en
        10 kWh — un module que ce devis ne vend PAS."""
        devis = self._devis_residentiel(email='f1-pin-stock0@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=self.produits['BAT5'],
            designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('16000'))
        Produit.objects.filter(pk=self.produits['BAT5'].pk).update(
            quantite_stock=0)

        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(echelle, 'échelle vide : le pin devait garder la '
                                 'page vivante malgré le stock à 0')
        for palier in echelle:
            self.assertEqual(
                palier['nb_batteries_10'], 0,
                'un rang a basculé vers le 10 kWh alors que ce devis vend '
                'du 5 kWh (même hors stock) : %s' % palier)
            self.assertGreater(palier['nb_batteries_5'], 0, palier)

    def test_f1_ladder_reste_vivante_les_deux_calibres_a_zero_en_stock(self):
        """F1 — SCÉNARIO EXACT DE L'INCIDENT : un devis vend du 5 kWh, et les
        DEUX calibres du catalogue tombent à 0 en stock (un fournisseur en
        rupture des deux côtés) — l'échelle ne meurt PAS silencieusement sur
        ce devis pourtant déjà vendu."""
        devis = self._devis_residentiel(email='f1-pin-both0@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=self.produits['BAT5'],
            designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('16000'))
        Produit.objects.filter(
            pk__in=[self.produits['BAT5'].pk, self.produits['BAT10'].pk],
        ).update(quantite_stock=0)

        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(
            echelle,
            "l'échelle est morte alors que le devis vend déjà une batterie "
            '— exactement le bug que F1 corrige')
        for palier in echelle:
            self.assertEqual(palier['nb_batteries_10'], 0, palier)
            self.assertGreater(palier['nb_batteries_5'], 0, palier)

    def test_f6_module_du_devis_generalise_a_un_calibre_hors_5_10(self):
        """F6 (revue adversariale 26/08/2026) — un devis qui vend le VRAI
        Deye BOS-B-Pack16 (16 kWh, présent dans les gammes) doit garder son
        pin lui aussi : un whitelist figé sur 5/10 le perdait
        SILENCIEUSEMENT, retombant sur un re-choix catalogue — la MÊME
        violation que F1."""
        bat16 = Produit.objects.create(
            company=self.company,
            nom='Batterie Deye BOS-B Pro haute tension — 16 kWh',
            sku='BAT16-%s' % self.slug, prix_vente=Decimal('40000'),
            prix_achat=Decimal('1'), quantite_stock=10)
        devis = self._devis_residentiel(email='f6-16kwh@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=bat16,
            designation='Batterie Deye BOS-B Pro haute tension — 16 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('40000'))
        self.assertEqual(
            dimensionnement.module_batterie_du_devis(devis), 16.0)

    def test_a1_pin_sans_correspondance_omet_l_echelle_jamais_un_repli(self):
        """A1 (revue adversariale Fable, 26/08/2026) — le 16 kWh du test F6
        ci-dessus n'a AUCUNE fiche technique (aucune tension mesurée) : sous
        un onduleur qui DÉCLARE une plage (40-60 V, cf. ``_Base``), il
        n'entre PAS dans le vivier compatible — « honest absence beats a
        wrong pairing » : l'échelle entière est OMISE (``[]``), jamais
        repeinte en 5/10 kWh (un calibre que ce devis ne vend pas)."""
        bat16_sans_fiche = Produit.objects.create(
            company=self.company,
            nom='Batterie Deye BOS-B Pro haute tension — 16 kWh',
            sku='BAT16NOFICHE-%s' % self.slug, prix_vente=Decimal('40000'),
            prix_achat=Decimal('1'), quantite_stock=10)
        devis = self._devis_residentiel(email='a1-pin-sans-match@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=bat16_sans_fiche,
            designation='Batterie Deye BOS-B Pro haute tension — 16 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('40000'))
        self.assertEqual(
            dimensionnement.module_batterie_du_devis(devis), 16.0)
        self.assertEqual(
            dimensionnement.echelle_paliers_batterie(devis), [],
            "l'échelle n'est pas vide : elle a dû repeindre le devis dans "
            'un autre calibre que le 16 kWh vendu')

    def test_a1_pin_16_kwh_compatible_denomme_l_echelle_en_16_kwh(self):
        """A1 — un calibre 16 kWh COMPATIBLE (tension mesurée dans la plage
        déclarée) doit, lui, dénommer TOUTE l'échelle — jamais un rang qui
        bascule vers 5/10 kWh au passage d'une cible qui ne tombe pas
        exactement sur un multiple de 16."""
        # Les Dyness 5/10 kWh du catalogue de cette classe sont ELLES AUSSI
        # compatibles (même onduleur) : sans les écarter, la préférence de
        # marque ``dyness_compat or batteries_compat`` les retiendrait à la
        # place du Deye 16 kWh — ce test veut prouver le calibre 16 kWh
        # PRÉCISÉMENT, pas la préférence de marque (couverte ailleurs).
        FicheTechnique.objects.filter(
            produit__in=[self.produits['BAT5'], self.produits['BAT10']],
        ).update(bat_v_nominal=Decimal('1000.0'))
        bat16_compatible = Produit.objects.create(
            company=self.company,
            nom='Batterie Deye BOS-B Pack16 — 16 kWh',
            sku='BAT16OK-%s' % self.slug, prix_vente=Decimal('40000'),
            prix_achat=Decimal('1'), quantite_stock=10)
        FicheTechnique.objects.create(
            company=self.company, produit=bat16_compatible,
            type_fiche='batterie',
            bat_kwh_nominal=Decimal('16.00'), bat_kwh_usable=Decimal('14.40'),
            bat_dod_pct=Decimal('90.0'), bat_v_nominal=Decimal('51.2'),
            bat_max_charge_kw=Decimal('6.00'))
        devis = self._devis_residentiel(email='a1-pin-16-ok@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=bat16_compatible,
            designation='Batterie Deye BOS-B Pack16 — 16 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('40000'))
        self.assertEqual(
            dimensionnement.module_batterie_du_devis(devis), 16.0)

        echelle = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(echelle, 'échelle vide : le test ne prouverait rien')
        for palier in echelle:
            self.assertEqual(palier['module_kwh'], 16.0, palier)
            self.assertGreater(palier['nb_modules'], 0, palier)
            # 16 kWh n'est NI 5 NI 10 : les anciennes clés restent correctes
            # mais MUETTES (généralisation additive, jamais un mensonge).
            self.assertEqual(palier['nb_batteries_5'], 0, palier)
            self.assertEqual(palier['nb_batteries_10'], 0, palier)
            self.assertAlmostEqual(
                palier['capacite_kwh'], palier['nb_modules'] * 14.40,
                places=1, msg=palier)

    def test_f6_filtre_variante_sans_exclut_les_lignes_option_sans(self):
        """F6 — même filtre que ``facteur_remise_du_devis`` : une ligne
        marquée ``variante='sans'`` (L-2OPT, l'option qui ne vend jamais de
        batterie) n'entre pas dans la lecture, même si elle portait — par
        accident de données — une désignation batterie."""
        devis = self._devis_residentiel(email='f6-variante-sans@example.com')
        LigneDevis.objects.create(
            devis=devis, produit=self.produits['BAT5'],
            designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('16000'),
            variante='sans')
        self.assertIsNone(dimensionnement.module_batterie_du_devis(devis))

    def test_le_plafond_du_toit_borne_chaque_palier(self):
        """La CONTENANCE MESURÉE est un plafond physique : l'échelle ne propose
        jamais des panneaux qui ne tiennent pas, et un toit plus petit ne peut
        que RESTREINDRE la liste — jamais l'allonger.

        RÉ-ANCRÉ LE 28/08/2026 (MAX RÉEL, ordre fondateur) : la borne était
        exercée via un layout à COMPTE DÉCLARÉ seul (``result.panels`` sans un
        panneau sérialisé). Ce compte-là n'est plus une borne de toit — c'est
        la cible vendue, et la prendre pour un plafond effondrait la carte Max
        de tout devis automatique. La borne qui reste est la contenance
        MESURÉE ; le second bloc épingle justement qu'un compte déclaré seul ne
        borne PLUS rien.
        """
        sans_toit = self._devis_residentiel(email='sanstoit@example.com')
        libre = dimensionnement.echelle_paliers_batterie(sans_toit)

        plafond = 6
        avec_toit = self._devis_residentiel(
            email='avectoit@example.com',
            roof_layout={'scenario': 'reseau', 'panelWatt': 550,
                         'result': {'panels': plafond,
                                    'kwc': round(plafond * 550 / 1000.0, 3)}})
        self.assertEqual(dimensionnement.plafond_toit_du_devis(avec_toit),
                         plafond)
        with patch('apps.ventes.calepinage_options.capacite_toit_du_devis',
                   return_value=plafond):
            borne = dimensionnement.echelle_paliers_batterie(avec_toit)

        for palier in borne:
            self.assertLessEqual(
                palier['nb_panneaux'], plafond,
                'un palier propose %d panneaux sur un toit qui en porte %d'
                % (palier['nb_panneaux'], plafond))
        self.assertLessEqual(
            len(borne), len(libre),
            'le plafond du toit a ALLONGÉ l\'échelle : %s vs %s'
            % ([p['capacite_kwh'] for p in borne],
               [p['capacite_kwh'] for p in libre]))

        # LE COMPTE DÉCLARÉ SEUL NE BORNE PLUS RIEN (28/08/2026) : sans mesure
        # ni mur physique, ce devis se comporte comme un devis SANS layout.
        with patch.object(dimensionnement_devis, 'plafond_physique_du_devis',
                          return_value=None):
            declare = dimensionnement.echelle_paliers_batterie(avec_toit)
        self.assertEqual(
            [p['nb_panneaux'] for p in declare],
            [p['nb_panneaux'] for p in libre],
            'le compte déclaré (%d) a borné l\'échelle alors que rien n\'est '
            'mesurable — la conflation dessin/contenance est revenue' % plafond)

    # ── LA BORNE DE TOIT EST LA CONTENANCE, PAS LE DESSIN (26/08/2026) ───────
    #
    # MÊME CONFLATION QUE LA CARTE « MAX », MÊME CORRECTION. ``max_champ``
    # bornait le champ que ``champ_minimal`` a le droit de tirer pour REMPLIR
    # une banque, et il le bornait au nombre de panneaux DESSINÉS. Sur un devis
    # calepiné, un palier que le toit peut nourrir se retrouvait donc grisé
    # « ne se remplit pas » — et l'échelle S'ARRÊTAIT là, escamotant toutes les
    # capacités supérieures.

    @staticmethod
    def _layout_extensible(dessines=18, colonnes=6):
        """Un calepinage RÉEL : ``dessines`` panneaux posés sur un grand toit.

        Mêmes conventions que ``test_calepinage_options.toit`` (azimut 0, pas
        2,4 m × 1,2 m, contour 24 m × 16 m) : la géométrie en tient BEAUCOUP
        plus que ce qui est dessiné — c'est tout l'objet de ces tests.
        """
        import math
        olng, olat = -7.58, 33.57
        deg2m = math.pi / 180 * 6378137.0
        coslat = math.cos(olat * math.pi / 180)

        def lnglat(x, y):
            return [olng + x / (deg2m * coslat), olat + y / deg2m]

        panneaux = [{'cx': round(-(-6.0 + c * 2.4), 3),
                     'cy': round(-2.0 + r * 1.2, 3)}
                    for r in range(dessines // colonnes)
                    for c in range(colonnes)]
        return {
            'scenario': 'reseau', 'panelWatt': 550,
            'zones': [{
                'id': 'z1', 'label': 'Pan Sud',
                'vertices': [lnglat(-12, -8), lnglat(12, -8),
                             lnglat(12, 8), lnglat(-12, 8)],
                'obstacles': [], 'roofType': 'flat', 'pitchDeg': 0,
                'facingAzimuthDeg': 0,
                'geometry': {'azimuthDeg': 0, 'tiltDeg': 15,
                             'origin': [olng, olat],
                             'count': len(panneaux), 'panels': panneaux},
            }],
            'result': {'panels': len(panneaux),
                       'kwc': round(len(panneaux) * 550 / 1000.0, 3)},
        }

    def test_la_borne_de_champ_est_la_CONTENANCE_pas_le_dessin(self):
        """Le devis dessine 18 panneaux ; le toit en tient 78. C'est 78 qui
        borne le champ que l'échelle peut tirer pour remplir une banque."""
        devis = self._devis_residentiel(
            email='contenance@example.com',
            roof_layout=self._layout_extensible())
        # Les DEUX lectures du toit, et elles disent des choses différentes :
        # c'est précisément la confusion qui a causé le bug.
        self.assertEqual(dimensionnement.plafond_toit_du_devis(devis), 18,
                         'le DESSIN doit rester ce qu\'il est (resync)')
        self.assertEqual(dimensionnement.contenance_toit_du_devis(devis), 78,
                         'la CONTENANCE mesurée sur le polygone réel')

    def test_un_palier_que_le_TOIT_peut_nourrir_n_est_plus_grise(self):
        """LE BUG, ET SA CORRECTION, SUR LA VRAIE ÉCHELLE.

        On dérive DEUX fois la même échelle sur le MÊME devis : une fois avec
        la contenance mesurée (le comportement corrigé), une fois en neutralisant
        la mesure — ce qui fait retomber la borne sur le DESSIN, exactement
        l'ancien comportement. Les deux doivent DIVERGER : un champ tiré au-delà
        des panneaux DESSINÉS, et une échelle qui ne se fait plus tronquer.
        """
        # POURQUOI 12 PANNEAUX DESSINÉS, ET PAS 18 — LA DÉRIVATION, MESURÉE.
        # ``max_champ`` est le MINIMUM de trois bornes : ``MAX_PANNEAUX_BALAYAGE``
        # (120), la FALAISE (``ceil(parité × FACTEUR_MAX_FALAISE)``) et le toit.
        # Une première version dessinait 18 panneaux et les deux ancrages
        # rendaient LA MÊME échelle — la garde de régime ci-dessous l'a dit :
        # « [8, 11, 13, 15, 18, 18] == [8, 11, 13, 15, 18, 18] ». La raison est
        # arithmétique : sans borne de toit cette échelle plafonne à 18, donc
        # la falaise vaut 18 pour ce profil (parité = 9 panneaux, × 2,0). Un
        # dessin à 18 égalait la falaise : la borne de toit n'était JAMAIS
        # active, et le test ne pouvait rien prouver.
        # À 12 dessinés, les trois bornes se séparent enfin :
        #   ancre DESSIN     → max_champ = min(120, 18, 12) = 12  (tronque)
        #   ancre CONTENANCE → max_champ = min(120, 18, 76) = 18  (ne tronque pas)
        # Les paliers qui réclament 13, 15 puis 18 panneaux sont donc hors de
        # portée de l'ancien ancrage et à portée du nouveau — exactement le
        # régime que ce test doit exercer.
        devis = self._devis_residentiel(
            email='paliercontenance@example.com',
            roof_layout=self._layout_extensible(dessines=12))
        dessines, contenance = 12, 76
        self.assertEqual(dimensionnement.plafond_toit_du_devis(devis),
                         dessines)
        self.assertEqual(dimensionnement.contenance_toit_du_devis(devis),
                         contenance)
        echelle_contenance = dimensionnement.echelle_paliers_batterie(devis)
        # L'ANCRE DE RÉFÉRENCE (28/08/2026) : l'ancien ancrage « dessin » a
        # DISPARU par construction — sans mesure, la borne retombe désormais
        # sur le MUR PHYSIQUE du tracé, jamais sur le compte dessiné. Pour
        # continuer d'exercer le régime « une borne basse tronque, la mesure
        # libère », on rejoue donc l'échelle avec un mur ARTIFICIELLEMENT bas,
        # égal au dessin d'hier (12) : mêmes nombres, même divergence, et la
        # garde de régime ci-dessous garde exactement son pouvoir d'alerte.
        with patch('apps.ventes.calepinage_options.capacite_toit_du_devis',
                   return_value=None), \
                patch.object(dimensionnement_devis,
                             'plafond_physique_du_devis',
                             return_value=dessines):
            echelle_dessin = dimensionnement.echelle_paliers_batterie(devis)

        # Les deux échelles doivent EXISTER : une liste vide ferait lever les
        # ``max()`` plus bas et masquerait le vrai signal derrière une
        # ValueError.
        self.assertTrue(echelle_contenance,
                        'échelle vide : le test ne prouverait rien')
        self.assertTrue(echelle_dessin,
                        'échelle de référence vide : rien à comparer')
        champs_contenance = [p['nb_panneaux'] for p in echelle_contenance]
        champs_dessin = [p['nb_panneaux'] for p in echelle_dessin]

        # LE RÉGIME EST POSÉ, PAS ESPÉRÉ — et cette garde a DÉJÀ payé : c'est
        # elle qui a signalé que le premier fixture (18 dessinés = la falaise)
        # ne prouvait rien. Si la falaise de ce profil redescendait au niveau
        # du dessin, les deux échelles se confondraient de nouveau et le test
        # doit ROUGIR pour le dire, jamais passer en silence.
        self.assertNotEqual(
            champs_contenance, champs_dessin,
            'le fixture n\'exerce plus le régime : les deux ancrages donnent '
            'la même échelle (%s). La borne de toit n\'est active que si le '
            'DESSIN (%s) est sous la falaise du profil — redescendre le '
            'nombre de panneaux dessinés, ou prendre un profil qui en '
            'réclame davantage.' % (champs_contenance, dessines))

        # 1. L'ANCIEN ANCRAGE PLAFONNE AU DESSIN — c'est ce qu'il faisait, et
        #    c'est ce qui grisait des paliers que le toit peut nourrir.
        self.assertLessEqual(max(champs_dessin), dessines)
        # 2. LA GARDE CENTRALE : le champ est désormais TIRÉ AU-DELÀ du dessin.
        #    Cette ligne rougit le jour où la borne retombe sur le dessin.
        self.assertGreater(max(champs_contenance), dessines)
        # 3. Sans jamais dépasser ce que le toit tient réellement.
        self.assertLessEqual(max(champs_contenance), contenance)
        # 4. L'échelle n'est plus tronquée : elle propose au moins autant de
        #    paliers qu'avec l'ancienne borne.
        self.assertGreaterEqual(len(echelle_contenance), len(echelle_dessin))
        # 5. Aucun palier ne ment sur le toit.
        for palier in echelle_contenance:
            self.assertLessEqual(palier['nb_panneaux'], contenance)

    def test_un_toit_SATURE_laisse_l_echelle_inchangee(self):
        """CONVERGENCE HONNÊTE : quand le dessin occupe déjà toute la
        contenance, la borne ne bouge pas d'un panneau."""
        # Contour serré autour de la pose : aucun emplacement de plus ne passe
        # le test de contenance (cf. test_calepinage_options).
        layout = self._layout_extensible()
        import math
        olng, olat = -7.58, 33.57
        deg2m = math.pi / 180 * 6378137.0
        coslat = math.cos(olat * math.pi / 180)

        def lnglat(x, y):
            return [olng + x / (deg2m * coslat), olat + y / deg2m]

        layout['zones'][0]['vertices'] = [lnglat(-8.0, -2.6), lnglat(8.0, -2.6),
                                          lnglat(8.0, 2.6), lnglat(-8.0, 2.6)]
        devis = self._devis_residentiel(email='sature@example.com',
                                        roof_layout=layout)
        self.assertEqual(dimensionnement.plafond_toit_du_devis(devis), 18)
        self.assertEqual(dimensionnement.contenance_toit_du_devis(devis), 18)
        for palier in dimensionnement.echelle_paliers_batterie(devis):
            self.assertLessEqual(palier['nb_panneaux'], 18)

    def test_sans_calepinage_aucune_borne_de_toit(self):
        """Repli EXACT sur le comportement d'avant : pas de layout ⇒ pas de
        plafond de toit du tout, seulement les garde-fous de calcul."""
        devis = self._devis_residentiel(email='sansplan@example.com')
        self.assertIsNone(dimensionnement.contenance_toit_du_devis(devis))

    def test_le_profil_absent_reclame_moins_de_panneaux_pour_la_meme_banque(
            self):
        """CONSÉQUENCE PRÉDITE PAR LE FONDATEUR — un foyer ABSENT en journée
        autoconsomme moins directement, donc son surplus quotidien est PLUS
        GROS à champ égal, donc la même banque se remplit avec MOINS de
        panneaux. Son échelle est mécaniquement plus généreuse.

        Les deux profils ont la MÊME facture : seule l'occupation change.
        """
        present = self._devis_residentiel(email='present-ech@example.com',
                                          occupation_jour='present')
        absent = self._devis_residentiel(email='absent-ech@example.com',
                                         occupation_jour='absent')
        ech_present = dimensionnement.echelle_paliers_batterie(present)
        ech_absent = dimensionnement.echelle_paliers_batterie(absent)
        self.assertTrue(ech_present and ech_absent,
                        'échelle vide : le test ne prouverait rien')

        print('')
        print('ECHELLE BATTERIE — present vs absent (meme facture)')
        for titre, echelle in (('present', ech_present),
                               ('absent ', ech_absent)):
            print('  %s : %s' % (titre, ', '.join(
                '%s kWh -> %d pan.' % (p['capacite_kwh'], p['nb_panneaux'])
                for p in echelle)))

        par_capacite_present = {p['capacite_kwh']: p['nb_panneaux']
                                for p in ech_present}
        communes = [p for p in ech_absent
                    if p['capacite_kwh'] in par_capacite_present]
        self.assertTrue(communes, 'aucune capacité commune à comparer')
        for palier in communes:
            self.assertLessEqual(
                palier['nb_panneaux'],
                par_capacite_present[palier['capacite_kwh']],
                'à %s kWh, le profil ABSENT réclame plus de panneaux que le '
                'profil PRÉSENT — le surplus ne serait plus le sien'
                % palier['capacite_kwh'])
        self.assertGreaterEqual(
            len(ech_absent), len(ech_present),
            'l\'échelle du profil absent doit être au moins aussi généreuse')

    def test_un_devis_non_residentiel_ou_sans_facture_rend_une_liste_vide(self):
        """Rien de dérivable ⇒ liste VIDE, jamais un chiffre inventé pour
        remplir l'écran."""
        agricole = self._devis_residentiel(email='agricole-ech@example.com')
        agricole.mode_installation = Devis.ModeInstallation.AGRICOLE
        agricole.save(update_fields=['mode_installation'])
        self.assertEqual(dimensionnement.echelle_paliers_batterie(agricole), [])

        sans_facture = Devis.objects.create(
            company=self.company, reference='DEV-ECH-VIDE',
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            created_by=self.user,
            mode_installation=Devis.ModeInstallation.RESIDENTIEL,
            etude_params={})
        self.assertEqual(
            dimensionnement.echelle_paliers_batterie(sans_facture), [])

    def test_le_moteur_en_panne_rend_une_liste_vide_sans_lever(self):
        """Un aperçu ne casse jamais un écran (et n'écrit rien)."""
        devis = self._devis_residentiel(email='panne-ech@example.com')
        with patch.object(dimensionnement_devis, '_echelle_paliers_batterie',
                          side_effect=RuntimeError('moteur en panne')):
            self.assertEqual(
                dimensionnement.echelle_paliers_batterie(devis), [])

    # ── Fondateur 04/12/2026 — page client : le champ vendu est un PLANCHER ──
    def _devis_vendu(self, email, panneaux):
        devis = self._devis_residentiel(email=email)
        for sku, designation, quantite, prix in (
                ('PAN550', 'Panneau Jinko 550W', panneaux, '1100'),
                ('ONDH5', 'Onduleur hybride Deye 5kW Monophasé', 1, '17000'),
                ('BAT5', 'Batterie Dyness 5 kWh', 1, '16000')):
            if quantite:
                LigneDevis.objects.create(
                    devis=devis, produit=self.produits[sku],
                    designation=designation, quantite=Decimal(quantite),
                    prix_unitaire=Decimal(prix))
        return devis

    def test_page_client_jamais_moins_de_panneaux_que_le_devis(self):
        """Le défaut vu par le fondateur (16 → 15 en ajoutant une batterie) :
        sur la page client, aucun palier n'a moins de panneaux que le devis,
        alors que l'échelle interne (re-dimensionnement libre) en propose
        moins sur ce même devis. Le palier vendu = le devis, au TTC près."""
        vendus = 16
        ttc = 100000.0
        devis = self._devis_vendu('plancher-ech@example.com', vendus)
        libre = dimensionnement.echelle_paliers_batterie(devis)
        self.assertTrue(
            any(p['nb_panneaux'] < vendus for p in libre),
            'la fixture ne reproduit plus le cas « moins de panneaux » : %s'
            % [p['nb_panneaux'] for p in libre])

        echelle = dimensionnement.echelle_paliers_batterie(
            devis, plancher_vendu=True, ttc_offert=ttc)
        self.assertTrue(echelle, 'aucun palier sur le champ vendu')
        for palier in echelle:
            self.assertEqual(set(palier), CLES_PALIER_ECHELLE | CLES_PAGE_CLIENT,
                             palier)
            self.assertGreaterEqual(palier['nb_panneaux'], vendus, palier)
            self.assertEqual(palier['panneaux_ajoutes'],
                             palier['nb_panneaux'] - vendus, palier)
            self.assertIsInstance(palier['remplissage_ok'], bool)
            self.assertIsNone(palier['toit_accueille'], palier)  # sans calepinage
        retenus = [p for p in echelle if p['retenu']]
        self.assertEqual(len(retenus), 1, echelle)
        self.assertEqual(retenus[0]['nb_panneaux'], vendus)
        self.assertEqual(retenus[0]['prix_ttc'], ttc)
        self.assertIs(retenus[0]['onduleur_conserve'], True)

        # Sans panneau ajouté, seul l'écart de modules batterie est chiffré.
        facteur = dimensionnement_devis.facteur_remise_du_devis(devis)
        module_ttc = 16000 * dimensionnement._facteur_ttc_ligne(
            self.produits['BAT5'], 'Batterie Dyness 5 kWh', devis.taux_tva,
            self.company)
        for palier in echelle:
            if palier['panneaux_ajoutes'] == 0:
                attendu = ttc + facteur * (palier['nb_modules'] - 1) * module_ttc
                self.assertAlmostEqual(palier['prix_ttc'], attendu, delta=1.0,
                                       msg=palier)

    def test_page_client_sans_panneau_vendu_lisible_rend_une_liste_vide(self):
        """Champ vendu illisible ⇒ rien à prendre pour plancher : liste vide,
        jamais un champ inventé."""
        devis = self._devis_vendu('plancher-vide@example.com', 0)
        self.assertEqual(dimensionnement.echelle_paliers_batterie(
            devis, plancher_vendu=True, ttc_offert=100000.0), [])


#: Clés que la PAGE CLIENT ajoute à chaque palier (fondateur 04/12/2026).
CLES_PAGE_CLIENT = {'panneaux_ajoutes', 'toit_accueille', 'onduleur_conserve',
                    'onduleur_propose'}


class EchellePlancherVenduTests(SimpleTestCase):
    """``paliers_plancher_vendu.echelle_plancher_vendu`` sur des sondes
    DOUBLURES : le champ vendu est un plancher, le toit est dit, l'onduleur se
    juge par l'ÉCRÊTAGE SIMULÉ (D2, jamais la règle des 80 %), le prix est
    ancré sur le TTC du devis (fondateur 04/12/2026)."""

    PRIX_MODULE = 19200.0     # catalogue TTC d'un module 5 kWh
    PAR_PANNEAU = 1500.0      # panneau + ce qui se chiffre au panneau
    ONDULEUR_VENDU = 20400.0  # TTC brut de l'onduleur des lignes vendues
    SUPERIEUR = {'designation': 'Onduleur hybride Deye 12kW', 'prix_ttc': 26000.0,
                 'quantite': 1}

    @staticmethod
    def _ecretage(table):
        """pct d'écrêtage par nombre de panneaux (550 W)."""
        return lambda kwc: table.get(int(round(kwc * 1000 / 550.0)))

    def _ctx(self, besoins, *, contenance=None, max_champ=40,
             borne_sans_toit=40, ecretage=None, superieur=None, vendus=16):
        modules = {4.6: 1, 9.2: 2, 13.8: 3}

        def entree(cible, n):
            batterie = modules[cible] * self.PRIX_MODULE
            onduleur = 20400.0 if n <= 20 else 30000.0
            reste = 10000.0 + n * self.PAR_PANNEAU
            return {'capacite_kwh': cible,
                    'couts': {'batterie': batterie, 'onduleur': onduleur,
                              'total': batterie + onduleur + reste},
                    'vue': {'onduleur': 'Onduleur hybride 12kW',
                            'onduleur_quantite': 1}}

        def champ_minimal(cible, depart):
            besoin = besoins.get(cible)
            if besoin is None or max(besoin, depart) > max_champ:
                return None
            return max(besoin, depart)

        def remplit(n, cible):
            besoin = besoins.get(cible)
            return besoin is not None and n >= besoin

        def rendu(e, panneaux, ok, prix=None, extra=None):
            palier = {'capacite_kwh': e['capacite_kwh'], 'nb_panneaux': panneaux,
                      'prix_ttc': prix, 'remplissage_ok': ok,
                      'retenu': abs(e['capacite_kwh'] - 4.6) < 0.05}
            palier.update(extra or {})
            return palier

        return types.SimpleNamespace(
            cibles=sorted(besoins),
            par_cible=lambda n: {c: entree(c, n) for c in besoins},
            remplit=remplit, champ_minimal=champ_minimal, rendu=rendu,
            panneaux_vendus=vendus, watt_champ=550.0, max_champ=max_champ,
            borne_sans_toit=borne_sans_toit, contenance=contenance,
            capacite_retenue=4.6, facteur=0.9, ttc_offert=100000.0,
            vendu={'batterie_ttc': self.PRIX_MODULE,
                   'onduleur_ttc': self.ONDULEUR_VENDU},
            ecretage=ecretage, superieur=superieur)

    def test_un_besoin_sous_le_vendu_garde_le_vendu(self):
        """(a) 16 vendus, la banque suivante se remplirait avec 15 : 16."""
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(
            self._ctx({4.6: 12, 9.2: 15}))
        self.assertEqual([p['nb_panneaux'] for p in echelle], [16, 16])
        self.assertEqual([p['panneaux_ajoutes'] for p in echelle], [0, 0])
        self.assertEqual(echelle[0]['prix_ttc'], 100000.0)
        # 0,9 × un module de plus, rien d'autre.
        self.assertAlmostEqual(echelle[1]['prix_ttc'], 100000.0 + 0.9 * self.PRIX_MODULE,
                               delta=0.5)

    def test_ecretage_sous_2_pct_garde_au_dessus_propose_le_superieur(self):
        """D2 — +1 panneau : écrêtage simulé 0,5 % ≤ 2 % ⇒ onduleur conservé ;
        +6 : 3 % > 2 % ⇒ le modèle SUPÉRIEUR est proposé et son écart chiffré
        (jamais l'onduleur de la composition)."""
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(self._ctx(
            {4.6: 12, 9.2: 17, 13.8: 22}, contenance=30,
            ecretage=self._ecretage({16: 0.2, 17: 0.5, 22: 3.0}), superieur=self.SUPERIEUR))
        vendu, plus_un, plus_six = echelle
        self.assertEqual((vendu['nb_panneaux'], vendu['prix_ttc']), (16, 100000.0))
        self.assertIs(vendu['onduleur_conserve'], True)
        self.assertIs(vendu['toit_accueille'], True)

        self.assertEqual(plus_un['panneaux_ajoutes'], 1)
        self.assertIs(plus_un['onduleur_conserve'], True)
        self.assertIsNone(plus_un['onduleur_propose'])
        self.assertAlmostEqual(plus_un['prix_ttc'],
                               100000.0 + 0.9 * (self.PRIX_MODULE + self.PAR_PANNEAU),
                               delta=0.5)

        self.assertEqual(plus_six['panneaux_ajoutes'], 6)
        self.assertIs(plus_six['onduleur_conserve'], False)
        self.assertEqual(plus_six['onduleur_propose'], 'Onduleur hybride Deye 12kW')
        ecart = (2 * self.PRIX_MODULE + 6 * self.PAR_PANNEAU
                 + (26000.0 - self.ONDULEUR_VENDU))
        self.assertAlmostEqual(plus_six['prix_ttc'], 100000.0 + 0.9 * ecart, delta=0.5)

    def test_au_dela_de_2_pct_sans_superieur_tarife_pas_de_prix(self):
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(self._ctx(
            {4.6: 12, 9.2: 22}, ecretage=self._ecretage({22: 2.5})))
        self.assertIs(echelle[1]['onduleur_conserve'], False)
        self.assertIsNone(echelle[1]['onduleur_propose'])
        self.assertIsNone(echelle[1]['prix_ttc'])

    def test_sans_donnee_d_ecretage_aucun_changement_d_onduleur(self):
        """D2 — aucune donnée : ``None``, et l'onduleur plus cher de la
        composition (30 000 au-delà de 20 panneaux) n'est PAS chiffré."""
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(
            self._ctx({4.6: 12, 9.2: 22}, superieur=self.SUPERIEUR))
        self.assertIs(echelle[0]['onduleur_conserve'], True)  # rien d'ajouté
        self.assertIsNone(echelle[1]['onduleur_conserve'])
        self.assertIsNone(echelle[1]['onduleur_propose'])
        self.assertIsNone(echelle[1]['toit_accueille'])       # sans calepinage
        ecart = self.PRIX_MODULE + 6 * self.PAR_PANNEAU
        self.assertAlmostEqual(echelle[1]['prix_ttc'], 100000.0 + 0.9 * ecart, delta=0.5)

    def test_jamais_la_regle_des_80_pct(self):
        """Un onduleur vendu bien sous 80 % du kWc du palier, mais un écrêtage
        simulé de 1 % : conservé (la règle des 80 % l'aurait remplacé)."""
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(self._ctx(
            {4.6: 12, 9.2: 30}, ecretage=self._ecretage({30: 1.0}), superieur=self.SUPERIEUR))
        self.assertEqual(echelle[1]['nb_panneaux'], 30)
        self.assertIs(echelle[1]['onduleur_conserve'], True)

    def test_le_toit_trop_petit_plafonne_et_le_dit(self):
        """(d) le toit mesuré tient 18 panneaux, la banque en demande 25 :
        palier montré à 18, ne se remplit pas, ``toit_accueille`` faux ; les
        tailles suivantes restent montrées, grisées, jusqu'à 8 (05/12/2026)."""
        echelle = paliers_plancher_vendu.echelle_plancher_vendu(self._ctx(
            {4.6: 12, 9.2: 25, 13.8: 30}, contenance=18, max_champ=18))
        self.assertEqual(len(echelle), 3)
        self.assertFalse(echelle[2]['remplissage_ok'])
        plafonne = echelle[1]
        self.assertEqual(plafonne['nb_panneaux'], 18)
        self.assertEqual(plafonne['panneaux_ajoutes'], 2)
        self.assertFalse(plafonne['remplissage_ok'])
        self.assertIs(plafonne['toit_accueille'], False)
