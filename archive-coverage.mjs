import { compareInput, comparisonCsv } from './vault.mjs'
import { readFileSync } from 'node:fs'

export const revision = 'fdd929a15027c564ee31691f773d47509f6c6cb7'
const ranges = [
  [
    [18, 19],
    [1059, 1060],
  ],
  [
    [18, 20],
    [47, 50],
    [61, 63],
  ],
  [
    [14, 15],
    [22, 23],
    [20, 21],
    [18, 19],
  ],
]
const methods = ['full', 'keyword', 'tfidf', 'digest']
const names = ['Archive', 'Keyword', 'TF-IDF', 'Opening']
const titles = ['Lazy imports', 'Annotations', 'Pattern matching']
const escape = Bun.escapeHTML

export function measureArchive(docs, cases, questions, controls = methods) {
  const notes = docs.map((d) => ({
    path: 'pep-' + String(d.id).padStart(4, '0') + '.rst',
    text: d.text,
  }))
  return cases.map((ids, i) => {
    const inputs = controls.map((m) =>
      m === 'full' ? notes : compareInput(notes, questions[i], m),
    )
    const passages = ids.map((id, j) => {
      const note = notes[docs.findIndex((d) => d.id === id)]
      const [start, end] = ranges[i][j]
      const raw = readFileSync('.lab/peps/' + note.path, 'utf8')
      const quote = raw
        .split('\n')
        .slice(start - 1, end)
        .join('\n')
      if (
        !quote.trim() ||
        !note.text.includes(quote) ||
        note.text.indexOf(quote) !== note.text.lastIndexOf(quote)
      )
        throw Error('Reference mismatch in ' + note.path)
      const states = inputs.map((input) => {
        const entry = input.find((d) => d.path === note.path)
        if (!entry) return 'File omitted'
        return entry.text.includes(quote) ? 'Present' : 'Outside excerpt'
      })
      return { id, start, end, quote, states, path: note.path }
    })
    return {
      title: titles[i],
      question: questions[i],
      passages,
      bytes: inputs.map((input) =>
        input.reduce((size, n) => size + Buffer.byteLength(n.text), 0),
      ),
    }
  })
}

export function querySets(original) {
  return [
    { name: 'Original', questions: original },
    {
      name: 'Plain language',
      questions: [
        'How can Python start faster by loading modules only when needed?',
        'How can type hints refer to names defined later without breaking execution?',
        'How can Python choose a branch based on the shape of a value?',
      ],
    },
    {
      name: 'Technical terms',
      questions: [
        'explicit lazy imports and deferred module execution',
        'postponed annotation evaluation using descriptors',
        'switch case and structural pattern matching specification rationale',
      ],
    },
  ]
}

export function archiveRows(sets) {
  const rows = [
    [
      'Revision',
      'Query set',
      'Topic',
      'Query',
      'PEP',
      'First line',
      'Last line',
      'Reference passage',
      'Method',
      'Input bytes for topic',
      'State',
    ],
  ]
  for (const set of sets) {
    for (const topic of set.results) {
      for (const p of topic.passages) {
        names.forEach((method, m) => {
          rows.push(
            [
              revision,
              set.name,
              topic.title,
              topic.question,
              p.id,
              p.start,
              p.end,
              p.quote,
              method,
              topic.bytes[m],
              p.states[m],
            ].map(String),
          )
        })
      }
    }
  }
  return rows
}

