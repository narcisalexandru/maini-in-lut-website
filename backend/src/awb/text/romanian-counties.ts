import { foldText } from './text-fold';

export const ROMANIAN_COUNTIES = [
  'Alba',
  'Arad',
  'Argeș',
  'Bacău',
  'Bihor',
  'Bistrița-Năsăud',
  'Botoșani',
  'Brașov',
  'Brăila',
  'București',
  'Buzău',
  'Caraș-Severin',
  'Călărași',
  'Cluj',
  'Constanța',
  'Covasna',
  'Dâmbovița',
  'Dolj',
  'Galați',
  'Giurgiu',
  'Gorj',
  'Harghita',
  'Hunedoara',
  'Ialomița',
  'Iași',
  'Ilfov',
  'Maramureș',
  'Mehedinți',
  'Mureș',
  'Neamț',
  'Olt',
  'Prahova',
  'Satu Mare',
  'Sălaj',
  'Sibiu',
  'Suceava',
  'Teleorman',
  'Timiș',
  'Tulcea',
  'Vaslui',
  'Vâlcea',
  'Vrancea',
] as const;

export type CountyMatch =
  | { status: 'empty' }
  | { status: 'none' }
  | { status: 'ambiguous' }
  | { status: 'match'; name: string };

export function matchCountyExact(value: string): CountyMatch {
  const folded = foldText(value);
  if (!folded) {
    return { status: 'empty' };
  }
  const exact = ROMANIAN_COUNTIES.filter((county) => foldText(county) === folded);
  if (exact.length === 1) {
    return { status: 'match', name: exact[0] };
  }
  return { status: 'none' };
}

export function matchCounty(value: string): CountyMatch {
  const exact = matchCountyExact(value);
  if (exact.status !== 'none') {
    return exact;
  }
  const folded = foldText(value);

  const partial = ROMANIAN_COUNTIES.filter((county) => {
    const name = foldText(county);
    return name.includes(folded) || folded.includes(name);
  });
  if (partial.length >= 1) {
    return { status: 'ambiguous' };
  }

  return { status: 'none' };
}
