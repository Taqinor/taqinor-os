"""Acte contractuel et client opposé au contact : le lien WhatsApp n'est pas
rendu (sorti de ``test_contrats_api.py``, au mur des 2 000 lignes)."""
from django.test import TestCase

from apps.documents.tests import test_contrats_api as base


class ActeClientOpposeTests(TestCase):
    setUp = base.ApiContratsTests.setUp
    _lien_public = base.ApiContratsTests._lien_public

    def test_whatsapp_client_oppose_aucun_lien(self):
        """Client opposé au contact : 409 du contrat, aucun lien, une ligne à
        l'historique ; l'acte qu'il ouvre par son lien déjà reçu reste
        lisible. Opposition levée : le lien est rendu."""
        from apps.crm.models import Lead
        acte = base.figer(self.v.acte(base.T.CONTRAT), base.T.EMIS)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', ne_plus_contacter=True)
        base.Installation.objects.filter(pk=self.v.chantier.pk).update(lead=lead)
        r = self.api.post(base.ACTE.format(acte.pk) + 'whatsapp/')
        self.assertEqual((r.status_code, r.data['code']), (409, base.T.CODE_CLIENT_OPPOSE))
        self.assertEqual(dict(r.data), base.charger_echantillon(
            'acte_contractuel.json')['exemple_409_client_oppose'])
        fil = self.v.chantier.activites
        self.assertEqual(fil.filter(
            body__contains='non envoyé : client opposé au contact').count(), 1)
        self.assertFalse(fil.filter(body__contains='Lien WhatsApp').exists())
        self.assertIsNotNone(base.selectors_acte_public(acte.pk))
        Lead.objects.filter(pk=lead.pk).update(ne_plus_contacter=False)
        r, _chemin = self._lien_public(acte)
        self.assertTrue(r.data['wa_url'].startswith('https://wa.me/'), r.data['wa_url'])
        self.assertEqual(fil.filter(
            body__contains='non envoyé : client opposé au contact').count(), 1)
