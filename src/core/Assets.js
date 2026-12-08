import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/* Carga del modelo con progreso (0–1). */
export async function loadSpine(onProgress) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const url = `${import.meta.env.BASE_URL}models/spine.glb`;
  const gltf = await loader.loadAsync(url, (e) => {
    if (e.lengthComputable) onProgress(e.loaded / e.total);
  });
  onProgress(1);
  return gltf;
}
