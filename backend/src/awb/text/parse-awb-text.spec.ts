import { normalizePhone } from './assess-shipment';
import { parseAwbText } from './parse-awb-text';

const SAMPLE = `3.
•Nechifor Anamaria
Suceava, Suceava
•anamariapintilei@yahoo.com
•0741682784
•EASYBOX: Peco Milenium Suceava
4.
Strada Acvilei nr 4 M, Roșu, Ilfov
Cârlig Oana
0720612922
oanamaria.carlig@gmail.com
`;

describe('parseAwbText', () => {
  const rows = parseAwbText(SAMPLE, () => 'row');

  it('keeps Easybox blocked until a unique locker id exists', () => {
    const easybox = rows[0];
    expect(easybox).toMatchObject({
      sourceIndex: 3,
      method: 'EASYBOX',
      recipientName: 'Nechifor Anamaria',
      phone: '0741682784',
      email: 'anamariapintilei@yahoo.com',
      street: '',
      city: 'Suceava',
      county: 'Suceava',
      lockerName: 'Peco Milenium Suceava',
      lockerId: null,
      status: 'review',
    });
    expect(easybox.issues.map((issue) => issue.code)).toEqual(['locker_unmapped']);
  });

  it('reads a county prefixed with județ and keeps the street diacritics', () => {
    const [row] = parseAwbText(
      `1.
Tiugea Andrei
Oradea, județ Bihor, strada Oneștilor 10, bl 29D
tiugeaandrei@gmail.com
0753018775
`,
      () => 'row',
    );
    expect(row).toMatchObject({
      recipientName: 'Tiugea Andrei',
      street: 'strada Oneștilor 10, bl 29D',
      city: 'Oradea',
      county: 'Bihor',
      phone: '0753018775',
      email: 'tiugeaandrei@gmail.com',
      status: 'ready',
      issues: [],
    });
  });

  it('ignores a delivery note that only says the parcel goes to the address', () => {
    const [row] = parseAwbText(
      `1.
Tiugea Andrei
Oradea, județ Bihor, strada Oneștilor 10, bl 29D
tiugeaandrei@gmail.com
0753018775
La adresa transportului
`,
      () => 'row',
    );
    expect(row.unparsedLines).toEqual([]);
    expect(row.status).toBe('ready');
  });

  it('reads labeled name, email, phone, and easybox lines', () => {
    const [row] = parseAwbText(
      `5.
nume: Diaconu Aurelia
adresa de email: diaconu_aurelia@yahoo.com
numar de telefon: 0749882899

easybox: Aleea mizil 56
`,
      () => 'row',
    );
    expect(row).toMatchObject({
      sourceIndex: 5,
      method: 'EASYBOX',
      recipientName: 'Diaconu Aurelia',
      phone: '0749882899',
      email: 'diaconu_aurelia@yahoo.com',
      street: '',
      lockerName: 'Aleea mizil 56',
      unparsedLines: [],
    });
    expect(row.issues.map((issue) => issue.code)).toEqual(['locker_unmapped']);
  });

  it('reads the address example without inventing a street, postal code, or locker', () => {
    const address = rows[1];
    expect(address).toMatchObject({
      sourceIndex: 4,
      method: 'ADDRESS',
      recipientName: 'Cârlig Oana',
      street: 'Strada Acvilei nr 4 M',
      city: 'Roșu',
      county: 'Ilfov',
      phone: '0720612922',
      email: 'oanamaria.carlig@gmail.com',
      postalCode: '',
      lockerId: null,
      status: 'ready',
      issues: [],
    });
  });
});

describe('normalizePhone', () => {
  it.each([
    ['0741 682 784', '0741682784'],
    ['0741.682.784', '0741682784'],
    ['+40 741 682 784', '0741682784'],
    ['0040741682784', '0741682784'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it('rejects a number that is not a Romanian mobile', () => {
    expect(normalizePhone('0210000000')).toBeNull();
  });
});
