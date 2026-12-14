import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({baseURL:'http://localhost:4173',viewport:{width:390,height:844}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/')
  await page.getByRole('heading',{name:/Your dreams start here/}).waitFor()
  await page.locator('#term').fill('montreal')
  await page.getByText('1 program',{exact:true}).waitFor()
  await page.locator('.school:visible .bookmark').click()
  await page.locator('#clear').click()
  await page.getByText('4 programs',{exact:true}).waitFor()
  await page.locator('#saved-only').click()
  await page.getByText('1 program',{exact:true}).waitFor()
  await page.reload()
  await page.locator('#saved-only').click()
  await page.getByText('1 program',{exact:true}).waitFor()
  await page.locator('#menu').click()
  await page.locator('nav a[href="/network/"]').click()
  await page.locator('#student-term').fill('Waterloo software engineering')
  await page.locator('.student-tile').first().getByText('University of Waterloo').waitFor()
  await page.locator('.student-tile').first().locator('[aria-haspopup=dialog]').click()
  await page.locator('dialog[open] a[href*="school=waterloo"]').click()
  await page.getByText('1 program',{exact:true}).waitFor()
  await page.locator('.launcher').click()
  await page.getByRole('button',{name:/How do I find housing/i}).click()
  await page.locator('.answers a').waitFor()
  await page.getByRole('button',{name:'Close assistant'}).click()
  for(const href of ['/','/network/','/guides/','/news/','/messages/','/account/','/dashboard/']){
    assert.equal((await page.goto(href)).status(),200)
    assert.ok(await page.locator('h1').isVisible())
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),href)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
