"""Tour 2 du Planning (G1) — une pose ne se place ni ne se déplace sur une
équipe déclarée ABSENTE ce jour-là.

UNE garde pour tous les chemins qui datent ou déplacent une pose : création et
modification d'une intervention (``InterventionSerializer``), et le service
unique de report ``services.replanifier`` (confirmation de rendez-vous,
replanification en masse, « planifie la pose » de l'assistant). Même lecture
que le Planning (``planning_semaine.lire_indisponibilites`` : jour où TOUTE
l'équipe est absente, celui que l'écran hachure).

Refus : 409 rangé sous ``date_prevue``, en mots clairs (équipe, date, motif).
Un Directeur passe outre par le mécanisme commun (``core/passe_outre.py``) ;
son passe-outre est inscrit au journal APRÈS l'écriture réussie
(``tracer``)."""
EFFET = ("La pose sera placée ce jour-là malgré l'absence de l'équipe ; ce "
         "sera inscrit à l'historique.")


def absence_de_l_equipe(company, equipe, jour):
    """L'absence de TOUTE ``equipe`` le ``jour`` (``{'phrase', 'libelle',
    'jusquau', ...}``, forme du Planning), ou None."""
    if company is None or equipe is None or jour is None:
        return None
    from .planning_semaine import lire_indisponibilites
    _lignes, pleins = lire_indisponibilites(company, [equipe], jour, jour)
    return pleins.get(equipe.id, {}).get(jour)


def raison_pose_equipe_absente(company, type_intervention, equipe, jour):
    """La phrase du refus, ou None quand rien ne s'y oppose (pas une pose, pas
    de date, pas d'équipe, équipe présente)."""
    from .models import Intervention
    if type_intervention != Intervention.Type.POSE:
        return None
    absence = absence_de_l_equipe(company, equipe, jour)
    if absence is None:
        return None
    jusquau = absence.get('jusquau')
    duree = (f" (jusqu'au {jusquau:%d/%m/%Y} inclus)"
             if jusquau and jusquau != jour else '')
    return (f"Pose refusée le {jour:%d/%m/%Y} : {absence['phrase']}{duree}. "
            "Choisissez une autre date ou une autre équipe.")


def garder_pose(company, type_intervention, equipe, jour, request=None):
    """Lève le 409 (marqué passable outre pour un Directeur) quand la pose
    tomberait sur une absence de son équipe. Rend le GESTE à inscrire au
    journal quand un Directeur passe outre, sinon None."""
    from core import passe_outre
    raison = raison_pose_equipe_absente(company, type_intervention, equipe, jour)
    if raison is None:
        return None
    if not passe_outre.accorde(request):
        raise passe_outre.refus({'date_prevue': [raison]}, request, effet=EFFET)
    return (f"Pose placée le {jour:%d/%m/%Y} sur {equipe.nom}, déclarée "
            "absente ce jour-là")


def garder_report(intervention, jour, request=None):
    """La garde pour une intervention existante déplacée au ``jour``."""
    return garder_pose(
        getattr(intervention, 'company', None), intervention.type_intervention,
        getattr(intervention, 'equipe_ref', None), jour, request)


def tracer(intervention, geste, request=None):
    """Inscrit le passe-outre (journal d'activité + historique de
    l'intervention) ; ne fait rien sans ``geste``."""
    if not geste:
        return
    from core import passe_outre

    from . import intervention_activity
    passe_outre.tracer(intervention, geste, request=request)
    acteur = getattr(request, 'user', None) or passe_outre._utilisateur(request)
    intervention_activity.log_note(
        intervention, acteur, f'{passe_outre.PREFIXE_JOURNAL} : {geste}.')


class PoseEquipePresenteMixin:
    """Branche la garde sur ``InterventionSerializer`` (création et PATCH) :
    contrôlée dès qu'une pose reçoit ou change sa date, son équipe ou son
    type ; le passe-outre d'un Directeur est inscrit après l'enregistrement."""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        avant = self.instance
        champs = ('type_intervention', 'equipe_ref', 'date_prevue')
        apres = {c: attrs.get(c, getattr(avant, c, None)) for c in champs}
        if avant is not None and all(
                apres[c] == getattr(avant, c, None) for c in champs):
            return attrs
        request = self.context.get('request')
        company = (getattr(avant, 'company', None)
                   or getattr(getattr(request, 'user', None), 'company', None))
        self._geste_absence = garder_pose(
            company, apres['type_intervention'], apres['equipe_ref'],
            apres['date_prevue'], request)
        return attrs

    def save(self, **kwargs):
        intervention = super().save(**kwargs)
        tracer(intervention, getattr(self, '_geste_absence', None),
               self.context.get('request'))
        self._geste_absence = None
        return intervention
