"""Écritures du dossier contractuel (docs/contrats/conception.md § 5).

Toute écriture passe ici : préparer le dossier (cinq brouillons, idempotent),
l'annuler, modifier un brouillon, émettre, rouvrir, signer (sur place ou sur
papier), enregistrer le modèle de la société. Un refus d'état lève
``ErreurActe`` (``code`` + ``detail`` français, statut HTTP).

Garanties tenues : la société vient toujours du chantier (jamais d'une
requête) ; un acte n'est jamais supprimé ; un acte signé garde sa preuve ; le
dépôt en GED et le partage au portail sont best-effort (journalisés) — leur
panne ne fait jamais perdre une émission ni une signature.

Passe-outre du directeur (règle fondateur du 03/12/2026,
``core/passe_outre.py``) : un acte émis ou signé reste figé pour
l'équipe ; le Directeur peut le modifier (émis : réémis dans le même geste ;
signé : rouvert, à faire signer de nouveau), rouvrir ou régénérer un acte
signé, et porter au contrat émis ou signé une durée de garantie tapée sur le
certificat. La vue passe ``passe_outre=passe_outre.accorde(request)`` ; un
refus franchissable porte ``effet`` (la conséquence annoncée). Une version
signée n'est jamais perdue : elle passe à ``preuve['versions_signees']`` et
ses PDF restent en GED.
"""
import base64
import binascii
import hashlib
import io
import json
import logging
from datetime import datetime, time

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from core import passe_outre as PO

from . import contenu as K
from . import ecarts_vente as E
from . import faits_chantier
from . import gabarits as G
from . import historique_chantier as H
from . import identite_client as IC
from . import modele_livraison as ML
from . import types as T

logger = logging.getLogger(__name__)

TAILLE_MAX_SIGNATURE = 2 * 1024 * 1024
#: Dimensions qu'un tracé peut annoncer : très au-dessus du plus grand cadre
#: de signature d'un écran (≈ 5 800 × 540 points), très en dessous de ce qui
#: épuiserait la mémoire au rendu.
COTE_MAX_SIGNATURE = 8192
PIXELS_MAX_SIGNATURE = 8_000_000
PREFIXE_SIGNATURE = 'data:image/png;base64,'


class ErreurActe(Exception):
    """Refus d'un geste sur un acte : ``code`` du contrat d'API, ``detail``
    français, ``statut_http`` (409 refus d'état, 400 corps invalide).

    ``effet`` : posé seulement sur un GEL PAR STATUT que le Directeur peut
    passer outre — la conséquence de son passe-outre, relue dans le dialogue
    commun (la vue marque alors le refus pour un Directeur)."""

    def __init__(self, code, detail, statut_http=409, effet=None):
        super().__init__(detail)
        self.code = code
        self.detail = detail
        self.statut_http = statut_http
        self.effet = effet


# ── Passe-outre du directeur ────────────────────────────────────────────────

#: Conséquence annoncée quand un acte SIGNÉ redevient un brouillon.
EFFET_REOUVERTURE_SIGNE = ("L'acte redevient un brouillon à faire signer de "
                           "nouveau ; ses PDF signés sont retirés du portail "
                           "du client jusqu'à sa nouvelle signature ; la "
                           "version signée et sa preuve restent conservées.")


def _effet_reemission(acte):
    return (f"L'acte sera réémis (version {acte.version + 1}) avec vos "
            f"modifications.")


def _effet_modification(acte):
    """Ce que fait le passe-outre d'une modification d'acte émis ou signé."""
    if acte.statut == T.SIGNE:
        return EFFET_REOUVERTURE_SIGNE
    return _effet_reemission(acte)


def _effet_garanties_au_contrat(contrat):
    if contrat.statut == T.SIGNE:
        return ("La garantie sera portée au contrat signé, qui redevient un "
                "brouillon à faire signer de nouveau ; ses PDF signés sont "
                "retirés du portail du client jusqu'à sa nouvelle signature ; "
                "sa version signée et sa preuve restent conservées.")
    return (f"La garantie sera portée au contrat, réémis en version "
            f"{contrat.version + 1}.")


def _tracer(acte, geste, user=None):
    """Ligne « Passe-outre du directeur : … » au journal d'activité."""
    PO.tracer(acte, f'{geste} — {acte.reference or T.TITRES[acte.type]}',
              user=user if getattr(user, 'pk', None) else None)


def _iso(valeur):
    return valeur.isoformat() if valeur is not None else None


def _archiver_version_signee(acte, user=None):
    """La version SIGNÉE de ``acte`` (preuve, signataire, date, mode, contenus
    figés — l'image de la signature y est, ``signatures.client.image`` — et
    les documents GED qui portent ses PDF) ajoutée à l'historique
    ``preuve['versions_signees']``. Rend la nouvelle ``preuve`` de l'acte
    rouvert : rien que cet historique. Les PDF signés restent en GED (le dépôt
    suivant ajoute une version, il n'écrase rien)."""
    preuve = dict(acte.preuve or {})
    historique = list(preuve.pop(T.CLE_VERSIONS_SIGNEES, None) or [])
    documents = {}
    for langue in T.LANGUES:
        document = document_ged(acte, langue)
        if document is not None:
            documents[langue] = document.pk
    historique.append({
        'version': acte.version,
        'signe_le': _iso(acte.signe_le),
        'signataire_nom': acte.signataire_nom or '',
        'mode_signature': acte.mode_signature or '',
        'emis_le': _iso(acte.emis_le),
        'preuve': preuve,
        'contenu': acte.contenu,
        'contenu_ar': acte.contenu_ar,
        'documents_ged': documents,
        'rouvert_le': timezone.now().isoformat(),
        'rouvert_par_id': getattr(user, 'pk', None),
    })
    return {T.CLE_VERSIONS_SIGNEES: historique}


def _remettre_en_brouillon(acte, user=None, motif=''):
    """Émis ou signé → brouillon (acte verrouillé) ; ``version + 1`` à la
    prochaine émission. Un acte signé archive d'abord sa version signée.
    ``motif`` : réouverture automatique, dite sans auteur au chantier (un
    geste de l'équipe pose sa propre ligne)."""
    texte = H.phrase_reouverture(acte, motif) if motif else ''
    champs = ['statut', 'contenu', 'contenu_ar', 'emis_le', 'emis_par',
              'version', 'updated_at']
    if acte.statut == T.SIGNE:
        acte.preuve = _archiver_version_signee(acte, user)
        acte.signe_le = None
        acte.signataire_nom = ''
        acte.signature_client = ''
        acte.mode_signature = ''
        champs += ['preuve', 'signe_le', 'signataire_nom',
                   'signature_client', 'mode_signature']
    acte.statut = T.BROUILLON
    acte.contenu = None
    acte.contenu_ar = None
    acte.emis_le = None
    acte.emis_par = None
    # Incrément atomique (YDATA16) : la version se compte en base, puis se relit.
    acte.version = F('version') + 1
    acte.save(update_fields=champs)
    acte.refresh_from_db(fields=['version'])
    retirer_du_portail(acte)
    H.noter(acte, texte)
    return acte


def _rouvrir_si_perime(acte, lecture, user=None):
    """D-ACTR-1 : un acte ÉMIS que la vente d'aujourd'hui dément redevient
    un brouillon, sans être réémis. Geste du système : ni passe-outre, ni
    réglage. Il quitte le portail et son lien client ne vaut plus ; un acte
    signé ne bouge jamais. L'état se relit sous le verrou (une signature a pu
    passer entre-temps). Vrai si l'acte a été rouvert."""
    if acte.statut != T.EMIS or not E.vente_a_change(acte, lecture):
        return False
    acte = _verrouiller(acte)
    if acte.statut != T.EMIS or not E.vente_a_change(acte, lecture):
        return False
    _remettre_en_brouillon(acte, user, motif=H.LA_VENTE_A_CHANGE)
    return True


