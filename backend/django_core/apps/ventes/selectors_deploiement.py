"""Lot 22 (fondateur 06/12/2026, réponse n° 2) — l'instant RÉEL de mise en
service du retrait des coupures n° 4 (schéma électrique de l'annexe) et n° 7
(ATS, « Compteur SRM »), enregistré par l'ERP, jamais une date écrite d'avance.

L'instant est celui où le code qui porte le retrait a commencé à SERVIR : la
première connexion à la base d'un processus serveur (gunicorn, worker ou beat
celery, runserver : ``core.health.est_processus_serveur``) de ce code écrit la
clé :data:`CLE_RETRAIT_COUPURES` dans la table existante ``core.IdempotencyKey``
(contrainte unique sur ``cle``, ``created_at`` posé à l'insertion). L'écriture
est un « insérer si absente » (``INSERT … ON CONFLICT DO NOTHING``) : atomique,
sûre avec plusieurs workers, jamais réécrite ; la plus ancienne gagne.

Ce n'est PAS l'instant du ``migrate`` : le déploiement (``scripts/auto-deploy.sh``)
migre AVANT ``up -d``, et un retour arrière ramène l'ancien code sans défaire le
schéma. Un retour arrière efface la clé si elle a été écrite pendant le cycle
qui échoue (étape « retour » du script) : l'ancien code sert, rien n'est retiré.

Pas de clé : ``None``, « pas encore retiré » (toute signature compte comme
antérieure, rendu inchangé).

Module FEUILLE : il n'importe que Django et ``core``, pour que
``apps.ventes.domain.regles_calcul`` (importé par ``apps.ventes.models`` et
``apps.facturation.totaux``) puisse le lire sans tirer ``apps.ventes.selectors``
ni aucune autre app (contrats ``.importlinter``).
"""
import logging

from django.db import DatabaseError
from django.db.backends.signals import connection_created
from django.utils import timezone

logger = logging.getLogger(__name__)

