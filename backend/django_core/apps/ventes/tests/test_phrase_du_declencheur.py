"""``conception.service.phrase_du_declencheur`` — l'heure affichée est celle
du fuseau de la SOCIÉTÉ, jamais celle du serveur.

Déplacé tel quel de ``test_conception_lead.py`` (fichier gelé, C20).
"""
import json
from pathlib import Path

from django.test import SimpleTestCase, TestCase

# Module (jamais ses classes) : le chargeur ne rejoue pas ses tests ici.
from apps.ventes.tests import test_conception_lead as _tcl


class PhraseDuDeclencheurFuseauTests(SimpleTestCase):
    def test_heure_de_la_societe_pas_du_serveur(self):
        """Serveur en UTC, société dans un autre fuseau (UTC+9, sans heure d'été) :
        23 h 30 UTC s'affiche le lendemain à 8 h 30, l'heure que montre l'arbre du lead."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from django.utils import timezone

        from apps.ventes.conception.service import phrase_du_declencheur

        quand = datetime(2026, 11, 23, 23, 30, tzinfo=tz.utc)
        with timezone.override(tz.utc), mock.patch('core.tz_display._company_timezone_name',
                                                   return_value='Asia/Tokyo'):
            phrase = phrase_du_declencheur(SimpleNamespace(company=object()), [], 'pose_enregistree', quand)
        self.assertTrue(phrase.startswith('Recalculé le 24/11 à 8 h 30'), phrase)

    def test_r44_5_plages_horaires_en_clair(self):
        """R44-5 — la plage d'ouverture se lit en heures, jamais en structure Python brute."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.service import phrase_du_declencheur

        champs = [{'champ': 'plages', 'avant': {'ouvre': [[8, 22]]}, 'apres': {'ouvre': [[6, 22]]}}]
        with mock.patch('core.tz_display._company_timezone_name', return_value='Africa/Casablanca'):
            phrase = phrase_du_declencheur(SimpleNamespace(company=object()), champs, 'pose_enregistree',
                                           datetime(2026, 12, 19, 0, 47, tzinfo=tz.utc))
        self.assertIn("Heures d'ouverture : 8 h–22 h → 6 h–22 h", phrase)
        self.assertNotIn('ouvre', phrase)
        self.assertNotIn('[', phrase)

    def test_r45_7_acal2127_debut_et_fin_de_journee_en_une_plage_sans_valeur_inchangee(self):
        """R45-7 / ACAL2127 — début et fin de journée se disent en une plage (l'heure inchangée lue sur le
        lead), et une valeur inchangée (« 22 → 22 ») n'est jamais listée."""
        from datetime import datetime, timezone as tz
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception.service import phrase_du_declencheur

        lead = SimpleNamespace(company=object(), heure_debut=6, heure_fin=22)
        champs = [{'champ': 'heure_debut', 'avant': 8, 'apres': 6},
                  {'champ': 'heure_fin', 'avant': 22, 'apres': 22}]
        with mock.patch('core.tz_display._company_timezone_name', return_value='Africa/Casablanca'):
            phrase = phrase_du_declencheur(lead, champs, 'pose_enregistree',
                                           datetime(2026, 12, 19, 0, 47, tzinfo=tz.utc))
        self.assertTrue(phrase.endswith(": Heures d'ouverture : 8 h–22 h → 6 h–22 h"), phrase)
        self.assertNotIn('Heure de début', phrase)
        self.assertNotIn('Heure de fin', phrase)


class ContratConceptionAucuneTests(SimpleTestCase):
    """Un lead neuf sans conception : `exemple_aucune` a exactement les clés que la vue
    `conception_du_lead` sert dans ce cas (200, jamais une version rangée)."""

    def test_exemple_aucune_a_les_cles_de_la_vue(self):
        doc = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                          / 'conception_lead.json').read_text(encoding='utf-8'))
        self.assertEqual(set(doc['exemple_aucune']), {'etat', 'code', 'detail'})
        self.assertEqual((doc['exemple_aucune']['etat'], doc['exemple_aucune']['code']),
                         ('aucune', 'conception_absente'))

    def test_calcul_en_file_sert_exemple_en_calcul_sinon_aucune(self):
        """Lot 69 — lead neuf dont le calcul de repli est en file : la vue servait `aucune` (la carte disait
        « Pas encore de conception »). Le marqueur de la relance vivant : `exemple_en_calcul`, mot pour mot."""
        from types import SimpleNamespace
        from unittest import mock

        from rest_framework.test import APIRequestFactory, force_authenticate

        from apps.ventes.views import conception as vue

        doc = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                          / 'conception_lead.json').read_text(encoding='utf-8'))
        utilisateur = SimpleNamespace(is_authenticated=True, is_active=True, company=SimpleNamespace(pk=5))
        servis = []
        for en_file in (True, False):
            requete = APIRequestFactory().get('/api/django/ventes/conception/3/')
            force_authenticate(requete, user=utilisateur)
            with mock.patch.object(vue, '_lead_visible', return_value=SimpleNamespace(pk=3)), \
                    mock.patch('apps.ventes.selectors_conception.conception_courante', return_value=None), \
                    mock.patch('apps.ventes.conception.receivers.relance_en_file', return_value=en_file) as lu, \
                    mock.patch.object(vue.conception_du_lead.cls, 'permission_classes', []):
                servis.append(vue.conception_du_lead(requete, lead_id=3).data)
            lu.assert_called_once_with(5, lead_id=3)
        self.assertEqual(servis, [doc['exemple_en_calcul'], doc['exemple_aucune']])  # rouge : `aucune` deux fois


