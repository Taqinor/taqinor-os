"""Abonnements au bus d'événements (M6) du module « calepinage ».

``core.events`` expose des objets ``django.dispatch.Signal`` (bus synchrone qui
ne dépend de rien). Une app réagit au changement d'état d'une AUTRE app en s'y
abonnant ICI (décorateur ``@receiver`` avec un ``dispatch_uid`` stable) et en
branchant ce module dans ``apps.py`` ``ready()`` — jamais en important les vues
ou les modèles de l'autre app (frontière import-linter).

ACAL38 (D-ACAL-1) — PLUS DE MIROIR : ``layout_finalise`` RATTACHE, IL N'ÉCRIT PLUS
--------------------------------------------------------------------------------
Le calepinage est l'UNIQUE conception d'un devis : l'atelier ouvert sur un devis
écrit le CALEPINAGE lié puis resynchronise le devis (ACAL37). L'ancien miroir
CAL39 (le document du devis recopié dans le calepinage à chaque
``layout_finalise``) est RETIRÉ : il écrasait les clés propres au module (fond
calé, surfaces de pose, modules). L'événement ne fait plus qu'ADOPTER ou CRÉER
le calepinage d'un devis qui n'en a pas encore (D02-T10) ; un calepinage
existant n'est JAMAIS réécrit.

BEST-EFFORT, TOUJOURS : un rattachement en échec ne doit JAMAIS faire échouer
un enregistrement de devis déjà réussi. L'erreur est journalisée, pas propagée.
"""
from __future__ import annotations

import logging

from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from core.events import (
    devis_revise, devis_sent, layout_finalise, lead_created,
    lead_trace_toit_recu, revision_abandonnee,
)

from .services.jugement_simulation import programmer_jugement
from .services.versions import (
    LIBELLE_VERSION_ENVOYEE as _LIBELLE_VERSION_ENVOYEE,
)

logger = logging.getLogger(__name__)

__all__ = [
    'rattacher_conception_au_devis', 'relier_calepinage_au_devis_revise',
    'relier_calepinage_a_la_version_reactivee',
    'reprise_du_trace_public', 'reprise_du_trace_au_renvoi',
    'suivre_le_devis_envoye',
]


@receiver(layout_finalise,
          dispatch_uid='calepinage_rattacher_conception_au_devis')
def rattacher_conception_au_devis(sender, devis, user=None, **kwargs):
    """ACAL38 (D-ACAL-1) — RATTACHE le devis à son calepinage, sans jamais
    réécrire un calepinage existant.

    Selon l'origine rendue par ``services.creation.adopter_ou_creer_pour_devis``
    (idempotent : le même devis rend toujours le même calepinage) :

    * ``'existant'`` (déjà lié) — RIEN n'est écrit : le calepinage est la
      conception, le devis n'est qu'un instantané ;
    * ``'adopte'`` (l'ouvert du lead) — RIEN n'est écrit non plus ;
    * ``'cree'`` — le calepinage naît avec le document du devis SANS ses clés
      privées, et sa première version est déposée sur SON propre document.

    La SOCIÉTÉ et l'AUTEUR viennent du serveur. Aucun statut n'est écrit
    (règle #4), ni côté devis ni côté calepinage.
    """
    layout = getattr(devis, 'roof_layout', None)
    company = getattr(devis, 'company', None)
    if (devis is None or company is None or not isinstance(layout, dict)
            or not layout):
        return
    try:
        from .services.creation import (
            ORIGINE_CREE, adopter_ou_creer_pour_devis,
        )
        from .services.layout import enregistrer_layout

        calepinage, origine = adopter_ou_creer_pour_devis(
            devis.pk, company, user=user)
        if origine == ORIGINE_CREE:
            enregistrer_layout(calepinage, calepinage.roof_layout, user=user)
    except Exception:  # un rattachement ne casse jamais la source
        logger.exception(
            'ACAL38 : rattachement de conception en échec pour le devis %s',
            getattr(devis, 'pk', None))


#: ACAL92 — le libellé de la version FIGÉE déposée à la révision (défini
#: avec les autres libellés pivots de l'historique, ``services.versions``).
LIBELLE_VERSION_ENVOYEE = _LIBELLE_VERSION_ENVOYEE


