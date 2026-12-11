import { z } from "zod";
import { cloudRequest, cloudUid } from "./cloudApi";
import { GradingResultSchema } from "../types/grading";

export const BatchSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
});
export type Batch = z.infer<typeof BatchSchema>;
export async function listBatches(owner = cloudUid()) {
  return z.array(BatchSchema).parse(await cloudRequest("/admin/batches", {}, owner));
}
export async function saveBatch(name: string, id?: string, owner = cloudUid()) {
  return BatchSchema.parse(
    await cloudRequest(
      `/admin/batches${id ? `/${encodeURIComponent(id)}` : ""}`,
      { method: id ? "PUT" : "POST", body: JSON.stringify({ name: name.trim() }) },
      owner,
    ),
  );
}
export async function deleteBatch(id: string, owner = cloudUid()) {
  await cloudRequest(
    `/admin/batches/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    owner,
  );
}
export async function assignBatch(
  ownerUid: string,
  recordId: string,
  batchId: string,
  owner = cloudUid(),
) {
  return GradingResultSchema.parse(
    await cloudRequest(
      `/admin/history/${encodeURIComponent(ownerUid)}/${encodeURIComponent(recordId)}/batch`,
      { method: "PUT", body: JSON.stringify({ batch_id: batchId || null }) },
      owner,
    ),
  );
}
