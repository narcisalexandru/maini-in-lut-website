import { IsString, MaxLength } from 'class-validator';

export class ParseAwbDto {
  @IsString()
  @MaxLength(200_000)
  text: string;
}
