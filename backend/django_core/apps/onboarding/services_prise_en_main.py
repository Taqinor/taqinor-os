"""PEM6 — ce que le Directeur et le référent font d'une prise en main.

Accorder, masquer et proposer aux nouveaux comptes : le Directeur (droit
``users_gerer``). « Sait déjà », relance et validation : le Directeur ou le
référent NOMMÉ sur cet accord. Le mot : ``peut_ecrire``, une seule règle.
Jamais l'employé lui-même (contrat K21).

La société vient toujours de l'acteur, jamais du corps de la requête.
"""
from collections import Counter

from django.contrib.auth import get_user_model
from django.db import transaction
from django.dispatch import receiver
from django.utils import timezone
from rest_framework.exceptions import (
    NotFound, PermissionDenied, ValidationError,
)

from apps.audit.models import AuditLog
from apps.notifications.services import notify
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from authentication.role_tiers import rang
from core import audit_registry
from core.feature_flags import modules_desactives

from . import preuves_prise_en_main as preuves
from . import registre_gestes as registre
from .models import (
    PriseEnMainAccord, PriseEnMainAvancement, PriseEnMainReglages,
)

MOI_MEME = 'moi_meme'
JOURS_AVANT_AIDE = 3
PALIERS_REQUIS = {
    'aujourd_hui': "aujourd'hui", 'cette_semaine': 'cette semaine'}


# ── Qui peut agir sur qui ──────────────────────────────────────────────────
def _comptes(company):
    return get_user_model().objects.filter(
        company=company, is_active=True, portee='interne',
    ).select_related('role', 'company')


def exiger_interrupteur(acteur):
    if not preuves.interrupteur_allume(acteur.company):
        raise NotFound()


def ouvrir_dossier(acteur, pk, directeur, *, accorde=True):
    """``(compte, accord)`` si l'acteur peut agir dessus ; sinon 404 ou 403."""
    exiger_interrupteur(acteur)
    cible = _comptes(acteur.company).filter(pk=pk).first()
    if cible is None:
        raise NotFound()
    accord = PriseEnMainAccord.objects.select_related(
        'referent__role', 'mot_par', 'pret_par').filter(
        user=cible, company=acteur.company).first()
    ouvert = accord is not None and accord.accorde
    referent = ouvert and accord.referent_id == acteur.pk
    if cible.pk == acteur.pk or not (directeur or referent):
        raise PermissionDenied(
            'Seuls le Directeur et le référent nommé peuvent le faire.')
    if accorde and not ouvert:
        raise NotFound()
    return cible, accord


def peut_ecrire(acteur, accord):
    """Qui laisse (ou retire) un mot : le référent nommé, ou l'administrateur.

    ``users_gerer`` ne suffit pas : les rôles « responsable » le portent
    (ASEC10) sans accompagner tout le monde. Sert le refus ET l'écran.
    """
    return acteur.pk != accord.user_id and (
        accord.referent_id == acteur.pk or acteur.is_admin_role)


def _metier(user):
    """« Commercial » pour « Commercial terrain » ; ``None`` hors registre."""
    nom = getattr(user.role, 'nom', None) or ''
    return next((g.role for g in registre.collecter_gestes().values()
                 if f'{nom} '.startswith(f'{g.role} ')), None)


def _peut_accompagner(choisi, cible):
    """Même rôle, ou rôle qui encadre l'employé."""
    if cible.role_id and choisi.role_id == cible.role_id:
        return True
    metier, ecart = _metier(choisi), rang(choisi) - rang(cible)
    return ecart > 0 if metier is None else (
        metier == _metier(cible) and ecart >= 0)


def referents_permis(cible):
    """La règle du référent, une seule : elle sert la liste et fait le refus.

    ``cible`` est le compte, ou un compte pas encore enregistré (son rôle).
    """
    comptes = _comptes(cible.company).exclude(pk=cible.pk)
    return sorted(
        (c for c in comptes if _peut_accompagner(c, cible)),
        key=lambda c: (c.role_id != cible.role_id,
                       preuves.nom_de(c).lower()))


