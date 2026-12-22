/* Shared Node/browser validator for portable pack versions 1 and 2. No executable pack data is allowed. */
(function(root){
  const icons = Object.freeze(Object.assign(Object.create(null), {"launch":"↗","save":"▣","save-all":"▣▣","undo":"↶","redo":"↷","cut":"✂","copy":"▤","paste":"▥","search":"⌕","replace":"⇄","new-file":"⊞","new-window":"⊞","new-tab":"⊕","close":"×","delete":"⌫","print":"▧","open":"▱","import":"⇥","export":"⇧","zoom-in":"⊕","zoom-out":"⊖","zoom":"⊕⊖","fit":"⛶","volume":"♫","volume-up":"♪+","volume-down":"♪−","mute":"♪×","microphone":"♩","mic-mute":"♩×","play":"▶","play-pause":"⏯","pause":"Ⅱ","stop":"■","record":"●","next":"⏭","previous":"⏮","scrub":"↔","page-next":"⇩","page-previous":"⇧","pages":"▤","back":"←","forward":"→","navigation":"↕","scroll":"⇅","bold":"B","italic":"I","underline":"U̲","strikethrough":"S̶","format":"¶","align":"≡","indent":"⇥","list":"☷","comment":"▢","code":"‹/›","terminal":"›_","run":"▷","debug":"◉","build":"⚒","test":"✓","step":"↪","refresh":"⟳","settings":"⚙","palette":"◐","brush":"╱","select":"▱","selection":"▧","crop":"⌗","layers":"▱▱","group":"▦","transform":"⤢","move":"✥","rotate":"⤾","duplicate":"▣+","link":"∞","lock":"▣","fullscreen":"⛶","chat":"▢","send":"➤","reply":"↩","forward-message":"↪","archive":"▣","mail":"✉","calendar":"▦","meeting":"▣","camera":"▧","star":"☆","pin":"⌖","check":"✓","history":"◴","download":"↓","upload":"↑","branch":"⑂","commit":"⊙","merge":"⑃","table":"▦","chart":"▥","formula":"ƒ","filter":"▽","sort":"↕","database":"▱","container":"▣","network":"⌘","game":"✣","cpu":"▥","memory":"▥","brightness":"☀","light":"◉","xy":"✥","joystick":"✣","state":"☷","range":"↔","meter":"▥","note":"▤","help":"?","visibility":"◉","split":"◫","swap":"⇄","bookmark":"▮","home":"⌂","escape":"⎋","command-palette":"⌘","text":"T","hand":"☝","ruler":"▰","magnet":"∩","speed":"◴","shuffle":"⤨","repeat":"⥀","headphones":"∩","disconnect":"×"}));
  const keys = new Set([...'abcdefghijklmnopqrstuvwxyz0123456789',...Array.from({length:20},(_,i)=>'f'+(i+1)),'enter','escape','tab','space','backspace','delete','up','down','left','right','home','end','pageup','pagedown','minus','equal','comma','period','slash','backslash','semicolon','quote','bracketleft','bracketright','grave']);
  const system = new Set(['play-pause','next-track','previous-track','desktop-previous','desktop-next','volume-up','volume-down','mute']);
  const kinds = new Set(['joystick','momentary','state','scrub','rocker','scroll','meter']);
  const types = new Set(['app','obs','gaming','system','stats','metric','media','notes','group','shortcut','control','slider']);
  const settingsFields=['orientation','halfColumn','rows','defaultValue','defaultSecondary','fineStep','sendOnRelease','repeat','sensitivity','deadZone','presets','colorPresets','bindings','meterSource','holdMs'];
  function bad(message){throw new Error(message);}
  function object(value,fields){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields.includes(k)))bad('Unknown or invalid fields.');}
  function label(value){return typeof value==='string'&&value.trim().length>0&&value.length<=120;}
  function validKeys(value){object(value,['mods','key']);if(!Array.isArray(value.mods)||value.mods.length>3||new Set(value.mods).size!==value.mods.length||!value.mods.every(m=>['primary','alt','shift'].includes(m))||!keys.has(value.key))bad('Invalid portable keys.');}
  function settings(value,official=false){
    object(value,settingsFields);
    if(value.orientation!==undefined&&!['horizontal','vertical'].includes(value.orientation))bad('Invalid orientation.');
    for(const flag of ['halfColumn','repeat','sendOnRelease'])if(value[flag]!==undefined&&typeof value[flag]!=='boolean')bad('Invalid control flag.');
    for(const field of ['defaultValue','defaultSecondary','fineStep','sensitivity','deadZone'])if(value[field]!==undefined&&!Number.isFinite(value[field]))bad('Invalid numeric setting.');
    if(value.rows!==undefined&&(!Number.isInteger(value.rows)||value.rows<1||value.rows>4)||value.fineStep!==undefined&&value.fineStep<=0||value.sensitivity!==undefined&&(value.sensitivity<=0||value.sensitivity>20)||value.deadZone!==undefined&&(value.deadZone<0||value.deadZone>=1)||value.holdMs!==undefined&&(!Number.isInteger(value.holdMs)||value.holdMs<250||value.holdMs>3000))bad('Control setting outside bounds.');
    if(value.meterSource!==undefined&&!['cpu','memory'].includes(value.meterSource))bad('Unsupported meter source.');
    if(value.colorPresets!==undefined){if(!Array.isArray(value.colorPresets)||value.colorPresets.length>16)bad('Invalid color presets.');for(const p of value.colorPresets){object(p,['label','hex']);if(!label(p.label)||!/^#[0-9a-fA-F]{6}$/.test(p.hex??''))bad('Invalid color preset.');}}
    if(value.presets!==undefined){if(!Array.isArray(value.presets)||value.presets.length>16)bad('Too many presets.');for(const p of value.presets){object(p,['label','value','secondary']);if(!label(p.label)||!Number.isFinite(p.value)||p.secondary!==undefined&&!Number.isFinite(p.secondary))bad('Invalid preset.');}}
    if(value.bindings!==undefined){object(value.bindings,Object.keys(value.bindings));if(Object.keys(value.bindings).length>32)bad('Too many bindings.');for(const [name,b]of Object.entries(value.bindings)){object(b,['keys','macKeys','systemAction','icon']);if(!label(name)||(b.keys===undefined)===(b.systemAction===undefined)||b.macKeys!==undefined&&b.keys===undefined)bad('Invalid typed binding.');if(b.keys!==undefined)validKeys(b.keys);if(b.macKeys!==undefined)validKeys(b.macKeys);if(b.systemAction!==undefined&&!system.has(b.systemAction))bad('Unsupported system action.');if(b.icon!==undefined&&!icons[b.icon]||official&&!icons[b.icon])bad('Missing or unknown binding icon.');}}
    if(value.repeat&&value.bindings?.hold)bad('Repeat and a secondary hold action cannot be combined.');
  }
  function validate(pack,{official=false,bytes}={}){
    object(pack,['format','version','title','items']);
    if(pack.format!=='nitrohub-pack'||![1,2].includes(pack.version))bad('Unsupported pack version. Update NitroHub.');
    if(!label(pack.title)||!Array.isArray(pack.items))bad('Invalid pack title or items.');
    if((bytes??new TextEncoder().encode(JSON.stringify(pack)).length)>1048576)bad('Pack exceeds 1 MiB.');
    let count=0;
    function walk(items,depth){if(!Array.isArray(items))bad('Invalid group.');for(const item of items){
      if(++count>200||depth>6)bad('Pack exceeds 200 items or six nesting levels.');
      const extra=pack.version===2?['icon','controlKind','controlSettings','rangeMin','rangeMax','rangeStep','unit','choices','macKeys']:[];
      object(item,['type','label','span','obsPanel','gamingPanel','appName','systemAction','metricKind','items','keys',...extra]);
      if(!types.has(item.type)||pack.version===1&&['control','slider'].includes(item.type)||!label(item.label)||item.span!==undefined&&![1,2,3,4].includes(item.span))bad('Invalid item type, label, or span.');
      for(const [field,allowed]of Object.entries({obsPanel:['obs'],gamingPanel:['gaming'],appName:['app'],systemAction:['system','slider'],metricKind:['metric'],items:['group'],keys:['shortcut'],macKeys:['shortcut'],controlKind:['control'],controlSettings:['control','slider','shortcut'],rangeMin:['control'],rangeMax:['control'],rangeStep:['control'],unit:['control'],choices:['control']}))if(item[field]!==undefined&&!allowed.includes(item.type))bad(field+' is not allowed on '+item.type);
      if(item.icon!==undefined&&!icons[item.icon]||official&&pack.version===2&&!icons[item.icon])bad('Missing or unknown control icon.');
      if(item.type==='system'&&!system.has(item.systemAction)||item.type==='slider'&&!['volume','brightness'].includes(item.systemAction))bad('Invalid system target.');
      if(item.type==='app'&&item.appName!==undefined&&!label(item.appName))bad('Invalid application name.');
      if(item.type==='metric'&&!['cpu','memory','disk','battery','network','thermal','gpu'].includes(item.metricKind))bad('Invalid metric.');
      if(item.type==='obs'&&!['outputs','scenes','audio','sources','status'].includes(item.obsPanel))bad('Invalid OBS panel.');
      if(item.type==='gaming'&&!['favorites','session','audio','discord','twitch','soundboard','lighting','feedback'].includes(item.gamingPanel))bad('Invalid gaming panel.');
      if(item.type==='shortcut'){validKeys(item.keys);if(item.macKeys!==undefined)validKeys(item.macKeys);}
      if(item.controlSettings!==undefined)settings(item.controlSettings,official);
      if(item.type==='slider'&&item.controlSettings?.fineStep!==undefined&&item.controlSettings.fineStep<1)bad('System sliders use whole percentage points.');
      for(const field of ['rangeMin','rangeMax','rangeStep'])if(item[field]!==undefined&&!Number.isFinite(item[field]))bad('Invalid range number.');
      if((item.rangeMin??0)>=(item.rangeMax??100)||item.rangeStep!==undefined&&item.rangeStep<=0||item.unit!==undefined&&(typeof item.unit!=='string'||item.unit.length>32))bad('Invalid range or unit.');
      if(item.choices!==undefined){if(!Array.isArray(item.choices)||item.choices.length>32)bad('Invalid choices.');const values=new Set();for(const c of item.choices){object(c,['label','value']);if(!label(c.label)||!label(c.value)||values.has(c.value))bad('Invalid or duplicate choice.');values.add(c.value);}}
      if(item.type==='control'){
        if(!kinds.has(item.controlKind))bad('This control requires a local trusted binding.');
        const c=item.controlSettings??{},b=c.bindings??{};
        if(item.controlKind==='meter'&&!c.meterSource)bad('Meter needs a readable source.');
        if(['rocker','scrub'].includes(item.controlKind)&&(!b.forward||!b.backward))bad('Relative control needs both directions.');
        if(item.controlKind==='momentary'&&!b.press?.keys)bad('Momentary control needs a held key binding.');
        if(item.controlKind==='joystick'&&!['xForward','xBackward','yForward','yBackward'].every(k=>b[k]))bad('Joystick needs four direction bindings.');
        if(item.controlKind==='state'&&(!item.choices?.length||!item.choices.every(s=>b[s.value])))bad('Each state needs a binding.');
      }
      if(item.type==='group')walk(item.items??[],depth+1);
    }}walk(pack.items,1);return count;
  }
  const api={validate,validKeys,settings,icons,kinds:[...kinds]};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NitroHubPack=api;
})(globalThis);