def _modele_acte():
    from ..models import ActeContractuel
    return ActeContractuel


# ── Préparer / annuler le dossier ───────────────────────────────────────────

def preparer_dossier(chantier, user=None):
    """Crée les cinq brouillons du chantier s'ils manquent, rétablit les actes
    annulés (chantier non annulé), aligne la référence des brouillons et
    rouvre un acte émis que la vente d'aujourd'hui dément (D-ACTR-1).
    Idempotent. Rend la liste des actes du dossier."""
    if chantier is None or chantier.company_id is None:
        return []
    from ..models import ActeContractuel
    user = user if getattr(user, 'pk', None) else None
    lecture = K.Lecture(chantier)
    with transaction.atomic():
        for type_acte, variante, _rang in T.LIGNES_DOSSIER:
            reference = K.reference_acte(type_acte, chantier.reference,
                                         chantier.pk)
            acte, cree = ActeContractuel.objects.get_or_create(
                company=chantier.company, chantier=chantier, type=type_acte,
                variante=variante,
                defaults={'reference': reference, 'created_by': user})
            if cree:
                continue
            champs = []
            if acte.statut == T.ANNULE and not chantier.annule:
                acte.statut = acte.statut_avant_annulation or T.BROUILLON
                acte.statut_avant_annulation = ''
                acte.motif_annulation = ''
                champs += ['statut', 'statut_avant_annulation',
                           'motif_annulation']
            if acte.statut == T.BROUILLON and acte.reference != reference:
                acte.reference = reference
                champs.append('reference')
            if champs:
                acte.save(update_fields=champs + ['updated_at'])
            # Comparer AVANT de partager : un acte rétabli que la vente
            # corrigée dément ne revient jamais au portail.
            if (chantier.annule or acte.statut != T.EMIS
                    or _rouvrir_si_perime(acte, lecture, user)):
                continue
            # Le solde a pu être rejeté pendant l'annulation du chantier.
            if champs and _rouvrir_si_non_solde(acte, lecture) is None:
                remettre_au_portail(acte)
    return list(ActeContractuel.objects.filter(
        company=chantier.company, chantier=chantier).order_by('id'))


def rouvrir_quitus_non_solde(chantier):
    """Le quitus ÉMIS atteste un paiement intégral : il redevient un
    brouillon dès que la vente n'est plus soldée (même règle qu'à son
    émission, ``motif_refus_emission``). Un quitus signé ne bouge pas. Rend
    l'acte rouvert, ou None."""
    if chantier is None or chantier.annule:
        return None
    with transaction.atomic():
        acte = _modele_acte().objects.filter(
            company=chantier.company, chantier=chantier, type=T.CLOTURE,
            statut=T.EMIS).first()
        return (None if acte is None
                else _rouvrir_si_non_solde(acte, K.Lecture(chantier)))


def _rouvrir_si_non_solde(acte, lecture):
    """Le quitus émis, rouvert si la vente lue n'est pas soldée ; sinon (ou
    tout autre acte) None. Dans une transaction : l'état est relu verrouillé."""
    if acte.type != T.CLOTURE:
        return None
    acte = _verrouiller(acte)
    if acte.statut != T.EMIS:
        return None
    refus = motif_refus_emission(acte, lecture)
    if refus is None or refus[0] != T.CODE_SOLDE_NON_REGLE:
        return None
    _remettre_en_brouillon(acte, motif=H.VENTE_PAS_SOLDEE)
    return acte


def annuler_dossier(chantier, motif=''):
    """Les actes non signés du chantier passent « annulé » (jamais
    supprimés, statut d'avant gardé) ; un acte signé reste signé. Rend le
    nombre d'actes annulés."""
    if chantier is None or chantier.company_id is None:
        return 0
    Acte = _modele_acte()
    nb = 0
    with transaction.atomic():
        qs = (Acte.objects.select_for_update()
              .filter(company=chantier.company, chantier=chantier)
              .exclude(statut__in=(T.SIGNE, T.ANNULE)))
        for acte in qs:
            etait_emis = acte.statut == T.EMIS
            acte.statut_avant_annulation = acte.statut
            acte.statut = T.ANNULE
            acte.motif_annulation = (motif or '')[:255]
            acte.save(update_fields=['statut', 'statut_avant_annulation',
                                     'motif_annulation', 'updated_at'])
            if etait_emis:
                retirer_du_portail(acte)
            nb += 1
    return nb


def remettre_au_portail(acte):
    """Un acte émis rétabli (ré-acceptation) est de nouveau partagé au
    portail du client, jamais s'il est au nom d'un autre. Best-effort."""
    if not acte.chantier.client_id or IC.autre_client(acte):
        return
    for langue in T.LANGUES:
        document = document_ged(acte, langue)
        if document is None:
            continue
        try:
            from apps.ged import services as ged_services
            ged_services.partager_document_avec_client_portail(
                document, acte.chantier.client_id)
        except Exception:  # noqa: BLE001 — partage best-effort
            logger.exception('contrats : partage portail impossible '
                             '(acte %s, %s)', acte.pk, langue)


def retirer_du_portail(acte):
    """Retire du portail client le PDF (français et arabe) d'un acte qui
    n'est plus en vigueur (rouvert, annulé) : le client ne voit jamais un
    acte annulé ni deux livraisons contradictoires. Les DEUX versions du
    document partent (avec et sans montant), quelle que soit celle que
    l'acte porte aujourd'hui. Le document reste en GED (l'historique ne se
    supprime pas). Best-effort."""
    for langue in T.LANGUES:
        for sans_montant in (False, True):
            _retirer_version_du_portail(acte, langue, sans_montant)


def _retirer_version_du_portail(acte, langue, sans_montant):
    """Retire du portail UNE version (avec ou sans montant) du PDF de
    ``acte`` dans ``langue``. Best-effort."""
    try:
        from apps.ged import services as ged_services
        # Tous les documents de cette version, corbeille comprise : un PDF
        # mis en corbeille puis redéposé laisse DEUX documents, et celui
        # qu'on restaurerait ne doit pas revenir partagé.
        from apps.ged.selectors import documents_par_source
        for document in documents_par_source(
                acte.company, source_id=acte.pk, vivants=False,
                source_type=source_ged(acte, langue,
                                       sans_montant=sans_montant)):
            ged_services.retirer_partage_client_portail(document)
    except Exception:  # noqa: BLE001 — partage best-effort
        logger.exception('contrats : retrait du portail impossible '
                         '(acte %s, %s)', acte.pk, langue)


# ── Gardes ──────────────────────────────────────────────────────────────────

def _verrouiller(acte):
    # ``of=('self',)`` : verrou sur l'acte seul — Postgres refuse FOR UPDATE
    # sur le côté nullable d'une jointure externe (devis, client).
    return (_modele_acte().objects.select_for_update(of=('self',))
            .select_related('chantier', 'chantier__devis',
                            'chantier__client', 'chantier__company')
            .get(pk=acte.pk))


def _garde_chantier(acte):
    if acte.chantier.annule or acte.statut == T.ANNULE:
        raise ErreurActe(T.CODE_CHANTIER_ANNULE, 'Chantier annulé')


def _garde_brouillon(acte):
    if acte.statut == T.SIGNE:
        raise ErreurActe(T.CODE_DEJA_SIGNE, 'Cet acte est déjà signé.')
    if acte.statut != T.BROUILLON:
        raise ErreurActe(T.CODE_ACTE_FIGE,
                         'Cet acte est émis : rouvrez-le pour le modifier.')


def jumelle_emise(acte):
    """La variante jumelle d'une livraison est-elle émise ou signée ?"""
    if acte.type != T.LIVRAISON:
        return False
    return _modele_acte().objects.filter(
        company=acte.company_id, chantier=acte.chantier_id, type=T.LIVRAISON,
        statut__in=(T.EMIS, T.SIGNE)).exclude(pk=acte.pk).exists()


