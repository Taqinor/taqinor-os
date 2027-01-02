"""TCH35 — Rappels : poser (jour/heure ou ancre), retirer, répéter, recalcul d'ancre, annulés à la
clôture, ≤ 5 par tâche, ≤ 100 par compte, drapeau `hors_fenetre` (invariant 19).

Base requise (`TestCase`) : joué par la CI. Les jours sont relatifs à aujourd'hui (`timezone.localdate()`,
lu à la frontière des services).
"""
import datetime
import threading
from unittest import mock

from django.db import connection
from django.db.models import Q
from django.http import Http404
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework import serializers
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.taches import balayage
from apps.taches.choix import (
    FamilleSuggestion, Source, SourceRappel, StatutRappel, StatutSuggestion, StatutTache)
from apps.taches.models.erp import SuggestionTache
from apps.taches.models.taches import Rappel, RegleRecurrence, Tache
from apps.taches.services.erp import fermer_taches
from apps.taches.services.gestes import annuler_geste, enregistrer_geste, op_champ
from apps.taches.services.planification import planifier
from apps.taches.services.rappels import (
    annuler_rappels,
    insister_rappel,
    poser_rappel,
    recalculer_ancres,
    repeter_rappel,
    retirer_rappel,
)
from apps.taches.services.taches import rouvrir_tache, terminer_tache
from apps.taches.tests import fabriques
from core.conflit_etat import ConflitEtat

NEUF_H = datetime.time(9, 0)


def _j(delta):
    return timezone.localdate() + datetime.timedelta(days=delta)


