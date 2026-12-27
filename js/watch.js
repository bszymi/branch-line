// If the game cannot be loaded at all, say so in place of the loading text.
document.getElementById('start').addEventListener('error', () => { document.getElementById('splashText').textContent = 'The game could not be loaded. Check your connection and reload the page.'; });
