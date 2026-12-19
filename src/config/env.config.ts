export interface AppConfig {
  port: number;
  webOrigin: string;
  adminOrigin: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  storageProvider: string;
  storageBucketPrivate: string;
  storageBucketPublic: string;
  storageRegion: string;
  storageEndpoint: string;
  storageAccessKey: string;
  storageSecretKey: string;
}

export function getAppConfig(): AppConfig {
  return {
    port: Number(process.env.API_PORT || 4000),
    webOrigin: process.env.WEB_ORIGIN || 'http://localhost:3000',
    adminOrigin: process.env.ADMIN_ORIGIN || 'http://localhost:3001',
    jwtAccessSecret:
      process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-replace-me',
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-replace-me',
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    storageProvider: process.env.STORAGE_PROVIDER || 'stub',
    storageBucketPrivate:
      process.env.STORAGE_BUCKET_PRIVATE || process.env.STORAGE_BUCKET || '',
    storageBucketPublic: process.env.STORAGE_BUCKET_PUBLIC || '',
    storageRegion: process.env.STORAGE_REGION || 'auto',
    storageEndpoint: process.env.STORAGE_ENDPOINT || '',
    storageAccessKey: process.env.STORAGE_ACCESS_KEY || '',
    storageSecretKey: process.env.STORAGE_SECRET_KEY || '',
  };
}
