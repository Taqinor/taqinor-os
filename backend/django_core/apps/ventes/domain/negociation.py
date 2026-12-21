"""Négociation d'une vente acceptée — Groupe VNT (« Prix négocié », avenant).

Une vente acceptée ne se double pas : un lead porte AU PLUS UNE vente en
vigueur (D-VNT). Un prix renégocié passe par « Prix négocié » (V2 de révision
créée ET acceptée en un geste) ou par « Réviser » — jamais par une seconde
chaîne de devis acceptée à côté de la première (389 acceptée à côté de 388).

Ce module n'écrit AUCUN statut lui-même (règle #4) : il porte les GARDES et
les LECTURES de la négociation ; la bascule reste le seul ``accept_devis``.
Lectures cross-app : aucune (tout est dans ``apps.ventes``). Imports
fonction-locaux : ``cycle_vie`` importe ce module au moment de l'appel.
"""
import logging

logger = logging.getLogger("apps.ventes.services")

#: VNT54 — code machine du 409 (liste FERMÉE ``codes_409`` du contrat
#: ``proposal_accept.json`` ; ``erreurs_409`` de ``devis_prix_negocie.json``).
CODE_VENTE_ACTIVE_EXISTANTE = 'vente_active_existante'

#: VNT54 — message NEUTRE pour le client (lien public, portail) : contrat
#: ``proposal_accept.json`` → ``reponses_409.vente_active_existante``. Aucune
#: référence interne n'est exposée au client.
VENTE_ACTIVE_REFUS_CLIENT = (
    "Cette proposition ne peut pas être signée en l'état : contactez votre "
    'conseiller.')


def vente_active_hors_chaine(devis):
    """VNT54 — la vente en vigueur du lead de ``devis`` qui n'est PAS dans sa
    chaîne de révision (ni ``devis`` lui-même, ni une version qu'il remplace),
    ou ``None``. Un devis sans lead n'a pas de garde (rien à comparer).

    Lecture : ``devis_signes_en_vigueur`` (LA définition de « vente en
    vigueur », VNT22) moins ``devis_predecesseurs_revision_ids`` (une V2 de
    révision remplace sa V1, elle ne la double pas). Une VARIANTE créée depuis
    une vente acceptée n'est pas un prédécesseur : elle est refusée."""
    lead_id = getattr(devis, 'lead_id', None)
    if not lead_id or getattr(devis, 'company_id', None) is None:
        return None
    from apps.ventes.selectors import (
        devis_predecesseurs_revision_ids, devis_signes_en_vigueur)
    exclus = set(devis_predecesseurs_revision_ids(devis)) | {devis.pk}
    return (devis_signes_en_vigueur(devis.company, lead_ids=[lead_id])
            .exclude(pk__in=exclus).order_by('pk').first())


def garde_vente_unique(devis, *, user):
    """VNT54 — LA garde « une vente en vigueur par lead » des trois portes
    d'acceptation (vue interne, lien public, portail), posée par
    ``accept_devis`` sous son verrou, AVANT toute écriture.

    Lève ``AcceptError(conflict=True, code='vente_active_existante')`` portant
    ``vente_active = {id, reference}`` ; le message est NEUTRE pour le client
    (``_acceptation_par_le_client``) et dit en interne quel geste utiliser."""
    from apps.ventes.domain.cycle_vie import (
        AcceptError, _acceptation_par_le_client)
    existante = vente_active_hors_chaine(devis)
    if existante is None:
        return
    if _acceptation_par_le_client(user):
        message = VENTE_ACTIVE_REFUS_CLIENT
    else:
        message = (
            f'Ce lead a déjà une vente en vigueur ({existante.reference}). '
            f'Utilisez « Prix négocié » ou « Réviser » sur '
            f'{existante.reference}.')
    exc = AcceptError(message, conflict=True,
                      code=CODE_VENTE_ACTIVE_EXISTANTE)
    exc.vente_active = {'id': existante.pk,
                        'reference': existante.reference}
    logger.info('VNT54: acceptation de %s refusée — vente en vigueur %s '
                'sur le même lead.', getattr(devis, 'reference', '?'),
                existante.reference)
    raise exc


