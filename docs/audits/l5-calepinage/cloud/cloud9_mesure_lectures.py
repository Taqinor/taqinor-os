"""Lot 69 — temps et requêtes SQL de l'aperçu du générateur et des lectures de l'étape Électrique.

Rejouable sans modèle, aucun appel réseau (``urlopen`` est coupé), rien d'écrit durablement (chaque
dossier est bâti par les fabriques des tests dans une transaction annulée). Rend un tableau court.

    cd backend/django_core
    DB_NAME=<base> python ../../docs/audits/l5-calepinage/cloud/cloud9_mesure_lectures.py [racine du code]

``racine du code`` : l'arbre dont le CODE est mesuré (défaut : celui où vit ce script). Pour un « avant » :

    git worktree add /tmp/avant origin/main
    DB_NAME=avant python docs/audits/l5-calepinage/cloud/cloud9_mesure_lectures.py /tmp/avant

Les dossiers sont toujours ceux de CET arbre (``test_calx390_budgets_requetes`` et
``test_pv78_conception_lead``), chargés par-dessus le code mesuré : mêmes dossiers, deux codes.
Une base de test par arbre (``test_<DB_NAME>``, gardée) : les modèles peuvent différer.
L'identité des sorties se prouve ailleurs (``IdentiteDesLecturesTest``, ``ApercuIdentiqueTests``).
"""
import importlib.util
import os
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parents[4]
RACINE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ICI
APPELS = int(os.environ.get('APPELS', '5'))
MODULES = ('apps.calepinage.tests.test_calx390_budgets_requetes', 'apps.ventes.tests.test_pv78_conception_lead')


def _horloge():
    """L'horloge du système : les fabriques de l'aperçu figent ``time.perf_counter``, pas celle-ci."""
    return time.clock_gettime(time.CLOCK_MONOTONIC)


def _coupe(*_args, **_kwargs):
    raise OSError('mesure hors réseau')


def _module_de_cet_arbre(nom):
    """Le module de test de CET arbre, posé sous son nom dans le code mesuré."""
    fichier = ICI / 'backend' / 'django_core' / (nom.replace('.', '/') + '.py')
    spec = importlib.util.spec_from_file_location(nom, fichier)
    module = importlib.util.module_from_spec(spec)
    sys.modules[nom] = module
    spec.loader.exec_module(module)
    return module


def _mesurer(appel):
    """``(meilleur ms, médiane ms, requêtes SQL)`` : un tour de chauffe, ``APPELS`` appels, puis un appel compté."""
    from django.core.cache import cache
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    appel()
    durees = []
    for _ in range(APPELS):
        debut = _horloge()
        appel()
        durees.append((_horloge() - debut) * 1000)
    cache.clear()
    with CaptureQueriesContext(connection) as lues:
        appel()
    return min(durees), statistics.median(durees), len(lues.captured_queries)


def _dans_une_transaction_annulee(classe, corps):
    from django.db import transaction

    essai = classe(next(nom for nom in dir(classe) if nom.startswith('test_')))
    with transaction.atomic():
        try:
            essai.setUp()
            corps(essai)
        finally:
            essai.doCleanups()
            transaction.set_rollback(True)


def _electrique(module, lignes):
    def corps(essai):
        for dossier in essai.dossiers:
            for nom, appel in essai.lectures(dossier).items():
                lignes.append(('Électrique, %s : %s' % (dossier, nom),) + _mesurer(appel))
    _dans_une_transaction_annulee(module.IdentiteDesLecturesTest, corps)


#: Les cinq aperçus figés par ``ApercuIdentiqueTests`` : (libellé, dossier, corps).
APERCUS = (
    ('résidentiel libre', 'res_facture_dirhams', {'entrees': {}, 'imposes': {}}),
    ('résidentiel, saisies de l\'écran', 'res_conception_electrique', {
        'imposes': {}, 'entrees': {'facture_hiver': '2400', 'facture_ete': '3100', 'ete_differente': True}}),
    ('résidentiel, 9 panneaux imposés', 'res_conception_electrique', {'entrees': {}, 'imposes': {'nb_panneaux': 9}}),
    ('commercial, deux options', 'ci_commercial_deux_options', {'entrees': {}, 'imposes': {}}),
    ('agricole', 'agr_pompe_courbe', {'entrees': {}, 'imposes': {}}),
)


def _apercus(module, lignes):
    from apps.stock.models import Produit

    for libelle, cas, corps_du_cas in APERCUS:
        def corps(essai, cas=cas, corps_du_cas=corps_du_cas, libelle=libelle):
            api, company, lead = essai._preparer(cas)
            envoi = dict(corps_du_cas)
            if envoi['imposes']:
                envoi['imposes'] = dict(envoi['imposes'], panneau_produit_id=Produit.objects.get(
                    company=company, nom='Panneau Jinko 550W').pk)
            lignes.append(('Aperçu, %s' % libelle,) + _mesurer(lambda: essai._apercu(api, lead, **envoi)))
        _dans_une_transaction_annulee(module.ApercuIdentiqueTests, corps)


def main():
    urllib.request.urlopen = _coupe
    sys.path.insert(0, str(RACINE / 'backend' / 'django_core'))
    os.chdir(RACINE / 'backend' / 'django_core')
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'erp_agentique.settings.dev')
    import django
    django.setup()
    import logging
    from django.conf import settings
    from django.test.runner import DiscoverRunner
    from django.test.utils import setup_test_environment

    logging.disable(logging.CRITICAL)
    setup_test_environment()
    settings.DEBUG = False
    DiscoverRunner(keepdb=True, verbosity=0).setup_databases()
    electrique, apercu = (_module_de_cet_arbre(nom) for nom in MODULES)
    lignes = []
    electrique.setUpModule()
    try:
        _electrique(electrique, lignes)
    finally:
        getattr(electrique, 'tearDownModule', lambda: None)()
    _apercus(apercu, lignes)
    commit = subprocess.run(['git', '-C', str(RACINE), 'rev-parse', '--short=10', 'HEAD'],
                            capture_output=True, text=True).stdout.strip() or '?'
    print('code mesuré : %s ; charge de la machine : %s ; %d appels par ligne' % (
        commit, ' '.join('%.1f' % c for c in os.getloadavg()), APPELS))
    print('| lecture | meilleur ms | médiane ms | requêtes SQL |')
    print('|---|---|---|---|')
    for nom, meilleur, mediane, requetes in lignes:
        print('| %s | %.0f | %.0f | %d |' % (nom, meilleur, mediane, requetes))


if __name__ == '__main__':
    main()