def liste_referents(company, *, employe=None, role=None):
    """Les référents à proposer, pour un compte ou pour un rôle à créer."""
    if employe is not None:
        cible = _comptes(company).filter(pk=employe).first()
    else:
        choisi = Role.objects.filter(company=company, pk=role).first()
        cible = choisi and get_user_model()(company=company, role=choisi)
    if cible is None:
        raise NotFound()
    lignes = [(c, preuves.compte(c)) for c in referents_permis(cible)]
    paires = Counter((ligne['nom'], ligne['role']) for _, ligne in lignes)
    return {'referents': [{
        'id': ligne['id'], 'role': ligne['role'],
        # Deux homonymes du même rôle : l'identifiant les sépare.
        'nom': (ligne['nom'] if paires[ligne['nom'], ligne['role']] == 1
                else f"{ligne['nom']} · {compte.username}"),
    } for compte, ligne in lignes]}


def _referent(cible, pk):
    """Le compte ``pk`` s'il est dans la liste servie, sinon le refus."""
    if pk is None:
        return None
    choisi = next((c for c in referents_permis(cible) if c.pk == pk), None)
    if choisi is None:
        raise ValidationError({'referent': [
            "Choisissez un collègue actif du même rôle, ou d'un rôle qui "
            "l'encadre."]})
    return choisi


def _geste_montre(cible, cle, champ='cle', accord=None, caches=False):
    accord = accord or getattr(cible, 'prise_en_main', None)
    for geste in preuves.gestes_montres(
            cible, preuves.masques_de(cible.company),
            getattr(accord, 'profil', ''), caches):
        if geste.cle == cle:
            return geste
    raise ValidationError({champ: ["Ce geste n'est pas dans son parcours."]})


# ── Accorder, « sait déjà », mot, relance ──────────────────────────────────
@transaction.atomic
def accorder(acteur, cible, champs):
    """Pose ou retire l'accord ; un champ absent garde sa valeur."""
    PriseEnMainAccord.objects.get_or_create(
        user=cible, defaults={'company': acteur.company})
    accord = PriseEnMainAccord.objects.select_for_update().get(user=cible)
    if accord.company_id != acteur.company_id:
        accord.company, accord.accorde = acteur.company, False
        accord.referent = None
    if champs['accorde'] and not accord.accorde:
        # Seuls les faits d'après l'accord compteront.
        accord.accorde_par, accord.accorde_le = acteur, timezone.now()
    accord.accorde = champs['accorde']
    if 'profil' in champs:
        accord.profil = champs['profil']
    if 'referent' in champs and champs['referent'] != accord.referent_id:
        accord.referent = _referent(cible, champs['referent'])
        # La réponse d'un autre référent n'engage pas le nouveau.
        accord.reponse_referent, accord.reponse_referent_le = '', None
    if 'mot' in champs:
        _poser_mot(accord, acteur, champs['mot'])
    accord.save()
    for cle in champs.get('sait_deja', ()):
        # Z19 — la création de compte ignore ``offert`` : un geste pas encore
        # offert garde la parole donnée, sans effet tant qu'il reste caché.
        geste = _geste_montre(cible, cle, 'sait_deja', accord, caches=True)
        marquer_sait_deja(acteur, accord, geste, ", à l'accord")
    return accord


def marquer_sait_deja(acteur, accord, geste, precision=''):
    """Tracé avec son auteur ; ne remplace jamais une vraie preuve."""
    ligne, _ = PriseEnMainAvancement.objects.get_or_create(
        user_id=accord.user_id, cle=geste.cle,
        defaults={'company_id': accord.company_id})
    prenom = acteur.first_name.strip() or preuves.nom_de(acteur)
    PriseEnMainAvancement.objects.filter(pk=ligne.pk).exclude(
        etat__in=preuves.REGLES).update(
        etat='sait_deja', version=geste.version, sait_deja_par=acteur,
        preuve=f'Coché par {prenom}{precision}')
    prevenir_le_referent(accord)


