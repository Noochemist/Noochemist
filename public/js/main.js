(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/core/dom-utils.js
  var $, $$, ready;
  var init_dom_utils = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/core/dom-utils.js"() {
      $ = (selector, scope = document) => scope.querySelector(selector);
      $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
      ready = (fn) => {
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", fn);
        } else {
          fn();
        }
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/core/event-bus.js
  var createEventBus, bus;
  var init_event_bus = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/core/event-bus.js"() {
      createEventBus = () => {
        const handlers = /* @__PURE__ */ new Map();
        return {
          /** 订阅事件，返回退订函数。 */
          on(event, handler) {
            if (!handlers.has(event)) handlers.set(event, /* @__PURE__ */ new Set());
            handlers.get(event).add(handler);
            return () => handlers.get(event)?.delete(handler);
          },
          /** 只触发一次后自动退订。 */
          once(event, handler) {
            const off = this.on(event, (...args) => {
              off();
              handler(...args);
            });
            return off;
          },
          /** 派发事件，携带负载。返回是否有人订阅。 */
          emit(event, payload) {
            const set = handlers.get(event);
            if (!set || set.size === 0) return false;
            set.forEach((fn) => fn(payload, event));
            return true;
          },
          /** 清空某事件（或不传事件则全部清空）。 */
          off(event) {
            if (event) handlers.delete(event);
            else handlers.clear();
          }
        };
      };
      bus = createEventBus();
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/darkmode.js
  var darkmode_exports = {};
  __export(darkmode_exports, {
    apply: () => apply,
    getStored: () => getStored,
    init: () => init2,
    resolve: () => resolve,
    toggle: () => toggle
  });
  function getStored() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (_e) {
      return null;
    }
  }
  function resolve(mode) {
    const stored = getStored();
    if (stored === "light" || stored === "dark") return stored;
    if (mode === "light" || mode === "dark") return mode;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  var STORAGE_KEY, apply, toggle, init2;
  var init_darkmode = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/darkmode.js"() {
      init_event_bus();
      STORAGE_KEY = "hugomedia-theme";
      apply = (theme) => {
        const root = document.documentElement;
        const prev = root.getAttribute("data-theme");
        if (prev && prev !== theme) {
          root.classList.add("is-theme-transitioning");
          root.setAttribute("data-theme", theme);
          window.setTimeout(() => root.classList.remove("is-theme-transitioning"), 300);
        } else {
          root.setAttribute("data-theme", theme);
        }
      };
      toggle = () => {
        const next = resolve("auto") === "dark" ? "light" : "dark";
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch (_e) {
        }
        apply(next);
        bus.emit("theme:changed", { theme: next });
        return next;
      };
      init2 = (opts = {}) => {
        const mode = opts.mode || "auto";
        apply(resolve(mode));
        document.addEventListener("click", (event) => {
          const btn = event.target.closest("[data-theme-toggle]");
          if (btn) {
            const next = toggle();
            btn.setAttribute("aria-pressed", String(next === "dark"));
          }
        });
        if (mode === "auto" && !getStored()) {
          const mq = matchMedia("(prefers-color-scheme: dark)");
          const handler = () => {
            if (!getStored()) apply(resolve("auto"));
          };
          mq.addEventListener?.("change", handler);
        }
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/toc.js
  var toc_exports = {};
  __export(toc_exports, {
    init: () => init3
  });
  var isZh, setToggleState, syncAllToggleState, installToggles, revealInContainer, expandAncestors, init3;
  var init_toc = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/toc.js"() {
      init_dom_utils();
      isZh = () => (document.documentElement.lang || "").toLowerCase().startsWith("zh");
      setToggleState = (btn, open2) => {
        btn.setAttribute("aria-expanded", String(open2));
        btn.setAttribute(
          "aria-label",
          open2 ? isZh() ? "\u6298\u53E0\u5B50\u6807\u9898" : "Collapse subsections" : isZh() ? "\u5C55\u5F00\u5B50\u6807\u9898" : "Expand subsections"
        );
      };
      syncAllToggleState = (toc) => {
        const btn = toc.querySelector(".toc-expand-all");
        if (!btn) return;
        const toggles = toc.querySelectorAll(".toc-toggle");
        if (!toggles.length) {
          btn.hidden = true;
          return;
        }
        btn.hidden = false;
        const allOpen = [...toggles].every((b) => b.getAttribute("aria-expanded") === "true");
        btn.setAttribute("aria-expanded", String(allOpen));
        btn.setAttribute(
          "aria-label",
          allOpen ? isZh() ? "\u6298\u53E0\u5168\u90E8\u5B50\u6807\u9898" : "Collapse all subsections" : isZh() ? "\u5C55\u5F00\u5168\u90E8\u5B50\u6807\u9898" : "Expand all subsections"
        );
      };
      installToggles = (toc) => {
        toc.querySelectorAll("li").forEach((li) => {
          if (!li.querySelector(":scope > ul")) return;
          if (li.querySelector(":scope > button.toc-toggle")) return;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "toc-toggle";
          btn.setAttribute("aria-expanded", "false");
          btn.setAttribute("aria-label", isZh() ? "\u5C55\u5F00\u5B50\u6807\u9898" : "Expand subsections");
          btn.addEventListener("click", () => {
            const open2 = btn.getAttribute("aria-expanded") === "true";
            setToggleState(btn, !open2);
            syncAllToggleState(toc);
          });
          li.insertBefore(btn, li.firstChild);
        });
        const allBtn = toc.querySelector(".toc-expand-all");
        if (allBtn && !allBtn.dataset.bound) {
          allBtn.dataset.bound = "true";
          allBtn.addEventListener("click", () => {
            const allOpen = allBtn.getAttribute("aria-expanded") === "true";
            toc.querySelectorAll(".toc-toggle").forEach((b) => setToggleState(b, !allOpen));
            syncAllToggleState(toc);
          });
        }
        syncAllToggleState(toc);
      };
      revealInContainer = (link) => {
        const sc = link.closest(".toc-frame-scroll, .toc--sticky");
        if (!sc) return;
        const r = sc.getBoundingClientRect();
        if (!r.height || !r.width) return;
        const l = link.getBoundingClientRect();
        if (!l.height) return;
        const headroom = Math.min(r.height * 0.2, 32);
        const target = sc.scrollTop + (l.top - r.top) - headroom;
        sc.scrollTop = Math.max(0, Math.min(target, sc.scrollHeight - r.height));
      };
      expandAncestors = (link) => {
        let li = link.closest("li");
        let changed = false;
        while (li) {
          const toggle3 = li.querySelector(":scope > button.toc-toggle");
          if (toggle3 && toggle3.getAttribute("aria-expanded") !== "true") {
            setToggleState(toggle3, true);
            changed = true;
          }
          li = li.parentElement?.closest("li");
        }
        return changed;
      };
      init3 = (scope = document) => {
        const tocs = $$(".toc", scope);
        if (!tocs.length) return;
        const content = $(".post-content, article .content, article, main", scope);
        if (!content) return;
        const links = [];
        tocs.forEach((toc) => {
          installToggles(toc);
          links.push(...$$('a[href^="#"]', toc));
        });
        if (!links.length) return;
        const ids = [...new Set(
          links.map((a) => a.getAttribute("href").slice(1)).filter((id) => id && document.getElementById(id))
        )];
        const setActive = (id) => {
          links.forEach((a) => {
            const on = a.getAttribute("href") === `#${id}`;
            a.classList.toggle("is-active", on);
            if (on) {
              a.setAttribute("aria-current", "true");
              if (expandAncestors(a)) {
                const toc = a.closest(".toc");
                if (toc) syncAllToggleState(toc);
              }
              revealInContainer(a);
            } else {
              a.removeAttribute("aria-current");
            }
          });
        };
        const onScroll = () => {
          const marker = Math.min(window.innerHeight * 0.35, 200);
          let current = null;
          for (const id of ids) {
            const node = document.getElementById(id);
            if (node && node.getBoundingClientRect().top <= marker) current = id;
          }
          if (current) setActive(current);
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
        return {
          destroy() {
            window.removeEventListener("scroll", onScroll);
          },
          setActive
        };
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/code-copy.js
  var code_copy_exports = {};
  __export(code_copy_exports, {
    init: () => init4
  });
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (_e2) {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }
  }
  var HEAD_CLASS, BTN_CLASS, init4;
  var init_code_copy = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/code-copy.js"() {
      init_dom_utils();
      HEAD_CLASS = "codeblock-head";
      BTN_CLASS = "code-copy";
      init4 = (scope = document) => {
        const blocks = $$("div.highlight", scope);
        blocks.forEach((block) => {
          if (!block.hasAttribute("data-lang") && block.parentElement && block.parentElement.closest(".highlight")) return;
          if (block.querySelector(`.${BTN_CLASS}`)) return;
          const pre = block.querySelector("pre");
          if (!pre) return;
          let head = block.querySelector(`.${HEAD_CLASS}`);
          if (!head) {
            head = document.createElement("div");
            head.className = HEAD_CLASS;
            const langLabel = document.createElement("span");
            langLabel.className = "codeblock-lang";
            langLabel.textContent = block.getAttribute("data-lang") || "code";
            head.appendChild(langLabel);
            block.style.position = "relative";
            block.insertBefore(head, block.firstChild);
          }
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = BTN_CLASS;
          btn.textContent = "Copy";
          btn.setAttribute("aria-label", "Copy code to clipboard");
          btn.addEventListener("click", async (event) => {
            btn.textContent = "Copying\u2026";
            const ok = await copyText(pre.textContent);
            btn.textContent = ok ? "Copied" : "Failed";
            btn.classList.toggle("copied", ok);
            setTimeout(() => {
              btn.textContent = "Copy";
              btn.classList.remove("copied");
            }, 1600);
          });
          head.appendChild(btn);
        });
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/smooth-scroll.js
  var smooth_scroll_exports = {};
  __export(smooth_scroll_exports, {
    init: () => init5,
    setReduced: () => setReduced
  });
  var prefersReduced, init5, setReduced;
  var init_smooth_scroll = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/smooth-scroll.js"() {
      prefersReduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      init5 = () => {
        const NAVBAR_H = document.documentElement.style.getPropertyValue("--navbar-height") || "3.25rem";
        const navRem = parseFloat(NAVBAR_H);
        const pxPerRem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const navHeight = (navRem || 0) * (NAVBAR_H.trim().endsWith("rem") ? pxPerRem : 1) || 52;
        const ANCHOR_GAP = 16;
        const offset = navHeight + ANCHOR_GAP;
        document.addEventListener("click", (event) => {
          const a = event.target.closest('a[href^="#"]');
          if (!a || prefersReduced) return;
          const id = decodeURIComponent(a.getAttribute("href").slice(1));
          if (!id) return;
          const target = document.getElementById(id);
          if (!target) return;
          event.preventDefault();
          const top = target.getBoundingClientRect().top + window.pageYOffset - offset;
          window.scrollTo({ top, behavior: "smooth" });
          history.replaceState(null, "", `#${id}`);
        });
      };
      setReduced = (v) => {
        prefersReduced = v;
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/lang-switch.js
  var lang_switch_exports = {};
  __export(lang_switch_exports, {
    cleanup: () => cleanup,
    destroy: () => destroy,
    init: () => init6
  });
  function closeAll() {
    $$("[data-lang-switch].is-open", document).forEach((wrapper) => {
      wrapper.classList.remove("is-open");
      const trigger = $("[data-lang-toggle]", wrapper);
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    });
  }
  function cleanup() {
    if (onDocClick) document.removeEventListener("click", onDocClick);
    if (onKey) document.removeEventListener("keydown", onKey);
    onDocClick = null;
    onKey = null;
  }
  var onDocClick, onKey, init6, destroy;
  var init_lang_switch = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/lang-switch.js"() {
      init_dom_utils();
      onDocClick = null;
      onKey = null;
      init6 = () => {
        if (onDocClick) return { destroy: cleanup };
        onDocClick = (event) => {
          const trigger = event.target.closest("[data-lang-toggle]");
          if (trigger) {
            const wrapper = trigger.closest("[data-lang-switch]");
            if (!wrapper) return;
            const willOpen = !wrapper.classList.contains("is-open");
            closeAll();
            if (willOpen) {
              wrapper.classList.add("is-open");
              trigger.setAttribute("aria-expanded", "true");
            }
          } else {
            closeAll();
          }
        };
        onKey = (event) => {
          if (event.key === "Escape") closeAll();
        };
        document.addEventListener("click", onDocClick);
        document.addEventListener("keydown", onKey);
        return { destroy: cleanup };
      };
      destroy = cleanup;
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/search.js
  var search_exports = {};
  __export(search_exports, {
    cleanup: () => cleanup2,
    destroy: () => destroy2,
    init: () => init7
  });
  function debounce(fn, ms) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }
  function loadPagefind() {
    if (pagefind) return Promise.resolve(pagefind);
    if (!pagefindPromise) {
      pagefindPromise = (async () => {
        try {
          const mod = await import(
            /* @vite-ignore */
            SCRIPT_SRC
          );
          const basePath = SCRIPT_SRC.replace(/pagefind\.js$/, "");
          pagefind = await mod.createInstance({ basePath });
        } catch (_e) {
          pagefind = null;
        }
        return pagefind;
      })();
    }
    return pagefindPromise;
  }
  function clearResults(ui) {
    const box = $(RESULTS_SEL, ui);
    if (box) {
      box.innerHTML = "";
      box.classList.remove("is-empty");
    }
    ui.classList.remove("has-results");
  }
  function renderResults(ui, results) {
    const box = $(RESULTS_SEL, ui);
    const input = $(INPUT_SEL, ui);
    if (!box) return;
    if (!results || !results.length) {
      box.classList.add("is-empty");
      box.innerHTML = '<p class="search-ui__empty">\u6682\u65E0\u76F8\u5173\u7ED3\u679C</p>';
      ui.classList.remove("has-results");
      return;
    }
    box.classList.remove("is-empty");
    ui.classList.add("has-results");
    box.innerHTML = "";
    const term = (input && input.value || "").trim();
    results.forEach((r) => {
      const a = document.createElement("a");
      a.className = "search-ui__result";
      a.href = kwToUrl(r.url, term);
      const title = r.meta && r.meta.title || r.sub_results && r.sub_results[0] && r.sub_results[0].title || r.url;
      const frag = document.createElement("div");
      frag.innerHTML = `
      <h4 class="search-ui__result-title"></h4>
      ${r.excerpt ? `<p class="search-ui__result-excerpt">${r.excerpt}</p>` : ""}
    `;
      frag.querySelector(".search-ui__result-title").textContent = title || "";
      a.append(...frag.childNodes);
      box.appendChild(a);
    });
    const terms = extractTerms(input || ui);
    if (terms.length) {
      $$(".search-ui__result", box).forEach((a) => {
        $$(".search-ui__result-title, .search-ui__result-excerpt", a).forEach((el) => {
          highlightStrict(el, terms);
        });
      });
    }
  }
  function isValidTerm(w) {
    const n = [...w].length;
    if (n >= 2) return true;
    return /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/.test(w);
  }
  function extractTerms(input) {
    const raw = input && input.value || "";
    return raw.split(/\s+/).map((s) => s.trim()).filter(Boolean).filter(isValidTerm);
  }
  function kwToUrl(url, term) {
    if (!term) return url;
    try {
      const u = new URL(url, window.location.origin);
      u.searchParams.set("kw", term);
      return u.pathname + u.search + u.hash;
    } catch (_e) {
      const hashIndex = url.indexOf("#");
      const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
      const sep = base.includes("?") ? "&" : "?";
      return base + sep + "kw=" + encodeURIComponent(term);
    }
  }
  function kwFromUrl() {
    try {
      const kw = new URL(window.location.href).searchParams.get("kw") || "";
      return kw.split(/\s+/).map((s) => s.trim()).filter(Boolean).filter(isValidTerm);
    } catch (_e) {
      return [];
    }
  }
  function clearKwFromUrl() {
    try {
      const u = new URL(window.location.href);
      if (!u.searchParams.has("kw")) return;
      u.searchParams.delete("kw");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
      clearPageHighlights();
    } catch (_e) {
    }
  }
  function highlightFromUrl() {
    bodyHighlight(kwFromUrl());
  }
  function bodyHighlight(terms) {
    clearPageHighlights();
    if (!terms || !terms.length) return;
    const body = $(DATA_BODY_SEL) || $("#main-content");
    if (!body) return;
    highlightStrict(body, terms);
    body.classList.add("has-kw-highlight");
  }
  function clearPageHighlights() {
    const body = $(DATA_BODY_SEL) || $("#main-content");
    if (!body) return;
    $$(`mark.${EXACT_CLS}`, body).forEach((m) => {
      const span = document.createElement("span");
      span.textContent = m.textContent;
      m.replaceWith(span);
    });
    body.classList.remove("has-kw-highlight");
  }
  function highlightStrict(el, terms) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach((node) => {
      if (node.parentNode && node.parentNode.tagName === "MARK") return;
      const text = node.nodeValue || "";
      if (!terms.some((t) => text.includes(t))) return;
      node.parentNode.replaceChild(fragmentize(text, terms), node);
    });
  }
  function fragmentize(text, terms) {
    const frag = document.createDocumentFragment();
    let rest = text;
    while (rest.length) {
      let nextIdx = -1;
      let hitTerm = null;
      for (const term of terms) {
        const idx = rest.indexOf(term);
        if (idx !== -1 && (nextIdx === -1 || idx < nextIdx)) {
          nextIdx = idx;
          hitTerm = term;
        }
      }
      if (nextIdx === -1) {
        frag.appendChild(document.createTextNode(rest));
        break;
      }
      if (nextIdx > 0) frag.appendChild(document.createTextNode(rest.slice(0, nextIdx)));
      const m = document.createElement("mark");
      m.className = EXACT_CLS;
      m.textContent = hitTerm;
      frag.appendChild(m);
      rest = rest.slice(nextIdx + hitTerm.length);
    }
    return frag;
  }
  async function runSearch(ui, term) {
    if (ui.dataset.searching === "1") return;
    ui.dataset.searching = "1";
    try {
      const input = $(INPUT_SEL, ui);
      const text = (term || input && input.value || "").trim();
      if (!text) {
        collapseUi(ui);
        clearKwFromUrl();
        clearPageHighlights();
        return;
      }
      openUi(ui);
      bodyHighlight(extractTerms(input));
      const pf = await loadPagefind();
      if (!pf) {
        const box = $(RESULTS_SEL, ui);
        if (box) {
          box.classList.add("is-empty");
          box.innerHTML = '<p class="search-ui__empty">\u641C\u7D22\u7D22\u5F15\u672A\u751F\u6210\uFF08\u9700\u8FD0\u884C pagefind \u6784\u5EFA\uFF09</p>';
        }
        return;
      }
      const res = await pf.search(text);
      const items = res && res.results ? res.results.slice(0, 8) : [];
      const hydrated = await Promise.all(items.map((it) => it.data && it.data()));
      const latinWords = (text.match(/[a-zA-Z][a-zA-Z0-9_-]*/g) || []).filter((w) => w.length >= 2);
      let list = hydrated.filter(Boolean);
      if (latinWords.length) {
        const q = text.toLowerCase();
        list = list.filter((d) => {
          const hay = ((d.plain_excerpt || "") + " " + (d.meta && d.meta.title || "")).toLowerCase();
          return q.split(/\s+/).every((w) => hay.includes(w));
        });
      }
      renderResults(ui, list);
    } finally {
      delete ui.dataset.searching;
    }
  }
  function openUi(ui) {
    ui.classList.add("is-active");
  }
  function collapseUi(ui) {
    ui.classList.remove("is-active");
    clearResults(ui);
  }
  function closeUi(ui) {
    collapseUi(ui);
    const input = $(INPUT_SEL, ui);
    if (input) input.blur();
  }
  function cleanup2() {
    document.removeEventListener("input", onInput, true);
    document.removeEventListener("theme:content-replaced", highlightFromUrl);
    if (onDocClick2) document.removeEventListener("click", onDocClick2);
    if (onKey2) document.removeEventListener("keydown", onKey2);
    if (onFocusIn) document.removeEventListener("focusin", onFocusIn);
    onDocClick2 = null;
    onKey2 = null;
    onFocusIn = null;
  }
  var pagefind, pagefindPromise, UI_SEL, INPUT_SEL, RESULTS_SEL, SCRIPT_SRC, DATA_BODY_SEL, EXACT_CLS, onInput, onDocClick2, onKey2, onFocusIn, init7, destroy2;
  var init_search = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/search.js"() {
      init_dom_utils();
      pagefind = null;
      pagefindPromise = null;
      UI_SEL = "[data-search]";
      INPUT_SEL = "[data-search-input]";
      RESULTS_SEL = "[data-search-results]";
      SCRIPT_SRC = "/pagefind/pagefind.js";
      DATA_BODY_SEL = "[data-pagefind-body]";
      EXACT_CLS = "search-ui__m-exact";
      onInput = debounce((event) => {
        const ui = event.target.closest(UI_SEL);
        if (ui) runSearch(ui);
      }, 200);
      onDocClick2 = null;
      onKey2 = null;
      onFocusIn = null;
      init7 = () => {
        if (onDocClick2) return { destroy: cleanup2 };
        onDocClick2 = (event) => {
          const ui = event.target.closest(UI_SEL);
          if (ui) {
            if (event.target.closest(".search-ui__result")) return;
            const input = $(INPUT_SEL, ui);
            if (input && !input.value.trim()) {
              input.focus();
            } else {
              openUi(ui);
              if (input && input.value.trim()) {
                const box = $(RESULTS_SEL, ui);
                const hasContent = box && (box.querySelector(".search-ui__result") || box.classList.contains("is-empty"));
                if (!hasContent) runSearch(ui);
              }
            }
          } else {
            $$(`${UI_SEL}.is-active`).forEach(closeUi);
          }
        };
        onKey2 = (event) => {
          if (event.key === "Escape") $$(`${UI_SEL}.is-active`).forEach(closeUi);
          if (event.key === "/") {
            const first = $(INPUT_SEL);
            if (first) {
              first.focus();
              first.select();
            }
          }
        };
        onFocusIn = (event) => {
          const input = event.target.closest(INPUT_SEL);
          if (!input || !input.value.trim()) return;
          const ui = input.closest(UI_SEL);
          if (!ui) return;
          if (ui.classList.contains("is-active") && ui.classList.contains("has-results")) return;
          openUi(ui);
          runSearch(ui);
        };
        document.addEventListener("input", onInput, true);
        document.addEventListener("click", onDocClick2);
        document.addEventListener("keydown", onKey2);
        document.addEventListener("focusin", onFocusIn);
        highlightFromUrl();
        document.addEventListener("theme:content-replaced", highlightFromUrl);
        return { destroy: cleanup2 };
      };
      destroy2 = cleanup2;
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/view-toggle.js
  var view_toggle_exports = {};
  __export(view_toggle_exports, {
    apply: () => apply2,
    currentView: () => currentView,
    init: () => init8,
    toggle: () => toggle2
  });
  function currentView() {
    const root = document.documentElement;
    return root.getAttribute("data-view") === "list" ? "list" : "grid";
  }
  var STORAGE_KEY2, STORAGE, apply2, toggle2, init8;
  var init_view_toggle = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/view-toggle.js"() {
      STORAGE_KEY2 = "hugomedia-view";
      STORAGE = (() => {
        try {
          const s = window.localStorage;
          return { get: (k) => s.getItem(k), set: (k, v) => s.setItem(k, v) };
        } catch (_e) {
          return { get: () => null, set: () => {
          } };
        }
      })();
      apply2 = (view) => {
        const root = document.documentElement;
        const next = view === "list" ? "list" : "grid";
        root.setAttribute("data-view", next);
        document.querySelectorAll("[data-view-toggle]").forEach((btn) => {
          btn.setAttribute("aria-pressed", String(next === "list"));
        });
      };
      toggle2 = () => {
        const next = currentView() === "list" ? "grid" : "list";
        apply2(next);
        try {
          STORAGE.set(STORAGE_KEY2, next);
        } catch (_e) {
        }
        return next;
      };
      init8 = () => {
        try {
          const stored = STORAGE.get(STORAGE_KEY2);
          if (stored === "list") document.documentElement.setAttribute("data-view", "list");
        } catch (_e) {
        }
        apply2(currentView());
        document.addEventListener("click", (event) => {
          const btn = event.target.closest("[data-view-toggle]");
          if (btn) {
            const next = toggle2();
            btn.setAttribute("aria-pressed", String(next === "list"));
          }
        });
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/share.js
  var share_exports = {};
  __export(share_exports, {
    init: () => init9
  });
  function refresh() {
    document.body.classList.toggle("has-article", isArticlePage());
    const card = $2("[data-share-card]");
    if (!card) return;
    const url = encodeURIComponent(window.location.href.split(/[?#]/)[0]);
    const title = encodeURIComponent(document.title);
    card.querySelectorAll("[data-share-link]").forEach((a) => {
      const build = SHARE_URLS[a.dataset.shareLink];
      if (build) {
        a.href = build(url, title);
        a.removeAttribute("data-share-copy");
      } else {
        a.href = "#";
        a.setAttribute("data-share-copy", "");
      }
    });
  }
  function close() {
    const toggle3 = $2("[data-share-toggle]");
    const card = $2("[data-share-card]");
    if (card) card.classList.remove("is-open");
    if (toggle3) toggle3.setAttribute("aria-expanded", "false");
  }
  function open() {
    const toggle3 = $2("[data-share-toggle]");
    const card = $2("[data-share-card]");
    if (!card) return;
    const willOpen = !card.classList.contains("is-open");
    if (willOpen) {
      refresh();
      card.classList.add("is-open");
      alignCard();
    } else {
      close();
    }
    if (toggle3) toggle3.setAttribute("aria-expanded", String(willOpen));
  }
  function alignCard() {
    const card = $2("[data-share-card]");
    const wrap = $2(".share-wrap");
    if (!card || !wrap) return;
    if (window.innerWidth > 768) {
      card.style.left = "";
      card.style.right = "";
      return;
    }
    if (!card.classList.contains("is-open")) return;
    const gap = 8;
    const wrapRect = wrap.getBoundingClientRect();
    const cardW = Math.min(card.offsetWidth, window.innerWidth - gap * 2);
    const minX = gap;
    const maxX = Math.max(minX, window.innerWidth - cardW - gap);
    const preferX = wrapRect.right - cardW;
    const viewX = Math.min(Math.max(minX, preferX), maxX);
    card.style.left = `${viewX - wrapRect.left}px`;
    card.style.right = "auto";
  }
  function onDownloadPdf() {
    window.print();
    close();
  }
  function copyUrlAndToast(text) {
    const url = window.location.href.split(/[?#]/)[0];
    const done = () => showToast(text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => fallbackCopy(url, done));
    } else {
      fallbackCopy(url, done);
    }
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch (_e) {
    }
    ta.remove();
    done();
  }
  function showToast(text) {
    let tip = $2(".share-toast");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "share-toast";
      tip.setAttribute("role", "status");
      document.body.appendChild(tip);
    }
    const label = $2("[data-share-copy-label]");
    const fallback = label && label.textContent.trim() || "Link copied";
    tip.textContent = text || fallback;
    tip.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => tip.classList.remove("is-visible"), 1800);
  }
  function init9() {
    refresh();
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-share-toggle]")) {
        e.preventDefault();
        open();
        return;
      }
      const card = $2("[data-share-card]");
      if (!card || !card.classList.contains("is-open")) return;
      if (e.target.closest("[data-share-download]")) {
        e.preventDefault();
        onDownloadPdf();
        return;
      }
      const link = e.target.closest("[data-share-link]");
      if (link) {
        if (link.hasAttribute("data-share-copy")) {
          e.preventDefault();
          copyUrlAndToast();
          close();
        }
        return;
      }
      if (!card.contains(e.target)) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    window.addEventListener("resize", () => {
      refresh();
      alignCard();
    });
    document.addEventListener("theme:content-replaced", () => {
      refresh();
      close();
    });
  }
  var SHARE_URLS, isArticlePage, $2, toastTimer;
  var init_share = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/share.js"() {
      SHARE_URLS = {
        qq: (u, t) => `https://connect.qq.com/widget/shareqq/index.html?url=${u}&title=${t}`,
        weibo: (u, t) => `https://service.weibo.com/share/share.php?url=${u}&title=${t}`,
        x: (u, t) => `https://x.com/intent/post?url=${u}&text=${t}`,
        facebook: (u) => `https://www.facebook.com/sharer/sharer.php?u=${u}`,
        reddit: (u, t) => `https://www.reddit.com/submit?url=${u}&title=${t}`,
        mastodon: (u, t) => `https://mastodon.social/share?text=${t}%20${u}`,
        /* 存量平台端点（未默认启用，配置后即可用） */
        twitter: (u, t) => `https://twitter.com/intent/tweet?text=${t}&url=${u}`,
        telegram: (u, t) => `https://t.me/share/url?url=${u}&text=${t}`,
        whatsapp: (u, t) => `https://api.whatsapp.com/send?text=${t}%20${u}`,
        linkedin: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
        email: (u, t) => `mailto:?subject=${t}&body=${u}`
      };
      isArticlePage = () => !!document.querySelector("#main-content [data-pagefind-body]");
      $2 = (sel) => document.querySelector(sel);
      toastTimer = 0;
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/comments.js
  var comments_exports = {};
  __export(comments_exports, {
    init: () => init10
  });
  function mountDisqus(el) {
    const shortname = el.dataset.commentsShortname;
    if (!shortname) return;
    const thread = document.createElement("div");
    thread.id = "disqus_thread";
    el.appendChild(thread);
    if (window.DISQUS) {
      window.DISQUS.reset({
        reload: true,
        config: function() {
          this.page.url = window.location.href;
          this.page.identifier = window.location.pathname;
        }
      });
      return;
    }
    const s = document.createElement("script");
    s.src = `https://${shortname}.disqus.com/embed.js`;
    s.setAttribute("data-timestamp", String(Date.now()));
    s.async = true;
    document.head.appendChild(s);
  }
  function mountUtterances(el) {
    const repo = el.dataset.commentsUtteranceRepo;
    if (!repo) return;
    const s = document.createElement("script");
    s.src = "https://utteranc.es/client.js";
    s.setAttribute("repo", repo);
    s.setAttribute("issue-term", "pathname");
    s.setAttribute("theme", "preferred-color-scheme");
    s.setAttribute("crossorigin", "anonymous");
    s.async = true;
    el.appendChild(s);
  }
  function mountGiscus(el) {
    const repo = el.dataset.commentsGiscusRepo;
    if (!repo) return;
    const share = el.dataset.commentsI18nShare === "on";
    const s = document.createElement("script");
    s.src = "https://giscus.app/client.js";
    s.setAttribute("data-repo", repo);
    s.setAttribute("data-repo-id", el.dataset.commentsGiscusRepoid || "");
    s.setAttribute("data-category", el.dataset.commentsGiscusCategory || "General");
    s.setAttribute("data-category-id", el.dataset.commentsGiscusCategoryid || "");
    s.setAttribute("data-mapping", "specific");
    const lang = document.documentElement.lang || "";
    const p = window.location.pathname;
    const prefix = lang ? `/${lang}` : "";
    const base = prefix && (p === prefix || p.startsWith(`${prefix}/`)) ? p === prefix ? "/" : p.slice(prefix.length) : p;
    const term = !share && lang ? `${lang}-${base.slice(1)}` : base;
    s.setAttribute("data-term", term);
    s.setAttribute("data-strict", "0");
    s.setAttribute("data-reactions-enabled", "1");
    s.setAttribute("data-emit-metadata", "0");
    s.setAttribute("data-theme", "preferred_color_scheme");
    const GISCUS_LANG = { "zh-hans": "zh-CN", "zh-hant": "zh-TW", "lzh": "zh-CN" };
    const giscusLang = GISCUS_LANG[document.documentElement.lang] || document.documentElement.lang || "zh-CN";
    s.setAttribute("data-lang", giscusLang);
    s.setAttribute("data-input-position", "top");
    s.setAttribute("data-loading", "eager");
    s.setAttribute("crossorigin", "anonymous");
    s.async = true;
    el.appendChild(s);
  }
  async function mountTwikoo(el) {
    const envId = el.dataset.commentsTwikooEnvid;
    if (!envId) return;
    try {
      await loadScript("https://cdn.jsdelivr.net/npm/twikoo/dist/twikoo.all.min.js");
    } catch (_e) {
      return;
    }
    if (!window.twikoo) return;
    window.twikoo.destroy(el.id);
    window.twikoo.init({ envId, el: el.id });
  }
  async function mountWaline(el) {
    const serverURL = el.dataset.commentsWalineServerurl;
    if (!serverURL) return;
    try {
      await loadScript("https://cdn.jsdelivr.net/npm/@waline/client@2/dist/waline.js");
    } catch (_e) {
      return;
    }
    if (!window.Waline) return;
    walineInstance?.destroy?.();
    el.innerHTML = "";
    walineInstance = window.Waline.init({
      el,
      serverURL,
      lang: document.documentElement.lang || "zh-CN"
    });
  }
  function init10() {
    const el = document.getElementById("comments");
    if (!el) return;
    const provider = el.dataset.commentsProvider;
    if (!PROVIDERS.has(provider)) return;
    switch (provider) {
      case "giscus":
        mountGiscus(el);
        break;
      case "utterances":
        mountUtterances(el);
        break;
      case "twikoo":
        mountTwikoo(el);
        break;
      case "waline":
        mountWaline(el);
        break;
      case "disqus":
        mountDisqus(el);
        break;
    }
  }
  var loadScript, walineInstance, PROVIDERS;
  var init_comments = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/comments.js"() {
      loadScript = (src) => new Promise((resolve2, reject) => {
        if (loadScript.loaded.has(src)) return resolve2();
        const s = document.createElement("script");
        s.src = src;
        s.async = true;
        s.onload = () => {
          loadScript.loaded.add(src);
          resolve2();
        };
        s.onerror = () => reject(new Error(`[comments] \u52A0\u8F7D\u811A\u672C\u5931\u8D25: ${src}`));
        document.head.appendChild(s);
      });
      loadScript.loaded = /* @__PURE__ */ new Set();
      walineInstance = null;
      PROVIDERS = /* @__PURE__ */ new Set(["giscus", "utterances", "twikoo", "waline", "disqus"]);
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/infinite.js
  var infinite_exports = {};
  __export(infinite_exports, {
    destroy: () => destroy3,
    init: () => init11
  });
  function parseDocument(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const grid = doc.querySelector(GRID_SEL);
    const pagination = doc.querySelector(PAGINATION_SEL);
    return { grid, pagination };
  }
  function appendPage(grid) {
    if (!grid) return false;
    if (!state.grid || !state.grid.isConnected) return false;
    const cards = Array.from(grid.children);
    if (!cards.length) return false;
    const frag = document.createDocumentFragment();
    cards.forEach((card) => {
      card.classList.add("infinite-page-enter");
      frag.appendChild(card);
    });
    state.grid.appendChild(frag);
    return true;
  }
  function prependPage(grid) {
    if (!grid) return false;
    if (!state.sentinelTop?.isConnected) return false;
    const cards = Array.from(grid.children);
    if (!cards.length) return false;
    const frag = document.createDocumentFragment();
    cards.forEach((card) => {
      card.classList.add("infinite-page-enter");
      frag.appendChild(card);
    });
    state.sentinelTop.after(frag);
    return true;
  }
  function isLive() {
    const p = state.pagination;
    if (!p) return false;
    if (!p.isConnected || !state.grid || !state.grid.isConnected) {
      destroy3();
      return false;
    }
    return true;
  }
  function syncUrlFromCurrent() {
    const p = state.pagination;
    if (!p || !p.isConnected || !history.replaceState) return;
    const current = Number(p.getAttribute("data-current-page")) || 1;
    const urls = (p.getAttribute("data-page-urls") || "").trim().split(/\s+/);
    const url = urls[current - 1];
    if (!url) return;
    const target = url.startsWith("/") ? url : `/${url}`;
    if (target !== location.pathname) {
      const prev = history.state || {};
      history.replaceState(
        { ...prev, url: target, random: Math.random(), source: "swup" },
        "",
        target
      );
    }
  }
  function syncAfterLoad(response, { side = "prev" } = {}) {
    const { pagination } = response;
    if (!pagination || !state.pagination?.isConnected) return;
    const setAttr = (name) => {
      if (pagination.hasAttribute(name)) {
        state.pagination.setAttribute(name, pagination.getAttribute(name));
      } else {
        state.pagination.removeAttribute(name);
      }
    };
    setAttr("data-current-page");
    setAttr(side === "next" ? "data-next-url" : "data-prev-url");
    const pageUrls = pagination.getAttribute("data-page-urls");
    if (pageUrls) state.pagination.setAttribute("data-page-urls", pageUrls);
    refreshControls();
  }
  function refreshControls() {
    const p = state.pagination;
    if (!p) return;
    const current = Number(p.getAttribute("data-current-page")) || 1;
    const total = Number(p.getAttribute("data-total-pages")) || 1;
    const urls = (p.getAttribute("data-page-urls") || "").trim().split(/\s+/);
    const input = p.querySelector("[data-infinite-page-input]");
    if (input && !state.pageInputDirty && document.activeElement !== input) {
      input.value = String(current);
    }
    const prevUrl = current > 1 ? urls[current - 2] || null : null;
    const nextUrl = current < total ? urls[current] || null : null;
    applyLinkState(p.querySelector("[data-infinite-prev]"), prevUrl);
    applyLinkState(p.querySelector("[data-infinite-next]"), nextUrl);
    syncUrlFromCurrent();
  }
  function applyLinkState(el, url) {
    if (!el) return;
    el.classList.toggle("is-muted", !url);
    el.setAttribute("aria-disabled", String(!url));
    if (url) {
      if (el.tagName === "A") el.setAttribute("href", url);
    } else if (el.tagName === "A") {
      el.removeAttribute("href");
    }
  }
  async function fetchPage(url) {
    const res = await fetch(url, {
      headers: { accept: "text/html", "x-requested-with": "infinite-scroll" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseDocument(await res.text());
  }
  function atTail() {
    const docEl = document.documentElement;
    return window.innerHeight + window.scrollY >= docEl.scrollHeight - 2;
  }
  function getPullEl() {
    if (state.pullEl) return state.pullEl;
    const wrap = document.createElement("div");
    wrap.className = "infinite-pull";
    wrap.setAttribute("data-infinite-pull", "");
    const inner = document.createElement("div");
    inner.setAttribute("data-infinite-pull-inner", "");
    const text = document.createElement("div");
    text.setAttribute("data-infinite-pull-text", "");
    text.setAttribute("aria-hidden", "true");
    inner.appendChild(text);
    wrap.appendChild(inner);
    document.body.appendChild(wrap);
    const st = getComputedStyle(document.body);
    let bg = st.backgroundColor;
    if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") {
      bg = getComputedStyle(document.documentElement).backgroundColor;
    }
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
      wrap.style.backgroundColor = bg;
    }
    state.pullEl = wrap;
    state.pullInner = inner;
    state.pullText = text;
    return wrap;
  }
  function renderPull() {
    const el = getPullEl();
    const amount = Math.max(0, Math.floor(overscroll));
    el.style.height = `${amount}px`;
    if (amount <= 0) return;
    document.body.setAttribute("data-infinite-pulling", "");
    state.pullText.textContent = state.nextFinished ? PULL_TEXT_END : PULL_TEXT_NEXT;
    const t = Math.min(1, 0.1 + amount / pullThreshold() * 0.9);
    state.pullText.style.opacity = String(t);
    keepPinned();
  }
  function keepPinned() {
    window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight);
  }
  function pullThreshold() {
    return (window.innerHeight || document.documentElement.clientHeight) * PULL_THRESHOLD_FRACTION;
  }
  function cancelSettle() {
    if (state.settleRaf != null) {
      cancelAnimationFrame(state.settleRaf);
      state.settleRaf = null;
      overscroll = state.pullEl ? Number.parseFloat(state.pullEl.style.height || "0") : 0;
    }
  }
  function commitPull() {
    if (state.pullCommitted) return;
    state.pullCommitted = true;
    settlePull();
    if (state.nextFinished) {
      state.pullCommitted = false;
      return;
    }
    loadNext();
  }
  function settlePull() {
    if (state.settleRaf != null) return;
    const el = state.pullEl;
    const start = el ? Number.parseFloat(el.style.height || "0") : 0;
    if (!el || start <= 0.5) {
      finishPull();
      return;
    }
    const t0 = performance.now();
    const duration = Math.min(PULL_SETTLE_MAX, PULL_SETTLE_BASE + start * PULL_SETTLE_GAIN);
    const easeOut = (u) => 1 - Math.pow(1 - u, 3);
    const step = () => {
      const u = Math.min(1, (performance.now() - t0) / duration);
      const h = start * (1 - easeOut(u));
      if (h > 0.5) {
        el.style.height = `${h}px`;
        keepPinned();
        state.settleRaf = requestAnimationFrame(step);
      } else {
        state.settleRaf = null;
        finishPull();
      }
    };
    state.settleRaf = requestAnimationFrame(step);
  }
  function finishPull({ soft = false } = {}) {
    clearTimeout(state.pullTimer);
    if (soft && state.settleRaf != null) return;
    cancelSettle();
    overscroll = 0;
    wheelTailUntil = performance.now() + WHEEL_TAIL_MS;
    const el = state.pullEl;
    if (el) {
      el.style.height = "0px";
      const t = state.pullText;
      if (t) t.style.opacity = "";
    }
    document.body.removeAttribute("data-infinite-pulling");
  }
  function resetPull() {
    if (state.pullCommitted || state.loading || overscroll <= 0) return;
    settlePull();
  }
  function armPullReset() {
    clearTimeout(state.pullTimer);
    state.pullTimer = setTimeout(resetPull, 1500);
  }
  function onWheel(e) {
    if (!isLive()) return;
    if (!atTail()) {
      if (e.deltaY < 0 && window.scrollY <= TOP_TRIGGER_ZONE) requestPrev();
      finishPull();
      return;
    }
    const delta = e.deltaY;
    if (Math.abs(delta) < 1) return;
    if (state.settleRaf != null) {
      e.preventDefault();
      return;
    }
    if (delta < 0 && window.scrollY <= TOP_TRIGGER_ZONE && overscroll <= 0) {
      requestPrev();
      return;
    }
    if (delta < 0) {
      if (overscroll <= 0) return;
      e.preventDefault();
      if (state.pullCommitted) return;
      overscroll = Math.max(0, overscroll + delta);
      renderPull();
      armPullReset();
      if (overscroll <= 0) finishPull();
      return;
    }
    e.preventDefault();
    if (state.pullCommitted) return;
    const step = Math.min(delta, WHEEL_STEP_MAX);
    const gained = performance.now() < wheelTailUntil ? step * WHEEL_TAIL_GAIN : step;
    overscroll = Math.min(
      overscroll + gained,
      pullThreshold() * PULL_OVERRUN
    );
    renderPull();
    armPullReset();
    if (overscroll >= pullThreshold()) commitPull();
  }
  function onTouchMove(e) {
    if (!isLive() || !e.touches) return;
    const y = e.touches[0].clientY;
    if (touchStartY == null) touchStartY = y;
    const dy = touchStartY - y;
    touchStartY = y;
    if (!atTail()) {
      if (dy < 0 && window.scrollY <= TOP_TRIGGER_ZONE) {
        e.preventDefault();
        requestPrev();
      }
      finishPull();
      return;
    }
    if (dy < 0 && window.scrollY <= TOP_TRIGGER_ZONE) {
      e.preventDefault();
      requestPrev();
      return;
    }
    if (dy > 0) e.preventDefault();
    if (state.pullCommitted) return;
    cancelSettle();
    overscroll = Math.max(0, Math.min(overscroll + dy, pullThreshold() * PULL_OVERRUN));
    renderPull();
    if (overscroll >= pullThreshold()) commitPull();
  }
  function onTouchEnd() {
    touchStartY = null;
    clearTimeout(state.pullTimer);
    state.pullTimer = null;
    resetPull();
  }
  function checkScroll() {
    if (!isLive()) return;
    if (jumpScrollSettling()) return;
    if (window.scrollY <= TOP_TRIGGER_ZONE) {
      if (!state.loading && state.prevArmed && !state.prevFinished) {
        if (directionLocked("prev")) return;
        state.prevArmed = false;
        loadPrev();
      }
    } else {
      state.prevArmed = true;
    }
  }
  function directionLocked(dir) {
    const base = dir === "prev" ? Math.max(state.prevCommittedAt, state.nextCommittedAt) : state.nextCommittedAt;
    return performance.now() - base < DIRECTION_LOCK_MS;
  }
  function jumpScrollSettling() {
    if (!state.jumpAt) return false;
    return performance.now() - state.jumpAt < JUMP_SCROLL_SETTLE_MS;
  }
  function requestPrev() {
    if (!isLive()) return;
    if (jumpScrollSettling()) return;
    if (state.loading || state.prevFinished) return;
    if (directionLocked("prev")) return;
    if (performance.now() - state.prevRequestedAt < PREV_GESTURE_COOLDOWN) return;
    state.prevRequestedAt = performance.now();
    state.prevArmed = false;
    loadPrev();
  }
  async function loadNext({ viaButton = false } = {}) {
    if (state.loading || state.nextFinished) return;
    if (!isLive()) return;
    const p = state.pagination;
    const url = p && p.getAttribute("data-next-url");
    if (!url) {
      state.nextFinished = true;
      setStatus("end");
      return;
    }
    const epoch = state.epoch;
    state.nextCommittedAt = performance.now();
    state.loading = true;
    setStatus("loading");
    try {
      const response = await fetchPage(url);
      if (epoch !== state.epoch || !isLive()) return;
      const firstCard = response.grid && response.grid.children[0];
      if (!appendPage(response.grid)) {
        state.nextFinished = true;
        setStatus("end");
        return;
      }
      const loadedPage = Number(response.pagination?.getAttribute("data-current-page")) || 0;
      if (loadedPage) {
        state.stackedPages.add(loadedPage);
        if (firstCard && firstCard.isConnected) {
          state.pageStarts.set(
            loadedPage,
            firstCard.getBoundingClientRect().top + window.scrollY
          );
        }
      }
      syncAfterLoad(response, { side: "next" });
      state.nextFinished = !(response.pagination && response.pagination.hasAttribute("data-next-url"));
      setStatus(state.nextFinished ? "end" : "idle");
      if (viaButton && loadedPage) scrollToPageStart(loadedPage);
    } catch (_e) {
      setStatus("error");
    } finally {
      if (epoch !== state.epoch) return;
      state.loading = false;
      if (!isLive()) return;
      state.pullCommitted = false;
      finishPull();
      maybeAutoPrev();
    }
  }
  async function loadPrev({ viaButton = false } = {}) {
    if (state.loading || state.prevFinished) return;
    if (!isLive()) return;
    const p = state.pagination;
    const url = p && p.getAttribute("data-prev-url");
    if (!url) {
      state.prevFinished = true;
      return;
    }
    const anchor = state.sentinelTop && state.sentinelTop.nextElementSibling;
    const anchorTop = anchor ? anchor.getBoundingClientRect().top : null;
    state.prevCommittedAt = performance.now();
    const epoch = state.epoch;
    state.prevArmed = false;
    state.loading = true;
    setStatus("loading");
    try {
      const response = await fetchPage(url);
      if (epoch !== state.epoch || !isLive()) return;
      const beforeScrollHeight = document.documentElement.scrollHeight;
      if (!prependPage(response.grid)) {
        state.prevFinished = true;
        setStatus("idle");
        return;
      }
      const loadedPage = Number(response.pagination?.getAttribute("data-current-page")) || 0;
      if (loadedPage) {
        state.stackedPages.add(loadedPage);
        const firstCard = state.sentinelTop?.nextElementSibling;
        if (firstCard) {
          state.pageStarts.set(
            loadedPage,
            firstCard.getBoundingClientRect().top + window.scrollY
          );
        }
        const added = document.documentElement.scrollHeight - beforeScrollHeight;
        if (added > 0) {
          for (const [page, start] of state.pageStarts) {
            if (page !== loadedPage) state.pageStarts.set(page, start + added);
          }
        }
      }
      syncAfterLoad(response);
      state.prevFinished = !(response.pagination && response.pagination.hasAttribute("data-prev-url"));
      if (viaButton && loadedPage) {
        scrollToPageStart(loadedPage);
      } else if (anchor && anchor.isConnected && anchorTop != null) {
        const top = anchor.getBoundingClientRect().top;
        const dy = top - anchorTop;
        if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: "auto" });
      }
      if (state.nextFinished) setStatus("end");
      else setStatus("idle");
    } catch (_e) {
      setStatus("error");
    } finally {
      if (epoch !== state.epoch) return;
      state.loading = false;
    }
  }
  function setStatus(next) {
    if (!state.pagination?.isConnected) return;
    state.pagination.setAttribute("data-state", next);
    const statusEl = state.pagination.querySelector("[data-infinite-status]");
    if (!statusEl) return;
    statusEl.textContent = state.pagination.getAttribute(`data-status-${next}`) || "";
    statusEl.hidden = next === "idle";
  }
  function maybeAutoPrev() {
    const s = state.sentinelTop;
    if (!s) return;
    if (!state.prevArmed || state.prevFinished || state.loading) return;
    const r = s.getBoundingClientRect();
    if (r.top > TOP_TRIGGER_ZONE) return;
    if (r.bottom < 0) return;
    if (directionLocked("prev")) return;
    state.prevArmed = false;
    loadPrev();
  }
  function handleTop(entries) {
    if (jumpScrollSettling()) return;
    const anyIn = entries.some((entry) => entry.isIntersecting);
    if (anyIn) {
      const inZone = entries.some(
        (entry) => entry.isIntersecting && entry.boundingClientRect.top < TOP_TRIGGER_ZONE
      );
      if (inZone && !state.loading && state.prevArmed) {
        if (directionLocked("prev")) return;
        state.prevArmed = false;
        loadPrev();
      }
    } else {
      state.prevArmed = true;
    }
  }
  function bindJump() {
    const p = state.pagination;
    const form = p.querySelector("[data-infinite-jump]");
    const input = p.querySelector("[data-infinite-page-input]");
    if (!form || !input) return;
    let pendingJumpValue = null;
    let jumpIntended = false;
    const jumpBtn = form.querySelector('button[type="submit"]') || form.querySelector("button");
    const go = () => {
      if (state.jumpPending) return;
      const total = Number(p.getAttribute("data-total-pages")) || 1;
      const current = Number(p.getAttribute("data-current-page")) || 1;
      const raw = pendingJumpValue !== null ? pendingJumpValue : input.value;
      const target = Math.min(Math.max(1, Math.round(Number(raw) || current)), total);
      state.pageInputDirty = false;
      pendingJumpValue = null;
      jumpIntended = false;
      input.value = String(target);
      if (target === current) return;
      const urls = (p.getAttribute("data-page-urls") || "").trim().split(/\s+/);
      const url = urls[target - 1];
      if (!url) return;
      state.jumpPending = true;
      state.jumpAt = performance.now();
      state.epoch += 1;
      state.loading = false;
      const a = document.createElement("a");
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => {
        state.jumpPending = false;
      }, JUMP_PENDING_RETRY_MS);
    };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      go();
    });
    form.dataset.jumpHandled = "infinite";
    if (jumpBtn) {
      jumpBtn.addEventListener("pointerdown", () => {
        jumpIntended = true;
      });
      jumpBtn.addEventListener("mousedown", () => {
        jumpIntended = true;
      });
      jumpBtn.addEventListener("touchstart", () => {
        jumpIntended = true;
      }, { passive: true });
    }
    input.addEventListener("input", () => {
      state.pageInputDirty = true;
      pendingJumpValue = input.value;
    });
    input.addEventListener("blur", () => {
      state.pageInputDirty = false;
      if (jumpIntended) {
        jumpIntended = false;
        return;
      }
      pendingJumpValue = null;
      jumpIntended = false;
      refreshControls();
    });
    input.addEventListener("focus", () => input.select());
  }
  function stepAdjacent(dir) {
    if (!isLive() || state.loading) return;
    const p = state.pagination;
    const current = Number(p.getAttribute("data-current-page")) || 1;
    const target = dir === "next" ? current + 1 : current - 1;
    if (target < 1) return;
    if (state.stackedPages.has(target)) {
      shiftCurrent(target);
      return;
    }
    const url = dir === "next" ? p.getAttribute("data-next-url") : p.getAttribute("data-prev-url");
    if (!url) return;
    if (dir === "next") loadNext({ viaButton: true });
    else loadPrev({ viaButton: true });
  }
  function stickyHeaderOffset() {
    const nav = document.querySelector("[data-floating-nav]");
    const navH = nav ? nav.getBoundingClientRect().height : 0;
    const pxPerRem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return navH + pxPerRem;
  }
  function scrollToPageStart(page) {
    const top = state.pageStarts.get(Number(page));
    if (top == null) return;
    state.prevArmed = false;
    window.scrollTo({ top: Math.max(0, top - stickyHeaderOffset()), behavior: "auto" });
  }
  function shiftCurrent(target) {
    const p = state.pagination;
    if (!p || !p.isConnected) return;
    p.setAttribute("data-current-page", String(target));
    refreshControls();
    state.prevArmed = false;
    scrollToPageStart(target);
  }
  function bindButtons() {
    const p = state.pagination;
    const prevEl = p.querySelector("[data-infinite-prev]");
    const nextEl = p.querySelector("[data-infinite-next]");
    const bindOne = (el, dir) => {
      if (!el) return;
      el.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        stepAdjacent(dir);
      });
    };
    bindOne(prevEl, "prev");
    bindOne(nextEl, "next");
  }
  function destroy3() {
    state.epoch += 1;
    if (scrollListener) {
      window.removeEventListener("scroll", scrollListener);
      scrollListener = null;
    }
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("touchend", onTouchEnd);
    clearTimeout(state.pullTimer);
    state.pullTimer = null;
    cancelSettle();
    state.topObserver?.disconnect();
    state.topObserver = null;
    state.sentinelTop?.remove();
    state.sentinelTop = null;
    if (state.pullEl) {
      state.pullEl.remove();
      state.pullEl = null;
    }
    state.pullInner = null;
    state.pullText = null;
    state.pagination = null;
    state.grid = null;
    state.nextFinished = false;
    state.prevFinished = false;
    state.loading = false;
    state.prevArmed = false;
    state.pullCommitted = false;
    state.nextCommittedAt = 0;
    state.prevCommittedAt = 0;
    state.prevRequestedAt = 0;
    state.pageInputDirty = false;
    state.jumpPending = false;
    state.stackedPages.clear();
    state.pageStarts.clear();
    overscroll = 0;
    touchStartY = null;
    wheelTailUntil = 0;
    document.documentElement.style.overscrollBehaviorY = "";
  }
  var PAGINATION_SEL, GRID_SEL, TOP_SENTINEL_ATTR, TOP_TRIGGER_ZONE, PULL_THRESHOLD_FRACTION, PULL_OVERRUN, PULL_SETTLE_BASE, PULL_SETTLE_GAIN, PULL_SETTLE_MAX, PULL_TEXT_NEXT, PULL_TEXT_END, DIRECTION_LOCK_MS, JUMP_SCROLL_SETTLE_MS, PREV_GESTURE_COOLDOWN, JUMP_PENDING_RETRY_MS, WHEEL_STEP_MAX, WHEEL_TAIL_MS, WHEEL_TAIL_GAIN, state, overscroll, touchStartY, wheelTailUntil, scrollListener, init11;
  var init_infinite = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/infinite.js"() {
      PAGINATION_SEL = "[data-infinite-pagination]";
      GRID_SEL = "[data-infinite-grid]";
      TOP_SENTINEL_ATTR = "data-infinite-sentinel-top";
      TOP_TRIGGER_ZONE = 260;
      PULL_THRESHOLD_FRACTION = 3 / 10;
      PULL_OVERRUN = 1.6;
      PULL_SETTLE_BASE = 160;
      PULL_SETTLE_GAIN = 0.35;
      PULL_SETTLE_MAX = 420;
      PULL_TEXT_NEXT = "\u2191\u2191(\u2022\u0300\u1D17\u2022\u0301)\u0648 \u4E0A\u6ED1\u770B\u66F4\u591A";
      PULL_TEXT_END = "(\uFFE3\u25BD\uFFE3)~* \u5230\u5E95\u5566\uFF0C\u6211\u662F\u6709\u5E95\u7EBF\u7684";
      DIRECTION_LOCK_MS = 600;
      JUMP_SCROLL_SETTLE_MS = 1200;
      PREV_GESTURE_COOLDOWN = 300;
      JUMP_PENDING_RETRY_MS = 1200;
      WHEEL_STEP_MAX = 150;
      WHEEL_TAIL_MS = 400;
      WHEEL_TAIL_GAIN = 0.5;
      state = {
        pagination: null,
        // 分页容器元素（data-infinite-pagination）
        grid: null,
        // 卡片网格容器（data-infinite-grid）
        sentinelTop: null,
        // 顶部哨兵（JS 插入，始终位于已加载列表最顶端）
        loading: false,
        // 并发锁：一次只允许一页在途
        nextFinished: false,
        // 已加载到列表末尾
        prevFinished: false,
        // 已加载到列表开头
        prevArmed: false,
        // 顶部触发臂：哨兵离开触发区间后重新上膛，防止追加载连发
        nextCommittedAt: 0,
        // 最近一次确认加载下一页的时间戳（方向互斥基准）
        prevCommittedAt: 0,
        // 最近一次确认加载上一页的时间戳（与下一页对称：加载上一页
        // 完成后的滚动补偿滚动会经顶部触发区，需同样开互斥冷窗防连退多页）
        prevRequestedAt: 0,
        // 最近一次显式下拉触发上一页的时间戳（手势防抖）
        pageInputDirty: false,
        // 页码输入框脏态：用户正在编辑期间，异步状态同步不得覆盖其值
        jumpPending: false,
        // 跳转防重守卫：一次跳转在途时忽略重复提交
        jumpAt: 0,
        // 最近一次页码跳转的发起时间戳（模块级、跨实例保留）：
        // 跳转走 swup SPA 整页导航，scroll-plugin 前进导航会用
        // smooth 动画把视口滚回顶部，该动画自上而下流经顶部触发区
        // （scrollY 尚大时哨兵离视口 → prevArmed 武装，回落到 0 时
        // 触发 loadPrev），会把刚跳到的页码又回退一页（输入 5 停 4）。
        // 据此开「跳转后滚动回位抑制窗口」，期间忽略上一页自动触发
        epoch: 0,
        // 实例代次：每次 init()/destroy() 递增。fetch 在途期间
        // SPA 换页会重绑 state 引用，旧页在途响应返回后按代次
        // 比对即可识别「旧实例残留」，杜绝把旧页数据写进新页
        stackedPages: /* @__PURE__ */ new Set(),
        // 已就地叠加载的页码集合（页面非修改性；跳转原位不含）
        pageStarts: /* @__PURE__ */ new Map(),
        // 已叠加载各页码「首张卡片」的文档坐标（绝对 scrollY），
        // 供上一页/下一页按钮导航定位到目标页内容起始处
        topObserver: null,
        // 顶部观察器
        pullEl: null,
        // 底部上拉空白区（JS 动态注入文档流末尾，高度随手势变化）
        pullInner: null,
        // 空白区内提示文字容器
        pullText: null,
        // 提示文字（「上滑看更多」/「到底啦」）
        pullTimer: null,
        // 手势空闲复位定时器
        pullCommitted: false,
        // 已确认触发本页加载（防重复提交）
        settleRaf: null
        // 回弹动画 rAF 句柄（销毁时取消）
      };
      overscroll = 0;
      touchStartY = null;
      wheelTailUntil = 0;
      scrollListener = null;
      init11 = () => {
        if (state.topObserver) destroy3();
        state.epoch += 1;
        state.pagination = document.querySelector(PAGINATION_SEL);
        state.grid = document.querySelector(GRID_SEL);
        if (!state.pagination || !state.grid) {
          destroy3();
          return { destroy: destroy3 };
        }
        state.sentinelTop = state.grid.querySelector(`[${TOP_SENTINEL_ATTR}]`);
        if (!state.sentinelTop) {
          state.sentinelTop = document.createElement("span");
          state.sentinelTop.setAttribute(TOP_SENTINEL_ATTR, "");
          state.sentinelTop.setAttribute("aria-hidden", "true");
          state.grid.prepend(state.sentinelTop);
        }
        state.nextFinished = !state.pagination.hasAttribute("data-next-url");
        state.prevFinished = !state.pagination.hasAttribute("data-prev-url");
        state.loading = false;
        state.prevArmed = false;
        state.pullCommitted = false;
        state.nextCommittedAt = 0;
        state.prevCommittedAt = 0;
        state.prevRequestedAt = 0;
        state.pageInputDirty = false;
        state.jumpPending = false;
        state.stackedPages = /* @__PURE__ */ new Set([
          Number(state.pagination.getAttribute("data-current-page")) || 1
        ]);
        state.pageStarts = /* @__PURE__ */ new Map();
        const firstCardEl = state.sentinelTop?.nextElementSibling || state.grid.firstElementChild;
        state.pageStarts.set(
          Number(state.pagination.getAttribute("data-current-page")) || 1,
          firstCardEl ? firstCardEl.getBoundingClientRect().top + window.scrollY : 0
        );
        overscroll = 0;
        document.documentElement.style.overscrollBehaviorY = "none";
        bindJump();
        bindButtons();
        refreshControls();
        state.topObserver = new IntersectionObserver(handleTop, { threshold: 0 });
        state.topObserver.observe(state.sentinelTop);
        setStatus("idle");
        if (!scrollListener) {
          scrollListener = () => {
            if (!isLive()) return;
            checkScroll();
            if (!atTail() && state.pagination?.getAttribute("data-state") === "end") {
              setStatus("idle");
            } else if (atTail() && state.nextFinished && state.pagination?.getAttribute("data-state") === "idle") {
              setStatus("end");
            }
          };
          window.addEventListener("scroll", scrollListener, { passive: true });
        }
        window.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        window.addEventListener("touchend", onTouchEnd, { passive: true });
        return { destroy: destroy3 };
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/pagination-jump.js
  var pagination_jump_exports = {};
  __export(pagination_jump_exports, {
    init: () => init12
  });
  function onSubmit(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const form = target.closest("[data-infinite-jump]");
    if (!form || form !== target) return;
    if (form.dataset.jumpHandled === "infinite") return;
    event.preventDefault();
    const nav = form.closest("[data-infinite-pagination]");
    const input = form.querySelector("[data-infinite-page-input]");
    const total = Number(nav && nav.getAttribute("data-total-pages")) || 1;
    const current = Number(nav && nav.getAttribute("data-current-page")) || 1;
    const targetPage = Math.min(
      Math.max(1, Math.round(Number(input && input.value || current))),
      total
    );
    if (input) input.value = String(targetPage);
    if (!nav || targetPage === current) return;
    const urls = (nav.getAttribute("data-page-urls") || "").trim().split(/\s+/);
    const url = urls[targetPage - 1];
    if (!url) return;
    window.location.assign(url);
  }
  var attached, init12;
  var init_pagination_jump = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/pagination-jump.js"() {
      attached = false;
      init12 = () => {
        if (!attached) {
          attached = true;
          document.addEventListener("submit", onSubmit);
        }
        return { destroy: () => {
        } };
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/topbar.js
  var topbar_exports = {};
  __export(topbar_exports, {
    cleanup: () => cleanup3,
    init: () => init13
  });
  var DRAWER_OPEN, SEARCH_OPEN, SEL_DRAWER_TOGGLE, SEL_SEARCH_TOGGLE, SEL_SEARCH_UI, SEL_SIDENAV, SEL_SIDENAV_MAIN, SWIPE_DX, SWIPE_RATIO, backdrop, onDocClick3, onDocCaptureClick, onKeydown, onContentReplaced, onDocSwipeStart, onDocSwipeMove, onDocSwipeEnd, swipe, bodyHas, bodySet, syncDrawerAria, closeDrawer, closeSearch, toggleDrawer, toggleSearch, onClick, onClickCapture, touchById, onSwipeStart, onSwipeMove, onSwipeEnd, onKey3, ensureBackdrop, syncSidenav, init13, cleanup3;
  var init_topbar = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/topbar.js"() {
      DRAWER_OPEN = "nav-drawer-open";
      SEARCH_OPEN = "search-open";
      SEL_DRAWER_TOGGLE = "[data-nav-drawer-toggle]";
      SEL_SEARCH_TOGGLE = "[data-search-toggle]";
      SEL_SEARCH_UI = "[data-search]";
      SEL_SIDENAV = ".xhs-sidenav";
      SEL_SIDENAV_MAIN = "#xhs-sidenav-main";
      SWIPE_DX = 40;
      SWIPE_RATIO = 1.2;
      backdrop = null;
      onDocClick3 = null;
      onDocCaptureClick = null;
      onKeydown = null;
      onContentReplaced = null;
      onDocSwipeStart = null;
      onDocSwipeMove = null;
      onDocSwipeEnd = null;
      swipe = null;
      bodyHas = (cls) => document.body.classList.contains(cls);
      bodySet = (cls, on) => document.body.classList.toggle(cls, on);
      syncDrawerAria = () => {
        const btn = document.querySelector(SEL_DRAWER_TOGGLE);
        if (btn) btn.setAttribute("aria-expanded", String(bodyHas(DRAWER_OPEN)));
      };
      closeDrawer = () => {
        bodySet(DRAWER_OPEN, false);
        syncDrawerAria();
      };
      closeSearch = () => bodySet(SEARCH_OPEN, false);
      toggleDrawer = () => {
        bodySet(DRAWER_OPEN, !bodyHas(DRAWER_OPEN));
        syncDrawerAria();
      };
      toggleSearch = () => {
        const open2 = !bodyHas(SEARCH_OPEN);
        bodySet(SEARCH_OPEN, open2);
        if (open2) {
          const input = document.querySelector("[data-search-input]");
          if (input) requestAnimationFrame(() => input.focus());
        }
      };
      onClick = (event) => {
        if (event.target.closest(SEL_DRAWER_TOGGLE)) {
          toggleDrawer();
          return;
        }
        if (event.target.closest(SEL_SEARCH_TOGGLE)) {
          toggleSearch();
          return;
        }
        if (bodyHas(DRAWER_OPEN) && event.target.closest(".xhs-sidenav a")) {
          closeDrawer();
          return;
        }
        if (bodyHas(DRAWER_OPEN) && !event.target.closest(".xhs-sidenav")) {
          closeDrawer();
          return;
        }
        if (bodyHas(SEARCH_OPEN) && !event.target.closest(SEL_SEARCH_UI)) closeSearch();
      };
      onClickCapture = (event) => {
        if (!bodyHas(DRAWER_OPEN)) return;
        const t = event.target;
        if (!t || typeof t.closest !== "function") return;
        if (t.closest(SEL_DRAWER_TOGGLE) || t.closest(SEL_SEARCH_TOGGLE)) return;
        if (t.closest(SEL_SIDENAV)) return;
        if (t.closest("a[href]")) {
          event.preventDefault();
          event.stopPropagation();
          closeDrawer();
        }
      };
      touchById = (event, id) => {
        const list = event.changedTouches && event.changedTouches.length ? event.changedTouches : event.touches;
        if (!list) return null;
        for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
        return null;
      };
      onSwipeStart = (event) => {
        if (!bodyHas(DRAWER_OPEN)) return;
        const t = event.changedTouches && event.changedTouches[0];
        if (!t) return;
        swipe = { id: t.identifier, x: t.clientX, y: t.clientY };
      };
      onSwipeMove = (event) => {
        if (!swipe) return;
        const t = touchById(event, swipe.id);
        if (!t) return;
        const dx = t.clientX - swipe.x;
        const dy = t.clientY - swipe.y;
        if (dx < -SWIPE_DX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO) {
          swipe = null;
          closeDrawer();
        }
      };
      onSwipeEnd = (event) => {
        if (swipe && touchById(event, swipe.id)) swipe = null;
      };
      onKey3 = (event) => {
        if (event.key !== "Escape") return;
        if (bodyHas(DRAWER_OPEN)) closeDrawer();
        if (bodyHas(SEARCH_OPEN)) closeSearch();
      };
      ensureBackdrop = () => {
        if (backdrop) return;
        backdrop = document.createElement("div");
        backdrop.className = "xhs-nav-backdrop";
        backdrop.setAttribute("aria-hidden", "true");
        document.body.appendChild(backdrop);
      };
      syncSidenav = () => {
        const main = document.querySelector("#main-content");
        const isPage = !!(main && main.querySelector("article"));
        bodySet("is-page", isPage);
        bodySet("is-list", !isPage);
        const sidenav = document.querySelector(SEL_SIDENAV_MAIN);
        if (!sidenav) return;
        const current = window.location.pathname.replace(/\/+$/, "") || "/";
        sidenav.querySelectorAll("nav a[href]").forEach((a) => {
          const target = a.pathname.replace(/\/+$/, "") || "/";
          const on = target === current ? "page" : false;
          a.classList.toggle("active", Boolean(on));
          if (on) a.setAttribute("aria-current", "page");
          else a.removeAttribute("aria-current");
        });
      };
      init13 = () => {
        ensureBackdrop();
        if (onContentReplaced) return { destroy: cleanup3 };
        onDocClick3 = onClick;
        onDocCaptureClick = onClickCapture;
        onKeydown = onKey3;
        onDocSwipeStart = onSwipeStart;
        onDocSwipeMove = onSwipeMove;
        onDocSwipeEnd = onSwipeEnd;
        document.addEventListener("click", onDocClick3);
        document.addEventListener("click", onDocCaptureClick, true);
        document.addEventListener("keydown", onKeydown);
        document.addEventListener("touchstart", onDocSwipeStart);
        document.addEventListener("touchmove", onDocSwipeMove, { passive: true });
        document.addEventListener("touchend", onDocSwipeEnd);
        document.addEventListener("touchcancel", onDocSwipeEnd);
        onContentReplaced = syncSidenav;
        document.addEventListener("theme:content-replaced", onContentReplaced);
        return { destroy: cleanup3 };
      };
      cleanup3 = () => {
        if (!onDocClick3) return;
        document.removeEventListener("click", onDocClick3);
        document.removeEventListener("click", onDocCaptureClick, true);
        document.removeEventListener("keydown", onKeydown);
        document.removeEventListener("touchstart", onDocSwipeStart);
        document.removeEventListener("touchmove", onDocSwipeMove);
        document.removeEventListener("touchend", onDocSwipeEnd);
        document.removeEventListener("touchcancel", onDocSwipeEnd);
        onDocClick3 = null;
        onDocCaptureClick = null;
        onKeydown = null;
        onDocSwipeStart = null;
        onDocSwipeMove = null;
        onDocSwipeEnd = null;
        swipe = null;
        if (onContentReplaced) {
          document.removeEventListener("theme:content-replaced", onContentReplaced);
          onContentReplaced = null;
        }
        if (backdrop) {
          backdrop.remove();
          backdrop = null;
        }
        bodySet(DRAWER_OPEN, false);
        bodySet(SEARCH_OPEN, false);
        syncDrawerAria();
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/prevnext.js
  var prevnext_exports = {};
  __export(prevnext_exports, {
    destroy: () => destroy4,
    init: () => init14
  });
  function init14() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", onClick2);
    document.addEventListener("click", onTotopClick);
    document.addEventListener("pointerdown", pressOn);
    document.addEventListener("pointerup", pressOff);
    document.addEventListener("pointercancel", pressOff);
    document.addEventListener("pointerleave", pressOff);
    onReplaced = () => {
      toggleBody(false);
      pressOff();
    };
    document.addEventListener("theme:content-replaced", onReplaced);
  }
  function destroy4() {
    if (!bound) return;
    bound = false;
    document.removeEventListener("click", onClick2);
    document.removeEventListener("click", onTotopClick);
    document.removeEventListener("pointerdown", pressOn);
    document.removeEventListener("pointerup", pressOff);
    document.removeEventListener("pointercancel", pressOff);
    document.removeEventListener("pointerleave", pressOff);
    if (onReplaced) document.removeEventListener("theme:content-replaced", onReplaced);
    onReplaced = null;
    pressOff();
    toggleBody(false);
  }
  var toggleBody, NARROW, INTERACTIVE, onClick2, bound, onReplaced, PRESS_SURFACES, pressedEl, pressOn, pressOff, onTotopClick;
  var init_prevnext = __esm({
    "ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/prevnext.js"() {
      toggleBody = (on) => document.body.classList.toggle("chrome-hidden", on);
      NARROW = "(max-width: 768px)";
      INTERACTIVE = 'a, button, [role="button"], input, select, textarea, label, header[data-floating-nav], footer, .page-prevnext__link, .page-totop, .xhs-sidenav';
      onClick2 = (e) => {
        if (!window.matchMedia(NARROW).matches) return;
        const nav = document.querySelector(".page-prevnext") || document.querySelector(".page-totop");
        if (!nav) return;
        if (!(e.target instanceof Element)) return;
        if (e.target.closest(INTERACTIVE)) return;
        const sel = window.getSelection && window.getSelection();
        if (sel && String(sel).length) return;
        if (document.body.classList.contains("nav-drawer-open")) return;
        if (document.body.classList.contains("search-open")) return;
        toggleBody(!document.body.classList.contains("chrome-hidden"));
      };
      bound = false;
      onReplaced = null;
      PRESS_SURFACES = ".page-prevnext__link, .page-totop";
      pressedEl = null;
      pressOn = (e) => {
        if (e.button !== 0) return;
        const el = e.target.closest(PRESS_SURFACES);
        if (!el) return;
        pressedEl = el;
        pressedEl.classList.add("is-pressed");
      };
      pressOff = () => {
        if (!pressedEl) return;
        pressedEl.classList.remove("is-pressed");
        pressedEl = null;
      };
      onTotopClick = (e) => {
        const btn = e.target.closest("[data-totop]");
        if (!btn) return;
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
        if (e.detail > 0) btn.blur();
      };
    }
  });

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/core/init.js
  init_dom_utils();
  init_event_bus();
  var markReady = () => {
    const root = document.documentElement;
    if (root) {
      root.classList.add("is-ready");
      root.classList.remove("is-loading");
    }
  };
  var init = () => {
    ready(() => {
      document.documentElement.classList.add("is-loading");
      markReady();
      bus.emit("theme:init", {});
      bus.emit("theme:ready", {});
    });
  };
  if (typeof window !== "undefined") {
    window.__HUGO_THEME__ = { bus, ready, $, markReady };
  }

  // ns-hugo-imp:/Users/schore/zscodes/Noochemist/themes/HugoMedia/assets/js/features/index.js
  async function loadModule(name) {
    switch (name) {
      case "darkmode":
        return Promise.resolve().then(() => (init_darkmode(), darkmode_exports));
      case "toc":
        return Promise.resolve().then(() => (init_toc(), toc_exports));
      case "codecopy":
        return Promise.resolve().then(() => (init_code_copy(), code_copy_exports));
      case "smoothscroll":
        return Promise.resolve().then(() => (init_smooth_scroll(), smooth_scroll_exports));
      case "i18n":
        return Promise.resolve().then(() => (init_lang_switch(), lang_switch_exports));
      case "search":
        return Promise.resolve().then(() => (init_search(), search_exports));
      case "viewtoggle":
        return Promise.resolve().then(() => (init_view_toggle(), view_toggle_exports));
      case "share":
        return Promise.resolve().then(() => (init_share(), share_exports));
      case "comments":
        return Promise.resolve().then(() => (init_comments(), comments_exports));
      case "infinitescroll":
        return Promise.resolve().then(() => (init_infinite(), infinite_exports));
      case "paginationjump":
        return Promise.resolve().then(() => (init_pagination_jump(), pagination_jump_exports));
      case "topbar":
        return Promise.resolve().then(() => (init_topbar(), topbar_exports));
      case "prevnext":
        return Promise.resolve().then(() => (init_prevnext(), prevnext_exports));
      default:
        return null;
    }
  }
  var MODULE_KEYS = [
    "darkmode",
    "toc",
    "codecopy",
    "smoothscroll",
    "i18n",
    "search",
    "viewtoggle",
    "infinitescroll",
    "share",
    "comments",
    "prevnext"
  ];
  var enabled = () => {
    const raw = (document.documentElement.dataset.features || "").toLowerCase().replace(/\s+/g, "");
    const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (list.length === 1) {
      return MODULE_KEYS.filter((k) => list[0].includes(k));
    }
    return list;
  };
  var whenDomReady = () => document.readyState === "loading" ? new Promise(
    (resolve2) => document.addEventListener("DOMContentLoaded", resolve2, { once: true })
  ) : Promise.resolve();
  function readConfig() {
    const el = document.documentElement;
    try {
      return JSON.parse(el.getAttribute("data-config") || "{}");
    } catch (_e) {
      return {};
    }
  }
  async function initOnce() {
    await whenDomReady();
    const list = enabled();
    window.__HUGO_THEME__ = window.__HUGO_THEME__ || {};
    const config = readConfig();
    if (list.includes("darkmode")) {
      const mod = await loadModule("darkmode");
      const mode = config?.dark?.defaultMode || "auto";
      mod.init({ mode });
      window.__HUGO_THEME__.darkmode = mod;
    }
    if (list.includes("smoothscroll")) {
      const mod = await loadModule("smoothscroll");
      mod.init();
      window.__HUGO_THEME__.smoothScroll = mod;
    }
    if (list.includes("viewtoggle")) {
      const mod = await loadModule("viewtoggle");
      mod.init();
      window.__HUGO_THEME__.viewToggle = mod;
    }
    if (list.includes("share")) {
      const mod = await loadModule("share");
      mod.init();
      window.__HUGO_THEME__.share = mod;
    }
    if (list.includes("prevnext")) {
      const mod = await loadModule("prevnext");
      mod.init();
      window.__HUGO_THEME__.prevnext = mod;
    }
    const topbar = await loadModule("topbar");
    if (topbar) {
      topbar.init();
      window.__HUGO_THEME__.topbar = topbar;
    }
    const paginationJump = await loadModule("paginationjump");
    if (paginationJump) {
      paginationJump.init();
      window.__HUGO_THEME__.paginationJump = paginationJump;
    }
  }
  async function rewire() {
    await whenDomReady();
    const list = enabled();
    const win = window.__HUGO_THEME__ = window.__HUGO_THEME__ || {};
    if (list.includes("toc")) {
      const mod = await loadModule("toc");
      win.toc?.destroy?.();
      win.toc = mod.init();
    }
    if (list.includes("codecopy")) {
      const mod = await loadModule("codecopy");
      mod.init();
      win.codeCopy = mod;
    }
    if (list.includes("i18n")) {
      const mod = await loadModule("i18n");
      win.langSwitch?.destroy?.();
      win.langSwitch = mod.init();
    }
    if (list.includes("search")) {
      const mod = await loadModule("search");
      win.search?.destroy?.();
      win.search = mod.init();
    }
    if (list.includes("infinitescroll")) {
      const mod = await loadModule("infinitescroll");
      win.infiniteScroll?.destroy?.();
      win.infiniteScroll = mod.init();
    }
    if (list.includes("comments")) {
      const mod = await loadModule("comments");
      mod.init();
    }
  }
  var mount = () => {
    if (window.__HUGO_THEME__?.featuresMounted) return;
    window.__HUGO_THEME__.featuresMounted = true;
    initOnce();
    rewire();
    browserListeners();
    return true;
  };
  function browserListeners() {
    document.addEventListener("theme:content-replaced", () => rewire());
  }

  // <stdin>
  init();
  mount();
})();
//# sourceMappingURL=main.js.map
