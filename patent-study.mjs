import { claimMap } from './claim-map.mjs'
import { compareInput } from './vault.mjs'
const ids =
  'US7469381B2 US7479949B2 US7657849B2 US7663607B2 US7844915B2 US7864163B2 US7917874B2 US8046721B2 US8059101B2 US8120586B2 US8390583B2 US8493336B2'.split(
    ' ',
  )
const baseline = [
  'dragging an unlock image on a touch screen',
  'scrolling beyond the edge of an electronic document and bouncing back',
  'swiping upward on a virtual keyboard',
]
const expected = ['0-2', '0-7', '1-0', '2-8']
const dir = import.meta.dir + '/.lab/claim-study/'
const notes = []
for (const id of ids) {
  const file = Bun.file(dir + id + '.txt')
  if (!(await file.exists())) {
    const res = await fetch('https://patents.google.com/patent/' + id + '/en')
    const html = await res.text()
    const text = html
      .split('id="CLM-00001"')[1]
      ?.split('id="CLM-00002"')[0]
      ?.replace(/^[^>]*>/, '')
      .replace(/<div[^>]*$/, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!res.ok || !text?.startsWith('1.') || text.length > 5000)
      throw Error(id)
    await Bun.write(file, text)
  }
  notes.push({ path: id, text: await Bun.file(file.name).text() })
}
const experiments = [
  baseline,
  [
    'moving a graphic to release a locked handset',
    'elastic rebound at content boundaries',
    'an upward stroke on simulated keys',
  ],
  [
    'スライドでロック解除',
    '文書の端を越えると跳ね返る',
    '仮想キーボードの上方向スワイプ',
  ],
  [
    '画面のロックを図形の移動で解除 display',
    '資料の端を超過した際の復帰 scroll',
    '仮想キー上で上向きに指を滑らせる touch',
  ],
  ['slide to unlock', 'rubber band scrolling', 'keyboard swipe up'],
  [
    'a movable sign that grants access',
    'snap back after overscrolling',
    'flicking towards the top on a soft keypad',
  ],
  [
    'unlock icon',
    'moving document past an edge then returning',
    'upward keyboard gesture',
  ],
  [
    'finger moves symbol to unlock',
    'document edge recovery',
    'upward virtual key stroke',
  ],
  [
    'changing lock state by dragging a displayed image',
    'restoring content to hide blank space beyond its edge',
    'upward swipe on displayed keys',
  ],
  [
    'unlock by moving a graphical object',
    'bouncing back after showing area beyond document',
    'vertical upward flick on a virtual keypad',
  ],
  [
    '解錠のための画像移動 screen',
    '画面外の余白が元に戻る document',
    '文字盤で上向きのジェスチャー keyboard',
  ],
  [
    'unlock by touch gesture moving graphic',
    'document scroll rebound',
    'up swipe on software keyboard',
  ],
]
const jobs = []
const cycleTests = [
  [
    'bottom bracket combining crank support with a folding pivot',
    'brake pad with regularly spaced grooves',
    'movable weather canopy for a child seat',
    'wireless display in a nonconductive insert in a carbon top tube',
  ],
  [
    'one part supports both pedalling axle and fold joint',
    'evenly separated recesses on a brake component',
    'retractable roof over a young passenger',
    'flush radio display housing integrated into the upper frame member',
  ],
  [
    'ペダル軸と折りたたみの支点を一体化',
    'ブレーキパッドの等間隔の溝',
    '自転車の子供用シートの可動式雨よけ',
    'カーボンフレームの非導電性の部材に無線表示器を収納',
  ],
  [
    'pivot crank shaft folding bicycle',
    'brake seat friction block grooves equal intervals',
    'Dachabschnitt Fahrradkindersitz Verstaulage Gebrauchslage',
    'carbon fiber top tube insert antenna display',
  ],
]

const summaries = []
const suite = process.argv.includes('--cycles') ? 'cycles' : 'claims'
const source =
  suite === 'cycles' ? await Bun.file(dir + 'cycle.json').json() : notes
const targets =
  suite === 'cycles'
    ? ['CN224810845U', 'CN224782236U', 'EP4840734A1', 'US20260374410A1']
    : null
const work = suite === 'cycles' ? cycleTests : experiments

for (const [index, elements] of work.entries()) {
  const notes = targets
    ? source
        .map((_, j) => source[(j + index * 9) % source.length])
        .map((x) => ({ path: x.id, text: x.text }))
    : source
  const wanted = targets
    ? targets.map((id, i) => i + '-' + notes.findIndex((x) => x.path === id))
    : expected
  if (wanted.some((x) => x.includes('--')))
    throw Error('Missing reference document')
  const digest = new Bun.CryptoHasher('sha256')
    .update(JSON.stringify({ notes, elements, expected: wanted }))
    .digest('hex')
  const selected = compareInput(notes, elements.join(' '), 'tfidf').map((n) =>
    notes.findIndex((x) => x.path === n.path),
  )
  for (const method of ['full', 'tfidf']) {
    const included = wanted.filter(
      (x) => method === 'full' || selected.includes(Number(x.split('-')[1])),
    ).length
    if (method === 'tfidf' && !selected.length) {
      summaries.push({
        index,
        method,
        included,
        hits: 0,
        skipped: 'no ranked input',
        evidence: wanted.map(() => null),
        input: [],
      })
      continue
    }
    jobs.push(async () => {
      const path = dir + digest + '-' + method + '.json'
      if (!(await Bun.file(path).exists())) {
        if (
          !process.argv.includes('--live') ||
          (index && !process.argv.includes('--extended'))
        )
          return
        if (
          Buffer.byteLength(JSON.stringify(notes)) > (targets ? 300000 : 20000)
        )
          throw Error('Unexpected input size')
        if (targets && !process.argv.includes('--extended')) return
        const result = await claimMap({
          notes,
          elements,
          method,
          approved: true,
        }, undefined, { originalProtocol: true })
        await Bun.write(path, JSON.stringify(result, null, 2))
      }
      const result = await Bun.file(path).json()
      const input = method === 'full' ? notes.map((_, i) => i) : selected
      if (JSON.stringify(input) !== JSON.stringify(result.ids))
        throw Error('Input order changed')
      for (const m of result.matches) {
        if (
          !input.includes(m.document) ||
          !m.quote?.trim() ||
          !notes[m.document].text.includes(m.quote)
        )
          throw Error('Unverified recorded quote')
      }
      const evidence = wanted.map((key) => {
        const match = result.matches.find(
          (m) => m.element + '-' + m.document === key,
        )
        return match?.quote ?? null
      })
      const pairs = result.matches.map((x) => x.element + '-' + x.document)
      summaries.push({
        index,
        method,
        included,
        hits: wanted.filter((x) => pairs.includes(x)).length,
        returned: pairs.length,
        excluded: result.excluded,
        tokens: result.tokens,
        ms: result.ms,
        digest,
        evidence,
        input: input.map((i) => notes[i].path),
      })
    })
  }
}
async function worker() {
  while (jobs.length) await jobs.shift()()
}
await Promise.all([worker(), worker(), worker()])
summaries.sort((a, b) => a.index - b.index || a.method.localeCompare(b.method))
if (process.argv.includes('--json'))
  console.log(
    JSON.stringify(
      {
        suite,
        documents: source.map((n) => n.id || n.path),
        queries: work,
        anchors: targets || expected,
        summaries,
      },
      null,
      2,
    ),
  )
else console.table(summaries.map(({ digest, ...row }) => row))
