"""TCH74 — données personnelles : les deux portes d'effacement 09-08, « Mes données », « Tout effacer ».
TCH75 — la nuit : purges par dates (donnees.md §8) et revérification des liens des tâches ouvertes.

Base requise (`TestCase`) : joué par la CI. Deux sociétés réelles (`'a'`, `'b'`), deux comptes dans A.
Aucun modèle d'une autre app n'est importé ici : un lead ou un client lié est un couple (ContentType,
identifiant) — le lead du test multi-société est une vraie ligne, prise au registre d'applications —,
la résolution d'un sujet par `crm` est remplacée par un double de
`crm.selectors.cibles_du_sujet` (sa propre preuve vit dans `crm/tests_acrm_dsr_copies_brutes.py`) ;
la présence d'un objet lié (`records.serializers.resolve_target`) et sa visibilité (la porte de
`selectors/liens.py`) sont doublées quand l'objet devrait exister. Jour et instant injectés.
"""
import datetime
import json
from types import SimpleNamespace
from unittest import mock

from django.apps import apps as registre
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.taches import agenda_externe as lecteur
from apps.taches import dsr
from apps.taches.choix import (
    CanalIncitation,
    CibleLiable,
    FamilleSuggestion,
    LienEtat,
    StatutRappel,
    StatutTache,
    TypeIncitationEcran,
    UsageJeton,
)
from apps.taches.models.erp import SuggestionTache
from apps.taches.models.journee import LignePlanJour, PlanJour
from apps.taches.models.rythme import IncitationCoach
from apps.taches.models.taches import Rappel, Tache
from apps.taches.serializers.formes import LIBELLE_LEAD_EFFACE, lien_de_tache
from apps.taches.services.donnees import MODELES, effacer_cibles, exporter, _lignes_du_compte
from apps.taches.services.erp import reverifier_liens
from apps.taches.services.gestes import annuler_geste, enregistrer_geste, op_suppression_douce
from apps.taches.services.purge import purger
from apps.taches.tests import fabriques
from apps.taches.tests.test_agenda_externe import ics_du_jour
from apps.taches.views.base import exemple_de
from authentication.models import AppartenanceSociete
from core import dsr as registre_dsr
from core.events import lead_erased
from core.models import DeletionRecord

PREFIXE = '/api/django/taches/'
MES_DONNEES = PREFIXE + 'mes-donnees/'
TOUT_EFFACER = PREFIXE + 'tout-effacer/'
AUJOURDHUI = PREFIXE + 'aujourdhui/'
JOUR = datetime.date(2026, 11, 17)
LEAD, AUTRE_LEAD, CLIENT, AUTRE_CLIENT = 4242, 5555, 777, 778


def _type(cible):
    app_label, modele = cible.split('.', 1)
    return ContentType.objects.get_by_natural_key(app_label, modele)


def _liee(compte, cible, object_id, libelle='Karim Benali', **champs):
    """Tâche de `compte` liée à (`cible`, `object_id`), lien vérifié `ok`."""
    return fabriques.tache(compte, content_type=_type(cible), object_id=object_id,
                           lien_libelle=libelle, lien_etat=LienEtat.OK, **champs)


def _suggestion(compte, lead_ref, cle):
    return SuggestionTache.objects.create(
        company=compte.company, proprietaire=compte, famille=FamilleSuggestion.DEVIS_ACCEPTE, cle=cle,
        titre_propose='Préparer le chantier du devis accepté', lead_ref=lead_ref)


class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a, cls.b = fabriques.societe('a'), fabriques.societe('b')
        cls.u1 = fabriques.compte(cls.a, nom='u1')
        cls.u2 = fabriques.compte(cls.a, nom='u2')
        cls.ailleurs = fabriques.compte(cls.b, nom='u1')

    def _api(self, compte=None):
        api = APIClient()
        api.force_authenticate(compte or self.u1)
        return api


