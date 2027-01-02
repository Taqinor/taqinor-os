"""SPL70 — golden STATIQUE de la scission de `apps/crm` (capture seule).

Aucun filet ne prouvait qu'un déplacement de la famille SPL74-SPL95 garde la
sortie à l'identique. Ce module écrit UN json PAR SURFACE sous
`golden/scission_crm/` (jamais un json unique : une tâche qui ajoute un champ
ou une @action re-capture SES seuls fichiers) :

1. `routes__<ViewSet>.json` — motif, nom, classe de vue et actions_map de
   chaque route de `apps.crm.urls` (vues simples : `routes__vues_simples`).
2. `permissions__<ViewSet>.json` — pour chaque viewset du routeur x (actions
   standard + `get_extra_actions()`) x méthode HTTP : la liste des
   permissions (classe + code fin) rendue par `get_permissions()` ; y compris
   `__action_absente__`, qui prouve le repli final.
3. `serialiseur__<Classe>.json` — champs dans l'ordre (nom, classe de champ,
   read_only, required) de chaque sérialiseur crm.
4. `modele__<Modele>.json` — label, db_table, `deconstruct()` ordonné des
   champs directs, relations inverses (ENSEMBLE) ; plus
   `makemigrations crm --check --dry-run` sans changement.
5. `recepteurs.json` — pour chaque signal, la liste ORDONNÉE des
   `dispatch_uid` `crm_*` ; plus une assertion AST : aucun `@receiver` dans
   apps/crm hors `receivers.py` et `tiers_bridge.py`.
6. `facade__selectors.json`, `facade__models.json` — noms exposés (privés
   compris) avec leur `__qualname__` ; callables référencés par les
   migrations.
7. `ast__<fichier_origine>.json` — sha256 de `ast.dump` de chaque symbole de
   premier niveau (et chaque méthode de LeadViewSet / RelanceEtapeViewSet)
   des fichiers d'origine, retrouvé PAR NOM dans tout module `apps.crm.*`.
   Les `ImportFrom` relatifs sont réduits à leurs noms importés ; pour les
   récepteurs, le nom du `def` et les décorateurs sont exclus ;
   `LeadViewSet.get_permissions` est exclu (la matrice 2 est son filet).

Aucun json ne contient de `__module__` : tout est identifié par nom de
classe, `__qualname__` ou dispatch_uid, pour qu'un déplacement fidèle reste
vert sans y toucher.

Règle : une tâche NON-SPL qui change légitimement une surface capturée
re-capture ses seuls fichiers (`UPDATE_GOLDEN=1`) et le dit dans son commit ;
une tâche SPL ne re-capture JAMAIS. Une surface NOUVELLE (absente de
`_index.json`) n'est pas protégée tant qu'elle n'est pas capturée ; une
surface capturée qui DISPARAÎT fait échouer le test.

Capture : `UPDATE_GOLDEN=1 python manage.py test apps.crm.tests_scission_golden`
(le test d'index échoue tant que les json manquent).

Schéma d'API ENTIER, avant et après chaque lot de rangement
-----------------------------------------------------------
Ces goldens ne voient ni les types, ni les descriptions, ni les exemples du
schéma OpenAPI, et la porte de la CI (`docs/openapi-schema.yml`) n'en garde
que l'inventaire. Un lot de rangement compare donc le schéma COMPLET, à la
main, depuis `backend/django_core` :

    git checkout <commit d'avant le lot>
    python manage.py spectacular --file /tmp/schema_avant.yml
    git checkout <branche du lot>
    python manage.py spectacular --file /tmp/schema_apres.yml
    diff /tmp/schema_avant.yml /tmp/schema_apres.yml

Attendu : aucune ligne. La commande ne lit pas la base ; elle prend environ
cinq minutes et écrit un fichier d'environ 25 Mo, qui ne se commite pas. Jouée
deux fois sur le même commit, elle rend deux fichiers identiques (vérifié le
27/12/2026) : toute ligne du `diff` vient donc du lot.
"""
import ast
import copy
import datetime
import decimal
import enum
import hashlib
import importlib
import inspect
import json
import os
import pathlib
import re
import uuid
from io import StringIO

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework import serializers as drf_serializers
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from authentication.models import Company
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken
from testkit.time import frozen
from apps.crm import activity, horaires, stages
from apps.crm.models import (
    Appointment, Client, EquipeCommerciale, Lead, LeadActivity,
    PeriodeAbsence, Playbook, PlaybookEtape, RelanceEtape, SalleVente)
from apps.parametres.models import CompanyProfile

User = get_user_model()

_ICI = pathlib.Path(__file__).resolve().parent
_GOLDEN = _ICI / 'golden' / 'scission_crm'
_FICHIERS_ORIGINE = ('views', 'selectors', 'serializers', 'models',
                     'receivers')
_METHODES_UNE_A_UNE = ('LeadViewSet', 'RelanceEtapeViewSet')
_RECEPTEURS_HORS_FICHIER = ('receivers.py', 'tiers_bridge.py')
_METHODES_STANDARD = (('list', 'GET'), ('create', 'POST'),
                      ('retrieve', 'GET'), ('update', 'PUT'),
                      ('partial_update', 'PATCH'), ('destroy', 'DELETE'))
_CAPTURE = os.environ.get('UPDATE_GOLDEN') == '1'


# --------------------------------------------------------------------------
# Normalisation JSON
# --------------------------------------------------------------------------
def norm(v):
    """Valeur -> JSON stable (aucune adresse mémoire, aucun __module__)."""
    if v is None or isinstance(v, (bool, int, float)):
        return v
    if isinstance(v, str):
        return str(v)
    if isinstance(v, decimal.Decimal):
        return f'Decimal({v})'
    if isinstance(v, (datetime.date, datetime.time, datetime.timedelta)):
        return repr(v)
    if isinstance(v, uuid.UUID):
        return str(v)
    if isinstance(v, enum.Enum):
        return f'{type(v).__name__}.{v.name}'
    if isinstance(v, dict):
        return {str(k): norm(x) for k, x in sorted(
            v.items(), key=lambda kv: str(kv[0]))}
    if isinstance(v, (list, tuple)):
        return [norm(x) for x in v]
    if isinstance(v, (set, frozenset)):
        return sorted((norm(x) for x in v), key=json.dumps)
    if inspect.isclass(v):
        return f'classe:{v.__qualname__}'
    if callable(v) and hasattr(v, '__qualname__'):
        return f'callable:{v.__qualname__}'
    if hasattr(v, 'deconstruct'):
        try:
            _chemin, args, kwargs = v.deconstruct()[-3:]
            return {'objet': type(v).__qualname__, 'args': norm(args),
                    'kwargs': norm(kwargs)}
        except Exception:  # noqa: BLE001 — objet non déconstructible : retombe sur sa représentation (D-ENF22-BLE001)
            pass
    if hasattr(v, '_proxy____cast'):          # chaîne paresseuse
        return str(v)
    return f'objet:{type(v).__qualname__}'


def ecrire(nom, contenu):
    _GOLDEN.mkdir(parents=True, exist_ok=True)
    with open(_GOLDEN / nom, 'w', encoding='utf-8') as f:
        json.dump(contenu, f, indent=1, ensure_ascii=False, sort_keys=True)
        f.write('\n')


def lire(nom):
    with open(_GOLDEN / nom, encoding='utf-8') as f:
        return json.load(f)


def nom_fichier(prefixe, nom):
    return f'{prefixe}__{re.sub(r"[^0-9A-Za-z_.-]", "_", nom)}.json'


# --------------------------------------------------------------------------
# Surfaces (calculées sur l'arbre courant)
# --------------------------------------------------------------------------
def _routes():
    """{viewset: [route]} — vues simples sous la clé `vues_simples`."""
    from apps.crm import urls as crm_urls
    from django.urls import URLPattern, URLResolver
    out = {}

    def visite(patterns, prefixe):
        for p in patterns:
            motif = prefixe + str(p.pattern)
            if isinstance(p, URLResolver):
                visite(p.url_patterns, motif)
            elif isinstance(p, URLPattern):
                cb = p.callback
                cls = getattr(cb, 'cls', None)
                actions = getattr(cb, 'actions', None)
                cle = (cls.__name__ if cls is not None and actions is not None
                       else 'vues_simples')
                out.setdefault(cle, []).append({
                    'motif': motif, 'nom': p.name,
                    'vue': (cls.__name__ if cls is not None
                            else getattr(cb, '__name__', type(cb).__name__)),
                    # DRF ajoute 'head' (= 'get') à ce dict PARTAGÉ au premier GET
                    # servi : l'ignorer, sinon le golden dépend de l'ordre des tests.
                    'actions_map': norm({m: a for m, a in actions.items()
                                         if not (m == 'head' and a == actions.get('get'))})
                    if actions else None})
    visite(crm_urls.urlpatterns, '')
    return {k: sorted(v, key=lambda r: (r['motif'], str(r['nom'])))
            for k, v in out.items()}


def _viewsets():
    from apps.crm import urls as crm_urls
    out = {}
    for p in crm_urls.router.registry:
        out[p[1].__name__] = p[1]
    return dict(sorted(out.items()))


def _rendre_permission(p):
    if hasattr(p, 'op1') and hasattr(p, 'op2'):
        return {'classe': type(p).__name__, 'op1': _rendre_permission(p.op1),
                'op2': _rendre_permission(p.op2)}
    if hasattr(p, 'op1'):
        return {'classe': type(p).__name__, 'op1': _rendre_permission(p.op1)}
    attrs = {k: norm(v) for k, v in sorted(vars(p).items())
             if not k.startswith('__') and not callable(v)}
    return {'classe': type(p).__name__, 'attrs': attrs}


def _permissions(cls, user):
    factory = APIRequestFactory()
    lignes = []
    cas = list(_METHODES_STANDARD)
    for extra in cls.get_extra_actions():
        mapping = getattr(extra, 'mapping', None) or {}
        for methode in sorted(mapping) or ['get']:
            cas.append((extra.__name__, methode.upper()))
    cas.append(('__action_absente__', 'GET'))
    cas.append(('__action_absente__', 'POST'))
    for action, methode in sorted(set(cas)):
        vue = cls()
        vue.action = action
        vue.args, vue.kwargs, vue.format_kwarg = (), {}, None
        requete = Request(factory.generic(methode, '/'))
        requete.user = user
        vue.request = requete
        try:
            perms = [_rendre_permission(p) for p in vue.get_permissions()]
        except Exception as exc:  # noqa: BLE001 — l'erreur EST la valeur (D-ENF22-BLE001)
            perms = [{'erreur': type(exc).__name__}]
        lignes.append({'action': action, 'methode': methode,
                       'permissions': perms})
    return lignes


def _serialiseurs():
    """Sérialiseurs de ``serializers.py`` ET des modules de la scission
    (``serializers_*.py``, SPL74-SPL80) : un sérialiseur déplacé reste
    comparé, retrouvé par son nom de classe."""
    out = {}
    noms_mod = ['apps.crm.serializers'] + sorted(
        f'apps.crm.{p.stem}' for p in _ICI.glob('serializers_*.py'))
    for nom_mod in noms_mod:
        mod = importlib.import_module(nom_mod)
        for nom, obj in vars(mod).items():
            if (inspect.isclass(obj)
                    and issubclass(obj, drf_serializers.BaseSerializer)
                    and obj.__module__.startswith('apps.crm')
                    and obj.__name__ == nom):
                out.setdefault(nom, obj)
    return dict(sorted(out.items()))


