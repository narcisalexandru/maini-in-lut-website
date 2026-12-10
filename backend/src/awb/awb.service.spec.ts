import { AwbShipment } from './awb.types';
import { AwbBatchStore } from './awb-batch.store';
import { AwbLabelArchive } from './awb-label.archive';
import { AwbService } from './awb.service';
import { SamedayAwbClient } from './sameday/sameday-awb.client';
import { assessShipment } from './text/assess-shipment';

function shipment(overrides: Partial<AwbShipment> = {}): AwbShipment {
  return assessShipment({
    id: '6d0f6b6e-2c1a-4d4a-9c1e-0b6d5f2a7c31',
    sourceIndex: 4,
    method: 'ADDRESS',
    recipientName: 'Cârlig Oana',
    phone: '0720612922',
    email: 'oanamaria.carlig@gmail.com',
    street: 'Strada Acvilei nr 4 M',
    city: 'Roșu',
    county: 'Ilfov',
    postalCode: '',
    lockerName: '',
    lockerId: null,
    lockerSource: null,
    lockerChecked: false,
    lockerCandidates: [],
    cashOnDelivery: 0,
    insuredValue: 0,
    unparsedLines: [],
    issues: [],
    status: 'review',
    awbNumber: '',
    error: '',
    errorCode: '',
    pdfPath: '',
    ...overrides,
  });
}

describe('AwbService.generate', () => {
  const client = {
    getPickupPoints: jest.fn(),
    getServices: jest.fn(),
    getLockers: jest.fn(),
    findCity: jest.fn(),
    createAwb: jest.fn(),
    downloadLabel: jest.fn(),
  };
  const labels = { save: jest.fn() };
  const service = new AwbService(
    client as unknown as SamedayAwbClient,
    new AwbBatchStore(),
    labels as unknown as AwbLabelArchive,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not call Sameday when the only rows are still in review', async () => {
    const easybox = shipment({
      id: '7c1e0a4b-6d8f-4a2e-9b11-2d4c6e8f0a13',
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
    });

    const result = await service.generate([easybox], [easybox.id]);

    expect(result.blocked).toBeNull();
    expect(result.results[0].status).toBe('review');
    expect(client.getPickupPoints).not.toHaveBeenCalled();
    expect(client.createAwb).not.toHaveBeenCalled();
    expect(client.downloadLabel).not.toHaveBeenCalled();
  });

  it('stops the whole batch when the pickup point code does not match', async () => {
    const ready = shipment();
    client.getPickupPoints.mockResolvedValue([
      {
        id: 1,
        alias: 'Alt punct',
        address: 'Str. Alta 2',
        city: 'Sibiu',
        county: 'Sibiu',
        contacts: [],
      },
    ]);

    const result = await service.generate([ready], [ready.id]);

    expect(result.blocked?.code).toBe('pickup_point_mismatch');
    expect(result.blocked?.pickupPoints).toHaveLength(1);
    expect(result.results[0].status).toBe('ready');
    expect(client.createAwb).not.toHaveBeenCalled();
    expect(client.getServices).not.toHaveBeenCalled();
  });
});
