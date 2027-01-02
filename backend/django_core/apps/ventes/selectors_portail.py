"""Sélecteurs LECTURE SEULE du portail client (devis et factures du client,
payabilité, résumé du portail) — sortis de ``apps/ventes/selectors.py`` par
SPL147 (déplacement pur, corps inchangés ; propriétaire : documents).

Les autres apps continuent de lire ces fonctions par la FAÇADE
``apps.ventes.selectors`` (ré-export en fin de fichier) ; ce module est PLAT :
aucun import de ``.selectors`` en tête (cycle).
"""
import logging

from django.utils.dateparse import parse_datetime
from django.utils.timezone import localtime

logger = logging.getLogger(__name__)


# ── NTPRT10/NTPRT11 — Lectures self-service du PORTAIL CLIENT ───────────────
#
# Point d'entrée cross-app UNIQUE de ``apps.portail`` sur les documents
# ``ventes`` (jamais un import de ``apps.ventes.models`` depuis portail).
# Lecture SEULE et volontairement PAUVRE : uniquement ce qu'un client peut voir
# de SON dossier. Aucun champ de coût/marge n'y figure (``prix_achat``,
# ``marge``… ne sortent JAMAIS vers un écran client — registre
# ``core.permissions.SENSITIVE_FIELDS``), ni aucune donnée interne
# (propriétaire, notes, portée de visibilité).
#
# Les fonctions exigent ``company`` ET ``client_id`` : un ``client_id`` absent
# renvoie VIDE, jamais tous les documents de la société.

def devis_envoyes_du_client(company_id, client_id):
    """QJR590 — devis ACTIFS au statut « envoyé » d'un client (borné
    société) : ceux dont le client a déjà reçu un exemplaire et qui reçoivent
    une trace « corrigé après envoi » quand l'identité client est corrigée.
    Un accepté garde son exemplaire signé figé (exclu)."""
    from .models import Devis

    if not company_id or not client_id:
        return []
    return list(Devis.objects.filter(
        company_id=company_id, client_id=client_id, is_active=True,
        statut=Devis.Statut.ENVOYE))


def devis_du_client_portail(company, client_id, *, limit=200,
                            avec_conditions=True):
    """NTPRT10 — Devis visibles par le client ``client_id`` sur son portail.

    Les BROUILLONS internes sont EXCLUS : un devis non envoyé n'a jamais été
    montré au client, l'exposer serait une fuite de travail en cours.

    APDF35 — ``avec_conditions`` : chaque ligne porte ``conditions_titre`` et
    ``conditions`` (:func:`_conditions_portail`) ; la recherche et l'export,
    qui ne les affichent pas, passent ``False`` (aucun rendu moteur).
    """
    from .domain.cycle_vie import exige_identite_entreprise
    from .models import Devis

    if company is None or not client_id:
        return []
    # QJR520 — une version remplacée n'est plus listée à côté de sa
    # remplaçante (is_active=True). ADVS37 (D-ADEV-1=a) — sauf la vente signée
    # en vigueur : une V1 acceptée reste listée tant que sa V2 n'est pas signée.
    from django.db.models import Q
    from .selectors import devis_signes_en_vigueur
    en_vigueur = devis_signes_en_vigueur(company).filter(
        client_id=client_id).values('pk')
    qs = (Devis.objects
          .filter(Q(is_active=True) | Q(pk__in=en_vigueur),
                  company=company, client_id=client_id)
          .exclude(statut=Devis.Statut.BROUILLON)
          .order_by('-date_creation')[:limit])
    return [{
        'id': d.id,
        'reference': d.reference,
        'statut': d.statut,
        'statut_display': d.get_statut_display(),
        'date_creation': d.date_creation,
        'date_validite': d.date_validite,
        'total_ttc': str(d.total_ttc),
        'accepte': d.statut == Devis.Statut.ACCEPTE,
        # ERR-PORTAIL-ACCEPTER-DEVIS-REFUSE (contrat ``mes_devis_liste.json``)
        # — LE verdict « ce devis peut être accepté » que l'écran lit pour
        # afficher « Accepter » : mêmes règles que ``accept_devis`` (statut en
        # cours + non expiré), jamais une liste de statuts côté front.
        'acceptable': _acceptable_portail(d),
        # T2-05 (revue tour 2) — POURQUOI pas de bouton « Accepter » quand la
        # seule raison est la visite : ``visite_avant_signature`` (même
        # règle ``signature_ouverte`` que ``acceptable``), sinon null.
        'motif_non_acceptable': _motif_non_acceptable_portail(d),
        # QJR565 (contrat portail ``mes_devis_liste.json``) — date de la
        # dernière correction après envoi (``etude_params.resync_apres_envoi``),
        # null sinon — JAMAIS updated_at.
        'mis_a_jour_le': _date_correction_apres_envoi(d),
        # CIQ321 (D-CIQ-11, contrat ``mes_devis_liste.json``) — vrai pour un
        # devis commercial / industriel : l'acceptation portail exige alors
        # raison sociale, qualité du signataire et ICE (même règle, même
        # prédicat que la page publique).
        'exige_identite_entreprise': exige_identite_entreprise(d),
        # ADOC113 (contrat ``mes_devis_liste.json``) — LE prédicat QJR55 que
        # ``accept_devis`` relit : un devis à deux options s'accepte au
        # portail avec l'option choisie (``options[].cle``), jamais sans.
        **_options_portail(d),
        # APDF35 (contrat ``mes_devis_liste.json``, APDF1) — les conditions
        # générales que le client accepte, lues par LA fonction de la page
        # publique /proposition.
        **(_conditions_portail(d) if avec_conditions else {}),
        # ADVS20 (contrat ``mes_devis_liste.json``) — l'empreinte du contenu
        # lu, renvoyée à l'acceptation ; None hors signable.
        **({'empreinte_contenu': _empreinte_portail(d)} if avec_conditions else {}),
    } for d in qs]


