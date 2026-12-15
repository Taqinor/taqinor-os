"""ACRM13 (C-ACRM-008) — un 0 saisi du survivant SURVIT à la fusion.

Sonde V_VB LSVC2-5 : un survivant « toit plat » (``inclinaison_deg=0``,
``nb_etages=0``) fusionné avec un absorbé à 30° et 2 étages ressortait à
30.00 et 2.00 — l'idiome ``in (None, '', False)`` prenait 0 pour un vide
(``0 == False``). Désormais ``_est_vide`` (``None``/``''``, ``False``
seulement pour un booléen non nullable) est LA règle de ``merge_leads``,
``_completeness`` et de l'aperçu de fusion.

Aucun mock : ``merge_leads`` et la vue « doublons » réels.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import FieldDoesNotExist
from django.db import models
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm import activity
from apps.crm.models import Lead
from apps.crm.leads_fusion import FusionRefusee, merge_leads
from apps.crm.leads_doublons import _MERGE_FILL_FIELDS

User = get_user_model()
NUMERIQUES = (models.IntegerField, models.DecimalField, models.FloatField)


def _champs_numeriques():
    champs = []
    for nom in _MERGE_FILL_FIELDS:
        try:
            champ = Lead._meta.get_field(nom)
        except FieldDoesNotExist:
            continue
        if isinstance(champ, NUMERIQUES) and not champ.choices:
            champs.append(nom)
    return champs


class FusionZeroTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='ACRM13 Solaire', slug='acrm13-fusion')
        self.user = User.objects.create_user(
            username='acrm13-resp', password='x', company=self.company,
            role_legacy='responsable')
        self.n = 0

    def _lead(self, **champs):
        self.n += 1
        lead = Lead.objects.create(
            company=self.company, nom='Doublon', owner=self.user,
            telephone='+212661131313')
        if champs:
            Lead.objects.filter(pk=lead.pk).update(**champs)
        return Lead.objects.get(pk=lead.pk)

    def test_zero_survit(self):
        champs = _champs_numeriques()
        self.assertIn('inclinaison_deg', champs)
        self.assertIn('nb_etages', champs)
        survivant = self._lead(**{c: 0 for c in champs})
        absorbe = self._lead(**{c: 1 for c in champs})
        merge_leads(survivant, [absorbe], self.user)
        survivant.refresh_from_db()
        for champ in champs:
            self.assertEqual(getattr(survivant, champ), 0, champ)

    def test_vide_complete(self):
        survivant = self._lead(inclinaison_deg=None, nb_etages=None)
        absorbe = self._lead(inclinaison_deg=Decimal('30'), nb_etages=2)
        merge_leads(survivant, [absorbe], self.user)
        survivant.refresh_from_db()
        self.assertEqual(survivant.inclinaison_deg, 30)
        self.assertEqual(survivant.nb_etages, 2)

    def test_apercu_coherent(self):
        self._lead(inclinaison_deg=0, nb_etages=0, email='a@example.com',
                   ville='Rabat', adresse='Rue 1', societe='S',
                   prenom='Survivant')
        self._lead(inclinaison_deg=Decimal('30'), nb_etages=2)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.user)}'))
        resp = api.get('/api/django/crm/leads/doublons/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(len(resp.data), 1)
        combles = resp.data[0]['merge_preview']['champs_combles']
        for champ in ('inclinaison_deg', 'nb_etages'):
            self.assertNotIn(activity.TRACKED_FIELDS.get(champ, champ),
                             combles)

    def test_note_de_fusion_nomme_le_nom_complet(self):
        # Décision du 27/11 : la note de l'absorbé porte le nom, jamais le login.
        User.objects.filter(pk=self.user.pk).update(
            first_name='Meryem', last_name='Alaoui')
        self.user.refresh_from_db()
        survivant, absorbe = self._lead(), self._lead()
        merge_leads(survivant, [absorbe], self.user)
        absorbe.refresh_from_db()
        self.assertIn(f'{survivant.id} par Meryem Alaoui]', absorbe.note)
        self.assertNotIn('acrm13-resp', absorbe.note)

    def test_fusion_dans_fiche_archivee_refusee(self):
        # Incident Ali Moulay (07/12/2026) : A fusionné dans B, puis B dans A
        # par une autre personne -> les deux fiches archivées. La seconde
        # fusion est désormais refusée et B reste la fiche active.
        a, b = self._lead(), self._lead()
        merge_leads(b, [a], self.user)
        a.refresh_from_db()
        self.assertTrue(a.is_archived)
        with self.assertRaises(FusionRefusee):
            merge_leads(a, [b], self.user)
        b.refresh_from_db()
        self.assertFalse(b.is_archived)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.user)}'))
        resp = api.post(f'/api/django/crm/leads/{a.pk}/merge/',
                        {'others': [b.pk]}, format='json')
        self.assertIn(resp.status_code, (404, 409), resp.content)
        b.refresh_from_db()
        self.assertFalse(b.is_archived)
