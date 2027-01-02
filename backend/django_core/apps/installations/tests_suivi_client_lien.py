"""PT-13, 14, 15, 18 — la page de suivi du client quand la date passe, quand le
dossier réseau attend, et quand le lien est mort ; sur le jeu de données de
``SuiviClientTests`` (fichier à part : ``tests_suivi_client.py`` est au plafond)."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Lead
from apps.installations import tests_suivi_client
from apps.installations.models import Installation, Intervention
from apps.installations.models_equipe import Equipe
from apps.installations.models_indispo import IndisponibiliteRessource
from apps.installations.public_views import REPONSE_DEMANDE_LIEN
from apps.installations.tasks import alerter_poses_depassees
from apps.installations.tests_suivi_client import CONTRAT, PUBLIC, _auth
from apps.notifications.models import Notification
from apps.records.models import Activity

User = get_user_model()


class LienEtDateDepasseeTests(TestCase):
    setUp = tests_suivi_client.SuiviClientTests.setUp
    _user = tests_suivi_client.SuiviClientTests._user
    _public = tests_suivi_client.SuiviClientTests._public

    # ── PT-18 — « Demander un nouveau lien » depuis un lien mort ───────────
    def _demander_lien(self, token=None):
        return APIClient().post(f'{PUBLIC}{token or self.token}/nouveau-lien/')

    def _demandes(self):
        return Activity.objects.filter(
            object_id=self.inst.pk, summary='Le client demande un nouveau lien de suivi')

    def _tuer_le_lien(self):
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=date.today() - timedelta(days=5))
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.CLOTURE, date_cloture=date.today() - timedelta(days=5))

    def _lien_du_bureau(self):
        return _auth(self.directeur).get(f'/api/django/installations/interventions/{self.interv.pk}/lien-client/')

    def test_pt15_recu_depuis_8_jours_dossier_en_attente_le_lien_s_ouvre_puis_se_ferme_complet(self):
        il_y_a = date.today() - timedelta(days=8)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=il_y_a)
        chantier = Installation.objects.filter(pk=self.inst.pk)
        for champs, code in (
                ({'statut': 'receptionne', 'date_reception': il_y_a,
                  'regime_8221': 'declaration_bt', 'dossier_statut': 'a_deposer'}, 200),
                ({'dossier_statut': 'depose'}, 200),
                ({'statut': 'cloture', 'date_cloture': il_y_a}, 200),  # accord encore attendu
                ({'dossier_statut': 'approuve', 'dossier_date_approbation': date.today()}, 200),  # grâce
                ({'dossier_date_approbation': il_y_a}, 404)):
            chantier.update(**champs)
            self.assertEqual(self._public().status_code, code, champs)

    def test_pt15_lien_mort_le_bureau_en_obtient_un_neuf_qui_s_ouvre_30_jours(self):
        vivant = self._lien_du_bureau()
        self.assertEqual(vivant.json()['token'], self.token)  # encore ouvert : le même
        self._tuer_le_lien()
        self.assertEqual(self._public().status_code, 404)
        neuf = self._lien_du_bureau().json()['token']
        self.assertNotEqual(neuf, self.token)
        self.assertEqual(self._public(neuf).status_code, 200)
        self.assertEqual(self._public().status_code, 404)  # l'ancien reste mort
        self.assertEqual(self._lien_du_bureau().json()['token'], neuf)
        for jours, code in ((30, 200), (31, 404)):
            vieux = f'r{date.today() - timedelta(days=jours):%Y%m%d}_{neuf[10:]}'
            Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=vieux)
            self.assertEqual(self._public(vieux).status_code, code, jours)

    def test_pt18_lien_coupe_par_le_bureau_la_demande_arrive_et_la_reponse_ne_dit_rien(self):
        from apps.crm.models import Client
        from apps.installations.liens_envoyes import a_remettre, couper, liens_de_suivi
        clients = Client.objects.filter(company=self.inst.company)
        couper(self.inst.company, clients, self.interv.pk, self.directeur)
        self.assertEqual(self._public().status_code, 404)
        coupe, inconnu = self._demander_lien(), self._demander_lien('x' * 43)
        self.assertEqual((coupe.status_code, coupe.json()), (inconnu.status_code, inconnu.json()))
        self.assertIn('coupé', self._demandes().get().note)
        ligne = next(x for x in liens_de_suivi(self.inst.company, clients) if x['id'] == self.interv.pk)
        self.assertTrue(ligne['demande_le'] and ligne['coupe'])
        # Un lien neuf est parti : l'ancien, resté chez quelqu'un, ne réclame plus rien.
        a_remettre(self.inst.company, clients, self.interv.pk, self.directeur, remis=True, coupure=ligne['coupe']['id'])
        self._demander_lien()
        self.assertFalse(self._demandes().filter(done=False).exists())

    def test_pt15_chantier_annule_aucun_lien_a_envoyer(self):
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._lien_du_bureau()
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('annulé', r.json()['detail'])

    def test_pt18_lien_mort_un_appui_cree_une_tache_et_previent_le_responsable(self):
        Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=self.chef)
        self._tuer_le_lien()
        r = self._demander_lien()
        self.assertEqual((r.status_code, r.json()), (200, {'detail': REPONSE_DEMANDE_LIEN}))
        tache = self._demandes().get()
        self.assertEqual((tache.assigned_to, tache.company, tache.done), (self.chef, self.company, False))
        recues = Notification.objects.filter(recipient=self.chef, link=f'/chantiers?id={self.inst.pk}')
        self.assertEqual([n.event_type for n in recues], ['chantier_lien_demande'])
        # un deuxième appui : même réponse, rien de plus
        self.assertEqual(self._demander_lien().json(), r.json())
        self.assertEqual((self._demandes().count(), recues.count()), (1, 1))

    def test_pt18_jeton_inconnu_ou_lien_encore_servi_meme_reponse_et_rien_de_cree(self):
        self._tuer_le_lien()
        mort = self._demander_lien()
        inconnu = self._demander_lien('inconnu-xyz')
        self.assertEqual((inconnu.status_code, inconnu.json()), (mort.status_code, mort.json()))
        self.assertEqual(Activity.objects.filter(summary__contains='nouveau lien').count(), 1)
        self._demandes().delete()
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.PLANIFIE, date_cloture=None)
        vivant = self._demander_lien()
        self.assertEqual((vivant.status_code, vivant.json()), (mort.status_code, mort.json()))
        self.assertFalse(self._demandes().exists())

    def test_pt18_annule_la_tache_demande_un_appel_jamais_un_lien_refuse(self):
        for objet, mot in ((Installation.objects.filter(pk=self.inst.pk), 'chantier est annulé'),
                           (Intervention.objects.filter(pk=self.interv.pk), 'intervention est annulée')):
            champ = 'annule' if objet.model is Installation else 'annulee'
            objet.update(**{champ: True})
            self.assertEqual(self._lien_du_bureau().status_code, 409)  # le geste est bien refusé
            self._demander_lien()
            tache = self._demandes().get()
            self.assertIn(mot, tache.note)
            self.assertNotIn('Générer', tache.note)
            self._demandes().delete()
            objet.update(**{champ: False})

    def test_pt18_sans_responsable_ni_createur_actif_la_demande_va_au_conseiller(self):
        self._tuer_le_lien()
        User.objects.filter(pk=self.directeur.pk).update(is_active=False)
        Lead.objects.filter(pk=self.inst.lead_id).update(owner=self.commercial)
        self._demander_lien()
        self.assertEqual(self._demandes().get().assigned_to, self.commercial)

    def _dates(self, debut, fin=None, **champs):
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=debut)
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_prevue=debut, date_pose_fin_prevue=fin, **champs)
        self.inst.refresh_from_db()

    def _raison(self):
        return self._public().json()['suivi_client']['pose']['raison_depassee']

    def test_pt13_date_depassee_raison_simple_dite_au_client(self):
        jour = timezone.localdate()
        self.assertIsNone(self._raison())  # à venir
        self._dates(jour - timedelta(days=1), jour)
        self.assertIsNone(self._raison())  # le dernier jour prévu n'est pas passé
        self._dates(jour - timedelta(days=2))
        self.assertEqual(self._raison(), "La pose n'a pas pu commencer à cette date.")
        # Toute l'équipe absente ce jour-là : dit, sans jamais le motif.
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Nord', chef=self.chef)
        equipe.membres.add(self.chef)
        Intervention.objects.filter(pk=self.interv.pk).update(equipe_ref=equipe)
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=equipe, motif='grippe de Hamza',
            date_debut=jour - timedelta(days=3), date_fin=jour - timedelta(days=1))
        self.assertEqual(self._raison(), "Notre équipe n'était pas disponible à cette date.")
        self.assertNotIn('grippe', self._public().content.decode())
        # La nouvelle date fixée par le bureau remplace l'ancienne, sans reste.
        self._dates(jour + timedelta(days=6))
        pose = self._public().json()['suivi_client']['pose']
        self.assertEqual((pose['date_debut'], pose['a_venir'], pose['raison_depassee']),
                         ((jour + timedelta(days=6)).isoformat(), True, None))

    def test_pt13_le_bureau_recoit_une_tache_par_date_depassee(self):
        jour = timezone.localdate()
        Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=self.chef)
        taches = Activity.objects.filter(
            object_id=self.inst.pk, company=self.company, summary__startswith='Date de pose dépassée')
        self.assertEqual(alerter_poses_depassees(), 0)  # à venir
        self._dates(jour - timedelta(days=1))
        self.assertEqual(alerter_poses_depassees(), 1)
        tache = taches.get()
        self.assertEqual(tache.assigned_to, self.chef)
        self.assertIn(f'{jour - timedelta(days=1):%d/%m/%Y}', tache.summary)
        self.assertTrue(Notification.objects.filter(
            recipient=self.chef, title__startswith='Date de pose dépassée').exists())
        # Rejoué, puis cochée : rien de plus pour la même date.
        taches.update(done=True)
        self.assertEqual(alerter_poses_depassees(), 0)
        # Trop ancienne, pose en cours ou chantier annulé : aucune alerte.
        self._dates(jour - timedelta(days=30))
        self.assertEqual(alerter_poses_depassees(), 0)
        self._dates(jour - timedelta(days=2), statut=Installation.Statut.EN_COURS)
        self.assertEqual(alerter_poses_depassees(), 0)
        self._dates(jour - timedelta(days=2), statut=Installation.Statut.PLANIFIE, annule=True)
        self.assertEqual(alerter_poses_depassees(), 0)
        self.assertEqual(taches.count(), 1)

    def test_pt14_dossier_apres_la_pose_depose_le_aupres_de_qui_accepte_le(self):
        def servi(**champs):
            Installation.objects.filter(pk=self.inst.pk).update(**champs)
            return self._public().json()['suivi_client']['dossier_reseau']

        depose = {'dossier_statut': Installation.DossierStatut.DEPOSE, 'dossier_reference': 'REF-SECRETE',
                  'dossier_operateur': 'ONEE', 'dossier_date_depot': date(2026, 12, 28)}
        self.assertIsNone(servi(**depose))  # la pose n'est pas faite
        lu = servi(statut=Installation.Statut.INSTALLE)
        self.assertEqual(lu, CONTRAT['exemple_dossier_reseau'])
        self.assertNotIn('REF-SECRETE', self._public().content.decode())
        # Rien d'inventé quand rien n'est saisi.
        self.assertEqual(servi(dossier_operateur=' ', dossier_date_depot=None),
                         {'etat': 'depose', 'depose_le': None, 'organisme': None, 'accepte_le': None})
        lu = servi(dossier_statut=Installation.DossierStatut.APPROUVE,
                   dossier_date_approbation=date(2026, 12, 30))
        self.assertEqual((lu['etat'], lu['accepte_le']), ('accepte', '2026-12-30'))
        for vide in (Installation.DossierStatut.A_DEPOSER, Installation.DossierStatut.NON_CONCERNE):
            self.assertIsNone(servi(dossier_statut=vide))
