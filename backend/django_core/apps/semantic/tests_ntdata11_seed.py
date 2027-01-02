"""NTDATA11 — `seed_metriques` : les métriques cœur, semées par société.

Couvre :
  * les clés cœur sont créées, par société ;
  * IDEMPOTENCE : deux exécutions = mêmes métriques, valeurs INCHANGÉES ;
  * ADDITIVITÉ : une métrique éditée par le fondateur n'est jamais réécrite ;
  * les adaptateurs compta/crm sont bien enregistrés (registre `semantic`) ;
  * une métrique d'adaptateur refuse un regroupement (un scalaire n'a pas de
    dimensions) et dit pourquoi, en français.
"""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from apps.semantic import adapters, services
from apps.semantic.management.commands.seed_metriques import METRIQUES_COEUR
from apps.semantic.models import MetricDefinition
from authentication.models import Company

# SOLMVP (2026-09-21) — ``compta`` (fournisseur des adaptateurs ``dso`` et
# ``marge_brute``) est une app PARQUÉE (Groupe SOLMVP, MVP solaire) : son
# ``ready()`` n'enregistre plus rien, donc ``compta.dso``/``compta.marge_
# brute`` ont disparu du registre ``apps.semantic.adapters`` (vérifié en
# shell Django). Les 8 métriques cœur (dont ``dso``) restent SEMÉES telles
# quelles (``test_huit_metriques_coeur``, inchangé) — seule leur RÉSOLUTION
# dégrade proprement, exactement comme ``AdaptateurInconnu`` le prévoyait
# déjà pour un module désactivé.

CLES_ATTENDUES = {
    'ca_ht', 'ca_ttc', 'panier_moyen', 'taux_conversion', 'mrr',
    'valeur_pipeline_ponderee',
    'ca_signe_ht', 'encaisse_ht',  # RPT1 — les trois « CA » : signé, facturé, encaissé
}  # RPT2 — ni `marge_brute` ni `dso` : aucun adaptateur ne les résout


class SeedMetriquesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='NTDATA11 SA',
                                             slug='ntdata11-sa')

    def _seed(self):
        sortie = StringIO()
        call_command('seed_metriques', company=self.company.id, stdout=sortie)
        return sortie.getvalue()

    def test_metriques_coeur(self):
        self.assertEqual({s['cle'] for s in METRIQUES_COEUR}, CLES_ATTENDUES)
        self._seed()
        cles = set(MetricDefinition.objects
                   .filter(company=self.company)
                   .values_list('cle', flat=True))
        self.assertEqual(cles, CLES_ATTENDUES)

    def test_idempotent_deux_executions(self):
        self._seed()
        avant = {
            m.cle: (m.libelle, m.dataset, m.mesure, m.filtres, m.unite,
                    m.format, m.updated_at)
            for m in MetricDefinition.objects.filter(company=self.company)
        }
        self._seed()
        apres = {
            m.cle: (m.libelle, m.dataset, m.mesure, m.filtres, m.unite,
                    m.format, m.updated_at)
            for m in MetricDefinition.objects.filter(company=self.company)
        }
        self.assertEqual(len(apres), len(CLES_ATTENDUES))
        self.assertEqual(avant, apres)

    def test_metrique_editee_par_le_fondateur_intacte(self):
        self._seed()
        metrique = MetricDefinition.objects.get(company=self.company,
                                                cle='ca_ht')
        metrique.libelle = 'CA HT (définition maison)'
        metrique.mesure = {'field': 'montant_ttc', 'agg': 'sum'}
        metrique.save()
        self._seed()
        metrique.refresh_from_db()
        self.assertEqual(metrique.libelle, 'CA HT (définition maison)')
        self.assertEqual(metrique.mesure, {'field': 'montant_ttc',
                                           'agg': 'sum'})

    def test_ca_sans_brouillon(self):
        # AANA61 : les trois métriques CA sont semées sans brouillon.
        self._seed()
        for cle in ('ca_ht', 'ca_ttc', 'panier_moyen'):
            m = MetricDefinition.objects.get(company=self.company, cle=cle)
            self.assertEqual(m.filtres,
                             {'statut__in': ['emise', 'payee', 'en_retard']})

    def test_migration_realigne_les_defauts_seuls(self):
        import importlib
        from django.apps import apps as parc
        mig = importlib.import_module(
            'apps.semantic.migrations.0004_aana_ca_sans_brouillon')
        autre = Company.objects.create(nom='AANA61 B', slug='aana61-b')
        self._seed()
        call_command('seed_metriques', company=autre.id, stdout=StringIO())
        MetricDefinition.objects.filter(cle__in=mig.CLES).update(
            filtres=mig.ANCIEN)
        retouche = MetricDefinition.objects.get(company=autre, cle='ca_ht')
        retouche.filtres = {'statut__in': ['payee']}
        retouche.save()
        nb_retouche = retouche.versions.count()
        mig.realigner(parc, None)
        ca = MetricDefinition.objects.get(company=self.company, cle='ca_ht')
        self.assertEqual(ca.filtres, mig.NOUVEAU)
        self.assertEqual(list(ca.versions.values_list('version', flat=True)),
                         [2, 1])  # v1 du semis + v2 de la migration
        retouche.refresh_from_db()
        self.assertEqual(retouche.filtres, {'statut__in': ['payee']})
        self.assertEqual(retouche.versions.count(), nb_retouche)
        mig.realigner(parc, None)  # second passage : rien d'écrit
        self.assertEqual(ca.versions.count(), 2)

    def _facture(self, ref, statut, ht=None, **montants):
        from decimal import Decimal

        from apps.crm.models import Client
        from apps.stock.models import Produit
        from apps.ventes.models import Facture, LigneFacture
        if not hasattr(self, '_cli'):
            self._cli = Client.objects.create(company=self.company, nom='C77')
            self._prod = Produit.objects.create(
                company=self.company, nom='Kit', sku='AANA77-P',
                prix_vente=Decimal('1'), quantite_stock=0)
        facture = Facture.objects.create(
            company=self.company, reference=ref, client=self._cli,
            statut=statut, **montants)
        if ht is not None:
            LigneFacture.objects.create(
                facture=facture, produit=self._prod, designation='Kit',
                quantite=Decimal('1'), prix_unitaire=Decimal(ht))
        return facture

    def test_ca_lit_total_ht(self):
        # AANA77 (D-AANA-6) : factures classiques (montant_ht NULL) comptées
        # par total_ht ; brouillon exclu ; échéancier (figé) compté une fois.
        from decimal import Decimal
        self._seed()
        for i, ht in enumerate(('1000', '500', '250')):
            f = self._facture('F77-%d' % i, 'emise', ht=ht)
            self.assertIsNone(f.montant_ht)
        self._facture('F77-B', 'brouillon', ht='1000')
        val = services.resolve_metric_valeur
        self.assertEqual(val(self.company, None, 'ca_ht'), Decimal('1750'))
        self._facture('F77-A', 'emise', type_facture='acompte',
                      montant_ht=Decimal('300'), montant_tva=Decimal('60'),
                      montant_ttc=Decimal('360'))
        self.assertEqual(val(self.company, None, 'ca_ht'), Decimal('2050'))
        self.assertEqual(val(self.company, None, 'ca_ttc'), Decimal('2460'))
        self.assertEqual(val(self.company, None, 'panier_moyen'),
                         Decimal('615'))
        self.assertEqual(
            val(self.company, None, 'ca_ht', filters={'type_facture': 'acompte'}),
            Decimal('300'))
        with self.assertRaises(services.MetriqueNonResolvable):
            val(self.company, None, 'ca_ht', filters={'montant_ht': 1})

    def test_ca_net_d_avoirs(self):
        """ASOC73 (C-ASOC-065, D-ASOC-5) — F1 10 000 HT + avoir 2 000 HT, F2
        1 000 HT soldée par avoir total : ca_ht 8 000, ca_ttc 9 600 (= ca_attente
        du tableau de bord : l'encours TTC de la balance âgée, D3), panier
        4 800 ; « facturé » du job costing net."""
        from decimal import Decimal
        from unittest import mock

        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        from apps.reporting.insights import _facture_ht_vente
        from apps.ventes.models import Avoir, Facture, LigneAvoir
        self._seed()
        f1 = self._facture('F73-1', 'emise', ht='10000')
        f2 = self._facture('F73-2', 'emise', ht='1000')
        for facture, ht in ((f1, '2000'), (f2, '1000')):
            avoir = Avoir.objects.create(
                company=self.company, reference='AV-%s' % facture.reference,
                facture=facture, client=self._cli)
            LigneAvoir.objects.create(
                avoir=avoir, designation='Avoir', quantite=Decimal('1'),
                prix_unitaire=Decimal(ht))
        Facture.objects.filter(pk=f2.pk).update(statut='payee')
        val = services.resolve_metric_valeur
        self.assertEqual(val(self.company, None, 'ca_ht'), Decimal('8000'))
        self.assertEqual(val(self.company, None, 'ca_ttc'), Decimal('9600'))
        self.assertEqual(val(self.company, None, 'panier_moyen'),
                         Decimal('4800'))
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='asoc73-admin', password='x', role_legacy='admin',
            company=self.company))
        reponse = api.get('/api/django/reporting/dashboard/')
        self.assertEqual(reponse.status_code, 200)
        self.assertAlmostEqual(reponse.data['kpis']['ca_attente'], 9600.0,
                               places=2)
        self.assertEqual(reponse.data['kpis']['ca_attente_base'], 'TTC')
        with mock.patch('apps.ventes.selectors.factures_de_la_vente',
                        return_value=[Facture.objects.get(pk=f1.pk)]):
            self.assertEqual(_facture_ht_vente(object()), Decimal('8000'))

    def test_exemple_agent_ca_facture_lit_total_stocke(self):
        # AANA77 volet agent (ATOT55) : l'exemple « CA facture HT » du prompt
        # de l'agent SQL, exécuté tel quel (scopé société comme la
        # réécriture), rend Σ total_ht ; l'échéancier figé compté une fois.
        from decimal import Decimal

        from django.db import connection

        from apps.agent.tests.test_registry import (
            _guide_et_exemples, _prefixe)
        _, exemples = _guide_et_exemples(_prefixe())
        sql = [x.split(' : ', 1)[1] for x in exemples.splitlines()
               if x.startswith('- CA facture HT : ')]
        self.assertEqual(len(sql), 1, exemples)

        def executer():
            with connection.cursor() as cur:
                cur.execute(sql[0] + ' AND company_id = %s',
                            [self.company.id])
                return cur.fetchone()[0]
        for i, ht in enumerate(('1000', '500', '250')):
            self._facture('F77S-%d' % i, 'emise', ht=ht)
        self._facture('F77S-B', 'brouillon', ht='1000')
        self.assertEqual(executer(), Decimal('1750'))
        self._facture('F77S-A', 'emise', type_facture='acompte',
                      montant_ht=Decimal('300'), montant_tva=Decimal('60'),
                      montant_ttc=Decimal('360'))
        self.assertEqual(executer(), Decimal('2050'))

    def test_migration_0005_passe_sur_total_ht(self):
        import importlib
        from django.apps import apps as parc
        mig = importlib.import_module(
            'apps.semantic.migrations.0005_aana_ca_total_ht')
        self._seed()
        for cle, mesure in mig.ANCIEN.items():
            MetricDefinition.objects.filter(
                company=self.company, cle=cle).update(
                dataset=mig.DATASET, mesure=mesure,
                dimensions_par_defaut=['mois_emission'])
        retouche = MetricDefinition.objects.get(company=self.company,
                                                cle='ca_ttc')
        retouche.mesure = {'field': 'reste_du', 'agg': 'sum'}
        retouche.save()
        nb = retouche.versions.count()
        mig.realigner(parc, None)
        ca = MetricDefinition.objects.get(company=self.company, cle='ca_ht')
        self.assertEqual((ca.dataset, ca.mesure, ca.dimensions_par_defaut),
                         ('', mig.NOUVEAU['ca_ht'], []))
        self.assertEqual(ca.filtres,
                         {'statut__in': ['emise', 'payee', 'en_retard']})
        self.assertEqual(ca.versions.order_by('-version').first().mesure,
                         mig.NOUVEAU['ca_ht'])
        retouche.refresh_from_db()
        self.assertEqual(retouche.mesure, {'field': 'reste_du', 'agg': 'sum'})
        self.assertEqual(retouche.versions.count(), nb)
        nb_ca = ca.versions.count()
        mig.realigner(parc, None)  # second passage : rien d'écrit
        self.assertEqual(ca.versions.count(), nb_ca)

    def test_taux_conversion_suit_le_taux_de_gain(self):
        """ASOC72 (C-ASOC-157, D-AANA-1) — 1 signé, 1 perdu, 2 ouverts ce
        mois : 33,3 comme ``taux_gain`` (perdus hors dénominateur) ; aucun lead
        non perdu : None ; migration 0006 sur l'ancien défaut seul."""
        import importlib

        from django.apps import apps as parc
        from django.utils import timezone

        from apps.crm.models import Lead
        from apps.crm.stages import NEW, SIGNED
        from apps.reporting.services import leads_de_la_fenetre, taux_gain
        self._seed()
        mois = (timezone.localdate().replace(day=1), timezone.localdate())
        val = services.resolve_metric_valeur
        perdu = Lead.objects.create(company=self.company, nom='P', stage=NEW,
                                    perdu=True)
        self.assertIsNone(val(self.company, None, 'taux_conversion', period=mois))
        Lead.objects.create(company=self.company, nom='S', stage=SIGNED)
        for nom in ('O1', 'O2'):
            Lead.objects.create(company=self.company, nom=nom, stage=NEW)
        self.assertEqual(val(self.company, None, 'taux_conversion', period=mois),
                         33.3)
        self.assertEqual(33.3, taux_gain(leads_de_la_fenetre(
            {'company': self.company}, *mois)))
        self.assertTrue(perdu.perdu)
        mig = importlib.import_module(
            'apps.semantic.migrations.0006_taux_conversion_taux_gain')
        tc = MetricDefinition.objects.get(company=self.company,
                                          cle='taux_conversion')
        MetricDefinition.objects.filter(pk=tc.pk).update(
            dataset=mig.DATASET, mesure=mig.ANCIEN)
        nb = tc.versions.count()
        mig.realigner(parc, None)
        tc.refresh_from_db()
        self.assertEqual((tc.dataset, tc.mesure), ('', mig.NOUVEAU))
        self.assertEqual(tc.versions.count(), nb + 1)
        mig.realigner(parc, None)  # second passage : rien d'écrit
        self.assertEqual(tc.versions.count(), nb + 1)

    def test_trois_ca_portent_chacun_leur_nom(self):
        """RPT1 — « CA » n'est jamais nu : signé, facturé, encaissé, avec leur
        adaptateur ; le libellé de la liste est celui que lit l'assistant."""
        self._seed()
        libelles = dict(MetricDefinition.objects.filter(
            company=self.company, cle__in=['ca_signe_ht', 'ca_ht',
                                           'encaisse_ht']
        ).values_list('cle', 'libelle'))
        self.assertEqual(libelles, {
            'ca_signe_ht': 'CA signé HT', 'ca_ht': 'CA facturé HT',
            'encaisse_ht': 'Encaissé HT'})
        for cle in ('ca_signe_ht', 'encaisse_ht'):
            metrique = MetricDefinition.objects.get(company=self.company,
                                                    cle=cle)
            self.assertEqual(metrique.mesure,
                             {'adapter': 'reporting.%s' % cle})
            self.assertEqual(metrique.unite, MetricDefinition.Unite.MAD)

    def test_migration_0007_pose_les_deux_ca_et_nomme_le_facture(self):
        """RPT1 — société semée avant : ``ca_signe_ht`` / ``encaisse_ht``
        créées (v1) ; libellés d'origine de ``ca_ht`` / ``ca_ttc`` réalignés
        (v dernier + 1) ; libellé retouché jamais touché ; société sans
        semis laissée vide ; second passage sans écriture."""
        import importlib

        from django.apps import apps as parc
        mig = importlib.import_module(
            'apps.semantic.migrations.0007_rpt_trois_ca')
        vide = Company.objects.create(nom='RPT1 Vide', slug='rpt1-vide')
        self._seed()
        MetricDefinition.objects.filter(
            company=self.company,
            cle__in=['ca_signe_ht', 'encaisse_ht']).delete()
        for cle, (libelle, description) in mig.ANCIEN.items():
            MetricDefinition.objects.filter(
                company=self.company, cle=cle).update(
                libelle=libelle, description=description)
        MetricDefinition.objects.filter(
            company=self.company, cle='ca_ttc').update(libelle='Mon CA TTC')
        nb_ttc = MetricDefinition.objects.get(
            company=self.company, cle='ca_ttc').versions.count()
        mig.poser(parc, None)
        par_cle = {m.cle: m for m in MetricDefinition.objects.filter(
            company=self.company)}
        self.assertEqual(par_cle['ca_signe_ht'].libelle, 'CA signé HT')
        self.assertEqual(par_cle['encaisse_ht'].mesure,
                         {'adapter': 'reporting.encaisse_ht'})
        self.assertGreaterEqual(par_cle['ca_signe_ht'].versions.count(), 1)
        self.assertEqual(par_cle['ca_ht'].libelle, 'CA facturé HT')
        self.assertEqual(par_cle['ca_ht'].description,
                         mig.NOUVEAU['ca_ht'][1])
        self.assertEqual(par_cle['ca_ttc'].libelle, 'Mon CA TTC')
        self.assertEqual(par_cle['ca_ttc'].versions.count(), nb_ttc)
        self.assertFalse(MetricDefinition.objects.filter(
            company=vide).exists())
        nb_ht = par_cle['ca_ht'].versions.count()
        mig.poser(parc, None)  # second passage : rien d'écrit
        self.assertEqual(par_cle['ca_ht'].versions.count(), nb_ht)
        self.assertEqual(MetricDefinition.objects.filter(
            company=self.company, cle='ca_signe_ht').count(), 1)

    def test_seed_par_societe(self):
        autre = Company.objects.create(nom='NTDATA11 Autre',
                                       slug='ntdata11-autre')
        self._seed()
        self.assertEqual(
            MetricDefinition.objects.filter(company=autre).count(), 0)
        call_command('seed_metriques', company=autre.id, stdout=StringIO())
        self.assertEqual(
            MetricDefinition.objects.filter(company=autre).count(),
            len(CLES_ATTENDUES))

    def test_adaptateurs_enregistres(self):
        enregistres = adapters.list_adapters()
        # compta.dso / compta.marge_brute : voir la note SOLMVP en tête de
        # fichier — compta est parqué, plus enregistré.
        self.assertIn('crm.pipeline_pondere', enregistres)
        for cle in ('ca_ht', 'ca_ttc', 'panier_moyen'):  # AANA77
            self.assertIn('reporting.%s' % cle, enregistres)
        for cle in ('ca_signe_ht', 'encaisse_ht'):  # RPT1
            self.assertIn('reporting.%s' % cle, enregistres)
        self.assertNotIn('compta.dso', enregistres)
        self.assertNotIn('compta.marge_brute', enregistres)

    def test_metrique_adaptateur_refuse_un_regroupement(self):
        self._seed()
        with self.assertRaises(services.MetriqueNonRegroupable) as ctx:
            services.resolve_metric(self.company, None, 'ca_ht',
                                    group_by=['mois'])
        self.assertIn('adaptateur', str(ctx.exception))
        # ENF51 — état de la métrique, pas requête fautive : 409 à l'API.
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='enf51-sem', password='x', role_legacy='responsable',
            company=self.company))
        reponse = api.get('/api/django/semantic/metriques/ca_ht/valeur/',
                          {'group_by': 'mois'})
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('adaptateur', reponse.data['detail'])

    def test_dso_et_marge_brute_ne_sont_plus_listes(self):
        """RPT2 — ``compta`` est parqué : aucun adaptateur ne résout ces deux
        clés. Elles ne sont plus semées, donc plus offertes à l'assistant ;
        un déploiement n'en recrée aucune."""
        self._seed()
        self.assertFalse(MetricDefinition.objects.filter(
            company=self.company, cle__in=['dso', 'marge_brute']).exists())
        with self.assertRaises(services.MetriqueInconnue):
            services.resolve_metric(self.company, None, 'dso')

    def test_migration_0008_desactive_les_deux_cles_inertes(self):
        """RPT2 — société semée avant : ``marge_brute`` / ``dso`` à l'ancien
        défaut sont désactivées (jamais supprimées) et sortent du catalogue de
        l'assistant ; une définition réécrite par le fondateur reste active."""
        import importlib

        from django.apps import apps as parc
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        mig = importlib.import_module(
            'apps.semantic.migrations.0008_rpt_marge_dso_inertes')
        self._seed()
        for cle, unite in (('marge_brute', 'MAD'), ('dso', 'jours')):
            MetricDefinition.objects.create(
                company=self.company, cle=cle, libelle=cle, dataset='',
                mesure={'adapter': 'compta.%s' % cle}, unite=unite)
        MetricDefinition.objects.filter(
            company=self.company, cle='dso').update(
            mesure={'field': 'reste_du', 'agg': 'sum'}, dataset='ventes_factures')
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='rpt2-resp', password='x', role_legacy='responsable',
            company=self.company))
        url = '/api/django/semantic/metriques/pour-agent/'
        avant = {m['cle'] for m in api.get(url).data['metriques']}
        self.assertLessEqual({'marge_brute', 'dso'}, avant)
        mig.desactiver(parc, None)
        mig.desactiver(parc, None)  # second passage : rien de plus
        actifs = dict(MetricDefinition.objects.filter(
            company=self.company, cle__in=['marge_brute', 'dso']
        ).values_list('cle', 'actif'))
        self.assertEqual(actifs, {'marge_brute': False, 'dso': True})
        apres = {m['cle'] for m in api.get(url).data['metriques']}
        self.assertNotIn('marge_brute', apres)
        self.assertEqual(apres - {'dso'}, CLES_ATTENDUES)

    def test_pipeline_pondere_resolu_par_l_adaptateur(self):
        self._seed()
        res = services.resolve_metric(
            self.company, None, 'valeur_pipeline_ponderee')
        self.assertEqual(res['lignes'], [])
        self.assertIsNotNone(res['valeur'])


