import { createApp } from './app';
import { Store } from './state';

function showFallback(message: string): void {
  document.getElementById('fallback-message')!.textContent = message;
  document.getElementById('fallback')!.hidden = false;
  document.getElementById('panel')!.setAttribute('inert', '');
}

function boot(): void {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  if (!context) {
    showFallback('Your browser couldn’t start WebGL 2.');
    return;
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    showFallback('The graphics context was lost. It should come back in a moment; if not, reload the page.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    document.getElementById('fallback')!.hidden = true;
    document.getElementById('panel')!.removeAttribute('inert');
  });

  try {
    const app = createApp(canvas, context, new Store());
    app.start();
    if (import.meta.env.DEV) Object.assign(window, { __pocket: app.inspect });
  } catch (error) {
    console.error(error);
    showFallback('Something went wrong while building the island.');
  }
}

boot();
