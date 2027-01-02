"""ACT-1 — ce que les clients font par leurs liens se lit en un seul endroit."""
import json
import pathlib
from datetime import date, timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.installations.models import Installation, Intervention
from apps.notifications.models import Notification
from apps.portail.models import LienDossierClient
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.roles.models import Role
from apps.roles.permissions_registre import RESPONSABLE_PERMISSIONS
from apps.sav.signalement_client import repondre, signaler_panne
from apps.ventes.models import Devis
from authentication.models import CustomUser

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'activite_clients.json').read_text(encoding='utf-8'))['exemple']
PDF = 'apps.ventes.selectors_portail.pdf_facture_portail'


class ActiviteClientsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('act-co', 'ACT')
        self.alpha = make_client(self.company, 'Alpha')
        self.chef = self._compte('act-chef', role_legacy='admin')
        self.public = APIClient()
        self.facture = make_facture(self.company, self.alpha)
        self.page = self._dossier(self.alpha)

    def _compte(self, nom, **champs):
        return CustomUser.objects.create_user(username=nom, password='x', company=self.company, **champs)

    def _dossier(self, client):
        lien = LienDossierClient.objects.create(
            company=client.company, client=client, token=f'jeton-{client.pk}',
            expire_le=timezone.now() + timedelta(days=30))
        return f'/api/django/public/portail/dossier/{lien.token}/'

    def _activite(self, compte=None):
        api = APIClient()
        api.force_authenticate(compte or self.chef)
        r = api.get('/api/django/portail/activite-clients/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def _gestes(self, compte=None):
        return [(g['geste'], g['objet']) for g in self._activite(compte)]

    def test_lien_document_virement_et_reponse_au_devis(self):
        devis = Devis.objects.create(company=self.company, client=self.alpha,
                                     reference='DEV-ACT', statut='envoye')
        self.public.get(self.page)
        pdf = f'{self.page}factures/{self.facture.pk}/pdf/'
        with patch(PDF, side_effect=OSError('stockage coupé')):
            self.assertEqual(self.public.get(pdf).status_code, 503)
        with patch(PDF, return_value=(b'%PDF', 'f.pdf')):
            for _ in range(2):  # relu le même jour : une ligne
                self.assertEqual(self.public.get(pdf).status_code, 200)
        r = self.public.post(f'{self.page}factures/{self.facture.pk}/virement-effectue/',
                             {'date': date.today().isoformat(), 'montant': '100.00'})
        self.assertEqual(r.status_code, 201, r.content)
        r = self.public.post(f'{self.page}devis/{devis.pk}/reponse/',
                             {'type': 'modifier', 'texte': 'Plus petit'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        avant = Notification.objects.count()
        lignes = self._activite()
        self.assertEqual(set(lignes[0]), set(CONTRAT))
        facture = f'Facture {self.facture.reference}'
        self.assertEqual([(g['geste'], g['objet']) for g in lignes], [
            ('devis_a_modifier', 'Devis DEV-ACT'), ('virement_annonce', facture),
            ('document_ouvert', facture), ('lien_ouvert', 'Votre dossier')])
        self.assertEqual(lignes[1]['lien'], f'/ventes/factures?facture={self.facture.pk}')
        # Un journal : le lire n'alerte personne.
        self.assertEqual(Notification.objects.count(), avant)

    def test_panne_puis_reponse_et_rien_sans_droit_sav(self):
        chantier = Installation.objects.create(company=self.company, client=self.alpha, reference='CHT-ACT')
        Intervention.objects.create(company=self.company, installation=chantier,
                                    type_intervention=Intervention.Type.POSE, date_prevue=date.today())
        ticket = signaler_panne(chantier, 'Plus de courant')
        repondre(ticket, 'Toujours rien')
        objet = f'Ticket {ticket.reference}'
        self.assertEqual(self._gestes(), [('message_sav', objet), ('panne_signalee', objet)])
        role = Role.objects.create(company=self.company, nom='Responsable ventes act',
                                   permissions=[p for p in RESPONSABLE_PERMISSIONS if p != 'sav_voir'])
        vendeur = self._compte('act-vente', role=role)
        self.assertEqual(self._gestes(vendeur), [])

    def test_rien_d_une_autre_societe_ni_apres_90_jours(self):
        autre = make_company('act-autre', 'AUTRE')
        self.public.get(self._dossier(make_client(autre, 'Beta')))
        self.assertEqual(self._activite(), [])
        self.public.get(self.page)
        LienDossierClient.objects.update(derniere_ouverture=timezone.now() - timedelta(days=91))
        self.assertEqual(self._activite(), [])

    def test_nombre_de_requetes_constant(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def compter():
            with CaptureQueriesContext(connection, ) as lues:
                self._activite()
            return len(lues)
        self.public.get(self.page)
        un = compter()
        for nom in ('C1', 'C2', 'C3'):
            self.public.get(self._dossier(make_client(self.company, nom)))
        self.assertEqual(compter(), un)
