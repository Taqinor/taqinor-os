"""CALX141 — le contrat de la CASCADE de pertes tient ses quatre promesses.

Ce fichier garde un DOCUMENT, pas un service : `resultat['cascade']` n'a
encore aucun producteur (il arrive avec `services/chaine_pertes.py`,
CALX147). Ce qui peut être affirmé aujourd'hui — et qui compte, puisque deux
écrans et une vingtaine de modules d'étape vont brancher dessus — c'est que
l'exemple committé se relit, qu'il est CONTINU, qu'il n'a forfaitisé aucune
étape omise, et qu'il n'a pas dérivé de `calepinage_simulation.json` (CALX4).

Le quatrième contrôle est le plus important du lot : `resultat['pertes']`
reste une LISTE PLATE (D-CALX 11). Quatre lecteurs l'itèrent déjà comme telle ;
le jour où quelqu'un « unifierait » les deux blocs, ce test le dirait ici.

Aucune base de données, aucun réseau : trois fichiers JSON et des assertions.

Run :
    python manage.py test apps.calepinage.tests.test_calx141_contrat_cascade
"""
from __future__ import annotations

import ast
import json
import pathlib
import re
import unittest

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')


def charger(nom):
    return json.loads((ECHANTILLONS / nom).read_text(encoding='utf-8'))


CASCADE = charger('calepinage_pertes_cascade.json')
SIMULATION = charger('calepinage_simulation.json')
RESULTAT = charger('calepinage_resultat.json')

#: Les douze clés d'une étape — l'ordre n'a pas d'importance, la présence si.
CLES_ETAPE = {
    'rang', 'etape', 'libelle', 'kwh_avant', 'kwh_apres', 'perte_kwh',
    'perte_pct', 'gain', 'source', 'entree', 'reference', 'motif_omission',
}


class EnveloppeTest(unittest.TestCase):
    """L'échantillon se relit et porte l'enveloppe PACT10."""

    def test_enveloppe_complete(self):
        for cle in ('endpoint', 'pourquoi', 'exemple'):
            self.assertIn(cle, CASCADE)
        self.assertTrue(CASCADE['endpoint'].strip())
        self.assertIn('resultat/', CASCADE['endpoint'])

    def test_les_deux_etats_portent_la_meme_clef_et_les_memes_champs(self):
        for etat in ('exemple', 'exemple_vide'):
            bloc = CASCADE[etat]['cascade']
            # ACAL8 (contrat v2) : + etapes_omises,
            # irradiation_incidente_kwh_m2. ACAL695 : + postes_lisibles.
            # ACAL699 : + a_renseigner. ACAL749 : + limites_connues.
            self.assertEqual(
                sorted(bloc),
                ['a_renseigner', 'etapes', 'etapes_omises', 'hash_entree',
                 'irradiation_incidente_kwh_m2', 'limites_connues', 'ordre',
                 'plages',
                 'postes_lisibles', 'postes_non_sources', 'total_pct'],
                f'{etat} : les clés du bloc « cascade » ont bougé.')

    def test_vide_ne_publie_jamais_un_zero(self):
        bloc = CASCADE['exemple_vide']['cascade']
        self.assertEqual(bloc['etapes'], [])
        self.assertEqual(bloc['ordre'], [])
        self.assertIsNone(bloc['total_pct'],
                          'Un calepinage jamais simulé n’a pas 0 % de perte : '
                          'il n’a PAS de cascade.')


class FormeDesEtapesTest(unittest.TestCase):
    """Chaque étape porte les douze champs, et `ordre` les nomme toutes."""

    def setUp(self):
        self.etapes = CASCADE['exemple']['cascade']['etapes']

    def test_douze_champs_par_etape(self):
        for etape in self.etapes:
            self.assertEqual(set(etape), CLES_ETAPE,
                             f"étape « {etape.get('etape')} » : champs "
                             f"{sorted(set(etape) ^ CLES_ETAPE)} en écart.")

    def test_les_rangs_suivent_l_ordre_declare(self):
        self.assertEqual([e['rang'] for e in self.etapes],
                         list(range(1, len(self.etapes) + 1)))
        self.assertEqual(CASCADE['exemple']['cascade']['ordre'],
                         [e['etape'] for e in self.etapes],
                         '`ordre` doit nommer les étapes présentes, dans '
                         'leur ordre de rang.')


class ContinuiteTest(unittest.TestCase):
    """`kwh_avant` d'une étape est le `kwh_apres` de la précédente.

    Une étape OMISE laisse la série inchangée : son `kwh_apres` vaut ``null``
    et la suivante repart du DERNIER `kwh_apres` connu. On ne remplace jamais
    un ``null`` par un chiffre pour faire tenir la chaîne.
    """

    def test_la_chaine_est_continue_sur_toute_la_liste(self):
        etapes = CASCADE['exemple']['cascade']['etapes']
        self.assertGreater(len(etapes), 1)
        dernier_connu = etapes[0]['kwh_avant']
        for precedente, etape in zip(etapes, etapes[1:]):
            self.assertEqual(
                etape['kwh_avant'], dernier_connu,
                f"étape « {etape['etape']} » (rang {etape['rang']}) : son "
                f"kwh_avant ({etape['kwh_avant']}) n'est pas l'énergie qui "
                f"sort de « {precedente['etape']} » ({dernier_connu}).")
            if etape['kwh_apres'] is not None:
                dernier_connu = etape['kwh_apres']

    def test_total_pct_est_celui_de_la_cascade_elle_meme(self):
        bloc = CASCADE['exemple']['cascade']
        etapes = bloc['etapes']
        entree = etapes[0]['kwh_avant']
        sorties = [e['kwh_apres'] for e in etapes
                   if e['kwh_apres'] is not None]
        attendu = round(100.0 * (1.0 - sorties[-1] / entree), 1)
        self.assertEqual(bloc['total_pct'], attendu,
                         '`total_pct` se déduit des deux bouts de la '
                         'cascade ; il ne recopie pas la perte passée à '
                         'PVGIS (CAL238).')

    def test_une_perte_est_positive_et_un_gain_est_signale(self):
        for etape in CASCADE['exemple']['cascade']['etapes']:
            if etape['perte_kwh'] is None:
                continue
            if etape['gain']:
                self.assertLessEqual(etape['perte_kwh'], 0.0, etape['etape'])
                self.assertLessEqual(etape['perte_pct'], 0.0, etape['etape'])
            else:
                self.assertGreaterEqual(etape['perte_kwh'], 0.0,
                                        etape['etape'])
                self.assertGreaterEqual(etape['perte_pct'], 0.0,
                                        etape['etape'])


class OmissionTest(unittest.TestCase):
    """Une étape omise se DIT — elle ne se forfaitise pas en 0 %."""

    def test_motif_present_impose_des_null_jamais_des_zeros(self):
        omises = [e for e in CASCADE['exemple']['cascade']['etapes']
                  if (e['motif_omission'] or '').strip()]
        self.assertTrue(omises, "L'exemple doit montrer au moins une étape "
                                'omise : c’est la moitié du contrat.')
        for etape in omises:
            for champ in ('kwh_apres', 'perte_kwh', 'perte_pct'):
                self.assertIsNone(
                    etape[champ],
                    f"étape « {etape['etape']} » : {champ} vaut "
                    f"{etape[champ]!r} alors que l'étape est OMISE. Un 0 se "
                    f"lirait « cette étape ne coûte rien ».")
            self.assertIsNone(etape['source'])

    def test_une_etape_calculee_n_a_aucun_motif(self):
        for etape in CASCADE['exemple']['cascade']['etapes']:
            if etape['kwh_apres'] is None:
                continue
            self.assertEqual(etape['motif_omission'], '', etape['etape'])
            self.assertIsNotNone(etape['source'],
                                 f"étape « {etape['etape']} » : une étape "
                                 'appliquée nomme la source de son entrée.')


