# -*- coding: utf-8 -*-
"""ACAL10 → ACAL173 — les contrats ventes F06 posés SEULS sur main (PACT10)
portent leurs clés, et la moitié servie (``fiche_batterie``, ACAL173) rend
EXACTEMENT les clés de l'exemple.

Test-du-test : retirer une clé de ``fiche_batterie`` (ou de ``source_entree``)
dans un exemple ⇒ ``test_cles_presentes_dans_les_exemples`` échoue ; ajouter
une clé au servi sans l'écrire au contrat ⇒ idem.

La moitié servie de ``source_entree`` (conception électrique) est livrée par
ACAL165 : la clé vit désormais DANS ``exemple`` (comparé à la sortie réelle par
``test_pv41_conception_electrique``) ; ce test en garde les valeurs admises.
"""
import ast
import json
import re
from decimal import Decimal
from pathlib import Path

from django.test import SimpleTestCase

from apps.ventes.public.payload_batterie import _fiche_batterie_publique
from core.electrique.chaines import concevoir_chaines
from core.electrique.types import (
    EntreeElectrique, GroupePan, SpecModule, SpecOnduleur)

SAMPLES = Path(__file__).resolve().parents[1] / 'contract_samples'
BACKEND = SAMPLES.parents[2]
DEPOT = BACKEND.parents[1]
BOUTON_CONSO = 'Affiner ma consommation'

CLES_FICHE_BATTERIE = {
    'rendement_ar_pct', 'dod_pct', 'source', 'simulation_omise_motif'}
CLES_SOURCE_ENTREE = {'temperatures', 'longueurs', 'regime'}
# ACAL991 — échantillons de ventes lus ici : couverture_batterie,
# conception_electrique, chiffrage_conception (porte unique de chiffrage).
CLES_GRANDEURS_CHIFFRAGE = (
    'kwc', 'production_annuelle_kwh', 'economie_annee1_mad',
    'autoconsommation_pct')
ETATS_CHIFFRAGE = ('servi', 'omis', 'non_servi', 'indisponible')


def _contrat(nom):
    return json.loads((SAMPLES / nom).read_text(encoding='utf-8'))


class _Fiche:
    type_fiche = 'batterie'
    bat_kwh_nominal = bat_kwh_usable = bat_v_nominal = None
    bat_max_charge_kw = None
    bat_dod_pct = Decimal('90.0')
    bat_rendement_ar_pct = Decimal('94.0')


class _Produit:
    fiche_technique = _Fiche()


class _Ligne:
    produit = _Produit()
    quantite = 1
    designation = 'Batterie Dyness 5 kWh'


class _Devis:
    class lignes:  # imite le manager ``devis.lignes``
        @staticmethod
        def all():
            return [_Ligne()]


class Contrats(SimpleTestCase):

    def test_cles_presentes_dans_les_exemples(self):
        batterie = _contrat('couverture_batterie.json')
        self.assertEqual(batterie['endpoint'],
                         'GET /api/django/public/proposal/<token>/data/')
        servi = _fiche_batterie_publique(_Devis())
        self.assertIsNotNone(servi)
        for exemple in ('exemple', 'exemple_autonomie_atteignable'):
            with self.subTest(contrat='couverture_batterie', exemple=exemple):
                fiche = batterie[exemple]['fiche_batterie']
                self.assertEqual(set(fiche), CLES_FICHE_BATTERIE)
                self.assertEqual(set(fiche), set(servi))
                self.assertIn(fiche['source'], ('fiche', None))
        # Les deux états du contrat : fiche muette ⇒ null + motif ; fiche
        # complète ⇒ rendement sourcé, pas de motif.
        muette = batterie['exemple']['fiche_batterie']
        self.assertIsNone(muette['rendement_ar_pct'])
        self.assertTrue(muette['simulation_omise_motif'])
        complete = batterie['exemple_autonomie_atteignable']['fiche_batterie']
        self.assertEqual(complete['source'], 'fiche')
        self.assertIsNone(complete['simulation_omise_motif'])

        electrique = _contrat('conception_electrique.json')
        source = electrique['exemple']['source_entree']
        self.assertEqual(set(source), CLES_SOURCE_ENTREE)
        for valeur in source.values():
            self.assertIn(valeur, ('calepinage', 'surcharge', 'defaut'))
        # ACAL2159 (D1) — la clé facultative servie pour un champ au sol, et sa seule valeur.
        from apps.ventes.electrical_service import GROUPES_SURFACES
        self.assertEqual(electrique['source_entree_facultatif'], {'groupes': [GROUPES_SURFACES]})
        self.assertFalse(set(electrique['source_entree_facultatif']) & CLES_SOURCE_ENTREE)

        # ACAL991 — chiffrage : quatre clés par grandeur, option de
        # l'économie, trois marchés, grandeur non servie motivée, aucun prix.
        chiffrage = _contrat('chiffrage_conception.json')
        exemples = [k for k in chiffrage if k.startswith('exemple')]
        self.assertEqual({chiffrage[k]['marche'] for k in exemples},
                         {'residentiel', 'industriel', 'agricole'})
        for nom in exemples:
            ex = chiffrage[nom]
            self.assertNotIn('prix', json.dumps(ex))
            omises = {o['grandeur'] for o in ex['omissions'] if o['motif']}
            for g in CLES_GRANDEURS_CHIFFRAGE:
                with self.subTest(contrat='chiffrage', ex=nom, grandeur=g):
                    self.assertTrue(
                        {'valeur', 'unite', 'source', 'etat'} <= set(ex[g]))
                    self.assertIn(ex[g]['etat'], ETATS_CHIFFRAGE)
                    self.assertTrue(ex[g]['etat'] == 'servi' or g in omises)
            eco = ex['economie_annee1_mad']
            if eco['etat'] == 'servi':
                self.assertIn(eco['option'],
                              ('sans_batterie', 'avec_batterie'))


