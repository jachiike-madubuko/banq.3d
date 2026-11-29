export interface CharacterModelPrompt {
  id: 'dante' | 'zeferra' | 'wai' | 'keyholder_son' | 'calex' | 'water_veteran';
  name: string;
  squad: string;
  filePath: string;
  targetBudget: string;
  accentHex: string;
  prompt: string;
}

/**
 * Copy-ready, game-optimized 3D asset generation prompts (Meshy / Tripo / Rodin / Blender)
 * specifically tuned to keep triangle counts lean (6k–12k tris) and single-atlas PBR textures
 * so drop-in .glb models preserve maximum 60 FPS performance in WebGL.
 */
export const CHARACTER_MODEL_PROMPTS: CharacterModelPrompt[] = [
  {
    id: 'dante',
    name: 'Dante',
    squad: 'West Tunnel Squad · Lead (Fire / AI & Water / Nano)',
    filePath: '/public/models/dante.glb',
    targetBudget: '8k–12k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#ff6b35',
    prompt:
      'Stylized anime-painted 3D action game character of Dante, lean athletic young male fighter in A-pose, spiky windswept silver-white hair, sharp amber-gold eyes, weathered crimson asymmetrical short coat over dark slate tactical tunic, single brushed gold left shoulder pauldron, white cloth bandage tape tightly wrapped around his left forearm covering a scar, burnt-orange tattered neck scarf, sturdy dark street-skate boots. Clean low-to-mid poly game topology (8,000-11,000 triangles), stylized hand-painted PBR texture on a single 1024px atlas, crisp silhouette readability, no weapon, no base platform, centered feet at origin.',
  },
  {
    id: 'zeferra',
    name: 'Zeferra',
    squad: 'East Tunnel Squad · Lead (Air / Quantum & Earth / Chain)',
    filePath: '/public/models/zeferra.glb',
    targetBudget: '8k–12k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#7eeeff',
    prompt:
      'Stylized anime-painted 3D action game character of Zeferra, poised athletic young female Air Nation heiress in A-pose, long silver-ice hair lifting gently from upward wind currents with a slender silver circlet, luminous silver-cyan eyes, tailored high-collared slate-grey cropped jacket with twin polished silver shoulder guards, layered pearl-white pleated battle skirt over deep cobalt leggings, sleek cobalt-and-silver boots ready for kinetic inline skates. Clean low-to-mid poly game topology (8,000-11,000 triangles), stylized hand-painted PBR single 1024px texture atlas, no base platform, feet at origin.',
  },
  {
    id: 'wai',
    name: 'Wai',
    squad: 'West Tunnel Squad · Support (Water / Nanotech)',
    filePath: '/public/models/wai.glb',
    targetBudget: '6k–9k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#2dd4e8',
    prompt:
      'Stylized anime-painted 3D game character of Wai, calm disciplined young Water Nation fighter in A-pose, cleanly shaved head, composed focused expression, sleek silver-cyan and deep navy Nanotech Collective modular vest with subtle iridescent origami seam lines along the sleeves, fingerless wraps, nimble hydro-grip boots. Game-ready stylized low-poly mesh (6,000-9,000 triangles), single 1024px PBR texture atlas, clean silhouette, no base platform, feet at origin.',
  },
  {
    id: 'keyholder_son',
    name: "Earth Keyholder's Son",
    squad: 'West Tunnel Squad · Vanguard (Earth / Blockchain)',
    filePath: '/public/models/keyholder_son.glb',
    targetBudget: '6k–9k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#78c86e',
    prompt:
      'Stylized anime-painted 3D game character of an Earth Nation young vanguard fighter in A-pose, sturdy athletic frame, warm sandstone-and-emerald structured Citadel tunic with geometric stone-ledger shoulder trim, distinctive brass keyring of small engraved family-name tags looped twice around his right wrist, heavy cuffed stone-grip gauntlets and boots. Game-ready low-poly mesh (6,000-9,000 triangles), single 1024px PBR texture atlas, clean silhouette, no base platform.',
  },
  {
    id: 'calex',
    name: 'Calex',
    squad: 'East Tunnel Squad · Flanker (Earth / Blockchain)',
    filePath: '/public/models/calex.glb',
    targetBudget: '6k–9k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#e8b84b',
    prompt:
      'Stylized anime-painted 3D game character of Calex, cocky grinning agile male Earth Nation tournament fighter in A-pose, tousled dark hair, sleeveless dark charcoal-and-olive street-fighter vest with brass ledger-chain links draped loosely around his neck, wrapped forearms, light athletic runner boots built for flanking dashes. Game-ready low-poly mesh (6,000-9,000 triangles), single 1024px PBR texture atlas, no base platform.',
  },
  {
    id: 'water_veteran',
    name: 'Water Veteran Fighter',
    squad: 'East Tunnel Squad · Bruiser (Water / Nanotech)',
    filePath: '/public/models/water_veteran.glb',
    targetBudget: '6k–9k tris · 1K PBR Atlas · A-Pose Humanoid',
    accentHex: '#38bdf8',
    prompt:
      'Stylized anime-painted 3D game character of a broad-shouldered older Water Nation tournament brawler in A-pose, weathered determined face with short salt-and-pepper hair, deep cobalt and brushed silver reinforced coastal brigandine chestplate, heavy banded knuckle-wrap gauntlets glowing faintly teal at the seams, sturdy sea-leather boots. Game-ready low-poly mesh (6,000-9,000 triangles), single 1024px PBR texture atlas, no base platform.',
  },
];