class MotifServiLisibleTest(unittest.TestCase):
    """ACAL1323 — le motif servi à l'écran dit le champ en intitulé de métier ;
    le chemin reste la donnée stockée relue par ``a_renseigner``."""

    def test_ancien_resultat_sur_fichier_meteo_ne_dit_pas_pvgis_et_une_etude_pvgis_garde_ses_textes(self):
        """Reprise lot 22 — les motifs d'étapes rangés AVANT la correction disent « PVGIS » pour un fichier déposé : à
        l'affichage, la source rangée (``meteo.service == 'fichier'``) les remplace par les phrases « fichier »."""
        import copy

        from apps.calepinage.services.etapes.bifacial import (
            LECTURE_REPERE_FICHIER, LECTURE_REPERE_PVGIS, MOTIF_REFLECHIE_ABSENTE, MOTIF_REFLECHIE_ABSENTE_FICHIER,
        )
        from apps.calepinage.services.meteo_fichier import MOTIF_COMPOSANTES_ABSENTES_FICHIER
        from apps.calepinage.services.pvgis_serie import MOTIF_COMPOSANTES_ABSENTES
        from apps.calepinage.services.rapport.champs_lisibles import (
            avec_motifs_lisibles, sans_pvgis_pour_un_fichier,
        )

        def ancien(service):
            return {
                'meteo': {'service': service},
                'cascade': {'etapes': [
                    {'etape': 'direct', 'motif_omission': MOTIF_COMPOSANTES_ABSENTES},
                    {'etape': 'bifacial', 'motif_omission': 'Gain arrière non calculé. ' + MOTIF_REFLECHIE_ABSENTE}]},
                'bifacial': {'motif_repere_reflechi': MOTIF_REFLECHIE_ABSENTE,
                             'repere_reflechi_avant': {'lecture': LECTURE_REPERE_PVGIS}},
            }

        fichier = ancien('fichier')
        avant = copy.deepcopy(fichier)
        servi = sans_pvgis_pour_un_fichier(fichier)
        self.assertEqual(fichier, avant)  # le résultat rangé n'est jamais modifié
        self.assertEqual(servi['cascade']['etapes'][0]['motif_omission'], MOTIF_COMPOSANTES_ABSENTES_FICHIER)
        self.assertEqual(servi['cascade']['etapes'][1]['motif_omission'],
                         'Gain arrière non calculé. ' + MOTIF_REFLECHIE_ABSENTE_FICHIER)
        self.assertEqual(servi['bifacial']['motif_repere_reflechi'], MOTIF_REFLECHIE_ABSENTE_FICHIER)
        self.assertEqual(servi['bifacial']['repere_reflechi_avant']['lecture'], LECTURE_REPERE_FICHIER)
        self.assertNotIn('PVGIS', str(avec_motifs_lisibles(fichier)))
        # Dans l'autre sens : une étude PVGIS (ou sans météo) garde EXACTEMENT ses textes.
        for service in ('seriescalc', 'tmy', None):
            pvgis = ancien(service)
            self.assertIs(sans_pvgis_pour_un_fichier(pvgis), pvgis)
            self.assertEqual(avec_motifs_lisibles(pvgis)['cascade']['etapes'][0]['motif_omission'],
                             MOTIF_COMPOSANTES_ABSENTES)
        sans_meteo = {'cascade': {'etapes': []}}
        self.assertIs(sans_pvgis_pour_un_fichier(sans_meteo), sans_meteo)

    def test_motif_d_omission_lisible_champ_conserve_aucun_chemin(self):
        import copy
        import re

        from apps.calepinage.services import a_renseigner
        from apps.calepinage.services.etapes import etape_omise
        from apps.calepinage.services.rapport.champs_lisibles import (
            avec_motifs_lisibles,
        )

        etape = dict(etape_omise('Ombrage proche', 'Aucune matrice.',
                                 champ='ombrage.shading12x24'),
                     etape='ombrage_proche')
        cascade = {'etapes': [etape]}
        cascade['a_renseigner'] = a_renseigner.construire(
            cascade, ['ombrage_proche'])
        stocke = {'cascade': cascade, 'autoconsommation': {
            'motif_absence': 'Absent. Champ manquant : « ombrage.solarAccess ».'}}
        avant = copy.deepcopy(stocke)
        servi = avec_motifs_lisibles(stocke)
        self.assertEqual(
            servi['cascade']['etapes'][0]['motif_omission'],
            "Aucune matrice. Champ manquant : « matrice d'ombrage 12 mois "
            "× 24 heures ».")
        hors = servi['cascade']['a_renseigner']['non_localisables'][0]
        self.assertEqual(hors['champ'], 'ombrage.shading12x24')
        self.assertEqual(stocke, avant, 'le résultat stocké ne bouge pas')

        def textes(noeud, cle=''):
            if isinstance(noeud, str) and cle != 'champ':
                yield noeud
            for c, v in (noeud.items() if isinstance(noeud, dict) else
                         enumerate(noeud) if isinstance(noeud, list) else ()):
                yield from textes(v, c)

        chemin = re.compile(r'[A-Za-z_]\w*\.[A-Za-z_]\w+|[\[\]]')
        for texte in textes(servi):
            self.assertIsNone(chemin.search(texte), texte)

    def test_acal1655_chemin_inconnu_servi_dit_une_donnee_manque_et_garde_le_champ(self):
        # ACAL1655 (affichage) — l'écran ne lit que le servi : un chemin hors registre n'y
        # paraît jamais (ni dans le motif, ni dans son texte lisible, ni dans la ligne
        # « à renseigner »), mais le champ du bouton « Renseigner » reste le chemin.
        # Mutant : ne plus réécrire `motif_omission` ⇒ échec.
        import copy

        from apps.calepinage.services import a_renseigner
        from apps.calepinage.services.etapes import etape_omise
        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        chemin = 'fiche_module.x_inconnu'
        etape = dict(etape_omise('Ombrage proche', 'Aucune matrice.', champ=chemin), etape='ombrage_proche')
        cascade = {'etapes': [etape]}
        cascade['a_renseigner'] = a_renseigner.construire(cascade, ['ombrage_proche'])
        stocke = {'cascade': cascade}
        avant = copy.deepcopy(stocke)
        servi = avec_motifs_lisibles(stocke)
        servie = servi['cascade']['etapes'][0]
        self.assertIn(chemin, etape['motif_omission'], 'le stocké garde le contrat (a_renseigner le relit)')
        self.assertEqual(servie['motif_omission'], 'Aucune matrice. Une donnée manque.')
        self.assertEqual(servie['motif_lisible'], servie['motif_omission'])
        self.assertNotIn('fiche_module', str(servi['cascade']['etapes']))
        # le bouton « Renseigner » lit la cible de la ligne : une donnée, pas un texte affiché
        self.assertEqual(servi['cascade']['a_renseigner']['lignes'][0]['cible'],
                         {'onglet': 'fiches', 'champ': 'x_inconnu'})
        self.assertEqual(stocke, avant, 'le résultat stocké ne bouge pas')

    def test_acal1654_aucun_code_servi_source_lisible_motif_unique(self):
        # Ni « (CALX170) » ni « core.calepinage.soleil (CALX146) », la source
        # « texte » se lit « page publiée », une phrase n'est servie qu'une
        # fois ; le stocké ne bouge pas. Mutant : code servi ⇒ échec.
        import copy
        import re

        from apps.calepinage.services.rapport.champs_lisibles import (
            avec_motifs_lisibles,
        )

        phrase = 'Aucune fiche thermique publiée (CALX170).'
        stocke = {'cascade': {'etapes': [
            {'etape': 'thermique', 'motif_omission': ' '.join([phrase] * 5),
             'source': None},
            {'etape': 'horizon', 'motif_omission': '', 'source': 'texte',
             'reference': 'core.calepinage.soleil (CALX146)'},
            {'etape': 'iam', 'motif_omission': '', 'source': 'fiche',
             'reference': 'https://www.pvsyst.com/help/iam.html'}]}}
        avant = copy.deepcopy(stocke)
        thermique, horizon, iam = avec_motifs_lisibles(stocke)['cascade']['etapes']
        self.assertEqual(thermique['motif_lisible'], 'Aucune fiche thermique publiée.')
        # Revue lot 6 — le code est servi tel quel : l'écran le nomme par SA
        # table (« Page publiée », DiagrammePertes.jsx::SOURCE_LABELS).
        self.assertEqual(horizon['source'], 'texte')
        self.assertEqual(horizon['reference'], 'position du soleil')
        self.assertEqual((iam['source'], iam['reference']),
                         ('fiche', 'https://www.pvsyst.com/help/iam.html'))
        for etape in (thermique, horizon):
            self.assertIsNone(re.search(r'CALX\d+', str(etape)), etape)
        self.assertEqual(stocke, avant, 'le résultat stocké ne bouge pas')

    def test_acal1654_acal1741_la_route_resultat_sert_les_motifs_lisibles(self):
        """ACAL1654 + ACAL1741 — par l'APPELANT réel : le corps de la route ``GET resultat/``
        (``views/electrique.py::ElectriqueActionsMixin.resultat``, sans base : le résultat
        rangé est injecté à la place de ``resultat_calepinage``). Ni code de tâche, ni phrase
        répétée, ni nom de champ de fiche dans la réponse ; le rangé ne bouge pas.
        Mutant : la route rend ``resultat_calepinage(...)`` tel quel ⇒ échec."""
        import copy
        import re
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.views import electrique as vue

        phrase = 'Aucune fiche thermique publiée (CALX170).'
        degradation = ('Projection pluriannuelle non publiée. La fiche du module ne porte pas '
                       'sa dégradation. Non renseigné(s) : « FicheTechnique.degradation_annuelle_pct ».')
        range_ = {
            'avertissements': [degradation],
            'cascade': {
                'etapes': [
                    {'etape': 'thermique', 'motif_omission': ' '.join([phrase] * 5), 'source': None},
                    {'etape': 'horizon', 'motif_omission': '', 'source': 'texte',
                     'reference': 'core.calepinage.soleil (CALX146)'}],
                'postes_lisibles': {'postes': [{'poste': 'chaleur', 'etapes': [
                    {'etape': 'thermique', 'motif_omission': ' '.join([phrase] * 5)}]}]}}}
        avant = copy.deepcopy(range_)
        faux_viewset = SimpleNamespace(get_object=lambda: SimpleNamespace(
            pk=1, company_id=1, resultat=None))
        requete = SimpleNamespace(query_params={})
        with mock.patch.object(vue, 'resultat_calepinage', return_value=range_) as lu:
            reponse = vue.ElectriqueActionsMixin.resultat(faux_viewset, requete, pk=1)
        lu.assert_called_once()
        servi = reponse.data
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(re.search(r'CALX\d+|core\.calepinage|FicheTechnique', str(servi)), servi)
        thermique, horizon = servi['cascade']['etapes']
        self.assertEqual(thermique['motif_lisible'], 'Aucune fiche thermique publiée.')
        self.assertEqual(horizon['reference'], 'position du soleil')
        poste = servi['cascade']['postes_lisibles']['postes'][0]['etapes'][0]
        self.assertEqual(poste['motif_omission'], 'Aucune fiche thermique publiée.')
        self.assertIn('dégradation annuelle du module', servi['avertissements'][0])
        self.assertEqual(range_, avant, 'le résultat rangé ne bouge pas')

    def test_acal1654_aucun_code_dans_les_motifs_de_ou_va_l_energie(self):
        """ACAL1654 — les motifs de « Où va l'énergie » (postes_lisibles) ne portent aucun code CALX, une fois."""
        import copy

        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        phrase = 'Aucune fiche thermique publiée (CALX170).'
        stocke = {'cascade': {'etapes': [], 'postes_lisibles': {'postes': [
            {'poste': 'thermique', 'etapes': [
                {'etape': 'thermique', 'motif_omission': ' '.join([phrase] * 5)}]}]}}}
        avant = copy.deepcopy(stocke)
        servi = avec_motifs_lisibles(stocke)
        motif = servi['cascade']['postes_lisibles']['postes'][0]['etapes'][0]['motif_omission']
        self.assertEqual(motif, 'Aucune fiche thermique publiée.')
        self.assertEqual(stocke, avant, 'le résultat stocké ne bouge pas')

    def test_acal1654_la_mention_qui_repete_le_libelle_n_est_pas_recollee(self):
        from apps.calepinage.services.rapport.champs_lisibles import (
            avec_motifs_lisibles, champ_en_clair,
        )

        brut = 'zones[].geometry.panelSlopeLenM (côté de table dans la pente)'
        self.assertEqual(champ_en_clair(brut), 'côté de table dans la pente')
        stocke = {'cascade': {'etapes': [
            {'etape': 'inter_rangees', 'source': None,
             'motif_omission': 'Champ manquant : « %s ».' % brut}]}}
        servi = avec_motifs_lisibles(stocke)['cascade']['etapes'][0]
        self.assertEqual(servi['motif_omission'],
                         'Champ manquant : « côté de table dans la pente ».')


