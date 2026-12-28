"""COCKPIT-CONTRÔLE B5 — le bloc « Contrôle du suivi » (``controle_suivi.py``).

Ordre fondateur du 30/09/2026 : « make reading the data [easy] and [see] if the
commercial did everything as she should ». Contrat PACT10 posé seul et en
premier : ``contract_samples/controle_suivi.json`` — ses ``pourquoi`` et
``notes`` sont les règles de mesure que ces tests épinglent :

  * la FORME est celle du contrat, à tous les niveaux (``exemple``), et une
    société vide rend EXACTEMENT ``exemple_vide`` ;
  * chaque niveau de verdict (alerte / attention / ok / vide) se lit sur
    l'état ACTUEL (les exceptions), jamais sur le seul pourcentage ;
  * chaque état de case (vert / orange / rouge / en_cours / vide), une case
    par jour calendaire, ``ouvre`` selon le calendrier de la société ;
  * chaque liste d'exceptions (en retard, tâches en attente — un report ne
    les en sort pas —, reports, sans prochaine étape — un lead jamais placé
    n'y est pas —, premier contact hors délai), triées, plafonnées à 10 ;
  * les absences déclarées excusent ; les annulations du moteur sortent du
    dénominateur ; la période précédente se mesure pareil ;
  * contrat v2 : le retard (et l'attente d'une tâche) se compte en jours
    OUVRÉS — week-ends, fériés du calendrier et absences déclarées ne
    comptent pas ; à 0 une étape ouverte n'est pas jugée (case « en
    cours ») ; ``reportees`` et ``nb_reports`` sont montrés ; le nombre de
    requêtes ne grandit pas avec le volume ;
  * le détail par type suit l'ordre de la table ; la médiane (jamais la
    moyenne) ; trois résultats lus par les sélecteurs de visites et ventes ;
  * la portée de visibilité et ``owner`` bornent tout ; ``jours`` hors
    7/14/30 et ``owner`` inconnu ou hors portée → 400 ``erreurs``.

Horloge FIXE : mercredi 30/09/2026, 10 h à Casablanca (``frozen``, jamais
tick/move_to). Période par défaut : du jeudi 17/09 au mercredi 30/09.
"""
import datetime
import itertools
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.test_utils import AssertQueryBudgetMixin
from authentication.models import Company
from testkit.time import frozen

from apps.crm.cadence_filet import cloturer_reveils_sans_reponse
from apps.crm.cadence_reperes import (
    CLE_LISTE_FROIDE, RAISON_FROID_DORMANT, RAISON_FROID_REVEILS,
    journaliser_mise_au_froid,
)
from apps.crm import cadence_absence
from apps.crm import controle_listes as cl
from apps.crm import controle_suivi as cs
from apps.crm import horaires, stages, cadence_plan
from apps.crm import suite_touche as st
from apps.crm.cadence_config import CLE_DEVIS, CLES_VISITE
from apps.crm.models import (
    Client, Lead, LeadActivity, PeriodeAbsence, RelanceEtape,
)
from apps.notifications.calendar_utils import jours_ouvres_entre
from apps.notifications.models import Holiday
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.ventes.models import Devis
from apps.visites.models import VisiteTerrain

User = get_user_model()

CASA = horaires.CASABLANCA
GEL = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=CASA)
AUJOURDHUI = GEL.date()
URL = '/api/django/crm/relance-etapes/controle/'
A_FAIRE = RelanceEtape.Statut.A_FAIRE
FAIT = RelanceEtape.Statut.FAIT
SAUTEE = RelanceEtape.Statut.SAUTEE
ANNULEE = RelanceEtape.Statut.ANNULEE

RACINE = Path(__file__).resolve().parents[4]
CONTRAT = json.loads(
    (Path(__file__).resolve().parent / 'contract_samples'
     / 'controle_suivi.json').read_text(encoding='utf-8'))
TABLE = json.loads(
    (RACINE / 'frontend' / 'src' / 'features' / 'crm' / 'relances'
     / 'parcours_suivi.json').read_text(encoding='utf-8'))

_seq = itertools.count(1)


def _jour(decalage):
    """Le jour ``decalage`` jours après le jour gelé (négatif = passé)."""
    return AUJOURDHUI + datetime.timedelta(days=decalage)


def _a(jour, heure=10, minute=0):
    return datetime.datetime.combine(jour, datetime.time(heure, minute),
                                     tzinfo=CASA)


def _lun_ven(debut, fin):
    """Les jours ouvrés du calendrier par défaut d'une société (lundi à
    vendredi, aucun férié) — ``jours_ouvres_entre`` sans base."""
    jours = set()
    jour = debut
    while jour <= fin:
        if jour.weekday() < 5:
            jours.add(jour)
        jour += datetime.timedelta(days=1)
    return jours


#: Les jours ouvrés des tests purs : un mois de lundis à vendredis.
OUVRES = _lun_ven(_jour(-40), _jour(0))


class TableEtParametresTests(SimpleTestCase):
    """Sans base : l'ordre de la table, les refus de ``jours``, les états."""

    def test_l_ordre_des_types_est_celui_de_la_table(self):
        self.assertEqual(list(st.TYPES_ORDONNES),
                         [etape['id'] for etape in TABLE['etapes']])

    def test_jours_par_defaut_et_autorises(self):
        self.assertEqual(cs.parametres_controle(None, None), (14, None, {}))
        for jours in (7, 14, 30):
            self.assertEqual(
                cs.parametres_controle(None, None, str(jours)),
                (jours, None, {}))

    def test_jours_hors_periode_refuse_en_nommant_le_champ(self):
        for brut in ('15', '0', 'abc', '-7', '14.0'):
            with self.subTest(jours=brut):
                _jours, _owner, erreurs = cs.parametres_controle(
                    None, None, brut)
                self.assertEqual(erreurs, {'jours': cs.MESSAGE_JOURS})

    def test_les_etats_d_une_case(self):
        def case(**valeurs):
            base = {'du': 0, cs.A_TEMPS: 0, cs.EN_RETARD: 0, cs.SAUTEES: 0,
                    cs.OUVERT: 0}
            base.update(valeurs)
            return base

        # Second argument : le nombre d'étapes ouvertes EN RETARD de ce jour
        # (contrat v2, `notes.jours.etat`).
        self.assertEqual(cs._etat_du_jour(case(), 0), cs.ETAT_VIDE)
        self.assertEqual(cs._etat_du_jour(case(du=2, a_temps=2), 0),
                         cs.ETAT_VERT)
        self.assertEqual(
            cs._etat_du_jour(case(du=2, a_temps=1, en_retard=1), 0),
            cs.ETAT_ORANGE)
        self.assertEqual(
            cs._etat_du_jour(case(du=2, a_temps=1, sautees=1), 0),
            cs.ETAT_ORANGE)
        self.assertEqual(
            cs._etat_du_jour(case(du=2, a_temps=1, ouvert=1), 1),
            cs.ETAT_ROUGE)
        # Ouvertes, aucune encore en retard (aujourd'hui, ou la veille d'un
        # week-end, d'un férié, d'une absence) : en cours.
        self.assertEqual(
            cs._etat_du_jour(case(du=2, a_temps=1, ouvert=1), 0),
            cs.ETAT_EN_COURS)
        self.assertEqual(
            cs._etat_du_jour(case(du=3, en_retard=1, ouvert=2), 0),
            cs.ETAT_EN_COURS)
        self.assertEqual(cs._etat_du_jour(case(du=1, a_temps=1), 0),
                         cs.ETAT_VERT)


