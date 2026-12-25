/** Car selection, upgrades and cosmetics around the 3D turntable. */
import { COSMETICS, PAINTS, type CosmeticSlot } from '../config/cosmetics';
import { MAX_UPGRADE_LEVEL, UPGRADES, emptyUpgrades, upgradeCost, type UpgradeDefinition, type UpgradeLevels } from '../config/upgrades';
import { VEHICLES, getVehicle, type VehicleId } from '../config/vehicles';
import { buyCar, buyUpgrade, fitCosmetic, ownsCosmetic, selectCar, totalStars, type Purchase } from '../economy/economy';
import type { Showroom } from '../render/showroom';
import { newCarSave } from '../save/schema';
import { buildSpec, computeStats, type VehicleStats } from '../vehicle/spec';
import { logoMark } from './branding';
import type { UiContext } from './context';
import { button, coins, h, icon, uiHooks, type Child } from './dom';
import { header } from './menuScreens';
import type { Screen } from './screenManager';
import { carSilhouette, fillBar, paintColor } from './vehicleUi';

type Tab = 'stats' | 'upgrades' | CosmeticSlot;

const TABS: Array<[Tab, string]> = [
  ['stats', 'Stats'], ['upgrades', 'Upgrade'], ['paint', 'Paint'], ['wheel', 'Wheels'], ['spoiler', 'Spoiler'], ['decal', 'Decal'],
];

interface StatRow {
  key: keyof VehicleStats;
  name: string;
  /** Values mapped to an empty and a full bar. */
  range: [number, number];
  format(value: number): string;
}

const STATS: StatRow[] = [
  { key: 'topSpeedKmh', name: 'Top speed', range: [180, 340], format: (v) => `${v} km/h` },
  { key: 'zeroTo100', name: '0–100 km/h', range: [4.6, 1.8], format: (v) => `${v.toFixed(2)} s` },
  { key: 'braking100m', name: 'Braking 100–0', range: [34, 18], format: (v) => `${v.toFixed(1)} m` },
  { key: 'gripG', name: 'Grip', range: [1, 2.1], format: (v) => `${v.toFixed(2)} g` },
  { key: 'response', name: 'Handling', range: [3, 10], format: (v) => `${v.toFixed(1)} / 10` },
  { key: 'nitroSeconds', name: 'Nitro', range: [1.5, 6], format: (v) => `${v.toFixed(1)} s` },
  { key: 'massKg', name: 'Mass', range: [1900, 850], format: (v) => `${v} kg` },
];

const UPGRADE_STATS: Record<UpgradeDefinition['id'], Array<keyof VehicleStats>> = {
  engine: ['topSpeedKmh', 'zeroTo100'], tyres: ['gripG'], brakes: ['braking100m'], nitro: ['nitroSeconds'], weight: ['massKg', 'zeroTo100'],
};

const statsFor = (id: VehicleId, levels: UpgradeLevels) => computeStats(buildSpec(id, levels));

function comparison(before: VehicleStats, after: VehicleStats, keys: Array<keyof VehicleStats>): HTMLElement {
  return h('dl', { class: 'compare' }, STATS.filter((s) => keys.includes(s.key)).map((s) => [
    h('dt', null, s.name), h('dd', null, `${s.format(before[s.key])} → `, h('b', null, s.format(after[s.key]))),
  ]));
}

