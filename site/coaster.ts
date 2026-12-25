import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  Object3D,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The waitlist's roller coaster. Loaded only on that page, and never when
 * someone prefers less motion. The train always runs; `ride` puts the camera in
 * the front seat for one trip and then hands back the wide view.
 */
export type Coaster = {
  ride: () => Promise<void>;
  skip: () => void;
  celebrate: () => void;
  /** Sets off one firework at a point on the canvas, from 0 to 1 across and down. */
  firework: (across: number, down: number) => void;
  setNight: (night: boolean) => void;
  dispose: () => void;
};

type Knot = [Vector3, Vector3];
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Leans the track into a turn. `inward` points at the middle of the turn. */
const bank = (inward: Vector3, amount = 1) =>
  v(0, 1, 0).addScaledVector(inward, amount).normalize();

function layout() {
  const flat = v(0, 1, 0);
  const knots: Knot[] = [
    [v(0, 8, 44), flat],
    [v(0, 8, 24), flat],
    [v(0, 8, 4), flat],
    [v(0, 16, -18), flat],
    [v(0, 38, -52), flat],
    [v(0, 58, -84), flat],
    [v(0, 64, -100), flat],
    [v(0, 58, -114), flat],
    [v(0, 34, -132), flat],
    [v(0, 13, -152), flat],
    [v(0, 7, -176), flat],
  ];
  // A full loop that drifts sideways, so the way out clears the way in.
  for (let i = 0; i <= 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    knots.push([
      v((i / 10) * 9, 26 - Math.cos(angle) * 19, -206 - Math.sin(angle) * 19),
      v(0, Math.cos(angle), Math.sin(angle)),
    ]);
  }
  knots.push(
    [v(11, 10, -240), flat],
    [v(20, 24, -272), bank(v(1, 0, 0.2), 0.6)],
    [v(46, 36, -296), bank(v(0.4, 0, 1), 1.1)],
    [v(76, 34, -290), bank(v(-0.5, 0, 1), 1.1)],
    [v(92, 20, -262), bank(v(-1, 0, 0), 0.5)],
    [v(94, 9, -232), flat],
    [v(93, 24, -200), flat],
    [v(92, 32, -182), flat],
    [v(92, 22, -162), flat],
    [v(92, 9, -136), flat],
    [v(92, 22, -108), flat],
    [v(92, 25, -96), flat],
    [v(92, 17, -78), flat],
  );
  // A roll through every side of the sky.
  for (let i = 0; i <= 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    knots.push([
      v(92 - Math.sin(angle) * 3, 15 + (1 - Math.cos(angle)) * 3, -58 + i * 8),
      v(-Math.sin(angle), Math.cos(angle), 0),
    ]);
  }
  knots.push(
    [v(92, 15, 34), bank(v(-1, 0, 0), 0.4)],
    [v(82, 17, 70), bank(v(-1, 0, -0.5), 1.1)],
    [v(47, 17, 92), bank(v(0, 0, -1), 1.2)],
    [v(12, 13, 78), bank(v(1, 0, -0.5), 0.9)],
    [v(1, 9, 60), bank(v(1, 0, 0), 0.2)],
  );
  return knots;
}

const samples = 1800;
/** Position and orientation at even steps along the whole circuit. */
function survey() {
  const knots = layout();
  const curve = new CatmullRomCurve3(
    knots.map(([point]) => point),
    true,
    'centripetal',
  );
  curve.arcLengthDivisions = 3000;
  const points: Vector3[] = [];
  const ups: Vector3[] = [];
  const rights: Vector3[] = [];
  const forwards: Vector3[] = [];
  for (let i = 0; i < samples; i++) {
    const t = curve.getUtoTmapping(i / samples, 0);
    const at = t * knots.length;
    const index = Math.floor(at) % knots.length;
    const forward = curve.getTangent(t).normalize();
    const lean = knots[index][1]
      .clone()
      .lerp(knots[(index + 1) % knots.length][1], MathUtils.smoothstep(at % 1, 0, 1));
    const right = forward.clone().cross(lean).normalize();
    points.push(curve.getPoint(t));
    forwards.push(forward);
    rights.push(right);
    ups.push(right.clone().cross(forward).normalize());
  }
  return { points, ups, rights, forwards, length: curve.getLength() };
}
type Track = ReturnType<typeof survey>;

