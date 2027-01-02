"""TCH35 — Rappels : poser (jour/heure ou ancre), retirer, répéter, recalcul d'ancre, annulés à la
clôture, ≤ 5 par tâche, ≤ 100 par compte, drapeau `hors_fenetre` (invariant 19).

Base requise (`TestCase`) : joué par la CI. Les jours sont relatifs à aujourd'hui (`timezone.localdate()`,
lu à la frontière des services).
"""
import datetime
from unittest import mock

from django.http import Http404
from django.test import TestCase
from django.utils import timezone
from rest_framework import serializers
from rest_framework.test import APIClient

from apps.taches.choix import SourceRappel, StatutRappel, StatutTache
from apps.taches.models.taches import Rappel
from apps.taches.services.gestes import annuler_geste, enregistrer_geste, op_champ
from apps.taches.services.planification import planifier
from apps.taches.services.rappels import (
    annuler_rappels,
    poser_rappel,
    recalculer_ancres,
    repeter_rappel,
    retirer_rappel,
)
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
