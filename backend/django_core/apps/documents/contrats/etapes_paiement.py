"""Quelle tranche de l'échéancier est due à l'étape d'un acte, et jusqu'à
quel montant (le facturé l'emporte sur le convenu, à l'arrondi près :
D-ACTR-6).

Module voisin de ``contenu.py`` : règles pures sur les tranches lues par
``Lecture.vente`` (aucune lecture en base, aucune écriture).
"""
from decimal import Decimal

from . import types as T

#: Les jalons dus APRÈS la réception des travaux : jamais réclamés par le
#: procès-verbal de réception, imprimés « À venir ».
CLES_TRANCHE_TARDIVES = ('reception_definitive', 'liberation_retenue')

#: D-ACTR-6 — l'écart d'arrondi (DH) admis entre ce que le client doit avoir
#: payé d'après ses factures et l'échéancier imprimé. La décision n'écrit
#: aucune borne : la centaine qui couvre son exemple (96 DH, ACTR12). Au-delà,
#: la facture est PARTIELLE : dire la tranche « Réglée » serait faux.
ECART_D_ARRONDI = Decimal('100')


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
    """La somme demandée au CLIENT à la livraison ou à la réception (la part
    du financeur n'est due qu'à la réception signée) : ``exigible`` moins la
    part du financeur prise dans le cumul (une tranche du Client la suit).
    Cette part passe « à venir » dans ``etats``."""
    for etat, tranche in zip(etats, tranches):
        if est_tiers(tranche) and etat['statut'] == 'exigible':
            etat['statut'] = 'a_venir'
            exigible -= etat['reste']
    return exigible


def cible_client(tranches, i):
    """Ce que le CLIENT doit avoir payé en tout pour avoir réglé la tranche
    ``i`` : sa cible due, moins la part de l'organisme financeur prise dans
    le cumul. Zéro quand la tranche est la sienne et la première."""
    return cible_due(tranches[i]) - sum(
        (du for t, du in zip(tranches[:i + 1], montants_dus(tranches))
         if est_tiers(t)), Decimal('0'))


def restes_de_reception(contenu, tranches):
    """``{part_financeur}`` : ce que l'organisme financeur doit encore (somme
    non réglée de ses tranches) ; ``{reste_client}`` : ce que le Client doit
    encore (le reste à régler moins cette part). Pose les drapeaux internes
    qui choisissent les phrases du procès-verbal de réception : le Client ne
    doit plus rien (``_prix_regle``), ou rien à la signature mais plus tard
    (``_rien_a_la_signature``). ``contenu._finaliser`` les retire."""
    if contenu['type'] == T.LIVRAISON:
        return _restes_apres_livraison(contenu, tranches)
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


def _restes_apres_livraison(contenu, tranches):
    """Le reste du prix après la livraison, partagé par la règle du
    procès-verbal de réception : ce que le Client devra à la réception des
    travaux, puis les jalons tardifs et la part de l'organisme financeur, qui
    n'y sont pas dus. Un échéancier ordinaire n'a rien de tel : l'acte garde
    sa phrase, sauf une dette nulle, qu'il ne fait jamais reconnaître. Sinon ``paiement`` porte
    ``reste_a_la_reception`` et ``reste_plus_tard`` (part du financeur
    comprise), et les drapeaux internes choisissent les phrases."""
    derniere = index_reception(tranches)
    a_la_reception = plus_tard = part = Decimal('0')
    for i, (ligne, tranche) in enumerate(
            zip(contenu.get('echeancier') or [], tranches)):
        if ligne.get('statut') != 'a_venir':
            continue
        reste = Decimal(str(ligne.get('reste_ttc') or 0))
        if est_tiers(tranche):
            part += reste
        elif derniere is None or i > derniere:
            plus_tard += reste
        else:
            a_la_reception += reste
    paiement = contenu['paiement']
    if plus_tard + part <= 0:
        # Échéancier ordinaire : seule une dette nulle change la phrase.
        contenu['options'].update(
            _prix_regle=Decimal(str(paiement.get('reste_a_regler') or 0)) <= 0,
            _rien_a_la_livraison=(
                contenu.get('variante') != T.TRANCHE_REGLEE
                and Decimal(str(paiement.get('exigible_maintenant') or 0)) <= 0))
        return {}
    # Rien d'encaissé ni rien à payer : l'acte ne fait reconnaître aucune dette
    # et ne confirme aucun encaissement.
    dit = ('total_regle' if contenu.get('variante') == T.TRANCHE_REGLEE
           else 'exigible_maintenant')
    paiement.update(reste_a_la_reception=str(a_la_reception),
                    reste_plus_tard=str(plus_tard + part))
    contenu['options'].update(
        _reste_partage=True, _du_a_la_reception=a_la_reception > 0,
        _du_plus_tard=plus_tard > 0, _part_financeur=part > 0,
        _rien_a_la_livraison=Decimal(str(paiement.get(dit) or 0)) <= 0)
    return {'part_financeur': part, 'reste_client': plus_tard,
            'reste_a_la_reception': a_la_reception}


def poser_cibles_facturees(tranches, plan):
    """Ajoute à chaque tranche convenue ``cible_facturee`` : ce que le client
    doit avoir payé en tout pour l'avoir réglée, le montant FACTURÉ se
    substituant au convenu. Même règle que ``cible_cumul_ttc`` du plan de
    facturation (une tranche en dirhams garde son montant contractuel ; la
    dernière cible est le prix), mais seulement pour une facture ÉMISE qui
    porte elle-même la clé de la tranche : une facture sans clé est rangée
    par le plan sur la première tranche libre, pas forcément la sienne, et
    un brouillon n'est réclamé à personne. Sans telle facture, rien n'est
    posé. Jamais imprimé : seuls l'état et le dû en dépendent.

    Seulement pour un écart d'arrondi (``ECART_D_ARRONDI``, sur le cumul) :
    au-delà, la cible reste la convenue. Garde du lot 4 : 32 400 facturés et
    payés pour 48 600 convenus imprimaient « 48 600,00 DH · Réglé »."""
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
        if abs(cible - t['cible']) > ECART_D_ARRONDI:
            cible = t['cible']
        t['cible_facturee'] = cible
    tranches[-1]['cible_facturee'] = prix
    return tranches


def cible_due(tranche):
    """Le cumul à payer pour que ``tranche`` soit réglée : le facturé à un
    arrondi près, sinon le convenu."""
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
