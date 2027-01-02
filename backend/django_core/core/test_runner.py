"""Runner de tests du PROJET (``settings.TEST_RUNNER``).

Trois rôles : couper toute sortie vers PVGIS (:func:`installer_garde_pvgis`),
rendre la purge de fin de ``TransactionTestCase`` compatible avec les
**coquilles de migrations** du MVP solaire (ci-dessous), et rendre un
sous-test en échec transmissible par un worker ``--parallel``
(:func:`installer_echec_transmissible`).

Le problème, une fois pour tout le dépôt
----------------------------------------
Les 47 apps sorties du périmètre (``core.parked``, recette complète dans
``docs/parked-modules.md``) ont perdu leurs MODÈLES — une migration
``SeparateDatabaseAndState`` retire l'ÉTAT Django — mais gardent leurs TABLES :
la base de test est bâtie par les migrations GELÉES, donc ces tables sont là,
avec leurs clés étrangères vers les tables CONSERVÉES (par exemple
``mrp_ordrefabrication`` → ``installations_ordreassemblage``,
et beaucoup vers ``authentication_company``).

Or ``TransactionTestCase._fixture_teardown()`` appelle ``flush``, qui ne tronque
que les tables des modèles INSTALLÉS. Postgres refuse alors le ``TRUNCATE``
(« cannot truncate a table referenced in a foreign key constraint … use
TRUNCATE … CASCADE »), la purge échoue, les tables restent pleines et le test
SUIVANT de la classe explose en doublon de clé — une cascade d'ERROR sans aucun
rapport avec le code testé (constatée sur les 7 classes
``TransactionTestCase`` du dépôt qui ne déclarent pas ``available_apps``).

Le correctif est CENTRAL et unique : ce runner emballe
``TransactionTestCase._fixture_teardown`` pour que tout ``flush`` émis pendant
la purge passe en ``CASCADE`` (``core.test_utils.cascading_flush``) et que le
``statement_timeout`` de production ne l'annule pas
(``core.test_utils.wide_fixture_teardown_timeout``). Cascader est le
comportement CORRECT : les tables des coquilles sont VIDES en test (plus aucun
modèle ne peut y écrire), et c'est littéralement ce que Django fait déjà quand
une classe déclare ``available_apps`` (``allow_cascade=self.available_apps is
not None``) — d'où le fait que la seule classe verte avant ce correctif était
justement celle qui borne ses apps (``apps/crm/tests_webhook.py``).

Le reste n'est pas modifié : ``DiscoverRunner`` garde tout son comportement
(découverte, ``--parallel``, ``--keepdb``, shards CI).

Portée : la rustine est posée sur la CLASSE Django au moment du
``setup_test_environment()`` du runner, donc elle couvre le processus principal
et les workers ``--parallel`` obtenus par ``fork`` (Linux — l'image de test et
la CI). Sous une méthode de démarrage ``spawn``, Django ré-initialise ses
workers sans repasser par le runner du projet : les classes portant
``WideTeardownTimeoutMixin`` restent alors couvertes pour le timeout, et le
``CASCADE`` suit le chemin standard de Django. Aucun test du dépôt ne tourne sur
ce chemin (l'unique harnais local est le même conteneur Linux).
"""
from __future__ import annotations

import functools
import urllib.error
import urllib.parse
import urllib.request

from django.core.management.sql import emit_post_migrate_signal
from django.test import SimpleTestCase, TransactionTestCase
from django.test.runner import DiscoverRunner
from django.test.testcases import is_pickable

from core.test_utils import cascading_flush, wide_fixture_teardown_timeout

#: Marqueur d'idempotence : la rustine ne doit pas s'empiler si
#: ``setup_test_environment()`` est appelé deux fois (runner imbriqué, outil
#: tiers qui réutilise la classe).
_ATTR_POSEE = '_taqinor_flush_cascade'
_ATTR_TRANSMISSIBLE = '_taqinor_echec_transmissible'
_ATTR_GARDE_PVGIS = '_taqinor_garde_pvgis'
_ATTR_TYPES = '_taqinor_types_apres_flush'

#: Hôte du service PVGIS (ACAL1606) : aucun test ne l'appelle.
HOTE_PVGIS = 're.jrc.ec.europa.eu'


def installer_flush_cascade():
    """Pose (une seule fois) la purge « CASCADE + timeout large » sur
    ``TransactionTestCase``. Idempotent, sans effet hors tests."""
    origine = TransactionTestCase._fixture_teardown
    if getattr(origine, _ATTR_POSEE, False):
        return

    @functools.wraps(origine)
    def _fixture_teardown(self):  # nom imposé par Django
        aliases = self._databases_names(include_mirrors=False)
        with wide_fixture_teardown_timeout(aliases), cascading_flush(aliases):
            origine(self)

    setattr(_fixture_teardown, _ATTR_POSEE, True)
    TransactionTestCase._fixture_teardown = _fixture_teardown


