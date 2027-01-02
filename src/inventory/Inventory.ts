import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { ensurePavilionStyles } from './pavilionTheme';
import { actionList, clipsFor, keyFor, loadManifest, sharedClips, type Manifest, type ModelEntry } from './actions';
type AnimEntry = Manifest['animations'][number];

// Shared palette tokens for Inventory & ControlsPanel
const THEME = {
  surface: 'linear-gradient(180deg,rgba(15,24,29,0.96),rgba(9,15,19,0.98))',
  card: 'rgba(12,21,26,0.78)',
  goldBorder: 'rgba(214,178,110,0.35)',
  jadeBorder: 'rgba(114,230,204,0.65)',
  jadeGlow: 'rgba(72,214,185,0.16)',
  text: '#e9f4ef',
  muted: 'rgba(233,244,239,0.62)',
  gold: '#f1deb0'
};

const BASE = `${import.meta.env.BASE_URL}assets/`;
const key = (name: string) => name.replace(/^mixamorig\d*:?/i, '').toLowerCase();

export function bonesOf(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const map = new Map<string, THREE.Object3D>();
  root.traverse((o) => { if ((o as THREE.Bone).isBone) map.set(key(o.name), o); });
  return map;
}

/** Combined rest rotation of all parents of a node. */
function parentRotation(node: THREE.Object3D): THREE.Quaternion {
  const q = new THREE.Quaternion();
  for (let p = node.parent; p; p = p.parent) q.premultiply(p.quaternion);
  return q;
}

function rotateTrack(track: THREE.KeyframeTrack, rotation: THREE.Quaternion): void {
  const isQuat = track.name.endsWith('.quaternion');
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  for (let i = 0; i < track.values.length; i += isQuat ? 4 : 3) {
    if (isQuat) q.fromArray(track.values, i).premultiply(rotation).toArray(track.values, i);
    else v.fromArray(track.values, i).applyQuaternion(rotation).toArray(track.values, i);
  }
}
/** Renames tracks to the model's bones and reports bones the model lacks. */
export function retarget(clip: THREE.AnimationClip, sourceHips: number, bones: Map<string, THREE.Object3D>, toLocal = true) {
  const tracks: THREE.KeyframeTrack[] = [];
  const missing = new Set<string>();
  for (const source of clip.tracks) {
    const [node, prop] = source.name.split('.');
    const bone = bones.get(key(node));
    if (!bone) {
      if (!/(end|4)$/i.test(node)) missing.add(node);
      continue;
    }
    if (prop !== 'quaternion' && !(prop === 'position' && key(node) === 'hips')) continue;
    const track = source.clone();
    track.name = `${bone.name}.${prop}`;
    if (toLocal && key(node) === 'hips') rotateTrack(track, parentRotation(bone).invert());
    if (prop === 'position' && sourceHips > 0) {
      const ratio = bone.position.length() / sourceHips;
      track.values = track.values.map((v) => v * ratio);
    }
    tracks.push(track);
  }
  return { clip: new THREE.AnimationClip(clip.name, clip.duration, tracks), missing: [...missing] };
}

const mismatchHelp = (missing: string[]) =>
  `Skeleton mismatch. Model is missing: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}

Fix (easiest): upload the model's character to mixamo.com, download the same animation for it
(FBX, Without Skin), then upload that.

Fix (Blender):
1. Import the model GLB and the animation file.
2. Install the free "Rokoko Studio Live" add-on and open its Retargeting panel.
3. Source = animation armature, Target = model armature.
4. Build Bone List, fix empty rows, then Retarget Animation.
5. Delete the source armature and meshes. Export FBX, "Armature" only, Bake Animation on.`;

type StatusTone = 'info' | 'ok' | 'warn' | 'err';

export class Inventory {
  isOpen = false;
  private readonly button = document.createElement('button');
  private readonly backdrop = document.createElement('div');
  private readonly modal = document.createElement('div');
  private readonly view = document.createElement('div');
  private readonly models = document.createElement('select');
  private readonly list = document.createElement('div');
  private readonly status = document.createElement('div');
  private readonly loader = new GLTFLoader();
  private readonly draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  private renderer?: THREE.WebGLRenderer;
  private controls?: OrbitControls;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.01, 5000);
  private readonly clock = new THREE.Clock();
  private mixer?: THREE.AnimationMixer;
  private activeAction?: THREE.AnimationAction;
  private activeClipButton?: HTMLButtonElement;
  private model?: THREE.Object3D;
  private stage?: THREE.Group;
  private qiParticles?: THREE.Points;
  private embedded: THREE.AnimationClip[] = [];
  private entries: ModelEntry[] = [];
  private anims: AnimEntry[] = [];
