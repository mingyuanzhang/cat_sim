// Cat eyes as a post pass: anything closer than about half a metre blurs
// (cats can't focus up close), weak red/green, good in the dark, blinks.
import * as THREE from 'three';

export function createVision(renderer, camera) {
  const depthTex = new THREE.DepthTexture(1, 1);
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthTexture: depthTex, type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rt.texture }, tDepth: { value: depthTex }, res: { value: new THREE.Vector2(1, 1) },
      cnear: { value: camera.near }, cfar: { value: camera.far }, maxR: { value: 14 }, blurOn: { value: 1 },
      focusNear: { value: 0.22 }, focusFar: { value: 0.6 }, exposure: { value: 1.6 }, blink: { value: 0 }, time: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res;
      uniform float cnear, cfar, maxR, blurOn, focusNear, focusFar, exposure, blink, time;
      varying vec2 vUv;
      float lin(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * cnear * cfar / (cfar + cnear - z * (cfar - cnear)); }
      float coc(float z) { return blurOn * maxR * clamp((focusFar - z) / (focusFar - focusNear), 0.0, 1.0); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float c0 = coc(lin(vUv));
        float nm = c0;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; nm = max(nm, coc(lin(vUv + vec2(cos(a), sin(a)) * maxR / res))); }
        vec3 col = texture2D(tColor, vUv).rgb;
        if (nm > 0.5) {
          vec3 acc = col; float ws = 1.0;
          float jitter = hash(vUv * res) * 6.2832;
          for (int i = 1; i < 48; i++) {
            float fi = float(i); float l = sqrt(fi / 48.0) * nm; float a = fi * 2.39996 + jitter;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * l / res;
            float w = smoothstep(l - 1.5, l + 0.5, max(coc(lin(uv)), c0));
            acc += texture2D(tColor, uv).rgb * w; ws += w;
          }
          col = acc / ws;
        }
        col = 1.0 - exp(-col * exposure);
        float y = (col.r + col.g) * 0.5;
        col.rg = mix(col.rg, vec2(y), 0.6);
        col = pow(col, vec3(1.0 / 2.2));
        vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * 0.9;
        col += (hash(vUv * res + time) - 0.5) * 0.03;
        col *= 1.0 - blink;
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const postScene = new THREE.Scene();
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    uniforms: mat.uniforms,
    resize(w, h) { rt.setSize(w, h); mat.uniforms.res.value.set(w, h); mat.uniforms.maxR.value = Math.max(20, h * 0.085); },
    render(scene) {
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    },
  };
}
