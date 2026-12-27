"""PEM2 — le registre découvre les gestes que chaque app déclare."""
import importlib
import sys
import tempfile
from dataclasses import fields
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase

from apps.onboarding import registre_gestes as registre
from apps.onboarding.tests.test_prise_en_main_contrat import (
    CLES_REGISTRE, echantillon)

CHAMPS = {
    'cle': 'creer_devis', 'version': 1, 'role': 'Commercial',
    'palier': 'cette_semaine', 'ordre': 2, 'droit': 'ventes_creer',
    'titre': 'Faire un premier devis', 'pourquoi': 'Le client a un prix.',
    'se_coche_quand': 'un devis est créé', 'module': 'Devis',
    'chemin': '/ventes/devis/nouveau', 'ancre': 'geste-creer-devis',
    'preuve': 'evenement:devis_sent'}


def source(*gestes):
    lignes = ''.join(
        f'GestePriseEnMain(lire=lambda **k: None, **{g!r}),' for g in gestes)
    return ('from apps.onboarding.registre_gestes import '
            f'GestePriseEnMain, declarer\nGESTES = declarer({lignes})\n')


class RegistreTests(SimpleTestCase):
    def installer(self, **apps):
        """Écrit de vraies apps sur le disque ; ``None`` = sans le fichier."""
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        for nom, contenu in apps.items():
            paquet = Path(dossier.name) / nom
            paquet.mkdir()
            (paquet / '__init__.py').touch()
            if contenu is not None:
                (paquet / 'prise_en_main.py').write_text(
                    contenu, encoding='utf-8')
        for remplace in (
                mock.patch.dict(sys.modules),
                mock.patch.object(sys, 'path', [dossier.name, *sys.path]),
                mock.patch.object(
                    registre.django_apps, 'get_app_configs',
                    lambda: [SimpleNamespace(name=nom) for nom in apps])):
            remplace.start()
            self.addCleanup(remplace.stop)
        importlib.invalidate_caches()

    def refuse(self, motif):
        with self.assertRaisesRegex(registre.RegistreGestesError, motif):
            registre.collecter_gestes()

    def test_app_factice_decouverte(self):
        self.installer(app_factice=source(CHAMPS), app_sans_fichier=None)
        gestes = registre.collecter_gestes()
        self.assertEqual(list(gestes), ['creer_devis'])
        for champ, valeur in CHAMPS.items():
            self.assertEqual(getattr(gestes['creer_devis'], champ), valeur)
        self.assertEqual(gestes['creer_devis'].evenements, ('devis_sent',))

    def test_cle_en_double_refusee(self):
        self.installer(app_une=source(CHAMPS), app_deux=source(CHAMPS))
        self.refuse('app_deux.*creer_devis.*app_une')

    def test_champ_manquant_nomme_l_app(self):
        sans_preuve = {k: v for k, v in CHAMPS.items() if k != 'preuve'}
        self.installer(app_factice=source(sans_preuve))
        self.refuse('app_factice.*preuve')

    def test_fichier_casse_jamais_ignore(self):
        self.installer(app_cassee='import module_qui_n_existe_pas\n')
        self.refuse('app_cassee.*module_qui_n_existe_pas')

    def test_gestes_du_role_et_du_droit(self):
        autres = [{**CHAMPS, 'cle': 'file', 'palier': 'aujourd_hui'},
                  {**CHAMPS, 'cle': 'pdf', 'droit': 'ventes_pdf'},
                  {**CHAMPS, 'cle': 'scan', 'role': 'Technicien'}]
        self.installer(app_factice=source(CHAMPS, *autres))
        user = SimpleNamespace(
            role=SimpleNamespace(nom='Commercial'),
            has_erp_permission=lambda code: code == 'ventes_creer')
        self.assertEqual(
            [g.cle for g in registre.gestes_pour(user)],
            ['file', 'creer_devis'])

    def test_famille_de_role(self):
        """« Commercial » couvre ses déclinaisons, jamais un nom voisin."""
        self.installer(app_factice=source(CHAMPS))
        for role, attendu in (
                ('Commercial', 1), ('Commercial terrain', 1),
                ('Commercial responsable', 1), ('Commerciale', 0),
                ('Technicien', 0), ('', 0), (None, 0)):
            with self.subTest(role=role):
                user = SimpleNamespace(
                    role=SimpleNamespace(nom=role),
                    has_erp_permission=lambda code: True)
                self.assertEqual(len(registre.gestes_pour(user)), attendu)

    def test_champs_du_contrat(self):
        champs = {f.name for f in fields(registre.GestePriseEnMain)}
        # `lire`, `offert`, `montrer` : du code, hors du contrat servi.
        self.assertEqual(champs - {'lire', 'offert', 'montrer'}, CLES_REGISTRE - {
            'en_service', 'masque', 'essentiel'})

    def test_semaine_commerciale_dans_l_ordre_du_parcours(self):
        # « Visite d'abord, signature après » : la visite se propose une fois
        # le premier devis envoyé (devis, visite, devis final).
        attendu = ['creer_devis', 'voir_pdf_devis', 'envoyer_devis',
                   'planifier_visite', 'terminer_visite']
        declares = [c for c, g in registre.collecter_gestes().items()
                    if (g.role, g.palier) == ('Commercial', 'cette_semaine')]
        self.assertEqual(declares, attendu)
        # Les échantillons servent les écrans : même ordre.
        moi, suivi = echantillon('moi'), echantillon('suivi')['exemple']
        blocs = [moi['exemple'], moi['exemple_valide'], *suivi['employes']]
        for palier in (p for b in blocs for p in b['paliers']):
            cles = [g['cle'] for g in palier['gestes'] if g['cle'] in attendu]
            self.assertEqual(cles, [c for c in attendu if c in cles])
        self.assertEqual(
            [g['cle'] for g in echantillon('registre')['exemple']['gestes']
             if g['cle'] in attendu], attendu)

    def test_ecran_nomme_comme_le_menu(self):
        # Z5-7 — les libellés du menu (`module.config.jsx` du frontend).
        menu = {'/crm/relances': 'Suivi des relances',
                '/ventes/paiements': 'Encaissements'}
        servis = {(g.chemin, g.module)
                  for app in ('apps.crm', 'apps.facturation')
                  for g in registre._gestes_de_l_app(app) if g.chemin in menu}
        self.assertEqual(servis, set(menu.items()))
