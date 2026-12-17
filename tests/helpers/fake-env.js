'use strict';
// Attrappen fuer Browser-Umgebung (localStorage, fetch, EventSource, Timer, location, document).
// Nur Node-Bordmittel. Nutzung:
//   const { createEnv } = require('./helpers/fake-env');
//   const env = createEnv({ protocol: 'http:' });
//   env.load('js/game-session.js');           // Pfad relativ zum Repo-Wurzelordner
//   env.ctx.gsCreateStorage(...)               // globale Funktionen des Skripts

const vm = require('vm');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..');

// ---- localStorage -------------------------------------------------------
function createLocalStorage() {
  const m = new Map();
  const ls = {
    getItem: k => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: k => { m.delete(String(k)); },
    clear: () => m.clear(),
    key: i => { const ks = [...m.keys()]; return i >= 0 && i < ks.length ? ks[i] : null; },
  };
  Object.defineProperty(ls, 'length', { get: () => m.size });
  return ls;
}

// ---- Timer mit virtueller Zeit -----------------------------------------
function createTimers() {
  let now = 0, seq = 0;
  const tasks = new Map(); // id -> {id, at, fn, every}
  const t = {
    now: () => now,
    pending: () => tasks.size,
    setTimeout(fn, ms) { const id = ++seq; tasks.set(id, { id, at: now + (ms || 0), fn, every: null }); return id; },
    setInterval(fn, ms) { const id = ++seq; const e = Math.max(1, ms || 1); tasks.set(id, { id, at: now + e, fn, every: e }); return id; },
    clear(id) { tasks.delete(id); },
    // Zeit vorspulen und faellige Timer in Reihenfolge ausfuehren
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const x of tasks.values()) if (x.at <= target && (!next || x.at < next.at || (x.at === next.at && x.id < next.id))) next = x;
        if (!next) break;
        now = next.at;
        if (next.every) next.at += next.every; else tasks.delete(next.id);
        next.fn();
      }
      now = target;
    },
  };
  return t;
}

// ---- fetch --------------------------------------------------------------
// env.fetch.on(method, muster, antwort)  muster: String (Teilstring der URL) oder RegExp
// antwort: {status, body, headers} | Funktion(call) -> antwort | {throw:true}
// Mehrere Handler pro Muster: der zuletzt registrierte gewinnt. method '*' = beliebig.
function createFetch() {
  const handlers = [];
  const calls = [];
  async function fake(url, opts) {
    opts = opts || {};
    const call = {
      url: String(url),
      method: String(opts.method || 'GET').toUpperCase(),
      body: opts.body === undefined ? null : opts.body,
      headers: opts.headers || {},
    };
    calls.push(call);
    for (let i = handlers.length - 1; i >= 0; i--) {
      const h = handlers[i];
      if (h.method !== '*' && h.method !== call.method) continue;
      const hit = h.pattern instanceof RegExp ? h.pattern.test(call.url) : call.url.includes(h.pattern);
      if (!hit) continue;
      let res = typeof h.response === 'function' ? h.response(call) : h.response;
      if (res && typeof res.then === 'function') res = await res;
      res = res || {};
      if (res.throw) throw new Error(typeof res.throw === 'string' ? res.throw : 'Netzwerkfehler (Attrappe)');
      const status = res.status === undefined ? 200 : res.status;
      const raw = res.body === undefined ? '' : res.body;
      const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: k => (res.headers || {})[k] || null },
        json: async () => JSON.parse(text),
        text: async () => text,
      };
    }
    throw new Error('fetch-Attrappe: kein Handler fuer ' + call.method + ' ' + call.url);
  }
  fake.on = (method, pattern, response) => { handlers.push({ method: String(method).toUpperCase(), pattern, response }); };
  fake.calls = calls;
  fake.reset = () => { handlers.length = 0; calls.length = 0; };
  fake.callsTo = (method, pattern) => calls.filter(c =>
    (method === '*' || c.method === String(method).toUpperCase()) &&
    (pattern instanceof RegExp ? pattern.test(c.url) : c.url.includes(pattern)));
  return fake;
}

// ---- EventSource --------------------------------------------------------
function createEventSourceClass(registry) {
  return class FakeEventSource {
    constructor(url) {
      this.url = String(url);
      this.closed = false;
      this.onmessage = null;
      this.onerror = null;
      this.onopen = null;
      this._listeners = {};
      registry.push(this);
    }
    addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
    removeEventListener(type, fn) { this._listeners[type] = (this._listeners[type] || []).filter(f => f !== fn); }
    close() { this.closed = true; }
    // Test-Hilfen
    emit(type, data) {
      if (this.closed) return;
      const ev = { type, data: typeof data === 'string' || data === undefined ? data : JSON.stringify(data) };
      if (type === 'message' && this.onmessage) this.onmessage(ev);
      if (type === 'error' && this.onerror) this.onerror(ev);
      if (type === 'open' && this.onopen) this.onopen(ev);
      (this._listeners[type] || []).forEach(fn => fn(ev));
    }
    emitMessage(data) { this.emit('message', data); }
    emitReconnect() { this.emit('reconnect', ''); }
    emitError() { this.emit('error'); }
  };
}

