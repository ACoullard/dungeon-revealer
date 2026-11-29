import * as fs from "fs-extra";
import { join } from "path";
import * as db from "./token-image-db";
import * as auth from "./auth";

type Dependencies = db.Dependencies & auth.SessionDependency;

export const TokenImageModel = db.TokenImageModel;
export type TokenImageType = db.TokenImageType;

export const isTypeOfTokenImage = (value: unknown): value is TokenImageType =>
  TokenImageModel.safeParse(value).success;

export const getTokenImageById = (deps: Dependencies, id: number) => {
  auth.requireAuth(deps);
  return db.getTokenById(deps, id);
};

type TokenImageUploadRegisterRecord = {
  sha256: string;
  fileExtension: string;
  createdAt: Date;
};

export type TokenImageUploadRegister = Map<
  string,
  TokenImageUploadRegisterRecord
>;

type TokenImageUploadRegisterDependency = {
  tokenImageUploadRegister: TokenImageUploadRegister;
  publicUrl: string;
  fileStoragePath: string;
};

export const createTokenImageUploadRegister = (): TokenImageUploadRegister =>
  new Map();

export type RequestTokenImageUploadDuplicate = {
  type: "Duplicate";
  tokenImage: db.TokenImageType;
};

export type RequestTokenImageUploadUrl = {
  type: "Url";
  uploadUrl: string;
};

export type RequestTokenImageUploadResult =
  RequestTokenImageUploadDuplicate | RequestTokenImageUploadUrl;

const createTokenImageUploadRequestUrl = (
  deps: TokenImageUploadRegisterDependency,
  params: { sha256: string; extension: string },
) => {
  if (!deps.tokenImageUploadRegister.has(params.sha256)) {
    deps.tokenImageUploadRegister.set(params.sha256, {
      sha256: params.sha256,
      fileExtension: params.extension,
      createdAt: new Date(),
    });
  }
  return `${deps.publicUrl}/files/token-image/${params.sha256}.${params.extension}`;
};

export const requestTokenImageUpload = async (
  deps: Dependencies & TokenImageUploadRegisterDependency,
  params: { sha256: string; extension: string },
): Promise<RequestTokenImageUploadResult> => {
  auth.requireAdmin(deps);
  const tokenImage = await db.getTokenImageBySHA256(deps, params.sha256);
  if (tokenImage) {
    return { type: "Duplicate", tokenImage };
  }
  return {
    type: "Url",
    uploadUrl: createTokenImageUploadRequestUrl(deps, params),
  };
};

export type CreateTokenImageSuccess = {
  type: "Success";
  tokenImageId: number;
};

export type CreateTokenImageFailure = {
  type: "Failure";
};

export type CreateTokenImageResult =
  CreateTokenImageSuccess | CreateTokenImageFailure;

export const createTokenImage = async (
  deps: Dependencies & TokenImageUploadRegisterDependency,
  params: { title: string; sha256: string; sourceSha256: string | null },
): Promise<CreateTokenImageResult> => {
  auth.requireAdmin(deps);
  const record = deps.tokenImageUploadRegister.get(params.sha256);
  if (!record) {
    return { type: "Failure" };
  }
  const exists = await fs.pathExists(
    join(
      deps.fileStoragePath,
      "token-image",
      `${record.sha256}.${record.fileExtension}`,
    ),
  );
  if (!exists) {
    return { type: "Failure" };
  }
  const tokenImageId = await db.createTokenImage(deps, {
    title: params.title,
    sha256: params.sha256,
    sourceSha256: params.sourceSha256,
    fileExtension: record.fileExtension,
  });
  return { type: "Success", tokenImageId };
};

export const getPaginatedTokenImages = (
  deps: Dependencies,
  params: db.GetPaginatedTokenImagesParameter,
) => {
  auth.requireAdmin(deps);
  return db.getPaginatedTokenImages(deps, params);
};
