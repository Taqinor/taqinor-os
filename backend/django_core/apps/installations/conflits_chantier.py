"""RF-3 — le conflit d'un chantier : une équipe ou une personne placée sur
deux chantiers le même jour, d'aujourd'hui à J+7.

La règle est celle du Planning et d'Aujourd'hui
(``synthese_chantiers._conflits_a_venir``) ; ce module la rend PAR CHANTIER et
EN LOT, pour que la carte, la fiche et Aujourd'hui disent le même état. Un
chantier que le compte ne lit pas n'est jamais nommé."""
from datetime import timedelta

from core.scoping import visible_user_ids

from .date_de_pose import FENETRE_JOURS
from .models import Installation

#: Ce qu'on dit d'un chantier que le compte ne lit pas : jamais son nom.
AUTRE_CHANTIER = 'un autre chantier'


def phrase_du_conflit(date, qui, avec, jour):
    """LA phrase d'un conflit (carte, fiche, « À régler »), sans point final :
    « Conflit lundi : Équipe Hamza aussi sur Riad Fassi — Marrakech »."""
    from .synthese_chantiers import _quand
    return f"Conflit {_quand(date, jour)} : {qui} aussi sur {', '.join(avec) or AUTRE_CHANTIER}"


def _conflits_de_la_societe(company_id, jour):
    """Les conflits de TOUTE la société, de ``jour`` à J+7, dans l'ordre et par
    la règle d'Aujourd'hui. Une lecture (et ses préchargements), quel que soit
    le nombre de chantiers ou de conflits."""
    from .selectors import interventions_actives
    from .synthese_chantiers import _conflits_a_venir
    interventions = (
        interventions_actives(company_id, jour, jour + timedelta(days=FENETRE_JOURS))
        .filter(installation__company_id=company_id)
        .select_related('installation', 'installation__client', 'equipe_ref', 'technicien')
        .order_by('date_prevue', 'id'))
    return _conflits_a_venir(list(interventions), jour)


def _interventions_lues(company_id, user, jour, conflits):
    """Les interventions de ces conflits que ``user`` lit, par la portée
    d'Aujourd'hui (``qui_sort``) : celles de ses chantiers, plus les siennes une
    à une (``planning_semaine._miennes``) ; pour le lecteur de l'état seulement
    (Commercial), celles des chantiers de sa liste (``scoper_chantiers_etat``).
    ``None`` : il les lit toutes."""
    if visible_user_ids(user) is None:
        return None
    from .permissions import lit_seulement_l_etat
    from .planning_semaine import _miennes
    from .selectors import scoper_chantiers, scoper_chantiers_etat
    scoper = scoper_chantiers_etat if lit_seulement_l_etat(user) else scoper_chantiers
    prises = [i for _conflit, ivs in conflits for i in ivs]
    chantiers = set(scoper(
        Installation.objects.filter(
            company_id=company_id, pk__in={i.installation_id for i in prises}),
        user).values_list('pk', flat=True))
    portee = _miennes(company_id, user, jour, jour + timedelta(days=FENETRE_JOURS))
    siennes = portee[0] if portee else ()
    return {i.pk for i in prises if i.installation_id in chantiers or i.pk in siennes}


def conflits_partages(company_id, debut, lues, servis):
    """D2 — ce que le Planning d'un compte BORNÉ doit encore dire : les conflits
    de la société (``_conflits_de_la_societe``, la source de la fiche) dont il
    voit une carte et que ses seules cartes ne montrent pas, l'autre chantier
    n'étant pas lu. La fiche disait « Conflit mercredi », la grille rien.

    ``lues`` = ids des interventions de sa semaine ; ``servis`` = les conflits
    déjà trouvés. Même forme qu'eux, avec ses cartes seulement et sans remède
    (aucun créneau n'est cherché) : rien ne dit quel est l'autre chantier.
    Nombre de requêtes constant."""
    from .synthese_chantiers import conflit_id
    dits, ajoutes = {conflit_id(c) for c in servis}, []
    for conflit, ivs in _conflits_de_la_societe(company_id, debut):
        siennes = [i.pk for i in ivs if i.pk in lues]
        partage = {**conflit, 'cartes': siennes, 'remede': None}
        if siennes and conflit_id(partage) not in dits:
            dits.add(conflit_id(partage))
            ajoutes.append(partage)
    return ajoutes


