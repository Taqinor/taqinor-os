"""D16 / D23 — envois programmés : période couverte, rapport vide, avis
d'échec, droit d'export, « Envoyer maintenant », rapport croisé."""
from datetime import date, datetime, timedelta, timezone
from unittest import mock
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.notifications.models import Notification
from apps.reporting import scheduled_reports as sr
from apps.reporting.envois_periodes import (
    Periode, periode_de_cadence, prochain_envoi, rythme_du_cron,
)
from apps.reporting.models import (
    EnvoiRapport, RapportAbonnement, RapportDefinition, SavedReport,
)
from apps.reporting.rapport_abonnements import executer_abonnement
from apps.roles.models import Role
from authentication.models import Company
from core.models import SavedQuery
from testkit.time import frozen
from apps.reporting.tests_aud803_partage_revocation import URL as URL_RECU, api_de
from apps.reporting.tests_f25_droits_destinataire import (
    comptes_internes, texte_xlsx,
)

User = get_user_model()
CASA = ZoneInfo('Africa/Casablanca')
#: Un lundi.
LUNDI = datetime(2027, 1, 4, 8, 0, tzinfo=CASA)
BASE = '/api/django/reporting/saved-reports/'


def prospects_sur(company, debut, fin):
    """Une piste créée par jour entre ``debut`` et ``fin`` : de quoi remplir la
    période couverte d'un envoi (D16 — un rapport vide ne part pas)."""
    jours = [debut + timedelta(days=i) for i in range((fin - debut).days + 1)]
    pistes = Lead.objects.bulk_create(
        [Lead(company=company, nom=f'Piste {jour}') for jour in jours])
    for piste, jour in zip(pistes, jours):
        piste.date_creation = datetime(
            jour.year, jour.month, jour.day, 12, tzinfo=CASA)
    Lead.objects.bulk_update(pistes, ['date_creation'])


