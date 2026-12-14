// Rank pairs using document frequencies across the entire collection. No
// proposal numbers, header labels or handpicked subjects enter the selector.
function vectorsFor(docs, includeNumbers) {
  const token = includeNumbers ? /[a-z_]{2,}|[0-9]+/g : /[a-z_]{2,}/g
  const df = new Map()
  const vectors = docs.map(({text}) => {
    const terms = new Map()
    for (const word of text.toLowerCase().match(token) || [])
      terms.set(word, (terms.get(word) || 0) + 1)
    for (const word of terms.keys()) df.set(word, (df.get(word) || 0) + 1)
    return terms
  })
  for (const terms of vectors) {
    let sum = 0
    for (const [word, n] of terms) {
      const w = (1 + Math.log(n)) * Math.log(docs.length / df.get(word))
      terms.set(word, w)
      sum += w * w
    }
    for (const [word,w] of terms) terms.set(word, w / (Math.sqrt(sum) || 1))
  }
  return vectors
}

export function rankNeighbors(docs, includeNumbers = false, seeds) {
  const vectors = vectorsFor(docs, includeNumbers)
  const pairs = []
  for (let i=0; i<vectors.length; i++) {
    for (let j=0; j<i; j++) {
      if (seeds && seeds.has(i) === seeds.has(j)) continue
      let score = 0
      for (const [word,w] of vectors[i]) score += w * (vectors[j].get(word) || 0)
      if (score) pairs.push({i,j,score})
    }
  }
  return pairs.sort((a,b) => b.score-a.score)
}


// Compute a centroid once per proposal so even a large group needs no
// pair matrix. Only masked text and corpus positions enter this ranking.
export function paperSearch(docs) {
  const vectors = vectorsFor(docs, false)
  return function search(indices) {
    const members = new Set(indices)
    if (!members.size || members.size !== indices.length || indices.some(i => !Number.isInteger(i) || !vectors[i]))
      throw Error('Invalid paper group')
    const centroid = new Map()
    for (const i of [...members].sort((a,b) => a-b))
      for (const [word,w] of vectors[i]) centroid.set(word, (centroid.get(word) || 0) + w)
    const results = []
    let weakest = Infinity
    for (const [i,terms] of vectors.entries()) {
      let sum = 0
      if (members.has(i)) {
        // Leave this vector out of its own reference score.
        for (const [word,w] of terms) sum += w * (centroid.get(word) - w)
        if (members.size > 1) weakest = Math.min(weakest, sum / (members.size - 1))
        continue
      }
      for (const [word,w] of terms) sum += w * (centroid.get(word) || 0)
      const score = sum / members.size
      if (score > 0) results.push({i,score})
    }
    results.sort((a,b) => b.score-a.score || a.i-b.i)
    let first
    for (const [n,p] of results.entries()) {
      if (!first || first.score - p.score > 1e-10) first = {score:p.score,rank:n+1}
      p.rank = first.rank
    }
    return {results, flagged:!!results.length && results[0].score - weakest > 1e-10}
  }
}

export function nextPaper(docs) {
  const search = paperSearch(docs)
  return indices => search(indices).results[0] ?? null
}
