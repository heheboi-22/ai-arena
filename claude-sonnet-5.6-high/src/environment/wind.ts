/**
 * One wind for the whole world: trees, clouds, sails, rain, smoke, reeds and
 * petals all read this direction and the eased strength in `Frame.wind`.
 */
import * as THREE from 'three';

/** Horizontal direction the wind blows towards (mostly screen-right by default). */
export const WIND_DIR = new THREE.Vector3(0.9, 0, -0.43).normalize();

/** Tipping a vertical object around this axis leans it downwind. */
export const LEAN_AXIS = new THREE.Vector3(0, 1, 0).cross(WIND_DIR).normalize();
