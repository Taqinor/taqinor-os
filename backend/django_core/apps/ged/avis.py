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


def fichier_recu_par_lien(depot, document):
    """La personne qui a créé le lien sait qu'un fichier est arrivé, et l'ouvre
    d'un clic."""
    from apps.notifications.types_evenements import EventType

    from .models import DemandeDocument
    if depot.created_by is None:
        return None
    qui = (document.custom_data or {}).get('uploader_nom') or ''
    demande = DemandeDocument.objects.filter(depot=depot).select_related('content_type').first()
    try:
        objet = _objet_de_la_fiche(demande) if demande and demande.content_type_id else qui
    except Exception:  # noqa: BLE001 — fiche disparue entre-temps : l'avis part sans son nom (D-ENF22-BLE001)
        objet = qui
    piece = demande.libelle if demande else document.nom
    return prevenir(
        depot.created_by, EventType.PORTAIL_DEMANDE_CLIENT, f'Fichier reçu : {piece}', document=document,
        objet=objet, phrase=f'{piece} : fichier reçu par votre lien{f", envoyé par {qui}" if qui else ""}.')
