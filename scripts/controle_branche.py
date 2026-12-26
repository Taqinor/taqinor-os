#!/usr/bin/env python3
"""Contrôle local d'une ou plusieurs branches, sans modèle : un script lent, un résumé court.

POURQUOI. Mesure du 22 au 25/12/2026 sur la campagne calepinage L5 : lancer, attendre et relire
tests et gardes coûtait 27 % des tokens. Ici une lane pousse et s'arrête ; ce script examine la
branche et rend un résumé de 10 lignes au plus, le détail restant dans des fichiers.

LA CI D'ABORD (Reda, 25/12/2026). La branche est poussée et sa PR ouverte AVANT ce contrôle, qui tourne
en parallèle et n'est jamais une condition pour pousser, assembler ou fusionner : la CI répond en
40 minutes environ, un contrôle avec les tests Django a dépassé 3 heures sur une seule branche.

Usage :
    python scripts/controle_branche.py <branche> [<branche> ...] [--base origin/main]
    python scripts/controle_branche.py --file <branche> <branche> ...   (même chose, dit autrement)
    python scripts/controle_branche.py --etat                           (lit la file, n'attend pas)
Options : --minutes N (arrêt au bout de N minutes par branche, défaut 15 ; 0 : sans limite),
--avec-django (joue aussi les tests Django, des heures, sans limite de temps sauf --minutes),
--sans-django (rien du serveur), --sans-fetch (référence déjà ici), --complet (toutes les suites d'écran),
--jobs N (gardes simultanées, défaut 2), --resultats DOSSIER (défaut : dossier temporaire).
Codes : 0 vert, 1 rouge, 2 non jugé (une panne n'est jamais un vert).

UN SEUL contrôle à la fois sur le poste, dans l'ordre d'arrivée. La file et la copie de travail
vivent à côté du dépôt principal (`../taqinor-controle/`). Un programme mort perd sa place seul.

CE QUI EST JOUÉ, dans cette copie dédiée (jamais celle d'un agent), selon les fichiers changés :
  * les gardes de `scripts/ci_guards.py` (flake8, lint-imports, forme, placement, CODEMAP…) ; les
    tests DES outils ne sont joués que si la branche touche, hors produit, un fichier qu'ils nomment ;
  * côté serveur : migrations manquantes, schéma OpenAPI, empreinte du rendu ;
  * eslint des fichiers changés ; vitest lié aux fichiers changés, plus les tests qui citent un fichier
    changé par son nom ; dès qu'un fichier de `frontend/` change, même un .css, TOUS les tests de logique
    pure du job `frontend-static` (`node --test "src/**/*.test.mjs"`). La copie est un commit propre :
    « SPL280 (c) css_golden --base HEAD », rouge sur un arbre non commité, n'y donne pas de faux rouge ;
  * avec --avec-django seulement : les tests Django changés ou qui nomment un module changé — SANS
    Docker, sur SQLite en mémoire.
Avec une limite, l'utile d'abord : les gardes les plus courtes (durées du contrôle précédent) sur un quart
du temps, puis les tests d'écran directs des fichiers changés, avant tous ceux qui leur sont liés. Au bout
du temps donné, la commande en cours est arrêtée : les rouges déjà vus sont rendus, le reste est dit NON
JUGÉ. Le dernier cinquième du temps est gardé pour comparer ces rouges à la base.
Tout rouge est comparé PAR NOM à la base commune ; les verdicts de la base sont gardés par commit.

LIMITES. SQLite n'est pas PostgreSQL et WeasyPrint peut manquer : un test qui en dépend est rouge
aussi sur la base et n'est donc pas jugé ici. E2E et build restent à la CI, qui garde le dernier mot.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import html
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import sysconfig
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
JOBS_GARDES = ('stage-names', 'backend-lint-fast')
ECRANS = ('frontend', 'apps/web')
SOURCES_ECRAN = ('.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.astro', '.json', '.css')
CONFIG_ECRAN = re.compile(r'(package(-lock)?\.json|(vite|vitest)\.config\.\w+)$')
PRODUIT = ('frontend/', 'apps/', 'backend/', 'docs/')  # les vraies gardes, toutes jouées, les couvrent
TEST_OUTIL = re.compile(r'unittest (scripts\.tests\.\w+)')
# Tests de logique pure et contrôle d'alertes du job `frontend-static` : toujours tous, c'est rapide.
NODE_TESTS = ('src/**/*.test.mjs', 'scripts/check_no_alert_parametres.test.mjs')
GARDES_ECRAN = {f'frontend {nom}': (f'node {option}scripts/{nom}.mjs', 'frontend') for nom, option in (
    ('check_no_danger', ''), ('check_hex', ''), ('check_dockerfile_context', '--test '))}
CAS_NODE = re.compile(r'<testcase name="([^"]*)"[^<]*? file="([^"]*)" failure="([^"]*)"')
MAX_FICHIERS = 150  # au-delà, la ligne de commande Windows devient trop longue
MAX_CITATIONS = 60  # un module nommé par plus de tests (« services », « devis »…) ferait tout jouer
DELAI_GARDE, DELAI_SUITE = 900, 7200
ECOULE = 'temps écoulé, laissé à la CI'
MINUTES = 15  # par branche : au-delà, la CI a répondu ou va répondre
VERT, ROUGE, NON_JUGE = 'vert', 'rouge', 'non jugé'
# Un contrôle modifié ne relit pas les rouges de base d'avant : ils pouvaient venir de ses propres réglages.
VERSION = hashlib.sha256(Path(__file__).read_bytes().replace(b'\r', b'')).hexdigest()[:8]
CODES = {VERT: 0, ROUGE: 1, NON_JUGE: 2}

REGLAGES_SQLITE = '''"""Réglages jetables de controle_branche.py : aucun service, aucune vraie base."""
from erp_agentique.settings.dev import *  # noqa: F401,F403
from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.search import SearchVector
from django.core.cache import cache
from django.db.models.fields.json import KeyTextTransform
from django.db.models.lookups import Exact
from django.test import SimpleTestCase

DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
CELERY_TASK_ALWAYS_EAGER = False  # comme la CI : mise en file, jamais exécutée dans la requête
CELERY_BROKER_URL = 'memory://'
CELERY_RESULT_BACKEND = 'cache+memory://'


class _SansMigrations:
    def __contains__(self, item):
        return True

    def __getitem__(self, item):
        return None


MIGRATION_MODULES = _SansMigrations()
for _nom in ('constraint_sql', 'create_sql', 'remove_sql'):
    setattr(ExclusionConstraint, _nom, lambda self, model, editor: None)
KeyTextTransform.register_lookup(Exact)
# L'index plein texte n'existe pas ici : son échec empoisonnerait la transaction du test.
SearchVector.as_sqlite = lambda self, compiler, connection, **k: ('NULL', [])
# SQLite redonne les mêmes numéros à chaque test : un marqueur de cache y serait pris pour le leur.
_preparer = SimpleTestCase._pre_setup.__func__


def _cache_vide(cls):
    cache.clear()
    _preparer(cls)


SimpleTestCase._pre_setup = classmethod(_cache_vide)
'''
# WeasyPrint réclame des bibliothèques absentes de Windows : l'import passe, tout rendu échoue.
DOUBLURE_WEASYPRINT = '''class _Absent:
    def __init__(self, *a, **k):
        raise RuntimeError('WeasyPrint absent de ce poste')


def __getattr__(nom):
    if nom.startswith('__'):
        raise AttributeError(nom)
    return _Absent
'''
# drf-spectacular applique os.path.commonpath à des URL : sous Windows les barres s'inversent.
CHEMINS_URL = 'import os\nimport posixpath\nos.path.commonpath = posixpath.commonpath\n'


class NonJuge(Exception):
    """Le contrôle n'a pas pu avoir lieu : ni vert ni rouge."""


