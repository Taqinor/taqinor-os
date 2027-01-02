"""PC5-01, PT-15 — durée de vie du lien de suivi remis au client.

D-PP-9 (01/01/2027) — le lien reste ouvert jusqu'au DOSSIER COMPLET, puis se
ferme. Module FEUILLE : lu par le modèle ``Intervention`` (``lien_client_expire``),
il n'importe que ``core.dates`` et les modèles de l'app (jamais un service ni
un sélecteur : contrat d'imports M1)."""
import re
from datetime import datetime, timedelta

from core.dates import aujourd_hui_local

#: Le lien reste servi ce nombre de jours APRÈS son jour de référence (XFSM7 —
#: durée inchangée).
GRACE_LIEN_CLIENT = timedelta(days=1)

#: PT-15 — un lien que le bureau refait alors que l'ancien est mort reste ouvert
#: ce nombre de jours, comme un lien de paiement.
DUREE_LIEN_REFAIT = timedelta(days=30)
# Le jour est porté par le jeton lui-même (le serveur seul l'écrit, et il est
# cherché ENTIER en base). Un jeton ordinaire fait 43 caractères, celui-ci 53 :
# jamais confondus ; mêmes caractères, pour ``nginx.conf`` et ses journaux.
_JETON_REFAIT = re.compile(r'r(\d{8})_[A-Za-z0-9_-]{43}')


def prefixe_lien_refait():
    """Début du jeton d'un lien refait aujourd'hui."""
    return f'r{aujourd_hui_local():%Y%m%d}_'


def lien_refait_ouvert(token, jour=None):
    """Vrai si ``token`` est celui d'un lien refait encore dans sa durée."""
    lu = _JETON_REFAIT.fullmatch(token or '')
    if lu is None:
        return False
    refait_le = datetime.strptime(lu.group(1), '%Y%m%d').date()
    return (jour or aujourd_hui_local()) <= refait_le + DUREE_LIEN_REFAIT


def dossier_complet(chantier):
    """D-PP-9 — chantier clôturé (l'étape « Dossier complet » du client) et
    dossier 82-21 pas requis (même règle que son contrôle avant clôture), ou
    ni à déposer ni en attente de réponse."""
    from .models_installation import Installation
    attente = (Installation.DossierStatut.A_DEPOSER, Installation.DossierStatut.DEPOSE)
    return (Installation.canonical_statut(chantier.statut) == Installation.Statut.CLOTURE
            and (chantier.regime_8221 == Installation.Regime8221.NON_CONCERNE
                 or chantier.dossier_statut not in attente))


def _jours_de_pose(intervention):
    """Les jours de pose planifiés (non annulés, datés) du chantier. Une LISTE de
    liens les lit d'abord en une fois (``liens_envoyes``, PT-44)."""
    lus = getattr(intervention.installation, 'jours_de_pose_lus', None)
    if lus is not None:
        return lus
    Intervention = type(intervention)
    return list(Intervention.objects.filter(
        installation=intervention.installation_id, company_id=intervention.company_id,
        type_intervention=Intervention.Type.POSE, annulee=False,
        date_prevue__isnull=False).values_list('date_prevue', flat=True))


def lien_de_suivi_expire(intervention, jour=None):
    """Le lien de suivi d'une intervention datée, ou d'une pose, est-il éteint ?
    Tant que le dossier n'est pas complet : jamais. Ensuite, la grâce
    (``GRACE_LIEN_CLIENT``) se compte depuis le DERNIER de ces jours : la date
    de l'intervention, le dernier jour de pose planifié du chantier, sa
    réception, l'accord du dossier, sa clôture ; aucune de ces dates : éteint.
    La coupure à la main (jeton retiré) et l'annulation sont jugées par
    l'appelant, comme avant."""
    chantier = intervention.installation
    if not dossier_complet(chantier):
        return False
    jours = [j for j in (intervention.date_prevue, chantier.date_reception,
                         chantier.dossier_date_approbation, chantier.date_cloture,
                         *_jours_de_pose(intervention)) if j]
    return not jours or (jour or aujourd_hui_local()) > max(jours) + GRACE_LIEN_CLIENT