@receiver(devis_revise, dispatch_uid='calepinage_relier_au_devis_revise')
def relier_calepinage_au_devis_revise(sender, ancien=None, nouveau=None,
                                      user=None, **kwargs):
    """ACAL92 (D-ACAL-3) — à la révision, le calepinage est RE-LIÉ à la V2.

    Le calepinage C lié DIRECTEMENT à la V1 (``ancien``) :

    1. dépose une version FIGÉE « Version envoyée — <référence V1> »
       (``enregistrer_version``, même empreinte admise : c'est la preuve de ce
       qui a été envoyé, sans sac de simulation) ;
    2. est re-lié à la V2 (``liens.lier_devis`` — l'ancien devis est inactif,
       le re-pointage est donc permis) : variantes, pertes, entrée électrique
       et versions restent sur C, aucun second calepinage n'est créé à la
       première sauvegarde de la V2.

    La V1 retrouve son calepinage par la chaîne de révision
    (``selectors.calepinage_du_devis`` suit ``superseded_by``). Aucun statut
    n'est écrit (règle #4). BEST-EFFORT : la révision est déjà actée, un
    échec est journalisé, jamais propagé.

    R6-N1 (suite) — le corps est LE service ``services.liens.
    relier_au_devis_revise`` (idempotent : déjà re-lié en avance par
    ``ventes``, rien n'est écrit ici).
    """
    company = getattr(ancien, 'company', None)
    if ancien is None or nouveau is None or company is None:
        return
    try:
        from .services.liens import relier_au_devis_revise

        relier_au_devis_revise(ancien, nouveau, user=user)
    except Exception:  # une re-liaison ne casse jamais la révision
        logger.exception(
            'ACAL92 : re-liaison du calepinage en échec (%s -> %s)',
            getattr(ancien, 'pk', None), getattr(nouveau, 'pk', None))


@receiver(revision_abandonnee,
          dispatch_uid='calepinage_relier_a_la_version_reactivee')
def relier_calepinage_a_la_version_reactivee(sender, ancien=None,
                                             reactivees=(), user=None,
                                             **kwargs):
    """ACON91 (D-ACAL-3, retour d'ACAL92) — la V2 est abandonnée : le
    calepinage lié DIRECTEMENT à elle retrouve son dessin « Version envoyée
    — V1 » (``restaurer_version``, réversible) puis est re-lié à la V1
    réactivée (``lier_devis``). Reçu AVANT la suppression — et AVANT
    l'archivage (ERR-ACON-REVISION-ARCHIVEE-VERROU) — de la V2. Aucun
    statut écrit (règle #4) ; best-effort, jamais propagé, mais JAMAIS
    muet : journalisé et rendu en résultat nommé
    ``{calepinage, relie, motif}`` (lu par ``send_robust``)."""
    company = getattr(ancien, 'company', None)
    v1 = next(iter(reactivees or ()), None)
    if ancien is None or v1 is None or company is None:
        return None
    calepinage = None
    try:
        from django.db import transaction

        from .models import Calepinage, CalepinageVersion
        from .services.liens import lier_devis
        from .services.versions import restaurer_version

        calepinage = Calepinage.objects.filter(
            company=company, devis_id=ancien.pk).first()
        if calepinage is None:
            return None
        reference = (getattr(v1, 'reference', '') or '').strip() or (
            f'#{v1.pk}')
        envoyee = (CalepinageVersion.objects
                   .filter(calepinage=calepinage,
                           libelle=LIBELLE_VERSION_ENVOYEE.format(
                               reference=reference))
                   .order_by('-created_at', '-id').first())
        with transaction.atomic():
            if envoyee is not None:
                # Restaurée AVANT le re-lien : la V1 (acceptée) verrouille.
                restaurer_version(envoyee, user=user)
                calepinage.refresh_from_db()
            lier_devis(calepinage, v1.pk, user=user,
                       ancien_abandonne=ancien.pk)
    except Exception as erreur:  # un re-lien ne casse jamais l'abandon
        logger.exception(
            'ACON91 : re-liaison du calepinage %s à la V1 en échec '
            '(%s -> %s) : %s', getattr(calepinage, 'pk', None),
            getattr(ancien, 'pk', None), getattr(v1, 'pk', None), erreur)
        return {'calepinage': getattr(calepinage, 'pk', None),
                'relie': False, 'motif': str(erreur)}
    return {'calepinage': calepinage.pk, 'relie': True, 'motif': ''}


@receiver(devis_sent, dispatch_uid='calepinage_suivre_le_devis_envoye')
def suivre_le_devis_envoye(sender, devis=None, user=None, **kwargs):
    """ACAL1955 (D-ACAL-89) — à l'ENVOI d'un devis, le calepinage ouvert du
    lead qui pointait un brouillon jamais envoyé est re-lié à ce devis
    (``services.liens.suivre_devis_envoye``). BEST-EFFORT dans son propre point
    de sauvegarde (contrat des abonnés de ``devis_sent``) : un échec est
    journalisé, jamais propagé — l'envoi est déjà acté."""
    if devis is None:
        return None
    try:
        from django.db import transaction

        from .services.liens import suivre_devis_envoye

        with transaction.atomic():
            return suivre_devis_envoye(devis, user=user)
    except Exception:  # un re-lien ne casse jamais l'envoi
        logger.exception('ACAL1955 : suivi du devis envoyé %s en échec',
                         getattr(devis, 'pk', None))
        return None


