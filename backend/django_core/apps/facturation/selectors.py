"""Selectors du module Facturation (``apps.facturation``).

Point d'entrée des LECTURES cross-app du domaine Facturation (CLAUDE.md : les
autres apps lisent ``facturation`` via ``apps.facturation.selectors`` ou par
string-FK, jamais via ``apps.facturation.models``).

Les lectures cross-app plus anciennes du solde
facture passent par ``apps.ventes.services``/``selectors`` (shims transitoires
ODX17). Ajouter ici une fonction de lecture fine dès qu'une autre app en aura
besoin — jamais un import direct de ``apps.facturation.models`` depuis
l'extérieur.
"""


#: APRF11 (C-APRF-025) — LES relations que lit ``Facture.montant_du`` (et
#: ``montant_paye``, ``total_ttc``, ``montant_exigible``) : lignes de la
#: facture, paiements, ventilations d'avances (+ statut du paiement source),
#: avoirs et notes de débit (+ leurs lignes, dont dépend leur TTC), retenues
#: subies (+ statut du paiement qui les porte). UNE liste, un seul
#: propriétaire.
RELATIONS_MONTANT_DU = (
    'lignes',
    'paiements',
    'affectations_paiement__paiement',
    'avoirs__lignes',
    'notes_debit__lignes',
    'retenues_subies__paiement',
)


def factures_avec_montant_du(qs):
    """APRF11 — ``qs`` (factures) préchargé de tout ce que lit
    ``montant_du`` : le reste dû de N factures coûte le même nombre de
    requêtes que celui de 3 (jamais une requête par facture)."""
    return qs.prefetch_related(*RELATIONS_MONTANT_DU)


def factures_non_annulees_des_devis(company, devis_ids):
    """ACHT1983 — les factures CLIENT de ``company`` émises sur ces devis, les
    annulées exclues (elles ne sont pas un revenu). Une requête, lue par le
    résultat d'un programme de chantiers (``installations``)."""
    from .models import Facture
    return (Facture.objects.filter(devis_id__in=devis_ids, company=company)
            .exclude(statut=Facture.Statut.ANNULEE))


def decompte_facture(facture):
    """L5 Ventes (V-F-05) — de quoi est fait le RESTE À PAYER d'une facture,
    ligne par ligne (Decimal) : ``facture`` + ``notes_debit`` − ``paiements`` −
    ``escomptes`` − ``avances`` − ``retenues_subies`` − ``avoirs`` −
    ``abandons`` − ``retenue_garantie`` − ``ecart`` = ``reste``.

    ``reste`` est ``Facture.montant_exigible`` (ce que la relance réclame) ; la
    retenue de garantie non libérée, due plus tard, est nommée à part. ``ecart``
    dit ce que les lignes n'expliquent pas : positif sur une facture soldée sans
    paiement noté, négatif sur un trop-perçu, 0 sinon. Aucune requête sous
    ``RELATIONS_MONTANT_DU``."""
    from decimal import Decimal

    from .models import Facture, Paiement, decomposition_du
    zero = Decimal('0')
    termes = decomposition_du(facture)
    comptes = [p for p in facture.paiements.all()
               if p.statut not in Paiement.STATUTS_NON_COMPTES]
    paiements = sum((p.montant for p in comptes), zero)
    escomptes = sum((p.escompte_montant or zero for p in comptes), zero)
    soldee = facture.statut in (Facture.Statut.PAYEE, Facture.Statut.ANNULEE)
    reste = zero if soldee else facture.montant_exigible
    lignes = {
        'facture': termes['facture'],
        'notes_debit': termes['notes_debit'],
        'paiements': paiements,
        'escomptes': escomptes,
        'avances': termes['paye'] - paiements - escomptes,
        'retenues_subies': termes['retenues'],
        'avoirs': termes['avoirs'],
        'abandons': termes['abandons'],
        'retenue_garantie': zero if soldee else facture.montant_du - reste,
    }
    credits = sum((v for k, v in lignes.items()
                   if k not in ('facture', 'notes_debit')), zero)
    lignes['ecart'] = (termes['facture'] + termes['notes_debit']
                       - credits - reste)
    return {**lignes, 'reste': reste}


def factures_ouvertes_du_client(client):
    """L5F-059 — les factures OUVERTES (émises ou en retard) d'un client,
    paiements et avoirs préchargés : l'encours et le retard que lit ``crm``
    (``client_credit_warning``, ``credit_hold_check``)."""
    from .models import Facture
    return Facture.objects.filter(
        client=client,
        statut__in=(Facture.Statut.EMISE, Facture.Statut.EN_RETARD),
    ).prefetch_related('paiements', 'avoirs')


def niveaux_de_relance(company):
    """TP-47 — ``[(délai en jours, canal)]`` des niveaux de relance réglés par
    la société, dans l'ordre de la cadence (vide tant qu'aucun n'est posé)."""
    from .models import FollowupLevel
    return list(FollowupLevel.objects.filter(company=company)
                .order_by('ordre', 'delai_jours', 'id')
                .values_list('delai_jours', 'canal'))