class EffacementTests(_Base):
    def test_lead_efface_par_le_signal(self):
        a_moi = _liee(self.u1, CibleLiable.LEAD, LEAD, titre='Appeler Karim')
        au_voisin = _liee(self.u2, CibleLiable.LEAD, LEAD)
        autre_lead = _liee(self.u1, CibleLiable.LEAD, AUTRE_LEAD, libelle='Aziz')
        autre_societe = _liee(self.ailleurs, CibleLiable.LEAD, LEAD)
        du_lead = _suggestion(self.u1, LEAD, 'devis_accepte:1')
        gardees = [_suggestion(self.u1, AUTRE_LEAD, 'devis_accepte:2'),
                   _suggestion(self.ailleurs, LEAD, 'devis_accepte:1')]

        lead_erased.send(sender=None, company=self.a, crm_lead_id=LEAD)

        for tache in (a_moi, au_voisin):
            tache.refresh_from_db()
            self.assertEqual((tache.lien_libelle, tache.lien_etat), ('', LienEtat.EFFACE))
            self.assertEqual(lien_de_tache(tache)['libelle'], LIBELLE_LEAD_EFFACE)
        self.assertEqual(a_moi.titre, 'Appeler Karim')  # le titre tapé reste
        for tache, libelle in ((autre_lead, 'Aziz'), (autre_societe, 'Karim Benali')):
            tache.refresh_from_db()
            self.assertEqual((tache.lien_libelle, tache.lien_etat), (libelle, LienEtat.OK))
        self.assertFalse(SuggestionTache.objects.filter(pk=du_lead.pk).exists())
        self.assertEqual(set(SuggestionTache.objects.values_list('pk', flat=True)), {s.pk for s in gardees})

    def test_lien_efface_reste_efface_quand_le_lead_anonymise_se_lit_encore(self):
        """Acceptation F2 (P144.5) : un compte qui a `crm_voir` lit encore le lead ANONYMISÉ par la porte de crm.
        Ouvrir la fiche ne ressuscite pas le lien (« Lié à : Anonymisé ») : il reste `efface`, « Lead effacé »
        (invariant 23, comme la revérification de la nuit)."""
        tache = _liee(self.u1, CibleLiable.LEAD, LEAD, titre='Appeler Karim')
        lead_erased.send(sender=None, company=self.a, crm_lead_id=LEAD)
        with mock.patch('apps.taches.services.erp.libelle_de_cible', return_value='Anonymisé') as porte:
            reponse = self._api().get(f'{PREFIXE}taches/{tache.pk}/')
        self.assertEqual(reponse.status_code, 200)
        lien = reponse.json()['lien']
        self.assertEqual((lien['etat'], lien['libelle'], lien['url']), (LienEtat.EFFACE, LIBELLE_LEAD_EFFACE, None))
        self.assertNotIn('Anonymisé', reponse.content.decode())
        porte.assert_not_called()  # un lien effacé ne se relit plus
        tache.refresh_from_db()
        self.assertEqual((tache.lien_libelle, tache.lien_etat), ('', LienEtat.EFFACE))

    def test_fournisseur_dsr_enregistre_avant_crm(self):
        fournisseur = registre_dsr._PROVIDERS[dsr.PROVIDER_NAME]
        self.assertIsNone(fournisseur['export'])
        self.assertIs(fournisseur['erase'], dsr.effacer_sujet)
        self.assertLess(fournisseur['erase_order'], registre_dsr._PROVIDERS['crm']['erase_order'])

    def test_effacer_sujet_resout_par_la_porte_de_crm(self):
        lead = _liee(self.u1, CibleLiable.LEAD, LEAD)
        client = _liee(self.u1, CibleLiable.CLIENT, CLIENT)
        autre = _liee(self.u1, CibleLiable.CLIENT, AUTRE_CLIENT, libelle='Autre client')
        suggestion = _suggestion(self.u1, LEAD, 'devis_accepte:1')
        cibles = {'leads': [LEAD], 'clients': [CLIENT]}
        with mock.patch('apps.crm.selectors.cibles_du_sujet', return_value=cibles) as porte:
            touchees = dsr.effacer_sujet(self.a, 'kenza@example.com')
        porte.assert_called_once_with(self.a, 'kenza@example.com')
        self.assertEqual(touchees, 3)
        for tache in (lead, client):
            tache.refresh_from_db()
            self.assertEqual((tache.lien_libelle, tache.lien_etat), ('', LienEtat.EFFACE))
        autre.refresh_from_db()
        self.assertEqual(autre.lien_etat, LienEtat.OK)
        self.assertFalse(SuggestionTache.objects.filter(pk=suggestion.pk).exists())

    def test_devis_du_sujet_efface_toutes_les_taches(self):
        """ATCH62 — le libellé d'un lien vers un devis porte le nom du client : il part avec le lead ou le client, que la
        tâche soit ouverte, faite ou en corbeille ; le devis d'un autre et l'autre société restent."""
        Client, Lead, Devis = (registre.get_model(m) for m in ('crm.Client', 'crm.Lead', 'ventes.Devis'))
        client = Client.objects.create(company=self.a, nom='Benali', telephone='0600000001')
        autre = Client.objects.create(company=self.a, nom='Alami', telephone='0600000002')
        lead = Lead.objects.create(company=self.a, nom='Benali', telephone='0600000001')
        d1 = Devis.objects.create(company=self.a, reference='DEV-E-1', client=autre, lead=lead)
        d2 = Devis.objects.create(company=self.a, reference='DEV-E-2', client=client)
        d3 = Devis.objects.create(company=self.a, reference='DEV-E-3', client=autre)
        nom = 'DEV-E — Benali — 1 000 DH'
        ouverte = _liee(self.u1, CibleLiable.DEVIS, d1.pk, libelle=nom)
        faite = _liee(self.u1, CibleLiable.DEVIS, d2.pk, libelle=nom, statut=StatutTache.FAIT, fait_le=timezone.now())
        corbeille = _liee(self.u2, CibleLiable.DEVIS, d2.pk, libelle=nom)
        corbeille.soft_delete(self.u2, record=False)
        temoin = _liee(self.u1, CibleLiable.DEVIS, d3.pk, libelle='DEV-E-3 — Alami')

        self.assertEqual(effacer_cibles(self.a.pk, leads=[lead.pk], clients=[client.pk]), 3)
        for pk in (ouverte.pk, faite.pk, corbeille.pk):
            relue = Tache.all_objects.get(pk=pk)
            self.assertEqual((relue.lien_libelle, relue.lien_etat), ('', LienEtat.EFFACE))
        temoin.refresh_from_db()
        self.assertEqual((temoin.lien_libelle, temoin.lien_etat), ('DEV-E-3 — Alami', LienEtat.OK))
        self.assertEqual(lien_de_tache(Tache.objects.get(pk=faite.pk))['libelle'], LIBELLE_LEAD_EFFACE)
        self.assertNotIn('Benali', json.dumps(exporter(self.u1), default=str))

    def test_sujet_sans_cible_ne_touche_rien(self):
        tache = _liee(self.u1, CibleLiable.LEAD, LEAD)
        with mock.patch('apps.crm.selectors.cibles_du_sujet', return_value={'leads': [], 'clients': []}):
            self.assertEqual(dsr.effacer_sujet(self.a, 'personne@example.com'), 0)
        tache.refresh_from_db()
        self.assertEqual(tache.lien_etat, LienEtat.OK)