class MesurePureTests(SimpleTestCase):
    """Sans base : juger une étape, compter la frise, le verdict et le détail
    par type sont des calculs PURS sur des étapes déjà lues."""

    def _etape(self, jour, statut=A_FAIRE, fait=None, outcome='',
               cadence='contact', cle='', libelle='Appel', lead_id=1,
               nb_reports=0):
        return RelanceEtape(
            lead_id=lead_id, cadence=cadence, canal='appel', cle=cle,
            libelle=libelle, statut=statut, due_date=jour, due_at=_a(jour),
            traite_le=_a(fait, 11) if fait else None, outcome=outcome,
            nb_reports=nb_reports)

    def test_verdict_cases_et_detail_par_type(self):
        etapes = [
            self._etape(_jour(-9), FAIT, fait=_jour(-9), outcome='non_joint'),
            self._etape(_jour(-8), FAIT, fait=_jour(-7)),
            self._etape(_jour(-7), SAUTEE, fait=_jour(-7)),
            self._etape(_jour(-1)),
            self._etape(_jour(0)),
            self._etape(_jour(-4), FAIT, fait=_jour(-4), cadence='generique',
                        cle=CLE_DEVIS),
        ]
        cases, en_retard_du_jour, verdict, par_type = (
            cs._mesure_de_la_periode(
                etapes, AUJOURDHUI, cadence_absence.CouvertureAbsences(),
                {1: 7}, OUVRES))
        self.assertEqual(verdict, {'du': 5, 'a_temps': 2, 'en_retard': 1,
                                   'sautees': 1, 'ouvert': 1,
                                   'reportees': 0})
        # La case du jour compte l'étape ouverte non jugée.
        self.assertEqual(cases[_jour(0)], {'du': 1, 'a_temps': 0,
                                           'en_retard': 0, 'sautees': 0,
                                           'ouvert': 1})
        self.assertEqual(en_retard_du_jour, {_jour(-1): 1})
        self.assertEqual(cs._etat_du_jour(cases[_jour(0)], 0),
                         cs.ETAT_EN_COURS)
        self.assertEqual(cs._etat_du_jour(cases[_jour(-1)], 1),
                         cs.ETAT_ROUGE)
        lignes = cs._lignes_par_type(par_type)
        self.assertEqual([ligne['type_etape'] for ligne in lignes],
                         [st.TYPE_CONTACT_APPEL, st.TYPE_DEVIS])
        contact, devis = lignes
        self.assertEqual(
            (contact['du'], contact['a_temps'], contact['en_retard'],
             contact['sautees'], contact['ouvert'], contact['reportees']),
            (4, 1, 1, 1, 1, 0))
        self.assertEqual(contact['reponses'],
                         [{'cle': 'non_joint', 'n': 1},
                          {'cle': 'sans_issue', 'n': 1}])
        self.assertIs(devis['est_tache'], True)
        self.assertEqual(devis['reponses'], [{'cle': 'sans_issue', 'n': 1}])

    def test_reportees_parmi_les_seules_etapes_jugees(self):
        """``reportees`` = les étapes JUGÉES repoussées au moins une fois ; une
        étape du jour (non jugée) reportée n'y est pas, et le pourcentage ne
        la retranche jamais."""
        etapes = [
            self._etape(_jour(-9), FAIT, fait=_jour(-9), nb_reports=1),
            self._etape(_jour(-2), nb_reports=3),        # ouverte, en retard
            self._etape(_jour(-8), FAIT, fait=_jour(-7)),
            self._etape(_jour(0), nb_reports=1),         # du jour : non jugée
        ]
        _cases, _jours, verdict, par_type = cs._mesure_de_la_periode(
            etapes, AUJOURDHUI, cadence_absence.CouvertureAbsences(),
            {1: 7}, OUVRES)
        self.assertEqual((verdict['du'], verdict['reportees']), (3, 2))
        [contact] = cs._lignes_par_type(par_type)
        self.assertEqual((contact['du'], contact['reportees']), (3, 2))

    def test_une_absence_du_responsable_excuse_un_retard(self):
        absences = cadence_absence.CouvertureAbsences([PeriodeAbsence(
            utilisateur_id=7, date_debut=_jour(-6), date_fin=_jour(-5))])
        etape = self._etape(_jour(-6), FAIT, fait=_jour(-4))
        self.assertEqual(
            cs._juger(etape, AUJOURDHUI, absences, {1: 7}, OUVRES),
            cs.A_TEMPS)
        self.assertEqual(
            cs._juger(etape, AUJOURDHUI, absences, {1: 8}, OUVRES),
            cs.EN_RETARD)

    def test_une_etape_ouverte_n_est_jugee_qu_apres_un_jour_compte(self):
        vendredi = _jour(-5)
        self.assertEqual(vendredi.weekday(), 4)
        etape = self._etape(vendredi)
        personne = cadence_absence.CouvertureAbsences()
        for lu_le, attendu in ((vendredi, None), (_jour(-4), None),
                               (_jour(-3), None), (_jour(-2), cs.OUVERT)):
            with self.subTest(lu_le=lu_le):
                self.assertEqual(
                    cs._juger(etape, lu_le, personne, {1: 7}, OUVRES),
                    attendu)

    def test_la_periode_precedente(self):
        etapes = [self._etape(_jour(-15), FAIT, fait=_jour(-15)),
                  self._etape(_jour(-16), FAIT, fait=_jour(-14)),
                  self._etape(_jour(-20)),
                  self._etape(_jour(0))]                 # non jugée
        self.assertEqual(
            cs._a_temps_pct(etapes, AUJOURDHUI,
                            cadence_absence.CouvertureAbsences(), {1: 7},
                            OUVRES), 33.3)
        self.assertIsNone(cs._a_temps_pct(
            [], AUJOURDHUI, cadence_absence.CouvertureAbsences(), {},
            OUVRES))

    def test_une_liste_filtree_sur_owner_et_plafonnee(self):
        lignes = [(7, {'n': rang}) for rang in range(12)] + [(8, {'n': 99})]
        tout = cs._liste(lignes, None)
        self.assertEqual(tout['total'], 13)
        self.assertEqual(len(tout['lignes']), cs.LIGNES_MAX)
        self.assertEqual(cs._liste(lignes, 8),
                         {'total': 1, 'lignes': [{'n': 99}]})

    def test_par_commercial_la_mesure_du_verdict_pour_chaque_responsable(self):
        """``par_commercial`` : une ligne par commercial, la mesure du
        verdict restreinte à ses dossiers (contrat, ``notes.par_commercial``)
        — jamais une autre règle."""
        etapes = [
            # Dossier 1, à 7 (commerciale).
            self._etape(_jour(-9), FAIT, fait=_jour(-9), nb_reports=1),
            self._etape(_jour(-8), FAIT, fait=_jour(-7)),      # en retard
            self._etape(_jour(-7), SAUTEE, fait=_jour(-7)),
            self._etape(_jour(-2)),                  # ouverte, en retard
            self._etape(_jour(-1)),                  # ouverte, en retard
            self._etape(_jour(0)),                   # du jour : non jugée
            self._etape(_jour(0), FAIT, fait=_jour(0)),
            # Dossier 2, à 3 (responsable).
            self._etape(_jour(-9), FAIT, fait=_jour(-9), lead_id=2),
            self._etape(_jour(-1), FAIT, fait=_jour(-1), lead_id=2),
            # Dossier 3 : responsable inconnu, dans aucune ligne.
            self._etape(_jour(-5), lead_id=3),
        ]
        proprietaire = {1: 7, 2: 3}
        personne = cadence_absence.CouvertureAbsences()
        en_retard = [(7, {'jours_de_retard': 2}), (7, {'jours_de_retard': 1}),
                     (9, {'jours_de_retard': 4})]
        commerciaux = [{'id': 3, 'nom': 'responsable'},
                       {'id': 7, 'nom': 'commerciale'}]
        lignes = cs._par_commercial(etapes, en_retard, AUJOURDHUI, personne,
                                    proprietaire, OUVRES, commerciaux)
        # Une ligne par commercial, jamais pour un responsable absent de
        # `commerciaux` ; `en_retard_actuel` d'abord : 7 (2) avant 3 (0).
        self.assertEqual([ligne['id'] for ligne in lignes], [7, 3])
        commerciale, responsable = lignes
        self.assertEqual(commerciale, {
            'id': 7, 'nom': 'commerciale', 'du': 6, 'a_temps': 2,
            'en_retard': 1, 'sautees': 1, 'ouvert': 2, 'reportees': 1,
            'a_temps_pct': 33.3, 'en_retard_actuel': 2, 'aujourdhui': 2,
            'touches_faites': 3, 'leads_travailles': 1,
            'touches_par_lead': 3.0})
        self.assertEqual(responsable, {
            'id': 3, 'nom': 'responsable', 'du': 2, 'a_temps': 2,
            'en_retard': 0, 'sautees': 0, 'ouvert': 0, 'reportees': 0,
            'a_temps_pct': 100.0, 'en_retard_actuel': 0, 'aujourdhui': 0,
            'touches_faites': 2, 'leads_travailles': 1,
            'touches_par_lead': 2.0})
        for ligne in lignes:
            with self.subTest(commercial=ligne['id']):
                self.assertEqual(
                    ligne['du'], ligne['a_temps'] + ligne['en_retard']
                    + ligne['sautees'] + ligne['ouvert'])
        # La somme des lignes est le verdict des dossiers connus.
        connues = [e for e in etapes if e.lead_id in proprietaire]
        verdict = cs._mesure_de_la_periode(
            connues, AUJOURDHUI, personne, proprietaire, OUVRES)[2]
        for cle in ('du', 'a_temps', 'en_retard', 'sautees', 'ouvert',
                    'reportees'):
            with self.subTest(cle=cle):
                self.assertEqual(sum(ligne[cle] for ligne in lignes),
                                 verdict[cle])

    def test_par_commercial_touches_par_lead(self):
        """CADV66 — 6 touches faites sur 3 leads donnent 2,0 ; 2 touches faites
        sur 3 leads donnent 0,7 ; sans touche faite : ``null``."""
        etapes = []
        for lead_id in (1, 2, 3):                 # Meryem (7) : 6 faites
            for jour in (-3, -2):
                etapes.append(self._etape(_jour(jour), FAIT, fait=_jour(jour),
                                          lead_id=lead_id))
        etapes += [                               # Asmaa (3) : 2 faites, 3 leads
            self._etape(_jour(-3), FAIT, fait=_jour(-3), lead_id=4),
            self._etape(_jour(-2), FAIT, fait=_jour(-2), lead_id=5),
            self._etape(_jour(-2), A_FAIRE, lead_id=6),
            self._etape(_jour(-2), A_FAIRE, lead_id=7),    # sans touche faite
        ]
        proprietaire = {1: 7, 2: 7, 3: 7, 4: 3, 5: 3, 6: 3, 7: 9}
        commerciaux = [{'id': 3, 'nom': 'asmaa'}, {'id': 7, 'nom': 'meryem'},
                       {'id': 9, 'nom': 'sans'}]
        lignes = {ligne['id']: ligne for ligne in cs._par_commercial(
            etapes, [], AUJOURDHUI, cadence_absence.CouvertureAbsences(),
            proprietaire, OUVRES, commerciaux)}
        trio = ('touches_faites', 'leads_travailles', 'touches_par_lead')
        self.assertEqual([lignes[7][c] for c in trio], [6, 3, 2.0])
        self.assertEqual([lignes[3][c] for c in trio], [2, 3, 0.7])
        self.assertEqual([lignes[9][c] for c in trio], [0, 1, None])

    def test_par_commercial_sans_etape_due_pct_null(self):
        [ligne] = cs._par_commercial(
            [], [], AUJOURDHUI, cadence_absence.CouvertureAbsences(),
            {}, OUVRES, [{'id': 7, 'nom': 'commerciale'}])
        self.assertEqual(ligne, {
            'id': 7, 'nom': 'commerciale', 'du': 0, 'a_temps': 0,
            'en_retard': 0, 'sautees': 0, 'ouvert': 0, 'reportees': 0,
            'a_temps_pct': None, 'en_retard_actuel': 0, 'aujourdhui': 0,
            'touches_faites': 0, 'leads_travailles': 0,
            'touches_par_lead': None})
        self.assertEqual(
            cs._par_commercial([], [], AUJOURDHUI,
                               cadence_absence.CouvertureAbsences(), {},
                               OUVRES, []), [])

    def test_par_commercial_une_absence_excuse_son_responsable_seulement(self):
        """Les absences déclarées jouent PAR responsable, comme au verdict :
        la même étape en retard est « à temps » chez celui qui était absent,
        « en retard » chez l'autre."""
        absences = cadence_absence.CouvertureAbsences([PeriodeAbsence(
            utilisateur_id=7, date_debut=_jour(-8), date_fin=_jour(-8))])
        etapes = [self._etape(_jour(-8), FAIT, fait=_jour(-7)),
                  self._etape(_jour(-8), FAIT, fait=_jour(-7), lead_id=2)]
        lignes = cs._par_commercial(
            etapes, [], AUJOURDHUI, absences, {1: 7, 2: 3}, OUVRES,
            [{'id': 7, 'nom': 'commerciale'}, {'id': 3, 'nom': 'responsable'}])
        parmi = {ligne['id']: ligne for ligne in lignes}
        self.assertEqual((parmi[7]['a_temps'], parmi[7]['en_retard']), (1, 0))
        self.assertEqual((parmi[3]['a_temps'], parmi[3]['en_retard']), (0, 1))

    def test_par_commercial_tri_retard_actuel_ouvert_nom_puis_id(self):
        etapes = [self._etape(_jour(-2), lead_id=5)]     # ouverte, en retard
        commerciaux = [
            {'id': 6, 'nom': 'beta'}, {'id': 4, 'nom': 'beta'},
            {'id': 8, 'nom': 'alpha'}, {'id': 5, 'nom': 'zeta'},
            {'id': 9, 'nom': 'omega'}, {'id': 7, 'nom': 'zzz'}]
        en_retard = [(7, {}), (7, {}), (5, {}), (8, {}), (9, {})]
        lignes = cs._par_commercial(
            etapes, en_retard, AUJOURDHUI,
            cadence_absence.CouvertureAbsences(), {5: 5}, OUVRES,
            commerciaux)
        # 7 (2 en retard) ; puis 1 en retard chacun : 5 (1 ouverte) avant 8
        # et 9 (nom : alpha < omega) ; puis aucun retard : beta 4 avant 6.
        self.assertEqual([ligne['id'] for ligne in lignes],
                         [7, 5, 8, 9, 4, 6])


class JoursComptesTests(SimpleTestCase):
    """Sans base : LA règle du retard (contrat v2, ``notes.retard``) — un
    jour compté est un jour OUVRÉ que n'excuse aucune absence déclarée du
    responsable (ni fermeture de la société), strictement après l'échéance,
    aujourd'hui compris."""

    PERSONNE = cadence_absence.CouvertureAbsences()

    def _compte(self, apres, jusqu_a, *, owner=7, ouvres=OUVRES,
                absences=PERSONNE):
        return cs._jours_comptes(apres, jusqu_a, owner, ouvres, absences)

    def test_le_week_end_ne_compte_pas(self):
        vendredi = _jour(-5)
        self.assertEqual(vendredi.weekday(), 4)
        for lu_le, attendu in ((_jour(-6), 0), (vendredi, 0), (_jour(-4), 0),
                               (_jour(-3), 0), (_jour(-2), 1), (_jour(-1), 2),
                               (_jour(0), 3)):
            with self.subTest(lu_le=lu_le):
                self.assertEqual(self._compte(vendredi, lu_le), attendu)

    def test_une_absence_declaree_retient_ses_jours(self):
        absences = cadence_absence.CouvertureAbsences([PeriodeAbsence(
            utilisateur_id=7, date_debut=_jour(-2), date_fin=_jour(-1))])
        lundi = _jour(-2)
        self.assertEqual(
            self._compte(lundi, _jour(-1), absences=absences), 0)
        self.assertEqual(
            self._compte(lundi, _jour(0), absences=absences), 1)
        # L'absence d'un autre n'excuse personne.
        self.assertEqual(
            self._compte(lundi, _jour(0), owner=8, absences=absences), 2)

    def test_une_fermeture_de_la_societe_retient_ses_jours(self):
        fermeture = cadence_absence.CouvertureAbsences([PeriodeAbsence(
            utilisateur_id=None, date_debut=_jour(-1), date_fin=_jour(-1))])
        self.assertEqual(
            self._compte(_jour(-2), _jour(0), absences=fermeture), 1)

    def test_un_ferie_ne_compte_pas(self):
        sans_lundi = OUVRES - {_jour(-2)}
        self.assertEqual(self._compte(_jour(-5), _jour(-1)), 2)
        self.assertEqual(
            self._compte(_jour(-5), _jour(-1), ouvres=sans_lundi), 1)


class HorlogeDuDelaiTests(SimpleTestCase):
    """Sans base : l'horloge du DÉLAI de premier contact (B9) — le temps
    d'horloge, jours non ouvrés de la société retirés EN ENTIER
    (``horaires.minutes_jours_ouvres_entre``)."""

    def _heures(self, a, b, ouvres=OUVRES):
        return horaires.minutes_jours_ouvres_entre(
            a, b, None, ouvres=ouvres) / 60

    def test_lundi_10h_mardi_10h_vingt_quatre_heures(self):
        lundi, mardi = _jour(-2), _jour(-1)
        self.assertEqual(lundi.weekday(), 0)
        self.assertEqual(self._heures(_a(lundi), _a(mardi)), 24)

    def test_vendredi_18h_lundi_18h_le_week_end_retire(self):
        vendredi, lundi = _jour(-5), _jour(-2)
        self.assertEqual(
            self._heures(_a(vendredi, 18), _a(lundi, 18)), 24)

    def test_vendredi_18h_dimanche_12h_six_heures(self):
        vendredi, dimanche = _jour(-5), _jour(-3)
        self.assertEqual(
            self._heures(_a(vendredi, 18), _a(dimanche, 12)), 6)

    def test_un_ferie_au_milieu_est_retire_en_entier(self):
        lundi, mardi, mercredi = _jour(-2), _jour(-1), _jour(0)
        self.assertEqual(self._heures(_a(lundi), _a(mercredi)), 48)
        self.assertEqual(
            self._heures(_a(lundi), _a(mercredi), ouvres=OUVRES - {mardi}),
            24)

    def test_rien_avant_le_depart(self):
        self.assertEqual(self._heures(_a(_jour(0)), _a(_jour(-1))), 0)
        self.assertEqual(
            horaires.minutes_jours_ouvres_entre(None, GEL, None), 0)


