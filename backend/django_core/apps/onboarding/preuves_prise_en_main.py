"""PEM4 — ce qui coche un geste de la prise en main, et l'état qui en sort.

Trois preuves, et aucune autre (contrat K6) :

* un FAIT en base, relu à chaque lecture (``relire_les_faits``) ;
* un ÉVÉNEMENT du bus, noté quand il passe (``noter_evenement``) ;
* l'OUVERTURE d'un écran, pour les seuls gestes dont c'est la preuve
  (``noter_ouverture``).

Une preuve ne vaut que si son auteur est l'employé lui-même, dans sa société,
après l'accord. Rien ici ne coche à la demande de l'employé. « Nouveau » se
calcule et ne s'enregistre jamais : la coche d'origine reste en base.
"""
from django.db.models import F
from django.dispatch import Signal
from django.utils import timezone

from core import audit_registry
from core.events import abonne_best_effort
from core.feature_flags import module_actif, modules_desactives

from . import registre_gestes as registre
from .models import (
    PriseEnMainAccord, PriseEnMainAvancement, PriseEnMainOuverture,
    PriseEnMainReglages,
)

INTERRUPTEUR = 'prise_en_main'
# Chaque mot posé est une ligne du journal : l'accord ne garde que le dernier.
CHAMP_MOT = 'mot_depose'
CHAMP_RELANCE = 'relance'
CHAMP_A_VALIDER = 'a_valider'  # B5-05 — le référent prévenu, au journal
# Une coche est écrite : ``services_prise_en_main`` y répond. L'importer
# d'ici ferait passer ventes par le journal d'audit (lint-imports).
geste_coche = Signal()
REGLES = ('fait', 'sait_deja')
TITRES_PALIERS = {
    'aujourd_hui': "Aujourd'hui", 'cette_semaine': 'Cette semaine',
    'ensuite': 'Ensuite'}
PREUVES_OUVERTURE = {
    'ouvrir_file_du_jour': 'Votre file du jour',
    'ouvrir_ma_journee': 'Votre journée',
    'voir_pdf_devis': 'PDF du devis affiché'}
ATTENTE_DE_VISITE = 'Ces gestes se feront à votre première vraie visite.'
NON_ACCORDE = {
    'accorde': False, 'profil': None, 'referent': None, 'mot': None,
    'mots': [], 'relances': [],
    'plus_tard_le': None, 'attente': None, 'a_venir': [],
    'reponse_referent': None,
    'pret': None,
    'geste_suivant': None, 'paliers': []}


def interrupteur_allume(company):
    """Éteint par défaut, et éteint sans société."""
    return company is not None and module_actif(
        company, INTERRUPTEUR, defaut=False)


def accord_de(user):
    """L'accord en vigueur de l'employé dans SA société, ou ``None``."""
    if user is None or not user.company_id \
            or not interrupteur_allume(user.company):
        return None
    return PriseEnMainAccord.objects.filter(
        user=user, company_id=user.company_id, accorde=True,
        accorde_le__isnull=False).first()


def masques_de(company):
    """Clés à ne pas montrer : masquées, ou d'une fonction éteinte."""
    reglages = PriseEnMainReglages.objects.filter(company=company).first()
    return registre.gestes_des_modules(modules_desactives(company)).union(
        reglages.gestes_masques if reglages else ())


# « A déjà du métier » : l'essentiel de la maison, sans le palier « Ensuite ».
PALIERS_ESSENTIELS = ('aujourd_hui', 'cette_semaine')


def paliers_montres(profil):
    return PALIERS_ESSENTIELS if profil == 'metier' else registre.PALIERS


def gestes_montres(user, masques, profil='', caches=False):
    """Ce qui est proposé ET compté pour cet employé (B3-01 : jamais un geste
    dont le produit ne peut pas lui offrir l'action). ``caches`` rend aussi
    ceux qu'il n'offre pas encore : pour l'accord seul."""
    paliers = paliers_montres(profil)
    return [g for g in registre.gestes_pour(user)
            if g.cle not in masques and g.palier in paliers
            and (caches or g.offert is None or g.offert(user))]


def attente_de(user, masques, profil=''):
    """Z24 A4-13 — la phrase à dire quand rien n'est encore offert à cet
    employé parce qu'aucune visite n'est à son nom ; sinon ``None``."""
    if gestes_montres(user, masques, profil):
        return None
    caches = gestes_montres(user, masques, profil, caches=True)
    if caches and all(g.module == 'Visites' for g in caches):
        return ATTENTE_DE_VISITE
    return None


# ── Cocher ─────────────────────────────────────────────────────────────────
def _nouveaute_vue(lignes, geste):
    lignes.filter(version__lt=geste.version).update(version=geste.version)


