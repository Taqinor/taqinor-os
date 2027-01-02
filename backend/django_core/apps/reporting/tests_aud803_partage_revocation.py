"""AUD803, puis décision du fondateur (02/01/2027, « Require login ») — le lien
d'un rapport envoyé ne s'ouvre qu'une fois connecté, pour un compte qui a le
droit de le lire ; il se coupe ; chaque lecture laisse une trace ; un ancien
lien à jeton répond 404."""
from django.contrib.auth import get_user_model
from django.core import signing
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import AccesRapportPartage, SavedReport
from .tests_f25_droits_destinataire import comptes_internes

URL = '/api/django/reporting/rapports-recus/{}/'


def api_de(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return client


class RapportRecuTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='AUD803 Co')
        self.patron, = comptes_internes(self.company, 'patron@aud803.ma')
        self.lecteur = self._responsable('lecteur', phone_number='0600000001')
        self.report = SavedReport.objects.create(
            company=self.company, owner=self.patron, name='Stock',
            target_kind='stock', canal='whatsapp',
            destinataires_whatsapp='+212600000001')
        self.url = URL.format(self.report.pk)

    def _responsable(self, nom, company=None, **champs):
        return get_user_model().objects.create_user(
            username=nom, password='x', company=company or self.company,
            role_legacy='responsable', **champs)

    def _statut(self, user):
        return api_de(user).get(self.url).status_code

    # ── Connexion exigée ────────────────────────────────────────────────────
    def test_sans_connexion_rien_ne_s_ouvre(self):
        reponse = APIClient().get(self.url)
        self.assertEqual(reponse.status_code, 401, reponse.content)
        self.assertNotIn(b'Stock', reponse.content)
        self.assertEqual(AccesRapportPartage.objects.count(), 0)

    def test_un_ancien_lien_a_jeton_repond_404_meme_connecte(self):
        jeton = signing.dumps(
            {'rapport': self.report.pk, 'comptes': [self.lecteur.pk]},
            salt='reporting.rapport_partage')
        ancien = f'/api/django/reporting/rapports-partages/{jeton}/'
        self.assertEqual(APIClient().get(ancien).status_code, 404)
        self.assertEqual(api_de(self.lecteur).get(ancien).status_code, 404)

    # ── Qui peut le lire ────────────────────────────────────────────────────
    def test_destinataire_auteur_et_administrateur_l_ouvrent(self):
        admin, = comptes_internes(self.company, 'admin@aud803.ma')
        for compte in (self.lecteur, self.patron, admin):
            with self.subTest(compte=compte.username):
                reponse = api_de(compte).get(self.url)
                self.assertEqual(reponse.status_code, 200, reponse.content[:200])
                self.assertIn('spreadsheetml', reponse['Content-Type'])

    def test_un_collegue_a_qui_le_message_est_transfere_ne_voit_rien(self):
        reponse = api_de(self._responsable('collegue')).get(self.url)
        inconnu = api_de(self.lecteur).get(URL.format(self.report.pk + 999))
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(reponse.json()['detail'], inconnu.json()['detail'])

    def test_un_destinataire_retire_ne_l_ouvre_plus(self):
        SavedReport.objects.filter(pk=self.report.pk).update(
            destinataires_whatsapp='')
        self.assertEqual(self._statut(self.lecteur), 404)

    def test_meme_numero_dans_une_autre_societe(self):
        voisin = self._responsable(
            'voisin', Company.objects.create(nom='Voisine'),
            phone_number='0600000001')
        self.assertEqual(self._statut(voisin), 404)

    def test_sans_droit_d_export_refuse(self):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Lecture', permissions=['reporting_voir'])
        lecteur = self._responsable('sans_export', phone_number='0600000002', role=role)
        SavedReport.objects.filter(pk=self.report.pk).update(
            destinataires_whatsapp='+212600000002')
        self.assertEqual(self._statut(lecteur), 403)

    # ── Coupure et trace ────────────────────────────────────────────────────
    def test_couper_le_lien_rend_404_a_tous(self):
        couper = f'/api/django/reporting/saved-reports/{self.report.pk}/couper-partage/'
        autre = self._responsable('apub41-b', Company.objects.create(nom='APUB41 B'))
        self.assertEqual(api_de(autre).post(couper).status_code, 404)
        self.assertEqual(self._statut(self.lecteur), 200)
        AccesRapportPartage.objects.all().delete()
        reponse = api_de(self.patron).post(couper)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.report.refresh_from_db()
        date = self.report.partage_revoque_le
        self.assertIsNotNone(date)
        self.assertEqual(self._statut(self.lecteur), 404)
        self.assertEqual(self._statut(self.patron), 404)
        self.assertEqual(AccesRapportPartage.objects.count(), 0)
        self.assertEqual(api_de(self.patron).post(couper).status_code, 200)
        self.report.refresh_from_db()
        self.assertEqual(self.report.partage_revoque_le, date)  # idempotent

    @override_settings(NUM_PROXIES=1)
    def test_chaque_lecture_laisse_une_trace(self):
        """APUB42 — l'IP tracée est le dernier saut de confiance."""
        api = api_de(self.lecteur)
        for _ in range(2):
            api.get(self.url, HTTP_X_FORWARDED_FOR='203.0.113.7, 10.0.0.1')
        traces = AccesRapportPartage.objects.filter(
            saved_report=self.report, company=self.company)
        self.assertEqual([t.ip for t in traces], ['10.0.0.1', '10.0.0.1'])
