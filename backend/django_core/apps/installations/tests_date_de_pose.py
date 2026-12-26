"""Rejeu C1 — UNE date de pose par chantier (``date_de_pose.py``).

Quand ``date_pose_prevue`` et l'intervention de pose divergent, l'en-tête
(``equipe_pose``), la frise, « prêt à poser », la prochaine action, la carte
de la liste, « Matériel », « Aujourd'hui », le planning et le suivi client
(personnel ET page publique) servent tous la même date : celle de
l'intervention de pose non annulée la plus proche. Rejeu N3 — l'arrivée de
l'équipe ne change pas l'étape (celle du statut) : elle ajoute seulement
« Votre équipe est sur place aujourd'hui » (``pose.equipe_sur_place``).

Nouveau fichier car : ``date_de_pose.py`` est un module neuf.

Run :
    python manage.py test apps.installations.tests_date_de_pose -v2
"""
import itertools
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.installations import entete_chantier, prochaine_action
from apps.installations.date_de_pose import date_de_pose
from apps.installations.models import Installation, Intervention
from apps.installations.tests_prochaine_action import (
    BASE, _acompte_paye, _auth, _chantier, _company, _point,
)
from apps.stock.models import Produit
from core.dates import aujourd_hui_local

User = get_user_model()
_seq = itertools.count(1)
PUBLIC = '/api/django/public/installations/intervention/'


class DateDePoseUniqueTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username=f'rejeu-c1-{next(_seq)}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = _auth(self.user)
        self.tech = User.objects.create_user(
            username=f'rejeu-c1-tech-{next(_seq)}', password='x', first_name='Hamza',
            last_name='Alaoui', role_legacy='technicien', company=self.company)
        self.jour = aujourd_hui_local()
        self.inst, devis, client = _chantier(self.company, self.user)
        _acompte_paye(self.company, devis, client)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'P-C1-{next(_seq)}',
            prix_vente=Decimal('1500'), quantite_stock=100)
        # Les deux sources divergent : prévue à J+10, intervention de pose à J+2.
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_prevue=self.jour + timedelta(days=10),
            bom=[{'produit_id': produit.id, 'designation': 'Panneau', 'quantite': 1}])
        self.inst.refresh_from_db()
        self.pose = self.jour + timedelta(days=2)
        Intervention.objects.create(  # annulée, plus proche : ignorée
            company=self.company, installation=self.inst, type_intervention='pose',
            date_prevue=self.jour + timedelta(days=1), technicien=self.tech, annulee=True)
        Intervention.objects.create(  # plus lointaine : pas retenue
            company=self.company, installation=self.inst, type_intervention='pose',
            date_prevue=self.jour + timedelta(days=5), technicien=self.tech)
        self.interv = Intervention.objects.create(  # sans équipe, technicien seul
            company=self.company, installation=self.inst, type_intervention='pose',
            date_prevue=self.pose, technicien=self.tech)

    def _get(self, url, **params):
        r = self.api.get(url, params)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    def test_toutes_les_sorties_donnent_la_meme_date(self):
        iso = self.pose.isoformat()
        self.assertEqual(date_de_pose(self.inst), self.pose)

        fiche = self._get(f'{BASE}{self.inst.id}/')
        self.assertEqual(fiche['equipe_pose']['date_debut'], iso)
        self.assertIs(fiche['equipe_pose']['par_intervention'], True)
        en_cours = next(e for e in fiche['frise'] if e['cle'] == 'en_cours')
        self.assertEqual(en_cours['date'], iso)
        self.assertEqual(_point(fiche['pret_a_poser'], 'date_equipe')['valeur'].split(' · ')[0],
                         prochaine_action._jour(self.pose))
        # La pose n'est pas encore confirmée par le client (D-CHL5-3) : la fiche
        # demande de la confirmer, et nomme LA date servie.
        action = fiche['prochaine_action']
        self.assertEqual(action['cle'], 'confirmer_pose')
        self.assertTrue(action['libelle'].startswith('Confirmer la pose'), action)
        self.assertEqual(action['detail'], "Tout est prêt de notre côté. "
                                           f"Pose du {prochaine_action._jour(self.pose)} : "
                                           "le client n'a pas encore confirmé.")

        liste = self._get(BASE)
        ligne = next(r for r in liste.get('results', liste) if r['id'] == self.inst.pk)
        # La carte dit la même action que la fiche, avec la même date.
        self.assertEqual(ligne['etat_carte']['libelle'],
                         f'Pose prévue le {entete_chantier._jour(self.pose)}, '
                         'à confirmer avec le client')
        # Rejeu C1 (reste) — la carte Kanban lit LA date servie, pas date_pose_prevue.
        self.assertEqual(ligne['date_pose'], iso)
        self.assertEqual(fiche['date_pose'], iso)  # même clé, même valeur au détail
        self.assertNotEqual(ligne['date_pose_prevue'], iso)

        materiel = self._get(f'{BASE}materiel/')
        ch = next(c for c in materiel['chantiers'] if c['installation_id'] == self.inst.pk)
        self.assertEqual(ch['date_pose'], iso)
        self.assertIn(iso, [j['date'] for j in materiel['poses_7_jours']['par_jour']])

        aujourdhui = self._get(f'{BASE}aujourdhui/')
        jour = next(j for j in aujourdhui['jours'] if j['date'] == iso)
        self.assertIn(self.inst.pk, [li['installation_id'] for li in jour['lignes']])

        perso = self._get(f'{BASE}{self.inst.id}/suivi-client/')
        self.assertEqual(perso['pose']['date_debut'], iso)
        public = APIClient().get(f'{PUBLIC}{self.interv.ensure_lien_client_token()}/')
        self.assertEqual(public.status_code, 200, public.data)
        self.assertEqual(public.json()['suivi_client']['pose']['date_debut'], iso)

    def test_planning_ne_met_pas_a_placer_un_chantier_qui_a_sa_pose(self):
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_prevue=None)
        self.inst.refresh_from_db()
        self.assertEqual(date_de_pose(self.inst), self.pose)
        a_placer = self._get(f'{BASE}planning-semaine/')['a_placer']
        self.assertNotIn(self.inst.pk, [x['installation_id'] for x in a_placer])
        self.assertEqual(self._get(f'{BASE}{self.inst.id}/')['equipe_pose']['date_debut'],
                         self.pose.isoformat())

    def test_sans_intervention_de_pose_la_date_prevue(self):
        Intervention.objects.filter(installation=self.inst).update(annulee=True)
        self.assertEqual(date_de_pose(self.inst), self.jour + timedelta(days=10))
        # Sans intervention, la date vient du chantier : la fiche la laisse saisir.
        equipe_pose = self._get(f'{BASE}{self.inst.id}/')['equipe_pose']
        self.assertIs(equipe_pose['par_intervention'], False)

    def test_arrivee_de_l_equipe_ne_change_pas_l_etape_du_client(self):
        """Rejeu N3 — check-in fait, chantier resté « Planifié » : l'étape
        servie reste celle du STATUT (3), la date de pose reste servie ; seul
        ``pose.equipe_sur_place`` passe à vrai (arrivée du jour, pas encore
        rentrée au dépôt). Aperçu personnel et page publique : même réponse."""
        token = self.interv.ensure_lien_client_token()
        avant = APIClient().get(f'{PUBLIC}{token}/').json()['suivi_client']
        self.assertEqual(avant['etape_courante'], 3)
        self.assertIs(avant['pose']['equipe_sur_place'], False)
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=self.jour, arrivee_site_le=timezone.now())
        apres = APIClient().get(f'{PUBLIC}{token}/').json()['suivi_client']
        self.assertEqual(apres['etape_courante'], 3)
        self.assertEqual([e['etat'] for e in apres['etapes'][:4]],
                         ['fait', 'fait', 'en_cours', 'a_venir'])
        self.assertIsNone(apres['etapes'][3]['date'])
        self.assertEqual(apres['pose']['date_debut'], self.jour.isoformat())
        self.assertIs(apres['pose']['equipe_sur_place'], True)
        perso = self._get(f'{BASE}{self.inst.id}/suivi-client/')
        self.assertEqual(perso, apres)
        # Retour au dépôt : l'équipe n'est plus sur place.
        Intervention.objects.filter(pk=self.interv.pk).update(
            retour_depot_le=timezone.now() + timedelta(minutes=1))
        rentre = APIClient().get(f'{PUBLIC}{token}/').json()['suivi_client']
        self.assertIs(rentre['pose']['equipe_sur_place'], False)
        self.assertEqual(rentre['etape_courante'], 3)
