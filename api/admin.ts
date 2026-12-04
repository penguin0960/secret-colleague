import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { gameSessions, photos, players } from "../db/schema";
import { regionSchema } from "../contracts/types";
import { normalizeName } from "./game";
import { storage, StorageError } from "./lib/storage";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";

// Смените пароль здесь перед публикацией приложения.
const ADMIN_PASSWORD = "admin123";
const ADMIN_COOKIE = "winter_admin";
// Предпросмотр может быть встроен в страницу Kimi: Partitioned сохраняет
// admin-cookie в таком iframe, а Secure обязателен для SameSite=None и CHIPS.
const ADMIN_COOKIE_OPTIONS = "HttpOnly; Path=/; SameSite=None; Secure; Partitioned";
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function sign(payload: string) {
  return createHmac("sha256", `winter-admin:${ADMIN_PASSWORD}`).update(payload).digest("base64url");
}

function isAdminRequest(req: Request) {
  const cookies = req.headers.get("cookie") ?? "";
  const token = cookies
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE}=`))
    ?.slice(ADMIN_COOKIE.length + 1);
  if (!token) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: number };
    return typeof data.exp === "number" && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

const adminProcedure = publicQuery.use(({ ctx, next }) => {
  if (!isAdminRequest(ctx.req)) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Сессия администратора истекла. Войдите снова." });
  }
  return next();
});

const nameSchema = z
  .string()
  .trim()
  .min(2, "Введите имя и фамилию")
  .max(120)
  .transform((value) => value.replace(/[\s\u00a0]+/g, " "));

function storageMessage(error: unknown) {
  if (!(error instanceof StorageError)) return "Не удалось сохранить фотографию. Попробуйте ещё раз.";
  const messages: Partial<Record<StorageError["code"], string>> = {
    STORAGE_NOT_PROVISIONED: "Хранилище пока недоступно. Откройте или опубликуйте сайт ещё раз и повторите.",
    STORAGE_QUOTA_EXCEEDED: "Квота хранилища исчерпана. Удалите старые файлы или увеличьте квоту.",
    STORAGE_REVIEW_REJECTED: "Изображение не прошло проверку содержимого.",
    STORAGE_FILE_TOO_LARGE: "Файл слишком большой. Максимальный размер — 10 МБ.",
    STORAGE_RATE_LIMITED: "Слишком много загрузок подряд. Подождите немного и повторите.",
  };
  return messages[error.code] ?? "Ошибка файлового хранилища. Попробуйте ещё раз.";
}

async function signPhotoUrls(rows: { fileKey: string }[]) {
  const urls = new Map<string, string>();
  for (let offset = 0; offset < rows.length; offset += 100) {
    const chunk = rows.slice(offset, offset + 100);
    const result = await storage.getPresignedUrls({ keys: chunk.map((row) => row.fileKey) });
    result.urls.forEach((item) => urls.set(item.key, item.url));
  }
  return urls;
}

export const adminRouter = createRouter({
  session: publicQuery.query(({ ctx }) => ({ authenticated: isAdminRequest(ctx.req) })),

  login: publicQuery.input(z.object({ password: z.string().min(1).max(100) })).mutation(({ ctx, input }) => {
    const provided = Buffer.from(input.password);
    const expected = Buffer.from(ADMIN_PASSWORD);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Неверный пароль" });
    }
    const payload = Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS }),
    ).toString("base64url");
    ctx.resHeaders.append(
      "Set-Cookie",
      `${ADMIN_COOKIE}=${payload}.${sign(payload)}; ${ADMIN_COOKIE_OPTIONS}; Max-Age=${SESSION_SECONDS}`,
    );
    return { authenticated: true };
  }),

  logout: publicQuery.mutation(({ ctx }) => {
    ctx.resHeaders.append("Set-Cookie", `${ADMIN_COOKIE}=; ${ADMIN_COOKIE_OPTIONS}; Max-Age=0`);
    return { authenticated: false };
  }),

  photos: adminProcedure.query(async () => {
    const rows = await getDb().select().from(photos).orderBy(desc(photos.createdAt));
    const urls = await signPhotoUrls(rows);
    return rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      region: row.region,
      size: row.size,
      createdAt: row.createdAt,
      url: urls.get(row.fileKey) ?? null,
    }));
  }),

  upload: adminProcedure
    .input(
      z.object({
        fullName: nameSchema,
        region: regionSchema,
        fileName: z.string().min(1).max(255),
        contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        contentBase64: z.string().min(1).max(14_000_000),
      }),
    )
    .mutation(async ({ input }) => {
      const existing = await getDb().select({ id: photos.id }).from(photos);
      if (existing.length >= 200) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Можно загрузить не более 200 фотографий" });
      }
      const bytes = Buffer.from(input.contentBase64, "base64");
      if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) {
        throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Размер изображения — от 1 байта до 10 МБ" });
      }
      const extension = input.contentType === "image/png" ? "png" : input.contentType === "image/webp" ? "webp" : "jpg";
      let saved: Awaited<ReturnType<typeof storage.uploadFile>>;
      try {
        saved = await storage.uploadFile({
          fileContent: bytes,
          fileName: `employees/${input.region}/${randomUUID()}.${extension}`,
          contentType: input.contentType,
        });
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: storageMessage(error) });
      }
      try {
        const [{ id }] = await getDb()
          .insert(photos)
          .values({
            fullName: input.fullName,
            normalizedName: normalizeName(input.fullName),
            region: input.region,
            fileKey: saved.key,
            contentType: saved.contentType,
            size: saved.size,
          })
          .$returningId();
        return { id, key: saved.key };
      } catch (error) {
        await storage.deleteFile({ fileKey: saved.key });
        throw error;
      }
    }),

  updatePhotoRegion: adminProcedure
    .input(z.object({ id: z.number().int().positive(), region: regionSchema }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const existing = await db.query.photos.findFirst({ where: eq(photos.id, input.id) });
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Фотография не найдена" });
      await db.update(photos).set({ region: input.region }).where(eq(photos.id, input.id));
      return { id: input.id, region: input.region };
    }),

  deletePhotos: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) }))
    .mutation(async ({ input }) => {
      const ids = [...new Set(input.ids)];
      const rows = await getDb().select().from(photos).where(inArray(photos.id, ids));
      if (rows.length === 0) return { deleted: 0 };
      const deletedKeys = new Set<string>();
      for (let offset = 0; offset < rows.length; offset += 100) {
        const result = await storage.deleteFiles({ fileKeys: rows.slice(offset, offset + 100).map((row) => row.fileKey) });
        result.deleted.forEach((key) => deletedKeys.add(key));
      }
      const deletedIds = rows.filter((row) => deletedKeys.has(row.fileKey)).map((row) => row.id);
      if (deletedIds.length) await getDb().delete(photos).where(inArray(photos.id, deletedIds));
      return { deleted: deletedIds.length };
    }),

  results: adminProcedure.query(async () => {
    return getDb()
      .select({
        id: gameSessions.id,
        playerName: players.displayName,
        status: gameSessions.status,
        snowflakes: gameSessions.snowflakes,
        pinecones: gameSessions.pinecones,
        total: gameSessions.currentIndex,
        region: gameSessions.region,
        startedAt: gameSessions.startedAt,
        completedAt: gameSessions.completedAt,
      })
      .from(gameSessions)
      .innerJoin(players, eq(players.id, gameSessions.playerId))
      .orderBy(desc(gameSessions.startedAt));
  }),

  deleteResults: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(500) }))
    .mutation(async ({ input }) => {
      const ids = [...new Set(input.ids)];
      await getDb().delete(gameSessions).where(inArray(gameSessions.id, ids));
      return { deleted: ids.length };
    }),
});
