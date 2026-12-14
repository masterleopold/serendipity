import { classifyFacts, patentConditions } from './patent-facts.mjs'
import cases from './examples/patent-holdout.json'
import results from './docs/patent-holdout-results.json'

export function evaluatePatentRuns(runs=results) {
  if (runs.length!==2 || cases.length!==20) throw Error('Expected two runs of 20 cases')
  const predictions=runs.map(rows=>{
    if (rows.length!==cases.length) throw Error('Incomplete run')
    return cases.map(([criterion,quote],i)=>{
      const row=rows[i]
      const conditions=patentConditions(criterion)
      if (row?.id!==i+1 || row.criterion!==criterion || row.quote!==quote ||
          JSON.stringify(row.conditions)!==JSON.stringify(conditions)) throw Error('Input mismatch at '+(i+1))
      const actual=row.facts?.reason?.trim()?classifyFacts(conditions,quote,row.facts):'unverified'
      if (actual!==row.current) throw Error('Classification changed at '+(i+1))
      return actual
    })
  })
  const scores=predictions.map(run=>{
    const errors=run.flatMap((actual,i)=>actual===cases[i][2]?[]:[{id:i+1,expected:cases[i][2],actual}])
    return {rated:run.filter(r=>r!=='unverified').length,correct:run.length-errors.length,errors}
  })
  const same=predictions[0].filter((v,i)=>v!=='unverified' && v===predictions[1][i]).length
  return {total:cases.length,scores,same}
}

if (import.meta.main) {
  const {runs}=await Bun.file(import.meta.dir+'/docs/patent-40-64.json').json()
  console.log(JSON.stringify({holdout:evaluatePatentRuns(),coverage:fixedDisagreements(...runs)},null,2))
}

export function fixedDisagreements(a,b) {
  if (!a.fixedHash || a.fixedHash !== b.fixedHash || !a.fixed.length) throw Error('Different citation sets')
  const id = r => JSON.stringify([r.row,r.path,r.line,r.quote])
  const second = new Map(b.fixed.map(r => [id(r),r]))
  if (second.size !== b.fixed.length || new Set(a.fixed.map(id)).size !== a.fixed.length) throw Error('Duplicate citation')
  const issues=[]
  for (const r of a.fixed) {
    const next=second.get(id(r))
    if (!next) throw Error('Missing citation')
    second.delete(id(r))
    const missing=[r,next].some(x=>!x.current || ['missing','unverified'].includes(x.current) || !x.reason?.trim())
    if (missing || r.current !== next.current) issues.push({
      criterion:r.row, path:r.path,line:r.line,quote:r.quote,
      issue:missing?'incomplete':'changed', before:r.current,after:next.current,
      reasons:[r.reason,next.reason],
    })
  }
  if(second.size) throw Error('Unexpected citation')
  return {total:a.fixed.length,stable:a.fixed.length-issues.length,issues}
}
