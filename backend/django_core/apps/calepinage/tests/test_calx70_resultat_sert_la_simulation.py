"""CALX70 — ``GET resultat/`` SERT la simulation, ou dit pourquoi il refuse.

L'incident que ce fichier ferme : une simulation écrite dans
``Calepinage.resultat`` et JAMAIS servie. ``services/electrique.py`` publiait
``production`` et ``pertes`` par littéral (``None`` / ``[]``) — l'écran
affichait donc « non simulé » alors que le calcul avait tourné.

Trois garanties, et elles comptent autant l'une que l'autre :

1. **fraîche, la simulation est SERVIE telle quelle** — ``production``,
   ``cascade`` et les dix autres blocs déclarés par CALX4
   (``contract_samples/calepinage_simulation.json``) ressortent à l'identique,
   et ``simule`` devient vrai parce que ``production.total.p50_kwh`` est un
   NOMBRE ;
2. **périmée, elle est REFUSÉE en le disant** — le document a changé depuis le
   calcul, donc chaque bloc vaut ``null``, ``simulation_perimee`` vaut vrai et
   le motif NOMME la péremption avec la date du calcul. Une production
   calculée sur un autre toit ne s'affiche jamais comme si elle décrivait
   celui-ci. SEULE EXCEPTION de type : ``pertes`` reste une LISTE (vide) —
   quatre lecteurs l'itèrent déjà comme telle (D-CALX 11) ;
3. **``enregistrer_entree`` n'efface AUCUN bloc de simulation** — les trois
   écritures persistantes du module fusionnent une clé dans le dictionnaire
   existant, et ce test l'exige (non-régression sur la fusion de clés).

Aucune base de données : le matériel est injecté (``materiel=``) et la
simulation est écrite À LA MAIN dans ``resultat`` (aucun service de simulation
n'existe encore — il arrive avec CALX5).

Run :
    python manage.py test \
        apps.calepinage.tests.test_calx70_resultat_sert_la_simulation -v2
"""
import copy
import json
import pathlib
from types import SimpleNamespace

from django.test import SimpleTestCase

from apps.calepinage.services.electrique import (
    BLOCS_SIMULATION, CLE_SIMULATION, enregistrer_entree, resultat_calepinage,
)
from apps.calepinage.services.fraicheur import avec_nature, nature_de_la_simulation
from apps.calepinage.tests._m0_en_attente import EN_ATTENTE_RESULTAT
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')
CONTRAT = json.loads(
    (ECHANTILLONS / 'calepinage_resultat.json').read_text(encoding='utf-8'))
SIMULATION = json.loads(
    (ECHANTILLONS / 'calepinage_simulation.json').read_text(encoding='utf-8'))

