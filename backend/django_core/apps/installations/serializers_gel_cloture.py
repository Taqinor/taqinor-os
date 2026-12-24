"""Gel des champs d'un chantier clôturé (CHT3) et passe-outre du Directeur
(règle fondateur du 03/12/2026).

Une fois ``cloture_verrouillee`` posé (situation soldée, garantie démarrée), la
nomenclature, la puissance contractuelle et le devis/client d'origine sont
gelés contre l'édition du CHANTIER. ``bom`` et ``devis`` sont de toute façon en
lecture seule du sérialiseur (ACHT4/ACHT6) : en pratique le gel porte sur
``puissance_installee_kwc`` et ``client``.

Ce gel est une règle de l'équipe :

* équipe : le 400 historique, inchangé (par champ) ;
* Directeur sans passe-outre : 409 marqué ``passe_outre`` (le dialogue commun
  lui propose de passer outre), avec en ``passe_outre_effet`` les valeurs
  avant → après et, quand le client change, les documents du chantier déjà
  remis à l'ancien client sur son portail (APOD14) ;
* Directeur avec passe-outre : la modification passe ; l'ancien → nouveau est
  gardé sur le sérialiseur (``passe_outre_gel_cloture``) et inscrit au journal
  par la vue APRÈS l'écriture, dans la même transaction (rien au journal si
  l'écriture échoue).

APOD16 — la RÉOUVERTURE et l'ANNULATION d'un chantier clôturé suivent le même
chemin (``garder_reouverture``, ``garder_annulation``) : la règle de l'équipe
reste dans ``services`` (motif exigé, Directeur seul) ; le Directeur qui la
satisfait reçoit le 409 marqué, et son oui laisse la ligne au journal.
"""
from rest_framework import serializers

GELES = ('bom', 'puissance_installee_kwc', 'devis', 'client')
MESSAGE = "Chantier clôturé — champ gelé, non modifiable."
#: Libellés des champs gelés, lus au Directeur.
LIBELLES = {
    'bom': 'nomenclature', 'puissance_installee_kwc': 'puissance installée (kWc)',
    'devis': 'devis', 'client': 'client',
}


def _valeur_journal(valeur):
    """Valeur d'un champ pour ``AuditLog.changes`` (JSON) : l'id d'une clé
    étrangère, le texte d'un décimal."""
    valeur = getattr(valeur, 'pk', valeur)
    if valeur is None or isinstance(valeur, (bool, int, str)):
        return valeur
    return str(valeur)


def _valeur_lisible(valeur):
    """Valeur d'un champ lue au Directeur (le nom d'un client, « vide »)."""
    return 'vide' if valeur in (None, '') else str(valeur)


def documents_remis_au_client(instance, client):
    """APOD14 — noms des documents du chantier déjà au portail de ``client`` :
    PV de réception, bon de livraison, PV définitif et actes du dossier
    contractuel déposés en GED ET partagés avec lui. Lecture seule ; liste
    vide sans client ou sans document partagé."""
    if client is None:
        return []
    from apps.documents import builders
    from apps.documents.contrats import services as contrats
    from apps.ged import selectors as ged_selectors
    sources = [(source, instance.pk)
               for source in (builders.SOURCE_PV_RECEPTION,
                              builders.SOURCE_BON_LIVRAISON,
                              builders.SOURCE_PV_RECEPTION_DEFINITIVE)]
    for acte in instance.actes_contractuels.all():
        sources += [(contrats.source_ged(acte, langue), acte.pk)
                    for langue in ('fr', 'ar')]
    # Critique du lot 4 (M1) — on part des documents VIVANTS que le client a,
    # jamais du plus ancien dépôt d'une source (qui peut être à la corbeille
    # alors qu'un redépôt, lui, est partagé).
    return ged_selectors.noms_documents_partages_par_sources(
        instance.company, client.pk, sources)


#: APOD16 — ce que le Directeur relit avant de rouvrir ou d'annuler.
EFFET_AVAL = "facturation, garantie et parc en aval le considèrent clos"
GESTE_CHAMPS = 'Modification des champs gelés du chantier clôturé {reference}'


def _rouvre(instance, nouveau_statut):
    """Le changement de statut est-il la RÉOUVERTURE d'un chantier clôturé ?"""
    from .models import Installation
    clos = Installation.Statut.CLOTURE
    return (nouveau_statut is not None
            and Installation.canonical_statut(instance.statut) == clos
            and Installation.canonical_statut(nouveau_statut) != clos)


def _effet_reouverture(instance):
    return (f"Le chantier clôturé {instance.reference} sera rouvert, alors "
            f"que {EFFET_AVAL}.")