def _champs_serialiseur(cls, requete):
    try:
        champs = cls(context={'request': requete}).fields
    except Exception as exc:  # noqa: BLE001 — l'exception est consignée, jamais avalée (D-ENF22-BLE001)
        return {'erreur': type(exc).__name__}
    return {'champs': [{'nom': n, 'classe': type(f).__name__,
                        'read_only': bool(f.read_only),
                        'required': bool(f.required)}
                       for n, f in champs.items()]}


def _modeles():
    return {m.__name__: m for m in sorted(
        django_apps.get_app_config('crm').get_models(),
        key=lambda m: m.__name__)}


def _empreinte_modele(m):
    champs = []
    for f in m._meta.local_fields + m._meta.local_many_to_many:
        _nom, chemin, args, kwargs = f.deconstruct()
        champs.append({'nom': f.name, 'type': chemin.rsplit('.', 1)[-1],
                       'args': norm(args), 'kwargs': norm(kwargs)})
    return {
        'label': m._meta.label, 'db_table': m._meta.db_table,
        'champs': champs,
        'relations_inverses': sorted(
            r.get_accessor_name() or '' for r in m._meta.related_objects),
    }


def _recepteurs():
    """{nom du signal: [dispatch_uid `crm_*` dans l'ordre de connexion]}.

    Les signaux sont nommés d'après leurs décorateurs `@receiver(<signal>)`
    de `receivers.py` / `tiers_bridge.py` (le nom ne dépend donc pas des
    modules déjà chargés) ; l'ordre vient du registre RÉEL du signal."""
    out = {}
    for nom_mod in ('receivers', 'tiers_bridge'):
        mod = importlib.import_module(f'apps.crm.{nom_mod}')
        arbre = ast.parse(pathlib.Path(mod.__file__).read_text(
            encoding='utf-8'))
        for n in ast.walk(arbre):
            if not isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for d in n.decorator_list:
                if not (isinstance(d, ast.Call) and isinstance(
                        d.func, ast.Name) and d.func.id == 'receiver'
                        and d.args and isinstance(d.args[0], ast.Name)):
                    continue
                nom = d.args[0].id
                signal = getattr(mod, nom)
                uids = []
                for entree in signal.receivers:
                    cle = entree[0]
                    uid = cle[0] if isinstance(cle, tuple) else cle
                    if isinstance(uid, str) and uid.startswith('crm_'):
                        uids.append(uid)
                out[nom] = uids
    return dict(sorted(out.items()))


def _receivers_hors_fichiers():
    """Fichiers apps/crm (hors tests, golden, migrations) qui portent un
    décorateur `@receiver`, hors `receivers.py` et `tiers_bridge.py`."""
    trouves = []
    for chemin in _modules_source():
        if chemin.name in _RECEPTEURS_HORS_FICHIER:
            continue
        for n in ast.walk(ast.parse(chemin.read_text(encoding='utf-8'))):
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                for d in n.decorator_list:
                    cible = d.func if isinstance(d, ast.Call) else d
                    nom = (cible.id if isinstance(cible, ast.Name)
                           else getattr(cible, 'attr', ''))
                    if nom == 'receiver':
                        trouves.append(f'{chemin.name}:{n.name}')
    return sorted(trouves)


def _facade(module):
    mod = importlib.import_module(f'apps.crm.{module}')
    out = {}
    for nom, v in sorted(vars(mod).items()):
        if nom.startswith('__') and nom.endswith('__'):
            continue
        if inspect.ismodule(v):
            out[nom] = 'module'
        else:
            out[nom] = getattr(v, '__qualname__', type(v).__qualname__)
    return out


def _refs_migrations():
    noms = set()
    for chemin in (_ICI / 'migrations').glob('*.py'):
        noms.update(re.findall(
            r'crm\.models\.(\w+)', chemin.read_text(encoding='utf-8')))
    return sorted(noms)


# --------------------------------------------------------------------------
# Empreintes AST
# --------------------------------------------------------------------------
class _Normalise(ast.NodeTransformer):
    def __init__(self, recepteur):
        self.recepteur = recepteur

    def visit_ImportFrom(self, node):
        if node.level:
            return ast.ImportFrom(module=None, names=node.names, level=0)
        return node

    def visit_FunctionDef(self, node):
        self.generic_visit(node)
        if self.recepteur:
            node.name = '_'
            node.decorator_list = []
        return node


def empreinte(noeud, recepteur=False):
    copie = _Normalise(recepteur).visit(copy.deepcopy(noeud))
    return hashlib.sha256(ast.dump(copie).encode('utf-8')).hexdigest()


def _modules_source():
    for chemin in sorted(_ICI.rglob('*.py')):
        rel = chemin.relative_to(_ICI).parts
        if (rel[0] in ('migrations', 'golden', 'management', '__pycache__')
                or chemin.name.startswith(('test_', 'tests'))
                or chemin.name in ('__init__.py',)):
            continue
        yield chemin


def _noms_noeud(n):
    if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
        return [n.name]
    if isinstance(n, ast.Assign):
        return [x.id for t in n.targets for x in ast.walk(t)
                if isinstance(x, ast.Name)]
    if isinstance(n, ast.AnnAssign) and isinstance(n.target, ast.Name):
        return [n.target.id]
    return []


def _symboles(chemin, recepteur):
    """{cle: sha} des symboles de premier niveau (méthodes de LeadViewSet et
    RelanceEtapeViewSet une à une) d'un fichier."""
    out = {}
    for n in ast.parse(chemin.read_text(encoding='utf-8')).body:
        if isinstance(n, ast.ClassDef) and n.name in _METHODES_UNE_A_UNE:
            for m in n.body:
                if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    if (n.name, m.name) == ('LeadViewSet', 'get_permissions'):
                        continue
                    out[f'{n.name}.{m.name}'] = empreinte(m)
            continue
        for nom in _noms_noeud(n):
            out.setdefault(nom, empreinte(n, recepteur))
    return out


def _index_courant():
    """{nom ou Classe.methode: set(sha)} sur tous les modules crm ; une
    variante 'récepteur' (nom/décorateurs exclus) est indexée à part."""
    normal, recepteur = {}, {}
    for chemin in _modules_source():
        for n in ast.parse(chemin.read_text(encoding='utf-8')).body:
            if isinstance(n, ast.ClassDef):
                for m in n.body:
                    if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)):
                        normal.setdefault(f'{n.name}.{m.name}', set()).add(
                            empreinte(m))
                        normal.setdefault(f'*.{m.name}', set()).add(
                            empreinte(m))
            for nom in _noms_noeud(n):
                normal.setdefault(nom, set()).add(empreinte(n))
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    recepteur.setdefault(nom, set()).add(
                        empreinte(n, recepteur=True))
    return normal, recepteur


# --------------------------------------------------------------------------
# Capture
# --------------------------------------------------------------------------
class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            nom='Scission Golden', slug='scission-golden')
        cls.user = User.objects.create_user(
            username='scission-resp', password='x',
            role_legacy='responsable', company=cls.company)


class CaptureTests(_Base):

    def test_capture_si_demandee(self):
        if not _CAPTURE:
            self.skipTest('UPDATE_GOLDEN=1 requis')
        index = {'routes': [], 'permissions': [], 'serialiseurs': [],
                 'modeles': [], 'ast': []}
        for nom, routes in _routes().items():
            ecrire(nom_fichier('routes', nom), routes)
            index['routes'].append(nom)
        for nom, cls in _viewsets().items():
            ecrire(nom_fichier('permissions', nom),
                   _permissions(cls, self.user))
            index['permissions'].append(nom)
        requete = Request(APIRequestFactory().get('/'))
        requete.user = self.user
        for nom, cls in _serialiseurs().items():
            ecrire(nom_fichier('serialiseur', nom),
                   _champs_serialiseur(cls, requete))
            index['serialiseurs'].append(nom)
        for nom, m in _modeles().items():
            ecrire(nom_fichier('modele', nom), _empreinte_modele(m))
            index['modeles'].append(nom)
        ecrire('recepteurs.json', {
            'par_signal': _recepteurs(),
            'hors_fichiers': _receivers_hors_fichiers()})
        ecrire('facade__selectors.json', {'noms': _facade('selectors')})
        ecrire('facade__models.json', {
            'noms': _facade('models'), 'refs_migrations': _refs_migrations()})
        for fichier in _FICHIERS_ORIGINE:
            symboles = _symboles(_ICI / f'{fichier}.py',
                                 fichier == 'receivers')
            ecrire(f'ast__{fichier}.py.json', {
                'recepteur': fichier == 'receivers', 'symboles': symboles})
            index['ast'].append(fichier)
        ecrire('_index.json', index)


