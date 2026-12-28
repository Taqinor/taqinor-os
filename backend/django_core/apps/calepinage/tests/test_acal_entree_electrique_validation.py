# -*- coding: utf-8 -*-
"""ACAL150 — l'entrée électrique validée À L'ÉCRITURE, lue sans jamais 500.

Avant : ``enregistrer_entree`` ÉCRIVAIT d'abord, puis le recalcul levait —
400 ou 500, mais la saisie fautive restait en base et cassait toutes les
lectures suivantes. Désormais chaque saisie est jugée par les validateurs DU
CALCUL (températures ``_saisie``, check-list de protections, check-list de
terre, polystring) AVANT tout enregistrement ; et une décision stockée devenue
périmée devient un avertissement nommé à la lecture.

Base RÉELLE : Produit / FicheTechnique / réglages société créés, aucune
source mockée.
"""
from __future__ import annotations

import functools
import json
import pathlib
import re
from decimal import Decimal
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext
from django.urls import URLResolver, reverse
from django.utils import timezone

from rest_framework.test import APIClient

from apps.calepinage.models import (
    Calepinage, CalepinageVariante, CalepinageVersion, GabaritDossierReglementaire, ParametresCalepinage, PhotoSite,
    ReleveTerrain, SystemeFixation,
)
from apps.calepinage.permissions import CAL_VOIR
from apps.calepinage.services.horizon import ClientHorizon
from apps.calepinage.services.electrique import (
    CLE_ENTREE, EntreeInvalide, enregistrer_entree,
)
from apps.crm.models import Client, Lead
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import ConceptionLead, Devis
from apps.ventes.tests.test_conception_lead import _champs_version
from apps.ventes.tests.test_ydocf2_devis_freeze import ENTETE_PASSE_OUTRE, make_directeur
from authentication.models import Company
from core.models import BackgroundJob

from .test_api_liste import BaseApiCalepinage, url_detail
from .acal_livrables_helpers import LAYOUT_PLANCHE_SIMULABLE, calepinage_simule_reel
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

LAYOUT = {
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [{
        'id': 'z1', 'label': 'Sud', 'neededPanels': 12,
        'result': {'count': 12},
        'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0,
    }],
}

#: Les dix saisies refusées, et le champ que le refus doit NOMMER.
SAISIES_REFUSEES = (
    ({'temperature_min_c': -10}, 'temperature_max_c'),
    ({'terre': {'continuite_structure_barrette_ohm': 0.2}},
     'terre.date_continuite_structure_barrette'),
    ({'protections': 'oops'}, 'protections'),
    ({'exigence_marche': 'x'}, 'exigence_marche'),
    ({'phases': 7}, 'phases'),
    ({'dc_m': -5}, 'dc_m'),
    ({'dc_m': 'NaN'}, 'dc_m'),
    ({'dc_m': 1001}, 'dc_m'),
    ({'ac_m': 1000.5}, 'ac_m'),
    ({'protections': {'ecartes': [{'repere': 'ZZ9', 'motif': 'm'}]}},
     'protections.ecartes.repere'),
)


def _textes_servis(objet, textes=None):
    """Toutes les chaînes de caractères d'une réponse servie, à plat."""
    textes = [] if textes is None else textes
    if isinstance(objet, dict):
        for valeur in objet.values():
            _textes_servis(valeur, textes)
    elif isinstance(objet, (list, tuple)):
        for valeur in objet:
            _textes_servis(valeur, textes)
    elif isinstance(objet, str):
        textes.append(objet)
    return textes


def _numeros_cites(textes, motifs=(r'entrées? MPPT (\d+)', r'[Oo]nduleur (\d+)', r'[Cc]haînes? (\d+)', r'\bCH(\d+)')):
    """``[(numéro, texte)]`` : chaque numéro d'entrée, d'onduleur ou de chaîne qu'une phrase cite."""
    return [(int(numero), texte) for texte in textes for motif in motifs
            for numero in re.findall(motif + r'(?![\d,]| ?kW| ?V\b)', texte)]


def url_entree(pk):
    return f'{url_detail(pk)}entree-electrique/'


def url_resultat(pk):
    return f'{url_detail(pk)}resultat/'


class BaseValidation(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        ParametresCalepinage.objects.create(
            company=self.company,
            norme_electrique={'norme': 'nf_c_15_100'})
        module = self._produit(
            nom='Module 710', type_fiche='module', vmp_v=41.4, voc_v=49.3,
            isc_a=18.59, imp_a=17.59, pmax_wc=710.0)
        onduleur = self._produit(
            nom='Onduleur 10 kW', type_fiche='onduleur', ond_n_mppt=2,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=26.0, ond_ac_kw=10.0,
            ond_phases=3)
        self.entree_initiale = {
            'module_produit': module.pk, 'onduleur_produit': onduleur.pk,
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
            'phases': 3,
        }
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT,
            resultat={CLE_ENTREE: dict(self.entree_initiale)})

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL150-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit


