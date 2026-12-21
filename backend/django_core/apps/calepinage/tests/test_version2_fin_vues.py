"""Lot 69 (version2-fin, tâche 3) — ``sync-devis`` et ``generer-devis`` : une attente de verrou ou un interblocage
qui remonte jusqu'à la vue devient un 409 ``calepinage_occupe`` en clair (« réessayez »), jamais un 500. Toute autre
erreur de base n'est pas avalée : elle remonte telle quelle."""
from __future__ import annotations

from unittest import mock

from django.db import OperationalError

from apps.calepinage.models import Calepinage

from .test_api_liste import BaseApiCalepinage, url_detail
from .test_version2_fin import erreur_de_base

VUE = 'apps.calepinage.views.calepinages.'


class VuesCalepinageOccupeTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='V2-FIN vues')
        self.urls = {'generer_devis': f'{url_detail(self.calepinage.pk)}generer-devis/',
                     'resynchroniser_devis': f'{url_detail(self.calepinage.pk)}sync-devis/'}

    def test_verrou_ou_interblocage_409_en_clair(self):
        for service, url in self.urls.items():
            for code in ('55P03', '40P01', '57014'):
                with self.subTest(service=service, code=code), \
                        mock.patch(VUE + service, side_effect=erreur_de_base(code)):
                    reponse = self.api.post(url, {}, format='json')
                    self.assertEqual(reponse.status_code, 409, reponse.data)
                    self.assertEqual(reponse.data['code'], 'calepinage_occupe')
                    self.assertIn('Réessayez dans un instant', reponse.data['detail'])

    def test_autre_erreur_de_base_jamais_avalee(self):
        for service, url in self.urls.items():
            with self.subTest(service=service), mock.patch(VUE + service, side_effect=erreur_de_base('08006')):
                with self.assertRaises(OperationalError):
                    self.api.post(url, {}, format='json')