class PeriodesTests(TestCase):
    def test_periode_close_selon_la_cadence(self):
        jour = date(2027, 1, 4)
        self.assertEqual(periode_de_cadence('daily', jour),
                         Periode(date(2027, 1, 3), date(2027, 1, 3)))
        self.assertEqual(periode_de_cadence('weekly', jour),
                         Periode(date(2026, 12, 28), date(2027, 1, 3)))
        self.assertEqual(periode_de_cadence('monthly', jour),
                         Periode(date(2026, 12, 1), date(2026, 12, 31)))
        self.assertEqual(Periode(None, jour).libelle(), 'au 04/01/2027')

    def test_prochain_envoi(self):
        rapport = SavedReport(schedule='weekly', heure_envoi=8)
        self.assertEqual(prochain_envoi(rapport, LUNDI + timedelta(days=1)),
                         LUNDI + timedelta(days=7))
        self.assertIsNone(prochain_envoi(SavedReport(schedule='none'), LUNDI))

    def test_prochain_envoi_sur_un_vrai_passage(self):
        """Passages à l'heure pile, de 6 h à 23 h."""
        libre, tot = SavedReport(schedule='weekly'), SavedReport(
            schedule='weekly', heure_envoi=2)
        for rapport, maintenant, attendu in (
                (libre, LUNDI.replace(minute=20), LUNDI.replace(hour=9)),
                (libre, LUNDI.replace(hour=23, minute=10),
                 LUNDI.replace(hour=6) + timedelta(days=7)),
                (tot, LUNDI.replace(hour=1), LUNDI.replace(hour=6))):
            self.assertEqual(prochain_envoi(rapport, maintenant), attendu)

    def test_rythme_d_un_ancien_envoi(self):
        self.assertEqual(rythme_du_cron('0 8 * * 1'), 'Chaque lundi à 8 h')
        self.assertEqual(rythme_du_cron('*/5 * * * *'), 'Rythme personnalisé')


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    ANYMAIL={'SENDINBLUE_API_KEY': 'test-key'})
class EnvoisTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(nom='D16 SA', slug='d16-sa')
        self.patron = User.objects.create_user(
            username='d16_patron', password='x', company=self.company,
            role_legacy='admin', email='patron@d16.ma')
        comptes_internes(self.company, 'compta@cabinet.ma')

    def _compte(self, nom, permissions, **kw):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=permissions)
        return User.objects.create_user(
            username=f'd16_{nom}', password='x', company=self.company,
            role=role, email=f'{nom}@d16.ma', **kw)

    def _rapport(self, **kw):
        return SavedReport.objects.create(**{
            'company': self.company, 'owner': self.patron, 'name': 'Ventes',
            'target_kind': 'sales', 'schedule': 'weekly',
            'recipients': 'compta@cabinet.ma', **kw})

    def _piste(self, jour):
        piste = Lead.objects.create(company=self.company, nom='P')
        Lead.objects.filter(pk=piste.pk).update(
            date_creation=datetime(jour.year, jour.month, jour.day, 12,
                                   tzinfo=CASA))

    def _passer(self, quand=LUNDI):
        with frozen(quand.astimezone(timezone.utc)), mock.patch.object(
                sr, '_casablanca_now', return_value=quand):
            return sr.email_saved_reports()

    def _client(self, user):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return client

    def test_la_periode_est_ecrite_dans_l_objet_le_message_et_l_historique(self):
        self._piste(date(2026, 12, 30))
        rapport = self._rapport()
        self.assertEqual(self._passer(), 1)
        message = mail.outbox[0]
        self.assertIn('du 28/12/2026 au 03/01/2027', message.subject)
        self.assertIn('du 28/12/2026 au 03/01/2027', message.body)
        envoi = EnvoiRapport.objects.get(saved_report=rapport)
        self.assertEqual((envoi.periode_du, envoi.periode_au),
                         (date(2026, 12, 28), date(2027, 1, 3)))

    def test_rapport_vide_ne_part_pas(self):
        self._piste(date(2026, 12, 1))  # hors de la semaine couverte
        rapport = self._rapport()
        self.assertEqual(self._passer(), 0)
        self.assertEqual(mail.outbox, [])
        envoi = EnvoiRapport.objects.get(saved_report=rapport)
        self.assertEqual((envoi.statut, envoi.erreur),
                         ('rien_a_envoyer', sr.MOTIF_RIEN))
        self.assertFalse(Notification.objects.filter(
            recipient=self.patron).exists())
        self.assertEqual(self._passer(LUNDI + timedelta(hours=1)), 0)
        self.assertEqual(EnvoiRapport.objects.count(), 1)

    def test_un_seul_avis_par_envoi_en_echec(self):
        self._compte('un', ['reporting_voir'])
        self._compte('deux', ['reporting_voir'])
        self._rapport(target_kind='dashboard', cible_id=999999,
                      recipients='un@d16.ma, deux@d16.ma')
        self._passer()
        avis = Notification.objects.filter(recipient=self.patron)
        self.assertEqual(avis.count(), 1)
        self.assertIn('Ventes', avis.get().title)
        self.assertIn(sr.MOTIF_RENDU, avis.get().body)

    def test_sans_droit_d_export_aucun_fichier(self):
        self._piste(date(2026, 12, 30))
        self._compte('lecteur', ['reporting_voir', 'ventes_voir', 'crm_voir'],
                     role_legacy='responsable')
        rapport = self._rapport(recipients='lecteur@d16.ma')
        self.assertEqual(self._passer(), 0)
        self.assertEqual(mail.outbox, [])
        envoi = EnvoiRapport.objects.get(saved_report=rapport)
        self.assertEqual(envoi.statut, 'echec')
        self.assertIn(envoi.erreur,
                      (sr.MOTIF_SANS_EXPORT, sr.MOTIF_SANS_DROIT))

    def test_proprietaire_qui_a_perdu_l_export(self):
        self._piste(date(2026, 12, 30))
        auteur = self._compte('auteur', ['reporting_voir', 'ventes_voir'],
                              role_legacy='responsable')
        rapport = self._rapport(owner=auteur)
        self.assertEqual(self._passer(), 0)
        self.assertEqual(mail.outbox, [])
        envoi = EnvoiRapport.objects.get(saved_report=rapport)
        self.assertEqual(envoi.erreur, sr.MOTIF_PROPRIETAIRE_SANS_EXPORT)

    def test_envoyer_maintenant_ne_decale_pas_la_cadence(self):
        self._piste(date(2026, 12, 30))
        rapport = self._rapport(schedule='monthly', jour_du_mois=4)
        client = self._client(self.patron)
        url = f'{BASE}{rapport.pk}/envoyer-maintenant/'
        with mock.patch('apps.reporting.saved_reports_api._casablanca_now',
                        return_value=LUNDI):
            reponse = client.post(url)
            self.assertEqual(reponse.status_code, 200, reponse.data)
            self.assertEqual(client.post(url).status_code, 409)
        self.assertEqual(reponse.data['envois'][0]['statut'], 'envoye')
        rapport.refresh_from_db()
        self.assertIsNone(rapport.last_sent_at)
        self.assertEqual(len(mail.outbox), 1)
        # La cadence du jour part quand même.
        self.assertEqual(self._passer(), 1)
        self.assertEqual(len(mail.outbox), 2)

    def test_repris_le_lendemain_garde_son_mois(self):
        fevrier = datetime(2027, 2, 28, 23, 0, tzinfo=CASA)
        rapport = self._rapport(schedule='monthly', jour_du_mois=28)
        with mock.patch.object(sr, '_diffuser_sur_le_canal', return_value=True):
            sr.diffuser(rapport, fevrier + timedelta(hours=7), [])
        self.assertEqual(rapport.periode_envoi.au, date(2027, 1, 31))
        rapport.last_sent_at = fevrier + timedelta(hours=7)
        self.assertFalse(sr._deja_envoye_ce_mois(
            rapport, datetime(2027, 3, 28, 6, 0, tzinfo=CASA)))

    def test_ancien_abonnement_d_un_proprietaire_sans_export(self):
        perdu = self._compte('perdu', ['crm_voir', 'reporting_voir'])
        abonnement = RapportAbonnement.objects.create(
            company=self.company, cron='0 8 * * 1',
            destinataires=['compta@cabinet.ma'],
            rapport_def=RapportDefinition.objects.create(
                company=self.company, owner=perdu, titre='Vieux',
                dataset='crm_leads', spec={'select': ['nom']}))
        self._piste(date(2026, 12, 30))
        self.assertEqual(executer_abonnement(abonnement, LUNDI), 'erreur')
        self.assertEqual(mail.outbox, [])
        # D16 — l'auteur est prévenu, comme pour un envoi programmé.
        avis = Notification.objects.get(recipient=perdu)
        self.assertIn('Vieux', avis.title)
        self.assertIn(sr.MOTIF_PROPRIETAIRE_SANS_EXPORT, avis.body)

    def test_adresse_sans_compte_actif_refusee_a_l_enregistrement(self):
        self._compte('parti', ['reporting_voir'], is_active=False)
        User.objects.create_user(
            username='d16_client', password='x', company=self.company,
            email='client@d16.ma', portee='client')
        User.objects.create_user(
            username='d16_voisin', password='x', email='voisin@autre.ma',
            company=Company.objects.create(nom='Voisine'))
        client = self._client(self.patron)
        corps = {'name': 'V', 'target_kind': 'sales', 'schedule': 'weekly'}
        rapport = self._rapport()
        for adresse in ('dehors@gmail.com', 'parti@d16.ma', 'client@d16.ma',
                        'voisin@autre.ma'):
            with self.subTest(adresse=adresse):
                liste = f'patron@d16.ma, {adresse}'
                cree = client.post(
                    BASE, {**corps, 'recipients': liste}, format='json')
                self.assertEqual(cree.status_code, 404, cree.data)
                self.assertIn(adresse, str(cree.data['recipients']))
                self.assertNotIn('patron', str(cree.data['recipients']))
                change = client.patch(
                    f'{BASE}{rapport.pk}/', {'recipients': liste}, format='json')
                self.assertEqual(change.status_code, 409, change.data)
        self.assertEqual(SavedReport.objects.count(), 1)
        # Une liste ancienne, inchangée, ne bloque pas un autre réglage.
        SavedReport.objects.update(recipients='dehors@gmail.com')
        renomme = client.patch(f'{BASE}{rapport.pk}/', {
            'name': 'W', 'recipients': 'dehors@gmail.com'}, format='json')
        self.assertEqual(renomme.status_code, 200, renomme.data)

    def test_lien_whatsapp_ouvre_la_periode_de_l_historique(self):
        rapport = self._rapport(canal='whatsapp')
        EnvoiRapport.objects.create(
            company=self.company, saved_report=rapport, canal='whatsapp',
            statut='envoye', periode_du=date(2026, 12, 28),
            periode_au=date(2027, 1, 3))
        self._piste(date(2026, 11, 2))
        url = URL_RECU.format(rapport.pk)
        self.assertEqual(api_de(self.patron).get(url).status_code, 404)
        self._piste(date(2026, 12, 30))
        reponse = api_de(self.patron).get(url)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse['X-Rapport'], 'Ventes')

    def _whatsapp(self, rapport, quand=LUNDI, accepte=True):
        """``(envois, {numéro: lien})`` d'un passage, canal armé."""
        recus = {}

        def envoi(company, *, recipient, body, **_):
            recus[recipient] = body.rsplit(' : ', 1)[1]
            return {'provider': 'bsp' if accepte else 'manual'}
        with mock.patch('apps.notifications.services.whatsapp_bsp_actif',
                        return_value=True), mock.patch(
                'apps.notifications.services.send_whatsapp_campaign_message',
                envoi):
            return self._passer(quand), recus

    def _historique(self, rapport):
        return {e.destinataires: (e.statut, e.erreur)
                for e in EnvoiRapport.objects.filter(saved_report=rapport)}

    def test_whatsapp_chaque_lien_s_ouvre_avec_les_droits_du_lecteur(self):
        droits = ['crm_voir', 'crm_export', 'ventes_voir', 'reporting_voir',
                  'reporting_export', 'records_scope_soi']
        borne = self._compte('borne', droits, phone_number='0612345678')
        User.objects.filter(pk=self.patron.pk).update(phone_number='0611111111')
        autre = self._compte('autre', droits)
        for nom, owner in (('A lui', borne), ('A autrui', autre)):
            piste = Lead.objects.create(
                company=self.company, nom=nom, owner=owner)
            Lead.objects.filter(pk=piste.pk).update(date_creation=datetime(
                2026, 12, 30, 12, tzinfo=CASA))
        requete = SavedQuery.objects.create(
            company=self.company, titre='Pistes', dataset='crm_leads',
            spec={'select': ['nom']})
        rapport = self._rapport(
            canal='whatsapp', target_kind='query', cible_id=requete.pk,
            recipients='', destinataires_whatsapp='+212 6 12 34 56 78, 0611111111')
        envois, liens = self._whatsapp(rapport)
        self.assertEqual(envois, 1)
        self.assertEqual(self._historique(rapport), {
            '+212 6 12 34 56 78': ('envoye', ''), '0611111111': ('envoye', '')})
        # Le MÊME lien pour tous : c'est le compte connecté qui borne le contenu.
        self.assertEqual(
            {lien.split('/reporting/')[1] for lien in liens.values()},
            {f'rapport-recu/{rapport.pk}'})
        url = URL_RECU.format(rapport.pk)
        self.assertEqual(APIClient().get(url).status_code, 401)
        sien = texte_xlsx(api_de(borne).get(url).content)
        self.assertIn('A lui', sien)
        self.assertNotIn('A autrui', sien)
        self.assertIn('A autrui', texte_xlsx(api_de(self.patron).get(url).content))
        self.assertEqual(api_de(autre).get(url).status_code, 404)  # pas destinataire
        # Droits relus à l'OUVERTURE : export retiré, puis compte désactivé.
        borne.role.permissions = ['crm_voir', 'reporting_voir']
        borne.role.save()
        self.assertEqual(api_de(borne).get(url).status_code, 403)
        borne.role.permissions = droits
        borne.role.save()
        self.assertEqual(api_de(borne).get(url).status_code, 200)
        api = api_de(borne)
        User.objects.filter(pk=borne.pk).update(is_active=False)
        self.assertEqual(api.get(url).status_code, 401)

    def test_whatsapp_numero_sans_compte_ne_recoit_rien(self):
        self._piste(date(2026, 12, 30))
        self._compte('parti', ['reporting_voir'], phone_number='0622222222',
                     is_active=False)
        self._compte('lecteur', ['reporting_voir', 'ventes_voir', 'crm_voir'],
                     role_legacy='responsable', phone_number='0633333333')
        User.objects.create_user(
            username='d16_voisin', password='x', phone_number='0644444444',
            company=Company.objects.create(nom='Voisine'))
        rapport = self._rapport(
            canal='whatsapp', recipients='', destinataires_whatsapp=(
                '+33612345678, 0622222222, 0633333333, 0644444444'))
        self.assertEqual(self._whatsapp(rapport), (0, {}))
        lu = self._historique(rapport)
        self.assertEqual(lu['+33612345678'], ('echec', sr.MOTIF_NUMERO_INCONNU))
        self.assertEqual(lu['0644444444'], ('echec', sr.MOTIF_NUMERO_INCONNU))
        self.assertEqual(lu['0622222222'], ('echec', sr.MOTIF_DESACTIVE))
        self.assertEqual(lu['0633333333'][0], 'echec')
        self.assertEqual(Notification.objects.filter(
            recipient=self.patron).count(), 1)

    def test_whatsapp_numero_refuse_a_l_enregistrement(self):
        self._compte('tel', ['reporting_voir'], phone_number='0612345678')
        client = self._client(self.patron)
        corps = {'name': 'V', 'target_kind': 'sales', 'schedule': 'weekly',
                 'canal': 'whatsapp'}
        refus = client.post(BASE, {
            **corps, 'destinataires_whatsapp': '0612345678, +212699999999'},
            format='json')
        self.assertEqual(refus.status_code, 404, refus.data)
        self.assertEqual(
            str(refus.data['destinataires_whatsapp'][0]),
            'Aucun compte actif de votre société avec ce numéro : +212699999999.')
        cree = client.post(BASE, {
            **corps, 'destinataires_whatsapp': '+212612345678'}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        change = client.patch(
            f"{BASE}{cree.data['id']}/",
            {'destinataires_whatsapp': '+212699999999'}, format='json')
        self.assertEqual(change.status_code, 409, change.data)
        self.assertIn('0612345678', [
            c['telephone'] for c in client.get(f'{BASE}destinataires/').data])

    def test_whatsapp_refus_du_fournisseur_et_rapport_vide(self):
        User.objects.filter(pk=self.patron.pk).update(phone_number='0611111111')
        rapport = self._rapport(canal='whatsapp', recipients='',
                                destinataires_whatsapp='0611111111')
        self.assertEqual(self._whatsapp(rapport), (0, {}))
        self.assertEqual(self._historique(rapport)['0611111111'],
                         ('rien_a_envoyer', sr.MOTIF_RIEN))
        EnvoiRapport.objects.all().delete()
        self._piste(date(2026, 12, 30))
        self.assertEqual(self._whatsapp(rapport, accepte=False)[0], 0)
        self.assertEqual(self._historique(rapport)['0611111111'],
                         ('echec', sr.MOTIF_WHATSAPP))

    def test_modifier_reserve_au_proprietaire_ou_admin(self):
        autre = self._compte('soi', [
            'crm_voir', 'crm_modifier', 'ventes_voir', 'reporting_voir',
            'reporting_export', 'records_scope_soi'])
        rapport = self._rapport()
        client, url = self._client(autre), f'{BASE}{rapport.pk}/'
        refus = client.patch(url, {'recipients': autre.email}, format='json')
        self.assertEqual(refus.status_code, 403, refus.data)
        self.assertIn('créé ce rapport', str(refus.data['detail']))
        rapport.refresh_from_db()
        self.assertEqual(rapport.recipients, 'compta@cabinet.ma')
        epingle = client.patch(url, {'pinned': True}, format='json')
        self.assertEqual(epingle.status_code, 200, epingle.data)
        admin = self._client(self.patron).patch(url, {'name': 'V'}, format='json')
        self.assertEqual(admin.status_code, 200, admin.data)

    def test_supprimer_reserve_au_proprietaire_ou_admin(self):
        """R1 — même règle que modifier : ni le rapport ni son historique."""
        autre = self._compte('resp_suppr', [
            'crm_voir', 'crm_modifier', 'ventes_voir', 'reporting_voir',
            'reporting_export'])
        rapport = self._rapport()
        EnvoiRapport.objects.create(
            company=self.company, saved_report=rapport, canal='email',
            statut='envoye')
        refus = self._client(autre).delete(f'{BASE}{rapport.pk}/')
        self.assertEqual(refus.status_code, 403, refus.data)
        self.assertIn('créé ce rapport', str(refus.data['detail']))
        self.assertEqual(rapport.envois.count(), 1)
        sien = self._rapport(owner=autre)
        self.assertEqual(
            self._client(autre).delete(f'{BASE}{sien.pk}/').status_code, 204)
        self.assertEqual(
            self._client(self.patron).delete(f'{BASE}{rapport.pk}/').status_code, 204)

    def test_la_liste_dit_qui_peut_modifier_et_envoyer(self):
        """R1 — l'écran n'offre que les gestes que le serveur accepte."""
        avec = self._compte('avec', ['crm_modifier', 'reporting_voir', 'reporting_export'])
        sans = self._compte('sans', ['crm_modifier', 'reporting_voir'])
        for qui, proprietaire, attendu in (
                (self.patron, avec, (True, True)),
                (avec, avec, (True, True)),
                (avec, self.patron, (False, False)),
                (sans, sans, (True, False))):
            rapport = self._rapport(owner=proprietaire)
            lu = self._client(qui).get(f'{BASE}{rapport.pk}/').data
            self.assertEqual(
                (lu['peut_modifier'], lu['peut_envoyer']), attendu, qui.username)

    def test_l_historique_suit_la_regle_des_boutons(self):
        """Droits — liste et détail : ses propres envois, tous pour un administrateur."""
        droits = ['crm_voir', 'crm_modifier', 'ventes_voir', 'installation_voir',
                  'reporting_voir', 'reporting_export']
        commercial, technicien = (self._compte(n, droits) for n in ('com', 'tech'))
        directeur = self._compte('dir', [*droits, 'roles_gerer'])
        envois = {}
        for qui in (self.patron, commercial):
            rapport = self._rapport(owner=qui)
            envois[qui] = EnvoiRapport.objects.create(
                company=self.company, saved_report=rapport, canal='email',
                statut='echec', destinataires=['compta@cabinet.ma'], erreur='Refus.')
            definition = RapportDefinition.objects.create(
                company=self.company, owner=qui, titre=f'Ancien {qui.pk}',
                dataset='crm_leads', spec={}, partage='societe')
            RapportAbonnement.objects.create(
                company=self.company, rapport_def=definition, cron='0 8 * * 1',
                destinataires=['compta@cabinet.ma'])
        url = '/api/django/reporting/envois-rapports/'
        for qui, vus in ((technicien, []), (commercial, [commercial]),
                         (directeur, [self.patron, commercial]),
                         (self.patron, [self.patron, commercial])):
            client = self._client(qui)
            with self.subTest(qui=qui.username):
                liste = client.get(url)
                self.assertEqual(liste.status_code, 200, liste.data)
                self.assertEqual({e['id'] for e in liste.data['results']},
                                 {envois[v].pk for v in vus})
                self.assertEqual(len(client.get(f'{BASE}anciens/').data), len(vus))
                for auteur, envoi in envois.items():
                    self.assertEqual(client.get(f'{url}{envoi.pk}/').status_code,
                                     200 if auteur in vus else 404)
                    lu = client.get(f'{BASE}{envoi.saved_report_id}/').data
                    self.assertIs(lu['dernier_envoi'] is not None, auteur in vus)

    def test_l_apercu_dit_si_whatsapp_est_configure(self):
        """R7 — chaque canal annonce SON réglage, pas celui de l'e-mail."""
        for arme in (True, False):
            with mock.patch('apps.notifications.services.whatsapp_bsp_actif',
                            return_value=arme):
                lu = self._client(self.patron).get(f'{BASE}apercu/', {
                    'target_kind': 'sales', 'schedule': 'weekly'}).data
            self.assertIs(lu['whatsapp_configure'], arme)

    def test_envoyer_maintenant_reserve_au_proprietaire_ou_admin(self):
        autre = self._compte('resp', ['reporting_voir', 'reporting_export'],
                             role_legacy='responsable')
        rapport = self._rapport()
        reponse = self._client(autre).post(
            f'{BASE}{rapport.pk}/envoyer-maintenant/')
        self.assertEqual(reponse.status_code, 403, reponse.data)

    def test_la_liste_donne_prochain_et_dernier_envoi(self):
        rapport = self._rapport()
        self._passer()  # rien à envoyer
        with frozen(LUNDI.astimezone(timezone.utc)), \
                mock.patch('apps.reporting.saved_reports_api._casablanca_now',
                           return_value=LUNDI):
            donnees = self._client(self.patron).get(
                f'{BASE}{rapport.pk}/').data
        self.assertTrue(donnees['prochain_envoi'].startswith('2027-01-11'))
        self.assertEqual(donnees['periode_prochaine'],
                         {'du': date(2027, 1, 4), 'au': date(2027, 1, 10)})
        self.assertEqual(donnees['dernier_envoi']['statut'], 'rien_a_envoyer')
        self.assertTrue(donnees['email_configure'])

    def test_rapport_croise_filtre_sur_le_mois_ecoule(self):
        definition = RapportDefinition.objects.create(
            company=self.company, owner=self.patron, titre='Pistes par ville',
            dataset='crm_leads', spec={'select': ['nom', 'mois_creation']})
        client = self._client(self.patron)
        reponse = client.post(BASE, {
            'name': 'Croisé', 'target_kind': 'rapport',
            'cible_id': definition.pk, 'schedule': 'monthly',
            'jour_du_mois': 4, 'recipients': 'compta@cabinet.ma'},
            format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self._piste(date(2026, 11, 10))
        self.assertEqual(self._passer(), 0)  # rien en décembre
        EnvoiRapport.objects.all().delete()
        self._piste(date(2026, 12, 10))
        self.assertEqual(self._passer(), 1)
        self.assertIn('du 01/12/2026 au 31/12/2026', mail.outbox[0].subject)

    def test_les_anciens_abonnements_sont_lus_seulement(self):
        definition = RapportDefinition.objects.create(
            company=self.company, owner=self.patron, titre='Ancien',
            dataset='crm_leads', spec={})
        RapportAbonnement.objects.create(
            company=self.company, rapport_def=definition, cron='0 8 * * 1',
            destinataires=['compta@cabinet.ma'])
        client = self._client(self.patron)
        reponse = client.get(f'{BASE}anciens/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data[0]['rythme'], 'Chaque lundi à 8 h')
        self.assertEqual(client.post(f'{BASE}anciens/').status_code, 405)

    def test_apercu_du_premier_envoi_et_collegues(self):
        client = self._client(self.patron)
        with mock.patch('apps.reporting.saved_reports_api._casablanca_now',
                        return_value=LUNDI):
            reponse = client.get(f'{BASE}apercu/', {
                'target_kind': 'sales', 'schedule': 'weekly', 'heure_envoi': 9})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['prochain_envoi'].startswith(
            '2027-01-04T09'))
        self.assertEqual(reponse.data['periode_du'], date(2026, 12, 28))
        refus = client.get(f'{BASE}apercu/', {
            'target_kind': 'sales', 'schedule': 'daily', 'heure_envoi': 30})
        self.assertEqual(refus.status_code, 400)
        self.assertIn('Heure entre 0 et 23.', str(refus.data))
        User.objects.create_user(
            username='ext', password='x', email='ext@autre.ma',
            company=Company.objects.create(nom='Autre'))
        adresses = [c['email'] for c in
                    client.get(f'{BASE}destinataires/').data]
        self.assertIn(self.patron.email, adresses)
        self.assertNotIn('ext@autre.ma', adresses)