def preparer_acceptation(devis, *, user):
    """VNT54 + VNT57 — appelé par ``accept_devis`` sous son verrou, juste
    avant la bascule (rien n'est encore écrit) : la garde « une vente en
    vigueur par lead » puis, pour un BROUILLON, LA règle de gel du document
    engagé (``envoi.geler_document_engage`` : approbation T17 — 400
    ``approbation_requise`` —, ``date_envoi``, marge, CGV, barème).

    Lot 69 (ecretage-reserves) — puis, toujours BROUILLON, la naissance du
    bloc d'écrêtage (``ecretage_onduleur.preparer_naissance``) : sans bloc
    frais, le drapeau « calcul de naissance » est posé et le calcul mis en
    file ; il rangera UNE fois après le commit malgré l'acceptation. Couvre
    l'avenant négocié (V2 révisée, mise en file et acceptée dans la même
    transaction) et l'acceptation interne d'un brouillon."""
    from apps.ventes.domain.ecretage_onduleur import preparer_naissance
    from apps.ventes.domain.envoi import geler_document_engage
    from apps.ventes.models import Devis
    garde_vente_unique(devis, user=user)
    if devis.statut == Devis.Statut.BROUILLON:
        geler_document_engage(devis, user, acceptation=True)
        # Lot 69 (ecretage-envoi, O2) : même point de sauvegarde qu'à l'envoi — une
        # erreur de l'écrêtage ne fait jamais tomber l'ACCEPTATION.
        from django.db import transaction
        avant = getattr(devis, 'etude_params', None)
        try:
            with transaction.atomic():
                preparer_naissance(devis)
        except Exception:  # noqa: BLE001 — l'écrêtage ne bloque jamais une acceptation (D-ENF22-BLE001)
            devis.etude_params = avant
            logger.warning("écrêtage onduleur : naissance non demandée à l'acceptation de %s",
                           getattr(devis, 'reference', '?'), exc_info=True)


# ── VNT58 — l'aperçu « Prix négocié » (lecture pure) ─────────────────────────

#: Messages des refus — contrat ``devis_prix_negocie.json`` (``erreurs_400`` /
#: ``erreurs_409``), repris tels quels.
REFUS_PRIX_NEGOCIE = {
    'saisie_vide': 'Indiquez un prix TTC ou une remise.',
    'saisie_double': 'Indiquez le prix TTC OU la remise, pas les deux.',
    'prix_non_rond': 'Le prix négocié doit être un montant rond.',
    'prix_superieur': 'Le prix négocié dépasse le prix actuel du devis.',
    'prix_identique': 'Le prix négocié est identique au prix actuel.',
    'prix_inatteignable': 'Ce prix ne peut pas être atteint exactement.',
    'approbation_requise': (
        "Cette remise demande l'approbation d'un responsable."),
    'avoir_a_confirmer': 'Un avoir sera émis : confirmez pour continuer.',
    'pas_une_vente_active': "Ce devis n'est pas une vente active.",
    'avoir_au_dela_du_creditable': (
        "L'avoir dépasse le montant restant des factures de la vente."),
}


class PrixNegocieRefuse(Exception):
    """VNT58 — refus de l'aperçu / de l'application d'un prix négocié :
    ``code`` (liste FERMÉE du contrat), ``statut_http`` (400 ou 409) et le
    corps exact à rendre (:meth:`corps`)."""

    def __init__(self, code, *, statut_http=400, detail=None, **extra):
        self.code = code
        self.statut_http = statut_http
        self.detail = detail or REFUS_PRIX_NEGOCIE[code]
        self.extra = extra
        super().__init__(self.detail)

    def corps(self):
        return {'detail': self.detail, 'code': self.code, **self.extra}


def _txt(valeur):
    from decimal import Decimal, ROUND_HALF_UP
    return '{:.2f}'.format(Decimal(str(valeur)).quantize(
        Decimal('0.01'), rounding=ROUND_HALF_UP))


