"""PEM2 — le registre des gestes de la prise en main.

Chaque app déclare ses gestes dans son propre ``prise_en_main.py`` ; ajouter ce
fichier suffit, rien d'autre n'est à modifier (même découverte que
``core/platform.py``). Il n'importe d'ici que la classe et ``declarer`` ::

    from apps.onboarding.registre_gestes import GestePriseEnMain, declarer

    GESTES = declarer(GestePriseEnMain(cle='creer_devis', …))

Les champs sont ceux de ``contract_samples/prise_en_main_registre.json``
(``en_service`` et ``masque`` dépendent de la société : l'API les ajoute).
"""
import importlib
import re
from collections.abc import Callable
from dataclasses import dataclass, fields

from django.apps import apps as django_apps

PALIERS = ('aujourd_hui', 'cette_semaine', 'ensuite')
OUVERTURE, EVENEMENT = 'ouverture', 'evenement:'


class RegistreGestesError(ValueError):
    """Déclaration invalide ; le message nomme toujours l'app en cause."""


# Les champs qui portent du code : ni requis, ni servis à un écran.
_FONCTIONS = ('lire', 'offert', 'montrer')


@dataclass(frozen=True, kw_only=True)
class GestePriseEnMain:
    """Un geste, tel que son app le déclare. Tous les champs sont requis.

    ``preuve`` dit d'où vient la coche, ``lire`` va la chercher et rend
    ``(auteur, le, texte lisible)`` ou ``None`` :

    * ``'fait'`` — ``lire(user, depuis)`` lit le fait en base ;
    * ``'evenement:devis_sent'`` (ou plusieurs noms de ``core.events`` séparés
      par une virgule) — ``lire(**arguments_du_signal)`` ;
    * ``'ouverture'`` — l'ouverture de l'écran suffit, sans ``lire``.

    ``offert`` (facultatif) : ``offert(user)`` dit si le produit peut offrir
    l'action à cet employé aujourd'hui ; sinon le geste n'est ni proposé ni
    compté. Il revient dès que la réponse change.

    ``montrer`` (facultatif) : ``montrer(employe, lecteur)`` rend
    l'intervention d'aujourd'hui où ``lecteur`` peut lui montrer le geste.
    """
    cle: str
    version: int
    role: str
    palier: str
    ordre: int
    droit: str
    titre: str
    pourquoi: str
    se_coche_quand: str
    module: str
    chemin: str
    ancre: str
    preuve: str
    lire: Callable | None = None
    offert: Callable | None = None
    montrer: Callable | None = None

    def __post_init__(self):
        vides = [f.name for f in fields(self)
                 if f.name not in _FONCTIONS and not getattr(self, f.name)]
        if vides:
            raise ValueError(f'geste {self.cle!r} : champ vide {vides}')
        if self.palier not in PALIERS:
            raise ValueError(f'geste {self.cle!r} : palier {self.palier!r}')
        if not re.fullmatch(
                r'ouverture|fait|evenement:\w+(,\w+)*', self.preuve):
            raise ValueError(f'geste {self.cle!r} : preuve {self.preuve!r}')
        if callable(self.lire) == (self.preuve == OUVERTURE):
            raise ValueError(f'geste {self.cle!r} : `lire` et preuve')

    @property
    def evenements(self):
        """Noms des signaux de ``core.events`` qui prouvent ce geste."""
        if not self.preuve.startswith(EVENEMENT):
            return ()
        return tuple(self.preuve.removeprefix(EVENEMENT).split(','))


CHAMPS_AFFICHES = tuple(
    f.name for f in fields(GestePriseEnMain) if f.name not in _FONCTIONS)


def declarer(*gestes):
    """À affecter à ``GESTES`` dans le ``prise_en_main.py`` d'une app."""
    for geste in gestes:
        if not isinstance(geste, GestePriseEnMain):
            raise TypeError(f'{geste!r} n\'est pas un GestePriseEnMain')
    return gestes


def _gestes_de_l_app(nom_app):
    """Gestes d'une app ; ``()`` sans fichier, une erreur s'il casse."""
    module = f'{nom_app}.prise_en_main'
    try:
        return importlib.import_module(module).GESTES
    except ModuleNotFoundError as exc:
        # Pas de fichier : normal. Un import cassé DEDANS ne l'est pas.
        if exc.name in (module, nom_app):
            return ()
        raise RegistreGestesError(f'{module} : {exc}') from exc
    except Exception as exc:
        raise RegistreGestesError(f'{module} : {exc}') from exc


def collecter_gestes():
    """``{cle: geste}`` de toutes les apps, par palier puis par ordre."""
    gestes, origine = {}, {}
    for config in django_apps.get_app_configs():
        for geste in _gestes_de_l_app(config.name):
            if geste.cle in gestes:
                raise RegistreGestesError(
                    f'{config.name} : la clé {geste.cle!r} est déjà déclarée '
                    f'par {origine[geste.cle]}')
            gestes[geste.cle], origine[geste.cle] = geste, config.name
    return dict(sorted(gestes.items(), key=lambda paire: (
        PALIERS.index(paire[1].palier), paire[1].ordre)))


def gestes_des_modules(modules):
    """Clés des gestes déclarés par les apps de ces modules (interrupteurs)."""
    return {
        geste.cle for config in django_apps.get_app_configs()
        if getattr(config, 'module_manifest', {}).get(
            'key', config.label) in modules
        for geste in _gestes_de_l_app(config.name)}


def geste_pour(geste, user):
    """Vrai si ce geste est dans le rôle de l'employé ET dans ses droits.

    Le rôle d'un geste vaut pour toute sa famille : « Commercial » couvre
    « Commercial terrain » et « Commercial responsable ».
    """
    nom = getattr(getattr(user, 'role', None), 'nom', None) or ''
    return (f'{nom} '.startswith(f'{geste.role} ')
            and user.has_erp_permission(geste.droit))


def gestes_pour(user):
    """Gestes de la famille de rôle de l'employé, dans ses droits."""
    return [g for g in collecter_gestes().values() if geste_pour(g, user)]
