"""Configuration de l'environnement Jinja2 pour les templates PDF."""
from django.utils import timezone
from jinja2 import Environment, select_autoescape

from core import affichage_chantier


class _MaintenantVivant:
    """AUD308 — `now` évalué à CHAQUE rendu, jamais au démarrage du process.

    La factory ``environment()`` n'est appelée qu'UNE fois par process (Django
    met le moteur de templates en cache dans
    ``django.template.utils.EngineHandler.__getitem__``). Un
    ``env.globals['now'] = datetime.now()`` y figeait donc la date de démarrage
    de Gunicorn/Celery : un PV de réception téléchargé trois semaines après le
    dernier redémarrage affichait « Document généré le <date du redémarrage> »
    — une date FAUSSE sur un document à valeur d'acceptation, et sur les 20+
    autres gabarits PDF qui partagent cette factory.

    On expose un proxy plutôt qu'un simple callable (``env.globals['now'] =
    datetime.now``) parce que TOUS les gabarits du dépôt écrivent
    ``{{ now.strftime('...') }}`` sans parenthèses : sur une fonction nue,
    l'accès à ``.strftime`` porterait sur l'objet fonction et rendrait un
    indéfini. Ici chaque accès d'attribut lit une heure fraîche — les gabarits
    restent inchangés, et ``{{ now() }}`` reste possible.

    L'heure est celle du fuseau RÉGLÉ (``settings.TIME_ZONE``), lue dans la
    table des fuseaux du paquet ``tzdata`` épinglé. ``datetime.now()`` prenait
    celle du système, en retard sur le passage du Maroc en GMT : une heure
    d'avance sur « Document généré le… » (décision du 24/12/2026).
    """

    def __getattr__(self, name):
        return getattr(timezone.localtime(), name)

    def __call__(self):
        return timezone.localtime()

    def __str__(self):
        return str(timezone.localtime())

    def __repr__(self):
        return repr(timezone.localtime())


def environment(**options):
    # NTPLT52 (bandit B701) — autoescape EXPLICITE via select_autoescape :
    # échappe le rendu des templates .html/.xml (protège les PDF contre
    # l'injection). On écarte toute valeur entrante pour poser un défaut sûr et
    # statiquement vérifiable.
    options.pop('autoescape', None)
    env = Environment(
        autoescape=select_autoescape(['html', 'xml', 'htm']), **options)
    env.globals.update({
        # AUD308 — proxy évalué au rendu (voir _MaintenantVivant) : cette
        # factory n'est exécutée qu'une fois par process.
        'now': _MaintenantVivant(),
    })
    # Filtres des gabarits PDF de chantier (nombres français, ville non répétée).
    # Posés ICI, avec l'environnement : posés une fois au démarrage sur le moteur
    # du moment, ils manquaient dès que Django en refaisait un.
    env.filters.update({
        nom: getattr(affichage_chantier, nom)
        for nom in ('nombre_compact', 'montant_dh', 'adresse_et_ville', 'ville_manquante')
    })
    return env
