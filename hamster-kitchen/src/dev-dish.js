import * as THREE from 'three'; import { Stage } from './engine/renderer.js'; import { kit } from './engine/kit.js'; import { platedDish, PLATES } from './world/dishmodels.js'; import { SAMPLE } from './core/samples.js';
const st = new Stage(document.getElementById('gl')); st.scene.background = new THREE.Color('#e9dcf6'); st.scene.add(kit((k) => k.box(16, 0.2, 14, 0.05, '#cfa57c', [0, -0.1, 0])));
SAMPLE().forEach((d, i) => { const m = platedDish(d, Object.keys(PLATES)[i % 6]); m.position.set((i % 8 - 3.5) * 0.98, 0, Math.floor(i / 8) * 0.98 - 2); st.scene.add(m); });
st.focus(new THREE.Vector3(0, 0, 0), 4.6); st.to([0, 7.6, 7.2], [0, 0, 0.05], { fov: 32, snap: true }); st.dof = 0; st.updateCam(0.01); st.render(); window.done = 1; window.st = st;
