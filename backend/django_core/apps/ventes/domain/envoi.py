"""Le geste d'envoi du devis (SPL264, déplacé de ``domain/cycle_vie.py``).

Clauses CGV (contexte, clauses particulières ``cpq``, gel à l'envoi —
QJR668), ``mark_devis_sent`` (LE chemin brouillon → envoyé, règle #4 :
déplacé verbatim, aucun statut ne change) et validité du devis
(``poser_validite_devis``, CAD57 ``jours_validite_societe`` /
``date_validite_credit``). Aucune dépendance interne : les lectures d'autres
modules restent des imports FONCTION-LOCAUX. Déplacement pur : corps
octet-identiques, prouvé par ``tests/golden/split_dm_envoi.json``.
"""
import logging

from apps.ventes.domain.cable_dc import TYPE_LONGUEUR_CABLE_VENDUE
from apps.ventes.domain.reglages_figes_lecture import TYPE_REGLAGES_FIGES

logger = logging.getLogger("apps.ventes.services")


def contexte_clauses_devis(devis):
    """NTCPQ11 — Contexte plat servant à évaluer les clauses/CGV dynamiques.

    Clés exposées : ``type_deal`` (= ``mode_installation``), ``montant``
    (= total TTC), ``total_ht``, ``total_ttc``, ``remise_globale``,
    ``puissance_kwc``, ``devise``. Aucun prix d'achat / aucune marge (donnée
    interne — jamais dans un texte destiné au client).

    QJR54 (29/08/2026) — LE MONTANT QUI CHOISIT LA TRANCHE EST LE **NET**. Ces
    clauses sont sélectionnées par tranche de montant PUIS IMPRIMÉES sur le PDF
    client : alimenter le moteur avec un total non remisé pouvait figer un
    devis remisé avec le jeu de CGV d'une tranche SUPÉRIEURE. La lecture passe
    donc par la vue NET NOMMÉE de ``domain.argent`` — remise globale honorée et
    option effective — au lieu de dépendre de ce que ``Devis.total_*`` veut
    dire ce mois-ci.
    """
    from decimal import Decimal, InvalidOperation

    from apps.ventes.domain.argent import Vue, totaux as totaux_argent

    # ERR-QAC-MULTIVILLA-TOTAL-XN — ``montant`` est le total ×N d'un devis
    # « N villas identiques » : le kWc du même contexte est celui du PROJET.
    from apps.ventes.selectors import puissance_kwc_projet
    try:
        kwc = float(puissance_kwc_projet(devis) or 0)
    except (TypeError, ValueError, InvalidOperation):
        kwc = 0.0
    try:
        vue = totaux_argent(devis, vue=Vue.NET)
        total_ht = float(vue.ht_net or 0)
        total_ttc = float(vue.ttc or 0)
    except (TypeError, ValueError, InvalidOperation):
        total_ht = total_ttc = 0.0
    return {
        'type_deal': devis.mode_installation or '',
        'mode_installation': devis.mode_installation or '',
        'montant': total_ttc,
        'total_ht': total_ht,
        'total_ttc': total_ttc,
        'remise_globale': float(devis.remise_globale or Decimal('0')),
        'puissance_kwc': kwc,
        'devise': devis.devise or 'MAD',
    }


#: ERR-QJR668 — type de l'entrée de ``Devis.clauses_appliquees`` qui porte les
#: puces CGV DE LA SOCIÉTÉ gelées à l'envoi. Ce n'est PAS une clause
#: particulière : ``builder`` l'en écarte et la rend dans le bloc CGV standard
#: (``doc_texts['cgv_bullets']``) — jamais deux fois.
TYPE_CGV_GELEES = 'cgv_gelees'

#: ADEV30 (C-ADEV-041, D-ASTK-1) — type de l'entrée qui porte le BARÈME des
#: forfaits au panneau (``prix_fixe_ht`` / ``prix_par_panneau_ht`` par
#: produit) gelé à l'envoi : un envoyé dont le nombre de panneaux change est
#: re-tarifé sur CE barème, jamais sur celui du jour. Entrée INTERNE : jamais
#: imprimée comme clause particulière.
TYPE_BAREMES_GELES = 'baremes_forfaits_geles'

#: Les entrées de ``Devis.clauses_appliquees`` qui ne sont PAS des clauses
#: particulières ``cpq`` (gels internes) : ``builder`` ne les imprime pas dans
#: le bloc « Clauses particulières », et un re-gel cpq ne les efface jamais.
#: APDF20 (C-APDF-006) — type de l'entrée qui porte l'ENSEMBLE des textes
#: contractuels du devis gelés à l'envoi (``DocumentTemplates.as_doc_texts``
#: fusionné au défaut du moteur, une clé par ``DEVIS_TEXT_KEYS``) et la
#: ``version`` des modèles de documents. Contrat figé par
#: ``tests/test_apdf_gel_textes.py`` (lu par APDF14) :
#: ``{'type': 'doc_texts_geles', 'textes': {<DEVIS_TEXT_KEYS>}, 'version': int}``.
TYPE_DOC_TEXTS_GELES = 'doc_texts_geles'

#: D-ACAL-158 (fondateur, 26/11/2026) — type de l'entrée qui porte, pour un
#: devis à DEUX options, la conception électrique de l'option que
#: ``electrical_design`` ne porte pas, rangée à l'envoi :
#: ``{'type': …, 'options': {<clé d'option>: {'design': {…}, 'hash': '…'}}}``.
#: Écrite par ``conceptions_options.figer_conceptions_des_options`` ; lue par lui
#: et par ``electrical_service`` (fiche ERP, page client, annexe PDF) ; jamais
#: imprimée. Aucune copie de devis (``creation_clone.cloner_devis``) ne la reporte.
TYPE_CONCEPTIONS_OPTIONS_FIGEES = 'conceptions_options_figees'

