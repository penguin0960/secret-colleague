import { adminRouter } from "./admin";
import { gameRouter } from "./game";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  game: gameRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
