/** Fixed parcel and sender settings for every AWB in a pasted batch. */
export const AWB_PARCEL = {
  weightKg: 0.5,
  widthCm: 12,
  lengthCm: 12,
  heightCm: 12,
  count: 1,
  /** Sameday package type: 0 parcel, 1 envelope, 2 oversized. */
  packageType: 0,
} as const;

export const AWB_SENDER = {
  companyName: 'Maini în Lut SRL',
  pickupAlias: 'Pickup ONB 54003138',
  pickupPointCode: '54003138',
  street: 'Str. Lungă nr. 3',
  city: 'Cisnădie',
  county: 'Sibiu',
  postalCode: '555300',
  contactName: 'Cazacu Narcis',
  phone: '0771032007',
  email: 'maini.in.lut@gmail.com',
} as const;
