"""Acte contractuel et client opposé au contact : le lien WhatsApp est rendu
et l'opposition est dite (sorti de ``test_contrats_api.py``, au mur des 2 000 lignes)."""
from django.test import TestCase

from apps.documents.tests import test_contrats_api as base


class ActeClientOpposeTests(TestCase):
    setUp = base.ApiContratsTests.setUp
    _lien_public = base.ApiContratsTests._lien_public

    def test_whatsapp_client_oppose_lien_prepare_et_opposition_dite(self):
        """D-ACTR-12 — client opposé au contact : l'acte (document
        contractuel) se remet quand même, le lien est préparé et tracé, et
        ``client_oppose`` le dit à l'écran. Opposition levée : ``false``."""
        from apps.crm.models import Lead
        acte = base.figer(self.v.acte(base.T.CONTRAT), base.T.EMIS)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', ne_plus_contacter=True)
        base.Installation.objects.filter(pk=self.v.chantier.pk).update(lead=lead)
        fil = self.v.chantier.activites
        for oppose in (True, False):
            with self.subTest(oppose=oppose):
                Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=oppose)
                r, _chemin = self._lien_public(acte)
                self.assertIs(r.data['client_oppose'], oppose)
                self.assertTrue(r.data['wa_url'].startswith('https://wa.me/'))
        self.assertEqual(
            fil.filter(body__contains='Lien WhatsApp préparé').count(), 2)
        self.assertFalse(fil.filter(body__contains='non envoyé').exists())
