"""Quelle tranche de l'échéancier est due à l'étape d'un acte, et jusqu'à
quel montant (le facturé l'emporte sur le convenu : D-ACTR-6).

Module voisin de ``contenu.py`` : règles pures sur les tranches lues par
``Lecture.vente`` (aucune lecture en base, aucune écriture).
"""
from decimal import Decimal

#: Les jalons dus APRÈS la réception des travaux : jamais réclamés par le
#: procès-verbal de réception, imprimés « À venir ».
CLES_TRANCHE_TARDIVES = ('reception_definitive', 'liberation_retenue')


def index_reception(tranches):
    """Index de la dernière tranche due à la réception des travaux : la
    dernière qui n'est pas un jalon tardif (toutes tardives : la dernière)."""
    dues = [i for i, t in enumerate(tranches)
            if t['key'] not in CLES_TRANCHE_TARDIVES]
    return dues[-1] if dues else len(tranches) - 1


def poser_cibles_facturees(tranches, plan):
    """Ajoute à chaque tranche convenue ``cible_facturee`` : ce que le client
    doit avoir payé en tout pour l'avoir réglée, le montant FACTURÉ se
    substituant au convenu. Même règle que ``cible_cumul_ttc`` du plan de
    facturation (une tranche en dirhams garde son montant contractuel ; la
    dernière cible est le prix), mais seulement pour une facture ÉMISE qui
    porte elle-même la clé de la tranche : une facture sans clé est rangée
    par le plan sur la première tranche libre, pas forcément la sienne, et
    un brouillon n'est réclamé à personne. Sans telle facture, rien n'est
    posé. Jamais imprimé : seuls l'état et le dû en dépendent."""
    from apps.ventes.utils.echeancier import UNITE_MONTANT
    cles = {f.pk: f.cle_tranche for f, _part in plan.get('factures_parts') or []}
    factures = {
        t['cle']: t['montant_ttc'] for t in plan['tranches']
        if t['statut'] == 'emise' and t['unite'] != UNITE_MONTANT
        and cles.get(t['facture_id']) == t['cle']}
    if not factures:
        return tranches
    prix, cible = tranches[-1]['cible'], Decimal('0')
    for t in tranches:
        cible = min(prix, cible + factures.get(t['cle'], t['montant']))
        t['cible_facturee'] = cible
    tranches[-1]['cible_facturee'] = prix
    return tranches


def cible_due(tranche):
    """Le cumul à payer pour que ``tranche`` soit réglée : le facturé, à
    défaut le convenu."""
    facturee = tranche.get('cible_facturee')
    return tranche['cible'] if facturee is None else facturee


def montants_dus(tranches):
    """La part due de chaque tranche : l'écart entre deux cibles dues (leur
    somme égale le prix), à défaut de facture le montant convenu."""
    sortie, avant = [], Decimal('0')
    for t in tranches:
        cible = cible_due(t)
        sortie.append(t['montant'] if t.get('cible_facturee') is None
                      else cible - avant)
        avant = cible
    return sortie
