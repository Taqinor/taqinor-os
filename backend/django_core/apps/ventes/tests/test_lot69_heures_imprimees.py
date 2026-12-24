"""Lot 69 (D-ACAL-120) — les heures et jours imprimés par ``apps.ventes``.

Sans base : un instant près de minuit UTC donne le JOUR du Maroc
(``core.dates``), quel que soit le fuseau du processus.
"""
import datetime as dt
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

UTC = dt.timezone.utc
# Avant le 20/09/2026 : Maroc à UTC+1, donc déjà le 19 à Casablanca.
ETE = dt.datetime(2026, 9, 18, 23, 30, tzinfo=UTC)
# Après : Maroc à UTC+0.
HIVER = dt.datetime(2026, 12, 24, 23, 30, tzinfo=UTC)
CAS = ((ETE, dt.date(2026, 9, 19)), (HIVER, dt.date(2026, 12, 24)))


class CartoucheSchemaTests(SimpleTestCase):
    def test_date_du_cartouche(self):
        from apps.ventes import electrical_service as es
        for instant, jour in CAS:
            devis = SimpleNamespace(
                pk=1, date_creation=instant, reference='DEV-DEMO', client=None)
            with mock.patch.object(es, '_artefact_rejouable', return_value={}), \
                    mock.patch.object(es, 'fiches_manquantes_du_devis',
                                      return_value=[]), \
                    mock.patch.object(es, 'objets_moteur_depuis_contrat',
                                      return_value=(None, None)), \
                    mock.patch('apps.ventes.domain.regles_calcul.'
                               'schema_textes_entiers_ouvert',
                               return_value=True), \
                    mock.patch('core.electrique.schema.rendre_schema') as rendre:
                es.rendre_schema_du_devis(devis)
            self.assertEqual(rendre.call_args.kwargs['cartouche']['date'],
                             jour.strftime('%d/%m/%Y'))


class SignatureEntrepriseTests(SimpleTestCase):
    def test_date_de_signature(self):
        from apps.ventes.domain import cycle_vie
        for instant, jour in CAS:
            sig = SimpleNamespace(
                raison_sociale='Société Démo', signataire_nom='A',
                signataire_qualite='Gérant', ice_declare='', signed_at=instant)
            with mock.patch.object(cycle_vie, 'exige_identite_entreprise',
                                   return_value=True):
                bloc = cycle_vie.signature_entreprise(
                    SimpleNamespace(signature=sig))
            self.assertEqual(bloc['date'], jour.isoformat())


class JourDuDevisALEcranTests(SimpleTestCase):
    def test_devis_cherches_cree_et_envoye(self):
        from apps.ventes import selectors_assistant as sa
        for instant, jour in CAS:
            devis = SimpleNamespace(
                pk=1, reference='DEV-DEMO', statut='envoye', client_id=None,
                lead_id=None, total_ttc=None, date_creation=instant,
                date_envoi=instant, date_acceptation=None)
            with mock.patch.object(sa, 'lien_devis', return_value=''):
                ligne = sa._ligne_devis(devis)
            self.assertEqual(ligne['cree_le'], jour.isoformat())
            self.assertEqual(ligne['envoye_le'], jour.isoformat())

    def test_devis_du_lead(self):
        from apps.ventes import selectors
        for instant, jour in CAS:
            devis = SimpleNamespace(
                id=1, reference='DEV-DEMO', statut='envoye', total_ttc=0,
                date_creation=instant)
            with mock.patch('apps.ventes.models.Devis.objects'), \
                    mock.patch.object(selectors, 'devis_avec_totaux',
                                      return_value=[devis]), \
                    mock.patch('apps.ventes.utils.options.option_lines',
                               return_value=[]):
                dossiers = selectors.devis_lecture_seule_pour_lead(
                    SimpleNamespace(company=None))
            self.assertEqual(dossiers[0]['date'], jour.isoformat())

    def test_devis_utilisant_un_produit(self):
        from apps.ventes import selectors_stock as ss
        user = SimpleNamespace(is_authenticated=True)
        for instant, jour in CAS:
            devis = SimpleNamespace(
                id=1, reference='DEV-DEMO', statut='envoye', client=None,
                total_ttc=0, date_creation=instant)
            qs = mock.MagicMock()
            for nom in ('filter', 'exclude', 'select_related',
                        'prefetch_related', 'distinct', 'order_by'):
                getattr(qs, nom).return_value = qs
            qs.__getitem__.return_value = [devis]
            with mock.patch('core.mixins.company_qs', return_value=qs), \
                    mock.patch('apps.ventes.models.Devis.objects'), \
                    mock.patch('apps.roles.permissions.is_portal_user',
                               return_value=False), \
                    mock.patch('core.scoping.scope_queryset',
                               return_value=qs), \
                    mock.patch('core.entite_scoping.scope_entite_queryset',
                               return_value=qs):
                lignes = ss.devis_utilisant_produit(user, 5)
            self.assertEqual(lignes[0]['date'], jour.isoformat())


class CommandeAuDomicileTests(SimpleTestCase):
    def test_depart_du_delai_legal(self):
        from apps.ventes.models import BonCommande
        for instant, jour in CAS:
            bon = BonCommande(signe_au_domicile=True, date_creation=instant)
            self.assertEqual(bon.date_commande_domicile, jour)