export function garageScreen(context: UiContext, showroom: Showroom): Screen {
  const element = h('div', { class: 'screen garage', 'data-screen': 'garage' });
  let viewing: VehicleId = context.save.data.selectedCar;
  let tab: Tab = 'stats';
  let preview: Partial<Record<CosmeticSlot, string>> = {};
  let shownCar: VehicleId | null = null;

  const fitted = () => context.save.data.cars[viewing] ?? newCarSave(viewing);

  const showCar = () => {
    const car = getVehicle(viewing);
    const owned = fitted();
    showroom.setCar({
      body: car.body, paint: preview.paint ?? owned.paint, decal: preview.decal ?? owned.decal,
      wheel: preview.wheel ?? owned.wheel, spoiler: preview.spoiler ?? owned.spoiler, number: 7,
    });
    // Changing to another car fades the stage's light pulse in; the car itself simply appears.
    if (shownCar !== viewing) {
      shownCar = viewing;
      element.querySelector('.garage-stage')?.classList.remove('switching');
      void element.offsetWidth;
      element.querySelector('.garage-stage')?.classList.add('switching');
    }
  };

  /** Applies a purchase result, or explains why nothing was charged. */
  const settle = async (purchase: Purchase, cost: number, done: string): Promise<boolean> => {
    if (purchase.ok) {
      await context.save.commit(purchase.data);
      if (purchase.cost > 0) uiHooks.sound('buy');
      context.screens.toast(context.save.writeFailed ? 'Could not write the save file. Progress is kept until you close the game.' : done);
      return true;
    }
    uiHooks.sound('error');
    const short = cost - context.save.data.coins;
    context.screens.toast(purchase.reason === 'coins' ? `Not enough coins: you need ${short.toLocaleString('en-US')} more.` : 'That is not available yet.');
    return false;
  };

  const confirmPurchase = (title: string, cost: number, details: Child = null) =>
    context.screens.confirm({ title, body: [details, h('p', null, 'Price ', coins(cost), '   You have ', coins(context.save.data.coins))], confirm: 'Buy' });

  const purchaseCar = async () => {
    const car = getVehicle(viewing);
    if (context.save.data.coins < car.price) {
      await settle(buyCar(context.save.data, viewing), car.price, '');
      return;
    }
    if (!(await confirmPurchase(`Buy ${car.name}?`, car.price))) return;
    if (await settle(buyCar(context.save.data, viewing), car.price, `${car.name} is yours and selected.`)) render();
  };

  const purchaseUpgrade = async (upgrade: UpgradeDefinition) => {
    const owned = context.save.data.cars[viewing];
    if (!owned) return;
    const cost = upgradeCost(getVehicle(viewing), owned.upgrades[upgrade.id]);
    if (cost === null) return;
    if (context.save.data.coins < cost) {
      await settle(buyUpgrade(context.save.data, viewing, upgrade.id), cost, '');
      return;
    }
    const next = { ...owned.upgrades, [upgrade.id]: owned.upgrades[upgrade.id] + 1 };
    const details = comparison(statsFor(viewing, owned.upgrades), statsFor(viewing, next), UPGRADE_STATS[upgrade.id]);
    if (!(await confirmPurchase(`${upgrade.name} level ${next[upgrade.id]}?`, cost, details))) return;
    if (await settle(buyUpgrade(context.save.data, viewing, upgrade.id), cost, `${upgrade.name} upgraded.`)) render();
  };

  const applyCosmetic = async (slot: CosmeticSlot, id: string) => {
    const item = COSMETICS[slot].find((c) => c.id === id)!;
    const cost = ownsCosmetic(context.save.data, viewing, slot, id) ? 0 : item.price;
    if (cost > 0 && context.save.data.coins >= cost && !(await confirmPurchase(`Buy ${item.name}?`, cost))) return;
    if (await settle(fitCosmetic(context.save.data, viewing, slot, id), cost, `${item.name} fitted.`)) {
      delete preview[slot];
      render();
    }
  };

  const statsPanel = () => {
    const stats = statsFor(viewing, context.save.data.cars[viewing]?.upgrades ?? emptyUpgrades());
    return [
      h('p', { class: 'muted' }, getVehicle(viewing).description),
      STATS.map((s) => {
        const bar = h('i');
        fillBar(bar, (stats[s.key] - s.range[0]) / (s.range[1] - s.range[0]));
        return h('div', { class: 'stat' }, h('span', null, s.name), h('b', null, s.format(stats[s.key])), bar);
      }),
    ];
  };

  const upgradePanel = () => {
    const owned = context.save.data.cars[viewing];
    if (!owned) return h('p', { class: 'muted' }, 'Buy this car to upgrade it.');
    return UPGRADES.map((upgrade) => {
      const level = owned.upgrades[upgrade.id];
      const cost = upgradeCost(getVehicle(viewing), level);
      return h('div', { class: 'upgrade' },
        h('div', null,
          h('strong', null, upgrade.name),
          h('span', { class: 'pips', 'aria-label': `Level ${level} of ${MAX_UPGRADE_LEVEL}` },
            Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => h('i', { class: i < level ? 'on' : '' }))),
          h('small', null, upgrade.description),
        ),
        cost === null ? h('span', { class: 'maxed' }, 'MAX')
          : button(coins(cost), () => void purchaseUpgrade(upgrade), {
              class: cost > context.save.data.coins ? 'short' : 'primary', id: `upgrade-${upgrade.id}`, label: `Upgrade ${upgrade.name}`,
            }),
      );
    });
  };

  const cosmeticPanel = (slot: CosmeticSlot) => {
    const data = context.save.data;
    const owned = data.cars[viewing];
    const current = fitted()[slot];
    const chosen = preview[slot] ?? current;
    const item = COSMETICS[slot].find((c) => c.id === chosen)!;
    const have = ownsCosmetic(data, viewing, slot, chosen);
    return [
      h('div', { class: `choices ${slot === 'paint' ? 'swatches' : ''}` }, COSMETICS[slot].map((c) => {
        const paint = slot === 'paint' ? PAINTS.find((p) => p.id === c.id)! : null;
        const status = c.id === current && owned ? 'Fitted' : ownsCosmetic(data, viewing, slot, c.id) && owned ? 'Owned' : null;
        return button(
          [paint ? h('i', { class: 'swatch', style: `--color:#${paint.color.toString(16).padStart(6, '0')}` }) : null,
            h('span', null, c.name), h('small', null, status ?? (c.price ? coins(c.price) : 'Free'))],
          () => {
            preview[slot] = c.id;
            showCar();
            render();
          },
          { class: c.id === chosen ? 'selected' : '', id: `${slot}-${c.id}` },
        );
      })),
      !owned ? h('p', { class: 'muted' }, 'Preview only — buy this car to fit parts.')
        : chosen === current ? h('p', { class: 'muted' }, 'Tap an item to preview it on the car.')
        : button(have ? `Fit ${item.name}` : ['Buy & fit ', coins(item.price)], () => void applyCosmetic(slot, chosen), { class: 'primary', id: 'apply' }),
    ];
  };

  const action = () => {
    const data = context.save.data;
    const car = getVehicle(viewing);
    if (data.cars[viewing]) {
      if (data.selectedCar === viewing) return button('✓ Selected', () => {}, { disabled: true, id: 'select' });
      return button('Select car', () => {
        const next = selectCar(context.save.data, viewing);
        if (next) void context.save.commit(next);
        render();
      }, { class: 'primary', id: 'select' });
    }
    if (totalStars(data) < car.unlockStars) {
      return button([icon('lock'), ` Earn ${car.unlockStars} ★ in Career (you have ${totalStars(data)})`], () => {}, { disabled: true, id: 'buy-car' });
    }
    return button(['Buy ', coins(car.price)], () => void purchaseCar(), { class: 'primary', id: 'buy-car' });
  };

  const frame = () => {
    const stage = element.querySelector('.garage-stage');
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    if (box.width) {
      showroom.setFraming((box.left + box.width / 2) / window.innerWidth, (box.top + box.height * 0.5) / window.innerHeight, box.width / window.innerWidth);
    }
  };

  /**
   * The area the car is drawn in. Dragging turns the car; pinching or the wheel zooms. The car
   * itself is drawn by the renderer, so the same area also carries the brief light pulse of a car
   * switch (class `switching`) that softens the change.
   */
  const stage = () => {
    const pointers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const release = (e: PointerEvent) => pointers.delete(e.pointerId);
    return h('div', {
      class: 'garage-stage',
      onPointerdown: (e: PointerEvent) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      onPointermove: (e: PointerEvent) => {
        const last = pointers.get(e.pointerId);
        if (!last) return;
        const before = spread();
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) showroom.rotate(e.clientX - last.x, e.clientY - last.y);
        else showroom.zoom((before - spread()) * 0.02);
      },
      onPointerup: release,
      onPointercancel: release,
      onWheel: (e: WheelEvent) => showroom.zoom(e.deltaY * 0.006),
      // The brand sits in the top corner of the car as one compact badge, inside the stage, so it
      // takes no room in the screen's grid and never swallows a drag.
    }, h('div', { class: 'garage-brand' }, h('span', { class: 'garage-name' }, 'LR Garage'), logoMark('garage-logo')));
  };

  const render = () => {
    const data = context.save.data;
    const car = getVehicle(viewing);
    const scroll = element.querySelector('.panel-body')?.scrollTop ?? 0;
    const body = h('div', { class: 'panel-body' }, tab === 'stats' ? statsPanel() : tab === 'upgrades' ? upgradePanel() : cosmeticPanel(tab));
    const stageElement = stage();
    element.replaceChildren(
      header('Garage', context),
      // The brand sits in the top corner of the car stage as one compact badge.
      stageElement,
      h('nav', { class: 'garage-cars' }, VEHICLES.map((v) => {
        const locked = totalStars(data) < v.unlockStars && !data.cars[v.id];
        const status: Child = data.selectedCar === v.id ? '✓ Selected' : data.cars[v.id] ? 'Owned'
          : locked ? [icon('lock'), ` ${v.unlockStars} ★`] : coins(v.price);
        const look = data.cars[v.id] ?? newCarSave(v.id);
        return button([
          carSilhouette(locked ? '#56627a' : paintColor(look.paint)),
          h('strong', null, v.name), h('small', null, v.vehicleClass), h('small', { class: 'status' }, status),
        ], () => {
          viewing = v.id;
          preview = {};
          showCar();
          render();
        }, { class: `${v.id === viewing ? 'selected' : ''} ${locked ? 'locked' : ''}`.trim(), id: `car-${v.id}` });
      })),
      stageElement,
      h('div', { class: 'garage-plate' },
        h('div', { class: 'garage-car' }, h('h2', null, car.name), h('p', null, car.vehicleClass)),
        // The 15-car model showroom. Presentation only: it opens a viewer and changes
        // nothing about the cars owned here, their stats, prices or upgrades.
        h('div', { class: 'garage-actions' },
          button([icon('car'), h('span', null, 'Model showroom')], () => context.openShowroom(), {
            class: 'ghost showroom-link', id: 'open-showroom',
          }),
          action())),
      h('aside', { class: 'garage-panel panel' },
        h('div', { class: 'tabs' }, TABS.map(([id, name]) =>
          button(name, () => {
            tab = id;
            preview = {};
            showCar();
            render();
          }, { class: id === tab ? 'selected' : '', id: `tab-${id}` }),
        )),
        body,
      ),
    );
    body.scrollTop = scroll;
    frame();
  };

  return {
    id: 'garage', element,
    onShow: () => {
      showCar();
      render();
    },
    onClose: () => element.classList.remove('switching'),
  };
}
