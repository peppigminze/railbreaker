// Gemeinsame peppigminze-Leiste (pm-kit.js, als klassisches Script vor dem Spiel geladen):
// Rück-Link zum Hub, Ton, Anleitung und Einstellungen – im selben Look wie alle Spiele auf peppigminze.com.
// Im Spiel ist die Maus gefangen; dann blendet sich die Leiste von selbst aus.

const LAST_MASTER = 'railbreaker.pmkit.lastMaster';
const visible = (name) => {
  const el = document.getElementById('menu-' + name);
  return !!el && !el.classList.contains('hidden');
};

export function mountBar(game) {
  if (typeof window === 'undefined' || !window.PMKit) return null;
  // Über den bestehenden Master-Regler, damit Speichern, Anzeige und Audio wie gewohnt mitziehen
  const setMaster = (v) => {
    const el = document.getElementById('setMaster');
    if (!el) return;
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return window.PMKit.mount({
    id: 'railbreaker',
    name: 'RAILBREAKER',
    theme: {
      bg: '#0b0418',
      surface: '#12082a',
      text: '#ffffff',
      muted: 'rgba(255, 255, 255, 0.68)',
      accent: '#19e6ff',
      onAccent: '#0b0418',
      line: 'rgba(25, 230, 255, 0.28)',
      lineStrong: 'rgba(255, 43, 214, 0.55)',
      font: 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Liberation Mono", Menlo, monospace',
      radius: 2,
    },
    mode: () => {
      if (visible('main')) return 'home';
      if (visible('pause') || visible('over')) return 'menu';
      return 'off'; // Unterseiten (Settings, Controls, Highscores) und das Spiel selbst
    },
    // Pause und Game Over haben eigene Settings-Knöpfe mit passendem «Zurück»
    buttons: { home: ['sound', 'info', 'settings'], menu: ['sound', 'info'] },
    sound: {
      get: () => game.settings.volMaster > 0,
      set: (on) => {
        if (on) {
          const last = parseFloat(localStorage.getItem(LAST_MASTER));
          setMaster(last > 0 ? last : 0.8);
        } else {
          try {
            localStorage.setItem(LAST_MASTER, String(game.settings.volMaster));
          } catch (e) {
            // privater Modus: ohne Merken
          }
          setMaster(0);
        }
      },
    },
    settings: () => document.getElementById('btnSettings').click(),
    info: {
      title: 'So spielst du RAILBREAKER',
      intro: 'Bau deine Achterbahn, kämpf darauf: ein 3D-Movement-Shooter, in dem Tempo und Punkte zählen. Gespielt wird mit Maus und Tastatur.',
      sections: [
        {
          h: 'Steuerung',
          keys: [
            ['WASD', 'Bewegen (W halten = Sprint)'],
            ['Maus', 'Umsehen'],
            ['Linksklick', 'Pulse Carbine'],
            ['Rechtsklick halten', 'Rail-Gun: Die Rail wächst in Blickrichtung, die Maus steuert die Kurve'],
            ['Leertaste', 'Springen · Doppelsprung · Wall-Jump · Rail-Absprung'],
            ['Shift', 'Dash (2 Ladungen, unverwundbar)'],
            ['C / Ctrl', 'Slide'],
            ['Esc · R · T', 'Pause · Neustart (gleicher Seed) · Tutorial überspringen'],
          ],
        },
        {
          h: 'Beim Grinden',
          keys: [
            ['W / S', 'Speed-Pumping – im Takt der Musik gibt es einen Bonus'],
            ['A / D', 'Lehnen, seitlicher Absprung'],
          ],
        },
        {
          h: 'Gut zu wissen',
          list: [
            'Gleicher Seed = gleiche Stadt. Dein bester Run pro Seed läuft als Ghost mit.',
            'Beim Start wird die Maus gefangen; Esc gibt sie wieder frei.',
            'Alle Tasten lassen sich unter «Controls» ändern.',
          ],
        },
      ],
      more: { label: 'Tasten ändern', run: () => document.getElementById('btnControls').click() },
    },
  });
}