class MesDonneesTests(_Base):
    def test_export_des_21_modeles_sans_secret(self):
        projet = fabriques.projet(self.u1, nom='Ventes')
        tache = fabriques.tache(self.u1, projet=projet, titre='Devis Settat', notes='Appeler avant 11 h.')
        supprimee = fabriques.tache(self.u1, titre='Ancienne')
        supprimee.soft_delete(self.u1, record=False)
        jeton, clair = fabriques.jeton(self.u1, UsageJeton.FLUX)
        agenda = fabriques.agenda_externe(
            self.u1, url='https://outlook.office365.com/owa/calendar/secret-abc/reachcalendar.ics',
            libelle='Microsoft 365')
        fabriques.tache(self.u2, titre='Pas a moi')

        reponse = self._api().get(MES_DONNEES)

        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse['Cache-Control'], 'no-store')
        corps, exemple = reponse.json(), exemple_de('mes_donnees')
        self.assertEqual(set(corps), set(exemple))
        self.assertEqual(set(corps) - {'exporte_le'}, set(MODELES))
        self.assertEqual(len(MODELES), 21)
        self.assertEqual({t['id'] for t in corps['tache']}, {tache.pk, supprimee.pk})
        self.assertEqual(set(corps['tache'][0]), set(exemple['tache'][0]))
        self.assertEqual(set(corps['projet'][0]), set(exemple['projet'][0]))
        self.assertEqual(corps['projet'][0]['compteurs'], {'ouvertes': 1, 'faites': 0})
        self.assertEqual(corps['jeton_acces'],
                         [{'id': jeton.pk, 'usage': 'flux', 'prefixe': clair[:8], 'revoque_le': None}])
        self.assertEqual(corps['agenda_externe'],
                         [{'id': agenda.pk, 'hote': 'outlook.office365.com', 'libelle': 'Microsoft 365'}])
        texte = reponse.content.decode('utf-8')
        for secret in (clair, jeton.jeton_hash, 'secret-abc', 'Pas a moi'):
            self.assertNotIn(secret, texte)

    def test_lignes_brutes_et_instant_injecte(self):
        fabriques.plan(self.u1, JOUR, reflexion='Bonne journée')
        fabriques.reglages(self.u1)
        with timezone.override('Africa/Casablanca'):
            rendu = exporter(self.u1, maintenant=datetime.datetime(2026, 11, 17, 9, 0, tzinfo=datetime.timezone.utc))
        # Le Maroc est à UTC+0 (tzdata épinglé) : on compare l'INSTANT, pas son écriture murale.
        self.assertEqual(datetime.datetime.fromisoformat(rendu['exporte_le']),
                         datetime.datetime(2026, 11, 17, 9, 0, tzinfo=datetime.timezone.utc))
        self.assertEqual([(p['jour'], p['reflexion']) for p in rendu['plan_jour']], [('2026-11-17', 'Bonne journée')])
        for cle, lignes in rendu.items():
            for ligne in lignes if isinstance(lignes, list) else ():
                with self.subTest(cle=cle):
                    self.assertNotIn('company_id', ligne)
                    self.assertNotIn('proprietaire_id', ligne)


