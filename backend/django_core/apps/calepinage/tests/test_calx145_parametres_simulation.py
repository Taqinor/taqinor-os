"""CALX145 — les deux sections société « simulation » et « electrique_societe ».

CE QUE CE FICHIER PROTÈGE
-------------------------
1. **L'ÉQUIVALENCE.** Les neuf sections historiques gardent leur rang et leur
   comportement ; une société qui n'a rien saisi reçoit les deux nouvelles
   sections à ``{}``, ce qui veut dire « comportement d'aujourd'hui » — aucune
   étape de simulation, aucun contrôle électrique ne se met à rendre un
   verdict qu'il ne rendait pas.
2. **LE REGISTRE APPEND-ONLY.** ``services/parametres_cles.py`` déclare les
   clés admises une par une. Le SOCLE initial figé ici doit rester le
   PRÉFIXE de chaque tuple : une clé peut s'ajouter EN FIN, jamais se
   renommer, se réordonner ni disparaître (décision D-CALX 13).
3. **ZÉRO CHIFFRE INVENTÉ (D-CALX 7).** Le registre ne porte AUCUNE valeur :
   quatre textes par ligne, jamais un nombre. Une valeur saisie sans sa
   provenance est REFUSÉE en nommant la clé ; une clé hors registre est
   refusée en la nommant ; une clé déclarée sans valeur est refusée en la
   nommant. Jamais un « non enregistré » générique.
4. **LA MIGRATION.** ``0010_calx145_parametres_simulation`` ajoute EXACTEMENT
   les deux champs, sur la tête réelle ``0009_cal212_pose_reelle``, et ses
   deux champs se déconstruisent comme ceux du modèle (sinon
   ``makemigrations --check`` rougit en CI, jamais ici).

Tout est en ``SimpleTestCase`` — aucune base — SAUF ``EquivalenceSocieteTest``
qui écrit un enregistrement et reste donc un ``TestCase``.

Run :
    python manage.py test \
        apps.calepinage.tests.test_calx145_parametres_simulation -v2
"""
import importlib
import json
import pathlib

from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import ParametresCalepinage
from apps.calepinage.selectors import (
    SECTIONS_LECTURE_SEULE,
    SECTIONS_PARAMETRES,
    parametres_de_societe,
    registre_des_reglages,
)
from apps.calepinage.services.parametres import (
    ReglageInvalide,
    _normaliseurs,
    enregistrer_parametres,
    _normaliser_section_electrique_societe,
    _normaliser_section_simulation,
)
from apps.calepinage.services.parametres_cles import (
    CLES_ELECTRIQUE_SOCIETE,
    CLES_SIMULATION,
    SECTION_ELECTRIQUE_SOCIETE,
    SECTION_SIMULATION,
    SOURCES_ADMISES,
    registre,
)

CONTRAT = json.loads(
    (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'parametres_calepinage.json').read_text(encoding='utf-8'))

#: LE SOCLE de la section ``simulation``, dans l'ordre où CALX145 le déclare.
#: Il doit rester le PRÉFIXE de ``CLES_SIMULATION`` : une tâche qui a besoin
#: d'un réglage AJOUTE sa clé EN FIN du tuple, elle ne touche pas à celles-ci.
SOCLE_SIMULATION = (
    'fenetre_annees',
    'mode_meteo',
    'modele_iam',
    'b0_iam',
    'sigma_modele_pct',
    'sigma_biais_meteo_pct',
    'sigma_meteo_saisi_pct',
    'tolerance_validation_pct',
    'resolution_minutes',
    'albedo_mensuel',
    'annees_exploitation',
    'regle_qualite_module',
    'lid_par_techno',
    'mismatch_fabricant_pct',
    'modele_degradation',
    'thermique_par_pose',
    'attenuation_horizon',
)

#: LE SOCLE de la section ``electrique_societe``, même règle.
SOCLE_ELECTRIQUE_SOCIETE = (
    'tolerance_polystring_acceptable_pct',
    'tolerance_polystring_bloquante_pct',
    'seuil_desequilibre_pct',
    'borne_usuelle_dc_ac',
    'seuil_alerte_dc_ac',
    'correspondances_nomenclature',
    'regle_bom_structure',
    'cos_phi_par_defaut',
)

#: Les sections d'avant CALX145, dans leur ordre : elles gardent leur rang
#: (une section qui change de place, c'est un contrat qui bouge). ACAL320 —
#: ``gabarits_dossier`` est RETIRÉE (jumelle dormante du modèle).
SECTIONS_HISTORIQUES = (
    'imagerie', 'degagements', 'zones_types', 'gabarits_disposition',
    'presets', 'favoris_materiel', 'norme_electrique', 'lestage',
)


def _cles(declarations):
    return tuple(declaration[0] for declaration in declarations)


class ProfilDepartCitationsEnFrancaisTest(SimpleTestCase):
    """Lot 69 — les motifs des réglages sans valeur publiée ne citent plus de phrases anglaises."""

    def test_aucun_motif_ne_cite_une_phrase_anglaise(self):
        chemin = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'profil_depart.json'
        profil = json.loads(chemin.read_text(encoding='utf-8'))
        motifs = ' '.join(ligne['motif'] for ligne in profil['sans_source'])
        for anglais in ('the first year of the DB', 'the last year of the DB', 'typically 3', 'Unavailability loss'):
            self.assertNotIn(anglais, motifs)

    def test_aucune_reference_de_valeur_ne_cite_une_phrase_anglaise(self):
        """Les références des valeurs (pas seulement les motifs) sont en français."""
        chemin = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'profil_depart.json'
        profil = json.loads(chemin.read_text(encoding='utf-8'))
        textes = json.dumps(profil['valeurs'], ensure_ascii=False)
        for anglais in (
            'measurements on real crystalline modules', 'Fresnel model',
            'one-quarter of the difference', 'maximum default value of 2%',
            'with air circulation all around', 'for fully insulated backside',
            'it is set to 10% by default', 'First year of the output',
            'If the MPP voltages', 'if the MPP voltages',
            'should not be smaller than', 'The usual value is 0.2',
            'typically ranges from', 'between these 2 limits',
        ):
            self.assertNotIn(anglais, textes)


