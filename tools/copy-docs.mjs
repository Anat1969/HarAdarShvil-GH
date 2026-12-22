// Copies the deposited plan documents from the repository root into public/docs/plan under plain names,
// so the sources page can open each original. The originals are only read, never changed. The copies are not committed.
import { readdirSync, statSync, copyFileSync, mkdirSync } from 'node:fs'
const BY_NAME = { 'הוראות.pdf': 'horaot.pdf', 'תשריט.pdf': 'tasrit.pdf', 'מסמך_חלק_1.pdf': 'env-1.pdf', 'מסמך_חלק_2.pdf': 'env-2.pdf', 'מסמך_חלק_3.pdf': 'env-3.pdf', 'החלטת ועדה.pdf': 'council-protocol.pdf' }
// four appendices were uploaded with a file name in a broken encoding; they are recognised by their exact size
const BY_SIZE = { 3104428: 'trees-appendix.pdf', 3334516: 'trees-survey.pdf', 6046404: 'drainage-booklet.pdf', 1426733: 'drainage-drawing.pdf' }
mkdirSync('public/docs/plan', { recursive: true })
let n = 0
for (const f of readdirSync('.')) {
  if (!f.endsWith('.pdf')) continue
  const to = BY_NAME[f] ?? BY_SIZE[statSync(f).size]
  if (!to) { console.warn('copy-docs: no target for', f); continue }
  copyFileSync(f, 'public/docs/plan/' + to); n++
}
console.log(`copy-docs: ${n} of 10 plan documents copied`)
if (n !== 10) process.exit(1)
