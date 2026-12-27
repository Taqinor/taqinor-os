#!/usr/bin/env python3
"""AMET93 — lanceur de sondes d'audit : `python scripts/sonde.py AMET/C-AMET-001` | `--toutes AMET`.

Une sonde vit dans `docs/audits/sondes/<G>/C-<G>-<NNN>.py` (METHODE §B.5) et porte :
    SONDE = {"constat": "C-AMET-001", "sha": "<sha de la session>", "attendu": "<observation attendue>"}
    def sonde(ctx): ...   # renvoie un dict (cle `repro` booleenne optionnelle) ou une chaine
Cle optionnelle `modeles` : liste de `app.Modele` dont on compte les lignes (defaut : tous les modeles).
Une chaine renvoyee commencant par « STATIQUE » = verdict STATIQUE (rien de rejoue). Sinon le verdict est
REPRO si la sonde s'execute sans erreur et que `repro` n'est pas faux, ECART sinon : sans cle `repro`, le
verdict certifie l'execution, la comparaison attendu / observe reste a lire.

Le lanceur envoie un programme AUTONOME (source de la sonde en ligne, jamais par chemin) a
`docker exec -i <conteneur> python -u manage.py shell` : transaction annulee (`set_rollback(True)`), mail
en memoire, Celery coupe, HTTP sortant bloque, `signal.alarm`, comptes avant / apres. Sortie 0 seulement
si verdict REPRO ou STATIQUE ET base inchangee. Jamais contre la prod.
`--local` (tirages longs) : meme programme sans docker, sur SQLite en memoire et le code de `--racine` ou
de `--branche`. `__file__` y vaut le chemin de la sonde SOUS la racine jouee ; les sondes du groupe qui y
manquent sont posees le temps du tirage.
ADCG20 : avant toute sonde, l'empreinte des *.py de `/app` du conteneur est comparee a celle de
`backend/django_core` local ; un autre code monte = sortie 3, rien de joue (`--sans-fraicheur` pour passer outre).
"""
from __future__ import annotations

import argparse
import ast
import atexit
import contextlib
import glob
import io
import json
import os
import shutil
import subprocess
import sys
import tarfile

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENEUR = 'erp-agentique-django_core-1'
MARQUE = '@@RESULT '
# AMET109 : ce que les sondes lisent sous la racine du depot, monte dans le conteneur (jamais backend/django_core : /app).
RACINE_CONTENEUR = '/tmp/racine_sonde'
MONTES = ('docs/audits/sondes', 'frontend/src', 'scripts', 'backend/fastapi_ia', '.github', 'STAGES.py',
          'docker-compose.yml')
# --local --branche : ce qu'on extrait de la branche (le code serveur et ce que les sondes lisent du front).
EXTRAITS = ('backend/django_core', 'STAGES.py', 'scripts', 'frontend/src', 'apps/web/src')