def _phrases_ecretage(noeud):
    """Toutes les phrases de l'exemple qui portent l'écrêtage permanent."""
    if isinstance(noeud, str):
        if 'écrêtage permanent' in noeud:
            yield noeud
    elif isinstance(noeud, dict):
        for valeur in noeud.values():
            yield from _phrases_ecretage(valeur)
    elif isinstance(noeud, list):
        for valeur in noeud:
            yield from _phrases_ecretage(valeur)


class ExempleEtudeHoraireEcretage(SimpleTestCase):
    """ADEV128 — l'exemple ``etude_horaire.json`` dit la cause servie par le
    moteur (une chaîne seule dont l'Imp dépasse : « ce panneau ne convient
    pas à cet onduleur »), jamais l'ancien conseil de répartition.
    Mutant : remettre « répartir une chaîne par entrée MPPT » ⇒ échec."""

    def test_l_exemple_dit_la_phrase_d_ecretage_servie(self):
        module = SpecModule(
            vmp_v=40.4, voc_v=48.3, isc_a=18.59, imp_a=17.59, pmax_wc=710.0,
            temp_coeff_voc_pct_c=-0.25, temp_coeff_pmax_pct_c=-0.29)
        onduleur = SpecOnduleur(
            n_mppt=1, mppt_v_min=200.0, mppt_v_max=650.0, v_max_abs=800.0,
            i_max_mppt_a=13.5, isc_max_mppt_a=None, ac_kw=10.0, phases=3,
            rendement_euro_pct=97.0, v_demarrage_v=160.0)
        res = concevoir_chaines(EntreeElectrique(
            module=module, onduleur=onduleur,
            groupes=(GroupePan('Toiture', 7, 180.0, 15.0),),
            phases=3, longueur_chaine_forcee=7))
        servies = [a for a in res.alertes if 'écrêtage permanent' in a]
        self.assertEqual(len(servies), 1, res.alertes)
        # La phrase servie, de « entrée MPPT » à la fin : celle de l'exemple.
        servie = servies[0][servies[0].index('entrée MPPT'):]
        self.assertIn('ce panneau ne convient pas à cet onduleur', servie)
        exemple = _contrat('etude_horaire.json')
        phrases = list(_phrases_ecretage(exemple))
        self.assertTrue(phrases)
        for phrase in phrases:
            with self.subTest(phrase=phrase[-120:]):
                self.assertIn(servie.split(' : ', 1)[1], phrase)
                self.assertIn('17,6 A', phrase)
                self.assertIn('13,5 A', phrase)
                self.assertNotIn('répartir', phrase)


def _chaines_json(valeur):
    if isinstance(valeur, str):
        yield valeur
    elif isinstance(valeur, list):
        for element in valeur:
            yield from _chaines_json(element)
    elif isinstance(valeur, dict):
        for cle, element in valeur.items():
            if not cle.endswith('_note'):  # note de contrat, destinée au développeur
                yield from _chaines_json(element)


def _chaines_python(source):
    arbre = ast.parse(source)
    docs = {id(n.value) for n in ast.walk(arbre) if isinstance(n, ast.Expr)}
    return [n.value for n in ast.walk(arbre)
            if isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in docs]