class ToutEffacerTests(_Base):
    def test_sans_effacer_400_au_champ(self):
        tache = fabriques.tache(self.u1)
        for corps in ({}, {'confirmation': 'effacer'}, {'confirmation': 'OUI'}):
            with self.subTest(corps=corps):
                reponse = self._api().post(TOUT_EFFACER, corps, format='json')
                self.assertEqual(reponse.status_code, 400)
                self.assertEqual(reponse.json()['confirmation'], ['Tape EFFACER pour confirmer.'])
        self.assertTrue(Tache.objects.filter(pk=tache.pk).exists())

    def test_efface_le_seul_couple_societe_utilisateur(self):
        projet = fabriques.projet(self.u1)
        fabriques.tache(self.u1, projet=projet)
        fabriques.tache(self.u1)
        activite = fabriques.activite(self.u1)
        fabriques.tache(self.u1, activite_origine=activite)
        fabriques.plan(self.u1, JOUR)
        fabriques.reglages(self.u1)
        fabriques.jeton(self.u1, UsageJeton.CAPTURE)
        fabriques.agenda_externe(self.u1)
        _suggestion(self.u1, LEAD, 'devis_accepte:1')
        du_voisin = fabriques.tache(self.u2)
        d_ailleurs = fabriques.tache(self.ailleurs)

        reponse = self._api().post(TOUT_EFFACER, {'confirmation': 'EFFACER'}, format='json')

        self.assertEqual(reponse.status_code, 200, reponse.content)
        corps = reponse.json()
        self.assertEqual(set(corps), set(exemple_de('tout_effacer')))
        self.assertEqual(corps['effacees'], {
            'tache': 3, 'projet': 1, 'plan_jour': 1, 'reglages_rythme': 1, 'jeton_acces': 1,
            'agenda_externe': 1, 'suggestion_tache': 1})
        for cle in MODELES:
            with self.subTest(cle=cle):
                self.assertFalse(_lignes_du_compte(cle, self.u1).exists())
        self.assertEqual(set(Tache.all_objects.values_list('pk', flat=True)), {du_voisin.pk, d_ailleurs.pk})
        activite.refresh_from_db()  # l'activité de l'ERP n'appartient pas à `taches` : intacte
        self.assertFalse(activite.done)

    def test_efface_aussi_les_notifications_de_taches_du_compte(self):
        """Revue F3 #10 : « Tes tâches, projets, réglages et jetons de cette société sont supprimés » —
        la ligne de la cloche « Rappel · « <titre> » · 10 h » ne survit pas ; les autres notifications
        de l'ERP, celles d'un autre compte et celles d'une autre société restent."""
        def notification(compte, societe, type_, titre='Rappel', corps='« Rendez-vous banque » · 10 h'):
            return Notification.objects.create(company=societe, recipient=compte, event_type=type_,
                                               title=titre, body=corps)

        for type_ in (EventType.TACHES_RAPPEL, EventType.TACHES_PLAN_DU_JOUR):
            notification(self.u1, self.a, type_)
        restent = [notification(self.u1, self.a, EventType.LEAD_ASSIGNED, 'Lead', 'Nouveau lead'),
                   notification(self.u2, self.a, EventType.TACHES_RAPPEL),
                   notification(self.u1, self.b, EventType.TACHES_RAPPEL)]

        reponse = self._api().post(TOUT_EFFACER, {'confirmation': 'EFFACER'}, format='json')

        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.json()['effacees'], {'notification': 2})
        self.assertEqual(set(Notification.objects.values_list('pk', flat=True)), {n.pk for n in restent})

    def test_efface_aussi_le_cache_des_agendas_externes(self):
        cache.clear()
        aujourdhui = timezone.localdate()
        agenda = fabriques.agenda_externe(self.u1)
        with mock.patch.object(lecteur, 'telecharger', return_value=ics_du_jour(aujourdhui)):
            self.assertEqual(len(self._api().get(AUJOURDHUI).json()['rendez_vous']), 1)  # cache chaud
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self._api().post(TOUT_EFFACER, {'confirmation': 'EFFACER'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(lecteur.agendas_actifs(self.u1), [])
        self.assertIsNone(cache.get(lecteur.cle_cache(agenda)))
        for _relecture in range(2):
            self.assertEqual(self._api().get(AUJOURDHUI).json()['rendez_vous'], [])

    def test_verrou_ou_delai_depasse_409_et_rien_d_efface(self):
        """« Tout effacer » qui butait sur une ligne verrouillée (pile chargée : « canceling statement due to
        statement timeout … while deleting tuple in relation taches_planjour ») répondait 500. Désormais : 409
        `effacement_occupe`, la phrase sous le champ, et la transaction défaite EN ENTIER (rien d'effacé à moitié,
        même ce qui l'avait déjà été avant l'erreur)."""
        from django.db import OperationalError

        class Annulee(Exception):
            sqlstate = '57014'  # query_canceled : statement_timeout (ou 55P03 lock_not_available)

        tache = fabriques.tache(self.u1)
        plan = fabriques.plan(self.u1, JOUR)
        erreur = OperationalError('canceling statement due to statement timeout')
        erreur.__cause__ = Annulee()
        with mock.patch('apps.taches.services.donnees.supprimer_notifications_du_compte', side_effect=erreur):
            reponse = self._api().post(TOUT_EFFACER, {'confirmation': 'EFFACER'}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertEqual(reponse.json(), exemple_de('erreurs')['effacement_occupe'])
        self.assertTrue(Tache.all_objects.filter(pk=tache.pk).exists())   # supprimées AVANT l'erreur : rendues
        self.assertTrue(PlanJour.objects.filter(pk=plan.pk).exists())

    def test_une_autre_panne_de_base_n_est_pas_deguisee(self):
        from django.db import OperationalError
        with mock.patch('apps.taches.services.donnees.supprimer_notifications_du_compte',
                        side_effect=OperationalError('server closed the connection unexpectedly')):
            from apps.taches.services.donnees import tout_effacer
            with self.assertRaises(OperationalError):
                tout_effacer(self.u1)

    def test_l_effacement_ne_patiente_pas_sur_un_verrou(self):
        """Le délai d'attente d'un verrou est borné DANS la transaction (SET LOCAL lock_timeout) : l'écran attend
        quelques secondes au plus, pas les 30 s du statement_timeout."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from apps.taches.services.donnees import VERROU_MAX_MS, tout_effacer
        fabriques.tache(self.u1)
        with CaptureQueriesContext(connection) as capture:
            tout_effacer(self.u1)
        requetes = [q['sql'].lower() for q in capture.captured_queries]
        verrou = next(i for i, sql in enumerate(requetes) if 'lock_timeout' in sql)
        premiere_suppression = next(i for i, sql in enumerate(requetes) if sql.startswith('delete'))
        self.assertLess(verrou, premiere_suppression)
        self.assertLessEqual(VERROU_MAX_MS, 5000)


def _il_y_a(jours, heure=12):
    """Instant (heure murale de la société) du jour `JOUR` − `jours`."""
    jour = JOUR - datetime.timedelta(days=jours)
    return timezone.make_aware(datetime.datetime.combine(jour, datetime.time(heure)))


def _jour(jours):
    return JOUR - datetime.timedelta(days=jours)


class PurgeTests(_Base):
    def _supprimee(self, objet, jours):
        objet.soft_delete(self.u1, record=False)
        type(objet).all_objects.filter(pk=objet.pk).update(deleted_at=_il_y_a(jours))
        return objet

    def _cree_il_y_a(self, objet, jours):
        type(objet).objects.filter(pk=objet.pk).update(created_at=_il_y_a(jours))
        return objet

    def _rappel(self, tache, jours, statut):
        return Rappel.objects.create(company=self.a, proprietaire=self.u1, tache=tache, jour=_jour(jours),
                                     heure=datetime.time(9, 0), statut=statut)

    def _incitation(self, jours):
        return IncitationCoach.objects.create(company=self.a, proprietaire=self.u1, jour=_jour(jours),
                                              type=TypeIncitationEcran.CONSTAT, canal=CanalIncitation.ECRAN)

    def test_retentions_par_dates_puis_rejeu_idempotent(self):
        tache = fabriques.tache(self.u1)
        plan_91, plan_90 = fabriques.plan(self.u1, _jour(91)), fabriques.plan(self.u1, _jour(90))
        lignes = [LignePlanJour.objects.create(company=self.a, plan=plan, tache=tache, prevue_au_plan=True)
                  for plan in (plan_91, plan_90)]
        purges = [
            fabriques.plan(self.u1, _jour(401)), lignes[0], self._incitation(91),
            self._rappel(tache, 31, StatutRappel.ENVOYE), self._rappel(tache, 31, StatutRappel.ANNULE),
            self._cree_il_y_a(enregistrer_geste(self.u1, 'creation', 'vieux', []), 8),
            self._cree_il_y_a(_suggestion(self.u1, LEAD, 'devis_accepte:1'), 31),
            self._supprimee(fabriques.tache(self.u1), 31), self._supprimee(fabriques.projet(self.u1), 31),
        ]
        gardes = [
            fabriques.plan(self.u1, _jour(400)), plan_91, plan_90, lignes[1], self._incitation(90),
            self._rappel(tache, 31, StatutRappel.EN_ATTENTE), self._rappel(tache, 30, StatutRappel.ENVOYE),
            self._cree_il_y_a(enregistrer_geste(self.u1, 'creation', 'récent', []), 6),
            self._cree_il_y_a(_suggestion(self.u1, LEAD, 'devis_accepte:2'), 29),
            self._supprimee(fabriques.tache(self.u1), 29), tache, fabriques.plan(self.ailleurs, _jour(401)),
        ]
        projet_habite = fabriques.projet(self.u1)
        restauree = fabriques.tache(self.u1, projet=projet_habite)
        self._supprimee(projet_habite, 31)
        gardes += [projet_habite, restauree]

        premier = purger(self.a.pk, JOUR)

        for objet in purges:
            with self.subTest(purge=f'{type(objet).__name__} {objet.pk}'):
                self.assertFalse(type(objet)._base_manager.filter(pk=objet.pk).exists())
        for objet in gardes:
            with self.subTest(garde=f'{type(objet).__name__} {objet.pk}'):
                self.assertTrue(type(objet)._base_manager.filter(pk=objet.pk).exists())
        self.assertEqual((premier['taches_supprimees'], premier['projets_supprimes']), (1, 1))
        self.assertFalse(DeletionRecord.objects.filter(content_type__app_label='taches').exists())  # inv. 26
        self.assertEqual(set(purger(self.a.pk, JOUR).values()), {0})

    def test_la_purge_du_parent_n_emporte_pas_la_sous_tache_restauree_detachee(self):
        parent = fabriques.tache(self.u1)
        enfant = fabriques.tache(self.u1, parent=parent)
        enfant.soft_delete(self.u1, record=False)
        geste = enregistrer_geste(self.u1, 'suppression', 'Supprimée', [op_suppression_douce('tache', enfant)])
        self._supprimee(parent, 31)
        annuler_geste(self.u1, geste.pk)
        purger(self.a.pk, JOUR)
        self.assertFalse(Tache.all_objects.filter(pk=parent.pk).exists())
        self.assertTrue(Tache.objects.filter(pk=enfant.pk, parent__isnull=True).exists())

    def test_la_nuit_appelle_les_vraies_etapes(self):
        from apps.taches import nocturne
        vieux = fabriques.plan(self.u1, _jour(401))
        self.assertTrue(all(nocturne.executer(self.a.pk, JOUR).values()))
        self.assertFalse(PlanJour.objects.filter(pk=vieux.pk).exists())


class ReverificationTests(_Base):
    MAINTENANT = datetime.datetime(2026, 11, 17, 2, 0, tzinfo=datetime.timezone.utc)

    def _reverifier(self):
        return reverifier_liens(self.a.pk, JOUR, maintenant=self.MAINTENANT)

    def test_lien_introuvable(self):
        tache = _liee(self.u1, CibleLiable.CLIENT, 999999)
        self.assertEqual(self._reverifier(), 1)
        tache.refresh_from_db()
        self.assertEqual((tache.lien_etat, tache.lien_libelle, tache.lien_verifie_le),
                         (LienEtat.INTROUVABLE, '', self.MAINTENANT))
        self.assertEqual(tache.lock_version, 0)  # écrit sans conflit pour une fiche ouverte
        self.assertEqual(tache.content_type_id, _type(CibleLiable.CLIENT).pk)  # tâche et lien gardés

    def test_ok_introuvable_et_archive_vus_par_le_proprietaire(self):
        objets = {CLIENT: SimpleNamespace(is_archived=False), AUTRE_CLIENT: SimpleNamespace(is_archived=True)}

        def presence(cible, object_id, company, **_options):
            self.assertEqual(company, self.a)
            return _type(cible), objets[object_id]

        def porte(user, app, cle, pk):
            return {cle: 'Benali Karim'} if user.pk == self.u1.pk else {}
        a_moi = _liee(self.u1, CibleLiable.CLIENT, CLIENT, libelle='Ancien libellé')
        au_voisin = _liee(self.u2, CibleLiable.CLIENT, CLIENT)
        archivee = _liee(self.u1, CibleLiable.CLIENT, AUTRE_CLIENT)
        with mock.patch('apps.records.serializers.resolve_target', side_effect=presence), \
                mock.patch('apps.taches.selectors.liens._par_la_porte', side_effect=porte):
            self.assertEqual(self._reverifier(), 3)
        attendus = ((a_moi, LienEtat.OK, 'Benali Karim'), (au_voisin, LienEtat.INTROUVABLE, ''),
                    (archivee, LienEtat.ARCHIVE, ''))
        for tache, etat, libelle in attendus:
            tache.refresh_from_db()
            self.assertEqual((tache.lien_etat, tache.lien_libelle), (etat, libelle))

    def test_fiche_et_nuit_un_seul_verdict(self):
        """D-ATCH-11 : la portée est lue avant l'archivage ; la fiche et la nuit disent la même chose."""
        objets = {40: SimpleNamespace(is_archived=True), 41: SimpleNamespace(is_archived=True),
                  42: SimpleNamespace(is_archived=False), 43: SimpleNamespace(is_archived=False, is_deleted=True)}
        taches = {pk: _liee(self.u1, CibleLiable.LEAD, pk) for pk in objets}
        attendus = {40: LienEtat.ARCHIVE, 41: LienEtat.INTROUVABLE, 42: LienEtat.INTROUVABLE,
                    43: LienEtat.INTROUVABLE}

        def presence(cible, object_id, company, **_options):
            return _type(cible), objets[object_id]

        def porte(user, app, cle, pk):
            return {cle: 'Benali Karim'} if pk == 40 else {}

        with mock.patch('apps.records.serializers.resolve_target', side_effect=presence), \
                mock.patch('apps.taches.selectors.liens._par_la_porte', side_effect=porte):
            for pk, tache in taches.items():
                lien = self._api().get(f'{PREFIXE}taches/{tache.pk}/').json()['lien']
                with self.subTest(fiche=pk):
                    self.assertEqual((lien['etat'], lien['libelle']), (attendus[pk], ''))
            self._reverifier()
        for pk, tache in taches.items():
            tache.refresh_from_db()
            with self.subTest(nuit=pk):
                self.assertEqual((tache.lien_etat, tache.lien_libelle), (attendus[pk], ''))

    def test_effacement_pendant_la_nuit_reste_efface(self):
        efface = _liee(self.u1, CibleLiable.LEAD, LEAD)
        autre = _liee(self.u1, CibleLiable.CLIENT, 999999)

        def verdict(tache):
            effacer_cibles(self.a.pk, leads=[LEAD])
            return LienEtat.OK, 'Aziz Benali'

        with mock.patch('apps.taches.services.erp._verdict_isole', side_effect=verdict):
            self.assertEqual(self._reverifier(), 1)
        efface.refresh_from_db()
        autre.refresh_from_db()
        self.assertEqual((efface.lien_etat, efface.lien_libelle), (LienEtat.EFFACE, ''))
        self.assertEqual((autre.lien_etat, autre.lien_libelle), (LienEtat.OK, 'Aziz Benali'))

    def test_effacement_pendant_la_fiche_reste_efface(self):
        tache = _liee(self.u1, CibleLiable.LEAD, LEAD)

        def verdict(user, cible, object_id):
            effacer_cibles(self.a.pk, leads=[LEAD])
            return LienEtat.OK, 'Aziz Benali'

        with mock.patch('apps.taches.services.erp._verdict', side_effect=verdict):
            lien = self._api().get(f'{PREFIXE}taches/{tache.pk}/').json()['lien']
        self.assertEqual((lien['etat'], lien['libelle']), (LienEtat.EFFACE, LIBELLE_LEAD_EFFACE))
        tache.refresh_from_db()
        self.assertEqual((tache.lien_etat, tache.lien_libelle), (LienEtat.EFFACE, ''))

    def test_faites_et_abandonnees_reverifiees(self):
        ouverte = _liee(self.u1, CibleLiable.LEAD, LEAD)
        faite = _liee(self.u1, CibleLiable.LEAD, LEAD, statut=StatutTache.FAIT, fait_le=self.MAINTENANT)
        abandonnee = _liee(self.u1, CibleLiable.LEAD, LEAD, statut=StatutTache.ANNULE,
                           annule_le=self.MAINTENANT)
        present = (_type(CibleLiable.LEAD), SimpleNamespace(is_archived=False))
        with mock.patch('apps.records.serializers.resolve_target', return_value=present), \
                mock.patch('apps.taches.selectors.liens._par_la_porte', return_value={}):  # u1 dessaisi
            self.assertEqual(self._reverifier(), 3)
        for tache in (ouverte, faite, abandonnee):
            tache.refresh_from_db()
            self.assertEqual((tache.lien_etat, tache.lien_libelle), (LienEtat.INTROUVABLE, ''))
        lien = lien_de_tache(faite)
        self.assertEqual((lien['libelle'], lien['url']), ('', None))

    def test_ni_effacees_ni_autre_societe(self):
        effacee = fabriques.tache(self.u1, content_type=_type(CibleLiable.LEAD), object_id=LEAD,
                                  lien_etat=LienEtat.EFFACE)
        ailleurs = _liee(self.ailleurs, CibleLiable.CLIENT, 999999)
        sans_lien = fabriques.tache(self.u1)
        self.assertEqual(self._reverifier(), 0)
        for tache, etat in ((effacee, LienEtat.EFFACE), (ailleurs, LienEtat.OK), (sans_lien, '')):
            tache.refresh_from_db()
            self.assertEqual((tache.lien_etat, tache.lien_verifie_le), (etat, None))

    def test_lien_multi_societe_reverifie_dans_la_societe_de_la_tache(self):
        """u1 (attaché à A, où il ne lit pas le CRM) travaille dans B avec un rôle qui le lit : le lead de B
        est vérifié avec la société ET le rôle de B ; son appartenance retirée, son lien n'est plus touché."""
        lead = registre.get_model('crm', 'Lead').objects.create(
            company=self.b, nom='Benali', prenom='Karim', ville='Casablanca')
        role_b = Role.objects.create(company=self.b, nom='Tâches B', permissions=['taches_voir', 'crm_voir'])
        appartenance = AppartenanceSociete.objects.create(user=self.u1, company=self.b, role=role_b)
        tache = _liee(self.u1, CibleLiable.LEAD, lead.pk, libelle='Ancien libellé')
        Tache.objects.filter(pk=tache.pk).update(company=self.b)
        self.assertEqual(reverifier_liens(self.b.pk, JOUR, maintenant=self.MAINTENANT), 1)
        tache.refresh_from_db()
        attendu = (self.b.pk, LienEtat.OK, 'Karim Benali — Casablanca', self.MAINTENANT)
        self.assertEqual((tache.company_id, tache.lien_etat, tache.lien_libelle, tache.lien_verifie_le), attendu)
        self.u1.refresh_from_db()
        self.assertEqual(self.u1.company_id, self.a.pk, "la société d'attache a été écrite")
        appartenance.delete()
        demain = self.MAINTENANT + datetime.timedelta(days=1)
        self.assertEqual(reverifier_liens(self.b.pk, JOUR, maintenant=demain), 0)
        tache.refresh_from_db()
        self.assertEqual((tache.company_id, tache.lien_etat, tache.lien_libelle, tache.lien_verifie_le), attendu)