@receiver(preuves.geste_coche)
@transaction.atomic
def prevenir_le_referent(accord, **signal):
    """B5-05 — une fois par référent, à l'instant où « Prêt » devient
    possible : la cloche le lui dit, le journal retient que c'est fait."""
    # Le verrou évite deux cloches pour deux lectures simultanées.
    PriseEnMainAccord.objects.select_for_update().get(pk=accord.pk)
    referent = accord.referent
    if accord.pret_le or referent is None or not referent.is_active or any(
            champ.get('field') == preuves.CHAMP_A_VALIDER
            and champ.get('new') == str(referent.pk)
            for _, champ in preuves.journal_de(accord, 'notify')):
        return
    cible = accord.user
    requis, restants = _etapes(cible, preuves.masques_de(cible.company))
    if not requis or restants:
        return
    nom = preuves.nom_de(cible)
    notify(referent, EventType.CHAT_MESSAGE, f'À valider : {nom}',
           body=f"{nom} a réglé ses gestes d'aujourd'hui et de la semaine. "
                'Dites si vous avez vu le travail fait.',
           link=f'/prise-en-main/suivi/{cible.pk}', company=cible.company)
    audit_registry.record(
        AuditLog.Action.NOTIFY, instance=accord, user=cible,
        company=cible.company, detail=f'Validation attendue pour {nom}',
        changes=[{'field': preuves.CHAMP_A_VALIDER, 'old': None,
                  'new': str(referent.pk)}])


def changer_sait_deja(acteur, cible, accord, cle, vrai):
    geste = _geste_montre(cible, cle)
    if vrai:
        return marquer_sait_deja(acteur, accord, geste)
    if accord.pret_le:
        raise ValidationError({'detail': 'Sa prise en main est validée.'})
    PriseEnMainAvancement.objects.filter(
        user=cible, cle=cle, etat='sait_deja').update(
        etat='a_faire', sait_deja_par=None, preuve='')


def _poser_mot(accord, acteur, texte):
    if not peut_ecrire(acteur, accord):
        raise PermissionDenied(
            'Seuls le Directeur et le référent nommé peuvent lui écrire.')
    # Après le refus : un mot refusé ne laisse aucune ligne au journal.
    audit_registry.record(
        AuditLog.Action.UPDATE, instance=accord, user=acteur,
        company=accord.company,
        detail='Mot de prise en main' if texte else 'Mot retiré',
        changes=[{'field': preuves.CHAMP_MOT, 'old': accord.mot or None,
                  'new': texte}])
    accord.mot = texte
    accord.mot_par, accord.mot_le = (
        (acteur, timezone.now()) if texte else (None, None))


def envoyer_mot(acteur, accord, texte):
    _poser_mot(accord, acteur, texte)
    accord.save(update_fields=['mot', 'mot_par', 'mot_le', 'updated_at'])


def relancer(acteur, cible, cle):
    """Rappelle UN geste à l'employé, par la cloche et ses canaux choisis."""
    geste = _geste_montre(cible, cle)
    if cible.prise_en_main_gestes.filter(
            cle=cle, etat__in=preuves.REGLES).exists():
        raise ValidationError({'cle': ['Ce geste est déjà réglé.']})
    # Validée : sa carte ne revient que pour une nouveauté (geste sans ligne).
    if cible.prise_en_main.pret_le \
            and cible.prise_en_main_gestes.filter(cle=cle).exists():
        raise ValidationError({'cle': [
            'Sa prise en main est validée : il n’y a rien à relancer.']})
    notify(cible, EventType.CHAT_MESSAGE, f'À faire : {geste.titre}',
           body=f'{preuves.nom_de(acteur)} vous propose de faire ce geste. '
                f'{geste.pourquoi}',
           link=geste.chemin, company=cible.company)
    # La trace que la fiche relit : une ligne du journal, jamais un champ.
    audit_registry.record(
        AuditLog.Action.NOTIFY, instance=cible.prise_en_main, user=acteur,
        company=cible.company,
        detail=f'Relance « {geste.titre} » à {preuves.nom_de(cible)}',
        changes=[{'field': preuves.CHAMP_RELANCE, 'old': None, 'new': cle}])


# ── Valider « Prêt » ───────────────────────────────────────────────────────
def _etapes(cible, masques):
    """``(gestes requis, ceux qui restent)`` des deux premiers paliers."""
    regles = set(cible.prise_en_main_gestes.filter(
        etat__in=preuves.REGLES).values_list('cle', flat=True))
    requis = [g for g in preuves.gestes_montres(cible, masques)
              if g.palier in PALIERS_REQUIS]
    return requis, [g for g in requis if g.cle not in regles]