class _Base(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.n = n
        self.company = Company.objects.create(
            nom=f'Cockpit controle {n}', slug=f'cockpit-controle-{n}')
        self.profil, _ = CompanyProfile.objects.get_or_create(
            company=self.company)
        self.acteur = User.objects.create_user(
            username=f'ctl-{n}-commerciale', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self._k = itertools.count(1)
        # ACRM55 — une seule touche OUVERTE par barreau (lead, cadence, ordre,
        # devis) : chaque étape du fixture porte son propre `ordre`.
        self._ordre = itertools.count(2)

    # ── fabriques ──

    def _utilisateur(self, nom, **champs):
        return User.objects.create_user(
            username=f'ctl-{self.n}-{nom}', password='x',
            company=self.company, **champs)

    def _lead(self, *, owner=None, stage=stages.CONTACTED, cree_le=None,
              **champs):
        k = next(self._k)
        lead = Lead.objects.create(
            company=self.company, nom=f'Prospect {self.n}-{k}', stage=stage,
            owner=owner or self.acteur,
            telephone=f'+212662{self.n:03d}{k:03d}', **champs)
        if cree_le is not None:
            Lead.objects.filter(pk=lead.pk).update(date_creation=cree_le)
            lead.refresh_from_db()
        return lead

    def _etape(self, lead, jour, *, heure=10, statut=A_FAIRE, fait_le=None,
               outcome='', cadence='contact', canal='appel', cle='',
               libelle='Appel de suivi', cree_le=None, nb_reports=0):
        etape = RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence=cadence,
            ordre=next(self._ordre), canal=canal, cle=cle, libelle=libelle, due_at=_a(jour, heure),
            due_date=jour, statut=statut, traite_le=fait_le,
            traite_par=(self.acteur if statut in (FAIT, SAUTEE) else None),
            outcome=outcome, nb_reports=nb_reports)
        if cree_le is not None:
            RelanceEtape.objects.filter(pk=etape.pk).update(
                created_at=cree_le)
            etape.refresh_from_db()
        return etape

    def _fait(self, lead, jour, *, le=None, heure=11, **champs):
        """Une étape due ``jour``, close « fait » le jour ``le`` (défaut :
        le jour même — donc à temps)."""
        return self._etape(lead, jour, statut=FAIT,
                           fait_le=_a(le or jour, heure), **champs)

    def _devis(self, lead, jour, **champs):
        return self._etape(lead, jour, cadence='generique', cle=CLE_DEVIS,
                           libelle='Préparer et envoyer le devis', **champs)

    def _suivi(self, lead):
        """Une étape OUVERTE à venir : le dossier reste suivi (jamais « sans
        prochaine étape »), rien n'est dû ni en retard."""
        return self._etape(lead, _jour(5))

    def _controle(self, **kw):
        return cs.controle_suivi(self.company, self.acteur, **kw)


# ═══════════════════════════════════════════════════════════════════════════
# 1. La forme — le contrat, à tous les niveaux
# ═══════════════════════════════════════════════════════════════════════════

class BudgetTests(AssertQueryBudgetMixin, _Base):

    def _mesure_acvi95(self, api, url):
        """ACVI95 — une lecture sous plafond, sans la colonne `etude_params`."""
        with self.assertMaxQueries(40) as ctx:
            resp = api.get(url)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse([q['sql'] for q in ctx.captured_queries
                          if '"etude_params"' in q['sql']])
        return len(ctx.captured_queries)

    def _mise_au_froid(self):
        """L5S-056 — une ligne de ``exceptions.mises_au_froid``."""
        journaliser_mise_au_froid(
            self._lead(stage=stages.COLD), RAISON_FROID_REVEILS)

    def _froid_liste(self):
        return self.api.get(URL).data['exceptions']['mises_au_froid']['total']

    def test_budget_deux_tailles_sans_etude_params(self):
        def peupler(nombre):
            for _ in range(nombre):
                self._etape(self._lead(), _jour(0))
                self._mise_au_froid()

        peupler(5)
        self._mesure_acvi95(self.api, URL)  # échauffement
        n = self._mesure_acvi95(self.api, URL)
        peupler(10)
        self.assertEqual(self._mesure_acvi95(self.api, URL), n)
        self.assertEqual(self._froid_liste(), 15)

    def _etape_melee(self, rang, dernier):
        """L5S-004 — appel, message dernière étape, visite, message."""
        cadence, ordre, canal, cle = (
            ('contact', 2, 'appel', ''),
            ('contact', dernier, 'whatsapp', ''),
            ('visite', 1, 'visite', CLES_VISITE[1]),
            ('contact', 2, 'whatsapp', ''),
        )[rang % 4]
        RelanceEtape.objects.create(
            company=self.company, lead=self._lead(), cadence=cadence,
            ordre=ordre, canal=canal, cle=cle, libelle=f'Étape {rang}',
            due_at=_a(_jour(-2)), due_date=_jour(-2))

    def test_requetes_a_2_puis_40_etapes_melees(self):
        dernier = max(st.ordres_de_la_cadence(self.company.pk, 'contact'))
        comptes, posees = [], 0
        for total in (2, 40):
            while posees < total:
                self._etape_melee(posees, dernier)
                self._mise_au_froid()
                posees += 1
            self._mesure_acvi95(self.api, URL)  # échauffement
            comptes.append(self._mesure_acvi95(self.api, URL))
        self.assertEqual(comptes, [27, 27])
        self.assertEqual(self._froid_liste(), 40)


class FormeTests(_Base):

    def _cles(self, obtenu, attendu, chemin='controle'):
        if isinstance(attendu, dict):
            self.assertIsInstance(obtenu, dict, chemin)
            self.assertEqual(set(obtenu), set(attendu), chemin)
            for cle, valeur in attendu.items():
                self._cles(obtenu[cle], valeur, f'{chemin}.{cle}')
        elif isinstance(attendu, list):
            self.assertIsInstance(obtenu, list, chemin)
            if attendu:
                self.assertTrue(obtenu, f'{chemin} : le scénario doit '
                                        'peupler cette liste')
                for element in obtenu:
                    self._cles(element, attendu[0], f'{chemin}[]')
        elif attendu is not None and obtenu is not None:
            if isinstance(attendu, bool):
                self.assertIsInstance(obtenu, bool, chemin)
            elif isinstance(attendu, (int, float)):
                self.assertIsInstance(obtenu, (int, float), chemin)
                self.assertNotIsInstance(obtenu, bool, chemin)
            else:
                self.assertIsInstance(obtenu, str, chemin)

    def _scenario(self):
        lead = self._lead()
        self._fait(lead, _jour(-9), outcome='non_joint')
        self._etape(lead, _jour(-2))                          # en retard
        self._devis(lead, _jour(2), cree_le=_a(_jour(-4)))    # en attente
        self._etape(lead, _jour(1), nb_reports=2)             # reportée
        sorti = self._lead()
        self._fait(sorti, _jour(-8))                          # sans suite
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)))   # hors délai
        self._lead(parc_etat='standby', parc_raison='plus_tard_date',
                   parc_jusqu_au=_jour(-9))                   # Standby échu
        journaliser_mise_au_froid(                            # mise au Froid
            self._lead(stage=stages.COLD), RAISON_FROID_REVEILS)

    def test_la_forme_est_celle_du_contrat(self):
        self._scenario()
        self._cles(self._controle(), CONTRAT['exemple'])

    def test_la_forme_est_celle_de_l_exemple_alerte(self):
        """``exemple_alerte`` fixe AUSSI la ligne d'un dossier sans prochaine
        étape (``stage``, ``derniere_etape_le``, ``depuis_jours``)."""
        self._scenario()
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_ALERTE)
        self._cles(controle, CONTRAT['exemple_alerte'])

    def test_une_societe_vide_rend_exactement_l_exemple_vide(self):
        self.assertEqual(self._controle(), CONTRAT['exemple_vide'])

    def test_l_action_sert_la_forme_du_contrat(self):
        self._scenario()
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        self._cles(resp.data, CONTRAT['exemple'])

    def test_l_action_est_ouverte_a_tout_role(self):
        simple = self._utilisateur('simple', role_legacy='normal')
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(simple)}')
        self.assertEqual(api.get(URL).status_code, 200)


# ═══════════════════════════════════════════════════════════════════════════
# 2. Le verdict — chaque niveau, lu sur l'état actuel
# ═══════════════════════════════════════════════════════════════════════════

class VerdictNiveauTests(_Base):

    def test_ok_quand_tout_est_fait_a_temps(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-9))
        self._fait(lead, _jour(-8))
        self._fait(lead, _jour(-1))
        verdict = self._controle()['verdict']
        self.assertEqual(verdict['niveau'], cs.NIVEAU_OK)
        self.assertEqual((verdict['du'], verdict['a_temps']), (3, 3))
        self.assertEqual(verdict['a_temps_pct'], 100.0)

    def test_attention_une_etape_en_retard_d_un_jour(self):
        lead = self._lead()
        self._etape(lead, _jour(-1))
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_ATTENTION)
        [ligne] = controle['exceptions']['en_retard']['lignes']
        self.assertEqual(ligne['jours_de_retard'], 1)

    def test_alerte_un_retard_de_deux_jours(self):
        self._etape(self._lead(), _jour(-2))
        self.assertEqual(self._controle()['verdict']['niveau'],
                         cs.NIVEAU_ALERTE)

    def test_attention_une_tache_en_attente(self):
        lead = self._lead()
        self._devis(lead, _jour(2), cree_le=_a(_jour(-2)))
        self.assertEqual(self._controle()['verdict']['niveau'],
                         cs.NIVEAU_ATTENTION)

    def test_attention_une_etape_reportee_deux_fois(self):
        self._etape(self._lead(), _jour(3), nb_reports=2)
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_ATTENTION)
        self.assertEqual(
            (controle['exceptions']['reports']['total'],
             controle['exceptions']['reports']['plusieurs_fois']), (1, 1))

    def test_un_seul_report_est_liste_sans_lever_le_niveau(self):
        """Dès le PREMIER report l'étape est dans la liste (une étape en
        retard qu'on reporte ne disparaît pas) ; le niveau, lui, ne bouge
        qu'à ``reports_min`` reports (``plusieurs_fois``)."""
        lead = self._lead()
        self._fait(lead, _jour(-3))
        reportee = self._etape(lead, _jour(3), nb_reports=1)
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_OK)
        liste = controle['exceptions']['reports']
        self.assertEqual((liste['total'], liste['plusieurs_fois']), (1, 0))
        self.assertEqual(
            [(ligne['etape'], ligne['nb_reports']) for ligne in liste['lignes']],
            [(reportee.pk, 1)])

    def test_un_report_seul_sans_rien_de_du_n_est_pas_vide(self):
        """« vide » = rien de dû ET aucune liste d'exceptions non vide : une
        étape reportée (même une fois) suffit à ne pas dire « pas de données »."""
        self._etape(self._lead(), _jour(3), nb_reports=1)
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_OK)
        self.assertEqual(len(controle['jours']), 14)

    def test_alerte_un_dossier_sorti_du_suivi(self):
        self._fait(self._lead(), _jour(-3))
        self.assertEqual(self._controle()['verdict']['niveau'],
                         cs.NIVEAU_ALERTE)

    def test_alerte_un_premier_contact_hors_delai(self):
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)))
        self.assertEqual(self._controle()['verdict']['niveau'],
                         cs.NIVEAU_ALERTE)

    def test_vide_sans_rien_de_du_ni_d_exception(self):
        self._suivi(self._lead())
        controle = self._controle()
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_VIDE)
        self.assertIsNone(controle['verdict']['a_temps_pct'])
        self.assertEqual(controle['jours'], [])

    def test_le_niveau_ne_se_lit_pas_sur_le_seul_pourcentage(self):
        """100 % à l'heure sur la période, mais un dossier en retard MAINTENANT
        (dû avant la période) : l'état actuel l'emporte."""
        lead = self._lead()
        self._fait(lead, _jour(-2))
        self._etape(lead, _jour(-20))
        verdict = self._controle()['verdict']
        self.assertEqual(verdict['a_temps_pct'], 100.0)
        self.assertEqual(verdict['niveau'], cs.NIVEAU_ALERTE)


# ═══════════════════════════════════════════════════════════════════════════
# 3. Les compteurs du verdict et la période précédente
# ═══════════════════════════════════════════════════════════════════════════

