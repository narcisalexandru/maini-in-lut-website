import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { ShipmentListDto } from './awb-shipment.dto';

export class GenerateAwbDto extends ShipmentListDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  selectedIds: string[];
}
