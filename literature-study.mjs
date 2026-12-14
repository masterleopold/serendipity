import { compareInput } from './vault.mjs'
import { discover, savant } from './serendipity.mjs'
import { model } from './subq.mjs'

const studies = [
  {
    name: 'Vitamin D',
    queries: [
      'Vitamin D supplementation and fracture risk',
      'Can cholecalciferol prevent broken bones in older people?',
      'ビタミンD補充と骨折の予防',
    ],
    refs: [
      ['12609940', '0.78', '0.61', '0.99'],
      ['35939577', '0.98', '0.89', '1.08'],
    ],
  },
  {
    name: 'Omega-3',
    queries: [
      'Omega-3 cardiovascular events in high risk patients',
      'Do lipid therapies derived from fish oil prevent heart attacks in people treated with statins?',
      'オメガ3脂肪酸と心血管イベント',
    ],
    refs: [
      ['30415628', '0.75', '0.68', '0.83'],
      ['33190147', '0.99', '0.90', '1.09'],
    ],
  },
]
const folder = import.meta.dir + '/.lab/literature/'
const ids =
  '12609940 15885294 16481635 20130075 20460620 22686415 23656645 30146931 30146932 30415628 30415629 30415637 33190147 35939577'.split(
    ' ',
  )
export const instruction =
  'Review randomized human trial results on this topic. Include all relevant trials, including contrary and null findings. For each trial report the primary relevant event risk vs comparator as lower or higher only for a significant difference, otherwise null. Copy one contiguous 30-350 character quote containing the primary risk or hazard ratio and confidence interval verbatim. Do not infer a direct contradiction across different populations or interventions. No advice. Topic: '
function containsEstimate(quote, ratio, low, high) {
  const values = quote.match(/\d+(?:\.\d+)?%?/g) || []
  return values.some(
    (value, i) =>
      value === ratio &&
      values[i + 1] === '95%' &&
      values[i + 2] === low &&
      values[i + 3] === high,
  )
}

export function scoreLiterature(notes, refs, findings) {
  return refs.map(([pmid, ratio, low, high], i) => {
    const id = notes.findIndex((n) => n.path === pmid)
    if (id < 0) return 'outside'
    const candidates = findings.filter((f) => f.id === id)
    if (!candidates.length) return 'missing'
    const checked = candidates.filter(
      (f) =>
        typeof f.quote === 'string' &&
        f.quote.length >= 30 &&
        f.quote.length <= 350 &&
        notes[id].text.includes(f.quote) &&
        containsEstimate(f.quote, ratio, low, high),
    )
    if (!checked.length) return 'unverified'
    return checked.every((f) => f.direction === (i ? 'null' : 'lower'))
      ? 'matched'
      : 'direction'
  })
}

async function corpus() {
  const file = Bun.file(folder + 'input.json')
  if (!(await file.exists())) {
    const q =
      'SRC:MED AND (' + ids.map((id) => 'EXT_ID:' + id).join(' OR ') + ')'
    const res = await fetch(
      'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=25&query=' +
        encodeURIComponent(q),
    )
    if (!res.ok) throw Error('Europe PMC ' + res.status)
    await Bun.write(
      file,
      JSON.stringify(
        (await res.json()).resultList.result.map((r) => ({
          path: r.id,
          text: r.abstractText,
        })),
      ),
    )
  }
  const raw = await Bun.file(file.name).json()
  return normalizeAbstracts(raw)
}
export function normalizeAbstracts(raw) {
  return ids.map((path) => {
    const text = raw.find((n) => n.path === path)?.text
    if (!text) throw Error('Missing abstract ' + path)
    return {
      path,
      text: text
        .replace(/<h4>(.*?)<\/h4>/gi, ' $1. ')
        .replace(/<\/?[a-z][^>]*>/gi, '')
        .replace(/\s+/g, ' ')
        .trim(),
    }
  })
}
export function scoreReassessment(profile, refs) {
  const passages = profile?.studyKeys || []
  return {
    cited: refs.map(([id]) => passages.some(line => line.startsWith(id + ':'))),
    estimates: refs.map(([id, ...values]) => passages.some(line =>
      line.startsWith(id + ':') && containsEstimate(line.split('  “').slice(1).join('  “'), ...values))),
    fields: ['gap', 'disagreement', 'reassessment', 'nextQuery'].filter(key => profile?.[key]?.trim()),
  }
}

