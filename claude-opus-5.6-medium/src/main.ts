import '@fontsource-variable/fredoka';
import './ui/style.css';
import { Store } from './core/state';
import { Panel } from './ui/panel';
import { World } from './world';

const showNotice = (title: string, detail: string): void => {
  const notice = document.getElementById('notice')!;
  notice.querySelector('h2')!.textContent = title;
  notice.querySelector('p')!.textContent = detail;
  notice.hidden = false;
  document.documentElement.classList.add('unavailable');
};

const start = (): void => {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const store = new Store();
  const world = new World(canvas, store);
  const panel = new Panel(store, () => {
    store.reset();
    world.rig.reset();
  });

  const layout = () => world.resize(innerWidth, innerHeight, panel.insets());
  addEventListener('resize', layout);
  panel.onResize(layout);
  layout();

  canvas.addEventListener('webglcontextlost', () =>
    showNotice('The island drifted off', 'The graphics connection was interrupted. Reload the page to bring it back.'));

  world.start();
  document.documentElement.classList.add('ready');
  if (import.meta.env.DEV) Object.assign(window, { pocketWorld: { store, world } });
};

try {
  start();
} catch (error) {
  console.error(error);
  showNotice(
    'Pocket World can’t open here',
    'It needs WebGL 2 to draw the island. Try an up-to-date browser, or turn on hardware acceleration in this one’s settings.',
  );
}
