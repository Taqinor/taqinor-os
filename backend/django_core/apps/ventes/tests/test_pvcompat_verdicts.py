# -*- coding: utf-8 -*-
"""PVCOMPAT (fondateur 20/08/2026) — la compatibilité deux à deux du stock.

Ce que ces tests ARMENT, dans l'ordre où ça compte :

1. **La sévérité est celle du NOYAU, pas une règle maison.** Les DEUX bornes de
   courant d'entrée MPPT de ``core.electrique.chaines`` n'ont pas la même
   gravité, et c'est la FICHE qui tranche (DEV-202608-0016) : l'**Imp** cumulé
   au-dessus du courant admissible fait ÉCRÊTER (alerte → ``reserve``), l'**Isc**
   cumulé au-dessus de la borne de court-circuit PUBLIÉE sort de la
   spécification constructeur (bloquant → ``incompatible``). Des tests le
   prouvent depuis le noyau lui-même, sur le MÊME onduleur réel, pour qu'une
   dérive de ce module devienne rouge au lieu de mentir dans un sens ou l'autre.
2. **Une fiche incomplète rend « inconnu », jamais un faux OK.**
3. **La forme rendue est celle du contrat COMMITTÉ**
   ``apps/stock/contract_samples/produit_compatibilites.json`` — comparée AU
   FICHIER, jamais à une liste retapée (PACT10).
4. **La composition ne meurt jamais** : un couple panneau/onduleur incompatible
   fait chercher un autre panneau, et à défaut GARDE le choix en l'ANNONÇANT.
5. **Sans raccordement déclaré, RIEN ne bouge** — la composition est
   byte-identique à celle d'avant ce lot (épinglée).

Run :
    DB_NAME=erp_ventes python manage.py test \
        apps.ventes.tests.test_pvcompat_verdicts -v 2
"""
from dataclasses import replace
from functools import partial
import json
import re
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.ventes import compatibilites as cp
from apps.ventes import services as sv
from apps.ventes import solar_design as sd
# Lot 56 — les fabriques du suivi des brouillons (le MODULE, jamais ses classes : le chargeur les rejouerait).
from apps.ventes.tests import test_conception_lead as _conception

# CALX286 — ``solar_design`` ne suppose PLUS les températures de
# dimensionnement : ces tests de PHYSIQUE passent explicitement celles
# d'avant (−5 / 70 °C), exactement comme l'appelant historique
# ``apps/ventes/compatibilites.py`` (D12).
_TEMPERATURES = {'cold_temp_c': sd.DEFAULT_COLD_TEMP_C,
                 'hot_temp_c': sd.DEFAULT_HOT_TEMP_C}
_string_design = partial(sd.string_design, **_TEMPERATURES)
_verdicts_chaines = partial(sd.verdicts_chaines, **_TEMPERATURES)
_match_inverter = partial(sd.match_inverter, **_TEMPERATURES)

User = get_user_model()

CONTRAT = json.loads(
    (Path(__file__).resolve().parent.parent.parent / 'stock'
     / 'contract_samples' / 'produit_compatibilites.json'
     ).read_text(encoding='utf-8'))
CLES_RACINE = set(CONTRAT['exemple'])
CLES_BILAN = set(CONTRAT['exemple']['bilan'])
CLES_COMPOSITION = set(CONTRAT['exemple']['bilan']['composition'][0])
CLES_FAMILLE = set(CONTRAT['exemple']['familles'][0])
CLES_PRODUIT_LISTE = set(CONTRAT['exemple']['familles'][0]['produits'][0])
CLES_ENTETE = set(CONTRAT['exemple']['produit'])


# ── Faux produits (mêmes stubs que test_pv41 : le calcul ne fait que des
# ``getattr``, aucune base n'est nécessaire). Les fiches portent TOUS leurs
# champs — ``specs_for_produit`` y accède directement, comme sur un vrai
# modèle. ────────────────────────────────────────────────────────────────────
CHAMPS_FICHE = {
    'module': ('vmp_v', 'voc_v', 'isc_a', 'imp_a', 'pmax_wc',
               'temp_coeff_voc_pct_c', 'temp_coeff_pmax_pct_c',
               'longueur_mm', 'largeur_mm'),
    'onduleur': ('ond_n_mppt', 'ond_mppt_v_min', 'ond_mppt_v_max',
                 'ond_v_max_abs', 'ond_i_max_mppt_a', 'ond_ac_kw',
                 'ond_phases', 'ond_rendement_euro_pct', 'ond_v_demarrage_v',
                 'ond_isc_max_mppt_a', 'ond_bat_aucune', 'ond_bat_v_min',
                 'ond_bat_v_max'),
    'batterie': ('bat_kwh_nominal', 'bat_kwh_usable', 'bat_dod_pct',
                 'bat_v_nominal', 'bat_max_charge_kw'),
}


class _FausseFiche:
    def __init__(self, type_fiche, **champs):
        self.type_fiche = type_fiche
        for cle in CHAMPS_FICHE[type_fiche]:
            setattr(self, cle, None)
        if type_fiche == 'onduleur':
            self.ond_bat_aucune = False
        for cle, valeur in champs.items():
            setattr(self, cle, valeur)


class _FauxProduit:
    #: BATHOMO/F1 (26/08/2026) — ``services._batterie_en_stock`` consulte
    #: désormais ``Produit.quantite_stock`` pour le RÔLE BATTERIE : un module
    #: à 0 sort du vivier économique et la composition part sans batterie, en
    #: le disant (« Batterie(s) compatibles en rupture de stock »). Ce faux
    #: produit ne portait pas l'attribut du tout : ``getattr(..., 0)`` lisait
    #: donc 0 et TOUTE composition de ce fichier héritait de cet
    #: avertissement, dans des tests qui parlent de COUPLE ÉLECTRIQUE. Le
    #: défaut est un stock RÉEL — les tests de stock, eux, vivent dans
    #: ``test_bathomo_banque_homogene.StockGatingBatterie`` et posent leurs
    #: propres quantités sur de VRAIS ``Produit``.
    def __init__(self, pk, nom, fiche=None, prix_vente='1000',
                 garantie='5 ans', marque='', description='',
                 quantite_stock=500):
        self.id = pk
        self.pk = pk
        self.nom = nom
        self.fiche_technique = fiche
        self.prix_vente = Decimal(str(prix_vente))
        self.garantie = garantie
        self.marque = marque
        self.description = description
        self.quantite_stock = quantite_stock


def _panneau_710(pk=3, nom='Panneau Canadien Solar 710W'):
    """CS7N-710 — valeurs de la fiche constructeur SEEDÉE (Isc 18,59 A)."""
    return _FauxProduit(pk, nom, prix_vente='1500', fiche=_FausseFiche(
        'module', pmax_wc=Decimal('710.00'), voc_v=Decimal('48.30'),
        vmp_v=Decimal('40.40'), isc_a=Decimal('18.59'), imp_a=Decimal('17.59'),
        temp_coeff_voc_pct_c=Decimal('-0.250'),
        temp_coeff_pmax_pct_c=Decimal('-0.290'),
        longueur_mm=2384, largeur_mm=1303))


def _panneau_400(pk=5, nom='Panneau Jinko 400W'):
    """Petit module : deux fois moins de courant, chaînes plus courtes."""
    return _FauxProduit(pk, nom, prix_vente='900', fiche=_FausseFiche(
        'module', pmax_wc=Decimal('400.00'), voc_v=Decimal('37.00'),
        vmp_v=Decimal('31.00'), isc_a=Decimal('11.20'), imp_a=Decimal('10.60'),
        temp_coeff_voc_pct_c=Decimal('-0.270'),
        temp_coeff_pmax_pct_c=Decimal('-0.350'),
        longueur_mm=1722, largeur_mm=1134))


def _onduleur(pk, nom, **surcharges):
    """Onduleur au CONTRAT COMPLET — Deye SG05LP3 triphasé 10 kW par défaut.

    CORRECTION FONDATEUR (21/08/2026) : le parc Deye triphasé du catalogue
    (10T / 15T / 20T) est en BASSE TENSION SG05LP3 — fenêtre 160-650 V, 800 V
    absolus, PLAGE BATTERIE 40-60 V (les Dyness 51,2 V s'y accrochent). Un
    « SG01HP3 haute tension » avait été supposé par une recherche, jamais
    confirmé : aucun montage de test ne doit plus l'encoder.
    """
    champs = dict(
        ond_ac_kw=Decimal('10.00'), ond_phases=3, ond_n_mppt=2,
        ond_mppt_v_min=Decimal('160.0'), ond_mppt_v_max=Decimal('650.0'),
        ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'),
        ond_rendement_euro_pct=Decimal('97.0'),
        ond_v_demarrage_v=Decimal('160.0'),
        ond_isc_max_mppt_a=Decimal('39.0'),
        ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
    champs.update(surcharges)
    return _FauxProduit(pk, nom, prix_vente='30000',
                        fiche=_FausseFiche('onduleur', **champs))


def _onduleur_haute_tension_fictif(pk=99):
    """Onduleur HAUTE TENSION **fictif** — plage batterie 160-700 V.

    Aucune référence du catalogue n'est haute tension (correction fondateur du
    21/08/2026) : ce montage est donc DÉLIBÉRÉMENT anonyme et déclare sa plage
    en clair. Il n'existe que pour prouver qu'une batterie 51,2 V est REFUSÉE
    hors de la fenêtre — la règle, pas un produit réel.
    """
    return _onduleur(pk, 'Onduleur hybride HT fictif 10kW Triphasé',
                     ond_bat_v_min=Decimal('160.0'),
                     ond_bat_v_max=Decimal('700.0'))


def _onduleur_5k_mono(pk=12):
    """Deye 5 kW mono : les CHIFFRES du seeder — courant maxi par MPPT 22 A,
    Isc maxi 22 A, fenêtre 125-425 V, V_max 500 V.

    L-22A (fondateur 24/08/2026) : « change both inverter of 5kw to increase
    their mppt current to more then 20A so they accept the canadian solar
    pannels ». Les deux bornes de courant sont passées de 13 A / 17 A
    (identification datasheet SG05LP1) à 22 A — valeur DÉCLARÉE fondateur,
    cf. ``seed_catalogue.FICHES_TECHNIQUES`` et ``stock.0128_l22a_bornes_
    mppt_5kw``. Une chaîne de CS7N-710 y apporte 17,59 A d'Imp et 18,59 A
    d'Isc : elle passe désormais sous les deux bornes.
    """
    return _onduleur(
        pk, 'Onduleur hybride Deye 5kW Monophasé',
        ond_ac_kw=Decimal('5.00'), ond_phases=1,
        ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('425.0'),
        ond_v_max_abs=Decimal('500.0'), ond_i_max_mppt_a=Decimal('22.0'),
        ond_v_demarrage_v=Decimal('125.0'),
        ond_isc_max_mppt_a=Decimal('22.0'),
        ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))


def _onduleur_isc_etroit_fictif(pk=98):
    """Onduleur à Isc ÉTROIT **fictif** — 17,0 A publiés par entrée MPPT.

    Depuis L-22A (24/08/2026) AUCUNE référence du catalogue ne publie une
    borne d'Isc qu'une seule chaîne de 710 Wc (18,59 A) dépasse : les deux
    onduleurs 5 kW sont montés à 22 A sur ordre fondateur, et les paliers
    supérieurs sont plus larges encore. Le mécanisme de refus L1 (Isc
    au-dessus de la borne PUBLIÉE = BLOQUANT, DEV-202608-0016) doit pourtant
    rester armé : ce montage est donc DÉLIBÉRÉMENT anonyme et déclare sa borne
    en clair — même patron que ``_onduleur_haute_tension_fictif``. Il n'existe
    que pour prouver la RÈGLE, jamais pour prêter un chiffre à un produit réel
    (et le catalogue n'est PAS modifié pour créer le cas).
    """
    return _onduleur(
        pk, 'Onduleur hybride Isc étroit fictif 5kW Monophasé',
        ond_ac_kw=Decimal('5.00'), ond_phases=1,
        ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('425.0'),
        ond_v_max_abs=Decimal('500.0'), ond_i_max_mppt_a=Decimal('13.0'),
        ond_v_demarrage_v=Decimal('125.0'),
        ond_isc_max_mppt_a=Decimal('17.0'),
        ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))


