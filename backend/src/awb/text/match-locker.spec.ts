import { matchLocker, LockerRecord } from './match-locker';

const lockers: LockerRecord[] = [
  {
    id: 11,
    name: 'Peco Milenium Suceava',
    city: 'Suceava',
    county: 'Suceava',
    address: 'Str. Milenium 1',
    postalCode: '720011',
    source: 'locker',
  },
  {
    id: 12,
    name: 'Peco Milenium Falticeni',
    city: 'Fălticeni',
    county: 'Suceava',
    address: 'Str. A 2',
    postalCode: '725200',
    source: 'locker',
  },
];

describe('matchLocker', () => {
  it('attaches a locker id only for one clear match', () => {
    const match = matchLocker('Peco Milenium Suceava', lockers);
    expect(match.lockerId).toBe(11);
    expect(match.lockerSource).toBe('locker');
    expect(match.address?.postalCode).toBe('720011');
  });

  it('matches the locker name when the pasted text also contains the street and county', () => {
    const directory: LockerRecord[] = [
      {
        id: 3316,
        name: 'easybox Peco Milenium',
        city: 'Scheia',
        county: 'Suceava',
        address: 'Str. Obcini, Nr. 20',
        postalCode: '727525',
        source: 'locker',
      },
      {
        id: 7105,
        name: 'easybox Unity Real Estate',
        city: 'Visan',
        county: 'Iasi',
        address: 'Str. Sfantul Ilie, Nr. 96A',
        postalCode: '707410',
        source: 'locker',
      },
      {
        id: 5093,
        name: 'easybox Nairobi',
        city: 'Visan',
        county: 'Iasi',
        address: 'Str. Sf. Ilie, nr. 78',
        postalCode: '707410',
        source: 'locker',
      },
    ];

    expect(matchLocker('Peco Milenium Suceava', directory).lockerId).toBe(3316);
    expect(
      matchLocker('Unity Real Estate, str. Sf. Ilie, nr. 96A, Visan, Iasi', directory).lockerId,
    ).toBe(7105);
  });

  it('leaves an ambiguous name unmapped', () => {
    const match = matchLocker('Peco Milenium', lockers);
    expect(match.lockerId).toBeNull();
    expect(match.candidates).toHaveLength(2);
  });

  it('treats the same locker listed twice as one match', () => {
    const duplicated: LockerRecord[] = [
      lockers[0],
      { ...lockers[0], source: 'ooh' },
    ];
    const match = matchLocker('Peco Milenium Suceava', duplicated);
    expect(match.lockerId).toBe(11);
    expect(match.lockerSource).toBe('locker');
  });

  it('does not invent an id when nothing matches', () => {
    const match = matchLocker('Locker inexistent', lockers);
    expect(match.lockerId).toBeNull();
    expect(match.candidates).toHaveLength(0);
  });
});