def _saisie(prix_ttc, remise_pct):
    """(prix, remise) en Decimal — exactement UNE des deux saisies."""
    from decimal import Decimal, InvalidOperation

    def _lu(valeur):
        if valeur is None or (isinstance(valeur, str) and not valeur.strip()):
            return None
        try:
            return Decimal(str(valeur).strip().replace(',', '.'))
        except (InvalidOperation, ValueError):
            raise PrixNegocieRefuse('saisie_vide')
    prix, remise = _lu(prix_ttc), _lu(remise_pct)
    if prix is None and remise is None:
        raise PrixNegocieRefuse('saisie_vide')
    if prix is not None and remise is not None:
        raise PrixNegocieRefuse('saisie_double')
    return prix, remise


def _exiger_vente_active(devis, etat):
    """409 ``version_remplacee`` (corps unique de ``modifiabilite``) ou
    ``pas_une_vente_active`` : seule la TÊTE acceptée d'une vente sans
    révision en cours se négocie."""
    from apps.ventes.domain.modifiabilite import (
        CODE_VERSION_REMPLACEE, corps_version_remplacee)
    from apps.ventes.models import Devis
    if not devis.is_active or not etat['est_tete']:
        corps = corps_version_remplacee(devis)
        raise PrixNegocieRefuse(
            CODE_VERSION_REMPLACEE, statut_http=409, detail=corps['detail'],
            successeur=corps['successeur'])
    if (devis.statut != Devis.Statut.ACCEPTE
            or etat['revision_en_cours'] is not None):
        raise PrixNegocieRefuse('pas_une_vente_active', statut_http=409)


def apercu_prix_negocie(devis, *, prix_ttc=None, remise_pct=None, user=None,
                        exiger_confirmation=False, confirmer_avoir=False):
    """VNT58 — l'aperçu « Prix négocié » d'une vente acceptée (LECTURE PURE :
    rien n'est écrit). Forme ``reponse_apercu_200`` du contrat
    ``devis_prix_negocie.json`` ; un refus lève :class:`PrixNegocieRefuse`.

    * saisie : exactement un de ``prix_ttc`` / ``remise_pct`` ;
    * prix TTC : multiple de 100 MAD × N propriétés (le palier ARRONDI-100
      est par villa), inférieur au prix actuel ; la remise est la plus RONDE
      qui l'atteint exactement (:func:`noyau_totaux.remise_pour_ttc`), sinon
      ``prix_inatteignable`` + les deux prix atteignables voisins ;
    * approbation T17 de la nouvelle remise (un administrateur approuve
      implicitement ; l'aperçu n'écrit rien) ;
    * effets lus sur :func:`etat_vente` (aucune somme refaite ici) :
      brouillons à retirer, factures émises reprises, écart, régularisation
      (avoir quand l'émis net dépasse le nouveau prix — ``exiger_confirmation``
      sans ``confirmer_avoir`` ⇒ ``avoir_a_confirmer``), reste à facturer.

    Rend aussi, hors contrat (préfixe ``_``), la remise en Decimal
    (``_remise``) que l'application réutilise sans recalcul."""
    from decimal import Decimal

    from apps.ventes.domain.noyau_totaux import (
        _canonical_totaux, remise_pour_ttc, totaux_multi_proprietes)
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
    from apps.ventes.domain.tarification import (
        RemiseNonApprouvee, exiger_approbation_remise)
    from apps.ventes.multivilla import nombre_proprietes
    from apps.ventes.selectors import etat_vente
    from apps.ventes.utils.options import option_lines

    prix, remise = _saisie(prix_ttc, remise_pct)
    etat = etat_vente(devis, user)
    _exiger_vente_active(devis, etat)

    n = nombre_proprietes(devis)
    actuel = Decimal(etat['prix_convenu_ttc'])
    lignes = option_lines(devis)

    if prix is not None:
        if prix % (PAS_ARRONDI_DEVIS * n):
            raise PrixNegocieRefuse('prix_non_rond')
        if prix > actuel:
            raise PrixNegocieRefuse('prix_superieur')
        if prix == actuel:
            raise PrixNegocieRefuse('prix_identique')
        solution = remise_pour_ttc(lignes, prix / n,
                                   fallback_taux=devis.taux_tva,
                                   arrondi_pas=PAS_ARRONDI_DEVIS,
                                   arrondi_montee=centaine_remontee(devis))
        if not solution['atteint']:
            voisins = [v for v in (solution['voisin_bas'],
                                   solution['voisin_haut']) if v]
            raise PrixNegocieRefuse(
                'prix_inatteignable',
                prix_atteignables=[_txt(v['ttc'] * n) for v in voisins])
        remise = solution['remise_pct']
        nouveau = prix
    else:
        if remise < 0 or remise > 100:
            raise PrixNegocieRefuse('saisie_vide')
        nouveau = totaux_multi_proprietes(_canonical_totaux(
            lignes, remise_globale_pct=remise, fallback_taux=devis.taux_tva,
            arrondi_pas=PAS_ARRONDI_DEVIS,
            arrondi_montee=centaine_remontee(devis)), n)['ttc']
        if nouveau > actuel:
            raise PrixNegocieRefuse('prix_superieur')
        if nouveau == actuel:
            raise PrixNegocieRefuse('prix_identique')

    try:
        exiger_approbation_remise(devis, user, remise_globale=remise,
                                  enregistrer=False)
    except RemiseNonApprouvee:
        raise PrixNegocieRefuse('approbation_requise')

    brouillons = [f for f in etat['factures'] if f['statut'] == 'brouillon']
    emises = [f for f in etat['factures']
              if f['statut'] in ('emise', 'payee', 'en_retard')]
    emis = Decimal(etat['emis_ttc'])
    avoir = emis - nouveau if emis > nouveau else Decimal('0')
    if avoir > 0 and exiger_confirmation and not confirmer_avoir:
        raise PrixNegocieRefuse('avoir_a_confirmer')
    reste = nouveau - emis if nouveau > emis else Decimal('0')
    return {
        'devis_v2': {'id': None, 'reference': None,
                     'version': (devis.version or 1) + 1},
        'remise_pct': _txt(remise),
        'total_ttc': _txt(nouveau),
        'factures_annulees': [{'reference': f['reference']}
                              for f in brouillons],
        'factures_reprises': [{'reference': f['reference'],
                               'total_ttc': f['total_ttc']} for f in emises],
        'ecart_ttc': _txt(nouveau - actuel),
        'regularisation': {'type': 'avoir' if avoir > 0 else 'aucune',
                           'montant': _txt(avoir)},
        'reste_a_facturer': _txt(reste),
        '_remise': remise,
    }


