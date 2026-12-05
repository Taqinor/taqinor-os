# Décision fondateur (lot 12, niveau15-a-lire.md) — niveau 15
# (REGLES_POSE_REELLE_2111) pour les devis neufs, ÉLARGIE par D-ACAL-181
# (fondateur, 05/12/2026) : plus de protection des devis envoyés, la bascule au
# niveau 15 relève aussi les devis envoyés, acceptés, refusés et expirés.
#
# Aller : TOUT devis au niveau 14 (brouillon, envoyé, accepté, refusé, expiré)
# monte à 15, SAUF un devis signé électroniquement (une ligne
# ``DevisSignature``, ``related_name='signature'``) : sa preuve de signature
# reste intouchée (D-ACAL-181). Un devis déjà au 15 (ou plus) n'est jamais
# réécrit ; les niveaux 1 à 13 ne le sont pas non plus (D-ACAL-181 : leur
# retrait est un chantier à part). Chaque lot d'identifiants est noté dans une
# table propre à cette migration AVANT d'être monté.
# Retour : SEULS les identifiants notés, toujours au 15 et toujours non signés,
# redescendent à 14 (jamais « tous les 15 » comme le retour de 0159 : un devis
# né au 15 n'est pas touché, un devis signé entre-temps au 15 garde le niveau
# de son PDF signé). La table est ensuite supprimée.

from django.db import migrations, models


#: YOPSB4 — mise à jour par lots (batch) de clés primaires, comme 0142-0159.
TAILLE_LOT = 500
#: Liste des devis montés par l'aller, lue par le retour : la table
#: ``ventes_bascule_regles_15``, nommée en toutes lettres dans chaque requête
#: (SQL littéral, aucune chaîne formatée : bandit B608 / semgrep).

#: Les cinq statuts d'un devis (``Devis.Statut``) : brouillons ET envoyés.
STATUTS_RELEVES = ('brouillon', 'envoye', 'accepte', 'refuse', 'expire')
#: Un devis signé électroniquement n'est jamais relevé (D-ACAL-181).
NON_SIGNE = {'signature__isnull': True}


def _lots_a_monter(Devis):
    """Identifiants au 14 non signés, par lots de ``TAILLE_LOT`` (pagination
    par clé : aucun devis chargé en entier, jamais toute la liste en mémoire)."""
    dernier = 0
    while True:
        lot = list(Devis.objects
                   .filter(pk__gt=dernier, statut__in=STATUTS_RELEVES,
                           regles_calcul=14, **NON_SIGNE)
                   .order_by('pk').values_list('pk', flat=True)[:TAILLE_LOT])
        if not lot:
            return
        yield lot
        dernier = lot[-1]


def devis_au_niveau_15(apps, schema_editor):
    Devis = apps.get_model('ventes', 'Devis')
    schema_editor.execute(
        'CREATE TABLE IF NOT EXISTS ventes_bascule_regles_15 (devis_id bigint PRIMARY KEY)')
    with schema_editor.connection.cursor() as curseur:
        for lot in _lots_a_monter(Devis):
            curseur.executemany(
                'INSERT INTO ventes_bascule_regles_15 (devis_id) VALUES (%s)',
                [(pk,) for pk in lot])
            Devis.objects.filter(pk__in=lot, regles_calcul=14,
                                 **NON_SIGNE).update(regles_calcul=15)


def retour_niveau_14(apps, schema_editor):
    Devis = apps.get_model('ventes', 'Devis')
    with schema_editor.connection.cursor() as curseur:
        curseur.execute('SELECT devis_id FROM ventes_bascule_regles_15 ORDER BY devis_id')
        while True:
            lot = [ligne[0] for ligne in curseur.fetchmany(TAILLE_LOT)]
            if not lot:
                break
            Devis.objects.filter(pk__in=lot, regles_calcul=15,
                                 **NON_SIGNE).update(regles_calcul=14)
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
        migrations.RunPython(devis_au_niveau_15, retour_niveau_14),
    ]
