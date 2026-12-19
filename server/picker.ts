// This script runs inside the opaque preview origin, never in published HTML.
// Register ahead of page scripts so selecting links and buttons doesn't activate them.
const picker = String.raw`<script>(() => {
  if (window === parent) return;
  let active = false, selected, hover, box, raf;
  const cursor = document.createElement('style');
  cursor.textContent='html, html * {cursor:crosshair !important}';
  const tell = (type, item) => parent.postMessage({type, item}, '*');
  const describe = (el) => {
    const path = [];
    for (let node = el; node && path.length < 9; node = node.parentElement) {
      if (node.id && node.id.length < 70 && document.querySelectorAll('#'+CSS.escape(node.id)).length === 1) {
        path.unshift('#'+CSS.escape(node.id)); break;
      }
      const tag = CSS.escape(node.localName);
      let part = tag;
      const name = Array.from(node.classList).find(c=>c.length<48);
      if(name) part += '.' + CSS.escape(name);
      let n = 1;
      for (let other=node.previousElementSibling;other;other=other.previousElementSibling)
        if(other.localName === node.localName) n++;
      if(node.parentElement) part += ':nth-of-type('+n+')';
      if (path.join(' > ').length + part.length > 596) break;
      path.unshift(part);
    }
    const rect = el.getBoundingClientRect(), css = getComputedStyle(el);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = '';
    for(let n = 0; n < 80 && text.length < 180 && walker.nextNode(); n++) {
      const node = walker.currentNode;
      if(!node.parentElement.closest('script,style,textarea,input,select,[contenteditable],[hidden]'))
        text += ' ' + node.data.slice(0,180);
    }
    return {
      tag: el.localName, selector: path.join(' > '),
      text: (text.trim() || el.getAttribute('alt') || el.getAttribute('aria-label') || '').replace(/\s+/g,' ').slice(0,180),
      parent: (el.parentElement?.localName || '').slice(0,100),
      size: [Math.round(rect.width),Math.round(rect.height)].join('x')+' at '+innerWidth+'x'+innerHeight,
      style: [css.font, css.color, css.backgroundColor, 'padding '+css.padding, 'radius '+css.borderRadius].join('; ').slice(0,240)
    };
  };
  function draw() {
    raf = 0;
    const el = selected || hover;
    if (!active || !el?.isConnected) { box?.remove(); return; }
    const r = el.getBoundingClientRect();
    if (!box) {
      box = document.createElement('div');
      box.setAttribute('aria-hidden','true');
      box.style.cssText = 'all:initial;position:fixed;pointer-events:none;z-index:2147483647;box-sizing:border-box;background:rgba(34,121,255,.09);outline:2px solid #247aff;outline-offset:-1px';
    }
    if (!box.isConnected) document.documentElement.append(box);
    Object.assign(box.style, {left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px',
      borderRadius:getComputedStyle(el).borderRadius, background:selected?'rgba(34,121,255,.15)':'rgba(34,121,255,.07)'});
  }
  const paint = () => { if (active && !raf) raf = requestAnimationFrame(draw); };
  function pick(el) {
    if (!(el instanceof Element) || el === box) return;
    selected = el; paint();
    tell('runly:picked',describe(el));
  }
  function reset(enabled) {
    active = enabled; selected = hover = null;
    box?.remove();
    if (enabled) document.head.append(cursor);
    else cursor.remove();
  }
  addEventListener('message', e => {
    if (e.source !== parent || e.data?.type !== 'runly:inspect') return;
    if (e.data.action === 'parent' && selected) pick(selected.parentElement);
    else reset(e.data.action === 'start');
  });
  addEventListener('pointermove', e => {if(active && !selected) { hover=e.target;paint(); }},true);
  addEventListener('pointerout', e => {if(active && !e.relatedTarget) {hover=null;paint();}},true);
  addEventListener('scroll',paint,true);
  addEventListener('resize',paint);
  for(const name of ['pointerdown','pointerup','mousedown','mouseup','click','auxclick','dblclick','contextmenu','dragstart','keydown']) {
    addEventListener(name, e => {
      if(!active) return;
      if (name === 'keydown' && !['Escape','Enter',' '].includes(e.key)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === 'Escape') {reset(false); tell('runly:cancel');}
      else if (name === 'click' || name==='keydown') pick(e.target);
    },true);
  }
})();</script>`;
export function inspectable(html: string) {
  const pos = html.match(/^\s*<!doctype[^>]*>/i)?.[0].length || 0;
  return html.slice(0, pos) + picker + html.slice(pos);
}