class Ecriture(BaseValidation):

    def test_refus_nomme_le_champ_et_n_ecrit_rien(self):
        for saisie, champ in SAISIES_REFUSEES:
            with self.subTest(saisie=saisie):
                # Une saisie de température partielle : on retire d'abord la
                # paire stockée pour que le minimum posté soit SEUL.
                if 'temperature_min_c' in saisie:
                    stocke = {cle: valeur for cle, valeur
                              in self.entree_initiale.items()
                              if not cle.startswith('temperature_')}
                    Calepinage.objects.filter(pk=self.calepinage.pk).update(
                        resultat={CLE_ENTREE: stocke})
                else:
                    Calepinage.objects.filter(pk=self.calepinage.pk).update(
                        resultat={CLE_ENTREE: dict(self.entree_initiale)})
                self.calepinage.refresh_from_db()
                avant = dict(self.calepinage.resultat[CLE_ENTREE])
                reponse = self.api.post(url_entree(self.calepinage.pk),
                                        saisie, format='json')
                self.assertEqual(reponse.status_code, 400, reponse.data)
                self.assertIn(champ, reponse.data)
                self.calepinage.refresh_from_db()
                self.assertEqual(self.calepinage.resultat[CLE_ENTREE], avant)
                lecture = self.api.get(url_resultat(self.calepinage.pk))
                self.assertEqual(lecture.status_code, 200)

    def test_nan_inf_refuses(self):
        for valeur in (float('nan'), float('inf'), float('-inf')):
            for cle in ('dc_m', 'ac_m'):
                with self.subTest(cle=cle, valeur=valeur):
                    with self.assertRaises(EntreeInvalide) as refus:
                        enregistrer_entree(self.calepinage, {cle: valeur})
                    self.assertEqual(refus.exception.champ, cle)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE],
                         self.entree_initiale)

    def test_liaison_de_plus_de_1000_m_refusee_en_disant_la_borne(self):
        self.assertEqual(self.api.post(url_entree(self.calepinage.pk), {'dc_m': 1000}, format='json').status_code, 200)
        reponse = self.api.post(url_entree(self.calepinage.pk), {'dc_m': 1001}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('Longueur de liaison DC (m) : 1 000 m au plus', str(reponse.data['dc_m']))
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE]['dc_m'], 1000)

    def test_un_accord_se_relit_a_l_identique(self):
        reponse = self.api.post(url_entree(self.calepinage.pk),
                                {'dc_m': 25.0, 'phases': 3}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE]['dc_m'], 25.0)

    def test_caractere_nul_est_un_conflit_409_et_n_ecrit_rien(self):
        """ENF11 (api-fuzz-full 24/10) : un NUL (clé OU valeur, à toute
        profondeur) ne se range pas en JSONB et un sous-objet libre ne peut
        pas le dire au schéma : 409, jamais 400 « conforme » ni 500."""
        for saisie in ({'regime': 'T\x00T'}, {'exigence_marche': {'a\x00': 1}},
                       {'cheminement': {'pans': {'x': {'note': 'a\x00'}}}}):
            with self.subTest(saisie=saisie):
                reponse = self.api.post(url_entree(self.calepinage.pk),
                                        saisie, format='json')
                self.assertEqual(reponse.status_code, 409, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE],
                         self.entree_initiale)

    def test_corps_publie_type_chaque_champ_et_ce_qu_il_publie_est_accepte(self):
        """Le corps du schéma type CHAQUE champ de l'entrée (plus de ``{}``
        libre : ``temperature_max_c: []`` était « conforme » puis refusé) et
        un représentant de chaque forme publiée est accepté par le serveur."""
        from apps.calepinage.champs_entree import corps_entree_resserre
        from apps.calepinage.services.electrique import CHAMPS_ENTREE

        regle = corps_entree_resserre()
        self.assertEqual(set(regle['properties']), set(CHAMPS_ENTREE))
        self.assertFalse(regle['additionalProperties'])
        for cle, forme in regle['properties'].items():
            self.assertTrue(forme, f'{cle} est publié libre ({{}})')
        accepte = {
            'temperature_min_c': -10, 'temperature_max_c': 55, 'dc_m': 12.5,
            'ac_m': 3, 'phases': 3, 'regime': 'TN', 'zone_keraunique': True,
            'inclure_prise_terre': False, 'longueur_chaine_forcee': 12,
            'plafond_kwc_par_onduleur': 8.5, 'cheminement': {},
            'transformateur': {'declare': False},
            'batterie': {'strategie': 'autoconso', 'couplage': 'ac',
                         'packs': 2, 'heures_charge': [10, 11]},
            'hors_reseau': {'actif': False, 'jours_autonomie': 2},
        }
        entree = enregistrer_entree(self.calepinage, accepte)
        self.assertEqual(entree['regime'], 'TN')
        self.assertEqual(entree['batterie']['packs'], 2)
        # ACAL786 — les cinq clés de secours et de commande sont typées, et
        # les deux corps d'essai du contrat sont acceptés (200).
        batterie = regle['properties']['batterie']['properties']
        for cle in ('appareils', 'duree_secours_h', 'fenetres',
                    'part_effacable_pct', 'plafond_effacable_kw',
                    'coupures'):  # coupures : ACAL796
            self.assertTrue(batterie[cle], cle)
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1]
                              / 'contract_samples'
                              / 'calepinage_entree_electrique.json')
                             .read_text(encoding='utf-8'))
        # ACAL790 — les seuils hors réseau sont publiés et leur corps accepté.
        self.assertTrue(regle['properties']['hors_reseau']['properties'][
            'seuils'])
        self.assertTrue(regle['properties']['hors_reseau']['properties'][
            'groupe'])  # ACAL800
        for cle in ('exemple_secours', 'exemple_commande_avancee',
                    'exemple_hors_reseau_avance'):
            with self.subTest(corps=cle):
                reponse = self.api.post(url_entree(self.calepinage.pk),
                                        contrat[cle], format='json')
                self.assertEqual(reponse.status_code, 200, reponse.data)