RUNNER = r'''
import io, json, signal, socket, sys, traceback, contextlib
from django.conf import settings
from django.db import transaction
from django.apps import apps
settings.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
settings.ALLOWED_HOSTS = list(getattr(settings, 'ALLOWED_HOSTS', [])) + ['testserver', 'localhost']
settings.CELERY_TASK_ALWAYS_EAGER = False
_CEL = []
def _noop(self, *a, **k):
    _CEL.append(getattr(self, 'name', '?'))
    return type('R', (), {'id': 'noop'})()
import celery.app.task as _ct
_ct.Task.apply_async = _noop
_ct.Task.delay = lambda self, *a, **k: _noop(self)
def _http(*a, **k):
    raise RuntimeError('HTTP sortant bloque par scripts/sonde.py')
socket.create_connection = _http
_SRC = __SRC__
_ENTETE = __ENTETE__
_FILE = __FILE__
def _timeout(*a):
    raise TimeoutError('delai de la sonde depasse')
def _comptes():
    cibles = _ENTETE.get('modeles')
    out = {}
    for m in apps.get_models():
        if cibles and m._meta.label not in cibles and m.__name__ not in cibles:
            continue
        if not m._meta.managed or m._meta.proxy:
            continue
        try:
            out[m._meta.label] = m._default_manager.count()
        except Exception:
            pass
    return out
def _rejouer():
    ns = {'__name__': '__sonde__', '__file__': _FILE}  # AMET109 : chemin de la sonde sous la racine montee
    exec(compile(_SRC, 'sonde', 'exec'), ns)
    ctx = {'celery': _CEL, 'racine': '.', 'args': None}
    tampon = io.StringIO()
    erreur = None
    ret = None
    if hasattr(signal, 'alarm'):
        signal.signal(signal.SIGALRM, _timeout)
        signal.alarm(__TIMEOUT__)
    try:
        with transaction.atomic():
            try:
                with contextlib.redirect_stdout(tampon):
                    ret = ns['sonde'](ctx)
            finally:
                transaction.set_rollback(True)
    except BaseException:
        erreur = traceback.format_exc()[-600:]
    finally:
        if hasattr(signal, 'alarm'):
            signal.alarm(0)
    return tampon.getvalue(), ret, erreur
_avant = _comptes()
_sortie, _ret, _err = _rejouer()
_apres = _comptes()
_texte = _sortie + ('' if _ret is None else (
    _ret if isinstance(_ret, str) else json.dumps(_ret, default=str, ensure_ascii=False)))
if _err:
    _texte += '\nERREUR : ' + _err
if _err or (isinstance(_ret, dict) and _ret.get('repro') is False):
    _verdict = 'ECART'
elif isinstance(_ret, str) and _ret.startswith('STATIQUE'):
    _verdict = 'STATIQUE'
else:
    _verdict = 'REPRO'
from django.core import mail
_res = {'observe': _texte.strip()[:6000], 'verdict': _verdict, 'base_inchangee': _avant == _apres,
        'comptes_avant': sum(_avant.values()), 'comptes_apres': sum(_apres.values()),
        'mails': len(getattr(mail, 'outbox', [])), 'celery_bloques': len(_CEL)}
print('__MARQUE__' + json.dumps(_res, ensure_ascii=True))
sys.exit(0 if _res['base_inchangee'] and _verdict in ('REPRO', 'STATIQUE') else 1)
'''


# ADCG20 — empreinte des *.py (chemin relatif -> sha256), calculée dans le conteneur ET localement.
MARQUE_EMPREINTE = '@@EMPREINTE '
EMPREINTE = r'''
import hashlib, json, os
def _empreinte(racine):
    out = {}
    for d, dossiers, fichiers in os.walk(racine):
        dossiers[:] = [x for x in dossiers if x != '__pycache__']
        for f in (x for x in fichiers if x.endswith('.py')):
            with open(os.path.join(d, f), 'rb') as fh:
                out[os.path.relpath(os.path.join(d, f), racine).replace(os.sep, '/')] = hashlib.sha256(
                    fh.read()).hexdigest()
    return out
'''


def fraicheur(conteneur, racine, executer, timeout):
    """None si `/app` du conteneur porte les mêmes *.py que `backend/django_core` local ; sinon les écarts."""
    ns = {}
    exec(EMPREINTE, ns)
    local = ns['_empreinte'](os.path.join(racine, 'backend', 'django_core'))
    prog = EMPREINTE + "print(%r + json.dumps(_empreinte('/app')))\n" % MARQUE_EMPREINTE
    rc, sortie, erreur = executer(['docker', 'exec', '-i', conteneur, 'python', '-'], prog, timeout)
    ligne = next((x for x in sortie.splitlines() if x.startswith(MARQUE_EMPREINTE)), None)
    if ligne is None:
        return 'empreinte illisible (code %s) %s' % (rc, (erreur or sortie).strip()[-200:])
    distant = json.loads(ligne[len(MARQUE_EMPREINTE):])
    ecarts = sorted(k for k in set(local) | set(distant) if local.get(k) != distant.get(k))
    return (', '.join(ecarts[:5]) + (' …' if len(ecarts) > 5 else '')) if ecarts else None


class ErreurSonde(Exception):
    pass


