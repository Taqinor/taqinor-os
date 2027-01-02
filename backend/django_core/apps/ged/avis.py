"""Ce que Documents écrit dans la cloche : une phrase, et le lien qui ouvre le
document ou le dossier, jamais une liste où chercher."""
import logging

logger = logging.getLogger(__name__)


def jours_restants(jours):
    return {0: "expire aujourd'hui", 1: 'expire demain'}.get(max(jours, 0), f'expire dans {jours} jours')


def combien_ont_signe(signes, total):
    if not signes:
        return "Personne n'a encore signé."
    return f'{signes} sur {total} ont signé.' if signes > 1 else f'1 sur {total} a signé.'


def _objet_de_la_fiche(demande):
    """Le nom du client de la fiche qui attendait la pièce, sinon rien."""
    from apps.notifications.gabarit import objet_de
    fiche = demande.content_type.get_object_for_this_type(pk=demande.object_id)
    return objet_de(getattr(fiche, 'client', None) or fiche)


def prevenir(qui, evenement, titre, *, document=None, dossier=None, texte='', phrase='', objet='', company=None):
    """Prévient ``qui`` ; un échec ne casse jamais le geste en cours."""
    from apps.notifications.services import notify
    lien = f'/ged?document={document.pk}' if document else f'/ged?dossier={dossier.pk}' if dossier else None
    try:
        return notify(qui, evenement, titre, body=texte or phrase, link=lien, objet=objet, phrase=phrase,
                      company=company or (document or dossier).company)
    except Exception:  # noqa: BLE001 — la cloche ne casse jamais le geste (D-ENF22-BLE001)
        logger.warning('avis : notification non envoyée', exc_info=True)
        return None


def _commercial_du_client(document, demandes):
    """Le commercial qui suit la personne à qui la pièce était demandée : celui
    du prospect désigné, sinon du dernier prospect de ce client. ``None`` si
    aucun n'a encore accès au document."""
    from django.apps import apps
    from django.db.models import Q

    from .langue_client import _clients
    from .selectors import documents_visible_to_user
    fiches = [d for d in demandes if d.content_type_id]
    designes = [d.object_id for d in fiches if d.content_type.model_class()._meta.label_lower == 'crm.lead']
    suivis = apps.get_model('crm', 'Lead').objects.filter(
        company=document.company, owner__isnull=False).select_related('owner').order_by('-date_creation')
    for critere in (Q(pk__in=designes), Q(client__in=_clients([document], fiches))):
        for lead in suivis.filter(critere):
            if _peut_ouvrir(lead.owner, document, documents_visible_to_user):
                return lead.owner
    return None


def _peut_ouvrir(qui, document, visibles):
    from authentication.selectors import peut_se_connecter
    return peut_se_connecter(qui) and visibles(qui).filter(pk=document.pk).exists()


def _qui_prevenir(depot, document, demandes, evenement):
    """La personne qui a créé le lien ; si elle n'a plus accès, le commercial du
    client ; sans lui, les responsables (fondateur, 02/01/2027)."""
    from apps.notifications.services import resolve_recipients
    from authentication.selectors import peut_se_connecter

    from .selectors import documents_visible_to_user
    if peut_se_connecter(depot.created_by):
        return [depot.created_by]
    commercial = _commercial_du_client(document, demandes)
    if commercial:
        return [commercial]
    responsables = list(resolve_recipients(document.company, evenement))
    return [r for r in responsables if _peut_ouvrir(r, document, documents_visible_to_user)] or responsables


def fichier_recu_par_lien(depot, document):
    """Quelqu'un sait qu'un fichier est arrivé par un lien, et l'ouvre d'un clic."""
    from apps.notifications.types_evenements import EventType

    from .models import DemandeDocument
    par = (document.custom_data or {}).get('uploader_nom') or ''
    demandes = list(DemandeDocument.objects.filter(depot=depot).select_related('content_type'))
    demande = demandes[0] if demandes else None
    try:
        objet = _objet_de_la_fiche(demande) if demande and demande.content_type_id else par
    except Exception:  # noqa: BLE001 — fiche disparue entre-temps : l'avis part sans son nom (D-ENF22-BLE001)
        logger.warning('avis : fiche de la demande illisible', exc_info=True)
        objet = par
    try:
        gens = _qui_prevenir(depot, document, demandes, EventType.PORTAIL_DEMANDE_CLIENT)
    except Exception:  # noqa: BLE001 — la cloche ne casse jamais le dépôt (D-ENF22-BLE001)
        logger.warning('avis : personne à prévenir introuvable', exc_info=True)
        return
    piece = demande.libelle if demande else document.nom
    for qui in gens:
        lien = 'votre lien' if qui == depot.created_by else 'un lien resté sans responsable'
        prevenir(
            qui, EventType.PORTAIL_DEMANDE_CLIENT, f'Fichier reçu : {piece}', document=document, objet=objet,
            phrase=f'{piece} : fichier reçu par {lien}{f", envoyé par {par}" if par else ""}.')