class RegistreAppendOnlyTest(SimpleTestCase):
    """Le registre ne peut que s'allonger, et ne porte aucune valeur."""

    def test_le_socle_simulation_est_le_prefixe_du_tuple(self):
        cles = _cles(CLES_SIMULATION)
        self.assertEqual(
            cles[:len(SOCLE_SIMULATION)], SOCLE_SIMULATION,
            "CLES_SIMULATION a été réordonné, renommé ou raccourci : le "
            "registre est APPEND-ONLY (D-CALX 13), une clé neuve s'ajoute EN "
            "FIN du tuple avec son commentaire « # CALX<id> ».")

    def test_le_socle_electrique_est_le_prefixe_du_tuple(self):
        cles = _cles(CLES_ELECTRIQUE_SOCIETE)
        self.assertEqual(
            cles[:len(SOCLE_ELECTRIQUE_SOCIETE)], SOCLE_ELECTRIQUE_SOCIETE,
            "CLES_ELECTRIQUE_SOCIETE a été réordonné, renommé ou raccourci : "
            "le registre est APPEND-ONLY (D-CALX 13).")

    def test_aucune_cle_en_double(self):
        for nom, declarations in (('simulation', CLES_SIMULATION),
                                  ('electrique_societe',
                                   CLES_ELECTRIQUE_SOCIETE)):
            with self.subTest(section=nom):
                cles = _cles(declarations)
                doublons = sorted({c for c in cles if cles.count(c) > 1})
                self.assertEqual(doublons, [],
                                 f"Clé(s) déclarée(s) deux fois : {doublons}.")

    def test_chaque_declaration_porte_ses_quatre_textes(self):
        """``(clé, libellé, unité, référence)`` — et QUE des textes.

        Aucune VALEUR n'entre au registre : il dit quelles clés existent,
        jamais ce qu'elles valent (D-CALX 7).
        """
        for declaration in CLES_SIMULATION + CLES_ELECTRIQUE_SOCIETE:
            with self.subTest(cle=declaration[0]):
                self.assertEqual(len(declaration), 4)
                for champ in declaration:
                    self.assertIsInstance(champ, str)
                cle, libelle, _unite, reference = declaration
                self.assertTrue(cle.strip() and cle == cle.strip(), cle)
                self.assertTrue(libelle.strip(),
                                f"« {cle} » n'a pas de libellé français.")
                self.assertTrue(
                    reference.strip(),
                    f"« {cle} » n'a pas de référence doctrinale : une clé "
                    "sans référence est une clé qu'on ne peut pas défendre.")

    def test_registre_rend_les_memes_cles_que_les_tuples(self):
        self.assertEqual(sorted(registre(SECTION_SIMULATION)),
                         sorted(_cles(CLES_SIMULATION)))
        self.assertEqual(sorted(registre(SECTION_ELECTRIQUE_SOCIETE)),
                         sorted(_cles(CLES_ELECTRIQUE_SOCIETE)))

    def test_une_section_sans_registre_rend_un_dict_vide(self):
        self.assertEqual(registre('imagerie'), {})


class SectionsAdmisesTest(SimpleTestCase):
    """Les deux sections sont des sections ADMISES, et les neuf autres
    gardent leur rang."""

    def test_le_modele_et_le_selecteur_declarent_la_meme_liste(self):
        self.assertEqual(tuple(ParametresCalepinage.SECTIONS),
                         tuple(SECTIONS_PARAMETRES))

    def test_les_neuf_sections_historiques_gardent_leur_rang(self):
        self.assertEqual(
            tuple(SECTIONS_PARAMETRES)[:len(SECTIONS_HISTORIQUES)],
            SECTIONS_HISTORIQUES)

    def test_les_deux_sections_neuves_sont_admises(self):
        for section in (SECTION_SIMULATION, SECTION_ELECTRIQUE_SOCIETE):
            with self.subTest(section=section):
                self.assertIn(section, SECTIONS_PARAMETRES)
                self.assertIn(section, ParametresCalepinage.SECTIONS)
                self.assertEqual(
                    ParametresCalepinage.sections_inconnues({section: {}}), [])

    def test_une_section_inconnue_est_toujours_refusee_en_la_nommant(self):
        self.assertEqual(
            ParametresCalepinage.sections_inconnues({'simulacion': {}}),
            ['simulacion'])

    def test_les_deux_normaliseurs_sont_enregistres(self):
        normaliseurs = _normaliseurs()
        self.assertIn(SECTION_SIMULATION, normaliseurs)
        self.assertIn(SECTION_ELECTRIQUE_SOCIETE, normaliseurs)