# --------------------------------------------------------------------------
# Vérification
# --------------------------------------------------------------------------
class ScissionGoldenTests(_Base):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.index = lire('_index.json')       # absent = échec (rouge d'abord)

    def _comparer(self, nom_json, courant):
        self.assertEqual(
            courant, lire(nom_json), msg=f'{nom_json} a changé')

    def test_routes(self):
        courant = _routes()
        for nom in self.index['routes']:
            self.assertIn(nom, courant, f'surface routes {nom} disparue')
            self._comparer(nom_fichier('routes', nom), courant[nom])

    def test_permissions(self):
        courant = _viewsets()
        for nom in self.index['permissions']:
            self.assertIn(nom, courant, f'viewset {nom} disparu')
            self._comparer(nom_fichier('permissions', nom),
                           _permissions(courant[nom], self.user))

    def test_repli_final_isadminrole_capture(self):
        """Le repli `[IsAdminRole()]` d'une action absente est dans le golden
        d'au moins un viewset (la matrice 2 est le filet de SPL75)."""
        vu = False
        for nom in self.index['permissions']:
            for ligne in lire(nom_fichier('permissions', nom)):
                if ligne['action'] == '__action_absente__' and any(
                        p.get('classe') == 'IsAdminRole'
                        for p in ligne['permissions']):
                    vu = True
        self.assertTrue(vu)

    def test_serialiseurs(self):
        courant = _serialiseurs()
        requete = Request(APIRequestFactory().get('/'))
        requete.user = self.user
        for nom in self.index['serialiseurs']:
            self.assertIn(nom, courant, f'sérialiseur {nom} disparu')
            self._comparer(nom_fichier('serialiseur', nom),
                           _champs_serialiseur(courant[nom], requete))

    def test_modeles(self):
        courant = _modeles()
        for nom in self.index['modeles']:
            self.assertIn(nom, courant, f'modèle {nom} disparu')
            self._comparer(nom_fichier('modele', nom),
                           _empreinte_modele(courant[nom]))

    def test_aucune_migration_en_attente(self):
        sortie = StringIO()
        try:
            call_command('makemigrations', 'crm', '--check', '--dry-run',
                         stdout=sortie, stderr=sortie)
        except SystemExit:
            self.fail(f'migrations crm en attente :\n{sortie.getvalue()}')

    def test_recepteurs(self):
        attendu = lire('recepteurs.json')
        self.assertEqual(_recepteurs(), attendu['par_signal'])
        self.assertEqual(_receivers_hors_fichiers(),
                         attendu['hors_fichiers'])
        self.assertEqual(_receivers_hors_fichiers(), [])
        total = sum(len(v) for v in attendu['par_signal'].values())
        # 25 + crm_client_mirror_tiers + crm_dispatch_mise_en_attente + crm_stop_cadence_on_archive
        # + crm_empreinte_opposition_lead (ERR-ACVI6-OPPOSITION, ``models.py`` non touché)
        # + crm_rejouer_restauration (ASOC86, restauration corbeille d'un lead)
        # + crm_garde_restauration_corbeille (ASUP56, garde pre_save de « Annuler »)
        # + crm_photo_entrees_moteur et crm_emit_lead_entrees_modifiees (ALEA68, moteur unique :
        #   pre_save / post_save du lead) + crm_note_conception_recalculee (ALEA69, chatter)
        # + crm_exemple_suit_le_numero (PEM21, la fiche d'exemple suit le numéro du compte)
        # + crm_deal_commission_on_devis_modifie (APOD25, devis accepté dont les montants changent)
        self.assertEqual(total, 36)

    def test_facades(self):
        for module in ('selectors', 'models'):
            attendu = lire(f'facade__{module}.json')
            courant = _facade(module)
            for nom, qualname in attendu['noms'].items():
                self.assertIn(nom, courant,
                              f'{module}.{nom} n\'est plus exposé')
                self.assertEqual(courant[nom], qualname, f'{module}.{nom}')
        models = importlib.import_module('apps.crm.models')
        for nom in lire('facade__models.json')['refs_migrations']:
            self.assertTrue(hasattr(models, nom),
                            f'models.{nom} référencé par une migration')

    def test_empreintes_ast(self):
        normal, recepteur = _index_courant()
        erreurs = []
        for fichier in self.index['ast']:
            golden = lire(f'ast__{fichier}.py.json')
            index = recepteur if golden['recepteur'] else normal
            for cle, sha in golden['symboles'].items():
                candidats = index.get(cle) or (
                    normal.get(cle) if golden['recepteur'] else None)
                if candidats is None and '.' in cle:
                    candidats = normal.get('*.' + cle.split('.', 1)[1])
                if not candidats:
                    erreurs.append(f'{fichier}: {cle} introuvable')
                elif sha not in candidats:
                    erreurs.append(f'{fichier}: {cle} corps modifié')
        self.assertEqual(erreurs, [])


# SPL71 — golden HTTP des écrans crm déplacés (capture seule).
#
# Les inventaires de SPL70 (ci-dessus) comparent des surfaces
# statiques ; aucun ne compare les RÉPONSES JSON lues par le cockpit des
# relances, la fiche lead, les clients, les rendez-vous, les playbooks et les
# salles de vente. Ce module rejoue ces appels sur une fixture déterministe et
# écrit UN json PAR APPEL sous `golden/scission_crm_http/` :
# `{"appel": "GET leads", "statut": 200, "corps": …}`.
#
# Déterminisme :
# - horloge gelée sur `GEL` (mercredi 30/09/2026 10 h Africa/Casablanca, la
#   constante de `tests_cockpit_gardes.py`) — seule l'horloge est gelée, aucune
#   vue, aucun sélecteur ni service crm n'est remplacé ;
# - noms, téléphones et dates fixes ;
# - normalisation : identifiants remappés dans l'ordre de création de la
#   fixture (`lead#1`, `etape#2`…), horodatages automatiques masqués, jeton de
#   la salle de vente masqué.
#
# Règle : une tâche NON-SPL qui change légitimement une réponse re-capture ses
# seuls fichiers (`UPDATE_GOLDEN=1`) et le dit dans son commit ; une tâche SPL ne
# re-capture JAMAIS. Un json manquant en mode normal FAIT ÉCHOUER le test.
#
# Capture : `UPDATE_GOLDEN=1 python manage.py test apps.crm.tests_scission_golden.ScissionGoldenHttpTests`
# (`scripts/test-backend.ps1 -RestoreDb -Modules "apps.crm.tests_scission_golden.ScissionGoldenHttpTests"`).


GEL = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=horaires.CASABLANCA)
BASE = '/api/django/crm/'
_GOLDEN_HTTP = pathlib.Path(__file__).resolve().parent / 'golden' / 'scission_crm_http'
_CAPTURE_HTTP = os.environ.get('UPDATE_GOLDEN') == '1'
_MASQUE = '<masque>'
#: Préfixe des captures d'ÉCRITURE d'un lead (`ScissionGoldenEcrituresTests`).
_PREFIXE_ECRITURES = 'ECR_'

#: Clés dont la valeur est un horodatage posé par le serveur (auto_now*).
_CLES_HORODATAGE = frozenset({
    'created_at', 'updated_at', 'date_creation', 'date_modification',
    'created', 'modified'})
#: Clé -> famille d'identifiants (voir `_Fixture.familles`).
_FAMILLE_PAR_CLE = {
    'lead': 'lead', 'lead_id': 'lead', 'client': 'client',
    'client_id': 'client', 'etape': 'etape', 'etape_id': 'etape',
    'owner': 'user', 'owner_id': 'user', 'assigned_to': 'user',
    'responsable': 'user', 'user': 'user', 'created_by': 'user',
    'traite_par': 'user', 'playbook': 'playbook',
    'playbook_id': 'playbook', 'company': 'company',
    'company_id': 'company', 'utilisateur': 'user', 'remplacant': 'user',
    'lignes_retirees': 'etape', 'apres': 'etape'}
_CLES_ID = {'id', 'pk'}
#: Clé parente d'un objet imbriqué -> famille de son `id`.
_FAMILLE_PAR_PARENT = {
    'touche': 'etape', 'etape_courante': 'etape', 'prochaine_touche': 'etape',
    'derniere_touche': 'etape', 'ligne': 'etape', 'appointment': 'rdv', 'rdv': 'rdv',
    'commerciaux': 'user', 'par_commercial': 'user',
    'absences': 'absence', 'absence': 'absence'}


class _Fixture:
    """Table pk -> étiquette stable, par famille, dans l'ordre de création."""

    def __init__(self):
        self.familles = {}

    def noter(self, famille, objet):
        table = self.familles.setdefault(famille, {})
        table[objet.pk] = f'{famille}#{len(table) + 1}'
        return objet


class _Normaliseur:
    def __init__(self, fixture, defaut, secrets):
        self.fixture = fixture
        self.defaut = defaut
        self.secrets = [s for s in secrets if s]
        self.vus = {}

    def _etiquette(self, famille, valeur):
        table = self.fixture.familles.get(famille, {})
        if valeur in table:
            return table[valeur]
        vus = self.vus.setdefault(famille, {})
        if valeur not in vus:
            vus[valeur] = f'{famille}?#{len(vus) + 1}'
        return vus[valeur]

    def __call__(self, valeur, cle=None, famille_id=None):
        famille_id = famille_id or self.defaut
        if isinstance(valeur, dict):
            # L'`id` d'un objet IMBRIQUÉ appartient à la famille de sa clé
            # parente (`touche` -> étape…), jamais à celle de l'appel : sinon
            # un pk d'étape égal par hasard à un pk de lead (séquences de la
            # CI) prenait l'étiquette du lead.
            if cle in (None, 'results'):
                fam = famille_id
            else:
                fam = (_FAMILLE_PAR_CLE.get(cle)
                       or _FAMILLE_PAR_PARENT.get(cle) or f'objet:{cle}')
            return {k: self(v, k, fam) for k, v in valeur.items()}
        if isinstance(valeur, list):
            return [self(v, cle, famille_id) for v in valeur]
        if cle in _CLES_HORODATAGE and valeur is not None:
            return _MASQUE
        if cle in ('token', 'code_parrainage', 'tiers', 'tiers_id',
                   'annulation_report') and valeur:
            return _MASQUE
        if isinstance(valeur, str):
            for secret in self.secrets:
                valeur = valeur.replace(secret, _MASQUE)
            return valeur
        if isinstance(valeur, int) and not isinstance(valeur, bool):
            if cle in _CLES_ID:
                return self._etiquette(famille_id, valeur)
            if cle in _FAMILLE_PAR_CLE:
                return self._etiquette(_FAMILLE_PAR_CLE[cle], valeur)
        return valeur


def _nom_fichier(libelle):
    return re.sub(r'[^0-9A-Za-z_.-]+', '_', libelle).strip('_') + '.json'


def _ecrire(nom, contenu):
    _GOLDEN_HTTP.mkdir(parents=True, exist_ok=True)
    with open(_GOLDEN_HTTP / nom, 'w', encoding='utf-8') as f:
        json.dump(contenu, f, indent=1, ensure_ascii=False, sort_keys=True)
        f.write('\n')


def _ecarts(attendu, obtenu, chemin=''):
    """Chemins qui diffèrent (texte simple : un échec reste lisible et
    sérialisable par le runner parallèle)."""
    if type(attendu) is not type(obtenu):
        return [f'{chemin}: {attendu!r:.60} -> {obtenu!r:.60}']
    if isinstance(attendu, dict):
        # Les ENSEMBLES de clés sont comparés : une clé à valeur nulle retirée
        # ou renommée est un écart (`.get()` seul la laissait passer).
        res = []
        for k in sorted(set(attendu) | set(obtenu), key=str):
            if k not in obtenu:
                res.append(f'{chemin}.{k}: clé absente de la réponse')
            elif k not in attendu:
                res.append(f'{chemin}.{k}: clé en trop dans la réponse')
            else:
                res += _ecarts(attendu[k], obtenu[k], f'{chemin}.{k}')
        return res
    if isinstance(attendu, list):
        res = [] if len(attendu) == len(obtenu) else [
            f'{chemin}: longueur {len(attendu)} -> {len(obtenu)}']
        for i, (a, o) in enumerate(zip(attendu, obtenu)):
            res += _ecarts(a, o, f'{chemin}[{i}]')
        return res
    return [] if attendu == obtenu else [
        f'{chemin}: {attendu!r:.60} -> {obtenu!r:.60}']


def _lire(nom):
    with open(_GOLDEN_HTTP / nom, encoding='utf-8') as f:
        return json.load(f)