def charger(chemin):
    """Valide l'en-tete et le point d'entree SANS rien executer ; renvoie (source, SONDE)."""
    if not os.path.isfile(chemin):
        raise ErreurSonde('sonde introuvable : %s' % chemin)
    with open(chemin, encoding='utf-8') as f:
        source = f.read()
    try:
        arbre = ast.parse(source)
    except SyntaxError as e:
        raise ErreurSonde('sonde illisible (%s) : %s' % (e, chemin))
    entete = None
    for n in arbre.body:
        if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'SONDE' for t in n.targets):
            try:
                entete = ast.literal_eval(n.value)
            except ValueError:
                entete = None
    if not isinstance(entete, dict) or not all(isinstance(entete.get(k), str) and entete[k].strip()
                                               for k in ('constat', 'sha', 'attendu')):
        raise ErreurSonde('en-tete SONDE = {constat, sha, attendu} absent ou incomplet : %s' % chemin)
    if not any(isinstance(n, ast.FunctionDef) and n.name == 'sonde' and len(n.args.args) == 1
               for n in arbre.body):
        raise ErreurSonde('point d\'entree `def sonde(ctx)` absent : %s' % chemin)
    return source, entete


def programme(source, entete, timeout, rel='docs/audits/sondes/_/sonde.py', racine=RACINE_CONTENEUR):
    return (RUNNER.replace('__SRC__', ascii(source)).replace('__ENTETE__', repr(entete))
            .replace('__FILE__', repr(racine + '/' + rel))
            .replace('__TIMEOUT__', str(int(timeout))).replace('__MARQUE__', MARQUE))


def executer_docker(cmd, prog, timeout):
    r = subprocess.run(cmd, input=prog.encode('utf-8'), capture_output=True, timeout=timeout + 60)
    return r.returncode, r.stdout.decode('utf-8', 'replace'), r.stderr.decode('utf-8', 'replace')


def archive_montes(racine):
    """Octets tar des fichiers SUIVIS de MONTES, contenu de l'arbre de travail de `racine` (pur : ni docker, ni écriture)."""
    noms = subprocess.run(['git', '-C', racine, 'ls-files', '-z', '--', *MONTES], capture_output=True,
                          check=True).stdout.decode('utf-8').split('\0')
    tampon = io.BytesIO()
    with tarfile.open(fileobj=tampon, mode='w') as tar:
        for nom in filter(None, noms):
            if os.path.isfile(os.path.join(racine, nom)) and not os.path.islink(os.path.join(racine, nom)):
                tar.add(os.path.join(racine, nom), arcname=nom, recursive=False)
    return tampon.getvalue()


def monter_docker(racine, conteneur, timeout):
    """Pose l'archive sous RACINE_CONTENEUR (backend/django_core -> /app) ; lève ErreurSonde si docker échoue."""
    r = RACINE_CONTENEUR
    cmd = ['docker', 'exec', '-i', conteneur, 'sh', '-c', 'rm -rf %s && mkdir -p %s/backend && tar -xf - -C %s '
           '&& ln -sfn /app %s/backend/django_core' % (r, r, r, r)]
    res = subprocess.run(cmd, input=archive_montes(racine), capture_output=True, timeout=timeout + 60)
    if res.returncode:
        raise ErreurSonde('montage de l\'arbre du dépôt refusé (code %s) : %s' % (
            res.returncode, res.stderr.decode('utf-8', 'replace').strip()[-300:]))


def jouer(chemin, conteneur, timeout, executer, dry_run=False, note='', racine=RACINE_CONTENEUR):
    """Rejoue UNE sonde ; renvoie (code, verdict). Imprime attendu / observe / verdict / base."""
    source, entete = charger(chemin)
    rel = 'docs/audits/sondes/%s/%s' % (os.path.basename(os.path.dirname(os.path.abspath(chemin))),
                                        os.path.basename(chemin))
    prog = programme(source, entete, timeout, rel, racine)
    if dry_run:
        print(prog)
        return 0, 'DRY'
    cmd = ['docker', 'exec', '-i', conteneur, 'python', '-u', 'manage.py', 'shell']
    rc, sortie, erreur = executer(cmd, prog, timeout)
    ligne = next((x for x in sortie.splitlines() if x.startswith(MARQUE)), None)
    print('== %s (sha %s)' % (entete['constat'], entete['sha']))
    print('attendu : %s' % entete['attendu'])
    if ligne is None:
        print('observé : AUCUN RÉSULTAT (code %s) %s' % (rc, (erreur or sortie).strip()[-400:]))
        print('verdict : ÉCART\nbase inchangée : inconnue')
        return 1, 'ÉCART'
    res = json.loads(ligne[len(MARQUE):])
    verdict = {'ECART': 'ÉCART'}.get(res.get('verdict'), res.get('verdict'))
    inchangee = res.get('base_inchangee') is True
    print('observé : %s' % res.get('observe', ''))
    print('verdict : %s%s' % (verdict, note))
    print('base inchangée : %s (avant %s, après %s) ; mails %s ; tâches Celery bloquées %s' % (
        'oui' if inchangee else 'non', res.get('comptes_avant'), res.get('comptes_apres'),
        res.get('mails'), res.get('celery_bloques')))
    return (0 if inchangee and verdict in ('REPRO', 'STATIQUE') else 1), verdict