class EcritureSurEtatPerime(BaseValidation):
    """R105-7 — deux onglets sur « Saisies électriques » : le second ne remplace plus la valeur du premier
    sans le dire. Le jeton (``empreinte``) est lu avec les saisies et renvoyé dans ``If-Match``."""

    def _lire(self):
        reponse = self.api.get(url_entree(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _ecrire(self, corps, **entetes):
        return self.api.post(url_entree(self.calepinage.pk), corps, format='json', **entetes)

    def _stockee(self):
        self.calepinage.refresh_from_db()
        return self.calepinage.resultat[CLE_ENTREE]

    def test_un_jeton_perime_repond_409_en_clair_et_n_ecrit_rien(self):
        onglet_1, onglet_2 = self._lire()['empreinte'], self._lire()['empreinte']
        self.assertTrue(onglet_1)
        self.assertEqual(onglet_1, onglet_2)
        premier = self._ecrire({'dc_m': 40.0}, HTTP_IF_MATCH=f'"{onglet_1}"')
        self.assertEqual(premier.status_code, 200, premier.data)
        date = self.calepinage.__class__.objects.get(pk=self.calepinage.pk).resultat['saisie_electrique_le']

        second = self._ecrire({'dc_m': None}, HTTP_IF_MATCH=f'"{onglet_2}"')

        self.assertEqual(second.status_code, 409, second.data)
        self.assertEqual(second.data['code'], 'document_modifie')
        self.assertIn('modifiés ailleurs', second.data['detail'])
        self.assertEqual(second.data['empreinte_courante'], self._lire()['empreinte'])
        self.assertEqual(self._stockee()['dc_m'], 40.0)
        self.assertEqual(self.calepinage.resultat['saisie_electrique_le'], date)
        contrat = json.loads((pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_entree_electrique.json').read_text(encoding='utf-8'))
        self.assertEqual(set(contrat['exemple_refus_409']), set(second.data) - {'error'})
        self.assertEqual(contrat['exemple_refus_409']['detail'], second.data['detail'])

    def test_le_jeton_courant_ecrit_et_change_avec_la_saisie(self):
        avant = self._lire()['empreinte']
        self.assertEqual(self._ecrire({'dc_m': 40.0}, HTTP_IF_MATCH=f'"{avant}"').status_code, 200)
        apres = self._lire()['empreinte']
        self.assertNotEqual(apres, avant)
        self.assertEqual(self._ecrire({'ac_m': 12.0}, HTTP_IF_MATCH=f'"{apres}"').status_code, 200)
        self.assertEqual((self._stockee()['dc_m'], self._stockee()['ac_m']), (40.0, 12.0))

    def test_un_client_ancien_sans_jeton_reste_accepte(self):
        """Le temps du déploiement (et pour les autres cartes de l'étape) : pas d'en-tête, pas de comparaison."""
        self._lire()
        self.assertEqual(self._ecrire({'dc_m': 40.0}).status_code, 200)
        self.assertEqual(self._ecrire({'dc_m': 25.0}).status_code, 200)
        self.assertEqual(self._ecrire({'dc_m': 26.0}, HTTP_IF_MATCH='').status_code, 200)
        self.assertEqual(self._stockee()['dc_m'], 26.0)

    def test_le_jeton_est_compare_a_l_entree_relue_sous_verrou(self):
        """L'instance de la requête est PÉRIMÉE (lue avant l'écriture de l'autre onglet) : c'est la base qui décide."""
        from apps.calepinage.services.layout import SaisiesModifiees

        jeton = self._lire()['empreinte']
        requete_2 = Calepinage.objects.get(pk=self.calepinage.pk)
        enregistrer_entree(Calepinage.objects.get(pk=self.calepinage.pk), {'dc_m': 40.0})
        with self.assertRaises(SaisiesModifiees):
            enregistrer_entree(requete_2, {'dc_m': 25.0}, empreinte=jeton)
        self.assertEqual(self._stockee()['dc_m'], 40.0)


class AffectationManuelleEcrite(BaseValidation):
    """ACAL1627 — un drapeau « optimiseur » non booléen est refusé à
    l'ÉCRITURE (400 nommant le champ et le module), rien n'est stocké ;
    ``true`` / ``false`` / absent sont acceptés."""

    def _ligne(self, **extra):
        return dict({'module': 'z1#2', 'chaine': 1, 'mppt': 1,
                     'onduleur': 1}, **extra)

    def test_optimiseur_oui_400_et_rien_n_est_stocke(self):
        avant = dict(self.calepinage.resultat[CLE_ENTREE])
        reponse = self.api.post(url_entree(self.calepinage.pk), {
            'affectation_manuelle': [self._ligne(optimiseur='oui')]},
            format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('optimiseur', reponse.data)
        self.assertIn('z1#2', reponse.data['optimiseur'])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE], avant)

    def test_vrai_faux_ou_absent_acceptes(self):
        for extra in ({'optimiseur': True}, {'optimiseur': False}, {}):
            with self.subTest(extra=extra):
                reponse = self.api.post(url_entree(self.calepinage.pk), {
                    'affectation_manuelle': [self._ligne(**extra)]},
                    format='json')
                self.assertEqual(reponse.status_code, 200, reponse.data)

    def test_chaine_99_mppt_99_onduleur_9_refusee_et_rien_n_est_stocke(self):
        """Lot 50 (rejeu 18) — l'onduleur désigné est UN onduleur à 2 entrées MPPT : onduleur 9 et entrée 99
        sont refusés à l'écriture, chaque refus sous SON champ et disant ce qui existe ; rien n'est stocké.
        D-ACAL-315 : la phrase cite le numéro AFFICHÉ (rang sans trou) : la chaîne 99, posée à côté d'une
        chaîne automatique, est la « Chaîne 2 » de l'écran."""
        avant = dict(self.calepinage.resultat[CLE_ENTREE])
        reponse = self.api.post(url_entree(self.calepinage.pk), {
            'affectation_manuelle': [self._ligne(chaine=99, mppt=99, onduleur=9)]}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertEqual(reponse.data['onduleur'], "Chaîne 2 : l'onduleur 9 n'existe pas, le matériel désigné "
                                                   "n'en compte qu'un : choisissez 1.")
        self.assertEqual(reponse.data['mppt'], "Chaîne 2 : chaque onduleur n'a que 2 entrées MPPT : "
                                               "choisissez 1 ou 2.")
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE], avant)
        reponse = self.api.post(url_entree(self.calepinage.pk), {
            'affectation_manuelle': [self._ligne(mppt=3)]}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertEqual(reponse.data, {'mppt': "Chaîne 1 : l'onduleur 1 n'a que 2 entrées MPPT : "
                                                "choisissez 1 ou 2."})

    def test_fiche_sans_nombre_d_entrees_mppt_enregistre_et_dit_non_verifie(self):
        """Lot 50 — la fiche ne publie pas son nombre d'entrées MPPT : l'affectation est ENREGISTRÉE (rien ne
        prouve le défaut) et le résultat servi le dit « non vérifié »."""
        muet = self._produit(nom='Onduleur muet', type_fiche='onduleur', ond_mppt_v_min=160.0,
                             ond_mppt_v_max=950.0, ond_v_max_abs=1100.0, ond_i_max_mppt_a=26.0,
                             ond_ac_kw=10.0, ond_phases=3)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat={CLE_ENTREE: dict(self.entree_initiale, onduleur_produit=muet.pk)})
        reponse = self.api.post(url_entree(self.calepinage.pk), {
            'affectation_manuelle': [self._ligne(mppt=5)]}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['electrique']['controle_affectation'], {'a_revoir': [], 'non_verifie': [
            "Numéros d'onduleur et d'entrée MPPT non vérifiés : la fiche de l'onduleur ne donne pas son nombre "
            "d'entrées MPPT."]})


class AffectationManuelleEcriteSansBase(SimpleTestCase):
    """ACAL1627 — la même règle, jugée par ``_valider_entree`` seul."""

    def test_le_refus_nomme_le_champ_et_le_module(self):
        from apps.calepinage.services.electrique import _valider_entree

        lignes = [{'module': 'area-2#48', 'chaine': 1, 'optimiseur': 'oui'}]
        saisie = {'temperature_min_c': -5.0, 'temperature_max_c': 70.0}
        with self.assertRaises(EntreeInvalide) as refus:
            _valider_entree(None, dict(saisie, affectation_manuelle=lignes),
                            {'affectation_manuelle': lignes})
        self.assertEqual(refus.exception.champ, 'optimiseur')
        self.assertIn('area-2#48', str(refus.exception))
        lignes[0]['optimiseur'] = True
        _valider_entree(None, dict(saisie, affectation_manuelle=lignes),
                        {'affectation_manuelle': lignes})

    def test_la_forme_publiee_est_celle_que_le_service_accepte(self):
        """api-fuzz #1573 — l'affectation manuelle est une LISTE (publiée
        « objet », `{}` était conforme puis refusé) ; un groupe d'appoint
        ACTIF publie ses quatre grandeurs comme requises."""
        from apps.calepinage.champs_entree import corps_entree_resserre
        from apps.calepinage.services.electrique import _valider_entree

        publiees = corps_entree_resserre()['properties']
        self.assertEqual(publiees['affectation_manuelle']['type'], 'array')
        saisie = {'temperature_min_c': -5.0, 'temperature_max_c': 70.0}
        _valider_entree(None, dict(saisie, affectation_manuelle=[]),
                        {'affectation_manuelle': []})
        groupe = publiees['hors_reseau']['properties']['groupe']
        inactif, actif = groupe['anyOf']
        self.assertEqual(inactif['properties']['actif']['enum'], [False])
        self.assertEqual(set(actif['required']), {
            'actif', 'puissance_kw', 'soc_demarrage_pct', 'soc_arret_pct',
            'heures_max_par_jour'})


class EvaluationAChaud(BaseValidation):
    """ACAL615 — un onduleur désigné À CHAUD (``evaluer-electrique``) est
    validé comme à l'enregistrement, rend SON verdict et n'écrit rien."""

    def test_onduleur_b_rend_son_verdict_sans_rien_ecrire(self):
        # B : onduleur de la société dont la fiche est incomplète (pas de
        # tension maximale absolue) — son verdict ne peut être que
        # « indéterminé », celui de A non.
        onduleur_b = self._produit(
            nom='Onduleur B', type_fiche='onduleur', ond_n_mppt=2,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0, ond_ac_kw=10.0,
            ond_phases=3)
        url = f'{url_detail(self.calepinage.pk)}evaluer-electrique/'
        self.calepinage.refresh_from_db()
        avant = self.calepinage.resultat
        avec_a = self.api.post(url, {}, format='json')
        self.assertEqual(avec_a.status_code, 200, avec_a.data)
        avec_b = self.api.post(url, {'entree_electrique': {
            'onduleur_produit': onduleur_b.pk}}, format='json')
        self.assertEqual(avec_b.status_code, 200, avec_b.data)
        self.assertNotEqual(avec_a.data['verdict'], 'indetermine')
        self.assertEqual(avec_b.data['verdict'], 'indetermine')
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat, avant)

    def test_id_illisible_ou_absent_404_nomme_jamais_500(self):
        url = f'{url_detail(self.calepinage.pk)}evaluer-electrique/'
        for valeur in ('abc', 999999):
            with self.subTest(valeur=valeur):
                r = self.api.post(url, {'entree_electrique': {
                    'onduleur_produit': valeur}}, format='json')
                self.assertEqual(r.status_code, 404, r.data)
                self.assertEqual(
                    r.data['onduleur_produit'],
                    'Produit introuvable dans votre catalogue (#%s).' % valeur)
        for vide in ('', None):
            with self.subTest(vide=vide):
                r = self.api.post(url, {'entree_electrique': {
                    'onduleur_produit': vide}}, format='json')
                self.assertEqual(r.status_code, 200, r.data)


class Lecture(BaseValidation):

    def test_decision_perimee_devient_avertissement(self):
        entree = dict(self.entree_initiale, protections={
            'ecartes': [{'repere': 'ZZ9', 'motif': 'organe retiré'}]})
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat={CLE_ENTREE: entree})
        reponse = self.api.get(url_resultat(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIn('décision périmée : organe ZZ9',
                      reponse.data['avertissements'])
        # La décision reste STOCKÉE : elle reviendra avec l'organe.
        self.calepinage.refresh_from_db()
        self.assertEqual(
            self.calepinage.resultat[CLE_ENTREE]['protections']['ecartes'][0]
            ['repere'], 'ZZ9')

    def test_affectation_fausse_deja_rangee_s_ouvre_a_revoir_jamais_500(self):
        """Lot 50 — une affectation 99/99/9 RANGÉE avant la garde : le résultat, l'entrée et l'évaluation
        s'ouvrent (200), et la raison « à revoir » est servie en clair, au numéro affiché (D-ACAL-315)."""
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={CLE_ENTREE: dict(
            self.entree_initiale, affectation_manuelle=[
                {'module': 'z1#1', 'chaine': 99, 'mppt': 99, 'onduleur': 9}])})
        phrases = ["Chaîne 2 : l'onduleur 9 n'existe pas, le matériel désigné n'en compte qu'un : choisissez 1.",
                   "Chaîne 2 : chaque onduleur n'a que 2 entrées MPPT : choisissez 1 ou 2."]
        lecture = self.api.get(url_resultat(self.calepinage.pk))
        self.assertEqual(lecture.status_code, 200, lecture.data)
        self.assertEqual(lecture.data['electrique']['controle_affectation'],
                         {'a_revoir': phrases, 'non_verifie': []})
        self.assertEqual(self.api.get(url_entree(self.calepinage.pk)).status_code, 200)
        evaluation = self.api.post(f'{url_detail(self.calepinage.pk)}evaluer-electrique/', {}, format='json')
        self.assertEqual(evaluation.status_code, 200, evaluation.data)
        for phrase in phrases:
            self.assertIn(phrase, evaluation.data['bloquants'])

    def test_affectation_99_99_9_rangee_aucune_phrase_ne_cite_un_numero_non_saisi(self):
        """Lot 50 (rejeu 19) — 8 modules RANGÉS en chaîne 99 / MPPT 99 / onduleur 9 sur UN onduleur à 2 entrées
        dont la fiche borne le courant d'entrée : aucune phrase servie ne cite « entrée MPPT 115 »
        (= 99 + (9 − 1) × 2, numérotation globale) ni un numéro qui n'est ni saisi ni existant."""
        FicheTechnique.objects.filter(company=self.company, type_fiche='onduleur').update(
            ond_i_max_mppt_a=Decimal('15'), ond_isc_max_mppt_a=Decimal('15'))
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={CLE_ENTREE: dict(
            self.entree_initiale, nombre_onduleurs=1, affectation_manuelle=[
                {'module': 'z1#%d' % rang, 'chaine': 99, 'mppt': 99, 'onduleur': 9} for rang in range(1, 9)])})
        lecture = self.api.get(url_resultat(self.calepinage.pk))
        evaluation = self.api.post(f'{url_detail(self.calepinage.pk)}evaluer-electrique/', {}, format='json')
        self.assertEqual((lecture.status_code, evaluation.status_code), (200, 200))
        textes = _textes_servis([lecture.data, evaluation.data])
        # Saisis (99, 9) ou existants : l'onduleur 1, ses entrées 1 et 2, les chaînes de la table servie.
        table = [ligne for ligne in lecture.data['electrique']['affectation'] if ligne['chaine'] is not None]
        permis = {99, 9, 1, 2} | {ligne['chaine_affichee'] for ligne in table}
        cites = _numeros_cites(textes)
        self.assertTrue(any('MPPT' in texte and 'Imp' in texte or 'Isc' in texte for texte in textes))
        self.assertEqual([t for t in textes if '115' in t and not re.fullmatch(r'[0-9a-f]{64}', t)], [])
        self.assertEqual([(n, texte) for n, texte in cites if n not in permis], [])
        # Les points du dossier : les 3 motifs bloquants, chacun dit en clair.
        bloquants = [m['libelle'] for m in evaluation.data['publication']['motifs'] if m['statut'] == 'bloquant']
        self.assertEqual(evaluation.data['points'], len(bloquants))
        # D-ACAL-315 — la phrase cite le numéro que la table servie affiche pour la chaîne rangée sous 99.
        affichee, = {ligne['chaine_affichee'] for ligne in table if ligne['chaine'] == 99}
        self.assertNotEqual(affichee, 99)
        self.assertIn("Chaîne %s : l'onduleur 9 n'existe pas, le matériel désigné n'en compte qu'un : choisissez 1."
                      % affichee, bloquants)
        self.assertIn("Chaîne %s : chaque onduleur n'a que 2 entrées MPPT : choisissez 1 ou 2." % affichee, bloquants)

    def _deux_onduleurs_isc_borne(self, **entree):
        """2 onduleurs × 2 entrées MPPT acceptés, fiche bornant l'Isc d'entrée à 15 A (un module : 18,59 A)."""
        FicheTechnique.objects.filter(company=self.company, type_fiche='onduleur').update(
            ond_i_max_mppt_a=Decimal('15'), ond_isc_max_mppt_a=Decimal('15'))
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={CLE_ENTREE: dict(
            self.entree_initiale, nombre_onduleurs=2, **entree)})
        lecture = self.api.get(url_resultat(self.calepinage.pk))
        evaluation = self.api.post(f'{url_detail(self.calepinage.pk)}evaluer-electrique/', {}, format='json')
        self.assertEqual((lecture.status_code, evaluation.status_code), (200, 200))
        return _textes_servis([lecture.data, evaluation.data])

    def test_deux_onduleurs_onduleur_2_entree_1_aucune_phrase_ne_cite_l_entree_globale_3(self):
        """Lot 50 — chaîne saisie sur l'onduleur 2 / entrée 1 (2 entrées par onduleur) : la phrase dit
        « entrée MPPT 1 de l'onduleur 2 », jamais « entrée MPPT 3 » (numéro global que personne n'a saisi)."""
        textes = self._deux_onduleurs_isc_borne(affectation_manuelle=[
            {'module': 'z1#%d' % rang, 'chaine': 1, 'mppt': 1, 'onduleur': 2} for rang in range(1, 9)])
        for debut in ("Isc : entrée MPPT 1 de l'onduleur 2 — 18,6 A cumulés par les chaînes CH1",
                      "entrée MPPT 1 de l'onduleur 2 : 1 chaîne(s) en parallèle → Isc cumulé 18,6 A > 15,0 A maxi "
                      "admissible en court-circuit sur l'entrée MPPT 1 de l'onduleur 2",
                      "Publication impossible : entrée MPPT 1 de l'onduleur 2 : 1 chaîne(s) en parallèle"):
            self.assertTrue(any(texte.startswith(debut) for texte in textes), debut)
        self.assertEqual([texte for texte in textes if 'MPPT 3' in texte], [])
        self.assertEqual([(n, t) for n, t in _numeros_cites(textes, (r'entrées? MPPT (\d+)',)) if n > 2], [])

    def test_deux_onduleurs_numerotation_automatique_aucune_entree_au_dela_de_2(self):
        """Lot 50 — même matériel, câblage AUTOMATIQUE : aucune phrase ne cite une entrée MPPT au-delà
        des 2 entrées d'un onduleur ; une phrase de courant nomme son onduleur."""
        textes = self._deux_onduleurs_isc_borne()
        for debut in (r"Isc : entrée MPPT [12] de l'onduleur [12] — ",
                      r"Publication impossible : entrée MPPT [12] de l'onduleur [12] : "):
            self.assertTrue(any(re.match(debut, texte) for texte in textes), debut)
        self.assertEqual([(n, t) for n, t in _numeros_cites(textes, (r'entrées? MPPT (\d+)',)) if n > 2], [])

    def test_deux_onduleurs_chaine_ond2_entree1_verdict_schema_pdf_export_disent_la_meme_entree(self):
        """Lot 51 (rejeu 20) — 2 onduleurs × 2 entrées, 32 modules, chaîne 2 SAISIE sur l'onduleur 2 / entrée 1 : le
        verdict, l'amorce du schéma, la planche du PDF et l'export disent tous onduleur 2 / entrée 1 ; le schéma ne
        dessine plus la répartition automatique du noyau (« Ond. 1 · MPPT 2 »), mais le câblage que le verdict juge."""
        from unittest import mock

        from apps.calepinage.services.export_tableur import _table_modules
        from apps.calepinage.services.rapport.electrique import bloc_schema_unifilaire

        FicheTechnique.objects.filter(company=self.company, type_fiche='onduleur').update(
            ond_i_max_mppt_a=Decimal('18'))  # Isc 18,59 A > 18 A (borne de repli) : une ALERTE nomme l'entrée
        layout = json.loads(json.dumps(LAYOUT))
        layout['zones'][0].update(neededPanels=32, result={'count': 32})
        Calepinage.objects.filter(pk=self.calepinage.pk).update(roof_layout=layout, resultat={CLE_ENTREE: dict(
            self.entree_initiale, nombre_onduleurs=2, affectation_manuelle=[
                {'module': 'z1#%d' % rang, 'chaine': 1 + (rang > 16), 'mppt': 1, 'onduleur': 1 + (rang > 16)}
                for rang in range(1, 33)])})
        lecture = self.api.get(url_resultat(self.calepinage.pk))
        evaluation = self.api.post(f'{url_detail(self.calepinage.pk)}evaluer-electrique/', {}, format='json')
        schema = self.api.get(f'{url_detail(self.calepinage.pk)}schema-unifilaire/')
        self.assertEqual((lecture.status_code, evaluation.status_code, schema.status_code), (200, 200, 200))
        verdict = _textes_servis([lecture.data, evaluation.data])
        self.assertTrue(any(t.startswith("entrée MPPT 1 de l'onduleur 2 : 1 chaînes en parallèle") for t in verdict))
        amorces = re.findall(r'>(Ond\. \d+ · MPPT \d+|MPPT \d+) · \d+ chaîne', schema.data['svg'] or '')
        self.assertEqual(amorces, ['Ond. 1 · MPPT 1', 'Ond. 2 · MPPT 1'])
        doc_chaines = schema.data['schema_electrique']['chaines']
        self.assertEqual([(c['numero'], c['onduleur'], c['entree']) for c in doc_chaines], [(1, 1, 1), (2, 2, 1)])
        rendu = mock.patch('core.pdf.render_pdf', return_value=b'%PDF')
        planche = rendu.start()
        self.addCleanup(rendu.stop)
        self.calepinage.refresh_from_db()
        bloc_schema_unifilaire(self.calepinage)
        self.assertEqual(re.findall(r'>(Ond\. \d+ · MPPT \d+) · ', planche.call_args.kwargs['html']), amorces)
        geometrie = {'pans': [{'repere': 'z1', 'libelle': 'Sud', 'batiment': '', 'azimut_deg': 180.0, 'pente_deg': 15.0,
                               'modules': [(float(rang), 0.0) for rang in range(32)]}]}
        entetes, lignes = _table_modules(geometrie, lecture.data)
        self.assertEqual({tuple(ligne[-3:]) for ligne in lignes}, {(1, 1, 1), (2, 2, 1)})
        self.assertEqual(entetes[-2:], ['Onduleur', 'MPPT'])
        servis = verdict + [schema.data['svg'], planche.call_args.kwargs['html']]
        self.assertEqual([t for t in servis if 'Ond. 1 · MPPT 2' in t or 'MPPT 3' in t or 'MPPT 4' in t], [])

    def test_resultat_reste_200_apres_saisie_ancienne(self):
        entree = dict(self.entree_initiale, protections='oops',
                      terre={'continuite_structure_barrette_ohm': 0.2})
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat={CLE_ENTREE: entree})
        reponse = self.api.get(url_resultat(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        textes = ' '.join(reponse.data['avertissements'])
        self.assertIn('décision illisible', textes)
        self.assertIn('terre', textes)


class EcritureSansDroit(BaseValidation):
    """Lot 69 — l'écran ferme ses champs en lecture seule ; le serveur refuse de toute façon."""

    def test_un_lecteur_lit_l_entree_mais_ne_l_ecrit_pas(self):
        role = Role.objects.create(company=self.company, nom='Lecteur lot 69', permissions=[CAL_VOIR])
        api = self._client(get_user_model().objects.create_user(
            username='lot69_lecteur', password='x', company=self.company, role=role))
        self.assertEqual(api.get(url_entree(self.calepinage.pk)).status_code, 200)
        reponse = api.post(url_entree(self.calepinage.pk), {'dc_m': 33}, format='json')
        self.assertEqual(reponse.status_code, 403, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat[CLE_ENTREE], self.entree_initiale)


class EvaluationEnLectureSeule(BaseValidation):
    """Lot 69 — ``evaluer-electrique`` calcule et n'écrit RIEN : l'écran en lecture seule
    peut l'appeler. Aucune requête d'écriture, quelle que soit la cause de la lecture seule."""

    def setUp(self):
        super().setUp()
        self.url = f'{url_detail(self.calepinage.pk)}evaluer-electrique/'
        # Un écart de longueur HORS TOLÉRANCE : le cas où CAL170 journalise (à
        # l'enregistrement du plan, jamais ici).
        ecart = mock.patch(
            'apps.calepinage.services.electrique._longueur_chaine_retenue',
            return_value={'hors_tolerance': True, 'longueur': 12,
                          'longueur_dossier': 9, 'ecart': 3})
        ecart.start()
        self.addCleanup(ecart.stop)

    def _poster(self, api, corps=None, **entetes):
        with CaptureQueriesContext(connection) as requetes:
            reponse = api.post(self.url, corps or {}, format='json', **entetes)
        ecritures = [r['sql'] for r in requetes.captured_queries
                     if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        return reponse, ecritures

    def test_modifiable_puis_devis_accepte_aucune_ecriture(self):
        reponse, ecritures = self._poster(self.api)
        self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)
        client = Client.objects.create(company=self.company, nom='Client lot 69')
        devis = Devis.objects.create(company=self.company, client=client,
                                     reference='DEV-LOT69-1', statut='accepte')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=devis)
        reponse, ecritures = self._poster(self.api)
        self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)

    def _compte(self, nom, permissions, company=None):
        company = company or self.company
        role = Role.objects.create(company=company, nom=nom, permissions=permissions)
        return self._client(get_user_model().objects.create_user(
            username=nom, password='x', company=company, role=role))

    def _archiver(self):
        Calepinage.objects.filter(pk=self.calepinage.pk).update(archive_le=timezone.now())

    def test_un_lecteur_evalue_sans_ecrire_meme_archive(self):
        lecteur = self._compte('eval_lecteur', [CAL_VOIR])
        reponse, ecritures = self._poster(lecteur)
        self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)
        self._archiver()
        for api in (lecteur, self.api):
            reponse, ecritures = self._poster(api)
            self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)

    def _evaluer_en_espionnant(self, api, corps):
        """``(réponse, tâches mises en file, clés de cache posées)`` — cache vidé : aucun dédoublonnage ne masque."""
        cache.clear()
        with mock.patch('celery.app.task.Task.apply_async', autospec=True) as tache, \
                mock.patch.object(cache, 'set', wraps=cache.set) as pose, \
                mock.patch.object(cache, 'add', wraps=cache.add) as ajout:
            reponse, ecritures = self._poster(api, corps)
        self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)
        return (reponse, [a.args[0].name for a in tache.call_args_list],
                [str(a.args[0]) for a in pose.call_args_list + ajout.call_args_list])

    def test_lecture_seule_ni_tache_en_file_ni_cache_du_dossier(self):
        """Lead SANS conception rangée : la lecture de qui peut modifier met son premier calcul en file ; en
        lecture seule, rien ne part, pour les trois formes du corps — et le verdict servi est le même."""
        corps_possibles = ({}, {'layout': self.calepinage.roof_layout or {}},
                           {'entree_electrique': self.entree_initiale})
        attendus = []
        for corps in corps_possibles:
            reponse, taches, _cles = self._evaluer_en_espionnant(self.api, corps)
            self.assertEqual(taches, ['ventes.relancer_conception'])
            attendus.append(reponse.data)
        lecteur = self._compte('eval_file', [CAL_VOIR])
        avant = Calepinage.objects.filter(pk=self.calepinage.pk).values().get()
        for archive in (False, True):
            if archive:
                self._archiver()
                avant = Calepinage.objects.filter(pk=self.calepinage.pk).values().get()
            for api in (lecteur, self.api) if archive else (lecteur,):
                for corps, attendu in zip(corps_possibles, attendus):
                    with self.subTest(archive=archive, corps=list(corps), lecteur=api is lecteur):
                        reponse, taches, cles = self._evaluer_en_espionnant(api, corps)
                        self.assertEqual(taches, [])
                        self.assertEqual([c for c in cles if 'conception' in c or 'calepinage' in c], [])
                        self.assertEqual(reponse.data, attendu)
            self.assertEqual(Calepinage.objects.filter(pk=self.calepinage.pk).values().get(), avant)

    def test_lecture_seule_conception_rangee_perimee_sans_relance(self):
        """L'autre chemin de relance : une version rangée périmée, sans verdicts."""
        ConceptionLead.ranger(lead=Lead.objects.get(pk=self.calepinage.lead_id), **_champs_version())
        attendu, _taches, _cles = self._evaluer_en_espionnant(self.api, {})
        self._archiver()
        for api in (self._compte('eval_perimee', [CAL_VOIR]), self.api):
            reponse, taches, _cles = self._evaluer_en_espionnant(api, {})
            self.assertEqual(taches, [])
            self.assertEqual(reponse.data, attendu.data)

    def test_passe_outre_du_directeur_ne_laisse_aucune_trace(self):
        directeur = self._client(make_directeur(self.company, 'eval_directeur'))
        client = Client.objects.create(company=self.company, nom='Client passe-outre')
        devis = Devis.objects.create(company=self.company, client=client,
                                     reference='DEV-LOT69-2', statut='accepte')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=devis)
        reponse, ecritures = self._poster(directeur, **ENTETE_PASSE_OUTRE)
        self.assertEqual((reponse.status_code, ecritures), (200, []), reponse.data)

    def test_autre_societe_404_et_sans_droit_de_lecture_403(self):
        ailleurs = Company.objects.create(nom='Autre société éval', slug='autre-societe-eval')
        self.assertEqual(self._poster(self._compte('eval_ailleurs', [CAL_VOIR], ailleurs))[0].status_code, 404)
        self.assertEqual(self._poster(self._compte('eval_sans_droit', []))[0].status_code, 403)
        self._archiver()
        self.assertEqual(self._poster(self._compte('eval_ailleurs_2', [CAL_VOIR], ailleurs))[0].status_code, 404)
        self.assertEqual(self._poster(self._compte('eval_sans_droit_2', []))[0].status_code, 403)

    def test_controle_rapide_d_une_chaine_meme_garde(self):
        """Même règle que l'évaluation : lire suffit ; corps vide = 400 nommé, donc la garde est passée."""
        self.url = url_detail(self.calepinage.pk).replace(f'{self.calepinage.pk}/', 'controle-chaine/')
        lecteur = self._compte('chaine_lecteur', [CAL_VOIR])
        with mock.patch('celery.app.task.Task.apply_async') as tache:
            reponse, ecritures = self._poster(lecteur)
        tache.assert_not_called()
        self.assertEqual((reponse.status_code, ecritures), (400, []), reponse.data)
        self.assertIn('temperature_min_c', reponse.data)
        self.assertEqual(self._poster(self._compte('chaine_sans_droit', []))[0].status_code, 403)

    def test_les_ecritures_voisines_gardent_leur_refus(self):
        lecteur = self._compte('voisin_lecteur', [CAL_VOIR])
        self.assertEqual(lecteur.post(url_entree(self.calepinage.pk), {'dc_m': 33}, format='json').status_code, 403)
        self._archiver()
        self.assertEqual(self.api.post(url_entree(self.calepinage.pk), {'dc_m': 33}, format='json').status_code, 409)


