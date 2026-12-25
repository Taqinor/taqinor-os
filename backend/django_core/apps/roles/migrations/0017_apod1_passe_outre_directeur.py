# APOD1 / D-APOD-1 (fondateur, 04/12/2026 ; construction confirmée le
# 25/12/2026) — passer outre un gel par statut devient un droit dédié
# (``passe_outre_directeur``). Avant, « Voir le journal » faisait le Directeur,
# et tout administrateur pouvait l'octroyer.
#
# Aller : le code est AJOUTÉ en fin de liste au rôle nommé « Directeur » de
# chaque société (un seul par société : unique (société, nom)). Une ligne
# « Directeur » restée ``est_systeme=False`` le reçoit aussi : ``init_roles``
# (relancé à chaque déploiement) la promeut en rôle système et lui donne le
# registre entier ; sans cela un vrai Directeur serait bloqué entre les deux.
# Aucun autre rôle ne le reçoit, même s'il porte « Voir le journal » : c'est la
# décision. Superutilisateur et propriétaire hérité sans rôle fin restent
# Directeur sans ce code (``core.passe_outre.est_directeur``). Idempotente.
#
# Retour : retrait du code de tous les rôles (il n'existait pas avant).

from django.db import migrations

CODE = 'passe_outre_directeur'


def ajouter(apps, schema_editor):
    Role = apps.get_model('roles', 'Role')
    for role in Role.objects.filter(nom='Directeur').iterator():
        avant = role.permissions if isinstance(role.permissions, list) else []
        if CODE in avant:
            continue
        role.permissions = list(avant) + [CODE]
        role.save(update_fields=['permissions'])


def retirer(apps, schema_editor):
    Role = apps.get_model('roles', 'Role')
    for role in Role.objects.all().iterator():
        avant = role.permissions if isinstance(role.permissions, list) else []
        if CODE not in avant:
            continue
        role.permissions = [c for c in avant if c != CODE]
        role.save(update_fields=['permissions'])


class Migration(migrations.Migration):

    dependencies = [
        ('roles', '0016_dacal152_prix_vente_voir'),
    ]

    operations = [
        migrations.RunPython(ajouter, retirer),
    ]