class SeedDashboardsModelesTests(TestCase):
    """NTDATA35 — 3 dashboards modèles partagés, bâtis sur les métriques
    nommées ; idempotent ; un modèle édité n'est jamais réécrit."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='NTDATA35 SA',
                                             slug='ntdata35-sa')

    def _seed(self):
        call_command('seed_dashboards_modeles', company=self.company.id,
                     stdout=StringIO())

    def _modeles(self):
        from core.models import Dashboard
        return Dashboard.objects.filter(company=self.company,
                                        layout__has_key='modele')

    def test_trois_dashboards_partages_sur_metriques_coeur(self):
        from apps.semantic.dashboards_modeles import DASHBOARDS_MODELES
        self._seed()
        dashboards = list(self._modeles())
        self.assertEqual(len(dashboards), 3)
        self.assertEqual({d.layout['modele'] for d in dashboards},
                         {'direction', 'commerce', 'finance'})
        for dashboard in dashboards:
            self.assertTrue(dashboard.partage)
            self.assertIsNone(dashboard.owner_id)
            for widget in dashboard.layout['widgets']:
                self.assertEqual(widget['type'], 'metrique')
                # Aucune métrique inventée : que des clés cœur NTDATA11.
                self.assertIn(widget['metrique'], CLES_ATTENDUES)
        self.assertEqual(len(DASHBOARDS_MODELES), 3)

    def test_idempotent_et_n_ecrase_pas_un_modele_edite(self):
        self._seed()
        direction = self._modeles().get(layout__modele='direction')
        direction.titre = 'Ma direction'
        direction.layout = dict(direction.layout, widgets=[])
        direction.save()
        self._seed()
        self.assertEqual(self._modeles().count(), 3)
        direction.refresh_from_db()
        self.assertEqual(direction.titre, 'Ma direction')
        self.assertEqual(direction.layout['widgets'], [])

    def test_widgets_resolus_par_la_couche_semantique(self):
        """Une société semée (métriques + modèles) exécute ses dashboards : le
        pipeline pondéré rend une valeur, jamais une spec manquante."""
        from core.dashboard_data import executer_dashboard
        call_command('seed_metriques', company=self.company.id,
                     stdout=StringIO())
        self._seed()
        commerce = self._modeles().get(layout__modele='commerce')
        resultat = executer_dashboard(commerce, self.company, None)
        pipeline = [w for w in resultat['widgets']
                    if w['metrique'] == 'valeur_pipeline_ponderee'][0]
        self.assertNotIn('erreur', pipeline)
        self.assertIsNotNone(pipeline['valeur'])