class MotifsEnFrancaisDeMetierTest(unittest.TestCase):
    """ACAL1655 — aucun motif d'omission de la vraie cascade ne parle le
    jargon de développeur (« v1 », « PV*SOL assume », « littéral de code »,
    « n'est pas dérate », « fiche de le module », majuscules d'insistance)."""

    SERIE = {'pas_minutes': 60, 'colonne_energie': 'p_w', 'points': [{
        'annee': 2020, 'mois': 6, 'jour': 21, 'heure': 11,
        'gb_i_w_m2': 800.0, 'gd_i_w_m2': 150.0, 'gr_i_w_m2': 50.0,
        'gi_w_m2': 1000.0, 'p_w': 4000.0}]}

    ACRONYMES = {'STC', 'MPPT', 'PVGIS', 'LID', 'IAM', 'NOCT', 'TRI', 'DEM'}

    #: ACAL1655 — des contextes REMPLIS (fiches vides, fiche partielle, réglages illisibles, météo sans heure
    #: déclarée) : les branches de motif que le contexte vide ne sert pas.
    CONTEXTES_REMPLIS = {
        'fiches vides': {'fiche_module': {}, 'fiche_onduleur': {}, 'site': {}, 'raccordement': {}},
        'fiches posées': {
            'fiche_module': {'puissance_wc': 550, 'vmp_v': 41.5, 'voc_v': 49.5, 'isc_a': 13.9, 'imp_a': 13.2,
                             'tolerance_pmax_min_pct': -3},
            'fiche_onduleur': {'puissance_ac_kw': 50}, 'nb_modules': 100,
            'site': {'latitude': 33.5, 'longitude': -7.6, 'fuseau': 'Africa/Casablanca'}},
        'réglages illisibles': {'reglages_simulation': {
            cle: {'valeur': 'zzz', 'source': 'x'} for cle in (
                'regle_qualite_module', 'indisponibilite_fenetres', 'fenetre_annees', 'lid_par_techno',
                'mismatch_fabricant_pct')}},
        'fiche partielle': {
            'fiche_module': {'temp_coeff_pmax_pct_c': -0.35, 'noct_c': 45, 'vmp_v': 41.5, 'puissance_wc': 550,
                             'bifacial': True, 'bifacialite_pct': 70},
            'fiche_onduleur': {'mppt_v_min': 200, 'mppt_v_max': 800, 'ac_kw': 50}, 'nb_modules': 100,
            'plans': [{'inclinaison_deg': 20, 'azimut_pvgis_deg': 0}], 'raccordement': {'cos_phi_impose': 0.9},
            'reglages_simulation': {
                'salissure_mensuelle_pct': {'valeur': [1] * 5, 'source': 's'},
                'neige_mensuelle_pct': {'valeur': 'x', 'source': 's'},
                'lid_par_techno': {'valeur': {'a': 1}, 'source': 's'},
                'mismatch_fabricant_pct': {'valeur': 'x', 'source': 's'},
                'regle_qualite_module': {'valeur': 'zzz', 'source': 's'},
                'indisponibilite_fenetres': {'valeur': [{'debut': 'x'}], 'source': 's'}}},
        'météo sans base': {'meteo': {'service': 'pvgis', 'heure': {'base': 'zzz'}},
                            'site': {'latitude': 33.5, 'longitude': -7.6}},
    }

    def test_les_motifs_de_la_cascade_reelle_sont_du_francais_de_metier(self):
        import re

        from apps.calepinage.services.chaine_pertes import appliquer_chaine

        _serie, cascade = appliquer_chaine(self.SERIE, {})
        motifs = [(e['etape'], e['motif_omission'])
                  for e in cascade['etapes'] if e['motif_omission']]
        self.assertGreater(len(motifs), 5)  # le cas porte bien des omissions
        for etape, motif in motifs:
            for interdit in ('en v1', 'PV*SOL', 'littéral', "n'est pas dérate",
                             'silence est explicite', 'fiche de le ',
                             'TOUJOURS_OMISES', 'DÉJÀ'):
                self.assertNotIn(interdit, motif, etape)
            criees = [m for m in re.findall(r'\b[A-ZÀ-Ý]{4,}\b', motif)
                      if m not in self.ACRONYMES]
            self.assertEqual(criees, [], (etape, motif))

    def test_les_textes_servis_des_trois_fichiers_sont_sans_phrase_relevee(self):
        """ACAL1655 — les constantes servies de ``chaine_pertes``, de
        ``ombrage_diffus`` et de ``diodes`` ne portent ni la liste fermée des
        phrases relevées ni un mot en capitales d'insistance."""
        import re

        from apps.calepinage.services import chaine_pertes
        from apps.calepinage.services.etapes import diodes, ombrage_diffus

        textes = [chaine_pertes.TOUJOURS_OMISES.values(),
                  chaine_pertes.POSTES_HORS_CHAINE.values()]
        for module in (diodes, ombrage_diffus):
            textes.append(v for k, v in vars(module).items()
                          if k.startswith(('MOTIF_', 'RAISON_'))
                          and isinstance(v, str))
        servis = [t for groupe in textes for t in groupe]
        servis += [t for t in vars(chaine_pertes).values()
                   if isinstance(t, dict)
                   for t in t.values() if isinstance(t, str)]
        self.assertGreater(len(servis), 10)
        for texte in servis:
            for interdit in ('en v1', 'PV*SOL assume', 'littéral',
                             "n'est pas dérate", 'silence est explicite',
                             'fiche de le ', 'Étape non modélisée en v1',
                             'PLURIANNUEL', 'GAIN'):
                self.assertNotIn(interdit, texte)
        for texte in [diodes.MOTIF_SANS_DONNEES,
                      ombrage_diffus.MOTIF_SANS_FACTEUR,
                      chaine_pertes.POSTES_HORS_CHAINE['vieillissement']]:
            criees = [m for m in re.findall(r'\b[A-ZÀ-Ý]{3,}\b', texte)
                      if m not in self.ACRONYMES]
            self.assertEqual(criees, [], texte)

    # ── ACAL1655 — les phrases en ligne, lues telles que les fonctions les servent ──

    PHRASES_RELEVEES = ('GAIN', 'PLURIANNUEL', 'SON pas', 'NUE', 'RÉCENTES',
                        'VUE', 'CALX178')

    def _rien_de_releve(self, texte):
        for interdit in self.PHRASES_RELEVEES:
            self.assertNotIn(interdit, texte)

    def test_le_motif_du_vieillissement_et_du_bifacial_servis_sont_sans_majuscule(self):
        """Le vieillissement est lu tel que ``statuts_des_postes`` le sert ;
        le bifacial, dans la table des étapes hors catalogue (aucune autre
        lecture ne le sert)."""
        from apps.calepinage.services.chaine_pertes import (
            ETAPES_HORS_CATALOGUE, statuts_des_postes)

        servi = statuts_des_postes(
            [{'poste': 'vieillissement', 'source': 'x'}])['vieillissement']
        self.assertEqual(servi['statut'], 'hors_chaine')
        self.assertIn('plusieurs années', servi['raison'])
        self._rien_de_releve(servi['raison'])
        self.assertIn('Le bifacial est un gain',
                      ETAPES_HORS_CATALOGUE['bifacial'])
        self._rien_de_releve(ETAPES_HORS_CATALOGUE['bifacial'])

    def test_la_meteo_au_pas_qui_ne_divise_pas_dit_son_propre_pas(self):
        from apps.calepinage.services.chaine_pertes import (
            CLE_METEO_AU_PAS, _installer_meteo_au_pas)

        contexte = {}
        _installer_meteo_au_pas(contexte, self.SERIE, 60)
        # 7 ne divise pas 60 : la phrase de repli est servie.
        servi = contexte[CLE_METEO_AU_PAS](7)
        self.assertFalse(servi['escalier'])
        self.assertIn('à son propre pas', servi['motif'])
        self._rien_de_releve(servi['motif'])

    def test_la_base_de_production_dit_sans_perte_sans_majuscule(self):
        from apps.calepinage.services.chaine_pertes import _base_production

        base = _base_production({}, {'meteo': {'service': 'pvgis'}})
        self.assertIn('sans perte', base['commentaire'])
        self._rien_de_releve(base['commentaire'])

    def test_la_fenetre_ramenee_au_plafond_dit_les_annees_les_plus_recentes(self):
        from apps.calepinage.services.chaine_pertes import (
            PLAFOND_FENETRE_ANNEES, _fenetre_pluriannuelle)

        contexte = {'reglages_simulation': {'fenetre_annees': {
            'valeur': '2000-2024', 'source': 'décision société'}}}
        decision = _fenetre_pluriannuelle(contexte)
        self.assertEqual(decision['fenetre_annees'],
                         (2024 - PLAFOND_FENETRE_ANNEES + 1, 2024))
        self.assertIn('les années les plus récentes qui sont gardées',
                      decision['motif_fenetre'])
        self._rien_de_releve(decision['motif_fenetre'])

    def test_le_motif_de_qualite_module_sans_perte_dit_pour_etre_visible(self):
        from apps.calepinage.services.etapes import qualite_module

        contexte = {
            'fiche_module': {'tolerance_pmax_min_pct': 0.0},
            'reglages_simulation': {qualite_module.CLE_REGLAGE: {
                'valeur': 'aucune', 'source': 'décision société'}}}
        _serie, etape = qualite_module.appliquer(self.SERIE, contexte)
        motif = etape['motif_omission']
        self.assertIn('l\'étape est sans effet', motif)
        self._rien_de_releve(motif)

    #: ACAL1655 — la borne d'un motif servi (la tête de phrase, avant le repère « Champ manquant »).
    BORNE_MOTIF = 140
    #: Le vocabulaire de développeur qu'aucun texte servi à un commercial ne porte.
    MOTS_DE_DEVELOPPEUR = (
        r'\bcontexte\b', r'\bbloc\b', r'\bfourni(?:e|es|s)?\b', r'\bclés?\b', r'\blittéral',
        r'\bv1\b', r'\bnull\b', r'\bdispatch', r'\blayout\b', r'\bTOUJOURS_OMISES\b', r'\bDÉJÀ\b',
        r'PV\*SOL assume', r'silence est explicite', r'fiche de le ', r'\bUne donnée manque\b',
        r'\bCALX?\d+', r'\.py\b', r'\b[a-z]+_[a-z_0-9]+\b', r'\b[a-z]+\.[a-z_]+\b')

    @staticmethod
    def _tete_de_phrase(texte):
        """Le motif sans son repère de champ (``Champ manquant : « … ».``), lu par « Renseigner »."""
        import re

        return re.sub(r'\s*Champ manquant : « [^»]* »\.?\s*$', '', texte).strip()

    def _defauts_d_un_motif(self, origine, texte):
        """Les défauts d'un motif : trop long, plusieurs phrases, mot de développeur, majuscule d'insistance."""
        import re

        tete = self._tete_de_phrase(texte)
        defauts = []
        if len(tete) > self.BORNE_MOTIF:
            defauts.append('%d caractères' % len(tete))
        if len(re.split(r'(?<=[.!?])\s+(?=\S)', tete)) != 1:
            defauts.append('plusieurs phrases')
        defauts += ['mot interdit %s' % m for m in self.MOTS_DE_DEVELOPPEUR if re.search(m, tete)]
        defauts += ['majuscules %s' % m for m in re.findall(r'\b[A-ZÀ-Ý]{3,}\b', tete) if m not in self.ACRONYMES]
        if re.search(r'« [^»]*[_/=][^»]* »', tete):
            defauts.append('texte technique entre guillemets')
        return ['%s : %s : %s' % (origine, ', '.join(defauts), tete)] if defauts else []

    def _textes_des_etapes(self):
        """Tout motif, hypothèse, mention ou raison que les 26 étapes peuvent servir, lu dans les VALEURS des
        modules importés (aucun fichier source lu, ATST53) ; ``{x}`` et ``%s`` reçoivent une valeur d'exemple."""
        import importlib
        import importlib.util
        import re

        from apps.calepinage.services.chaine_pertes import ORDRE_ETAPES

        base = 'apps.calepinage.services.'
        noms = [base + 'etapes.' + etape for etape in ORDRE_ETAPES
                if importlib.util.find_spec(base + 'etapes.' + etape)]
        noms += [base + 'etapes', base + 'chaine_pertes']
        prefixes = ('MOTIF_', '_MOTIF_', 'RAISON_', 'MENTION_', 'HYPOTHESE_', '_HYPOTHESE_',
                    'AVERTISSEMENT', 'PHRASE_', 'NOTE_', 'LECTURE_')
        tables = ('TOUJOURS_OMISES', 'ETAPES_HORS_CATALOGUE', 'POSTES_HORS_CHAINE', 'EXCLUSIVITES',
                  'LIBELLES_LIGNE_TABLE', 'LIBELLES_LIGNE_TABLE_GENERIQUES')
        trouves = []

        def recueillir(origine, valeur, profondeur=0):
            if isinstance(valeur, str):
                texte = re.sub(r'\{[^{}]*\}|%[sd]', 'exemple', valeur)
                trouves.append((origine, texte))
            elif isinstance(valeur, dict) and profondeur < 3:
                for cle, v in valeur.items():
                    recueillir('%s[%s]' % (origine, cle), v, profondeur + 1)
            elif isinstance(valeur, (list, tuple)) and profondeur < 3:
                for i, v in enumerate(valeur):
                    recueillir('%s[%d]' % (origine, i), v, profondeur + 1)

        for nom in noms:
            module = importlib.import_module(nom)
            for cle, valeur in vars(module).items():
                if cle.startswith(prefixes) or cle in tables:
                    recueillir('%s.%s' % (nom.rsplit('.', 1)[-1], cle), valeur)
        return trouves

    def test_acal1655_aucune_etape_servie_ne_dit_une_donnee_manque_et_les_motifs_sont_courts(self):
        """ACAL1655 — GARDE-FOU de tous les textes que « Voir les 26 étapes » peut servir : la cascade réelle
        servie par ``avec_motifs_lisibles`` (contexte vide) ET toutes les constantes de motif, d'hypothèse, de
        mention et de raison des étapes (les autres branches) tiennent en UNE phrase de 140 caractères au plus,
        sans mot de développeur ni majuscule d'insistance ; chaque « Champ manquant » nomme sa donnée en
        français ; le motif RANGÉ garde le chemin (le lien « Renseigner » le relit)."""
        import re

        from apps.calepinage.services.chaine_pertes import appliquer_chaine
        from apps.calepinage.services.rapport.champs_lisibles import avec_motifs_lisibles

        _serie, cascade = appliquer_chaine(self.SERIE, {})
        ranges = {e['etape']: e['motif_omission'] for e in cascade['etapes']}
        servis = {e['etape']: e['motif_omission'] or ''
                  for e in avec_motifs_lisibles({'cascade': cascade})['cascade']['etapes']}
        defauts = []
        for nom_contexte, contexte in self.CONTEXTES_REMPLIS.items():
            _serie, remplie = appliquer_chaine(self.SERIE, contexte)
            for etape in avec_motifs_lisibles({'cascade': remplie})['cascade']['etapes']:
                motif = etape['motif_omission'] or ''
                self.assertNotIn('Une donnée manque', motif, (nom_contexte, etape['etape']))
                defauts += self._defauts_d_un_motif('contexte %s, étape %s' % (nom_contexte, etape['etape']), motif)
        for etape, motif in servis.items():
            self.assertNotIn('Une donnée manque', motif, etape)
            self.assertIsNone(re.search(r'« [a-zA-Z_\[\]]+\.[a-zA-Z_.\[\]]+', motif), (etape, motif))
            defauts += self._defauts_d_un_motif('cascade servie ' + etape, motif) if motif else []
        for etape, intitule in (('inter_rangees', 'géométrie des rangées posées'),
                                ('iam', 'pans du toit'),
                                ('niveau_irradiance', 'rendement du module sous faible éclairement'),
                                ('qualite_module', 'tolérance de puissance du module'),
                                ('horizon', "profil d'horizon du site")):
            self.assertIn('Champ manquant : « ' + intitule, servis[etape])
        textes = self._textes_des_etapes()
        self.assertGreater(len(textes), 120)
        for origine, texte in textes:
            defauts += self._defauts_d_un_motif(origine, texte)
        self.assertEqual(defauts, [], '%d texte(s) à réécrire' % len(defauts))
        self.assertIn('simulation.salissure_mensuelle_pct', ranges['salissure'])
        self.assertIn('fiche_module.temp_coeff_pmax_pct_c', ranges['mppt'])

    def test_acal1655_les_motifs_servis_hors_contexte_vide_sont_du_francais_de_metier(self):
        """ACAL1655 — les motifs d'omission servis hors contexte vide (horizon, diodes) sont sans jargon."""
        import re

        from apps.calepinage.services.etapes import diodes, ombrage_diffus

        motifs = {
            'ombrage_diffus.MOTIF_HORIZON_INCLUS': ombrage_diffus.MOTIF_HORIZON_INCLUS,
            'diodes.MOTIF_SANS_DONNEES': diodes.MOTIF_SANS_DONNEES,
            'diodes.MOTIF_AUCUNE_CHAINE_AFFINEE': diodes.MOTIF_AUCUNE_CHAINE_AFFINEE,
            'diodes.MOTIF_TOUTES_EQUIPEES': diodes.MOTIF_TOUTES_EQUIPEES,
            'diodes.RAISON_NON_AFFINEE': diodes.RAISON_NON_AFFINEE,
            'diodes.RAISON_OMBRES_EQUIPES': diodes.RAISON_OMBRES_EQUIPES,
            'diodes.RAISON_CHAINE_EQUIPEE': diodes.RAISON_CHAINE_EQUIPEE,
        }
        for nom, motif in motifs.items():
            for interdit in ('en v1', 'PV*SOL', 'littéral', "n'est pas dérate",
                             'silence est explicite', 'fiche de le ',
                             'TOUJOURS_OMISES', 'DÉJÀ'):
                self.assertNotIn(interdit, motif, nom)
            criees = [m for m in re.findall(r'\b[A-ZÀ-Ý]{4,}\b', motif)
                      if m not in self.ACRONYMES]
            self.assertEqual(criees, [], (nom, motif))


