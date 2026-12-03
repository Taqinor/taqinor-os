"""Passe-outre du directeur (règle fondateur du 03/12/2026) — supprimer une
facture À TOUT STATUT, avec ce qui en dépend STRICTEMENT.

Reda : « i want to be able to do everything, and even supress a bill ». Pour
l'équipe, rien ne change : seul un brouillon « BROUILLON-<id> » sans argent se
supprime (``FactureViewSet.perform_destroy``). Le Directeur, sur son « Passer
outre », supprime la facture et ce qui ne vit que par elle.

Relations qui pointent sur ``Facture`` (inventaire ``_meta``, 03/12/2026) et ce
que la suppression en fait :

* SUPPRIMÉES AVEC ELLE (elles ne vivent que par elle) :
  ``Paiement.facture`` (PROTECT → supprimés d'abord, tous statuts),
  ``Avoir.facture`` (PROTECT → supprimés, lignes comprises ; avoirs de note
  de débit compris), ``NoteDebit.facture`` (PROTECT → supprimées après leurs
  avoirs), l'avance de TROP-PERÇU née d'un de ses avoirs
  (``crediter_trop_percu_en_avance`` : un ``Paiement`` sans facture, même
  référence que l'avoir), ``FacturePenalite.facture_penalite`` (PROTECT : la
  liaison qui fait d'elle LA facture de pénalités d'une autre — supprimée, le
  niveau est libéré comme à l'annulation) ; et en CASCADE : lignes, relances,
  e-mails, liens de partage, chatter, sources, retenues subies, abandons de
  créance, promesses de paiement, liens de paiement, ventilations reçues.
* DÉTACHÉES (elles appartiennent à quelqu'un d'autre) : l'avance du client
  ventilée sur elle (``AffectationPaiement`` en CASCADE, puis l'avance
  redérivée — elle retrouve son disponible) ; ``FacturePenalite.
  facture_origine`` (CASCADE : la liaison part, la facture de pénalités, une
  AUTRE facture, reste) ; ``stock.DeclarationConsommation.facture``
  (SET_NULL : sa ``document_reference`` reste) ; côté paiement, retenue /
  lien de paiement / tentative de débit par mandat (SET_NULL).
* BLOQUANTES, jamais passées outre (ce ne sont pas des gels par statut) :
  un paiement porté par une REMISE D'ENCAISSEMENT (bordereau d'un autre
  document, qui regroupe d'autres encaissements), une intention de paiement du
  PORTAIL client (``portail.PaiementFacturePortail``, PROTECT, aucun service
  du portail pour la détacher), une avance de trop-perçu déjà UTILISÉE sur une
  autre facture. Chacune a sa phrase.

Effets partagés avec l'annulation : le stock sorti à l'émission est rendu
(ASTK262, même service — les abonnés de ``facture_annulee`` le supposent) ;
``facture_annulee`` est émis par la vue après la suppression, comme pour un
brouillon. Le journal comptable n'a rien à défaire : l'app ``compta`` est
parquée (aucune écriture générée), aucun verrou de période ne s'applique à la
suppression. Le journal d'audit (``AuditLog``) garde ses lignes.
"""
import re
from decimal import Decimal

from django.db.models import ProtectedError

from core.conflit_etat import ConflitEtat

_SUFFIXE = re.compile(r'-(\d+)$')

#: Les quatre refus de l'équipe, mot pour mot (``perform_destroy``).
REFUS_NON_BROUILLON = {'detail': (
    'Seule une facture brouillon peut être supprimée. Une facture '
    'émise, en retard ou payée s\'ANNULE (elle porte un numéro '
    'légal et, le cas échéant, des encaissements).'
)}
REFUS_PAIEMENT = {'detail': (
    'Cette facture porte au moins un paiement : la supprimer '
    'effacerait des encaissements réels. Annulez-la ou rejetez '
    'd\'abord ses paiements.'
)}
REFUS_PROTEGEE = {'detail': (
    'Suppression impossible : cette facture est référencée par un '
    'avoir, une note de débit ou un paiement du portail client. '
    'Annulez-la plutôt que de la supprimer.'
)}


def refus_reference_legale(facture):
    """VNT14 — le refus « numéro légal », mot pour mot."""
    return {'code': 'reference_legale', 'detail': (
        f'Cette facture porte le numéro {facture.reference} : '
        'annulez-la (un numéro légal ne se supprime jamais).')}


def a_des_dependances_protegees(facture):
    """Ce qui faisait lever ``ProtectedError`` à ``facture.delete()`` (hors
    paiements, gardés avant) : avoir, note de débit, liaison de pénalités,
    intention de paiement du portail."""
    return (facture.avoirs.exists() or facture.notes_debit.exists()
            or facture.liaisons_penalite_source.exists()
            or facture.paiements_portail.exists())