#: La clé dont la date de création EST le retrait. Le préfixe ``en-service:``
#: est celui que le retour arrière du déploiement efface (cycle en échec).
CLE_RETRAIT_COUPURES = 'en-service:ventes.retrait_coupures'
#: ACAL1220 (D-AGNR-6, reprise B1) — même mécanisme, clé PROPRE à la règle « une
#: page résidentielle sans consommation : économie estimée omise » : sa date de
#: création est l'instant où ce code a commencé à servir. Une acceptation ou une
#: signature antérieure garde le rendu d'avant (D-ACAL-194). Jamais l'instant du
#: lot 22 (déjà passé : un devis accepté entre les deux a vu l'économie).
CLE_UNE_PAGE_SANS_ECONOMIE = 'en-service:ventes.une_page_sans_economie'
#: ACAL2061 (D-ACAL-298) — même mécanisme, clé PROPRE au retrait de la coupure
#: n° 11 (inclinaison supposée 20°) : un devis signé électroniquement avant cet
#: instant garde 30°. Jamais l'instant du lot 22 (déjà passé : un devis signé
#: entre les deux a signé 30°).
CLE_INCLINAISON_20 = 'en-service:ventes.inclinaison_20'
#: ACAL2059 (D-ACAL-299, relecture lot 51) — même mécanisme, clé PROPRE à la
#: marque du lot 10 lue selon la signature : un devis marqué signé
#: électroniquement avant cet instant garde l'ancien texte ; signé après, il a
#: lu la mise en page actuelle et sa copie signée la garde.
CLE_PDF_LOT10 = 'en-service:ventes.pdf_lot10'
#: Lot 69 (ville-inconnue) — même mécanisme, clé PROPRE au productible lu sur l'ancre d'une
#: ville hors table : un devis sorti du brouillon avant cet instant garde son chiffre.
CLE_VILLE_ANCREE = 'en-service:ventes.ville_ancree'
#: Constat D7 du 22/12/2026 — même mécanisme, clé PROPRE au retrait de la note
#: « champ hors de la bande usuelle » du document agricole : un devis envoyé ou
#: accepté avant cet instant garde la page qu'il a reçue.
CLE_NOTE_RATIO_CHAMP = 'en-service:ventes.note_ratio_champ'
#: R92-11 du 23/12/2026 — même mécanisme, clé PROPRE à la règle « sans prix se
#: lit sur les lignes du devis, pas sur la composition de l'étude » : un devis
#: commercial / industriel envoyé avant cet instant garde le motif reçu.
CLE_SANS_PRIX_DU_DEVIS = 'en-service:ventes.sans_prix_du_devis'
#: R92-16 du 23/12/2026 — statut TVA inconnu : investissement et économies mis
#: en avant dans la même base (TTC) ; un devis envoyé avant garde son document.
CLE_MISE_EN_AVANT_TTC = 'en-service:ventes.mise_en_avant_meme_base'
#: B73-D3 du 23/12/2026 — même mécanisme, clé PROPRE à la règle « une batterie en
#: option non activée n'entre pas dans l'étude » : un devis envoyé avant cet
#: instant garde les économies qu'il a reçues.
CLE_OPTION_NON_ACTIVEE = 'en-service:ventes.option_non_activee'
#: P102-12 — même mécanisme, clé PROPRE aux textes ENTIERS du schéma unifilaire
#: (``core.electrique.schema``) : un devis accepté ou signé avant cet instant
#: garde, à l'octet, le dessin qu'il a signé.
CLE_SCHEMA_TEXTES_ENTIERS = 'en-service:ventes.schema_textes_entiers'
#: R104-15 du 23/12/2026 — même mécanisme, clé PROPRE à la règle « la page Étude ne
#: sort que si elle porte une donnée saisie » : un devis envoyé avant garde sa page.
CLE_ETUDE_SANS_SAISIE = 'en-service:ventes.etude_sans_saisie'
#: D-ACAL-356 du 24/12/2026 — même mécanisme, clé PROPRE à la règle « la garantie
#: imprimée est celle des champs chiffrés de la fiche » : un devis accepté ou signé
#: avant cet instant garde le texte qu'il a signé.
CLE_GARANTIE_IMPRIMEE = 'en-service:ventes.garantie_imprimee'
#: Lot 90 (ACAL999) — même mécanisme, clé PROPRE à la répartition des 12 barres de production selon
#: les mois de la pose réelle : un devis envoyé avant cet instant garde les barres qu'il a reçues.
CLE_BARRES_DE_LA_POSE = 'en-service:ventes.barres_de_la_pose'
#: Lot 90, C8 — même mécanisme, clé PROPRE à « une prestation n'est jamais un panneau » : un devis
#: envoyé avant cet instant garde le compte de panneaux qu'il a imprimé.
CLE_PRESTATION_JAMAIS_PANNEAU = 'en-service:ventes.prestation_jamais_panneau'
#: Les clés posées à la mise en service (chacune une fois, la plus ancienne gagne).
CLES_MISE_EN_SERVICE = (CLE_RETRAIT_COUPURES, CLE_UNE_PAGE_SANS_ECONOMIE, CLE_INCLINAISON_20, CLE_PDF_LOT10,
                        CLE_NOTE_RATIO_CHAMP, CLE_SANS_PRIX_DU_DEVIS, CLE_VILLE_ANCREE,
                        CLE_MISE_EN_AVANT_TTC, CLE_OPTION_NON_ACTIVEE,
                        CLE_SCHEMA_TEXTES_ENTIERS, CLE_ETUDE_SANS_SAISIE,
                        CLE_GARANTIE_IMPRIMEE, CLE_BARRES_DE_LA_POSE,
                        CLE_PRESTATION_JAMAIS_PANNEAU)

#: ``dispatch_uid`` du récepteur : un seul branchement par processus.
UID_MISE_EN_SERVICE = 'ventes_lot22_mise_en_service_retrait_coupures'

#: Cache par processus : l'instant, une fois lu, ne change plus (la clé n'est
#: écrite qu'une fois). Seule une valeur trouvée est gardée : tant que la clé
#: est absente, chaque lecture interroge la base.
_CACHE = {}


def _cles():
    from core.models import IdempotencyKey
    return IdempotencyKey


def _instant_en_service(cle):
    """L'instant (``datetime`` aware, UTC) où le code de la clé ``cle`` a
    commencé à servir, ou ``None`` s'il ne sert pas encore. Une requête au plus
    par processus une fois l'instant trouvé."""
    instant = _CACHE.get(cle)
    if instant is not None:
        return instant
    instant = (_cles().objects.filter(cle=cle)
               .values_list('created_at', flat=True).first())
    if instant is None:
        return None
    if timezone.is_naive(instant):
        # USE_TZ=False : Django stocke l'heure locale du réglage TIME_ZONE.
        instant = timezone.make_aware(instant)
    _CACHE[cle] = instant
    return instant


