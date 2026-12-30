(() => {
  // node_modules/delegate-it/delegate.js
  var ledger = /* @__PURE__ */ new WeakMap();
  function editLedger(wanted, baseElement, callback, setup) {
    if (!wanted && !ledger.has(baseElement)) {
      return false;
    }
    const elementMap = ledger.get(baseElement) ?? /* @__PURE__ */ new WeakMap();
    ledger.set(baseElement, elementMap);
    const setups = elementMap.get(callback) ?? /* @__PURE__ */ new Set();
    elementMap.set(callback, setups);
    const existed = setups.has(setup);
    if (wanted) {
      setups.add(setup);
    } else {
      setups.delete(setup);
    }
    return existed && wanted;
  }
  function safeClosest(event, selector) {
    let target = event.target;
    if (target instanceof Text) {
      target = target.parentElement;
    }
    if (target instanceof Element && event.currentTarget instanceof Node) {
      const closest = target.closest(selector);
      if (closest && event.currentTarget.contains(closest)) {
        return closest;
      }
    }
  }
  function delegate(selector, type, callback, options = {}) {
    if (Array.isArray(type)) {
      for (const t2 of type) {
        delegate(selector, t2, callback, options);
      }
      return;
    }
    const singleType = type;
    const { signal, base = document } = options;
    if (signal?.aborted) {
      return;
    }
    const { once, ...nativeListenerOptions } = options;
    const baseElement = base instanceof Document ? base.documentElement : base;
    const capture = Boolean(typeof options === "object" ? options.capture : options);
    const listenerFunction = (event) => {
      const delegateTarget = safeClosest(event, String(selector));
      if (delegateTarget) {
        const delegateEvent = Object.assign(event, { delegateTarget });
        callback.call(baseElement, delegateEvent);
        if (once) {
          baseElement.removeEventListener(singleType, listenerFunction, nativeListenerOptions);
          editLedger(false, baseElement, callback, setup);
        }
      }
    };
    const setup = JSON.stringify({ selector, type: singleType, capture });
    const isAlreadyListening = editLedger(true, baseElement, callback, setup);
    if (!isAlreadyListening) {
      baseElement.addEventListener(singleType, listenerFunction, nativeListenerOptions);
    }
    signal?.addEventListener("abort", () => {
      editLedger(false, baseElement, callback, setup);
    });
  }
  var delegate_default = delegate;

  // node_modules/swup/dist/Swup.modern.js
  function i() {
    return i = Object.assign ? Object.assign.bind() : function(t2) {
      for (var e4 = 1; e4 < arguments.length; e4++) {
        var i3 = arguments[e4];
        for (var s3 in i3) ({}).hasOwnProperty.call(i3, s3) && (t2[s3] = i3[s3]);
      }
      return t2;
    }, i.apply(null, arguments);
  }
  var s = (t2, e4) => String(t2).toLowerCase().replace(/[\s/_.]+/g, "-").replace(/[^\w-]+/g, "").replace(/--+/g, "-").replace(/^-+|-+$/g, "") || e4 || "";
  var n = ({ hash: t2 } = {}) => window.location.pathname + window.location.search + (t2 ? window.location.hash : "");
  var o = (t2, e4 = {}) => {
    const s3 = i({ url: t2 = t2 || n({ hash: true }), random: Math.random(), source: "swup" }, e4);
    window.history.pushState(s3, "", t2);
  };
  var r = (t2 = null, e4 = {}) => {
    t2 = t2 || n({ hash: true });
    const s3 = i({}, window.history.state || {}, { url: t2, random: Math.random(), source: "swup" }, e4);
    window.history.replaceState(s3, "", t2);
  };
  var a = (e4, s3, n5, o4) => {
    const r5 = new AbortController();
    return o4 = i({}, o4, { signal: r5.signal }), delegate_default(e4, s3, n5, o4), { destroy: () => r5.abort() };
  };
  var l = class _l extends URL {
    constructor(t2, e4 = document.baseURI) {
      super(t2.toString(), e4), Object.setPrototypeOf(this, _l.prototype);
    }
    get url() {
      return this.pathname + this.search;
    }
    static fromElement(t2) {
      const e4 = t2.getAttribute("href") || t2.getAttribute("xlink:href") || "";
      return new _l(e4);
    }
    static fromUrl(t2) {
      return new _l(t2);
    }
  };
  var c = class extends Error {
    constructor(t2, e4) {
      super(t2), this.url = void 0, this.status = void 0, this.aborted = void 0, this.timedOut = void 0, this.name = "FetchError", this.url = e4.url, this.status = e4.status, this.aborted = e4.aborted || false, this.timedOut = e4.timedOut || false;
    }
  };
  async function u(t2, e4 = {}) {
    var s3;
    t2 = l.fromUrl(t2).url;
    const { visit: n5 = this.visit } = e4, o4 = i({}, this.options.requestHeaders, e4.headers), r5 = null != (s3 = e4.timeout) ? s3 : this.options.timeout, a3 = new AbortController(), { signal: h } = a3;
    e4 = i({}, e4, { headers: o4, signal: h });
    let u2, d2 = false, p2 = null;
    r5 && r5 > 0 && (p2 = setTimeout(() => {
      d2 = true, a3.abort("timeout");
    }, r5));
    try {
      u2 = await this.hooks.call("fetch:request", n5, { url: t2, options: e4 }, (t3, { url: e5, options: i3 }) => fetch(e5, i3)), p2 && clearTimeout(p2);
    } catch (e5) {
      if (d2) throw this.hooks.call("fetch:timeout", n5, { url: t2 }), new c(`Request timed out: ${t2}`, { url: t2, timedOut: d2 });
      if ("AbortError" === (null == e5 ? void 0 : e5.name) || h.aborted) throw new c(`Request aborted: ${t2}`, { url: t2, aborted: true });
      throw e5;
    }
    const { status: m2, url: w2 } = u2, g2 = await u2.text();
    if (500 === m2) throw this.hooks.call("fetch:error", n5, { status: m2, response: u2, url: w2 }), new c(`Server error: ${w2}`, { status: m2, url: w2 });
    if (!g2) throw new c(`Empty response: ${w2}`, { status: m2, url: w2 });
    const { url: f2 } = l.fromUrl(w2), v = { url: f2, html: g2 };
    return !n5.cache.write || e4.method && "GET" !== e4.method || t2 !== f2 || this.cache.set(v.url, v), v;
  }
  var d = class {
    constructor(t2) {
      this.swup = void 0, this.pages = /* @__PURE__ */ new Map(), this.swup = t2;
    }
    get size() {
      return this.pages.size;
    }
    get all() {
      const t2 = /* @__PURE__ */ new Map();
      return this.pages.forEach((e4, s3) => {
        t2.set(s3, i({}, e4));
      }), t2;
    }
    has(t2) {
      return this.pages.has(this.resolve(t2));
    }
    get(t2) {
      const e4 = this.pages.get(this.resolve(t2));
      return e4 ? i({}, e4) : e4;
    }
    set(t2, e4) {
      e4 = i({}, e4, { url: t2 = this.resolve(t2) }), this.pages.set(t2, e4), this.swup.hooks.callSync("cache:set", void 0, { page: e4 });
    }
    update(t2, e4) {
      t2 = this.resolve(t2);
      const s3 = i({}, this.get(t2), e4, { url: t2 });
      this.pages.set(t2, s3);
    }
    delete(t2) {
      this.pages.delete(this.resolve(t2));
    }
    clear() {
      this.pages.clear(), this.swup.hooks.callSync("cache:clear", void 0, void 0);
    }
    prune(t2) {
      this.pages.forEach((e4, i3) => {
        t2(i3, e4) && this.delete(i3);
      });
    }
    resolve(t2) {
      const { url: e4 } = l.fromUrl(t2);
      return this.swup.resolveUrl(e4);
    }
  };
  var p = (t2, e4 = document) => e4.querySelector(t2);
  var m = (t2, e4 = document) => Array.from(e4.querySelectorAll(t2));
  var w = () => new Promise((t2) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        t2();
      });
    });
  });
  function g(t2) {
    return !!t2 && ("object" == typeof t2 || "function" == typeof t2) && "function" == typeof t2.then;
  }
  function f(t2, e4 = []) {
    return new Promise((i3, s3) => {
      const n5 = t2(...e4);
      g(n5) ? n5.then(i3, s3) : i3(n5);
    });
  }
  function y(t2, e4) {
    const i3 = null == t2 ? void 0 : t2.closest(`[${e4}]`);
    return null != i3 && i3.hasAttribute(e4) ? (null == i3 ? void 0 : i3.getAttribute(e4)) || true : void 0;
  }
  var k = class {
    constructor(t2) {
      this.swup = void 0, this.swupClasses = ["to-", "is-changing", "is-rendering", "is-popstate", "is-animating", "is-leaving"], this.swup = t2;
    }
    get selectors() {
      const { scope: t2 } = this.swup.visit.animation;
      return "containers" === t2 ? this.swup.visit.containers : "html" === t2 ? ["html"] : Array.isArray(t2) ? t2 : [];
    }
    get selector() {
      return this.selectors.join(",");
    }
    get targets() {
      return this.selector.trim() ? m(this.selector) : [];
    }
    add(...t2) {
      this.targets.forEach((e4) => e4.classList.add(...t2));
    }
    remove(...t2) {
      this.targets.forEach((e4) => e4.classList.remove(...t2));
    }
    clear() {
      this.targets.forEach((t2) => {
        const e4 = t2.className.split(" ").filter((t3) => this.isSwupClass(t3));
        t2.classList.remove(...e4);
      });
    }
    isSwupClass(t2) {
      return this.swupClasses.some((e4) => t2.startsWith(e4));
    }
  };
  var b = class {
    constructor(t2, e4) {
      this.id = void 0, this.state = void 0, this.from = void 0, this.to = void 0, this.containers = void 0, this.animation = void 0, this.trigger = void 0, this.cache = void 0, this.history = void 0, this.scroll = void 0, this.meta = void 0;
      const { to: i3, from: s3, hash: n5, el: o4, event: r5 } = e4;
      this.id = Math.random(), this.state = 1, this.from = { url: null != s3 ? s3 : t2.location.url, hash: t2.location.hash }, this.to = { url: i3, hash: n5 }, this.containers = t2.options.containers, this.animation = { animate: true, wait: false, name: void 0, native: t2.options.native, scope: t2.options.animationScope, selector: t2.options.animationSelector }, this.trigger = { el: o4, event: r5 }, this.cache = { read: t2.options.cache, write: t2.options.cache }, this.history = { action: "push", popstate: false, direction: void 0 }, this.scroll = { reset: true, target: void 0 }, this.meta = {};
    }
    advance(t2) {
      this.state < t2 && (this.state = t2);
    }
    abort() {
      this.state = 8;
    }
    ignore() {
      this.state = 10;
    }
    get done() {
      return this.state >= 7;
    }
    get ignored() {
      return 10 === this.state;
    }
  };
  function S(t2) {
    return new b(this, t2);
  }
  var E = class {
    constructor(t2) {
      this.swup = void 0, this.registry = /* @__PURE__ */ new Map(), this.hooks = ["animation:out:start", "animation:out:await", "animation:out:end", "animation:in:start", "animation:in:await", "animation:in:end", "animation:skip", "cache:clear", "cache:set", "content:replace", "content:scroll", "enable", "disable", "fetch:request", "fetch:error", "fetch:timeout", "history:popstate", "link:click", "link:self", "link:anchor", "link:newtab", "page:load", "page:view", "scroll:top", "scroll:anchor", "visit:start", "visit:transition", "visit:abort", "visit:end", "visit:fail"], this.nextHookId = 0, this.swup = t2, this.init();
    }
    init() {
      this.hooks.forEach((t2) => this.create(t2));
    }
    create(t2) {
      this.registry.has(t2) || this.registry.set(t2, /* @__PURE__ */ new Map());
    }
    exists(t2) {
      return this.registry.has(t2);
    }
    get(t2) {
      const e4 = this.registry.get(t2);
      if (e4) return e4;
      console.error(`Unknown hook '${t2}'`);
    }
    clear() {
      this.registry.forEach((t2) => t2.clear());
    }
    on(t2, e4, s3 = {}) {
      const n5 = this.get(t2);
      if (!n5) return console.warn(`Hook '${t2}' not found.`), () => {
      };
      const o4 = i({}, s3, { id: ++this.nextHookId, hook: t2, handler: e4 });
      return n5.set(e4, o4), () => this.off(t2, e4);
    }
    before(t2, e4, s3 = {}) {
      return this.on(t2, e4, i({}, s3, { before: true }));
    }
    replace(t2, e4, s3 = {}) {
      return this.on(t2, e4, i({}, s3, { replace: true }));
    }
    once(t2, e4, s3 = {}) {
      return this.on(t2, e4, i({}, s3, { once: true }));
    }
    off(t2, e4) {
      const i3 = this.get(t2);
      i3 && e4 ? i3.delete(e4) || console.warn(`Handler for hook '${t2}' not found.`) : i3 && i3.clear();
    }
    async call(t2, e4, i3, s3) {
      const [n5, o4, r5] = this.parseCallArgs(t2, e4, i3, s3), { before: a3, handler: l5, after: h } = this.getHandlers(t2, r5);
      await this.run(a3, n5, o4);
      const [c2] = await this.run(l5, n5, o4, true);
      return await this.run(h, n5, o4), this.dispatchDomEvent(t2, n5, o4), c2;
    }
    callSync(t2, e4, i3, s3) {
      const [n5, o4, r5] = this.parseCallArgs(t2, e4, i3, s3), { before: a3, handler: l5, after: h } = this.getHandlers(t2, r5);
      this.runSync(a3, n5, o4);
      const [c2] = this.runSync(l5, n5, o4, true);
      return this.runSync(h, n5, o4), this.dispatchDomEvent(t2, n5, o4), c2;
    }
    parseCallArgs(t2, e4, i3, s3) {
      return e4 instanceof b || "object" != typeof e4 && "function" != typeof i3 ? [e4, i3, s3] : [void 0, e4, i3];
    }
    async run(t2, e4 = this.swup.visit, i3, s3 = false) {
      const n5 = [];
      for (const { hook: o4, handler: r5, defaultHandler: a3, once: l5 } of t2) if (null == e4 || !e4.done) {
        l5 && this.off(o4, r5);
        try {
          const t3 = await f(r5, [e4, i3, a3]);
          n5.push(t3);
        } catch (t3) {
          if (s3) throw t3;
          console.error(`Error in hook '${o4}':`, t3);
        }
      }
      return n5;
    }
    runSync(t2, e4 = this.swup.visit, i3, s3 = false) {
      const n5 = [];
      for (const { hook: o4, handler: r5, defaultHandler: a3, once: l5 } of t2) if (null == e4 || !e4.done) {
        l5 && this.off(o4, r5);
        try {
          const t3 = r5(e4, i3, a3);
          n5.push(t3), g(t3) && console.warn(`Swup will not await Promises in handler for synchronous hook '${o4}'.`);
        } catch (t3) {
          if (s3) throw t3;
          console.error(`Error in hook '${o4}':`, t3);
        }
      }
      return n5;
    }
    getHandlers(t2, e4) {
      const i3 = this.get(t2);
      if (!i3) return { found: false, before: [], handler: [], after: [], replaced: false };
      const s3 = Array.from(i3.values()), n5 = this.sortRegistrations, o4 = s3.filter(({ before: t3, replace: e5 }) => t3 && !e5).sort(n5), r5 = s3.filter(({ replace: t3 }) => t3).filter((t3) => true).sort(n5), a3 = s3.filter(({ before: t3, replace: e5 }) => !t3 && !e5).sort(n5), l5 = r5.length > 0;
      let h = [];
      if (e4 && (h = [{ id: 0, hook: t2, handler: e4 }], l5)) {
        const i4 = r5.length - 1, { handler: s4, once: n6 } = r5[i4], o5 = (t3) => {
          const i5 = r5[t3 - 1];
          return i5 ? (e5, s5) => i5.handler(e5, s5, o5(t3 - 1)) : e4;
        };
        h = [{ id: 0, hook: t2, once: n6, handler: s4, defaultHandler: o5(i4) }];
      }
      return { found: true, before: o4, handler: h, after: a3, replaced: l5 };
    }
    sortRegistrations(t2, e4) {
      var i3, s3;
      return (null != (i3 = t2.priority) ? i3 : 0) - (null != (s3 = e4.priority) ? s3 : 0) || t2.id - e4.id || 0;
    }
    dispatchDomEvent(t2, e4, i3) {
      if (null != e4 && e4.done) return;
      const s3 = { hook: t2, args: i3, visit: e4 || this.swup.visit };
      document.dispatchEvent(new CustomEvent("swup:any", { detail: s3, bubbles: true })), document.dispatchEvent(new CustomEvent(`swup:${t2}`, { detail: s3, bubbles: true }));
    }
    parseName(t2) {
      const [e4, ...s3] = t2.split(".");
      return [e4, s3.reduce((t3, e5) => i({}, t3, { [e5]: true }), {})];
    }
  };
  var C = (t2) => {
    if (t2 && "#" === t2.charAt(0) && (t2 = t2.substring(1)), !t2) return null;
    const e4 = decodeURIComponent(t2);
    let i3 = document.getElementById(t2) || document.getElementById(e4) || p(`a[name='${CSS.escape(t2)}']`) || p(`a[name='${CSS.escape(e4)}']`);
    return i3 || "top" !== t2 || (i3 = document.body), i3;
  };
  var U = "transition";
  var $ = "animation";
  async function P({ selector: t2, elements: e4 }) {
    if (false === t2 && !e4) return;
    let i3 = [];
    if (e4) i3 = Array.from(e4);
    else if (t2 && (i3 = m(t2, document.body), !i3.length)) return void console.warn(`[swup] No elements found matching animationSelector \`${t2}\``);
    const s3 = i3.map((t3) => (function(t4) {
      const { type: e5, timeout: i4, propCount: s4 } = (function(t5) {
        const e6 = window.getComputedStyle(t5), i5 = x(e6, `${U}Delay`), s5 = x(e6, `${U}Duration`), n5 = A(i5, s5), o4 = x(e6, `${$}Delay`), r5 = x(e6, `${$}Duration`), a3 = A(o4, r5), l5 = Math.max(n5, a3), h = l5 > 0 ? n5 > a3 ? U : $ : null;
        return { type: h, timeout: l5, propCount: h ? h === U ? s5.length : r5.length : 0 };
      })(t4);
      return !(!e5 || !i4) && new Promise((n5) => {
        const o4 = `${e5}end`, r5 = performance.now();
        let a3 = 0;
        const l5 = () => {
          t4.removeEventListener(o4, h), n5();
        }, h = (e6) => {
          e6.target === t4 && ((performance.now() - r5) / 1e3 < e6.elapsedTime || ++a3 >= s4 && l5());
        };
        setTimeout(() => {
          a3 < s4 && l5();
        }, i4 + 1), t4.addEventListener(o4, h);
      });
    })(t3)).filter((t3) => false !== t3);
    s3.length ? await Promise.all(s3) : t2 && console.warn(`[swup] No CSS animation duration defined on elements matching \`${t2}\``);
  }
  function x(t2, e4) {
    return (t2[e4] || "").split(", ");
  }
  function A(t2, e4) {
    for (; t2.length < e4.length; ) t2 = t2.concat(t2);
    return Math.max(...e4.map((e5, i3) => H(e5) + H(t2[i3])));
  }
  function H(t2) {
    return 1e3 * parseFloat(t2);
  }
  function V(t2, e4 = {}, s3 = {}) {
    if ("string" != typeof t2) throw new Error("swup.navigate() requires a URL parameter");
    if (this.shouldIgnoreVisit(t2, { el: s3.el, event: s3.event })) return void window.location.assign(t2);
    const { url: n5, hash: o4 } = l.fromUrl(t2), r5 = this.createVisit(i({}, s3, { to: n5, hash: o4 }));
    this.performNavigation(r5, e4);
  }
  async function I(t2, e4 = {}) {
    if (this.navigating) {
      if (this.visit.state >= 6) return t2.state = 2, void (this.onVisitEnd = () => this.performNavigation(t2, e4));
      await this.hooks.call("visit:abort", this.visit, void 0), delete this.visit.to.document, this.visit.state = 8;
    }
    this.navigating = true, this.visit = t2;
    const { el: i3 } = t2.trigger;
    e4.referrer = e4.referrer || this.location.url, false === e4.animate && (t2.animation.animate = false), t2.animation.animate || this.classes.clear();
    const n5 = e4.history || y(i3, "data-swup-history");
    "string" == typeof n5 && ["push", "replace"].includes(n5) && (t2.history.action = n5);
    const a3 = e4.animation || y(i3, "data-swup-animation");
    var h, c2;
    "string" == typeof a3 && (t2.animation.name = a3), t2.meta = e4.meta || {}, "object" == typeof e4.cache ? (t2.cache.read = null != (h = e4.cache.read) ? h : t2.cache.read, t2.cache.write = null != (c2 = e4.cache.write) ? c2 : t2.cache.write) : void 0 !== e4.cache && (t2.cache = { read: !!e4.cache, write: !!e4.cache }), delete e4.cache;
    try {
      await this.hooks.call("visit:start", t2, void 0), t2.state = 3;
      const i4 = this.hooks.call("page:load", t2, { options: e4 }, async (t3, e5) => {
        let i5;
        return t3.cache.read && (i5 = this.cache.get(t3.to.url)), e5.page = i5 || await this.fetchPage(t3.to.url, e5.options), e5.cache = !!i5, e5.page;
      });
      i4.then(({ html: e5 }) => {
        t2.advance(5), t2.to.html = e5, t2.to.document = new DOMParser().parseFromString(e5, "text/html");
      });
      const n6 = t2.to.url + t2.to.hash;
      if (t2.history.popstate || ("replace" === t2.history.action || t2.to.url === this.location.url ? r(n6) : (this.currentHistoryIndex++, o(n6, { index: this.currentHistoryIndex }))), this.location = l.fromUrl(n6), t2.history.popstate && this.classes.add("is-popstate"), t2.animation.name && this.classes.add(`to-${s(t2.animation.name)}`), t2.animation.wait && await i4, t2.ignored) throw new Error(`Visit to ${t2.to.url} manually ignored`);
      if (t2.done) return;
      if (await this.hooks.call("visit:transition", t2, void 0, async () => {
        if (!t2.animation.animate) return await this.hooks.call("animation:skip", void 0), void await this.renderPage(t2, await i4);
        t2.advance(4), await this.animatePageOut(t2), t2.animation.native && document.startViewTransition ? await document.startViewTransition(async () => await this.renderPage(t2, await i4)).finished : await this.renderPage(t2, await i4), await this.animatePageIn(t2);
      }), t2.done) return;
      await this.hooks.call("visit:end", t2, void 0, () => this.classes.clear()), t2.state = 7, this.navigating = false, this.onVisitEnd && (this.onVisitEnd(), this.onVisitEnd = void 0);
    } catch (e5) {
      if (!e5 || null != e5 && e5.aborted) return void t2.advance(8);
      if (t2.ignored) return void L.call(this, t2);
      await this.hooks.call("visit:fail", t2, { error: e5 }, (t3, { error: e6 }) => {
        console.error(e6), L.call(this, t3);
      }), t2.advance(9);
    } finally {
      delete t2.to.document, this.visit === t2 && (this.navigating = false);
    }
  }
  function L(t2) {
    const e4 = t2.to.url + t2.to.hash;
    n() === t2.to.url ? (window.removeEventListener("popstate", this.handlePopState), window.addEventListener("popstate", () => window.location.assign(e4), { once: true }), window.history.back()) : window.location.assign(e4);
  }
  var T = async function(t2) {
    await this.hooks.call("animation:out:start", t2, void 0, () => {
      this.classes.add("is-changing", "is-animating", "is-leaving");
    }), await this.hooks.call("animation:out:await", t2, { skip: false }, (t3, { skip: e4 }) => {
      if (!e4) return this.awaitAnimations({ selector: t3.animation.selector });
    }), await this.hooks.call("animation:out:end", t2, void 0);
  };
  var q = function(t2) {
    var e4;
    const i3 = t2.to.document;
    if (!i3) return false;
    const s3 = (null == (e4 = i3.querySelector("title")) ? void 0 : e4.innerText) || "";
    document.title = s3;
    const n5 = m('[data-swup-persist]:not([data-swup-persist=""])'), o4 = t2.containers.map((t3) => {
      const e5 = document.querySelector(t3), s4 = i3.querySelector(t3);
      return e5 && s4 ? (e5.replaceWith(s4.cloneNode(true)), true) : (e5 || console.warn(`[swup] Container missing in current document: ${t3}`), s4 || console.warn(`[swup] Container missing in incoming document: ${t3}`), false);
    }).filter(Boolean);
    return n5.forEach((t3) => {
      const e5 = t3.getAttribute("data-swup-persist"), i4 = p(`[data-swup-persist="${e5}"]`);
      i4 && i4 !== t3 && i4.replaceWith(t3);
    }), o4.length === t2.containers.length;
  };
  var R = function(t2) {
    const e4 = { behavior: "auto" }, { target: s3, reset: n5 } = t2.scroll, o4 = null != s3 ? s3 : t2.to.hash;
    let r5 = false;
    return o4 && (r5 = this.hooks.callSync("scroll:anchor", t2, { hash: o4, options: e4 }, (t3, { hash: e5, options: i3 }) => {
      const s4 = this.getAnchorElement(e5);
      return s4 && s4.scrollIntoView(i3), !!s4;
    })), n5 && !r5 && (r5 = this.hooks.callSync("scroll:top", t2, { options: e4 }, (t3, { options: e5 }) => (window.scrollTo(i({ top: 0, left: 0 }, e5)), true))), r5;
  };
  var N = async function(t2) {
    if (t2.done) return;
    const e4 = this.hooks.call("animation:in:await", t2, { skip: false }, (t3, { skip: e5 }) => {
      if (!e5) return this.awaitAnimations({ selector: t3.animation.selector });
    });
    await w(), await this.hooks.call("animation:in:start", t2, void 0, () => {
      this.classes.remove("is-animating");
    }), await e4, await this.hooks.call("animation:in:end", t2, void 0);
  };
  var O = async function(t2, e4) {
    if (t2.done) return;
    t2.advance(6);
    const { url: i3 } = e4;
    this.isSameResolvedUrl(n(), i3) || (r(i3), this.location = l.fromUrl(i3), t2.to.url = this.location.url, t2.to.hash = this.location.hash), await this.hooks.call("content:replace", t2, { page: e4 }, (t3, {}) => {
      if (this.classes.remove("is-leaving"), t3.animation.animate && this.classes.add("is-rendering"), !this.replaceContent(t3)) throw new Error("[swup] Container mismatch, aborting");
      t3.animation.animate && (this.classes.add("is-changing", "is-animating", "is-rendering"), t3.animation.name && this.classes.add(`to-${s(t3.animation.name)}`));
    }), await this.hooks.call("content:scroll", t2, void 0, () => this.scrollToContent(t2)), await this.hooks.call("page:view", t2, { url: this.location.url, title: document.title });
  };
  var D = function(t2) {
    var e4;
    if (e4 = t2, Boolean(null == e4 ? void 0 : e4.isSwupPlugin)) {
      if (t2.swup = this, !t2._checkRequirements || t2._checkRequirements()) return t2._beforeMount && t2._beforeMount(), t2.mount(), this.plugins.push(t2), this.plugins;
    } else console.error("Not a swup plugin instance", t2);
  };
  function M(t2) {
    const e4 = this.findPlugin(t2);
    if (e4) return e4.unmount(), e4._afterUnmount && e4._afterUnmount(), this.plugins = this.plugins.filter((t3) => t3 !== e4), this.plugins;
    console.error("No such plugin", e4);
  }
  function W(t2) {
    return this.plugins.find((e4) => "string" == typeof t2 ? [`Swup${t2}`, t2].includes(e4.name) : e4 === t2);
  }
  function j(t2) {
    if ("function" != typeof this.options.resolveUrl) return console.warn("[swup] options.resolveUrl expects a callback function."), t2;
    const e4 = this.options.resolveUrl(t2);
    return e4 && "string" == typeof e4 ? e4.startsWith("//") || e4.startsWith("http") ? (console.warn("[swup] options.resolveUrl needs to return a relative url"), t2) : e4 : (console.warn("[swup] options.resolveUrl needs to return a url"), t2);
  }
  function B(t2, e4) {
    return this.resolveUrl(t2) === this.resolveUrl(e4);
  }
  var _ = { animateHistoryBrowsing: false, animationSelector: '[class*="transition-"]', animationScope: "html", cache: true, containers: ["#swup"], hooks: {}, ignoreVisit: (t2, { el: e4 } = {}) => !(null == e4 || !e4.closest("[data-no-swup]")), linkSelector: "a[href]", linkToSelf: "scroll", native: false, plugins: [], resolveUrl: (t2) => t2, requestHeaders: { "X-Requested-With": "swup", Accept: "text/html, application/xhtml+xml" }, skipPopStateHandling: (t2) => {
    var e4;
    return "swup" !== (null == (e4 = t2.state) ? void 0 : e4.source);
  }, timeout: 0 };
  var F = class {
    get currentPageUrl() {
      return this.location.url;
    }
    constructor(t2 = {}) {
      var e4, s3;
      this.version = "4.10.0", this.options = void 0, this.defaults = _, this.plugins = [], this.visit = void 0, this.cache = void 0, this.hooks = void 0, this.classes = void 0, this.location = l.fromUrl(window.location.href), this.currentHistoryIndex = void 0, this.clickDelegate = void 0, this.navigating = false, this.onVisitEnd = void 0, this.use = D, this.unuse = M, this.findPlugin = W, this.log = () => {
      }, this.navigate = V, this.performNavigation = I, this.createVisit = S, this.delegateEvent = a, this.fetchPage = u, this.awaitAnimations = P, this.renderPage = O, this.replaceContent = q, this.animatePageIn = N, this.animatePageOut = T, this.scrollToContent = R, this.getAnchorElement = C, this.getCurrentUrl = n, this.resolveUrl = j, this.isSameResolvedUrl = B, this.options = i({}, this.defaults, t2), this.handleLinkClick = this.handleLinkClick.bind(this), this.handlePopState = this.handlePopState.bind(this), this.cache = new d(this), this.classes = new k(this), this.hooks = new E(this), this.visit = this.createVisit({ to: "" }), this.currentHistoryIndex = null != (e4 = null == (s3 = window.history.state) ? void 0 : s3.index) ? e4 : 1, this.enable();
    }
    async enable() {
      var t2;
      const { linkSelector: e4 } = this.options;
      this.clickDelegate = this.delegateEvent(e4, "click", this.handleLinkClick), window.addEventListener("popstate", this.handlePopState), this.options.animateHistoryBrowsing && (window.history.scrollRestoration = "manual"), this.options.native = this.options.native && !!document.startViewTransition, this.options.plugins.forEach((t3) => this.use(t3));
      for (const [t3, e5] of Object.entries(this.options.hooks)) {
        const [i3, s3] = this.hooks.parseName(t3);
        this.hooks.on(i3, e5, s3);
      }
      "swup" !== (null == (t2 = window.history.state) ? void 0 : t2.source) && r(null, { index: this.currentHistoryIndex }), await w(), await this.hooks.call("enable", void 0, void 0, () => {
        const t3 = document.documentElement;
        t3.classList.add("swup-enabled"), t3.classList.toggle("swup-native", this.options.native);
      });
    }
    async destroy() {
      this.clickDelegate.destroy(), window.removeEventListener("popstate", this.handlePopState), this.cache.clear(), this.plugins.forEach((t2) => this.unuse(t2)), await this.hooks.call("disable", void 0, void 0, () => {
        const t2 = document.documentElement;
        t2.classList.remove("swup-enabled"), t2.classList.remove("swup-native");
      }), this.hooks.clear();
    }
    shouldIgnoreVisit(t2, { el: e4, event: i3 } = {}) {
      const { origin: s3, url: n5, hash: o4 } = l.fromUrl(t2);
      return s3 !== window.location.origin || !(!e4 || !this.triggerWillOpenNewWindow(e4)) || !!this.options.ignoreVisit(n5 + o4, { el: e4, event: i3 });
    }
    handleLinkClick(t2) {
      const e4 = t2.delegateTarget, { href: i3, url: s3, hash: n5 } = l.fromElement(e4);
      if (this.shouldIgnoreVisit(i3, { el: e4, event: t2 })) return;
      if (this.navigating && s3 === this.visit.to.url) return void t2.preventDefault();
      const o4 = this.createVisit({ to: s3, hash: n5, el: e4, event: t2 });
      t2.metaKey || t2.ctrlKey || t2.shiftKey || t2.altKey ? this.hooks.callSync("link:newtab", o4, { href: i3 }) : 0 === t2.button && this.hooks.callSync("link:click", o4, { el: e4, event: t2 }, () => {
        var e5;
        const i4 = null != (e5 = o4.from.url) ? e5 : "";
        t2.preventDefault(), s3 && s3 !== i4 ? this.isSameResolvedUrl(s3, i4) || this.performNavigation(o4) : n5 ? this.hooks.callSync("link:anchor", o4, { hash: n5 }, () => {
          r(s3 + n5), this.scrollToContent(o4);
        }) : this.hooks.callSync("link:self", o4, void 0, () => {
          "navigate" === this.options.linkToSelf ? this.performNavigation(o4) : (r(s3), this.scrollToContent(o4));
        });
      });
    }
    handlePopState(t2) {
      var e4, i3, s3, o4;
      const r5 = null != (e4 = null == (i3 = t2.state) ? void 0 : i3.url) ? e4 : window.location.href;
      if (this.options.skipPopStateHandling(t2)) return;
      if (this.isSameResolvedUrl(n(), this.location.url)) return;
      const { url: a3, hash: h } = l.fromUrl(r5), c2 = this.createVisit({ to: a3, hash: h, event: t2 });
      c2.history.popstate = true;
      const u2 = null != (s3 = null == (o4 = t2.state) ? void 0 : o4.index) ? s3 : 0;
      u2 && u2 !== this.currentHistoryIndex && (c2.history.direction = u2 - this.currentHistoryIndex > 0 ? "forwards" : "backwards", this.currentHistoryIndex = u2), c2.animation.animate = false, c2.scroll.reset = false, c2.scroll.target = false, this.options.animateHistoryBrowsing && !t2.hasUAVisualTransition && (c2.animation.animate = true, c2.scroll.reset = true), this.hooks.callSync("history:popstate", c2, { event: t2 }, () => {
        this.performNavigation(c2);
      });
    }
    triggerWillOpenNewWindow(t2) {
      return !!t2.matches('[download], [target="_blank"]');
    }
  };

  // node_modules/@swup/plugin/dist/index.modern.js
  function r2() {
    return r2 = Object.assign ? Object.assign.bind() : function(r5) {
      for (var n5 = 1; n5 < arguments.length; n5++) {
        var e4 = arguments[n5];
        for (var t2 in e4) Object.prototype.hasOwnProperty.call(e4, t2) && (r5[t2] = e4[t2]);
      }
      return r5;
    }, r2.apply(this, arguments);
  }
  var n2 = (r5) => String(r5).split(".").map((r6) => String(parseInt(r6 || "0", 10))).concat(["0", "0"]).slice(0, 3).join(".");
  var e = class {
    constructor() {
      this.isSwupPlugin = true, this.swup = void 0, this.version = void 0, this.requires = {}, this.handlersToUnregister = [];
    }
    mount() {
    }
    unmount() {
      this.handlersToUnregister.forEach((r5) => r5()), this.handlersToUnregister = [];
    }
    _beforeMount() {
      if (!this.name) throw new Error("You must define a name of plugin when creating a class.");
    }
    _afterUnmount() {
    }
    _checkRequirements() {
      return "object" != typeof this.requires || Object.entries(this.requires).forEach(([r5, e4]) => {
        if (!(function(r6, e5, t2) {
          const s3 = (function(r7, n5) {
            var e6;
            if ("swup" === r7) return null != (e6 = n5.version) ? e6 : "";
            {
              var t3;
              const e7 = n5.findPlugin(r7);
              return null != (t3 = null == e7 ? void 0 : e7.version) ? t3 : "";
            }
          })(r6, t2);
          return !!s3 && ((r7, e6) => e6.every((e7) => {
            const [, t3, s4] = e7.match(/^([\D]+)?(.*)$/) || [];
            var o4, i3;
            return ((r8, n5) => {
              const e8 = { "": (r9) => 0 === r9, ">": (r9) => r9 > 0, ">=": (r9) => r9 >= 0, "<": (r9) => r9 < 0, "<=": (r9) => r9 <= 0 };
              return (e8[n5] || e8[""])(r8);
            })((i3 = s4, o4 = n2(o4 = r7), i3 = n2(i3), o4.localeCompare(i3, void 0, { numeric: true })), t3 || ">=");
          }))(s3, e5);
        })(r5, e4 = Array.isArray(e4) ? e4 : [e4], this.swup)) {
          const n5 = `${r5} ${e4.join(", ")}`;
          throw new Error(`Plugin version mismatch: ${this.name} requires ${n5}`);
        }
      }), true;
    }
    on(r5, n5, e4 = {}) {
      var t2;
      n5 = !(t2 = n5).name.startsWith("bound ") || t2.hasOwnProperty("prototype") ? n5.bind(this) : n5;
      const s3 = this.swup.hooks.on(r5, n5, e4);
      return this.handlersToUnregister.push(s3), s3;
    }
    once(n5, e4, t2 = {}) {
      return this.on(n5, e4, r2({}, t2, { once: true }));
    }
    before(n5, e4, t2 = {}) {
      return this.on(n5, e4, r2({}, t2, { before: true }));
    }
    replace(n5, e4, t2 = {}) {
      return this.on(n5, e4, r2({}, t2, { replace: true }));
    }
    off(r5, n5) {
      return this.swup.hooks.off(r5, n5);
    }
  };

  // node_modules/@swup/preload-plugin/dist/index.modern.js
  function r3() {
    return r3 = Object.assign ? Object.assign.bind() : function(e4) {
      for (var t2 = 1; t2 < arguments.length; t2++) {
        var s3 = arguments[t2];
        for (var r5 in s3) ({}).hasOwnProperty.call(s3, r5) && (e4[r5] = s3[r5]);
      }
      return e4;
    }, r3.apply(null, arguments);
  }
  function o2() {
    return window.matchMedia("(hover: hover)").matches;
  }
  function i2(e4) {
    return !!e4 && (e4 instanceof HTMLAnchorElement || e4 instanceof SVGAElement);
  }
  var n3 = window.requestIdleCallback || ((e4) => setTimeout(e4, 1));
  var a2 = ["preloadVisibleLinks"];
  var l2 = class extends e {
    constructor(e4 = {}) {
      var s3;
      super(), s3 = this, this.name = "SwupPreloadPlugin", this.requires = { swup: ">=4.5" }, this.defaults = { throttle: 5, preloadInitialPage: true, preloadHoveredLinks: true, preloadVisibleLinks: { enabled: false, threshold: 0.2, delay: 500, containers: ["body"], ignore: () => false } }, this.options = void 0, this.queue = void 0, this.preloadObserver = void 0, this.preloadPromises = /* @__PURE__ */ new Map(), this.mouseEnterDelegate = void 0, this.touchStartDelegate = void 0, this.focusDelegate = void 0, this.onPageLoad = async function(e5, t2, r5) {
        var o4;
        const { url: i3 } = e5.to, n6 = i3 ? s3.preloadPromises.get(i3) : void 0, a3 = null != (o4 = await (null == n6 ? void 0 : n6.catch(() => {
        }))) ? o4 : null;
        return a3 ? (t2.page = a3, t2.cache = false, a3) : r5(e5, t2);
      }, this.onMouseEnter = async function(e5) {
        if (e5.target !== e5.delegateTarget) return;
        if (!o2()) return;
        const r5 = e5.delegateTarget;
        if (!i2(r5)) return;
        const { url: n6, hash: a3 } = l.fromElement(r5), l6 = s3.swup.createVisit({ to: n6, hash: a3, el: r5, event: e5 });
        s3.swup.hooks.callSync("link:hover", l6, { el: r5, event: e5 }), s3.preload(r5, { priority: true });
      }, this.onTouchStart = (e5) => {
        if (o2()) return;
        const t2 = e5.delegateTarget;
        i2(t2) && this.preload(t2, { priority: true });
      }, this.onFocus = (e5) => {
        const t2 = e5.delegateTarget;
        i2(t2) && this.preload(t2, { priority: true });
      };
      const { preloadVisibleLinks: n5 } = e4, l5 = (function(e5, t2) {
        if (null == e5) return {};
        var s4 = {};
        for (var r5 in e5) if ({}.hasOwnProperty.call(e5, r5)) {
          if (t2.includes(r5)) continue;
          s4[r5] = e5[r5];
        }
        return s4;
      })(e4, a2);
      this.options = r3({}, this.defaults, l5), "object" == typeof n5 ? this.options.preloadVisibleLinks = r3({}, this.options.preloadVisibleLinks, { enabled: true }, n5) : this.options.preloadVisibleLinks.enabled = Boolean(n5), this.preload = this.preload.bind(this), this.queue = /* @__PURE__ */ (function(e5 = 1) {
        const t2 = [], s4 = [];
        let r5 = 0, o4 = 0;
        function i3() {
          o4 < e5 && r5 > 0 && ((s4.shift() || t2.shift() || (() => {
          }))(), r5--, o4++);
        }
        return { add: function(e6, o5 = false) {
          if (e6.__queued) {
            if (!o5) return;
            {
              const s5 = t2.indexOf(e6);
              if (s5 >= 0) {
                const e7 = t2.splice(s5, 1);
                r5 -= e7.length;
              }
            }
          }
          e6.__queued = true, (o5 ? s4 : t2).push(e6), r5++, r5 <= 1 && i3();
        }, next: function() {
          o4--, i3();
        } };
      })(this.options.throttle);
    }
    mount() {
      const e4 = this.swup;
      e4.options.cache ? (e4.hooks.create("page:preload"), e4.hooks.create("link:hover"), e4.preload = this.preload, e4.preloadLinks = this.preloadLinks, this.replace("page:load", this.onPageLoad), this.preloadLinks(), this.on("page:view", () => this.preloadLinks()), this.options.preloadVisibleLinks.enabled && (this.preloadVisibleLinks(), this.on("page:view", () => this.preloadVisibleLinks())), this.options.preloadHoveredLinks && this.preloadLinksOnAttention(), this.options.preloadInitialPage && this.preload(n())) : console.warn("SwupPreloadPlugin: swup cache needs to be enabled for preloading");
    }
    unmount() {
      var e4, t2, s3;
      this.swup.preload = void 0, this.swup.preloadLinks = void 0, this.preloadPromises.clear(), null == (e4 = this.mouseEnterDelegate) || e4.destroy(), null == (t2 = this.touchStartDelegate) || t2.destroy(), null == (s3 = this.focusDelegate) || s3.destroy(), this.stopPreloadingVisibleLinks();
    }
    async preload(e4, s3 = {}) {
      var r5;
      let o4, n5;
      const a3 = null != (r5 = s3.priority) && r5;
      if (Array.isArray(e4)) return Promise.all(e4.map((e5) => this.preload(e5)));
      if (i2(e4)) n5 = e4, { href: o4 } = l.fromElement(e4);
      else {
        if ("string" != typeof e4) return;
        o4 = e4;
      }
      if (!o4) return;
      if (this.swup.cache.has(o4)) return this.swup.cache.get(o4);
      if (this.preloadPromises.has(o4)) return this.preloadPromises.get(o4);
      if (!this.shouldPreload(o4, { el: n5 })) return;
      const l5 = new Promise((e5) => {
        this.queue.add(() => {
          this.performPreload(o4).catch(() => {
          }).then((t2) => e5(t2)).finally(() => {
            this.queue.next(), this.preloadPromises.delete(o4);
          });
        }, a3);
      });
      return this.preloadPromises.set(o4, l5), l5;
    }
    preloadLinks() {
      n3(() => {
        Array.from(document.querySelectorAll("a[data-swup-preload], [data-swup-preload-all] a")).forEach((e4) => this.preload(e4));
      });
    }
    preloadLinksOnAttention() {
      const { swup: e4 } = this, { linkSelector: t2 } = e4.options, s3 = { passive: true, capture: true };
      this.mouseEnterDelegate = e4.delegateEvent(t2, "mouseenter", this.onMouseEnter, s3), this.touchStartDelegate = e4.delegateEvent(t2, "touchstart", this.onTouchStart, s3), this.focusDelegate = e4.delegateEvent(t2, "focus", this.onFocus, s3);
    }
    preloadVisibleLinks() {
      if (this.preloadObserver) return void this.preloadObserver.update();
      const { threshold: e4, delay: s3, containers: r5 } = this.options.preloadVisibleLinks;
      this.preloadObserver = (function({ threshold: e5, delay: s4, containers: r6, callback: o4, filter: i3 }) {
        const a3 = /* @__PURE__ */ new Map(), l5 = new IntersectionObserver((e6) => {
          e6.forEach((e7) => {
            e7.isIntersecting ? h(e7.target) : u2(e7.target);
          });
        }, { threshold: e5 }), h = (e6) => {
          var r7;
          const { href: i4 } = l.fromElement(e6), n5 = null != (r7 = a3.get(i4)) ? r7 : /* @__PURE__ */ new Set();
          a3.set(i4, n5), n5.add(e6), setTimeout(() => {
            const t2 = a3.get(i4);
            null != t2 && t2.size && (o4(e6), l5.unobserve(e6), t2.delete(e6));
          }, s4);
        }, u2 = (e6) => {
          var s5;
          const { href: r7 } = l.fromElement(e6);
          null == (s5 = a3.get(r7)) || s5.delete(e6);
        }, d2 = () => {
          n3(() => {
            const e6 = r6.map((e7) => `${e7} a[*|href]`).join(", ");
            Array.from(document.querySelectorAll(e6)).filter((e7) => i3(e7)).forEach((e7) => l5.observe(e7));
          });
        };
        return { start: () => d2(), stop: () => l5.disconnect(), update: () => (a3.clear(), d2()) };
      })({ threshold: e4, delay: s3, containers: r5, callback: (e5) => this.preload(e5), filter: (e5) => {
        if (this.options.preloadVisibleLinks.ignore(e5)) return false;
        if (!e5.matches(this.swup.options.linkSelector)) return false;
        const { href: s4 } = l.fromElement(e5);
        return this.shouldPreload(s4, { el: e5 });
      } }), this.preloadObserver.start();
    }
    stopPreloadingVisibleLinks() {
      this.preloadObserver && this.preloadObserver.stop();
    }
    shouldPreload(e4, { el: r5 } = {}) {
      const { url: o4, href: i3 } = l.fromUrl(e4);
      return !(!(function() {
        if (navigator.connection) {
          var e5;
          if (navigator.connection.saveData) return false;
          if (null != (e5 = navigator.connection.effectiveType) && e5.endsWith("2g")) return false;
        }
        return true;
      })() || this.swup.cache.has(o4) || this.preloadPromises.has(o4) || this.swup.shouldIgnoreVisit(i3, { el: r5 }) || r5 && this.swup.resolveUrl(o4) === this.swup.resolveUrl(n()));
    }
    async performPreload(e4) {
      var s3 = this;
      const { url: r5 } = l.fromUrl(e4), o4 = this.swup.createVisit({ to: r5 }), i3 = await this.swup.hooks.call("page:preload", o4, { url: r5 }, async function(t2, r6) {
        return r6.page = await s3.swup.fetchPage(e4, { visit: t2 }), r6.page;
      });
      return i3;
    }
  };

  // node_modules/compute-scroll-into-view/dist/index.js
  var t = (t2) => "object" == typeof t2 && null != t2 && 1 === t2.nodeType;
  var e2 = (t2, e4) => (!e4 || "hidden" !== t2) && ("visible" !== t2 && "clip" !== t2);
  var n4 = (t2, n5) => {
    if (t2.clientHeight < t2.scrollHeight || t2.clientWidth < t2.scrollWidth) {
      const o4 = getComputedStyle(t2, null);
      return e2(o4.overflowY, n5) || e2(o4.overflowX, n5) || ((t3) => {
        const e4 = ((t4) => {
          if (!t4.ownerDocument || !t4.ownerDocument.defaultView) return null;
          try {
            return t4.ownerDocument.defaultView.frameElement;
          } catch (t5) {
            return null;
          }
        })(t3);
        return !!e4 && (e4.clientHeight < t3.scrollHeight || e4.clientWidth < t3.scrollWidth);
      })(t2);
    }
    return false;
  };
  var o3 = (t2, e4, n5, o4, l5, r5, i3, s3) => r5 < t2 && i3 > e4 || r5 > t2 && i3 < e4 ? 0 : r5 <= t2 && s3 <= n5 || i3 >= e4 && s3 >= n5 ? r5 - t2 - o4 : i3 > e4 && s3 < n5 || r5 < t2 && s3 > n5 ? i3 - e4 + l5 : 0;
  var l3 = (t2) => {
    const e4 = t2.parentElement;
    return null == e4 ? t2.getRootNode().host || null : e4;
  };
  var r4 = (e4, r5) => {
    var i3, s3, d2, h;
    if ("undefined" == typeof document) return [];
    const { scrollMode: c2, block: f2, inline: u2, boundary: a3, skipOverflowHiddenElements: g2 } = r5, p2 = "function" == typeof a3 ? a3 : (t2) => t2 !== a3;
    if (!t(e4)) throw new TypeError("Invalid target");
    const m2 = document.scrollingElement || document.documentElement, w2 = [];
    let W2 = e4;
    for (; t(W2) && p2(W2); ) {
      if (W2 = l3(W2), W2 === m2) {
        w2.push(W2);
        break;
      }
      null != W2 && W2 === document.body && n4(W2) && !n4(document.documentElement) || null != W2 && n4(W2, g2) && w2.push(W2);
    }
    const b2 = null != (s3 = null == (i3 = window.visualViewport) ? void 0 : i3.width) ? s3 : innerWidth, H2 = null != (h = null == (d2 = window.visualViewport) ? void 0 : d2.height) ? h : innerHeight, { scrollX: y2, scrollY: M2 } = window, { height: v, width: E2, top: x2, right: C2, bottom: I2, left: R2 } = e4.getBoundingClientRect(), { top: T2, right: B2, bottom: F2, left: V2 } = ((t2) => {
      const e5 = window.getComputedStyle(t2);
      return { top: parseFloat(e5.scrollMarginTop) || 0, right: parseFloat(e5.scrollMarginRight) || 0, bottom: parseFloat(e5.scrollMarginBottom) || 0, left: parseFloat(e5.scrollMarginLeft) || 0 };
    })(e4);
    let k2 = "start" === f2 || "nearest" === f2 ? x2 - T2 : "end" === f2 ? I2 + F2 : x2 + v / 2 - T2 + F2, D2 = "center" === u2 ? R2 + E2 / 2 - V2 + B2 : "end" === u2 ? C2 + B2 : R2 - V2;
    const L2 = [];
    for (let t2 = 0; t2 < w2.length; t2++) {
      const e5 = w2[t2], { height: l5, width: r6, top: i4, right: s4, bottom: d3, left: h2 } = e5.getBoundingClientRect();
      if ("if-needed" === c2 && x2 >= 0 && R2 >= 0 && I2 <= H2 && C2 <= b2 && (e5 === m2 && !n4(e5) || x2 >= i4 && I2 <= d3 && R2 >= h2 && C2 <= s4)) return L2;
      const a4 = getComputedStyle(e5), g3 = parseInt(a4.borderLeftWidth, 10), p3 = parseInt(a4.borderTopWidth, 10), W3 = parseInt(a4.borderRightWidth, 10), T3 = parseInt(a4.borderBottomWidth, 10);
      let B3 = 0, F3 = 0;
      const V3 = "offsetWidth" in e5 ? e5.offsetWidth - e5.clientWidth - g3 - W3 : 0, S2 = "offsetHeight" in e5 ? e5.offsetHeight - e5.clientHeight - p3 - T3 : 0, X = "offsetWidth" in e5 ? 0 === e5.offsetWidth ? 0 : r6 / e5.offsetWidth : 0, Y = "offsetHeight" in e5 ? 0 === e5.offsetHeight ? 0 : l5 / e5.offsetHeight : 0;
      if (m2 === e5) B3 = "start" === f2 ? k2 : "end" === f2 ? k2 - H2 : "nearest" === f2 ? o3(M2, M2 + H2, H2, p3, T3, M2 + k2, M2 + k2 + v, v) : k2 - H2 / 2, F3 = "start" === u2 ? D2 : "center" === u2 ? D2 - b2 / 2 : "end" === u2 ? D2 - b2 : o3(y2, y2 + b2, b2, g3, W3, y2 + D2, y2 + D2 + E2, E2), B3 = Math.max(0, B3 + M2), F3 = Math.max(0, F3 + y2);
      else {
        B3 = "start" === f2 ? k2 - i4 - p3 : "end" === f2 ? k2 - d3 + T3 + S2 : "nearest" === f2 ? o3(i4, d3, l5, p3, T3 + S2, k2, k2 + v, v) : k2 - (i4 + l5 / 2) + S2 / 2, F3 = "start" === u2 ? D2 - h2 - g3 : "center" === u2 ? D2 - (h2 + r6 / 2) + V3 / 2 : "end" === u2 ? D2 - s4 + W3 + V3 : o3(h2, s4, r6, g3, W3 + V3, D2, D2 + E2, E2);
        const { scrollLeft: t3, scrollTop: n5 } = e5;
        B3 = 0 === Y ? 0 : Math.max(0, Math.min(n5 + B3 / Y, e5.scrollHeight - l5 / Y + S2)), F3 = 0 === X ? 0 : Math.max(0, Math.min(t3 + F3 / X, e5.scrollWidth - r6 / X + V3)), k2 += n5 - B3, D2 += t3 - F3;
      }
      L2.push({ el: e5, top: B3, left: F3 });
    }
    return L2;
  };

  // node_modules/@swup/scroll-plugin/dist/index.modern.js
  function e3() {
    return e3 = Object.assign ? Object.assign.bind() : function(t2) {
      for (var o4 = 1; o4 < arguments.length; o4++) {
        var e4 = arguments[o4];
        for (var s3 in e4) ({}).hasOwnProperty.call(e4, s3) && (t2[s3] = e4[s3]);
      }
      return t2;
    }, e3.apply(null, arguments);
  }
  var s2 = (t2, o4 = document) => Array.from(o4.querySelectorAll(t2));
  var l4 = class extends e {
    constructor(t2 = {}) {
      super(), this.name = "SwupScrollPlugin", this.requires = { swup: ">=4.2.0" }, this.defaults = { doScrollingRightAway: false, animateScroll: { betweenPages: true, samePageWithHash: true, samePage: true }, getAnchorElement: void 0, offset: 0, scrollContainers: "[data-swup-scroll-container]", shouldResetScrollPosition: () => true, markScrollTarget: false, scrollFunction: void 0 }, this.options = void 0, this.cachedScrollPositions = {}, this.previousScrollRestoration = void 0, this.currentCacheKey = void 0, this.getAnchorElement = (t3 = "") => "function" == typeof this.options.getAnchorElement ? this.options.getAnchorElement(t3) : this.swup.getAnchorElement(t3), this.getOffset = (t3, o4, e4) => {
        let s3;
        return s3 = "function" == typeof this.options.offset ? this.options.offset(t3, o4, e4) : this.options.offset, "object" == typeof s3 && "number" == typeof s3.top && "number" == typeof s3.left ? s3 : { top: parseInt(String(null != s3 ? s3 : ""), 10) || 0, left: 0 };
      }, this.onBeforeLinkToSelf = (t3) => {
        t3.scroll.animate = this.shouldAnimate("samePage");
      }, this.handleScrollToTop = (t3) => (this.scrollTo({ top: 0, left: 0 }, t3.scroll.animate), true), this.onBeforeLinkToAnchor = (t3) => {
        t3.scroll.animate = this.shouldAnimate("samePageWithHash");
      }, this.handleScrollToAnchor = (t3, { hash: o4 }) => this.maybeScrollToAnchor(o4, t3.scroll.animate), this.onBeforeVisitStart = (t3) => {
        t3.scroll.scrolledToContent = false, t3.scroll.animate = this.shouldAnimate("betweenPages");
      }, this.onVisitStart = (t3) => {
        var o4;
        this.cacheScrollPositions(t3.from.url), this.maybeResetScrollPositions(t3);
        const e4 = null != (o4 = t3.scroll.target) ? o4 : t3.to.hash;
        t3.scroll.animate && this.options.doScrollingRightAway && !e4 && this.doScrollingBetweenPages(t3);
      }, this.handleScrollToContent = (t3) => {
        t3.scroll.scrolledToContent || this.doScrollingBetweenPages(t3), this.restoreScrollContainers(t3.to.url);
      }, this.doScrollingBetweenPages = (t3) => {
        var o4;
        if (t3.history.popstate && !t3.animation.animate) return;
        const e4 = null != (o4 = t3.scroll.target) ? o4 : t3.to.hash;
        if (e4 && this.maybeScrollToAnchor(e4, t3.scroll.animate)) return;
        if (!t3.scroll.reset) return;
        const s3 = this.getCachedScrollPositions(t3.to.url), { top: l5 = 0, left: r5 = 0 } = (null == s3 ? void 0 : s3.window) || { top: 0, left: 0 };
        requestAnimationFrame(() => this.scrollTo({ top: l5, left: r5 }, t3.scroll.animate)), t3.scroll.scrolledToContent = true;
      }, this.maybeResetScrollPositions = (t3) => {
        const { popstate: o4 } = t3.history, { url: e4 } = t3.to, { el: s3 } = t3.trigger;
        o4 || s3 && !this.options.shouldResetScrollPosition(s3) || this.resetScrollPositions(e4);
      }, this.options = e3({}, this.defaults, t2);
    }
    mount() {
      const t2 = this.swup;
      t2.hooks.create("scroll:start"), t2.hooks.create("scroll:end"), t2.scrollTo = this.scrollTo.bind(this), this.previousScrollRestoration = window.history.scrollRestoration, t2.options.animateHistoryBrowsing && (window.history.scrollRestoration = "manual"), this.updateScrollTarget = this.updateScrollTarget.bind(this), this.options.markScrollTarget && (window.addEventListener("popstate", this.updateScrollTarget), window.addEventListener("hashchange", this.updateScrollTarget), this.on("page:view", this.updateScrollTarget), this.on("link:anchor", this.updateScrollTarget), this.on("link:self", this.updateScrollTarget), this.updateScrollTarget()), this.before("visit:start", this.onBeforeVisitStart, { priority: -1 }), this.on("visit:start", this.onVisitStart, { priority: 1 }), this.replace("content:scroll", this.handleScrollToContent), this.before("link:self", this.onBeforeLinkToSelf, { priority: -1 }), this.replace("scroll:top", this.handleScrollToTop), this.before("link:anchor", this.onBeforeLinkToAnchor, { priority: -1 }), this.replace("scroll:anchor", this.handleScrollToAnchor);
    }
    unmount() {
      super.unmount(), this.previousScrollRestoration && (window.history.scrollRestoration = this.previousScrollRestoration), window.removeEventListener("popstate", this.updateScrollTarget), window.removeEventListener("hashchange", this.updateScrollTarget), this.cachedScrollPositions = {}, delete this.swup.scrollTo;
    }
    shouldAnimate(t2) {
      return "boolean" == typeof this.options.animateScroll ? this.options.animateScroll : this.options.animateScroll[t2];
    }
    maybeScrollToAnchor(t2, o4 = false) {
      if (!t2) return false;
      const e4 = this.getAnchorElement(t2);
      return e4 ? e4 instanceof Element ? (this.scrollElementIntoView(e4, o4), true) : (console.warn(`Anchor target ${t2} is not a DOM node`), false) : (console.warn(`Anchor target ${t2} not found`), false);
    }
    cacheScrollPositions(t2) {
      const o4 = this.swup.resolveUrl(t2), e4 = s2(this.options.scrollContainers).map((t3) => ({ top: t3.scrollTop, left: t3.scrollLeft })), l5 = { window: { top: window.scrollY, left: window.scrollX }, containers: e4 };
      this.cachedScrollPositions[o4] = l5;
    }
    resetScrollPositions(t2) {
      const o4 = this.swup.resolveUrl(t2);
      delete this.cachedScrollPositions[o4];
    }
    getCachedScrollPositions(t2) {
      const o4 = this.swup.resolveUrl(t2);
      return this.cachedScrollPositions[o4];
    }
    restoreScrollContainers(t2) {
      const o4 = this.getCachedScrollPositions(t2);
      o4 && 0 !== o4.containers.length && s2(this.options.scrollContainers).forEach((t3, e4) => {
        const s3 = o4.containers[e4];
        null != s3 && (t3.scrollTop = s3.top, t3.scrollLeft = s3.left);
      });
    }
    updateScrollTarget() {
      var t2;
      const { hash: o4 } = window.location, e4 = document.querySelector("[data-swup-scroll-target]");
      let s3 = this.getAnchorElement(o4);
      s3 instanceof HTMLBodyElement && (s3 = null), e4 !== s3 && (null == e4 || e4.removeAttribute("data-swup-scroll-target"), null == (t2 = s3) || t2.setAttribute("data-swup-scroll-target", ""));
    }
    getRootScrollContainer() {
      return document.scrollingElement instanceof HTMLElement ? document.scrollingElement : document.documentElement;
    }
    scrollTo(t2, o4 = true, e4) {
      var s3;
      const l5 = this.swup.createVisit({ to: this.swup.location.url }), { top: r5 = 0, left: n5 = 0 } = "number" == typeof t2 ? { top: t2 } : t2;
      null != e4 || (e4 = this.getRootScrollContainer()), (null != (s3 = this.options.scrollFunction) ? s3 : this.applyScroll)(e4, r5, n5, o4, () => this.swup.hooks.callSync("scroll:start", l5, void 0), () => this.swup.hooks.callSync("scroll:end", l5, void 0));
    }
    applyScroll(t2, o4, e4, s3, l5, r5) {
      const n5 = t2 instanceof HTMLHtmlElement || t2 instanceof HTMLBodyElement ? window : t2;
      l5(), n5.addEventListener("scrollend", r5, { once: true }), n5.addEventListener("wheel", () => {
        t2.scrollTo({ top: t2.scrollTop, left: t2.scrollLeft, behavior: "instant" });
      }, { once: true }), t2.scrollTo({ top: o4, left: e4, behavior: s3 ? "smooth" : "instant" });
    }
    scrollElementIntoView(t2, e4 = false) {
      r4(t2, { scrollMode: "always", block: "start", inline: "start" }).forEach(({ top: o4, left: s3, el: l5 }) => {
        const { top: r5 = 0, left: n5 = 0 } = this.getOffset(t2, l5, { top: o4, left: s3 });
        this.scrollTo({ top: o4 - r5, left: s3 - n5 }, e4, l5);
      });
    }
  };

  // ns-hugo-params:<stdin>
  var stdin_default = { hasLangSwitch: false };

  // <stdin>
  var prefersReducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var containers = stdin_default.hasLangSwitch ? ["#main-content", "[data-lang-switch]"] : ["#main-content"];
  var swup = new F({
    // 替换主内容容器；语言切换块必须一并通过容器随换页刷新——
    // 其链接由服务端按「当前页」渲染，若 header 常驻不换页，会停留在上一次
    // 整页加载时的旧上下文（如首页残留的 /en/、/ja/ 首页链接），导致切换误跳首页。
    containers,
    // 语言切换等涉及整页语言态(header/Hugo i18n)的链接走整页导航，跳过 SPA。
    // data-no-swup 是 swup v4 内置约定，双保险再显式声明。
    ignore: ["[data-no-swup]", ".lang-switch__item"],
    // 让满足该选择器的元素在内容替换期间执行 CSS 过渡（html 会获得 is-changing 类）；
    // 系统偏好“减少动效”时跳过动画，直接替换
    animationSelector: prefersReducedMotion ? false : '[class*="swup-transition"]',
    plugins: [
      // 悬停 / 触摸 / 焦点时预加载链接，加速切换
      new l2(),
      // 前进导航滚回顶部，后退/前进还原历史滚动位置；尊重系统减少动效偏好
      new l4({ animateScroll: !prefersReducedMotion })
    ]
  });
  swup.hooks.on("content:replace", () => {
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) {
      const tag = active.tagName;
      if ((tag === "A" || tag === "BUTTON") && !active.closest("#main-content")) {
        active.blur();
      }
    }
    document.dispatchEvent(new CustomEvent("theme:content-replaced"));
  });
  if (typeof window !== "undefined") {
    window.__HUGO_THEME__ = window.__HUGO_THEME__ || {};
    window.__HUGO_THEME__.swup = swup;
  }
  var stdin_default2 = swup;
})();
//# sourceMappingURL=swup-loader.js.map
