"""Tour 2 du Planning (G1) — une pose ne se place ni ne se déplace sur une
équipe déclarée ABSENTE ce jour-là.

La CIBLE de l'écriture est jugée (tour 3) : l'équipe d'ARRIVÉE et chaque
personne affectée (son absence propre, ou celle d'une équipe dont elle est
membre) ; jamais l'équipe que la pose quitte.

UNE garde pour tous les chemins qui datent ou déplacent une pose : création et
modification d'une intervention (``InterventionSerializer``), et le service
unique de report ``services.replanifier`` (confirmation de rendez-vous,
replanification en masse, « planifie la pose » de l'assistant). Même lecture
que le Planning (``planning_semaine.lire_indisponibilites`` : jour où TOUTE
l'équipe est absente, celui que l'écran hachure).

Refus : 409 rangé sous ``date_prevue``, en mots clairs (équipe, date, motif).
Un Directeur passe outre par le mécanisme commun (``core/passe_outre.py``) ;
son passe-outre est inscrit au journal APRÈS l'écriture réussie
(``tracer``)."""
EFFET = ("La pose sera placée ce jour-là malgré cette absence ; ce sera "
         "inscrit à l'historique.")
CONSEIL = 'Choisissez une autre date ou une autre '


def _raison_dite(raison, request=None, user=None):
    """La phrase du refus pour CE compte. Le Directeur lit juste après l'effet
    de son passe-outre (« La pose sera placée ce jour-là… ») : le conseil de
    choisir une autre date dirait le contraire, il ne lui est pas servi."""
    from core import passe_outre
    if raison and passe_outre.est_directeur(passe_outre._utilisateur(request, user)):
        return raison.split(f' {CONSEIL}', 1)[0]
    return raison


def absence_de_l_equipe(company, equipe, jour):
    """L'absence de TOUTE ``equipe`` le ``jour`` (``{'phrase', 'libelle',
    'jusquau', ...}``, forme du Planning), ou None."""
    if company is None or equipe is None or jour is None:
        return None
    from .planning_semaine import lire_indisponibilites
    _lignes, pleins = lire_indisponibilites(company, [equipe], jour, jour)
    return pleins.get(equipe.id, {}).get(jour)


def absence_d_une_personne(company, personnes, jour):
    """La première absence qui touche une des ``personnes`` le ``jour`` : la
    sienne, ou celle d'une équipe de la société dont elle est membre. Rend
    ``(personne, ligne)`` ou None. UNE requête."""
    from django.db.models import Q

    from .indisponibilites import indisponibilites_actives
    par_id = {p.pk: p for p in personnes if p is not None}
    if company is None or jour is None or not par_id:
        return None
    lignes = (indisponibilites_actives()
              .filter(Q(technicien_id__in=par_id)
                      | Q(equipe__company=company, equipe__membres__in=par_id),
                      company=company, date_debut__lte=jour, date_fin__gte=jour)
              .select_related('equipe').order_by('date_debut', 'id').distinct())
    for ligne in lignes:
        if ligne.technicien_id in par_id:
            return par_id[ligne.technicien_id], ligne
        membres = set(ligne.equipe.membres.values_list('pk', flat=True)) & set(par_id)
        if membres:
            return par_id[min(membres)], ligne
    return None


def _phrase_personne(personne, ligne):
    from .nom_client import nom_personne
    from .planning_semaine import phrase_indisponibilite
    motif = (ligne.motif or '').strip()
    if ligne.equipe_id:
        return (f"{nom_personne(personne)} est membre de "
                f"{phrase_indisponibilite(ligne.equipe.nom, ligne.type_indispo, motif)}")
    return phrase_indisponibilite(nom_personne(personne), ligne.type_indispo, motif)


