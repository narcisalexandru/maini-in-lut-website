import { AWB_SENDER } from '../config/awb-shipment.defaults';
import { PickupContactView, PickupPointView } from '../awb.types';
import { foldText } from './text-fold';

export type PickupMatch =
  | { ok: true; point: PickupPointView; contact: PickupContactView }
  | { ok: false; code: 'pickup_point_mismatch'; points: PickupPointView[] }
  | {
      ok: false;
      code: 'contact_mismatch';
      point: PickupPointView;
      contacts: PickupContactView[];
    };

export function matchPickupPoint(points: PickupPointView[]): PickupMatch {
  const code = AWB_SENDER.pickupPointCode;
  const alias = foldText(AWB_SENDER.pickupAlias);
  const matches = points.filter((point) => {
    if (String(point.id) === code) {
      return true;
    }
    const foldedAlias = foldText(point.alias);
    return foldedAlias === alias || foldedAlias.includes(code);
  });

  if (matches.length !== 1) {
    return { ok: false, code: 'pickup_point_mismatch', points };
  }

  const point = matches[0];
  const expectedContact = foldText(AWB_SENDER.contactName);
  const contacts = point.contacts.filter((contact) => foldText(contact.name) === expectedContact);
  if (contacts.length !== 1) {
    return { ok: false, code: 'contact_mismatch', point, contacts: point.contacts };
  }

  return { ok: true, point, contact: contacts[0] };
}
