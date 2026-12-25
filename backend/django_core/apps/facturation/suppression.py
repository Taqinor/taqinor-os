"""Passe-outre du directeur (règle fondateur du 03/12/2026) — supprimer une
facture À TOUT STATUT, avec ce qui en dépend STRICTEMENT.

Reda : « i want to be able to do everything, and even supress a bill ». Pour
l'équipe, rien ne change : seul un brouillon « BROUILLON-<id> » sans argent se
supprime (``FactureViewSet.perform_destroy``). Le Directeur, sur son « Passer
outre », supprime la facture et ce qui ne vit que par elle. Vague 2 (fin de
module) : un paiement seul et un avoir seul, même patron.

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
  du portail pour la détacher), un paiement réglé par LIEN de paiement en ligne
  ou par DÉBIT de mandat, une avance de trop-perçu déjà UTILISÉE sur une
  autre facture, un avoir qui a remis du matériel en stock, une transmission à
  la DGI, l'option « factures immuables » de la société (dès l'émission).
  Chacune a sa phrase.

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

from .reemission import NOTE_TROP_PERCU as _NOTE_REEMISSION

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


#: Les mots de ``phrase_numero`` par type de pièce (clé de ``numbering_config``) :
#: (pronom, repris par…, réattribué à… de la même période, réattribué à aucun…).
_PIECES = {
    'facture': ('Elle', 'la prochaine facture émise', 'une prochaine facture',
                'aucune facture'),
    'avoir': ('Il', 'le prochain avoir émis', 'un prochain avoir',
              'aucun avoir'),
}


def phrase_numero(facture, cle='facture'):
    """Ce que devient le numéro de la pièce supprimée (une facture, ou un avoir
    avec ``cle='avoir'``) — la vérité de ``numeroter_a_l_emission`` /
    ``create_numbered`` (→ ``core.numbering.next_reference``) : le prochain
    numéro est le PLUS HAUT UTILISÉ + 1 du seau de la période courante, sans
    compteur persistant (``monotonic=False``). Libéré, le plus haut numéro du
    seau courant est donc REPRIS ; tout autre numéro (plus bas, ou d'une
    période passée) laisse un trou."""
    from core.numbering import est_reference_provisoire, next_reference
    from apps.ventes.utils.company_settings import numbering_config
    pronom, prochaine, une, aucune = _PIECES[cle]
    reference = facture.reference or ''
    if est_reference_provisoire(reference):
        return (f"{pronom} n'a pas de numéro légal : la numérotation n'est pas "
                'touchée.')
    modele = type(facture)
    cfg = numbering_config(facture.company, cle)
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
            return f'Son numéro {reference} sera repris par {prochaine}.'
        if numero > autres:
            return (f'Son numéro {reference} redeviendra libre : la '
                    f'numérotation le réattribuera à {une} de la même période.')
    return (f'Son numéro {reference} ne sera réattribué à {aucune} : '
            'il laissera un trou dans la numérotation.')


#: Ce qui part avec la facture : (clé, singulier, pluriel, féminin).
_PARTIS = (
    ('paiements', 'paiement', 'paiements', False),
    ('avoirs', 'avoir', 'avoirs', False),
    ('notes_debit', 'note de débit', 'notes de débit', True),
    ('avances_nees', 'avance de trop-perçu', 'avances de trop-perçu', True),
    ('retenues_subies', 'retenue à la source', 'retenues à la source', True),
    ('abandons_creance', 'abandon de créance', 'abandons de créance', False),
    ('promesses_paiement', 'promesse de paiement', 'promesses de paiement', True),
    ('email_logs', 'e-mail envoyé', 'e-mails envoyés', False),
    ('share_links', 'lien de partage', 'liens de partage', False),
    ('relances', 'relance', 'relances', True),
)


def inventaire(facture):
    """Ce qui part avec la facture, ce qui est détaché, ce qui est rendu."""
    from apps.facturation.models import Paiement
    from apps.ventes.domain.annulation_facture import stock_a_rendre_de_la_vente
    from apps.ventes.models import EmailLog
    paiements = list(facture.paiements.all())
    comptes = [p for p in paiements
               if p.statut not in Paiement.STATUTS_NON_COMPTES]
    avoirs = list(facture.avoirs.all())
    avances_nees = []
    for note, piece in ((_NOTE_REEMISSION, facture),
                        *((_NOTE_AVOIR, avoir) for avoir in avoirs)):
        avances_nees += list(Paiement.objects.filter(
            company_id=facture.company_id, facture__isnull=True,
            reference=piece.reference,
            note__startswith=f'{note}{piece.reference}'))
    affectations = [a for a in facture.affectations_paiement.select_related(
        'paiement') if a.paiement.statut not in Paiement.STATUTS_NON_COMPTES]
    retenues = list(facture.retenues_subies.all())
    abandons = list(facture.abandons_creance.all())
    return {
        'paiements': paiements,
        'montant_paiements': sum((p.montant for p in comptes), Decimal('0')),
        'avoirs': avoirs,
        'notes_debit': list(facture.notes_debit.all()),
        'avances_nees': avances_nees,
        # Tout part ; les totaux ne comptent que ce qui est encore actif.
        'retenues_subies': retenues,
        'montant_retenues_subies': sum(
            (r.montant for r in retenues if not r.annulee), Decimal('0')),
        'abandons_creance': abandons,
        'montant_abandons_creance': sum(
            (a.montant for a in abandons if a.annule_le is None), Decimal('0')),
        'promesses_paiement': list(facture.promesses_paiement.all()),
        'email_logs': list(facture.email_logs.filter(
            direction=EmailLog.Direction.SORTANT, statut=EmailLog.Statut.ENVOYE)),
        'share_links': list(facture.share_links.all()),
        'relances': list(facture.relances.all()),
        'quittances': sorted((p for p in paiements + avances_nees if p.numero_recu),
                             key=lambda p: p.numero_recu),
        'affectations': affectations,
        'penalites_conservees': [
            liaison.facture_penalite for liaison in
            facture.liaisons_penalite.select_related('facture_penalite')],
        'stock': stock_a_rendre_de_la_vente(facture, facture.statut),
    }


def blocage(facture, inv):
    """Le refus qu'aucun passe-outre ne lève (``None`` sinon) — dit au
    Directeur AVANT de lui proposer « Passer outre » sur une impasse."""
    from apps.parametres.models import CompanyProfile
    from apps.ventes.domain.encaissements import phrase_remise
    from core.numbering import est_reference_provisoire
    if facture.dgi_statut != facture.DgiStatut.A_TRANSMETTRE:
        return {'detail': ('Facture transmise à la DGI : elle ne peut pas être '
                           'supprimée, corrigez-la par un avoir.')}
    # Un brouillon jamais émis (sans numéro légal) n'est pas immuable.
    if (CompanyProfile.lire(company=facture.company).factures_immuables
            and not est_reference_provisoire(facture.reference)):
        return {'detail': ('Facture immuable (XFAC24) : elle ne peut pas être '
                           'supprimée, corrigez-la par un avoir.')}
    for paiement in inv['paiements'] + inv['avances_nees']:
        remise = _remise_qui_porte(paiement)
        if remise is not None:
            return {'detail': (
                f'Le paiement de {_mad(paiement.montant)} du '
                f'{paiement.date_paiement:%d/%m/%Y} figure sur '
                f"{phrase_remise(remise, 'de supprimer la facture')}")}
        moyen = ('lien de paiement en ligne' if paiement.payment_links.exists()
                 else 'débit de mandat'
                 if paiement.tentatives_debit_mandat.exists() else None)
        if moyen:
            return {'detail': (
                f'Cette facture porte un paiement réglé par {moyen} : elle ne '
                'peut pas être supprimée. Annulez-la plutôt.')}
    if facture.paiements_portail.exists():
        return {'detail': (
            'Cette facture porte un paiement du portail client : elle ne peut '
            'pas être supprimée. Annulez-la plutôt.')}
    for avance in inv['avances_nees']:
        if avance.affectations.exists():
            origine = ("l'avoir" if avance.note.startswith(_NOTE_AVOIR)
                       else 'la réémission de')
            return {'detail': (
                f"L'avance née de {origine} {avance.reference} a été utilisée "
                'sur une autre facture : défaites cet usage avant de supprimer '
                'la facture.')}
    from apps.stock.selectors import mouvements_par_reference
    for avoir in inv['avoirs']:
        if mouvements_par_reference(avoir.company, avoir.reference).exists():
            actif = avoir.statut != avoir.Statut.ANNULEE
            return {'detail': (
                f"L'avoir {avoir.reference} a remis du matériel en stock : "
                'cette facture ne peut pas être supprimée. '
                + ("Annulez d'abord cet avoir, puis annulez la facture."
                   if actif else 'Seule issue : annulez la facture.'))}
    return None


def effet(facture, inv):
    """La conséquence du passe-outre, annoncée au Directeur avant son oui."""
    presents = [ligne for ligne in _PARTIS if inv[ligne[0]]]
    partis = []
    for cle, singulier, pluriel, _ in presents:
        texte = _compte(len(inv[cle]), singulier, pluriel)
        if f'montant_{cle}' in inv:
            texte += f" ({_mad(inv[f'montant_{cle}'])})"
        if cle == 'share_links' and any(li.is_valid for li in inv[cle]):
            texte += ' (le lien du client cessera de répondre)'
        partis.append(texte)
    phrases = []
    if partis:
        liste = (partis[0] if len(partis) == 1
                 else ', '.join(partis[:-1]) + ' et ' + partis[-1])
        e = 'e' if all(ligne[3] for ligne in presents) else ''
        verbe = (f'sera supprimé{e}' if len(partis) == 1 and liste.startswith('1 ')
                 else f'seront supprimé{e}s')
        phrases.append(f'{liste} {verbe} avec elle.')
    phrases += [_phrase_quittance(p, partants=inv['quittances'])
                for p in inv['quittances']]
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
    partis = {cle: f"{len(inv[cle])} ({inv[f'montant_{cle}']:.2f} MAD)"
              for cle in ('paiements', 'retenues_subies', 'abandons_creance')
              if inv[cle]}
    for cle in ('avoirs', 'notes_debit', 'avances_nees'):
        partis[cle] = ', '.join(str(d.reference or d.pk) for d in inv[cle])
    partis['promesses_paiement'] = ', '.join(
        f'{p.montant_promis:.2f} MAD ({p.date_promise})' for p in inv['promesses_paiement'])
    partis['quittances'] = ', '.join(p.numero_recu for p in inv['quittances'])
    # Le numéro de ligne seul : jamais le jeton d'un lien ni une adresse.
    for cle in ('email_logs', 'share_links', 'relances'):
        partis[cle] = ', '.join(f'#{d.pk}' for d in inv[cle])
    lignes += [{'field': cle, 'new': 'supprimés', 'old': ancien}
               for cle, ancien in partis.items() if ancien]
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


# ── Supprimer un PAIEMENT seul (passe-outre du directeur, vague 2) ──────────
#
# Relations qui pointent sur ``Paiement`` (inventaire ``_meta``, 03/12/2026) :
#
# * PART AVEC LUI : rien (``AffectationPaiement.paiement`` est en CASCADE, mais
#   une avance ventilée RETIENT la suppression, voir plus bas).
# * SE DÉTACHENT (SET_NULL) : la retenue à la source saisie avec lui
#   (``RetenueSubie.paiement`` — elle reste sur la facture et la solde
#   toujours) ; un lien de paiement ou une tentative de débit par mandat
#   (jamais atteints : ils retiennent, ci-dessous).
# * RETIENNENT, pour tous (ce ne sont pas des gels par statut) :
#   ``LigneRemiseEncaissement.paiement`` (PROTECT, bordereau d'une remise en
#   banque) ; une avance VENTILÉE sur une facture (``affectations``) ; un
#   paiement encaissé au PORTAIL client, réglé par un LIEN de paiement en ligne
#   ou par le DÉBIT d'un mandat (le document du prestataire dirait « payé »
#   sans paiement : la vérité d'un document) ; une ligne de TROP-PERÇU née d'un
#   avoir (elle part avec son avoir).

#: La phrase de l'équipe (aujourd'hui : DELETE refusé en 405 pour tous).
REFUS_PAIEMENT_SEUL = ('Un paiement ne se supprime pas : rejetez-le ou '
                       'annulez sa saisie.')
#: La note que ``portail.services`` pose sur un paiement encaissé au portail.
_NOTE_PORTAIL = 'Paiement encaissé au portail client'
_NOTE_AVOIR = 'Trop-perçu après avoir '


def _date_fr(jour):
    return f'{jour:%d/%m/%Y}' if jour else ''


def _remise_qui_porte(paiement):
    ligne = paiement.lignes_remise_encaissement.select_related('remise').first()
    return ligne.remise if ligne is not None else None


def blocage_paiement(paiement):
    """Ce qui retient la suppression du paiement, pour TOUS (``None`` sinon) :
    une phrase qui dit quoi faire."""
    from apps.ventes.domain.encaissements import phrase_remise
    remise = _remise_qui_porte(paiement)
    if remise is not None:
        return ('Ce paiement figure sur '
                f"{phrase_remise(remise, 'de le supprimer')}")
    note = paiement.note or ''
    if note.startswith(_NOTE_REEMISSION):
        return ('Ce paiement est le trop-perçu né de la réémission de la '
                f'facture {paiement.reference} : il part avec la facture '
                f'{paiement.reference}.')
    if note.startswith(_NOTE_AVOIR):
        return (f'Ce paiement est le trop-perçu né de l\'avoir '
                f'{paiement.reference} : il part avec cet avoir (annulez ou '
                'supprimez l\'avoir).')
    if note.startswith(_NOTE_PORTAIL):
        return ('Ce paiement a été encaissé au portail client : il ne peut pas '
                'être supprimé. S\'il est erroné, annulez sa saisie.')
    if paiement.payment_links.exists():
        return ('Ce paiement a été réglé par un lien de paiement en ligne : il '
                'ne peut pas être supprimé. S\'il est erroné, annulez sa saisie.')
    tentative = paiement.tentatives_debit_mandat.first()
    if tentative is not None:
        return (f'Ce paiement est le débit du mandat de prélèvement (période '
                f'{tentative.periode}) : il ne peut pas être supprimé. S\'il est '
                'erroné, annulez sa saisie.')
    usage = paiement.affectations.select_related('facture').first()
    if usage is not None:
        ref = getattr(usage.facture, 'reference', '') or f'#{usage.facture_id}'
        return (f'Cette avance est ventilée sur la facture {ref} : elle ne peut '
                'pas être supprimée. Annulez plutôt sa saisie (la facture en '
                'sera recalculée).')
    return None


def effet_paiement(paiement):
    """La conséquence annoncée au Directeur avant son oui."""
    from apps.facturation.models import Paiement, decomposition_du
    facture = paiement.facture
    phrases = [f'Le paiement de {_mad(paiement.montant)} du '
               f'{_date_fr(paiement.date_paiement)} '
               f'({paiement.get_mode_display().lower()}) est supprimé.']
    compte = paiement.statut not in Paiement.STATUTS_NON_COMPTES
    if facture is None:
        client = paiement.client
        phrases.append(
            f"Cette avance{f' de {client}' if client else ''} n'est ventilée "
            'sur aucune facture : aucune facture ne change.')
    elif not compte:
        phrases.append(
            f'Il est déjà « {paiement.get_statut_display()} » : il ne comptait '
            f'plus dans le payé de la facture {facture.reference}, qui ne '
            'change pas.')
    elif facture.statut in (facture.Statut.ANNULEE, facture.Statut.BROUILLON):
        phrases.append(
            f'La facture {facture.reference} est « '
            f'{facture.get_statut_display()} » : son statut ne change pas.')
    else:
        d = decomposition_du(facture)
        retire = (Decimal(str(paiement.montant))
                  + Decimal(str(paiement.escompte_montant or 0)))
        reste = (d['facture'] + d['notes_debit'] - d['paye'] + retire
                 - d['retenues'] - d['avoirs'] - d['abandons'])
        reste = reste if reste > 0 else Decimal('0')
        avant = facture.get_statut_display()
        if reste <= Decimal('0.01'):
            phrases.append(f'La facture {facture.reference} reste soldée '
                           f'(« {avant} »).')
        else:
            phrases.append(
                f'La facture {facture.reference} (« {avant} » aujourd\'hui) a '
                f'un reste à payer de {_mad(reste)} : son statut est recalculé '
                '(« Émise », ou « En retard » si son échéance est passée).')
    retenues = list(paiement.retenues_subies.all())
    if retenues:
        total = sum((Decimal(str(r.montant or 0)) for r in retenues),
                    Decimal('0'))
        phrases.append(f'La retenue à la source saisie avec lui ({_mad(total)}) '
                       'reste sur la facture.')
    if paiement.numero_recu:
        phrases.append(_phrase_quittance(paiement))
    return ' '.join(phrases)


def _phrase_quittance(paiement, partants=()):
    """Ce que devient la quittance déjà émise du paiement supprimé — la vérité
    d'``assurer_numero_recu`` : le prochain numéro est le PLUS HAUT UTILISÉ + 1
    de la société, sans compteur persistant. Un numéro au-dessus de tous ceux
    qui RESTENT (``partants`` : les paiements supprimés du même geste) sera donc
    REPRIS, tôt ou tard ; tout autre laisse un trou."""
    numero = paiement.numero_recu
    phrase = (f'Sa quittance {numero} déjà émise ne correspondra plus à aucun '
              'paiement')
    sien = _SUFFIXE.search(numero or '')
    restants = [_SUFFIXE.search(n) for n in type(paiement).objects.filter(
        company=paiement.company, numero_recu__startswith='REC-').exclude(
        pk__in=[paiement.pk, *(p.pk for p in partants)]).values_list(
        'numero_recu', flat=True)]
    if sien and int(sien.group(1)) > max(
            (int(r.group(1)) for r in restants if r), default=0):
        return (f'{phrase}, et son numéro sera repris par une prochaine '
                'quittance : deux quittances porteront ce numéro.')
    return f'{phrase} ; son numéro ne sera pas réattribué.'


def changements_paiement(paiement):
    """Les ``changes`` de la ligne de journal (``{field, old, new}``)."""
    facture = paiement.facture
    return [
        {'field': 'montant', 'old': f'{Decimal(str(paiement.montant)):.2f}',
         'new': None},
        {'field': 'date_paiement', 'old': str(paiement.date_paiement or ''),
         'new': None},
        {'field': 'mode', 'old': paiement.mode, 'new': None},
        {'field': 'facture',
         'old': (facture.reference if facture is not None
                 else f'avance client #{paiement.client_id}'),
         'new': None},
    ]


def supprimer_paiement(paiement, *, user):
    """Supprime ``paiement`` (relu sous verrou par l'appelant, comme sa facture)
    puis redérive le statut de la facture par LE service unique
    (``recalculer_statut_paiement``, celui du rejet et de l'annulation de
    saisie). Lève ``ConflitEtat`` si une dépendance protégée est apparue."""
    from apps.ventes.domain.encaissements import recalculer_statut_paiement
    from core.events import reste_du_facture_augmente
    facture = paiement.facture
    try:
        paiement.delete()
    except ProtectedError:
        raise ConflitEtat({'detail': REFUS_PAIEMENT_SEUL})
    if facture is not None:
        recalculer_statut_paiement(facture, user=user,
                                   source='suppression_paiement')
        # Le reste dû remonte : un quitus émis se relit.
        reste_du_facture_augmente.send(
            sender=type(paiement), facture=facture, company=facture.company,
            source='suppression_paiement')


# ── Supprimer un AVOIR seul (passe-outre du directeur, vague 2) ─────────────
#
# Relations qui pointent sur ``Avoir`` : ``LigneAvoir.avoir`` (CASCADE — PART
# AVEC LUI). Liens par référence : les deux lignes de TROP-PERÇU de
# ``crediter_trop_percu_en_avance`` (le paiement négatif sur la facture et
# l'avance du client, même référence que l'avoir) PARTENT AVEC LUI, sauf si
# l'avance a été UTILISÉE (RETIENT, pour tous) ou figure sur une remise
# d'encaissement (RETIENT). Ses effets sont défaits comme à son annulation
# (``AvoirViewSet._defaire_effets``) : facture contre-passée rétablie,
# trop-perçu rendu à la facture. Un avoir dont le retour a été remis en stock
# RETIENT, pour tous : le journal de stock porte ses mouvements sous son numéro
# (``blocage_avoir``) ; il s'annule. Aucun marqueur de transmission DGI
# n'existe sur un avoir (seul un export local).

#: La phrase de l'équipe (aujourd'hui : DELETE refusé en 405 pour tous).
REFUS_AVOIR_SEUL = 'Un avoir ne se supprime pas : annulez-le.'


def trop_percu_de_avoir(avoir):
    """Les lignes de trop-perçu nées de ``avoir`` (paiement négatif sur la
    facture + avance du client), saisies annulées comprises."""
    from apps.facturation.models import Paiement
    return list(Paiement.objects.filter(
        company_id=avoir.company_id, reference=avoir.reference,
        note__startswith=f'{_NOTE_AVOIR}{avoir.reference}'))


def blocage_avoir(avoir, trop_percu, trace):
    """Ce qui retient la suppression de l'avoir, pour TOUS (``None`` sinon)."""
    from apps.stock.selectors import mouvements_par_reference
    from apps.ventes.domain.encaissements import phrase_remise
    from apps.ventes.models import Facture
    if mouvements_par_reference(avoir.company, avoir.reference).exists():
        # Le journal de stock ne se passe jamais outre : ses mouvements portent
        # CE numéro (entrée du retour, sortie de son annulation). L'avoir
        # supprimé, le numéro serait repris par un autre avoir, dont
        # l'annulation relirait ces mouvements comme les siens.
        return ('Le journal de stock porte des mouvements sous son numéro '
                "(le retour qu'il a remis en stock) : il reste comme pièce, "
                'annulez-le.')
    for ligne in trop_percu:
        remise = _remise_qui_porte(ligne)
        if remise is not None:
            return ('Le trop-perçu né de cet avoir figure sur '
                    f"{phrase_remise(remise, 'de supprimer cet avoir')}")
        if ligne.affectations.exists():
            return ("L'avance née de cet avoir a été utilisée sur une autre "
                    'facture : défaites cet usage avant de supprimer l\'avoir.')
    if (avoir.statut != avoir.Statut.ANNULEE and trace is not None
            and avoir.facture.statut == Facture.Statut.ANNULEE):
        ancien = (trace.old_value or '').strip()
        if not ancien or ancien == Facture.Statut.ANNULEE:
            return (f'Cet avoir a contre-passé la facture '
                    f'{avoir.facture.reference}, et son statut antérieur est '
                    'introuvable : la facture ne peut pas être restaurée.')
    return None


def effet_avoir(avoir, trop_percu, trace):
    """La conséquence annoncée au Directeur avant son oui."""
    from apps.facturation.models import Paiement, decomposition_du
    from apps.ventes.models import Facture
    facture = avoir.facture
    phrases = [f"L'avoir {avoir.reference} ({_mad(avoir.total_ttc)}) et ses "
               'lignes sont supprimés.']
    if avoir.statut == avoir.Statut.ANNULEE:
        phrases.append(f'Il est déjà annulé : la facture {facture.reference} '
                       'ne change pas.')
    elif trace is not None and facture.statut == Facture.Statut.ANNULEE:
        ancien = trace.old_value.strip()
        ancien = dict(Facture.Statut.choices).get(ancien, ancien)
        phrases.append(f'La facture {facture.reference}, annulée par cet avoir, '
                       f'est rétablie (« {ancien} »).')
    elif facture.statut in (Facture.Statut.ANNULEE, Facture.Statut.BROUILLON):
        phrases.append(f'La facture {facture.reference} est « '
                       f'{facture.get_statut_display()} » : son statut ne '
                       'change pas.')
    else:
        d = decomposition_du(facture)
        rendu = sum((-Decimal(str(p.montant)) for p in trop_percu
                     if p.facture_id and Decimal(str(p.montant)) < 0
                     and p.statut not in Paiement.STATUTS_NON_COMPTES),
                    Decimal('0'))
        reste = (d['facture'] + d['notes_debit'] - d['paye'] - rendu
                 - d['retenues'] - d['avoirs'] + Decimal(str(avoir.total_ttc))
                 - d['abandons'])
        reste = reste if reste > 0 else Decimal('0')
        phrases.append(f'Le reste à payer de la facture {facture.reference} '
                       f'passe à {_mad(reste)} : son statut est recalculé.')
    if avoir.statut != avoir.Statut.ANNULEE and avoir.note_debit_id:
        phrases.append(f'La note de débit {avoir.note_debit.reference} '
                       'redevient due.')
    avances = [p for p in trop_percu if p.facture_id is None]
    if avances:
        phrases.append(_compte(len(avances), 'avance de trop-perçu née de lui '
                               'est supprimée', 'avances de trop-perçu nées de '
                               'lui sont supprimées') + '.')
    phrases.append(phrase_numero(avoir, 'avoir'))
    return ' '.join(phrases)


def changements_avoir(avoir, trop_percu):
    """Les ``changes`` de la ligne de journal (``{field, old, new}``)."""
    lignes = [
        {'field': 'reference', 'old': avoir.reference, 'new': None},
        {'field': 'statut', 'old': avoir.statut, 'new': None},
        {'field': 'total_ttc', 'old': f'{Decimal(str(avoir.total_ttc)):.2f}',
         'new': None},
        {'field': 'facture', 'old': avoir.facture.reference, 'new': None},
    ]
    if trop_percu:
        lignes.append({'field': 'trop_percu', 'new': 'supprimés', 'old': ', '.join(
            f'{p.pk}:{Decimal(str(p.montant)):.2f}' for p in trop_percu)})
    lignes.append({'field': 'numerotation', 'old': avoir.reference,
                   'new': phrase_numero(avoir, 'avoir')})
    return lignes