TYPES_GELS_INTERNES = frozenset({
    TYPE_CGV_GELEES, TYPE_BAREMES_GELES, TYPE_DOC_TEXTS_GELES,
    TYPE_REGLAGES_FIGES, TYPE_CONCEPTIONS_OPTIONS_FIGEES, TYPE_LONGUEUR_CABLE_VENDUE})


def est_gel_interne(entree):
    """Vrai si ``entree`` (de ``clauses_appliquees``) est un gel INTERNE et
    non une clause particulière à imprimer."""
    return isinstance(entree, dict) and entree.get('type') in TYPES_GELS_INTERNES


def _decimal_texte(valeur):
    return None if valeur is None else str(valeur)


def figer_baremes_forfaits(devis):
    """ADEV30 — GÈLE, au passage brouillon → envoyé (appelé par
    :func:`mark_devis_sent` seulement, donc une fois par envoi), le barème de
    chaque forfait au panneau porté par les lignes du devis
    (``{produit_id: {prix_fixe_ht, prix_par_panneau_ht}}``). Une entrée
    héritée (copie d'une V1 par révision/clonage) est REMPLACÉE : le brouillon
    suivait le barème du jour, c'est celui-là que le client reçoit. Les
    corrections sur place d'un envoyé ne le rappellent jamais. Rend ``True``
    quand l'entrée a été (ré)écrite. Ne touche jamais au statut (règle #4)."""
    from apps.ventes.domain.catalogue import porte_bareme_par_panneau
    from apps.ventes.models import LigneDevis

    existant = [c for c in (devis.clauses_appliquees or [])
                if not (isinstance(c, dict)
                        and c.get('type') == TYPE_BAREMES_GELES)]
    produits = {}
    lignes = (LigneDevis.objects.filter(devis_id=devis.pk, type_ligne='produit')
              .select_related('produit'))
    for ligne in lignes:
        produit = ligne.produit
        if produit is None or not porte_bareme_par_panneau(produit):
            continue
        produits[str(produit.pk)] = {
            'prix_fixe_ht': _decimal_texte(produit.prix_fixe_ht),
            'prix_par_panneau_ht': _decimal_texte(produit.prix_par_panneau_ht),
        }
    if not produits:
        if existant != list(devis.clauses_appliquees or []):
            devis.clauses_appliquees = existant
            devis.save(update_fields=['clauses_appliquees'])
            return True
        return False
    devis.clauses_appliquees = existant + [
        {'type': TYPE_BAREMES_GELES, 'produits': produits}]
    devis.save(update_fields=['clauses_appliquees'])
    return True


def baremes_forfaits_geles(devis):
    """ADEV30 — le barème gelé à l'envoi ``{produit_id(str): {...}}``, ou
    ``{}`` (devis envoyé avant ce gel, ou brouillon)."""
    for c in (getattr(devis, 'clauses_appliquees', None) or []):
        if isinstance(c, dict) and c.get('type') == TYPE_BAREMES_GELES:
            produits = c.get('produits')
            return produits if isinstance(produits, dict) else {}
    return {}


def figer_reglages_rendu(devis):
    """ADVS2 (D-ADVS-1) — FIGE au passage vers envoyé (un seul appelant :
    :func:`geler_document_engage`) les réglages que le rendu relit (tarif,
    tranches, redevance : mêmes lectures que le moteur) et la fiche des produits
    des lignes. Une entrée héritée d'une V1 est REMPLACÉE : une révision prend
    les réglages de SON envoi. Ne touche jamais au statut (règle #4)."""
    from apps.parametres.models_tariff import TariffSettings
    from apps.parametres.selectors import company_identity, residential_tranches_for, tariff_for
    from apps.ventes.models import LigneDevis
    from apps.ventes.quote_engine.lignes_classement import garantie_imprimee

    company = devis.company
    redevance = TariffSettings.get(company=company).redevance_compteur_mad_mois
    produits = {}
    lignes = (LigneDevis.objects.filter(devis_id=devis.pk, type_ligne='produit')
              .select_related('produit', 'produit__fiche_technique'))
    for ligne in lignes:
        produit = ligne.produit
        if produit is None:
            continue
        produits[str(produit.pk)] = {
            'marque': produit.marque or '',
            'description': produit.description or '',
            # P94-03 — le texte que le brouillon imprimait (durées de la fiche).
            'garantie': garantie_imprimee(
                produit.garantie, produit.nom, produit.garantie_mois,
                produit.garantie_production_mois),
            'garantie_mois': produit.garantie_mois,
            'garantie_production_mois': produit.garantie_production_mois,
            # T4-V2-010 — la PREUVE du jour de l'envoi : la description figée
            # n'imprime « protection marche à sec » que si elle la publiait.
            'protection_marche_a_sec': getattr(
                getattr(produit, 'fiche_technique', None), 'var_protection_marche_a_sec', None),
        }
    devis.clauses_appliquees = [
        c for c in (devis.clauses_appliquees or [])
        if not (isinstance(c, dict) and c.get('type') == TYPE_REGLAGES_FIGES)
    ] + [{
        'type': TYPE_REGLAGES_FIGES,
        'tarif': tariff_for(company),
        'tranches': residential_tranches_for(company),
        'redevance_compteur_mad_mois': (
            None if redevance is None else float(redevance)),
        'produits': produits,
        'identite': company_identity(company),  # ASOC42 — l'émetteur du jour de l'envoi
    }]
    devis.save(update_fields=['clauses_appliquees'])


def doc_texts_a_geler(company):
    """APDF20 — l'entrée ``doc_texts_geles`` de ``company`` : les textes
    contractuels EFFECTIFS (défaut du moteur, surchargé par chaque texte non
    vide de la société — même fusion que le rendu) et la version des modèles.
    Une société sans aucun texte personnalisé gèle les textes PAR DÉFAUT."""
    import copy

    from apps.parametres.models_documents import (
        DEVIS_TEXT_KEYS, DocumentTemplates)
    from apps.ventes.quote_engine.generate_devis_premium import (
        DEFAULT_DOC_TEXTS)

    modeles = DocumentTemplates.get(company=company)
    surcharges = modeles.as_doc_texts()
    textes = {}
    for cle in DEVIS_TEXT_KEYS:
        valeur = surcharges.get(cle, DEFAULT_DOC_TEXTS.get(cle, ''))
        textes[cle] = copy.deepcopy(valeur)
    return {'type': TYPE_DOC_TEXTS_GELES, 'textes': textes,
            'version': int(modeles.version or 1)}


