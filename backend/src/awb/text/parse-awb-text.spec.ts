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

  it('reads a numbered name on the same line and an address label without a colon', () => {
    const rows = parseAwbText(
      `1.Crina Constantin
adresa Portaresti, sat Sovoaia, 18Borlesti, Neamt
0758787877
crinaconstantin15@icloud.com
2. Ana Stan Muntean
adresa Str Principala, 528Sapanta, Maramures
0754520349
alexandra.stan.1698@gmail.com
6.Alexandra Ungureanu
adresa Drumul Ciorogârla Nr. 173, Vile Belsugului Residence, Vila 17, Casa 17București, București, sector 6
0725459649
ale.dinu.92@gmail.com
`,
      () => 'row',
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      sourceIndex: 1,
      recipientName: 'Crina Constantin',
      phone: '0758787877',
      email: 'crinaconstantin15@icloud.com',
      street: 'Portaresti, sat Sovoaia, nr 18',
      city: 'Borlesti',
      county: 'Neamț',
      unparsedLines: [],
    });
    expect(rows[1]).toMatchObject({
      sourceIndex: 2,
      recipientName: 'Ana Stan Muntean',
      street: 'Str Principala, nr 528',
      city: 'Sapanta',
      county: 'Maramureș',
    });
    expect(rows[2]).toMatchObject({
      sourceIndex: 6,
      recipientName: 'Alexandra Ungureanu',
      street: 'Drumul Ciorogârla Nr. 173, Vile Belsugului Residence, Vila 17, Casa nr 17',
      city: 'Sectorul 6',
      county: 'București',
    });
  });

  it('reads the checkout export where the index, name, and address share lines', () => {
    const rows = parseAwbText(
      `1.Crina Constantin
adresa Portaresti, sat Sovoaia, 18Borlesti, Neamt
0758787877
crinaconstantin15@icloud.com
2. Ana Stan Muntean
adresa Str Principala, 528Sapanta, Maramures
0754520349
alexandra.stan.1698@gmail.com
3.Marilena Stângaciu
adresa Aleea Smaraldului, 5Ploiestiori, Prahova
0734713632
marilenacrisan@gmail.com
4.Ana Maria Bechea
adresa Nicolae Iorga 13, Ciurbesti, Miroslava, Nicolae Iorga 13Iași, Iași
0746888078
anamaria.dariescu@gmail.com
5.Oana Mitu
adresa Strada Avram Iancu Gataia Timis, Nr12Gătaia, Timiș
0762293711
cozacoanarodica@gmail.com
6.Alexandra Ungureanu
adresa Drumul Ciorogârla Nr. 173, Vile Belsugului Residence, Vila 17, Casa 17București, București, sector 6
0725459649
ale.dinu.92@gmail.com
7.Buzila Lidia
adresa Strada Moldovei Nr 4, Strada Moldovei Nr 4Cluj-napoca, Cluj
0754764160
buzilalidia27@gmail.com
8.Valentina Andreea Dragomir
adresa Albastrelelor, 83Zurbaua, Ilfov
0732463307
drgmrvalentina@gmail.com
9.Alesandra Marica
adresa Str. Donath nr. 23, bl. MX3 sc. III et. I ap. 24Cluj-Napoca, Cluj
0726330301
alesandra.marica@gmail.com
10. Andreea Boboc
adresa Strada Principala, Casa 26Bădeana, Vaslui
0742474678
bobocandreea06@gmail.com
11. Ilaria Ghiur
adresa Nucului 27, Nicolae Bălcescu Bacau, 27Bacau, Bacau, sat Nicolae Balcescu
0749673300
ghiurilaria05@gmail.com
`,
      () => 'row',
    );
    expect(rows.map((row) => [row.sourceIndex, row.recipientName, row.city, row.county, row.status])).toEqual([
      [1, 'Crina Constantin', 'Borlesti', 'Neamț', 'ready'],
      [2, 'Ana Stan Muntean', 'Sapanta', 'Maramureș', 'ready'],
      [3, 'Marilena Stângaciu', 'Ploiestiori', 'Prahova', 'ready'],
      [4, 'Ana Maria Bechea', 'Iași', 'Iași', 'ready'],
      [5, 'Oana Mitu', 'Gătaia', 'Timiș', 'ready'],
      [6, 'Alexandra Ungureanu', 'Sectorul 6', 'București', 'ready'],
      [7, 'Buzila Lidia', 'Cluj-napoca', 'Cluj', 'ready'],
      [8, 'Valentina Andreea Dragomir', 'Zurbaua', 'Ilfov', 'ready'],
      [9, 'Alesandra Marica', 'Cluj-Napoca', 'Cluj', 'ready'],
      [10, 'Andreea Boboc', 'Bădeana', 'Vaslui', 'ready'],
      [11, 'Ilaria Ghiur', 'Nicolae Balcescu', 'Bacău', 'ready'],
    ]);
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