def verifier_gel_cloture(serializer, attrs):
    """Appelée par ``InstallationSerializer.validate``. Ne dit rien hors
    clôture verrouillée, ni quand aucun champ gelé ne CHANGE (ACHT58 : un
    client qui renvoie la fiche complète avec les mêmes valeurs est
    accepté).

    Directeur : refus marqué tant que le passe-outre n'est pas demandé, puis
    409 ``motif_requis`` tant que le motif n'est pas écrit (G1) ; l'effet
    annoncé nomme AUSSI la réouverture quand le même PATCH rouvre le chantier
    (M3). Rien n'est inscrit ici : la vue écrit UNE ligne après l'écriture."""
    from core import passe_outre
    instance = serializer.instance
    if instance is None or not instance.cloture_verrouillee:
        return
    errors = {champ: MESSAGE for champ in GELES
              if champ in attrs and attrs[champ] != getattr(instance, champ)}
    if not errors:
        return
    request = serializer.context.get('request')
    if not passe_outre.est_directeur(getattr(request, 'user', None)):
        raise serializers.ValidationError(errors)
    changements = ' ; '.join(
        f"{LIBELLES.get(champ, champ)} : "
        f"{_valeur_lisible(getattr(instance, champ))} → "
        f"{_valeur_lisible(attrs[champ])}"
        for champ in errors)
    effet = (f"Le chantier clôturé {instance.reference} sera modifié — "
             f"{changements}.")
    remis = (documents_remis_au_client(instance, instance.client)
             if 'client' in errors else [])
    if remis:  # APOD14 — ce que l'ancien client a déjà reçu est nommé
        effet += (f" Déjà remis à {instance.client} sur son portail : "
                  f"{', '.join(remis)}.")
    if _rouvre(instance, attrs.get('statut')):
        effet += ' ' + _effet_reouverture(instance)
    if not passe_outre.accorde(request):
        raise passe_outre.refus(errors, request, effet=effet)
    passe_outre.exiger_motif(request, effet=effet)
    serializer.passe_outre_gel_cloture = [
        {'field': champ, 'old': _valeur_journal(getattr(instance, champ)),
         'new': _valeur_journal(attrs[champ])}
        for champ in errors]


def tracer_champs_geles(chantier, request, gel_franchi):
    """La ligne au journal des champs gelés modifiés sur passe-outre, avec le
    motif écrit (exigé par ``verifier_gel_cloture``). Sans champ franchi :
    rien. À appeler APRÈS l'écriture, dans sa transaction."""
    from core import passe_outre
    if gel_franchi:
        passe_outre.tracer(
            chantier, GESTE_CHAMPS.format(reference=chantier.reference),
            request=request, changes=gel_franchi,
            motif=passe_outre.motif_ecrit(request) or None)


def garder_reouverture(avant, nouveau_statut, request, motif, gel_franchi=None):
    """APOD16 — garde HTTP du recul d'un chantier CLÔTURÉ (PATCH ``statut``).

    La règle vit dans ``services.verifier_reouverture_cloture``. Équipe avec
    motif : 403. Motif de réouverture absent : rien ici, le service de
    transition refuse en 409 (non marqué). Directeur avec ce motif :
    passe-outre commun MOTIVÉ (409 marqué sans l'en-tête ; 409
    ``motif_requis`` sans le motif du dialogue ; puis UNE ligne au journal).
    ``gel_franchi`` : champs gelés modifiés par le même PATCH — la même ligne
    nomme les deux gestes (M3). Hors réouverture, ils gardent leur ligne."""
    from rest_framework.exceptions import PermissionDenied

    from core import passe_outre
    from .services import verifier_reouverture_cloture
    raison = verifier_reouverture_cloture(
        avant, nouveau_statut, request.user, motif)
    if raison:
        if motif and not passe_outre.est_directeur(request.user):
            raise PermissionDenied(
                {'detail': raison, 'code': 'droit_manquant'})
        return
    if not _rouvre(avant, nouveau_statut):
        tracer_champs_geles(avant, request, gel_franchi)
        return
    phrase = "Ce chantier est CLÔTURÉ : seul un Directeur peut le rouvrir."
    geste = (f'Réouverture du chantier clôturé {avant.reference} (motif de '
             f'réouverture : {motif})')
    if gel_franchi:
        geste += ' ; ' + GESTE_CHAMPS.format(reference=avant.reference)
    passe_outre.franchir_motive(
        {'detail': phrase, 'statut': [phrase]}, request=request, objet=avant,
        geste=geste, effet=_effet_reouverture(avant), champ='statut',
        changes=[*(gel_franchi or []),
                 {'field': 'statut', 'old': avant.statut,
                  'new': str(nouveau_statut)}])


def garder_annulation(chantier, request, motif):
    """APOD16 — garde HTTP de l'annulation d'un chantier CLÔTURÉ (CHT2).

    La règle vit dans ``services.verifier_annulation_cloture``. Motif absent :
    400 ; équipe avec motif : 403 ; Directeur avec motif : passe-outre commun
    MOTIVÉ (409 marqué, puis 409 ``motif_requis``, puis une ligne au journal).
    Hors clôture, ou chantier déjà annulé (rien à refaire) : rien."""
    from rest_framework.exceptions import PermissionDenied

    from core import passe_outre
    from .models import Installation
    from .services import verifier_annulation_cloture
    raison = verifier_annulation_cloture(chantier, request.user, motif)
    if raison:
        if motif and not passe_outre.est_directeur(request.user):
            raise PermissionDenied(
                {'detail': raison, 'code': 'droit_manquant'})
        raise serializers.ValidationError({'motif': [raison]})
    clos = (Installation.canonical_statut(chantier.statut)
            == Installation.Statut.CLOTURE or chantier.cloture_verrouillee)
    if not clos or chantier.annule:
        return
    passe_outre.franchir_motive(
        {'detail': "Ce chantier est CLÔTURÉ : seul un Directeur peut "
                   "l'annuler."},
        request=request, objet=chantier,
        geste=(f'Annulation du chantier clôturé {chantier.reference} (motif '
               f"d'annulation : {motif})"),
        effet=(f"Le chantier clôturé {chantier.reference} sera annulé (ses "
               "réservations de stock libérées, ses interventions ouvertes "
               f"soldées), alors que {EFFET_AVAL}."),
        changes=[{'field': 'annule', 'old': False, 'new': True}])