def _empreinte_portail(devis):
    """ADVS20 — LA règle du lien public : l'empreinte du contenu signable,
    ``None`` quand rien n'est signable (accepté, expiré, remplacé…)."""
    from .public.signature_views import empreinte_contenu, signable_au_jeton

    return empreinte_contenu(devis) if signable_au_jeton(devis) else None


#: S3 (revue r3) — la phrase du 409 ``visite_avant_signature`` AU PORTAIL : il
#: n'a pas de bloc « Demander ma visite » (la phrase du lien y renverrait).
VISITE_AVANT_SIGNATURE_PORTAIL = (
    'La signature se fera sur le devis final, après la visite technique. '
    'Votre conseiller vous contacte pour la planifier.')


#: T2-05 — valeur de ``motif_non_acceptable`` (contrat ``mes_devis_liste.json``).
MOTIF_VISITE_AVANT_SIGNATURE = 'visite_avant_signature'


def garde_empreinte_portail(request, devis):
    """ADVS20 — LA garde du lien public pour l'acceptation au portail :
    ``(refus, empreinte_attendue)``. ``refus`` est la réponse 409 à rendre telle
    quelle, ``None`` sinon ; l'empreinte reçue n'est attendue que si le devis est
    signable.

    CADV132 (fondateur 12/12/2026, « visite d'abord, signature après ») — le
    portail est une porte de signature CLIENT comme le lien : même refus 409
    ``visite_avant_signature`` (``refus_visite_avant_signature``, la règle que
    la page lit), rendu AVANT l'empreinte et sans rien écrire."""
    from .public.signature_views import (
        _empreinte_recue, _refus_empreinte, refus_visite_avant_signature,
        signable_au_jeton,
    )
    refus = refus_visite_avant_signature(
        devis, detail=VISITE_AVANT_SIGNATURE_PORTAIL)
    if refus is None:
        refus = _refus_empreinte(request, devis)
    if refus is not None:
        return refus, None
    return None, (_empreinte_recue(request) if signable_au_jeton(devis) else None)


def virement_facture_portail(facture):
    """ASOC97 — ``{beneficiaire, banque, rib}`` FIGÉS de la facture pour le
    « Payer » du portail (définition unique : ``utils.pdf.virement_de_la_facture``)."""
    from .utils.pdf import virement_de_la_facture
    return virement_de_la_facture(facture)


def _acceptable_portail(devis):
    """Vrai si ``accept_devis`` accepterait ce devis (ERR33 : brouillon /
    envoyé ; ADEV52 : pas expiré) ET si la garde du portail le laisserait
    signer (CADV132/S3 : ``payload_visite.signature_ouverte``, la règle que
    lisent la page publique et ``garde_empreinte_portail``). Une seule source
    pour l'écran portail."""
    return (_acceptable_hors_visite(devis)
            and _motif_non_acceptable_portail(devis) is None)


