"""Décision fondateur (08/10/2026) — ``annuler_acceptation`` (dés-acceptation).

Porte de ``ventes`` appelée quand un lead sort de « Signé » : le devis
repasse « envoyé », ses tampons d'acceptation sont effacés, les variantes
sœurs refusées PAR cette acceptation (et elles seules) reviennent, et un aval
réel (bon de commande, facture…) bloque sans rien écrire.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_desacceptation -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from testkit.time import frozen

from apps.crm.models import Client
from apps.ventes import services
from apps.ventes.models import BonCommande, Devis, DevisActivity, ShareLink
from authentication.models import Company

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


class TestAnnulerAcceptation(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='desaccept-co', defaults={'nom': 'Désaccept Co'})
        self.user = User.objects.create_user(
            username='desaccept_resp', password='x',
            role_legacy='responsable', company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Variante',
            email='variante@example.com', telephone='+212600000088')

    def _devis(self, num, parent=None, **kw):
        kw.setdefault('statut', Devis.Statut.ENVOYE)
        kw.setdefault('date_envoi', timezone.now())
        return Devis.objects.create(
            company=self.company, reference=f'DEV-{MONTH}-{9100 + num}',
            client=self.client_obj, version_parent=parent,
            taux_tva=Decimal('20'), **kw)

    def _accepter(self, devis):
        return services.accept_devis(
            devis=devis, user=self.user, nom='M. Variante',
            option=Devis.OptionAcceptee.SANS_BATTERIE)

    def test_soeurs_refusees_par_l_acceptation_reviennent_seules(self):
        racine = self._devis(1)
        variante = self._devis(2, parent=racine)
        brouillon = self._devis(3, parent=racine, statut=Devis.Statut.BROUILLON,
                                date_envoi=None)
        refusee_avant = self._devis(
            4, parent=racine, statut=Devis.Statut.REFUSE, is_active=False,
            motif_refus='trop cher', date_refus=timezone.localdate())
        self._accepter(variante)
        racine.refresh_from_db()
        brouillon.refresh_from_db()
        self.assertEqual(racine.statut, Devis.Statut.REFUSE)
        self.assertEqual(brouillon.statut, Devis.Statut.REFUSE)

        services.annuler_acceptation(
            devis=variante, user=self.user, motif='test')

        variante.refresh_from_db()
        racine.refresh_from_db()
        brouillon.refresh_from_db()
        refusee_avant.refresh_from_db()
        self.assertEqual(variante.statut, Devis.Statut.ENVOYE)
        self.assertIsNone(variante.date_acceptation)
        self.assertEqual(variante.accepte_par_nom, '')
        self.assertEqual(variante.option_acceptee, '')
        # Envoyée avant → « envoyé » ; jamais envoyée → « brouillon ».
        self.assertEqual(racine.statut, Devis.Statut.ENVOYE)
        self.assertTrue(racine.is_active)
        self.assertEqual(racine.motif_refus, '')
        self.assertIsNone(racine.date_refus)
        self.assertEqual(brouillon.statut, Devis.Statut.BROUILLON)
        self.assertTrue(brouillon.is_active)
        # Refusée pour une AUTRE raison : jamais rétablie.
        self.assertEqual(refusee_avant.statut, Devis.Statut.REFUSE)
        self.assertFalse(refusee_avant.is_active)
        note = DevisActivity.objects.filter(
            devis=variante, body__contains='Acceptation annulée').first()
        self.assertIsNotNone(note)
        self.assertIn('Sans batterie', note.body)
        self.assertIn('M. Variante', note.body)
        self.assertIn('preuve de signature', note.body)

    def test_bon_de_commande_bloque_sans_rien_ecrire(self):
        devis = self._devis(10)
        self._accepter(devis)
        bc = BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-9110',
            devis=devis, client=self.client_obj,
            statut=BonCommande.Statut.CONFIRME)
        with self.assertRaises(services.AnnulationAcceptationBloquee) as ctx:
            services.annuler_acceptation(devis=devis, user=self.user)
        self.assertIn(bc.reference, ctx.exception.message)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertIsNotNone(devis.date_acceptation)

    def test_bon_de_commande_annule_ne_bloque_pas(self):
        devis = self._devis(11)
        self._accepter(devis)
        BonCommande.objects.create(
            company=self.company, reference=f'BC-{MONTH}-9111',
            devis=devis, client=self.client_obj,
            statut=BonCommande.Statut.ANNULE)
        self.assertIsNone(
            services.raison_blocage_annulation_acceptation(devis))

    def test_devis_non_accepte_no_op(self):
        devis = self._devis(12)
        rendu = services.annuler_acceptation(devis=devis, user=self.user)
        self.assertEqual(rendu.statut, Devis.Statut.ENVOYE)
        self.assertFalse(DevisActivity.objects.filter(
            devis=devis, body__contains='Acceptation annulée').exists())

    def test_le_lien_n_est_plus_prolonge(self):
        """ADVS32 (C-ADVS-030) — le lien d'un dés-accepté expire à sa date comme
        celui d'un envoyé ; la ré-acceptation le prolonge ; autres devis : inchangés."""
        devis = self._devis(20)
        lien = ShareLink.for_devis(devis)
        autre = ShareLink.for_devis(self._devis(21))
        self._accepter(devis)
        hier = timezone.now() - timedelta(days=1)
        ShareLink.objects.filter(pk=lien.pk).update(expires_at=hier)
        ShareLink.objects.filter(pk=autre.pk).update(suivi_prolonge_le=hier)
        lien.refresh_from_db()
        self.assertTrue(lien.is_valid)
        services.annuler_acceptation(devis=devis, user=self.user)
        lien.refresh_from_db()
        self.assertIsNone(lien.suivi_prolonge_le)
        self.assertFalse(lien.is_valid)
        autre.refresh_from_db()
        self.assertIsNotNone(autre.suivi_prolonge_le)
        devis.refresh_from_db()
        self._accepter(devis)
        lien.refresh_from_db()
        self.assertIsNotNone(lien.suivi_prolonge_le)

    def test_validite_depassee_reportee_a_la_desacceptation(self):
        """ADVS33 (C-ADVS-033) — dés-accepté après sa date de validité : reportée à
        aujourd'hui + délai société, tracée au chatter, et le devis se re-signe au lien."""
        from rest_framework.test import APIClient
        from apps.parametres.models import CompanyProfile
        from apps.ventes.public.signature_views import empreinte_contenu
        from apps.ventes.tests._quote_engine_common import make_devis
        profil = CompanyProfile.get(self.company)
        profil.quote_validity_days = 30
        profil.save()
        devis = make_devis(self.company, self.user, self.client_obj, [
            ('Panneau Canadian Solar 710W', '10', '1166.67', '20'),
            ('Onduleur réseau Huawei 10kW Monophasé', '1', '15000', '20'),
        ], reference=f'DEV-{MONTH}-9133')
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE, date_envoi=timezone.now())
        devis.refresh_from_db()
        lien = ShareLink.for_devis(devis)
        self._accepter(devis)
        aujourd_hui = timezone.localdate()
        Devis.objects.filter(pk=devis.pk).update(date_validite=aujourd_hui - timedelta(days=1))

        services.annuler_acceptation(devis=devis, user=self.user)

        devis.refresh_from_db()
        attendue = aujourd_hui + timedelta(days=30)
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertEqual(devis.date_validite, attendue)
        self.assertTrue(DevisActivity.objects.filter(
            devis=devis, body__contains=f'validité reportée au {attendue:%d/%m/%Y}').exists())
        Devis.objects.filter(pk=devis.pk).update(
            etude_params={**(devis.etude_params or {}), 'devis_final': True})  # CADV132
        devis.refresh_from_db()
        resp = APIClient().post(f'/api/django/public/proposal/{lien.token}/accept/', {
            'nom': 'M. Variante', 'consent_esign': True, 'option': Devis.OptionAcceptee.SANS_BATTERIE,
            'empreinte_contenu': empreinte_contenu(devis),
        }, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_validite_non_depassee_inchangee_sans_note(self):
        """ADVS33 — validité encore courante : date inchangée, aucune note."""
        devis = self._devis(22)
        self._accepter(devis)
        echeance = timezone.localdate() + timedelta(days=5)
        Devis.objects.filter(pk=devis.pk).update(date_validite=echeance)
        services.annuler_acceptation(devis=devis, user=self.user)
        devis.refresh_from_db()
        self.assertEqual(devis.date_validite, echeance)
        self.assertFalse(DevisActivity.objects.filter(
            devis=devis, body__contains='validité reportée').exists())

    def test_reacceptation_est_fraiche(self):
        devis = self._devis(13)
        self._accepter(devis)
        services.annuler_acceptation(devis=devis, user=self.user)
        devis.refresh_from_db()
        with frozen('2030-01-15 10:00:00'):
            self._accepter(devis)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(devis.option_acceptee,
                         Devis.OptionAcceptee.SANS_BATTERIE)
        self.assertEqual(devis.date_acceptation, date(2030, 1, 15))