class NoteDuDernierChangementTests(_tcl._emprunt(_tcl.RelanceConceptionTests, '_relancer'),
                                   _tcl._emprunt(_tcl.FigeageDevisAutoTests, *_tcl._FABRIQUES), TestCase):
    """ACAL2127 — en base : la note de la carte Conception est celle du DERNIER changement de la fiche."""

    def _lead_pro(self, debut):
        from decimal import Decimal

        from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe
        company, lead = self._ci(conso_mensuelle_kwh=Decimal('6000'), jours_ouverture=[1, 2, 3, 4, 5],
                                 heure_debut=debut, heure_fin=22)
        _reglages_de_la_societe(company)
        self.assertTrue(self._relancer(lead, company, _tcl._declencheur()).ecrite)
        return company, lead

    def _courante(self, lead):
        from apps.ventes.models import ConceptionLead
        return ConceptionLead.objects.get(lead=lead, courante=True)

    def test_acal2127_debut_de_journee_8_vers_6_range_la_note_heures_d_ouverture(self):
        """Le début de journée passe de 8 à 6 : une version est rangée, sa note finit par « Heures
        d'ouverture : 8 h–22 h → 6 h–22 h » (jamais « 22 → 22 »), et la relire donne la même phrase."""
        from apps.crm.models import Lead

        company, lead = self._lead_pro(8)
        Lead.objects.filter(pk=lead.pk).update(heure_debut=6)
        lead.refresh_from_db()
        relance = self._relancer(lead, company, _tcl._declencheur(
            'lead_entrees_modifiees', heure_debut=(8, 6), heure_fin=(22, 22)))
        self.assertTrue(relance.ecrite)
        for raison in (relance.conception.declencheur['raison'], self._courante(lead).declencheur['raison']):
            self.assertTrue(raison.endswith(": Heures d'ouverture : 8 h–22 h → 6 h–22 h"), raison)
            self.assertNotIn('22 → 22', raison)
        self.assertEqual(self._courante(lead).entrees_utilisees['plages']['valeur'], {'ouvre': [[6, 22]]})

    def test_acal2127_un_recalcul_plus_ancien_fini_apres_ne_garde_pas_son_ancienne_note(self):
        """Deux recalculs se croisent : celui du changement 9 → 8, plus lent, range sa version PENDANT que
        celui du changement 8 → 6 calcule. La fiche dit 6 h : la version courante est celle de 6 h et sa
        note dit « 8 h–22 h → 6 h–22 h » ; l'ancienne note « 9 h–22 h → 8 h–22 h » ne reste pas."""
        import copy
        from datetime import timedelta
        from unittest import mock

        from django.utils import timezone
        from freezegun import freeze_time

        from apps.crm.models import Lead
        from apps.ventes.conception import moteur

        company, lead = self._lead_pro(9)
        lu_par_le_lent = copy.copy(lead)
        lu_par_le_lent.heure_debut = 8  # ce que le recalcul lent avait lu à son départ
        Lead.objects.filter(pk=lead.pk).update(heure_debut=6)
        lead.refresh_from_db()
        calculer, croise = moteur.calculer_conception, []

        def pendant_le_calcul(*args, **kwargs):
            if not croise:
                croise.append(True)
                with freeze_time(timezone.now() + timedelta(seconds=30)):
                    lent = self._relancer(lu_par_le_lent, company, _tcl._declencheur(
                        'lead_entrees_modifiees', heure_debut=(9, 8)))
                self.assertTrue(lent.ecrite)
            return calculer(*args, **kwargs)

        with mock.patch.object(moteur, 'calculer_conception', side_effect=pendant_le_calcul):
            relance = self._relancer(lead, company, _tcl._declencheur(
                'lead_entrees_modifiees', heure_debut=(8, 6)))
        courante = self._courante(lead)
        self.assertEqual(courante.entrees_utilisees['plages']['valeur'], {'ouvre': [[6, 22]]})
        self.assertTrue(courante.declencheur['raison'].endswith(": Heures d'ouverture : 8 h–22 h → 6 h–22 h"),
                        courante.declencheur['raison'])
        self.assertTrue(relance.ecrite)

    def test_acal2127_un_recalcul_aux_entrees_depassees_ne_recouvre_pas_le_plus_recent(self):
        """Le sens inverse reste gardé : le recalcul qui a lu 8 h, fini APRÈS celui de 6 h (la fiche dit
        6 h), ne range rien ; la version courante reste celle de 6 h."""
        import copy
        from datetime import timedelta
        from unittest import mock

        from django.utils import timezone
        from freezegun import freeze_time

        from apps.crm.models import Lead
        from apps.ventes.conception import moteur

        company, lead = self._lead_pro(9)
        lu_par_le_lent = copy.copy(lead)
        lu_par_le_lent.heure_debut = 8
        Lead.objects.filter(pk=lead.pk).update(heure_debut=6)
        lead.refresh_from_db()
        calculer, croise = moteur.calculer_conception, []

        def pendant_le_calcul(*args, **kwargs):
            if not croise:
                croise.append(True)
                with freeze_time(timezone.now() + timedelta(seconds=30)):
                    self.assertTrue(self._relancer(lead, company, _tcl._declencheur(
                        'lead_entrees_modifiees', heure_debut=(8, 6))).ecrite)
            return calculer(*args, **kwargs)

        with mock.patch.object(moteur, 'calculer_conception', side_effect=pendant_le_calcul):
            lent = self._relancer(lu_par_le_lent, company, _tcl._declencheur(
                'lead_entrees_modifiees', heure_debut=(9, 8)))
        self.assertFalse(lent.ecrite)
        self.assertEqual(self._courante(lead).entrees_utilisees['plages']['valeur'], {'ouvre': [[6, 22]]})

    def test_acal2127_chemin_reel_fiche_enregistree_puis_tache_la_carte_lit_la_note(self):
        """Rejeu 12–13 (note vue 76 s après l'enregistrement, ou jamais) — le chemin réel : la fiche enregistrée
        (200) ne calcule rien et met UNE tâche en file (5 s de regroupement, file `bulk`) ; jusqu'à son passage la
        route de la carte sert l'ancienne version marquée périmée (la carte relit, bornée) ; la tâche passée, la
        route sert la note « 8 h–22 h → 6 h–22 h » et l'historique porte la ligne qui fait relire la carte."""
        from unittest import mock

        from django.conf import settings
        from django.core.cache import cache
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.ventes import tasks
        from apps.ventes.conception.receivers import DELAI_REGROUPEMENT_S

        cache.clear()
        self.addCleanup(cache.clear)
        company, lead = self._lead_pro(8)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self._utilisateur(company))}')
        phrase = "Heures d'ouverture : 8 h–22 h → 6 h–22 h"
        with mock.patch.object(tasks.task_relancer_conception, 'apply_async') as en_file:
            with self.captureOnCommitCallbacks(execute=True):
                reponse = api.patch(f'/api/django/crm/leads/{lead.pk}/', {'heure_debut': 6}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content[:300])
            en_file.assert_called_once()  # (a) différé : une tâche, aucun calcul dans la requête
            self.assertEqual(en_file.call_args.kwargs['countdown'], DELAI_REGROUPEMENT_S)
            self.assertEqual(settings.CELERY_TASK_ROUTES['ventes.relancer_conception'], {'queue': 'bulk'})
            avant = api.get(_tcl.URL_CONCEPTION % lead.pk).json()
            self.assertEqual((avant['version'], avant['perimee']), (1, True))  # (b)/(c) : la carte est dite à relire
            with self.captureOnCommitCallbacks(execute=True):
                rendu = tasks.task_relancer_conception(**en_file.call_args.kwargs['kwargs'])
        self.assertEqual(rendu, {'version': 2, 'ecrite': True})
        apres = api.get(_tcl.URL_CONCEPTION % lead.pk).json()
        self.assertEqual((apres['version'], apres['perimee']), (2, False))
        self.assertTrue(apres['declencheur']['raison'].endswith(': ' + phrase), apres['declencheur']['raison'])
        historique = api.get(f'/api/django/crm/leads/{lead.pk}/historique/')
        self.assertEqual(historique.status_code, 200)
        self.assertIn(phrase, json.dumps(historique.json(), ensure_ascii=False))
