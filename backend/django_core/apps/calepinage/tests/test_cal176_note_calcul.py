"""CAL176 — la note de calcul lit le moteur, source ses hypothèses, ou refuse.

Essais PURS (ni base, ni WeasyPrint) : la note se construit depuis le
dictionnaire ``Calepinage.resultat``, dont la forme est FIGÉE par
``contract_samples/calepinage_resultat.json`` — c'est ce fichier qui sert de
donnée d'essai, jamais un dictionnaire réécrit à la main (PACT13 : un mock
écrit à la main est une seconde source de vérité).

Ce qui est prouvé :

* la note se rend depuis un résultat complet ;
* RETIRER LA SOURCE D'IRRADIANCE fait échouer le rendu en NOMMANT la grandeur
  — jamais un zéro, jamais un blanc ;
* chaque hypothèse paraît avec sa source, et une source absente est AVOUÉE
  plutôt qu'inventée ;
* aucune grandeur de coût (``prix_achat``, marge…) ne franchit la fabrique ;
* la date du calcul est dans la marge de CHAQUE page, sans empreinte ni
  version de moteur (P96-08).

Run :
    python manage.py test apps.calepinage.tests.test_cal176_note_calcul -v2
"""
import copy
import json
import pathlib

from django.test import SimpleTestCase

from apps.calepinage.services.note_calcul import (
    NoteRefusee, _construire_note_calcul, _html_de_note_calcul,
)

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
ECHANTILLON = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))


def resultat():
    """Le résultat du CONTRAT, copié — jamais un dictionnaire réécrit."""
    return copy.deepcopy(ECHANTILLON['exemple'])


SITE = {'ville': 'Bouskoura', 'adresse': 'Zone industrielle',
        'source': 'roof_point', 'pin': None, 'outline': None}


class ConstructionTest(SimpleTestCase):
    def test_la_note_se_construit_depuis_un_resultat_complet(self):
        note = _construire_note_calcul(resultat(), site=SITE)
        self.assertEqual(note['pose']['total_modules'], 12)
        self.assertEqual(note['site']['ville'], 'Bouskoura')
        self.assertEqual(note['site']['source_irradiance'], 'PVGIS')
        self.assertEqual(len(note['pose']['pans']), 2)
        self.assertTrue(note['provenance']['hash_entree'])

    def test_sans_resultat_la_note_refuse(self):
        for vide in (None, {}, []):
            with self.assertRaises(NoteRefusee) as capture:
                _construire_note_calcul(vide, site=SITE)
            self.assertEqual(capture.exception.champ, 'resultat')

    def test_retirer_la_source_d_irradiance_fait_echouer_le_rendu(self):
        donnees = resultat()
        donnees['production']['base'].pop('source')
        with self.assertRaises(NoteRefusee) as capture:
            _construire_note_calcul(donnees, site=SITE)
        message = str(capture.exception)
        self.assertIn("source de l'irradiance", message)
        self.assertEqual(capture.exception.champ, 'production.base.source')

    def test_chaque_grandeur_indispensable_est_nommee_quand_elle_manque(self):
        for chemin, sous_cle in (('pose', 'total_modules'),
                                 ('pose', 'kwc'),
                                 ('production.total', 'p50_kwh')):
            donnees = resultat()
            noeud = donnees
            for cle in chemin.split('.'):
                noeud = noeud[cle]
            noeud.pop(sous_cle)
            with self.assertRaises(NoteRefusee) as capture:
                _construire_note_calcul(donnees, site=SITE)
            self.assertIn(sous_cle, capture.exception.champ)

    def test_une_source_de_perte_absente_est_avouee_jamais_inventee(self):
        note = _construire_note_calcul(resultat(), site=SITE)
        sources = {p['poste']: p['source'] for p in note['pertes']}
        # `availability` porte `source: null` dans le contrat : on l'avoue.
        self.assertEqual(sources['availability'], 'source non renseignée')
        self.assertEqual(sources['temperature'], 'hypothèse société')
        self.assertEqual(sources['inverter'], 'fiche produit')