def _acceptable_hors_visite(devis):
    from .models import Devis
    from .utils.expiry import is_expired

    return (devis.statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE)
            and not is_expired(devis))


def _motif_non_acceptable_portail(devis):
    """T2-05 — ``'visite_avant_signature'`` quand le devis serait acceptable
    SANS la règle « visite d'abord » (``signature_ouverte`` fermée), sinon
    ``None`` : le client lit pourquoi le bouton manque. Aucune seconde
    formulation de la règle."""
    from .public.payload_visite import signature_ouverte

    if _acceptable_hors_visite(devis) and not signature_ouverte(devis):
        return MOTIF_VISITE_AVANT_SIGNATURE
    return None


def _conditions_portail(devis):
    """APDF35 (C-APDF-005) — ``conditions_titre`` (texte) et ``conditions``
    (liste de puces ou ``None``) de CE devis, par les deux fonctions de la
    page publique (``public.payload_conditions._conditions_publiques`` et
    ``_conditions_titre_publique``, APDF19) sur la même donnée moteur
    (``build_quote_data``, mode « full ») : portail = page publique = PDF.
    Lecture seule (règle #4). Rendu impossible ⇒ titre par défaut du moteur
    et ``conditions`` null — jamais une copie locale du texte."""
    from .public.payload_conditions import (
        _conditions_publiques, _conditions_titre_publique,
    )
    try:
        from .quote_engine.builder import build_quote_data
        data = build_quote_data(devis, {'pdf_mode': 'full'})
    except Exception:  # noqa: BLE001 — best-effort, la liste reste servie (D-ENF22-BLE001)
        logger.warning("selectors_portail._conditions_portail : rendu moteur "
                       "impossible pour le devis %s (mode dégradé)",
                       devis.pk, exc_info=True)
        return {'conditions_titre': _conditions_titre_publique(None),
                'conditions': None}
    return {'conditions_titre': _conditions_titre_publique(data),
            'conditions': _conditions_publiques(data, devis)}


def _options_portail(devis):
    """ADOC113 — ``deux_options`` (``deux_options_declarees``) et ``options``
    (null si mono-option, sinon les deux choix de ``Devis.OptionAcceptee``).
    PT-31 — ``total_ttc`` de chaque option : ``option_totaux``, le total que le
    PDF imprime et que l'acceptation fige ; aucun calcul ici."""
    from .models import Devis
    from .utils.options import deux_options_declarees, lignes_avec_produit, option_totaux

    deux = bool(deux_options_declarees(devis))
    lignes = list(lignes_avec_produit(devis)) if deux else None
    return {
        'deux_options': deux,
        'options': ([{'cle': cle, 'libelle': libelle,
                      'total_ttc': str(option_totaux(devis, cle, lignes)['ttc'])}
                     for cle, libelle in Devis.OptionAcceptee.choices]
                    if deux else None),
    }


def _date_correction_apres_envoi(devis):
    """QJR565 — ISO de ``etude_params.resync_apres_envoi.date`` ou ``None``."""
    params = devis.etude_params if isinstance(devis.etude_params, dict) else {}
    marqueur = params.get('resync_apres_envoi')
    if isinstance(marqueur, dict):
        return marqueur.get('date') or None
    return None


def devis_du_client_portail_obj(company, client_id, devis_id):
    """NTPRT10 — UN devis du client (objet ORM), ou ``None``.

    Le triplet (société, client, id) est exigé : un devis d'un autre client —
    ou d'une autre société — est INTROUVABLE, jamais « trouvé puis refusé ».
    """
    from .models import Devis

    if company is None or not client_id or not devis_id:
        return None
    # ADOC125 — même périmètre que la liste : une version REMPLACÉE
    # (is_active=False) est introuvable, donc jamais acceptable au portail.
    return (Devis.objects
            .filter(company=company, client_id=client_id, pk=devis_id,
                    is_active=True)
            .exclude(statut=Devis.Statut.BROUILLON)
            .first())


