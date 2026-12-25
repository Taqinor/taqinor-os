"""Dossier contractuel — ce que le modèle de la société ne porte jamais pour une
LIVRAISON.

Une livraison a deux versions (« reste à régler », « tranche réglée ») et un
seul modèle : le titre, la section et l'article « Paiement » disent l'une OU
l'autre. Repris par l'autre version, le client reconnaîtrait devoir une somme
sur un reçu qui n'en réclame aucune. Même filtre à l'enregistrement du modèle et
à sa lecture (un modèle déjà enregistré avec ces textes)."""
from types import SimpleNamespace

from . import types as T

#: Les sections, et l'article (même clé), propres à une version.
SECTIONS = ('titre', 'paiement')
ARTICLE = 'paiement'


def sans_textes_de_version(surcharges, type_acte, retires=None):
    """``surcharges`` d'un modèle sans les textes propres à une version de la
    livraison ; l'article « Paiement » garde sa place, avec le texte par
    défaut. ``retires`` reçoit le nom de ce qui part. Autre acte : inchangé."""
    if type_acte != T.LIVRAISON or not surcharges:
        return surcharges
    noms = [T.LIBELLES_SECTIONS[s] for s in SECTIONS if surcharges.get(s)]
    sortie = {s: v for s, v in surcharges.items() if s not in SECTIONS}
    if isinstance(sortie.get('articles'), list):
        gardes = [{'cle': ARTICLE}
                  if isinstance(a, dict) and a.get('cle') == ARTICLE else a
                  for a in sortie['articles']]
        if gardes != sortie['articles']:
            noms.append('article « Paiement »')
        sortie['articles'] = gardes
    if retires is not None:
        retires.extend(noms)
    return sortie


def lu(modele, type_acte):
    """Le modèle tel qu'un acte le lit ; la ligne en base n'est pas touchée."""
    if modele is None or type_acte != T.LIVRAISON:
        return modele
    return SimpleNamespace(
        surcharges=sans_textes_de_version(modele.surcharges, type_acte),
        surcharges_ar=sans_textes_de_version(modele.surcharges_ar, type_acte))
