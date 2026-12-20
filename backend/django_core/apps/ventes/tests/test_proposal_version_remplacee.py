"""QJR536 (Groupe QJR5, contrat QJR501) — le lien public d'une version
REMPLACÉE le dit : ``remplace_par = {reference, url}`` ; ``url`` n'est servie
que si la version en vigueur a été ENVOYÉE et porte un lien valide ; une
version d'une AUTRE société n'est jamais suivie ; le statut n'est jamais
modifié et le jeton de v1 ne sert jamais le contenu de v2.

PACT10 — les formes attendues viennent de l'échantillon COMMITTÉ
``contract_samples/proposal_data.json`` (fragments
``exemple_remplace_par_envoye`` / ``exemple_remplace_par_brouillon``).

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_proposal_version_remplacee"
"""
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis, ShareLink
from apps.ventes.public.noyau import LINK_EXPIRED_MESSAGE
from authentication.models import Company

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')
CONTRAT = json.loads((Path(__file__).resolve().parent.parent
                      / 'contract_samples' / 'proposal_data.json')
                     .read_text(encoding='utf-8'))


@override_settings(CACHES={'default': {
    'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class SocleQJR536(TestCase):
    """Société, client, produits et fabrique de devis communs aux deux
    classes (aucun test ici)."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='QJR536 Co', slug='qjr536-co')
        self.user = User.objects.create_user(
            username='qjr536_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='QJR536',
            email='qjr536@example.test', telephone='+212600005360')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='QJR536-PV', prix_vente=Decimal('1000'),
            prix_achat=Decimal('700'), quantite_stock=100)
        # Un devis sans onduleur n'a aucune option servable : la proposition
        # publique (format à options) le refuse (builder, règle de sécurité).
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 5kW',
            sku='QJR536-OND', prix_vente=Decimal('3000'),
            prix_achat=Decimal('2000'), quantite_stock=100)
        self.n = 0

    def _devis(self, statut=Devis.Statut.ENVOYE, company=None, client=None,
               note=''):
        self.n += 1
        devis = Devis.objects.create(
            company=company or self.company,
            reference=f'DEV-{MONTH}-536{self.n}',
            client=client or self.client_obj, statut=statut,
            taux_tva=Decimal('20'), created_by=self.user, note=note)
        LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation=self.produit.nom,
            quantite=Decimal('10'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        LigneDevis.objects.create(
            devis=devis, produit=self.onduleur,
            designation=self.onduleur.nom, quantite=Decimal('1'),
            prix_unitaire=Decimal('3000'), remise=Decimal('0'))
        return devis

    @staticmethod
    def _remplacer(v1, v2):
        Devis.objects.filter(pk=v1.pk).update(
            is_active=False, superseded_by=v2)
        v1.refresh_from_db()



@override_settings(CACHES={'default': {
    'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class ProposalVersionRemplacee(SocleQJR536):

    def _payload(self, devis):
        lien = ShareLink.for_devis(devis)
        r = APIClient().get(f'/api/django/ventes/proposal/{lien.token}/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_devis_non_remplace_null(self):
        v1 = self._devis(note='Pose prévue en mars.')
        data = self._payload(v1)
        self.assertIsNone(data['remplace_par'])
        self.assertEqual(data['note_client'], 'Pose prévue en mars.')

    def test_v2_brouillon_url_null(self):
        attendu = CONTRAT['exemple_remplace_par_brouillon']['remplace_par']
        v1 = self._devis()
        v2 = self._devis(Devis.Statut.BROUILLON)
        self._remplacer(v1, v2)
        data = self._payload(v1)
        self.assertEqual(set(data['remplace_par']), set(attendu))
        self.assertEqual(data['remplace_par'],
                         {'reference': v2.reference, 'url': None,
                          'en_preparation': True})
        # Le jeton de v1 sert v1 (lien, pas redirection) ; statut intact.
        self.assertEqual(data['reference'], v1.reference)
        v1.refresh_from_db()
        self.assertEqual(v1.statut, Devis.Statut.ENVOYE)

    def test_v2_envoyee_avec_lien_url(self):
        attendu = CONTRAT['exemple_remplace_par_envoye']['remplace_par']
        v1 = self._devis()
        v2 = self._devis(Devis.Statut.ENVOYE)
        lien_v2 = ShareLink.for_devis(v2)
        self._remplacer(v1, v2)
        data = self._payload(v1)
        self.assertEqual(set(data['remplace_par']), set(attendu))
        self.assertEqual(data['remplace_par']['reference'], v2.reference)
        self.assertTrue(data['remplace_par']['url'].startswith('/proposition/'))
        self.assertTrue(data['remplace_par']['url'].endswith(lien_v2.token))
        self.assertEqual(data['reference'], v1.reference)

    def test_v2_envoyee_sans_lien_url_null(self):
        """Aucun lien n'est CRÉÉ par la lecture publique."""
        v1 = self._devis()
        v2 = self._devis(Devis.Statut.ENVOYE)
        self._remplacer(v1, v2)
        data = self._payload(v1)
        self.assertEqual(data['remplace_par'],
                         {'reference': v2.reference, 'url': None,
                          'en_preparation': False})
        self.assertFalse(ShareLink.objects.filter(devis=v2).exists())

    def test_chaine_suivie_jusqu_a_la_derniere_version(self):
        v1 = self._devis()
        v2 = self._devis()
        v3 = self._devis(Devis.Statut.BROUILLON)
        self._remplacer(v1, v2)
        self._remplacer(v2, v3)
        data = self._payload(v1)
        self.assertEqual(data['remplace_par']['reference'], v3.reference)

    def test_v2_d_une_autre_societe_jamais_suivie(self):
        autre = Company.objects.create(nom='Autre', slug='qjr536-autre')
        client_autre = Client.objects.create(
            company=autre, nom='X', prenom='Y', telephone='+212600005369')
        v1 = self._devis()
        etranger = self._devis(Devis.Statut.ENVOYE, company=autre,
                               client=client_autre)
        ShareLink.for_devis(etranger)
        self._remplacer(v1, etranger)
        data = self._payload(v1)
        self.assertIsNone(data['remplace_par'])


EN_PREPARATION = 'Une nouvelle version de ce devis est en préparation.'


@override_settings(CACHES={'default': {
    'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class LienLisiblePendantLaRevision(SocleQJR536):
    """Décision de Reda du 20/12/2026 — « Réviser » ne coupe plus le lien du
    client. Tant que la V2 est un brouillon, le lien de la V1 se LIT (page et
    PDF, chiffres inchangés) sans aucune signature possible ; la V2 envoyée
    ferme le lien de la V1 (même refus qu'une révocation) ; la V2 supprimée ou
    archivée rend la V1 telle qu'avant. Tout passe par l'API réelle.

    Mutants joués : révoquer à la révision ⇒ les ``test_1_*`` et ``test_3_*``
    échouent ; retirer ``refus_en_preparation`` de ``proposal_request_otp`` ⇒
    ``test_1_code_*`` échoue ; débrancher ``on_devis_sent`` ⇒ ``test_2_*``
    échoue ; retirer ``is_active=True`` du filtre des relances ou la garde
    « accepté » de ``revoquer_en_fin_de_vie`` ⇒ le ``test_4_*`` concerné
    échoue."""

    def setUp(self):
        super().setUp()
        from rest_framework_simplejwt.tokens import AccessToken
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.v1 = self._devis()
        Devis.objects.filter(pk=self.v1.pk).update(date_envoi=timezone.now())
        self.lien = ShareLink.for_devis(self.v1)

    def _public(self, suffixe='', methode='get', corps=None):
        url = f'/api/django/ventes/proposal/{self.lien.token}/{suffixe}'
        if methode == 'post':
            return APIClient().post(url, corps or {}, format='json')
        return APIClient().get(url)

    def _admin(self):
        """Seul un rôle à droit ``ventes_supprimer`` supprime un brouillon."""
        from rest_framework_simplejwt.tokens import AccessToken
        admin = User.objects.create_user(
            username='qjr536_admin', password='x', role_legacy='admin',
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(admin)}')
        return api

    def _reviser(self):
        with self.captureOnCommitCallbacks(execute=True):
            r = self.api.post(
                f'/api/django/ventes/devis/{self.v1.pk}/reviser/', {},
                format='json')
        self.assertIn(r.status_code, (200, 201), r.content)
        self.v1.refresh_from_db()
        return Devis.objects.get(pk=self.v1.superseded_by_id)

    def test_1_v2_brouillon_page_et_pdf_lisibles_sans_signature(self):
        avant = self._public().data
        v2 = self._reviser()
        self.assertEqual(v2.statut, Devis.Statut.BROUILLON)
        r = self._public()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['reference'], self.v1.reference)
        self.assertEqual(r.data['remplace_par'], {
            'reference': v2.reference, 'url': None, 'en_preparation': True})
        # Chiffres inchangés ; rien de signable n'est servi.
        self.assertEqual(r.data['quote'], avant['quote'])
        self.assertIsNone(r.data.get('empreinte_contenu'))
        self.assertNotIn('prix_achat', r.content.decode())
        # Le PDF est rendu par le moteur pour la V1 elle-même (stockage seul
        # neutralisé : aucun MinIO en test).
        from unittest.mock import patch
        with patch('apps.ventes.public_views.download_pdf',
                   return_value=b'%PDF-V1'), \
                patch('apps.ventes.public_views.generate_premium_devis_pdf',
                      return_value='devis/v1.pdf') as rendu:
            pdf = self._public('pdf/')
            self.assertEqual(pdf.status_code, 200)
        self.assertEqual(rendu.call_args.args[0], self.v1.pk)
        self.lien.refresh_from_db()
        self.assertIsNone(self.lien.revoque_le)

    def test_1_signature_refusee_par_tous_les_chemins(self):
        self._reviser()
        accepte = self._public('accept/', 'post', {
            'nom': 'Client QJR536', 'accepte_cgv': True,
            'empreinte_contenu': 'x' * 64, 'otp_code': '123456'})
        self.assertEqual(accepte.status_code, 409, accepte.content)
        self.assertEqual(accepte.data['detail'], EN_PREPARATION)
        bureau = self.api.post(
            f'/api/django/ventes/devis/{self.v1.pk}/accepter/', {},
            format='json')
        self.assertEqual(bureau.status_code, 409, bureau.content)
        self.v1.refresh_from_db()
        self.assertEqual(self.v1.statut, Devis.Statut.ENVOYE)

    def test_1_code_de_signature_jamais_envoye(self):
        self._reviser()
        r = self._public('otp/', 'post')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.data['detail'], EN_PREPARATION)

    def test_2_v2_envoyee_ferme_le_lien_de_la_v1(self):
        v2 = self._reviser()
        r = self.api.post(f'/api/django/ventes/devis/{v2.pk}/share-link/',
                          {'envoi': True}, format='json')
        self.assertIn(r.status_code, (200, 201), r.content)
        v2.refresh_from_db()
        self.assertEqual(v2.statut, Devis.Statut.ENVOYE)
        r = self._public()
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.data['detail'], LINK_EXPIRED_MESSAGE)
        self.assertEqual(self._public('pdf/').status_code, 404)
        self.lien.refresh_from_db()
        self.assertIsNotNone(self.lien.revoque_le)

    def _v1_comme_avant(self, avant):
        self.v1.refresh_from_db()
        self.assertTrue(self.v1.is_active)
        r = self._public()
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIsNone(r.data['remplace_par'])
        self.assertEqual(r.data.get('empreinte_contenu'),
                         avant.get('empreinte_contenu'))
        self.assertEqual(r.data['quote'], avant['quote'])

    def test_3_v2_supprimee_v1_comme_avant(self):
        avant = self._public().data
        v2 = self._reviser()
        r = self._admin().delete(f'/api/django/ventes/devis/{v2.pk}/')
        self.assertEqual(r.status_code, 204, r.content)
        self._v1_comme_avant(avant)

    def test_3_v2_archivee_v1_comme_avant(self):
        avant = self._public().data
        v2 = self._reviser()
        r = self.api.patch(f'/api/django/ventes/devis/{v2.pk}/',
                           {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self._v1_comme_avant(avant)

    def test_4_lien_deja_revoque_ne_se_rouvre_pas(self):
        self.lien.revoque_le = timezone.now()
        self.lien.save(update_fields=['revoque_le'])
        v2 = self._reviser()
        self.assertEqual(self._public().status_code, 404)
        r = self._admin().delete(f'/api/django/ventes/devis/{v2.pk}/')
        self.assertEqual(r.status_code, 204, r.content)
        self.assertEqual(self._public().status_code, 404)

    def test_4_aucune_relance_pendant_la_revision(self):
        from datetime import timedelta
        from unittest.mock import patch
        from apps.ventes.models import DevisNudgeLog
        from apps.ventes.services import send_devis_followup_nudges
        Devis.objects.filter(pk=self.v1.pk).update(
            date_envoi=timezone.now() - timedelta(days=3))
        self._reviser()
        with patch('apps.ventes.email_service.is_email_configured',
                   return_value=True):
            send_devis_followup_nudges()
        self.assertFalse(DevisNudgeLog.objects.filter(devis=self.v1).exists())

    def test_4_v1_acceptee_garde_son_lien_apres_envoi_de_la_v2(self):
        Devis.objects.filter(pk=self.v1.pk).update(
            statut=Devis.Statut.ACCEPTE)
        from apps.ventes.domain.suivi import on_devis_sent
        v2 = self._devis()
        Devis.objects.filter(pk=self.v1.pk).update(
            is_active=False, superseded_by=v2)
        on_devis_sent(sender=Devis, devis=v2)
        self.lien.refresh_from_db()
        self.assertIsNone(self.lien.revoque_le)
