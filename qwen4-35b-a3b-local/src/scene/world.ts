import * as THREE from 'three';
import { createMaterials, type Materials } from './materials';
import { createIsland, type Island } from './terrain';
import { createCottage, type Cottage } from './cottage';
import { createWindmill, type Windmill } from './windmill';
import { createNature, type Nature } from './nature';
import { createPond, type Pond } from './pond';
import { createProps, type Props } from './props';
import { createClouds, type Clouds } from './clouds';

export interface World {
  root: THREE.Group;
  materials: Materials;
  island: Island;
  cottage: Cottage;
  windmill: Windmill;
  nature: Nature;
  pond: Pond;
  props: Props;
  clouds: Clouds;
  /** Solid objects the pick ray may hit; the first hit decides whether the house was clicked. */
  pickables: THREE.Object3D[];
}

export function createWorld(grassTufts: number): World {
  const materials = createMaterials();
  const root = new THREE.Group();
  root.name = 'world';

  const island = createIsland();
  const cottage = createCottage(materials);
  const windmill = createWindmill(materials);
  const nature = createNature(materials, grassTufts);
  const pond = createPond(materials);
  const props = createProps(materials, nature.footprints);
  const clouds = createClouds();

  root.add(
    island.group,
    cottage.group,
    windmill.group,
    nature.group,
    pond.group,
    props.group,
    clouds.group,
  );

  return {
    root,
    materials,
    island,
    cottage,
    windmill,
    nature,
    pond,
    props,
    clouds,
    pickables: [...island.occluders, cottage.group, windmill.group, ...nature.treePivots],
  };
}