# ── VNT59 — appliquer le prix négocié (UN geste, D-VNT-2) ───────────────────

#: Canal d'acceptation de la V2 négociée : ni signature, ni PDF scellé, ni
#: e-mail, ni CAPI (``accept_devis(canal=…)``).
CANAL_AVENANT_NEGOCIE = 'avenant_negocie'


def _refus_acceptation(exc):
    """``AcceptError`` de la V2 ⇒ :class:`PrixNegocieRefuse` (même code)."""
    code = getattr(exc, 'code', None)
    if code == CODE_VENTE_ACTIVE_EXISTANTE:
        return PrixNegocieRefuse(
            code, statut_http=409, detail=exc.message,
            vente_active=getattr(exc, 'vente_active', None))
    if code == 'approbation_requise':
        return PrixNegocieRefuse(code)
    return PrixNegocieRefuse(
        code or 'pas_une_vente_active',
        statut_http=409 if exc.conflict else 400, detail=exc.message)


def appliquer_prix_negocie(devis, *, prix_ttc=None, remise_pct=None, user,
                           confirmer_avoir=False):
    """VNT59 (D-VNT-2) — « Prix négocié » appliqué en UN geste, dans UNE
    transaction (tout tombe ou tout tient) :

    1. l'aperçu (:func:`apercu_prix_negocie`) refait SOUS la transaction —
       mêmes refus, ``avoir_a_confirmer`` tant que l'avoir n'est pas confirmé ;
    2. ``reviser_devis`` crée la V2 (V1 désactivée, ``superseded_by``) ; la V2
       porte la remise la plus ronde du solveur ;
    3. ``accept_devis(canal='avenant_negocie')`` l'accepte (gel du document
       engagé, ``devis_accepted`` avec ``avenant_de``) — ni signature, ni PDF
       scellé, ni e-mail, ni CAPI ; ``accepte_par_nom`` « … — avenant
       négocié » ;
    4. les BROUILLONS de la chaîne sont retirés
       (``retirer_brouillons_de_la_vente`` : annulés, jamais supprimés) ;
    5. rattachement STRICT de l'aval financier (aucun ``try/except``) : un
       incident annule TOUT le geste.

    Rend la forme ``reponse_appliquer_201`` du contrat ; un refus lève
    :class:`PrixNegocieRefuse` (rien n'est écrit)."""
    from decimal import Decimal

    from django.db import transaction

    from apps.ventes.domain.annulation_facture import (
        retirer_brouillons_de_la_vente)
    from apps.ventes.domain.cycle_vie import AcceptError, accept_devis
    from apps.ventes.domain.facturation_ops import AvoirPlafondDepasse
    from apps.ventes.domain.modifiabilite import (
        CODE_VERSION_REMPLACEE, corps_version_remplacee)
    from apps.ventes.domain.revision import (
        ETUDES_AVANT_ACCEPTATION, RevisionError,
        rattacher_aval_financier_revision, reviser_devis)
    from apps.ventes.utils.options import option_totaux

    with transaction.atomic():
        apercu = apercu_prix_negocie(
            devis, prix_ttc=prix_ttc, remise_pct=remise_pct, user=user,
            exiger_confirmation=True, confirmer_avoir=confirmer_avoir)
        try:
            # R6-N1 (suite) — la V2 est acceptée ci-dessous et jamais
            # réécrite ensuite : le clonage ne calcule rien, son calepinage
            # lui est re-lié ; ses études sont calculées plus bas, AU PRIX
            # NÉGOCIÉ.
            v2 = reviser_devis(devis, user=user,
                               etudes=ETUDES_AVANT_ACCEPTATION)
        except RevisionError as exc:
            corps = corps_version_remplacee(devis)
            raise PrixNegocieRefuse(
                CODE_VERSION_REMPLACEE, statut_http=409,
                detail=corps['detail'], successeur=corps['successeur'],
            ) from exc
        v2.remise_globale = apercu['_remise']
        v2.save(update_fields=['remise_globale'])
        # AGNR63 — prix négocié = TTC neuf : échéancier de la V2 re-basé ou
        # 409 ``{echeancier}`` (tout le geste annulé, aucune V2).
        from apps.ventes.domain.modifiabilite import rebaser_echeancier_ou_409
        rebaser_echeancier_ou_409(v2)
        # R6-N1 (suite, décision de l'orchestrateur du 26/11) — LES études que
        # la V2 acceptée portera, calculées UNE fois, APRÈS la remise négociée
        # et AVANT l'acceptation : l'option « avec batterie » C&I lit
        # ``option_totaux`` (investissement, retour, flux) — hier, elle gardait
        # le prix d'AVANT la négociation. Forcé : le clonage n'a rien calculé.
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        rafraichir_etudes_du_devis(v2, force=True)
        nom = (devis.accepte_par_nom or 'Client').strip()
        try:
            v2 = accept_devis(
                devis=v2, user=user, nom=f'{nom} — avenant négocié',
                option=devis.option_acceptee or '',
                idempotent_reaccept=False, canal=CANAL_AVENANT_NEGOCIE)
        except AcceptError as exc:
            raise _refus_acceptation(exc) from exc
        total = Decimal(str(option_totaux(v2)['ttc']))
        if total != Decimal(apercu['total_ttc']):
            raise RuntimeError(
                f'VNT59 : la V2 {v2.reference} vaut {total} MAD TTC, '
                f"l'aperçu annonçait {apercu['total_ttc']} — geste annulé.")
        retires = retirer_brouillons_de_la_vente(
            v2, user=user, motif=f'Prix négocié ({v2.reference})')
        try:
            rattacher_aval_financier_revision(
                v2, user=user, confirmer_avoir=confirmer_avoir)
        except AvoirPlafondDepasse as exc:
            # ATOT45 — écart > Σ créditable : refus nommé, rien d'écrit.
            raise PrixNegocieRefuse('avoir_au_dela_du_creditable',
                                    statut_http=409) from exc
    logger.info('VNT59: prix négocié %s → %s (%s MAD TTC, remise %s %%).',
                devis.reference, v2.reference, apercu['total_ttc'],
                apercu['remise_pct'])
    resultat = {k: v for k, v in apercu.items() if not k.startswith('_')}
    resultat.update(
        devis_v2={'id': v2.pk, 'reference': v2.reference,
                  'version': v2.version},
        factures_annulees=[{'reference': f.reference} for f in retires])
    return resultat