def _client(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


class RappelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a, cls.b = fabriques.societe('a'), fabriques.societe('b')
        cls.u1 = fabriques.compte(cls.a, nom='u1')
        cls.voisin = fabriques.compte(cls.a, nom='u2')
        cls.ailleurs = fabriques.compte(cls.b, nom='u1')

    def _rappel(self, tache, **champs):
        champs.setdefault('jour', _j(1))
        champs.setdefault('heure', NEUF_H)
        return Rappel.objects.create(company=tache.company, proprietaire=tache.proprietaire, tache=tache, **champs)

    # --- Poser ----------------------------------------------------------------------------

    def test_poser_un_rappel_absolu(self):
        tache = fabriques.tache(self.u1)
        resultat = poser_rappel(tache, acteur=self.u1, jour=_j(1), heure='09:00')
        rappel = Rappel.objects.get(pk=resultat.rappel.pk)
        self.assertEqual((rappel.jour, rappel.heure, rappel.statut, rappel.source, rappel.ancre),
                         (_j(1), NEUF_H, StatutRappel.EN_ATTENTE, SourceRappel.MANUEL, ''))
        self.assertEqual((rappel.company_id, rappel.proprietaire_id, rappel.tache_id),
                         (self.a.pk, self.u1.pk, tache.pk))
        self.assertEqual((resultat.geste.type, resultat.geste.message), ('rappel', 'Rappel posé demain à 09:00'))

    def test_poser_un_rappel_ancre_sur_l_echeance(self):
        tache = fabriques.tache(self.u1, echeance=_j(5))
        resultat = poser_rappel(tache, acteur=self.u1, ancre='echeance', decalage_jours=-1, heure='18:00')
        rappel = Rappel.objects.get(pk=resultat.rappel.pk)
        self.assertEqual((rappel.jour, rappel.ancre, rappel.decalage_jours), (_j(4), 'echeance', -1))

    def test_ancre_sans_date_refusee(self):
        tache = fabriques.tache(self.u1)
        # la tâche n'a pas d'échéance : refus d'ÉTAT de la tâche (409), même message sous `ancre`
        with self.assertRaises(ConflitEtat) as refus:
            poser_rappel(tache, acteur=self.u1, ancre='echeance', heure='18:00')
        self.assertEqual([str(m) for m in refus.exception.detail['ancre']],
                         ["Cette date n'est pas posée sur la tâche."])
        # un décalage hors de -7..0 est une erreur de FORME : 400, avant même de lire la tâche
        with self.assertRaises(serializers.ValidationError):
            poser_rappel(tache, acteur=self.u1, ancre='echeance', decalage_jours=-8, heure='18:00')
        self.assertFalse(Rappel.objects.exists())

    def test_un_moment_passe_est_refuse(self):
        a_onze_heures = timezone.make_aware(datetime.datetime(2026, 12, 5, 11, 0))
        jour = a_onze_heures.date()
        tache = fabriques.tache(self.u1, echeance=jour)
        ancien = self._rappel(tache, jour=jour, statut=StatutRappel.ENVOYE)
        with mock.patch('django.utils.timezone.now', return_value=a_onze_heures):
            for corps in ({'ancre': 'echeance', 'decalage_jours': -1, 'heure': '09:00'},
                          {'jour': jour, 'heure': '09:00'}):
                with self.subTest(corps=corps), self.assertRaises(ConflitEtat) as refus:
                    poser_rappel(tache, acteur=self.u1, **corps)
                self.assertEqual(refus.exception.detail['jour'], ['Ce moment est passé.'])
            with self.assertRaises(ConflitEtat):
                repeter_rappel(self.u1, ancien.pk, jour=jour, heure='10:59')
            self.assertEqual(list(Rappel.objects.values_list('pk', flat=True)), [ancien.pk])
            api = APIClient()
            api.force_authenticate(self.u1)
            url = f'/api/django/taches/taches/{tache.pk}/rappels/'
            refuse = api.post(url, {'jour': jour.isoformat(), 'heure': '10:00'}, format='json')
            self.assertEqual((refuse.status_code, refuse.json().get('jour')), (409, ['Ce moment est passé.']))
            for heure in ('11:00', '12:00'):  # la minute en cours et l'avenir restent acceptés
                reponse = api.post(url, {'jour': jour.isoformat(), 'heure': heure}, format='json')
                self.assertEqual(reponse.status_code, 200, reponse.content)
            poser_rappel(tache, acteur=self.u1, jour=jour, heure='09:00', refuser_passe=False)  # la saisie

    def test_question_titres_au_premier_rappel(self):
        tache = fabriques.tache(self.u1)
        self.assertTrue(poser_rappel(tache, acteur=self.u1, jour=_j(1), heure=NEUF_H).question_titres)
        fabriques.reglages(self.u1, titres_notifications_demande_le=timezone.now())
        self.assertFalse(poser_rappel(tache, acteur=self.u1, jour=_j(2), heure=NEUF_H).question_titres)

    def test_hors_fenetre_a_23_h(self):
        tache = fabriques.tache(self.u1)
        resultat = poser_rappel(tache, acteur=self.u1, jour=_j(1), heure=datetime.time(23, 0))
        self.assertTrue(resultat.hors_fenetre)

    def test_collecte_sans_geste(self):
        tache = fabriques.tache(self.u1)
        collecte = []
        resultat = poser_rappel(tache, acteur=self.u1, jour=_j(1), heure=NEUF_H, collecte=collecte)
        self.assertIsNone(resultat.geste)
        self.assertEqual(collecte, [{'op': 'creation', 'objet': 'rappel', 'id': resultat.rappel.pk}])

    def test_tache_d_un_autre_404_et_tache_close_refusee(self):
        a_lui = fabriques.tache(self.voisin)
        for acteur in (self.u1, self.ailleurs):
            with self.assertRaises(Http404):
                poser_rappel(a_lui, acteur=acteur, jour=_j(1), heure=NEUF_H)
        faite = fabriques.tache(self.u1, statut=StatutTache.FAIT, fait_le=timezone.now())
        with self.assertRaises(ConflitEtat) as refus:  # tâche close : refus d'état, 409
            poser_rappel(faite, acteur=self.u1, jour=_j(1), heure=NEUF_H)
        self.assertEqual([str(m) for m in refus.exception.detail['rappel']], ['Cette tâche est close.'])
        self.assertFalse(Rappel.objects.exists())

    # --- Plafonds (invariant 19) ----------------------------------------------------------

    def test_cinq_au_plus_par_tache(self):
        tache = fabriques.tache(self.u1)
        self._rappel(tache, statut=StatutRappel.ANNULE)  # un annulé ne compte pas
        for n in range(5):
            poser_rappel(tache, acteur=self.u1, jour=_j(n + 1), heure=NEUF_H)
        with self.assertRaises(ConflitEtat) as ctx:  # plafond atteint : refus d'état, 409
            poser_rappel(tache, acteur=self.u1, jour=_j(9), heure=NEUF_H)
        self.assertEqual([str(m) for m in ctx.exception.detail['rappel']], ['5 rappels au plus par tâche.'])
        self.assertEqual(Rappel.objects.filter(statut=StatutRappel.EN_ATTENTE).count(), 5)

    def test_cent_au_plus_par_compte(self):
        taches = [fabriques.tache(self.u1) for _ in range(20)]
        Rappel.objects.bulk_create([
            Rappel(company=self.a, proprietaire=self.u1, tache=tache, jour=_j(1), heure=NEUF_H)
            for tache in taches for _ in range(5)])
        nouvelle = fabriques.tache(self.u1)
        with self.assertRaises(ConflitEtat) as refus:  # plafond du compte atteint : refus d'état, 409
            poser_rappel(nouvelle, acteur=self.u1, jour=_j(1), heure=NEUF_H)
        self.assertEqual([str(m) for m in refus.exception.detail['rappel']],
                         ['100 rappels en attente au plus.'])
        autre = fabriques.tache(self.voisin)
        poser_rappel(autre, acteur=self.voisin, jour=_j(1), heure=NEUF_H)  # plafond par compte

    # --- Ancres ---------------------------------------------------------------------------

    def test_ancre_qui_bouge_recalcule_le_jour(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        rappel = poser_rappel(tache, acteur=self.u1, ancre='jour_prevu', heure=NEUF_H).rappel
        resultat = planifier(tache, acteur=self.u1, jour_prevu=_j(4))
        rappel.refresh_from_db()
        self.assertEqual((rappel.jour, rappel.statut), (_j(4), StatutRappel.EN_ATTENTE))
        annuler_geste(self.u1, resultat.geste.pk)
        rappel.refresh_from_db()
        self.assertEqual(rappel.jour, _j(2))

    def test_ancre_reculee_dans_le_passe_annule_et_le_dit(self):
        """TT-35 : ramenée à aujourd'hui, « la veille à 9 h » est passée — le rappel est annulé, et c'est dit."""
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        rappel = poser_rappel(tache, acteur=self.u1, ancre='jour_prevu', decalage_jours=-1, heure=NEUF_H).rappel
        corps = {'jour_prevu': _j(0).isoformat(), 'lock_version': tache.lock_version}
        reponse = _client(self.u1).post(f'/api/django/taches/taches/{tache.pk}/planifier/', corps, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertIn({'code': 'rappel_passe', 'message': 'Rappel annulé : son heure est passée.'},
                      reponse.json()['avertissements'])
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)
        annuler_geste(self.u1, reponse.json()['geste_id'])
        rappel.refresh_from_db()
        self.assertEqual((rappel.statut, rappel.jour), (StatutRappel.EN_ATTENTE, _j(1)))

    def test_ancre_reculee_vers_un_moment_a_venir_suit_sans_avertir(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(4))
        rappel = poser_rappel(tache, acteur=self.u1, ancre='jour_prevu', decalage_jours=-1, heure=NEUF_H).rappel
        resultat = planifier(tache, acteur=self.u1, jour_prevu=_j(2))
        rappel.refresh_from_db()
        self.assertEqual((rappel.statut, rappel.jour), (StatutRappel.EN_ATTENTE, _j(1)))
        self.assertNotIn('rappel_passe', [a['code'] for a in resultat.avertissements])

    def test_ancre_effacee_annule(self):
        tache = fabriques.tache(self.u1, jour_prevu=_j(2))
        ancre = poser_rappel(tache, acteur=self.u1, ancre='jour_prevu', heure=NEUF_H).rappel
        absolu = poser_rappel(tache, acteur=self.u1, jour=_j(3), heure=NEUF_H).rappel
        planifier(tache, acteur=self.u1, jour_prevu=None)
        ancre.refresh_from_db()
        absolu.refresh_from_db()
        self.assertEqual((ancre.statut, absolu.statut), (StatutRappel.ANNULE, StatutRappel.EN_ATTENTE))

    def test_recalculer_ancres_sur_l_echeance(self):
        tache = fabriques.tache(self.u1, echeance=_j(5))
        rappel = poser_rappel(tache, acteur=self.u1, ancre='echeance', decalage_jours=-2, heure=NEUF_H).rappel
        tache.echeance = _j(10)
        tache.save()
        collecte = []
        ops = recalculer_ancres(tache, collecte)
        rappel.refresh_from_db()
        self.assertEqual(rappel.jour, _j(8))
        self.assertEqual(ops, collecte)

    # --- Clôture, retirer, répéter -----------------------------------------------------------

    def test_cloture_annule_les_rappels_en_attente(self):
        tache = fabriques.tache(self.u1)
        en_attente = self._rappel(tache)
        envoye = self._rappel(tache, statut=StatutRappel.ENVOYE)
        ops = annuler_rappels(tache)
        en_attente.refresh_from_db()
        envoye.refresh_from_db()
        self.assertEqual((en_attente.statut, envoye.statut), (StatutRappel.ANNULE, StatutRappel.ENVOYE))
        self.assertEqual(len(ops), 1)

    def test_retirer_puis_annuler_le_retrait(self):
        tache = fabriques.tache(self.u1)
        rappel = self._rappel(tache)
        geste = retirer_rappel(self.u1, rappel.pk)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)
        self.assertIsNone(retirer_rappel(self.u1, rappel.pk))  # idempotent
        annuler_geste(self.u1, geste.pk)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)

    def test_rappel_d_un_autre_404(self):
        rappel = self._rappel(fabriques.tache(self.voisin))
        with self.assertRaises(Http404):
            retirer_rappel(self.u1, rappel.pk)
        with self.assertRaises(Http404):
            repeter_rappel(self.ailleurs, rappel.pk, dans_minutes=10)

    def test_repeter_a_un_jour_et_une_heure(self):
        tache = fabriques.tache(self.u1)
        envoye = self._rappel(tache, statut=StatutRappel.ENVOYE)
        resultat = repeter_rappel(self.u1, envoye.pk, jour=_j(1), heure='09:00')
        nouveau = Rappel.objects.get(pk=resultat.rappel.pk)
        self.assertEqual((nouveau.jour, nouveau.heure, nouveau.source, nouveau.tache_id),
                         (_j(1), NEUF_H, SourceRappel.REPETITION, tache.pk))
        self.assertEqual(resultat.geste.type, 'rappel')

    def test_repeter_dans_une_heure(self):
        tache = fabriques.tache(self.u1)
        envoye = self._rappel(tache, statut=StatutRappel.ENVOYE)
        avant = timezone.localtime().replace(tzinfo=None)
        resultat = repeter_rappel(self.u1, envoye.pk, dans_minutes=60)
        apres = timezone.localtime().replace(tzinfo=None)
        sonne = datetime.datetime.combine(resultat.rappel.jour, resultat.rappel.heure)
        self.assertLessEqual(avant + datetime.timedelta(minutes=59), sonne)
        self.assertLessEqual(sonne, apres + datetime.timedelta(minutes=60))
        self.assertEqual(resultat.geste.message, 'Rappel dans 1 h')


