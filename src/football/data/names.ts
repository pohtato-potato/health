import { pick } from '../rng';

type NameParts = readonly [readonly string[], readonly string[]];

const names: Readonly<Record<string, NameParts>> = {
  AT: [['Florian', 'Lenz', 'Tilo'], ['Auerling', 'Kernbach', 'Leitner']],
  BE: [['Jarne', 'Lander', 'Matis'], ['De Berck', 'Van Laar', 'Vermeer']],
  CH: [['Elian', 'Noé', 'Silvan'], ['Berglin', 'Lüthi', 'Renggli']],
  CZ: [['Marek', 'Radim', 'Šimon'], ['Beneš', 'Kovář', 'Vejnar']],
  DE: [['Hannes', 'Jannik', 'Levin'], ['Falkert', 'Lindau', 'Rothner']],
  DK: [['Asger', 'Mikkel', 'Søren'], ['Bjerre', 'Haldsen', 'Vester']],
  EN: [['Alden', 'Ellis', 'Rowan'], ['Bramwick', 'Dunsmere', 'Holling']],
  ES: [['Iago', 'Mateo', 'Saúl'], ['Almar', 'Monteiro', 'Valdoso']],
  FR: [['Bastien', 'Éloi', 'Rémi'], ['Belcourt', 'Darnel', 'Montève']],
  GR: [['Kostas', 'Nikos', 'Petros'], ['Asteridis', 'Laskos', 'Mavrelis']],
  HR: [['Dario', 'Lovro', 'Niko'], ['Bralić', 'Klarić', 'Vukelić']],
  HU: [['Ákos', 'Bálint', 'Levente'], ['Berek', 'Fenyves', 'Kormos']],
  IT: [['Dario', 'Elio', 'Loris'], ['Bellardi', 'Fontieri', 'Merlano']],
  NL: [['Bram', 'Jelle', 'Tijn'], ['Berkhout', 'Van Daal', 'Velders']],
  NO: [['Eirik', 'Sindre', 'Trym'], ['Dalen', 'Fjellby', 'Ravnås']],
  PL: [['Iwo', 'Marek', 'Olek'], ['Borowski', 'Lisek', 'Zaleski']],
  PT: [['Afonso', 'Dinis', 'Rui'], ['Alvarim', 'Loureiro', 'Valeira']],
  RS: [['Ilija', 'Miloš', 'Vuk'], ['Drenić', 'Kostić', 'Savelić']],
  SC: [['Angus', 'Arran', 'Iain'], ['Drumlin', 'Kerrick', 'MacLorne']],
  TR: [['Arda', 'Eren', 'Kerem'], ['Akveren', 'Demiralp', 'Gündüz']],
  UA: [['Bohdan', 'Lev', 'Taras'], ['Berezko', 'Holub', 'Yavorenko']],
  WA: [['Aled', 'Emrys', 'Iestyn'], ['Brynell', 'Llewelyn', 'Penwyn']],
};

const generic: NameParts = [['Adren', 'Ilan', 'Miro'], ['Corven', 'Delmar', 'Varen']];

export function inventedName(nation: string, r: () => number): string {
  const [first, last] = Object.hasOwn(names, nation) ? names[nation] : generic;
  return `${pick(r, first)} ${pick(r, last)}`;
}
