import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { assessmentHistory } from "@/db/schema";

describe("assessment_history schema", () => {
  const config = getTableConfig(assessmentHistory);
  const columnNames = config.columns.map((c) => c.name);

  it("has the table name assessment_history", () => {
    expect(config.name).toBe("assessment_history");
  });

  it("contains only privacy-minimal columns", () => {
    expect(columnNames.sort()).toEqual(
      [
        "id",
        "session_id_hash",
        "user_id",
        "predicted_class",
        "probability",
        "risk_category",
        "model_name",
        "model_version",
        "created_at",
      ].sort()
    );
    // No raw health inputs or PII columns.
    expect(columnNames).not.toContain("input");
    expect(columnNames).not.toContain("email");
    expect(columnNames).not.toContain("name");
  });

  it("indexes session id and created_at", () => {
    const indexed = config.indexes.map((i) => i.config.name);
    expect(indexed).toContain("assessment_history_session_idx");
    expect(indexed).toContain("assessment_history_created_idx");
    expect(indexed).toContain("assessment_history_user_created_idx");
  });

  it("keeps ownership nullable so legacy anonymous rows remain unlinked", () => {
    const userId = config.columns.find((column) => column.name === "user_id");
    expect(userId?.notNull).toBe(false);
    expect(config.foreignKeys).toHaveLength(1);
  });
});