class AnnulerUnRappelPasseTests(TestCase):
    """« Annuler » ne remet jamais en attente un rappel dont l'heure est passée ; le reste s'annule."""

    @classmethod
    def setUpTestData(cls):
        cls.u1 = fabriques.compte(fabriques.societe('a'), nom='u1')

    def _hier(self, tache, **champs):
        return Rappel.objects.create(company=tache.company, proprietaire=self.u1, tache=tache, jour=_j(-1),
                                     heure=NEUF_H, **champs)

    def test_un_rappel_deja_sonne_sonne_de_nouveau_le_jour_du_report(self):
        # semaine simulée : « demain 10 h rappelle-moi », reportée au lendemain, ne sonnait plus
        tache = fabriques.tache(self.u1, jour_prevu=_j(-1))
        sonne = self._hier(tache, ancre='jour_prevu', statut=StatutRappel.ENVOYE)
        self._hier(tache, ancre='jour_prevu', statut=StatutRappel.ENVOYE, source=SourceRappel.REPETITION)
        geste = planifier(tache, acteur=self.u1, jour_prevu=_j(2)).geste
        nouveau = Rappel.objects.get(tache=tache, statut=StatutRappel.EN_ATTENTE)
        self.assertEqual((nouveau.jour, nouveau.heure, nouveau.ancre), (_j(2), NEUF_H, 'jour_prevu'))
        planifier(tache, acteur=self.u1, jour_prevu=_j(3))
        self.assertEqual(Rappel.objects.get(tache=tache, statut=StatutRappel.EN_ATTENTE).jour, _j(3))  # jamais deux
        planifier(tache, acteur=self.u1, jour_prevu=_j(2))
        annuler_geste(self.u1, geste.pk)
        self.assertFalse(Rappel.objects.filter(tache=tache, statut=StatutRappel.EN_ATTENTE).exists())
        sonne.refresh_from_db()
        self.assertEqual(sonne.statut, StatutRappel.ENVOYE)

    def test_annuler_un_retrait_ne_repose_pas_un_rappel_passe(self):
        rappel = self._hier(fabriques.tache(self.u1))
        bilan = annuler_geste(self.u1, retirer_rappel(self.u1, rappel.pk).pk)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)
        self.assertEqual(bilan, {'restaurees': [], 'conflits': [], 'deja': False})

    def test_le_reste_du_geste_s_annule(self):
        tache = fabriques.tache(self.u1, titre='Avant')
        rappel = self._hier(tache)
        ops = annuler_rappels(tache)
        tache.titre = 'Après'
        tache.save()
        ops.append(op_champ('tache', tache, 'titre', 'Avant'))
        annuler_geste(self.u1, enregistrer_geste(self.u1, 'rappel', 'Rappel', ops).pk)
        rappel.refresh_from_db()
        tache.refresh_from_db()
        self.assertEqual((tache.titre, rappel.statut), ('Avant', StatutRappel.ANNULE))

    def test_annuler_un_deplacement_qui_ramene_au_passe_annule_le_rappel(self):
        tache = fabriques.tache(self.u1)
        rappel = self._hier(tache, ancre='jour_prevu')
        rappel.jour = _j(3)
        rappel.save()
        geste = enregistrer_geste(self.u1, 'rappel', 'Rappel', [op_champ('rappel', rappel, 'jour', _j(-1))])
        annuler_geste(self.u1, geste.pk)
        rappel.refresh_from_db()
        self.assertEqual((rappel.statut, rappel.jour), (StatutRappel.ANNULE, _j(-1)))

    def test_un_rappel_a_venir_est_repose(self):
        rappel = self._hier(fabriques.tache(self.u1))
        Rappel.objects.filter(pk=rappel.pk).update(jour=_j(2))
        annuler_geste(self.u1, retirer_rappel(self.u1, rappel.pk).pk)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)


