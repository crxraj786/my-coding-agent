/** Guided first drive: each step completes when the player actually does it. */
import type { RaceSim } from '../race/simulation';
import type { DriverInput } from '../vehicle/physics';
import { button, h } from '../ui/dom';

interface Step {
  title: string;
  text: string;
  /** Returns progress 0..1; the step completes at 1. Omit for read-and-continue steps. */
  progress?: (context: StepContext) => number;
}

interface StepContext {
  sim: RaceSim;
  input: DriverInput;
  /** Scratch values that live for one step. */
  memory: Record<string, number>;
  dt: number;
}

const hold = (context: StepContext, active: boolean, seconds: number): number => {
  context.memory.held = (context.memory.held ?? 0) + (active ? context.dt : 0);
  return context.memory.held / seconds;
};

const STEPS: Step[] = [
  { title: 'Accelerate', text: 'Hold GAS (or the ↑ key) and get up to 70 km/h.', progress: ({ sim }) => (sim.player.speed * 3.6) / 70 },
  {
    title: 'Steer', text: 'Use the arrow buttons to weave: turn left, then right.',
    progress: ({ sim, input, memory }) => {
      if (sim.player.speed > 4 && input.steer < 0) memory.left = 1;
      if (sim.player.speed > 4 && input.steer > 0) memory.right = 1;
      return ((memory.left ?? 0) + (memory.right ?? 0)) / 2;
    },
  },
  {
    title: 'Brake', text: 'Build some speed, then hold BRAKE until you slow below 25 km/h.',
    progress: ({ sim, input, memory }) => {
      const kmh = sim.player.speed * 3.6;
      if (kmh > 50) memory.fast = 1;
      if (memory.fast && input.brake > 0) memory.braked = 1;
      return memory.braked && kmh < 25 ? 1 : ((memory.fast ?? 0) + (memory.braked ?? 0)) / 3;
    },
  },
  { title: 'Nitro', text: 'While moving, hold NITRO for a burst of speed.', progress: (c) => hold(c, c.sim.player.nitroActive, 1) },
  {
    title: 'Drift', text: 'At speed, hold DRIFT and steer to slide. Drifting refills nitro.',
    progress: (c) => hold(c, c.sim.player.drifting, 0.7),
  },
  { title: 'Recover', text: 'Stuck or facing the wrong way? The reset button (or R) puts you back on the road.' },
  { title: 'Race rules', text: 'Pass every checkpoint and cross the line to complete a lap. In Career, finish in the top 3 to earn stars.' },
];

export class Tutorial {
  readonly element: HTMLElement;
  private index = 0;
  private memory: Record<string, number> = {};
  private celebrate = 0;
  private readonly title = h('h2');
  private readonly text = h('p');
  private readonly fill = h('span');
  private readonly actions = h('div', { class: 'tutorial-actions' });

  constructor(private readonly done: () => void) {
    this.element = h('div', { class: 'tutorial panel', 'aria-live': 'polite' },
      this.title, this.text, h('div', { class: 'progress' }, this.fill), this.actions);
    this.show();
  }

  get step(): number {
    return this.index;
  }

  restart(): void {
    this.index = 0;
    this.show();
  }

  private show(): void {
    const step = STEPS[this.index]!;
    this.memory = {};
    this.celebrate = 0;
    this.element.classList.remove('complete');
    this.title.textContent = `${this.index + 1}/${STEPS.length} · ${step.title}`;
    this.text.textContent = step.text;
    this.fill.style.width = '0%';
    const last = this.index === STEPS.length - 1;
    this.actions.replaceChildren(
      last ? button('Finish tutorial ✓', () => this.done(), { class: 'primary', id: 'tutorial-finish' })
        : button(step.progress ? 'Skip step' : 'Continue', () => this.advance(), { id: 'tutorial-next' }),
    );
  }

  private advance(): void {
    if (this.index < STEPS.length - 1) {
      this.index++;
      this.show();
    }
  }

  update(sim: RaceSim, input: DriverInput, dt: number): void {
    const step = STEPS[this.index]!;
    if (!step.progress) return;
    if (this.celebrate > 0) {
      this.celebrate -= dt;
      if (this.celebrate <= 0) this.advance();
      return;
    }
    const progress = Math.min(1, step.progress({ sim, input, memory: this.memory, dt }));
    this.fill.style.width = `${Math.round(progress * 100)}%`;
    if (progress >= 1) {
      this.celebrate = 0.9;
      this.element.classList.add('complete');
    }
  }
}
