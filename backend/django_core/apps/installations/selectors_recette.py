"""ACAL667 — les valeurs ATTENDUES par chaîne d'une fiche de recette.

Module frère de ``selectors.py`` (fichier-mur) : le chantier ne porte aucun
champ calepinage, il se BRANCHE sur le sélecteur du calepinage retenu de son
devis (import fonction-local, frontière inter-apps). Lecture pure. Forme :
``contract_samples/recette_valeurs_attendues.json`` (ACAL666).
"""

MOTIF_SANS_CALEPINAGE = ('aucun calepinage retenu pour le devis de ce chantier : '
                         'les valeurs attendues ne sont pas calculées')
MOTIF_SANS_VALEURS = ('aucune chaîne publiée ou fiche du module incomplète (Voc, Isc, '
                      'Pmax) sur le calepinage retenu : les valeurs attendues ne sont '
                      'pas calculées')


def valeurs_attendues_du_chantier(installation, *, temperature_c=None,
                                  eclairement_w_m2=None):
    """``{installation, chaines, temperature_c, eclairement_w_m2[, motif]}``."""
    from apps.calepinage.selectors import calepinage_retenu_pour_devis
    from apps.calepinage.selectors_chantier import valeurs_attendues_par_chaine

    reponse = {'installation': installation.pk, 'chaines': [],
               'temperature_c': None, 'eclairement_w_m2': None}
    bloc = (calepinage_retenu_pour_devis(installation.devis_id, installation.company)
            if installation.devis_id else None)
    if bloc is None:
        return {**reponse, 'motif': MOTIF_SANS_CALEPINAGE}
    lignes = valeurs_attendues_par_chaine(
        installation.devis_id, installation.company,
        temperature_c=temperature_c, eclairement_w_m2=eclairement_w_m2)
    if not lignes:
        return {**reponse, 'motif': MOTIF_SANS_VALEURS}
    from apps.calepinage.services.valeurs_attendues import (
        ECLAIREMENT_STC_W_M2, TEMPERATURE_STC_C,
    )

    corrigee = lignes[0]['corrigee']
    reponse['temperature_c'] = float(temperature_c) if corrigee else TEMPERATURE_STC_C
    reponse['eclairement_w_m2'] = float(eclairement_w_m2) if corrigee else ECLAIREMENT_STC_W_M2
    for ligne in lignes:
        repere = 'CH%s' % ligne['chaine']
        reponse['chaines'].append({
            'chaine': repere, 'chaine_affichee': ligne['chaine_affichee'],
            'modules': ligne['modules'],
            'voc_attendu_v': ligne['voc_v' if corrigee else 'voc_stc_v'],
            'isc_attendu_a': ligne['isc_a' if corrigee else 'isc_stc_a'],
            'pmax_attendu_w': ligne['pmax_w' if corrigee else 'pmax_stc_w'],
            'sources': ligne['sources'] + ['calepinage retenu #%s : chaîne %s de %d modules'
                                           % (bloc['id'], 'CH%s' % ligne['chaine_affichee'], ligne['modules'])],
            'corrigee': corrigee,
            'isc_corrige_motif': ligne.get('isc_corrige_motif'),
        })
    return reponse


def equipe_nom_du_chantier(installation):
    """ACHT1507 — le nom à écrire après la date de pose : la lecture unique de
    la fiche (``entete_chantier.equipe_du_chantier``) ; ``None`` sinon."""
    from .entete_chantier import equipe_du_chantier
    return equipe_du_chantier(installation)


def acte_de_reception_signe(installation):
    """L'acte « Réception des travaux » SIGNÉ du dossier contractuel, le plus
    récemment signé ; ``None`` sinon (relation inverse de
    ``documents.ActeContractuel``, FK chaîne vers le chantier)."""
    return (installation.actes_contractuels
            .filter(type='pv_reception', statut='signe')
            .order_by('-signe_le', '-id').first())


def signature_de_reception(installation):
    """ACHT1508 — ``{image, signataire_nom, signe_le, mode}`` une fois la
    réception signée : l'acte signé fait foi, à défaut la signature posée sur
    le chantier (``signer-client``) ; ``None`` avant. ``image`` ``None`` pour
    une signature sur papier : il n'y a pas de tracé à montrer."""
    from django.utils import timezone
    acte = acte_de_reception_signe(installation)
    if acte is not None:
        source, mode = acte, acte.mode_signature or None
    elif installation.signe_le and installation.signature_client:
        source, mode = installation, 'sur_place'
    else:
        return None
    return {
        'image': source.signature_client or None,
        'signataire_nom': (source.signataire_nom or '').strip() or None,
        'signe_le': (timezone.localtime(source.signe_le).isoformat(timespec='seconds')
                     if source.signe_le else None),
        'mode': mode,
    }


