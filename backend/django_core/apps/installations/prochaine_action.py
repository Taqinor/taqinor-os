"""ACHT1001 — « Prêt à poser ? » et « Prochaine action » d'un chantier,
calculés au SERVEUR (contrat ``contract_samples/chantier_pret_a_poser.json``).

Lecture seule. Les faits et l'étape viennent de ``carte_chantier``
(``faits_des_chantiers``, ``etape_utile`` : UNE décision pour la carte et la
fiche, ACHT1512) ; ce module n'y ajoute que les titres et les gestes de la
fiche. La vente se lit par la façade ``apps.ventes.selectors``. Une valeur
sans source est ``None`` ; aucun montant sans ``ventes_voir``."""
from core.texte_libre import TexteLu, voit_montants_vente

_MOIS = ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août',
         'sept.', 'oct.', 'nov.', 'déc.')
#: Gestes qui ouvrent un écran d'argent : aucun bouton sans les montants.
_GESTES_VENTE = {'demander_acompte', 'facturer_etape'}
#: Rejeu R2 — ce qui manque quand la pose a une date mais personne pour poser.
EQUIPE_A_CHOISIR = 'équipe à choisir'


def _jour(d):
    return f'{d.day} {_MOIS[d.month - 1]}'


def _action(cle, libelle, detail, geste, montants):
    return {'cle': cle, 'libelle': libelle, 'detail': detail,
            'geste': None if geste in _GESTES_VENTE and not montants else geste}


def preparation_chantier(installation, user):
    """``{'pret_a_poser': {...}, 'prochaine_action': {...}|None}`` d'UN
    chantier : la variante en lot appliquée à une liste d'un élément, donc la
    MÊME définition que la synthèse, le planning et la fiche. La fiche compte
    en plus la réponse du client (``_point_du_client``)."""
    from .regles_etape import raison_a_lire

    preparation = preparations_chantiers([installation], user, fiche=True)[installation.pk]
    preparation['pret_a_poser']['statut_raison'] = raison_a_lire(installation, user)
    return preparation


def preparations_chantiers(installations, user, fiche=False):
    """LA définition de « prêt à poser » (critique I4) : ``{pk: préparation}``
    pour une liste de chantiers. Quatre points : acompte reçu
    (``acompte_paye_pour_devis``), matériel sans manque, dossier 82-21, date et
    équipe de pose. Le dossier 82-21 avertit sans bloquer : son point reste
    « pas en règle », ``ok`` ne le lit pas, ``avertissement_dossier`` le dit
    (phrase, ou ``None``). Les faits sont ceux de la carte
    (``carte_chantier.faits_des_chantiers``), lus EN LOT : le nombre de
    requêtes ne grandit pas avec la liste."""
    from apps.crm.selectors import partager_oppositions
    from apps.ventes.selectors import acomptes_des_ventes, etat_vente_map
    from core.dates import aujourd_hui_local
    from .carte_chantier import (
        _ajouter_jours_de_pose, _ajouter_pose_passee, _devis_de_la_societe,
        faits_des_chantiers, resumes_materiel)
    from .conflits_chantier import conflits_par_chantier
    from .date_de_pose import poses_par_chantier, poses_retenues
    from .permissions import peut_ecrire_au_client

    installations = list(installations)
    partager_oppositions(installations)  # ACHT1923 : une lecture pour la liste
    jour = aujourd_hui_local()
    montants, ecrire = voit_montants_vente(user), peut_ecrire_au_client(user)
    resumes = resumes_materiel(installations)
    # Un devis d'une autre société n'est jamais lu.
    devis = _devis_de_la_societe(installations)
    etats = etat_vente_map(devis, user) if devis else {}
    # Tour 5, F-2 — le montant de l'ACOMPTE, jamais le total encaissé ; lu pour
    # la seule fiche, qui l'affiche à qui voit les prix de vente.
    acomptes = acomptes_des_ventes(devis) if fiche and montants and devis else {}
    par = poses_par_chantier(installations)
    faits = faits_des_chantiers(
        installations, resumes, poses_retenues(installations, jour, par), jour, etats,
        user=user)
    _ajouter_pose_passee(faits, installations, par, jour)  # le fait de la carte
    if fiche:   # pose commencée : son premier jour, pas la prochaine journée
        _ajouter_jours_de_pose(faits, installations, par, jour)
        # RF-3 — la fiche dit le conflit de sa carte ; « prêt à poser », lui,
        # ne le lit pas (le Planning le signale à côté).
        for pk, conflit in conflits_par_chantier(installations, jour, user).items():
            faits[pk]['conflit'] = conflit
    return {i.pk: _assembler(i, resumes.get(i.pk), acomptes.get(i.devis_id),
                             faits[i.pk], montants, ecrire, fiche)
            for i in installations}


