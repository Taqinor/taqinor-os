"""NT-45 — les réglages de départ d'un rôle, posés par l'administrateur.

Ordre de lecture : le choix de la personne, sinon celui de son rôle, sinon le
défaut du type. Rien ici n'écrit dans les choix des personnes.
"""
from .models import DefautNotification
from .reglages import OBLIGATOIRES


def du_role(role_id):
    """``{type: {push, email}}`` posés pour ce rôle."""
    if not role_id:
        return {}
    return {
        d.event_type: {'push': d.push, 'email': d.email}
        for d in DefautNotification.objects.filter(role_id=role_id)}


def defauts_de(user, event_type, poses=None):
    """Les canaux de ``user`` pour ce type avant tout choix de sa part.
    ``poses`` : ``du_role`` déjà lu."""
    from .services import default_prefs_for
    role = getattr(user, 'role_id', None)
    if poses is None:
        poses = {} if not role else {
            d.event_type: {'push': d.push, 'email': d.email}
            for d in DefautNotification.objects.filter(
                role_id=role, event_type=event_type)}
    return {**default_prefs_for(event_type), **poses.get(event_type, {})}


def lignes(company, role):
    """Les réglages d'un rôle, dans la forme de ceux d'une personne."""
    from django.contrib.auth import get_user_model

    from .services import merged_preferences
    poses = du_role(role.pk)
    modele = get_user_model()(company=company, role=role)
    return [{**ligne, 'personnel': ligne['event_type'] in poses}
            for ligne in merged_preferences(modele, choix={})]


def regler(company, role, reglages):
    """Écrit les défauts d'un rôle et rend ce qui a changé, en clair. Revenir
    au défaut du type efface la ligne."""
    from django.db import transaction

    from .services import default_prefs_for
    from .types_evenements import EventType
    libelles, changes = dict(EventType.choices), []
    with transaction.atomic():
        poses = du_role(role.pk)
        for reglage in reglages:
            cle = reglage['event_type']
            if cle in OBLIGATOIRES:
                continue
            base = {c: default_prefs_for(cle)[c] for c in ('push', 'email')}
            avant = poses.get(cle, base)
            apres = base if reglage.get('defaut') else {
                **avant, **{c: reglage[c] for c in base if c in reglage}}
            if apres == avant:
                continue
            DefautNotification.objects.filter(
                role=role, event_type=cle).delete()
            if apres != base:
                DefautNotification.objects.create(
                    company=company, role=role, event_type=cle, **apres)
            changes.append((libelles[cle], avant, apres))
    return changes


def journaliser(user, role, changes):
    """Le journal des paramètres dit qui a changé quoi, ancien → nouveau."""
    from apps.parametres.models_audit import SettingsAuditLog

    def dit(canaux):
        oui = [nom for cle, nom in (('push', 'appareils'), ('email', 'e-mail'))
               if canaux[cle]]
        return ' et '.join(oui) or 'cloche seulement'
    for libelle, avant, apres in changes:
        SettingsAuditLog.log_change(
            company=role.company, user=user, section='notifications',
            field=f'notifications:role:{role.pk}',
            field_label=f'{role.nom} : {libelle}',
            old=dit(avant), new=dit(apres))
