"""ACHT1000 — règle UNIQUE du retard d'un chantier (``retard_chantier.py``),
servie par ``InstallationSerializer`` en liste ET en détail.

Run :
    python manage.py test apps.installations.tests_retard_chantier -v2
"""
import datetime
import itertools
import json
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.dates import aujourd_hui_local
from apps.installations import selectors_assistant
from apps.installations.date_de_pose import fin_de_pose, marquer_estampille
from apps.installations.models import Installation, InstallationActivity, Intervention
from apps.installations.planification_pose import (
    _ecrire_chantier, date_du_chantier_suivie, effacer_fin_au_patch,
    effacer_fin_caduque, planifier_pose,
)
from apps.installations.retard_chantier import retard_du_chantier
from apps.installations.selectors_lot import chantiers_en_retard_qs
from apps.installations.services import appliquer_replanification_masse, replanifier

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
INTERVENTIONS = '/api/django/installations/interventions/'
CONTRATS = Path(__file__).resolve().parent / 'contract_samples'
J = datetime.date(2026, 12, 18)


def _contrat(nom):
    return json.loads((CONTRATS / f'{nom}.json').read_text(encoding='utf-8'))


def _chantier(statut=Installation.Statut.PLANIFIE, debut=None, fin=None,
              annule=False):
    """Chantier EN MÉMOIRE (aucune base) : la règle ne lit que la ligne."""
    return Installation(statut=statut, date_pose_prevue=debut,
                        date_pose_fin_prevue=fin, annule=annule)


