"""ACAL2152 — les références SUPPOSÉE / CONCEPTION déjà ENREGISTRÉES.

Le profil de départ écrit sa référence DANS les réglages de la société, puis
la simulation la fige dans le résultat : corriger le fichier du profil ne
change rien à ce qui est en base. Seules les chaînes STRICTEMENT égales à un
ancien texte par défaut (les rédactions successives du fichier, gelées
ci-dessous) sont réécrites, et seuls les deux mots d'insistance changent ; une
référence retouchée par l'utilisateur reste telle quelle. Valeur et source ne
sont jamais touchées. Retour arrière : sans effet (rien à remettre en
capitales).
"""
from django.db import migrations

ANCIENNES_REFERENCES = (
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : salissure de 3 % par an pour '
        'un toit raccordé, avec un nettoyage environ deux fois par an en plus '
        'de la pluie (fréquence non sourcée, à confirmer) ; repères publiés : '
        '3,0 % dans PVsyst 6.02 (Sandia SAND2013-3880P), 2 % par défaut dans '
        'PVWatts v5 (NREL/TP-6A20-62641), 1,95 % avec nettoyage mensuel à '
        'Benguerir et 5,8 % sans nettoyage sur un site minier marocain '
        '(Abraim 2022, Ghennioui 2026, '
        'https://elib.dlr.de/223442/1/Abraim2026online1-s2.0-S2590123026011187-main.pdf) '
        '— https://www.osti.gov/servlets/purl/1661115 — lu le 2026-11-23 — '
        'valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : dégradation initiale (LID) de '
        '1,5 % pour le PERC et pour une technologie inconnue, de 1 % pour le '
        'TOPCon et le HJT ; PVsyst ne propose aucune valeur par défaut et '
        'chiffre 1 à 3 % (page LID loss), PVEL/Kiwa 2026 mesure des médianes '
        'de 0,4 à 0,7 % — '
        'https://www.pvsyst.com/help/project-design/array-and-system-losses/lid-loss.html '
        '— lu le 2026-11-23 — valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : indisponibilité de 2 % de '
        "l'énergie annuelle, appliquée quand aucune fenêtre d'arrêt datée "
        "n'est saisie (une fenêtre saisie prime) ; repères publiés : 2 % à "
        '7,3 jours par an dans PVsyst 6.02 (Sandia SAND2013-3880P), 3 % dans '
        'PVWatts v5, disponibilité médiane de 0,99 et P90 de 0,95 sur 1 128 '
        'systèmes américains (NREL/TP-5K00-88769) ; aucune donnée sur les '
        'coupures du réseau marocain — '
        'https://www.osti.gov/servlets/purl/1661115 — lu le 2026-11-23 — '
        'valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : pertes de câbles en continu de '
        '1,5 %, valeur de CONCEPTION appliquée tant que les longueurs réelles '
        'des câbles ne sont pas connues (un calcul sur câbles réels prime) ; '
        'repères publiés : 1,5 % de fraction continue globale à STC dans '
        'PVsyst 6.02 (SAND2013-3880P), 2 % dans PVWatts v5 et dans Solargis, '
        '3 % au maximum côté continu dans la norme UTE C 15-712-1 §11.2 — '
        'https://www.osti.gov/servlets/purl/1661115 — lu le 2026-11-23 — '
        'valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : pertes de câbles en alternatif '
        'de 1 %, valeur de CONCEPTION appliquée tant que la longueur réelle '
        "de la liaison onduleur → tableau général n'est pas connue (un calcul "
        'sur câble réel prime) ; repères publiés : 1 % recommandé et 3 % au '
        'maximum côté alternatif dans la norme UTE C 15-712-1 §11.3, 1 % en '
        'basse tension dans Solargis Evaluate — '
        'https://f1atb.fr/wp-content/uploads/2022/10/photovoltaique-norme-UTE-C157-12-1.pdf '
        '— lu le 2026-11-23 — valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : salissure de 3 % par an pour '
        'un toit raccordé, avec un nettoyage environ deux fois par an en plus '
        'de la pluie (fréquence non sourcée, à confirmer) ; repères publiés : '
        '3,0 % dans PVsyst 6.02 (Sandia SAND2013-3880P), 2 % par défaut dans '
        'PVWatts v5 (NREL/TP-6A20-62641), 1,95 % avec nettoyage mensuel à '
        'Benguerir et 5,8 % sans nettoyage sur un site minier marocain '
        '(Abraim 2022, Ghennioui 2026, '
        'https://elib.dlr.de/223442/1/Abraim2026online1-s2.0-S2590123026011187-main.pdf) '
        '— https://elib.dlr.de/189135/ — lu le 2026-11-23 — valeur publiée, '
        'non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : indisponibilité de 2 % de '
        "l'énergie annuelle, appliquée quand aucune fenêtre d'arrêt datée "
        "n'est saisie (une fenêtre saisie prime) ; repères publiés : 2 % à "
        '7,3 jours par an dans PVsyst 6.02 (Sandia SAND2013-3880P), 3 % dans '
        'PVWatts v5, disponibilité médiane de 0,99 et P90 de 0,95 sur 1 128 '
        'systèmes américains (NREL/TP-5K00-88769) ; aucune donnée sur les '
        'coupures du réseau marocain — https://www.osti.gov/biblio/2318550 — '
        'lu le 2026-11-23 — valeur publiée, non mesurée'
    ),
    (
        'Profil de départ — valeur de départ SUPPOSÉE, acceptée par le '
        'fondateur le 23/11/2026 (D-ACAL-82) : pertes de câbles en continu de '
        '1,5 %, valeur de CONCEPTION appliquée tant que les longueurs réelles '
        'des câbles ne sont pas connues (un calcul sur câbles réels prime) ; '
        'repères publiés : 1,5 % de fraction continue globale à STC dans '
        'PVsyst 6.02 (SAND2013-3880P), 2 % dans PVWatts v5 et dans Solargis, '
        '3 % au maximum côté continu dans la norme UTE C 15-712-1 §11.2 — '
        'https://f1atb.fr/wp-content/uploads/2022/10/photovoltaique-norme-UTE-C157-12-1.pdf '
        '— lu le 2026-11-23 — valeur publiée, non mesurée'
    ),
)

