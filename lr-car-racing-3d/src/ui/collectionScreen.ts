/**
 * The model showroom screen: the fifteen real cars, presented.
 *
 * Presentation only. Nothing here reads or writes save data, economy, ownership or
 * physics — the fifteen cars are a visual collection, and the game's own six playable
 * cars, garage, upgrades, stats and economy are untouched (PRD section 5).
 */
import { REAL_CARS, getRealCar, type RealCarId } from '../config/realCars';
import type { CarShowroom, ShowAngle } from '../render/carShowroom';
import { logoMark } from './branding';
import { button, h, icon } from './dom';
import type { Screen } from './screenManager';
import type { UiContext } from './context';

const ANGLES: Array<[ShowAngle, string]> = [
  ['front', 'Front'],
  ['rear', 'Rear'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['top', 'Top'],
  ['front34', 'Front ¾'],
  ['rear34', 'Rear ¾'],
  ['detail', 'Detail'],
];

export function collectionScreen(context: UiContext, showroom: CarShowroom, startId?: RealCarId): Screen {
  let index = Math.max(0, REAL_CARS.findIndex((c) => c.id === (startId ?? REAL_CARS[0]!.id)));
  let colour = 0;
  let hologram = false;
  let spinning = true;
  let angle: ShowAngle | null = null;

  const element = h('div', { class: 'screen collection', 'data-screen': 'collection' });
  const spec = () => REAL_CARS[index]!;

  // ---- the car list, down the left ----
  const list = h('div', { class: 'collection-list' });
  const carButtons: HTMLButtonElement[] = [];
  const buildList = () => {
    carButtons.length = 0;
    list.replaceChildren(...REAL_CARS.map((car, i) => {
      const b = button(
        [h('b', null, car.name), h('small', null, car.manufacturer)],
        () => select(i),
        { class: `collection-item${i === index ? ' selected' : ''}`, id: `car-${car.id}` },
      );
      carButtons.push(b);
      return b;
    }));
  };

  // ---- the details for the selected car ----
  const title = h('h2', { class: 'collection-title' });
  const maker = h('p', { class: 'collection-maker' });
  const generation = h('p', { class: 'collection-generation' });
  const cues = h('ul', { class: 'collection-cues' });
  const swatches = h('div', { class: 'collection-swatches' });

  const buildDetails = () => {
    const car = spec();
    title.textContent = car.name;
    maker.textContent = `${car.manufacturer} · ${car.modelClass}`;
    generation.textContent = car.generation;
    cues.replaceChildren(...car.cues.map((cue) => h('li', null, cue)));
    swatches.replaceChildren(...car.colours.map((option, i) => button(
      [
        h('i', { class: 'chip-colour', style: `background:#${option.body.toString(16).padStart(6, '0')}` }),
        h('span', null, option.name),
      ],
      () => {
        colour = i;
        showroom.setCar(car.id, colour, hologram);
        buildDetails();
      },
      { class: `swatch${i === colour ? ' selected' : ''}`, id: `colour-${i}` },
    )));
  };

  // ---- the controls along the bottom ----
  const counter = h('span', { class: 'collection-counter' });
  const updateCounter = () => { counter.textContent = `${index + 1} / ${REAL_CARS.length}`; };

  const angleRow = h('div', { class: 'collection-angles' });
  const buildAngles = () => {
    angleRow.replaceChildren(...ANGLES.map(([id, label]) => button(label, () => {
      angle = angle === id ? null : id;
      showroom.setAngle(angle);
      spinning = !angle;
      showroom.setAutoRotate(!angle);
      buildAngles();
      buildToggles();
    }, { class: `chip-btn${angle === id ? ' selected' : ''}`, id: `angle-${id}`, sound: 'click' })));
  };

  // The two toggle buttons are built once and their labels updated in place, so a
  // repeated tap can never create a second button or a second handler.
  const spinButton = button([icon('pause'), h('span', null, 'Pause turn')], () => {
    spinning = !spinning;
    if (spinning) {
      angle = null;
      showroom.setAngle(null);
      showroom.setAutoRotate(true);
    } else {
      showroom.setAutoRotate(false);
    }
    buildAngles();
    buildToggles();
  }, { class: 'chip-btn', id: 'toggle-spin' });
  const hologramButton = button([h('span', null, 'Hologram')], () => {
    hologram = !hologram;
    showroom.showHologram(hologram);
    buildToggles();
  }, { class: 'chip-btn', id: 'toggle-hologram' });

  const buildToggles = () => {
    spinButton.replaceChildren(
      icon(spinning ? 'pause' : 'play'),
      h('span', null, spinning ? 'Pause turn' : '360° turn'),
    );
    spinButton.className = `chip-btn${spinning ? ' selected' : ''}`;
    hologramButton.replaceChildren(h('span', null, hologram ? 'Hologram on' : 'Hologram'));
    hologramButton.className = `chip-btn${hologram ? ' selected' : ''}`;
  };

  const select = (next: number) => {
    index = (next + REAL_CARS.length) % REAL_CARS.length;
    colour = 0;
    angle = null;
    showroom.setAngle(null);
    spinning = true;
    showroom.setAutoRotate(true);
    showroom.setCar(spec().id, colour, hologram);
    buildList();
    buildDetails();
    buildAngles();
    buildToggles();
    updateCounter();
  };

  const stage = h('div', { class: 'collection-stage' },
    h('div', { class: 'collection-brand' }, logoMark('collection-logo'), h('span', null, 'LR Showroom')),
  );

  const controls = h('div', { class: 'collection-controls' },
    button([icon('left'), h('span', null, 'Prev')], () => select(index - 1), { class: 'chip-btn', id: 'prev-car' }),
    counter,
    button([h('span', null, 'Next'), icon('right')], () => select(index + 1), { class: 'chip-btn', id: 'next-car' }),
    spinButton,
    hologramButton,
    angleRow,
    button([icon('left'), h('span', null, 'Back')], () => context.screens.back(), { class: 'chip-btn ghost', id: 'back' }),
  );

  const details = h('div', { class: 'collection-details' },
    title, maker, generation,
    h('h3', null, 'Design cues'),
    cues,
    h('h3', null, 'Palette'),
    swatches,
  );

  element.append(
    h('div', { class: 'collection-left' },
      h('div', { class: 'collection-head' },
        h('h1', null, 'Model Showroom'),
        h('small', null, '15-car collection'),
      ),
      list,
    ),
    stage,
    details,
    controls,
  );

  buildList();
  buildDetails();
  buildAngles();
  buildToggles();
  updateCounter();

  // Drag to turn the car, the same way the garage does.
  const pointers = new Map<number, { x: number; y: number }>();
  let last = { x: 0, y: 0 };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const rotate = (event: PointerEvent) => {
    if (pointers.size === 1) {
      showroom.rotate(event.clientX - last.x, event.clientY - last.y);
      spinning = false;
      buildToggles();
    } else if (pointers.size === 2) {
      showroom.zoomBy((before - spread()) * 0.02);
    }
  };
  let before = 0;
  stage.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    last = { x: event.clientX, y: event.clientY };
    before = spread();
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    rotate(event);
    last = { x: event.clientX, y: event.clientY };
    before = spread();
  });
  const release = (event: PointerEvent) => { pointers.delete(event.pointerId); };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel', (event) => showroom.zoomBy(event.deltaY * 0.006), { passive: true });

  return {
    id: 'collection',
    element,
    onShow: () => {
      showroom.setFraming(0.5, 0.46, 0.62);
      showroom.setCar(spec().id, colour, hologram, !showroom.ready);
      showroom.setAutoRotate(spinning);
      buildToggles();
    },
    // No onBack: the screen manager's own pop is exactly what Back should do here, and
    // returning true from an onBack that called back() recursed until the stack overflowed.
  };
}

/** The roster, for tests and for the asset inventory. */
export const collectionCarIds: readonly RealCarId[] = REAL_CARS.map((c) => c.id);

export { getRealCar };
