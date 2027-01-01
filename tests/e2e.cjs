// Smoke test: every page renders its headline, nothing overflows sideways, and the objection is generated.
// Run: npm run build && npx vite preview --port 4173 & node tests/e2e.cjs
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://localhost:4173/'
const PAGES = [['open', '90 דירות'], ['sections', 'גבול התוכנית'], ['shade', 'מאבדים שעה'], ['wind', 'רוח'], ['traffic', 'נסיעות'], ['facilities', 'מתקנים הנדסיים'], ['alt', '64 יחידות דיור'], ['streets', 'גובלים בקו הכחול'], ['compare', 'יחידות דיור מול'], ['horaot', 'כסדרן במסמך'], ['objection', 'נימוקים'], ['reply', 'נקודה מול נקודה'], ['sources', 'רמות ידע'], ['model', 'מה רואים']]
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  let fail = 0
  // a build that is closed for building shows one notice on every page, and no page of the app; the full run needs a build made with VITE_LOCK=0
  {
    const p = await b.newPage(); await p.goto(BASE + '#/streets'); await p.waitForTimeout(1500)
    if (await p.locator('[data-locked]').count()) {
      let bad = 0
      for (const r of ['', 'open', 'streets', 'letters', 'objection', 'model']) {
        await p.goto(BASE + '#/' + r); await p.waitForTimeout(600)
        const t = await p.evaluate(() => document.body.innerText)
        const good = t.includes('חסום לצורכי בנייה') && !(await p.locator('header.bar, table, canvas').count())
        if (!good) bad++
        console.log(good ? 'ok  ' : 'FAIL', 'closed', r || 'cover')
      }
      await b.close(); process.exit(bad ? 1 : 0)
    }
    await p.close()
  }
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const p = await b.newPage({ viewport: vp })
    p.on('pageerror', e => { fail++; console.log('PAGE ERROR', e.message) })
    for (const [r, text] of PAGES) {
      await p.goto(BASE + '#/' + r); await p.waitForTimeout(r === 'model' ? 6000 : 1500)
      const body = await p.evaluate(() => document.body.innerText)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      const ok = body.includes(text) && over <= 1
      if (!ok) fail++
      console.log(ok ? 'ok  ' : 'FAIL', vp.width, r, over > 1 ? 'overflow ' + over : '')
    }
    await p.goto(BASE + '#/objection'); await p.waitForTimeout(1000)
    await p.fill('#f-name', 'בדיקה'); await p.waitForTimeout(400)
    const paper = await p.evaluate(() => document.querySelector('.paper').innerText)
    const ok = paper.includes('בדיקה') && paper.includes('214-3-30') && paper.includes('הסעדים המבוקשים')
    if (!ok) fail++
    console.log(ok ? 'ok  ' : 'FAIL', vp.width, 'objection document')
    // the personal letters of one marked house: its own figures, and no figure of another house
    await p.evaluate(() => localStorage.setItem('haradar.home', JSON.stringify('759960588'))); await p.reload(); await p.waitForTimeout(1200)
    for (const [chip, text] of [['מכתב אישי לבית', 'רמת הידע'], ['ירידת ערך', 'אינה חוות דעת']]) {
      await p.click(`button.chip:has-text("${chip}")`); await p.waitForTimeout(500)
      const t = await p.evaluate(() => document.querySelector('.paper').innerText)
      const good = t.includes(text) && t.includes('נוף הרים 61') && t.includes('14 מטר מגבול התכנית') && /\d+% לפחות/.test(t) && !t.includes('[')
      if (!good) fail++
      console.log(good ? 'ok  ' : 'FAIL', vp.width, chip)
    }
    // the download is a real Word file (a zip that holds word/document.xml), not an HTML page under another name
    {
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button.press:has-text("Word")')])
      const buf = require('fs').readFileSync(await dl.path())
      const good = buf[0] === 0x50 && buf[1] === 0x4b && buf.includes('word/document.xml')
      if (!good) fail++
      console.log(good ? 'ok  ' : 'FAIL', vp.width, 'word file')
    }
    // the letters of a family open with its phone number: without it the page shows no name
    await p.goto(BASE + '#/letters'); await p.waitForTimeout(700)
    {
      const t = await p.evaluate(() => document.querySelector('main').innerText)
      const good = t.includes('כניסה עם הטלפון והקוד') && !t.includes('מבוא הבוסתן')
      if (!good) fail++
      console.log(good ? 'ok  ' : 'FAIL', vp.width, 'letters page without the link')
    }
    await p.close()
  }
  await b.close()
  process.exit(fail ? 1 : 0)
})()
