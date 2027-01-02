"""PT-19 — `GET journee/hors-ligne/` : les notes et check-lists gardées sur l'appareil."""
import datetime

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.taches.models.taches import ElementChecklist
from apps.taches.selectors.hors_ligne import details_hors_ligne
from apps.taches.tests import fabriques

URL = '/api/django/taches/journee/hors-ligne/'


class HorsLigneTests(TestCase):
    def setUp(self):
        self.societe = fabriques.societe('hors-ligne')
        self.u = fabriques.compte(self.societe)
        self.j = timezone.localdate()

    def tache(self, jours=0, **champs):
        return fabriques.tache(self.u, jour_prevu=self.j + datetime.timedelta(days=jours), **champs)

    def servies(self, compte=None, **options):
        return {d['id']: d for d in details_hors_ligne(compte or self.u, self.j, **options)}

    def test_les_notes_et_points_du_jour_et_du_lendemain(self):
        note = self.tache(notes='Code du portail 4512')
        points = self.tache(1)
        un = ElementChecklist.objects.create(company=self.societe, tache=points, libelle='Harnais', rang=2)
        deux = ElementChecklist.objects.create(company=self.societe, tache=points, libelle='Échelle', rang=1, fait=True)
        retard = self.tache(-30, notes='Vieille note')
        a_rendre = fabriques.tache(self.u, echeance=self.j, notes='À rendre')
        for absente in (self.tache(), self.tache(2, notes='Après-demain'), self.tache(notes='Faite', statut='fait')):
            self.assertNotIn(absente.pk, self.servies())
        self.assertEqual(set(self.servies()), {note.pk, points.pk, retard.pk, a_rendre.pk})
        self.assertEqual(self.servies()[points.pk]['elements_checklist'], [
            {'id': deux.pk, 'libelle': 'Échelle', 'fait': True}, {'id': un.pk, 'libelle': 'Harnais', 'fait': False}])
        client = APIClient()
        client.force_authenticate(self.u)
        corps = client.get(URL).json()
        self.assertEqual((corps['jour'], {t['id'] for t in corps['taches']}),
                         (self.j.isoformat(), {note.pk, points.pk, retard.pk, a_rendre.pk}))

    def test_rien_d_un_collegue_ni_de_confidentiel_pour_l_assistant(self):
        secrete = self.tache(notes='Salaire', confidentiel=True)
        voisin = fabriques.compte(self.societe, nom='voisin')
        self.assertEqual(self.servies(voisin), {})
        self.assertIn(secrete.pk, self.servies())
        self.assertEqual(self.servies(assistant=True), {})

    def test_deux_requetes_quel_que_soit_le_nombre(self):
        for _ in range(12):
            self.tache(notes='n')
        with self.assertNumQueries(2):
            self.assertEqual(len(self.servies()), 12)