MODULE = {
    'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4, 'imp_a': 17.1,
    'pmax_wc': 710.0, 'temp_coeff_voc_pct_c': -0.27,
    'temp_coeff_pmax_pct_c': -0.35,
}
ONDULEUR = {
    'n_mppt': 2, 'mppt_v_min': 150.0, 'mppt_v_max': 800.0,
    'v_max_abs': 1000.0, 'i_max_mppt_a': 26.0, 'ac_kw': 10.0, 'phases': 3,
}
MATERIEL = {
    'module': MODULE, 'onduleur': ONDULEUR, 'optimiseur': None,
    'designations': {'module': 'Module d essai',
                     'onduleur': 'Onduleur d essai', 'optimiseur': ''},
    'absents': (),
}
LAYOUT = {
    'version': 2,
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [
        {'id': 'a', 'label': 'PAN-A',
         'geometry': {'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}},
        {'id': 'b', 'label': 'PAN-B',
         'geometry': {'count': 7, 'azimuthDeg': 90.0, 'tiltDeg': 15.0}},
    ],
}
#: LE MÊME toit, avec un module de plus sur le premier pan : l'empreinte des
#: entrées change, donc la simulation enregistrée ne décrit plus ce document.
LAYOUT_MODIFIE = copy.deepcopy(LAYOUT)
LAYOUT_MODIFIE['zones'][0]['geometry']['count'] = 13


class _Calepinage:
    """Le strict minimum que le service lit sur un pivot — aucun ORM."""

    def __init__(self, layout, resultat=None, pk=1):
        self.pk = pk
        self.roof_layout = layout
        self.resultat = resultat
        self.company = None
        self.enregistrements = []

    def save(self, update_fields=None):
        # Le service borne toujours son écriture ; on le CONSTATE ici plutôt
        # que de le supposer (règle #4 : aucun statut n'est touché).
        self.enregistrements.append(tuple(update_fields or ()))


def _document_simule(empreinte, *, calcule_le='2026-09-19T11:30:00Z'):
    """Le document qu'une simulation DÉPOSE dans ``Calepinage.resultat``.

    Les blocs viennent de l'échantillon committé par CALX4 : le test affirme
    LE CONTRAT, jamais des valeurs réinventées pour l'occasion.
    """
    depose = {CLE_SIMULATION: {
        'hash_entree': empreinte,
        'version_moteur': 'essai',
        'calcule_le': calcule_le,
        'duree_s': 12.4,
    }}
    for cle in BLOCS_SIMULATION:
        depose[cle] = copy.deepcopy(SIMULATION['exemple'][cle])
    # La série horaire est bien DANS le document (CALX4) : c'est justement ce
    # que ``GET resultat/`` ne recopie pas (D-CALX 14 — volume).
    depose['serie_horaire'] = copy.deepcopy(
        SIMULATION['exemple']['serie_horaire'])
    return depose


def _empreinte_du_document(layout):
    """L'empreinte que le serveur publie AUJOURD'HUI pour ce document."""
    return resultat_calepinage(_Calepinage(layout),
                               materiel=MATERIEL)['hash_entree']


class SimulationFraicheTest(SimpleTestCase):
    """Le calcul a tourné et le document n'a pas bougé : il est SERVI."""

    def setUp(self):
        self.empreinte = _empreinte_du_document(LAYOUT)
        self.calepinage = _Calepinage(
            LAYOUT, resultat=_document_simule(self.empreinte))
        self.resultat = resultat_calepinage(self.calepinage,
                                            materiel=MATERIEL)

    def test_la_production_annuelle_est_servie_et_non_nulle(self):
        attendu = SIMULATION['exemple']['production']['total']['p50_kwh']

        self.assertIsNotNone(self.resultat['production']['total']['p50_kwh'])
        self.assertEqual(self.resultat['production']['total']['p50_kwh'],
                         attendu)

    def test_la_cascade_de_pertes_est_servie_telle_quelle(self):
        self.assertEqual(self.resultat['cascade'],
                         SIMULATION['exemple']['cascade'])

    def test_les_douze_blocs_declares_par_calx4_sont_servis(self):
        for cle in BLOCS_SIMULATION:
            if cle == 'pertes':
                # ACAL127 — la liste plate vient des postes SAISIS du
                # calepinage, jamais d'une copie stockée dans ``resultat``.
                self.assertEqual(self.resultat[cle], [])
                continue
            self.assertEqual(self.resultat[cle],
                             SIMULATION['exemple'][cle],
                             f'le bloc « {cle} » n est pas servi tel quel.')

    def test_la_serie_horaire_n_est_pas_recopiee(self):
        # D-CALX 14 : elle reste servie par ``export-csv`` et le panneau
        # Séries — la recopier ici ferait voyager des milliers de points à
        # chaque ouverture d'écran.
        self.assertNotIn('serie_horaire', self.resultat)

    def test_simule_est_vrai_et_la_date_du_calcul_est_publiee(self):
        self.assertTrue(self.resultat['simule'])
        self.assertEqual(self.resultat['calcule_le'], '2026-09-19T11:30:00Z')
        self.assertFalse(self.resultat['simulation_perimee'])
        self.assertEqual(self.resultat['motif'], '')

    def test_panneaux_non_raccordes_sur_leur_cle(self):
        # Revue lot 6 (ACAL1623) — la phrase sur SA clé, quel que soit le rang
        # de la « borne haute » dans les avertissements ; null sans panneau
        # hors chaîne. Mutant : ne pas servir la clé ⇒ échec.
        attendu = CONTRAT['acal1623_non_raccordes']
        depose = copy.deepcopy(self.calepinage.resultat)
        depose['production']['hors_chaine'] = {'modules': 0, 'p50_kwh': None}
        self.assertIsNone(resultat_calepinage(
            _Calepinage(LAYOUT, resultat=depose),
            materiel=MATERIEL)['panneaux_non_raccordes'])
        depose['production']['hors_chaine'] = {'modules': 4, 'p50_kwh': None}
        depose['avertissements'] = list(attendu['avertissements'])
        servi = resultat_calepinage(_Calepinage(LAYOUT, resultat=depose),
                                    materiel=MATERIEL)
        self.assertEqual(servi['panneaux_non_raccordes'],
                         attendu['panneaux_non_raccordes'])
        self.assertNotEqual(servi['avertissements'][0],
                            servi['panneaux_non_raccordes']['phrase'])

    def test_aucun_avertissement_de_non_simulation(self):
        for message in self.resultat['avertissements']:
            self.assertNotIn("La production n'est pas encore calculée", message)

    def test_la_reponse_est_detachee_du_document_stocke(self):
        # Remanier la réponse ne doit JAMAIS remanier la base.
        self.resultat['production']['total']['p50_kwh'] = 1.0

        self.assertEqual(
            self.calepinage.resultat['production']['total']['p50_kwh'],
            SIMULATION['exemple']['production']['total']['p50_kwh'])

    def test_aucun_prix_dans_le_resultat_servi(self):
        rendu = json.dumps(self.resultat, ensure_ascii=False)

        for interdit in ('prix_achat', 'prix_vente', 'marge'):
            self.assertNotIn(interdit, rendu)


class SimulationPerimeeTest(SimpleTestCase):
    """Le document a changé depuis le calcul : les blocs sont REFUSÉS."""

    def setUp(self):
        # La simulation a été calculée sur LAYOUT ; le document d'aujourd'hui
        # porte un module de plus.
        self.calepinage = _Calepinage(
            LAYOUT_MODIFIE,
            resultat=_document_simule(_empreinte_du_document(LAYOUT)))
        self.resultat = resultat_calepinage(self.calepinage,
                                            materiel=MATERIEL)

    def test_chaque_bloc_vaut_null_sauf_la_liste_de_pertes(self):
        for cle in BLOCS_SIMULATION:
            if cle == 'pertes':
                continue
            self.assertIsNone(self.resultat[cle],
                              f'le bloc « {cle} » devrait être null.')

    def test_les_pertes_restent_une_liste_plate_vide(self):
        # D-CALX 11 : quatre lecteurs itèrent ``pertes`` — son TYPE ne change
        # pas avec sa fraîcheur (``note_calcul``, ``comparaison``,
        # ``export_csv``, ``DiagrammePertes``).
        self.assertIsInstance(self.resultat['pertes'], list)
        self.assertEqual(self.resultat['pertes'], [])

    def test_le_drapeau_et_le_motif_nomment_la_peremption(self):
        self.assertTrue(self.resultat['simulation_perimee'])
        self.assertEqual(
            self.resultat['motif'],
            'simulation périmée : le document ou un réglage de la société a '
            'changé depuis le calcul du 19/09/2026')

    def test_le_motif_ouvre_les_avertissements(self):
        self.assertEqual(self.resultat['avertissements'][0],
                         self.resultat['motif'])

    def test_une_simulation_perimee_ne_se_dit_pas_non_calculee(self):
        # Lot 50 (rejeu 19) — une simulation périmée A été calculée : elle se
        # dit périmée et datée, jamais « pas encore calculée » en plus.
        for message in (self.resultat['avertissements']
                        + CONTRAT['exemple_perime']['avertissements']):
            self.assertNotIn("production n'est pas encore calculée", message)

    def test_le_resultat_n_est_pas_declare_simule(self):
        self.assertFalse(self.resultat['simule'])
        self.assertIsNone(self.resultat['calcule_le'])

    def test_sans_date_enregistree_aucune_date_n_est_inventee(self):
        depose = _document_simule(_empreinte_du_document(LAYOUT),
                                  calcule_le=None)

        resultat = resultat_calepinage(
            _Calepinage(LAYOUT_MODIFIE, resultat=depose), materiel=MATERIEL)

        self.assertTrue(resultat['simulation_perimee'])
        self.assertEqual(
            resultat['motif'],
            'simulation périmée : le document ou un réglage de la société a '
            "changé depuis le calcul précédent, dont la date n'a pas été "
            'enregistrée')


class PeremptionParUnReglageSocieteTest(SimpleTestCase):
    """ACAL1647 — un réglage de la société changé depuis le calcul est DIT
    comme tel ; un document changé garde le motif d'aujourd'hui."""

    AVANT = {'simulation': {'albedo': {'valeur': 0.2, 'source': 'societe'}}}
    APRES = {'simulation': {'albedo': {'valeur': 0.3, 'source': 'societe'}}}

    def _servi(self, layout, reglages):
        from apps.calepinage.services.simulation import _reglages_utilises

        empreinte = resultat_calepinage(_Calepinage(LAYOUT), materiel=MATERIEL,
                                        reglages=self.AVANT)['hash_entree']
        depose = _document_simule(empreinte)
        depose[CLE_SIMULATION]['reglages_utilises'] = _reglages_utilises(
            self.AVANT)
        return resultat_calepinage(_Calepinage(layout, resultat=depose),
                                   materiel=MATERIEL, reglages=reglages)

    def test_reglage_change_le_motif_nomme_les_reglages(self):
        servi = self._servi(LAYOUT, self.APRES)
        self.assertTrue(servi['simulation_perimee'])
        self.assertEqual(servi['motif'],
                         'simulation périmée : un réglage de la société a '
                         'changé depuis le calcul du 19/09/2026')

    def test_document_change_le_motif_d_aujourd_hui(self):
        servi = self._servi(LAYOUT_MODIFIE, self.AVANT)
        self.assertTrue(servi['simulation_perimee'])
        self.assertEqual(servi['motif'],
                         'simulation périmée : le document ou un réglage de '
                         'la société a changé depuis le calcul du 19/09/2026')

    def test_norme_ou_grille_horaire_non_figees_ne_nomment_pas_le_document(self):
        # ``norme_electrique`` entre dans l'empreinte mais n'est PAS figée :
        # la trace ne prouve rien, la phrase nomme donc les deux côtés.
        avec_norme = dict(self.AVANT, norme_electrique={'x': {'valeur': 1}})
        servi = self._servi(LAYOUT, avec_norme)
        self.assertTrue(servi['simulation_perimee'])
        self.assertIn('le document ou un réglage de la société',
                      servi['motif'])

    def test_l_empreinte_d_un_dossier_fixe_est_inchangee(self):
        # Le motif est le SEUL changement d'ACAL1647 : l'empreinte d'un dossier
        # fixe (littéral relevé avant la correction) ne bouge pas — ni avec
        # ACAL921 (face unique) : ce dossier n'a que des pans de toit.
        empreinte = resultat_calepinage(
            _Calepinage(LAYOUT), materiel=MATERIEL,
            reglages=self.AVANT)['hash_entree']
        self.assertEqual(
            empreinte,
            '394cdd83e85290aaed8afc9ccfe14bae358a804da7d2fcb4e67041bba6dace6e')

    def test_memes_reglages_meme_document_rien_n_est_perime(self):
        self.assertFalse(self._servi(LAYOUT, self.AVANT)['simulation_perimee'])


class AucuneSimulationTest(SimpleTestCase):
    """Rien n'a jamais été calculé : le comportement d'hier est intact."""

    def setUp(self):
        self.resultat = resultat_calepinage(_Calepinage(LAYOUT),
                                            materiel=MATERIEL)

    def test_la_pose_reste_chiffree_et_la_production_nulle(self):
        # La POSE est un fait : kWc et modules restent des nombres. La
        # production, elle, n'a pas été lancée — jamais un 0.
        self.assertEqual(self.resultat['pose']['total_modules'], 19)
        self.assertIsNotNone(self.resultat['production']['total']['kwc'])
        self.assertIsNone(self.resultat['production']['total']['p50_kwh'])
        self.assertEqual(self.resultat['production']['mensuel'], [])
        self.assertEqual(self.resultat['pertes'], [])

    def test_les_blocs_neufs_sont_presents_et_nuls(self):
        for cle in BLOCS_SIMULATION:
            self.assertIn(cle, self.resultat)
            if cle in ('production', 'pertes'):
                continue
            self.assertIsNone(self.resultat[cle])

    def test_rien_n_est_declare_perime(self):
        self.assertFalse(self.resultat['simule'])
        self.assertFalse(self.resultat['simulation_perimee'])
        self.assertEqual(self.resultat['motif'], '')
        self.assertIsNone(self.resultat['calcule_le'])
        self.assertTrue(any("La production n'est pas encore calculée" in message
                            for message in self.resultat['avertissements']))

    def test_une_simulation_sans_empreinte_ne_compte_pas(self):
        # Un en-tête de simulation sans ``hash_entree`` ne prouve RIEN : on ne
        # peut pas dire si le document a bougé, donc on ne sert pas ses blocs.
        depose = _document_simule('')

        resultat = resultat_calepinage(
            _Calepinage(LAYOUT, resultat=depose), materiel=MATERIEL)

        self.assertFalse(resultat['simule'])
        self.assertFalse(resultat['simulation_perimee'])
        self.assertIsNone(resultat['production']['total']['p50_kwh'])


class EnregistrerEntreeNEffaceRienTest(SimpleTestCase):
    """Non-régression : la fusion de clés préserve la simulation."""

    def test_aucun_bloc_de_simulation_n_est_efface(self):
        empreinte = _empreinte_du_document(LAYOUT)
        calepinage = _Calepinage(LAYOUT, resultat=_document_simule(empreinte))
        avant = copy.deepcopy(calepinage.resultat)

        enregistrer_entree(calepinage, {'dc_m': 42.0})

        for cle in list(BLOCS_SIMULATION) + [CLE_SIMULATION, 'serie_horaire']:
            self.assertEqual(calepinage.resultat[cle], avant[cle],
                             f'« {cle} » a été effacé par enregistrer_entree.')
        self.assertEqual(calepinage.resultat['entree_electrique']['dc_m'],
                         42.0)
        self.assertEqual(calepinage.enregistrements,
                         [('resultat', 'updated_at')])

    def test_la_simulation_reste_servie_apres_une_saisie_neutre(self):
        # ACAL48 — l'exigence de marché (bornes du ratio DC/AC imposées par
        # le CPS) borne une ALERTE, aucune étape de la simulation ne la lit :
        # elle n'entre pas dans l'empreinte de simulation, donc elle ne
        # périme rien.
        empreinte = _empreinte_du_document(LAYOUT)
        calepinage = _Calepinage(LAYOUT, resultat=_document_simule(empreinte))

        enregistrer_entree(calepinage, {'exigence_marche': {
            'ratio_dc_ac_max': 1.3, 'reference': 'CPS du dossier'}})
        resultat = resultat_calepinage(calepinage, materiel=MATERIEL)

        self.assertTrue(resultat['simule'])
        self.assertFalse(resultat['simulation_perimee'])
        self.assertEqual(resultat['production'],
                         SIMULATION['exemple']['production'])

    def test_le_cheminement_perime_la_simulation(self):
        # ACAL48 (D-ACAL-21) — le cheminement mesure les câbles, donc les
        # pertes ohmiques : il ENTRE dans l'empreinte de simulation (il ne
        # comptait pas dans l'empreinte d'affectation d'avant).
        empreinte = _empreinte_du_document(LAYOUT)
        calepinage = _Calepinage(LAYOUT, resultat=_document_simule(empreinte))

        enregistrer_entree(calepinage, {'cheminement': 'chemin de câbles'})
        resultat = resultat_calepinage(calepinage, materiel=MATERIEL)

        self.assertTrue(resultat['simulation_perimee'])
        self.assertIsNone(resultat['production'])

    def test_l_entete_de_simulation_est_servi(self):
        # ACAL48 — ``simulation`` (empreinte, version, réglages figés) est
        # servi, frais comme périmé.
        empreinte = _empreinte_du_document(LAYOUT)
        calepinage = _Calepinage(LAYOUT, resultat=_document_simule(empreinte))

        servi = resultat_calepinage(calepinage, materiel=MATERIEL)

        self.assertEqual(servi[CLE_SIMULATION]['hash_entree'], empreinte)
        self.assertEqual(servi[CLE_SIMULATION]['calcule_le'],
                         '2026-09-19T11:30:00Z')
        self.assertEqual(servi[CLE_SIMULATION]['reglages_utilises'], {})

    def test_une_saisie_qui_entre_dans_l_empreinte_perime_la_simulation(self):
        # ``dc_m``, elle, EST une entrée du calcul (``_options_entree``) :
        # allonger la liaison change les pertes, donc la simulation d'avant ne
        # décrit plus ce dossier. Les blocs sont CONSERVÉS en base — seule
        # leur publication est refusée, avec son motif.
        empreinte = _empreinte_du_document(LAYOUT)
        calepinage = _Calepinage(LAYOUT, resultat=_document_simule(empreinte))

        enregistrer_entree(calepinage, {'dc_m': 42.0})
        resultat = resultat_calepinage(calepinage, materiel=MATERIEL)

        self.assertTrue(resultat['simulation_perimee'])
        self.assertIsNone(resultat['production'])
        self.assertEqual(calepinage.resultat['production'],
                         SIMULATION['exemple']['production'])


class ContratPartageTest(SimpleTestCase):
    """L'échantillon committé décrit bien ce que le serveur sert.

    Le contrôle est à SENS UNIQUE (« toute clé promise est servie ») : ce
    `resultat` sert DÉJÀ des clés que l'échantillon n'énumère pas (les blocs
    électriques CAL127-134), un écart antérieur à CALX70 que cette tâche ne
    referme pas.
    """

    def _servi(self, calepinage):
        # R104-3 — ``production_nature`` est posée par la VUE (``avec_nature``), jamais par le résultat que
        # les documents impriment et empreintent (``empreinte_livrable``).
        return set(avec_nature(resultat_calepinage(calepinage, materiel=MATERIEL)))

    def test_les_cles_promises_par_chaque_etat_sont_servies(self):
        etats = {
            'exemple': _Calepinage(
                LAYOUT, resultat=_document_simule(
                    _empreinte_du_document(LAYOUT))),
            'exemple_perime': _Calepinage(
                LAYOUT_MODIFIE, resultat=_document_simule(
                    _empreinte_du_document(LAYOUT))),
            'exemple_vide': _Calepinage(LAYOUT),
        }
        # ACAL8 (M0) a posé ces clés racine avant leurs producteurs.
        en_attente = {cle for cle in EN_ATTENTE_RESULTAT if '.' not in cle}
        for etat, calepinage in etats.items():
            servi = self._servi(calepinage)
            self.assertEqual(sorted(en_attente & servi), [],
                             'clés désormais servies : retirer leur entrée '
                             'de EN_ATTENTE_RESULTAT.')
            manquantes = sorted(set(CONTRAT[etat]) - en_attente - servi)
            self.assertEqual(
                manquantes, [],
                f'{etat} : le serveur ne sert PAS la ou les clés '
                f'{manquantes} que l échantillon promet.')

    def test_l_echantillon_declare_les_douze_blocs_et_leurs_drapeaux(self):
        for etat in ('exemple', 'exemple_perime', 'exemple_vide'):
            for cle in list(BLOCS_SIMULATION) + ['simulation_perimee',
                                                 'motif']:
                self.assertIn(cle, CONTRAT[etat],
                              f'{etat} : « {cle} » absent de l échantillon.')

    def test_l_etat_perime_de_l_echantillon_est_coherent(self):
        perime = CONTRAT['exemple_perime']

        self.assertTrue(perime['simulation_perimee'])
        self.assertFalse(perime['simule'])
        self.assertIsNone(perime['production'])
        self.assertEqual(perime['pertes'], [])
        self.assertIn('simulation périmée', perime['motif'])

    def test_l_echantillon_ne_promet_pas_la_serie_horaire(self):
        for etat in ('exemple', 'exemple_perime', 'exemple_vide'):
            self.assertNotIn('serie_horaire', CONTRAT[etat])


class NatureDeLaSimulationTest(SimpleTestCase):
    """R104-3 — une seule fonction dit la fraîcheur, avec un seul vocabulaire, pour la liste et pour
    ``GET resultat/`` : un même dossier n'est jamais dit à jour d'un côté et périmé de l'autre."""

    def _servi(self, layout, resultat):
        return avec_nature(resultat_calepinage(_Calepinage(layout, resultat=resultat), materiel=MATERIEL))

    def test_a_jour_perimee_et_jamais_simulee(self):
        range_ = _document_simule(_empreinte_du_document(LAYOUT))
        for layout, resultat, nature, etat in (
                (LAYOUT, range_, 'simulation_a_jour', 'exemple'),
                (LAYOUT_MODIFIE, range_, 'simulation_perimee', 'exemple_perime'),
                (LAYOUT, None, None, 'exemple_vide')):
            with self.subTest(etat=etat):
                self.assertEqual(self._servi(layout, resultat)['production_nature'], nature)
                self.assertEqual(CONTRAT[etat]['production_nature'], nature)

    def test_batterie_du_devis_changee_simulee_mais_perimee(self):
        """P94-02 — les blocs restent servis (``simule`` vrai) : la nature reste « périmée »."""
        from unittest import mock

        from apps.calepinage.services.batterie_du_devis import MOTIF_BATTERIE_DU_DEVIS_CHANGEE

        with mock.patch('apps.calepinage.services.simulation.motif_resultat_a_relancer',
                        return_value=MOTIF_BATTERIE_DU_DEVIS_CHANGEE):
            servi = self._servi(LAYOUT, _document_simule(_empreinte_du_document(LAYOUT)))

        self.assertTrue(servi['simule'])
        self.assertTrue(servi['simulation_perimee'])
        self.assertEqual(servi['production_nature'], 'simulation_perimee')

    def test_le_resultat_des_documents_ne_porte_pas_la_cle(self):
        """Une clé neuve dans ``resultat_calepinage`` changerait l'empreinte de chaque document déjà remis."""
        self.assertNotIn('production_nature', resultat_calepinage(_Calepinage(LAYOUT), materiel=MATERIEL))

    def test_la_liste_ne_dit_jamais_a_jour(self):
        self.assertEqual(nature_de_la_simulation(energie=True, contredite=False), 'simulation_non_verifiee')
        self.assertEqual(nature_de_la_simulation(energie=True, contredite=True), 'simulation_perimee')
        self.assertIsNone(nature_de_la_simulation(energie=False, contredite=False))


class ConsommationARenseignerTest(SimpleTestCase):
    """R104-4 / R104-6 — part de la consommation non servie : le serveur dit pourquoi et quel champ la débloque."""

    def _servie(self, *, lead=None, motif=None, **servi):
        from unittest import mock

        from apps.calepinage.services.autoconsommation import MOTIF_SANS_COURBE
        from apps.calepinage.services.suppositions import avec_consommation_a_renseigner

        calepinage = _Calepinage(LAYOUT)
        calepinage.lead_id = 1742 if lead else None
        servi = dict({'simule': True, 'consommation': None, 'autoconsommation': {
            'taux_couverture': None, 'motif_absence': motif or MOTIF_SANS_COURBE}}, **servi)
        with mock.patch('apps.calepinage.services.consommation._lire_lead', return_value=lead), \
                mock.patch('apps.calepinage.services.consommation._kwh_declares_du_lead', return_value=None):
            rendu = avec_consommation_a_renseigner(servi, calepinage)
        self.assertEqual(rendu['autoconsommation'], servi['autoconsommation'])  # le motif existant reste tel quel
        return rendu.get('consommation_a_renseigner')

    def test_consommation_inconnue_le_champ_de_la_fiche_et_sa_cible(self):
        self.assertEqual(self._servie(lead=SimpleNamespace(facture_hiver=None)), CONTRAT['consommation_a_renseigner'])

    def test_sans_lead_l_endroit_de_l_atelier_sans_lien_invente(self):
        self.assertEqual(self._servie(), CONTRAT['consommation_a_renseigner_sans_lead'])

    def test_facture_connue_mais_non_convertie_jamais_redemandee(self):
        servie = self._servie(lead=SimpleNamespace(facture_hiver=900))
        self.assertEqual(servie['champ'], 'fiche du lead : consommation mensuelle déclarée (kWh)')
        self.assertNotIn('ne donne ni facture', servie['raison'])
        # R104-4 — la cible vise le champ NOMMÉ, jamais la facture déjà saisie.
        self.assertEqual(servie['cible'], {'lead': 1742, 'champ': 'conso_mensuelle_kwh'})
        self.assertEqual(servie, CONTRAT['consommation_a_renseigner_fiche_non_lue'])

    def test_suppose_la_cible_vise_le_champ_nomme(self):
        """Relecture R104-4 — « ce qui est supposé » : kWh déclarés nommés → la cible SERVIE ouvre ce champ, pas
        la facture. EMPREINTE-CIBLE : le service (haché par l'empreinte des documents) garde la cible d'origine."""
        from unittest import mock

        from apps.calepinage.services import consommation, suppositions

        calepinage = SimpleNamespace(lead_id=1742, company=None)
        for champ, lue in ((consommation.CHAMP_KWH_DECLARE, 'conso_mensuelle_kwh'), ("facture d'hiver", 'facture')):
            with mock.patch.object(consommation, '_lire_lead', return_value=SimpleNamespace()), \
                    mock.patch.object(consommation, 'champ_facture_du_lead', return_value=champ):
                entree, = suppositions.supposition_conso_du_lead({'courbe_origine': 'facture_lead'}, calepinage)
            self.assertEqual(entree['cible'], {'lead': 1742, 'champ': 'facture'}, champ)
            servie, = suppositions.avec_phrases_justes({'suppose': [entree]}, calepinage)['suppose']
            self.assertEqual(servie, dict(entree, cible={'lead': 1742, 'champ': lue}), champ)

    def test_documents_lit_l_hypothese_de_consommation_dans_suppose(self):
        """DOC-HYPOTHESES — Documents lit ``suppose[]`` comme Résultats ; pour information, sans retenir le dossier."""
        from apps.calepinage.services.pret_a_envoyer import _hypotheses_conso
        from apps.calepinage.services.suppositions import supposition_conso_du_lead

        entree, = supposition_conso_du_lead({'courbe_origine': 'facture_lead', 'total_base_kwh': 9600.0},
                                            SimpleNamespace(lead_id=None, company=None))
        controle = _hypotheses_conso([{'code': 'allee_par_defaut', 'libelle': 'allée'}, entree])
        self.assertEqual((controle['etat'], controle['valeur_texte'], controle['cause']),
                         ('info', '1 hypothèse à confirmer', entree['libelle']))
        self.assertEqual(_hypotheses_conso([{'code': 'allee_par_defaut'}])['valeur_texte'], 'Aucune hypothèse servie')

    def test_rien_a_renseigner_la_raison_seule(self):
        from apps.calepinage.services.etapes.autoconsommation import MOTIF_HORS_RESEAU, MOTIF_SANS_PRODUCTION

        self.assertEqual(self._servie(lead=SimpleNamespace(facture_hiver=None), motif=MOTIF_HORS_RESEAU),
                         CONTRAT['consommation_a_renseigner_hors_reseau'])
        connue = {'consommation': {'total_kwh': 4200.0}}
        for servie in (self._servie(motif=MOTIF_SANS_PRODUCTION, **connue), self._servie(autoconsommation=None),
                       self._servie(motif='Série au pas de 15 min.', **connue)):
            self.assertTrue(servie['raison'])
            self.assertEqual((servie['champ'], servie['cible']), (None, None))

    def test_part_servie_ou_jamais_simule_cle_absente(self):
        self.assertIsNone(self._servie(autoconsommation={'taux_couverture': 0.0}))
        self.assertIsNone(self._servie(simule=False))
        self.assertNotIn('consommation_a_renseigner', resultat_calepinage(_Calepinage(LAYOUT), materiel=MATERIEL))


class PartDeLaConsommationTest(SimpleTestCase):
    """Lot 90 — « 99 % de votre consommation » pour 4 718 kWh autoconsommés sur 5 856 : la part servie est celle des
    énergies de la simulation, le taux de la conception reste sous son nom."""

    def _servie(self, **bloc):
        from apps.calepinage.services.suppositions import avec_part_de_la_consommation

        servi = {'autoconsommation': dict(CONTRAT['part_consommation']['autoconsommation'], **bloc)}
        for cle in ('part_consommation', 'part_definition'):
            if cle not in bloc:
                servi['autoconsommation'].pop(cle)
        return avec_part_de_la_consommation(servi)['autoconsommation']

    def test_la_part_est_autoconsomme_sur_consomme(self):
        bloc = self._servie()
        self.assertEqual(bloc, CONTRAT['part_consommation']['autoconsommation'])
        self.assertEqual((bloc['taux_couverture'], round(100 * bloc['part_consommation'])), (0.9865, 81))

    def test_absente_sans_energies_ou_quand_le_taux_servi_est_deja_celui_de_la_pose(self):
        for bloc in ({'energie': None}, {'taux_source': 'pose'}, {'taux_source': 'autre_installation'},
                     {'energie': {'autoconsomme_kwh': 0.0, 'production_kwh': 1.0, 'consommation_kwh': 0.0}}):
            self.assertNotIn('part_consommation', self._servie(**bloc), bloc)


class SupposeServiParResultatTest(SimpleTestCase):
    """ACAL980 — ``suppose`` tel que ``resultat_calepinage`` le SERT (fiche
    réelle, réglages société lus par le service), pas ``liste_des_suppositions``
    appelée à la main."""

    def _suppose(self, materiel, societe):
        from unittest import mock

        with mock.patch(
                'apps.calepinage.services.electrique.parametres_societe',
                return_value=societe):
            return resultat_calepinage(
                _Calepinage(LAYOUT), materiel=materiel)['suppose']

    def test_acal980_fiche_incomplete_sans_allee_sert_les_deux_replis(self):
        from core.calepinage.types import Parametres

        suppose = self._suppose({**MATERIEL, 'onduleur': {}}, {})
        self.assertEqual([s['code'] for s in suppose],
                         ['longueur_chaine_dossier', 'allee_par_defaut'])
        self.assertEqual(
            suppose[1]['valeur'],
            Parametres.__dataclass_fields__['allee_m'].default)
        self.assertIn('0,60 m', suppose[1]['libelle'])
        for repli in suppose:
            self.assertEqual(sorted(repli),
                             ['champ', 'cible', 'code', 'libelle', 'valeur'])

    def test_acal980_fiche_complete_et_allee_reglee_sert_une_liste_vide(self):
        suppose = self._suppose(
            MATERIEL, {'degagements': {'allee_technique_m': 0.8}})
        self.assertEqual(suppose, [])


# ── ACAL447 — « simulation périmée » juste après un calcul terminé ──────────
#: Un champ au sol SEUL : aucune zone de toit, une surface de pose.
SURFACE_SOL = {
    'id': 'sol-1', 'kind': 'sol', 'label': 'Champ nord',
    'contourM': [[0, 0], [20, 0], [20, 10], [0, 10]],
    'moduleWc': 550,
    'engine': {'modules': 24, 'tables': [
        {'x0': 1, 'y0': 1, 'x1': 19, 'y1': 3},
        {'x0': 1, 'y0': 5, 'x1': 19, 'y1': 7},
    ]},
}
CHAMP_AU_SOL = {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898},
                'poseSurfaces': [SURFACE_SOL], 'panelWatt': 550}
#: Le même champ, rangées orientées (la face entre dans l'empreinte).
SOL_ORIENTE = copy.deepcopy(CHAMP_AU_SOL)
SOL_ORIENTE['poseSurfaces'][0]['rowAzimuthDeg'] = 180.0
#: Un toit ET un champ au sol.
TOIT_ET_SOL = {**copy.deepcopy(LAYOUT),
               'poseSurfaces': [copy.deepcopy(SURFACE_SOL)]}
POSES_ACAL447 = (('toit seul', LAYOUT), ('sol seul', CHAMP_AU_SOL),
                 ('sol orienté', SOL_ORIENTE), ('toit et sol', TOIT_ET_SOL))
CALCULE_ACAL447 = '2026-12-21T10:00:00Z'


def _aller_retour_base(valeur):
    """Ce que la colonne JSON rend à la relecture (tuples → listes…)."""
    return json.loads(json.dumps(valeur))


def _simulation_rangee(layout, *, materiel=MATERIEL):
    """L'en-tête que ``simuler_calepinage`` range, bâti par le CHEMIN
    D'ÉCRITURE (``construire_contexte``), jamais par le lecteur."""
    from apps.calepinage.services.simulation import construire_contexte

    _contexte, meta = construire_contexte(
        _Calepinage(copy.deepcopy(layout)), materiel=copy.deepcopy(materiel))
    depose = _document_simule(meta['hash_entree'], calcule_le=CALCULE_ACAL447)
    depose[CLE_SIMULATION]['parties'] = dict(meta['parties_empreinte'])
    return _aller_retour_base(depose)


def _relire(layout, resultat, **kwargs):
    kwargs.setdefault('materiel', MATERIEL)
    return resultat_calepinage(
        _Calepinage(_aller_retour_base(layout), resultat=resultat), **kwargs)


class JamaisSimuleNeCiteAucunCalculTest(SimpleTestCase):
    """ACAL447 (a) — jamais simulé : ni « périmée », ni « depuis le calcul »."""

    def test_aucun_resultat_ni_en_tete_sans_empreinte(self):
        for nom, layout in POSES_ACAL447:
            for resultat in (None, {}, {CLE_SIMULATION: {}},
                             {CLE_SIMULATION: {'calcule_le': CALCULE_ACAL447}}):
                with self.subTest(pose=nom, resultat=resultat):
                    relu = _relire(layout, resultat)
                    self.assertIs(relu['simulation_perimee'], False)
                    self.assertNotIn('calcul du', relu['motif'])
                    self.assertNotIn('périmée', relu['motif'])
                    self.assertIsNone(relu['calcule_le'])


class RelectureApresCalculSansChangementTest(SimpleTestCase):
    """ACAL447 (b) — l'empreinte rangée par le chemin d'ÉCRITURE égale celle
    que la relecture recalcule, sol seul et toit + sol compris."""

    def test_rien_ne_bouge_la_simulation_est_servie(self):
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                relu = _relire(layout, _simulation_rangee(layout))
                self.assertIs(relu['simulation_perimee'], False, relu['motif'])
                self.assertEqual(relu['motif'], '')
                self.assertEqual(relu['calcule_le'], CALCULE_ACAL447)

    def test_l_ordre_des_cles_du_document_ne_compte_pas(self):
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                renverse = json.loads(json.dumps(layout),
                                      object_pairs_hook=lambda paires:
                                      dict(reversed(paires)))
                relu = _relire(renverse, _simulation_rangee(layout))
                self.assertIs(relu['simulation_perimee'], False, relu['motif'])

    def test_toute_cle_de_l_empreinte_est_rangee_dans_une_partie_nommee(self):
        from apps.calepinage.services.simulation import (
            PARTIE_AUTRE, _parties_de_la_charge)

        vide = _parties_de_la_charge({})[PARTIE_AUTRE[0]]
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                parties = _simulation_rangee(layout)[CLE_SIMULATION]['parties']
                self.assertEqual(parties[PARTIE_AUTRE[0]], vide)


class PeremptionDitCeQuiAChangeTest(SimpleTestCase):
    """ACAL447 (c) — un vrai changement périme, et le motif dit QUOI."""

    def test_un_module_de_plus_au_sol_nomme_le_plan_de_pose(self):
        plus_un = copy.deepcopy(CHAMP_AU_SOL)
        plus_un['poseSurfaces'][0]['engine']['modules'] = 25
        relu = _relire(plus_un, _simulation_rangee(CHAMP_AU_SOL))
        self.assertIs(relu['simulation_perimee'], True)
        self.assertEqual(relu['motif'], 'simulation périmée : le plan de pose '
                         'a changé depuis le calcul du 21/12/2026')

    def test_un_autre_onduleur_nomme_le_materiel(self):
        autre = copy.deepcopy(MATERIEL)
        autre['onduleur']['ac_kw'] = 8.0
        relu = _relire(TOIT_ET_SOL, _simulation_rangee(TOIT_ET_SOL),
                       materiel=autre)
        self.assertIs(relu['simulation_perimee'], True)
        self.assertEqual(relu['motif'], 'simulation périmée : le matériel '
                         'a changé depuis le calcul du 21/12/2026')

    def test_pose_et_materiel_changes_sont_nommes_ensemble(self):
        autre = copy.deepcopy(MATERIEL)
        autre['onduleur']['ac_kw'] = 8.0
        relu = _relire(LAYOUT_MODIFIE, _simulation_rangee(LAYOUT),
                       materiel=autre)
        self.assertEqual(relu['motif'], 'simulation périmée : le plan de pose '
                         'et le matériel ont changé depuis le calcul du '
                         '21/12/2026')

    def test_un_reglage_societe_simule_nomme_le_reglage(self):
        from apps.calepinage.services.electrique import parametres_societe

        reglages = copy.deepcopy(parametres_societe(_Calepinage(LAYOUT)))
        reglages['simulation'] = {**(reglages.get('simulation') or {}),
                                  'albedo': 0.31}
        relu = _relire(LAYOUT, _simulation_rangee(LAYOUT), reglages=reglages)
        self.assertIs(relu['simulation_perimee'], True)
        self.assertEqual(relu['motif'], 'simulation périmée : un réglage de la '
                         'société a changé depuis le calcul du 21/12/2026')


class AccordDuVerbeDeLaPeremptionTest(SimpleTestCase):
    """Lot 69 (perimee-cause) — le verbe s'accorde au libellé : « les saisies électriques ONT changé »,
    jamais « a changé » parce qu'une seule partie a bougé. Chaque libellé de la table est écrit ici."""

    ATTENDU = {
        'pose': 'le plan de pose a changé',
        'materiel': 'le matériel a changé',
        'electrique': 'les saisies électriques ont changé',
        'pertes': 'les pertes saisies ont changé',
        'reglages': 'un réglage de la société a changé',
        'site': 'le site ou la météo a changé',
        'consommation': 'la facture du lead a changé',
        'version': 'la version du calcul a changé',
        'autre': 'une autre donnée du calcul a changé',
    }

    def _motif(self, changees):
        from apps.calepinage.services.electrique import _motif_perimee

        rangees = {partie: 'avant' for partie in self.ATTENDU}
        actuelles = {partie: 'apres' if partie in changees else 'avant' for partie in self.ATTENDU}
        return _motif_perimee({'calcule_le': CALCULE_ACAL447, 'parties': rangees}, None, lambda: actuelles)

    def test_la_table_entiere_est_couverte(self):
        from apps.calepinage.services.simulation import PARTIE_AUTRE, PARTIES_EMPREINTE

        self.assertEqual(set(self.ATTENDU), {partie for partie, _cles, _libelle in PARTIES_EMPREINTE}
                         | {PARTIE_AUTRE[0]})

    def test_une_partie_seule_accorde_son_verbe(self):
        for partie, debut in self.ATTENDU.items():
            with self.subTest(partie=partie):
                self.assertEqual(self._motif({partie}),
                                 'simulation périmée : ' + debut + ' depuis le calcul du 21/12/2026')

    def test_plusieurs_parties_sont_au_pluriel(self):
        for changees, noms in (
                ({'pose', 'materiel'}, 'le plan de pose et le matériel'),
                ({'materiel', 'electrique'}, 'le matériel et les saisies électriques'),
                ({'electrique', 'pertes', 'site'},
                 'les saisies électriques, les pertes saisies et le site ou la météo')):
            with self.subTest(changees=sorted(changees)):
                self.assertEqual(self._motif(changees), 'simulation périmée : ' + noms
                                 + ' ont changé depuis le calcul du 21/12/2026')


class DimensionnementDePompageNePerimeRienTest(SimpleTestCase):
    """Lot 69 (perimee-cause) — enregistrer un dimensionnement de pompage (``resultat['pompage_dernier']``,
    ``views/pompage.py::_enregistrer_dernier``) ne change pas l'empreinte de la simulation : aucune de ses
    parties ne lit cette clé, les saisies électriques (``entree_electrique``) restent celles du calcul."""

    def test_enregistrer_un_dimensionnement_de_pompage_ne_change_pas_l_empreinte(self):
        from apps.calepinage.services.resultat import modifier_resultat
        from apps.calepinage.services.simulation import construire_contexte
        from apps.calepinage.views.pompage import CLE_POMPAGE_DERNIER

        entree = {'dc_m': 12, 'phases': 3}
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                _contexte, meta = construire_contexte(
                    _Calepinage(copy.deepcopy(layout), resultat={'entree_electrique': dict(entree)}),
                    materiel=copy.deepcopy(MATERIEL))
                depose = _document_simule(meta['hash_entree'], calcule_le=CALCULE_ACAL447)
                depose[CLE_SIMULATION]['parties'] = dict(meta['parties_empreinte'])
                pivot = _Calepinage(_aller_retour_base(layout),
                                    resultat=_aller_retour_base({'entree_electrique': dict(entree), **depose}))
                modifier_resultat(pivot, lambda resultat: resultat.__setitem__(CLE_POMPAGE_DERNIER, {
                    'hmt': 40.0, 'enregistre_le': '2026-12-21T11:00:00+00:00'}))
                self.assertIn(CLE_POMPAGE_DERNIER, pivot.resultat)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertIs(relu['simulation_perimee'], False, relu['motif'])
                self.assertEqual(relu['motif'], '')


class ModuleSuiviParLaPoseNommeSaCauseTest(SimpleTestCase):
    """Lot 69 (perimee-source) — le seul écrivain NON geste d'une clé saisie qui change l'empreinte après
    une simulation : ``suivi_module_pose.suivre_le_module_pose`` (enregistrement d'une conception) réécrit
    ``entree_electrique.module_produit``. La péremption est réelle (le module calculé n'est plus posé) mais
    ce n'est pas une saisie : le motif dit « le module de la pose a changé », jamais « les saisies
    électriques ». Une vraie saisie électrique périme toujours, et le dit."""

    ENTREE = {'dc_m': 12, 'phases': 3, 'module_produit': 710}

    def _pivot_simule(self, layout):
        from apps.calepinage.services.simulation import construire_contexte

        _contexte, meta = construire_contexte(
            _Calepinage(copy.deepcopy(layout), resultat={'entree_electrique': dict(self.ENTREE)}),
            materiel=copy.deepcopy(MATERIEL))
        depose = _document_simule(meta['hash_entree'], calcule_le=CALCULE_ACAL447)
        depose[CLE_SIMULATION]['parties'] = dict(meta['parties_empreinte'])
        return _Calepinage(_aller_retour_base(layout),
                           resultat=_aller_retour_base({'entree_electrique': dict(self.ENTREE), **depose}))

    def _suivre(self, pivot, layout):
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services import suivi_module_pose

        with mock.patch.object(suivi_module_pose, '_module_a_suivre', return_value=715), \
                mock.patch.object(suivi_module_pose, '_produit', return_value=SimpleNamespace(pk=715)), \
                mock.patch('apps.calepinage.services.electrique._designation', return_value='Module'), \
                mock.patch('apps.calepinage.services.journal.journaliser_module_suivi'):
            self.assertEqual(suivi_module_pose.suivre_le_module_pose(pivot, layout),
                             {'ancien': 710, 'nouveau': 715})
        self.assertEqual(pivot.resultat['entree_electrique']['module_produit'], 715)

    def _saisir(self, pivot, **valeurs):
        from apps.calepinage.services.resultat import modifier_resultat

        modifier_resultat(pivot, lambda resultat: resultat.__setitem__(
            'entree_electrique', dict(resultat['entree_electrique'], **valeurs)))

    def test_le_module_suivi_par_la_pose_est_nomme(self):
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                pivot = self._pivot_simule(layout)
                self._suivre(pivot, layout)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertIs(relu['simulation_perimee'], True)
                self.assertEqual(relu['motif'], 'simulation périmée : le module de la pose a changé '
                                                'depuis le calcul du 21/12/2026')

    def test_une_vraie_saisie_electrique_perime_toujours_et_le_dit(self):
        attendu = 'simulation périmée : les saisies électriques ont changé depuis le calcul du 21/12/2026'
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom, cas='module saisi'):
                pivot = self._pivot_simule(layout)
                self._saisir(pivot, module_produit=715)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertIs(relu['simulation_perimee'], True)
                self.assertEqual(relu['motif'], attendu)
            with self.subTest(pose=nom, cas='longueur saisie'):
                pivot = self._pivot_simule(layout)
                self._saisir(pivot, dc_m=20)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertEqual(relu['motif'], attendu)
            with self.subTest(pose=nom, cas='module resaisi après le suivi'):
                pivot = self._pivot_simule(layout)
                self._suivre(pivot, layout)
                self._saisir(pivot, module_produit=720)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertEqual(relu['motif'], attendu)
            with self.subTest(pose=nom, cas='saisie après le suivi'):
                pivot = self._pivot_simule(layout)
                self._suivre(pivot, layout)
                self._saisir(pivot, dc_m=20)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertEqual(relu['motif'], 'simulation périmée : le module de la pose et les saisies '
                                                'électriques ont changé depuis le calcul du 21/12/2026')

    def test_le_materiel_qui_suit_le_module_n_est_pas_blame(self):
        """Lot 69 (perimee-variantes) — en production le matériel est RÉSOLU depuis ``module_produit``
        (``_entrees_de_simulation`` → ``resoudre_materiel``, aucun ``materiel=`` injecté) : après un suivi,
        la partie « le matériel » change AUSSI, du seul fait du module suivi. Le motif ne la blâme pas ;
        une vraie saisie après le suivi reste dite."""
        from unittest import mock

        def _resoudre(company, entree, *, calepinage=None):
            materiel = copy.deepcopy(MATERIEL)
            if str((entree or {}).get('module_produit')) != '710':
                materiel['module'] = dict(MODULE, pmax_wc=715.0)
                materiel['designations']['module'] = 'Module 715'
            return materiel

        for nom, layout in POSES_ACAL447:
            for cas, saisie, attendu in (
                    ('suivi seul', {}, 'le module de la pose a changé'),
                    ('saisie après le suivi', {'dc_m': 20},
                     'le module de la pose et les saisies électriques ont changé')):
                with self.subTest(pose=nom, cas=cas):
                    pivot = self._pivot_simule(layout)
                    self._suivre(pivot, layout)
                    if saisie:
                        self._saisir(pivot, **saisie)
                    with mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                                    side_effect=_resoudre):
                        relu = _relire(layout, _aller_retour_base(pivot.resultat), materiel=None)
                    self.assertIs(relu['simulation_perimee'], True)
                    self.assertEqual(relu['motif'], 'simulation périmée : %s depuis le calcul du 21/12/2026'
                                     % attendu)

    def test_les_pans_qui_portent_le_module_suivi_ne_blament_pas_le_materiel(self):
        """Lot 69 (perimee-variantes, revue) — la pose passe TOUS les pans de 710 à 715 (``modules[].produitId``) :
        rejoué avec le module d'avant, le défaut redevient 710 et les pans à 715 en DIFFÈRENT, la lecture leur
        ajouterait une fiche (``fiches_modules``) que la simulation rangée n'avait pas. Le rejeu garde les fiches
        d'AUJOURD'HUI : seul le module suivi change le matériel, il n'est pas blâmé. La lecture des fiches par la
        base (``get_produit_scoped``) est remplacée par la même règle sans base : ``produits_des_pans`` réel."""
        from unittest import mock

        from apps.calepinage.services.modules_pans import produits_des_pans

        def _pose(produit):
            layout = copy.deepcopy(LAYOUT)
            layout['modules'] = [{'id': 'm', 'produitId': produit, 'pmaxWc': float(produit),
                                  'libelle': 'Module %s' % produit}]
            for zone in layout['zones']:
                zone['geometry']['moduleId'] = 'm'
            return layout

        def _resoudre(company, entree, *, calepinage=None):
            produit = int((entree or {}).get('module_produit') or 710)
            materiel = copy.deepcopy(MATERIEL)
            materiel['produits'] = {'module': produit}
            if produit != 710:
                materiel['module'] = dict(MODULE, pmax_wc=715.0)
                materiel['designations']['module'] = 'Module 715'
            return materiel

        def _fiches(company, document, materiel):
            return {produit: {'specs': dict(MODULE, pmax_wc=715.0), 'designation': 'Module %s' % produit}
                    for produit in produits_des_pans(document, materiel)}

        pivot = self._pivot_simule(_pose(710))
        self._suivre(pivot, _pose(715))
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', side_effect=_resoudre), \
                mock.patch('apps.calepinage.services.electrique._fiches_modules_du_document', side_effect=_fiches):
            relu = _relire(_pose(715), _aller_retour_base(pivot.resultat), materiel=None)
        self.assertIs(relu['simulation_perimee'], True)
        self.assertEqual(relu['motif'], 'simulation périmée : le plan de pose et le module de la pose ont changé '
                                        'depuis le calcul du 21/12/2026')

    def test_une_variante_nomme_aussi_le_module_suivi(self):
        """Lot 69 (perimee-variantes) — une variante lit l'entrée de SON calepinage (``_entrees_de_simulation``,
        vue ``variante.resultat`` : ``porteur_simulation=variante``) : le suivi du module sur le calepinage
        périme la simulation de la variante, et son motif nomme la même cause. Une simulation de variante que
        le suivi n'a pas vue (rangée après lui) n'est jamais prêtée à la pose."""
        from unittest import mock

        from apps.calepinage.services import suivi_module_pose

        for cas, vues, attendu in (
                ('simulée avant le suivi', True, 'le module de la pose a changé'),
                ('inconnue du suivi', False, 'les saisies électriques ont changé')):
            with self.subTest(cas=cas):
                pivot = self._pivot_simule(LAYOUT)
                variante = self._pivot_simule(LAYOUT_MODIFIE)  # même site, un module de plus
                variante.resultat.pop('entree_electrique')
                empreinte = variante.resultat[CLE_SIMULATION]['hash_entree']
                self.assertNotEqual(empreinte, pivot.resultat[CLE_SIMULATION]['hash_entree'])
                with mock.patch.object(suivi_module_pose, '_simulations_des_variantes',
                                       return_value=[empreinte] if vues else []):
                    self._suivre(pivot, LAYOUT)
                relu = resultat_calepinage(
                    _Calepinage(_aller_retour_base(LAYOUT), resultat=_aller_retour_base(pivot.resultat)),
                    layout=_aller_retour_base(LAYOUT_MODIFIE), materiel=MATERIEL,
                    porteur_simulation=_Calepinage(_aller_retour_base(LAYOUT_MODIFIE),
                                                   resultat=_aller_retour_base(variante.resultat)))
                self.assertIs(relu['simulation_perimee'], True)
                self.assertEqual(relu['motif'], 'simulation périmée : %s depuis le calcul du 21/12/2026' % attendu)

    def test_une_saisie_du_module_eteint_le_suivi(self):
        """Lot 69 (perimee-variantes) — après un suivi, l'utilisateur tape un autre module puis RETAPE celui
        du suivi, sans nouvelle simulation : c'est SA saisie, le motif ne la prête jamais à la pose."""
        from unittest import mock

        attendu = 'simulation périmée : les saisies électriques ont changé depuis le calcul du 21/12/2026'
        for nom, layout in POSES_ACAL447:
            with self.subTest(pose=nom):
                pivot = self._pivot_simule(layout)
                self._suivre(pivot, layout)
                with mock.patch('apps.calepinage.services.electrique._valider_produits_designes'):
                    enregistrer_entree(pivot, {'module_produit': 720})
                    enregistrer_entree(pivot, {'module_produit': 715})
                self.assertEqual(pivot.resultat['entree_electrique']['module_produit'], 715)
                relu = _relire(layout, _aller_retour_base(pivot.resultat))
                self.assertEqual(relu['motif'], attendu)

    def test_le_meme_module_renvoye_avec_l_onduleur_garde_la_note(self):
        """Lot 69 (perimee-variantes, revue) — « reprendre le matériel » (``PanneauProduction.jsx``) renvoie
        ``module_produit`` INCHANGÉ avec ``onduleur_produit`` : changer l'onduleur n'éteint pas la note du suivi.
        L'onduleur change le matériel, et il le dit ; la cause de la partie électrique reste la pose."""
        from unittest import mock

        pivot = self._pivot_simule(LAYOUT)
        self._suivre(pivot, LAYOUT)
        with mock.patch('apps.calepinage.services.electrique._valider_produits_designes'):
            enregistrer_entree(pivot, {'module_produit': 715})
        self.assertIn('module_pose_suivi', pivot.resultat)
        relu = _relire(LAYOUT, _aller_retour_base(pivot.resultat))
        self.assertEqual(relu['motif'], 'simulation périmée : le module de la pose a changé depuis le calcul '
                                        'du 21/12/2026')

    def test_une_erreur_du_recalcul_est_journalisee_jamais_fatale(self):
        """Lot 69 (perimee-variantes, revue) — la phrase de péremption est une information : une erreur levée
        PENDANT le recalcul ne fait jamais tomber ``GET resultat/`` ; elle est journalisée avec le pk et la
        phrase générale est dite, jamais une cause devinée. Un ``parties`` sans argument garde la phrase d'avant."""
        from unittest import mock

        from apps.calepinage.services import simulation
        from apps.calepinage.services.suivi_module_pose import parties_changees_dites

        vrai = simulation.empreinte_et_parties

        def _casse(calepinage, **lire):
            if str((lire.get('donnees') or {}).get('module_produit')) == '710':
                raise TypeError('erreur du calcul')
            return vrai(calepinage, **lire)

        pivot = self._pivot_simule(LAYOUT)
        self._suivre(pivot, LAYOUT)
        with mock.patch.object(simulation, 'empreinte_et_parties', side_effect=_casse), \
                self.assertLogs('apps.calepinage.services.suivi_module_pose', level='ERROR') as journal:
            relu = _relire(LAYOUT, _aller_retour_base(pivot.resultat))
        self.assertEqual(relu['motif'], 'simulation périmée : les saisies électriques ont changé '
                                        'depuis le calcul du 21/12/2026')
        self.assertIn('calepinage 1', journal.output[0])
        self.assertEqual(str(journal.records[0].exc_info[1]), 'erreur du calcul')
        rangees = pivot.resultat[CLE_SIMULATION]['parties']
        self.assertEqual(parties_changees_dites(rangees, lambda: dict(rangees, electrique='autre'), pivot.resultat),
                         ['les saisies électriques'])