def _onduleur_305v_fictif(pk=61):
    """ADEV156 — onduleur réseau **fictif** à 305 V absolus, une entrée MPPT :
    le 710 Wc y tient 5 par chaîne à −5 °C, 6 à +8 °C (le froid change le
    verdict). La règle seule, aucun produit réel."""
    return _onduleur(
        pk, 'Onduleur réseau 5kW 305 V fictif', ond_ac_kw=Decimal('5.00'),
        ond_phases=1, ond_n_mppt=1, ond_mppt_v_min=Decimal('125.0'),
        ond_mppt_v_max=Decimal('305.0'), ond_v_max_abs=Decimal('305.0'),
        ond_v_demarrage_v=Decimal('125.0'), ond_i_max_mppt_a=Decimal('22.0'),
        ond_isc_max_mppt_a=Decimal('22.0'), ond_bat_aucune=True,
        ond_bat_v_min=None, ond_bat_v_max=None)


def _batterie(pk=7, nom='Batterie Dyness 10 kWh', v_nominal='51.2'):
    return _FauxProduit(pk, nom, prix_vente='30000', fiche=_FausseFiche(
        'batterie', bat_kwh_nominal=Decimal('10.00'),
        bat_v_nominal=(Decimal(v_nominal) if v_nominal is not None else None)))