def factures_du_client_portail(company, client_id, *, limit=200):
    """NTPRT11 — Factures visibles par le client ``client_id`` sur son portail.

    Mêmes règles : brouillons internes exclus, aucun champ de coût.
    ``montant_du`` est le reste à payer déjà calculé par le modèle (source
    unique — jamais un recalcul local qui divergerait de l'écran interne),
    SAUF pour une facture ANNULÉE (AUD137) : ``Facture.montant_du`` ignore le
    statut par construction et rend donc le TTC entier pour une annulation
    sans paiement — l'agrégat portail compense ici en la figeant à '0.00'.
    ``payable`` (AUD137) est le SEUL champ que l'écran doit lire pour décider
    d'afficher « reste dû » et le bouton « Payer » : faux pour ANNULEE et
    PAYEE, jamais dérivé côté client depuis ``statut``.
    """
    from .models import Facture

    if company is None or not client_id:
        return []
    qs = (Facture.objects
          .filter(company=company, client_id=client_id)
          .exclude(statut=Facture.Statut.BROUILLON)
          # AUD159 — EXACTEMENT les relations lues par les deux propriétés
          # sérialisées ci-dessous : `total_ttc` itère `lignes` (via
          # `tva_par_taux`) et `montant_du` touche `paiements`,
          # `affectations_paiement`, `avoirs`, `notes_debit` et
          # `retenues_subies`. Le queryset n'avait AUCUN prefetch : jusqu'à
          # ~7 requêtes par facture, sur 200 factures par page — d'une surface
          # PUBLIQUE, donc exposée à la charge externe. La SOURCE des chiffres
          # ne change pas : les propriétés modèles restent propriétaires.
          .prefetch_related('lignes', 'paiements', 'avoirs', 'notes_debit',
                            'retenues_subies',
                            'affectations_paiement__paiement')
          .order_by('-date_emission', '-id')[:limit])
    return [{
        'id': f.id,
        'reference': f.reference,
        'statut': f.statut,
        'statut_display': f.get_statut_display(),
        'date_emission': f.date_emission,
        'date_echeance': f.date_echeance,
        'montant_ttc': str(f.total_ttc),
        'montant_du': ('0.00' if f.statut == Facture.Statut.ANNULEE
                       else str(f.montant_du)),
        # AFAC100 — l'EXIGIBLE (reste dû hors retenue de garantie non
        # libérée, `Facture.montant_exigible`, une seule définition) ; une
        # facture ANNULÉE n'a rien d'exigible. `montant_du` reste servi
        # pour l'affichage.
        'montant_exigible': ('0.00' if f.statut == Facture.Statut.ANNULEE
                             else f'{f.montant_exigible:.2f}'),
        'payee': f.statut == Facture.Statut.PAYEE,
        'payable': (f.statut not in (
            Facture.Statut.ANNULEE, Facture.Statut.PAYEE)
            and f.montant_exigible > 0),
    } for f in qs]


def facture_du_client_portail(company, client_id, facture_id):
    """NTPRT11 — UNE facture du client (objet ORM), ou ``None``. Voir ci-dessus."""
    from .models import Facture

    if company is None or not client_id or not facture_id:
        return None
    return (Facture.objects
            .filter(company=company, client_id=client_id, pk=facture_id)
            .exclude(statut=Facture.Statut.BROUILLON)
            .first())


def facture_est_payable_portail(facture):
    """AUD137 — une facture ANNULÉE ou déjà PAYÉE n'est plus payable au
    portail. Utilisé par ``portail.views_client.payer`` AVANT de créer/
    réutiliser une intention de paiement — jamais un import de
    ``apps.facturation.models`` côté portail (frontière cross-app)."""
    from .models import Facture

    return facture is not None and facture.statut not in (
        Facture.Statut.ANNULEE, Facture.Statut.PAYEE)


# ── NTPRT9 — Tableau de bord CLIENT (devis en attente / factures impayées) ──

