"""Question V — deux envois du même lien coupé au même instant rendent la même adresse."""
from datetime import date
from threading import Barrier, Thread

from django.db import connection
from django.test import TransactionTestCase

from apps.crm.models import Client
from apps.installations.liens_envoyes import a_remettre, couper, liens_de_suivi
from apps.installations.models import Installation, Intervention
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company


class DeuxEnvoisTests(TransactionTestCase):
    def test_deux_envois_a_la_fois_une_seule_adresse(self):
        co = make_company('v-co', 'V')
        client = make_client(co, 'Alaoui')
        Client.objects.filter(pk=client.pk).update(telephone='+212600000801')
        pose = Intervention.objects.create(
            company=co, type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            installation=Installation.objects.create(company=co, client=client, reference='CHT-V-1'))
        clients = Client.objects.filter(company=co)
        for _ in range(5):
            pose.refresh_from_db()
            pose.ensure_lien_client_token()
            couper(co, clients, pose.pk, None)
            numero, adresses, depart = liens_de_suivi(co, clients)[0]['coupe']['id'], [], Barrier(2)

            def envoyer():
                try:
                    depart.wait(10)
                    adresses.append(a_remettre(co, clients, pose.pk, None, coupure=numero)['url'])
                finally:
                    connection.close()
            fils = [Thread(target=envoyer) for _ in range(2)]
            [f.start() for f in fils]
            [f.join(20) for f in fils]
            self.assertEqual((len(adresses), len(set(adresses))), (2, 1))