def _cocher(accord, geste, le, texte):
    """Coche une seule fois : la première preuve garde sa date et son texte."""
    preuve = {'etat': 'fait', 'fait_le': le, 'version': geste.version,
              'preuve': str(texte or geste.titre)[:255]}
    ligne, neuve = PriseEnMainAvancement.objects.get_or_create(
        user_id=accord.user_id, cle=geste.cle,
        defaults={'company_id': accord.company_id, **preuve})
    if not neuve:
        lignes = PriseEnMainAvancement.objects.filter(pk=ligne.pk)
        if not lignes.exclude(etat__in=REGLES).update(**preuve):
            # Déjà réglé : refaire le geste vaut seulement « nouveauté vue ».
            _nouveaute_vue(lignes, geste)
            return
    geste_coche.send(sender=PriseEnMainAccord, accord=accord)


def _retenir(accord, geste, fait):
    """Retient ``(auteur, le, texte)`` si c'est une preuve de l'employé."""
    if not fait:
        return
    auteur, le, texte = fait
    if auteur is None or auteur.pk != accord.user_id \
            or le is None or le < accord.accorde_le:
        return
    _cocher(accord, geste, le, texte)


@abonne_best_effort
def _relire_un_fait(accord, geste):
    _retenir(accord, geste, geste.lire(accord.user, accord.accorde_le))


def relire_les_faits(accord):
    """Cherche en base la preuve des gestes « fait » pas encore réglés."""
    regles = set(accord.user.prise_en_main_gestes.filter(
        etat__in=REGLES).values_list('cle', flat=True))
    for geste in registre.gestes_pour(accord.user):
        if geste.preuve == 'fait' and geste.cle not in regles:
            _relire_un_fait(accord, geste)


def _societes_du_fait(kwargs):
    """Sociétés portées par les objets de l'événement (hors les comptes)."""
    societe = kwargs.get('company')
    return {getattr(societe, 'pk', None)} | {
        getattr(objet, 'company_id', None) for nom, objet in kwargs.items()
        if nom not in ('user', 'company')} - {None}


@abonne_best_effort
def _noter_un_evenement(geste, kwargs):
    fait = geste.lire(**kwargs)
    accord = accord_de(fait[0]) if fait else None
    if accord is None or not registre.geste_pour(geste, accord.user):
        return
    if _societes_du_fait(kwargs) - {None, accord.company_id}:
        return
    auteur, le, texte = fait
    _retenir(accord, geste, (auteur, le or timezone.now(), texte))


def noter_evenement(nom, kwargs):
    """Un événement du bus est passé : coche les gestes qu'il prouve."""
    for geste in registre.collecter_gestes().values():
        if nom in geste.evenements:
            _noter_un_evenement(geste, kwargs)


def noter_ouverture(accord, geste):
    """Compte l'ouverture ; coche si c'est la preuve ; la nouveauté est vue."""
    maintenant = timezone.now()
    societe = {'company_id': accord.company_id}
    ligne, _ = PriseEnMainOuverture.objects.get_or_create(
        user_id=accord.user_id, cle=geste.cle,
        defaults={**societe, 'premiere_le': maintenant})
    PriseEnMainOuverture.objects.filter(pk=ligne.pk).update(
        nombre=F('nombre') + 1, derniere_le=maintenant)
    if geste.preuve == registre.OUVERTURE:
        _cocher(accord, geste, maintenant, PREUVES_OUVERTURE.get(geste.cle))
        return
    PriseEnMainAvancement.objects.get_or_create(
        user_id=accord.user_id, cle=geste.cle,
        defaults={**societe, 'version': geste.version})
    _nouveaute_vue(PriseEnMainAvancement.objects.filter(
        user_id=accord.user_id, cle=geste.cle), geste)


# ── Lire ───────────────────────────────────────────────────────────────────
def nom_de(user):
    return user.get_full_name().strip() or user.username


def heure(instant):
    return timezone.localtime(instant) if instant else None


def compte(user):
    """Le collègue tel que les écrans l'affichent ; ``None`` sans compte."""
    return user and {
        'id': user.pk, 'nom': nom_de(user),
        'role': getattr(user.role, 'nom', None) or '',
        'telephone': user.phone_number or ''}


def journal_de(accord, action):
    """``(ligne du journal, changement)`` de cet accord, dans l'ordre."""
    for ligne in audit_registry.lignes(accord, action):
        for champ in ligne.changes or ():
            yield ligne, champ