def instant_retrait_coupures():
    """L'instant où le code du retrait des coupures a commencé à servir, ou
    ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_RETRAIT_COUPURES)


def instant_une_page_sans_economie():
    """ACAL1220 — l'instant où la règle « une page sans économie estimée » a
    commencé à servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_UNE_PAGE_SANS_ECONOMIE)


def instant_retrait_inclinaison_20():
    """ACAL2061 — l'instant où le retrait de la coupure n° 11 a commencé à
    servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_INCLINAISON_20)


def instant_pdf_lot10():
    """ACAL2059 — l'instant où la marque du lot 10 lue selon la signature a
    commencé à servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_PDF_LOT10)


def instant_ville_ancree():
    """Lot 69 (ville-inconnue) — l'instant où le productible d'une ville hors table
    a commencé à être lu sur son ancre, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_VILLE_ANCREE)


def instant_option_non_activee():
    """B73-D3 — l'instant où la batterie en option non activée a cessé d'entrer dans
    l'étude, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_OPTION_NON_ACTIVEE)


def instant_etude_sans_saisie():
    """R104-15 — l'instant où la page Étude sans donnée saisie a cessé de sortir,
    ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_ETUDE_SANS_SAISIE)


def instant_retrait_note_ratio_champ():
    """Constat D7 — l'instant où le retrait de la note « champ hors de la bande
    usuelle » a commencé à servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_NOTE_RATIO_CHAMP)


def instant_sans_prix_du_devis():
    """R92-11 — l'instant où « sans prix » a commencé à se lire sur les lignes
    du devis, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_SANS_PRIX_DU_DEVIS)


def instant_mise_en_avant_meme_base():
    """R92-16 — l'instant où la mise en avant en une seule base a commencé à
    servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_MISE_EN_AVANT_TTC)


def instant_schema_textes_entiers():
    """P102-12 — l'instant où le schéma unifilaire aux textes entiers a commencé
    à servir, ou ``None`` s'il ne sert pas encore."""
    return _instant_en_service(CLE_SCHEMA_TEXTES_ENTIERS)


def instant_garantie_imprimee():
    """D-ACAL-356 — l'instant où la garantie imprimée depuis les champs chiffrés
    a commencé à servir, ou ``None`` si elle ne sert pas encore."""
    return _instant_en_service(CLE_GARANTIE_IMPRIMEE)


def instant_barres_de_la_pose():
    """Lot 90 (ACAL999) — l'instant où les 12 barres de production ont commencé à suivre les
    mois de la pose réelle, ou ``None`` si elles ne servent pas encore."""
    return _instant_en_service(CLE_BARRES_DE_LA_POSE)


def instant_prestation_jamais_panneau():
    """Lot 90, C8 — l'instant où une prestation a cessé de compter des panneaux, ou ``None``."""
    return _instant_en_service(CLE_PRESTATION_JAMAIS_PANNEAU)


def marquer_mise_en_service(sender=None, connection=None, **kwargs):
    """Récepteur ``connection_created`` (une fois par processus serveur) : pose
    les clés de :data:`CLES_MISE_EN_SERVICE` absentes, puis se débranche. Une erreur (table absente sur
    une base pas encore migrée) est journalisée et retentée à la connexion
    suivante ; jamais bloquante."""
    if connection is not None and getattr(connection, 'alias', 'default') != 'default':
        return
    try:
        modele = _cles()
        modele.objects.bulk_create([modele(cle=cle) for cle in CLES_MISE_EN_SERVICE], ignore_conflicts=True)
    except DatabaseError:
        logger.warning("mise en service : clés « en-service » non posées (réessai)", exc_info=True)
        return
    connection_created.disconnect(dispatch_uid=UID_MISE_EN_SERVICE)


def brancher_mise_en_service(argv=None):
    """Appelé par ``VentesConfig.ready`` : branche :func:`marquer_mise_en_service`
    pour un processus qui SERT seulement (jamais ``migrate``, ``test``,
    ``shell`` ni les ``python -c`` du déploiement)."""
    from core.health import est_processus_serveur
    if not est_processus_serveur(argv):
        return False
    connection_created.connect(marquer_mise_en_service, dispatch_uid=UID_MISE_EN_SERVICE)
    return True


def oublier_instant_retrait_coupures():
    """Vide le cache du processus (tests : poser un autre instant)."""
    _CACHE.clear()