private clips = sharedClips;
  private manifest?: Manifest;
  private readonly table = document.createElement('div');
  private request = 0;
  private lastW = 0;
  private lastH = 0;
  private paused = false;
  private turntable = true;
  private speed = 1;
  private pauseBtn?: HTMLButtonElement;
  private turnBtn?: HTMLButtonElement;
  private speedBtn?: HTMLButtonElement;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.isOpen) return;
    if (e.key === 'Escape') this.close();
    if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      this.togglePause();
    }
  };

  constructor(private readonly onOpen: () => void, private readonly onChange: () => void) {
    this.loader.setDRACOLoader(this.draco);
    this.scene.fog = new THREE.FogExp2(0x091116, 0.045);
    this.setupLights();
    this.setupQiParticles();

    // Floating Jade Seal trigger
    this.button.textContent = '🎒';
    this.button.title = 'Inventory (I)';
    this.button.style.cssText = [
      'position:fixed;top:20px;right:72px;z-index:10000;width:44px;height:44px;font-size:20px;cursor:pointer',
      'background:linear-gradient(145deg,#122226,#0b1216);color:#e8f5f0',
      'border:1px solid rgba(214,178,110,0.45);border-radius:12px',
      'box-shadow:0 8px 24px rgba(0,0,0,0.45),inset 0 0 12px rgba(72,214,185,0.12)',
      'transition:transform 140ms ease,border-color 140ms ease'
    ].join(';');
    this.button.onclick = () => void this.open();

    // Dimmed Xuan-ink backdrop
    this.backdrop.style.cssText = [
      'position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center',
      'padding:24px;background:rgba(4,8,11,0.74);backdrop-filter:blur(8px)'
    ].join(';');
    this.backdrop.onclick = (e) => { if (e.target === this.backdrop) this.close(); };

    // Main Donghua Pavilion Modal
    this.modal.style.cssText = [
      'width:min(1180px,94vw);height:min(760px,86vh);display:flex;flex-wrap:wrap;gap:16px;padding:16px',
      'background:radial-gradient(circle at 20% 0%,rgba(56,189,165,0.12),transparent 45%),linear-gradient(180deg,#0f181d,#090f13)',
      'border:1px solid rgba(214,178,110,0.35);border-radius:16px;overflow:hidden',
      'box-shadow:0 28px 80px rgba(0,0,0,0.7);color:#e7efe9;font-family:system-ui,-apple-system,Segoe UI,sans-serif'
    ].join(';');

    // 3D Turntable Stage
    this.view.style.cssText = [
      'position:relative;flex:2.2;min-width:280px;height:100%;min-height:260px;overflow:hidden;border-radius:12px',
      'border:1px solid rgba(126,224,202,0.18)',
      'background:radial-gradient(circle at 50% 35%,rgba(74,212,184,0.16),rgba(9,16,21,0.92) 70%)'
    ].join(';');

    const badge = document.createElement('div');
    badge.textContent = '灵境 · MODEL PAVILION';
    badge.style.cssText = [
      'position:absolute;top:12px;left:14px;pointer-events:none;font-size:11px;letter-spacing:0.18em',
      'color:rgba(232,206,146,0.85);text-transform:uppercase'
    ].join(';');

    const transport = document.createElement('div');
    transport.style.cssText = 'position:absolute;bottom:12px;left:12px;display:flex;gap:8px;z-index:2';
    this.pauseBtn = this.makeChip('⏸ Pause', () => this.togglePause());
    this.turnBtn = this.makeChip('⟳ Orbit: On', () => this.toggleTurntable());
    this.speedBtn = this.makeChip('1.0×', () => this.cycleSpeed());
    transport.append(this.pauseBtn, this.turnBtn, this.speedBtn);
    this.view.append(badge, transport);

    // Side Scroll Panel
    const side = document.createElement('div');
    side.style.cssText = 'flex:1;min-width:240px;height:100%;display:flex;flex-direction:column;gap:10px;overflow:hidden';

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
    const title = document.createElement('div');
    title.textContent = 'Martial Wardrobe';
    title.style.cssText = 'font-size:15px;font-weight:600;letter-spacing:0.06em;color:#f1deb0';
    const closeBtn = this.makeButton('✕ Close', () => this.close(), 'compact');
    header.append(title, closeBtn);

    this.models.style.cssText = [
      'padding:10px 12px;border-radius:10px;background:#0d161b;color:#eef6f2',
      'border:1px solid rgba(214,178,110,0.3);outline:none;cursor:pointer;font-size:13px'
    ].join(';');
    this.models.onchange = () => void this.select().catch((e) => this.say(e.message, 'err'));

    const file = document.createElement('input');
    file.type = 'file';
    file.accept = '.fbx,.glb';
    file.hidden = true;
    file.onchange = () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (chosen) void this.upload(chosen).catch((e) => this.say(e.message, 'err'));
    };
    const add = this.makeButton('+ Import Animation (.fbx / .glb)', () => file.click(), 'accent');

    this.list.style.cssText = [
      'flex:1;overflow:auto;display:flex;flex-direction:column;gap:6px;padding-right:4px'
    ].join(';');

    this.status.style.cssText = [
      'white-space:pre-wrap;font-size:12px;line-height:1.45;padding:10px 12px;border-radius:10px',
      'background:rgba(255,210,138,0.08);border:1px solid rgba(255,210,138,0.25);color:#ffd89b;display:none'
    ].join(';');

    this.table.style.cssText = 'max-height:45%;overflow:auto;font-size:12px';
    side.append(header, this.models, add, file, this.list, this.table, this.status);
    this.backdrop.append(this.modal);
    this.modal.append(this.view, side);
    document.body.append(this.button, this.backdrop);
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xd9fff6, 0x1b2630, 1.5);
    const key = new THREE.DirectionalLight(0xffe8c2, 2.4);
    key.position.set(3.5, 6, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;

    const jadeRim = new THREE.DirectionalLight(0x4be3c4, 1.35);
    jadeRim.position.set(-4.5, 3, -3.5);

    const lanternFill = new THREE.PointLight(0xffb86c, 1.4, 14);
    lanternFill.position.set(2.2, 1.8, -2.5);

    this.scene.add(hemi, key, jadeRim, lanternFill);
  }

  private setupQiParticles(): void {
    const count = 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.6 + Math.random() * 2.8;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.random() * 3.4 - 0.4;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x7ef2d8,
      size: 0.035,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.qiParticles = new THREE.Points(geo, mat);
    this.scene.add(this.qiParticles);
  }

  private buildPedestal(radius: number, y: number): THREE.Group {
    const group = new THREE.Group();
    const r = Math.max(0.45, radius * 1.15);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 4, r * 4),
      new THREE.ShadowMaterial({ opacity: 0.35 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = y + 0.002;
    shadowPlane.receiveShadow = true;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.88, r, 64),
      new THREE.MeshBasicMaterial({
        color: 0xd9b872,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y + 0.005;

    const innerQi = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.32, r * 0.36, 48),
      new THREE.MeshBasicMaterial({
        color: 0x5be5c8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.32
      })
    );
    innerQi.rotation.x = -Math.PI / 2;
    innerQi.position.y = y + 0.006;

    group.add(shadowPlane, ring, innerQi);
    return group;
  }

  private makeChip(text: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = [
      'padding:6px 10px;cursor:pointer;border-radius:8px;font-size:12px;color:#e6f4ee',
      'background:rgba(10,18,23,0.78);border:1px solid rgba(214,178,110,0.3);backdrop-filter:blur(4px)'
    ].join(';');
    b.onclick = onClick;
    return b;
  }

  private makeButton(text: string, onClick: () => void, variant: 'clip' | 'compact' | 'accent' = 'clip'): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text;
    const base = 'cursor:pointer;text-align:left;border-radius:10px;transition:all 130ms ease;color:#e9f4ef';
    const styles = {
      clip: `${base};padding:9px 12px;font-size:13px;background:rgba(18,30,36,0.75);border:1px solid rgba(255,255,255,0.09)`,
      compact: `${base};padding:6px 10px;font-size:12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12)`,
      accent: `${base};padding:10px 12px;font-size:13px;font-weight:500;background:linear-gradient(135deg,rgba(48,158,138,0.28),rgba(214,178,110,0.18));border:1px solid rgba(114,230,204,0.4)`
    };
    b.style.cssText = styles[variant];
    b.onclick = onClick;
    return b;
  }

  private styleClipButton(btn: HTMLButtonElement, active: boolean): void {
    btn.style.background = active
      ? 'linear-gradient(90deg,rgba(72,214,185,0.24),rgba(214,178,110,0.14))'
      : 'rgba(18,30,36,0.75)';
    btn.style.borderColor = active ? 'rgba(114,230,204,0.75)' : 'rgba(255,255,255,0.09)';
    btn.style.color = active ? '#ffffff' : '#e9f4ef';
  }

  private say(text: string, tone: StatusTone = 'warn'): void {
    this.status.textContent = text;
    this.status.style.display = text ? '' : 'none';
    const palette: Record<StatusTone, [string, string, string]> = {
      info: ['rgba(91,229,200,0.08)', 'rgba(91,229,200,0.32)', '#a8f3e3'],
      ok: ['rgba(104,224,155,0.1)', 'rgba(104,224,155,0.35)', '#b9f5d0'],
      warn: ['rgba(255,210,138,0.09)', 'rgba(255,210,138,0.28)', '#ffd89b'],
      err: ['rgba(255,112,112,0.12)', 'rgba(255,112,112,0.4)', '#ffb3b3']
    };
    const [bg, border, fg] = palette[tone];
    this.status.style.background = bg;
    this.status.style.borderColor = border;
    this.status.style.color = fg;
  }

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.mixer) this.mixer.timeScale = this.paused ? 0 : this.speed;
    if (this.pauseBtn) this.pauseBtn.textContent = this.paused ? '▶ Resume' : '⏸ Pause';
  }

  private toggleTurntable(): void {
    this.turntable = !this.turntable;
    if (this.turnBtn) this.turnBtn.textContent = this.turntable ? '⟳ Orbit: On' : '⟳ Orbit: Off';
  }

  private cycleSpeed(): void {
    const speeds = [0.5, 1, 1.5];
    this.speed = speeds[(speeds.indexOf(this.speed) + 1) % speeds.length];
    if (this.mixer && !this.paused) this.mixer.timeScale = this.speed;
    if (this.speedBtn) this.speedBtn.textContent = `${this.speed.toFixed(1)}×`;
  }

  setVisible(visible: boolean): void {
    this.button.style.display = visible ? '' : 'none';
    if (!visible) this.close();
  }

  async open(): Promise<void> {
    if (this.isOpen) return;
    this.isOpen = true;
    this.onOpen();
    this.backdrop.style.display = 'flex';
    window.addEventListener('keydown', this.onKeyDown);

    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.view.append(this.renderer.domElement);
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
    }

    this.clock.getDelta();
    this.renderer.setAnimationLoop(() => {
      const { clientWidth: w, clientHeight: h } = this.view;
      if (w > 0 && h > 0 && (w !== this.lastW || h !== this.lastH)) {
        this.lastW = w;
        this.lastH = h;
        this.renderer!.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      }
      const dt = this.clock.getDelta();
      this.mixer?.update(dt);
      if (this.turntable && this.model && !this.paused) this.model.rotation.y += dt * 0.25;
      if (this.qiParticles) this.qiParticles.rotation.y += dt * 0.06;
      this.controls!.update();
      this.renderer!.render(this.scene, this.camera);
    });

    if (this.entries.length) return;
    try {
    const data = await loadManifest();
      this.manifest = data;
      this.entries = data.models;
      this.anims = data.animations;
      this.models.replaceChildren(...this.entries.map((m) => new Option(`${m.name} · ${m.category}`, m.id)));
      await this.select();
    } catch {
      this.say('Could not load the inventory.', 'err');
    }
  }

  close(): void {
    this.isOpen = false;
    this.backdrop.style.display = 'none';
    window.removeEventListener('keydown', this.onKeyDown);
    this.renderer?.setAnimationLoop(null);
  }

  private async select(): Promise<void> {
    const entry = this.entries.find((m) => m.id === this.models.value);
    if (!entry) return;
    const request = ++this.request;
    this.say('Summoning model…', 'info');
    this.list.replaceChildren();
    const gltf = await this.loader.loadAsync(BASE + entry.file);
    if (request !== this.request) return;

    this.clear();
    this.model = gltf.scene;
    this.model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    this.embedded = gltf.animations;
    this.scene.add(this.model);

    const box = new THREE.Box3().setFromObject(this.model);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.stage = this.buildPedestal(sphere.radius, box.min.y);
    this.scene.add(this.stage);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.mixer.timeScale = this.paused ? 0 : this.speed;

    const halfFov = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const dist = (sphere.radius / Math.sin(halfFov)) * 1.25;
    this.controls!.target.copy(sphere.center);
    this.camera.position.set(sphere.center.x, sphere.center.y + sphere.radius * 0.12, sphere.center.z + dist);
    this.controls!.update();

    this.say('', 'info');
    await this.refresh(request);
  }

  private async refresh(request = this.request): Promise<void> {
    const bones = bonesOf(this.model!);
    const clips = [...this.embedded];
    for (const anim of this.anims) {
      let clip = this.clips.get(anim.id);
      if (!clip) {
        const gltf = await this.loader.loadAsync(BASE + anim.file).catch(() => undefined);
        clip = gltf?.animations[0];
        if (!clip) continue;
        this.clips.set(anim.id, clip);
      }
      const result = retarget(clip, anim.hips, bones);
      result.clip.name = `${anim.id} (shared)`;
      if (!result.missing.length && result.clip.tracks.length) clips.push(result.clip);
    }
    if (request !== this.request) return;
    this.renderActions(clips.map((c) => c.name.replace(' (shared)', '')));
    this.activeClipButton = undefined;
    this.list.replaceChildren(...clips.map((c) => {
      const btn = this.makeButton(`▶ ${c.name}`, () => this.play(c, btn), 'clip');
      return btn;
    }));
    if (clips[0] && this.list.firstElementChild instanceof HTMLButtonElement) {
      this.play(clips[0], this.list.firstElementChild);
    }
  }

  private renderActions(names: string[]): void {
  ensurePavilionStyles();
  const data = this.manifest!;
  const model = this.entries.find((m) => m.id === this.models.value)!;
  const map = clipsFor(model);
  const available = new Set(names);
  const allActions = actionList(data);
  const mappedCount = allActions.filter((a) => Boolean(map[a.id])).length;

  const card = document.createElement('div');
  card.className = 'dp-assign-card';

  const head = document.createElement('div');
  head.className = 'dp-head';
  const title = document.createElement('span');
  title.className = 'dp-title';
  title.textContent = 'Action Bindings';
  const count = document.createElement('span');
  count.className = 'dp-sub';
  count.textContent = `${mappedCount}/${allActions.length} mapped`;
  head.append(title, count);

  const rowsWrap = document.createElement('div');
  rowsWrap.className = 'dp-scroll';
  rowsWrap.style.maxHeight = '210px';

  for (const a of allActions) {
    const assigned = map[a.id] ?? '';
    const missing = Boolean(assigned) && !available.has(assigned);

    const row = document.createElement('div');
    row.className = `dp-assign-row${missing ? ' is-missing' : ''}`;

    const label = document.createElement('span');
    label.className = 'dp-action-name';
    label.textContent = a.name;
    label.title = missing ? `Clip "${assigned}" not found on this model` : a.name;

    const badge = document.createElement('span');
    badge.className = 'dp-pill-badge';
    badge.textContent = keyFor(a) || '—';

    const select = document.createElement('select');
    select.className = 'dp-select';
    select.append(new Option('— none —', ''), ...names.map((n) => new Option(n)));
    if (missing) select.append(new Option(`${assigned} (missing)`, assigned));
    select.value = assigned;
    select.onchange = () => {
      for (const id in map) if (map[id] === select.value) delete map[id];
      if (select.value) map[a.id] = select.value;
      else delete map[a.id];
      model.actions = map;
      this.onChange();
      this.renderActions(names);
    };

    row.append(label, badge, select);
    rowsWrap.append(row);
  }

  const used = new Set(Object.values(map));
  const free = names.filter((n) => !used.has(n)).join(', ') || 'none';
  const caption = document.createElement('div');
  caption.className = 'dp-sub';
  caption.textContent = `Unassigned clips: ${free}`;

  const footer = document.createElement('div');
  footer.className = 'dp-footer';

  const add = document.createElement('button');
  add.className = 'dp-btn';
  add.textContent = '+ Action';
  add.onclick = () => {
    const name = prompt('Action name')?.trim();
    const id = name?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!name || !id || actionList(data).some((a) => a.id === id)) return;
    (data.actions ??= []).push({ id, name, key: '' });
    this.onChange();
    this.renderActions(names);
  };

  const save = document.createElement('button');
  save.className = 'dp-btn is-primary';
  save.textContent = 'Save assignments';
  save.onclick = () => void this.save();

  footer.append(add, save);
  card.append(head, rowsWrap, caption, footer);
  this.table.replaceChildren(card);
}

  private async save(): Promise<void> {
    const password = prompt('Upload password');
    if (!password) return;
    const data = this.manifest!;
    const assignments = Object.fromEntries(data.models.filter((m) => m.actions).map((m) => [m.id, m.actions]));
    const r = await fetch('/api/save-actions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, actions: data.actions ?? [], assignments })
    });
    this.say(r.ok ? 'Saved.' : (await r.json()).error, r.ok ? 'ok' : 'err');
  }

  private play(clip: THREE.AnimationClip, btn?: HTMLButtonElement): void {
    this.mixer?.stopAllAction();
    this.activeAction = this.mixer?.clipAction(clip).reset() ?? undefined;
    if (this.activeAction) {
      this.activeAction.timeScale = this.paused ? 0 : this.speed;
      this.activeAction.play();
    }
    if (this.activeClipButton) this.styleClipButton(this.activeClipButton, false);
    if (btn) {
      this.activeClipButton = btn;
      this.styleClipButton(btn, true);
    }
  }

  private async upload(file: File): Promise<void> {
    if (!this.model) return;
    this.say('Reading…', 'info');
    const buffer = await file.arrayBuffer();
    let root: THREE.Object3D;
    let found: THREE.AnimationClip[];
    if (file.name.toLowerCase().endsWith('.fbx')) {
      root = new FBXLoader().parse(buffer, '');
      found = root.animations;
    } else {
      const gltf = await this.loader.parseAsync(buffer, '');
      root = gltf.scene;
      found = gltf.animations;
    }
    const source = [...found].sort((a, b) => b.tracks.length - a.tracks.length)[0];
    if (!source) return this.say('No animation found in this file.', 'warn');

    let hips = 0;
    root.traverse((o) => { if (key(o.name) === 'hips') hips = o.position.length(); });

    const bones = bonesOf(this.model);
    const result = retarget(source, hips, bones);
    if (result.missing.length) return this.say(mismatchHelp(result.missing), 'warn');
    if (!result.clip.tracks.length) return this.say('No matching bone tracks.', 'warn');

    const id = prompt('Animation name', file.name.replace(/\.\w+$/, ''))
      ?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    const password = id && prompt('Upload password');
    if (!id || !password) return this.say('', 'info');

        const upright = source.clone();
    root.traverse((o) => {
      if (key(o.name) !== 'hips') return;
      for (const track of upright.tracks) {
        if (key(track.name.split('.')[0]) === 'hips' && !track.name.endsWith('.scale'))
          rotateTrack(track, parentRotation(o));
      }
    });
    const clip = retarget(upright, 0, bones, false).clip;
    clip.name = id;
    clip.optimize();
    const skeleton = new THREE.Group();
    for (const name of new Set(clip.tracks.map((t) => t.name.split('.')[0]))) {
      const node = new THREE.Object3D();
      node.name = name;
      skeleton.add(node);
    }
    const glb = (await new GLTFExporter().parseAsync(skeleton, { binary: true, animations: [clip] })) as ArrayBuffer;
    const data = btoa(Array.from(new Uint8Array(glb), (b) => String.fromCharCode(b)).join(''));

    this.say('Uploading…', 'info');
    const response = await fetch('/api/upload-animation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, password, data, hips })
    });
    const body = await response.json();
    if (!response.ok) return this.say(body.error, 'err');

    this.anims.push(body);
    this.clips.set(id, clip);
    this.onChange();
    await this.refresh();
    this.say('Saved. Live for everyone after Vercel redeploys.\nIf it looks twisted, re-download it from Mixamo using this model.', 'ok');
  }

  private clear(): void {
    this.mixer?.stopAllAction();
    if (this.stage) {
      this.scene.remove(this.stage);
      this.stage.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          [mesh.material].flat().forEach((m) => m.dispose());
        }
      });
      this.stage = undefined;
    }
    if (!this.model) return;
    this.scene.remove(this.model);
    this.model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const m of [mesh.material].flat()) {
        Object.values(m).forEach((v) => v instanceof THREE.Texture && v.dispose());
        m.dispose();
      }
    });
    this.model = undefined;
  }

  dispose(): void {
    this.close();
    this.clear();
    if (this.qiParticles) {
      this.scene.remove(this.qiParticles);
      this.qiParticles.geometry.dispose();
      (this.qiParticles.material as THREE.Material).dispose();
    }
    this.controls?.dispose();
    this.renderer?.dispose();
    this.draco.dispose();
    this.button.remove();
    this.backdrop.remove();
  }
}