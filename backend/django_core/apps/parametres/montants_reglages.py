"""Réglages d'argent de la société : LA liste, et le seul passage qui les
retire à qui n'a pas le droit des montants (``core.texte_libre``).

Une clé d'argent est RETIRÉE de la réponse (jamais mise à ``null`` : un écran
croirait le réglage vide) et, à l'écriture, ignorée puis dite dans
``champs_ignores``."""
from core import audit_registry
from core.texte_libre import noter_ignore, voit_montants_vente

#: ACHT1920 — ce que gagnent les commerciaux et les parrains : à
#: l'administrateur seul (``is_admin_role`` : la règle de l'écran et celle de
#: ``reporting.insights.commissions``), jamais à qui voit seulement les prix.
CHAMPS_COMMISSION = frozenset({'commission_mode', 'commission_valeur', 'referral_reward'})

#: Champs de ``CompanyProfile`` qui disent un prix, une remise, un seuil
#: d'approbation, une commission, une récompense ou une condition de
#: règlement. Tout champ du modèle est classé, argent ou non, par
#: ``tests_montants_reglages.py``.
CHAMPS_ARGENT = CHAMPS_COMMISSION | frozenset({
    'prix_cible_kwc_defaut', 'bande_prix_kwc_ci', 'forfaits_ci',
    'entretien_minimum_mad_kwc_an', 'taux_horaire_sav', 'variante_pct',
    'remise_max_pct', 'discount_approval_threshold',
    'escompte_pct_defaut', 'escompte_jours_defaut',
    'tolerance_ecart_reglement', 'arrondi_caisse',
})

#: Clé d'argent d'une règle d'automatisation exportée : seuil d'approbation
#: (remise en %, montant).
CLES_ARGENT_REGLE = frozenset({'approval_threshold'})


def montants_visibles(requete=None):
    """La requête donnée, à défaut celle du fil en cours, voit-elle les
    montants ? Une vue qui oublie de passer sa requête reste donc masquée ;
    seul un appel hors de toute requête (tâche, commande, schéma) lit tout."""
    if requete is None:
        requete = audit_registry.current_request()
    if requete is None:
        return True
    return voit_montants_vente(getattr(requete, 'user', None))


def cles_reservees(requete=None, cles=CHAMPS_ARGENT):
    """Les ``cles`` que la requête (à défaut celle du fil) n'a pas à lire ni à
    écrire : toutes sans le droit des montants, la commission sans être
    administrateur."""
    if not montants_visibles(requete):
        return frozenset(cles)
    requete = requete or audit_registry.current_request()
    if requete is None or getattr(getattr(requete, 'user', None), 'is_admin_role', False):
        return frozenset()
    return CHAMPS_COMMISSION & frozenset(cles)


def retirer(donnees, requete=None, cles=CHAMPS_ARGENT):
    """LECTURE — ``donnees`` sans ses clés d'argent si le lecteur n'y a pas droit."""
    for cle in cles_reservees(requete, cles):
        donnees.pop(cle, None)
    return donnees


def ecarter(donnees, requete=None, cles=CHAMPS_ARGENT, objet=None):
    """ÉCRITURE — copie de ``donnees`` sans les clés d'argent envoyées par un
    compte sans le droit ; chacune est notée pour la réponse et le journal."""
    envoyees = sorted(cle for cle in cles_reservees(requete, cles) if cle in donnees)
    if not envoyees:
        return donnees
    donnees = donnees.copy()
    for cle in envoyees:
        donnees.pop(cle)
        noter_ignore(cle, objet, requete)
    return donnees