export function archivePanel(sets, story = '') {
  const results = sets[0].results
  const observations = archiveRows(sets)
  const csv = Buffer.from(comparisonCsv(observations)).toString('base64')
  const variants = (render) =>
    sets
      .map(
        (set, i) =>
          `<span data-set="${i}"${i ? ' hidden' : ''}>${render(set.results, i)}</span>`,
      )
      .join('')
  const controls = sets
    .map(
      (set, i) =>
        `<button type="button" data-query="${i}" aria-pressed="${i === 0}">${escape(set.name)}</button>`,
    )
    .join('')
  const summary = names
    .map((name, m) => {
      const scores = sets.map(
        (set) =>
          set.results
            .flatMap((r) => r.passages)
            .filter((p) => p.states[m] === 'Present').length,
      )
      const total = results.flatMap((r) => r.passages).length
      const bars = variants((rows, i) => {
        const hits = scores[i]
        const files = rows
          .flatMap((r) => r.passages)
          .filter((p) => p.states[m] !== 'File omitted').length
        const kb = Math.round(
          rows.reduce((n, r) => n + r.bytes[m], 0) / rows.length / 1000,
        )
        return `<b>${name} · ${hits} / ${total}</b><progress aria-label="${name}" value="${hits}" max="${total}"></progress><small>Reference files · ${files} / ${total}<br>${kb.toLocaleString('en-US')} kB per topic on average</small>`
      })
      const range =
        Math.min(...scores) === Math.max(...scores)
          ? 'Same count in all sets'
          : 'Range across sets · ' +
            Math.min(...scores) +
            '–' +
            Math.max(...scores)
      return `<div>${bars}<br><small>${range}</small></div>`
    })
    .join('')
  const cards = results
    .map(
      (r, i) =>
        `<article><h2>${r.title}</h2><p>Query · ${variants((rows) => escape(rows[i].question))}</p>${r.passages
          .map((p, j) => {
            const url =
              'https://github.com/python/peps/blob/' +
              revision +
              '/peps/' +
              p.path +
              '#L' +
              p.start +
              '-L' +
              p.end
            const states = variants((rows) =>
              names
                .map((name, m) => {
                  const state = rows[i].passages[j].states[m]
                  const change =
                    state === p.states[m] ? '' : ' (was ' + p.states[m] + ')'
                  return `<small>${name} · <b data-state="${state}">${state}</b>${change}</small>`
                })
                .join('<br>'),
            )
            return `<details><summary>PEP ${p.id} · lines ${p.start}–${p.end}</summary><blockquote>${escape(p.quote)}</blockquote><a href="${url}" target="_blank" rel="noopener noreferrer">Inspect pinned source</a></details><p>${states}</p>`
          })
          .join('')}</article>`,
    )
    .join('')
  return `<!--coverage-start-->${story}<style>
  #coverage{display:none}#coverage:target{display:block}#coverage:target~:not(script){display:none}
  #coverage progress{display:block;width:100%;height:var(--bar);accent-color:var(--accent);margin:var(--pad) 0}
  #coverage b[data-state]:not([data-state="Present"]){color:var(--signal)}
  #coverage blockquote{white-space:pre-wrap}
  </style><div id="coverage">
  <a href="#story">Explore the discovery story →</a><h1>Which clues survived retrieval?</h1>
  <p>729 Python proposals · 3 topics · 9 hand-picked passages. Switch the wording of each query to see which passages remain available. Changes are relative to the original queries.</p>
  <nav aria-label="Query wording">${controls}</nav>
  <section aria-live="polite">${summary}</section>
  <p><a download="serendipity-archive.csv" href="data:text/csv;base64,${csv}">Download all ${observations.length - 1} observations as CSV</a></p>
  <aside>Input coverage only. These bars measure text available before inference. The separate Savant study below reports citations from actual responses. File counts show how many target documents were selected. The bars count exact passages retained. Each control uses much less text.</aside>
  <section>${cards}</section>
  <details><summary>Methods and limits</summary><p>Each topic uses its displayed query. The wording sets are illustrative, not random samples. All sets share the same reference passages. Archive and Opening ignore the query. Keyword and TF-IDF keep one 1,200-character window per file for up to eight files. Opening takes the first 1,200 characters of every file. A hit requires every character of the selected lines in the same file. Sizes measure UTF-8 text only. Contact lines are removed before retrieval. These selected examples do not establish answer accuracy. The switch proposal and pattern matching illustrate related ideas, without implying direct succession.</p>
  <p>Reproduce with <code>bun study.mjs coverage</code> after preparing the pinned archive. Python Enhancement Proposals by their respective authors · <a href="https://github.com/python/peps/tree/${revision}">${revision}</a>.</p></details>
  <footer><a href="#">View the separate Savant study</a> · Different retrieval settings and document-level scoring</footer>
  <script>
  for (const button of document.querySelectorAll('#coverage [data-query]')) {
    button.addEventListener('click', () => {
      for (const option of document.querySelectorAll('#coverage [data-query]'))
        option.setAttribute('aria-pressed', String(button === option))
      for (const span of document.querySelectorAll('#coverage [data-set]'))
        span.hidden = span.dataset.set !== button.dataset.query
    })
  }
  </script>
  </div><a href="#coverage">Inspect passage coverage across 729 public documents</a><!--coverage-end-->`
}

export function withCoverage(html, panel) {
  const base = html.replace(
    /<!--coverage-start-->[\s\S]*?<!--coverage-end-->/,
    '',
  )
  if (!base.includes('</header>')) throw Error('Study header missing')
  return base.replace('</header>', () => '</header>' + panel)
}
