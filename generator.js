(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // Theme: same preference key as the other pages.
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem("nd-theme"); } catch (_) { /* Storage is optional. */ }
  const setTheme = (v) => { root.dataset.theme = v; try { localStorage.setItem("nd-theme", v); } catch (_) { /* Storage is optional. */ } };
  setTheme(saved === "light" || saved === "dark" ? saved : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  $("#themeBtn").addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));

  // The rules below mirror docs/marketplace-contract.md and tools/build-catalog.mjs.
  // The 13 categories mirror CATEGORIES in tools/lib/pack-meta.mjs (US-33, BR-18). The old Community category was removed (D-11).
  const CATEGORIES = ["AI assistants", "Audio and music", "Browsers", "Communication", "Design and photo", "Development", "Game development and 3D", "Gaming", "Notes and tasks", "Office and documents", "Streaming and media", "System tools", "Video editing"];
  const ICONS = { "AI assistants": "sparkle", "Audio and music": "palette", Browsers: "globe", Communication: "gamepad", "Design and photo": "palette", Development: "code", "Game development and 3D": "cube", Gaming: "gamepad", "Notes and tasks": "notes", "Office and documents": "document", "Streaming and media": "broadcast", "System tools": "settings", "Video editing": "palette" };
  const KEYS = [..."abcdefghijklmnopqrstuvwxyz0123456789", ...Array.from({ length: 20 }, (_, i) => `f${i + 1}`),
    "enter", "escape", "tab", "space", "backspace", "delete", "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
    "minus", "equal", "comma", "period", "slash", "backslash", "semicolon", "quote", "bracketleft", "bracketright", "grave"];
  const CODE_TO_KEY = { Enter: "enter", Escape: "escape", Tab: "tab", Space: "space", Backspace: "backspace", Delete: "delete", ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    Home: "home", End: "end", PageUp: "pageup", PageDown: "pagedown", Minus: "minus", Equal: "equal", Comma: "comma", Period: "period", Slash: "slash", Backslash: "backslash",
    Semicolon: "semicolon", Quote: "quote", BracketLeft: "bracketleft", BracketRight: "bracketright", Backquote: "grave" };
  const MODS = [["primary", "Ctrl/⌘"], ["alt", "Alt/⌥"], ["shift", "Shift"]];
  const REPO = "https://github.com/Ahmed-M-Hussein/NitroHub.io";

  const state = { items: [], recording: null };
  const newShortcut = () => ({ type: "shortcut", icon: "code", label: "", keys: { mods: ["primary"], key: "" } });
  const newGroup = () => ({ type: "group", icon: "group", label: "", items: [newShortcut()] });

  const f = { name: $("#name"), id: $("#id"), desc: $("#desc"), cat: $("#cat"), color: $("#color"), author: $("#author"), appName: $("#appName"), mac: $("#pMac"), win: $("#pWin") };
  for (const c of CATEGORIES) f.cat.append(new Option(c, c));
  let idTouched = false;
  const slug = (t) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);

  function keyFromEvent(e) {
    if (/^Key[A-Z]$/.test(e.code)) return e.code[3].toLowerCase();
    if (/^Digit[0-9]$/.test(e.code)) return e.code[5];
    if (/^F([1-9]|1[0-9]|20)$/.test(e.code)) return e.code.toLowerCase();
    return CODE_TO_KEY[e.code] ?? null;
  }
  window.addEventListener("keydown", (e) => {
    const rec = state.recording;
    if (!rec) return;
    if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
    e.preventDefault();
    if (e.ctrlKey && e.metaKey) return flash("Use either Ctrl or ⌘, not both. They are the same key in a pack.");
    const key = keyFromEvent(e);
    if (!key) return flash("That key is not allowed in packs. Pick another.");
    rec.keys = { mods: MODS.map((m) => m[0]).filter((m) => (m === "primary" ? e.ctrlKey || e.metaKey : m === "alt" ? e.altKey : e.shiftKey)), key };
    state.recording = null;
    flashClear(); renderItems(); refresh();
  }, true);
  let flashEl = null;
  const flash = (msg) => { flashEl ??= $("#prNote"); flashEl.textContent = msg; };
  const flashClear = () => { refresh(); };

  function shortcutRow(item, list, index, onChange) {
    const row = el("div", "gen-row");
    const label = el("input"); label.placeholder = "Label, e.g. Bold"; label.maxLength = 120; label.value = item.label; label.setAttribute("aria-label", "Control label");
    label.addEventListener("input", () => { item.label = label.value; refresh(); });
    const mods = el("div", "gen-mods");
    for (const [m, text] of MODS) {
      const b = el("button", "gen-mod", text); b.type = "button";
      b.setAttribute("aria-pressed", String(item.keys.mods.includes(m)));
      b.addEventListener("click", () => { item.keys.mods = item.keys.mods.includes(m) ? item.keys.mods.filter((x) => x !== m) : MODS.map((x) => x[0]).filter((x) => x === m || item.keys.mods.includes(x)); b.setAttribute("aria-pressed", String(item.keys.mods.includes(m))); refresh(); });
      mods.append(b);
    }
    const rec = el("button", "gen-small rec" + (state.recording === item ? " on" : ""), state.recording === item ? "Press keys…" : "Record"); rec.type = "button";
    rec.addEventListener("click", () => { state.recording = state.recording === item ? null : item; renderItems(); });
    mods.append(rec);
    const key = el("select"); key.setAttribute("aria-label", "Key");
    key.append(new Option("Key…", ""));
    for (const k of KEYS) key.append(new Option(k, k));
    key.value = item.keys.key;
    key.addEventListener("change", () => { item.keys.key = key.value; refresh(); });
    const icon=iconPicker(item);
    row.append(label, icon, mods, key, tools(list, index, onChange));
    return row;
  }

  function iconPicker(item){const select=el('select');select.setAttribute('aria-label','Control icon');for(const[id,glyph]of Object.entries(window.NitroHubPack.icons))select.append(new Option(glyph+' '+id,id));select.value=item.icon??'code';select.addEventListener('change',()=>{item.icon=select.value;refresh();});return select;}
  function controlRow(item,list,index,onChange){
    const row=el('div','gen-row group'),head=el('div','gen-group-head');
    const label=el('input');label.value=item.label;label.setAttribute('aria-label','Control label');label.addEventListener('input',()=>{item.label=label.value;refresh();});
    head.append(el('span','mp-sub',item.controlKind??item.type),label,iconPicker(item),tools(list,index,onChange));
    const settings=el('textarea','gen-control-json');settings.setAttribute('aria-label','Typed control configuration');settings.value=JSON.stringify(item,null,2);
    const apply=el('button','gen-small','Apply configuration');apply.type='button';apply.addEventListener('click',()=>{try{const changed=JSON.parse(settings.value);window.NitroHubPack.validate({format:'nitrohub-pack',version:2,title:'Preview',items:[changed]},{official:true});list[index]=changed;onChange();}catch(error){flash(error.message);}});
    row.append(head,settings,apply);return row;
  }
  function installControlLibrary(){
    const host=el('div','gen-library'),select=el('select');select.setAttribute('aria-label','New control type');
    const templates={
      'Volume rocker':{type:'control',label:'System volume',icon:'volume',controlKind:'rocker',controlSettings:{orientation:'vertical',halfColumn:true,rows:2,repeat:true,bindings:{forward:{systemAction:'volume-up',icon:'volume-up'},backward:{systemAction:'volume-down',icon:'volume-down'}}}},
      'Vertical fader':{type:'slider',label:'System output volume',icon:'volume',systemAction:'volume',controlSettings:{orientation:'vertical',halfColumn:true,rows:2,defaultValue:50}},
      'Zoom rocker':{type:'control',label:'View zoom',icon:'zoom',controlKind:'rocker',controlSettings:{orientation:'vertical',halfColumn:true,rows:2,bindings:{forward:{keys:{mods:['primary'],key:'equal'},icon:'zoom-in'},backward:{keys:{mods:['primary'],key:'minus'},icon:'zoom-out'}}}},
      'Scroll strip':{type:'control',label:'Scroll focused view',icon:'scroll',controlKind:'scroll',controlSettings:{orientation:'vertical',halfColumn:true,rows:2}},
      'Previous / next pair':{type:'control',label:'Page navigation',icon:'pages',controlKind:'rocker',controlSettings:{orientation:'vertical',halfColumn:true,rows:2,bindings:{forward:{keys:{mods:[],key:'pagedown'},icon:'page-next'},backward:{keys:{mods:[],key:'pageup'},icon:'page-previous'}}}},
      'State selector':{type:'control',label:'Canvas tool',icon:'state',controlKind:'state',choices:[{label:'Move',value:'move'},{label:'Brush',value:'brush'},{label:'Eraser',value:'eraser'}],controlSettings:{orientation:'vertical',halfColumn:true,rows:2,bindings:{move:{keys:{mods:[],key:'v'},icon:'move'},brush:{keys:{mods:[],key:'b'},icon:'brush'},eraser:{keys:{mods:[],key:'e'},icon:'delete'}}}},
      'Vertical meter':{type:'control',label:'Host CPU',icon:'cpu',controlKind:'meter',controlSettings:{orientation:'vertical',halfColumn:true,rows:2,meterSource:'cpu'}},
      'Momentary key':{type:'control',label:'Hold Space (configure target)',icon:'microphone',controlKind:'momentary',controlSettings:{bindings:{press:{keys:{mods:[],key:'space'},icon:'microphone'}}}},
      'Scrub strip':{type:'control',label:'Relative frame jog',icon:'scrub',controlKind:'scrub',controlSettings:{bindings:{forward:{keys:{mods:[],key:'right'},icon:'next'},backward:{keys:{mods:[],key:'left'},icon:'previous'}}}},
      'Joystick':{type:'control',label:'Directional keys (configure target)',icon:'joystick',controlKind:'joystick',controlSettings:{deadZone:.15,bindings:{xForward:{keys:{mods:[],key:'right'},icon:'forward'},xBackward:{keys:{mods:[],key:'left'},icon:'back'},yForward:{keys:{mods:[],key:'up'},icon:'page-previous'},yBackward:{keys:{mods:[],key:'down'},icon:'page-next'}}}}
    };
    for(const name of Object.keys(templates))select.append(new Option(name,name));const add=el('button','gen-small','Add control');add.type='button';add.addEventListener('click',()=>{state.items.push(structuredClone(templates[select.value]));renderItems();refresh();});host.append(select,add);$('#items').before(host);
  }

  function tools(list, index, onChange) {
    const t = el("div", "gen-tools");
    const mk = (text, title, fn, disabled) => { const b = el("button", "gen-small", text); b.type = "button"; b.title = title; b.setAttribute("aria-label", title); b.disabled = disabled; b.addEventListener("click", fn); return b; };
    const move = (d) => () => { [list[index], list[index + d]] = [list[index + d], list[index]]; onChange(); };
    t.append(mk("↑", "Move up", move(-1), index === 0), mk("↓", "Move down", move(1), index === list.length - 1), mk("✕", "Remove", () => { list.splice(index, 1); onChange(); }, false));
    return t;
  }

  function renderItems() {
    const host = $("#items");
    const again = () => { renderItems(); refresh(); };
    host.replaceChildren(...state.items.map((item, i) => {
      if (item.type === "shortcut") return shortcutRow(item, state.items, i, again);
      if(item.type !== "group")return controlRow(item,state.items,i,again);
      const row = el("div", "gen-row group");
      const head = el("div", "gen-group-head");
      const label = el("input"); label.placeholder = "Group name, e.g. Format"; label.maxLength = 120; label.value = item.label; label.setAttribute("aria-label", "Group name");
      label.addEventListener("input", () => { item.label = label.value; refresh(); });
      head.append(el("span", "mp-sub", "Group"), label, iconPicker(item), tools(state.items, i, again));
      const sub = el("div", "gen-sub");
      item.items.forEach((child, ci) => sub.append(child.type === "shortcut" ? shortcutRow(child, item.items, ci, again) : controlRow(child, item.items, ci, again)));
      const add = el("button", "gen-small", "+ Shortcut in this group"); add.type = "button";
      add.addEventListener("click", () => { item.items.push(newShortcut()); again(); });
      sub.append(add);
      row.append(head, sub);
      return row;
    }));
  }

  const primaryCount = (items) => items.reduce((n, i) => n + 1 + (i.items ? primaryCount(i.items) : 0), 0);

  function build() {
    const problems = [];
    const name = f.name.value.trim();
    const id = f.id.value.trim();
    const app = f.appName.value.trim();
    if (!name) problems.push("Give the pack a name.");
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) problems.push("The pack id needs lowercase letters, digits and hyphens, for example affinity-photo.");
    if (!f.desc.value.trim()) problems.push("Add a short description.");
    if (!f.author.value.trim()) problems.push("Add your GitHub name as the author.");
    if (!f.mac.checked && !f.win.checked) problems.push("Choose at least one platform.");
    const items = [];
    if (app) items.push({ type: "app", icon: "launch", label: app.slice(0, 120), appName: app });
    const convert = (item, where) => {
      const label = item.label.trim();
      if (!label) problems.push(`${where} needs a label.`);
      if (item.type === "group") {
        if (!item.items.length) problems.push(`${where} is empty. Add a shortcut or remove it.`);
        return { type: "group", icon: item.icon, label, items: item.items.map((c, n) => convert(c, `${label || "Group"}, shortcut ${n + 1}`)) };
      }
      if (item.type !== "shortcut") return { ...item, label };
      if (!item.keys.key) problems.push(`${where} needs a key.`);
      return { ...item, type: "shortcut", icon: item.icon, label, keys: { mods: [...item.keys.mods], key: item.keys.key } };
    };
    state.items.forEach((item, n) => items.push(convert(item, item.type === "group" ? `Group ${n + 1}` : `Shortcut ${n + 1}`)));
    if (!items.length) problems.push("Add at least one control.");
    if (primaryCount(items) > 200) problems.push("Packs are limited to 200 controls.");
    const pack = { format: "nitrohub-pack", version: 2, title: name, items };
    try { window.NitroHubPack.validate(pack,{official:true}); } catch(error){problems.push(error.message);}
    const platforms = [f.mac.checked && "mac", f.win.checked && "windows"].filter(Boolean);
    const meta = { name, category: f.cat.value, description: f.desc.value.trim(), color: f.color.value, icon: ICONS[f.cat.value] ?? "app", platforms, match: [app || name].filter(Boolean), author: f.author.value.trim() };
    const json = JSON.stringify(pack, null, 2) + "\n";
    if (json.length > 1_048_576) problems.push("The pack is larger than 1 MB.");
    return { problems, pack, meta, json, metaJson: JSON.stringify(meta, null, 2) + "\n", id };
  }

  const shown = (k) => (k.key ? [...k.mods.map((m) => MODS.find((x) => x[0] === m)[1]), k.key.length === 1 ? k.key.toUpperCase() : k.key].join("+") : "…");
  function tint(hex, i) { return `color-mix(in srgb, ${hex} ${100 - (i % 4) * 9}%, #000)`; }

  function refresh() {
    const out = build();
    const host = $("#preview");
    host.replaceChildren();
    out.pack.items.forEach((item, i) => {
      const t = el("div", "mp-tile" + (item.type === "group" ? " group" : ""));
      t.style.background = tint(f.color.value, i);
      t.append(el("span", "", item.label || "Untitled"), el("b", "", item.type === "shortcut" ? shown(item.keys) : item.type === "app" ? "launch" : item.type==="group" ? `${item.items.length} inside` : item.controlKind ?? item.type));
      host.append(t);
    });
    if (!out.pack.items.length) host.append(el("span", "mp-sub", "Your tiles appear here."));
    const count = primaryCount(out.pack.items);
    $("#count").textContent = `${count} ${count === 1 ? "control" : "controls"}`;
    const list = $("#problems");
    list.replaceChildren(...(out.problems.length ? out.problems.map((p) => el("li", "", p)) : [Object.assign(el("li", "ok", "Your pack is ready to download."))]));
    const ok = out.problems.length === 0;
    for (const b of [$("#dlPack"), $("#dlMeta"), $("#copy")]) b.disabled = !ok;
    const pr = $("#pr");
    pr.setAttribute("aria-disabled", String(!ok));
    pr.href = ok ? `${REPO}/upload/main/packs` : "#";
    $("#prNote").textContent = ok
      ? "1. Download both files. 2. Click the GitHub button and drop them in. 3. Choose “Create a new branch and start a pull request”. The catalog updates after it is merged."
      : "Resolve the items above to download or share your pack.";
    $("#packName").textContent = `packs/${out.id || "your-id"}.nitrohub-pack.json`;
    $("#metaName").textContent = `packs/${out.id || "your-id"}.meta.json`;
    $("#packJson").textContent = out.json;
    $("#metaJson").textContent = out.metaJson;
    last = out;
  }
  let last = null;

  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("#dlPack").addEventListener("click", () => last && download(`${last.id}.nitrohub-pack.json`, last.json));
  $("#dlMeta").addEventListener("click", () => last && download(`${last.id}.meta.json`, last.metaJson));
  $("#copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(last.json); $("#copy").textContent = "Copied"; }
    catch (_) { $("#copy").textContent = "Copy failed. Use Show the files"; }
    setTimeout(() => { $("#copy").textContent = "Copy pack JSON"; }, 1800);
  });
  $("#pr").addEventListener("click", (e) => { if ($("#pr").getAttribute("aria-disabled") === "true") e.preventDefault(); });

  $("#addShortcut").addEventListener("click", () => { state.items.push(newShortcut()); renderItems(); refresh(); });
  $("#addGroup").addEventListener("click", () => { state.items.push(newGroup()); renderItems(); refresh(); });

  // Import an existing pack to edit it. Anything outside the contract is ignored, never kept.
  $("#importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0]; e.target.value = "";
    if (!file || file.size > 1_048_576) return flash("Choose a pack file under 1 MB.");
    try {
      const data = JSON.parse(await file.text());
      window.NitroHubPack.validate(data);
      let app="";state.items=[];
      const withIcons=i=>({...structuredClone(i),icon:i.icon??(i.type==='group'?'group':'code'),...(i.items?{items:i.items.map(withIcons)}:{})});
      for(const item of data.items){if(item.type==='app'&&!app)app=item.appName??item.label;else state.items.push(withIcons(item));}
      f.name.value = String(data.title ?? "").slice(0, 60); f.appName.value = app.slice(0, 120);
      if (!f.id.value) f.id.value = slug(f.name.value);
      renderItems(); refresh();
    } catch (_) { flash("That file is not a NitroHub pack."); }
  });

  f.name.addEventListener("input", () => { if (!idTouched) f.id.value = slug(f.name.value); refresh(); });
  f.id.addEventListener("input", () => { idTouched = true; f.id.value = f.id.value.toLowerCase().replace(/[^a-z0-9-]/g, ""); refresh(); });
  for (const k of ["desc", "cat", "color", "author", "appName", "mac", "win"]) f[k].addEventListener("input", refresh);

  installControlLibrary();
  state.items.push(newShortcut());
  renderItems(); refresh();
})();