class NormalisationTest(SimpleTestCase):
    """Les refus NOMMENT la clé fautive, et le vide reste le vide."""

    def test_rien_de_saisi_rend_une_section_vide(self):
        for valeur in (None, {}):
            with self.subTest(valeur=valeur):
                self.assertEqual(_normaliser_section_simulation(valeur), {})
                self.assertEqual(
                    _normaliser_section_electrique_societe(valeur), {})

    def test_une_section_qui_n_est_pas_un_objet_est_refusee(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation([1, 2])
        self.assertEqual(refus.exception.champ, SECTION_SIMULATION)

    def test_une_cle_hors_registre_est_refusee_en_la_nommant(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation(
                {'coefficient_maison': {'valeur': 1, 'source': 'societe'}})
        self.assertEqual(refus.exception.champ, 'coefficient_maison')
        self.assertIn('coefficient_maison', str(refus.exception))

    def test_une_valeur_sans_source_est_refusee_en_nommant_la_cle(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation(
                {'mismatch_fabricant_pct': {'valeur': 1.5}})
        self.assertEqual(refus.exception.champ, 'mismatch_fabricant_pct')
        self.assertIn('Mismatch de fabrication', str(refus.exception))

    def test_une_source_vide_est_refusee_comme_une_source_absente(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation(
                {'b0_iam': {'valeur': 0.05, 'source': '   '}})
        self.assertEqual(refus.exception.champ, 'b0_iam')

    def test_une_provenance_hors_liste_est_refusee_en_la_citant(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_electrique_societe(
                {'seuil_desequilibre_pct': {'valeur': 5,
                                            'source': 'au_pif'}})
        self.assertEqual(refus.exception.champ, 'seuil_desequilibre_pct')
        self.assertIn('au_pif', str(refus.exception))

    def test_une_cle_declaree_sans_valeur_est_refusee_en_la_nommant(self):
        for valeur in (None, '', {}, []):
            with self.subTest(valeur=valeur):
                with self.assertRaises(ReglageInvalide) as refus:
                    _normaliser_section_simulation(
                        {'mode_meteo': {'valeur': valeur,
                                        'source': 'societe'}})
                self.assertEqual(refus.exception.champ, 'mode_meteo')

    def test_une_enveloppe_avec_du_rabiot_est_refusee(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation(
                {'mode_meteo': {'valeur': 'tmy', 'source': 'societe',
                                'commentaire': 'au cas où'}})
        self.assertEqual(refus.exception.champ, 'mode_meteo')
        self.assertIn('commentaire', str(refus.exception))

    def test_une_reference_qui_n_est_pas_un_texte_est_refusee(self):
        with self.assertRaises(ReglageInvalide) as refus:
            _normaliser_section_simulation(
                {'mode_meteo': {'valeur': 'tmy', 'source': 'societe',
                                'reference': 2026}})
        self.assertEqual(refus.exception.champ, 'mode_meteo')

    def test_une_valeur_saisie_ressort_avec_sa_provenance(self):
        rendu = _normaliser_section_simulation({
            'mode_meteo': {'valeur': '  pluriannuel  ', 'source': 'societe',
                           'reference': '  décision du 21/09/2026  '},
        })
        self.assertEqual(rendu, {
            'mode_meteo': {'valeur': 'pluriannuel', 'source': 'societe',
                           'reference': 'décision du 21/09/2026'},
        })

    def test_une_reference_absente_ressort_vide_jamais_devinee(self):
        rendu = _normaliser_section_electrique_societe(
            {'cos_phi_par_defaut': {'valeur': 1.0, 'source': 'societe'}})
        self.assertEqual(rendu['cos_phi_par_defaut']['reference'], '')

    def test_une_valeur_peut_etre_une_table_entiere(self):
        """``thermique_par_pose`` est une table, pas un nombre : le registre
        ne dit pas le TYPE, il dit que la clé existe."""
        table = {'flush': {'uc_w_m2k': 20.0, 'uv_w_m3sk': 0.0,
                           'source': 'mesure', 'reference': 'essai chantier'}}
        rendu = _normaliser_section_simulation(
            {'thermique_par_pose': {'valeur': table, 'source': 'mesure',
                                    'reference': 'essai chantier'}})
        self.assertEqual(rendu['thermique_par_pose']['valeur'], table)

    def test_une_cle_mise_a_null_est_retiree_sans_rien_deviner(self):
        rendu = _normaliser_section_simulation({'mode_meteo': None})
        self.assertEqual(rendu, {})

    def test_toutes_les_provenances_admises_passent(self):
        for source in SOURCES_ADMISES:
            with self.subTest(source=source):
                rendu = _normaliser_section_simulation(
                    {'annees_exploitation': {'valeur': 25, 'source': source}})
                self.assertEqual(
                    rendu['annees_exploitation']['source'], source)


class ContratTest(SimpleTestCase):
    """PACT10 : l'échantillon publié ne peut pas être refusé par son serveur."""

    def test_les_deux_sections_sont_dans_les_deux_etats(self):
        for section in (SECTION_SIMULATION, SECTION_ELECTRIQUE_SOCIETE):
            with self.subTest(section=section):
                self.assertIn(section, CONTRAT['exemple'])
                self.assertIn(section, CONTRAT['exemple_vide'])
                self.assertEqual(CONTRAT['exemple_vide'][section], {})

    def test_le_contrat_et_le_selecteur_declarent_les_memes_sections(self):
        self.assertEqual(
            sorted(cle for cle in CONTRAT['exemple']
                   if cle not in SECTIONS_LECTURE_SEULE),
            sorted(SECTIONS_PARAMETRES))

    def test_l_exemple_committe_traverse_les_normaliseurs(self):
        for section, normaliseur in (
                (SECTION_SIMULATION, _normaliser_section_simulation),
                (SECTION_ELECTRIQUE_SOCIETE,
                 _normaliser_section_electrique_societe)):
            with self.subTest(section=section):
                publiee = CONTRAT['exemple'][section]
                self.assertTrue(
                    publiee, 'le contrat ne décrit plus la section')
                self.assertEqual(normaliseur(publiee), publiee)

    def test_chaque_cle_de_l_exemple_est_au_registre(self):
        for section in (SECTION_SIMULATION, SECTION_ELECTRIQUE_SOCIETE):
            with self.subTest(section=section):
                admises = set(registre(section))
                self.assertEqual(
                    sorted(set(CONTRAT['exemple'][section]) - admises), [])


class EquivalenceTest(SimpleTestCase):
    """Une société sans réglage se comporte EXACTEMENT comme avant."""

    def test_le_selecteur_rend_les_deux_sections_vides(self):
        rendu = parametres_de_societe(None)
        self.assertEqual(rendu[SECTION_SIMULATION], {})
        self.assertEqual(rendu[SECTION_ELECTRIQUE_SOCIETE], {})

    def test_le_selecteur_rend_toutes_les_sections_admises(self):
        self.assertEqual(sorted(parametres_de_societe(None)),
                         sorted(SECTIONS_PARAMETRES))

    def test_les_deux_champs_naissent_vides(self):
        """Le défaut du modèle est ``dict`` : jamais ``null``, jamais une
        valeur — une instance neuve ne règle rien."""
        for section in (SECTION_SIMULATION, SECTION_ELECTRIQUE_SOCIETE):
            with self.subTest(section=section):
                champ = ParametresCalepinage._meta.get_field(section)
                self.assertIs(champ.default, dict)
                self.assertTrue(champ.blank)


class MigrationTest(SimpleTestCase):
    """``0010`` ajoute EXACTEMENT les deux champs, sur la tête réelle."""

    @staticmethod
    def _migration():
        module = importlib.import_module(
            'apps.calepinage.migrations.0010_calx145_parametres_simulation')
        return module.Migration

    def test_elle_chaine_sur_la_tete_reelle(self):
        self.assertEqual(self._migration().dependencies,
                         [('calepinage', '0009_cal212_pose_reelle')])

    def test_elle_ajoute_exactement_les_deux_champs(self):
        operations = self._migration().operations
        self.assertEqual(
            [(op.__class__.__name__, op.model_name, op.name)
             for op in operations],
            [('AddField', 'parametrescalepinage', 'electrique_societe'),
             ('AddField', 'parametrescalepinage', 'simulation')])

    def test_chaque_champ_se_deconstruit_comme_celui_du_modele(self):
        """Le piège qui rougit ``makemigrations --check`` en CI : un
        ``verbose_name`` ou un défaut qui diffère d'un caractère."""
        for operation in self._migration().operations:
            with self.subTest(champ=operation.name):
                du_modele = ParametresCalepinage._meta.get_field(
                    operation.name)
                self.assertEqual(du_modele.deconstruct()[1:],
                                 operation.field.deconstruct()[1:])


class EquivalenceSocieteTest(TestCase):
    """ORM — non exécuté sur l'hôte de lane (aucune base) ; gate = CI."""

    def setUp(self):
        from authentication.models import Company

        self.company = Company.objects.create(nom='Simulation Co',
                                              slug='simulation-co')

    def test_societe_jamais_reglee_rend_les_deux_sections_vides(self):
        rendu = parametres_de_societe(self.company)
        self.assertEqual(rendu[SECTION_SIMULATION], {})
        self.assertEqual(rendu[SECTION_ELECTRIQUE_SOCIETE], {})

    def test_un_enregistrement_partiel_laisse_les_autres_sections(self):
        enregistrer_parametres(self.company, {'imagerie': {'pays': 'ma'}})
        enregistrer_parametres(self.company, {SECTION_SIMULATION: {
            'mode_meteo': {'valeur': 'tmy', 'source': 'societe'}}})
        rendu = parametres_de_societe(self.company)
        self.assertEqual(rendu[SECTION_SIMULATION]['mode_meteo']['valeur'],
                         'tmy')
        self.assertEqual(rendu['imagerie']['pays'], 'ma')
        self.assertEqual(rendu[SECTION_ELECTRIQUE_SOCIETE], {})

    def test_une_valeur_sans_source_est_refusee_a_l_enregistrement(self):
        with self.assertRaises(ReglageInvalide) as refus:
            enregistrer_parametres(self.company, {SECTION_SIMULATION: {
                'sigma_modele_pct': {'valeur': 3.0}}})
        self.assertEqual(refus.exception.champ, 'sigma_modele_pct')


# ── ACAL403 — le profil de départ sourcé (D-ACAL-31) ──────────────────────
URL_PROFIL = '/api/django/calepinage/calepinages/profil-depart/'


class ProfilDepartFichierTest(SimpleTestCase):
    """Le FICHIER du profil : toute valeur porte sa page lue, toute clé du
    registre est soit proposée, soit listée « sans source »."""

    def test_chaque_valeur_est_sourcee_et_chaque_cle_comptee(self):
        from apps.calepinage.services.parametres_cles import REGISTRES
        from apps.calepinage.services.profil_depart import charger_profil

        profil = charger_profil()
        for ligne in profil['valeurs']:
            self.assertEqual(ligne['source'], 'texte')
            self.assertTrue(ligne['reference'].startswith('Profil de départ — '))
            self.assertTrue(ligne['url'].startswith('https://'))
            self.assertRegex(ligne['date_lecture'], r'^\d{4}-\d{2}-\d{2}$')
        proposees = {(v['section'], v['cle']) for v in profil['valeurs']}
        sans = {(v['section'], v['cle']) for v in profil['sans_source']}
        tout = {(s, c[0]) for s, lignes in REGISTRES.items() for c in lignes}
        self.assertEqual(proposees & sans, set())
        # ACAL1624 — le registre SERVI (``GET parametres/``) porte aussi les
        # douze clés de lestage : chacune est comptée, aucune valeur proposée.
        servi = {(s, ligne['cle']) for s, lignes in registre_des_reglages().items()
                 for ligne in lignes}
        self.assertTrue(tout < servi)
        self.assertEqual(proposees | sans, servi)
        self.assertEqual({c for s, c in sans if s == 'lestage'},
                         {c for s, c in servi if s == 'lestage'})
        self.assertFalse(any(s == 'lestage' for s, _c in proposees))

    def test_acal1968_valeurs_de_depart_de_la_decision_d_acal_82(self):
        """ACAL1968 : le profil de départ porte les valeurs acceptées par D-ACAL-82 (pertes de départ)."""
        from apps.calepinage.services.profil_depart import charger_profil

        par_cle = {v['cle']: v['valeur'] for v in charger_profil()['valeurs']}
        self.assertEqual(par_cle['salissure_mensuelle_pct'], 3)
        self.assertEqual(par_cle['indisponibilite_forfait_pct'], 2)
        self.assertEqual(par_cle['ohmique_dc_conception_pct'], 1.5)
        self.assertEqual(par_cle['ohmique_ac_conception_pct'], 1)
        self.assertEqual({t: ligne['pct'] for t, ligne in par_cle['lid_par_techno'].items()},
                         {'perc': 1.5, 'inconnue': 1.5, 'topcon': 1, 'hjt': 1})

    def test_acal404_chaque_ligne_lisible_sourcee_et_comptee_une_fois(self):
        # ACAL404 — la valeur passe la validation de TYPE du registre, la
        # date de lecture n'est pas future, la référence et l'URL existent ;
        # chaque clé du registre est dans EXACTEMENT une des deux listes.
        import datetime

        from apps.calepinage.services.parametres import (
            _normaliser_cles_a_registre)
        from apps.calepinage.services.parametres_cles import REGISTRES
        from apps.calepinage.services.profil_depart import (
            _saisie_du_profil, charger_profil)

        def verifier(profil):
            for ligne in profil['valeurs']:
                self.assertIn(ligne['cle'],
                              {c[0] for c in REGISTRES[ligne['section']]})
                self.assertEqual(ligne['source'], 'texte')
                self.assertTrue(ligne.get('url', '').startswith('https://'),
                                ligne['cle'])
                self.assertTrue(ligne['reference'].strip())
                self.assertLessEqual(
                    datetime.date.fromisoformat(ligne['date_lecture']),
                    datetime.date.today())
                _normaliser_cles_a_registre(
                    ligne['section'],
                    {ligne['cle']: _saisie_du_profil(ligne)})
            for ligne in profil['sans_source']:
                self.assertTrue(ligne['motif'].strip(), ligne['cle'])
            comptes = {}
            for ligne in profil['valeurs'] + profil['sans_source']:
                cle = (ligne['section'], ligne['cle'])
                comptes[cle] = comptes.get(cle, 0) + 1
            # ACAL1624 — le registre SERVI, lestage compris (douze clés).
            tout = {(s, ligne['cle']) for s, lignes in registre_des_reglages().items()
                    for ligne in lignes}
            self.assertEqual(set(comptes), tout)
            self.assertEqual(set(comptes.values()), {1})

        profil = charger_profil()
        verifier(profil)
        # Mutant : une ligne sans URL ⇒ échec.
        mutant = json.loads(json.dumps(profil))
        del mutant['valeurs'][0]['url']
        with self.assertRaises((AssertionError, KeyError)):
            verifier(mutant)
        # Mutant ACAL1624 : une clé de lestage retirée ⇒ échec.
        mutant = json.loads(json.dumps(profil))
        mutant['sans_source'] = [ligne for ligne in mutant['sans_source']
                                 if ligne['cle'] != 'charge_neige_kn_m2']
        with self.assertRaises(AssertionError):
            verifier(mutant)

    def test_url_des_trois_pertes_est_la_page_qui_imprime_la_valeur(self):
        # Salissure 3 %, indisponibilité 2 %, câbles CC 1,5 % : les trois
        # chiffres servis sont ceux du tableau PVsyst 6.02 de SAND2013-3880P
        # (``docs/audits/l5-calepinage/controles/R-pertes-par-defaut.md``).
        # L'URL d'une ligne est la page où la valeur est IMPRIMÉE : ni la
        # mesure de Benguerir (1,95 %), ni la médiane NREL (0,99), ni la
        # norme UTE (3 % maximum) ne portent ces nombres.
        from apps.calepinage.services.profil_depart import charger_profil

        sand = 'https://www.osti.gov/servlets/purl/1661115'
        par_cle = {v['cle']: v for v in charger_profil()['valeurs']}
        for cle in ('salissure_mensuelle_pct', 'indisponibilite_forfait_pct',
                    'ohmique_dc_conception_pct'):
            self.assertEqual(par_cle[cle]['url'], sand, cle)
            self.assertIn('SAND2013-3880P', par_cle[cle]['reference'], cle)

    def test_reference_ecrite_dit_page_date_et_valeur_publiee(self):
        from apps.calepinage.services.profil_depart import reference_ecrite

        ligne = {'reference': 'Profil de départ — X', 'url': 'https://a.b/c',
                 'date_lecture': '2026-11-20'}
        self.assertEqual(reference_ecrite(ligne),
                         'Profil de départ — X — https://a.b/c — lu le '
                         '2026-11-20 — valeur publiée, non mesurée')


class ProfilDepartApplicationTest(TestCase):
    """ORM + route réelle — non exécuté sur l'hôte de lane (aucune base)."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.calepinage.services.profil_depart import charger_profil
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
        )
        from authentication.models import Company

        self.company = Company.objects.create(nom='Profil Co',
                                              slug='acal403-profil')
        self.autre = Company.objects.create(nom='Autre Co',
                                            slug='acal403-autre')
        user = get_user_model().objects.create_user
        self.dir = user(username='acal403_dir', password='x',
                        company=self.company, role=Role.objects.create(
                            company=self.company, nom='Directeur',
                            permissions=list(DIRECTEUR_PERMISSIONS)))
        self.resp = user(username='acal403_resp', password='x',
                         company=self.company, role=Role.objects.create(
                             company=self.company, nom='Responsable',
                             permissions=list(RESPONSABLE_PERMISSIONS)))

        def client(u):
            api = APIClient()
            api.credentials(
                HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(u)}')
            return api
        self.api_dir, self.api_resp = client(self.dir), client(self.resp)
        # FIXTURE DE TEST (jamais servie) : la ligne b0 du vrai fichier + une
        # seconde ligne pour avoir « une clé saisie, une clé vide ».
        b0 = charger_profil()['valeurs'][0]
        self.profil = {'valeurs': [b0, dict(
            b0, cle='sigma_modele_pct', valeur=3,
            reference='Profil de départ — fixture de test')], 'sans_source': []}

    def _simulation(self, company=None):
        return parametres_de_societe(company or self.company)[SECTION_SIMULATION]

    def test_cle_saisie_jamais_ecrasee_cle_vide_remplie(self):
        from apps.calepinage.services.profil_depart import appliquer_profil

        saisie = {'valeur': 0.07, 'source': 'societe', 'reference': ''}
        enregistrer_parametres(self.company, {SECTION_SIMULATION: {
            'b0_iam': saisie}})
        rendu = appliquer_profil(self.company, user=self.dir,
                                 profil=self.profil)
        self.assertEqual(rendu['appliquees'],
                         [{'cle': 'sigma_modele_pct', 'section': 'simulation'}])
        self.assertEqual(rendu['ignorees'], [{
            'cle': 'b0_iam', 'section': 'simulation', 'motif': 'deja_saisie'}])
        simulation = self._simulation()
        self.assertEqual(simulation['b0_iam'], saisie)
        self.assertEqual(simulation['sigma_modele_pct']['source'], 'texte')
        self.assertTrue(simulation['sigma_modele_pct']['reference'].endswith(
            'valeur publiée, non mesurée'))

    def test_cles_choisies_seules_remplies_defaut_tout_le_profil(self):
        """F4 — « Démarrage rapide » : une case par ligne. ``cles`` = seules ces clés du profil sont
        traitées ; sans ``cles``, tout le profil (comportement d'origine). Non lancé (test à base)."""
        from apps.calepinage.services.profil_depart import appliquer_profil

        rendu = appliquer_profil(self.company, user=self.dir, profil=self.profil, cles={'sigma_modele_pct'})
        self.assertEqual(rendu['appliquees'], [{'cle': 'sigma_modele_pct', 'section': 'simulation'}])
        self.assertEqual(rendu['ignorees'], [])
        self.assertNotIn('b0_iam', self._simulation())
        rendu = appliquer_profil(self.company, user=self.dir, profil=self.profil)
        self.assertEqual(rendu['appliquees'], [{'cle': 'b0_iam', 'section': 'simulation'}])

    def test_route_post_avec_cles_choisies_400_si_inconnues_societe_inchangee(self):
        reponse = self.api_dir.post(URL_PROFIL, {'cles': ['b0_iam']}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['appliquees'], [{'cle': 'b0_iam', 'section': 'simulation'}])
        simulation = self._simulation()
        self.assertIn('b0_iam', simulation)
        for corps in ({'cles': 'b0_iam'}, {'cles': [3]}):  # hors schéma : 400
            reponse = self.api_dir.post(URL_PROFIL, corps, format='json')
            self.assertEqual(reponse.status_code, 400, corps)
        # clé inconnue (liste bien formée) = refus d'état 409 lisible dans ``detail`` (fuzz CI)
        reponse = self.api_dir.post(URL_PROFIL, {'cles': ['n_importe_quoi']}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertIn('n_importe_quoi', reponse.data['detail'])
        # liste vide / doublons : valides, jamais 400 (non lancé : test à base)
        self.assertEqual(self.api_dir.post(URL_PROFIL, {'cles': []}, format='json').status_code, 200)
        self.assertEqual(
            self.api_dir.post(URL_PROFIL, {'cles': ['b0_iam', 'b0_iam']}, format='json').status_code, 200)
        self.assertEqual(self.api_resp.post(URL_PROFIL, {'cles': ['b0_iam']}, format='json').status_code, 403)
        self.assertEqual(self._simulation(self.autre), {})

    def test_retrait_ne_touche_pas_une_valeur_retouchee(self):
        from apps.calepinage.services.profil_depart import (
            appliquer_profil, retirer_profil,
        )

        appliquer_profil(self.company, user=self.dir, profil=self.profil)
        enregistrer_parametres(self.company, {SECTION_SIMULATION: {
            'sigma_modele_pct': {'valeur': 4, 'source': 'societe'}}})
        rendu = retirer_profil(self.company, user=self.dir, profil=self.profil)
        self.assertEqual(rendu['retirees'],
                         [{'cle': 'b0_iam', 'section': 'simulation'}])
        simulation = self._simulation()
        self.assertNotIn('b0_iam', simulation)
        self.assertEqual(simulation['sigma_modele_pct']['valeur'], 4)

    def test_route_sans_le_droit_403_avec_le_droit_200(self):
        self.assertEqual(self.api_resp.get(URL_PROFIL).status_code, 200)
        self.assertEqual(self.api_resp.post(URL_PROFIL).status_code, 403)
        self.assertEqual(self.api_resp.delete(URL_PROFIL).status_code, 403)
        self.assertEqual(self._simulation(), {})
        reponse = self.api_dir.post(URL_PROFIL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertIn('b0_iam', self._simulation())
        self.assertEqual(self.api_dir.delete(URL_PROFIL).status_code, 200)
        self.assertNotIn('b0_iam', self._simulation())

    def test_get_dit_l_etat_de_chaque_valeur(self):
        # La référence écrite par « Appliquer » (``reference_ecrite``)
        # distingue une valeur POSÉE par le profil (« Retirer » la retire)
        # d'une saisie — le GET le dit, ligne par ligne.
        def etats():
            reponse = self.api_resp.get(URL_PROFIL)
            self.assertEqual(reponse.status_code, 200)
            return {v['cle']: v['etat'] for v in reponse.data['valeurs']}

        self.assertEqual(set(etats().values()), {'a_appliquer'})
        self.assertEqual(self.api_dir.post(URL_PROFIL).status_code, 200)
        self.assertEqual(set(etats().values()), {'posee_par_profil'})
        enregistrer_parametres(self.company, {SECTION_SIMULATION: {
            'b0_iam': {'valeur': 0.07, 'source': 'societe'}}})
        self.assertEqual(etats()['b0_iam'], 'deja_saisie')

    def test_autre_societe_ses_reglages_intacts(self):
        enregistrer_parametres(self.autre, {SECTION_SIMULATION: {
            'mode_meteo': {'valeur': 'tmy', 'source': 'societe'}}})
        avant = self._simulation(self.autre)
        self.assertEqual(self.api_dir.post(URL_PROFIL).status_code, 200)
        self.assertEqual(self.api_dir.delete(URL_PROFIL).status_code, 200)
        self.assertEqual(self._simulation(self.autre), avant)

    def test_lot90_acal2152_les_textes_d_origine_perdent_leurs_majuscules_sans_perimer(self):
        """Lot 90, A8 (ACAL2152, D-ACAL-383) — la migration réécrit la référence restée égale à l'original,
        jamais celle que la société a retouchée ; second passage sans effet, marche arrière exacte ; aucune
        valeur ne change et l'empreinte de simulation reste celle d'avant."""
        from importlib import import_module

        from django.apps import apps

        from apps.calepinage.models import ParametresCalepinage
        from apps.calepinage.selectors import parametres_de_societe
        from apps.calepinage.services.profil_depart import (
            charger_profil, reference_ecrite, sections_pour_l_empreinte)

        migration = import_module('apps.calepinage.migrations.0046_acal2152_textes_sans_insistance')
        origines = {cle: migration.textes_d_origine(cle)[0] for cle in migration.ORIGINES}
        retouche = origines['ohmique_ac_conception_pct'] + ' (vu avec le bureau)'
        valeurs = dict.fromkeys(origines, 7.0) | {'lid_par_techno': {'perc': {'pct': 7.0}}}
        avant = {cle: {'valeur': valeurs[cle], 'source': 'texte', 'reference': texte}
                 for cle, texte in origines.items()}
        avant['ohmique_ac_conception_pct']['reference'] = retouche
        ligne = ParametresCalepinage.objects.create(company=self.company, simulation=avant)
        ParametresCalepinage.objects.create(company=self.autre, simulation={'b0_iam': {'valeur': 0.07}})

        def comptees():
            return sections_pour_l_empreinte(parametres_de_societe(self.company, avec_origine=True), ('simulation',))

        empreinte = comptees()
        migration.reecrire(apps, None)
        ligne.refresh_from_db()
        profil = {v['cle']: reference_ecrite(v) for v in charger_profil()['valeurs']}
        for cle in origines:
            attendue = retouche if cle == 'ohmique_ac_conception_pct' else profil[cle]
            self.assertEqual(ligne.simulation[cle], dict(avant[cle], reference=attendue))
        self.assertEqual(comptees(), empreinte)
        self.assertEqual(empreinte, {'simulation': avant})
        self.assertNotIn('_textes_d_origine', parametres_de_societe(self.company))
        une_fois = (ligne.simulation, ligne.textes_d_origine)
        migration.reecrire(apps, None)
        ligne.refresh_from_db()
        self.assertEqual((ligne.simulation, ligne.textes_d_origine), une_fois)
        self.assertEqual(ParametresCalepinage.objects.get(company=self.autre).textes_d_origine, {})
        # Retouchée APRÈS la migration : la nouvelle référence compte, l'original n'a plus cours.
        enregistrer_parametres(self.company, {SECTION_SIMULATION: {
            'salissure_mensuelle_pct': {'valeur': 7.0, 'source': 'societe', 'reference': 'Mesure du bureau'}}})
        self.assertEqual(comptees()['simulation']['salissure_mensuelle_pct']['reference'], 'Mesure du bureau')
        migration.rendre(apps, None)
        ligne.refresh_from_db()
        self.assertEqual(ligne.textes_d_origine, {})
        self.assertEqual(ligne.simulation['ohmique_dc_conception_pct'], avant['ohmique_dc_conception_pct'])
        self.assertEqual(ligne.simulation['salissure_mensuelle_pct']['reference'], 'Mesure du bureau')


#: Sigles et noms propres admis en capitales dans un texte servi (jamais un mot d'insistance).
SIGLES_ADMIS = frozenset((
    'PVGIS', 'PVSYST', 'MPPT', 'JSON', 'HTTP', 'HTML', 'NASA', 'STC', 'NOCT', 'TSRF', 'UTE', 'IEC', 'NREL', 'PVEL',
    'PVPS', 'ISBN', 'SAND', 'PERC', 'TOPCON', 'ACAL', 'CALX', 'DISC', 'ERBS', 'TMY', 'IANA', 'TGBT', 'ASHRAE', 'JPEG',
    'IEEE', 'EPSG',
    # identifiants de code cités tels quels dans une note ou une source
    'REFERENCE', 'DEPASSEMENTS'))

#: Mots anglais courants : aucun ne doit rester dans une citation servie (hors titre de page ou de document).
MOTS_ANGLAIS = (
    'the', 'of', 'from', 'default', 'value', 'values', 'typically', 'ranges', 'recommended', 'considers',
    'measurements', 'real', 'with', 'than', 'should', 'between', 'and', 'for', 'is', 'are', 'by', 'first', 'year')


#: ACAL2153 — mots-outils anglais qu'aucune phrase française n'écrit : un motif n'en porte aucun, MÊME entre
#: guillemets (un titre de page anglais, court, n'en a pas ; une phrase citée en a toujours).
MOTS_OUTILS_ANGLAIS = (
    'the', 'of', 'and', 'is', 'are', 'be', 'been', 'was', 'were', 'to', 'by', 'for', 'with', 'from', 'this', 'that',
    'these', 'it', 'its', 'not', 'at', 'than', 'which', 'when', 'if', 'can', 'may', 'should', 'must', 'will', 'we',
    'you', 'your', 'their', 'has', 'have', 'each', 'between')


def _textes_servis(noeud, chemin=''):
    """Les chaînes d'un fichier de données servi, avec leur chemin, hors adresses et clés techniques."""
    if isinstance(noeud, dict):
        for cle, valeur in noeud.items():
            if cle in ('url', 'cle', 'etape', 'recherche'):
                continue
            yield from _textes_servis(valeur, chemin + '/' + str(cle))
    elif isinstance(noeud, list):
        for rang, valeur in enumerate(noeud):
            yield from _textes_servis(valeur, chemin + '[%d]' % rang)
    elif isinstance(noeud, str):
        yield chemin, noeud


class TextesServisDesReglagesTest(SimpleTestCase):
    """ACAL2152 / ACAL2153 — ni mot d'insistance en capitales, ni phrase anglaise dans les textes servis."""

    FICHIERS = ('profil_depart', 'plages_usuelles', 'incertitudes_publiees', 'explications')

    def _donnees(self, nom):
        chemin = pathlib.Path(__file__).resolve().parents[1] / 'data' / (nom + '.json')
        return json.loads(chemin.read_text(encoding='utf-8'))

    def test_aucun_mot_d_insistance_en_capitales(self):
        import re
        mot = re.compile(r'(?<![\w/_.-])[A-ZÉÈÀÙÂÊÎÔÛÇ]{4,}(?![\w/_.-])')
        trouves = []
        for nom in self.FICHIERS:
            for chemin, texte in _textes_servis(self._donnees(nom)):
                sans_adresse = re.sub(r'https?://\S+', '', texte)
                trouves += [f'{nom}{chemin} : {m}' for m in mot.findall(sans_adresse) if m not in SIGLES_ADMIS]
        self.assertEqual(trouves, [])

    def test_aucune_citation_servie_ne_garde_un_mot_anglais_courant(self):
        import re
        interdit = re.compile(r'\b(%s)\b' % '|'.join(MOTS_ANGLAIS), re.IGNORECASE)
        trouves = []
        profil = self._donnees('profil_depart')
        phrases = [(ligne['cle'], ligne['reference']) for ligne in profil['valeurs']]
        for ligne in profil['valeurs']:
            if isinstance(ligne.get('valeur'), dict):
                phrases += [(ligne['cle'] + '.' + k, v['reference']) for k, v in ligne['valeur'].items()
                            if isinstance(v, dict) and v.get('reference')]
        phrases += [(ligne['cle'], ligne['motif']) for ligne in profil['sans_source']]
        phrases += [('bande ' + b['etape'], b['citation']) for b in self._donnees('plages_usuelles')['bandes']]
        for cle, texte in phrases:
            # Le nom d'une page ou d'un document (avant « : », ou entre guillemets) reste tel quel.
            phrase = re.sub(r'«[^»]*»', '', texte.split(' : ', 1)[-1] if ' : ' in texte[:140] else texte)
            phrase = re.sub(r'https?://\S+', '', phrase)
            trouves += [f'{cle} : {m.group(0)}' for m in interdit.finditer(phrase)]
        self.assertEqual(trouves, [])

    def test_acal2153_aucun_motif_ne_porte_de_phrase_anglaise_meme_entre_guillemets(self):
        import re
        anglais = re.compile(r'(?<![\w-])(%s)(?![\w-])' % '|'.join(MOTS_OUTILS_ANGLAIS), re.IGNORECASE)
        motifs = [(ligne['cle'], ligne['motif']) for ligne in self._donnees('profil_depart')['sans_source']]
        self.assertGreaterEqual(len(motifs), 60)
        trouves = [(cle, sorted(set(anglais.findall(re.sub(r'https?://\S+', '', motif))))) for cle, motif in motifs]
        self.assertEqual([t for t in trouves if t[1]], [])
