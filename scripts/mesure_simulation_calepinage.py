"""Lot 21 — mesure de la simulation d'un petit calepinage (1 pan, 6 modules, PVGIS 2020 rejoué).

Sert à mesurer AVANT / APRÈS une optimisation de la chaîne de pertes, et à prouver que la sortie
ne change pas (le JSON complet est écrit, champs horodatés compris : comparer hors ``obtenue_le``,
``calcule_le`` et ``duree_s``). Aucun réseau, aucune base : SimpleTestCase-like, Django configuré.

Conteneur JETABLE (image du backend, worktree monté en lecture seule, sans réseau) :
    docker run --rm --network none -e PYTHONDONTWRITEBYTECODE=1
      -v <worktree>/backend/django_core:/app:ro -v <worktree>/STAGES.py:/opt/STAGES.py:ro
      -v <dossier de sortie>:/scratch -v <worktree>/scripts:/scripts:ro
      -w /app <image backend> python /scripts/mesure_simulation_calepinage.py <etiquette> <annees> [profil]

<annees> = 1 (8 784 h réelles) ou N > 1 : l'année 2020 recopiée sur N années (29 février retiré des
années non bissextiles) — pour la DURÉE d'une fenêtre pluriannuelle seulement, pas pour ses chiffres.
Écrit <sortie>/sortie_<etiquette>_<annees>.json et <sortie>/prof_<etiquette>_<annees>.txt
(``MESURE_SORTIE`` change le dossier, ``/scratch`` par défaut).
"""
import cProfile
import copy
import io
import json
import os
import pstats
import sys
import time
import urllib.parse

sys.path.insert(0, '/app')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'erp_agentique.settings.dev')
import django  # noqa: E402

django.setup()

from apps.calepinage.tests import test_golden_trois_projets as g  # noqa: E402
from apps.calepinage.services.pvgis_serie import ClientPvgis, _Cache  # noqa: E402
from apps.calepinage.services.simulation import simuler_calepinage  # noqa: E402
from apps.calepinage.tests.test_calx5_simulation import MATERIEL, _Calepinage  # noqa: E402

SORTIE = os.environ.get('MESURE_SORTIE', '/scratch')
etiquette = sys.argv[1] if len(sys.argv) > 1 else 'x'
ANNEES = int(sys.argv[2]) if len(sys.argv) > 2 else 1
PROFIL = len(sys.argv) > 3 and sys.argv[3] == 'profil'
DEBUT, FIN = 2020 - ANNEES + 1, 2020
ACCES = [0.97, 0.95, 0.93, 0.91, 0.89, 0.87]
LAYOUT = {
    'version': 2, 'pin': g.LAYOUT_PIN,
    'zones': [{'id': 'z1', 'label': 'PAN-SUD', 'geometry': {
        'count': 6, 'azimuthDeg': 180.0, 'tiltDeg': 15.0,
        'family': 'surimposition',
        'solarAccess': {'values': ACCES, 'method': {
            'horizon': False, 'rangees': False, 'nom': 'shadingEngine roofPro11'}},
        'skyViewFactor': {'facteur': 0.93, 'methode': {
            'diffus': 'isotrope', 'horizon': False,
            'resolution': 'centres_de_modules'}},
    }}]}


def _bissextile(annee):
    return annee % 4 == 0 and (annee % 100 != 0 or annee % 400 == 0)


def _pluriannuel(texte):
    doc = json.loads(texte)
    base = doc['outputs']['hourly']
    lignes = []
    for annee in range(DEBUT, FIN + 1):
        for ligne in base:
            if ligne['time'][4:8] == '0229' and not _bissextile(annee):
                continue
            copie = dict(ligne)
            copie['time'] = str(annee) + ligne['time'][4:]
            lignes.append(copie)
    doc['outputs']['hourly'] = lignes
    doc['inputs']['meteo_data']['year_min'] = DEBUT
    doc['inputs']['meteo_data']['year_max'] = FIN
    return json.dumps(doc)


def _transport(url, timeout_s):
    statut, texte = g._transport(url, timeout_s)
    requete = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    if statut == 200 and ANNEES > 1 and 'startyear' in requete:
        texte = _pluriannuel(texte)
    return statut, texte


class _Client:
    def __init__(self):
        self._client = ClientPvgis(_transport, cache=_Cache(), dormir=lambda _s: None)

    def serie_irradiance(self, **parametres):
        return self._client.serie_irradiance(**parametres)


def _reglages():
    reglages = g._reglages()
    reglages['simulation']['fenetre_annees']['valeur'] = [DEBUT, FIN]
    return reglages


def lancer():
    calepinage = _Calepinage(layout=copy.deepcopy(LAYOUT), pertes=g.POSTES)
    materiel = copy.deepcopy(MATERIEL)
    materiel['onduleur']['ac_kw'] = 30.0
    return simuler_calepinage(calepinage, client=_Client(), materiel=materiel,
                              reglages=_reglages(), enregistrer=False)


HORODATES = {'obtenue_le', 'calcule_le', 'genere_le', 'date_calcul', 'horodatage_calcul',
             'duree_calcul_s', 'duree_s'}


def _feuilles(valeur, chemin=''):
    if isinstance(valeur, dict):
        for cle in sorted(valeur):
            yield from _feuilles(valeur[cle], f'{chemin}.{cle}')
    elif isinstance(valeur, (list, tuple)):
        for rang, item in enumerate(valeur):
            yield from _feuilles(item, f'{chemin}[{rang}]')
    else:
        yield chemin, valeur


def _normalise(rendu):
    return json.loads(json.dumps(rendu, default=str, sort_keys=True, ensure_ascii=False))


lancer()  # chauffe : imports à froid hors mesure
profil = cProfile.Profile() if PROFIL else None
debut = time.perf_counter()
if profil:
    profil.enable()
rendu = lancer()
if profil:
    profil.disable()
duree1 = time.perf_counter() - debut
debut = time.perf_counter()
rendu2 = lancer()
duree2 = time.perf_counter() - debut

a, b = _normalise(rendu), _normalise(rendu2)
fa, fb = dict(_feuilles(a)), dict(_feuilles(b))
diff = sorted(k for k in set(fa) | set(fb) if fa.get(k) != fb.get(k))
with open(f'{SORTIE}/sortie_{etiquette}_{ANNEES}.json', 'w', encoding='utf-8') as f:
    json.dump(a, f, sort_keys=True, ensure_ascii=False)
with open(f'{SORTIE}/prof_{etiquette}_{ANNEES}.txt', 'w', encoding='utf-8') as f:
    f.write(f'annees={ANNEES} run1_s={duree1:.2f} run2_s={duree2:.2f} feuilles={len(fa)}'
            f' ecarts_entre_deux_runs={len(diff)}\n')
    for k in diff[:15]:
        f.write(f'  ECART {k}: {fa.get(k)!r} / {fb.get(k)!r}\n')
    if profil:
        flux = io.StringIO()
        stats = pstats.Stats(profil, stream=flux)
        stats.sort_stats('cumulative').print_stats(30)
        stats.sort_stats('tottime').print_stats(20)
        f.write(flux.getvalue())
print(f'{etiquette} annees={ANNEES}: run1={duree1:.2f}s run2={duree2:.2f}s ecarts={len(diff)}')
