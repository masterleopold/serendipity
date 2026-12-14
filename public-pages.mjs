import { writeFileSync } from 'node:fs'
import { demoTemplate } from './replay.mjs'
import { examples } from './app.mjs'
import { replayInbox, replayOrders, replayDelta, replayMirror } from './inbox-study.mjs'
import { replayPapers, replayLinks, trialStudies } from './paper-study.mjs'
import { replayImpact } from './impact-study.mjs'
import { replayChanges } from './reconsider-study.mjs'
import { maxHypotheses } from './serendipity.mjs'
import { responseLimit, responseMinutes } from './subq.mjs'

const pages = {
  methodology: 'replay.html',
  study: 'second-chances.html',
  atlas: 'discovery-atlas.html',
  challenge: 'before-the-question.html',
  between: 'between-releases.html',
  deadline: 'deadline.html',
  'silent-change': 'silent-change.html',
  'four-modes': 'four-modes-ja.html',
}

function publicExamples() {
  const samples = Object.fromEntries(
    Object.entries(examples).map(([key, example]) => [key, example.notes]),
  )
  // Local examples collect the whole directory. Only the four published notes belong on the web.
  const approved = ['interviews.txt', 'losses.txt', 'operations.txt', 'sales.txt']
  samples.business = samples.business.filter(note => approved.includes(note.path))
  if (samples.business.length !== approved.length) throw Error('Missing public business sample')
  return {
    patentTopics: true,
    feedback: true,
    evolution: true,
    archiveStudy: true,
    spreadClaims: true,
    samples,
    // The public form requests the visitor's credentials. Never inspect the builder's account.
    connected: true,
    managed: true,
    responseLimitMs: responseLimit,
    responseMinutes,
    explicitFetchDeadline: true,
    recovery: true,
    answerLanguages: ['en', 'ja'],
    maxHypotheses,
    compactPlanning: true,
  }
}

export function hostedRoute(route) {
  return route.replaceAll('/?demo=', '/app?demo=')
    .replaceAll('/?benchmark', '/benchmark')
    .replaceAll('/demo#', '/methodology#')
    .replaceAll("online ? '/'", "online ? '/app'")
}

function publicReplay(html, fonts) {
  html = html
    .replace('<a hidden class="backLink"', '<a class="backLink"')
    .replace("routes.workspace : online ? '/'", "routes.workspace : online ? '/app'")
    .replaceAll('/?demo=', '/app?demo=')
    .replace('Run <code>bun app.mjs</code> in the project folder. At the printed address, open <code>/app?demo=chances</code>. ', '')
    .replace('<p id="sample-link" hidden>', '<p id="sample-link">')
  // Four Modes ships with a hash-based policy. Keep its script intact.
  if (!html.includes('http-equiv="Content-Security-Policy"')) {
    const policy = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
    html = html.replace('<meta charset="utf-8">', `$&<meta http-equiv="Content-Security-Policy" content="${policy}">`)
  }
  // Preserve each benchmark's own navigation and the signed offline script.
  if (/<body>\s*<header>/.test(html)) {
    const {css}=demoTemplate()
    const tokens=css.match(/:root\s*\{[^}]+\}/)[0]
    const field=css.slice(css.indexOf('.dotWave {'),css.indexOf('#welcome h1 {',css.indexOf('.dotWave {')))
    const badge=css.match(/:is\(\.landing,\.replayPage\) header strong::after\s*\{[^}]+\}/)[0]
    const theme=`${tokens}
      html {background:var(--canvas)}
      body {background:transparent;color:var(--ink);min-height:100svh;padding-top:0}
      body::before {display:none}
      ${field}
      .dotWave {--dot-shade:radial-gradient(ellipse at 50% 30%,#0002 20%,#0006 63%,#000b)}
      @media(prefers-reduced-motion:no-preference){.dotWave::before{animation:var(--dot-motion)}}
      body > header {display:flex;align-items:center;flex-wrap:wrap;gap:var(--sm);padding-block:var(--sm);border:0}
      body > header :is(a,button) {color:var(--control-ink)}
      body > header .wordmark {margin-right:auto;padding:0;border:0;background:none;box-shadow:none;backdrop-filter:none;color:var(--ink);text-decoration:none}
      body > header .wordmark strong {font:var(--logo);letter-spacing:var(--tight)}
      ${badge.replace(':is(.landing,.replayPage) header','body > header .wordmark')}
      @media(max-width:36rem){body > header .wordmark strong {font-size:var(--gap)}body > header .wordmark strong::after{display:none}}
    `
    html=html.replace(/<header><(strong|b)>Serendipity<\/\1>/,'<div class="dotWave" aria-hidden="true"></div><header><a class="wordmark" href="/"><strong>Serendipity</strong></a>')
      .replace('</style>',theme+'</style>')
  }
  if (!fonts) return html
  const legacy = html.includes('--sans:') ? '' :
    'body,h1,h2,h3,button,input,textarea,select,summary{font-family:"TT Norms Pro","Hiragino Sans",sans-serif}'
  return html
    .replace("default-src 'none'; style-src", "default-src 'none'; font-src 'self'; style-src")
    .replace('</style>', fonts + legacy + '</style>')
}

export async function writePages(out, fonts) {
  const rewrites = []
  function write(name, ext, body) {
    const source = '/' + name
    const destination = source + ext
    writeFileSync(out + destination, body, { flag: 'wx' })
    rewrites.push({ source, destination })
  }
  const doc = file => Bun.file(import.meta.dir + '/docs/' + file)
  for (const [route, file] of Object.entries(pages)) {
    write(route, '.html', publicReplay(await doc(file).text(), fonts))
  }
  for (const route of ['working-archive', 'linkage-runs', 'decision-runs', 'evidence-runs']) {
    write(route, '.json', await doc(route + '.json').text())
  }
  const fixture = (route, data) => write(route, '.json', JSON.stringify(data))
  fixture('examples', publicExamples())
  fixture('inbox-example', {
    results: replayInbox()[0].scores,
    orders: replayOrders(),
    delta: replayDelta(),
    mirror: replayMirror(),
  })
  const periods = trialStudies()
  for (const entry of periods.visualizations || []) {
    if (entry.route) entry.route = hostedRoute(entry.route)
  }
  fixture('period-example', periods)
  fixture('trial-example', replayLinks())
  fixture('paper-example', replayPapers())
  fixture('impact-example', await replayImpact())
  fixture('decision-example', await replayChanges())
  return rewrites
}