def motif_refus_emission(acte, lecture, *, jumelle=None):
    """``(code, detail)`` qui empêche l'émission d'un brouillon, ou None —
    la même règle sert ``peut_emettre`` (``jumelle`` : déjà connue de
    l'appelant, sinon lue)."""
    from .rendu import composants as C
    vente = lecture.vente()
    if vente is None:
        return (T.CODE_SANS_DEVIS,
                "Ce chantier n'a pas de devis accepté : le prix et "
                "l'échéancier sont à préciser.")
    if acte.type == T.CLOTURE:
        reste = K.reste_du(vente)
        if reste and reste > 0:
            return (T.CODE_SOLDE_NON_REGLE,
                    f'Le prix n\'est pas réglé en totalité : '
                    f'{C.montant(reste)} restent dus. Enregistrez le paiement '
                    f'du solde avant d\'émettre le quitus.')
    manque = K.paiement_suppose(acte, vente)
    if manque:
        # Signée, cette version vaut reçu contre la société : jamais sur une
        # supposition.
        return (T.CODE_PAIEMENT_NON_ENREGISTRE,
                f"Cette version dit que {C.montant(manque['cible'])} sont "
                f"réglés, mais l'ERP n'a enregistré que "
                f"{C.montant(manque['paye'])} de paiements. Enregistrez les "
                f"paiements reçus avant de l'émettre, ou émettez la version "
                f"« reste à régler ».")
    if jumelle_emise(acte) if jumelle is None else jumelle:
        return (T.CODE_ETAT,
                "L'autre version de la livraison est déjà émise : rouvrez-la "
                "d'abord.")
    figes = K.montants_figes(acte, lecture)
    if figes:
        return (T.CODE_MONTANT_FIGE, K.message_montants_figes(figes))
    return None


# ── Modifier ────────────────────────────────────────────────────────────────

def modifier(acte, surcharges, user=None, langue='fr', passe_outre=False):
    """Applique des personnalisations à un BROUILLON : chaque section reçue
    remplace la sienne, ``None`` la remet au défaut. Les articles et le quitus
    reçus sont la liste que l'écran affichait, corrigée : la correction est
    rejouée sur les gabarits de ce qui était affiché
    (``contenu.personnaliser``), pour qu'un texte corrigé ne fige jamais une
    valeur de la vente et qu'un article non touché suive les options.

    Passe-outre du directeur (``passe_outre`` accordé par la vue) : un acte
    ÉMIS est modifié puis réémis dans la même transaction (tout ou rien : une
    ré-émission refusée ne change rien et rend sa raison) ; un acte SIGNÉ est
    rouvert (version signée conservée) et reste un brouillon à faire signer.
    Sur la clôture, des durées de garantie qui diffèrent de celles d'un
    contrat émis ou signé sont, pour le Directeur, un gel à passer outre :
    accordé, elles sont portées au contrat — réémis s'il était émis, rouvert
    s'il était signé. Pour l'équipe rien ne change (le contrat émis ou signé
    garde ses durées, en silence). Rend l'acte ; ``acte.avertissements_depot``
    porte les avertissements d'une ré-émission."""
    try:
        propre = G.valider_surcharges(acte.type, surcharges, langue)
    except G.ContenuInvalide as exc:
        raise ErreurActe(T.CODE_CONTENU_INVALIDE, str(exc), 400)
    garanties = propre.get('garanties') if langue == 'fr' else None
    avertissements = []
    with transaction.atomic():
        # Le contrat AVANT l'acte (ordre de création du dossier) : deux
        # enregistrements ne se croisent jamais sur leurs verrous.
        contrat = (_contrat_du_chantier(acte) if acte.type == T.CLOTURE
                   and isinstance(garanties, list) else None)
        acte = _verrouiller(acte)
        _garde_chantier(acte)
        contrat_gele = (contrat is not None
                        and contrat.statut in (T.EMIS, T.SIGNE)
                        and PO.est_directeur(user)
                        and K.garanties_du_contrat_changees(contrat,
                                                            garanties))
        _franchir_gels_modification(acte, contrat if contrat_gele else None,
                                    passe_outre)
        reemettre = acte.statut == T.EMIS
        # Lu avant que la réouverture n'efface qui a signé, et quand.
        rouvert = (H.phrase_reouverture(acte) if acte.statut == T.SIGNE
                   else '')
        if acte.statut != T.BROUILLON:
            _tracer(acte, "Modification d'un acte "
                    + ('signé (rouvert)' if acte.statut == T.SIGNE
                       else 'émis (réémis)'), user)
            _remettre_en_brouillon(acte, user)
        champ = 'surcharges_ar' if langue == 'ar' else 'surcharges'
        setattr(acte, champ, K.personnaliser(acte, propre, langue))
        acte.save(update_fields=[champ, 'updated_at'])
        if contrat is not None and contrat.statut == T.BROUILLON:
            _porter_garanties_au_contrat(contrat, garanties)
        elif contrat_gele:
            avertissements += _porter_garanties_au_contrat_fige(
                contrat, garanties, user)
        elif acte.type == T.CONTRAT and isinstance(garanties, list):
            _poser_duree_au_chantier(acte, garanties)
        if reemettre:
            acte, depot = emettre(acte, user, trace='')
            H.noter_geste(acte, 'modifié et réémis', user)
            avertissements += depot
        H.noter(acte, rouvert, user)
    acte.avertissements_depot = avertissements
    return acte


def _franchir_gels_modification(acte, contrat_gele, passe_outre):
    """Les gels par statut d'une modification : l'acte émis ou signé, et le
    contrat émis ou signé dont la clôture change les durées (Directeur
    seulement). Sans passe-outre, le 409 de l'équipe — la conséquence de
    TOUT le geste annoncée au Directeur ; accordé, rien n'est levé."""
    if passe_outre:
        return
    effets = []
    if acte.statut != T.BROUILLON:
        effets.append(_effet_modification(acte))
    if contrat_gele is not None:
        effets.append(_effet_garanties_au_contrat(contrat_gele))
    effet = ' '.join(effets)
    if acte.statut == T.SIGNE:
        raise ErreurActe(T.CODE_DEJA_SIGNE, 'Cet acte est déjà signé.',
                         effet=effet)
    if acte.statut != T.BROUILLON:
        raise ErreurActe(T.CODE_ACTE_FIGE,
                         'Cet acte est émis : rouvrez-le pour le modifier.',
                         effet=effet)
    if contrat_gele is not None:
        etat = 'signé' if contrat_gele.statut == T.SIGNE else 'émis'
        raise ErreurActe(
            T.CODE_DEJA_SIGNE if contrat_gele.statut == T.SIGNE
            else T.CODE_ACTE_FIGE,
            f'Le contrat est {etat} : les durées de garantie ne se règlent '
            f'plus sur le certificat.', effet=effet)


def _contrat_du_chantier(acte):
    """Le CONTRAT du chantier de ``acte``, verrouillé, quel que soit son
    statut ; None sans contrat (ou annulé)."""
    return (_modele_acte().objects.select_for_update(of=('self',))
            .select_related('chantier', 'chantier__devis',
                            'chantier__client', 'chantier__company')
            .filter(company=acte.company_id, chantier=acte.chantier_id,
                    type=T.CONTRAT)
            .exclude(statut=T.ANNULE).order_by('pk').first())


def _contrat_brouillon(acte):
    """Le CONTRAT du chantier de ``acte``, verrouillé, tant qu'il est un
    brouillon ; None sans contrat ou s'il est émis, signé ou annulé."""
    contrat = _contrat_du_chantier(acte)
    if contrat is None or contrat.statut != T.BROUILLON:
        return None
    return contrat


