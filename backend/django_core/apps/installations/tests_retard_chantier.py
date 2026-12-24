"""ACHT1000 — règle UNIQUE du retard d'un chantier (``retard_chantier.py``),
servie par ``InstallationSerializer`` en liste ET en détail.

Run :
    python manage.py test apps.installations.tests_retard_chantier -v2
"""
import datetime
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.dates import aujourd_hui_local
from apps.installations.date_de_pose import fin_de_pose, marquer_estampille
from apps.installations.models import Installation, Intervention
from apps.installations.planification_pose import _ecrire_chantier
from apps.installations.retard_chantier import retard_du_chantier
from apps.installations.selectors_lot import chantiers_en_retard_qs

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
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
        _ecrire_chantier(inst, self.user, jour + datetime.timedelta(days=2), None, None)
        self._pose(inst, 2)
        inst.refresh_from_db()
        self.assertIsNone(inst.date_pose_fin_prevue)
        self.assertEqual(retard_du_chantier(inst, jour), {'en_retard': False, 'jours': None})
        self.assertNotIn(inst.pk, self._retards_requete())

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