# ── VNT61 — le client signe un avenant déjà accepté en interne ──────────────

def avenant_a_signer(devis):
    """VNT61 (D-ADEV-6) — vrai pour un AVENANT : un devis ACCEPTÉ qui remplace
    (révision) une vente déjà acceptée, et que le client n'a pas encore signé
    (aucune ``DevisSignature``). Lecture pure."""
    from apps.ventes.models import Devis, DevisSignature
    from apps.ventes.selectors import predecesseur_accepte
    if getattr(devis, 'pk', None) is None \
            or devis.statut != Devis.Statut.ACCEPTE:
        return False
    if DevisSignature.objects.filter(devis_id=devis.pk).exists():
        return False
    return predecesseur_accepte(devis) is not None


def avenant_public(devis):
    """VNT61 (contrat ``proposal_data.json`` › ``notes_vnt2``) — le bloc
    ``avenant`` de la page publique : ``{a_signer, remplace: {reference},
    signe_le}`` pour un devis ACCEPTÉ qui remplace une vente acceptée, sinon
    ``None`` (clé ABSENTE, jamais ``null``). ``a_signer`` = même règle que
    :func:`avenant_a_signer`. Lecture pure."""
    from apps.ventes.models import Devis, DevisSignature
    from apps.ventes.selectors import predecesseur_accepte
    if getattr(devis, 'pk', None) is None \
            or devis.statut != Devis.Statut.ACCEPTE:
        return None
    precedent = predecesseur_accepte(devis)
    if precedent is None:
        return None
    signature = DevisSignature.objects.filter(devis_id=devis.pk).first()
    return {
        'a_signer': signature is None,
        'remplace': {'reference': precedent.reference},
        'signe_le': (signature.signed_at.isoformat()
                     if signature is not None and signature.signed_at
                     else None),
    }


