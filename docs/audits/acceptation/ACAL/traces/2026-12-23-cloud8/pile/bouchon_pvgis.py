"""Bouchon PVGIS de la pile de preuve cloud8 (23/12/2026) — AUCUN appel réseau à PVGIS.

Chargé au démarrage de tout Python du venv de la pile par un fichier ``.pth`` (voir ``pile.sh``).
Il enveloppe ``urllib.request.urlopen`` : toute URL de l'hôte ``re.jrc.ec.europa.eu`` reçoit une
RÉPONSE FIGÉE bâtie sur les enregistrements du dépôt
(``backend/django_core/apps/calepinage/tests/fixtures_pvgis/``), même patron que
``test_acal_empreinte_simulation.py::_transport_pluriannuel`` :

* ``seriescalc`` : l'année 2020 enregistrée à Casablanca (plan le plus proche parmi sud/est/ouest),
  rejouée sur chaque année demandée ; ``components=1`` ⇒ G(i) réparti en Gb/Gd/Gr (72/25/3 %) ;
  ``pvcalculation=1`` ⇒ P = G(i) × kWc × (1 − pertes) ;
* ``printhorizon``, ``PVcalc``, ``tmy`` : l'enregistrement de Casablanca ;
* tout autre service : 404.

Les CHIFFRES de production de cette pile ne valent donc PAS preuve d'un chiffre : seuls les écrans,
phrases et états le sont. Tout autre hôte passe par ``urlopen`` d'origine.
"""
import copy
import io
import json
import pathlib
import urllib.error
import urllib.parse
import urllib.request

_HOTE = 're.jrc.ec.europa.eu'
_FIXTURES = (pathlib.Path(__file__).resolve().parents[7]
             / 'backend/django_core/apps/calepinage/tests/fixtures_pvgis')
_origine = urllib.request.urlopen
_memo = {}


def _lire(nom):
    if nom not in _memo:
        _memo[nom] = json.loads((_FIXTURES / nom).read_text(encoding='utf-8'))
    return _memo[nom]


def _un(requete, cle, defaut=None):
    return requete.get(cle, [defaut])[0]


def _serie(requete):
    aspect = float(_un(requete, 'aspect', 0) or 0)
    pente = float(_un(requete, 'angle', 15) or 15)
    cote = 'sud' if abs(aspect) < 45 else ('ouest' if aspect > 0 else 'est')
    angles = {'sud': (15, 20), 'est': (10, 15), 'ouest': (10, 15)}[cote]
    angle = min(angles, key=lambda a: abs(a - pente))
    base = _lire(f'seriescalc_casablanca_annee_2020_{cote}_{angle}.json')
    debut = int(_un(requete, 'startyear', 2020) or 2020)
    fin = int(_un(requete, 'endyear', debut) or debut)
    composantes = str(_un(requete, 'components', '0')) == '1'
    pv = str(_un(requete, 'pvcalculation', '0')) == '1'
    kwc = float(_un(requete, 'peakpower', 1) or 1)
    pertes = float(_un(requete, 'loss', 0) or 0)
    lignes = []
    for annee in range(debut, fin + 1):
        bissextile = annee % 4 == 0 and (annee % 100 != 0 or annee % 400 == 0)
        for ligne in base['outputs']['hourly']:
            if not bissextile and ligne['time'][4:8] == '0229':
                continue
            neuve = dict(ligne, time=f'{annee}{ligne["time"][4:]}')
            g = float(neuve.get('G(i)') or 0.0)
            if pv:
                neuve = {'time': neuve['time'], 'P': round(g * kwc * (1 - pertes / 100), 2),
                         **{k: v for k, v in neuve.items() if k != 'time'}}
            if composantes:
                neuve.pop('G(i)', None)
                neuve.update({'Gb(i)': round(g * 0.72, 2), 'Gd(i)': round(g * 0.25, 2),
                              'Gr(i)': round(g * 0.03, 2)})
            lignes.append(neuve)
    charge = copy.deepcopy({k: v for k, v in base.items() if k != 'outputs'})
    charge['inputs']['location'].update(latitude=float(_un(requete, 'lat', 33.57)),
                                        longitude=float(_un(requete, 'lon', -7.59)))
    charge['inputs']['meteo_data'].update(year_min=debut, year_max=fin)
    fixe = charge['inputs']['mounting_system']['fixed']
    fixe['slope']['value'] = pente
    fixe['azimuth']['value'] = aspect
    if pv:
        charge['inputs']['pv_module'].update(technology='c-Si', peak_power=kwc, system_loss=pertes)
    charge['outputs'] = {'hourly': lignes}
    return charge


def _reponse_figee(url):
    decoupe = urllib.parse.urlparse(url)
    requete = urllib.parse.parse_qs(decoupe.query)
    service = decoupe.path.rstrip('/').rsplit('/', 1)[-1].lower()
    if service == 'seriescalc':
        return _serie(requete)
    nom = {'printhorizon': 'printhorizon_casablanca.json', 'pvcalc': 'pvcalc_optimalangles_casablanca.json',
           'tmy': 'tmy_casablanca.json'}.get(service)
    return copy.deepcopy(_lire(nom)) if nom else None


class _Reponse(io.BytesIO):
    status = 200
    code = 200
    headers = {'Content-Type': 'application/json'}

    def getcode(self):
        return 200

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
        return False


def urlopen_bouchonne(cible, *args, **kwargs):
    url = cible.full_url if hasattr(cible, 'full_url') else str(cible)
    if urllib.parse.urlparse(url).hostname == _HOTE:
        charge = _reponse_figee(url)
        if charge is None:
            raise urllib.error.HTTPError(url, 404, 'bouchon PVGIS : service non figé', {}, io.BytesIO(b''))
        return _Reponse(json.dumps(charge).encode('utf-8'))
    return _origine(cible, *args, **kwargs)


urllib.request.urlopen = urlopen_bouchonne