# ═══════════════════════════════════════════════════════════════════════════
# 1. La SÉVÉRITÉ du noyau — le socle de tout le reste
# ═══════════════════════════════════════════════════════════════════════════
class SeveriteDuNoyauTest(SimpleTestCase):
    """Les DEUX bornes de courant, chacune à sa juste sévérité (DEV-202608-0016).

    C'est le noyau qui décide (``chaines._verdicts_courant``) ; ces tests
    l'interrogent DIRECTEMENT pour que la taxonomie de ce lot ne puisse pas
    dériver de la sienne. La ligne de partage est celle de la FICHE :

    * **Imp** au-dessus du courant d'entrée admissible = écrêtage. L'onduleur
      ne casse pas, il produit moins : ALERTE.
    * **Isc** au-dessus de la borne de court-circuit PUBLIÉE = la fiche
      constructeur n'autorise pas ce montage : BLOQUANT.

    Le cas d'écrêtage tourne sur l'onduleur réel (Deye 10 kW, 26 A par entrée,
    39 A d'Isc admissible). Le cas BLOQUANT, lui, tourne sur le montage
    ``_onduleur_isc_etroit_fictif`` (17 A d'Isc publiés) : depuis la règle
    fondateur du 24/08/2026 (chaîne UNIQUE tant que la tension l'admet, plus
    aucun split pour « occuper les deux entrées »), le moteur pose 3 chaînes de
    10 sur le Deye 10 kW au lieu de 6 chaînes de 5 — l'Isc cumulé y reste sous
    les 39 A publiés. La configuration n'est donc plus hors spécification : ce
    serait mentir que de continuer à l'exiger. La RÈGLE, elle, reste armée sur
    le montage anonyme prévu exactement pour ça.
    """

    def test_ecretage_sur_l_imp_est_une_alerte(self):
        """36 × 710 Wc = 2 chaînes par entrée : Imp 35,2 A > 26 A (écrêtage),
        mais Isc 37,2 A reste SOUS les 39 A publiés. Rien n'est bloqué."""
        module = sd.specs_module_pour_produit(_panneau_710())
        fenetre = sd.fenetre_onduleur_pour_produit(
            _onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
        verdicts = _verdicts_chaines(36, module=module, inverter=fenetre)
        self.assertTrue(verdicts['alertes_courant'],
                        'le noyau doit prononcer un verdict de courant')
        joint = ' '.join(verdicts['alertes_courant'])
        self.assertIn('MPPT', joint)
        self.assertIn('écrêtage permanent', joint)
        self.assertEqual(verdicts['bloquants'], [])

    def test_isc_hors_borne_publiee_est_un_bloquant(self):
        """30 × 710 Wc = 3 chaînes par entrée : Isc 55,8 A > 17 A publiés —
        hors spécification matérielle, donc BLOQUANT."""
        module = sd.specs_module_pour_produit(_panneau_710())
        fenetre = sd.fenetre_onduleur_pour_produit(
            _onduleur_isc_etroit_fictif())
        verdicts = _verdicts_chaines(30, module=module, inverter=fenetre)
        self.assertTrue(verdicts['bloquants'])
        joint = ' '.join(verdicts['bloquants'])
        self.assertIn('55,8 A', joint)
        self.assertIn('17,0 A', joint)
        # Le verdict de courant reste LISIBLE dans la liste dédiée : le message
        # le plus grave ne doit pas être le seul à disparaître des warnings.
        self.assertTrue(any('Isc cumulé' in c
                            for c in verdicts['alertes_courant']))

    def test_string_design_publie_desormais_les_verdicts_de_courant(self):
        """Même couple RÉEL que ``test_ecretage_sur_l_imp_est_une_alerte``
        (36 × 710 Wc sur le Deye 10 kW tri) : ce que le noyau prononce doit
        aussi ressortir dans les ``warnings`` de ``string_design``, sinon le
        verdict le plus utile n'atteint jamais l'écran."""
        module = sd.specs_module_pour_produit(_panneau_710())
        fenetre = sd.fenetre_onduleur_pour_produit(
            _onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
        design = _string_design(36, module=module, inverter=fenetre)
        self.assertTrue(
            any('MPPT' in w and ('Imp cumulé' in w or 'Isc cumulé' in w)
                for w in design['warnings']),
            design['warnings'])

    def test_sans_fiche_aucun_verdict_de_courant(self):
        """Fiches muettes ⇒ le noyau se tait : dégradé, jamais inventé."""
        verdicts = _verdicts_chaines(12)
        self.assertEqual(verdicts['alertes_courant'], [])
        self.assertEqual(sd.DEFAULT_MODULE['isc_a'], 0.0)
        self.assertEqual(sd.DEFAULT_MODULE['imp_a'], 0.0)
        self.assertEqual(sd.DEFAULT_INVERTER_WINDOW['i_max_mppt_a'], 0.0)
        self.assertIsNone(sd.DEFAULT_INVERTER_WINDOW['isc_max_mppt_a'])


# ═══════════════════════════════════════════════════════════════════════════
# 2. Les verdicts deux à deux
# ═══════════════════════════════════════════════════════════════════════════
class VerdictPanneauOnduleurTest(SimpleTestCase):
    def test_isc_hors_borne_donne_incompatible_avec_les_chiffres(self):
        """DEV-202608-0016 — la RÈGLE, sur un onduleur fictif à Isc étroit.

        UNE chaîne apporte 18,59 A d'Isc dans une entrée que la fiche donne
        pour 17 A : aucun nombre de panneaux ne rend ce couple installable.
        Ce n'est donc pas « sous réserve » (ça écrête, ça marche), c'est
        INCOMPATIBLE — et c'est ce verdict que la resynchro 3D consulte
        avant d'écrire quoi que ce soit.

        L-22A (24/08/2026) : ce cas se jouait jusqu'ici sur le Deye 5 kW du
        catalogue, dont les bornes sont passées à 22 A sur ordre fondateur.
        Plus AUCUN couple réel ne dépasse — le montage est donc fictif et
        déclaré tel quel (``_onduleur_isc_etroit_fictif``), pour que la règle
        reste armée sans qu'on touche au catalogue pour fabriquer le cas.
        """
        verdict = cp.verdict_panneau_onduleur(
            _panneau_710(), _onduleur_isc_etroit_fictif())
        self.assertEqual(verdict['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertTrue(verdict['raisons'])
        joint = ' '.join(verdict['raisons'])
        # Les chiffres des deux fiches, écrits à la française.
        self.assertIn('18,6 A', joint)
        self.assertIn('17,0 A', joint)
        # Aucune configuration n'est proposée : il n'y en a pas.
        self.assertIsNone(verdict['nb_panneaux'])
        self.assertEqual(verdict['detail'], '')

    def test_les_deux_5kw_du_catalogue_acceptent_le_710(self):
        """L-22A (fondateur 24/08/2026) — L'ORDRE, épinglé.

        « Change both inverter of 5kw to increase their mppt current to more
        then 20A so they accept the canadian solar pannels. » Les deux
        onduleurs 5 kW du catalogue portent désormais 22,0 A sur leurs DEUX
        bornes : une chaîne de CS7N-710 (17,59 A d'Imp, 18,59 A d'Isc) passe
        sous chacune. Verdict attendu : COMPATIBLE, sans réserve — ni le
        BLOQUANT d'Isc côté Deye, ni l'ALERTE d'écrêtage côté Huawei (qui
        publiait 12,5 A d'Imp et aucune borne d'Isc).
        """
        huawei_5k_mono = _onduleur(
            50, 'Onduleur réseau Huawei 5kW Monophasé',
            ond_ac_kw=Decimal('5.00'), ond_phases=1,
            ond_mppt_v_min=Decimal('90.0'), ond_mppt_v_max=Decimal('560.0'),
            ond_v_max_abs=Decimal('600.0'), ond_i_max_mppt_a=Decimal('22.0'),
            ond_isc_max_mppt_a=Decimal('22.0'),
            ond_v_demarrage_v=Decimal('90.0'),
            ond_bat_aucune=True, ond_bat_v_min=None, ond_bat_v_max=None)
        for onduleur in (_onduleur_5k_mono(), huawei_5k_mono):
            with self.subTest(onduleur=onduleur.nom):
                verdict = cp.verdict_panneau_onduleur(
                    _panneau_710(), onduleur)
                self.assertEqual(verdict['statut'], cp.STATUT_COMPATIBLE,
                                 verdict['raisons'])
                self.assertEqual(verdict['raisons'], [])
                self.assertGreater(verdict['nb_panneaux'], 0)
                # Le détail NOMME la borne franchie sans encombre : c'est le
                # chiffre que le fondateur a déclaré, pas un seuil déduit.
                self.assertIn('22,0 A', verdict['detail'])

    def test_couple_sain_donne_compatible_sans_raison(self):
        verdict = cp.verdict_panneau_onduleur(
            _panneau_710(), _onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
        self.assertEqual(verdict['statut'], cp.STATUT_COMPATIBLE)
        self.assertEqual(verdict['raisons'], [])
        self.assertGreater(verdict['nb_panneaux'], 0)
        self.assertIn('Voc à froid', verdict['detail'])

    def test_fenetre_de_tension_impossible_donne_incompatible(self):
        # Fenêtre écrasée : aucune longueur ne tient à la fois sous la borne
        # haute à froid et au-dessus du démarrage à chaud → BLOQUANT du noyau.
        etroit = _onduleur(
            31, 'Onduleur réseau compact 3kW', ond_ac_kw=Decimal('3.00'),
            ond_phases=1, ond_mppt_v_min=Decimal('60.0'),
            ond_mppt_v_max=Decimal('60.0'), ond_v_max_abs=Decimal('60.0'),
            ond_v_demarrage_v=Decimal('60.0'),
            ond_i_max_mppt_a=Decimal('13.0'),
            ond_isc_max_mppt_a=Decimal('13.0'), ond_bat_aucune=True,
            ond_bat_v_min=None, ond_bat_v_max=None)
        verdict = cp.verdict_panneau_onduleur(_panneau_710(), etroit)
        self.assertEqual(verdict['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertTrue(any('fenêtre de tension' in r
                            for r in verdict['raisons']), verdict['raisons'])

    def test_fiche_panneau_absente_donne_inconnu_motive(self):
        verdict = cp.verdict_panneau_onduleur(
            _FauxProduit(4, 'Panneau Jinko 550W'),
            _onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
        self.assertEqual(verdict['statut'], cp.STATUT_INCONNU)
        joint = ' '.join(verdict['raisons'])
        self.assertIn('courant de court-circuit Isc (A)', joint)
        self.assertIn('complétez la fiche', joint)

    def test_fiche_onduleur_incomplete_donne_inconnu_motive(self):
        sans_courant = _onduleur(14, 'Onduleur hybride Deye 10kW Triphasé',
                                 ond_i_max_mppt_a=None)
        verdict = cp.verdict_panneau_onduleur(_panneau_710(), sans_courant)
        self.assertEqual(verdict['statut'], cp.STATUT_INCONNU)
        self.assertIn('courant maxi par MPPT (A)',
                      ' '.join(verdict['raisons']))

    def test_froid_du_site_plus_doux_change_la_chaine_et_se_dit(self):
        """ADEV156 (D-ACAL-80) — avec un froid du site plus doux que −5 °C,
        la longueur de chaîne du verdict change et la phrase le dit. 710 Wc
        (Voc 48,3 V, β −0,25 %/°C) sous 305 V : 51,9 V par module à −5 °C ⇒
        5 au plus ; 50,4 V à +8 °C ⇒ 6 tiennent. Sans ``froid`` : −5 °C."""
        from core.electrique.types import froid_de_dimensionnement
        onduleur = _onduleur_305v_fictif()
        catalogue = cp.verdict_panneau_onduleur(_panneau_710(), onduleur)
        site = cp.verdict_panneau_onduleur(
            _panneau_710(), onduleur, froid=froid_de_dimensionnement(8.0))
        suppose = cp.verdict_panneau_onduleur(
            _panneau_710(), onduleur, froid=froid_de_dimensionnement(None))
        self.assertEqual((catalogue['statut'], catalogue['longueur_chaine']),
                         (cp.STATUT_RESERVE, 5))
        self.assertNotIn('D-ACAL-80', catalogue['detail'])
        self.assertEqual((site['statut'], site['longueur_chaine']),
                         (cp.STATUT_COMPATIBLE, 6))
        self.assertIn("froid : minimum de l'année type du lieu", site['detail'])
        self.assertNotIn('D-ACAL-80', site['detail'])
        self.assertEqual(
            {k: suppose[k] for k in ('statut', 'longueur_chaine', 'raisons')},
            {k: catalogue[k] for k in ('statut', 'longueur_chaine', 'raisons')})
        self.assertIn('supposé', suppose['detail'])

    def test_un_refus_de_balayage_annonce_sa_configuration_supposee(self):
        """Rejeu R59 (obs. 1) — le verdict de ventes juge un nombre de panneaux
        PLAUSIBLE à −5 °C / 70 °C, pas une pose relue : sa première raison le
        dit, avec la configuration jugée, pour qu'aucun refus ne passe pour
        celui d'un toit (23 chaînes de 1 à 4,2 °C posées, 8 supposées)."""
        annonce = 'configuration supposée, aucune pose relue ('
        refuse = cp.verdict_panneau_onduleur(
            _panneau_710(), _onduleur_isc_etroit_fictif())
        self.assertEqual(refuse['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertTrue(refuse['raisons'][0].startswith(annonce),
                        refuse['raisons'])
        self.assertIn('-5,0 °C par grand froid, 70,0 °C par forte chaleur) — ',
                      refuse['raisons'][0])
        self.assertEqual(sum(annonce in r for r in refuse['raisons']), 1)
        reserve = cp.verdict_panneau_onduleur(_panneau_710(),
                                              _onduleur_305v_fictif())
        self.assertEqual(reserve['statut'], cp.STATUT_RESERVE)
        self.assertTrue(reserve['raisons'][0].startswith(annonce),
                        reserve['raisons'])
        self.assertIn('chaîne', reserve['raisons'][0])
        self.assertIn(' de 5 panneaux, -5,0 °C', reserve['raisons'][0])

    def test_demarrage_absent_de_la_fiche_ne_prend_pas_le_defaut_de_90_v(self):
        """Rejeu R59 (obs. 2) — fiche sans tension de démarrage : le verdict
        retombe sur le bas de plage MPPT de la fiche (repli du noyau), pas sur
        les 90 V par défaut qui refusaient une chaîne de 1 module (Vmp chaud
        35,1 V) que la plage MPPT 30-60 V publiée accepte."""
        fiche = dict(
            ond_ac_kw=Decimal('2.50'), ond_phases=1, ond_n_mppt=4,
            ond_mppt_v_min=Decimal('30.0'), ond_mppt_v_max=Decimal('60.0'),
            ond_v_max_abs=Decimal('60.0'), ond_i_max_mppt_a=Decimal('20.0'),
            ond_isc_max_mppt_a=Decimal('25.0'), ond_bat_aucune=True,
            ond_bat_v_min=None, ond_bat_v_max=None)
        muette = cp.verdict_panneau_onduleur(_panneau_710(), _onduleur(
            32, 'Onduleur réseau compact 2,5kW', ond_v_demarrage_v=None,
            **fiche))
        texte = ' '.join(muette['raisons'] + [muette['detail']])
        self.assertNotEqual(muette['statut'], cp.STATUT_INCOMPATIBLE, texte)
        self.assertNotIn('90,0 V', texte)
        declare = cp.verdict_panneau_onduleur(_panneau_710(), _onduleur(
            33, 'Onduleur réseau compact 2,5kW',
            ond_v_demarrage_v=Decimal('90.0'), **fiche))
        self.assertEqual(declare['statut'], cp.STATUT_INCOMPATIBLE)


class VerdictBatterieOnduleurTest(SimpleTestCase):
    def test_tension_dans_la_plage(self):
        verdict = cp.verdict_batterie_onduleur(
            _batterie(), _onduleur_5k_mono())
        self.assertEqual(verdict['statut'], cp.STATUT_COMPATIBLE)
        self.assertEqual(verdict['raisons'], [])
        self.assertIn('40-60 V', verdict['detail'])

    def test_tension_hors_plage(self):
        verdict = cp.verdict_batterie_onduleur(
            _batterie(), _onduleur_haute_tension_fictif())
        self.assertEqual(verdict['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertIn('160-700 V', ' '.join(verdict['raisons']))

    def test_le_parc_deye_triphase_accepte_les_dyness(self):
        """Non-régression de la correction fondateur du 21/08/2026 : le Deye
        triphasé du catalogue est BASSE TENSION (40-60 V), donc une Dyness
        51,2 V s'y accroche. Aucun montage ne doit le supposer haute tension."""
        verdict = cp.verdict_batterie_onduleur(
            _batterie(), _onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
        self.assertEqual(verdict['statut'], cp.STATUT_COMPATIBLE)

    def test_onduleur_reseau_ne_prend_aucune_batterie(self):
        reseau = _onduleur(21, 'Onduleur réseau Huawei 10kW Triphasé',
                           ond_bat_aucune=True, ond_bat_v_min=None,
                           ond_bat_v_max=None)
        verdict = cp.verdict_batterie_onduleur(_batterie(), reseau)
        self.assertEqual(verdict['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertIn('aucune batterie', ' '.join(verdict['raisons']))

    def test_tension_batterie_inconnue_donne_inconnu(self):
        verdict = cp.verdict_batterie_onduleur(
            _batterie(9, 'Batterie Dyness HV 16 kWh', v_nominal=None),
            _onduleur_5k_mono())
        self.assertEqual(verdict['statut'], cp.STATUT_INCONNU)
        self.assertIn('tension nominale (V)', ' '.join(verdict['raisons']))
        # La raison nomme la fiche À COMPLÉTER : celle de la batterie, pas de l'onduleur.
        self.assertIn('fiche de la batterie « Batterie Dyness HV 16 kWh »',
                      verdict['raisons'][0])

    def test_plage_non_declaree_sur_un_hybride_donne_inconnu(self):
        """Là où la COMPOSITION retombe sur son repli mot-clé (elle doit
        produire quelque chose), l'ÉCRAN dit « inconnu » : il n'a rien à
        produire, donc rien ne l'autorise à affirmer."""
        muet = _onduleur(15, 'Onduleur hybride Deye 10kW Triphasé',
                         ond_bat_v_min=None, ond_bat_v_max=None)
        verdict = cp.verdict_batterie_onduleur(_batterie(), muet)
        self.assertEqual(verdict['statut'], cp.STATUT_INCONNU)
        self.assertIn('plage de tension batterie (V)',
                      ' '.join(verdict['raisons']))
        self.assertIn("fiche de l'onduleur « Onduleur hybride Deye 10kW Triphasé »",
                      verdict['raisons'][0])


# ═══════════════════════════════════════════════════════════════════════════
# 3. La forme rendue = le CONTRAT COMMITTÉ (comparée AU FICHIER, PACT10)
# ═══════════════════════════════════════════════════════════════════════════
class ContratCompatibilitesProduitTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        from apps.stock.models import FicheTechnique, Produit
        from authentication.models import Company
        cls.company, _ = Company.objects.get_or_create(
            slug='pvcompat-co', defaults={'nom': 'PVCOMPAT Co'})

        def produit(nom, sku, prix, garantie='5 ans'):
            return Produit.objects.create(
                company=cls.company, nom=nom, sku=sku,
                prix_vente=Decimal(str(prix)), quantite_stock=5,
                garantie=garantie)

        cls.panneau = produit('Panneau Canadien Solar 710W', 'PVC-PAN', 73951)
        FicheTechnique.objects.create(
            company=cls.company, produit=cls.panneau,
            type_fiche=FicheTechnique.TypeFiche.MODULE,
            pmax_wc=Decimal('710.00'), voc_v=Decimal('48.30'),
            vmp_v=Decimal('40.40'), isc_a=Decimal('18.59'),
            imp_a=Decimal('17.59'),
            temp_coeff_voc_pct_c=Decimal('-0.250'),
            temp_coeff_pmax_pct_c=Decimal('-0.290'),
            longueur_mm=2384, largeur_mm=1303)

        cls.onduleur = produit(
            'Onduleur hybride Deye 10kW Triphasé', 'PVC-OND', 86213)
        FicheTechnique.objects.create(
            company=cls.company, produit=cls.onduleur,
            type_fiche=FicheTechnique.TypeFiche.ONDULEUR,
            ond_ac_kw=Decimal('10.00'), ond_phases=3, ond_n_mppt=2,
            ond_mppt_v_min=Decimal('160.0'), ond_mppt_v_max=Decimal('650.0'),
            ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'),
            ond_rendement_euro_pct=Decimal('97.0'),
            ond_v_demarrage_v=Decimal('160.0'),
            ond_isc_max_mppt_a=Decimal('39.0'),
            # SG05LP3 — BASSE TENSION (correction fondateur du 21/08/2026 :
            # aucune référence Deye du catalogue n'est haute tension).
            ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))

        # Une batterie SANS PRIX : l'écran Stock est INFORMATIF, elle doit
        # apparaître (le garde « prix à renseigner » est celui de la
        # composition, pas celui de la compatibilité).
        cls.batterie = produit('Batterie Dyness 10 kWh', 'PVC-BAT', 0)
        FicheTechnique.objects.create(
            company=cls.company, produit=cls.batterie,
            type_fiche=FicheTechnique.TypeFiche.BATTERIE,
            bat_kwh_nominal=Decimal('10.00'), bat_v_nominal=Decimal('51.2'))

    def test_forme_complete_pour_un_onduleur(self):
        data = sv_compat(self.onduleur, self.company)
        self.assertEqual(set(data), CLES_RACINE)
        self.assertEqual(set(data['produit']), CLES_ENTETE)
        self.assertEqual(data['produit']['famille'], 'onduleur_hybride')
        self.assertEqual(set(data['bilan']), CLES_BILAN)
        for entree in data['bilan']['composition']:
            self.assertEqual(set(entree), CLES_COMPOSITION)
        for famille in data['familles']:
            self.assertEqual(set(famille), CLES_FAMILLE)
            for produit in famille['produits']:
                self.assertEqual(set(produit), CLES_PRODUIT_LISTE)
        self.assertEqual([f['famille'] for f in data['familles']],
                         ['panneau', 'batterie'])

    def test_onduleur_installable_avec_son_panneau_et_sa_batterie(self):
        data = sv_compat(self.onduleur, self.company)
        self.assertTrue(data['installable'])
        self.assertEqual(data['bilan']['verdict'], 'installable')
        roles = [c['role'] for c in data['bilan']['composition']]
        self.assertEqual(roles, ['panneau', 'batterie'])
        panneau = data['bilan']['composition'][0]
        self.assertEqual(panneau['produit_id'], self.panneau.id)
        self.assertGreater(panneau['quantite'], 0)
        self.assertIn('Voc à froid', panneau['detail'])
        self.assertEqual(data['bilan']['problemes'], [])

    def test_produit_sans_prix_present_dans_le_vivier(self):
        """La batterie à 0 MAD est jugée comme les autres (écran informatif)."""
        data = sv_compat(self.onduleur, self.company)
        batteries = [f for f in data['familles']
                     if f['famille'] == 'batterie'][0]
        self.assertEqual([p['id'] for p in batteries['produits']],
                         [self.batterie.id])
        self.assertTrue(batteries['produits'][0]['ok'])

    def test_forme_complete_pour_un_panneau_bilan_null(self):
        data = sv_compat(self.panneau, self.company)
        self.assertEqual(set(data), CLES_RACINE)
        self.assertIsNone(data['bilan'])
        self.assertEqual([f['famille'] for f in data['familles']],
                         ['onduleur'])
        self.assertTrue(data['installable'])
        self.assertEqual(data['fiche_incomplete'], [])

    def test_aucun_prix_dans_la_reponse(self):
        blob = repr(sv_compat(self.onduleur, self.company)).lower()
        for interdit in ('prix', 'marge', 'prix_achat', '86213', '73951'):
            self.assertNotIn(interdit, blob)


def sv_compat(produit, company):
    """Passe par la FAÇADE cross-app (``ventes.selectors``), pas l'implém."""
    from apps.ventes.selectors import compatibilites_du_produit
    return compatibilites_du_produit(produit, company)


# ═══════════════════════════════════════════════════════════════════════════
# 4. L'endpoint (company-scopé)
# ═══════════════════════════════════════════════════════════════════════════
class EndpointCompatibilitesTest(TestCase):
    def setUp(self):
        from apps.stock.models import Produit
        from authentication.models import Company
        self.company, _ = Company.objects.get_or_create(
            slug='pvcompat-api', defaults={'nom': 'PVCOMPAT API'})
        self.autre, _ = Company.objects.get_or_create(
            slug='pvcompat-api2', defaults={'nom': 'PVCOMPAT API 2'})
        self.user = User.objects.create_user(
            username='pvcompatuser', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION='Bearer %s' % AccessToken.for_user(self.user))
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur hybride Deye 10kW Triphasé',
            sku='PVC-API-OND', prix_vente=Decimal('30000'), quantite_stock=1)
        self.etranger = Produit.objects.create(
            company=self.autre, nom='Onduleur hybride Deye 8kW Triphasé',
            sku='PVC-API-X', prix_vente=Decimal('25000'), quantite_stock=1)

    def _get(self, produit):
        return self.api.get(
            '/api/django/stock/produits/%s/compatibilites/' % produit.id)

    def test_forme_contractuelle(self):
        reponse = self._get(self.produit)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(set(reponse.json()), CLES_RACINE)

    def test_produit_d_une_autre_societe_est_404(self):
        self.assertEqual(self._get(self.etranger).status_code, 404)

    def test_sans_jeton_refuse(self):
        self.assertIn(APIClient().get(
            '/api/django/stock/produits/%s/compatibilites/'
            % self.produit.id).status_code, (401, 403))


# ═══════════════════════════════════════════════════════════════════════════
# 5. La COMPOSITION — repli, avertissement, raccordement, stabilité
# ═══════════════════════════════════════════════════════════════════════════
def _catalogue(*, avec_hybride_mono=True, avec_hybride_tri=True,
               panneaux=None):
    produits = list(panneaux if panneaux is not None else [_panneau_710()])
    produits.append(_onduleur(21, 'Onduleur réseau Huawei 10kW Triphasé',
                              ond_bat_aucune=True, ond_bat_v_min=None,
                              ond_bat_v_max=None))
    if avec_hybride_tri:
        # Plage batterie 40-60 V (défaut SG05LP3) : la Dyness 51,2 V s'y
        # accroche, donc aucun avertissement PVOND « vivier batterie vide »
        # (antérieur à ce lot) ne brouille les épingles de composition.
        produits.append(_onduleur(13, 'Onduleur hybride Deye 10kW Triphasé'))
    if avec_hybride_mono:
        produits.append(_onduleur_5k_mono())
    produits.append(_batterie())
    return produits


class CompositionCoupleElectriqueTest(SimpleTestCase):
    """``composition_residentielle`` reste PURE : on lui passe des faux
    produits, elle ne requête rien."""

    def test_sans_raccordement_les_choix_sont_ceux_d_hier(self):
        """ÉPINGLE de non-régression : 7,1 kWc, catalogue sain, aucun
        raccordement déclaré ⇒ l'onduleur ≥ 80 % de la puissance (10 kW,
        triphasé au-delà de 10 kW) et le panneau au wattage exact — exactement
        les règles d'avant PVCOMPAT. RSIZ6 : le seul avertissement est celui
        du raccordement non renseigné (triphasé vendu sans phase déclarée)."""
        avertissements = []
        lignes = sv.composition_residentielle(
            _catalogue(), kwc=7.1, panel_watt=710, nb_panneaux=10,
            avec_batterie=True, avertissements=avertissements)
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Onduleur hybride Deye 10kW Triphasé', designations)
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertNotIn('Onduleur hybride Deye 5kW Monophasé', designations)
        from apps.ventes.domain.composition import (
            avertissement_phase_supposee_triphasee)
        self.assertEqual(avertissements,
                         [avertissement_phase_supposee_triphasee()])

    def test_couple_hors_borne_est_annonce_sans_tuer_la_composition(self):
        """Catalogue dont le SEUL hybride publie une borne d'Isc qu'une chaîne
        de 710 Wc dépasse à elle seule, et rien d'autre au wattage : le couple
        est INCOMPATIBLE (Isc 18,6 A > 17 A publiés), pas « sous réserve ».

        La règle « jamais une composition morte » tient toujours : les deux
        lignes restent, et le motif porte les chiffres des DEUX fiches. C'est
        ensuite le schéma unifilaire qui refusera de dessiner ce montage, et
        la resynchro 3D qui refusera de l'écrire.

        L-22A (24/08/2026) — l'onduleur du montage est FICTIF et déclaré tel
        quel (``_onduleur_isc_etroit_fictif``) : les deux 5 kW réels du
        catalogue sont montés à 22 A sur ordre fondateur, plus aucun ne joue
        ce rôle. Le CHEMIN testé, lui, est inchangé.
        """
        avertissements = []
        catalogue = [_panneau_710(), _onduleur_isc_etroit_fictif(),
                     _batterie()]
        lignes = sv.composition_residentielle(
            catalogue, kwc=3.55, panel_watt=710,
            nb_panneaux=5, avec_batterie=True, avertissements=avertissements)
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Onduleur hybride Isc étroit fictif 5kW Monophasé',
                      designations)
        # La composition n'est PAS morte, et le motif porte les chiffres.
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertTrue(avertissements)
        joint = ' '.join(avertissements)
        self.assertIn('incompatible', joint)
        self.assertIn('18,6 A', joint)
        self.assertIn('17,0 A', joint)

    def test_le_deye_5kw_reel_compose_sans_aucune_reserve(self):
        """L-22A (fondateur 24/08/2026) — le pendant POSITIF du test
        ci-dessus, sur le vrai produit : catalogue dont le seul hybride est le
        Deye 5 kW mono (22 A sur ses deux bornes) et dont le seul panneau est
        le 710 Wc. La composition retient le couple et n'a RIEN à annoncer —
        c'est exactement ce que l'ordre fondateur demandait."""
        avertissements = []
        lignes = sv.composition_residentielle(
            _catalogue(avec_hybride_tri=False), kwc=3.55, panel_watt=710,
            nb_panneaux=5, avec_batterie=True, avertissements=avertissements)
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', designations)
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertEqual(avertissements, [])

    def test_panneau_incompatible_declenche_un_repli_annonce(self):
        """Le 710 Wc dépasse à lui seul la tension maximale de cet onduleur
        (Voc à froid 51,9 V > 45 V — BLOQUANT du noyau) ; le 400 Wc (Voc à
        froid 40,0 V) passe → la composition CHANGE de panneau et l'annonce."""
        etroit = _onduleur(
            31, 'Onduleur hybride Deye 3kW Monophasé',
            ond_ac_kw=Decimal('3.00'), ond_phases=1,
            ond_mppt_v_min=Decimal('20.0'), ond_mppt_v_max=Decimal('45.0'),
            ond_v_max_abs=Decimal('45.0'), ond_v_demarrage_v=Decimal('20.0'),
            ond_i_max_mppt_a=Decimal('40.0'),
            ond_isc_max_mppt_a=Decimal('40.0'),
            ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
        catalogue = [_panneau_710(), _panneau_400(), etroit, _batterie()]
        avertissements = []
        lignes = sv.composition_residentielle(
            catalogue, kwc=2.84, panel_watt=710, nb_panneaux=4,
            avec_batterie=True, avertissements=avertissements)
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Panneau Jinko 400W', designations)
        self.assertNotIn('Panneau Canadien Solar 710W', designations)
        self.assertTrue(any('remplacé pour compatibilité électrique' in a
                            for a in avertissements), avertissements)

    def test_aucun_panneau_ne_va_le_choix_est_garde_et_annonce(self):
        """Jamais une composition morte : le panneau d'origine reste, le
        problème est NOMMÉ."""
        impossible = _onduleur(
            32, 'Onduleur hybride Micro 1kW Monophasé',
            ond_ac_kw=Decimal('1.00'), ond_phases=1,
            ond_mppt_v_min=Decimal('60.0'), ond_mppt_v_max=Decimal('60.0'),
            ond_v_max_abs=Decimal('60.0'), ond_v_demarrage_v=Decimal('60.0'),
            ond_i_max_mppt_a=Decimal('13.0'),
            ond_isc_max_mppt_a=Decimal('13.0'),
            ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
        avertissements = []
        lignes = sv.composition_residentielle(
            [_panneau_710(), impossible, _batterie()], kwc=1.42,
            panel_watt=710, nb_panneaux=2, avec_batterie=True,
            avertissements=avertissements)
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertTrue(any('incompatible' in a for a in avertissements),
                        avertissements)


def _onduleur_reseau_mono(pk, kw, isc_max, i_max='22.0'):
    """Onduleur RÉSEAU monophasé de TEST (fiche de test, 2 MPPT 90-560 V) : ``isc_max`` est la borne
    d'Isc PUBLIÉE par entrée MPPT. 18,0 A = la valeur de la pile locale du rejeu 24 (lot 56)."""
    return _onduleur(pk, 'Onduleur réseau Huawei %dkW Monophasé' % kw, ond_ac_kw=Decimal(kw), ond_phases=1,
                     ond_mppt_v_min=Decimal('90.0'), ond_mppt_v_max=Decimal('560.0'),
                     ond_v_max_abs=Decimal('600.0'), ond_v_demarrage_v=Decimal('90.0'),
                     ond_i_max_mppt_a=Decimal(i_max), ond_isc_max_mppt_a=Decimal(isc_max),
                     ond_bat_aucune=True, ond_bat_v_min=None, ond_bat_v_max=None)


def huawei_tri(pk, kw, n_mppt, v_min, v_max, i_max, **fiche):
    """Onduleur RÉSEAU triphasé de TEST aux fiches du catalogue de démonstration (``seed_catalogue``)."""
    return _onduleur(pk, 'Onduleur réseau Huawei %dkW Triphasé' % kw, ond_ac_kw=Decimal(kw), ond_phases=3,
                     ond_n_mppt=n_mppt, ond_mppt_v_min=Decimal(v_min), ond_mppt_v_max=Decimal(v_max),
                     ond_v_max_abs=Decimal('1100.0'), ond_v_demarrage_v=Decimal(v_min),
                     ond_i_max_mppt_a=Decimal(i_max), ond_bat_aucune=True, ond_bat_v_min=None,
                     ond_bat_v_max=None, **fiche)


class OnduleurSuitLeCoupleTest(SimpleTestCase):
    """Lot 56 (rejeu 24) — le choix AUTOMATIQUE de l'onduleur ne propose jamais un couple que l'atelier
    refuse : le 710 Wc (Isc 18,59 A) et un 5 kW mono à 18,0 A d'Isc publiés par MPPT. LE juge est
    ``compatibilites.verdict_panneau_onduleur`` (celui de la carte de l'atelier) ; un onduleur IMPOSÉ et
    un devis ENVOYÉ ne bougent pas (``DevisEnvoyeGardeSonOnduleurTest``)."""

    def _composer(self, catalogue, **kw):
        avertissements = []
        reglages = dict(kwc=3.55, panel_watt=710, nb_panneaux=5, avec_batterie=False,
                        phase='monophase', panneau_prefere_id=3)
        reglages.update(kw)
        lignes = sv.composition_residentielle(catalogue, avertissements=avertissements, **reglages)
        return [ligne.designation for ligne in lignes], avertissements

    def test_le_5kw_mono_que_l_atelier_refuse_cede_au_compatible(self):
        panneau, refuse, compatible = (_panneau_710(), _onduleur_reseau_mono(41, 5, '18.0'),
                                       _onduleur_reseau_mono(42, 10, '22.0'))
        # Le cas reproduit : l'atelier REFUSE le couple d'hier, accepte l'autre.
        self.assertEqual(cp.verdict_panneau_onduleur(panneau, refuse)['statut'], cp.STATUT_INCOMPATIBLE)
        self.assertEqual(cp.verdict_panneau_onduleur(panneau, compatible)['statut'], cp.STATUT_COMPATIBLE)
        designations, avertissements = self._composer([panneau, refuse, compatible, _batterie()])
        self.assertIn('Onduleur réseau Huawei 10kW Monophasé', designations)
        self.assertNotIn('Onduleur réseau Huawei 5kW Monophasé', designations)
        self.assertIn('Panneau Canadien Solar 710W', designations)
        self.assertEqual([a for a in avertissements if 'Onduleur remplacé' in a], [
            'Onduleur remplacé pour compatibilité électrique : « Onduleur réseau Huawei 5kW Monophasé » ne '
            'se raccorde pas au panneau « Panneau Canadien Solar 710W », « Onduleur réseau Huawei 10kW '
            'Monophasé » a été composé à la place.'])
        self.assertFalse([a for a in avertissements if 'incompatible' in a], avertissements)

    def test_un_couple_sous_reserve_n_est_pas_un_refus(self):
        """Imp au-dessus du courant admissible = écrêtage (réserve), pas un refus de l'atelier : le 5 kW
        au seuil reste (mutant « la réserve refuse aussi » : rouge)."""
        reserve = _onduleur_reseau_mono(41, 5, '22.0', i_max='17.0')
        designations, _ = self._composer([_panneau_710(), reserve, _onduleur_reseau_mono(42, 10, '22.0'),
                                          _batterie()])
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', designations)

    def test_aucun_onduleur_compatible_est_dit_une_fois(self):
        phrase = ('Aucun onduleur du catalogue ne se raccorde au panneau « Panneau Canadien Solar 710W » : '
                  'choisissez un autre panneau ou ajoutez au catalogue un onduleur compatible.')
        designations, avertissements = self._composer(
            [_panneau_710(), _onduleur_reseau_mono(41, 5, '18.0'), _onduleur_isc_etroit_fictif(), _batterie()],
            deux_options=True)
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', designations)  # jamais une composition morte
        self.assertEqual(avertissements.count(phrase), 1, avertissements)
        self.assertNotIn('ONDULEUR', ' '.join(avertissements))  # D-ACAL-228 : jamais un code

    def test_un_onduleur_impose_n_est_jamais_remplace(self):
        designations, _ = self._composer(
            [_panneau_710(), _onduleur_reseau_mono(41, 5, '18.0'), _onduleur_reseau_mono(42, 10, '22.0'),
             _batterie()], onduleur_impose=41)
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', designations)
        self.assertNotIn('Onduleur réseau Huawei 10kW Monophasé', designations)

    def test_acal2052_le_moteur_ne_propose_jamais_un_150kw_pour_5_68_kwc(self):
        """ACAL2052 (rejeu 24, P1) — 8 × 710 Wc = 5,68 kWc, fiches du catalogue de démonstration (Huawei 10 kW
        et 150 kW triphasés, ``seed_catalogue``) : le moteur compose le 10 kW, jamais le 150 kW. Le 150 kW que
        l'aperçu annonçait est donc l'onduleur REPRIS de l'original (``test_acal_regle_de_copie``)."""
        catalogue = [_panneau_710(), _onduleur_reseau_mono(41, 5, '18.0'),
                     huawei_tri(42, 10, 2, '140.0', '980.0', '13.5', ond_dc_max_kwc=Decimal('15.0')),
                     huawei_tri(43, 150, 7, '200.0', '1000.0', '48.0'), _batterie()]
        for phase in ('triphase', None):
            with self.subTest(phase=phase):
                designations, _ = self._composer(catalogue, kwc=5.68, nb_panneaux=8, phase=phase)
                self.assertIn('Onduleur réseau Huawei 10kW Triphasé', designations)
                self.assertNotIn('Onduleur réseau Huawei 150kW Triphasé', designations)

    def test_lot61_sans_reserve_puis_sous_reserve_a_la_taille_suivante_au_plus(self):
        """Lot 61 — l'ordre de la règle unique : a) sans réserve, b) sinon sous réserve, c) sinon l'onduleur
        au seuil, bloquant, dit par la phrase claire ; jamais au-delà de la taille suivante."""
        panneau, refuse = _panneau_710(), _onduleur_reseau_mono(41, 5, '18.0')
        reserve = huawei_tri(42, 10, 2, '140.0', '980.0', '13.5', ond_dc_max_kwc=Decimal('15.0'))
        loin = huawei_tri(44, 15, 2, '200.0', '1000.0', '20.0', ond_dc_max_kwc=Decimal('22.5'))
        self.assertEqual(cp.verdict_panneau_onduleur(panneau, reserve)['statut'], cp.STATUT_RESERVE)
        phrase = ('Aucun onduleur du catalogue ne se raccorde au panneau « Panneau Canadien Solar 710W » : '
                  'choisissez un autre panneau ou ajoutez au catalogue un onduleur compatible.')
        cas = (('a) le sans-réserve passe avant le sous-réserve', [reserve, _onduleur_reseau_mono(43, 10, '22.0')],
                None, 'Onduleur réseau Huawei 10kW Monophasé', False),
               ('c) au-delà de la taille suivante, l\'onduleur au seuil reste et c\'est dit',
                [_onduleur_reseau_mono(43, 10, '18.0'), loin], None, 'Onduleur réseau Huawei 5kW Monophasé', True),
               # Le cas réel (710 Wc, sans batterie, 8 panneaux : 5 kW mono INCOMPATIBLE, 10 kW tri SOUS
               # RÉSERVE, 15 kW tri bon) : b) le 10 kW tri ; le 15 kW est hors de la taille suivante.
               ('b) cas réel, phase non déclarée', [reserve, loin], None, 'Onduleur réseau Huawei 10kW Triphasé',
                False),
               ('b) cas réel, triphasé déclaré', [reserve, loin], 'triphase', 'Onduleur réseau Huawei 10kW Triphasé',
                False),
               ('c) cas réel, monophasé déclaré : la phase n\'est jamais contredite', [reserve, loin], 'monophase',
                'Onduleur réseau Huawei 5kW Monophasé', True))
        for nom, autres, phase, attendu, dit in cas:
            with self.subTest(nom):
                designations, avertissements = self._composer([panneau, refuse, *autres, _batterie()], kwc=5.68,
                                                              nb_panneaux=8, phase=phase)
                self.assertEqual([d for d in designations if d.startswith('Onduleur')], [attendu])
                self.assertEqual(phrase in avertissements, dit, avertissements)


class DevisEnvoyeGardeSonOnduleurTest(
        _conception._emprunt(_conception.BrouillonsSuiventLaConceptionTests, 'setUp', '_trois_devis',
                             '_nouvelle_version'),
        _conception._emprunt(_conception.RelanceConceptionTests, '_relancer'),
        _conception._emprunt(_conception.FigeageDevisAutoTests, '_patcher', '_utilisateur', '_residentiel', '_ci',
                             '_agricole', '_fiches_residentielles', '_site_isole', '_structures', '_fiches_ci',
                             '_cas'), TestCase):
    """Lot 56 — ce qui fige un devis ENVOYÉ : le suivi de la conception ne relit que les brouillons
    (``conception.brouillons._brouillons_nes_avant``). Le catalogue rend l'onduleur vendu incompatible avec
    le panneau : le brouillon intact suit la conception, l'envoyé garde ses lignes onduleur et son statut."""

    def test_le_brouillon_suit_l_envoye_garde_son_onduleur(self):
        self._suivre_puis_comparer('envoye')

    def test_l_accepte_garde_son_onduleur(self):
        """Lot 61 T3 — un devis ACCEPTÉ ne bouge pas plus qu'un envoyé (lignes onduleur et statut)."""
        self._suivre_puis_comparer('accepte')

    def _suivre_puis_comparer(self, statut):
        from apps.stock.models import FicheTechnique, Produit
        from apps.ventes.conception.brouillons import suivre_la_conception
        from apps.ventes.models import Devis

        company, lead, _user, intact, _retouche, envoye = self._trois_devis()
        Devis.objects.filter(pk=envoye.pk).update(statut=statut)

        def onduleurs(devis):
            return sorted(li.designation for li in Devis.objects.get(pk=devis.pk).lignes.all()
                          if li.designation.startswith('Onduleur'))
        avant = onduleurs(envoye)
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', avant)
        produits = Produit.objects.filter(company=company)
        FicheTechnique.objects.create(
            company=company, produit=produits.get(nom='Panneau Jinko 550W'), type_fiche='module',
            pmax_wc=Decimal('550'), voc_v=Decimal('49.90'), isc_a=Decimal('14.02'), vmp_v=Decimal('41.80'),
            imp_a=Decimal('13.16'), temp_coeff_voc_pct_c=Decimal('-0.270'), temp_coeff_pmax_pct_c=Decimal('-0.350'))
        six = Produit.objects.create(company=company, nom='Onduleur réseau Huawei 6kW Monophasé',
                                     sku='ONDR6-%d' % company.pk, prix_vente=Decimal('15000'))
        # Le 5 kW publie 13 A < Isc 14,02 A du panneau : l'atelier le refuse désormais.
        for produit, kw, isc in ((produits.get(nom='Onduleur réseau Huawei 5kW Monophasé'), '5', '13.0'),
                                 (produits.get(nom='Onduleur hybride Deye 5kW Monophasé'), '5', '22.0'),
                                 (six, '6', '22.0')):
            FicheTechnique.objects.create(
                company=company, produit=produit, type_fiche='onduleur', ond_ac_kw=Decimal(kw), ond_phases=1,
                ond_n_mppt=2, ond_mppt_v_min=Decimal('90'), ond_mppt_v_max=Decimal('560'),
                ond_v_max_abs=Decimal('600'), ond_i_max_mppt_a=Decimal('22'), ond_isc_max_mppt_a=Decimal(isc),
                ond_v_demarrage_v=Decimal('90'), ond_rendement_euro_pct=Decimal('97.5'))
        v2 = self._nouvelle_version(company, lead)
        self.assertIn(intact.pk, suivre_la_conception(v2))
        suivi = onduleurs(intact)
        self.assertIn('Onduleur réseau Huawei 6kW Monophasé', suivi)
        self.assertNotIn('Onduleur réseau Huawei 5kW Monophasé', suivi)
        self.assertEqual((onduleurs(envoye), Devis.objects.get(pk=envoye.pk).statut), (avant, statut))


class CompositionRaccordementTest(SimpleTestCase):
    def test_monophase_ecarte_les_onduleurs_triphases(self):
        avertissements = []
        lignes = sv.composition_residentielle(
            _catalogue(), kwc=7.1, panel_watt=710, nb_panneaux=10,
            avec_batterie=True, avertissements=avertissements,
            phase='monophase')
        designations = [ligne.designation for ligne in lignes]
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', designations)
        self.assertNotIn('Onduleur hybride Deye 10kW Triphasé', designations)

    def test_monophase_sans_candidat_replie_et_avertit(self):
        avertissements = []
        lignes = sv.composition_residentielle(
            _catalogue(avec_hybride_mono=False), kwc=7.1, panel_watt=710,
            nb_panneaux=10, avec_batterie=True,
            avertissements=avertissements, phase='monophase')
        designations = [ligne.designation for ligne in lignes]
        # Jamais un devis sans onduleur : on garde le triphasé…
        self.assertIn('Onduleur hybride Deye 10kW Triphasé', designations)
        # … et on le DIT, une seule fois.
        replis = [a for a in avertissements if 'monophasé déclaré' in a]
        self.assertEqual(len(replis), 1, avertissements)

    def test_triphase_vivier_tri_exclusif(self):
        """L-TRI — un raccordement TRIPHASÉ déclaré rend le vivier onduleurs
        TRI EXCLUSIF : ``_vivier_onduleurs_par_phase`` écarte les monophasés
        SANS repli. Ce n'est plus une simple préférence de départage (doctrine
        d'avant L-TRI, où un mono pouvait gagner s'il collait mieux au seuil
        des 80 %) — c'est une exclusion.

        Conséquences encodées ici :

        * petit kWc — à 3,55 kWc le mono 5 kW est POURTANT le plus proche du
          seuil (le 10 kW tri est surdimensionné du double) : il doit quand
          même perdre. C'est LE cas discriminant — sous l'ancienne doctrine ce
          test est rouge, ce qui est exactement le but d'un pin de doctrine.
        * gros kWc — à 7,1 kWc le tri gagnait déjà sous les deux doctrines :
          le cas est conservé comme non-régression, jamais comme preuve.

        Le refus NOMMÉ quand aucun tri n'existe au catalogue est, lui, épinglé
        par ``test_monophase_sans_candidat_replie_et_avertit`` côté mono ; ici
        le catalogue en porte un, donc rien à annoncer.
        """
        for kwc, nb_panneaux in ((3.55, 5), (7.1, 10)):
            with self.subTest(kwc=kwc):
                avertissements = []
                lignes = sv.composition_residentielle(
                    _catalogue(), kwc=kwc, panel_watt=710,
                    nb_panneaux=nb_panneaux, avec_batterie=True,
                    avertissements=avertissements, phase='triphase')
                designations = [ligne.designation for ligne in lignes]
                self.assertIn('Onduleur hybride Deye 10kW Triphasé',
                              designations)
                self.assertNotIn('Onduleur hybride Deye 5kW Monophasé',
                                 designations)
                self.assertEqual(
                    [a for a in avertissements if 'déclaré' in a], [])

    def test_raccordement_inconnu_ne_change_rien(self):
        reference = [ligne.designation for ligne in
                     sv.composition_residentielle(
                         _catalogue(), kwc=7.1, panel_watt=710,
                         nb_panneaux=10, avec_batterie=True)]
        for valeur in ('inconnu', '', None):
            avec = [ligne.designation for ligne in
                    sv.composition_residentielle(
                        _catalogue(), kwc=7.1, panel_watt=710,
                        nb_panneaux=10, avec_batterie=True, phase=valeur)]
            self.assertEqual(avec, reference, valeur)

    def test_normalisation_des_valeurs_de_lead(self):
        self.assertEqual(cp.normaliser_phase('monophase'), cp.PHASE_MONO)
        self.assertEqual(cp.normaliser_phase('mono'), cp.PHASE_MONO)
        self.assertEqual(cp.normaliser_phase('triphase'), cp.PHASE_TRI)
        self.assertEqual(cp.normaliser_phase('tri'), cp.PHASE_TRI)
        self.assertIsNone(cp.normaliser_phase('inconnu'))
        self.assertIsNone(cp.normaliser_phase(None))
        self.assertIsNone(cp.normaliser_phase(''))


class FroidDuSiteDevisResidentielTest(SimpleTestCase):
    """ADEV156 (D-ACAL-80) — le devis résidentiel lit le froid du SITE (point
    de la ville au gazetier, minimum de l'année type) comme le devis C&I ; un
    devis envoyé garde −5 °C ; sans point ni année type, −5 °C dit supposé."""

    LEAD = SimpleNamespace(ville='Casablanca', ville_reference='',
                           gps_lat=None, gps_lng=None)

    def setUp(self):
        def douce(lat, lon):  # année type simulée : jamais le réseau
            self.points.append((lat, lon))
            return {'temperature_min_c': 8.0, 'temperature_max_c': 38.0,
                    'base': 'PVGIS-SARAH3'}
        self.points = []
        patcher = mock.patch(
            'apps.calepinage.services.electrique._fournisseur_temperatures',
            return_value=douce)
        patcher.start()
        self.addCleanup(patcher.stop)

    def _composer(self, devis):
        from apps.ventes.domain.etape_composer import (
            ReglagesComposition, composer)
        from apps.ventes.domain.pipeline import intention_de_composition
        intention = SimpleNamespace(
            company=None, lead=self.LEAD, structure_type='acier',
            taux_tva=Decimal('20'), mppt_paires=1, phase=None,
            gamme_nom_devis=None, scenario='sans', hors_reseau=False)
        compo = replace(
            intention_de_composition(intention, None, devis=devis),
            kwc=4.26, nb_panneaux=6, panel_watt=710, avertissements=[],
            reglages=ReglagesComposition(
                [_panneau_710(), _onduleur_305v_fictif()], {}, None))
        composer(compo)
        return compo.froid, compo.avertissements

    def test_le_devis_neuf_compose_au_froid_de_l_annee_type(self):
        from apps.parametres.villes_maroc import coordonnees_ville
        froid, avertissements = self._composer(devis=None)
        self.assertEqual((froid.valeur_c, froid.source), (8.0, 'tmy'))
        self.assertEqual(self.points, [tuple(coordonnees_ville('Casablanca'))])
        # À −5 °C le couple serait « à vérifier » (5 par chaîne) : plus ici.
        self.assertEqual(avertissements, [])

    def test_un_devis_envoye_garde_son_verdict_a_moins_cinq(self):
        envoye = SimpleNamespace(statut='envoye', date_envoi='2026-11-20',
                                 regles_calcul=14)
        froid, avertissements = self._composer(devis=envoye)
        self.assertIsNone(froid)
        self.assertTrue(any('à vérifier' in a for a in avertissements),
                        avertissements)
        brouillon = SimpleNamespace(statut='brouillon', date_envoi=None)
        self.assertEqual(cp.froid_du_lead(self.LEAD, brouillon).valeur_c, 8.0)

    def test_sans_point_ni_annee_type_moins_cinq_dit_suppose(self):
        froid = cp.froid_du_lead(SimpleNamespace(
            ville='', ville_reference='', gps_lat=None, gps_lng=None))
        self.assertEqual((froid.valeur_c, froid.source), (-5.0, None))
        self.assertIn('supposé', froid.detail)
        self.assertEqual(self.points, [])


class MatchInverterSansMicroOnduleurTest(SimpleTestCase):
    """ADCG45 (revue) — ``solar_design.match_inverter`` ne propose JAMAIS un
    micro-onduleur comme l'onduleur du système, même classé réseau
    (D-ADCG-3) et premier au tri (même kW, id plus petit). Nom de test
    « 5kW » volontaire : il passe le ratio DC/AC, seul le filtre l'écarte."""

    def test_le_vrai_onduleur_reseau_est_propose(self):
        micro = _FauxProduit(1, 'Micro-onduleur 5kW', prix_vente='900')
        huawei = _FauxProduit(2, 'Onduleur réseau Huawei 5kW Monophasé',
                              prix_vente='14000')
        res = _match_inverter([micro, huawei], n_panels=12, panel_w=400,
                              hybrid=False)
        self.assertIs(res['inverter'], huawei)
        self.assertEqual(res['candidates_considered'], 1)


class MesureVerdictsDemarrageTest(SimpleTestCase):
    """Lot 25 (mesure 7b) — la commande ``mesurer_verdicts_demarrage`` compte les couples dont le verdict
    changerait selon la borne basse de tension, sans rien écrire."""

    FICHE = dict(
        ond_ac_kw=Decimal('2.50'), ond_phases=1, ond_n_mppt=4,
        ond_mppt_v_min=Decimal('30.0'), ond_mppt_v_max=Decimal('60.0'),
        ond_v_max_abs=Decimal('60.0'), ond_i_max_mppt_a=Decimal('20.0'),
        ond_isc_max_mppt_a=Decimal('25.0'), ond_bat_aucune=True,
        ond_bat_v_min=None, ond_bat_v_max=None)

    def _jeu(self):
        muette = _onduleur(32, 'Onduleur muet', ond_v_demarrage_v=None, **self.FICHE)
        declare = _onduleur(33, 'Onduleur declare', ond_v_demarrage_v=Decimal('90.0'), **self.FICHE)
        return [_panneau_710()], [muette, declare]

    def test_comptes_sur_un_petit_jeu(self):
        from apps.ventes.management.commands.mesurer_verdicts_demarrage import mesurer
        panneaux, onduleurs = self._jeu()
        bilan = mesurer(panneaux, onduleurs)
        self.assertEqual(bilan['couples'], 2)
        self.assertEqual(bilan['sans_demarrage'], 1)
        # Verdict actuel : la fiche muette retombe sur le bas MPPT (pas incompatible), la déclarée à 90 V l'est.
        self.assertEqual(sum(bilan['statuts'].values()), 2)
        self.assertEqual(bilan['statuts'].get(cp.STATUT_INCOMPATIBLE), 1)
        bas = bilan['variantes']['bas_mppt']['changements']
        self.assertEqual([(c['onduleur'], c['actuel']) for c in bas],
                         [('Onduleur declare', cp.STATUT_INCOMPATIBLE)])
        ancien = bilan['variantes']['ancien_90_v']['changements']
        self.assertEqual([(c['onduleur'], c['variante']) for c in ancien],
                         [('Onduleur muet', cp.STATUT_INCOMPATIBLE)])

    def test_aucune_ecriture_et_la_lecture_de_fenetre_est_restituee(self):
        from apps.ventes.management.commands.mesurer_verdicts_demarrage import mesurer
        panneaux, onduleurs = self._jeu()
        lecture = cp.fenetre_onduleur_pour_produit
        for produit in panneaux + onduleurs:
            produit.save = mock.Mock(side_effect=AssertionError('écriture interdite'))
        avant = [vars(o.fiche_technique).copy() for o in onduleurs]
        mesurer(panneaux, onduleurs)
        self.assertIs(cp.fenetre_onduleur_pour_produit, lecture)
        self.assertEqual([vars(o.fiche_technique) for o in onduleurs], avant)

    def test_la_lecture_est_restituee_meme_si_un_verdict_leve(self):
        from apps.ventes.management.commands.mesurer_verdicts_demarrage import mesurer
        panneaux, onduleurs = self._jeu()
        lecture = cp.fenetre_onduleur_pour_produit
        with mock.patch.object(cp, 'verdict_panneau_onduleur',
                               side_effect=[{'statut': 'ok'}] * 2 + [RuntimeError('boum')]):
            with self.assertRaises(RuntimeError):
                mesurer(panneaux, onduleurs)
        self.assertIs(cp.fenetre_onduleur_pour_produit, lecture)

    def test_la_sortie_ne_contient_aucun_prix(self):
        from apps.ventes.management.commands.mesurer_verdicts_demarrage import mesurer
        panneaux, onduleurs = self._jeu()
        texte = json.dumps(mesurer(panneaux, onduleurs), default=str)
        for produit in panneaux + onduleurs:
            self.assertNotIn(str(produit.prix_vente), texte)


class MesureVerdictsDemarrageCommandeTest(TestCase):
    """ACAL2084 — la COMMANDE (pas seulement ``mesurer``) : le catalogue d'UNE société, chaque couple qui
    change avec son verdict d'avant et d'après, aucune écriture, aucun prix."""

    @classmethod
    def setUpTestData(cls):
        from apps.stock.models import FicheTechnique, Produit
        from authentication.models import Company

        def societe(slug, suffixe):
            company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': slug})

            def produit(nom, type_fiche, prix, **fiche):
                cree = Produit.objects.create(company=company, nom=nom + suffixe, sku=f'{slug}-{nom}'[:40],
                                              prix_vente=Decimal(prix), quantite_stock=5)
                FicheTechnique.objects.create(company=company, produit=cree, type_fiche=type_fiche, **fiche)

            produit('Panneau Canadien Solar 710W', FicheTechnique.TypeFiche.MODULE, '7391.55',
                    pmax_wc=Decimal('710.00'), voc_v=Decimal('48.30'), vmp_v=Decimal('40.40'),
                    isc_a=Decimal('18.59'), imp_a=Decimal('17.59'), temp_coeff_voc_pct_c=Decimal('-0.250'),
                    temp_coeff_pmax_pct_c=Decimal('-0.290'), longueur_mm=2384, largeur_mm=1303)
            for nom, demarrage, prix in (('Onduleur réseau muet', None, '8642.25'),
                                         ('Onduleur réseau déclaré', Decimal('90.0'), '9753.75')):
                produit(nom, FicheTechnique.TypeFiche.ONDULEUR, prix, ond_v_demarrage_v=demarrage,
                        **MesureVerdictsDemarrageTest.FICHE)
            return company

        cls.company = societe('acal2084-a', '')
        cls.autre = societe('acal2084-b', ' (autre société)')

    def _instantane(self):
        from apps.stock.models import FicheTechnique, Produit
        return (list(Produit.objects.order_by('pk').values()), list(FicheTechnique.objects.order_by('pk').values()))

    def _jouer(self, societe):
        from io import StringIO

        from django.core.management import call_command
        sortie = StringIO()
        call_command('mesurer_verdicts_demarrage', '--company', societe, stdout=sortie)
        return sortie.getvalue()

    def test_liste_par_couple_l_ancien_et_le_nouveau_verdict_de_la_societe_seule(self):
        avant = self._instantane()
        sortie = self._jouer(self.company.slug)
        self.assertIn('1 panneau(x) × 2 onduleur(s) = 2 couple(s) ; 1 onduleur(s) sans tension de démarrage', sortie)
        # Par couple : désignations du catalogue, verdict actuel -> verdict de la variante.
        self.assertRegex(sortie, r'bas MPPT[^\n]*: 1 couple\(s\) changent de verdict\.\n'
                                 r'  - Panneau Canadien Solar 710W × Onduleur réseau déclaré : incompatible -> \w+')
        self.assertRegex(sortie, r'90 V[^\n]*: 1 couple\(s\) changent de verdict\.\n'
                                 r'  - Panneau Canadien Solar 710W × Onduleur réseau muet : \w+ -> incompatible')
        self.assertNotIn('autre société', sortie)  # jamais le catalogue d'une autre société
        for prix in ('7391', '8642', '9753'):
            self.assertNotIn(prix, sortie)  # ni montant
        self.assertEqual(self._instantane(), avant)  # rien d'écrit
        self.assertEqual(self._jouer(str(self.company.pk)), sortie)  # slug ou identifiant : même liste

    def test_societe_inconnue_refusee_en_clair(self):
        from django.core.management.base import CommandError
        with self.assertRaisesMessage(CommandError, 'Société inconnue : acal2084-absente'):
            self._jouer('acal2084-absente')


class CommandeMesureVerdictsDemarrageTest(TestCase):
    """ACAL2084 — la COMMANDE : le catalogue de LA société demandée, la liste des couples qui
    changent avec l'ancien et le nouveau verdict, aucune écriture."""

    def _lancer(self, valeur):
        from io import StringIO

        from django.core.management import call_command
        sortie = StringIO()
        call_command('mesurer_verdicts_demarrage', company=valeur, stdout=sortie)
        return sortie.getvalue()

    def test_la_commande_liste_les_couples_de_la_societe_demandee_sans_ecrire(self):
        from authentication.models import Company
        from django.core.management.base import CommandError

        from apps.stock.models import Produit
        nous = Company.objects.create(nom='Mesure Co', slug='mesure-co')
        autre = Company.objects.create(nom='Autre Co', slug='autre-co')
        panneaux, onduleurs = MesureVerdictsDemarrageTest()._jeu()
        etranger = _onduleur(34, 'Onduleur etranger', ond_v_demarrage_v=Decimal('90.0'),
                             **MesureVerdictsDemarrageTest.FICHE)
        catalogues = {nous.pk: panneaux + onduleurs, autre.pk: panneaux + [etranger]}
        with mock.patch('apps.ventes.services.catalogue_de_la_societe',
                        side_effect=lambda societe: catalogues[societe.pk]) as lu:
            texte = self._lancer('mesure-co')
            self.assertEqual(self._lancer(str(nous.pk)), texte)  # slug ou identifiant
        self.assertEqual([appel.args[0] for appel in lu.call_args_list], [nous, nous])
        self.assertIn('1 panneau(x) × 2 onduleur(s) = 2 couple(s)', texte)
        self.assertIn('Onduleur declare : %s -> ' % cp.STATUT_INCOMPATIBLE, texte)
        self.assertIn('Onduleur muet : ', texte)
        self.assertIn(' -> %s' % cp.STATUT_INCOMPATIBLE, texte)
        self.assertNotIn('Onduleur etranger', texte)
        self.assertEqual(Produit.objects.count(), 0)
        with self.assertRaises(CommandError):
            self._lancer('societe-inconnue')


def _pose_cablee(nb, module, onduleur, **plus):
    """``cablage_de_la_pose`` : ``nb`` panneaux ``module`` en une chaîne sous ``onduleur``."""
    return {'nb_panneaux': nb, 'nb_chaines': 1, 'longueur_chaine': nb, 'raccordes': nb, 'jugee': True,
            'module': module, 'onduleur': onduleur, 'refus': [], 'reserves': [], **plus}


class ControleABlancSurLaPoseTest(SimpleTestCase):
    """ACAL2095 — le contrôle à blanc d'une composition imposée juge le couple sur les chaînes
    RÉELLES de la pose quand le calepinage les sert, jamais sur un câblage supposé."""

    def _controler(self, onduleur, **options):
        from apps.ventes.domain import composition_imposee as ci

        class Lignes(list):
            roles = ('panneau', 'onduleur_hybride')

        lignes = Lignes([SimpleNamespace(produit=_panneau_710()), SimpleNamespace(produit=onduleur)])
        imposition = ci.Imposition(nb_panneaux=12, panel_watt=710.0, panneau_id=3, scenario='sans')
        with mock.patch('apps.ventes.domain.etape_composer.composer', return_value=lignes), \
                mock.patch.object(cp, 'froid_du_lead', return_value=None), \
                mock.patch.object(ci, '_refuser_marques_manquantes'):
            return ci._controle_a_blanc(None, lead=None, imposition=imposition, hors_reseau=False,
                                        phase_lead=None, alertes=[], **options)

    def test_une_pose_valide_passe_la_ou_le_cablage_suppose_refusait(self):
        from apps.ventes.domain.taille import AutoDevisError

        etroit = _onduleur_isc_etroit_fictif()
        with self.assertRaises(AutoDevisError) as suppose:  # sans pose : le contrôle d'avant
            self._controler(etroit)
        self.assertIn('incompatible', suppose.exception.message)
        self._controler(etroit, pose_cablee=_pose_cablee(12, 3, etroit.pk))  # la pose relue passe : aucun refus
        with self.assertRaises(AutoDevisError) as autre:  # pose sous un autre onduleur : son compte, recalculé
            self._controler(etroit, pose_cablee=_pose_cablee(12, 3, 99))
        self.assertIn('nombre de panneaux de la pose', autre.exception.message)

    def test_une_pose_reellement_incompatible_reste_refusee_avec_la_meme_phrase(self):
        from apps.ventes.domain.taille import AutoDevisError

        large = _onduleur_haute_tension_fictif()  # couple que le câblage supposé accepte
        self._controler(large)
        with self.assertRaises(AutoDevisError) as refus:
            self._controler(large, pose_cablee=_pose_cablee(
                12, 3, large.pk, refus=['1 012,0 V au-dessus de 1 000,0 V']))
        self.assertEqual(refus.exception.field, 'panneau_produit_id')
        self.assertEqual(refus.exception.message, (
            'Couple %s / %s incompatible : pose relue (12 panneaux en 1 chaîne de 12 panneaux) — '
            '1 012,0 V au-dessus de 1 000,0 V. Aucun panneau '
            "n'est remplacé en composition imposée : choisissez un autre panneau ou un autre onduleur."
            % (_panneau_710().nom, large.nom)))

    def test_le_moteur_confie_le_couple_a_la_pose_qui_donne_la_taille(self):
        """La pose qui donne la taille (complète, ou ajustée à la main) donne aussi son compte et ses
        chaînes au calcul résidentiel ; une pose incomplète et non ajustée n'en donne pas."""
        from apps.ventes.conception import moteur as M
        from apps.ventes.conception import porte_calepinage as P

        def calcul_retenu(complete, a_la_main):
            pose = {'nb_panneaux': 12, 'complete': complete, 'a_la_main': a_la_main, 'module_produit': 3}
            entrees = SimpleNamespace(marche='residentiel', entrees_utilisees={})
            with mock.patch.object(M, 'pose_reelle', return_value=pose), \
                    mock.patch.object(M, 'empreinte_conception', return_value='e'), \
                    mock.patch.object(M, 'refus_localisation', return_value=None), \
                    mock.patch.object(P, 'designations_ecartees', return_value=[]), \
                    mock.patch.object(P, 'cablage_de_la_pose', side_effect=lambda *a: a), \
                    mock.patch.object(M, '_calcul_et_repli', return_value={'code': 'x'}) as repli:
                M._calculer('lead', 'societe', entrees, None, None, None, calepinage_id=41)
            return repli.call_args.args[1]

        for etat in ((True, False), (True, True), (False, True)):
            self.assertEqual(calcul_retenu(*etat).keywords, {'pose_cablee': ('societe', 41), 'nb_de_la_pose': 12},
                             etat)
        self.assertIs(calcul_retenu(False, False), M._residentiel)


class RefusJugeLOnduleurDesigneTest(SimpleTestCase):
    """Rejeu 24 (calepinage 2314) — un onduleur désigné à la main et enregistré est l'onduleur RETENU :
    quand la conception est refusée, son refus (bandeau de l'atelier, Résultats, refus du devis) juge
    CELUI-LÀ, jamais l'onduleur que le moteur aurait choisi à sa place."""

    DEYE, HUAWEI = 'Onduleur hybride Deye 12kW', 'Onduleur réseau Huawei 5kW'

    def _refus(self, designes, motif_deye, moteur_convient=False):
        from apps.ventes.conception import moteur as M
        from apps.ventes.domain.taille import AutoDevisError

        def calcul(resultat, lead, company, entrees, toit=None, imposes=None, completer=False):
            designe = (imposes or {}).get('onduleur_produit_id') == 31
            if designe and motif_deye is None:
                return None
            if not designe and moteur_convient:
                return None
            raise AutoDevisError(motif_deye if designe else 'Couple Panneau 710 Wc / %s incompatible.' % self.HUAWEI,
                                 field='panneau_produit_id')
        # Le catalogue seul est doublé (lot 90, C1) : doubler un nom de ``porte_calepinage`` cachait un import mort.
        fiche = SimpleNamespace(nom=self.DEYE, is_archived=False, prix_vente=Decimal('9000'))
        with mock.patch('apps.stock.selectors.get_produit_scoped', return_value=fiche):
            self.resultat = M.ResultatConception(marche='residentiel', entrees_utilisees={}, empreinte='e',
                                                 niveau_regles=15)
            return M._calcul_et_repli(self.resultat, calcul, ('lead', 'societe', None), None, {'nb_panneaux': 12},
                                      designes)

    def test_lot90_designe_refuse_le_materiel_du_moteur_prend_le_relais_et_c_est_dit(self):
        """Lot 90, C1 — le désigné refusé et le matériel du moteur accepté : la conception aboutit, sans lui."""
        self.assertIsNone(self._refus({'onduleur_produit_id': 31}, 'Tension trop haute pour cet onduleur.', True))
        self.assertEqual(self.resultat.imposes_retenus, {'nb_panneaux': 12})
        [ecartee] = self.resultat.designations_ecartees
        self.assertIn('Tension trop haute pour cet onduleur', ecartee['message'])
        self.assertIn('le matériel choisi par le moteur', ecartee['message'])

    def test_le_refus_nomme_l_onduleur_designe_et_se_tait_quand_il_convient(self):
        deye = {'onduleur_produit_id': 31}
        for designes, motif_deye, attendu in (
                (deye, 'Couple Panneau 710 Wc / %s incompatible.' % self.DEYE, self.DEYE),
                (deye, 'Aucune batterie compatible tarifée pour cet onduleur.', self.DEYE),  # motif qui ne le nomme pas
                (deye, None, None),  # l'onduleur désigné convient : aucun refus, plus de bandeau
                (None, None, self.HUAWEI)):  # aucun choix manuel : le refus du moteur, comme avant
            with self.subTest(designes=designes, motif_deye=motif_deye):
                refus = self._refus(designes, motif_deye)
                self.assertEqual(bool(refus) and self.DEYE in refus['message'], attendu == self.DEYE)
                self.assertEqual(bool(refus) and self.HUAWEI in refus['message'], attendu == self.HUAWEI)
                if attendu == self.DEYE:  # le champ de l'onduleur : l'écran mène à l'étape Électrique
                    self.assertEqual(refus['champ'], 'onduleur_produit_id')


def _onduleur_reseau_13a5(pk=21):
    """Onduleur réseau 10 kW triphasé dont l'entrée admet 13,5 A (Isc 19,5 A) : la 710 Wc
    (Imp 17,6 A) y écrête — « à vérifier », jamais refusée pour une seule chaîne."""
    return _onduleur(pk, 'Onduleur réseau Huawei 10kW Triphasé', ond_bat_aucune=True,
                     ond_bat_v_min=None, ond_bat_v_max=None,
                     ond_v_max_abs=Decimal('1100.0'), ond_mppt_v_max=Decimal('980.0'),
                     ond_i_max_mppt_a=Decimal('13.5'), ond_isc_max_mppt_a=Decimal('19.5'))


#: La réserve que les chaînes de la pose rendent pour ce couple (verdict ``courant_par_entree_mppt``).
COURANT_DE_LA_POSE = ("le courant de fonctionnement des panneaux (17,6 A) dépasse ce qu'une entrée de cet "
                      'onduleur accepte (13,5 A)')


class UnSeulCompteDePanneauxTest(SimpleTestCase):
    """R47-3 / R48-1 (D-ACAL-278) — 15 panneaux posés, et l'encart du devis disait « 16 panneaux en
    1 chaîne de 16 … écrêtage permanent » : le couple y était jugé sur un câblage SUPPOSÉ. Le devis né
    d'une pose ne dit que le compte de la pose, et ce que SES chaînes disent du couple."""

    def _composer(self, pose_cablee, nb=15):
        """Les avertissements des étapes 1 à 4 de la création (``composer_l_intention``, le chemin de
        « Générer le devis » ET du moteur) pour 15 panneaux 710 Wc sous le réseau 10 kW."""
        from apps.ventes.domain import etape_composer as ec

        avertissements = []
        reglages = SimpleNamespace(catalogue=[_panneau_710(), _onduleur_reseau_13a5()], marques=None,
                                   ordre_lignes=None)
        ec.composer(ec.IntentionComposition(
            company=None, kwc=nb * 0.71, nb_panneaux=nb, panel_watt=710, scenario=ec.COMPOSITION_SANS,
            phase='triphase', avertissements=avertissements, reglages=reglages,
            modeles=[{'produit_id': 3, 'watt': 710, 'count': nb}], pose_cablee=pose_cablee))
        return avertissements

    def _couple(self, messages):
        couple = [m for m in messages if m.startswith('Couple ')]
        self.assertEqual(len(couple), 1, messages)
        self.assertEqual({int(n) for n in re.findall(r'(\d+) panneaux', couple[0])}, {15}, couple[0])
        self.assertNotIn('configuration supposée', couple[0])
        self.assertNotIn('aucune pose relue', couple[0])
        return couple[0]

    def test_le_couple_de_la_pose_est_dit_par_ses_chaines(self):
        message = self._couple(self._composer(_pose_cablee(15, 3, 21, reserves=[COURANT_DE_LA_POSE])))
        self.assertEqual(message, 'Couple %s / %s à vérifier : pose relue (15 panneaux en 1 chaîne de 15 '
                                  'panneaux) — %s.' % (_panneau_710().nom, _onduleur_reseau_13a5().nom,
                                                       COURANT_DE_LA_POSE))

    def test_une_pose_conforme_ne_dit_rien_du_couple(self):
        messages = self._composer(_pose_cablee(15, 3, 21))
        self.assertEqual([m for m in messages if m.startswith('Couple ')], [])

    def test_une_pose_sans_chaine_dit_son_compte_et_chaines_non_concues(self):
        message = self._couple(self._composer(_pose_cablee(
            15, 3, 21, nb_chaines=0, longueur_chaine=None, raccordes=0, jugee=False)))
        self.assertIn('15 panneaux de la pose, chaînes non conçues — ', message)
        self.assertNotIn(' chaîne de ', message)

    def test_un_autre_onduleur_est_juge_au_compte_de_la_pose(self):
        message = self._couple(self._composer(_pose_cablee(15, 3, 99)))
        self.assertIn('nombre de panneaux de la pose, chaînes recalculées pour cet onduleur (15 panneaux en ',
                      message)

    def test_sans_pose_le_cablage_suppose_reste_dit(self):
        couple = [m for m in self._composer(None) if m.startswith('Couple ')]
        self.assertIn('configuration supposée, aucune pose relue (15 panneaux', couple[0])

    def test_sans_pose_la_phrase_lit_le_compte_tape(self):
        """R11-22 — 13 panneaux tapés : l'alerte parlait de 16, un compte que le devis ne porte nulle part."""
        couple = [m for m in self._composer(None, nb=13) if m.startswith('Couple ')]
        self.assertEqual({int(n) for n in re.findall(r'(\d+) panneaux', couple[0])}, {13}, couple)

    def test_residentiel_pose_complete_de_15_aucun_avertissement_a_16(self):
        """ACAL2136 — ``moteur._residentiel`` avec la pose câblée de 15 panneaux : les étapes 1-4 reçoivent
        SA pose (``intention.cible.pose_cablee``), et aucun avertissement ne parle de 16 panneaux."""
        from dataclasses import dataclass

        from apps.ventes.conception import moteur as M

        @dataclass(frozen=True)
        class Cible:
            pose_cablee: object = None

        @dataclass(frozen=True)
        class Intention:
            cible: Cible

        class Arret(Exception):
            pass

        vus = []

        def composer_l_intention(_devis, intention, avertissements):
            avertissements.extend(self._composer(intention.cible.pose_cablee))
            return None, None, []

        def devis_neuf(_intention, _specs, avertissements):
            vus.extend(avertissements)
            raise Arret

        pose = _pose_cablee(15, 3, 21, reserves=[COURANT_DE_LA_POSE])
        patches = [mock.patch('apps.ventes.utils.company_settings.tva_standard', return_value=20),
                   mock.patch('apps.ventes.conception.decisions.decider_taille_residentielle'),
                   mock.patch('apps.ventes.conception.decisions.verifier_composition_residentielle',
                              return_value=(None, None)),
                   mock.patch('apps.ventes.domain.creation_auto_residentiel.intention_auto_residentielle',
                              return_value=Intention(cible=Cible())),
                   mock.patch('apps.ventes.domain.creation_auto_residentiel._verser_au_journal'),
                   mock.patch('apps.ventes.domain.pipeline.composer_l_intention', side_effect=composer_l_intention),
                   mock.patch('apps.ventes.domain.pipeline.specs_de_composition', return_value=[]),
                   mock.patch.object(M, '_devis_neuf', side_effect=devis_neuf)]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)
        with self.assertRaises(Arret):
            M._residentiel(SimpleNamespace(), None, None, SimpleNamespace(moteur=None), toit=None, imposes=None,
                           pose_cablee=pose)
        self.assertIn('pose relue (15 panneaux en 1 chaîne de 15 panneaux)', self._couple(vus))
        self.assertEqual([m for m in vus if '16 panneaux' in m], [], vus)

    def test_une_pose_repartie_sur_plusieurs_onduleurs_n_est_pas_jugee_sur_un_seul(self):
        verdict = cp.verdict_du_couple(_panneau_710(), _onduleur_reseau_13a5(), pose_cablee=_pose_cablee(40, 3, 99))
        self.assertEqual(verdict['statut'], cp.STATUT_RESERVE)
        self.assertEqual(verdict['raisons'], [
            "les 40 panneaux de la pose se répartissent sur plusieurs onduleurs : vérifiez les chaînes à l'étape "
            'Électrique du calepinage'])

    def test_le_cablage_de_la_pose_se_dit_tel_qu_il_est(self):
        """Chaînes inégales, panneau non raccordé : la phrase ne donne aucun autre compte que le réel."""
        def phrase(**plus):
            pose = _pose_cablee(15, 3, 21, reserves=['r'], **plus)
            return cp.verdict_du_couple(_panneau_710(), _onduleur_reseau_13a5(), pose_cablee=pose)['raisons'][0]
        self.assertEqual(phrase(nb_chaines=2, longueur_chaine=None), 'pose relue (15 panneaux en 2 chaînes) — r')
        self.assertEqual(phrase(longueur_chaine=14, raccordes=14),
                         'pose relue (15 panneaux en 1 chaîne de 14 panneaux, 1 non raccordé) — r')

    def test_la_generation_du_calepinage_donne_la_pose_a_la_composition(self):
        """La cible du pipeline (« Générer le devis », aperçu, moteur) porte la pose jusqu'à l'intention
        de composition — la première correction ne couvrait que le moteur."""
        from apps.ventes.domain import pipeline as pl

        pose = _pose_cablee(15, 3, 21)
        cible = pl.CibleDevis(nb_panneaux=15, panel_watt=710, kwc=10.65, source='calepinage', pose_cablee=pose)
        intention = pl.IntentionDevis(origine=pl.ORIGINE_CALEPINAGE, company=None, cible=cible)
        with mock.patch.object(cp, 'froid_du_lead', return_value=None):
            self.assertIs(pl.intention_de_composition(intention, cible).pose_cablee, pose)

    def test_le_moteur_residentiel_compose_avec_la_pose(self):
        """``moteur._residentiel`` : la pose arrive au contrôle de l'imposition ET à l'intention composée."""
        from apps.ventes.conception import decisions, moteur as M
        from apps.ventes.domain import composition_imposee as ci
        from apps.ventes.domain import creation_auto_residentiel as R
        from apps.ventes.domain import pipeline as pl

        class Compose(Exception):
            """Arrête le calcul à la composition : la suite n'est pas l'objet du test."""

        pose = _pose_cablee(15, 3, 21)
        intention = pl.IntentionDevis(origine=pl.ORIGINE_AUTO, company=None, cible=pl.CibleDevis(nb_panneaux=15))
        imposition = ci.Imposition(nb_panneaux=15, panel_watt=710.0, panneau_id=3, scenario='sans')
        with mock.patch('apps.ventes.utils.company_settings.tva_standard', return_value=Decimal('20')), \
                mock.patch.object(ci, 'preparer_imposition', return_value=(imposition, [], None, False)) as controle, \
                mock.patch.object(decisions, 'decider_taille_residentielle',
                                  return_value=SimpleNamespace(journal={})), \
                mock.patch.object(decisions, 'verifier_composition_residentielle', return_value=(None, 'acier')), \
                mock.patch.object(R, 'intention_auto_residentielle', return_value=intention), \
                mock.patch.object(pl, 'composer_l_intention', side_effect=Compose) as composer:
            with self.assertRaises(Compose):
                M._residentiel(SimpleNamespace(), None, None, SimpleNamespace(moteur=None), toit=None,
                               imposes={'nb_panneaux': 15, 'panneau_produit_id': 3}, pose_cablee=pose)
        self.assertIs(controle.call_args.kwargs['pose_cablee'], pose)
        self.assertIs(composer.call_args.args[1].cible.pose_cablee, pose)

    def test_mettre_a_jour_le_brouillon_relit_la_pose_du_calepinage(self):
        """Lot 49 (ACAL2136) — ``brouillons._recomposer_residentiel`` (« Mettre à jour », « Réviser »,
        suivi de la conception) : un brouillon lié à un calepinage compose avec SA pose ; sans
        calepinage lié, ou à un autre compte que la pose, le câblage supposé reste dit ;
        la longueur de liaison DC connue reste seule."""
        from apps.ventes.conception import brouillons as B, decisions, porte_calepinage as porte
        from apps.ventes.domain import cable_dc, creation_auto_residentiel as R
        from apps.ventes.domain import pipeline as pl

        def recomposer(calepinage, pose, compte=15, liaison=None):
            intention = pl.IntentionDevis(origine=pl.ORIGINE_AUTO, company=None,
                                          cible=pl.CibleDevis(nb_panneaux=compte))
            devis = SimpleNamespace(pk=5, company='societe', lead=None, taux_tva=None, remise_globale=None,
                                    statut='brouillon', refresh_from_db=lambda *a, **k: None,
                                    lignes=SimpleNamespace(select_related=lambda *_: []))
            with mock.patch.object(B, '_imposition_de_la_version', return_value=None), \
                    mock.patch.object(R, 'dimensionneur_de_la_conception', return_value=None), \
                    mock.patch.object(decisions, 'decider_taille_residentielle', return_value=None), \
                    mock.patch.object(decisions, 'verifier_composition_residentielle', return_value=(None, 'acier')), \
                    mock.patch.object(R, 'intention_auto_residentielle', return_value=intention), \
                    mock.patch.object(R, '_poser_marqueur_impose'), \
                    mock.patch.object(porte, 'calepinage_lie_au_devis', return_value=calepinage) as lie, \
                    mock.patch.object(porte, 'cablage_de_la_pose', return_value=pose) as lue, \
                    mock.patch.object(pl, 'appliquer', return_value={}) as appliquer, \
                    mock.patch.object(cable_dc, 'liaison_a_porter', return_value=liaison):
                B._recomposer_residentiel(devis, SimpleNamespace(), None)
            self.assertEqual(lie.call_args.args, (5, 'societe'))
            if calepinage is not None:
                self.assertEqual(lue.call_args.args[:2], ('societe', calepinage.pk))
            return appliquer.call_args.args[1].cible.pose_cablee

        pose = _pose_cablee(15, 3, 21)
        self.assertIs(recomposer(SimpleNamespace(pk=7), pose), pose)
        self.assertIsNone(recomposer(None, pose))  # aucun calepinage lié : configuration supposée
        self.assertIsNone(recomposer(SimpleNamespace(pk=7), pose, compte=12))  # jamais le compte d'une autre pose
        self.assertEqual(recomposer(SimpleNamespace(pk=7), pose, compte=12, liaison={'dc_m': 40}),
                         {'longueur_dc_m': 40})  # à un autre compte, la longueur seule reste


class DetailChainesSansCapitalesTest(SimpleTestCase):
    """ACAL2152 — la phrase des chaînes, servie à l'écran, n'insiste par aucune capitale."""

    def test_les_trois_depassements_se_disent_en_minuscules(self):
        design = {'voltages': {'voc_cold': 700.0}, 'panels_per_string': 14, 'strings': 2,
                  'checks': {'voc_cold_under_vmax': False, 'vmp_cold_under_mppt_max': False}}
        inv = {'v_max': 600, 'v_mppt_min': 140, 'v_mppt_max': 580, 'i_max_mppt_a': 10, 'n_mppt': 1}
        with mock.patch.object(cp, 'string_design', return_value=design):
            phrase = cp._detail_chaines(28, {'imp_a': 13.0}, inv,
                                        {'longueur_chaine': 14, 'nb_chaines': 2})
        for attendu in ('V au-dessus de la limite 600 V', 'plage MPPT 140-580 V non respectée',
                        'par entrée MPPT au-dessus des'):
            self.assertIn(attendu, phrase)
