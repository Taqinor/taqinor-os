// L5S-155 — pendant l'appel : composer, et les issues de l'étape, toujours sous les yeux. Aucune n'est dorée.
/** `actions` : { code, libelle, suite, href }, dans l'ordre ; `onAction` reçoit le code touché ; « composer », « autre » et « fermer » ne sont pas des issues. */
const HORS = ['composer', 'autre', 'fermer']

function Action({ action, className, onAction }) {
  const agir = () => onAction(action.code)
  const contenu = <><b>{action.libelle}</b>{action.suite && <span>{action.suite}</span>}</>
  return action.href
    ? <a className={className} href={action.href} onClick={agir}>{contenu}</a>
    : <button type="button" className={className} onClick={agir}>{contenu}</button>
}

export default function GrilleIssues({ actions, onAction }) {
  const issues = actions.filter((a) => !HORS.includes(a.code))
  const une = (code) => actions.filter((a) => a.code === code).map((a) => <Action key={code} action={a} className={`cs-issue cs-issue--${code}`} onAction={onAction} />)
  return (
    <div className="cs-issues" role="group" aria-label="Comment s’est passé l’appel ?" data-testid="issues-appel">
      {une('composer')}
      <p className="cs-issues__titre">Comment s’est passé l’appel ?</p>
      <div className="cs-issues__grille">
        {issues.map((a) => <Action key={a.code} action={a} className="cs-issue" onAction={onAction} />)}
      </div>
      <div className="cs-issues__bas">{une('autre')}{une('fermer')}</div>
    </div>
  )
}