class AdressesPublieesIntactesTest(unittest.TestCase):
    """Revue lot 6 (ACAL1654/1656) — une adresse publiée citée comme source
    ressort de ``motif_lisible`` EXACTE (« array-incidence-loss-iam.html »
    devenait « array-incidence-loss-une donnée »). Les adresses sont relevées
    dans les VALEURS des modules qui les publient (modules importés, leurs
    constantes parcourues — aucun fichier source lu, ATST53) : une adresse
    ajoutée à une référence est couverte."""

    def test_toute_adresse_des_etapes_ressort_telle_quelle(self):
        import importlib
        import pkgutil
        import re

        from apps.calepinage.services import etapes
        from apps.calepinage.services.rapport.champs_lisibles import motif_lisible

        noms = (['apps.calepinage.services.etapes.' + m.name
                 for m in pkgutil.iter_modules(etapes.__path__)]
                + ['apps.calepinage.services.etapes', 'apps.calepinage.services.chaine_pertes',
                   'apps.calepinage.services.transposition', 'apps.calepinage.services.pvgis_serie'])
        textes = []

        def recueillir(valeur, profondeur=0):
            if isinstance(valeur, str):
                textes.append(valeur)
            elif isinstance(valeur, dict) and profondeur < 4:
                for v in valeur.values():
                    recueillir(v, profondeur + 1)
            elif isinstance(valeur, (list, tuple, set, frozenset)) and profondeur < 4:
                for v in valeur:
                    recueillir(v, profondeur + 1)

        for nom in noms:
            module = importlib.import_module(nom)
            recueillir(module.__doc__ or '')
            for valeur in vars(module).values():
                recueillir(valeur)
        adresses = {a.rstrip('.,;:') for texte in textes
                    for a in re.findall(r'https?://[^\s\'"»)<>]+', texte)}
        self.assertGreater(len(adresses), 20)
        for adresse in sorted(adresses):
            with self.subTest(adresse=adresse):
                self.assertEqual(motif_lisible(adresse), adresse)
                phrase = 'PVsyst (CALX146) — %s.' % adresse
                self.assertEqual(motif_lisible(phrase), 'PVsyst — %s.' % adresse)