def _fait(chantier_id, conflit, interventions, jour, nommer):
    """Le conflit vu d'UN chantier : ``date``, ``avec`` (les autres chantiers,
    ceux que le compte lit seulement), ``phrase`` ; et de quoi écrire sa ligne
    d'Aujourd'hui (``identite``, ``interventions`` lues)."""
    from .synthese_chantiers import _titre
    avec = {i.installation_id: _titre(i.installation) for i in interventions
            if i.installation_id != chantier_id} if nommer else {}
    date = interventions[0].date_prevue
    return {'date': date, 'avec': list(avec.values()),
            'phrase': phrase_du_conflit(date, conflit['equipe_nom'], avec.values(), jour),
            'identite': {**conflit, 'cartes': [i.pk for i in interventions]},
            'interventions': interventions}


def conflits_par_chantier(chantiers, jour, user=None):
    """``{pk: conflit}`` (``_fait``) des seuls chantiers de la liste pris dans
    un conflit d'ici J+7 ; le plus proche quand il y en a plusieurs. Ni un
    chantier annulé, ni un chantier clôturé. ``user`` : qui regarde ; un
    conflit entre interventions qu'il ne lit pas ne lui est pas dit. Sans
    compte, le conflit est dit et aucun autre chantier n'est nommé. Nombre de
    requêtes constant par société."""
    par_societe = {}
    for c in chantiers:
        if not c.annule and Installation.canonical_statut(c.statut) != Installation.Statut.CLOTURE:
            par_societe.setdefault(c.company_id, set()).add(c.pk)
    faits = {}
    for company_id, lot in par_societe.items():
        conflits = _conflits_de_la_societe(company_id, jour)
        if not conflits:
            continue
        lues = _interventions_lues(company_id, user, jour, conflits) if user is not None else None
        for conflit, ivs in conflits:   # par date, l'équipe avant la personne
            lisibles = [i for i in ivs if lues is None or i.pk in lues]
            for pk in {i.installation_id for i in lisibles} & lot:
                faits.setdefault(pk, _fait(pk, conflit, lisibles, jour, user is not None))
    return faits


def lignes_des_conflits(conflits, faits, jour):
    """Les lignes « conflit » d'« À régler » : UNE par conflit servi au compte
    (``_conflits_a_venir``), plus une par conflit que la carte dit
    (``faits[pk]['conflit']``) et que cette lecture n'a pas vu, l'autre
    chantier étant hors de la portée du compte. Aucune requête."""
    from .synthese_chantiers import _ligne_conflit, conflit_id
    lignes = [_ligne_conflit(conflit, ivs, jour) for conflit, ivs in conflits]
    servis = {ligne['conflit_id'] for ligne in lignes}
    dits = sorted((f['conflit'] for f in faits.values() if f.get('conflit')),
                  key=lambda c: (c['date'], c['interventions'][0].pk))
    for dit in dits:
        cle = conflit_id(dit['identite'])
        if cle not in servis:
            servis.add(cle)
            lignes.append(_ligne_conflit(dit['identite'], dit['interventions'], jour))
    return lignes


def a_dire_hors_conflit(a_regler, faits):
    """Les ``(chantier, état)`` de ``nb_a_regler`` qui ont encore quelque chose
    à dire à côté de leur ligne « conflit » : le conflit retiré, l'acompte ou
    le matériel manquant reste « à régler » avec sa phrase ; sinon rien, le
    conflit n'a pas une seconde ligne."""
    from .carte_chantier import etape_utile
    restent = []
    for chantier, etat in a_regler:
        fait = faits.get(chantier.pk, {})
        if fait.get('conflit'):
            _cle, niveau, libelle = etape_utile(chantier, {**fait, 'conflit': None})
            if niveau != 'a_regler':
                continue
            etat = {'niveau': niveau, 'libelle': libelle}
        restent.append((chantier, etat))
    return restent