class ScissionGoldenHttpTests(TestCase):
    #: Le dernier ``annulation_report`` rendu par « reporter ».
    jeton = None

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.fx = _Fixture()
        self.company = self.fx.noter('company', Company.objects.create(
            nom='Golden HTTP crm', slug='golden-http-crm'))
        # ACRM65 — salles de vente parquées par défaut : le golden capture la
        # réponse d'une société qui les a ALLUMÉES (réponse inchangée).
        CompanyProfile.objects.update_or_create(
            company=self.company, defaults={'salles_vente_actif': True})
        self.resp = self.fx.noter('user', User.objects.create_user(
            username='golden-http-resp', password='x',
            role_legacy='responsable', company=self.company))
        self.commerciale = self.fx.noter('user', User.objects.create_user(
            username='golden-http-comm', password='x',
            role_legacy='commercial', company=self.company))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.resp)}')

        def lead(i, nom, stage, owner):
            return self.fx.noter('lead', Lead.objects.create(
                company=self.company, nom=nom, stage=stage, owner=owner,
                telephone=f'+212661000{i:03d}'))

        self.lead1 = lead(1, 'Prospect Golden Un', stages.NEW, self.resp)
        self.lead2 = lead(
            2, 'Prospect Golden Deux', stages.CONTACTED, self.commerciale)
        self.lead3 = lead(
            3, 'Prospect Golden Trois', stages.QUOTE_SENT, self.commerciale)

        self.etapes = []
        for i, (lead_, libelle) in enumerate((
                (self.lead1, 'Premier appel'),
                (self.lead2, 'Appel de suite'),
                (self.lead2, 'Appel à reporter'),
                (self.lead3, 'Appel à sauter'),
                (self.lead3, 'Appel de relance'))):
            quand = GEL + datetime.timedelta(hours=i + 1)
            self.etapes.append(self.fx.noter('etape', (
                RelanceEtape.objects.create(
                    company=self.company, lead=lead_, cadence='contact',
                    ordre=i + 1, canal=RelanceEtape.Canal.APPEL, cle='',
                    libelle=libelle, due_at=quand,
                    due_date=quand.astimezone(horaires.CASABLANCA).date(),
                    cadence_depart=GEL))))

        self.client_ = self.fx.noter('client', Client.objects.create(
            company=self.company, nom='Client Golden', prenom='Un',
            email='client.golden@example.test', telephone='+212661999001',
            adresse='1 rue du Golden, Casablanca'))
        self.fx.noter('rdv', Appointment.objects.create(
            company=self.company, lead=self.lead2,
            scheduled_at=GEL + datetime.timedelta(days=2)))
        self.playbook = self.fx.noter('playbook', Playbook.objects.create(
            company=self.company, nom='Playbook Golden'))
        PlaybookEtape.objects.create(
            playbook=self.playbook, stage=stages.NEW, ordre=1)
        self.salle = self.fx.noter('salle', SalleVente.objects.create(
            company=self.company, lead=self.lead3, titre='Salle Golden',
            created_by=self.resp))

    def _appels(self):
        """(libellé, méthode, chemin, famille de l'`id` racine, corps)."""
        l1, l2 = self.lead1.pk, self.lead2.pk
        e = [x.pk for x in self.etapes]
        periode = 'date_debut=2026-09-28&date_fin=2026-10-04'
        gets = [
            ('GET leads', 'leads/', 'lead'),
            ('GET leads detail', f'leads/{l2}/', 'lead'),
            ('GET leads historique', f'leads/{l2}/historique/', 'lead'),
            ('GET leads panneau-appel', f'leads/{l2}/panneau-appel/', 'lead'),
            ('GET leads kpi-cadences', 'leads/kpi-cadences/', 'lead'),
            ('GET leads mesure-cadence', 'leads/mesure-cadence/', 'lead'),
            ('GET leads kpi-premier-contact',
             'leads/kpi-premier-contact/', 'lead'),
            ('GET leads visites', f'leads/{l1}/visites/', 'lead'),
            ('GET leads doublons', 'leads/doublons/', 'lead'),
            ('GET leads sla-breach', 'leads/sla-breach/', 'lead'),
            ('GET relance-etapes', 'relance-etapes/', 'etape'),
            ('GET relance-etapes suivi',
             f'relance-etapes/suivi/?{periode}', 'etape'),
            ('GET relance-etapes journal',
             f'relance-etapes/journal/?lead={l2}', 'etape'),
            ('GET relance-etapes controle',
             'relance-etapes/controle/?jours=7', 'etape'),
            ('GET relance-etapes cadences-echues',
             'relance-etapes/cadences-echues/?jours=0', 'etape'),
            ('GET relance-etapes chaine-commerciale',
             'relance-etapes/chaine-commerciale/', 'etape'),
            ('GET clients', 'clients/', 'client'),
            ('GET clients detail', f'clients/{self.client_.pk}/', 'client'),
            ('GET appointments', 'appointments/', 'rdv'),
            ('GET playbooks', 'playbooks/', 'playbook'),
            ('GET salles-vente', 'salles-vente/', 'salle'),
        ]
        # Les écritures viennent APRÈS les lectures (elles changent la file).
        absence = {'date_debut': '2026-10-05', 'date_fin': '2026-10-09'}
        posts = [
            ('POST relance-etapes fait',
             f'relance-etapes/{e[1]}/fait/', 'etape', {'outcome': 'joint'}),
            ('POST relance-etapes sauter',
             f'relance-etapes/{e[3]}/sauter/', 'etape',
             {'note': 'sauté pour le golden'}),
            ('POST relance-etapes reporter',
             f'relance-etapes/{e[0]}/reporter/', 'etape',
             {'mode': 'decaler', 'note': 'report golden',
              'due_at': '2026-10-02T10:00:00+01:00'}),
            # Le jeton est celui que « reporter » vient de rendre.
            ('POST relance-etapes annuler-report',
             f'relance-etapes/{e[0]}/annuler-report/', 'etape',
             lambda: {'jeton': self.jeton}),
            ('POST leads poser-suite', self._chemin_sans_suite, 'etape',
             {'type': 'appel', 'rappel_le': '2026-10-02',
              'rappel_heure': '11:00', 'note': 'suite golden'}),
            ('POST relance-etapes absences', 'relance-etapes/absences/',
             'absence', {'utilisateur': self.resp.pk, **absence,
                         'remplacant': self.commerciale.pk}),
        ]
        gets_apres = [
            ('GET relance-etapes absences', 'relance-etapes/absences/',
             'absence'),
            ('GET relance-etapes absences-apercu',
             'relance-etapes/absences/apercu/?utilisateur='
             f'{self.resp.pk}&date_debut=2026-10-05'
             '&date_fin=2026-10-09', 'absence'),
        ]
        return ([(n, 'get', p, f, None) for n, p, f in gets]
                + [(n, 'post', p, f, corps) for n, p, f, corps in posts]
                + [(n, 'get', p, f, None) for n, p, f in gets_apres]
                + [('DELETE relance-etapes absences', 'delete',
                    self._chemin_de_l_absence, 'absence', None)]
                + [(n, 'get', p, 'etape', None) for n, p in (
                    ('GET relance-etapes scope-faites',
                     'relance-etapes/?scope=faites'),
                    ('GET relance-etapes controle-reports',
                     self._chemin_des_reports),
                    ('GET cockpit-equipe', self._chemin_du_cockpit),
                    ('GET leads liste-froide', self._chemin_liste_froide))])

    def _chemin_des_reports(self):
        """Une étape en retard, reportée deux fois : ``nb_reports`` et
        ``prevu_au_depart`` ne sont figés que s'ils portent une valeur."""
        RelanceEtape.objects.filter(pk=self.etapes[4].pk).update(
            nb_reports=2, due_initial_at=GEL - datetime.timedelta(days=9),
            due_at=GEL - datetime.timedelta(days=2),
            due_date=GEL.date() - datetime.timedelta(days=2))
        return 'relance-etapes/controle/?jours=7&liste=en_retard'

    def _chemin_du_cockpit(self):
        """Une équipe d'un membre, dont le demandeur est responsable."""
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe Golden', responsable=self.resp)
        equipe.membres.add(self.commerciale)
        return 'cockpit-equipe/'

    def _chemin_liste_froide(self):
        """Un reste d'import sans responsable, joint une fois : la liste n'est
        pas vide et porte un dernier signe."""
        lead = self.fx.noter('lead', Lead.objects.create(
            company=self.company, nom='Prospect Golden Cinq',
            stage=stages.CONTACTED, source=Lead.Source.ODOO_IMPORT_TEST,
            telephone='+212661000005'))
        lead.relance_etapes.all().delete()
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.resp, outcome='joint',
            kind=LeadActivity.Kind.APPEL, body='Appel golden.')
        lead.relance_etapes.all().delete()
        return 'leads/liste-froide/'

    def _chemin_sans_suite(self):
        """Une fiche neuve sans étape, créée APRÈS les lectures figées."""
        lead = self.fx.noter('lead', Lead.objects.create(
            company=self.company, nom='Prospect Golden Quatre',
            stage=stages.CONTACTED, owner=self.resp,
            telephone='+212661000004'))
        lead.relance_etapes.all().delete()
        return f'leads/{lead.pk}/relance/poser-suite/'

    def _chemin_de_l_absence(self):
        absence = PeriodeAbsence.objects.get(company=self.company)
        return f'relance-etapes/absences/{absence.pk}/'

    def _jouer(self, methode, chemin, corps):
        if methode == 'get':
            return self.api.get(BASE + chemin)
        if methode == 'delete':
            return self.api.delete(BASE + chemin)
        resp = self.api.post(BASE + chemin, corps, format='json')
        self.jeton = resp.data.get('annulation_report') or self.jeton
        return resp

    def _reponse_normalisee(self, resp, famille):
        try:
            corps = (json.loads(resp.content.decode('utf-8'))
                     if resp.content else None)
        except ValueError:
            corps = {'brut': resp.content.decode('utf-8', 'replace')}
        norm = _Normaliseur(self.fx, famille, [self.salle.token])
        return {'statut': resp.status_code, 'corps': norm(corps)}

    def test_golden_http(self):
        appels = self._appels()
        attendus = {_nom_fichier(a[0]) for a in appels}
        if not _CAPTURE_HTTP:
            manquants = sorted(
                n for n in attendus if not (_GOLDEN_HTTP / n).is_file())
            self.assertFalse(
                manquants,
                'Golden HTTP absent — capturer avec UPDATE_GOLDEN=1 '
                '(python manage.py test apps.crm.tests_scission_golden.ScissionGoldenHttpTests) '
                f': {manquants}')
        for libelle, methode, chemin, famille, corps in appels:
            nom = _nom_fichier(libelle)
            with self.subTest(appel=libelle):
                resp = self._jouer(
                    methode, chemin() if callable(chemin) else chemin,
                    corps() if callable(corps) else corps)
                # Le libellé (jamais l'URL) : aucun id brut dans le json.
                obtenu = {'appel': libelle,
                          **self._reponse_normalisee(resp, famille)}
                if _CAPTURE_HTTP:
                    _ecrire(nom, obtenu)
                else:
                    ecarts = _ecarts(_lire(nom), obtenu)
                    if ecarts:
                        self.fail(f'{libelle} : ' + ' ; '.join(ecarts[:15]))
        if not _CAPTURE_HTTP:
            # Les fichiers `ECR_*` appartiennent à `ScissionGoldenEcrituresTests`
            # (même dossier), qui cherche ses propres orphelins.
            en_trop = sorted(
                p.name for p in _GOLDEN_HTTP.glob('*.json')
                if p.name not in attendus
                and not p.name.startswith(_PREFIXE_ECRITURES))
            self.assertFalse(en_trop, f'Golden HTTP orphelin : {en_trop}')