class FormuleDeReferenceTest(unittest.TestCase):
    """ACAL377 — la formule PV*SOL de l'onduleur ressort lisible : « P_AC =
    P_DC · η_nominal · η_relatif » devenait « une donnée = une donnée · … »
    (les symboles P_AC et P_DC pris pour des clés de données)."""

    FORMULE = 'P_AC = P_DC · η_nominal · η_relatif'

    def test_la_formule_de_l_onduleur_n_est_pas_cassee(self):
        from apps.calepinage.services.etapes import onduleur
        from apps.calepinage.services.rapport.champs_lisibles import motif_lisible

        lu = motif_lisible(onduleur.REFERENCE_PVSOL)
        self.assertIn(self.FORMULE, lu)
        self.assertNotIn('une donnée =', lu)

    def test_un_symbole_de_formule_reste_tel_quel_une_cle_inconnue_non(self):
        from apps.calepinage.services.rapport.champs_lisibles import motif_lisible

        self.assertEqual(motif_lisible('Tension V_OC et I_SC mesurées.'),
                         'Tension V_OC et I_SC mesurées.')
        self.assertIn('une donnée', motif_lisible('la clé cle_inconnue_xyz'))


class PasDeDeriveTest(unittest.TestCase):
    """Le bloc détaillé ici reste celui que CALX4 annonce, et `pertes` reste
    une LISTE (D-CALX 11)."""

    def test_memes_clefs_que_le_bloc_cascade_de_calx4(self):
        for etat, jumeau in (('exemple', 'exemple'),
                             ('exemple_vide', 'exemple_vide')):
            self.assertEqual(
                sorted(CASCADE[etat]['cascade']),
                sorted(SIMULATION[jumeau]['cascade']),
                f'{etat} : les clés du bloc ont divergé de '
                'calepinage_simulation.json (CALX4).')
        self.assertEqual(
            set(SIMULATION['exemple']['cascade']['etapes'][0]), CLES_ETAPE)

    def test_pertes_reste_une_liste_plate_partout(self):
        for document, nom in ((SIMULATION, 'calepinage_simulation.json'),
                              (RESULTAT, 'calepinage_resultat.json')):
            for etat in document:
                if not etat.startswith('exemple'):
                    continue
                if 'pertes' not in document[etat]:
                    continue
                self.assertIsInstance(
                    document[etat]['pertes'], list,
                    f"{nom} ({etat}) : « pertes » doit rester une LISTE "
                    'plate — quatre lecteurs l’itèrent déjà (D-CALX 11).')