def _porter_garanties_au_contrat(contrat, garanties):
    """Une garantie par chantier : les lignes et les durées enregistrées sur
    la clôture deviennent celles du contrat encore brouillon (la clôture les
    lit sur lui — sans cela 36 mois tapés revenaient à 24 à l'écran). La
    durée de pose retenue s'écrit aussi sur le chantier (le SAV compte la
    même)."""
    lignes = K.garanties_portees_au_contrat(contrat, garanties)
    if lignes is None:
        return
    contrat.surcharges = dict(contrat.surcharges or {}, garanties=lignes)
    contrat.save(update_fields=['surcharges', 'updated_at'])
    _poser_duree_au_chantier(contrat, lignes)


def _porter_garanties_au_contrat_fige(contrat, garanties, user=None):
    """Passe-outre du directeur accordé : le contrat émis ou signé
    (verrouillé) reçoit les durées de la clôture — émis : rouvert, porté,
    réémis (version suivante) ; signé : rouvert (version signée conservée),
    porté, laissé brouillon à faire signer. Une ré-émission refusée lève
    ``ErreurActe`` : la transaction de l'appelant défait tout. Rend les
    avertissements du dépôt."""
    reemettre = contrat.statut == T.EMIS
    rouvert = '' if reemettre else H.phrase_reouverture(contrat)
    _tracer(contrat, 'Durée de garantie du certificat portée au contrat '
            + ('signé (rouvert)' if contrat.statut == T.SIGNE
               else 'émis (réémis)'), user)
    _remettre_en_brouillon(contrat, user)
    _porter_garanties_au_contrat(contrat, garanties)
    if not reemettre:
        H.noter(contrat, rouvert, user)
        return []
    contrat, avertissements = emettre(contrat, user, trace='')
    H.noter_geste(contrat, 'réémis avec les durées de garantie du certificat',
                  user)
    return avertissements


def _duree_de_pose(lignes):
    """Les mois de la ligne ``installation`` d'une liste de garanties, ou
    None (ligne absente, durée non chiffrée)."""
    for g in lignes or []:
        if isinstance(g, dict) and g.get('cle') == 'installation':
            mois = g.get('duree_mois')
            return mois if isinstance(mois, int) and mois > 0 else None
    return None


def _poser_duree_au_chantier(contrat, lignes):
    """La durée de pose du CONTRAT écrite sur le chantier
    (``Installation.garantie_installation_mois``, lu par le SAV et par
    ``contenu._garantie_installation``) : contrat, certificat et chantier
    disent la même."""
    mois = _duree_de_pose(lignes)
    if mois is None:
        return
    from apps.installations import services_garantie
    if services_garantie.poser_garantie_installation_mois(
            contrat.company_id, contrat.chantier_id, mois):
        contrat.chantier.garantie_installation_mois = mois


# ── Émettre / rouvrir ───────────────────────────────────────────────────────

def _json_canonique(contenu):
    return json.dumps(contenu, sort_keys=True, ensure_ascii=False,
                      separators=(',', ':')).encode('utf-8')


def empreinte(contenu):
    """SHA-256 du JSON canonique d'un contenu figé (clés triées)."""
    return hashlib.sha256(_json_canonique(contenu or {})).hexdigest()


def emettre(acte, user=None, sans_montant=False, trace='émis'):
    """Brouillon → émis : fige le contenu français et sa traduction arabe,
    rend et dépose les deux PDF en GED, les partage au portail du client.
    Rend ``(acte, avertissements)``. ``sans_montant`` (D-CHL5-18 : émis par
    qui ne voit pas les prix de vente) : livraison et réception sont figées
    dans leur version sans montant ; sinon la version à montants (une
    émission du bureau remet donc celle-ci en vigueur). ``trace`` : le geste
    dit à l'historique du chantier ('' : l'appelant dit le sien)."""
    with transaction.atomic():
        if acte.type == T.LIVRAISON:
            # Les deux variantes verrouillées (ordre stable) AVANT le
            # contrôle de la jumelle : deux émissions simultanées ne peuvent
            # pas passer chacune de leur côté.
            list(_modele_acte().objects.select_for_update()
                 .filter(company=acte.company_id, chantier=acte.chantier_id,
                         type=T.LIVRAISON)
                 .order_by('pk').values_list('pk', flat=True))
        acte = _verrouiller(acte)
        _garde_chantier(acte)
        _garde_brouillon(acte)
        lecture = K.Lecture(acte.chantier)
        refus = motif_refus_emission(acte, lecture)
        if refus:
            raise ErreurActe(*refus)
        acte.contenu = K.construire_contenu(acte, 'fr', lecture)
        acte.contenu_ar = K.construire_contenu(acte, 'ar', lecture)
        # ACTR65 — le jour de l'émission, figé : le cadre de la société le dit.
        acte.contenu['emis_le'] = acte.contenu_ar['emis_le'] = (
            timezone.localdate().isoformat())
        acte.sans_montant = False
        if sans_montant and acte.type in T.TYPES_SANS_MONTANT:
            _retirer_les_montants(acte)
        acte.statut = T.EMIS
        acte.emis_le = timezone.now()
        acte.emis_par = user if getattr(user, 'pk', None) else None
        acte.preuve = {**(acte.preuve or {}), IC.CLE_CLIENT: acte.chantier.client_id}
        acte.save(update_fields=['contenu', 'contenu_ar', 'statut', 'emis_le',
                                 'emis_par', 'preuve', 'sans_montant',
                                 'updated_at'])
        # Une durée déjà posée au chantier n'est jamais écrasée.
        if acte.type == T.CONTRAT and not acte.chantier.garantie_installation_mois:
            _poser_duree_au_chantier(acte, acte.contenu.get('garanties'))
    H.noter_geste(acte, trace, user)
    return acte, deposer_pdfs(acte, user)


def _retirer_les_montants(acte):
    """D-CHL5-18 — les contenus figés de ``acte`` deviennent leur version
    sans montant (sans sauvegarde)."""
    fr, ar = (faits_chantier.contenu_fige(acte, k) for k in ('fr', 'ar'))
    acte.contenu = K.sans_montant(fr)
    acte.contenu_ar = K.sans_montant(ar) or None
    acte.sans_montant = True


def _passer_sans_montant(acte, sans_montant):
    """Avant la signature par qui ne voit pas les prix de vente (ou par
    son lien) : un acte émis par le bureau avec ses montants est signé dans
    sa version sans montant — c'est elle que garde la preuve. Son PDF à
    montants quitte le portail du client (un seul acte en vigueur)."""
    if (not sans_montant or acte.sans_montant
            or acte.type not in T.TYPES_SANS_MONTANT):
        return
    retirer_du_portail(acte)
    _retirer_les_montants(acte)
    acte.save(update_fields=['contenu', 'contenu_ar', 'sans_montant',
                             'updated_at'])


def rouvrir(acte, user=None, passe_outre=False,
            geste="Réouverture d'un acte signé", trace=True):
    """Émis (non signé) → brouillon ; la ré-émission portera ``version + 1``.

    Signé : refusé à l'équipe ; passe-outre du directeur accordé → rouvert
    lui aussi, sa version signée et sa preuve conservées
    (``preuve['versions_signees']``), à faire signer de nouveau. ``trace``
    faux : l'appelant pose lui-même la ligne du chantier."""
    from ..models import ActeContractuel
    with transaction.atomic():
        acte = (ActeContractuel.objects.select_for_update(of=('self',))
                .select_related('chantier').get(pk=acte.pk))
        _garde_chantier(acte)
        if acte.statut == T.SIGNE:
            if not passe_outre:
                raise ErreurActe(T.CODE_DEJA_SIGNE,
                                 'Cet acte est signé : il ne se rouvre pas.',
                                 effet=EFFET_REOUVERTURE_SIGNE)
            _tracer(acte, geste, user)
        elif acte.statut != T.EMIS:
            raise ErreurActe(T.CODE_ETAT, "Cet acte n'est pas émis.")
        texte = H.phrase_reouverture(acte) if trace else ''
        _remettre_en_brouillon(acte, user)
    H.noter(acte, texte, user)
    return acte


