"""PT-21 — une coche faite sans réseau compte pour SON jour, la veille au plus, même si ce jour est déjà clos ;
un point de check-list coché sans réseau compte une seule fois."""
import datetime

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.taches.choix import StatutJour, StatutTache
from apps.taches.models.journee import PlanJour
from apps.taches.models.taches import ElementChecklist
from apps.taches.services.gestes import annuler_geste
from apps.taches.services.journee import clore_jour_precedent
from apps.taches.tests import fabriques
from testkit.time import frozen

MARDI, MERCREDI = datetime.date(2026, 11, 17), datetime.date(2026, 11, 18)
HEURE = 3600


def a(jour, heure, minute=0):
    return timezone.make_aware(datetime.datetime.combine(jour, datetime.time(heure, minute)))


class CocheHorsLigneTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a = fabriques.societe('a')
        cls.u1 = fabriques.compte(cls.a)
        fabriques.reglages(cls.u1)

    def cocher(self, tache, il_y_a=None, quand=None):
        api = APIClient()
        api.force_authenticate(self.u1)
        corps = {} if il_y_a is None else {'il_y_a': il_y_a}
        with frozen(quand or a(MERCREDI, 8)):
            reponse = api.post(f'/api/django/taches/taches/{tache.pk}/terminer/', corps, format='json')
        tache.refresh_from_db()
        return reponse

    def nuit(self):
        with frozen(a(MERCREDI, 3)):
            clore_jour_precedent(self.a.pk, MERCREDI)
        return PlanJour.objects.get(proprietaire=self.u1, jour=MARDI)

    def test_mardi_soir_sans_reseau_envoyee_mercredi_compte_mardi_deja_clos(self):
        avec, sans = (fabriques.tache(self.u1, jour_prevu=MARDI) for _ in range(2))
        avant = self.nuit()
        self.assertEqual((avant.statut_jour, avant.compte_rythme), (StatutJour.SANS_DONNEES, 0))
        objectif = avant.objectif_du_jour
        self.assertEqual(self.cocher(avec, 12 * HEURE).status_code, 200)  # mercredi 8 h − 12 h = mardi 20 h
        self.assertEqual((avec.statut, avec.fait_le), (StatutTache.FAIT, a(MARDI, 20)))
        vu = PlanJour.objects.get(pk=avant.pk)
        self.assertEqual((vu.statut_jour, vu.compte_rythme, vu.objectif_du_jour), (StatutJour.EVALUE, 1, objectif))
        self.cocher(sans)
        self.assertEqual(sans.fait_le, a(MERCREDI, 8))  # en ligne : rien ne change
        self.assertEqual(PlanJour.objects.get(pk=avant.pk).compte_rythme, 1)

    def test_la_nuit_rejouee_apres_la_coche_dit_la_meme_chose(self):
        tache = fabriques.tache(self.u1, jour_prevu=MARDI, estimation_minutes=30)
        self.nuit()
        self.cocher(tache, 12 * HEURE)
        champs = ('statut_jour', 'compte_rythme', 'essentiels_faits', 'plan_faites', 'minutes_faites')
        vu = PlanJour.objects.filter(proprietaire=self.u1, jour=MARDI).values(*champs).get()
        self.nuit()
        self.assertEqual(PlanJour.objects.filter(proprietaire=self.u1, jour=MARDI).values(*champs).get(), vu)
        self.assertEqual(vu['minutes_faites'], 30)

    def test_la_nuit_pas_encore_passee_rien_n_est_ecrit_avant_elle(self):
        tache = fabriques.tache(self.u1, jour_prevu=MARDI)
        self.cocher(tache, 2 * HEURE, quand=a(MERCREDI, 1))  # 1 h du matin, la nuit tourne à 3 h
        self.assertFalse(PlanJour.objects.filter(proprietaire=self.u1, jour=MARDI).exclude(statut_jour='').exists())
        self.assertEqual(self.nuit().compte_rythme, 1)

    def test_plus_vieille_que_la_veille_elle_compte_le_jour_ou_elle_arrive(self):
        tache = fabriques.tache(self.u1, jour_prevu=MARDI)
        self.cocher(tache, 40 * HEURE)  # lundi 16 h
        self.assertEqual(tache.fait_le, a(MERCREDI, 8))

    def test_annuler_la_rouvre_et_un_age_absurde_est_refuse(self):
        tache = fabriques.tache(self.u1, jour_prevu=MARDI)
        for age in (-1, 31 * 24 * HEURE, 'hier'):
            with self.subTest(age=age):
                self.assertEqual(self.cocher(tache, age).status_code, 400)
        geste = self.cocher(tache, 12 * HEURE).json()['geste_id']
        with frozen(a(MERCREDI, 9)):
            annuler_geste(self.u1, geste)
        tache.refresh_from_db()
        self.assertEqual((tache.statut, tache.fait_le), (StatutTache.A_FAIRE, None))

    def test_un_point_coche_sans_reseau_compte_une_seule_fois(self):
        """Renvoyé avec la même clé après une réponse perdue, il ne défait pas ce qui a changé entre-temps."""
        point = ElementChecklist.objects.create(
            company=self.a, tache=fabriques.tache(self.u1), libelle='Harnais', rang=1024)
        api = APIClient()
        api.force_authenticate(self.u1)

        def envoyer(fait, **entetes):
            corps = {'fait': fait, 'proprietaire_attendu': self.u1.pk}
            return api.patch(f'/api/django/taches/checklist/{point.pk}/', corps, format='json', **entetes).status_code
        self.assertEqual(envoyer(True, HTTP_IDEMPOTENCY_KEY='op-1'), 200)
        self.assertEqual(envoyer(False), 200)  # décoché sur l'autre appareil
        self.assertEqual(envoyer(True, HTTP_IDEMPOTENCY_KEY='op-1'), 200)
        point.refresh_from_db()
        self.assertFalse(point.fait)
        api.force_authenticate(fabriques.compte(self.a, nom='u2'))
        self.assertEqual(envoyer(True, HTTP_IDEMPOTENCY_KEY='op-2'), 409)  # la file d'un autre compte n'écrit rien
