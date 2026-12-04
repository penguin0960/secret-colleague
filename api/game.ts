import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { answers, gameSessions, photos, players } from "../db/schema";
import { regionSchema } from "../contracts/types";
import { storage } from "./lib/storage";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Введите имя и фамилию")
  .max(120, "Имя должно быть короче 120 символов")
  .transform((value) => value.replace(/[\s\u00a0]+/g, " "));

const tokenSchema = z.string().uuid();

export function normalizeName(value: string) {
  return value.trim().replace(/[\s\u00a0]+/g, " ").toLocaleLowerCase("ru-RU");
}

function normalizeForAnswerMatch(value: string) {
  return normalizeName(value)
    .normalize("NFC")
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function editDistance(left: string, right: string) {
  const distance = Array.from({ length: left.length + 1 }, (_, row) =>
    Array.from({ length: right.length + 1 }, (_, column) => (row === 0 ? column : column === 0 ? row : 0)),
  );

  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      distance[row][column] = Math.min(
        distance[row - 1][column] + 1,
        distance[row][column - 1] + 1,
        distance[row - 1][column - 1] + substitutionCost,
      );
      if (
        row > 1 &&
        column > 1 &&
        left[row - 1] === right[column - 2] &&
        left[row - 2] === right[column - 1]
      ) {
        distance[row][column] = Math.min(distance[row][column], distance[row - 2][column - 2] + substitutionCost);
      }
    }
  }

  return distance[left.length][right.length];
}

function surnameDistanceLimit(surname: string) {
  if (surname.length >= 8) return 2;
  if (surname.length >= 4) return 1;
  return 0;
}

export function isSurnameMatch(answer: string, expectedFullName: string) {
  const expectedWords = expectedFullName.trim().split(/[\s\u00a0]+/).filter(Boolean);
  const expectedSurname = expectedWords.at(-1) ?? expectedFullName;
  const surnameVariants = normalizeForAnswerMatch(expectedSurname).split(" ").filter(Boolean);
  const answerVariants = normalizeForAnswerMatch(answer).split(" ").filter(Boolean);

  return surnameVariants.some((surname) =>
    answerVariants.some(
      (variant) =>
        variant.length >= 2 &&
        Math.abs(variant.length - surname.length) <= surnameDistanceLimit(surname) &&
        editDistance(variant, surname) <= surnameDistanceLimit(surname),
    ),
  );
}

async function getLeaderboard() {
  return getDb()
    .select({
      id: gameSessions.id,
      playerName: players.displayName,
      snowflakes: gameSessions.snowflakes,
      pinecones: gameSessions.pinecones,
      total: gameSessions.currentIndex,
      region: gameSessions.region,
      startedAt: gameSessions.startedAt,
      completedAt: gameSessions.completedAt,
    })
    .from(gameSessions)
    .innerJoin(players, eq(players.id, gameSessions.playerId))
    .where(eq(gameSessions.status, "completed"))
    .orderBy(desc(gameSessions.snowflakes), asc(gameSessions.pinecones), asc(gameSessions.completedAt));
}

async function getSessionState(token: string) {
  const db = getDb();
  const session = await db.query.gameSessions.findFirst({ where: eq(gameSessions.token, token) });
  if (!session) return null;
  const player = await db.query.players.findFirst({ where: eq(players.id, session.playerId) });
  if (!player) return null;

  if (session.status === "in_progress" && !session.region) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Этот раунд создан до появления регионов. Начните новую игру и выберите регион.",
    });
  }
  const photoRows = session.region
    ? await db.select().from(photos).where(eq(photos.region, session.region))
    : [];
  const photoMap = new Map(photoRows.map((photo) => [photo.id, photo]));
  const order = Array.isArray(session.photoOrder) ? session.photoOrder : [];
  let currentIndex = session.currentIndex;
  while (currentIndex < order.length && !photoMap.has(order[currentIndex])) currentIndex += 1;

  if (currentIndex !== session.currentIndex) {
    await db.update(gameSessions).set({ currentIndex }).where(eq(gameSessions.id, session.id));
  }

  if (currentIndex >= order.length) {
    const completedAt = session.completedAt ?? new Date();
    if (session.status !== "completed") {
      await db
        .update(gameSessions)
        .set({ status: "completed", currentIndex, completedAt })
        .where(eq(gameSessions.id, session.id));
    }
    return {
      token,
      status: "completed" as const,
      playerName: player.displayName,
      region: session.region,
      currentPhoto: null,
      currentIndex,
      total: order.length,
      snowflakes: session.snowflakes,
      pinecones: session.pinecones,
      startedAt: session.startedAt,
      completedAt,
    };
  }

  const current = photoMap.get(order[currentIndex])!;
  const { url } = await storage.getPresignedUrl({ key: current.fileKey });
  return {
    token,
    status: "in_progress" as const,
    playerName: player.displayName,
    region: session.region,
    currentPhoto: { id: current.id, url },
    currentIndex,
    total: order.length,
    snowflakes: session.snowflakes,
    pinecones: session.pinecones,
    startedAt: session.startedAt,
    completedAt: null,
  };
}