def clauses_applicables_devis(devis):
    """QJR668 — les clauses PARTICULIÈRES du catalogue ``cpq`` qui s'appliquent
    à ce devis (``[{clause_id, nom, corps_texte, type_deal, ordre}]``), ou
    ``None`` quand AUCUN catalogue n'est disponible.

    Le catalogue NTCPQ11 vit dans l'app ``cpq`` (``selectors.clauses_applicables``
    évalue chaque clause contre :func:`contexte_clauses_devis`). Tant que
    ``cpq`` est PARQUÉE (MVP solaire, SOLMVP), le module n'existe pas : la
    fonction rend ``None`` et le gel n'écrit aucune clause particulière — un
    snapshot déjà posé n'est jamais effacé faute de source. Import dynamique :
    aucune arête statique ventes → cpq. Les CGV de la société ne passent
    PAS par ici (voir :func:`figer_clauses_devis`)."""
    import importlib

    try:
        source = importlib.import_module('apps.cpq.selectors')
        clauses_applicables = source.clauses_applicables
    except (ImportError, AttributeError):
        return None
    clauses = clauses_applicables(
        company=devis.company, context=contexte_clauses_devis(devis))
    return [dict(c) for c in (clauses or []) if isinstance(c, dict)]


def figer_clauses_devis(devis):
    """QJR668 (décision fondateur 01/10/2026) — GÈLE sur
    ``Devis.clauses_appliquees`` : (1) les clauses PARTICULIÈRES ``cpq``
    (bloc « Clauses particulières »), et (2) ERR-QJR668 — les puces CGV de la
    SOCIÉTÉ (``DocumentTemplates.cgv_bullets``, marqueurs conservés), dans UNE
    entrée ``{'type': 'cgv_gelees', 'bullets': [...]}`` que ``builder`` lit
    pour le bloc CGV STANDARD du PDF — jamais pour « Clauses particulières ».

    Appelé sur le chemin d'envoi (:func:`mark_devis_sent`) puis RE-appelé à
    chaque correction sur place d'un envoyé
    (``modifiabilite.consigner_correction_apres_envoi``, QJR518). Les clauses
    cpq suivent le contenu corrigé ; les CGV société sont gelées UNE fois (ce
    que le client a reçu) : un texte édité après l'envoi ne les change pas.
    Sans source, rien n'est écrit ni effacé. Rend ``True`` quand le snapshot a
    été (ré)écrit. Ne touche jamais au statut (règle #4)."""
    from apps.parametres.selectors import cgv_mode_societe

    existant = list(devis.clauses_appliquees or [])

    def _est_cgv(c):
        return isinstance(c, dict) and c.get('type') == TYPE_CGV_GELEES

    def _est_doc_texts(c):
        return isinstance(c, dict) and c.get('type') == TYPE_DOC_TEXTS_GELES

    cgv = [c for c in existant if _est_cgv(c)]
    doc_texts = [c for c in existant if _est_doc_texts(c)]
    # ADEV30 — les autres gels internes (barème des forfaits) sont conservés
    # tels quels : un re-gel cpq ne les efface jamais.
    autres_gels = [c for c in existant
                   if est_gel_interne(c) and not _est_cgv(c)
                   and not _est_doc_texts(c)]
    particulieres = [c for c in existant if not est_gel_interne(c)]
    if not cgv:
        # CIQ218 — un devis C&I gèle la variante de SON mode (sinon l'autre
        # variante C&I) ; sans variante, les puces société comme hier.
        source = cgv_mode_societe(devis.company, devis.mode_installation)
        if source:
            entree = {'type': TYPE_CGV_GELEES, 'bullets': source['bullets']}
            if source.get('mode'):
                entree.update(mode=source['mode'], titre=source['titre'])
            cgv = [entree]
    if not doc_texts:
        # APDF20 — les textes contractuels sont gelés UNE fois, même sans
        # personnalisation (les défauts) ; un texte édité ensuite dans
        # Paramètres ne les change pas. Une correction sur place d'un envoyé
        # d'avant ce gel le pose.
        doc_texts = [doc_texts_a_geler(devis.company)]
    cpq = clauses_applicables_devis(devis)
    if cpq is not None:
        particulieres = cpq
    cible = particulieres + cgv + doc_texts + autres_gels
    if cible == existant or (not cible and not existant):
        return False
    devis.clauses_appliquees = cible
    devis.save(update_fields=['clauses_appliquees'])
    return True


MOTIF_LEAD_PERDU_ARCHIVE = 'Envoi refusé : le lead de ce devis est perdu ou archivé.'


def exiger_contact_permis(devis):
    """ACVI102 (D-ACVI-7 = refus 409, D-ACVI-10) — aucun geste d'envoi d'un
    devis dont le lead est ``ne_plus_contacter`` : 409 ``MOTIF_CONTACT_REFUSE``
    (la règle de ``apps.crm.selectors.peut_contacter``). AMSG35 — lead
    ``perdu`` ou ``is_archived`` : 409 nommé aussi (même règle que
    ``crm.cadence_messages.refus_rendu_whatsapp``)."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter
    from core.conflit_etat import ConflitEtat
    if not peut_contacter(devis):
        raise ConflitEtat(MOTIF_CONTACT_REFUSE)
    lead = getattr(devis, 'lead', None)
    if getattr(lead, 'perdu', False) or getattr(lead, 'is_archived', False):
        raise ConflitEtat(MOTIF_LEAD_PERDU_ARCHIVE)
    exiger_lignes_prix(devis)
    exiger_ombrage_a_jour(devis)
    exiger_ville_situee(devis)


#: Lot 69 (ville-inconnue) — code du refus d'envoi d'un brouillon à ville illisible.
CODE_VILLE_INTROUVABLE = 'ville_introuvable'


def exiger_ville_situee(devis):
    """Lot 69 (ville-inconnue) — un BROUILLON dont la production repose sur une ville que rien ne
    situe (ni table, ni gazetier, ni point GPS) ne part au client par aucun geste : son chiffre
    serait celui de Casablanca. 409 qui nomme le champ « Ville », sa valeur et le geste. Appelée
    par :func:`exiger_contact_permis` ; un devis déjà envoyé n'est jamais touché."""
    from apps.ventes.domain.ville_production import ville_bloquante
    from core.conflit_etat import ConflitEtat
    ville = ville_bloquante(devis)
    if ville:
        raise ConflitEtat({
            'detail': (f'Envoi refusé : la ville du lead « {ville} » n’est pas reconnue, la '
                       'production serait celle de Casablanca. Corrigez « Ville » sur la fiche du '
                       'lead ou posez son point GPS.'),
            'code': CODE_VILLE_INTROUVABLE, 'champ': 'ville'})


