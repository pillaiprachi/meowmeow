import {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {PRODUCTS} from '../shop/store';
import {mountHelix} from '../motion/helix';

export function TieHelix({onInspect}) {
  const section = useRef(null);
  const controls = useRef(null);
  const inspect = useRef(onInspect);
  inspect.current = onInspect;
  const ties = useMemo(() => Object.entries(PRODUCTS)
    .map(([id, product]) => ({
      id, name: product.name, image: `/helix-assets/${id}-blade.webp`,
    })), []);
  const [current, setCurrent] = useState(null);

  function open(index, button) {
    const tie = ties[index];
    if (inspect.current) {
      inspect.current({id: tie.id, button, onClose() {}});
      return;
    }
    // Reuse the rack's product detail on the same page instead of reloading.
    const rackTie = document.querySelector(`.rack-item[data-id="${CSS.escape(tie.id)}"] .tie`);
    if (rackTie) rackTie.click();
    else location.assign(`/?tie=${encodeURIComponent(tie.id)}#rack`);
  }

  useLayoutEffect(() => {
    controls.current = mountHelix(section.current, {
      ties,
      onSettle: setCurrent,
      onMove: () => setCurrent(null),
      onInspect: open
    });
    return () => controls.current.dispose();
  }, [ties]);

  const tie = current == null ? null : ties[current];

  return (
    <section id="helix" className="hx" ref={section} aria-labelledby="helix-title">
      <header className="hx-head">
        <h2 id="helix-title">THE SPIRAL</h2>
        <span>DRAG, OR USE ← →</span>
      </header>
      <div className="hx-stage" tabIndex={0} role="group" aria-roledescription="carousel"
        aria-label="Ties. Use the left and right arrow keys to turn, Enter to open.">
        <div className="hx-ring">
          {ties.map(item => (
            <button key={item.id} data-id={item.id} type="button" className="hx-tie" tabIndex={-1} aria-label={item.name}>
              <img src={item.image} alt="" draggable="false" />
              <canvas aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="hx-caption">
          <b>{tie?.name}</b>
          <button type="button" className="cta" tabIndex={tie ? 0 : -1}
            onClick={event => open(current, event.currentTarget)}>VIEW THE TIE</button>
        </div>
      </div>
      <nav className="hx-nav" aria-label="Spiral controls">
        <button type="button" onClick={() => controls.current?.shift(-1)}>← PREVIOUS</button>
        <button type="button" onClick={() => controls.current?.shift(1)}>NEXT →</button>
      </nav>
      <p className="hx-sr" aria-live="polite">{tie ? `${tie.name}, ${current + 1} of ${ties.length}` : ''}</p>
    </section>
  );
}