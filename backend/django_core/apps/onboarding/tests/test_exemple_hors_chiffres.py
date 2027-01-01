"""PEM26 — la fiche d'exemple n'entre dans aucun chiffre (contrat K7).

Nouveau fichier car : test transverse, aucune app ne le porte seule."""
from datetime import timedelta
from decimal import Decimal
from io import BytesIO

from django.db import transaction
from django.test import override_settings
from django.utils import timezone
from openpyxl import load_workbook

from apps.adsengine import audiences as aud
from apps.adsengine.tests.test_audiences import RecordingClient
from apps.crm import cadence_selectors, mesure_cadence, stages
from apps.crm.controle_suivi import controle_suivi
from apps.crm.models import (
    Appointment, EquipeCommerciale, Lead, LeadActivity)
from apps.crm.selectors import cold_reactivation_by_age_bucket
from apps.crm.tests_fiche_exemple import FILE, LEADS, SocleExemple
from apps.dataimport.export_registry import REGISTRY
from apps.notifications.calendar_utils import ajouter_jours_ouvres
from apps.stock.models import Produit
from apps.ventes.domain.catalogue_events import (
    resynchroniser_devis_pour_produit)
from apps.ventes.models import Devis, ShareLink
from apps.ventes.utils.references import next_reference
from apps.visites import selectors as visites
from apps.visites.models import VisiteTerrain
from apps.visites.selectors_tableau import INDICATEURS_TABLEAU

#: Les chiffres servis, par app (préfixe ``/api/django/<app>/``).
SORTIES = {app: chemins.split() for app, chemins in {
    'reporting': '''dashboard/ commercial/dashboard/ pipeline/
        commercial/win-loss-by-source/ pipeline/velocity/ reports/sales/
        reports/stock/ reports/service/ reports/kpi-federes/ calendar/ geo/
        insights/sales-leaderboard/ insights/analytics/ insights/commissions/
        insights/audit-log/ insights/cohorts/ insights/profitability/
        notifications/ search/?q=Exemple search/?q=Vrai
        search/suggest/?q=Exemple''',
    'crm': '''cockpit-equipe/ equipes/statistiques/ rapports/attribution/
        forecast/rollup/ forecast/historique/ objectifs/ leads/
        assistant/a-relancer/ assistant/leads/?q=Exemple''',
    'ventes': '''devis/ devis-lignes/ dashboard/ insights/cash-flow/
        etats/analyse-facturation/ numerotation-audit/ relances/
        balance-agee/''',
    'audit': 'stats/ analytics/',
    'adminops': 'health-score/ adoption/',
    'visites': '''visites/ visites/resume/ visites/agenda/ visites/delais/
        visites/charge/ ma-journee/?tous=1 tableau-de-bord/''',
}.items()}
#: Les listes derrière chaque chiffre du tableau des visites.
SORTIES['visites'] += [
    f'tableau-de-bord/liste/?indicateur={cle}' for cle in INDICATEURS_TABLEAU]
#: Les listes et compteurs de travail de l'employé (cockpit, « Tâches »,
#: rendez-vous, activités, notifications) : A-13.
TRAVAIL = ('records/activities/ records/activities/mine/ '
           'records/activities/ma-file/ taches/aujourdhui/?tout=1 '
           'taches/badge/ crm/appointments/ notifications/notifications/ '
           'visites/visites/ visites/visites/agenda/ visites/ma-journee/ '
           'notifications/attention-summary/').split()
ATOMIC = '/api/django/ventes/devis/atomic/'


