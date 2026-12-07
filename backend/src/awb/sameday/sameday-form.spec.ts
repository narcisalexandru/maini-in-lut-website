import { encodeSamedayForm } from './sameday-form';

describe('encodeSamedayForm', () => {
  it('encodes nested recipient and parcel fields', () => {
    const body = encodeSamedayForm({
      pickupPoint: 4,
      awbRecipient: { name: 'Cârlig Oana', phoneNumber: '0720612922' },
      parcels: [{ weight: 0.5, width: 12, length: 12, height: 12 }],
      lockerLastMile: null,
    });
    const params = new URLSearchParams(body);
    expect(params.get('pickupPoint')).toBe('4');
    expect(params.get('awbRecipient[name]')).toBe('Cârlig Oana');
    expect(params.get('parcels[0][weight]')).toBe('0.5');
    expect(params.get('lockerLastMile')).toBeNull();
  });
});