def _lignes_ecran(source):
    sans_blocs = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
    return [re.sub(r'(^|\s)//.*$', '', ligne) for ligne in sans_blocs.splitlines()]


def _textes_qui_citent(motif):
    """``(fichier, texte)`` de chaque texte SERVI citant ``motif`` : chaînes Python (hors docstrings),
    JSON de données et de contrat, code d'écran (hors commentaires, tests et le panneau lui-même)."""
    sources = [(racine, '*.py', _chaines_python) for racine in (BACKEND / 'apps', BACKEND / 'core')]
    sources += [(BACKEND / 'apps', '*.json', lambda s: list(_chaines_json(json.loads(s))))]
    sources += [(DEPOT / ecran, ext, _lignes_ecran) for ecran in ('frontend/src', 'apps/web/src')
                for ext in ('*.js', '*.jsx', '*.ts', '*.tsx', '*.astro')]
    for racine, extension, lire in sources:
        for chemin in sorted(racine.rglob(extension)):
            nom = chemin.name
            if ({'tests', 'migrations', 'node_modules', '__golden__'} & set(chemin.parts)
                    or nom.startswith('test') or '.test.' in nom or nom.endswith('.schema.json')
                    or nom == 'consumptionMarkup.ts'):
                continue
            if extension == '*.json' and not {'data', 'contract_samples'} & set(chemin.parts):
                continue
            source = chemin.read_text(encoding='utf-8')
            if motif not in source:
                continue
            for texte in lire(source):
                if motif in texte:
                    yield chemin, texte


class TextesConsommationDuReleveTests(SimpleTestCase):
    """TEXTES — aucune « étape Consommation » n'existe au calepinage : le relevé CSV s'importe et se
    remplace dans « Affiner ma consommation », à l'étape Panneaux, visible en mode Expert seulement."""

    def test_le_message_du_releve_nomme_le_vrai_endroit(self):
        from apps.ventes.conception.consommation_imposee import MESSAGE_RELEVE
        self.assertIn('« Reprendre du lead »', MESSAGE_RELEVE)
        self.assertIn('« Affiner ma consommation » à l\'étape Panneaux du calepinage, en mode Expert.',
                      MESSAGE_RELEVE)
        self.assertIn('(« Affiner ma consommation », étape Panneaux, en mode Expert)',
                      (SAMPLES / 'conception_lead.json').read_text(encoding='utf-8'))

    def test_un_texte_servi_qui_cite_le_bouton_dit_l_etape_et_le_mode(self):
        """Le panneau est masqué en mode Guidé : toutes les sources servies sont balayées."""
        fautifs = [
            '%s : %s' % (chemin.relative_to(DEPOT), texte[:90])
            for chemin, texte in _textes_qui_citent(BOUTON_CONSO)
            if 'étape Panneaux' not in texte.replace('’', "'") or 'mode Expert' not in texte]
        self.assertEqual(fautifs, [])

    def test_les_textes_ecrits_hors_python_suivent_la_formule(self):
        from core.calepinage.lieux_atelier import lieu_affiner_consommation
        for relatif in ('backend/django_core/apps/calepinage/data/explications.json',
                        'backend/django_core/apps/calepinage/contract_samples/calepinage_resultat.json',
                        'frontend/src/features/calepinage/production/chiffresServis.js'):
            with self.subTest(fichier=relatif):
                texte = (DEPOT / relatif).read_text(encoding='utf-8').replace('’', "'")
                self.assertIn(lieu_affiner_consommation(), texte)

    def test_aucun_texte_servi_ne_cite_une_etape_consommation(self):
        apps_dir = SAMPLES.parents[1]
        fautifs = []
        for chemin in sorted(apps_dir.rglob('*.py')):
            if {'tests', 'migrations'} & set(chemin.parts) or chemin.name.startswith('test'):
                continue
            for noeud in ast.walk(ast.parse(chemin.read_text(encoding='utf-8'))):
                if isinstance(noeud, ast.Constant) and isinstance(noeud.value, str) \
                        and 'étape Consommation' in noeud.value:
                    fautifs.append(str(chemin.relative_to(apps_dir)))
        for chemin in sorted(apps_dir.glob('*/contract_samples/*.json')):
            if 'étape Consommation' in chemin.read_text(encoding='utf-8'):
                fautifs.append(str(chemin.relative_to(apps_dir)))
        self.assertEqual(fautifs, [])