/** A round pipe that follows the track at a fixed offset. */
function pipe(track: Track, side: number, lift: number, radius: number, edges: number) {
  const positions = new Float32Array(samples * edges * 3);
  const normals = new Float32Array(samples * edges * 3);
  const along = new Float32Array(samples * edges);
  const faces: number[] = [];
  const normal = new Vector3();
  const center = new Vector3();
  for (let i = 0; i < samples; i++) {
    center
      .copy(track.points[i])
      .addScaledVector(track.rights[i], side)
      .addScaledVector(track.ups[i], lift);
    for (let j = 0; j < edges; j++) {
      const angle = (j / edges) * Math.PI * 2;
      normal
        .copy(track.rights[i])
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(track.ups[i], Math.sin(angle));
      const k = (i * edges + j) * 3;
      normal.toArray(normals, k);
      along[i * edges + j] = i / samples;
      positions[k] = center.x + normal.x * radius;
      positions[k + 1] = center.y + normal.y * radius;
      positions[k + 2] = center.z + normal.z * radius;
      const next = ((i + 1) % samples) * edges;
      const beside = (j + 1) % edges;
      faces.push(i * edges + j, i * edges + beside, next + j);
      faces.push(next + j, i * edges + beside, next + beside);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('along', new BufferAttribute(along, 1));
  geometry.setIndex(faces);
  return geometry;
}

const looks = {
  day: {
    top: '#2f80e2',
    middle: '#8fc1f4',
    low: '#cfe7fc',
    fog: '#b9dbfa',
    rail: '#ffffff',
    spine: '#1467c4',
    cloud: '#ffffff',
    streak: '#ffffff',
    sun: 2.6,
    fill: 2.2,
  },
  night: {
    top: '#050a1f',
    middle: '#15275c',
    low: '#3c4e94',
    fog: '#23326d',
    rail: '#dfe9ff',
    spine: '#2f7be0',
    cloud: '#7084c2',
    streak: '#a9d2ff',
    sun: 1.1,
    fill: 1.1,
  },
};
const sparks = ['#3f9eff', '#ff9b4f', '#c3a0ff', '#ffffff', '#30d158'];

/** The cloud pictures run off their sides, so those ends fade out. */
function cloudTexture(source: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0, 1024, 512);
    const ends = pen.createLinearGradient(0, 0, 1024, 0);
    ends.addColorStop(0, '#0000');
    ends.addColorStop(0.17, '#000');
    ends.addColorStop(0.83, '#000');
    ends.addColorStop(1, '#0000');
    pen.globalCompositeOperation = 'destination-in';
    pen.fillStyle = ends;
    pen.fillRect(0, 0, 1024, 512);
    texture.needsUpdate = true;
  };
  image.src = source;
  return texture;
}

/** An app icon as a floating tile, drawn the same way the site draws it. */
function tile(source: string, from: string, to: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    const pen = canvas.getContext('2d')!;
    const paint = pen.createLinearGradient(0, 0, 256, 256);
    paint.addColorStop(0, from);
    paint.addColorStop(1, to);
    pen.fillStyle = paint;
    pen.beginPath();
    pen.roundRect(4, 4, 248, 248, 58);
    pen.fill();
    pen.drawImage(image, 58, 58, 140, 140);
    texture.needsUpdate = true;
  };
  image.src = source;
  return texture;
}