#: Lot 69 (ombrage-envoi) — code du refus d'envoi d'un brouillon dont la
#: conception porte une table d'ombre calculée pour une autre pose.
CODE_OMBRAGE_A_RECALCULER = 'ombrage_a_recalculer'


def exiger_ombrage_a_jour(devis):
    """Lot 69 (ombrage-envoi) — un BROUILLON dont la conception (calepinage
    lié ou variante qui le porte) a un pan à table d'ombre périmée ne part au
    client par aucun geste : sa production servie ignore l'ombre par panneau,
    un chiffre trop haut serait gelé à l'envoi. 409 qui nomme le calepinage,
    les pans et le geste (la phrase du contrôle « Ombrage proche chiffré »).
    Appelée par :func:`exiger_contact_permis`, comme :func:`exiger_lignes_prix`
    et sans passe-outre comme elle : ce n'est pas un gel par statut. Un devis
    déjà envoyé (ou au-delà) n'est jamais touché : sa base est gelée."""
    from apps.ventes.models import Devis
    if devis.statut != Devis.Statut.BROUILLON:
        return
    from apps.calepinage.selectors import (
        calepinage_du_devis, cause_ombrage_perime, pans_a_ombrage_perime_du_devis,
    )
    pans = [pan for pan, _valeurs, _panneaux in pans_a_ombrage_perime_du_devis(devis)]
    if not pans:
        return
    from core.conflit_etat import ConflitEtat
    calepinage = calepinage_du_devis(devis.pk, devis.company)
    cause = cause_ombrage_perime(pans)
    raise ConflitEtat({
        'detail': (f"Envoi refusé : dans le calepinage « {calepinage} », "
                   f"{cause[:1].lower()}{cause[1:]}."),
        'code': CODE_OMBRAGE_A_RECALCULER,
        'pans': pans,
        'calepinage': str(calepinage.pk) if calepinage is not None else None,
    })


#: T4-U3-007 — code du refus d'envoi d'un brouillon portant une ligne à 0.
CODE_LIGNES_PRIX_ZERO = 'lignes_prix_zero'


def lignes_prix_zero(devis):
    """T4-U3-007 — désignations des lignes PRODUIT de quantité > 0 dont le
    prix unitaire est 0 ou vide, dans l'ordre du devis. Mesuré sur la copie
    anonymisée de la production : aucun vrai devis n'en porte — une telle
    ligne est un oubli, que le client lirait « fourni gratuitement »."""
    from decimal import Decimal

    from apps.ventes.models import LigneDevis
    noms = []
    for ligne in devis.lignes.all().order_by('ordre', 'id'):
        if ligne.type_ligne != LigneDevis.TypeLigne.PRODUIT:
            continue
        if (ligne.quantite or Decimal('0')) <= 0:
            continue
        if (ligne.prix_unitaire or Decimal('0')) == 0:
            noms.append(ligne.designation)
    return noms


def exiger_lignes_prix(devis):
    """T4-U3-007 (décision de l'orchestrateur, comportement interne
    réversible) — un BROUILLON portant une ligne à prix 0 ne part au client par
    aucun geste (envoi, lien client, WhatsApp, e-mail, PDF de partage) : 409
    qui nomme les lignes et dit quoi faire. Appelée par
    :func:`exiger_contact_permis`, la garde que tous les gestes d'envoi
    traversent. L'enregistrement du brouillon reste permis ; un devis déjà
    envoyé (ou au-delà) n'est jamais touché."""
    from apps.ventes.models import Devis
    from core.conflit_etat import ConflitEtat
    if devis.statut != Devis.Statut.BROUILLON:
        return
    noms = lignes_prix_zero(devis)
    if not noms:
        return
    liste = ', '.join(f'« {nom} »' for nom in noms)
    pluriel = len(noms) > 1
    raise ConflitEtat({
        'detail': (
            f"Envoi refusé : {'ces lignes ont' if pluriel else 'cette ligne a'} "
            f"un prix à 0 : {liste}. Pour chacune, saisissez un prix ou "
            "retirez la ligne du devis, puis renvoyez."),
        'code': CODE_LIGNES_PRIX_ZERO,
        'lignes': noms,
    })


def envoyer_a_blanc(*, devis, user):
    """L'envoi d'un devis d'EXEMPLE : le statut suit, et rien ne part.

    Ni message, ni lien client, ni relance : ``devis_sent`` n'est PAS émis,
    c'est ``devis_exemple_envoye`` qui coche le geste de prise en main. Un vrai
    devis est refusé (409). Refaire l'essai ne réécrit rien."""
    from django.db import transaction
    from django.utils import timezone
    from apps.ventes import activity
    from apps.ventes.exemple_devis import est_reference_exemple
    from apps.ventes.models import Devis
    from core.conflit_etat import ConflitEtat
    from core.events import devis_exemple_envoye

    if not est_reference_exemple(devis.reference):
        raise ConflitEtat("Ce devis n'est pas un exemple : envoyez-le au client.")
    with transaction.atomic():
        devis = Devis.all_objects.select_for_update().get(pk=devis.pk)
        if devis.statut == Devis.Statut.BROUILLON:
            devis.statut = Devis.Statut.ENVOYE
            devis.date_envoi = timezone.now()
            devis.save(update_fields=['statut', 'date_envoi'])
            activity.log_devis_note(
                devis, user, "Envoi d'essai : aucun message envoyé.")
    devis_exemple_envoye.send(sender=Devis, devis=devis, user=user)
    return devis