SECTIONS = ('simulation', 'electrique_societe', 'norme_electrique')
MODELES_A_RESULTAT = ('Calepinage', 'CalepinageVariante')


def _sans_insistance(texte):
    return (texte.replace('SUPPOSÉE', 'supposée')
            .replace('CONCEPTION', 'conception'))


REECRITURES = {t: _sans_insistance(t) for t in ANCIENNES_REFERENCES}


def reecrire(donnee):
    """``donnee`` JSON avec chaque ancien texte par défaut réécrit."""
    if isinstance(donnee, str):
        return REECRITURES.get(donnee, donnee)
    if isinstance(donnee, dict):
        return {cle: reecrire(v) for cle, v in donnee.items()}
    if isinstance(donnee, list):
        return [reecrire(v) for v in donnee]
    return donnee


def _reprendre(modele, champs):
    """``update()`` des seules lignes qui changent : les dates de
    modification ne bougent pas."""
    lignes = modele._default_manager.all()
    for ligne in lignes.values('pk', *champs).iterator(chunk_size=100):
        neuf = {c: reecrire(ligne[c]) for c in champs
                if reecrire(ligne[c]) != ligne[c]}
        if neuf:
            modele._default_manager.filter(pk=ligne['pk']).update(**neuf)


def reprendre_les_references(apps, schema_editor):
    _reprendre(apps.get_model('calepinage', 'ParametresCalepinage'),
               SECTIONS)
    # Les résultats rangés (calepinage et variantes) portent la copie figée
    # que l'onglet Pertes affiche ; les versions gelées restent intactes.
    for nom in MODELES_A_RESULTAT:
        _reprendre(apps.get_model('calepinage', nom), ('resultat',))


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0045_releveterrain_obstacles'),
    ]

    operations = [
        migrations.RunPython(reprendre_les_references,
                             migrations.RunPython.noop),
    ]
