import {gsap} from 'gsap';

const mix = (a, b, t) => a + (b - a) * t;
function phase(y, a, b) {
  const t = Math.max(0, Math.min(1, (y - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The hero tie forms from the opening silk and stays at the centre of the lineup.
const HERO_TIE = 'la-corsa';
// The spiral opens on this tie when there is no saved turn.
const FIRST_TURN = 'il-controllo';
// Per-tie flight from the lineup into the spiral: release is the share of the approach
// before the tie leaves the row, lane the height of its arc. Neighbours in the lineup
// use different values so blades crossing in x take different vertical paths.
const flights = {
  'l-istante': {release: .16, lane: -.10},
  'il-capitano': {release: .05, lane: .14},
  'il-controllo': {release: .24, lane: .10},
  'la-corsa': {release: .07, lane: -.20},
  'il-ritmo': {release: .11, lane: -.08},
  'nadal-orange': {release: .21, lane: .05},
  'il-ferro': {release: .19, lane: -.24},
  'dusty-rose': {release: .09, lane: -.15}
};
const flightFor = (id, i) => flights[id] ?? {release: .07 + (i * .618 % 1) * .17, lane: (i * .382 % 1 - .6) * .3};

// Lineup x for each tie, as a share of the viewport width. The hero tie holds the centre.
// The others keep collection order, the first half on its left and the rest on its right.
function lineup(ties) {
  const others = ties.map((tie, i) => i).filter(i => ties[i].id !== HERO_TIE);
  const leftCount = Math.floor(others.length / 2), rightCount = others.length - leftCount;
  const x = new Array(ties.length).fill(.5);
  others.forEach((tie, slot) => {
    x[tie] = slot < leftCount ? .5 - (leftCount - slot) * (.5 - .12) / leftCount
      : .5 + (slot - leftCount + 1) * (.90 - .5) / rightCount;
  });
  return x;
}

export function mountHelix(section, {ties, onSettle, onInspect}) {
  const rowX = lineup(ties);
  const flight = ties.map(({id}, i) => flightFor(id, i));
  const stage = section.querySelector('.hx-stage');
  const hero = document.querySelector('#hero');
  const view = hero.querySelector('.stk');
  const row = document.querySelector('#row');
  const rw = row.parentElement;
  const pieces = [...section.querySelectorAll('.hx-tie')].map(node => ({
    node, canvas: node.querySelector('canvas'), img: node.querySelector('img'),
    hanger: row.querySelector(`[data-id="${node.dataset.id}"]`)
  }));
  const header = document.getElementById('nav');
  const listeners = new AbortController();
  const {signal} = listeners;
  const savedTurn = sessionStorage.getItem('curva-spiral-turn');
  const restored = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const turn = {index: restored && savedTurn !== null && Number.isFinite(Number(savedTurn)) ? Number(savedTurn)
    : Math.max(0, ties.findIndex(({id}) => id === FIRST_TURN))};
  window.addEventListener('pagehide', () => {
    sessionStorage.setItem('curva-spiral-turn', String(turn.index));
  }, {signal});
  let seated;
  let geometry, measureFrame, destination = turn.index, interactive = false, drag, clickStart;
  const selected = () => ((Math.round(turn.index) % ties.length) + ties.length) % ties.length;

  function measure() {
    const h = view.clientHeight, w = view.clientWidth;
    const rack = row.getBoundingClientRect(), spiral = stage.getBoundingClientRect();
    const heroTop = hero.getBoundingClientRect().top + scrollY;
    const travel = hero.offsetHeight - h;
    const rackTop = rack.top + scrollY;
    const formed = Number(hero.style.getPropertyValue('--formed-height')) || h * .7;
    const fit = Math.min(1, rw.clientWidth / row.offsetWidth);
    const landingTop = (h - row.clientHeight * fit) * .78;
    geometry = {h, w, formed, headerHeight: header.offsetHeight, fit, rackLeft: rw.getBoundingClientRect().left, rackTop, height: row.clientHeight,
      start: heroTop + travel * .72, aligned: heroTop + travel * .94,
      spiral: spiral.top + scrollY + spiral.height / 2 - h / 2,
      end: Math.floor(Math.min(rackTop - landingTop, row.closest('#rack').getBoundingClientRect().top + scrollY)) - 2};
    const fitted = geometry.fit < 1;
    rw.classList.toggle('fitted-rack', fitted);
    rw.style.setProperty('--fitted-height', geometry.height * geometry.fit + 'px');
    row.style.transform = fitted ? `scale(${geometry.fit})` : '';
    for (const p of pieces) {
      const style = getComputedStyle(p.hanger);
      p.slot = parseFloat(style.getPropertyValue('--rest-slot'));
      p.left = parseFloat(style.getPropertyValue('--image-left'));
      p.right = p.left + (p.img.naturalWidth / (p.img.naturalHeight || 1)) * geometry.height;
      p.img.style.left = p.left + 'px';
      p.bladeTop = 18 + geometry.height * .02;
      p.bladeHeight = geometry.height * .97;
      p.img.style.height = geometry.height + 'px';
    }
    captureBlades();
    render();
  }

  function captureBlades() {
    row.dispatchEvent(new CustomEvent('captureblades', {detail(id, source, left, right, ratio, slot, top, bottom) {
      const p = pieces.find(entry => entry.node.dataset.id === id);
      const width = right - left;
      p.canvas.width = Math.ceil(width * ratio);
      p.canvas.height = source.height;
      p.canvas.getContext('2d').drawImage(source, left * ratio, 0, width * ratio, source.height,
        0, 0, p.canvas.width, source.height);
      Object.assign(p.canvas.style, {left: (left - slot) + 'px', width: width + 'px', height: source.style.height});
      p.left = left - slot;
      p.right = right - slot;
      p.img.hidden = true;
      p.slot = slot;
      p.bladeTop = top;
      p.bladeHeight = bottom - top;
    }}));
  }

  function render() {
    const {w,h,formed,fit,headerHeight,start,aligned,spiral,end,rackTop,height,rackLeft} = geometry;
    const y = scrollY;
    const rise = phase(y,start,aligned);
    const approach = (y - aligned) / (spiral - aligned);
    const exit = phase(y,spiral,end);
    const active = y > start && y < end;
    const rackHidden = y < end;
    row.classList.toggle('in-flight', rackHidden);
    if (seated && rackHidden) row.dispatchEvent(new Event('clothexit'));
    if (seated === false && !rackHidden) row.dispatchEvent(new Event('clothseated'));
    seated = !rackHidden;
    section.classList.toggle('in-flight',active);
    interactive = active && approach > .78 && exit < .15;
    section.classList.toggle('is-open',interactive);
    const heroArt = hero.querySelector('#cv,.hero-still');
    const blend = phase(y,start,start + (aligned-start)*.28);
    const labelOpacity = 1 - phase(rise, .22, .72);
    view.style.setProperty('--hero-label-opacity', labelOpacity);
    view.classList.toggle('ties-aligned', labelOpacity === 0);
    const rowHeight = Math.min(h * .47,w * .30);
    const dropProgress = Math.max(0, approach + .13);
    const rowTop = Math.max(h * .42, h * .56 - rowHeight / 2);
    const dropRoom = Math.min(.14 * h, .96 * h - rowTop - rowHeight);
    const descend = dropRoom * (1 - Math.exp(-5 * dropProgress ** 2));
    const greenTop = mix((h-formed)/2,rowTop,rise) + descend;
    const greenHeight = mix(formed,rowHeight,rise);
    if (heroArt) {
      heroArt.style.opacity = 1-blend;
      heroArt.style.transformOrigin = '50% 50%';
      if (heroArt.id === 'cv') heroArt.style.transform = y > start ?
        `translateY(${greenTop + greenHeight/2 - h/2}px) scale(${greenHeight/formed})` : '';
    }
    if (!active) return;
    pieces.forEach((p,i) => {
      // Release the blades in waves. Neighbours crossing in x take different
      // vertical arcs while the entire row retains its shared downward velocity.
      const {release, lane: laneShare} = flight[i];
      const entry = phase(approach, release, 1);
      const arc = 16 * entry ** 2 * (1 - entry) ** 2;

      const green = ties[i].id === HERO_TIE;
      const orbit = (i - turn.index) * Math.PI * 2 / pieces.length + (y - spiral) / h * .85 + .26;
      // Open the rotating helix into a fan in rack order before contact.
      const fan = (i / (pieces.length - 1) - .5) * Math.PI * .80;
      const atSpiral = (i - turn.index) * Math.PI * 2 / pieces.length;
      const nearestFan = fan + Math.round((atSpiral - fan) / (2 * Math.PI)) * 2 * Math.PI;
      const theta = mix(orbit, nearestFan, exit);
      const depth = Math.cos(theta);
      const perspective = 1 / (1 - .23 * depth);
      const coilHeight = Math.min(h * .30, w * .47) * perspective;
      const coilX = w * (.50 + .32 * Math.sin(theta) * perspective);
      const pitch = (i / (pieces.length - 1) - .5) * Math.min(h * .29, w * .57);
      const coilY = h * .45 + pitch + h * .105 * depth * perspective;
      const slotX = rackLeft + p.slot * fit;
      const fromY = green ? greenTop : mix(h*1.08,rowTop,rise)+descend;
      // Approach the moving rail gently. Its full viewport velocity is
      // inherited only at contact, so distant slots never pull a tie below the fold.
      const railY = rackTop - end + (end-y)*exit**4;
      const margin = h * .035;
      const coilTop = Math.max(headerHeight + margin,
        Math.min(h * .81 - coilHeight, coilY - coilHeight / 2));
      const bladeHeight = mix(green ? greenHeight : rowHeight, coilHeight, entry);
      const baseTop = mix(fromY, coilTop, entry);
      const lane = laneShare * h;
      const lift = Math.max(Math.min(0, headerHeight + margin - baseTop),
        Math.min(lane, Math.max(0, h - margin - bladeHeight - baseTop)));
      const travelScale = bladeHeight / p.bladeHeight;
      const top = mix(baseTop + lift * arc - p.bladeTop * travelScale, railY, exit);
      const scale = mix(travelScale, fit, exit);
      const angle = entry*(1-exit)*Math.sin(theta);
      // Allow for the offset between each blade and its hanger.
      const inset = w * .025;
      const left = inset - p.left * scale;
      const right = w - inset - p.right * scale;
      const freeX = mix(w * rowX[i], coilX, entry);
      const x = mix(Math.min(right, Math.max(left, freeX)), slotX, exit);
      const node = p.node.style;
      node.filter = `brightness(${1 - entry * (1-exit) * (1-depth) * .085})`;
      node.transform = `translate3d(${x}px,${top}px,0) rotate(${angle*7}deg) scale(${scale})`;
      node.opacity = green ? blend : 1;
      node.zIndex = Math.round(100 + depth*50);
    });
  }
  function scheduleMeasure() {
    cancelAnimationFrame(measureFrame);
    measureFrame = requestAnimationFrame(measure);
  }
  function settle() {
    onSettle(selected());
  }
  function shift(by) {
    destination += by;
    gsap.to(turn,{index:destination,duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : .65,overwrite:true,onUpdate:render,onComplete:settle});
  }
  stage.addEventListener('keydown',e => {
    if (e.key === 'Enter') onInspect(selected(),stage);
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {e.preventDefault();shift(e.key === 'ArrowRight'?1:-1);}
  },{signal});
  stage.addEventListener('pointerdown',e => {drag=clickStart=e.clientX;},{signal});
  stage.addEventListener('pointerup',e => {
    if (drag != null && Math.abs(e.clientX-drag)>25) shift(Math.sign(drag-e.clientX));
    drag=null;
  },{signal});
  stage.addEventListener('click',event => {
    if (!interactive || Math.abs(event.clientX-clickStart)>6 || event.target.closest('button')) return;
    const hit = pieces.map((piece,index) => ({piece,index})).sort((a,b) =>
      Number(b.piece.node.style.zIndex) - Number(a.piece.node.style.zIndex)).find(({piece}) => {
      const rect = (piece.img.hidden ? piece.canvas : piece.img).getBoundingClientRect();
      return event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
    if (!hit) return;
    if (hit.index === selected()) onInspect(hit.index,stage);
    else shift(hit.index-selected());
  },{signal});
  function scroll() {
    render();
  }
  window.addEventListener('scroll',scroll,{signal,passive:true});
  row.addEventListener('silkready',scheduleMeasure,{signal});
  window.addEventListener('pageshow',scheduleMeasure,{signal});
  const observer = new ResizeObserver(scheduleMeasure);
  [hero,view,stage,row,rw].forEach(el=>observer.observe(el));
  measure();
  onSettle(selected());
  return {shift,dispose() {
    observer.disconnect();listeners.abort();gsap.killTweensOf(turn);
    cancelAnimationFrame(measureFrame);
    row.classList.remove('in-flight');
    row.style.transform = '';
    rw.classList.remove('fitted-rack');
  }};
}
