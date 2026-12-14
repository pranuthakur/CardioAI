CREATE TABLE "assessment_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id_hash" text NOT NULL,
	"predicted_class" integer NOT NULL,
	"probability" double precision NOT NULL,
	"risk_category" text NOT NULL,
	"model_name" text NOT NULL,
	"model_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "assessment_history_session_idx" ON "assessment_history" USING btree ("session_id_hash");--> statement-breakpoint
CREATE INDEX "assessment_history_created_idx" ON "assessment_history" USING btree ("created_at");