class VerdictCompteursTests(_Base):

    def test_juge_au_jour_de_l_echeance_courante(self):
        lead = self._lead()
        self._fait(lead, _jour(-9))                       # à temps
        self._fait(lead, _jour(-8), le=_jour(-7))         # en retard
        self._etape(lead, _jour(-7), statut=SAUTEE,
                    fait_le=_a(_jour(-7)))                # sautée
        self._etape(lead, _jour(-1))                      # ouvert (passé)
        self._etape(lead, _jour(0), heure=15)             # du jour : en cours
        self._etape(lead, _jour(-6), statut=ANNULEE,
                    fait_le=_a(_jour(-6)))                # moteur : hors compte
        verdict = self._controle()['verdict']
        self.assertEqual(
            {cle: verdict[cle] for cle in ('du', 'a_temps', 'en_retard',
                                           'sautees', 'ouvert')},
            {'du': 4, 'a_temps': 1, 'en_retard': 1, 'sautees': 1,
             'ouvert': 1})
        self.assertEqual(verdict['a_temps_pct'], 25.0)

    def test_une_etape_du_jour_deja_faite_compte(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(0), heure=9)
        verdict = self._controle()['verdict']
        self.assertEqual((verdict['du'], verdict['a_temps']), (1, 1))

    def test_la_periode_precedente_se_mesure_pareil(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-15))                      # période d'avant
        self._fait(lead, _jour(-16), le=_jour(-14))       # période d'avant
        self._fait(lead, _jour(-2))                       # période courante
        verdict = self._controle()['verdict']
        self.assertEqual(verdict['precedent_a_temps_pct'], 50.0)
        self.assertEqual(verdict['a_temps_pct'], 100.0)

    def test_sans_periode_precedente_le_pourcentage_est_null(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-2))
        self.assertIsNone(
            self._controle()['verdict']['precedent_a_temps_pct'])

    def test_une_absence_declaree_excuse(self):
        """Une étape CLOSE échue un jour d'absence est excusée. Contrat v2
        (``notes.retard``) : une étape OUVERTE échue pendant l'absence n'est
        plus effacée — elle devient en retard au premier jour compté après le
        retour (échue vendredi 25 : lundi 28, mardi 29, mercredi 30 → 3)."""
        lead = self._lead()
        self._suivi(lead)
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.acteur,
            date_debut=_jour(-6), date_fin=_jour(-5))
        self._fait(lead, _jour(-6), le=_jour(-4))         # excusée
        ouverte = self._etape(lead, _jour(-5))            # échue absente
        controle = self._controle()
        self.assertEqual(controle['verdict']['a_temps'], 1)
        self.assertEqual(controle['verdict']['en_retard'], 0)
        self.assertEqual(controle['verdict']['ouvert'], 1)
        [ligne] = controle['exceptions']['en_retard']['lignes']
        self.assertEqual(ligne['etape'], ouverte.pk)
        self.assertEqual(ligne['jours_de_retard'], 3)

    def test_l_absence_d_un_autre_n_excuse_personne(self):
        collegue = self._utilisateur('collegue', role_legacy='responsable')
        lead = self._lead()
        self._suivi(lead)
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=collegue,
            date_debut=_jour(-6), date_fin=_jour(-5))
        self._fait(lead, _jour(-6), le=_jour(-4))
        self.assertEqual(self._controle()['verdict']['en_retard'], 1)


# ═══════════════════════════════════════════════════════════════════════════
# 4. La frise — une case par jour, chaque état
# ═══════════════════════════════════════════════════════════════════════════

class FriseTests(_Base):

    def setUp(self):
        super().setUp()
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-9))                        # 21/09 vert
        self._fait(lead, _jour(-9), heure=15)
        self._fait(lead, _jour(-8), le=_jour(-7))          # 22/09 orange
        self._etape(lead, _jour(-7), statut=SAUTEE,
                    fait_le=_a(_jour(-7)))                 # 23/09 orange
        self._etape(lead, _jour(-1))                       # 29/09 rouge
        self._etape(lead, _jour(0), heure=15)              # 30/09 en cours
        self._etape(lead, _jour(-6), statut=ANNULEE,
                    fait_le=_a(_jour(-6)))                 # 24/09 vide
        self.frise = {case['date']: case for case in self._controle()['jours']}

    def test_une_case_par_jour_du_plus_ancien_a_aujourdhui(self):
        dates = list(self.frise)
        self.assertEqual(len(dates), 14)
        self.assertEqual(dates[0], _jour(-13).isoformat())
        self.assertEqual(dates[-1], AUJOURDHUI.isoformat())
        self.assertEqual(
            [d for d, case in self.frise.items() if case['aujourdhui']],
            [AUJOURDHUI.isoformat()])

    def test_chaque_etat(self):
        attendus = {
            _jour(-9): cs.ETAT_VERT,
            _jour(-8): cs.ETAT_ORANGE,
            _jour(-7): cs.ETAT_ORANGE,
            _jour(-6): cs.ETAT_VIDE,
            _jour(-1): cs.ETAT_ROUGE,
            _jour(0): cs.ETAT_EN_COURS,
        }
        for jour, etat in attendus.items():
            with self.subTest(jour=jour):
                self.assertEqual(self.frise[jour.isoformat()]['etat'], etat)

    def test_la_case_du_jour_compte_ce_qui_reste_ouvert(self):
        case = self.frise[AUJOURDHUI.isoformat()]
        self.assertEqual((case['du'], case['ouvert']), (1, 1))

    def test_les_jours_non_ouvres_de_la_societe(self):
        samedi, dimanche = _jour(-11), _jour(-10)          # 19 et 20/09
        self.assertEqual(samedi.weekday(), 5)
        self.assertFalse(self.frise[samedi.isoformat()]['ouvre'])
        self.assertFalse(self.frise[dimanche.isoformat()]['ouvre'])
        self.assertEqual(self.frise[dimanche.isoformat()]['etat'],
                         cs.ETAT_VIDE)
        self.assertTrue(self.frise[_jour(-9).isoformat()]['ouvre'])

    def test_la_periode_suit_jours(self):
        for jours in (7, 30):
            with self.subTest(jours=jours):
                frise = self._controle(jours=jours)['jours']
                self.assertEqual(len(frise), jours)
                self.assertEqual(frise[0]['date'],
                                 _jour(-(jours - 1)).isoformat())


# ═══════════════════════════════════════════════════════════════════════════
# 5. Les exceptions de l'instant
# ═══════════════════════════════════════════════════════════════════════════

class ExceptionsTests(_Base):

    def test_en_retard_touches_et_taches_la_plus_ancienne_d_abord(self):
        lead = self._lead()
        touche = self._etape(lead, _jour(-2))
        tache = self._devis(lead, _jour(-5))
        lignes = self._controle()['exceptions']['en_retard']['lignes']
        self.assertEqual([ligne['etape'] for ligne in lignes],
                         [tache.pk, touche.pk])
        self.assertEqual(lignes[0]['type_etape'], st.TYPE_DEVIS)
        self.assertIs(lignes[0]['est_tache'], True)
        # Contrat v2 : jours OUVRÉS — échue vendredi 25, le week-end ne
        # compte pas (lundi 28, mardi 29, mercredi 30).
        self.assertEqual(lignes[0]['jours_de_retard'], 3)
        self.assertEqual(lignes[1]['jours_de_retard'], 2)
        self.assertEqual(lignes[0]['lead'], lead.pk)
        self.assertEqual(lignes[0]['owner_nom'], self.acteur.username)
        self.assertEqual(lignes[0]['due_date'], _jour(-5).isoformat())

    def test_dix_lignes_au_plus_et_le_vrai_total(self):
        lead = self._lead()
        for decalage in range(1, 13):
            self._etape(lead, _jour(-decalage))
        liste = self._controle()['exceptions']['en_retard']
        self.assertEqual(liste['total'], 12)
        self.assertEqual(len(liste['lignes']), cs.LIGNES_MAX)
        # La plus ancienne (vendredi 18/09) : 12 jours calendaires, 8 ouvrés.
        self.assertEqual(liste['lignes'][0]['due_date'],
                         _jour(-12).isoformat())
        self.assertEqual(liste['lignes'][0]['jours_de_retard'], 8)

    def test_une_tache_en_attente_depuis_deux_jours(self):
        lead = self._lead()
        vieille = self._devis(lead, _jour(3), cree_le=_a(_jour(-3), 9))
        self._devis(lead, _jour(3), cree_le=_a(_jour(-1), 9))   # trop jeune
        self._etape(lead, _jour(3), cree_le=_a(_jour(-6)))      # une touche
        liste = self._controle()['exceptions']['taches_en_attente']
        self.assertEqual(liste['total'], 1)
        [ligne] = liste['lignes']
        self.assertEqual(ligne['etape'], vieille.pk)
        self.assertEqual(ligne['ouverte_depuis_jours'], 3)
        self.assertIs(ligne['est_tache'], True)

    def test_un_report_ne_sort_pas_une_tache_de_en_attente(self):
        lead = self._lead()
        tache = self._devis(lead, _jour(1), cree_le=_a(_jour(-4)))
        cadence_plan.reporter_prochaine_touche(
            lead, self.acteur, _a(_jour(7), 11), etape=tache)
        tache.refresh_from_db()
        self.assertEqual(tache.nb_reports, 1)
        [ligne] = self._controle()['exceptions']['taches_en_attente'][
            'lignes']
        self.assertEqual(ligne['etape'], tache.pk)
        self.assertEqual(ligne['due_date'], tache.due_date.isoformat())
        # Posée samedi 26 : lundi, mardi, mercredi — 3 jours OUVRÉS.
        self.assertEqual(ligne['ouverte_depuis_jours'], 3)
        self.assertEqual(ligne['nb_reports'], 1)

    def test_les_reports_d_une_etape_ouverte(self):
        lead = self._lead()
        etape = self._etape(lead, _jour(1))
        origine = etape.due_initial_at
        for jours in (3, 6):
            cadence_plan.reporter_prochaine_touche(
                lead, self.acteur, _a(_jour(jours), 11), etape=etape)
        close = self._fait(lead, _jour(-2), nb_reports=3)
        liste = self._controle()['exceptions']['reports']
        self.assertEqual((liste['total'], liste['plusieurs_fois']), (1, 1))
        [ligne] = liste['lignes']
        self.assertEqual(ligne['etape'], etape.pk)
        self.assertNotEqual(ligne['etape'], close.pk)
        self.assertEqual(ligne['nb_reports'], 2)
        self.assertEqual(ligne['due_initial'],
                         origine.astimezone(CASA).date().isoformat())
        self.assertNotEqual(ligne['due_date'], ligne['due_initial'])

    def _standby(self, jour, **champs):
        return self._lead(parc_etat='standby', parc_raison='plus_tard_date',
                          parc_jusqu_au=jour, **champs)

    def test_le_standby_echu_est_liste_en_jours_ouvres(self):
        """CADV27. Gel : mercredi 30/09/2026. Dépassé de 4 jours ouvrés (jeudi 24/09 :
        ven, lun, mar, mer), de 1 (mardi 29/09), à date future. Mutant : compter en
        jours calendaires ⇒ ``depuis_jours_ouvres`` vaudrait 6."""
        echu = self._standby(datetime.date(2026, 9, 24))
        self._standby(datetime.date(2026, 9, 29))
        self._standby(_jour(10))
        controle = self._controle()
        liste = controle['exceptions']['standby_echus']
        self.assertEqual(liste['total'], 1)
        [ligne] = liste['lignes']
        self.assertEqual(ligne, {
            'lead': echu.pk, 'lead_nom': ligne['lead_nom'],
            'owner_nom': self.acteur.username, 'parc_jusqu_au': '2026-09-24',
            'depuis_jours_ouvres': 4})
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_ATTENTION)

    def test_un_appel_humain_depuis_la_date_retire_la_ligne(self):
        echu = self._standby(datetime.date(2026, 9, 24))
        systeme = LeadActivity.objects.create(
            company=self.company, lead=echu, user=None,
            kind=LeadActivity.Kind.APPEL, body='Système.')
        self.assertEqual(self._controle()['exceptions']['standby_echus']['total'], 1)
        systeme.delete()
        LeadActivity.objects.create(
            company=self.company, lead=echu, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel.')
        self.assertEqual(self._controle()['exceptions']['standby_echus']['total'], 0)

    def test_le_standby_echu_suit_le_commercial_lu(self):
        autre = self._utilisateur('autre-standby')
        self._standby(datetime.date(2026, 9, 24), owner=autre)
        self.assertEqual(self._controle(owner=self.acteur.pk)['exceptions']
                         ['standby_echus']['total'], 0)
        self.assertEqual(self._controle(owner=autre.pk)['exceptions']
                         ['standby_echus']['total'], 1)

    def test_sans_prochaine_etape(self):
        sorti = self._lead()
        self._fait(sorti, _jour(-3), heure=16)
        plus_ancien = self._lead()
        self._fait(plus_ancien, _jour(-8))
        jamais_place = self._lead()
        suivi = self._lead()
        self._fait(suivi, _jour(-3))
        self._suivi(suivi)
        for champs in ({'perdu': True, 'motif_perte': 'Prix'},
                       {'ne_plus_contacter': True},
                       {'stage': stages.SIGNED},
                       {'stage': stages.COLD, 'parc_raison': 'plus_tard_date'},
                       {'is_archived': True}):
            clos = self._lead(**champs)
            self._fait(clos, _jour(-3))
        liste = self._controle()['exceptions']['sans_prochaine_etape']
        self.assertEqual(liste['total'], 3)
        # Tri par `depuis_jours` décroissant : le plus ancien d'abord, la
        # fiche jamais placée (aucun âge) à la fin.
        self.assertEqual([ligne['lead'] for ligne in liste['lignes']],
                         [plus_ancien.pk, sorti.pk, jamais_place.pk])
        ligne = liste['lignes'][1]
        self.assertEqual(ligne['owner_nom'], self.acteur.username)
        self.assertEqual(ligne['stage'], stages.CONTACTED)
        self.assertEqual(ligne['derniere_etape_le'], _jour(-3).isoformat())
        self.assertEqual(ligne['depuis_jours'], 3)
        self.assertEqual(liste['lignes'][0]['depuis_jours'], 8)

    def test_un_lead_jamais_place_est_sans_prochaine_etape(self):
        sans_personne = self._lead(stage=stages.NEW)
        Lead.objects.filter(pk=sans_personne.pk).update(owner=None)
        a_moi = self._lead()
        liste = self._controle()['exceptions']['sans_prochaine_etape']
        self.assertEqual((liste['total'], liste['sans_responsable']), (2, 1))
        self.assertEqual(
            {ligne['lead']: (ligne['derniere_etape_le'], ligne['depuis_jours'])
             for ligne in liste['lignes']},
            {sans_personne.pk: (None, None), a_moi.pk: (None, None)})
        siennes = self._controle(owner=self.acteur.pk)['exceptions'][
            'sans_prochaine_etape']
        self.assertEqual(
            (siennes['total'], siennes['sans_responsable']), (1, 0))

    def _jeu_sans_suite(self):
        """Le jeu fixé de L5S-066 : ``(attendues, ecartees)``."""
        importe = {'source': Lead.Source.ODOO_IMPORT_TEST}
        orphelin = self._lead(**importe)
        Lead.objects.filter(pk=orphelin.pk).update(owner=None)
        pris = self._lead(**importe)
        self._fait(pris, _jour(-3), cle=CLE_LISTE_FROIDE)
        froid_note = self._lead(stage=stages.COLD)
        journaliser_mise_au_froid(froid_note, RAISON_FROID_DORMANT)
        en_retard = self._lead()
        self._etape(en_retard, _jour(-4))
        parquee = self._standby(_jour(10))
        ecartees = [orphelin, pris, froid_note, en_retard, parquee] + [
            self._lead(**champs) for champs in (
                {'perdu': True, 'motif_perte': 'Prix'},
                {'ne_plus_contacter': True}, {'stage': stages.SIGNED},
                {'stage': stages.COLD, 'parc_raison': 'plus_tard_date'},
                {'is_archived': True})]
        clos = self._lead()
        self._fait(clos, _jour(-3))
        attendues = [clos, self._lead(), self._lead(stage=stages.COLD),
                     self._lead(**importe)]     # suivi hors liste froide
        return attendues, ecartees

    def _sans_suite_en_sql(self):
        # Noms de tables écrits en clair (requête sans texte assemblé) ; la
        # ligne suivante rougit si un modèle change de table.
        self.assertEqual(
            (Lead._meta.db_table, RelanceEtape._meta.db_table,
             LeadActivity._meta.db_table),
            ('crm_lead', 'crm_relanceetape', 'crm_leadactivity'))
        with connection.cursor() as curseur:
            curseur.execute(
                """SELECT l.id FROM crm_lead l
                WHERE l.company_id = %(societe)s AND NOT l.is_archived
                  AND NOT l.perdu AND NOT l.ne_plus_contacter
                  AND l.stage <> %(signe)s
                  AND NOT (l.stage = %(froid)s AND (
                    COALESCE(l.parc_raison, '') <> '' OR EXISTS (
                      SELECT 1 FROM crm_leadactivity a WHERE a.lead_id = l.id
                        AND a.field = 'mise_au_froid'
                        AND COALESCE(a.new_value, '') <> '')))
                  AND NOT (COALESCE(l.parc_etat, '') = 'standby'
                    AND COALESCE(l.parc_raison, '') <> '')
                  AND NOT (l.source = %(odoo)s AND (
                    l.owner_id IS NULL OR EXISTS (
                      SELECT 1 FROM crm_relanceetape p WHERE p.lead_id = l.id
                        AND p.cle = 'liste_froide')))
                  AND NOT EXISTS (
                    SELECT 1 FROM crm_relanceetape e WHERE e.lead_id = l.id
                      AND e.statut = 'a_faire')""",
                {'societe': self.company.pk, 'signe': stages.SIGNED,
                 'froid': stages.COLD,
                 'odoo': Lead.Source.ODOO_IMPORT_TEST.value})
            return {ligne[0] for ligne in curseur.fetchall()}

    def test_la_liste_complete_des_fiches_sans_suite(self):
        attendues, ecartees = self._jeu_sans_suite()
        liste = self._controle()['exceptions']['sans_prochaine_etape']
        en_sql = self._sans_suite_en_sql()
        self.assertEqual(liste['total'], len(en_sql))
        servies = {ligne['lead'] for ligne in liste['lignes']}
        self.assertEqual(servies, en_sql)
        self.assertEqual(servies, {lead.pk for lead in attendues})
        self.assertFalse(servies & {lead.pk for lead in ecartees})

    def test_premier_contact_hors_delai(self):
        attend = self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)))
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-1), 18))  # dans le délai
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)),
                   first_contacted_at=_a(_jour(-6), 11))         # contacté
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)), perdu=True,
                   motif_perte='Prix')
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)),
                   source=Lead.Source.ODOO_IMPORT_TEST)
        liste = self._controle()['exceptions']['premier_contact_hors_delai']
        self.assertEqual(liste['total'], 1)
        [ligne] = liste['lignes']
        self.assertEqual(ligne['lead'], attend.pk)
        # B9 — heures d'HORLOGE, week-end retiré : jeudi 24 10 h → mercredi
        # 30 10 h = 14 + 24 (ven.) + 24 (lun.) + 24 (mar.) + 10 = 96 h.
        self.assertEqual(ligne['attend_depuis_heures'], 96.0)
        self.assertTrue(ligne['cree_le'].startswith(
            _jour(-6).isoformat()))

    def test_un_delai_desactive_ne_signale_personne(self):
        self.profil.lead_sla_hours = 0
        self.profil.save(update_fields=['lead_sla_hours'])
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)))
        controle = self._controle()
        self.assertEqual(
            controle['exceptions']['premier_contact_hors_delai'],
            {'total': 0, 'lignes': []})
        self.assertEqual(controle['seuils']['premier_contact_heures'], 0)
        self.assertEqual(controle['premier_contact']['delai_heures'], 0)


