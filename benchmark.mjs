import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
const folder = '.benchmark'
mkdirSync(folder, { recursive: true })
const clues = {
  7: 'The island library suspended digital lending on route Cedar because the ferry has no network. Tablets remain available.',
  503: 'The mountain school now uses Kestrel readers to transfer encrypted book bundles by USB. They work offline for seven days.',
  814: 'Cedar fleet policy forbids removable media on passenger tablets. Only the dockside kiosk may import USB files and sync them over local Wi-Fi.',
  995: 'Library inventory confirms all Cedar tablets shipped with Kestrel readers and local wireless sync enabled.',
}
for (let i = 0; i < 1000; i++) {
  const id = String(i).padStart(3, '0')
  const item = [
    'roof tiles',
    'desk lamps',
    'folding chairs',
    'display boards',
    'plant pots',
  ][i % 5]
  const text =
    clues[i] ??
    'Depot ' +
      id +
      ' counted ' +
      (((i * 37) % 113) + 1) +
      ' ' +
      item +
      '. The physical count matched the register. Inspection completed on schedule. No repairs requested.'
  const file = folder + '/' + id + '.txt'
  if (existsSync(file) && readFileSync(file, 'utf8') === text) continue
  writeFileSync(file, text, { flag: 'wx' })
}

for (const path of process.argv.slice(2)) {
  const report = readFileSync(path, 'utf8')
  const hits = new Set()
  for (const [, id, quote] of report.matchAll(
    /^  [−+] (\d{3})\.txt:1  “(.+)”$/gm,
  )) {
    if (clues[Number(id)]?.includes(quote)) hits.add(Number(id))
  }
  const missing = Object.keys(clues).filter((id) => !hits.has(Number(id)))
  console.log(
    path,
    hits.size + '/4 cited. Missing:',
    missing.join(', ') || 'none',
  )
}
