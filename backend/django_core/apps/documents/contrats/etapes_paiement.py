"""Quelle tranche de l'échéancier est due à l'étape d'un acte, et jusqu'à
quel montant (le facturé l'emporte sur le convenu : D-ACTR-6).

Module voisin de ``contenu.py`` : règles pures sur les tranches lues par
``Lecture.vente`` (aucune lecture en base, aucune écriture).
"""
from decimal import Decimal

from . import types as T

#: Les jalons dus APRÈS la réception des travaux : jamais réclamés par le
#: procès-verbal de réception, imprimés « À venir ».
CLES_TRANCHE_TARDIVES = ('reception_definitive', 'liberation_retenue')


def index_reception(tranches):
    """Index de la dernière tranche que le CLIENT doit à la réception des
    travaux : la dernière qui n'est ni un jalon tardif ni la part de
    l'organisme financeur. Toutes tardives : la dernière ; aucune autre que
    celle du financeur (et des tardives) : None."""
    dues = [i for i, t in enumerate(tranches)
            if t['key'] not in CLES_TRANCHE_TARDIVES and not est_tiers(t)]
    if dues:
        return dues[-1]
    return None if any(map(est_tiers, tranches)) else len(tranches) - 1


def est_tiers(tranche):
    """La tranche est réglée par l'organisme financeur, pas par le Client."""
    return tranche.get('payeur') == 'tiers'


def part_reclamee(etats, tranches, exigible):
    """La somme demandée au CLIENT à la réception : ``exigible`` moins la
    part du financeur prise dans le cumul (une tranche du Client la suit).
    Cette part passe « à venir » dans ``etats``."""
    for etat, tranche in zip(etats, tranches):
        if est_tiers(tranche) and etat['statut'] == 'exigible':
            etat['statut'] = 'a_venir'
            exigible -= etat['reste']
    return exigible


def restes_de_reception(contenu, tranches):
    """``{part_financeur}`` : ce que l'organisme financeur doit encore (somme
    non réglée de ses tranches) ; ``{reste_client}`` : ce que le Client doit
    encore (le reste à régler moins cette part). Pose les drapeaux internes
    qui choisissent les phrases du procès-verbal de réception : le Client ne
    doit plus rien (``_prix_regle``), ou rien à la signature mais plus tard
    (``_rien_a_la_signature``). ``contenu._finaliser`` les retire."""
    if contenu['type'] != T.RECEPTION:
        return {}
    part = sum((Decimal(str(ligne.get('reste_ttc') or 0)) for ligne, tranche
                in zip(contenu.get('echeancier') or [], tranches)
                if est_tiers(tranche)), Decimal('0'))
    paiement = contenu['paiement']
    reste = Decimal(str(paiement.get('reste_a_regler') or 0)) - part
    exigible = Decimal(str(paiement.get('exigible_maintenant') or 0))
    contenu['options'].update(
        _part_financeur=part > 0, _prix_regle=reste <= 0,
        _rien_a_la_signature=reste > 0 and exigible <= 0)
    return {'part_financeur': part, 'reste_client': reste}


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
