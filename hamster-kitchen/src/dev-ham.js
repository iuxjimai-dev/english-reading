import * as THREE from 'three'; import { Stage } from './engine/renderer.js'; import { Hamster, FURS, setFur } from './world/hamster.js'; import { kit } from './engine/kit.js';
const st = new Stage(document.getElementById('gl')); st.scene.background = new THREE.Color('#e9dcf6');
st.scene.add(kit((k) => k.cyl(4, 4, 0.2, '#f3e3cf', [0, -0.2, 0])));
const defs = [{ fur: 'golden', acc: [['chef']], outfit: ['apron', '#c9b2e6', '#fff6ec'] }, { fur: 'gray', neck: ['scarf'] }, { fur: 'white', acc: [['bow']], outfit: ['dress', '#f7b8cc', '#fff'] }, { fur: 'panda', acc: [['glasses']] }, { fur: 'robo', acc: [['beret'], ['monocle']], outfit: ['vest', '#6b5a92', '#f2c14e'] }, { fur: 'calico', acc: [['helmet']], outfit: ['sweater', '#eef2fb', '#8ec5ff'] }];
const S = ['idle', 'chew', 'joy', 'confused', 'yuck', 'wave'], H = defs.map((d, i) => { const h = new Hamster(d); h.g.position.set((i % 3 - 1) * 1.15 + (i > 2 ? 0.5 : 0), 0, i < 3 ? 0.4 : -1.2); h.set(S[i]); st.scene.add(h.g); return h; });
H[1].face('happy', 'chew'); H[2].face('star', 'big'); H[3].face('open', 'wavy', 'S'); H[4].face('squint', 'frown', 'A');
st.sunOff.set(-4, 9, 8); st.focus(new THREE.Vector3(0, 0, 0), 3); window.st = st; window.setFur = setFur;
setFur(7); st.to([0, 2.6, 6.0], [0, 0.55, 0.2], { fov: 22, snap: true }); for (let i = 0; i < 90; i++) H.forEach((h) => h.update(1 / 30)); st.dof = 0.6; st.updateCam(0.01); st.render(); window.done = 1; window.H = H;
