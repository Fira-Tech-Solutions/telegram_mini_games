import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join } from 'path';

export interface UploadedScreenshotResult {
  url: string;
  filename: string;
  originalName: string;
  size: number;
}

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly s3Client: S3Client | null = null;
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly publicBaseUrl: string;

  constructor(private config: ConfigService) {
    this.endpoint = this.config.get<string>('S3_ENDPOINT') || '';
    this.bucket = this.config.get<string>('S3_BUCKET') || '';
    const region = this.config.get<string>('S3_REGION') || 'auto';
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID') || '';
    const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY') || '';
    this.publicBaseUrl = (this.config.get<string>('S3_PUBLIC_BASE_URL') || '').replace(/\/+$/, '');

    if (this.bucket && accessKeyId && secretAccessKey) {
      this.s3Client = new S3Client({
        region,
        ...(this.endpoint ? { endpoint: this.endpoint, forcePathStyle: true } : {}),
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
      this.logger.log(`S3 uploads enabled (bucket: ${this.bucket})`);
    } else {
      this.logger.warn('S3 credentials not configured; local upload fallback enabled for non-production');
    }
  }

  async saveScreenshot(file: Express.Multer.File): Promise<UploadedScreenshotResult> {
    const ext = extname(file.originalname || '').toLowerCase() || '.jpg';
    const uniqueName = `${randomUUID()}${ext}`;

    if (this.s3Client) {
      const key = `uploads/${uniqueName}`;
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype || 'application/octet-stream',
        }),
      );

      const url = this.publicBaseUrl
        ? `${this.publicBaseUrl}/${key}`
        : this.endpoint
          ? `${this.endpoint.replace(/\/+$/, '')}/${this.bucket}/${key}`
          : `https://${this.bucket}.s3.amazonaws.com/${key}`;

      return {
        url,
        filename: uniqueName,
        originalName: file.originalname,
        size: file.size,
      };
    }

    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException(
        'Object storage is not configured in production',
      );
    }

    const uploadsDir = join(__dirname, '..', '..', 'uploads');
    await mkdir(uploadsDir, { recursive: true });
    await writeFile(join(uploadsDir, uniqueName), file.buffer);

    return {
      url: `/uploads/${uniqueName}`,
      filename: uniqueName,
      originalName: file.originalname,
      size: file.size,
    };
  }
}