# ==========================================================================
# Golden des ÉCRITURES d'un lead (POST, PATCH, actions) — même dossier
# ==========================================================================
#
# `ScissionGoldenHttpTests` fige surtout des LECTURES. Avant de ranger
# `views.py` et `serializers.py`, il faut aussi figer ce qu'une écriture RÉPOND
# et ce qu'elle ÉCRIT au journal du lead. Un json par scène, préfixe `ECR_`,
# dans `golden/scission_crm_http/` :
#
#   {appel, compte, statut, corps, journal}
#
# - `corps` : la réponse entière, normalisée comme plus haut (la liste exacte
#   des clés est donc comparée) ; pour les scènes de LISTE, la forme d'une ligne
#   est déjà figée par `GET_leads.json` : seuls `count`, `next`, `previous` et
#   l'ordre des leads rendus (`id`, `nom`) sont gardés ;
# - `journal` : les lignes `LeadActivity` de la société créées PAR l'appel, dans
#   l'ordre d'écriture (lead, type, champ, ancienne et nouvelle valeur, corps,
#   résultat, « en masse », auteur). C'est ce qui fige l'ordre des effets.
#
# Chaque scène part de la MÊME fixture : elle est jouée dans un point de
# sauvegarde, annulé ensuite. Une scène peut avoir une préparation (`avant`),
# jouée dans ce point de sauvegarde et jamais capturée.
#
# Un défaut du comportement actuel est figé TEL QUEL : ce fichier ne juge pas,
# il constate. Capture : la même commande que plus haut, avec
# `...tests_scission_golden.ScissionGoldenEcrituresTests`.

#: Clés d'identifiant propres aux réponses d'écriture -> famille.
_FAMILLE_ECRITURES = {
    'updated_by': 'user', 'archived_by': 'user', 'uploaded_by': 'user',
    'attachment': 'piece', 'activite': 'activite',
    'corbeille_id': 'corbeille'}


#: Les champs que `?search=` interroge aujourd'hui, et le jeton cherché.
_CHAMPS_RECHERCHE = ('nom', 'prenom', 'societe', 'email', 'telephone',
                     'ville', 'client_ref', 'client_ref_provisoire')
_JETON = '7700'


class _NormaliseurEcritures(_Normaliseur):

    def __call__(self, valeur, cle=None, famille_id=None):
        if cle == 'request_id' and valeur:  # tiré au hasard par requête
            return _MASQUE
        if (isinstance(valeur, int) and not isinstance(valeur, bool)
                and cle in _FAMILLE_ECRITURES):
            return self._etiquette(_FAMILLE_ECRITURES[cle], valeur)
        return super().__call__(valeur, cle, famille_id)


