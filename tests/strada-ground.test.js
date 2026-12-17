import { describe, expect, it } from 'vitest';
import { roadPoint, groundPoint, heading } from '../worlds/strada/upstream/src/route.js';
import { socketHeight } from '../worlds/strada/upstream/src/verge-ground.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { boundary, stradaWalkingGroundHeight } from '../worlds/strada/world.js';

const survey = { roadPoint, groundPoint, heading, socketHeight };

describe('Strada walking ground adaptation', () => {
  it('uses the crowned road surface inside the carriageway', () => {
    expect(stradaWalkingGroundHeight(survey, 500, 0)).toBeCloseTo(roadPoint(500, 0, 0).y, 5);
    expect(stradaWalkingGroundHeight(survey, 500, 2)).toBeCloseTo(roadPoint(500, 2, -0.00117 * 4).y, 5);
  });

  it('keeps the raised viaduct footway walkable beyond the pavement edge', () => {
    const height = stradaWalkingGroundHeight(survey, 866, 5.5);
    expect(height).toBeGreaterThan(74);
    expect(height).toBeCloseTo(roadPoint(866, 0).y, 0);
  });

  it('uses real verge terrain away from bridges', () => {
    expect(stradaWalkingGroundHeight(survey, 500, 10)).toBeCloseTo(67, 0.5);
  });

  it('does not put the walking eye below the lake surface', () => {
    expect(stradaWalkingGroundHeight(survey, 866, 12)).toBe(0);
    expect(stradaWalkingGroundHeight(survey, 1000, -20)).toBe(0);
  });
});

it('keeps the original walking closure but gives the forested landscape full material depth', () => {
  const plot = createBoundaryPlot(boundary, { unitsPerMeter: 1 });
  expect(plot.shape.width).toBe(130);
  expect(plot.shape.depth).toBe(650);
  // With materialShape: 'unbounded', the plot uses null (unbounded material envelope)
  expect(plot.materialShape).toBeNull();
  expect(plot.impostorClip).toBe(false);
  expect(plot.hardClip).toBe(false);
});