def mark_devis_sent(*, devis, user=None, paire=True):
    """U4 — flip a Devis to « envoyé » through the ONE status-change path.

    Called when a quote is shared with the client (e.g. the lead WhatsApp
    action builds a wa.me link). It is the single place that moves a quote
    document from « brouillon » to « envoyé » outside the viewset's own
    perform_update, so rule #4 status semantics + the chatter log are
    preserved (no raw ``.statut =`` write elsewhere).

    Behaviour:

    * a ``brouillon`` devis flips to ``envoye``, stamps ``date_envoi`` once,
      writes the « envoyé » chatter entry, and emits the ``devis_sent`` domain
      event so ``crm`` advances the lead funnel to QUOTE_SENT — without
      ventes importing crm directly (mirror of ``accept_devis``) ;
    * idempotent — an already-``envoye`` devis is returned unchanged (no second
      stamp, no second event, no duplicate chatter line) ;
    * NEVER regresses a further-along devis: ``accepte`` / ``refuse`` /
      ``expire`` are left exactly as-is (returned untouched).

    Returns the (possibly unchanged) Devis. Tenant scoping is the caller's
    responsibility — the devis is always passed already company-resolved.
    """
    from django.db import transaction
    from apps.ventes.models import Devis
    from apps.ventes import activity
    from core.events import devis_sent

    exiger_contact_permis(devis)  # ACVI102 — avant le statut : envoyé compris
    # Already sent (or beyond): never re-stamp, never downgrade. Only a live
    # brouillon advances — accepté/refusé/expiré are terminal-or-further and
    # must stay put (the guard the test pins).
    if devis.statut != Devis.Statut.BROUILLON:
        if devis.statut == Devis.Statut.ENVOYE and paire:
            # ADVS50 — renvoi « les deux » : la sœur créée depuis l'envoi part aussi.
            with transaction.atomic():
                _envoyer_la_soeur(devis, user)
        return devis

    # ADEV7 — une version REMPLACÉE ou archivée (``is_active=False``) n'est
    # jamais marquée envoyée : aucun tampon, aucun ``devis_sent`` (funnel,
    # cadence). Les vues d'envoi renvoient 409 ``version_remplacee`` AVANT
    # d'arriver ici ; ce filet couvre les appelants internes (crm), sans
    # changer leur signature : le devis est rendu inchangé.
    from apps.ventes.domain.modifiabilite import ENVOYER, geste_cycle_permis
    if not geste_cycle_permis(devis, ENVOYER)[0]:
        return devis
    # ADVS48 (règle fondateur 30/09) — kWh déclaré contredit par les factures :
    # 409 ``kwh_incoherent_factures``, le brouillon ne part pas.
    from apps.ventes.selectors_calepinage import refus_kwh_declare_du_devis
    if (refus := refus_kwh_declare_du_devis(devis)) is not None:
        from core.conflit_etat import ConflitEtat
        raise ConflitEtat(refus)
    # ACON86 (C-ACON-021) — conception du calepinage lié (lien direct) divergente
    # de celle du devis (ACAL46) : 409, le brouillon ne part pas ; inconnu : envoi.
    from apps.calepinage.selectors import calepinage_du_devis
    from apps.ventes.selectors_calepinage import peremption_layout_devis
    calepinage = calepinage_du_devis(devis.pk, devis.company)
    if (calepinage is not None and calepinage.devis_id == devis.pk
            and peremption_layout_devis(devis, calepinage)['conception_divergente'] is True):
        from core.conflit_etat import ConflitEtat
        raise ConflitEtat({'detail': (
            f"La conception du calepinage « {calepinage} » a changé depuis ce devis : "
            "resynchronisez le devis avant de l'envoyer."), 'code': 'conception_a_resynchroniser'})

    # QJR539 — FILET T17 (brouillon seulement) : chaque vue d'envoi appelle
    # déjà la garde AVANT ses effets ; ce filet couvre tout autre appelant.
    # Lève ``RemiseNonApprouvee`` — le devis reste brouillon.
    # VNT57 — LA règle de gel du document engagé (T17, ``date_envoi``, marge,
    # CGV, barème), partagée avec l'acceptation d'un brouillon.
    ancien = devis.statut
    # ADVS22 (C-ADVS-026) — statut relu SOUS VERROU : un devis accepté depuis la
    # lecture de l'appelant est rendu tel quel, sans gel ni ``devis_sent``.
    with transaction.atomic():
        if (Devis.objects.select_for_update().get(pk=devis.pk).statut
                != Devis.Statut.BROUILLON):
            devis.refresh_from_db(fields=['statut'])
            return devis
        geler_document_engage(devis, user, statut=Devis.Statut.ENVOYE)
        if paire:  # ADVS49 — même transaction : un refus de la sœur annule tout
            _envoyer_la_soeur(devis, user)
    activity.log_devis_sent(devis, user)
    devis_sent.send(
        sender=Devis, devis=devis, user=user, ancien_statut=ancien)
    return devis


