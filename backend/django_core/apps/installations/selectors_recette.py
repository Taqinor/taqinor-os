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


def url_photo_reserve(reserve):
    """L'adresse de la photo d'une réserve, dans la portée de la fiche qui la
    montre (``views.fichiers_reserves``) ; ``None`` sans photo."""
    if not reserve.photo_id:
        return None
    fiche = (f'interventions/{reserve.intervention_id}' if reserve.intervention_id
             else f'chantiers/{reserve.installation_id}')
    return f'/api/django/installations/{fiche}/reserves/{reserve.pk}/photo/fichier/'


def _photo(piece, base):
    """``{id, url, nom}`` de la photo d'une réserve, servie sous ``base``
    (l'adresse de la réserve sur le chantier) dans la portée de la réception
    (``views.fichiers_reserves``). ``None`` sans photo."""
    if piece is None:
        return None
    from apps.records.selectors import nom_lu
    return {'id': piece.pk, 'url': f'{base}/photo/fichier/', 'nom': nom_lu(piece)}


def _memo(memo, base):
    """La note dictée d'une réserve ; ``transcription`` ``None`` tant qu'il
    n'y a aucun texte (le libellé « Non transcrit… » n'en est pas un).
    ``audio_reserve`` : un son existe, réservé au bureau (``url`` ``None``)."""
    from .field_services import son_reserve
    from .swappable import TRANSCRIPTION_NON_CONFIGUREE
    from core.texte_libre import sans_montant
    if memo is None:
        return None
    texte = (memo.transcript or '').strip()
    reserve = son_reserve(memo)
    return {'id': memo.pk,
            'url': f'{base}/memos/{memo.pk}/fichier/' if memo.audio_id and not reserve else None,
            'audio_reserve': reserve,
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


def constats_pour_acte(installation):
    """D-CHL5-83 — ``(étanchéité, production visible)`` : les deux constats faits
    avec le client, tels que la recette les porte ; ``None`` = pas constaté."""
    from .models import CommissioningRecord
    return (CommissioningRecord.objects.filter(installation=installation)
            .values_list('etancheite_toit_ok', 'production_vue_client_ok').first()
            or (None, None))


#: D-CHL5-83 — constats faits avec le client ; vides, ils ne s'impriment pas.
_CONSTATS_PV = (
    ('etancheite_toit_ok', 'Étanchéité des passages de toit'),
    ('production_vue_client_ok', 'Production visible par le client'),
)


def constats_du_pv(record):
    """Les constats FAITS avec le client, en lignes ``{libelle, ok}`` du PV."""
    return [{'libelle': libelle, 'ok': getattr(record, champ)}
            for champ, libelle in _CONSTATS_PV if getattr(record, champ) is not None]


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


def ligne_reserve(reserve, chantier_id):
    """ACHT1509 — une réserve telle que l'écran Réception la lit : le bloc
    ``reserves`` de ``recette_ci.json`` plus l'intervention d'où elle vient
    (``None`` : posée sur le chantier), sa photo et sa note dictée, aux
    adresses de CE chantier : qui lit la réception ouvre les deux."""
    from .services import reserve_contrat
    base = f'/api/django/installations/chantiers/{chantier_id}/reserves/{reserve.pk}'
    return {**reserve_contrat(reserve), 'intervention': reserve.intervention_id,
            'photo': _photo(reserve.photo, base),
            'memo': _memo(reserve.memo, base)}


def reserves_de_reception(installation):
    """Toutes les réserves du chantier (les siennes et celles de ses
    interventions), pièces chargées : une requête, plus une s'il y a des sons."""
    from .services import reserves_chantier_qs
    pieces = ['photo', 'memo'] + (['retiree_par'] if retrait_disponible() else [])
    return [ligne_reserve(r, installation.pk) for r in reserves_chantier_qs(installation)
            .select_related(*pieces)]


def garanties_de_reception(installation):
    """Durées des garanties à dire au client : ``{panneaux, onduleur,
    sans_vente}``. Une source, ``garanties_de_la_vente`` : celle du
    procès-verbal, du contrat et de la facture. ``None`` quand la fiche du
    produit vendu ne porte pas de durée, jamais une durée supposée ;
    ``sans_vente`` : le chantier n'a aucun devis à lire. ``panneaux`` = la
    garantie du produit (la garantie de production n'est pas elle). Deux
    onduleurs aux durées différentes : les deux sont dites."""
    from apps.ventes.utils.garanties import garanties_de_la_vente
    devis = installation.devis
    lues = garanties_de_la_vente(devis) if devis is not None else []

    def durees(mot):
        vues = [g['duree'] for g in lues if g['designation'].split(' (')[0] == mot]
        return ' et '.join(dict.fromkeys(vues)) or None
    return {'panneaux': durees('Panneaux'), 'onduleur': durees('Onduleur'),
            'sans_vente': devis is None}


def photo_chantier_nettoye(installation):
    """La photo du créneau « Chantier nettoyé » la plus récente des
    interventions non annulées du chantier : ``{id, url, ajoutee_le}``,
    ``None`` sans photo. ``url`` = la route des photos d'intervention, qui
    refuse le fichier à un compte hors de la portée ; ``ajoutee_le`` = le
    jour de l'envoi, la seule heure qu'une pièce jointe garde sûrement."""
    from django.contrib.contenttypes.models import ContentType
    from django.utils import timezone

    from apps.records.models import Attachment
    from .field_services import CRENEAU_CHANTIER_NETTOYE, encode_slot_filename, url_photo
    from .models import Intervention
    from .pieces_retirees import sans_pieces_retirees
    piece = (sans_pieces_retirees(Attachment.objects)
             .filter(content_type=ContentType.objects.get_for_model(Intervention),
                     object_id__in=installation.interventions.actives().values('pk'),
                     company=installation.company, mime__startswith='image/',
                     filename__startswith=encode_slot_filename(CRENEAU_CHANTIER_NETTOYE, ''))
             .order_by('-created_at', '-id').first())
    if piece is None:
        return None
    return {'id': piece.pk, 'url': url_photo(piece.object_id, piece.pk),
            'ajoutee_le': timezone.localtime(piece.created_at).isoformat(timespec='seconds')}


def reception_du_chantier(installation):
    """Lot 3 — ``GET chantiers/{id}/reception/`` (contrat
    ``contract_samples/chantier_reception.json``). Lecture seule, aucun prix.

    ACHT1507 : ``date_pose`` et ``date_pose_fin`` = la règle unique de
    ``periode_pose`` (celle de l'en-tête de la fiche et de la page du client) ;
    ``None`` sans source, jamais une date supposée. ``pv_signe`` = l'état que
    lit le refus de ``ModifierReserveView`` : l'écran n'offre plus « Modifier »
    qu'au Directeur."""
    from .periode_pose import periode_de_pose
    periode = periode_de_pose(installation)
    debut, fin = periode['debut'], periode['fin']
    return {
        'installation': installation.pk,
        'date_pose': debut.isoformat() if debut else None,
        'date_pose_fin': fin.isoformat() if fin else None,
        'equipe_nom': equipe_nom_du_chantier(installation),
        'signature': signature_de_reception(installation),
        'pv_signe': pv_reception_signe(installation),
        'reserves': reserves_de_reception(installation),
        'garanties': garanties_de_reception(installation),
        'chantier_nettoye': photo_chantier_nettoye(installation),
    }
