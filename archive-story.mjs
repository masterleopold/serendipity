import { readFileSync } from 'node:fs'

const chapters = [
  {
    name: ['Imports', 'インポート'],
    title: [
      'Who decides when to load a module?',
      'モジュールをいつ読み込むか、誰が決める？',
    ],
    text: [
      'PEP 690 proposed transparent deferral. PEP 810 gives the programmer a visible choice for each import.',
      'PEP 690では、処理系が自動で読み込みを遅らせます。PEP 810では、プログラマーが個々のインポートに lazy を付けて選びます。',
    ],
    refs: [
      [690, 18, 19],
      [810, 1059, 1063],
    ],
    verdict: [
      'Supports the hypothesis. The later proposal explicitly contrasts its approach with PEP 690.',
      '仮説を支持します。PEP 810の著者は、旧案との違いを明記しています。',
    ],
  },
  {
    name: ['Annotations', '型注釈'],
    title: [
      'Was the earlier choice invisible?',
      '以前の方式では指定が不要だった？',
    ],
    text: [
      'PEP 563 already required a special import to opt in. PEP 649 describes a new way to evaluate annotations on demand.',
      'PEP 563の機能を使うには、特別なインポート文が必要でした。PEP 649は、必要な時点で注釈を評価する仕組みを提案しました。',
    ],
    refs: [
      [563, 120, 123],
      [649, 47, 50],
    ],
    verdict: [
      'A qualification. Opting in to a feature and controlling when it runs are different decisions.',
      'この例には留保が必要です。機能を有効にする指定と、評価する時点の指定は別の判断です。',
    ],
  },
  {
    name: ['Patterns', 'パターン照合'],
    title: [
      'Did explicit syntax arrive with match?',
      'match で初めて記法が明示された？',
    ],
    text: [
      'The rejected switch proposal already discussed a visible keyword. Compare its example with the later match grammar.',
      '却下された switch 案にもキーワードが登場します。旧案で問題点を示すために使われた例と、後の match の文法を比べてください。',
    ],
    refs: [
      [3103, 505, 511],
      [634, 71, 75],
    ],
    verdict: [
      'A counterexample to the broad claim. Both examples mark the operation. This comparison does not establish direct succession.',
      '「新しい案で初めて明示された」という説明には反例があります。両方の例にキーワードがあり、2案が直接の継承関係にあるとも断定できません。',
    ],
  },
]