def raison_pose_equipe_absente(company, type_intervention, equipe, jour,
                               personnes=()):
    """La phrase du refus, ou None quand rien ne s'y oppose (pas une pose, pas
    de date, ni équipe ni personne absente). La CIBLE est jugée : l'équipe
    d'ARRIVÉE (``equipe``) et chaque personne affectée (``personnes`` : son
    absence propre, ou celle d'une équipe dont elle est membre)."""
    from .carte_chantier import phrase_finie
    from .models import Intervention
    if type_intervention != Intervention.Type.POSE:
        return None
    absence = absence_de_l_equipe(company, equipe, jour)
    if absence is not None:
        jusquau = absence.get('jusquau')
        duree = (f" (jusqu'au {jusquau:%d/%m/%Y} inclus)"
                 if jusquau and jusquau != jour else '')
        refus = phrase_finie(f"Pose refusée le {jour:%d/%m/%Y} : {absence['phrase']}{duree}")
        return f"{refus} {CONSEIL}équipe."
    trouve = absence_d_une_personne(company, personnes, jour)
    if trouve is None:
        return None
    personne, ligne = trouve
    duree = (f" (jusqu'au {ligne.date_fin:%d/%m/%Y} inclus)"
             if ligne.date_fin != jour else '')
    refus = phrase_finie(f"Pose refusée le {jour:%d/%m/%Y} : "
                         f"{_phrase_personne(personne, ligne)}{duree}")
    return f"{refus} {CONSEIL}personne."


def garder_pose(company, type_intervention, equipe, jour, request=None,
                personnes=()):
    """Lève le 409 (marqué passable outre pour un Directeur) quand la pose
    tomberait sur une absence de sa CIBLE. Rend le GESTE à inscrire au
    journal quand un Directeur passe outre, sinon None."""
    from core import passe_outre
    raison = raison_pose_equipe_absente(
        company, type_intervention, equipe, jour, personnes)
    if raison is None:
        return None
    if not passe_outre.accorde(request):
        raise passe_outre.refus(
            {'date_prevue': [_raison_dite(raison, request)]}, request, effet=EFFET)
    return _geste(raison, jour)


def _geste(raison, jour):
    cause = raison.split(' : ', 1)[1].split('. Choisissez', 1)[0]
    return f"Pose placée le {jour:%d/%m/%Y} malgré une absence déclarée ({cause})"


def garder_acompte_et_absence(installation, company, type_intervention, equipe,
                              jour, request=None, personnes=(), user=None,
                              acompte=True):
    """Critique tour 5 — les voies SANS motif du bureau (report, agenda,
    ticket SAV) : les deux gardes sont jugées ENSEMBLE. Le refus les dit
    toutes les deux (et leurs deux effets au Directeur) ; un passe-outre les
    lève toutes les deux et chacune est nommée au journal. Rend le geste
    d'absence à inscrire sur l'intervention, ou None."""
    from core import passe_outre

    from . import garde_acompte
    phrase = garde_acompte.raison(
        installation, type_intervention, jour) if acompte else None
    absence = raison_pose_equipe_absente(
        company, type_intervention, equipe, jour, personnes)
    if not (phrase or absence):
        return None
    if not passe_outre.accorde(request, user):
        raise garde_acompte.refus(
            [r for r in (phrase, _raison_dite(absence, request, user)) if r], request, user,
            sortie=bool(phrase), effet=' '.join(
                e for e, r in ((garde_acompte.EFFET, phrase), (EFFET, absence)) if r))
    if phrase:
        garde_acompte.tracer(installation, request, user)
    return _geste(absence, jour) if absence else None


def personnes_de(intervention, technicien=None):
    """Les personnes AFFECTÉES à une intervention : son technicien et chaque
    membre choisi à la main (critique tour 3 : aussi quand une équipe est
    nommée — l'équipe nommée est jugée en plus, par l'appelant)."""
    personnes = [technicien or getattr(intervention, 'technicien', None)]
    if getattr(intervention, 'pk', None):
        personnes.extend(intervention.equipe.all())
    return [p for p in personnes if p is not None]


def equipe_du_technicien(company, technicien):
    """G3 — l'équipe ACTIVE de la société dont ``technicien`` est membre ou
    chef, quand il n'en a qu'UNE ; sinon None (aucune équipe devinée)."""
    if technicien is None or company is None:
        return None
    from django.db.models import Q

    from .models import Equipe
    equipes = list(Equipe.objects.filter(
        Q(membres=technicien) | Q(chef=technicien),
        company=company, actif=True).distinct()[:2])
    return equipes[0] if len(equipes) == 1 else None