def _mad(montant):
    from core.formats_fr import formater_montant
    return formater_montant(Decimal(str(montant or 0)), devise='MAD',
                            espace=' ')


def _compte(n, singulier, pluriel):
    return f'{n} {singulier if n == 1 else pluriel}'


def phrase_numero(facture):
    """Ce que devient le numéro de la facture supprimée — la vérité de
    ``numeroter_a_l_emission`` (``create_numbered`` → ``core.numbering.
    next_reference``) : le prochain numéro est le PLUS HAUT UTILISÉ + 1 du seau
    de la période courante, sans compteur persistant (``monotonic=False``).
    Libéré, le plus haut numéro du seau courant est donc REPRIS ; tout autre
    numéro (plus bas, ou d'une période passée) laisse un trou."""
    from core.numbering import est_reference_provisoire, next_reference
    from apps.ventes.utils.company_settings import numbering_config
    reference = facture.reference or ''
    if est_reference_provisoire(reference):
        return "Elle n'a pas de numéro légal : la numérotation n'est pas touchée."
    modele = type(facture)
    cfg = numbering_config(facture.company, 'facture')
    seau = next_reference(
        modele, cfg['prefix'], facture.company, padding=cfg['padding'],
        period=cfg['period']).rsplit('-', 1)[0]
    trouve = _SUFFIXE.search(reference)
    try:
        largeur = max(1, int(cfg['padding']))
    except (TypeError, ValueError):
        largeur = 4
    if trouve and reference == f'{seau}-{int(trouve.group(1)):0{largeur}d}':
        numero = int(trouve.group(1))
        autres = 0
        for ref in (modele.objects.filter(
                company=facture.company, reference__startswith=seau)
                .exclude(pk=facture.pk).values_list('reference', flat=True)):
            suffixe = _SUFFIXE.search(ref or '')
            if suffixe:
                autres = max(autres, int(suffixe.group(1)))
        if numero == autres + 1:
            return (f'Son numéro {reference} sera repris par la prochaine '
                    'facture émise.')
        if numero > autres:
            return (f'Son numéro {reference} redeviendra libre : la '
                    'numérotation le réattribuera à une prochaine facture de '
                    'la même période.')
    return (f'Son numéro {reference} ne sera réattribué à aucune facture : '
            'il laissera un trou dans la numérotation.')


def inventaire(facture):
    """Ce qui part avec la facture, ce qui est détaché, ce qui est rendu."""
    from apps.facturation.models import Paiement
    from apps.ventes.domain.annulation_facture import stock_a_rendre_de_la_vente
    paiements = list(facture.paiements.all())
    comptes = [p for p in paiements
               if p.statut not in Paiement.STATUTS_NON_COMPTES]
    avoirs = list(facture.avoirs.all())
    avances_nees = []
    for avoir in avoirs:
        avances_nees += list(Paiement.objects.filter(
            company_id=facture.company_id, facture__isnull=True,
            reference=avoir.reference,
            note__startswith=f'Trop-perçu après avoir {avoir.reference}'))
    affectations = [a for a in facture.affectations_paiement.select_related(
        'paiement') if a.paiement.statut not in Paiement.STATUTS_NON_COMPTES]
    return {
        'paiements': paiements,
        'montant_paiements': sum((p.montant for p in comptes), Decimal('0')),
        'avoirs': avoirs,
        'notes_debit': list(facture.notes_debit.all()),
        'avances_nees': avances_nees,
        'affectations': affectations,
        'penalites_conservees': [
            liaison.facture_penalite for liaison in
            facture.liaisons_penalite.select_related('facture_penalite')],
        'stock': stock_a_rendre_de_la_vente(facture, facture.statut),
    }


def blocage(facture, inv):
    """Le refus qu'aucun passe-outre ne lève (``None`` sinon) — dit au
    Directeur AVANT de lui proposer « Passer outre » sur une impasse."""
    for paiement in inv['paiements'] + inv['avances_nees']:
        ligne = paiement.lignes_remise_encaissement.select_related(
            'remise').first()
        if ligne is not None:
            remise = ligne.remise.reference or f'#{ligne.remise_id}'
            return {'detail': (
                f'Le paiement de {_mad(paiement.montant)} du '
                f'{paiement.date_paiement:%d/%m/%Y} figure sur la remise '
                f"d'encaissement {remise} : retirez-le d'abord de cette remise.")}
    if facture.paiements_portail.exists():
        return {'detail': (
            'Cette facture porte un paiement du portail client : elle ne peut '
            'pas être supprimée. Annulez-la plutôt.')}
    for avance in inv['avances_nees']:
        if avance.affectations.exists():
            return {'detail': (
                f"L'avance née de l'avoir {avance.reference} a été utilisée "
                'sur une autre facture : défaites cet usage avant de supprimer '
                'la facture.')}
    return None