# ═══════════════════════════════════════════════════════════════════════════
# 5 bis. Contrat v2 — le retard en jours OUVRÉS, les reports montrés
# ═══════════════════════════════════════════════════════════════════════════

def _lu_le(jour, heure=10):
    """L'instant de lecture (``maintenant``) d'un autre jour que le gel."""
    return _a(jour, heure)


class RetardEnJoursOuvresTests(_Base):
    """``notes.retard`` : un jour compté est un jour OUVRÉ de la société que
    n'excuse aucune absence déclarée du responsable ; à 0, une étape ouverte
    n'est pas jugée et sa case est « en cours »."""

    def _case(self, controle, jour):
        [case] = [case for case in controle['jours']
                  if case['date'] == jour.isoformat()]
        return case

    def test_echeance_vendredi_lue_dimanche_lundi_mardi(self):
        vendredi, dimanche, lundi, mardi = (
            _jour(-5), _jour(-3), _jour(-2), _jour(-1))
        self.assertEqual((vendredi.weekday(), dimanche.weekday()), (4, 6))
        lead = self._lead()
        self._suivi(lead)
        etape = self._etape(lead, vendredi, cree_le=_a(_jour(-8)))

        dim = self._controle(maintenant=_lu_le(dimanche, 12))
        self.assertEqual(dim['exceptions']['en_retard']['total'], 0)
        self.assertEqual((dim['verdict']['du'], dim['verdict']['ouvert']),
                         (0, 0))                          # non jugée
        self.assertIsNone(dim['verdict']['a_temps_pct'])
        self.assertEqual(dim['verdict']['niveau'], cs.NIVEAU_OK)
        case = self._case(dim, vendredi)
        self.assertEqual((case['du'], case['ouvert'], case['etat']),
                         (1, 1, cs.ETAT_EN_COURS))
        self.assertEqual(dim['par_type'], [])

        lun = self._controle(maintenant=_lu_le(lundi))
        [ligne] = lun['exceptions']['en_retard']['lignes']
        self.assertEqual((ligne['etape'], ligne['jours_de_retard']),
                         (etape.pk, 1))
        self.assertEqual(ligne['due_date'], vendredi.isoformat())
        self.assertEqual(lun['verdict']['niveau'], cs.NIVEAU_ATTENTION)
        self.assertEqual((lun['verdict']['du'], lun['verdict']['ouvert']),
                         (1, 1))
        self.assertEqual(self._case(lun, vendredi)['etat'], cs.ETAT_ROUGE)

        mar = self._controle(maintenant=_lu_le(mardi))
        [ligne] = mar['exceptions']['en_retard']['lignes']
        self.assertEqual(ligne['jours_de_retard'], 2)
        self.assertEqual(mar['verdict']['niveau'], cs.NIVEAU_ALERTE)

    def test_une_absence_declaree_retient_les_jours_de_retard(self):
        lundi, mardi = _jour(-2), _jour(-1)
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.acteur,
            date_debut=lundi, date_fin=mardi)
        lead = self._lead()
        self._suivi(lead)
        self._etape(lead, lundi, cree_le=_a(_jour(-5)))

        mar = self._controle(maintenant=_lu_le(mardi))
        self.assertEqual(mar['exceptions']['en_retard']['total'], 0)
        self.assertEqual(mar['verdict']['du'], 0)
        self.assertEqual(self._case(mar, lundi)['etat'], cs.ETAT_EN_COURS)

        mer = self._controle()                            # mercredi 30
        [ligne] = mer['exceptions']['en_retard']['lignes']
        self.assertEqual(ligne['jours_de_retard'], 1)
        self.assertEqual(mer['verdict']['niveau'], cs.NIVEAU_ATTENTION)
        self.assertEqual(self._case(mer, lundi)['etat'], cs.ETAT_ROUGE)

    def test_un_ferie_du_calendrier_ne_compte_pas(self):
        vendredi, lundi, mardi = _jour(-5), _jour(-2), _jour(-1)
        Holiday.objects.create(company=self.company, date=lundi,
                               nom='Férié du contrôle',
                               recurrent_annuel=False)
        lead = self._lead()
        self._suivi(lead)
        self._etape(lead, vendredi, cree_le=_a(_jour(-8)))
        controle = self._controle(maintenant=_lu_le(mardi))
        [ligne] = controle['exceptions']['en_retard']['lignes']
        self.assertEqual(ligne['jours_de_retard'], 1)      # mardi seulement
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_ATTENTION)
        self.assertIs(self._case(controle, lundi)['ouvre'], False)
        self.assertIs(self._case(controle, mardi)['ouvre'], True)

    def test_jours_ouvres_entre_lit_le_calendrier_en_lot(self):
        vendredi, lundi, mardi = _jour(-5), _jour(-2), _jour(-1)
        self.assertEqual(jours_ouvres_entre(self.company, vendredi, mardi),
                         {vendredi, lundi, mardi})
        Holiday.objects.create(company=self.company, date=lundi,
                               nom='Férié du contrôle',
                               recurrent_annuel=False)
        self.assertEqual(jours_ouvres_entre(self.company, vendredi, mardi),
                         {vendredi, mardi})
        self.assertEqual(jours_ouvres_entre(self.company, mardi, lundi),
                         set())

    def test_une_tache_posee_vendredi_attend_depuis_mardi(self):
        vendredi, lundi, mardi = _jour(-5), _jour(-2), _jour(-1)
        lead = self._lead()
        tache = self._devis(lead, _jour(3), cree_le=_a(vendredi))
        lun = self._controle(maintenant=_lu_le(lundi))
        self.assertEqual(lun['exceptions']['taches_en_attente'],
                         {'total': 0, 'lignes': []})     # 1 jour ouvré
        mar = self._controle(maintenant=_lu_le(mardi))
        [ligne] = mar['exceptions']['taches_en_attente']['lignes']
        self.assertEqual((ligne['etape'], ligne['ouverte_depuis_jours']),
                         (tache.pk, 2))
        self.assertEqual(mar['verdict']['niveau'], cs.NIVEAU_ATTENTION)