class LimitesConnuesTest(unittest.TestCase):
    """ACAL749 — chaque limite servie est VRAIE contre le code."""

    def test_chaque_limite_est_vraie_contre_le_code(self):
        import re

        from apps.calepinage.services.chaine_pertes import ORDRE_ETAPES
        from apps.calepinage.services.export_csv import (
            PAS_DISPONIBLES, ExportImpossible, _valider_pas)
        from apps.calepinage.services.limites_connues import limites_connues

        servies = limites_connues(ORDRE_ETAPES)
        codes = [limite['code'] for limite in servies]
        self.assertEqual(codes, ['pas_horaire', 'suiveurs', 'courbe_iv',
                                 'charges_structure'])
        # pas_horaire ⇔ l'export refuse le pas du quart d'heure.
        self.assertIn('15min', PAS_DISPONIBLES)
        with self.assertRaises(ExportImpossible) as refus:
            _valider_pas('15min')
        self.assertEqual(refus.exception.champ, 'pas')
        # suiveurs ⇔ aucune étape « tracker » dans la chaîne.
        self.assertFalse([nom for nom in ORDRE_ETAPES if 'tracker' in nom
                          or 'suiveur' in nom])
        # ombrage_diffus ⇔ absent d'ORDRE_ETAPES (livré par ACAL461).
        self.assertIn('ombrage_diffus', ORDRE_ETAPES)
        sans = tuple(nom for nom in ORDRE_ETAPES if nom != 'ombrage_diffus')
        self.assertEqual(limites_connues(sans)[-1]['code'], 'ombrage_diffus')
        for limite in servies + limites_connues(sans):
            self.assertEqual(sorted(limite), ['code', 'texte_en', 'texte_fr'])
            for texte in (limite['texte_fr'], limite['texte_en']):
                self.assertIsNone(re.search(r'\d', texte), texte)

    def test_le_contrat_porte_la_liste_servie(self):
        from apps.calepinage.services.chaine_pertes import ORDRE_ETAPES
        from apps.calepinage.services.limites_connues import limites_connues

        self.assertEqual(CASCADE['exemple']['cascade']['limites_connues'],
                         limites_connues(ORDRE_ETAPES))
        self.assertEqual(CASCADE['exemple_vide']['cascade']['limites_connues'],
                         [])


class OmbrageChainesTest(unittest.TestCase):
    """ACAL711/713 — la variante `exemple_ombrage_chaines` (deux pans)."""

    def test_les_chaines_des_deux_pans_et_leurs_bornes(self):
        etape = CASCADE['exemple_ombrage_chaines']['cascade']['etapes'][0]
        self.assertEqual(set(etape), CLES_ETAPE)
        self.assertEqual(etape['etape'], 'mismatch_ombrage')
        entree = etape['entree']
        self.assertEqual(entree['pans'], ['P1', 'P2'])
        self.assertIsNone(entree['bornes'])
        self.assertTrue(entree['bornes_motif'])
        for chaine in entree['chaines']:
            for cle in ('bornes', 'ecart_bornes_pct', 'modules_ombres',
                        'module_le_plus_ombre'):
                self.assertIn(cle, chaine)
        self.assertEqual(sorted(entree['hypothese_orientation']),
                         ['orientation', 'texte'])