def signer_avenant(devis, *, nom, ip=None, user_agent='', consentement=True,
                   signature_image='', signed_at_client=None,
                   on_behalf_of='', entreprise=None):
    """VNT61 — la signature CLIENT d'un avenant déjà accepté en interne : la
    ``DevisSignature`` (empreinte du contenu, preuve loi 53-05) puis, après
    le commit, le PDF signé scellé. AUCUN statut n'est écrit (règle #4) et
    AUCUN événement n'est émis (la vente a déjà été acceptée : pas de
    ``devis_accepted``, de CAPI ni de webhook).

    Idempotent, sous verrou : un avenant déjà signé rend ``None`` et rien
    n'est écrit (deuxième soumission). Rend la ``DevisSignature`` créée."""
    from django.db import transaction

    from apps.ventes import activity
    from apps.ventes.domain import pdf_signe
    from apps.ventes.domain.cycle_vie import _create_esign_record
    from apps.ventes.models import Devis, DevisSignature

    with transaction.atomic():
        verrouille = (Devis.objects.select_for_update(of=('self',))
                      .select_related('company').get(pk=devis.pk))
        if not avenant_a_signer(verrouille):
            return None
        _create_esign_record(
            devis=verrouille, nom=nom, ip=ip, user_agent=user_agent,
            consentement=consentement, signature_image=signature_image,
            signed_at_client=signed_at_client, on_behalf_of=on_behalf_of,
            entreprise=entreprise)
        signature = DevisSignature.objects.filter(devis=verrouille).first()
        if signature is None:
            return None
        activity.log_devis_note(
            verrouille, None,
            f'Avenant signé en ligne par {(nom or "").strip() or "le client"}'
            + (f' — IP {ip}' if ip else '') + '.')
    # ERR-ACCEPTATION-PDF-SIGNE-SYNCHRONE — rendu mis en file après le commit.
    pdf_signe.planifier_pdf_signe(verrouille)
    logger.info('VNT61: avenant %s signé par le client (statut inchangé).',
                verrouille.reference)
    return signature