class ScissionGoldenEcrituresTests(TestCase):

    def setUp(self):
        from apps.crm.models import LeadActivity
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS,
            DIRECTEUR_PERMISSIONS)
        self.LeadActivity = LeadActivity
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.fx = _Fixture()
        self.company = self.fx.noter('company', Company.objects.create(
            nom='Golden écritures crm', slug='golden-ecritures-crm'))
        self.autre_company = self.fx.noter('company', Company.objects.create(
            nom='Golden écritures autre', slug='golden-ecritures-autre'))
        self.resp = self.fx.noter('user', User.objects.create_user(
            username='golden-ecr-resp', password='x',
            role_legacy='responsable', company=self.company))
        self.comptes = {'responsable': self.resp}
        sans_pii = [p for p in COMMERCIAL_PERMISSIONS
                    if p != 'client_pii_voir']
        for cle, nom, perms in (
                ('directeur', 'Directeur', DIRECTEUR_PERMISSIONS),
                ('commercial-responsable', 'Commercial responsable',
                 COMMERCIAL_RESP_PERMISSIONS),
                ('commercial', 'Commercial', COMMERCIAL_PERMISSIONS),
                ('commercial-sans-pii', 'Commercial sans coordonnées',
                 sans_pii)):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=list(perms),
                est_systeme=True)
            self.comptes[cle] = self.fx.noter('user', User.objects.create_user(
                username=f'golden-ecr-{cle}', password='x',
                company=self.company, role=role))

        def lead(i, nom, stage, owner, **plus):
            return self.fx.noter('lead', Lead.objects.create(
                company=self.company, nom=nom, stage=stage, owner=owner,
                telephone=f'+212662000{i:03d}', **plus))

        # Noms sans accent : `?ordering=nom` ne dépend alors pas de la
        # collation de la base (C ou fr/en_US selon le poste et la CI).
        self.neuf = lead(1, 'Prospect Fiche Neuf', stages.NEW, self.resp,
                         whatsapp='+212662000001',
                         email='neuf@example.test')
        self.contacte = lead(
            2, 'Prospect Fiche Joint', stages.CONTACTED, self.resp)
        self.devis_envoye = lead(
            3, 'Prospect Fiche Devis', stages.QUOTE_SENT, self.resp)
        self.archive = lead(
            4, 'Prospect Fiche Archive', stages.CONTACTED, self.resp,
            is_archived=True, archived_at=GEL, archived_by=self.resp)
        self.suivi = lead(
            5, 'Prospect Fiche Suivi', stages.FOLLOW_UP, self.resp)
        # Un lead par compte à rôle fin, dont il est le responsable (un compte
        # à portée restreinte ne voit que les siens).
        self.lead_du = {}
        for i, cle in enumerate(
                [c for c in self.comptes if c != 'responsable'], start=6):
            self.lead_du[cle] = lead(
                i, f'Prospect Compte {i}', stages.CONTACTED, self.comptes[cle],
                whatsapp=f'+212662000{i:03d}',
                email=f'role{i}@example.test')
        # Recherche : le même jeton dans UN champ différent par lead.
        for i, champ in enumerate(_CHAMPS_RECHERCHE, start=20):
            attrs = {'nom': f'Recherche {champ}',
                     'telephone': f'+212663000{i:03d}'}
            if champ == 'telephone':
                attrs['telephone'] = f'+21266300{_JETON}'
            elif champ == 'email':
                attrs['email'] = f'cherche{_JETON}@example.test'
            else:
                attrs[champ] = f'Zone {_JETON}'
            # Les références sont attribuées par le serveur : posées après.
            apres = {k: attrs.pop(k) for k in list(attrs)
                     if k.startswith('client_ref')}
            cree = self.fx.noter('lead', Lead.objects.create(
                company=self.company, stage=stages.NEW, owner=self.resp,
                **attrs))
            if apres:
                Lead.objects.filter(pk=cree.pk).update(**apres)
        self.note = self.fx.noter('activite', activity.log_note(
            self.neuf, self.resp, 'Note à épingler'))
        self.client_ = self.fx.noter('client', Client.objects.create(
            company=self.company, nom='Client Écriture', prenom='Un',
            email='client.ecriture@example.test', telephone='+212662999001'))

    # -- outils ------------------------------------------------------------
    def _api(self, compte):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.comptes[compte])}'))
        return api

    def _appeler(self, scene):
        api = self._api(scene.get('compte', 'responsable'))
        chemin = scene['chemin']
        if callable(chemin):  # chemin qui dépend de la préparation
            chemin = chemin()
        chemin = BASE + chemin
        methode = scene['methode']
        if methode == 'get':
            return api.get(chemin)
        if methode == 'delete':
            return api.delete(chemin)
        corps = scene.get('corps')
        if callable(corps):  # corps qui dépend de la préparation
            corps = corps()
        return getattr(api, methode)(chemin, corps, format='json')

    def _journal(self, apres_pk, norm):
        lignes = self.LeadActivity.objects.filter(
            company=self.company, pk__gt=apres_pk).order_by('pk')
        return [{
            'lead': norm(a.lead_id, 'lead'), 'kind': a.kind, 'field': a.field,
            'old_value': norm(a.old_value), 'new_value': norm(a.new_value),
            'body': norm(a.body), 'outcome': a.outcome, 'bulk': a.bulk,
            'user': norm(a.user_id, 'user')} for a in lignes]

    def _capture(self, scene):
        """Joue la scène et rend (réponse brute, json normalisé)."""
        dernier = (self.LeadActivity.objects.order_by('-pk')
                   .values_list('pk', flat=True).first() or 0)
        resp = self._appeler(scene)
        try:
            corps = (json.loads(resp.content.decode('utf-8'))
                     if resp.content else None)
        except ValueError:
            corps = {'brut': resp.content.decode('utf-8', 'replace')}
        if (scene.get('forme') == 'liste' and isinstance(corps, dict)
                and isinstance(corps.get('results'), list)):
            corps = {**corps, 'results': [
                {'id': ligne.get('id'), 'nom': ligne.get('nom')}
                for ligne in corps['results']]}
        norm = _NormaliseurEcritures(
            self.fx, scene.get('famille', 'lead'), [])
        return resp, {
            'appel': scene['nom'],
            'compte': scene.get('compte', 'responsable'),
            'statut': resp.status_code, 'corps': norm(corps),
            'journal': self._journal(dernier, norm)}

    def _rejouer(self, scenes):
        """Joue chaque scène dans son point de sauvegarde et la compare (ou
        la capture). Rend {nom de scène: (réponse, json normalisé)}."""
        from django.db import transaction
        rendus = {}
        for scene in scenes:
            nom = _nom_fichier(scene['nom'])
            assert nom.startswith(_PREFIXE_ECRITURES), nom
            with self.subTest(scene=scene['nom']):
                point = transaction.savepoint()
                try:
                    if scene.get('avant'):
                        scene['avant']()
                    resp, obtenu = self._capture(scene)
                    if scene.get('apres'):
                        scene['apres'](resp)
                finally:
                    transaction.savepoint_rollback(point)
                rendus[scene['nom']] = (resp, obtenu)
                if _CAPTURE_HTTP:
                    _ecrire(nom, obtenu)
                    continue
                if not (_GOLDEN_HTTP / nom).is_file():
                    self.fail(
                        f'Golden d\'écriture absent : {nom} — capturer avec '
                        'UPDATE_GOLDEN=1 (python manage.py test apps.crm.'
                        'tests_scission_golden.ScissionGoldenEcrituresTests)')
                ecarts = _ecarts(_lire(nom), obtenu)
                if ecarts:
                    self.fail(f'{scene["nom"]} : ' + ' ; '.join(ecarts[:15]))
        return rendus

    # -- scènes ------------------------------------------------------------
    def _scenes_creation(self):
        return [
            {'nom': 'ECR creation corps minimal', 'methode': 'post',
             'chemin': 'leads/',
             'corps': {'nom': 'Prospect Création Minimale'}},
            {'nom': 'ECR creation corps complet', 'methode': 'post',
             'chemin': 'leads/', 'corps': {
                 'nom': 'Prospect Création', 'prenom': 'Complète',
                 'civilite': 'Mme', 'societe': 'Atelier Inventé',
                 'email': 'creation.complete@example.test',
                 'telephone': '+212664000001', 'whatsapp': '+212664000002',
                 'adresse': '12 rue Inventée', 'ville': 'Casablanca',
                 'canal': 'telephone', 'priorite': 'haute',
                 'tags': 'golden,essai', 'type_installation': 'residentiel',
                 'relance_date': '2026-10-05', 'facture_hiver': '900',
                 'facture_ete': '1400', 'ete_differente': True,
                 'type_toiture': 'terrasse_beton', 'surface_toiture_m2': '80',
                 'note': 'Créé pour le golden',
                 'owner': self.comptes['commercial'].pk}},
            {'nom': 'ECR creation sans nom', 'methode': 'post',
             'chemin': 'leads/', 'corps': {'telephone': '+212664000003'}},
            {'nom': 'ECR creation societe dans le corps', 'methode': 'post',
             'chemin': 'leads/', 'corps': {
                 'nom': 'Prospect Société Forcée',
                 'company': self.autre_company.pk}},
        ]

    def _scenes_modification(self):
        neuf = f'leads/{self.neuf.pk}/'
        return [
            {'nom': 'ECR modification champ simple', 'methode': 'patch',
             'chemin': neuf, 'corps': {'ville': 'Rabat'}},
            {'nom': 'ECR modification etape avance', 'methode': 'patch',
             'chemin': neuf, 'corps': {'stage': stages.CONTACTED}},
            {'nom': 'ECR modification etape recule sans confirmation',
             'methode': 'patch', 'chemin': f'leads/{self.devis_envoye.pk}/',
             'corps': {'stage': stages.CONTACTED}},
            {'nom': 'ECR modification perdu sans motif', 'methode': 'patch',
             'chemin': neuf, 'corps': {'perdu': True}},
            {'nom': 'ECR modification perdu avec motif', 'methode': 'patch',
             'chemin': neuf,
             'corps': {'perdu': True, 'motif_perte': 'Prix trop élevé'}},
            {'nom': 'ECR modification ne plus contacter', 'methode': 'patch',
             'chemin': neuf, 'corps': {'ne_plus_contacter': True}},
        ]

    def _signer(self, avec_facture, lead=None):
        """Le lead (par défaut « suivi ») passe à SIGNED par l'acceptation de
        son devis (chemin réel : l'API des ventes, jouée par le responsable) ;
        une facture émise bloque la sortie."""
        from decimal import Decimal

        from apps.ventes.models import Devis, Facture
        lead = lead or self.suivi
        devis = Devis.objects.create(
            company=self.company, reference='DEV-202609-8801',
            client=self.client_, lead=lead,
            statut=Devis.Statut.ENVOYE, date_envoi=GEL,
            taux_tva=Decimal('20'))
        r = self._api('responsable').post(
            f'/api/django/ventes/devis/{devis.pk}/accepter/',
            {'nom': 'Signataire Inventé'}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.SIGNED)
        if avec_facture:
            Facture.objects.create(
                company=self.company, reference='FAC-202609-8801',
                devis=devis, client=self.client_,
                statut=Facture.Statut.EMISE, type_facture='acompte',
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'), created_by=self.resp)

    def _scenes_sortie_signe(self):
        corps = {'stage': stages.FOLLOW_UP, 'confirme_recul': True}
        chemin = f'leads/{self.suivi.pk}/'
        return [
            {'nom': 'ECR sortie signe acceptee', 'methode': 'patch',
             'chemin': chemin, 'corps': corps,
             'avant': lambda: self._signer(avec_facture=False)},
            {'nom': 'ECR sortie signe refusee', 'methode': 'patch',
             'chemin': chemin, 'corps': corps,
             'avant': lambda: self._signer(avec_facture=True)},
        ]

    def _scenes_roles(self):
        scenes = []
        for cle in self.lead_du:
            sien = f'leads/{self.lead_du[cle].pk}/'
            scenes += [
                {'nom': f'ECR role {cle} creation', 'methode': 'post',
                 'compte': cle, 'chemin': 'leads/', 'corps': {
                     'nom': 'Prospect Créé Par Rôle',
                     'telephone': '+212664000010',
                     'whatsapp': '+212664000011',
                     'email': 'cree.par.role@example.test'}},
                {'nom': f'ECR role {cle} modification', 'methode': 'patch',
                 'compte': cle, 'chemin': sien, 'corps': {'ville': 'Rabat'}},
                {'nom': f'ECR role {cle} reaffectation', 'methode': 'patch',
                 'compte': cle, 'chemin': sien,
                 'corps': {'owner': self.resp.pk}},
                {'nom': f'ECR role {cle} noter', 'methode': 'post',
                 'compte': cle, 'chemin': sien + 'noter/',
                 'famille': 'activite', 'corps': {'body': 'Note du rôle'}},
                # Le journal d'un lead dont le téléphone vient de changer :
                # c'est là que le masque « ••• » remplace une coordonnée.
                {'nom': f'ECR role {cle} historique', 'methode': 'get',
                 'compte': cle, 'chemin': sien + 'historique/',
                 'famille': 'activite',
                 'avant': lambda sien=sien: self._changer_telephone(sien)},
                {'nom': f'ECR role {cle} suppression', 'methode': 'delete',
                 'compte': cle, 'chemin': sien},
            ] + self._scenes_role_suite(cle)
        return scenes

    def _scenes_role_suite(self, cle):
        """Les autres écritures de la fiche, rejouées par le compte `cle` sur
        SON lead (étape CONTACTED au départ)."""
        lead = self.lead_du[cle]
        sien = f'leads/{lead.pk}/'
        note = {}

        def poser_note():
            note['pk'] = activity.log_note(
                lead, self.resp, 'Note à épingler').pk

        def archiver():
            r = self._api('responsable').post(BASE + sien + 'archiver/')
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))

        def scene(geste, methode, chemin, corps=None, **plus):
            return {'nom': f'ECR role {cle} {geste}', 'methode': methode,
                    'compte': cle, 'chemin': chemin, 'corps': corps, **plus}

        return [
            scene('etape avance', 'patch', sien,
                  {'stage': stages.QUOTE_SENT}),
            scene('perdu avec motif', 'patch', sien,
                  {'perdu': True, 'motif_perte': 'Prix trop élevé'}),
            scene('sortie signe', 'patch', sien,
                  {'stage': stages.FOLLOW_UP, 'confirme_recul': True},
                  avant=lambda: self._signer(False, lead)),
            self._scene_conflit(
                f'ECR role {cle} conflit de version', lead, cle),
            scene('archiver', 'post', sien + 'archiver/'),
            scene('restaurer', 'post', sien + 'restaurer/', avant=archiver),
            scene('epingler', 'post',
                  lambda: sien + f'activites/{note["pk"]}/epingler/',
                  famille='activite', avant=poser_note),
            scene('journal d appel', 'post', sien + 'log-interaction/',
                  {'kind': 'appel', 'body': 'Appel du rôle',
                   'outcome': 'joint'}, famille='activite'),
            scene('action de masse', 'post', 'leads/bulk/',
                  {'action': 'set_priorite', 'priorite': 'haute',
                   'ids': [lead.pk]}),
        ]

    def _changer_telephone(self, chemin):
        r = self._api('responsable').patch(
            BASE + chemin, {'telephone': '+212662000999'}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))

    def _scenes_liste(self):
        return [
            {'nom': f'ECR liste {libelle}', 'methode': 'get',
             'chemin': f'leads/?{requete}', 'forme': 'liste'}
            for libelle, requete in (
                ('search', f'search={_JETON}'),
                ('ordering', 'ordering=nom'),
                ('archived', 'archived=only'),
                ('page_size', 'page_size=2'),
                ('page hors bornes', 'page_size=2&page=99'))]

    def _scenes_actions(self):
        neuf = f'leads/{self.neuf.pk}/'
        return [
            {'nom': 'ECR action noter', 'methode': 'post',
             'chemin': neuf + 'noter/', 'famille': 'activite',
             'corps': {'body': 'Note du golden'}},
            {'nom': 'ECR action journal d appel', 'methode': 'post',
             'chemin': neuf + 'log-interaction/', 'famille': 'activite',
             'corps': {'kind': 'appel', 'body': 'Appel du golden',
                       'outcome': 'joint'}},
            {'nom': 'ECR action archiver', 'methode': 'post',
             'chemin': neuf + 'archiver/'},
            {'nom': 'ECR action restaurer', 'methode': 'post',
             'chemin': f'leads/{self.archive.pk}/restaurer/'},
            {'nom': 'ECR action epingler', 'methode': 'post',
             'chemin': neuf + f'activites/{self.note.pk}/epingler/',
             'famille': 'activite'},
            {'nom': 'ECR action de masse', 'methode': 'post',
             'chemin': 'leads/bulk/', 'corps': {
                 'action': 'set_priorite', 'priorite': 'haute',
                 'ids': [self.neuf.pk, self.contacte.pk]}},
        ]

    def _toutes_les_scenes(self):
        return (self._scenes_creation() + self._scenes_modification()
                + self._scenes_sortie_signe() + self._scenes_conflit()
                + self._scenes_roles() + self._scenes_liste()
                + self._scenes_actions())

    # -- tests -------------------------------------------------------------
    def test_creation(self):
        self._rejouer(self._scenes_creation())

    def test_modification(self):
        self._rejouer(self._scenes_modification())

    def test_sortie_de_signe(self):
        self._rejouer(self._scenes_sortie_signe())

    def _scene_conflit(self, nom, lead, compte='responsable'):
        chemin = f'leads/{lead.pk}/'
        lue = {}

        def avant():
            # Un autre onglet écrit : la version lue au départ est périmée.
            lue['version'] = Lead.objects.get(pk=lead.pk).lock_version
            r = self._api('responsable').patch(
                BASE + chemin, {'ville': 'Rabat'}, format='json')
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))

        def apres(resp):
            # La version rendue par le 409, renvoyée telle quelle, passe.
            self.assertEqual(resp.status_code, 409, getattr(resp, 'data', resp))
            r = self._api(compte).patch(
                BASE + chemin,
                {'ville': 'Fès', 'lock_version': resp.data['lock_version']},
                format='json')
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
            self.assertEqual(r.data['ville'], 'Fès')

        # Le corps est construit à l'appel : il porte la version lue AVANT.
        return {'nom': nom, 'methode': 'patch', 'chemin': chemin,
                'compte': compte, 'avant': avant, 'apres': apres,
                'corps': lambda: {'ville': 'Fès',
                                  'lock_version': lue['version']}}

    def _scenes_conflit(self):
        return [self._scene_conflit('ECR conflit de version', self.neuf)]

    def test_conflit_de_version(self):
        rendus = self._rejouer(self._scenes_conflit())
        corps = rendus['ECR conflit de version'][1]['corps']
        self.assertEqual(
            sorted(set(corps) & {'code', 'lock_version', 'actuel'}),
            ['actuel', 'code', 'lock_version'])

    def test_roles(self):
        from apps.crm.serializers_communs import PII_MASQUE
        rendus = self._rejouer(self._scenes_roles())

        def corps(compte, geste):
            return rendus[f'ECR role {compte} {geste}'][1]['corps']

        def telephone_au_journal(compte):
            return [(ligne['old_value'], ligne['new_value'])
                    for ligne in corps(compte, 'historique')
                    if ligne.get('field') == 'telephone']

        # Sans `client_pii_voir` : la FICHE rend les coordonnées vides (null,
        # avec `pii_masked`), et c'est le JOURNAL qui porte le masque « ••• ».
        for geste in ('creation', 'modification'):
            masque = corps('commercial-sans-pii', geste)
            self.assertTrue(masque['pii_masked'], geste)
            for champ in ('telephone', 'whatsapp', 'email'):
                self.assertIsNone(masque[champ], (geste, champ))
        clair = corps('commercial', 'modification')
        self.assertFalse(clair['pii_masked'])
        for champ in ('telephone', 'whatsapp', 'email'):
            self.assertTrue(clair[champ], champ)
        self.assertEqual(telephone_au_journal('commercial-sans-pii'),
                         [(PII_MASQUE, PII_MASQUE)])
        self.assertNotIn((PII_MASQUE, PII_MASQUE),
                         telephone_au_journal('commercial'))
        # Un refus de droit porte son code.
        refus = corps('commercial', 'reaffectation')
        self.assertEqual(
            rendus['ECR role commercial reaffectation'][1]['statut'], 403)
        self.assertEqual(refus['code'], 'droit_manquant')

    def test_liste(self):
        rendus = self._rejouer(self._scenes_liste())
        # Chaque champ cherché porte le jeton sur UN lead, et un seul.
        self.assertEqual(
            rendus['ECR liste search'][1]['corps']['count'],
            len(_CHAMPS_RECHERCHE))

    def test_actions(self):
        self._rejouer(self._scenes_actions())

    def test_aucun_golden_orphelin(self):
        attendus = {_nom_fichier(s['nom']) for s in self._toutes_les_scenes()}
        presents = {p.name for p in _GOLDEN_HTTP.glob(
            f'{_PREFIXE_ECRITURES}*.json')}
        if _CAPTURE_HTTP:
            for nom in presents - attendus:
                (_GOLDEN_HTTP / nom).unlink()
            return
        self.assertEqual(sorted(presents - attendus), [], 'golden orphelin')
        self.assertEqual(sorted(attendus - presents), [], 'golden absent')