def regenerer(acte, user=None, passe_outre=False, sans_montant=False):
    """Émis (non signé) → émis de nouveau, en UN geste : le contenu figé et
    les PDF sont refaits avec les textes et les données d'aujourd'hui
    (``version + 1``), sans passer par le brouillon à l'écran. Tout ou rien :
    si la ré-émission est refusée (montant figé, paiement manquant, devis
    absent…), l'acte émis reste exactement ce qu'il était. Rend
    ``(acte, avertissements)``.

    Signé : refusé à l'équipe ; passe-outre du directeur accordé → rouvert
    (version signée conservée) puis réémis, à faire signer de nouveau."""
    version = acte.version
    try:
        with transaction.atomic():
            return emettre(rouvrir(acte, user, passe_outre=passe_outre,
                                   geste="Régénération d'un acte signé",
                                   trace=False),
                           user, sans_montant=sans_montant, trace='régénéré')
    except ErreurActe as exc:
        if exc.code == T.CODE_DEJA_SIGNE:
            raise ErreurActe(
                T.CODE_DEJA_SIGNE,
                'Cet acte est signé : il ne se régénère pas.',
                effet=(f"L'acte est refait avec les textes et les données "
                       f"du jour et réémis (version {version + 1}), à faire "
                       f"signer de nouveau ; ses PDF signés sont retirés du "
                       f"portail du client jusqu'à sa nouvelle signature : le "
                       f"client y voit la version réémise (version "
                       f"{version + 1}), non signée ; la version signée et sa "
                       f"preuve restent conservées.")) from exc
        raise


# ── Signer ──────────────────────────────────────────────────────────────────

def _valider_trace(signature):
    if not isinstance(signature, str) or not signature.startswith(
            PREFIXE_SIGNATURE):
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image PNG attendue (data:image/png;base64,…).',
                         400)
    if len(signature) > TAILLE_MAX_SIGNATURE:
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image trop lourde.', 400)
    try:
        octets = base64.b64decode(signature[len(PREFIXE_SIGNATURE):],
                                  validate=True)
    except (binascii.Error, ValueError):
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image illisible.', 400)
    if not octets.startswith(b'\x89PNG'):
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image PNG attendue.', 400)
    # Quelques octets peuvent annoncer une image géante : la dessiner dans le
    # PDF épuiserait la mémoire du serveur, à chaque lecture de l'acte.
    dims = _dimensions_png(octets)
    if dims and (max(dims) > COTE_MAX_SIGNATURE
                 or dims[0] * dims[1] > PIXELS_MAX_SIGNATURE):
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image trop grande.', 400)
    try:
        visible = _trace_visible(octets, dims)
    except Exception:  # noqa: BLE001 — image venue d'un client sans compte
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : image illisible.', 400)
    if not visible:
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Signature : le tracé est vide.', 400)


def _trace_visible(octets, dims):
    """Ce PNG porte-t-il au moins un pixel ni transparent ni blanc ? Un trait
    fin, gris ou presque effacé suffit. Lève si l'image ne se lit pas, ou si
    le lecteur lui trouve d'autres dimensions que ``dims``, celles que
    l'appelant a bornées (un second en-tête peut en annoncer de géantes)."""
    from PIL import Image, ImageChops
    with Image.open(io.BytesIO(octets), formats=['PNG']) as image:
        if image.size != dims:
            raise ValueError('dimensions contradictoires')
        # Le moteur de PDF règle Pillow pour compléter en silence une image
        # tronquée : ce contrôle des blocs, lui, la refuse toujours.
        image.verify()
    with Image.open(io.BytesIO(octets), formats=['PNG']) as image:
        rouge, vert, bleu, alpha = image.convert('RGBA').split()
    sombre = ImageChops.darker(ImageChops.darker(rouge, vert), bleu)
    encre = ImageChops.multiply(sombre.point(lambda v: 255 * (v < 255)),
                                alpha.point(lambda v: 255 * (v > 0)))
    return encre.getbbox() is not None


def _dimensions_png(octets):
    """(largeur, hauteur) qu'annonce l'en-tête d'un PNG, ou None s'il n'en a
    pas (image tronquée : ``_trace_visible`` la refuse comme illisible)."""
    if len(octets) < 24 or octets[12:16] != b'IHDR':
        return None
    return (int.from_bytes(octets[16:20], 'big'),
            int.from_bytes(octets[20:24], 'big'))


def _valider_nom(nom):
    nom = (nom or '').strip() if isinstance(nom, str) else ''
    if not nom:
        raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                         'Le nom du signataire est obligatoire.', 400)
    return nom[:150]


def _refus_document_modifie():
    return ErreurActe(
        T.CODE_DOCUMENT_MODIFIE,
        'Ce document a été mis à jour depuis votre lecture : rechargez '
        'la page, relisez-le, puis signez.')


def _garde_signature(acte, version=None):
    """Les refus d'une signature recueillie par l'équipe, acte VERROUILLÉ.
    ``version`` : celle que l'écran affichait ; un acte réémis entre-temps
    n'est pas signé (il ne dit plus ce que le client a lu)."""
    _garde_chantier(acte)
    if acte.statut == T.SIGNE:
        raise ErreurActe(T.CODE_DEJA_SIGNE, 'Cet acte est déjà signé.')
    if acte.type == T.CLOTURE:
        raise ErreurActe(T.CODE_ETAT,
                         "Le quitus se remet au client : il ne se signe pas.")
    if acte.statut != T.EMIS:
        raise ErreurActe(T.CODE_ETAT,
                         "Émettez l'acte avant de le faire signer.")
    if version is not None and version != acte.version:
        raise _refus_document_modifie()
    if autre := IC.avertissement_autre_client(acte):
        raise ErreurActe(T.CODE_ETAT, autre[0])


#: Ce que le PDF imprime sous la signature du client, selon la façon dont
#: elle a été recueillie, avant l'empreinte du document signé.
_MENTIONS_DE_SIGNATURE = {T.MODE_SUR_PLACE: '',
                          T.MODE_PAPIER: ' · signé sur papier',
                          T.MODE_DISTANCE: ' · signé à distance'}


def _poser_signature(acte, *, nom, image, mode, signe_le, user, ip, agent,
                     lieu='', lecture=None):
    """``lecture`` : ce que la preuve garde en plus quand le client a signé
    sans compte (langue et empreinte lues, consentement)."""
    # Ce que le client a LU (écran, PDF, lien) : c'est ce qu'il signe.
    fr = faits_chantier.contenu_fige(acte, 'fr') or {}
    ar = faits_chantier.contenu_fige(acte, 'ar') or {}
    sha = empreinte(fr)
    sha_ar = empreinte(ar) if ar else ''
    jour = timezone.localtime(signe_le).date().isoformat()
    trace = f'{_MENTIONS_DE_SIGNATURE[mode]} · empreinte {sha[:16]}'
    signature = {'image': image or None, 'nom': nom, 'signe_le': jour,
                 'preuve': trace}
    if lieu:  # ACTR42 : avec la signature, jamais dans le contenu lu
        signature['lieu'] = lieu
    for contenu in (fr, ar):
        if not contenu:
            continue
        contenu.setdefault('signatures', {})['client'] = dict(signature)
    acte.contenu = fr
    acte.contenu_ar = ar or None
    acte.statut = T.SIGNE
    acte.signe_le = signe_le
    acte.signataire_nom = nom
    acte.signature_client = image or ''
    acte.mode_signature = mode
    # Les versions signées d'avant une réouverture par le Directeur restent.
    # La fiche client notée à l'émission aussi (``identite_client``).
    gardees = {k: v for k, v in (acte.preuve or {}).items()
               if k in (T.CLE_VERSIONS_SIGNEES, IC.CLE_CLIENT) and v}
    acte.preuve = {
        'empreinte_sha256': sha, 'empreinte_sha256_ar': sha_ar,
        'ip': (ip or '')[:64], 'agent': (agent or '')[:300],
        'utilisateur_id': getattr(user, 'pk', None), 'mode': mode,
        'enregistre_le': timezone.now().isoformat(),
        **(lecture or {}), **gardees,
    }
    acte.save(update_fields=[
        'contenu', 'contenu_ar', 'statut', 'signe_le', 'signataire_nom',
        'signature_client', 'mode_signature', 'preuve', 'updated_at'])


