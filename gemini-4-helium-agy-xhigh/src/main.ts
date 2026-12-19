import './styles/main.css';
import { WorldStateController } from './state/worldState';
import { createPocketWorld } from './scene/world';
import { createControlsUI } from './ui/controls';

function showFallback(container: HTMLElement, heading: string, message: string): void {
  const wrap = document.createElement('div');
  wrap.className = 'fallback-card';
  wrap.setAttribute('role', 'alert');

  const inner = document.createElement('div');
  inner.className = 'fallback-inner';

  const title = document.createElement('h1');
  title.textContent = heading;

  const body = document.createElement('p');
  body.textContent = message;

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'reset-btn';
  retryBtn.textContent = 'Reload page';
  retryBtn.addEventListener('click', () => window.location.reload());

  inner.append(title, body, retryBtn);
  wrap.appendChild(inner);
  container.innerHTML = '';
  container.appendChild(wrap);
}

function hasWebGLSupport(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (testCanvas.getContext('webgl2') || testCanvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

function boot(): void {
  const sceneContainer = document.getElementById('scene-container');
  const uiRoot = document.getElementById('ui-root');
  if (!sceneContainer || !uiRoot) return;

  if (!hasWebGLSupport()) {
    showFallback(
      sceneContainer,
      'WebGL is unavailable',
      'Pocket World renders its floating island with WebGL. Enable hardware acceleration or open this page in a browser that supports WebGL.',
    );
    return;
  }

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stateController = new WorldStateController(reducedMotionQuery.matches);
  const handleMotionChange = (e: MediaQueryListEvent) => {
    stateController.setReducedMotion(e.matches);
  };
  reducedMotionQuery.addEventListener('change', handleMotionChange);

  let contextNotice: HTMLDivElement | null = null;
  const hideContextNotice = () => {
    if (contextNotice) {
      contextNotice.remove();
      contextNotice = null;
    }
  };
  const showContextNotice = () => {
    if (contextNotice) return;
    contextNotice = document.createElement('div');
    contextNotice.className = 'context-notice';
    contextNotice.setAttribute('role', 'status');
    contextNotice.textContent = 'Graphics context paused. Waiting for WebGL to recover.';
    document.body.appendChild(contextNotice);
  };

  let world;
  try {
    world = createPocketWorld(sceneContainer, stateController, {
      onThemeChange: (theme) => {
        document.documentElement.dataset.theme = theme;
      },
      onWebGLContextLost: showContextNotice,
      onWebGLRestored: hideContextNotice,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unexpected graphics error.';
    showFallback(
      sceneContainer,
      'Could not start Pocket World',
      `The 3D renderer failed to initialize (${detail}). Try refreshing the page or closing other WebGL tabs.`,
    );
    reducedMotionQuery.removeEventListener('change', handleMotionChange);
    return;
  }

  const controlsUI = createControlsUI(uiRoot, stateController, () => {
    stateController.reset();
    world.resetCamera();
  });

  window.addEventListener(
    'pagehide',
    () => {
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
      controlsUI.dispose();
      world.dispose();
      hideContextNotice();
    },
    { once: true },
  );
}

boot();