export const gameRouter = createRouter({
  lookup: publicQuery.input(z.object({ name: nameSchema, region: regionSchema })).query(async ({ input }) => {
    const normalizedName = normalizeName(input.name);
    const player = await getDb().query.players.findFirst({
      where: eq(players.normalizedName, normalizedName),
    });
    if (!player) return { found: false as const };
    const [lastResult, activeGame] = await Promise.all([
      getDb().query.gameSessions.findFirst({
        where: and(
          eq(gameSessions.playerId, player.id),
          eq(gameSessions.status, "completed"),
          eq(gameSessions.region, input.region),
        ),
        orderBy: [desc(gameSessions.completedAt)],
      }),
      getDb().query.gameSessions.findFirst({
        where: and(
          eq(gameSessions.playerId, player.id),
          eq(gameSessions.status, "in_progress"),
          eq(gameSessions.region, input.region),
        ),
        orderBy: [desc(gameSessions.startedAt)],
      }),
    ]);
    return {
      found: true as const,
      playerName: player.displayName,
      hasActiveGame: Boolean(activeGame),
      lastResult: lastResult
        ? {
            snowflakes: lastResult.snowflakes,
            pinecones: lastResult.pinecones,
            total: lastResult.currentIndex,
            completedAt: lastResult.completedAt,
          }
        : null,
    };
  }),

  start: publicQuery.input(z.object({ name: nameSchema, region: regionSchema })).mutation(async ({ input }) => {
    const db = getDb();
    const normalizedName = normalizeName(input.name);
    await db
      .insert(players)
      .values({ displayName: input.name, normalizedName, lastPlayedAt: new Date() })
      .onDuplicateKeyUpdate({ set: { displayName: input.name, lastPlayedAt: new Date() } });
    const player = await db.query.players.findFirst({ where: eq(players.normalizedName, normalizedName) });
    if (!player) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Не удалось сохранить игрока" });

    const active = await db.query.gameSessions.findFirst({
      where: and(
        eq(gameSessions.playerId, player.id),
        eq(gameSessions.status, "in_progress"),
        eq(gameSessions.region, input.region),
      ),
      orderBy: [desc(gameSessions.startedAt)],
    });
    if (active) return { state: await getSessionState(active.token) };

    const photoRows = await db.select({ id: photos.id }).from(photos).where(eq(photos.region, input.region));
    if (photoRows.length === 0) return { state: null };
    const order = photoRows.map((photo) => photo.id);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const token = randomUUID();
    await db.insert(gameSessions).values({ token, playerId: player.id, region: input.region, photoOrder: order });
    return { state: await getSessionState(token) };
  }),

  state: publicQuery.input(z.object({ token: tokenSchema })).query(async ({ input }) => {
    const state = await getSessionState(input.token);
    if (!state) throw new TRPCError({ code: "NOT_FOUND", message: "Игровая сессия не найдена" });
    return state;
  }),

  answer: publicQuery
    .input(z.object({ token: tokenSchema, answer: nameSchema }))
    .mutation(async ({ input }) => {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [session] = await tx
          .select()
          .from(gameSessions)
          .where(eq(gameSessions.token, input.token))
          .limit(1)
          .for("update");
        if (!session) throw new TRPCError({ code: "NOT_FOUND", message: "Игровая сессия не найдена" });
        if (session.status !== "in_progress") {
          throw new TRPCError({ code: "CONFLICT", message: "Эта игра уже завершена" });
        }
        if (!session.region) {
          throw new TRPCError({ code: "CONFLICT", message: "Начните новую игру и выберите регион" });
        }
        const photoRows = await tx.select().from(photos).where(eq(photos.region, session.region));
        const photoMap = new Map(photoRows.map((photo) => [photo.id, photo]));
        const order = Array.isArray(session.photoOrder) ? session.photoOrder : [];
        let index = session.currentIndex;
        while (index < order.length && !photoMap.has(order[index])) index += 1;
        const current = photoMap.get(order[index]);
        if (!current) {
          await tx
            .update(gameSessions)
            .set({ status: "completed", currentIndex: index, completedAt: new Date() })
            .where(eq(gameSessions.id, session.id));
          throw new TRPCError({ code: "CONFLICT", message: "Все доступные фотографии уже показаны" });
        }
        const existing = await tx.query.answers.findFirst({
          where: and(eq(answers.sessionId, session.id), eq(answers.photoId, current.id)),
        });
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "Этот ответ уже сохранён" });

        const isCorrect = isSurnameMatch(input.answer, current.fullName);
        await tx.insert(answers).values({
          sessionId: session.id,
          photoId: current.id,
          expectedName: current.fullName,
          givenName: input.answer,
          isCorrect,
        });
        await tx
          .update(gameSessions)
          .set({
            currentIndex: index + 1,
            snowflakes: session.snowflakes + (isCorrect ? 1 : 0),
            pinecones: session.pinecones + (isCorrect ? 0 : 1),
          })
          .where(eq(gameSessions.id, session.id));
        return { correct: isCorrect, expectedName: current.fullName };
      });
      const state = await getSessionState(input.token);
      if (!state) throw new TRPCError({ code: "NOT_FOUND", message: "Игровая сессия не найдена" });
      return { ...outcome, state };
    }),

  leaderboard: publicQuery.query(() => getLeaderboard()),
});
