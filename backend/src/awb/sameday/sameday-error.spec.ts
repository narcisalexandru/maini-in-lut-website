import { samedayErrorMessage } from './sameday-awb.client';

describe('samedayErrorMessage', () => {
  it('shows the field error underneath Validation Failed', () => {
    const message = samedayErrorMessage(
      {
        message: 'Validation Failed',
        errors: {
          children: {
            county: { errors: ['Valoarea selectată este invalidă.'] },
          },
        },
      },
      400,
    );
    expect(message).toBe('county: Valoarea selectată este invalidă.');
  });
});
