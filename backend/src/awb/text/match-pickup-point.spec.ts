import { AWB_SENDER } from '../config/awb-shipment.defaults';
import { PickupPointView } from '../awb.types';
import { matchPickupPoint } from './match-pickup-point';

function point(overrides: Partial<PickupPointView> = {}): PickupPointView {
  return {
    id: 9,
    alias: 'Depozit',
    address: 'Alta strada',
    city: 'Sibiu',
    county: 'Sibiu',
    contacts: [{ id: 3, name: 'Altcineva', phone: '0700000000' }],
    ...overrides,
  };
}

describe('matchPickupPoint', () => {
  it('uses the pickup point whose alias contains 54003138 and the named contact', () => {
    const match = matchPickupPoint([
      point(),
      point({
        id: 44,
        alias: AWB_SENDER.pickupAlias,
        contacts: [{ id: 8, name: AWB_SENDER.contactName, phone: AWB_SENDER.phone }],
      }),
    ]);
    expect(match.ok).toBe(true);
    if (match.ok) {
      expect(match.point.id).toBe(44);
      expect(match.contact.id).toBe(8);
    }
  });

  it('stops and returns every point when the code does not correspond', () => {
    const available = [point({ id: 1 }), point({ id: 2, alias: 'Showroom' })];
    const match = matchPickupPoint(available);
    expect(match).toEqual({ ok: false, code: 'pickup_point_mismatch', points: available });
  });

  it('does not fall back to another contact on the matched point', () => {
    const matched = point({
      id: Number(AWB_SENDER.pickupPointCode),
      alias: 'Sediu',
      contacts: [{ id: 5, name: 'Altcineva', phone: '0700000000' }],
    });
    const match = matchPickupPoint([matched, point()]);
    expect(match.ok).toBe(false);
    if (!match.ok && match.code === 'contact_mismatch') {
      expect(match.contacts).toEqual(matched.contacts);
    }
  });
});
