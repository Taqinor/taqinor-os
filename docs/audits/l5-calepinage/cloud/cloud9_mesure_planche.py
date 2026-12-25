"""Lot 69 — le temps de composition de la planche de 2 000 modules, rejouable.

Mesure ``svg_de_planche(geometrie_de_planche(LAYOUT_2000))`` (le dossier de
``apps/calepinage/tests/test_cal224_perf.py`` : 4 pans de 500 modules) sur un ou
plusieurs arbres du dépôt, sans base ni réseau, et rend un tableau court.

    python docs/audits/l5-calepinage/cloud/cloud9_mesure_planche.py [racine ...]

Sans argument : l'arbre où vit ce script. Pour comparer à un autre commit :

    git worktree add /tmp/ref 930d66a9f0
    python docs/audits/l5-calepinage/cloud/cloud9_mesure_planche.py /tmp/ref .

Chaque arbre est mesuré dans un processus à part (``APPELS`` appels après un
tour de chauffe, ``TOURS`` tours ; variables d'environnement, défaut 20 et 3).
La sortie identique à l'octet se prouve ailleurs : ``PlancheAuMemeOctetTest``.
"""
import json
import math
import os
import statistics
import subprocess
import sys
import time
from pathlib import Path


def layout_synthetique(pans, par_pan):
    """Le dossier de ``test_cal224_perf._layout_synthetique`` (copié : un ancien commit ne l'a pas)."""
    m_lat, m_lng = 111320.0, 111320.0 * math.cos(math.radians(33.5))

    def deg(x, y):
        return [-7.6 + x / m_lng, 33.5 + y / m_lat]
    zones, x0 = [], 0.0
    largeur, hauteur = 25 * 1.15 + 2.0, math.ceil(par_pan / 25) * 2.30 + 2.0
    for p in range(pans):
        zones.append({'id': f'z{p + 1}', 'label': f'Pan {p + 1}', 'vertices': [
            deg(x0, 0), deg(x0 + largeur, 0), deg(x0 + largeur, hauteur), deg(x0, hauteur)],
            'geometry': {'azimuthDeg': 180.0, 'tiltDeg': 10.0, 'count': par_pan, 'origin': deg(x0, 0),
                         'panels': [{'cx': 1.575 + (i % 25) * 1.15, 'cy': 2.15 + (i // 25) * 2.30}
                                    for i in range(par_pan)]}})
        x0 += largeur + 5.0
    contour = [deg(0, 0), deg(x0, 0), deg(x0, hauteur), deg(0, hauteur)]
    return {'version': 2, 'panelWatt': 550, 'zones': zones, 'outline': [[lat, lng] for lng, lat in contour]}


def mesurer(racine, appels):
    """Dans CE processus : les durées (ms) de ``appels`` compositions sur l'arbre ``racine``."""
    sys.path.insert(0, str(Path(racine) / 'backend' / 'django_core'))
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'erp_agentique.settings.dev')
    import django
    django.setup()
    from apps.calepinage.services.planche import geometrie_de_planche, svg_de_planche

    dossier = layout_synthetique(4, 500)

    def composer():
        return svg_de_planche(geometrie_de_planche(dossier), titre='ACON51', pied='ACON51')
    octets = len(composer().encode('utf-8'))  # tour de chauffe, hors mesure
    durees = []
    for _ in range(appels):
        debut = time.perf_counter()
        composer()
        durees.append((time.perf_counter() - debut) * 1000)
    return {'meilleur': min(durees), 'mediane': statistics.median(durees),
            'moyenne': statistics.mean(durees), 'octets': octets}


def main(racines):
    appels, tours = int(os.environ.get('APPELS', '20')), int(os.environ.get('TOURS', '3'))
    print('charge de la machine : %s' % ' '.join('%.1f' % c for c in os.getloadavg()))
    print('| arbre | tour | meilleur ms | médiane ms | moyenne ms | octets |')
    print('|---|---|---|---|---|---|')
    for racine in racines:
        racine = str(Path(racine).resolve())
        commit = subprocess.run(['git', '-C', racine, 'rev-parse', '--short=10', 'HEAD'],
                                capture_output=True, text=True).stdout.strip() or '?'
        for tour in range(1, tours + 1):
            sortie = subprocess.run([sys.executable, __file__, '--un-arbre', racine, str(appels)],
                                    capture_output=True, text=True)
            if sortie.returncode:
                print('| %s | %d | échec : %s | | | |' % (commit, tour, sortie.stderr.strip().splitlines()[-1]))
                continue
            m = json.loads(sortie.stdout.strip().splitlines()[-1])
            print('| %s | %d | %.1f | %.1f | %.1f | %d |' % (
                commit, tour, m['meilleur'], m['mediane'], m['moyenne'], m['octets']))


if __name__ == '__main__':
    if sys.argv[1:2] == ['--un-arbre']:
        print(json.dumps(mesurer(sys.argv[2], int(sys.argv[3]))))
    else:
        main(sys.argv[1:] or [Path(__file__).resolve().parents[4]])
