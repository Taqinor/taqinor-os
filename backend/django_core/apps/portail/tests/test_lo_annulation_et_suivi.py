"""Questions L et O (fondateur, 02/01/2027) — un chantier annulé n'efface pas une facture ;
le devis signé ouvre la page de suivi de l'ERP."""
from datetime import date
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.installations.liens_envoyes import couper
from apps.installations.models import Installation, Intervention
from apps.installations.suivi_client import page_de_suivi_du_devis
from apps.portail import lien_dossier
from apps.ventes.models import Avoir, Devis
from authentication.models import CustomUser

from .test_aud137_facture_annulee_idempotent import (
    make_client, make_company, make_facture, make_portal_user,
)

D = '/api/django/'


class AnnulationEtSuiviTests(TestCase):
    def setUp(self):
        self.co = make_company('lo-co', 'LO')
        self.nadia = make_client(self.co, 'Alaoui')
        self.devis = Devis.objects.create(
            company=self.co, client=self.nadia, reference='DEV-LO-1', statut=Devis.Statut.ACCEPTE)
        self.chantier = Installation.objects.create(
            company=self.co, client=self.nadia, devis=self.devis, reference='CHT-LO-1')
        self.pose = Intervention.objects.create(
            company=self.co, installation=self.chantier,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today())
        self.patron = CustomUser.objects.create_user(
            username='lo-patron', password='x', company=self.co, is_superuser=True, role_legacy='admin')

    def test_l_chantier_annule_la_facture_reste_due_jusqu_a_l_avoir(self):
        facture = make_facture(self.co, self.nadia)
        type(facture).objects.filter(pk=facture.pk).update(devis=self.devis)
        lien = lien_dossier.ouvrir(self.co, self.nadia, self.patron)
        bureau, espace, public = APIClient(), APIClient(), APIClient()
        bureau.force_authenticate(self.patron)
        espace.force_authenticate(make_portal_user(self.co, 'lo-nadia', self.nadia.pk))

        def lu():
            page = public.get(f'{D}public/portail/dossier/{lien.token}/').json()
            ligne, = page['factures']
            liste = espace.get(D + 'portail/mes-factures/').json()
            vue, = liste if isinstance(liste, list) else liste['results']
            return (ligne['payable'], ligne['montant_du'], [x['type'] for x in page['a_faire']], vue['montant_du'])

        avant = lu()
        self.assertEqual(avant, (True, '20400.00', ['regler_facture'], '20400.00'))
        r = bureau.post(f'{D}installations/chantiers/{self.chantier.pk}/annuler/',
                        {'motif': 'Le client renonce'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(lu(), avant)
        Avoir.objects.create(
            company=self.co, client=self.nadia, facture=facture, reference='AV-LO-1',
            montant_ht=facture.montant_ht, montant_tva=facture.montant_tva, montant_ttc=facture.montant_ttc)
        payable, du, a_faire, _ = lu()
        self.assertEqual((payable, Decimal(du), a_faire), (False, 0, []))

    def test_o_le_devis_signe_mene_a_la_page_de_suivi_servie_et_a_elle_seule(self):
        def page():
            return page_de_suivi_du_devis(self.co, self.devis.pk)
        self.assertIsNone(page())  # aucun lien en service : rien n'est créé
        self.pose.refresh_from_db()
        self.assertIsNone(self.pose.lien_client_token)
        jeton = self.pose.ensure_lien_client_token()
        self.assertEqual(page(), f'/intervention/{jeton}')
        self.assertEqual(APIClient().get(f'{D}public/installations/intervention/{jeton}/').status_code, 200)
        self.assertIsNone(page_de_suivi_du_devis(make_company('lo-b', 'LOB'), self.devis.pk))
        couper(self.co, type(self.nadia).objects.all(), self.pose.pk, self.patron)
        self.assertIsNone(page())
        self.pose.refresh_from_db()
        self.pose.ensure_lien_client_token()
        Installation.objects.filter(pk=self.chantier.pk).update(annule=True)
        self.assertIsNone(page())
