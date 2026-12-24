import { db } from "@/lib/db";
import { readJson, userRoute } from "@/lib/http";
import { settingsSchema } from "@/lib/validation";

export const PATCH = userRoute(async ({ request, user }) => {
  const { autosaveMinutes } = await readJson(request, settingsSchema);
  await db.user.update({ where: { id: user.id }, data: { autosaveMinutes } });
  return Response.json({ autosaveMinutes });
});
