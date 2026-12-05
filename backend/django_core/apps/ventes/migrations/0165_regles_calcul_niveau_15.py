# Décision fondateur (lot 12, niveau15-a-lire.md) — niveau 15
# (REGLES_POSE_REELLE_2111) pour les devis NEUFS. Règle absolue : un devis
# déjà envoyé garde exactement ce que le client a reçu, il reste à son niveau.
#
# Aller : SEULS les brouillons jamais envoyés (``date_envoi`` nul) au niveau 14
# montent à 15. Leurs identifiants sont notés AVANT toute écriture, dans une
# table propre à cette migration.
# Retour : SEULS les identifiants notés, encore brouillons jamais envoyés et
# toujours au 15, redescendent à 14 (pas « tous les 15 » comme le retour de
# 0159 : un devis envoyé au 15 entre-temps garde ce que le client a reçu, un
# devis né au 15 n'est pas touché). La table est ensuite supprimée.

from django.db import migrations, models


#: YOPSB4 — mise à jour par lots (batch) de clés primaires, comme 0142-0159.
TAILLE_LOT = 500
#: Liste des devis montés par l'aller, lue par le retour : la table
#: ``ventes_bascule_regles_15``, nommée en toutes lettres dans chaque requête
#: (SQL littéral, aucune chaîne formatée : bandit B608 / semgrep).

BROUILLON_JAMAIS_ENVOYE = {'statut': 'brouillon', 'date_envoi__isnull': True}


def _lots(ids):
    for debut in range(0, len(ids), TAILLE_LOT):
        yield ids[debut:debut + TAILLE_LOT]


def brouillons_au_niveau_15(apps, schema_editor):
    Devis = apps.get_model('ventes', 'Devis')
    ids = list(Devis.objects
               .filter(**BROUILLON_JAMAIS_ENVOYE, regles_calcul=14)
               .order_by('pk').values_list('pk', flat=True))
    schema_editor.execute(
        'CREATE TABLE IF NOT EXISTS ventes_bascule_regles_15 (devis_id bigint PRIMARY KEY)')
    with schema_editor.connection.cursor() as curseur:
        for lot in _lots(ids):
            curseur.executemany(
                'INSERT INTO ventes_bascule_regles_15 (devis_id) VALUES (%s)',
                [(pk,) for pk in lot])
    for lot in _lots(ids):
        Devis.objects.filter(pk__in=lot, **BROUILLON_JAMAIS_ENVOYE,
                             regles_calcul=14).update(regles_calcul=15)


def retour_niveau_14(apps, schema_editor):
    Devis = apps.get_model('ventes', 'Devis')
    with schema_editor.connection.cursor() as curseur:
        curseur.execute('SELECT devis_id FROM ventes_bascule_regles_15 ORDER BY devis_id')
        ids = [ligne[0] for ligne in curseur.fetchall()]
    for lot in _lots(ids):
        Devis.objects.filter(pk__in=lot, **BROUILLON_JAMAIS_ENVOYE,
                             regles_calcul=15).update(regles_calcul=14)
    schema_editor.execute('DROP TABLE IF EXISTS ventes_bascule_regles_15')


class Migration(migrations.Migration):

    dependencies = [
        ('ventes', '0164_acal1217_pdf_historique_lot10'),
    ]

    operations = [
        migrations.AlterField(
            model_name='devis',
            name='regles_calcul',
            field=models.PositiveSmallIntegerField(default=15),
        ),
        migrations.RunPython(brouillons_au_niveau_15, retour_niveau_14),
    ]
