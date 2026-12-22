(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // Theme: same preference key as the main page.
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem("nd-theme"); } catch (_) { /* Storage is optional. */ }
  const setTheme = (v) => { root.dataset.theme = v; try { localStorage.setItem("nd-theme", v); } catch (_) { /* Storage is optional. */ } };
  setTheme(saved === "light" || saved === "dark" ? saved : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  $("#themeBtn").addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));

  const state = { packs: [], q: "", platform: "all", category: "All" };
  const SHA = /^[0-9a-f]{64}$/;
  const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

  // Shortcut display (DEF-3): friendly key names, and the modifiers of the platforms the pack
  // supports. A Mac-only pack shows ⌘ ⌥ ⇧ (and its macKeys when present); a Windows-only pack
  // shows Ctrl Alt Shift; a pack for both shows Ctrl/⌘ Alt/⌥ Shift.
  const MODS = {
    mac: { primary: "⌘", alt: "⌥", shift: "⇧" },
    windows: { primary: "Ctrl", alt: "Alt", shift: "Shift" },
    both: { primary: "Ctrl/⌘", alt: "Alt/⌥", shift: "Shift" },
  };
  const KEY_NAMES = {
    enter: "Enter", escape: "Esc", tab: "Tab", space: "Space", backspace: "Backspace", delete: "Delete",
    up: "↑", down: "↓", left: "←", right: "→", home: "Home", end: "End", pageup: "Page Up", pagedown: "Page Down",
    minus: "-", equal: "=", comma: ",", period: ".", slash: "/", backslash: "\\", semicolon: ";", quote: "'",
    bracketleft: "[", bracketright: "]", grave: "`",
  };
  // Mac-only packs use the Mac key name (Sprint 4 fix loop 1, DEF-5): the key the "enter" token
  // sends is labelled Return on a Mac keyboard (keypad Enter is a different key there, and Logic
  // Pro gives it another command). Only the label changes; the key sent is the same.
  const MAC_KEY_NAMES = { enter: "Return" };
  const keyName = (key, macOnly = false) => (macOnly ? MAC_KEY_NAMES[key] : undefined) ?? KEY_NAMES[key] ?? (/^f\d+$/.test(key) ? key.toUpperCase() : key.length === 1 ? key.toUpperCase() : key);
  const modsFor = (platforms) => platforms.length === 1 ? MODS[platforms[0]] ?? MODS.both : MODS.both;
  const keyText = (item, platforms) => {
    const macOnly = platforms.length === 1 && platforms[0] === "mac";
    const k = macOnly && item.macKeys ? item.macKeys : item.keys;
    const mods = modsFor(platforms);
    return [...k.mods.map((m) => mods[m] ?? m), keyName(k.key, macOnly)].join("+");
  };
  const platformText = (p) => p.length === 2 ? "Mac and Windows" : p[0] === "mac" ? "Mac only" : "Windows only";
  const tint = (hex, i) => `color-mix(in srgb, ${hex} ${100 - (i % 4) * 9}%, #000)`;

  function visible() {
    const q = state.q.trim().toLowerCase();
    return state.packs.filter((p) =>
      (state.platform === "all" || p.platforms.includes(state.platform)) &&
      (state.category === "All" || p.category === state.category) &&
      (!q || [p.name, p.category, p.description, ...p.match].join(" ").toLowerCase().includes(q)));
  }

  function badge(node, pack) {
    node.style.background = pack.color;
    node.textContent = pack.name.trim()[0].toUpperCase();
  }

  function render() {
    const list = visible();
    $("#count").textContent = `${list.length} ${list.length === 1 ? "pack" : "packs"}`;
    $("#empty").hidden = list.length > 0;
    const grid = $("#grid");
    grid.replaceChildren(...list.map((pack) => {
      const card = el("button", "mp-card");
      card.type = "button";
      card.setAttribute("aria-label", `${pack.name}, ${pack.items} controls. Open details`);
      const top = el("div", "mp-top");
      const b = el("div", "mp-badge"); badge(b, pack);
      const titles = el("div");
      titles.append(el("h3", "", pack.name), el("span", "mp-sub", pack.category));
      top.append(b, titles);
      const mini = el("div", "mp-mini");
      for (let i = 0; i < 12; i++) { const t = el("i"); t.style.background = tint(pack.color, i); mini.append(t); }
      const tags = el("div", "mp-tags");
      tags.append(el("span", "mp-tag" + (pack.official ? " official" : ""), pack.official ? "Official" : "Community"), el("span", "mp-tag", platformText(pack.platforms)), el("span", "mp-tag", `${pack.items} controls`));
      card.append(top, mini, el("p", "", pack.description), tags);
      card.addEventListener("click", () => open(pack));
      return card;
    }));
  }

  function studioPreview(item, host) {
    const options=item.controlSettings??{},kind=item.type==='slider'?'slider':item.controlKind;
    const card=el('div','mp-studio'+(options.orientation==='vertical'?' vertical':''));
    const output=el('output','','Preview only · no device');output.setAttribute('aria-live','polite');
    const buttons=el('div','mp-buttons');
    const button=(name,fn)=>{const b=el('button','gen-small',name);b.type='button';b.addEventListener('click',fn);buttons.append(b);return b;};
    if(kind==='slider'){
      const range=el('input');range.type='range';range.min=0;range.max=100;range.value=options.defaultValue??50;range.setAttribute('aria-label',item.label);
      range.addEventListener('input',()=>output.textContent=range.value+'% · preview');card.append(range);output.textContent=range.value+'% · preview';
    }else if(kind==='rocker'){
      let ticks=0;for(const[name,delta]of[['forward',1],['backward',-1]]){const binding=options.bindings?.[name];button(window.NitroHubPack.icons[binding?.icon]??(delta>0?'+':'−'),()=>{ticks+=delta;output.textContent=ticks+' relative steps · preview';});}
    }else if(kind==='state'){
      for(const choice of item.choices??[])button(choice.label,()=>{output.textContent=choice.label+' requested · preview';});
    }else if(kind==='momentary'){
      const b=button('Hold',()=>{});const stop=()=>{b.setAttribute('aria-pressed','false');output.textContent='Released · preview';};b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);b.setAttribute('aria-pressed','true');output.textContent='Active · preview';});b.addEventListener('pointerup',stop);b.addEventListener('pointercancel',stop);b.addEventListener('lostpointercapture',stop);b.addEventListener('blur',stop);b.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();output.textContent='Active · preview';}});b.addEventListener('keyup',stop);
    }else if(kind==='meter'){
      output.textContent='— · live device required';const meter=el('meter');meter.min=0;meter.max=100;meter.value=0;meter.setAttribute('aria-label',item.label+' unavailable in preview');card.append(meter);
    }else if(kind==='joystick'){
      for(const [name,label]of[['xBackward','←'],['yForward','↑'],['yBackward','↓'],['xForward','→']])button(label,()=>{output.textContent=name+' · preview; no target action';});
    }else{
      let steps=0;button('−',()=>output.textContent=(--steps)+' relative steps · preview');button('+',()=>output.textContent=(++steps)+' relative steps · preview');
    }
    card.append(buttons,output);host.append(card);
  }
  function tiles(items, color, host, platforms) {
    for(const [i,item]of items.entries()){
      const tile=el('div','mp-tile'+(item.type==='group'?' group':''));tile.style.background=tint(color,i);
      const icon=el('span','mp-control-icon',window.NitroHubPack.icons[item.icon]??'');icon.setAttribute('aria-hidden','true');tile.append(icon,el('span','',item.label));
      if(item.type==='group'){
        const details=el('details'),summary=el('summary','',item.items.length+' controls');details.append(summary);const nested=el('div','mp-tiles');tiles(item.items,color,nested,platforms);details.append(nested);tile.append(details);
      }else if(item.type==='control'||item.type==='slider')studioPreview(item,tile);
      else tile.append(el('b','',item.type==='shortcut'?keyText(item,platforms):item.type==='app'?'Launch application':item.type));
      host.append(tile);
    }
  }

  async function open(pack) {
    const d = $("#detail");
    badge($("#dBadge"), pack);
    $("#dTitle").textContent = pack.name;
    $("#dMeta").textContent = `${pack.category} · ${platformText(pack.platforms)} · by ${pack.author}${pack.official ? " (official)" : " (community)"}`;
    $("#dDesc").textContent = pack.description;
    $("#dHash").textContent = pack.sha256;
    const host = $("#dTiles");
    host.replaceChildren(el("span", "mp-sub", "Loading…"));
    const valid = ID.test(pack.id) && SHA.test(pack.sha256);
    const install = $("#dInstall");
    install.href = valid ? `nitrohub://install?pack=${pack.id}&sha256=${pack.sha256}` : "#";
    const dl = $("#dDownload");
    dl.href = pack.file;
    dl.download = `${pack.id}.nitrohub-pack.json`;
    $("#dNote").textContent = "Confirm the install in NitroHub on your computer. For a manual install, download the file and choose Import pack in the app. Version 2 packs require an updated NitroHub agent.";
    if (!d.open) d.showModal();
    try {
      const res = await fetch(pack.file);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      window.NitroHubPack.validate(data);
      host.replaceChildren();
      tiles(data.items, pack.color, host, pack.platforms);
    } catch (_) {
      host.replaceChildren(el("span", "mp-sub", "Preview unavailable."));
    }
  }

  function chips() {
    const cats = ["All", ...new Set(state.packs.map((p) => p.category))];
    const host = $("#cats");
    host.replaceChildren(...cats.map((c) => {
      const b = el("button", "", c);
      b.type = "button";
      b.setAttribute("aria-pressed", String(c === state.category));
      b.addEventListener("click", () => {
        state.category = c;
        for (const chip of host.children) chip.setAttribute("aria-pressed", String(chip === b));
        render();
      });
      return b;
    }));
  }

  $("#q").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  $("#platform").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    state.platform = b.dataset.v;
    for (const x of $("#platform").children) x.setAttribute("aria-pressed", String(x === b));
    render();
  });
  $("#detail").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  fetch("catalog.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((c) => {
    state.packs = c.packs.sort((a, b) => a.name.localeCompare(b.name));
    chips(); render();
    const wanted = new URLSearchParams(location.search).get("pack");
    const hit = wanted && state.packs.find((p) => p.id === wanted);
    if (hit) open(hit);
  }).catch(() => { $("#error").hidden = false; });
})();
