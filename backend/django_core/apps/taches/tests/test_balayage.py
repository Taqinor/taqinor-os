"""TCH98 — le balayage de chaque minute `balayage.executer(maintenant)` (reference/api.md §9 ; regles.md
« Les sollicitations », « Activation par étapes et coupe-circuit »).

Base requise (`TestCase`). Horloge injectée (`maintenant`), jamais vivante ; J = mardi 17/11/2026, jour
ouvré, fenêtre des messages de la société 08:30-20:00 (défauts de `crm.horaires`). Chaque test relit
l'état STOCKÉ (`Notification`, `Rappel`, `IncitationCoach`) — jamais un espion à la place du résultat.
"""
import datetime
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications import services
from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.taches import balayage, sweeps
from apps.taches.choix import CanalIncitation, StatutRappel
from apps.taches.models.presence import ReglagesSociete
from apps.taches.models.rythme import IncitationCoach, Preference
from apps.taches.models.taches import Rappel
from apps.taches.moteur import sollicitations as regles
from apps.taches.services.taches import terminer_tache
from apps.taches.tests import fabriques
from authentication.models import AppartenanceSociete

J = datetime.date(2026, 11, 17)
CANARI = 'Canari-X3K'
TYPES_TACHES = (EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR, EventType.TACHES_RELANCE,
                EventType.TACHES_RAPPEL)


def a(heure, minute=0, jour=J):
    """Instant local (fuseau de la société) du jour `jour`."""
    return timezone.make_aware(datetime.datetime.combine(jour, datetime.time(heure, minute)))


class BalayageTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.societe = fabriques.societe('a')
        cls.u1 = fabriques.compte(cls.societe, nom='u1')
        cls.reglages = fabriques.reglages(cls.u1)

    # --- aides ------------------------------------------------------------------------------------

    def notifications(self, *types):
        return Notification.objects.filter(recipient=self.u1, event_type__in=types or TYPES_TACHES)

    def rappel(self, heure, minute=0, *, jour=J, tache=None):
        tache = tache or fabriques.tache(self.u1, jour_prevu=jour)
        return Rappel.objects.create(company=self.societe, proprietaire=self.u1, tache=tache, jour=jour,
                                     heure=datetime.time(heure, minute))

    def dire(self, cle, valeur):
        Preference.objects.create(company=self.societe, proprietaire=self.u1, cle=cle, valeur=valeur)

    def marqueur(self, type_, jour=J):
        return IncitationCoach.objects.create(company=self.societe, proprietaire=self.u1, type=type_, jour=jour,
                                              cle='', canal=CanalIncitation.PUSH, montre_le=a(8, 30, jour))

    def couper(self, actif=False):
        ReglagesSociete.objects.update_or_create(company=self.societe, defaults={'balayage_actif': actif})

    # --- rappels posés -----------------------------------------------------------------------------

    def test_rappel_du_envoye_une_fois_rejouer_n_envoie_rien_de_plus(self):
        rappel = self.rappel(15, 0)
        self.assertEqual(balayage.executer(a(14, 59))['rappels'], 0)
        self.assertFalse(self.notifications().exists())
        balayage.executer(a(15, 0))
        balayage.executer(a(15, 0))
        balayage.executer(a(15, 1))
        rappel.refresh_from_db()
        self.assertEqual((rappel.statut, rappel.envoye_le), (StatutRappel.ENVOYE, a(15, 0)))
        notification = self.notifications(EventType.TACHES_RAPPEL).get()
        self.assertEqual(notification.title, 'Rappel')
        self.assertEqual(notification.link, f'/taches/aujourdhui?tache={rappel.tache_id}')

    def insister(self, rappel):
        client = APIClient()
        client.force_authenticate(self.u1)
        reponse = client.post(f'/api/django/taches/rappels/{rappel.pk}/repeter/', {'insister': True},
                              format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)

    def test_un_rappel_insistant_sonne_trois_fois_au_plus(self):
        self.insister(self.rappel(16, 30))
        for minute in range(30, 75):
            balayage.executer(a(16 + minute // 60, minute % 60))
        self.assertEqual(self.notifications(EventType.TACHES_RAPPEL).count(), 3)

    def test_un_rappel_insistant_se_tait_une_fois_la_tache_faite(self):
        rappel = self.rappel(16, 30)
        self.insister(rappel)
        terminer_tache(self.u1, rappel.tache_id, maintenant=a(16, 0), aujourdhui=J)
        for minute in range(30, 60):
            balayage.executer(a(16, minute))
        self.assertFalse(self.notifications(EventType.TACHES_RAPPEL).exists())

    def test_jamais_par_e_mail_meme_regle_par_le_role_ou_la_personne(self):
        """textes.md §6 : un Administrateur qui allume l'e-mail pour un rôle ne reçoit jamais les messages d'autrui."""
        from django.core import mail

        from apps.notifications.defauts_role import regler
        from apps.notifications.models import NotificationPreference
        fabriques.tache(self.u1, jour_prevu=J)
        self.u1.email = 'u1@exemple.ma'
        self.u1.save(update_fields=['email'])
        for source in ('role', 'personne'):
            with self.subTest(source=source), mock.patch.object(services, '_is_email_configured', return_value=True):
                if source == 'role':
                    regler(self.societe, self.u1.role, [{'event_type': t, 'email': True} for t in TYPES_TACHES])
                else:
                    for type_ in TYPES_TACHES:
                        NotificationPreference.objects.create(
                            company=self.societe, user=self.u1, event_type=type_, email=True)
                self.assertTrue(services.resolve_prefs(self.u1, EventType.TACHES_RAPPEL)['email'])
                IncitationCoach.objects.all().delete()
                self.rappel(15, 0)
                with self.captureOnCommitCallbacks(execute=True):
                    balayage.executer(a(8, 30))
                    balayage.executer(a(15, 0))
                    balayage.envoyer_test(self.u1)
                self.assertTrue(self.notifications(EventType.TACHES_PLAN_DU_JOUR).exists())
                self.assertTrue(self.notifications(EventType.TACHES_RAPPEL).exists())
                self.assertEqual(mail.outbox, [])

    def test_rappels_de_la_meme_minute_groupes(self):
        premier, second = self.rappel(15, 0), self.rappel(15, 0)
        self.assertEqual(balayage.executer(a(15, 0))['rappels'], 1)
        notification = self.notifications(EventType.TACHES_RAPPEL).get()
        self.assertEqual(notification.body, "C'est l'heure : 2 tâches à 15 h.")  # variante(17/11) = 2
        self.assertEqual(notification.link, '/taches/aujourdhui')
        self.assertEqual(set(Rappel.objects.filter(pk__in=[premier.pk, second.pk]).values_list('statut', flat=True)),
                         {StatutRappel.ENVOYE})

    def test_la_notification_dit_l_heure_de_la_tache_pas_celle_de_l_envoi(self):
        # semaine simulée : tâche à 16 h rappelée à 15 h, la cloche disait « 1 tâche à 15 h »
        def corps(*rappels):
            balayage.executer(a(15, 0))
            notification = self.notifications(EventType.TACHES_RAPPEL).latest('pk')
            self.assertFalse(Rappel.objects.filter(pk__in=[r.pk for r in rappels], statut=StatutRappel.EN_ATTENTE))
            return notification.body

        def tache(heure, jour=J):
            return fabriques.tache(self.u1, jour_prevu=jour, heure_debut=datetime.time(heure))

        self.assertEqual(corps(self.rappel(15, 0, tache=tache(16))), 'Une tâche à 16 h.')
        self.assertEqual(corps(self.rappel(15, 0, tache=tache(16)), self.rappel(15, 0, tache=tache(17))),
                         'Rappel de 15 h : 2 tâches.')
        demain = tache(9, J + datetime.timedelta(days=1))
        self.assertEqual(corps(self.rappel(15, 0, tache=demain)), 'Rappel de 15 h : 1 tâche.')

    def test_rappel_manque_au_dela_de_deux_heures_jamais_envoye(self):
        en_retard, juste = self.rappel(12, 59), self.rappel(13, 0)
        resultat = balayage.executer(a(15, 0))
        en_retard.refresh_from_db()
        juste.refresh_from_db()
        self.assertEqual((resultat['manques'], en_retard.statut), (1, StatutRappel.MANQUE))
        self.assertEqual(juste.statut, StatutRappel.ENVOYE)  # retard de 2 h pile : pas « plus de 2 h »
        self.assertEqual(self.notifications(EventType.TACHES_RAPPEL).count(), 1)

    def test_corps_sans_titre_par_defaut(self):
        tache = fabriques.tache(self.u1, titre=CANARI, jour_prevu=J)
        self.rappel(15, 0, tache=tache)
        balayage.executer(a(15, 0))
        notification = self.notifications(EventType.TACHES_RAPPEL).get()
        self.assertNotIn('Canari', notification.title + notification.body)
        self.assertEqual(notification.body, "C'est l'heure : 1 tâche à 15 h.")

    def test_pt10_la_cloche_nomme_la_tache_le_push_jamais(self):
        """Décision du fondateur (02/01/2027) : `phrase` (cloche) nomme la tâche ; `title`/`body` (push, e-mail) non."""
        self.rappel(15, 0, tache=fabriques.tache(self.u1, titre=CANARI, jour_prevu=J))
        self.rappel(15, 5, tache=fabriques.tache(self.u1, titre='Canari-Secret', jour_prevu=J, confidentiel=True))
        with mock.patch('apps.notifications.services._dispatch_webpush', return_value=1) as push, \
                self.captureOnCommitCallbacks(execute=True):
            balayage.executer(a(15, 0))
            balayage.executer(a(15, 5))
        ordinaire, secrete = self.notifications(EventType.TACHES_RAPPEL).order_by('pk')
        self.assertEqual(ordinaire.phrase, f'« {CANARI} » · 15 h')
        self.assertEqual(secrete.phrase, '')
        self.assertNotIn('Canari', ordinaire.title + ordinaire.body + secrete.title + secrete.body)
        self.assertGreaterEqual(push.call_count, 2)
        self.assertNotIn('Canari', repr(push.call_args_list))

    def test_pt10_le_message_du_matin_aussi(self):
        fabriques.tache(self.u1, titre=CANARI, jour_prevu=J)
        balayage.executer(a(8, 30))
        matin = self.notifications(EventType.TACHES_PLAN_DU_JOUR).get()
        self.assertIn(f'En tête : « {CANARI} ».', matin.phrase)
        self.assertNotIn('Canari', matin.title + matin.body)

    def test_titre_seulement_si_demande_et_jamais_pour_une_confidentielle(self):
        self.reglages.titres_notifications = True
        self.reglages.save(update_fields=['titres_notifications'])
        ordinaire = fabriques.tache(self.u1, titre=CANARI, jour_prevu=J)
        confidentielle = fabriques.tache(self.u1, titre='Canari-Secret', jour_prevu=J, confidentiel=True)
        self.rappel(15, 0, tache=ordinaire)
        self.rappel(15, 5, tache=confidentielle)
        balayage.executer(a(15, 0))
        balayage.executer(a(15, 5))
        corps = list(self.notifications(EventType.TACHES_RAPPEL).order_by('pk').values_list('body', flat=True))
        self.assertEqual(corps[0], f'« {CANARI} » · 15 h')  # le canari est vivant
        self.assertNotIn('Canari', corps[1])

    def test_compte_inactif_rien(self):
        self.rappel(15, 0)
        self.u1.is_active = False
        self.u1.save(update_fields=['is_active'])
        balayage.executer(a(8, 30))
        balayage.executer(a(15, 0))
        self.assertFalse(Notification.objects.filter(recipient=self.u1).exists())

    def test_compte_sans_taches_voir_ni_sollicitation_ni_rappel(self):
        """Un rôle vidé de `taches_voir` (invariant 28) : `aujourdhui/` répond 403, le balayage ne lui
        envoie rien (relu à chaque passage) ; le droit rendu, l'envoi reprend sans rafale."""
        self.reglages.titres_notifications = True
        self.reglages.save(update_fields=['titres_notifications'])
        fabriques.tache(self.u1, titre=CANARI, jour_prevu=J)
        rappel = self.rappel(15, 0)
        role = self.u1.role
        role.permissions = []
        role.save(update_fields=['permissions'])
        api = APIClient()
        api.force_authenticate(self.u1)
        self.assertEqual(api.get('/api/django/taches/aujourdhui/').status_code, 403)
        self.assertEqual(balayage.executer(a(8, 30))['sollicitations'], 0)
        self.assertEqual(balayage.executer(a(15, 0))['rappels'], 0)
        self.assertFalse(Notification.objects.filter(recipient=self.u1).exists())
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)  # jamais pris : `manque` après 2 h
        role.permissions = ['taches_voir']
        role.save(update_fields=['permissions'])
        balayage.executer(a(17, 1))
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.MANQUE)
        self.assertFalse(self.notifications(EventType.TACHES_RAPPEL).exists())
        fabriques.plan(self.u1, J, planifie_le=a(8, 0))
        self.assertEqual(balayage.executer(a(18, 0))['sollicitations'], 1)  # le bilan du soir : il a le droit

    def test_un_compte_en_panne_n_arrete_pas_les_suivants(self):
        """Quatre comptes ; le 2e lève pendant sa lecture : les 1er, 3e et 4e reçoivent leur plan du matin,
        le bilan compte l'échec, le journal dit l'id du compte et la classe de l'erreur, jamais un titre."""
        comptes = [self.u1] + [fabriques.compte(self.societe, nom=f'u{rang}') for rang in (2, 3, 4)]
        for compte in comptes:
            if compte is not self.u1:
                fabriques.reglages(compte)
            fabriques.tache(compte, titre=CANARI, jour_prevu=J)
        en_panne, vraie_lecture = comptes[1], balayage._lire

        def lire(reglages, maintenant, candidats):
            if reglages.proprietaire_id == en_panne.pk:
                raise RuntimeError(f'panne « {CANARI} »')
            return vraie_lecture(reglages, maintenant, candidats)

        with mock.patch.object(balayage, '_lire', side_effect=lire), \
                self.assertLogs('apps.taches.balayage', level='ERROR') as journal:
            bilan = balayage.executer(a(8, 30))
        self.assertEqual((bilan['societes'], bilan['sollicitations'], bilan['comptes_en_echec']), (1, 3, 1))
        recus = [Notification.objects.filter(recipient=compte, event_type=EventType.TACHES_PLAN_DU_JOUR).count()
                 for compte in comptes]
        self.assertEqual(recus, [1, 0, 1, 1])
        self.assertEqual(len(journal.output), 1)
        self.assertIn(f'compte {en_panne.pk}', journal.output[0])
        self.assertIn('RuntimeError', journal.output[0])
        self.assertNotIn(CANARI, journal.output[0])

    def test_un_groupe_de_rappels_en_panne_n_arrete_pas_les_suivants(self):
        autre = fabriques.compte(self.societe, nom='u2')
        tache_autre = fabriques.tache(autre, jour_prevu=J)
        premier = self.rappel(15, 0)
        second = Rappel.objects.create(company=self.societe, proprietaire=autre, tache=tache_autre, jour=J,
                                       heure=datetime.time(15, 0))
        vrai_envoi = balayage._envoyer_rappels

        def envoyer(ids, maintenant):
            if premier.pk in ids:
                raise RuntimeError(f'panne « {CANARI} »')
            return vrai_envoi(ids, maintenant)

        with mock.patch.object(balayage, '_envoyer_rappels', side_effect=envoyer), \
                self.assertLogs('apps.taches.balayage', level='ERROR') as journal:
            bilan = balayage.executer(a(15, 0))
        self.assertEqual((bilan['rappels'], bilan['comptes_en_echec']), (1, 1))
        second.refresh_from_db()
        self.assertEqual(second.statut, StatutRappel.ENVOYE)
        self.assertNotIn(CANARI, '\n'.join(journal.output))

    # --- compte rattaché à une société, au travail dans une autre (ATCH70) ---------------------------

    def _dans_b(self, permissions=('taches_voir',)):
        """u1, attaché à A, opère aussi dans B avec son rôle de B : (B, l'appartenance, sa tâche de B du jour)."""
        b = fabriques.societe('b')
        role = Role.objects.create(company=b, nom='Tâches B', permissions=list(permissions))
        appartenance = AppartenanceSociete.objects.create(user=self.u1, company=b, role=role)
        tache = fabriques.tache(self.u1, titre=CANARI, jour_prevu=J)
        type(tache).objects.filter(pk=tache.pk).update(company=b)
        return b, appartenance, tache

    def test_rappel_multi_societe_notifie_dans_la_societe_du_rappel(self):
        """La société, le rôle et les réglages de B décident : le titre est permis dans B seulement, et le
        droit du module n'est plus porté par le rôle de A."""
        b, _appartenance, tache = self._dans_b()
        type(self.reglages).objects.create(company=b, proprietaire=self.u1, titres_notifications=True)
        type(self.u1.role).objects.filter(pk=self.u1.role_id).update(permissions=[])
        rappel = Rappel.objects.create(company=b, proprietaire=self.u1, tache=tache, jour=J, heure=datetime.time(15, 0))
        self.assertEqual(balayage.executer(a(15, 0))['rappels'], 1)
        rappel.refresh_from_db()
        self.assertEqual(rappel.statut, StatutRappel.ENVOYE)
        notification = self.notifications(EventType.TACHES_RAPPEL).get()
        self.assertEqual((notification.company_id, notification.body), (b.pk, f'« {CANARI} » · 15 h'))
        self.u1.refresh_from_db()
        self.assertEqual(self.u1.company_id, self.societe.pk, "la société d'attache a été écrite")

    def test_sollicitation_multi_societe_dans_la_societe_des_reglages(self):
        b, _appartenance, _tache = self._dans_b()
        type(self.reglages).objects.create(company=b, proprietaire=self.u1)
        vues, vraie_fenetre = [], balayage.fenetre_messages

        def fenetre(company, jour):
            vues.append(company.pk)
            return vraie_fenetre(company, jour)

        with mock.patch.object(balayage, 'fenetre_messages', side_effect=fenetre):
            self.assertEqual(balayage.executer(a(8, 30))['sollicitations'], 1)  # rien de prévu dans A
        self.assertEqual(vues, [self.societe.pk, b.pk])
        self.assertEqual(self.notifications(EventType.TACHES_PLAN_DU_JOUR).get().company_id, b.pk)
        self.assertEqual(IncitationCoach.objects.get(canal=CanalIncitation.PUSH).company_id, b.pk)

    def test_compte_sans_acces_a_la_societe_de_la_ligne_rien_puis_manque(self):
        """Appartenance retirée, ou rôle de B sans `taches_voir` (celui de A le porte) : rien ne part pour B."""
        for cas in ('appartenance retirée', 'rôle de B sans le droit'):
            with self.subTest(cas), transaction.atomic():
                b, appartenance, tache = self._dans_b(() if cas.startswith('rôle') else ('taches_voir',))
                if cas.startswith('appartenance'):
                    appartenance.delete()
                type(self.reglages).objects.create(company=b, proprietaire=self.u1)
                rappel = Rappel.objects.create(company=b, proprietaire=self.u1, tache=tache, jour=J,
                                               heure=datetime.time(8, 30))
                bilan = balayage.executer(a(8, 30))
                self.assertEqual((bilan['rappels'], bilan['sollicitations'], bilan['comptes_en_echec']), (0, 0, 0))
                rappel.refresh_from_db()
                self.assertEqual(rappel.statut, StatutRappel.EN_ATTENTE)
                balayage.executer(a(10, 31))
                rappel.refresh_from_db()
                self.assertEqual(rappel.statut, StatutRappel.MANQUE)
                self.assertFalse(self.notifications().exists())
                transaction.set_rollback(True)  # chaque cas repart d'une base sans B

    def test_aucun_appel_reseau_les_agendas_externes_lus_du_cache_seulement(self):
        """Le balayage de chaque minute ne télécharge jamais un agenda externe (jusqu'à 10 s par compte) :
        tout appel réseau d'`agenda_externe` échoue ici et n'est jamais tenté ; cache froid, le message part
        sans les rendez-vous ; cache chaud, ils comptent (même lecture que l'écran)."""
        from apps.taches import agenda_externe
        fabriques.tache(self.u1, jour_prevu=J)
        agenda = fabriques.agenda_externe(self.u1)
        etat_avant = agenda.dernier_etat
        cache.delete(agenda_externe.cle_cache(agenda))
        agenda_externe.oublier_index(self.u1)
        reseau = AssertionError('appel réseau pendant le balayage')
        with mock.patch.object(agenda_externe, 'telecharger', side_effect=reseau) as telecharger, \
                mock.patch.object(agenda_externe, '_adresses_publiques', side_effect=reseau) as resolution, \
                mock.patch.object(agenda_externe, '_connecter', side_effect=reseau) as connexion:
            self.assertEqual(balayage.executer(a(8, 30))['sollicitations'], 1)
            cache.set(agenda_externe.cle_cache(agenda), 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', 60)
            self.assertEqual(balayage.executer(a(18, 0))['comptes_en_echec'], 0)
        for appel in (telecharger, resolution, connexion):
            appel.assert_not_called()
        agenda.refresh_from_db()
        self.assertEqual(agenda.dernier_etat, etat_avant)  # aucun état écrit par le balayage

    # --- coupe-circuit (invariant 39) -------------------------------------------------------------

    def test_coupe_circuit_rien_puis_aucune_rafale_a_la_remise_en_marche(self):
        fabriques.tache(self.u1, jour_prevu=J)
        tot, tard = self.rappel(15, 0), self.rappel(16, 30)
        self.couper()
        balayage.executer(a(8, 30))
        balayage.executer(a(16, 30))
        self.assertEqual(set(Rappel.objects.filter(pk__in=[tot.pk, tard.pk]).values_list('statut', flat=True)),
                         {StatutRappel.EN_ATTENTE})  # coupé : rien, pas même `manque`
        self.assertFalse(self.notifications().exists())
        self.assertFalse(IncitationCoach.objects.filter(canal=CanalIncitation.PUSH).exists())
        self.couper(actif=True)  # relu au passage suivant, sans redéploiement
        balayage.executer(a(17, 30))
        tot.refresh_from_db()
        tard.refresh_from_db()
        self.assertEqual((tot.statut, tard.statut), (StatutRappel.MANQUE, StatutRappel.ENVOYE))
        self.assertEqual(self.notifications().count(), 1)

    # --- sollicitations (invariant 22) ------------------------------------------------------------

    def test_plan_du_matin_marqueur_et_notification_une_seule_fois(self):
        fabriques.tache(self.u1, jour_prevu=J)
        self.assertEqual(balayage.executer(a(8, 30))['sollicitations'], 1)
        for minute in (31, 44):
            balayage.executer(a(8, minute))
        notification = self.notifications(EventType.TACHES_PLAN_DU_JOUR).get()
        self.assertEqual((notification.title, notification.link, notification.programmee_pour),
                         ("Aujourd'hui", '/taches/aujourdhui', None))
        marqueur = IncitationCoach.objects.get(proprietaire=self.u1, canal=CanalIncitation.PUSH)
        self.assertEqual((marqueur.type, marqueur.jour, marqueur.montre_le), (regles.PLAN_MATIN, J, a(8, 30)))
        self.assertTrue(all(isinstance(v, (int, float)) for v in marqueur.donnees.values()))

    def test_rien_a_proposer_rien_envoye(self):
        balayage.executer(a(8, 30))
        self.assertFalse(self.notifications().exists())

    def test_hors_fenetre_saute_jamais_differe(self):
        fabriques.tache(self.u1, jour_prevu=J)
        self.dire('heure_matin', '07:00')  # avant l'ouverture des messages (08:30)
        balayage.executer(a(7, 0))
        balayage.executer(a(8, 30))
        balayage.executer(a(9, 0))
        self.assertFalse(self.notifications().exists())

    def test_jour_non_travaille_et_conge(self):
        fabriques.tache(self.u1, jour_prevu=J)
        dimanche = datetime.date(2026, 11, 22)
        balayage.executer(a(8, 30, dimanche))
        self.dire('conges', [{'du': J.isoformat(), 'au': J.isoformat()}])
        balayage.executer(a(8, 30))
        self.assertFalse(self.notifications().exists())

    def test_apres_l_heure_limite_saute(self):
        fabriques.tache(self.u1, jour_prevu=J)
        fabriques.plan(self.u1, J, planifie_le=a(8, 0))
        self.dire('heure_limite', '17:00')
        balayage.executer(a(18, 0))
        self.assertFalse(self.notifications().exists())

    def test_bilan_du_soir_envoye_dans_la_fenetre(self):
        fabriques.tache(self.u1, jour_prevu=J)
        fabriques.plan(self.u1, J, planifie_le=a(8, 0))
        self.assertEqual(balayage.executer(a(18, 0))['sollicitations'], 1)
        notification = self.notifications(EventType.TACHES_BILAN_SOIR).get()
        self.assertEqual((notification.title, notification.link), ('Bilan du soir', '/taches/aujourdhui?ouvrir=bilan'))

    def test_revue_deja_faite_la_cloche_ne_la_reclame_plus(self):
        from apps.taches.models.projets import RevueProjet
        self.dire('revue_semaine', J.weekday())
        projets = [fabriques.projet(self.u1, nom=nom) for nom in ('Salon', 'Dépôt')]
        lundi = J - datetime.timedelta(days=J.weekday())
        RevueProjet.objects.create(company=self.u1.company, proprietaire=self.u1, projet=projets[0], semaine=lundi,
                                   decision='garder')
        self.assertTrue(balayage._prefs_de_base(self.reglages, a(18, 0), []).revue_faite is False)  # à moitié : due
        RevueProjet.objects.create(company=self.u1.company, proprietaire=self.u1, projet=projets[1], semaine=lundi,
                                   decision='garder')
        balayage.executer(a(18, 0))
        self.assertFalse(self.notifications().filter(link='/taches/revue').exists())

    def test_plafond_trois_par_jour(self):
        self.dire('revue_semaine', J.weekday())
        for type_ in (regles.PLAN_MATIN, regles.RELANCE):
            self.marqueur(type_)
        self.assertEqual(balayage.executer(a(18, 0))['sollicitations'], 1)  # la revue, 3e envoi
        self.assertEqual(self.notifications(EventType.TACHES_BILAN_SOIR).get().link, '/taches/revue')
        IncitationCoach.objects.filter(type=regles.REVUE_SEMAINE).delete()
        Notification.objects.all().delete()
        self.marqueur(regles.BILAN_SOIR)  # trois envois déjà partis
        balayage.executer(a(18, 1))
        self.assertFalse(self.notifications().exists())

    def test_deux_types_au_meme_tick_l_autre_est_saute(self):
        fabriques.tache(self.u1, jour_prevu=J, echeance=J)
        self.dire('relance_jour', '08:30')
        balayage.executer(a(8, 30))
        balayage.executer(a(8, 31))
        self.assertEqual(self.notifications().count(), 1)
        self.assertTrue(self.notifications(EventType.TACHES_PLAN_DU_JOUR).exists())


class TestNotificationTests(TestCase):
    """TCH97 (reste) — `POST mon-iphone/test-notification/` : UNE notification de test au seul compte de la
    requête, hors plafond (api.md §3.4 ; regles.md « Les sollicitations » ; textes.md §3)."""

    URL = '/api/django/taches/mon-iphone/test-notification/'

    @classmethod
    def setUpTestData(cls):
        cls.societe = fabriques.societe('t')
        cls.moi = fabriques.compte(cls.societe, nom='moi')
        cls.collegue = fabriques.compte(cls.societe, nom='collegue')

    def appuyer(self, compte=None):
        api = APIClient()
        api.force_authenticate(compte or self.moi)
        return api.post(self.URL, {}, format='json')

    def test_une_notification_de_test_au_seul_compte_204(self):
        reponse = self.appuyer()
        self.assertEqual(reponse.status_code, 204)
        self.assertFalse(reponse.content)
        notification = Notification.objects.filter(recipient=self.moi, event_type=EventType.TACHES_RAPPEL).get()
        self.assertEqual((notification.title, notification.body, notification.link),
                         ('Test des notifications', 'Les notifications de Tâches arrivent bien sur cet appareil.',
                          '/taches/reglages/iphone'))
        self.assertFalse(Notification.objects.exclude(recipient=self.moi).exists())

    def test_hors_plafond_aucun_marqueur_et_le_plafond_n_empeche_rien(self):
        for type_ in (regles.PLAN_MATIN, regles.BILAN_SOIR, regles.RELANCE):
            IncitationCoach.objects.create(
                company=self.societe, proprietaire=self.moi, type=type_, jour=timezone.localdate(), cle='',
                canal=CanalIncitation.PUSH, montre_le=timezone.now())
        avant = IncitationCoach.objects.count()
        self.assertEqual(self.appuyer().status_code, 204)
        self.assertEqual(self.appuyer().status_code, 204)
        self.assertEqual(IncitationCoach.objects.count(), avant)
        self.assertEqual(Notification.objects.filter(recipient=self.moi).count(), 2)

    def test_part_tout_de_suite_meme_hors_de_la_fenetre_de_la_societe(self):
        reel = services._report_hors_fenetre
        with mock.patch.object(services, '_report_hors_fenetre', wraps=reel) as report:
            self.appuyer()
        self.assertIs(report.call_args.args[2], False)  # respect_quiet_hours
        self.assertIsNone(Notification.objects.get(recipient=self.moi).programmee_pour)

    def test_coupe_circuit_allume_aucune_notification_et_l_ecran_le_dit(self):
        """Coupe-circuit allumé : rien ne part (textes.md §3) ET la réponse le DIT (409 + `detail` montré par
        Mon iPhone) — jamais un 204 qui ferait afficher « une notification doit arriver »."""
        ReglagesSociete.objects.update_or_create(company=self.societe, defaults={'balayage_actif': False})
        reponse = self.appuyer()
        self.assertEqual(reponse.status_code, 409)
        self.assertEqual(reponse.json()['detail'], 'Messages et rappels de Tâches coupés pour la société.')
        self.assertEqual(reponse.json()['code'], 'envoi_coupe')
        self.assertFalse(Notification.objects.filter(recipient=self.moi).exists())


class TachePlanifieeBalayageTests(SimpleTestCase):
    """TCH174 — `taches.balayer` (sweeps.py) chaque minute ; le rappel posé part sans délai."""

    def test_planifiee_chaque_minute_et_expire_apres_sa_periode(self):
        from erp_agentique.celery import app
        entree = app.conf.beat_schedule['taches-balayer']
        self.assertEqual(entree['task'], 'taches.balayer')
        self.assertEqual((entree['schedule'].hour, entree['schedule'].minute), (set(range(24)), set(range(60))))
        self.assertEqual(entree['options'], {'expires': 60})
        self.assertEqual(list(app.conf.beat_schedule)[-1], 'taches-balayer')

    def test_la_tache_appelle_un_passage(self):
        with mock.patch.object(balayage, 'executer', return_value={'societes': 1}) as executer:
            self.assertEqual(sweeps.balayer(), {'societes': 1})
        executer.assert_called_once_with()
        self.assertEqual(sweeps.balayer.name, 'taches.balayer')

    def test_rappel_toujours_immediat_par_defaut(self):
        self.assertIn(EventType.TACHES_RAPPEL, settings.NOTIFICATIONS_TOUJOURS_IMMEDIATES)