def _motif_d_attente(requis, restants, attend_une_visite=None):
    """Pourquoi « Prêt » doit attendre ; ``None`` si tout est réglé."""
    if not requis and not attend_une_visite:
        return "Aucun geste n'est prévu pour ce compte."
    morceaux = []
    for palier, quand in PALIERS_REQUIS.items():
        nombre = sum(g.palier == palier for g in restants)
        if nombre:
            quoi = '' if morceaux else (
                'geste à faire ' if nombre == 1 else 'gestes à faire ')
            morceaux.append(f'{nombre} {quoi}{quand}')
    return f"Il reste {' et '.join(morceaux)}." if morceaux else None


@transaction.atomic
def valider(acteur, cible, decision, directeur, mot=''):
    """La réponse du référent, ou « Valider moi-même » du Directeur."""
    accord = PriseEnMainAccord.objects.select_for_update().get(user=cible)
    soi_meme = decision == MOI_MEME
    if not (directeur if soi_meme else accord.referent_id == acteur.pk):
        raise PermissionDenied(
            'Seul le Directeur peut valider à la place du référent.'
            if soi_meme else 'Seul le référent nommé peut répondre.')
    if accord.pret_le:
        raise ValidationError({'detail': 'Sa prise en main est validée.'})
    maintenant = timezone.now()
    if not soi_meme:
        if decision == 'vu_faire':
            preuves.relire_les_faits(accord)
            masques = preuves.masques_de(cible.company)
            motif = _motif_d_attente(
                *_etapes(cible, masques),
                preuves.attente_de(cible, masques, accord.profil))
            if motif:
                raise ValidationError({'detail': motif})
        accord.reponse_referent = decision
        accord.reponse_referent_le = maintenant
    if mot:
        _poser_mot(accord, acteur, mot)
    if decision != 'pas_encore':
        accord.pret_le, accord.pret_par = maintenant, acteur
        accord.valide_soi_meme = soi_meme
        # Les gestes montrés ce jour-là ; un geste qui apparaît après (ajouté,
        # démasqué ou devenu offert) est une nouveauté, pas un retard (K11).
        montres = preuves.gestes_montres(
            cible, preuves.masques_de(cible.company), accord.profil)
        PriseEnMainAvancement.objects.bulk_create([
            PriseEnMainAvancement(
                company_id=accord.company_id, user=cible, cle=g.cle,
                version=g.version) for g in montres],
            ignore_conflicts=True)
    accord.save()


# ── Lire : le suivi et le registre ─────────────────────────────────────────
def _blocage(acteur, accord, restants, dernier):
    """Le geste sur lequel il n'avance plus depuis trois jours, ou rien."""
    if not restants:
        return None
    cle = restants[0].cle
    vu = accord.user.prise_en_main_ouvertures.filter(cle=cle).first()
    depuis = max(filter(None, (
        accord.accorde_le, dernier and dernier['fait_le'],
        vu and vu.premiere_le)))
    jours = (timezone.localdate() - timezone.localdate(depuis)).days
    montrer = restants[0].montrer
    return {'geste': cle, 'jours': jours, 'ouvertures': vu.nombre if vu else 0,
            'intervention_du_jour': montrer and montrer(accord.user, acteur)
            } if jours >= JOURS_AVANT_AIDE else None


