"""Lot 25 (mesure 7b) — rejoue, À BLANC, la borne basse de tension de ``verdict_panneau_onduleur``.

    python manage.py mesurer_verdicts_demarrage --company <slug|id>

``compatibilites.verdict_panneau_onduleur`` prend comme borne basse de tension de l'onduleur sa tension
de DÉMARRAGE (``ond_v_demarrage_v``) quand la fiche la porte, sinon le bas de la plage MPPT (rejeu R59 —
``5b0b705c4``). Cette règle n'a jamais été rejouée sur le catalogue réel : cette commande donne, pour chaque
couple panneau × onduleur ACTIF (catalogue visible de la société, non archivé — le vivier de l'écran
« Compatibilités »), le verdict actuel, puis combien de couples changeraient de verdict selon :

* « bas MPPT » : la borne basse est TOUJOURS le bas de plage MPPT (le démarrage de la fiche est ignoré) ;
* « 90 V » : l'ancienne règle, le défaut de marché (90 V) quand la fiche est muette sur le démarrage.

Sortie : des COMPTES, puis la liste des couples concernés (désignations du catalogue, jamais un prix).
LECTURE SEULE : le tout tourne dans une transaction annulée, aucune écriture. Les jumeaux
(``solar_design.py``, ``domain/catalogue.py``) ne sont pas touchés.
"""
from collections import Counter

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

#: Les deux comparaisons demandées : nom → ce qu'il advient de la fenêtre de l'onduleur lue sur la fiche.
VARIANTES = ('bas_mppt', 'ancien_90_v')
LIBELLES = {
    'bas_mppt': 'borne basse = bas MPPT, démarrage de la fiche ignoré',
    'ancien_90_v': ('borne basse = 90 V quand la fiche est muette sur le démarrage '
                    '(règle d\'avant R59, retour en arrière)'),
}


def _fenetre_variante(variante, fenetre_actuelle, defaut_v_min):
    """La fenêtre de l'onduleur lue à la façon de ``variante`` (la fiche reste lue par
    ``fenetre_onduleur_pour_produit`` : ``v_min`` absent = fiche muette sur le démarrage)."""
    if variante == 'bas_mppt':
        return {cle: v for cle, v in fenetre_actuelle.items() if cle != 'v_min'}
    if 'v_min' in fenetre_actuelle:
        return fenetre_actuelle
    return dict(fenetre_actuelle, v_min=defaut_v_min)


def mesurer(panneaux, onduleurs):
    """``{'couples': n, 'sans_demarrage': n, 'statuts': {...}, 'variantes': {nom: {...}}}`` — aucune écriture.

    Rejoue ``verdict_panneau_onduleur`` (froid par défaut, comme le catalogue) pour chaque couple, une fois
    avec la règle actuelle, puis une fois par variante : la fenêtre de l'onduleur est substituée le temps de
    l'appel (``compatibilites.fenetre_onduleur_pour_produit``), puis RESTITUÉE."""
    from apps.ventes import compatibilites as cp
    from apps.ventes.solar_design import DEFAULT_INVERTER_WINDOW

    lire = cp.fenetre_onduleur_pour_produit
    defaut = DEFAULT_INVERTER_WINDOW['v_min']
    sans_demarrage = sum(1 for o in onduleurs if 'v_min' not in lire(o))
    actuel = {(id(p), id(o)): cp.verdict_panneau_onduleur(p, o)['statut'] for p in panneaux for o in onduleurs}
    variantes = {}
    try:
        for variante in VARIANTES:
            cp.fenetre_onduleur_pour_produit = (
                lambda produit, _v=variante: _fenetre_variante(_v, lire(produit), defaut))
            changes = []
            for p in panneaux:
                for o in onduleurs:
                    statut = cp.verdict_panneau_onduleur(p, o)['statut']
                    if statut != actuel[(id(p), id(o))]:
                        changes.append({'panneau': getattr(p, 'nom', ''), 'onduleur': getattr(o, 'nom', ''),
                                        'actuel': actuel[(id(p), id(o))], 'variante': statut})
            variantes[variante] = {'libelle': LIBELLES[variante], 'changements': changes}
    finally:
        cp.fenetre_onduleur_pour_produit = lire
    return {'couples': len(actuel), 'sans_demarrage': sans_demarrage,
            'statuts': dict(Counter(actuel.values())), 'variantes': variantes}


class Command(BaseCommand):
    help = ("Mesure À BLANC (lecture seule) : combien de couples panneau × onduleur du catalogue changeraient de "
            "verdict selon la borne basse de tension de l'onduleur : "
            "deux variantes face au verdict actuel (bas MPPT ; 90 V d'avant R59).")

    def add_arguments(self, parser):
        parser.add_argument('--company', required=True, help='société : slug ou identifiant')

    def handle(self, *args, **options):
        from authentication.models import Company
        valeur = str(options['company'])
        societe = (Company.objects.filter(slug=valeur).first()
                   or (Company.objects.filter(pk=valeur).first() if valeur.isdigit() else None))
        if societe is None:
            raise CommandError('Société inconnue : %s' % valeur)

        from apps.ventes import compatibilites as cp
        from apps.ventes.services import catalogue_de_la_societe

        # Lecture seule garantie : aucune écriture n'est faite, et la transaction est annulée quand même.
        with transaction.atomic():
            catalogue = catalogue_de_la_societe(societe)
            panneaux = [p for p in catalogue if cp._famille(p) == cp.FAMILLE_PANNEAU]
            onduleurs = [p for p in catalogue if cp._famille(p) in cp.FAMILLES_ONDULEUR]
            bilan = mesurer(panneaux, onduleurs)
            transaction.set_rollback(True)

        out = self.stdout.write
        out('Catalogue de %s : %d panneau(x) × %d onduleur(s) = %d couple(s) ; %d onduleur(s) sans tension de '
            'démarrage sur la fiche.' % (societe, len(panneaux), len(onduleurs), bilan['couples'],
                                         bilan['sans_demarrage']))
        out('Verdicts actuels : %s' % (', '.join('%s %d' % (k, n) for k, n in sorted(bilan['statuts'].items()))
                                       or 'aucun'))
        for variante in VARIANTES:
            bloc = bilan['variantes'][variante]
            out('')
            out('%s : %d couple(s) changent de verdict.' % (bloc['libelle'], len(bloc['changements'])))
            for c in bloc['changements']:
                out('  - %s × %s : %s -> %s' % (c['panneau'], c['onduleur'], c['actuel'], c['variante']))
