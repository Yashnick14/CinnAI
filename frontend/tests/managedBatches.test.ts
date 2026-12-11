import { beforeEach, expect, it, vi } from "vitest";
const request = vi.hoisted(() => vi.fn());
vi.mock("../src/services/cloudApi", () => ({
  cloudRequest: request,
  cloudUid: () => "admin",
}));
import {
  listBatches,
  saveBatch,
  deleteBatch,
  assignBatch,
} from "../src/services/batches";
import { createMockResult } from "../src/services/mockGrading";
import { filterHistory } from "../src/utils/historySummary";

const batch = { id: "7d99e15a-8743-4e3d-903c-d3c6952191bb", name: "Shipment A" };
beforeEach(() => {
  request.mockReset();
});

it("creates, edits and deletes managed batches using admin routes", async () => {
  request.mockResolvedValue(batch);
  await saveBatch(" Shipment A ");
  expect(request).toHaveBeenLastCalledWith(
    "/admin/batches",
    { method: "POST", body: JSON.stringify({ name: batch.name }) },
    "admin",
  );
  await saveBatch("Shipment B", batch.id);
  expect(request).toHaveBeenLastCalledWith(
    `/admin/batches/${batch.id}`,
    { method: "PUT", body: JSON.stringify({ name: "Shipment B" }) },
    "admin",
  );
  await deleteBatch(batch.id);
  expect(request).toHaveBeenLastCalledWith(
    `/admin/batches/${batch.id}`,
    { method: "DELETE" },
    "admin",
  );
});

it("validates the batch list and propagates denied access", async () => {
  request.mockResolvedValue([batch]);
  expect(await listBatches()).toEqual([batch]);
  request.mockResolvedValue([{ id: "invalid", name: "A" }]);
  await expect(listBatches()).rejects.toThrow();
  request.mockRejectedValue(new Error("Forbidden"));
  await expect(listBatches()).rejects.toThrow("Forbidden");
});

it("targets the record owner and sends null when unassigning", async () => {
  const record = createMockResult(
    {
      imageUri: "",
      moisturePercent: null,
      scenario: "accepted",
    },
    "7d99e15a-8743-4e3d-903c-d3c6952191bb",
    "2026-12-11T00:00:00Z",
  );
  request.mockResolvedValue({ ...record, batchId: batch.id, batchName: batch.name });
  const assigned = await assignBatch("grader-a", record.id, batch.id);
  expect(request).toHaveBeenLastCalledWith(
    `/admin/history/grader-a/${record.id}/batch`,
    { method: "PUT", body: JSON.stringify({ batch_id: batch.id }) },
    "admin",
  );
  expect(filterHistory([assigned], "shipment", "All Grades")).toHaveLength(1);
  await assignBatch("grader-a", record.id, "");
  expect(request).toHaveBeenLastCalledWith(
    `/admin/history/grader-a/${record.id}/batch`,
    { method: "PUT", body: JSON.stringify({ batch_id: null }) },
    "admin",
  );
});
