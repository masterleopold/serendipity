import {reconsiderTask, jointTask, payload} from './subq.mjs'
import {reconsiderInput, reconsiderResults, reconsiderChecks, jointVerdict, lexicalSearch} from './vault.mjs'
import {fingerprint} from './dispatch-study.mjs'

const sites = ['Glen','Stone','Juniper','Olive','Aster','Hill','Moss','Fern','Ash','Orchard','West','Elm']
const desks = ['Quay','Meadow','House','Point','Gate','Hall','Park','Market']
const operations = [
  'the weekday pickup desk', 'the late check-in counter', 'the summer shuttle',
  'the supper service', 'the evening ticket window', 'the visitor lockers',
  'the weekend book club', 'the west entrance', 'the meeting room',
  'the upstairs reading room', 'the volunteer desk', 'the bicycle racks',
]
const policies = [
  'requires a paper receipt', 'closes at noon', 'takes card payments only',
  'requires a reservation', 'admits members only', 'accepts same-day requests',
  'opens at nine', 'accepts cash', 'opens on holidays', 'closes on Mondays',
]
const exception = 'On 2026-03-12 the board authorized independent booksellers at Olive Gate to collect reserved stock on Saturdays without paying the usual handling charge.'
const prior = 'On 2024-11-14 Olive Gate adopted a handling fee for every Saturday pickup of reserved stock, including collections by independent booksellers.'
const boundary = 'The board confirmed on 2026-03-12 that school libraries still pay the Saturday handling fee at Olive Gate.'

export function register(size) {
  const notes = []
  for (let i = 0; i < size; i++) {
    const site = sites[i % sites.length] + ' ' + desks[Math.floor(i / sites.length) % desks.length]
    const role = operations[Math.floor(i / 96) % operations.length]
    const day = '2025-' + String(1+i%12).padStart(2,'0') + '-' + String(1+i%27).padStart(2,'0')
    const text = [
      day+' / '+site+' / Committee record '+(3000+i),
      'The manager confirmed that '+role+' at '+site+' '+policies[(i*7+Math.floor(i/96))%policies.length]+'.',
      'A proposal to waive the handling charge on Saturday collections at '+site+' for visiting exhibitors was deferred pending a cost review.',
      'The finance team reconciled '+(40+i%89)+' receipts for the previous month. The new forms will carry reference '+(55000+i*17)+'.',
      'The survey included '+(19+i%42)+' responses from the district and '+(5+i%14)+' from elsewhere. Volunteers requested a clearer street map.',
    ]
    notes.push({path:'record-'+(i+1)+'.txt',line:1,text:text.join('\n')})
  }
  for (const [k,detail] of [[2,prior],[6,boundary],[10,exception]]) {
    const index = Math.floor(size*k/12)
    const lines = notes[index].text.split('\n')
    lines[0] = detail.match(/\d{4}-\d{2}-\d{2}/)[0] + ' / Olive Gate / Committee record ' + (3000+index)
    lines[1] = 'The manager confirmed that the volunteer desk at Olive Gate opens at nine.'
    lines[2] = detail
    notes[index].text = lines.join('\n')
  }
  return notes
}
export const discoveryBody = notes => payload(reconsiderTask,reconsiderInput(notes),'reconsider')
export const checkBody = pair => payload(jointTask,JSON.stringify(pair),'joint')
export const query = 'Olive Gate Saturday pickup handling fee for reserved stock'
export function inspectRun(notes, run) {
  if (fingerprint(discoveryBody(notes))!==run.digest) throw Error('Discovery request changed.')
  if (run.status==='length') return {grounded:false, changes:[], status:'length'}
  const result = reconsiderResults(notes,run.answer)
  const wanted = [prior,exception,boundary]
  const grounded = result.omitted===0 && result.changes.length===1 && result.changes[0].refs.length===3 &&
    result.changes[0].refs.every(({quote},i)=>quote===wanted[i])
  return {...result,grounded}
}
export function checkedTrials(change, records) {
  return reconsiderChecks(change).map(({pair},i)=>{
    const call=records[i]
    if(call.digest!==fingerprint(checkBody(pair)))throw Error('Check changed.')
    return jointVerdict(call.answer,pair.quotes.length)
  })
}
export function restored(notes) {
  const paths=new Set(lexicalSearch(notes,query,'bm25',8).map(n=>n.path))
  return notes.filter(n=>paths.has(n.path))
}

export async function replayChanges() {
  const data=await Bun.file(import.meta.dir+'/docs/reconsider.json').json()
  if(fingerprint(data)!=='4318f8ca2a7e6f4601d8509f77a1ab0ad0233715e61d471b7c82a152c5be165d')
    throw Error('Changed decision recording.')
  const pilot=register(48), notes=register(1056), limited=restored(notes)
  for(const [i,input] of [pilot,notes,limited].entries()){
    if(fingerprint(discoveryBody(input))!==data.digests[i])throw Error('Changed input.')
  }
  function grade(input,[run,...samples]){
    const answer=inspectRun(input,run)
    if(!answer.grounded)throw Error('Mismatched sources.')
    const checks=checkedTrials(answer.changes[0],samples)
    if(checks.map(r=>r.status).join('/')!=='supported/unresolved/supported')throw Error('Unexpected removal checks.')
    return {answer,checks}
  }
  grade(pilot,data.pilot)
  const control=inspectRun(limited,data.control).grounded
  const usage=[data.scale[0],data.control].map(r=>r.usage.input)
  return {notes,...grade(notes,data.scale),control,usage,query}
}

if(import.meta.main) {
  const {notes,answer,checks,control,usage}=await replayChanges()
  console.log(JSON.stringify({records:notes.length,refs:answer.changes[0].refs.map(r=>r.path),checks:checks.map(r=>r.status),control,usage}))
}