class PlagesTest(unittest.TestCase):
    """ACAL702 — la pastille se calcule à partir de bandes écrites ICI
    (nombres INVENTÉS pour le test, jamais le fichier réel)."""

    BANDES = {'bandes': [
        {'etape': 'thermique', 'min': 5.0, 'max': 9.0, 'unite': '%',
         'url': 'https://exemple.invalid/thermique',
         'date_lecture': '2026-11-21', 'citation': 'phrase de test'},
        {'etape': 'ohmique_dc', 'min': 0.2, 'max': 0.5, 'unite': '%',
         'url': 'https://exemple.invalid/dc', 'date_lecture': '2026-11-21',
         'citation': 'phrase de test'},
        {'etape': 'bifacial', 'min': 0.0, 'max': 1.0, 'unite': '%',
         'url': 'https://exemple.invalid/bif', 'date_lecture': '2026-11-21',
         'citation': 'phrase de test'},
    ], 'total': {'min': 1.0, 'max': 5.0, 'unite': '%',
                 'url': 'https://exemple.invalid/total',
                 'date_lecture': '2026-11-21', 'citation': 'phrase de test'}}

    def _attendu(self, valeur, bas, haut):
        return 'dans_la_plage' if bas <= valeur <= haut else 'inhabituel'

    def test_dans_la_plage_au_dessus_et_sans_bande(self):
        from apps.calepinage.services.plages_usuelles import evaluer

        cascade = CASCADE['exemple']['cascade']
        plages = evaluer(cascade, self.BANDES)
        par_nom = {e['etape']: e for e in cascade['etapes']}
        # thermique 8,0 dans [5 ; 9] ; ohmique_dc 0,8 au-dessus de 0,5.
        self.assertEqual(plages['etapes']['thermique']['statut'],
                         self._attendu(par_nom['thermique']['perte_pct'],
                                       5.0, 9.0))
        self.assertEqual(plages['etapes']['thermique']['statut'],
                         'dans_la_plage')
        self.assertEqual(plages['etapes']['ohmique_dc']['statut'],
                         'inhabituel')
        # un gain, une étape omise ou sans bande : ABSENTS.
        for absente in ('bifacial', 'spectral', 'indisponibilite',
                        'irradiation_plan'):
            self.assertNotIn(absente, plages['etapes'])
        self.assertEqual(plages['total']['statut'], 'inhabituel')
        self.assertEqual(plages['etapes']['thermique']['url'],
                         'https://exemple.invalid/thermique')

    def test_acal1625_une_bande_servie_porte_url_et_citation(self):
        # Le FICHIER réel porte au moins une bande citée d'après sa page, traduite (LID,
        # PVsyst) ; servie, elle dit son url et sa phrase. Mutant : une bande
        # sans citation n'est pas lue (aucune pastille, motif d'absence).
        from apps.calepinage.services.plages_usuelles import charger, evaluer

        bandes = charger()['bandes']
        self.assertTrue(bandes)
        for bande in bandes:
            self.assertTrue(bande['url'].startswith('https://'), bande['etape'])
            self.assertTrue(bande['citation'].strip(), bande['etape'])
        lid = next(b for b in bandes if b['etape'] == 'lid')
        self.assertIn('typiquement entre 1 % et 3 %', lid['citation'])
        # La valeur jugée est tirée de la bande elle-même (milieu, puis moitié du
        # minimum) : aucune perte chiffrée en dur (garde CAL238).
        milieu = (lid['min'] + lid['max']) / 2
        cascade = {'etapes': [{'etape': 'lid', 'perte_pct': milieu, 'motif_omission': '',
                               'gain': False, 'entree': {'ligne_retenue': 'perc'}}],
                   'total_pct': None}
        plages = evaluer(cascade)
        self.assertEqual(plages['etapes']['lid']['statut'], 'dans_la_plage')
        self.assertEqual(plages['etapes']['lid']['url'], lid['url'])
        self.assertEqual(plages['etapes']['lid']['citation'], lid['citation'])
        self.assertEqual(plages['motif_absence'], '')
        # Revue lot 6 — la bande ne juge que la ligne où sa source s'applique :
        # un module de type n (TOPCon) à 0,5 % n'est PAS « inhabituel ».
        for ligne in ('topcon', 'hjt', 'inconnue', None):
            with self.subTest(ligne=ligne):
                type_n = {'etapes': [dict(cascade['etapes'][0], perte_pct=lid['min'] / 2,
                                          entree={'ligne_retenue': ligne})], 'total_pct': None}
                resultat = evaluer(type_n)
                self.assertNotIn('lid', resultat['etapes'])
                # ACAL1625 — aucune bande appliquée : le motif nomme la page LID
                self.assertIn(lid['url'], resultat['motif_absence'])
                self.assertTrue(resultat['motif_absence'].startswith('aucune bande sourcée'))
        sans_citation = {'bandes': [dict(lid, citation='')]}
        plages = evaluer(cascade, sans_citation)
        self.assertEqual(plages['etapes'], {})
        self.assertEqual(plages['motif_absence'], 'aucune bande sourcée')

    def test_motif_absence_dit_vrai_source_par_source(self):
        """ACAL1625 (lot 22, R53) — une page refusée par son site (HTTP 403) n'est
        jamais dite « lue » : le motif la range sous « non lue (refus du site) »."""
        from apps.calepinage.services.plages_usuelles import charger, evaluer

        pvsyst = 'https://www.pvsyst.com/help/project-design/array-and-system-losses/index.html'
        helioscope = 'https://help-center.helioscope.com/hc/en-us/articles/8198852043027-Typical-Loss-Factors'
        donnees = {'bandes': [], 'sans_bande': [{
            'etape': 'horizon',
            'motif': ('PVsyst (page des pertes) ne publie aucune valeur chiffrée ; la page HelioScope « Typical Loss '
                      'Factors » refuse les lecteurs automatiques (HTTP 403, non contournée).'),
            'pages_lues': [{'url': pvsyst, 'date_lecture': '2026-11-21'},
                           {'url': helioscope, 'date_lecture': '2026-11-21'}]}]}
        # La perte de l'étape est lue dans l'échantillon contrat committé (étape comptée, ni omise
        # ni gain), jamais posée en littéral : seul le nom « horizon » est celui de ce cas.
        comptee = next(e for e in CASCADE['exemple']['cascade']['etapes']
                       if e['perte_pct'] is not None and not e['motif_omission'] and not e['gain'])
        cascade = {'etapes': [dict(comptee, etape='horizon')], 'total_pct': None}
        motif = evaluer(cascade, donnees)['motif_absence']
        lues, non_lues = motif.split('non lue (refus du site)')
        self.assertIn(pvsyst, lues)
        self.assertNotIn(helioscope, lues)
        self.assertIn(helioscope, non_lues)
        self.assertNotIn(pvsyst, non_lues)
        # Le fichier réellement servi : la page HelioScope y est refusée en 403, jamais « lue ».
        reel = evaluer(cascade, charger())['motif_absence']
        self.assertIn('non lue (refus du site) : ' + helioscope, reel)
        self.assertNotIn(helioscope, reel.split('non lue (refus du site)')[0])
        # Aucune page refusée : la phrase ne parle d'aucun refus.
        sans_refus = {'bandes': [], 'sans_bande': [dict(donnees['sans_bande'][0], motif='Aucune valeur chiffrée.')]}
        self.assertNotIn('refus du site', evaluer(cascade, sans_refus)['motif_absence'])

    def test_fichier_vide_aucune_pastille(self):
        from apps.calepinage.services.plages_usuelles import evaluer

        plages = evaluer(CASCADE['exemple']['cascade'], {})
        self.assertEqual(plages['etapes'], {})
        self.assertIsNone(plages['total'])
        self.assertEqual(plages['motif_absence'], 'aucune bande sourcée')

    def test_echantillons_portent_les_plages(self):
        for etat in ('exemple', 'exemple_vide'):
            bloc = CASCADE[etat]['cascade']['plages']
            self.assertEqual(sorted(bloc),
                             ['etapes', 'motif_absence', 'sans_bande', 'total'])
            self.assertTrue(set(bloc['etapes']) <= set(
                e['etape'] for e in CASCADE[etat]['cascade']['etapes']))

    def test_sans_bande_servi_lu_du_fichier_de_donnees(self):
        """ACAL2074 — ``cascade.plages.sans_bande`` : ``[{etape, motif}]`` lu du
        fichier (étape ``optimiseur`` comprise), jamais recopié dans le code."""
        from apps.calepinage.services.plages_usuelles import charger, evaluer

        cascade = CASCADE['exemple']['cascade']
        servi = evaluer(cascade)['sans_bande']
        attendu = [{'etape': s['etape'], 'motif': s['motif']}
                   for s in charger()['sans_bande']]
        self.assertEqual(servi, attendu)
        # Le motif servi se lit sans jargon : ni identifiant, ni code d'erreur, ni adresse.
        for ligne in servi:
            with self.subTest(etape=ligne['etape']):
                for interdit in ('ACAL', 'HTTP', 'http', 'minimum ; maximum'):
                    self.assertNotIn(interdit, ligne['motif'])
        optimiseur = [s for s in servi if s['etape'] == 'optimiseur']
        self.assertEqual(len(optimiseur), 1)
        self.assertTrue(optimiseur[0]['motif'].strip())
        # Un motif d'un autre fichier est servi tel quel ; sans fichier, rien.
        autre = {'bandes': [], 'sans_bande': [{'etape': 'optimiseur', 'motif': 'Autre.',
                                               'pages_lues': []}]}
        self.assertEqual(evaluer(cascade, autre)['sans_bande'],
                         [{'etape': 'optimiseur', 'motif': 'Autre.'}])
        self.assertEqual(evaluer(cascade, {})['sans_bande'], [])