class ReportsMontresTests(_Base):
    """``verdict.reportees`` et ``par_type[].reportees`` (parmi les étapes
    JUGÉES), et ``nb_reports`` sur toute ligne d'étape des exceptions."""

    def test_reportees_au_verdict_et_par_type(self):
        lead = self._lead()
        self._suivi(lead)
        # À temps et reportée ; en retard ; ouverte en retard et reportée ;
        # du jour, reportée mais NON jugée ; une tâche reportée, à temps.
        self._fait(lead, _jour(-9), nb_reports=1)
        self._fait(lead, _jour(-8), le=_jour(-7))
        self._etape(lead, _jour(-2), nb_reports=2)
        self._etape(lead, _jour(0), heure=15, nb_reports=1)
        self._devis(lead, _jour(-4), statut=FAIT, fait_le=_a(_jour(-4)),
                    nb_reports=1)
        controle = self._controle()
        verdict = controle['verdict']
        self.assertEqual(
            {cle: verdict[cle] for cle in ('du', 'a_temps', 'en_retard',
                                           'sautees', 'ouvert', 'reportees')},
            {'du': 4, 'a_temps': 2, 'en_retard': 1, 'sautees': 0,
             'ouvert': 1, 'reportees': 3})
        # Montrée à côté du pourcentage, jamais retranchée de lui.
        self.assertEqual(verdict['a_temps_pct'], 50.0)
        par_type = {ligne['type_etape']: ligne
                    for ligne in controle['par_type']}
        self.assertEqual(
            (par_type[st.TYPE_CONTACT_APPEL]['du'],
             par_type[st.TYPE_CONTACT_APPEL]['reportees']), (3, 2))
        self.assertEqual(
            (par_type[st.TYPE_DEVIS]['du'],
             par_type[st.TYPE_DEVIS]['reportees']), (1, 1))

    def test_nb_reports_sur_les_lignes_d_etape(self):
        lead = self._lead()
        repoussee = self._etape(lead, _jour(-2), nb_reports=3)
        jamais = self._etape(lead, _jour(-1))
        tache = self._devis(lead, _jour(2), cree_le=_a(_jour(-5)),
                            nb_reports=1)
        exceptions = self._controle()['exceptions']
        self.assertEqual(
            [(ligne['etape'], ligne['nb_reports'])
             for ligne in exceptions['en_retard']['lignes']],
            [(repoussee.pk, 3), (jamais.pk, 0)])
        [ligne] = exceptions['taches_en_attente']['lignes']
        self.assertEqual((ligne['etape'], ligne['nb_reports']), (tache.pk, 1))
        # Toutes les étapes reportées, l'origine la plus ancienne d'abord —
        # la tâche reportée UNE fois y est aussi (elle ne lève pas le niveau).
        self.assertEqual(
            [(ligne['etape'], ligne['nb_reports'])
             for ligne in exceptions['reports']['lignes']],
            [(repoussee.pk, 3), (tache.pk, 1)])
        self.assertEqual(exceptions['reports']['plusieurs_fois'], 1)


class VolumeTests(_Base):
    """Contrat v2 : jours ouvrés, fériés et absences sont lus EN LOT — le
    nombre de requêtes de ``controle_suivi`` ne grandit ni avec le nombre
    d'étapes, ni avec le nombre de dossiers."""

    def _dossier(self):
        """Un dossier qui peuple TOUT : période d'avant, à temps, en retard,
        ouverte en retard (reportée une fois), du jour, tâche en attente,
        reportée deux fois — et
        un dossier sorti du suivi, et un premier contact hors délai."""
        lead = self._lead()
        self._fait(lead, _jour(-16))
        self._fait(lead, _jour(-9), outcome='joint')
        self._fait(lead, _jour(-8), le=_jour(-7))
        self._etape(lead, _jour(-5), nb_reports=1)
        self._etape(lead, _jour(0), heure=15)
        self._devis(lead, _jour(3), cree_le=_a(_jour(-5)))
        self._etape(lead, _jour(4), nb_reports=2)
        sorti = self._lead()
        self._fait(sorti, _jour(-6))
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-6)))

    def _mesure(self):
        with CaptureQueriesContext(connection) as requetes:
            controle = self._controle()
        return len(requetes.captured_queries), controle

    def test_le_nombre_de_requetes_ne_grandit_pas_avec_le_volume(self):
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.acteur,
            date_debut=_jour(-12), date_fin=_jour(-11))
        Holiday.objects.create(company=self.company, date=_jour(-13),
                               nom='Férié du volume', recurrent_annuel=False)
        for _rang in range(2):
            self._dossier()
        self._controle()                    # caches de processus déjà chauds
        avec_deux, controle = self._mesure()
        self.assertEqual(controle['exceptions']['en_retard']['total'], 2)
        for _rang in range(10):
            self._dossier()
        avec_douze, controle = self._mesure()
        self.assertEqual(
            {nom: liste['total']
             for nom, liste in controle['exceptions'].items()},
            {'en_retard': 12, 'taches_en_attente': 12, 'reports': 24,
             # L5S-066 — les fiches « Nouveau » jamais placées en sont aussi.
             'sans_prochaine_etape': 24, 'standby_echus': 0,
             'premier_contact_hors_delai': 12, 'mises_au_froid': 0})
        self.assertEqual(controle['verdict']['du'], 12 * 4)
        # `par_commercial` est lu sur les mêmes données (aucune requête de
        # plus) et `en_retard_actuel` est le VRAI nombre, non plafonné à 10.
        [ligne] = controle['par_commercial']
        self.assertEqual(
            (ligne['id'], ligne['du'], ligne['en_retard_actuel'],
             ligne['aujourdhui']), (self.acteur.pk, 12 * 4, 12, 12))
        self.assertEqual(avec_douze, avec_deux)


class MisesAuFroidTests(_Base):
    """L5S-056 — la liste « mises au Froid » des sept derniers jours."""

    def _froid(self, il_y_a, **champs):
        lead = self._lead(stage=stages.COLD, **champs)
        note = journaliser_mise_au_froid(lead, RAISON_FROID_REVEILS)
        LeadActivity.objects.filter(pk=note.pk).update(
            created_at=_a(_jour(-il_y_a)))
        return lead

    def _liste(self, **kw):
        return self._controle(**kw)['exceptions']['mises_au_froid']

    def test_le_dernier_reveil_met_la_fiche_dans_la_liste(self):
        lead = self._lead()
        self._fait(lead, _jour(-1), cadence='reveil')
        self.assertTrue(cloturer_reveils_sans_reponse(lead, self.acteur))
        liste = self._liste()
        self.assertEqual(liste['total'], 1)
        [ligne] = liste['lignes']
        self.assertEqual(
            (ligne['lead'], ligne['date'], ligne['raison']),
            (lead.pk, _jour(0).isoformat(), RAISON_FROID_REVEILS))

    def test_sept_jours_et_pas_huit(self):
        dedans = self._froid(6)
        self._froid(7)
        self._froid(8)
        self.assertEqual(
            [ligne['lead'] for ligne in self._liste()['lignes']], [dedans.pk])

    def test_une_fiche_sortie_du_froid_quitte_la_liste(self):
        lead = self._froid(1)
        Lead.objects.filter(pk=lead.pk).update(stage=stages.CONTACTED)
        self.assertEqual(self._liste()['total'], 0)

    def test_une_autre_societe_ne_voit_rien(self):
        self._froid(1)
        autre = Company.objects.create(
            nom=f'Cockpit autre {self.n}', slug=f'cockpit-autre-{self.n}')
        voisin = User.objects.create_user(
            username=f'ctl-{self.n}-voisin', password='x',
            role_legacy='responsable', company=autre)
        controle = cs.controle_suivi(autre, voisin)
        self.assertEqual(controle['exceptions']['mises_au_froid']['total'], 0)


# ═══════════════════════════════════════════════════════════════════════════
# 6. Le détail par type, le premier contact, les résultats
# ═══════════════════════════════════════════════════════════════════════════

class ParTypeTests(_Base):

    def test_l_ordre_de_la_table_et_les_reponses(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-5), cadence='apres_devis')
        self._devis(lead, _jour(-4), statut=FAIT, fait_le=_a(_jour(-4)))
        self._fait(lead, _jour(-3), outcome='non_joint')
        self._fait(lead, _jour(-2), outcome='non_joint')
        self._fait(lead, _jour(-1), outcome='joint', le=_jour(0), heure=9)
        self._etape(lead, _jour(0), heure=16)            # en cours : absent
        lignes = self._controle()['par_type']
        self.assertEqual([ligne['type_etape'] for ligne in lignes],
                         [st.TYPE_CONTACT_APPEL, st.TYPE_DEVIS,
                          st.TYPE_SUIVI_APPEL])
        contact = lignes[0]
        self.assertIs(contact['est_tache'], False)
        self.assertEqual(
            (contact['du'], contact['a_temps'], contact['en_retard']),
            (3, 2, 1))
        self.assertEqual(contact['reponses'],
                         [{'cle': 'non_joint', 'n': 2},
                          {'cle': 'joint', 'n': 1}])
        devis = lignes[1]
        self.assertIs(devis['est_tache'], True)
        self.assertEqual(devis['reponses'], [{'cle': 'sans_issue', 'n': 1}])


class PremierContactTests(_Base):

    def test_la_mediane_jamais_la_moyenne(self):
        cree = _a(_jour(-1), 10)                          # mardi 29/09
        for minutes in (10, 20, 300):
            self._lead(cree_le=cree, first_contacted_at=cree
                       + datetime.timedelta(minutes=minutes))
        self._lead(cree_le=_a(_jour(-20)),                # hors période
                   first_contacted_at=_a(_jour(-20), 11))
        self._lead(cree_le=cree, source=Lead.Source.ODOO_IMPORT_TEST,
                   first_contacted_at=cree + datetime.timedelta(minutes=5))
        bloc = self._controle()['premier_contact']
        self.assertEqual(bloc['nouveaux'], 3)
        self.assertEqual(bloc['mediane_minutes'], 20)
        self.assertEqual(bloc['dans_le_delai'], 3)
        self.assertEqual(bloc['delai_heures'], 24)
        self.assertIsNone(bloc['plus_longue_attente_heures'])

    def test_hors_delai_et_plus_longue_attente(self):
        cree = _a(_jour(-6), 10)                          # jeudi 24/09
        self._lead(cree_le=cree, first_contacted_at=_a(_jour(-1), 10))
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-2), 10))
        bloc = self._controle()['premier_contact']
        self.assertEqual(bloc['nouveaux'], 2)
        self.assertEqual(bloc['dans_le_delai'], 0)
        # B9 — l'horloge du délai : lundi 28 10 h → mercredi 30 10 h = 48 h.
        self.assertEqual(bloc['plus_longue_attente_heures'], 48.0)


class DelaiDePremierContactTests(_Base):
    """B9 — ``premier_contact_hors_delai`` et ``dans_le_delai`` sur L'horloge
    du délai (heures d'horloge, jours non ouvrés retirés ; délai 24 h) ; la
    médiane de vitesse reste en minutes OUVRÉES."""

    def _hors_delai(self, **kw):
        return self._controle(**kw)['exceptions'][
            'premier_contact_hors_delai']

    def test_hors_delai_a_vingt_quatre_heures_pile_un_jour_ouvre(self):
        pile = self._lead(stage=stages.NEW, cree_le=_a(_jour(-1)))
        self._lead(stage=stages.NEW, cree_le=_a(_jour(-1), 10, 1))
        liste = self._hors_delai()                        # mercredi 10 h
        self.assertEqual([ligne['lead'] for ligne in liste['lignes']],
                         [pile.pk])
        self.assertEqual(liste['lignes'][0]['attend_depuis_heures'], 24.0)

    def test_le_lead_du_vendredi_soir_attend_jusqu_au_lundi_soir(self):
        vendredi, dimanche, lundi = _jour(-5), _jour(-3), _jour(-2)
        lead = self._lead(stage=stages.NEW, cree_le=_a(vendredi, 18))
        self.assertEqual(self._hors_delai(maintenant=_lu_le(dimanche, 12)),
                         {'total': 0, 'lignes': []})     # 6 h
        self.assertEqual(
            self._hors_delai(maintenant=_a(lundi, 17, 59))['total'], 0)
        [ligne] = self._hors_delai(maintenant=_lu_le(lundi, 18))['lignes']
        self.assertEqual((ligne['lead'], ligne['attend_depuis_heures']),
                         (lead.pk, 24.0))

    def test_un_ferie_est_retire_du_delai(self):
        lundi, mardi = _jour(-2), _jour(-1)
        Holiday.objects.create(company=self.company, date=mardi,
                               nom='Férié du délai', recurrent_annuel=False)
        self._lead(stage=stages.NEW, cree_le=_a(lundi))
        [ligne] = self._hors_delai()['lignes']
        self.assertEqual(ligne['attend_depuis_heures'], 24.0)

    def test_une_absence_personnelle_ne_retire_rien(self):
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.acteur,
            date_debut=_jour(-1), date_fin=_jour(0))
        lead = self._lead(stage=stages.NEW, cree_le=_a(_jour(-1)))
        [ligne] = self._hors_delai()['lignes']
        self.assertEqual((ligne['lead'], ligne['attend_depuis_heures']),
                         (lead.pk, 24.0))

    def test_dans_le_delai_sur_la_meme_horloge(self):
        vendredi_soir, lundi = _a(_jour(-5), 18), _jour(-2)
        self._lead(cree_le=vendredi_soir,
                   first_contacted_at=_a(lundi, 17))      # 23 h : à temps
        self._lead(cree_le=vendredi_soir,
                   first_contacted_at=_a(lundi, 19))      # 25 h : hors délai
        bloc = self._controle()['premier_contact']
        self.assertEqual((bloc['nouveaux'], bloc['dans_le_delai']), (2, 1))

    def test_la_mediane_de_vitesse_reste_en_minutes_ouvrees(self):
        cree, contacte = _a(_jour(-5), 18), _a(_jour(-2), 17)
        self._lead(cree_le=cree, first_contacted_at=contacte)
        bloc = self._controle()['premier_contact']
        ouvrees = horaires.minutes_ouvrees_entre(cree, contacte, self.company)
        self.assertEqual(bloc['mediane_minutes'], ouvrees)
        self.assertNotEqual(ouvrees, 23 * 60)             # pas l'horloge B9


