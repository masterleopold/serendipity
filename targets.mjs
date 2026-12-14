export function literatureKeys({doi,pmid,pmcid,url,id}) {
  const clean = value => String(value ?? '').trim()
  const d = clean(doi).replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i,'').toLowerCase()
  const p = clean(pmid).replace(/^(?:pmid:\s*|https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/)/i,'').replace(/\/$/,'')
  const c = clean(pmcid).replace(/^pmcid:\s*/i,'').toUpperCase()
  const trial = clean(id).toUpperCase()
  return [/^10\.\d+\/\S+$/.test(d) && 'doi:'+d, /^\d+$/.test(p) && 'pmid:'+p,
    /^(?:PMC)?\d+$/.test(c) && 'PMC'+c.replace(/^PMC/,''),
    /^NCT\d{8}$/.test(trial) && trial, url].filter(Boolean)
}

// A shared registration is a reason to check independence, never a merge key.
export function sharedRegistrations(records,report) {
  const ids=new Map(report.publications.filter(p=>!p.excluded)
    .flatMap(p=>p.keys.map(k=>[k,p.work])))
  const groups=new Map()
  for(const r of records){
    if(r.kind==='Registry')continue
    const work=literatureKeys(r).map(k=>ids.get(k)).find(Boolean)
    if(!work)continue
    const text=[r.title,r.text].filter(Boolean).join('\n')
    for(const match of text.matchAll(/\bNCT\d{8}\b/gi)){
      const id=match[0].toUpperCase()
      if(!groups.has(id))groups.set(id,new Map())
      const group=groups.get(id)
      if(!group.has(work))group.set(work,{work,url:r.url,sentence:text.slice(
        Math.max(0,match.index-85),match.index+match[0].length+85)})
    }
  }
  return [...groups].filter(([,g])=>g.size>1).map(([id,g])=>({id,works:[...g.values()]}))
    .sort((a,b)=>b.works.length-a.works.length||a.id.localeCompare(b.id))
}

