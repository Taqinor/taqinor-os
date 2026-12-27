"""ACAL2152 (D-ACAL-377) — les références du profil de départ rangées chez les sociétés, sans majuscules d'insistance.

Seul un texte resté ÉGAL à l'original est réécrit ; un texte retouché par la société n'est pas touché, aucune
valeur ne change. L'original est gardé dans ``textes_d_origine`` : l'empreinte des simulations le lit (aucune ne
devient périmée) et la marche arrière le rend. Rejouable : au second passage, plus rien n'est égal à l'original.
"""
from django.db import migrations, models

SECTION = 'simulation'
#: Les références d'ORIGINE (profil de départ du 23/11 au 21/12/2026), figées ici : corps du texte, puis les
#: adresses qu'il a portées. Le texte rangé est « corps — adresse — lu le 2026-11-23 — valeur publiée, non mesurée ».
ORIGINES = {
    'salissure_mensuelle_pct': ((
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le fondateur le 23/11/2026 '
        '(D-ACAL-82) : salissure de 3 % par an pour un toit raccordé, avec un nettoyage environ deux fois'
        ' par an en plus de la pluie (fréquence non sourcée, à confirmer) ; repères publiés : 3,0 % dans '
        'PVsyst 6.02 (Sandia SAND2013-3880P), 2 % par défaut dans PVWatts v5 (NREL/TP-6A20-62641), 1,95 %'
        ' avec nettoyage mensuel à Benguerir et 5,8 % sans nettoyage sur un site minier marocain (Abraim '
        '2022, Ghennioui 2026, '
        'https://elib.dlr.de/223442/1/Abraim2026online1-s2.0-S2590123026011187-main.pdf)'
    ), (
        'https://www.osti.gov/servlets/purl/1661115',
        'https://elib.dlr.de/189135/',
    )),
    'lid_par_techno': ((
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le fondateur le 23/11/2026 '
        '(D-ACAL-82) : dégradation initiale (LID) de 1,5 % pour le PERC et pour une technologie inconnue,'
        ' de 1 % pour le TOPCon et le HJT ; PVsyst ne propose aucune valeur par défaut et chiffre 1 à 3 %'
        ' (page LID loss), PVEL/Kiwa 2026 mesure des médianes de 0,4 à 0,7 %'
    ), (
        'https://www.pvsyst.com/help/project-design/array-and-system-losses/lid-loss.html',
    )),
    'indisponibilite_forfait_pct': ((
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le fondateur le 23/11/2026 '
        "(D-ACAL-82) : indisponibilité de 2 % de l'énergie annuelle, appliquée quand aucune fenêtre "
        "d'arrêt datée n'est saisie (une fenêtre saisie prime) ; repères publiés : 2 % à 7,3 jours par an"
        ' dans PVsyst 6.02 (Sandia SAND2013-3880P), 3 % dans PVWatts v5, disponibilité médiane de 0,99 et'
        ' P90 de 0,95 sur 1 128 systèmes américains (NREL/TP-5K00-88769) ; aucune donnée sur les coupures'
        ' du réseau marocain'
    ), (
        'https://www.osti.gov/servlets/purl/1661115',
        'https://www.osti.gov/biblio/2318550',
    )),
    'ohmique_dc_conception_pct': ((
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le fondateur le 23/11/2026 '
        '(D-ACAL-82) : pertes de câbles en continu de 1,5 %, valeur de CONCEPTION appliquée tant que les '
        'longueurs réelles des câbles ne sont pas connues (un calcul sur câbles réels prime) ; repères '
        'publiés : 1,5 % de fraction continue globale à STC dans PVsyst 6.02 (SAND2013-3880P), 2 % dans '
        'PVWatts v5 et dans Solargis, 3 % au maximum côté continu dans la norme UTE C 15-712-1 §11.2'
    ), (
        'https://www.osti.gov/servlets/purl/1661115',
        'https://f1atb.fr/wp-content/uploads/2022/10/photovoltaique-norme-UTE-C157-12-1.pdf',
    )),
    'ohmique_ac_conception_pct': ((
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le fondateur le 23/11/2026 '
        '(D-ACAL-82) : pertes de câbles en alternatif de 1 %, valeur de CONCEPTION appliquée tant que la '
        "longueur réelle de la liaison onduleur → tableau général n'est pas connue (un calcul sur câble "
        'réel prime) ; repères publiés : 1 % recommandé et 3 % au maximum côté alternatif dans la norme '
        'UTE C 15-712-1 §11.3, 1 % en basse tension dans Solargis Evaluate'
    ), (
        'https://f1atb.fr/wp-content/uploads/2022/10/photovoltaique-norme-UTE-C157-12-1.pdf',
    )),
}
REECRITURES = (('valeur de départ SUPPOSÉE,', 'valeur de départ supposée,'),
               ('valeur de CONCEPTION appliquée', 'valeur de conception appliquée'))


def textes_d_origine(cle):
    corps, adresses = ORIGINES[cle]
    return ['%s — %s — lu le 2026-11-23 — valeur publiée, non mesurée' % (corps, adresse) for adresse in adresses]


def reecrit(texte):
    for ancien, nouveau in REECRITURES:
        texte = texte.replace(ancien, nouveau)
    return texte


def reecrire(apps, schema_editor):
    for reglages in apps.get_model('calepinage', 'ParametresCalepinage').objects.order_by('pk').iterator():
        section, gardes = dict(getattr(reglages, SECTION) or {}), {}
        for cle in ORIGINES:
            saisie = section.get(cle)
            if isinstance(saisie, dict) and saisie.get('reference') in textes_d_origine(cle):
                gardes[cle] = saisie['reference']
                section[cle] = {**saisie, 'reference': reecrit(saisie['reference'])}
        if gardes:
            origine = dict(reglages.textes_d_origine or {})
            reglages.textes_d_origine = {**origine, SECTION: {**(origine.get(SECTION) or {}), **gardes}}
            setattr(reglages, SECTION, section)
            reglages.save(update_fields=[SECTION, 'textes_d_origine'])


def rendre(apps, schema_editor):
    for reglages in apps.get_model('calepinage', 'ParametresCalepinage').objects.order_by('pk').iterator():
        gardes = (reglages.textes_d_origine or {}).get(SECTION) or {}
        section = dict(getattr(reglages, SECTION) or {})
        for cle, origine in gardes.items():
            saisie = section.get(cle)
            if isinstance(saisie, dict) and saisie.get('reference') == reecrit(origine):
                section[cle] = {**saisie, 'reference': origine}
        if gardes:
            setattr(reglages, SECTION, section)
            reglages.textes_d_origine = {}
            reglages.save(update_fields=[SECTION, 'textes_d_origine'])


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0045_releveterrain_obstacles'),
    ]

    operations = [
        migrations.AddField(
            model_name='parametrescalepinage',
            name='textes_d_origine',
            field=models.JSONField(blank=True, default=dict, editable=False, verbose_name="Textes d'origine"),
        ),
        migrations.RunPython(reecrire, rendre),
    ]