def _piece(piece):
    """``{id, url, nom}`` d'une pièce jointe ; l'URL est celle que sert
    ``records``, jamais une adresse fabriquée ici. ``None`` sans pièce."""
    from apps.records.serializers import AttachmentSerializer
    if piece is None:
        return None
    return {'id': piece.pk, 'url': AttachmentSerializer().get_url(piece),
            'nom': piece.filename}


def _sons_hors_portee(reserves):
    """Point 8 (lot 4) — les mémos sonores de ``reserves`` que la route du son
    refusera à ce compte (``interventions_de_terrain``, sa règle même) : la
    fiche se lit plus largement que les interventions. Une requête au plus."""
    from .models import Intervention
    from .selectors_portee import interventions_de_terrain
    from core import texte_libre
    user = texte_libre.lecteur()
    memos = {r.memo_id: r.memo.intervention_id for r in reserves
             if r.memo_id and r.memo.audio_id}
    if not memos or not getattr(user, 'is_authenticated', False):
        return set()
    lisibles = set(interventions_de_terrain(
        Intervention.objects.filter(company_id=user.company_id, pk__in=set(memos.values())),
        user).values_list('pk', flat=True))
    return {memo for memo, intervention in memos.items() if intervention not in lisibles}


def _memo(memo, hors_portee=()):
    """La note dictée d'une réserve ; ``transcription`` ``None`` tant qu'il
    n'y a aucun texte (le libellé « Non transcrit… » n'en est pas un).
    ``audio_reserve`` : un son existe, réservé au bureau (``url`` ``None``) ;
    ``audio_hors_portee`` : il existe, réservé à l'équipe du chantier."""
    from .field_services import son_reserve, url_son_memo
    from .swappable import TRANSCRIPTION_NON_CONFIGUREE
    from core.texte_libre import sans_montant
    if memo is None:
        return None
    texte = (memo.transcript or '').strip()
    bureau, equipe = son_reserve(memo), memo.pk in hors_portee
    return {'id': memo.pk, 'url': None if equipe else url_son_memo(memo),
            'audio_reserve': bureau, 'audio_hors_portee': equipe and not bureau,
            'transcription': (sans_montant(texte)
                              if texte != TRANSCRIPTION_NON_CONFIGUREE and texte else None)}


def filtre_reserves_ouvertes():
    """ACHT1528 — LA définition d'une réserve ouverte, partout : statut
    « ouverte » ET non retirée (le retrait ne change pas le statut). Tout
    lecteur (remise, réception, PV, portail, carte, compteur) passe par ici."""
    from django.db.models import Q
    from .models import Reserve
    return Q(statut=Reserve.Statut.OUVERTE, retiree_le__isnull=True)


def date_de_pose_pour_acte(installation):
    """``(date, commencee)`` — la date de pose qu'un acte imprime, celle de la
    fiche et de la page du client : le DÉBUT RÉEL d'une pose commencée
    (``carte_chantier.pose_commencee``), sinon la date fixée
    (``date_de_pose``) ; ``(None, False)`` quand aucune pose n'est fixée —
    jamais l'estampille du passage à « Planifié »."""
    from .carte_chantier import pose_commencee
    from .date_de_pose import date_de_pose
    debut = pose_commencee(installation).get('debut_pose')
    return (debut, True) if debut else (date_de_pose(installation), False)


def pose_lancee_pour_acte(installation):
    """P45-04 — la pose du chantier est-elle commencée OU faite ? Vrai dès un
    premier jour de pose réel (``carte_chantier.pose_commencee``) ou dès que
    le chantier est « en cours » ou au-delà (installé, réceptionné, clôturé).
    Un acte ne dit alors plus qu'elle « sera programmée » ni « à convenir »."""
    from .carte_chantier import pose_commencee
    from .models import Installation
    ordre = Installation.STATUT_ORDER
    statut = Installation.canonical_statut(installation.statut)
    return bool(pose_commencee(installation).get('debut_pose')) or (
        statut in ordre and ordre.index(statut) >= ordre.index(Installation.Statut.EN_COURS))