def _point_du_client(confirmation):
    """La cinquième condition de la fiche, « Le client a confirmé » : la même
    pour TOUS les rôles (ni montant ni coordonnée), sinon le Technicien lisait
    « 4 sur 4 » et le bureau « 4 sur 5 ». ``None`` quand rien n'est à confirmer
    (pas de date, pose commencée). Comptée, mais hors de ``ok``, qui dit ce qui
    dépend de nous : la synthèse exige en plus cette confirmation
    (``synthese_chantiers._prets_a_poser``)."""
    if not confirmation:
        return None
    from datetime import date as _date, datetime as _datetime

    from django.utils import timezone
    recue = confirmation['etat'] == 'confirmee'
    valeur = None
    if recue:
        canal = 'au téléphone' if confirmation['canal'] == 'telephone' else 'par son lien'
        le = timezone.localtime(_datetime.fromisoformat(confirmation['confirmee_le']))
        valeur = f'{canal} · {_jour(le)}'
    elif confirmation.get('date_proposee'):
        valeur = f"propose le {_jour(_date.fromisoformat(confirmation['date_proposee']))}"
    return ('confirmation_client', recue, 'Le client a confirmé', valeur)


#: T7-5 — aucune liste de matériel : ni coche ni « complet ».
LISTE_A_RENSEIGNER = 'à renseigner'


def liste_a_renseigner(cle, valeur):
    """Le point « Liste du matériel · à renseigner » : décoché, il AVERTIT sans
    empêcher « prêt » (critique C1 : « Nomenclature vide » ne bloque pas)."""
    return cle == 'materiel' and valeur == LISTE_A_RENSEIGNER


def _point_du_materiel(resume, etat):
    """MAT-1 — « complet » = ni manque ni article encore en route (la même
    règle que l'écran Matériel : ``carte_chantier.comptes_materiel``). T10-2 —
    aucun article compté (liste vide, libre, ou de seules prestations) : la
    liste est à renseigner, comme le dit la carte ; jamais une coche verte."""
    if resume and resume['lignes_total']:
        return ('materiel', etat not in ('a_commander', 'en_route'), 'Matériel complet',
                f"{resume['lignes_ok']} / {resume['lignes_total']}")
    return ('materiel', False, 'Liste du matériel', LISTE_A_RENSEIGNER)


