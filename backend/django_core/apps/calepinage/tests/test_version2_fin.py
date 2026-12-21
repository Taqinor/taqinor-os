"""Lot 69 (version2-fin) — « Générer le devis » quand le calepinage est occupé.

La pile de revue a rendu un 500 sur ``generer-devis`` (request 618feb…) : l'instruction attendait le verrou
du calepinage, tenu par une simulation, jusqu'au délai de 30 s. Désormais :

* l'attente du verrou est BORNÉE ; au-delà, 409 ``calepinage_occupe`` en clair, et rien n'est écrit ;
* une autre erreur de base n'est jamais déguisée en « occupé » : elle remonte ;
* la génération est UNE transaction : un échec après la création du devis défait tout (aucun devis à
  moitié créé : ni devis sans lien, ni lien sans trace) ;
* sur PostgreSQL, un vrai verrou tenu par une autre connexion donne le 409 (et non un 500).
"""
from __future__ import annotations

import copy
import threading
import unittest
from decimal import Decimal
from unittest import mock

from django.db import OperationalError, connection, transaction
from django.test import TransactionTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.layout import enregistrer_layout
from apps.crm.models import Lead
from apps.ventes.models import Devis

from .test_acal_generer_devis_portes import TOIT, url_generer
from .test_api_liste import BaseApiCalepinage

SIMULATION_A_JOUR = {'etat': 'a_jour', 'job_id': None, 'manquants': []}


class _ErreurDuPilote(Exception):
    """Ce que psycopg2 attache en ``__cause__`` d'une ``OperationalError`` de Django."""

    def __init__(self, pgcode):
        super().__init__(pgcode)
        self.pgcode = pgcode


def erreur_de_base(pgcode):
    """Une ``OperationalError`` telle que Django la lève : l'erreur du pilote (et son code) en ``__cause__``."""
    erreur = OperationalError('canceling statement due to lock timeout')
    erreur.__cause__ = _ErreurDuPilote(pgcode)
    return erreur


class GenererCalepinageOccupeTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        garde = mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                           return_value=SIMULATION_A_JOUR)
        garde.start()
        self.addCleanup(garde.stop)
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_cible_lead import ranger_conception

        seed_catalogue(self.company)
        Lead.objects.filter(pk=self.lead.pk).update(taille_souhaitee_kwc=Decimal('5'))
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def _nombre_de_devis(self):
        return Devis.objects.filter(company=self.company).count()

    def test_calepinage_occupe_409_en_clair_rien_ecrit(self):
        """Verrou non obtenu dans l'attente bornée ⇒ 409 ``calepinage_occupe`` qui dit quoi faire ; aucun devis,
        aucun lien. Libéré, le même geste crée le devis. Mutant « verrou sans borne ni refus » ⇒ rouge."""
        avant = self._nombre_de_devis()
        with mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                        side_effect=erreur_de_base('55P03')):
            occupe = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(occupe.status_code, 409, occupe.data)
        self.assertEqual(occupe.data['code'], 'calepinage_occupe')
        self.assertIn('Une simulation est en cours', occupe.data['detail'])
        self.assertIn('Réessayez dans un instant', occupe.data['detail'])
        self.assertEqual(self._nombre_de_devis(), avant)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)

        libre = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
        self.assertEqual(libre.status_code, 201, libre.data)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, libre.data['devis'])

    def test_interblocage_et_delai_d_instruction_aussi_en_409(self):
        for code in ('40P01', '57014'):
            with self.subTest(code=code), mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                                                     side_effect=erreur_de_base(code)):
                reponse = self.api.post(url_generer(self.calepinage.pk), {}, format='json')
                self.assertEqual((reponse.status_code, reponse.data['code']), (409, 'calepinage_occupe'))

    def test_autre_erreur_de_base_remonte_telle_quelle(self):
        """Une erreur de base qui n'est PAS une attente de verrou n'est jamais déguisée en « occupé »."""
        from apps.calepinage.services.devis import DevisRefuse, generer_devis

        with mock.patch('apps.calepinage.services.devis._verrouiller_le_calepinage',
                        side_effect=erreur_de_base('08006')):
            with self.assertRaises(OperationalError) as leve:
                generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertNotIsInstance(leve.exception, DevisRefuse)

    def test_echec_apres_la_creation_ne_laisse_aucun_devis(self):
        """L'ordre des écritures : verrou, devis + lien, trace, dérogation consignée — dans UNE transaction. Un
        échec à la dernière étape défait le devis déjà créé et son lien. Mutant « génération hors transaction
        unique » ⇒ un devis orphelin reste ⇒ rouge."""
        from apps.calepinage.services.devis import generer_devis

        avant = self._nombre_de_devis()
        with mock.patch('apps.calepinage.services.devis._consigner_et_servir',
                        side_effect=erreur_de_base('40P01')):
            with self.assertRaises(OperationalError):
                generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertEqual(self._nombre_de_devis(), avant)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)


@unittest.skipUnless(connection.vendor == 'postgresql', 'verrou de ligne PostgreSQL')
class GenererVerrouReelTest(TransactionTestCase):
    """Deux connexions RÉELLES : une simulation tient la ligne du calepinage ; « Générer le devis » rend le 409
    au bout de l'attente bornée (ramenée ici à 300 ms), sans rien écrire — jamais le 500 du délai de 30 s."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue
        from authentication.models import Company

        from .test_acal_cible_lead import ranger_conception

        garde = mock.patch('apps.calepinage.services.simulation_auto.lancer_simulation_automatique',
                           return_value=SIMULATION_A_JOUR)
        garde.start()
        self.addCleanup(garde.stop)
        self.company = Company.objects.create(nom='V2 fin Co', slug='v2-fin-co')
        role = Role.objects.create(company=self.company, nom='Directeur', permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = get_user_model().objects.create_user(username='v2-fin', password='x', company=self.company,
                                                         role=role)
        self.lead = Lead.objects.create(company=self.company, nom='Toiture V2 fin', taille_souhaitee_kwc=Decimal('5'))
        ranger_conception(lead=self.lead, nb=9)
        seed_catalogue(self.company)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN')
        enregistrer_layout(self.calepinage, copy.deepcopy(TOIT), user=self.user)

    def test_verrou_tenu_par_une_simulation_409_sans_rien_ecrire(self):
        from apps.calepinage.services.devis import DevisRefuse, generer_devis

        tenu, relacher = threading.Event(), threading.Event()

        def simulation():
            try:
                with transaction.atomic():
                    list(Calepinage.objects.select_for_update().filter(pk=self.calepinage.pk).values_list('pk'))
                    tenu.set()
                    relacher.wait(30)
            finally:
                connection.close()

        fil = threading.Thread(target=simulation)
        fil.start()
        try:
            self.assertTrue(tenu.wait(30))
            with mock.patch('apps.calepinage.services.devis.ATTENTE_VERROU_GENERATION', '300ms'):
                with self.assertRaises(DevisRefuse) as refus:
                    generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        finally:
            relacher.set()
            fil.join(30)
        self.assertEqual((refus.exception.statut, refus.exception.donnees['code']), (409, 'calepinage_occupe'))
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)
        self.assertIsNone(Calepinage.objects.get(pk=self.calepinage.pk).devis_id)
        # Libéré : la même génération aboutit (le délai de verrou d'avant est rétabli pour la suite).
        devis, cree = generer_devis(Calepinage.objects.get(pk=self.calepinage.pk), user=self.user, journal={})
        self.assertTrue(cree)
        self.assertEqual(Calepinage.objects.get(pk=self.calepinage.pk).devis_id, devis.pk)
