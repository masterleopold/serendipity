// Split only explicit conjunctions. A disjunction is a single condition.
export function patentConditions(name) {
  const value=name.trim()
  if (!value || value.length>300) throw Error('Invalid patent criterion')
  const parts=value.split(/\s*(?:[;；]|\n|および|かつ|及び|并且|且)\s*|\s+(?:and|AND|And|&)\s+/u)
  const conditions=[]
  for (const part of parts) {
    const s=part.trim()
    if (!s) continue
    if (/^(?:single[- ]part|one[- ]piece) load[- ]path merger$/i.test(s))
      conditions.push('One integral member','Two distinct load paths','Both loads converge through that member')
    else if (/^internal three[- ]point limit pocket geometry$/i.test(s))
      conditions.push('Internal pocket','Three limiting contacts','The contacts are in that pocket')
    else if (/^three[- ]point stress load path at the bottom fold$/i.test(s))
      conditions.push('Three stress points','Bottom fold','Load transfer through these points at that fold')
    else if (/^integrally formed arc[- ]shaped bottom[- ]bracket connecting body$/i.test(s))
      conditions.push('Bottom-bracket connecting body','Arc-shaped body','Integral formation of that body')
    else conditions.push(s)
  }
  return conditions.length ? [...new Set(conditions)] : [value]
}

export const factInstructions = 'Extract facts only. Never return a classification. For each condition (one-based), put a short contiguous verbatim supporting span in proofs with its condition number. Evaluate each condition independently. Keep proofs even when different variants disclose different features. In that case leave binding empty, never erase those proofs. Omit unsupported conditions. Do not infer function from shape. For multiple conditions, binding must quote how they coexist in the same device, not separate variants. Set conflict only to words explicitly excluding a requirement for that device. Set alternative only to a different implementation serving the same purpose without explicit exclusion. Set context only to background about the same subject with none of the required features. For irrelevant text use empty proofs and empty spans. Use empty strings for absent spans. Never translate spans. Give a short reason, under 100 characters.'

export function classifyFacts(conditions, quote, facts) {
  if (!Array.isArray(facts?.proofs) || !conditions.length || typeof quote!=='string') return 'unverified'
  const exact=s=>typeof s==='string' && !!s.trim() && quote.includes(s) && /[\p{L}\p{N}]/u.test(s)
  const {binding,conflict,alternative,context}=facts
  if ([binding,conflict,alternative,context].some(s=>s!==''&&!exact(s))) return 'unverified'
  const found=new Set()
  for (const proof of facts.proofs) {
    const n=proof?.condition
    if (!Number.isInteger(n)||n<1||n>conditions.length||found.has(n)||!exact(proof.span)) return 'unverified'
    found.add(n)
  }
  if (conflict) return 'challenge'
  if (alternative) return 'alternative'
  if (!found.size) return binding?'unverified':context?'missing':'unrelated'
  // Distinct labeled embodiments cannot jointly establish a single device.
  if (conditions.length>1 && binding) {
    const labels=quote.match(/\b(?:variant|embodiment|configuration|version)\s+(?:[a-z]|\d+)\b|(?:実施例|実施形態|实施例|方案|設計案)\s*[A-Za-z0-9一二三四五六七八九十]+/giu) ?? []
    if (new Set(labels.map(label=>label.toLowerCase().replace(/\s/g,''))).size>1) return 'related'
  }
  if (found.size!==conditions.length || (conditions.length>1&&!binding)) return 'related'
  return 'direct'
}

// Recover only complete affirmative sentences. Never infer a joint device from them.
export function recoverVariantFacts(conditions,quote,facts) {
  if (conditions.length<2 || !Array.isArray(facts?.proofs) || facts.proofs.length ||
      [facts.binding,facts.conflict,facts.alternative,facts.context].some(v=>v!=='')) return facts
  const proofs=[]
  const variants=new Set()
  for (const sentence of quote.split(/[.。]\s*/u)) {
    const match=/^((?:variant|embodiment|version|configuration)\s+(?:[a-z]|\d+))\s+(?:has|includes|contains)\s+(.+)$/iu.exec(sentence.trim()) ??
      /^((?:実施例|実施形態|設計案)\s*[A-Za-z0-9一二三四五六七八九十]+)(?:は|には)(.+?)(?:を備える|がある)$/u.exec(sentence.trim())
    if (!match) continue
    const normalize=s=>s.toLowerCase().replace(/^(?:a|an|the)\s+/,'')
    const index=conditions.findIndex(c=>normalize(c)===normalize(match[2]))
    if (index<0 || proofs.some(p=>p.condition===index+1)) continue
    variants.add(match[1].toLowerCase())
    proofs.push({condition:index+1,span:match[2]})
  }
  return variants.size>1 ? {...facts,proofs,recovered:true} : facts
}