def _assembler(installation, resume, montant_acompte, faits, montants, ecrire=False, fiche=False):
    """Rejeu R2 — « Date et équipe » n'est acquis qu'avec une date ET une
    équipe (``entete_chantier.equipes_des_chantiers``) ; sans équipe, la valeur le dit."""
    from .carte_chantier import (
        DOSSIER_DEPOSE_NON_APPROUVE, avertissement_dossier, date_de_pose_dite)
    acompte, equipe = faits['acompte'], faits['equipe']
    date = date_de_pose_dite(faits)  # S3 — la date de la carte et de l'en-tête
    points = [
        ('acompte', acompte, 'Acompte reçu',
         montant_acompte if acompte and montants else None),
        _point_du_materiel(resume, faits['etat_materiel']),
        # D-CHL5-99 (fondateur, 27/12/2026) — le point se coche dès « Déposé » ;
        # sa valeur dit encore « pas encore approuvé », l'avertissement reste.
        ('dossier_82_21',
         faits['dossier_ok'] or faits['dossier_detail'] == DOSSIER_DEPOSE_NON_APPROUVE,
         'Dossier réseau (loi 82-21)', faits['dossier_detail']),
        ('date_equipe', date is not None and equipe is not None, 'Date et équipe',
         f"{_jour(date)} · {equipe or EQUIPE_A_CHOISIR}" if date else None),
    ]
    ok = all(p[1] for p in points if p[0] != 'dossier_82_21' and not liste_a_renseigner(p[0], p[3]))
    dossier = avertissement_dossier(faits)
    # Maquette : « Tout est prêt de notre côté. » ne se dit que les quatre points acquis.
    tout_pret = fiche and all(p[1] for p in points)
    du_client = _point_du_client(faits.get('confirmation')) if fiche else None
    points += [du_client] if du_client else []
    pret = {'ok': ok,
            'nombre_ok': sum(1 for p in points if p[1]), 'total': len(points),
            'points': [{'cle': c, 'ok': bool(ok), 'libelle': lib, 'valeur': val}
                       for c, ok, lib, val in points]}
    return {'pret_a_poser': pret,
            'etat_materiel': faits['etat_materiel'],
            'avertissement_dossier': f'{dossier[0].upper()}{dossier[1:]}' if dossier else None,
            'prochaine_action': _prochaine(installation, faits, montants, ecrire, tout_pret)}


def _action_de_pose(installation, date, confirmation, montants, cle=None, ecrire=False,
                    tout_pret=False):
    """L'habillage de « poser » et de « confirmer la pose » (titre avec le nom,
    raison en détail). ``cle`` est celle rendue par ``etape_utile`` ; absente,
    la même règle (``carte_chantier.cle_de_pose``) la donne. ``ecrire`` : le
    compte peut écrire au client (``permissions.peut_ecrire_au_client``, la
    règle de la route ``lien-whatsapp``) ; sinon aucun geste. Le rappel porte
    sur la date prévue : si le client en propose une autre, le geste est de
    replanifier, pas de lui rappeler la date qu'il refuse. Client opposé au
    contact : aucun rappel offert (la route le refuserait) ; la date qu'il
    propose lui-même se replanifie au planning, sans le prévenir. ``tout_pret`` :
    il ne manque que sa réponse, la fiche le dit d'abord."""
    from .carte_chantier import cle_de_pose
    if (cle or cle_de_pose(confirmation)) == 'poser':
        # Phrases FABRIQUÉES par le serveur : pas un texte libre, jamais jugées.
        return _action('poser', TexteLu(f'Poser le {_jour(date)}'), None, 'ouvrir_planning', montants)
    detail = f"Pose du {_jour(date)} : le client n'a pas encore confirmé."
    if tout_pret:
        detail = f'Tout est prêt de notre côté. {detail}'
    geste = 'envoyer_rappel_whatsapp'
    proposee = (confirmation or {}).get('date_proposee')
    if proposee:
        geste = 'replanifier_prevenir'
        from datetime import date as _date
        detail = (f'Pose du {_jour(date)} : le client propose plutôt le '
                  f'{_jour(_date.fromisoformat(proposee))}, à confirmer avec lui.')
    if ecrire:
        from .whatsapp_client import refus_de_contact
        if refus_de_contact(installation):
            geste = 'ouvrir_planning' if proposee else None
    return _action('confirmer_pose', _confirmer_avec(installation), TexteLu(detail),
                   geste if ecrire else None, montants)


def _confirmer_avec(installation):
    from .nom_client import nom_affiche_client
    client = getattr(installation, 'client', None)
    nom = nom_affiche_client(client.prenom, client.nom) if client is not None else None
    return f'Confirmer la pose avec {nom}' if nom else 'Confirmer la pose avec le client'