def reserves_pour_acte(installation):
    """``(lignes, datees)`` — les réserves OUVERTES du chantier telles qu'un
    acte les imprime (procès-verbal de réception), de la plus ancienne à la
    plus récente (``filtre_reserves_ouvertes`` : ni levées ni retirées). Une
    ligne = le libellé, puis entre parenthèses le jour du signalement et,
    quand ils sont saisis, l'échéance de levée et le responsable (ce que
    l'écran affiche). ``datees`` : AU MOINS UNE porte une échéance — l'acte
    ne dit alors aucun autre délai (une seule échéance dite), et une réserve
    sans échéance le dit sur sa ligne. Ni photo, ni montant."""
    from django.utils import timezone

    from .services import reserves_ouvertes
    reserves = sorted(reserves_ouvertes(installation), key=lambda r: (r.date_creation, r.pk))
    datees = any(r.date_echeance for r in reserves)
    lignes = []
    for reserve in reserves:
        # N° 40 — l'acte part du texte d'ORIGINE : jamais le texte masqué pour
        # l'émetteur ; l'acte en retire le montant pour TOUT émetteur (``contrats``).
        libelle = ' '.join((reserve.description or '').split()) or 'Réserve'
        jour = timezone.localtime(reserve.date_creation).strftime('%d/%m/%Y')
        if reserve.date_echeance:
            jour += f' ; à lever avant le {reserve.date_echeance:%d/%m/%Y}'
        elif datees:
            jour += ' ; délai de levée à convenir'
        responsable = ' '.join((reserve.responsable or '').replace('(', ' ').replace(')', ' ').split())
        if responsable:
            jour += f' ; responsable : {responsable}'
        lignes.append(f'{libelle} (signalée le {jour})')
    return lignes, datees


def refuser_reserve_retiree(reserve, geste):
    """ACHT1528 — une réserve RETIRÉE n'est plus un travail en cours : 409 en
    clair sur tout geste. Rend la réserve sinon."""
    from django.utils import timezone
    from core.conflit_etat import ConflitEtat
    if reserve is not None and reserve.retiree_le:
        raise ConflitEtat(
            f'Réserve retirée le {timezone.localtime(reserve.retiree_le):%d/%m/%Y} '
            f'(saisie par erreur) : {geste} impossible.')
    return reserve


def retrait_disponible():
    """ACHT1528 — ``Reserve`` porte-t-elle les trois champs du retrait
    (``retiree_le``, ``retiree_par``, ``motif_retrait``) ? Leur migration est
    au lot srv-terrain ; sans eux, rien n'est retiré ni prétendu retiré."""
    from .models import Reserve
    champs = {f.name for f in Reserve._meta.get_fields()}
    return {'retiree_le', 'retiree_par', 'motif_retrait'} <= champs


def retrait_reserve(reserve):
    """ACHT1528 — ``{le, par, motif}`` d'une réserve retirée, ``None`` pour
    une réserve en vigueur."""
    from django.utils import timezone
    from .nom_client import nom_personne
    from core.texte_libre import sans_montant
    le = getattr(reserve, 'retiree_le', None)
    if le is None:
        return None
    return {'le': timezone.localtime(le).isoformat(timespec='seconds'),
            'par': nom_personne(reserve.retiree_par),
            'motif': sans_montant(reserve.motif_retrait) or ''}


def pv_reception_signe(installation):
    """Le PV de réception est-il signé (acte du dossier contractuel, ou
    signature posée sur le chantier) ?"""
    return bool(installation.signe_le) or acte_de_reception_signe(installation) is not None


def ligne_reserve(reserve, hors_portee=None):
    """ACHT1509 — une réserve telle que l'écran Réception la lit : le bloc
    ``reserves`` de ``recette_ci.json`` plus l'intervention d'où elle vient
    (``None`` : posée sur le chantier), sa photo et sa note dictée."""
    from .services import reserve_contrat
    if hors_portee is None:
        hors_portee = _sons_hors_portee([reserve])
    return {**reserve_contrat(reserve), 'intervention': reserve.intervention_id,
            'photo': _piece(reserve.photo),
            'memo': _memo(reserve.memo, hors_portee)}


def reserves_de_reception(installation):
    """Toutes les réserves du chantier (les siennes et celles de ses
    interventions), pièces chargées : une requête, plus une s'il y a des sons."""
    from .services import reserves_chantier_qs
    pieces = ['photo', 'memo'] + (['retiree_par'] if retrait_disponible() else [])
    reserves = list(reserves_chantier_qs(installation).select_related(*pieces))
    hors_portee = _sons_hors_portee(reserves)
    return [ligne_reserve(r, hors_portee) for r in reserves]


def reception_du_chantier(installation):
    """Lot 3 — ``GET chantiers/{id}/reception/`` (contrat
    ``contract_samples/chantier_reception.json``). Lecture seule, aucun prix.

    ACHT1507 : ``date_pose`` et ``date_pose_fin`` = la règle unique de
    ``periode_pose`` (celle de l'en-tête de la fiche et de la page du client) ;
    ``None`` sans source, jamais une date supposée."""
    from .periode_pose import periode_de_pose
    periode = periode_de_pose(installation)
    debut, fin = periode['debut'], periode['fin']
    return {
        'installation': installation.pk,
        'date_pose': debut.isoformat() if debut else None,
        'date_pose_fin': fin.isoformat() if fin else None,
        'equipe_nom': equipe_nom_du_chantier(installation),
        'signature': signature_de_reception(installation),
        'reserves': reserves_de_reception(installation),
    }