class EtancheiteTest(SimpleTestCase):
    def test_une_grandeur_de_cout_est_refusee_a_l_entree(self):
        donnees = resultat()
        donnees['pose']['prix_achat_total'] = 12345
        with self.assertRaises(NoteRefusee) as capture:
            _construire_note_calcul(donnees, site=SITE)
        self.assertIn('prix_achat', str(capture.exception))

    def test_une_cle_de_cout_est_trouvee_a_toute_profondeur(self):
        # ACAL1307 — le parcours en une passe garde la couverture entière :
        # dictionnaire dans une liste dans un dictionnaire, après une longue
        # liste de nombres purs, dans un tuple, sous un objet partagé, en
        # majuscules ou avec des tirets.
        from apps.calepinage.services.rapport import (
            RapportRefuse, verifier_etancheite,
        )

        partage = {'Prix_Achat': 1}
        cas = (
            ({'a': [{'b': {'prix_achat': 1}}]}, 'a[0].b.prix_achat'),
            ({'serie': [1, 2.5, 3] * 3000 + [{'k': [{'PRIX-ACHAT': 0}]}]},
             'serie[9000].k[0].PRIX-ACHAT'),
            ({'t': (0, ({'marge_brute': 0},))}, 't[1][0].marge_brute'),
            ({'x': [partage, {'y': partage}]}, 'Prix_Achat'),
            ([{'cout': 1}], '[0].cout'),
        )
        for donnees, chemin in cas:
            donnees_note = resultat()
            donnees_note['pose']['annexe'] = donnees
            with self.assertRaises(NoteRefusee) as capture:
                _construire_note_calcul(donnees_note, site=SITE)
            self.assertIn(chemin, str(capture.exception))
            with self.assertRaises(RapportRefuse) as capture:
                verifier_etancheite(donnees)
            self.assertIn(chemin, str(capture.exception))

    def test_la_garde_juge_chaque_texte_de_cle_une_seule_fois(self):
        # ACAL1307 — une série horaire de 8 784 points répétait vingt clés :
        # 360 000 jugements de clé pour UNE note. Le verdict est mémorisé par
        # texte de clé pendant la passe, et la clé glissée au 8 000e point
        # est TOUJOURS trouvée.
        from unittest import mock

        from apps.calepinage.services import note_calcul

        donnees = resultat()
        cles_horaires = ['h%02d' % rang for rang in range(20)]
        donnees['serie_horaire'] = {'points': [
            {cle: float(rang) for cle in cles_horaires}
            for rang in range(8784)]}
        attendus = set()

        def cles(noeud):
            if isinstance(noeud, dict):
                for cle, valeur in noeud.items():
                    attendus.add(str(cle))
                    cles(valeur)
            elif isinstance(noeud, (list, tuple)):
                for valeur in noeud:
                    cles(valeur)

        cles(donnees)
        with mock.patch.object(note_calcul, '_cle_interdite',
                               wraps=note_calcul._cle_interdite) as juge:
            self.assertEqual(note_calcul.chemins_de_cout(donnees), [])
        self.assertLessEqual(juge.call_count, len(attendus))
        self.assertLess(juge.call_count, 500)

        donnees['serie_horaire']['points'][8000]['prix_achat'] = 1
        self.assertEqual(note_calcul.chemins_de_cout(donnees),
                         ['serie_horaire.points[8000].prix_achat'])

    def test_aucune_mention_de_prix_dans_la_note_rendue(self):
        html = _html_de_note_calcul(_construire_note_calcul(resultat(),
                                                            site=SITE))
        # « marge » tout court n'est PAS un mot interdit dans une pièce
        # technique : les marges du moteur sont des jeux GÉOMÉTRIQUES mesurés
        # (CAL177). Ce qui est interdit, c'est l'argent.
        for interdit in ('prix_achat', 'prix d\'achat', 'marge brute',
                         'coût de revient', 'MAD', 'DH HT'):
            self.assertNotIn(interdit, html)


