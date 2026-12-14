import {offlineExplorer} from './vault.mjs'

const quotes = [
  'Store/Morning log.md:12  “At **8 am** the pickup line was longer than the order line.”',
  'Sales/Orders.md:18  “| 8 am | Matcha latte | Average wait of six minutes |”',
  'Interviews/Commuters.md:7  “I left because I couldn’t tell if I would catch my train.”',
  'Store/Morning log.md:24  “On rainy mornings there were fewer orders and almost no queue.”',
  'Sales/Tasting.md:9  “Fourteen of twenty guests preferred the less sweet sample.”',
  'Interviews/Commuters.md:15  “I learned I could change the sweetness only after ordering.”',
  'Sales/Orders.md:27  “More than half of those ordering the standard recipe were returning customers.”',
  'Store/Preorders.md:6  “Four preorder customers joined the walk-in queue in half an hour.”',
]
const items = [
  ['Would a pickup estimate keep commuters in line?', 'Showing the expected pickup time before ordering could help commuters decide whether they have time for a matcha latte.', [1,2,3,-4],
    'The morning pickup queue coincides with a six-minute wait. One commuter described leaving because the wait was uncertain.',
    'The log covers weekday mornings. Rainy mornings had little congestion, so a sign might have less effect.',
    'On comparable weekdays, do fewer commuters leave when the pickup time is visible?'],
  ['Would a sweetness choice attract first-time buyers?', 'Offering a less sweet recipe on the menu may encourage first-time visitors to order.', [5,6,-7],
    'Tasting guests preferred less sugar, while a customer missed the option at the counter.',
    'The tasting included only twenty guests. Many returning customers still chose the standard recipe.',
    'Does the share of first-time visitors ordering a latte change with the new menu?'],
  ['Could a separate preorder shelf shorten the queue?', 'A marked pickup area could keep customers who have already paid from joining the order line.', [8,1,-4],
    'The pickup log and the observations of preorder customers describe the same morning rush.',
    'Preparation time could explain the delay. A new shelf would not speed up drink preparation.',
    'How do waits change for walk-ins and preorders separately?'],
]

export function sampleReport(css, language) {
  const ja = language === 'ja'
  const records = ja ? japaneseItems : items
  const profiles = records.map(([title,,,bridge,,question],i) => ({
    title, bridge, question, evidence:i===1?'Low':'Medium', impact:i===0?'High':'Medium',
    feasibility:i===2?'Medium':'High', originality:'Medium',
  }))
  const report = records.map(([,claim,refs,,assessment]) => [
    claim,
    ...refs.map(r => '  '+(r<0?'−':'+')+' '+(ja?japaneseQuotes:quotes)[Math.abs(r)-1]),
    'Assessment · '+assessment,
  ].join('\n')).join('\n\n')
  return offlineExplorer(css,ja?'分析結果サンプル｜抹茶カフェの店舗改善（架空のデータ）':'Sample report · Matcha café operations · Fictional data',report,profiles,false,[],[],language)
}
const japaneseQuotes = [
 '店舗/朝の観察.md:12  “**8時台**の行列は、注文口より受け取り口で長くなった。”',
 '販売/注文記録.md:18  “| 8時台 | 抹茶ラテ | 提供まで平均6分 |”',
 '接客/利用者の声.md:7  “電車に間に合うか分からず、並ぶのをやめました。”',
 '店舗/朝の観察.md:24  “雨の日は注文数が少なく、受け取り口で待つ人はほとんどいなかった。”',
 '販売/試飲会.md:9  “飲み比べた20人のうち14人が、甘さ控えめを選んだ。”',
 '接客/利用者の声.md:15  “甘さを変えられると知ったのは、注文した後でした。”',
 '販売/注文記録.md:27  “標準の甘さで注文した人のうち、半数以上がリピーターだった。”',
 '店舗/予約受取.md:6  “予約客が店頭の列に並び直す場面が、朝の30分間に4回あった。”'
]
const japaneseItems = [
 ['朝の注文離脱は、待ち時間の見えにくさが原因か','抹茶ラテの提供予定時刻を注文前に示すと、通勤客は電車に間に合うか判断でき、列を離れる人が減る可能性がある。',[1,2,3,-4],'受け取り口の混雑と、待ち時間が分からず注文を諦めたという声が重なっている。','観察は平日の朝に限られる。雨の日は混雑が少なく、表示による効果も小さい可能性がある。','同じ曜日と時間帯で、予定時刻の表示がある日とない日の離脱率に差は出るか？'],
 ['甘さの選択肢をメニューに載せると初回注文は増えるか','甘さを選べることをメニューで伝えると、初めて来た人が抹茶ラテを選びやすくなるかもしれない。',[5,6,-7],'試飲会では甘さ控えめが好まれたが、店頭では注文後に選択肢に気づく人がいた。','試飲会への参加者は20人。常連客には標準の甘さも支持されている。','メニューの変更後、初来店客が抹茶ラテを選ぶ割合はどう変わるか？'],
 ['予約客の受け取り場所を分けると混雑は減るか','予約専用の受け取り場所を設けると、店頭注文の列に並び直す人が減り、朝の混雑を緩和できる可能性がある。',[8,1,-4],'予約客が並び直した時間帯と、受け取り口に列ができる時間帯が一致した。','混雑の原因にはドリンクの調理時間も考えられる。予約客の動線だけで説明できるかは未確認。','受け取り場所を分けた後、予約客と店頭注文客の待ち時間はそれぞれどう変わるか？']
]