class ResultatsTests(_Base):

    def _client_devis(self, lead, **champs):
        k = next(self._k)
        client = Client.objects.create(
            company=self.company, nom=f'Client {self.n}-{k}',
            email=f'ctl-{self.n}-{k}@example.com')
        return Devis.objects.create(
            company=self.company, reference=f'DEV-CTL-{self.n:03d}{k:03d}',
            client=client, lead=lead, taux_tva=Decimal('20.00'), **champs)

    def test_trois_resultats_sur_la_periode_et_la_portee(self):
        lead = self._lead()
        self._suivi(lead)
        VisiteTerrain.objects.create(
            company=self.company, lead=lead, date_prevue=_jour(4))
        VisiteTerrain.objects.create(                     # rendez-vous annulé
            company=self.company, lead=lead, date_prevue=None)
        self._client_devis(lead, statut=Devis.Statut.ENVOYE,
                           date_envoi=_a(_jour(-3)))
        self._client_devis(lead, statut=Devis.Statut.ACCEPTE,
                           date_envoi=_a(_jour(-4)),
                           date_acceptation=_jour(-1))
        self._client_devis(lead, statut=Devis.Statut.ENVOYE,
                           date_envoi=_a(_jour(-40)))     # hors période
        self.assertEqual(self._controle()['resultats'], {
            'visites_planifiees': 1, 'devis_envoyes': 2,
            'devis_acceptes': 1})

    def test_cohorte_hebdo_une_ligne_par_semaine(self):
        """CADV65 — trois leads du même lundi (21/09) : L1 contacté à +1 h,
        joint à J2, devis envoyé à J10, accepté ; L2 contacté à +3 h, joint à
        J20 (hors 14 j) ; L3 jamais contacté. Société vide : ``[]``."""
        self.assertEqual(self._controle()['cohorte_hebdo'], [])
        lundi = _a(datetime.date(2026, 9, 21), 9)
        l1, l2, l3 = (self._lead(cree_le=lundi) for _ in range(3))
        for lead, jours in ((l1, 2), (l2, 20)):
            activite = LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.acteur,
                kind=LeadActivity.Kind.APPEL, outcome='joint')
            LeadActivity.objects.filter(pk=activite.pk).update(
                created_at=lundi + datetime.timedelta(days=jours))
        # Après les activités : une activité « joint » pose elle-même le 1er contact.
        Lead.objects.filter(pk=l1.pk).update(
            first_contacted_at=lundi + datetime.timedelta(hours=1))
        Lead.objects.filter(pk=l2.pk).update(
            first_contacted_at=lundi + datetime.timedelta(hours=3))
        self._client_devis(
            l1, statut=Devis.Statut.ACCEPTE,
            date_envoi=lundi + datetime.timedelta(days=10),
            date_acceptation=_jour(-5))
        self.assertEqual(self._controle()['cohorte_hebdo'], [{
            'semaine': '2026-09-21', 'crees': 3,
            'premier_contact_median_h': 2.0, 'joints_14j': 1,
            'devis_21j': 1, 'acceptes': 1}])


# ═══════════════════════════════════════════════════════════════════════════
# 7. La portée, ``owner`` et les deux refus
# ═══════════════════════════════════════════════════════════════════════════

class PorteeEtOwnerTests(_Base):

    def setUp(self):
        super().setUp()
        self.collegue = self._utilisateur('ab-collegue',
                                          role_legacy='responsable')
        mien = self._lead()
        self._suivi(mien)
        self._fait(mien, _jour(-3))
        sien = self._lead(owner=self.collegue)
        self._suivi(sien)
        self._fait(sien, _jour(-2), le=_jour(0), heure=9)
        self._etape(sien, _jour(-4))

    def test_sans_owner_toute_la_portee(self):
        controle = self._controle()
        self.assertEqual(controle['verdict']['du'], 3)
        self.assertEqual(controle['exceptions']['en_retard']['total'], 1)
        self.assertEqual(
            [ligne['nom'] for ligne in controle['commerciaux']],
            sorted([self.acteur.username, self.collegue.username]))

    def test_owner_restreint_tout_sauf_la_liste_des_commerciaux(self):
        controle = self._controle(owner=self.acteur.pk)
        self.assertEqual(controle['owner'], self.acteur.pk)
        self.assertEqual(controle['verdict']['du'], 1)
        self.assertEqual(controle['verdict']['niveau'], cs.NIVEAU_OK)
        self.assertEqual(controle['exceptions']['en_retard']['total'], 0)
        self.assertEqual(len(controle['commerciaux']), 2)
        chez_lui = self._controle(owner=self.collegue.pk)
        self.assertEqual(chez_lui['verdict']['du'], 2)
        self.assertEqual(chez_lui['exceptions']['en_retard']['total'], 1)

    def test_par_commercial_une_ligne_par_commercial(self):
        """Une ligne par entrée de ``commerciaux`` (mêmes ids, mêmes noms),
        la mesure du verdict par responsable ; ``en_retard_actuel`` somme à
        ``exceptions.en_retard.total`` ; ``aujourdhui`` compte les étapes du
        jour de tout statut, annulations du moteur exclues."""
        mien = Lead.objects.get(company=self.company, owner=self.acteur)
        sien = Lead.objects.get(company=self.company, owner=self.collegue)
        self._fait(mien, _jour(0), heure=9)                # du jour, faite
        self._etape(sien, _jour(0), heure=15)              # du jour, ouverte
        self._etape(sien, _jour(0), statut=ANNULEE,
                    fait_le=_a(_jour(0)))      # moteur : hors compte
        controle = self._controle()
        lignes = controle['par_commercial']
        self.assertEqual(len(lignes), len(controle['commerciaux']))
        self.assertEqual({ligne['id'] for ligne in lignes},
                         {ligne['id'] for ligne in controle['commerciaux']})
        self.assertEqual(
            {ligne['id']: ligne['nom'] for ligne in lignes},
            {ligne['id']: ligne['nom'] for ligne in controle['commerciaux']})
        # En retard maintenant d'abord : le collègue (1) avant l'acteur (0).
        self.assertEqual([ligne['id'] for ligne in lignes],
                         [self.collegue.pk, self.acteur.pk])
        collegue, acteur = lignes
        self.assertEqual(
            {cle: collegue[cle] for cle in (
                'du', 'a_temps', 'en_retard', 'sautees', 'ouvert',
                'reportees', 'a_temps_pct', 'en_retard_actuel',
                'aujourdhui')},
            {'du': 2, 'a_temps': 0, 'en_retard': 1, 'sautees': 0,
             'ouvert': 1, 'reportees': 0, 'a_temps_pct': 0.0,
             'en_retard_actuel': 1, 'aujourdhui': 1})
        self.assertEqual(
            {cle: acteur[cle] for cle in (
                'du', 'a_temps', 'en_retard', 'sautees', 'ouvert',
                'reportees', 'a_temps_pct', 'en_retard_actuel',
                'aujourdhui')},
            {'du': 2, 'a_temps': 2, 'en_retard': 0, 'sautees': 0,
             'ouvert': 0, 'reportees': 0, 'a_temps_pct': 100.0,
             'en_retard_actuel': 0, 'aujourdhui': 1})
        for ligne in lignes:
            with self.subTest(commercial=ligne['id']):
                self.assertEqual(
                    ligne['du'], ligne['a_temps'] + ligne['en_retard']
                    + ligne['sautees'] + ligne['ouvert'])
        self.assertEqual(sum(ligne['en_retard_actuel'] for ligne in lignes),
                         controle['exceptions']['en_retard']['total'])
        self.assertEqual(sum(ligne['du'] for ligne in lignes),
                         controle['verdict']['du'])

    def test_par_commercial_est_servi_pour_tous_meme_avec_owner(self):
        """``owner`` filtre le verdict, la frise et les exceptions — pas le
        tableau par commercial, qui reste celui de TOUS les responsables."""
        tous = self._controle()['par_commercial']
        self.assertEqual({ligne['id'] for ligne in tous},
                         {self.acteur.pk, self.collegue.pk})
        for owner in (self.acteur, self.collegue):
            with self.subTest(owner=owner.username):
                controle = self._controle(owner=owner.pk)
                self.assertEqual(controle['par_commercial'], tous)
                self.assertEqual(
                    {ligne['id'] for ligne in controle['par_commercial']},
                    {ligne['id'] for ligne in controle['commerciaux']})
        controle = self._controle(owner=self.acteur.pk)
        self.assertEqual(controle['verdict']['du'], 1)
        self.assertEqual(controle['exceptions']['en_retard']['total'], 0)
        [collegue] = [ligne for ligne in controle['par_commercial']
                      if ligne['id'] == self.collegue.pk]
        self.assertEqual((collegue['du'], collegue['en_retard_actuel']),
                         (2, 1))

    def test_un_role_restreint_ne_voit_que_sa_portee(self):
        role = Role.objects.create(
            company=self.company, nom=f'Commercial ctl {self.n}',
            permissions=['crm_voir', 'records_scope_equipe'],
            est_systeme=False)
        restreint = self._utilisateur('restreint', role=role,
                                      role_legacy='responsable')
        lead = self._lead(owner=restreint)
        self._suivi(lead)
        self._fait(lead, _jour(-1))
        controle = cs.controle_suivi(self.company, restreint)
        self.assertEqual(controle['verdict']['du'], 1)
        self.assertEqual(controle['exceptions']['en_retard']['total'], 0)
        self.assertEqual([ligne['id'] for ligne in controle['commerciaux']],
                         [restreint.pk])
        _j, _o, erreurs = cs.parametres_controle(
            self.company, restreint, None, str(self.collegue.pk))
        self.assertEqual(erreurs, {'owner': cs.MESSAGE_OWNER})
        self.assertEqual(
            cs.parametres_controle(self.company, restreint, None,
                                   str(restreint.pk)),
            (14, restreint.pk, {}))

    def test_une_autre_societe_ne_se_lit_jamais(self):
        autre = Company.objects.create(
            nom=f'Cockpit controle autre {self.n}',
            slug=f'cockpit-controle-autre-{self.n}')
        autre_resp = User.objects.create_user(
            username=f'ctl-{self.n}-autre', password='x',
            role_legacy='responsable', company=autre)
        autre_lead = Lead.objects.create(
            company=autre, nom='Ailleurs', stage=stages.CONTACTED,
            owner=autre_resp, telephone=f'+212663{self.n:06d}')
        RelanceEtape.objects.create(
            company=autre, lead=autre_lead, cadence='contact', ordre=2,
            canal='appel', due_at=_a(_jour(-3)), due_date=_jour(-3))
        controle = self._controle()
        self.assertEqual(controle['verdict']['du'], 3)
        self.assertEqual(controle['exceptions']['en_retard']['total'], 1)
        self.assertNotIn(autre_resp.pk,
                         [ligne['id'] for ligne in controle['commerciaux']])
        _j, _o, erreurs = cs.parametres_controle(
            self.company, self.acteur, None, str(autre_resp.pk))
        self.assertEqual(erreurs, {'owner': cs.MESSAGE_OWNER})


class RefusTests(_Base):

    def test_jours_hors_periode_400(self):
        resp = self.api.get(URL, {'jours': '15'})
        self.assertEqual(resp.status_code, 400, resp.data)
        # L'enveloppe machine `error` (YAPIC3, `core.exceptions`) s'ajoute à
        # toute erreur levée : `erreurs` est la clé du contrat.
        self.assertEqual(resp.data['erreurs'], {'jours': cs.MESSAGE_JOURS})

    def test_owner_inconnu_404_et_non_numerique_400(self):
        # ERR-ENF11-FUZZ-CRM — un identifiant ENTIER (conforme au schéma) qui
        # n'est pas un responsable de la portée : 404, même corps nommé ; un
        # texte non numérique reste un 400.
        resp = self.api.get(URL, {'owner': '999999'})
        self.assertEqual(resp.status_code, 404, resp.data)
        self.assertEqual(resp.data['erreurs'], {'owner': cs.MESSAGE_OWNER})
        resp = self.api.get(URL, {'owner': 'abc'})
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(resp.data['erreurs'], {'owner': cs.MESSAGE_OWNER})

    def test_owner_et_jours_valides(self):
        resp = self.api.get(URL, {'jours': '7', 'owner': self.acteur.pk})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['periode_jours'], 7)
        self.assertEqual(resp.data['owner'], self.acteur.pk)


