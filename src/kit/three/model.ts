import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface Model {
  /** Its feet are at the origin, its middle is on x = 0 and z = 0 */
  group: THREE.Group;
  size: THREE.Vector3;
  /** Shows the model's own animation at a second. Nothing happens if it has none */
  play: (t: number, clip?: number) => void;
}

/** A 3D file (.glb, or .gltf with everything inside) at a height that fits the scene. */
export const model = async (url: string, height = 2): Promise<Model> => {
  const { scene, animations } = await new GLTFLoader().loadAsync(url);
  scene.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
  });
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  if (!(size.y > 0)) throw new Error(`There is nothing to see in ${url}.`);
  const scale = height / size.y;
  const middle = box.getCenter(new THREE.Vector3());
  scene.scale.multiplyScalar(scale);
  scene.position.set(-middle.x * scale, -box.min.y * scale, -middle.z * scale);
  const mixer = new THREE.AnimationMixer(scene);
  let playing = -1;
  return {
    group: new THREE.Group().add(scene),
    size: size.multiplyScalar(scale),
    play: (t, clip = 0) => {
      const animation = animations[clip];
      if (!animation) return;
      if (playing !== clip) {
        mixer.stopAllAction();
        mixer.clipAction(animation).play();
        playing = clip;
      }
      mixer.setTime(t % animation.duration);
    },
  };
};
