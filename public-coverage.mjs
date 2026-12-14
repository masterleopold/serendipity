import { compareInput } from './vault.mjs'
import { normalizeAbstracts } from './literature-study.mjs'
import { createHash } from 'node:crypto'

export function coverage(notes, targets, queries) {
  if (new Set(notes.map(n => n.path)).size !== notes.length ||
      notes.some(n => !n.text.trim()) || new Set(targets).size !== targets.length ||
      targets.some(id => !notes.some(n => n.path === id))) throw Error('Invalid coverage corpus')
  return {
    size: notes.length,
    digest: createHash('sha256').update(JSON.stringify(notes)).digest('hex'),
    targets,
    runs: queries.map(query => {
      const ranked = compareInput(notes, query, 'tfidf', Infinity).map(n => n.path)
      return { query, matched: ranked.length, ranks: targets.map(id => ranked.indexOf(id) + 1 || null) }
    }),
  }
}

export async function publicInputs() {
  const read = name => Bun.file(import.meta.dir + '/.lab/' + name + '.json').json()
  const releases = (await read('powertoys')).map(r => ({path: r.tag_name, text: r.body}))
  const patent = (await Bun.file(import.meta.dir + '/docs/patent-study-results.json').json()).runs[1]
  const patents = (await read('claim-study/cycle')).map(r => ({path: r.id, text: r.text}))
  const trials = new Map()
  for (const r of (await read('trials500')).resultList.result)
    if (r.source === 'MED' && r.abstractText?.trim())
      trials.set(r.id, r.abstractText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
  for (const r of normalizeAbstracts(await read('literature/input')))
    if (['12609940', '35939577'].includes(r.path)) trials.set(r.path, r.text)
  const papers = Array.from(trials, ([path,text]) => ({path,text}))
  const sets = [
    coverage(releases, ['v0.81.0','v0.86.0','v0.87.0','v0.89.0'], [
      'Advanced Paste', 'Advanced Paste new utility image to text Advanced AI media transcoding',
      'clipboard feature evolution',
    ]),
    coverage(patents, patent.anchors, [1, 3, 0].map(i => patent.queries[i].join(' '))),
    coverage(papers, ['12609940','35939577'], [
      'Vitamin D supplementation and fracture risk',
      'four monthly vitamin D3 older adults fractures VITAL randomized trial',
      'ビタミンD補充と骨折の予防',
    ]),
  ]
  return { sets, corpora: [releases, patents, papers] }
}

if (import.meta.main) {
  const { sets } = await publicInputs()
  await Bun.write(import.meta.dir + '/docs/public-coverage.json', JSON.stringify(sets,null,2))
}
