"""ASUP5 (D-ASUP-2) — un compte qui a servi ne s'efface pas, il se désactive.

TR-35 : la phrase du refus ne nomme que le travail de la personne (devis, leads,
paiements…) ; le reste (mesures d'usage, jetons, journaux) bloque autant la
suppression, mais n'a pas de nom que lise l'équipe."""
from collections import Counter

from django.contrib.admin.utils import NestedObjects
from django.db import router
from django.db.models import QuerySet

#: Applications dont les objets ont un nom de métier, lisible tel quel ; un nom à
#: parenthèse est une note technique, pas un mot de l'équipe.
METIER = frozenset({
    'achats', 'calepinage', 'compta', 'contrats', 'crm', 'facturation', 'ged',
    'gestion_projet', 'installations', 'sav', 'stock', 'ventes', 'visites'})
TERMES_MAX = 4


def _compter(compte):
    """Objets liés au compte en SET_NULL, PROTECT ou CASCADE (collecteur
    ``NestedObjects``, patron ASTK81), hors relations un-à-un propres au compte
    et hors données de ``taches``, qui suivent le compte (TCH18)."""
    exclus = {type(compte)} | {
        r.related_model for r in type(compte)._meta.related_objects if r.one_to_one}
    collecteur = NestedObjects(using=router.db_for_write(type(compte)))
    collecteur.collect([compte])
    comptes = Counter({('lié à', m): len(o) for m, o in collecteur.model_objs.items()})
    comptes.update(('lié à', type(o)) for o in collecteur.protected)
    for (champ, _valeur), lots in collecteur.field_updates.items():
        role = {'owner': 'propriétaire de', 'created_by': 'auteur de'}.get(champ.name, 'lié à')
        for lot in lots:
            comptes[(role, champ.model)] += (
                lot.count() if isinstance(lot, QuerySet) else len(lot))
    return {
        (role, m): n for (role, m), n in comptes.items()
        if n and m not in exclus and m._meta.app_label != 'taches'}


def refus_de_supprimer(compte):
    """La phrase du refus, ou '' si le compte est vierge."""
    comptes = _compter(compte)
    if not comptes:
        return ''
    termes = [
        f'{role} {n} {m._meta.verbose_name if n == 1 else m._meta.verbose_name_plural}'.lower()
        for (role, m), n in sorted(
            comptes.items(), key=lambda e: (e[0][0], e[0][1]._meta.label))
        if m._meta.app_label in METIER and '(' not in str(m._meta.verbose_name_plural)]
    if len(termes) > TERMES_MAX:
        termes = termes[:TERMES_MAX] + ['et plus encore']
    travail = f" ({', '.join(termes)})" if termes else ''
    return (f"Cette personne a déjà utilisé le logiciel{travail} : son compte ne s'efface "
            "pas, désactivez-le. L'historique garde son nom.")
