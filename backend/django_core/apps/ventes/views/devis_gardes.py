"""SPL134 — les 3 gardes partagées de ``DevisViewSet`` (déplacement pur
depuis ``views/devis.py``, corps octet-identiques).

Vivent dans leur propre module parce que les mixins d'actions
(``views/devis_*.py``) les appellent et ne peuvent pas importer
``views/devis.py`` (qui importe les mixins en tête : cycle). Leurs imports
function-locaux (``..domain.modifiabilite``, ``..domain.verrou_devis``)
gardent la même profondeur de paquet.

ACAL278 : la règle UNIQUE de ``taux_tva`` / ``remise_globale`` partagée par
``from-layout`` (``devis_calepinage.py``) et ``auto`` (``devis.py``) vit depuis
ATOT21 dans ``domain/bornes.pourcentage_saisi`` (avec son jumeau
``montant_saisi``) ; les vues l'importent de là — aucun ré-export ici.
"""
from rest_framework import status
from rest_framework.response import Response


def _refus_modifiabilite(devis, geste, request=None):
    """QJR516 — la garde d'édition UNIQUE des vues : ``True`` si le geste
    est REFUSÉ sur ce devis (prédicat ``domain/modifiabilite``). L'appelant
    répond alors ``_reponse_non_modifiable`` (409). Lit le statut, ne
    l'écrit jamais (règle #4).

    Passe-outre du directeur (03/12/2026) — avec ``request`` (écritures
    seulement), un gel par statut d'un devis ACTIF franchi par le Directeur
    (en-tête) n'est plus un refus : le geste suit son chemin normal et sa
    trace est écrite à la réponse. Sans ``request`` : la règle de l'équipe."""
    from ..domain.modifiabilite import est_modifiable, passe_outre_edition
    if est_modifiable(devis, geste):
        return False
    return not (request is not None
                and passe_outre_edition(devis, geste, request))


def _reponse_non_modifiable(devis, geste, message_statut=None, request=None,
                            marques=None):
    """QJR516 — la réponse 409 ``{detail, statut, revision_possible}`` d'un
    geste refusé. ``message_statut`` (avec ``%s`` = statut affiché) conserve
    le texte historique d'une garde existante pour un devis ACTIF ; un devis
    remplacé ou archivé reçoit la raison du prédicat. Avec ``request``, le
    refus d'un gel par statut est marqué ``passe_outre`` pour un Directeur.
    ``marques`` (vague 2) : les clés de passe-outre déjà calculées par la
    garde (conception d'un devis figé) — elles remplacent le marquage par
    défaut."""
    from ..domain.modifiabilite import (
        marquer_refus_edition, phrase_du_refus, verdict)
    v = verdict(devis, geste)
    if message_statut and devis.is_active:
        detail = phrase_du_refus(
            devis, message_statut % devis.get_statut_display())
    else:
        detail = v['raison_non_modifiable']
    corps = {'detail': detail, 'statut': devis.statut,
             'revision_possible': v['revision_possible']}
    if marques is not None:
        marque = marques
    elif request is not None:
        marque = marquer_refus_edition(dict(corps), devis, request)
    else:
        marque = corps
    if 'passe_outre' in marque:
        # Clé par clé (littérales) : le contrat des formes (check_api_shapes)
        # lit toujours ce dictionnaire.
        corps['passe_outre'] = marque['passe_outre']
        corps['passe_outre_effet'] = marque.get('passe_outre_effet', '')
    return Response(corps, status=status.HTTP_409_CONFLICT)


def _refus_verrou(devis, request):
    """QJR545 — ``Response`` 409 si ``expected_updated_at`` est fourni et
    diffère du jeton en base ; ``None`` sinon (champ absent ⇒ inchangé)."""
    from ..domain.verrou_devis import verifier_jeton
    charge = verifier_jeton(devis, request.data, request.user)
    if charge is None:
        return None
    return Response(charge, status=status.HTTP_409_CONFLICT)
