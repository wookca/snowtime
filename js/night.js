import * as THREE from 'three';

// ─────────────────────────────────────────────
// 밤하늘: 남색 하늘 + 보름달 + 도트 별
//  - 맵 바깥 눈밭(나무 고리 너머)은 멀어질수록 밤하늘 색으로 녹아들어 하늘처럼 보임 (fadeOuter)
//  - 달은 그 '하늘'에 뜨도록, 달 방향의 나무 고리 너머 지평선 바로 위에 놓음
//  - 달과 달무리는 그림(텍스처)이 아니라 화면 픽셀마다 직접 계산:
//    부드러운 그라데이션을 먼저 계산하고, 그 밝기를 ㅁ·+·점 무늬 도트로 바꿈 (픽셀이 두 번 깨지지 않게)
// ─────────────────────────────────────────────
export const NIGHT = {
  sky: 0x161d3d,          // 하늘 = 안개 색 = 먼 눈밭이 녹아드는 색
  moonLight: 0xfff0c8,    // 달빛: 은은한 노란기 도는 흰색
  moonAzimuth: null,      // 달 방향 (라디안, 세상 기준). null 이면 게임 시작 때 보는 방향에서 살짝 오른쪽
};

const DIST = 150;        // 카메라에서 달까지 (카메라 far 200 안)
const MOON_SIZE = 9;     // 달 지름 (세상 단위)
const QUAD = 3.6;        // 달무리까지 덮는 판 크기 (달 지름의 배수)

const moonMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uCenter: { value: new THREE.Vector2() },  // 화면(렌더 버퍼)에서 달 중심 (픽셀)
    uR: { value: 10 },                        // 달 반지름 (픽셀)
    uMoon: { value: new THREE.Color(0xfff4d2) },
    uRim: { value: new THREE.Color(0xf1e3b6) },
    uSpot: { value: new THREE.Color(0xe9dbab) },
    uHaloIn: { value: new THREE.Color(0xb4ae8c) },
    uHaloOut: { value: new THREE.Color(0x2c3564) },
  },
  vertexShader: /* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec2 uCenter; uniform float uR;
    uniform vec3 uMoon, uRim, uSpot, uHaloIn, uHaloOut;
    float spot(vec2 p, vec2 c, float r) { return step(length(p - c), r); }
    void main() {
      vec2 q = floor(gl_FragCoord.xy - uCenter);   // 달 중심 기준 정수 픽셀 → 무늬가 달과 같이 움직임
      vec2 p = (q + 0.5) / uR;                      // 달 반지름 = 1
      float d = length(p);
      vec3 col;
      if (d <= 1.0) {
        col = uMoon;
        float s = spot(p, vec2(-0.32, 0.22), 0.27) + spot(p, vec2(0.30, -0.20), 0.22)
                + spot(p, vec2(-0.08, -0.45), 0.16) + spot(p, vec2(0.45, 0.40), 0.13);
        if (s > 0.0) col = uSpot;
        if (d > 1.0 - 1.2 / uR) col = uRim;
      } else {
        // 1) 부드러운 달무리 밝기 (0~1)
        float I = pow(clamp(1.0 - (d - 1.0) / 1.7, 0.0, 1.0), 1.8);
        // 2) 밝기에 따라 4×4 칸 무늬: ■(꽉 찬 3×3) → ㅁ(테두리) → +(십자) → ·(점)
        ivec2 c = ivec2(mod(q, 4.0));
        bool in3 = c.x < 3 && c.y < 3;
        bool mid = c.x == 1 && c.y == 1;
        bool on;
        if (I > 0.72) on = in3;
        else if (I > 0.48) on = in3 && !mid;
        else if (I > 0.26) on = (c.x == 1 && c.y < 3) || (c.y == 1 && c.x < 3);
        else if (I > 0.08) on = mid;
        else on = false;
        if (!on) discard;
        col = mix(uHaloOut, uHaloIn, smoothstep(0.0, 1.0, I));
      }
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  depthTest: false,
  depthWrite: false,
  fog: false,
});

export function createNightSky(scene) {
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(MOON_SIZE * QUAD, MOON_SIZE * QUAD), moonMaterial);
  moon.renderOrder = -10;   // 바깥 눈밭(-20) 위, 맵 안 바닥·나무·캐릭터(0)보다 먼저 → 하늘 자리에만 남음
  moon.frustumCulled = false;
  scene.add(moon);

  // 별: 하늘 띠에 흩뿌림 (방위·높이 고정 무작위), 화면 픽셀 1칸
  const N = 80;
  const az = new Float32Array(N), el = new Float32Array(N);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { az[i] = rnd() * Math.PI * 2; el[i] = THREE.MathUtils.degToRad(rnd() * 24); }
  const pos = new Float32Array(N * 3);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false, toneMapped: false }));
  stars.renderOrder = -15;
  stars.frustumCulled = false;
  scene.add(stars);

  const dir = new THREE.Vector3(), v = new THREE.Vector3(), buf = new THREE.Vector2();
  // 카메라에서 방위 a 로 땅을 따라가다 세상 중심에서 반지름 R 인 곳에 닿는 거리
  const reach = (p, a, R) => {
    const dx = Math.sin(a), dz = Math.cos(a);
    const b = p.x * dx + p.z * dz, c = p.x * p.x + p.z * p.z - R * R;
    return -b + Math.sqrt(Math.max(0, b * b - c));
  };
  return {
    // skyR: 이 반지름(세상 중심 기준)부터는 바깥 눈밭이 하늘색으로 완전히 녹음
    update(camera, renderer, skyR) {
      camera.getWorldDirection(dir);
      const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
      const half = THREE.MathUtils.degToRad(camera.fov / 2);
      const topEdge = pitch + half;
      if (NIGHT.moonAzimuth === null) { // 처음 보는 방향에서 화면 폭의 1/3쯤 오른쪽 (세로 폰 화면에서도 보이게)
        const hfov = 2 * Math.atan(Math.tan(half) * camera.aspect);
        NIGHT.moonAzimuth = Math.atan2(dir.x, dir.z) - hfov * 0.17; // 오른쪽 위 버튼들과 겹치지 않을 만큼
      }
      const p = camera.position;
      // 하늘 지평선(눈밭이 하늘로 녹은 곳)의 올려본 각
      const horizon = (a) => -Math.atan2(p.y, reach(p, a, skyR));
      const angR = Math.atan2(MOON_SIZE / 2, DIST);
      const hz = horizon(NIGHT.moonAzimuth);
      const hudGap = camera.aspect > 1 ? 0.02 : 0.09; // 가로 화면은 달이 버튼들 사이 빈 곳이라 더 올려도 됨
      const e = Math.max(hz + angR * 1.6, topEdge - half * 2 * hudGap - angR * 1.1); // 하늘 띠 맨 위(위쪽 버튼 줄 바로 아래) → 나무 위로 뜸. 하늘이 넓으면 지평선보다는 위
      const a = NIGHT.moonAzimuth;
      moon.position.set(p.x + Math.cos(e) * Math.sin(a) * DIST, p.y + Math.sin(e) * DIST, p.z + Math.cos(e) * Math.cos(a) * DIST);
      moon.quaternion.copy(camera.quaternion);
      // 화면 픽셀 기준 중심·반지름
      renderer.getDrawingBufferSize(buf);
      v.copy(moon.position).project(camera);
      moonMaterial.uniforms.uCenter.value.set(Math.floor((v.x * 0.5 + 0.5) * buf.x), Math.floor((v.y * 0.5 + 0.5) * buf.y));
      moonMaterial.uniforms.uR.value = Math.max(4, Math.round((MOON_SIZE / 2) / (DIST * Math.tan(half)) * (buf.y / 2)));
      // 별: 각자 방위의 지평선 위에서 하늘 띠 안에
      for (let i = 0; i < N; i++) {
        const se = Math.min(topEdge, horizon(az[i]) + el[i] + 0.02);
        pos[i * 3] = p.x + Math.cos(se) * Math.sin(az[i]) * DIST;
        pos[i * 3 + 1] = p.y + Math.sin(se) * DIST;
        pos[i * 3 + 2] = p.z + Math.cos(se) * Math.cos(az[i]) * DIST;
      }
      starGeo.attributes.position.needsUpdate = true;
      stars.material.size = 1 / renderer.getPixelRatio();
    },
  };
}

// 맵 바깥 눈밭: 세상 중심에서 r0 부터 r1 까지 밤하늘 색으로 점점 녹아듦 (나무 고리 너머가 하늘처럼)
export function fadeOuter(material, r0, r1) {
  const fadeR = { value: new THREE.Vector2(r0, r1) };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uFadeR = fadeR;
    sh.uniforms.uSkyCol = { value: new THREE.Color(NIGHT.sky) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;\nuniform vec2 uFadeR;\nuniform vec3 uSkyCol;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uSkyCol, smoothstep(uFadeR.x, uFadeR.y, length(vWorldXZ)));');
  };
  return (a, b) => fadeR.value.set(a, b); // 맵 크기가 바뀌면 다시 맞춤
}