def fiche(acteur, cible, accord, masques):
    """Un employé de ``prise_en_main_suivi.json``, lu par l'acteur."""
    rendu = {
        **preuves.NON_ACCORDE, 'situation': 'non_accordee', 'a_aider': False,
        'blocage': None, 'dernier_fait': None, 'validation_possible': False,
        'validation_raison': None, 'relances': [], 'peut_ecrire': False,
        'employe': {
            **preuves.compte(cible),
            'arrive_le': timezone.localdate(cible.date_joined)}}
    if accord is None or not accord.accorde:
        return rendu
    accord.user = cible
    if not accord.pret_le:
        preuves.relire_les_faits(accord)
    rendu.update(preuves.prise_en_main_de(accord, masques))
    rendu['relances'] = preuves.relances_de(accord)
    rendu['peut_ecrire'] = peut_ecrire(acteur, accord)
    faits = [g for p in rendu['paliers'] for g in p['gestes'] if g['fait_le']]
    dernier = max(faits, key=lambda g: g['fait_le'], default=None)
    rendu['dernier_fait'] = dernier and {
        'geste': dernier['cle'], 'fait_le': dernier['fait_le'],
        'preuve': dernier['preuve']}
    if accord.pret_le:
        return {**rendu, 'situation': 'terminee'}
    requis, restants = _etapes(cible, masques)
    motif = _motif_d_attente(requis, restants, rendu['attente'])
    blocage = _blocage(acteur, accord, restants, dernier)
    return {**rendu, 'situation': 'en_cours', 'blocage': blocage,
            'a_aider': blocage is not None,
            'validation_possible': motif is None, 'validation_raison': motif}


def suivi(acteur, directeur):
    """Tous les employés pour le Directeur, les siens pour le référent."""
    exiger_interrupteur(acteur)
    accords = {a.user_id: a for a in PriseEnMainAccord.objects.filter(
        company=acteur.company).select_related(
        'referent__role', 'mot_par', 'pret_par')}
    comptes = _comptes(acteur.company).exclude(pk=acteur.pk).order_by(
        'first_name', 'last_name', 'pk')
    if directeur:
        # Un rôle sans aucun geste n'a rien à recevoir : il n'est pas listé.
        comptes = [c for c in comptes
                   if c.pk in accords or registre.gestes_pour(c)]
    else:
        comptes = comptes.filter(pk__in=[
            a.user_id for a in accords.values()
            if a.accorde and a.referent_id == acteur.pk])
        if not comptes:
            raise PermissionDenied("Vous n'accompagnez personne.")
    masques = preuves.masques_de(acteur.company)
    employes = [
        fiche(acteur, c, accords.get(c.pk), masques) for c in comptes]
    # B5-05 — qui attend sa confirmation passe en tête, sinon l'ordre reste.
    employes.sort(key=lambda e: not _a_valider(e))
    return {
        'en_cours': sum(e['situation'] == 'en_cours' for e in employes),
        'a_aider': sum(e['a_aider'] for e in employes),
        'a_valider': sum(map(_a_valider, employes)), 'employes': employes}


def _a_valider(fiche_):
    """Il a des gestes à montrer, et tous sont réglés."""
    return fiche_['validation_possible'] and any(
        p['gestes'] for p in fiche_['paliers'] if p['cle'] in PALIERS_REQUIS)


def registre_de(company):
    """Tous les gestes, avec leur état dans cette société."""
    reglages = PriseEnMainReglages.objects.filter(company=company).first()
    masques = reglages.gestes_masques if reglages else ()
    eteints = registre.gestes_des_modules(modules_desactives(company))
    gestes = [{
        **{champ: getattr(g, champ) for champ in registre.CHAMPS_AFFICHES},
        'en_service': g.cle not in eteints, 'masque': g.cle in masques,
        # Montré aussi au profil « A déjà du métier » (l'écran le reçoit tel).
        'essentiel': g.palier in preuves.PALIERS_ESSENTIELS,
    } for g in registre.collecter_gestes().values()]
    return {
        'total': len(gestes),
        'en_service': sum(g['en_service'] for g in gestes),
        'proposer_nouveaux_comptes': bool(
            reglages and reglages.proposer_nouveaux_comptes),
        'gestes': gestes}


@transaction.atomic
def regler(company, *, cle=None, masque=None, proposer=None):
    """Masque ou réaffiche un geste ; masquer ne décoche jamais rien."""
    if cle is not None and cle not in registre.collecter_gestes():
        raise ValidationError({'cle': ["Ce geste n'existe pas."]})
    PriseEnMainReglages.objects.get_or_create(company=company)
    reglages = PriseEnMainReglages.objects.select_for_update().get(
        company=company)
    if cle is not None:
        autres = set(reglages.gestes_masques) - {cle}
        reglages.gestes_masques = sorted(autres | ({cle} if masque else set()))
    if proposer is not None:
        reglages.proposer_nouveaux_comptes = proposer
    reglages.save()