async function reassess(study, notes, language) {
  const profiles = []
  const question = study.queries[language === 'ja' ? 2 : 0]
  async function ask(task, corpus, stage) {
    const digest = new Bun.CryptoHasher('sha256')
      .update(JSON.stringify({ model, stage, task, corpus, language }))
      .digest('hex')
    const file = Bun.file(folder + 'review-' + digest + '.json')
    if (!(await file.exists())) {
      if (!process.argv.includes('--live')) throw Error('Missing recorded ' + stage)
      if (Date.now() >= Date.UTC(2026, 11, 13)) throw Error('Review current fees')
      let usage
      const data = await savant(task, corpus, undefined, u => { usage = u }, stage, { language })
      await Bun.write(file, JSON.stringify({ data, usage }))
    }
    const { data, usage } = await Bun.file(file.name).json()
    console.log(stage, usage?.prompt_tokens, usage?.completion_tokens)
    return data
  }
  const report = await discover(notes, 1, ask, 'drug', [], profiles, [], [], question)
  console.log(study.name, language, scoreReassessment(profiles[0], study.refs))
  if (process.argv.includes('--details')) console.log(report, profiles[0])
}

if (import.meta.main && process.argv.includes('--reassess')) {
  const notes = await corpus()
  for (const study of studies.slice(0, process.argv.includes('--both') ? 2 : 1))
    await reassess(study, notes, process.argv.includes('--ja') ? 'ja' : 'en')
} else if (import.meta.main) {
  const notes = await corpus()
  const jobs = [],
    rows = []
  for (const [topic, study] of studies.entries())
    for (const [index, query] of study.queries.entries())
      for (const method of ['full', 'tfidf']) {
        const input =
          method === 'full'
            ? notes
            : compareInput(notes, query, 'tfidf').map((r) =>
                notes.find((n) => n.path === r.path),
              )
        jobs.push(async () => {
          const prompt = instruction + query
          const digest = new Bun.CryptoHasher('sha256')
            .update(JSON.stringify({ model, prompt, input }))
            .digest('hex')
          const path = folder + digest + '.json'
          let result = { findings: [], tokens: 0 }
          if (input.length) {
            if (!(await Bun.file(path).exists())) {
              if (!process.argv.includes('--live'))
                throw Error('Missing recorded run')
              if (
                Date.now() >= Date.UTC(2026, 11, 13) &&
                !process.argv.includes('--confirm-pricing')
              )
                throw Error('Review current fees')
              let tokens
              const data = await savant(
                prompt,
                JSON.stringify(input.map(({ text }, id) => ({ id, text }))),
                undefined,
                (u) => (tokens = u.prompt_tokens),
                'literature',
                { retryTransient: false },
              )
              await Bun.write(path, JSON.stringify({ ...data, tokens }))
            }
            result = await Bun.file(path).json()
          }
          const status = scoreLiterature(input, study.refs, result.findings)
          console.log(topic, index, method, input.length, status, result.tokens)
          rows.push({
            topic,
            index,
            method,
            input: input.map((n) => n.path),
            status,
            tokens: result.tokens,
            digest,
          })
        })
      }
  async function run() {
    while (jobs.length) await jobs.shift()()
  }
  await Promise.all([run(), run(), run()])
  rows.sort(
    (a, b) =>
      a.topic - b.topic ||
      a.index - b.index ||
      a.method.localeCompare(b.method),
  )
  await Bun.write(
    import.meta.dir + '/docs/literature-results.json',
    JSON.stringify({ model, studies, rows }, null, 2),
  )
}