def installer_types_de_contenu_apres_flush():
    """Django n'émet PAS ``post_migrate`` après la purge d'une classe à
    ``available_apps`` : ``django_content_type`` reste vide, et le
    ``TransactionTestCase`` suivant qui lit un type de contenu répond 500
    (``ContentType.DoesNotExist``), selon le seul ordre des classes du shard.
    Les types et permissions sont donc recréés APRÈS ``_post_teardown``, une
    fois toutes les apps rétablies. Idempotent, sans effet hors tests."""
    origine = TransactionTestCase._post_teardown
    if getattr(origine, _ATTR_TYPES, False):
        return

    @functools.wraps(origine)
    def _post_teardown(self):  # nom imposé par Django
        origine(self)
        if self.available_apps is not None:
            for alias in self._databases_names(include_mirrors=False):
                emit_post_migrate_signal(verbosity=0, interactive=False, db=alias)

    setattr(_post_teardown, _ATTR_TYPES, True)
    TransactionTestCase._post_teardown = _post_teardown


def installer_echec_transmissible():
    """Un sous-test (``subTest``) en échec voyage du worker au processus
    principal avec son ``TestCase`` entier. Django n'écarte ses attributs non
    sérialisables (un ``APIClient`` qui a servi, par exemple) que PENDANT le test
    (``_outcome`` posé) ; or le résultat part APRÈS, quand ``_outcome`` est vide.
    L'envoi échoue alors (``MaybeEncodingError``), le shard s'arrête et tous ses
    autres résultats sont perdus (vu le 23/12/2026, shard 3). Le tri est ici le
    même, pendant ET après le test. Idempotent, sans effet hors tests."""
    if getattr(SimpleTestCase.__getstate__, _ATTR_TRANSMISSIBLE, False):
        return

    def __getstate__(self):  # nom imposé par pickle
        # ``_outcome`` et ``_subtest`` contiennent le TestCase lui-même : les
        # essayer bouclerait sans fin (même exclusion que Django).
        etat = {'_outcome': None, '_subtest': None}
        etat.update((cle, valeur) for cle, valeur in self.__dict__.items()
                    if cle not in etat and is_pickable(valeur))
        return etat

    setattr(__getstate__, _ATTR_TRANSMISSIBLE, True)
    SimpleTestCase.__getstate__ = __getstate__


def installer_garde_pvgis():
    """ACAL1606 — aucun test ne sort vers PVGIS : ``urllib.request.urlopen`` (la
    seule porte des clients PVGIS du dépôt) répond à cet hôte comme à un réseau
    coupé, sans ouvrir de connexion. Les appelants prennent leur repli habituel.
    Un test qui veut une réponse PVGIS la simule (``mock.patch`` sur ``urlopen``
    ou sur le transport du client), comme avant. Idempotent, sans effet hors
    tests et sur toute autre adresse."""
    origine = urllib.request.urlopen
    if getattr(origine, _ATTR_GARDE_PVGIS, False):
        return

    @functools.wraps(origine)
    def urlopen(url, *args, **kwargs):
        adresse = str(getattr(url, 'full_url', url))
        if urllib.parse.urlsplit(adresse).hostname == HOTE_PVGIS:
            raise urllib.error.URLError('suite de tests : aucune sortie vers PVGIS')
        return origine(url, *args, **kwargs)

    setattr(urlopen, _ATTR_GARDE_PVGIS, True)
    urllib.request.urlopen = urlopen


#: Modules que freezegun ne doit PAS parcourir : ``freeze_time.start()`` lit
#: chaque attribut des modules chargés, ce qui déclenche les imports paresseux
#: de langchain (``langchain_core.runnables.__getattr__``) ; l'import échoue
#: en plein démarrage et laisse l'horloge FIGÉE pour les tests suivants du
#: même processus (vu le 10/10/2026 : AMOT28 en erreur, puis un banc de
#: perf qui mesure 0.000 s contre 0.000 s).
FREEZEGUN_IGNORER = ('langchain', 'langchain_core', 'langchain_text_splitters',
                     'langchain_community', 'langsmith')


def configurer_freezegun():
    """Étend la liste d'exclusion de freezegun (idempotent, sans freezegun = no-op)."""
    try:
        import freezegun
    except ImportError:  # pragma: no cover — dépendance de dev
        return
    freezegun.configure(extend_ignore_list=list(FREEZEGUN_IGNORER))


class TaqinorTestRunner(DiscoverRunner):
    """``DiscoverRunner`` + purge de fixtures compatible coquilles parquées +
    sous-tests en échec transmissibles entre processus + aucune sortie PVGIS."""

    def setup_test_environment(self, **kwargs):
        installer_flush_cascade()
        installer_types_de_contenu_apres_flush()
        installer_echec_transmissible()
        configurer_freezegun()
        installer_garde_pvgis()
        super().setup_test_environment(**kwargs)
