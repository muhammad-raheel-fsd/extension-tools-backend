import { IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UploadDocumentDto {
  @ApiPropertyOptional({
    description: 'Custom title for the document',
    example: 'Company Policy Manual',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({
    description: 'Document description or notes',
    example: 'Updated policies for 2024',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class DocumentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  filename: string;

  @ApiProperty()
  originalName: string;

  @ApiProperty()
  size: number;

  @ApiProperty()
  status: 'pending' | 'processing' | 'completed' | 'failed';

  @ApiProperty()
  chunksCount: number;

  @ApiProperty()
  createdAt: Date;
}
