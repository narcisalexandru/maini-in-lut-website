import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Matches } from 'class-validator';

export class CombineAwbLabelsDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9-]{3,40}$/, { each: true })
  awbNumbers: string[];
}
