"""Sélecteurs LECTURE SEULE du portail client (devis et factures du client,
payabilité, résumé du portail) — sortis de ``apps/ventes/selectors.py`` par
SPL147 (déplacement pur, corps inchangés ; propriétaire : documents).

Les autres apps continuent de lire ces fonctions par la FAÇADE
``apps.ventes.selectors`` (ré-export en fin de fichier) ; ce module est PLAT :
aucun import de ``.selectors`` en tête (cycle).
"""
import logging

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
    Aucun montant : le chiffrage par option reste le PDF /proposal."""
    from .models import Devis
    from .utils.options import deux_options_declarees

    deux = bool(deux_options_declarees(devis))
    return {
        'deux_options': deux,
        'options': ([{'cle': cle, 'libelle': libelle}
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


# ── Devis signé et reçu d'acompte de la page de suivi du chantier ───────────
#
# Décision du fondateur (25/12/2026) : le lien de suivi suffit pour ouvrir ces
# deux PDF, prix compris. La page elle-même reste sans aucun montant : seuls
# ``documents_du_chantier`` (libellés et dates) y sort, jamais un chiffre.

def _devis_signe_du_chantier(devis_id, company, client_id=None):
    """Le devis ACCEPTÉ en vigueur de la vente (chaîne de révision), borné
    société, ou ``None``.

    D-CHL5-66 — chantier passé à un AUTRE client (``client_id``) que celui du
    devis : ``None``, rien avant réémission (même règle que
    ``documents.contrats.liens.telephone_du_client``)."""
    from .selectors import devis_de_la_societe, instantane_accepte_en_vigueur
    signe = instantane_accepte_en_vigueur(devis_id, company)
    devis = devis_de_la_societe(signe['devis_id'], company) if signe else None
    if devis is None or client_id not in (None, devis.client_id):
        return None
    return devis


#: Début de la note que ``domain/revision.py`` pose, dans la même transaction,
#: sur la version qui REPREND les factures de la version qu'elle remplace.
_NOTE_FACTURES_REPRISES = 'Factures reprises de la version remplacée'


def _reprise_d_un_autre_client(version):
    """Des factures ont été reprises sur ``version`` et une version qu'elle
    remplace était au nom d'un autre client : ``facture.devis`` ne dit plus
    pour qui une facture a été émise."""
    from .models import Devis
    from .selectors import devis_predecesseurs_revision_ids
    if not version.activites.filter(
            company_id=version.company_id,
            body__startswith=_NOTE_FACTURES_REPRISES).exists():
        return False
    return (Devis.objects
            .filter(company_id=version.company_id,
                    pk__in=devis_predecesseurs_revision_ids(version))
            .exclude(client_id=version.client_id).exists())


def _facturee_a_la_vente(facture, devis):
    """Au nom du client de ``devis``, ou de l'organisme payeur (CIQ213) de la
    version facturée quand elle est établie pour ce même client et que la
    facture n'a pas pu lui venir de la version d'un autre : ce qu'a réglé un
    AUTRE client, ou l'organisme pour un autre, reste à lui."""
    if facture.client_id == devis.client_id:
        return True
    version = facture.devis
    return (version.client_id == devis.client_id
            and facture.client_id == version.tiers_payeur_id
            and not _reprise_d_un_autre_client(version))


def _premier_acompte(devis):
    """Le premier paiement d'acompte COMPTÉ de la vente, ou ``None`` : réglé
    directement sur une facture d'acompte non annulée de ce devis, facturée à
    cette vente (:func:`_facturee_a_la_vente`). Un paiement rejeté ou annulé, et
    un remboursement (montant négatif), ne comptent pas."""
    from .models import Facture, Paiement
    from .selectors import factures_de_la_vente
    factures = [f.pk for f in factures_de_la_vente(devis)
                if f.devis_id and f.type_facture == Facture.TypeFacture.ACOMPTE
                and _facturee_a_la_vente(f, devis)]
    if not factures:
        return None
    return (Paiement.objects
            .filter(company_id=devis.company_id, facture_id__in=factures, montant__gt=0)
            .exclude(statut__in=Paiement.STATUTS_NON_COMPTES)
            .order_by('date_paiement', 'id').first())


def documents_du_chantier(devis_id, company, client_id=None):
    """Ce que la page de suivi peut proposer, SANS aucun montant :
    ``{'devis_id', 'date_acceptation', 'acompte_le'}`` ou ``None`` sans devis
    accepté. ``acompte_le`` est ``None`` sans acompte encaissé."""
    devis = _devis_signe_du_chantier(devis_id, company, client_id)
    if devis is None:
        return None
    acompte = _premier_acompte(devis)
    return {'devis_id': devis.pk, 'date_acceptation': devis.date_acceptation,
            'acompte_le': acompte.date_paiement if acompte else None}


def pdf_devis_signe(devis_id, company, client_id=None):
    """``(octets, nom de fichier)`` du devis signé, ou ``None`` sans devis
    accepté : l'exemplaire figé à la signature, à défaut le moteur
    ``/proposal`` au format du dernier rendu. Aucun autre rendu de devis."""
    devis = _devis_signe_du_chantier(devis_id, company, client_id)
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


def pdf_recu_acompte(devis_id, company, client_id=None):
    """``(octets, nom de fichier)`` du reçu existant (``generate_recu_pdf``)
    du premier acompte de la vente, ou ``None`` sans acompte encaissé."""
    devis = _devis_signe_du_chantier(devis_id, company, client_id)
    acompte = _premier_acompte(devis) if devis is not None else None
    if acompte is None:
        return None
    from .utils.pdf import generate_recu_pdf
    octets = generate_recu_pdf(acompte)
    return octets, f"Recu_acompte_{acompte.numero_recu or 'client'}.pdf"