def ranger_etude_avant_envoi(devis):
    """ACAL2159 (D1) — un brouillon qui part sans étude électrique rangée (aucune ligne
    réenregistrée depuis que sa fiche est complète) la range AVANT la bascule, aux portails de
    l'enregistrement (dessinable seulement) : l'envoyé et son autre option décident leurs groupes
    comme l'aperçu du brouillon. Champ au sol seulement : un devis de toiture n'est pas touché.

    Jamais bloquant : l'envoi ne dépend pas de cette étape. Un point de sauvegarde isole une
    erreur de base (la transaction de l'envoi reste utilisable) ; l'erreur est journalisée et
    l'étude en mémoire est rendue telle qu'elle était."""
    import contextlib

    from django.db import transaction

    from apps.ventes import electrical_service as es
    if es.conception_electrique_stockee(devis) is not None:
        return
    avant = (getattr(devis, 'electrical_design', None), getattr(devis, 'electrical_design_hash', None))
    sauvegarde = transaction.atomic() if getattr(devis, 'pk', None) else contextlib.nullcontext()
    try:
        with sauvegarde:
            # Portée : un champ au sol seulement (groupes lus des surfaces de pose). Un devis de
            # toiture n'est pas touché : l'envoi ne fait pas apparaître une annexe et un schéma que
            # l'aperçu du brouillon ne montrait pas.
            entree, source, lie = es.construire_entree_et_source(devis)
            if source.get('groupes') != es.GROUPES_SURFACES or es.fiches_manquantes_du_devis(devis):
                return
            # Portails de l'enregistrement, en UN calcul : fiches complètes, conformité sans bloquant.
            design = es.build_electrical_design(devis, persister=False)
            if (design.get('conformite') or {}).get('bloquants'):
                return
            devis.electrical_design = design
            devis.electrical_design_hash = es.empreinte_entree(devis, entree, source if lie else None)
            if getattr(devis, 'pk', None):
                devis.save(update_fields=['electrical_design', 'electrical_design_hash'])
    except Exception:  # noqa: BLE001 — l'étude ne bloque jamais un envoi (D-ENF22-BLE001)
        logger.warning("Étude électrique non rangée avant l'envoi de %s",
                       getattr(devis, 'reference', '?'), exc_info=True)
        devis.electrical_design, devis.electrical_design_hash = avant


def _envoyer_la_soeur(devis, user):
    """ADVS49 (D-ADVS-VER5-1) — « les deux » : la sœur brouillon part aussi, lien vivant ; T17 refusé = 409."""
    from apps.ventes.domain.gammes import GAMME_ENVOI_LES_DEUX, gamme_envoi, gamme_soeur
    from apps.ventes.domain.tarification import RemiseNonApprouvee
    from apps.ventes.models import Devis, ShareLink
    from core.conflit_etat import ConflitEtat
    soeur = gamme_soeur(devis) if gamme_envoi(devis) == GAMME_ENVOI_LES_DEUX else None
    if soeur is not None and soeur.statut == Devis.Statut.BROUILLON:
        try:
            mark_devis_sent(devis=soeur, user=user, paire=False)
        except RemiseNonApprouvee as erreur:
            raise ConflitEtat(erreur.message) from erreur
        if soeur.statut == Devis.Statut.ENVOYE:
            ShareLink.for_devis(soeur)