// ---- document (minimal) -------------------------------------------------
function createElementFake(id, doc) {
  const cls = new Set();
  const el = {
    id: id || '',
    innerHTML: '', textContent: '', value: '', className: '', title: '', disabled: false,
    style: { cssText: '' },
    dataset: {},
    children: [],
    attributes: {},
    classList: {
      add: (...c) => c.forEach(x => cls.add(x)),
      remove: (...c) => c.forEach(x => cls.delete(x)),
      toggle: (c, force) => { const on = force === undefined ? !cls.has(c) : !!force; if (on) cls.add(c); else cls.delete(c); return on; },
      contains: c => cls.has(c),
    },
    parentNode: null,
    appendChild(ch) { ch.parentNode = el; el.children.push(ch); return ch; },
    remove() {
      el.removed = true; el.parentNode = null;
      if (doc && el.id && doc._ids.get(el.id) === el) doc._ids.delete(el.id);   // wie echtes DOM: nicht mehr per ID auffindbar
    },
    setAttribute(k, v) { el.attributes[k] = String(v); },
    getAttribute(k) { return k in el.attributes ? el.attributes[k] : null; },
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
    // Minimal: nur Klassen-Selektor '.name' auf Elemente aus innerHTML (<tag class="… name …">Text</tag>);
    // textContent des Treffers lesen/schreiben veraendert el.innerHTML
    querySelector(sel) {
      const m = /^\.([\w-]+)$/.exec(sel);
      if (!m) return null;
      const re = new RegExp('(<(\\w+)[^>]*class="[^"]*\\b' + m[1] + '\\b[^"]*"[^>]*>)([^<]*)(</\\2>)');
      if (!re.test(el.innerHTML)) return null;
      return {
        get textContent() { return el.innerHTML.match(re)[3]; },
        set textContent(v) { el.innerHTML = el.innerHTML.replace(re, (a, o, t, x, c) => o + String(v) + c); },
      };
    },
    querySelectorAll() { return []; },
    focus() {},
  };
  return el;
}

function createDocument() {
  const byId = new Map();
  const doc = {
    // Element lazy anlegen, damit Tests Werte vorbelegen koennen (env.el('gs-code-input').value = 'AB12')
    getElementById(id) { if (!byId.has(id)) byId.set(id, createElementFake(id, doc)); return byId.get(id); },
    createElement(tag) { const e = createElementFake('', doc); e.tagName = String(tag).toUpperCase(); return e; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    body: createElementFake('body'),
    documentElement: createElementFake('html'),
    head: createElementFake('head'),
  };
  doc._ids = byId;
  // body.appendChild registriert Elemente mit id (wie echtes DOM: danach per getElementById auffindbar)
  const baseAppend = doc.body.appendChild;
  doc.body.appendChild = ch => { baseAppend(ch); if (ch.id) byId.set(ch.id, ch); return ch; };
  return doc;
}

// ---- Umgebung -----------------------------------------------------------
function createEnv(opts) {
  opts = opts || {};
  const protocol = opts.protocol || 'http:';
  const timers = createTimers();
  const fetchFake = createFetch();
  const esList = [];
  const localStorage = createLocalStorage();
  const document = createDocument();

  const location = {
    protocol,
    host: protocol === 'file:' ? '' : (opts.host || 'localhost:8080'),
    hostname: protocol === 'file:' ? '' : 'localhost',
    pathname: opts.pathname || (protocol === 'file:' ? '/C:/spiele/schiffeversenken/index.html' : '/spiele-test/schiffeversenken/index.html'),
    search: opts.search || '',
    hash: '',
    href: '',
    replaceCalls: [],
  };
  location.href = protocol + '//' + location.host + location.pathname + location.search;
  location.assign = u => { location.href = String(u); };

  const history = { replaceState: (s, t, u) => { history.last = u; } };

  const sandbox = {
    console,
    localStorage, sessionStorage: createLocalStorage(),
    fetch: fetchFake,
    EventSource: createEventSourceClass(esList),
    location, document, history,
    navigator: { userAgent: 'node-fake-env' },
    AbortSignal: { timeout: () => ({ aborted: false }) },
    setTimeout: (fn, ms) => timers.setTimeout(fn, ms),
    setInterval: (fn, ms) => timers.setInterval(fn, ms),
    clearTimeout: id => timers.clear(id),
    clearInterval: id => timers.clear(id),
    alert: () => {}, confirm: () => true, prompt: () => null,
    URLSearchParams,
    Promise,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  const ctx = vm.createContext(sandbox);

  const env = {
    ctx, localStorage, document, location, history,
    fetch: fetchFake, timers, eventSources: esList,
    // Browser-Skript im Kontext ausfuehren (Pfad relativ zum Repo oder absolut)
    load(file) {
      const p = path.isAbsolute(file) ? file : path.join(REPO, file);
      return vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
    },
    run(code) { return vm.runInContext(code, ctx); },
    el: id => document.getElementById(id),
    // Wartet, bis ausstehende Promise-Ketten abgearbeitet sind
    async flush(n) { for (let i = 0; i < (n || 10); i++) await new Promise(r => setImmediate(r)); },
    // Zeit vorspulen und danach Promises abarbeiten
    async advance(ms) { timers.advance(ms); await env.flush(); },
    lastEventSource: () => esList[esList.length - 1] || null,
  };
  return env;
}

module.exports = { createEnv, REPO };