# ==========================================================================
# Forme des vues : attributs de `LeadViewSet`, classes parentes, ordre des URL
# ==========================================================================
#
# Les inventaires du haut trient les routes et ne lisent pas les attributs de
# classe : ranger `LeadViewSet` en mixins pouvait changer le tri par défaut, la
# recherche ou l'ordre de résolution des méthodes sans rien faire rougir. Les
# valeurs sont écrites ICI, en clair : les changer est une décision, relue dans
# le diff de ce fichier.

_PARENTS_LEADVIEWSET = (
    'LeadViewSet', 'ExempleDuLead', 'OuvreMonExemple',
    'LeadCadenceActionsMixin', 'LeadIntakeActionsMixin',
    'LeadClientsActionsMixin', 'LeadVisitesActionsMixin',
    'LeadDevisActionsMixin',
    'LeadArchivageMixin',
    'LeadChatterMixin',
    'LeadMasseExportMixin',
    'LeadGeoMixin',
    'LeadListeMixin',
    '_RepliIsAdminMixin', 'EntiteScopeMixin',
    'CompanyScopedModelViewSet', 'TenantMixin', 'ModelViewSet',
    'CreateModelMixin', 'RetrieveModelMixin', 'UpdateModelMixin',
    'DestroyModelMixin', 'ListModelMixin', 'GenericViewSet', 'ViewSetMixin',
    'GenericAPIView', 'APIView', 'View', 'object')

#: `apps.crm.urls.urlpatterns`, dans l'ordre du fichier ('' = le routeur).
_URL_PREMIER_NIVEAU = (
    'webhooks/website-leads/', 'webhooks/meta-lead-ads/',
    'webhooks/demande-rdv/', 'public/lead-ref/<str:idempotency_key>/',
    'public/lead-affiner/<str:idempotency_key>/', 'fiche-exemple/',
    'assignable-users/', 'equipes/statistiques/', 'rapports/attribution/',
    'cockpit-equipe/', 'dispatch/', 'dispatch/<int:lead_id>/attribuer/',
    'dispatch/permanences/<int:equipe_id>/',
    'dispatch/reglages/<int:equipe_id>/',
    'leads/<int:lead_id>/roof-footprint/',
    'leads/<int:lead_id>/roof-footprint/recherche/',
    'leads/roof-footprint/recherche/<int:job_id>/',
    'leads/<int:lead_id>/photo-toit/', 'public/chat/sessions/',
    'public/chat/sessions/<str:token>/messages/',
    'public/chat/sessions/<str:token>/', 'public/booking/<str:token>/',
    'public/booking/<str:token>/reserve/', 'public/visite/',
    'public/questionnaire/<str:token>/', 'salle-vente/<str:token>/',
    'apporteur-portail/<str:token>/mes-deals/', 'forecast/rollup/',
    'forecast/historique/', 'leads/<int:lead_id>/playbook/',
    'assistant/a-relancer/', 'assistant/digest-matin/',
    'assistant/collegues/', 'assistant/leads/', 'assistant/leads/creer/',
    'assistant/leads/<int:lead_id>/whatsapp-devis-apercu/',
    'assistant/leads/<int:lead_id>/message-visite/',
    'assistant/touches/<int:touche_id>/', 'leads/<int:lead_id>/resume/',
    'leads/<int:lead_id>/brouillon-suivi/', '')

#: Les `router.register(...)` de `apps.crm.urls`, dans l'ordre du fichier.
_ROUTEUR = (
    ('clients', 'ClientViewSet', 'client'),
    ('leads', 'LeadViewSet', 'lead'),
    ('tags', 'LeadTagViewSet', 'leadtag'),
    ('motifs-perte', 'MotifPerteViewSet', 'motifperte'),
    ('canaux', 'CanalViewSet', 'canal'),
    ('parrainages', 'ParrainageViewSet', 'parrainage'),
    ('message-templates', 'MessageTemplateViewSet', 'messagetemplate'),
    ('appointments', 'AppointmentViewSet', 'appointment'),
    ('objectifs', 'ObjectifCommercialViewSet', 'objectifcommercial'),
    ('concurrents-perte', 'ConcurrentPerteViewSet', 'concurrentperte'),
    ('points-contact', 'PointContactViewSet', 'pointcontact'),
    ('site-profiles', 'SiteProfileViewSet', 'siteprofile'),
    ('plans-activite', 'PlanActiviteViewSet', 'planactivite'),
    ('relance-etapes', 'RelanceEtapeViewSet', 'relance-etape'),
    ('equipes', 'EquipeCommercialeViewSet', 'equipecommerciale'),
    ('website-lead-payloads', 'WebsiteLeadPayloadViewSet',
     'websiteleadpayload'),
    ('vues-enregistrees', 'SavedViewViewSet', 'savedview'),
    ('partenaires', 'PartenaireViewSet', 'partenaire'),
    ('forecast-entries', 'ForecastEntryViewSet', 'forecastentry'),
    ('plans-compte', 'PlanCompteViewSet', 'plancompte'),
    ('revues-compte', 'RevueCompteViewSet', 'revuecompte'),
    ('playbooks', 'PlaybookViewSet', 'playbook'),
    ('playbook-etapes', 'PlaybookEtapeViewSet', 'playbooketape'),
    ('playbook-taches', 'PlaybookTacheViewSet', 'playbooktache'),
    ('salles-vente', 'SalleVenteViewSet', 'salle-vente'),
    ('apporteurs', 'ApporteurViewSet', 'crm-apporteur'),
    ('deals-enregistres', 'DealEnregistreViewSet', 'deal-enregistre'),
    ('defis', 'DefiViewSet', 'crm-defi'),
    ('visites-externes', 'VisiteExterneViewSet', 'crm-visite-externe'),
    ('appareils-equipe', 'AppareilEquipeViewSet', 'crm-appareil-equipe'),
    ('regles-attribution', 'RegleAttributionViewSet',
     'crm-regle-attribution'),
    ('experiences-cadence', 'ExperienceCadenceViewSet',
     'crm-experience-cadence'))

#: Toutes les routes à plat, dans l'ordre de résolution : nombre et sha256 des
#: lignes `motif|nom`. Une route d'@action ajoutée ou déplacée change ce
#: résumé sans toucher les deux listes ci-dessus (les `routes__*.json` triés
#: disent alors laquelle).
_URL_A_PLAT = (368, 'df3a5c734ec2384bdf67e6a9b987f4269eec46dc47bbb7521dfca719f47752e9')


def _urls_a_plat():
    from apps.crm import urls as crm_urls
    from django.urls import URLResolver
    lignes = []

    def visite(patterns, prefixe):
        for p in patterns:
            motif = prefixe + str(p.pattern)
            if isinstance(p, URLResolver):
                visite(p.url_patterns, motif)
            else:
                lignes.append(f'{motif}|{p.name}')
    visite(crm_urls.urlpatterns, '')
    return lignes


class FormeDesVuesTests(TestCase):

    def test_attributs_de_classe_de_leadviewset(self):
        from apps.crm.views import LeadViewSet
        requete = LeadViewSet.queryset
        self.assertEqual({
            'queryset': {
                'modele': requete.model._meta.label,
                'select_related': requete.query.select_related,
                'prefetch_related': [
                    getattr(p, 'prefetch_through', p)
                    for p in requete._prefetch_related_lookups],
                'filtre': str(requete.query.where),
                'tri': list(requete.query.order_by),
                'annotations': list(requete.query.annotations)},
            'serializer_class': LeadViewSet.serializer_class.__name__,
            'read_permission': LeadViewSet.read_permission,
            'filter_backends': [
                c.__name__ for c in LeadViewSet.filter_backends],
            'search_fields': LeadViewSet.search_fields,
            'ordering_fields': LeadViewSet.ordering_fields,
            'ordering': LeadViewSet.ordering,
            'parser_classes': [
                c.__name__ for c in LeadViewSet.parser_classes],
            'entite_inconnue_404': LeadViewSet.entite_inconnue_404,
        }, {
            'queryset': {
                'modele': 'crm.Lead',
                'select_related': {'owner': {}, 'client': {},
                                   'updated_by': {}, 'archived_by': {}},
                'prefetch_related': ['devis', 'devis__lignes__produit',
                                     'devis__superseded_by'],
                'filtre': ('(AND: Exact(Col(crm_lead, crm.Lead.is_deleted), '
                           'False), Exact(Col(crm_lead, crm.Lead.exemple), '
                           'False))'),
                'tri': [],
                'annotations': []},
            'serializer_class': 'LeadSerializer',
            'read_permission': 'crm_voir',
            'filter_backends': ['_RechercheSansPii', 'OrderingFilter'],
            'search_fields': ['nom', 'prenom', 'societe', 'email',
                              'telephone', 'ville', 'client_ref',
                              'client_ref_provisoire'],
            'ordering_fields': ['nom', 'date_creation', 'stage', 'score'],
            'ordering': ['-date_creation', 'id'],
            'parser_classes': ['JSONParser'],
            'entite_inconnue_404': True,
        })

    def test_ordre_des_classes_parentes_de_leadviewset(self):
        from apps.crm.views import LeadViewSet
        self.assertEqual(
            tuple(c.__name__ for c in LeadViewSet.__mro__),
            _PARENTS_LEADVIEWSET)

    def test_ordre_des_url(self):
        import hashlib

        from apps.crm import urls as crm_urls
        self.assertEqual(
            tuple(str(p.pattern) for p in crm_urls.urlpatterns),
            _URL_PREMIER_NIVEAU)
        self.assertEqual(
            tuple((prefixe, vue.__name__, nom)
                  for prefixe, vue, nom in crm_urls.router.registry),
            _ROUTEUR)
        lignes = _urls_a_plat()
        self.assertEqual(
            (len(lignes),
             hashlib.sha256('\n'.join(lignes).encode('utf-8')).hexdigest()),
            _URL_A_PLAT)