@override_settings(META_CUSTOM_AUDIENCE_CONSENT='1')
class HorsChiffresTests(SocleExemple):
    """Une société mesurée, puis la fiche d'exemple et tous ses gestes."""

    def setUp(self):
        super().setUp()
        self.referent.is_superuser = True
        self.referent.save(update_fields=['is_superuser'])
        role = self.employe.role  # celui que l'API lit
        role.permissions = [*role.permissions, 'ventes_valider', 'taches_voir',
                            'visites_voir', 'visites_creer',
                            'visites_modifier']
        role.save(update_fields=['permissions'])
        self.equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe', responsable=self.referent)
        self.equipe.membres.add(self.employe)
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='PEM26',
            prix_vente=Decimal('1000'), quantite_stock=100)
        self.vrai = Lead.objects.create(
            company=self.company, nom='Vrai', owner=self.employe,
            telephone='+212661850111', email='vrai@example.ma',
            stage=stages.QUOTE_SENT, canal=Lead.Canal.META_ADS,
            gps_lat=33.5, gps_lng=-7.6)
        self.suivre(self.vrai)
        for chemin, corps in self.travail(self.vrai):
            rep = self.api.post(chemin, corps, format='json')
            self.assertLess(rep.status_code, 300, rep.content)

    def travail(self, lead):
        """Une activité à faire et un rendez-vous posés sur ``lead``."""
        return (
            ('/api/django/records/activities/', {
                'model': 'crm.lead', 'id': lead.pk, 'summary': 'Rappeler',
                'due_date': str(timezone.localdate())}),
            ('/api/django/crm/appointments/', {
                'lead': lead.pk, 'scheduled_at': (
                    timezone.now() + timedelta(days=1)).isoformat()}))

    def suivre(self, lead):
        """Les gestes d'un commercial sur ``lead``, puis sa visite planifiée
        et un devis accepté avec ses lignes."""
        fiche = f'{LEADS}{lead.pk}/'
        devis_de = {'lead': lead.pk, 'taux_tva': '20', 'lignes': [{
            'produit': self.produit.pk, 'designation': 'Panneau',
            'quantite': '3', 'prix_unitaire': '90000'}]}
        for chemin, corps in (
                (f'{fiche}noter/', {'body': 'Exemple de note'}),
                (f'{fiche}log-interaction/',
                 {'kind': 'appel', 'outcome': 'joint'}),
                (ATOMIC, devis_de), (ATOMIC, devis_de)):
            rep = self.api.post(chemin, corps, format='json')
            self.assertLess(rep.status_code, 300, rep.content)
        devis = rep.json()['id']  # le premier reste brouillon
        rep = self.api.post(f'/api/django/ventes/devis/{devis}/accepter/',
                            {'nom': 'Signataire'}, format='json')
        self.assertLess(rep.status_code, 300, rep.content)
        ShareLink.objects.create(
            company=self.company, devis_id=devis, view_count=2)
        for etape in (stages.COLD, stages.SIGNED):
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.employe,
                kind=LeadActivity.Kind.MODIFICATION, field='stage',
                new_value=stages.STAGE_LABELS[etape])
        VisiteTerrain._base_manager.create(
            company=self.company, lead=lead, commercial=self.referent,
            statut='validee', validee_le=timezone.now(),
            date_prevue=timezone.localdate() + timedelta(days=1))

    def servi(self, chemin, api, corps=None):
        rep = (api.post(chemin, corps, format='json') if corps
               else api.get(chemin))
        self.assertEqual(rep.status_code, 200, f'{chemin} {rep.content[:300]}')
        if 'spreadsheet' in rep.get('Content-Type', ''):
            feuille = load_workbook(BytesIO(rep.content)).active
            return list(feuille.iter_rows(values_only=True))
        donnees = rep.json()
        if isinstance(donnees, dict):
            donnees.pop('generated_at', None)
            donnees.pop('maintenant', None)  # l'heure de « Tâches »
        return donnees

    def releve(self):
        """Chaque chiffre servi, puis tout est annulé : mesurer n'écrit rien
        (l'export journalise, la resynchronisation réécrit des lignes)."""
        with transaction.atomic():
            rendu = self.chiffres()
            transaction.set_rollback(True)
        return rendu

    def chiffres(self):
        chef = self.api_de(self.referent)
        rendu = {
            f'{app}/{chemin}': self.servi(
                f'/api/django/{app}/{chemin}', chef)
            for app, chemins in SORTIES.items() for chemin in chemins}
        rendu['recherche de l’employé'] = self.servi(
            '/api/django/reporting/search/?q=Exemple', self.api)
        file = self.servi(f'{FILE}?scope=all', self.api)
        rendu['file de l’employé (compte)'] = {
            cle: valeur for cle, valeur in file.items() if cle != 'results'}
        rendu.update(
            (f'employé {chemin}', self.servi(
                f'/api/django/{chemin}', self.api))
            for chemin in TRAVAIL)
        rendu['export des leads'] = self.servi(
            f'{LEADS}export-xlsx/', chef,
            {'ids': list(Lead.all_objects.values_list('pk', flat=True))})
        rendu['cadences'] = (
            controle_suivi(self.company, self.referent,
                           maintenant=self.instant),
            mesure_cadence.mesure_cadence(self.company),
            cadence_selectors.kpi_cadences(self.company))
        client = RecordingClient()
        for sync in (aud.sync_devis_view_audiences,
                     aud.sync_expired_devis_audience,
                     aud.sync_installed_base_upsell_audiences,
                     aud.build_signed_customers_lookalike):
            sync(self.company, client=client)
        rendu['audiences'] = sorted(
            str(appel['data']) for nom, appel in client.calls
            if nom == 'add_users_to_audience')
        self.assertTrue(rendu['audiences'])
        rendu.update(
            (f'export {cle}', list(spec.rows(self.company)))
            for cle, spec in REGISTRY.items())
        rendu['reconversion des froids'] = cold_reactivation_by_age_bucket(
            self.company)
        self.assertTrue(
            any(case['total'] for case in rendu['reconversion des froids']))
        for entite, cle in (
                ('devis', 'devis'), ('factures', 'factures'),
                ('chantiers', 'chantiers'), ('equipements', 'equipements'),
                ('tickets', 'tickets_sav')):
            tous = REGISTRY[cle].model._base_manager.values_list(
                'pk', flat=True)
            rendu[f'liste {entite}'] = self.servi(
                f'/api/django/imports/export/{entite}/', chef,
                {'ids': list(tous) or [1]})
        rendu['resynchronisation catalogue'] = (
            resynchroniser_devis_pour_produit(
                produit=self.produit, company=self.company,
                champs={'prix_vente': ['500.00', '1000.00']}))
        jour = timezone.localdate()
        rendu['visites lues par les autres modules'] = (
            visites.kpi_visites(self.company),
            visites.visites_pour_calendrier(
                self.company, jour - timedelta(days=30),
                jour + timedelta(days=30), self.referent),
            visites.brief_visites(self.referent, jour),
            visites.ma_journee_du_commercial(
                self.company, self.employe, aujourdhui=jour),
            visites.visites_validees_sans_calepinage(
                self.company, jour - timedelta(days=30)),
            sorted(visites.lead_ids_visite_a_venir(
                self.company.pk, jour), key=str))
        rendu['prochain numéro de devis'] = next_reference(
            Devis, 'DEV', self.company)
        return rendu

    def a_blanc(self):
        """Le devis d'exemple « envoyé », sa visite « faite », et une autre
        encore à faire aujourd'hui."""
        brouillon = Devis.all_objects.filter(
            lead=self.lead, statut='brouillon').first()
        a_faire, faite = (VisiteTerrain._base_manager.create(
            company=self.company, lead=self.lead, commercial=self.employe,
            date_prevue=timezone.localdate()) for _ in range(2))
        for chemin in (f'ventes/devis/{brouillon.pk}/envoyer-exemple/',
                       f'visites/visites/{faite.pk}/terminer/'):
            rep = self.api.post(f'/api/django/{chemin}', {}, format='json')
            self.assertEqual(rep.status_code, 200, rep.content)
        for objet, statut in ((brouillon, 'envoye'), (faite, 'terminee'),
                              (a_faire, 'brouillon')):
            objet.refresh_from_db()
            self.assertEqual(objet.statut, statut)
        self.planifier_a_blanc()

    def planifier_a_blanc(self):
        """A4-09 — le bouton puis la date de la fiche : aucun agenda."""
        agenda = Appointment._base_manager.count()
        jours = [timezone.localdate() + timedelta(days=n) for n in (1, 2)]
        rep = self.api.post(
            f'{LEADS}{self.lead.pk}/visites/planifier/',
            {'date_prevue': jours[0].isoformat()}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        rep = self.api.patch(
            f'{LEADS}{self.lead.pk}/',
            {'visite_prevue_le': jours[1].isoformat()}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        self.assertEqual(Appointment._base_manager.count(), agenda)

    def test_chaque_sortie_identique(self):
        self.instant = timezone.now()
        avant = self.releve()
        self.creer()
        Lead.all_objects.filter(pk=self.lead.pk).update(
            email='essai@example.ma', canal=Lead.Canal.META_ADS,
            gps_lat=33.5, gps_lng=-7.6)
        self.suivre(self.lead)
        # A2-17 — les gestes de la file, que « Gestes clés par famille
        # d'appareil » (CAD178, dans « cadences ») compterait.
        # « Reporter » refuse un jour non travaillé.
        demain = str(ajouter_jours_ouvres(
            timezone.localdate(), 1, self.lead.company))
        for geste, corps in (('reporter', {'rappel_le': demain}),
                             ('fait', {'outcome': 'joint'})):
            rep = self.api.post(
                f'{FILE}{self.etape.pk}/{geste}/', corps, format='json')
            self.assertLess(rep.status_code, 300, rep.content)
        for chemin, corps in self.travail(self.lead):
            # Ni activité ni rendez-vous ne naissent sur l'exemple.
            rep = self.api.post(chemin, corps, format='json')
            self.assertIn(rep.status_code, (400, 404, 409), rep.content)
        self.a_blanc()
        apres = self.releve()
        for sortie in avant:
            with self.subTest(sortie=sortie):
                self.assertEqual(apres[sortie], avant[sortie])