def _prochaine(installation, faits, montants, ecrire=False, tout_pret=False):
    """L'étape décidée par ``carte_chantier.etape_utile``, avec le titre, le
    détail et le geste de la fiche. ``None`` : annulé ou clôturé."""
    from .carte_chantier import (
        DOSSIER_A_RENSEIGNER, _pluriel, avertissement_dossier, etape_utile, phrase_finie)
    if installation.annule:
        return None
    cle, _niveau, phrase = etape_utile(installation, faits)
    if cle is None:
        return None
    date, detail = faits['date'], None
    if cle == 'regler_conflit':
        # Phrase FABRIQUÉE par le serveur : pas un texte libre, jamais jugée.
        libelle, geste = 'Régler le conflit au planning', 'ouvrir_planning'
        detail = TexteLu(phrase_finie(phrase))
        # Delta 9 (D4) — le jour du conflit : le planning s'ouvre sur SA semaine.
        return {**_action(cle, libelle, detail, geste, montants),
                'jour': faits['conflit']['date'].isoformat()}
    elif cle == 'demander_acompte':
        # Pourquoi maintenant : la phrase de la carte, sans montant.
        libelle, geste = "Demander l'acompte", 'demander_acompte'
        detail = TexteLu(phrase_finie(phrase))
    elif cle == 'commander_manques':
        libelle, geste = 'Commander le matériel manquant', 'commander_manques'
        detail = f"{faits['manques']} référence(s) en pénurie."
    elif cle == 'envoyer_commande':
        libelle, geste = 'Envoyer la commande de matériel', 'envoyer_commande'
        detail = 'Le bon de commande est au brouillon.'
    elif cle == 'dossier_82_21':
        libelle, geste = 'Faire avancer le dossier réseau', None
        detail = faits['dossier_detail']
        if detail == DOSSIER_A_RENSEIGNER:
            libelle, detail = 'Renseigner le dossier réseau', None
        elif detail:
            detail = phrase_finie(f'Dossier réseau {detail}')
    elif cle == 'fixer_date_pose':
        libelle = "Choisir l'équipe de pose" if date else 'Fixer la date de pose'
        geste = 'fixer_date_pose'
        dossier = avertissement_dossier(faits)
        detail = phrase_finie(f'Attention : {dossier}') if dossier else None
    elif cle in ('confirmer_pose', 'poser'):
        return _action_de_pose(installation, date, faits.get('confirmation'), montants, cle, ecrire,
                               tout_pret)
    elif cle == 'terminer_pose':
        # Fini sur le toit, pas par un message : aucun geste de la liste fermée
        # ne termine une pose, donc aucun bouton (l'écran dit qui agit).
        libelle, geste = 'Terminer la pose', None
    elif cle == 'mettre_en_service':
        libelle, geste = phrase, 'ouvrir_planning'
    elif cle == 'fixer_reception':
        libelle, geste = 'Fixer la réception avec le client', 'fixer_reception'
        notee = installation.date_reception
        detail = TexteLu(phrase_finie(f'Réception notée le {_jour(notee)}' if notee else phrase))
    elif cle == 'facturer_etape':
        # La tranche vraiment due, celle que la carte nomme, et elle seule :
        # sans ``ventes_voir`` la carte n'en nomme aucune, la fiche non plus
        # (S7). Facture pas encore émise (à créer ou en brouillon) : le titre
        # dit de facturer et la phrase de la carte dit « à facturer ». Émise
        # et impayée : la phrase de la carte, « à encaisser ».
        a_facturer = faits.get('tranche_due') if faits.get('tranche_a_facturer') else None
        libelle = f'Facturer : {a_facturer}' if a_facturer else phrase
        detail, geste = phrase_finie(phrase) if a_facturer else None, 'facturer_etape'
    else:
        reserves = faits.get('reserves_ouvertes') or 0
        libelle, geste = 'Clôturer le chantier', None
        if reserves:
            libelle = 'Lever les réserves avant de clôturer'
            detail = _pluriel(reserves, 'réserve ouverte.', 'réserves ouvertes.')
    return _action(cle, libelle, detail, geste, montants)
