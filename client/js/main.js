/** @file Boots the title scene and checks the same-origin server independently of WebGL. */
const health = document.querySelector('#health');
fetch('/api/health').then(async response => {
  if (!response.ok || (await response.json()).ok !== true) throw new Error('Unhealthy');
  health.textContent = 'Server online';
}).catch(() => { health.textContent = 'Server unavailable'; });

// A missing CDN script or unavailable WebGL must not hide the title.
const B = window.BABYLON;
if (B?.Engine.isSupported()) {
  const canvas = document.querySelector('#world');
  const engine = new B.Engine(canvas, true);
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(.043, .05, .083, 1);
  new B.FreeCamera('title', new B.Vector3(0, 0, -9), scene).setTarget(B.Vector3.Zero());
  new B.HemisphericLight('ambient', new B.Vector3(1, 1, -1), scene).intensity = .35;
  const ring = B.MeshBuilder.CreateTorus('placeholder', { diameter: 4, thickness: .09 }, scene);
  ring.rotation.x = .8;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  engine.runRenderLoop(() => {
    if (!still.matches) ring.rotation.z += Math.min(engine.getDeltaTime(), 50) * .00015;
    scene.render();
  });
  window.addEventListener('resize', () => engine.resize());
}