class MiseEnPageTest(SimpleTestCase):
    def setUp(self):
        self.html = _html_de_note_calcul(
            _construire_note_calcul(resultat(), site=SITE))

    def test_la_provenance_est_dans_la_marge_de_chaque_page(self):
        self.assertIn('@bottom-left', self.html)
        # P96-08 : ni empreinte ni version de moteur dans la pièce remise.
        for interne in ('abababababab', 'entrée ab', 'Version du moteur'):
            self.assertNotIn(interne, self.html)
        self.assertIn('counter(page)', self.html)

    def test_les_sources_paraissent_a_cote_des_hypotheses(self):
        self.assertIn('PVGIS', self.html)
        self.assertIn('hypothèse société', self.html)

    def test_le_document_est_autonome(self):
        for interdit in ('http://', 'https://', '<img', '@import'):
            self.assertNotIn(interdit, self.html)

    def test_une_grandeur_absente_s_affiche_en_tiret_jamais_en_zero(self):
        donnees = resultat()
        donnees['production']['total'].pop('p90_kwh')
        html = _html_de_note_calcul(_construire_note_calcul(donnees, site=SITE))
        self.assertIn('<th>Production annuelle P90</th><td>—</td>', html)

    def test_p102_03_la_chute_de_tension_avec_la_longueur_utilisee(self):
        self.assertNotIn('Câbles et chutes de tension', self.html)
        donnees = resultat()
        cable = {'repere': 'W1', 'designation': 'Liaison DC', 'section_mm2': 6.0, 'longueur_m': 80.0,
                 'chute_tension_pct': 1.42, 'chute_cible_pct': 1.5, 'chute_max_pct': 3.0, 'conforme': True}
        # Longueur inconnue : la ligne est omise, jamais « 0,00 % ».
        donnees['cables'] = [cable, dict(cable, repere='W2', longueur_m=0.0, chute_tension_pct=0.0)]
        html = _html_de_note_calcul(_construire_note_calcul(donnees, site=SITE))
        bloc = html.split('Câbles et chutes de tension', 1)[1].split('</table>', 1)[0]
        for attendu in ('W1', 'Longueur utilisée', '80,0', '1,42'):
            self.assertIn(attendu, bloc)
        self.assertNotIn('W2', bloc)

    def test_p95_14_jamais_un_tableau_de_pertes_vide(self):
        def html(donnees):
            return _html_de_note_calcul(_construire_note_calcul(donnees, site=SITE))

        # Postes déclarés : le tableau d'avant.
        self.assertIn('<h2>Pertes déclarées</h2>', self.html)
        self.assertNotIn('Pertes retenues par la simulation', self.html)
        # Aucun poste déclaré : les pertes comptées par la simulation, seulement elles.
        donnees = resultat()
        donnees['pertes'] = []
        part_salissure, part_nulle, part_gain = 2.04, 0.0, 3.0
        etape = {'gain': False, 'motif_omission': '', 'source': 'societe'}
        donnees['cascade']['etapes'] = [
            dict(etape, etape='salissure', libelle='Salissure', perte_pct=part_salissure),
            dict(etape, etape='iam', libelle='Incidence', perte_pct=part_nulle),
            dict(etape, etape='bifacial', libelle='Face arrière', perte_pct=part_gain, gain=True),
            dict(etape, etape='spectral', libelle='Correction spectrale', perte_pct=None,
                 motif_omission='Effet non modélisé.')]
        retenues = html(donnees)
        self.assertIn('<h2>Pertes retenues par la simulation</h2><table><tr><th>Poste</th><th>Part</th>'
                      '<th>Source</th></tr><tr><td>Salissure</td><td>2,0', retenues)
        self.assertIn('<td>réglage société</td></tr></table>', retenues)
        for absent in ('Pertes déclarées', 'Incidence', 'Face arrière', 'Correction spectrale'):
            self.assertNotIn(absent, retenues)
        # Rien de compté, ou aucune cascade : aucun bloc.
        for cascade in ({'etapes': []}, None):
            donnees['cascade'] = cascade
            vide = html(donnees)
            self.assertNotIn('Pertes', vide)
            self.assertIn('<h2>Production attendue</h2>', vide)

    def test_les_avertissements_et_la_source_du_repere_sont_en_clair(self):
        # Lot 69 D2/D3 : aucune clé technique, aucun point décimal imprimé.
        donnees = resultat()
        donnees['avertissements'] = [
            'Courbe de base : modulées par la saisonnalité saisie (« consumption.saisons »)'
            ' : été ×1.2 (juin–septembre), hiver ×0.9.',
            'Non renseigné(s) : « FicheTechnique.degradation_annuelle_pct », '
            '« FicheTechnique.degradation_annee1_pct ».']
        html = _html_de_note_calcul(_construire_note_calcul(
            donnees, site=dict(SITE, source='lead_gps')))
        for brut in ('consumption.saisons', 'FicheTechnique', 'degradation_ann', 'lead_gps', '×1.2', '×0.9'):
            self.assertNotIn(brut, html)
        self.assertIn('consommation par saison', html)
        self.assertIn('×1,2', html)
        self.assertIn('coordonnées GPS du lead', html)

    def test_p96_05_un_avertissement_pour_l_equipe_ne_s_imprime_pas(self):
        donnees = resultat()
        donnees['avertissements'] = [
            'Longueur de chaîne calculée 6 contre 11 à la conception '
            '(écart -5) — information : le devis n’est pas modifié.']
        html = _html_de_note_calcul(_construire_note_calcul(donnees, site=SITE))
        self.assertNotIn('devis', html)
        from ..services.rapport.champs_lisibles import motif_pour_le_client

        self.assertEqual(
            motif_pour_le_client('Aucune batterie. À renseigner : Stratégie.'),
            'Aucune batterie.')
        self.assertNotIn('Avertissements du calcul', html)

    def test_le_pied_de_page_est_a_l_heure_du_maroc_et_les_milliers_espaces(self):
        from ..services import note_calcul

        pied = note_calcul._pied_de_page({'calcule_le': '2026-07-01T10:05:00Z'})
        self.assertIn('calculé le 01/07/2026 à 11 h 05', pied)
        self.assertNotIn('Z', pied)
        self.assertEqual(note_calcul._nombre_fr(9609.16, 0, 'kWh'), '9 609 kWh')