def resume_portail_client(company, client_id):
    """NTPRT9 — Cartes « Devis en attente » / « Factures impayées » du
    tableau de bord portail CLIENT (``apps.portail.views_client``).

    Même périmètre EXACTEMENT que ``devis_du_client_portail``/
    ``factures_du_client_portail`` ci-dessus (brouillons exclus, aucun champ
    de coût) : les compteurs matchent donc, par construction, ce que l'écran
    interne montrerait pour ce même client — jamais un recalcul divergent.
    ``devis_en_attente`` = devis ``ENVOYE`` (ni accepté/refusé/expiré, en
    attente d'une décision du client). ``factures_impayees`` = factures
    ``EMISE``/``EN_RETARD`` (ni payées, ni annulées, ni brouillon) ;
    ``prochaine_echeance`` = la date d'échéance la plus proche parmi elles
    (``None`` si aucune échéance renseignée). Lecture seule."""
    from .models import Devis, Facture

    vide = {
        'devis_en_attente': 0,
        'factures_impayees': 0,
        'prochaine_echeance': None,
    }
    if company is None or not client_id:
        return vide

    # ADOC125 — is_active=True : périmètre EXACT de « Mes devis » (QJR520) ;
    # une version remplacée par une révision ne compte plus.
    devis_en_attente = Devis.objects.filter(
        company=company, client_id=client_id, is_active=True,
        statut=Devis.Statut.ENVOYE).count()

    factures_impayees_qs = Facture.objects.filter(
        company=company, client_id=client_id,
        statut__in=(Facture.Statut.EMISE, Facture.Statut.EN_RETARD))
    prochaine_echeance = (
        factures_impayees_qs
        .exclude(date_echeance__isnull=True)
        .order_by('date_echeance')
        .values_list('date_echeance', flat=True)
        .first())

    return {
        'devis_en_attente': devis_en_attente,
        'factures_impayees': factures_impayees_qs.count(),
        # Chaîne ISO, jamais un objet date : la valeur part telle quelle dans
        # la réponse JSON du tableau de bord portail (contrat
        # apps/portail/contract_samples/client_tableau_de_bord.json).
        'prochaine_echeance': (
            prochaine_echeance.isoformat() if prochaine_echeance else None),
    }


# ── Devis signé et reçu d'acompte d'un chantier, pour le bureau ─────────────
#
# D-CHL5-47 (25/12/2026) : ces deux PDF portent des prix, aucun lien sans compte
# ne les ouvre. Seule la fiche du chantier les lit, avec le droit des montants.

def _devis_signe_du_chantier(devis_id, company):
    """Le devis ACCEPTÉ en vigueur de la vente (chaîne de révision), borné
    société, ou ``None``."""
    from .selectors import devis_de_la_societe, instantane_accepte_en_vigueur
    signe = instantane_accepte_en_vigueur(devis_id, company)
    return devis_de_la_societe(signe['devis_id'], company) if signe else None


def _premier_acompte(devis):
    """Le premier paiement d'acompte COMPTÉ de la vente, ou ``None`` : réglé
    directement sur une facture d'acompte non annulée de ce devis. Un paiement
    rejeté ou annulé, et un remboursement (montant négatif), ne comptent pas."""
    from .models import Facture, Paiement
    from .selectors import factures_de_la_vente
    factures = [f.pk for f in factures_de_la_vente(devis)
                if f.devis_id and f.type_facture == Facture.TypeFacture.ACOMPTE]
    if not factures:
        return None
    return (Paiement.objects
            .filter(company_id=devis.company_id, facture_id__in=factures, montant__gt=0)
            .exclude(statut__in=Paiement.STATUTS_NON_COMPTES)
            .order_by('date_paiement', 'id').first())


def documents_du_chantier(devis_id, company):
    """Les documents de la vente que la fiche peut nommer, SANS aucun montant :
    ``{'devis_id', 'date_acceptation', 'acompte_le', 'acompte_client'}`` ou
    ``None`` sans devis accepté. ``acompte_le`` et ``acompte_client`` (la fiche
    que le reçu nomme : celle de la facture d'acompte) sont ``None`` sans
    acompte encaissé."""
    devis = _devis_signe_du_chantier(devis_id, company)
    if devis is None:
        return None
    acompte = _premier_acompte(devis)
    return {'devis_id': devis.pk, 'date_acceptation': devis.date_acceptation,
            'acompte_le': acompte.date_paiement if acompte else None,
            'acompte_client': acompte.facture.client if acompte else None}