def _a(jour, heure):
    return timezone.make_aware(datetime.datetime.combine(jour, heure))


class CheminsDuRappelTests(TestCase):
    """Chaque chemin d'un rappel jusqu'à l'envoi : le balayage passe, on compte ce qui a vraiment sonné."""

    @classmethod
    def setUpTestData(cls):
        cls.a = fabriques.societe('a')
        cls.u1 = fabriques.compte(cls.a, nom='u1')

    def _tache(self, **champs):
        champs.setdefault('jour_prevu', _j(1))
        return fabriques.tache(self.u1, **champs)

    def _rappel_a(self, tache, heure=NEUF_H, **champs):
        return poser_rappel(tache, acteur=self.u1, heure=heure, ancre='jour_prevu', **champs).rappel

    def _sonneries(self, jour, heure):
        """Combien ce passage du balayage en envoie."""
        avant = self._recues().count()
        balayage.executer(_a(jour, heure))
        return self._recues().count() - avant

    def _recues(self):
        return Notification.objects.filter(recipient=self.u1, event_type=EventType.TACHES_RAPPEL)

    def test_pose_puis_encore_dix_minutes(self):
        rappel = self._rappel_a(self._tache())
        self.assertEqual(self._sonneries(_j(1), datetime.time(8, 59)), 0)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 1)
        repeter_rappel(self.u1, rappel.pk, jour=_j(1), heure=datetime.time(9, 10))
        self.assertEqual(self._sonneries(_j(1), datetime.time(9, 9)), 0)
        self.assertEqual(self._sonneries(_j(1), datetime.time(9, 10)), 1)
        self.assertEqual(self._sonneries(_j(1), datetime.time(9, 11)), 0)

    def test_deux_touchers_sur_encore_dix_minutes_une_seule_sonnerie(self):
        rappel = self._rappel_a(self._tache())
        premier = repeter_rappel(self.u1, rappel.pk, jour=_j(1), heure=datetime.time(9, 10))
        second = repeter_rappel(self.u1, rappel.pk, jour=_j(1), heure=datetime.time(9, 10))
        self.assertEqual((second.rappel.pk, second.geste), (premier.rappel.pk, None))
        self.assertEqual(Rappel.objects.filter(statut=StatutRappel.EN_ATTENTE).count(), 2)

    def test_reportee_sonne_le_nouveau_jour_seulement(self):
        tache = self._tache()
        self._rappel_a(tache)
        planifier(tache, acteur=self.u1, jour_prevu=_j(4))
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)
        self.assertEqual(self._sonneries(_j(4), NEUF_H), 1)

    def test_l_heure_change_le_rappel_pose_juste_avant_la_suit(self):
        tache = self._tache(heure_debut=datetime.time(10, 0), moment='matin')
        quart = self._rappel_a(tache, datetime.time(9, 45))
        matin = self._rappel_a(tache, datetime.time(8, 0))  # « rappel 8 h » pour 10 h : choisi, il reste
        geste = planifier(tache, acteur=self.u1, jour_prevu=_j(2), heure_debut=datetime.time(15, 0)).geste
        quart.refresh_from_db()
        matin.refresh_from_db()
        self.assertEqual((quart.jour, quart.heure), (_j(2), datetime.time(14, 45)))
        self.assertEqual((matin.jour, matin.heure), (_j(2), datetime.time(8, 0)))
        annuler_geste(self.u1, geste.pk)
        quart.refresh_from_db()
        self.assertEqual((quart.jour, quart.heure), (_j(1), datetime.time(9, 45)))

    def test_deja_sonne_puis_reportee_plus_tard_le_meme_jour_sonne_a_la_nouvelle_heure(self):
        tache = self._tache(heure_debut=datetime.time(10, 0), moment='matin')
        self._rappel_a(tache, datetime.time(10, 0))
        self.assertEqual(self._sonneries(_j(1), datetime.time(10, 0)), 1)
        planifier(tache, acteur=self.u1, jour_prevu=_j(1), heure_debut=datetime.time(15, 0))
        self.assertEqual(self._sonneries(_j(1), datetime.time(15, 0)), 1)

    def test_plus_tard_fait_taire(self):
        tache = self._tache()
        self._rappel_a(tache)
        planifier(tache, acteur=self.u1, jour_prevu=None, quelque_jour=True)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)

    def test_close_par_l_erp_rien_ne_sonne(self):
        tache = self._tache(source=Source.SUGGESTION)
        rappel = self._rappel_a(tache)
        insister_rappel(self.u1, rappel.pk, True)
        SuggestionTache.objects.create(
            company=self.a, proprietaire=self.u1, famille=FamilleSuggestion.values[0], cle='c', titre_propose='t',
            statut=StatutSuggestion.ACCEPTEE, tache=tache)
        self.assertEqual(fermer_taches(self.a.pk, 'devis_refuse', Q(cle='c')), 1)
        self.assertEqual([self._sonneries(_j(1), datetime.time(9, m)) for m in (0, 10, 20)], [0, 0, 0])
        with self.assertRaises(ConflitEtat):  # « Encore 10 min » depuis une notification restée à l'écran
            repeter_rappel(self.u1, rappel.pk, dans_minutes=10)

    def test_annuler_rouvrir_fait_taire_le_rappel_pose_entre_temps(self):
        tache = self._tache()
        terminer_tache(self.u1, tache.pk)
        rouverte = rouvrir_tache(self.u1, tache.pk).geste
        rappel = self._rappel_a(tache)
        annuler_geste(self.u1, rouverte.pk)
        self.assertEqual(Tache.objects.get(pk=tache.pk).statut, StatutTache.FAIT)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)

    def test_annuler_un_retrait_sur_une_tache_faite_entre_temps(self):
        tache = self._tache()
        rappel = self._rappel_a(tache)
        retrait = retirer_rappel(self.u1, rappel.pk)
        terminer_tache(self.u1, tache.pk)
        annuler_geste(self.u1, retrait.pk)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ANNULE)

    def test_tache_close_hors_des_services_l_envoi_la_relit(self):
        tache = self._tache()
        rappel = self._rappel_a(tache)
        for statut in (StatutTache.FAIT, StatutTache.ANNULE):
            Tache.objects.filter(pk=tache.pk).update(statut=statut)
            self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)
        balayage.executer(_a(_j(1), datetime.time(11, 30)))
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.MANQUE)

    def test_en_attente_de_quelqu_un_sonne_quand_meme(self):
        self._rappel_a(self._tache(statut=StatutTache.EN_ATTENTE))
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 1)

    def test_compte_desactive_puis_reactive_rien_de_l_arrete_ne_sonne(self):
        rappel = self._rappel_a(self._tache())
        plus_tard = self._rappel_a(self._tache(jour_prevu=_j(5)))
        type(self.u1).objects.filter(pk=self.u1.pk).update(is_active=False)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)
        balayage.executer(_a(_j(1), datetime.time(11, 1)))
        type(self.u1).objects.filter(pk=self.u1.pk).update(is_active=True)
        self.assertEqual(self._sonneries(_j(2), NEUF_H), 0)  # aucune rafale
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.MANQUE)
        self.assertEqual(self._sonneries(_j(5), NEUF_H), 1)
        plus_tard.refresh_from_db()
        self.assertEqual(plus_tard.statut, StatutRappel.ENVOYE)

    def test_acces_termine_rien_ne_sonne(self):
        self._rappel_a(self._tache())
        type(self.u1).objects.filter(pk=self.u1.pk).update(acces_jusquau=_j(-1))
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 0)
        type(self.u1).objects.filter(pk=self.u1.pk).update(acces_jusquau=_j(0))  # dernier jour compris
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 1)

    def _serie(self):
        regle = RegleRecurrence.objects.create(
            company=self.a, proprietaire=self.u1, frequence='quotidien', intervalle=7, date_debut=_j(1))
        return self._tache(recurrence=regle, occurrence_du=_j(1), titre='Rapport')

    def test_une_serie_sonne_a_chaque_occurrence(self):
        tache = self._serie()
        self._rappel_a(tache)
        retire = self._rappel_a(tache, datetime.time(17, 0))
        retirer_rappel(self.u1, retire.pk)
        self.assertEqual(self._sonneries(_j(1), NEUF_H), 1)
        faite = terminer_tache(self.u1, tache.pk)
        herites = Rappel.objects.filter(tache=faite.suivante)
        self.assertEqual([(r.jour, r.heure, r.ancre) for r in herites], [(_j(8), NEUF_H, 'jour_prevu')])
        self.assertEqual(self._sonneries(_j(8), NEUF_H), 1)

    def test_annuler_faite_retire_la_suivante_et_son_rappel(self):
        tache = self._serie()
        rappel = self._rappel_a(tache)
        faite = terminer_tache(self.u1, tache.pk)
        self.assertEqual(Rappel.objects.filter(tache=faite.suivante, statut=StatutRappel.EN_ATTENTE).count(), 1)
        self.assertEqual(annuler_geste(self.u1, faite.geste.pk)['conflits'], [])
        self.assertFalse(Rappel.objects.filter(tache=faite.suivante, statut=StatutRappel.EN_ATTENTE).exists())
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)
        self.assertEqual(self._sonneries(_j(8), NEUF_H), 0)


