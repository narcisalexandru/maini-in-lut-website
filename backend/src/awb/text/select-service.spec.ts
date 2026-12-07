import { ServiceView } from '../awb.types';
import { selectService } from './select-service';

function service(overrides: Partial<ServiceView>): ServiceView {
  return {
    id: 1,
    name: '24H',
    code: '24H',
    deliveryTypeName: 'Home delivery',
    isDefault: false,
    ...overrides,
  };
}

const home = service({ id: 7, name: '24H', code: '24', deliveryTypeName: 'NextDay' });
const lockerNextDay = service({
  id: 15,
  name: 'Locker NextDay',
  code: 'LN',
  deliveryTypeName: 'NextDay',
});

describe('selectService', () => {
  it('uses Locker NextDay for an easybox and 24H for an address', () => {
    const account = [
      home,
      lockerNextDay,
      service({ id: 22, name: 'Colet la schimb', code: 'CS' }),
      service({ id: 24, name: 'Locker Retur', code: 'LR', deliveryTypeName: 'NextDay' }),
      service({ id: 28, name: 'Crossborder HD 24H', code: 'XB' }),
      service({ id: 49, name: 'Home to Locker', code: 'LE', deliveryTypeName: 'NextDay' }),
      service({ id: 53, name: 'C2C Locker NextDay', code: 'HL', deliveryTypeName: 'NextDay' }),
      service({ id: 54, name: 'C2C 24H', code: 'HH' }),
      service({ id: 57, name: 'Pudo Nextday', code: 'PP', deliveryTypeName: 'NextDay' }),
      service({ id: 61, name: 'Home to Pudo', code: 'HP', deliveryTypeName: 'NextDay' }),
    ];
    expect(selectService(account, 'EASYBOX')).toEqual({ ok: true, service: lockerNextDay });
    expect(selectService(account, 'ADDRESS')).toEqual({ ok: true, service: home });
  });

  it('refuses to guess between two Locker NextDay services', () => {
    const other = service({ id: 16, name: 'Locker NextDay', code: 'LN', deliveryTypeName: 'NextDay' });
    expect(selectService([lockerNextDay, other], 'EASYBOX').ok).toBe(false);
  });

  it('refuses to guess between two standard 24H services', () => {
    const other = service({ id: 8, name: '24H', code: '24', deliveryTypeName: 'NextDay' });
    expect(selectService([home, other], 'ADDRESS').ok).toBe(false);
  });
});