class RegleRetardTests(SimpleTestCase):
    def test_fin_prevue_passee_avant_installe_non_annule_en_retard(self):
        """ROUGE sur 50fb017 : module absent. Planifié, pose à J−3 sans fin
        prévue ⇒ en retard de 3 jours."""
        inst = _chantier(debut=J - datetime.timedelta(days=3))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 3})

    def test_la_date_du_chantier_suit_son_premier_jour_de_pose(self):
        """Décision pure : (saisie, avant, après) → nouvelle date ou rien."""
        def j(n):
            return None if n is None else J + datetime.timedelta(days=n)
        cas = [
            (3, [3], [6], 6),             # la seule pose reportée
            (3, [3, 4], [6, 4], 4),       # premier jour repoussé après le suivant
            (4, [6, 4], [3, 4], 3),       # … puis défait
            (3, [3, 4], [3, 7], None),    # journée suivante
            (2, [3], [6], None),          # date choisie à part des poses
            (None, [3], [6], None),       # estampille, ou aucune date
            (3, [3, 3], [6, 3], None),    # une autre équipe pose toujours ce jour-là
            (3, [-4, 3], [-4, 5], 5),     # reprise après une journée faite
            (-4, [-4, 3], [2, 3], 2),     # premier jour manqué, reporté
            (-4, [-4, -3, 3], [-4, -3, 4], None),  # Kasbah
            # Le planning écrit la date AVANT les poses : rien de plus à suivre.
            (4, [3, 4], [4, 4], None), (4, [4, 4], [4, 5], None),
            (2, [3, 4], [2, 4], None), (2, [2, 4], [2, 3], None),
        ]
        for saisie, avant, apres, attendu in cas:
            with self.subTest(saisie=saisie, avant=avant, apres=apres):
                self.assertEqual(date_du_chantier_suivie(
                    j(saisie), [j(n) for n in avant], [j(n) for n in apres], J), j(attendu))

    def test_tout_report_efface_l_ancienne_fin(self):
        """D-CHL5-52 — (ancienne date, nouvelle) → la fin, saisie à J+4, est
        effacée ou non. ROUGE AVANT : reportée à J+2, ou avancée, elle restait."""
        def j(n):
            return None if n is None else J + datetime.timedelta(days=n)
        cas = [(1, 2, True), (3, 1, True), (1, 6, True),   # reports
               (1, 1, False), (None, 2, False),            # même date, première date
               (6, 6, True), (None, 6, True)]              # fin déjà passée ce jour-là
        for ancienne, nouvelle, efface in cas:
            with self.subTest(ancienne=ancienne, nouvelle=nouvelle), patch(
                    'apps.installations.activity.log_note') as note:
                inst = _chantier(debut=j(ancienne), fin=j(4))
                self.assertIs(effacer_fin_caduque(inst, j(ancienne), j(nouvelle), None), efface)
                self.assertEqual(inst.date_pose_fin_prevue, None if efface else j(4))
                self.assertEqual(note.call_count, int(efface))

    def test_la_fiche_qui_reporte_efface_l_ancienne_fin(self):
        """D-CHL5-52 — PATCH du chantier : une fin envoyée avec la date tient."""
        demain, apres = J + datetime.timedelta(days=1), J + datetime.timedelta(days=2)
        cas = [({'date_pose_prevue': apres}, demain, True),
               ({'date_pose_prevue': apres, 'date_pose_fin_prevue': apres}, demain, False),
               ({'date_pose_prevue': demain}, demain, False),
               ({'date_pose_prevue': apres}, None, False),
               ({'date_pose_prevue': None}, demain, False),
               ({'notes': 'RAS'}, demain, False)]
        for champs, avant, efface in cas:
            with self.subTest(champs=champs, avant=avant), patch(
                    'apps.installations.activity.log_note'), patch.object(
                    Installation, 'save') as save:
                ancien = _chantier(debut=avant, fin=J + datetime.timedelta(days=4))
                inst = _chantier(debut=champs.get('date_pose_prevue', avant),
                                 fin=ancien.date_pose_fin_prevue)
                effacer_fin_au_patch(inst, ancien, champs, None)
                self.assertIs(inst.date_pose_fin_prevue is None, efface)
                self.assertEqual(save.call_count, int(efface))

    def test_dater_n_ecrit_jamais_le_responsable(self):
        """D-CHL5-55 — ce qui date une pose n'écrit que les dates du chantier ;
        « qui pose » se lit sur l'intervention, le responsable à défaut."""
        from types import SimpleNamespace
        with patch.object(Installation, 'save') as save, patch(
                'apps.installations.activity.log_changes'):
            _ecrire_chantier(_chantier(debut=J), None, J + datetime.timedelta(days=1), None)
        self.assertEqual(save.call_args.kwargs['update_fields'],
                         ['date_pose_prevue', 'date_pose_fin_prevue', 'custom_data'])
        chef, poseur = SimpleNamespace(pk=1), SimpleNamespace(pk=2)
        for tech, poses_a, attendu in ((chef, poseur, poseur), (chef, None, chef),
                                       (None, poseur, poseur), (None, None, None)):
            with self.subTest(responsable=tech, pose=poses_a):
                inst = SimpleNamespace(
                    technicien_responsable=tech, technicien_responsable_id=tech and tech.pk,
                    statut='planifie', date_pose_prevue=J, date_pose_fin_prevue=None,
                    annule=False, custom_data=None)
                pose = SimpleNamespace(pk=7, technicien=poses_a, statut='a_preparer',
                                       technicien_id=poses_a and poses_a.pk, date_prevue=J)
                self.assertIs(selectors_assistant._technicien(inst, pose), attendu)
                self.assertEqual(
                    'sans_technicien' in selectors_assistant.blocages_du_chantier(
                        inst, J, False, [pose]), attendu is None)

    def test_la_fin_prevue_prime_sur_le_debut(self):
        """Mutant « lire date_pose_prevue avant date_pose_fin_prevue » ⇒ échec :
        pose commencée à J−2, fin prévue à J+1 ⇒ pas en retard."""
        inst = _chantier(debut=J - datetime.timedelta(days=2),
                         fin=J + datetime.timedelta(days=1))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': False, 'jours': None})
        inst = _chantier(debut=J - datetime.timedelta(days=5),
                         fin=J - datetime.timedelta(days=2))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 2})

    def test_fin_prevue_aujourdhui_pas_en_retard(self):
        self.assertFalse(retard_du_chantier(_chantier(debut=J), J)['en_retard'])

    def test_installe_annule_ou_sans_date_jamais_en_retard(self):
        passe = J - datetime.timedelta(days=10)
        cas = {
            'installé': _chantier(statut=Installation.Statut.INSTALLE, debut=passe),
            'clôturé': _chantier(statut=Installation.Statut.CLOTURE, debut=passe),
            'hérité posé': _chantier(statut=Installation.Statut.POSE, debut=passe),
            'annulé': _chantier(debut=passe, annule=True),
            'sans date': _chantier(),
        }
        for nom, inst in cas.items():
            with self.subTest(cas=nom):
                self.assertEqual(retard_du_chantier(inst, J),
                                 {'en_retard': False, 'jours': None})

    def test_statut_herite_avant_installe_compte(self):
        inst = _chantier(statut=Installation.Statut.POSE_EN_COURS,
                         debut=J - datetime.timedelta(days=1))
        self.assertEqual(retard_du_chantier(inst, J),
                         {'en_retard': True, 'jours': 1})