# Mode --local : base SQLite jetable en mémoire, aucun conteneur ; mêmes réglages que controle_branche.py.
PRELUDE_LOCAL = r'''
import sys
sys.path.insert(0, '.')
sys.stdout.reconfigure(encoding='utf-8')
import django
django.setup()
from django.test.utils import setup_databases, setup_test_environment
setup_test_environment()
setup_databases(verbosity=0, interactive=False)
'''


def executeur_local(racine):
    """Remplaçant de executer_docker : le même programme, dans un Python de ce poste."""
    sys.path.insert(0, RACINE)
    from pathlib import Path

    from scripts import controle_branche as cb
    principal, outils = cb.emplacements()
    try:
        python, env = cb.Controle(racine, Path(outils) / 'sondes', principal, outils).preparer_django()
    except cb.NonJuge as e:
        raise ErreurSonde(str(e))
    env = dict(os.environ, PYTHONIOENCODING='utf-8', PYTHONUTF8='1', **env)
    env['DJANGO_SETTINGS_MODULE'] = 'controle_sqlite_settings'

    def executer(_cmd, prog, timeout):
        r = subprocess.run([python, '-W', 'ignore', '-'], input=(PRELUDE_LOCAL + prog).encode('utf-8'), env=env,
                           cwd=os.path.join(racine, 'backend', 'django_core'), capture_output=True, timeout=timeout)
        return r.returncode, r.stdout.decode('utf-8', 'replace'), r.stderr.decode('utf-8', 'replace')
    return executer


def poser_sondes(chemins, racine):
    """--local : les *.py des groupes joués qui MANQUENT sous `racine` y sont copiés ; renvoie les fichiers créés.

    `__file__` désigne un fichier de la racine jouée : la sonde y lit le code joué (`parents[4]`) et ses voisines
    (`with_name`). Un fichier déjà là n'est jamais écrasé."""
    poses = []
    for dossier in sorted({os.path.dirname(os.path.abspath(c)) for c in chemins}):
        cible = os.path.join(racine, 'docs', 'audits', 'sondes', os.path.basename(dossier))
        for source in sorted(glob.glob(os.path.join(dossier, '*.py'))):
            destination = os.path.join(cible, os.path.basename(source))
            if not os.path.exists(destination):
                os.makedirs(cible, exist_ok=True)
                shutil.copyfile(source, destination)
                poses.append(destination)
    return poses


def retirer_sondes(poses):
    """Enlève ce que `poser_sondes` a créé (et les dossiers restés vides)."""
    for fichier in poses:
        with contextlib.suppress(OSError):
            os.remove(fichier)
    for dossier in {os.path.dirname(f) for f in poses}:
        shutil.rmtree(os.path.join(dossier, '__pycache__'), ignore_errors=True)
        with contextlib.suppress(OSError):
            os.rmdir(dossier)