def signer_sur_place(acte, *, signature_client, signataire_nom, lieu='',
                     version=None, user=None, ip='', agent='',
                     sans_montant=False):
    """Émis → signé, signature tracée sur place, sur la ``version`` que
    l'écran affichait. Rend ``(acte, avertissements)``."""
    _valider_trace(signature_client)
    nom = _valider_nom(signataire_nom)
    lieu = (lieu or '').strip()[:120] if isinstance(lieu, str) else ''
    with transaction.atomic():
        acte = _verrouiller(acte)
        _garde_signature(acte, version)
        _passer_sans_montant(acte, sans_montant)
        _poser_signature(acte, nom=nom, image=signature_client,
                         mode='sur_place', signe_le=timezone.now(), user=user,
                         ip=ip, agent=agent, lieu=lieu)
    H.noter_geste(acte, f'signé sur place par {nom}', user)
    return acte, deposer_pdfs(acte, user, apres_signature=True)


def marquer_signe_papier(acte, *, signataire_nom, signe_le=None, version=None,
                         user=None, ip='', agent='', sans_montant=False):
    """Émis → signé, signature sur papier (date du jour par défaut), sur la
    ``version`` que l'écran affichait. Rend ``(acte, avertissements)``."""
    nom = _valider_nom(signataire_nom)
    jour, quand = None, timezone.now()
    if signe_le not in (None, ''):
        jour = G._date(signe_le) if isinstance(signe_le, str) else None
        if jour is None or len(signe_le) != 10:
            raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                             'Date de signature : AAAA-MM-JJ attendue.', 400)
        if jour > timezone.localdate():
            raise ErreurActe(T.CODE_CONTENU_INVALIDE,
                             'La date de signature ne peut pas être future.',
                             400)
        quand = timezone.make_aware(datetime.combine(jour, time(12, 0)))
    with transaction.atomic():
        acte = _verrouiller(acte)
        _garde_signature(acte, version)
        emis = timezone.localdate(acte.emis_le) if acte.emis_le else None
        if jour and emis and jour < emis:
            from .rendu import composants as C
            raise ErreurActe(
                T.CODE_CONTENU_INVALIDE,
                "La date de signature ne peut pas précéder l'émission du "
                f'document ({C.date_longue(emis)}).', 400)
        _passer_sans_montant(acte, sans_montant)
        _poser_signature(acte, nom=nom, image='', mode='papier',
                         signe_le=quand, user=user, ip=ip, agent=agent)
    H.noter_geste(acte, f'signé sur papier par {nom}', user)
    return acte, deposer_pdfs(acte, user, apres_signature=True)


class LienPublicMort(Exception):
    """L'acte que nomme un lien public ne se montre plus au client (rouvert,
    annulé, chantier annulé) : la vue répond son 404 neutre, sans rien dire
    de la cause."""


def contenu_du_lien(acte, langue, sans_montant=False):
    """Le contenu figé que lit le client de ce lien : la version sans
    montant pour un lien remis sans montant (D-CHL5-18)."""
    contenu = faits_chantier.contenu_fige(acte, langue) or {}
    if (sans_montant and acte.type in T.TYPES_SANS_MONTANT
            and not contenu.get('sans_montant')):
        return K.sans_montant(contenu) or {}
    return contenu


def _garde_distance(acte, langue, empreinte_lue, sans_montant=False):
    """Les refus d'une signature venue du lien public, acte verrouillé."""
    from . import liens
    if not liens.envoyable(acte):
        raise LienPublicMort()
    if acte.statut == T.SIGNE:
        raise ErreurActe(T.CODE_DEJA_SIGNE, 'Ce document est déjà signé.')
    if acte.type not in T.TYPES_SIGNABLES_A_DISTANCE:
        raise ErreurActe(T.CODE_ETAT,
                         'Ce document vous est remis : il ne se signe pas.')
    contenu = contenu_du_lien(acte, langue, sans_montant)
    if not empreinte_lue or empreinte_lue != empreinte(contenu):
        raise _refus_document_modifie()


def signer_a_distance(acte, *, signature_client, signataire_nom, langue='fr',
                      empreinte_lue='', lien_prepare_le='', ip='', agent='',
                      sans_montant=False):
    """Émis → signé par le client lui-même, depuis le lien public reçu par
    WhatsApp (sans compte : aucun utilisateur). ``empreinte_lue`` est celle
    du document que sa page affichait : un acte refait entre-temps n'est pas
    signé. ``lien_prepare_le`` : la date du lien, gardée par la preuve. Rend
    ``(acte, avertissements)`` ; ``LienPublicMort`` si l'acte ne se montre
    plus."""
    _valider_trace(signature_client)
    nom = _valider_nom(signataire_nom)
    with transaction.atomic():
        acte = _verrouiller(acte)
        _garde_distance(acte, langue, empreinte_lue, sans_montant)
        _passer_sans_montant(acte, sans_montant)
        _poser_signature(
            acte, nom=nom, image=signature_client, mode=T.MODE_DISTANCE,
            signe_le=timezone.now(), user=None, ip=ip, agent=agent,
            lecture={'langue_lue': langue, 'empreinte_lue': empreinte_lue,
                     'consentement': True,
                     'lien_prepare_le': lien_prepare_le})
    return acte, deposer_pdfs(acte, None, apres_signature=True)


# ── GED et portail ──────────────────────────────────────────────────────────

def source_ged(acte, langue='fr', sans_montant=None):
    """La source GED du PDF figé. Version sans montant (D-CHL5-18) : un
    document à part, que ``ged.selectors`` montre à qui ne voit pas les prix
    de vente — ses versions n'ont jamais porté de montant."""
    gabarit = T.SOURCE_GED_AR if langue == 'ar' else T.SOURCE_GED
    if sans_montant is None:
        sans_montant = acte.sans_montant
    suffixe = T.SUFFIXE_SANS_MONTANT if sans_montant else ''
    return gabarit.format(type=acte.type) + suffixe


def document_ged(acte, langue='fr'):
    """Document GED VIVANT de l'acte (celui que le dépôt versionne), ou
    None. Un ancien document resté en corbeille ne le cache pas."""
    try:
        from apps.ged.selectors import documents_par_source
        vivants = documents_par_source(
            acte.company, source_type=source_ged(acte, langue),
            source_id=acte.pk)
    except Exception:  # noqa: BLE001 — lecture GED best-effort
        logger.warning('contrats : lecture GED impossible (acte %s)',
                       acte.pk, exc_info=True)
        return None
    return vivants[0] if vivants else None


