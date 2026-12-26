# Magasin (fondateur, 26/12/2026) — « Sortir du stock est réservé au magasin ».
#
# Aller : ``stock_magasin`` est AJOUTÉ en fin de liste à tout rôle qui porte
# ``stock_mouvement`` (rôles personnalisés compris : aucun accès perdu), sauf le
# rôle système « Technicien », qui charge et rend SON chantier. Idempotente. Le
# rôle « Magasinier » lui-même est semé par ``init_roles``, relancé à chaque
# déploiement, comme tous les rôles système.
#
# Retour : le code est retiré de tous les rôles (il n'existait pas avant) ; le
# rôle système « Magasinier » est supprimé s'il n'a aucun compte, gardé sinon.

from django.db import migrations

CODE = 'stock_magasin'
DEJA = 'stock_mouvement'


def ajouter(apps, schema_editor):
    Role = apps.get_model('roles', 'Role')
    for role in Role.objects.exclude(nom='Technicien', est_systeme=True).iterator():
        avant = role.permissions if isinstance(role.permissions, list) else []
        if DEJA not in avant or CODE in avant:
            continue
        role.permissions = list(avant) + [CODE]
        role.save(update_fields=['permissions'])


def retirer(apps, schema_editor):
    Role = apps.get_model('roles', 'Role')
    for role in Role.objects.filter(nom='Magasinier', est_systeme=True):
        if not (role.users.exists() or role.appartenances.exists()):
            role.delete()
    for role in Role.objects.all().iterator():
        avant = role.permissions if isinstance(role.permissions, list) else []
        if CODE not in avant:
            continue
        role.permissions = [c for c in avant if c != CODE]
        role.save(update_fields=['permissions'])


class Migration(migrations.Migration):

    dependencies = [
        ('roles', '0017_apod1_passe_outre_directeur'),
        ('authentication', '0036_apfs66_appartenance_role'),
    ]

    operations = [
        migrations.RunPython(ajouter, retirer),
    ]
