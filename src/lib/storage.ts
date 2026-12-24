import "server-only";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";

/** Cloudflare R2, through its S3-compatible API. The bucket is private. */
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;

/** Without R2 keys the app still imports files, but keeps no originals and takes no images. */
export const isStorageEnabled = Boolean(
  R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET,
);

let client: S3Client | undefined;

function r2() {
  if (!isStorageEnabled) throw new Error("Cloudflare R2 is not configured.");
  return (client ??= new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY! },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}

export async function putFile(key: string, body: Uint8Array, contentType: string) {
  await r2().send(
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: body, ContentType: contentType }),
  );
}

const hasStatus = (error: unknown, status: number) =>
  error instanceof S3ServiceException && error.$metadata.httpStatusCode === status;

/** Writes a file that never changes. If it is already there, for example from a
 * retry, the first copy stays. */
export async function putFileOnce(key: string, body: Uint8Array, contentType: string) {
  try {
    await r2().send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        IfNoneMatch: "*",
      }),
    );
  } catch (error) {
    if (!hasStatus(error, 412)) throw error;
  }
}

export async function getFile(key: string) {
  const result = await r2().send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  if (!result.Body) throw new Error(`R2 returned no body for ${key}`);
  return result.Body.transformToByteArray();
}

/** Like getFile, with the type it was stored as. Null when there is no such file. */
export async function findFile(key: string) {
  try {
    const result = await r2().send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    if (!result.Body) return null;
    return { bytes: await result.Body.transformToByteArray(), contentType: result.ContentType };
  } catch (error) {
    if (hasStatus(error, 404)) return null;
    throw error;
  }
}

/** Resolves to false when there is nothing to copy. */
export async function copyFile(from: string, to: string) {
  try {
    await r2().send(
      new CopyObjectCommand({ Bucket: R2_BUCKET, CopySource: `${R2_BUCKET}/${from}`, Key: to }),
    );
    return true;
  } catch (error) {
    if (hasStatus(error, 404)) return false;
    throw error;
  }
}

/** Deletes every file whose key starts with this folder. */
export async function deleteFolder(folder: string) {
  let next: string | undefined;
  do {
    const page = await r2().send(
      new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: `${folder}/`, ContinuationToken: next }),
    );
    await Promise.all((page.Contents ?? []).map(({ Key }) => (Key ? deleteFile(Key) : null)));
    next = page.NextContinuationToken;
  } while (next);
}

export async function deleteFile(key: string) {
  await r2().send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }));
}