class Echeance:
    """L'heure (time.monotonic) où toute commande s'arrête ; None : pas de limite."""

    fin = None


# ── Outils ───────────────────────────────────────────────────────────────────

def lancer(commande, dossier, journal, delai, shell=False, ajouts=None):
    """Lance une commande, à l'heure UTC comme la CI ; la sortie va au journal. Rend le code de sortie."""
    env = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONUTF8='1', CI='1', TZ='UTC', **(ajouts or {}))
    env['PATH'] = os.pathsep.join([os.path.dirname(sys.executable), sysconfig.get_path('scripts'),
                                   env.get('PATH', '')])
    if Echeance.fin is not None:
        delai = min(delai, Echeance.fin - time.monotonic())
        if delai <= 0:
            raise NonJuge(ECOULE)
    with open(journal, 'ab') as sortie:
        sortie.write(f'$ {commande}   (dans {dossier})\n'.encode('utf-8'))
        sortie.flush()
        with subprocess.Popen(commande, cwd=dossier, env=env, shell=shell, stdin=subprocess.DEVNULL,
                              stdout=sortie, stderr=subprocess.STDOUT) as proc:
            try:
                return proc.wait(timeout=delai)
            except subprocess.TimeoutExpired:
                arreter(proc)
                if Echeance.fin is not None and time.monotonic() >= Echeance.fin:
                    raise NonJuge(ECOULE) from None
                raise NonJuge(f'délai de {delai // 60:.0f} min dépassé') from None


def arreter(proc):
    """Arrête la commande lancée ici ET ses enfants, rien d'autre."""
    if os.name == 'nt':
        subprocess.run(['taskkill', '/F', '/T', '/PID', str(proc.pid)], capture_output=True, check=False)
    proc.kill()


def git(dossier, *arguments, delai=3600):
    """Une commande git, longue si besoin ; lève NonJuge avec le message de git."""
    try:
        fini = subprocess.run(['git', *arguments], cwd=dossier, capture_output=True, timeout=delai, check=False)
    except subprocess.TimeoutExpired:
        raise NonJuge(f'git {arguments[0]} : délai dépassé') from None
    if fini.returncode:
        lignes = fini.stderr.decode('utf-8', 'replace').strip().splitlines() or ['sans message']
        raise NonJuge(f'git {arguments[0]} : {lignes[-1][:160]}')
    return fini.stdout.decode('utf-8', 'replace').strip()


def abreger(noms, limite=4, largeur=150):
    """Quelques noms, puis le nombre restant."""
    reste = len(noms) - limite
    return ' ; '.join(n[:largeur] for n in noms[:limite]) + (f' ; et {reste} autre(s)' if reste > 0 else '')


def marque(branche):
    """Un nom de branche rendu utilisable comme nom de fichier."""
    return re.sub(r'[^A-Za-z0-9._-]+', '-', branche)


def lire_brut(chemin):
    """Le texte avec ses vraies fins de ligne ; vide si le fichier manque."""
    return Path(chemin).read_bytes().decode('utf-8', 'replace') if Path(chemin).exists() else ''


def lire(chemin):
    return Path(chemin).read_text(encoding='utf-8', errors='replace')


# ── File d'attente ───────────────────────────────────────────────────────────

