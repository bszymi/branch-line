// Starts the game.
import { App } from './app/app.js';
import { $ } from './ui/format.js';

function boot(data) {
  try {
    const app = window.branchLine = new App(data?.save);
    window.claude?.hot?.snapshot?.(() => ({ save: app.game.save() }));
    app.ui.refresh();
    $('splash').remove();
  } catch (e) {
    console.error(e);
    $('splashText').textContent = 'The 3D view could not start. This game needs a browser with WebGL turned on.';
  }
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