class SchemaDuControleTests(_Base):
    """Le schéma servi dit exactement ce que la route accepte (api-fuzz)."""

    def _parametres(self):
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm import urls as crm_urls

        schema = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)
        operation = schema['paths'][URL]['get']
        return {p['name']: p['schema'] for p in operation['parameters']}

    def _statut(self, **requete):
        return self.api.get(URL, requete).status_code

    def test_les_bornes_de_page_publiees_sont_celles_de_la_route(self):
        entier = self._parametres()['page']['anyOf'][0]
        self.assertEqual(entier['type'], 'integer')
        mini, maxi = entier['minimum'], entier['maximum']
        for page, statut in ((mini - 1, 400), (mini, 200), (maxi, 200),
                             (maxi + 1, 400), ('', 200)):
            resp = self.api.get(URL, {'liste': 'en_retard', 'page': page})
            self.assertEqual(resp.status_code, statut, page)
            if statut == 400:
                self.assertIn('page', resp.data['erreurs'], page)

    def test_les_periodes_publiees_sont_celles_que_la_route_sert(self):
        publies = self._parametres()['jours']['enum']
        self.assertEqual(sorted(publies), sorted(cs.JOURS_AUTORISES))
        servies = [n for n in range(-1, max(publies) + 5)
                   if self._statut(jours=n) == 200]
        self.assertEqual(servies, sorted(publies))

    def test_le_responsable_publie_commence_ou_la_route_accepte(self):
        mini = self._parametres()['owner']['minimum']
        self.assertEqual(self._statut(owner=mini - 1), 404)
        self.assertEqual(self._statut(owner=mini - 2), 400)
        self.assertEqual(self._statut(owner=self.acteur.pk), 200)
        self.assertGreaterEqual(self.acteur.pk, mini)
        # La borne haute : tout entier publié est 200 ou 404, jamais un 400.
        maxi = self._parametres()['owner'].get('maximum', 10 ** 19)
        self.assertEqual(self._statut(owner=maxi), 404)
        self.assertEqual(self._statut(owner=maxi + 1), 400)

    def test_les_listes_publiees_sont_celles_que_la_route_ouvre(self):
        """Les candidates viennent des NOMBRES servis, pas du schéma seul."""
        publies = self._parametres()['liste']['enum']
        controle = self.api.get(URL).data
        nombres = (set(controle['exceptions'])
                   | set(controle['verdict']['comptes']))
        candidates = nombres | set(publies) | {'inventee', ''}
        ouvertes = {cle for cle in candidates
                    if self._statut(liste=cle) == 200}
        self.assertEqual(ouvertes, set(publies))
        self.assertEqual(nombres - ouvertes, {'total'})

    def test_les_segments_publies_sont_ceux_que_la_route_accepte(self):
        publies = self._parametres()['segment']['enum']
        self.assertEqual(sorted(publies), sorted(cs.SEGMENTS_ADMIS))
        candidates = (set(publies) | set(Lead.TypeInstallation.values)
                      | {'inventee', publies[0].upper()})
        acceptes = set()
        for segment in candidates:
            resp = self.api.get(URL, {'segment': segment})
            if resp.status_code == 200:
                self.assertEqual(resp.data['segment'], segment)
                acceptes.add(segment)
            else:
                self.assertIn('segment', resp.data['erreurs'], segment)
        self.assertEqual(acceptes, set(publies))


class _JeuDesListes(_Base):
    """Le jeu qui peuple chaque liste de ``?liste=`` et sa lecture entière."""

    def _dossiers(self, proprietaire):
        """Au moins une ligne dans chacune des listes, chez ``proprietaire``."""
        lead = self._lead(owner=proprietaire)
        self._fait(lead, _jour(-9))
        self._fait(lead, _jour(-5), outcome='non_joint')
        self._etape(lead, _jour(-2))
        self._etape(lead, _jour(-1), nb_reports=2)
        self._devis(lead, _jour(2), cree_le=_a(_jour(-4)))
        for statut in (RelanceEtape.Statut.SAUTEE,
                       RelanceEtape.Statut.ANNULEE):
            RelanceEtape.objects.filter(pk=self._etape(
                lead, _jour(-3), statut=statut).pk).update(
                    traite_le=_a(_jour(-3)))
        self._lead(owner=proprietaire, stage=stages.NEW, cree_le=_a(_jour(-6)))
        self._lead(owner=proprietaire, parc_etat='standby',
                   parc_raison='plus_tard_date', parc_jusqu_au=_jour(-9))
        journaliser_mise_au_froid(
            self._lead(owner=proprietaire, stage=stages.COLD),
            RAISON_FROID_REVEILS)

    def _jeu(self):
        autre = self._utilisateur('collegue')
        for proprietaire in (self.acteur, autre):
            self._dossiers(proprietaire)
        lead = self._lead()
        for _ in range(cl.PAR_PAGE + 5):
            self._fait(lead, _jour(-4))
        return autre

    def _nombres(self, controle):
        return {**{nom: controle['exceptions'][nom]['total']
                   for nom in cl.EXCEPTIONS},
                **{nom: controle['verdict']['comptes'][nom]
                   for nom in cl.SORTS}}

    def _toutes_les_lignes(self, filtre, cle, api=None):
        lignes, page = [], 1
        while True:
            resp = (api or self.api).get(
                URL, {**filtre, 'liste': cle, 'page': page})
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertLessEqual(len(resp.data['liste']['lignes']), cl.PAR_PAGE)
            bloc = resp.data['liste']
            lignes += bloc['lignes']
            if len(lignes) >= bloc['total'] or not bloc['lignes']:
                return bloc['total'], lignes
            page += 1

    def _api_de(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api


class ListeDerriereLeNombreTests(_JeuDesListes):
    """L5S-068 — ``?liste=<clé>`` rend les lignes d'un nombre, 50 à la fois."""

    def test_chaque_liste_a_autant_de_lignes_que_son_nombre(self):
        autre = self._jeu()
        for filtre in ({}, {'owner': autre.pk}, {'jours': 7}):
            nombres = self._nombres(self.api.get(URL, filtre).data)
            self.assertEqual(set(nombres), set(cl.LISTES))
            for cle, attendu in nombres.items():
                with self.subTest(cle=cle, filtre=filtre):
                    self.assertGreater(attendu, 0)
                    total, lignes = self._toutes_les_lignes(filtre, cle)
                    self.assertEqual((total, len(lignes)), (attendu, attendu))

    def test_la_forme_servie_est_celle_du_contrat(self):
        self._jeu()
        bloc = self.api.get(URL, {'liste': 'faites'}).data['liste']
        attendu = CONTRAT['exemple_liste']
        self.assertEqual(set(bloc), set(attendu))
        self.assertEqual(set(bloc['lignes'][0]), set(attendu['lignes'][0]))
        self.assertEqual(len(bloc['lignes']), cl.PAR_PAGE)

    def test_page_enorme_vide_et_page_invalide_400(self):
        """Au-delà de la dernière page : 200 sans ligne, pour les deux sortes
        de liste, comme juste après la fin ; une page illisible reste un 400."""
        lead = self._lead()
        self._fait(lead, _jour(-4))
        self._etape(lead, _jour(-2))
        for cle in ('faites', 'en_retard'):
            for page in (2, 999999999999999999):
                with self.subTest(cle=cle, page=page):
                    resp = self.api.get(URL, {'liste': cle, 'page': page})
                    self.assertEqual(resp.status_code, 200, resp.data)
                    self.assertEqual(resp.data['liste']['lignes'], [])
                    self.assertEqual(resp.data['liste']['total'], 1)
            for page in ('0', '-1', 'abc', '9' * 19):
                with self.subTest(cle=cle, page=page):
                    resp = self.api.get(URL, {'liste': cle, 'page': page})
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertEqual(
                        resp.data['erreurs'], {'page': cl.MESSAGE_PAGE})

    def test_cle_ou_page_inconnue_400_qui_la_nomme(self):
        resp = self.api.get(URL, {'liste': 'inventee'})
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(resp.data['erreurs'], {'liste': cl.MESSAGE_LISTE})
        resp = self.api.get(URL, {'liste': 'faites', 'page': '0'})
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(resp.data['erreurs'], {'page': cl.MESSAGE_PAGE})

    def test_hors_role_recoit_le_meme_400_de_liste_et_de_page(self):
        """L5S-277 — une clé ou une page hors contrat est refusée du même
        corps quel que soit le rôle ; les autres paramètres restent non lus
        hors rôle (aucun responsable devinable)."""
        api = self._api_de(self._utilisateur('dehors', role_legacy='normal'))
        temoin = api.get(URL, {'liste': 'faites', 'owner': '999999'})
        self.assertEqual(temoin.status_code, 200, temoin.data)
        self.assertEqual(temoin.data['raison'], 'hors_role')
        for requete, erreurs in (
                ({'liste': 'inventee'}, {'liste': cl.MESSAGE_LISTE}),
                ({'liste': ''}, {'liste': cl.MESSAGE_LISTE}),
                ({'liste': 'faites', 'page': '0'}, {'page': cl.MESSAGE_PAGE}),
                ({'liste': 'inventee', 'page': '0'},
                 {'liste': cl.MESSAGE_LISTE, 'page': cl.MESSAGE_PAGE})):
            for role, client in (('dedans', self.api), ('hors_role', api)):
                with self.subTest(requete=requete, role=role):
                    resp = client.get(URL, requete)
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertEqual(resp.data['erreurs'], erreurs)


class IsolationDesListesTests(_JeuDesListes):
    """L5S-278 — deux sociétés, deux portées : aucune liste, à aucune page, ne
    montre une fiche de l'autre société ni hors de la portée du lecteur."""

    def _restreint(self, nom):
        role = Role.objects.create(
            company=self.company, nom=f'Soi {nom} {self.n}',
            permissions=['crm_voir', 'records_scope_soi'], est_systeme=False)
        return self._utilisateur(nom, role=role, role_legacy='responsable')

    def _peupler(self, proprietaire):
        """Toutes les listes, plus une deuxième page de ``faites`` ; rend les
        fiches de ``proprietaire``."""
        self._dossiers(proprietaire)
        lead = self._lead(owner=proprietaire)
        for _ in range(cl.PAR_PAGE + 5):
            self._fait(lead, _jour(-4))
        return set(Lead.objects.filter(owner=proprietaire)
                   .values_list('pk', flat=True))

    def _autre_societe(self):
        """Le même jeu dans une seconde société : ``(responsable, fiches)``."""
        company, acteur = self.company, self.acteur
        self.company = Company.objects.create(
            nom=f'Cockpit controle voisine {self.n}',
            slug=f'cockpit-controle-voisine-{self.n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = etranger = self._utilisateur(
            'voisine', role_legacy='responsable')
        fiches = self._peupler(etranger)
        self.company, self.acteur = company, acteur
        return etranger, fiches

    def test_aucune_liste_ne_sort_de_la_societe_ni_de_la_portee(self):
        moi, collegue = self._restreint('soi'), self._restreint('pair')
        miennes, siennes = self._peupler(moi), self._peupler(collegue)
        etranger, etrangeres = self._autre_societe()
        lecteurs = (
            ('soi', moi, miennes, 'mes_dossiers'),
            ('collegue', collegue, siennes, 'mes_dossiers'),
            ('voisine', etranger, etrangeres, 'toute_la_societe'),
            ('societe', self.acteur, miennes | siennes, 'toute_la_societe'))
        for nom, user, permises, portee in lecteurs:
            api = self._api_de(user)
            controle = api.get(URL).data
            self.assertEqual(controle['portee'], portee, nom)
            nombres = self._nombres(controle)
            for cle in cl.LISTES:
                with self.subTest(lecteur=nom, liste=cle):
                    total, lignes = self._toutes_les_lignes({}, cle, api)
                    vues = {ligne['lead'] for ligne in lignes}
                    self.assertTrue(vues)
                    self.assertEqual(vues - permises, set())
                    self.assertEqual((total, len(lignes)),
                                     (nombres[cle], nombres[cle]))
        for cle in cl.LISTES:
            with self.subTest(owner_hors_portee=cle):
                resp = self._api_de(moi).get(
                    URL, {'liste': cle, 'owner': collegue.pk})
                self.assertEqual(resp.status_code, 404, resp.data)


class BudgetDesListesTests(_JeuDesListes):
    """L5S-278 — le nombre de requêtes d'une page ne suit pas la base."""

    def _requetes(self):
        comptes = {}
        for cle in cl.LISTES:
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get(URL, {'liste': cle})
            self.assertEqual(resp.status_code, 200, resp.data)
            comptes[cle] = (len(ctx.captured_queries),
                            len(resp.data['liste']['lignes']),
                            resp.data['liste']['total'])
        return comptes

    def test_budget_d_une_page_de_chaque_liste(self):
        for _ in range(cl.PAR_PAGE):
            self._dossiers(self.acteur)
        self._requetes()  # échauffement
        pleine = self._requetes()
        for _ in range(30):
            self._dossiers(self.acteur)
        grosse = self._requetes()
        for cle in cl.LISTES:
            with self.subTest(liste=cle):
                self.assertEqual(pleine[cle][1], cl.PAR_PAGE)
                self.assertEqual(grosse[cle][1], cl.PAR_PAGE)
                self.assertGreater(grosse[cle][2], pleine[cle][2])
                # Mesuré : une page d'étapes lit ses lignes en une requête de
                # plus que les listes d'exceptions, déjà lues pour le nombre.
                attendu = 29 if cle in cl.SORTS else 28
                self.assertEqual((pleine[cle][0], grosse[cle][0]),
                                 (attendu, attendu))