# ==========================================================================
# L5F-028 — captures NON VIDES des trois routes de doublons
# ==========================================================================
#
# `GET_leads_doublons.json` (plus haut) fige une réponse VIDE : la fixture
# commune n'a aucun doublon. Cette classe sème les siens, sans toucher à celle
# des autres captures, et écrit dans le sous-dossier `doublons/` (les
# recherches d'orphelins du dossier parent ne descendent pas). Les trois routes
# lisent `leads_doublons.resume_doublon`.
#
# Capture : `UPDATE_GOLDEN=1 python manage.py test apps.crm.tests_scission_golden.ScissionGoldenDoublonsTests`.


class _NormaliseurDoublons(_Normaliseur):

    def __call__(self, valeur, cle=None, famille_id=None):
        # Les identifiants de l'atelier sont des leads : sans cela ils seraient
        # rendus bruts (`suggested_survivor_id`) ou hors famille (`members`).
        if cle == 'suggested_survivor_id':
            return self._etiquette('lead', valeur)
        if cle == 'members' and isinstance(valeur, dict):
            return {k: self(v, k, 'lead') for k, v in valeur.items()}
        return super().__call__(valeur, cle, famille_id)


class ScissionGoldenDoublonsTests(TestCase):

    def setUp(self):
        from apps.ventes.models import Devis
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.fx = _Fixture()
        self.company = self.fx.noter('company', Company.objects.create(
            nom='Golden doublons crm', slug='golden-doublons-crm'))
        autre = self.fx.noter('company', Company.objects.create(
            nom='Golden doublons autre', slug='golden-doublons-autre'))
        self.resp = self.fx.noter('user', User.objects.create_user(
            username='golden-dbl-resp', password='x',
            role_legacy='responsable', company=self.company))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.resp)}')

        def lead(age, nom, company=None, **champs):
            cree = self.fx.noter('lead', Lead.objects.create(
                company=company or self.company, nom=nom, **champs))
            # Des dates de création distinctes : l'ordre des membres et le
            # survivant suggéré ne dépendent pas de la base.
            Lead.objects.filter(pk=cree.pk).update(
                date_creation=GEL - datetime.timedelta(days=age))
            return cree

        tel, email = '+212660000101', 'foyer.invente@example.test'
        self.pivot = lead(
            1, 'Prospect Jumeau', prenom='Alpha', societe='Atelier Inventé',
            telephone=tel, email=email, ville='Casablanca',
            stage=stages.NEW, owner=self.resp)
        # Même numéro écrit autrement ET même e-mail : identité forte.
        self.fort = lead(
            2, 'Prospect Jumeau Bis', telephone='0660 00 01 01', email=email,
            ville='Rabat', stage=stages.CONTACTED, owner=self.resp)
        # E-mail seul, archivé : rapproché sans être une identité forte.
        self.faible = lead(
            3, 'Prospect Jumeau Ancien', telephone='+212660000102',
            email=email, stage=stages.QUOTE_SENT, owner=self.resp,
            is_archived=True, archived_at=GEL, archived_by=self.resp)
        # Second groupe de l'atelier, par le nom seulement.
        lead(4, 'Prospect Homonyme', telephone='+212660000201',
             stage=stages.NEW, owner=self.resp)
        lead(5, 'Prospect Homonyme', telephone='+212660000202',
             stage=stages.FOLLOW_UP, owner=self.resp)
        # AUTRE société, mêmes coordonnées et même nom : jamais rendu.
        self.etranger = lead(
            0, 'Prospect Jumeau', company=autre, prenom='Alpha',
            societe='Atelier Inventé', telephone=tel, email=email,
            stage=stages.NEW)

        # De quoi rendre `nb_devis`, `nb_activites` et l'aperçu non nuls.
        client = self.fx.noter('client', Client.objects.create(
            company=self.company, nom='Client Doublon'))
        Devis.objects.create(
            company=self.company, reference='DEV-202609-8802', client=client,
            lead=self.fort, statut=Devis.Statut.BROUILLON,
            taux_tva=decimal.Decimal('20'))
        activity.log_note(self.fort, self.resp, 'Note du doublon')
        RelanceEtape.objects.create(
            company=self.company, lead=self.fort, cadence='contact', ordre=1,
            canal=RelanceEtape.Canal.APPEL, cle='', libelle='Appel du doublon',
            due_at=GEL, due_date=GEL.date(), cadence_depart=GEL)

    def test_golden_doublons(self):
        appels = (
            ('GET leads doublons', 'leads/doublons/'),
            ('GET leads duplicates', f'leads/{self.pivot.pk}/duplicates/'),
            ('GET leads check-duplicates',
             'leads/check-duplicates/?telephone=%2B212660000101'
             '&email=foyer.invente@example.test'
             f'&exclude={self.pivot.pk}'),
        )
        noms = {libelle: 'doublons/' + _nom_fichier(libelle)
                for libelle, _chemin in appels}
        if _CAPTURE_HTTP:
            (_GOLDEN_HTTP / 'doublons').mkdir(parents=True, exist_ok=True)
        for libelle, chemin in appels:
            with self.subTest(appel=libelle):
                resp = self.api.get(BASE + chemin)
                self.assertEqual(resp.status_code, 200, resp.content)
                brut = json.loads(resp.content.decode('utf-8'))
                # Une re-capture ne peut pas figer une réponse vide.
                self.assertTrue(brut, libelle)
                lignes = ([m for g in brut for m in g['members']]
                          if 'members' in brut[0] else brut)
                self.assertNotIn(self.etranger.pk, [x['id'] for x in lignes])
                obtenu = {
                    'appel': libelle, 'statut': resp.status_code,
                    'corps': _NormaliseurDoublons(self.fx, 'lead', [])(brut)}
                if _CAPTURE_HTTP:
                    _ecrire(noms[libelle], obtenu)
                    continue
                ecarts = _ecarts(_lire(noms[libelle]), obtenu)
                if ecarts:
                    self.fail(f'{libelle} : ' + ' ; '.join(ecarts[:15]))
        self.assertEqual(
            sorted(f'doublons/{p.name}'
                   for p in (_GOLDEN_HTTP / 'doublons').glob('*.json')),
            sorted(noms.values()), 'golden doublons orphelin ou absent')


# ==========================================================================
# Captures NON VIDES de `leads/sla-breach/` (fiches, puis `?resume=1`)
# ==========================================================================
#
# `GET_leads_sla-breach.json` (plus haut) fige le cas « aucun retard » : la
# fixture commune crée ses leads à l'instant gelé. Cette classe sème les siens
# et écrit dans le sous-dossier `sla/`, sans toucher aux autres captures. Le
# délai du profil est à 48 h (et non les 24 h par défaut) : la capture voit
# donc que le réglage de la société est lu.
#
# Capture : `UPDATE_GOLDEN=1 python manage.py test apps.crm.tests_scission_golden.ScissionGoldenSlaTests`.


class _NormaliseurSla(_Normaliseur):

    def __call__(self, valeur, cle=None, famille_id=None):
        # `ids` (résumé) est une liste de leads : sans cela, des pk bruts.
        if cle == 'ids' and isinstance(valeur, list):
            return [self._etiquette('lead', v) for v in valeur]
        return super().__call__(valeur, cle, famille_id)


class ScissionGoldenSlaTests(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.fx = _Fixture()
        self.company = self.fx.noter('company', Company.objects.create(
            nom='Golden SLA crm', slug='golden-sla-crm'))
        autre = self.fx.noter('company', Company.objects.create(
            nom='Golden SLA autre', slug='golden-sla-autre'))
        CompanyProfile.objects.update_or_create(
            company=self.company, defaults={'lead_sla_hours': 48})
        self.resp = self.fx.noter('user', User.objects.create_user(
            username='golden-sla-resp', password='x',
            role_legacy='responsable', company=self.company))
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.resp)}')

        def lead(heures, nom, company=None, **champs):
            champs.setdefault('stage', stages.NEW)
            cree = self.fx.noter('lead', Lead.objects.create(
                company=company or self.company, nom=nom,
                telephone=f'+212662000{heures:03d}', **champs))
            Lead.objects.filter(pk=cree.pk).update(
                date_creation=GEL - datetime.timedelta(hours=heures))
            return cree

        # En retard, créées dans le DÉSORDRE : l'ordre rendu (la plus ancienne
        # d'abord) ne peut pas venir des identifiants.
        recent = lead(72, 'Prospect Retard Récent', owner=self.resp)
        ancien = lead(216, 'Prospect Retard Ancien', prenom='Alpha',
                      ville='Casablanca', owner=self.resp)
        moyen = lead(120, 'Prospect Retard Moyen')
        self.en_retard = [ancien.pk, moyen.pk, recent.pk]

        # Aussi vieilles, hors règle : une seule raison d'exclusion chacune.
        lead(200, 'Prospect Déjà Contacté', first_contacted_at=GEL)
        lead(201, 'Prospect Perdu', perdu=True)
        lead(202, 'Prospect Opposé', ne_plus_contacter=True)
        lead(203, 'Prospect Archivé', is_archived=True, archived_at=GEL,
             archived_by=self.resp)
        lead(204, 'Prospect Avancé', stage=stages.CONTACTED)
        # Sous le délai de la société (mais au-delà des 24 h par défaut).
        lead(30, 'Prospect Dans Les Temps')
        # AUTRE société, en retard : jamais rendu.
        lead(205, 'Prospect Voisin', company=autre)

    def test_golden_sla_non_vide(self):
        appels = (
            ('GET leads sla-breach', 'leads/sla-breach/'),
            ('GET leads sla-breach resume', 'leads/sla-breach/?resume=1'),
        )
        noms = {libelle: 'sla/' + _nom_fichier(libelle)
                for libelle, _chemin in appels}
        if _CAPTURE_HTTP:
            (_GOLDEN_HTTP / 'sla').mkdir(parents=True, exist_ok=True)
        for libelle, chemin in appels:
            with self.subTest(appel=libelle):
                resp = self.api.get(BASE + chemin)
                self.assertEqual(resp.status_code, 200, resp.content)
                brut = json.loads(resp.content.decode('utf-8'))
                # Une re-capture ne peut pas figer une réponse vide ou fausse.
                self.assertEqual(
                    sorted(x['id'] for x in brut['results']),
                    sorted(self.en_retard))
                obtenu = {
                    'appel': libelle, 'statut': resp.status_code,
                    'corps': _NormaliseurSla(self.fx, 'lead', [])(brut)}
                if _CAPTURE_HTTP:
                    _ecrire(noms[libelle], obtenu)
                    continue
                ecarts = _ecarts(_lire(noms[libelle]), obtenu)
                if ecarts:
                    self.fail(f'{libelle} : ' + ' ; '.join(ecarts[:15]))
        self.assertEqual(
            sorted(f'sla/{p.name}'
                   for p in (_GOLDEN_HTTP / 'sla').glob('*.json')),
            sorted(noms.values()), 'golden sla orphelin ou absent')
