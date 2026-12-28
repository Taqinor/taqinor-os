"""Qui a écrit chaque texte libre des chantiers (``core.texte_libre``).

Chantier, intervention : la dernière ligne du journal qui nomme le champ.
Réserve, justification d'une ligne de consommation, mémo, légende de photo,
valeur de fiche, désignation d'un numéro de série : la dernière RETOUCHE
tracée (``noter_retouche``, une note au journal de l'intervention ou du
chantier, marquée ``<modèle>:<id>:<champ>``) ; sans retouche, celui que le
modèle porte déjà (créateur, qui a levé, qui a retiré). Sans rien : auteur
inconnu (``None``) — aucune migration n'est créée pour cela."""
from core.texte_libre import declarer_auteur

#: Sans retouche tracée : le champ du modèle qui dit qui a écrit le texte.
_PORTE_PAR = {
    'reserve': {'description': 'created_by_id', 'resolution': 'levee_par_id', 'motif_retrait': 'retiree_par_id'},
    'voicememo': {'transcript': 'created_by_id'},
    'photoannotation': {'caption': 'created_by_id'},
    'componentserial': {'designation': 'created_by_id'},
}

#: Décision du 24/12/2026 : le journal garde les DEUX textes d'une retouche.
_TEXTES_GARDES = {'voicememo'}


def _marque(objet, champ):
    return f'{objet._meta.model_name}:{objet.pk}:{champ}'[:100]


def _journal_de(objet):
    """``(modèle du journal, clé, id)`` du journal où tracer ``objet``."""
    for chemin in ('intervention_id', 'consommation.intervention_id', 'releve.intervention_id'):
        cible = objet
        for nom in chemin.split('.'):
            cible = getattr(cible, nom, None)
        if cible:
            return 'InterventionActivity', 'intervention_id', cible
    chantier = getattr(objet, 'installation_id', None)
    return ('InstallationActivity', 'installation_id', chantier) if chantier else None


def noter_retouche(objet, champ, user, textes=None, corps=None):
    """Trace QUI vient d'écrire ``objet.champ`` : c'est ce qui le désigne
    auteur (il relit son texte en clair). Sans journal où l'écrire : rien.
    ``textes`` = ``(ancien, nouveau)`` : un mémo garde les deux dans sa ligne
    d'historique (montants masqués à la lecture, comme toute ligne marquée).
    ``corps`` : la phrase du journal, à la place de « Texte modifié »."""
    from django.apps import apps
    journal = _journal_de(objet)
    if journal is None or getattr(user, 'pk', None) is None or objet.pk is None:
        return
    modele, cle, cible = journal
    ligne = {'kind': 'note', 'body': corps or f'Texte modifié : {objet._meta.verbose_name} ({champ}).'}
    if textes and objet._meta.model_name in _TEXTES_GARDES:
        ancien, nouveau = (texte or '—' for texte in textes)
        ligne = {'kind': 'modification', 'field_label': str(objet._meta.verbose_name),
                 'old_value': ancien, 'new_value': nouveau}
    apps.get_model('installations', modele).objects.create(
        company_id=objet.company_id, user=user, field=_marque(objet, champ),
        **ligne, **{cle: cible})


def quantite_notee(ligne, avant, user):
    """B3-02 — le journal dit qui a saisi la quantité utilisée. La même
    valeur renvoyée n'est pas une saisie."""
    if ligne.quantite_utilisee != avant:
        noter_retouche(
            ligne, 'quantite_utilisee', user,
            corps=f'Matériel utilisé noté : {ligne.designation}.')


def enregistrer_ligne(ligne, fields, user):
    """Enregistre la ligne de consommation (ACHT32 — `auto_now` ne joue
    qu'avec le champ dans update_fields) et note qui a saisi la quantité."""
    avant = type(ligne).objects.filter(pk=ligne.pk).values_list(
        'quantite_utilisee', flat=True).first()
    ligne.save(update_fields=fields + ['date_modification'])
    quantite_notee(ligne, avant, user)


def auteur_note(objet, champ):
    """L'id de qui a écrit ``objet.champ``, ``None`` s'il est inconnu."""
    return _par_retouche(objet, champ)


def texte_retire(objet, champ):
    """``(suite, marque)`` de la ligne d'historique d'un texte mis à la
    corbeille. ``suite`` le cite ; ``marque`` la dit recopiée, donc sans montant
    pour quiconque n'a pas le droit de les lire. Ce n'est pas la marque d'une
    retouche : qui retire le texte n'en devient pas l'auteur s'il est restauré."""
    texte = (getattr(objet, champ, None) or '').strip()
    return (f' — texte : « {texte} »' if texte else ' — sans texte'), _marque(objet, f'{champ}:corbeille')


def citer_la_retouche(objet, champ, user):
    """Le ``cite`` (``activity.log_note``) de la note de CHANTIER qui raconte
    la réécriture de ``objet.champ`` : elle désigne elle-même l'auteur, sans
    seconde ligne au journal. Texte d'une intervention : la retouche se trace
    dans le journal de l'intervention, où elle est relue."""
    journal = _journal_de(objet)
    if journal is not None and journal[0] == 'InstallationActivity':
        return _marque(objet, champ)
    noter_retouche(objet, champ, user)
    return objet._meta.model_name


def _par_retouche(objet, champ):
    from django.apps import apps
    if objet.pk is None:
        return None
    journal = _journal_de(objet)
    if journal is not None:
        modele, cle, cible = journal
        ligne = (apps.get_model('installations', modele).objects
                 .filter(**{cle: cible}, field=_marque(objet, champ))
                 .order_by('-id').values_list('user_id', flat=True)[:1])
        if ligne:
            return ligne[0]
    porte = _PORTE_PAR.get(objet._meta.model_name, {}).get(champ)
    return getattr(objet, porte, None) if porte else None


def _par_le_journal(modele_journal, lien):
    def auteur(objet, champ):
        from django.apps import apps
        if objet.pk is None:
            return None
        journal = apps.get_model('installations', modele_journal)
        ligne = (journal.objects.filter(**{lien: objet.pk}, field=champ)
                 .order_by('-id').values_list('user_id', flat=True)[:1])
        return ligne[0] if ligne else None
    return auteur


def _de_la_ligne(activite, champ):
    """Une ligne du fil appartient à qui l'a écrite — sauf celle qui recopie
    un autre texte (``field`` posé par ``log_note(cite=…)``) : à personne."""
    return None if activite.field else activite.user_id


def declarer():
    declarer_auteur('installations.installation',
                    _par_le_journal('InstallationActivity', 'installation_id'))
    declarer_auteur('installations.intervention',
                    _par_le_journal('InterventionActivity', 'intervention_id'))
    for modele in ('reserve', 'consommationligne', 'voicememo', 'photoannotation',
                   'ficheinterventionvaleur', 'componentserial'):
        declarer_auteur(f'installations.{modele}', _par_retouche)
    declarer_auteur('installations.installationactivity', _de_la_ligne)
    declarer_auteur('installations.interventionactivity', _de_la_ligne)