class TextesServisDesEtapesSansMajusculeTest(unittest.TestCase):
    """ACAL2152 — les références et motifs fixes des étapes sont sans mot d'insistance en capitales."""

    SIGLES = frozenset(('PVGIS', 'PVSYST', 'MPPT', 'HTTP', 'HTML', 'NASA', 'STC', 'NOCT', 'TSRF', 'IEC', 'NREL',
                        'ASHRAE', 'IANA', 'NOAA', 'ACAL', 'CALX', 'TGBT', 'DISC', 'ERBS', 'PERC'))
    # Liste fermée : un seuil plus bas que quatre lettres prendrait les sigles (PV, MPP, DC, AC…).
    MOTS_COURTS = ('UNE', 'UN', 'PAS', 'NON', 'NE', 'NI', 'OU', 'ET', 'OR')

    def test_aucune_reference_ni_motif_d_etape_n_est_en_capitales(self):
        import importlib
        import pkgutil
        import re

        from apps.calepinage.services import etapes

        courts = '|'.join(self.MOTS_COURTS)
        mot = re.compile(rf'(?<![\w/_.-])(?:[A-ZÉÈÀÙÂÊÎÔÛÇ]{{4,}}|{courts})(?![\w/_.-])')
        trouves = []
        for info in pkgutil.iter_modules(etapes.__path__):
            module = importlib.import_module(f'{etapes.__name__}.{info.name}')
            for nom, valeur in vars(module).items():
                if isinstance(valeur, str) and nom.startswith(('REFERENCE', 'MOTIF', 'MENTION', 'CONVENTION')):
                    sans_adresse = re.sub(r'https?://\S+', '', valeur)
                    trouves += [f'{info.name}.{nom} : {m}' for m in mot.findall(sans_adresse)
                                if m not in self.SIGLES]
        self.assertEqual(trouves, [])

    #: ACAL2153 — (module, constante) : titre de la source et adresse qui restent tels quels.
    REFERENCES_TRADUITES = {
        ('neige', 'REFERENCE'): ('System Losses', '220450107-System-Losses'),
        ('salissure', 'REFERENCE'): ('Soiling loss', 'soiling-loss.html'),
        ('mismatch_fabricant', 'REFERENCE_AURORA'): ('System Losses', '220450107-System-Losses'),
        ('thermique', 'REFERENCE'): ('Array thermal losses', 'array-thermal-losses/index.html'),
        ('iam', 'REFERENCE'): ('Array incidence loss (IAM)', 'array-incidence-loss-iam.html'),
    }
    #: Titres propres des sources, en anglais chez leur auteur.
    TITRES = ('System Losses', 'Soiling loss', 'Array thermal losses', 'Module temperature',
              'Array incidence loss (IAM)', 'Solar Engineering of Thermal Processes', 'Solar Energy')

    def test_aucune_reference_des_pertes_ne_cite_une_phrase_anglaise(self):
        import importlib
        import re

        anglais = re.compile(r'\b(the|and|of|to|is|are|does|not|can|be|or|in|laws|annual|fitted)\b', re.IGNORECASE)
        trouves = []
        for (nom_module, nom), (titre, adresse) in self.REFERENCES_TRADUITES.items():
            texte = getattr(importlib.import_module(f'apps.calepinage.services.etapes.{nom_module}'), nom)
            with self.subTest(reference=f'{nom_module}.{nom}'):
                self.assertIn(titre, texte)
                self.assertIn(adresse, texte)
            prose = re.sub(r'https?://\S+', '', texte)
            for propre in self.TITRES:
                prose = prose.replace(propre, '')
            trouves += [f'{nom_module}.{nom} : {m}' for m in anglais.findall(prose)]
        self.assertEqual(trouves, [])


class AucuneInsistanceDansLesTextesServisTest(unittest.TestCase):
    """ACAL2152 — chaque chaîne servie de la chaîne de pertes, de l'électrique, des modèles et du tronçon
    (toutes les constantes texte hors docstrings, f-strings comprises) est sans mot français d'insistance."""

    RACINE = pathlib.Path(__file__).resolve().parents[3]
    SOURCES = ('apps/calepinage/services/chaine_pertes.py', 'apps/calepinage/services/etapes',
               'apps/calepinage/services/electrique.py', 'apps/calepinage/services/chaines.py',
               'apps/calepinage/services/troncons.py', 'apps/calepinage/models.py', 'core/electrique',
               'apps/ventes/compatibilites.py', 'apps/calepinage/services/degagements.py',
               'apps/calepinage/services/export_projet.py', 'apps/calepinage/services/pvgis_serie.py',
               'apps/calepinage/services/meteo_horizontale.py', 'apps/calepinage/views/calepinages.py',
               'apps/calepinage/views/projet_json.py')
    #: Mots français courants : en capitales, ils ne sont jamais des sigles.
    MOTS = ('AU-DESSUS|AU-DESSOUS|DESSUS|DESSOUS|SOUS|SUR|DANS|NON|NE|PAS|NI|OU|ET|UN|UNE|SA|SON|SES|DE|DES|DU|'
            'LE|LA|LES|TÊTE|JAMAIS|TOUJOURS|SEUL|SEULE|AUCUN|AUCUNE|SANS|AVEC|TOUS|TOUTE|TOUTES|TOUT|DOIT|MAIS|'
            'AVANT|APRÈS|PLUS|MOINS|CONFORME|INCOMPATIBLE|HORS|SPÉCIFICATION|DEUX|CE|CETTE|PAR|POUR|BATTERIE|ONDULEUR')

    def test_aucune_chaine_servie_n_insiste_en_capitales(self):
        mot = re.compile(rf'(?<![\w/_.{{-])(?:{self.MOTS})(?![\w/_}}-])')
        trouves = []
        for source in self.SOURCES:
            chemin = self.RACINE / source
            for fichier in ([chemin] if chemin.is_file() else sorted(chemin.glob('*.py'))):
                if fichier.name == 'en_mots.py':  # la table des anciens mots à redire
                    continue
                arbre = ast.parse(fichier.read_text(encoding='utf-8'))
                docs = {id(n.value) for n in ast.walk(arbre) if isinstance(n, ast.Expr)}
                for noeud in ast.walk(arbre):
                    if (isinstance(noeud, ast.Constant) and isinstance(noeud.value, str)
                            and id(noeud) not in docs and ' ' in noeud.value):
                        trouves += [f'{fichier.name}:{noeud.lineno} {m}' for m in mot.findall(noeud.value)]
        self.assertEqual(trouves, [])


if __name__ == '__main__':
    unittest.main()
