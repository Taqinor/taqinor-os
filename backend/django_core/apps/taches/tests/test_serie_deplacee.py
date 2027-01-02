"""PT-18 — « toutes les suivantes » : la règle prend le jour de l'occurrence déplacée (`suivre_l_ouverte`)."""
import datetime

from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.taches.models.gestes import GesteAnnulable
from apps.taches.models.taches import Rappel, RegleRecurrence, Tache
from apps.taches.moteur.recurrence import prochaine_occurrence, regle_deplacee
from apps.taches.services.purge import purger
from apps.taches.tests import fabriques

URL = '/api/django/taches/'


def d(mois, jour, annee=2027):
    return datetime.date(annee, mois, jour)


def regle(frequence, debut, **champs):
    return RegleRecurrence(frequence=frequence, date_debut=debut, **{'intervalle': 1, **champs})


class RegleDeplaceeTests(SimpleTestCase):
    def change(self, r, de, vers, attendu, suivante):
        """Les champs changés, puis la date qui suit vraiment l'occurrence déplacée."""
        change = regle_deplacee(r, de, vers)
        self.assertEqual(change, attendu)
        for champ, valeur in change.items():
            setattr(r, champ, valeur)
        self.assertEqual(prochaine_occurrence(r, vers, vers), suivante)

    def test_hebdo_le_nouveau_jour_remplace_l_ancien_et_lui_seul(self):
        # 04/01/2027 = lundi
        self.change(regle('hebdo', d(1, 4), jours_semaine='1000000'), d(1, 11), d(1, 12),
                    {'jours_semaine': '0100000'}, d(1, 19))
        self.change(regle('hebdo', d(1, 4), jours_semaine='1001000'), d(1, 11), d(1, 12),
                    {'jours_semaine': '0101000'}, d(1, 14))
        self.change(regle('hebdo', d(1, 4), jours_semaine='0000000'), d(1, 11), d(1, 13),
                    {'jours_semaine': '0010000'}, d(1, 20))

    def test_hebdo_un_jour_deja_dans_la_serie_ne_change_rien(self):
        self.change(regle('hebdo', d(1, 4), jours_semaine='1001000'), d(1, 11), d(1, 14), {}, d(1, 18))

    def test_une_semaine_sur_deux_repart_de_la_semaine_choisie(self):
        self.change(regle('hebdo', d(1, 4), intervalle=2, jours_semaine='1000000'), d(1, 18), d(1, 25),
                    {'date_debut': d(1, 25)}, d(2, 8))

    def test_mensuel_garde_sa_forme(self):
        self.change(regle('mensuel', d(1, 5), jour_du_mois=5), d(2, 5), d(2, 8), {'jour_du_mois': 8}, d(3, 8))
        self.change(regle('mensuel', d(1, 5)), d(2, 5), d(2, 8), {'jour_du_mois': 8}, d(3, 8))
        # premier lundi → deuxième mercredi ; dernier vendredi → dernier jeudi ; un 5e mardi = « le dernier »
        self.change(regle('mensuel', d(1, 4), rang_dans_mois=1, jours_semaine='1000000'), d(2, 1), d(2, 10),
                    {'rang_dans_mois': 2, 'jours_semaine': '0010000'}, d(3, 10))
        self.change(regle('mensuel', d(1, 29), rang_dans_mois=-1, jours_semaine='0000100'), d(2, 26), d(2, 25),
                    {'jours_semaine': '0001000'}, d(3, 25))
        self.change(regle('mensuel', d(1, 4), rang_dans_mois=4, jours_semaine='1000000'), d(3, 22), d(3, 30),
                    {'rang_dans_mois': -1, 'jours_semaine': '0100000'}, d(4, 27))

    def test_mensuel_le_dernier_jour_et_tous_les_n_mois(self):
        self.change(regle('mensuel', d(1, 31), jour_du_mois=-1), d(1, 31), d(2, 28), {}, d(3, 31))
        self.change(regle('mensuel', d(1, 5), intervalle=3, jour_du_mois=5), d(4, 5), d(5, 3),
                    {'jour_du_mois': 3, 'date_debut': d(5, 3)}, d(8, 3))

    def test_annuel_et_tous_les_n_jours_repartent_du_jour_choisi(self):
        self.change(regle('annuel', d(1, 15)), d(1, 15), d(1, 20), {'date_debut': d(1, 20)}, d(1, 20, 2028))
        self.change(regle('quotidien', d(1, 1), intervalle=3), d(1, 7), d(1, 8), {'date_debut': d(1, 8)}, d(1, 11))

    def test_ce_qui_ne_se_deplace_pas(self):
        for r in (regle('jours_ouvres', d(1, 4)), regle('mensuel', d(1, 4), mode='apres_fait')):
            self.assertEqual(regle_deplacee(r, d(1, 11), d(1, 12)), {})
        # jamais un départ après la fin de la série : elle s'arrête avec cette occurrence
        fin = regle('quotidien', d(1, 1), intervalle=3, date_fin=d(1, 9))
        self.change(fin, d(1, 7), d(1, 10), {}, None)


