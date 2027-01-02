"""PT-28 (D-PP-24) — « À faire de votre côté » sur « Votre dossier »."""
import json
import pathlib
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase

from apps.crm.models import Lead
from apps.facturation.models import Facture
from apps.portail import avis_virement, lien_dossier
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.ventes.models import Devis, ShareLink

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'dossier_client.json').read_text(encoding='utf-8'))
VISITE = 'apps.ventes.public.payload_visite.signature_ouverte'
ETAT_VISITE = 'apps.crm.cadence_selectors.etat_visite_client'


class AFaireTests(TestCase):
    def setUp(self):
        self.company = make_company('pt28-co', 'PT28')
        self.client_ = make_client(self.company, 'Alpha')

    def _a_faire(self):
        with patch(VISITE, return_value=True):
            return lien_dossier.dossier(lien_dossier.ouvrir(self.company, self.client_, None))['a_faire']

    def _devis(self, reference, statut):
        return Devis.objects.create(company=self.company, client=self.client_,
                                    reference=reference, statut=statut)

    def test_devis_a_signer_et_facture_due_puis_plus_rien(self):
        self._devis('DEV-PT28-0', 'brouillon')
        devis = self._devis('DEV-PT28-1', 'envoye')
        facture = make_facture(self.company, self.client_)
        attendus = CONTRAT['exemple']['a_faire']
        taches = self._a_faire()
        self.assertEqual([(t['type'], t['id'], set(t)) for t in taches],
                         [('signer_devis', devis.pk, set(attendus[0])),
                          ('regler_facture', facture.pk, set(attendus[1]))])
        # Aucun lien de proposition n'est créé par la lecture du dossier.
        self.assertIsNone(taches[0]['url'])
        self.assertFalse(ShareLink.objects.exists())
        lien = ShareLink.for_devis(devis)
        self.assertTrue(self._a_faire()[0]['url'].endswith(f'/proposition/{lien.token}'))
        # « Visite d'abord » : rien à signer tant que la signature est fermée.
        with patch(VISITE, return_value=False):
            sans = lien_dossier.dossier(lien_dossier.lien_ouvert(self.company, self.client_.pk))
        # PAR-1 — « visite d'abord » : c'est la visite qui attend le client, sur la page du devis.
        self.assertEqual([t['type'] for t in sans['a_faire']], ['demander_visite', 'regler_facture'])
        self.assertEqual(set(sans['a_faire'][0]), set(CONTRAT['exemple_visite']['tache']))
        self.assertTrue(sans['a_faire'][0]['url'].endswith(f'/proposition/{lien.token}#signer'))
        # Le virement annoncé n'attend plus que le bureau ; le devis signé non plus.
        avis_virement.annoncer(facture, date.today(), Decimal('1200.00'), None)
        Devis.objects.filter(pk=devis.pk).update(statut='accepte')
        self.assertEqual(self._a_faire(), [])
        self.assertEqual(Facture.objects.get(pk=facture.pk).statut, 'emise')

    def test_par1_la_visite_dite_sur_le_devis_et_demandee_une_seule_fois(self):
        devis = self._devis('DEV-PAR1-1', 'envoye')
        devis.lead = Lead.objects.create(company=self.company, nom='Alpha', client=self.client_)
        devis.save(update_fields=['lead'])
        ShareLink.for_devis(devis)
        demain, hier = (date.today() + timedelta(days=j) for j in (1, -1))

        def lu(etat, jour=None, heure=None):
            with patch(VISITE, return_value=False), patch(ETAT_VISITE, return_value={
                    'etat': etat, 'date_prevue': jour, 'heure_debut': heure}):
                corps = lien_dossier.dossier(lien_dossier.ouvrir(self.company, self.client_, None))
            return corps['devis'][0]['visite'], [t['type'] for t in corps['a_faire']]
        self.assertEqual(lu('a_demander')[1], ['demander_visite'])
        self.assertEqual(lu('demandee'), ({'etat': 'demandee', 'date_prevue': None, 'heure_debut': None}, []))
        self.assertEqual(lu('planifiee', demain.isoformat(), '09:30:00'),
                         ({'etat': 'planifiee', 'date_prevue': demain.isoformat(), 'heure_debut': '09:30'}, []))
        # Un jour passé sans rien d'autre : la page n'affirme pas que la visite a eu lieu.
        self.assertEqual(lu('planifiee', hier.isoformat()), (None, []))
        Devis.objects.filter(pk=devis.pk).update(date_validite=hier)
        self.assertEqual(lu('a_demander'), (None, []))