export function storyPanel(extracts, revision) {
  const pair = ([en, ja]) =>
    `<span lang="en">${Bun.escapeHTML(en)}</span><span lang="ja">${Bun.escapeHTML(ja)}</span>`
  const cards = chapters
    .map((c, i) => {
      const sources = c.refs
        .map(([id, start, end]) => {
          const path = 'pep-' + String(id).padStart(4, '0') + '.rst'
          const lines = readFileSync('.lab/peps/' + path, 'utf8').split('\n')
          const quote = lines.slice(start - 1, end).join('\n')
          if (!quote.trim() || end > lines.length)
            throw Error('Missing passage in ' + path)
          const present = extracts.find((d) => d.id === id).text.includes(quote)
          const label = present
            ? ['In model input', 'モデル入力に収録']
            : ['Full passage absent from input', 'モデル入力には全文がない箇所']
          return `<article><a target="_blank" rel="noopener noreferrer" href="https://github.com/python/peps/blob/${revision}/peps/${path}#L${start}-L${end}">PEP ${id} · L${start}–${end} ↗</a><blockquote>${Bun.escapeHTML(quote)}</blockquote><small>${pair(label)}</small></article>`
        })
        .join('')
      return `<div data-chapter="${i}" ${i ? 'hidden' : ''}><h2>${pair(c.title)}</h2><p>${pair(c.text)}</p><section>${sources}</section>
      <div class="judgment"><p>${pair(['How does this evidence affect the claim?', 'この事例は仮説を支持しますか？'])}</p>
      ${[
        ['Supports', '支持する'],
        ['Unclear', '判断を保留'],
        ['Challenges', '反例になる'],
      ]
        .map(
          (label) =>
            '<button type="button" aria-pressed="false">' +
            pair(label) +
            '</button>',
        )
        .join(' ')}
      </div><details><summary>${pair(['Check the hypothesis', '仮説を検討する'])}</summary><p>${pair(c.verdict)}</p>
      <button type="button" data-next="${i + 1}">${pair(i === 2 ? ['Draw a conclusion', '結論を確かめる'] : ['Next case', '次の事例'])} →</button></details></div>`
    })
    .join('')
  return `<style>
  #story{display:none}#story:target{display:block}#story:target~:not(script){display:none}
  #story[lang=en] [lang=ja],#story[lang=ja] [lang=en]{display:none}
  #story blockquote{white-space:pre-wrap;font:var(--type);margin:var(--gap) 0}
  #story>header{padding-top:var(--pad)}
  #story .judgment{display:flex;flex-wrap:wrap;gap:var(--pad);margin:var(--gap) 0}
  #story .judgment p{flex-basis:100%;margin:0}
  #story details[open]{padding-bottom:var(--gap)}
  #story [data-chapter] article{display:flex;flex-direction:column;align-items:start}
  #story [data-chapter] article small{margin-top:auto}
  #story nav{margin:var(--gap) 0}#story h1{font:var(--head)}
  </style><div id="story" lang="en">
  <header><small>SUBQ SAVANT 1.4 · ${pair(['SAVED EXTRACTS RUN', '保存済みの抜粋分析'])}</small><button id="storyLanguage" type="button">日本語</button></header>
  <h1>${pair(['Three Python proposals. One design rule?', 'Pythonの3つの設計変更に、共通の理由はあるか？'])}</h1>
  <p>${pair(['Savant suggested that Python revisits implicit designs by making the operation explicit. Test that idea against the original proposals.', 'Savantは、暗黙の動作を明示することでPythonが過去の案を再検討した、という仮説を立てました。原文と照らし合わせてみましょう。'])}</p>
  <details><summary>${pair(['Original model hypothesis and proposed test · English', 'モデルの仮説と検証案を原文で読む（英語）'])}</summary><div id="modelText"></div></details>
  <small>${pair(['The following commentary and source selections are editorial. The model received extracts of 729 documents. The links open the full sources.', '以下の解説と原文の選定は編集者によるものです。モデルが読んだのは729資料の抜粋です。リンクから原資料を確認できます。'])}</small>
  <nav>${[...chapters.map((c) => c.name), ['Conclusion', '結論']].map((name, i) => `<button data-step="${i}" aria-pressed="${i === 0}">0${i + 1} · ${pair(name)}</button>`).join('')}</nav>
  <div aria-live="polite">${cards}
  <div data-chapter="3" hidden><h2>${pair(['Narrow the claim', '仮説の適用範囲を絞る'])}</h2>
  <p>${pair(['Imports provide the clearest support. The other two cases give us a better question for a stalled proposal. Which decision should the user control, and which should the system make?', '最も明確な裏付けはインポートの事例です。ほかの2例を踏まえると、保留中の企画を見直す際には、どの判断を利用者に委ね、どの判断をシステムに任せるかを問えます。'])}</p>
  <aside>${pair(['Next test: select new proposals before reading their outcomes. Check whether user control appears more often in accepted revisions than in rejected ones.', '次の検証では、採否を読む前に別の提案を選びます。利用者が選択できる仕組みを含む割合を、採用案と却下案で比較します。'])}</aside>
  <div id="decisions" hidden><h2>${pair(['Your judgments', 'あなたの判断'])}</h2>
  ${chapters.map((c) => '<p hidden>' + pair(c.name) + ' · <b></b></p>').join('')}
  <small>${pair(['Only in this tab until reload.', '判断は再読み込みまでこのタブだけに残ります。'])}</small></div>
  <p><a href="#coverage">${pair(['Compare retrieval methods', '入力方式を比較する'])} →</a></p></div></div>
  <footer><a id="openDigest" href="#digest">${pair(['Open the saved model report', '保存済みのモデル回答を開く'])}</a></footer></div>
  <script>
  {
    const story = document.getElementById('story')
    const language = document.getElementById('storyLanguage')
    function setLanguage(lang) {
      story.lang = lang === 'ja' ? 'ja' : 'en'
      language.textContent = story.lang === 'ja' ? 'English' : '日本語'
    }
    try { setLanguage(localStorage.getItem('serendipity-language')) } catch {}
    language.onclick = () => setLanguage(story.lang === 'ja' ? 'en' : 'ja')
    for (const button of story.querySelectorAll('[data-step],[data-next]')) button.onclick = () => {
      const step = button.dataset.step || button.dataset.next
      for (const panel of story.querySelectorAll('[data-chapter]')) panel.hidden = panel.dataset.chapter !== step
      for (const tab of story.querySelectorAll('[data-step]')) tab.setAttribute('aria-pressed',String(tab.dataset.step === step))
      if (button.dataset.next) story.querySelector('[data-step="'+step+'"]').focus()
    }
    for (const button of story.querySelectorAll('.judgment button')) button.onclick = () => {
      const panel = button.closest('[data-chapter]')
      for (const option of panel.querySelectorAll('.judgment button')) option.setAttribute('aria-pressed', String(option === button))
      const decisions = document.getElementById('decisions')
      const row = decisions.querySelectorAll('p')[panel.dataset.chapter]
      decisions.hidden = row.hidden = false
      row.querySelector('b').replaceChildren(...Array.from(button.children, child => child.cloneNode(true)))
      panel.querySelector('details').open = true
    }
    document.addEventListener('DOMContentLoaded', () => {
      const original = document.querySelector('#digest aside')
      if (original) document.getElementById('modelText').append(original.cloneNode(true))
    })
    document.getElementById('openDigest').onclick = () => document.querySelector('[data-mode="digest"]').click()
  }
  </script>`
}