def geler_document_engage(devis, user, *, statut=None, acceptation=False):
    """VNT57 (D-ADEV-2, couvre ADEV12) — LA règle de gel d'un BROUILLON qui
    devient un document engagé, par TOUTE transition vers envoyé
    (:func:`mark_devis_sent`) ou accepté (``accept_devis`` d'un brouillon) :

    1. approbation T17 de la remise (``exiger_approbation_remise``) AVANT
       toute écriture — un administrateur approuve implicitement (consigné) ;
       sinon ``RemiseNonApprouvee`` (``acceptation=True`` : traduite en
       ``AcceptError`` 400 ``approbation_requise``) et rien n'est écrit ;
    2. ``date_envoi`` horodatée (avec ``statut`` quand l'appelant le passe,
       dans la même écriture) ;
    3. marge interne figée, clauses / CGV gelées, barème des forfaits figé,
       réglages de rendu et fiches produit figés (ADVS2) ;
    4. lot 69 (ecretage-envoi, F1) — naissance du bloc d'écrêtage : décidée
       en brouillon, drapeau posé EN DERNIER sur l'état d'après gel.

    Le statut n'est écrit QUE s'il est passé par l'appelant (règle #4 : la
    bascule reste celle de ``mark_devis_sent`` / ``accept_devis``)."""
    from django.utils import timezone
    from apps.ventes.domain.tarification import (
        RemiseNonApprouvee, exiger_approbation_remise)
    try:
        exiger_approbation_remise(devis, user)
    except RemiseNonApprouvee as exc:
        if not acceptation:
            raise
        from apps.ventes.domain.cycle_vie import AcceptError
        raise AcceptError(exc.message, code='approbation_requise') from exc
    # Fondateur 02/12/2026 — la batterie du schéma est celle du devis : tant
    # qu'il est encore un brouillon, l'étude rangée reprend la batterie des
    # lignes (un envoi ne réenregistre aucune ligne). Ne lève jamais.
    ranger_etude_avant_envoi(devis)
    from apps.ventes.electrical_service import synchroniser_batterie_avant_gel
    synchroniser_batterie_avant_gel(devis)
    # Lot 69 (ville-inconnue) — l'ancre lue sur le point GPS du lead est rangée avec la ville.
    from apps.ventes.domain.ville_production import figer_ancre_gps
    figer_ancre_gps(devis)
    # ACAL1237 — la base de production que le BROUILLON imprime, lue AVANT la bascule.
    from apps.ventes.horaire.productible_pose import CLE_BASE_ENVOI, base_a_ranger_a_l_envoi
    base_envoi = base_a_ranger_a_l_envoi(devis)
    # ACAL2148 (D-ACAL-311) — le bilan batterie du calepinage que le brouillon imprime.
    # Reprise lot 69 (point 4) : un bilan périmé n'est ni imprimé ni rangé — l'étude est
    # d'abord recalculée sur le calepinage d'aujourd'hui, puis relue (re-contrôlée au rangement).
    from apps.ventes.horaire.batterie_servie import (
        CLE_BATTERIE_ENVOI, batterie_servie_a_jour, bilan_a_ranger_a_l_envoi)
    from apps.ventes.horaire.bilan_sans_batterie import (
        CLE_SANS_ENVOI, bilan_sans_a_jour, bilan_sans_a_ranger_a_l_envoi)
    bloc_etude = (devis.etude_params or {}).get('etude_horaire')
    from apps.ventes.horaire.etude_du_rendu import lignes_changees_depuis_l_etude  # L93F-18
    if isinstance(bloc_etude, dict) and (lignes_changees_depuis_l_etude(devis) or not (
            batterie_servie_a_jour(devis, bloc_etude) and bilan_sans_a_jour(devis, bloc_etude))):
        from apps.ventes.domain.etudes import rafraichir_etude_horaire_devis
        rafraichir_etude_horaire_devis(devis, force=True)
    batterie_envoi = bilan_a_ranger_a_l_envoi(devis)
    sans_envoi = bilan_sans_a_ranger_a_l_envoi(devis)  # D-ACAL-324 : le dossier sans batterie
    # La longueur de câble DC qui chiffre ce devis : ses cartes de taille la gardent une fois parti.
    from apps.ventes.domain.cable_dc import longueur_a_ranger, ranger_longueur_vendue
    longueur_vendue = longueur_a_ranger(devis)
    naissance = _naissance_ecretage_demandee(devis)  # lot 69 : décidée en brouillon, avant la bascule
    champs = ['date_envoi']
    if statut is not None:
        devis.statut = statut
        champs.insert(0, 'statut')
    devis.date_envoi = timezone.now()
    devis.save(update_fields=champs)
    if base_envoi or CLE_BASE_ENVOI in (devis.etude_params or {}):  # une clé héritée sans base : retirée
        from apps.ventes.domain.etude_schema import ENVOI, ecrire
        ecrire(devis, proprietaire=ENVOI, **{CLE_BASE_ENVOI: base_envoi})
    if batterie_envoi or CLE_BATTERIE_ENVOI in (devis.etude_params or {}):
        from apps.ventes.domain.etude_schema import ENVOI, ecrire
        ecrire(devis, proprietaire=ENVOI, **{CLE_BATTERIE_ENVOI: batterie_envoi})
    if sans_envoi or CLE_SANS_ENVOI in (devis.etude_params or {}):
        from apps.ventes.domain.etude_schema import ENVOI, ecrire
        ecrire(devis, proprietaire=ENVOI, **{CLE_SANS_ENVOI: sans_envoi})
    # QX23be — fige la marge interne au moment de l'envoi (manager-only).
    refresh_marge_snapshot(devis)
    # QJR668 — fige les clauses/CGV de l'affaire au moment de l'envoi.
    figer_clauses_devis(devis)
    # ADEV30 — fige le barème des forfaits au panneau (D-ASTK-1).
    figer_baremes_forfaits(devis)
    # ADVS2 — fige les réglages de rendu et les fiches produit (D-ADVS-1).
    figer_reglages_rendu(devis)
    ranger_longueur_vendue(devis, longueur_vendue)
    # D-ACAL-158 — devis à deux options : la conception de l'AUTRE option est
    # rangée aussi (jamais bloquant : une option incalculable n'est pas rangée).
    from apps.ventes.conceptions_options import figer_conceptions_des_options
    figer_conceptions_des_options(devis)
    from apps.ventes.models import Devis
    if statut == Devis.Statut.ENVOYE:  # ASOC95 (D-ASOC-1) — échéancier figé à l'envoi
        from apps.ventes.utils.echeancier import figer_echeancier
        figer_echeancier(devis)
        # ASOC41 — validité = envoi + réglage du jour, posée si vide (même date que CADV81).
        poser_validite_devis(devis, date_validite_credit(devis))
    if naissance:  # lot 69 (F1) : posée en DERNIER, sur l'état d'après gel
        _poser_naissance_ecretage(devis, statut or (Devis.Statut.ACCEPTE if acceptation else None))


def _naissance_ecretage_demandee(devis):
    """Lot 69 (ecretage-envoi) — le bloc d'écrêtage de l'onduleur est FIGÉ hors
    brouillon : un devis engagé pendant que son calcul était encore en file
    (jusqu'à ~600 s) gardait à jamais un bloc absent ou périmé. Appelé par
    :func:`geler_document_engage` AVANT la bascule (le devis est encore
    brouillon), envoi ou acceptation d'un brouillon : la DÉCISION
    (``ecretage_onduleur.naissance_a_demander``) — bloc manquant ou périmé.
    N'écrit rien ; la pose suit, en fin de gel (:func:`_poser_naissance_ecretage`).

    Jamais bloquant : une erreur est journalisée et rend ``False``. Un point de
    sauvegarde isole une erreur de base (la transaction du gel reste utilisable)."""
    from django.db import transaction

    from apps.ventes.domain.ecretage_onduleur import naissance_a_demander
    try:
        with transaction.atomic():
            return naissance_a_demander(devis)
    except Exception:  # noqa: BLE001 — l'écrêtage ne bloque jamais un engagement (D-ENF22-BLE001)
        logger.warning("écrêtage onduleur : naissance non demandée à l'engagement de %s",
                       getattr(devis, 'reference', '?'), exc_info=True)
        return False


def _poser_naissance_ecretage(devis, statut_engage):
    """Lot 69 (ecretage-envoi, F1) — la POSE, à la FIN de
    :func:`geler_document_engage`, sur l'état d'après gel (statut écrit,
    ``date_envoi``, base de production et bilan batterie rangés, figeages
    faits) : ``ecretage_onduleur.poser_naissance`` pose le drapeau de naissance
    (rien n'est servi au client tant que le bloc n'est pas né) avec
    l'empreinte que le job relira après le commit, et met le calcul en file
    APRÈS le commit — aucune simulation ici. Acceptation d'un brouillon :
    ``statut_engage`` (accepté) est projeté le temps de la lecture, la bascule
    étant écrite par ``accept_devis`` juste après ce gel.

    Jamais bloquant : une erreur est journalisée et l'engagement continue.
    Un point de sauvegarde isole une erreur de base et le bloc en mémoire est
    rendu tel qu'il était."""
    from django.db import transaction

    from apps.ventes.domain.ecretage_onduleur import poser_naissance
    avant = getattr(devis, 'etude_params', None)
    try:
        with transaction.atomic():
            poser_naissance(devis, statut_engage=statut_engage)
    except Exception:  # noqa: BLE001 — l'écrêtage ne bloque jamais un engagement (D-ENF22-BLE001)
        from apps.ventes.domain.etude_schema import rendre_en_memoire
        rendre_en_memoire(devis, avant)
        logger.warning("écrêtage onduleur : naissance non posée à l'engagement de %s",
                       getattr(devis, 'reference', '?'), exc_info=True)


