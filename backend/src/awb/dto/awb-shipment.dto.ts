import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AwbMethod, LockerSource } from '../awb.types';

export class LockerCandidateDto {
  @IsInt()
  @Min(1)
  id: number;

  @IsString()
  @MaxLength(200)
  name: string;

  @IsString()
  @MaxLength(120)
  city: string;

  @IsString()
  @MaxLength(120)
  county: string;

  @IsIn(['locker', 'ooh'])
  source: LockerSource;
}

export class AwbShipmentDto {
  @IsUUID('4')
  id: string;

  @IsInt()
  @Min(0)
  sourceIndex: number;

  @IsIn(['EASYBOX', 'ADDRESS'])
  method: AwbMethod;

  @IsString()
  @MaxLength(150)
  recipientName: string;

  @IsString()
  @MaxLength(30)
  phone: string;

  @IsString()
  @MaxLength(200)
  email: string;

  @IsString()
  @MaxLength(300)
  street: string;

  @IsString()
  @MaxLength(120)
  city: string;

  @IsString()
  @MaxLength(120)
  county: string;

  @IsString()
  @MaxLength(20)
  postalCode: string;

  @IsString()
  @MaxLength(200)
  lockerName: string;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt()
  @Min(1)
  lockerId: number | null;

  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsIn(['locker', 'ooh'])
  lockerSource: LockerSource | null;

  @IsBoolean()
  lockerChecked: boolean;

  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => LockerCandidateDto)
  lockerCandidates: LockerCandidateDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  cashOnDelivery?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  insuredValue?: number;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  unparsedLines: string[];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  awbNumber?: string;
}

export class ShipmentListDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AwbShipmentDto)
  shipments: AwbShipmentDto[];
}