def garder_report(intervention, jour, request=None):
    """La garde pour une intervention existante déplacée ou réaffectée : son
    état d'ARRIVÉE (équipe et personnes telles qu'elles vont être écrites).
    Une pose qui reçoit là sa PREMIÈRE date passe aussi la garde d'acompte."""
    return garder_acompte_et_absence(
        getattr(intervention, 'installation', None),
        getattr(intervention, 'company', None), intervention.type_intervention,
        getattr(intervention, 'equipe_ref', None), jour, request,
        personnes_de(intervention),
        acompte=getattr(intervention, 'date_prevue', None) is None)


def poses_touchees(company, equipe, du, au):
    """G5 — les poses à venir que l'absence de ``equipe`` sur ``[du, au]``
    touche : celles de l'équipe, et celles confiées à un de ses membres. Pour
    AVERTIR à la saisie de l'absence (jamais un refus). Forme servie :
    ``[{intervention_id, installation_id, reference, client, date}]``."""
    from django.db.models import Q

    from .models import Intervention
    from .nom_client import nom_affiche_client
    membres = list(equipe.membres.values_list('pk', flat=True))
    poses = (Intervention.objects
             .filter(Q(equipe_ref=equipe) | Q(technicien_id__in=membres)
                     | Q(equipe_ref__isnull=True, equipe__in=membres),
                     company=company, type_intervention=Intervention.Type.POSE,
                     annulee=False, date_prevue__gte=du, date_prevue__lte=au)
             .exclude(statut__in=(Intervention.Statut.TERMINEE,
                                  Intervention.Statut.VALIDEE))
             .select_related('installation', 'installation__client')
             .order_by('date_prevue', 'pk').distinct())
    return [{'intervention_id': p.pk, 'installation_id': p.installation_id,
             'reference': getattr(p.installation, 'reference', None),
             'client': (nom_affiche_client(p.installation.client.prenom,
                                           p.installation.client.nom)
                        if p.installation_id and p.installation.client_id else None),
             'date': p.date_prevue.isoformat()} for p in poses]


def avertissement_poses_touchees(poses):
    """La phrase de l'avertissement (None sans pose touchée)."""
    if not poses:
        return None
    combien = ('1 pose tombe' if len(poses) == 1
               else f'{len(poses)} poses tombent')
    return (f"{combien} sur cette absence : replanifiez ou changez d'équipe "
            "pour chacune. L'absence est enregistrée.")


def affecter_installateur(intervention, installateur, request=None):
    """Critique tour 3 — l'installateur du chantier donné par défaut à une
    intervention créée sans personne : affecté D'ABORD, jugé ENSUITE (une pose
    ne lui revient pas le jour où il est absent : 409, la création — atomique —
    est annulée ; passe-outre du Directeur inscrit)."""
    if installateur is None:
        return
    intervention.equipe.add(installateur)
    tracer(intervention, garder_pose(
        intervention.company, intervention.type_intervention, None,
        intervention.date_prevue, request, [installateur]), request)


def creer_depuis_ticket(user, **champs):
    """Critique tour 3 — l'intervention née d'un ticket SAV passe les gardes
    de la création à l'écran : une POSE n'est pas créée par le rôle Technicien
    (403), ni sur une personne absente, ni datée avant l'acompte quand la
    société l'exige (409 l'un et l'autre, passables outre par le Directeur)."""
    from .droits_intervention import refuser_pose_au_technicien
    from .models import Intervention
    genre, jour = champs.get('type_intervention'), champs.get('date_prevue')
    refuser_pose_au_technicien(user, genre)
    franchi = garder_acompte_et_absence(
        Intervention(installation_id=champs['installation_id']).installation,
        champs.get('company'), genre, None, jour,
        personnes=[champs.get('technicien')], user=user)
    intervention = Intervention.objects.create(created_by=user, **champs)
    tracer(intervention, franchi)
    return intervention


