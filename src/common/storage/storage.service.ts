import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger } from '@nestjs/common';
import { getAppConfig } from '../../config/env.config';

export type StorageVisibility = 'private' | 'public';

export interface StorageObjectMetadata {
  key: string;
  bucket: string;
  contentType: string;
  sizeBytes: number;
  provider: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client | null = null;

  resolveBucket(visibility: StorageVisibility): string {
    const cfg = getAppConfig();
    return visibility === 'public'
      ? cfg.storageBucketPublic || cfg.storageBucketPrivate
      : cfg.storageBucketPrivate;
  }

  private getS3Client(): S3Client | null {
    if (this.s3Client) {
      return this.s3Client;
    }

    const cfg = getAppConfig();
    if (
      cfg.storageProvider === 'stub' ||
      (!cfg.storageBucketPrivate && !cfg.storageBucketPublic) ||
      !cfg.storageAccessKey ||
      !cfg.storageSecretKey
    ) {
      return null;
    }

    this.s3Client = new S3Client({
      region: cfg.storageRegion || 'auto',
      endpoint: cfg.storageEndpoint || undefined,
      credentials: {
        accessKeyId: cfg.storageAccessKey,
        secretAccessKey: cfg.storageSecretKey,
      },
      forcePathStyle: cfg.storageProvider === 'r2',
    });

    return this.s3Client;
  }

  async uploadBuffer(
    key: string,
    buffer: Buffer,
    contentType: string,
    visibility: StorageVisibility = 'private',
  ): Promise<StorageObjectMetadata> {
    const cfg = getAppConfig();
    const bucket = this.resolveBucket(visibility);
    const client = this.getS3Client();

    if (!client || !bucket) {
      this.logger.debug(
        `Stub storage upload for key=${key} (${buffer.length} bytes)`,
      );
      return {
        key,
        bucket: bucket || 'stub',
        contentType,
        sizeBytes: buffer.length,
        provider: 'stub',
      };
    }

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );

    return {
      key,
      bucket,
      contentType,
      sizeBytes: buffer.length,
      provider: cfg.storageProvider,
    };
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    visibility: StorageVisibility = 'private',
    expiresInSeconds = 300,
  ): Promise<{ uploadUrl: string; bucket: string }> {
    const bucket = this.resolveBucket(visibility);
    const client = this.getS3Client();

    if (!client || !bucket) {
      return {
        uploadUrl: `stub://upload/${encodeURIComponent(key)}`,
        bucket: bucket || 'stub',
      };
    }

    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn: expiresInSeconds },
    );
    return { uploadUrl, bucket };
  }

  async getSignedDownloadUrl(
    key: string,
    visibility: StorageVisibility = 'private',
    expiresInSeconds = 900,
  ): Promise<string> {
    const bucket = this.resolveBucket(visibility);
    const client = this.getS3Client();

    if (!client || !bucket) {
      return `stub://storage/${encodeURIComponent(key)}`;
    }

    return getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
      { expiresIn: expiresInSeconds },
    );
  }

  async deleteObject(
    key: string,
    visibility: StorageVisibility = 'private',
  ): Promise<void> {
    const bucket = this.resolveBucket(visibility);
    const client = this.getS3Client();

    if (!client || !bucket) {
      this.logger.debug(`Stub storage delete for key=${key}`);
      return;
    }

    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  }
}