PNG_1PX = b'\x89PNG\r\n\x1a\n' + b'\x00' * 16


class LecturesEnLectureSeule(BaseValidation):
    """Lot 69 — une LECTURE (GET) ne lance ni n'écrit rien pour qui ne peut que lire : lecteur, dossier
    archivé, dossier figé par un devis accepté. L'éditeur d'un dossier libre garde tout."""

    _compte = EvaluationEnLectureSeule._compte
    _archiver = EvaluationEnLectureSeule._archiver

    def _figer(self, statut='accepte'):
        client = Client.objects.create(company=self.company, nom='Client gel')
        devis = Devis.objects.create(company=self.company, client=client, reference='DEV-LOT69-GEL', statut=statut)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis=devis)

    def _ligne(self):
        return Calepinage.objects.filter(pk=self.calepinage.pk).values().get()

    def _lire_en_espionnant(self, api, chemin, vider=True):
        """``(données, tâches mises en file, écritures en base)`` d'un GET du dossier, cache vidé."""
        if vider:
            cache.clear()
        with mock.patch('celery.app.task.Task.apply_async', autospec=True) as tache, \
                CaptureQueriesContext(connection) as requetes:
            reponse = api.get(url_detail(self.calepinage.pk) + chemin)
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return (reponse.data, [a.args[0].name for a in tache.call_args_list],
                [r['sql'] for r in requetes.captured_queries
                 if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))])

    def _routes_get(self):
        """``{url_name: adresse}`` de CHAQUE route GET du calepinage, lue du routeur : une route ajoutée demain y entre
        seule, et son paramètre inconnu fait échouer le balayage en le nommant (``KeyError``)."""
        from apps.calepinage import urls

        dossier = {'company': self.company, 'calepinage': self.calepinage}
        jour = timezone.localdate()
        photo = PhotoSite.objects.create(attachment=Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Calepinage),
            object_id=self.calepinage.pk, file_key='attachments/lot69/photo.jpg', filename='photo.jpg'),
            prise_le=jour, **dossier)
        rangs = {
            'pk': self.calepinage.pk, 'photo_id': photo.pk, 'zone_id': 'z1',
            'version_id': CalepinageVersion.objects.create(roof_layout=LAYOUT, **dossier).pk,
            'variante_id': CalepinageVariante.objects.create(nom='Variante', roof_layout=LAYOUT, **dossier).pk,
            'releve_id': ReleveTerrain.objects.create(releve_le=jour, **dossier).pk,
            'systeme_id': SystemeFixation.objects.create(
                company=self.company, code='lot69', libelle='Système', provenance='fiche').pk,
            'job_id': BackgroundJob.objects.create(company=self.company, user=self.user, kind='calepinage').pk}
        gabarit = GabaritDossierReglementaire.objects.create(
            company=self.company, pays='ma', code='lot69', intitule='Dossier').pk

        def a_plat(motifs):
            for motif in motifs:
                if isinstance(motif, URLResolver):
                    yield from a_plat(motif.url_patterns)
                else:
                    yield motif
        routes = {}
        for motif in a_plat(urls.urlpatterns):
            actions = getattr(motif.callback, 'actions', None)
            if 'get' not in actions if actions else not hasattr(getattr(motif.callback, 'cls', None), 'get'):
                continue
            noms = motif.pattern.regex.groupindex
            valeurs = dict(rangs, pk=gabarit) if 'gabarit' in motif.name else rangs
            routes[motif.name] = reverse(motif.name, kwargs={nom: valeurs[nom] for nom in noms})
        return routes

    #: Les paramètres sans lesquels la route refuse avant de lire le dossier.
    PARAMETRES = {'calepinage-contenance': {'lead': 'lead', 'origine': 'visite'},
                  'calepinage-du-lead': {'lead': 'lead'}, 'calepinage-apercu-document': {'code': 'plan_cablage'},
                  'calepinage-couverture-servie': {'kwc': '8'}, 'calepinage-soleil-legal': {'date': '2026-02-11'},
                  'calepinage-pente-terrain': {'surface': 'z1'}}
    #: Le téléchargement mis en page hors requête : son suivi (``BackgroundJob``) et sa tâche, qui n'écrivent rien
    #: sur le dossier (le lecteur reçoit le PDF d'un devis accepté).
    #: Servies par les bouchons (fichiers, PVGIS) : un refus ne prouverait rien sur leur lecture.
    SERVIES = {'calepinage-photo-fichier', 'calepinage-roof-image-fichier', 'calepinage-plan-importe-fichier',
               'calepinage-horizon'}
    PDF_PREPARES = {'calepinage-rapport-etude-pdf', 'calepinage-document-asbuilt-pdf'}

    def test_aucune_route_get_ne_lance_ni_n_ecrit_en_lecture_seule(self):
        """CHAQUE route GET du calepinage, dossier simulé et dessiné : le lecteur (libre, archivé, figé) et l'éditeur
        d'un dossier archivé ou figé ne mettent aucun calcul en file et n'écrivent rien."""
        simule = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)
        routes, lecteur = self._routes_get(), self._compte('balayage', [CAL_VOIR])
        self.assertGreater(len(routes), 80)
        self.assertLessEqual(self.SERVIES, set(routes))
        fond = Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Calepinage),
            object_id=self.calepinage.pk, file_key='attachments/lot69/plan.png', filename='plan.png', mime='image/png')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_image='attachments/lot69/toit.png',
            resultat=dict(simule.resultat, **{CLE_ENTREE: self.entree_initiale}),
            roof_layout=dict(simule.roof_layout, underlay={'kind': 'plan', 'attachmentId': fond.pk}))
        # Le magasin de fichiers et PVGIS sont absents : bouchonnés à la frontière, la route répond 200 et vite.
        for bouchon in (mock.patch('apps.records.storage.fetch_attachment', return_value=(PNG_1PX, None)),
                        mock.patch.object(ClientHorizon, '_appeler',
                                          return_value=({'outputs': {'horizon_profile': [{'A': 0, 'H_hor': 5}]}},
                                                        False))):
            bouchon.start()
            self.addCleanup(bouchon.stop)
        ranger = functools.partial(ConceptionLead.ranger, lead=Lead.objects.get(pk=self.calepinage.lead_id))
        fautives = {}
        for dossier, api, poser in (
                ('lecteur, libre, lead sans conception', lecteur, self._liberer),
                ('lecteur, archivé', lecteur, self._archiver),
                ('éditeur, archivé', self.api, lambda: None),
                ('lecteur, figé, conception périmée', lecteur,
                 lambda: (self._liberer(), self._figer(), ranger(**_champs_version()))),
                ('éditeur, figé', self.api, lambda: None)):
            poser()
            avant = self._ligne()
            for nom, chemin in routes.items():
                parametres = {cle: self.calepinage.lead_id if valeur == 'lead' else valeur
                              for cle, valeur in self.PARAMETRES.get(nom, {}).items()}
                cache.clear()
                with mock.patch('celery.app.task.Task.apply_async', autospec=True) as tache, \
                        mock.patch('weasyprint.HTML') as page, CaptureQueriesContext(connection) as requetes:
                    page.return_value.write_pdf.return_value = b'%PDF-1.4'
                    reponse = api.get(chemin, parametres)
                lances = [a.args[0].name for a in tache.call_args_list]
                lances += [r['sql'][:60] for r in requetes.captured_queries
                           if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
                if nom in self.PDF_PREPARES:
                    lances = [x for x in lances if x != 'calepinage.preparer_rapport' and 'core_backgroundjob' not in x]
                if nom in self.SERVIES and reponse.status_code != 200:
                    lances.append('erreur %s' % reponse.status_code)
                if reponse.status_code >= 500 and (nom, connection.vendor) != ('calepinage-list', 'sqlite'):
                    lances.append('erreur %s' % reponse.status_code)  # une route tombée ne prouve rien
                if self._ligne() != avant:
                    lances.append('dossier modifié')
                if lances:
                    fautives.setdefault(nom, {})[dossier] = lances
        self.assertEqual(fautives, {})

    def test_aucune_route_get_publique_ne_lance_ni_n_ecrit(self):
        """La page publique (clé en lecture seule) est un LECTEUR, dossier libre compris : chaque route GET du
        calepinage de l'API publique, lue de son routeur, ne met aucune tâche en file et n'écrit rien."""
        from apps.publicapi import public_urls

        simule = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_layout=simule.roof_layout, resultat=dict(simule.resultat, **{CLE_ENTREE: self.entree_initiale}))
        _cle, brute = django_apps.get_model('publicapi', 'ApiKey').issue(
            company=self.company, label='balayage', scopes=['read:calepinages'])
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Api-Key {brute}')
        routes = {
            motif.name: '/api/public/v1' + reverse(
                motif.name, urlconf=public_urls.__name__,
                kwargs={nom: self.calepinage.pk for nom in motif.pattern.regex.groupindex if nom != 'format'})
            for motif in public_urls.router.urls if motif.name.startswith('public-calepinage')}
        self.assertIn('public-calepinage-resultat', routes)
        for nom, chemin in routes.items():
            with self.subTest(route=nom):
                cache.clear()
                avant = self._ligne()
                with mock.patch('celery.app.task.Task.apply_async', autospec=True) as tache, \
                        CaptureQueriesContext(connection) as requetes:
                    reponse = api.get(chemin)
                self.assertEqual(reponse.status_code, 200, reponse.content[:300])
                self.assertEqual([a.args[0].name for a in tache.call_args_list], [])
                # La clé et le compteur d'appels notent leur propre usage : ce n'est pas le dossier.
                self.assertEqual([r['sql'][:60] for r in requetes.captured_queries
                                  if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))
                                  and not re.match(r'(UPDATE|INSERT INTO) "(publicapi_|core_apiusagerecord)',
                                                   r['sql'])], [])
                self.assertEqual(self._ligne(), avant)

    LECTURES = ('resultat/', 'entree-electrique/', 'pret-a-envoyer/')

    def _aucune_lecture_ne_lance_rien(self, lecteur, cas):
        """``cas`` : les états du dossier à parcourir, chacun posé par une fonction (``None`` : tel quel)."""
        for nom, poser in cas:
            if poser:
                poser()
            for api in (self.api, lecteur) if poser else (lecteur,):
                for chemin in self.LECTURES:
                    with self.subTest(dossier=nom, lecteur=api is lecteur, chemin=chemin):
                        avant = self._ligne()
                        _lu, taches, ecritures = self._lire_en_espionnant(api, chemin)
                        self.assertEqual((taches, ecritures), ([], []))
                        self.assertEqual(self._ligne(), avant)

    def _liberer(self):
        Calepinage.objects.filter(pk=self.calepinage.pk).update(archive_le=None, devis=None)

    def test_les_trois_lectures_ne_lancent_ni_n_ecrivent_rien_en_lecture_seule(self):
        """Lecteur, dossier archivé, dossier figé par un devis accepté : une lecture ne met aucun calcul en
        file et n'écrit rien — lead sans conception rangée, puis version rangée périmée et sans verdicts."""
        lecteur = self._compte('trois_lectures', [CAL_VOIR])
        cas = (('libre', None), ('archivé', self._archiver), ('figé', lambda: (self._liberer(), self._figer())))
        self._aucune_lecture_ne_lance_rien(lecteur, cas)
        self._liberer()
        Devis.objects.filter(reference='DEV-LOT69-GEL').delete()
        ConceptionLead.ranger(lead=Lead.objects.get(pk=self.calepinage.lead_id), **_champs_version())
        self._aucune_lecture_ne_lance_rien(lecteur, cas)

    def test_dossier_libre_l_editeur_garde_la_relance_et_le_lecteur_lit_la_meme_chose(self):
        lecteur = self._compte('meme_lecture', [CAL_VOIR])
        ConceptionLead.ranger(lead=Lead.objects.get(pk=self.calepinage.lead_id), **_champs_version())
        for chemin in self.LECTURES:
            with self.subTest(chemin=chemin):
                servi, taches, _ecritures = self._lire_en_espionnant(self.api, chemin)
                self.assertEqual(taches, ['ventes.relancer_conception'])
                # La relance de l'éditeur est en file : le lecteur la voit, sans en lancer une autre.
                self.assertEqual(self._lire_en_espionnant(lecteur, chemin, vider=False), (servi, [], []))

    def test_pret_a_envoyer_range_son_verdict_pour_l_editeur_seul(self):
        lecteur = self._compte('verdict_lecteur', [CAL_VOIR])
        servi, _taches, ecritures = self._lire_en_espionnant(lecteur, 'pret-a-envoyer/')
        self.assertEqual((ecritures, self._ligne()['dernier_verdict']), ([], None))
        self.assertIn('controles', servi)
        _servi, _taches, ecritures = self._lire_en_espionnant(self.api, 'pret-a-envoyer/')
        self.assertEqual(len(ecritures), 1, ecritures)
        self.assertEqual(self._ligne()['dernier_verdict']['a_regler'], servi['nombre_a_regler'])

    def test_resultat_range_le_verdict_de_la_simulation_pour_l_editeur_seul(self):
        """ACAL2173 — le verdict « périmée » que la liste lit : rangé par l'éditeur qui ouvre, jamais par un lecteur."""
        simule = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat=dict(simule.resultat, **{CLE_ENTREE: self.entree_initiale}))
        lecteur = self._compte('jugement_lecteur', [CAL_VOIR])
        servi, _taches, ecritures = self._lire_en_espionnant(lecteur, 'resultat/')
        self.assertEqual((ecritures, self._ligne()['jugement_simulation']), ([], None))
        self._lire_en_espionnant(self.api, 'resultat/')
        self.assertEqual(self._ligne()['jugement_simulation']['nature'], servi['production_nature'])

    def test_voie_pvgis_du_lecteur_un_seul_appel_au_point_enregistre_rien_en_base(self):
        """Aucune température saisie : l'année type du POINT du dossier est demandée à PVGIS (client bouchonné, aucun
        réseau), la même pour le lecteur que pour l'éditeur ; ni écriture, ni tâche, et le second lecteur ne rappelle
        pas PVGIS (cache partagé par point)."""
        sans = {cle: valeur for cle, valeur in self.entree_initiale.items() if not cle.startswith('temperature_')}
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={CLE_ENTREE: sans})
        lecteur, avant = self._compte('pvgis_lecteur', [CAL_VOIR]), self._ligne()
        cache.clear()
        with mock.patch('apps.calepinage.services.temperatures_tmy.ClientPvgis') as client, \
                mock.patch('celery.app.task.Task.apply_async', autospec=True) as tache, \
                CaptureQueriesContext(connection) as requetes:
            client.return_value.tmy.return_value = {
                'temperature_min_c': 2.5, 'temperature_max_c': 41.0, 'base': 'PVGIS-SARAH3',
                'fenetre_annees': [2005, 2023]}
            url = url_detail(self.calepinage.pk) + 'evaluer-electrique/'
            reponse = lecteur.post(url, {}, format='json')
            self._archiver()
            relue = lecteur.post(url, {}, format='json')
        self.assertEqual((reponse.status_code, relue.status_code), (200, 200), reponse.content[:300])
        self.assertEqual([(a.kwargs['lat'], a.kwargs['lon']) for a in client.return_value.tmy.call_args_list],
                         [(LAYOUT['pin']['lat'], LAYOUT['pin']['lng'])])
        self.assertIn('PVGIS-SARAH3', json.dumps(reponse.data, default=str))
        self.assertEqual(tache.call_args_list, [])
        ecrites = [r['sql'] for r in requetes.captured_queries
                   if r['sql'].lstrip().upper().startswith(('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(len(ecrites), 1, ecrites)  # la seule est ``_archiver`` du test
        self.assertEqual(dict(self._ligne(), archive_le=None), avant)
