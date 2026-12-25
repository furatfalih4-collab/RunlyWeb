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
  ride: (from: 'summit' | 'station') => Promise<void>;
  skip: () => void;
  celebrate: () => void;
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
      positions[k] = center.x + normal.x * radius;
      positions[k + 1] = center.y + normal.y * radius;
      positions[k + 2] = center.z + normal.z * radius;
      const next = ((i + 1) % samples) * edges;
      const along = (j + 1) % edges;
      faces.push(i * edges + j, i * edges + along, next + j);
      faces.push(next + j, i * edges + along, next + along);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(faces);
  return geometry;
}

const looks = {
  day: {
    top: '#2f80e2',
    low: '#cfe7fc',
    fog: '#b9dbfa',
    rail: '#ffffff',
    spine: '#1467c4',
    cloud: '#ffffff',
    ring: '#ffffff',
    streak: '#ffffff',
    sun: 2.6,
    fill: 2.2,
  },
  night: {
    top: '#03050d',
    low: '#24375f',
    fog: '#15203c',
    rail: '#dfe9ff',
    spine: '#2f7be0',
    cloud: '#56617f',
    ring: '#7cc0ff',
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

export function createCoaster(canvas: HTMLCanvasElement, night: boolean): Coaster {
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
    uniforms: { top: { value: new Color() }, low: { value: new Color() } },
    vertexShader:
      'varying vec3 at; void main(){ at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 low; varying vec3 at; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.08, 0.62, normalize(at).y)), 1.0); \n#include <colorspace_fragment>\n }',
  });
  const dome = new Mesh(new SphereGeometry(900, 32, 16), sky);
  scene.add(dome);
  const starAt = new Float32Array(900);
  for (let i = 0; i < 300; i++) {
    const angle = random() * Math.PI * 2;
    const height = 0.05 + 0.93 * random();
    const flat = Math.sqrt(1 - height * height);
    starAt.set([Math.cos(angle) * flat * 800, height * 800, Math.sin(angle) * flat * 800], i * 3);
  }
  const starShape = new BufferGeometry();
  starShape.setAttribute('position', new BufferAttribute(starAt, 3));
  const stars = new Points(
    starShape,
    new PointsMaterial({
      color: '#fff',
      size: 1.7,
      sizeAttenuation: false,
      fog: false,
      transparent: true,
    }),
  );
  dome.add(stars);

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

  // Rings to fly through
  const ringPaint = new MeshStandardMaterial({ roughness: 0.3, emissive: '#000' });
  const rings = [-142, -168].map((z) => nearest(z, 0));
  rings.push(...[-216, -149, -122, -86].map((z) => nearest(z, 92)));
  const ringMeshes = rings.map((distance) => {
    const ring = new Mesh(new TorusGeometry(5.4, 0.3, 14, 64), ringPaint);
    place(distance, ring, 1.6);
    scene.add(ring);
    return ring;
  });

  // Clouds, and the three apps among them
  const cloudPaint = [0, 1, 2].map((i) => {
    const map = cloudTexture(`/landing/cumulus-${i}.webp`);
    return new SpriteMaterial({ map, depthWrite: false, transparent: true });
  });
  const clear = (point: Vector3, room: number) =>
    track.points.every((other, i) => i % 9 !== 0 || other.distanceToSquared(point) > room * room);
  const clouds: Sprite[] = [];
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
    if (!clear(point, floor ? 24 : size * 0.52)) continue;
    const cloud = new Sprite(cloudPaint[i % 3]);
    cloud.position.copy(point);
    cloud.scale.set(size, size / 2, 1);
    clouds.push(cloud);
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
  const sparkCount = 1100;
  const sparkAt = new Float32Array(sparkCount * 3).fill(-9999);
  const sparkColor = new Float32Array(sparkCount * 3);
  const sparkShape = new BufferGeometry();
  sparkShape.setAttribute('position', new BufferAttribute(sparkAt, 3));
  sparkShape.setAttribute('color', new BufferAttribute(sparkColor, 3));
  const sparkPaint = new PointsMaterial({
    size: 1.5,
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
  function burst() {
    const ahead = v((random() - 0.5) * 70, 6 + random() * 26, -85 - random() * 40);
    camera.localToWorld(ahead);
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

  let dark = night;
  function paint() {
    const look = dark ? looks.night : looks.day;
    sky.uniforms.top.value.set(look.top);
    sky.uniforms.low.value.set(look.low);
    fog.color.set(look.fog);
    rail.color.set(look.rail);
    spine.color.set(look.spine);
    ringPaint.color.set(look.ring);
    ringPaint.emissive.set(dark ? '#3f9eff' : '#000');
    streakPaint.color.set(look.streak);
    for (const material of cloudPaint) material.color.set(look.cloud);
    sun.intensity = look.sun;
    fill.intensity = look.fill;
    stars.visible = dark;
    sparkPaint.blending = dark ? AdditiveBlending : NormalBlending;
    sparkPaint.needsUpdate = true;
  }
  paint();

  let distance = summit;
  let speed = 14;
  let trip: { left: number; done: () => void } | null = null;
  /** 0 is the wide view, 1 is the front seat. */
  let seated = 0;
  let clock = 0;
  const seatPose = new Object3D();
  const widePose = new PerspectiveCamera();
  const target = new Vector3();

  function wide() {
    const portrait = camera.aspect < 0.9;
    const sway = Math.sin(clock * 0.09);
    if (portrait) {
      widePose.position.set(-108 + sway * 8, 30 + sway * 3, -250);
      target.set(8, 48, -110);
    } else {
      widePose.position.set(-196 + sway * 12, 46 + Math.sin(clock * 0.13) * 5, -292 + sway * 10);
      target.set(20, 58, -122);
    }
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

    if (trip) {
      trip.left -= travel;
      if (trip.left <= 0) {
        const { done } = trip;
        trip = null;
        done();
      }
    }
    seated = MathUtils.clamp(seated + (trip ? delta * 2.4 : -delta * 0.55), 0, 1);
    const ease = seated * seated * (3 - 2 * seated);

    // The eye trails the car a little, so bumps and turns feel like weight.
    const rush = MathUtils.clamp((speed - 18) / 42, 0, 1);
    const eye = place(distance - 0.55, pose, 2.75);
    seatPose.position.copy(pose.position);
    seatPose.position.addScaledVector(eye, Math.sin(clock * 47) * 0.018 * rush);
    seatPose.quaternion.slerp(
      pose.quaternion,
      trip && seated < 0.2 ? 1 : 1 - Math.exp(-delta * 11),
    );
    wide();
    camera.position.lerpVectors(widePose.position, seatPose.position, ease);
    camera.quaternion.slerpQuaternions(widePose.quaternion, seatPose.quaternion, ease);
    const portrait = camera.aspect < 0.9;
    camera.fov = MathUtils.lerp(portrait ? 58 : 44, (portrait ? 84 : 70) + rush * 16, ease);
    // On wide screens the ride sits to the left, clear of the form.
    const shift = camera.aspect > 1.2 ? (1 - ease) * 0.1 : 0;
    camera.setViewOffset(1, 1, shift, 0, 1, 1);
    // The wide view is far away, so its air is clearer.
    fog.near = MathUtils.lerp(190, 60, ease);
    fog.far = MathUtils.lerp(700, 420, ease);
    dome.position.copy(camera.position);

    streakPaint.opacity = ease * rush * (dark ? 0.5 : 0.75);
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
    ringMeshes.forEach((ring, n) => {
      const gap = Math.abs(
        ((distance - rings[n] + track.length * 1.5) % track.length) - track.length / 2,
      );
      const glow = Math.max(0, 1 - gap / 16);
      ring.scale.setScalar(1 + glow * 0.18);
    });
    apps.forEach((app, n) => {
      app.position.y += Math.sin(clock * 1.1 + n * 2) * delta * 1.4;
    });
    clouds.forEach((cloud, n) => {
      cloud.position.x += delta * (0.5 + (n % 5) * 0.16);
      if (cloud.position.x > 290) cloud.position.x -= 470;
    });

    bursts = bursts.filter((at) => {
      if (at > clock) return true;
      burst();
      return false;
    });
    let burning = false;
    flying.forEach((spark, k) => {
      if (!spark) return;
      burning = true;
      spark.life -= delta;
      if (spark.life <= 0) {
        flying[k] = null;
        sparkAt.fill(-9999, k * 3, k * 3 + 3);
        return;
      }
      spark.velocity.multiplyScalar(1 - delta * 1.1);
      spark.velocity.y -= delta * 7;
      sparkAt[k * 3] += spark.velocity.x * delta;
      sparkAt[k * 3 + 1] += spark.velocity.y * delta;
      sparkAt[k * 3 + 2] += spark.velocity.z * delta;
    });
    if (burning) sparkShape.attributes.position.needsUpdate = true;
    fireworks.visible = burning;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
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
    ride(from) {
      trip?.done();
      distance = from === 'station' ? station : summit;
      speed = from === 'station' ? 10 : 24;
      // The first look is the big drop, the loop and the turn. Joining earns the whole circuit.
      const left = from === 'station' ? track.length : nearest(-232, 94) - summit;
      return new Promise((done) => {
        trip = { left, done };
      });
    },
    skip() {
      const done = trip?.done;
      trip = null;
      done?.();
    },
    celebrate() {
      for (let i = 0; i < 9; i++) bursts.push(clock + 0.15 + i * 0.42);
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