def extraire(branche):
    """Le code d'une branche (EXTRAITS), posé dans un dossier jetable à part : aucun dossier de travail touché."""
    import tempfile
    sha = subprocess.run(['git', '-C', RACINE, 'rev-parse', '--verify', branche + '^{commit}'],
                         capture_output=True, text=True).stdout.strip()
    if not sha:
        raise ErreurSonde('branche introuvable ici : %s' % branche)
    dossier = tempfile.mkdtemp(prefix='sonde-%s-' % sha[:9])
    presents = subprocess.run(['git', '-C', RACINE, 'ls-tree', '--name-only', sha, '--', *EXTRAITS],
                              capture_output=True, text=True, check=True).stdout.split()
    archive = subprocess.run(['git', '-C', RACINE, 'archive', sha, *presents],
                             capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        tar.extractall(dossier, filter='data')
    print('code : %s @ %s' % (branche, sha[:9]))
    return dossier


def main(argv=None, executer=executer_docker, monter=None):
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('sonde', nargs='?', help='ex. AMET/C-AMET-001')
    p.add_argument('--toutes', metavar='GROUPE', help='rejoue toutes les sondes du groupe, en série')
    p.add_argument('--conteneur', default=CONTENEUR)
    p.add_argument('--timeout', type=int, help='secondes (défaut 120, 3600 avec --local)')
    p.add_argument('--local', action='store_true',
                   help='sans docker : SQLite en mémoire sur ce poste, code de --racine')
    p.add_argument('--dry-run', action='store_true', help='imprime le programme généré, sans docker')
    p.add_argument('--racine', default=RACINE)
    p.add_argument('--branche', help='avec --local : joue la sonde sur le code de cette branche')
    p.add_argument('--sans-fraicheur', action='store_true',
                   help='ne compare pas le code monté dans le conteneur à backend/django_core local')
    a = p.parse_args(argv)
    a.timeout = a.timeout or (3600 if a.local else 120)
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    if a.branche and not a.local:
        p.error('--branche demande --local')
    # En local, la sonde vient de CE dépôt et le code de --racine ou de --branche, qui peut ne pas la porter.
    base = os.path.join(RACINE if a.local else a.racine, 'docs', 'audits', 'sondes')
    if bool(a.sonde) == bool(a.toutes):
        p.error('indiquer une sonde OU --toutes GROUPE')
    chemins = (sorted(glob.glob(os.path.join(base, a.toutes, 'C-*.py'))) if a.toutes
               else [os.path.join(base, a.sonde + '.py')])
    if not chemins:
        print('aucune sonde dans %s' % a.toutes)
        return 1
    jetable = None
    if a.local:
        try:
            if a.branche:
                a.racine = jetable = extraire(a.branche)
            executer = executeur_local(a.racine)
        except ErreurSonde as e:
            print('REFUSÉE : %s' % e)
            return 1
    note = ' (fraîcheur non vérifiée)' if a.sans_fraicheur else ''
    if not (a.dry_run or a.sans_fraicheur or a.local):
        ecarts = fraicheur(a.conteneur, a.racine, executer, a.timeout)
        if ecarts:
            print('REFUSÉE : le conteneur %s sert un autre code que %s (fichiers : %s) — relancer la pile '
                  'sur ce worktree, ou --sans-fraicheur' % (a.conteneur, a.racine, ecarts))
            return 3
    if not a.dry_run and (monter or executer is executer_docker):
        try:
            (monter or monter_docker)(a.racine, a.conteneur, a.timeout)
        except ErreurSonde as e:
            print('REFUSÉE : %s' % e)
            return 1
    if jetable:
        atexit.register(shutil.rmtree, jetable, ignore_errors=True)
    racine_jouee, poses = RACINE_CONTENEUR, []
    if a.local:
        racine_jouee = os.path.abspath(a.racine).replace(os.sep, '/')
        if not a.dry_run:
            poses = poser_sondes(chemins, a.racine)
    bilan = []
    try:
        for chemin in chemins:
            try:
                code, verdict = jouer(chemin, a.conteneur, a.timeout, executer, a.dry_run, note, racine_jouee)
            except ErreurSonde as e:
                print('REFUSÉE : %s' % e)
                code, verdict = 1, 'REFUSÉE'
            bilan.append((os.path.basename(chemin), code, verdict))
    finally:
        retirer_sondes(poses)
    if a.toutes:
        ok = sum(1 for _, c, _ in bilan if c == 0)
        print('\n== bilan %s : %d/%d OK' % (a.toutes, ok, len(bilan)))
        for nom, code, verdict in bilan:
            print('  %-16s %s' % (nom, verdict if code == 0 else verdict + ' (échec)'))
    return 0 if all(c == 0 for _, c, _ in bilan) else 1


if __name__ == '__main__':
    sys.exit(main())
