import { register, checkedTrials } from './reconsider-study.mjs'
import { impactTask, payload } from './subq.mjs'
import { lexicalSearch, reconsiderInput, impactResults } from './vault.mjs'
import { fingerprint } from './dispatch-study.mjs'

const facts = [
  '2024-01-16. Under the standing citywide dispatch policy, accredited partners receive free courier delivery. All other organisations pay per parcel.',
  '2023-08-02. The municipal archive lends original maps for 30 days to accredited partners and for 7 days to all other organisations. This standing rule applies citywide.',
  '2026-05-04. The city council moved Larch House from applicant to accredited partner, effective immediately across all city services.',
]
export const probe = 'Larch House city services status'
export function records(size) {
  const notes = register(size)
  for (const [i, k] of [2,6,10].entries()) {
    const index = Math.floor(size*k/12)
    const lines = notes[index].text.split('\n')
    lines[0] = facts[i].slice(0,10)+' / City record '+(index+3000)
    lines[2] = facts[i]
    notes[index].text = lines.join('\n')
  }
  return notes
}
export function inputs() {
  const notes = records(1056)
  const paths = new Set(lexicalSearch(notes,probe,'bm25',8).map(row=>row.path))
  return [records(48), notes, notes.filter(n=>paths.has(n.path))]
}
export const request = notes => payload(impactTask, reconsiderInput(notes), 'reconsider')
export const plan = () => ({
  task:'Find one event changing two earlier outcomes. Pilot 48 then 1056 then BM25 top eight. Same task. Require both original lines and shared event in the first two runs. Stop on a miss. Check each large-run claim with both lines and without the event. Stop at the first unsupported baseline.',
  query:probe,
  digests:inputs().map(notes=>fingerprint(request(notes))),
})
export function grade(notes,run) {
  if (run.digest!==fingerprint(request(notes))) throw Error('Changed request')
  const answer=impactResults(notes,run.answer)
  const ids=answer.changes.map(({refs})=>refs.map(r=>facts.indexOf(r.quote)).join(',')).sort()
  return {answer,pass:!answer.omitted && ids.join('/')==='0,2/1,2'}
}

export async function replayImpact() {
  const data = await Bun.file(import.meta.dir+'/docs/impact.json').json()
  if (fingerprint(data)!=='467d9214fe140957cdf3d80cfa82eceb83f6f7343fdd49a033c6564f227de75c' ||
      fingerprint(data.plan)!==fingerprint(plan())) throw Error('Changed impact recording.')
  const sets = inputs()
  const graded = sets.map((notes,i)=>grade(notes,data.runs[i]))
  if (!graded.every(row=>row.pass)) throw Error('Changed impact references.')
  const {answer} = graded[1]
  const checks = answer.changes.map((change,i)=>checkedTrials(change,data.trials[i]))
  if (!checks.every(pair=>pair.map(r=>r.status).join('/')==='supported/unresolved'))
    throw Error('Changed impact verdicts.')
  return {answer,checks,notes:sets[1],query:probe,usage:data.runs.slice(1).map(run=>run.usage.input)}
}

if (import.meta.main) {
  const {answer,checks,usage} = await replayImpact()
  console.log(JSON.stringify({usage,refs:answer.changes.map(c=>c.refs.map(r=>[r.path,r.num])),
    verdicts:checks.map(pair=>pair.map(r=>r.status))}))
}
