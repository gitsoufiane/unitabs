import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlKey } from '../src/normalize.js';

const same = (a, b, opts) => assert.equal(urlKey(a, opts), urlKey(b, opts), `${a} vs ${b}`);
const differ = (a, b, opts) => assert.notEqual(urlKey(a, opts), urlKey(b, opts), `${a} vs ${b}`);

test('scheme, www, host case, default port and trailing slash do not matter', () => {
  same('http://Example.com/a/', 'https://www.example.com/a');
  same('https://example.com:443/a', 'https://example.com/a');
  same('https://example.com/', 'https://example.com');
});

test('tracking params are dropped and query order does not matter', () => {
  same('https://e.com/p?b=2&a=1&utm_source=x&fbclid=y', 'https://e.com/p?a=1&b=2');
  same('https://e.com/p?UTM_Medium=x&gclid=1', 'https://e.com/p');
  differ('https://e.com/p?a=1', 'https://e.com/p?a=2');
});

test('path case and non-default port matter', () => {
  differ('https://e.com/A', 'https://e.com/a');
  differ('https://e.com:8443/a', 'https://e.com/a');
});

test('fragment is kept by default and dropped with ignoreFragment', () => {
  differ('https://mail.google.com/#inbox', 'https://mail.google.com/#sent');
  same('https://e.com/a#', 'https://e.com/a');
  same('https://e.com/a#x', 'https://e.com/a#y', { ignoreFragment: true });
});

test('skipped URLs return null', () => {
  for (const u of ['chrome://newtab/', 'about:blank', 'file:///tmp/a', 'chrome-extension://abc/x.html',
    'view-source:https://e.com', 'http://localhost:3000/', 'http://127.0.0.1/', 'not a url', '']) {
    assert.equal(urlKey(u), null, u);
  }
});

test('allow list skips the domain and its subdomains only', () => {
  const opts = { ignoreFragment: false, allowList: ['google.com', ' '] };
  assert.equal(urlKey('https://meet.google.com/abc', opts), null);
  assert.equal(urlKey('https://www.google.com/', opts), null);
  assert.notEqual(urlKey('https://notgoogle.com/', opts), null);
});