def poser_validite_devis(devis, date_validite):
    """VALID1 (fondateur 07/09/2026) — pose ``date_validite`` si VIDE.

    Appelée par ``apps.crm`` au DÉMARRAGE du plan après-devis : la
    proposition est valable jusqu'à la FIN du plan de suivi (la date de sa
    dernière touche — dérivée des cadences configurées par le fondateur,
    jamais un nombre inventé). Les messages WhatsApp « validité de la
    proposition » cessent ainsi d'omettre leur phrase. Une validité DÉJÀ
    posée (choix humain) n'est jamais écrasée. Renvoie True si posée."""
    if devis is None or getattr(devis, 'date_validite', None):
        return False
    if not date_validite:
        return False
    devis.date_validite = date_validite
    devis.save(update_fields=['date_validite'])
    _prolonger_liens(devis)
    return True


def _prolonger_liens(devis):
    """CIQ511 — une validité posée ou prolongée recule les liens publics
    vivants du devis (jamais raccourcis). Best-effort : un incident ici ne
    défait jamais l'écriture de la validité."""
    try:
        from apps.ventes.models import ShareLink
        ShareLink.prolonger_pour_devis(devis)
    except Exception:  # noqa: BLE001 — best-effort, journalisé (D-ENF22-BLE001)
        logger.warning(
            'CIQ511 : liens non prolongés (devis #%s)',
            getattr(devis, 'pk', '?'), exc_info=True)


# ── CAD57 (21/09/2026) — validité d'un dossier FINANCÉ À CRÉDIT ────────────
#
# La validité du devis était posée sur la DERNIÈRE touche de la cadence de
# suivi, c'est-à-dire J+14 : le devis expirait le jour exact où le suivi
# s'arrête. Pour un PARTICULIER, la loi 31-08 (protection du consommateur)
# impose, une fois l'offre de crédit émise, 10 jours de réflexion PUIS 7 jours
# de rétractation avant déblocage des fonds — il ne peut pas, légalement,
# boucler dans la fenêtre qu'on lui annonce. Pour un PROFESSIONNEL (CIQ510),
# la loi 31-08 ne vise pas ses achats (art. 2 : besoins non professionnels) :
# c'est le délai d'instruction de la banque ou de l'organisme, ou l'attente
# d'un accord déclarée, qui allonge la validité — sans conclusion juridique
# (l'avis d'un juriste reste une tâche manuelle).
#
# DÉCISION FONDATEUR du 21/09/2026 : validité distincte et plus longue pour un
# dossier financé à crédit (J+30), J+14 (la fin du suivi) pour les autres.
# Le NOMBRE de jours n'est pas écrit ici : il vient du réglage société
# ``CompanyProfile.quote_validity_days`` — le MÊME que celui dont le PDF se
# sert déjà (``utils/expiry.date_expiration``), pour que les deux voix ne se
# contredisent jamais (CAD59).

def jours_validite_societe(company):
    """Le réglage société ``quote_validity_days``, en jours.

    Point d'entrée unique : ni le moteur de devis, ni le message WhatsApp, ni
    la cadence n'écrivent ce nombre en dur. Retombe sur le défaut DÉCLARÉ du
    champ (jamais un littéral choisi ici) quand le profil est illisible.
    """
    from apps.ventes.utils.expiry import _validity_days
    return _validity_days(company)


def date_validite_credit(devis, depart=None):
    """La date de validité d'un dossier FINANCÉ : ``depart`` + le réglage.

    ``depart`` est la date d'envoi (un ``date`` ou un ``datetime``) ; à défaut,
    la date de création du devis. ``None`` quand aucune des deux n'est
    connue — l'appelant garde alors la règle ordinaire plutôt que d'inventer
    une date.
    """
    import datetime as _dt

    if devis is None:
        return None
    base = depart or getattr(devis, 'date_envoi', None) \
        or getattr(devis, 'date_creation', None)
    if base is None:
        return None
    if isinstance(base, _dt.datetime):
        base = base.date()
    jours = jours_validite_societe(getattr(devis, 'company', None))
    return base + _dt.timedelta(days=jours)


def prolonger_validite_devis(devis, date_cible):
    """CIQ510 — porte la validité d'un devis ENVOYÉ à ``date_cible`` si elle
    est PLUS LOINTAINE que sa validité effective (``date_validite``, sinon le
    repli du PDF ``utils/expiry.date_expiration``).

    Jamais plus courte ; jamais sur un devis accepté, refusé, expiré ou
    brouillon ; aucun statut ne change (règle #4 : le moteur lit
    ``date_validite``). Rend la nouvelle date, ou ``None`` si rien n'a
    bougé."""
    from apps.ventes.models import Devis
    from apps.ventes.utils.expiry import date_expiration

    if devis is None or not date_cible:
        return None
    if getattr(devis, 'statut', None) != Devis.Statut.ENVOYE:
        return None
    actuelle = date_expiration(devis)
    if actuelle is not None and date_cible <= actuelle:
        return None
    devis.date_validite = date_cible
    devis.save(update_fields=['date_validite'])
    _prolonger_liens(devis)
    return date_cible


# ── PONTS M3 : noms hébergés ailleurs ────────────────────────────────────────
# Import EN BAS DE FICHIER (règle de ``domain/__init__.py``), vers le module qui
# PORTE le corps — jamais la façade.
from apps.ventes.domain.etudes import refresh_marge_snapshot  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