class Verrou:
    """Verrou du système d'exploitation : il tombe seul si le programme meurt."""

    def __init__(self, chemin):
        self.fichier = open(chemin, 'a+b')  # noqa: SIM115 — ouvert tant que le verrou vit

    def essayer(self):
        try:
            if os.name == 'nt':
                import msvcrt
                self.fichier.seek(100_000)  # hors du texte : le fichier reste lisible par --etat
                msvcrt.locking(self.fichier.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(self.fichier, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return False
        return True

    def fermer(self):
        self.fichier.close()


class Place:
    """La place d'une branche dans la file : un fichier verrouillé par son programme."""

    def __init__(self, file, branche):
        file.mkdir(parents=True, exist_ok=True)
        self.file = file
        self.chemin = file / f'{time.time_ns():020d}-{os.getpid()}.txt'
        self.chemin.write_text(branche, encoding='utf-8')
        self.verrou = Verrou(self.chemin)
        self.verrou.essayer()

    def attendre(self, pause=5):
        while places(self.file)[0][0] != self.chemin:
            time.sleep(pause)

    def rendre(self):
        self.verrou.fermer()
        self.chemin.unlink(missing_ok=True)


def places(file):
    """[(fichier, branche)] dans l'ordre d'arrivée ; retire les places des programmes morts."""
    vivantes = []
    for chemin in sorted(file.glob('*.txt')) if file.exists() else []:
        try:
            recente = time.time() - chemin.stat().st_mtime < 10  # peut-être pas encore verrouillée
            sonde = Verrou(chemin)
            morte = not recente and sonde.essayer()
            sonde.fermer()
            if morte:
                chemin.unlink(missing_ok=True)
            else:
                vivantes.append((chemin, lire(chemin)))
        except OSError:
            continue  # rendue entre-temps
    return vivantes


# ── Copie de travail ─────────────────────────────────────────────────────────

def retirer_liens(copie):
    """Retire les jonctions `node_modules` par rmdir seul : la cible n'est jamais vidée."""
    for ecran in ECRANS:
        lien = Path(copie) / ecran / 'node_modules'
        if lien.is_symlink():
            lien.unlink()
        elif lien.exists():
            os.rmdir(lien)  # refuse un vrai dossier non vide ; ne suit pas une jonction


def placer(copie, sha):
    """Met la copie dédiée sur un commit, sans rien garder du contrôle précédent.

    Fins de ligne LF comme en CI : en CRLF, des goldens sont rouges ici même sur la base et cachent les vrais."""
    if not (Path(copie) / '.git').exists():
        git(RACINE, 'worktree', 'add', '--no-checkout', '--detach', str(copie), sha)
    retirer_liens(copie)
    if '\r\n' in lire_brut(Path(copie) / 'CLAUDE.md'):  # copie d'avant : tout est réécrit une fois
        git(copie, 'read-tree', '--empty')
    git(copie, '-c', 'core.autocrlf=false', 'checkout', '--quiet', '--force', '--detach', sha)
    git(copie, 'clean', '-fdq')


def paquets_differents(copie, ecran, installes):
    """Nombre de paquets installés dans une autre version que celle demandée par la branche."""
    try:
        presents = json.loads(lire(Path(installes) / '.package-lock.json'))['packages']
    except OSError:
        return -1  # rien d'installé
    voulus = json.loads(lire(Path(copie) / ecran / 'package-lock.json'))['packages']
    return (sum(1 for n, p in presents.items() if n in voulus and voulus[n].get('version') != p.get('version'))
            + sum(1 for n, p in voulus.items() if n and n not in presents and not p.get('optional')))


def dependances(copie, ecran, principal, outils, journal):
    """Un node_modules aux versions exactes de la branche : celui du dépôt principal, sinon le nôtre."""
    Path(outils).mkdir(parents=True, exist_ok=True)
    # Vite ne sert un fichier que sous la racine de l'espace de travail : elle couvre la copie ET nos paquets.
    (Path(outils) / 'pnpm-workspace.yaml').touch()
    cible = Path(principal) / ecran / 'node_modules'
    if ecran == 'frontend' and not paquets_differents(copie, ecran, cible):  # apps/web : hors racine, refusé
        return cible
    verrou = Path(copie) / ecran / 'package-lock.json'
    marque_ecran = marque(ecran)
    dossier = Path(outils) / 'paquets' / f'{marque_ecran}-{hashlib.sha1(verrou.read_bytes()).hexdigest()[:10]}'
    if paquets_differents(copie, ecran, dossier / 'node_modules'):
        for ancien in dossier.parent.glob(f'{marque_ecran}-*'):
            shutil.rmtree(ancien, ignore_errors=True)  # une seule version gardée par écran
        dossier.mkdir(parents=True, exist_ok=True)
        for nom in ('package.json', 'package-lock.json'):
            shutil.copy2(verrou.parent / nom, dossier)
        if lancer('npm ci --prefer-offline --no-audit --no-fund', dossier, journal, DELAI_SUITE, shell=True):
            raise NonJuge(f'{ecran} : npm ci en échec ({journal.name})')
    return dossier / 'node_modules'


def lier(copie, ecran, cible):
    """Jonction de la copie vers des dépendances installées ailleurs."""
    lien = Path(copie) / ecran / 'node_modules'
    if lien.exists():
        return
    if os.name == 'nt':
        subprocess.run(['cmd', '/c', 'mklink', '/J', str(lien), str(cible)], capture_output=True, check=False)
    else:
        lien.symlink_to(cible, target_is_directory=True)
    if not lien.exists():
        raise NonJuge(f'{ecran} : lien node_modules impossible')


# ── Contrôles : chacun rend {nom du rouge: première ligne d'erreur} ──────────

class Controle:
    """Tous les contrôles d'UN commit placé dans la copie."""

    def __init__(self, copie, sorties, principal, outils, jobs=2, base='origin/main'):
        self.copie, self.sorties, self.principal = Path(copie), Path(sorties), Path(principal)
        self.outils, self.jobs, self.base = Path(outils), jobs, base
        self.sorties.mkdir(parents=True, exist_ok=True)

    # Gardes ------------------------------------------------------------------
    def gardes(self):
        """{nom: (commande, dossier)} telles que la branche contrôlée les définit."""
        spec = importlib.util.spec_from_file_location('ci_guards_controle', self.copie / 'scripts/ci_guards.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        ecran = {n: g for n, g in GARDES_ECRAN.items() if (self.copie / 'frontend' / g[0].split()[-1]).exists()}
        return ecran | {nom: garde for job in JOBS_GARDES for nom, *garde in module.GARDES[job]}

    def garde_utile(self, commande, changes):
        """Une garde l'est toujours ; le test D'UN outil, seulement s'il nomme un fichier changé."""
        test = TEST_OUTIL.search(commande)
        if not test:
            return not commande.startswith('node ') or any(c.startswith(('frontend/', 'apps/web/')) for c in changes)
        source = self.copie / (test.group(1).replace('.', '/') + '.py')
        if not source.exists():
            return True
        texte = lire(source) + source.name
        outils = [Path(c) for c in changes if not c.startswith(PRODUIT)]
        noms = {c.name for c in outils} | {c.stem for c in outils if len(c.stem) > 5}  # importés sans extension
        return any(re.search(rf'(?<![A-Za-z0-9]){re.escape(nom)}(?![A-Za-z0-9])', texte) for nom in noms)

    def jouer_gardes(self, gardes):
        memoire = self.outils / 'durees-gardes.json'
        connues = json.loads(lire(memoire)) if memoire.exists() else {}

        def une(paire):
            nom, (commande, dossier) = paire
            journal = self.sorties / f"garde-{hashlib.sha1(nom.encode()).hexdigest()[:10]}.log"
            debut = time.monotonic()
            try:
                code = lancer(commande.replace('origin/main', self.base), self.copie / dossier, journal,
                              DELAI_GARDE, shell=True)
            except (NonJuge, OSError) as erreur:
                return nom, None, str(erreur), time.monotonic() - debut
            return nom, code, premiere_erreur(lire(journal)), time.monotonic() - debut

        with ThreadPoolExecutor(max_workers=max(1, self.jobs)) as groupe:
            finis = list(groupe.map(une, sorted(gardes.items(), key=lambda g: connues.get(g[0], 0))))
        durees = sorted(((duree, nom) for nom, _, _, duree in finis), reverse=True)
        (self.sorties / 'durees-gardes.txt').write_text(
            '\n'.join(f'{duree:6.0f} s  {nom}' for duree, nom in durees), encoding='utf-8')
        # Une garde coupée a duré au moins ce temps-là ; une garde jamais lancée n'apprend rien.
        connues |= {nom: round(max(duree, connues.get(nom, 0) if code is None else 0), 1)
                    for nom, code, _, duree in finis if code is not None or duree > 1}
        self.outils.mkdir(parents=True, exist_ok=True)
        memoire.write_text(json.dumps(connues, ensure_ascii=False, indent=1), encoding='utf-8')
        coupees = [nom for nom, code, message, _ in finis if code is None and message == ECOULE]
        return ({nom: message for nom, code, message, _ in finis if code},
                [f'{nom} : {message}' for nom, code, message, _ in finis if code is None and message != ECOULE]
                + ([f'{len(coupees)} gardes, les plus longues : {ECOULE}'] if coupees else []))

    # Écran -------------------------------------------------------------------
    def tests_citant(self, ecran, changes):
        """Tests d'écran directs : ils citent un fichier changé par son nom, ou portent le sien."""
        propres = {Path(c).name.split('.')[0] for c in changes if c.startswith(ecran + '/')} - {'index'}
        noms = {Path(c).name for c in changes if Path(c).stem not in ('index', '__init__', 'apps', 'models')}
        if not noms:
            return []
        motif = re.compile(r'(?<![\w-])(' + '|'.join(map(re.escape, sorted(noms))) + r')(?![\w-])')
        dossier, trouves = self.copie / ecran, []
        for racine, dossiers, fichiers in os.walk(dossier):
            dossiers[:] = [d for d in dossiers if d not in ('node_modules', 'dist', '.astro', 'e2e')]
            for nom in fichiers:
                if '.test.' in nom and (nom.split('.')[0] in propres or motif.search(lire(Path(racine) / nom))):
                    trouves.append((Path(racine) / nom).relative_to(dossier).as_posix())
        return trouves

    def eslint(self, fichiers):
        if not fichiers:
            return {}
        cibles = fichiers if len(fichiers) <= MAX_FICHIERS else ['.']
        rapport = self.sorties / 'eslint.json'
        code = lancer(['node', 'node_modules/eslint/bin/eslint.js', '--no-warn-ignored', '-f', 'json', '-o',
                       str(rapport), *cibles], self.copie / 'frontend', self.sorties / 'eslint.log', DELAI_SUITE)
        if code > 1 or not rapport.exists():
            raise NonJuge(f'eslint en erreur (code {code})')
        return {f"eslint {Path(r['filePath']).name}": next(m['message'] for m in r['messages'] if m['severity'] == 2)
                for r in json.loads(lire(rapport)) if r['errorCount']}

    def vitest(self, ecran, arguments, passage):
        dossier = self.copie / ecran
        rapport = self.sorties / f"vitest-{ecran.replace('/', '-')}-{passage}.json"
        code = lancer(['node', 'node_modules/vitest/vitest.mjs', *arguments, '--passWithNoTests',
                       '--reporter=json', f'--outputFile={rapport}'], dossier, rapport.with_suffix('.log'), DELAI_SUITE)
        if not rapport.exists():
            raise NonJuge(f'{ecran} : vitest n’a rendu aucun rapport (code {code})')
        rouges, joues = {}, set()
        for fichier in json.loads(lire(rapport))['testResults']:
            nom = os.path.relpath(fichier['name'], dossier.resolve()).replace(os.sep, '/')
            joues.add(nom)
            tests = [t for t in fichier.get('assertionResults', []) if t['status'] == 'failed']
            for test in tests:
                rouges[f"{ecran}/{nom} › {test['fullName']}"] = premiere_ligne((test['failureMessages'] or [''])[0])
            if fichier['status'] == 'failed' and not tests:
                rouges[f'{ecran}/{nom}'] = premiere_ligne(fichier.get('message', ''))
        if code and not rouges:
            raise NonJuge(f'{ecran} : vitest en erreur sans test rouge (code {code})')
        return rouges, joues

    def node_test(self, fichiers):
        """node:test, avec la commande du job `frontend-static` : rend (rouges, nombre de tests joués)."""
        rapport = self.sorties / 'node-test.xml'
        code = lancer(['node', '--test', '--test-reporter=junit', f'--test-reporter-destination={rapport}', *fichiers],
                      self.copie / 'frontend', rapport.with_suffix('.log'), DELAI_SUITE)
        texte = lire(rapport) if rapport.exists() else ''
        rouges = {}
        for nom, fichier, message in CAS_NODE.findall(texte):
            chemin = os.path.relpath(html.unescape(fichier), (self.copie / 'frontend').resolve()).replace(os.sep, '/')
            rouges[f'frontend/{chemin} › {html.unescape(nom)}'] = premiere_ligne(html.unescape(message))
        joues = texte.count('<testcase ')
        if (code and not rouges) or not joues:
            raise NonJuge(f'node:test interrompu (code {code}, {rapport.stem}.log)')
        return rouges, joues

    # Serveur -----------------------------------------------------------------
    def python_django(self):
        """Un Python qui a exactement les versions demandées par la branche."""
        demandes = dict(re.findall(r'^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?==([^\s;]+)',
                                   lire(self.copie / 'backend/django_core/requirements.txt'), re.M))
        voulus = {n: demandes[n] for n in ('Django', 'djangorestframework', 'drf-spectacular') if n in demandes}
        bout = 'Scripts/python.exe' if os.name == 'nt' else 'bin/python'
        candidats = [os.environ.get('CONTROLE_PYTHON_DJANGO'), sys.executable,
                     self.principal / 'backend/django_core/.venv_test' / bout,
                     *sorted(self.principal.parent.glob(f'{self.principal.name}-venv*/{bout}'))]
        code = f'import importlib.metadata as m, sys; sys.exit(any(m.version(n) != v for n, v in {voulus!r}.items()))'
        for candidat in candidats:
            if candidat and shutil.which(str(candidat)) and not subprocess.run(
                    [str(candidat), '-c', code], capture_output=True, check=False).returncode:
                return str(candidat)
        raise NonJuge('serveur : aucun Python avec ' + ', '.join(f'{n} {v}' for n, v in voulus.items())
                      + ' (voir CONTROLE_PYTHON_DJANGO)')

    def preparer_django(self):
        """(python, environnement) : réglages SQLite et doublures, hors du dépôt."""
        python = self.python_django()
        reglages = self.outils / 'reglages'
        reglages.mkdir(parents=True, exist_ok=True)
        (reglages / 'controle_sqlite_settings.py').write_text(REGLAGES_SQLITE, encoding='utf-8')
        if os.name == 'nt':
            (reglages / 'sitecustomize.py').write_text(CHEMINS_URL, encoding='utf-8')
        if subprocess.run([python, '-c', 'import weasyprint'], capture_output=True, check=False).returncode:
            (reglages / 'weasyprint').mkdir(exist_ok=True)
            (reglages / 'weasyprint' / '__init__.py').write_text(DOUBLURE_WEASYPRINT, encoding='utf-8')
        return python, {'PYTHONPATH': str(reglages), 'DJANGO_SETTINGS_MODULE': 'erp_agentique.settings.dev',
                        'DJANGO_SECRET_KEY': 'controle-local-sans-valeur', 'DJANGO_DEBUG': 'True',
                        'DB_HOST': 'localhost', 'DB_PORT': '1'}  # port 1 : aucune vraie base joignable

    def serveur_statique(self):
        """Migrations manquantes, schéma OpenAPI, empreinte du rendu : (rouges, non jugés)."""
        python, env = self.preparer_django()
        django, rouges, non_juges = self.copie / 'backend/django_core', {}, []
        rendu = 'apps/calepinage/tests/garde_rendu.py'
        for nom, commande, dossier in (
                ('migrations manquantes', ['manage.py', 'makemigrations', '--check', '--dry-run'], django),
                ('schéma OpenAPI', ['scripts/check_openapi_schema.py', '--strict'], self.copie),
                ('empreinte du rendu', [rendu], django)):
            if commande[0] == rendu and not (django / rendu).exists():
                continue
            journal = self.sorties / f"serveur-{nom.split()[0]}.log"
            try:
                code = lancer([python, *commande], dossier, journal, DELAI_SUITE, ajouts=env)
            except NonJuge as erreur:
                non_juges.append(f'{nom} : {erreur}')
                continue
            if commande[0] == rendu and not code and git(self.copie, 'diff', '--name-only', '--', 'backend'):
                rouges[nom] = 'VERSION_RENDU ou empreinte à refiger'
                git(self.copie, 'checkout', '--quiet', '--', 'backend')  # il écrit : la copie est rendue propre
            elif code:
                rouges[nom] = premiere_erreur(lire(journal))
        return rouges, non_juges

    def modules_django(self, changes):
        """(tests changés ou qui nomment un fichier changé, noms trop partagés laissés à la CI)."""
        prefixe, django = 'backend/django_core/', self.copie / 'backend/django_core'
        serveur = [c[len(prefixe):] for c in changes if c.startswith(prefixe) and '/migrations/' not in c]
        noms = {Path(c).stem for c in serveur} - {'__init__'}
        citations, trouves = {nom: set() for nom in noms}, set()
        for racine in ('apps', 'authentication', 'core'):
            for chemin in (django / racine).rglob('test*.py'):
                relatif = chemin.relative_to(django).as_posix()
                module = relatif[:-3].replace('/', '.')
                if relatif in serveur:
                    trouves.add(module)
                for nom in noms.intersection(re.findall(r'\w+', lire(chemin))):
                    citations[nom].add(module)
        partages = sorted(nom for nom, modules in citations.items() if len(modules) > MAX_CITATIONS)
        return sorted(trouves.union(*(m for n, m in citations.items() if n not in partages))), partages

    def django(self, modules):
        """Joue les modules en plusieurs processus, chacun avec sa base en mémoire."""
        if not modules:
            return {}
        python, env = self.preparer_django()
        parts = min(self.jobs, 1 + len(modules) // 10)

        def une(rang):
            journal = self.sorties / f'django-{rang}.log'
            code = lancer([python, '-W', 'ignore', 'manage.py', 'test', '--noinput',
                           '--settings=controle_sqlite_settings', *modules[rang::parts]],
                          self.copie / 'backend/django_core', journal, DELAI_SUITE, ajouts=env)
            texte = lire(journal)
            trouves = rouges_django(texte)
            if (code and not trouves) or not re.search(r'^Ran \d+ test', texte, re.M):
                raise NonJuge(f'tests Django interrompus (code {code}, {journal.name})')
            return trouves

        with ThreadPoolExecutor(max_workers=parts) as groupe:
            return {nom: message for part in groupe.map(une, range(parts)) for nom, message in part.items()}


def premiere_ligne(texte):
    return next((ligne.strip()[:160] for ligne in texte.splitlines() if ligne.strip()), 'sans message')


def premiere_erreur(texte):
    """La ligne qui dit l'erreur : la dernière exception, sinon la première ligne d'échec, sinon la fin."""
    lignes = [ligne.strip() for ligne in texte.splitlines()[1:] if ligne.strip()]
    exceptions = [ligne for ligne in lignes if re.match(r'[\w.]*(Error|Exception)\b', ligne)]
    echecs = [ligne for ligne in lignes if re.search(r'ECHEC|ÉCHEC|FAIL|interdit|manque|:\d+:\d+:', ligne)]
    return ((exceptions[-1:] or echecs[:1] or lignes[-1:] or ['sans message'])[0])[:160]


def rouges_django(texte):
    """{nom complet du test: message} depuis la sortie de unittest."""
    rouges = {}
    for bloc in re.split(r'^={60,}$', texte, flags=re.M)[1:]:
        titre = re.match(r'\s*(?:ERROR|FAIL): (\S+) \(([^)]+)\)', bloc)
        if titre:
            nom = titre.group(2) if titre.group(1) in titre.group(2) else f'{titre.group(2)}.{titre.group(1)}'
            corps = re.split(r'^-{60,}$', bloc, flags=re.M)
            rouges[nom] = premiere_erreur('\n' + (corps[1] if len(corps) > 1 else ''))
    return rouges


# ── Assemblage du verdict ────────────────────────────────────────────────────

def jouer_ecran(controle, ecran, propres, citant, entier, rejeu, rouges, tenter):
    """eslint, node:test et vitest d'une application d'écran ; remplit `rouges` et rend ce qui a été joué."""
    lier(controle.copie, ecran, dependances(controle.copie, ecran, controle.principal, controle.outils,
                                            controle.sorties / f'npm-{marque(ecran)}.log'))
    purs, noeud = 0, {f for f in {*citant, *propres} if ecran == 'frontend' and f.endswith('.test.mjs')}
    if ecran == 'frontend':
        scripts = [f for f in propres if f.endswith(('.js', '.jsx', '.mjs', '.cjs'))]
        rouges['eslint'] = tenter(lambda: controle.eslint(scripts)) or {}
        tous = [f for f in NODE_TESTS if '*' in f or (controle.copie / ecran / f).exists()]
        logique = sorted(noeud) if rejeu else tous
        rouges['node'], purs = (tenter(lambda: controle.node_test(logique)) if logique else None) or ({}, 0)
    propres = [f for f in propres if f not in noeud]
    faits, joues = rouges.setdefault(ecran, {}), set()
    # Les tests directs d'abord : si le temps manque pour tous les tests liés, leurs rouges sont déjà vus.
    directs = [] if entier else sorted(set(citant) - noeud)
    passages = [(['run', *directs[rang:rang + MAX_FICHIERS]], f'cites-{rang}')
                for rang in range(0, len(directs), MAX_FICHIERS)]
    if entier:
        passages = [(['run'], 'entier')]
    elif propres:
        passages.append((['related', '--run', *propres], 'lies'))
    for arguments, passage in passages:
        plus, encore = tenter(lambda a=arguments, p=passage: controle.vitest(ecran, a, p)) or ({}, set())
        faits.update(plus)
        joues |= encore
    return f'{len(joues)} fichiers de test {ecran}' + (f' et {purs} tests node:test' if purs else '')


def jouer(controle, changes, options, seulement=None):
    """Tout ce qui concerne la branche, ou `seulement` les familles déjà rouges (rejeu sur la base).

    Rend (rouges, non jugés, tests d'écran et Django à rejouer, ligne « ce qui a été joué »).
    """
    rouges, non_juges, joue = {}, [], []

    def tenter(action):
        try:
            return action()
        except NonJuge as erreur:
            non_juges.append(str(erreur))
        except (OSError, ValueError, KeyError) as erreur:
            non_juges.append(f'{type(erreur).__name__} : {str(erreur)[:140]}')
        return None

    toutes = controle.gardes()
    if seulement is None:
        gardes = {n: g for n, g in toutes.items() if controle.garde_utile(g[0], changes)}
    else:
        gardes = {n: g for n, g in toutes.items() if n in seulement['gardes']}
    fin = Echeance.fin
    if fin is not None and seulement is None:
        Echeance.fin = time.monotonic() + (fin - time.monotonic()) / 4
    trouves, rates = controle.jouer_gardes(gardes)
    Echeance.fin = fin
    rouges['gardes'] = trouves
    non_juges += rates
    joue.append(f'{len(gardes)} gardes')

    # Avant les suites d'écran, bien plus longues : la limite de temps les couperait toujours.
    serveur = any(c.startswith('backend/django_core/') for c in changes) and not options.sans_django
    if serveur and (seulement is None or seulement['serveur']):
        resultat = tenter(controle.serveur_statique)
        if resultat:
            rouges['serveur'], rates = resultat
            non_juges += rates

    for ecran in ECRANS:
        propres = [c[len(ecran) + 1:] for c in changes if c.startswith(ecran + '/') and c.endswith(SOURCES_ECRAN)
                   and (controle.copie / c).exists()]
        if seulement is None:
            entier = options.complet or any(CONFIG_ECRAN.search(c) for c in propres) or len(propres) > MAX_FICHIERS
            citant = controle.tests_citant(ecran, changes)
        else:
            entier, propres = False, []
            citant = [f for f in seulement[ecran] if (controle.copie / ecran / f).exists()]
        touche = seulement is None and any(c.startswith(ecran + '/') for c in changes)  # même une seule suppression
        if not (propres or citant or entier or touche):
            continue

        tenter(lambda ecran=ecran, propres=propres, citant=citant, entier=entier: joue.append(
            jouer_ecran(controle, ecran, propres, citant, entier, seulement is not None, rouges, tenter)))

    if serveur and not options.avec_django:
        joue.append('tests Django laissés à la CI')
    elif serveur:
        partages = []
        if seulement is None:
            modules, partages = controle.modules_django(changes)
        else:
            modules = [m for m in seulement['django']
                       if (controle.copie / 'backend/django_core' / (m.replace('.', '/') + '.py')).exists()]
        rouges['django'] = tenter(lambda: controle.django(modules)) or {}
        joue.append(f'{len(modules)} modules Django'
                    + (f' (trop partagés, laissés à la CI : {abreger(partages, 6)})' if partages else ''))
    return rouges, non_juges, ', '.join(joue)


def a_rejouer(rouges):
    """Le minimum à rejouer sur la base pour savoir qui était déjà rouge."""
    ecrans = {'frontend': [*rouges.get('frontend', {}), *rouges.get('node', {})],
              'apps/web': rouges.get('apps/web', {})}
    fichiers = {ecran: sorted({n[len(ecran) + 1:].split(' › ')[0] for n in noms}) for ecran, noms in ecrans.items()}
    modules = set()
    for nom in rouges.get('django', {}):
        # Le module s'arrête à la première partie en majuscule (la classe de test).
        module = re.match(r'(?:[a-z_]\w*\.)*[a-z_]\w*', nom.removeprefix('unittest.loader._FailedTest.'))
        modules.add(module.group() if module else nom)
    return {'gardes': set(rouges.get('gardes', {})), 'serveur': bool(rouges.get('serveur')),
            'django': sorted(modules), **fichiers}


def rouges_de_la_base(controle, seulement, options, changes, cache):
    """Verdicts de la base, lus au cache par commit ; ne joue que ce qui n'y est pas encore."""
    cles = ([f'garde {g}' for g in sorted(seulement['gardes'])] + [f'{e}/{f}' for e in ECRANS for f in seulement[e]]
            + [f'django {m}' for m in seulement['django']] + (['serveur'] if seulement['serveur'] else []))
    connu = json.loads(lire(cache)) if cache.exists() else {'joue': [], 'rouges': []}
    manque = {c for c in cles if c not in connu['joue']}
    if manque:
        reste = {'gardes': {g for g in seulement['gardes'] if f'garde {g}' in manque},
                 'django': [m for m in seulement['django'] if f'django {m}' in manque],
                 'serveur': 'serveur' in manque,
                 **{e: [f for f in seulement[e] if f'{e}/{f}' in manque] for e in ECRANS}}
        rouges, non_juges, _ = jouer(controle, changes, options, reste)
        noms = [n for famille in rouges.values() for n in famille]
        connu['rouges'] = sorted({*connu['rouges'], *noms})
        if non_juges:  # une panne ne s'écrit pas au cache : elle serait prise pour un vert
            return set(connu['rouges']), [f'rejeu sur la base : {n}' for n in non_juges]
        connu['joue'] = sorted({*connu['joue'], *manque})
        cache.write_text(json.dumps(connu, ensure_ascii=False, indent=1), encoding='utf-8')
    return set(connu['rouges']), []


def ecarter_instables(controle, changes, options, neufs):
    """Rejoue seuls, sur la branche, les rouges nouveaux. Rend (confirmés, instables par famille, non jugés)."""
    seulement = a_rejouer({f: n for f, n in neufs.items() if f not in ('gardes', 'serveur')})
    if not any(seulement.values()):
        return neufs, {}, []
    encore, rates, _ = jouer(controle, changes, options, seulement)
    if rates:  # rejeu en panne : le premier rouge reste rouge
        return neufs, {}, [f'rejeu sur la branche : {n}' for n in rates]
    confirmes = {f: noms if f in ('gardes', 'serveur', 'eslint') else
                 {n: m for n, m in noms.items() if n in encore.get(f, {})} for f, noms in neufs.items()}
    return confirmes, {f: [n for n in noms if n not in confirmes[f]] for f, noms in neufs.items()}, []


def controler(copie, tete, options, sorties, principal, outils):
    """Joue la branche, compare ses rouges à la base commune. Rend (état, lignes, tous les rouges)."""
    ancetre = git(copie, 'merge-base', options.base, tete)
    changes = git(copie, '-c', 'core.quotePath=false', 'diff', '--name-only', ancetre, tete).splitlines()
    if not changes:
        raise NonJuge(f'aucun changement par rapport à {options.base} (déjà fusionnée ?) : donner --base')
    controle = Controle(copie, sorties, principal, outils, options.jobs, options.base)
    minutes = options.minutes if options.minutes is not None else 0 if options.avec_django else MINUTES
    fin = time.monotonic() + minutes * 60
    Echeance.fin = fin - minutes * 12 if minutes else None  # un cinquième gardé pour la comparaison
    rouges, non_juges, joue = jouer(controle, changes, options)
    Echeance.fin = fin if minutes else None
    seulement, deja, compares = a_rejouer(rouges), set(), True
    if any(seulement.values()):
        placer(copie, ancetre)
        base = Controle(copie, sorties / 'base', principal, outils, options.jobs, options.base)
        (outils / 'bases').mkdir(parents=True, exist_ok=True)
        cache = outils / 'bases' / f'{ancetre}-{VERSION}.json'
        deja, rates = rouges_de_la_base(base, seulement, options, changes, cache)
        non_juges += rates
        compares = not rates
    neufs = {f: {n: m for n, m in noms.items() if n not in deja} for f, noms in rouges.items()}
    placer(copie, tete)
    neufs, instables, rates = ecarter_instables(
        Controle(copie, sorties / 'rejeu', principal, outils, 1, options.base), changes, options, neufs)
    non_juges += rates
    ordre = instables.pop('django', [])
    instables = [n for noms in instables.values() for n in noms]
    anciens = [n for noms in rouges.values() for n in noms if n in deja]
    gardes = [f'{n} — {m}' for f in ('gardes', 'serveur') for n, m in neufs.get(f, {}).items()]
    tests = [f'{n} — {m}' for f, noms in neufs.items() if f not in ('gardes', 'serveur') for n, m in noms.items()]
    lignes = [f'Joué : {len(changes)} fichiers changés, {joue}.']
    reserve = '' if compares else ', PAS TOUS COMPARÉS à la base'
    for titre, noms, limite in ((f'Gardes rouges ({len(gardes)}){reserve}', gardes, 4),
                                (f'Tests rouges NOUVEAUX ({len(tests)}){reserve}', tests, 5),
                                (f'Rouges aussi sur la base, non départagés ici ({len(anciens)})', anciens, 2),
                                (f"DÉPENDENT DE L'ORDRE ou des numéros de fiche, à corriger ({len(ordre)})", ordre, 3),
                                (f'INSTABLES, rouges puis verts rejoués seuls ({len(instables)})', instables, 3),
                                (f'NON JUGÉ ({len(non_juges)})', non_juges, 3)):
        if noms:
            lignes.append(f'{titre} : {abreger(noms, limite)}')
    detail = [f'NOUVEAU  {n}' for n in gardes + tests] + [f'base     {n}' for n in anciens] + [
        f'ordre    {n}' for n in ordre] + [f'instable {n}' for n in instables] + [f'non jugé {n}' for n in non_juges]
    return ROUGE if compares and (gardes or tests or ordre) else NON_JUGE if non_juges else VERT, lignes, detail


def tete_de(branche, sans_fetch):
    """(commit à contrôler, remarque) : la branche de GitHub, sinon celle qui n'existe que sur ce poste."""
    if sans_fetch:
        return git(RACINE, 'rev-parse', '--verify', f'{branche}^{{commit}}'), None
    nom = branche.removeprefix('origin/')
    # Une panne de réseau lève ici : elle ne doit pas faire juger une vieille copie locale à la place.
    if git(RACINE, 'ls-remote', 'origin', f'refs/heads/{nom}'):
        reference = f'refs/remotes/origin/{nom}'
        git(RACINE, 'fetch', '--quiet', '--no-tags', 'origin', f'+refs/heads/{nom}:{reference}')
        return git(RACINE, 'rev-parse', '--verify', f'{reference}^{{commit}}'), None
    try:
        sha = git(RACINE, 'rev-parse', '--verify', f'refs/heads/{branche}^{{commit}}')
    except NonJuge:
        raise NonJuge(f'branche « {branche} » introuvable, sur GitHub comme sur ce poste') from None
    return sha, "Branche présente seulement sur ce poste : la pousser pour que la CI la juge."


def traiter(branche, options, outils, resultats, principal):
    """Contrôle une branche de bout en bout ; écrit et rend (état, résumé)."""
    debut, sha, copie = time.monotonic(), 'inconnu', outils / 'copie'
    sorties = resultats / f'{marque(branche)}-journal-{time.strftime("%Y%m%d-%H%M%S")}'
    sorties.mkdir(parents=True)
    detail = []
    try:
        sha, remarque = tete_de(branche, options.sans_fetch)
        placer(copie, sha)
        etat, lignes, detail = controler(copie, sha, options, sorties, principal, outils)
        lignes = [remarque, *lignes] if remarque else lignes
    except Exception as erreur:  # noqa: BLE001 — toute panne du contrôle est dite, jamais un vert
        etat, lignes = NON_JUGE, [f'Contrôle impossible : {type(erreur).__name__} : {str(erreur)[:300]}']
    finally:
        Echeance.fin = None
        with contextlib.suppress(OSError):
            retirer_liens(copie)
    minutes = round((time.monotonic() - debut) / 60)
    texte = '\n'.join([f'{etat.upper()} — {branche} @ {sha[:9]} — {minutes} min', *lignes,
                       'Hors contrôle : e2e, build, PostgreSQL et PDF réels (CI).', f'Journal : {sorties}'])
    (sorties / 'rouges.txt').write_text('\n'.join(detail) + '\n', encoding='utf-8')
    (resultats / f'{marque(branche)}-{sha[:9]}.md').write_text(texte + '\n', encoding='utf-8')
    return etat, texte


def options_communes(analyseur):
    analyseur.add_argument('--base', default='origin/main')
    analyseur.add_argument('--jobs', type=int, default=2, help='gardes simultanées')
    analyseur.add_argument('--complet', action='store_true', help='toutes les suites vitest')
    analyseur.add_argument('--sans-fetch', action='store_true', help='référence ou commit déjà présent ici')
    serveur = analyseur.add_mutually_exclusive_group()
    serveur.add_argument('--avec-django', action='store_true', help='tests Django aussi : des heures')
    serveur.add_argument('--sans-django', action='store_true', help='rien du serveur')
    analyseur.add_argument('--minutes', type=int, help=f'arrêt par branche (défaut {MINUTES}, 0 : sans limite)')
    analyseur.add_argument('--resultats', type=Path, default=Path(tempfile.gettempdir()) / 'taqinor-controle')


def sortie_utf8():
    for flux in (sys.stdout, sys.stderr):
        flux.reconfigure(encoding='utf-8')


def emplacements():
    """(copie principale du dépôt, dossier de la file et de la copie de contrôle)."""
    principal = Path(git(RACINE, 'rev-parse', '--path-format=absolute', '--git-common-dir')).parent
    return principal, principal.parent / 'taqinor-controle'


def main(argv=None):
    analyseur = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    analyseur.add_argument('branches', nargs='*')
    analyseur.add_argument('--file', nargs='+', default=[], metavar='BRANCHE', help='branches à mettre en file')
    analyseur.add_argument('--etat', action='store_true', help='lire la file et sortir')
    options_communes(analyseur)
    options = analyseur.parse_args(argv)
    sortie_utf8()
    principal, outils = emplacements()
    if options.etat:
        attente = places(outils / 'file')
        print('\n'.join(f"{'EN COURS' if rang == 0 else f'attente {rang}'} : {branche}"
                        for rang, (_, branche) in enumerate(attente)) or 'File vide.')
        return 0
    if not options.branches + options.file:
        analyseur.error('donner au moins une branche, ou --etat')

    options.resultats.mkdir(parents=True, exist_ok=True)
    file = [(branche, Place(outils / 'file', branche)) for branche in options.branches + options.file]
    codes = []
    for branche, place in file:
        place.attendre()
        try:
            etat, texte = traiter(branche, options, outils, options.resultats.resolve(), principal)
        finally:
            place.rendre()
        codes.append(CODES[etat])
        print(texte + '\n', flush=True)
    return 1 if 1 in codes else max(codes)


if __name__ == '__main__':
    raise SystemExit(main())