def pdf_devis_signe(devis_id, company):
    """``(octets, nom de fichier)`` du devis signé, ou ``None`` sans devis
    accepté : l'exemplaire figé à la signature, à défaut le moteur
    ``/proposal`` au format du dernier rendu. Aucun autre rendu de devis."""
    devis = _devis_signe_du_chantier(devis_id, company)
    if devis is None:
        return None
    from .public_views import _octets_pdf_signe
    octets = _octets_pdf_signe(devis)
    if octets is None:
        from .domain.pdf_signe import (
            FORMAT_POSSIBLE_SANS_ONDULEUR, FRAGMENT_REFUS_SANS_ONDULEUR, options_du_dernier_rendu,
        )
        from .quote_engine import clean_pdf_options, generate_premium_devis_pdf
        from .utils.pdf import download_pdf
        options = clean_pdf_options(options_du_dernier_rendu(devis))
        try:
            cle = generate_premium_devis_pdf(devis.pk, options, persist=False)
        except ValueError as refus:
            # Devis sans onduleur (pompage…) : le document à options est refusé,
            # le format une page reste possible. Jamais un lien mort au client.
            if FRAGMENT_REFUS_SANS_ONDULEUR not in str(refus):
                raise
            cle = generate_premium_devis_pdf(
                devis.pk, {**options, 'pdf_mode': FORMAT_POSSIBLE_SANS_ONDULEUR}, persist=False)
        octets = download_pdf(cle)
    return octets, f'Devis_{devis.reference}.pdf'


def pdf_recu_acompte(devis_id, company):
    """``(octets, nom de fichier)`` du reçu existant (``generate_recu_pdf``)
    du premier acompte de la vente, ou ``None`` sans acompte encaissé."""
    devis = _devis_signe_du_chantier(devis_id, company)
    acompte = _premier_acompte(devis) if devis is not None else None
    if acompte is None:
        return None
    from .utils.pdf import generate_recu_pdf
    octets = generate_recu_pdf(acompte)
    return octets, f"Recu_acompte_{acompte.numero_recu or 'client'}.pdf"


# ── PT-24 (D-PP-24) — la facture sur la page « Votre dossier » ─────────────

def pdf_facture_portail(facture):
    """``(octets, nom de fichier)`` du PDF de cette facture, le même que celui
    de son lien public (à jour, sinon l'exemplaire déjà stocké)."""
    from .utils.filenames import document_filename
    from .utils.pdf import cle_facture_pdf_a_jour, download_pdf
    try:
        cle = cle_facture_pdf_a_jour(facture)
    except Exception:
        if not facture.fichier_pdf:
            raise
        logger.warning('PT-24 : facture %s servie telle que stockée', facture.reference, exc_info=True)
        cle = facture.fichier_pdf
    return download_pdf(cle), document_filename(
        'Facture', facture.reference, client=facture.client, company=facture.company)


def reglements_du_client_portail(company, client_id):
    """``{facture_id: [{'date', 'montant', 'mode'}]}`` : les règlements COMPTÉS,
    posés sur la facture ou ventilés depuis une avance, du plus ancien au plus
    récent. Un règlement rejeté ou annulé n'y figure pas."""
    from .models import AffectationPaiement, Paiement
    if company is None or not client_id:
        return {}
    lignes = {}

    def ajouter(facture_id, paiement, montant):
        lignes.setdefault(facture_id, []).append({
            'date': paiement.date_paiement, 'montant': f'{montant:.2f}',
            'mode': paiement.get_mode_display()})

    comptes = Paiement.objects.filter(company=company).exclude(
        statut__in=Paiement.STATUTS_NON_COMPTES)
    for p in comptes.filter(facture__client_id=client_id, facture__company=company):
        ajouter(p.facture_id, p, p.montant)
    for a in (AffectationPaiement.objects
              .filter(facture__company=company, facture__client_id=client_id,
                      paiement__in=comptes)
              .select_related('paiement')):
        if a.paiement.facture_id != a.facture_id:
            ajouter(a.facture_id, a.paiement, a.montant)
    return {cle: sorted(v, key=lambda r: r['date']) for cle, v in lignes.items()}


