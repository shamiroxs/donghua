import { actionList, keyFor, loadManifest, setKey } from './actions';
import { ensurePavilionStyles } from './pavilionTheme';

const RESERVED = /^(Key[WASDMLVNRI]|Arrow.*)$/;

export class ControlsPanel {
  isOpen = false;
  private readonly button = document.createElement('button');
  private readonly panel = document.createElement('div');
  private waiting = '';

  constructor(private readonly onChange: () => void) {
    ensurePavilionStyles();

    this.button.className = 'dp-seal-btn';
    this.button.style.right = '124px';
    this.button.style.fontSize = '20px';
    this.button.title = 'Keybindings';
    this.button.textContent = '⌨';
    this.button.onclick = () => { this.button.blur(); void this.toggle(!this.isOpen); };

    this.panel.className = 'dp-panel';
    this.panel.style.display = 'none';

    document.body.append(this.button, this.panel);
    window.addEventListener('keydown', this.capture, true);
  }

  private readonly capture = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') return void this.toggle(false);
    if (!this.waiting) return;
    void this.assign(this.waiting, e.code);
  };

  private async assign(id: string, code: string): Promise<void> {
    const all = actionList(await loadManifest());
    const clash = all.find((a) => a.id !== id && keyFor(a) === code);
    if (RESERVED.test(code)) {
      return void this.render(`${code} is reserved by system/movement`, true);
    }
    if (clash) {
      return void this.render(`${code} is already used by ${clash.name}`, true);
    }
    setKey(id, code);
    this.waiting = '';
    this.onChange();
    await this.render(`Bound ${code}`);
  }

  async toggle(open: boolean): Promise<void> {
    this.isOpen = open;
    this.waiting = '';
    this.panel.style.display = open ? 'flex' : 'none';
    if (open) await this.render();
  }

  private async render(note = 'Click a keycap, then press a key. Esc to close.', isWarn = false): Promise<void> {
    const actions = actionList(await loadManifest()).filter((a) => a.id !== 'idle' && a.id !== 'walk');

    const head = document.createElement('div');
    head.className = 'dp-head';
    const title = document.createElement('span');
    title.className = 'dp-title';
    title.textContent = 'Keybindings';
    const sub = document.createElement('span');
    sub.className = 'dp-sub';
    sub.textContent = `${actions.length} actions`;
    head.append(title, sub);

    const banner = document.createElement('div');
    banner.className = `dp-banner${isWarn ? ' is-warn' : ''}`;
    banner.textContent = note;

    const list = document.createElement('div');
    list.className = 'dp-scroll';

    for (const a of actions) {
      const listening = this.waiting === a.id;
      const current = keyFor(a);

      const row = document.createElement('div');
      row.className = `dp-row${listening ? ' is-listening' : ''}`;

      const name = document.createElement('span');
      name.className = 'dp-action-name';
      name.textContent = a.name;

      const cap = document.createElement('button');
      cap.className = `dp-keycap${!current ? ' is-empty' : ''}${listening ? ' is-listening' : ''}`;
      cap.textContent = listening ? 'PRESS KEY…' : (current || 'UNBOUND');
      cap.onclick = () => {
        cap.blur();
        this.waiting = listening ? '' : a.id;
        void this.render(listening ? undefined : `Listening for ${a.name}…`);
      };

      row.append(name, cap);
      list.append(row);
    }

    this.panel.replaceChildren(head, banner, list);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.capture, true);
    this.button.remove();
    this.panel.remove();
  }
}