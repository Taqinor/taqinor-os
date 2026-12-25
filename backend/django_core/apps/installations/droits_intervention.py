"""ACHT1529 (décision de Reda du 24/12/2026) — valider, annuler et redater une
intervention sont réservés au bureau (responsable et Directeur). UNE règle,
lue par la garde serveur (``views/intervention_liens``), par la synchro terrain
et par les clés de droit servies aux écrans (``peut_valider``,
``peut_annuler``, ``peut_redater``, et ``peut_partager_rapport`` : créer ou
couper le lien public du compte-rendu, P47-07), pour que l'écran retire un
bouton sans deviner. Le Technicien garde : arriver, cocher, relever, photographier, noter,
terminer sa journée."""
from .permissions import peut_modifier_la_fiche

MESSAGE_RESERVE_AU_BUREAU = (
    "Valider, annuler, supprimer ou changer la date d'une intervention est réservé "
    "au bureau : demandez à votre responsable ou au Directeur. Sur le terrain, "
    "vous changez son statut jusqu'à « Terminée ».")
MESSAGE_COMPTE_RENDU_AU_BUREAU = (
    "Le compte rendu est réservé au bureau : demandez à votre responsable ou au "
    "Directeur. Sur le terrain, écrivez une note sur l'intervention.")
_DEMANDEZ = "est réservé au bureau : demandez à votre responsable ou au Directeur."
#: ACHT1979 — la phrase du refus pour chaque geste essayé.
GESTES_AU_BUREAU = {
    'valider': f"Valider une intervention {_DEMANDEZ} Sur le terrain, vous changez "
               "son statut jusqu'à « Terminée ».",
    'redater': f"Changer la date d'une intervention {_DEMANDEZ}",
    'modifier': f"Modifier une intervention {_DEMANDEZ}",
    'annuler': f"Annuler une intervention {_DEMANDEZ}",
    'supprimer': "Supprimer une intervention est réservé au Directeur : demandez au Directeur.",
    'creer': f"Créer ou planifier une intervention {_DEMANDEZ}",
}
#: Les actions du viewset qui sont, à elles seules, un geste.
_GESTE_DE_L_ACTION = {'annuler': 'annuler', 'destroy': 'supprimer', 'create': 'creer',
                      'confirmer_rdv': 'redater', 'replanifier_en_masse': 'redater'}
CLES = ('peut_valider', 'peut_annuler', 'peut_redater', 'peut_partager_rapport')


def gere_les_interventions(user):
    """Le compte fait les gestes du bureau sur une intervention : jamais le
    rôle Technicien, et il faut écrire dans le module (``intervention_gerer``)."""
    from core.permissions import _user_has_or_legacy
    return bool(user is not None and peut_modifier_la_fiche(user)
                and getattr(user, 'is_responsable', False)
                and _user_has_or_legacy(user, 'intervention_gerer'))


def droits_intervention(user):
    """Les clés ``CLES`` du compte (ne dépendent que du compte : aucune requête
    par ligne)."""
    return dict.fromkeys(CLES, gere_les_interventions(user))


def message_du_refus(champs=(), action=None):
    """P48-04, ACHT1979 — la phrase d'un refus au rôle Technicien : le geste de
    l'``action``, sinon chaque geste que portent les ``champs`` envoyés (le corps
    de la modification). Un statut du terrain envoyé avec ne se nomme pas."""
    if action in _GESTE_DE_L_ACTION:
        return GESTES_AU_BUREAU[_GESTE_DE_L_ACTION[action]]
    statut = champs.get('statut') if hasattr(champs, 'get') else None
    champs = set(champs)
    phrases = [MESSAGE_COMPTE_RENDU_AU_BUREAU] if 'compte_rendu' in champs else []
    for geste, essaye in (('valider', statut == 'validee'),
                          ('redater', 'date_prevue' in champs),
                          ('modifier', champs - {'compte_rendu', 'statut', 'date_prevue'})):
        if essaye:
            phrases.append(GESTES_AU_BUREAU[geste])
    return ' '.join(phrases) or MESSAGE_RESERVE_AU_BUREAU


def refus_de_role(message):
    """Le corps d'un 403 de rôle : la phrase, et le code machine que la grille
    des rôles attend de TOUT refus de droit (``droit_manquant``)."""
    from apps.roles.permissions import CODE_DROIT_MANQUANT
    return {'detail': message, 'code': CODE_DROIT_MANQUANT}


MESSAGE_PLANIFIER_AU_BUREAU = GESTES_AU_BUREAU['creer']


class PlanifierAuBureau:
    """Permission DRF — refuse au rôle Technicien un geste qui CRÉE des
    interventions (récurrence, chaîne standard) ; sans effet pour tout autre
    compte. Même règle que la fiche (``peut_modifier_la_fiche``)."""

    message = {'detail': MESSAGE_PLANIFIER_AU_BUREAU, 'code': 'droit_manquant'}

    def has_permission(self, request, view):
        return peut_modifier_la_fiche(getattr(request, 'user', None))

    def has_object_permission(self, request, view, obj):
        return True


class EquipesAuBureau(PlanifierAuBureau):
    """Critique tour 4 (ACHT1529) — créer, modifier ou supprimer une ÉQUIPE de
    pose est un geste du bureau (se nommer chef ouvrirait les chantiers des
    membres)."""

    message = {'detail': "Seul le bureau crée, modifie ou supprime une équipe "
                         "de pose.", 'code': 'droit_manquant'}


def refuser_pose_au_technicien(user, type_intervention):
    """Critique tour 3 — une POSE née d'un ticket SAV : jamais par le rôle
    Technicien (403 ``droit_manquant``). Un dépannage reste son geste."""
    if (type_intervention == 'pose' and user is not None
            and not peut_modifier_la_fiche(user)):
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied(refus_de_role(MESSAGE_PLANIFIER_AU_BUREAU))


MESSAGE_AGENDA_RESERVE_AU_BUREAU = (
    "Changer la date d'une pose, d'une mise en service ou d'une intervention "
    "depuis l'agenda est réservé au bureau : demandez à votre responsable ou "
    "au Directeur. Vous gardez la lecture de l'agenda.")
#: Les types d'évènement de l'agenda qui planifient un chantier.
TYPES_AGENDA_DU_BUREAU = frozenset({'pose', 'mise_en_service', 'intervention'})


def peut_redater_par_l_agenda(user):
    """ACHT1529 étendue à l'agenda (choix de l'orchestrateur, 24/12/2026 :
    « planifier est un geste du bureau » l'emporte sur ASEC11) — le rôle
    Technicien ne redate par glisser-déposer ni pose, ni mise en service, ni
    intervention (``TYPES_AGENDA_DU_BUREAU``) ; il garde la lecture. Les
    autres rôles gardent leurs droits d'avant."""
    return peut_modifier_la_fiche(user)