@receiver(lead_created, dispatch_uid='calepinage_reprise_trace_public')
def reprise_du_trace_public(sender, lead=None, company=None, **kwargs):
    """CAL110 — un lead issu de « mon toit » ouvre un calepinage PRÉ-TRACÉ.

    PATRON M6 : c'est l'app CONSOMMATRICE qui s'abonne. ``apps.crm`` n'a
    aucune connaissance du module Calepinage, et ce module ne touche jamais
    les modèles crm — il lit le lead par ``apps.crm.selectors`` (dans le
    service) et n'écrit rien chez crm : ``roof_outline`` et ``roof_point`` du
    lead restent exactement ce qu'ils sont.

    ZÉRO CRÉATION SILENCIEUSE : un lead sans tracé exploitable, ou déjà doté
    d'un calepinage, n'en reçoit AUCUN (le service tranche, pas ce récepteur).

    BEST-EFFORT, TOUJOURS : une reprise en échec ne doit JAMAIS faire échouer
    la création du lead — un lead perdu coûte infiniment plus cher qu'un
    calepinage à recréer à la main. L'erreur est journalisée, pas propagée.
    """
    societe = company if company is not None else getattr(lead, 'company',
                                                          None)
    lead_id = getattr(lead, 'pk', None)
    if societe is None or not lead_id:
        return
    try:
        from .services.reprise_public import reprendre_trace_public

        reprendre_trace_public(lead_id, societe)
    except Exception:  # une reprise ne casse jamais un lead
        logger.exception(
            'CAL110 : reprise du tracé public en échec pour le lead %s',
            lead_id)


@receiver(lead_trace_toit_recu, dispatch_uid='calepinage_reprise_trace_renvoi')
def reprise_du_trace_au_renvoi(sender, lead=None, company=None, **kwargs):
    """ACAL189 (C-ACAL-006) — le tracé arrive au RENVOI du webhook (< 60 s).

    Le lead a été créé SANS contour (``lead_created`` n'avait rien à
    reprendre) ; le second POST du site lui en apporte un. ``crm`` émet
    ``lead_trace_toit_recu`` et ce module reprend le tracé par la MÊME porte
    que la création (``reprise_du_trace_public`` → ``reprendre_trace_public``
    → ``ouvrir_ou_creer_pour_lead``, ACAL182) : idempotent — un lead qui a
    déjà un calepinage ouvert n'en reçoit jamais un second.

    BEST-EFFORT, TOUJOURS (délégué) : une reprise en échec ne fait jamais
    échouer le webhook.
    """
    reprise_du_trace_public(sender, lead=lead, company=company, **kwargs)


# ── ACAL2173 (D-ACAL-395) — ce qui peut changer le matériel d'une simulation, donc son verdict ──────────────────
# Des noms (« app.Modele »), jamais un import : la frontière entre applications tient. Le jugement part après la
# validation, hors de la requête ; un ``update()`` en masse n'émet aucun signal : la passe de nuit le rattrape.
def _societes_du_catalogue(objet):
    """La société du produit ; un produit sans société (catalogue commun) concerne toutes celles qui simulent."""
    from .models import Calepinage

    if objet.company_id:
        return [objet.company_id]
    return list(Calepinage.objects.order_by().values_list('company_id', flat=True).distinct())


def _rejuger_apres_un_produit(sender, instance, raw=False, **kwargs):
    if not raw:
        for societe in _societes_du_catalogue(instance):
            programmer_jugement(societe, si_catalogue_change=True)


def _rejuger_apres_un_reglage_du_catalogue(sender, instance, raw=False, **kwargs):
    if not raw:
        for societe in _societes_du_catalogue(instance):
            programmer_jugement(societe)


def _rejuger_apres_un_lead(sender, instance, raw=False, **kwargs):
    if not raw:
        programmer_jugement(instance.company_id, lead_id=instance.pk)


def _rejuger_apres_un_devis(sender, instance, raw=False, **kwargs):
    if not raw:
        programmer_jugement(instance.company_id, devis_id=instance.pk)


def _rejuger_apres_une_conception(sender, instance, raw=False, **kwargs):
    porteur = {'lead_id': instance.lead_id} if instance.lead_id else {'calepinage_id': instance.calepinage_id}
    if not raw and any(porteur.values()):
        programmer_jugement(instance.company_id, **porteur)


for _abonne, _emetteurs in ((_rejuger_apres_un_produit, ('stock.Produit',)),
                            (_rejuger_apres_un_reglage_du_catalogue,
                             ('stock.FicheTechnique', 'ventes.ParametresGammes')),
                            (_rejuger_apres_un_lead, ('crm.Lead',)),
                            (_rejuger_apres_un_devis, ('ventes.Devis',)),
                            (_rejuger_apres_une_conception, ('ventes.ConceptionLead',))):
    for _emetteur in _emetteurs:
        post_save.connect(_abonne, sender=_emetteur, dispatch_uid='calepinage_rejuger:%s' % _emetteur)
        if _emetteur.startswith('stock.'):
            post_delete.connect(_abonne, sender=_emetteur, dispatch_uid='calepinage_rejuger_retrait:%s' % _emetteur)
