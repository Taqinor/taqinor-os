"""L'historique du chantier dit chaque geste fait sur un acte : une ligne par
geste, qui nomme l'acte, sa version et (par l'auteur de la ligne) qui l'a
fait. Une réouverture faite par le système n'a pas d'auteur et dit pourquoi.

Jamais de montant. Best-effort sous savepoint : une panne de l'historique ne
défait ni un geste ni une réouverture. La signature à distance pose sa propre
ligne (``public_views._tracer_au_chantier``)."""
import logging

from django.db import transaction
from django.utils import timezone

from . import types as T

logger = logging.getLogger(__name__)

LA_VENTE_A_CHANGE = 'la vente a changé'
VENTE_PAS_SOLDEE = "la vente n'est plus soldée"


def _nomme(acte):
    titre = T.TITRES[acte.type]
    if not acte.reference:
        return f'{titre} (version {acte.version})'
    return f'{acte.reference} ({titre}, version {acte.version})'


def _le(quand):
    from .rendu.composants import date_longue
    return f' le {date_longue(timezone.localdate(quand))}' if quand else ''


def _etat_quitte(acte):
    """« , émis par X le … » (ou « , signé par … ») : ce que la réouverture
    efface de l'acte, à lire AVANT elle."""
    if acte.statut == T.SIGNE:
        qui, geste, quand = acte.signataire_nom, 'signé', acte.signe_le
    else:
        auteur = acte.emis_par
        qui = (auteur.get_full_name() or auteur.username) if auteur else ''
        geste, quand = 'émis', acte.emis_le
    return f', {geste}' + (f' par {qui}' if qui else '') + _le(quand)


def _au_mieux(acte, ecrire):
    try:
        with transaction.atomic():
            return ecrire()
    except Exception:  # noqa: BLE001 — le geste prime sur sa trace
        logger.warning("contrats : ligne d'historique non posée (acte %s)",
                       acte.pk, exc_info=True)
        return ''


def phrase_reouverture(acte, motif=''):
    """Le texte de la réouverture, lu sur l'acte encore émis ou signé.
    ``motif`` : celui d'une réouverture automatique. '' en cas de panne."""
    def ecrire():
        fin = _etat_quitte(acte)
        if not motif:
            return f'{_nomme(acte)} rouvert{fin}.'
        # Le numéro seul : la phrase dit déjà qu'aucune personne n'a agi.
        nom = acte.reference or T.TITRES[acte.type]
        return (f'{nom} (version {acte.version}) rouvert automatiquement : '
                f'{motif}{fin}.')
    return _au_mieux(acte, ecrire)


def _poser(acte, texte, user):
    from apps.installations import activity
    activity.log_note(acte.chantier,
                      user if getattr(user, 'pk', None) else None, texte)


def noter(acte, texte, user=None):
    """Pose ``texte`` à l'historique du chantier ; rien s'il est vide."""
    if texte:
        _au_mieux(acte, lambda: _poser(acte, texte, user))


def noter_geste(acte, geste, user=None):
    """« <acte> émis. » : le geste réussi de ``user`` ; rien sans geste."""
    if geste:
        _au_mieux(acte, lambda: _poser(
            acte, f'{_nomme(acte)} {geste}.', user))
