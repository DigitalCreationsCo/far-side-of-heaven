import {stageAt,sections} from './route.js'

// Each station gives the driver a short approach to the subject. World
// distance is always metres, including when the HUD displays miles.
export const lookouts=[
  [2226,'Lakeside village','Follow the waterfront past the bell tower and stone houses.'],
  [2984,'Island fortress','Look left across the water from the viaduct to Rocca dell’Airone.'],
  [4068,'Forest falls','The cascade drops into the creek on the right, beyond the timber rail.'],
  [8180,'San Luca square','Pass the church and fountain in the old centre of San Luca.'],
  [8708,'Old harbour','Look toward the boats and the vaulted boatyard on the left.'],
  [14068,'High viaduct','Drive out of the trees onto the long crossing above Val di Rocca.'],
  [17168,'Gondola line','Watch the cabins cross above the snowy pass.'],
  [18160,'Observatory','Look left at the moving telescope inside the zinc dome.'],
  [20813,'Sunset crossing','Take the elevated curve along Costa d’Oro toward the coast.'],
  [23910,'Punta Stella','Roll into the final bend beside the lighthouse and its turning beacon.']
].map(([d,name,description])=>({d,name,description,section:sections[stageAt(d)].name}))
