import test from 'node:test'
import assert from 'node:assert/strict'
import { schools, sources, matches } from '../src/catalog.js'
test('filters combine program, city and province',()=>{
  assert.deepEqual(schools.filter(s=>matches(s,'AI Toronto','Ontario')).map(s=>s.slug),['centennial'])
  assert.deepEqual(schools.filter(s=>matches(s,'software TORONTO','Ontario')).map(s=>s.slug),['centennial'])
  assert.equal(schools.filter(s=>matches(s,'montreal','Quebec')).length,1)
  assert.equal(schools.filter(s=>matches(s,'','')).length,4)
})
test('assistant links stay on official domains',()=>{
  for (const [title,body,url] of sources) {
    assert.ok(title && body)
    assert.match(url,/^https:\/\/(www\.)?(centennialcollege|you\.ubc|uwaterloo|mcgill|canada|educanada)\.ca\//)
  }
})
