"""« Ma file » : un lead à relancer n'y a qu'UNE ligne (règle TT-73)."""
import datetime

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone

from apps.records.models import Activity, ActivityType
from apps.records.tests_vx214_kinds_execution import _api, _company, _user


class TestMaFileUnLeadUneLigne(TestCase):
    def setUp(self):
        from apps.crm.cadence_plan import sync_relance_activity
        from apps.crm.models import Lead
        self.company = _company('Doublon Co')
        self.user = _user(self.company, 'doublon_com')
        self.lead = Lead.objects.create(
            company=self.company, nom='Benali', owner=self.user,
            relance_date=timezone.localdate() - datetime.timedelta(days=10))
        sync_relance_activity(self.lead, self.user)
        self.auto = Activity.objects.get(
            company=self.company, object_id=self.lead.id, auto_relance=True)

    def _lignes(self):
        resp = _api(self.user).get('/api/django/records/activities/ma-file/')
        lien = f'/crm/leads?lead={self.lead.id}'
        return [(it['kind'], it.get('activity_id'))
                for it in resp.data['items'] if it['link'] == lien]

    def test_relance_due_et_son_activite_automatique_font_une_ligne(self):
        self.assertEqual(self._lignes(), [('relance', None)])

    def test_une_activite_posee_a_la_main_reste(self):
        manuelle = Activity.objects.create(
            company=self.company, object_id=self.lead.id,
            content_type=ContentType.objects.get_for_model(self.lead.__class__),
            activity_type=ActivityType.objects.get(
                company=self.company, nom='Relance'),
            summary='Envoyer la fiche', assigned_to=self.user,
            due_date=self.lead.relance_date)
        self.assertCountEqual(
            self._lignes(), [('relance', None), ('activite', manuelle.id)])

    def test_sans_ligne_de_relance_l_activite_automatique_reste(self):
        from apps.crm.models import Lead
        Lead.objects.filter(pk=self.lead.pk).update(relance_date=None)
        self.assertEqual(self._lignes(), [('activite', self.auto.id)])