def devis_du_dossier_client(company, client_id):
    """PT-28 (D-PP-24) — les devis du client pour « Votre dossier », SANS aucun
    montant : ``a_signer`` est le verdict d'acceptation du portail, ``url`` la
    page de la proposition si un lien ouvert existe DÉJÀ (aucun n'est créé
    ici ; son code de lecture éventuel reste demandé là-bas), sinon ``None``."""
    from .activity import CHAMP_REPONSE_CLIENT
    from .models import Devis, DevisActivity, ShareLink
    from .utils.client_links import proposition_url
    if company is None or not client_id:
        return []
    devis = list(Devis.objects.filter(company=company, client_id=client_id, is_active=True)
                 .exclude(statut=Devis.Statut.BROUILLON).order_by('-date_creation')[:50])
    liens = {}
    for lien in (ShareLink.objects.filter(company=company, devis__in=devis)
                 .order_by('expires_at', 'created_at')):
        if lien.is_valid:
            liens[lien.devis_id] = lien
    reponses = {}
    for a in (DevisActivity.objects.filter(devis__in=devis, field=CHAMP_REPONSE_CLIENT)
              .order_by('created_at', 'pk')):
        reponses[a.devis_id] = a

    def reponse(d):
        # Un devis corrigé depuis la réponse attend une nouvelle réponse.
        note = reponses.get(d.pk)
        corrige = parse_datetime(_date_correction_apres_envoi(d) or '')
        if note is None or (corrige and corrige > note.created_at):
            return None
        return {'type': note.new_value, 'le': localtime(note.created_at).date().isoformat()}

    def ouvert(d):
        # Un lien de proposition qui exige un code de lecture garde ses réponses chez lui.
        return (d.statut in (Devis.Statut.ENVOYE, Devis.Statut.EXPIRE)
                and not (d.pk in liens and liens[d.pk].otp_lecture))
    return [{
        'id': d.pk, 'reference': d.reference, 'statut': d.statut,
        'statut_display': d.get_statut_display(),
        'a_signer': _acceptable_portail(d),
        'url': proposition_url(liens[d.pk].token) if d.pk in liens else None,
        # PT-33 — modifier / refuser : permis, et la réponse déjà donnée.
        'repondable': ouvert(d), 'reponse': reponse(d),
    } for d in devis]


# ── PT-30 (D-PP-24) — devis signés et reçus rangés sur « Votre dossier » ────

def devis_signes_du_client(company, client_id):
    """``[{'id', 'reference', 'date'}]`` des ventes signées EN VIGUEUR du client."""
    from .selectors import devis_signes_en_vigueur
    if company is None or not client_id:
        return []
    return [{'id': d.pk, 'reference': d.reference, 'date': d.date_acceptation}
            for d in devis_signes_en_vigueur(company).filter(client_id=client_id).order_by('-pk')]


def _encaissements_du_client(company, client_id):
    """Les paiements COMPTÉS du client ; un remboursement (négatif) n'a pas de reçu."""
    from django.db.models import Q

    from .models import Paiement
    if company is None or not client_id:
        return Paiement.objects.none()
    return (Paiement.objects.select_related('facture')
            .filter(Q(facture__client_id=client_id) | Q(facture__isnull=True, client_id=client_id),
                    company=company, montant__gt=0)
            .exclude(statut__in=Paiement.STATUTS_NON_COMPTES)
            .order_by('-date_paiement', '-pk'))


def recus_du_client(company, client_id):
    """``[{'id', 'facture', 'date'}]`` ; ``facture`` est nulle pour une avance."""
    return [{'id': p.pk, 'facture': p.facture.reference if p.facture_id else None,
             'date': p.date_paiement} for p in _encaissements_du_client(company, client_id)]


def pdf_recu_du_client(company, client_id, paiement_id):
    """``(octets, nom de fichier)`` du reçu, ou ``None`` si ce paiement n'est pas
    un encaissement de CE client."""
    from .utils.pdf import generate_recu_pdf
    paiement = _encaissements_du_client(company, client_id).filter(pk=paiement_id).first()
    if paiement is None:
        return None
    octets = generate_recu_pdf(paiement)
    return octets, f"Recu_{paiement.numero_recu or 'paiement'}.pdf"


def code_signature_actif():
    """TP-47 — vrai quand signer un devis en ligne demande un code (réglage du
    serveur, lu par son propriétaire ``domain.cycle_vie``)."""
    from .domain.cycle_vie import _esign_otp_enabled
    return _esign_otp_enabled()


def textes_document_par_defaut():
    """Les textes que le devis neuf imprime quand la société n'a rien saisi,
    marqueurs compris, lus dans le moteur : l'écran des modèles de documents
    les montre au lieu d'en tenir une copie. Un texte vide = le moteur le
    compose depuis les fiches des produits du devis."""
    from html import unescape

    from .quote_engine.clauses_cgv import cgv_bullets_defaut
    from .quote_engine.generate_devis_premium import DEFAULT_DOC_TEXTS
    return {
        **{cle: unescape(texte) for cle, texte in DEFAULT_DOC_TEXTS.items()
           if isinstance(texte, str)},
        'cgv_bullets': [unescape(p) for p in cgv_bullets_defaut('fr', neuf=True)],
    }