def creer_depuis_recurrence(**champs):
    """Critique tour 3 — l'occurrence d'une récurrence est créée par une tâche
    planifiée (personne à qui refuser) : quand le technicien par défaut est
    absent ce jour-là, la pose est créée SANS lui et le dit dans son
    historique, pour que le bureau la réaffecte. Rend l'intervention."""
    from . import garde_acompte, intervention_activity
    from .models import Intervention
    if garde_acompte.raison(champs.get('installation'), champs.get(
            'type_intervention'), champs.get('date_prevue')):
        # Acompte non encaissé : la pose naît SANS date (rien n'est perdu).
        intervention = Intervention.objects.create(**dict(champs, date_prevue=None))
        intervention_activity.log_note(
            intervention, None, "Créée par la récurrence sans date : l'acompte "
            "de ce chantier n'est pas encaissé. À dater par le bureau.")
        return intervention
    raison = raison_pose_equipe_absente(
        champs.get('company'), champs.get('type_intervention'), None,
        champs.get('date_prevue'), [champs.get('technicien')])
    if raison is None:
        return Intervention.objects.create(**champs)
    cause = raison.split(' : ', 1)[1].split('. Choisissez', 1)[0]
    intervention = Intervention.objects.create(**dict(champs, technicien=None))
    intervention_activity.log_note(
        intervention, None,
        f"Créée par la récurrence sans technicien : {cause}. À affecter.")
    return intervention


def tracer(intervention, geste, request=None):
    """Inscrit le passe-outre (journal d'activité + historique de
    l'intervention) ; ne fait rien sans ``geste``."""
    if not geste:
        return
    from core import passe_outre

    from . import garde_acompte, intervention_activity
    passe_outre.tracer(intervention, geste, request=request,
                       motif=garde_acompte.motif_passe_outre(request) or None)
    acteur = getattr(request, 'user', None) or passe_outre._utilisateur(request)
    intervention_activity.log_note(
        intervention, acteur, f'{passe_outre.PREFIXE_JOURNAL} : {geste}.')


class PoseEquipePresenteMixin:
    """Branche la garde sur ``InterventionSerializer`` (création et PATCH).

    Tour 3 du Planning — c'est la CIBLE de l'écriture qui est jugée. Création,
    ou date / type modifiés : tout l'état d'arrivée (équipe nommée, technicien,
    membres choisis à la main). Seule l'affectation change : seulement ce qui
    ARRIVE (la nouvelle équipe, le nouveau technicien, les nouveaux membres) —
    quitter une équipe absente n'est jamais refusé pour cette absence (G2).
    Le passe-outre d'un Directeur est inscrit après l'enregistrement."""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        avant = self.instance

        def apres(champ):
            return attrs.get(champ, getattr(avant, champ, None))

        def change(champ):
            return avant is None or (
                champ in attrs and attrs[champ] != getattr(avant, champ, None))
        tout = avant is None or change('date_prevue') or change('type_intervention')
        equipe = apres('equipe_ref') if tout or change('equipe_ref') else None
        personnes = []
        if tout or change('technicien'):
            personnes.append(apres('technicien'))
        if 'equipe' in attrs:
            deja = set() if tout or avant is None else set(
                avant.equipe.values_list('pk', flat=True))
            personnes.extend(m for m in attrs['equipe'] if m.pk not in deja)
        elif tout and avant is not None:  # membres à la main, équipe nommée ou non
            personnes.extend(avant.equipe.all())
        if equipe is None and not any(personnes):
            return attrs
        request = self.context.get('request')
        company = (getattr(avant, 'company', None)
                   or getattr(getattr(request, 'user', None), 'company', None))
        self._geste_absence = garder_pose(
            company, apres('type_intervention'), equipe, apres('date_prevue'),
            request, [p for p in personnes if p is not None])
        return attrs

    def save(self, **kwargs):
        intervention = super().save(**kwargs)
        tracer(intervention, getattr(self, '_geste_absence', None),
               self.context.get('request'))
        self._geste_absence = None
        return intervention
