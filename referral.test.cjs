const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')

const script = new vm.Script(readFileSync('assets/referral.js', 'utf8'))
const destinations = ['index.html', 'bundle.html', 'license-kit/index.html', 'leaving-lemon-squeezy.html']
  .flatMap(page => [...readFileSync(page, 'utf8').matchAll(/href="(https:\/\/go\.saneapps\.com\/buy\/[^"]+)"/g)].map(m => m[1]))

function anchor(href) {
  const attrs = { href, rel: 'external' }
  return { tagName: 'A', nodeType: 1, attrs, getAttribute: k => attrs[k], setAttribute: (k, v) => { attrs[k] = v } }
}

function visit(search, storage = new Map(), cookie = '') {
  let observe
  const links = destinations.map(anchor)
  const document = { cookie, readyState: 'complete', querySelectorAll: () => links }
  script.runInNewContext({
    URL, URLSearchParams, window: { location: { search, origin: 'https://saneapps.com' } }, document,
    localStorage: {
      getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k)
    },
    MutationObserver: class {
      constructor(fn) { observe = fn }
      observe() {}
    }
  }, { timeout: 1000 })
  return { links, add(href) {
    const link = anchor(href)
    observe([{ type: 'childList', addedNodes: [link] }])
    return link.attrs
  } }
}

test('a first visit keeps the default and marks checkout links even without storage', () => {
  assert.ok(destinations.length >= 12)
  const { links } = visit('')
  links.forEach(({ attrs }, i) => {
    assert.equal(attrs.href, destinations[i])
    for (const rel of ['nofollow', 'sponsored', 'noopener', 'external']) assert.ok(attrs.rel.split(/\s+/).includes(rel), rel)
  })
})

test('visitor ref wins over page defaults, survives navigation and applies to later links', () => {
  const storage = new Map()
  for (const query of ['?ref=Alice%2BBob&utm_source=two+words', '?ref=', '']) {
    const { links, add } = visit(query, storage)
    for (const { attrs } of links) {
      const params = new URL(attrs.href).searchParams
      assert.deepEqual(params.getAll('ref'), ['Alice+Bob'])
      assert.equal(params.get('utm_source'), 'two words')
    }
    const url = new URL(add('https://go.saneapps.com/buy/bundle?x=1#start').href)
    assert.equal(url.searchParams.get('ref'), 'Alice+Bob')
    assert.equal(url.searchParams.get('x'), '1')
    assert.equal(url.hash, '#start')
    assert.equal(new URL(add('https://apps.apple.com/app/id123').href).searchParams.get('ct'), 'Alice+Bob')
    assert.equal(add('https://saneclip.com').rel, 'external')
  }
  const changed = visit('?ref=latest', storage)
  assert.equal(new URL(changed.links[0].attrs.href).searchParams.get('ref'), 'latest')
})

test('a referral still works on the current page when storage is disabled', () => {
  const denied = { get() { throw Error('denied') }, set() { throw Error('denied') } }
  const { links } = visit('?ref=daytrip', denied)
  assert.equal(new URL(links[0].attrs.href).searchParams.get('ref'), 'daytrip')
})

test('malformed cookies leave links usable', () => {
  const { add } = visit('', new Map(), 'saneapps_ref=%')
  assert.match(add('https://go.saneapps.com/buy/bundle').rel, /nofollow/)
})

test('checkout labels yield to visitors but explicit partner codes survive', () => {
  const { add } = visit('?ref=visitor')
  const partner = 'https://go.saneapps.com/buy/bundle?ref=partner'
  assert.equal(add(partner).href, partner)
  assert.equal(add('https://apps.apple.com/app/id123?ct=partner&mt=12').href,
    'https://apps.apple.com/app/id123?ct=partner&mt=12')
})

test('expired referrals disappear and a current cookie works without local storage', () => {
  const storage = new Map([['saneapps_referral', JSON.stringify({ ref: 'old', expires: 1 })]])
  assert.equal(visit('', storage).links[0].attrs.href, destinations[0])
  assert.equal(storage.size, 0)
  const { links } = visit('', storage, 'saneapps_ref=from%20cookie')
  assert.equal(new URL(links[0].attrs.href).searchParams.get('ref'), 'from cookie')
})
