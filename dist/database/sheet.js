// domebase database sheets: works, people, festivals.
// Reads data/index.json, filters and sorts it in the page, and links every row to its own page.
// State lives in the URL (?q=&theme=&fest=…), so any view can be linked to.
(() => {
  const {view, up} = window.SHEET;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const fold = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const params = new URLSearchParams(location.search);
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", a.dataset.v === view));

  fetch(up + "data/index.json").then((r) => r.json()).then((D) => {
    const fname = (id) => D.fest_names[id] || id;
    const link = (sec, slug, text) => `<a class="link" href="${up}${sec}/${esc(slug)}/">${esc(text)}</a>`;
    const yearL = (y) => (y ? link("years", y, y) : "");
    const countryL = (cs) => cs.map((c) => (D.country_slugs[c] ? link("countries", D.country_slugs[c], c) : esc(c))).join(", ");
    const festL = (fs) => fs.map((f) => (D.fest_slugs[f] ? link("festivals", D.fest_slugs[f], fname(f)) : esc(fname(f)))).join(", ");
    const VIEWS = {
      works: {
        rows: D.works,
        cols: [
          {h: "", v: (r) => (r.i ? 0 : 1), cls: "th",
           r: (r) => (r.i ? `<img src="${esc(r.i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "")},
          {h: "title", v: (r) => r.t.toLowerCase(), r: (r) => `<span class="t">${link("works", r.s, r.t)}</span>` +
            (r.vl ? `<span class="ver">${esc(r.vl)}</span>` : r.v ? `<span class="ver">${r.v + 1} versions</span>` : "")},
          {h: "credits", v: (r) => (r.p[0] || "~").toLowerCase(), r: (r) => r.p.map((n, i) => link("people", r.ps[i], n)).join(", ")},
          {h: "year", v: (r) => r.y ?? 9999, r: (r) => yearL(r.y), cls: "nw"},
          {h: "type", v: (r) => r.k, r: (r) => esc(r.k)},
          {h: "min", v: (r) => r.m ?? 9999, r: (r) => r.m ?? "", cls: "nw"},
          {h: "country", v: (r) => (r.c[0] || "~").toLowerCase(), r: (r) => countryL(r.c)},
          {h: "festivals", v: (r) => -r.f.length, r: (r) => festL(r.f)},
          {h: "awards", v: (r) => -r.a, r: (r) => r.a || ""},
          {h: "themes", v: (r) => r.th.join(), r: (r) => esc(r.th.join(", "))},
        ],
        filters: [
          {key: "type", label: "any type", values: (r) => [r.k]},
          {key: "theme", label: "any theme", values: (r) => r.th},
          {key: "tool", label: "any tool", values: (r) => r.to},
          {key: "genre", label: "any genre", values: (r) => r.g},
          {key: "country", label: "any country", values: (r) => r.c || []},
          {key: "fest", label: "any festival", values: (r) => r.f, name: fname},
        ],
        checks: [{key: "awarded", label: "awarded", test: (r) => r.a > 0},
                 {key: "versions", label: "has versions", test: (r) => r.v > 0}],
      },
      people: {
        rows: D.people,
        cols: [
          {h: "name", v: (r) => r.n.toLowerCase(), r: (r) => `<span class="t">${link("people", r.s, r.n)}</span>`},
          {h: "kind", v: (r) => r.k, r: (r) => esc(r.k)},
          {h: "country", v: (r) => (r.c[0] || "~").toLowerCase(), r: (r) => countryL(r.c)},
          {h: "works", v: (r) => -r.w, r: (r) => r.w},
          {h: "festivals", v: (r) => -r.f.length, r: (r) => festL(r.f)},
        ],
        filters: [
          {key: "kind", label: "any kind", values: (r) => [r.k]},
          {key: "fest", label: "any festival", values: (r) => r.f, name: fname},
        ],
        checks: [],
      },
      festivals: {
        rows: D.festivals,
        cols: [
          {h: "festival", v: (r) => r.n.toLowerCase(), r: (r) => `<span class="t">${link("festivals", r.s, r.n)}</span>`},
          {h: "city", v: (r) => r.c, r: (r) => esc(r.c)},
          {h: "years", v: (r) => r.y0 ?? 9999, r: (r) => (r.y0 ? (r.y0 === r.y1 ? yearL(r.y0) : `${yearL(r.y0)}–${yearL(r.y1)}`) : "")},
          {h: "editions", v: (r) => -r.e, r: (r) => r.e},
          {h: "works", v: (r) => -r.w, r: (r) => r.w},
        ],
        filters: [],
        checks: [],
      },
      years: {
        rows: D.years,
        cols: [
          {h: "year", v: (r) => r.y, r: (r) => `<span class="t">${yearL(r.y)}</span>`},
          {h: "works", v: (r) => -r.w, r: (r) => r.w || ""},
          {h: "festival editions", v: (r) => -r.e, r: (r) => r.e || ""},
          {h: "festivals", v: (r) => -r.f.length, r: (r) => festL(r.f)},
        ],
        filters: [],
        checks: [],
      },
      countries: {
        rows: D.countries,
        cols: [
          {h: "country", v: (r) => r.n.toLowerCase(), r: (r) => `<span class="t">${link("countries", r.s, r.n)}</span>`},
          {h: "works made", v: (r) => -r.w, r: (r) => r.w || ""},
          {h: "people and studios", v: (r) => -r.p, r: (r) => r.p || ""},
          {h: "festival editions", v: (r) => -r.e, r: (r) => r.e || ""},
        ],
        filters: [],
        checks: [],
      },
    };
    const V = VIEWS[view];

    // ---- controls
    const box = $("#filters");
    const state = {q: params.get("q") || "", sort: params.get("sort") || "", f: {}, c: {}};
    for (const f of V.filters) {
      const counts = new Map();
      for (const r of V.rows) for (const v of f.values(r)) if (v) counts.set(v, (counts.get(v) || 0) + 1);
      const sel = document.createElement("select");
      sel.innerHTML = `<option value="">${f.label}</option>` + [...counts]
        .sort((a, b) => (f.name ? f.name(a[0]) : a[0]).localeCompare(f.name ? f.name(b[0]) : b[0]))
        .map(([v, n]) => `<option value="${esc(v)}">${esc(f.name ? f.name(v) : v)} (${n})</option>`).join("");
      sel.value = params.get(f.key) || "";
      state.f[f.key] = sel.value;
      sel.onchange = () => { state.f[f.key] = sel.value; render(); };
      box.append(sel, " ");
    }
    for (const c of V.checks) {
      const l = document.createElement("label");
      l.className = "chk";
      l.style.display = "inline-flex";
      l.innerHTML = `<input type="checkbox"> ${c.label}`;
      const cb = l.querySelector("input");
      cb.checked = params.get(c.key) === "1";
      state.c[c.key] = cb.checked;
      cb.onchange = () => { state.c[c.key] = cb.checked; render(); };
      box.append(l);
    }
    const q = $("#q");
    q.value = state.q;
    q.oninput = () => { state.q = q.value; render(); };
    $("#reset").onclick = () => { location.search = ""; };
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "/" && document.activeElement !== q) { ev.preventDefault(); q.focus(); }
      if (ev.key === "Escape" && document.activeElement === q) { q.value = ""; state.q = ""; render(); }
    });

    // ---- table head
    const thead = $("#sheet thead");
    thead.innerHTML = "<tr>" + V.cols.map((c, i) => `<th data-i="${i}">${c.h} <span class="ar"></span></th>`).join("") + "</tr>";
    thead.onclick = (ev) => {
      const th = ev.target.closest("th");
      if (!th) return;
      const i = th.dataset.i;
      state.sort = state.sort === i ? "-" + i : i;
      render();
    };

    // ---- search: every word must start a word of the record; -word excludes
    function matches(r, terms) {
      const hay = " " + r.q + " ";
      return terms.every(({neg, t}) => hay.includes(" " + t) !== neg);
    }

    function render() {
      const raw = state.q.trim().split(/\s+/).filter(Boolean);
      const negs = new Set(raw.filter((w) => w.startsWith("-") && w.length > 1).map((w) => fold(w.slice(1))));
      const T = fold(state.q.replace(/(^|\s)-\S+/g, " ")).split(" ").filter(Boolean).map((t) => ({neg: false, t}))
        .concat([...negs].filter(Boolean).map((t) => ({neg: true, t})));
      let rows = V.rows.filter((r) => matches(r, T));
      for (const f of V.filters) if (state.f[f.key]) rows = rows.filter((r) => f.values(r).includes(state.f[f.key]));
      for (const c of V.checks) if (state.c[c.key]) rows = rows.filter(c.test);
      if (state.sort !== "") {
        const desc = state.sort.startsWith("-"), col = V.cols[+state.sort.replace("-", "")];
        rows = rows.slice().sort((a, b) => {
          const x = col.v(a), y = col.v(b);
          return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1);
        });
      }
      thead.querySelectorAll("th").forEach((th) => {
        th.querySelector(".ar").textContent = state.sort === th.dataset.i ? "▲" : state.sort === "-" + th.dataset.i ? "▼" : "";
      });
      const sec = view;
      $("#sheet tbody").innerHTML = rows.map((r) =>
        `<tr class="row" data-href="${up}${sec}/${esc(r.s)}/">` +
        V.cols.map((c) => `<td class="${c.cls || ""}">${c.r(r)}</td>`).join("") + "</tr>").join("");
      $("#count").textContent = `${rows.length} of ${V.rows.length}`;
      // keep the state in the URL
      const p = new URLSearchParams();
      if (state.q) p.set("q", state.q);
      for (const k in state.f) if (state.f[k]) p.set(k, state.f[k]);
      for (const k in state.c) if (state.c[k]) p.set(k, "1");
      if (state.sort) p.set("sort", state.sort);
      history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
    }
    $("#sheet tbody").onclick = (ev) => {
      if (ev.target.closest("a")) return;
      const tr = ev.target.closest("tr[data-href]");
      if (tr) location.href = tr.dataset.href;
    };
    render();
  });
})();
