"""XPLT6 — alertes de seuil sur KPI agrégés (dédup + CRUD + isolation tenant)."""
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.reporting.kpi_alertes import evaluate_kpi_alerte
from apps.reporting.models import KpiAlerte
from apps.stock.models import Produit
from authentication.models import Company

User = get_user_model()


class KpiAlerteBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='xplt6-co', defaults={'nom': 'XPLT6 Co'})[0]
        self.other_company = Company.objects.get_or_create(
            slug='xplt6-other', defaults={'nom': 'XPLT6 Other'})[0]
        self.user = User.objects.create_user(
            username='xplt6_u', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')


class TestKpiAlerteCrud(KpiAlerteBase):
    def test_create_and_list_scoped(self):
        resp = self.api.post('/api/django/reporting/kpi-alertes/', {
            'nom': 'Stock trop élevé', 'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            'operateur': KpiAlerte.Operateur.SUP, 'seuil': '60',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        alerte = KpiAlerte.objects.get(id=resp.data['id'])
        self.assertEqual(alerte.company_id, self.company.id)

    def test_other_company_alertes_not_visible(self):
        KpiAlerte.objects.create(
            company=self.other_company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'))
        resp = self.api.get('/api/django/reporting/kpi-alertes/')
        self.assertEqual(resp.status_code, 200)
        ids = [a['id'] for a in resp.data.get('results', resp.data)]
        self.assertEqual(ids, [])

    def test_dacal165_valeur_de_stock_masquee_sans_prix_vente_voir(self):
        """D-ACAL-165 — la dernière « Valeur de stock totale » (valorisation de
        VENTE) : null pour le Technicien responsable livré, servie au
        responsable légacy ; un autre KPI reste servi à tous."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_RESP_PERMISSIONS
        stock = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('5000'),
            derniere_valeur=Decimal('98765.43'))
        role = Role.objects.create(company=self.company, nom='Technicien responsable',
                                   permissions=list(TECHNICIEN_RESP_PERMISSIONS))
        chef = User.objects.create_user(username='xplt6_chef', password='x',
                                        company=self.company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(chef)}')
        resp = api.get(f'/api/django/reporting/kpi-alertes/{stock.id}/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(resp.data['derniere_valeur'])
        self.assertEqual(Decimal(str(self.api.get(
            f'/api/django/reporting/kpi-alertes/{stock.id}/').data['derniere_valeur'])),
            Decimal('98765.43'))

    def test_dacal165_technicien_ne_cree_ni_ne_vise_la_valeur_de_stock(self):
        """D-ACAL-165 — le Technicien responsable livré passe la garde de la
        vue mais ne peut ni CRÉER une alerte « Valeur de stock totale » ni en
        viser une (400 sous `kpi`) ; un autre KPI reste créable par lui."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_RESP_PERMISSIONS
        role = Role.objects.create(company=self.company, nom='Technicien responsable',
                                   permissions=list(TECHNICIEN_RESP_PERMISSIONS))
        chef = User.objects.create_user(username='xplt6_chef2', password='x',
                                        company=self.company, role=role)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(chef)}')
        url = '/api/django/reporting/kpi-alertes/'
        resp = api.post(url, {'nom': 'Sonde', 'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
                              'operateur': KpiAlerte.Operateur.SUP, 'seuil': '0'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('Voir les prix de vente', str(resp.data['kpi']))
        self.assertFalse(KpiAlerte.objects.filter(company=self.company).exists())
        autre = self.api.post(url, {'nom': 'Encours', 'kpi': KpiAlerte.Kpi.ENCOURS_ECHU_TOTAL,
                                    'operateur': KpiAlerte.Operateur.SUP, 'seuil': '10'},
                              format='json')
        self.assertEqual(autre.status_code, 201, autre.data)
        resp = api.patch(f"{url}{autre.data['id']}/",
                         {'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('kpi', resp.data)

    def test_dacal165_notification_sans_chiffre_pour_qui_ne_voit_pas_les_prix(self):
        """D-ACAL-165 — corps construit PAR DESTINATAIRE : le technicien reçoit
        « seuil franchi » sans aucun chiffre ; le responsable légacy, le corps
        d'aujourd'hui (valeur + seuil)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role = Role.objects.create(company=self.company, nom='Technicien',
                                   permissions=list(TECHNICIEN_PERMISSIONS))
        tech = User.objects.create_user(username='xplt6_tech', password='x',
                                        company=self.company, role=role)
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'))
        alerte.destinataires_utilisateurs.add(self.user, tech)
        with mock.patch('apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                        return_value=Decimal('98765.43')), \
                mock.patch('apps.notifications.services.notify') as notify:
            evaluate_kpi_alerte(alerte)
        corps = {appel.args[0].pk: appel.kwargs['body'] for appel in notify.call_args_list}
        self.assertIn('98765,43', corps[self.user.pk])
        self.assertIn('60', corps[self.user.pk])
        self.assertTrue(corps[tech.pk].endswith('— seuil franchi.'), corps[tech.pk])
        self.assertFalse(any(ch.isdigit() for ch in corps[tech.pk]), corps[tech.pk])

    def test_valeur_de_stock_de_la_societe_selon_la_portee_du_role(self):
        """Même règle que la tuile (``lit_la_valeur_du_stock``) : le Commercial
        livré voit les prix de vente mais reste borné à ses chiffres — ni
        valeur servie, ni alerte à créer, ni chiffre notifié ; le Directeur,
        si."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        livres = dict(CANONICAL_SYSTEM_ROLES)
        comptes, apis = {}, {}
        for nom in ('Commercial', 'Directeur'):
            role = Role.objects.create(company=self.company, nom=nom,
                                       permissions=list(livres[nom]))
            comptes[nom] = User.objects.create_user(
                username=f'xplt6_{nom}', password='x',
                company=self.company, role=role)
            apis[nom] = APIClient()
            apis[nom].credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(comptes[nom])}')
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'),
            derniere_valeur=Decimal('98765.43'))
        url = '/api/django/reporting/kpi-alertes/'

        borne = apis['Commercial'].get(f'{url}{alerte.id}/')
        self.assertEqual(borne.status_code, 200, borne.data)
        self.assertIsNone(borne.data['derniere_valeur'])
        entier = apis['Directeur'].get(f'{url}{alerte.id}/')
        self.assertEqual(entier.status_code, 200, entier.data)
        self.assertEqual(Decimal(str(entier.data['derniere_valeur'])),
                         Decimal('98765.43'))

        # L'export accordé lui ouvre l'écriture de la vue, jamais la valeur.
        role = comptes['Commercial'].role
        role.permissions = [*role.permissions, 'reporting_export']
        role.save(update_fields=['permissions'])
        sonde = apis['Commercial'].post(url, {
            'nom': 'Sonde', 'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            'operateur': KpiAlerte.Operateur.SUP, 'seuil': '0'}, format='json')
        self.assertEqual(sonde.status_code, 400, sonde.data)

        alerte.destinataires_utilisateurs.add(*comptes.values())
        with mock.patch('apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                        return_value=Decimal('98765.43')), \
                mock.patch('apps.notifications.services.notify') as notify:
            evaluate_kpi_alerte(alerte)
        corps = {appel.args[0].pk: appel.kwargs['body'] for appel in notify.call_args_list}
        self.assertTrue(corps[comptes['Commercial'].pk].endswith('— seuil franchi.'))
        self.assertIn('98765,43', corps[comptes['Directeur'].pk])

    def test_gated_to_responsable_or_admin(self):
        limited = User.objects.create_user(
            username='limited_kpi', password='x', company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(limited)}')
        resp = api.get('/api/django/reporting/kpi-alertes/')
        self.assertEqual(resp.status_code, 403)


class TestKpiAlerteEvaluationDedup(KpiAlerteBase):
    def test_threshold_crossed_notifies_once_then_rearms(self):
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'))
        alerte.destinataires_utilisateurs.add(self.user)

        with mock.patch(
                'apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                return_value=Decimal('75')), \
            mock.patch(
                'apps.notifications.services.notify') as mock_notify:
            valeur, franchi, notifie = evaluate_kpi_alerte(alerte)
        self.assertEqual(valeur, Decimal('75'))
        self.assertTrue(franchi)
        self.assertTrue(notifie)
        mock_notify.assert_called_once()
        alerte.refresh_from_db()
        self.assertTrue(alerte.deja_notifie)

        # Toujours au-dessus du seuil → PAS de re-notification (dédup).
        with mock.patch(
                'apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                return_value=Decimal('80')), \
            mock.patch(
                'apps.notifications.services.notify') as mock_notify2:
            valeur, franchi, notifie = evaluate_kpi_alerte(alerte)
        self.assertTrue(franchi)
        self.assertFalse(notifie)
        mock_notify2.assert_not_called()

        # Repasse sous le seuil → ré-armement (deja_notifie retombe à False).
        with mock.patch(
                'apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                return_value=Decimal('30')):
            valeur, franchi, notifie = evaluate_kpi_alerte(alerte)
        self.assertFalse(franchi)
        self.assertFalse(notifie)
        alerte.refresh_from_db()
        self.assertFalse(alerte.deja_notifie)

        # Re-franchit le seuil → RE-notifie.
        with mock.patch(
                'apps.reporting.kpi_alertes._compute_valeur_stock_totale',
                return_value=Decimal('90')), \
            mock.patch(
                'apps.notifications.services.notify') as mock_notify3:
            valeur, franchi, notifie = evaluate_kpi_alerte(alerte)
        self.assertTrue(franchi)
        self.assertTrue(notifie)
        mock_notify3.assert_called_once()

    def test_erreur_de_calcul_ne_rearme_pas_la_dedup(self):
        """ACEL37 — un calcul qui lève un jour ne vaut pas « repassé du bon
        côté » : la dédup reste armée, le lendemain au-delà du seuil = 0 envoi."""
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'),
            deja_notifie=True)
        alerte.destinataires_utilisateurs.add(self.user)
        cible = 'apps.reporting.kpi_alertes._compute_valeur_stock_totale'
        with mock.patch(cible, side_effect=RuntimeError('source HS')), \
                mock.patch('apps.notifications.services.notify') as envoi:
            self.assertEqual(evaluate_kpi_alerte(alerte), (None, False, False))
        alerte.refresh_from_db()
        self.assertTrue(alerte.deja_notifie)
        self.assertIsNotNone(alerte.derniere_evaluation_le)
        self.assertIsNone(alerte.derniere_valeur)
        with mock.patch(cible, return_value=Decimal('75')), \
                mock.patch('apps.notifications.services.notify') as envoi2:
            evaluate_kpi_alerte(alerte)
        envoi.assert_not_called()
        envoi2.assert_not_called()

    def test_tache_enregistree_sans_controles_django(self):
        """ACEL38 — un worker démarré avec CELERY_SKIP_CHECKS=1 (aucun import
        des URLs) connaît quand même ``reporting.evaluate_kpi_alertes``."""
        import os
        import subprocess
        import sys
        from django.conf import settings
        code = (
            'import sys\n'
            'from erp_agentique.celery import app\n'
            'app.loader.import_default_modules()\n'
            "print('reporting.evaluate_kpi_alertes' in app.tasks, "
            "'erp_agentique.urls' in sys.modules)\n")
        env = dict(os.environ, CELERY_SKIP_CHECKS='1')
        sortie = subprocess.run(
            [sys.executable, '-c', code], cwd=str(settings.BASE_DIR), env=env,
            capture_output=True, text=True, timeout=300)
        self.assertEqual(sortie.returncode, 0, sortie.stderr[-2000:])
        self.assertEqual(sortie.stdout.strip().splitlines()[-1], 'True False')

    def test_valeur_stock_totale_real_selector(self):
        Produit.objects.create(
            company=self.company, nom='Panneau', sku='XPLT6-1',
            prix_vente=Decimal('1000'), quantite_stock=10)
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('5000'))
        valeur, franchi, _ = evaluate_kpi_alerte(alerte)
        self.assertEqual(valeur, Decimal('10000'))
        self.assertTrue(franchi)

    def test_tenant_isolation_in_evaluation(self):
        """Le calcul du stock d'une société n'inclut jamais celui d'une autre."""
        Produit.objects.create(
            company=self.other_company, nom='AutreStock', sku='XPLT6-OTHER',
            prix_vente=Decimal('99999'), quantite_stock=100)
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('1'))
        valeur, franchi, _ = evaluate_kpi_alerte(alerte)
        self.assertEqual(valeur, Decimal('0'))
        self.assertFalse(franchi)

    def test_inactive_alerte_not_evaluated_by_batch(self):
        from apps.reporting.kpi_alertes import evaluate_all_kpi_alertes
        KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('1'), actif=False)
        results = evaluate_all_kpi_alertes(now=timezone.now())
        self.assertEqual(results, [])

    def test_societe_suspendue_non_evaluee(self):
        # APFS122 — B suspendue (hors active_companies()) : son alerte n'est
        # jamais évaluée par le balayage ; A active : évaluée.
        from apps.reporting.kpi_alertes import evaluate_all_kpi_alertes
        suspendue = Company.objects.create(nom='Suspendue APFS122', actif=False)
        alertes = [KpiAlerte.objects.create(
            company=co, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('1'))
            for co in (self.company, suspendue)]
        results = evaluate_all_kpi_alertes(now=timezone.now())
        self.assertEqual([r['alerte_id'] for r in results], [alertes[0].id])


class TestChampsStrictsFuzzR12(KpiAlerteBase):
    """api-fuzz r12 (CI #956) — ``actif: 0`` (POST/PATCH/PUT) → 400 comme le
    schéma le déclare ; ``metric_cle`` est servie aussi sur un PATCH (DRF
    sautait la clé à ``default`` en réponse partielle → schéma violé)."""

    def _alerte(self):
        return KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.VALEUR_STOCK_TOTALE,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('60'))

    def test_actif_entier_refuse_en_400(self):
        corps = {'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE, 'operateur': 'sup',
                 'seuil': '0', 'actif': 0}
        resp = self.api.post('/api/django/reporting/kpi-alertes/', corps, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('actif', resp.data)
        alerte = self._alerte()
        url = f'/api/django/reporting/kpi-alertes/{alerte.id}/'
        self.assertEqual(self.api.patch(url, {'actif': 0}, format='json').status_code, 400)
        self.assertEqual(self.api.put(url, corps, format='json').status_code, 400)
        resp = self.api.put(url, {**corps, 'actif': False}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    def test_patch_sert_metric_cle(self):
        alerte = self._alerte()
        resp = self.api.patch(
            f'/api/django/reporting/kpi-alertes/{alerte.id}/', {'nom': 'x'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data.get('metric_cle', 'ABSENTE'), '')

    def test_destinataires_objet_refuse_et_regle_publiee(self):
        """ERR-ENF11-FUZZ-REPORTING — ``destinataires_utilisateurs: {}`` (un
        OBJET) était lu comme une liste vide : 400 ; la création publie la
        règle « KPI du catalogue OU métrique nommée »."""
        from drf_spectacular.generators import SchemaGenerator
        from django.urls import include, path

        from apps.reporting import urls as reporting_urls

        corps = {'kpi': KpiAlerte.Kpi.VALEUR_STOCK_TOTALE, 'operateur': 'sup',
                 'seuil': '1', 'destinataires_utilisateurs': {}}
        url = '/api/django/reporting/kpi-alertes/'
        resp = self.api.post(url, corps, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('destinataires_utilisateurs', resp.data)
        alerte = self._alerte()
        resp = self.api.patch(f'{url}{alerte.id}/', {
            'destinataires_utilisateurs': {}}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        resp = self.api.post(url, {**corps, 'destinataires_utilisateurs': []},
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        chemins = SchemaGenerator(patterns=[
            path('api/django/reporting/', include(reporting_urls)),
        ]).get_schema(request=None, public=True)['paths']
        schema = chemins['/api/django/reporting/kpi-alertes/']['post'][
            'requestBody']['content']['application/json']['schema']
        self.assertIn('anyOf', schema['allOf'][1])

    def test_regle_croisee_en_modification(self):
        """ERR-ENF11-FUZZ-REPORTING — PATCH : la règle se lit sur la fiche
        enregistrée -> 409 (plus 400) ; PUT : règle publiée au schéma, 400 au
        champ."""
        from drf_spectacular.generators import SchemaGenerator
        from django.urls import include, path

        from apps.reporting import urls as reporting_urls

        alerte = self._alerte()
        url = f'/api/django/reporting/kpi-alertes/{alerte.id}/'
        resp = self.api.patch(url, {'mode_detection': 'variation'},
                              format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        resp = self.api.patch(url, {'source': 'metrique'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        resp = self.api.put(url, {'source': 'metrique', 'seuil': '1',
                                  'operateur': 'sup'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('metric_definition', resp.data)
        chemins = SchemaGenerator(patterns=[
            path('api/django/reporting/', include(reporting_urls)),
        ]).get_schema(request=None, public=True)['paths']
        schema = chemins['/api/django/reporting/kpi-alertes/{id}/']['put'][
            'requestBody']['content']['application/json']['schema']
        self.assertIn('anyOf', schema['allOf'][1])


class TestEncoursEchuDesLePremierJour(KpiAlerteBase):
    """D4 — un retard compte dès le premier jour, sur les mêmes factures que
    la balance âgée."""

    def _facture(self, reference, echeance):
        from apps.crm.models import Client
        from apps.facturation.models import Facture, LigneFacture

        client = Client.objects.get_or_create(
            company=self.company, nom='Client D4')[0]
        produit = Produit.objects.get_or_create(
            company=self.company, sku='D4-KIT', defaults={
                'nom': 'Kit D4', 'prix_vente': Decimal('1000'),
                'quantite_stock': 0})[0]
        facture = Facture.objects.create(
            company=self.company, reference=reference, client=client,
            statut=Facture.Statut.EMISE,
            date_emission=timezone.localdate(), date_echeance=echeance)
        LigneFacture.objects.create(
            facture=facture, produit=produit, designation='Kit',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
        return facture

    def test_retard_d_un_jour_compte_non_echu_exclu(self):
        aujourd_hui = timezone.now().date()
        en_retard = self._facture('FAC-D4-1', aujourd_hui - timedelta(days=1))
        ancienne = self._facture('FAC-D4-2', aujourd_hui - timedelta(days=45))
        self._facture('FAC-D4-3', aujourd_hui)
        self._facture('FAC-D4-4', aujourd_hui + timedelta(days=30))
        alerte = KpiAlerte.objects.create(
            company=self.company, kpi=KpiAlerte.Kpi.ENCOURS_ECHU_TOTAL,
            operateur=KpiAlerte.Operateur.SUP, seuil=Decimal('0'))
        valeur, franchi, _ = evaluate_kpi_alerte(alerte)
        self.assertEqual(valeur, en_retard.montant_du + ancienne.montant_du)
        self.assertTrue(franchi)
        self.assertIn('dès le premier jour', alerte.get_kpi_display())