def documents_ged_des_actes(actes):
    """ACTR62 — ``document_ged`` de chaque acte émis ou signé, dans les deux
    langues, en UNE lecture : ``{(acte.pk, langue): document}``. Le stockage
    n'est pas lu. None si la GED ne répond pas : on ne sait pas, on ne dit
    rien."""
    voulus = {(source_ged(acte, langue), acte.pk): (acte.pk, langue)
              for acte in actes if acte.statut in (T.EMIS, T.SIGNE)
              for langue in T.LANGUES}
    if not voulus:
        return {}
    try:
        from apps.ged import selectors as ged
        from apps.ged.services import SOURCE_ID_KEY, SOURCE_TYPE_KEY
        trouves = {}
        for document in ged.documents_for_company(actes[0].company).filter(
                **{'supprime_le__isnull': True,
                   f'custom_data__{SOURCE_TYPE_KEY}__in':
                       sorted({source for source, _pk in voulus}),
                   f'custom_data__{SOURCE_ID_KEY}__in':
                       sorted({pk for _source, pk in voulus})},
                ).only('pk', 'custom_data').order_by('id'):
            source = (document.custom_data[SOURCE_TYPE_KEY],
                      document.custom_data[SOURCE_ID_KEY])
            if source in voulus:  # le plus ancien vivant est en vigueur
                trouves.setdefault(voulus[source], document)
        return trouves
    except Exception:  # noqa: BLE001 — lecture GED best-effort
        logger.warning('contrats : lecture GED impossible (dossier)',
                       exc_info=True)
        return None


def deposer_pdfs(acte, user=None, apres_signature=False):
    """Rend les PDF figés (français et arabe), les dépose en GED (nouvelle
    version si le contenu a changé) et les partage au portail du client.
    ``apres_signature`` (les trois signatures seulement) : la preuve nomme ces
    PDF. Best-effort : rend la liste des avertissements (vide si tout passe)."""
    from .rendu import pdf_de
    avertissements = []
    for langue in T.LANGUES:
        contenu = faits_chantier.contenu_fige(acte, langue)
        if not contenu:
            continue
        suffixe = ' (traduction arabe)' if langue == 'ar' else ''
        try:
            pdf = pdf_de(contenu)
        except Exception:  # noqa: BLE001 — l'acte reste émis / signé
            logger.exception('contrats : rendu PDF impossible (acte %s, %s)',
                             acte.pk, langue)
            avertissements.append(
                f'Le PDF{suffixe} n\'a pas pu être produit : réessayez le '
                f'téléchargement.')
            continue
        avertissements += _deposer_langue(acte, langue, contenu, pdf, user,
                                          apres_signature)
    return avertissements


def _noter_pdf_signe(acte, langue, document, sha):
    """D-ACTR-9 : la preuve nomme la version GED du PDF signé. Un PDF refait
    plus tard ne passe jamais ici. Relu sous verrou : rien d'autre ne bouge."""
    try:
        with transaction.atomic():
            frais = _verrouiller(acte)
            if (frais.statut, frais.version) != (T.SIGNE, acte.version):
                return
            version = document.versions.filter(checksum=sha).first().version
            frais.preuve.setdefault('pdf_signe', {})[langue] = {
                'document_id': document.pk, 'version': version, 'sha256': sha}
            frais.save(update_fields=['preuve'])
        acte.preuve = frais.preuve
    except Exception:  # noqa: BLE001 — l'acte reste signé, le PDF rangé
        logger.exception('contrats : PDF signé non noté dans la preuve '
                         '(acte %s, %s)', acte.pk, langue)


def _deposer_langue(acte, langue, contenu, pdf, user=None,
                    apres_signature=False):
    """Dépose le PDF figé d'une langue en GED (marqué de la version, du statut,
    de l'empreinte du contenu et du niveau du rendu) et le partage au portail.
    La marque n'est posée que si la GED porte bien CE PDF. Best-effort : rend
    les avertissements."""
    from apps.documents.builders import GED_CABINET_CHANTIERS

    from .rendu import NIVEAU_RENDU
    chantier = acte.chantier
    suffixe = ' (traduction arabe)' if langue == 'ar' else ''
    try:
        from apps.ged import services as ged_services
        nom = f'{T.TITRES[acte.type]} {acte.reference}{suffixe}'
        fichier = acte.reference + ('-ar' if langue == 'ar' else '')
        document, _cree = ged_services.deposit_document(
            company=acte.company, nom=nom,
            source_type=source_ged(acte, langue), source_id=acte.pk,
            contenu_bytes=pdf, mime='application/pdf',
            filename=f'{fichier}.pdf', cabinet_nom=GED_CABINET_CHANTIERS,
            folder_nom=chantier.reference or f'Chantier {chantier.pk}',
            description='Acte du dossier contractuel, figé.',
            created_by=user if getattr(user, 'pk', None) else None,
            versionner_si_modifie=True)
        if not ged_services.derniere_version_identique(
                document, ged_services.compute_checksum(pdf)):
            # La GED refuse sans lever (rétention légale, signature en attente
            # sur le document) : il garde l'ancien PDF. Marqué à jour, il
            # serait servi à la place du contenu figé re-rendu.
            raise RuntimeError('nouvelle version du PDF refusée par la GED')
        document.custom_data = {
            **(document.custom_data or {}),
            'acte_statut': acte.statut, 'acte_version': acte.version,
            'empreinte_sha256': empreinte(contenu), 'langue': langue,
            'niveau_rendu': NIVEAU_RENDU}
        document.save(update_fields=['custom_data'])
    except Exception:  # noqa: BLE001 — l'acte reste émis / signé
        logger.exception('contrats : dépôt GED impossible (acte %s, %s)',
                         acte.pk, langue)
        return [f'Le PDF{suffixe} n\'a pas pu être rangé dans les documents '
                f'du chantier : l\'acte reste '
                f'{acte.get_statut_display().lower()}.']
    if apres_signature:
        _noter_pdf_signe(acte, langue, document,
                         ged_services.compute_checksum(pdf))
    # Une seule version en vigueur au portail : l'autre (avec ou sans
    # montant) n'y reste jamais à côté de celle qu'on vient de ranger.
    _retirer_version_du_portail(acte, langue, not acte.sans_montant)
    if chantier.client_id and not IC.autre_client(acte):
        try:
            ged_services.partager_document_avec_client_portail(
                document, chantier.client_id)
        except Exception:  # noqa: BLE001 — partage best-effort
            logger.exception('contrats : partage portail impossible '
                             '(acte %s, %s)', acte.pk, langue)
            return [f'Le PDF{suffixe} n\'a pas pu être partagé sur l\'espace '
                    f'du client.']
    return []


def document_a_jour(document, acte, contenu, avec_niveau=True):
    """Le document GED porte-t-il le PDF de CE contenu figé (même empreinte,
    même version, même statut), rendu au niveau en vigueur ? Un dépôt raté
    laisse en GED l'ancienne version : elle n'est alors jamais servie. Un PDF
    rangé avant un changement du rendu (niveau absent = 1) non plus : il est
    refait depuis le contenu figé, qui ne bouge pas. ``avec_niveau=False`` :
    le contenu seul (un PDF d'un rendu dépassé reste celui de l'acte)."""
    from .rendu import NIVEAU_RENDU
    marque = getattr(document, 'custom_data', None) or {}
    return (marque.get('empreinte_sha256') == empreinte(contenu)
            and marque.get('acte_version') == acte.version
            and marque.get('acte_statut') == acte.statut
            and (not avec_niveau
                 or marque.get('niveau_rendu', 1) == NIVEAU_RENDU))