// Only numbered, masked text crosses the model boundary. Keep the original
// sentences separate so neither a model reason nor a paraphrase becomes a citation.
const trialCode=/\bNCT[\s:#-]*(\d{8})\b/gi
function maskTrialText(text,recorded) {
  if(!recorded)text=text.replace(/\b(?:KCT[\s:#-]*\d{7}|ACTRN[\s:#-]*\d{14})\b/gi,'[masked]')
  if(text.includes('@'))text=text.replace(/\S+/g,word=>word.includes('@')?'[masked]':word)
  return text.replace(/(?:https?:\/\/|www\.)\S+|\b10\.\d{4,9}\/\S+/gi,'[masked]')
    .replace(trialCode,'[masked]')
    .replace(/\b(?:ISRCTN[\s:#-]*\d{8}|\d{4}-\d{6}-\d{2}|(?:PMID|PMC)[\s:#-]*\d+|\d{8})\b/gi,'[masked]')
}

export function trialPapers(records,report) {
  const eligible=records.filter(r=>r.kind!=='Article body' && /^https:\/\//i.test(r.url))
  const keys=new Map(report.publications.flatMap(p=>p.keys.map(k=>[k,p.work])))
  const papers=[]
  for (const r of reviewRecords(eligible,report)) {
    if (r.review) continue
    const work=literatureKeys(r).map(k=>keys.get(k)).find(Boolean)
    const sentences=(r.text||'').split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/u).map(s=>s.trim()).filter(Boolean)
    if(r.title?.trim())sentences.unshift(r.title.trim())
    const codes=[...new Set(sentences.flatMap(s=>[...s.matchAll(trialCode)].map(m=>'NCT'+m[1])))]
    papers.push({work,url:r.url,title:r.title||work,date:r.date,codes,sentences})
  }
  return papers
}

// Keep future dates separate from undated works for historical coverage reports.
function publicationYear(date,today){
  const match=/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(date)
  if(!match)return
  const year=+match[1],month=+(match[2]||1),day=+(match[3]||1)
  const d=new Date(Date.UTC(year,month-1,day))
  if(year<1800||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return
  return d.toISOString().slice(0,10)>today?null:year
}

// Partition after resolving duplicate works. Dates stay on the device.
export function trialPeriods(papers,cutoff,today=new Date().toISOString().slice(0,10)) {
  if(!Number.isInteger(cutoff)||cutoff<1800||cutoff>=Number(today.slice(0,4)))throw Error('Invalid year')
  const result=[]
  for(const p of papers){
    const year=publicationYear(p.date,today)
    if(!year)continue
    result.push({...p,period:year<=cutoff?'earlier':'later'})
  }
  return result
}

export function trialInput(papers) {
  if(!papers[0]?.period)return papers
  return [...papers].sort((a,b)=>Number(a.period==='later')-Number(b.period==='later'))
}

export function trialTask(rows) {
  const task='Find up to five disjoint pairs of papers that may report the same registered human trial. The titles and abstracts have numbered sentences and some identifiers have been masked. Look for distinctive shared design details, not just a shared topic or intervention. Use each paper once at most. Return paper IDs a and b, their respective sentence numbers sa and sb, and a short reason describing a shared clue and a difference or uncertainty. Do not guess identifiers, infer participant overlap as fact, or give medical advice. Return an empty pairs array if no match is plausible.'
  const boundary=rows.findIndex(r=>r.period==='later')
  if(boundary>0&&rows.slice(boundary).every(r=>r.period==='later')){
    return task+' Only compare across publication periods. Two catalogs follow one ID sequence. Choose a from earlier IDs 1 to '+boundary+' and b from later IDs '+(boundary+1)+' to '+rows.length+'. Each pair must satisfy a <= '+boundary+' < b. Check the ranges before returning. Discard any same-period pair even if the trial is identical.'
  }
  return rows[0].period ? task+' Only compare across publication periods. Each pair must have one earlier paper and one later paper. Check both period labels before returning each pair.' : task
}

export function maskedPapers(papers,{recorded=false}={}) {
  return papers.map(({sentences,period},i)=>({id:i+1,...(period?{period}:{}),sentences:sentences.map((s,n)=>(n+1)+' '+maskTrialText(s,recorded))}))
}

export function scanSimilarity(rows,visit) {
  const terms=new Map()
  const vectors=rows.map(({sentences})=>{
    const counts=new Map()
    const add=word=>counts.set(word,(counts.get(word)||0)+1)
    for(const s of sentences){
      const text=s.toLowerCase()
      for(const word of text.match(/[a-z_]{2,}/g)||[])add(word)
      for(const run of text.match(/[一-龯々ぁ-ゖァ-ヺー]{2,}/gu)||[]){
        for(let i=1;i<run.length;i++)add(run.slice(i-1,i+1))
      }
    }
    for(const word of counts.keys())terms.set(word,(terms.get(word)||0)+1)
    return counts
  })
  const n=rows.length
  const prior=new Map()
  const sums=new Float64Array(n)
  for(const [i,v] of vectors.entries()){
    let norm=0
    for(const [word,count] of v){
      const w=(1+Math.log(count))*Math.log(n/terms.get(word))
      v.set(word,w)
      norm+=w*w
    }
    norm=Math.sqrt(norm)||1
    sums.fill(0,0,i)
    for(const [word,w] of v){
      if(!w||terms.get(word)===1)continue
      if(!prior.has(word))prior.set(word,[])
      const list=prior.get(word)
      const weight=w/norm
      for(let k=0;k<list.length;k+=2)sums[list[k]]+=weight*list[k+1]
      list.push(i,weight)
    }
    v.clear()
    for(let j=0;j<i;j++)visit(i,j,sums[j])
  }
}

// The first time each paper enters the sorted pair list is at its best score.
// Keep only that pair, using the same tie order as the recorded TF-IDF search.
export function trialOrder(rows) {
  const n=rows.length
  const best=rows.map((_,i)=>({i,score:0,edge:Infinity}))
  scanSimilarity(rows,(i,j,score)=>{
    if(rows[i].period&&rows[i].period===rows[j].period)return
    if(score>best[i].score)best[i]={i,score,edge:i*n+j}
    if(score>best[j].score)best[j]={i:j,score,edge:i*n+j}
  })
  return best.filter(p=>p.score>0).sort((a,b)=>b.score-a.score||a.edge-b.edge||b.i-a.i).map(p=>p.i)
}

// Keep ranking separate from presentation order. Each request renumbers the
// selected works in archive order, so it cannot expose their similarity rank.
export function trialSelections(order,count) {
  const selections=new Map()
  for(const end of [32,128]){
    if(end<count&&end<=order.length)selections.set(String(end),new Set(order.slice(0,end)))
  }
  selections.set('all',null)
  for(let end=64;end<=Math.min(128,order.length);end+=32)
    selections.set((end-31)+'-'+end,new Set(order.slice(end-32,end)))
  return selections
}

// Work IDs survive renumbering and reversal across calls. Each interpretation
// keeps its own positions so a later clue never overwrites an earlier citation.
export function combineTrialRuns(runs) {
  const merged=new Map(),steps=[]
  const inputs=[]
  for(const {scope,works,pairs,excluded,bytes,samePeriod} of runs){
    let added=0,newlyAvailable=0,previouslySeparate=0
    const input=new Set(works)
    for(const pair of pairs){
      const ids=pair.sources.map(s=>s.work).sort()
      if(!ids[0]||ids[0]===ids[1]||!ids.every(id=>input.has(id)))throw Error('Invalid paper identity')
      const key=JSON.stringify(ids)
      const previous=merged.get(key)
      if(previous){
        previous.alsoFound.push({scope,reason:pair.reason,sources:pair.sources})
        continue
      }
      const availableBefore=inputs.some(set=>ids.every(id=>set.has(id)))
      if(inputs.length&&!availableBefore)newlyAvailable++
      const separate=!availableBefore&&ids.every(id=>inputs.some(set=>set.has(id)))
      if(separate)previouslySeparate++
      merged.set(key,{...pair,scope,availableBefore,separate,alsoFound:[]})
      added++
    }
    steps.push({scope,works,bytes,excluded,...(samePeriod?{samePeriod}:{}),proposed:pairs.length,added,newlyAvailable,previouslySeparate,repeated:pairs.length-added})
    inputs.push(input)
  }
  return {steps,pairs:[...merged.values()]}
}

export function trialCorpus(input,{recorded=false}={}) {
  if(!Array.isArray(input)||input.length<2||input.length>2000)throw Error('paper count')
  const periods=new Set(input.map(row=>row?.period))
  if(periods.size!==1||!periods.has(undefined)){
    if(periods.size!==2||!periods.has('earlier')||!periods.has('later'))throw Error('Invalid publication periods')
  }
  let length=0
  const rows=input.map((row,i)=>{
    const sentences=row?.sentences
    if(row?.id!==i+1||!Array.isArray(sentences)||!sentences.length||sentences.length>2000)
      throw Error('paper contents')
    for(const [n,s] of sentences.entries()){
      if(typeof s!=='string')throw Error('paper contents')
      length+=s.length
      if(length>8000000)throw Error('paper size')
      const prefix=(n+1)+' '
      if(!s.startsWith(prefix)||!s.slice(prefix.length).trim()||
        /PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]/i.test(s)||maskTrialText(s,recorded)!==s)
        throw Error('paper contents')
    }
    return {id:i+1,...(row.period?{period:row.period}:{}),sentences}
  })
  const corpus=JSON.stringify(rows)
  if(new TextEncoder().encode(corpus).length>8000000)throw Error('paper size')
  return corpus
}

export function checkTrialAnswer(answer,rows) {
  if(!Array.isArray(answer?.pairs)||answer.pairs.length>5)throw Error('Invalid paper comparison')
  const used=new Set(),pairs=[]
  let samePeriod=0
  for(const pair of answer.pairs) {
    const {a,b,sa,sb,reason}=pair||{}
    if(typeof reason!=='string'||!reason.trim()||reason.length>4000||a===b||
      [[a,sa],[b,sb]].some(([id,n])=>!Number.isSafeInteger(id)||id<1||used.has(id)||
        !Number.isSafeInteger(n)||n<1||!rows[id-1]?.sentences[n-1]))continue
    if(rows[a-1].period&&rows[a-1].period===rows[b-1].period){
      samePeriod++
      continue
    }
    used.add(a)
    used.add(b)
    pairs.push({a,b,sa,sb,reason:reason.trim()})
  }
  return {pairs,excluded:answer.pairs.length-pairs.length,...(samePeriod?{samePeriod}:{})}
}

export function trialEvidence(papers,pairs) {
  return pairs.map(({a,b,sa,sb,reason})=>{
    const sources=[[a,sa],[b,sb]].map(([id,n])=>{
      const {work,url,title,codes,sentences}=papers[id-1]
      const {period,date}=papers[id-1]
      return {work,url,title,codes,id,position:n,excerpt:sentences[n-1],...(period?{period,date}:{})}
    })
    const [x,y]=sources.map(p=>p.codes)
    const status=!x.length||!y.length?'missing':x.length>1||y.length>1?'multiple':
      x[0]===y[0]?'shared':'different'
    return {sources,status,reason}
  })
}

export function publicationFlags(types) {
  const flags = new Set()
  for (const type of types) {
    const key = String(type).trim().toLowerCase().replace(/[ -]/g,'')
    if (['retractedpublication','retractionin','retracted'].includes(key)) flags.add('retracted')
    if (['retractionofpublication','retractionof','publishederratum','erratumfor','retraction','correction','erratum','expressionofconcernfor'].includes(key)) flags.add('notice')
    if (['erratumin','correctedandrepublishedin','correctedandrepublishedarticle','correctedandrepublishedfrom'].includes(key)) flags.add('corrected')
    if (['expressionofconcernin','expressionofconcern'].includes(key)) flags.add('concern')
  }
  return [...flags]
}

export const reviewMarker = 'Review article. Check original studies and cohort overlap.'

export function isReview(record) {
  return record.types?.some(v=>/^(review|review-article|systematic review|meta-analysis)$/i.test(v.trim()))
}

function evidenceSummary(passages) {
  const ids = predicate => new Set(passages.filter(p=>p.signal!=='registry' && predicate(p)).map(p=>p.work))
  const positive = ids(p=>p.direction==='positive')
  const negative = ids(p=>p.direction==='negative')
  const studies = ids(()=>true)
  const gaps = []
  if (studies.size < 2) gaps.push('few')
  if (!passages.some(p=>p.kind==='Article body')) gaps.push('abstractOnly')
  if (!positive.size && !negative.size) gaps.push('unclear')
  if (passages.some(p=>p.flags?.length)) gaps.push('flagged')
  return {publications:studies.size,
    registries:new Set(passages.filter(p=>p.signal==='registry').map(p=>p.work)).size,
    reviews:ids(p=>p.review).size,
    ambiguous:ids(p=>p.signal==='ambiguous').size,
    interventionWording:ids(p=>p.intervention).size,
    positive:positive.size,negative:negative.size,
    mixed:positive.size>0 && negative.size>0 && new Set([...positive,...negative]).size>1,gaps}
}

export function compareScreens(before,after) {
  if (!before || before.query!==after.query || !Array.isArray(before.candidates)) throw Error('query')
  const flatten = report => new Map(report.candidates.map(c=>{
    if (typeof c.symbol!=='string' || !Array.isArray(c.passages)) throw Error('format')
    return [c.symbol,c.passages]
  }))
  const a=flatten(before), b=flatten(after)
  const changes=[]
  for(const symbol of new Set([...a.keys(),...b.keys()])) {
    const old=a.get(symbol)||[], now=b.get(symbol)||[]
    const contains=(list,p)=>list.some(v=>(v.url && v.url===p.url) || p.keys?.some(k=>v.keys?.includes(k)))
    const added=now.filter(p=>!contains(old,p))
    const gone=old.filter(p=>!contains(now,p))
    const signature=p=>JSON.stringify([p.signal,p.direction,!!p.intervention,p.sentence,p.flags||[],!!p.review])
    const changed=now.some(p=>contains(old,p) && !old.some(v=>contains([v],p)&&signature(v)===signature(p))) ||
      old.some(p=>contains(now,p) && !now.some(v=>contains([v],p)&&signature(v)===signature(p)))
    if (added.length || gone.length || changed) changes.push({symbol,added:[...new Set(added.map(p=>p.work||p.url))],
      absent:[...new Set(gone.map(p=>p.work||p.url))],changed,previous:old.length,current:now.length})
  }
  return changes
}

// Keep the passage intact so reviewers can distinguish association from intervention.
export function symbolAliases(text) {
  const aliases = new Map()
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue
    const names = line.trim().split(/[ ,\t]+/)
    if (names.length < 2 || names.some(n => !/^[A-Z][A-Z0-9]{1,10}(?:-[A-Z0-9]{1,5})?$/.test(n)))
      throw Error(line.slice(0,80))
    for (const name of names) {
      if (aliases.has(name) && aliases.get(name) !== names[0]) throw Error(name)
      aliases.set(name,names[0])
    }
  }
  return aliases
}

export function targetLeads(records, aliases = new Map()) {
  const groups = new Map()
  const works = groupWorks(records)
  const updates = records.flatMap(r=>(r.updates||[]).map(u=>({...u,source:r.url})))
  const publications = []
  for (const { variants, keys } of works) {
    const identifiers = [...keys].sort()
    const work = identifiers.find(k=>k.startsWith('pmid:')) || identifiers.find(k=>k.startsWith('doi:')) || identifiers[0]
    const linked = updates.filter(u=>keys.has(u.key))
    const flags = [...new Set([...variants.flatMap(r=>r.flags||[]),...linked.map(u=>u.flag)])]
    const excluded = flags.includes('retracted') || flags.includes('notice')
    const review=variants.some(isReview)
    publications.push({work,review,keys:identifiers,flags,linked,excluded,title:variants[0].title,url:variants[0].url})
    if (excluded) continue
    const hits = new Map()
    // Prefer a body passage while keeping abstract-only evidence available.
    variants.sort((a,b) => Number(b.kind === 'Article body') - Number(a.kind === 'Article body'))
    for (const record of variants) {
      for (const sentence of (record.text || '').split(/(?<=[.!?])\s+|\n+/)) {
        // Keep the original quotation intact. A result for another symbol in
        // the next clause should not change how this passage is screened.
        for (const clause of sentence.split(/;|\uFF0C|\uFF1B|,?\s+(?:whereas|but|while|however)\s+/i)) {
          const terms = []
          for (const match of clause.matchAll(/\b[A-Z][A-Z0-9]{1,10}(?:-[A-Z0-9]{1,5})?\b/g)) {
            const literal = match[0]
            const symbol = aliases.get(literal) || literal
            if (/^(DNA|RNA|PCR|CI|OR|HR|RR|BMI|MRI|USA|RCT|SNP|GWAS|ATP|SD|COVID-19)$/.test(symbol)) continue
            const before = clause.slice(0,match.index)
            const after = clause.slice(match.index + literal.length)
            if (!/(?:expression of|gene|protein|receptor|target|variants? in|inhibition of)\s+$/i.test(before) &&
                !/^(?:\s+(?:and|or)\s+[A-Z][A-Z0-9]{1,10}(?:-[A-Z0-9]{1,5})?\s+(?:expression|activity|inhibition|signaling)\b)/.test(after) &&
                !/^(?:[- ](?:gene|protein|receptor|expression|activity|variants?|signaling|inhibit\w*|blockade|deficiency|antagonist\w*)\b|\s+(?:was|is) (?:not )?(?:significantly )?(?:associated|unchanged))/i.test(after)) continue
            terms.push({literal,symbol})
          }
          if (!terms.length) continue
          const ambiguous = new Set(terms.map(t=>t.symbol)).size > 1
          const registry = record.kind === 'Registry'
          const intervention = !registry && !ambiguous && /\b(?:inhibit\w*|blockade|antagonist\w*|therap\w*)\b/i.test(clause)
          const signal = registry ? 'registry' : ambiguous ? 'ambiguous'
            : /\b(no|not|failed|null|inconsistent|unchanged|neither)\b/i.test(clause) ? 'negative'
            : intervention ? 'precedent' : 'mention'
          const direction = registry || ambiguous ? 'unknown'
            : /\b(not (?:significantly )?associated|no (?:significant )?(?:association|difference)|did not (?:increase|change)|unchanged)\b/i.test(clause) ? 'negative'
            : signal!=='negative' && /\b(?:was|is|were) (?:positively |significantly )?associated|\bincreased\b/i.test(clause) ? 'positive' : 'unknown'
          for (const {symbol,literal} of terms) {
            if (!hits.has(symbol)) hits.set(symbol, new Map())
            const key = [signal,literal,direction,intervention].join(':')
            if (!hits.get(symbol).has(key)) hits.get(symbol).set(key, {
              work, review, keys:identifiers, flags, direction, literal, provider:record.provider, kind:record.kind || 'Abstract',
              signal, intervention, sentence, url:record.url, title:record.title, date:record.date,
              providers:[...new Set(variants.map(v => v.provider))],
            })
          }
        }
      }
    }
    for (const [symbol, passages] of hits) {
      if (!groups.has(symbol)) groups.set(symbol, {symbol, works:0, passages:[]})
      const group = groups.get(symbol)
      group.works++
      group.passages.push(...passages.values())
    }
  }
  for (const g of groups.values()) g.evidence=evidenceSummary(g.passages)
  return { publications, unique:works.length,
    bodies:works.filter(w => w.variants.some(v => v.kind === 'Article body' && v.text?.trim())).length,
    registries:works.filter(w => w.variants.some(v => v.kind === 'Registry')).length,
    missing:works.filter(w => !w.variants.some(v => v.text?.trim())).length,
    candidates:[...groups.values()].sort((a,b) => b.works-a.works || a.symbol.localeCompare(b.symbol)) }
}

function groupWorks(records) {
  const works = []
  for (const record of records) {
    const keys = literatureKeys(record)
    const matches = works.filter(w => keys.some(k => w.keys.has(k)))
    const work = matches.shift() || { keys: new Set(), variants: [] }
    if (!works.includes(work)) works.push(work)
    for (const other of matches) {
      works.splice(works.indexOf(other), 1)
      other.keys.forEach(k => work.keys.add(k))
      work.variants.push(...other.variants)
    }
    keys.forEach(k => work.keys.add(k))
    work.variants.push(record)
  }
  return works
}

// HGNC alias and previous symbols can identify several records, even if one
// of the hits is an approved symbol. Keep every match until human review.
export function hgncIndex(text) {
  const lines = text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
  const fields = lines.shift().split('\t')
  const required = ['hgnc_id','symbol','status','alias_symbol','prev_symbol']
  if (!required.every(k=>fields.includes(k))) throw Error('HGNC headers')
  const byName = new Map(), ids = new Set()
  for (const line of lines) {
    if (!line) continue
    const cells = line.split('\t')
    const value = key => (cells[fields.indexOf(key)] || '').replace(/^"|"$/g,'').trim()
    if (value('status') !== 'Approved') continue
    const id = value('hgnc_id'), symbol = value('symbol')
    if (!/^HGNC:\d+$/.test(id) || !symbol || ids.has(id)) throw Error('HGNC row')
    ids.add(id)
    const gene = {id,symbol}
    const ensembl = value('ensembl_gene_id')
    if (/^ENSG\d{11}$/.test(ensembl)) gene.ensembl = ensembl
    const proteins = value('uniprot_ids').split('|').filter(x=>/^[A-Z0-9]{6,10}$/.test(x))
    if (proteins.length) gene.proteins = proteins
    for (const [key,type] of [['symbol','approved'],['prev_symbol','previous'],['alias_symbol','alias']]) {
      for (const term of value(key).split('|')) {
        if (!term) continue
        const name=term.trim().toUpperCase()
        if (!byName.has(name)) byName.set(name,[])
        const list=byName.get(name)
        if (!list.some(hit=>hit.id===id)) list.push({...gene,type})
      }
    }
  }
  if (!ids.size) throw Error('Empty HGNC table')
  return byName
}

export function literatureWindow(records, cutoff, today=new Date().toISOString().slice(0,10)) {
  if (!Number.isInteger(cutoff) || cutoff<1800 || cutoff>=Number(today.slice(0,4))) throw Error('Cutoff')
  const past=[], later=[], counts={registry:0,undated:0,future:0,overlap:0,unidentified:0}
  for (const r of records) {
    if (r.kind==='Registry') { counts.registry++; continue }
    const year=publicationYear(r.date,today)
    if(!year){
      if(year===null)counts.future++
      else counts.undated++
      continue
    }
    if (!literatureKeys(r).some(k=>/^(doi:|pmid:|PMC\d)/.test(k))) { counts.unidentified++; continue }
    ;(year<=cutoff ? past : later).push(r)
  }
  // The earlier ranking cannot see later aliases, retractions, or identifier bridges.
  const pastIds=new Set(past.flatMap(literatureKeys))
  function followup(records, tally=false){
    const held=[]
    for (const {keys,variants} of groupWorks(records)) {
      if ([...keys].some(k=>pastIds.has(k))) {
        if(tally)counts.overlap++
      } else held.push(...variants)
    }
    return targetLeads(held)
  }
  // A later identifier bridge must not rewrite an earlier observation window.
  const windows=[1,3,5].filter(n=>cutoff+n<Number(today.slice(0,4))).map(n=>{
    const through=cutoff+n
    const report=followup(later.filter(r=>publicationYear(r.date,today)<=through))
    return {through,total:report.unique,bySymbol:new Map(report.candidates.map(c=>[c.symbol,c]))}
  })
  return {cutoff,today,counts,before:targetLeads(past),after:followup(later,true),windows}
}

export function revealFollowup(run, choices) {
  const earlier=run.before.candidates, later=run.after.candidates
  if (choices.length<1 || choices.length>3 || new Set(choices).size!==choices.length ||
      choices.some(s=>!earlier.some(c=>c.symbol===s))) throw Error('Invalid shortlist')
  function inspect(symbol) {
    const history=run.windows.map(({through,total,bySymbol})=>{
      const passages=bySymbol.get(symbol)?.passages||[]
      return {through,total,works:[...new Set(passages.map(p=>p.work))],passages}
    })
    return {symbol,history,earlier:earlier.find(c=>c.symbol===symbol),later:later.find(c=>c.symbol===symbol)??null}
  }
  return {cutoff:run.cutoff,today:run.today,counts:run.counts,earlierWorks:run.before.unique,laterWorks:run.after.unique,
    chosen:choices.map(inspect),baseline:earlier.slice(0,choices.length).map(c=>inspect(c.symbol))}
}

export function discoveryCandidates(report,query) {
  const given=new Set(query.toUpperCase().match(/[A-Z0-9-]+/g))
  return report.candidates.flatMap(c=>{
    const mentions=c.passages.filter(p=>p.signal!=='registry' && p.signal!=='ambiguous')
    if (given.has(c.symbol) || c.passages.some(p=>given.has(p.literal)) ||
        new Set(mentions.map(p=>p.work)).size<2) return []
    return [c.symbol]
  })
}

export function targetAtlas(candidates) {
  const works=new Map()
  for (const {symbol,passages} of candidates) {
    for (const p of passages) {
      if (p.signal==='registry' || !p.work) continue
      if (!works.has(p.work)) works.set(p.work,{work:p.work,url:p.url,title:p.title,symbols:new Set()})
      works.get(p.work).symbols.add(symbol)
    }
  }
  return [...works.values()].filter(w=>w.symbols.size>1).map(w=>({...w,symbols:[...w.symbols]}))
}

// These are literature-review labels. A missing match cannot establish novelty.
export function noveltyLabel({verified,sameDisease,otherDisease,overlooked,emerging,checked,reason,reference}, evidence) {
  if (!verified || !reason?.trim() || !reference?.trim()) return 'unresolved'
  if (sameDisease) return overlooked ? 'overlooked' : 'established'
  if (overlooked && evidence.publications>=2) return 'overlooked'
  if (emerging && evidence.publications>=2) return 'emerging'
  if (!checked || evidence.interventionWording || evidence.registries || evidence.gaps?.includes('flagged')) return 'unresolved'
  if (otherDisease) return 'indication'
  if (evidence.publications-(evidence.reviews||0)<2 || evidence.ambiguous) return 'unresolved'
  return 'potential'
}

export function reviewRecords(records,report,symbol) {
  const works=new Set((symbol ? report.candidates.filter(c=>c.symbol===symbol) : report.candidates)
    .flatMap(c=>c.passages.map(p=>p.work)))
  const byKey=new Map(report.publications.filter(p=>!p.excluded && (!symbol || works.has(p.work)))
    .flatMap(p=>p.keys.map(k=>[k,p.work])))
  const reviews=new Set(report.publications.filter(p=>p.review).map(p=>p.work))
  const chosen=new Map()
  for (const record of records) {
    const work=literatureKeys(record).map(k=>byKey.get(k)).find(Boolean)
    if (!work || !record.text?.trim() || record.kind==='Registry') continue
    const prior=chosen.get(work)
    if (!prior || (prior.kind!=='Article body' && (record.kind==='Article body'||record.text.length>prior.text.length)))
      chosen.set(work,reviews.has(work)?{...record,review:true}:record)
  }
  return [...chosen.values()]
}

const discoveryPrefix='Target Discovery · '
export function targetPrompt(query,names) {
  const symbols=[...new Set(names)].filter(s=>/^[A-Z][A-Z0-9]{1,10}(?:-[A-Z0-9]{1,5})?$/.test(s))
  if (!symbols.length || symbols.length>150) throw Error('Select 1–150 symbols')
  return discoveryPrefix+symbols.join(', ')+'\n'+query
}

export function targetScope(question) {
  if (!question.startsWith(discoveryPrefix)) return null
  const [line,...topic]=question.slice(discoveryPrefix.length).split('\n')
  const symbols=line.split(', ')
  if (!topic.join('').trim() || targetPrompt(topic.join('\n'),symbols)!==question) throw Error('Invalid target list')
  return {symbols,topic:topic.join('\n')}
}

export function citedSymbol(symbol,refs) {
  return new Set(refs.filter(r=>r.quote.split(/[^A-Za-z0-9-]+/).includes(symbol))
    .map(r=>r.path.normalize('NFC'))).size>=2
}