def mots_de(accord):
    """Tous les mots, le dernier en tête ; « retirer » n'ôte que celui-là."""
    def mot(texte, le, auteur):
        return {'texte': texte, 'le': heure(le),
                'auteur': auteur and nom_de(auteur)}

    mots = []
    for ligne, champ in journal_de(accord, 'update'):
        if champ.get('field') != CHAMP_MOT:
            continue
        if champ['new']:
            mots.append(mot(champ['new'], ligne.timestamp, ligne.user))
        elif mots:
            mots.pop()
    # Un mot posé avant que le journal ne le note reste lu sur l'accord.
    if accord.mot and (not mots or mots[-1]['texte'] != accord.mot):
        mots.append(mot(accord.mot, accord.mot_le, accord.mot_par))
    return mots[::-1]


def relances_de(accord):
    """Les rappels partis, lus au journal : le dernier envoi par geste."""
    derniers = {}
    for ligne, champ in journal_de(accord, 'notify'):
        if champ.get('field') == CHAMP_RELANCE:
            derniers[champ['new']] = (
                heure(ligne.timestamp), ligne.user and nom_de(ligne.user))
    return [{'geste': cle, 'le': le, 'auteur': auteur}
            for cle, (le, auteur) in derniers.items()]


def _etat(accord, geste, ligne):
    if ligne is None:
        # Un geste arrivé après « Prêt » est une nouveauté, pas un retard.
        return 'nouveau' if accord.pret_le else 'a_faire'
    if ligne.etat in REGLES and ligne.version < geste.version:
        return 'nouveau'
    return ligne.etat


def _palier(accord, cle, gestes, lignes):
    rendus, faits_le, regle = [], [], bool(gestes)
    for geste in gestes:
        ligne = lignes.get(geste.cle)
        etat = _etat(accord, geste, ligne)
        regle = regle and ligne is not None and ligne.etat in REGLES
        if ligne is not None and ligne.fait_le:
            faits_le.append(ligne.fait_le)
        rendus.append({
            'cle': geste.cle, 'titre': geste.titre,
            'pourquoi': geste.pourquoi,
            'se_coche_quand': geste.se_coche_quand, 'module': geste.module,
            'chemin': geste.chemin, 'ancre': geste.ancre, 'etat': etat,
            'fait_le': heure(ligne.fait_le) if etat == 'fait' else None,
            'preuve': ligne.preuve if etat in REGLES else None})
    etats = [g['etat'] for g in rendus]
    return {
        'cle': cle, 'titre': TITRES_PALIERS[cle],
        'faits': etats.count('fait'),
        'total': len(etats) - etats.count('sait_deja'),
        'termine_le': heure(max(faits_le)) if regle and faits_le else None,
        'gestes': rendus}


def prise_en_main_de(accord, masques):
    """La réponse du contrat ``prise_en_main_moi.json`` pour un accord."""
    user = accord.user
    lignes = {ligne.cle: ligne for ligne in user.prise_en_main_gestes.all()}
    gestes = gestes_montres(user, masques, accord.profil)
    paliers = [
        _palier(accord, cle, [g for g in gestes if g.palier == cle], lignes)
        for cle in paliers_montres(accord.profil)]
    # « Plus tard » replie tout jusqu'à la prochaine connexion, pas au-delà.
    plus_tard = accord.plus_tard_le
    if plus_tard and user.last_login and user.last_login > plus_tard:
        plus_tard = None
    mots = mots_de(accord)
    a_faire = {g['cle'] for p in paliers for g in p['gestes']
               if g['etat'] not in REGLES and g['etat'] != 'fait'}
    attente = attente_de(user, masques, accord.profil)
    a_venir = gestes_montres(
        user, masques, accord.profil, caches=True) if attente else []
    return {
        'accorde': True, 'profil': accord.profil or None,
        'referent': compte(accord.referent),
        'mot': mots[0] if mots else None, 'mots': mots,
        # Chez l'employé : seulement ce qui reste à faire.
        'relances': [r for r in relances_de(accord) if r['geste'] in a_faire],
        'plus_tard_le': heure(plus_tard),
        'attente': attente,
        # Z26 A5-14 — ce qui l'attend, à lire seulement.
        'a_venir': [g.titre for g in a_venir],
        'reponse_referent': {'reponse': accord.reponse_referent,
                             'le': heure(accord.reponse_referent_le)}
        if accord.reponse_referent else None,
        'pret': {'le': heure(accord.pret_le),
                 'par': accord.pret_par and nom_de(accord.pret_par),
                 'valide_soi_meme': accord.valide_soi_meme}
        if accord.pret_le else None,
        'geste_suivant': next(
            (g['cle'] for p in paliers for g in p['gestes']
             if g['etat'] not in REGLES), None),
        'paliers': paliers}