def effet(facture, inv):
    """La conséquence du passe-outre, annoncée au Directeur avant son oui."""
    partis = []
    if inv['paiements']:
        partis.append(_compte(len(inv['paiements']), 'paiement', 'paiements')
                      + f" ({_mad(inv['montant_paiements'])})")
    if inv['avoirs']:
        partis.append(_compte(len(inv['avoirs']), 'avoir', 'avoirs'))
    if inv['notes_debit']:
        partis.append(_compte(len(inv['notes_debit']), 'note de débit',
                              'notes de débit'))
    if inv['avances_nees']:
        partis.append(_compte(len(inv['avances_nees']),
                              'avance de trop-perçu née de ses avoirs',
                              'avances de trop-perçu nées de ses avoirs'))
    phrases = []
    if partis:
        liste = (partis[0] if len(partis) == 1
                 else ', '.join(partis[:-1]) + ' et ' + partis[-1])
        seul = len(partis) == 1 and liste.startswith('1 ')
        if seul and inv['notes_debit']:
            verbe = 'sera supprimée'
        elif seul:
            verbe = 'sera supprimé'
        elif len(partis) == 1 and inv['notes_debit']:
            verbe = 'seront supprimées'
        else:
            verbe = 'seront supprimés'
        phrases.append(f'{liste} {verbe} avec elle.')
    if inv['affectations']:
        total = sum((a.montant for a in inv['affectations']), Decimal('0'))
        phrases.append(f'Les avances du client ventilées sur elle '
                       f'({_mad(total)}) redeviennent disponibles.')
    for penalite in inv['penalites_conservees']:
        phrases.append(f'Sa facture de pénalités {penalite.reference} est '
                       'conservée.')
    if inv['stock']:
        phrases.append(f'Le stock sorti pour la vente {facture.devis.reference} '
                       'y est rendu.')
    phrases.append(phrase_numero(facture))
    return ' '.join(phrases)


def changements(facture, inv):
    """Les ``changes`` de la ligne de journal (``{field, old, new}``)."""
    lignes = [
        {'field': 'reference', 'old': facture.reference, 'new': None},
        {'field': 'statut', 'old': facture.statut, 'new': None},
        {'field': 'total_ttc', 'old': f'{Decimal(str(facture.total_ttc)):.2f}',
         'new': None},
    ]
    if inv['paiements']:
        lignes.append({'field': 'paiements', 'new': 'supprimés', 'old': (
            f"{len(inv['paiements'])} ({inv['montant_paiements']:.2f} MAD)")})
    for cle in ('avoirs', 'notes_debit', 'avances_nees'):
        if inv[cle]:
            lignes.append({'field': cle, 'new': 'supprimés', 'old': ', '.join(
                str(d.reference or d.pk) for d in inv[cle])})
    if inv['affectations']:
        lignes.append({'field': 'affectations', 'new': 'détachées', 'old': ', '.join(
            f'{a.paiement_id}:{a.montant:.2f}' for a in inv['affectations'])})
    lignes.append({'field': 'numerotation', 'old': facture.reference,
                   'new': phrase_numero(facture)})
    return lignes


def supprimer(facture, inv, *, user, statut_avant):
    """Supprime ``facture`` (relue sous verrou par l'appelant) avec ce qui en
    dépend. Les dépendances PROTECT d'abord (avoirs avant leurs notes de débit,
    qu'ils référencent), puis la facture ; l'avance ventilée est redérivée.
    Les deux effets sont ceux de l'annulation (même module, mêmes règles)."""
    from apps.ventes.domain.annulation_facture import (
        _reclasser_avance, _retourner_stock_de_la_vente,
    )
    _retourner_stock_de_la_vente(facture, statut_avant, user, geste='suppression')
    avances = {a.paiement_id: a.paiement for a in inv['affectations']}
    try:
        for avance in inv['avances_nees']:
            avance.delete()
        facture.avoirs.all().delete()
        facture.notes_debit.all().delete()
        facture.paiements.all().delete()
        facture.liaisons_penalite_source.all().delete()
        facture.delete()
    except ProtectedError:
        raise ConflitEtat(REFUS_PROTEGEE)
    for avance in avances.values():
        _reclasser_avance(avance)