type Options = {
  night: boolean;
  /** How much cloud covers the view, from 0 to 1. It hides every cut between cameras. */
  onVeil: (amount: number) => void;
};
export function createCoaster(canvas: HTMLCanvasElement, { night, onVeil }: Options): Coaster {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  let ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio);
  const scene = new Scene();
  const fog = new Fog('#fff', 60, 420);
  scene.fog = fog;
  const camera = new PerspectiveCamera(50, 1, 0.1, 1200);
  let aspect = 1;
  const track = survey();
  const step = track.length / samples;
  const random = (() => {
    let seed = 7;
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  })();
  const nearest = (z: number, side: number) =>
    track.points.reduce(
      (best, point, i) => {
        const gap = Math.hypot(point.z - z, point.x - side);
        return gap < best.gap ? { gap, i } : best;
      },
      { gap: Infinity, i: 0 },
    ).i * step;
  const station = nearest(24, 0);
  const summit = nearest(-88, 0);

  // Sky
  const sky = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color() },
      low: { value: new Color() },
      middle: { value: new Color() },
    },
    vertexShader:
      'varying vec3 at; void main(){ at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 middle; uniform vec3 low;
      varying vec3 at;
      void main() {
        float height = normalize(at).y;
        vec3 color = mix(low, middle, smoothstep(-0.12, 0.26, height));
        color = mix(color, top, smoothstep(0.16, 0.8, height));
        // A little grain keeps the dark part from showing bands.
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(color + (grain - 0.5) / 180.0, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new Mesh(new SphereGeometry(900, 32, 16), sky);
  scene.add(dome);
  // Small stars everywhere, with a denser river of them across the sky.
  const skyStars = new Group();
  const river = v(0.55, 0.62, 0.56).normalize();
  const starPaint = [1.1, 1.7, 2.6].map((size, tier) => {
    const count = [900, 260, 46][tier];
    const at = new Float32Array(count * 3);
    for (let i = 0; i < count;) {
      const star = v(random() * 2 - 1, random() * 1.02, random() * 2 - 1);
      if (star.lengthSq() > 1 || star.lengthSq() < 0.01) continue;
      star.normalize();
      const off = Math.abs(star.dot(river));
      if (tier < 2 && random() > 0.22 + Math.exp(-off * off * 26)) continue;
      star.multiplyScalar(800).toArray(at, i++ * 3);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(at, 3));
    const paint = new PointsMaterial({
      color: ['#c9d6ff', '#ffffff', '#fff3dc'][tier],
      size,
      sizeAttenuation: false,
      fog: false,
      transparent: true,
      depthWrite: false,
    });
    skyStars.add(new Points(shape, paint));
    return paint;
  });
  // Now and then one falls.
  const fallShape = new BufferGeometry();
  fallShape.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
  fallShape.setAttribute(
    'color',
    new BufferAttribute(new Float32Array([1, 1, 1, 0.05, 0.08, 0.2]), 3),
  );
  const fallPaint = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const fallingStar = new LineSegments(fallShape, fallPaint);
  fallingStar.frustumCulled = false;
  skyStars.add(fallingStar);
  dome.add(skyStars);

  const sun = new DirectionalLight('#fff', 2);
  sun.position.set(-60, 120, 70);
  const fill = new HemisphereLight('#e6f3ff', '#7ba6d6', 2);
  scene.add(sun, fill);

  // Track
  const rail = new MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 });
  const spine = new MeshStandardMaterial({ roughness: 0.5 });
  scene.add(
    new Mesh(pipe(track, -0.95, 0, 0.17, 8), rail),
    new Mesh(pipe(track, 0.95, 0, 0.17, 8), rail),
    new Mesh(pipe(track, 0, -1.25, 0.48, 10), spine),
  );
  const pose = new Object3D();
  const basis = new Matrix4();
  function place(distance: number, target: Object3D, lift = 0) {
    const at = (((distance / step) % samples) + samples) % samples;
    const i = Math.floor(at);
    const j = (i + 1) % samples;
    const mix = at - i;
    const right = track.rights[i].clone().lerp(track.rights[j], mix).normalize();
    const forward = track.forwards[i].clone().lerp(track.forwards[j], mix).normalize();
    const up = right.clone().cross(forward).normalize();
    target.position.copy(track.points[i]).lerp(track.points[j], mix).addScaledVector(up, lift);
    target.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, forward.negate()));
    return up;
  }
  const tieCount = Math.floor(track.length / 2.4);
  const ties = new InstancedMesh(new BoxGeometry(2.1, 0.14, 0.34), rail, tieCount);
  const struts = new InstancedMesh(new BoxGeometry(0.3, 1.1, 0.3), spine, tieCount);
  for (let i = 0; i < tieCount; i++) {
    place((i / tieCount) * track.length, pose, -0.12);
    pose.updateMatrix();
    ties.setMatrixAt(i, pose.matrix);
    pose.translateY(-0.56);
    pose.updateMatrix();
    struts.setMatrixAt(i, pose.matrix);
  }
  scene.add(ties, struts);
  // Legs reach down into the clouds wherever the track is the right way up.
  const legs: Matrix4[] = [];
  for (let distance = 0; distance < track.length; distance += 15) {
    const up = place(distance, pose, -1.5);
    if (up.y < 0.72) continue;
    const { x, y, z } = pose.position;
    const height = y + 40;
    legs.push(new Matrix4().compose(v(x, y - height / 2, z), new Quaternion(), v(1, height, 1)));
  }
  const supports = new InstancedMesh(new CylinderGeometry(0.34, 0.5, 1, 10), rail, legs.length);
  legs.forEach((matrix, i) => supports.setMatrixAt(i, matrix));
  scene.add(supports);

  // Light runs along both rails, brightest right behind the train.
  const glow = {
    train: { value: 0 },
    time: { value: 0 },
    power: { value: 1 },
    day: { value: 0 },
  };
  const strip = (radius: number, strength: number) => {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...glow, strength: { value: strength } },
      vertexShader:
        'attribute float along; varying float at; varying float far; void main(){ at = along; vec4 seen = modelViewMatrix * vec4(position, 1.0); far = -seen.z; gl_Position = projectionMatrix * seen; }',
      fragmentShader: `
        uniform float train; uniform float time; uniform float power; uniform float strength; uniform float day;
        varying float at; varying float far;
        void main() {
          float behind = fract(train - at);
          float tail = exp(-behind * 26.0);
          float pulse = pow(0.5 + 0.5 * sin((at * 60.0 - time * 0.55) * 6.28318), 10.0);
          vec3 color = mix(vec3(0.1, 0.45, 1.0), vec3(0.55, 0.3, 1.0), 0.5 + 0.5 * sin(at * 12.6));
          color = mix(color, vec3(1.0, 0.5, 0.16), tail);
          float light = (0.22 + pulse * 0.9 + tail * 2.2) * power * strength;
light *= exp(-far * 0.0022);
          // Light adds up at night. By day it has to cover, or the sky washes it out.
          gl_FragColor = vec4(color * mix(light, 1.0, day), mix(1.0, min(light, 1.0), day));
          #include <colorspace_fragment>
        }`,
    });
    for (const side of [-1.2, 1.2]) scene.add(new Mesh(pipe(track, side, 0, radius, 6), material));
    return material;
  };
  const strips = [strip(0.09, 1.5), strip(0.42, 0.24)];

  // Hoops of light. The hills run through a whole tunnel of them.
  const hoop = new TorusGeometry(5.4, 0.16, 10, 72);
  const halo = new TorusGeometry(5.4, 0.62, 10, 72);
  const hoopAt = [-138, -152, -168].map((z) => nearest(z, 0));
  const tunnel = [nearest(-222, 93), nearest(-84, 92)];
  for (let i = 0; i <= 20; i++) hoopAt.push(MathUtils.lerp(tunnel[0], tunnel[1], i / 20));
  const hoops = hoopAt.map((distance, i) => {
    const mix = i < 3 ? 0 : (i - 3) / 20;
    const color = new Color('#1f8fff').lerp(new Color('#a24dff'), Math.min(1, mix * 2));
    if (mix > 0.5) color.lerp(new Color('#ff7a2f'), mix * 2 - 1);
    const bright = new MeshBasicMaterial({ color });
    const soft = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const group = new Group();
    group.add(new Mesh(hoop, bright), new Mesh(halo, soft));
    place(distance, group, 1.6);
    scene.add(group);
    return { group, bright, soft, color, distance };
  });

  // Orbs over the track, in the colors of the credit jar. The train bursts through them.
  const orbShape = new SphereGeometry(0.42, 18, 12);
  const orbs = [
    ...Array.from({ length: 9 }, (_, i) => nearest(-14 - i * 7, 0)),
    ...Array.from({ length: 10 }, (_, i) => nearest(-262, 92) + 6 + i * 5),
    ...Array.from({ length: 12 }, (_, i) => nearest(26, 92) + i * 6),
  ].map((distance, i) => {
    const paint = ['#0a84ff', '#8e5cf0', '#ff8a3d'][i % 3];
    const orb = new Mesh(
      orbShape,
      new MeshStandardMaterial({ color: paint, emissive: paint, emissiveIntensity: 0.55 }),
    );
    place(distance, orb, 3.1);
    scene.add(orb);
    return { orb, distance, size: 1 };
  });

  // Clouds, and the three apps among them
  const cloudPaint = [0, 1, 2].map((i) => {
    const map = cloudTexture(`/landing/cumulus-${i}.webp`);
    return new SpriteMaterial({ map, depthWrite: false, transparent: true });
  });
  const clear = (point: Vector3, room: number) =>
    track.points.every((other, i) => i % 9 !== 0 || other.distanceToSquared(point) > room * room);
  const clouds: Sprite[] = [];
  const cloudAt: number[] = [];
  for (let i = 0; i < 300 && clouds.length < 104; i++) {
    const floor = clouds.length < 60;
    const size = floor ? 70 + random() * 60 : 26 + random() * 42;
    const point = v(
      -170 + random() * 440,
      floor ? -26 + random() * 14 : 14 + random() * 62,
      -410 + random() * 590,
    );
    // Nothing hangs between the wide view and the track.
    if (!floor && point.x < 20 && point.z < -30) continue;
    if (!clear(point, floor ? 32 : size * 0.52 + 9)) continue;
    const cloud = new Sprite(cloudPaint[i % 3]);
    cloud.position.copy(point);
    cloud.scale.set(size, size / 2, 1);
    clouds.push(cloud);
    cloudAt.push(point.x);
    scene.add(cloud);
  }
  const apps = (
    [
      ['runtime', '#54b4f4', '#225db0', v(110, 34, -176)],
      ['afterburn', '#ff9b4f', '#b43812', v(74, 27, -106)],
      ['prism', '#c3a0ff', '#6843be', v(112, 28, -44)],
    ] as const
  ).map(([name, from, to, at]) => {
    const app = new Sprite(
      new SpriteMaterial({ map: tile(`/studios/${name}.svg`, from, to), transparent: true }),
    );
    app.position.copy(at);
    app.scale.setScalar(12);
    scene.add(app);
    return app;
  });

  // Train
  const body = new MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.32, metalness: 0.2 });
  const trim = new MeshStandardMaterial({ color: '#f5f5f7', roughness: 0.6 });
  const seat = new MeshStandardMaterial({ color: '#2b2b30', roughness: 0.9 });
  const hull = new RoundedBoxGeometry(2, 0.62, 3, 5, 0.26);
  const front = new RoundedBoxGeometry(1.9, 0.6, 0.62, 5, 0.26);
  const back = new RoundedBoxGeometry(0.8, 1.35, 0.3, 4, 0.14);
  const bar = new CylinderGeometry(0.06, 0.06, 1.6, 10);
  bar.rotateZ(Math.PI / 2);
  const stripe = new BoxGeometry(2.03, 0.1, 2.3);
  const cars = Array.from({ length: 5 }, () => {
    const car = new Group();
    const add = (
      shape: BufferGeometry,
      paint: MeshStandardMaterial,
      x: number,
      y: number,
      z: number,
    ) => {
      const part = new Mesh(shape, paint);
      part.position.set(x, y, z);
      car.add(part);
    };
    add(hull, body, 0, 0.62, 0);
    add(stripe, trim, 0, 0.55, 0);
    add(front, body, 0, 1.02, -1.15);
    add(bar, trim, 0, 1.45, -0.72);
    add(back, seat, -0.46, 1.5, 0.95);
    add(back, seat, 0.46, 1.5, 0.95);
    scene.add(car);
    return car;
  });

  // Wind, drawn as streaks that slip past the seat
  const streakCount = 130;
  const streakAt = new Float32Array(streakCount * 6);
  const streakShape = new BufferGeometry();
  streakShape.setAttribute('position', new BufferAttribute(streakAt, 3));
  const streakPaint = new LineBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const streaks = new LineSegments(streakShape, streakPaint);
  streaks.frustumCulled = false;
  camera.add(streaks);
  scene.add(camera);
  const wind = Array.from({ length: streakCount }, () => {
    const angle = random() * Math.PI * 2;
    const reach = 3.4 + random() * 9;
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, z: -random() * 90 };
  });

  // Fireworks
  const sparkCount = 2640;
  const sparkAt = new Float32Array(sparkCount * 3).fill(-9999);
  const sparkColor = new Float32Array(sparkCount * 3);
  const sparkShape = new BufferGeometry();
  sparkShape.setAttribute('position', new BufferAttribute(sparkAt, 3));
  sparkShape.setAttribute('color', new BufferAttribute(sparkColor, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const ink = dot.getContext('2d')!;
  const soft = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, '#fff');
  soft.addColorStop(0.45, '#fff');
  soft.addColorStop(1, '#fff0');
  ink.fillStyle = soft;
  ink.fillRect(0, 0, 64, 64);
  const sparkPaint = new PointsMaterial({
    map: new CanvasTexture(dot),
    size: 1.9,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const fireworks = new Points(sparkShape, sparkPaint);
  fireworks.frustumCulled = false;
  scene.add(fireworks);
  type Spark = { velocity: Vector3; life: number };
  const flying: Array<Spark | null> = Array.from({ length: sparkCount }, () => null);
  let nextSpark = 0;
  let bursts: number[] = [];
  /** Moves every spark that is still alive. Says whether there are any. */
  function fly(all: Array<Spark | null>, at: Float32Array, delta: number) {
    let any = false;
    all.forEach((spark, k) => {
      if (!spark) return;
      any = true;
      spark.life -= delta;
      if (spark.life <= 0) {
        all[k] = null;
        at.fill(-9999, k * 3, k * 3 + 3);
        return;
      }
      spark.velocity.multiplyScalar(1 - delta * 1.1);
      spark.velocity.y -= delta * 7;
      at[k * 3] += spark.velocity.x * delta;
      at[k * 3 + 1] += spark.velocity.y * delta;
      at[k * 3 + 2] += spark.velocity.z * delta;
    });
    return any;
  }
  function burst(where?: Vector3) {
    const ahead =
      where ??
      camera.localToWorld(v((random() - 0.5) * 70, 6 + random() * 26, -85 - random() * 40));
    const color = new Color(sparks[Math.floor(random() * sparks.length)]);
    const force = 15 + random() * 13;
    for (let i = 0; i < 110; i++) {
      const k = nextSpark++ % sparkCount;
      const y = 1 - (2 * (i + 0.5)) / 110;
      const flat = Math.sqrt(1 - y * y);
      flying[k] = {
        velocity: v(Math.cos(i * 2.4) * flat, y, Math.sin(i * 2.4) * flat).multiplyScalar(
          force * (0.75 + random() * 0.4),
        ),
        life: 1.7 + random() * 0.7,
      };
      ahead.toArray(sparkAt, k * 3);
      color.toArray(sparkColor, k * 3);
    }
    sparkShape.attributes.color.needsUpdate = true;
  }

  const white = new Color('#fff');
  /** A small splash of light where an orb was. Drawn finer than the fireworks, since it is close. */
  const splashCount = 26 * 8;
  const splashAt = new Float32Array(splashCount * 3).fill(-9999);
  const splashColor = new Float32Array(splashCount * 3);
  const splashShape = new BufferGeometry();
  splashShape.setAttribute('position', new BufferAttribute(splashAt, 3));
  splashShape.setAttribute('color', new BufferAttribute(splashColor, 3));
  const splashPaint = sparkPaint.clone();
  splashPaint.size = 0.2;
  const splashes = new Points(splashShape, splashPaint);
  splashes.frustumCulled = false;
  scene.add(splashes);
  const splashing: Array<Spark | null> = Array.from({ length: splashCount }, () => null);
  let nextSplash = 0;
  function pop(at: Vector3, color: Color) {
    const ahead = track.forwards[Math.floor(distance / step) % samples];
    for (let i = 0; i < 26; i++) {
      const k = nextSplash++ % splashCount;
      splashing[k] = {
        velocity: v(random() - 0.5, random() - 0.35, random() - 0.5)
          .normalize()
          .multiplyScalar(4 + random() * 9)
          .addScaledVector(ahead, speed * 0.92),
        life: 0.45 + random() * 0.4,
      };
      at.toArray(splashAt, k * 3);
      color.toArray(splashColor, k * 3);
    }
    splashShape.attributes.color.needsUpdate = true;
  }

  let dark = night;
  function paint() {
    const look = dark ? looks.night : looks.day;
    sky.uniforms.top.value.set(look.top);
    sky.uniforms.middle.value.set(look.middle);
    sky.uniforms.low.value.set(look.low);
    fog.color.set(look.fog);
    rail.color.set(look.rail);
    spine.color.set(look.spine);
    glow.power.value = dark ? 1 : 1.5;
    glow.day.value = Number(!dark);
    for (const material of [...strips, ...hoops.map((item) => item.soft)])
      material.blending = dark ? AdditiveBlending : NormalBlending;
    streakPaint.color.set(look.streak);
    for (const material of cloudPaint) material.color.set(look.cloud);
    sun.intensity = look.sun;
    fill.intensity = look.fill;
    skyStars.visible = dark;
    for (const material of [sparkPaint, splashPaint])
      material.blending = dark ? AdditiveBlending : NormalBlending;
  }
  paint();

  let distance = summit;
  let speed = 14;
  type Trip = { left: number; stage: 'boarding' | 'riding' | 'leaving'; done: () => void };
  let trip: Trip | null = null;
  let veil = 1;
  /** Falls from 1 to 0 as the wide view drifts out to where it rests. */
  let arriving = 1;
  let shownVeil = -1;
  let settled = false;
  let clock = 0;
  const seatPose = new Object3D();
  const widePose = new PerspectiveCamera();
  const target = new Vector3();

  function wide() {
    const sway = Math.sin(clock * 0.09);
    if (aspect < 0.9) {
      widePose.position.set(-150 + sway * 8, 34 + sway * 3, -270);
      target.set(4, 66, -128);
    } else {
      widePose.position.set(-172 + sway * 12, 40 + Math.sin(clock * 0.13) * 5, -286 + sway * 10);
      target.set(14, 54, -128);
    }
    // Lean in while boarding, and drift back out after a ride.
    const boarding = trip?.stage === 'boarding' ? veil * veil : 0;
    widePose.position.lerp(target, 0.34 * arriving + 0.3 * boarding);
    widePose.lookAt(target);
  }

  function frame(delta: number) {
    clock += delta;
    // Gravity does the work. The lift pulls the train up, brakes hold it to a fair pace.
    const i = Math.floor((((distance / step) % samples) + samples) % samples);
    const here = track.points[i];
    const lifting = here.x < 1 && here.z < 40 && here.z > -101;
    const lift = trip ? 42 : 15;
    const goal = lifting ? lift : Math.sqrt(Math.max(400, 2 * (trip ? 34 : 24) * (72 - here.y)));
    speed += (goal - speed) * Math.min(1, delta * (lifting ? 1.6 : 2.6));
    const travel = speed * delta;
    distance = (distance + travel) % track.length;
    cars.forEach((car, n) => place(distance - n * 3.35, car, 0.18));

    // Every change of view happens inside a cloud: fade in, switch, drift out.
    if (trip?.stage === 'riding') {
      trip.left -= travel;
      if (trip.left <= speed * 1.1) trip.stage = 'leaving';
    }
    const covering = trip !== null && trip.stage !== 'riding';
    veil = MathUtils.clamp(veil + delta * (covering ? 1.35 : trip ? -1.1 : -0.62), 0, 1);
    arriving *= Math.exp(-delta * 1.15);
    if (trip && covering && veil === 1) {
      if (trip.stage === 'boarding') {
        trip.stage = 'riding';
        distance = station;
        speed = 10;
        settled = false;
      } else {
        const { done } = trip;
        trip = null;
        arriving = 1;
        done();
      }
    }
    if (veil !== shownVeil) onVeil(MathUtils.smootherstep((shownVeil = veil), 0, 1));
    const seated = trip !== null && trip.stage !== 'boarding';

    // The eye trails the car a little, so bumps and turns feel like weight.
    const rush = MathUtils.clamp((speed - 18) / 42, 0, 1);
    const eye = place(distance - 0.62, pose, 2.55);
    seatPose.position.copy(pose.position);
    // Look a little down the track, so the next drop is always in view.
    pose.rotateX(-0.13);
    seatPose.position.addScaledVector(eye, Math.sin(clock * 47) * 0.012 * rush);
    if (settled) seatPose.quaternion.slerp(pose.quaternion, 1 - Math.exp(-delta * 13));
    else seatPose.quaternion.copy(pose.quaternion);
    settled = seated;
    if (!seated) wide();
    const view = seated ? seatPose : widePose;
    camera.position.copy(view.position);
    camera.quaternion.copy(view.quaternion);
    // Set by the longer side, so a wide window shows more sky instead of stretching the track.
    const across = seated ? 82 + rush * 12 : 62;
    const tall = MathUtils.radToDeg(
      2 * Math.atan(Math.tan(MathUtils.degToRad(across / 2)) / Math.max(aspect, 0.01)),
    );
    camera.fov = MathUtils.clamp(tall, seated ? 50 : 34, seated ? 74 : 56);
    // On wide screens the ride sits to the left, clear of the form.
    const shift = seated || aspect < 1.2 ? 0 : aspect * 0.09;
    camera.setViewOffset(aspect, 1, shift, 0, aspect, 1);
    // The wide view is far away, so its air is clearer.
    fog.near = seated ? 60 : 190;
    fog.far = seated ? 420 : 700;
    dome.position.copy(camera.position);

    streakPaint.opacity = Number(seated) * rush * (dark ? 0.5 : 0.75);
    streaks.visible = streakPaint.opacity > 0.01;
    if (streaks.visible) {
      wind.forEach((line, n) => {
        line.z += speed * delta * 1.7;
        if (line.z > 2) line.z -= 90;
        const length = 1 + rush * 5;
        streakAt.set([line.x, line.y, line.z, line.x, line.y, line.z - length], n * 6);
      });
      streakShape.attributes.position.needsUpdate = true;
    }
    const gapTo = (point: number) =>
      ((distance - point + track.length * 1.5) % track.length) - track.length / 2;
    glow.train.value = distance / track.length;
    glow.time.value = clock;
    if (dark) {
      starPaint.forEach((paint, n) => {
        paint.opacity = 0.82 + 0.18 * Math.sin(clock * (0.7 + n * 0.5) + n * 2);
      });
      const turn = clock / 7;
      const life = (turn % 1) * 7;
      fallPaint.opacity = life < 1 ? Math.sin(life * Math.PI) : 0;
      if (fallPaint.opacity) {
        // Each one starts somewhere else, always ahead of the wide view.
        const place = Math.sin(Math.floor(turn) * 12.9) * 0.9;
        const head = v(place + 0.9 + life * 0.28, 0.72 - life * 0.2, 0.75);
        const tail = v(place + 0.9 + life * 0.28 - 0.1, 0.72 - life * 0.2 + 0.075, 0.75);
        const line = fallShape.attributes.position as BufferAttribute;
        head.normalize().multiplyScalar(790).toArray(line.array, 0);
        tail.normalize().multiplyScalar(790).toArray(line.array, 3);
        line.needsUpdate = true;
      }
    }
    hoops.forEach(({ group, bright, soft, color, distance: at }, n) => {
      // A wave of light travels the tunnel, and each hoop flares as the train goes through.
      const flare = Math.max(0, 1 - Math.abs(gapTo(at)) / 13);
      const wave = Math.max(0, Math.sin(clock * 3.4 - n * 0.55)) ** 4;
      group.scale.setScalar(1 + flare * 0.3);
      bright.color.copy(color).lerp(white, Math.min(0.85, flare + wave * 0.3));
      soft.opacity = (dark ? 0.24 : 0.13) + wave * 0.16 + flare * 0.5;
    });
    orbs.forEach((item, n) => {
      const gap = gapTo(item.distance);
      if (item.size === 1 && gap > -2.5 && gap < 8) {
        item.size = 0;
        pop(item.orb.position, (item.orb.material as MeshStandardMaterial).color);
      } else if (item.size < 1 && Math.abs(gap) > 45)
        item.size = Math.min(1, item.size + delta * 2);
      item.orb.scale.setScalar(item.size * (1 + Math.sin(clock * 3 + n) * 0.08));
      item.orb.visible = item.size > 0.01;
    });
    apps.forEach((app, n) => {
      app.position.y += Math.sin(clock * 1.1 + n * 2) * delta * 1.4;
    });
    // They sway in place. Drifting freely would bring one onto the track sooner or later.
    clouds.forEach((cloud, n) => {
      cloud.position.x = cloudAt[n] + Math.sin(clock * 0.06 + n) * 7;
    });

    bursts = bursts.filter((at) => {
      if (at > clock) return true;
      burst();
      return false;
    });
    fireworks.visible = fly(flying, sparkAt, delta);
    if (fireworks.visible) sparkShape.attributes.position.needsUpdate = true;
    splashes.visible = fly(splashing, splashAt, delta);
    if (splashes.visible) splashShape.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    aspect = width / height;
    // Resizing wipes the picture, so draw it again before anyone sees that.
    frame(0);
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  let last = performance.now();
  let slow = 0;
  let request = requestAnimationFrame(function tick(now) {
    request = requestAnimationFrame(tick);
    const passed = (now - last) / 1000;
    last = now;
    // Resting: another tab, or the page scrolled past the ride.
    if (document.hidden || canvas.getBoundingClientRect().bottom < 0) return;
    // Trade sharpness for smoothness on slower graphics.
    slow = passed > 0.026 && passed < 0.5 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 30 && ratio > 0.75) {
      ratio = Math.max(0.75, ratio * 0.75);
      renderer.setPixelRatio(ratio);
      slow = 0;
    }
    frame(Math.min(0.05, passed));
  });

  return {
    ride() {
      trip?.done();
      return new Promise((done) => {
        trip = { left: track.length, stage: 'boarding', done };
      });
    },
    skip() {
      if (trip) trip.stage = 'leaving';
    },
    firework(across, down) {
      if (trip) return;
      camera.updateMatrixWorld();
      // Straight out from the eye through that point, and far enough to look like sky.
      const way = v(across * 2 - 1, 1 - down * 2, 0.5)
        .unproject(camera)
        .sub(camera.position);
      burst(camera.position.clone().add(way.normalize().multiplyScalar(92)));
    },
    celebrate() {
      for (let i = 0; i < 9; i++) bursts.push(clock + 1.3 + i * 0.42);
    },
    setNight(next) {
      dark = next;
      paint();
    },
    dispose() {
      cancelAnimationFrame(request);
      watcher.disconnect();
      trip?.done();
      scene.traverse((item) => {
        if (item instanceof Mesh || item instanceof Points || item instanceof LineSegments)
          item.geometry.dispose();
        const material = (item as Mesh).material;
        if (material && !Array.isArray(material)) {
          (material as MeshBasicMaterial).map?.dispose();
          material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