class RetardServiTests(TestCase):
    def setUp(self):
        from authentication.models import Company
        n = next(_seq)
        self.company, _ = Company.objects.get_or_create(
            slug=f'acht1000-co-{n}', defaults={'nom': f'ACHT1000 Co {n}'})
        self.user = User.objects.create_user(
            username=f'acht1000-{n}', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.inst = Installation.objects.create(
            company=self.company, reference=f'CHT-ACHT1000-{n}',
            statut=Installation.Statut.PLANIFIE,
            date_pose_prevue=aujourd_hui_local() - datetime.timedelta(days=3))

    def test_liste_et_detail_portent_le_retard_du_serveur(self):
        attendu = {'en_retard': True, 'jours': 3}
        r = self.api.get(BASE)
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        ligne = next(x for x in rows if x['id'] == self.inst.id)
        self.assertEqual(ligne['retard'], attendu)
        r = self.api.get(f'{BASE}{self.inst.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['retard'], attendu)

    def test_forme_du_contrat_liste_carte(self):
        contrat = _contrat('chantiers_liste_carte')
        r = self.api.get(BASE)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        ligne = next(x for x in rows if x['id'] == self.inst.id)
        for nom in ('exemple', 'exemple_en_retard'):
            with self.subTest(exemple=nom):
                self.assertEqual(set(ligne['retard']),
                                 set(contrat[nom]['retard']))
        self.assertEqual(set(ligne['retard']),
                         set(_contrat('chantier_pret_a_poser')['exemple']['retard']))

    def _pose(self, inst, *decalages, annulee=False):
        for d in decalages:
            Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose',
                date_prevue=aujourd_hui_local() + datetime.timedelta(days=d),
                annulee=annulee)

    def _cree(self, debut, fin=None):
        jour = aujourd_hui_local()
        return Installation.objects.create(
            company=self.company, reference=f'CHT-N3-{next(_seq)}',
            statut=Installation.Statut.PLANIFIE,
            date_pose_prevue=jour + datetime.timedelta(days=debut),
            date_pose_fin_prevue=None if fin is None else jour + datetime.timedelta(days=fin))

    def _retards_requete(self):
        """``{pk: jours}`` lu par la requête du cockpit."""
        jour = aujourd_hui_local()
        return {i.pk: (jour - i.fin_prevue_retard).days
                for i in chantiers_en_retard_qs(self.company, jour)}

    def test_fin_saisie_depassee_en_retard_malgre_une_pose_a_venir(self):
        """D-CHL5-6 (Kasbah) — fin prévue saisie à J−2, poses à J−4, J−3 et
        une journée encore à venir (J+3, ou aujourd'hui même) : en retard de 2
        jours, par la règle, la requête et la fiche. Échoue sans la
        correction : la pose à venir effaçait le retard. La fin de pose de la
        frise (« Installé prévu », NEUF-6) reste le DERNIER jour planifié."""
        jour = aujourd_hui_local()
        attendu = {'en_retard': True, 'jours': 2}
        for reste in (3, 0):
            with self.subTest(pose_a_venir=reste):
                inst = self._cree(-4, -2)
                self._pose(inst, -4, -3, reste)
                self._pose(inst, 9, annulee=True)
                self.assertEqual(retard_du_chantier(inst, jour), attendu)
                self.assertEqual(self._retards_requete().get(inst.pk), 2)
                r = self.api.get(f'{BASE}{inst.id}/')
                self.assertEqual(r.status_code, 200)
                self.assertEqual(r.data['retard'], attendu)
                derniere = jour + datetime.timedelta(days=reste)
                self.assertEqual(fin_de_pose(inst, derniere), derniere)

    def test_pose_reportee_fin_effacee_pas_en_retard(self):
        """Le cas inverse : un vrai report (``planification_pose``) efface la
        fin devenue antérieure au nouveau début ; plus de fin dépassée, donc
        aucun retard, même après une journée de pose passée. Échoue si la
        fin n'est plus effacée ou si la règle lit la première pose."""
        jour = aujourd_hui_local()
        inst = self._cree(-6, -3)
        self._pose(inst, -5)
        self.assertEqual(retard_du_chantier(inst, jour), {'en_retard': True, 'jours': 3})
        _ecrire_chantier(inst, self.user, jour + datetime.timedelta(days=2), None)
        self._pose(inst, 2)
        inst.refresh_from_db()
        self.assertIsNone(inst.date_pose_fin_prevue)
        self.assertEqual(retard_du_chantier(inst, jour), {'en_retard': False, 'jours': None})
        self.assertNotIn(inst.pk, self._retards_requete())

    def _par_service(self, iv, cible):
        self.assertTrue(replanifier(iv, cible, 'Client absent', self.user))

    def _par_rendez_vous(self, iv, cible):
        r = self.api.post(f'{INTERVENTIONS}{iv.pk}/confirmer-rdv/',
                          {'date_prevue': str(cible), 'confirme': True}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def _par_masse(self, iv, cible):
        """Le créneau proposé dépend des jours ouvrés : il est fixé ici, tout
        le reste (application, service de report) est le vrai chemin."""
        propositions = {'propositions': [{
            'intervention_id': iv.pk,
            'proposition': {'technicien_id': self.user.pk, 'date': str(cible)}}]}
        with patch('apps.installations.services.previsualiser_replanification_masse',
                   return_value=propositions):
            r = appliquer_replanification_masse(
                self.company, jour=iv.date_prevue, motif='Pluie', user=self.user)
        self.assertEqual([d['intervention_id'] for d in r['deplacees']], [iv.pk])

    def _par_fiche(self, iv, cible):
        r = self.api.patch(f'{INTERVENTIONS}{iv.pk}/', {'date_prevue': str(cible)}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def _par_agenda(self, iv, cible):
        r = self.api.post('/api/django/reporting/calendar/reschedule/',
                          {'type': 'intervention', 'id': iv.pk, 'date': str(cible)}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def _par_planifier_la_pose(self, iv, cible):
        planifier_pose(iv.installation, self.user, date_pose=cible)

    def test_pose_deplacee_par_tout_chemin_efface_la_fin_depassee(self):
        """D-CHL5-6 — fin saisie à J−3, pose de J−4 déplacée à J+2 : plus aucun
        retard, quel que soit le chemin, et le fil du chantier dit une seule
        fois la fin retirée. Sans la correction, les cinq premiers chemins
        échouent (la fin restait à J−3 : « 3 jours de retard ») ; « planifier
        la pose » effaçait déjà la fin, mais sans rien écrire au fil."""
        jour = aujourd_hui_local()
        cible = jour + datetime.timedelta(days=2)
        chemins = {
            'service de report': self._par_service,
            'rendez-vous': self._par_rendez_vous,
            'masse': self._par_masse,
            'fiche (PATCH)': self._par_fiche,
            'agenda': self._par_agenda,
            'planifier la pose': self._par_planifier_la_pose,
        }
        for nom, deplacer in chemins.items():
            with self.subTest(chemin=nom):
                inst = self._cree(-5, -3)
                self._pose(inst, -4)
                iv = Intervention.objects.get(installation=inst)
                self.assertEqual(retard_du_chantier(inst, jour), {'en_retard': True, 'jours': 3})
                deplacer(iv, cible)
                iv.refresh_from_db()
                self.assertEqual(iv.date_prevue, cible)
                inst = Installation.objects.get(pk=inst.pk)
                self.assertIsNone(inst.date_pose_fin_prevue)
                self.assertEqual(retard_du_chantier(inst, jour),
                                 {'en_retard': False, 'jours': None})
                self.assertNotIn(inst.pk, self._retards_requete())
                self.assertEqual(InstallationActivity.objects.filter(
                    installation=inst, body__startswith='Fin de pose prévue le').count(), 1)

    def test_tout_report_efface_la_fin_encore_a_venir(self):
        """D-CHL5-52 — fin saisie à J+9, pose de J+5 reportée à J+7 puis avancée
        à J+3 : l'ancienne fin tombe par tout chemin. ROUGE AVANT : tous la
        gardaient, elle n'était pas encore dépassée."""
        jour = aujourd_hui_local()

        def chantier_patch(iv, cible):
            r = self.api.patch(f'{BASE}{iv.installation_id}/',
                               {'date_pose_prevue': str(cible)}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        for deplacer in (self._par_service, self._par_rendez_vous, self._par_masse,
                         self._par_fiche, self._par_agenda, self._par_planifier_la_pose,
                         chantier_patch):
            for vers in (7, 3):
                with self.subTest(chemin=deplacer.__name__, vers=vers):
                    inst = self._cree(5, 9)
                    self._pose(inst, 5)
                    iv = Intervention.objects.get(installation=inst)
                    deplacer(iv, jour + datetime.timedelta(days=vers))
                    inst.refresh_from_db()
                    self.assertIsNone(inst.date_pose_fin_prevue)
                    self.assertEqual(InstallationActivity.objects.filter(
                        installation=inst, body__startswith='Fin de pose prévue le').count(), 1)

    def test_meme_date_ou_nouvelle_fin_ne_perd_pas_la_fin(self):
        """D-CHL5-52 — confirmer la même date n'est pas un report ; un report qui
        porte sa fin garde celle-là."""
        jour = aujourd_hui_local()
        inst = self._cree(5, 9)
        self._pose(inst, 5)
        iv = Intervention.objects.get(installation=inst)
        self._par_rendez_vous(iv, iv.date_prevue)
        inst.refresh_from_db()
        self.assertEqual(inst.date_pose_fin_prevue, jour + datetime.timedelta(days=9))
        planifier_pose(inst, self.user, date_pose=jour + datetime.timedelta(days=7),
                       date_fin=jour + datetime.timedelta(days=8))
        inst.refresh_from_db()
        self.assertEqual(
            (inst.date_pose_prevue, inst.date_pose_fin_prevue),
            (jour + datetime.timedelta(days=7), jour + datetime.timedelta(days=8)))

    def test_la_date_du_chantier_suit_la_pose_reportee_par_tout_chemin(self):
        """Le planning et l'agenda faisaient suivre ``date_pose_prevue`` ; un
        report écrit sur l'intervention (fiche, rendez-vous, masse, service) la
        laissait à l'ancien jour. ROUGE AVANT pour ces quatre chemins."""
        jour = aujourd_hui_local()
        cible = jour + datetime.timedelta(days=6)
        for deplacer in (self._par_service, self._par_rendez_vous, self._par_masse,
                         self._par_fiche, self._par_agenda, self._par_planifier_la_pose):
            with self.subTest(chemin=deplacer.__name__):
                inst = self._cree(3)
                self._pose(inst, 3)
                deplacer(Intervention.objects.get(installation=inst), cible)
                inst.refresh_from_db()
                self.assertEqual(inst.date_pose_prevue, cible)
                self.assertEqual(InstallationActivity.objects.filter(
                    installation=inst, field='date_pose_prevue').count(), 1)

    def test_la_date_du_chantier_ne_suit_pas_ce_qui_n_est_pas_son_premier_jour(self):
        """Une journée suivante, une date choisie à part, l'estampille et un
        chantier déjà posé gardent leur date."""
        jour = aujourd_hui_local()

        def date_apres(inst, de, vers):
            iv = Intervention.objects.get(
                installation=inst, date_prevue=jour + datetime.timedelta(days=de))
            self._par_fiche(iv, jour + datetime.timedelta(days=vers))
            inst.refresh_from_db()
            return (inst.date_pose_prevue - jour).days
        deux = self._cree(3)
        self._pose(deux, 3, 4)
        self.assertEqual(date_apres(deux, 4, 7), 3)      # journée suivante
        self.assertEqual(date_apres(deux, 3, 9), 7)      # premier jour : le suivant
        self.assertEqual(date_apres(deux, 9, 3), 3)      # défait : il revient
        a_part = self._cree(2)
        self._pose(a_part, 3)
        self.assertEqual(date_apres(a_part, 3, 6), 2)
        estampille = self._cree(3)
        marquer_estampille(estampille)
        estampille.save(update_fields=['custom_data'])
        self._pose(estampille, 3)
        self.assertEqual(date_apres(estampille, 3, 6), 3)
        pose = self._cree(3)
        self._pose(pose, 3)
        Installation.objects.filter(pk=pose.pk).update(statut=Installation.Statut.INSTALLE)
        self.assertEqual(date_apres(pose, 3, 6), 3)

    def test_journee_ajoutee_ou_datee_apres_la_fin_garde_le_retard(self):
        """Kasbah — une journée AJOUTÉE à J+3 après une fin saisie à J−2, puis
        glissée à J+4, ou une pose sans date datée à J+3, ne reporte rien : 2
        jours de retard. Vert avant la correction ; échoue si toute écriture
        d'une pose future effaçait la fin."""
        jour = aujourd_hui_local()
        attendu = {'en_retard': True, 'jours': 2}
        inst = self._cree(-4, -2)
        self._pose(inst, -4, -3, 3)
        ajoutee = Intervention.objects.get(installation=inst, date_prevue__gt=jour)
        sans_date = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose')

        def verifie(etape):
            with self.subTest(etape=etape):
                relu = Installation.objects.get(pk=inst.pk)
                self.assertEqual(retard_du_chantier(relu, jour), attendu)
                self.assertEqual(self._retards_requete().get(inst.pk), 2)

        verifie('journée ajoutée')
        self._par_service(ajoutee, jour + datetime.timedelta(days=4))
        verifie('journée ajoutée puis glissée')
        self._par_service(sans_date, jour + datetime.timedelta(days=3))
        verifie('pose datée pour la première fois')

    def test_requete_et_regle_disent_le_meme_retard(self):
        """ACHT1992 — la requête du cockpit et la règle ligne à ligne donnent
        les mêmes chantiers et la même fin (jours) sur des cas mêlés."""
        jour = aujourd_hui_local()
        passee = self._cree(-6)
        self._pose(passee, -5, -4)            # poses toutes passées : 4 jours
        sans_pose = self._cree(-8, -2)        # sans pose : fin prévue, 2 jours
        fin_avant = self._cree(-6, -9)        # fin prévue avant la date : 6 jours
        a_venir = self._cree(-6, -3)
        self._pose(a_venir, -5, 1)            # fin saisie dépassée : 3 jours
        kasbah = self._cree(-4, -2)
        self._pose(kasbah, -4, -3, 3)         # fin saisie dépassée : 2 jours
        debordee = self._cree(-6, -4)
        self._pose(debordee, -6, -1)          # pose après la fin saisie : 4 jours
        sans_fin = self._cree(-6)
        self._pose(sans_fin, -5, 1)           # sans fin, pose à venir : pas en retard
        tardive = self._cree(-6, 4)
        self._pose(tardive, -5)               # fin prévue à venir : pas en retard
        estampille = self._cree(-1, -3)       # date du clic, pas une saisie : 3 jours
        marquer_estampille(estampille)
        estampille.save(update_fields=['custom_data'])
        sans_date = self._cree(-1, -5)        # fin seule : 5 jours
        sans_date.date_pose_prevue = None
        sans_date.save(update_fields=['date_pose_prevue'])
        regle = {}
        for inst in (self.inst, passee, sans_pose, fin_avant, a_venir, kasbah, debordee,
                     sans_fin, tardive, estampille, sans_date):
            r = retard_du_chantier(inst, jour)
            if r['en_retard']:
                regle[inst.pk] = r['jours']
        self.assertEqual(self._retards_requete(), regle)
        self.assertEqual(regle, {
            self.inst.pk: 3, passee.pk: 4, sans_pose.pk: 2, fin_avant.pk: 6,
            a_venir.pk: 3, kasbah.pk: 2, debordee.pk: 4, estampille.pk: 3,
            sans_date.pk: 5})