class SuivreLOuverteTests(TestCase):
    def setUp(self):
        self.u = fabriques.compte(fabriques.societe('serie'))
        self.client_ = APIClient()
        self.client_.force_authenticate(self.u)
        self.j = timezone.localdate()

    def le(self, jours):
        return self.j + datetime.timedelta(days=jours)

    def occurrence(self, r, jour, **champs):
        return fabriques.tache(self.u, recurrence=r, occurrence_du=jour, jour_prevu=jour, **champs)

    def serie(self, **champs):
        r = regle('quotidien', self.le(-6), intervalle=3, **champs)
        r.company_id, r.proprietaire = self.u.company_id, self.u
        r.save()
        for jours in (-6, -3):
            self.occurrence(r, self.le(jours), statut='fait')
        return r, self.occurrence(r, self.j)

    def post(self, chemin, corps=None):
        return self.client_.post(URL + chemin, corps or {}, format='json')

    def deplacer(self, tache, jour):
        tache.refresh_from_db()
        reponse = self.post(f'taches/{tache.pk}/planifier/', {
            'jour_prevu': jour.isoformat(), 'moment': '', 'quelque_jour': False, 'lock_version': tache.lock_version})
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    def suivre(self, r):
        reponse = self.client_.patch(f'{URL}recurrences/{r.pk}/', {'suivre_l_ouverte': True}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    def suivante(self, tache):
        return self.post(f'taches/{tache.pk}/terminer/').json()['suivante']

    def test_sans_repondre_seule_celle_ci_bouge(self):
        r, tache = self.serie()
        self.deplacer(tache, self.le(1))
        self.assertEqual(self.suivante(tache)['jour_prevu'], self.le(3).isoformat())

    def test_toutes_les_suivantes_partent_du_nouveau_jour(self):
        r, tache = self.serie()
        self.deplacer(tache, self.le(1))
        self.assertIsNotNone(self.suivre(r)['geste_id'])
        self.assertEqual(self.suivante(tache)['jour_prevu'], self.le(4).isoformat())

    def test_n_fois_garde_son_compte(self):
        r, tache = self.serie(fin_apres=4)  # deux faites, celle-ci, une encore
        self.deplacer(tache, self.le(1))
        self.suivre(r)
        r.refresh_from_db()
        self.assertEqual(r.fin_apres, 2)
        suivante = self.suivante(tache)
        self.assertEqual(suivante['jour_prevu'], self.le(4).isoformat())
        self.assertIsNone(self.suivante(Tache.objects.get(pk=suivante['id'])))

    def test_annuler_remet_la_regle_et_la_date_de_serie(self):
        r, tache = self.serie(fin_apres=4)
        self.deplacer(tache, self.le(1))
        geste = self.suivre(r)['geste_id']
        retour = self.post(f'gestes/{geste}/annuler/')
        self.assertEqual((retour.status_code, retour.json()['conflits']), (200, []))
        r.refresh_from_db()
        tache.refresh_from_db()
        self.assertEqual((r.date_debut, r.fin_apres, tache.occurrence_du), (self.le(-6), 4, self.j))

    def test_la_regle_d_un_autre_est_introuvable(self):
        r, _ = self.serie()
        voisin = APIClient()
        voisin.force_authenticate(fabriques.compte(self.u.company, nom='voisin'))
        self.assertEqual(voisin.patch(f'{URL}recurrences/{r.pk}/', {'suivre_l_ouverte': True}).status_code, 404)

    def heure(self, tache, r, **corps):
        """`tache` (09:00) passe à 11:00, la réponse `corps` part, on la fait : l'heure de la suivante."""
        Tache.objects.filter(pk=tache.pk).update(heure_debut=datetime.time(11))
        reponse = self.client_.patch(f'{URL}recurrences/{r.pk}/', corps, format='json') if corps else None
        if reponse is not None:
            self.assertEqual(reponse.status_code, 200, reponse.content[:300])
            self.assertEqual(reponse.json()['tache']['recurrence']['heure_serie'], corps['heure_serie'])
        return self.suivante(tache)['heure_debut'], reponse

    def test_heure_celle_ci_seulement_les_suivantes_gardent_la_leur(self):
        for fixee, attendue in (('09:00', '09:00'), ('', None)):  # '' : la série n'avait pas d'heure
            with self.subTest(fixee=fixee):
                r, tache = self.serie()
                self.assertEqual(self.heure(tache, r, heure_serie=fixee)[0], attendue)

    def test_heure_le_rappel_de_la_suivante_suit_l_heure_de_la_serie(self):
        for fixee, attendu in (('09:00', '08:45'), (None, '10:45')):  # celle-ci seulement ; toutes les suivantes
            with self.subTest(fixee=fixee):
                r, tache = self.serie(heure_serie=fixee)
                Tache.objects.filter(pk=tache.pk).update(heure_debut=datetime.time(11))
                Rappel.objects.create(company_id=tache.company_id, proprietaire=self.u, tache=tache, jour=self.j,
                                      heure=datetime.time(10, 45), ancre='jour_prevu', statut='envoye')
                suivante = Tache.objects.get(pk=self.suivante(tache)['id'])
                heures = Rappel.objects.filter(tache=suivante).values_list('heure', flat=True)
                self.assertEqual([h.strftime('%H:%M') for h in heures], [attendu])

    def test_heure_rappel_loin_de_l_heure_ou_qui_insiste(self):
        # 14 h, rappel 9 h, celle-ci à 10 h : il n'avait pas suivi, la suivante le garde, même jour changé en même temps
        # ou geste d'il y a dix jours. Qui insiste : suit en entier, minuit compris (`*` = le lendemain).
        for avant, apres, decale, vieux, poses in (
                ('14:00', '10:00', 0, False, ['09:00']), ('14:00', '10:00', 1, False, ['09:00']),
                ('14:00', '10:00', 0, True, ['09:00']),
                ('10:00', '14:00', 0, False, ['09:45', '09:55', '10:05']),
                ('10:00', '14:00', 0, False, ['10:00', '10:10', '10:20']),
                ('23:50', '14:00', 0, False, ['23:50', '00:00*', '00:10*'])):
            with self.subTest(poses=poses, apres=apres, decale=decale, vieux=vieux):
                r, tache = self.serie()
                demain = self.le(1)
                Tache.objects.filter(pk=tache.pk).update(
                    jour_prevu=demain, occurrence_du=demain, heure_debut=datetime.time.fromisoformat(avant))
                for h in poses:
                    Rappel.objects.create(
                        company_id=tache.company_id, proprietaire=self.u, tache=tache, ancre='jour_prevu',
                        jour=self.le(1 + h.count('*')), decalage_jours=h.count('*'),
                        heure=datetime.time.fromisoformat(h.strip('*')))
                tache.refresh_from_db()
                self.assertEqual(self.post(f'taches/{tache.pk}/planifier/', {
                    'jour_prevu': self.le(1 + decale).isoformat(), 'moment': '', 'heure_debut': apres,
                    'quelque_jour': False, 'lock_version': tache.lock_version}).status_code, 200)
                self.client_.patch(f'{URL}recurrences/{r.pk}/', {'heure_serie': avant}, format='json')
                if vieux:
                    GesteAnnulable.objects.update(created_at=timezone.now() - datetime.timedelta(days=10))
                    Rappel.objects.update(created_at=timezone.now() - datetime.timedelta(days=11))
                    purger(tache.company_id, timezone.localdate())
                suivante = self.suivante(tache)
                base = datetime.date.fromisoformat(suivante['jour_prevu'])
                rendus = [f"{x.heure:%H:%M}{'*' * (x.jour - base).days}" for x in Rappel.objects.filter(
                    tache=suivante['id']).order_by('jour', 'heure')]
                self.assertEqual(rendus, poses)

    def test_heure_un_rappel_deja_envoye_ne_revient_pas_deux_fois(self):
        # 14 h, rappel déjà envoyé, celle-ci mise après-demain à 10 h : il y est reposé ; la suivante a le sien, un seul
        for heure, repose in (('13:45', '09:45'), ('09:00', '09:00')):
            with self.subTest(heure=heure):
                r, tache = self.serie()
                hier = self.le(-1)
                Tache.objects.filter(pk=tache.pk).update(
                    jour_prevu=hier, occurrence_du=hier, heure_debut=datetime.time(14))
                Rappel.objects.create(company_id=tache.company_id, proprietaire=self.u, tache=tache, jour=hier,
                                      heure=datetime.time.fromisoformat(heure), ancre='jour_prevu', statut='envoye')
                tache.refresh_from_db()
                self.assertEqual(self.post(f'taches/{tache.pk}/planifier/', {
                    'jour_prevu': self.le(2).isoformat(), 'moment': '', 'heure_debut': '10:00', 'quelque_jour': False,
                    'lock_version': tache.lock_version}).status_code, 200)
                self.assertEqual(f"{Rappel.objects.get(tache=tache, statut='en_attente').heure:%H:%M}", repose)
                self.client_.patch(f'{URL}recurrences/{r.pk}/', {'heure_serie': '14:00'}, format='json')
                self.assertEqual([f'{x.heure:%H:%M}' for x in Rappel.objects.filter(
                    tache=self.suivante(tache)['id'])], [heure])

    def test_heure_toutes_les_suivantes_la_prennent(self):
        r, tache = self.serie()
        self.assertEqual(self.heure(tache, r)[0], '11:00')
        r, tache = self.serie(heure_serie='09:00')
        self.assertEqual(self.heure(tache, r, heure_serie=None)[0], '11:00')

    def test_heure_annuler_et_valeur_refusee(self):
        r, tache = self.serie()
        url = f'{URL}recurrences/{r.pk}/'
        geste = self.client_.patch(url, {'heure_serie': '09:00'}, format='json').json()['geste_id']
        self.assertEqual(self.post(f'gestes/{geste}/annuler/').json()['conflits'], [])
        r.refresh_from_db()
        self.assertIsNone(r.heure_serie)
        for valeur in ('9:00', '24:00', '09:60', 9):
            self.assertEqual(self.client_.patch(url, {'heure_serie': valeur}, format='json').status_code, 400)