def pdf_de_l_acte(acte, langue='fr', deposer=True, sans_montant=False):
    """Octets PDF servis. Acte émis ou signé : le PDF rangé en GED s'il est
    bien celui du contenu figé ; sinon (dépôt raté, stockage muet) le contenu
    figé est re-rendu et le dépôt retenté. Brouillon : le rendu vivant.
    ``deposer=False`` (lien public, lecture sans compte) : rien n'est écrit,
    le contenu figé est seulement re-rendu. ``sans_montant`` (D-CHL5-18) :
    la version sans montant d'une livraison ou d'une réception, rendue sans
    rien déposer quand l'acte en vigueur porte ses montants."""
    from .rendu import pdf_de
    if sans_montant and acte.type in T.TYPES_SANS_MONTANT:
        vivant = K.contenu_de(acte, langue)
        if not vivant.get('sans_montant'):
            return pdf_de(K.sans_montant(vivant))
    contenu = (faits_chantier.contenu_fige(acte, langue)
               if acte.statut in (T.EMIS, T.SIGNE) else None)
    if not contenu:
        return pdf_de(K.contenu_de(acte, langue))
    document = document_ged(acte, langue)
    if document is not None and document_a_jour(document, acte, contenu):
        from apps.documents.builders import _octets_en_vigueur
        try:
            octets = _octets_en_vigueur(document)
        except Exception:  # noqa: BLE001 — repli : rendu du contenu figé
            logger.warning('contrats : octets GED illisibles (acte %s)',
                           acte.pk, exc_info=True)
            octets = None
        if octets:
            return octets
    pdf = pdf_de(contenu)
    if deposer and (document is None
                    or not document_a_jour(document, acte, contenu)):
        _deposer_langue(acte, langue, contenu, pdf)
    return pdf


def rafraichir_pdfs_ranges(actes):
    """Refait le PDF rangé de chaque acte émis ou signé de ``actes`` qui
    n'est plus à jour (rendu d'un niveau dépassé, dépôt raté) : nouvelle
    version en GED, donc aussi sur l'espace du client. Le contenu figé et sa
    preuve ne bougent pas. Idempotent, best-effort : rend
    ``(refaits, en_echec)``."""
    refaits = en_echec = 0
    for acte in actes:
        if acte.statut not in (T.EMIS, T.SIGNE):
            continue
        for langue in T.LANGUES:
            contenu = faits_chantier.contenu_fige(acte, langue)
            if not contenu:
                continue
            document = document_ged(acte, langue)
            if document is not None and document_a_jour(document, acte,
                                                        contenu):
                continue
            try:
                pdf_de_l_acte(acte, langue)
            except Exception:  # noqa: BLE001 — un acte en panne n'arrête rien
                logger.exception('contrats : PDF non refait (acte %s, %s)',
                                 acte.pk, langue)
                en_echec += 1
                continue
            # ``_deposer_langue`` est lui-même best-effort : seul le document
            # relu dit si le PDF refait est bien rangé.
            document = document_ged(acte, langue)
            if document is not None and document_a_jour(document, acte,
                                                        contenu):
                refaits += 1
            else:
                en_echec += 1
    return refaits, en_echec


# ── Modèle de la société ────────────────────────────────────────────────────

#: Sections qui ne passent jamais au modèle : elles décrivent CE chantier.
_HORS_MODELE = frozenset({'lieu', 'date_document', 'livraison', 'reception',
                          'conditions_particulieres', 'reserves'})


def _valeurs_du_chantier(contenus):
    """Textes propres à ce chantier (montants, références, noms, dates) : un
    texte qui en cite un ne devient jamais un modèle de la société."""
    from .rendu import composants as C
    valeurs = set()
    for contenu in contenus:
        langue = contenu.get('langue', 'fr')
        montants = [contenu['prix'].get('total_ttc'), contenu['prix'].get('total_ht')]
        montants += [t.get('montant_ttc') for t in contenu.get('echeancier') or []]
        montants += [v for k, v in (contenu.get('paiement') or {}).items()
                     if k not in T.CLES_PAIEMENT_TEXTE and isinstance(v, str)]
        for m in montants:
            if G._d(m):
                valeurs.add(C.nombre(m, 2))
        for v in (contenu['reference'], contenu['chantier'].get('reference'),
                  contenu['chantier'].get('devis_reference'),
                  contenu['client'].get('nom_complet'),
                  C.date_longue(contenu['chantier'].get('devis_accepte_le'),
                                langue=langue),
                  C.date_longue((contenu.get('delais') or {}).get(
                      'date_limite'), langue=langue)):
            if v:
                valeurs.add(v)
    return valeurs


def _cite(texte, valeurs):
    return any(v in str(texte) for v in valeurs)


def _modele_de_langue(acte, langue, valeurs, ignores):
    surcharges = (acte.surcharges_ar if langue == 'ar' else acte.surcharges) or {}
    sortie = {}
    effectifs = None
    for section, valeur in surcharges.items():
        if section in _HORS_MODELE:
            continue
        if section in ('articles', 'quitus') and effectifs is None:
            # Les textes effectifs, en gabarits contre les textes par
            # défaut : les valeurs de ce chantier y sont des repères ; un
            # texte dont le TEXTE TAPÉ cite encore ce chantier n'est pas
            # repris.
            effectifs = K.textes_pour_modele(acte, langue)
        if section == 'articles':
            gardes = []
            for e in effectifs['articles']:
                if 'paragraphes' in e and _cite(G.texte_litteral(
                        [e['titre']] + e['paragraphes']), valeurs):
                    titre = effectifs['titres'].get(e['cle']) or e['cle']
                    ignores.append(f'article « {titre} »')
                    if e.get('base'):
                        gardes.append({'cle': e['cle']})
                    continue
                gardes.append(e)
            sortie[section] = gardes
        elif section == 'quitus':
            quitus = effectifs['quitus']
            if quitus is None:
                continue
            if _cite(G.texte_litteral(quitus), valeurs):
                ignores.append(T.LIBELLES_SECTIONS.get(section, section))
                continue
            sortie[section] = quitus
        elif section == 'garanties':
            pose = [g for g in valeur if g.get('cle') == 'installation']
            if pose:
                sortie[section] = pose
        elif section == 'delais':
            if valeur.get('detail'):
                sortie[section] = {'detail': valeur['detail']}
        elif section in ('titre', 'conseils_intro', 'entretien', 'constats',
                         'conseils'):
            if _cite(json.dumps(valeur, ensure_ascii=False), valeurs):
                ignores.append(T.LIBELLES_SECTIONS.get(section, section))
                continue
            sortie[section] = valeur
        elif section in ('echeancier_textes', 'paiement'):
            sortie[section] = valeur
        elif langue == 'fr':
            sortie[section] = valeur
    return sortie


def enregistrer_modele(acte, user=None):
    """Les sections de texte de l'acte deviennent le modèle de la société pour
    ce type d'acte (Directeur). Un texte qui cite ce chantier (montant,
    référence, nom, date) n'est pas repris. Rend le message à afficher."""
    from ..models import ModeleActe
    lecture = K.Lecture(acte.chantier)
    contenus = [K.construire_contenu(acte, 'fr', lecture),
                K.construire_contenu(acte, 'ar', lecture)]
    valeurs = _valeurs_du_chantier(contenus)
    ignores, propres = [], []
    fr, ar = (ML.sans_textes_de_version(
        _modele_de_langue(acte, langue, valeurs, ignores), acte.type, propres)
        for langue in ('fr', 'ar'))
    ModeleActe.objects.update_or_create(
        company=acte.company, type=acte.type,
        defaults={'surcharges': fr, 'surcharges_ar': ar,
                  'updated_by': user if getattr(user, 'pk', None) else None})
    message = (f'Modèle enregistré : les prochains actes « '
               f'{T.TITRES[acte.type]} » partiront de ces textes.')
    if ignores:
        message += (' Non repris, car ils citent ce chantier : '
                    + ', '.join(dict.fromkeys(ignores)) + '.')
    if propres:
        message += (' Non repris, car ils sont propres à cette version de la '
                    'livraison : ' + ', '.join(dict.fromkeys(propres)) + '.')
    return message


def texte_sans_montant(texte, langue='fr', mention=None, expression=False):
    """P45-01 — LA détection d'un montant écrit dans un texte libre, servie
    aux autres apps (fil et réserves du chantier) : chaque ligne qui en porte
    un est remplacée en entier par ``mention`` (défaut : celle des actes)."""
    from .faits_chantier import texte_sans_montant as _regle
    return _regle(texte, langue, mention, expression)
