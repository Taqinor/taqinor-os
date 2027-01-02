"""Contrôle du suivi — les mesures PURES (aucune base) : la table et ses
paramètres, le jugement d'une étape, les jours comptés, l'horloge du délai.
Sorties de ``tests_cockpit_controle.py``, dont elles gardent les repères."""
from django.test import SimpleTestCase

from apps.crm import cadence_absence
from apps.crm import controle_listes as cl
from apps.crm import controle_suivi as cs
from apps.crm import horaires
from apps.crm import suite_touche as st
from apps.crm.cadence_config import CLE_DEVIS
from apps.crm.models import PeriodeAbsence, RelanceEtape
from apps.crm.tests_cockpit_controle import (
    AUJOURDHUI, A_FAIRE, FAIT, GEL, OUVRES, SAUTEE, TABLE, _a, _jour)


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
            'a_temps_pct': 33.3, 'repere': cl.repere(6, None),
            'en_retard_actuel': 2, 'aujourdhui': 2,
            'touches_faites': 3, 'leads_travailles': 1,
            'touches_par_lead': 3.0})
        self.assertEqual(responsable, {
            'id': 3, 'nom': 'responsable', 'du': 2, 'a_temps': 2,
            'en_retard': 0, 'sautees': 0, 'ouvert': 0, 'reportees': 0,
            'a_temps_pct': 100.0, 'repere': cl.repere(2, None),
            'en_retard_actuel': 0, 'aujourdhui': 0,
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
            'a_temps_pct': None, 'repere': cl.repere(0, None),
            'en_retard_actuel': 0, 'aujourdhui': 0,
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