class DeuxAppareilsTests(TransactionTestCase):
    """Le même geste au même instant sur deux connexions : jamais deux rappels identiques."""

    def setUp(self):
        self.u1 = fabriques.compte(fabriques.societe('a'), nom='u1')

    def _ensemble(self, geste):
        """`geste()` joué deux fois au même instant → ses deux résultats."""
        depart, rendus = threading.Barrier(2), []

        def jouer():
            try:
                depart.wait(timeout=10)
                rendus.append(geste())
            finally:
                connection.close()

        fils = [threading.Thread(target=jouer) for _ in range(2)]
        for fil in fils:
            fil.start()
        for fil in fils:
            fil.join(timeout=30)
        return rendus

    def _poster(self, chemin, corps):
        return _client(self.u1).post(f'/api/django/taches/{chemin}', corps, format='json').status_code

    def _sonne(self, **champs):
        tache = fabriques.tache(self.u1, jour_prevu=timezone.localdate())
        return tache, Rappel.objects.create(
            company=tache.company, proprietaire=self.u1, tache=tache, jour=_j(-1), heure=NEUF_H,
            ancre='jour_prevu', statut=StatutRappel.ENVOYE, **champs)

    def test_deux_reports_de_la_meme_tache(self):
        for tour in range(4):
            with self.subTest(tour=tour):
                tache, _ = self._sonne()
                corps = {'jour_prevu': _j(3).isoformat(), 'lock_version': tache.lock_version}
                codes = self._ensemble(lambda: self._poster(f'taches/{tache.pk}/planifier/', corps))
                self.assertEqual(sorted(codes), [200, 409])
                self.assertEqual([r.jour for r in Rappel.objects.filter(tache=tache, statut='en_attente')], [_j(3)])

    def test_deux_reports_sans_version(self):
        # le lot, le décalage d'un projet et le Copilote appellent le service sans version : le verrou seul protège
        for tour in range(6):
            with self.subTest(tour=tour):
                tache, _ = self._sonne()
                rendus = self._ensemble(lambda: planifier(tache.pk, acteur=self.u1, jour_prevu=_j(3)))
                self.assertEqual(len(rendus), 2)
                self.assertEqual([r.jour for r in Rappel.objects.filter(tache=tache, statut='en_attente')], [_j(3)])

    def test_deux_encore_demain_9_h(self):
        for tour in range(4):
            with self.subTest(tour=tour):
                tache, rappel = self._sonne()
                corps = {'jour': _j(1).isoformat(), 'heure': '09:00'}
                codes = self._ensemble(lambda: self._poster(f'rappels/{rappel.pk}/repeter/', corps))
                self.assertEqual(codes, [200, 200])
                self.assertEqual(Rappel.objects.filter(tache=tache, statut='en_attente').count(), 1)
